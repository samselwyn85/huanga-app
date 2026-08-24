import { useId, type ReactNode } from "react";

import type { Flag } from "./engine/flags";
import { parseCount } from "./format";

/** The small shared vocabulary the three screens are built from. */

export function Label({ children }: { children: ReactNode }) {
  return <p className="u-label">{children}</p>;
}

export function Help({ children }: { children: ReactNode }) {
  return <p className="field-help">{children}</p>;
}

export function Sheet({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`sheet sheet-pad ${className}`}>{children}</section>;
}

export function ScreenHead({
  step,
  title,
  blurb,
}: {
  step: string;
  title: string;
  blurb: string;
}) {
  return (
    <header className="stack-xs" style={{ marginBottom: "1.75rem" }}>
      <Label>{step}</Label>
      <h1 style={{ fontSize: "clamp(1.7rem, 4vw, 2.4rem)" }}>{title}</h1>
      <p className="u-lead" style={{ fontSize: "1rem", marginTop: ".25rem" }}>
        {blurb}
      </p>
    </header>
  );
}

// ------------------------------------------------------------------ inputs

export function TextField({
  label,
  help,
  value,
  onChange,
  placeholder,
  multiline,
}: {
  label: string;
  help?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          id={id}
          className="textarea"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          className="input"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {help ? <Help>{help}</Help> : null}
    </div>
  );
}

/**
 * A number field that cannot be talked into a negative.
 *
 * The old tool set min="0" and trusted it. HTML `min` does not stop anyone
 * typing -5, so -5 went straight into the model and produced a negative
 * return while confidence still read "80 · High". Clamping happens here, on
 * the way in, not in a validator that runs later.
 */
export function NumberField({
  label,
  help,
  value,
  onChange,
  min = 0,
  max,
  step,
  suffix,
}: {
  label: string;
  help?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div style={{ display: "flex", alignItems: "center", gap: ".6rem" }}>
        <input
          id={id}
          className="input input-num"
          type="text"
          inputMode="decimal"
          value={Number.isFinite(value) ? String(value) : ""}
          onChange={(e) => {
            const parsed = parseCount(e.target.value, { min, max });
            if (parsed === null) return onChange(min);
            // Points fields move in halves; counts of people move in whole
            // numbers. Snapping here stops "2.7 rangatahi" reaching a funder.
            onChange(step ? Math.round(parsed / step) * step : parsed);
          }}
        />
        {suffix ? (
          <span className="field-help" style={{ whiteSpace: "nowrap" }}>
            {suffix}
          </span>
        ) : null}
      </div>
      {help ? <Help>{help}</Help> : null}
    </div>
  );
}

export function SelectField({
  label,
  help,
  value,
  onChange,
  options,
}: {
  label: string;
  help?: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string; hint?: string }>;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
            {o.hint ? ` — ${o.hint}` : ""}
          </option>
        ))}
      </select>
      {help ? <Help>{help}</Help> : null}
    </div>
  );
}

// ------------------------------------------------------------------- flags

export function FlagCard({ flag, onGo }: { flag: Flag; onGo?: () => void }) {
  const cls = flag.severity === "stop" ? "flag flag-stop" : flag.severity === "note" ? "flag flag-note" : "flag";
  return (
    <div className={cls}>
      <span className="flag-t">{flag.title}</span>
      <p className="flag-b">{flag.body}</p>
      {flag.cite ? <span className="flag-c">{flag.cite}</span> : null}
      {onGo && flag.anchor ? (
        <button type="button" className="btn-quiet" style={{ justifySelf: "start", color: "inherit" }} onClick={onGo}>
          Take me there
        </button>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------- bars

/** A single figure placed inside its plausible range. */
export function RangeMeter({
  low,
  high,
  point,
  floor = 0,
  ceiling,
}: {
  low: number;
  high: number;
  point: number;
  floor?: number;
  ceiling?: number;
}) {
  const top = ceiling ?? Math.max(high, point) * 1.15;
  const span = top - floor || 1;
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - floor) / span) * 100))}%`;
  return (
    <div
      className="meter"
      role="img"
      aria-label={`Best estimate ${point.toFixed(2)}, plausible range ${low.toFixed(2)} to ${high.toFixed(2)}`}
    >
      <span className="meter-span" style={{ left: pos(low), right: `calc(100% - ${pos(high)})` }} />
      <span className="meter-pt" style={{ left: pos(point) }} />
    </div>
  );
}

export function SplitBar({ a, b }: { a: number; b: number }) {
  const total = a + b;
  if (total <= 0) return null;
  return (
    <div className="split-bar" role="presentation">
      <i style={{ width: `${(a / total) * 100}%`, background: "var(--accent)" }} />
      <i style={{ width: `${(b / total) * 100}%`, background: "var(--line-strong)" }} />
    </div>
  );
}
