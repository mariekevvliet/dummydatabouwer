// Tests per herkenner. Elke herkenner krijgt: bekende vormen, Faker-gegenereerde waarden in een zin,
// en valse positieven die hij moet laten liggen.
import { describe, expect, it } from "vitest";
import { fakerNL as faker } from "@faker-js/faker";
import {
  adresHerkenner,
  bsnHerkenner,
  datumHerkenner,
  emailHerkenner,
  ibanHerkenner,
  ipHerkenner,
  kentekenHerkenner,
  kvkHerkenner,
  postcodeHerkenner,
  telefoonHerkenner,
  urlHerkenner,
  woordenlijstHerkenner,
  type Herkenner,
} from "../src/detect/index.js";
import { metSpaties, nepBsn, nepIban, nepKenteken, nepKvk, nepPostcode, nepTelefoon } from "../src/nep/index.js";

const teksten = (h: Herkenner, s: string) => h.vind(s).map((d) => d.tekst);
const normaal = (h: Herkenner, s: string) => h.vind(s).map((d) => d.genormaliseerd);

/** Zet een waarde midden in een zin en kijk of precies die waarde gevonden wordt. */
function vindtInZin(h: Herkenner, waarde: string) {
  const zin = `Graag even contact, zie ${waarde}. Groet!`;
  const gevonden = h.vind(zin);
  return gevonden.length === 1 && gevonden[0]!.tekst === waarde && zin.slice(gevonden[0]!.start, gevonden[0]!.eind) === waarde;
}

describe("e-mail", () => {
  it("vindt gewone adressen, ook aan het eind van een zin", () => {
    expect(teksten(emailHerkenner, "Mail naar jan.de-vries+test@voorbeeld.nl.")).toEqual(["jan.de-vries+test@voorbeeld.nl"]);
    expect(teksten(emailHerkenner, "(ömer@bedrijf.co.uk)")).toEqual(["ömer@bedrijf.co.uk"]);
  });
  it("normaliseert naar kleine letters", () => {
    expect(normaal(emailHerkenner, "Jan@Voorbeeld.NL")).toEqual(["jan@voorbeeld.nl"]);
  });
  it("laat losse @ en handles liggen", () => {
    expect(teksten(emailHerkenner, "volg @breinpaleis of mail@ niemand")).toEqual([]);
  });
  it("vindt 100 Faker-adressen", () => {
    faker.seed(10);
    for (let i = 0; i < 100; i++) expect(vindtInZin(emailHerkenner, faker.internet.email())).toBe(true);
  });
});

describe("telefoon", () => {
  it.each([
    ["06-12345678", "+31612345678"],
    ["06 1234 5678", "+31612345678"],
    ["0612345678", "+31612345678"],
    ["+31 6 12345678", "+31612345678"],
    ["+31 (0)6 12345678", "+31612345678"],
    ["0031612345678", "+31612345678"],
    ["020-1234567", "+31201234567"],
    ["(0772) 263747", "+31772263747"],
    ["040 123 4567", "+31401234567"],
    ["0800-1234", "+318001234"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("%s → %s", (vorm, e164) => {
    expect(teksten(telefoonHerkenner, `Bel ${vorm} vandaag`)).toEqual([vorm]);
    expect(normaal(telefoonHerkenner, `Bel ${vorm} vandaag`)).toEqual([e164]);
  });
  it("splitst twee nummers achter elkaar", () => {
    expect(teksten(telefoonHerkenner, "06-12345678, 020-1234567")).toEqual(["06-12345678", "020-1234567"]);
  });
  it("laat datums, tijden, BSN's, bedragen en jaartallen liggen", () => {
    for (const s of ["op 05-11-2026 10:00", "BSN 111222333", "kost 1234567 euro", "in 2026", "tussen 1990-2026", "postcode 1234 AB"]) {
      expect(teksten(telefoonHerkenner, s), s).toEqual([]);
    }
  });
  it("vindt 100 Faker-nummers in verschillende notaties", () => {
    faker.seed(11);
    for (let i = 0; i < 100; i++) {
      expect(vindtInZin(telefoonHerkenner, nepTelefoon(faker))).toBe(true);
      expect(vindtInZin(telefoonHerkenner, faker.phone.number())).toBe(true);
    }
  });
});

describe("BSN", () => {
  it("vindt geldige BSN's in de gangbare notaties", () => {
    expect(normaal(bsnHerkenner, "nr 111222333")).toEqual(["111222333"]);
    expect(normaal(bsnHerkenner, "nr 1112.22.333")).toEqual(["111222333"]);
    expect(normaal(bsnHerkenner, "nr 111 222 333")).toEqual(["111222333"]);
  });
  it("laat 9 cijfers zonder elfproef liggen", () => {
    expect(teksten(bsnHerkenner, "ordernummer 111222334")).toEqual([]);
  });
  it("markeert een ongeldig nummer wel als er 'BSN' bij staat (liever te veel)", () => {
    const [d] = bsnHerkenner.vind("BSN: 111222334");
    expect(d?.tekst).toBe("111222334");
    expect(d!.zekerheid).toBeLessThan(0.8);
  });
  it("vindt een 8-cijferig BSN (voorloopnul weg) alleen met context", () => {
    // 012345672 is elfproef-geldig; zonder voorloopnul 12345672
    expect(teksten(bsnHerkenner, "burgerservicenummer 12345672")).toEqual(["12345672"]);
    expect(teksten(bsnHerkenner, "artikel 12345672")).toEqual([]);
  });
  it("laat langere getallen liggen", () => {
    expect(teksten(bsnHerkenner, "1112223330 en a111222333")).toEqual([]);
  });
  it("vindt 100 Faker-BSN's", () => {
    faker.seed(12);
    for (let i = 0; i < 100; i++) expect(vindtInZin(bsnHerkenner, nepBsn(faker))).toBe(true);
  });
});

describe("IBAN", () => {
  it("vindt IBAN met en zonder spaties en stopt op de juiste plek", () => {
    expect(teksten(ibanHerkenner, "Maak over naar NL91 ABNA 0417 1643 00 en dank")).toEqual(["NL91 ABNA 0417 1643 00"]);
    expect(teksten(ibanHerkenner, "IBAN NL91ABNA0417164300.")).toEqual(["NL91ABNA0417164300"]);
    expect(normaal(ibanHerkenner, "nl91 abna 0417 1643 00")).toEqual(["NL91ABNA0417164300"]);
  });
  it("vindt buitenlandse IBANs", () => {
    expect(teksten(ibanHerkenner, "BE68 5390 0754 7034 of DE89370400440532013000")).toEqual([
      "BE68 5390 0754 7034",
      "DE89370400440532013000",
    ]);
  });
  it("markeert een NL-IBAN met tikfout met lage zekerheid", () => {
    const [d] = ibanHerkenner.vind("NL91ABNA0417164301");
    expect(d?.tekst).toBe("NL91ABNA0417164301");
    expect(d!.zekerheid).toBeLessThan(0.8);
  });
  it("laat gewone woorden met cijfers liggen", () => {
    expect(teksten(ibanHerkenner, "AB12 is geen rekening, CO2 ook niet")).toEqual([]);
  });
  it("vindt 100 Faker-IBANs", () => {
    faker.seed(13);
    for (let i = 0; i < 100; i++) {
      const iban = nepIban(faker);
      expect(vindtInZin(ibanHerkenner, iban)).toBe(true);
      expect(vindtInZin(ibanHerkenner, metSpaties(iban))).toBe(true);
    }
  });
});

describe("postcode", () => {
  it("vindt postcodes met en zonder spatie", () => {
    expect(normaal(postcodeHerkenner, "5611 AZ Eindhoven en 5611AZ en 5611az")).toEqual(["5611 AZ", "5611 AZ", "5611 AZ"]);
  });
  it("laat SA/SD/SS, jaartallen met lidwoord en bedragen liggen", () => {
    for (const s of ["1234 SS", "in 2024 de beste", "5000 EUR", "0123 AB", "12345 AB"]) {
      expect(teksten(postcodeHerkenner, s), s).toEqual([]);
    }
  });
  it("vindt 100 Faker-postcodes", () => {
    faker.seed(14);
    for (let i = 0; i < 100; i++) expect(vindtInZin(postcodeHerkenner, nepPostcode(faker))).toBe(true);
  });
});

describe("KvK-nummer", () => {
  it("vindt 8 cijfers alleen met een contextwoord", () => {
    expect(teksten(kvkHerkenner(), "KvK-nummer: 12345678")).toEqual(["12345678"]);
    expect(teksten(kvkHerkenner(), "ingeschreven bij de Kamer van Koophandel onder 1234 5678")).toEqual(["1234 5678"]);
    expect(teksten(kvkHerkenner(), "factuur 12345678")).toEqual([]);
  });
  it("vindt ze zonder context als de kolom al KvK heet", () => {
    expect(teksten(kvkHerkenner({ zonderContext: true }), "12345678")).toEqual(["12345678"]);
  });
  it("vindt 50 Faker-KvK-nummers met context", () => {
    faker.seed(15);
    for (let i = 0; i < 50; i++) {
      const k = nepKvk(faker);
      expect(teksten(kvkHerkenner(), `KvK ${k}`)).toEqual([k]);
    }
  });
});

describe("kenteken", () => {
  it.each(["AB-12-34", "12-34-AB", "12-AB-34", "AB-12-CD", "AB-CD-12", "12-AB-CD", "12-ABC-3", "1-ABC-23", "AB-123-C", "A-123-BC", "ABC-12-D", "A-12-BCD", "1-AB-234", "123-AB-4"])(
    "sidecode %s",
    (k) => {
      expect(teksten(kentekenHerkenner, `auto met ${k} op straat`)).toEqual([k]);
    },
  );
  it("normaliseert naar hoofdletters", () => {
    expect(normaal(kentekenHerkenner, "jj-438-b")).toEqual(["JJ-438-B"]);
  });
  it("laat datums, gemengde schrijfwijze en woorden met streepjes liggen", () => {
    for (const s of ["12-03-26", "Ab-123-C", "e-mail", "COVID-19", "A-1-B"]) expect(teksten(kentekenHerkenner, s), s).toEqual([]);
  });
  it("vindt 100 Faker-kentekens", () => {
    faker.seed(16);
    for (let i = 0; i < 100; i++) expect(vindtInZin(kentekenHerkenner, nepKenteken(faker))).toBe(true);
  });
});

describe("datum", () => {
  it.each([
    ["12-03-1985", "1985-03-12"],
    ["12/3/1985", "1985-03-12"],
    ["12.03.1985", "1985-03-12"],
    ["1985-03-12", "1985-03-12"],
    ["12 maart 1985", "1985-03-12"],
    ["12 mrt. 1985", "1985-03-12"],
    ["March 12, 1985", "1985-03-12"],
    ["12th March 1985", "1985-03-12"],
    ["3-4-85", "1985-04-03"],
  ])("%s → %s", (vorm, iso) => {
    expect(normaal(datumHerkenner(), `datum ${vorm} hier`)).toEqual([iso]);
  });
  it("laat onmogelijke datums en versienummers liggen", () => {
    for (const s of ["31-02-2020", "13/13/2020", "versie 1.2.34", "1-2-3"]) expect(teksten(datumHerkenner(), s), s).toEqual([]);
  });
  it("geeft een geboortedatum hogere zekerheid", () => {
    const [gewoon] = datumHerkenner().vind("vergadering 12-03-2026");
    const [geb] = datumHerkenner().vind("geboren op 12-03-1985");
    expect(geb!.zekerheid).toBeGreaterThan(gewoon!.zekerheid);
    expect(geb!.reden).toMatch(/geboorte/);
  });
  it("kan alleen geboortedatums melden", () => {
    const h = datumHerkenner({ alleenMetContext: true });
    expect(teksten(h, "vergadering 12-03-2026, geb. 01-02-1980")).toEqual(["01-02-1980"]);
  });
});

describe("IP-adres", () => {
  it("vindt IPv4 en IPv6", () => {
    expect(teksten(ipHerkenner, "van 192.168.1.10 en 2001:db8::1 en ::1.")).toEqual(["192.168.1.10", "2001:db8::1", "::1"]);
  });
  it("laat tijden, datums en te grote getallen liggen", () => {
    for (const s of ["om 12:30:45", "op 12.03.2026", "999.1.1.1"]) expect(teksten(ipHerkenner, s), s).toEqual([]);
  });
});

describe("URL met persoonsdata", () => {
  it("vindt URLs met persoonsgegevens of profielen", () => {
    for (const u of [
      "https://example.org/reset?email=jan%40voorbeeld.nl",
      "https://shop.nl/order?klantid=123&naam=Jan",
      "https://www.linkedin.com/in/jan-de-vries-123",
      "https://example.org/u/jan@voorbeeld.nl/profiel",
      "https://mastodon.social/@janvries",
      "https://app.nl/login?token=abc123",
    ]) {
      expect(teksten(urlHerkenner, `zie ${u}.`), u).toEqual([u]);
    }
  });
  it("laat gewone URLs liggen", () => {
    expect(teksten(urlHerkenner, "zie https://www.rijksoverheid.nl/onderwerpen/privacy en www.fontys.nl")).toEqual([]);
  });
});

describe("adres", () => {
  it.each(["Boslaan 135a", "Veenstraweg 182 II", "van der Bergstraat 83", "de Vriesgracht 7", "Burgemeester de Withstraat 12", "Prins Hendrikkade 1-3", "Kerkstraat 5 bis", "221B Baker Street", "10 Downing St"])(
    "%s",
    (a) => {
      expect(teksten(adresHerkenner, `Adres: ${a}, sinds kort.`)).toEqual([a]);
    },
  );
  it("pakt het voorzetsel of het zinsbegin niet mee", () => {
    expect(teksten(adresHerkenner, "In de Kerkstraat 5 woont niemand.")).toEqual(["Kerkstraat 5"]);
  });
  it("laat gewone zinnen met getallen liggen", () => {
    for (const s of ["We lopen 5 km door het park", "naar de markt 5 keer", "Hoofdstuk 3"]) expect(teksten(adresHerkenner, s), s).toEqual([]);
  });
  it("vindt minstens 90% van 200 Faker-adressen", () => {
    faker.seed(17);
    let raak = 0;
    const gemist: string[] = [];
    for (let i = 0; i < 200; i++) {
      const a = faker.location.streetAddress();
      if (vindtInZin(adresHerkenner, a)) raak++;
      else gemist.push(a);
    }
    expect(raak, `gemist: ${gemist.slice(0, 10).join(" | ")}`).toBeGreaterThanOrEqual(180);
  });
});

describe("eigen woordenlijst", () => {
  const h = woordenlijstHerkenner([
    "Project Zeeleeuw",
    { term: "Ömer", type: "PERSOON" },
    "ACME",
    { term: "de Vries", type: "PERSOON" },
  ]);
  it("vindt termen ongeacht hoofdletters, langste eerst", () => {
    expect(teksten(h, "Over project zeeleeuw en ACME-klant acme sprak ömer.")).toEqual(["project zeeleeuw", "ACME", "acme", "ömer"]);
  });
  it("gebruikt het opgegeven type, standaard TERM", () => {
    expect(h.vind("Ömer en ACME").map((d) => d.type)).toEqual(["PERSOON", "TERM"]);
  });
  it("matcht alleen hele woorden en tolereert extra spaties", () => {
    expect(teksten(h, "ACMEnet en Project   Zeeleeuw en De Vriesstraat")).toEqual(["Project   Zeeleeuw"]);
  });
  it("kan hoofdlettergevoelig", () => {
    const hg = woordenlijstHerkenner(["ACME"], { hoofdlettergevoelig: true });
    expect(teksten(hg, "acme ACME")).toEqual(["ACME"]);
  });
  it("normaliseert naar de term uit de lijst", () => {
    expect(normaal(h, "PROJECT ZEELEEUW")).toEqual(["Project Zeeleeuw"]);
  });
});
