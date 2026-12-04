import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";

export type Status =
  | "discovered" // found, nothing done yet
  | "researched" // site audited, needs diagnosed
  | "previewed" // redesigned preview built
  | "drafted" // email written, waiting for your review
  | "approved" // you approved it, ready to send
  | "sent"
  | "replied"
  | "skipped"
  | "failed";

export interface Audit {
  fetchedUrl: string;
  ok: boolean;
  error?: string;
  https: boolean;
  loadMs: number;
  htmlKb: number;
  title: string;
  metaDescription: string;
  hasViewport: boolean;
  h1: string[];
  headings: string[];
  copyrightYear?: number;
  hasForm: boolean;
  hasBooking: boolean;
  hasChat: boolean;
  clickablePhone: boolean;
  phones: string[];
  emails: string[];
  socials: string[];
  imagesMissingAlt: number;
  imageCount: number;
  tech: string[];
  navLinks: string[];
  colors: string[];
  logoUrl?: string;
  text: string; // visible page text, trimmed
}

export interface Diagnosis {
  summary: string;
  services: string[];
  audience: string;
  problems: { issue: string; evidence: string; impact: string; severity: "high" | "medium" | "low" }[];
  whatTheyWant: string[];
  recommendedOffer: string;
  quickWins: string[];
  opportunityScore: number;
  personalizationHooks: string[];
}

export interface EmailDraft {
  subject: string;
  body: string; // plain text, footer added at send time
  followUp: string;
}

export interface Lead {
  id: string;
  name: string;
  website: string;
  industry: string;
  city: string;
  state: string;
  email: string;
  contactName: string;
  phone: string;
  source: string;
  status: Status;
  notes: string;
  audit?: Audit;
  diagnosis?: Diagnosis;
  previewPath?: string;
  draft?: EmailDraft;
  sentAt?: string;
  followUpSentAt?: string;
  messageId?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

interface DB {
  leads: Lead[];
  suppression: string[]; // emails and domains that must never be contacted
  sendLog: { date: string; leadId: string; to: string }[];
}

const file = () => path.join(config.dataDir, "db.json");

export function load(): DB {
  try {
    return JSON.parse(fs.readFileSync(file(), "utf8")) as DB;
  } catch {
    return { leads: [], suppression: [], sendLog: [] };
  }
}

export function save(db: DB) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = file() + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, file());
}

export const domainOf = (url: string) => {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

export const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "lead";

export function upsertLead(db: DB, input: Partial<Lead> & { name: string; website: string }): Lead | null {
  const domain = domainOf(input.website);
  if (!domain) return null;
  if (isSuppressed(db, input.email ?? "", domain)) return null;
  const existing = db.leads.find((l) => domainOf(l.website) === domain);
  if (existing) return null; // never contact the same business twice
  const now = new Date().toISOString();
  const lead: Lead = {
    id: `${slug(input.name)}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name,
    website: input.website.startsWith("http") ? input.website : `https://${input.website}`,
    industry: input.industry ?? "",
    city: input.city ?? "",
    state: input.state ?? "",
    email: (input.email ?? "").toLowerCase(),
    contactName: input.contactName ?? "",
    phone: input.phone ?? "",
    source: input.source ?? "manual",
    status: "discovered",
    notes: input.notes ?? "",
    createdAt: now,
    updatedAt: now,
  };
  db.leads.push(lead);
  return lead;
}

export function isSuppressed(db: DB, email: string, domain = "") {
  const e = email.toLowerCase();
  const d = domain || e.split("@")[1] || "";
  return db.suppression.some((s) => s === e || (d && s === d));
}

export function touch(lead: Lead, patch: Partial<Lead>) {
  Object.assign(lead, patch, { updatedAt: new Date().toISOString() });
}

export function sentToday(db: DB) {
  const today = new Date().toLocaleDateString("en-CA");
  return db.sendLog.filter((s) => s.date === today).length;
}
