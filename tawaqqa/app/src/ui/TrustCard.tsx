import { useEffect, useState } from "react";
import { PAY_INSTAPAY, PAY_VODAFONE_CASH } from "../lib/config";
import { paySettings } from "../lib/cloudData";
import { useT } from "./context";

/**
 * «🛡️ ليه تثق في توقّع؟» — next to every «اشترك» button. Only promises the platform really keeps
 * (no invented numbers): try free first, 7-day refund, one official number (anti-scam), a human checks every
 * transfer, and support with a 48-hour promise + the right to a formal appeal.
 */
export function TrustCard({ compact = false, official }: { compact?: boolean; official?: string }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [num, setNum] = useState(official ?? "");
  useEffect(() => {
    if (official !== undefined) { setNum(official); return; }
    void paySettings({ vodafone_cash: PAY_VODAFONE_CASH, instapay: PAY_INSTAPAY }).then((s) => setNum(s.vodafone_cash)).catch(() => {});
  }, [official]);
  const rows: [string, string, string][] = [
    ["🎁", tr("جرّب الأول ببلاش", "Try it free first"), tr("أول تحليل مجاني — شوف النتيجة على ملزمتك قبل ما تدفع جنيه.", "Your first analysis is free — see it on your own material before paying.")],
    ["↩️", tr("ضمان استرجاع 7 أيام", "7-day refund"), tr("لو مالقيتش فايدة، قولّنا من «الدعم» وفلوسك ترجعلك.", "Not useful? Tell support and get your money back.")],
    ["🔒", tr("رقم رسمي واحد بس", "One official number"), num
      ? tr(`بتحوّل على ${num} من صفحة «اشترك» بس. عمرنا ما هنطلب منك فلوس على الخاص — لو حد عمل كده يبقى مش إحنا.`, `Pay only to ${num} from this page. We never ask for money in private messages.`)
      : tr("بتحوّل من صفحة «اشترك» دي بس. عمرنا ما هنطلب منك فلوس على الخاص — لو حد عمل كده يبقى مش إحنا.", "Pay only from this page. We never ask for money in private messages.")],
    ["👀", tr("إنسان بيراجع كل تحويل", "A person checks every transfer"), tr("سكرين شوت تحويلك بيوصل للإدارة بنفسها، وبيتأكد ويتفعّل — وكل حاجة بتتفتحلك لحد ما يتراجع.", "Your screenshot reaches the admins directly; everything stays unlocked meanwhile.")],
    ["⏳", tr("دعم بوعد مكتوب: 48 ساعة", "Support with a 48-hour promise"), tr("أي مشكلة بتتابعها خطوة بخطوة، ولو ماتحلتش في 48 ساعة من حقك تقدّم تظلم رسمي للإدارة.", "Track every request step by step; unsolved in 48 h → file a formal appeal.")],
  ];
  const body = (
    <>
      <ul className="trust-rows">
        {rows.map(([i, t, d]) => (
          <li key={t}><span aria-hidden>{i}</span><div><b>{t}</b><small>{d}</small></div></li>
        ))}
      </ul>
      <a className="trust-ask" href="/?go=support">💬 {tr("عندك سؤال قبل ما تدفع؟ اسألنا — بنرد بنفسنا", "Question before paying? Ask us — a person answers")}</a>
    </>
  );
  if (compact)
    return (
      <details className="trust-card compact">
        <summary>🛡️ <b>{tr("ليه تثق في توقّع؟", "Why trust Tawaqqa?")}</b> <span>{tr("ضمان استرجاع 7 أيام · جرّب ببلاش", "7-day refund · try free")}</span></summary>
        {body}
      </details>
    );
  return (
    <section className="trust-card" aria-label={tr("ليه تثق في توقّع؟", "Why trust Tawaqqa?")}>
      <h3>🛡️ {tr("ليه تثق في توقّع؟", "Why trust Tawaqqa?")}</h3>
      {body}
    </section>
  );
}
