import fs from "node:fs";
import { z } from "zod";
import { ask } from "./claude.js";
import { load, save, upsertLead } from "./store.js";

const Found = z.object({
  businesses: z.array(
    z.object({
      name: z.string(),
      website: z.string().describe("Homepage URL exactly as found"),
      industry: z.string(),
      city: z.string(),
      state: z.string().describe("Two-letter US state code"),
      email: z.string().describe("Public business email shown on their site or listing, or empty string"),
      contactName: z.string().describe("Owner or manager name if publicly listed, else empty string"),
      phone: z.string(),
      whyGoodFit: z.string().describe("One sentence: the visible sign this business needs a rebuild"),
    }),
  ),
});

const SYSTEM = `You are the prospecting researcher for a US agency that rebuilds and runs the digital
side of small and mid-size businesses (website, brand, booking, marketing, automation).

Find REAL, currently operating independent businesses using web search. Rules:
- Only include a business when you saw its own website in the search results. Never invent URLs.
- Only include an email if it is publicly published by the business (website, contact page, listing).
  Never guess patterns like info@ or firstname@. Leave it empty if you did not see it.
- Prefer owner-led businesses (not national chains or franchises, not marketplaces or directories).
- Prefer businesses showing signs of an outdated or weak platform: old design, no online booking,
  not mobile friendly, old copyright year, few reviews answered, no clear call to action.
- Skip government, schools, hospitals and large corporations.`;

export async function discover(industry: string, location: string, count: number) {
  console.log(`🔎 Searching for ${count} ${industry} businesses in ${location}...`);
  const out = await ask({
    system: SYSTEM,
    prompt: `Find ${count} ${industry} businesses in ${location}, United States, that would benefit from a website and operations rebuild.`,
    schema: Found,
    webSearch: true,
    effort: "medium",
  });
  const db = load();
  let added = 0;
  for (const b of out.businesses) {
    const lead = upsertLead(db, { ...b, source: `search: ${industry} / ${location}`, notes: b.whyGoodFit });
    if (lead) {
      added++;
      console.log(`  + ${lead.name}  ${lead.website}${lead.email ? "  ✉ " + lead.email : ""}`);
    }
  }
  save(db);
  console.log(`✅ ${added} new leads added (${out.businesses.length - added} duplicates or suppressed skipped).`);
}

/** Import a CSV with a header row. Recognised columns: name, website, email, industry, city, state, contact, phone. */
export function importCsv(file: string) {
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  const [head, ...body] = rows;
  if (!head) throw new Error("Empty CSV");
  const idx = (k: string) => head.findIndex((h) => h.trim().toLowerCase().startsWith(k));
  const col = (r: string[], k: string) => (idx(k) >= 0 ? (r[idx(k)] ?? "").trim() : "");
  const db = load();
  let added = 0;
  for (const r of body) {
    const name = col(r, "name") || col(r, "company");
    const website = col(r, "website") || col(r, "url");
    if (!name || !website) continue;
    const lead = upsertLead(db, {
      name,
      website,
      email: col(r, "email"),
      industry: col(r, "industry"),
      city: col(r, "city"),
      state: col(r, "state"),
      contactName: col(r, "contact"),
      phone: col(r, "phone"),
      source: `csv: ${file}`,
    });
    if (lead) added++;
  }
  save(db);
  console.log(`✅ Imported ${added} leads from ${file}.`);
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
