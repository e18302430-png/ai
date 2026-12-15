import { duplicateSources } from "../lib/sourceDuplicates";
import { useEffect, useMemo, useRef, useState } from "react";
import { FACULTIES, GOVERNORATES, THANAWEYA_TRACKS, UNIVERSITIES, UNI_GROUPS, type Subject } from "../lib/catalog";
import { AZHAR_TRACKS, materialLang, subjectsFor, type MaterialLang } from "../lib/subjects";
import { bankFile, bankSearch, prepareDocument, lectureAsFile, type AnalyzeInput, type BankItem, type FileKind, type PendingFile } from "../lib/api";
import { BankResults } from "./Bank";
import { LectureRecorder } from "./LectureTool";
import type { OutMode } from "../lib/types";
import { IconBack, IconCamera, IconUpload } from "../ui/icons";
import type { StudyPlace } from "../lib/studentProfile";
import { useT } from "../ui/context";

const MAX_FILES = 20; // the server accepts at most 20 files per analysis
const PICK_KEY = "tawaqqa.pick";

/** Where the student studies. Azhar secondary is sent to the engine as Thanaweya with an Azhar track. */
type Stage = "thanaweya" | "azhar" | "university";
const AZHAR_ONLY = new Set(["usul", "sharia_law", "islamic", "arabic_lang", "dawa", "quran"]);

interface Pick {
  stage: Stage;
  uniId: string;
  facultyId: string;
  trackId: string;
  azTrackId: string;
}
function loadPick(place?: StudyPlace | null): Pick {
  const d: Pick = { stage: "thanaweya", uniId: "", facultyId: "", trackId: THANAWEYA_TRACKS[0].id, azTrackId: AZHAR_TRACKS[0].id };
  // The student's profile (onboarding) is the default; a later pick on this device wins.
  if (place?.kind === "uni") Object.assign(d, { stage: "university", uniId: place.universityId, facultyId: place.facultyId });
  else if (place?.kind === "school") Object.assign(d, place.system === "azhar" ? { stage: "azhar", azTrackId: place.trackId } : { stage: "thanaweya", trackId: place.trackId });
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(PICK_KEY) || "{}") };
  } catch {
    return d;
  }
}

/** Arabic-aware comparison so "الفسيولوجي" from the bank and "فسيولوجي" from the list merge. */
const norm = (s: string) => s.trim().toLowerCase().replace(/^ال/, "").replace(/[أإآ]/g, "ا").replace(/ة$/, "ه").replace(/\s+/g, " ");

export function NewAnalysis(props: { onBack: () => void; onSubmit: (input: AnalyzeInput) => void; error: string | null; place?: StudyPlace | null }) {
  const { t, lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const initial = useMemo(() => loadPick(props.place), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [stage, setStage] = useState<Stage>(initial.stage);
  const [uniId, setUniId] = useState(initial.uniId);
  const [gov, setGov] = useState(() => UNIVERSITIES.find((u) => u.id === initial.uniId)?.gov ?? "");
  const [facultyId, setFacultyId] = useState(initial.facultyId);
  const [trackId, setTrackId] = useState(initial.trackId);
  const [azTrackId, setAzTrackId] = useState(initial.azTrackId);
  const [subject, setSubject] = useState("");
  const [typing, setTyping] = useState(false);
  const [teacher, setTeacher] = useState("");
  const [examDate, setExamDate] = useState("");
  const [out, setOut] = useState<OutMode>("auto");
  const [hints, setHints] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  /** How many files are picked right now (read inside async loops, where `files` is stale). */
  const filesRef = useRef(0);
  filesRef.current = files.length;
  const [duplicateCheck, setDuplicateCheck] = useState<{ files: PendingFile[]; groups: string[][]; error: boolean }>();
  const [retryCheck, setRetryCheck] = useState(0);
  useEffect(() => {
    let live = true;
    void duplicateSources(files).then((groups) => {
      if (live) setDuplicateCheck({ files, groups, error: false });
    }).catch(() => {
      if (live) setDuplicateCheck({ files, groups: [], error: true });
    });
    return () => { live = false; };
  }, [files, retryCheck]);
  const sourcesReady = duplicateCheck?.files === files && !duplicateCheck.error && duplicateCheck.groups.length === 0;
  const [agreed, setAgreed] = useState(false);
  const [recOpen, setRecOpen] = useState(false);
  const [bankItems, setBankItems] = useState<BankItem[]>([]);
  const [bankSubjects, setBankSubjects] = useState<string[]>([]);
  const [bankOpen, setBankOpen] = useState(false);
  const [bankBusy, setBankBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const camRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  const uni = UNIVERSITIES.find((x) => x.id === uniId);
  const faculty = FACULTIES.find((x) => x.id === facultyId);
  const track = (stage === "azhar" ? AZHAR_TRACKS.find((x) => x.id === azTrackId) : THANAWEYA_TRACKS.find((x) => x.id === trackId)) ?? THANAWEYA_TRACKS[0];
  const level = stage === "university" ? "university" : "thanaweya";

  // Remember the student's place so next time it's one tap to the subject.
  useEffect(() => {
    try {
      localStorage.setItem(PICK_KEY, JSON.stringify({ stage, uniId, facultyId, trackId, azTrackId } satisfies Pick));
    } catch {
      /* private mode */
    }
  }, [stage, uniId, facultyId, trackId, azTrackId]);

  const previewUrls = useRef(new Set<string>());
  const [preparing, setPreparing] = useState(false);
  const [fileError, setFileError] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.current.clear();
    };
  }, []);
  function releasePreview(url?: string) {
    if (url && previewUrls.current.delete(url)) URL.revokeObjectURL(url);
  }


  /** Faculties that make sense for this university: Azhar faculties only at Al-Azhar, first. */
  const faculties = useMemo(() => {
    if (!uni) return [];
    if (uni.type === "azhar") return [...FACULTIES.filter((f) => AZHAR_ONLY.has(f.id)), ...FACULTIES.filter((f) => !AZHAR_ONLY.has(f.id))];
    const list = FACULTIES.filter((f) => !AZHAR_ONLY.has(f.id));
    return uni.type === "technological" ? [...list.filter((f) => f.id === "tech"), ...list.filter((f) => f.id !== "tech")] : list;
  }, [uni]);

  // Subjects other students of this university+faculty already used (exam bank).
  useEffect(() => {
    setBankSubjects([]);
    if (stage !== "university" || !uniId || !facultyId) return;
    let live = true;
    bankSearch({ level: "university", university: uniId, faculty: facultyId })
      .then((items) => live && setBankSubjects([...new Set(items.map((i) => i.subject))].slice(0, 20)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [stage, uniId, facultyId]);

  const subjectOptions: Subject[] = useMemo(() => {
    const base = stage === "university" ? subjectsFor(facultyId) : track.subjects;
    const seen = new Set(base.map((s) => norm(s.ar)).concat(base.map((s) => norm(s.en))));
    const extra = bankSubjects.filter((b) => !seen.has(norm(b))).map((b) => ({ ar: b, en: b }));
    return [...extra, ...base];
  }, [stage, facultyId, track, bankSubjects]);

  // «لقينا امتحانات قديمة»: as soon as the subject is known, look for past papers automatically.
  useEffect(() => {
    setBankItems([]);
    if (!subject.trim() || (stage === "university" && (!uniId || !facultyId))) return;
    const id = setTimeout(() => {
      bankSearch(stage === "university" ? { level, university: uniId, faculty: facultyId, subject } : { level, track: track[lang], subject })
        .then(setBankItems)
        .catch(() => setBankItems([]));
    }, 350);
    return () => clearTimeout(id);
  }, [subject, stage, uniId, facultyId, trackId, azTrackId]); // eslint-disable-line react-hooks/exhaustive-deps

  // What language is this material probably in? (the server confirms from the files themselves)
  const guess: MaterialLang = stage === "university" ? (facultyId ? materialLang(facultyId, uni?.type) : "ar") : /English|Foreign|أجنبية|إنجليزي/i.test(subject) ? "en" : "ar";
  const autoMeans = guess === "ar" ? tr("عربي", "Arabic") : lang === "ar" ? tr("مختلط: الأسئلة والمصطلحات بالإنجليزي زي الامتحان، والشرح بالعربي", "") : "English";

  async function addFiles(list: FileList | null, kind: FileKind, replace?: PendingFile) {
    if (!list?.length || preparing) return;
    const incoming = Array.from(list);
    setPreparing(true);
    setFileError("");
    const errors: string[] = [];
    try {
      const capacity = replace ? 1 : Math.max(0, MAX_FILES - files.length);
      if (incoming.length > capacity) errors.push(tr(`الحد الأقصى ${MAX_FILES} ملفات.`, `Maximum ${MAX_FILES} files.`));
      for (const raw of incoming.slice(0, capacity)) {
        try {
          const file = await prepareDocument(raw);
          if (!alive.current) return;
          const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
          if (preview) previewUrls.current.add(preview);
          const entry: PendingFile = {
            key: replace?.key ?? crypto.randomUUID(), file, preview,
            kind: replace?.kind ?? (/امتحان|exam|final|midterm/i.test(raw.name) ? "past_exam" : kind),
            label: replace?.label ?? raw.name.match(/20\d\d/)?.[0] ?? "",
          };
          if (replace) releasePreview(replace.preview);
          setFiles((current) => replace ? current.map((item) => item.key === replace.key ? entry : item) : [...current, entry]);
        } catch (error) {
          const message = error instanceof Error && error.message === "unsupported_type"
            ? tr("صيغة غير مدعومة. اختار صورة أو PDF.", "Unsupported format. Choose an image or PDF.")
            : tr("تعذّرت قراءة الملف. جرّب صورة JPEG واضحة.", "Could not read this file. Try a clear JPEG.");
          errors.push(raw.name + " · " + message);
        }
      }
    } finally {
      if (alive.current) {
        setFileError(errors.join(" "));
        setPreparing(false);
      }
    }
  }

  /** Returns false when it couldn't be added (full, or the download failed): the student sees why. */
  async function addFromBank(b: BankItem): Promise<boolean> {
    if (filesRef.current >= MAX_FILES) { setFileError(tr(`الحد الأقصى ${MAX_FILES} ملفات.`, `Maximum ${MAX_FILES} files.`)); return false; }
    setBankBusy(b.id);
    try {
      const file = await bankFile(b);
      const k = b.kind ?? "exam";
      filesRef.current += 1;
      setFiles((fs) => [...fs, { key: crypto.randomUUID(), file, kind: k === "exam" ? "past_exam" : k === "notes" ? "notes" : "lecture", label: k === "exam" ? b.year : "" }]);
      setPicked((p) => new Set(p).add(b.id));
      return true;
    } catch {
      setFileError(tr("ماقدرناش نجيب الملف ده من البنك دلوقتي (غالبًا النت). جرّب تاني بعد شوية.", "Couldn't fetch this file from the bank (connection). Try again shortly."));
      return false;
    } finally {
      setBankBusy(null);
    }
  }
  async function addAllFromBank() {
    for (const b of bankItems.filter((x) => !picked.has(x.id)).slice(0, 10)) if (!(await addFromBank(b))) break;
  }

  const update = (key: string, patch: Partial<PendingFile>) => setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  const remove = (key: string) => {
    releasePreview(files.find((file) => file.key === key)?.preview);
    setFiles((current) => current.filter((file) => file.key !== key));
  };

  const placeReady = stage === "university" ? !!uni && !!faculty : true;
  const ready = placeReady && subject.trim().length > 0 && files.length > 0 && sourcesReady && agreed;
  const trackText = stage === "university" ? (uni && faculty ? `${faculty[lang]} — ${uni[lang]}` : "") : track[lang];
  const [step, setStep] = useState(1);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => { stepTitle.current?.focus(); }, [step]);
  const canAdvance = !preparing && !bankBusy && (step === 1 ? placeReady : step === 2 ? !!subject.trim() : files.length > 0 && sourcesReady);

  function submit() {
    if (!ready || step !== 4) return;
    props.onSubmit({
      level,
      track: trackText,
      subject: subject.trim(),
      teacher: teacher.trim(),
      examDate,
      lang: lang,
      out,
      universityId: stage === "university" ? uniId : "",
      facultyId: stage === "university" ? facultyId : "",
      hints,
      files,
    });
  }

  const chooseStage = (s: Stage) => {
    setStage(s);
    setSubject("");
    setTyping(false);
  };

  return (
    <main className="screen stack-lg new-analysis" style={{ maxWidth: 760 }}>
      <header className="topbar">
        <button className="icon-btn" onClick={props.onBack} aria-label={t.back}>
          <IconBack rtl={lang === "ar"} />
        </button>
        <h2 ref={stepTitle} tabIndex={-1} style={{ fontSize: 20 }}>{t.new_analysis} · {step}/4</h2>
        <span style={{ width: 44 }} />
      </header>

      <ol className="flow-steps" aria-label={tr("الخطوات", "Steps")}>
        {[tr("مكانك", "Where"), tr("المادة", "Subject"), tr("ملفاتك", "Material"), tr("راجع وأرسل", "Review and send")].map((x, i) => (
          <li key={i} aria-current={step === i + 1 ? "step" : undefined} className={step > i + 1 ? "done" : step === i + 1 ? "on" : ""}><span>{step > i + 1 ? "✓" : i + 1}</span>{x}</li>
        ))}
      </ol>

      {/* ── 1. where ── */}
      {step === 1 && <section className="stack">
        <h3>{t.step_level}</h3>
        <div className="choice three">
          <button aria-pressed={stage === "thanaweya"} onClick={() => chooseStage("thanaweya")}>
            <b>{t.thanaweya}</b>
            <small>{t.thanaweya_sub}</small>
          </button>
          <button aria-pressed={stage === "azhar"} onClick={() => chooseStage("azhar")}>
            <b>{tr("ثانوية أزهرية", "Azhar secondary")}</b>
            <small>{tr("علمي وأدبي — شرعي وعربي وعلوم", "Science & literary — sharia, Arabic, sciences")}</small>
          </button>
          <button aria-pressed={stage === "university"} onClick={() => chooseStage("university")}>
            <b>{t.university}</b>
            <small>{t.university_sub}</small>
          </button>
        </div>

        {stage === "thanaweya" && (
          <label className="field">
            <span>{t.track}</span>
            <select className="input" value={trackId} onChange={(e) => { setTrackId(e.target.value); setSubject(""); }}>
              {THANAWEYA_TRACKS.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
            </select>
          </label>
        )}
        {stage === "azhar" && (
          <label className="field">
            <span>{tr("الصف والشعبة", "Year & track")}</span>
            <select className="input" value={azTrackId} onChange={(e) => { setAzTrackId(e.target.value); setSubject(""); }}>
              {AZHAR_TRACKS.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
            </select>
          </label>
        )}
        {stage === "university" && (
          <div className="cascade">
            <label className="field">
              <span>📍 {tr("المحافظة (اختياري — بتقصّر القايمة)", "Governorate (optional)")}</span>
              <select className="input" value={gov} onChange={(e) => { setGov(e.target.value); if (e.target.value && uni?.gov !== e.target.value) { setUniId(""); setFacultyId(""); setSubject(""); } }}>
                <option value="">{tr("كل المحافظات", "All governorates")}</option>
                {GOVERNORATES.filter((g) => UNIVERSITIES.some((u) => u.gov === g.id)).map((g) => <option key={g.id} value={g.id}>{g[lang]}</option>)}
              </select>
            </label>
            <label className="field">
              <span><i className="cas-n">1</i> {tr("الجامعة", "University")}</span>
              <select className="input" value={uniId} onChange={(e) => { setUniId(e.target.value); setFacultyId(""); setSubject(""); }}>
                <option value="">{tr("اختار جامعتك", "Choose your university")}</option>
                {UNI_GROUPS.map((g) => {
                  const list = UNIVERSITIES.filter((u) => u.type === g.type && (!gov || u.gov === gov));
                  return list.length ? (
                    <optgroup key={g.type} label={g[lang]}>
                      {list.map((u) => <option key={u.id} value={u.id}>{u[lang]}</option>)}
                    </optgroup>
                  ) : null;
                })}
              </select>
            </label>
            <label className={`field ${uni ? "" : "is-locked"}`}>
              <span><i className="cas-n">2</i> {t.faculty}</span>
              <select className="input" value={facultyId} disabled={!uni} onChange={(e) => { setFacultyId(e.target.value); setSubject(""); setTyping(false); }}>
                <option value="">{uni ? tr("اختار كليتك", "Choose your faculty") : tr("اختار الجامعة الأول", "Choose the university first")}</option>
                {faculties.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
              </select>
            </label>
          </div>
        )}
      </section>}

      {/* ── 2. subject ── */}
      {step === 2 && placeReady && (
        <section className="stack reveal-in">
          <h3>{stage === "university" ? <><i className="cas-n">3</i> {t.subject}</> : t.subject}</h3>
          {subjectOptions.length > 0 && (
            <div className="subject-chips" role="group" aria-label={t.subject}>
              {subjectOptions.map((s) => {
                const label = s[lang];
                const fromBank = bankSubjects.includes(s.ar);
                return (
                  <button key={`${s.en}-${s.ar}`} className="subj-chip" aria-pressed={subject === label} onClick={() => { setSubject(label); setTyping(false); }}>
                    {fromBank && <span aria-hidden>👥 </span>}{label}
                    {s.counted === false && <small> {tr("(خارج المجموع)", "(not counted)")}</small>}
                  </button>
                );
              })}
              <button className="subj-chip ghost" aria-pressed={typing} onClick={() => { setTyping(true); setSubject(""); }}>✍️ {tr("مادة تانية", "Another subject")}</button>
            </div>
          )}
          {(typing || subjectOptions.length === 0) && (
            <input className="input" autoFocus aria-label={t.subject_ph} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t.subject_ph} maxLength={160} />
          )}
          {bankSubjects.length > 0 && <span className="tiny muted">👥 {tr("مواد رفع فيها طلاب من نفس كليتك امتحانات قديمة", "Subjects your faculty-mates shared past papers for")}</span>}

          {subject.trim() && (
            <div className="smart-card stack reveal-in">
              <div className="row between wrap" style={{ gap: 8 }}>
                <b>🧠 {tr("توقّع فهم مادتك", "Tawaqqa understood your subject")}</b>
                <span className="pill brand">{subject}</span>
              </div>
              <span className="small muted">
                {stage === "azhar"
                  ? tr("أسئلة بأسلوب الأزهر: إعراب، استخراج قواعد، شرح نصوص، وأحكام بأدلتها من كتابك.", "Azhar-style questions: i'rab, rules, texts and rulings with evidence from your book.")
                  : guess === "ar"
                    ? tr("المادة دي غالبًا بالعربي — هنكتب كل حاجة بالعربي.", "This subject is usually taught in Arabic.")
                    : tr("المادة دي غالبًا كتابها بالإنجليزي — الامتحان هيبقى بالإنجليزي، فالأسئلة والمصطلحات هتفضل إنجليزي والشرح بالعربي عشان تفهم أسرع.", "This subject is usually in English.")}
              </span>
              <div className="field">
                <span>{t.output_lang}</span>
                <div className="seg wrap-seg" role="group">
                  <button aria-pressed={out === "auto"} onClick={() => setOut("auto")}>✨ {tr("تلقائي", "Auto")}</button>
                  <button aria-pressed={out === "ar"} onClick={() => setOut("ar")}>العربية</button>
                  <button aria-pressed={out === "en"} onClick={() => setOut("en")}>English</button>
                  <button aria-pressed={out === "mixed"} onClick={() => setOut("mixed")}>{tr("مختلط", "Mixed")}</button>
                </div>
                <small className="muted">
                  {out === "auto" ? tr(`تلقائي = هنقرا ملفاتك ونمشي على لغتها (المتوقع: ${autoMeans}).`, "Auto = we follow your files' language.") : out === "mixed" ? tr("مختلط = الأسئلة والمصطلحات بالإنجليزي، والشرح والملاحظات بالعربي.", "Mixed = English questions & terms, Arabic explanations.") : ""}
                </small>
              </div>
              {bankItems.length > 0 && (
                <div className="bank-found">
                  <b>📚 {(() => {
                    const ex = bankItems.filter((b) => (b.kind ?? "exam") === "exam").length;
                    const other = bankItems.length - ex;
                    return lang === "ar"
                      ? `لقينا في مكتبة المادة ${[ex ? `${ex} امتحان قديم` : "", other ? `${other} محاضرة وملف` : ""].filter(Boolean).join(" و")} من دفعتك ودفعات قبلك`
                      : `Found ${bankItems.length} files for this course in the library`;
                  })()}</b>
                  <div className="row wrap" style={{ gap: 8 }}>
                    <button className="btn primary" disabled={!!bankBusy || bankItems.every((b) => picked.has(b.id))} onClick={addAllFromBank}>
                      {bankItems.every((b) => picked.has(b.id)) ? tr("اتضافوا ✓", "Added ✓") : tr("ضيفهم للتحليل", "Add them")}
                    </button>
                    <button className="btn" onClick={() => setBankOpen((o) => !o)}>{bankOpen ? tr("إخفاء", "Hide") : tr("اختار بنفسك", "Pick")}</button>
                  </div>
                  {bankOpen && <BankResults items={bankItems} picked={picked} busyId={bankBusy} onPick={addFromBank} />}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── 3. material ── */}
      {step === 3 && placeReady && subject.trim() && (
        <>
          <section className="stack reveal-in">
            <h3>{t.files_title}</h3>
            <p className="muted small">{t.files_help}</p>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn" style={{ flex: "1 1 140px" }} disabled={preparing} onClick={() => camRef.current?.click()}>
                <IconCamera /> {t.add_camera}
              </button>
              <button className="btn" style={{ flex: "1 1 140px" }} disabled={preparing} onClick={() => pickRef.current?.click()}>
                <IconUpload /> {t.add_files}
              </button>
              <button className="btn" style={{ flex: "1 1 140px" }} aria-pressed={recOpen} onClick={() => setRecOpen((o) => !o)}>
                🎙️ {tr("محاضرة صوتية", "Audio lecture")}
              </button>
            </div>
            {recOpen && (
              <div className="card">
                <LectureRecorder
                  compact
                  subject={subject}
                  level={level}
                  track={trackText}
                  mode={out === "auto" ? (guess === "ar" ? "ar" : lang === "ar" ? "mixed" : "en") : out}
                  onDone={(r) => {
                    setFiles((fs) => [...fs, { key: crypto.randomUUID(), file: lectureAsFile(r), kind: "lecture", label: "" }]);
                    setRecOpen(false);
                  }}
                />
              </div>
            )}
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files, "lecture"); e.target.value = ""; }} />
            <input ref={pickRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { addFiles(e.target.files, "lecture"); e.target.value = ""; }} />

            {duplicateCheck?.files === files && duplicateCheck.groups.map((group) => <div className="card stack" key={group[0]}>
              <b>{tr("الملفات دي محتواها متطابق. اختار النسخة المرجعية.", "These files are identical. Choose the reference copy.")}</b>
              {group.map((key) => {
                const source = files.find((file) => file.key === key)!;
                return <button className="btn" key={key} onClick={() => {
                  const others = new Set(group.filter((id) => id !== key));
                  files.filter((file) => others.has(file.key)).forEach((file) => releasePreview(file.preview));
                  setFiles((current) => current.filter((file) => !others.has(file.key)));
                }}>{source.file.name} · {source.kind === "past_exam" ? t.kind_past_exam : source.kind === "notes" ? t.kind_notes : t.kind_lecture}</button>;
              })}
            </div>)}
            {duplicateCheck?.error && <p role="alert">{tr("تعذّرت مقارنة الملفات المتساوية في الحجم.", "Could not compare the equal-sized files.")} <button className="btn" onClick={() => setRetryCheck((value) => value + 1)}>{tr("أعد المقارنة", "Retry comparison")}</button></p>}
            {fileError && <p role="alert" className="error">{fileError}</p>}
            {preparing && <p role="status">{tr("بنجهّز الملف للمعاينة…", "Preparing your file…")}</p>}
            {files.map((f) => (
              <div className="file-row" key={f.key}>
                <div className="thumb" style={f.preview ? { backgroundImage: `url(${f.preview})` } : undefined}>{f.preview ? "" : f.file.type === "text/plain" ? "🎙️" : "PDF"}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="name">{f.file.name}</div>
                  {f.preview && <details className="photo-review">
                    <summary>{tr("راجع وضوح الصفحة", "Check page quality")}</summary>
                    <img src={f.preview} alt={f.file.name} />
                    <p>{tr("كبّر الصفحة وتأكد إن أصغر سطر مقروء والأطراف ظاهرة.", "Inspect the smallest text and check that all edges are visible.")}</p>
                    <label>{tr("استبدل الصورة", "Replace photo")}
                      <input type="file" accept="image/*" disabled={preparing} onChange={(event) => {
                        void addFiles(event.target.files, f.kind, f);
                        event.target.value = "";
                      }} />
                    </label>
                  </details>}
                  <div className="controls">
                    <select value={f.kind} onChange={(e) => update(f.key, { kind: e.target.value as FileKind })} aria-label={t.files_title}>
                      <option value="lecture">{t.kind_lecture}</option>
                      <option value="past_exam">{t.kind_past_exam}</option>
                      <option value="notes">{t.kind_notes}</option>
                    </select>
                    {f.kind === "past_exam" && (
                      <input aria-label={t.year_ph} value={f.label} onChange={(e) => update(f.key, { label: e.target.value.slice(0, 60) })} placeholder={t.year_ph} inputMode="numeric" />
                    )}
                  </div>
                </div>
                <button className="link-btn" disabled={preparing} onClick={() => remove(f.key)}>{t.remove}</button>
              </div>
            ))}
          </section>

        </>
      )}

      {step === 4 && (
        <>
          <section className="card stack">
            <h3>{tr("راجع التحليل قبل الإرسال", "Review before sending")}</h3>
            <b dir="auto">{subject} · {trackText}</b>
            <ul>{files.map(({ key, file, kind }) => <li key={key} dir="auto">{file.name} · {kind === "past_exam" ? t.kind_past_exam : kind === "notes" ? t.kind_notes : t.kind_lecture}</li>)}</ul>
          </section>
          <section className="stack">
            <label className="field">
              <span>{t.teacher}</span>
              <input className="input" value={teacher} onChange={(e) => setTeacher(e.target.value)} maxLength={120} />
              <small className="muted">{t.teacher_ph}</small>
            </label>
            <label className="field">
              <span>{t.exam_date}</span>
              <input className="input" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
            </label>
            <label className="field">
              <span>{t.hints}</span>
              <textarea className="input" value={hints} onChange={(e) => setHints(e.target.value)} placeholder={t.hints_ph} maxLength={4000} />
            </label>
          </section>

          <label className="check">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{t.integrity}</span>
          </label>
        </>
      )}

      {props.error && <div className="error" role="alert">{props.error}</div>}

      <div className="row wrap guided-intake-actions">
        {step > 1 && <button className="btn" type="button" disabled={preparing || !!bankBusy} onClick={() => { setAgreed(false); setStep((current) => current - 1); }}>{tr("رجوع خطوة", "Previous step")}</button>}
        {step === 4
          ? <button className="btn primary" type="button" disabled={!ready} onClick={submit}>{t.analyze}</button>
          : <button className="btn primary" type="button" disabled={!canAdvance} onClick={() => setStep((current) => current + 1)}>
              {step === 1 ? tr("اختار المادة", "Choose the subject") : step === 2 ? tr("جهّز الملفات", "Prepare your files") : tr("راجع الملفات", "Review files")}
            </button>}
      </div>
    </main>
  );
}
