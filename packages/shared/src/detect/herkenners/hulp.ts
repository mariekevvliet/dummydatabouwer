import type { Detectie, PiiType } from "../types.js";

/** Geen letter, cijfer of underscore ervoor/erna. JS-\b kent alleen ASCII, dus zelf doen. */
export const VOOR = String.raw`(?<![\p{L}\p{N}_])`;
export const NA = String.raw`(?![\p{L}\p{N}_])`;

export function treffer(
  type: PiiType,
  bron: string,
  start: number,
  eind: number,
  zekerheid: number,
  genormaliseerd?: string,
  reden?: string,
): Detectie {
  const tekst = bron.slice(start, eind);
  const d: Detectie = { type, start, eind, tekst, genormaliseerd: genormaliseerd ?? tekst, zekerheid, bron: "regex" };
  if (reden) d.reden = reden;
  return d;
}

/** Staat er binnen `venster` tekens vóór `start` een contextwoord? */
export function contextVoor(tekst: string, start: number, re: RegExp, venster = 40): boolean {
  return re.test(tekst.slice(Math.max(0, start - venster), start));
}

export function* treffers(re: RegExp, tekst: string): Generator<RegExpExecArray> {
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = r.exec(tekst)) !== null) {
    yield m;
    if (m[0].length === 0) r.lastIndex++;
  }
}
