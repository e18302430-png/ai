import { useMemo } from "react";
import { predictGrade, predictionBasis, type NextStudy } from "../lib/gradePredict";
import { FREE_TOPICS, visibleTopicIds } from "../lib/paywall";
import type { SavedAnalysis } from "../lib/types";
import type { Tab } from "../screens/Result";
import { useT } from "./context";
import { Paywall } from "./Paywall";
import "./grade-predict.css";

/** Opens the tutor already teaching this lesson (same hand-off as «مسار الامتحان»). */
function teach(topic: string) {
  try {
    sessionStorage.setItem("tawaqqa.tutorStart", "explain");
    sessionStorage.setItem("tawaqqa.tutorTopic", topic);
  } catch { /* opens anyway */ }
}

const hm = (min: number, ar: boolean) => {
  const h = Math.floor(min / 60), m = min % 60;
  if (ar) return h ? `${h} ساعة${m ? ` و${m} دقيقة` : ""}` : `${m} دقيقة`;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
};

/**
 * «🎯 توقّع درجتك» — the likely mark as a range, what it rests on, and the next three things to study.
 * Pure (lib/gradePredict.ts): no AI call, no quota. Free students see the range and the first step;
 * the full study list is for subscribers.
 */
export function GradePredict({ item, paid, onUpgrade, onOpen }: { item: SavedAnalysis; paid: boolean; onUpgrade?: () => void; onOpen?: (tab: Tab) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const g = useMemo(() => predictGrade(item), [item]);
  const visible = useMemo(() => (paid ? null : visibleTopicIds(item.result)), [paid, item.result]);
  if (!g) return null;

  const shown = g.next.slice(0, 3);
  const isLocked = (s: NextStudy, i: number) => !paid && (i > 0 || (visible !== null && !visible.has(s.topic.id)));
  const lockedCount = shown.filter(isLocked).length;
  const conf = { low: tr("تقريبي", "rough"), medium: tr("متوسطة", "medium"), high: tr("عالية", "high") }[g.confidence];

  const label = (s: NextStudy) =>
    s.kind === "learn" ? tr(`اشرحلي «${s.topic.name}» من الأول`, `Learn "${s.topic.name}" from scratch`)
    : s.kind === "practice" ? tr(`اتدرب على أسئلة «${s.topic.name}»`, `Practise "${s.topic.name}"`)
    : tr(`اختبر نفسك في «${s.topic.name}» (5 أسئلة)`, `Quick test on "${s.topic.name}" (5 questions)`);
  const why = (s: NextStudy) => {
    const e = s.evidence;
    if (e.answered) return tr(`جاوبت ${e.correct} صح من ${e.answered}`, `${e.correct}/${e.answered} right so far`);
    return s.kind === "test" ? tr("لسه ما اتختبرتش فيه، فالتوقع فيه تخمين", "Not tested yet, so this part is a guess") : tr("لسه ماذاكرتهوش", "Not studied yet");
  };
  const go = (s: NextStudy) => {
    if (s.kind === "learn") { teach(s.topic.name); onOpen?.("tutor"); }
    else onOpen?.("qbank");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <section className={`card stack gp gp-${g.band.tone}`} aria-labelledby="gp-title">
      <header className="gp-head">
        <b id="gp-title" className="gp-title">🎯 {tr("توقّع درجتك", "Your predicted mark")}</b>
        <span className="pill gp-band">{ar ? g.band.ar : g.band.en}</span>
      </header>

      <div className="gp-range" role="img" aria-label={tr(`من ${g.low} لـ ${g.high} من 100، الأقرب ${g.mid}`, `${g.low} to ${g.high} out of 100, most likely ${g.mid}`)}>
        <div className="gp-num"><b dir="ltr">{g.low}–{g.high}</b><span>{tr("من 100", "out of 100")}</span></div>
        <i className="gp-bar" aria-hidden>
          <em style={{ insetInlineStart: `${g.low}%`, width: `${Math.max(2, g.high - g.low)}%` }} />
          <s style={{ insetInlineStart: `${g.mid}%` }} />
          {g.goal !== null && <u style={{ insetInlineStart: `${g.goal}%` }} title={tr("هدفك", "Your goal")} />}
        </i>
        <small>{tr(`الأقرب: ${g.mid} · دقة التوقع: ${conf}`, `Most likely: ${g.mid} · confidence: ${conf}`)}</small>
      </div>

      <p className="gp-basis">{predictionBasis(g, ar)}</p>
      {g.answered > 0 && Math.abs(g.selfOnly - g.mid) >= 5 && (
        <p className="gp-note">{g.mid < g.selfOnly
          ? tr(`تقييمك لنفسك كان بيقول ${g.selfOnly}، بس إجاباتك بتقول أقل. أحسن تعرف ده دلوقتي من يوم الامتحان.`, `Your self-rating said ${g.selfOnly}, your answers say less. Better to know now than on exam day.`)
          : tr(`إجاباتك أحسن من تقييمك لنفسك (${g.selfOnly}). إنت عارف أكتر ما إنت فاكر 💪`, `Your answers beat your self-rating (${g.selfOnly}). You know more than you think 💪`)}</p>
      )}
      {g.overconfident.map((o) => (
        <p key={o.topic.id} className="gp-warn">⚠️ {tr(`قلت إنك قوي في «${o.topic.name}»، بس جاوبت ${o.correct} صح من ${o.answered}.`, `You rated "${o.topic.name}" strong, but got ${o.correct}/${o.answered} right.`)}</p>
      ))}

      {g.goal !== null && g.toGoal && (
        <p className="gp-goal">{g.mid >= g.goal
          ? tr(`🎉 إنت عند هدفك (${g.goal}). ثبّته بامتحان تجريبي ومراجعة.`, `🎉 You're at your goal (${g.goal}). Lock it in with a mock and review.`)
          : g.toGoal.reachable
            ? tr(`عشان توصل لهدفك (${g.goal}): ${g.toGoal.count} خطوات، حوالي ${hm(g.toGoal.minutes, ar)} مذاكرة.`, `To reach your goal (${g.goal}): ${g.toGoal.count} steps, about ${hm(g.toGoal.minutes, ar)} of study.`)
            : tr(`هدفك (${g.goal}) عالي على اللي باين دلوقتي. الخطوات دي توصلك لحوالي ${g.toGoal.after}.`, `Your goal (${g.goal}) is above what shows now. These steps reach about ${g.toGoal.after}.`)}</p>
      )}

      {shown.length > 0 && (
        <>
          <b className="gp-sub">{tr("ذاكر إيه دلوقتي؟", "What to study now")}</b>
          <ol className="gp-steps">
            {shown.map((s, i) => {
              const locked = isLocked(s, i);
              return (
                <li key={s.topic.id} className={locked ? "locked" : ""}>
                  <div className="gp-step-main">
                    <b>{locked ? tr("خطوة مقفولة", "Locked step") : label(s)}</b>
                    <span>{locked ? tr("اشترك عشان تشوف الدرس ده", "Subscribe to see this lesson") : why(s)}</span>
                  </div>
                  <span className="gp-gain" dir="ltr">+{s.marks}</span>
                  <span className="gp-min">{hm(s.minutes, ar)}</span>
                  {!locked && onOpen && <button className="btn primary sm" onClick={() => go(s)}>{tr("يلا", "Go")}</button>}
                </li>
              );
            })}
          </ol>
          {lockedCount > 0 && (
            <Paywall compact headline={tr("باقي خطوات توقّع درجتك مقفولة", "The rest of your plan is locked")} value={tr(`النسخة المجانية بتوريك أول خطوة بس (من أول ${FREE_TOPICS} دروس). المشترك بيشوف الخطوات كلها بالترتيب، وكل خطوة بتزود درجتك كام.`, `Free shows the first step only (from the top ${FREE_TOPICS} lessons). Subscribers see every step and how many marks it adds.`)} cta={tr("افتح خطتك كاملة", "Unlock your full plan")} onUpgrade={onUpgrade} />
          )}
        </>
      )}

      <p className="gp-honest">{tr("ده توقع مش وعد: بيتحسب من احتمال كل درس يجي في امتحان الدكتور ده، ومن إجاباتك الحقيقية وتقييمك لنفسك. كل ما تحل أسئلة أكتر، الرينج يضيق ويبقى أدق.", "A prediction, not a promise: from each lesson's chance in this examiner's paper, your real answers and your self-rating. The more you answer, the narrower and sharper it gets.")}</p>
    </section>
  );
}
