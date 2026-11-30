import { Preferences } from "@capacitor/preferences";
import { getSession, supabase } from "./supabase";

/** Weekly lectures + exam timetable. Cloud: Supabase tables (email reminders); local: on device. */
export interface Lecture {
  id: string;
  subject: string;
  weekday: number; // 0 = Sunday
  start_time: string; // HH:MM
  place: string | null;
  remind_min: number;
}
export interface Exam {
  id: string;
  subject: string;
  exam_at: string; // ISO
  place: string | null;
}

const LK = "schedule:lectures";
const EK = "schedule:exams";
async function local<T>(k: string): Promise<T[]> {
  try {
    return JSON.parse((await Preferences.get({ key: k })).value || "[]");
  } catch {
    return [];
  }
}
const saveLocal = (k: string, v: unknown) => Preferences.set({ key: k, value: JSON.stringify(v) });
const cloudOn = async () => !!(supabase && (await getSession()));

export async function listLectures(): Promise<Lecture[]> {
  if (await cloudOn()) {
    const { data } = await supabase!.from("lectures").select("id,subject,weekday,start_time,place,remind_min").order("weekday").order("start_time");
    return ((data as Lecture[]) ?? []).map((l) => ({ ...l, start_time: l.start_time.slice(0, 5) }));
  }
  return (await local<Lecture>(LK)).sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
}
export async function addLecture(l: Omit<Lecture, "id">) {
  if (await cloudOn()) {
    const s = await getSession();
    const { error } = await supabase!.from("lectures").insert({ ...l, user_id: s!.user.id });
    if (error) throw error;
    return;
  }
  await saveLocal(LK, [...(await local<Lecture>(LK)), { ...l, id: crypto.randomUUID() }]);
}
export async function deleteLecture(id: string) {
  if (await cloudOn()) return void (await supabase!.from("lectures").delete().eq("id", id));
  await saveLocal(LK, (await local<Lecture>(LK)).filter((x) => x.id !== id));
}

export async function listExams(): Promise<Exam[]> {
  if (await cloudOn()) {
    const { data } = await supabase!.from("exams").select("id,subject,exam_at,place").order("exam_at");
    return (data as Exam[]) ?? [];
  }
  return (await local<Exam>(EK)).sort((a, b) => a.exam_at.localeCompare(b.exam_at));
}
export async function addExam(e: Omit<Exam, "id">) {
  if (await cloudOn()) {
    const s = await getSession();
    const { error } = await supabase!.from("exams").insert({ ...e, user_id: s!.user.id });
    if (error) throw error;
    return;
  }
  await saveLocal(EK, [...(await local<Exam>(EK)), { ...e, id: crypto.randomUUID() }]);
}
export async function deleteExam(id: string) {
  if (await cloudOn()) return void (await supabase!.from("exams").delete().eq("id", id));
  await saveLocal(EK, (await local<Exam>(EK)).filter((x) => x.id !== id));
}

/** Next occurrence of a weekly lecture in the device's local time. */
export function nextLecture(l: Lecture, now = new Date()): Date {
  const [h, m] = l.start_time.split(":").map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (d.getDay() === l.weekday && d.getTime() > now.getTime() - 60 * 60_000) return d;
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, h, m);
}

export function countdown(to: Date, lang: "ar" | "en", now = new Date()): string {
  const ms = to.getTime() - now.getTime();
  if (ms <= 0) return lang === "ar" ? "دلوقتي" : "now";
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (lang === "ar") return d > 0 ? `بعد ${d} يوم${h ? ` و${h} ساعة` : ""}` : h > 0 ? `بعد ${h} ساعة${m ? ` و${m} دقيقة` : ""}` : `بعد ${m} دقيقة`;
  return d > 0 ? `in ${d}d ${h}h` : h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
}

/** Local mode: auto-add the analysis exam date to the timetable. */
export async function ensureExamFromAnalysis(subject: string, examDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate) || (await cloudOn())) return;
  const exams = await local<Exam>(EK);
  const iso = new Date(`${examDate}T09:00:00`).toISOString();
  if (!exams.some((e) => e.subject === subject && e.exam_at.slice(0, 10) === iso.slice(0, 10))) await addExam({ subject, exam_at: iso, place: null });
}

export interface EmailPrefs {
  email_lectures: boolean;
  email_exams: boolean;
  email_daily: boolean;
  email_weekly: boolean;
}
export async function getEmailPrefs(): Promise<EmailPrefs | null> {
  if (!(await cloudOn())) return null;
  const s = await getSession();
  const { data } = await supabase!.from("profiles").select("email_lectures,email_exams,email_daily,email_weekly").eq("id", s!.user.id).maybeSingle();
  return (data as EmailPrefs) ?? null;
}
export async function setEmailPrefs(p: Partial<EmailPrefs>) {
  const s = await getSession();
  if (!supabase || !s) return;
  await supabase.from("profiles").update(p).eq("id", s.user.id);
}
