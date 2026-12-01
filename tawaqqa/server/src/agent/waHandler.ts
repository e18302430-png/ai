/**
 * What happens to one inbound WhatsApp message. All side effects go through `Deps` so the flow is
 * unit-tested with fakes; production deps (Postgres + Cloud API) are built in waDeps().
 */
import * as cloud from "../cloud.js";
import { academicTurn, listCourses, type Course, type TurnResult } from "./orchestrator.js";
import { extractCode, hashCode, isOptIn, isOptOut, sendWhatsApp, type Inbound, type OutMsg } from "./whatsapp.js";

export interface Link { user_id: string; phone: string; opted_out_at: string | null; active_analysis: string | null }
export interface Deps {
  claimEvent(id: string, phone: string, kind: string): Promise<boolean>; // false = already processed
  linkByPhone(phone: string): Promise<Link | null>;
  redeemCode(codeHash: string): Promise<string | null>; // → user id, marks used; null if invalid/expired/used
  phoneTakenByOther(phone: string, uid: string): Promise<boolean>;
  saveLink(uid: string, phone: string): Promise<void>;
  patchLink(uid: string, patch: Partial<{ opted_out_at: string | null; last_inbound_at: string; active_analysis: string | null }>): Promise<void>;
  courses(uid: string): Promise<Course[]>;
  turn(uid: string, text: string, analysisId: string | null, providerId: string): Promise<TurnResult>;
  send(to: string, m: OutMsg): Promise<string>;
  logOut(id: string, phone: string, uid: string | null, status: string, error?: string): Promise<void>;
  siteUrl: string;
}

const HELP = (site: string) =>
  `أهلًا بيك في توقّع 👋\nاسألني أي سؤال في مادتك وأنا أرد من ملزمتك أنت.\n\n• «مواد» ← تختار المادة\n• «إيقاف» ← توقف رسايلنا\n\nعشان أعرف موادك لازم تحلّل مادة الأول على ${site}`;

function split(text: string, max = 3800): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const cut = Math.max(rest.lastIndexOf("\n", max), rest.lastIndexOf(" ", max), max * 0.6);
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  return [...out, rest].filter(Boolean);
}

async function reply(d: Deps, to: string, uid: string | null, m: OutMsg) {
  try {
    const id = await d.send(to, m);
    await d.logOut(`out:${id}`, to, uid, "sent");
  } catch (e) {
    await d.logOut(`out:err:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, to, uid, "failed", String((e as Error).message).slice(0, 300));
  }
}

const courseList = (courses: Course[]): OutMsg =>
  courses.length <= 3
    ? { kind: "buttons", body: "عايز تذاكر أنهي مادة؟", buttons: courses.map((c) => ({ id: `course:${c.id}`, title: c.subject })) }
    : { kind: "list", body: "عايز تذاكر أنهي مادة؟", button: "اختار المادة", rows: courses.slice(0, 10).map((c) => ({ id: `course:${c.id}`, title: c.subject })) };

export async function handleInbound(d: Deps, m: Inbound): Promise<string> {
  if (!(await d.claimEvent(m.id, m.from, m.type))) return "duplicate";

  // 1) Linking: the student sends the one-time code shown on the website.
  const code = extractCode(m.text);
  if (code) {
    const uid = await d.redeemCode(hashCode(code));
    if (!uid) {
      await reply(d, m.from, null, { kind: "text", body: "الكود ده غلط أو انتهى ⏳ اعمل كود جديد من «الإعدادات ← اربط توقّع بواتساب» في الموقع." });
      return "bad_code";
    }
    if (await d.phoneTakenByOther(m.from, uid)) {
      await reply(d, m.from, null, { kind: "text", body: "الرقم ده مربوط بحساب تاني في توقّع. لو ده رقمك، كلّم الدعم." });
      return "phone_taken";
    }
    await d.saveLink(uid, m.from);
    await reply(d, m.from, uid, { kind: "text", body: "✅ اتربط واتساب بحسابك في توقّع!\nدلوقتي تقدر تسألني في أي مادة حللتها، والمحادثة هتلاقيها كمان في الموقع.\nابعت «مواد» عشان تختار المادة." });
    return "linked";
  }

  // 2) Only verified, linked numbers can reach academic data.
  const link = await d.linkByPhone(m.from);
  if (!link) {
    await reply(d, m.from, null, { kind: "text", body: `أهلًا 👋 عشان أرد عليك من موادك، اربط رقمك الأول:\nادخل ${d.siteUrl} ← الإعدادات ← «اربط توقّع بواتساب» وابعتلي الكود اللي هيظهرلك.` });
    return "unlinked";
  }
  await d.patchLink(link.user_id, { last_inbound_at: new Date().toISOString() });

  if (isOptOut(m.text)) {
    await d.patchLink(link.user_id, { opted_out_at: new Date().toISOString() });
    await reply(d, m.from, link.user_id, { kind: "text", body: "تمام، وقفنا أي رسايل من توقّع على واتساب. لو حبيت ترجع ابعت «ابدأ»." });
    return "opted_out";
  }
  if (isOptIn(m.text) || link.opted_out_at) {
    if (isOptIn(m.text)) {
      await d.patchLink(link.user_id, { opted_out_at: null });
      await reply(d, m.from, link.user_id, { kind: "text", body: "أهلًا بيك تاني 💙 اسألني في أي مادة." });
      return "opted_in";
    }
    return "ignored_opted_out";
  }

  // 3) Course selection.
  if (m.replyId?.startsWith("course:")) {
    const id = m.replyId.slice(7);
    await d.patchLink(link.user_id, { active_analysis: id });
    await reply(d, m.from, link.user_id, { kind: "text", body: `تمام ✅ بقينا في «${m.text}». اسأل أي سؤال.` });
    return "course_set";
  }
  // WAHA uses numbered text choices so course selection works on every WAHA engine.
  if (/^\\s*\\d{1,2}\\s*$/.test(m.text)) {
    const courses = await d.courses(link.user_id);
    const selected = courses[Number(m.text.trim()) - 1];
    if (selected) {
      await d.patchLink(link.user_id, { active_analysis: selected.id });
      await reply(d, m.from, link.user_id, { kind: "text", body: `تمام ✅ بقينا في «${selected.subject}». اسأل أي سؤال.` });
      return "course_set";
    }
  }
  if (/^\s*(مواد|المواد|مادة|courses?)\s*$/i.test(m.text)) {
    const cs = await d.courses(link.user_id);
    await reply(d, m.from, link.user_id, cs.length ? courseList(cs) : { kind: "text", body: HELP(d.siteUrl) });
    return "courses";
  }
  if (/^\s*(مساعدة|help|\?)\s*$/i.test(m.text)) {
    await reply(d, m.from, link.user_id, { kind: "text", body: HELP(d.siteUrl) });
    return "help";
  }
  if (m.type !== "text" && m.type !== "interactive" && m.type !== "button") {
    await reply(d, m.from, link.user_id, { kind: "text", body: "استلمت 👍 تحليل الصور والملفات والفويس من واتساب جاي قريب. دلوقتي ارفعها من الموقع، واسألني هنا كتابة." });
    return "media_not_yet";
  }
  if (!m.text.trim()) return "empty";

  // 4) The one academic brain.
  const r = await d.turn(link.user_id, m.text, link.active_analysis, m.id);
  if (r.ok) {
    if (r.analysisId && r.analysisId !== link.active_analysis) await d.patchLink(link.user_id, { active_analysis: r.analysisId });
    for (const part of split(r.reply)) await reply(d, m.from, link.user_id, { kind: "text", body: part });
    return "answered";
  }
  const msg: Record<string, string> = {
    exam_blackout: "المدرّس واقف مؤقتًا وقت الامتحانات الرسمية. بالتوفيق يا بطل 💙",
    rate_limited: "استنى شوية وابعت تاني 🙏",
    quota_exceeded: `خلص رصيد الأسئلة النهارده. المشتركين بياخدوا 15 سؤال في اليوم — اشترك من ${d.siteUrl}`,
    no_material: `لسه مفيش مواد محللة في حسابك. حلّل أول مادة على ${d.siteUrl} وبعدها اسألني هنا.`,
    not_found: "المادة دي مش موجودة تاني. ابعت «مواد» واختار من جديد.",
    ai_error: "حصلت مشكلة عندنا، جرّب تاني كمان دقيقة.",
  };
  if (r.error === "choose_course" && r.courses?.length) await reply(d, m.from, link.user_id, courseList(r.courses));
  else await reply(d, m.from, link.user_id, { kind: "text", body: msg[r.error] ?? msg.ai_error });
  return r.error;
}

/* ───────── production deps (Postgres + Cloud API) ───────── */
export function waDeps(siteUrl: string, sender: (to: string, message: OutMsg) => Promise<string> = sendWhatsApp): Deps {
  const db = cloud.admin!;
  return {
    siteUrl,
    async claimEvent(id, phone, kind) {
      const { error } = await db.from("whatsapp_events").insert({ id, direction: "in", phone, kind });
      if (!error) return true;
      if (/duplicate key/i.test(error.message)) return false;
      throw new Error(error.message);
    },
    async linkByPhone(phone) {
      const { data } = await db.from("whatsapp_links").select("user_id,phone,opted_out_at,active_analysis").eq("phone", phone).maybeSingle();
      return (data as Link) ?? null;
    },
    async redeemCode(h) {
      const { data } = await db.from("whatsapp_link_codes").update({ used_at: new Date().toISOString() }).eq("code_hash", h).is("used_at", null).gt("expires_at", new Date().toISOString()).select("user_id").maybeSingle();
      return (data as { user_id: string } | null)?.user_id ?? null;
    },
    async phoneTakenByOther(phone, uid) {
      const { data } = await db.from("whatsapp_links").select("user_id").eq("phone", phone).neq("user_id", uid).maybeSingle();
      return !!data;
    },
    async saveLink(uid, phone) {
      const { error } = await db.from("whatsapp_links").upsert({ user_id: uid, phone, verified_at: new Date().toISOString(), opted_out_at: null }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
      cloud.logActivity(uid, "whatsapp_linked", { phone: `…${phone.slice(-4)}` });
    },
    async patchLink(uid, patch) {
      await db.from("whatsapp_links").update(patch).eq("user_id", uid);
    },
    courses: (uid) => listCourses(uid),
    turn: (uid, text, analysisId, providerId) => academicTurn({ uid, channel: "whatsapp", text, analysisId, providerId }),
    send: (to, m) => sender(to, m),
    async logOut(id, phone, uid, status, error) {
      await db.from("whatsapp_events").insert({ id, direction: "out", phone, user_id: uid, kind: "text", status, error: error ?? null });
    },
  };
}
