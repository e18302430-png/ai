import nodemailer from "nodemailer";
import { z } from "zod";
import { ask } from "./claude.js";
import { config, requireSendConfig } from "./config.js";
import { previewUrl } from "./preview.js";
import { isSuppressed, load, save, sentToday, touch, type EmailDraft, type Lead } from "./store.js";

const DraftSchema = z.object({
  subject: z.string().describe("Under 7 words, specific to them, lowercase-friendly, no clickbait or ALL CAPS"),
  body: z.string().describe("Plain-text email body, 90-140 words, no signature or footer"),
  followUp: z.string().describe("Short plain-text follow-up for 4 days later if no reply, 40-70 words"),
});

const SYSTEM = `You write cold outreach emails for POWER, a US agency that rebuilds and runs websites,
booking, marketing and automation for owner-led businesses. Our hook: we already built them a free
concept preview of their new site, and we link to it.

Rules:
- Written to one owner, by one person. Warm, direct, peer-to-peer. No hype, no buzzwords.
- First line proves we looked: mention one specific true detail about their business.
- Name 2 concrete problems from the diagnosis in plain business terms (lost calls, missed bookings),
  never insulting ("your site is bad").
- Then the preview link (use the literal token {{PREVIEW_URL}} on its own line).
- One low-friction ask: reply, or a 15-minute walkthrough.
- Never invent numbers, results, clients or reviews. Never claim to be their customer.
- No signature, no footer, no unsubscribe line: those are added automatically.
- Subject line must honestly reflect the email (US CAN-SPAM).`;

export async function draftEmail(lead: Lead): Promise<EmailDraft> {
  if (!lead.diagnosis) throw new Error("Research the lead first.");
  return ask({
    system: SYSTEM,
    schema: DraftSchema,
    effort: "medium",
    prompt: `Business: ${lead.name} (${lead.industry}) in ${[lead.city, lead.state].filter(Boolean).join(", ")}
Contact name: ${lead.contactName || "unknown, open with 'Hi there' or the business name"}
Sender: ${config.agency.senderName || "the founder"}, ${config.agency.senderTitle} at ${config.agency.name}

<diagnosis>
${JSON.stringify(lead.diagnosis, null, 2)}
</diagnosis>`,
  });
}

function footer(lead: Lead) {
  const a = config.agency;
  return [
    "",
    "—",
    `${a.senderName}`,
    `${a.senderTitle}, ${a.name}${a.website ? " · " + a.website : ""}${a.phone ? " · " + a.phone : ""}`,
    "",
    `${a.name} · ${a.postalAddress}`,
    `You're receiving this one-time note because ${lead.name}'s contact details are public on its website. ` +
      `Reply "unsubscribe" and you will never hear from us again.`,
  ].join("\n");
}

export function renderEmail(lead: Lead) {
  if (!lead.draft) throw new Error("No draft for this lead.");
  const url = previewUrl(lead) || "[preview link: set PREVIEW_BASE_URL]";
  const text = lead.draft.body.replaceAll("{{PREVIEW_URL}}", url) + "\n" + footer(lead);
  return { subject: lead.draft.subject, text };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const FOLLOW_UP_DAYS = 4;
const dueForFollowUp = (l: Lead) =>
  l.status === "sent" && !l.followUpSentAt && !!l.draft?.followUp && !!l.sentAt &&
  Date.now() - Date.parse(l.sentAt) > FOLLOW_UP_DAYS * 86400000;

/**
 * Sends approved emails (or, with followUps, one follow-up to leads that have not replied),
 * within the daily limit, with human-like spacing.
 */
export async function sendApproved({ dryRun, followUps = false }: { dryRun: boolean; followUps?: boolean }) {
  const db = load();
  const queue = db.leads.filter((l) => (followUps ? dueForFollowUp(l) : l.status === "approved"));
  if (!queue.length) return console.log(followUps ? "No follow-ups due." : "Nothing approved. Run `review` first.");
  if (!dryRun) requireSendConfig();

  const room = Math.max(0, config.dailySendLimit - sentToday(db));
  if (!room) return console.log(`Daily limit of ${config.dailySendLimit} reached. Try again tomorrow.`);

  const transport = dryRun ? null : nodemailer.createTransport({
    host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
    auth: { user: config.smtp.user, pass: config.smtp.pass },
  });

  for (const lead of queue.slice(0, room)) {
    if (!lead.email || isSuppressed(db, lead.email)) {
      touch(lead, { status: "skipped", error: "No email or on the do-not-contact list" });
      continue;
    }
    const first = renderEmail(lead);
    const subject = followUps ? `Re: ${first.subject}` : first.subject;
    const text = followUps ? `${lead.draft!.followUp.replaceAll("{{PREVIEW_URL}}", previewUrl(lead))}\n${footer(lead)}` : first.text;
    if (dryRun) {
      console.log(`\n── DRY RUN → ${lead.email}\nSubject: ${subject}\n\n${text}\n`);
      continue;
    }
    try {
      const info = await transport!.sendMail({
        from: `"${config.agency.senderName}" <${config.smtp.from}>`,
        to: lead.email,
        replyTo: config.smtp.replyTo || undefined,
        subject,
        text,
        ...(followUps && lead.messageId ? { inReplyTo: lead.messageId, references: [lead.messageId] } : {}),
        headers: { "List-Unsubscribe": `<mailto:${config.smtp.replyTo || config.smtp.from}?subject=unsubscribe>` },
      });
      touch(lead, followUps
        ? { followUpSentAt: new Date().toISOString(), error: undefined }
        : { status: "sent", sentAt: new Date().toISOString(), messageId: info.messageId, error: undefined });
      db.sendLog.push({ date: new Date().toLocaleDateString("en-CA"), leadId: lead.id, to: lead.email });
      save(db);
      console.log(`📨 Sent to ${lead.name} <${lead.email}>`);
    } catch (e) {
      touch(lead, { status: "failed", error: (e as Error).message });
      save(db);
      console.log(`✖ ${lead.name}: ${(e as Error).message}`);
    }
    const wait = config.minDelaySeconds + Math.random() * (config.maxDelaySeconds - config.minDelaySeconds);
    await sleep(wait * 1000);
  }
  save(db);
}
