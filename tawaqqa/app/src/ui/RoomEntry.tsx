import { useEffect, useState } from "react";
import { useT } from "./context";
import { roomFeed, roomReady } from "../lib/api";
import "../screens/room.css";

/** Home door to «💬 أوضة الدفعة», with a real count of questions still waiting for someone from the batch. */
export function RoomEntry({ onOpen }: { onOpen: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [open, setOpen] = useState<number | null>(null);
  const [week, setWeek] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => { void roomReady().then(setReady); }, []);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void roomFeed("batch", { sort: "open" }).then((f) => { if (live && f.room) { setOpen(f.posts.length); setWeek(f.week.questions); } }).catch(() => {});
    return () => { live = false; };
  }, [ready]);
  const line = open
    ? ar ? `🙋 ${open} سؤال من دفعتك مستني حد يرد — يمكن إنت عارف الإجابة` : `🙋 ${open} questions from your batch are waiting for an answer`
    : week
      ? ar ? `${week} سؤال اتسأل الأسبوع ده — ادخل شوف` : `${week} questions this week — take a look`
      : ar ? "اسأل دفعتك أي حاجة من غير اسمك — ومحدش يعرف إنت مين" : "Ask your batch anything — anonymously";
  if (!ready) return null;
  return (
    <button type="button" className="rm-entry" onClick={onOpen}>
      <span className="rm-entry-ico" aria-hidden>💬{!!open && <i className="rm-live" />}</span>
      <span className="rm-entry-main">
        <span className="rm-entry-tags"><i>🔒 {ar ? "من غير أسماء" : "Anonymous"}</i><i>✨ {ar ? "جديد" : "New"}</i></span>
        <b>{ar ? "أوضة الدفعة" : "Batch room"}</b>
        <small>{line}</small>
      </span>
      <em>{ar ? "ادخل ←" : "Open →"}</em>
    </button>
  );
}
