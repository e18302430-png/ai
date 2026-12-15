// Builds the platform with Vercel's Build Output API v3:
//   .vercel/output/static            ← the web app (app/dist)
//   .vercel/output/functions/api/index.func ← the Express API bundled with esbuild
// Vercel uses .vercel/output automatically when the build command produces it.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// --out <dir> (relative to the current directory) lets a vercel.json at the repo root build this
// project without setting Vercel's "Root Directory" to tawaqqa.
const outArg = process.argv.indexOf("--out");
const out = outArg > 0 ? path.resolve(process.cwd(), process.argv[outArg + 1]) : path.join(root, ".vercel/output");
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit", env: process.env });

fs.rmSync(out, { recursive: true, force: true });

// 1) Web app
run("npm run build", path.join(root, "app"));
fs.cpSync(path.join(root, "app/dist"), path.join(out, "static"), { recursive: true });

function gitSha() {
  try {
    return execSync("git rev-parse HEAD", { cwd: root }).toString().trim();
  } catch {
    return "unknown";
  }
}

// 2) API function
const fn = path.join(out, "functions/api/index.func");
fs.mkdirSync(fn, { recursive: true });
const { build } = await import(path.join(root, "server/node_modules/esbuild/lib/main.js"));
await build({
  entryPoints: [path.join(root, "server/src/vercel.ts")],
  outfile: path.join(fn, "index.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  minify: true,
  sourcemap: false,
  legalComments: "none",
  // CommonJS deps (express, multer) call require(); give ESM a real require.
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  absWorkingDir: path.join(root, "server"),
  // Bake the commit into the bundle so /api/health always says which version is live.
  define: { "process.env.BUILD_SHA": JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA || gitSha()) },
});
// Run the API next to the database: Supabase is in Frankfurt (eu-central-1), and the function used to run in
// Washington (iad1), so every query crossed the Atlantic (~90 ms each, several per request). fra1 is also closer
// to students in Egypt. FUNCTION_REGION=<id> picks another region; FUNCTION_REGION=off → Vercel's default again.
function regions() {
  const r = (process.env.FUNCTION_REGION ?? "fra1").trim();
  return r && r !== "off" ? { regions: [r] } : {};
}
fs.writeFileSync(
  path.join(fn, ".vc-config.json"),
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 300, memory: 1769, ...regions() }, null, 2),
);
fs.writeFileSync(path.join(fn, "package.json"), JSON.stringify({ type: "module" }));

// 3) Routing: assets cached forever, files first, /api/* → function, everything else → SPA.
fs.writeFileSync(
  path.join(out, "config.json"),
  JSON.stringify(
    {
      version: 3,
      // Email reminders: Vercel calls this every 15 min with "Authorization: Bearer $CRON_SECRET".
      // Hobby (free) allows one cron run per day — deploys with a more frequent schedule FAIL.
      // Daily 05:10 UTC (≈ 7–8 AM Cairo) covers the daily/weekly emails; the 15-minute lecture/exam
      // reminders come from a free external pinger (cron-job.org, see DEPLOY.md) or set
      // VERCEL_PRO=1 once on Vercel Pro to run it here every 15 minutes.
      crons: [{ path: "/api/cron/reminders", schedule: process.env.VERCEL_PRO === "1" ? "*/15 * * * *" : "10 5 * * *" }],
      routes: [
        { src: "^/assets/(.*)$", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
        { src: "^/(.*)$", headers: { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY", "permissions-policy": "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=()" }, continue: true },
        { src: "^/(index\\.html)?$", headers: { "cache-control": "no-cache, must-revalidate" }, continue: true },
        // «📲 نزّل التطبيق»: the service worker and manifest are always fresh (a stale worker would pin old code).
        { src: "^/(sw\\.js|manifest\\.webmanifest)$", headers: { "cache-control": "no-cache, must-revalidate" }, continue: true },
        { src: "^/manifest\\.webmanifest$", headers: { "content-type": "application/manifest+json; charset=utf-8" }, continue: true },
        { handle: "filesystem" },
        { src: "^/api/(.*)$", dest: "/api/index" },
        // The page itself is never cached: after a deploy every visit gets the new file names at once.
        { src: "^/(.*)$", dest: "/index.html", headers: { "cache-control": "no-cache, must-revalidate" } },
      ],
    },
    null,
    2,
  ),
);
console.log("✓ .vercel/output ready");
