/**
 * «🔔 إشعارات على الموبايل» — Web Push: a notification on the student's phone/computer even when توقّع is
 * closed. Free and without a daily cap (unlike email), and works for students who never linked Telegram.
 *
 * Keys: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in Vercel if set; otherwise generated once and kept in
 * app_meta (service-role only), so nobody has to paste anything. Each student's devices live in app_meta
 * under «push:<user id>» (max 5; a device that answers 404/410 is forgotten).
 */
import webpush from "web-push";
import * as cloud from "../cloud.js";

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
let vapid: { publicKey: string; privateKey: string } | null = null;

async function keys() {
  if (vapid) return vapid;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) vapid = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  else if (cloud.cloudMode) {
    const db = cloud.admin!;
    const { data } = await db.from("app_meta").select("value").eq("key", "vapid").maybeSingle();
    if (data) vapid = JSON.parse((data as { value: string }).value);
    else {
      const k = webpush.generateVAPIDKeys();
      // insert, not upsert: two instances racing keep the first pair; the loser re-reads it.
      const { error } = await db.from("app_meta").insert({ key: "vapid", value: JSON.stringify(k) });
      if (error) { const again = await db.from("app_meta").select("value").eq("key", "vapid").maybeSingle(); vapid = JSON.parse((again.data as { value: string }).value); }
      else vapid = k;
    }
  }
  if (!vapid) throw new Error("push not configured");
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:support@tawaqqa.app", vapid.publicKey, vapid.privateKey);
  return vapid;
}

export const pushPublicKey = async () => (await keys()).publicKey;

const slot = (uid: string) => `push:${uid}`;
async function subsOf(uid: string): Promise<Sub[]> {
  const { data } = await cloud.admin!.from("app_meta").select("value").eq("key", slot(uid)).maybeSingle();
  try { return data ? (JSON.parse((data as { value: string }).value) as Sub[]) : []; } catch { return []; }
}
async function saveSubs(uid: string, subs: Sub[]) {
  if (!subs.length) await cloud.admin!.from("app_meta").delete().eq("key", slot(uid));
  else await cloud.admin!.from("app_meta").upsert({ key: slot(uid), value: JSON.stringify(subs.slice(-5)), updated_at: new Date().toISOString() });
}

export function validSub(s: unknown): s is Sub {
  const x = s as Sub;
  return !!x && typeof x.endpoint === "string" && /^https:\/\//.test(x.endpoint) && x.endpoint.length < 1000 && typeof x.keys?.p256dh === "string" && typeof x.keys?.auth === "string";
}
export async function subscribePush(uid: string, sub: Sub) {
  const subs = (await subsOf(uid)).filter((s) => s.endpoint !== sub.endpoint);
  await saveSubs(uid, [...subs, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }]);
}
export async function unsubscribePush(uid: string, endpoint: string) {
  await saveSubs(uid, (await subsOf(uid)).filter((s) => s.endpoint !== endpoint));
}
export async function hasPush(uid: string) {
  return cloud.cloudMode ? (await subsOf(uid)).length > 0 : false;
}

/** Plain text for a notification: no Telegram markup, short. */
export function pushText(body: string): { title: string; text: string } {
  const clean = body.replace(/<[^>]+>/g, "").replace(/[*_`]/g, "").trim();
  const [first, ...rest] = clean.split(/\n+/);
  const text = rest.join(" ").replace(/\s+/g, " ").trim();
  return { title: (first || "توقّع").slice(0, 80), text: (text || first || "").slice(0, 180) };
}

/** Sends to every device of the student. True if at least one got it. */
export async function pushStudent(uid: string, m: { title: string; text: string; url?: string; tag?: string }): Promise<boolean> {
  if (!cloud.cloudMode) return false;
  const subs = await subsOf(uid).catch(() => [] as Sub[]);
  if (!subs.length) return false;
  await keys();
  const payload = JSON.stringify({ title: m.title, body: m.text, url: m.url ?? "/", tag: m.tag ?? "tawaqqa" });
  const gone: string[] = [];
  const sent = await Promise.all(subs.map((s) => webpush.sendNotification(s, payload, { TTL: 3 * 86400, urgency: "high" }).then(() => true, (e: { statusCode?: number }) => {
    if (e?.statusCode === 404 || e?.statusCode === 410) gone.push(s.endpoint);
    return false;
  })));
  if (gone.length) await saveSubs(uid, subs.filter((s) => !gone.includes(s.endpoint))).catch(() => {});
  return sent.some(Boolean);
}
