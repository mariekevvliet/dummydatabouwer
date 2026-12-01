// Eigen woordenlijst: klantnamen, collega's, projecten, codenamen. Wordt altijd gemaskeerd.
import type { Detectie, Herkenner, PiiType, Term } from "../types.js";
import { NA, VOOR } from "./hulp.js";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sleutel = (s: string, hg: boolean) => (hg ? s : s.toLowerCase()).replace(/\s+/g, " ").trim();

export function woordenlijstHerkenner(
  termen: (string | Term)[],
  opties: { hoofdlettergevoelig?: boolean } = {},
): Herkenner {
  const hg = opties.hoofdlettergevoelig ?? false;
  const lijst = termen
    .map((t) => (typeof t === "string" ? { term: t } : t))
    .map((t) => ({ ...t, term: t.term.trim() }))
    .filter((t) => t.term.length > 0);
  const perSleutel = new Map<string, { term: string; type: PiiType }>();
  for (const t of lijst) perSleutel.set(sleutel(t.term, hg), { term: t.term, type: t.type ?? "TERM" });

  const patronen = [...new Set(lijst.map((t) => t.term))]
    .sort((a, b) => b.length - a.length)
    .map((t) => t.split(/\s+/).map(escape).join("\\s+"));
  const re = patronen.length ? new RegExp(`${VOOR}(?:${patronen.join("|")})${NA}`, hg ? "gu" : "giu") : null;

  return {
    naam: "woordenlijst",
    type: "TERM",
    vind(tekst) {
      if (!re) return [];
      const uit: Detectie[] = [];
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(tekst)) !== null) {
        const info = perSleutel.get(sleutel(m[0], hg));
        uit.push({
          type: info?.type ?? "TERM",
          start: m.index,
          eind: m.index + m[0].length,
          tekst: m[0],
          genormaliseerd: info?.term ?? m[0],
          zekerheid: 1,
          bron: "lijst",
          reden: "eigen woordenlijst",
        });
      }
      return uit;
    },
  };
}
