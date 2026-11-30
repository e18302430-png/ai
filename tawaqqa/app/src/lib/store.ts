import { Preferences } from "@capacitor/preferences";
import type { Lang, SavedAnalysis } from "./types";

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

export async function listAnalyses(): Promise<SavedAnalysis[]> {
  const ids = await get<string[]>(K.index, []);
  const items = await Promise.all(ids.map((id) => get<SavedAnalysis | null>(K.item(id), null)));
  return items.filter((x): x is SavedAnalysis => !!x);
}

export async function saveAnalysis(a: SavedAnalysis) {
  const ids = await get<string[]>(K.index, []);
  if (!ids.includes(a.result.id)) await set(K.index, [a.result.id, ...ids]);
  await set(K.item(a.result.id), a);
}

export async function deleteAnalysis(id: string) {
  const ids = await get<string[]>(K.index, []);
  await set(K.index, ids.filter((x) => x !== id));
  await Preferences.remove({ key: K.item(id) });
}

export async function deleteEverything() {
  const device = await get<string | null>(K.device, null);
  await Preferences.clear();
  if (device) await set(K.device, device); // keep quota identity, drop all content
}
