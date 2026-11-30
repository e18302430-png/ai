import { Preferences } from "@capacitor/preferences";
import { getSession, supabase } from "./supabase";

/** Focus sessions (Pomodoro) — count toward study time, streaks and achievements. */
export interface FocusSession {
  id: string;
  subject: string | null;
  minutes: number;
  started_at: string;
}
const K = "focus:sessions";

export async function listFocus(): Promise<FocusSession[]> {
  if (supabase && (await getSession())) {
    const { data } = await supabase.from("focus_sessions").select("id,subject,minutes,started_at").order("started_at", { ascending: false }).limit(500);
    return (data as FocusSession[]) ?? [];
  }
  try {
    return JSON.parse((await Preferences.get({ key: K })).value || "[]");
  } catch {
    return [];
  }
}

export async function logFocus(subject: string | null, minutes: number) {
  const row = { subject, minutes: Math.max(1, Math.min(240, Math.round(minutes))), started_at: new Date().toISOString() };
  if (supabase && (await getSession())) {
    const s = await getSession();
    await supabase.from("focus_sessions").insert({ ...row, user_id: s!.user.id });
    return;
  }
  const all = await listFocus();
  await Preferences.set({ key: K, value: JSON.stringify([{ ...row, id: crypto.randomUUID() }, ...all].slice(0, 500)) });
}
