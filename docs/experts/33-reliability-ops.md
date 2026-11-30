# 33 — Reliability & Ops for a zero-budget launch

Evidence comes from the repo on 2026-11-30, a local build (`scripts/build-vercel.mjs`) and the live `/api/health`. Line numbers refer to the working tree. Any number about a platform limit is marked **(verify)**, because these limits change often.

**Key facts.** Live `/api/health` returns `mock:true` and `cron:false`, and its `services` has no `ai`/`ai_models` keys. Those keys arrived in commit `032ece1`, which is already in `origin/main`. So **production is serving a build older than `main`**. The brief assumed no cron is registered, but one is: the build writes `crons:[{path:"/api/cron/reminders",schedule:"10 5 * * *"}]` into `config.json` (`build-vercel.mjs:55`). The health `cron` flag only checks `!!CRON_SECRET` (`index.ts:118`), so it says nothing about whether the cron is registered or has run. Live `/api/cron/reminders` returns 401, so every cron call is rejected before it does anything.

## 1. Top 12 defects (ranked)

| # | Defect + evidence | Fix |
|---|---|---|
| 1 | **You can't tell which commit is live.** Health has no SHA (`index.ts:106-123`), and the app footer and admin pages don't show one. | In `build-vercel.mjs` esbuild add `define:{__SHA__:JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA??"dev")}`, then health returns `version:__SHA__.slice(0,7)`. In Vite: `define:{__SHA__:…}` and show it in the footer and on the admin «حالة الربط» page. |
| 2 | **Deploys depend on dashboard clicks.** "Redeploy" rebuilds that deployment's own (old) commit. The `claude/*` branches never deploy (`vercel.json:9`), and the current branch is `claude/fervent-allen-oox5wg`. | Production Branch = `main`. Create a **Deploy Hook** for `main` (it always builds the branch HEAD) and bookmark it. Add a GitHub Action on push to `main`: poll `/api/health` for 10 min until `version == ${GITHUB_SHA::7}`, else fail (GitHub emails the failure). |
| 3 | **Production silently runs mock AI.** `isMockMode()` is true when no key is set (`engine.ts:47`), so real students get fake analyses with HTTP 200. | `if (process.env.VERCEL_ENV==="production" && isMockMode() && process.env.MOCK_AI!=="1") return res.status(503).json({error:"ai_unconfigured"})` before every AI call. |
| 4 | **Reminders are mostly dead on Hobby.** The cron runs once a day at 05:10 UTC. The daily email checks `c.hour===7` (`reminders.ts:142`), but 05:10Z is **08:10 Cairo in summer (DST)**, so it never sends from late April to late October. Weekly (Friday 19h) and lecture/exam reminders (45-min `LATE_WINDOW`, `:52`) can never be hit once a day. | Use a free external 15-min pinger: cron-job.org, or Supabase `pg_cron`+`pg_net` calling the endpoint with the Bearer secret. Set `CRON_SECRET` in Vercel. Optionally widen the daily gate to `c.hour>=7 && c.hour<10` (the key dedupes per date). |
| 5 | **Reminders can use up the whole email quota and block login codes.** The cron sends up to 400 emails per run (`index.ts:894`), but the free quota is 100/day (verify), shared with Supabase OTP. Broadcast is capped (`:715`); reminders are not. | Keep a per-day counter in Postgres (`email_log`) and stop reminders at `REMINDER_DAILY_MAX` (e.g. 50), sending exam → lecture → daily in that order. Better: send reminders through a second free provider (e.g. Brevo, verify limits) so OTP keeps Resend to itself. |
| 6 | **A timeout means the student pays and gets nothing.** The Gemini timeout is 270s per call (`ai-gemini.ts:36`), there are ≥2 sequential calls plus a schema retry, and the function is killed at `maxDuration:300` (`build-vercel.mjs:43`). A kill skips the `catch`, so the up-front charge is never refunded (`index.ts:163-172`). | Use one deadline per request: `AbortSignal.any([abort.signal, AbortSignal.timeout(280_000)])`, then refund on `aborted`. Better: save a job row, return 202, run the analysis in the background, and have the client poll. |
| 7 | **No retry on Gemini 429.** It is mapped straight to `rate_limited`→503 (`ai-gemini.ts:123`, `index.ts:143`), the same code as `busy`. The client has no timeout and no retry (`app/src/lib/api.ts:72-85`). | Server: retry once after `retryDelay` (cap 20s). Return **429 + `Retry-After`**. Client: auto-retry once with a countdown («بنحاول تاني خلال 20 ثانية»). |
| 8 | **Abuse and cost caps don't hold on serverless.** `guard.ts:13-51` keeps them in memory, so each instance starts fresh and the global 500/day ceiling isn't enforced. `acquire(ip,false)` limits paid students to 6 per IP per day, and Egyptian mobile carriers put many users behind one shared IP (CGNAT), so paid users hit the limit. | Move the global/day and concurrency counters into a Postgres RPC (as `consume_usage` already does). Pass `paid` from the profile. Key limits on user id, not IP. |
| 9 | **Supabase free pauses the project after ~7 idle days (verify), and has no downloadable backups (verify).** Today nothing keeps it awake (cron returns 401). | The 15-min pinger from #4 (once authorized) queries the DB and keeps it awake. Add a weekly GitHub Action: `pg_dump` → `gpg --symmetric` → private artifact (never store a plain dump; it holds student PII). |
| 10 | **No alerting.** Hobby log retention is short (verify), and errors only go to `console.error`. | UptimeRobot free on `/api/health` (alert if `mock:true` via keyword). Turn on cron-job.org failure emails. Optionally use Sentry free. |
| 11 | **The memory setting may not match Hobby.** `memory:1769` (`build-vercel.mjs:43`), and Hobby's allowed memory/CPU is limited (verify). Larger memory burns the GB-hour quota faster. | Use `memory:1024` unless it is measured to be needed. Read `maxDuration` from env so Pro can raise it. |
| 12 | **Hobby is for non-commercial use (verify the ToS)**, but Tawaqqa sells subscriptions. Three projects on one repo tripled the deploys counted against the Hobby daily deploy limit (verify, ~100/day). | Keep exactly one project. Plan to move to Pro ($20/mo, verify) **before** charging the first student. |

The upload path is fine: the browser uploads to Supabase Storage (`api.ts:56-70`), and the API only receives a 200 KB JSON list of file references, so the ~4.5 MB Vercel body limit doesn't apply. Files are deleted after the analysis (`cloud.ts:228`). Cold starts are acceptable (3 MB bundle).

## 2. Deploy you can trust (خطوات للمالك)

1. **اعمل كل التغييرات على `main` بس.** أي فرع اسمه `claude/...` مش بيتنشر خالص.
2. **في Vercel ← Settings ← Git:** اتأكد إن Production Branch = `main`، وإن فيه مشروع واحد بس مربوط بالـ repo.
3. **متدوسش "Redeploy" على نشر قديم.** استخدم رابط الـ **Deploy Hook** المحفوظ عندك (Settings ← Git ← Deploy Hooks)، لأنه بينشر آخر commit على `main`.
4. **بعد النشر بدقيقتين:** افتح `tawaqqa.gaddedhaeg.com/api/health` وقارن `version` بآخر commit على GitHub. لازم يكونوا نفس الرقم، ولازم `mock:false` و`cron:true`.
5. **لو Vercel كتب "rate limited":** استنى للمعاد اللي كاتبه، واضغط الـ Deploy Hook مرة واحدة بس.
6. **مرة في الأسبوع:** بص على إيميلات UptimeRobot وcron-job.org. لو مفيش ولا إيميل، يبقى الدنيا تمام.

## 3. Free-tier capacity math

Assumptions per active student per day: 1 analysis (2 "smart" Gemini calls, ~90 s wall time), 8 tutor messages, 0.2 email sign-ins, 1 daily reminder email if opted in, 0.5 MB DB rows and 5 MB of transient uploads per term.

| Service | Free limit (verify all) | Breaks at | Cheapest upgrade |
|---|---|---|---|
| Vercel Hobby | ~360 GB-h memory, 1M invocations/mo; commercial use barred | 90 s × 1.77 GB ≈ 0.044 GB-h per analysis → **~270 analyses/day ≈ 270 students** (~450 at 1 GB) | Pro $20/mo (also fixes the ToS issue and allows 15-min crons) |
| Supabase Free | 500 MB DB, 1 GB storage, 5 GB egress, pauses when idle | DB: **~1,000 students/term**; storage is safe because uploads are deleted | Pro $25/mo (adds backups, no pausing) |
| Resend Free | 100/day, 3,000/mo | OTP only: ~500 students; **with daily reminders: ~60–80 students** | Second free provider for reminders; then Resend Pro $20/mo (50k/mo) |
| Gemini free | Per-model RPM/RPD shown in AI Studio → Rate limits | If the smart model allows ~100 RPD: **~50 analyses/day ≈ 50 students**; RPM bursts give 429s at exam peaks. Free-tier prompts may be used to train Google models, which is a privacy risk for student files | Enable billing (Tier 1, pay as you go) with the `GLOBAL_ANALYSES_PER_DAY` cap made durable (#8) |

**The first limit to break is Gemini (~50 students), then email (~70), then Vercel (~270).** Set alerts on those three first.
