/**
 * «🚨 غرفة طوارئ ليلة الامتحان» on Telegram: in the 48 hours before an exam, a quick question from the
 * student's own mock exam every 4 hours (09:00–23:00 Cairo), as a native quiz. One per slot, claimed.
 */
import * as cloud from "../cloud.js";
import { tellStudent } from "./automation.js";
import { claim } from "./ops.js";

type MockQ = { prompt: string; options: string[]; correct_option: number | null; model_answer: string; type: string };

/** Pure: the slot's question — MCQ/true-false with a valid key, rotating so each slot asks a different one. */
export function rushQuestion(qs: MockQ[], slot: number): MockQ | null {
  const ok = qs.filter((q) => q.options.length >= 2 && q.options.length <= 10 && q.correct_option !== null && q.correct_option >= 0 && q.correct_option < q.options.length && q.prompt.length <= 280);
  return ok.length ? ok[slot % ok.length] : null;
}

export async function examRush(now = new Date(), appUrl = ""): Promise<number> {
  if (!cloud.cloudMode) return 0;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(now));
  // 9:00–21:59 only, one every 6 h (about 3 a day): the night before an exam is for sleep.
  if (hour < 9 || hour >= 22) return 0;
  const slot = Math.floor(now.getTime() / (6 * 3_600_000));
  const db = cloud.admin!;
  const { data: exams } = await db.from("exams").select("user_id,subject,exam_at,analysis_id").gte("exam_at", now.toISOString()).lte("exam_at", new Date(now.getTime() + 48 * 3_600_000).toISOString()).limit(500);
  const rows = (exams as { user_id: string; subject: string; exam_at: string; analysis_id: string | null }[]) ?? [];
  if (!rows.length) return 0;
  const { data: links } = await db.from("telegram_links").select("user_id").in("user_id", [...new Set(rows.map((r) => r.user_id))]).is("opted_out_at", null);
  const linked = new Set(((links as { user_id: string }[]) ?? []).map((l) => l.user_id));
  let sent = 0;
  for (const e of rows) {
    if (!linked.has(e.user_id)) continue; // exams from the schedule / «فاضلّك كام ساعة؟» count too
    if (!(await claim(`rush:${e.user_id}:${slot}`))) continue; // one per student per 6 hours, even with 2 exams
    const { data: a } = e.analysis_id ? await db.from("analyses").select("result").eq("id", e.analysis_id).eq("user_id", e.user_id).maybeSingle() : { data: null };
    const qs = ((a as { result?: { mock_exam?: { questions?: MockQ[] } } } | null)?.result?.mock_exam?.questions) ?? [];
    const q = rushQuestion(qs, slot);
    const hours = Math.max(1, Math.round((new Date(e.exam_at).getTime() - now.getTime()) / 3_600_000));
    const head = `🚨 فاضل ${hours} ساعة على امتحان ${e.subject}`;
    const ok = q
      ? await tellStudent(e.user_id, { kind: "quiz", body: `${head} — سؤال سريع من امتحانك التجريبي 👇`, question: q.prompt, options: q.options.map((o) => o.slice(0, 100)), correct: q.correct_option!, explanation: q.model_answer.slice(0, 190) }).catch(() => false)
      : await tellStudent(e.user_id, { kind: "text", body: `${head}.\nادخل «غرفة الطوارئ» في توقّع: أهم المواضيع اللي لسه مقفلتهاش + امتحان تجريبي بالوقت 💪\n${appUrl.replace(/\/$/, "")}/` }).catch(() => false);
    if (ok) sent++;
  }
  return sent;
}
