import { useState } from "react";
import type { StudentStory } from "../lib/api";

const when = (iso: string) => new Date(iso).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export function took(ms: number | null): string {
  if (ms === null) return "—";
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m} دقيقة`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} ساعة` : `${Math.round(h / 24)} يوم`;
}
const STATE: Record<string, string> = { solved: "اتحلت", open: "لسه", expired: "انتهت المدة", waiting_you: "مستنية ردك", waiting_student: "مستني رده" };

/**
 * «🩺 مشاكله واتحلت إزاي» — first thing in the student's file: where he is heading, then every
 * problem he hit with when it started, when (and how) it got solved, and how long it lasted.
 */
export function StudentStoryCard({ story, onSupport }: { story: StudentStory; onSupport?: () => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? story.items : story.items.slice(0, 5);
  return (
    <section className="ss-card" aria-label="مشاكله واتحلت إزاي">
      <div className={`ss-dir ${story.direction.tone}`}>
        <b>{story.direction.text}</b>
        {story.last && <small>آخر حاجة: {story.last.label} · {when(story.last.at)}</small>}
      </div>
      <div className="ss-totals">
        <span><b>{story.totals.open}</b> مفتوحة</span>
        <span><b>{story.totals.solved}</b> اتحلت</span>
        <span><b>{story.totals.avg_ms !== null ? took(story.totals.avg_ms) : "—"}</b> متوسط وقت الحل</span>
      </div>
      {story.items.length === 0 ? <p className="muted small" style={{ margin: 0 }}>✨ ماقابلش أي مشكلة لحد دلوقتي.</p> : (
        <ol className="ss-list">
          {shown.map((i, k) => (
            <li key={k} data-state={i.state} data-tone={i.tone}>
              <div className="ss-top">
                <b>{i.kind === "ticket" ? "🎧 " : "⚠️ "}{i.title}</b>
                <em>{STATE[i.state]}</em>
              </div>
              <div className="ss-time">
                <span>🕐 بدأت {when(i.started)}{i.count > 1 ? ` · اتكررت ${i.count} مرات` : ""}</span>
                <span>{i.ended ? `🏁 خلصت ${when(i.ended)} · قعدت ${took(i.took_ms)}` : `⏳ بقالها ${took(i.took_ms)}`}</span>
              </div>
              <small className="ss-how">{i.how}</small>
              {i.bot && <small className="ss-bot">🤖 موظف توقّع: {i.bot}</small>}
              {!i.ended && i.fix && <small className="muted">👈 {i.fix}</small>}
              {i.sample && <code dir="ltr">{i.sample}</code>}
              {i.kind === "ticket" && i.state === "waiting_you" && onSupport && <button className="link-btn small" onClick={onSupport}>رد عليه من «🎧 الدعم» ←</button>}
            </li>
          ))}
        </ol>
      )}
      {story.items.length > 5 && <button className="link-btn small" onClick={() => setAll((x) => !x)}>{all ? "اعرض أقل" : `اعرض الكل (${story.items.length})`}</button>}
    </section>
  );
}
