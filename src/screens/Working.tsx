import raw from "../data/cbax.json";
import type { CbaxLibrary } from "../engine/types";
import { money, moneyShort, percent, ratio } from "../format";
import { useStore } from "../store";
import { Help, Label, Sheet } from "../ui";
import { useResult } from "./Return";

const library = raw as unknown as CbaxLibrary;

/**
 * Everything the simple screens hide.
 *
 * A kaitono never has to open this. An advisor or assessor opens it first,
 * and every figure on it names the Treasury row it came from.
 */
export default function Working() {
  const { result, sens, proposal } = useResult();
  const setOverride = useStore((s) => s.setOverride);
  const clearOverrides = useStore((s) => s.clearOverrides);
  const overrides = useStore((s) => s.core.overrides);

  const exportCsv = () => {
    const head = [
      "Line", "CBAx row", "Treasury description", "Wellbeing domain", "Unit", "Value 2026", "Who benefits",
      "Quantity", "Lag (yrs)", "Duration (yrs)", "Intakes", "Deadweight", "Displacement", "Attribution",
      "Drop-off", "Kept", "Gross undiscounted", "Net present value", "Evidence", "Note", "Source",
    ];
    const rows = result.lines.map((l) => [
      l.line.name, l.citation?.replace("CBAx row ", "") ?? "custom", l.label, l.domain, l.unit,
      l.unitValue.toFixed(2), l.party, l.line.quantity, l.line.lagYears, l.line.durationYears, l.line.intakeYears,
      l.line.deadweight, l.line.displacement, l.line.attribution, l.line.dropoff, l.retained.toFixed(4),
      l.grossUndiscounted.toFixed(2), l.netPv.toFixed(2), l.line.evidence, l.line.note, l.sources.join(" | "),
    ]);
    const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [
      [`Huanga working — ${proposal.title || "untitled"}`],
      [library.vintage.label, `${library.vintage.publisher}, ${library.vintage.licence}`],
      [`Discounted at ${percent(result.rate)} over ${result.horizonYears} years`],
      [],
      head,
      ...rows,
    ]
      .map((r) => r.map(esc).join(","))
      .join("\r\n");

    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(proposal.title || "huanga").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-working.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const max = Math.max(...sens.bars.map((b) => b.high), result.ratio) * 1.05 || 1;

  return (
    <div className="stack" style={{ marginTop: ".5rem" }}>
      <Sheet className="stack">
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "baseline" }}>
          <div className="stack-xs">
            <Label>What moves the answer most</Label>
            <Help>Each bar is that assumption alone, moved across a range that stays defensible.</Help>
          </div>
          <span className="field-help">Best estimate {ratio(result.ratio)}</span>
        </div>

        <div className="stack-sm">
          {sens.bars.map((b) => (
            <div key={b.key} style={{ display: "grid", gap: ".3rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", fontSize: "13px" }}>
                <span>{b.label}</span>
                <span className="u-tabular field-help">
                  {ratio(b.low)} – {ratio(b.high)}
                </span>
              </div>
              <div className="meter">
                <span
                  className="meter-span"
                  style={{ left: `${(b.low / max) * 100}%`, right: `${100 - (b.high / max) * 100}%`, background: "var(--accent-tint)" }}
                />
                <span className="meter-pt" style={{ left: `${(result.ratio / max) * 100}%` }} />
              </div>
              <span className="field-help">{b.question}</span>
            </div>
          ))}
        </div>

        <div className="flag flag-note">
          <span className="flag-t">If every assumption went against you</span>
          <p className="flag-b">
            All four filters at their pessimistic end at once gives {ratio(sens.pessimistic)} per $1. That is the floor a
            sceptical assessor would model.
          </p>
        </div>
      </Sheet>

      <Sheet className="stack">
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "baseline" }}>
          <div className="stack-xs">
            <Label>Every line, and where it comes from</Label>
            <Help>
              {library.vintage.label}. {library.vintage.publisher}, {library.vintage.licence}.
            </Help>
          </div>
          <div style={{ display: "flex", gap: ".5rem" }}>
            {Object.keys(overrides).length > 0 ? (
              <button type="button" className="btn-quiet" onClick={clearOverrides}>
                Reset my changes
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost" onClick={exportCsv}>
              Export CSV
            </button>
          </div>
        </div>

        <div className="scrollx">
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px", minWidth: "52rem" }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--faint)" }}>
                {["Line", "Treasury row", "Qty", "Yrs", "Anyway?", "Others?", "Ours", "Fades", "Kept", "Value"].map((h) => (
                  <th key={h} style={{ padding: ".5rem .4rem", fontWeight: 600, borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.lines.map((l) => (
                <tr key={l.line.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: ".55rem .4rem", minWidth: "13rem" }}>
                    <div style={{ fontWeight: 500 }}>{l.line.name}</div>
                    <div style={{ color: "var(--faint)", fontSize: "11.5px", lineHeight: 1.45 }}>{l.line.note}</div>
                  </td>
                  <td style={{ padding: ".55rem .4rem", minWidth: "14rem", color: "var(--muted)" }}>
                    {l.citation ? <div>{l.citation}</div> : <div>Your own figure</div>}
                    <div style={{ color: "var(--faint)", fontSize: "11.5px" }}>
                      {l.label} · {money(l.unitValue)} {l.unit.toLowerCase()} · {l.party === "government" ? "Crown" : "people"}
                    </div>
                  </td>
                  <td className="u-tabular" style={{ padding: ".55rem .4rem" }}>{l.line.quantity}</td>
                  <td className="u-tabular" style={{ padding: ".55rem .4rem", whiteSpace: "nowrap" }}>
                    {l.line.durationYears}
                    {l.line.intakeYears > 1 ? ` ×${l.line.intakeYears}` : ""}
                  </td>
                  {(["deadweight", "displacement", "attribution", "dropoff"] as const).map((k) => (
                    <td key={k} style={{ padding: ".55rem .3rem" }}>
                      <input
                        className="input input-num"
                        style={{ width: "4.2rem", padding: ".3rem .4rem", fontSize: "12.5px" }}
                        type="text"
                        inputMode="decimal"
                        aria-label={`${k} for ${l.line.name}`}
                        value={Math.round(l.line[k] * 100)}
                        onChange={(e) => {
                          const n = Number(e.target.value.replace(/[^0-9]/g, ""));
                          setOverride(l.line.id, { [k]: Math.min(100, Math.max(0, n)) / 100 });
                        }}
                      />
                    </td>
                  ))}
                  <td className="u-tabular" style={{ padding: ".55rem .4rem", color: "var(--muted)" }}>{percent(l.retained)}</td>
                  <td className="u-tabular row-v" style={{ padding: ".55rem .4rem", textAlign: "right" }}>{moneyShort(l.netPv)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={9} style={{ padding: ".7rem .4rem", fontWeight: 500 }}>
                  Total, present value
                </td>
                <td className="row-v" style={{ padding: ".7rem .4rem", textAlign: "right", fontWeight: 700 }}>
                  {money(result.benefitsPv)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <Help>
          The four percentages are editable. "Anyway?" is how much would have happened without the fund; "Others?" is
          how much is taken from somewhere else; "Ours" is the share of the credit this project claims; "Fades" is how
          fast it drops away each year.
        </Help>
      </Sheet>
    </div>
  );
}
