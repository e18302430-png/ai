import { useEffect, useState } from "react";
import { API_URL } from "../lib/api";
import "./ai-gate.css";

type Gate = { open: boolean; reopenText: string | null; waiting: number };
const ar = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/**
 * «🚦 الدور»: when every AI is out, a calm bar on every screen says so before the student uploads or asks —
 * requests are saved in line (first come, first served) and come back by Telegram when their turn comes.
 */
export function AiGateBanner({ onTelegram }: { onTelegram: () => void }) {
  const [gate, setGate] = useState<Gate | null>(null);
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
  if (!gate || gate.open || hidden) return null;
  return (
    <div className="ai-gate" role="status">
      <p>
        <b>🔥 ضغط كبير جدًا من الطلاب دلوقتي</b>
        <span>أي طلب هيتحفظ بالدور ومش هيتحسب عليك{gate.waiting > 0 ? `، وقدامك ${ar(gate.waiting)} طلب` : ""}. الطاقة بترجع حوالي الساعة {gate.reopenText} (بتوقيت القاهرة)، وأول ما ييجي دورك يوصلك.</span>
      </p>
      <div className="ai-gate-actions">
        <button type="button" className="btn primary" onClick={onTelegram}>📲 اربط تليجرام</button>
        <button type="button" className="ai-gate-x" aria-label="اقفل" onClick={() => { sessionStorage.setItem("tawaqqa.gateHidden", "1"); setHidden(true); }}>×</button>
      </div>
    </div>
  );
}
