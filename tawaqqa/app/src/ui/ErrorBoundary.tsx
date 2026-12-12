import { hideBoot } from "../lib/boot";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { isChunkError, reloadOnce } from "../lib/lazy";
import { trackProblem } from "../lib/track";

/**
 * One broken part must never blank the whole app. A crash inside shows a calm card with
 * «كمّل» (try that part again) — and an outdated-version crash just reloads to the new version.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkError(error) && reloadOnce()) return;
    hideBoot();
    const where = (info.componentStack || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 3).join(" < ");
    trackProblem("render_error", location.pathname, `${error.message} | ${where}`);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    // Moving to another screen clears the error.
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="screen" style={{ display: "grid", placeItems: "center", minHeight: "60vh" }}>
        <div className="card stack" style={{ maxWidth: 420, textAlign: "center", gap: 12 }} role="alert">
          <span style={{ fontSize: 40 }} aria-hidden>🛠️</span>
          <b style={{ fontSize: 18 }}>حصلت لخبطة صغيرة في الجزء ده</b>
          <p className="muted" style={{ margin: 0, lineHeight: 1.8 }}>بياناتك وتحليلاتك محفوظة، ومفيش حاجة ضاعت. دوس «كمّل» ونرجّعك على طول.</p>
          <button className="btn primary block" onClick={() => this.setState({ error: null })}>كمّل</button>
          <button className="btn ghost block" onClick={() => location.reload()}>حدّث الصفحة</button>
        </div>
      </main>
    );
  }
}
