// Eén gedeeld model voor tabeldata uit Excel, CSV en JSON. Kolomgewijs, want profileren en maskeren
// werken per kolom.
import { isGeldigeDatum } from "../detect/validatie.js";

export type Celwaarde = string | number | boolean | Date | null;

export interface Kolom {
  naam: string;
  waarden: Celwaarde[];
  /** Formule die in de hele kolom gelijk is, met {r} voor het rijnummer (alleen Excel). */
  formule?: string;
  verborgen?: boolean;
  /** Excel-getalnotatie van de eerste waarde, bijv. "dd-mm-yyyy" of '"€" #,##0.00'. */
  numFmt?: string;
}

export interface Tabel {
  naam: string;
  kolommen: Kolom[];
  rijen: number;
  verborgen?: boolean;
}

export interface Bron {
  bestand: string;
  soort: "xlsx" | "csv" | "json";
  tabellen: Tabel[];
}

const PLAT_GETAL = /^-?\d+(\.\d+)?$/;
const NL_GETAL = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/;
const DMJ = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function alsDatum(s: string): Date | null {
  let m = DMJ.exec(s);
  if (m) {
    const [d, mnd, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return isGeldigeDatum(d, mnd, j) ? new Date(Date.UTC(j, mnd - 1, d)) : null;
  }
  m = ISO.exec(s);
  if (m) {
    const [j, mnd, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (!isGeldigeDatum(d, mnd, j)) return null;
    if (!m[4]) return new Date(Date.UTC(j, mnd - 1, d));
    const t = new Date(s.replace(" ", "T"));
    return Number.isNaN(t.getTime()) ? null : t;
  }
  return null;
}

/**
 * Zet een kolom tekst om naar getallen of datums als ALLE gevulde waarden dat zijn.
 * Voorloopnullen (telefoon, postcode) en lange cijferreeksen (BSN, KvK) blijven tekst.
 */
export function typeerTekstKolom(waarden: (string | null)[]): Celwaarde[] {
  const gevuld = waarden.filter((w): w is string => w !== null && w.trim() !== "").map((w) => w.trim());
  const leeg = (w: string | null) => w === null || w.trim() === "";
  if (gevuld.length === 0) return waarden.map(() => null);

  const blijftTekst = gevuld.some((w) => /^-?0\d/.test(w) || /^-?\d{8,}$/.test(w));
  if (!blijftTekst && gevuld.every((w) => PLAT_GETAL.test(w))) {
    return waarden.map((w) => (leeg(w) ? null : Number(w!.trim())));
  }
  if (!blijftTekst && gevuld.every((w) => NL_GETAL.test(w))) {
    return waarden.map((w) => (leeg(w) ? null : Number(w!.trim().replace(/\./g, "").replace(",", "."))));
  }
  const datums = gevuld.map(alsDatum);
  if (datums.every((d) => d !== null)) {
    return waarden.map((w) => (leeg(w) ? null : alsDatum(w!.trim())));
  }
  return waarden.map((w) => (leeg(w) ? null : w!.trim()));
}

/** Unieke, niet-lege kolomnamen. */
export function kolomNamen(ruw: unknown[]): string[] {
  const gezien = new Map<string, number>();
  return ruw.map((r, i) => {
    let n = r === null || r === undefined || String(r).trim() === "" ? `Kolom ${i + 1}` : String(r).trim();
    const al = gezien.get(n) ?? 0;
    gezien.set(n, al + 1);
    if (al) n = `${n} (${al + 1})`;
    return n;
  });
}
