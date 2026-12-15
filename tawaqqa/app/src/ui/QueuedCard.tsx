import { useT } from "./context";

/** One analysis waiting in «طابور التحليل» (read from analysis_queue, own rows only). */
export type QueuedJob = { id: string; subject: string; status: "pending" | "running" | "failed" | "ready"; next_at: string };

/** Queue notices the student already saw (opened «✅ جهز» or dismissed a failure): never shown again. */
const SEEN_KEY = "tq_queue_seen";
export function seenQueue(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]") as string[]); } catch { return new Set(); }
}
export function markQueueSeen(id: string) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seenQueue(), id].slice(-40))); } catch { /* private mode: it clears after a day anyway */ }
}

/**
 * «⏳ موادك في الطريق»: the student uploaded, the AI couldn't take it yet, and the server retries by itself.
 * Before this card Home showed «نبدأ بموادك / ارفع أول ملف» as if nothing had happened, and students got stuck.
 * It says what is happening, that nothing was charged, and gives things to do meanwhile.
 */
export function QueuedCard({ jobs, onAsk, onSchedule, onUpload, onOpen, onSeen }: {
  jobs: QueuedJob[];
  onOpen?: (id: string) => void;
  onSeen?: (id: string) => void;
  now: number;
  onAsk?: () => void;
  onSchedule: () => void;
  onUpload: (subject?: string) => void;
}) {
  const { lang } = useT();
  const ar = lang === "ar";
  const waiting = jobs.filter((j) => j.status === "pending" || j.status === "running");
  const ready = jobs.filter((j) => j.status === "ready");
  const failed = jobs.filter((j) => j.status === "failed");
  // Clean the shown name: drop the file extension and a trailing "pdf", collapse spaces, cap the length —
  // raw upload names like «الزيادة السكانية المسلم pdf» looked broken in a big heading.
  const clean = (s: string) => (s || (ar ? "مادتك" : "your subject"))
    .replace(/\.(pdf|docx?|pptx?|jpe?g|png|txt)$/i, "").replace(/\s*pdf\s*$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 32) || (ar ? "مادتك" : "your subject");
  const uniq = (list: QueuedJob[]) => [...new Set(list.map((j) => clean(j.subject)))];
  // At most two names in the heading, then «و٣ كمان» — never a six-line heading of every file.
  const names = (list: QueuedJob[]) => {
    const u = uniq(list);
    const head = u.slice(0, 2).map((s) => `«${s}»`).join(ar ? " و" : ", ");
    return u.length > 2 ? (ar ? `${head} و${u.length - 2} كمان` : `${head} +${u.length - 2}`) : head;
  };
  const running = waiting.some((j) => j.status === "running");
  const waitCount = uniq(waiting).length;
  if (!waiting.length && !failed.length && ready.length) {
    return (
      <section className="hm-queued hmq-ready" aria-live="polite">
        {ready.map((j) => (
          <div key={j.id} className="hmq-top">
            <span aria-hidden>✅</span>
            <div style={{ flex: 1 }}>
              <b>{ar ? `تحليل «${j.subject || "مادتك"}» جهز 🎉` : `"${j.subject || "Your subject"}" is ready 🎉`}</b>
              <small>{ar ? "اتحلّت المشكلة وخلّصناه لوحدنا — افتحه دلوقتي." : "It's done: we finished it ourselves."}</small>
            </div>
            {onOpen && <button type="button" className="btn primary" onClick={() => onOpen(j.id)}>{ar ? "افتحه" : "Open"}</button>}
            {onSeen && <button type="button" className="hmq-x" aria-label={ar ? "إخفاء" : "Dismiss"} onClick={() => onSeen(j.id)}>✕</button>}
          </div>
        ))}
      </section>
    );
  }
  return (
    <section className="hm-queued" aria-live="polite">
      {ready.map((j) => (
        <p key={j.id} className="hmq-ok">✅ {ar ? `«${j.subject || "مادتك"}» جهز` : `"${j.subject}" is ready`} {onOpen && <button type="button" className="hmq-link" onClick={() => onOpen(j.id)}>{ar ? "افتحه" : "Open"}</button>}</p>
      ))}
      {waiting.length > 0 && <>
        <div className="hmq-top">
          <span className="hmq-spin" aria-hidden>⏳</span>
          <div style={{ flex: 1 }}>
            <b>{ar
              ? (waitCount > 1 ? `${waitCount} مواد في الطريق ليك` : `${names(waiting)} في الطريق ليك`)
              : (waitCount > 1 ? `${waitCount} subjects on the way` : `${names(waiting)} is on its way`)}</b>
            <small>{running
              ? (ar ? "بنحلّله دلوقتي…" : "Analysing now…")
              : (ar ? "أول ما يجهز يوصلك هنا وعلى الإيميل وتيليجرام — مش لازم تفضل فاتح الصفحة." : "When it's ready we'll send it here, by email and Telegram — no need to keep this open.")}</small>
            {waitCount > 1 && <small className="hmq-names">{names(waiting)}</small>}
          </div>
          {onSeen && <button type="button" className="hmq-x" aria-label={ar ? "إخفاء" : "Dismiss"} onClick={() => waiting.forEach((j) => onSeen(j.id))}>✕</button>}
        </div>
        <ul className="hmq-facts">
          <li>✅ {ar ? "ملفاتك محفوظة ورصيدك ماتخصمش." : "Your files are saved; nothing was charged."}</li>
        </ul>
      </>}
      {failed.length > 0 && (
        <p className="hmq-fail">
          {ar ? `⚠️ ماقدرناش نخلّص ${names(failed)} المرة دي. رصيدك محفوظ: ارفعه تاني كمان شوية.` : `⚠️ We couldn't finish ${names(failed)} this time. Nothing was charged: upload it again a bit later.`}
          {onSeen && <button type="button" className="hmq-link" onClick={() => failed.forEach((j) => onSeen(j.id))}>{ar ? "تمام، اخفيها" : "OK, hide"}</button>}
        </p>
      )}
      <span className="hmq-meanwhile">{ar ? "لحد ما يجهز:" : "Meanwhile:"}</span>
      <div className="hmq-acts">
        <button type="button" className="btn primary" onClick={onSchedule}>📅 {ar ? "حط ميعاد امتحانك" : "Set your exam date"}</button>
        {onAsk && <button type="button" className="btn" onClick={onAsk}>✍️ {ar ? "اسأل في أي حاجة" : "Ask anything"}</button>}
        <button type="button" className="btn" onClick={() => onUpload(failed[0]?.subject)}>{failed.length ? "🔁" : "➕"} {ar ? (failed.length ? "ارفعه تاني" : "ارفع مادة تانية") : failed.length ? "Upload again" : "Add another subject"}</button>
      </div>
    </section>
  );
}
