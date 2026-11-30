import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { dict } from "./lib/i18n";
import { analyze, ApiError, getQuota, health, type AnalyzeInput } from "./lib/api";
import * as store from "./lib/store";
import type { Lang, QuotaStatus, SavedAnalysis } from "./lib/types";
import { LangCtx } from "./ui/context";
import { Shell, type MainTab } from "./ui/Shell";
import { Welcome } from "./screens/Welcome";
import { Home } from "./screens/Home";
import { PlanAll } from "./screens/PlanAll";
import { Progress } from "./screens/Progress";
import { NewAnalysis } from "./screens/NewAnalysis";
import { Processing } from "./screens/Processing";
import { Result, type Tab } from "./screens/Result";
import { Settings } from "./screens/Settings";
import { toISODate } from "./lib/plan";

type Route =
  | { name: MainTab }
  | { name: "new" }
  | { name: "processing" }
  | { name: "result"; id: string; tab?: Tab };

const MAIN: MainTab[] = ["home", "plan", "progress", "settings"];

export default function App() {
  const [settings, setSettings] = useState<store.Settings>(store.DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [items, setItems] = useState<SavedAnalysis[]>([]);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const t = dict[settings.lang];
  const ctx = useMemo(() => ({ lang: settings.lang, t }), [settings.lang, t]);

  useEffect(() => {
    Promise.all([store.getSettings(), store.listAnalyses()]).then(([s, list]) => {
      setSettings(s);
      setItems(list);
      setLoaded(true);
    });
    getQuota().then(setQuota);
    health().then((h) => setDemo(!!h?.mock));
  }, []);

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
      await store.saveAnalysis(saved);
      setItems((xs) => [saved, ...xs]);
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
        : t.err_generic,
      );
      setRoute({ name: "new" });
    } finally {
      abortRef.current = null;
    }
  }

  if (!loaded) return null;

  if (!settings.onboarded) {
    return (
      <LangCtx.Provider value={ctx}>
        <Welcome
          onLang={(l: Lang) => changeSettings({ ...settings, lang: l })}
          onDone={(name) => changeSettings({ ...settings, name, onboarded: true })}
        />
      </LangCtx.Provider>
    );
  }

  // The form stays mounted while processing so an error or cancel keeps the student's files and inputs.
  const formAlive = route.name === "new" || route.name === "processing";

  let screen: React.ReactNode = null;
  switch (route.name) {
    case "home":
      screen = (
        <Home
          name={settings.name}
          items={items}
          quota={quota}
          onNew={openNew}
          onOpen={(id, tab) => go({ name: "result", id, tab })}
          onSeeAll={() => go({ name: "plan" })}
        />
      );
      break;
    case "plan":
      screen = <PlanAll items={items} onToggle={toggleTask} onNew={openNew} />;
      break;
    case "progress":
      screen = <Progress items={items} />;
      break;
    case "settings":
      screen = (
        <Settings
          settings={settings}
          onChange={changeSettings}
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
          initialTab={route.tab}
          demo={demo}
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

  const isMain = (MAIN as string[]).includes(route.name);
  return (
    <LangCtx.Provider value={ctx}>
      <Shell active={isMain ? (route.name as MainTab) : null} showBottomNav={isMain} onNav={(tab) => go({ name: tab })} onNew={openNew}>
        {formAlive && (
          <div hidden={route.name !== "new"}>
            <NewAnalysis key={formKey} onBack={goHome} onSubmit={runAnalysis} error={error} />
          </div>
        )}
        {screen}
      </Shell>
    </LangCtx.Provider>
  );
}
