/**
 * «🛟 إنقاذ الدفع»: a student who opened the subscribe page and left without paying gets ONE friendly
 * message (Telegram + email) an hour or more later: the transfer number, a one-tap Vodafone Cash code,
 * "send a screenshot of the transfer", and "everything unlocks the moment you send". Never twice, never to
 * someone who paid or has a request under review.
 */
import * as cloud from "../cloud.js";
import { PRICES } from "../paymob.js";
import { tellStudentEverywhere } from "./notify.js";

export const rescueKey = (uid: string) => `rescue:${uid}`;

/** Pure: who should get the message now. */
export function rescueTargets(input: {
  visits: { user_id: string | null; created_at: string }[];
  paidUntil: Map<string, string | null>;
  paymentsSince: Map<string, string>; // user → latest payment request time
  sent: Set<string>;
  now: Date;
}): string[] {
  const { visits, paidUntil, paymentsSince, sent, now } = input;
  const last = new Map<string, number>();
  for (const v of visits) {
    if (!v.user_id) continue;
    const t = new Date(v.created_at).getTime();
    if (t > (last.get(v.user_id) ?? 0)) last.set(v.user_id, t);
  }
  const out: string[] = [];
  for (const [uid, t] of last) {
    const age = now.getTime() - t;
    if (age < 60 * 60_000 || age > 48 * 3_600_000) continue; // give them an hour to finish on their own
    if (sent.has(rescueKey(uid))) continue;
    const paid = paidUntil.get(uid);
    if (paid && new Date(paid) > now) continue;
    const pay = paymentsSince.get(uid);
    if (pay && new Date(pay).getTime() >= t - 10 * 60_000) continue; // they did send something
    out.push(uid);
  }
  return out;
}

/** Pure: the message. */
export function rescueText(nums: { vodafone_cash: string; instapay: string }, appUrl: string): string {
  const v = nums.vodafone_cash.replace(/\D/g, "");
  return [
    "شفناك في صفحة الاشتراك 👀 لو حاجة وقفتك في الدفع، إحنا معاك خطوة بخطوة.",
    "",
    `🎁 خصم الانطلاق 50% لسه شغال: ليلة الامتحان ${PRICES.exam_pass} ج · أسبوع المادة ${PRICES.monthly} ج · الترم كله ${PRICES.all} ج.`,
    "",
    v ? `1️⃣ حوّل فودافون كاش على ${v}\n   أو من موبايلك اطلب: *9*7*${v}*${PRICES.all}#  (غيّر المبلغ حسب الباقة)` : nums.instapay ? `1️⃣ حوّل InstaPay على ${nums.instapay}` : "1️⃣ حوّل من صفحة الاشتراك",
    v && nums.instapay ? `   أو InstaPay على ${nums.instapay}` : "",
    "2️⃣ خد سكرين شوت للتحويل 📸 وارفعه في صفحة الاشتراك مع الرقم اللي حوّلت منه.",
    "3️⃣ أول ما تبعت، كل حاجة بتتفتحلك فورًا — من غير ما تستنى المراجعة.",
    "",
    `👉 ${appUrl.replace(/\/$/, "")}/?go=checkout`,
    "",
    "لو عندك أي سؤال رد على الرسالة دي وهنرد عليك.",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

export async function checkoutRescue(now: Date, appUrl: string): Promise<number> {
  if (!cloud.cloudMode) return 0;
  const cairoHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(now));
  if (cairoHour < 10 || cairoHour >= 23) return 0; // never at night
  const db = cloud.admin!;
  const since = new Date(now.getTime() - 48 * 3_600_000).toISOString();
  const { data: ev, error } = await db.from("app_events").select("user_id,created_at").eq("kind", "visit").eq("path", "checkout").not("user_id", "is", null).gte("created_at", since).limit(2000);
  if (error) return 0; // table missing → nothing to do
  const visits = (ev as { user_id: string | null; created_at: string }[]) ?? [];
  const ids = [...new Set(visits.map((v) => v.user_id!).filter(Boolean))];
  if (!ids.length) return 0;
  const [profiles, payments, sent, settings] = await Promise.all([
    db.from("profiles").select("id,paid_until").in("id", ids),
    db.from("payments").select("user_id,created_at").in("user_id", ids).gte("created_at", since),
    db.from("reminders_sent").select("key").in("key", ids.map(rescueKey)),
    db.from("app_settings").select("value").eq("key", "public.payments").maybeSingle(),
  ]);
  const paidUntil = new Map(((profiles.data as { id: string; paid_until: string | null }[]) ?? []).map((p) => [p.id, p.paid_until]));
  const paymentsSince = new Map<string, string>();
  for (const p of (payments.data as { user_id: string; created_at: string }[]) ?? []) if (!paymentsSince.has(p.user_id) || p.created_at > paymentsSince.get(p.user_id)!) paymentsSince.set(p.user_id, p.created_at);
  const targets = rescueTargets({ visits, paidUntil, paymentsSince, sent: new Set(((sent.data as { key: string }[]) ?? []).map((r) => r.key)), now }).slice(0, Number(process.env.RESCUE_PER_RUN || 20));
  if (!targets.length) return 0;
  const v = (settings.data as { value?: { vodafone_cash?: string; instapay?: string } } | null)?.value ?? {};
  const text = rescueText({ vodafone_cash: (v.vodafone_cash || process.env.VITE_PAY_VODAFONE_CASH || "").trim(), instapay: (v.instapay || process.env.VITE_PAY_INSTAPAY || "").trim() }, appUrl);
  const done: { key: string; user_id: string }[] = [];
  for (const uid of targets) {
    const r = await tellStudentEverywhere(uid, { subject: "🛟 محتاج مساعدة في الاشتراك؟ (خصم 50% لسه شغال)", text, appUrl }).catch(() => ({ tg: false, email: false }));
    done.push({ key: rescueKey(uid), user_id: uid }); // once, even if nothing could be delivered
    void r;
  }
  await cloud.markSent(done);
  return done.length;
}
