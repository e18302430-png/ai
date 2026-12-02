# Academic agent + WhatsApp — phase 1 report

Baseline before this work: commit `8eb7f24` on `main` (live). Roll back = redeploy that commit + run `supabase/migrations/0014_down.sql`.

## Architecture (discovered → final)
- **Discovered:** React 19 + Vite app, Express (TS, ESM) bundled to one Vercel function, Supabase (Postgres + Auth + Storage), Gemini via `server/src/ai-gemini.ts`, quotas in Postgres (`consume`/`refund`), tutor history kept only in the browser's sessionStorage, no vector store, no background workers (Vercel Hobby).
- **Final (phase 1):** one orchestrator `server/src/agent/orchestrator.ts → academicTurn()` used by **both** the website tutor (`POST /api/tutor`, cloud mode) and WhatsApp. It owns: exam-blackout guard, per-student rate limit, shared quota (tutor → tutor_daily), course resolution (explicit → only course → subject named in the text → ask), grounded answer (`tutorAnswer` over the analysis), and conversation history in Postgres.
- Channel adapters: website (`/api/tutor`, `/api/conversation`), WhatsApp (`/api/whatsapp/webhook` + `agent/whatsapp.ts` + `agent/waHandler.ts`).

## WAHA adapter (no Meta)
- The active student-facing transport is now WAHA; Meta Cloud API is not required for this path.
- Inbound route: `POST /api/whatsapp/waha/webhook`. It accepts WAHA `message` events, verifies `X-Webhook-Hmac` using HMAC-SHA512 over the exact raw request body, ignores self-sent and group messages, and deduplicates through the existing `whatsapp_events` table.
- Outbound: WAHA `POST /api/sendText` with `X-Api-Key`; interactive course choices are rendered as numbered text so they work across WAHA engines.
- Both directions use the existing `handleInbound → academicTurn()` pipeline. Student linking, active analysis, shared conversation history, quotas, exam blackout, and opt-out remain the same.
- Server-only environment variables: `WAHA_BASE_URL` (e.g. `https://waha.example.com`), `WAHA_API_KEY`, `WAHA_WEBHOOK_SECRET` (same HMAC key configured in the WAHA webhook), optional `WAHA_SESSION=default`, optional `WAHA_PUBLIC_NUMBER`.
- Configure the WAHA session webhook for event `message` at `https://YOUR_APP/api/whatsapp/waha/webhook` with webhook HMAC key = `WAHA_WEBHOOK_SECRET`. Keep the WAHA API private, require its API key, and use HTTPS between WAHA and the app.
- Example WAHA session webhook configuration (send to WAHA `POST /api/sessions/`; use the same key value as the app secret):
  ```json
  {
    "name": "default",
    "config": {
      "webhooks": [{
        "url": "https://YOUR_APP/api/whatsapp/waha/webhook",
        "events": ["message"],
        "hmac": { "key": "YOUR_WAHA_WEBHOOK_SECRET" }
      }]
    }
  }
  ```
- Website linking still uses the one-time `TQ-xxxxxx` code; the displayed WhatsApp link uses `WAHA_PUBLIC_NUMBER`.
- WAHA is an unofficial WhatsApp Web automation bridge, not an official Meta API. It may disconnect or trigger WhatsApp account restrictions; use a dedicated number, not the user's primary number. A real live delivery test requires a running WAHA instance, a paired WhatsApp session, and the environment variables above.

## Status
| Item | Status |
|---|---|
| Shared orchestrator (website + WhatsApp, same guards/quota/history) | IMPLEMENTED · TESTED (unit, demo AI) |
| Conversation history in Postgres, shown on the website incl. WhatsApp messages, delete control | IMPLEMENTED · TESTED (unit/local) · needs SQL 0014 live |
| WhatsApp webhook: GET handshake, HMAC-SHA256 signature on raw body, dedup by message id, statuses | IMPLEMENTED · TESTED (unit with signed fixtures + Postgres constraint test) |
| Linking: student sends a one-time code (10 min, single use, hashed) from their phone; phone unique per account; unlink | IMPLEMENTED · TESTED (unit + Postgres) |
| Course choice on WhatsApp (buttons ≤3, list ≤10), «مواد», «مساعدة», opt-out «إيقاف» / opt-in «ابدأ» | IMPLEMENTED · TESTED (unit) |
| Admin «💬 واتساب» tab: env flags (no secrets), linked count, 24h in/out/failed, recent errors | IMPLEMENTED |
| Health: `schema` (app_meta marker) + `last_ai` (last real Gemini call outcome) | IMPLEMENTED |
| WAHA live delivery end-to-end | CODED · WAITING FOR WAHA HOST, PAIRED SESSION, AND SECRETS |
| Coexistence with the existing WhatsApp Business app number | NOT VERIFIED — Meta offers it through Embedded Signup run by a Tech Provider / Solution Partner; see below |
| Media on WhatsApp (images, PDFs, voice notes) | NOT YET IMPLEMENTED (bot answers honestly and points to the website) |
| Proactive WhatsApp messages (outside the 24h window) | NOT YET IMPLEMENTED — needs approved templates; proactive reminders stay on email |
| RAG over document chunks with page citations (pgvector) | NOT YET IMPLEMENTED (phase 2) |
| DOCX/PPTX ingestion, malware scanning | NOT YET IMPLEMENTED |

## Why linking works this way
Meta only allows free-form messages inside the 24-hour window that the **user** opens. Sending an OTP *to* the student would need an approved authentication template. Instead the website shows `TQ-123456` and the student sends it **from** their WhatsApp: that proves they own the number, opens the 24h window, and needs no template. `profiles.whatsapp` (typed by the student) is never used for identity.

## Legacy Meta Cloud API setup (inactive for the WAHA deployment)
1. developers.facebook.com → **Create app** → type **Business** → add product **WhatsApp**.
2. In WhatsApp → API Setup: note **Phone number ID** and **WhatsApp Business Account ID**. Start with Meta's free **test number** to try everything without touching the real number.
3. Create a **System User** in Business Settings with a **permanent access token** (permissions `whatsapp_business_messaging`, `whatsapp_business_management`).
4. App settings → Basic → **App secret**.
5. Vercel → `ai-ggrq` → Environment Variables (never in chat or git):
   `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (any long random string you invent), `WHATSAPP_PUBLIC_NUMBER` (digits, e.g. 2010…), optional `WHATSAPP_API_VERSION`.
6. WhatsApp → Configuration → Webhook: URL `https://tawaqqa.gaddedhaeg.com/api/whatsapp/webhook`, verify token = the same `WHATSAPP_VERIFY_TOKEN`, subscribe to **messages**.
7. Redeploy, open Admin → 💬 واتساب: all rows ✓.

### The existing WhatsApp Business number (Coexistence)
Meta supports using a number that stays in the WhatsApp Business **app** *and* on Cloud API ("Coexistence"), onboarded through **Embedded Signup** run by a **Tech Provider / Solution Partner**; the number is not re-registered and app messages stay free while API messages are billed at Cloud API rates. Options: (a) become a Tech Provider (Meta review), or (b) onboard through a BSP that supports Coexistence. **Do not** delete or re-register the existing number without deciding this first. Until then, use the test number or a second number.

## Tests
`server`: 88 unit tests (signature, payloads, linking, dedup, opt-out, course choice, phone theft, local orchestrator) — mocks/fakes, **not** proof of live Meta/Gemini behaviour. Postgres: unique phone and duplicate event id enforced by constraints (verified on local Postgres 16).
