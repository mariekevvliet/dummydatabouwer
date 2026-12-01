import Papa from "papaparse";
import { kolomNamen, typeerTekstKolom, type Bron, type Celwaarde, type Kolom, type Tabel } from "./tabel.js";

const basisnaam = (bestand: string) => bestand.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");

export function leesCsv(tekst: string, bestand: string): Bron {
  const r = Papa.parse<string[]>(tekst.replace(new RegExp("^" + String.fromCharCode(0xfeff)), ""), { skipEmptyLines: "greedy", delimiter: "" });
  const [kop = [], ...rijen] = r.data;
  const namen = kolomNamen(kop);
  const kolommen: Kolom[] = namen.map((naam, i) => ({
    naam,
    waarden: typeerTekstKolom(rijen.map((rij) => rij[i] ?? null)),
  }));
  return { bestand, soort: "csv", tabellen: [{ naam: basisnaam(bestand), kolommen, rijen: rijen.length }] };
}

function plat(obj: unknown, prefix = "", uit: Record<string, unknown> = {}): Record<string, unknown> {
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) plat(v, prefix ? `${prefix}.${k}` : k, uit);
  } else {
    uit[prefix || "waarde"] = obj;
  }
  return uit;
}

function tabelUitObjecten(naam: string, lijst: unknown[]): Tabel {
  const rijen = lijst.map((o) => plat(o));
  const namen: string[] = [];
  for (const r of rijen) for (const k of Object.keys(r)) if (!namen.includes(k)) namen.push(k);
  const kolommen: Kolom[] = namen.map((n) => {
    const ruw = rijen.map((r) => r[n]);
    const alleTekst = ruw.every((v) => v === undefined || v === null || typeof v === "string");
    const waarden: Celwaarde[] = alleTekst
      ? typeerTekstKolom(ruw.map((v) => (v === undefined || v === null ? null : (v as string))))
      : ruw.map((v) =>
          v === undefined || v === null ? null : typeof v === "number" || typeof v === "boolean" || typeof v === "string" ? v : JSON.stringify(v),
        );
    return { naam: n, waarden };
  });
  return { naam, kolommen, rijen: rijen.length };
}

export function leesJson(tekst: string, bestand: string): Bron {
  const data = JSON.parse(tekst) as unknown;
  const isLijstVanObjecten = (x: unknown): x is unknown[] => Array.isArray(x) && x.every((o) => o !== null && typeof o === "object");
  if (isLijstVanObjecten(data)) return { bestand, soort: "json", tabellen: [tabelUitObjecten(basisnaam(bestand), data)] };
  if (data && typeof data === "object") {
    const tabellen = Object.entries(data)
      .filter(([, v]) => isLijstVanObjecten(v))
      .map(([k, v]) => tabelUitObjecten(k, v as unknown[]));
    if (tabellen.length) return { bestand, soort: "json", tabellen };
  }
  throw new Error(`${bestand}: verwacht een lijst van objecten, of een object met lijsten van objecten.`);
}
