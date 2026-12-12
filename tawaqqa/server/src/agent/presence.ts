/**
 * «🟢 مين أونلاين دلوقتي» — every open app pings once a minute (only while the tab is visible).
 * The admin sees who is online now, where in the app, on which device, since when, and whether
 * an analysis is running for them. Table + function come from migration 0030 (missing → ready:false).
 */
import * as cloud from "../cloud.js";
import { cairoDayStart } from "../limits.js";

export const ONLINE_MS = 150_000; // two missed pings and you're offline

export async function touchPresence(visitor: string, userId: string | null, path: string, device: string): Promise<void> {
  if (!cloud.cloudMode) return;
  await cloud.admin!.rpc("touch_presence", { p_visitor: visitor, p_user: userId, p_path: path, p_device: device }).then(() => {}, () => {});
}

export interface OnlineRow {
  visitor: string;
  user_id: string | null;
  name: string;
  phone: string;
  level: string;
  track: string;
  plan: string;
  path: string;
  device: string;
  since: string;
  last_seen: string;
  analysing: boolean;
}
export interface Online {
  ready: boolean;
  now: { total: number; students: number; guests: number };
  last15: number;
  today: number;
  rows: OnlineRow[];
}

const cairoMidnight = (now: Date) => cairoDayStart(now).toISOString();

/** Pure: rows of presence + profiles + running jobs → the card (unit-tested). */
export function buildOnline(input: {
  presence: { visitor: string; user_id: string | null; path: string; device: string; started_at: string; last_seen: string }[];
  profiles: { id: string; full_name: string | null; whatsapp: string | null; level: string | null; track: string | null; plan: string | null; paid_until: string | null; role?: string | null }[];
  running: string[];
  now: Date;
  ready: boolean;
  last15: number;
  today: number;
}): Online {
  const prof = new Map(input.profiles.map((p) => [p.id, p]));
  const busy = new Set(input.running);
  // The admin watching this card isn't a student online (their own phone/laptop is left out).
  const admins = new Set(input.profiles.filter((p) => p.role === "admin").map((p) => p.id));
  const live = input.presence.filter((p) => input.now.getTime() - new Date(p.last_seen).getTime() < ONLINE_MS && !(p.user_id && admins.has(p.user_id)) && p.path !== "admin");
  // One line per student even with the app open on two devices (most recent wins).
  const seen = new Set<string>();
  const rows: OnlineRow[] = [];
  for (const p of [...live].sort((a, b) => b.last_seen.localeCompare(a.last_seen))) {
    const key = p.user_id ?? `v:${p.visitor}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const pr = p.user_id ? prof.get(p.user_id) : undefined;
    const paid = !!pr?.paid_until && new Date(pr.paid_until) > input.now;
    rows.push({
      visitor: p.visitor, user_id: p.user_id, name: pr?.full_name?.trim() || "", phone: pr?.whatsapp ?? "", level: pr?.level ?? "", track: pr?.track ?? "",
      plan: paid ? "paid" : "free", path: p.path, device: p.device, since: p.started_at, last_seen: p.last_seen, analysing: !!p.user_id && busy.has(p.user_id),
    });
  }
  // Students first (paying, then analysing), guests after.
  rows.sort((a, b) => Number(!!b.user_id) - Number(!!a.user_id) || Number(b.analysing) - Number(a.analysing) || Number(b.plan === "paid") - Number(a.plan === "paid") || a.since.localeCompare(b.since));
  const students = rows.filter((r) => r.user_id).length;
  return { ready: input.ready, now: { total: rows.length, students, guests: rows.length - students }, last15: Math.max(input.last15, rows.length), today: Math.max(input.today, rows.length), rows: rows.slice(0, 300) };
}

export async function online(now = new Date()): Promise<Online> {
  const db = cloud.admin!;
  const liveSince = new Date(now.getTime() - ONLINE_MS).toISOString();
  const [live, c15, cToday, jobs] = await Promise.all([
    db.from("presence").select("visitor,user_id,path,device,started_at,last_seen").gte("last_seen", liveSince).order("last_seen", { ascending: false }).limit(2000),
    db.from("presence").select("visitor", { count: "exact", head: true }).gte("last_seen", new Date(now.getTime() - 15 * 60_000).toISOString()),
    db.from("presence").select("visitor", { count: "exact", head: true }).gte("last_seen", cairoMidnight(now)),
    db.from("analysis_jobs").select("user_id").eq("status", "running").gte("created_at", new Date(now.getTime() - 15 * 60_000).toISOString()).limit(2000),
  ]);
  if (live.error) return { ready: false, now: { total: 0, students: 0, guests: 0 }, last15: 0, today: 0, rows: [] };
  const presence = (live.data ?? []) as Parameters<typeof buildOnline>[0]["presence"];
  const ids = [...new Set(presence.map((p) => p.user_id).filter((x): x is string => !!x))];
  const { data: profiles } = ids.length
    ? await db.from("profiles").select("id,full_name,whatsapp,level,track,plan,paid_until,role").in("id", ids.slice(0, 1000))
    : { data: [] };
  return buildOnline({
    presence, profiles: (profiles ?? []) as never, running: ((jobs.data ?? []) as { user_id: string }[]).map((j) => j.user_id),
    now, ready: true, last15: c15.count ?? 0, today: cToday.count ?? 0,
  });
}
