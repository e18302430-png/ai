/**
 * «🕵️ موظف الدعم» — before a word is written to the student, it opens their account and looks:
 * payments, analyses, quota, the errors they hit today, Telegram. It fixes what it may fix on its own
 * (a stuck analysis → refunded now; a payment waiting → the admins get it again with ✅/❌ buttons),
 * and its answer states those facts, not generic advice. Money is never confirmed or promised by it.
 */
import * as cloud from "../cloud.js";
import { playbook } from "./ops.js";
import { notAFailure } from "../jobCodes.js";
import { tellAdmins } from "./notify.js";
import { PRICES } from "../paymob.js";

export interface Account {
  now: Date;
  paidUntil: string | null;
  remaining: number;
  jobs: { status: string; error: string | null; created_at: string }[];
  payments: { id: string; amount_egp: number; status: string; admin_note: string | null; created_at: string }[];
  problems: { code: string; created_at: string }[];
  telegram: boolean;
}
export interface Finding { fact: string; action?: "refund_stuck" | "nudge_payment"; paymentId?: string }

const mins = (now: Date, iso: string) => Math.max(1, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
const ago = (now: Date, iso: string) => {
  const m = mins(now, iso);
  return m < 60 ? `من ${m} دقيقة` : m < 1440 ? `من ${Math.round(m / 60)} ساعة` : `من ${Math.round(m / 1440)} يوم`;
};
const day = (iso: string) => new Date(iso).toLocaleDateString("ar-EG", { day: "numeric", month: "long", timeZone: "Africa/Cairo" });

/** Pure: what the account shows, newest and most important first (unit-tested). */
export function diagnose(a: Account, appUrl = ""): Finding[] {
  const out: Finding[] = [];
  const now = a.now;
  // 💳 Payments in the last 7 days.
  const pay = a.payments.filter((p) => now.getTime() - new Date(p.created_at).getTime() < 7 * 86_400_000).sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
  if (pay?.status === "pending") out.push({ fact: `💳 دفعتك (${pay.amount_egp} ج) وصلتنا ${ago(now, pay.created_at)} ولسه بتتراجع. نبّهت المسؤول دلوقتي بيها تاني، وأول ما يتأكد هتتفعّل لوحدك وتوصلك رسالة.`, action: "nudge_payment", paymentId: pay.id });
  else if (pay?.status === "rejected") out.push({ fact: `💳 آخر دفعة (${pay.amount_egp} ج) اترفضت${pay.admin_note ? ` — السبب: «${pay.admin_note}»` : ""}. لو متأكد إنك حوّلت، ابعت صورة الإيصال هنا والفريق هيراجعها.` });
  const paid = !!a.paidUntil && new Date(a.paidUntil) > now;
  if (paid) out.push({ fact: `✅ اشتراكك شغّال لحد ${day(a.paidUntil!)}.` });
  else if (pay?.status === "approved") out.push({ fact: `⚠️ دفعتك اتأكدت بس الاشتراك مش ظاهر شغّال — الفريق هيراجعه حالًا.` });
  // 📄 Analyses: one stuck right now, or failed today.
  const stuck = a.jobs.find((j) => j.status === "running" && mins(now, j.created_at) > 6);
  if (stuck) out.push({ fact: `🛠️ كان عندك تحليل واقف ${ago(now, stuck.created_at)} — وقّفته ورجّعتلك الرصيد. ارفع تاني دلوقتي.`, action: "refund_stuck" });
  const failed = a.jobs.find((j) => (j.status === "failed" || j.status === "refunded") && !notAFailure(j.error) && mins(now, j.created_at) < 24 * 60);
  if (failed && !stuck) {
    const code = (failed.error ?? "internal").split(":")[0].trim();
    const pb = playbook(code, { appUrl });
    out.push({ fact: pb ? `${pb.title} (${ago(now, failed.created_at)})\n${pb.text}` : `🛠️ آخر تحليل ليك ماكملش ${ago(now, failed.created_at)} — والرصيد رجعلك ✅` });
  }
  // 🧮 Quota.
  if (!paid && a.remaining <= 0) out.push({ fact: `🧮 تحليلاتك المجانية خلصت. أرخص حاجة: باقة ليلة الامتحان بـ ${PRICES.exam_pass} ج (3 أيام كل حاجة مفتوحة) من «الاشتراك».` });
  else if (!paid && a.remaining > 0 && !a.jobs.length) out.push({ fact: `🎁 لسه عندك ${a.remaining} تحليل مجاني ماستخدمتهوش.` });
  // 📶 What went wrong on their phone today (upload cut, unreadable file…).
  const recent = a.problems.filter((p) => mins(now, p.created_at) < 24 * 60).sort((x, y) => y.created_at.localeCompare(x.created_at));
  const seen = new Set(out.map((f) => f.fact.split("\n")[0]));
  for (const p of recent) {
    const pb = playbook(p.code, { appUrl });
    if (pb && !seen.has(pb.title) && ![...seen].some((s) => s.startsWith(pb.title))) { out.push({ fact: `${pb.title}\n${pb.text}` }); seen.add(pb.title); }
    if (out.length >= 5) break;
  }
  return out;
}

/** Look at the account, fix what may be fixed, and return the findings for the answer. */
export async function investigate(uid: string, appUrl: string, ticketMsg: string, now = new Date()): Promise<Finding[]> {
  const db = cloud.admin!;
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const [quota, jobs, pays, probs, tg] = await Promise.all([
    cloud.quotaStatus(uid).catch(() => null),
    db.from("analysis_jobs").select("status,error,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(5),
    db.from("payments").select("id,amount_egp,status,admin_note,created_at").eq("user_id", uid).gte("created_at", since).order("created_at", { ascending: false }).limit(5),
    db.from("app_events").select("code,created_at").eq("user_id", uid).eq("kind", "problem").gte("created_at", new Date(now.getTime() - 86_400_000).toISOString()).limit(50),
    db.from("telegram_links").select("chat_id").eq("user_id", uid).is("opted_out_at", null).limit(1),
  ]);
  const found = diagnose({
    now,
    paidUntil: quota?.paid_until ?? null,
    remaining: quota?.remaining ?? 1,
    jobs: (jobs.data as Account["jobs"]) ?? [],
    payments: (pays.data as Account["payments"]) ?? [],
    problems: (probs.data as Account["problems"]) ?? [],
    telegram: !!(tg.data as unknown[] | null)?.length,
  }, appUrl);
  for (const f of found) {
    try {
      if (f.action === "refund_stuck") await cloud.sweepStuckJobs(6 * 60_000, uid);
      if (f.action === "nudge_payment" && f.paymentId) {
        const p = ((pays.data as Account["payments"]) ?? []).find((x) => x.id === f.paymentId);
        const who = await cloud.emailProfile(uid).catch(() => null);
        const name = (who as { full_name?: string | null } | null)?.full_name || who?.email || "طالب";
        await tellAdmins({
          appUrl,
          subject: `💳 ${name} بيسأل على دفعته`,
          text: `💳 ${name} بعت رسالة دعم وهو مستني تفعيل دفعته (${p?.amount_egp ?? "؟"} ج) من ${p ? mins(now, p.created_at) : "؟"} دقيقة.\n\nرسالته: «${ticketMsg.slice(0, 300)}»\n\nراجع الدفع من لوحة الإدارة ← الدفع.`,
          tg: { kind: "buttons", body: `💳 ${name} مستني تفعيل دفعته (${p?.amount_egp ?? "؟"} ج) من ${p ? mins(now, p.created_at) : "؟"} دقيقة، وبعت رسالة دعم:\n«${ticketMsg.slice(0, 300)}»`, buttons: [{ id: `pay:ok:${f.paymentId}`, title: "✅ وصل — فعّل الطالب" }, { id: `pay:no:${f.paymentId}`, title: "❌ موصلش — ارفض" }] },
        });
      }
    } catch (e) {
      console.error("support agent action", (e as Error).message);
    }
  }
  return found;
}
