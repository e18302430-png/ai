import { useEffect, useState } from "react";
import { bankContribute, bankSearch, ApiError, type BankItem, type BankMeta } from "../lib/api";
import { FACULTIES, THANAWEYA_TRACKS, UNIVERSITIES, UNI_GROUPS } from "../lib/catalog";
import { cloud } from "../lib/supabase";
import { useT } from "../ui/context";

const uniName = (id: string | null, lang: "ar" | "en") => UNIVERSITIES.find((u) => u.id === id)?.[lang] ?? "";
const facName = (id: string | null, lang: "ar" | "en") => FACULTIES.find((f) => f.id === id)?.[lang] ?? "";

/** Filters shared by browsing and contributing. */
export function useBankFilters(initial?: Partial<BankMeta>) {
  const [level, setLevel] = useState<"thanaweya" | "university">(initial?.level ?? "university");
  const [university, setUniversity] = useState(initial?.university_id ?? "");
  const [faculty, setFaculty] = useState(initial?.faculty_id ?? "");
  const [track, setTrack] = useState(initial?.track ?? "");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  return { level, setLevel, university, setUniversity, faculty, setFaculty, track, setTrack, subject, setSubject };
}

function Filters({ f }: { f: ReturnType<typeof useBankFilters> }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  return (
    <div className="stack">
      <div className="seg block" role="group" style={{ maxWidth: 420 }}>
        <button aria-pressed={f.level === "university"} onClick={() => f.setLevel("university")}>{tr("جامعة", "University")}</button>
        <button aria-pressed={f.level === "thanaweya"} onClick={() => f.setLevel("thanaweya")}>{tr("ثانوية / بكالوريا", "Thanaweya / Bac")}</button>
      </div>
      {f.level === "university" ? (
        <div className="row wrap" style={{ gap: 8 }}>
          <select className="input" style={{ flex: "1 1 200px" }} value={f.university} onChange={(e) => f.setUniversity(e.target.value)}>
            <option value="">{tr("كل الجامعات", "All universities")}</option>
            {UNI_GROUPS.map((g) => (
              <optgroup key={g.type} label={g[lang]}>
                {UNIVERSITIES.filter((u) => u.type === g.type).map((u) => <option key={u.id} value={u.id}>{u[lang]}</option>)}
              </optgroup>
            ))}
          </select>
          <select className="input" style={{ flex: "1 1 180px" }} value={f.faculty} onChange={(e) => f.setFaculty(e.target.value)}>
            <option value="">{tr("كل الكليات", "All faculties")}</option>
            {FACULTIES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
          </select>
        </div>
      ) : (
        <select className="input" value={f.track} onChange={(e) => f.setTrack(e.target.value)}>
          <option value="">{tr("كل الصفوف والشعب", "All grades & tracks")}</option>
          {THANAWEYA_TRACKS.map((t) => <option key={t.id} value={t[lang]}>{t[lang]}</option>)}
        </select>
      )}
      <input className="input" value={f.subject} onChange={(e) => f.setSubject(e.target.value)} placeholder={tr("اسم المادة (مثلًا: تشريح، تمريض باطني، فيزياء، محاسبة 1)", "Subject name")} maxLength={160} />
    </div>
  );
}

export function BankResults(props: { items: BankItem[]; picked?: Set<string>; onPick?: (b: BankItem) => void; busyId?: string | null }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  if (props.items.length === 0) return <p className="muted small">{tr("لسه مفيش امتحانات هنا — كن أول واحد يشارك من دفعتك 👇", "Nothing here yet — be the first from your batch 👇")}</p>;
  return (
    <div className="bank-list">
      {props.items.map((b) => (
        <article key={b.id} className={`card bank-item ${b.official ? "official" : ""}`}>
          <div className="bank-year"><b>{b.year}</b><span>{b.term || (b.level === "thanaweya" ? tr("امتحان", "Exam") : tr("نهائي", "Final"))}</span></div>
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <b>{b.subject} {b.official && <span className="pill brand" style={{ fontSize: 11 }}>✔ {tr("رسمي", "Official")}</span>}</b>
            <span className="muted small">{b.level === "university" ? [facName(b.faculty_id, lang), uniName(b.university_id, lang)].filter(Boolean).join(" — ") : b.track}</span>
            {b.professor && <span className="muted tiny">{b.professor}</span>}
            <span className="muted tiny">{tr(`استخدمه ${b.uses} طالب`, `Used by ${b.uses} students`)}</span>
          </div>
          {props.onPick && (
            <button className={props.picked?.has(b.id) ? "btn" : "btn primary"} disabled={props.busyId === b.id || props.picked?.has(b.id)} onClick={() => props.onPick!(b)}>
              {props.picked?.has(b.id) ? tr("اتضاف ✓", "Added ✓") : props.busyId === b.id ? "…" : tr("ضيفه", "Add")}
            </button>
          )}
        </article>
      ))}
    </div>
  );
}

function Contribute({ f }: { f: ReturnType<typeof useBankFilters> }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [professor, setProfessor] = useState("");
  const [year, setYear] = useState("");
  const [term, setTerm] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ready = ok && !!file && f.subject.trim() && /^\d{4}/.test(year.trim()) && (f.level === "thanaweya" ? !!f.track : !!f.university && !!f.faculty);
  return (
    <section className="card stack bank-contrib">
      <h3>📤 {tr("شارك امتحان قديم مع دفعتك", "Share a past exam with your batch")}</h3>
      <p className="muted small">{tr("كل امتحان بترفعه بيخلّي التوقعات أدق لكل طلاب مادتك — وده اللي محدش غيرنا يقدر يعمله. بنراجع كل ملف قبل ما يظهر.", "Every paper makes predictions sharper for your whole batch. We review each file before it appears.")}</p>
      <div className="row wrap" style={{ gap: 8 }}>
        <input className="input" style={{ flex: "1 1 120px" }} placeholder={tr("السنة (مثلًا 2024)", "Year (e.g. 2024)")} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.slice(0, 20))} />
        <input className="input" style={{ flex: "1 1 140px" }} placeholder={tr("نوعه: ميدترم / فاينال / دور تاني", "Type: midterm / final")} value={term} onChange={(e) => setTerm(e.target.value.slice(0, 60))} />
        {f.level === "university" && <input className="input" style={{ flex: "2 1 180px" }} placeholder={tr("الدكتور (اختياري)", "Professor (optional)")} value={professor} onChange={(e) => setProfessor(e.target.value.slice(0, 120))} />}
      </div>
      <input className="input" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{tr("أقر إن ده امتحان قديم اتعقد قبل كده (مش مسرّب ومش امتحان لسه ما اتعملش)، ومن حقي أشاركه.", "I confirm this is a past exam that was already held (not leaked) and I may share it.")}</span></label>
      {msg && <div className={msg.ok ? "banner" : "error"} role="status">{msg.text}</div>}
      <button
        className="btn primary"
        disabled={!ready || busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const r = await bankContribute({ level: f.level, university_id: f.level === "university" ? f.university : null, faculty_id: f.level === "university" ? f.faculty : null, track: f.level === "thanaweya" ? f.track : null, subject: f.subject.trim(), professor: professor.trim() || null, year: year.trim(), term: term.trim() || null }, file!);
            setMsg({ ok: true, text: r.status === "pending" ? tr("شكرًا يا بطل 💜 الامتحان اتبعت للمراجعة وهيظهر لدفعتك أول ما يتوافق عليه.", "Thanks 💜 Sent for review — it'll appear once approved.") : tr("شكرًا 💜 الامتحان اتضاف للبنك.", "Thanks 💜 Added to the bank.") });
            setFile(null);
            setYear("");
          } catch (e) {
            setMsg({ ok: false, text: e instanceof ApiError && e.code === "rate_limited" ? tr("استنى شوية قبل ما ترفع تاني.", "Please wait a bit.") : tr("ما اترفعش، جرّب تاني.", "Upload failed, try again.") });
          } finally {
            setBusy(false);
          }
        }}
      >
        {tr("ارفع للبنك", "Upload to the bank")}
      </button>
      {(f.level === "university" ? !f.university || !f.faculty : !f.track) && <span className="muted tiny">{tr("اختار الجامعة والكلية (أو الصف والشعبة) من فوق الأول.", "Pick university & faculty (or grade & track) above first.")}</span>}
      {!cloud && <span className="muted tiny">{tr("وضع العرض: الملفات بتتضاف على طول من غير مراجعة.", "Demo mode: files are added without review.")}</span>}
    </section>
  );
}

export function Bank({ initial }: { initial?: Partial<BankMeta> }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const f = useBankFilters(initial);
  const [items, setItems] = useState<BankItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        setItems(await bankSearch({ level: f.level, university: f.level === "university" ? f.university : "", faculty: f.level === "university" ? f.faculty : "", track: f.level === "thanaweya" ? f.track : "", subject: f.subject }));
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(id);
  }, [f.level, f.university, f.faculty, f.track, f.subject]);

  return (
    <main className="screen wide stack-lg">
      <div>
        <span className="pill brand">📚 {tr("بنك امتحانات الدفعة", "Batch exam bank")}</span>
        <h2 style={{ fontSize: "clamp(24px,3.6vw,34px)", margin: "10px 0 6px" }}>{tr("امتحانات دكاترتك القديمة.. في مكان واحد", "Your professors' past exams — in one place")}</h2>
        <p className="muted">{tr("لكل جامعة وكلية ومادة ودكتور، ولكل صفوف الثانوية العامة والبكالوريا — ومعاهم امتحانات الوزارة الرسمية. ضيف أي امتحان لتحليلك في ضغطة، والتوقع يبقى أدق.", "For every university, faculty, subject and professor — and every Thanaweya grade, with official ministry papers. Add any paper to your analysis in one tap.")}</p>
      </div>
      <Filters f={f} />
      <section className="stack">
        <div className="section-head">
          <h2>{tr("الامتحانات المتاحة", "Available papers")}</h2>
          <span className="muted small">{loading ? "…" : tr(`${items.length} امتحان`, `${items.length} papers`)}</span>
        </div>
        <BankResults items={items} />
        {items.length > 0 && <p className="muted tiny">{tr("عشان تستخدمهم: من «تحليل جديد» دوس «📚 من بنك الدفعة».", "To use them: in “New analysis”, tap “📚 From the batch bank”.")}</p>}
      </section>
      <Contribute f={f} />
    </main>
  );
}
