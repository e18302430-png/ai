import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { dict } from "./lib/i18n";
import { analyze, ApiError, getQuota, health, type AnalyzeInput } from "./lib/api";
import * as store from "./lib/store";
import type { QuotaStatus, SavedAnalysis } from "./lib/types";
import { LangCtx } from "./ui/context";
import { Home } from "./screens/Home";
import { NewAnalysis } from "./screens/NewAnalysis";
import { Processing } from "./screens/Processing";
import { Result } from "./screens/Result";
import { Settings } from "./screens/Settings";

type Route = { name: "home" } | { name: "new" } | { name: "processing" } | { name: "result"; id: string } | { name: "settings" };

export default function App() {
  const [settings, setSettings] = useState<store.Settings>({ lang: "ar", theme: "system" });
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [items, setItems] = useState<SavedAnalysis[]>([]);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [formKey, setFormKey] = useState(0);

  const t = dict[settings.lang];
  const ctx = useMemo(() => ({ lang: settings.lang, t }), [settings.lang, t]);

  useEffect(() => {
    store.getSettings().then(setSettings);
    store.listAnalyses().then(setItems);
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

  // Android hardware back: processing → cancel back to the form; other screens → home; home → exit.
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

  function cancelAnalysis() {
    abortRef.current?.abort();
    setRoute({ name: "new" });
  }

  const changeSettings = (s: store.Settings) => {
    setSettings(s);
    store.saveSettings(s);
  };

  const updateItem = useCallback((a: SavedAnalysis) => {
    setItems((xs) => xs.map((x) => (x.result.id === a.result.id ? a : x)));
    store.saveAnalysis(a);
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

  // The form stays mounted while processing so an error or cancel keeps the student's files and inputs.
  const formAlive = route.name === "new" || route.name === "processing";
  const form = formAlive ? (
    <div hidden={route.name !== "new"}>
      <NewAnalysis key={formKey} onBack={goHome} onSubmit={runAnalysis} error={error} />
    </div>
  ) : null;

  let screen: React.ReactNode = null;
  switch (route.name) {
    case "home":
      screen = <Home items={items} quota={quota} onNew={() => { setError(null); setFormKey((k) => k + 1); go({ name: "new" }); }} onOpen={(id) => go({ name: "result", id })} onSettings={() => go({ name: "settings" })} />;
      break;
    case "processing":
      screen = <Processing onCancel={cancelAnalysis} />;
      break;
    case "result": {
      const item = items.find((x) => x.result.id === route.id);
      screen = item ? (
        <Result
          item={item}
          demo={demo}
          onBack={goHome}
          onChange={updateItem}
          onDelete={async () => {
            if (!window.confirm(t.delete_confirm)) return;
            await store.deleteAnalysis(item.result.id);
            setItems((xs) => xs.filter((x) => x.result.id !== item.result.id));
            setRoute({ name: "home" });
          }}
        />
      ) : null;
      break;
    }
    case "settings":
      screen = (
        <Settings
          settings={settings}
          onChange={changeSettings}
          onBack={goHome}
          onDeleteAll={async () => {
            await store.deleteEverything();
            setItems([]);
            await store.saveSettings(settings);
          }}
        />
      );
      break;
  }

  return (
    <LangCtx.Provider value={ctx}>
      {form}
      {screen}
    </LangCtx.Provider>
  );
}
