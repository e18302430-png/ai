/**
 * Conversation store for the academic agent. Cloud: Postgres (academic_conversations/messages,
 * migration 0014). Local/demo mode: in-memory, so the app and tests run without Supabase.
 */
import { randomUUID } from "node:crypto";
import * as cloud from "../cloud.js";

export type Channel = "website" | "whatsapp" | "telegram";
export interface Msg {
  role: "user" | "assistant";
  channel: Channel;
  content: string;
  created_at: string;
  provider_id?: string | null;
  status?: string;
}
export interface Conversation {
  id: string;
  user_id: string;
  analysis_id: string | null;
  title: string;
}

const memConv = new Map<string, Conversation>();
const memMsg = new Map<string, Msg[]>();

/** The student's current conversation for a course (one rolling thread per course, shared by all channels). */
export async function conversationFor(uid: string, analysisId: string | null, title = ""): Promise<Conversation> {
  if (!cloud.cloudMode) {
    const hit = [...memConv.values()].find((c) => c.user_id === uid && c.analysis_id === analysisId);
    if (hit) return hit;
    const c = { id: randomUUID(), user_id: uid, analysis_id: analysisId, title };
    memConv.set(c.id, c);
    return c;
  }
  let q = cloud.admin!.from("academic_conversations").select("id,user_id,analysis_id,title").eq("user_id", uid).order("updated_at", { ascending: false }).limit(1);
  q = analysisId ? q.eq("analysis_id", analysisId) : q.is("analysis_id", null);
  const { data, error } = await q;
  if (error) throw new Error(`conversations: ${error.message}`);
  if (data?.[0]) return data[0] as Conversation;
  const ins = await cloud.admin!.from("academic_conversations").insert({ user_id: uid, analysis_id: analysisId, title }).select("id,user_id,analysis_id,title").single();
  if (ins.error) throw new Error(`conversations: ${ins.error.message}`);
  return ins.data as Conversation;
}

export async function history(conv: Conversation, limit = 12): Promise<Msg[]> {
  if (!cloud.cloudMode) return (memMsg.get(conv.id) ?? []).slice(-limit);
  const { data } = await cloud.admin!.from("academic_messages").select("role,channel,content,created_at,provider_id,status").eq("conversation_id", conv.id).order("created_at", { ascending: false }).limit(limit);
  return ((data as Msg[]) ?? []).reverse();
}

export async function append(conv: Conversation, m: Omit<Msg, "created_at">) {
  const row = { ...m, created_at: new Date().toISOString() };
  if (!cloud.cloudMode) {
    memMsg.set(conv.id, [...(memMsg.get(conv.id) ?? []), row].slice(-200));
    return;
  }
  const { error } = await cloud.admin!.from("academic_messages").insert({ conversation_id: conv.id, user_id: conv.user_id, role: m.role, channel: m.channel, content: m.content.slice(0, 8000), provider_id: m.provider_id ?? null, status: m.status ?? "ok" });
  if (error && !/duplicate key/i.test(error.message)) throw new Error(`messages: ${error.message}`);
  await cloud.admin!.from("academic_conversations").update({ updated_at: row.created_at }).eq("id", conv.id);
}

export async function setMessageStatus(providerId: string, status: string) {
  if (!cloud.cloudMode) return;
  await cloud.admin!.from("academic_messages").update({ status }).eq("provider_id", providerId);
}

/** For tests only. */
export function _resetMemory() {
  memConv.clear();
  memMsg.clear();
}
