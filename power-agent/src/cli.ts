import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { discover, importCsv } from "./discover.js";
import { auditSite, diagnose } from "./research.js";
import { buildPreview, previewUrl } from "./preview.js";
import { draftEmail, renderEmail, sendApproved } from "./outreach.js";
import { domainOf, load, save, touch, type Lead, type Status } from "./store.js";

const [cmd = "help", ...args] = process.argv.slice(2);
const flag = (name: string, d = "") => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? "") : d;
};
const limit = () => Number(flag("limit", "10"));

/** Runs `step` for each lead in `from` status, saving after every lead so a crash loses nothing. */
async function stage(from: Status, label: string, step: (l: Lead) => Promise<Partial<Lead>>) {
  const db = load();
  const todo = db.leads.filter((l) => l.status === from).slice(0, limit());
  if (!todo.length) return console.log(`No leads waiting for ${label}.`);
  for (const lead of todo) {
    process.stdout.write(`${label}: ${lead.name} ... `);
    try {
      touch(lead, { ...(await step(lead)), error: undefined });
      console.log("done");
    } catch (e) {
      touch(lead, { error: (e as Error).message });
      console.log(`failed: ${(e as Error).message}`);
    }
    save(db);
  }
}

const research = () =>
  stage("discovered", "Research", async (lead) => {
    const audit = await auditSite(lead.website);
    const diagnosis = await diagnose(lead, audit);
    const email = lead.email || audit.emails.find((e) => domainOf(lead.website) === e.split("@")[1]) || audit.emails[0] || "";
    console.log(`\n   score ${diagnosis.opportunityScore}/100 · ${diagnosis.problems[0]?.issue ?? ""}`);
    return { audit, diagnosis, email, phone: lead.phone || audit.phones[0] || "", status: "researched" };
  });

const preview = () =>
  stage("researched", "Preview", async (lead) => ({ previewPath: await buildPreview(lead), status: "previewed" }));

const draft = () => stage("previewed", "Email draft", async (lead) => ({ draft: await draftEmail(lead), status: "drafted" }));

async function review() {
  const db = load();
  const todo = db.leads.filter((l) => l.status === "drafted");
  if (!todo.length) return console.log("No drafts waiting for review.");
  const rl = readline.createInterface({ input: stdin, output: stdout });
  for (const lead of todo) {
    const { subject, text } = renderEmail(lead);
    console.log(`\n${"═".repeat(70)}\n${lead.name} · ${lead.website}\nTo: ${lead.email || "(no email found)"}`);
    console.log(`Score: ${lead.diagnosis?.opportunityScore}/100 · Preview: ${lead.previewPath} ${previewUrl(lead)}`);
    console.log(`\nSubject: ${subject}\n\n${text}\n`);
    const a = (await rl.question("[a]pprove  [e]dit subject  [m] set email  [s]kip  [q]uit > ")).trim().toLowerCase();
    if (a === "q") break;
    if (a === "s") touch(lead, { status: "skipped" });
    if (a === "m") touch(lead, { email: (await rl.question("Email: ")).trim().toLowerCase() });
    if (a === "e") touch(lead, { draft: { ...lead.draft!, subject: (await rl.question("New subject: ")).trim() } });
    if (a === "a" || a === "e" || a === "m") {
      if (!lead.email) console.log("No email on this lead; set one with [m] before approving.");
      else touch(lead, { status: "approved" });
    }
    save(db);
  }
  rl.close();
}

function status() {
  const db = load();
  const counts: Record<string, number> = {};
  for (const l of db.leads) counts[l.status] = (counts[l.status] ?? 0) + 1;
  console.log("Pipeline:", counts, `\nDo-not-contact entries: ${db.suppression.length}`);
  for (const l of db.leads.slice(-25)) {
    console.log(`  ${l.status.padEnd(10)} ${String(l.diagnosis?.opportunityScore ?? "–").padStart(3)}  ${l.name}  ${l.email}${l.error ? "  ⚠ " + l.error : ""}`);
  }
}

function suppress(value: string) {
  const db = load();
  const v = value.toLowerCase().trim();
  if (!db.suppression.includes(v)) db.suppression.push(v);
  for (const l of db.leads) if (l.email === v || domainOf(l.website) === v) touch(l, { status: "skipped" });
  save(db);
  console.log(`🚫 ${v} will never be contacted.`);
}

function markReplied(value: string) {
  const db = load();
  const l = db.leads.find((x) => x.email === value.toLowerCase() || x.id === value);
  if (!l) return console.log("Lead not found.");
  touch(l, { status: "replied" });
  save(db);
  console.log(`💬 ${l.name} marked as replied.`);
}

const HELP = `POWER outreach agent

  discover --industry "dental clinic" --location "Austin, TX" [--count 10]
  import leads.csv                    columns: name, website, email, industry, city, state, contact, phone
  research [--limit 10]               audit each site + diagnose what the business needs
  preview  [--limit 10]               build a redesigned concept of their platform
  draft    [--limit 10]               write a personalized email for each lead
  run      [--limit 10]               research → preview → draft in one go
  review                              read every draft and approve, edit or skip
  send [--live]                       send approved emails (dry run unless --live)
  followup [--live]                   one follow-up to leads with no reply after 4 days
  status                              pipeline overview
  unsubscribe <email|domain>          add to the do-not-contact list
  replied <email|id>                  mark a lead as replied`;

async function main() {
  switch (cmd) {
    case "discover":
      return discover(flag("industry", "small business"), flag("location", "United States"), Number(flag("count", "10")));
    case "import": return importCsv(args[0] ?? "leads.csv");
    case "research": return research();
    case "preview": return preview();
    case "draft": return draft();
    case "run": await research(); await preview(); return draft();
    case "review": return review();
    case "send": return sendApproved({ dryRun: !args.includes("--live") });
    case "followup": return sendApproved({ dryRun: !args.includes("--live"), followUps: true });
    case "status": return status();
    case "unsubscribe": return suppress(args[0] ?? "");
    case "replied": return markReplied(args[0] ?? "");
    default: console.log(HELP);
  }
}

main().catch((e) => {
  console.error("Error:", e instanceof Error ? e.message : e);
  process.exit(1);
});
