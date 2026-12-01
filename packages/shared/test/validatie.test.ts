import { describe, expect, it } from "vitest";
import { fakerNL as faker } from "@faker-js/faker";
import { elfproef, isGeldigeDatum, isGeldigeIban, isIPv4, isIPv6, mod97 } from "../src/detect/validatie.js";
import { metSpaties, nepBsn, nepIban } from "../src/nep/index.js";

describe("elfproef (BSN)", () => {
  it("keurt het bekende test-BSN 111222333 goed", () => {
    expect(elfproef("111222333")).toBe(true);
  });
  it("keurt een getal met één cijfer verschil af", () => {
    expect(elfproef("111222334")).toBe(false);
  });
  it("keurt nullen, te kort en te lang af", () => {
    expect(elfproef("000000000")).toBe(false);
    expect(elfproef("11122233")).toBe(false);
    expect(elfproef("1112223330")).toBe(false);
    expect(elfproef("11122233a")).toBe(false);
  });
  it("keurt 200 Faker-BSN's goed", () => {
    faker.seed(1);
    for (let i = 0; i < 200; i++) expect(elfproef(nepBsn(faker))).toBe(true);
  });
});

describe("mod-97 (IBAN)", () => {
  it("keurt het standaardvoorbeeld goed, ook met spaties en kleine letters", () => {
    expect(mod97("NL91ABNA0417164300")).toBe(true);
    expect(isGeldigeIban("NL91 ABNA 0417 1643 00")).toBe(true);
    expect(isGeldigeIban("nl91abna0417164300")).toBe(true);
  });
  it("keurt een tikfout af", () => {
    expect(isGeldigeIban("NL91ABNA0417164301")).toBe(false);
    expect(isGeldigeIban("NL19ABNA0417164300")).toBe(false);
  });
  it("controleert de lengte per land", () => {
    expect(isGeldigeIban("BE68539007547034")).toBe(true);
    expect(isGeldigeIban("DE89370400440532013000")).toBe(true);
    expect(isGeldigeIban("NL91ABNA04171643000")).toBe(false);
  });
  it("keurt 200 Faker-IBANs goed", () => {
    faker.seed(2);
    for (let i = 0; i < 200; i++) {
      const iban = nepIban(faker);
      expect(isGeldigeIban(iban)).toBe(true);
      expect(isGeldigeIban(metSpaties(iban))).toBe(true);
    }
  });
});

describe("IP-adressen", () => {
  it("IPv4", () => {
    expect(isIPv4("192.168.1.10")).toBe(true);
    expect(isIPv4("8.8.8.8")).toBe(true);
    expect(isIPv4("256.1.1.1")).toBe(false);
    expect(isIPv4("1.2.3")).toBe(false);
    expect(isIPv4("01.2.3.4")).toBe(false);
  });
  it("IPv6", () => {
    expect(isIPv6("2001:0db8:85a3:0000:0000:8a2e:0370:7334")).toBe(true);
    expect(isIPv6("2001:db8::1")).toBe(true);
    expect(isIPv6("::1")).toBe(true);
    expect(isIPv6("12:30:45")).toBe(false);
    expect(isIPv6("1::2::3")).toBe(false);
    expect(isIPv6("12345::1")).toBe(false);
  });
});

describe("datums", () => {
  it("kent schrikkeljaren en maandlengtes", () => {
    expect(isGeldigeDatum(29, 2, 2024)).toBe(true);
    expect(isGeldigeDatum(29, 2, 2025)).toBe(false);
    expect(isGeldigeDatum(31, 4, 2025)).toBe(false);
    expect(isGeldigeDatum(0, 1, 2025)).toBe(false);
    expect(isGeldigeDatum(1, 13, 2025)).toBe(false);
  });
});
