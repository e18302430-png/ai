import { FROM_EGP, PLAN, SHORT_PLANS, choosePlan, discountLabel, type PlanCode } from "../lib/config";
import { perDay } from "../lib/paywall";
import { useT } from "./context";
import "./plan-ladder.css";

/**
 * The three prices side by side — 3 days · a week (one subject's exam) · the whole term (with the launch discount) —
 * wherever the term price used to stand alone. Tapping one opens Checkout with that plan picked.
 */
export function PlanLadder({ onPick, title, compact }: { onPick: () => void; title?: string; compact?: boolean }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const pick = (code: PlanCode) => { choosePlan(code); onPick(); };
  const tiles = [
    { code: SHORT_PLANS[0].code, egp: SHORT_PLANS[0].egp, was: SHORT_PLANS[0].was, name: tr("ليلة الامتحان", "Exam night"), note: tr("3 أيام", "3 days") },
    { code: SHORT_PLANS[1].code, egp: SHORT_PLANS[1].egp, was: SHORT_PLANS[1].was, name: tr("امتحان المادة", "Subject exam"), note: tr("أسبوع", "1 week"), hot: true },
    { code: PLAN.code, egp: PLAN.egp, was: PLAN.was, name: tr("الترم كله", "Whole term"), note: tr(`≈ ${perDay().egp} ج/يوم`, `≈ ${perDay().egp}/day`), best: true },
  ];
  return (
    <section className={`pl ${compact ? "compact" : ""}`} aria-label={tr("الباقات", "Plans")}>
      {title !== "" && <b className="pl-title">{title ?? tr(`💎 افتح كل حاجة — من ${FROM_EGP} جنيه بس`, `💎 Unlock everything — from EGP ${FROM_EGP}`)}</b>}
      {discountLabel(lang) && <i className="pl-launch">🎉 {discountLabel(lang)} {tr("على كل الباقات", "on every plan")}</i>}
      <div className="pl-row">
        {tiles.map((t) => (
          <button key={t.code} type="button" className="pl-tile" data-hot={!!t.hot} data-best={!!t.best} onClick={() => pick(t.code)}>
            {t.hot && <i className="pl-tag">{tr("الأكتر طلبًا", "Popular")}</i>}
            {t.best && <i className="pl-tag best">{tr("الأوفر", "Best value")}</i>}
            <span className="pl-price">{t.was > t.egp && <s dir="ltr">{t.was}</s>}<b dir="ltr">{t.egp}</b><small>{tr("ج", "EGP")}</small></span>
            <span className="pl-name">{t.name}</span>
            <small className="pl-note">{t.note}</small>
          </button>
        ))}
      </div>
      {!compact && <small className="pl-foot">{tr("كل الباقات فيها كل حاجة مفتوحة · ولو كمّلت الترم، اللي دفعته في الباقة القصيرة بيتخصم", "Every plan unlocks everything · a short pass is deducted if you move to the term")}</small>}
    </section>
  );
}
