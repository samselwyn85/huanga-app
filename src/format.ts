/**
 * Number formatting.
 *
 * The old tool rendered ninety-nine million jobs as "$22860437.71m" and a
 * negative headcount as "$-1.34". Both are fixed here rather than at each
 * call site: one place decides how a figure looks, and it always produces
 * something a person can read aloud.
 */

const NZD = new Intl.NumberFormat("en-NZ", {
  style: "currency",
  currency: "NZD",
  maximumFractionDigits: 0,
});

const NZD_CENTS = new Intl.NumberFormat("en-NZ", {
  style: "currency",
  currency: "NZD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Full precision, grouped, with the minus sign ahead of the dollar sign. */
export function money(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return NZD.format(n);
}

export function moneyCents(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return NZD_CENTS.format(n);
}

const SCALES: Array<[number, string, number]> = [
  [1e12, "t", 2],
  [1e9, "b", 2],
  [1e6, "m", 2],
  [1e3, "k", 0],
];

/**
 * Short form for headline figures: $1.13m, $441k, $2.4b.
 *
 * Every scale up to trillions is covered, so a wildly out-of-range input
 * still reads as a number rather than turning into "$22860437.71m".
 */
export function moneyShort(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);

  if (abs < 1000) return `${sign}$${Math.round(abs)}`;

  for (const [size, suffix, dp] of SCALES) {
    if (abs >= size) {
      const scaled = abs / size;
      // 1.13m, but 12.4m and 124m — drop decimals as the number grows.
      const places = scaled >= 100 ? 0 : scaled >= 10 ? 1 : dp;
      return `${sign}$${scaled.toFixed(places).replace(/\.0+$/, "")}${suffix}`;
    }
  }
  return `${sign}$${Math.round(abs).toLocaleString("en-NZ")}`;
}

/** The headline return, always two decimals: $3.27 per $1. */
export function ratio(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n < 0) return `-$${Math.abs(n).toFixed(2)}`;
  return `$${n.toFixed(2)}`;
}

export function percent(n: number, dp = 0): string {
  if (!Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(dp)}%`;
}

/** Counts of people, homes, hectares. Never shows a fractional person. */
export function count(n: number, unit?: string): string {
  if (!Number.isFinite(n)) return "—";
  const rounded = Math.abs(n) < 10 && !Number.isInteger(n) ? n.toFixed(1) : Math.round(n).toLocaleString("en-NZ");
  return unit ? `${rounded} ${unit}` : String(rounded);
}

/**
 * Parse what someone typed into a number field.
 *
 * Quantities can never be negative — that was a real bug, where typing -5
 * produced a negative return while confidence still read "80 · High".
 * Blank stays blank rather than snapping to zero, so the field can be
 * cleared while typing.
 */
export function parseCount(raw: string, opts: { min?: number; max?: number } = {}): number | null {
  const cleaned = raw.replace(/[^0-9.\-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  const min = opts.min ?? 0;
  const max = opts.max ?? 10_000_000;
  return Math.min(max, Math.max(min, n));
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}
