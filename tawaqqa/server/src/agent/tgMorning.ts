/**
 * «صباح الخير» on Telegram: once a day (from the daily cron) every linked student who hasn't opted out
 * gets where they stand in their current subject, their goal, and today's first step — with tap buttons.
 * Telegram has no paid template rule, so this costs nothing. Each student gets it at most once a day.
 */
import * as cloud from "../cloud.js";
import { coachCommand, emphasisPicks, type CoachCourse, type DoctorSaid } from "./coach.js";
import { sendTelegram, tgConfigured } from "./telegram.js";

export function morningText(name: string | null, readiness: string, reminder?: DoctorSaid | null): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  const star = reminder ? `\n\n⭐ افتكر: الدكتور قال «${reminder.quotes[0].quote.slice(0, 100)}» — عن ${reminder.point.slice(0, 80)}. راجعها النهارده 20 دقيقة.` : "";
  return `☀️ صباح الخير${first ? ` يا ${first}` : ""}!\n\n${readiness}${star}\n\n💪 25 دقيقة تركيز النهارده بتفرق. ابدأ من الزرار اللي تحت.`;
}

/** One rotating emphasis reminder per day, from the topics the student hasn't mastered yet. */
export function dailyReminder(course: CoachCourse, now = new Date()): DoctorSaid | null {
  const picks = emphasisPicks(course, 10).filter((d) => !(d.topicId && course.mastery?.[d.topicId] === 2));
  return picks.length ? picks[Math.floor(now.getTime() / 86_400_000) % picks.length] : null;
}

export async function sendMornings(now = new Date(), limit = Number(process.env.TG_MORNING_PER_RUN || 300)) {
  if (!tgConfigured() || !cloud.cloudMode) return { sent: 0 };
  const db = cloud.admin!;
  const day = now.toISOString().slice(0, 10);
  // Every linked student, page by page: the old single `.limit(300)` returned the same first 300 every run,
  // so (all already claimed) students after them never got a morning message. `limit` now caps NEW sends per run.
  const { data: links } = await cloud.allRows<{ user_id: string; chat_id: string; active_analysis: string | null }>((a, b) => db.from("telegram_links").select("user_id,chat_id,active_analysis").is("opted_out_at", null).order("user_id").range(a, b), 200_000);
  let sent = 0;
  let tried = 0;
  for (const l of links) {
    if (tried >= limit) break;
    // Claim first: a retried cron never sends twice.
    const { error: claimed } = await db.from("telegram_events").insert({ id: `morning:${l.user_id}:${day}`, direction: "out", chat_id: l.chat_id, user_id: l.user_id, kind: "morning", status: "queued" });
    if (claimed) continue;
    tried++;
    try {
      let q = db.from("analyses").select("id,result,mastery,exam_date,goal:extras->goal,doctorSaid:extras->doctorSaid").eq("user_id", l.user_id);
      q = l.active_analysis && !l.active_analysis.startsWith("subj:") ? q.eq("id", l.active_analysis) : q.order("created_at", { ascending: false }).limit(1);
      const { data } = await q.maybeSingle();
      if (!data) continue; // nothing analysed yet — no nagging
      const goal = (data.goal as { target?: unknown } | null)?.target;
      const course: CoachCourse = { id: data.id, result: data.result, mastery: data.mastery ?? {}, examDate: data.exam_date ?? null, goal: typeof goal === "number" ? goal : null, paid: await cloud.isPaid(l.user_id), doctorSaid: Array.isArray(data.doctorSaid) ? (data.doctorSaid as unknown as DoctorSaid[]) : null };
      const out = coachCommand("جاهزيتي", course, now);
      if (!out) continue;
      const profile = await cloud.profileOf(l.user_id);
      await sendTelegram(l.chat_id, { kind: "buttons", body: morningText((profile as { full_name?: string | null } | null)?.full_name ?? null, out.body, dailyReminder(course, now)), buttons: [{ id: "cmd:خطة", title: "📅 خطة النهارده" }, ...(out.buttons ?? [])].slice(0, 5) });
      await db.from("telegram_events").update({ status: "sent" }).eq("id", `morning:${l.user_id}:${day}`);
      sent++;
    } catch (e) {
      await db.from("telegram_events").update({ status: "failed", error: String((e as Error).message).slice(0, 200) }).eq("id", `morning:${l.user_id}:${day}`);
    }
  }
  return { sent };
}
