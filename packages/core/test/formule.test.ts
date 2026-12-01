import { describe, expect, it } from "vitest";
import { berekenFormule } from "../src/formule.js";

const rij = { A: 10, B: 2.5, C: null, D: 1234.5678 } as Record<string, number | null>;
const ref = (kol: string) => rij[kol] ?? null;

describe("berekenFormule", () => {
  it.each([
    ["A{r}+B{r}", 12.5],
    ["A{r}*B{r}-1", 24],
    ["(A{r}+B{r})*2", 25],
    ["-A{r}+3", -7],
    ["A{r}/4", 2.5],
    ["ROUND(D{r}*0.21,2)", 259.26],
    ["ROUND(D{r},0)", 1235],
    ["ABS(-A{r})", 10],
    ["MAX(A{r},B{r},3)", 10],
    ["MIN(A{r},B{r})", 2.5],
    ["SUM(A{r},B{r},1)", 13.5],
    ["$A{r}*2", 20],
    ["A{r}*1.5e1", 150],
  ])("%s = %s", (f, verwacht) => {
    expect(berekenFormule(f, ref)).toBeCloseTo(verwacht, 9);
  });

  it("geeft null bij iets wat hij niet kent of een lege verwijzing", () => {
    expect(berekenFormule("VLOOKUP(A{r},X,2,FALSE)", ref)).toBeNull();
    expect(berekenFormule("Orders!B2+1", ref)).toBeNull();
    expect(berekenFormule("C{r}+1", ref)).toBeNull();
    expect(berekenFormule("A{r}/0", ref)).toBeNull();
    expect(berekenFormule("A{r}+", ref)).toBeNull();
  });
});
