import { useEffect, useRef, useState } from "react";
import { FACULTIES, THANAWEYA_TRACKS, UNIVERSITIES, UNI_GROUPS, type Level } from "../lib/catalog";
import { bankFile, bankSearch, compressImage, type AnalyzeInput, type BankItem, type FileKind, type PendingFile } from "../lib/api";
import { BankResults } from "./Bank";
import type { Lang } from "../lib/types";
import { IconBack, IconCamera, IconUpload } from "../ui/icons";
import { useT } from "../ui/context";

const MAX_FILES = 40;

export function NewAnalysis(props: { onBack: () => void; onSubmit: (input: AnalyzeInput) => void; error: string | null }) {
  const { t, lang } = useT();
  const [level, setLevel] = useState<Level>("thanaweya");
  const [trackId, setTrackId] = useState(THANAWEYA_TRACKS[0].id);
  const [facultyId, setFacultyId] = useState(FACULTIES[0].id);
  const [uniId, setUniId] = useState("");
  const [subject, setSubject] = useState("");
  const [teacher, setTeacher] = useState("");
  const [examDate, setExamDate] = useState("");
  const [outLang, setOutLang] = useState<Lang>(lang);
  const [hints, setHints] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [agreed, setAgreed] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const [bankOpen, setBankOpen] = useState(false);
  const [bankItems, setBankItems] = useState<BankItem[]>([]);
  const [bankBusy, setBankBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const pickRef = useRef<HTMLInputElement>(null);

  const track = THANAWEYA_TRACKS.find((x) => x.id === trackId)!;
  const faculty = FACULTIES.find((x) => x.id === facultyId)!;
  const uni = UNIVERSITIES.find((x) => x.id === uniId);

  // Release object URLs when the screen closes.
  useEffect(() => () => files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function addFiles(list: FileList | null, kind: FileKind) {
    if (!list) return;
    const incoming = Array.from(list).slice(0, MAX_FILES - files.length);
    const prepared = await Promise.all(
      incoming.map(async (raw) => {
        const file = await compressImage(raw);
        return {
          key: crypto.randomUUID(),
          file,
          kind: /امتحان|exam|final|midterm/i.test(raw.name) ? "past_exam" : kind,
          label: raw.name.match(/20\d\d/)?.[0] ?? "",
          preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
        } satisfies PendingFile;
      }),
    );
    setFiles((f) => [...f, ...prepared]);
  }

  // «من بنك الدفعة»: past papers for the same university/faculty/subject (or Thanaweya track).
  useEffect(() => {
    if (!bankOpen) return;
    const id = setTimeout(() => {
      bankSearch(level === "university" ? { level, university: uniId, faculty: facultyId, subject } : { level, track: track[lang], subject })
        .then(setBankItems)
        .catch(() => setBankItems([]));
    }, 250);
    return () => clearTimeout(id);
  }, [bankOpen, level, uniId, facultyId, trackId, subject]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addFromBank(b: BankItem) {
    setBankBusy(b.id);
    try {
      const file = await bankFile(b);
      setFiles((fs) => [...fs, { key: crypto.randomUUID(), file, kind: "past_exam", label: b.year }]);
      setPicked((p) => new Set(p).add(b.id));
    } finally {
      setBankBusy(null);
    }
  }

  const update = (key: string, patch: Partial<PendingFile>) => setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  const remove = (key: string) => setFiles((fs) => fs.filter((f) => f.key !== key));

  const ready = subject.trim().length > 0 && files.length > 0 && agreed;

  function submit() {
    if (!ready) return;
    props.onSubmit({
      level,
      track: level === "thanaweya" ? track[lang] : uni ? `${faculty[lang]} — ${uni[lang]}` : faculty[lang],
      subject: subject.trim(),
      teacher: teacher.trim(),
      examDate,
      lang: outLang,
      hints,
      files,
    });
  }

  return (
    <main className="screen stack-lg" style={{ maxWidth: 760 }}>
      <header className="topbar">
        <button className="icon-btn" onClick={props.onBack} aria-label={t.back}>
          <IconBack rtl={lang === "ar"} />
        </button>
        <h2 style={{ fontSize: 20 }}>{t.new_analysis}</h2>
        <span style={{ width: 44 }} />
      </header>

      <section className="stack">
        <h3>{t.step_level}</h3>
        <div className="choice">
          <button aria-pressed={level === "thanaweya"} onClick={() => setLevel("thanaweya")}>
            <b>{t.thanaweya}</b>
            <small>{t.thanaweya_sub}</small>
          </button>
          <button aria-pressed={level === "university"} onClick={() => setLevel("university")}>
            <b>{t.university}</b>
            <small>{t.university_sub}</small>
          </button>
        </div>
      </section>

      <section className="stack">
        {level === "thanaweya" ? (
          <>
            <label className="field">
              <span>{t.track}</span>
              <select className="input" value={trackId} onChange={(e) => { setTrackId(e.target.value); setSubject(""); }}>
                {THANAWEYA_TRACKS.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t.subject}</span>
              <select className="input" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">—</option>
                {track.subjects.map((s) => <option key={s.en} value={s[lang]}>{s[lang]}{s.counted === false ? (lang === "ar" ? " (خارج المجموع)" : " (not counted)") : ""}</option>)}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="field">
              <span>{lang === "ar" ? "الجامعة" : "University"}</span>
              <select className="input" value={uniId} onChange={(e) => setUniId(e.target.value)}>
                <option value="">{lang === "ar" ? "اختار جامعتك" : "Choose your university"}</option>
                {UNI_GROUPS.map((g) => (
                  <optgroup key={g.type} label={g[lang]}>
                    {UNIVERSITIES.filter((u) => u.type === g.type).map((u) => <option key={u.id} value={u.id}>{u[lang]}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t.faculty}</span>
              <select className="input" value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
                {FACULTIES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t.subject}</span>
              <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t.subject_ph} maxLength={160} />
            </label>
          </>
        )}
        <label className="field">
          <span>{t.teacher}</span>
          <input className="input" value={teacher} onChange={(e) => setTeacher(e.target.value)} maxLength={120} />
          <small className="muted">{t.teacher_ph}</small>
        </label>
        <div className="row wrap" style={{ gap: 12 }}>
          <label className="field" style={{ flex: "1 1 180px" }}>
            <span>{t.exam_date}</span>
            <input className="input" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
          </label>
          <div className="field">
            <span>{t.output_lang}</span>
            <div className="seg" role="group">
              <button aria-pressed={outLang === "ar"} onClick={() => setOutLang("ar")}>العربية</button>
              <button aria-pressed={outLang === "en"} onClick={() => setOutLang("en")}>English</button>
            </div>
          </div>
        </div>
      </section>

      <section className="stack">
        <h3>{t.files_title}</h3>
        <p className="muted small">{t.files_help}</p>
        <div className="row">
          <button className="btn" style={{ flex: 1 }} onClick={() => camRef.current?.click()}>
            <IconCamera /> {t.add_camera}
          </button>
          <button className="btn" style={{ flex: 1 }} onClick={() => pickRef.current?.click()}>
            <IconUpload /> {t.add_files}
          </button>
        </div>
        <button className="btn block" onClick={() => setBankOpen((o) => !o)}>📚 {lang === "ar" ? "من بنك امتحانات الدفعة" : "From the batch exam bank"}</button>
        {bankOpen && (
          <div className="card stack bank-picker">
            <span className="muted small">{lang === "ar" ? "امتحانات قديمة رفعها طلاب من نفس الجامعة والكلية والمادة (ورسمية للثانوية). اختار وضيف:" : "Past papers shared for the same university/faculty/subject:"}</span>
            <BankResults items={bankItems} picked={picked} busyId={bankBusy} onPick={addFromBank} />
          </div>
        )}
        {/* System pickers only — no storage permission needed (Play photo-picker policy). */}
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files, "lecture"); e.target.value = ""; }} />
        <input ref={pickRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { addFiles(e.target.files, "lecture"); e.target.value = ""; }} />

        {files.map((f) => (
          <div className="file-row" key={f.key}>
            <div className="thumb" style={f.preview ? { backgroundImage: `url(${f.preview})` } : undefined}>{f.preview ? "" : "PDF"}</div>
            <div style={{ minWidth: 0 }}>
              <div className="name">{f.file.name}</div>
              <div className="controls">
                <select value={f.kind} onChange={(e) => update(f.key, { kind: e.target.value as FileKind })} aria-label={t.files_title}>
                  <option value="lecture">{t.kind_lecture}</option>
                  <option value="past_exam">{t.kind_past_exam}</option>
                  <option value="notes">{t.kind_notes}</option>
                </select>
                {f.kind === "past_exam" && (
                  <input value={f.label} onChange={(e) => update(f.key, { label: e.target.value.slice(0, 60) })} placeholder={t.year_ph} inputMode="numeric" />
                )}
              </div>
            </div>
            <button className="link-btn" onClick={() => remove(f.key)}>{t.remove}</button>
          </div>
        ))}
      </section>

      <label className="field">
        <span>{t.hints}</span>
        <textarea className="input" value={hints} onChange={(e) => setHints(e.target.value)} placeholder={t.hints_ph} maxLength={4000} />
      </label>

      <label className="check">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{t.integrity}</span>
      </label>

      {props.error && <div className="error" role="alert">{props.error}</div>}

      <button className="btn primary block fab" disabled={!ready} onClick={submit}>
        {files.length === 0 ? t.need_files : t.analyze}
      </button>
    </main>
  );
}
