import { Preferences } from "@capacitor/preferences";
import type { AnalysisResult, Lang, SavedAnalysis } from "./types";
import { getSession, supabase } from "./supabase";

// Capacitor Preferences = SharedPreferences on Android, localStorage on web.
const K = { device: "device_id", settings: "settings", index: "analyses_index", item: (id: string) => `analysis:${id}` };

export interface Settings {
  lang: Lang;
  theme: "system" | "light" | "dark";
  name: string;
  onboarded: boolean;
}

export const DEFAULT_SETTINGS: Settings = { lang: "ar", theme: "system", name: "", onboarded: false };

async function get<T>(key: string, fallback: T): Promise<T> {
  try {
    const { value } = await Preferences.get({ key });
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}
async function set(key: string, value: unknown) {
  await Preferences.set({ key, value: JSON.stringify(value) });
}

export async function getDeviceId(): Promise<string> {
  const existing = await get<string | null>(K.device, null);
  if (existing) return existing;
  const id = crypto.randomUUID();
  await set(K.device, id);
  return id;
}

export const getSettings = async () => ({ ...DEFAULT_SETTINGS, ...(await get<Partial<Settings>>(K.settings, {})) });
export const saveSettings = (s: Settings) => set(K.settings, s);

/* In cloud mode analyses live in Supabase (synced across devices); locally in Preferences. */
type Row = { id: string; result: AnalysisResult; mastery: SavedAnalysis["mastery"]; done: SavedAnalysis["done"]; exam_date: string | null; srs?: SavedAnalysis["srs"]; extras?: SavedAnalysis["extras"] };
const fromRow = (r: Row): SavedAnalysis => ({ result: r.result, mastery: r.mastery ?? {}, done: r.done ?? {}, examDate: r.exam_date ?? "", srs: r.srs ?? {}, extras: r.extras ?? {} });

/* First-login sample subject: kept on this device only, never sent to the cloud. */
const SAMPLE_KEY = "tq-sample";
export const isSample = (id: string) => id.startsWith("sample-");
export function getSample(): SavedAnalysis | null {
  try {
    return JSON.parse(localStorage.getItem(SAMPLE_KEY) || "null");
  } catch {
    return null;
  }
}
export function putSample(a: SavedAnalysis | null) {
  try {
    if (a) localStorage.setItem(SAMPLE_KEY, JSON.stringify(a));
    else {
      localStorage.removeItem(SAMPLE_KEY);
      localStorage.setItem(`${SAMPLE_KEY}-dismissed`, "1");
    }
  } catch {
    /* private mode */
  }
}
export function sampleDismissed() {
  try {
    return localStorage.getItem(`${SAMPLE_KEY}-dismissed`) === "1";
  } catch {
    return true;
  }
}

async function listReal(): Promise<SavedAnalysis[]> {
  if (supabase && (await getSession())) {
    const { data } = await supabase.from("analyses").select("id,result,mastery,done,exam_date,srs,extras").order("created_at", { ascending: false });
    return ((data as Row[]) ?? []).map(fromRow);
  }
  const ids = await get<string[]>(K.index, []);
  const items = await Promise.all(ids.map((id) => get<SavedAnalysis | null>(K.item(id), null)));
  return items.filter((x): x is SavedAnalysis => !!x && !isSample(x.result.id));
}
export async function listAnalyses(): Promise<SavedAnalysis[]> {
  const real = await listReal();
  const sample = getSample();
  return sample ? [...real, sample] : real;
}

export async function saveAnalysis(a: SavedAnalysis) {
  if (isSample(a.result.id)) return putSample(a);
  if (supabase && (await getSession())) {
    // The row is created by the server after analysis; the client only updates progress.
    await supabase
      .from("analyses")
      .update({ mastery: a.mastery, done: a.done, srs: a.srs ?? {}, extras: a.extras ?? {}, exam_date: /^\d{4}-\d{2}-\d{2}$/.test(a.examDate) ? a.examDate : null, updated_at: new Date().toISOString() })
      .eq("id", a.result.id);
    return;
  }
  const ids = await get<string[]>(K.index, []);
  if (!ids.includes(a.result.id)) await set(K.index, [a.result.id, ...ids]);
  await set(K.item(a.result.id), a);
}

export async function deleteAnalysis(id: string) {
  if (isSample(id)) return putSample(null);
  if (supabase && (await getSession())) {
    await supabase.from("analyses").delete().eq("id", id);
    return;
  }
  const ids = await get<string[]>(K.index, []);
  await set(K.index, ids.filter((x) => x !== id));
  await Preferences.remove({ key: K.item(id) });
}

export async function deleteEverything() {
  if (supabase && (await getSession())) {
    const s = await getSession();
    await supabase.from("analyses").delete().eq("user_id", s!.user.id);
  }
  const device = await get<string | null>(K.device, null);
  await Preferences.clear();
  if (device) await set(K.device, device); // keep quota identity, drop all content
}
