// Tabellen wegschrijven naar .xlsx, .csv en .json. Werkt in de browser en in Node.
import ExcelJS from "exceljs";
import type { Bron, Celwaarde, Tabel } from "./tabel.js";

const KOP_KLEUR = "FF24837B";

const isMiddernacht = (d: Date) => d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;

export async function schrijfXlsx(bron: Bron): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "dummydatabouwer";
  wb.created = new Date(0);
  wb.modified = new Date(0);
  wb.calcProperties.fullCalcOnLoad = true;
  for (const t of bron.tabellen) {
    const ws = wb.addWorksheet(t.naam.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
    if (t.verborgen) ws.state = "hidden";
    ws.columns = t.kolommen.map((k, i) => ({
      header: k.naam,
      key: `k${i}`,
      width: Math.min(40, Math.max(10, k.naam.length + 2)),
      hidden: k.verborgen ?? false,
    }));
    ws.getRow(1).eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: KOP_KLEUR } };
    });
    for (let r = 0; r < t.rijen; r++) {
      const rij = ws.getRow(r + 2);
      t.kolommen.forEach((k, i) => {
        const w = k.waarden[r] ?? null;
        const cel = rij.getCell(i + 1);
        if (k.formule) {
          cel.value = { formula: k.formule.replace(/\{r\}/g, String(r + 2)), result: w === null ? undefined : (w as number) } as ExcelJS.CellFormulaValue;
        } else if (w !== null) {
          cel.value = w;
        }
        if (k.numFmt) cel.numFmt = k.numFmt;
        else if (w instanceof Date) cel.numFmt = isMiddernacht(w) ? "dd-mm-yyyy" : "dd-mm-yyyy hh:mm";
      });
    }
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

function csvWaarde(w: Celwaarde): string {
  if (w === null) return "";
  if (w instanceof Date) {
    if (isMiddernacht(w)) {
      const d = w.toISOString();
      return `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}`;
    }
    return w.toISOString().slice(0, 19);
  }
  if (typeof w === "number") return String(w).replace(".", ",");
  const s = String(w);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV zoals Nederlandse Excel hem graag opent: puntkomma, decimale komma, dd-mm-jjjj. */
export function schrijfCsv(tabel: Tabel): string {
  const regels = [tabel.kolommen.map((k) => csvWaarde(k.naam)).join(";")];
  for (let r = 0; r < tabel.rijen; r++) regels.push(tabel.kolommen.map((k) => csvWaarde(k.waarden[r] ?? null)).join(";"));
  return regels.join("\n") + "\n";
}

function jsonWaarde(w: Celwaarde): unknown {
  if (w instanceof Date) return isMiddernacht(w) ? w.toISOString().slice(0, 10) : w.toISOString();
  return w;
}

function rijen(t: Tabel): Record<string, unknown>[] {
  return Array.from({ length: t.rijen }, (_, r) => Object.fromEntries(t.kolommen.map((k) => [k.naam, jsonWaarde(k.waarden[r] ?? null)])));
}

/** Eén tabel: een lijst van objecten. Meerdere: een object met per tabel een lijst. */
export function schrijfJson(bron: Bron): string {
  const data = bron.tabellen.length === 1 ? rijen(bron.tabellen[0]!) : Object.fromEntries(bron.tabellen.map((t) => [t.naam, rijen(t)]));
  return JSON.stringify(data, null, 2) + "\n";
}
