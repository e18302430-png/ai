# TAWAQQA — Execution State

Updated after each phase of the «Cognitive OS» directive. Rule: nothing old is deleted; new behaviour sits behind a flag.

## Current phase: P0 (stability + first experience)

### Real audit (from expert reports 30, 31, 32)
- Signups ≫ first value: 239 sign-ups → 56 analyses (expert 30). 9 screens and 9 decisions before first value.
- Free AI quota runs out daily (Gemini 20/day/model); photos and scans used to need Gemini only.
- Email code was auto-sent when the email didn't work.
- Azhar sample papers: the PDF text layer is unreliable, so a page renderer is needed (expert 32). Azhar is out of scope this phase.

### Done (deployed = live on /api/health)
| Item | Commit | Status |
|---|---|---|
| Bac guide: one block, one button, official links | 3cee868, 69c67eb, 4153ee1 | deployed |
| First-run fixes: in-app escape, no promise intro, password "exists" path, one thing on empty Home | 1256e73 | deployed |
| Free vision brain (OpenRouter/NVIDIA/Groq/GitHub vision, shrink photos, scanned-PDF pages) | daa79e9 | deployed |
| Vision: one time budget per page (stuck model can't hang an upload) | 03f949f | deployed (a04531a, 14 Dec) |
| First question «إيه أكتر حاجة مضايقاك في المذاكرة دلوقتي؟», 8 choices, no AI on tap | 215ea2e | deployed (a04531a, 14 Dec) |
| Student complaint fixes (book PDF): «كتبك» list, same-file reuse, auto-resume, «اشرحلي الفصل خطوة خطوة», fuller summaries | f9292ca | deployed (a04531a, 14 Dec) |
| No endless spinner: request ceilings → «timeout» + «جرّب تاني»; lecture route rate-limited (10/h per student) | 3ebe692 | deployed (a04531a, 14 Dec) |
| Fix: a client timeout is never re-sent (no double charge); chat ceiling 150 s, AI work 305 s, reads 45 s; books read before 14 Dec are read again (full notes) instead of reused | 9b9c385 | deployed (a04531a, 14 Dec) |
| P1 Model Health: success %, timeouts, 429s, p50/p95 per provider (/api/health + admin) | 7e9457f | deployed (a04531a, 14 Dec) |
| Prompt 1 · Phase 1a (link-only): Ministry sample-paper pages in Learn + «نماذج» on Telegram/WhatsApp | 53dc33a | deployed (a04531a, 14 Dec) |
| P1 Exact cache: identical in-flight «اسأل» coalesced (one call, one charge) | 8876743 | deployed (a04531a, 14 Dec) |
| Ch.25 wording: «🔥 هييجي غالبًا» → «🔥 الأكتر تكرارًا» (frequency, not a promise); lecturer quotes kept | 142158e | deployed (65547e7, 14 Dec) |
| Ch.19 First Value metric in admin insights (signup → first analysis: reached, median minutes, within 10 min, by first choice) | 74cc454 | deployed (65547e7, 14 Dec) |
| Ch.23 Anti-frustration + safety: «أنا غبي / مش هلحق / زهقت» → short warm reply + one small step; self-harm words → safe answer (trusted adult, school social worker, ambulance 123). No AI, no quota. Site «اسأل» + tutor + Telegram/WhatsApp (text only, before any other command). «مش فاهم / غبي» mid-conversation (history, or a course open in the bot) = «explain again»: only the safety reply applies there. Not covered: an unlinked or opted-out bot number gets the usual «اربط رقمك» / silence | 2469674 + fix | deployed (65547e7, 14 Dec) |
| Ch.26 Rescue modes: ≤4 h / 5–12 h / ≤30 h = the video plans (unchanged). 31–72 h = «خطة اليومين / الـ ٣ أيام»: with the exam date, every night is a real night (11 pm → 7 am) with a 15-min look back each morning; no study step starts inside a night (tested for 5 exam hours × every half hour 30.5–72); the exam night = sleep at 11 pm + breakfast, and a late exam (evening) ends with 3 h of rest. The plan is now drawn once per exam (from when it was first shown), so steps no longer drift each second (this also fixes the older 8 h plan drift). Road of days (4–60) gets a daily rest/sleep line. No model call | 9fc6910 + fix | deployed (65547e7, 14 Dec) |
| Ch.27 Official vs generated: Bank files carry `official` (DB default false; no API route sets it on `exam_bank`, upload rows are `pending` until an admin approves) and show «✔ رسمي». Fixed: the «بنك الأسئلة» practice sets (QBankTab) say «🧪 أسئلة تدريب كتبها توقّع… مش أسئلة وزارة ولا امتحانات سابقة», and the qbank prompt forbids claiming an exam origin. NOT labelled yet: other generated quizzes (analysis quiz / QuizFocus, lecture-studio quiz, bot quizzes). Not built: per-question metadata (unit/lesson/skill/marks/curriculum version/verification) — needs a DB table | 8ba1461 | deployed (65547e7, 14 Dec) |
| 🔴 Owner report «كل طالب يشوف استلمنا موادك». Evidence: live /api/health shows the Gemini free tier = 20 requests/day per model, all 5 models spent early; Cerebras `401 bad key`; Mistral/SambaNova `402`. Hypothesis from the code (NOT confirmed on live rows): with Gemini out, >6 photos, a scanned PDF >30 pages, or one photo the free vision fails on blocked the free text chain → `rate_limited` → queue. Fix: Gemini out → up to 10 photos + the first 12 pages of big scans read free; the ANALYSIS only (opt-in; grading/solving never) goes on with what was read when ≥1500 characters of real material exist (labels don't count), with a visible `readNote`; such a result is refunded (free), never shared with the batch, never remembered as complete (nor is a truncated scan transcript). Every queued item now stores its reason (ops_actions.detail.reason) so the real cause is measurable after deploy. Text-only uploads still queue on chain 429/upstream | 7e09f77 + fix | deployed (65547e7, 14 Dec) |

### First question: choice → action (none calls a model)
| Choice | Action |
|---|---|
| مش عارف أبدأ / بذاكر ومش بفهم / معايا ملف | open upload («صوّر أو ارفع»); the file is kept and queued if AI is down |
| امتحاني قرب / متراكم عليا المنهج | countdown plan «فاضلّك كام ساعة؟» (rule-based, lib/hoursPlan) |
| بنسى اللي بذاكره | focus timer 25 min + recall from memory |
| عايز أعرف مستوايا | grade calculator |
| عايز أراجع مادة | open upload («صوّر الدرس… ونمتحنك فيه»). Moved off the bank: unverified that it has files for every student |

- Shown only to: a Thanaweya/Bac student, in Arabic, with no material and nothing queued. Azhar and university students keep the old empty state.
- Measured with: `first_ask_shown`, `first_ask_<id>`, `first_ask_go_<id>` (visits table).
- Off switch: `FIRST_ASK = false` in `app/src/screens/Home.tsx`.

### Real student evidence (14 Dec, 00:55)
> «برفع الملف مش بحسه بيجمعلي كل المعلومات… المعلومات مختصرة جدا… لو دوست ع اي حاجة بالغلط كله بيتمسح وبرجع ارفع… المفروض برفع pdf هو يقسمه معايا خطوة خطوة وبالشرح»

Causes found in code:
1. A book read from «الأدوات» (no subject attached) was kept only on the open screen; the list of saved books (`StudyJourney`) was not shown anywhere → a back tap = lost (the book was in the DB, unreachable).
2. Re-uploading the same PDF made a new job: new wait, new credit.
3. Leaving the screen stopped the reading; coming back needed a «كمّل» button.
4. Summaries: one AI call per up to 120 pages, schema asked «5-8 sentences» per chapter.
5. No «explain step by step» from a book chapter.

Fixes: «📘 كتبك» in the book screen + on empty Home (from book_jobs, no AI); server reuses a running/done job for the same file bytes (sha256) — no new credit; auto-resume on return; chapter button «💡 اشرحلي الفصل ده خطوة خطوة» (sends the chapter's own notes to «اسأل»); prompt/schema ask for complete chapter notes. Pages per part (env `BOOK_PAGES_PER_PART`, default 120) unchanged: smaller parts = more calls on a quota that runs out daily. Output quality NOT measured here (no live keys in this sandbox) — check on a real book after deploy.

### P0 baseline audit (code paths, Ch.3 / Ch.43) — 14 Dec
Student-facing AI routes, checked in `server/src/index.ts`:

| Route | Time budget | Saves the question on AI failure | Cache | Rate limit | Refund on failure |
|---|---|---|---|---|---|
| /api/ask | withBudget | ✅ aiQueue → «📬» answered later | ✅ exact cache | ✅ | ✅ |
| /api/tutor (cloud) | hedged: Gemini, chain joins after 9 s with a 50 s budget (no single route-level deadline) | ✅ aiQueue + offline passage answer | brain cache | ✅ | ✅ |
| /api/analyze | function 300 s | ✅ analysis queue («⏳ في الطريق») | file read once | ✅ IP/global/concurrency | ✅ |
| /api/book/* | per part | parts saved one by one; resume; finish with readable parts | same-file reuse (new) | ✅ | ✅ sweep refunds |
| /api/scan, /api/learn, /api/level, /api/try, /api/podcast-audio | withBudget | n/a (not a question) | try/podcast cached | ✅ | ✅ |
| /api/lecture | function 300 s | n/a | — | ✅ (new) | in flow |

Client (`app/src/lib/api.ts`): reads retried ×2; AI POSTs retried once only on busy codes (server refunds failures, so no double charge); **no ceiling before this commit** → fixed.

Duplicate calls: buttons disabled while busy; analyze has requestId (server answers «running»); book has operationId + same-file reuse. Cross-instance coalescing for chat is NOT done (P1 «Exact Cache / Request Coalescing»).

Zero-AI (Ch.17) — LISTED from code, not click-tested one by one (focus + calculator were rendered with zero subjects: OK): sign-in, stage/subject, official links + bank, saved explanations (brain/aiCache), chapter search, terms, stored quizzes + MCQ marking, mistakes notebook, flashcards SRS, plan + «فاضلّك كام ساعة» rescue plan, schedule, topic map, progress, resume last route, past papers, stored mocks, sources. When the AI is down the student gets «📬» (question saved), not a made-up answer.

Measurements NOT available here: production timings/logs need the admin dashboard («🩺»/«مشاكل الطلاب») with a live login; this sandbox cannot query Supabase. New `timeout` events are now tracked via trackProblem.

### Not yet audited (P0 items still open)
- Real timings from production (needs admin login).
- Cross-instance request coalescing (moved to P1).

### Tests run (this phase)
- server: tsc clean, vitest 468 passed (care, bot care, follow-up, partial reading).
- app: tsc clean, vitest 205 passed (firstAsk + multi-day plan tests). Phone screenshot of the 72 h plan: nights at 11 pm, mornings at 7 am, no errors.
- Phone screenshots (mock harness): 8 choices render; «امتحاني قرب» → 24 h plan renders with no subject and no errors.

### DB changes
- None in this phase.

### Rollback
- First question: `FIRST_ASK = false`. Care: revert the care commit (one module + 3 hooks). Vision budget: revert 03f949f.

### Open owner decisions
- Store sample-paper text, or links only?
- Religious subjects: links only?
- Ministry papers: does the owner upload them by hand?
- Reword «🔮 هييجي إيه في الامتحان؟» / «🔥 هييجي غالبًا»?
- Keys: Redeploy on Vercel with the exact names, then health re-check.

### Coverage matrix — all 46 chapters (14 Dec, honest)
Legend: ✅ in code and tested · 🟡 partly in code (gap named) · ⛔ blocked on owner · 📋 process rule (followed, nothing to build) · ⬜ not started.
"Tested" = unit tests / screenshots here. Nothing is measured on real students yet.

| Ch | Topic | Status | Where / gap |
|---|---|---|---|
| 1–2 | Emergency + non-negotiable rules | 📋 | nothing deleted, flags, zero budget, no fake data |
| 3 | Full anatomy | ✅ | P0 baseline audit above |
| 4 | Central brain (rules, not one prompt) | ✅ | `agent/orchestrator.ts` + `agent/intent.ts` (commands without AI) for every course question (site, Telegram, WhatsApp). «اسأل أي حاجة» (/api/ask) has no course, so it stays its own route on purpose (rerouting live students = risk for no gain) but climbs the same ladder (Ch.6) |
| 5 | Decision pipeline | ✅ | One documented order (`agent/ladder.ts`): rules → saved lesson → cache → own material/memory → coalesce → model → queued → clear error. academicTurn and /api/ask follow it; /api/ask answers carry `via` and log «ask_via» so the free share is measurable (tested) |
| 6 | 8-level low-cost hierarchy | ✅ | The 8 levels are named once in `agent/ladder.ts` (`LADDER`, `FREE_STEPS`) and used as the `via` type; implementations stay where they are (careReply, fromMaterial/brainFirst, ai_cache, coalesce, callStructured hedge, aiQueue) |
| 7 | Layered memory | ✅ | working = conversation history (Postgres, `fitHistory` ≤ 16k); episodic = what happened to the student: quiz evidence (`learningEvidence`) + Ch.7 their open mistakes on this course («chose X, right is Y, missed N times», `mistakeEpisodes`, tested) in the tutor context, marked personal (never shared via cache) + the `activity` log; semantic = material passages (0039) + saved lessons/brain packs; shared = ai_cache. No new table needed |
| 8 | Student learning twin | ✅ | `server/src/twin.ts` `buildTwin()`: one read-model per student from saved analyses (newest per subject: readiness index weighted by likelihood, new/learning/mastered, likeliest weak topics, open mistakes, next exam). No new table, no AI. Consumer: admin student page «🧬 هو واقف فين؟». Tested |
| 9 | Material understanding pipeline | ✅ | text layer, scan reading, partial read (0e26687), sha256 for books + Ch.9 structure step: heading lines («الفصل/الباب/الوحدة/الدرس/المحاضرة…», Chapter/Unit/Lesson, «٣- …») split the file into sections and every stored passage carries its section («【الدرس الأول: قانون أوم】»), so retrieval matches lesson names and a quote says where it is (`sections()`, no AI, tested; applies to analyses saved after deploy) |
| 10 | Curriculum graph | ✅ / ⛔ | In code: `app/src/lib/curriculumCatalog.ts` builds the graph (system → grade/track or university → faculty → year → subject, each node with its parent, marked `catalog_only`), tested. Lesson level deliberately NOT built: no lesson nodes are invented without the official syllabus files (owner: send the Ministry/Azhar syllabus PDFs to add them). A DB copy adds nothing until then |
| 11 | National knowledge base | ⛔ owner | Phase 1a links live. Phase 1b (14 Dec): the owner's Google Drive compilations — 19 files checked by hand, 10 in the Ministry sample format (one per subject) go into the bank from an admin button («📥 نماذج ٢٠٢٦ من Google Drive», `knowledge/drivePapers.ts`); the server downloads them itself, approved, not flagged «رسمي». Left out: publisher/teacher answer books (يلا نذاكر، العمالقة، البوكليت، الضربة القاضية، a teacher's solutions), a duplicate, 3 unreadable scans. Files over 6 MB never join an analysis automatically (quota); over 4 MB they download through a 10-min signed link. Not yet run on live (needs deploy + the admin pressing the button) |
| 12 | Knowledge assets | ✅ | summaries, cards, terms, questions, podcast + Ch.12 «🧩 أفكار فهمتها غلط» in the mistakes notebook: «كنت فاكر ← الصح ← ليه» from the student's own wrong choices, repeated first, topic patterns flagged (`misconceptions()`, no AI, tested, phone screenshot) |
| 13 | Hybrid retrieval | ✅ | Arabic-normalized words (`words()`: hamza/ة/ى/«ال»/diacritics) → Postgres FTS + `ts_rank` (0039 `match_material`, prefix match) → Ch.13 `rerank()` in code: question-word coverage weighted by rarity + phrase order (tested). No vector embeddings: would spend AI quota per upload; revisit if FTS misses show up in the tutor «sources» |
| 14 | Context compression | ✅ | Audited 14 Dec, per route (chars): analysis = files ≤ MAX_TOTAL_MB, heavy PDFs → text (`shrink.ts`), text files ≤ 200k; tutor = `tutorContext` ≤ 18k (25 topics × 6 points, 12 Qs) + passages (k=4×900); «اسأل أي حاجة» history was 10 × 12k = 120k → now `fitHistory` ≤ 16k (newest whole, long turns keep start+end, starts with the student) on /api/ask, the tutor route and both orchestrator paths (tested); qbank notes ≤ 12k; grade/solve material ≤ 12–15k; book chapters ≤ 60k; recall check ≤ 4k |
| 15 | Budget firewall | ✅ | quotas per kind, refunds, guard (IP/global/concurrency), coalescing |
| 16 | Model reliability | ✅ | breakers, rests, success/p50/p95 in /api/health (per instance) |
| 17 | Zero-AI survival | ✅ | listed from code; questions saved «📬» instead of invented answers |
| 18 | First experience | ✅ | FirstAsk, intro screens, minimum onboarding |
| 19 | First value | ✅ | admin metric signup → first analysis |
| 20 | Adaptive home | ✅ | empty / exam ≤72 h / books / queued |
| 21 | Next best action | ✅ | `lib/nextStep.ts`: what, why, ~minutes, done-when, then (6dca139); weights not calibrated |
| 22 | Mastery states | ✅ | `lib/masteryState.ts`: 5 states from answers + due cards; simple on purpose, no BKT |
| 23 | Anti-frustration + safety | ✅ | `agent/care.ts` |
| 24 | Study session cycle | ✅ | «🎯 جلسة ١٠ دقايق» per topic (`ui/StudySession.tsx`, `lib/studySession.ts`): goal → recall → explain → example → question → check → fix → retest → mastery → next; no AI; resumes on the device. Clicked end to end in a phone preview |
| 25 | Exam intelligence | ✅ | marks bank, backtest, «الأكتر تكرارًا», readiness not «grade» (6dca139) |
| 26 | Exam rescue | ✅ | hours plan + 2–3 day plan with nights |
| 27 | Question intelligence | ✅ | «تدريب، مش وزارة» label on qbank, mock, quiz, lecture quiz, bot «سؤال»/«تحدي». Per-question metadata kept on each question (no table needed: saved inside the analysis): topic, type, difficulty, + Ch.27 time guide `questionMinutes()` (type × difficulty) shown as ⏱️ on every qbank question (tested) |
| 28 | Micro assets | ✅ | cards, terms, one-page sheet, podcast |
| 29 | Upload without waiting | ⛔ owner | queue + partial read + refunds; live behaviour unverified after 65547e7 |
| 30 | One workflow | ✅ | exam path stations + next step |
| 31 | WhatsApp sync | ✅ | Telegram/WhatsApp share the orchestrator and course |
| 32 | Visual clarity | 📋 | ongoing; phone screenshots per change |
| 33 | Performance | ✅ | Build 14 Dec: first load = 1 JS file 563 KB (174 KB gzip) + CSS; 58 chunks load only when opened. Phone run 14 Dec (Playwright, 390 px, CPU ×4, production build served **uncompressed** from localhost, so real Vercel/brotli is lighter): Fast 3G → first paint/LCP 1.0 s, page ready 2.2 s; Slow 3G → first paint/LCP 2.7 s, ready 6.6 s. The splash paints before the JS arrives. Next lever if needed: split the landing from the app shell |
| 34 | Error recovery | ✅ | aiQueue, analysisQueue, book resume, refunds |
| 35 | Product analytics | ✅ | + Ch.35 per-feature funnel: `trackStep(feature, open/start/done)` once per session in session, qbank, tutor, cards, studio, scan, next step, mock → admin «🧭 كل ميزة: فتحوها ← بدأوا ← كمّلوا» (`featureFunnel`, tested). Numbers appear after deploy |
| 36 | Admin dashboard | ✅ | admin today/team/growth |
| 37 | DB + integration | 📋 | additive migrations only (schema 34) |
| 38 | Security + privacy | ✅ | 14 Dec: built bundle scanned for service_role / Gemini / Groq / OpenAI key patterns — none (only SQL text in the admin setup screen). RLS re-audited 14 Dec: 48 tables all RLS-on, all 55 policies scoped by auth.uid() / is_admin() / auth.role(); buckets private |
| 39 | Continuous improvement | ✅ | Ch.39 «🔁 حلقة التحسين الأسبوعية» (`agent/improve.ts`): every Saturday morning (Cairo) each admin gets on Telegram up to 3 things to fix, picked from the last 7 days with no AI — the problem that hit most students, the worst in-feature drop (Ch.35 funnel, ≥5 students), the top exit reason, the most-voted open suggestion — each with its number, so next week shows if it moved. Card + «ابعتها دلوقتي» in the admin team panel. Tested |
| 40 | Resilience test | ✅ | `server/src/resilience.test.ts`: every provider down (429 / 500 / network) → «اسأل» answers 503 JSON, analysis answers 503 `rate_limited` in <1 s and gives the free analysis back, health + bank make 0 AI calls. Found + fixed: local-mode analysis hung 280 s (req «close» fired after the upload → aborted silently); now `res` «close» |
| 41 | Real student test | ⬜ | needs real students; owner |
| 42–44 | Zero budget, priority, protocol | 📋 | followed |
| 45–46 | Acceptance + final report | ✅ / ⛔ | Report below («Final report — 14 Dec»). Code acceptance passed; live acceptance waits for the deploy (checklist below) |

Count: ✅ 35 (incl. 10 subject-level, 45–46 report) · ⛔ owner 4 (10 lessons, 11, 29, 41) · 📋 4 groups (1–2, 32, 37, 42–44) · 🟡 0 · ⬜ 0.

### Final report — 14 Dec (Ch.45–46)

**Built since 65547e7 — DEPLOYED 14 Dec as `84ef222` (health ✓, schema 34, home 200, auth walls 401, /api/track 204):**
- Study: Ch.21 next step with minutes / done-when / then · Ch.22 five lesson states · Ch.24 «🎯 جلسة ١٠ دقايق» per lesson · Ch.12 «🧩 أفكار فهمتها غلط» · Ch.27 «تدريب، مش وزارة» labels + ⏱️ time per question · «مؤشر استعدادك» instead of «درجتك المتوقعة».
- Brain: Ch.4–6 one named answer ladder (+ `via` on /api/ask) · Ch.7 tutor sees the student's own open mistakes · Ch.9 passages keep their chapter/lesson · Ch.13 rerank by coverage + phrase order · Ch.14 one 16k history budget (was up to 120k chars).
- Admin: Ch.8 «🧬 هو واقف فين؟» on the student page · Ch.35 per-feature funnel · Ch.39 Saturday «🔁 حلقة التحسين» on Telegram · Prompt 1·1b «📥 نماذج ٢٠٢٦ من Google Drive» import (10 vetted files).
- Reliability: Ch.40 resilience test — and a real bug fixed: a local-mode analysis was aborted right after the upload and never answered (req «close» → res «close»).
- Measured: Ch.33 phone load (Slow 3G, CPU ×4: first paint 2.7 s) · Ch.38 RLS audit + bundle secret scan clean.

**Checks at the end:** app tsc ✓ · app tests 216/216 · build ✓ · server tsc ✓ · server tests 488/488. No database migration in this batch (nothing for the owner to run in Supabase). Nothing old deleted; every addition is additive and reversible by a single revert.

**Live acceptance checklist (after «ارفعها»):**
1. `/api/health` shows the new version.
2. Open a subject → «خطوتك الجاية» shows ⏱️ / ✅ / ➡️; a lesson card → «🎯 جلسة ١٠ دقايق» runs all steps.
3. Bank of questions shows ⏱️ per question; a wrong answer → «🧩 أفكار فهمتها غلط» in the cards tab.
4. Admin → بنك الامتحانات → «📥 نزّل الـ ١٠ ملفات» → 10 rows approved, not «رسمي».
5. Admin → student page → «🧬 هو واقف فين؟»; Insights → «🧭 كل ميزة» fills as students use tools.
6. Team panel → «🔁 حلقة التحسين» → «ابعتها دلوقتي» arrives on Telegram.
7. Upload a phone photo → «استلمنا موادك» flow (Ch.29).

**Waiting on the owner:** deploy approval · the Drive import button · Cerebras key in Vercel (401) · the 3 scanned Drive files (keep / drop) · official syllabus files for lesson-level curriculum (Ch.10) · a real-student test (Ch.41).

### P1 map (existing module → gap → done?)
| P1 item | Exists | Gap / action |
|---|---|---|
| Cognitive Gateway | `agent/orchestrator.ts` academicTurn (site + Telegram + WhatsApp), `agent/intent.ts` (commands without AI) | /api/ask is outside it; programmatic-first exists for bot commands only |
| Student State | profile/place, analyses + mastery, learn profile, books, queue (spread over tables) | no single read-model; not built (no consumer yet) |
| Knowledge Retrieval | material_chunks + brainFirst/materialBrain; official links (Phase 1a, link-only) | page text of official papers = Phase 1b (needs owner decision A) |
| Exact Cache | ai_cache (first questions, lessons, try, podcast) | ✅ in-flight coalescing for «اسأل» (8876743) |
| Model Health | breakers + shared rests | ✅ rates + p50/p95 (7e9457f) — per instance, last 100 calls |
| Next Action | app `lib/nextStep.ts`, ExamPath, hours plan | OK |
| Recovery | aiQueue (ask/tutor), analysisQueue, book resume | ✅ book auto-resume (f9292ca) |
| Budget Firewall | per-kind quotas, refunds, guard (IP/global/concurrency), ai_usage capacity card | ✅ lecture limit; economy mode = queue + saved answers when providers rest (exists) |
| Adaptive Home | empty → FirstAsk, exam ≤72 h → hours plan, books → «كتبك», queued → QueuedCard | OK |

Unverified until deploy: care replies (watch activity `care_safety` / `care_frustrated`), `findSameBook` JSON-path filter (watch activity `book_same_file`), coalescing (watch `ask_coalesced`), fuller book notes (read one real book).
Known limit: a student who gives up at 150 s may still be charged if the server answers later (the answer is then lost); rare, server chat budget is ≤ ~75 s.

### Next step
Deploy P0 (needs «ارفعها على الموقع»). Then P1 in the directive's order: Cognitive Gateway → Student State → Knowledge Retrieval → Exact Cache → Model Health → Next Action → Recovery → Budget Firewall → adaptive Home.

## P0 — analysis timeouts (14 Dec) — evidence, fix, what is left

**Evidence (live `/api/health`, 09:46 Cairo-UTC+2 day):** all 5 strong/lite Gemini models report today's free quota used (`gemini_spent_today`), last AI call 429 quota; in the free chain Cerebras 401 (bad key), GitHub Models «not an AI reply» (bad token), Mistral / SambaNova / Hugging Face / xAI 402 (billing). Awake: Groq (24k chars a call), OpenRouter free, NVIDIA, Cloudflare (40k), Z.ai.
**Root cause (code, `engine.analyze` step 1):** the whole subject was read in ONE structured call. With strong Gemini spent, a long material fits no free provider in one call (`chainFits` false) → it was deferred to Gemini lite (also spent) → the chain anyway → the 280 s budget ran out → cancelled + refunded + queued; the queue retry repeated the same single call and hit the same wall.
**Fix (this commit, not deployed yet):** «📖 القراية على أجزاء» (`partRead.ts` + `readInParts` in engine.ts). Only when strong Gemini is out, the free chain is set, every file is readable as text and the material is too long for one call: the material is cut at lesson/chapter headings into ≤18k-character parts (fits Groq), read 2 at a time, each part remembered in `ai_cache` by its content (`xp|…`) the moment it is done = checkpoint/resume; past exams are read last against the merged topic list (questions keep pointing at the right lesson); after the first failure no new part starts; on time-out the job goes to the existing retry queue and the retry reads only the missing parts. Over 16 parts: the rest is reported in `readNote` (free, refunded, never silently dropped). Rollback: env `ANALYSIS_PARTS=off` (no redeploy of code needed beyond the env change).
**Tests:** `partRead.test.ts` (split never exceeds size, no text lost; merge by normalised name, ids renumbered, exam questions remapped, coverage renormalised) + `partReadEngine.test.ts` (5-part book, part 3 fails → parts 1,2,4 kept; retry reads only 3 and 5; result has all 5 lessons). Server 495/495.
**Already in place before (verified in code, not rebuilt):** persistent retry queue with backoff 10 min→~24 h, stale-run recovery, kill limit (`agent/analysisQueue.ts`); idempotent jobs by `request_id` (a retry never charges twice); charge/refund with claim (cancel vs save race); refund on any failure + sweep for failed refunds; partial reading of unreadable scans (free); shared reuse of identical analyses; per-file scan memory (`rd|`); per-question solution memory (`sol|`).
**Not done at first commit:** see the follow-up below.

### P0 follow-up (14 Dec, same day) — real stages, admin health numbers, credit ledger, rescue button (not deployed)
- **Real stages** (`jobProgress.ts`): received → extracting (part k of n) → first part read (with its real topic names) → remaining parts → exercises → done / queued / failed. Written by `analyze` (`opts.onStage`), `runAndRespond` and the queue worker; kept per instance + `ai_cache` key `jp|<job id>` through a non-counting store (`plainStore`, no hits / AI-capacity counter). Never moves backwards. `GET /api/analyze/progress?id=` = the student's own job only (light auth: sign-in only). App: `Processing` polls every 5 s (falls back to the old wording when the server knows nothing), `JobBanner` shows the step on every screen, queued message says it resumes on its own. No percentage shown.
- **Admin «📈 صحة التحليلات»** (team tab; `agent/jobMetrics.ts`, `GET /api/admin/analysis-metrics?days=1|7|30`): platform success rate (student-side reasons — no credit, cancelled, wrong/too-large file — and queued jobs excluded; queue successes counted), failed-on-our-side, in queue, stuck > 8 min, P50/P95/P99 duration (done jobs), time until the first topics showed (only from analyses after this deploy), failure reasons by family, queue retries, resting AI sources, which connected sources bill per use.
- **Credit ledger:** `cloud.consume/refund` write `credit_used:<kind>` / `credit_refunded:<kind>` for analysis/book/grade/audio/scan/qbank (routes through `charge()` keep their old `use:<kind>` row instead, so reports are unchanged and nothing doubles). Shown in the student's activity in admin.
- **Rescue:** `POST /api/admin/analysis-queue/retry-now` + button «🛟 أعد كل اللي في الطابور دلوقتي»: pending queue rows due now + worker kicked; files are still kept for them, credit taken once on success. Each press spends one backoff attempt — press only after keys are fixed / Gemini is back. Only analyses that were queued can be rescued (others' files were already deleted).
- **Tests:** jobProgress (order, privacy, cross-instance), jobMetrics (percentiles, reasons, student-side/queue exclusion, no-data nulls), engine stages in part reading, runAndRespond stage writes (done/queued/failed), progress endpoint ownership (own / other / signed-out), app jobStage. Server 506/506, app 220/220, build OK.
- **Still not done (honest):** the first part is shown as topic names while waiting, not as a full studyable result (notes/questions arrive with the complete analysis); chunk-level dead-letter table; load/perf measurement against the 10–30 s / 99 % targets (needs real traffic after deploy).
- **Rollback:** part reading → env `ANALYSIS_PARTS=off`. Stages / metrics / ledger / rescue → revert these commits (no schema change, no data written that anything depends on).

## Easier sign-up (14 Dec)
- 📱 Phone + password sign-in (no SMS, free): the number becomes an internal address `p20…@phone.gaddedhaeg.com`
  (server/src/phoneLogin.ts = app/src/lib/phoneLogin.ts). Email/code/Google unchanged. Off: `VITE_PHONE_LOGIN=0`.
  Nothing is ever mailed to those addresses (reminders.sendEmail/sendBatch skip them).
- Forgot password (phone account): admin → الطلاب → «🔑 كلمة سر مؤقتة» (phone accounts only, shown once);
  the student changes it in الإعدادات → «🔑 غيّر كلمة السر».
- Onboarding: 2 steps instead of 3 (`SHORT_ONBOARDING`); the goal is asked on the upload screen. false = old flow.
- Photos read only by free vision with no topics → queued (rate_limited) instead of «unreadable».

## Simpler student path (14 Dec, later)
- Landing (`SIMPLE_LANDING`): hero → «إزاي بيشتغل» 3 steps → hours plan → try now → reviews → price → FAQ.
  Hidden (not deleted): tech band, Baccalaureate guide (still opens on /#bac), promise band, story, private-lessons.
  No «المس الشاشة» hint. `?all=1` shows everything; false = old page. Page height on phone ~9.6k → ~5.2k px.
- Upload (`SIMPLE_GATE`): upload → «آخر لمسة» directly (the start is pre-picked, shown as a chip with «غيّر»);
  the pledge is a clear line above «ابدأ» instead of a checkbox. false = old 3 screens.
- Hours plan: the step now + next 2, «📋 شوف الخطة كلها».

## احجز Gemini (teachingRaw)
- شات المدرّس والشرح: السلسلة المجانية أولاً، وGemini القوي احتياطي بس لو السلسلة فشلت.
- التحليل والملفات والصور: لسه Gemini أولاً (ماتغيّرتش).
- `GEMINI_RESERVE=off` يرجّع السلوك القديم (سباق Gemini أولاً). يشتغل بس لو في سلسلة مجانية متظبطة.

## تطبيق المهارات المثبّتة على المنصة (14 Dec 2026, «نفذه فيها بدون الرجوع لي»)

All additive; no student data, routes, auth or old features touched.

| Skill | Status | What |
|---|---|---|
| ecc-seo | applied | `index.html`: description, canonical, Open Graph + Twitter card (1200×630 `public/og.png`, same headline as the boot shell), WebApplication JSON-LD (no ratings, no promises). Real `robots.txt` (disallow /api/), `sitemap.xml` (/, /privacy.html), `llms.txt` (honest: no exam knowledge, no grade guarantee). Before this, all three returned the app HTML |
| ecc-web-perimeter-owasp-2025-audit | applied | passive audit of the live site: HSTS, nosniff, XFO DENY, referrer policy already present. `/.git/HEAD` and `/.env` return the SPA page (no leak). Added `Permissions-Policy` (camera/mic stay allowed for photo grading and the lecture recorder; geolocation, payment, USB etc. off). Enforced CSP NOT added: inline boot scripts and Supabase auth would break; revisit as Report-Only |
| ecc-frontend-a11y | applied | axe-core (WCAG 2 A/AA + best practice) on the landing at 390 px: the only finding (27 nodes outside landmarks) fixed with `<main style="display:contents">` around the landing content (layout unchanged). Re-run: 0 violations, 0 console errors |
| ecc-e2e-testing | applied | `scripts/smoke-live.mjs`: read-only check of health, SEO files, share tags, the permissions header, and the landing on a phone with zero console errors |
| ecc-error-handling | already satisfied | ErrorBoundary at the root and per route (`App.tsx`, `main.tsx`) |
| ecc-react-performance, ecc-vite-patterns | already satisfied | routes are lazy chunks (Admin, Result, katex separate); boot shell paints before the JS. No chunk changes (risk > gain) |
| ecc-react-patterns, ecc-typescript-patterns, ecc-make-interfaces-feel-better | not needed now | for review of future code; no defect found that justified a change today |
| ecc-database-migrations, ecc-postgres-patterns | not applicable today | no schema change in this batch (rule: never drop old student data) |
| ecc-ai-regression-testing, ecc-cost-aware-llm-pipeline | applied earlier | «احجز Gemini» (free chain first) + reserve-mode tests in `ai-hedge.test.ts` |
| ig-caption (+ ig-* family) | applied to marketing | `.claude/youtube/scripts/ep22-instagram.txt`: one ask, ≤5 hashtags, search phrases in the text, link only in bio. Tool counts English hashtags/asks only, so Arabic checked by hand |
| agency-* subagents, find-skills, ecc-growth/content/marketing skills | available | used when planning marketing/product work; nothing to ship in code |
| OmniRoute, claude-mem, caveman, rea | not installed | reasons in `.claude/skills/AGENT-SKILLS-SOURCES-2.md` |

### Round 2 (15 Dec 2026, «نفذ كله بالمعني الحرفي»)
- **agency-testing-reality-checker** (read-only audit of the student journey, 15 findings). Fixed:
  - payment number «اتنسخ ✓» only when the copy really worked, plus a selectable number;
  - phone sign-in network blip no longer pushes to email (`passwordSignUp` → `"network"`);
  - >20 files per subject stopped before upload (`MAX_FILES_PER_ANALYSIS`, with a test);
  - bank adds respect the 20-file cap and show download errors;
  - mock-exam paywall no longer promises model answers that free students already see (copy now offers the locked topics);
  - mock answers kept for the session across tabs, and «مرآة الثقة» reset on retry;
  - receipt button shows «⏳ بنرفع…» while busy;
  - result/ready reload shows «⏳ بنجهّز نتيجتك…» instead of a blank page;
  - aria-labels (email, password, code, support, subject, year, 📸) and `role="alert"` on error boxes.

  Not done (riskier, needs a decision):
  - #7 DB unique index on pending payments (migration);
  - #8 Checkout «رجوع» history;
  - #9 keeping picked files through payment.
- **agency-product-feedback-synthesizer + ecc-product-lens** (time-to-value + ICE):
  - done #1 (multi-subject upload shows the free result first, `outOfFree` in App.tsx);
  - done #3 («مواضيع بتتكرر أكتر» wording).

  Open:
  - #2 (first-question screen consistency);
  - #4 (keep files through payment);
  - #5 (optional goal).
- **ecc-frontend-a11y (axe run by hand; the agency accessibility-auditor agent was not launched)**: axe in local demo mode only across the sign-in sheet, upload window, the 5 tabs and the demo result. Sign-in by phone, onboarding, Checkout, Support and a real cloud result were NOT browser-tested (code fixes there come from the reality-check read):
  - contrast (`.sg-drop-hint`, `.sg-skip`) and Schedule labels fixed;
  - 0 violations after.
- **pixelfx**: `pickups/power-star` (MIT) baked to a 35 KB sprite strip (`public/fx-star.png`), played once by `ui/FxStar.tsx` when a focus session ends; hidden with reduced motion.
- **ig-carousel / ig-plan / ig-repurpose / ig-story / ig-reply / ig-dm** (each SKILL.md read and applied): `.claude/youtube/instagram/`, with the 8-slide ep22 carousel (1080×1350) and WEEK-PLAN.md (ep22 extraction with counts, 5 posts / 3+ Reels, daily stories shape, comment triage, DM rules). The posting hour is an assumption until account insights exist. ig-profile waits for the account bio.
- pixelfx star: glow made for dark scenes, so it sits on a small dark badge; it folds away after 2.1 s (checked by screenshots at 0.5 s and 3.3 s on the light theme).
