// Stap 3: controleren. Vergelijkt echte en synthetische data zonder echte waarden in het rapport te zetten,
// zodat ook het rapport deelbaar is.
import type { Bron, Celwaarde, PiiType, Tabel } from "@dummydatabouwer/shared";
import type { KolomProfiel, Profiel } from "./profiel.js";
import { gemiddeldeEnSd, kwantiel, normalScoreCorrelatie } from "./statistiek.js";

export interface KolomVergelijking {
  naam: string;
  soort: KolomProfiel["soort"];
  persoonsgegeven?: PiiType;
  ontbrekendEcht: number;
  ontbrekendSynth: number;
  /** Kolmogorov-Smirnov-afstand (0 = gelijk, 1 = totaal anders), voor getallen en datums. */
  ks?: number;
  /** Total variation distance tussen de frequenties, voor categorieën en booleans. */
  tvd?: number;
  mediaanEcht?: number;
  mediaanSynth?: number;
  gemiddeldeEcht?: number;
  gemiddeldeSynth?: number;
}

export interface TabelControle {
  naam: string;
  rijenEcht: number;
  rijenSynth: number;
  /** Synthetische rijen die precies gelijk zijn aan een echte rij. Moet 0 zijn. */
  gelijkeRijen: number;
  /** Distance to closest record (Gower) op de niet-persoonlijke kolommen, steekproef. */
  dcr: { kolommen: number; steekproef: number; mediaanSynth: number; mediaanEcht: number; aandeelNulSynth: number; aandeelNulEcht: number; verdacht: boolean };
  /** Synthetische rijen met een combinatie van kenmerken die in de echte data minder dan k keer voorkomt. */
  zeldzameCombinaties: { kolommen: string[]; aantal: number };
  /** Grootste verschil tussen echte en synthetische correlaties. */
  correlatieVerschil?: number;
  kolommen: KolomVergelijking[];
}

export interface ControleRapport {
  gemaakt: string;
  k: number;
  tabellen: TabelControle[];
  /** Persoonsgegevens die toevallig ook in de echte data staan (alleen aantallen). */
  gedeeldeWaarden: { tabel: string; kolom: string; type: PiiType; aantal: number }[];
  oordeel: "ok" | "let op" | "probleem";
  bevindingen: string[];
}

const HARD: PiiType[] = ["BSN", "IBAN", "EMAIL", "TELEFOON", "KVK", "KENTEKEN", "ID"];
const sleutel = (w: Celwaarde) => (w === null ? "\u0000" : w instanceof Date ? `d${w.getTime()}` : `${typeof w}:${String(w)}`);
const norm = (w: Celwaarde) => (w === null ? null : w instanceof Date ? String(w.getTime()) : String(w).trim().toLowerCase().replace(/\s+/g, " "));
const alsGetal = (w: Celwaarde) => (w instanceof Date ? w.getTime() : typeof w === "number" ? w : null);

function ks(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 1;
  const x = [...a].sort((p, q) => p - q);
  const y = [...b].sort((p, q) => p - q);
  let i = 0, j = 0, d = 0;
  while (i < x.length && j < y.length) {
    const v = Math.min(x[i]!, y[j]!);
    while (i < x.length && x[i]! <= v) i++;
    while (j < y.length && y[j]! <= v) j++;
    d = Math.max(d, Math.abs(i / x.length - j / y.length));
  }
  return d;
}

function tvd(a: string[], b: string[]): number {
  const fa = new Map<string, number>();
  const fb = new Map<string, number>();
  for (const x of a) fa.set(x, (fa.get(x) ?? 0) + 1);
  for (const x of b) fb.set(x, (fb.get(x) ?? 0) + 1);
  let s = 0;
  for (const k of new Set([...fa.keys(), ...fb.keys()])) s += Math.abs((fa.get(k) ?? 0) / (a.length || 1) - (fb.get(k) ?? 0) / (b.length || 1));
  return s / 2;
}

function mediaan(xs: number[]): number | undefined {
  return xs.length ? kwantiel([...xs].sort((a, b) => a - b), 0.5) : undefined;
}

function vergelijkKolom(p: KolomProfiel, e: Celwaarde[], s: Celwaarde[]): KolomVergelijking {
  const v: KolomVergelijking = {
    naam: p.naam,
    soort: p.soort,
    ontbrekendEcht: e.length ? e.filter((w) => w === null).length / e.length : 0,
    ontbrekendSynth: s.length ? s.filter((w) => w === null).length / s.length : 0,
  };
  if (p.persoonsgegeven) v.persoonsgegeven = p.persoonsgegeven;
  if (p.persoonsgegeven && p.soort !== "datum") return v; // nooit statistiek over echte persoonsgegevens
  if (p.soort === "geheel" || p.soort === "decimaal" || p.soort === "datum") {
    const a = e.map(alsGetal).filter((x): x is number => x !== null);
    const b = s.map(alsGetal).filter((x): x is number => x !== null);
    v.ks = Math.round(ks(a, b) * 10_000) / 10_000;
    if (p.soort !== "datum") {
      v.mediaanEcht = mediaan(a);
      v.mediaanSynth = mediaan(b);
      v.gemiddeldeEcht = gemiddeldeEnSd(a).gemiddelde;
      v.gemiddeldeSynth = gemiddeldeEnSd(b).gemiddelde;
    }
  } else if ((p.soort === "categorie" || p.soort === "boolean") && !p.persoonsgegeven) {
    const bekend = new Set(p.categorieen?.map((c) => c.waarde) ?? []);
    const label = (w: Celwaarde) => {
      const x = p.soort === "boolean" ? String(w) : String(w);
      return p.soort === "categorie" && bekend.size && !bekend.has(x) ? "Overig" : x;
    };
    v.tvd = Math.round(tvd(e.filter((w) => w !== null).map(label), s.filter((w) => w !== null).map(label)) * 10_000) / 10_000;
  }
  return v;
}

/** Gower-achtige afstand per rij op de gekozen kolommen. */
function maakAfstand(kols: { p: KolomProfiel; e: Celwaarde[] }[]) {
  const bereik = kols.map(({ p, e }) => {
    if (p.soort === "categorie" || p.soort === "boolean") return 0;
    const xs = e.map(alsGetal).filter((x): x is number => x !== null);
    return xs.length ? Math.max(...xs) - Math.min(...xs) || 1 : 1;
  });
  return (a: Celwaarde[], b: Celwaarde[]) => {
    let d = 0;
    for (let c = 0; c < kols.length; c++) {
      const x = a[c]!, y = b[c]!;
      if (x === null || y === null) d += x === y ? 0 : 1;
      else if (bereik[c] === 0) d += String(x) === String(y) ? 0 : 1;
      else d += Math.min(1, Math.abs(alsGetal(x)! - alsGetal(y)!) / bereik[c]!);
    }
    return d / kols.length;
  };
}

function steekproef(n: number, max: number, u: () => number): number[] {
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const s = new Set<number>();
  while (s.size < max) s.add(Math.floor(u() * n));
  return [...s];
}

function controleerTabel(tp: Profiel["tabellen"][number], echt: Tabel, synth: Tabel, k: number): TabelControle {
  const kolE = (naam: string) => echt.kolommen.find((c) => c.naam === naam)?.waarden ?? [];
  const kolS = (naam: string) => synth.kolommen.find((c) => c.naam === naam)?.waarden ?? [];

  // 1. gelijke rijen
  const rijSleutel = (t: Tabel, r: number) => t.kolommen.map((c) => sleutel(c.waarden[r] ?? null)).join("\u0001");
  const echteRijen = new Set(Array.from({ length: echt.rijen }, (_, r) => rijSleutel(echt, r)));
  let gelijkeRijen = 0;
  for (let r = 0; r < synth.rijen; r++) if (echteRijen.has(rijSleutel(synth, r))) gelijkeRijen++;

  // 2. DCR op niet-persoonlijke kolommen
  const dcrKols = tp.kolommen.filter(
    (p) => !p.persoonsgegeven && !p.formule && !p.vrijeTekst && ["geheel", "decimaal", "datum", "categorie", "boolean"].includes(p.soort),
  );
  let u = 0x2545f491;
  const rng = () => ((u = (u * 1103515245 + 12345) >>> 0) / 4294967296);
  const dcr: TabelControle["dcr"] = { kolommen: dcrKols.length, steekproef: 0, mediaanSynth: NaN, mediaanEcht: NaN, aandeelNulSynth: 0, aandeelNulEcht: 0, verdacht: false };
  if (dcrKols.length && echt.rijen > 1 && synth.rijen) {
    const E = dcrKols.map((p) => kolE(p.naam));
    const S = dcrKols.map((p) => kolS(p.naam));
    const rij = (M: Celwaarde[][], r: number) => M.map((c) => c[r] ?? null);
    const afstand = maakAfstand(dcrKols.map((p, i) => ({ p, e: E[i]! })));
    const echtRijen = Array.from({ length: echt.rijen }, (_, r) => rij(E, r));
    const dichtst = (x: Celwaarde[], behalve = -1) => {
      let m = Infinity;
      for (let r = 0; r < echtRijen.length; r++) {
        if (r === behalve) continue;
        const d = afstand(x, echtRijen[r]!);
        if (d < m) m = d;
        if (m === 0) break;
      }
      return m;
    };
    const sS = steekproef(synth.rijen, 300, rng).map((r) => dichtst(rij(S, r)));
    const sE = steekproef(echt.rijen, 300, rng).map((r) => dichtst(echtRijen[r]!, r));
    dcr.steekproef = sS.length;
    dcr.mediaanSynth = mediaan(sS)!;
    dcr.mediaanEcht = mediaan(sE)!;
    dcr.aandeelNulSynth = sS.filter((d) => d === 0).length / sS.length;
    dcr.aandeelNulEcht = sE.filter((d) => d === 0).length / sE.length;
    dcr.verdacht = (dcr.mediaanEcht > 0 && dcr.mediaanSynth < 0.5 * dcr.mediaanEcht) || dcr.aandeelNulSynth > dcr.aandeelNulEcht + 0.1;
  }

  // 3. zeldzame combinaties van kenmerken (categorieën, booleans, jaar van datums)
  const qi = tp.kolommen.filter((p) => (p.soort === "categorie" || p.soort === "boolean" || p.soort === "datum") && !p.vrijeTekst && !p.formule);
  const combi = (kol: (n: string) => Celwaarde[], r: number) =>
    qi.map((p) => {
      const w = kol(p.naam)[r] ?? null;
      return w instanceof Date ? `j${w.getUTCFullYear()}` : sleutel(w);
    }).join("\u0001");
  let zeldzaam = 0;
  if (qi.length >= 2) {
    const tel = new Map<string, number>();
    for (let r = 0; r < echt.rijen; r++) {
      const c = combi(kolE, r);
      tel.set(c, (tel.get(c) ?? 0) + 1);
    }
    for (let r = 0; r < synth.rijen; r++) {
      const n = tel.get(combi(kolS, r)) ?? 0;
      if (n > 0 && n < k) zeldzaam++;
    }
  }

  // 4. correlaties
  let correlatieVerschil: number | undefined;
  if (tp.correlaties) {
    const c = tp.correlaties;
    let m = 0;
    for (let i = 0; i < c.kolommen.length; i++)
      for (let j = i + 1; j < c.kolommen.length; j++) {
        const a = kolS(c.kolommen[i]!), b = kolS(c.kolommen[j]!);
        const x: number[] = [], y: number[] = [];
        for (let r = 0; r < a.length; r++) {
          const va = alsGetal(a[r] ?? null), vb = alsGetal(b[r] ?? null);
          if (va !== null && vb !== null) { x.push(va); y.push(vb); }
        }
        if (x.length >= 10) m = Math.max(m, Math.abs(normalScoreCorrelatie(x, y) - c.matrix[i]![j]!));
      }
    correlatieVerschil = Math.round(m * 1000) / 1000;
  }

  return {
    naam: tp.naam,
    rijenEcht: echt.rijen,
    rijenSynth: synth.rijen,
    gelijkeRijen,
    dcr,
    zeldzameCombinaties: { kolommen: qi.map((p) => p.naam), aantal: zeldzaam },
    ...(correlatieVerschil !== undefined ? { correlatieVerschil } : {}),
    kolommen: tp.kolommen.map((p) => vergelijkKolom(p, kolE(p.naam), kolS(p.naam))),
  };
}

/** `echt` is de bron zoals hij geprofileerd is (tabellen in dezelfde volgorde als het profiel). */
export function controleer(echt: Bron, synth: Bron, profiel: Profiel): ControleRapport {
  const tabellen: TabelControle[] = [];
  const gedeeldeWaarden: ControleRapport["gedeeldeWaarden"] = [];
  profiel.tabellen.forEach((tp, i) => {
    const e = echt.tabellen[i];
    const s = synth.tabellen.find((t) => t.naam === tp.naam);
    if (!e || !s) return;
    tabellen.push(controleerTabel(tp, e, s, profiel.k));
    for (const p of tp.kolommen) {
      if (!p.persoonsgegeven || p.soort === "identifier") continue;
      const echtSet = new Set(e.kolommen.find((c) => c.naam === p.naam)?.waarden.map(norm).filter((x) => x !== null && x.length >= 3));
      const aantal = (s.kolommen.find((c) => c.naam === p.naam)?.waarden ?? []).filter((w) => echtSet.has(norm(w))).length;
      if (aantal) gedeeldeWaarden.push({ tabel: tp.naam, kolom: p.naam, type: p.persoonsgegeven, aantal });
    }
  });

  const bevindingen: string[] = [];
  let oordeel: ControleRapport["oordeel"] = "ok";
  const zwaarder = (o: ControleRapport["oordeel"]) => {
    if (o === "probleem" || (o === "let op" && oordeel === "ok")) oordeel = o;
  };
  for (const t of tabellen) {
    if (t.gelijkeRijen) {
      bevindingen.push(`${t.naam}: ${t.gelijkeRijen} synthetische rij(en) zijn gelijk aan een echte rij.`);
      zwaarder("probleem");
    }
    if (t.dcr.verdacht) {
      bevindingen.push(`${t.naam}: synthetische rijen liggen verdacht dicht bij echte rijen (mediaan afstand ${t.dcr.mediaanSynth.toFixed(3)} tegen ${t.dcr.mediaanEcht.toFixed(3)} tussen echte rijen onderling).`);
      zwaarder("probleem");
    }
    if (t.zeldzameCombinaties.aantal) {
      bevindingen.push(`${t.naam}: ${t.zeldzameCombinaties.aantal} rij(en) hebben een combinatie van ${t.zeldzameCombinaties.kolommen.join(", ")} die in de echte data minder dan ${profiel.k} keer voorkomt. Bij een kleine bron is dat normaal; kijk of die kenmerken samen één persoon kunnen aanwijzen.`);
      zwaarder("let op");
    }
  }
  for (const g of gedeeldeWaarden) {
    const hard = HARD.includes(g.type);
    bevindingen.push(`${g.tabel}.${g.kolom}: ${g.aantal} waarde(n) komen toevallig ook in de echte data voor${hard ? "" : " (bij namen en plaatsen kan dat gewoon voorkomen)"}.`);
    zwaarder(hard ? "probleem" : "let op");
  }
  if (!bevindingen.length) bevindingen.push("Geen echte rijen, geen gedeelde persoonsgegevens en geen verdacht kleine afstanden gevonden.");
  return { gemaakt: new Date().toISOString(), k: profiel.k, tabellen, gedeeldeWaarden, oordeel, bevindingen };
}
