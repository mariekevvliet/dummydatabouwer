// Controles die bovenop de regex komen: zo worden willekeurige getallen geen BSN of IBAN.

/** BSN-elfproef: 9*d1 + 8*d2 + ... + 2*d8 - 1*d9 is deelbaar door 11. */
export function elfproef(cijfers: string): boolean {
  if (!/^\d{9}$/.test(cijfers) || /^0+$/.test(cijfers)) return false;
  let som = 0;
  for (let i = 0; i < 8; i++) som += Number(cijfers[i]) * (9 - i);
  som -= Number(cijfers[8]);
  return som % 11 === 0;
}

export function compacteIban(iban: string): string {
  return iban.replace(/\s+/g, "").toUpperCase();
}

/** Alleen de mod-97-controle, zonder lengte per land. */
export function mod97(iban: string): boolean {
  const s = compacteIban(iban);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s)) return false;
  const omgezet = s.slice(4) + s.slice(0, 4);
  let rest = 0;
  for (const ch of omgezet) {
    const code = ch.charCodeAt(0);
    const waarde = code >= 65 ? String(code - 55) : ch;
    for (const c of waarde) rest = (rest * 10 + Number(c)) % 97;
  }
  return rest === 1;
}

/** IBAN-lengte per land, voor de landen die je in NL het vaakst tegenkomt. */
export const IBAN_LENGTES: Record<string, number> = {
  AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18,
  FR: 27, GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21,
  MC: 27, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27, TR: 26,
};

export function isGeldigeIban(iban: string): boolean {
  const s = compacteIban(iban);
  if (s.length < 15 || s.length > 34) return false;
  const lengte = IBAN_LENGTES[s.slice(0, 2)];
  if (lengte !== undefined && s.length !== lengte) return false;
  return mod97(s);
}

export function isIPv4(s: string): boolean {
  const delen = s.split(".");
  if (delen.length !== 4) return false;
  return delen.every((d) => /^\d{1,3}$/.test(d) && !(d.length > 1 && d.startsWith("0")) && Number(d) <= 255);
}

export function isIPv6(s: string): boolean {
  if (!/^[0-9a-fA-F:]+$/.test(s)) return false;
  const dubbel = s.split("::").length - 1;
  if (dubbel > 1) return false;
  const groepen = s.split(":").filter((g, i, a) => !(g === "" && (i === 0 || i === a.length - 1 || dubbel === 1)));
  if (groepen.some((g) => g.length === 0 || g.length > 4)) return false;
  if (dubbel === 1) return groepen.length <= 7;
  return groepen.length === 8;
}

export function isGeldigeDatum(dag: number, maand: number, jaar: number): boolean {
  if (maand < 1 || maand > 12 || dag < 1) return false;
  const d = new Date(Date.UTC(jaar, maand - 1, dag));
  return d.getUTCFullYear() === jaar && d.getUTCMonth() === maand - 1 && d.getUTCDate() === dag;
}
