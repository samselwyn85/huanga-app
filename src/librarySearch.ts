import raw from "./data/cbax.json";
import type { CbaxLibrary, CbaxValue } from "./engine/types";

const library = raw as unknown as CbaxLibrary;

/**
 * Searching Treasury's library in the words a person would actually use.
 *
 * Pure logic, kept out of the component so it can be tested without a
 * browser — and so a bad search result is a failing test rather than a
 * thing someone notices in a workshop.
 */

/** Plain words people search with, mapped to the language Treasury writes in. */
const ALIASES: Record<string, string[]> = {
  job: ["income", "wage", "employment"],
  jobs: ["income", "wage", "employment"],
  work: ["income", "wage", "unemployment"],
  pay: ["income", "wage"],
  wage: ["income", "minimum wage"],
  benefit: ["jobseeker", "supported living", "sole parent", "allowance"],
  winz: ["jobseeker", "supported living", "allowance"],
  msd: ["jobseeker", "supported living", "allowance"],
  dole: ["jobseeker"],
  doctor: ["gp visit"],
  gp: ["gp visit"],
  hospital: ["inpatient", "outpatient"],
  crime: ["offence", "offences", "victim", "burglary", "theft", "robbery"],
  prison: ["offence", "offences", "corrections"],
  reoffend: ["offence", "offences"],
  jail: ["offence", "offences"],
  house: ["house cold", "house mould", "housing"],
  home: ["house cold", "house mould", "housing"],
  cold: ["house cold"],
  damp: ["house mould"],
  mould: ["house mould"],
  kids: ["child", "foster", "orphan"],
  tamariki: ["child", "foster", "orphan"],
  child: ["child", "foster", "orphan", "family tax credit"],
  whanau: ["family", "cultural", "lonely"],
  "whānau": ["family", "cultural", "lonely"],
  culture: ["cultural expression"],
  reo: ["cultural expression"],
  marae: ["cultural expression", "volunteering"],
  lonely: ["lonely"],
  volunteer: ["volunteering"],
  climate: ["emissions", "carbon"],
  carbon: ["emissions"],
  awa: ["water", "wetland", "freshwater"],
  water: ["water", "wetland", "freshwater"],
  whenua: ["wetland", "native", "ecological"],
  exercise: ["physically active", "activity"],
  sport: ["sports club", "activity"],
  study: ["qualification", "marginal value"],
  training: ["qualification", "marginal value"],
  course: ["qualification", "marginal value"],
  kaumatua: ["aged residential", "superannuation"],
  "kaumātua": ["aged residential", "superannuation"],
  elderly: ["aged residential", "superannuation"],
  disability: ["disability", "supported living"],
  road: ["road crash"],
  crash: ["road crash"],
  smoking: ["smoking"],
  bike: ["cycling"],
  cycle: ["cycling"],
  walk: ["pedestrian"],
};

function score(entry: CbaxValue, terms: string[]): number {
  const hay = `${entry.description} ${entry.domain} ${entry.sector}`.toLowerCase();
  let total = 0;
  for (const t of terms) {
    if (!t) continue;
    const i = hay.indexOf(t);
    if (i === -1) continue;
    // Earlier and word-initial matches are more likely to be what was meant.
    total += i === 0 ? 6 : hay[i - 1] === " " ? 4 : 2;
  }
  return total;
}

export function search(query: string): CbaxValue[] {
  const cleaned = query.trim().toLowerCase();
  if (cleaned.length < 2) return [];

  const words = cleaned.split(/\s+/);
  const terms = new Set<string>(words);

  for (const w of words) {
    for (const alias of ALIASES[w] ?? []) terms.add(alias);

    // People type "reoffending", "jobs", "houses". Match the alias key on a
    // stem so a plural or a verb ending still finds the right rows.
    for (const [key, aliases] of Object.entries(ALIASES)) {
      if (w === key) continue;
      if (w.startsWith(key) || key.startsWith(w)) {
        if (Math.min(w.length, key.length) < 4) continue;
        for (const alias of aliases) terms.add(alias);
      }
    }
  }

  const list = [...terms];
  return library.entries
    .map((e) => ({ e, s: score(e, list) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || Math.abs(b.e.value) - Math.abs(a.e.value))
    .slice(0, 14)
    .map((x) => x.e);
}

export function shorten(description: string): string {
  return description.replace(/^\d+% of\s*/i, "").replace(/\s*\([^)]*\)\s*$/, "").trim();
}
