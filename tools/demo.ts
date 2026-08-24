/**
 * Run a realistic proposal through the engine and print what it produces.
 *   npx vite-node tools/demo.ts
 * A scratch harness for eyeballing the numbers, not part of the app.
 */
import raw from "../src/data/cbax.json";
import { calculate } from "../src/engine/calculate";
import { checkProposal } from "../src/engine/flags";
import { dominantLines, reverseAnalysis, sensitivity } from "../src/engine/sensitivity";
import type { CbaxLibrary, OutcomeLine, Proposal } from "../src/engine/types";

const library = raw as unknown as CbaxLibrary;

const base = {
  lagYears: 0,
  intakeYears: 1,
  polarity: "benefit",
  evidence: "high",
  role: "ripple",
} as const;

const outcomes: OutcomeLine[] = [
  {
    ...base, id: "wages", name: "Take-home pay from a full-time job", role: "primary",
    proxy: { kind: "cbax", row: 114 }, quantity: 5, durationYears: 10,
    deadweight: 0.25, displacement: 0.1, attribution: 0.5, dropoff: 0.1,
    note: "5 new FTE at Level 4-6 trades rates. Without the fund the roles are not filled on-Coast this year.",
  },
  {
    ...base, id: "jobseeker", name: "Jobseeker no longer paid",
    proxy: { kind: "cbax", row: 24 }, quantity: 2, durationYears: 10,
    deadweight: 0.3, displacement: 0.05, attribution: 0.5, dropoff: 0.15,
    note: "Only 2 of the 5 were actually receiving Jobseeker.",
  },
  {
    ...base, id: "wellbeing", name: "Feeling better for having work",
    proxy: { kind: "cbax", row: 176 }, quantity: 5, durationYears: 10,
    deadweight: 0.25, displacement: 0.1, attribution: 0.5, dropoff: 0.1,
    note: "Separate from wages. Not a WELLBY double-count.",
  },
  {
    ...base, id: "culture", name: "Stronger cultural expression",
    proxy: { kind: "cbax", row: 187 }, quantity: 2.5, durationYears: 5,
    deadweight: 0.3, displacement: 0, attribution: 0.4, dropoff: 0.2,
    evidence: "medium",
    note: "5 people x half a point on the 0-5 scale.",
  },
];

const proposal: Proposal = {
  title: "Awa Gold — West Coast refinery expansion",
  organisation: "Te Runanga o Ngati Waewae / NZIMMR",
  region: "West Coast",
  fund: "Regional economic development",
  summary: "Boutique Greymouth refinery taking West Coast alluvial to jewellery grain and bullion.",
  basis: "nonCommercial",
  horizonYears: 10,
  investments: [
    { id: "i1", name: "Government fund", amount: 350_000, kind: "government", year: 0 },
    { id: "i2", name: "Co-investment", amount: 150_000, kind: "co-investment", year: 0 },
  ],
  outcomes,
  unpriced: [
    { id: "u1", name: "Traced, ethical provenance", note: "No public dollar proxy exists.", direction: "positive" },
    { id: "u2", name: "Marae and civil-defence resilience", note: "Named in the case, not the ratio.", direction: "positive" },
  ],
  readiness: [],
};

const money = (n: number) =>
  n.toLocaleString("en-NZ", { style: "currency", currency: "NZD", maximumFractionDigits: 0 });
const pct = (n: number) => `${Math.round(n * 100)}%`;

const r = calculate(proposal, library);
const s = sensitivity(proposal, library, r);
const rev = reverseAnalysis(r, proposal, library);
const flags = checkProposal(proposal, r, library);

console.log(`\n${proposal.title}`);
console.log("=".repeat(64));
console.log(`Money in            ${money(r.investmentNominal)}  (${money(r.investmentPv)} present value)`);
console.log(`Benefits            ${money(r.benefitsPv)}  present value`);
console.log(`Headline claimed    ${money(r.grossUndiscounted)}  before any filter`);
console.log(`Kept                ${pct(r.benefitsPv / r.grossUndiscounted)} of the headline`);
console.log(`Net present value   ${money(r.npv)}`);
console.log(`Return              ${r.ratio.toFixed(2)} per $1  at ${pct(r.rate)} over ${r.horizonYears} years`);
console.log(`Alternate rate      ${r.alternate.ratio.toFixed(2)} per $1  at ${pct(r.alternateRate)}  (Treasury requires this test)`);

console.log(`\nWhere the value lands`);
console.log(`  Back to the Crown        ${money(r.byParty.government)}  ${pct(r.byParty.government / r.benefitsPv)}`);
console.log(`  To whanau and community  ${money(r.byParty.nonGovernment)}  ${pct(r.byParty.nonGovernment / r.benefitsPv)}`);

console.log(`\nHonest range        ${s.low.toFixed(2)} to ${s.high.toFixed(2)} per $1`);
console.log(`All-pessimistic     ${s.pessimistic.toFixed(2)} per $1`);
console.log(`\nWhat moves the answer most`);
for (const b of s.bars) {
  console.log(`  ${b.label.padEnd(36)} ${b.low.toFixed(2)} - ${b.high.toFixed(2)}   swing ${b.swing.toFixed(2)}`);
}

console.log(`\nReverse analysis`);
console.log(`  Credit could fall to ${pct(rev.attributionFactor)} of what is claimed and still break even.`);
console.log(`  Average attribution now ${pct(rev.averageAttributionNow)}, break-even at ${pct(rev.averageAttributionAtBreakEven)}.`);

console.log(`\nCarried by`);
for (const d of dominantLines(r)) console.log(`  ${pct(d.share).padStart(4)}  ${d.label}`);

console.log(`\nChecks (${flags.length})`);
for (const f of flags) console.log(`  [${f.severity.toUpperCase().padEnd(5)}] ${f.title}`);
console.log();
