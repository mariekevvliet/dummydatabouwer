import { describe, expect, it } from "vitest";
import { detecteer, losOverlapOp, type Detectie } from "../src/detect/index.js";

const kort = (ds: Detectie[]) => ds.map((d) => `${d.type}:${d.tekst}`);

describe("detecteer", () => {
  it("vindt alles in een gemengde tekst, op volgorde", () => {
    const t =
      "Beste Ömer, mail jan@voorbeeld.nl of bel 06-12345678. BSN 111222333, IBAN NL91 ABNA 0417 1643 00. " +
      "Adres: Boslaan 135a, 5611 AZ. Auto AB-123-C, KvK 12345678, geboren 12-03-1985, IP 10.0.0.1.";
    expect(kort(detecteer(t, { woordenlijst: [{ term: "Ömer", type: "PERSOON" }] }))).toEqual([
      "PERSOON:Ömer",
      "EMAIL:jan@voorbeeld.nl",
      "TELEFOON:06-12345678",
      "BSN:111222333",
      "IBAN:NL91 ABNA 0417 1643 00",
      "ADRES:Boslaan 135a",
      "POSTCODE:5611 AZ",
      "KENTEKEN:AB-123-C",
      "KVK:12345678",
      "DATUM:12-03-1985",
      "IP:10.0.0.1",
    ]);
  });

  it("de langere treffer wint bij overlap (e-mail in URL, BSN-achtige cijfers in telefoonnummer)", () => {
    expect(kort(detecteer("https://example.org/reset?email=jan@voorbeeld.nl"))).toEqual([
      "URL:https://example.org/reset?email=jan@voorbeeld.nl",
    ]);
    expect(kort(detecteer("+31 612 345 678"))).toEqual(["TELEFOON:+31 612 345 678"]);
  });

  it("een term uit de eigen lijst gaat voor bij gelijke lengte", () => {
    const ds = detecteer("AB-123-C", { woordenlijst: [{ term: "AB-123-C", type: "TERM" }] });
    expect(kort(ds)).toEqual(["TERM:AB-123-C"]);
  });

  it("typen kunnen uit", () => {
    expect(kort(detecteer("12-03-1985 en 06-12345678", { uit: ["DATUM"] }))).toEqual(["TELEFOON:06-12345678"]);
  });

  it("minimale zekerheid filtert twijfelgevallen", () => {
    expect(kort(detecteer("BSN: 111222334"))).toEqual(["BSN:111222334"]);
    expect(kort(detecteer("BSN: 111222334", { minZekerheid: 0.8 }))).toEqual([]);
  });

  it("posities kloppen met de brontekst", () => {
    const t = "x 06-12345678 y jan@voorbeeld.nl";
    for (const d of detecteer(t)) expect(t.slice(d.start, d.eind)).toBe(d.tekst);
  });

  it("lege tekst geeft niets", () => {
    expect(detecteer("")).toEqual([]);
  });
});

describe("losOverlapOp", () => {
  const d = (type: Detectie["type"], start: number, eind: number, zekerheid = 0.9): Detectie => ({
    type,
    start,
    eind,
    tekst: "x".repeat(eind - start),
    genormaliseerd: "",
    zekerheid,
    bron: "regex",
  });
  it("houdt niet-overlappende treffers allemaal", () => {
    expect(losOverlapOp([d("EMAIL", 10, 20), d("BSN", 0, 9)]).map((x) => x.start)).toEqual([0, 10]);
  });
  it("kiest de langste, dan het belangrijkste type, dan de hoogste zekerheid", () => {
    expect(losOverlapOp([d("DATUM", 0, 5), d("TELEFOON", 0, 10)]).map((x) => x.type)).toEqual(["TELEFOON"]);
    expect(losOverlapOp([d("DATUM", 0, 10), d("IBAN", 0, 10)]).map((x) => x.type)).toEqual(["IBAN"]);
    expect(losOverlapOp([d("BSN", 0, 9, 0.5), d("BSN", 0, 9, 0.95)])[0]!.zekerheid).toBe(0.95);
  });
});
