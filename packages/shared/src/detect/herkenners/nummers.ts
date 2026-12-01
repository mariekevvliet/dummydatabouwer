// BSN, IBAN, postcode, KvK, kenteken: Nederlandse identifiers met vaste vorm.
import type { Detectie, Herkenner } from "../types.js";
import { IBAN_LENGTES, compacteIban, elfproef, isGeldigeIban } from "../validatie.js";
import { NA, VOOR, contextVoor, treffer, treffers } from "./hulp.js";

// ---------- BSN ----------
const BSN = new RegExp(`${VOOR}(?:\\d{9}|\\d{4}\\.\\d{2}\\.\\d{3}|\\d{3}[ .]\\d{3}[ .]\\d{3}|\\d{8})${NA}`, "gu");
const BSN_CONTEXT = /\b(bsn|burgerservice\w*|sofi\w*|social security)\b/i;

export const bsnHerkenner: Herkenner = {
  naam: "bsn",
  type: "BSN",
  vind(tekst) {
    const uit: Detectie[] = [];
    for (const m of treffers(BSN, tekst)) {
      const cijfers = m[0].replace(/\D/g, "");
      const context = contextVoor(tekst, m.index, BSN_CONTEXT);
      const eind = m.index + m[0].length;
      if (cijfers.length === 9) {
        if (elfproef(cijfers)) uit.push(treffer("BSN", tekst, m.index, eind, context ? 0.99 : 0.9, cijfers));
        else if (context) uit.push(treffer("BSN", tekst, m.index, eind, 0.5, cijfers, "faalt de elfproef, maar staat bij 'BSN'"));
      } else if (context && elfproef("0" + cijfers)) {
        uit.push(treffer("BSN", tekst, m.index, eind, 0.8, "0" + cijfers, "8 cijfers: BSN zonder voorloopnul"));
      }
    }
    return uit;
  },
};

// ---------- IBAN ----------
const IBAN_KANDIDAAT = new RegExp(`${VOOR}[A-Za-z]{2}\\d{2}(?: ?[A-Za-z0-9]){11,32}`, "gu");
const NL_IBAN_VORM = /^NL\d{2}[A-Z]{4}\d{10}$/;

export const ibanHerkenner: Herkenner = {
  naam: "iban",
  type: "IBAN",
  vind(tekst) {
    const uit: Detectie[] = [];
    const re = new RegExp(IBAN_KANDIDAAT.source, "gu");
    let m: RegExpExecArray | null;
    while ((m = re.exec(tekst)) !== null) {
      const kandidaat = m[0];
      // Posities van de tekens zonder spaties, zodat we terug kunnen rekenen naar de brontekst.
      const posities: number[] = [];
      for (let i = 0; i < kandidaat.length; i++) if (kandidaat[i] !== " ") posities.push(i);
      const compact = compacteIban(kandidaat);
      const land = compact.slice(0, 2);
      const vasteLengte = IBAN_LENGTES[land];
      const lengtes = vasteLengte ? [vasteLengte] : Array.from({ length: compact.length - 14 }, (_, i) => compact.length - i);
      let raak: { lengte: number; zekerheid: number; reden?: string } | null = null;
      for (const L of lengtes) {
        if (L > compact.length) continue;
        const eindInKandidaat = posities[L - 1]! + 1;
        if (!new RegExp(`^${NA}`, "u").test(tekst.slice(m.index + eindInKandidaat))) continue;
        const stuk = compact.slice(0, L);
        if (isGeldigeIban(stuk)) {
          raak = { lengte: L, zekerheid: 0.98 };
          break;
        }
        if (land === "NL" && NL_IBAN_VORM.test(stuk)) {
          raak = { lengte: L, zekerheid: 0.6, reden: "NL-IBAN-vorm, maar mod-97 klopt niet (tikfout?)" };
          break;
        }
      }
      if (raak) {
        const eind = m.index + posities[raak.lengte - 1]! + 1;
        uit.push(treffer("IBAN", tekst, m.index, eind, raak.zekerheid, compact.slice(0, raak.lengte), raak.reden));
        re.lastIndex = eind;
      } else {
        re.lastIndex = m.index + 1;
      }
    }
    return uit;
  },
};

// ---------- Postcode ----------
// Hoofdletters met of zonder spatie; kleine letters alleen vast aan de cijfers ("5611az"),
// anders wordt "in 2024 de" een postcode.
const POSTCODE = new RegExp(`${VOOR}([1-9]\\d{3})(?: ?([A-Z]{2})|([a-z]{2}))${NA}`, "gu");
const EENHEID_ACHTIG = new Set(["MB", "GB", "KB", "TB", "KM", "KG", "CM", "MM", "ML", "PK", "HP", "KW", "MW", "GW"]);

export const postcodeHerkenner: Herkenner = {
  naam: "postcode",
  type: "POSTCODE",
  vind(tekst) {
    const uit: Detectie[] = [];
    for (const m of treffers(POSTCODE, tekst)) {
      const letters = (m[2] ?? m[3] ?? "").toUpperCase();
      if (["SA", "SD", "SS"].includes(letters)) continue;
      const eenheid = EENHEID_ACHTIG.has(letters);
      uit.push(
        treffer("POSTCODE", tekst, m.index, m.index + m[0].length, eenheid ? 0.5 : 0.9, `${m[1]} ${letters}`, eenheid ? "kan ook een eenheid zijn" : undefined),
      );
    }
    return uit;
  },
};

// ---------- KvK ----------
const KVK = new RegExp(`${VOOR}(?:\\d{8}|\\d{4}[ .]\\d{4}|\\d{2}[ .]\\d{3}[ .]\\d{3})${NA}`, "gu");
const KVK_CONTEXT = /(\bkvk|\bk\.v\.k|kamer van koophandel|handelsregister|\bcoc\b|chamber of commerce)/i;

export function kvkHerkenner(opties: { zonderContext?: boolean } = {}): Herkenner {
  return {
    naam: "kvk",
    type: "KVK",
    vind(tekst) {
      const uit: Detectie[] = [];
      for (const m of treffers(KVK, tekst)) {
        const context = contextVoor(tekst, m.index, KVK_CONTEXT, 50);
        if (!context && !opties.zonderContext) continue;
        uit.push(treffer("KVK", tekst, m.index, m.index + m[0].length, context ? 0.9 : 0.6, m[0].replace(/\D/g, "")));
      }
      return uit;
    },
  };
}

// ---------- Kenteken ----------
// De veertien Nederlandse sidecodes. L = letter, D = cijfer.
const SIDECODES = [
  "LL-DD-DD", "DD-DD-LL", "DD-LL-DD", "LL-DD-LL", "LL-LL-DD", "DD-LL-LL", "DD-LLL-D",
  "D-LLL-DD", "LL-DDD-L", "L-DDD-LL", "LLL-DD-L", "L-DD-LLL", "D-LL-DDD", "DDD-LL-D",
];
const KENTEKEN = new RegExp(
  `(?<![\\p{L}\\p{N}_-])(?:${SIDECODES.map((s) => s.replace(/L/g, "[A-Za-z]").replace(/D/g, "\\d")).join("|")})(?![\\p{L}\\p{N}_]|-[\\p{L}\\p{N}])`,
  "gu",
);

export const kentekenHerkenner: Herkenner = {
  naam: "kenteken",
  type: "KENTEKEN",
  vind(tekst) {
    const uit: Detectie[] = [];
    for (const m of treffers(KENTEKEN, tekst)) {
      const letters = m[0].replace(/[^A-Za-z]/g, "");
      if (letters !== letters.toUpperCase() && letters !== letters.toLowerCase()) continue;
      uit.push(treffer("KENTEKEN", tekst, m.index, m.index + m[0].length, 0.85, m[0].toUpperCase()));
    }
    return uit;
  },
};
