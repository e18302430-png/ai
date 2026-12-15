import { useCallback, useEffect, useState, type FormEvent } from "react";
import { accountLabel } from "../lib/phoneLogin";
import { adminErrorText } from "../lib/adminText";
import { sameMonth } from "../lib/adminPulse";
import { AdminStudents, Broadcast, LeakTrace, MessageStudent } from "./AdminStudents";
import { adminApi, adminTestEmail, serviceStatus, type Services } from "../lib/api";
import { admin, type Feedback, type Payment, type ProfileLite, type Ticket } from "../lib/cloudData";
import { planName, planUntil, waLink } from "../lib/config";
import { useT } from "../ui/context";
import { TicketChat, TicketClock, TicketTracker } from "../ui/TicketChat";
import { quoteAnswer, quoteAsk, appealedAs, expiredOf, firstReplyMinutes, fromTeam, isAppeal, slaDeadline, studentSawReply, ticketStep, ticketThread } from "../lib/ticketThread";
import { AdminGrowth, AdminTeam, AdminToday, PaymentNumbers, type AdminSection } from "./AdminHome";
import { AdminRoomPanel } from "./AdminRoomPanel";

/**
 * Lightweight admin: payments (approve/reject), support tickets (reply/close),
 * and student feedback (approve as testimonials). Access is enforced by RLS (role = 'admin').
 */

type Group = "يومي" | "النمو" | "الإعداد";
const SECTIONS: { id: AdminSection; icon: string; label: string; hint: string; group: Group }[] = [
  { id: "today", icon: "🏠", label: "النهارده", hint: "اللي مستنيك · الإيصالات · مين أونلاين", group: "يومي" },
  { id: "money", icon: "💰", label: "الفلوس", hint: "كل المدفوعات وصور الإيصالات · أرقام التحويل", group: "يومي" },
  { id: "support", icon: "🎧", label: "الدعم", hint: "رسايل الطلاب · الاقتراحات · التقييمات", group: "يومي" },
  { id: "students", icon: "👥", label: "الطلاب", hint: "كل طالب: رحلته، أجهزته، مشاكله", group: "يومي" },
  { id: "growth", icon: "📈", label: "النمو", hint: "الطلاب جايين منين وبيقفوا فين", group: "النمو" },
  { id: "team", icon: "🤖", label: "الموظفين", hint: "موظف المتابعة والاشتراكات والدعم · الأوتوماتيك", group: "النمو" },
  { id: "reach", icon: "📣", label: "التواصل", hint: "إعلان لكل الطلاب · تيليجرام", group: "النمو" },
  { id: "room", icon: "💬", label: "أوضة الدفعة", hint: "الأوض · الأسئلة · البلاغات", group: "النمو" },
  { id: "content", icon: "📚", label: "المحتوى", hint: "بنك الامتحانات · مركز المعرفة", group: "الإعداد" },
  { id: "safety", icon: "🛡️", label: "الإعداد والأمان", hint: "الربط · المشرفين · تتبّع تسريب", group: "الإعداد" },
];
const GROUPS: Group[] = ["يومي", "النمو", "الإعداد"];
const GROUP_LABEL: Record<Group, string> = { يومي: "شغل كل يوم", النمو: "النمو والفريق", الإعداد: "الإعداد" };
/** The bottom bar on phones: the 4 daily places + «المزيد». */
const DOCK: AdminSection[] = ["today", "money", "support", "students"];
const fromHash = (): AdminSection => {
  const h = location.hash.replace("#", "") as AdminSection;
  return SECTIONS.some((x) => x.id === h) ? h : "today";
};

export function Admin({ name, onStudent, onSignOut }: { name?: string; onStudent?: () => void; onSignOut?: () => void } = {}) {
  const [section, setSection] = useState<AdminSection>(fromHash);
  const [more, setMore] = useState(false);
  const [badges, setBadges] = useState<Partial<Record<AdminSection, number>>>({});
  useEffect(() => {
    adminApi.overview().then((o) => setBadges({ today: (o.stats?.pending ?? 0) + (o.stats?.openTickets ?? 0), money: o.stats?.pending ?? 0, support: o.stats?.openTickets ?? 0 })).catch(() => {});
  }, [section]);
  // The section lives in the URL (#money): refresh and shared links land in the same place.
  useEffect(() => {
    const on = () => setSection(fromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = (s: AdminSection) => {
    setMore(false);
    // replaceState keeping the app's own history step: refresh lands here, «رجوع» still leaves the panel.
    history.replaceState(history.state, "", `${location.pathname}${location.search}#${s}`);
    setSection(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const cur = SECTIONS.find((x) => x.id === section)!;
  const item = (x: (typeof SECTIONS)[number]) => (
    <button key={x.id} aria-current={section === x.id ? "page" : undefined} onClick={() => go(x.id)}>
      <span aria-hidden>{x.icon}</span><b>{x.label}</b>
      {!!badges[x.id] && <em>{badges[x.id]}</em>}
    </button>
  );
  return (
    <main className="screen wide adm adm2">
      <aside className="adm-side" aria-label="أقسام الإدارة">
        <div className="adm-brand">🎛️ <b>إدارة توقّع</b>{name && <small>{name} · أدمن</small>}</div>
        {GROUPS.map((g) => (
          <nav key={g} className="adm-group">
            <small>{GROUP_LABEL[g]}</small>
            {SECTIONS.filter((x) => x.group === g).map(item)}
          </nav>
        ))}
        <AccountSwitch onStudent={onStudent} onSignOut={onSignOut} />
      </aside>

      <section className="adm-main">
        <header className="adm-head">
          <span className="adm-crumb">🎛️ إدارة توقّع · {GROUP_LABEL[cur.group]}</span>
          <h2>{cur.icon} {cur.label}</h2>
          <small>{cur.hint}</small>
        </header>
        <div className="adm-body stack-lg">
          {section === "today" && <AdminToday go={go} pending={<Payments inbox />} />}
          {section === "money" && <><Payments /><PaymentNumbers /></>}
          {section === "students" && <AdminStudents />}
          {section === "support" && <><Tickets /><SubTitle>💡 اقتراحات الطلاب</SubTitle><SuggestionsAdmin /><SubTitle>⭐ آراء الطلاب</SubTitle><FeedbackTab /></>}
          {section === "growth" && <AdminGrowth go={go} />}
          {section === "team" && <AdminTeam go={go} />}
          {/* AdminRoomPanel already shows the reports card (and the «run 0031» card): once, not twice. */}
          {section === "room" && <AdminRoomPanel />}
          {section === "reach" && <><Broadcast /><TelegramAdmin /><WhatsAppAdmin /></>}
          {section === "content" && <><BankAdmin /><KnowledgeCenter /></>}
          {section === "safety" && <><SetupStatus /><div className="row wrap" style={{ gap: 8 }}><TestEmailButton /><AiSelfTest /></div><AdminsTab /><SubTitle>🕵️ تتبّع تسريب</SubTitle><LeakTrace /></>}
        </div>
      </section>

      <nav className="adm-dock" aria-label="الأقسام الأساسية">
        {SECTIONS.filter((x) => DOCK.includes(x.id)).map(item)}
        <button aria-current={!DOCK.includes(section) ? "page" : undefined} aria-expanded={more} onClick={() => setMore((m) => !m)}>
          <span aria-hidden>☰</span><b>المزيد</b>
        </button>
      </nav>
      {more && (
        <div className="adm-sheet" role="dialog" aria-label="كل الأقسام" onClick={() => setMore(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            {GROUPS.map((g) => (
              <nav key={g} className="adm-group">
                <small>{GROUP_LABEL[g]}</small>
                <div className="adm-sheet-grid">
                  {SECTIONS.filter((x) => x.group === g).map((x) => (
                    <button key={x.id} aria-current={section === x.id ? "page" : undefined} onClick={() => go(x.id)}>
                      <span aria-hidden>{x.icon}</span><b>{x.label}</b><small>{x.hint}</small>
                      {!!badges[x.id] && <em>{badges[x.id]}</em>}
                    </button>
                  ))}
                </div>
              </nav>
            ))}
            <AccountSwitch onStudent={onStudent} onSignOut={onSignOut} />
          </div>
        </div>
      )}
    </main>
  );
}

/** The admin desk is separate from the personal account: open it on purpose, sign out from here. */
function AccountSwitch({ onStudent, onSignOut }: { onStudent?: () => void; onSignOut?: () => void }) {
  if (!onStudent && !onSignOut) return null;
  return (
    <div className="adm-account">
      {onStudent && <button onClick={onStudent}><span aria-hidden>👤</span><b>حسابي الشخصي (كطالب)</b></button>}
      {onSignOut && <button onClick={onSignOut}><span aria-hidden>🚪</span><b>تسجيل الخروج</b></button>}
    </div>
  );
}

const SubTitle = ({ children }: { children: React.ReactNode }) => <h3 className="adm-sub">{children}</h3>;

function usePeople(ids: string[]) {
  const [people, setPeople] = useState<Record<string, ProfileLite>>({});
  const key = [...new Set(ids)].sort().join(",");
  useEffect(() => {
    admin.profiles(key ? key.split(",") : []).then(setPeople).catch(() => {});
  }, [key]);
  return people;
}

const fmt = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
const wa = (p?: ProfileLite) => p?.whatsapp?.replace("+", "") ?? "";

/** All payments; with `inbox`, only the ones waiting for you (for «🏠 النهارده»), nothing at all when none wait. */
function Payments({ inbox = false }: { inbox?: boolean }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [rows, setRows] = useState<Payment[]>([]);
  const [month, setMonth] = useState<Payment[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const people = usePeople(rows.map((r) => r.user_id));

  const load = useCallback(async () => {
    try {
      setErr(null);
      setRows(await admin.payments(filter));
      if (inbox) return;
      // This month = same month AND year (it used to count last December into this December).
      setMonth((await admin.payments("approved")).filter((p) => sameMonth(p.reviewed_at)));
    } catch (e) {
      setErr(adminErrorText(e));
    }
  }, [filter, inbox]);
  useEffect(() => {
    load();
  }, [load]);

  if (inbox) {
    // A failed load must say so: «الإيصالات تحت 👇» with nothing under it looked like «no payments».
    if (err) return <section className="ah-card"><h3>💰 تحويلات مستنية تأكيدك</h3><div className="error small">{err} <button className="link-btn" onClick={() => void load()}>جرّب تاني ↻</button></div></section>;
    if (!rows.length) return null;
    return (
      <section className="ah-card">
        <h3>💰 تحويلات مستنية تأكيدك ({rows.length})</h3>
        <p className="muted small" style={{ marginTop: -4 }}>بُص على صورة الإيصال، واتأكد إن الفلوس وصلت محفظتك، وبعدين فعّل.</p>
        <div className="admin-grid">{rows.map((p) => <PaymentCard key={p.id} p={p} who={people[p.user_id]} onDone={load} />)}</div>
      </section>
    );
  }

  const revenue = month.reduce((a, p) => a + p.amount_egp, 0);
  const pendingCount = filter === "pending" ? rows.length : null;

  return (
    <div className="stack-lg">
      <div className="stat-row">
        <div className="stat a"><span className="val">{revenue.toLocaleString()} {tr("ج", "EGP")}</span><span className="lbl">{tr("إيراد الشهر (اتأكد)", "Revenue this month")}</span></div>
        <div className="stat b"><span className="val">{month.length}</span><span className="lbl">{tr("اشتراكات الشهر", "Subscriptions this month")}</span></div>
        {pendingCount !== null && <div className="stat d"><span className="val">{pendingCount}</span><span className="lbl">{tr("مستني مراجعة", "Awaiting review")}</span></div>}
      </div>
      <div className="seg" role="group">
        {(["pending", "approved", "rejected", "all"] as const).map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {{ pending: tr("مستني", "Pending"), approved: tr("اتفعّل", "Approved"), rejected: tr("مرفوض", "Rejected"), all: tr("الكل", "All") }[f]}
          </button>
        ))}
      </div>
      {err && <div className="error" role="alert">{err}</div>}
      {rows.length === 0 && <p className="muted">{tr("مفيش حاجة هنا.", "Nothing here.")}</p>}
      <div className="admin-grid">
        {rows.map((p) => (
          <PaymentCard key={p.id} p={p} who={people[p.user_id]} onDone={load} />
        ))}
      </div>
    </div>
  );
}

function PaymentCard({ p, who, onDone }: { p: Payment; who?: ProfileLite; onDone: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      onDone();
    } catch (e) {
      setErr(adminErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card stack" style={{ gap: 8 }}>
      <div className="row between wrap">
        <b>{who?.full_name || accountLabel(who?.email) || p.user_id.slice(0, 8)}</b>
        <span className={`status ${p.status}`}>{{ pending: tr("مستني مراجعة", "Pending"), approved: tr("اتفعّل", "Approved"), rejected: tr("مرفوض", "Rejected") }[p.status]}</span>
      </div>
      <div className="muted small">{accountLabel(who?.email)}</div>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="pill brand">{planName(p.plan_code, lang)} · {p.amount_egp} {tr("ج", "EGP")}</span>
        <span className="pill">{p.method === "vodafone_cash" ? "Vodafone Cash" : p.method === "instapay" ? "InstaPay" : p.method}</span>
      </div>
      <div className="small" dir="ltr" style={{ textAlign: "start" }}>{tr("من: ", "From: ")}{p.sender_phone} {p.reference ? `· #${p.reference}` : ""}</div>
      <div className="muted tiny">{fmt(p.created_at, lang)}</div>
      <ReceiptShot path={p.receipt_path} method={p.method} />
      <div className="row wrap" style={{ gap: 8 }}>

        {wa(who) && (
          <a className="btn wa-btn" target="_blank" rel="noreferrer" href={waLink(wa(who), tr(`أهلًا ${who?.full_name ?? ""}، بخصوص اشتراكك في توقّع…`, `Hi ${who?.full_name ?? ""}, about your Tawaqqa subscription…`))}>WhatsApp</a>
        )}
      </div>
      <MessageStudent id={p.user_id} name={who?.full_name} paid={p.status === "approved"} compact />
      {p.status === "pending" && (
        <>
          <input className="input" placeholder={tr("ملاحظة للطالب (اختياري للقبول، مطلوبة للرفض)", "Note to student (required to reject)")} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary" style={{ flex: 1 }} disabled={busy} onClick={() => act(async () => { await admin.approveTerm(p.id, note); void adminApi.notify(p.user_id, "activated", undefined, p.amount_egp); })}>
              {tr(`فعّل «${planName(p.plan_code, "ar")}» لحد ${planUntil(p.plan_code).toLocaleDateString("ar-EG", { day: "numeric", month: "short" })}`, `Approve ${planName(p.plan_code, "en")} until ${planUntil(p.plan_code).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`)}
            </button>
            <button className="btn danger" style={{ flex: 1 }} disabled={busy || note.trim().length < 3} onClick={() => act(async () => { await admin.reject(p.id, note); void adminApi.notify(p.user_id, "rejected", note, p.amount_egp); })}>{tr("ارفض", "Reject")}</button>
          </div>
        </>
      )}
      {p.admin_note && p.status !== "pending" && <div className="muted small">{p.admin_note}</div>}
      {err && <div className="error" role="alert">{err}</div>}
    </article>
  );
}

/** The transfer screenshot right in the card (tap → full size). No screenshot = a loud warning. */
function ReceiptShot({ path, method }: { path: string | null; method: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (path) void admin.receiptUrl(path).then(setUrl).catch(() => {});
  }, [path]);
  if (!path) return method === "paymob" ? null : <div className="receipt-none">🚫 مفيش صورة إيصال — ماتفعّلش غير لما تشوف الفلوس في محفظتك بنفسك</div>;
  if (!url) return <div className="receipt-shot loading">🧾 بنحمّل صورة الإيصال…</div>;
  return (
    <a className="receipt-shot" href={url} target="_blank" rel="noreferrer" title="افتح الإيصال بالحجم الكامل">
      <img src={url} alt="صورة إيصال التحويل" loading="lazy" />
      <span>🔍 كبّر</span>
    </a>
  );
}

function Tickets() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [filter, setFilter] = useState<"open" | "answered" | "closed" | "all">("open");
  const [rows, setRows] = useState<Ticket[]>([]);
  const people = usePeople(rows.map((r) => r.user_id));
  // Most urgent first: formal appeals, then whatever's closest to its 48-hour deadline.
  const urgent = (t: Ticket) => (t.status === "closed" ? Number.MAX_SAFE_INTEGER : slaDeadline(t) - (isAppeal(t) ? 1e12 : 0));
  const load = useCallback(() => admin.tickets(filter).then((r) => setRows([...r].sort((a, b) => urgent(a) - urgent(b)))).catch(() => {}), [filter]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="stack-lg">
      <div className="seg" role="group">
        {(["open", "answered", "closed", "all"] as const).map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {{ open: tr("مفتوحة", "Open"), answered: tr("اترد", "Answered"), closed: tr("مقفولة", "Closed"), all: tr("الكل", "All") }[f]}
          </button>
        ))}
      </div>
      {rows.length === 0 && <p className="muted">{tr("مفيش تذاكر.", "No tickets.")}</p>}
      <div className="admin-grid">
        {rows.map((t) => <TicketCard key={t.id} t={t} who={people[t.user_id]} onDone={load} />)}
      </div>
    </div>
  );
}

function TicketCard({ t, who, onDone }: { t: Ticket; who?: ProfileLite; onDone: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [reply, setReply] = useState("");
  // Opening it is «seen»: the student's tracker moves to «فريق الدعم شافها».
  useEffect(() => {
    if (t.status !== "closed" && !(t.context as { seen_at?: string })?.seen_at) void adminApi.ticketSeen(t.id);
  }, [t.id]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const ctx = t.context as { content?: string; itemRef?: string; page?: string };
  const save = async (status: "answered" | "resolve") => {
    setBusy(true);
    setNote(null);
    try {
      // The server saves it and sends it: Telegram + an email «✅ تم الرد على رسالتك».
      const r = await adminApi.ticketReply(t.id, reply.trim(), status);
      const told = [r.tg && tr("تيليجرام", "Telegram"), r.push && tr("🔔 إشعار الموبايل", "phone notification"), r.email && tr("الإيميل", "email")].filter(Boolean).join(" + ");
      if (status === "resolve") setNote({ ok: true, text: tr(`✅ الطالب اتسأل «مشكلتك اتحلت؟»${told ? ` (على ${told})` : ""}. المحادثة هتتقفل أول ما يأكد.`, "✅ The student was asked to confirm. It closes when they do.") });
      else setNote(told ? { ok: true, text: tr(`✅ الرد اتبعت للطالب على ${told}`, `✅ Sent to the student by ${told}`) } : { ok: false, text: tr("⚠️ الرد اتحفظ ويظهر للطالب في صفحة الدعم، بس الإشعار ماوصلش (مفيش إيميل/تيليجرام شغال للطالب ده).", "⚠️ Saved and visible on the student's support page, but no notification was delivered.") });
      setTimeout(onDone, 2500);
    } catch (e) {
      setNote({ ok: false, text: tr(`❌ الرد ماتبعتش: ${adminErrorText(e)}`, `❌ Not sent: ${(e as Error).message}. Try again.`) });
    } finally {
      setBusy(false);
    }
  };
  const expired = expiredOf(t);
  return (
    <article className={`card stack${isAppeal(t) ? " tk-appeal" : ""}`} style={{ gap: 8 }}>
      {isAppeal(t) && <div className="tk-flag">🚨📜 {tr("تظلم رسمي — الطلب الأصلي اتقفل بعد 48 ساعة من غير حل", "Formal appeal — the original request expired unsolved")}</div>}
      <div className="row between wrap">
        <b>{who?.full_name || accountLabel(who?.email) || t.user_id.slice(0, 8)}</b>
        {fromTeam(t) && <span className="pill">📩 {tr("بدأناها إحنا", "Team-started")}</span>}
        <span className="pill">{{ bug: tr("مشكلة", "Bug"), payment: tr("دفع", "Payment"), analysis: tr("تحليل", "Analysis"), content_report: tr("بلاغ محتوى", "Content report"), suggestion: tr("اقتراح", "Suggestion"), other: tr("أخرى", "Other") }[t.category] ?? t.category}</span>
      </div>
      <div className="muted tiny">{fmt(t.created_at, lang)} {ctx.page ? `· ${ctx.page}` : ""}</div>
      <TicketTracker t={t} />
      <TicketClock t={t} side="admin" />
      {expired && <div className="tk-expired small"><b>⏱️ {tr("اتقفلت لوحدها بعد 48 ساعة من غير حل", "Closed after 48 h unsolved")}</b><span>{expired.reason === "no_reply" ? tr("الطالب مارديش على رسالتنا.", "The student never replied.") : appealedAs(t) ? tr("📜 الطالب قدّم تظلم رسمي — هتلاقيه فوق في «مفتوحة».", "📜 The student appealed — see Open.") : tr("الطالب اتبلّغ وعنده حق التظلم الرسمي.", "The student was told and may appeal.")}</span></div>}
      <div className="row wrap muted tiny" style={{ gap: 12 }}>
        {firstReplyMinutes(t) !== null && <span>⏱️ {tr(`أول رد بعد ${firstReplyMinutes(t)} دقيقة`, `First reply after ${firstReplyMinutes(t)} min`)}</span>}
        {ticketThread(t).some((m) => m.by === "admin") && <span>{studentSawReply(t) ? tr("👁️ الطالب شاف ردك", "👁️ Seen by the student") : tr("✉️ لسه ماشافش ردك", "✉️ Not seen yet")}</span>}
        {ticketStep(t) === 3 && <span>🔔 {tr("مستنيين الطالب يأكد إنها اتحلت", "Waiting for the student's OK")}</span>}
        {(t.context as { resolved?: { rating?: number | null } }).resolved?.rating ? <span>{tr("تقييم الطالب", "Rating")}: {"⭐".repeat((t.context as { resolved: { rating: number } }).resolved.rating)}</span> : null}
      </div>
      <TicketChat t={t} side="admin" />
      <QuoteAskBox t={t} onDone={onDone} />
      {ctx.content && <div className="answer tiny" style={{ maxHeight: 140, overflow: "auto" }}>{ctx.itemRef}: {ctx.content}</div>}
      {!expired && <><textarea className="input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder={tr("اكتب ردك… هيوصل للطالب في المحادثة + تيليجرام + إيميل «تم الرد»", "Your reply… reaches the student here + Telegram + email")} />
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy || reply.trim().length < 2} onClick={() => save("answered")}>{tr("ابعت الرد", "Send reply")}</button>
        {t.status !== "closed" && ticketStep(t) !== 3 && <button className="btn" disabled={busy} onClick={() => save("resolve")} title={tr("الطالب هيتسأل يأكد، والمحادثة تتقفل لما يأكد هو", "Asks the student to confirm; it closes when they do")}>{tr("✅ اتحلت — اطلب تأكيد الطالب", "✅ Solved — ask the student")}</button>}
        {wa(who) && <a className="btn wa-btn" target="_blank" rel="noreferrer" href={waLink(wa(who), reply || tr("أهلًا، بخصوص التذكرة بتاعتك في توقّع…", "Hi, about your Tawaqqa ticket…"))}>WhatsApp</a>}
      </div></>}
      {busy && <div className="muted small">{tr("بيتبعت…", "Sending…")}</div>}
      {note && <div className={note.ok ? "banner" : "banner warn"} role="status">{note.text}</div>}
    </article>
  );
}

/**
 * «⭐ اطلب إذنه ننشر كلامه»: pick what the student wrote (trim it if you like) and ask them, in the same
 * conversation, to show it at the top of توقّع. It goes public only when THEY tap «موافق».
 */
function QuoteAskBox({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const said = ticketThread(t).filter((m) => m.by === "student" && !/^(✅|❌) /.test(m.text));
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ans = quoteAnswer(t);
  if (ans) return <div className={ans.ok ? "banner small" : "muted small"}>{ans.ok ? "⭐ الطالب وافق — كلامه ظاهر دلوقتي في أول صفحة توقّع (تقدر تخفيه من «⭐ آراء الطلاب» تحت)." : "الطالب قال لأ — كلامه فاضل بينكم بس."}</div>;
  if (quoteAsk(t)) return <div className="muted small">⏳ مستنيين الطالب يوافق ننشر كلامه…</div>;
  if (!said.length || expiredOf(t)) return null;
  if (!open) return <button className="btn" onClick={() => { setText(said[said.length - 1].text.slice(0, 600)); setOpen(true); }}>⭐ اطلب إذنه ننشر كلامه في أول المنصة</button>;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <span className="small muted">ده الكلام اللي هيظهر (تقدر تختصره — بس من غير ما تغيّر معناه):</span>
      <textarea className="input" rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy || text.trim().length < 5} onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const r = await adminApi.quoteAsk(t.id, text.trim());
            if (!r.ok) throw new Error(r.error ?? "failed");
            setMsg({ ok: true, text: "✅ اتبعتله «ننشر كلامك؟» — أول ما يوافق هيظهر في أول المنصة ويوصلك إشعار." });
            setTimeout(onDone, 1500);
          } catch (e) {
            setMsg({ ok: false, text: `❌ ماتبعتش: ${adminErrorText(e)}` });
          } finally { setBusy(false); }
        }}>{busy ? "…" : "🙏 ابعتله طلب الإذن"}</button>
        <button className="btn" onClick={() => setOpen(false)}>إلغاء</button>
      </div>
      {msg && <div className={msg.ok ? "banner small" : "error small"}>{msg.text}</div>}
    </div>
  );
}

function FeedbackTab() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [rows, setRows] = useState<Feedback[]>([]);
  const load = () => admin.feedback().then(setRows).catch(() => {});
  useEffect(() => {
    load();
  }, []);
  const avgHit = rows.filter((r) => r.topics_hit !== null);
  return (
    <div className="stack-lg">
      <div className="stat-row">
        <div className="stat a"><span className="val">{rows.length ? (rows.reduce((a, r) => a + r.rating, 0) / rows.length).toFixed(1) : "—"} ★</span><span className="lbl">{tr("متوسط التقييم", "Average rating")}</span></div>
        <div className="stat c"><span className="val">{avgHit.length ? (avgHit.reduce((a, r) => a + (r.topics_hit ?? 0), 0) / avgHit.length).toFixed(1) : "—"} / 5</span><span className="lbl">{tr("مواضيع متوقعة جت فعلًا", "Predicted topics that came")}</span></div>
      </div>
      <div className="admin-grid">
        {rows.map((f) => (
          <article key={f.id} className="card stack" style={{ gap: 6 }}>
            <div className="row between"><b>{f.subject}</b><span>{"★".repeat(f.rating)}</span></div>
            {f.topics_hit !== null && <span className="muted small">{tr(`جه ${f.topics_hit} من أعلى 5 مواضيع`, `${f.topics_hit} of top-5 topics came`)}</span>}
            {f.comment && <p className="small">{f.comment}</p>}
            <span className="muted tiny">{f.public_ok ? tr("موافق على النشر", "OK to publish") : tr("مش موافق على النشر", "Private")}</span>
            {f.public_ok && (
              <button className="btn" onClick={() => admin.approveFeedback(f.id, !f.approved).then(load)}>
                {f.approved ? tr("اخفيه من الصفحة الرئيسية", "Hide testimonial") : tr("اعرضه كرأي طالب", "Show as testimonial")}
              </button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

function SuggestionsAdmin() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof admin.suggestions>>>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const load = () => admin.suggestions().then(setRows).catch(() => {});
  useEffect(() => {
    load();
  }, []);
  const statuses: [string, string][] = [["new", tr("جديد", "New")], ["reviewing", tr("بندرسه", "Reviewing")], ["planned", tr("هيتعمل", "Planned")], ["done", tr("اتعمل", "Done")], ["declined", tr("مش دلوقتي", "Not now")]];
  return (
    <div className="admin-grid">
      {rows.length === 0 && <p className="muted">{tr("مفيش اقتراحات لسه.", "No suggestions yet.")}</p>}
      {rows.map((s) => (
        <article key={s.id} className="card stack" style={{ gap: 8, opacity: s.hidden ? 0.5 : 1 }}>
          <div className="row between"><b>▲ {s.votes} · {s.title}</b></div>
          <span className="muted tiny">{s.author_name} · {s.role} · {s.category}</span>
          {s.body && <p className="small">{s.body}</p>}
          <div className="seg" role="group">
            {statuses.map(([v, l]) => <button key={v} aria-pressed={s.status === v} onClick={() => admin.updateSuggestion(s.id, { status: v }).then(load)}>{l}</button>)}
          </div>
          <textarea className="input" placeholder={tr("رد علني يظهر للكل…", "Public reply…")} value={replies[s.id] ?? s.admin_reply ?? ""} onChange={(e) => setReplies({ ...replies, [s.id]: e.target.value })} />
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary" onClick={() => admin.updateSuggestion(s.id, { admin_reply: (replies[s.id] ?? "").trim() || null }).then(load)}>{tr("احفظ الرد", "Save reply")}</button>
            <button className="btn" onClick={() => admin.updateSuggestion(s.id, { hidden: !s.hidden }).then(load)}>{s.hidden ? tr("اظهره", "Unhide") : tr("اخفيه (سبام)", "Hide (spam)")}</button>
          </div>
        </article>
      ))}
    </div>
  );
}

function TestEmailButton() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="row wrap" style={{ gap: 8 }}>
      <button className="btn" onClick={async () => {
        setMsg("…");
        const r = await adminTestEmail();
        setMsg(r.ok ? (r.configured ? tr(`اتبعت لـ ${r.to} — بُص على الـ Inbox (ولو في الـ Spam دوس «مش سبام»)`, `Sent to ${r.to}`) : tr("RESEND_API_KEY مش متضبط (تجربة بس)", "RESEND_API_KEY not set (dry run)")) : tr(`فشل الإرسال — صوّر الرسالة دي: ${r.error ?? "?"}`, `Send failed: ${r.error ?? "?"}`));
      }}>📧 {tr("ابعت إيميل تجربة لنفسي", "Send me a test email")}</button>
      {msg && <span className="muted small">{msg}</span>}
    </span>
  );
}


/** Data-driven view of learner demand versus approved bank material. */
function KnowledgeCenter() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [activity, setActivity] = useState<Awaited<ReturnType<typeof admin.knowledgeActivity>>>([]);
  const [approved, setApproved] = useState<Awaited<ReturnType<typeof admin.bank>>>([]);
  const [pending, setPending] = useState<Awaited<ReturnType<typeof admin.bank>>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const [events, sources, waiting] = await Promise.all([admin.knowledgeActivity(), admin.bank("approved"), admin.bank("pending")]);
      setActivity(events); setApproved(sources); setPending(waiting);
    } catch (e) { setError(adminErrorText(e)); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const normalize = (value: unknown) => String(value ?? "").toLocaleLowerCase()
    .replace(/[ً-ٰٟ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه")
    .replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const demand = new Map<string, { level: string; subject: string; track: string; system: string; count: number; lessons: Set<string>; last: string }>();
  for (const event of activity) {
    const d = event.detail ?? {};
    const system = String(d.system ?? "unknown");
    const level = system === "university" ? "university" : "thanaweya";
    const subject = String(d.subject ?? "").trim();
    if (!subject) continue;
    const track = String(d.track ?? "").trim();
    const key = [level, normalize(subject), normalize(track)].join("|");
    const row = demand.get(key) ?? { level, subject, track, system, count: 0, lessons: new Set<string>(), last: event.created_at };
    row.count++;
    if (d.lesson) row.lessons.add(String(d.lesson));
    if (event.created_at > row.last) row.last = event.created_at;
    demand.set(key, row);
  }
  const rows = [...demand.entries()].map(([key, row]) => {
    const matching = approved.filter((source) => source.level === row.level &&
      normalize(source.subject) === normalize(row.subject) &&
      (!row.track || !source.track || normalize(source.track) === normalize(row.track)));
    return { key, ...row, sources: matching.length, official: matching.filter((x) => x.official).length };
  }).sort((a, b) => Number(b.sources === 0) - Number(a.sources === 0) || b.count - a.count).slice(0, 20);
  const covered = rows.filter((r) => r.sources > 0).length;
  const last30 = activity.filter((x) => Date.now() - new Date(x.created_at).getTime() <= 30 * 86400000).length;
  return (
    <div className="stack-lg">
      <div className="row between wrap">
        <div><h3>{tr("تغطية المعرفة حسب طلب الطلاب", "Knowledge coverage from student demand")}</h3>
          <p className="muted small">{tr("نقارن المواد التي يطلبها الطلاب بالمصادر المعتمدة في بنك الامتحانات.", "Compares subjects students actually study with approved exam-bank sources.")}</p></div>
        <button className="btn" disabled={busy} onClick={() => void load()}>{busy ? tr("بيحدّث…", "Refreshing…") : tr("تحديث", "Refresh")}</button>
      </div>
      {error && <div className="error small" role="alert">{tr("تعذر تحميل البيانات: ", "Could not load data: ")}{error}</div>}
      <div className="stat-row">
        <div className="stat a"><span className="val">{activity.length}</span><span className="lbl">{tr("أنشطة تعلّم (حتى 1000)", "Learning actions (up to 1,000)")}</span></div>
        <div className="stat b"><span className="val">{last30}</span><span className="lbl">{tr("آخر 30 يومًا", "Last 30 days")}</span></div>
        <div className="stat c"><span className="val">{approved.length}</span><span className="lbl">{tr("مصادر معتمدة (أحدث 200)", "Approved sources (latest 200)")}</span></div>
        <div className="stat d"><span className="val">{pending.length}</span><span className="lbl">{tr("بانتظار المراجعة (حتى 200)", "Pending review (up to 200)")}</span></div>
      </div>
      <section className="card stack">
        <div className="row between wrap"><b>{tr("أعلى المواد طلبًا ومواطن النقص", "Most requested subjects and source gaps")}</b>
          <span className="muted small">{tr("تطابق وصفي: ", "Metadata match: ")}{covered}/{rows.length}</span></div>
        {rows.length === 0 ? <p className="muted small">{tr("لسه مفيش نشاط تعلّم مسجل.", "No learning activity has been recorded yet.")}</p> : (
          <div className="stack" style={{ gap: 0 }}>
            {rows.map((r) => (
              <div key={r.key} className="row between wrap" style={{ gap: 10, borderTop: "1px solid var(--line)", padding: "10px 0" }}>
                <div style={{ minWidth: 180, flex: "1 1 220px" }}><b>{r.subject}</b>
                  <div className="tiny muted">{r.system}{r.track ? " · " + r.track : ""} · {r.lessons.size} {tr("درس/موضوع فرعي", "lessons/topics")}</div></div>
                <div className="row wrap" style={{ gap: 12 }}>
                  <span className="small">{tr("طلب", "Demand")}: <b>{r.count}</b></span>
                  <span className="small">{tr("مصادر", "Sources")}: <b>{r.sources}</b></span>
                  <span className="small">{tr("رسمي", "Official")}: <b>{r.official}</b></span>
                  {r.sources === 0 ? <span className="tiny" style={{ color: "var(--danger)" }}>{tr("يحتاج مصدرًا", "Needs source")}</span> : <span className="tiny" style={{ color: "var(--success)" }}>{tr("يوجد تطابق", "Metadata match")}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <p className="muted tiny">{tr("هذا مؤشر تقريبي مبني على سجل الاستخدام وبيانات المادة/المسار؛ لا يثبت اكتمال المنهج أو تغطية كل درس. لا تعتبر أي مادة رسمية إلا بعد تحقق الإدارة من أصلها.", "This is an approximate signal from usage logs and subject/track metadata; it does not prove syllabus or lesson completeness. Mark sources official only after admin verification.")}</p>
      <KnowledgeSources />
    </div>
  );
}


function KnowledgeSources() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [rows, setRows] = useState<Awaited<ReturnType<typeof adminApi.knowledgeSources>>>([]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [subject, setSubject] = useState("");
  const [system, setSystem] = useState("thanaweya");
  const [sourceType, setSourceType] = useState("ministry");
  const [rights, setRights] = useState("unknown");
  const [rightsChoice, setRightsChoice] = useState<Record<string, string>>({});
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    try { setRows(await adminApi.knowledgeSources()); }
    catch (e) { setError(adminErrorText(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await adminApi.createKnowledgeSource({
        title, source_url: url.trim() || null, subject: subject.trim() || null,
        system, source_type: sourceType, rights_status: rights,
      });
      setTitle(""); setUrl(""); setSubject("");
      await load();
    } catch (e) { setError(adminErrorText(e)); }
    finally { setBusy(false); }
  };
  const review = async (id: string, patch: Parameters<typeof adminApi.reviewKnowledgeSource>[1]) => {
    setBusy(true); setError("");
    try { await adminApi.reviewKnowledgeSource(id, patch); await load(); }
    catch (e) { setError(adminErrorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <section className="card stack-lg">
      <div>
        <h3>{tr("سجل المصادر وحقوق الاستخدام", "Source registry & usage rights")}</h3>
        <p className="muted small">{tr("سجّل رابط المصدر وبياناته أولًا. لا ترفع أو تنسخ كتابًا رسميًا قبل التأكد من حقوق استخدامه.", "Register source metadata first. Do not upload or copy official textbooks until usage rights are confirmed.")}</p>
      </div>
      <form className="stack" onSubmit={create}>
        <div className="row wrap">
          <input aria-label={tr("اسم المصدر", "Source title")} placeholder={tr("اسم المصدر", "Source title")} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={240} />
          <input aria-label="HTTPS URL" placeholder="https://..." value={url} onChange={(e) => setUrl(e.target.value)} type="url" />
          <input aria-label={tr("المادة", "Subject")} placeholder={tr("المادة", "Subject")} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} />
        </div>
        <div className="row wrap">
          <select aria-label={tr("النظام", "System")} value={system} onChange={(e) => setSystem(e.target.value)}>
            <option value="thanaweya">{tr("الثانوية العامة", "Thanaweya")}</option>
            <option value="azhar">{tr("الأزهر", "Azhar")}</option>
            <option value="bac">{tr("البكالوريا", "Baccalaureate")}</option>
            <option value="university">{tr("الجامعة", "University")}</option>
            <option value="general">{tr("عام", "General")}</option>
          </select>
          <select aria-label={tr("نوع المصدر", "Source type")} value={sourceType} onChange={(e) => setSourceType(e.target.value)}>
            <option value="ministry">{tr("وزارة", "Ministry")}</option>
            <option value="azhar">{tr("الأزهر", "Al-Azhar")}</option>
            <option value="university">{tr("جامعة", "University")}</option>
            <option value="teacher">{tr("معلم", "Teacher")}</option>
            <option value="publisher">{tr("ناشر", "Publisher")}</option>
            <option value="other">{tr("أخرى", "Other")}</option>
          </select>
          <select aria-label={tr("حالة الحقوق", "Rights status")} value={rights} onChange={(e) => setRights(e.target.value)}>
            <option value="unknown">{tr("غير معروفة", "Unknown")}</option>
            <option value="link_only">{tr("رابط وبيانات فقط", "Link & metadata only")}</option>
            <option value="restricted">{tr("مقيّد — لا يُنسخ", "Restricted — do not copy")}</option>
          </select>
          <button className="btn primary" type="submit" disabled={busy || !title.trim()}>{busy ? tr("جارٍ الحفظ…", "Saving…") : tr("إضافة للمراجعة", "Add for review")}</button>
        </div>
      </form>
      {error && <p className="error small" role="alert">{error}</p>}
      <div className="stack">
        <div className="row between wrap"><b>{tr("المصادر المسجلة", "Registered sources")}</b><button className="btn" disabled={busy} onClick={() => void load()}>{tr("تحديث", "Refresh")}</button></div>
        {rows.length === 0 ? <p className="muted small">{tr("لا توجد مصادر مسجلة بعد.", "No sources registered yet.")}</p> : rows.map((source) => (
          <article key={source.id} className="row between wrap" style={{ borderTop: "1px solid var(--line)", padding: "12px 0", gap: 12 }}>
            <div style={{ minWidth: 220, flex: "1 1 260px" }}>
              <b>{source.title}</b>
              <div className="tiny muted">{source.system} · {source.source_type}{source.subject ? " · " + source.subject : ""} · {tr("الحقوق", "Rights")}: {source.rights_status}</div>
              {source.source_url && <a href={source.source_url} target="_blank" rel="noopener noreferrer" className="tiny">{source.source_url}</a>}
              <div className="tiny">{tr("حالة التحقق", "Verification")}: {source.verification_status} · {source.official ? tr("مصدر رسمي متحقق", "Verified official source") : tr("غير موسوم رسميًا", "Not marked official")}</div>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              <select aria-label={tr("حالة الحقوق", "Rights status")} value={rightsChoice[source.id] ?? source.rights_status} onChange={(e) => setRightsChoice((old) => ({ ...old, [source.id]: e.target.value }))}>
                <option value="unknown">{tr("حقوق غير معروفة", "Rights unknown")}</option>
                <option value="link_only">{tr("رابط وبيانات فقط", "Link & metadata only")}</option>
                <option value="open_license_verified">{tr("رخصة مفتوحة متحققة", "Open license verified")}</option>
                <option value="permission_granted">{tr("إذن استخدام موثق", "Permission documented")}</option>
                <option value="public_domain_verified">{tr("ملك عام متحقق", "Public domain verified")}</option>
                <option value="restricted">{tr("مقيّد — لا يُنسخ", "Restricted — do not copy")}</option>
              </select>
              <input aria-label={tr("دليل الحقوق أو رابط الترخيص", "Rights evidence or license reference")} placeholder={tr("دليل الحقوق / رابط الترخيص", "Rights evidence / license URL")} value={evidence[source.id] ?? source.permission_evidence ?? ""} onChange={(e) => setEvidence((old) => ({ ...old, [source.id]: e.target.value }))} maxLength={3000} />
              <button className="btn" disabled={busy} onClick={() => void review(source.id, { rights_status: rightsChoice[source.id] ?? source.rights_status, permission_evidence: evidence[source.id] ?? source.permission_evidence })}>{tr("حفظ الحقوق", "Save rights")}</button>
              {source.verification_status !== "verified" && <button className="btn" disabled={busy} onClick={() => void review(source.id, { verification_status: "verified" })}>{tr("تحقق", "Verify")}</button>}
              {source.verification_status !== "rejected" && <button className="btn danger" disabled={busy} onClick={() => void review(source.id, { verification_status: "rejected" })}>{tr("رفض", "Reject")}</button>}
              {source.verification_status === "verified" && <button className="btn" disabled={busy} onClick={() => void review(source.id, { official: !source.official })}>{source.official ? tr("إلغاء رسمي", "Unmark official") : tr("تأكيد أنه رسمي", "Mark official")}</button>}
            </div>
          </article>
        ))}
      </div>
      <p className="muted tiny">{tr("اعتماد المصدر الرسمي يثبت هوية الجهة فقط، ولا يمنح تلقائيًا حق نسخ محتوى المصدر أو فهرسته. حالة الحقوق منفصلة ويجب مراجعتها بشكل مستقل.", "Verifying an official source confirms its origin only; it does not grant permission to copy or index its content. Rights status is separate and must be reviewed independently.")}</p>
    </section>
  );
}

/** Prompt 1 · 1b: «📥 نماذج ٢٠٢٦ من Google Drive» — the server downloads each file itself (one per request). */
function DriveImport({ onDone }: { onDone: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [subject, setSubject] = useState("");
  const add = (l: string) => setLog((x) => [...x, l]);
  const one = async (b: { link: string; subject: string; label?: string }) => {
    try {
      const r = await adminApi.importDrive(b);
      add(`${r.skipped ? "↩️" : "✅"} ${b.subject} — ${r.skipped ? tr("موجود قبل كده", "already there") : `${(r.bytes / 1048576).toFixed(1)} MB`}`);
    } catch (e) {
      add(`❌ ${b.subject} — ${(e as Error).message}`);
    }
  };
  const all = async () => {
    setBusy(true); setLog([]);
    try {
      const { papers } = await adminApi.drivePapers();
      for (const p of papers) await one({ link: p.id, subject: p.subject, label: p.label });
      onDone();
    } catch (e) { add(`❌ ${(e as Error).message}`); }
    setBusy(false);
  };
  return (
    <section className="card stack" style={{ gap: 8 }}>
      <b>📥 {tr("نماذج الثانوية العامة ٢٠٢٦ من Google Drive", "2026 Thanaweya sample papers from Google Drive")}</b>
      <p className="muted small" style={{ margin: 0 }}>{tr("١٠ ملفات (مادة لكل ملف) اتراجعت إنها بشكل النموذج الاسترشادي. السيرفر بينزّلها بنفسه ويحطها في البنك «اتوافق» — مش متعلّمة «رسمي» لأنها نسخة من Drive مش من موقع الوزارة. كتب الإجابات بتاعة دور النشر والمدرسين اتسابت برّه.", "10 files (one per subject) checked to be in the Ministry sample format. The server downloads them into the bank as approved — not flagged official (a Drive copy). Publisher/teacher answer books were left out.")}</p>
      <button className="btn primary" disabled={busy} onClick={all}>{busy ? tr("بينزّل… متقفلش الصفحة", "Importing… keep this page open") : tr("نزّل الـ ١٠ ملفات على المنصة", "Import the 10 files")}</button>
      <details>
        <summary className="small">{tr("ملف تاني من Drive (لينك ملف PDF، مش فولدر)", "Another Drive file (a PDF link, not a folder)")}</summary>
        <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
          <input className="input" style={{ flex: "2 1 220px" }} placeholder="https://drive.google.com/file/d/…" value={link} onChange={(e) => setLink(e.target.value)} />
          <input className="input" style={{ flex: "1 1 120px" }} placeholder={tr("المادة", "Subject")} value={subject} onChange={(e) => setSubject(e.target.value)} />
          <button className="btn" disabled={busy || !link.trim() || subject.trim().length < 2} onClick={async () => { setBusy(true); await one({ link, subject }); setBusy(false); onDone(); }}>{tr("نزّله", "Import")}</button>
        </div>
      </details>
      {log.length > 0 && <ul className="small" style={{ margin: 0 }}>{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
    </section>
  );
}

function BankAdmin() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">("pending");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof admin.bank>>>([]);
  const load = useCallback(() => admin.bank(status).then(setRows).catch(() => {}), [status]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="stack-lg">
      <p className="muted small">{tr("راجع كل امتحان قبل ما يظهر للطلاب: لازم يكون امتحان قديم اتعقد قبل كده (مش مسرّب)، وواضح، وبيانات المادة والسنة صح. علّم امتحانات الوزارة والنماذج الرسمية بـ «رسمي».", "Review each paper: past (not leaked), legible, correct metadata. Flag ministry papers as official.")}</p>
      <DriveImport onDone={load} />
      <div className="seg" role="group">
        {(["pending", "approved", "rejected"] as const).map((s) => (
          <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{{ pending: tr("مستني", "Pending"), approved: tr("اتوافق", "Approved"), rejected: tr("مرفوض", "Rejected") }[s]}</button>
        ))}
      </div>
      {rows.length === 0 && <p className="muted">{tr("مفيش حاجة هنا.", "Nothing here.")}</p>}
      <div className="admin-grid">
        {rows.map((b) => (
          <article key={b.id} className="card stack" style={{ gap: 8 }}>
            <b>{({ exam: "📝", lecture: "🎓", syllabus: "🧭", notes: "🗒️" } as Record<string, string>)[(b as { kind?: string }).kind ?? "exam"]} {b.subject} · {b.year}{b.term ? ` · ${b.term}` : ""}</b>
            <span className="muted small">{b.level === "university" ? `${b.faculty_id ?? ""} — ${b.university_id ?? ""}` : b.track}{b.professor ? ` · ${b.professor}` : ""}</span>
            <span className="muted tiny">{new Date(b.created_at).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB")} · {tr(`استخدام ${b.uses}`, `${b.uses} uses`)}</span>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn" onClick={async () => { const u = await admin.bankFileUrl(b.storage_path); if (u) window.open(u, "_blank", "noopener"); }}>{tr("افتح الملف", "Open file")}</button>
              <label className="check" style={{ color: "var(--ink)" }}><input type="checkbox" checked={b.official} onChange={(e) => admin.updateBank(b.id, { official: e.target.checked }).then(load)} /><span>{tr("رسمي (وزارة)", "Official")}</span></label>
            </div>
            {b.status !== "approved" && <button className="btn primary" onClick={() => admin.updateBank(b.id, { status: "approved" }).then(() => (b.uploader_id ? adminApi.bankApproved(b.id).catch(() => null) : null)).then(load)}>{tr("وافق — يظهر للدفعة", "Approve")}</button>}
            {b.status !== "rejected" && <button className="btn danger" onClick={() => admin.updateBank(b.id, { status: "rejected" }).then(load)}>{tr("ارفض", "Reject")}</button>}
          </article>
        ))}
      </div>
    </div>
  );
}

/** «حالة الربط» — which services are connected on this deployment (booleans from /api/health). */
function SetupStatus() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [s, setS] = useState<Services | null>(null);
  useEffect(() => { serviceStatus().then(setS); }, []);
  const [test, setTest] = useState<Awaited<ReturnType<typeof adminApi.testChain>> | null>(null);
  const [testing, setTesting] = useState(false);
  const runTest = async () => {
    setTesting(true);
    try { setTest(await adminApi.testChain()); } catch { setTest({ results: [], missing: [], hints: [tr("الاختبار مااشتغلش. اتأكد إن آخر نسخة نزلت (Redeploy).", "Test failed. Redeploy the latest version.")] }); }
    setTesting(false);
  };
  if (!s) return null;
  const rows: { k: keyof Services; label: string; need: string; free: string }[] = [
    { k: "supabase", label: tr("قاعدة البيانات والدخول (Supabase)", "Database & login (Supabase)"), need: "SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY", free: tr("مجاني", "Free") },
    { k: "claude", label: tr("الذكاء الاصطناعي (Gemini)", "AI (Gemini)"), need: "GEMINI_API_KEY", free: tr("من Google AI Studio — فعّل الدفع قبل الطلاب الحقيقيين", "From Google AI Studio") },
    { k: "email", label: tr("الإيميلات (Resend)", "Emails (Resend)"), need: "RESEND_API_KEY", free: tr("مجاني لحد 3000 إيميل/شهر", "Free tier") },
    { k: "cron", label: tr("التذكيرات المجدولة", "Scheduled reminders"), need: "CRON_SECRET", free: tr("مجاني", "Free") },
    { k: "stt", label: tr("تحويل الصوت لنص (اختياري — Gemini بيسمع التسجيل لوحده)", "Speech-to-text (optional with Gemini)"), need: "STT_PROVIDER=groq + STT_API_KEY", free: tr("مش لازم مع Gemini", "Not needed with Gemini") },
    { k: "voice", label: tr("الصوت البشري للبودكاست (Azure)", "Human-voice podcast (Azure)"), need: "AZURE_SPEECH_KEY + AZURE_SPEECH_REGION", free: tr("مجاني لحد 500 ألف حرف/شهر", "Free tier") },
  ];
  const done = rows.filter((r) => s[r.k]).length;
  return (
    <details className="card setup-status" open={done < rows.length}>
      <summary><b>🔌 {tr(`حالة الربط: ${done} من ${rows.length}`, `Connections: ${done}/${rows.length}`)}</b></summary>
      <div className="stack" style={{ gap: 8, marginTop: 10 }}>
        {rows.map((r) => (
          <div key={r.k} className="setup-row">
            <span aria-hidden>{s[r.k] ? "✅" : "⬜"}</span>
            <div style={{ minWidth: 0 }}>
              <b className="small">{r.label}</b>
              <div className="tiny muted">{s[r.k] ? tr("متوصّل", "Connected") : <>{tr("ضيف في Vercel:", "Add in Vercel:")} <code dir="ltr">{r.need}</code> · {r.free}</>}</div>
            </div>
          </div>
        ))}
        <div className="setup-row" style={{ alignItems: "flex-start" }}>
          <span aria-hidden>{s.ai_chain?.length ? "🔗" : "⬜"}</span>
          <div style={{ minWidth: 0 }}>
            <b className="small">{tr(`سلسلة الذكاء الاحتياطية: ${s.ai_chain?.length ?? 0} متوصّل`, `Backup AI chain: ${s.ai_chain?.length ?? 0} connected`)}</b>
            <div className="tiny muted">{tr("لو Gemini خلص أو وقع، المنصة بتنقل للي بعده على طول. ضيف أي مفتاح منهم في Vercel:", "If Gemini is busy, the next one answers. Add any key in Vercel:")} <code dir="ltr">GROQ_API_KEY · CEREBRAS_API_KEY · MISTRAL_API_KEY · OPENROUTER_API_KEY · NVIDIA_API_KEY …</code></div>
            {!!s.ai_chain?.length && (
              <ol className="tiny" style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
                {s.ai_chain.map((c) => (
                  <li key={c.name}>{c.resting ? "😴" : "🟢"} <b>{c.name}</b> <span className="muted" dir="ltr">{c.model}</span>{c.resting ? tr(` · مرتاح ${c.restSeconds} ثانية (${c.lastError ?? ""})`, ` · resting ${c.restSeconds}s (${c.lastError ?? ""})`) : ""}{c.health && c.health.calls > 0 ? <span className="muted small" dir="ltr"> · ✅ {c.health.successRate}% of {c.health.calls}{c.health.p50Ms !== null ? ` · p50 ${(c.health.p50Ms / 1000).toFixed(1)}s · p95 ${((c.health.p95Ms ?? 0) / 1000).toFixed(1)}s` : ""}{c.health.timeouts ? ` · ⏱️ ${c.health.timeouts}` : ""}{c.health.rateLimited ? ` · 429×${c.health.rateLimited}` : ""}</span> : null}</li>
                ))}
              </ol>
            )}
            <button type="button" className="btn ghost" style={{ marginTop: 8 }} disabled={testing} onClick={runTest}>{testing ? tr("بنسأل كل واحد… (لحد 30 ثانية)", "Asking each one…") : tr("🧪 جرّب السلسلة دلوقتي", "🧪 Test the chain now")}</button>
            {test && (
              <div className="tiny" style={{ marginTop: 8, lineHeight: 1.9 }}>
                {test.results.map((r) => (
                  <div key={r.name}>{r.ok ? "✅" : "❌"} <b>{r.label}</b> <span className="muted" dir="ltr">{r.model}</span> · {r.ok ? tr(`ردّ في ${(r.ms / 1000).toFixed(1)} ثانية`, `answered in ${(r.ms / 1000).toFixed(1)}s`) : <span dir="ltr">{r.error}</span>}{!r.ok && r.advice && <div className="muted small" style={{ marginInlineStart: 22 }}>👈 {r.advice}</div>}</div>
                ))}
                {test.hints.map((h) => <div key={h}>⚠️ {h}</div>)}
                {!!test.missing.length && <div className="muted">{tr("مش متوصّلين:", "Not connected:")} {test.missing.join(" · ")}</div>}
              </div>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

/** «المشرفين» — add or remove who can open this panel, by email. */
function AdminsTab() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [list, setList] = useState<{ email: string | null; full_name: string | null; created_at: string }[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = useCallback(() => { admin.admins().then(setList).catch(() => setList([])); }, []);
  useEffect(load, [load]);

  const explain = (r: string, added: boolean) =>
    r === "ok"
      ? { ok: true, text: added ? tr("اتضاف كمشرف ✓ — يعمل Refresh للمنصة وهيلاقي لوحة الإدارة.", "Added ✓ — they refresh and see the panel.") : tr("اتشال من المشرفين ✓", "Removed ✓") }
      : r === "not_found"
        ? { ok: false, text: tr("الإيميل ده لسه ما سجّلش في المنصة. خليه يدخل المنصة مرة واحدة بإيميله، وبعدين ضيفه.", "This email hasn't signed in yet. Ask them to sign in once, then add them.") }
        : r === "self"
          ? { ok: false, text: tr("مينفعش تشيل نفسك. خلّي مشرف تاني يشيلك.", "You can't remove yourself.") }
          : { ok: false, text: tr("لازم يفضل مشرف واحد على الأقل.", "At least one admin must remain.") };

  async function run(target: string, makeAdmin: boolean) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg(explain(await admin.setAdmin(target, makeAdmin), makeAdmin));
      if (makeAdmin) setEmail("");
      load();
    } catch {
      setMsg({ ok: false, text: tr("محصلش، جرّب تاني.", "Failed, try again.") });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <div className="stack">
      <section className="card stack">
        <h3>{tr("ضيف مشرف", "Add an admin")}</h3>
        <p className="muted small">{tr("المشرف بيقدر يوافق على المدفوعات ويرد على الدعم ويراجع المكتبة ويضيف مشرفين. لازم يكون دخل المنصة بإيميله مرة واحدة قبل كده.", "Admins can approve payments, answer support, moderate the library and add admins. They must have signed in once.")}</p>
        <div className="row wrap" style={{ gap: 8 }}>
          <input className="input" style={{ flex: "1 1 220px" }} type="email" dir="ltr" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && valid && run(email.trim(), true)} />
          <button className="btn primary" disabled={!valid || busy} onClick={() => run(email.trim(), true)}>{tr("ضيف كمشرف", "Make admin")}</button>
        </div>
        {msg && <div className={msg.ok ? "banner small" : "error small"} role="status">{msg.text}</div>}
      </section>
      <section className="card stack">
        <h3>{tr(`المشرفين (${list.length})`, `Admins (${list.length})`)}</h3>
        {list.map((a) => (
          <div key={a.email ?? a.created_at} className="row between wrap" style={{ gap: 8, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
            <div style={{ minWidth: 0 }}>
              <b dir="ltr" style={{ overflowWrap: "anywhere" }}>{a.email}</b>
              {a.full_name && <div className="tiny muted">{a.full_name}</div>}
            </div>
            {confirm === a.email ? (
              <div className="row" style={{ gap: 6 }}>
                <button className="btn" disabled={busy} onClick={() => a.email && run(a.email, false)}>{tr("أيوه، شيله", "Yes, remove")}</button>
                <button className="link-btn" onClick={() => setConfirm(null)}>{tr("لأ", "No")}</button>
              </div>
            ) : (
              <button className="link-btn" onClick={() => setConfirm(a.email)}>{tr("شيل", "Remove")}</button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

/** «اختبر الذكاء الاصطناعي» — proves the live AI answers, which model served, how fast, and the raw error if not. */
function AiSelfTest() {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<Awaited<ReturnType<typeof adminApi.aiSelfTest>> | null>(null);
  return (
    <span className="stack" style={{ gap: 6 }}>
      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); setR(await adminApi.aiSelfTest().catch(() => null)); setBusy(false); }}>🤖 {busy ? "بنختبر…" : "اختبر الذكاء الاصطناعي"}</button>
      {r && (
        <div className="card small stack" style={{ gap: 4, maxWidth: 520 }} dir="ltr">
          {!r.configured ? <span>GEMINI_API_KEY مش موجود في Vercel</span> : (
            <>
              <b>tier: {r.tier}</b>
              {r.tiers!.map((t) => <span key={t.task} style={{ color: t.error ? "var(--bad)" : "var(--ok)" }}>{t.error ? "✗" : "✓"} {t.task}: {t.served ?? t.configured} · {t.ms} ms{t.error ? ` · ${t.error}` : ""}</span>)}
              <span style={{ color: r.voice!.ok ? "var(--ok)" : "var(--bad)" }}>{r.voice!.ok ? "✓" : "✗"} voice ({r.voice!.provider ?? "off"}) · {r.voice!.ms} ms{r.voice!.error ? ` · ${r.voice!.error}` : ""}</span>
            </>
          )}
        </div>
      )}
    </span>
  );
}

/** WhatsApp integration health — booleans and last 4 digits only, never tokens. */
/** What to fix when the official Cloud API check fails. */
function metaHint(c: { state: string; httpStatus?: number }): string | null {
  if (c.state === "reachable") return null;
  if (c.state === "http_error" && (c.httpStatus === 401 || c.httpStatus === 190)) return "مفتاح Meta (WHATSAPP_ACCESS_TOKEN) انتهى أو غلط. المفتاح المؤقت بيخلص بعد 24 ساعة: اعمل مفتاح دائم من System User في Business Settings، وحطه في فيرسل، واعمل Redeploy.";
  if (c.state === "http_error" && (c.httpStatus === 400 || c.httpStatus === 404)) return "WHATSAPP_PHONE_NUMBER_ID غلط: انسخه من صفحة WhatsApp ← API Setup في developers.facebook.com.";
  if (c.state === "http_error" && c.httpStatus === 403) return "المفتاح مالوش صلاحية على الرقم ده: ادّي الـ System User صلاحية whatsapp_business_messaging على الحساب.";
  return "مقدرناش نوصل لـ Meta دلوقتي. جرّب تفتح التبويب تاني بعد دقيقة.";
}

/** What to fix when the Tawaqqa server can't talk to WAHA. */
function wahaHint(c: { state: string; httpStatus?: number; reason?: string; redirectTo?: string; sessionStatus?: string; messageWebhook?: boolean | null }): string | null {
  if (c.state === "reachable") {
    if (c.sessionStatus === "SCAN_QR_CODE") return "WAHA شغال بس الرقم مش مربوط: افتح لوحة WAHA وامسح كود QR من موبايل رقم توقّع.";
    if (c.sessionStatus && c.sessionStatus !== "WORKING") return `جلسة WAHA حالتها ${c.sessionStatus}: افتح لوحة WAHA واعمل Start للجلسة، ولو طلب QR امسحه.`;
    if (c.messageWebhook === false) return "WAHA شغال بس مش باعت الرسايل لتوقّع: في إعدادات الجلسة ← Webhooks حط عنوان الـ webhook اللي فوق بالظبط، واختار event «message»، وHMAC key = WAHA_WEBHOOK_SECRET.";
    return null;
  }
  if (c.state === "redirect") return `WAHA_BASE_URL بيتحوّل لعنوان تاني${c.redirectTo ? ` (${c.redirectTo})` : ""}. حط العنوان النهائي بالظبط في Vercel (غالبًا https بدل http، ومن غير /dashboard)، واعمل Redeploy.`;
  if (c.state === "http_error" && (c.httpStatus === 401 || c.httpStatus === 403)) return "WAHA رفض المفتاح: WAHA_API_KEY في Vercel مش زي WAHA_API_KEY اللي WAHA شغال بيه. وحّدهم واعمل Redeploy.";
  if (c.state === "http_error" && c.httpStatus === 404) return "الجلسة مش موجودة: اعمل جلسة في لوحة WAHA بنفس اسم WAHA_SESSION (default)، أو العنوان فيه مسار زيادة زي /dashboard.";
  if (c.state === "http_error" && c.httpStatus && c.httpStatus >= 500) return "خادم WAHA نفسه فيه مشكلة أو لسه بيقوم. افتح سجلات (Logs) الخدمة اللي شغّال عليها WAHA.";
  if (c.state === "invalid_response") return "العنوان بيرد بس مش WAHA: غالبًا WAHA_BASE_URL بيشاور على صفحة تانية. حط عنوان خدمة WAHA الأساسي بس (من غير /dashboard أو /api).";
  if (c.state !== "unreachable") return null;
  return ({
    timeout: "WAHA ما ردّش خلال 9 ثواني. لو شغّال على Render أو Railway مجاني فهو غالبًا نايم: افتح عنوانه في المتصفح عشان يصحى، أو شغّله على خطة ما بتنامش. واتأكد إن الخدمة شغالة (Running).",
    dns: "العنوان مش موجود على الإنترنت: راجع كتابة WAHA_BASE_URL حرف حرف (مثلًا https://waha-xxxx.up.railway.app).",
    refused: "السيرفر موجود بس ما فيش حاجة شغالة على البورت ده: اتأكد إن WAHA شغّال، وإن الدومين العام متوصّل بالبورت 3000.",
    reset: "الاتصال اتقفل في النص: غالبًا البورت غلط أو WAHA بيعيد التشغيل. راجع Logs الخدمة.",
    tls: "شهادة HTTPS بتاعة WAHA مش سليمة. استخدم الدومين اللي المنصة بتديهولك (اللي فيه https جاهز).",
    bad_url: "WAHA_BASE_URL مكتوب غلط: لازم يبدأ بـ https:// ومن غير مسافات.",
    private_url: "WAHA_BASE_URL عنوان داخلي (localhost أو IP محلي). Vercel ما يقدرش يوصله: لازم رابط https عام.",
  } as Record<string, string>)[c.reason ?? ""] ?? "Vercel مش قادر يوصل لـ WAHA. افتح WAHA_BASE_URL/api/server/status في المتصفح وشوف بيرد ولا لأ.";
}

/** ✈️ Telegram: free and official. One env var (TELEGRAM_BOT_TOKEN) and one click here. */
function TelegramAdmin() {
  const [d, setD] = useState<Awaited<ReturnType<typeof adminApi.telegram>> | null>(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => adminApi.telegram().then(setD).catch(() => setErr(true));
  useEffect(() => { load(); }, []);
  const row = (k: string, v: unknown) => <div key={k} className="row between small" style={{ gap: 8 }}><span className="muted">{k}</span><b dir="ltr">{v === true ? "✓" : v === false || v === null ? "✗" : String(v)}</b></div>;
  const hint = (text: string) => <p className="small" style={{ margin: 0, padding: "8px 10px", borderRadius: 10, background: "var(--hl-soft)" }}>💡 {text}</p>;
  async function setup() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminApi.telegramSetup();
      setMsg(`✅ البوت @${r.bot ?? ""} اتفعّل ومربوط بالموقع.`);
      await load();
    } catch {
      setMsg("❌ التفعيل ما نفعش. اتأكد إن TELEGRAM_BOT_TOKEN صح وإنك عملت Redeploy.");
    } finally {
      setBusy(false);
    }
  }
  if (err) return <div className="error small">مقدرناش نجيب حالة تيليجرام. جرّب تاني.</div>;
  if (!d) return <p className="muted">…</p>;
  const ready = d.configured && d.webhookSet && d.tables;
  return (
    <section className="card stack" style={{ gap: 6, borderColor: "#229ED9" }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <b>✈️ تيليجرام {ready ? "— شغّال ✅" : ""}</b>
        {d.bot && <a className="small" href={`https://t.me/${d.bot}`} target="_blank" rel="noreferrer" dir="ltr">@{d.bot}</a>}
      </div>
      {row("TELEGRAM_BOT_TOKEN", d.token && d.configured)}
      {d.configured && row("البوت", d.bot ? `@${d.bot}` : null)}
      {d.configured && row("مربوط بالموقع (webhook)", !!d.webhookSet)}
      {d.configured && row("جداول تيليجرام", !!d.tables)}
      {d.configured && d.tables && row("طلاب ربطوا تيليجرام", d.linked ?? 0)}
      {d.configured && d.tables && row("رسايل واردة (24 س)", d.last24h?.in ?? 0)}
      {!!d.last24h?.failed && row("فشل إرسال (24 س)", d.last24h.failed)}
      {!d.token && hint("افتح تيليجرام ← ابعت /newbot لـ @BotFather ← خد المفتاح وحطه في فيرسل باسم TELEGRAM_BOT_TOKEN ← Redeploy ← ارجع هنا.")}
      {d.token && !d.configured && hint("TELEGRAM_BOT_TOKEN مكتوب غلط. انسخه تاني من @BotFather بالظبط (شكله 123456789:AA…).")}
      {d.configured && !d.bot && hint(d.apiError?.includes("401") ? "تيليجرام رفض المفتاح: غالبًا اتلغى. ابعت /token لـ @BotFather وخد مفتاح جديد." : "مقدرناش نوصل لتيليجرام دلوقتي. جرّب تاني بعد دقيقة.")}
      {d.configured && d.tables === false && hint("شغّل ملف supabase/migrations/0024_telegram.sql في Supabase ← SQL Editor.")}
      {d.configured && d.bot && !d.webhookSet && hint("فاضل خطوة واحدة: دوس «فعّل البوت» تحت.")}
      {d.lastError && hint(`آخر خطأ من تيليجرام: ${d.lastError.message}`)}
      {d.configured && d.bot && <button className="btn primary" disabled={busy} onClick={setup}>{busy ? "…" : d.webhookSet ? "إعادة تفعيل البوت" : "🚀 فعّل البوت"}</button>}
      {msg && <p className="small" style={{ margin: 0 }}>{msg}</p>}
    </section>
  );
}

function WhatsAppAdmin() {
  const [d, setD] = useState<Awaited<ReturnType<typeof adminApi.whatsapp>> | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    adminApi.whatsapp().then(setD).catch(() => setErr(true));
  }, []);
  if (err) return <div className="error small">مقدرناش نجيب حالة واتساب. جرّب تفتح تبويب واتساب مرة تانية.</div>;
  if (!d) return <p className="muted">…</p>;
  const row = (k: string, v: unknown) => <div key={k} className="row between small" style={{ gap: 8 }}><span className="muted">{k}</span><b dir="ltr">{v === true ? "✓" : v === false || v === null ? "✗" : String(v)}</b></div>;
  return (
    <div className="stack">
      <section className="card stack" style={{ gap: 6 }}>
        <b>{d.configured ? "إعدادات واتساب موجودة" : "إعدادات واتساب ناقصة"}</b>
        {Object.entries(d.env ?? {}).map(([k, v]) => row(k, v))}
        {row("webhook URL", d.webhook)}
        {row("جداول الربط", d.tables)}
        {d.connection && (
          <>
            {row(d.provider === "meta" ? "الاتصال بواتساب الرسمي (Meta)" : "وصول خادم توقّع إلى WAHA", ({
              reachable: "متاح", http_error: `HTTP ${d.connection.httpStatus}`, redirect: `تحويل ${d.connection.httpStatus}`,
              unreachable: "تعذّر الاتصال", invalid_response: "استجابة غير متوقعة", not_configured: "الإعدادات ناقصة",
            } as Record<string, string>)[d.connection.state] ?? d.connection.state)}
            {d.connection.sessionStatus && row(d.provider === "meta" ? "حالة الرقم" : "حالة جلسة WAHA", d.connection.sessionStatus)}
            {d.provider === "meta" ? metaHint(d.connection) && <p className="small" style={{ margin: 0, padding: "8px 10px", borderRadius: 10, background: "var(--hl-soft)" }}>💡 {metaHint(d.connection)}</p> : wahaHint(d.connection) && <p className="small" style={{ margin: 0, padding: "8px 10px", borderRadius: 10, background: "var(--hl-soft)" }}>💡 {wahaHint(d.connection)}</p>}
            {d.connection.state === "reachable" && row("استقبال رسائل على عنوان توقّع", d.connection.messageWebhook ?? "غير معروف")}
          </>
        )}
      </section>
      <div className="adm-kpis">
        <div><b>{d.linked}</b><span>طالب ربط واتساب</span></div>
        <div><b>{d.last24h.in}</b><span>رسايل واردة (24 س)</span></div>
        <div><b>{d.last24h.out}</b><span>محاولات إرسال (24 س)</span></div>
        <div><b>{d.last24h.failed}</b><span>فشل إرسال</span></div>
      </div>
      {!!d.traces?.length && <section className="card stack">
        <h3>تتبّع رسائل واتساب</h3>
        <p className="muted small">القبول يعني إن مزوّد واتساب استلم طلب الإرسال. تأكيد وصول الرسالة للطالب يحتاج إيصال تسليم من المزوّد.</p>
        {d.traces.map((trace) => <details key={trace.trace_id}><summary>{new Date(trace.created_at).toLocaleString("ar-EG")} · {trace.trace_id.slice(0, 8)}</summary>
          <ol><li>استلام الرسالة</li><li>نتيجة المعالجة · <code>{trace.status}</code></li>
          <li>طلبات إرسال مقبولة · {trace.accepted_count} · فشل · {trace.failed_count}</li></ol>
          <small>زمن المعالجة · {trace.elapsed_ms} ملّي ثانية</small>
        </details>)}
      </section>}
      {d.errors.length > 0 && (
        <section className="card stack" style={{ gap: 4 }}>
          <b>آخر الأخطاء</b>
          {d.errors.map((e, i) => <div key={i} className="small" dir="ltr">{new Date(e.created_at).toLocaleString()} · {e.direction} · {e.error}</div>)}
        </section>
      )}
    </div>
  );
}
