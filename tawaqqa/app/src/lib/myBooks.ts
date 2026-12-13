import { getSession, supabase } from "./supabase";

export type BookActivity = { id: string; name: string; pages: number; status: "running" | "done"; updated_at: string };

/** The student's own books (read or still being read): straight from book_jobs, no AI. */
export async function ownBookActivity(): Promise<BookActivity[]> {
  if (!supabase) return [];
  const session = await getSession();
  if (!session) return [];
  const { data, error } = await supabase.from("book_jobs")
    .select("id,name,pages,status,updated_at").eq("user_id", session.user.id)
    .in("status", ["running", "done"]).order("updated_at", { ascending: false }).limit(30);
  if (error) throw new Error("book_activity_unavailable");
  return data as BookActivity[];
}
