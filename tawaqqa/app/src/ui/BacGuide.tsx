/**
 * «🎓 البكالوريا ببساطة» — a one-minute, no-login guide for students and parents who don't get the new
 * system: what counts, the 60% assessments rule, the first-term dates, and how to gather the syllabus with
 * توقّع. Facts live in lib/bacFacts.ts (only what several reports agree on, with sources and a date).
 */
import { useState } from "react";
import data from "../lib/catalog-data.json";
import { assessCheck, BAC_CHECKED, daysUntil, MODELS, SOURCES, TERM1_FROM } from "../lib/bacFacts";
import { trackVisit } from "../lib/track";
import "./bac-guide.css";

const ar = (n: number | string) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
const clean = (s: string) => s.replace(/\s*\(اختيار\)/, "");

type Grade = { id: string; tracks: { id: string; ar: string; subjects: { ar: string; counted?: boolean }[] }[] };
const grades = (data as unknown as { thanaweya: { grades: Grade[] } }).thanaweya.grades;
const G1 = grades.find((g) => g.id === "g1")?.tracks[0]?.subjects ?? [];
const BAC = grades.find((g) => g.id === "bac")?.tracks ?? [];
const BADGE = { ready: "✅ نزلت", partial: "🟡 نزل جزء", soon: "⏳ لسه" } as const;
/** What توقّع does with one sample paper — every one of these is a real tool in the app today. */
const AI_DOES: [string, string, string][] = [
  ["🧠", "يحلّه سؤال سؤال", "ويشرحلك ليه دي الإجابة، بالمصري"],
  ["🎯", "يطلّعلك الدروس اللي جاية منها", "عشان تعرف تركّز على إيه الأول"],
  ["✍️", "أسئلة شبهه تتدرّب عليها", "اختيار ومقالي، ويصحّحلك إجابتك"],
  ["📅", "خطة لحد يوم الامتحان", "كل يوم تذاكر إيه، بالأهم الأول"],
];

export function BacGuide({ onStart }: { onStart: () => void }) {
  const [tab, setTab] = useState<"g1" | "g2">("g2");
  const [done, setDone] = useState("");
  const [total, setTotal] = useState("");
  const [open, setOpen] = useState(false);
  const check = assessCheck(Number(done), Number(total));
  const days = daysUntil(TERM1_FROM);
  const counted = G1.filter((s) => s.counted !== false);
  const passOnly = G1.filter((s) => s.counted === false);

  return (
    <section className="bacg" id="bac" dir="rtl" aria-labelledby="bacg-h">
      <div className="bacg-wrap">
        <span className="bacg-kicker">🎓 البكالوريا المصرية</span>
        <h2 id="bacg-h">البكالوريا ببساطة… <em>في دقيقة</em></h2>
        <p className="bacg-lede">نظام جديد ومحدش فاهمه كويس. ده اللي لازم تعرفه، من غير لف ودوران.</p>

        <div className="bacg-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "g2"} className={tab === "g2" ? "on" : ""} onClick={() => { setTab("g2"); trackVisit("bac_tab_g2"); }}>تانية ثانوي بكالوريا</button>
          <button role="tab" aria-selected={tab === "g1"} className={tab === "g1" ? "on" : ""} onClick={() => { setTab("g1"); trackVisit("bac_tab_g1"); }}>أولى ثانوي</button>
        </div>

        {tab === "g2" ? (
          <div className="bacg-body">
            <div className="bacg-alert">
              <b>⚠️ أهم حاجة محدش بيقولهالك</b>
              <p>لازم تخلّص <strong>{ar(60)}٪ على الأقل</strong> من التقييمات الأسبوعية والشهرية في <strong>كل مادة</strong>، وإلا مش هتدخل امتحان الفرصة الأولى فيها.</p>
            </div>

            <div className="bacg-calc">
              <b>🧮 احسبها لمادتك</b>
              <div className="bacg-calc-row">
                <label>عملت <input inputMode="numeric" value={done} onChange={(e) => setDone(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="٠" aria-label="عدد التقييمات اللي عملتها" /></label>
                <label>من <input inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="٠" aria-label="عدد التقييمات كلها" /> تقييم</label>
              </div>
              {check && (
                <p className={`bacg-res ${check.ok ? "ok" : "bad"}`}>
                  {check.ok ? `✅ ${ar(check.pct)}٪ — إنت في الأمان في المادة دي.` : `🚨 ${ar(check.pct)}٪ بس — محتاج ${ar(check.more)} تقييم كمان عشان توصل ${ar(60)}٪.`}
                </p>
              )}
            </div>

            <div className="bacg-card">
              <b>📚 بيتحسبلك إيه في المجموع؟</b>
              <p>{ar(3)} مواد مشتركة (العربي، التاريخ المصري، اللغة الأجنبية الأولى) + مادة واحدة تختارها من مسارك. كل مادة من {ar(100)}.</p>
              <div className="bacg-tracks">
                {BAC.map((t) => {
                  const pick = t.subjects.filter((s) => s.counted !== false && /اختيار/.test(s.ar)).map((s) => clean(s.ar));
                  return <div key={t.id} className="bacg-track"><b>{t.ar}</b><span>{pick.join(" أو ")}</span></div>;
                })}
              </div>
            </div>

            <ul className="bacg-list">
              <li>🔁 <b>أكتر من فرصة:</b> الفرصة الأولى مجانية، وتقدر تدخل المادة تاني، <b>وتتحسبلك أعلى درجة</b>.</li>
              <li>🕌 <b>الدين:</b> لازم تجيب فيه {ar(70)}٪ عشان تنجح، بس مش بيتحسب في المجموع.</li>
              <li>🚫 <b>مفيش رجوع:</b> اللي اختار البكالوريا مايقدرش يحوّل للثانوية العامة بعدها.</li>
              <li>🆕 <b>أول دفعة:</b> مفيش امتحانات سنين فاتت للبكالوريا. الكتاب والنماذج الاسترشادية هما مرجعك.</li>
            </ul>
          </div>
        ) : (
          <div className="bacg-body">
            <div className="bacg-alert soft">
              <b>⏳ امتحانات الترم الأول</b>
              <p>من {ar(9)} لـ {ar(14)} يناير {ar(2027)} حسب الخريطة الزمنية{days > 0 ? <> — يعني فاضل <strong>{ar(days)} يوم</strong>.</> : "."} الجدول بالمواد بيطلع من مديريتك.</p>
            </div>
            <div className="bacg-card">
              <b>📚 بيتحسبلك ({ar(counted.length * 100)} درجة)</b>
              <div className="bacg-chips">{counted.map((s) => <span key={s.ar} className="bacg-chip">{s.ar}</span>)}</div>
              <b className="bacg-sub">نجاح ورسوب بس (مش في المجموع)</b>
              <div className="bacg-chips">{passOnly.map((s) => <span key={s.ar} className="bacg-chip muted">{s.ar}</span>)}</div>
            </div>
            <p className="bacg-tip">💡 ابدأ بالمواد اللي بتتحسب. البرمجة والذكاء الاصطناعي لازم تنجح فيها، بس مش بتزوّد مجموعك.</p>
          </div>
        )}

        <div className="bacg-models" id="bac-models">
          <span className="bacg-models-tag">📝 النماذج الاسترشادية</span>
          <h3>النموذج لوحده ورقة… <em>مع توقّع بقى مذاكرة</em></h3>
          <p className="bacg-models-lede">الامتحان الجديد <b>{ar(50)}٪ اختيار من متعدد + {ar(50)}٪ مقالي</b>، والبكالوريا مالهاش امتحانات قديمة. يعني النماذج الاسترشادية هي أقرب حاجة لشكل امتحانك. صوّرها أو ارفعها، والذكاء الاصطناعي يعمل الباقي:</p>
          <div className="bacg-ai">
            {AI_DOES.map(([i, t, d]) => <div key={t} className="bacg-ai-tile"><span aria-hidden>{i}</span><b>{t}</b><small>{d}</small></div>)}
          </div>
          <button className="btn primary bacg-cta" onClick={() => { trackVisit("bac_models"); onStart(); }}>ارفع النموذج وخلّيه يتحل ←</button>
          <b className="bacg-sub">نزلت ولا لسه؟</b>
          <ul className="bacg-status">
            {MODELS.map((m) => <li key={m.who} className={m.status}><span className="bacg-badge">{BADGE[m.status]}</span><b>{m.who}</b><small>{m.note}</small></li>)}
          </ul>
          <p className="bacg-tip">💡 النموذج لسه ما نزلش لصفك؟ ارفع كتاب الوزارة، وتوقّع يعملك أسئلة اختيار ومقالي من نفس الدروس لحد ما النماذج تنزل. وحمّل النماذج من المواقع الرسمية بس، مش من صفحات بتقول «امتحانات مسرّبة».</p>
        </div>

        <div className="bacg-gather">
          <b>🧩 مش قادر تلمّ المنهج؟</b>
          <ol>
            <li>اختار مادتك.</li>
            <li>صوّر أو ارفع الكتاب أو الملزمة اللي معاك.</li>
            <li>توقّع يقسّمه دروس، يرتّبلك الأهم، ويعملك خطة لحد يوم الامتحان.</li>
          </ol>
          <button className="btn primary bacg-cta" onClick={() => { trackVisit("bac_gather"); onStart(); }}>لمّ منهجي دلوقتي ←</button>
        </div>

        <details className="bacg-src" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
          <summary>المعلومات دي جاية منين؟ (آخر مراجعة {BAC_CHECKED})</summary>
          <p>من أخبار قرارات الوزارة المنشورة. التفاصيل ممكن تتغير، فاتأكد دايمًا من مدرستك ومديريتك.</p>
          <ul>{SOURCES.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
        </details>
      </div>
    </section>
  );
}
