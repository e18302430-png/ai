import { SharedReadingList } from "./ui/ReadingList";
import { saveStudyDraft, takeStudyDraft, type StudyDraft } from "./screens/TutorStart";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Learn } from "./screens/Learn";
import { App as CapApp } from "@capacitor/app";
import { dict } from "./lib/i18n";
import { analyze, ApiError, getQuota, health, sendWelcome, type AnalyzeInput } from "./lib/api";
import * as store from "./lib/store";
import { cloud, consumeEmailLink, loadProfile, signOut, supabase, updateProfile, type Profile } from "./lib/supabase";
import type { Lang, QuotaStatus, SavedAnalysis } from "./lib/types";
import { toISODate } from "./lib/plan";
import { LangCtx } from "./ui/context";
import { Shell, type MainTab } from "./ui/Shell";
import { LectureTool } from "./screens/LecturePage";
import { Landing } from "./screens/Landing";
import { Onboarding } from "./screens/Onboarding";
import { Home } from "./screens/Home";
import { PlanAll } from "./screens/PlanAll";
import { Progress } from "./screens/Progress";
import { NewAnalysis } from "./screens/NewAnalysis";
import { Processing } from "./screens/Processing";
import { Result, type Tab } from "./screens/Result";
import { Settings } from "./screens/Settings";
import { Tools } from "./screens/Tools";
import { Support } from "./screens/Support";
import { Checkout } from "./screens/Checkout";
import { AdminPanel } from "./screens/AdminPanel";
import { decodePlace, placeLabel } from "./lib/studentProfile";
import { installCopyFingerprint } from "./lib/fingerprint";
import { SUPPORT_WHATSAPP, waLink } from "./lib/config";
import { Watermark } from "./ui/Watermark";
import { ChallengePage } from "./screens/ChallengePage";
import { Schedule } from "./screens/Schedule";
import { Suggestions } from "./screens/Suggestions";
import { Bank } from "./screens/Bank";
import { WelcomeParty } from "./ui/WelcomeParty";
import type { StudyGoal, StudyContext } from "./lib/studyFlow";
import { ensureExamFromAnalysis, listExams, listLectures, type Exam, type Lecture } from "./lib/schedule";

type Route =
  | { name: MainTab; draft?: StudyDraft; bookJobId?: string; resumeReading?: boolean; attemptId?: string; tool?: "scan" | "nafas" | "parent" | "focus" | "book" }
  | { name: "reading"; id: string }
  | { name: "new" }
  | { name: "processing" }
  | { name: "result"; id: string; tab?: Tab; taskId?: string };

const BOTTOM_NAV: string[] = ["home", "learn", "lectures", "bank", "suggestions", "schedule", "plan", "progress", "tools", "support", "settings", "admin", "checkout"];
const challengeId = location.pathname.match(/^\/c\/([A-Za-z0-9]{6,12})\/?$/)?.[1] ?? null;

type AuthState = "loading" | "signed_out" | "need_profile" | "suspended" | "ready";

export default function App() {
  const [settings, setSettings] = useState<store.Settings>(store.DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [auth, setAuth] = useState<AuthState>(cloud ? "loading" : "ready");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [items, setItems] = useState<SavedAnalysis[]>([]);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [sched, setSched] = useState<{ lectures: Lecture[]; exams: Exam[] }>({ lectures: [], exams: [] });
  const [guideGoal, setGuideGoal] = useState<StudyGoal>();
  const [welcome, setWelcome] = useState(false);
  const [completedGuide, setCompletedGuide] = useState<string | null>(null);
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
  const abortRef = useRef<AbortController | null>(null);

  const t = dict[settings.lang];
  const ctx = useMemo(() => ({ lang: settings.lang, t }), [settings.lang, t]);

  const refreshSchedule = useCallback(async () => setSched({ lectures: await listLectures(), exams: await listExams() }), []);
  const refreshData = useCallback(async () => {
    setItems(await store.listAnalyses());
    getQuota().then(setQuota);
    refreshSchedule();
  }, [refreshSchedule]);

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
      const p = await loadProfile();
      setProfile(p);
      if (!p) return setAuth("signed_out");
      if ((p as Profile & { status?: string }).status === "suspended") return setAuth("suspended");
      installCopyFingerprint(p.id);
      if (!p.whatsapp || !decodePlace(p.track)) return setAuth("need_profile");
      setAuth("ready");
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

  const go = (r: Route) => {
    setRoute(r);
    window.scrollTo({ top: 0 });
  };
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
      setRoute(entryLink.kind === "book" ? { name: "tools", tool: "book", bookJobId: entryLink.id } : { name: "reading", id: entryLink.id });
      return;
    }
    const stored = takeStudyDraft();
    const draft = pendingStudy.current ?? stored;
    pendingStudy.current = null;
    if (draft) {
      setRoute({ name: "learn", draft });
      window.scrollTo({ top: 0 });
    }
  }, [loaded, auth, settings.onboarded]);

  useEffect(() => {
    if (!loaded || auth !== "ready" || (cloud ? !profile || profile.role === "admin" : !settings.onboarded) || challengeId) return;
    try {
      if (localStorage.getItem(guideKey) === "done") return;
    } catch { /* The guide remains available for this session. */ }
    if (completedGuide !== guideKey && !entryLink) setWelcome(true);
  }, [loaded, auth, profile, settings.onboarded, guideKey, completedGuide]);

  function startGuide(goal?: StudyGoal) {
    setGuideGoal(goal);
    setWelcome(true);
  }

  function chooseFirstStudy(goal: StudyGoal, choice: StudyContext) {
    try { localStorage.setItem(guideKey, "done"); } catch { /* Session state is enough. */ }
    setCompletedGuide(guideKey);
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
      case "whatsapp": return go({ name: "settings" });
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
    setRoute({ name: "new" });
  }

  // Android hardware back: processing → cancel to the form; other screens → home; home → exit.
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    const sub = CapApp.addListener("backButton", () => {
      const r = routeRef.current;
      if (r.name === "home") CapApp.exitApp();
      else if (r.name === "processing") cancelAnalysis();
      else goHome();
    });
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

  async function runAnalysis(input: AnalyzeInput) {
    setError(null);
    go({ name: "processing" });
    const ctl = new AbortController();
    abortRef.current = ctl;
    try {
      const { result, quota } = await analyze(input, ctl.signal);
      const saved: SavedAnalysis = { result, mastery: {}, done: {}, examDate: input.examDate };
      if (!cloud) {
        await store.saveAnalysis(saved); // cloud: the server already stored it (and the exam date)
        await ensureExamFromAnalysis(result.meta.subject, input.examDate);
      }
      refreshSchedule();
      setItems((xs) => [saved, ...xs.filter((x) => x.result.id !== result.id)]);
      setQuota(quota);
      setRoute({ name: "result", id: result.id });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const code = e instanceof ApiError ? e.code : "generic";
      setError(
        code === "quota_exceeded" ? t.err_quota
        : code === "network" ? t.err_network
        : code === "too_large" ? t.err_too_large
        : code === "unsupported_type" ? t.err_type
        : code === "ip_limit" || code === "global_limit" || code === "busy" || code === "rate_limited" ? t.err_busy
        : code === "unreadable" || code === "no_material" ? t.err_unreadable
        : code === "unauthorized" ? (settings.lang === "ar" ? "انتهت الجلسة. سجّل دخول تاني." : "Session expired. Sign in again.")
        : code === "device_limit" ? (settings.lang === "ar" ? "الحساب ده اتفتح من أجهزة كتير الأسبوع ده، فاتقفل مؤقتًا على جهاز جديد. الحساب لطالب واحد بس — لو غيّرت موبايلك كلّم الدعم واتساب وهنفتحهولك فورًا." : "This account was opened on too many devices this week. Contact support if you changed your phone.")
        : code === "suspended" ? (settings.lang === "ar" ? "الحساب ده متوقف مؤقتًا. كلّم الدعم." : "This account is suspended. Contact support.")
        : code === "timeout" ? (settings.lang === "ar" ? "التحليل أخد وقت أطول من اللازم، ورجّعنالك الرصيد. جرّب بملفات أقل (مثلًا امتحانات + محاضرتين) وبعدين ضيف الباقي." : "The analysis took too long — your credit was refunded. Try fewer files.")
        : t.err_generic,
      );
      setRoute({ name: "new" });
    } finally {
      abortRef.current = null;
    }
  }

  if (!loaded) return null;

  const wrap = (node: React.ReactNode) => (
    <LangCtx.Provider value={ctx}>
      {node}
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

  if (cloud) {
    if (auth === "loading") return null;
    if (auth === "signed_out") return wrap(<Landing onStudy={prepareStudy} onLang={(l: Lang) => changeSettings({ ...settings, lang: l })} onLocalStart={() => {}} />);
    if (auth === "need_profile" && profile)
      return wrap(
        <Onboarding
          profile={profile}
          onSave={async (p) => {
            const { error } = await updateProfile({ ...p, lang: settings.lang });
            if (error) return settings.lang === "ar" ? "مقدرناش نحفظ البيانات. جرّب تاني." : "Couldn't save. Try again.";
            const fresh = await loadProfile();
            setProfile(fresh);
            changeSettings({ ...settings, name: p.full_name, onboarded: true });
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
  const formAlive = route.name === "new" || route.name === "processing";
  const upgrade = () => go({ name: "checkout" });

  let screen: React.ReactNode = null;
  switch (route.name) {
    case "reading":
      screen = <SharedReadingList id={route.id} back={goHome} />;
      break;
    case "home":
      screen = (
        <Home
          isAdmin={isAdmin}
          onAdmin={() => go({ name: "admin" })}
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
          onSupport={() => go({ name: "support" })}
          onUpgrade={upgrade}
          onNafas={() => go({ name: "tools", tool: "nafas" })}
          lectures={sched.lectures}
          exams={sched.exams}
          onSchedule={() => go({ name: "schedule" })}
          onBank={() => go({ name: "bank" })}
          onLectures={() => startGuide("lecture")}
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
    case "suggestions":
      screen = <Suggestions name={displayName} />;
      break;
    case "schedule":
      screen = <Schedule key={route.name} items={items} />;
      break;
    case "plan":
      screen = <PlanAll items={items} onToggle={toggleTask} onNew={openNew} />;
      break;
    case "progress":
      screen = <Progress items={items} openQuiz={attemptId => go({ name: "learn", attemptId })} openPlan={id => go({ name: "result", id, tab: "plan" })} />;
      break;
    case "tools":
      screen = (
        <Tools
          key={route.bookJobId ?? route.tool ?? "hub"}
          onAttempt={attemptId => go({ name: "learn", attemptId })}
          resumeReading={route.resumeReading}
          bookJobId={route.bookJobId}
          initial={route.tool ?? null}
          items={items}
          name={displayName}
          parent={{ phone: (profile as Profile & { parent_whatsapp?: string | null })?.parent_whatsapp ?? null, consent: !!(profile as Profile & { parent_consent?: boolean })?.parent_consent }}
          onParentSaved={(phone, consent) => setProfile((p) => (p ? ({ ...p, parent_whatsapp: phone, parent_consent: consent } as Profile) : p))}
          onOpen={(id, tab) => go({ name: "result", id, tab })}
          onChange={updateItem}
          onNav={(to) => go({ name: to })}
        />
      );
      break;
    case "support":
      screen = <Support whatsapp={profile?.whatsapp ?? null} />;
      break;
    case "checkout":
      screen = <Checkout paidUntil={profile?.paid_until ?? null} onDone={() => go({ name: "settings" })} />;
      break;
    case "admin":
      screen = isAdmin ? <AdminPanel /> : null;
      break;
    case "settings":
      screen = (
        <Settings
          settings={settings}
          onChange={changeSettings}
          account={profile ? { email: profile.email, whatsapp: profile.whatsapp, paidUntil: profile.paid_until, plan: profile.plan, isAdmin } : null}
          onAdmin={() => go({ name: "admin" })}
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
      screen = <Processing onCancel={cancelAnalysis} />;
      break;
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
          onBack={goHome}
          onChange={updateItem}
          onDelete={async () => {
            if (!window.confirm(t.delete_confirm)) return;
            await store.deleteAnalysis(item.result.id);
            setItems((xs) => xs.filter((x) => x.result.id !== item.result.id));
            goHome();
          }}
        />
      ) : null;
      break;
    }
  }

  const isMain = BOTTOM_NAV.includes(route.name);
  return wrap(
    <Shell active={isMain ? (route.name as MainTab) : null} showBottomNav={isMain} isAdmin={isAdmin} onNav={(tab) => tab === "lectures" ? startGuide("lecture") : go({ name: tab })} onNew={() => startGuide("materials")}>
      {formAlive && (
        <div hidden={route.name !== "new"}>
          <NewAnalysis key={formKey} onBack={goHome} onSubmit={runAnalysis} error={error} place={decodePlace(profile?.track)} />
        </div>
      )}
      {screen}
      {welcome && (
        <WelcomeParty initialGoal={guideGoal ?? (route.name === "learn" && route.draft ? "understand" : undefined)} name={displayName} onChoice={chooseFirstStudy} whatsappAvailable={cloud}
          courses={items.map((item) => ({ id: item.result.id, title: item.result.meta.subject }))}
          seed={route.name === "learn" ? route.draft : undefined} />
      )}
    </Shell>,
  );
}
