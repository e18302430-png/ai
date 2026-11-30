import { useEffect, useState } from "react";
import { bankContribute, bankSearch, ApiError, type BankItem, type BankKind, type BankMeta } from "../lib/api";
import { FACULTIES, GOVERNORATES, THANAWEYA_TRACKS, UNIVERSITIES, UNI_GROUPS } from "../lib/catalog";
import { subjectsFor } from "../lib/subjects";
import { cloud } from "../lib/supabase";
import { useT } from "../ui/context";

const uniName = (id: string | null, lang: "ar" | "en") => UNIVERSITIES.find((u) => u.id === id)?.[lang] ?? "";
export const KIND_LABEL: Record<BankKind, { ar: string; en: string; emoji: string }> = {
  exam: { ar: "امتحان قديم", en: "Past exam", emoji: "📝" },
  lecture: { ar: "محاضرة", en: "Lecture", emoji: "🎓" },
  syllabus: { ar: "توصيف المقرر / المنهج", en: "Syllabus", emoji: "🧭" },
  notes: { ar: "ملخص / شيت", en: "Summary / sheet", emoji: "🗒️" },
};

const facName = (id: string | null, lang: "ar" | "en") => FACULTIES.find((f) => f.id === id)?.[lang] ?? "";

/** Filters shared by browsing and contributing. */
export function useBankFilters(initial?: Partial<BankMeta>) {
  const [level, setLevel] = useState<"thanaweya" | "university">(initial?.level ?? "university");
  const [university, setUniversity] = useState(initial?.university_id ?? "");
  const [faculty, setFaculty] = useState(initial?.faculty_id ?? "");
  const [track, setTrack] = useState(initial?.track ?? "");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [gov, setGov] = useState("");
  return { level, setLevel, university, setUniversity, faculty, setFaculty, track, setTrack, subject, setSubject, gov, setGov };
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
          <select className="input" style={{ flex: "1 1 150px" }} value={f.gov} onChange={(e) => { f.setGov(e.target.value); f.setUniversity(""); }} aria-label={tr("المحافظة", "Governorate")}>
            <option value="">{tr("📍 كل المحافظات", "📍 All governorates")}</option>
            {GOVERNORATES.filter((g) => UNIVERSITIES.some((u) => u.gov === g.id)).map((g) => <option key={g.id} value={g.id}>{g[lang]}</option>)}
          </select>
          <select className="input" style={{ flex: "1 1 200px" }} value={f.university} onChange={(e) => f.setUniversity(e.target.value)} aria-label={tr("الجامعة", "University")}>
            <option value="">{tr("كل الجامعات", "All universities")}</option>
            {UNI_GROUPS.map((g) => {
              const list = UNIVERSITIES.filter((u) => u.type === g.type && (!f.gov || u.gov === f.gov));
              return list.length ? (
                <optgroup key={g.type} label={g[lang]}>
                  {list.map((u) => <option key={u.id} value={u.id}>{u[lang]}</option>)}
                </optgroup>
              ) : null;
            })}
          </select>
          <select className="input" style={{ flex: "1 1 180px" }} value={f.faculty} onChange={(e) => f.setFaculty(e.target.value)} aria-label={tr("الكلية", "Faculty")}>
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
      <input className="input" list="lib-subjects" value={f.subject} onChange={(e) => f.setSubject(e.target.value)} placeholder={tr("اسم المادة (مثلًا: تشريح، تمريض باطني، فيزياء، محاسبة 1)", "Subject name")} maxLength={160} />
      <datalist id="lib-subjects">
        {(f.level === "university" ? subjectsFor(f.faculty) : THANAWEYA_TRACKS.find((t) => t[lang] === f.track)?.subjects ?? []).map((x) => <option key={x.en} value={x[lang]} />)}
      </datalist>
    </div>
  );
}

export function BankResults(props: { items: BankItem[]; picked?: Set<string>; onPick?: (b: BankItem) => void; busyId?: string | null }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  if (props.items.length === 0) return <p className="muted small">{tr("لسه مفيش ملفات هنا — كن أول واحد يشارك من دفعتك 👇", "Nothing here yet — be the first from your batch 👇")}</p>;
  return (
    <div className="bank-list">
      {props.items.map((b) => (
        <article key={b.id} className={`card bank-item ${b.official ? "official" : ""}`}>
          <div className={`bank-year k-${b.kind ?? "exam"}`}><b>{(b.kind ?? "exam") === "exam" ? b.year : KIND_LABEL[b.kind!].emoji}</b><span>{(b.kind ?? "exam") === "exam" ? b.term || (b.level === "thanaweya" ? tr("امتحان", "Exam") : tr("نهائي", "Final")) : KIND_LABEL[b.kind!][lang]}</span></div>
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
  const [kind, setKind] = useState<BankKind>("lecture");
  const [professor, setProfessor] = useState("");
  const [year, setYear] = useState("");
  const [term, setTerm] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ready = ok && !!file && f.subject.trim() && (kind !== "exam" || /^\d{4}/.test(year.trim())) && (f.level === "thanaweya" ? !!f.track : !!f.university && !!f.faculty);
  return (
    <section className="card stack bank-contrib">
      <h3>📤 {tr("ارفع لمكتبة مادتك", "Add to your course library")}</h3>
      <p className="muted small">{tr("محاضرة، امتحان قديم، توصيف المقرر، أو ملخص — كل ملف بترفعه بيخلّي الذكاء الاصطناعي يفهم مادتك أكتر ويخلّي التوقعات أدق لكل دفعتك. بنراجع كل ملف قبل ما يظهر.", "A lecture, past exam, syllabus or summary — every file makes the AI understand your course better for your whole batch. We review each file first.")}</p>
      <div className="seg wrap-seg" role="group" aria-label={tr("نوع الملف", "File type")}>
        {(Object.keys(KIND_LABEL) as BankKind[]).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k].emoji} {KIND_LABEL[k][lang]}</button>)}
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        <input className="input" style={{ flex: "1 1 120px" }} placeholder={kind === "exam" ? tr("السنة (مثلًا 2024)", "Year (e.g. 2024)") : tr("السنة الدراسية (اختياري)", "Academic year (optional)")} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.slice(0, 20))} />
        {kind === "exam" && <input className="input" style={{ flex: "1 1 140px" }} placeholder={tr("نوعه: ميدترم / فاينال / دور تاني", "Type: midterm / final")} value={term} onChange={(e) => setTerm(e.target.value.slice(0, 60))} />}
        {kind !== "exam" && <input className="input" style={{ flex: "2 1 180px" }} placeholder={tr("عنوان (مثلًا: محاضرة 3 — الانقسام)", "Title (e.g. Lecture 3)")} value={term} onChange={(e) => setTerm(e.target.value.slice(0, 60))} />}
        {f.level === "university" && <input className="input" style={{ flex: "2 1 180px" }} placeholder={tr("الدكتور (اختياري)", "Professor (optional)")} value={professor} onChange={(e) => setProfessor(e.target.value.slice(0, 120))} />}
      </div>
      <input className="input" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{kind === "exam" ? tr("أقر إن ده امتحان قديم اتعقد قبل كده (مش مسرّب ومش امتحان لسه ما اتعملش)، ومن حقي أشاركه.", "I confirm this is a past exam that was already held (not leaked) and I may share it.") : tr("أقر إن ده ملف الدكتور وزّعه على الطلبة أو أنا اللي كتبته، ومن حقي أشاركه مع زمايلي (مش كتاب منشور بيتباع).", "I confirm this material was given to students or written by me, and I may share it (not a published book for sale).")}</span></label>
      {msg && <div className={msg.ok ? "banner" : "error"} role="status">{msg.text}</div>}
      <button
        className="btn primary"
        disabled={!ready || busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const r = await bankContribute({ kind, level: f.level, university_id: f.level === "university" ? f.university : null, faculty_id: f.level === "university" ? f.faculty : null, track: f.level === "thanaweya" ? f.track : null, subject: f.subject.trim(), professor: professor.trim() || null, year: year.trim() || (kind === "exam" ? "" : String(new Date().getFullYear())), term: term.trim() || null }, file!);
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
  const [kind, setKind] = useState<BankKind | "">("");

  useEffect(() => {
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        setItems(await bankSearch({ level: f.level, university: f.level === "university" ? f.university : "", faculty: f.level === "university" ? f.faculty : "", track: f.level === "thanaweya" ? f.track : "", subject: f.subject, kind }));
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(id);
  }, [f.level, f.university, f.faculty, f.track, f.subject, kind]);

  return (
    <main className="screen wide stack-lg">
      <div>
        <span className="pill brand">📚 {tr("مكتبة المادة", "Course library")}</span>
        <h2 style={{ fontSize: "clamp(24px,3.6vw,34px)", margin: "10px 0 6px" }}>{tr("كل مادة في مصر.. محاضراتها وامتحاناتها في مكان واحد", "Every course in Egypt — lectures and exams in one place")}</h2>
        <p className="muted">{tr("اختار المحافظة والجامعة والكلية والمادة: هتلاقي محاضرات وتوصيف المقرر وملخصات وامتحانات قديمة رفعها طلاب دفعتك — ومعاهم امتحانات الوزارة الرسمية للثانوية. كل ده بيدخل في توقعاتك وملخصاتك في ضغطة.", "Pick governorate, university, faculty and subject: lectures, syllabus, summaries and past exams shared by your batch — all usable in your predictions in one tap.")}</p>
      </div>
      <Filters f={f} />
      <div className="studio-tabs" role="tablist" aria-label={tr("نوع الملفات", "File type")}>
        <button role="tab" aria-selected={kind === ""} onClick={() => setKind("")}>{tr("الكل", "All")}</button>
        {(Object.keys(KIND_LABEL) as BankKind[]).map((k) => <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k].emoji} {KIND_LABEL[k][lang]}</button>)}
      </div>
      <section className="stack">
        <div className="section-head">
          <h2>{tr("الملفات المتاحة", "Available files")}</h2>
          <span className="muted small">{loading ? "…" : tr(`${items.length} ملف`, `${items.length} files`)}</span>
        </div>
        <BankResults items={items} />
        {items.length > 0 && <p className="muted tiny">{tr("عشان تستخدمهم: اعمل «تحليل جديد» واختار نفس المادة — هنقترحهم عليك لوحدنا.", "To use them: start a new analysis for the same subject — we'll suggest them automatically.")}</p>}
      </section>
      <Contribute f={f} />
    </main>
  );
}
