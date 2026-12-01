// Een kleine, veilige rekenaar voor formules binnen één rij, zoals "ROUND(D{r}*0.21,2)" of "D{r}+E{r}".
// Geen eval (dat mag ook niet onder de CSP). Alles wat hij niet kent (andere tabbladen, VLOOKUP,
// bereiken, tekst) geeft null: Excel rekent het dan zelf uit bij openen.

type Token =
  | { t: "getal"; v: number }
  | { t: "ref"; v: string }
  | { t: "naam"; v: string }
  | { t: "op"; v: string };

function tokens(f: string): Token[] | null {
  const uit: Token[] = [];
  let i = 0;
  while (i < f.length) {
    const rest = f.slice(i);
    let m: RegExpExecArray | null;
    if (/^\s/.test(rest)) {
      i++;
    } else if ((m = /^\$?([A-Z]{1,3})\{r\}/.exec(rest))) {
      uit.push({ t: "ref", v: m[1]! });
      i += m[0].length;
    } else if ((m = /^\d+(\.\d+)?([eE][+-]?\d+)?/.exec(rest))) {
      uit.push({ t: "getal", v: Number(m[0]) });
      i += m[0].length;
    } else if ((m = /^[A-Z][A-Z0-9.]*(?=\()/.exec(rest))) {
      uit.push({ t: "naam", v: m[0] });
      i += m[0].length;
    } else if ("+-*/(),".includes(rest[0]!)) {
      uit.push({ t: "op", v: rest[0]! });
      i++;
    } else {
      return null;
    }
  }
  return uit;
}

function rond(x: number, d: number): number {
  const f = 10 ** d;
  return (Math.sign(x) * Math.round((Math.abs(x) + Number.EPSILON) * f)) / f;
}

const FUNCTIES: Record<string, (a: number[]) => number | null> = {
  ROUND: (a) => (a.length === 2 ? rond(a[0]!, a[1]!) : null),
  ROUNDUP: (a) => (a.length === 2 ? Math.sign(a[0]!) * Math.ceil(Math.abs(a[0]!) * 10 ** a[1]! - 1e-9) / 10 ** a[1]! : null),
  ROUNDDOWN: (a) => (a.length === 2 ? Math.sign(a[0]!) * Math.floor(Math.abs(a[0]!) * 10 ** a[1]! + 1e-9) / 10 ** a[1]! : null),
  ABS: (a) => (a.length === 1 ? Math.abs(a[0]!) : null),
  INT: (a) => (a.length === 1 ? Math.floor(a[0]!) : null),
  MIN: (a) => (a.length ? Math.min(...a) : null),
  MAX: (a) => (a.length ? Math.max(...a) : null),
  SUM: (a) => a.reduce((x, y) => x + y, 0),
  AVERAGE: (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null),
};

class Fout extends Error {}

/** Rekent een formule met {r} uit; `ref(kolomletter)` geeft de waarde in dezelfde rij. */
export function berekenFormule(formule: string, ref: (kolom: string) => number | null): number | null {
  const ts = tokens(formule.replace(/^=/, ""));
  if (!ts) return null;
  let i = 0;
  const kijk = () => ts[i];
  const neem = () => ts[i++];
  const isOp = (v: string) => kijk()?.t === "op" && kijk()!.v === v;

  function expr(): number {
    let x = term();
    while (isOp("+") || isOp("-")) x = neem()!.v === "+" ? x + term() : x - term();
    return x;
  }
  function term(): number {
    let x = factor();
    while (isOp("*") || isOp("/")) {
      if (neem()!.v === "*") x *= factor();
      else {
        const d = factor();
        if (d === 0) throw new Fout();
        x /= d;
      }
    }
    return x;
  }
  function factor(): number {
    const tk = neem();
    if (!tk) throw new Fout();
    if (tk.t === "op" && (tk.v === "-" || tk.v === "+")) return tk.v === "-" ? -factor() : factor();
    if (tk.t === "getal") return tk.v;
    if (tk.t === "ref") {
      const v = ref(tk.v);
      if (v === null || !Number.isFinite(v)) throw new Fout();
      return v;
    }
    if (tk.t === "naam") {
      const f = FUNCTIES[tk.v];
      if (!f || !isOp("(")) throw new Fout();
      neem();
      const args: number[] = [];
      if (!isOp(")")) {
        args.push(expr());
        while (isOp(",")) {
          neem();
          args.push(expr());
        }
      }
      if (!isOp(")")) throw new Fout();
      neem();
      const r = f(args);
      if (r === null) throw new Fout();
      return r;
    }
    if (tk.t === "op" && tk.v === "(") {
      const x = expr();
      if (!isOp(")")) throw new Fout();
      neem();
      return x;
    }
    throw new Fout();
  }

  try {
    const x = expr();
    if (i !== ts.length || !Number.isFinite(x)) return null;
    return x;
  } catch {
    return null;
  }
}

/** "A" → 0, "Z" → 25, "AA" → 26 */
export function kolomIndex(letter: string): number {
  let n = 0;
  for (const c of letter) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}
