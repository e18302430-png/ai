/**
 * The admin panel never shows raw English / JSON / Postgres text: every error becomes one short Egyptian-Arabic
 * sentence that says what to do. The raw text stays in the browser console for debugging.
 */
const CODES: Record<string, string> = {
  network: "النت فصل أو السيرفر مش بيرد — جرّب تاني بعد شوية.",
  internal: "السيرفر وقع في مشكلة — جرّب تاني بعد دقيقة.",
  generic: "حصلت مشكلة — جرّب تاني.",
  unauthorized: "الجلسة خلصت — اقفل الصفحة وادخل تاني.",
  forbidden: "الحساب ده مش أدمن.",
  local_mode: "السيرفر شغّال من غير قاعدة بيانات (وضع تجربة).",
  stats_failed: "مقدرناش نحسب الأرقام دلوقتي — جرّب تاني بعد دقيقة.",
  migration_0025: "محتاج ملف قاعدة البيانات 0025 يتشغّل في Supabase ← SQL Editor (مرة واحدة).",
  room_not_ready: "أوضة الدفعة لسه مقفولة — محتاج ملف 0031 يتشغّل في Supabase.",
  bad_meta: "البيانات اللي اتبعتت ناقصة — حدّث الصفحة وجرّب تاني.",
  rate_limited: "طلبات كتير ورا بعض — استنى دقيقة.",
  load_failed: "مقدرناش نحمّل — جرّب تاني.",
  save_failed: "ماتحفظش — جرّب تاني.",
  review_failed: "ماتحفظش — جرّب تاني.",
  failed: "ماتبعتش — جرّب تاني.",
};

const HAS_ARABIC = /[؀-ۿ]/;

/** Pure: any thrown thing → one Arabic sentence for the admin. Reads the code AND the message (Supabase errors have both). */
export function adminErrorText(e: unknown): string {
  const o = (typeof e === "object" && e) ? (e as { code?: unknown; message?: unknown }) : null;
  const code = String(o?.code ?? "").trim();
  const msg = String(typeof e === "string" ? e : o?.message ?? "").trim();
  if (!code && !msg) return CODES.generic;
  if (CODES[code]) return CODES[code];
  if (CODES[msg]) return CODES[msg];
  // Already Arabic (our own server / database messages, e.g. a RAISE in an RPC): keep it as it is.
  if (HAS_ARABIC.test(msg)) return msg;
  const all = `${code} ${msg}`;
  if (/does not exist|relation|schema cache|PGRST20[245]|42P01|42703|42883|column .* not found/i.test(all)) return "فيه ملف قاعدة بيانات لسه ماتشغّلش في Supabase — افتح «🛡️ الإعداد والأمان» تشوف أنهي ملف.";
  if (/permission denied|row-level security|RLS|not allowed|JWT|42501|PGRST301|\b401\b|\b403\b/i.test(all)) return "مش مسموح — اتأكد إنك داخل بحساب الأدمن.";
  if (/failed to fetch|networkerror|load failed|timeout|aborted/i.test(all)) return CODES.network;
  if (/duplicate key|23505/i.test(all)) return "اتعملت قبل كده خلاص.";
  if (typeof console !== "undefined") console.warn("admin error:", all);
  return CODES.generic;
}
