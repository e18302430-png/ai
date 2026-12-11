/** «🩺 صحة المنصة» — the server's health turned into plain words the owner understands at a glance. */

export interface ChainRow { name: string; model?: string; paid?: boolean; resting: boolean; restSeconds: number; lastError: string | null }
export interface HealthInput {
  last_ai?: { at?: string; ok?: boolean; status?: number; model?: string } | null;
  services?: { ai?: string | null; ai_chain?: ChainRow[] } | null;
}
export type Level = "green" | "yellow" | "red";
export interface Verdict {
  level: Level;
  title: string;
  servingNow: string;
  gemini: { state: "ok" | "spent" | "busy" | "off"; text: string };
  paid: { name: string; ok: boolean; text: string }[];
  backups: { up: number; total: number };
  fallsBack: string;
}

/** Google's free daily quota comes back at 08:00 UTC. */
export function geminiReset(now: Date): Date {
  const r = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8, 0, 0));
  return r.getTime() > now.getTime() ? r : new Date(r.getTime() + 86_400_000);
}
const riyadh = (d: Date) => d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" });

/** What a stopped provider's error means, and what the owner should do. */
export function whyDown(err: string | null, restSeconds: number): string {
  const e = err ?? "";
  if (/401|bad key|invalid/i.test(e)) return "المفتاح غلط أو اتمسح — اعمل مفتاح جديد وحطه في Vercel.";
  if (/402|403|credit|billing|payment/i.test(e)) return "مشكلة دفع أو رصيد — افتح صفحة Billing عندهم واتأكد من الكارت والحد الشهري.";
  if (/429|busy|quota/i.test(e)) return `زحمة عندهم — بيرجع لوحده${restSeconds > 0 ? ` بعد ${Math.ceil(restSeconds / 60)} دقيقة` : ""}، ومش محتاج تعمل حاجة.`;
  return restSeconds > 0 ? `واقف مؤقتًا — بيرجع لوحده بعد ${Math.ceil(restSeconds / 60)} دقيقة.` : "واقف — دوس «اختبار حقيقي» تشوف السبب.";
}

export function platformVerdict(h: HealthInput, now = new Date()): Verdict {
  const chain = h.services?.ai_chain ?? [];
  const paidRows = chain.filter((p) => p.paid);
  const freeRows = chain.filter((p) => !p.paid);
  const paidUp = paidRows.filter((p) => !p.resting);
  const freeUp = freeRows.filter((p) => !p.resting);

  // Gemini: spent if its last call today (after the 08:00 UTC reset) was a 429.
  const hasGemini = h.services?.ai === "gemini";
  const last = h.last_ai;
  const lastAt = last?.at ? new Date(last.at) : null;
  const sinceReset = geminiReset(now).getTime() - 86_400_000;
  const spent = !!(hasGemini && last && !last.ok && last.status === 429 && lastAt && lastAt.getTime() >= sinceReset);
  // Any other failure in the last 30 minutes: Google is overloaded right now (503 / 500).
  const busy = !spent && !!(hasGemini && last && !last.ok && lastAt && now.getTime() - lastAt.getTime() < 30 * 60_000);
  const gemini: Verdict["gemini"] = !hasGemini
    ? { state: "off", text: "مش متوصّل." }
    : spent
      ? { state: "spent", text: `خلص رصيده المجاني النهارده — بيرجع لوحده الساعة ${riyadh(geminiReset(now))} بتوقيت السعودية.` }
      : busy
        ? { state: "busy", text: "زحمة عند جوجل دلوقتي — الطلاب بيتحوّلوا لوحدهم على اللي بعده." }
        : { state: "ok", text: "شغّال (ببلاش)." };

  const paid = paidRows.map((p) => ({ name: p.name, ok: !p.resting, text: p.resting ? whyDown(p.lastError, p.restSeconds) : "جاهز ✅ — بيتحاسب آخر الشهر في حدود الحد اللي حطيته." }));

  const servingNow = gemini.state === "ok" ? "Gemini (المجاني)" : paidUp[0] ? `${paidUp[0].name} (المدفوع)` : freeUp[0] ? `${freeUp[0].name} (احتياطي مجاني)` : "ولا واحد";
  const level: Level = gemini.state === "ok" || paidUp.length ? "green" : freeUp.length ? "yellow" : "red";
  const title = level === "green" ? "المنصة شغّالة والطلاب بيتخدموا كويس" : level === "yellow" ? "المنصة شغّالة بس على الاحتياطي المجاني (أضعف وأبطأ)" : "الذكاء الاصطناعي واقف دلوقتي — الطلاب مش هيتخدموا";
  const order = [hasGemini ? "Gemini المجاني" : "", ...paidRows.map((p) => p.name), freeRows.length ? `${freeRows.length} احتياطي مجاني` : ""].filter(Boolean);
  return { level, title, servingNow, gemini, paid, backups: { up: freeUp.length, total: freeRows.length }, fallsBack: order.join(" ← ") };
}
