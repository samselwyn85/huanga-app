import { useRef, useState } from "react";

import { moneyShort, ratio } from "./format";
import Changes from "./screens/Changes";
import HelpOverlay from "./screens/Help";
import Project from "./screens/Project";
import Report from "./screens/Report";
import Return, { useResult } from "./screens/Return";
import { exportDraft, importDraft, useStore, type Screen } from "./store";
import { Help, Label, Sheet } from "./ui";

const STEPS: Array<{ n: Screen; label: string }> = [
  { n: 1, label: "Your project" },
  { n: 2, label: "What will change" },
  { n: 3, label: "What it is worth" },
];

function Readiness() {
  const readiness = useStore((s) => s.core.readiness);
  const setReadiness = useStore((s) => s.setReadiness);
  const close = useStore((s) => s.setShowReadiness);

  const score = readiness.reduce((sum, c) => sum + c.score, 0);
  const max = readiness.length * 2;
  const gaps = readiness.filter((c) => c.score < 2);

  return (
    <Sheet className="stack">
      <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "baseline", flexWrap: "wrap" }}>
        <div className="stack-xs">
          <Label>How an assessor would read this</Label>
          <Help>Score yourself honestly. The gaps are what to fix before you submit.</Help>
        </div>
        <p className="figure-sm">
          {score}<span style={{ color: "var(--faint)", fontSize: "1rem" }}> / {max}</span>
        </p>
      </div>

      <div className="rows">
        {readiness.map((c) => (
          <div className="row" key={c.id} style={{ gridTemplateColumns: "1fr auto" }}>
            <div className="stack-xs">
              <strong>{c.title}</strong>
              <span className="field-help">{c.prompt}</span>
            </div>
            <div style={{ display: "flex", gap: ".3rem" }}>
              {([0, 1, 2] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  className="chip"
                  aria-pressed={c.score === v}
                  style={{ minWidth: "4.5rem", justifyContent: "center", textAlign: "center", padding: ".3rem .6rem", minHeight: "2rem", fontSize: "12px" }}
                  onClick={() => setReadiness(c.id, { score: v })}
                >
                  {v === 0 ? "Not yet" : v === 1 ? "Partly" : "Clearly"}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {gaps.length > 0 ? (
        <div className="flag">
          <span className="flag-t">{gaps.length} thing{gaps.length === 1 ? "" : "s"} to tidy up first</span>
          <p className="flag-b">{gaps.map((g) => g.title.toLowerCase()).join(", ")}.</p>
        </div>
      ) : (
        <div className="flag flag-note">
          <span className="flag-t">Nothing obviously missing</span>
          <p className="flag-b">All six criteria are clearly addressed. Print the report and put it in the pack.</p>
        </div>
      )}

      <div>
        <button type="button" className="btn btn-ghost" onClick={() => close(false)}>
          Close
        </button>
      </div>
    </Sheet>
  );
}

function LiveFigures() {
  const { result } = useResult();
  if (result.investmentPv <= 0) return null;
  return (
    <div style={{ display: "flex", gap: "1.25rem", alignItems: "baseline", flexWrap: "wrap" }}>
      <span className="u-money" style={{ fontWeight: 700, fontSize: "1.35rem", color: "var(--accent)" }}>
        {ratio(result.ratio)}
      </span>
      <span className="field-help">per $1 · {moneyShort(result.npv)} net</span>
    </div>
  );
}

export default function App() {
  const screen = useStore((s) => s.screen);
  const go = useStore((s) => s.go);
  const core = useStore((s) => s.core);
  const prefs = useStore((s) => s.prefs);
  const setKeepOnDevice = useStore((s) => s.setKeepOnDevice);
  const load = useStore((s) => s.load);
  const reset = useStore((s) => s.reset);
  const showReadiness = useStore((s) => s.showReadiness);

  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      load(await importDraft(file));
      setError(null);
      go(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That file could not be opened.");
    }
  };

  return (
    <div className="shell">
      <header className="topbar no-print">
        <div className="wrap" style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap", paddingBlock: ".7rem" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: ".65rem", marginRight: "auto" }}>
            <span className="brandmark">Huanga</span>
            <span className="u-label">{core.title || "Untitled project"}</span>
          </div>
          <LiveFigures />
          <div style={{ display: "flex", gap: ".4rem", flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="How Huanga works"
              title="How Huanga works"
              style={{
                display: "grid", placeItems: "center", width: "2rem", height: "2rem",
                borderRadius: "50%", border: "1px solid var(--line-strong)",
                background: "var(--sheet)", color: "var(--muted)",
                font: "inherit", fontSize: "13px", fontWeight: 500, cursor: "pointer",
              }}
            >
              ?
            </button>
            <button type="button" className="btn-quiet" onClick={() => exportDraft(core)}>
              Save draft
            </button>
            <button type="button" className="btn-quiet" onClick={() => fileRef.current?.click()}>
              Open draft
            </button>
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                if (confirm("Clear everything and start again? Anything not saved to a file will be lost.")) reset();
              }}
            >
              Start again
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => void onImport(e.target.files?.[0])}
          />
        </div>

        <nav className="wrap steps" aria-label="Steps">
          {STEPS.map((s) => (
            <button
              key={s.n}
              type="button"
              className={`step${screen > s.n ? " done" : ""}`}
              aria-current={screen === s.n ? "step" : undefined}
              onClick={() => go(s.n)}
            >
              <span className="n">{s.n}</span>
              {s.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="wrap no-print" style={{ flex: 1, paddingBlock: "clamp(1.5rem, 4vw, 2.75rem)" }}>
        {error ? (
          <div className="flag flag-stop" style={{ marginBottom: "1.25rem" }}>
            <span className="flag-t">Could not open that draft</span>
            <p className="flag-b">{error}</p>
          </div>
        ) : null}

        {prefs.keepOnDevice ? (
          <div className="flag flag-note no-print" style={{ marginBottom: "1.25rem" }}>
            <span className="flag-t">This draft is being kept on this device</span>
            <p className="flag-b">
              It stays in this browser until you clear it. Do not leave it on a shared computer.{" "}
              <button type="button" className="btn-quiet" style={{ color: "inherit" }} onClick={() => setKeepOnDevice(false)}>
                Stop keeping it
              </button>
            </p>
          </div>
        ) : null}

        {showReadiness ? <div style={{ marginBottom: "1.5rem" }}><Readiness /></div> : null}

        {screen === 1 ? <Project /> : screen === 2 ? <Changes /> : <Return />}
      </main>

      <Report />

      {helpOpen ? <HelpOverlay onClose={() => setHelpOpen(false)} /> : null}

      <footer className="no-print" style={{ borderTop: "1px solid var(--line)", marginTop: "2rem" }}>
        <div className="wrap" style={{ paddingBlock: "1.25rem", display: "flex", gap: "1.5rem", flexWrap: "wrap", justifyContent: "space-between" }}>
          <p className="field-help" style={{ maxWidth: "44ch" }}>
            Impact values © The Treasury, CC BY 4.0. Nothing you type is sent anywhere — close the tab and it is gone
            unless you saved a file. <a href="./guide.html">How to use Huanga</a> · <a href="./terms.html">What the words mean</a>.
          </p>
          <label style={{ display: "flex", gap: ".5rem", alignItems: "center", fontSize: "12.5px", color: "var(--muted)" }}>
            <input
              type="checkbox"
              checked={prefs.keepOnDevice}
              onChange={(e) => setKeepOnDevice(e.target.checked)}
              style={{ accentColor: "var(--accent)" }}
            />
            Keep my draft on this device
          </label>
        </div>
      </footer>
    </div>
  );
}
