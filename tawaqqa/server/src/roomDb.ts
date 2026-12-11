/** Supabase side of «💬 أوضة الدفعة» (service role). Every row going out is stripped of user ids. */
import { admin, allRows } from "./cloud.js";
import { alias, heroPoints, HIDE_AT, hotSubjects } from "./room.js";

type PostRow = { id: string; room: string; user_id: string; subject: string; body: string; replies: number; votes: number; solved: string | null; created_at: string; last_at: string; kind?: string; topic?: string | null };
type ReplyRow = { id: string; post_id: string; user_id: string | null; body: string; votes: number; created_at: string };

export interface PostOut { id: string; emoji: string; name: string; mine: boolean; subject: string; body: string; replies: number; votes: number; voted: boolean; solved: boolean; ai: boolean; created_at: string; last_at: string; daily: boolean; topic: string; hero: boolean }
export interface ReplyOut { id: string; emoji: string; name: string; mine: boolean; op: boolean; ai: boolean; body: string; votes: number; voted: boolean; best: boolean; hero: boolean; created_at: string }

const db = () => admin!;

async function votedSet(uid: string, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const { data } = await db().from("room_marks").select("target").eq("user_id", uid).eq("kind", "vote").in("target", ids);
  return new Set(((data as { target: string }[]) ?? []).map((r) => r.target));
}

function postOut(p: PostRow, uid: string, voted: Set<string>, ai: Set<string>, heroes: Set<string> = new Set()): PostOut {
  const daily = p.kind === "daily";
  const a = daily ? alias(p.room, null) : alias(p.room, p.user_id);
  return {
    id: p.id, emoji: a.emoji, name: daily ? "توقّع" : a.name, mine: !daily && p.user_id === uid, subject: p.subject, body: p.body,
    replies: p.replies, votes: p.votes, voted: voted.has(p.id), solved: !!p.solved, ai: ai.has(p.id), created_at: p.created_at, last_at: p.last_at,
    daily, topic: p.topic ?? "", hero: !daily && heroes.has(p.user_id),
  };
}

const BASE = "id,room,user_id,subject,body,replies,votes,solved,created_at,last_at";
let v2 = true; // flips off (until restart) while 0032 hasn't been run, so the room keeps working on 0031
const cols = () => (v2 ? `${BASE},kind,topic` : BASE);
/** Runs a room_posts read with the v2 columns, falling back to the 0031 shape when they don't exist yet. */
async function withCols<T>(run: (c: string) => PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  const r = await run(cols());
  if (r.error && v2 && /kind|topic|column/i.test(r.error.message)) { v2 = false; return run(cols()); }
  return r;
}

/** 🏅 أبطال الدفعة: helper points over the last 7 days, cached per room for 5 minutes. */
const heroCache = new Map<string, { at: number; list: { uid: string; points: number }[] }>();
async function heroesOf(room: string): Promise<{ uid: string; points: number }[]> {
  const hit = heroCache.get(room);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.list;
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data: posts } = await db().from("room_posts").select("id,user_id,solved").eq("room", room).eq("hidden", false).gte("last_at", since).limit(800);
  const pr = (posts as { id: string; user_id: string; solved: string | null }[]) ?? [];
  let replies: { id: string; post_id: string; user_id: string | null; votes: number }[] = [];
  if (pr.length) {
    const { data } = await db().from("room_replies").select("id,post_id,user_id,votes").in("post_id", pr.map((p) => p.id)).eq("hidden", false).gte("created_at", since).limit(3000);
    replies = (data as typeof replies) ?? [];
  }
  const list = heroPoints(pr, replies);
  heroCache.set(room, { at: Date.now(), list });
  return list;
}

/** A room's feed: «new» (latest activity), «open» (no answer yet), or one subject. */
export async function feed(room: string, uid: string, opts: { sort: "new" | "open"; subject?: string; before?: string }) {
  const list = (c: string) => {
    let q = db().from("room_posts").select(c).eq("room", room).eq("hidden", false);
    if (opts.sort === "open") q = q.eq("replies", 0);
    if (opts.subject) q = q.ilike("subject", opts.subject.replace(/[%_\\]/g, ""));
    if (opts.before) q = q.lt("last_at", opts.before);
    return q.order("last_at", { ascending: false }).limit(30);
  };
  const [{ data, error }, week, people, heroes, digest] = await Promise.all([
    withCols<PostRow[]>(list as never),
    db().from("room_posts").select("subject,created_at").eq("room", room).eq("hidden", false).gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString()).limit(1000),
    db().from("room_posts").select("user_id").eq("room", room).gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString()).limit(1000),
    heroesOf(room).catch(() => []),
    db().from("room_digests").select("week,summary,topics").eq("room", room).order("week", { ascending: false }).limit(1).maybeSingle().then((r) => r.data as { week: string; summary: string; topics: string[] } | null, () => null),
  ]);
  if (error) throw new Error(error.message);
  const rows = (data as PostRow[]) ?? [];
  const ids = rows.map((r) => r.id);
  const [voted, aiRows] = await Promise.all([
    votedSet(uid, ids),
    ids.length ? db().from("room_replies").select("post_id").is("user_id", null).in("post_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const ai = new Set(((aiRows.data as { post_id: string }[]) ?? []).map((r) => r.post_id));
  const weekRows = (week.data as { subject: string; created_at: string }[]) ?? [];
  const heroSet = new Set(heroes.slice(0, 3).map((h) => h.uid));
  const fresh = digest && Date.now() - new Date(`${digest.week}T00:00:00Z`).getTime() < 14 * 86_400_000 ? digest : null;
  return {
    posts: rows.map((p) => postOut(p, uid, voted, ai, heroSet)),
    heroes: heroes.slice(0, 3).map((h, i) => ({ ...alias(room, h.uid), points: h.points, rank: i + 1, me: h.uid === uid })),
    myPoints: heroes.find((h) => h.uid === uid)?.points ?? 0,
    digest: fresh ? { summary: fresh.summary, topics: Array.isArray(fresh.topics) ? fresh.topics : [] } : null,
    hot: hotSubjects(weekRows, new Date()),
    week: { questions: weekRows.length, people: new Set(((people.data as { user_id: string }[]) ?? []).map((r) => r.user_id)).size },
  };
}

export async function thread(room: string, id: string, uid: string) {
  const { data: p } = await withCols<PostRow>((c) => db().from("room_posts").select(c).eq("id", id).eq("room", room).eq("hidden", false).maybeSingle() as never);
  if (!p) return null;
  const post = p as PostRow;
  const { data } = await db().from("room_replies").select("id,post_id,user_id,body,votes,created_at").eq("post_id", id).eq("hidden", false).order("created_at").limit(200);
  const replies = (data as ReplyRow[]) ?? [];
  const [voted, heroes] = await Promise.all([votedSet(uid, [id, ...replies.map((r) => r.id)]), heroesOf(room).catch(() => [])]);
  const heroSet = new Set(heroes.slice(0, 3).map((h) => h.uid));
  const ai = new Set(replies.some((r) => !r.user_id) ? [id] : []);
  return {
    post: postOut(post, uid, voted, ai, heroSet),
    replies: replies.map((r): ReplyOut => {
      const a = alias(room, r.user_id);
      return { id: r.id, emoji: a.emoji, name: a.name, mine: r.user_id === uid, op: !!r.user_id && r.user_id === post.user_id, ai: !r.user_id, body: r.body, votes: r.votes, voted: voted.has(r.id), best: post.solved === r.id, hero: !!r.user_id && heroSet.has(r.user_id), created_at: r.created_at };
    }),
    owner: post.user_id === uid && post.kind !== "daily",
  };
}

export async function postsToday(uid: string) {
  const { count } = await db().from("room_posts").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  return count ?? 0;
}

export async function createPost(room: string, uid: string, subject: string, body: string, topic = "") {
  const row: Record<string, unknown> = { room, user_id: uid, subject: subject.trim().slice(0, 60), body };
  if (topic.trim() && v2) row.topic = topic.trim().slice(0, 120);
  let { data, error } = await db().from("room_posts").insert(row).select("id").single();
  if (error && row.topic && /topic|column/i.test(error.message)) {
    delete row.topic;
    ({ data, error } = await db().from("room_posts").insert(row).select("id").single());
  }
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

/** The post (in this room) a reply goes under, with its author — null when it doesn't exist or is hidden. */
export async function postIn(room: string, id: string) {
  const { data } = await db().from("room_posts").select("id,user_id,subject,body,room").eq("id", id).eq("room", room).eq("hidden", false).maybeSingle();
  return (data as { id: string; user_id: string; subject: string; body: string; room: string }) ?? null;
}

export async function addReply(postId: string, uid: string | null, body: string) {
  const { data, error } = await db().from("room_replies").insert({ post_id: postId, user_id: uid, body }).select("id").single();
  if (error) throw new Error(error.message);
  await db().rpc("room_bump", { p_table: "post", p_id: postId, p_col: "replies", p_by: 1 });
  return (data as { id: string }).id;
}

/** Which table a target id lives in, and its room (votes/reports are room-checked). */
async function locate(id: string): Promise<{ table: "post" | "reply"; room: string; user_id: string | null; post_id: string } | null> {
  const { data: p } = await db().from("room_posts").select("id,room,user_id").eq("id", id).maybeSingle();
  if (p) return { table: "post", room: (p as PostRow).room, user_id: (p as PostRow).user_id, post_id: id };
  const { data: r } = await db().from("room_replies").select("id,post_id,user_id").eq("id", id).maybeSingle();
  if (!r) return null;
  const { data: pp } = await db().from("room_posts").select("room").eq("id", (r as ReplyRow).post_id).maybeSingle();
  return pp ? { table: "reply", room: (pp as PostRow).room, user_id: (r as ReplyRow).user_id, post_id: (r as ReplyRow).post_id } : null;
}

/** «👍 مفيد» toggles. Returns the new count, or null when the target is elsewhere/own. */
export async function toggleVote(rooms: string[], uid: string, id: string): Promise<{ votes: number; voted: boolean } | null> {
  const t = await locate(id);
  if (!t || !rooms.includes(t.room) || t.user_id === uid) return null;
  const { error } = await db().from("room_marks").insert({ user_id: uid, target: id, kind: "vote" });
  if (error) {
    await db().from("room_marks").delete().eq("user_id", uid).eq("target", id).eq("kind", "vote");
    const votes = await db().rpc("room_bump", { p_table: t.table, p_id: id, p_col: "votes", p_by: -1 });
    return { votes: Number(votes.data) || 0, voted: false };
  }
  const votes = await db().rpc("room_bump", { p_table: t.table, p_id: id, p_col: "votes", p_by: 1 });
  return { votes: Number(votes.data) || 0, voted: true };
}

/** «🚩 بلّغ»: once per student; at HIDE_AT the item disappears until an admin looks. */
export async function report(rooms: string[], uid: string, id: string, reason: string): Promise<boolean> {
  const t = await locate(id);
  if (!t || !rooms.includes(t.room) || t.user_id === uid) return false;
  const { error } = await db().from("room_marks").insert({ user_id: uid, target: id, kind: "report", reason: reason.slice(0, 200) });
  if (error) return true; // already reported
  const n = await db().rpc("room_bump", { p_table: t.table, p_id: id, p_col: "reports", p_by: 1 });
  if ((Number(n.data) || 0) >= HIDE_AT) await db().from(t.table === "post" ? "room_posts" : "room_replies").update({ hidden: true }).eq("id", id);
  return true;
}

/** The asker marks the reply that solved it (again on the same reply = unmark). */
export async function markSolved(room: string, uid: string, postId: string, replyId: string) {
  const { data } = await db().from("room_posts").select("user_id,solved").eq("id", postId).eq("room", room).maybeSingle();
  if (!data || (data as PostRow).user_id !== uid) return false;
  const { data: r } = await db().from("room_replies").select("id").eq("id", replyId).eq("post_id", postId).maybeSingle();
  if (!r) return false;
  await db().from("room_posts").update({ solved: (data as PostRow).solved === replyId ? null : replyId }).eq("id", postId);
  return true;
}

/** Students delete their own posts/replies (soft: hidden). */
export async function removeOwn(rooms: string[], uid: string, id: string) {
  const t = await locate(id);
  if (!t || !rooms.includes(t.room) || t.user_id !== uid) return false;
  await db().from(t.table === "post" ? "room_posts" : "room_replies").update({ hidden: true }).eq("id", id);
  if (t.table === "reply") await db().rpc("room_bump", { p_table: "post", p_id: t.post_id, p_col: "replies", p_by: -1 });
  return true;
}

export async function hasAiReply(postId: string) {
  const { count } = await db().from("room_replies").select("id", { count: "exact", head: true }).eq("post_id", postId).is("user_id", null);
  return (count ?? 0) > 0;
}

/** Admin: what was hidden by reports, with the real author (for abuse only). */
export async function flagged() {
  const [p, r] = await Promise.all([
    db().from("room_posts").select("id,room,user_id,body,reports,created_at").eq("hidden", true).gt("reports", 0).order("created_at", { ascending: false }).limit(50),
    db().from("room_replies").select("id,post_id,user_id,body,reports,created_at").eq("hidden", true).gt("reports", 0).order("created_at", { ascending: false }).limit(50),
  ]);
  return { posts: p.data ?? [], replies: r.data ?? [] };
}
export async function restore(id: string) {
  await Promise.all([db().from("room_posts").update({ hidden: false, reports: 0 }).eq("id", id), db().from("room_replies").update({ hidden: false, reports: 0 }).eq("id", id)]);
}

/* ───────────── Admin: the whole picture («💬 أوضة الدفعة» in the admin panel) ───────────── */

/** Every room: members, questions (all / this week / unanswered), replies, hidden, last activity. */
export async function adminOverview(roomOf: (track: string | null) => string | null) {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [{ data: posts }, { data: profs }, { data: reps }] = await Promise.all([
    db().from("room_posts").select("id,room,user_id,replies,solved,hidden,created_at,last_at").order("created_at", { ascending: false }).limit(5000),
    allRows((a, b) => db().from("profiles").select("id,track,role").order("id").range(a, b), 50000),
    db().from("room_replies").select("post_id,user_id,created_at").gte("created_at", since).limit(10000),
  ]);
  const members = new Map<string, number>();
  for (const p of (profs as { id: string; track: string | null; role: string }[]) ?? []) {
    if (p.role === "admin") continue;
    const k = roomOf(p.track);
    if (k) members.set(k, (members.get(k) ?? 0) + 1);
  }
  const rows = (posts as { id: string; room: string; user_id: string; replies: number; solved: string | null; hidden: boolean; created_at: string; last_at: string }[]) ?? [];
  const postRoom = new Map(rows.map((p) => [p.id, p.room]));
  const rooms = new Map<string, { room: string; members: number; posts: number; week: number; open: number; solved: number; hidden: number; replies: number; replies_week: number; people_week: Set<string>; last_at: string | null }>();
  const get = (room: string) => {
    if (!rooms.has(room)) rooms.set(room, { room, members: members.get(room) ?? 0, posts: 0, week: 0, open: 0, solved: 0, hidden: 0, replies: 0, replies_week: 0, people_week: new Set(), last_at: null });
    return rooms.get(room)!;
  };
  for (const [k] of members) get(k);
  get("all").members = [...members.values()].reduce((a, b) => a + b, 0);
  for (const p of rows) {
    const r = get(p.room);
    r.posts++;
    r.replies += p.replies;
    if (p.hidden) r.hidden++;
    else if (!p.replies) r.open++;
    if (p.solved) r.solved++;
    if (p.created_at >= since) { r.week++; r.people_week.add(p.user_id); }
    if (!r.last_at || p.last_at > r.last_at) r.last_at = p.last_at;
  }
  for (const x of (reps as { post_id: string; user_id: string | null }[]) ?? []) {
    const room = postRoom.get(x.post_id);
    if (!room) continue;
    const r = get(room);
    r.replies_week++;
    if (x.user_id) r.people_week.add(x.user_id);
  }
  const list = [...rooms.values()].map(({ people_week, ...r }) => ({ ...r, people_week: people_week.size })).sort((a, b) => (b.last_at ?? "").localeCompare(a.last_at ?? "") || b.members - a.members);
  const sum = (k: "posts" | "week" | "open" | "hidden" | "replies" | "replies_week") => list.reduce((a, r) => a + r[k], 0);
  return {
    rooms: list,
    totals: { rooms: list.filter((r) => r.posts > 0).length, posts: sum("posts"), week: sum("week"), open: sum("open"), hidden: sum("hidden"), replies: sum("replies"), replies_week: sum("replies_week"), people_week: new Set(rows.filter((p) => p.created_at >= since).map((p) => p.user_id)).size },
  };
}

async function namesOf(ids: (string | null)[]) {
  const u = [...new Set(ids.filter(Boolean) as string[])];
  if (!u.length) return new Map<string, { name: string | null; email: string | null; role: string }>();
  const { data } = await db().from("profiles").select("id,full_name,email,role").in("id", u);
  return new Map(((data as { id: string; full_name: string | null; email: string | null; role: string }[]) ?? []).map((p) => [p.id, { name: p.full_name, email: p.email, role: p.role }]));
}

/** A room's posts for the admin — hidden ones included, with the nickname AND the real author. */
export async function adminPosts(room: string, filter: "all" | "open" | "hidden" | "solved", before?: string) {
  let q = db().from("room_posts").select("*").eq("room", room);
  if (filter === "open") q = q.eq("replies", 0).eq("hidden", false);
  if (filter === "hidden") q = q.eq("hidden", true);
  if (filter === "solved") q = q.not("solved", "is", null);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  const rows = (data as (PostRow & { hidden: boolean; reports: number })[]) ?? [];
  const names = await namesOf(rows.map((r) => r.user_id));
  return rows.map((p) => {
    const daily = p.kind === "daily";
    const a = daily ? alias(room, null) : alias(room, p.user_id);
    const who = names.get(p.user_id);
    return { id: p.id, emoji: a.emoji, alias: daily ? "توقّع" : a.name, user_id: daily ? null : p.user_id, real: daily ? null : who?.name || who?.email || null, subject: p.subject, topic: p.topic ?? "", body: p.body, replies: p.replies, votes: p.votes, solved: !!p.solved, hidden: p.hidden, reports: p.reports, daily, created_at: p.created_at, last_at: p.last_at };
  });
}

/** One thread for the admin: every reply (hidden too), nicknames + real authors. */
export async function adminThread(id: string) {
  const { data: p } = await db().from("room_posts").select("*").eq("id", id).maybeSingle();
  if (!p) return null;
  const post = p as PostRow & { hidden: boolean; reports: number };
  const { data } = await db().from("room_replies").select("id,post_id,user_id,body,votes,hidden,reports,created_at").eq("post_id", id).order("created_at").limit(500);
  const replies = (data as (ReplyRow & { hidden: boolean; reports: number })[]) ?? [];
  const names = await namesOf([post.user_id, ...replies.map((r) => r.user_id)]);
  const daily = post.kind === "daily";
  const pa = daily ? alias(post.room, null) : alias(post.room, post.user_id);
  return {
    post: { id: post.id, room: post.room, emoji: pa.emoji, alias: daily ? "توقّع" : pa.name, user_id: daily ? null : post.user_id, real: daily ? null : names.get(post.user_id)?.name || names.get(post.user_id)?.email || null, subject: post.subject, topic: post.topic ?? "", body: post.body, votes: post.votes, hidden: post.hidden, reports: post.reports, daily, created_at: post.created_at },
    replies: replies.map((r) => {
      const a = alias(post.room, r.user_id);
      const who = r.user_id ? names.get(r.user_id) : null;
      return { id: r.id, emoji: a.emoji, alias: a.name, user_id: r.user_id, real: who?.name || who?.email || null, ai: !r.user_id, body: r.body, votes: r.votes, hidden: r.hidden, reports: r.reports, best: post.solved === r.id, op: !!r.user_id && r.user_id === post.user_id, created_at: r.created_at };
    }),
  };
}

/** Admin hides / shows a post or reply (a reply's count on its post follows). */
export async function adminSetHidden(id: string, hidden: boolean) {
  const { data: p } = await db().from("room_posts").select("id").eq("id", id).maybeSingle();
  if (p) { await db().from("room_posts").update({ hidden, ...(hidden ? {} : { reports: 0 }) }).eq("id", id); return true; }
  const { data: r } = await db().from("room_replies").select("id,post_id,hidden").eq("id", id).maybeSingle();
  if (!r) return false;
  const row = r as { post_id: string; hidden: boolean };
  if (row.hidden === hidden) return true;
  await db().from("room_replies").update({ hidden, ...(hidden ? {} : { reports: 0 }) }).eq("id", id);
  await db().rpc("room_bump", { p_table: "post", p_id: row.post_id, p_col: "replies", p_by: hidden ? -1 : 1 });
  return true;
}

/** The admin posts in a room as «🤖 توقّع» (an announcement or a question to start a discussion). */
export async function adminPost(room: string, authorId: string, body: string, subject = "") {
  let { data, error } = await db().from("room_posts").insert({ room, user_id: authorId, kind: "daily", subject: subject.slice(0, 60), body }).select("id").single();
  if (error && /kind|column/i.test(error.message)) ({ data, error } = await db().from("room_posts").insert({ room, user_id: authorId, subject: subject.slice(0, 60), body }).select("id").single());
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}
