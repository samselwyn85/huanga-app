import raw from "../data/cbax.json";
import type { CbaxLibrary } from "../engine/types";
import { money, moneyShort, percent, ratio } from "../format";
import { PACK_BY_ID } from "../packs";
import { useStore } from "../store";
import { useResult } from "./Return";

const library = raw as unknown as CbaxLibrary;

/**
 * The printable report — the thing that actually reaches a funder.
 *
 * Two pages by default: what it is worth, and what sits behind that. The
 * appendix is opt-in, because a small application should not arrive as a
 * six-page pack, and a large one should be able to.
 *
 * This renders off-screen at all times and only becomes visible in print,
 * so the layout is a document rather than a screenshot of an interface.
 */

const today = () =>
  new Date().toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });

function Rule() {
  return <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "0.9rem 0" }} />;
}

function Head({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{ fontSize: "0.72rem", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--muted)", fontWeight: 600, marginBottom: ".5rem" }}>
      {children}
    </h2>
  );
}

function Masthead({ page }: { page: string }) {
  const { proposal } = useResult();
  return (
    <header style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "baseline", borderBottom: "1px solid var(--ink)", paddingBottom: ".5rem", marginBottom: "1.1rem" }}>
      <div>
        <p style={{ fontWeight: 700, letterSpacing: "-0.03em", fontSize: "1rem" }}>
          {proposal.title || "Untitled project"}
        </p>
        <p style={{ fontSize: "0.72rem", color: "var(--muted)" }}>
          {[proposal.organisation, proposal.region, proposal.fund].filter(Boolean).join(" · ")}
        </p>
      </div>
      <p style={{ fontSize: "0.68rem", color: "var(--muted)", textAlign: "right", whiteSpace: "nowrap" }}>
        Huanga · {page}
        <br />
        {today()}
      </p>
    </header>
  );
}

export default function Report() {
  const { proposal, result, sens, reverse, flags } = useResult();
  const withAppendix = useStore((s) => s.printAppendix);
  const core = useStore((s) => s.core);

  if (result.investmentPv <= 0) return null;

  const groups = new Map<string, { name: string; pv: number; parts: string[] }>();
  for (const l of result.lines) {
    const key = l.line.packId ?? l.line.id;
    const heading = l.line.packId ? PACK_BY_ID.get(l.line.packId)?.name ?? l.line.name : l.line.name;
    const g = groups.get(key) ?? { name: heading, pv: 0, parts: [] };
    g.pv += l.netPv;
    g.parts.push(l.line.name);
    groups.set(key, g);
  }
  const grouped = [...groups.values()].sort((a, b) => b.pv - a.pv);
  const readinessScore = core.readiness.reduce((n, c) => n + c.score, 0);

  const cell: React.CSSProperties = { padding: ".3rem .35rem", verticalAlign: "top", fontSize: "0.66rem" };
  const th: React.CSSProperties = { ...cell, fontWeight: 600, color: "var(--muted)", borderBottom: "1px solid var(--ink)", textAlign: "left" };

  return (
    <div className="print-only" style={{ fontSize: "0.78rem", lineHeight: 1.5 }}>
      {/* ------------------------------------------------ page 1 */}
      <section className="print-page">
        <Masthead page="Page 1 · What it is worth" />

        <div style={{ display: "flex", gap: "1.5rem", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap" }}>
          <div>
            <Head>For every $1 invested</Head>
            <p className="u-money" style={{ fontSize: "3.4rem", fontWeight: 700, letterSpacing: "-0.045em", lineHeight: 1, color: "var(--accent)" }}>
              {ratio(result.ratio)}
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <Head>Net present value</Head>
            <p className="u-money" style={{ fontSize: "1.6rem", fontWeight: 700 }}>{money(result.npv)}</p>
            <p style={{ fontSize: "0.68rem", color: "var(--muted)" }}>
              {money(result.benefitsPv)} of value − {money(result.investmentPv)} in
            </p>
          </div>
        </div>

        <p style={{ margin: "1rem 0", fontSize: "0.86rem", lineHeight: 1.6 }}>
          With <strong>{money(result.investmentNominal)}</strong> going in
          {result.governmentShareOfInvestment > 0
            ? ` (including ${money(result.investmentNominal * result.governmentShareOfInvestment)} of government funding)`
            : ""}
          , {proposal.title || "this project"} is estimated to create{" "}
          <strong>{money(result.benefitsPv)}</strong> of social value over {result.horizonYears} years, discounted at{" "}
          {percent(result.rate)}. Every monetised line is pinned to a published Treasury value
          {withAppendix
            ? ", and the appendix lists each one with its row number and source."
            : ". The full list, with row numbers and sources, is available on request."}
        </p>

        <Rule />

        <Head>Money in</Head>
        <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "1rem" }}>
          <tbody>
            {proposal.investments.map((i) => (
              <tr key={i.id}>
                <td style={{ ...cell, fontSize: "0.74rem" }}>{i.name || "Unnamed"}</td>
                <td style={{ ...cell, fontSize: "0.74rem", color: "var(--muted)" }}>{i.kind.replace("-", " ")}</td>
                <td className="u-money" style={{ ...cell, fontSize: "0.74rem", textAlign: "right" }}>{money(i.amount)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={2} style={{ ...cell, fontSize: "0.74rem", fontWeight: 600, borderTop: "1px solid var(--ink)" }}>
                Total · present value at {percent(result.rate)}
              </td>
              <td className="u-money" style={{ ...cell, fontSize: "0.74rem", textAlign: "right", fontWeight: 700, borderTop: "1px solid var(--ink)" }}>
                {money(result.investmentNominal)} · {money(result.investmentPv)}
              </td>
            </tr>
          </tbody>
        </table>

        <Head>What makes up the value</Head>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <tbody>
            {grouped.map((g, i) => (
              <tr key={i}>
                <td style={{ ...cell, fontSize: "0.74rem", width: "38%" }}>
                  <strong>{g.name}</strong>
                </td>
                <td style={{ ...cell, color: "var(--muted)" }}>{g.parts.length === 1 && g.parts[0] === g.name ? "" : g.parts.join(" · ")}</td>
                <td className="u-money" style={{ ...cell, fontSize: "0.74rem", textAlign: "right", whiteSpace: "nowrap" }}>
                  {moneyShort(g.pv)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p style={{ fontSize: "0.68rem", color: "var(--muted)", marginTop: ".6rem" }}>
          After deducting what would have happened anyway, what is displaced from elsewhere, the share of credit
          belonging to others, and the rate the change fades, Huanga counts{" "}
          {percent(result.benefitsPv / (result.grossUndiscounted || 1))} of the headline figure.
        </p>

        <Rule />

        <Head>Where the value lands</Head>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <tbody>
            <tr>
              <td style={{ ...cell, fontSize: "0.74rem" }}>Back to the Crown — benefits paid, tax collected, services not needed</td>
              <td className="u-money" style={{ ...cell, fontSize: "0.74rem", textAlign: "right" }}>
                {money(result.byParty.government)} · {percent(result.byParty.government / (result.benefitsPv || 1))}
              </td>
            </tr>
            <tr>
              <td style={{ ...cell, fontSize: "0.74rem" }}>To whānau and community — income, health, belonging</td>
              <td className="u-money" style={{ ...cell, fontSize: "0.74rem", textAlign: "right" }}>
                {money(result.byParty.nonGovernment)} · {percent(result.byParty.nonGovernment / (result.benefitsPv || 1))}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* ------------------------------------------------ page 2 */}
      <section className={withAppendix ? "print-page" : "print-page print-page-last"}>
        <Masthead page="Page 2 · How confident to be" />

        {proposal.summary ? (
          <>
            <Head>What changes, and what happens without this money</Head>
            <p style={{ marginBottom: "1rem" }}>{proposal.summary}</p>
            <Rule />
          </>
        ) : null}

        <Head>The honest range</Head>
        <p style={{ marginBottom: ".6rem" }}>
          The best estimate is <strong>{ratio(result.ratio)}</strong> per dollar. Across assumptions that are all
          defensible it runs from <strong>{ratio(sens.low)}</strong> to <strong>{ratio(sens.high)}</strong>. With every
          assumption at its pessimistic end at once it is <strong>{ratio(sens.pessimistic)}</strong>.
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "1rem" }}>
          <thead>
            <tr>
              <th style={th}>What the answer turns on</th>
              <th style={{ ...th, textAlign: "right" }}>Low</th>
              <th style={{ ...th, textAlign: "right" }}>High</th>
            </tr>
          </thead>
          <tbody>
            {sens.bars.map((b) => (
              <tr key={b.key}>
                <td style={{ ...cell, fontSize: "0.72rem" }}>
                  <strong>{b.label}</strong>
                  <div style={{ color: "var(--muted)" }}>{b.question}</div>
                </td>
                <td className="u-money" style={{ ...cell, textAlign: "right" }}>{ratio(b.low)}</td>
                <td className="u-money" style={{ ...cell, textAlign: "right" }}>{ratio(b.high)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Head>The checks Treasury asks for</Head>
        <p style={{ marginBottom: "1rem" }}>
          Tested at <strong>{percent(result.alternateRate)}</strong> as well as {percent(result.rate)}, as required for
          every proposal, the return is <strong>{ratio(result.alternate.ratio)}</strong> per dollar. Run in reverse, the
          share of credit claimed could fall to <strong>{percent(Math.min(1, reverse.attributionFactor))}</strong> of
          what is assumed here — an average attribution of{" "}
          <strong>{percent(reverse.averageAttributionAtBreakEven)}</strong> — and the proposal would still break even.
        </p>

        {core.unpriced.length > 0 ? (
          <>
            <Head>Real, and deliberately not counted</Head>
            <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: ".6rem" }}>
              <tbody>
                {core.unpriced.map((u) => (
                  <tr key={u.id}>
                    <td style={{ ...cell, fontSize: "0.74rem", width: "32%" }}><strong>{u.name}</strong></td>
                    <td style={{ ...cell, color: "var(--muted)" }}>{u.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ marginBottom: "1rem" }}>
              {reverse.belowOne
                ? `None of these are in the figure above. Between them they would need to be worth about ${money(reverse.unpricedGapPerYear)} a year for this proposal to pay for itself.`
                : "None of these are in the figure above. The monetised lines already cover their cost without them."}
            </p>
          </>
        ) : null}

        {flags.filter((f) => f.severity !== "note").length > 0 ? (
          <>
            <Head>Known weaknesses in this estimate</Head>
            <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
              {flags
                .filter((f) => f.severity !== "note")
                .map((f) => (
                  <li key={f.id} style={{ marginBottom: ".35rem" }}>
                    <strong>{f.title}.</strong> {f.body}
                  </li>
                ))}
            </ul>
          </>
        ) : null}

        <p style={{ fontSize: "0.64rem", color: "var(--muted)", marginTop: "1.2rem", borderTop: "1px solid var(--line)", paddingTop: ".5rem" }}>
          Impact values from {library.vintage.label}. {library.vintage.publisher}, licensed {library.vintage.licence}.
          Values in {library.vintage.priceYear} dollars. Method follows Social Value International's filters
          (deadweight, displacement, attribution, drop-off) applied to Treasury's published unit values.
        </p>
      </section>

      {/* ------------------------------------------------ appendix */}
      {withAppendix ? (
        <section className="print-page print-page-last">
          <Masthead page="Appendix · Every line" />

          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "1.2rem" }}>
            <thead>
              <tr>
                {["Line", "Treasury row and source", "Qty", "Yrs", "Anyway", "Others", "Ours", "Fades", "Kept", "Value"].map((h) => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.lines.map((l) => (
                <tr key={l.line.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ ...cell, width: "20%" }}>
                    <strong>{l.line.name}</strong>
                    <div style={{ color: "var(--muted)" }}>{l.line.note}</div>
                  </td>
                  <td style={{ ...cell, width: "26%", color: "var(--muted)" }}>
                    <strong style={{ color: "var(--ink)" }}>{l.citation ?? "Applicant's own figure"}</strong>
                    <div>{l.label} · {money(l.unitValue)} {l.unit.toLowerCase()} · {l.party === "government" ? "Crown" : "people"}</div>
                    <div>{l.sources.join("; ")}</div>
                  </td>
                  <td className="u-tabular" style={cell}>{l.line.quantity}</td>
                  <td className="u-tabular" style={cell}>
                    {l.line.durationYears}{l.line.intakeYears > 1 ? `×${l.line.intakeYears}` : ""}
                  </td>
                  <td className="u-tabular" style={cell}>{percent(l.line.deadweight)}</td>
                  <td className="u-tabular" style={cell}>{percent(l.line.displacement)}</td>
                  <td className="u-tabular" style={cell}>{percent(l.line.attribution)}</td>
                  <td className="u-tabular" style={cell}>{percent(l.line.dropoff)}</td>
                  <td className="u-tabular" style={cell}>{percent(l.retained)}</td>
                  <td className="u-money" style={{ ...cell, textAlign: "right", whiteSpace: "nowrap" }}>{money(l.netPv)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={9} style={{ ...cell, fontWeight: 600 }}>Total, present value</td>
                <td className="u-money" style={{ ...cell, textAlign: "right", fontWeight: 700 }}>{money(result.benefitsPv)}</td>
              </tr>
            </tfoot>
          </table>

          {readinessScore > 0 ? (
            <>
              <Head>How this application reads against the criteria — {readinessScore} of {core.readiness.length * 2}</Head>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  {core.readiness.map((c) => (
                    <tr key={c.id}>
                      <td style={{ ...cell, fontSize: "0.72rem", width: "26%" }}><strong>{c.title}</strong></td>
                      <td style={{ ...cell, color: "var(--muted)" }}>{c.prompt}</td>
                      <td style={{ ...cell, textAlign: "right", whiteSpace: "nowrap" }}>
                        {c.score === 2 ? "Clearly" : c.score === 1 ? "Partly" : "Not yet"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
