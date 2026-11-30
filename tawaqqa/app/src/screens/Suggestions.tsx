import { useEffect, useState } from "react";
import { listSuggestions, postSuggestion, voteSuggestion, ApiError, type SuggestionItem } from "../lib/api";
import { useT } from "../ui/context";

/**
 * «صوتك بيفرق» — students and parents suggest features and vote; statuses show what we
 * are building. Works without an account (landing page) and inside the app.
 */
export function SuggestionsBoard({ compact = false, defaultName = "", defaultRole }: { compact?: boolean; defaultName?: string; defaultRole?: SuggestionItem["role"] }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [items, setItems] = useState<SuggestionItem[]>([]);
  const [sort, setSort] = useState<"top" | "new">("top");
  const [open, setOpen] = useState(!compact);
  const [name, setName] = useState(defaultName);
  const [role, setRole] = useState<SuggestionItem["role"]>(defaultRole ?? "student");
  const [category, setCategory] = useState<SuggestionItem["category"]>("feature");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => listSuggestions(sort).then(setItems).catch(() => {});
  useEffect(() => {
    load();
  }, [sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const roles: [SuggestionItem["role"], string][] = [["student", tr("طالب", "Student")], ["parent", tr("ولي أمر", "Parent")], ["teacher", tr("مدرس", "Teacher")], ["other", tr("حد تاني", "Other")]];
  const cats: [SuggestionItem["category"], string][] = [["feature", tr("ميزة جديدة", "New feature")], ["tool", tr("أداة مذاكرة", "Study tool")], ["content", tr("مادة / منهج", "Subject / syllabus")], ["bug", tr("مشكلة", "Problem")], ["other", tr("حاجة تانية", "Other")]];
  const statusLabel: Record<SuggestionItem["status"], string> = { new: tr("جديد", "New"), reviewing: tr("بندرسه", "Reviewing"), planned: tr("هيتعمل قريب", "Planned"), done: tr("اتعمل ✓", "Done ✓"), declined: tr("مش دلوقتي", "Not now") };
  const roleLabel = Object.fromEntries(roles);

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      const item = await postSuggestion({ author_name: name.trim(), role, category, title: title.trim(), body: body.trim() });
      setItems((xs) => [item, ...xs]);
      setTitle("");
      setBody("");
      setMsg({ ok: true, text: tr("شكرًا 💜 اقتراحك اتنشر، وكل ما ناس أكتر تصوّتله بيطلع لفوق في الأولوية.", "Thank you 💜 Your idea is live — the more votes, the higher it goes.") });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setMsg({ ok: false, text: code === "rate_limited" ? tr("استنى شوية قبل اقتراح جديد.", "Please wait a bit.") : code === "no_links" ? tr("من غير لينكات لو سمحت.", "No links please.") : tr("ما اتبعتش، جرّب تاني.", "Not sent, try again.") });
    } finally {
      setBusy(false);
    }
  }

  async function vote(id: string) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, voted: !x.voted, votes: x.votes + (x.voted ? -1 : 1) } : x)));
    try {
      const r = await voteSuggestion(id);
      setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...r } : x)));
    } catch {
      load();
    }
  }

  const shown = compact ? items.slice(0, 4) : items;
  const counts = { planned: items.filter((i) => i.status === "planned").length, done: items.filter((i) => i.status === "done").length };

  return (
    <div className="sugg stack-lg">
      <div className="sugg-head">
        <div>
          <span className="pill brand">💡 {tr("صوتك بيفرق", "Your voice matters")}</span>
          <h2 className="sugg-title">{tr("اقترح على توقّع.. وإحنا بنعمل", "Suggest it — we build it")}</h2>
          <p className="muted">{tr("أي فكرة تساعدك في المذاكرة، أو ملاحظة كولي أمر، اكتبها هنا. الاقتراحات اللي بتاخد أصوات أكتر بتتنفذ الأول.", "Any idea that helps you study, or feedback as a parent — post it. The most-voted ideas get built first.")}</p>
        </div>
        <div className="sugg-stats">
          <div><b>{items.length}</b><span>{tr("اقتراح", "ideas")}</span></div>
          <div><b>{counts.planned}</b><span>{tr("هيتعمل قريب", "planned")}</span></div>
          <div><b>{counts.done}</b><span>{tr("اتعمل", "shipped")}</span></div>
        </div>
      </div>

      {!open ? (
        <button className="btn primary sugg-open" onClick={() => setOpen(true)}>💡 {tr("اكتب اقتراحك", "Write a suggestion")}</button>
      ) : (
        <section className="card stack sugg-form">
          <div className="row wrap" style={{ gap: 6 }}>
            {roles.map(([r, l]) => (
              <button key={r} className={role === r ? "pill brand" : "pill"} style={{ border: 0, cursor: "pointer" }} onClick={() => setRole(r)}>{l}</button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <input className="input" style={{ flex: "1 1 160px" }} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={tr("اسمك (الأول بس هيظهر)", "Your name (first name shown)")} />
            <select className="input" style={{ flex: "1 1 160px" }} value={category} onChange={(e) => setCategory(e.target.value as SuggestionItem["category"])}>
              {cats.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
            </select>
          </div>
          <input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={tr("الاقتراح في سطر، مثلًا: «عايز امتحانات قديمة لكلية الحقوق جاهزة»", "Your idea in one line")} />
          <textarea className="input" value={body} maxLength={1500} onChange={(e) => setBody(e.target.value)} placeholder={tr("تفاصيل (اختياري)", "Details (optional)")} />
          {msg && <div className={msg.ok ? "banner" : "error"} role="status">{msg.text}</div>}
          <button className="btn primary" disabled={busy || !name.trim() || title.trim().length < 4} onClick={submit}>{tr("انشر الاقتراح", "Post suggestion")}</button>
        </section>
      )}

      <div className="row between wrap">
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={sort === "top"} onClick={() => setSort("top")}>{tr("الأكتر تصويتًا", "Top")}</button>
          <button role="tab" aria-selected={sort === "new"} onClick={() => setSort("new")}>{tr("الأحدث", "Newest")}</button>
        </div>
      </div>

      <div className="sugg-list">
        {shown.length === 0 && <p className="muted">{tr("كن أول واحد يقترح 🙌", "Be the first to suggest 🙌")}</p>}
        {shown.map((s) => (
          <article key={s.id} className={`card sugg-item st-${s.status}`}>
            <button className={`vote ${s.voted ? "on" : ""}`} onClick={() => vote(s.id)} aria-pressed={s.voted} aria-label={tr("صوّت", "Vote")}>
              <span aria-hidden>▲</span>
              <b>{s.votes}</b>
            </button>
            <div className="stack" style={{ gap: 4, minWidth: 0 }}>
              <div className="row wrap" style={{ gap: 6 }}>
                <span className={`status-chip st-${s.status}`}>{statusLabel[s.status]}</span>
                <span className="muted tiny">{s.author_name} · {roleLabel[s.role]}</span>
              </div>
              <b className="sugg-item-title">{s.title}</b>
              {s.body && !compact && <p className="small muted" style={{ whiteSpace: "pre-wrap" }}>{s.body}</p>}
              {s.admin_reply && <div className="answer small"><b>{tr("رد فريق توقّع: ", "Tawaqqa team: ")}</b>{s.admin_reply}</div>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function Suggestions(props: { name: string }) {
  return (
    <main className="screen wide">
      <SuggestionsBoard defaultName={props.name} />
    </main>
  );
}
