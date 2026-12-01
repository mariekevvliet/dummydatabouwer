// Kleine statistiekhulpen, gedeeld door profiler en generator.

/** Kwantiel van een oplopend gesorteerde lijst, lineair geïnterpoleerd. */
export function kwantiel(gesorteerd: number[], p: number): number {
  if (gesorteerd.length === 0) return NaN;
  const pos = (gesorteerd.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return gesorteerd[lo]! + (gesorteerd[hi]! - gesorteerd[lo]!) * (pos - lo);
}

/** 21 punten: 0%, 5%, …, 100%. Genoeg voor een gladde inverse verdelingsfunctie bij het genereren. */
export const KWANTIEL_PUNTEN = Array.from({ length: 21 }, (_, i) => i / 20);

export function kwantielen(gesorteerd: number[], punten = KWANTIEL_PUNTEN): number[] {
  return punten.map((p) => kwantiel(gesorteerd, p));
}

export function gemiddeldeEnSd(xs: number[]): { gemiddelde: number; sd: number } {
  const n = xs.length;
  if (!n) return { gemiddelde: NaN, sd: NaN };
  const g = xs.reduce((a, b) => a + b, 0) / n;
  const v = n > 1 ? xs.reduce((a, b) => a + (b - g) ** 2, 0) / (n - 1) : 0;
  return { gemiddelde: g, sd: Math.sqrt(v) };
}

/** Inverse standaardnormaal (Acklam), relatieve fout < 1.2e-9. */
export function normInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
  }
  if (p > 1 - pl) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
    (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1);
}

/** Standaardnormale verdelingsfunctie (Abramowitz-Stegun 7.1.26 via erf). */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Rangen met gemiddelde rang bij gelijke waarden (1-gebaseerd). */
export function rangen(xs: number[]): number[] {
  const idx = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1]![0] === idx[i]![0]) j++;
    const gem = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]![1]] = gem;
    i = j + 1;
  }
  return r;
}

export function pearson(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 3) return 0;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i]! - mx, dy = y[i]! - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx === 0 || syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy);
}

/** Correlatie op normal scores (rang → Φ⁻¹): precies wat een Gaussian copula nodig heeft. */
export function normalScoreCorrelatie(x: number[], y: number[]): number {
  const n = x.length;
  const sx = rangen(x).map((r) => normInv((r - 0.5) / n));
  const sy = rangen(y).map((r) => normInv((r - 0.5) / n));
  return pearson(sx, sy);
}
