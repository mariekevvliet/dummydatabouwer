import ExcelJS from "exceljs";
import { kolomNamen, type Bron, type Celwaarde, type Kolom, type Tabel } from "./tabel.js";

/** Formule met het eigen rijnummer vervangen door {r}: "ROUND(D5*0.21,2)" in rij 5 → "ROUND(D{r}*0.21,2)". */
export function formuleSjabloon(formule: string, rij: number): string {
  return formule.replace(/(?<![A-Za-z0-9_$])(\$?[A-Z]{1,3})(\d+)(?![A-Za-z0-9_(])/g, (m, kol: string, n: string) =>
    Number(n) === rij ? `${kol}{r}` : m,
  );
}

function celWaarde(cel: ExcelJS.Cell): { waarde: Celwaarde; formule?: string } {
  const v = cel.value;
  if (v === null || v === undefined) return { waarde: null };
  if (v instanceof Date) return { waarde: v };
  if (typeof v === "number" || typeof v === "boolean") return { waarde: v };
  if (typeof v === "string") return { waarde: v.trim() === "" ? null : v };
  if (typeof v === "object") {
    const o = v as unknown as Record<string, unknown>;
    if ("formula" in o || "sharedFormula" in o) {
      const f = typeof cel.formula === "string" && cel.formula ? cel.formula : String(o.formula ?? "");
      const r = o.result;
      const res: Celwaarde =
        r === undefined || r === null || (typeof r === "object" && !(r instanceof Date)) ? null : (r as Celwaarde);
      return { waarde: res, formule: f || undefined };
    }
    if (Array.isArray(o.richText)) return { waarde: (o.richText as { text: string }[]).map((t) => t.text).join("") };
    if (typeof o.text === "string") return { waarde: o.text };
    if ("error" in o) return { waarde: null };
  }
  return { waarde: String(v) };
}

export async function leesXlsx(data: Uint8Array | ArrayBuffer, bestand = "werkboek.xlsx"): Promise<Bron> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  const tabellen: Tabel[] = [];
  for (const ws of wb.worksheets) {
    const aantalKol = ws.actualColumnCount ? ws.columnCount : 0;
    if (!aantalKol) continue;
    const kopRij = ws.getRow(1);
    const namen = kolomNamen(Array.from({ length: aantalKol }, (_, i) => {
      const w = celWaarde(kopRij.getCell(i + 1)).waarde;
      return w instanceof Date ? w.toISOString().slice(0, 10) : w;
    }));
    // Rijen met minstens één gevulde cel; volledig lege rijen onderaan tellen niet mee.
    const rijNummers: number[] = [];
    for (let r = 2; r <= ws.rowCount; r++) if (ws.getRow(r).hasValues) rijNummers.push(r);

    const kolommen: Kolom[] = namen.map((naam, i) => {
      const k: Kolom = { naam, waarden: [] };
      const col = ws.getColumn(i + 1);
      if (col.hidden) k.verborgen = true;
      const sjablonen = new Set<string>();
      let metFormule = 0;
      for (const r of rijNummers) {
        const cel = ws.getRow(r).getCell(i + 1);
        const { waarde, formule } = celWaarde(cel);
        k.waarden.push(waarde);
        if (formule) {
          metFormule++;
          sjablonen.add(formuleSjabloon(formule, r));
        }
        if (k.numFmt === undefined && waarde !== null && cel.numFmt) k.numFmt = cel.numFmt;
      }
      if (metFormule === rijNummers.length && metFormule > 0 && sjablonen.size === 1) k.formule = [...sjablonen][0];
      return k;
    });
    const t: Tabel = { naam: ws.name, kolommen, rijen: rijNummers.length };
    if (ws.state && ws.state !== "visible") t.verborgen = true;
    tabellen.push(t);
  }
  return { bestand, soort: "xlsx", tabellen };
}
