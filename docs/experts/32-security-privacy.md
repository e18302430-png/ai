# 32 — Security & Privacy Audit (AppSec + privacy counsel lens)

Code reading of `server/src`, `app/src/lib`, `supabase/migrations` + `ALL_MIGRATIONS.sql` (identical trigger/RLS). "Confirmed" = traced in code. Legal points: **verify with counsel**. **No critical findings**; four highs.

## 1. Findings (ranked)

| # | Sev | Title / location | Exploit scenario | Fix |
|---|---|---|---|---|
| 1 | **High** (confirmed) | Admin escalation via editable `profiles.email` — `0010_manage_admins.sql:15`, `0001_init.sql:61`, trigger `0011:13-22` | The trigger does not freeze `email`. A student sets their `profiles.email` to a teacher's address the owner plans to promote; `set_admin` matches `profiles.email … limit 1` and promotes the attacker. Also redirects all platform email to arbitrary inboxes. | `set_admin`: look up `auth.users.email`. Replace the trigger blacklist with column grants: `revoke update on profiles from authenticated; grant update (<onboarding/prefs columns only>) …`. |
| 2 | **High** (flag confirmed) | Unlimited "24h provisional access" — `0003:57-66` | `provisional_used` is student-writable: reset to false, insert a pending `payments` row (receipt optional) → 24h paid access again, forever. (If `auth.role()` stays `authenticated` inside the definer trigger, `protect_profile_fields` reverts the grant and the feature is simply broken — fix both together.) | Column grants (#1); make trusted definer functions set a transaction-local flag (`set_config('app.trusted','1',true)`) that the guard trigger honours — test in staging. One grant per user by `payments` count; require `receipt_path`. |
| 3 | **High** (confirmed) | Login outage by draining shared email quota — `0002:85` (unbounded `lectures`/`exams`), `reminders.ts:100-155` (no per-user cap), `index.ts:894`; OTP sent client-side | One account inserts 300 lectures/exams via RLS → the 15-min cron sends 300 mails; or a bot hits `/auth/v1/otp`. Resend free = 100/day shared with OTP → nobody can sign in. Even unattacked, the 07:00 daily email to >100 students exhausts it. | Separate key/domain (or paid plan) for auth vs reminders; cap reminders per user/day and rows per user; Supabase CAPTCHA (Turnstile) on OTP; tune Supabase auth email rate limits (verify defaults). |
| 4 | **High** (confirmed) | AI cost / Sybil abuse; limits are per-instance — `guard.ts:21-29,78`, `index.ts:156` | Limiters live in process memory; each Vercel cold instance starts at zero, so per-IP/global caps barely apply. Accounts are free (any email + unverified, non-unique WhatsApp) → scripted trial farming exhausts Gemini free-tier quota for everyone. | Postgres-backed IP/day + global/day counters; CAPTCHA at signup; unique OTP-verified WhatsApp before AI use; PDF page cap. |
| 5 | Med (confirmed) | Device limit bypassed by omitting header — `cloud.ts:50`, `index.ts:68-92` | No/invalid `x-device-id` → `touchDevice` returns `"ok"`, nothing recorded. The JWT still reads analyses directly from Supabase. | Reject missing device in cloud mode; treat as deterrent (§3). |
| 6 | Med (confirmed) | Service-role delete of arbitrary `uploads` objects — `index.ts:517-523` | `/api/lecture`'s `finally` calls `removeUploads` even after `fetchUploads` threw `forbidden_path` → any path (other users' files, `cache/podcast/*`) deleted. Random UUIDs in paths limit reach. | Only remove paths starting with `${who.id}/`, as other routes do. |
| 7 | Med (confirmed) | Orphaned student files — `api.ts:56-68` | Uploads never analysed (tab closed, early 4xx), receipts and rejected bank files are kept forever. | Nightly purge job (schedule in §2). |
| 8 | Med (confirmed) | Login CSRF via `token_hash` — `supabase.ts:62-72` | A WhatsApp link with the attacker's `token_hash` silently signs the victim into the attacker's account; victim uploads notes/phone there. | Never replace an existing session silently; consume only when a "code sent" flag exists in `sessionStorage`; show "signed in as …" afterwards. |
| 9 | Med (confirmed) | Admin = email OTP only (0009 dropped aal2); `requireAdmin` ignores `status` | Compromised admin mailbox = every minor's name, phone, IP, receipt. | Require TOTP (aal2) in `is_admin()`; admin audit log. |
| 10 | Low | Bundle | `.or()` search strips `%,()*` but not `"`/`\` (`cloud.ts:87`, admin-only); declared mimetype never sniffed; no CSP/`nosniff`/`frame-ancestors`; `appUrlOf` falls back to `Host`; student-editable `analyses.result` feeds public challenge pages. | Parameterised RPC; magic-byte check; headers in `vercel.json`; require `APP_URL`. |

Checked OK: all AI routes call `identify`; `loadAnalysis` filters `user_id` (no IDOR); `fetchUploads` enforces `<uid>/`; bank serves only `approved`; challenge answers stay server-side; HMAC unsubscribe; escaped email HTML; Bearer-only API (no classic CSRF); no secrets in bundle. Prompt injection: prompts mark uploads/hints as data; blast radius is the uploader's own account, except challenge/bank content shown to others.

## 2. Privacy / compliance (minors + free AI tier)

- **Published privacy text is false.** `privacy.html` and `i18n.ts:156` say: Anthropic, results only on phone, "no account/phone/email", "IP not stored", age 16+. Reality: Gemini, Supabase accounts, mandatory WhatsApp, IP+UA kept indefinitely in `activity`/`user_devices`, copy fingerprint, watermark, Resend, Azure TTS. Rewrite before launch — top PDPL 151/2020 transparency risk (verify with counsel).
- **Gemini free tier + under-18s.** Unpaid-tier terms reportedly allow human review/product improvement on inputs, and Gemini API terms carry age restrictions — verify current terms. Move to a paid (billing) tier before onboarding Thanaweya; meanwhile state "processed by Google" on the upload screen.
- **Guardian consent** is a self-ticked box (`Onboarding.tsx:94`). Store `consent_version`/`consented_at`; confirm via guardian link. Children's data likely "sensitive" under PDPL (verify).
- **Cross-border transfer** (Supabase/Vercel/Google): PDPC licence/registration and DPO likely required (verify).
- **No erasure.** "امسح كل بياناتي" (`store.ts:78`) deletes only `analyses`. Add self-service account deletion (auth user + Storage prefixes).
- **Retention:** uploads 24h; rejected bank files 30d; receipts 12 months after review; activity/IP 90d; devices 60d; inactive accounts 24 months.
- **Watermark shows name + last 4 phone digits** in screenshots circulating among minors → use an opaque code. **Disclose the fingerprint** in policy/settings.

## 3. Anti-sharing / anti-leak — honest assessment

The device limit is a nudge (#5; IDs are client-chosen). The zero-width fingerprint dies on retyping, screenshots, OCR and "clean text" tools, breaks honest pastes, and is **encoded client-side, so anyone can forge another student's mark** (the watermark reveals 6 of its 8 hex chars). Never use it as sole evidence for suspension. Value: deterring casual sharing only.

Improvements:
1. **Session cap with owner alert:** a new login beyond the limit revokes the oldest session (verify Supabase API) and emails the owner — owners police their own accounts.
2. **Server-signed marks:** HMAC(user, doc) codes embedded server-side in exports/PDFs; skip clipboard injection for short or formula copies; traces report "verified" vs "unverified".
3. **Account-bound value:** personal SRS, progress and tutor history don't transfer; rate-limit bulk copying and route `parallel_use` to human review, not auto-blocks.
