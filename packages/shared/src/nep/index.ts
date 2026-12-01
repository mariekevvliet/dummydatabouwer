// Helpers om geldige maar nep Nederlandse identifiers te maken (Faker kent ze niet).
// Voor fixtures, tests en de dummydatabouwer: niets hiervan verwijst naar een bestaand persoon.
import type { Faker } from "@faker-js/faker";
import { elfproef } from "../detect/validatie.js";

export function nepBsn(faker: Faker): string {
  for (;;) {
    const kandidaat = faker.string.numeric({ length: 9, allowLeadingZeros: false });
    if (elfproef(kandidaat)) return kandidaat;
  }
}

const BANKEN =["ABNA", "INGB", "RABO", "SNSB", "TRIO", "ASNB", "KNAB", "BUNQ"];

export function nepIban(faker: Faker): string {
  const bank = faker.helpers.arrayElement(BANKEN);
  const rekening = faker.string.numeric({ length: 10 });
  const bban = bank + rekening;
  const omgezet = (bban + "NL00").replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const ch of omgezet) rest = (rest * 10 + Number(ch)) % 97;
  const check = String(98 - rest).padStart(2, "0");
  return `NL${check}${bban}`;
}

/** Leesbare IBAN met spaties per vier tekens, zoals mensen hem typen. */
export function metSpaties(iban: string): string {
  return iban.replace(/(.{4})/g, "$1 ").trim();
}

export function nepPostcode(faker: Faker): string {
  const cijfers = faker.number.int({ min: 1000, max: 9999 });
  // SA, SD en SS worden in NL niet uitgegeven
  let letters: string;
  do letters = faker.string.alpha({ length: 2, casing: "upper" });
  while (["SA", "SD", "SS"].includes(letters));
  return `${cijfers} ${letters}`;
}

export function nepTelefoon(faker: Faker): string {
  const vorm = faker.number.int({ min: 0, max: 3 });
  const acht = faker.string.numeric({ length: 8 });
  switch (vorm) {
    case 0:
      return `06-${acht}`;
    case 1:
      return `+31 6 ${acht.slice(0, 4)} ${acht.slice(4)}`;
    case 2:
      return `040-${faker.string.numeric({ length: 7 })}`;
    default:
      return `0031${faker.string.numeric({ length: 9, allowLeadingZeros: false })}`;
  }
}

const KENTEKEN_LETTERS = "BDFGHJKLNPRSTVXZ".split("");

/** Sidecode 10: XX-999-X (geen klinkers, zoals de RDW). */
export function nepKenteken(faker: Faker): string {
  const l = () => faker.helpers.arrayElement(KENTEKEN_LETTERS);
  return `${l()}${l()}-${faker.string.numeric({ length: 3, allowLeadingZeros: false })}-${l()}`;
}

export function nepKvk(faker: Faker): string {
  return faker.string.numeric({ length: 8, allowLeadingZeros: false });
}
