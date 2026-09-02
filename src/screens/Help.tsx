import { useEffect, useRef } from "react";

import { Label } from "../ui";

/**
 * The help that ships inside the file.
 *
 * There is a fuller guide online, but the tool's whole promise is that you
 * can email one file and use it with no internet — and in that situation a
 * link to the guide goes nowhere. So the things you cannot afford to miss
 * live in here, where they travel with the tool and cannot be separated
 * from it.
 *
 * Deliberately short. Anything that is merely useful belongs in the guide;
 * this is only what someone loses work or credibility by not knowing.
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

export default function Help({ onClose }: { onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<Element | null>(null);

  useEffect(() => {
    returnTo.current = document.activeElement;
    panel.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;

      // Keep Tab inside the dialog, so keyboard users cannot wander into the
      // form behind it and lose track of where they are.
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || active === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (returnTo.current instanceof HTMLElement) returnTo.current.focus();
    };
  }, [onClose]);

  return (
    <div
      className="no-print"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "color-mix(in srgb, var(--ink) 40%, transparent)",
        display: "grid",
        placeItems: "start center",
        padding: "clamp(1rem, 5vh, 3rem) 1rem",
        overflowY: "auto",
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        tabIndex={-1}
        className="sheet sheet-pad stack"
        style={{ width: "min(38rem, 100%)", outline: "none" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
          <div className="stack-xs">
            <Label>How Huanga works</Label>
            <h2 id="help-title" style={{ fontSize: "1.5rem" }}>
              Four things worth knowing
            </h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ minHeight: "2.2rem" }}>
            Close
          </button>
        </div>

        <div className="flag">
          <span className="flag-t">Your work is not saved anywhere</span>
          <p className="flag-b">
            Close the tab and it is gone. That is deliberate — nothing you type ever leaves this computer.
            Press <strong>Save draft</strong> at the top whenever you have done something you would rather
            not redo; it downloads a small file you keep. <strong>Open draft</strong> brings it back. A
            refresh is survivable. Closing the tab is not.
          </p>
        </div>

        <div className="stack-sm">
          <Label>The three screens</Label>
          <div className="rows">
            <div className="row">
              <div className="stack-xs">
                <strong>Your project</strong>
                <span className="field-help">
                  Every dollar going in, including time and space given in kind. The box asking what happens
                  without the money matters most — an assessor tests that first.
                </span>
              </div>
            </div>
            <div className="row">
              <div className="stack-xs">
                <strong>What will change</strong>
                <span className="field-help">
                  Tick what the project changes, then say how many. Huanga adds the knock-on effects itself —
                  tax paid, benefit no longer drawn. If nothing fits, search the full Treasury library in
                  ordinary words.
                </span>
              </div>
            </div>
            <div className="row">
              <div className="stack-xs">
                <strong>What it is worth</strong>
                <span className="field-help">
                  One figure, its honest range, and where the value lands. Show the working opens every line
                  with its Treasury row number.
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="stack-sm">
          <Label>Reading the number</Label>
          <p className="field-help">
            <strong>Quote the range, not just the headline.</strong> The same project can swing a long way on
            assumptions that are all defensible, and a range is far harder to attack than a single figure.
          </p>
          <p className="field-help">
            <strong>A high number is a warning, not a win.</strong> Treasury treats a return of one to two as
            most believable. Anything Huanga flags is an argument to have ready, not an error to make go
            away — a big number an assessor can pull apart is worth less than a smaller one they cannot.
          </p>
          <p className="field-help">
            <strong>Count only who you can name.</strong> Twelve rangatahi who were actually on Jobseeker,
            not the whole intake of eighteen. That is the number that gets checked.
          </p>
        </div>

        <div className="stack-sm">
          <Label>Where the numbers come from</Label>
          <p className="field-help">
            Every figure is copied unchanged from the Treasury's CBAx Spreadsheet Model — the same source
            government agencies use for budget bids. Each line in the report names the row it came from, so
            anyone can look it up.
          </p>
        </div>

        <hr className="divider" />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <p className="field-help" style={{ margin: 0 }}>
            There is a fuller guide at{" "}
            <a href="https://samselwyn85.github.io/huanga-app/guide.html" target="_blank" rel="noreferrer">
              the team guide
            </a>{" "}
            when you are online.
          </p>
          <button type="button" className="btn" onClick={onClose}>
            Back to it
          </button>
        </div>
      </div>
    </div>
  );
}
