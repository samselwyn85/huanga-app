import { useMemo } from "react";

import raw from "../data/cbax.json";
import { calculate } from "../engine/calculate";
import { checkProposal } from "../engine/flags";
import { reverseAnalysis, sensitivity } from "../engine/sensitivity";
import type { CbaxLibrary } from "../engine/types";
import { money, moneyShort, percent, ratio } from "../format";
import { PACK_BY_ID } from "../packs";
import { toProposal, useStore } from "../store";
import { FlagCard, Help, Label, RangeMeter, ScreenHead, Sheet, SplitBar } from "../ui";
import Working from "./Working";

const library = raw as unknown as CbaxLibrary;

export function useResult() {
  const core = useStore((s) => s.core);
  return useMemo(() => {
    const proposal = toProposal(core);
    const result = calculate(proposal, library);
    return {
      proposal,
      result,
      sens: sensitivity(proposal, library, result),
      reverse: reverseAnalysis(result, proposal, library),
      flags: checkProposal(proposal, result, library),
    };
  }, [core]);
}

export default function Return() {
  const { proposal, result, sens, reverse, flags } = useResult();
  const showWorking = useStore((s) => s.showWorking);
  const setShowWorking = useStore((s) => s.setShowWorking);
  const setShowReadiness = useStore((s) => s.setShowReadiness);
  const printAppendix = useStore((s) => s.printAppendix);
  const setPrintAppendix = useStore((s) => s.setPrintAppendix);
  const go = useStore((s) => s.go);
  const core = useStore((s) => s.core);

  const blockers = flags.filter((f) => f.severity === "stop");
  const ready = blockers.length === 0 && result.investmentPv > 0;

  // Group the lines back into the plain-language packs they came from, so
  // the breakdown reads the way the questions were asked.
  const groups = useMemo(() => {
    const map = new Map<string, { name: string; pv: number; parts: string[] }>();
    for (const l of result.lines) {
      const key = l.line.packId ?? l.line.id;
      // Head the group with the question the user answered, not the first
      // line it happened to generate.
      const heading = l.line.packId ? PACK_BY_ID.get(l.line.packId)?.name ?? l.line.name : l.line.name;
      const entry = map.get(key) ?? { name: heading, pv: 0, parts: [] };
      entry.pv += l.netPv;
      entry.parts.push(l.line.name);
      map.set(key, entry);
    }
    return [...map.values()].sort((a, b) => b.pv - a.pv);
  }, [result]);

  return (
    <div className="stack">
      <ScreenHead
        step="Step 3 of 3"
        title="What it is worth"
        blurb="One number, and everything behind it. Every dollar traces to a published Treasury value you can look up."
      />

      {blockers.length > 0 ? (
        <div className="stack-sm">
          {blockers.map((f) => (
            <FlagCard key={f.id} flag={f} onGo={f.anchor ? () => go(f.anchor!.screen) : undefined} />
          ))}
        </div>
      ) : null}

      {ready ? (
        <>
          <Sheet className="stack">
            <div className="stack-xs">
              <Label>For every $1 invested, this project creates</Label>
              <p className="figure">{ratio(result.ratio)}</p>
              <p className="field-help">
                of social value, at {percent(result.rate)} over {result.horizonYears} years
              </p>
            </div>

            <hr className="divider" />

            <p style={{ fontSize: "1.05rem", lineHeight: 1.6 }}>
              With <strong>{money(result.investmentNominal)}</strong> going in
              {result.governmentShareOfInvestment > 0
                ? <> (including <strong>{money(result.investmentNominal * result.governmentShareOfInvestment)}</strong> of government funding)</>
                : null}
              , {proposal.title || "this project"} is worth about{" "}
              <strong>{money(result.benefitsPv)}</strong> in social value over {result.horizonYears} years — a net{" "}
              <strong>{money(result.npv)}</strong> after costs.
            </p>

            <div className="stack-xs">
              <Label>Honestly, it could be anywhere in here</Label>
              <RangeMeter low={sens.low} high={sens.high} point={result.ratio} floor={0} />
              <p className="field-help">
                <strong>{ratio(sens.low)}</strong> to <strong>{ratio(sens.high)}</strong> depending on assumptions that
                are all defensible. {sens.bars[0] ? `Mostly it turns on: ${sens.bars[0].label.toLowerCase()}` : ""}
              </p>
            </div>

            <div className="stack-xs">
              <Label>Two checks Treasury asks for</Label>
              <div className="rows">
                <div className="row">
                  <div className="stack-xs">
                    <strong>At {percent(result.alternateRate)} instead of {percent(result.rate)}</strong>
                    <span className="field-help">Every proposal must be tested at the other rate.</span>
                  </div>
                  <span className="row-v">{ratio(result.alternate.ratio)}</span>
                </div>
                <div className="row">
                  <div className="stack-xs">
                    <strong>If you got far less of the credit</strong>
                    <span className="field-help">
                      Credit could fall to {percent(Math.min(1, reverse.attributionFactor))} of what you have claimed and
                      this would still break even.
                    </span>
                  </div>
                  <span className="row-v">{percent(reverse.averageAttributionAtBreakEven)}</span>
                </div>
              </div>
            </div>
          </Sheet>

          <Sheet className="stack">
            <div className="stack-xs">
              <Label>Where the value lands</Label>
              <SplitBar a={result.byParty.government} b={result.byParty.nonGovernment} />
              <div style={{ display: "flex", gap: "1.2rem", flexWrap: "wrap", fontSize: "12.5px", color: "var(--muted)", marginTop: ".4rem" }}>
                <span>Back to the Crown — {moneyShort(result.byParty.government)}</span>
                <span>To whānau and community — {moneyShort(result.byParty.nonGovernment)}</span>
              </div>
            </div>

            <div className="stack-xs">
              <Label>What makes it up</Label>
              <div className="rows">
                {groups.map((g, i) => (
                  <div className="row" key={i}>
                    <div className="stack-xs">
                      <strong>{g.name}</strong>
                      <span className="field-help">{g.parts.length === 1 && g.parts[0] === g.name ? "" : g.parts.join(" · ")}</span>
                    </div>
                    <span className="row-v">{moneyShort(g.pv)}</span>
                  </div>
                ))}
              </div>
              <Help>
                Huanga counts about {percent(result.benefitsPv / (result.grossUndiscounted || 1))} of the headline
                figure, so the claim is what this project caused rather than everything that happened.
              </Help>
            </div>
          </Sheet>

          {core.unpriced.length > 0 ? (
            <Sheet className="stack">
              <div className="stack-xs">
                <Label>Not in the number</Label>
                <Help>Real, and deliberately unpriced. Argue these separately.</Help>
              </div>
              <div className="rows">
                {core.unpriced.map((u) => (
                  <div className="row" key={u.id}>
                    <div className="stack-xs">
                      <strong>{u.name || "Unnamed"}</strong>
                      <span className="field-help">{u.note}</span>
                    </div>
                    <span className="field-help">no public $ value</span>
                  </div>
                ))}
              </div>
              {reverse.belowOne ? (
                <div className="flag">
                  <span className="flag-t">What these would need to be worth</span>
                  <p className="flag-b">
                    The priced lines fall short by {money(reverse.unpricedGapPv)}. If everything above is worth more
                    than about {money(reverse.unpricedGapPerYear)} a year between them, this project pays for itself.
                  </p>
                  <span className="flag-c">Treasury explicitly endorses arguing a proposal this way.</span>
                </div>
              ) : (
                <p className="field-help">
                  The priced lines already clear their cost on their own. Everything here is upside you have not had to
                  claim.
                </p>
              )}
            </Sheet>
          ) : null}
        </>
      ) : null}

      {flags.filter((f) => f.severity !== "stop").length > 0 ? (
        <div className="stack-sm">
          <Label>Before this goes to a funder</Label>
          {flags
            .filter((f) => f.severity !== "stop")
            .map((f) => (
              <FlagCard key={f.id} flag={f} onGo={f.anchor ? () => go(f.anchor!.screen) : undefined} />
            ))}
        </div>
      ) : null}

      <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", justifyContent: "space-between" }}>
        <button type="button" className="btn btn-ghost" onClick={() => go(2)}>
          Back
        </button>
        <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost" onClick={() => setShowReadiness(true)} disabled={!ready}>
            Check my application
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setShowWorking(!showWorking)} disabled={!ready}>
            {showWorking ? "Hide the working" : "Show the working"}
          </button>
          <button type="button" className="btn" onClick={() => window.print()} disabled={!ready}>
            Save PDF
          </button>
        </div>
      </div>

      {ready ? (
        <label style={{ display: "flex", gap: ".5rem", alignItems: "center", justifyContent: "flex-end", fontSize: "12.5px", color: "var(--muted)" }}>
          <input
            type="checkbox"
            checked={printAppendix}
            onChange={(e) => setPrintAppendix(e.target.checked)}
            style={{ accentColor: "var(--accent)" }}
          />
          Include the full working as an appendix — every line, its Treasury row and source
        </label>
      ) : null}

      {ready && showWorking ? <Working /> : null}
    </div>
  );
}
