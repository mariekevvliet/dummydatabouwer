export * from "./tabel.js";
export { leesCsv, leesJson } from "./tekstbronnen.js";
export { leesXlsx, formuleSjabloon } from "./xlsx.js";

import type { Bron } from "./tabel.js";
import { leesCsv, leesJson } from "./tekstbronnen.js";
import { leesXlsx } from "./xlsx.js";

/** Kiest de lezer op extensie. Werkt in de browser en in Node (geen bestandssysteem nodig). */
export async function leesTabelBestand(bestand: string, data: Uint8Array): Promise<Bron> {
  const ext = bestand.toLowerCase().replace(/^.*\./, "");
  const tekst = () => new TextDecoder("utf-8").decode(data);
  switch (ext) {
    case "xlsx":
    case "xlsm":
      return leesXlsx(data, bestand);
    case "csv":
    case "tsv":
    case "txt":
      return leesCsv(tekst(), bestand);
    case "json":
      return leesJson(tekst(), bestand);
    case "xls":
      throw new Error(`${bestand}: oude .xls wordt niet ondersteund. Open het in Excel en sla het op als .xlsx.`);
    default:
      throw new Error(`${bestand}: onbekend bestandstype. Gebruik .xlsx, .csv of .json.`);
  }
}
export { schrijfXlsx, schrijfCsv, schrijfJson } from "./schrijf.js";
