// Straat + huisnummer. Zonder NER mist dit straten zonder herkenbaar achtervoegsel ("Dam 1",
// "Laan van Meerdervoort 50"); kolomkoppen en fase 4 vangen dat op.
import type { Herkenner } from "../types.js";
import { treffer, treffers } from "./hulp.js";

const SUFFIX =
  "(?:straatweg|straatje|straat|laantje|laan|weg|pleintje|plein|singel|gracht|kade|kaai|dijk|dreef|hof|pad|park|steegje|steeg|markt|" +
  "plantsoen|baan|ring|boulevard|allee|wal|velden|veld|erve|erf|haven|kanaal|oord|rade|zoom|hoven|tuin|akker|kamp|horst|berg|dal|meer|" +
  "hoek|poort|brug|donk|beek|broek|weide|wei|gang|plaats|kwartier|burg|lei|vliet|vaart|wetering|zijde|stede|stee|hage|hoeve|wijk|" +
  "eiland|hout|bosch|bos|heide|landen|polder)";
// Woorden die met een hoofdletter een zin beginnen maar geen deel van de straatnaam zijn.
const STOP =
  "(?:In|Op|Aan|Bij|Naar|Uit|De|Het|Een|Ik|Wij|We|Hij|Zij|Ze|Mijn|Ons|Onze|Zijn|Haar|Via|Tot|Om|Ook|En|Of|Dat|Die|Dit|Deze|Adres|At|The|On|My|Our)";
const HOOFDWOORD = String.raw`\p{Lu}[\p{L}'’.\-]*`;
const TUSSENWOORD = "(?:van|de|der|den|het|'t|ter|ten|op|aan|in|bij|la|le|du|des|over|onder|achter|voor|tussen|binnen|buiten|en)";
// "In de Kerkstraat": het lidwoord hoort niet bij de naam. "zie de Vriesgracht": wel.
const NA_VOORZETSEL = String.raw`(?<!(?:[Ii]n|[Oo]p|[Aa]an|[Bb]ij|[Nn]aar|[Uu]it|[Vv]ia|[Ll]angs|[Oo]ver|[Dd]oor|[Tt]ot|[Vv]anaf|[Nn]abij)\s)`;
const BEGIN = `(?:(?!${STOP}\\s)${HOOFDWOORD}|van|${NA_VOORZETSEL}(?:de|den|der|het|'t|ter|ten))`;
const LAATSTE = String.raw`\p{Lu}[\p{L}'’\-]*?${SUFFIX}`;
const HUISNUMMER = String.raw`\s+\d{1,5}(?:\s?-\s?\d{1,4}|[a-zA-Z]{1,2}(?![\p{L}])|\s(?:[A-Z]|bis|hs|huis|bg|I{1,3}|IV)(?![\p{L}]))?(?![\p{N}])`;

const NL = new RegExp(String.raw`(?<![\p{L}\p{N}'’])(?:${BEGIN}\s+(?:(?:${TUSSENWOORD}|${HOOFDWOORD})\s+){0,3})?${LAATSTE}${HUISNUMMER}`, "gu");
const EN = new RegExp(
  String.raw`(?<![\p{L}\p{N}])\d{1,5}[A-Za-z]?\s+(?:\p{Lu}[\p{L}'’\-]*\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Place|Pl|Square|Sq|Terrace|Close|Crescent)(?![\p{L}])`,
  "gu",
);

export const adresHerkenner: Herkenner = {
  naam: "adres",
  type: "ADRES",
  vind(tekst) {
    const uit = [...treffers(NL, tekst), ...treffers(EN, tekst)].map((m) =>
      treffer("ADRES", tekst, m.index, m.index + m[0].length, 0.8, m[0].replace(/\s+/g, " ")),
    );
    return uit.sort((a, b) => a.start - b.start);
  },
};
