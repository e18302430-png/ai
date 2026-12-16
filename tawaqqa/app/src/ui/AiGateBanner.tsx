import { useEffect, useRef, useState } from "react";
import { API_URL, telegram } from "../lib/api";
import "./ai-gate.css";

type Gate = { open: boolean; reopenText: string | null; waiting: number };
const ar = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
const SEEN = "tawaqqa.gateSheet";

/**
 * «🚦 الدور»: when every AI is out (or the student's own request is waiting in line), a calm bar on every screen,
 * and — once per session, for students without Telegram — a sheet whose one big button links Telegram in a tap:
 * that is where the analysis or answer lands the moment their turn comes, even with the site closed.
 */
export function AiGateBanner({ queued = false }: { queued?: boolean }) {
  const [gate, setGate] = useState<Gate | null>(null);
  const [linked, setLinked] = useState<boolean | null>(null);
  const [sheet, setSheet] = useState(false);
  const [hidden, setHidden] = useState(() => sessionStorage.getItem("tawaqqa.gateHidden") === "1");
  useEffect(() => {
    let stop = false;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      fetch(`${API_URL}/api/ai-status`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((g: Gate | null) => { if (!stop && g) setGate(g); }).catch(() => {});
    };
    load();
    const t = setInterval(load, 120_000);
    document.addEventListener("visibilitychange", load);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, []);
  const waitingNow = (gate && !gate.open) || queued;
  useEffect(() => {
    if (!waitingNow || linked !== null) return;
    telegram.status().then((s) => setLinked(!s.configured || s.linked)).catch(() => setLinked(true));
  }, [waitingNow, linked]);
  useEffect(() => {
    if (waitingNow && linked === false && sessionStorage.getItem(SEEN) !== "1") { sessionStorage.setItem(SEEN, "1"); setSheet(true); }
  }, [waitingNow, linked]);

  return (
    <>
      {gate && !gate.open && !hidden && (
        <div className="ai-gate" role="status">
          <p>
            <b>🔥 ضغط كبير جدًا من الطلاب دلوقتي</b>
            <span>أي طلب هيتحفظ بالدور ومش هيتحسب عليك{gate.waiting > 0 ? `، وقدامك ${ar(gate.waiting)} طلب` : ""}. الطاقة بترجع حوالي الساعة {gate.reopenText} (بتوقيت القاهرة).</span>
          </p>
          <div className="ai-gate-actions">
            {linked !== true && <button type="button" className="btn primary" onClick={() => setSheet(true)}>📲 خلّيه يوصلني</button>}
            <button type="button" className="ai-gate-x" aria-label="اقفل" onClick={() => { sessionStorage.setItem("tawaqqa.gateHidden", "1"); setHidden(true); }}>×</button>
          </div>
        </div>
      )}
      {sheet && <TelegramLineSheet gate={gate} onLinked={() => setLinked(true)} onClose={() => setSheet(false)} />}
    </>
  );
}

/** The one-tap «اربط تليجرام» sheet: number in line, when capacity is back, and why Telegram matters now. */
export function TelegramLineSheet({ gate, onLinked, onClose }: { gate: Gate | null; onLinked: () => void; onClose: () => void }) {
  const [state, setState] = useState<"idle" | "opening" | "waiting" | "done" | "error">("idle");
  const [link, setLink] = useState<string | null>(null);
  const poll = useRef<number | null>(null);
  useEffect(() => () => { if (poll.current) clearInterval(poll.current); }, []);

  async function connect() {
    setState("opening");
    const tab = window.open("about:blank", "_blank"); // inside the tap, so phones don't block it
    try {
      const c = await telegram.code();
      setLink(c.link);
      if (tab) tab.location.href = c.link;
      setState("waiting");
      poll.current = window.setInterval(() => {
        telegram.status(true).then((s) => {
          if (s.linked) { if (poll.current) clearInterval(poll.current); setState("done"); onLinked(); }
        }).catch(() => {});
      }, 4000);
    } catch {
      tab?.close();
      setState("error");
    }
  }

  return (
    <div className="tgl-back" role="dialog" aria-modal="true" aria-labelledby="tgl-title">
      <div className="tgl-sheet">
        {state === "done" ? (
          <>
            <div className="tgl-ok" aria-hidden>✅</div>
            <h2 id="tgl-title">اتربط! خلاص اطمّن</h2>
            <p className="tgl-lead">أول ما ييجي دورك، التحليل أو الإجابة هيوصلوك على تليجرام في نفس اللحظة. تقدر تقفل المنصة وتذاكر أو تنام.</p>
            <button type="button" className="btn primary tgl-go" onClick={onClose}>تمام 👌</button>
          </>
        ) : (
          <>
            <span className="tgl-tag">🎟️ مكانك في الدور محجوز</span>
            <h2 id="tgl-title">فاضل خطوة واحدة بس عشان يوصلك</h2>
            <p className="tgl-lead">
              فيه ضغط رهيب على توقّع دلوقتي{gate && !gate.open && gate.reopenText ? `، والطاقة بترجع حوالي الساعة ${gate.reopenText}` : ""}.
              {" "}طلبك متسجّل{gate && gate.waiting > 0 ? ` وقدامك ${ar(gate.waiting)} طلب` : ""}، والمشتركين ليهم الأولوية في الدور.
            </p>
            <ul className="tgl-why">
              <li><b>📲 على تليجرام:</b> التحليل يوصلك في نفس الثانية اللي ييجي فيها دورك، حتى لو المنصة مقفولة وإنت نايم.</li>
              <li><b>⚠️ من غير تليجرام:</b> هتفضل تفتح المنصة كل شوية تشوف دورك جه ولا لسه.</li>
            </ul>
            <button type="button" className="btn primary tgl-go" disabled={state === "opening"} onClick={() => void connect()}>
              {state === "opening" ? "بنفتح تليجرام…" : state === "waiting" ? "📲 افتح تليجرام تاني" : "📲 اربط تليجرام في ثانية"}
            </button>
            {state === "waiting" && <p className="tgl-hint">في تليجرام دوس <b>«Start»</b> وارجع هنا. هنعرف لوحدنا إنه اتربط.{link && <> لو ماتفتحش: <a href={link} target="_blank" rel="noopener noreferrer">افتحه من هنا</a>.</>}</p>}
            {state === "error" && <p className="error" role="alert">محصلش، دوس تاني كمان ثواني.</p>}
            <button type="button" className="link-btn tgl-later" onClick={onClose}>هفتح المنصة بنفسي</button>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * «⚡ الأولوية للمشتركين» on the upload screen (Ibrahim, 16 Dec): only while there really is a line (AI out, or
 * requests waiting), never for subscribers. It blocks nothing: «هستنى دوري» just closes it and the student goes on.
 */
export function PriorityCard({ onSubscribe, egp }: { onSubscribe: () => void; egp: number }) {
  const [gate, setGate] = useState<Gate | null>(null);
  const [closed, setClosed] = useState(() => sessionStorage.getItem("tawaqqa.priorityCard") === "1");
  useEffect(() => {
    if (closed) return;
    let stop = false;
    fetch(`${API_URL}/api/ai-status`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((g: Gate | null) => { if (!stop && g) setGate(g); }).catch(() => {});
    return () => { stop = true; };
  }, [closed]);
  if (closed || !gate || (gate.open && gate.waiting <= 0)) return null;
  const close = () => { sessionStorage.setItem("tawaqqa.priorityCard", "1"); setClosed(true); };
  return (
    <div className="prio-card" role="status">
      <p>
        <b>🔥 فيه ضغط على توقّع دلوقتي{gate.waiting > 0 ? `، وقدامك ${ar(gate.waiting)} طلب في الدور` : ""}.</b>
        <span>⚡ المشتركين بيتخدموا الأول. اشترك (الترم كله بـ{ar(egp)} جنيه) وتحليلك يطلع قبل الباقيين.</span>
      </p>
      <div className="prio-actions">
        <button type="button" className="btn primary" onClick={onSubscribe}>⚡ اشترك وتقدّم</button>
        <button type="button" className="link-btn" onClick={close}>هستنى دوري</button>
      </div>
    </div>
  );
}
