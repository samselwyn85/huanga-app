import type { CbaxLibrary, Proposal, Result } from "./types";
import { keepFactor } from "./calculate";

/**
 * The checks an assessor would run, run before they do.
 *
 * Treasury's guidance names the three ways proposals end up overstated:
 * a length-of-impact assumption that is too long, counting the same group
 * more than once, and an over-optimistic view of the counterfactual. All
 * three are checkable, so Huanga checks them and says so in plain words,
 * with the citation attached.
 *
 * Nothing here blocks the user. A flag is an argument to have ready, not
 * a refusal — sometimes ten years really is right, and the answer is to
 * say why in the note.
 */

export type Severity = "stop" | "check" | "note";

export interface Flag {
  id: string;
  severity: Severity;
  title: string;
  body: string;
  /** Where to send the user to deal with it. */
  anchor?: { screen: 1 | 2 | 3; lineId?: string };
  cite?: string;
}

const CITE = "CBAx Tool User Guidance, November 2025";

export function checkProposal(
  proposal: Proposal,
  result: Result,
  library: CbaxLibrary,
): Flag[] {
  const flags: Flag[] = [];
  const [minYears, maxYears] = library.guidance.lengthOfImpactYears;
  const [robustLow, robustHigh] = library.guidance.robustReturnRange;

  // ---------------------------------------------------------------- blockers

  if (result.investmentNominal <= 0) {
    flags.push({
      id: "no-investment",
      severity: "stop",
      title: "No money in yet",
      body: "A return needs something to divide by. Add every dollar going in — the fund, co-investment, cash and in-kind.",
      anchor: { screen: 1 },
    });
  }

  if (proposal.outcomes.length === 0) {
    flags.push({
      id: "no-outcomes",
      severity: "stop",
      title: "Nothing ticked yet",
      body: "Choose what this money creates. Everything else follows from that.",
      anchor: { screen: 2 },
    });
  }

  for (const o of proposal.outcomes) {
    if (!(o.quantity > 0)) {
      flags.push({
        id: `zero-quantity:${o.id}`,
        severity: "stop",
        title: `${o.name || "One change"} has no number`,
        body: "Ticked, but nothing entered. Either say how many, or untick it.",
        anchor: { screen: 2, lineId: o.id },
      });
    }
  }

  // ------------------------------------------------------- the three Treasury
  //                                                          overstatement modes

  // One flag however many lines are affected — the same warning repeated
  // four times reads as noise and stops being read at all.
  const overlong = proposal.outcomes.filter((o) => o.durationYears > maxYears);
  if (overlong.length > 0) {
    const longest = Math.max(...overlong.map((o) => o.durationYears));
    flags.push({
      id: "duration-long",
      severity: "check",
      title: `${longest} years is a long time to promise`,
      body:
        overlong.length === 1
          ? `Treasury's rule of thumb for length of impact is ${minYears} to ${maxYears} years. ${longest} assumes ${overlong[0].name.toLowerCase()} holds for every one of those years. Shorten it, or say in your note why this one lasts.`
          : `Treasury's rule of thumb for length of impact is ${minYears} to ${maxYears} years. ${overlong.length} of your lines run longer than that — ${overlong.map((o) => o.name.toLowerCase()).join(", ")}. Shorten them, or say in each note why they last.`,
      anchor: { screen: 2, lineId: overlong[0].id },
      cite: `${CITE} — Timing`,
    });
  }

  // Same published value claimed twice over overlapping years is the
  // clearest form of counting a group more than once.
  const byRow = new Map<number, typeof proposal.outcomes>();
  for (const o of proposal.outcomes) {
    if (o.proxy.kind !== "cbax") continue;
    const list = byRow.get(o.proxy.row) ?? [];
    list.push(o);
    byRow.set(o.proxy.row, list);
  }
  for (const [row, list] of byRow) {
    if (list.length < 2) continue;
    const overlapping = list.some((a, i) =>
      list.slice(i + 1).some((b) => {
        const aEnd = a.lagYears + a.intakeYears + a.durationYears;
        const bEnd = b.lagYears + b.intakeYears + b.durationYears;
        return a.lagYears < bEnd && b.lagYears < aEnd;
      }),
    );
    if (overlapping) {
      flags.push({
        id: `double-count:${row}`,
        severity: "check",
        title: "The same Treasury value is claimed twice",
        body: `${list.map((l) => l.name).join(" and ")} both use CBAx row ${row} over overlapping years. If they cover the same people, that is the same benefit counted twice.`,
        anchor: { screen: 2, lineId: list[1].id },
        cite: `${CITE} — avoiding double counting`,
      });
    }
  }

  const anyFiltered = proposal.outcomes.some((o) => keepFactor(o) < 1 || o.dropoff > 0);
  if (proposal.outcomes.length > 0 && !anyFiltered) {
    flags.push({
      id: "filters-zero",
      severity: "check",
      title: "Nothing has been discounted for what would have happened anyway",
      body: "Every line is claiming the full headline figure. That reads as gross, not net, and it is the first thing an assessor will push on.",
      anchor: { screen: 3 },
      cite: `${CITE} — counterfactual`,
    });
  }

  // ---------------------------------------------------------------- the ratio

  if (result.ratio > robustHigh && result.investmentNominal > 0) {
    const severity: Severity = result.ratio > 5 ? "check" : "note";
    flags.push({
      id: "ratio-above-robust",
      severity,
      title: `Treasury treats ${robustLow}–${robustHigh} as the most robust range`,
      body:
        result.ratio > 5
          ? `A return of ${result.ratio.toFixed(1)} to 1 will not be believed without a very strong evidence base. Check the assumption carrying it before this goes anywhere.`
          : `Yours is ${result.ratio.toFixed(2)}. That is not wrong, but be ready to name the assumption carrying it.`,
      anchor: { screen: 3 },
      cite: `${CITE} — "If the RoI is around 1-2, the assumptions are likely to be more robust."`,
    });
  }

  if (result.ratio > 0 && result.ratio < 1 && proposal.unpriced.length === 0) {
    flags.push({
      id: "below-one-no-unpriced",
      severity: "check",
      title: "The monetised lines do not cover the cost",
      body: "That is not the end of the case. Name what this project changes that has no public dollar value, and Huanga will work out what those would need to be worth.",
      anchor: { screen: 2 },
      cite: `${CITE} — non-monetised impacts`,
    });
  }

  // ------------------------------------------------------------ evidence trail

  for (const o of proposal.outcomes) {
    if (o.proxy.kind === "custom" && o.proxy.source.trim().length < 8) {
      flags.push({
        id: `custom-no-source:${o.id}`,
        severity: "check",
        title: `"${o.name}" uses your own figure with no source`,
        body: "A number nobody can look up is a number an assessor will strike out. Name the document, model or payroll it comes from.",
        anchor: { screen: 2, lineId: o.id },
      });
    }
  }

  const unnoted = proposal.outcomes.filter((o) => o.note.trim().length < 20).length;
  if (unnoted > 0 && proposal.outcomes.length > 0) {
    flags.push({
      id: "missing-notes",
      severity: "note",
      title: `${unnoted} ${unnoted === 1 ? "line has" : "lines have"} no working note`,
      body: "One line each on who you counted and what would have happened without the funding. This is what makes the number checkable rather than merely stated.",
      anchor: { screen: 3 },
    });
  }

  const lowEvidence = proposal.outcomes.filter((o) => o.evidence === "low").length;
  if (lowEvidence > 0) {
    flags.push({
      id: "low-evidence",
      severity: "note",
      title: `${lowEvidence} ${lowEvidence === 1 ? "line rests" : "lines rest"} on weak evidence`,
      body: "Fine to include — Treasury would rather see it flagged than hidden. Say so in the note and it strengthens the case rather than weakening it.",
      anchor: { screen: 3 },
    });
  }

  // Treasury asks for losses as well as gains.
  const anyNegative =
    proposal.outcomes.some((o) => o.polarity === "disbenefit") ||
    proposal.unpriced.some((u) => u.direction === "negative");
  if (proposal.outcomes.length >= 3 && !anyNegative) {
    flags.push({
      id: "no-downside",
      severity: "note",
      title: "Nothing here gets worse",
      body: "Every real project costs somebody something — time, disruption, a job somewhere else. Naming one makes the rest of the case more credible, not less.",
      anchor: { screen: 2 },
      cite: `${CITE} — identify those who gain and those who lose`,
    });
  }

  const order: Record<Severity, number> = { stop: 0, check: 1, note: 2 };
  return flags.sort((a, b) => order[a.severity] - order[b.severity]);
}
