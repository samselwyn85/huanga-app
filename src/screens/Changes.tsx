import { PACKS, type Answers, type PackField } from "../packs";
import Library from "./Library";
import { useStore } from "../store";
import { Help, Label, NumberField, ScreenHead, SelectField, Sheet, TextField } from "../ui";

function Field({ packId, field, answers }: { packId: string; field: PackField; answers: Answers }) {
  const setAnswer = useStore((s) => s.setAnswer);
  if (field.showIf && !field.showIf(answers)) return null;

  if (field.kind === "choice") {
    return (
      <SelectField
        label={field.label}
        help={field.help}
        value={String(answers[field.key] ?? field.options?.[0]?.value ?? "")}
        onChange={(v) => setAnswer(packId, field.key, v)}
        options={field.options ?? []}
      />
    );
  }

  return (
    <NumberField
      label={field.label}
      help={field.help}
      value={Number(answers[field.key] ?? 0)}
      min={field.min ?? 0}
      max={field.max}
      // Counts and years are whole; only points move in halves.
      step={field.step ?? (field.kind === "points" ? undefined : 1)}
      suffix={field.suffix}
      onChange={(v) => setAnswer(packId, field.key, v)}
    />
  );
}

export default function Changes() {
  const core = useStore((s) => s.core);
  const togglePack = useStore((s) => s.togglePack);
  const addUnpriced = useStore((s) => s.addUnpriced);
  const updateUnpriced = useStore((s) => s.updateUnpriced);
  const removeUnpriced = useStore((s) => s.removeUnpriced);
  const go = useStore((s) => s.go);

  const chosen = PACKS.filter((p) => core.selectedPacks.includes(p.id));

  return (
    <div className="stack">
      <ScreenHead
        step="Step 2 of 3"
        title="What will change"
        blurb="Tick what this money creates, then say how many. Each answer is matched to a published Treasury value behind the scenes — you never have to open the spreadsheet."
      />

      <Sheet className="stack">
        <div className="stack-xs">
          <Label>Tick everything this project changes</Label>
          <Help>Only the ones you tick will ask you questions.</Help>
        </div>
        <div style={{ display: "grid", gap: ".6rem", gridTemplateColumns: "repeat(auto-fill, minmax(16rem, 1fr))" }}>
          {PACKS.map((p) => {
            const on = core.selectedPacks.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                className="chip"
                aria-pressed={on}
                onClick={() => togglePack(p.id)}
                style={{ borderRadius: "var(--radius)", padding: ".7rem .9rem", display: "grid", gap: ".15rem" }}
              >
                <span style={{ fontWeight: 500, color: on ? "var(--accent)" : "var(--ink)" }}>{p.name}</span>
                <span style={{ fontSize: "12px", color: "var(--faint)", lineHeight: 1.45 }}>{p.question}</span>
              </button>
            );
          })}
        </div>
      </Sheet>

      {chosen.map((pack) => (
        <Sheet key={pack.id} className="stack">
          <div className="stack-xs">
            <h2 style={{ fontSize: "1.15rem" }}>{pack.name}</h2>
            <Help>{pack.blurb}</Help>
          </div>
          <div style={{ display: "grid", gap: "1.1rem", gridTemplateColumns: "repeat(auto-fit, minmax(16rem, 1fr))" }}>
            {pack.fields.map((f) => (
              <Field key={f.key} packId={pack.id} field={f} answers={core.packAnswers[pack.id] ?? pack.defaults} />
            ))}
          </div>
        </Sheet>
      ))}

      {chosen.length === 0 ? (
        <Sheet>
          <p className="field-help">Nothing ticked yet. Start with the one your project is most obviously for.</p>
        </Sheet>
      ) : null}

      <Library />

      <Sheet className="stack">
        <div className="stack-xs">
          <Label>What else changes that cannot be priced?</Label>
          <Help>
            Marae resilience, provenance, te reo in the workplace, mana. These never enter the number — but Treasury
            asks you to argue them, and Huanga will work out what they would have to be worth.
          </Help>
        </div>

        {core.unpriced.map((u) => (
          <div key={u.id} style={{ display: "grid", gap: ".75rem", gridTemplateColumns: "minmax(12rem,1fr) minmax(14rem,1.4fr) auto", alignItems: "end" }}>
            <TextField label="What is it?" value={u.name} placeholder="e.g. traced provenance" onChange={(name) => updateUnpriced(u.id, { name })} />
            <TextField label="Why does it matter?" value={u.note} placeholder="One line an assessor can weigh" onChange={(note) => updateUnpriced(u.id, { note })} />
            <button type="button" className="btn-quiet" style={{ paddingBottom: ".7rem" }} onClick={() => removeUnpriced(u.id)}>
              Remove
            </button>
          </div>
        ))}

        <div>
          <button type="button" className="btn btn-ghost" onClick={addUnpriced}>
            Add one
          </button>
        </div>
      </Sheet>

      <div style={{ display: "flex", justifyContent: "space-between", gap: ".6rem" }}>
        <button type="button" className="btn btn-ghost" onClick={() => go(1)}>
          Back
        </button>
        <button type="button" className="btn" onClick={() => go(3)}>
          See what it is worth
        </button>
      </div>
    </div>
  );
}
