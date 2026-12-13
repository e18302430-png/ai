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
export function QueuedCard({ jobs, now, onAsk, onSchedule, onUpload, onOpen, onSeen }: {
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
  const names = (list: QueuedJob[]) => [...new Set(list.map((j) => j.subject || (ar ? "مادتك" : "your subject")))].map((s) => `«${s}»`).join(ar ? " و" : ", ");
  const running = waiting.some((j) => j.status === "running");
  const soonest = Math.min(...waiting.map((j) => Date.parse(j.next_at) || now));
  const mins = Math.max(1, Math.round((soonest - now) / 60_000));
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
          <div>
            <b>{ar ? `${names(waiting)} في الطريق ليك` : `${names(waiting)} is on its way`}</b>
            <small>{running ? (ar ? "بنحلّله دلوقتي…" : "Analysing now…") : ar ? `المحاولة الجاية خلال ${mins > 90 ? `${Math.round(mins / 60)} ساعة` : `${mins} دقيقة`} تقريبًا` : `Next try in about ${mins} min`}</small>
          </div>
        </div>
        <ul className="hmq-facts">
          <li>✅ {ar ? "ملفاتك وصلتنا ومحفوظة، ورصيدك ماتخصمش." : "Your files arrived and are saved; nothing was charged."}</li>
          <li>📬 {ar ? "التحليل بياخد وقت أطول من المعتاد. هنكمّله لوحدنا ويوصلك هنا وعلى الإيميل (وتيليجرام لو مربوط)، فمش لازم تفضل فاتح الصفحة." : "It's taking longer than usual. We'll finish it ourselves and send it here, by email and Telegram."}</li>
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
