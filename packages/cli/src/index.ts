#!/usr/bin/env node
// dummy — dummydatabouwer op de commandoregel.
//
// Profiel, beschrijving, synthetische data en rapport bevatten geen echte records en mogen dus naar stdout en naar een AI-assistent.
// Tabel- en kolomnamen gaan wel letterlijk mee: controleer ze, en hernoem met --hernoem.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { leesTabelBestand, schrijfCsv, schrijfJson, schrijfXlsx, type Bron } from "@dummydatabouwer/shared";
import {
  PROFIEL_FORMAAT,
  controleer,
  genereer,
  leesMij,
  profileer,
  rapportHtml,
  schemaVoorAI,
  type GenereerOpties,
  type Profiel,
} from "@dummydatabouwer/core";

const HULP = `dummy — synthetische data maken zonder echte records, volledig lokaal

Profileren (kijken wat er in je bestand zit):
  dummy profile <bestand.xlsx|.csv|.json> [-o profile.json] [--schema beschrijving.md] [--k 5] [--hernoem "Oud=Nieuw,..."]

Nepdata maken:
  dummy synth <bestand.xlsx|.csv|.json|profile.json> [-o map] [--seed 1] [--schaal 2] [--rijen 10000 | --rijen "Tabel=N,..."]
              [--formaat xlsx,csv,json] [--k 5] [--hernoem "Oud=Nieuw,..."]

  Geef je de echte data, dan wordt die eerst geprofileerd en wordt de uitvoer ertegen gecontroleerd
  (geen echte rijen, afstand tot echte rijen, zeldzame combinaties, verdeling per kolom).
  Geef je alleen een profile.json, dan wordt er gegenereerd zonder controle.

  --rijen N   zonder tabelnaam: de eerste tabel krijgt N rijen, de rest schaalt mee.
  --seed      startgetal voor het toeval: hetzelfde getal geeft altijd dezelfde nepdata (standaard 1)
  Uitvoer in de map: de data, profile.json, schema.md (beschrijving voor een AI-assistent), rapport.html,
  rapport.json en README.md.`;

function stop(melding: string): never {
  process.stderr.write(`dummy: ${melding}\n`);
  process.exit(1);
}

function leesHernoem(s: string | undefined): Record<string, string> {
  const uit: Record<string, string> = {};
  for (const paar of (s ?? "").split(",").filter(Boolean)) {
    const [oud, nieuw] = paar.split("=");
    if (!oud || !nieuw) stop(`--hernoem verwacht Oud=Nieuw, kreeg "${paar}".`);
    uit[oud.trim()] = nieuw.trim();
  }
  return uit;
}

async function main() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      o: { type: "string", short: "o" },
      schema: { type: "string" },
      k: { type: "string" },
      hernoem: { type: "string" },
      seed: { type: "string" },
      schaal: { type: "string" },
      rijen: { type: "string" },
      formaat: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [cmd, pad] = positionals;
  if (o.help || !cmd) {
    process.stdout.write(HULP + "\n");
    return;
  }
  if (cmd !== "profile" && cmd !== "synth") stop(`onbekend commando ${cmd}. Probeer dummy --help.`);
  if (!pad) stop("geef een bestand op.");
  const k = o.k ? Number(o.k) : 5;
  if (!Number.isInteger(k) || k < 1) stop("--k moet een positief geheel getal zijn.");
  const hernoem = leesHernoem(o.hernoem);
  const basis = path.basename(pad).replace(/(\.profile)?\.[^.]+$/, "");

  // Bron of profiel inlezen
  const ruw = new Uint8Array(await readFile(pad));
  let echt: Bron | null = null;
  let profiel: Profiel;
  const misschienProfiel = pad.toLowerCase().endsWith(".json") ? (() => { try { return JSON.parse(new TextDecoder().decode(ruw)); } catch { return null; } })() : null;
  if (misschienProfiel?.formaat === PROFIEL_FORMAAT) {
    if (cmd === "profile") stop("dit is al een profiel.");
    profiel = misschienProfiel as Profiel;
  } else {
    echt = await leesTabelBestand(pad, ruw);
    profiel = profileer(echt, { k, hernoem });
  }

  if (cmd === "profile") {
    const uit = o.o ?? pad.replace(/\.[^.]+$/, "") + ".profile.json";
    await writeFile(uit, JSON.stringify(profiel, null, 2) + "\n");
    if (o.schema) await writeFile(o.schema, schemaVoorAI(profiel));
    for (const t of profiel.tabellen) {
      const pii = t.kolommen.filter((c) => c.persoonsgegeven).length;
      process.stderr.write(`${t.naam}: ${t.rijen} rijen, ${t.kolommen.length} kolommen, ${pii} met persoonsgegevens\n`);
    }
    for (const s of profiel.sleutels) process.stderr.write(`koppeling: ${s.van.tabel}.${s.van.kolom} → ${s.naar.tabel}.${s.naar.kolom}\n`);
    for (const w of profiel.waarschuwingen) process.stderr.write(`let op: ${w}\n`);
    process.stderr.write(`profiel: ${uit}${o.schema ? `, schema: ${o.schema}` : ""}\n`);
    return;
  }

  // synth
  const opties: GenereerOpties = { seed: o.seed ? Number(o.seed) : 1 };
  if (!Number.isFinite(opties.seed)) stop("--seed moet een getal zijn.");
  if (o.schaal) opties.schaal = Number(o.schaal);
  if (o.rijen) {
    if (o.rijen.includes("=")) {
      opties.rijen = {};
      for (const paar of o.rijen.split(",")) {
        const [t, n] = paar.split("=");
        if (!profiel.tabellen.some((x) => x.naam === t?.trim())) stop(`onbekende tabel ${t}.`);
        opties.rijen[t!.trim()] = Number(n);
      }
    } else {
      opties.schaal = Number(o.rijen) / Math.max(1, profiel.tabellen[0]!.rijen);
    }
  }
  const formaten = (o.formaat ?? (profiel.bron.soort === "json" ? "json" : profiel.bron.soort === "csv" ? "csv" : "xlsx")).split(",").map((f) => f.trim());
  for (const f of formaten) if (!["xlsx", "csv", "json"].includes(f)) stop(`onbekend formaat ${f}.`);

  const synth = genereer(profiel, opties);
  const rapport = echt ? controleer(echt, synth, profiel) : null;
  const map = o.o ?? path.join(path.dirname(pad), `${basis}.synthetisch`);
  await mkdir(map, { recursive: true });
  const bestanden: string[] = [];
  const schrijf = async (naam: string, inhoud: string | Uint8Array) => {
    await writeFile(path.join(map, naam), inhoud);
    bestanden.push(naam);
  };
  if (formaten.includes("xlsx")) await schrijf(`${basis}.synthetisch.xlsx`, await schrijfXlsx(synth));
  if (formaten.includes("csv")) for (const t of synth.tabellen) await schrijf(`${synth.tabellen.length === 1 ? basis : t.naam.replace(/[\\/:*?"<>|]/g, "_")}.synthetisch.csv`, schrijfCsv(t));
  if (formaten.includes("json")) await schrijf(`${basis}.synthetisch.json`, schrijfJson(synth));
  await schrijf("profile.json", JSON.stringify(profiel, null, 2) + "\n");
  await schrijf("schema.md", schemaVoorAI(profiel));
  if (rapport) {
    await schrijf("rapport.json", JSON.stringify(rapport, null, 2) + "\n");
    await schrijf("rapport.html", rapportHtml(rapport, profiel, opties));
  }
  await schrijf("README.md", leesMij(profiel, opties, rapport, Object.fromEntries(synth.tabellen.map((t) => [t.naam, t.rijen]))));

  for (const t of synth.tabellen) process.stderr.write(`${t.naam}: ${t.rijen} synthetische rijen\n`);
  if (rapport) {
    process.stderr.write(`controle: ${rapport.oordeel}\n`);
    for (const b of rapport.bevindingen) process.stderr.write(`  - ${b}\n`);
  } else process.stderr.write("controle: overgeslagen (alleen een profiel opgegeven)\n");
  process.stderr.write(`uitvoer in ${map}: ${bestanden.join(", ")}\n`);
  if (rapport?.oordeel === "probleem") process.exitCode = 2;
}

main().catch((e: unknown) => stop(e instanceof Error ? e.message : String(e)));
