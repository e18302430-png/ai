import { useEffect, useState, type ReactNode } from "react";
import { cloud } from "../lib/supabase";
import { roomPulse, roomReady } from "../lib/api";
import { IconChart, IconFlag, IconGear, IconHome, IconLogo, IconPlan, IconPlus, IconUser } from "./icons";
import { useT } from "./context";

export type MainTab = "home" | "learn" | "lectures" | "bank" | "room" | "suggestions" | "schedule" | "plan" | "progress" | "tools" | "support" | "settings" | "admin" | "checkout";

const IconTools = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><path d="M17.5 14v7M14 17.5h7" />
  </svg>
);
const IconCal = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4M8 14h3v3H8z" />
  </svg>
);
const IconBankNav = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 19V6a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2zM8 8h6M8 12h6" />
  </svg>
);
const IconChat = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /><path d="M8.5 11h.01M12 11h.01M15.5 11h.01" /></svg>
);
const IconBulb = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  </svg>
);
const IconHelp = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01" />
  </svg>
);

const IconMic = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);

export function Shell(props: { active: MainTab | null; showBottomNav: boolean; isAdmin: boolean; onNav: (t: MainTab) => void; onNew: () => void; children: ReactNode }) {
  const { t } = useT();
  const ar = t.nav_home === "الرئيسية";
  // «💬 الدفعة» sits in the bar itself (cloud), with a dot while questions from the batch wait for an answer.
  const [waiting, setWaiting] = useState(0);
  const [roomOn, setRoomOn] = useState(false);
  useEffect(() => { if (cloud) void roomReady().then(setRoomOn); }, [props.active]);
  useEffect(() => { if (roomOn && props.showBottomNav) void roomPulse().then(setWaiting); }, [roomOn, props.showBottomNav, props.active]);
  const all: { id: MainTab; label: string; icon: ReactNode }[] = [
    { id: "home", label: t.nav_home, icon: <IconHome /> },
    { id: "lectures", label: t.nav_home === "الرئيسية" ? "استوديو المحاضرة" : "Lecture studio", icon: <IconMic /> },
    { id: "schedule", label: t.nav_schedule, icon: <IconCal /> },
    { id: "plan", label: t.nav_plan, icon: <IconPlan /> },
    { id: "bank", label: t.nav_bank, icon: <IconBankNav /> },
    { id: "progress", label: ar ? "تقدّمي" : t.nav_progress, icon: <IconChart /> },
    // «المزيد»: one page with every tool and the account — nothing else competes in the bar.
    { id: "tools", label: ar ? "المزيد" : "More", icon: <IconTools /> },
    { id: "room", label: ar ? "أوضة الدفعة" : "Batch room", icon: <span className="nav-room-ico"><IconChat />{waiting > 0 && props.active !== "room" && <i className="nav-dot" aria-label={ar ? `${waiting} سؤال مستني رد` : `${waiting} waiting`} />}</span> },
    { id: "suggestions", label: t.nav_suggest, icon: <IconBulb /> },
    { id: "support", label: t.nav_support, icon: <IconHelp /> },
    { id: "settings", label: t.nav_profile, icon: <IconUser /> },
    ...(props.isAdmin ? [{ id: "admin" as MainTab, label: t.nav_admin, icon: <IconGear /> }] : []),
  ];
  // Three places a student needs every day + «المزيد» for everything else (one page, see Tools.tsx).
  const primary: MainTab[] = roomOn ? ["home", "room", "schedule", "progress", "tools"] : ["home", "schedule", "progress", "tools"];
  const more: MainTab[] = ["lectures", "plan", "bank", "suggestions", "support", "settings", "admin"];
  /** Pages opened from «المزيد» keep «المزيد» lit, so the student always sees where they are. */
  const lit = (id: MainTab) => props.active === id || (id === "tools" && more.includes(props.active as MainTab)) || (id === "tools" && props.active === "checkout");
  const by = (id: MainTab) => all.find((x) => x.id === id)!;
  const btn = (x: (typeof all)[number]) => (
    <button key={x.id} className="nav-item" aria-current={lit(x.id) ? "page" : undefined} onClick={() => props.onNav(x.id)}>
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
        {primary.map((id) => btn(by(id)))}
        <details className="side-more" open={more.includes(props.active as MainTab) || undefined}>
          <summary className="nav-item"><span aria-hidden className="side-more-ico">⋯</span><span>{t.nav_home === "الرئيسية" ? "المزيد" : "More"}</span></summary>
          {more.filter((id) => all.some((x) => x.id === id)).map((id) => btn(by(id)))}
        </details>
        <button className="btn primary new-btn" onClick={props.onNew}>
          <IconPlus /> {t.new_analysis}
        </button>
        <p className="side-foot muted tiny"><span style={{ display: "inline-flex", width: 12, height: 12, verticalAlign: "middle" }}><IconFlag /></span> {t.disclaimer_short}</p>
      </aside>
      <div className="content">{props.children}</div>
      {props.showBottomNav && (
        <nav className="bottom-nav" aria-label={t.appName}>
          <div className="bar">
            {btn(by("home"))}
            {roomOn ? btn({ ...by("room"), label: ar ? "الدفعة" : "Batch" }) : btn(by("schedule"))}
            <button className="nav-fab" onClick={props.onNew} aria-label={ar ? "ارفع ملفات" : "Upload"}>
              <IconPlus />
            </button>
            {btn(by("progress"))}
            {btn(by("tools"))}
          </div>
        </nav>
      )}
    </div>
  );
}
