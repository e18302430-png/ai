import { PLAN, SHORT_PLANS } from "../lib/config";
import { useT } from "./context";
import "./fight-private.css";

/**
 * «🥊 بنحارب الدروس الخصوصية بالذكاء الاصطناعي» — the brand's fight, said plainly in Egyptian Arabic:
 * the private lesson vs Tawaqqa, round by round, ending on the price. "full" on the landing page,
 * "mini" inside the sign-up sheet.
 */
export function FightPrivate({ variant = "full", onStart }: { variant?: "full" | "mini"; onStart?: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  if (variant === "mini")
    return (
      <div className="fp-mini" role="note">
        <b>🥊 {tr("بنحارب الدروس الخصوصية بالذكاء الاصطناعي", "We're fighting expensive private lessons — with AI")}</b>
        <span>{tr(`مدرّس خاص معاك 24 ساعة، من ملزمتك وامتحانات دكتورك — بـ${PLAN.egp} جنيه للترم كله (أقل من تمن حصة واحدة)، أو ${SHORT_PLANS[0].egp} جنيه بس لو امتحانك قرّب.`, `A private tutor 24/7 from your own notes and exams — EGP ${PLAN.egp} for the whole term, or EGP ${SHORT_PLANS[0].egp} if your exam is days away.`)}</span>
      </div>
    );
  const rounds: [string, string, string][] = [
    ["⏰", tr("الحصة ساعة في الأسبوع… وبعدها إنت لوحدك.", "One hour a week… then you're on your own."), tr("معاك 24 ساعة — حتى 3 الفجر ليلة الامتحان.", "With you 24/7 — even at 3 a.m. the night before.")],
    ["🗣️", tr("بيشرح لـ30 طالب بنفس الطريقة.", "Explains to 30 students the same way."), tr("بيشرحلك إنت — من ملزمتك وبكلام دكتورك، لحد ما تفهم.", "Explains to YOU — from your notes, in your doctor's words, until it clicks.")],
    ["🎲", tr("«المهم ده يا جماعة» — على حسب إحساسه.", "“This is important” — based on a hunch."), tr("بيحسب الأكتر احتمالًا من امتحانات السنين اللي فاتت — وبيقيس دقته قدامك.", "Works out what's coming from past papers — and measures its accuracy in front of you.")],
    ["🚗", tr("مواصلات ومواعيد وسنتر زحمة.", "Commutes, schedules, crowded centres."), tr("من موبايلك وتيليجرام، في أي حتة.", "From your phone and Telegram, anywhere.")],
  ];
  return (
    <section className="fp" id="fight" aria-labelledby="fp-title">
      <div className="lp-wrap">
        <span className="fp-kicker">🥊 {tr("بنحارب الدروس الخصوصية بالذكاء الاصطناعي", "We're fighting private lessons — with AI")}</span>
        <h2 id="fp-title" className="fp-h">{tr("الدرس الخصوصي بقى أغلى من إنك تستحمله.", "Private lessons cost more than you can carry.")} <span>{tr("خلّي فلوسك في جيبك.", "Keep your money.")}</span></h2>
        <p className="fp-lede">{tr("4 مواد × 4 حصص في الشهر = ممكن تدفع أكتر من 3000 جنيه في الشهر الواحد. وفي الآخر بتذاكر لوحدك بالليل برضه.", "4 subjects × 4 lessons a month can cost over EGP 3,000 a month — and you still study alone at night.")}</p>

        <div className="fp-ring" role="table" aria-label={tr("الدرس الخصوصي ضد توقّع", "Private lesson vs Tawaqqa")}>
          <div className="fp-corner fp-red" role="row"><span role="columnheader">👨‍🏫 {tr("الدرس الخصوصي", "Private lesson")}</span></div>
          <div className="fp-vs" aria-hidden>VS</div>
          <div className="fp-corner fp-blue" role="row"><span role="columnheader">⚡ {tr("توقّع", "Tawaqqa")}</span></div>
          {rounds.map(([icon, them, us], i) => (
            <div key={i} className="fp-round" role="row" style={{ ["--i" as string]: i }}>
              <span className="fp-them" role="cell"><i aria-hidden>❌</i>{them}</span>
              <span className="fp-ico" aria-hidden>{icon}</span>
              <span className="fp-us" role="cell"><i aria-hidden>✅</i>{us}</span>
            </div>
          ))}
          <div className="fp-round fp-price" role="row">
            <span className="fp-them" role="cell"><b dir="ltr">3000+</b><small>{tr("جنيه في الشهر", "EGP / month")}</small></span>
            <span className="fp-ico" aria-hidden>💸</span>
            <span className="fp-us" role="cell"><b dir="ltr">{PLAN.egp}</b><small>{tr("جنيه للترم كله", "EGP / whole term")}</small></span>
          </div>
        </div>

        <p className="fp-punch">{tr("مش بنقولك سيب مدرسك… بنقولك: ", "We're not saying drop your teacher… we're saying: ")}<b>{tr("ماتدفعش تمن حاجة ممكن تاخدها أحسن وأرخص.", "don't pay for what you can get better and cheaper.")}</b></p>
        {onStart && <button className="btn fp-cta" data-magnet onClick={onStart}>🥊 {tr("جرّب أول تحليل ببلاش", "Try your first analysis free")}</button>}
        <small className="fp-note">{tr("* سعر الحصة بيختلف حسب المادة والمدرس والمحافظة — الرقم مثال تقريبي.", "* Lesson prices vary by subject, teacher and city — an illustrative figure.")}</small>
      </div>
    </section>
  );
}
