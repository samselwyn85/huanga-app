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
                gridTemplateColumns: "minmax(10rem, 2fr) minmax(8rem, 1fr) minmax(9rem, 1fr) auto",
                alignItems: "end",
              }}
            >
              <TextField label="What is it?" value={inv.name} placeholder="e.g. MDF grant" onChange={(name) => updateInvestment(inv.id, { name })} />
              <NumberField label="How much?" value={inv.amount} min={0} onChange={(amount) => updateInvestment(inv.id, { amount })} />
              <SelectField label="Kind" value={inv.kind} onChange={(kind) => updateInvestment(inv.id, { kind: kind as typeof inv.kind })} options={KINDS} />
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

      <div style={{ display: "flex", justifyContent: "flex-end", gap: ".6rem" }}>
        <button type="button" className="btn" onClick={() => go(2)}>
          Next — what will change
        </button>
      </div>
    </div>
  );
}
