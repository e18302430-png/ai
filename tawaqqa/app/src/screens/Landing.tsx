import { useEffect, useState } from "react";
import { cloud, signInWithGoogle } from "../lib/supabase";
import { PLAN, SUPPORT_WHATSAPP, waLink } from "../lib/config";
import { testimonials } from "../lib/cloudData";
import { UNIVERSITIES } from "../lib/catalog";
import { Mascot } from "../ui/art";
import { IconLogo } from "../ui/icons";
import { useT } from "../ui/context";
import { useCountUp, useReveal } from "../ui/motion";
import { SuggestionsBoard } from "./Suggestions";
import { EmailLogin } from "../ui/EmailLogin";
import { GOOGLE_LOGIN } from "../lib/config";
import type { Lang } from "../lib/types";

/**
 * Public landing page. Copy from docs/experts/08-critics-red-team.md (trust kit) and
 * figures with sources from the same report — no unverifiable claims, no "guaranteed".
 */
export function Landing({ onLang, onLocalStart }: { onLang: (l: Lang) => void; onLocalStart: (name: string) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [quotes, setQuotes] = useState<Awaited<ReturnType<typeof testimonials>>>([]);
  useEffect(() => {
    testimonials().then(setQuotes).catch(() => {});
  }, []);
  useReveal([quotes.length, lang]);
  useCountUp();

  const demos = [
    { key: "phys", label: tr("فيزياء · ثانوية عامة", "Physics · Thanaweya"), subject: tr("الفيزياء", "Physics"), rows: [[tr("الحث الكهرومغناطيسي", "Electromagnetic induction"), 92], [tr("قانون أوم", "Ohm's law"), 88], [tr("دوائر التيار المتردد", "AC circuits"), 71], [tr("قانونا كيرشوف", "Kirchhoff's laws"), 58], [tr("الليزر", "Lasers"), 34]] },
    { key: "anat", label: tr("تشريح · طب", "Anatomy · Medicine"), subject: tr("التشريح", "Anatomy"), rows: [[tr("الضفيرة العضدية", "Brachial plexus"), 90], [tr("مثلث الرقبة الأمامي", "Anterior triangle of neck"), 81], [tr("مفصل الركبة", "Knee joint"), 69], [tr("الحجاب الحاجز", "Diaphragm"), 52], [tr("عظام الجمجمة", "Skull bones"), 31]] },
    { key: "acc", label: tr("محاسبة · تجارة", "Accounting · Commerce"), subject: tr("المحاسبة المالية", "Financial accounting"), rows: [[tr("قائمة التدفقات النقدية", "Cash-flow statement"), 94], [tr("الإهلاك", "Depreciation"), 85], [tr("تسويات الجرد", "Year-end adjustments"), 66], [tr("المخزون FIFO/LIFO", "Inventory FIFO/LIFO"), 55], [tr("الأصول غير الملموسة", "Intangible assets"), 29]] },
  ];
  const [demo, setDemo] = useState(0);
  const tone = (p: number) => (p >= 75 ? "var(--t-very)" : p >= 50 ? "var(--t-likely)" : "var(--t-possible)");

  const start = () => {
    if (cloud && GOOGLE_LOGIN) {
      setBusy(true);
      signInWithGoogle();
      return;
    }
    const box = document.getElementById("start");
    box?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => box?.querySelector("input")?.focus(), 400);
  };

  const problems = [
    { icon: "📚", pain: tr("المنهج كبير والملازم كتير", "Huge syllabus, too many handouts"), fix: tr("خريطة توقّع بترتب كل مواضيع المادة حسب احتمال إنها تيجي، من امتحانات مدرسك أنت.", "A prediction map ranks every topic by how likely it is to come up — from your own teacher's past exams.") },
    { icon: "🧭", pain: tr("مش عارف تبدأ منين", "Don't know where to start"), fix: tr("خطة مذاكرة يوم بيوم لحد الامتحان، بتغطي المنهج كله وبتبدأ بالأهم.", "A day-by-day plan to exam day that covers everything, starting with what matters most.") },
    { icon: "🌙", pain: tr("مفيش حد تسأله الساعة 2 بالليل", "No one to ask at 2 a.m."), fix: tr("«اسأل توقّع»: مدرّس ذكي بيشرح من ملزمتك أنت، بالعامية، وبأسلوب ممتحنك.", "\"Ask Tawaqqa\": an AI tutor that explains from your own material, in your examiner's style.") },
    { icon: "🤔", pain: tr("فاهم ولا حافظ؟", "Do you understand — or just memorise?"), fix: tr("امتحانات تجريبية بأسلوب الممتحن بتتصحح فورًا، وبطاقات مراجعة ذكية بتثبّت المعلومة.", "Mock exams in your examiner's style with instant grading, plus smart flashcards.") },
    { icon: "📸", pain: tr("شيتات مصوّرة بخط وحش", "Blurry photocopies & messy notes"), fix: tr("«صوّرها وخلاص»: صوّر الورق ويطلعلك ملف نضيف مرتب جاهز للطباعة.", "\"Snap & clean\": photograph pages and get a clean, printable document.") },
    { icon: "⏰", pain: tr("بتنسى المحاضرات والمواعيد", "Missing lectures & dates"), fix: tr("جدول محاضراتك وامتحاناتك، وتذكير على الإيميل قبل كل محاضرة وعدّاد قبل كل امتحان.", "Your lecture & exam timetable with email reminders and exam countdowns.") },
  ];

  const faq = [
    [tr("هل الأسئلة دي هتيجي في الامتحان؟", "Will these questions come in the exam?"), tr("محدش يقدر يضمن ده. إحنا بنرتب المواضيع حسب تكرارها في امتحانات مدرسك القديمة واهتمامه في المحاضرات. النسب بين 5% و95% وعمرها ما بتوصل 100%.", "No one can guarantee that. We rank topics by how often they appeared in your teacher's past exams and how much they were emphasised. Probabilities stay between 5% and 95%.")],
    [tr("ده تسريب امتحانات؟", "Is this exam leaking?"), tr("لأ خالص. مفيش عندنا ولا هيبقى عندنا أي امتحان لسه ما اتعملش. بنحلل بس الامتحانات القديمة اللي إنت بترفعها. وأي محتوى مسرّب بيتمسح والحساب بيتقفل.", "Absolutely not. We never have any upcoming exam — we only analyse past papers you upload. Leaked content is removed and the account closed.")],
    [tr("ملفاتي بيشوفها مين؟", "Who sees my files?"), tr("إنت بس. الملفات بتتحلل وبتتمسح بعدها، ومش بنبيعها ولا بنشاركها ولا بنستخدمها في تدريب أي ذكاء اصطناعي.", "Only you. Files are analysed and then deleted; never sold, shared or used to train AI.")],
    [tr("ينفع يغني عن الدرس أو المدرس؟", "Does it replace my teacher?"), tr("لأ. توقّع بيخليك تستفيد من درسك أكتر وتذاكر بترتيب. المدرس هو الأساس، وإحنا بنرتبلك مذاكرتك.", "No. It helps you get more out of your lessons and study in order.")],
    [tr("لو الذكاء الاصطناعي غلط؟", "What if the AI is wrong?"), tr("كل إجابة بتقولك جاية من أنهي موضوع في مادتك عشان تراجعها، وفي زرار «الإجابة دي غلط» على كل رد بنراجعه بنفسنا.", "Every answer names the topic it came from, and every reply has a \"this is wrong\" button we review.")],
    [tr("ابني/بنتي تحت 18 سنة، ده آمن؟", "My child is under 18 — is it safe?"), tr("التسجيل لأقل من 18 بيتطلب موافقة ولي الأمر، ومفيش إعلانات، ورقم الواتساب للدعم بس. وتقدر تطلب مسح البيانات في أي وقت.", "Under-18 sign-up requires guardian consent, there are no ads, WhatsApp is for support only, and data can be deleted anytime.")],
    [tr("الدفع إزاي؟ وآمن؟", "How do I pay? Is it safe?"), tr(`${PLAN.egp} جنيه مرة واحدة للترم كله، فودافون كاش أو InstaPay على الرقم الرسمي الظاهر جوه المنصة بس، وترفع صورة الإيصال. إحنا عمرنا ما هنكلمك على الخاص نطلب فلوس.`, `EGP ${PLAN.egp} once for the whole term, via Vodafone Cash or InstaPay to the official number inside the platform only.`)],
    [tr("لو ما عجبنيش؟", "What if I don't like it?"), tr("جرّب الأول ببلاش من غير أي دفع. ولو اشتركت ومعجبكش، فلوسك ترجعلك كاملة خلال 7 أيام، مرة واحدة لكل طالب.", "Try it free first. If you subscribe and it's not for you, full refund within 7 days (once per student).")],
  ];

  return (
    <div className="landing">
      <header className="l-nav">
        <div className="l-wrap row between">
          <div className="brand">
            <span className="logo"><IconLogo /></span>
            <b className="l-brand">{tr("توقّع", "Tawaqqa")}</b>
          </div>
          <nav className="row l-links">
            <a href="#how">{tr("إزاي بيشتغل", "How it works")}</a>
            <a href="#pricing">{tr("السعر", "Pricing")}</a>
            <a href="#faq">{tr("الأسئلة", "FAQ")}</a>
            <a href="#suggest">{tr("اقتراحات", "Suggestions")}</a>
            <button className="pill" style={{ border: 0, cursor: "pointer" }} onClick={() => onLang(ar ? "en" : "ar")}>{ar ? "EN" : "ع"}</button>
            <button className="btn primary l-cta-sm" onClick={start}>{tr("ابدأ مجانًا", "Start free")}</button>
          </nav>
        </div>
      </header>

      <section className="l-hero">
        <div className="l-blobs" aria-hidden><i /><i /><i /></div>
        <div className="l-wrap l-hero-grid">
          <div className="l-hero-copy">
            <span className="pill brand">{tr("لطلاب الثانوية العامة والبكالوريا وكل جامعات مصر", "For Thanaweya, Baccalaureate & every Egyptian university")}</span>
            <h1>{tr("المنهج كبير والوقت قليل..", "Huge syllabus, little time..")}<br /><span className="grad">{tr("اعرف تبدأ منين.", "know where to start.")}</span></h1>
            <p className="l-lede">{tr("ارفع محاضراتك وامتحانات مدرسك القديمة، والذكاء الاصطناعي يقولك أنهي مواضيع أقرب تيجي، ويعملك امتحان تجريبي بأسلوبه، وخطة مذاكرة لحد يوم الامتحان، ومدرّس يرد عليك الساعة 2 بالليل.", "Upload your lectures and your teacher's past exams. AI tells you which topics are most likely, builds a mock exam in their style, a study plan to exam day, and a tutor that answers at 2 a.m.")}</p>
            {cloud ? (
              <div className="l-hero-cta" id="start">
                {GOOGLE_LOGIN && (
                  <>
                    <button className="btn block google-btn l-google" disabled={busy} onClick={start}>
                      <GoogleG /> {tr("ابدأ مجانًا بحساب جوجل", "Start free with Google")}
                    </button>
                    <div className="or-sep">{tr("أو ادخل بالإيميل", "or use your email")}</div>
                  </>
                )}
                <EmailLogin />
                <span className="muted small">{tr("تجربة مجانية حقيقية: تحليل مادة كاملة + أسئلة للمدرّس الذكي — من غير ما تدفع.", "A real free trial: one full subject analysis + tutor questions — no payment.")}</span>
              </div>
            ) : (
              <div className="l-hero-cta" id="start">
                <div className="row" style={{ gap: 8 }}>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={tr("اسمك", "Your name")} />
                  <button className="btn primary" onClick={() => onLocalStart(name.trim())}>{tr("ابدأ", "Start")}</button>
                </div>
                <span className="muted small">{tr("وضع العرض المحلي — من غير تسجيل.", "Local demo mode — no sign-up.")}</span>
              </div>
            )}
            <ul className="l-trust">
              <li>✓ {tr("احتمالات مش ضمان", "Probabilities, not guarantees")}</li>
              <li>✓ {tr("مفيش أي أسئلة مسرّبة", "No leaked questions — ever")}</li>
              <li>✓ {tr("ملفاتك ليك إنت بس", "Your files stay yours")}</li>
            </ul>
          </div>
          <div className="l-hero-art">
            <div className="l-demo-tabs" role="group" aria-label={tr("جرّب مثال", "Try an example")}>
              {demos.map((d, i) => <button key={d.key} aria-pressed={demo === i} onClick={() => setDemo(i)}>{d.label}</button>)}
            </div>
            <div className="l-phone" key={demos[demo].key} aria-live="polite">
              <div className="l-phone-head"><b>{demos[demo].subject}</b><span className="pill brand">{tr("دقة التحليل: عالية", "Confidence: high")}</span></div>
              {demos[demo].rows.map(([n, p]) => (
                <div key={n as string} className="l-row">
                  <span className="l-pct" style={{ color: tone(p as number) }}>{p}%</span>
                  <span className="l-name">{n}<span className="l-bar"><i style={{ ["--w" as string]: `${p}%`, background: tone(p as number) }} /></span></span>
                </div>
              ))}
            </div>
            <Mascot className="l-mascot" />
            <p className="l-demo-note">{tr("مثال توضيحي — التوقعات الحقيقية بتطلع من امتحانات مدرسك أنت", "Illustrative example — real predictions come from your own teacher's exams")}</p>
          </div>
        </div>
      </section>

      <section className="l-stats">
        <div className="l-wrap l-stats-grid">
          <div className="reveal"><b data-count="880" data-prefix="+" data-suffix={tr(" ألف", "k")}>{tr("+880 ألف", "880k+")}</b><span>{tr("طالب ثانوية عامة دخلوا الامتحانات في 2026", "Thanaweya students registered in 2026")}</span></div>
          <div className="reveal"><b data-count="4" data-prefix="+" data-suffix={tr(" مليون", "M")}>{tr("+4 مليون", "4M+")}</b><span>{tr("طالب في التعليم العالي في مصر", "students in Egyptian higher education")}</span></div>
          <div className="reveal"><b>{tr("عشرات المليارات", "Tens of billions")}</b><span>{tr("جنيه بتتصرف كل سنة على الدروس الخصوصية", "EGP spent on private tutoring every year")}</span></div>
          <div className="reveal"><b data-count={UNIVERSITIES.length} data-prefix="" data-suffix="">{UNIVERSITIES.length}</b><span>{tr("جامعة مصرية مدعومة، وكل الكليات", "Egyptian universities supported, every faculty")}</span></div>
        </div>
        <p className="l-wrap l-source">{tr("المصادر: أرقام وزارة التربية والتعليم المنشورة في الصحافة (2026)، والجهاز المركزي للتعبئة العامة والإحصاء (2025/2026، أولي)، وتصريحات رسمية عن الدروس الخصوصية.", "Sources: Ministry of Education figures reported in the press (2026), CAPMAS (2025/26, preliminary), official statements on tutoring spend.")}</p>
      </section>

      <section className="l-section">
        <div className="l-wrap">
          <h2 className="l-h2 reveal">{tr("مشاكل حقيقية.. وحلول بتشتغل من أول يوم", "Real problems, solutions that work from day one")}</h2>
          <p className="l-sub">{tr("اتصممت مع مدرسين ومعيدين وطلاب مصريين، علشان تحل اللي بيعطّلك فعلًا عن المذاكرة.", "Designed with Egyptian teachers, TAs and students to fix what actually blocks your studying.")}</p>
          <div className="l-problems">
            {problems.map((p) => (
              <article key={p.pain} className="l-problem reveal">
                <span className="l-emoji">{p.icon}</span>
                <span className="l-pain">{p.pain}</span>
                <p>{p.fix}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="l-section l-alt" id="how">
        <div className="l-wrap">
          <h2 className="l-h2 reveal">{tr("3 خطوات وبس", "Three steps")}</h2>
          <ol className="l-steps reveal-group">
            <li className="reveal"><b>1</b><span><strong>{tr("ارفع", "Upload")}</strong>{tr("المحاضرات والملازم وامتحانات مدرسك القديمة (صور أو PDF).", "Lectures, handouts and your teacher's past exams (photos or PDF).")}</span></li>
            <li className="reveal"><b>2</b><span><strong>{tr("توقّع يحلل", "Tawaqqa analyses")}</strong>{tr("نمط الممتحن، والمواضيع المتكررة، وتركيز المدرس، في دقيقتين.", "The examiner's pattern, recurring topics and teacher emphasis — in two minutes.")}</span></li>
            <li className="reveal"><b>3</b><span><strong>{tr("ذاكر بخطة", "Study with a plan")}</strong>{tr("خريطة التوقع، وامتحان تجريبي، وخطة يوم بيوم، ومدرّس ذكي، وتذكيرات بكل حاجة.", "Prediction map, mock exam, daily plan, AI tutor and reminders for everything.")}</span></li>
          </ol>
        </div>
      </section>

      <section className="l-section">
        <div className="l-wrap l-honest reveal">
          <div>
            <h2 className="l-h2" style={{ textAlign: "start" }}>{tr("ليه «توقّع» مش غش؟", "Why Tawaqqa isn't cheating")}</h2>
            <ul className="l-checks">
              <li>{tr("مفيش عندنا ولا هيبقى عندنا أي امتحان لسه ما اتعملش. بنحلل بس الامتحانات القديمة اللي إنت بترفعها.", "We never have any upcoming exam — only the past papers you upload.")}</li>
              <li>{tr("التحليل إحصاء: الموضوع ده جه كام مرة قبل كده. نفس اللي أي مدرس شاطر بيعمله في المراجعة النهائية، بس بشكل منظم.", "It's statistics — how often a topic appeared before — what any good teacher does in a final review, but systematic.")}</li>
              <li>{tr("مش بنقولك تسيب أي جزء. الخطة بتغطي المنهج كله، والمواضيع الأقل احتمالًا اسمها «راجعه بسرعة» مش «مش هييجي».", "We never tell you to skip anything: the plan covers the whole syllabus.")}</li>
              <li>{tr("أدوات الحل بتقف تلقائيًا في مواعيد امتحانات الثانوية العامة الرسمية. الغش جريمة، وإحنا ضده.", "Solving tools pause automatically during official exam hours. Cheating is a crime — we're against it.")}</li>
            </ul>
          </div>
          <Mascot className="l-honest-mascot" mood="think" />
        </div>
      </section>

      <section className="l-section l-alt" id="pricing">
        <div className="l-wrap">
          <h2 className="l-h2 reveal">{tr("سعر واحد. كل حاجة.", "One price. Everything.")}</h2>
          <p className="l-sub">{tr("من غير باقات ملخبطة. جرّب ببلاش، ولما تقتنع اشترك.", "No confusing tiers. Try free; subscribe when you're convinced.")}</p>
          <div className="l-pricing">
            <div className="l-price-card reveal">
              <span className="pill brand">{tr("للترم كله — لحد آخر امتحان", "Whole term — until your last exam")}</span>
              <div className="plan-price"><span>{PLAN.egp}</span><small>{tr("جنيه", "EGP")}</small></div>
              <span className="muted">{tr("أقل من تمن حصة سنتر واحدة في الشهر", "Less than one tutoring session a month")}</span>
              <ul className="plan-features">{(ar ? PLAN.featuresAr : PLAN.featuresEn).map((f) => <li key={f}>{f}</li>)}</ul>
              <button className="btn primary block" onClick={start}>{tr("جرّب مجانًا الأول", "Try free first")}</button>
              <span className="muted small">🛡️ {tr("مش عاجبك؟ فلوسك ترجعلك كاملة خلال 7 أيام.", "Not for you? Full refund within 7 days.")}</span>
            </div>
            <div className="l-free-card reveal">
              <b>{tr("التجربة المجانية فيها:", "The free trial includes:")}</b>
              <ul className="l-checks">
                <li>{tr("تحليل مادة كاملة بامتحاناتها القديمة", "One full subject analysis with past exams")}</li>
                <li>{tr("أعلى 3 مواضيع متوقعة + خطة المذاكرة", "Top 3 predicted topics + the study plan")}</li>
                <li>{tr("امتحان تجريبي بأسلوب الممتحن", "A mock exam in the examiner's style")}</li>
                <li>{tr("5 أسئلة للمدرّس الذكي + تنضيف 3 صفحات", "5 tutor questions + 3 cleaned pages")}</li>
                <li>{tr("الجدول والتذكيرات وتحدّي الدفعة ببلاش دايمًا", "Schedule, reminders & class challenges — always free")}</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {quotes.length > 0 && (
        <section className="l-section">
          <div className="l-wrap">
            <h2 className="l-h2 reveal">{tr("الطلاب بيقولوا إيه", "What students say")}</h2>
            <div className="l-quotes">
              {quotes.slice(0, 6).map((q) => (
                <blockquote key={q.id} className="l-quote">
                  <span>{"★".repeat(q.rating)}</span>
                  {q.comment && <p>«{q.comment}»</p>}
                  <footer>{q.first_name} · {q.subject}{q.topics_hit !== null ? ` · ${tr(`${q.topics_hit} من 5 مواضيع جم`, `${q.topics_hit}/5 topics came`)}` : ""}</footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="l-section l-alt" id="suggest">
        <div className="l-wrap">
          <SuggestionsBoard compact defaultRole="parent" />
        </div>
      </section>

      <section className="l-section" id="faq">
        <div className="l-wrap l-faq">
          <h2 className="l-h2 reveal">{tr("أسئلة الطلاب والأهالي", "Questions from students & parents")}</h2>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="l-final">
        <div className="l-wrap" style={{ textAlign: "center" }}>
          <h2>{tr("ذاكر بخطة، مش بخوف.", "Study with a plan, not with fear.")}</h2>
          <button className="btn light" onClick={start}>{tr("ابدأ مجانًا دلوقتي", "Start free now")}</button>
        </div>
      </section>

      <a className="sugg-fab" href="#suggest" aria-label={tr("اقترح علينا", "Suggest an idea")}><span className="fab-ico" aria-hidden>💡</span><span className="fab-txt">{tr("اقترح علينا", "Suggest an idea")}</span></a>

      <footer className="l-footer">
        <div className="l-wrap row between wrap">
          <span>© {new Date().getFullYear()} {tr("توقّع", "Tawaqqa")}</span>
          <span className="row wrap" style={{ gap: 16 }}>
            <a href="/privacy.html">{tr("سياسة الخصوصية", "Privacy")}</a>
            {SUPPORT_WHATSAPP && <a href={waLink(SUPPORT_WHATSAPP, tr("أهلًا فريق توقّع", "Hi Tawaqqa"))} target="_blank" rel="noreferrer">{tr("الدعم على واتساب", "WhatsApp support")}</a>}
          </span>
        </div>
      </footer>
    </div>
  );
}

const GoogleG = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
