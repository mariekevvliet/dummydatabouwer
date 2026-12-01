// Maakt fixtures/klantenbestand.xlsx en het bijbehorende manifest.
// Alle gegevens zijn nep (Faker nl, vaste seed). Draai opnieuw met: pnpm fixtures
//
// Het werkboek is bewust lastig: persoonsgegevens zitten ook op plekken waar je ze niet direct ziet.
// - drie tabbladen, waarvan één met een persoonsnaam in de tabbladnaam
// - een verborgen kolom (BSN)
// - opmerkingen bij cellen met namen en telefoonnummers
// - vrije tekst met namen midden in een zin
// - formules binnen en tussen tabbladen, een benoemd bereik
// - opmaak: kopstijl, valuta, datums, vastgezette rij
// - documenteigenschappen (auteur, bedrijf, manager)
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { fakerNL as faker } from "@faker-js/faker";
import ExcelJS from "exceljs";
import {
  metSpaties,
  nepBsn,
  nepIban,
  nepKenteken,
  nepKvk,
  nepPostcode,
  nepTelefoon,
} from "@dummydatabouwer/shared";

export const SEED = 20261130;
const AANTAL_KLANTEN = 25;
const AANTAL_ORDERS = 60;

const hier = path.dirname(fileURLToPath(import.meta.url));
export const WERKBOEK_PAD = path.resolve(hier, "..", "klantenbestand.xlsx");
export const MANIFEST_PAD = path.resolve(hier, "..", "klantenbestand.manifest.json");

/** Waar een persoonsgegeven in het werkboek terechtkomt. */
export type Vindplaats =
  | { soort: "cel"; blad: string; cel: string; verborgen?: boolean }
  | { soort: "vrije-tekst"; blad: string; cel: string }
  | { soort: "opmerking"; blad: string; cel: string }
  | { soort: "tabbladnaam"; blad: string }
  | { soort: "eigenschap"; eigenschap: string };

export interface Geplant {
  type: string;
  waarde: string;
  waar: Vindplaats;
}

export interface Manifest {
  seed: number;
  bladen: string[];
  verborgenKolommen: { blad: string; kolom: string }[];
  formules: { blad: string; cel: string; formule: string }[];
  benoemdeBereiken: string[];
  geplant: Geplant[];
}

const KOP = {
  font: { bold: true, color: { argb: "FFFFFFFF" } },
  fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF24837B" } },
} as const;

function utcDatum(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export async function maakWerkboek(): Promise<{ buffer: Buffer; manifest: Manifest }> {
  faker.seed(SEED);
  // Vaste referentiedatum: anders schuiven geboortedatums elke dag een dag op.
  faker.setDefaultRefDate(new Date(Date.UTC(2026, 10, 30, 12)));
  const geplant: Geplant[] = [];
  const formules: Manifest["formules"] = [];
  const plant = (type: string, waarde: string, waar: Vindplaats) => geplant.push({ type, waarde, waar });

  const wb = new ExcelJS.Workbook();
  const vastTijdstip = new Date(Date.UTC(2026, 10, 30, 9, 0, 0));
  wb.created = vastTijdstip;
  wb.modified = vastTijdstip;

  const auteur = faker.person.fullName();
  const laatstBewerkt = faker.person.fullName();
  const manager = faker.person.fullName();
  const bedrijf = faker.company.name();
  wb.creator = auteur;
  wb.lastModifiedBy = laatstBewerkt;
  wb.manager = manager;
  wb.company = bedrijf;
  wb.title = `Klantenbestand ${bedrijf}`;
  wb.calcProperties.fullCalcOnLoad = true; // Excel rekent de formules opnieuw bij openen
  plant("PERSOON", auteur, { soort: "eigenschap", eigenschap: "creator" });
  plant("PERSOON", laatstBewerkt, { soort: "eigenschap", eigenschap: "lastModifiedBy" });
  plant("PERSOON", manager, { soort: "eigenschap", eigenschap: "manager" });
  plant("ORGANISATIE", bedrijf, { soort: "eigenschap", eigenschap: "company" });

  const collegas = Array.from({ length: 4 }, () => faker.person.firstName());

  // ---------- Tabblad 1: Klanten ----------
  const klanten = wb.addWorksheet("Klanten", { views: [{ state: "frozen", ySplit: 1 }] });
  klanten.columns = [
    { header: "KlantID", key: "id", width: 10 },
    { header: "Naam", key: "naam", width: 24 },
    { header: "E-mail", key: "email", width: 30 },
    { header: "Telefoon", key: "tel", width: 16 },
    { header: "BSN", key: "bsn", width: 12, hidden: true },
    { header: "IBAN", key: "iban", width: 24 },
    { header: "Adres", key: "adres", width: 26 },
    { header: "Postcode", key: "pc", width: 10 },
    { header: "Woonplaats", key: "plaats", width: 16 },
    { header: "Geboortedatum", key: "geb", width: 14, style: { numFmt: "dd-mm-yyyy" } },
    { header: "Kenteken", key: "kenteken", width: 11 },
    { header: "Bedrijf", key: "bedrijf", width: 22 },
    { header: "KvK", key: "kvk", width: 11 },
    { header: "Klant sinds", key: "sinds", width: 12, style: { numFmt: "dd-mm-yyyy" } },
    { header: "Segment", key: "segment", width: 10 },
    { header: "Opmerking", key: "opm", width: 60 },
  ];
  klanten.getRow(1).eachCell((c) => {
    c.font = KOP.font;
    c.fill = KOP.fill;
  });

  const klantIds: string[] = [];
  const klantNamen: string[] = [];
  for (let i = 0; i < AANTAL_KLANTEN; i++) {
    const r = i + 2;
    const voornaam = faker.person.firstName();
    const achternaam = faker.person.lastName();
    const naam = `${voornaam} ${achternaam}`;
    const id = `KL-${String(i + 1).padStart(5, "0")}`;
    const email = faker.internet.email({ firstName: voornaam, lastName: achternaam, provider: faker.helpers.arrayElement(["example.com", "example.net", "example.org"]) }).toLowerCase();
    const tel = nepTelefoon(faker);
    const bsn = nepBsn(faker);
    const iban = i % 3 === 0 ? metSpaties(nepIban(faker)) : nepIban(faker);
    const adres = `${faker.location.street()} ${faker.location.buildingNumber()}`;
    const pc = nepPostcode(faker);
    const plaats = faker.location.city();
    const geb = utcDatum(faker.date.birthdate({ mode: "age", min: 18, max: 85 }));
    const kenteken = i % 2 === 0 ? nepKenteken(faker) : "";
    const zakelijk = i % 4 === 0;
    const bedr = zakelijk ? faker.company.name() : "";
    const kvk = zakelijk ? nepKvk(faker) : "";
    const sinds = utcDatum(faker.date.between({ from: "2015-01-01", to: "2026-06-30" }));
    const segment = faker.helpers.weightedArrayElement([
      { value: "Brons", weight: 5 },
      { value: "Zilver", weight: 3 },
      { value: "Goud", weight: 1 },
    ]);
    const collega = faker.helpers.arrayElement(collegas);
    const opm = faker.helpers.arrayElement([
      `${collega} heeft ${voornaam} gebeld, terugbellen op ${tel}.`,
      `Volgens ${voornaam} klopt het adres niet meer; nieuwe post naar ${pc}.`,
      `Geen bijzonderheden.`,
      `Klacht over levering, ${collega} handelt af met mevrouw/meneer ${achternaam}.`,
      `Betaalt soms vanaf een ander rekeningnummer.`,
    ]);

    klanten.addRow({ id, naam, email, tel, bsn, iban, adres, pc, plaats, geb, kenteken, bedrijf: bedr, kvk, sinds, segment, opm });
    klantIds.push(id);
    klantNamen.push(naam);

    plant("PERSOON", naam, { soort: "cel", blad: "Klanten", cel: `B${r}` });
    plant("EMAIL", email, { soort: "cel", blad: "Klanten", cel: `C${r}` });
    plant("TELEFOON", tel, { soort: "cel", blad: "Klanten", cel: `D${r}` });
    plant("BSN", bsn, { soort: "cel", blad: "Klanten", cel: `E${r}`, verborgen: true });
    plant("IBAN", iban, { soort: "cel", blad: "Klanten", cel: `F${r}` });
    plant("ADRES", adres, { soort: "cel", blad: "Klanten", cel: `G${r}` });
    plant("POSTCODE", pc, { soort: "cel", blad: "Klanten", cel: `H${r}` });
    plant("PLAATS", plaats, { soort: "cel", blad: "Klanten", cel: `I${r}` });
    plant("DATUM", geb.toISOString().slice(0, 10), { soort: "cel", blad: "Klanten", cel: `J${r}` });
    if (kenteken) plant("KENTEKEN", kenteken, { soort: "cel", blad: "Klanten", cel: `K${r}` });
    if (bedr) plant("ORGANISATIE", bedr, { soort: "cel", blad: "Klanten", cel: `L${r}` });
    if (kvk) plant("KVK", kvk, { soort: "cel", blad: "Klanten", cel: `M${r}` });
    for (const [type, w] of [
      ["PERSOON", collega],
      ["PERSOON", voornaam],
      ["PERSOON", achternaam],
      ["TELEFOON", tel],
      ["POSTCODE", pc],
    ] as const) {
      if (opm.includes(w)) plant(type, w, { soort: "vrije-tekst", blad: "Klanten", cel: `P${r}` });
    }

    // opmerking (notitie) bij elke vijfde klant
    if (i % 5 === 0) {
      const nTel = nepTelefoon(faker);
      const tekst = `${collega}: ${voornaam} wil liever gebeld worden op ${nTel}.`;
      klanten.getCell(`B${r}`).note = tekst;
      plant("PERSOON", collega, { soort: "opmerking", blad: "Klanten", cel: `B${r}` });
      plant("PERSOON", voornaam, { soort: "opmerking", blad: "Klanten", cel: `B${r}` });
      plant("TELEFOON", nTel, { soort: "opmerking", blad: "Klanten", cel: `B${r}` });
    }
  }
  const laatsteKlantRij = AANTAL_KLANTEN + 1;
  wb.definedNames.add(`Klanten!$A$2:$P$${laatsteKlantRij}`, "KlantenLijst");

  // ---------- Tabblad 2: Orders ----------
  const orders = wb.addWorksheet("Orders", { views: [{ state: "frozen", ySplit: 1 }] });
  orders.columns = [
    { header: "OrderID", key: "oid", width: 10 },
    { header: "KlantID", key: "kid", width: 10 },
    { header: "Datum", key: "datum", width: 12, style: { numFmt: "dd-mm-yyyy" } },
    { header: "Bedrag excl.", key: "bedrag", width: 13, style: { numFmt: '"€" #,##0.00' } },
    { header: "BTW", key: "btw", width: 11, style: { numFmt: '"€" #,##0.00' } },
    { header: "Totaal", key: "totaal", width: 13, style: { numFmt: '"€" #,##0.00' } },
    { header: "Status", key: "status", width: 12 },
    { header: "Contactpersoon", key: "contact", width: 22 },
  ];
  orders.getRow(1).eachCell((c) => {
    c.font = KOP.font;
    c.fill = KOP.fill;
  });
  for (let i = 0; i < AANTAL_ORDERS; i++) {
    const r = i + 2;
    const k = faker.number.int({ min: 0, max: AANTAL_KLANTEN - 1 });
    const bedrag = faker.number.float({ min: 15, max: 2500, fractionDigits: 2 });
    const btw = Math.round(bedrag * 0.21 * 100) / 100;
    orders.addRow({
      oid: `ORD-${String(1000 + i)}`,
      kid: klantIds[k],
      datum: utcDatum(faker.date.between({ from: "2025-01-01", to: "2026-11-15" })),
      bedrag,
      btw: { formula: `ROUND(D${r}*0.21,2)`, result: btw },
      totaal: { formula: `D${r}+E${r}`, result: Math.round((bedrag + btw) * 100) / 100 },
      status: faker.helpers.arrayElement(["Open", "Verzonden", "Betaald", "Geannuleerd"]),
      contact: klantNamen[k],
    });
    formules.push({ blad: "Orders", cel: `E${r}`, formule: `ROUND(D${r}*0.21,2)` });
    formules.push({ blad: "Orders", cel: `F${r}`, formule: `D${r}+E${r}` });
    plant("PERSOON", klantNamen[k]!, { soort: "cel", blad: "Orders", cel: `H${r}` });
  }
  const laatsteOrderRij = AANTAL_ORDERS + 1;

  // ---------- Tabblad 3: dossier met een naam in de tabbladnaam ----------
  const accountmanager = faker.person.lastName();
  const dossierNaam = `Dossier ${accountmanager}`;
  plant("PERSOON", accountmanager, { soort: "tabbladnaam", blad: dossierNaam });
  const dossier = wb.addWorksheet(dossierNaam);
  dossier.columns = [
    { header: "KlantID", key: "kid", width: 10 },
    { header: "Naam", key: "naam", width: 24 },
    { header: "Aantal orders", key: "n", width: 14 },
    { header: "Omzet incl.", key: "omzet", width: 14, style: { numFmt: '"€" #,##0.00' } },
  ];
  dossier.getRow(1).eachCell((c) => {
    c.font = KOP.font;
    c.fill = KOP.fill;
  });
  for (let i = 0; i < 8; i++) {
    const r = i + 2;
    const fNaam = `VLOOKUP(A${r},KlantenLijst,2,FALSE)`;
    const fN = `COUNTIF(Orders!$B$2:$B$${laatsteOrderRij},A${r})`;
    const fOmzet = `SUMIF(Orders!$B$2:$B$${laatsteOrderRij},A${r},Orders!$F$2:$F$${laatsteOrderRij})`;
    dossier.getCell(`A${r}`).value = klantIds[i]!;
    dossier.getCell(`B${r}`).value = { formula: fNaam, result: klantNamen[i]! };
    dossier.getCell(`C${r}`).value = { formula: fN, result: 0 };
    dossier.getCell(`D${r}`).value = { formula: fOmzet, result: 0 };
    formules.push({ blad: dossierNaam, cel: `B${r}`, formule: fNaam });
    formules.push({ blad: dossierNaam, cel: `C${r}`, formule: fN });
    formules.push({ blad: dossierNaam, cel: `D${r}`, formule: fOmzet });
  }
  dossier.getCell("A11").value = "Totaal";
  dossier.getCell("A11").font = { bold: true };
  const fTotaal = `SUM(Orders!F2:F${laatsteOrderRij})`;
  dossier.getCell("D11").value = { formula: fTotaal, result: 0 };
  formules.push({ blad: dossierNaam, cel: "D11", formule: fTotaal });

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  const manifest: Manifest = {
    seed: SEED,
    bladen: ["Klanten", "Orders", dossierNaam],
    verborgenKolommen: [{ blad: "Klanten", kolom: "E" }],
    formules,
    benoemdeBereiken: ["KlantenLijst"],
    geplant,
  };
  return { buffer, manifest };
}

// Direct aanroepen schrijft de bestanden weg.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { buffer, manifest } = await maakWerkboek();
  await writeFile(WERKBOEK_PAD, buffer);
  await writeFile(MANIFEST_PAD, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Geschreven: ${WERKBOEK_PAD}`);
  console.log(`Geplante persoonsgegevens: ${manifest.geplant.length}, formules: ${manifest.formules.length}`);
}
