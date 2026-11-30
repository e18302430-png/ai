import { useEffect, useState } from "react";
import { THANAWEYA_TRACKS } from "../lib/catalog";
import { useT } from "../ui/context";

/**
 * Grade calculators:
 *  • Thanaweya: total out of 320 → percentage, and how many marks you still need for a target.
 *  • University GPA: term GPA, new cumulative GPA, and "what term GPA do I need?" (what-if).
 * Values are kept on the device. Estimates only — official rules vary by university.
 */
export function gpaOf(rows: { hours: number; points: number }[]) {
  const h = rows.reduce((a, r) => a + (r.hours > 0 ? r.hours : 0), 0);
  if (!h) return 0;
  return Math.round((rows.reduce((a, r) => a + (r.hours > 0 ? r.hours * r.points : 0), 0) / h) * 100) / 100;
}
export function cumulative(prevGpa: number, prevHours: number, termGpa: number, termHours: number) {
  const h = prevHours + termHours;
  return h ? Math.round(((prevGpa * prevHours + termGpa * termHours) / h) * 100) / 100 : 0;
}
export function neededTermGpa(prevGpa: number, prevHours: number, target: number, termHours: number) {
  return termHours ? Math.round((((target * (prevHours + termHours)) - prevGpa * prevHours) / termHours) * 100) / 100 : 0;
}

const SCALE: [string, number][] = [["A+", 4], ["A", 4], ["A-", 3.7], ["B+", 3.3], ["B", 3], ["B-", 2.7], ["C+", 2.3], ["C", 2], ["C-", 1.7], ["D+", 1.3], ["D", 1], ["F", 0]];

function useStored<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? (JSON.parse(s) as T) : init;
    } catch {
      return init;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* private mode */
    }
  }, [key, v]);
  return [v, setV] as const;
}

export function Calculators({ onBack, level }: { onBack: () => void; level: "thanaweya" | "university" }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [tab, setTab] = useState<"thanaweya" | "gpa">(level === "university" ? "gpa" : "thanaweya");
  return (
    <main className="screen stack-lg">
      <button className="link-btn" style={{ justifySelf: "start" }} onClick={onBack}>{tr("← الأدوات", "← Tools")}</button>
      <h2 style={{ fontSize: 24 }}>🧮 {tr("حاسبة المجموع والـ GPA", "Grade & GPA calculator")}</h2>
      <div className="seg block" role="tablist" style={{ maxWidth: 420 }}>
        <button role="tab" aria-selected={tab === "thanaweya"} onClick={() => setTab("thanaweya")}>{tr("مجموع الثانوية", "Thanaweya total")}</button>
        <button role="tab" aria-selected={tab === "gpa"} onClick={() => setTab("gpa")}>{tr("GPA الجامعة", "University GPA")}</button>
      </div>
      {tab === "thanaweya" ? <ThanaweyaCalc /> : <GpaCalc />}
      <p className="muted tiny">{tr("الحسبة تقديرية للمذاكرة والتخطيط. القواعد الرسمية (السلم، الحد الأدنى للتنسيق) بتختلف وبتتعلن كل سنة.", "Estimates for planning only; official rules vary each year.")}</p>
    </main>
  );
}

function ThanaweyaCalc() {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const g3 = THANAWEYA_TRACKS.filter((t) => t.id.startsWith("g3:"));
  const [trackId, setTrackId] = useStored("calc:track", g3[0]?.id ?? "");
  const track = g3.find((t) => t.id === trackId) ?? g3[0];
  const subjects = (track?.subjects ?? []).filter((s) => s.counted !== false);
  const max = (s: { ar: string }) => (s.ar.includes("العربية") ? 80 : 60);
  const total = subjects.reduce((a, s) => a + max(s), 0);
  const [scores, setScores] = useStored<Record<string, string>>("calc:scores", {});
  const [target, setTarget] = useStored("calc:target", "90");
  const got = subjects.reduce((a, s) => a + Math.min(max(s), Number(scores[s.ar]) || 0), 0);
  const filled = subjects.filter((s) => scores[s.ar] !== undefined && scores[s.ar] !== "");
  const remainingMax = subjects.filter((s) => !filled.includes(s)).reduce((a, s) => a + max(s), 0);
  const need = Math.ceil((Number(target) / 100) * total - got);
  const pct = total ? Math.round((got / total) * 10000) / 100 : 0;

  return (
    <div className="stack">
      <select className="input" value={track?.id} onChange={(e) => setTrackId(e.target.value)}>
        {g3.map((t) => <option key={t.id} value={t.id}>{t[lang]}</option>)}
      </select>
      <section className="card stack">
        {subjects.map((s) => (
          <label key={s.ar} className="calc-row">
            <span>{s[lang]}</span>
            <input className="input" type="number" inputMode="decimal" min={0} max={max(s)} placeholder={`/${max(s)}`} value={scores[s.ar] ?? ""} onChange={(e) => setScores({ ...scores, [s.ar]: e.target.value })} />
          </label>
        ))}
      </section>
      <div className="stat-row">
        <div className="stat a"><span className="val">{got}/{total}</span><span className="lbl">{tr("المجموع", "Total")}</span></div>
        <div className="stat c"><span className="val">{pct}%</span><span className="lbl">{tr("النسبة", "Percentage")}</span></div>
      </div>
      <section className="card stack">
        <label className="calc-row">
          <span>{tr("النسبة اللي عايزها (%)", "Target percentage")}</span>
          <input className="input" type="number" inputMode="decimal" min={0} max={100} value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        {filled.length < subjects.length ? (
          <b className={need > remainingMax ? "bad-text" : ""}>
            {need <= 0 ? tr("🎉 وصلت للهدف بالمواد اللي كتبتها!", "🎉 Target reached!") : need > remainingMax ? tr(`محتاج ${need} درجة، والمواد الفاضلة مجموعها ${remainingMax} بس — راجع الهدف.`, `You need ${need} but only ${remainingMax} remain.`) : tr(`محتاج ${need} درجة من ${remainingMax} في المواد الفاضلة (يعني ${Math.round((need / remainingMax) * 100)}% فيهم).`, `You need ${need} of ${remainingMax} remaining marks (${Math.round((need / remainingMax) * 100)}%).`)}
          </b>
        ) : (
          <b>{Number(target) <= pct ? tr("🎉 فوق الهدف!", "🎉 Above target!") : tr(`ناقصك ${(Number(target) - pct).toFixed(2)}% عن الهدف.`, `${(Number(target) - pct).toFixed(2)}% below target.`)}</b>
        )}
        <span className="muted tiny">{tr("اكتب درجات المواد اللي عارفها أو متوقعها، وسيب الباقي فاضي.", "Enter the subjects you know; leave the rest empty.")}</span>
      </section>
    </div>
  );
}

function GpaCalc() {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [rows, setRows] = useStored<{ name: string; hours: string; grade: string; carry?: boolean }[]>("calc:gpa", [{ name: "", hours: "3", grade: "A" }]);
  const [prevGpa, setPrevGpa] = useStored("calc:prevGpa", "");
  const [prevHours, setPrevHours] = useStored("calc:prevHours", "");
  const [target, setTarget] = useStored("calc:targetGpa", "3.0");
  const pts = (g: string) => SCALE.find(([l]) => l === g)?.[1] ?? 0;
  const term = gpaOf(rows.map((r) => ({ hours: Number(r.hours) || 0, points: pts(r.grade) })));
  const termHours = rows.reduce((a, r) => a + (Number(r.hours) || 0), 0);
  const cum = prevHours ? cumulative(Number(prevGpa) || 0, Number(prevHours) || 0, term, termHours) : term;
  const need = prevHours ? neededTermGpa(Number(prevGpa) || 0, Number(prevHours) || 0, Number(target) || 0, termHours) : Number(target) || 0;
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  return (
    <div className="stack">
      <section className="card stack">
        <b>{tr("مواد الترم ده", "This term's courses")}</b>
        {rows.map((r, i) => (
          <div key={i} className="gpa-row">
            <input className="input" placeholder={tr("المادة", "Course")} value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
            <input className="input" type="number" inputMode="numeric" min={0} max={10} value={r.hours} onChange={(e) => set(i, { hours: e.target.value })} aria-label={tr("الساعات", "Hours")} />
            <select className="input" value={r.grade} onChange={(e) => set(i, { grade: e.target.value })} aria-label={tr("التقدير", "Grade")}>
              {SCALE.map(([l, p]) => <option key={l} value={l}>{l} ({p})</option>)}
            </select>
            <label className="carry" title={tr("مادة شايلها", "Carry-over")}><input type="checkbox" checked={!!r.carry} onChange={(e) => set(i, { carry: e.target.checked })} />{tr("شايلها", "Carry")}</label>
            <button className="link-btn muted-link" onClick={() => setRows(rows.filter((_, k) => k !== i))} aria-label={tr("حذف", "Remove")}>✕</button>
          </div>
        ))}
        <button className="btn" onClick={() => setRows([...rows, { name: "", hours: "3", grade: "B" }])}>+ {tr("مادة", "Course")}</button>
        {rows.some((r) => r.carry) && <span className="banner small">{tr(`عندك ${rows.filter((r) => r.carry).length} مادة شايلها — حللها في توقّع الأول، وحطها أولوية في خطة المذاكرة.`, `${rows.filter((r) => r.carry).length} carry-over course(s): analyse them first and prioritise them.`)}</span>}
      </section>
      <section className="card stack">
        <b>{tr("المعدل التراكمي قبل الترم ده (اختياري)", "Cumulative before this term (optional)")}</b>
        <div className="row wrap" style={{ gap: 8 }}>
          <input className="input" style={{ flex: "1 1 120px" }} type="number" inputMode="decimal" step="0.01" placeholder="GPA" value={prevGpa} onChange={(e) => setPrevGpa(e.target.value)} />
          <input className="input" style={{ flex: "1 1 120px" }} type="number" inputMode="numeric" placeholder={tr("الساعات المكتسبة", "Earned hours")} value={prevHours} onChange={(e) => setPrevHours(e.target.value)} />
        </div>
      </section>
      <div className="stat-row">
        <div className="stat a"><span className="val">{term.toFixed(2)}</span><span className="lbl">{tr("GPA الترم", "Term GPA")}</span></div>
        <div className="stat c"><span className="val">{cum.toFixed(2)}</span><span className="lbl">{tr("التراكمي الجديد", "New cumulative")}</span></div>
      </div>
      <section className="card stack">
        <label className="calc-row">
          <span>{tr("لو عايز تراكمي", "Target cumulative GPA")}</span>
          <input className="input" type="number" inputMode="decimal" step="0.1" min={0} max={4} value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <b className={need > 4 ? "bad-text" : ""}>
          {need > 4 ? tr(`محتاج ${need} في الترم ده — أكتر من 4، يعني محتاج أكتر من ترم.`, `You'd need ${need} — above 4.0, so more than one term.`) : need <= 0 ? tr("🎉 هتوصل للهدف حتى لو جبت أقل تقدير.", "🎉 You'll reach it regardless.") : tr(`محتاج GPA ${need} على الأقل في الترم ده (${termHours} ساعة).`, `You need at least ${need} this term (${termHours} hours).`)}
        </b>
        <span className="muted tiny">{tr("السلم المستخدم: A=4 … F=0. لو جامعتك بتستخدم سلم مختلف شوية، النتيجة تقريبية.", "Scale used: A=4 … F=0; results are approximate if your university differs.")}</span>
      </section>
    </div>
  );
}
