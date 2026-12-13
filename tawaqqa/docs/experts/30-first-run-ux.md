# First-run UX: from «ابدأ» to the first useful result

_Expert review, Dec 13 2026. I read the code (no repo files changed) and took Pixel 7 screenshots of the dev harness (`#preview=…`)._

The CEO's complaint: «كل طالب يدخل يقولي مش عارف استخدم المنصه». Funnel: 239 sign-ups → 56 analyses (`app/src/screens/Home.tsx:216`). Today Gemini's free tier (20 req/day) is returning 429, so first uploads go to the retry queue.

**The verdict in one line.** A new student makes about **14–20 inputs and taps, across 9 screens, and reads about 700 words** before getting anything back. Today, the "anything" is usually a queue card that says «في الطريق ليك» with an ETA of 10 minutes to many hours. The product never gives the student value that doesn't depend on the AI, and Home then asks for the exam date in three places.

### What is already fixed since review 25 (don't redo it)
- The intents in «عايز تعمل إيه؟» are down from 11 to 4, and one is preselected (`StartGate.tsx:97-107`, `:439`).
- The 7-slide WelcomeTour no longer opens by itself (`App.tsx:806-808`).
- The goal is asked once in Onboarding and shows as a chip in the gate (`StartGate.tsx:171-174`, `:474-479`).
- Home's empty state is a single upload card (`Home.tsx:217-225`).
- Result now has 4 doors (`Result.tsx:45`, `:174-184`).
- Home no longer calls `onNew`. `openNew` (the old `NewAnalysis` form) is still reachable from `Learn` (`App.tsx:544-548`, `:875`).

---

## 1. The exact path, step by step

Word counts come from the rendered `innerText` where I captured the screen, otherwise from the source (≈). Decision = a choice the student has to think about. Tap = a mechanical press.

| # | Screen (file) | What the student must do | Taps | Fields / decisions | Words to read | Verdict |
|---|---|---|---|---|---|---|
| 0 | Landing hero (`screens/Landing.tsx:260,351`) | Tap «ابدأ مجانًا» | 1 | 0 | ≈60 above the fold | KEEP |
| 0b | **In-app browser (Instagram/TikTok) auto-jump to Chrome** (`Landing.tsx:173-180`) | Chrome opens the landing **from the top again**. The sign-in sheet is not reopened (only a study draft reopens it, `Landing.tsx:105`; `InAppEscape.tsx:18-28` adds `from=` but nothing reads it to open the sheet). The student has to find «ابدأ» again. | +1 | 0 | ≈60 again | **FIX** (reopen sheet) |
| 1 | Sign-in sheet (`Landing.tsx:537-575`) | Google button, or email + password + «ادخل ← (لو جديد هنعملك حساب على طول)» (`ui/EmailLogin.tsx:139-151`) | 1 (Google) or 3–4 | 1 decision (Google vs email), 2 fields | ≈45–70 (more inside the app: the ⚠️ in-app card) | KEEP, simplify |
| 1b | **Email-code fallback** (`EmailLogin.tsx:72-77`, `:149`, `:36`) | Wrong password on an existing account → an email code is sent automatically. The email service allows ~60/day, so it fails: «كود الإيميل ماتبعتش» | +3–6 (leave app, Gmail, copy, return) | +1 field | ≈60 | **FIX** (see Lost #1) |
| 2 | Onboarding 1/3 «إنت مين؟» (`screens/Onboarding.tsx:145-181`) | Name (empty for password sign-ups), phone (optional), age (2 options), guardian checkbox if under 18, «كمّل» | 3–5 | 3–4 fields | 60 | MERGE (name + age only) |
| 3 | Onboarding 2/3 «بتدرس فين؟» (`:183-245`) | Stage (3 options), governorate `<select>` (27), grade `<select>`; university students also pick university, faculty, year | 4–7 | 3–6 fields | ≈60 (162 incl. select options) | KEEP, shrink (governorate → later) |
| 4 | Onboarding 3/3 «هدفك إيه؟» (`:247-297`) | University: path (2) then score (5+custom). School: score. Contact-consent checkbox. «🚀 يلا نبدأ» | 3–4 | 2–3 decisions | 78 | MERGE (default goal, ask later) |
| 5 | WelcomeStory «اتعرّف على توقّع» (`ui/WelcomeStory.tsx`, gated by `PROMISE_INTRO` in `ui/PromiseIntro.tsx:11`, opened at `App.tsx:809`) | 6 auto-advancing scenes (4.2 s each ≈ 25 s) or «تخطّي» → last scene → «📤 يلا، ارفع أول مادة» | 1–2 | 0 | ≈150 across 6 scenes; the final scene has the price (`:102-111`) | REMOVE behind flag (move to after first value) |
| 6 | Gate step 1 «ارفع موادك / 📚 معاك إيه؟» (`ui/StartGate.tsx:320-443`) | Pick 1 of 4 cards → Android file picker / camera → pick file(s) → (subject name, auto-guessed from the file name) → «كمّل ←» | 3–4 (+ the OS picker) | 1 decision (which card) | 94 | KEEP (core) |
| 7 | Gate step 2 «عايز تعمل إيه بموادك؟» (`:445-469`) | 4 intents, «توقّعلي الامتحان» preselected → «كمّل ←» | 1 | 1 decision (could be 0) | ≈85 | MERGE into step 1 (keep the default) |
| 8 | Gate step 3 «آخر لمسة، وبعدها نبدأ» (`:471-532`) | Goal chip; **subject name** (required, and it only shows up here if the camera photo had no name, `:258-264`); exam date (required for «plan»/«rescue», `:257`); share-exams checkbox; **integrity pledge, required** (`:520`); «🚀 ابدأ دلوقتي» | 2–4 | 1–3 fields | ≈110 | MERGE (pledge inline on step 1, date later) |
| 9 | Processing (`screens/Processing.tsx`) | Wait ≈2 min, or **queued → sent to Home** with a long banner (`App.tsx:689-700`) | 0 | 0 | 90 | KEEP; add no-AI value |
| 10 | Ready «🎉 خلّصنا!» (`screens/Ready.tsx`) | «👇 ابدأ من هنا» primary + 3 alternatives + Telegram + «3 أماكن بس» map | 1 | 1 (which door) | ≈150 | KEEP (good screen) |
| 11 | Result (`screens/Result.tsx:155-200`) | 4 doors, StagesStrip + NextStepCard + tools on «ابدأ هنا» | – | – | – | KEEP |

**Totals, happy path** (school student, Google, not in-app): **≈ 16 taps, 8–10 fields, ≈ 9 decisions, ≈ 700 words** before step 9, plus about 2 minutes of waiting.
**Instagram or TikTok, email sign-up** (the common case for Reels traffic): add a second landing visit, 2 typed fields, and a possible email-code dead end, so **≈ 22 taps**.
**When the AI returns 429 (today):** the student does all of the above and ends up at step 9 → Home with a queue card. **Zero value is delivered.**

---

## 2. Top 5 places a student gets lost

1. **Sign-in turns into an email code the server can't send.**
   - The password flow: if `passwordSignIn` fails and `/api/signup` answers `exists`, the app automatically calls `send()` for a one-time code (`ui/EmailLogin.tsx:61-77`). This covers a mistyped password, or an account first made with Google or a code.
   - When the mail service is out, the student gets a paragraph telling them to use «Continue with Google». Inside Instagram, Google is hidden (`Landing.tsx:559`, `EmailLogin.tsx:92-97`).
   - The secondary link «ادخل بكود على الإيميل بدل كلمة السر» invites students into the broken path (`EmailLogin.tsx:149`).
   - A remembered pending code drops returning visitors straight onto the code step (`EmailLogin.tsx:36`).
   - This matches the admin pulse: «أكترها: كود الإيميل ماتبعتش» (`server/src/agent/insights.ts:48`).
   - I can't see whether production has `PASSWORD_SIGNUP` on. If it is off, `/api/signup` returns 404, which sends every new student to the code (`EmailLogin.tsx:78`, `server/src/index.ts:1674`). **Check this first.**

2. **The in-app → Chrome jump loses the student's place.**
   - «ابدأ» inside Instagram/TikTok jumps to Chrome (`Landing.tsx:173-180`).
   - Chrome loads the landing fresh with `?from=inapp_…`. Nothing reopens the sign-in sheet (only `arrivedWithStudy` does, `Landing.tsx:105`).
   - So the student sees the same 9,000-px landing again and has to understand that they need to press «ابدأ» a second time.

3. **Three screens of profile, then a 25-second story, before the student is even asked for a file.**
   - Onboarding asks for 8–12 inputs, including governorate, guardian consent and a contact-consent checkbox. The «🚀» button stays visually disabled until the consent box is ticked (`Onboarding.tsx:87`, `:282-295`).
   - All of that state is plain `useState` (`Onboarding.tsx:39-56`). A reload, which in-app browsers do often, wipes it.
   - Then WelcomeStory plays 6 scenes and ends on a **price ticket** («جنيه … الترم كله», `WelcomeStory.tsx:102-110`) before the student has seen anything.
   - Each extra screen is a drop-off point, and `trackVisit("ob_n")` and `gate_n` already measure them (`Onboarding.tsx:61`, `StartGate.tsx:187`). Read those numbers before and after any change.

4. **The upload gate hides required fields until the last step, and the dead end comes after the queue.**
   - A camera photo has no guessable subject name. The student taps through steps 1 and 2.
   - Only on step 3 do they learn the subject name and a legal pledge are required (`StartGate.tsx:258-264`, `:520`). The pledge wording, «أقر إن الملفات دي … مش امتحانات مسربة» (`lib/i18n.ts:101`), scares low-literacy users.
   - After «ابدأ», a 429 gets queued. App swaps the student to Home with a 45-word banner (`App.tsx:689-700`) and a queue card that says the next try is "in about N minutes".
   - The backoff runs 10 → 20 → 40 → … minutes, about 24 h in total (`server/src/agent/analysisQueue.ts:15`). The Gemini daily cap only resets once a day, so most early retries hit 429 again.

5. **Queued Home offers "meanwhile" actions that are mostly AI-dependent or redundant.**
   - Queued Home (screenshot `home_queued.png`) shows:
     - QueuedCard with «📅 حط ميعاد امتحانك», «✍️ اسأل في أي حاجة» and «➕ ارفع مادة تانية» (`ui/QueuedCard.tsx:79-84`)
     - then «⏳ فاضلّك كام ساعة على الامتحان؟» (`Home.tsx:229`)
     - then another «✍️ اسأل أي حاجة» box (`Home.tsx:250`)
   - «اسأل» goes to `/api/ask`. It is free only when there is a cache hit; otherwise it calls the same AI chain (`server/src/index.ts:1534-1545`). If Gemini is the only provider configured, it fails exactly when the student needs it.
   - «ارفع مادة تانية» queues another job against the same exhausted quota.
   - The only thing that works offline-of-AI here is the hours plan, and it is not presented as the value.

Honourable mention: the header pill «فاضل 1 تحليل مجاني» opens Checkout (`Home.tsx:195-199`). A confused student who taps it lands on a payment page (review 25 #15, still open).

---

## 3. Repeated or competing asks on Home

**Populated Home with no exam date** (screenshot `home.png`, 3 subjects, 337 words, 47 controls): the date is asked **three times above the fold, plus once per subject card.**
1. `ExamClockBar` «امتحانك إمتى؟ حط الميعاد…» → Schedule page (`ui/ExamClockBar.tsx:23-30`, rendered at `Home.tsx:211`)
2. `ExamPath` next step «📅 حدد ميعاد الامتحان» → plan tab (`lib/nextStep.ts:57`, forced first by `ui/ExamPath.tsx:57`, at `Home.tsx:244`)
3. `HoursPlan` «⏳ فاضلّك كام ساعة على الامتحان؟» with 7 chips (`ui/HoursPlan.tsx:70-95`, at `Home.tsx:247`)
4. Subject board cards each say «📅 من غير ميعاد»
5. Earlier, StartGate step 3 already asked «ميعاد الامتحان (اختياري)» (`StartGate.tsx:514`)

The three Home asks write to **different places**: Schedule (`exams` table), the subject's `examDate` (via the plan tab), and `localStorage` `savedExamAt` + `addExam` (`HoursPlan.tsx:49-58`, `Home.tsx:132-137`). So one answer can leave the other two still asking.

**Queued Home:**
- «حط ميعاد امتحانك» (QueuedCard) and «فاضلّك كام ساعة؟» (HoursPlan) are the same question asked twice in a row.
- «اسأل في أي حاجة» appears twice: the QueuedCard button and the HomeAsk box.

**Empty Home after «مش معايا ملفات دلوقتي»** (`Home.tsx:217-250`): upload card, then hours card, then ask box. That is 3 primary-looking actions for a student who just said they have nothing.

**Other duplicates:**
- The goal is asked in Onboarding 3/3, shown as a chip with «غيّر» in the gate, and offered as «طريقك: … غيّره» for university students on gate step 1 (`StartGate.tsx:324-329`).
- Telegram is offered on Ready (`Ready.tsx:95`) and in Home's «⋯ حاجات تانية» fold.

---

## 4. The one-path proposal

**Target:** at most 3 decisions before value, and value that does not need an AI call.

### Minimal first-run flow (behind `FIRST_RUN_V3`)
1. **«ابدأ» → sign-in (decision 1: Google or email).**
   - Inside in-app browsers, the escape URL carries `&signin=1`, and Landing opens the sheet when it sees it.
   - Password-first. A failed sign-in on an existing account offers «نسيت كلمة السر؟» explicitly instead of firing a code automatically.
2. **One profile screen (decision 2: «إنت فين؟»).**
   - Name (prefilled from Google), the stage tiles, and the grade, or university + faculty for university students.
   - Age and guardian checkbox, plus the contact consent, merged into one line: «أنا 18+ / ولي أمري موافق، وموافق إن توقّع يكلّمني بخصوص حسابي».
   - That keeps the legal asks with fewer taps. The track must stay valid, because `App.tsx:398` gates `ready` on `decodePlace(p.track)` (`lib/studentProfile.ts:15-19`).
   - Governorate becomes optional; `decodePlace` already accepts a school place without `gov`.
   - Goal defaults to the level's typical target, asked later on Ready.
3. **Upload (decision 3: one tap, «📸 صوّر صفحة» or «📄 ارفع ملف»).**
   - The subject name is asked inline right after the file is picked, in the same view.
   - The pledge becomes a one-line inline notice under the button: «بالضغط على ابدأ بتأكد إن الملفات دي مش امتحانات مسرّبة».
   - The intent defaults (exam file → papers, else map). Steps 2 and 3 of the gate are skipped.
   - The story moves to *after* the first Ready, or shows as a dismissible card.
4. **Value immediately, AI or not** (see below), then Processing, then Ready → Result.

The decision count drops from ≈9 to 3, and inputs from ≈16–22 to ≈7.

### The empty Home: one action
- Before any upload, Home shows **one card**: «📸 صوّر صفحة من كتابك أو ملزمتك — ونبدألك» with one button.
- Everything else (hours, ask, room) sits behind «⋯» until the first subject exists. With `FIRST_RUN_V3` on, hide `HoursPlan` and `HomeAsk` when `!focus`.
- Once a subject exists without a date, the **only** date ask is the ExamPath next-step card.
- `ExamClockBar` in mode `none` and the `HoursPlan` ask are suppressed until one of the stores has a date.
- One writer: `ExamClockBar`, `ExamPath` and `HoursPlan` all save through one helper that sets the subject's `examDate` **and** `addExam`.

### While the AI is queued: value with no AI call
Each of these was checked to need no Gemini request:
- **«خطة الساعات / خريطة الأيام»** from `lib/hoursPlan.ts` (`planForHours` is static) combined with the subject they just uploaded: «لحد ما التحليل يخلص: ده جدولك لحد الامتحان». This turns the existing HoursPlan into the queued-state hero instead of a competing ask.
- **«امتحانات دفعتك» from the batch bank** (`screens/Bank.tsx`, `server/src/bank.ts` `similarExams` is a DB search). Show the approved past exams for their subject/faculty right on the queue card: «لقينا 3 امتحانات قديمة لنفس المادة من دفعتك». This is also review 28's P0 #4.
- **Their own files, readable now.** The PDF pages and photos are already on the device (`StartGate` items). A simple viewer plus a checklist built from the PDF outline/TOC (pdf-lib, on device) gives «قسّم الملزمة لدروس وعلّم اللي خلّصته». Mastery marks carry into the analysis later.
- **Shared-analysis reuse** already runs before the AI call (`server/src/index.ts:519-522`, `agent/sharedAnalysis.ts`). Say so on the queue card when it hits, and pre-check it from the client so a classmate's cached analysis opens instantly.
- **The cached-answers path of «اسأل»** (`index.ts:1534-1536`): offer the 5 `ASK_STARTS` chips **only when they are cached**, or hide «اسأل» while every provider is resting.
- **DemoSample** (`ui/DemoSample.tsx`, static, marked illustrative) as a "this is what you'll get" preview with their subject name.
- **The whiteboard request** («شرح تفاعلي زي الدكاترة على سبورة»): `ui/Chalkboard.tsx` already exists. A small library of pre-written, cached board explanations for the top curriculum lessons per track needs no live AI and answers the only public suggestion.

---

## 5. Changes ranked by impact ÷ effort

Every change is additive, behind a flag modelled on the existing constants (`PROMISE_INTRO`, `HOME_V2`, `SUBJECT_MAPS` in `lib/config.ts` / `ui/PromiseIntro.tsx`). None deletes data, stored answers or old screens.

| # | Change | Flag | Impact | Effort | Notes |
|---|---|---|---|---|---|
| 1 | **Stop auto-sending email codes.** On `exists`, show «الحساب ده موجود — اكتب كلمة السر الصح، أو نسيتها؟» with Google/Chrome as the recovery path; hide the «بكود» link while the mail service is failing. Verify `PASSWORD_SIGNUP` in production. | `LOGIN_NO_AUTO_CODE` | Very high (the #1 problem today) | S | `EmailLogin.tsx:72-77,149` |
| 2 | **Reopen the sign-in sheet after the in-app → Chrome jump** (`&signin=1` in `escapeHref`, read in Landing). | `ESCAPE_REOPEN_SHEET` | High (most traffic is Reels) | S | `InAppEscape.tsx:18`, `Landing.tsx:105` |
| 3 | **Queued state gives real value:** the queue card leads with the hours/day plan for that subject plus the batch-bank exams for it. Hide «اسأل» and «ارفع مادة تانية» while providers are resting (expose `/api/health` provider status). | `QUEUE_VALUE` | Very high today | M | `QueuedCard.tsx:79-84`, `Home.tsx:214-229` |
| 4 | **Skip WelcomeStory before the first upload**; show it once after Ready (or never). | `PROMISE_INTRO=false` (already exists) | High | XS | `App.tsx:809` |
| 5 | **Collapse gate steps 2 and 3 into step 1:** default intent, inline subject name, one-line pledge notice, date asked later. | `GATE_ONE_STEP` | High | M | `StartGate.tsx:437-532` |
| 6 | **One date ask on Home** + one writer helper; hide `ExamClockBar` «none» and the HoursPlan ask while ExamPath shows «حدد ميعاد». | `HOME_ONE_DATE` | Medium-high | S–M | `Home.tsx:211,229,247`, `lib/nextStep.ts:57` |
| 7 | **Onboarding as one screen:** optional governorate, consents merged into one line, goal defaulted; persist the draft in `sessionStorage` so a reload doesn't wipe it. | `ONBOARD_ONE` | High | M | `Onboarding.tsx` (keep the old 3-step behind the flag) |
| 8 | **Empty Home = one card**; hours and ask behind «⋯» until the first subject. | `HOME_EMPTY_ONE` | Medium | XS | `Home.tsx:217-250` |
| 9 | **Credits pill opens an explainer sheet** instead of Checkout. | `QUOTA_SHEET` | Medium | S | `Home.tsx:195-199` (review 25 #15) |
| 10 | **Retry schedule aligned with the Gemini daily reset** (retry soon after the reset instead of 10/20/40 min into a spent quota), and an honest ETA on the card («غالبًا بكرة الصبح»). | server env `QUEUE_ALIGN_RESET` | Medium | S | `analysisQueue.ts:15` |
| 11 | **Cached whiteboard lessons** (Chalkboard + pre-written top lessons per track) as a no-AI «اشرحلي على السبورة». | `BOARD_LIBRARY` | Medium (answers the public request) | L | `ui/Chalkboard.tsx` |
| 12 | **Retire the `"new"` route from UI paths** (`Learn onUpload={openNew}` → open the gate). Keep `NewAnalysis` mounted as fallback. | `GATE_ONLY` | Low-medium | XS | `App.tsx:544-548,875` |

**Measure it.** The existing `trackVisit` events already cover each step: `signin_open`, `pw_login`/`pw_signup`/`otp_sent`/`otp_ok`, `ob_0..2`, `gate_0..2`, `hours_home_*`. Compare the step-to-step conversion per flag for a week before switching the default.

_Screenshots (local only): `/tmp/claude-0/-home-user-ai/a759c989-0266-559b-ad98-c70d7e4b2279/scratchpad/ux/*.png`._
