/**
 * «📬 مفيش سؤال يضيع»: when every AI failed on a question at that moment, it is saved instead of lost.
 * «🤖 موظف توقّع» answers it a few minutes later (free — the student's charge was already refunded), the
 * answer lands in the conversation, on Telegram, and as a card in the app.
 */
import * as cloud from "../cloud.js";
import { freeAnswer } from "../engine.js";
import { tellStudent } from "./automation.js";
import { aiOpen, paidFirst, paidSet } from "./aiGate.js";

export const queuedText = (lang: string) =>
  lang === "en"
    ? "📬 Got your question ✅ It's saved and was NOT counted. Tawaqqa will send you the answer here within minutes (and on Telegram if linked)."
    : "📬 سؤالك وصل ✅ اتحفظ ومش اتحسب عليك. توقّع هيبعتلك الإجابة هنا خلال دقايق (وعلى تيليجرام لو مربوط).";

export async function enqueue(uid: string, kind: "tutor" | "ask", question: string, payload: Record<string, unknown>): Promise<boolean> {
  if (!cloud.cloudMode) return false;
  // At most 5 waiting per student: a burst of failures shouldn't become a burst of late messages.
  const { count } = await cloud.admin!.from("ai_queue").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("status", "pending");
  if ((count ?? 0) >= 5) return false;
  const { error } = await cloud.admin!.from("ai_queue").insert({ user_id: uid, kind, question: question.slice(0, 4000), payload });
  return !error;
}

type Row = { id: string; user_id: string; kind: "tutor" | "ask"; question: string; payload: Record<string, unknown>; tries: number };

/** Answers what's waiting (subscribers first, then oldest first, a few per run). Called from the ops sweep and the daily cron. */
export async function drain(appUrl: string, max = 4): Promise<{ answered: number; failed: number }> {
  const out = { answered: 0, failed: 0 };
  if (!cloud.cloudMode) return out;
  // «🚦 الدور»: while every AI is out, nobody's turn is spent on a call that can't succeed (no tries burned).
  if (!aiOpen()) return out;
  const since = new Date(Date.now() - 7 * 24 * 3_600_000).toISOString();
  const { data, error } = await cloud.admin!.from("ai_queue").select("id,user_id,kind,question,payload,tries").eq("status", "pending").gte("created_at", since).order("created_at").limit(60);
  if (error) return out;
  // «🚦 الدور»: subscribers first, oldest first inside each group (paid status read now, so a new subscriber jumps ahead).
  const all = (data as Row[]) ?? [];
  const next = paidFirst(all, await paidSet(all.map((r) => r.user_id)).catch(() => new Set<string>())).slice(0, max);
  // Imported here: the orchestrator imports this module (it enqueues), so a top-level import would be circular.
  const { academicTurn } = await import("./orchestrator.js");
  for (const r of next) {
    let answer: string | null = null;
    try {
      if (r.kind === "tutor") {
        const t = await academicTurn({ channel: "website", ...(r.payload as object), uid: r.user_id, text: r.question, free: true, history: [] } as unknown as Parameters<typeof academicTurn>[0]);
        if (t.ok && !t.queued) answer = t.reply;
      } else {
        const p = r.payload as { stage?: string; lang?: "ar" | "en" | "mixed" };
        answer = await freeAnswer({ stage: p.stage ?? "", question: r.question, history: [], lang: p.lang ?? "ar" });
      }
    } catch (e) {
      console.error("queue answer failed", (e as Error).message);
    }
    if (answer) {
      await cloud.admin!.from("ai_queue").update({ status: "done", answer, answered_at: new Date().toISOString(), tries: r.tries + 1 }).eq("id", r.id);
      const body = `✅ جه دورك! ودي إجابة سؤالك:\n«${r.question.slice(0, 200)}»\n\n${answer.slice(0, 3300)}\n\n${appUrl.replace(/\/$/, "")}/`;
      await tellStudent(r.user_id, { kind: "text", body }).catch(() => false);
      out.answered++;
    } else {
      const tries = r.tries + 1;
      await cloud.admin!.from("ai_queue").update({ tries, ...(tries >= 4 ? { status: "failed" } : {}) }).eq("id", r.id);
      out.failed++;
    }
  }
  return out;
}

/** The student's answered-but-unseen questions (the «📬 جاوبنا سؤالك» card). */
export async function mine(uid: string) {
  if (!cloud.cloudMode) return [];
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data } = await cloud.admin!.from("ai_queue").select("id,question,answer,status,created_at,answered_at").eq("user_id", uid).is("seen_at", null).in("status", ["pending", "done"]).gte("created_at", since).order("created_at", { ascending: false }).limit(10);
  return (data as { id: string; question: string; answer: string | null; status: string; created_at: string; answered_at: string | null }[]) ?? [];
}
export async function markSeen(uid: string, ids: string[]) {
  if (!cloud.cloudMode || !ids.length) return;
  await cloud.admin!.from("ai_queue").update({ seen_at: new Date().toISOString() }).eq("user_id", uid).eq("status", "done").in("id", ids.slice(0, 20));
}
