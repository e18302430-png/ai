import { useMemo } from "react";
import { Mascot } from "./art";
import { useT } from "./context";

/** First-run celebration right after sign-up: confetti, a warm hello, and the 3 first steps. */
export function WelcomeParty(props: { name: string; onAnalyze: () => void; onSchedule: () => void; onFocus: () => void; onClose: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const bits = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        dur: 2.4 + Math.random() * 2,
        size: 6 + Math.random() * 8,
        color: ["#6a4ce2", "#9f8bff", "#f47230", "#00b894", "#f2a600", "#ee7fac"][i % 6],
        rot: Math.random() * 360,
      })),
    [],
  );
  const first = props.name.trim().split(" ")[0];
  return (
    <div className="party" role="dialog" aria-modal="true" aria-label={tr("أهلًا بيك", "Welcome")}>
      <div className="confetti" aria-hidden>
        {bits.map((b, i) => (
          <i key={i} style={{ left: `${b.left}%`, width: b.size, height: b.size * 0.45, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, transform: `rotate(${b.rot}deg)` }} />
        ))}
      </div>
      <div className="party-card">
        <Mascot className="party-mascot" />
        <h1>{tr(`أهلًا يا ${first || "بطل"} 🎉`, `Welcome, ${first || "champ"} 🎉`)}</h1>
        <p className="muted">{tr("حسابك جاهز. من النهارده مذاكرتك بقت بخطة — ابدأ بالـ 3 خطوات دول:", "Your account is ready. Start with these 3 steps:")}</p>
        <div className="party-steps">
          <button className="party-step" onClick={props.onAnalyze}>
            <span className="n">1</span>
            <span><b>{tr("حلّل أول مادة", "Analyse your first subject")}</b><small>{tr("ارفع المحاضرات والامتحانات القديمة — ببلاش", "Upload lectures & past exams — free")}</small></span>
          </button>
          <button className="party-step" onClick={props.onSchedule}>
            <span className="n">2</span>
            <span><b>{tr("ضيف جدولك", "Add your schedule")}</b><small>{tr("وهنفكّرك بكل محاضرة وامتحان على الإيميل", "We'll remind you by email")}</small></span>
          </button>
          <button className="party-step" onClick={props.onFocus}>
            <span className="n">3</span>
            <span><b>{tr("جرّب جلسة تركيز", "Try a focus session")}</b><small>{tr("25 دقيقة بس، وأول إنجاز ليك", "Just 25 minutes — your first badge")}</small></span>
          </button>
        </div>
        <button className="link-btn muted-link" onClick={props.onClose}>{tr("بعدين، ورّيني المنصة", "Later — show me around")}</button>
      </div>
    </div>
  );
}
