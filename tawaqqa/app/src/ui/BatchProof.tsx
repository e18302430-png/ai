import { useEffect, useState } from "react";
import { social, type Social } from "../lib/api";
import { useT } from "./context";
import "./invite.css";

/** «👥 X من دفعتك على توقّع» — real numbers only, and only once there are enough to mean something. */
export function BatchProof() {
  const { lang } = useT();
  const [s, setS] = useState<Social | null>(null);
  useEffect(() => { void social().then(setS); }, []);
  if (!s?.kind) return null;
  const ar = lang === "ar";
  const uni = s.kind === "uni";
  const line = s.batch >= 5
    ? (ar ? `👥 ${s.batch} طالب من ${uni ? "دفعتك" : "شعبتك"} بيذاكروا على توقّع` : `👥 ${s.batch} students from your ${uni ? "year" : "track"} study on Tawaqqa`)
    : s.faculty >= 10
      ? (ar ? `👥 ${s.faculty} طالب من ${uni ? "كليتك" : "الثانوية العامة"} بيذاكروا على توقّع` : `👥 ${s.faculty} students from your ${uni ? "faculty" : "system"} study on Tawaqqa`)
      : null;
  return line ? <div className="batch-proof" role="note">{line}</div> : null;
}
