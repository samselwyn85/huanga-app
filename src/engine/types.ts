/**
 * The shape of a proposal, and of the result Huanga computes from it.
 *
 * Vocabulary note: users never see these words. The interface asks
 * "would this have happened anyway?"; the model calls it deadweight.
 */

export type Party = "government" | "non-government";

export type Evidence = "high" | "medium" | "low";

/** One published Treasury impact value, as extracted by tools/build_cbax.py. */
export interface CbaxValue {
  row: number;
  description: string;
  /** Signed exactly as Treasury publishes it: costs negative, gains positive. */
  value: number;
  direction: "cost" | "benefit";
  valueAtSource: number | null;
  unit: string;
  domain: string;
  domainAtSource: string;
  party: Party;
  sector: string;
  yearOfData: string;
  sources: string[];
  explanation: string;
}

export interface CbaxLibrary {
  vintage: {
    model: string;
    label: string;
    priceYear: number;
    publisher: string;
    licence: string;
    url: string;
    sha256: string;
    sheet: string;
  };
  discountRates: {
    nonCommercial: DiscountProfile;
    commercial: DiscountProfile;
  };
  guidance: {
    lengthOfImpactYears: [number, number];
    robustReturnRange: [number, number];
    maxHorizonYears: number;
    citation: string;
  };
  count: number;
  entries: CbaxValue[];
}

export interface DiscountProfile {
  /** The rate this proposal is assessed at. */
  primary: number;
  /** Treasury requires every proposal to also be tested at this rate. */
  sensitivity: number;
  /** Rates step down over very long horizons. */
  term: Array<{ toYear: number | null; rate: number }>;
}

/** Where a line gets its dollar figure from. */
export type ProxyRef =
  | { kind: "cbax"; row: number }
  | { kind: "custom"; label: string; value: number; party: Party; source: string };

export type InvestmentKind = "government" | "co-investment" | "in-kind";

export interface Investment {
  id: string;
  name: string;
  amount: number;
  kind: InvestmentKind;
  /** 0-based year the money goes in. */
  year: number;
}

/**
 * One monetised change. Timing follows Treasury's three dimensions:
 * a lag before it starts, a duration per cohort, and recurrence across
 * successive intakes.
 */
export interface OutcomeLine {
  id: string;
  /** Plain English, shown to the user. */
  name: string;
  proxy: ProxyRef;
  /** People, homes, hectares, tonnes, or dollars — whatever the unit says. */
  quantity: number;

  lagYears: number;
  durationYears: number;
  /** 1 = a single cohort. 3 = a fresh intake in each of three years. */
  intakeYears: number;

  /** Would this have happened anyway? 0–1. */
  deadweight: number;
  /** Does this take the gain from someone else? 0–1. */
  displacement: number;
  /** How much of the change is this proposal's? 0–1. */
  attribution: number;
  /** Does it fade after year one? 0–1, compounding. */
  dropoff: number;

  /**
   * Almost every line is a benefit. A disbenefit lets a proposal be
   * honest about what it makes worse — Treasury asks for both.
   */
  polarity: "benefit" | "disbenefit";

  evidence: Evidence;
  note: string;
  packId?: string;
  role: "primary" | "ripple";
}

/** Something real that has no public dollar proxy. Never enters the ratio. */
export interface UnpricedImpact {
  id: string;
  name: string;
  note: string;
  direction: "positive" | "negative";
}

export interface ReadinessCriterion {
  id: string;
  title: string;
  prompt: string;
  /** 0 not addressed, 1 partly, 2 clearly. */
  score: 0 | 1 | 2;
  note: string;
}

export interface Proposal {
  title: string;
  organisation: string;
  region: string;
  fund: string;
  summary: string;
  /** Non-commercial proposals discount at 2%, commercial at 8%. */
  basis: "nonCommercial" | "commercial";
  horizonYears: number;
  investments: Investment[];
  outcomes: OutcomeLine[];
  unpriced: UnpricedImpact[];
  readiness: ReadinessCriterion[];
}

// ---------------------------------------------------------------- results

export interface LineResult {
  line: OutcomeLine;
  label: string;
  unit: string;
  party: Party;
  domain: string;
  /** Per-unit dollar figure actually applied, sign resolved. */
  unitValue: number;
  /** quantity x unitValue x every year it applies, before filters or discounting. */
  grossUndiscounted: number;
  /** After deadweight, displacement, attribution, drop-off and discounting. */
  netPv: number;
  /** The share of the headline figure that survives. */
  retained: number;
  citation: string | null;
  sources: string[];
}

export interface Result {
  horizonYears: number;
  rate: number;
  alternateRate: number;

  investmentNominal: number;
  investmentPv: number;
  governmentShareOfInvestment: number;

  grossUndiscounted: number;
  benefitsPv: number;
  npv: number;
  /** Benefits PV over investment PV. Treasury calls this the BCR. */
  ratio: number;

  byParty: { government: number; nonGovernment: number };
  byDomain: Array<{ domain: string; pv: number }>;
  lines: LineResult[];

  /** The same proposal at the rate Treasury requires as a cross-check. */
  alternate: { rate: number; ratio: number; npv: number };
}
