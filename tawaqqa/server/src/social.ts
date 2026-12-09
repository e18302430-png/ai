/** «👥 دفعتك هنا»: LIKE patterns for the student's batch (same year) and faculty/track, from profiles.track. */
export function placeKeys(track: string | null | undefined): { kind: "uni" | "school"; batch: string; faculty: string } | null {
  const p = (track ?? "").split("|");
  const safe = (x: string | undefined) => (x ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  if (p[0] === "uni" && safe(p[2]) && safe(p[3])) return { kind: "uni", batch: `uni|%|${safe(p[2])}|${safe(p[3])}|${Number(p[4]) || 1}`, faculty: `uni|%|${safe(p[2])}|${safe(p[3])}|%` };
  if (p[0] === "school" && safe(p[1]) && safe(p[2])) return { kind: "school", batch: `school|${safe(p[1])}|${safe(p[2])}%`, faculty: `school|${safe(p[1])}|%` };
  return null;
}
