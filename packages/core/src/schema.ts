// Beschrijving voor een AI-assistent: een korte Markdown-beschrijving van tabellen, kolommen en typen,
// om in een prompt te plakken (ChatGPT, Claude, Copilot, ...). Gebouwd uit het profiel, dus zonder echte records.
import type { KolomProfiel, Profiel } from "./profiel.js";

const nl = (x: number, d = 2) => x.toLocaleString("nl-NL", { maximumFractionDigits: d });
const pct = (x: number) => `${Math.round(x * 100)}%`;
const cel = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

export function toelichting(k: KolomProfiel): string {
  const delen: string[] = [];
  if (k.formule) delen.push(`formule \`=${k.formule}\``);
  switch (k.soort) {
    case "identifier":
      if (k.identifier?.prefix !== undefined && k.identifier.cijfers) delen.push(`uniek, vorm \`${k.identifier.prefix}${"9".repeat(k.identifier.cijfers)}\``);
      else if (k.identifier?.patronen[0]) delen.push(`uniek, vorm \`${k.identifier.patronen[0].waarde}\``);
      else delen.push("uniek oplopend nummer");
      break;
    case "geheel":
    case "decimaal":
      if (k.numeriek) delen.push(`${nl(k.numeriek.min)} tot ${nl(k.numeriek.max)}, mediaan ${nl(k.numeriek.kwantielen[10]!)}`);
      break;
    case "datum":
      if (k.datum) delen.push(`${k.datum.min} t/m ${k.datum.max}${k.datum.metTijd ? ", met tijd" : ""}`);
      break;
    case "boolean":
      if (k.boolean) delen.push(`${k.boolean.waar}/${k.boolean.onwaar}, ${pct(k.boolean.aandeelWaar)} ${k.boolean.waar}`);
      break;
    case "categorie":
      if (k.categorieen) {
        const lijst = k.categorieen.slice(0, 10).map((c) => c.waarde);
        delen.push(`${k.categorieen.length} waarden: ${lijst.join(", ")}${k.categorieen.length > 10 ? ", …" : ""}`);
      }
      break;
    case "tekst":
      if (k.vrijeTekst) delen.push("vrije tekst, kan persoonsgegevens bevatten");
      if (k.tekst) delen.push(`lengte ${k.tekst.lengte.min}–${k.tekst.lengte.max}`);
      if (k.tekst?.patronen[0] && !k.vrijeTekst) delen.push(`vaak \`${k.tekst.patronen[0].waarde}\``);
      break;
  }
  if (k.verborgen) delen.push("verborgen kolom");
  return delen.join("; ");
}

export function schemaVoorAI(profiel: Profiel): string {
  const r: string[] = [];
  r.push(`# Beschrijving van de dataset ${profiel.bron.bestand}`);
  r.push("");
  r.push(
    "Dit is een beschrijving van hoe een dataset is opgebouwd: tabbladen, kolommen en soort gegevens. Er staan geen echte gegevens in. " +
      "In kolommen met een persoonsgegeven staan in de echte data namen, e-mailadressen enzovoort; in de nepdata zijn die verzonnen, in hetzelfde formaat.",
  );
  for (const t of profiel.tabellen) {
    r.push("");
    r.push(`## ${t.naam} (${t.rijen} rijen)${t.verborgen ? " — verborgen tabblad" : ""}`);
    r.push("");
    r.push("| Kolom | Type | Persoonsgegeven | Leeg | Toelichting |");
    r.push("|---|---|---|---|---|");
    for (const k of t.kolommen) {
      r.push(`| ${cel(k.naam)} | ${k.soort} | ${k.persoonsgegeven ?? ""} | ${pct(k.ontbrekend)} | ${cel(toelichting(k))} |`);
    }
    const sterk = (t.correlaties?.matrix ?? []).flatMap((rij, i) =>
      rij.map((c, j) => ({ i, j, c })).filter(({ i: a, j: b, c }) => b > a && Math.abs(c) >= 0.3).map(({ i: a, j: b, c }) => `${t.correlaties!.kolommen[a]} en ${t.correlaties!.kolommen[b]} (${nl(c, 2)})`),
    );
    if (sterk.length) r.push("", `Samenhang tussen getallen: ${sterk.join("; ")}.`);
    if (t.kruistabellen?.length) r.push("", `Samenhang tussen categorieën: ${t.kruistabellen.map((k) => `${k.a} en ${k.b} (Cramér's V ${nl(k.cramersV, 2)})`).join("; ")}.`);
  }
  if (profiel.sleutels.length) {
    r.push("", "## Koppelingen", "");
    for (const s of profiel.sleutels) {
      r.push(`- ${s.van.tabel}.${s.van.kolom} → ${s.naar.tabel}.${s.naar.kolom} (gemiddeld ${nl(s.perOuder.gemiddeld, 1)} per rij in ${s.naar.tabel}, maximaal ${s.perOuder.max}, ${pct(s.perOuder.aandeelZonder)} zonder)`);
    }
  }
  r.push("");
  return r.join("\n");
}
