import { useState } from "react";
import "./exam-path.css";

const KEY = "tawaqqa.howto.v1";

/** «🧭 تستفيد من توقّع إزاي؟» — 3 steps, once, for a student who just got their first result. */
export function HowToUse() {
  const [open, setOpen] = useState(() => { try { return !localStorage.getItem(KEY); } catch { return false; } });
  if (!open) return null;
  const close = () => { try { localStorage.setItem(KEY, "1"); } catch { /* */ } setOpen(false); };
  return (
    <section className="howto" aria-label="تستفيد من توقّع إزاي">
      <h3>🧭 تستفيد من توقّع إزاي؟ (٣ خطوات)</h3>
      <ol>
        <li><b>ابدأ بالدرس رقم ١</b> في «ذاكر النهارده». الدروس مترتبة من الأغلى، يعني اللي هيجيبلك أكتر درجات في أقل وقت. وتحت كل درس مكتوب هو من أنهي محاضرة 📄.</li>
        <li><b>دوس على الدرس:</b> توقّع يشرحهولك، وبعدين يسألك عليه. الرقم <b dir="ltr">+8</b> جنبه = الدرجات اللي درجتك المتوقعة هتزيدها لما تقفله. دوس «ليه +8 درجة؟» تعرف جه في أنهي امتحانات.</li>
        <li><b>بعد ٣ دروس</b> اعمل الامتحان التجريبي بأسلوب الدكتور، وشوف درجتك الحقيقية وناقصك إيه.</li>
      </ol>
      <button className="btn primary block" onClick={close}>فهمت، يلا نبدأ</button>
    </section>
  );
}
