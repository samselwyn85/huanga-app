import { discountFactor, proportion } from "./discount";
import type {
  CbaxLibrary,
  CbaxValue,
  DiscountProfile,
  LineResult,
  OutcomeLine,
  Party,
  Proposal,
  Result,
} from "./types";

/** Look up a published value by its Treasury row number. */
export function findRow(library: CbaxLibrary, row: number): CbaxValue | undefined {
  return library.entries.find((e) => e.row === row);
}

/**
 * The dollar figure a line actually applies, with the sign resolved.
 *
 * Treasury publishes costs as negative and gains as positive. A proposal
 * normally claims either a gain (wages) or an avoided cost (Jobseeker no
 * longer paid) — both are benefits, so the magnitude is what matters. A
 * line marked as a disbenefit flips it, so a proposal can be honest about
 * what it makes worse.
 */
export function unitValueFor(
  line: OutcomeLine,
  library: CbaxLibrary,
): { value: number; party: Party; label: string; unit: string; domain: string; citation: string | null; sources: string[] } {
  const sign = line.polarity === "disbenefit" ? -1 : 1;

  if (line.proxy.kind === "custom") {
    return {
      value: sign * Math.abs(line.proxy.value),
      party: line.proxy.party,
      label: line.proxy.label,
      unit: "Per year",
      domain: "Named by the applicant",
      citation: null,
      sources: line.proxy.source ? [line.proxy.source] : [],
    };
  }

  const row = findRow(library, line.proxy.row);
  if (!row) {
    return {
      value: 0,
      party: "non-government",
      label: `Unknown CBAx row ${line.proxy.row}`,
      unit: "",
      domain: "",
      citation: null,
      sources: [],
    };
  }

  return {
    value: sign * Math.abs(row.value),
    party: row.party,
    label: row.description,
    unit: row.unit,
    domain: row.domain,
    citation: `CBAx row ${row.row}`,
    sources: row.sources,
  };
}

/** The share of the headline figure that survives the four filters. */
export function keepFactor(line: OutcomeLine): number {
  return (
    (1 - proportion(line.deadweight)) *
    (1 - proportion(line.displacement)) *
    proportion(line.attribution)
  );
}

function evaluateLine(
  line: OutcomeLine,
  library: CbaxLibrary,
  profile: DiscountProfile,
  rate: number,
  horizon: number,
): LineResult {
  const resolved = unitValueFor(line, library);
  const quantity = Number.isFinite(line.quantity) ? line.quantity : 0;

  const lag = Math.max(0, Math.floor(line.lagYears || 0));
  const duration = Math.max(1, Math.floor(line.durationYears || 1));
  const intakes = Math.max(1, Math.floor(line.intakeYears || 1));
  const keep = keepFactor(line);
  const dropoff = proportion(line.dropoff);

  let gross = 0;
  let netPv = 0;

  // Each intake is its own cohort: it starts a year later than the one
  // before it, and then runs its own duration with its own decay.
  for (let intake = 0; intake < intakes; intake++) {
    for (let t = 0; t < duration; t++) {
      const year = lag + intake + t;
      if (year >= horizon) continue;

      const headline = quantity * resolved.value;
      gross += headline;
      netPv += headline * keep * Math.pow(1 - dropoff, t) * discountFactor(profile, year, rate);
    }
  }

  return {
    line,
    label: resolved.label,
    unit: resolved.unit,
    party: resolved.party,
    domain: resolved.domain,
    unitValue: resolved.value,
    grossUndiscounted: gross,
    netPv,
    retained: gross === 0 ? 0 : netPv / gross,
    citation: resolved.citation,
    sources: resolved.sources,
  };
}

/**
 * Run a proposal.
 *
 * `rateOverride` lets the caller re-run at Treasury's mandatory alternate
 * rate, or at any rate a sensitivity sweep asks for, without mutating the
 * proposal itself.
 */
export function calculate(
  proposal: Proposal,
  library: CbaxLibrary,
  rateOverride?: number,
): Result {
  const profile = library.discountRates[proposal.basis];
  const rate = rateOverride ?? profile.primary;
  const horizon = Math.max(
    1,
    Math.min(library.guidance.maxHorizonYears, Math.floor(proposal.horizonYears || 5)),
  );

  // --- money in ---
  let investmentNominal = 0;
  let investmentPv = 0;
  let governmentIn = 0;

  for (const inv of proposal.investments) {
    const amount = Number.isFinite(inv.amount) ? Math.max(0, inv.amount) : 0;
    const year = Math.min(horizon - 1, Math.max(0, Math.floor(inv.year || 0)));
    investmentNominal += amount;
    investmentPv += amount * discountFactor(profile, year, rate);
    if (inv.kind === "government") governmentIn += amount;
  }

  // --- what it creates ---
  const lines = proposal.outcomes.map((o) => evaluateLine(o, library, profile, rate, horizon));

  let benefitsPv = 0;
  let grossUndiscounted = 0;
  let government = 0;
  let nonGovernment = 0;
  const domains = new Map<string, number>();

  for (const r of lines) {
    benefitsPv += r.netPv;
    grossUndiscounted += r.grossUndiscounted;
    if (r.party === "government") government += r.netPv;
    else nonGovernment += r.netPv;
    domains.set(r.domain, (domains.get(r.domain) ?? 0) + r.netPv);
  }

  const ratio = investmentPv > 0 ? benefitsPv / investmentPv : 0;

  // --- Treasury's mandatory cross-check at the other rate ---
  let alternate = { rate: profile.sensitivity, ratio, npv: benefitsPv - investmentPv };
  if (rateOverride === undefined) {
    const alt = calculate(proposal, library, profile.sensitivity);
    alternate = { rate: profile.sensitivity, ratio: alt.ratio, npv: alt.npv };
  }

  return {
    horizonYears: horizon,
    rate,
    alternateRate: profile.sensitivity,
    investmentNominal,
    investmentPv,
    governmentShareOfInvestment: investmentNominal > 0 ? governmentIn / investmentNominal : 0,
    grossUndiscounted,
    benefitsPv,
    npv: benefitsPv - investmentPv,
    ratio,
    byParty: { government, nonGovernment },
    byDomain: [...domains.entries()]
      .filter(([domain]) => domain)
      .map(([domain, pv]) => ({ domain, pv }))
      .sort((a, b) => b.pv - a.pv),
    lines,
    alternate,
  };
}
