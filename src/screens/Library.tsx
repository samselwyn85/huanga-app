import { useMemo, useState } from "react";

import raw from "../data/cbax.json";
import type { CbaxLibrary, CbaxValue, OutcomeLine } from "../engine/types";
import { money } from "../format";
import { search, shorten } from "../librarySearch";
import { newId, useStore } from "../store";
import { Help, Label, NumberField, SelectField, Sheet, TextField } from "../ui";

const library = raw as unknown as CbaxLibrary;

/**
 * Everything the eight packs do not cover.
 *
 * The packs handle the projects we could anticipate. This handles the ones we
 * could not — a reoffending programme, a kaumātua health service, a cycleway.
 * All 269 published values are searchable, in the words a person would
 * actually use rather than Treasury's.
 */

/** Sensible, cautious starting filters for anything added by hand. */
const DEFAULTS = {
  quantity: 0,
  lagYears: 0,
  durationYears: 3,
  intakeYears: 1,
  deadweight: 0.25,
  displacement: 0.1,
  attribution: 0.5,
  dropoff: 0.1,
  polarity: "benefit",
  role: "primary",
} as const;

export default function Library() {
  const extraLines = useStore((s) => s.core.extraLines);
  const addExtraLine = useStore((s) => s.addExtraLine);
  const removeExtraLine = useStore((s) => s.removeExtraLine);
  const updateExtraLine = useStore((s) => s.updateExtraLine);

  const [query, setQuery] = useState("");
  const results = useMemo(() => search(query), [query]);

  const addFromLibrary = (entry: CbaxValue) => {
    addExtraLine({
      ...DEFAULTS,
      id: newId("line"),
      name: shorten(entry.description),
      proxy: { kind: "cbax", row: entry.row },
      evidence: "high",
      note: "",
    } as OutcomeLine);
    setQuery("");
  };

  const addOwnFigure = () => {
    addExtraLine({
      ...DEFAULTS,
      id: newId("own"),
      name: "",
      proxy: { kind: "custom", label: "", value: 0, party: "non-government", source: "" },
      evidence: "low",
      note: "",
    } as OutcomeLine);
  };

  return (
    <Sheet className="stack">
      <div className="stack-xs">
        <Label>Something else</Label>
        <Help>
          The packs above cover the common projects. If yours changes something they miss, search all{" "}
          {library.count} published Treasury values here — try “reoffending”, “mould”, “hospital”, “kaumātua”.
        </Help>
      </div>

      <TextField
        label="What does your project change?"
        value={query}
        placeholder="crime, cold homes, doctor visits, carbon…"
        onChange={setQuery}
      />

      {query.trim().length >= 2 ? (
        results.length > 0 ? (
          <div className="rows">
            {results.map((e) => (
              <div className="row" key={e.row}>
                <div className="stack-xs">
                  <strong>{shorten(e.description)}</strong>
                  <span className="field-help">
                    CBAx row {e.row} · {e.domain} · {e.party === "government" ? "affects the Crown" : "affects people"}
                    {e.direction === "cost" ? " · a cost, so counted as avoided" : ""}
                  </span>
                </div>
                <div style={{ display: "flex", gap: ".75rem", alignItems: "baseline" }}>
                  <span className="row-v">
                    {money(Math.abs(e.value))}
                    <span className="field-help"> {e.unit.toLowerCase()}</span>
                  </span>
                  <button type="button" className="btn btn-ghost" style={{ minHeight: "2.1rem" }} onClick={() => addFromLibrary(e)}>
                    Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="field-help">
            Nothing matched “{query}”. Treasury has no value for everything — if there is none for yours, add it as
            something that cannot be priced above, or use your own figure below.
          </p>
        )
      ) : null}

      <div>
        <button type="button" className="btn btn-ghost" onClick={addOwnFigure}>
          Use my own figure instead
        </button>
      </div>

      {extraLines.length > 0 ? (
        <div className="stack">
          <hr className="divider" />
          <Label>What you have added</Label>
          {extraLines.map((line) => (
            <div key={line.id} className="stack-sm" style={{ borderLeft: "2px solid var(--accent)", paddingLeft: "1rem" }}>
              <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))" }}>
                <TextField
                  label="Call it what you would in the application"
                  value={line.name}
                  placeholder="e.g. Fewer young people reoffending"
                  onChange={(name) => updateExtraLine(line.id, { name })}
                />
                <NumberField
                  label="How many, each year?"
                  value={line.quantity}
                  min={0}
                  step={1}
                  onChange={(quantity) => updateExtraLine(line.id, { quantity })}
                />
              </div>

              {line.proxy.kind === "custom" ? (
                <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(13rem, 1fr))" }}>
                  <NumberField
                    label="What is one worth, per year?"
                    value={line.proxy.value}
                    min={0}
                    onChange={(value) =>
                      updateExtraLine(line.id, { proxy: { ...line.proxy, kind: "custom", value } as OutcomeLine["proxy"] })
                    }
                  />
                  <SelectField
                    label="Who gets that value?"
                    value={line.proxy.party}
                    onChange={(party) =>
                      updateExtraLine(line.id, {
                        proxy: { ...line.proxy, kind: "custom", party } as OutcomeLine["proxy"],
                      })
                    }
                    options={[
                      { value: "non-government", label: "People and whānau" },
                      { value: "government", label: "The Crown" },
                    ]}
                  />
                  <TextField
                    label="Where does that figure come from?"
                    help="Required. A number nobody can look up gets struck out."
                    value={line.proxy.source}
                    placeholder="e.g. FY25 board pack, page 12"
                    onChange={(source) =>
                      updateExtraLine(line.id, { proxy: { ...line.proxy, kind: "custom", source } as OutcomeLine["proxy"] })
                    }
                  />
                </div>
              ) : null}

              <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(11rem, 1fr))" }}>
                <NumberField label="Years it lasts" value={line.durationYears} min={1} max={50} step={1} onChange={(durationYears) => updateExtraLine(line.id, { durationYears })} />
                <NumberField label="Yearly intakes" value={line.intakeYears} min={1} max={20} step={1} onChange={(intakeYears) => updateExtraLine(line.id, { intakeYears })} />
                <NumberField label="Years before it starts" value={line.lagYears} min={0} max={20} step={1} onChange={(lagYears) => updateExtraLine(line.id, { lagYears })} />
                <SelectField
                  label="Is this better or worse?"
                  value={line.polarity}
                  onChange={(polarity) => updateExtraLine(line.id, { polarity: polarity as OutcomeLine["polarity"] })}
                  options={[
                    { value: "benefit", label: "Better — this is a gain" },
                    { value: "disbenefit", label: "Worse — this is a cost of the project" },
                  ]}
                />
                <SelectField
                  label="How good is your evidence?"
                  value={line.evidence}
                  onChange={(evidence) => updateExtraLine(line.id, { evidence: evidence as OutcomeLine["evidence"] })}
                  options={[
                    { value: "high", label: "Strong — measured, published" },
                    { value: "medium", label: "Reasonable — indicative" },
                    { value: "low", label: "Weak — our best estimate" },
                  ]}
                />
              </div>

              <TextField
                label="Who exactly are you counting, and what happens without the funding?"
                help="One line. This is what makes the number checkable rather than merely stated."
                value={line.note}
                placeholder="12 of the 18 who were actually on Jobseeker; without the fund the intake does not run."
                onChange={(note) => updateExtraLine(line.id, { note })}
              />

              <div>
                <button type="button" className="btn-quiet" onClick={() => removeExtraLine(line.id)}>
                  Remove this one
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </Sheet>
  );
}
