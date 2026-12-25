// Shared sums for Ekonomi's charts (Kassan, Prognos).

/** Round steps for an axis from lo to hi, always including zero: 0, 50 000, 100 000 … */
export function axisTicks(lo: number, hi: number, count = 4): number[] {
  if (lo === hi) return [lo - 1, lo, lo + 1].map(Math.round);
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v));
  return ticks;
}

/** "182 tkr", "1,2 mkr", "950 kr": short enough for an axis or a tip. */
export function shortKronor(n: number): string {
  const sign = n < 0 ? "−" : "";
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${sign}${(a / 1_000_000).toLocaleString("sv-SE", { maximumFractionDigits: 1 })} mkr`;
  if (a >= 10_000) return `${sign}${Math.round(a / 1000)} tkr`;
  if (a >= 1000) return `${sign}${(a / 1000).toLocaleString("sv-SE", { maximumFractionDigits: 1 })} tkr`;
  return `${sign}${Math.round(a)} kr`;
}
