/**
 * «📊 ملخصك الأسبوعي» on Telegram (Friday morning, Cairo): for every subject, the expected mark out of 100
 * (the same honest estimate as the app's «💰 بنك الدرجات»), the gap to the student's goal, the most
 * valuable lesson for next week (the doctor's «مهم» counts extra), and the days left.
 * One message per student per week (claimed in telegram_events).
 */
import * as cloud from "../cloud.js";
import { sendTelegram, tgConfigured } from "./telegram.js";

const KNOW = [0.3, 0.65, 0.9] as const;
interface T { id: string; name: string; probability: number; signals?: { marks_share?: number } }
const weightOf = (t: T) => {
  const m = Number.isFinite(t.signals?.marks_share) ? Math.max(0, Math.min(1, t.signals!.marks_share!)) : 0.5;
  return Math.max(0, t.probability) * (0.4 + 0.6 * m);
};
const minutesFor = (t: T, from: number) => Math.max(10, Math.round(((30 + 60 * t.probability) * (from === 2 ? 0.5 : from === 1 ? 0.75 : 1)) / 5) * 5);

export interface SubjectWeek { subject: string; now: number; goal: number | null; best: { name: string; marks: number; doctor: boolean } | null; days: number | null }

/** Pure: one subject's numbers for the digest. */
export function subjectWeek(subject: string, topics: T[], mastery: Record<string, number>, goal: number | null, doctorTopics: Set<string>, examDate: string | null, now = new Date()): SubjectWeek {
  const W = topics.reduce((s, t) => s + weightOf(t), 0);
  const score = W > 0 ? topics.reduce((s, t) => s + weightOf(t) * KNOW[(mastery[t.id] ?? 0) as 0 | 1 | 2], 0) / W : 0;
  let best: SubjectWeek["best"] = null;
  let bestRate = -1;
  for (const t of topics) {
    const from = (mastery[t.id] ?? 0) as 0 | 1 | 2;
    if (from >= 2 || W <= 0) continue;
    const gain = (weightOf(t) * (KNOW[2] - KNOW[from])) / W * 100;
    const doctor = doctorTopics.has(t.id);
    const rate = (gain / minutesFor(t, from)) * (doctor ? 1.35 : 1);
    if (rate > bestRate) { bestRate = rate; best = { name: t.name, marks: Math.max(1, Math.round(gain)), doctor }; }
  }
  const days = examDate ? Math.ceil((new Date(`${examDate}T00:00:00+02:00`).getTime() - now.getTime()) / 86_400_000) : null;
  return { subject, now: Math.round(score * 100), goal, best, days: days !== null && days >= 0 ? days : null };
}

/** Pure: the Telegram message. */
export function weeklyText(name: string | null, weeks: SubjectWeek[]): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  const lines = [`📊 ملخصك الأسبوعي${first ? ` يا ${first}` : ""}`, ""];
  for (const w of weeks) {
    lines.push(`📚 ${w.subject} — درجتك المتوقعة ${w.now}/100${w.goal !== null ? (w.now >= w.goal ? ` · 🎯 وصلت هدفك (${w.goal})! 🎉` : ` · 🎯 فاضلك ${w.goal - w.now} درجة لهدفك`) : ""}`);
    if (w.best) lines.push(`   💎 أغلى درس للأسبوع الجاي: «${w.best.name}» (+${w.best.marks} درجة)${w.best.doctor ? " ⭐ الدكتور قال مهم" : ""}`);
    if (w.days !== null) lines.push(`   ⏳ الامتحان بعد ${w.days} يوم`);
    lines.push("");
  }
  lines.push("كل درس بتخلّصه بيزوّد درجتك المتوقعة — ابدأ بأغلى درس 👇");
  return lines.join("\n");
}

const cairo = (d: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", weekday: "short", hour: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { weekday: p.weekday as string, hour: Number(p.hour), date: `${p.year}-${p.month}-${p.day}` };
};

/** Cron: Friday morning → one digest per linked student. */
export async function sendWeeklyDigests(now = new Date(), force = false, limit = 300): Promise<number> {
  if (!tgConfigured() || !cloud.cloudMode) return 0;
  const c = cairo(now);
  if (!force && (c.weekday !== "Fri" || c.hour < 6 || c.hour > 11)) return 0;
  const db = cloud.admin!;
  // Every linked student, page by page (a single `.limit(300)` gave the same first 300 every run); `limit` caps NEW digests per run.
  const { data: links } = await cloud.allRows<{ user_id: string; chat_id: string }>((a, b) => db.from("telegram_links").select("user_id,chat_id").is("opted_out_at", null).order("user_id").range(a, b), 200_000);
  let sent = 0;
  let tried = 0;
  for (const l of links) {
    if (tried >= limit) break;
    const { error: dup } = await db.from("telegram_events").insert({ id: `weekly:${l.user_id}:${c.date}`, direction: "out", chat_id: l.chat_id, user_id: l.user_id, kind: "weekly", status: "queued" });
    if (dup) continue;
    tried++;
    const [{ data: rows }, { data: prof }] = await Promise.all([
      db.from("analyses").select("subject:result->meta->>subject,topics:result->topics,mastery,exam_date,goal:extras->goal,doctorSaid:extras->doctorSaid").eq("user_id", l.user_id).order("created_at", { ascending: false }).limit(5),
      db.from("profiles").select("full_name").eq("id", l.user_id).maybeSingle(),
    ]);
    const weeks = ((rows ?? []) as { subject: string; topics: T[] | null; mastery: Record<string, number> | null; exam_date: string | null; goal: { target?: number } | null; doctorSaid: { topicId?: string | null }[] | null }[])
      .filter((r) => Array.isArray(r.topics) && r.topics.length)
      .map((r) => subjectWeek(r.subject || "مادة", r.topics!, r.mastery ?? {}, typeof r.goal?.target === "number" ? r.goal.target : null, new Set((r.doctorSaid ?? []).map((d) => d.topicId ?? "").filter(Boolean)), r.exam_date, now));
    if (!weeks.length) continue;
    await sendTelegram(l.chat_id, { kind: "buttons", body: weeklyText((prof as { full_name?: string | null } | null)?.full_name ?? null, weeks), buttons: [{ id: "cmd:خطة", title: "📅 خطة النهارده" }, { id: "cmd:مهم", title: "⭐ الدكتور قال مهم" }] })
      .then(() => sent++, (e: Error) => console.error("weekly digest", e.message));
  }
  return sent;
}
