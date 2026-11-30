import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { admin, cloudMode } from "./cloud.js";

/**
 * «صوتك بيفرق» — public suggestions board for students AND parents (no account needed).
 * Votes are one per voter (user id, or a hash of device id + IP for visitors).
 */
export type Status = "new" | "reviewing" | "planned" | "done" | "declined";
export interface Suggestion {
  id: string;
  author_id: string | null;
  author_name: string;
  role: "student" | "parent" | "teacher" | "other";
  category: "feature" | "tool" | "content" | "bug" | "other";
  title: string;
  body: string | null;
  status: Status;
  admin_reply: string | null;
  votes: number;
  hidden: boolean;
  created_at: string;
}
export type PublicSuggestion = Omit<Suggestion, "author_id" | "hidden"> & { voted: boolean };

export const voterKey = (id: string, ip: string) => createHash("sha256").update(`${id}|${ip}`).digest("hex").slice(0, 32);

/* ---------- local store ---------- */
const FILE = process.env.SUGGESTIONS_FILE || path.resolve("data/suggestions.json");
type Db = { items: Suggestion[]; votes: Record<string, string[]> };
const read = (): Db => {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return { items: [], votes: {} };
  }
};
const write = (db: Db) => {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
};

const toPublic = (s: Suggestion, voted: boolean): PublicSuggestion => {
  const { author_id: _a, hidden: _h, ...rest } = s;
  return { ...rest, author_name: s.author_name.split(" ")[0], voted };
};

export async function list(sort: "top" | "new", voter: string): Promise<PublicSuggestion[]> {
  if (cloudMode) {
    let q = admin!.from("suggestions").select("*").eq("hidden", false).limit(100);
    q = sort === "top" ? q.order("votes", { ascending: false }).order("created_at", { ascending: false }) : q.order("created_at", { ascending: false });
    const { data } = await q;
    const items = (data as Suggestion[]) ?? [];
    const { data: mine } = await admin!.from("suggestion_votes").select("suggestion_id").eq("voter", voter).in("suggestion_id", items.map((i) => i.id));
    const votedSet = new Set(((mine as { suggestion_id: string }[]) ?? []).map((v) => v.suggestion_id));
    return items.map((s) => toPublic(s, votedSet.has(s.id)));
  }
  const db = read();
  const items = db.items.filter((s) => !s.hidden);
  items.sort((a, b) => (sort === "top" ? b.votes - a.votes || b.created_at.localeCompare(a.created_at) : b.created_at.localeCompare(a.created_at)));
  return items.slice(0, 100).map((s) => toPublic(s, (db.votes[s.id] ?? []).includes(voter)));
}

export async function create(input: Pick<Suggestion, "author_name" | "role" | "category" | "title" | "body"> & { author_id: string | null }, voter: string) {
  const s: Suggestion = { ...input, id: randomUUID(), status: "new", admin_reply: null, votes: 1, hidden: false, created_at: new Date().toISOString() };
  if (cloudMode) {
    const { data, error } = await admin!.from("suggestions").insert({ ...input, votes: 1 }).select("*").single();
    if (error) throw error;
    await admin!.from("suggestion_votes").insert({ suggestion_id: (data as Suggestion).id, voter });
    return toPublic(data as Suggestion, true);
  }
  const db = read();
  db.items.push(s);
  db.votes[s.id] = [voter];
  write(db);
  return toPublic(s, true);
}

/** Toggle a vote. Returns the new count and state. */
export async function vote(id: string, voter: string): Promise<{ votes: number; voted: boolean } | null> {
  if (cloudMode) {
    const { data: s } = await admin!.from("suggestions").select("id,votes,hidden").eq("id", id).maybeSingle();
    if (!s || (s as Suggestion).hidden) return null;
    const { data: existing } = await admin!.from("suggestion_votes").select("voter").eq("suggestion_id", id).eq("voter", voter).maybeSingle();
    if (existing) await admin!.from("suggestion_votes").delete().eq("suggestion_id", id).eq("voter", voter);
    else await admin!.from("suggestion_votes").insert({ suggestion_id: id, voter });
    const { count } = await admin!.from("suggestion_votes").select("*", { count: "exact", head: true }).eq("suggestion_id", id);
    await admin!.from("suggestions").update({ votes: count ?? 0 }).eq("id", id);
    return { votes: count ?? 0, voted: !existing };
  }
  const db = read();
  const s = db.items.find((x) => x.id === id && !x.hidden);
  if (!s) return null;
  const voters = (db.votes[id] ??= []);
  const i = voters.indexOf(voter);
  if (i >= 0) voters.splice(i, 1);
  else voters.push(voter);
  s.votes = voters.length;
  write(db);
  return { votes: s.votes, voted: i < 0 };
}
