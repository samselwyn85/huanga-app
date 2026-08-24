import { money } from "../format";
import { useStore } from "../store";
import { Help, Label, NumberField, ScreenHead, SelectField, Sheet, TextField } from "../ui";

const REGIONS = [
  "Northland / Te Tai Tokerau", "Auckland / Tāmaki Makaurau", "Waikato", "Bay of Plenty / Te Moana-a-Toi",
  "Gisborne / Te Tairāwhiti", "Hawke's Bay / Te Matau-a-Māui", "Taranaki", "Manawatū-Whanganui",
  "Wellington / Te Whanganui-a-Tara", "Tasman", "Nelson / Whakatū", "Marlborough", "West Coast / Te Tai o Poutini",
  "Canterbury / Waitaha", "Otago / Ōtākou", "Southland / Murihiku", "More than one region", "Nationwide",
];

const KINDS = [
  { value: "government", label: "Government fund" },
  { value: "co-investment", label: "Co-investment" },
  { value: "in-kind", label: "In-kind (time, space, gear)" },
];

export default function Project() {
  const core = useStore((s) => s.core);
  const patch = useStore((s) => s.patch);
  const addInvestment = useStore((s) => s.addInvestment);
  const updateInvestment = useStore((s) => s.updateInvestment);
  const removeInvestment = useStore((s) => s.removeInvestment);
  const go = useStore((s) => s.go);

  const total = core.investments.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);

  return (
    <div className="stack">
      <ScreenHead
        step="Step 1 of 3"
        title="Your project"
        blurb="What it is called, who is behind it, and every dollar going in. Nothing here is stored on a server."
      />

      <Sheet className="stack">
        <TextField
          label="What is the project called?"
          value={core.title}
          placeholder="e.g. Te Ara Mahi"
          onChange={(title) => patch({ title })}
        />
        <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(15rem, 1fr))" }}>
          <TextField
            label="Who is applying?"
            value={core.organisation}
            placeholder="Your organisation"
            onChange={(organisation) => patch({ organisation })}
          />
          <SelectField
            label="Where?"
            value={core.region}
            onChange={(region) => patch({ region })}
            options={[{ value: "", label: "Pick a region" }, ...REGIONS.map((r) => ({ value: r, label: r }))]}
          />
        </div>
        <TextField
          label="Which fund are you applying to?"
          value={core.fund}
          placeholder="e.g. Māori Development Fund"
          onChange={(fund) => patch({ fund })}
        />
        <TextField
          label="What changes, and what happens without this money?"
          help="Two or three sentences. This is the counterfactual, and it is the first thing an assessor tests."
          value={core.summary}
          multiline
          placeholder="Without this funding the intake does not run this year, and…"
          onChange={(summary) => patch({ summary })}
        />
      </Sheet>

      <Sheet className="stack">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "1rem", flexWrap: "wrap" }}>
          <div className="stack-xs">
            <Label>Money in</Label>
            <Help>Every dollar: the fund you are asking for, what you are putting in, and what others contribute — cash or in kind.</Help>
          </div>
          <p className="figure-sm" style={{ color: "var(--ink)" }}>{money(total)}</p>
        </div>

        <div className="stack-sm">
          {core.investments.map((inv) => (
            <div
              key={inv.id}
              style={{
                display: "grid",
                gap: ".75rem",
                gridTemplateColumns: "minmax(9rem, 2fr) minmax(7rem, 1fr) minmax(8rem, 1fr) minmax(6rem, .7fr) auto",
                alignItems: "end",
              }}
            >
              <TextField label="What is it?" value={inv.name} placeholder="e.g. MDF grant" onChange={(name) => updateInvestment(inv.id, { name })} />
              <NumberField label="How much?" value={inv.amount} min={0} onChange={(amount) => updateInvestment(inv.id, { amount })} />
              <SelectField label="Kind" value={inv.kind} onChange={(kind) => updateInvestment(inv.id, { kind: kind as typeof inv.kind })} options={KINDS} />
              {core.horizonYears > 1 ? (
                <SelectField
                  label="When?"
                  value={String(inv.year)}
                  onChange={(year) => updateInvestment(inv.id, { year: Number(year) })}
                  options={Array.from({ length: Math.min(core.horizonYears, 10) }, (_, i) => ({
                    value: String(i),
                    label: i === 0 ? "Year 1" : `Year ${i + 1}`,
                  }))}
                />
              ) : null}
              <button
                type="button"
                className="btn-quiet"
                style={{ paddingBottom: ".7rem" }}
                onClick={() => removeInvestment(inv.id)}
                disabled={core.investments.length === 1}
                aria-label={`Remove ${inv.name || "this line"}`}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div>
          <button type="button" className="btn btn-ghost" onClick={addInvestment}>
            Add another
          </button>
        </div>
      </Sheet>

      <Sheet className="stack">
        <div className="stack-xs">
          <Label>How to count it</Label>
          <Help>Sensible defaults. Change them only if your project genuinely differs.</Help>
        </div>
        <div style={{ display: "grid", gap: "1.1rem", gridTemplateColumns: "repeat(auto-fit, minmax(16rem, 1fr))" }}>
          <NumberField
            label="How many years should we look ahead?"
            help="Long enough to capture the change, short enough to defend. Ten is usual."
            value={core.horizonYears}
            min={1}
            max={50}
            step={1}
            suffix="years"
            onChange={(horizonYears) => patch({ horizonYears })}
          />
          <SelectField
            label="What kind of project is this?"
            help="Treasury discounts social projects at 2% and commercial ventures at 8%. Both are tested either way."
            value={core.basis}
            onChange={(basis) => patch({ basis: basis as typeof core.basis })}
            options={[
              { value: "nonCommercial", label: "Community or social — 2%" },
              { value: "commercial", label: "Commercial venture — 8%" },
            ]}
          />
        </div>
      </Sheet>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: ".6rem" }}>
        <button type="button" className="btn" onClick={() => go(2)}>
          Next — what will change
        </button>
      </div>
    </div>
  );
}
