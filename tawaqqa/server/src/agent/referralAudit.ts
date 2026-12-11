/**
 * «🎁 3 أصحاب = الترم ببلاش» without the loophole: the reward is granted in Postgres as soon as 3 invitees
 * are active, and one phone with 3 throwaway Gmails could reach that in minutes. The daily cron looks at
 * every reward of the last 36 h: when two of the accounts (inviter or invitees) used the SAME browser
 * (device id — never the IP, a whole campus or carrier shares one), the free term is taken back,
 * unless the inviter really paid, and the admins are told by name.
 */
import * as cloud from "../cloud.js";
import { claim } from "./ops.js";
import { tellAdmins } from "./notify.js";

/** Pure: does any device appear under two different accounts? */
export function sharedDevice(rows: { user_id: string; device: string }[]): boolean {
  const owner = new Map<string, string>();
  for (const r of rows) {
    const o = owner.get(r.device);
    if (o && o !== r.user_id) return true;
    owner.set(r.device, r.user_id);
  }
  return false;
}

export async function auditReferrals(now = new Date()): Promise<number> {
  if (!cloud.cloudMode) return 0;
  const db = cloud.admin!;
  const since = new Date(now.getTime() - 36 * 3_600_000).toISOString();
  const { data: winners } = await db.from("profiles").select("id,full_name").gte("referral_rewarded_at", since).limit(100);
  let revoked = 0;
  for (const w of (winners as { id: string; full_name: string | null }[]) ?? []) {
    if (!(await claim(`refaudit:${w.id}`))) continue;
    const { data: kids } = await db.from("profiles").select("id").eq("referred_by", w.id).limit(50);
    const ids = [w.id, ...((kids as { id: string }[]) ?? []).map((k) => k.id)];
    const { data: devs } = await db.from("user_devices").select("user_id,device").in("user_id", ids);
    if (!sharedDevice((devs as { user_id: string; device: string }[]) ?? [])) continue;
    const { count: paid } = await db.from("payments").select("id", { count: "exact", head: true }).eq("user_id", w.id).eq("status", "approved");
    if ((paid ?? 0) > 0) continue;
    await cloud.adminDeactivate(w.id).catch(() => {});
    revoked++;
    await tellAdmins({ subject: "🎁 مكافأة دعوات اتسحبت", text: `«${w.full_name || w.id.slice(0, 8)}» خد الترم ببلاش من 3 دعوات، بس حسابين منهم اتفتحوا من نفس الموبايل/المتصفح. الاشتراك المجاني اتقفل. لو ده غلط فعّله من لوحة الإدارة.` }).catch(() => {});
  }
  return revoked;
}
