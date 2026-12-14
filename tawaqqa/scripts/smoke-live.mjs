// Read-only smoke test of the live site (or any URL): `node scripts/smoke-live.mjs [baseUrl]`.
// Checks health, the public SEO files, the share-preview tags, and that the landing renders with no console errors.
// It never signs in and never writes anything. Playwright is optional: without it only the HTTP checks run.
const base = (process.argv[2] || "https://tawaqqa.gaddedhaeg.com").replace(/\/$/, "");
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? "✓" : "✗"} ${msg}`); if (!cond) failed++; };

const get = async (p) => { const r = await fetch(base + p, { redirect: "follow" }); return { r, ct: r.headers.get("content-type") || "", body: await r.text() }; };

const h = await get("/api/health");
ok(h.r.ok && /json/.test(h.ct), `/api/health → ${h.r.status} ${h.ct}`);
for (const [p, type] of [["/robots.txt", /text\/plain/], ["/sitemap.xml", /xml/], ["/llms.txt", /text\/plain/]]) {
  const x = await get(p);
  ok(x.r.ok && type.test(x.ct) && !/<html/i.test(x.body), `${p} → ${x.r.status} ${x.ct}`);
}
const og = await fetch(base + "/og.png");
ok(og.ok && /image\/png/.test(og.headers.get("content-type") || ""), `/og.png → ${og.status}`);
const home = await get("/");
for (const tag of ['property="og:image"', 'name="description"', 'rel="canonical"', 'name="twitter:card"']) ok(home.body.includes(tag), `index.html has ${tag}`);
ok(/camera=\(self\)/.test(home.r.headers.get("permissions-policy") || ""), "permissions-policy keeps camera/mic for the app");

let pw = null;
try { pw = await import("playwright"); } catch { try { pw = (await import("node:module")).createRequire(import.meta.url)("playwright"); } catch { /* not installed */ } }
if (!pw) { console.log("· playwright not installed: skipping the browser check"); }
if (pw) {
  const b = await pw.chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Google One Tap (FedCM) talks to google.com; a sandbox without that host logs these, which is not a site bug.
  const external = /FedCM|well-known file|accounts\.google|gsi\/client/i;
  page.on("console", (m) => { if (m.type() === "error" && !external.test(m.text())) errors.push(m.text()); });
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  ok(await page.locator("h1").first().isVisible(), "landing headline is visible on a phone");
  ok(errors.length === 0, `no console errors${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);
  await b.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
