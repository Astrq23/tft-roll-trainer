import { Component, type ReactNode } from "react";

const KEYS = ["rt.activeSession.v1", "rt.lastScenario.v1"];

interface State {
  error: Error | null;
}

/** Shows the error instead of a blank page, with a way to clear saved local state. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error("Roll Trainer crashed:", error, info.componentStack);
  }

  private reset(all: boolean) {
    try {
      if (all) Object.keys(localStorage).filter((k) => k.startsWith("rt.")).forEach((k) => localStorage.removeItem(k));
      else KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
      /* ignore */
    }
    location.href = location.pathname;
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash">
        <h1>Something went wrong</h1>
        <p>The app failed to render. This is usually caused by old data saved in your browser that no longer matches the new version.</p>
        <pre>{String(error.stack ?? error.message).split("\n").slice(0, 8).join("\n")}</pre>
        <div className="row-gap">
          <button className="btn" onClick={() => location.reload()}>
            Reload
          </button>
          <button className="btn primary" onClick={() => this.reset(false)}>
            Clear saved session and reload
          </button>
          <button className="btn danger" onClick={() => this.reset(true)}>
            Clear all app data (history, presets, imported packs)
          </button>
        </div>
      </div>
    );
  }
}
