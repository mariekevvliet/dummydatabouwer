// E-mail en telefoon.
import type { Detectie, Herkenner } from "../types.js";
import { NA, treffer, treffers } from "./hulp.js";

const EMAIL = new RegExp(
  String.raw`(?<![\p{L}\p{N}._%+\-])[\p{L}\p{N}._%+\-]+@[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)*\.\p{L}{2,}(?![\p{L}\p{N}\-])`,
  "gu",
);

export const emailHerkenner: Herkenner = {
  naam: "e-mail",
  type: "EMAIL",
  vind(tekst) {
    return [...treffers(EMAIL, tekst)].map((m) => treffer("EMAIL", tekst, m.index, m.index + m[0].length, 0.98, m[0].toLowerCase()));
  },
};

// Kandidaat: begint met +, ( of een cijfer; daarna cijfers/haakjes met hooguit één scheidingsteken ertussen.
const TELEFOON_KANDIDAAT = new RegExp(String.raw`(?<![\p{L}\p{N}_+])\+?[\d(](?:[\d()]|[\s.\-](?=[\d(])){6,24}`, "gu");
const DATUM_BEGIN = /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/;

/** Geeft E.164 (+31612345678) terug, of null als het geen telefoonnummer is. */
export function normaliseerTelefoon(ruw: string): string | null {
  const s = ruw.trim();
  if (DATUM_BEGIN.test(s)) return null;
  const internationaal = s.startsWith("+") || s.startsWith("00");
  let cijfers = s.replace(/\(0\)/g, "").replace(/\D/g, "");
  if (s.startsWith("00")) cijfers = cijfers.slice(2);
  if (internationaal) {
    if (cijfers.startsWith("31")) {
      // Mensen (en Faker) schrijven ook "+31 040..." of een cijfer te weinig: liever te veel maskeren.
      const nationaal = cijfers.slice(2).replace(/^0/, "");
      return nationaal.length === 9 || nationaal.length === 8 ? `+31${nationaal}` : null;
    }
    return cijfers.length >= 8 && cijfers.length <= 15 && !cijfers.startsWith("0") ? `+${cijfers}` : null;
  }
  if (!cijfers.startsWith("0")) return null;
  if (/^0(800|900|906|909)\d{4}(\d{3})?$/.test(cijfers)) return `+31${cijfers.slice(1)}`;
  if (cijfers.length === 10) return `+31${cijfers.slice(1)}`;
  return null;
}

/** Haakjes die niet bij het nummer horen (bijv. "(06-12345678)") eraf halen. */
function zonderLosseHaakjes(s: string): [number, string] {
  let begin = 0;
  let t = s;
  if (t.startsWith("(") && !/^\(0\d{1,4}\)/.test(t)) {
    t = t.slice(1);
    begin = 1;
  }
  while (t.endsWith(")") && (t.match(/\)/g) ?? []).length > (t.match(/\(/g) ?? []).length) t = t.slice(0, -1);
  return [begin, t];
}

export const telefoonHerkenner: Herkenner = {
  naam: "telefoon",
  type: "TELEFOON",
  vind(tekst) {
    const uit: Detectie[] = [];
    const re = new RegExp(TELEFOON_KANDIDAAT.source, "gu");
    let m: RegExpExecArray | null;
    while ((m = re.exec(tekst)) !== null) {
      const [verschuiving, kandidaat] = zonderLosseHaakjes(m[0]);
      const start = m.index + verschuiving;
      // Probeer de hele kandidaat, en anders steeds een groep korter.
      let stuk = kandidaat;
      let gevonden: string | null = null;
      for (;;) {
        const e164 = normaliseerTelefoon(stuk);
        if (e164 && new RegExp(`^${NA}`, "u").test(tekst.slice(start + stuk.length))) {
          gevonden = e164;
          break;
        }
        const knip = Math.max(stuk.lastIndexOf(" "), stuk.lastIndexOf("-"), stuk.lastIndexOf("."));
        if (knip <= 0) break;
        stuk = stuk.slice(0, knip);
      }
      if (gevonden) {
        uit.push(treffer("TELEFOON", tekst, start, start + stuk.length, 0.9, gevonden));
        re.lastIndex = start + stuk.length;
      }
    }
    return uit;
  },
};
