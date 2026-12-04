import * as cheerio from "cheerio";
import { z } from "zod";
import { ask } from "./claude.js";
import type { Audit, Diagnosis, Lead } from "./store.js";

const UA = "Mozilla/5.0 (compatible; POWER-SiteAudit/1.0)";
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /\(?\b\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g;
const JUNK_EMAIL = /\.(png|jpe?g|gif|webp|svg)$|example\.|sentry|wixpress|godaddy|domain\.com/i;

async function get(url: string) {
  const t0 = Date.now();
  const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
  const html = await res.text();
  return { res, html, ms: Date.now() - t0 };
}

const uniq = <T>(a: T[]) => [...new Set(a)];

export async function auditSite(website: string): Promise<Audit> {
  const empty: Audit = {
    fetchedUrl: website, ok: false, https: website.startsWith("https"), loadMs: 0, htmlKb: 0, title: "",
    metaDescription: "", hasViewport: false, h1: [], headings: [], hasForm: false, hasBooking: false,
    hasChat: false, clickablePhone: false, phones: [], emails: [], socials: [], imagesMissingAlt: 0,
    imageCount: 0, tech: [], navLinks: [], colors: [], text: "",
  };
  let page;
  try {
    page = await get(website);
  } catch (e) {
    return { ...empty, error: `Site did not load: ${(e as Error).message}` };
  }
  const { res, html, ms } = page;
  const $ = cheerio.load(html);
  const finalUrl = res.url || website;

  // Also read the contact page: that is where most public emails live.
  let contactHtml = "";
  const contactHref = $("a[href]").map((_, a) => $(a).attr("href") ?? "").get().find((h) => /contact/i.test(h));
  if (contactHref) {
    try { contactHtml = (await get(new URL(contactHref, finalUrl).href)).html; } catch { /* optional */ }
  }

  const all = html + contactHtml;
  const lower = all.toLowerCase();
  const mailtos = cheerio.load(all)("a[href^='mailto:']").map((_, a) => (a.attribs.href ?? "").slice(7).split("?")[0]).get();
  const emails = uniq([...mailtos, ...(all.match(EMAIL_RE) ?? [])].map((e) => e.toLowerCase())).filter((e) => !JUNK_EMAIL.test(e));

  $("script,style,noscript,svg").remove();
  $("p,div,li,a,span,td,th,br,h1,h2,h3,h4,h5,h6,section,header,footer,nav,button,label").after(" ");
  const text = $("body").text().replace(/\s+/g, " ").trim();
  const years = [...text.matchAll(/(?:©|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => Number(m[1]));

  const tech = [
    [/wp-content|wordpress/, "WordPress"], [/wix\.com|wixstatic/, "Wix"], [/squarespace/, "Squarespace"],
    [/shopify/, "Shopify"], [/godaddy|websitebuilder/, "GoDaddy Builder"], [/weebly/, "Weebly"],
    [/jquery/, "jQuery"], [/googletagmanager|gtag\(/, "Google Analytics/GTM"], [/fbq\(|facebook\.net/, "Meta Pixel"],
    [/elementor/, "Elementor"], [/webflow/, "Webflow"], [/__next|_next\//, "Next.js"],
  ].flatMap(([re, name]) => ((re as RegExp).test(lower) ? [name as string] : []));

  return {
    fetchedUrl: finalUrl,
    ok: res.ok,
    error: res.ok ? undefined : `HTTP ${res.status}`,
    https: finalUrl.startsWith("https://"),
    loadMs: ms,
    htmlKb: Math.round(html.length / 1024),
    title: $("title").first().text().trim(),
    metaDescription: $("meta[name='description']").attr("content")?.trim() ?? "",
    hasViewport: $("meta[name='viewport']").length > 0,
    h1: $("h1").map((_, h) => $(h).text().trim()).get().filter(Boolean).slice(0, 5),
    headings: $("h2,h3").map((_, h) => $(h).text().trim()).get().filter(Boolean).slice(0, 25),
    copyrightYear: years.length ? Math.max(...years) : undefined,
    hasForm: $("form").length > 0,
    hasBooking: /calendly|acuity|booksy|vagaro|square\s?appointments|zocdoc|opentable|resy|book (now|online|an appointment)|schedule (now|online)/i.test(all),
    hasChat: /intercom|drift|tawk|livechat|crisp\.chat|hubspot.*chat|zendesk/i.test(lower),
    clickablePhone: /href=["']tel:/i.test(all),
    phones: uniq(text.match(PHONE_RE) ?? []).slice(0, 3),
    emails: emails.slice(0, 5),
    socials: uniq($("a[href]").map((_, a) => $(a).attr("href") ?? "").get()
      .filter((h) => /facebook|instagram|linkedin|tiktok|youtube|x\.com|twitter|yelp|google\.com\/maps/i.test(h))).slice(0, 8),
    imagesMissingAlt: $("img:not([alt]), img[alt='']").length,
    imageCount: $("img").length,
    tech,
    navLinks: uniq($("nav a, header a").map((_, a) => $(a).text().trim()).get().filter((t) => t && t.length < 30)).slice(0, 12),
    colors: uniq((html.match(/#[0-9a-f]{6}\b/gi) ?? []).map((c) => c.toLowerCase())).slice(0, 8),
    logoUrl: (() => {
      const src = $("img[src*='logo' i], img[alt*='logo' i], header img").first().attr("src");
      try { return src ? new URL(src, finalUrl).href : undefined; } catch { return undefined; }
    })(),
    text: text.slice(0, 12000),
  };
}

const DiagnosisSchema = z.object({
  summary: z.string().describe("Two sentences on what the business does and who it serves"),
  services: z.array(z.string()).describe("Their actual services/products, from the site"),
  audience: z.string(),
  problems: z.array(z.object({
    issue: z.string(),
    evidence: z.string().describe("The specific thing observed on their site that proves it"),
    impact: z.string().describe("What it costs them in plain business terms"),
    severity: z.enum(["high", "medium", "low"]),
  })).describe("3 to 6 problems, most costly first"),
  whatTheyWant: z.array(z.string()).describe("What the owner most likely wants improved, in the owner's own words"),
  recommendedOffer: z.string().describe("The one service package to lead with and why"),
  quickWins: z.array(z.string()).describe("3 improvements visible within a week"),
  opportunityScore: z.number().describe("0-100: how much this business would gain from a rebuild"),
  personalizationHooks: z.array(z.string()).describe("Specific true details to mention so the email is clearly written for them"),
});

const SYSTEM = `You are a senior conversion strategist at POWER, a US agency that rebuilds and then runs
websites, branding, booking, marketing and automation for owner-led businesses.

You receive a technical audit of a business's website plus its visible text. Diagnose the business
FIRST: understand what they sell, to whom, and what the owner is trying to achieve. Only then list
problems. Every problem must cite concrete evidence from the audit. Do not invent reviews, revenue,
traffic numbers or facts that are not in the data. If the site failed to load, that is the main finding.
Write like an operator talking to an owner: specific, respectful, no jargon.`;

export async function diagnose(lead: Lead, audit: Audit): Promise<Diagnosis> {
  const { text, ...signals } = audit;
  return ask({
    system: SYSTEM,
    schema: DiagnosisSchema,
    effort: "high",
    prompt: `Business: ${lead.name}
Industry: ${lead.industry || "unknown"}
Location: ${[lead.city, lead.state].filter(Boolean).join(", ") || "USA"}
Prospecting note: ${lead.notes || "none"}
Today: ${new Date().toDateString()}

<audit_signals>
${JSON.stringify(signals, null, 2)}
</audit_signals>

<site_text>
${text || "(no text captured)"}
</site_text>`,
  });
}
