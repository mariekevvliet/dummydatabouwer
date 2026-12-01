// Datum, IP-adres, URL met persoonsdata.
import type { Detectie, Herkenner } from "../types.js";
import { isGeldigeDatum, isIPv4, isIPv6 } from "../validatie.js";
import { contextVoor, treffer, treffers } from "./hulp.js";

// ---------- Datum ----------
const MAANDEN: Record<string, number> = {
  januari: 1, jan: 1, january: 1,
  februari: 2, feb: 2, february: 2,
  maart: 3, mrt: 3, march: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, jun: 6, june: 6,
  juli: 7, jul: 7, july: 7,
  augustus: 8, aug: 8, august: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};
const MAAND_RE = Object.keys(MAANDEN).sort((a, b) => b.length - a.length).join("|");

const NUMERIEK = /(?<![\p{N}.\-/])(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?![\p{N}]|[.\-/]\d)/gu;
const ISO = /(?<![\p{N}.\-/])(\d{4})-(\d{2})-(\d{2})(?![\p{N}]|[-/]\d)/gu;
const TEKST_DMJ = new RegExp(String.raw`(?<![\p{L}\p{N}])(\d{1,2})(?:e|ste|de|st|nd|rd|th)?\s+(${MAAND_RE})\.?,?\s+(\d{4})(?![\p{N}])`, "giu");
const TEKST_MDJ = new RegExp(String.raw`(?<![\p{L}\p{N}])(${MAAND_RE})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?![\p{N}])`, "giu");
const GEBOORTE_CONTEXT = /(geboren|\bgeb\.|geboorte\w*|date of birth|\bdob\b|\bborn\b|birthday|verjaardag)/i;

function jaar4(j: string): number {
  if (j.length === 4) return Number(j);
  const n = Number(j);
  return n > 30 ? 1900 + n : 2000 + n;
}

const iso = (j: number, m: number, d: number) => `${j}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function datumHerkenner(opties: { alleenMetContext?: boolean } = {}): Herkenner {
  return {
    naam: "datum",
    type: "DATUM",
    vind(tekst) {
      const ruw: { start: number; eind: number; d: number; m: number; j: number }[] = [];
      for (const x of treffers(NUMERIEK, tekst)) {
        if (x[2] === "." && x[4]!.length !== 4) continue; // 1.2.34 is eerder een versienummer
        ruw.push({ start: x.index, eind: x.index + x[0].length, d: Number(x[1]), m: Number(x[3]), j: jaar4(x[4]!) });
      }
      for (const x of treffers(ISO, tekst)) ruw.push({ start: x.index, eind: x.index + x[0].length, d: Number(x[3]), m: Number(x[2]), j: Number(x[1]) });
      for (const x of treffers(TEKST_DMJ, tekst))
        ruw.push({ start: x.index, eind: x.index + x[0].length, d: Number(x[1]), m: MAANDEN[x[2]!.toLowerCase()]!, j: Number(x[3]) });
      for (const x of treffers(TEKST_MDJ, tekst))
        ruw.push({ start: x.index, eind: x.index + x[0].length, d: Number(x[2]), m: MAANDEN[x[1]!.toLowerCase()]!, j: Number(x[3]) });

      const uit: Detectie[] = [];
      for (const r of ruw.sort((a, b) => a.start - b.start)) {
        if (!isGeldigeDatum(r.d, r.m, r.j)) continue;
        const geboorte = contextVoor(tekst, r.start, GEBOORTE_CONTEXT);
        if (opties.alleenMetContext && !geboorte) continue;
        uit.push(treffer("DATUM", tekst, r.start, r.eind, geboorte ? 0.95 : 0.6, iso(r.j, r.m, r.d), geboorte ? "geboortedatum" : undefined));
      }
      return uit;
    },
  };
}

// ---------- IP ----------
const IPV4 = /(?<![\p{N}.])\d{1,3}(?:\.\d{1,3}){3}(?![\p{N}]|\.\d)/gu;
const IPV6 = /(?<![\p{L}\p{N}:])(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}(?![\p{L}\p{N}:])/gu;

export const ipHerkenner: Herkenner = {
  naam: "ip",
  type: "IP",
  vind(tekst) {
    const uit: Detectie[] = [];
    for (const m of treffers(IPV4, tekst)) if (isIPv4(m[0])) uit.push(treffer("IP", tekst, m.index, m.index + m[0].length, 0.9));
    for (const m of treffers(IPV6, tekst))
      if (isIPv6(m[0])) uit.push(treffer("IP", tekst, m.index, m.index + m[0].length, 0.9, m[0].toLowerCase()));
    return uit.sort((a, b) => a.start - b.start);
  },
};

// ---------- URL met persoonsdata ----------
const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"'`]+/giu;
const GEVOELIGE_PARAMS =
  /[?&#](naam|name|voornaam|achternaam|firstname|lastname|email|e-mail|mail|user|username|gebruiker|uid|userid|user_id|klant|klantid|customer|customerid|tel|phone|telefoon|bsn|token|access_token|session|sessionid|sid|auth|key|apikey|api_key|code)=/i;
const PROFIEL =
  /\/\/(?:[\w-]+\.)?(linkedin\.com\/in\/|facebook\.com\/(?!sharer)[^/?#]+|instagram\.com\/[^/?#]+|twitter\.com\/[^/?#]+|x\.com\/[^/?#]+|github\.com\/[^/?#]+|tiktok\.com\/@)/i;

function waaromGevoelig(url: string): string | null {
  if (/@|%40/.test(url.replace(/^https?:\/\/[^/]*@/, ""))) {
    if (/\/@[\w.]+/.test(url)) return "profiel (/@naam)";
    return "bevat een e-mailadres";
  }
  if (GEVOELIGE_PARAMS.test(url)) return "parameter met persoons- of inloggegevens";
  if (PROFIEL.test(url)) return "profielpagina";
  return null;
}

export function maakUrlHerkenner(opties: { alleURLs?: boolean } = {}): Herkenner {
  return {
    naam: "url",
    type: "URL",
    vind(tekst) {
      const uit: Detectie[] = [];
      for (const m of treffers(URL_RE, tekst)) {
        let url = m[0];
        while (/[.,;:!?)\]]$/.test(url)) url = url.slice(0, -1);
        const reden = waaromGevoelig(url);
        if (!reden && !opties.alleURLs) continue;
        uit.push(treffer("URL", tekst, m.index, m.index + url.length, reden ? 0.85 : 0.4, url, reden ?? "gewone URL"));
      }
      return uit;
    },
  };
}

export const urlHerkenner = maakUrlHerkenner();
