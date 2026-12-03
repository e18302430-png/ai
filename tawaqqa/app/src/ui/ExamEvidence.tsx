import { useState } from "react";
import type { AnalysisResult } from "../lib/types";
import { qTypeLabel } from "../lib/i18n";
import { FREE_TOPICS } from "../lib/paywall";
import { useT } from "./context";

export function ExamEvidence({ result, paid, review }: { result: AnalysisResult; paid: boolean; review: (id: string) => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const key = "tawaqqa.evidence.paper:" + result.id;
  const papers = result.examPapers ?? [];
  const [index, setIndex] = useState(() => {
    try {
      const saved = Number(sessionStorage.getItem(key));
      return Number.isInteger(saved) && saved >= 0 && saved < papers.length ? saved : 0;
    } catch { return 0; }
  });
  const visible = paid ? result.topics : result.topics.slice(0, FREE_TOPICS);
  const ids = new Set(visible.map((topic) => topic.id));
  const uncovered = visible.filter((topic) => topic.exams_seen > 0 && topic.times_asked === 0);
  const paper = papers[index];
  if (!paper && !uncovered.length) return null;
  const questions = paper?.questions.filter((question) => question.topic_ids.some((id) => ids.has(id))) ?? [];
  const known = questions.filter((question) => question.marks !== null);
  const ranks = new Map(paper?.withoutPaper.map((topic) => [topic.id, topic.rank]));
  const shortlist = new Set(paper?.withoutPaper.filter((topic) => topic.rank <= 3).map((topic) => topic.id));
  const hits = questions.filter((question) => question.topic_ids.some((id) => shortlist.has(id)));
  return <details className="card stack">
    <summary>{tr("راجع أدلة ترتيب المنهج", "Inspect the evidence behind the ranking")}</summary>
    {paper && <>
      <label className="field">{tr("اختار ورقة للمراجعة", "Choose a paper to inspect")}
        <select className="input" value={index} onChange={(event) => {
          const selected = Number(event.target.value);
          setIndex(selected);
          try { sessionStorage.setItem(key, String(selected)); } catch { /* The selection remains in memory. */ }
        }}>
          {papers.map((item, i) => <option key={i} value={i}>{item.label || tr("ورقة", "Paper")} · {i + 1}</option>)}
        </select>
      </label>
      <p>{tr(`في الموضوعات المعروضة: ${questions.length} سؤال، مجموع الدرجات المقروءة ${known.reduce((sum, q) => sum + (q.marks ?? 0), 0)}، و${questions.length - known.length} سؤال درجته غير معروفة.`,
        `Visible topics: ${questions.length} questions, ${known.reduce((sum, q) => sum + (q.marks ?? 0), 0)} known marks, ${questions.length - known.length} questions with unknown marks.`)}</p>
      <ol>{questions.map((q, position) => <li key={position}>{q.summary} · {qTypeLabel[lang][q.type]} · {q.marks ?? tr("درجة غير معروفة", "Unknown marks")}</li>)}</ol>
      {!!ranks.size && <details>
        <summary>{tr("إيه اللي يتغيّر لو استبعدنا الورقة دي؟", "How does the ranking change without this paper?")}</summary>
        <p>{tr(`بعد استبعاد الورقة من حساب التكرار والدرجات، أول ٣ موضوعات تغطي ${hits.length} من ${questions.length} سؤال ظاهر فيها. المقارنة تستخدم نفس فهرس المنهج.`,
          `With this paper excluded from scoring, the top three topics cover ${hits.length} of its ${questions.length} visible questions. Both rankings use the same syllabus index.`)}</p>
        <ol>{visible.map((topic, i) => <li key={topic.id}>{topic.name} · {tr("ترتيبه بكل الأوراق", "Rank with all papers")} {i + 1} · {tr("بعد الاستبعاد", "Without this paper")} {ranks.get(topic.id)}</li>)}</ol>
      </details>}
    </>}
    {!!uncovered.length && <section className="stack"><h3>{tr("موضوعات في المقرر لم تظهر في الأوراق المرفوعة", "Syllabus topics absent from the uploaded papers")}</h3>
      {uncovered.map((topic) => <button key={topic.id} className="btn" onClick={() => review(topic.id)}>{topic.name}</button>)}
    </section>}
  </details>;
}
