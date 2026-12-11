import { PLAN, waShare } from "../lib/config";
import { PlanLadder } from "./PlanLadder";
import { isUniStudent, parentPayText, perDay, perSubject } from "../lib/paywall";
import { useT } from "./context";
import { BatchProof } from "./BatchProof";
import { TrustCard } from "./TrustCard";

/** One paywall card used at every "stop" moment: show the value, hide the payoff, offer the parent route. */
export function Paywall(props: { headline: string; value: string; cta: string; onUpgrade?: () => void; subject?: string; compact?: boolean }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const pd = perDay();
  return (
    <div className={`paywall ${props.compact ? "compact" : ""}`} role="region" aria-label={tr("اشتراك", "Subscribe")}>
      <b className="paywall-h">🔒 {props.headline}</b>
      <span className="paywall-v">{props.value}</span>
      {props.onUpgrade && <button className="btn primary" onClick={props.onUpgrade}>{props.cta}</button>}
      {props.onUpgrade && <TrustCard compact />}
      {!props.compact && (
        <>
          {props.onUpgrade && <PlanLadder compact title="" onPick={props.onUpgrade} />}
          <BatchProof />
          <span className="tiny muted">
            {isUniStudent()
              ? tr(`${PLAN.egp} ج للترم كله = حوالي ${perSubject()} ج للمادة طول الترم، أرخص من كورس مراجعة مادة واحدة · ضمان استرجاع 7 أيام`, `EGP ${PLAN.egp} for the term ≈ EGP ${perSubject()} per subject, less than one revision course · 7-day refund`)
              : tr(`${PLAN.egp} ج للترم كله = تمن حصة واحدة · يعني حوالي ${pd.egp} ج في اليوم لحد آخر الترم · ضمان استرجاع 7 أيام`, `EGP ${PLAN.egp} for the whole term = one tutoring session · about EGP ${pd.egp}/day · 7-day refund`)}
          </span>
          {isUniStudent()
            ? props.onUpgrade && <button type="button" className="link-btn" onClick={props.onUpgrade}>🎁 {tr("أو هات 3 من دفعتك والترم ببلاش", "Or bring 3 classmates and get the term free")}</button>
            : (
              <a className="link-btn" href={waShare(parentPayText(lang, props.subject ?? tr("المذاكرة", "my subjects"), location.origin))} target="_blank" rel="noreferrer">
                👨‍👩‍👦 {tr("ابعت لولي أمرك يدفع على واتساب", "Ask a parent to pay on WhatsApp")}
              </a>
            )}
        </>
      )}
    </div>
  );
}
