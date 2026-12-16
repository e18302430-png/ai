import { lazyRetry, warmScreens } from "./lib/lazy";
import { AiGateBanner } from "./ui/AiGateBanner";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { saveStudyDraft, takeStudyDraft, type StudyDraft } from "./screens/TutorStart";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { finishNativeGoogle } from "./lib/nativeLogin";
import { goBack, installNav, pushRoute, reArm, replaceRoute, setNavHandlers, useBackLayer } from "./lib/nav";
import { dict } from "./lib/i18n";
import { analyze, ApiError, cancelAnalysisOnServer, fetchSaved, getQuota, health, sendWelcome, type AnalyzeInput } from "./lib/api";
import { loadPending, savePending, PENDING_MAX_MS, type PendingJob } from "./lib/pending";
import { JobBanner } from "./ui/JobBanner";
import * as store from "./lib/store";
import { claimPendingRef, cloud, consumeEmailLink, loadProfile, signOut, supabase, updateProfile, type Profile } from "./lib/supabase";
import type { Lang, QuotaStatus, SavedAnalysis } from "./lib/types";
import { toISODate } from "./lib/plan";
import { LangCtx } from "./ui/context";
import { Shell, type MainTab } from "./ui/Shell";
import { Landing } from "./screens/Landing";
import { hideBoot } from "./lib/boot";
import type { Tab } from "./screens/Result";
import { decodePlace, placeLabel } from "./lib/studentProfile";
import { installCopyFingerprint } from "./lib/fingerprint";
import { exitAsked, installProblemTracking, trackVisit } from "./lib/track";
import { ExitAsk } from "./ui/ExitAsk";
import { captureFamily } from "./lib/family";
import { choosePlan, PLAN, PAY_INSTAPAY, PAY_VODAFONE_CASH, SUPPORT_WHATSAPP, TOFAS_PRACTICE, waLink } from "./lib/config";
import { TOFAS_SUBJECT_AR } from "./lib/tofas";
import { setParentFacts } from "./lib/paywall";
import { Watermark } from "./ui/Watermark";
import { markStudyDay } from "./lib/streak";
import type { StartIntent } from "./ui/StartGate";
import { markQueueSeen, seenQueue, type QueuedJob } from "./ui/QueuedCard";
import { BrandIntro } from "./ui/BrandIntro";
import { shouldPlayIntro } from "./lib/intro";
import { PROMISE_INTRO, PromiseIntro, markPromiseSeen, promiseSeen } from "./ui/PromiseIntro";
import { forgetRoute, rememberRoute, savedRoute } from "./lib/lastRoute";
import { lastGoal, lastPath, makeGoal, rememberGoal, rememberPath } from "./lib/goal";
import { carryOver, currentVersions, existingSubject, priorHints } from "./lib/library";
import type { StudyTarget } from "./lib/types";
import type { StudyGoal, StudyContext } from "./lib/studyFlow";
import { ensureExamFromAnalysis, listExams, listLectures, type Exam, type Lecture } from "./lib/schedule";

// Screens a signed-in student needs load on demand, so the landing page stays light.
const Learn = lazyRetry(() => import("./screens/Learn").then((m) => ({ default: m.Learn })));
const AskAnything = lazyRetry(() => import("./screens/AskAnything").then((m) => ({ default: m.AskAnything })));
const LectureTool = lazyRetry(() => import("./screens/LecturePage").then((m) => ({ default: m.LectureTool })));
const Onboarding = lazyRetry(() => import("./screens/Onboarding").then((m) => ({ default: m.Onboarding })));
const Home = lazyRetry(() => import("./screens/Home").then((m) => ({ default: m.Home })));
const PlanAll = lazyRetry(() => import("./screens/PlanAll").then((m) => ({ default: m.PlanAll })));
const Progress = lazyRetry(() => import("./screens/Progress").then((m) => ({ default: m.Progress })));
const NewAnalysis = lazyRetry(() => import("./screens/NewAnalysis").then((m) => ({ default: m.NewAnalysis })));
const Processing = lazyRetry(() => import("./screens/Processing").then((m) => ({ default: m.Processing })));
const Settings = lazyRetry(() => import("./screens/Settings").then((m) => ({ default: m.Settings })));
const Tools = lazyRetry(() => import("./screens/Tools").then((m) => ({ default: m.Tools })));
const Support = lazyRetry(() => import("./screens/Support").then((m) => ({ default: m.Support })));
const Checkout = lazyRetry(() => import("./screens/Checkout").then((m) => ({ default: m.Checkout })));
const AdminPanel = lazyRetry(() => import("./screens/AdminPanel").then((m) => ({ default: m.AdminPanel })), { admin: true });
const ParentPage = lazyRetry(() => import("./screens/ParentPage").then((m) => ({ default: m.ParentPage })));
const ChallengePage = lazyRetry(() => import("./screens/ChallengePage").then((m) => ({ default: m.ChallengePage })));
const Schedule = lazyRetry(() => import("./screens/Schedule").then((m) => ({ default: m.Schedule })));
const Room = lazyRetry(() => import("./screens/Room").then((m) => ({ default: m.Room })));
const Suggestions = lazyRetry(() => import("./screens/Suggestions").then((m) => ({ default: m.Suggestions })));
const Bank = lazyRetry(() => import("./screens/Bank").then((m) => ({ default: m.Bank })));
const WelcomeParty = lazyRetry(() => import("./ui/WelcomeParty").then((m) => ({ default: m.WelcomeParty })));
const WelcomeTour = lazyRetry(() => import("./ui/WelcomeTour").then((m) => ({ default: m.WelcomeTour })));
const Ready = lazyRetry(() => import("./screens/Ready").then((m) => ({ default: m.Ready })));
const StartGate = lazyRetry(() => import("./ui/StartGate").then((m) => ({ default: m.StartGate })));
const Result = lazyRetry(() => import("./screens/Result").then((m) => ({ default: m.Result })));
const SharedReadingList = lazyRetry(() => import("./ui/ReadingList").then((m) => ({ default: m.SharedReadingList })));

/** What the student launched from «ابدأ بموادك» — shown live while the pipeline runs. */
export interface Launch { intent: StartIntent; files: { name: string; kind: string; pages: number | null }[]; /** Several subjects uploaded at once: which one this is. */ batch?: { n: number; total: number; subject: string } }

/** Where each «عايز تعمل إيه؟» choice lands once the material is understood. */
const TAB_FOR: Record<StartIntent, Tab | undefined> = {
  papers: "papers", explain: "tutor", teach: "tutor", practice: "qbank", cards: "cards", summary: "summary",
  map: "map", exam: "exam", rescue: "route", route: "route", plan: "plan", book: undefined,
};

type Route =
  | { name: MainTab; post?: string; ask?: { subject: string; topic: string }; draft?: StudyDraft; bookJobId?: string; bookFile?: File; resumeReading?: boolean; attemptId?: string; ticket?: string; tool?: "scan" | "nafas" | "parent" | "focus" | "book" | "calc" }
  | { name: "reading"; id: string }
  | { name: "ask"; seed?: string }
  | { name: "new" }
  | { name: "processing"; launch?: Launch }
  | { name: "result"; id: string; tab?: Tab; taskId?: string }
  | { name: "ready"; id: string; tab?: Tab; others: number };

const BOTTOM_NAV: string[] = ["home", "learn", "lectures", "bank", "room", "suggestions", "schedule", "plan", "progress", "tools", "support", "settings", "admin", "checkout"];
/** The admin chose to look at their own student account in this tab (else they land on /admin). */
const studentView = () => { try { return sessionStorage.getItem("tawaqqa.studentView") === "1"; } catch { return false; } };
const setStudentView = (on: boolean) => { try { if (on) sessionStorage.setItem("tawaqqa.studentView", "1"); else sessionStorage.removeItem("tawaqqa.studentView"); } catch { /* private mode */ } };
captureFamily();
/** «👨‍👩‍👦 تقرير ولي الأمر»: /p/<token> — public, no account. */
const parentToken = location.pathname.match(/^\/p\/([A-Za-z0-9_-]{34})\/?$/)?.[1] ?? null;
const challengeId = location.pathname.match(/^\/c\/([A-Za-z0-9]{6,12})\/?$/)?.[1] ?? null;

type AuthState = "loading" | "signed_out" | "need_profile" | "suspended" | "ready";

/** Product review (ICE #2): no forced upload window when Home asks «إيه أكتر حاجة مضايقاك؟» first. false = the old forced window. */
const FIRST_ASK_FIRST = true;

export default function App() {
  const [settings, setSettings] = useState<store.Settings>(store.DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [auth, setAuth] = useState<AuthState>(cloud ? "loading" : "ready");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [route, setRoute] = useState<Route>(() => {
    // «🔔 حد رد على سؤالك» (Telegram) → ?room=<post id> opens that thread in «أوضة الدفعة».
    const q = new URLSearchParams(location.search);
    // «🛟 محتاج مساعدة في الاشتراك؟» (Telegram/email) → ?go=checkout opens the subscribe page.
    if (q.get("go") === "checkout") {
      // &plan=… (from «موظف الاشتراكات»): Checkout opens on the plan that fits their exam date.
      const plan = q.get("plan");
      if (plan === "exam_pass" || plan === "monthly" || plan === "all") choosePlan(plan);
      q.delete("go");
      q.delete("plan");
      history.replaceState(history.state, "", location.pathname + (q.size ? `?${q}` : ""));
      return { name: "checkout" };
    }
    // «✅ تم الرد على رسالتك» (email) → ?go=support opens the support page with the reply.
    // &t=<ticket> opens that very conversation. Kept for 30 minutes so it survives logging in (Google leaves the page).
    if (q.get("go") === "support") {
      const t = q.get("t");
      const ticket = t && /^[0-9a-f-]{36}$/i.test(t) ? t : undefined;
      q.delete("go");
      q.delete("t");
      history.replaceState(history.state, "", location.pathname + (q.size ? `?${q}` : ""));
      try {
        localStorage.setItem("tw_support_link", JSON.stringify({ ticket, at: Date.now() }));
      } catch {
        /* private mode */
      }
      return { name: "support", ticket };
    }
    try {
      const saved = JSON.parse(localStorage.getItem("tw_support_link") ?? "null") as { ticket?: string; at: number } | null;
      if (saved && Date.now() - saved.at < 30 * 60_000) return { name: "support", ticket: saved.ticket };
    } catch {
      /* ignore */
    }
    const post = q.get("room");
    // A reload reopens the subject/page the student was on (this tab only; lib/lastRoute.ts), else «الرئيسية».
    if (!post || !/^[0-9a-f-]{36}$/i.test(post)) return (savedRoute() as Route | null) ?? { name: "home" };
    q.delete("room");
    history.replaceState(history.state, "", location.pathname + (q.size ? `?${q}` : ""));
    return { name: "room", post };
  });
  const [items, setItems] = useState<SavedAnalysis[]>([]);
  // Once the app knows who this is and is idle: fetch every screen ahead of time (instant pages, deploy-proof).
  useEffect(() => {
    if (auth === "loading") return;
    if (auth !== "signed_out") hideBoot(); // a signed-in student never keeps the landing's boot shell
    // A visitor from a Reel (signed out) on a slow phone: the landing gets the network first.
    const t = setTimeout(() => warmScreens({ admin: profile?.role === "admin" }), auth === "signed_out" ? 8000 : 1200);
    return () => clearTimeout(t);
  }, [auth, profile?.role]);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  // Back from Paymob's page (?paid=paymob&success=…): the signed webhook is what activates; this only shows progress.
  const [paidReturn, setPaidReturn] = useState<null | "checking" | "done" | "failed">(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("paid") !== "paymob") return null;
    history.replaceState(history.state, "", location.pathname);
    return q.get("success") === "false" ? "failed" : "checking";
  });
  useEffect(() => {
    if (paidReturn !== "checking") return;
    let tries = 0;
    const id = window.setInterval(() => {
      tries++;
      void getQuota().then((q) => {
        if (q) setQuota(q);
        if (q?.paid) { setPaidReturn("done"); window.clearInterval(id); }
        else if (tries >= 15) { setPaidReturn("failed"); window.clearInterval(id); }
      });
    }, 3000);
    return () => window.clearInterval(id);
  }, [paidReturn]);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [upload, setUpload] = useState<{ done: number; total: number } | null>(null);
  const [sched, setSched] = useState<{ lectures: Lecture[]; exams: Exam[] }>({ lectures: [], exams: [] });
  const [guideGoal, setGuideGoal] = useState<StudyGoal>();
  const [welcome, setWelcome] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [hasBooks, setHasBooks] = useState<boolean | null>(null);
  /** «⏳ طابور التحليل»: this student's analyses the server is still retrying (or gave up on lately). */
  const [queued, setQueued] = useState<QueuedJob[]>([]);
  // «ارفع أول صورة» from the activation email/Telegram (?start=upload) opens the upload screen straight away.
  const [gateOpen, setGateOpen] = useState(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("start") !== "upload") return false;
    q.delete("start");
    history.replaceState(history.state, "", location.pathname + (q.size ? `?${q}` : ""));
    try { localStorage.removeItem("tawaqqa.gateSkip.v1"); } catch { /* private mode */ }
    return true;
  });
  /** «➕ ضيف لمادة X»: the gate opens with that subject's name filled in. */
  const [gatePreset, setGatePreset] = useState<string | undefined>();
  /** The one-time tour right after the account is created. */
  const [tour, setTour] = useState(false);
  /** «اتعرّف على توقّع»: once, right after signup, before the first upload. */
  const [promise, setPromise] = useState(false);
  const showTour = () => setTour(true);
  const tourKey = `tawaqqa.tour.v1:${profile?.id ?? "local"}`;
  /**
   * Remembered on the ACCOUNT (Supabase user metadata), not only in this browser: a second login,
   * another phone or a cleared cache never shows the tour again or forces «ارفع موادك» again.
   * null = not read yet (nothing is forced until we know).
   */
  const [account, setAccount] = useState<{ tour: boolean; started: boolean } | null>(cloud ? null : { tour: false, started: false });
  const [, bumpTour] = useState(0);
  const markStarted = useCallback(() => {
    try { localStorage.setItem(`tawaqqa.started.v1:${loadedFor.current ?? "local"}`, "1"); } catch { /* private mode */ }
    setAccount((a) => (a?.started ? a : { tour: false, ...(a ?? {}), started: true }));
    if (cloud) supabase?.auth.updateUser({ data: { tawaqqa_started: true } }).catch(() => {});
  }, []);
  const endTour = () => { setTour(false); try { localStorage.setItem(tourKey, "1"); } catch { /* private mode */ } setAccount((a) => ({ started: false, ...(a ?? {}), tour: true })); if (cloud) supabase?.auth.updateUser({ data: { tawaqqa_tour: true } }).catch(() => {}); bumpTour((n) => n + 1); };
  // The tour never opens on its own any more: upload comes first (it's still one tap away in Settings/Home).
  // «مش معايا ملفات دلوقتي»: remembered per device so the upload screen doesn't block them again.
  // Why the student landed on the subscription page (e.g. the free analysis is used up).
  const [checkoutNote, setCheckoutNote] = useState<string | null>(null);
  // Tapping «المزيد» while inside a tool goes back to the tools list.
  const [toolsNonce, setToolsNonce] = useState(0);
  const [gateSkipped, setGateSkipped] = useState(() => { try { return localStorage.getItem("tawaqqa.gateSkip.v1") === "1"; } catch { return false; } });
  const skipGate = () => { try { localStorage.setItem("tawaqqa.gateSkip.v1", "1"); } catch { /* private mode */ } setGateSkipped(true); };
  const tourOpen = tour;
  const [intro, setIntro] = useState(shouldPlayIntro);
  const [gateHidden, setGateHidden] = useState(false);
  /** The upload window kept (hidden) behind «اشترك» so the picked files survive the payment. */
  const [gateParked, setGateParked] = useState(false);
  // Left «اشترك» without paying: let the parked window go, exactly as before.
  useEffect(() => {
    if (gateParked && route.name !== "checkout") { setGateParked(false); setGateHidden(false); }
  }, [route.name, gateParked]);
  // The hold on Home for a brand-new student (below) never lasts more than a few seconds, even offline.
  const [settleOver, setSettleOver] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const guideKey = `tawaqqa.firstStudy.v1:${profile?.id ?? "local"}`;
  const [entryLink] = useState(() => {
    const params = new URLSearchParams(location.search);
    const valid = (kind: string | null, id: string | null) =>
      (kind === "book" || kind === "reading") && id && /^[a-f0-9-]{36}$/i.test(id) ? { kind, id } : null;
    const link = valid("reading", params.get("reading")) ?? valid("book", params.get("book"));
    try {
      if (link) sessionStorage.setItem("tawaqqa.entryLink", JSON.stringify(link));
      const stored = JSON.parse(sessionStorage.getItem("tawaqqa.entryLink") ?? "null");
      return link ?? valid(stored?.kind, stored?.id) ?? valid("book", sessionStorage.getItem("tawaqqa.pendingBook"));
    } catch { return link; }
  });
  const openedLink = useRef(false);
  const pendingStudy = useRef<StudyDraft | null>(null);
  /** Subjects created in this session (kept even if a stale refresh doesn't list them yet). */
  const justMade = useRef(new Set<string>());
  /** The last subject that finished in the current multi-subject upload (null when none did yet). */
  const batchOk = useRef<{ id: string; subject: string; count: number } | null>(null);
  /** The signed-in student whose data is loaded — a repeated SIGNED_IN for the same account reloads nothing. */
  const loadedFor = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // The analysis in flight survives leaving the page or a reload (see lib/pending.ts + JobBanner).
  const [pending, setPendingState] = useState<PendingJob | null>(() => loadPending());
  const [doneJob, setDoneJob] = useState<{ id: string; subject: string } | null>(null);
  // «⏳ طابور التحليل»: the AI was busy, the server saved the analysis and will finish it on its own.
  const [queuedNote, setQueuedNote] = useState<string | null>(null);
  const inFlight = useRef(false);
  const lastLaunch = useRef<Launch | undefined>(undefined);
  const setPending = (job: PendingJob | null) => { savePending(job); setPendingState(job); };

  const t = dict[settings.lang];
  const ctx = useMemo(() => ({ lang: settings.lang, t }), [settings.lang, t]);
  // «📈 الزيارات»: one visit per page per session (signed in or not), and app crashes for the admin.
  useEffect(() => { installProblemTracking(); }, []);
  useEffect(() => {
    if (auth === "loading") return;
    trackVisit(auth === "ready" ? route.name : auth === "signed_out" ? "landing" : auth);
  }, [auth, route.name]);
  // «🚪 ليه بيمشوا»: leaving the subscribe page (back, a tab, anywhere) without paying → one honest question.
  const [exitOpen, setExitOpen] = useState(false);
  const prevRoute = useRef(route.name);
  useEffect(() => {
    const was = prevRoute.current;
    prevRoute.current = route.name;
    if (was !== "checkout" || route.name === "checkout" || auth !== "ready") return;
    const paid = profile?.paid_until && new Date(profile.paid_until) > new Date();
    if (!paid && !exitAsked()) setExitOpen(true);
  }, [route.name]); // eslint-disable-line react-hooks/exhaustive-deps
  // Most students leave the subscribe page by closing the tab (no route change), so they never saw the question:
  // remember the visit, and ask once the next time they open the app without having paid.
  useEffect(() => {
    if (route.name === "checkout") { try { localStorage.setItem("tawaqqa.checkoutSeen", String(Date.now())); } catch { /* private mode */ } }
  }, [route.name]);
  useEffect(() => {
    if (auth !== "ready" || route.name === "checkout") return;
    let seen = 0;
    try { seen = Number(localStorage.getItem("tawaqqa.checkoutSeen")) || 0; } catch { return; }
    const paid = profile?.paid_until && new Date(profile.paid_until) > new Date();
    if (!seen || paid || exitAsked() || Date.now() - seen < 20 * 60_000) return;
    const t = setTimeout(() => { try { localStorage.removeItem("tawaqqa.checkoutSeen"); } catch { /* private mode */ } setExitOpen(true); }, 4000);
    return () => clearTimeout(t);
  }, [auth]); // eslint-disable-line react-hooks/exhaustive-deps
  // One entry per subject (newest upload) for lists, plans and progress; older uploads stay openable.
  const current = useMemo(() => currentVersions(items), [items]);

  // The parent message («ابعت لولي أمرك») quotes the student's real study: subjects, top lessons, next exam.
  useEffect(() => {
    const now = Date.now();
    const fromSchedule = sched.exams.map((e) => ({ subject: e.subject, at: new Date(e.exam_at).getTime() }));
    const fromAnalyses = current.map((a) => ({ subject: a.result.meta.subject, at: new Date(a.examDate || a.result.meta.examDate || "").getTime() }));
    const next = [...fromSchedule, ...fromAnalyses].filter((e) => Number.isFinite(e.at) && e.at > now).sort((a, b) => a.at - b.at)[0];
    const top = current[0]?.result;
    setParentFacts({
      subjects: [...new Set(current.map((a) => a.result.meta.subject).filter(Boolean))],
      topSubject: top?.meta.subject ?? "",
      topTopics: top ? top.topics.slice(0, 3).map((t) => t.name) : [],
      exam: next ? { subject: next.subject, days: Math.max(1, Math.ceil((next.at - now) / 86_400_000)) } : null,
    });
  }, [current, sched.exams]);
  useEffect(() => {
    if (auth !== "ready") return;
    setParentFacts({ level: profile?.level ?? null });
    void import("./lib/cloudData").then((m) => m.paySettings({ vodafone_cash: PAY_VODAFONE_CASH, instapay: PAY_INSTAPAY })).then((s) => setParentFacts({ vodafone: s.vodafone_cash })).catch(() => {});
  }, [auth, profile?.level]);
  const refreshSchedule = useCallback(async () => setSched({ lectures: await listLectures(), exams: await listExams() }), []);
  const refreshData = useCallback(async () => {
    getQuota().then(setQuota);
    refreshSchedule();
    let fresh: SavedAnalysis[];
    try {
      fresh = await store.listAnalyses();
    } catch (e) {
      console.error("couldn't load subjects", e);
      return; // keep what's on screen; the gate only opens once we KNOW there's nothing
    }
    // Never drop a subject this session just created: a refresh that started before the server stored it
    // (Supabase re-announces SIGNED_IN when the student comes back from the camera or file picker)
    // used to wipe it and send the student back to «ابدأ بموادك».
    setItems((current) => {
      const known = new Set(fresh.map((x) => x.result.id));
      return [...current.filter((x) => justMade.current.has(x.result.id) && !known.has(x.result.id)), ...fresh];
    });
    setDataLoaded(true);
    if (fresh.length) markStarted();
    if (cloud && supabase) {
      // Anything ever sent for analysis (even one that failed) means the student already started: never force the gate again.
      supabase.from("analysis_jobs").select("id", { count: "exact", head: true }).then(({ count, error }) => { if (!error && (count ?? 0) > 0) markStarted(); });
      // Waiting in the retry queue = already started too; Home shows it instead of «ارفع أول ملف».
      const done = new Set(fresh.map((x) => x.result.id));
      supabase.from("analysis_queue").select("job_id,meta,status,next_at,created_at,updated_at").in("status", ["pending", "running", "failed", "done"])
        .gte("created_at", new Date(Date.now() - 2 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(8)
        .then(({ data, error }) => {
          if (error || !data) return; // older database without the queue table: nothing to show
          const seen = seenQueue();
          const recent = (r: { updated_at?: string | null; created_at: string }) => Date.now() - Date.parse(r.updated_at || r.created_at) < 86_400_000;
          const rows = (data as { job_id: string; meta: { subject?: string } | null; status: QueuedJob["status"] | "done"; next_at: string; created_at: string; updated_at?: string | null }[])
            // «✅ جهز»: a queued one that finished shows once (until opened or dismissed); the rest leave when done.
            .filter((r) => (r.status === "done" ? done.has(r.job_id) && recent(r) : !done.has(r.job_id)) && !seen.has(r.job_id))
            .filter((r) => r.status !== "failed" || recent(r)) // a failure notice clears by itself after a day
            .map((r) => ({ id: r.job_id, subject: r.meta?.subject ?? "", status: (r.status === "done" ? "ready" : r.status) as QueuedJob["status"], next_at: r.next_at }));
          // A failed one stops mattering once that subject exists (uploaded again and done).
          const subjects = new Set(fresh.map((x) => x.result.meta.subject));
          const live = rows.filter((r) => r.status !== "failed" || !subjects.has(r.subject));
          setQueued(live);
          if (live.some((r) => r.status !== "failed")) markStarted();
        }, () => {});
      // A student who only uploaded a whole book has materials too.
      supabase.from("book_jobs").select("id", { count: "exact", head: true }).then(({ count, error }) => setHasBooks(error ? true : (count ?? 0) > 0));
    } else setHasBooks(false);
  }, [refreshSchedule, markStarted]);

  /* ---------- boot ---------- */
  useEffect(() => {
    store.getSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
    health().then((h) => setDemo(!!h?.mock));
    if (!cloud) {
      refreshData();
      return;
    }
    const resolve = async () => {
      let p: Profile | null;
      try {
        p = await loadProfile();
      } catch {
        // Connection hiccup: stay where we are (still signed in) and try again shortly.
        window.setTimeout(resolve, 4000);
        return;
      }
      setProfile(p);
      if (!p) {
        loadedFor.current = null;
        // Forget the previous account completely, so the next one never inherits its «already started».
        setAccount(null); setDataLoaded(false); setHasBooks(null); setItems([]);
        return setAuth("signed_out");
      }
      if ((p as Profile & { status?: string }).status === "suspended") return setAuth("suspended");
      installCopyFingerprint(p.id);
      void claimPendingRef().catch(() => {});
      const meta = (await supabase!.auth.getUser().catch(() => null))?.data.user?.user_metadata ?? {};
      // A new device: bring back the goal the student chose at sign-up.
      if (!lastGoal() && typeof meta.tawaqqa_goal === "number") rememberGoal(makeGoal(meta.tawaqqa_goal));
      if (!lastPath() && (meta.tawaqqa_path === "pass" || meta.tawaqqa_path === "understand")) rememberPath(meta.tawaqqa_path);
      let localStarted = false;
      try { localStarted = !!localStorage.getItem(`tawaqqa.started.v1:${p.id}`) || !!localStorage.getItem(`tawaqqa.tour.v1:${p.id}`); } catch { /* private mode */ }
      setAccount({ tour: !!meta.tawaqqa_tour || localStarted, started: !!meta.tawaqqa_started || localStarted });
      // The track is saved only by onboarding, so it marks a finished profile (the phone is optional).
      if (!decodePlace(p.track)) return setAuth("need_profile");
      setAuth("ready");
      if (loadedFor.current === p.id) return;
      loadedFor.current = p.id;
      refreshData();
    };
    consumeEmailLink().finally(resolve);
    const { data } = supabase!.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") resolve();
    });
    return () => data.subscription.unsubscribe();
  }, [refreshData]);

  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === "ar" ? "rtl" : "ltr";
    if (settings.theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.dataset.theme = settings.theme;
    document.title = t.appName;
  }, [settings, t.appName]);

  /* ---------- «رجوع» (lib/nav.ts): every screen is one step in the phone/browser history ---------- */
  const routeKeys = useRef(new Map<number, Route>());
  const nextKey = useRef(1);
  const keyFor = (r: Route) => { const k = nextKey.current++; routeKeys.current.set(k, r); return k; };
  /** Another screen without a new step (redirects: «جاري التحليل» → «جاهز!», errors, deep links). */
  const swap = (r: Route) => { setRoute(r); replaceRoute(keyFor(r)); window.scrollTo({ top: 0 }); };
  const go = (r: Route) => {
    // Opening a subject, the tutor or a tool counts as a study day («🔥 سلسلة المذاكرة»).
    if (r.name === "result" || r.name === "learn" || r.name === "tools") markStudyDay();
    setRoute(r);
    pushRoute(keyFor(r));
    window.scrollTo({ top: 0 });
  };
  const [exitHint, setExitHint] = useState(false);
  const exitArmed = useRef(0);
  const authRef = useRef(auth);
  authRef.current = auth;
  const navHandlers = {
    onRoute: (k: number) => { const r = routeKeys.current.get(k) ?? { name: "home" as const }; setRoute(r); window.scrollTo({ top: 0 }); },
    onGuard: (): "moved" | "warn" | "exit" => {
      // Landing / sign-up have their own pages: the browser's normal back.
      if (authRef.current !== "ready") return "exit";
      if (routeRef.current.name !== "home") {
        const home: Route = { name: "home" };
        setRoute(home); reArm(keyFor(home)); window.scrollTo({ top: 0 });
        return "moved";
      }
      if (Date.now() - exitArmed.current < 2500) {
        setExitHint(false);
        if (Capacitor.isNativePlatform()) { reArm(keyFor(routeRef.current)); void CapApp.exitApp(); return "moved"; }
        return "exit";
      }
      exitArmed.current = Date.now();
      setExitHint(true);
      setTimeout(() => setExitHint(false), 2500);
      reArm(keyFor(routeRef.current));
      return "warn";
    },
  };
  setNavHandlers(navHandlers);
  useEffect(() => { installNav(keyFor(route), navHandlers); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (auth === "ready") rememberRoute(route); else if (auth === "signed_out") forgetRoute(); }, [route, auth]);
  // Popups close with back instead of taking the screen under them away.
  useEffect(() => {
    if (auth !== "ready") return;
    const t = window.setTimeout(() => setSettleOver(true), 4000);
    return () => clearTimeout(t);
  }, [auth]);
  // While something waits in the queue, look again every minute: the subject appears by itself when it's done.
  const waitingInQueue = queued.some((q) => q.status === "pending" || q.status === "running");
  useEffect(() => {
    if (!waitingInQueue || auth !== "ready") return;
    const t = window.setInterval(() => { if (document.visibilityState === "visible") refreshData(); }, 60_000);
    return () => clearInterval(t);
  }, [waitingInQueue, auth, refreshData]);
  useBackLayer(gateOpen && !gateHidden, () => { setGateOpen(false); setGateError(null); });
  useBackLayer(welcome && !gateOpen, () => { setWelcome(false); setGuideGoal(undefined); });
  useBackLayer(tourOpen, endTour);
  const prepareStudy = useCallback((draft: StudyDraft | null) => {
    pendingStudy.current = draft;
    if (draft) saveStudyDraft(draft);
    else takeStudyDraft();
  }, []);

  useEffect(() => {
    if (!loaded || auth !== "ready" || (!cloud && !settings.onboarded) || challengeId) return;
    if (entryLink && !openedLink.current) {
      openedLink.current = true;
      try { sessionStorage.removeItem("tawaqqa.entryLink"); sessionStorage.removeItem("tawaqqa.pendingBook"); } catch { /* Session only. */ }
      const url = new URL(location.href);
      url.searchParams.delete(entryLink.kind);
      window.history.replaceState(window.history.state, "", url);
      swap(entryLink.kind === "book" ? { name: "tools", tool: "book", bookJobId: entryLink.id } : { name: "reading", id: entryLink.id });
      return;
    }
    const stored = takeStudyDraft();
    const draft = pendingStudy.current ?? stored;
    pendingStudy.current = null;
    if (draft) swap({ name: "learn", draft });
  }, [loaded, auth, settings.onboarded]);

  // The «إيه هدفك؟» picker (WelcomeParty) no longer opens by itself after sign-up: it flashed before the upload
  // gate and confused new students. It opens only when asked for (startGuide).
  // Back onto a subject that was deleted: go home instead of a blank screen.
  useEffect(() => {
    if (dataLoaded && (route.name === "result" || route.name === "ready") && !items.some((x) => x.result.id === route.id)) swap({ name: "home" });
  }, [dataLoaded, route, items]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The upload gate replaces the first-run goal picker, so it never opens on top of the result. */
  function finishGuide() {
    try { localStorage.setItem(guideKey, "done"); } catch { /* Session state is enough. */ }
    setWelcome(false);
  }

  function startGuide(goal?: StudyGoal) {
    setGuideGoal(goal);
    setWelcome(true);
  }

  function chooseFirstStudy(goal: StudyGoal, choice: StudyContext) {
    try { localStorage.setItem(guideKey, "done"); } catch { /* Session state is enough. */ }
    setWelcome(false);
    setGuideGoal(undefined);
    switch (goal) {
      case "materials": return openNew();
      case "book": return go({ name: "tools", tool: "book" });
      case "understand": {
        if (choice.subject && choice.lesson) go({ name: "learn", draft: { subject: choice.subject.trim(), lesson: choice.lesson.trim() } });
        return;
      }
      case "lecture": return go({ name: "lectures" });
      case "plan": return go({ name: "schedule" });
      case "telegram": return go({ name: "settings" });
      case "exam":
      case "cards":
      case "summary":
      case "qbank": {
        if (choice.courseId) go({ name: "result", id: choice.courseId, tab: goal });
        return;
      }
      default: return goal satisfies never;
    }
  }

  const goHome = () => go({ name: "home" });
  const openNew = () => {
    setError(null);
    setFormKey((k) => k + 1);
    go({ name: "new" });
  };
  function cancelAnalysis() {
    abortRef.current?.abort();
    // Really cancel: the server stops the analysis and refunds the credit.
    const job = pending;
    if (job?.id) void cancelAnalysisOnServer(job.id).then(() => getQuota().then(setQuota));
    setPending(null);
    const current = routeRef.current;
    if (current.name === "processing" && current.launch) {
      setGateHidden(false);
      swap({ name: "home" });
    } else swap({ name: "new" });
  }

  // Android hardware back = one step back, exactly like the browser (lib/nav.ts). Leaving «جاري التحليل»
  // never cancels the analysis: it keeps running and the banner brings the student back.
  const routeRef = useRef(route);
  routeRef.current = route;
  /** Where the student was before «اشترك», so its «رجوع» goes back there (not always to Settings). */
  const beforeCheckout = useRef<Route | null>(null);
  if (route.name !== "checkout") beforeCheckout.current = route.name === "processing" || route.name === "new" ? { name: "home" } : route;
  useEffect(() => {
    // «ادخل بجوجل» in the Android app comes back as tawaqqa://login?cred=… (lib/nativeLogin).
    if (!Capacitor.isNativePlatform()) return;
    const sub = CapApp.addListener("appUrlOpen", ({ url }) => { void finishNativeGoogle(url); });
    void CapApp.getLaunchUrl().then((l) => { if (l?.url) void finishNativeGoogle(l.url); }).catch(() => {});
    return () => { void sub.then((h) => h.remove()); };
  }, []);
  useEffect(() => {
    const sub = CapApp.addListener("backButton", () => goBack());
    return () => {
      sub.then((h) => h.remove());
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const changeSettings = (s: store.Settings) => {
    setSettings(s);
    store.saveSettings(s);
    if (cloud && profile && s.lang !== profile.lang) updateProfile({ lang: s.lang });
  };

  const updateItem = useCallback((a: SavedAnalysis) => {
    setItems((xs) => xs.map((x) => (x.result.id === a.result.id ? a : x)));
    store.saveAnalysis(a);
  }, []);

  const toggleTask = useCallback((analysisId: string, taskId: string, done: boolean) => {
    setItems((xs) =>
      xs.map((x) => {
        if (x.result.id !== analysisId) return x;
        const next = { ...x, done: { ...x.done, [taskId]: done ? toISODate(new Date()) : false } };
        store.saveAnalysis(next);
        return next;
      }),
    );
  }, []);

  /** Returns whether it worked. final=false: one subject of several — save it and stay on «processing». */
  /**
   * Out of free analyses: zero AI tokens spent. The files never go to the AI; the student sees what we
   * received and what it turns into, and pays once for the term. (FREE_ANALYSES on the server sets the count.)
   */
  function payFirst(input: AnalyzeInput, launch?: Launch) {
    const ar = settings.lang === "ar";
    const files = launch?.files ?? [];
    const pages = files.reduce((n, f) => n + (f.pages ?? 0), 0);
    const subject = input.subject || launch?.batch?.subject || "";
    const exam = input.examDate ? Math.ceil((new Date(`${input.examDate}T09:00:00`).getTime() - Date.now()) / 86_400_000) : NaN;
    // Nothing was uploaded: say what the student picked, not «we received».
    const got = files.length
      ? (ar ? `اخترت ${files.length} ملف${pages ? ` (${pages} صفحة)` : ""}${subject ? ` لـ«${subject}»` : ""}. ` : `You picked ${files.length} file(s)${subject ? ` for "${subject}"` : ""}. `)
      : "";
    const when = Number.isFinite(exam) && exam > 0 ? (ar ? ` لحد امتحانك (فاضل ${exam} يوم)` : ` to your exam (${exam} days)`) : "";
    // From the upload window: keep it (hidden) with the files, and bring it back right after the payment.
    const park = !!launch?.files?.length;
    setGateOpen(false); setGateHidden(park); setGateParked(park);
    setCheckoutNote(ar
      ? `${got}التحليل + الأسئلة المتوقعة + خطتك بالساعة${when} مستنيينك: كل موادك للترم كله بـ${PLAN.egp} جنيه بس، مرة واحدة. ${park ? "بعد ما تبعت التحويل هنرجّعك لنفس الملفات على طول، من غير ما ترفعها تاني." : "بعد الدفع ارفع نفس الملفات تاني وهتتحلل على طول."}`
      : `${got}The analysis, likely questions and your hour plan${when} are one step away: every subject for the term, EGP ${PLAN.egp}. ${park ? "After you send the transfer we bring your files right back — no re-upload." : "After paying, upload the same files again and they're analysed right away."}`);
    swap({ name: "checkout" });
  }

  /**
   * Out of free analyses in the middle of a multi-subject upload: if an earlier subject of this same
   * upload already finished (that was the free one), show its result first instead of jumping to the
   * checkout, and say the other subjects need the subscription. Otherwise the usual offer.
   */
  function outOfFree(input: AnalyzeInput, launch?: Launch) {
    const done = batchOk.current;
    const b = launch?.batch;
    if (b && b.n > 1 && done) { // (items in this closure can be stale; the Ready screen reads the fresh list)
      const ar = settings.lang === "ar";
      const left = b.total - b.n + 1;
      setGateOpen(false); setGateHidden(false);
      setQueuedNote(ar
        ? `🎁 ${done.count > 1 ? `تحليلاتك المجانية جاهزة (${done.count} مواد، آخرها «${done.subject}»)` : `تحليلك المجاني اتعمل على «${done.subject}»`}. باقي موادك (${left}) محتاجة الاشتراك: ${PLAN.egp} جنيه للترم كله، من «اشترك» في أي وقت.`
        : `🎁 Your free analysis is ready${done.count > 1 ? ` (${done.count} subjects)` : ` for “${done.subject}”`}. The other ${left} subject(s) need the subscription: EGP ${PLAN.egp} for the term.`);
      swap({ name: "ready", id: done.id, others: done.count - 1 });
      return;
    }
    payFirst(input, launch);
  }

  async function runAnalysis(input: AnalyzeInput, intent?: StartIntent, launch?: Launch, goal?: StudyTarget, final = true): Promise<boolean> {
    setError(null);
    // Known to be out of free analyses: don't even upload (no storage, no tokens), go straight to the offer.
    if (cloud && quota && !quota.paid && profile?.role !== "admin" && quota.analysis && quota.analysis.remaining <= 0) {
      // Ask the server first: the student may have just been activated (Paymob, or by hand) with the app open.
      const fresh = await getQuota().catch(() => null);
      if (fresh) setQuota(fresh);
      if (!fresh || (!fresh.paid && (fresh.analysis?.remaining ?? 1) <= 0)) {
        outOfFree(input, launch);
        return false;
      }
    }
    go({ name: "processing", launch });
    const ctl = new AbortController();
    abortRef.current = ctl;
    const requestId = crypto.randomUUID();
    inFlight.current = true;
    lastLaunch.current = launch;
    setDoneJob(null);
    markStarted();
    setPending({ id: requestId, subject: input.subject || launch?.batch?.subject || "", startedAt: Date.now() });
    // Same subject as one the student already has → the new upload extends it (its lessons go along to
    // the analysis) and every bit of progress moves over: one subject, one place.
    const prev = existingSubject(items, input.subject);
    try {
      setUpload(null);
      const { result, quota } = await analyze({ ...input, hints: prev ? priorHints(prev.main, input.hints) : input.hints, requestId, onUpload: (done, total) => setUpload({ done, total }) }, ctl.signal);
      setPending(null);
      const fresh: SavedAnalysis = { result, mastery: {}, done: {}, examDate: input.examDate, ...(goal ? { extras: { goal } } : {}) };
      const saved = prev ? carryOver(prev.main, fresh) : fresh;
      justMade.current.add(result.id);
      if (!cloud) {
        await store.saveAnalysis(saved); // cloud: the server already stored it (and the exam date)
        await ensureExamFromAnalysis(result.meta.subject, input.examDate);
      } else if (goal || prev) void store.saveAnalysis(saved); // adds the goal / carried progress to the row the server created
      refreshSchedule();
      setItems((xs) => [saved, ...xs.filter((x) => x.result.id !== result.id)]);
      setQuota(quota);
      if (launch?.batch) batchOk.current = { id: result.id, subject: result.meta.subject, count: (batchOk.current?.count ?? 0) + 1 };
      if (!final) return true;
      try {
        if (intent === "rescue") sessionStorage.setItem("tawaqqa.routeMode", "rescue");
        // «اشرحلي الدروس» / «أشرح أنا وتصححلي» open the tutor already explaining the first lesson.
        if (intent === "explain" || intent === "teach") sessionStorage.setItem("tawaqqa.tutorStart", intent === "teach" ? "feynman" : "explain");
      } catch { /* The tab still opens. */ }
      setGateOpen(false);
      setGateHidden(false);
      setGateError(null);
      // «🎉 جاهز!» first: what we made, one clear next step, and where Home is. If the student went
      // somewhere else meanwhile, don't yank them back — the banner says it's ready.
      if (routeRef.current.name === "processing") {
        swap({ name: "ready", id: result.id, tab: intent ? TAB_FOR[intent] : undefined, others: launch?.batch ? launch.batch.total - 1 : 0 });
      } else setDoneJob({ id: result.id, subject: result.meta.subject });
      return true;
    } catch (e) {
      // «running»: the same analysis is already being made on the server (a retry) — keep waiting for it, no error.
      if (e instanceof ApiError && e.code === "running") return false;
      setPending(null);
      if ((e as Error).name === "AbortError") return false;
      const code = e instanceof ApiError ? e.code : "generic";
      // Out of free analyses: straight to the subscription page, not an error box with no way forward.
      if (code === "quota_exceeded") {
        outOfFree(input, launch);
        return false;
      }
      if (code === "queued") {
        const b = launch?.batch;
        const rest = b && b.n < b.total ? (settings.lang === "ar" ? ` وباقي المواد (${b.total - b.n}) ارفعها بعد شوية.` : ` Upload the other ${b.total - b.n} subject(s) a bit later.`) : "";
        setQueuedNote((settings.lang === "ar"
          ? `✅ استلمنا «${input.subject}» ورصيدك محفوظ. التحليل بياخد وقت أطول من المعتاد شوية، ومش لازم تستنى هنا: أول ما يخلص هيوصلك في «📬 صندوق توقّع» وعلى الإيميل (وتيليجرام لو مربوط).`
          : `✅ We've got “${input.subject}” and nothing was charged. The analysis is taking a bit longer than usual; no need to wait here: you'll get it in the in-app inbox, by email and Telegram as soon as it's done.`) + rest);
        setGateOpen(false);
        setGateHidden(false);
        swap({ name: "home" });
        refreshData(); // Home shows «⏳ في الطريق ليك» from the queue at once
        return false;
      }
      const message = (
        code === "quota_exceeded" ? t.err_quota
        : code === "network" || code === "offline" ? t.err_network
        : code === "upload_failed" || code === "missing_file" ? (settings.lang === "ar" ? "ملف من ملفاتك ماوصلش بعد كذا محاولة (غالبًا النت فصل). ملفاتك لسه موجودة هنا: دوس «ابدأ» تاني." : "A file didn't upload after several tries (connection). Your files are still here: press start again.")
        : code === "too_large" ? t.err_too_large
        : code === "unsupported_type" ? t.err_type
        : code === "ip_limit" || code === "global_limit" || code === "busy" || code === "rate_limited" ? t.err_busy
        : code === "unreadable" || code === "no_material" ? t.err_unreadable
        : code === "unauthorized" ? (settings.lang === "ar" ? "انتهت الجلسة. سجّل دخول تاني." : "Session expired. Sign in again.")
        : code === "device_limit" ? (settings.lang === "ar" ? "الحساب ده اتفتح من أجهزة كتير الأسبوع ده، فاتقفل مؤقتًا على جهاز جديد. الحساب لطالب واحد بس — لو غيّرت موبايلك كلّم الدعم واتساب وهنفتحهولك فورًا." : "This account was opened on too many devices this week. Contact support if you changed your phone.")
        : code === "suspended" ? (settings.lang === "ar" ? "الحساب ده متوقف مؤقتًا. كلّم الدعم." : "This account is suspended. Contact support.")
        : code === "timeout" ? (settings.lang === "ar" ? "التحليل أخد وقت أطول من اللازم، ورجّعنالك الرصيد. جرّب بملفات أقل (مثلًا امتحانات + محاضرتين) وبعدين ضيف الباقي." : "The analysis took too long — your credit was refunded. Try fewer files.")
        : t.err_generic
      );
      const b = launch?.batch;
      const where = b && b.n > 1 ? (settings.lang === "ar" ? `✅ أول ${b.n - 1} ${b.n - 1 === 1 ? "مادة اتحللت" : "مواد اتحللوا"} وتلاقيهم في الرئيسية. «${b.subject}» وقفت: ` : `✅ The first ${b.n - 1} subject(s) are done. “${b.subject}” stopped: `) : "";
      if (launch) {
        // Back to «ابدأ بموادك» with the same files, so the student can fix it and retry.
        setGateError(where + message);
        setGateHidden(false);
        // Show it: once the student has started, the gate isn't forced open, so the error used to vanish silently.
        setGateOpen(true);
        swap({ name: "home" });
      } else {
        setError(message);
        swap({ name: "new" });
      }
      return false;
    } finally {
      abortRef.current = null;
      inFlight.current = false;
    }
  }

  // After a reload (or the app was closed) the request is gone but the server keeps working and
  // saves the result under our id: look for it every few seconds until it shows up.
  useEffect(() => {
    if (!pending || inFlight.current || !cloud) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const result = await fetchSaved(pending.id);
      if (stop) return;
      if (result) {
        setPending(null);
        setItems((xs) => (xs.some((x) => x.result.id === result.id) ? xs : [{ result, mastery: {}, done: {}, examDate: result.meta.examDate }, ...xs]));
        if (routeRef.current.name === "processing") swap({ name: "ready", id: result.id, others: 0 });
        else setDoneJob({ id: result.id, subject: result.meta.subject });
        return;
      }
      if (Date.now() - pending.startedAt > PENDING_MAX_MS) { setPending(null); return; }
      timer = setTimeout(tick, 5000);
    };
    void tick();
    // Back from another tab/app (e.g. Telegram) → check right away instead of waiting for a throttled timer.
    const onVisible = () => { if (document.visibilityState === "visible" && !stop) { clearTimeout(timer); void tick(); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!loaded) return null;

  const wrap = (node: React.ReactNode) => (
    <LangCtx.Provider value={ctx}>
      <ErrorBoundary resetKey={route.name}><Suspense fallback={<div className="route-loading" aria-busy="true" />}>{node}</Suspense></ErrorBoundary>
      {cloud && profile && auth === "ready" && profile.role !== "admin" && <Watermark name={profile.full_name ?? ""} phone={profile.whatsapp} id={profile.id} />}
    </LangCtx.Provider>
  );

  if (auth === "suspended")
    return wrap(
      <main className="welcome">
        <div className="welcome-card" style={{ textAlign: "center" }}>
          <span style={{ fontSize: 44 }} aria-hidden>⏸️</span>
          <h1>{settings.lang === "ar" ? "الحساب متوقف مؤقتًا" : "Account suspended"}</h1>
          {(profile as (Profile & { suspended_reason?: string | null }) | null)?.suspended_reason && <p className="muted">{(profile as Profile & { suspended_reason?: string | null }).suspended_reason}</p>}
          <p className="muted">{settings.lang === "ar" ? "لو شايف إن ده حصل بالغلط، كلّم الدعم على واتساب وهنحلها بسرعة." : "If you think this is a mistake, contact support."}</p>
          {SUPPORT_WHATSAPP && <a className="btn primary block" href={waLink(SUPPORT_WHATSAPP, "حسابي على توقّع متوقف، ممكن تساعدوني؟")} target="_blank" rel="noreferrer">{settings.lang === "ar" ? "كلّم الدعم" : "Contact support"}</a>}
          <button className="btn block" onClick={() => signOut()}>{settings.lang === "ar" ? "تسجيل الخروج" : "Sign out"}</button>
        </div>
      </main>,
    );

  // Public challenge page — no account required.
  if (challengeId) return wrap(<ChallengePage id={challengeId} />);
  if (parentToken) return wrap(<ParentPage token={parentToken} />);

  if (cloud) {
    if (auth === "loading") return null;
    if (auth === "signed_out") return wrap(<Landing onStudy={prepareStudy} onLang={(l: Lang) => changeSettings({ ...settings, lang: l })} onLocalStart={() => {}} />);
    if (auth === "need_profile" && profile)
      return wrap(
        <Onboarding
          profile={profile}
          onSave={async ({ goal, path, ...p }) => {
            const { error } = await updateProfile({ ...p, lang: settings.lang });
            if (error) return settings.lang === "ar" ? "مقدرناش نحفظ البيانات. جرّب تاني." : "Couldn't save. Try again.";
            const fresh = await loadProfile().catch(() => (profile ? { ...profile, ...p } as Profile : null));
            if (fresh) setProfile(fresh);
            changeSettings({ ...settings, name: p.full_name, onboarded: true });
            // The goal is asked once, here: every later screen (upload, route, journey) reads it.
            // (Short onboarding: no goal yet — the upload screen asks it once.)
            if (goal !== null) rememberGoal(makeGoal(goal));
            if (path !== null) rememberPath(path);
            // Saved with the account too (auth metadata — no schema change), so the server and other devices can read it.
            if (goal !== null) supabase?.auth.updateUser({ data: { tawaqqa_goal: goal, tawaqqa_path: path } }).catch(() => {});
            // Activation: the first screen after signup is «ارفع موادك» alone. The welcome tour used to come
            // first and most new students left before uploading; Telegram is asked on the Ready screen instead.
            endTour();
            if (PROMISE_INTRO && !promiseSeen(fresh?.id ?? profile.id)) setPromise(true);
            sendWelcome();
            setAuth("ready");
            refreshData();
            return null;
          }}
        />,
      );
  } else if (!settings.onboarded) {
    return wrap(<Landing onStudy={prepareStudy} onLang={(l: Lang) => changeSettings({ ...settings, lang: l })} onLocalStart={(name) => { changeSettings({ ...settings, name, onboarded: true }); }} />);
  }

  const displayName = profile?.full_name || settings.name;
  const isAdmin = profile?.role === "admin";
  // The admin works in their own desk at /admin, apart from the student app. Their personal (student)
  // account opens only on purpose («👤 حسابي كطالب»), for this browser tab.
  if (isAdmin && (location.pathname.startsWith("/admin") || !studentView())) {
    if (!location.pathname.startsWith("/admin")) history.replaceState(history.state, "", `/admin${location.hash}`);
    return wrap(<AdminPanel name={displayName} onStudent={() => { setStudentView(true); location.href = "/"; }} onSignOut={cloud ? () => { setStudentView(false); void signOut().then(() => { location.href = "/"; }); } : undefined} />);
  }
  const formAlive = route.name === "new" || route.name === "processing";
  const upgrade = () => go({ name: "checkout" });
  /** «⚡ اشترك وتقدّم» from the upload window: keep it (hidden) with the files, and bring it back after paying. */
  const parkForPriority = () => {
    setGateOpen(false); setGateHidden(true); setGateParked(true);
    setCheckoutNote(settings.lang === "ar"
      ? `⚡ المشتركين بيتخدموا الأول في الدور، فتحليلك يطلع قبل الباقيين. كل موادك للترم كله بـ${PLAN.egp} جنيه بس، مرة واحدة. بعد ما تبعت التحويل هنرجّعك لنفس الملفات على طول، من غير ما ترفعها تاني.`
      : `⚡ Subscribers go first in line, so your analysis comes out ahead. Every subject for the term, EGP ${PLAN.egp}. After you send the transfer we bring your files right back.`);
    swap({ name: "checkout" });
  };

  let screen: React.ReactNode = null;
  // A reload on a result: the list is still loading, so say so instead of a blank page (once loaded, a missing id goes Home).
  const loadingScreen = !dataLoaded ? <div style={{ minHeight: "60vh", display: "grid", placeItems: "center" }} aria-busy="true"><span className="muted">{settings.lang === "ar" ? "⏳ بنجهّز نتيجتك…" : "⏳ Getting your result…"}</span></div> : null;
  switch (route.name) {
    case "ask":
      screen = <AskAnything key={route.seed ?? ""} seed={route.seed} onUpgrade={() => go({ name: "checkout" })} onBack={goHome} />;
      break;
    case "reading":
      screen = <SharedReadingList id={route.id} back={goHome} />;
      break;
    case "home":
      screen = (
        <Home
          isAdmin={isAdmin}
          onAdmin={() => { setStudentView(false); location.href = "/admin"; }}
          placeText={placeLabel(decodePlace(profile?.track), settings.lang)}
          name={displayName}
          items={items}
          quota={quota}
          onNew={() => startGuide("materials")}
          onBook={(bookJobId, resumeReading) => go({ name: "tools", tool: "book", bookJobId, resumeReading })}
          onQuiz={(attempt) => go({ name: "learn", attemptId: attempt.id, draft: { subject: attempt.subject, lesson: attempt.lesson } })}
          onGuide={() => startGuide()}
          onOpen={(id, tab, taskId) => go({ name: "result", id, tab, taskId })}
          onSeeAll={() => go({ name: "plan" })}
          onProfile={() => go({ name: "settings" })}
          onSupport={(ticket?: string) => go({ name: "support", ticket })}
          onUpgrade={upgrade}
          onNafas={() => go({ name: "tools", tool: "nafas" })}
          lectures={sched.lectures}
          exams={sched.exams}
          onSchedule={() => go({ name: "schedule" })}
          onBank={() => go({ name: "bank" })}
          onLectures={() => go({ name: "lectures" })}
          onUpload={(subject?: string) => { setGateError(null); setGatePreset(subject); setGateOpen(true); }}
          onTour={showTour}
          onAsk={(seed) => go({ name: "ask", seed })}
          queued={queued}
          onQueueSeen={(id) => { markQueueSeen(id); setQueued((q) => q.filter((x) => x.id !== id)); }}
          onRoom={cloud ? () => go({ name: "room" }) : undefined}
          firstAsk={(() => { const p = decodePlace(profile?.track); return p?.kind === "school" && p.system === "thanaweya"; })()}
          onTool={(tool) => go({ name: "tools", tool })}
          onChange={updateItem}
          onTofas={(() => {
            // Show only to أولى ثانوي (general) students, or students with no set stage — Learn's context
            // is right for them. Others don't sit TOFAS and would get the wrong curriculum key.
            const p = decodePlace(profile?.track);
            const ok = TOFAS_PRACTICE && (!p || (p.kind === "school" && p.system === "thanaweya" && p.trackId === "g1:general"));
            return ok ? () => go({ name: "learn", draft: { subject: TOFAS_SUBJECT_AR, lesson: "" } }) : undefined;
          })()}
        />
      );
      break;
    case "learn":
      screen = <Learn onLeave={goHome} attemptId={route.attemptId} draft={route.draft} place={decodePlace(profile?.track)} onUpload={openNew} />;
      break;
    case "lectures":
      screen = <LectureTool items={items} onChange={updateItem} onBack={() => go({ name: "home" })} />;
      break;
    case "bank":
      screen = <Bank initial={{ level: (profile?.level ?? items[0]?.result.meta.level ?? "university") as "thanaweya" | "university" }} />;
      break;
    case "room":
      screen = <Room key={route.post ?? route.ask?.topic ?? "room"} ask={route.ask} track={profile?.track ?? null} subjects={[...new Set(items.map((x) => x.result.meta.subject).filter(Boolean))]} openId={route.post} onUpgrade={upgrade} />;
      break;
    case "suggestions":
      screen = <Suggestions name={displayName} />;
      break;
    case "schedule":
      screen = <Schedule key={route.name} items={current} />;
      break;
    case "plan":
      screen = <PlanAll items={current} onToggle={toggleTask} onNew={openNew} />;
      break;
    case "progress":
      screen = <Progress items={current} openQuiz={attemptId => go({ name: "learn", attemptId })} openPlan={id => go({ name: "result", id, tab: "plan" })} />;
      break;
    case "tools":
      screen = (
        <Tools
          key={route.bookJobId ?? route.tool ?? `hub${toolsNonce}`}
          onAttempt={attemptId => go({ name: "learn", attemptId })}
          resumeReading={route.resumeReading}
          bookJobId={route.bookJobId}
          bookFile={route.bookFile}
          initial={route.tool ?? null}
          items={items}
          name={displayName}
          parent={{ phone: (profile as Profile & { parent_whatsapp?: string | null })?.parent_whatsapp ?? null, consent: !!(profile as Profile & { parent_consent?: boolean })?.parent_consent }}
          onParentSaved={(phone, consent) => setProfile((p) => (p ? ({ ...p, parent_whatsapp: phone, parent_consent: consent } as Profile) : p))}
          onOpen={(id, tab) => go({ name: "result", id, tab })}
          onChange={updateItem}
          onNav={(to) => go(to === "ask" ? { name: "ask" } : { name: to })}
          onAsk={(seed) => go({ name: "ask", seed })}
          onTour={showTour}
        />
      );
      break;
    case "support":
      screen = <Support whatsapp={profile?.whatsapp ?? null} focus={route.ticket} />;
      break;
    case "checkout":
      screen = <Checkout paidUntil={profile?.paid_until ?? null} notice={checkoutNote} onDone={() => { setCheckoutNote(null); go(beforeCheckout.current ?? { name: "settings" }); }}
        onPaid={async () => {
          // After a receipt: the app must show what the server says right away (no stale «locked» screens).
          const q = await getQuota().catch(() => null);
          if (q) setQuota(q);
          const p = await loadProfile().catch(() => null);
          if (p) setProfile(p);
          // Unlocked and the upload window was parked: back to the same files, ready to analyse.
          if (q?.paid && gateParked) { setGateParked(false); setCheckoutNote(null); swap({ name: "home" }); setGateHidden(false); setGateOpen(true); }
          return !!q?.paid;
        }} />;
      break;
    case "admin":
      screen = null; // the admin desk lives at /admin (above)
      break;
    case "settings":
      screen = (
        <Settings
          settings={settings}
          onChange={changeSettings}
          account={profile ? { email: profile.email, whatsapp: profile.whatsapp, paidUntil: profile.paid_until, plan: profile.plan, isAdmin } : null}
          onAdmin={() => { setStudentView(false); location.href = "/admin"; }}
          onUpgrade={upgrade}
          onSignOut={cloud ? () => signOut() : undefined}
          onDeleteAll={async () => {
            await store.deleteEverything();
            setItems([]);
            await store.saveSettings(settings);
          }}
        />
      );
      break;
    case "processing":
      screen = <Processing key={route.launch?.batch?.n ?? 0} onCancel={cancelAnalysis} launch={route.launch} upload={upload} jobId={pending?.id} />;
      break;
    case "ready": {
      const item = items.find((x) => x.result.id === route.id);
      screen = item ? (
        <Ready item={item} preferred={route.tab} others={route.others} onOpen={(tab) => go({ name: "result", id: item.result.id, tab })} onHome={goHome} />
      ) : loadingScreen;
      break;
    }
    case "result": {
      const item = items.find((x) => x.result.id === route.id);
      screen = item ? (
        <Result
          key={`${item.result.id}:${route.tab ?? ""}`}
          item={item}
          onAttempt={attemptId => go({ name: "learn", attemptId })}
          taskId={route.taskId}
          initialTab={route.tab}
          demo={demo}
          paid={!quota || quota.paid}
          onUpgrade={upgrade}
          onNew={openNew}
          items={current}
          onOpen={(id) => go({ name: "result", id })}
          onAskBatch={cloud ? (topic) => go({ name: "room", ask: { subject: item.result.meta.subject, topic } }) : undefined}
          onBack={goHome}
          onChange={updateItem}
          onDelete={async () => {
            if (!window.confirm(t.delete_confirm)) return;
            await store.deleteAnalysis(item.result.id);
            setItems((xs) => xs.filter((x) => x.result.id !== item.result.id));
            goHome();
          }}
        />
      ) : loadingScreen;
      break;
    }
  }

  const isMain = BOTTOM_NAV.includes(route.name);
  // «ابدأ بموادك» is the only way in until the student has uploaded something.
  // Thanaweya + Arabic: Home's «إيه أكتر حاجة مضايقاك؟» (its upload choice opens this same window) is the first
  // screen every time, instead of a forced upload window on the first visit and the question after a reload.
  const firstAskHome = FIRST_ASK_FIRST && settings.lang === "ar" && (() => { const p = decodePlace(profile?.track); return p?.kind === "school" && p.system === "thanaweya"; })();
  const needsMaterials = dataLoaded && hasBooks === false && items.length === 0 && route.name !== "processing" && route.name !== "learn" && !challengeId && !entryLink && !gateSkipped && !firstAskHome
    && !!account && !account.started && !pending
    && (cloud ? auth === "ready" && !!profile && profile.role !== "admin" : settings.onboarded);
  const gateVisible = needsMaterials || gateOpen || (gateHidden && (route.name === "processing" || (gateParked && route.name === "checkout")));
  return wrap(
    <Shell active={isMain ? (route.name as MainTab) : null} showBottomNav={isMain} isAdmin={isAdmin} onNav={(tab) => { if (tab === "admin") { setStudentView(false); location.href = "/admin"; return; } if (tab === "tools" && route.name === "tools") setToolsNonce((x) => x + 1); go({ name: tab }); }} onNew={() => { setGateError(null); setGatePreset(undefined); setGateOpen(true); }}>
      {formAlive && (
        <div hidden={route.name !== "new"}>
          <NewAnalysis key={formKey} onBack={goHome} onSubmit={runAnalysis} error={error} place={decodePlace(profile?.track)} />
        </div>
      )}
      {exitOpen && <ExitAsk onClose={() => setExitOpen(false)} />}
      {paidReturn && (
        <div className={`paid-return ${paidReturn}`} role="status">
          <span>{paidReturn === "checking" ? "⏳ بنأكد الدفع مع Paymob… ثواني" : paidReturn === "done" ? "🎉 اتفعّلت! كل حاجة مفتوحة دلوقتي" : "الدفع ماتمّش أو لسه بيتأكد. لو اتخصم منك فلوس كلّم الدعم وهنحلها فورًا."}</span>
          {paidReturn !== "checking" && <button type="button" onClick={() => setPaidReturn(null)} aria-label="اقفل">×</button>}
        </div>
      )}
      {cloud && <AiGateBanner queued={waitingInQueue} />}
      {queuedNote && (
        <div className="paid-return done" role="status">
          <span>{queuedNote}</span>
          <button type="button" onClick={() => setQueuedNote(null)} aria-label="اقفل">×</button>
        </div>
      )}
      {((pending && route.name !== "processing") || (doneJob && !(route.name === "ready" || route.name === "result") )) && (
        <div className="jb-wrap">
          <JobBanner
            running={pending && route.name !== "processing" ? pending : null}
            done={doneJob}
            onBack={() => go({ name: "processing", launch: inFlight.current ? lastLaunch.current : undefined })}
            onOpen={() => { const id = doneJob!.id; setDoneJob(null); go({ name: "ready", id, others: 0 }); }}
            onDismiss={() => setDoneJob(null)}
          />
        </div>
      )}
      {/* A brand-new student: Home would show for a moment and then «ارفع موادك» replaces it (the
          «two pages flash» after onboarding). Hold Home back until the account's data has loaded. */}
      {cloud && (!dataLoaded || hasBooks === null) && !settleOver && route.name === "home" && !!account && !account.started ? <div style={{ minHeight: "60vh", display: "grid", placeItems: "center" }} aria-busy="true"><span className="muted">{settings.lang === "ar" ? "⏳ بنجهّزلك صفحتك…" : "⏳ Getting your page ready…"}</span></div> : screen}
      {exitHint && <div className="exit-hint" role="status">{settings.lang === "ar" ? "اضغط «رجوع» تاني علشان تخرج" : "Press back again to exit"}</div>}
      {intro && <BrandIntro onDone={() => setIntro(false)} />}
      {intro ? null : promise ? (
        <PromiseIntro name={displayName} onDone={() => { markPromiseSeen(profile?.id); setPromise(false); }} />
      ) : tourOpen ? (
        <WelcomeTour name={displayName} goal={lastGoal()?.target ?? null} onDone={endTour} />
      ) : gateVisible ? (
        <StartGate
          key={gatePreset ?? ""}
          subjects={current.map((x) => x.result.meta.subject)}
          preset={gatePreset}
          name={displayName}
          cloud={cloud}
          mandatory={needsMaterials}
          hidden={gateHidden}
          error={gateError}
          place={decodePlace(profile?.track)}
          onClose={needsMaterials ? undefined : () => { setGateOpen(false); setGateError(null); }}
          onSkip={needsMaterials ? skipGate : undefined}
          onAnalyze={(jobs, intent, goal) => {
            finishGuide();
            rememberGoal(goal);
            setGateError(null);
            setGateHidden(true);
            batchOk.current = null;
            void (async () => {
              // Several subjects: analysed one after the other; the last one opens.
              for (const [n, job] of jobs.entries()) {
                const batch = jobs.length > 1 ? { n: n + 1, total: jobs.length, subject: job.subject } : undefined;
                const ok = await runAnalysis(job.input, intent, { intent, files: job.files, batch }, goal, n === jobs.length - 1);
                if (!ok) break;
              }
            })();
          }}
          onPriority={quota && !quota.paid && profile?.role !== "admin" ? parkForPriority : undefined}
          onBook={(file, _intent, goal) => {
            finishGuide();
            rememberGoal(goal);
            setGateError(null);
            setGateOpen(false);
            setHasBooks(true);
            markStarted();
            go({ name: "tools", tool: "book", bookFile: file });
          }}
        />
      ) : welcome && (
        <WelcomeParty initialGoal={guideGoal ?? (route.name === "learn" && route.draft ? "understand" : undefined)} name={displayName} onChoice={chooseFirstStudy} onClose={() => { setWelcome(false); setGuideGoal(undefined); }} whatsappAvailable={cloud}
          courses={current.map((item) => ({ id: item.result.id, title: item.result.meta.subject }))}
          seed={route.name === "learn" ? route.draft : undefined} />
      )}
    </Shell>,
  );
}
