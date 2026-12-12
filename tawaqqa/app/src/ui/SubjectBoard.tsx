import { arCount } from "../lib/arCount";
import { useState } from "react";
import type { Subject } from "../lib/library";
import type { Tab } from "../screens/Result";
import { useT } from "./context";
import "./subject-board.css";

/**
 * «📚 لوحة موادك» — every subject as one tile, today's priority first: expected mark /100 against the
 * goal, days to the exam, and how many lectures and past exams it holds. Tap = that subject's path below.
 */
export function SubjectBoard({ subjects, focus, onFocus, colorOf }: { subjects: Subject[]; focus: string; onFocus: (key: string) => void; colorOf: (s: Subject) => string }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const top = subjects.find((s) => s.priority >= 0)?.key;
  return (
    <section className="sb" aria-label={tr("موادك", "Your subjects")}>
      <div className="sb-head">
        <h2>📚 {tr(`موادك (${subjects.length})`, `Your subjects (${subjects.length})`)}</h2>
        <small>{tr("مترتبة حسب الأولوية النهارده", "Ordered by today's priority")}</small>
      </div>
      <div className="sb-row" role="tablist">
        {subjects.map((s) => {
          const met = s.goal !== null && s.now >= s.goal;
          return (
            <button key={s.key} type="button" role="tab" aria-selected={s.key === focus} className="sb-tile" style={{ ["--c" as string]: colorOf(s) }} onClick={() => onFocus(s.key)}>
              {s.key === top && subjects.length > 1 && <span className="sb-hot">🔥 {tr("ابدأ بيها النهارده", "Start here today")}</span>}
              <b className="sb-name" dir="auto">{s.name}</b>
              <span className="sb-mark"><bdi dir="ltr"><strong>{s.now}</strong>/100</bdi>{s.goal !== null && <small>{met ? tr(" · 🎯 وصلت", " · 🎯 met") : tr(` · فاضل ${s.goal - s.now}`, ` · ${s.goal - s.now} to go`)}</small>}</span>
              <span className="sb-meter" aria-hidden><i style={{ width: `${s.now}%` }} />{s.goal !== null && <em style={{ insetInlineStart: `${s.goal}%` }} />}</span>
              <span className="sb-meta">
                <span>{s.days !== null ? (s.days === 0 ? tr("⏳ النهارده!", "⏳ today!") : tr(`⏳ ${arCount(s.days, "day")}`, `⏳ ${s.days}d`)) : s.priority < 0 ? tr("✅ خلص", "✅ done") : tr("📅 من غير ميعاد", "📅 no date")}</span>
                <span>🎙️ {s.lectures.length}</span>
                <span>📝 {s.papers.length}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

type Shelf = "lectures" | "papers" | "files";

/**
 * «📚 رف المادة» — everything the student uploaded for ONE subject, organised: lectures numbered in order
 * (with how often the doctor said «مهم»), past exams with their solved questions, other files —
 * plus one button to add more to THIS subject (it joins, never duplicates).
 */
export function SubjectShelf({ subject, onOpen, onAdd }: { subject: Subject; onOpen: (id: string, tab: Tab) => void; onAdd: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const counts: Record<Shelf, number> = { lectures: subject.lectures.length, papers: subject.papers.length, files: subject.files.length };
  const [shelf, setShelf] = useState<Shelf>(counts.lectures ? "lectures" : counts.papers ? "papers" : counts.files ? "files" : "lectures");
  const [all, setAll] = useState(false);
  const TABS: { id: Shelf; icon: string; ar: string; en: string }[] = [
    { id: "lectures", icon: "🎙️", ar: "المحاضرات", en: "Lectures" },
    { id: "papers", icon: "📝", ar: "الامتحانات", en: "Past exams" },
    { id: "files", icon: "📄", ar: "ملفات تانية", en: "Other files" },
  ];
  const rows =
    shelf === "lectures" ? subject.lectures.map((l) => ({ key: l.key, n: `${l.n}`, title: l.title, sub: [l.tab === "lectures" ? tr("ملخص + شرح + أسئلة", "Notes + quiz") : tr("من ملفاتك", "From your files"), l.doctor ? tr(`⭐ الدكتور قال مهم ×${l.doctor}`, `⭐ stressed ×${l.doctor}`) : ""].filter(Boolean).join(" · "), go: () => onOpen(l.from, l.tab) }))
    : shelf === "papers" ? subject.papers.map((p, i) => ({ key: p.key, n: `${i + 1}`, title: p.label || tr(`امتحان ${i + 1}`, `Paper ${i + 1}`), sub: tr(`${p.questions} سؤال${p.solved ? ` · ${p.solved} محلول ✅` : ""}`, `${p.questions} questions${p.solved ? ` · ${p.solved} solved ✅` : ""}`), go: () => onOpen(p.from, "papers") }))
    : subject.files.map((f, i) => ({ key: f.key, n: `${i + 1}`, title: f.title, sub: KIND[f.kind]?.[lang === "ar" ? 0 : 1] ?? "", go: () => onOpen(f.from, "files") }));
  const shown = all ? rows : rows.slice(0, 4);
  const empty = shelf === "lectures" ? tr("لسه مفيش محاضرات للمادة دي — ارفع أول محاضرة (PDF، صور أو تسجيل) وهتتلخص وتتربط بالدروس.", "No lectures yet — add the first one.")
    : shelf === "papers" ? tr("ارفع امتحانات السنين اللي فاتت — بتتحل سؤال سؤال، وكل ما تزيد نكتشف اللي بيتكرر أدق.", "Add past papers — each gets solved, and repeats get sharper.")
    : tr("كتاب، ملزمة، مذكرة أو حلول — كله بيتجمع هنا.", "Book, notes or solutions — all gather here.");
  return (
    <section className="ss" aria-label={tr(`رف ${subject.name}`, `${subject.name} shelf`)}>
      <div className="ss-head">
        <h2>🗂️ {tr(`رف «${subject.name}»`, `“${subject.name}” shelf`)}</h2>
        {subject.versions.length > 1 && <small>{tr(`متجمّع من ${subject.versions.length} رفعات في مكان واحد`, `Gathered from ${subject.versions.length} uploads`)}</small>}
      </div>
      <div className="ss-tabs" role="tablist">
        {TABS.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={shelf === x.id} onClick={() => { setShelf(x.id); setAll(false); }}>
            <span aria-hidden>{x.icon}</span> {lang === "ar" ? x.ar : x.en} <b>{counts[x.id]}</b>
          </button>
        ))}
      </div>
      {rows.length ? (
        <ol className="ss-list">
          {shown.map((r) => (
            <li key={r.key}>
              <button type="button" onClick={r.go}>
                <span className="ss-n" aria-hidden>{r.n}</span>
                <span className="ss-t"><b dir="auto">{r.title}</b>{r.sub && <small>{r.sub}</small>}</span>
                <span className="ss-go" aria-hidden>{lang === "ar" ? "←" : "→"}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : <p className="ss-empty">{empty}</p>}
      {rows.length > 4 && <button type="button" className="link-btn small" onClick={() => setAll(!all)}>{all ? tr("أقل", "Less") : tr(`شوف الكل (${rows.length})`, `See all (${rows.length})`)}</button>}
      <button type="button" className="ss-add" onClick={onAdd}>
        ➕ {shelf === "papers" ? tr(`ضيف امتحان لـ«${subject.name}»`, `Add a past exam to “${subject.name}”`) : shelf === "files" ? tr(`ضيف ملف لـ«${subject.name}»`, `Add a file to “${subject.name}”`) : tr(`ضيف محاضرة لـ«${subject.name}»`, `Add a lecture to “${subject.name}”`)}
        <small>{tr("بتتضاف للمادة نفسها — من غير تكرار، وتقدّمك محفوظ", "Joins this subject — no duplicates, progress kept")}</small>
      </button>
    </section>
  );
}

const KIND: Record<string, [string, string]> = {
  book: ["📘 كتاب", "📘 Book"],
  notes: ["📒 ملزمة / مذكرة", "📒 Notes"],
  solutions: ["✅ حلول", "✅ Solutions"],
  other: ["📄 ملف", "📄 File"],
};
