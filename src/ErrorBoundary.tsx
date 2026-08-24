import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * A crash must not cost someone their afternoon.
 *
 * The draft lives in sessionStorage, so it survives whatever went wrong here.
 * The one thing this screen has to do is tell the person their work is still
 * there and give them a way to get it onto disk before anything else.
 */
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // No telemetry: nothing about a proposal leaves this device, including
    // when it breaks. The console is for whoever is helping in the room.
    console.error("Huanga hit an error:", error, info.componentStack);
  }

  private rescue = () => {
    try {
      const draft = sessionStorage.getItem("huanga:draft");
      if (!draft) return;
      const blob = new Blob([draft], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "huanga-rescued-draft.huanga.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      /* if even this fails there is nothing further to try */
    }
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="shell">
        <main className="wrap" style={{ paddingBlock: "4rem", maxWidth: "38rem" }}>
          <div className="sheet sheet-pad stack">
            <div className="stack-xs">
              <p className="u-label">Something broke</p>
              <h1 style={{ fontSize: "1.8rem" }}>Your draft is still safe</h1>
            </div>
            <p>
              Huanga hit a problem it could not recover from. Nothing has been lost — what you typed is still held in
              this browser tab. Save it to a file first, then reload.
            </p>
            <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={this.rescue}>
                Save my draft to a file
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => window.location.reload()}>
                Reload Huanga
              </button>
            </div>
            <details>
              <summary className="field-help" style={{ cursor: "pointer" }}>
                What went wrong, for whoever is helping you
              </summary>
              <pre
                className="scrollx"
                style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--muted)", marginTop: ".6rem" }}
              >
                {this.state.error.message}
              </pre>
            </details>
          </div>
        </main>
      </div>
    );
  }
}
