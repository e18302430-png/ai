import fs from "node:fs";
import path from "node:path";
import { write } from "./claude.js";
import { config } from "./config.js";
import type { Lead } from "./store.js";

const SYSTEM = `You are the lead designer at POWER, a US agency that rebuilds business websites.
You produce a single, complete, production-quality HTML file: a redesigned homepage concept for a
real business, built from THEIR real content, so the owner instantly sees what their platform could be.

Design bar: looks like a $15k custom build from a top studio. Modern, confident, fast.
- Mobile-first, responsive down to 360px, accessible (contrast, focus states, alt text, 44px targets).
- Inline all CSS and JS. Google Fonts allowed. No other external requests except the business logo URL if given.
- No stock photos or hotlinked images: use rich CSS gradients, shapes and inline SVG illustration
  drawn for their industry instead.
- Structure: sticky header with a clear primary CTA, hero that states the outcome they sell,
  trust strip, services, how it works, why choose them, FAQ, strong contact/booking section, footer.
- Fix every problem listed in the diagnosis visibly (e.g. add online booking UI, click-to-call,
  clear CTA, modern copy, fast lightweight page).
- Interactive touches that feel premium: working booking/quote request form (front-end only,
  shows a success state), FAQ accordion, subtle scroll reveal (respect prefers-reduced-motion).
- Copy: use only facts present in the data (their name, services, city, phone, email, hours).
  Never invent reviews, awards, years in business, prices, ratings or client names.
  Where a real detail is missing, write copy that does not need it.
- Keep their brand recognisable: reuse their colours and logo if provided, refined.
Output ONLY the HTML document, starting with <!DOCTYPE html>. No markdown fences, no commentary.`;

export async function buildPreview(lead: Lead): Promise<string> {
  if (!lead.audit || !lead.diagnosis) throw new Error("Research the lead first.");
  const a = lead.audit, d = lead.diagnosis;
  let html = await write(
    SYSTEM,
    `Business: ${lead.name}
Website: ${lead.website}
Industry: ${lead.industry}
Location: ${[lead.city, lead.state].filter(Boolean).join(", ")}
Phone: ${lead.phone || a.phones[0] || "not listed"}
Email: ${lead.email || a.emails[0] || "not listed"}
Logo URL: ${a.logoUrl ?? "none"}
Current brand colours: ${a.colors.join(", ") || "unknown"}
Current navigation: ${a.navLinks.join(" | ")}
Current headings: ${[...a.h1, ...a.headings].join(" | ")}

<diagnosis>
${JSON.stringify(d, null, 2)}
</diagnosis>

<current_site_text>
${a.text.slice(0, 9000)}
</current_site_text>`,
  );
  html = html.replace(/^```(?:html)?\s*/i, "").replace(/```\s*$/, "").trim();
  if (!/^<!DOCTYPE html>/i.test(html)) throw new Error("Preview output was not an HTML document.");

  html = addPowerLayer(html, lead);
  const dir = path.join(config.previewDir, lead.id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "index.html");
  fs.writeFileSync(file, html);
  return file;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Adds the concept banner, noindex tag and the "what we changed" panel on every preview. */
function addPowerLayer(html: string, lead: Lead) {
  const d = lead.diagnosis!;
  const items = d.problems
    .map((p) => `<li><b>${esc(p.issue)}</b><span>Before: ${esc(p.evidence)}</span><span>Why it matters: ${esc(p.impact)}</span></li>`)
    .join("");
  const layer = `
<div id="pw-bar" role="note">
  <span>Concept redesign prepared by <b>${esc(config.agency.name)}</b> for ${esc(lead.name)}. Private preview, not the live website.</span>
  <button type="button" id="pw-open">What we fixed (${d.problems.length})</button>
</div>
<aside id="pw-panel" hidden>
  <button type="button" id="pw-close" aria-label="Close">×</button>
  <h2>What this concept fixes</h2>
  <ol>${items}</ol>
  <p class="pw-offer">${esc(d.recommendedOffer)}</p>
  ${config.agency.bookingLink ? `<a class="pw-cta" href="${esc(config.agency.bookingLink)}">Book a 15-minute walkthrough</a>` : ""}
</aside>
<style>
#pw-bar{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483646;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:#13242e;color:#fff;font:14px/1.4 system-ui,sans-serif;padding:10px 12px 10px 16px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.3)}
#pw-bar button,.pw-cta{background:#d6127e;color:#fff;border:0;border-radius:8px;padding:10px 14px;font:700 14px system-ui,sans-serif;cursor:pointer;text-decoration:none;display:inline-block}
#pw-panel{position:fixed;top:0;right:0;bottom:0;width:min(420px,100%);z-index:2147483647;background:#fff;color:#13242e;overflow:auto;padding:28px 24px;font:15px/1.5 system-ui,sans-serif;box-shadow:-10px 0 40px rgba(0,0,0,.25)}
#pw-panel h2{font-size:22px;margin:0 0 16px}#pw-panel ol{padding-left:20px}#pw-panel li{margin-bottom:14px}
#pw-panel li span{display:block;color:#4a5a62;font-size:14px}#pw-close{position:absolute;top:10px;right:12px;font-size:28px;background:none;border:0;cursor:pointer;color:#13242e}
.pw-offer{background:#f3f6f7;border-left:4px solid #d6127e;padding:12px;border-radius:6px}
</style>
<script>(()=>{const p=document.getElementById('pw-panel');document.getElementById('pw-open').onclick=()=>p.hidden=false;document.getElementById('pw-close').onclick=()=>p.hidden=true;})();</script>`;
  return html
    .replace(/<head([^>]*)>/i, `<head$1>\n<meta name="robots" content="noindex,nofollow">`)
    .replace(/<\/body>/i, `${layer}\n</body>`);
}

export const previewUrl = (lead: Lead) => (config.previewBaseUrl ? `${config.previewBaseUrl}/${lead.id}/` : "");
