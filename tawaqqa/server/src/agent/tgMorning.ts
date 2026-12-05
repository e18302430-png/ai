/**
 * «صباح الخير» on Telegram: once a day (from the daily cron) every linked student who hasn't opted out
 * gets where they stand in their current subject, their goal, and today's first step — with tap buttons.
 * Telegram has no paid template rule, so this costs nothing. Each student gets it at most once a day.
 */
import * as cloud from "../cloud.js";
import { coachCommand, type CoachCourse } from "./coach.js";
import { sendTelegram, tgConfigured } from "./telegram.js";

export function morningText(name: string | null, readiness: string): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return `☀️ صباح الخير${first ? ` يا ${first}` : ""}!\n\n${readiness}\n\n💪 25 دقيقة تركيز النهارده بتفرق. ابدأ من الزرار اللي تحت.`;
}

export async function sendMornings(now = new Date(), limit = Number(process.env.TG_MORNING_PER_RUN || 300)) {
  if (!tgConfigured() || !cloud.cloudMode) return { sent: 0 };
  const db = cloud.admin!;
  const day = now.toISOString().slice(0, 10);
  const { data: links } = await db.from("telegram_links").select("user_id,chat_id,active_analysis").is("opted_out_at", null).limit(limit);
  let sent = 0;
  for (const l of (links ?? []) as { user_id: string; chat_id: string; active_analysis: string | null }[]) {
    // Claim first: a retried cron never sends twice.
    const { error: claimed } = await db.from("telegram_events").insert({ id: `morning:${l.user_id}:${day}`, direction: "out", chat_id: l.chat_id, user_id: l.user_id, kind: "morning", status: "queued" });
    if (claimed) continue;
    try {
      let q = db.from("analyses").select("id,result,mastery,exam_date,extras").eq("user_id", l.user_id);
      q = l.active_analysis && !l.active_analysis.startsWith("subj:") ? q.eq("id", l.active_analysis) : q.order("created_at", { ascending: false }).limit(1);
      const { data } = await q.maybeSingle();
      if (!data) continue; // nothing analysed yet — no nagging
      const goal = (data.extras as { goal?: { target?: unknown } } | null)?.goal?.target;
      const course: CoachCourse = { id: data.id, result: data.result, mastery: data.mastery ?? {}, examDate: data.exam_date ?? null, goal: typeof goal === "number" ? goal : null };
      const out = coachCommand("جاهزيتي", course, now);
      if (!out) continue;
      const profile = await cloud.profileOf(l.user_id);
      await sendTelegram(l.chat_id, { kind: "buttons", body: morningText((profile as { full_name?: string | null } | null)?.full_name ?? null, out.body), buttons: [{ id: "cmd:خطة", title: "📅 خطة النهارده" }, ...(out.buttons ?? [])].slice(0, 5) });
      await db.from("telegram_events").update({ status: "sent" }).eq("id", `morning:${l.user_id}:${day}`);
      sent++;
    } catch (e) {
      await db.from("telegram_events").update({ status: "failed", error: String((e as Error).message).slice(0, 200) }).eq("id", `morning:${l.user_id}:${day}`);
    }
  }
  return { sent };
}
