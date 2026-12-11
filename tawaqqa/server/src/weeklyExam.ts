/**
 * «🏆 امتحان مصر الأسبوعي» — every Thursday, one free 10-question exam per popular subject, built from the mock
 * exams Tawaqqa generated for real students. Anyone can take it without an account (the challenge page), with a
 * real leaderboard. It gives a visitor value in 30 seconds and gives students a weekly reason to come back.
 */
import * as cloud from "./cloud.js";
import { createChallenge, pickQuestions, type ChallengeQuestion } from "./challenges.js";

export interface WeeklyItem { subject: string; level: string; id: string; questions: number }
export interface Weekly { week: string; items: WeeklyItem[] }
type MockQ = Parameters<typeof pickQuestions>[0][number];
type Row = { user_id: string; subject: string; level: string | null; questions: MockQ[] | null };

const norm = (s: string) => s.trim().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^ال/, "").replace(/\s+/g, " ").toLowerCase();

/** The Thursday (Cairo) that starts the current weekly cycle, as YYYY-MM-DD. */
export function weekOf(now: Date): string {
  const cairo = new Date(now.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const back = (cairo.getDay() - 4 + 7) % 7; // 4 = Thursday
  cairo.setDate(cairo.getDate() - back);
  return `${cairo.getFullYear()}-${String(cairo.getMonth() + 1).padStart(2, "0")}-${String(cairo.getDate()).padStart(2, "0")}`;
}

/** Small deterministic PRNG so a week's pick is stable and different from last week. */
const rng = (seed: string) => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; };

/** Pure: the most-studied subjects (≥ 2 students), each with 10 questions mixed from different students' mock exams. */
export function pickWeekly(rows: Row[], week: string, maxSubjects = 4): { subject: string; level: string; questions: ChallengeQuestion[] }[] {
  const groups = new Map<string, { subject: string; level: string; users: Map<string, ChallengeQuestion[]> }>();
  for (const r of rows) {
    const qs = pickQuestions(r.questions ?? []);
    if (!qs.length) continue;
    const key = `${r.level ?? ""}|${norm(r.subject)}`;
    const g = groups.get(key) ?? { subject: r.subject.trim(), level: r.level ?? "", users: new Map() };
    if (!g.users.has(r.user_id)) g.users.set(r.user_id, qs);
    groups.set(key, g);
  }
  const rand = rng(week);
  return [...groups.values()]
    .filter((g) => g.users.size >= 2)
    .sort((a, b) => b.users.size - a.users.size)
    .slice(0, maxSubjects)
    .map((g) => {
      const pools = [...g.users.values()].map((qs) => [...qs].sort(() => rand() - 0.5)).sort(() => rand() - 0.5);
      const out: ChallengeQuestion[] = [];
      const seen = new Set<string>();
      for (let round = 0; out.length < 10 && round < 10; round++) {
        for (const p of pools) {
          const q = p[round];
          if (!q || out.length >= 10) continue;
          const k = norm(q.prompt).slice(0, 80);
          if (seen.has(k)) continue;
          seen.add(k);
          out.push(q);
        }
      }
      return { subject: g.subject, level: g.level, questions: out };
    })
    .filter((x) => x.questions.length >= 6);
}

const KEY = "weekly.exam";
let memo: { at: number; value: Weekly } | null = null;

/** This week's exams; built on first request of the week (claimed so only one server builds them). */
export async function weeklyExams(now = new Date()): Promise<Weekly> {
  const week = weekOf(now);
  if (memo && memo.value.week === week && Date.now() - memo.at < 5 * 60_000) return memo.value;
  const db = cloud.admin!;
  const { data } = await db.from("app_settings").select("value").eq("key", KEY).maybeSingle();
  const cur = (data as { value?: Weekly } | null)?.value;
  if (cur?.week === week) { memo = { at: Date.now(), value: cur }; return cur; }
  // Claim this week's build: the primary key makes the insert fail for every server but one.
  const claim = await db.from("app_settings").insert({ key: `${KEY}.lock.${week}`, value: { at: now.toISOString() } });
  if (claim.error) return cur ?? { week, items: [] };
  const since = new Date(now.getTime() - 45 * 86_400_000).toISOString();
  const [{ data: rows }, { data: admins }] = await Promise.all([
    db.from("analyses").select("user_id,subject,level:result->meta->>level,questions:result->mock_exam->questions").gte("created_at", since).order("created_at", { ascending: false }).limit(800),
    db.from("profiles").select("id").eq("role", "admin").limit(1),
  ]);
  const owner = ((admins ?? []) as { id: string }[])[0]?.id;
  const items: WeeklyItem[] = [];
  if (owner) {
    for (const p of pickWeekly((rows ?? []) as Row[], week)) {
      const id = await createChallenge(owner, p.subject, `🏆 امتحان الأسبوع · ${p.subject}`, p.questions).catch(() => null);
      if (id) items.push({ subject: p.subject, level: p.level, id, questions: p.questions.length });
    }
  }
  const value: Weekly = { week, items };
  await db.from("app_settings").upsert({ key: KEY, value, updated_at: now.toISOString() });
  memo = { at: Date.now(), value };
  return value;
}

/** Thursday: tell Telegram-linked students the week's exams are out (once per student per week). */
export async function announceWeekly(send: (chat: string, text: string) => Promise<unknown>, appUrl: string, now = new Date(), limit = 500): Promise<number> {
  const w = await weeklyExams(now);
  if (!w.items.length) return 0;
  const db = cloud.admin!;
  const { data: links } = await db.from("telegram_links").select("user_id,chat_id").is("opted_out_at", null).limit(limit);
  const text = [`🏆 امتحان مصر الأسبوعي نزل!`, ``, `١٠ أسئلة في كل مادة، وترتيبك وسط كل اللي حلّوا:`, ...w.items.map((i) => `• ${i.subject}: ${appUrl}/c/${i.id}`), ``, `ابعته لدفعتك وشوف مين الأول 🔥`].join("\n");
  let sent = 0;
  for (const l of (links ?? []) as { user_id: string; chat_id: string }[]) {
    const { error: dup } = await db.from("telegram_events").insert({ id: `wexam:${w.week}:${l.chat_id}`, direction: "out", chat_id: l.chat_id, user_id: l.user_id, kind: "weekly_exam", status: "queued" });
    if (dup) continue;
    await send(l.chat_id, text).then(() => sent++, (e: Error) => console.error("weekly exam", e.message));
  }
  return sent;
}
