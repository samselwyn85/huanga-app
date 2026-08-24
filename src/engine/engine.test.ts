import { describe, expect, it } from "vitest";

import raw from "../data/cbax.json";
import { calculate, findRow, keepFactor, unitValueFor } from "./calculate";
import { discountFactor } from "./discount";
import { checkProposal } from "./flags";
import { reverseAnalysis, sensitivity } from "./sensitivity";
import { search } from "../librarySearch";
import type { CbaxLibrary, OutcomeLine, Proposal } from "./types";

const library = raw as unknown as CbaxLibrary;
const profile = library.discountRates.nonCommercial;

// ------------------------------------------------------------------ helpers

function line(over: Partial<OutcomeLine> = {}): OutcomeLine {
  return {
    id: "l1",
    name: "Test line",
    proxy: { kind: "custom", label: "Test", value: 1000, party: "non-government", source: "test" },
    quantity: 1,
    lagYears: 0,
    durationYears: 1,
    intakeYears: 1,
    deadweight: 0,
    displacement: 0,
    attribution: 1,
    dropoff: 0,
    polarity: "benefit",
    evidence: "high",
    note: "A note long enough to count as working.",
    role: "primary",
    ...over,
  };
}

function proposal(over: Partial<Proposal> = {}): Proposal {
  return {
    title: "Test",
    organisation: "Test org",
    region: "West Coast",
    fund: "Test fund",
    summary: "",
    basis: "nonCommercial",
    horizonYears: 10,
    investments: [{ id: "i1", name: "Fund", amount: 100_000, kind: "government", year: 0 }],
    outcomes: [],
    unpriced: [],
    readiness: [],
    ...over,
  };
}

// -------------------------------------------------------------- the library

describe("CBAx library", () => {
  it("carries a vintage stamp and a full set of values", () => {
    expect(library.vintage.priceYear).toBe(2026);
    expect(library.vintage.licence).toBe("CC BY 4.0");
    expect(library.count).toBe(library.entries.length);
    expect(library.count).toBeGreaterThan(250);
  });

  it("has no duplicate row numbers and never loses a citation", () => {
    const rows = library.entries.map((e) => e.row);
    expect(new Set(rows).size).toBe(rows.length);
    expect(library.entries.every((e) => e.sources.length > 0)).toBe(true);
  });

  it("matches Treasury for the rows the old tool relied on", () => {
    expect(findRow(library, 114)?.value).toBeCloseTo(69_524, 0);
    expect(findRow(library, 24)?.value).toBeCloseTo(-17_167, 0);
    expect(findRow(library, 241)?.value).toBeCloseTo(16_784, 0);
    // The old tool showed 9,945 here. Treasury publishes 9,545.
    expect(findRow(library, 176)?.value).toBeCloseTo(-9_545, 0);
  });
});

// ------------------------------------------------------------- discounting

describe("discounting", () => {
  it("uses the mid-year convention", () => {
    expect(discountFactor(profile, 0, 0.02)).toBeCloseTo(1 / Math.pow(1.02, 0.5), 10);
    expect(discountFactor(profile, 3, 0.02)).toBeCloseTo(1 / Math.pow(1.02, 3.5), 10);
  });

  it("steps the rate down past year 30, as Treasury's term structure requires", () => {
    const flat = 1 / Math.pow(1.02, 40.5);
    const termed = discountFactor(profile, 40, 0.02);
    // Years 31-40 discount at 1.5%, so less is discounted away.
    expect(termed).toBeGreaterThan(flat);
  });

  it("holds the alternate test rate flat", () => {
    expect(discountFactor(profile, 40, 0.08)).toBeCloseTo(1 / Math.pow(1.08, 40.5), 10);
  });
});

// ------------------------------------------------------------------ filters

describe("filters", () => {
  it("multiplies the four filters together", () => {
    expect(keepFactor(line({ deadweight: 0.25, displacement: 0.1, attribution: 0.5 }))).toBeCloseTo(
      0.75 * 0.9 * 0.5,
      10,
    );
  });

  it("clamps nonsense into range instead of propagating it", () => {
    expect(keepFactor(line({ deadweight: -5, displacement: 9, attribution: 2 }))).toBe(0);
    expect(keepFactor(line({ deadweight: NaN, displacement: 0, attribution: 1 }))).toBe(1);
  });
});

// ------------------------------------------------------------------- timing

describe("timing", () => {
  const one = (over: Partial<OutcomeLine>) =>
    calculate(proposal({ outcomes: [line(over)] }), library);

  it("values a single year at the mid-year factor", () => {
    const r = one({});
    expect(r.benefitsPv).toBeCloseTo(1000 * discountFactor(profile, 0, 0.02), 6);
  });

  it("compounds drop-off across the years of one cohort", () => {
    const r = one({ durationYears: 3, dropoff: 0.1 });
    const expected =
      1000 * discountFactor(profile, 0, 0.02) +
      1000 * 0.9 * discountFactor(profile, 1, 0.02) +
      1000 * 0.81 * discountFactor(profile, 2, 0.02);
    expect(r.benefitsPv).toBeCloseTo(expected, 6);
  });

  it("shifts everything by the lag", () => {
    const r = one({ lagYears: 2 });
    expect(r.benefitsPv).toBeCloseTo(1000 * discountFactor(profile, 2, 0.02), 6);
  });

  it("staggers successive intakes, each with its own decay", () => {
    const r = one({ intakeYears: 3, durationYears: 2, dropoff: 0.5 });
    let expected = 0;
    for (let intake = 0; intake < 3; intake++) {
      for (let t = 0; t < 2; t++) {
        expected += 1000 * Math.pow(0.5, t) * discountFactor(profile, intake + t, 0.02);
      }
    }
    expect(r.benefitsPv).toBeCloseTo(expected, 6);
  });

  it("stops at the horizon rather than running past it", () => {
    const short = calculate(proposal({ horizonYears: 2, outcomes: [line({ durationYears: 10 })] }), library);
    const long = calculate(proposal({ horizonYears: 10, outcomes: [line({ durationYears: 10 })] }), library);
    expect(short.benefitsPv).toBeLessThan(long.benefitsPv);
    expect(short.benefitsPv).toBeCloseTo(
      1000 * (discountFactor(profile, 0, 0.02) + discountFactor(profile, 1, 0.02)),
      6,
    );
  });
});

// -------------------------------------------------------------------- signs

describe("sign convention", () => {
  it("turns an avoided Treasury cost into a positive benefit", () => {
    const resolved = unitValueFor(line({ proxy: { kind: "cbax", row: 24 } }), library);
    expect(findRow(library, 24)!.value).toBeLessThan(0);
    expect(resolved.value).toBeCloseTo(17_167, 0);
    expect(resolved.party).toBe("government");
  });

  it("keeps a published gain positive", () => {
    expect(unitValueFor(line({ proxy: { kind: "cbax", row: 114 } }), library).value).toBeCloseTo(69_524, 0);
  });

  it("lets a proposal be honest about what it makes worse", () => {
    const r = calculate(
      proposal({ outcomes: [line({ proxy: { kind: "cbax", row: 24 }, polarity: "disbenefit" })] }),
      library,
    );
    expect(r.benefitsPv).toBeLessThan(0);
  });
});

// ------------------------------------------------------------------ results

describe("results", () => {
  it("splits value between the Crown and everyone else, and the parts sum", () => {
    const r = calculate(
      proposal({
        outcomes: [
          line({ id: "a", proxy: { kind: "cbax", row: 24 } }), // government
          line({ id: "b", proxy: { kind: "cbax", row: 114 } }), // non-government
        ],
      }),
      library,
    );
    expect(r.byParty.government).toBeGreaterThan(0);
    expect(r.byParty.nonGovernment).toBeGreaterThan(0);
    expect(r.byParty.government + r.byParty.nonGovernment).toBeCloseTo(r.benefitsPv, 6);
  });

  it("does not divide by zero when no money has been entered", () => {
    const r = calculate(proposal({ investments: [], outcomes: [line()] }), library);
    expect(r.ratio).toBe(0);
    expect(Number.isFinite(r.npv)).toBe(true);
  });

  it("always reports the alternate rate Treasury requires", () => {
    const r = calculate(proposal({ outcomes: [line({ durationYears: 5 })] }), library);
    expect(r.alternateRate).toBe(0.08);
    expect(r.alternate.rate).toBe(0.08);
    // Later benefits are worth less at 8%, so the ratio must fall.
    expect(r.alternate.ratio).toBeLessThan(r.ratio);
  });
});

// -------------------------------------------------------------- sensitivity

describe("sensitivity and reverse analysis", () => {
  const p = proposal({
    outcomes: [
      line({
        proxy: { kind: "cbax", row: 114 },
        quantity: 5,
        durationYears: 10,
        deadweight: 0.25,
        displacement: 0.1,
        attribution: 0.5,
        dropoff: 0.1,
      }),
    ],
    investments: [{ id: "i1", name: "Fund", amount: 500_000, kind: "government", year: 0 }],
  });

  it("produces a range that brackets the headline figure", () => {
    const base = calculate(p, library);
    const s = sensitivity(p, library, base);
    expect(s.low).toBeLessThan(base.ratio);
    expect(s.high).toBeGreaterThan(base.ratio);
    expect(s.pessimistic).toBeLessThanOrEqual(s.low + 1e-9);
  });

  it("ranks assumptions by how much they move the answer", () => {
    const base = calculate(p, library);
    const s = sensitivity(p, library, base);
    expect(s.bars.length).toBe(5);
    for (let i = 1; i < s.bars.length; i++) {
      expect(s.bars[i - 1].swing).toBeGreaterThanOrEqual(s.bars[i].swing);
    }
  });

  it("break-even attribution is exactly 1/ratio of what is claimed", () => {
    const base = calculate(p, library);
    const rev = reverseAnalysis(base, p, library);
    expect(rev.attributionFactor).toBeCloseTo(1 / base.ratio, 10);
    expect(rev.belowOne).toBe(false);
    expect(rev.unpricedGapPv).toBe(0);
  });

  it("prices the gap when the monetised lines do not cover the cost", () => {
    const thin = { ...p, outcomes: [{ ...p.outcomes[0], quantity: 1 }] };
    const base = calculate(thin, library);
    const rev = reverseAnalysis(base, thin, library);
    expect(rev.belowOne).toBe(true);
    expect(rev.unpricedGapPv).toBeGreaterThan(0);
    expect(rev.unpricedGapPerYear).toBeGreaterThan(0);
  });
});

// ------------------------------------------------------------------- checks

describe("Treasury checks", () => {
  it("catches the negative quantity that the old tool accepted silently", () => {
    const p = proposal({ outcomes: [line({ quantity: -5 })] });
    const flags = checkProposal(p, calculate(p, library), library);
    expect(flags.some((f) => f.id.startsWith("zero-quantity") && f.severity === "stop")).toBe(true);
  });

  it("flags a length of impact beyond the rule of thumb, with the citation", () => {
    const p = proposal({ outcomes: [line({ durationYears: 10 })] });
    const flag = checkProposal(p, calculate(p, library), library).find((f) =>
      f.id === "duration-long",
    );
    expect(flag?.severity).toBe("check");
    expect(flag?.cite).toContain("November 2025");
  });

  it("notices the same Treasury row claimed twice over overlapping years", () => {
    const p = proposal({
      outcomes: [
        line({ id: "a", name: "Jobs", proxy: { kind: "cbax", row: 24 }, quantity: 5 }),
        line({ id: "b", name: "Also jobs", proxy: { kind: "cbax", row: 24 }, quantity: 5 }),
      ],
    });
    expect(checkProposal(p, calculate(p, library), library).some((f) => f.id === "double-count:24")).toBe(true);
  });

  it("leaves the same row alone when the years do not overlap", () => {
    const p = proposal({
      outcomes: [
        line({ id: "a", proxy: { kind: "cbax", row: 24 }, quantity: 5, durationYears: 2 }),
        line({ id: "b", proxy: { kind: "cbax", row: 24 }, quantity: 5, lagYears: 5, durationYears: 2 }),
      ],
    });
    expect(checkProposal(p, calculate(p, library), library).some((f) => f.id === "double-count:24")).toBe(false);
  });

  it("says so when nothing has been netted off", () => {
    const p = proposal({ outcomes: [line({ deadweight: 0, displacement: 0, attribution: 1, dropoff: 0 })] });
    expect(checkProposal(p, calculate(p, library), library).some((f) => f.id === "filters-zero")).toBe(true);
  });

  it("raises the robust-range note once the ratio climbs above two", () => {
    const p = proposal({
      investments: [{ id: "i1", name: "Fund", amount: 10_000, kind: "government", year: 0 }],
      outcomes: [line({ proxy: { kind: "cbax", row: 114 }, quantity: 5, attribution: 0.5, deadweight: 0.2 })],
    });
    const r = calculate(p, library);
    expect(r.ratio).toBeGreaterThan(2);
    expect(checkProposal(p, r, library).some((f) => f.id === "ratio-above-robust")).toBe(true);
  });

  it("orders blockers ahead of everything else", () => {
    const p = proposal({ investments: [], outcomes: [line({ quantity: 0, durationYears: 10 })] });
    const flags = checkProposal(p, calculate(p, library), library);
    expect(flags[0].severity).toBe("stop");
  });
});

// ------------------------------------------------------------------ library

describe("finding a value in Treasury's words when you don't know them", () => {
  it("finds benefits from the words people actually use", () => {
    for (const q of ["dole", "winz", "benefit"]) {
      const hits = search(q);
      expect(hits.length, q).toBeGreaterThan(0);
      expect(hits.some((h) => /jobseeker|supported living|allowance/i.test(h.description)), q).toBe(true);
    }
  });

  it("finds crime, housing and health without Treasury's vocabulary", () => {
    expect(search("crime").some((h) => /offence|victim|burglary/i.test(h.description))).toBe(true);
    expect(search("damp house").some((h) => /mould|cold/i.test(h.description))).toBe(true);
    expect(search("doctor").some((h) => /GP visit/i.test(h.description))).toBe(true);
    expect(search("kaumātua").some((h) => /aged residential|superannuation/i.test(h.description))).toBe(true);
  });

  it("reaches values no pack covers", () => {
    const packRows = new Set([74, 77, 114, 82, 118, 86, 24, 176, 187, 189, 182, 174, 171, 184, 239, 240, 194, 202]);
    expect(search("reoffending").some((h) => !packRows.has(h.row))).toBe(true);
    expect(search("road crash").some((h) => !packRows.has(h.row))).toBe(true);
  });

  it("stays quiet rather than guessing", () => {
    expect(search("a")).toHaveLength(0);
    expect(search("zzzzqqq")).toHaveLength(0);
  });
});

describe("hand-added lines", () => {
  it("asks for a source when someone uses their own figure", () => {
    const p = proposal({
      outcomes: [line({ proxy: { kind: "custom", label: "Margin", value: 50_000, party: "non-government", source: "" } })],
    });
    expect(checkProposal(p, calculate(p, library), library).some((f) => f.id.startsWith("custom-no-source"))).toBe(true);
  });

  it("lets a commercial proposal be discounted at 8%", () => {
    const p = proposal({ basis: "commercial", outcomes: [line({ durationYears: 5 })] });
    const r = calculate(p, library);
    expect(r.rate).toBe(0.08);
    expect(r.alternateRate).toBe(0.02);
    expect(r.alternate.ratio).toBeGreaterThan(r.ratio);
  });

  it("subtracts a disbenefit from the total rather than ignoring it", () => {
    const good = line({ id: "g", proxy: { kind: "cbax", row: 114 }, quantity: 5 });
    const bad = line({ id: "b", proxy: { kind: "cbax", row: 24 }, quantity: 5, polarity: "disbenefit" });
    const withBad = calculate(proposal({ outcomes: [good, bad] }), library);
    const without = calculate(proposal({ outcomes: [good] }), library);
    expect(withBad.benefitsPv).toBeLessThan(without.benefitsPv);
  });
});
