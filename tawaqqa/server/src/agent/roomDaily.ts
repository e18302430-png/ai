/**
 * «💬 أوضة الدفعة» keeps itself alive (daily cron, agent/ops switches):
 *  - 🌅 «سؤال اليوم»: one discussion question per active batch room, from the topics most likely to come
 *    up in that batch's own analyses (no AI call — a short, varied template), posted by «🤖 توقّع».
 *  - 📊 «ملخص الأسبوع»: on Fridays the AI sums up what each batch struggled with (stored in room_digests).
 *  - 🔔 one Telegram line a day per linked student: «فيه N سؤال جديد في دفعتك».
 */
import * as cloud from "../cloud.js";
import { roomKey } from "../room.js";
import { supportAnswer } from "../engine.js";
import { automation, tellStudent } from "./automation.js";
import { claim } from "./ops.js";

const TEMPLATES = [
  (t: string, s: string) => `🌅 سؤال اليوم في ${s}:\nإيه أسهل طريقة تفهم/تحفظ بيها «${t}»؟ اكتب طريقتك — يمكن تفرق مع حد من دفعتك 👇`,
  (t: string, s: string) => `🌅 سؤال اليوم في ${s}:\n«${t}» من أكتر المواضيع المتوقعة عندكم. إيه أكتر حتة فيه بتلخبطك؟ 👇`,
  (t: string, s: string) => `🌅 سؤال اليوم في ${s}:\nلو هتشرح «${t}» لزميلك في 3 سطور، هتقول إيه؟ أحسن شرح هيطلع فوق 👍`,
  (t: string, s: string) => `🌅 سؤال اليوم في ${s}:\nإيه شكل السؤال اللي متوقع ييجي على «${t}» في الامتحان؟ وإزاي تجاوبه؟ 👇`,
];
const ALL_ROOM = [
  "🌅 سؤال اليوم:\nإيه أكتر حاجة بتساعدك تركّز وإنت بتذاكر؟ شارك عادتك 👇",
  "🌅 سؤال اليوم:\nبتذاكر الصبح ولا بالليل؟ وليه؟ 👇",
  "🌅 سؤال اليوم:\nإيه أحسن نصيحة سمعتها قبل امتحان؟ 👇",
  "🌅 سؤال اليوم:\nإزاي بتتعامل مع التوتر قبل الامتحان بيوم؟ 👇",
  "🌅 سؤال اليوم:\nمادة كنت فاكرها صعبة وطلعت سهلة لما فهمتها؟ إيه اللي فرق؟ 👇",
];

/** Pure: today's question for a room, never repeating a topic used in the last two weeks. */
export function pickDaily(topics: { name: string; subject: string; probability: number }[], used: Set<string>, dayIndex: number): { body: string; subject: string; topic: string } | null {
  const seen = new Set<string>();
  const ranked = topics
    .filter((t) => t.name.trim() && t.subject.trim() && t.probability >= 0.4)
    .sort((a, b) => b.probability - a.probability)
    .filter((t) => { const k = `${t.subject}|${t.name}`.toLowerCase(); if (seen.has(k) || used.has(t.name.toLowerCase())) return false; seen.add(k); return true; });
  if (!ranked.length) return null;
  const t = ranked[dayIndex % Math.min(ranked.length, 5)];
  return { body: TEMPLATES[dayIndex % TEMPLATES.length](t.name.slice(0, 80), t.subject.slice(0, 40)), subject: t.subject.slice(0, 60), topic: t.name.slice(0, 120) };
}

const dayIdx = (now: Date) => Math.floor(now.getTime() / 86_400_000);
const cairoDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);

/** Rooms with at least `min` students, and who they are. */
async function roomsWithMembers(min: number) {
  const { data } = await cloud.allRows((a, b) => cloud.admin!.from("profiles").select("id,track,role").not("track", "is", null).order("id").range(a, b), 50000);
  const rooms = new Map<string, string[]>();
  for (const p of (data as { id: string; track: string | null; role: string }[]) ?? []) {
    if (p.role === "admin") continue;
    const k = roomKey(p.track, "batch");
    if (!k) continue;
    if (!rooms.has(k)) rooms.set(k, []);
    rooms.get(k)!.push(p.id);
  }
  return [...rooms].filter(([, ids]) => ids.length >= min);
}

async function botAuthor(): Promise<string | null> {
  const { data } = await cloud.admin!.from("profiles").select("id").eq("role", "admin").limit(1).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

export async function postDailyQuestions(now = new Date()): Promise<number> {
  if (!cloud.cloudMode || (await automation()).room_daily === false) return 0;
  const today = cairoDate(now);
  if (!(await claim(`room-daily:${today}`))) return 0; // once a day, whatever the cron frequency
  const author = await botAuthor();
  if (!author) return 0;
  const db = cloud.admin!;
  const since = new Date(now.getTime() - 14 * 86_400_000).toISOString();
  let posted = 0;
  for (const [room, ids] of await roomsWithMembers(3)) {
    const [{ data: an }, { data: past }] = await Promise.all([
      db.from("analyses").select("subject,result").in("user_id", ids.slice(0, 200)).order("created_at", { ascending: false }).limit(60),
      db.from("room_posts").select("topic").eq("room", room).eq("kind", "daily").gte("created_at", since),
    ]);
    const topics = ((an as { subject: string; result: { topics?: { name: string; probability: number }[] } }[]) ?? [])
      .flatMap((a) => (a.result?.topics ?? []).slice(0, 8).map((t) => ({ name: t.name, probability: t.probability, subject: a.subject })));
    const q = pickDaily(topics, new Set(((past as { topic: string }[]) ?? []).map((p) => p.topic.toLowerCase())), dayIdx(now));
    if (!q) continue;
    const { error } = await db.from("room_posts").insert({ room, user_id: author, kind: "daily", subject: q.subject, topic: q.topic, body: q.body });
    if (!error) posted++;
  }
  const { error } = await db.from("room_posts").insert({ room: "all", user_id: author, kind: "daily", subject: "", topic: "", body: ALL_ROOM[dayIdx(now) % ALL_ROOM.length] });
  if (!error) posted++;
  return posted;
}

/** Monday (Cairo) of the week, as the digest key. */
export function weekKey(now: Date) {
  const d = new Date(`${cairoDate(now)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Fridays: «📊 ملخص الأسبوع» for every room with ≥ 5 questions this week. */
export async function weeklyRoomDigests(now = new Date(), force = false): Promise<number> {
  if (!cloud.cloudMode || (await automation()).room_daily === false) return 0;
  const friday = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", weekday: "short" }).format(now) === "Fri";
  if (!friday && !force) return 0;
  const db = cloud.admin!;
  const week = weekKey(now);
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const { data } = await db.from("room_posts").select("room,subject,body,replies,solved").eq("hidden", false).eq("kind", "question").gte("created_at", since).limit(3000);
  const by = new Map<string, { subject: string; body: string; replies: number; solved: string | null }[]>();
  for (const p of (data as { room: string; subject: string; body: string; replies: number; solved: string | null }[]) ?? []) {
    if (!by.has(p.room)) by.set(p.room, []);
    by.get(p.room)!.push(p);
  }
  let made = 0;
  for (const [room, posts] of by) {
    if (posts.length < 5) continue;
    const { data: has } = await db.from("room_digests").select("room").eq("room", room).eq("week", week).maybeSingle();
    if (has) continue;
    const list = posts.slice(0, 60).map((p, i) => `${i + 1}. [${p.subject || "عام"}] ${p.body.slice(0, 200)} (ردود: ${p.replies}${p.solved ? "، اتحلّت" : ""})`).join("\n");
    const text = await supportAnswer(
      "إنت «توقّع». لخّص أسئلة دفعة طلاب الأسبوع ده بالعامية المصرية في 4-6 سطور: أكتر 3 مواضيع اتلخبطوا فيها، وإيه اللي اتحل، ونصيحة مذاكرة واحدة للأسبوع الجاي. من غير أسماء، ومن غير وعود بدرجات. في الآخر سطر يبدأ بـ «TOPICS:» وبعده أهم 3 مواضيع مفصولة بـ |",
      list,
    ).catch(() => null);
    if (!text) continue;
    const [summary, tail] = text.split(/TOPICS:/i);
    const topics = (tail ?? "").split("|").map((t) => t.trim()).filter(Boolean).slice(0, 3);
    const { error } = await db.from("room_digests").insert({ room, week, summary: summary.trim().slice(0, 1500), topics });
    if (!error) made++;
  }
  return made;
}

/** One Telegram line a day per linked student whose batch room has new questions from others. */
export async function telegramRoomDigest(now = new Date(), appUrl = ""): Promise<number> {
  if (!cloud.cloudMode || (await automation()).room_daily === false) return 0;
  const db = cloud.admin!;
  const day = cairoDate(now);
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const [{ data: links }, { data: posts }] = await Promise.all([
    db.from("telegram_links").select("user_id").is("opted_out_at", null).limit(5000),
    db.from("room_posts").select("room,user_id,subject,replies,kind").eq("hidden", false).gte("created_at", since).limit(5000),
  ]);
  const ids = ((links as { user_id: string }[]) ?? []).map((l) => l.user_id);
  if (!ids.length) return 0;
  const { data: profs } = await db.from("profiles").select("id,track").in("id", ids);
  const rows = (posts as { room: string; user_id: string; subject: string; replies: number; kind: string }[]) ?? [];
  let sent = 0;
  for (const p of (profs as { id: string; track: string | null }[]) ?? []) {
    const room = roomKey(p.track, "batch");
    if (!room) continue;
    // Real people only: the bot's own «سؤال اليوم» is not «your batch is active».
    const mine = rows.filter((r) => r.room === room && r.user_id !== p.id && r.kind !== "daily");
    if (!mine.length) continue;
    if (!(await claim(`room-tg:${p.id}:${day}`))) continue;
    const open = mine.filter((r) => r.kind === "question" && r.replies === 0).length;
    const subjects = [...new Set(mine.map((r) => r.subject).filter(Boolean))].slice(0, 2);
    const body = `💬 دفعتك نشيطة النهارده: ${mine.length} ${mine.length === 1 ? "سؤال جديد" : "أسئلة جديدة"}${subjects.length ? ` (${subjects.join("، ")})` : ""}${open ? ` — منهم ${open} لسه محدش رد عليهم، يمكن إنت عارف 😉` : ""}\n\nادخل الأوضة: ${appUrl.replace(/\/$/, "")}/`;
    if (await tellStudent(p.id, { kind: "text", body }).catch(() => false)) sent++;
  }
  return sent;
}
