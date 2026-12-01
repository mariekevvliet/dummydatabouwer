export const PII_TYPES = [
  "PERSOON",
  "ORGANISATIE",
  "ADRES",
  "PLAATS",
  "EMAIL",
  "TELEFOON",
  "BSN",
  "IBAN",
  "POSTCODE",
  "KVK",
  "KENTEKEN",
  "DATUM",
  "IP",
  "URL",
  "ID",
  "TERM",
] as const;

export type PiiType = (typeof PII_TYPES)[number];

export interface Detectie {
  type: PiiType;
  /** Positie in de brontekst: tekst.slice(start, eind) === this.tekst */
  start: number;
  eind: number;
  tekst: string;
  /** Vaste vorm om varianten aan elkaar te koppelen (E.164, IBAN zonder spaties, ISO-datum, ...). */
  genormaliseerd: string;
  /** 0..1. Onder ~0.8 is het een twijfelgeval dat de gebruiker moet bevestigen. */
  zekerheid: number;
  bron: "regex" | "lijst" | "kolom" | "ner";
  reden?: string;
}

export interface Herkenner {
  naam: string;
  type: PiiType;
  vind(tekst: string): Detectie[];
}

export interface Term {
  term: string;
  type?: PiiType;
}
