import type { DiscountProfile } from "./types";

/**
 * Treasury's public sector discount rates step down over very long horizons:
 * 2% to year 30, 1.5% to year 100, 1% beyond (non-commercial). CBAx caps a
 * proposal at 50 years, so in practice only the first step is ever reached —
 * but the model handles the term structure properly rather than assuming a
 * flat rate, so the numbers stay right if the cap ever moves.
 *
 * Costs and benefits land throughout a year rather than on its first day, so
 * discounting uses the mid-year convention: a year-0 dollar is discounted by
 * half a year, not zero.
 *
 * Treasury circular 2024/15.
 */

/** The rate applying during a given 0-based year. */
export function rateForYear(profile: DiscountProfile, year: number, base: number): number {
  // A proposal assessed at the alternate rate uses that rate flat: the term
  // structure belongs to the primary profile, not to the sensitivity test.
  if (base !== profile.primary) return base;

  const yearOneBased = year + 1;
  for (const step of profile.term) {
    if (step.toYear === null || yearOneBased <= step.toYear) return step.rate;
  }
  return profile.term[profile.term.length - 1].rate;
}

/**
 * Present-value factor for a cash flow in 0-based `year`.
 *
 * Compounds each year at its own rate, then applies the mid-year half step.
 * With a flat rate this reduces exactly to 1 / (1 + r)^(year + 0.5).
 */
export function discountFactor(profile: DiscountProfile, year: number, base: number): number {
  if (!Number.isFinite(year) || year < 0) return 0;

  let compounded = 1;
  for (let y = 0; y < year; y++) {
    compounded *= 1 + rateForYear(profile, y, base);
  }
  const thisYear = rateForYear(profile, year, base);
  return 1 / (compounded * Math.pow(1 + thisYear, 0.5));
}

/** Clamp any user-supplied proportion into 0–1, treating junk as zero. */
export function proportion(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}
