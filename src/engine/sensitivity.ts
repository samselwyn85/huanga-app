import { calculate } from "./calculate";
import { discountFactor, proportion } from "./discount";
import type { CbaxLibrary, OutcomeLine, Proposal, Result } from "./types";

/**
 * Sensitivity, tornado and reverse analysis.
 *
 * Treasury asks for all three. The alternate-rate test is mandatory; a
 * reverse analysis ("what would you have to assume for this to break even?")
 * is recommended wherever the evidence base is thin, which for a community
 * proposal is nearly always.
 *
 * A single ratio is a false promise. The same proposal, with every
 * assumption still defensible, routinely swings by more than 2x. Showing
 * that range is not a weakness in the case — it is the case being honest,
 * and it is far harder to attack than a lone number.
 */

/**
 * How far each assumption is allowed to move before it stops being
 * defensible. These are judgement calls, so they live here in one place,
 * named and commented, rather than scattered through the UI.
 */
export const BANDS = {
  /** Sharing credit with the employer, MSD or iwi is where reviewers push hardest. */
  attribution: 0.2,
  /** Would it have happened anyway — the hardest thing to evidence either way. */
  deadweight: 0.15,
  /** Taking the gain from someone else, e.g. filling a job that existed. */
  displacement: 0.15,
  /** How fast the change fades once the funding stops. */
  dropoff: 0.1,
} as const;

export interface TornadoBar {
  key: "attribution" | "deadweight" | "displacement" | "dropoff" | "duration";
  label: string;
  question: string;
  low: number;
  high: number;
  /** Ratio swing this assumption alone is responsible for. */
  swing: number;
  lowNote: string;
  highNote: string;
}

export interface Sensitivity {
  base: number;
  low: number;
  high: number;
  /** Every assumption pessimistic at once — the floor a sceptic would model. */
  pessimistic: number;
  bars: TornadoBar[];
}

type Filter = "attribution" | "deadweight" | "displacement" | "dropoff";

function withFilter(proposal: Proposal, key: Filter, delta: number): Proposal {
  return {
    ...proposal,
    outcomes: proposal.outcomes.map((o) => ({
      ...o,
      [key]: proportion(o[key] + delta),
    })),
  };
}

function withDuration(proposal: Proposal, years: number): Proposal {
  return {
    ...proposal,
    outcomes: proposal.outcomes.map((o) => ({ ...o, durationYears: years })),
  };
}

function ratioOf(proposal: Proposal, library: CbaxLibrary): number {
  return calculate(proposal, library).ratio;
}

export function sensitivity(proposal: Proposal, library: CbaxLibrary, base: Result): Sensitivity {
  const bars: TornadoBar[] = [];
  const [minYears, maxYears] = library.guidance.lengthOfImpactYears;

  const push = (
    key: TornadoBar["key"],
    label: string,
    question: string,
    a: number,
    b: number,
    lowNote: string,
    highNote: string,
  ) => {
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    bars.push({ key, label, question, low, high, swing: high - low, lowNote, highNote });
  };

  // Attribution scales the whole thing, so it is almost always the widest bar.
  push(
    "attribution",
    "How much is this proposal's?",
    "Who else could claim credit for this change?",
    ratioOf(withFilter(proposal, "attribution", -BANDS.attribution), library),
    ratioOf(withFilter(proposal, "attribution", +BANDS.attribution), library),
    `sharing ${Math.round(BANDS.attribution * 100)} points more credit`,
    `claiming ${Math.round(BANDS.attribution * 100)} points more credit`,
  );

  push(
    "deadweight",
    "Would it have happened anyway?",
    "How many of these people would have got there without the fund?",
    ratioOf(withFilter(proposal, "deadweight", +BANDS.deadweight), library),
    ratioOf(withFilter(proposal, "deadweight", -BANDS.deadweight), library),
    `${Math.round(BANDS.deadweight * 100)} points more would have happened anyway`,
    `${Math.round(BANDS.deadweight * 100)} points less would have happened anyway`,
  );

  push(
    "displacement",
    "Does this take from someone else?",
    "Are these new jobs, or jobs moved from another employer?",
    ratioOf(withFilter(proposal, "displacement", +BANDS.displacement), library),
    ratioOf(withFilter(proposal, "displacement", -BANDS.displacement), library),
    `${Math.round(BANDS.displacement * 100)} points more displacement`,
    `${Math.round(BANDS.displacement * 100)} points less displacement`,
  );

  push(
    "dropoff",
    "Does it fade?",
    "How much of the change is still there in five years?",
    ratioOf(withFilter(proposal, "dropoff", +BANDS.dropoff), library),
    ratioOf(withFilter(proposal, "dropoff", -BANDS.dropoff), library),
    `fading ${Math.round(BANDS.dropoff * 100)} points faster each year`,
    `fading ${Math.round(BANDS.dropoff * 100)} points slower each year`,
  );

  // The single most useful bar: how much of the case rests on assuming the
  // change lasts longer than Treasury's own rule of thumb.
  push(
    "duration",
    "How long does it last?",
    `Treasury's rule of thumb is ${minYears} to ${maxYears} years.`,
    ratioOf(withDuration(proposal, minYears), library),
    ratioOf(withDuration(proposal, maxYears), library),
    `if it only lasts ${minYears} years`,
    `if it lasts ${maxYears} years`,
  );

  bars.sort((a, b) => b.swing - a.swing);

  let pessimistic = proposal;
  pessimistic = withFilter(pessimistic, "attribution", -BANDS.attribution);
  pessimistic = withFilter(pessimistic, "deadweight", +BANDS.deadweight);
  pessimistic = withFilter(pessimistic, "displacement", +BANDS.displacement);
  pessimistic = withFilter(pessimistic, "dropoff", +BANDS.dropoff);

  return {
    base: base.ratio,
    low: Math.min(...bars.map((b) => b.low)),
    high: Math.max(...bars.map((b) => b.high)),
    pessimistic: ratioOf(pessimistic, library),
    bars,
  };
}

// ------------------------------------------------------------ reverse analysis

export interface ReverseAnalysis {
  /** Already below 1:1 — the question is what would have to improve. */
  belowOne: boolean;
  /**
   * The proportion of the claimed attribution that could survive and still
   * break even. 0.3 means credit could fall to 30% of what is claimed.
   */
  attributionFactor: number;
  averageAttributionNow: number;
  averageAttributionAtBreakEven: number;
  /**
   * What the unpriced impacts would have to be worth, in present dollars,
   * for the proposal to reach 1:1. Zero when it already clears.
   */
  unpricedGapPv: number;
  unpricedGapPerYear: number;
}

function weightedAverageAttribution(result: Result): number {
  let weight = 0;
  let total = 0;
  for (const line of result.lines) {
    const w = Math.abs(line.netPv);
    weight += w;
    total += w * proportion(line.line.attribution);
  }
  return weight === 0 ? 0 : total / weight;
}

/**
 * Treasury: "what would it take to make the proposal be worthwhile?"
 *
 * Benefits scale linearly when every attribution moves by the same factor,
 * and the investment does not move at all, so the break-even factor is
 * exactly 1/ratio — no search needed.
 */
export function reverseAnalysis(
  result: Result,
  proposal: Proposal,
  library: CbaxLibrary,
): ReverseAnalysis {
  const profile = library.discountRates[proposal.basis];
  const avg = weightedAverageAttribution(result);
  const factor = result.ratio > 0 ? 1 / result.ratio : Infinity;
  const gap = Math.max(0, result.investmentPv - result.benefitsPv);

  // Spread the gap evenly across the horizon and discount it back, so the
  // per-year figure is one a reader can actually sanity-check.
  let annuityFactor = 0;
  for (let y = 0; y < result.horizonYears; y++) {
    annuityFactor += discountFactor(profile, y, result.rate);
  }

  return {
    belowOne: result.ratio < 1,
    attributionFactor: factor,
    averageAttributionNow: avg,
    averageAttributionAtBreakEven: Math.min(1, avg * factor),
    unpricedGapPv: gap,
    unpricedGapPerYear: annuityFactor > 0 ? gap / annuityFactor : 0,
  };
}

/** Lines sorted by how much of the total they carry. */
export function dominantLines(result: Result, topN = 3): Array<{ label: string; share: number }> {
  if (result.benefitsPv === 0) return [];
  return [...result.lines]
    .sort((a, b) => b.netPv - a.netPv)
    .slice(0, topN)
    .map((l) => ({ label: l.line.name || l.label, share: l.netPv / result.benefitsPv }));
}

export type { OutcomeLine };
