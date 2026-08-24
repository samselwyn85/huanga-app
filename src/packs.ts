import type { OutcomeLine } from "./engine/types";

/**
 * The thinking tool.
 *
 * A kaitono answers plain questions — how many jobs, how many homes, how
 * many hectares — and each answer turns into one or more lines pinned to a
 * published Treasury value. Nobody types a row number, chooses a discount
 * rate, or meets the word "deadweight".
 *
 * The ripples matter as much as the headline. Someone who says "five jobs"
 * is also, whether they know it or not, claiming tax paid, benefit no longer
 * drawn, and the wellbeing of having work. Adding those automatically is the
 * difference between a proposal that undersells itself and one that doesn't.
 */

export type FieldKind = "count" | "years" | "choice" | "points";

export interface PackField {
  key: string;
  label: string;
  help?: string;
  kind: FieldKind;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  options?: Array<{ value: string; label: string; hint?: string }>;
  /** Only show this field when another answer is set. */
  showIf?: (a: Answers) => boolean;
}

export type Answers = Record<string, number | string>;

export interface Pack {
  id: string;
  name: string;
  /** The question that decides whether this pack applies at all. */
  question: string;
  /** What Huanga will count if you tick it. */
  blurb: string;
  fields: PackField[];
  defaults: Answers;
  build: (a: Answers) => Array<Partial<OutcomeLine> & { proxyRow: number; quantity: number }>;
}

// ---------------------------------------------------------------- filters
/**
 * Starting points for the four filters, by the kind of claim being made.
 * Deliberately cautious: it is far easier to defend a number that started
 * conservative than one that started generous. Every one is adjustable
 * behind "Show the working".
 */
const F = {
  /** The change the project is actually for. */
  primary: { deadweight: 0.25, displacement: 0.1, attribution: 0.5, dropoff: 0.1 },
  /** Money the Crown stops paying or starts receiving as a consequence. */
  fiscal: { deadweight: 0.3, displacement: 0.05, attribution: 0.5, dropoff: 0.15 },
  /** How people feel as a consequence. Harder to attribute, fades faster. */
  wellbeing: { deadweight: 0.25, displacement: 0, attribution: 0.4, dropoff: 0.15 },
  /** Physical works. Little displacement, and they persist. */
  physical: { deadweight: 0.2, displacement: 0, attribution: 0.6, dropoff: 0.05 },
  /** Harm avoided. Hardest of all to attribute to one programme. */
  harm: { deadweight: 0.3, displacement: 0.05, attribution: 0.35, dropoff: 0.15 },
} as const;

const num = (a: Answers, k: string, fallback = 0): number => {
  const v = a[k];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
};
const str = (a: Answers, k: string, fallback = ""): string => {
  const v = a[k];
  return typeof v === "string" ? v : fallback;
};

const YEARS: PackField = {
  key: "years",
  label: "How many years will this last, per person?",
  help: "Treasury's rule of thumb is two to five years. Longer needs a reason.",
  kind: "years",
  min: 1,
  max: 50,
};

const INTAKES: PackField = {
  key: "intakes",
  label: "How many yearly intakes?",
  help: "1 for a single group. 3 if a fresh group starts in each of three years.",
  kind: "years",
  min: 1,
  max: 20,
};

const LAG: PackField = {
  key: "lag",
  label: "How long before it starts?",
  help: "0 if the change begins straight away. 1 if a course runs first.",
  kind: "years",
  min: 0,
  max: 20,
};

// ---------------------------------------------------------------- the packs

/** Income and its matching tax row. CBAx splits gross pay into the part the
 *  worker keeps (non-government) and the part the Crown collects
 *  (government). Claiming both is the split, not a double count. */
const WAGE_BANDS: Record<string, { income: number; tax: number; label: string }> = {
  minimum: { income: 74, tax: 77, label: "Minimum wage, full time" },
  trades: { income: 114, tax: 82, label: "Level 4–6 certificate or diploma" },
  average: { income: 118, tax: 86, label: "New Zealand average earnings" },
  degree: { income: 115, tax: 83, label: "Bachelor's degree" },
  none: { income: 110, tax: 78, label: "No formal qualification" },
};

export const PACKS: Pack[] = [
  {
    id: "jobs",
    name: "People get work",
    question: "Does this put people into paid work?",
    blurb: "Take-home pay, the tax and ACC that comes with it, benefit no longer drawn, and being better off for having a job.",
    fields: [
      { key: "count", label: "How many people start work?", kind: "count", min: 0, suffix: "people" },
      {
        key: "band",
        label: "What are they paid?",
        kind: "choice",
        options: Object.entries(WAGE_BANDS).map(([value, b]) => ({ value, label: b.label })),
      },
      { key: "onBenefit", label: "How many were on a benefit before?", help: "Only those actually receiving it. Be strict — this one gets checked.", kind: "count", min: 0, suffix: "people" },
      YEARS,
      INTAKES,
      LAG,
    ],
    defaults: { count: 0, band: "minimum", onBenefit: 0, years: 3, intakes: 1, lag: 0 },
    build: (a) => {
      const n = num(a, "count");
      const band = WAGE_BANDS[str(a, "band", "minimum")] ?? WAGE_BANDS.minimum;
      const onBenefit = Math.min(n, num(a, "onBenefit"));
      const out = [];
      if (n > 0) {
        out.push({
          proxyRow: band.income, quantity: n, name: "Take-home pay from the job", role: "primary" as const, ...F.primary,
          note: `${n} people into work at ${band.label.toLowerCase()}. Counterfactual: these roles are not filled without the fund.`,
        });
        out.push({
          proxyRow: band.tax, quantity: n, name: "Tax and ACC on that work", role: "ripple" as const, ...F.fiscal,
          note: `Paired with the pay above. CBAx splits gross wages into the worker's share and the Crown's.`,
        });
        out.push({
          proxyRow: 176, quantity: n, name: "Better off for having work", role: "ripple" as const, ...F.wellbeing,
          note: `The wellbeing cost of unemployment, avoided. Separate from wages, and not a WELLBY double-count.`,
        });
      }
      if (onBenefit > 0) {
        out.push({
          proxyRow: 24, quantity: onBenefit, name: "Benefit no longer drawn", role: "ripple" as const, ...F.fiscal,
          note: `Only ${onBenefit} of ${n} were actually receiving Jobseeker Support.`,
        });
      }
      return out;
    },
  },

  {
    id: "training",
    name: "People get qualified",
    question: "Does someone finish a qualification because of this?",
    blurb: "The extra earnings a qualification brings over time, and the extra tax on them. Not a whole new wage — only the lift.",
    fields: [
      { key: "count", label: "How many people finish?", kind: "count", min: 0, suffix: "people" },
      {
        key: "level", label: "Finishing what?", kind: "choice",
        options: [
          { value: "cert", label: "Level 4–6 certificate or diploma", hint: "Trades and vocational" },
          { value: "degree", label: "Bachelor's degree" },
        ],
      },
      YEARS, INTAKES,
      { ...LAG, help: "A course usually runs before the earnings lift. Often 1 to 3 years." },
    ],
    defaults: { count: 0, level: "cert", years: 5, intakes: 1, lag: 1 },
    build: (a) => {
      const n = num(a, "count");
      if (n <= 0) return [];
      const cert = str(a, "level", "cert") === "cert";
      return [
        {
          proxyRow: cert ? 121 : 123, quantity: n, name: "Extra earnings from the qualification", role: "primary" as const, ...F.primary,
          note: `${n} people completing. This is the marginal lift over their previous qualification, not a whole wage.`,
        },
        {
          proxyRow: cert ? 89 : 91, quantity: n, name: "Extra tax on those earnings", role: "ripple" as const, ...F.fiscal,
          note: `The Crown's share of the same earnings lift.`,
        },
      ];
    },
  },

  {
    id: "homes",
    name: "Warmer, drier homes",
    question: "Does this make homes warmer or drier?",
    blurb: "Treasury's value for no longer living somewhere often cold, and for clearing very bad mould.",
    fields: [
      { key: "homes", label: "How many homes?", kind: "count", min: 0, suffix: "homes" },
      {
        key: "cold", label: "How cold were they before?", kind: "choice",
        options: [
          { value: "often", label: "Often or always cold" },
          { value: "sometimes", label: "Sometimes cold" },
          { value: "none", label: "Not a cold-home problem" },
        ],
      },
      {
        key: "mould", label: "Was there mould?", kind: "choice",
        options: [
          { value: "none", label: "No mould problem" },
          { value: "some", label: "Some mould" },
          { value: "bad", label: "Very bad mould" },
        ],
      },
      {
        key: "tenure", label: "Whose homes?", kind: "choice",
        help: "Treasury publishes a separate, higher value for Kāinga Ora tenants.",
        options: [
          { value: "general", label: "General population" },
          { value: "ko", label: "Kāinga Ora tenants" },
        ],
      },
      YEARS, INTAKES,
    ],
    defaults: { homes: 0, cold: "often", mould: "none", tenure: "general", years: 5, intakes: 1 },
    build: (a) => {
      const homes = num(a, "homes");
      if (homes <= 0) return [];
      const ko = str(a, "tenure") === "ko";
      const cold = str(a, "cold", "often");
      const mould = str(a, "mould", "none");
      const out = [];
      if (cold !== "none") {
        const row = cold === "often" ? (ko ? 175 : 174) : ko ? 173 : 172;
        out.push({
          proxyRow: row, quantity: homes, name: "Home no longer cold", role: "primary" as const, ...F.physical,
          note: `${homes} homes that were ${cold === "often" ? "often or always" : "sometimes"} cold before the work.`,
        });
      }
      if (mould !== "none") {
        out.push({
          proxyRow: mould === "bad" ? 171 : 170, quantity: homes, name: "Mould cleared", role: "ripple" as const, ...F.physical,
          note: `Only count mould if it was independently present. Do not stack it on the cold-home line for the same cause.`,
        });
      }
      return out;
    },
  },

  {
    id: "whanau",
    name: "Belonging and connection",
    question: "Do people feel more connected because of this?",
    blurb: "Cultural expression, loneliness, and being part of a group that meets regularly.",
    fields: [
      { key: "people", label: "How many people?", kind: "count", min: 0, suffix: "people" },
      { key: "cultural", label: "How much stronger is cultural expression?", help: "On Treasury's 0–5 scale. Half a point is a real, modest, defensible change.", kind: "points", min: 0, max: 5, step: 0.5, suffix: "points" },
      { key: "lonely", label: "How much less lonely?", help: "Also 0–5. Keep it modest.", kind: "points", min: 0, max: 5, step: 0.5, suffix: "points" },
      { key: "volunteers", label: "How many volunteer weekly through this?", help: "Sustained weekly volunteering, not a one-off hui.", kind: "count", min: 0, suffix: "people" },
      YEARS, INTAKES,
    ],
    defaults: { people: 0, cultural: 0.5, lonely: 0.5, volunteers: 0, years: 3, intakes: 1 },
    build: (a) => {
      const people = num(a, "people");
      const out = [];
      const cultural = num(a, "cultural");
      const lonely = num(a, "lonely");
      if (people > 0 && cultural > 0) {
        out.push({
          proxyRow: 187, quantity: people * cultural, name: "Stronger cultural expression", role: "primary" as const, ...F.wellbeing,
          note: `${people} people × ${cultural} of a point on Treasury's 0–5 cultural expression scale.`,
        });
      }
      if (people > 0 && lonely > 0) {
        out.push({
          proxyRow: 189, quantity: people * lonely, name: "Less lonely", role: "ripple" as const, ...F.wellbeing,
          note: `The same ${people} people × ${lonely} of a point. Named separately so it can be checked.`,
        });
      }
      const v = num(a, "volunteers");
      if (v > 0) {
        out.push({
          proxyRow: 182, quantity: v, name: "Volunteering regularly", role: "ripple" as const, ...F.wellbeing,
          note: `${v} people in a volunteering group week to week.`,
        });
      }
      return out;
    },
  },

  {
    id: "health",
    name: "Better health",
    question: "Are people healthier because of this?",
    blurb: "Mental health, meeting activity guidelines, and health visits that no longer happen.",
    fields: [
      { key: "mentalPeople", label: "How many people improve mentally?", kind: "count", min: 0, suffix: "people" },
      { key: "mentalPoints", label: "By how much, on the 0–100 scale?", kind: "points", min: 0, max: 100, step: 1, suffix: "points" },
      { key: "activeAdults", label: "How many adults become active at MOH guidelines?", help: "Only people who were inactive before.", kind: "count", min: 0, suffix: "adults" },
      { key: "activeYoung", label: "How many young people (5–17)?", kind: "count", min: 0, suffix: "young people" },
      { key: "gpAvoided", label: "How many GP visits no longer needed, per year?", kind: "count", min: 0, suffix: "visits" },
      { key: "inpatientAvoided", label: "How many hospital admissions avoided, per year?", help: "Be strict. This is a large value and it draws scrutiny.", kind: "count", min: 0, suffix: "admissions" },
      YEARS, INTAKES,
    ],
    defaults: { mentalPeople: 0, mentalPoints: 5, activeAdults: 0, activeYoung: 0, gpAvoided: 0, inpatientAvoided: 0, years: 3, intakes: 1 },
    build: (a) => {
      const out = [];
      const mp = num(a, "mentalPeople") * num(a, "mentalPoints");
      if (mp > 0) out.push({ proxyRow: 184, quantity: mp, name: "Mental health improves", role: "primary" as const, ...F.wellbeing, note: `${num(a, "mentalPeople")} people × ${num(a, "mentalPoints")} points on Treasury's 0–100 scale.` });
      if (num(a, "activeAdults") > 0) out.push({ proxyRow: 239, quantity: num(a, "activeAdults"), name: "Adults active at MOH guidelines", role: "ripple" as const, ...F.wellbeing, note: `Only counting people who were inactive before.` });
      if (num(a, "activeYoung") > 0) out.push({ proxyRow: 240, quantity: num(a, "activeYoung"), name: "Young people active at MOH guidelines", role: "ripple" as const, ...F.wellbeing, note: `Aged 5 to 17, previously inactive.` });
      if (num(a, "gpAvoided") > 0) out.push({ proxyRow: 152, quantity: num(a, "gpAvoided"), name: "GP visits no longer needed", role: "ripple" as const, ...F.harm, note: `The public contribution to a 20-minute consultation.` });
      if (num(a, "inpatientAvoided") > 0) out.push({ proxyRow: 139, quantity: num(a, "inpatientAvoided"), name: "Hospital admissions avoided", role: "ripple" as const, ...F.harm, note: `Inpatient admissions prevented. Name the evidence for this one — it is a large figure.` });
      return out;
    },
  },

  {
    id: "safety",
    name: "Less harm",
    question: "Does this reduce crime, harm or discrimination?",
    blurb: "Treasury publishes the social cost of specific offences and of being a victim.",
    fields: [
      { key: "victims", label: "How many people no longer a victim of crime, per year?", kind: "count", min: 0, suffix: "people" },
      { key: "discrimination", label: "How many no longer experience discrimination?", kind: "count", min: 0, suffix: "people" },
      { key: "violent", label: "How many violent offences prevented, per year?", help: "A large per-incident value. Only claim what you can evidence.", kind: "count", min: 0, suffix: "offences" },
      { key: "burglary", label: "How many burglaries prevented, per year?", kind: "count", min: 0, suffix: "burglaries" },
      YEARS, INTAKES,
    ],
    defaults: { victims: 0, discrimination: 0, violent: 0, burglary: 0, years: 3, intakes: 1 },
    build: (a) => {
      const out = [];
      if (num(a, "victims") > 0) out.push({ proxyRow: 180, quantity: num(a, "victims"), name: "No longer a victim of crime", role: "primary" as const, ...F.harm, note: `General population value. Name the baseline you are measuring against.` });
      if (num(a, "discrimination") > 0) out.push({ proxyRow: 178, quantity: num(a, "discrimination"), name: "No longer experiencing discrimination", role: "ripple" as const, ...F.harm, note: `Treasury's general population value.` });
      if (num(a, "violent") > 0) out.push({ proxyRow: 251, quantity: num(a, "violent"), name: "Violent offences prevented", role: "ripple" as const, ...F.harm, note: `Per-incident social cost. Attribution should stay low unless you have strong evidence.` });
      if (num(a, "burglary") > 0) out.push({ proxyRow: 254, quantity: num(a, "burglary"), name: "Burglaries prevented", role: "ripple" as const, ...F.harm, note: `Per-incident social cost.` });
      return out;
    },
  },

  {
    id: "tamariki",
    name: "Tamariki stay home",
    question: "Does this keep tamariki with whānau rather than in care?",
    blurb: "The foster care allowance no longer paid when a child stays with their own people.",
    fields: [
      { key: "children", label: "How many tamariki stay with whānau?", kind: "count", min: 0, suffix: "tamariki" },
      {
        key: "age", label: "What ages?", kind: "choice",
        options: [
          { value: "gen", label: "Mixed ages" },
          { value: "u5", label: "Under 5" },
          { value: "5to9", label: "5 to 9" },
          { value: "10to13", label: "10 to 13" },
          { value: "14plus", label: "14 and over" },
        ],
      },
      YEARS, INTAKES,
    ],
    defaults: { children: 0, age: "gen", years: 5, intakes: 1 },
    build: (a) => {
      const n = num(a, "children");
      if (n <= 0) return [];
      const rows: Record<string, number> = { gen: 14, u5: 15, "5to9": 16, "10to13": 17, "14plus": 18 };
      return [{
        proxyRow: rows[str(a, "age", "gen")] ?? 14, quantity: n, name: "Foster care placement avoided", role: "primary" as const, ...F.harm,
        note: `${n} tamariki remaining with whānau. This is the allowance no longer paid, not the whole cost of care.`,
      }];
    },
  },

  {
    id: "whenua",
    name: "Whenua and awa",
    question: "Does this restore land, water or reduce emissions?",
    blurb: "Wetland services at replacement cost, and the shadow value of carbon. Not a credit sale.",
    fields: [
      { key: "hectares", label: "How many hectares of wetland restored or protected?", kind: "count", min: 0, suffix: "hectares" },
      { key: "carbon", label: "How many tonnes of CO₂ per year?", kind: "count", min: 0, suffix: "tonnes" },
      {
        key: "path", label: "Which carbon price path?", kind: "choice",
        help: "Treasury publishes three. Central unless you have a reason.",
        options: [
          { value: "lower", label: "Lower" },
          { value: "central", label: "Central" },
          { value: "higher", label: "Higher" },
        ],
      },
      YEARS, INTAKES,
    ],
    defaults: { hectares: 0, carbon: 0, path: "central", years: 10, intakes: 1 },
    build: (a) => {
      const out = [];
      if (num(a, "hectares") > 0) {
        out.push({ proxyRow: 194, quantity: num(a, "hectares"), name: "Wetland ecosystem services", role: "primary" as const, ...F.physical, note: `What it would cost to replace these services with built infrastructure. Restored or protected wetland only — not all whenua.` });
      }
      if (num(a, "carbon") > 0) {
        const rows: Record<string, number> = { lower: 201, central: 202, higher: 203 };
        out.push({ proxyRow: rows[str(a, "path", "central")] ?? 202, quantity: num(a, "carbon"), name: "Emissions avoided", role: "ripple" as const, ...F.physical, note: `Shadow value of carbon to 2030. This is not the sale of a credit.` });
      }
      return out;
    },
  },
];

export const PACK_BY_ID = new Map(PACKS.map((p) => [p.id, p]));
