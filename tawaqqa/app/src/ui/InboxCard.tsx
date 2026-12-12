import { useEffect, useState } from "react";
import { useT } from "./context";
import { inbox, inboxSeen, type InboxAnswer, type InboxNotice } from "../lib/api";

/**
 * «📬 صندوق توقّع» on Home: the bot's fixes for problems the student hit and answers to questions that were
 * delayed while every AI was busy. Reaches every student, Telegram or not.
 */
export function InboxCard({ onTelegram }: { onTelegram?: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [data, setData] = useState<{ notices: InboxNotice[]; answers: InboxAnswer[]; telegram: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // Any odd reply (an old server, an error body) must never take Home down: missing lists = empty.
    const load = () => inbox().then((d) => { if (live) setData({ notices: Array.isArray(d?.notices) ? d.notices : [], answers: Array.isArray(d?.answers) ? d.answers : [], telegram: !!d?.telegram }); }).catch(() => {});
    void load();
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => { live = false; clearInterval(id); };
  }, []);
  if (!data) return null;
  const answers = data.answers;
  if (!data.notices.length && !answers.length) return null;
  const dismiss = (ids: string[]) => {
    setData((d) => d && { ...d, notices: d.notices.filter((n) => !ids.includes(n.id)), answers: d.answers.filter((a) => !ids.includes(a.id) || a.status === "pending") });
    void inboxSeen(ids).catch(() => {});
  };
  return (
    <section className="card inbox-card" aria-live="polite">
      <b>📬 {ar ? "صندوق توقّع" : "Tawaqqa inbox"}</b>
      {answers.map((a) => (
        <div key={a.id} className="inbox-item" data-kind="answer">
          {a.status === "pending" ? (
            <p>⏳ {ar ? "بنجاوب سؤالك اللي اتأخر:" : "Answering your delayed question:"} <q dir="auto">{a.question.slice(0, 120)}</q><br /><small className="muted">{ar ? "هيظهر هنا أول ما يخلص — مش محتاج تعمل حاجة." : "It will appear here when ready."}</small></p>
          ) : (
            <>
              <p>✅ {ar ? "جاوبنا سؤالك:" : "Your question is answered:"} <q dir="auto">{a.question.slice(0, 120)}</q></p>
              {open === a.id ? <div className="bubble-text" dir="auto">{a.answer}</div> : null}
              <div className="row" style={{ gap: 8 }}>
                <button className="btn sm" onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? (ar ? "اقفل" : "Hide") : (ar ? "اقرا الإجابة" : "Read answer")}</button>
                <button className="link-btn small" onClick={() => dismiss([a.id])}>{ar ? "تمام ✓" : "Done ✓"}</button>
              </div>
            </>
          )}
        </div>
      ))}
      {data.notices.map((n) => (
        <div key={n.id} className="inbox-item" data-kind="notice">
          <p><b>{n.title}</b></p>
          <div className="bubble-text small" dir="auto">{n.text}</div>
          <button className="link-btn small" onClick={() => dismiss([n.id])}>{ar ? "تمام، فهمت ✓" : "Got it ✓"}</button>
        </div>
      ))}
      {!data.telegram && onTelegram && (
        <button className="link-btn small" onClick={onTelegram}>✈️ {ar ? "اربط تيليجرام عشان الحلول دي توصلك على موبايلك فورًا" : "Link Telegram to get these on your phone instantly"}</button>
      )}
    </section>
  );
}
