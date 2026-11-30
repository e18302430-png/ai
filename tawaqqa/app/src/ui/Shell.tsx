import type { ReactNode } from "react";
import { IconChart, IconHome, IconLogo, IconPlan, IconPlus, IconUser } from "./icons";
import { useT } from "./context";

export type MainTab = "home" | "plan" | "progress" | "settings";

export function Shell(props: { active: MainTab | null; showBottomNav: boolean; onNav: (t: MainTab) => void; onNew: () => void; children: ReactNode }) {
  const { t } = useT();
  const items: { id: MainTab; label: string; icon: ReactNode }[] = [
    { id: "home", label: t.nav_home, icon: <IconHome /> },
    { id: "plan", label: t.nav_plan, icon: <IconPlan /> },
    { id: "progress", label: t.nav_progress, icon: <IconChart /> },
    { id: "settings", label: t.nav_profile, icon: <IconUser /> },
  ];
  const btn = (x: (typeof items)[number]) => (
    <button key={x.id} className="nav-item" aria-current={props.active === x.id ? "page" : undefined} onClick={() => props.onNav(x.id)}>
      {x.icon}
      <span>{x.label}</span>
    </button>
  );
  return (
    <div className="shell">
      <aside className="side" aria-label={t.appName}>
        <div className="brand">
          <span className="logo"><IconLogo /></span>
          <h1>{t.appName}</h1>
        </div>
        {items.map(btn)}
        <button className="btn primary new-btn" onClick={props.onNew}>
          <IconPlus /> {t.new_analysis}
        </button>
        <p className="side-foot muted tiny">{t.disclaimer_short}</p>
      </aside>
      <div className="content">{props.children}</div>
      {props.showBottomNav && (
        <nav className="bottom-nav" aria-label={t.appName}>
          <div className="bar">
            {btn(items[0])}
            {btn(items[1])}
            <button className="nav-fab" onClick={props.onNew} aria-label={t.new_analysis}>
              <IconPlus />
            </button>
            {btn(items[2])}
            {btn(items[3])}
          </div>
        </nav>
      )}
    </div>
  );
}
