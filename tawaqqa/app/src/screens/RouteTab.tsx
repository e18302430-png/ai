import { arCount } from "../lib/arCount";
import { useMemo, useState } from "react";
import { goalOf, lastGoal } from "../lib/goal";
import { daysUntil } from "../lib/plan";
import { FREE_TOPICS, visibleTopicIds } from "../lib/paywall";
import { KNOW, ceiling, expectedScore, perDayMinutes, rescuePlan, routeTo, type Mastery } from "../lib/route";
import type { SavedAnalysis } from "../lib/types";
import { GradePredict } from "../ui/GradePredict";
import { Paywall } from "../ui/Paywall";
import type { Tab } from "./Result";
import { useT } from "../ui/context";
import "./route.css";

const pct = (x: number) => Math.round(x * 100);
const hm = (min: number, ar: boolean) => {
  const h = Math.floor(min / 60), m = min % 60;
  if (ar) return h ? `${h} ساعة${m ? ` و${m} دقيقة` : ""}` : `${m} دقيقة`;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
};

/** Semicircle gauge: today's estimate, the target marker and the honest ceiling. */
function Gauge({ value, target, label, sub }: { value: number; target: number; label: string; sub: string }) {
  const R = 88, C = Math.PI * R;
  const at = (v: number) => {
    const a = Math.PI * (1 - v);
    return [100 + R * Math.cos(a), 100 - R * Math.sin(a)];
  };
  const [tx, ty] = at(target);
  return (
    <div className="rt-gauge" role="img" aria-label={`${label}: ${pct(value)}%`}>
      <svg viewBox="0 0 200 112" aria-hidden>
        <defs>
          <linearGradient id="rtg" x1="0" x2="1">
            <stop offset="0" stopColor="#FF5A36" /><stop offset=".5" stopColor="#FFB020" /><stop offset="1" stopColor="#19C39C" />
          </linearGradient>
        </defs>
        <path d="M12 100a88 88 0 0 1 176 0" className="rt-track" />
        <path d="M12 100a88 88 0 0 1 176 0" className="rt-fill" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - value) }} />
        <circle cx={tx} cy={ty} r="6" className="rt-target" />
      </svg>
      <div className="rt-gauge-num"><b dir="ltr">{pct(value)}%</b><span>{label}</span><small>{sub}</small></div>
    </div>
  );
}

export function RouteTab({ item, onChange, paid, onUpgrade, onOpen }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; paid: boolean; onUpgrade?: () => void; onOpen?: (tab: Tab) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const r = item.result;
  const mastery = item.mastery as Record<string, Mastery>;
  const visible = useMemo(() => (paid ? null : visibleTopicIds(r)), [paid, r]);
  const max = pct(ceiling());
  const now = expectedScore(r.topics, mastery);
  // The goal the student set in «ابدأ بموادك» (mandatory) comes first.
  const [target, setTarget] = useState(() => Math.min(max, goalOf(item) ?? lastGoal()?.target ?? Math.max(60, Math.ceil((pct(now) + 15) / 5) * 5)));
  const [hours, setHours] = useState(4);
  const [mode, setMode] = useState<"route" | "rescue">(() => {
    // «الامتحان قرّب جدًا» in «ابدأ بموادك» opens straight on the emergency plan.
    let asked = false;
    try { asked = sessionStorage.getItem("tawaqqa.routeMode") === "rescue"; sessionStorage.removeItem("tawaqqa.routeMode"); } catch { /* default below */ }
    return asked || daysUntil(item.examDate) <= 1 ? "rescue" : "route";
  });

  const [startedAt] = useState(() => Date.now());
  const route = routeTo(r.topics, mastery, target / 100);
  const days = Math.max(1, daysUntil(item.examDate));
  const daily = perDayMinutes(route.minutes, days - 1 || 1);
  const rescue = rescuePlan(r.topics, mastery, hours);
  const rated = Object.keys(item.mastery).length;
  const lockedInRoute = visible ? route.steps.filter((s) => !visible.has(s.topic.id)).length : 0;

  const setMastery = (id: string, m: Mastery) => onChange({ ...item, mastery: { ...item.mastery, [id]: m } });
  const levels: [Mastery, string][] = [[0, tr("ضعيف", "Weak")], [1, tr("متوسط", "OK")], [2, tr("قوي", "Strong")]];
  const clock = (offset: number) => new Date(startedAt + offset * 60_000).toLocaleTimeString(ar ? "ar-EG" : "en", { hour: "numeric", minute: "2-digit" });

  return (
    <div className="stack rt">
      <GradePredict item={item} paid={paid} onUpgrade={onUpgrade} onOpen={onOpen} />
      <section className="card rt-hero">
        <Gauge value={now} target={target / 100} label={tr("جاهزيتك المتوقعة النهارده", "Your estimated readiness today")} sub={tr(`الهدف ${target}% · الحد الأعلى ${max}%`, `Target ${target}% · ceiling ${max}%`)} />
        <div className="rt-hero-copy">
          <b className="rt-title">{tr("طريق النجاح", "Route to success")}</b>
          <p>{tr("قولّنا عايز توصل لكام، وتوقّع يقولك أقل عدد مواضيع يوصلك، بالترتيب، وكل واحد بياخد قد إيه.", "Pick a target. Tawaqqa shows the fewest topics that get you there, in order, with the time each takes.")}</p>
          {rated < Math.min(3, r.topics.length) && <p className="rt-hint">💡 {tr("قيّم نفسك في المواضيع تحت (ضعيف/متوسط/قوي) عشان الرقم يبقى أدق.", "Rate yourself on the topics below (weak/ok/strong) to sharpen the estimate.")}</p>}
          <div className="seg rt-mode" role="tablist">
            <button role="tab" aria-selected={mode === "route"} className={mode === "route" ? "on" : ""} onClick={() => setMode("route")}>🎯 {tr("طريقي للهدف", "My route")}</button>
            <button role="tab" aria-selected={mode === "rescue"} className={mode === "rescue" ? "on" : ""} onClick={() => setMode("rescue")}>🚨 {tr("وضع الطوارئ", "Rescue mode")}</button>
          </div>
        </div>
      </section>

      {mode === "route" ? (
        <>
          <section className="card stack rt-target">
            <label className="rt-target-row" htmlFor="rt-target">
              <span>{tr("عايز توصل لكام؟", "What's your target?")}</span>
              <b dir="ltr">{target}%</b>
            </label>
            <input id="rt-target" type="range" min={50} max={max} step={5} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
            <div className="rt-chips">{[60, 70, 80, 85, max].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
              <button key={v} className={`pill ${v === target ? "brand" : ""}`} onClick={() => setTarget(v)} dir="ltr">{v}%</button>
            ))}</div>
            {route.steps.length === 0 ? (
              <p className="rt-done">🎉 {tr(`إنت أصلًا عند ${pct(now)}% — فوق هدفك. ثبّت اللي وصلته بالبطاقات وامتحان تجريبي.`, `You're already at ${pct(now)}% — above target. Lock it in with cards and a mock.`)}</p>
            ) : (
              <div className="rt-summary">
                <div><b dir="ltr">{route.steps.length}</b><span>{tr("مواضيع بس", "topics only")}</span></div>
                <div><b>{hm(route.minutes, ar)}</b><span>{tr("مذاكرة مركّزة", "focused study")}</span></div>
                <div><b>{hm(daily, ar)}</b><span>{(item.examDate ? tr(`في اليوم · فاضل ${arCount(days, "day")}`, `a day · ${days} days left`) : tr("في اليوم · لو امتحانك بعد أسبوعين (حدد ميعاده من «خطة كل يوم»)", "a day · if your exam is in two weeks (set the date in the daily plan)"))}</span></div>
              </div>
            )}
            {!route.reachable && <p className="rt-warn">{tr(`الهدف ده أعلى من اللي التقدير يقدر يوصله من المواضيع دي (أعلى حاجة حوالي ${pct(route.steps.at(-1)?.after ?? now)}%). ذاكر الكل وحل امتحانات تجريبية.`, `This target is above what these topics can reach (about ${pct(route.steps.at(-1)?.after ?? now)}%). Cover everything and sit mocks.`)}</p>}
          </section>

          {route.steps.length > 0 && (
            <ol className="rt-steps">
              {route.steps.map((s, i) => {
                const locked = !!visible && !visible.has(s.topic.id);
                const m = (mastery[s.topic.id] ?? 0) as Mastery;
                return (
                  <li key={s.topic.id} className={`rt-step ${locked ? "locked" : ""}`} style={{ ["--i" as string]: i }}>
                    <span className="rt-n" dir="ltr">{i + 1}</span>
                    <div className="rt-step-main">
                      <div className="rt-step-head">
                        <b>{locked ? tr("موضوع مقفول", "Locked topic") : s.topic.name}</b>
                        <span className="rt-gain" dir="ltr">+{Math.max(1, pct(s.gain))}%</span>
                      </div>
                      <div className="rt-meta">
                        <span>⏱ {hm(s.minutes, ar)}</span>
                        <span>{tr("احتمال", "chance")} <b dir="ltr">{pct(s.topic.probability)}%</b></span>
                        <span>{tr("بعدها توصل", "then you're at")} <b dir="ltr">{pct(s.after)}%</b></span>
                      </div>
                      <i className="rt-bar"><em style={{ width: `${(s.after / ceiling()) * 100}%` }} /></i>
                      {!locked && (
                        <div className="rt-rate" role="group" aria-label={tr("مستواك في الموضوع", "Your level")}>
                          {levels.map(([v, l]) => <button key={v} aria-pressed={m === v} className={m === v ? "on" : ""} onClick={() => setMastery(s.topic.id, v)}>{l}</button>)}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {lockedInRoute > 0 && (
            <Paywall compact headline={tr(`${lockedInRoute} من مواضيع طريقك مقفولين`, `${lockedInRoute} topics on your route are locked`)} value={tr(`النسخة المجانية بتفتح أول ${FREE_TOPICS} مواضيع. افتح الباقي عشان تمشي الطريق كله.`, `Free shows the first ${FREE_TOPICS} topics. Unlock the rest to walk the full route.`)} cta={tr("افتح طريقك كامل", "Unlock your full route")} onUpgrade={onUpgrade} />
          )}
        </>
      ) : (
        <section className="card stack rt-rescue">
          <label className="rt-target-row" htmlFor="rt-hours">
            <span>{tr("فاضل كام ساعة على الامتحان (أو معاك كام ساعة مذاكرة)؟", "How many hours do you have?")}</span>
            <b>{hm(hours * 60, ar)}</b>
          </label>
          <input id="rt-hours" type="range" min={1} max={12} step={1} value={hours} onChange={(e) => setHours(Number(e.target.value))} />
          <p className="rt-rescue-lead">{tr(`لو مشيت على الجدول ده، التقدير يطلع من ${pct(rescue.now)}% لحوالي ${pct(rescue.after)}%. كل دقيقة رايحة للحتة اللي بتجيب درجات أكتر.`, `Follow this and the estimate rises from ${pct(rescue.now)}% to about ${pct(rescue.after)}%. Every minute goes where it earns most.`)}</p>
          <ol className="rt-timeline">
            {rescue.blocks.map((b, i) => {
              const locked = b.topic && visible && !visible.has(b.topic.id);
              return (
                <li key={i} className={`rt-block ${b.kind}`} style={{ ["--i" as string]: i }}>
                  <time>{clock(b.start)}</time>
                  <div>
                    <b>{b.kind === "break" ? tr("استراحة 5 دقايق — قوم اتحرك واشرب مية", "5-min break — stand up, drink water") : b.kind === "sheet" ? tr("ورقة الصفحة الواحدة: أهم النقط بالترتيب", "The one-page sheet: top points in order") : locked ? tr("موضوع مقفول", "Locked topic") : b.topic!.name}</b>
                    <span>{hm(b.minutes, ar)}{b.kind === "topic" ? ` · ${tr("مراجعة سريعة: النقط الأساسية + سؤالين", "quick review: key points + 2 questions")}` : ""}</span>
                  </div>
                </li>
              );
            })}
          </ol>
          {rescue.skipped.length > 0 && (
            <details className="rt-skipped">
              <summary>{tr(`سيبنا ${rescue.skipped.length} مواضيع عمدًا — ليه؟`, `We left ${rescue.skipped.length} topics out on purpose — why?`)}</summary>
              <p>{tr("الوقت مش كفاية للكل، والمواضيع دي احتمالها أو درجاتها أقل. لو فضل وقت بعد الجدول، بص على نقطها الأساسية بسرعة:", "There isn't time for everything, and these weigh least. If time is left, skim their key points:")} {rescue.skipped.map((t) => (visible && !visible.has(t.id) ? tr("موضوع مقفول", "locked topic") : t.name)).join(" · ")}</p>
            </details>
          )}
          <p className="rt-calm">🫁 {tr("قبل ما تبدأ: خد نفس عميق 4 ثواني، وطلّعه في 6. إنت مش محتاج تذاكر كل حاجة — محتاج تذاكر الصح.", "Before you start: breathe in for 4, out for 6. You don't need everything — you need the right things.")}</p>
        </section>
      )}

      <p className="rt-honest">{tr(`ده تقدير مش وعد: بنحسبه من احتمال كل موضوع ووزن درجاته في امتحانات ممتحنك، ومن تقييمك لنفسك (ضعيف ≈ ${pct(KNOW[0])}٪، متوسط ≈ ${pct(KNOW[1])}٪، قوي ≈ ${pct(KNOW[2])}٪ فرصة إجابة صح). عمره ما بيوصل 100٪.`, `An estimate, not a promise: from each topic's chance and marks in your examiner's papers, and your self-rating (weak ≈ ${pct(KNOW[0])}%, ok ≈ ${pct(KNOW[1])}%, strong ≈ ${pct(KNOW[2])}% chance of a correct answer). It never reaches 100%.`)}</p>
    </div>
  );
}
