import { PLAN } from "../../lib/config";
import "./promise-band.css";

/** Turn off to hide the «وعد توقّع» band on the landing page. */
export const PROMISE_BAND = true;

/**
 * «🤝 وعد توقّع» on the landing page: what we promise (a road, not a grade) and the term price, big.
 * Honest by design: no mark is promised; the guarantee is the 7-day full refund.
 */
export function PromiseBand({ ar, onStart }: { ar: boolean; onStart: () => void }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const items = [
    { i: "🎯", a: "الأهم قبل المهم", sa: "من امتحانات مدرّسك أنت، مش كلام عام", e: "What matters first", se: "From your own teacher's past exams" },
    { i: "⏱️", a: "خطة على قد وقتك", sa: "فاضلك أسبوع ولا ليلة؟ هنرتبها", e: "A plan that fits your time", se: "A week left or one night: we'll order it" },
    { i: "🧠", a: "شرح لحد ما تفهم", sa: "بالرسم والخطوات، واسأل براحتك", e: "Explained until it clicks", se: "Steps and visuals, ask as much as you want" },
  ];
  return (
    <section className="pb" aria-label={tr("وعد توقّع", "Our promise")}>
      <div className="pb-card lp-reveal">
        <span className="pb-kicker">🤝 {tr("وعد توقّع", "Our promise")}</span>
        <h2 className="pb-h">
          {tr("مش هنوعدك بدرجة…", "We won't promise a grade…")}
          <em>{tr("هنوعدك إنك تدخل الامتحان عارف تبدأ منين.", "we promise you'll walk in knowing where to start.")}</em>
        </h2>
        <ul className="pb-list">
          {items.map((x, k) => (
            <li key={x.a} style={{ ["--k" as string]: k }}>
              <span className="pb-ic" aria-hidden>{x.i}</span>
              <span><b>{tr(x.a, x.e)}</b><small>{tr(x.sa, x.se)}</small></span>
              <i className="pb-check" aria-hidden>✓</i>
            </li>
          ))}
        </ul>
        <div className="pb-ticket">
          <div className="pb-price">
            {PLAN.was > PLAN.egp && <s dir="ltr">{PLAN.was}</s>}
            <b dir="ltr">{PLAN.egp}</b>
            <span>{tr("جنيه", "EGP")}<small>{tr("مرة واحدة", "once")}</small></span>
          </div>
          <p>{tr("الترم كله · كل المواد · من غير اشتراك شهري", "Whole term · every subject · no monthly fee")}</p>
          <button type="button" className="btn primary block pb-go" data-magnet onClick={onStart}>{tr("جرّب ببلاش الأول ←", "Try it free first →")}</button>
          <span className="pb-refund">🛡️ {tr("مش عاجبك؟ فلوسك ترجعلك كاملة خلال 7 أيام", "Not for you? Full refund within 7 days")}</span>
        </div>
      </div>
    </section>
  );
}
