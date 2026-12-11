import type { ReactNode } from "react";
import { useSectionProgress } from "./fx";

/**
 * Apple-style pinned story: the phone stays in place while the page scrolls, and each chapter
 * swaps the screen and the copy beside it. Five chapters = the student's whole journey.
 */
export function Story({ ar }: { ar: boolean }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const N = 5;
  const { ref, step } = useSectionProgress<HTMLElement>(N);

  const chapters: { k: string; t: string; d: string; screen: ReactNode }[] = [
    {
      k: tr("01 · ارفع", "01 · Upload"),
      t: tr("صوّر الملزمة. ارفع امتحانات السنين اللي فاتت. سجّل المحاضرة.", "Snap the handout. Upload past exams. Record the lecture."),
      d: tr("PDF أو صور أو صوت — توقّع بيقرا كل حاجة، بالعربي والإنجليزي، وبيعرف لغة مادتك لوحده.", "PDF, photos or audio — read in Arabic and English, language detected automatically."),
      screen: (
        <div className="ph-upload">
          {[[tr("الملزمة · 64 صفحة", "Handout · 64 pages"), 100], [tr("امتحان 2023", "Exam 2023"), 100], [tr("امتحان 2024", "Exam 2024"), 100], [tr("تسجيل المحاضرة · 48 د", "Lecture audio · 48 min"), 72]].map(([n, v], i) => (
            <div key={String(n)} className="ph-file" style={{ ["--i" as string]: i }}>
              <span className={`ph-ico k${i}`} />
              <div><b>{n}</b><i><em style={{ width: `${v}%` }} /></i></div>
              <span className="ph-ok">{Number(v) === 100 ? "✓" : `${v}%`}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      k: tr("02 · افهم الأهم", "02 · See what matters"),
      t: tr("كل موضوع ونسبة احتمال إنه يجي — ومعاه السبب.", "Every topic with its likelihood — and the reason."),
      d: tr("«اتسأل 4 من 5 سنين» · «المدرس كرره في 3 محاضرات». الترتيب بمعادلة ثابتة، والنسب من 5٪ لـ 95٪ — عمرها ما بتقول مضمون.", "\"Asked 4 of 5 years\" · \"repeated in 3 lectures\". A fixed formula, 5–95% — never \"guaranteed\"."),
      screen: (
        <div className="ph-map">
          <b className="ph-h">{tr("خريطة الأهم", "What matters most")}</b>
          {[[tr("مسائل الباب التالت", "Unit 3 problems"), 91, "a"], [tr("مقال الباب الأول", "Unit 1 essay"), 84, "a"], [tr("قوانين الحركة", "Laws of motion"), 72, "b"], [tr("الرسومات", "Graphs"), 58, "c"], [tr("التعريفات", "Definitions"), 31, "d"]].map(([n, v, c], i) => (
            <div key={String(n)} className="ph-row" style={{ ["--i" as string]: i }}>
              <span>{n}</span><i><em className={String(c)} style={{ ["--w" as string]: `${v}%` }} /></i><b dir="ltr">{v}%</b>
            </div>
          ))}
          <small className="ph-why">{tr("السبب: اتسأل 4 من 5 سنين", "Why: asked 4 of 5 years")}</small>
        </div>
      ),
    },
    {
      k: tr("03 · ذاكر بخطة", "03 · Study with a plan"),
      t: tr("خطة يوم بيوم لحد الامتحان، بتتعدل لوحدها على مستواك.", "A day-by-day plan to exam day that adapts to you."),
      d: tr("الأهم الأول، ومراجعة متباعدة للي فات، ووقت محسوب لكل مهمة. لو اتأخرت يوم، الخطة بتتظبط من غير ما تبدأ من الأول.", "Most important first, spaced review, timed tasks. Miss a day and it re-plans itself."),
      screen: (
        <div className="ph-plan">
          <b className="ph-h">{tr("النهارده · فاضل 12 يوم", "Today · 12 days left")}</b>
          {[[tr("مسائل الباب التالت", "Unit 3 problems"), "45", true], [tr("بطاقات: قوانين الحركة", "Cards: laws of motion"), "10", true], [tr("تدريب: 8 أسئلة بأسلوب الممتحن", "Practice: 8 examiner-style Qs"), "25", false], [tr("مراجعة: مقال الباب الأول", "Review: Unit 1 essay"), "15", false]].map(([n, m, d], i) => (
            <label key={String(n)} className={`ph-task ${d ? "done" : ""}`} style={{ ["--i" as string]: i }}>
              <span className="ph-check">{d ? "✓" : ""}</span><span>{n}</span><em dir="ltr">{m}′</em>
            </label>
          ))}
          <div className="ph-streak">🔥 {tr("7 أيام ورا بعض", "7-day streak")}</div>
        </div>
      ),
    },
    {
      k: tr("04 · اسأل في أي وقت", "04 · Ask any time"),
      t: tr("مدرّس بيشرح من ملزمتك أنت — وبيقولك الإجابة جاية من أنهي موضوع.", "A tutor that explains from YOUR handout — and names the topic."),
      d: tr("بالمصري، أو مختلط بالمصطلحات الإنجليزي زي امتحانك. وبعد الشرح بيختبرك في نفس النقطة عشان يتأكد إنك فهمت.", "In plain Arabic or mixed with English terms like your exam — then it quizzes you on the same point."),
      screen: (
        <div className="ph-chat">
          <p className="me">{tr("مش فاهم قانون نيوتن التاني", "I don't get Newton's second law")}</p>
          <p className="bot">{tr("بص يا سيدي: القوة = الكتلة × العجلة. يعني لو زقيت عربية فاضية وعربية مليانة بنفس القوة…", "Think of it as F = m × a. Push an empty cart and a full one with the same force…")}<small>📘 {tr("من ملزمتك · موضوع «قوانين الحركة»", "From your handout · topic \"Laws of motion\"")}</small></p>
          <p className="bot quiz">{tr("سؤال سريع: لو الكتلة اتضاعفت والقوة ثابتة، العجلة…؟", "Quick check: double the mass, same force — acceleration…?")}<span><i>{tr("تتضاعف", "doubles")}</i><i className="ok">{tr("تقل للنص", "halves")}</i></span></p>
        </div>
      ),
    },
    {
      k: tr("05 · ادخل الامتحان جاهز", "05 · Walk in ready"),
      t: tr("امتحان تجريبي بأسلوب ممتحنك، وليلة امتحان من غير رعب.", "A mock in your examiner's style, and a calm exam eve."),
      d: tr("بابل شيت بالوقت، وتصحيح فوري، وتحليل وقتك راح فين. وليلة الامتحان: ورقة واحدة فيها أهم النقط بالترتيب.", "Timed bubble sheet, instant grading, where your time went. Exam eve: one page, in order."),
      screen: (
        <div className="ph-score">
          <div className="ph-ring" style={{ ["--v" as string]: 0.86 }}><b dir="ltr">43/50</b><small>{tr("امتحان تجريبي", "Mock exam")}</small></div>
          <div className="ph-stats">
            <span><b dir="ltr">3</b>{tr("دروس محتاجة مراجعة", "lessons to review")}</span>
            <span><b dir="ltr">38′</b>{tr("من 60 دقيقة", "of 60 min")}</span>
          </div>
        </div>
      ),
    },
  ];

  return (
    <section className="wx-story" ref={ref} style={{ height: `${N * 65 + 40}vh` }} id="story">
      <div className="wx-story-pin">
        <div className="lp-wrap wx-story-grid">
          <div className="wx-story-copy">
            <span className="wx-kicker">{tr("رحلة الطالب", "The student journey")}</span>
            <div className="wx-story-texts">
              {chapters.map((c, i) => (
                <div key={c.k} className={`wx-chapter ${i === step ? "on" : i < step ? "past" : ""}`} aria-hidden={i !== step}>
                  <em>{c.k}</em>
                  <h3>{c.t}</h3>
                  <p>{c.d}</p>
                </div>
              ))}
            </div>
            <ol className="wx-dots" aria-hidden>
              {chapters.map((c, i) => <li key={c.k} className={i <= step ? "on" : ""} />)}
            </ol>
          </div>
          <div className="wx-phone-wrap">
            <div className="wx-phone">
              <span className="wx-notch" />
              {chapters.map((c, i) => (
                <div key={c.k} className={`wx-screen ${i === step ? "on" : ""}`} aria-hidden>{c.screen}</div>
              ))}
            </div>
            <span className="wx-phone-glow" aria-hidden />
          </div>
        </div>
      </div>
    </section>
  );
}
