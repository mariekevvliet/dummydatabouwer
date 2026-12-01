import type { Detectie, Herkenner, PiiType, Term } from "./types.js";
import { emailHerkenner, telefoonHerkenner } from "./herkenners/contact.js";
import { bsnHerkenner, ibanHerkenner, kentekenHerkenner, kvkHerkenner, postcodeHerkenner } from "./herkenners/nummers.js";
import { datumHerkenner, ipHerkenner, urlHerkenner } from "./herkenners/overig.js";
import { adresHerkenner } from "./herkenners/adres.js";
import { woordenlijstHerkenner } from "./herkenners/woordenlijst.js";

export interface DetectieOpties {
  /** Eigen termen; worden altijd gemaskeerd. */
  woordenlijst?: (string | Term)[];
  /** Typen die je niet wilt laten markeren. */
  uit?: PiiType[];
  /** Twijfelgevallen onder deze grens weglaten. Standaard 0: liever te veel dan te weinig. */
  minZekerheid?: number;
  /** KvK-nummers ook zonder contextwoord (handig binnen een KvK-kolom). */
  kvkZonderContext?: boolean;
  /** Alleen datums die als geboortedatum herkenbaar zijn. */
  alleenGeboortedatums?: boolean;
  /** Extra herkenners, bijvoorbeeld het NER-model in fase 4. */
  extra?: Herkenner[];
}

/** Bij gelijke lengte wint het type dat het eerst in deze lijst staat. */
const PRIORITEIT: PiiType[] = [
  "TERM", "EMAIL", "IBAN", "BSN", "URL", "TELEFOON", "KVK", "KENTEKEN", "POSTCODE",
  "ADRES", "IP", "DATUM", "ID", "PERSOON", "ORGANISATIE", "PLAATS",
];

export function standaardHerkenners(opties: DetectieOpties = {}): Herkenner[] {
  const lijst: Herkenner[] = [
    emailHerkenner,
    telefoonHerkenner,
    bsnHerkenner,
    ibanHerkenner,
    postcodeHerkenner,
    kvkHerkenner({ zonderContext: opties.kvkZonderContext }),
    kentekenHerkenner,
    datumHerkenner({ alleenMetContext: opties.alleenGeboortedatums }),
    ipHerkenner,
    urlHerkenner,
    adresHerkenner,
  ];
  if (opties.woordenlijst?.length) lijst.unshift(woordenlijstHerkenner(opties.woordenlijst));
  return [...lijst, ...(opties.extra ?? [])];
}

/** Overlappende treffers: de langste wint, dan het belangrijkste type, dan de hoogste zekerheid. */
export function losOverlapOp(detecties: Detectie[]): Detectie[] {
  const rang = (t: PiiType) => PRIORITEIT.indexOf(t);
  const gesorteerd = [...detecties].sort(
    (a, b) =>
      b.eind - b.start - (a.eind - a.start) ||
      rang(a.type) - rang(b.type) ||
      b.zekerheid - a.zekerheid ||
      a.start - b.start,
  );
  const gekozen: Detectie[] = [];
  for (const d of gesorteerd) {
    if (gekozen.every((g) => d.eind <= g.start || d.start >= g.eind)) gekozen.push(d);
  }
  return gekozen.sort((a, b) => a.start - b.start);
}

export function detecteer(tekst: string, opties: DetectieOpties = {}): Detectie[] {
  if (!tekst) return [];
  const uit = new Set(opties.uit ?? []);
  const min = opties.minZekerheid ?? 0;
  const alles = standaardHerkenners(opties)
    .filter((h) => !uit.has(h.type) || h.type === "TERM")
    .flatMap((h) => h.vind(tekst))
    .filter((d) => !uit.has(d.type) && d.zekerheid >= min);
  return losOverlapOp(alles);
}
