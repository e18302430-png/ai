# 34 — Parents, teachers ("مستر"), Azhar (expert 34, Nov 2026)

Method: code reading + demo at 127.0.0.1:5181 (390x844, screenshots in scratchpad `e34/`). Only points not already covered (or still unfixed) in 01–24. "verify" = could not confirm from an official source.

## 1. Parent (the payer): top 5 gaps

1. **The parent report is a manual, student-pushed `wa.me` link, and it's hard to find.** `app/src/screens/Tools.tsx:245-308` builds a text and opens WhatsApp. Nothing is scheduled. The saved `parent_whatsapp` (`cloudData.ts:97`) is never used by the server (`reminders.ts` emails only the student). In the demo it is tile 13 of 14 in Tools (`04-tools.png`). → Fix: a server-scheduled weekly send (Friday 8pm) once the student and parent have both opted in, plus a home-card nudge "ابعت تقرير الأسبوع لماما/بابا".
2. **The report has no proof of progress.** It contains only minutes, tasks, streak and mastery %. A new user sees "0د / 0 / 0 / 0%" (`05-parent.png`), which reads as a failure message to whoever paid. → Fix: show week-over-week change, mock-exam scores, topics closed vs. remaining, days to exam, and the predicted-score band (12-market #11). Don't send anything until the student has at least 1 study session.
3. **Guardian consent is self-attested by the minor.** `Onboarding.tsx:94-95`: "ولي أمري عارف وموافق". The local/demo path skips onboarding entirely. Yet the landing FAQ claims "التسجيل لأقل من 18 بيتطلب موافقة ولي الأمر" (`Landing.tsx:158`). → Fix: for minors, send a one-time OTP or confirm link to the parent's WhatsApp ("ردّ بـ «موافق»"). Store `guardian_verified_at`. Until then, soften the FAQ wording.
4. **Anti-cheating is a single global window.** `server/src/limits.ts:59` reads one `EXAM_BLACKOUT` env list. Azhar papers start days before Thanaweya (17 §2.2), the Baccalaureate has 2 sittings, and university students get blocked for no reason. → Fix: blackout per system (`thanaweya|bac|azhar`), keyed by the student's `track`. Publish the schedule on a public "وقت الامتحانات المنصة بتقف" page that parents can see. Verify which endpoints are covered (`index.ts:251,313,464`). Scan, grade and lecture all solve questions.
5. **There is no screen-time or "value" view for parents.** → Fix: a monthly "فلوسك راحت فين" line (`250 ج ÷ hours studied = X ج/ساعة vs. a 150 ج حصة`) and a quiet-hours setting (no push after 11pm). Focus minutes already exist in `focus.ts`, so this costs little.

**Weekly parent report spec.** Trigger: Friday 20:00 Cairo, only if `parent_consent && guardian_verified && sessions≥1`. Channel: WhatsApp Business template (Meta needs a pre-approved template). Fall back to the current `wa.me` link. The student sees a preview first and can skip a week (keeps the trust from 08 #11). Exact text:

```
السلام عليكم يا {اسم_ولي_الأمر} 👋
تقرير {اسم_الطالب} الأسبوعي من «توقّع» ({من}–{إلى}):

⏱ ذاكر {س} ساعة و{د} دقيقة ({+/-}{فرق} عن الأسبوع اللي فات)
📅 ذاكر {n} أيام من 7
✅ خلّص {x} موضوع من {y} في خطة {المادة الأهم}
📝 امتحان تجريبي: {درجة}/{من} في {المادة} (كان {درجة_سابقة})
⚠️ محتاج تركيز في: {موضوع1}، {موضوع2}
🎯 فاضل {أيام} يوم على امتحان {المادة}

ده تقرير تلقائي بموافقة {اسم_الطالب}. للإيقاف ابعت «إيقاف».
```

Leave out ranking against classmates, chat content and exact login times. Never shame.

## 2. Teacher mode «وضع المستر»: spec

Today a teacher can only pick "مدرس" as a role in Suggestions (`Suggestions.tsx:28`). Turn the teacher into the distribution channel:

- **Upload:** the teacher's own ملزمة, past شامل/quiz papers and a "توقعات المستر" list. These become a *teacher pack* that is private to the teacher's students. It is never added to the public bank.
- **Join code:** `MR-XXXX`, printed on the ملزمة and posted in the center's WhatsApp group. A student who joins gets the teacher's pack preloaded, with the analysis already done.
- **Teacher dashboard (aggregate only):** class heatmap of weak topics, % who did this week's homework quiz, a ranked list of the questions students got wrong most, and a "who went quiet 7 days" list (names only if the student opted in at join). Teachers do **not** see chat or files.
- **Homework:** the teacher assigns a quiz generated from their own pack, and it is auto-graded. Written answers go through GradeBox, so the teacher saves correction time.
- **Earning:** 25% revenue share on every paid student who joins with their code (09 #5), paid monthly via InstaPay. Or free Pro plus a center-branded PDF export. Monthly payout dashboard.
- **Branding:** "بالتعاون مع مستر {الاسم}" inside the teacher's pack. The platform stays «توقّع».

**Risks:** (a) leaked or "توقعات" packs get sold as leaks → the existing leak-trace (`AdminStudents.tsx:218`) watermarks teacher packs too; teacher terms forbid any *current* exam content. (b) A teacher can push students to cram only "the expected" topics → the coverage plan stays mandatory. (c) Students may not want teachers to see them → per-student visibility toggle. (d) Rev-share is a payments/tax burden → start with free Pro, add cash rev-share after 20 teachers. (e) MoE hostility to private lessons (سناتر) → frame it as a "homework & revision tool", never as center promotion in-app.

## 3. Azhar: defects and fixes

| # | Where | Defect | Fix |
|---|---|---|---|
| A1 | `app/src/lib/subjects.ts:77,83` | `الفقه` has no madhhab. Azhar institutes teach fiqh by the student's madhhab (حنفي/شافعي/مالكي; Hanbali availability: verify). Questions mixing madhhab rulings give wrong "model answers". | Add a madhhab picker for Azhar tracks and pass `madhhab` into `facultyStyle`/`examSpecHint`. Subject label: `الفقه (المذهب الشافعي)`. |
| A2 | `subjects.ts:80` (AZ_SCI) | Science track has Biology only. 17 §2.2: **الأحياء أو الجيولوجيا** (choice). | Add `الجيولوجيا (اختيار)` and mark both as a choice. |
| A3 | `subjects.ts:81,89` | AZ_LIT is reused for 2nd year, so 2nd-year literary gets `الإحصاء`. Statistics was added to **3rd** literary (17 §2.2). `العروض والقافية` per grade: verify. | Use separate `AZ_LIT2`/`AZ_LIT3` arrays. |
| A4 | `subjects.ts:79,88` | 2nd-year science reuses the 3rd-year math branches (جبر وهندسة فراغية/تفاضل/استاتيكا/ديناميكا). verify against the 2nd-year Azhar books. | Per-grade math list. |
| A5 | `subjects.ts:83,90` | Azhar G1 counts 5 separate sharia subjects + 4 Arabic subjects as "counted". The official grouping into one "التربية الدينية" subject (17 §2.1) is unpublished. | Mark as verify in the UI. Keep them as study subjects but hide "counted" badges for Azhar G1. |
| A6 | `server/src/prompts.ts:41`, `tutor.ts:9` | The level label is always "Thanaweya Amma (… final year)", including for Azhar, Bac and grades 1–2. | Derive the label from track: "Al-Azhar secondary, grade N" etc. |
| A7 | `prompts.ts:58-59`, `faculty.ts:23` | Azhar G1 math/science follow the **Baccalaureate** spec (50/50), but the prompt says "MCQs … in ministry style". | If Azhar G1 and a cultural subject → use the Bac spec. Sharia/Arabic subjects → Azhar booklet style. |
| A8 | `prompts.ts:98` (TUTOR) | Chat is always in عامية, and "outside your material" general answers are allowed. For sharia that turns the tutor into a mufti. | See rules R1–R2. |
| A9 | `prompts.ts:139` | The lecture podcast is "fun … playful" for *every* subject, and verses go to Azure TTS (`tts.ts:100`, "Cairene accent"). | R4. |
| A10 | `prompts.ts:89` (SCAN) | "Fix … spelling slips" could "normalise" Uthmani rasm (e.g. الصلوٰة→الصلاة). | R3. |
| A11 | `prompts.ts:109` (QBANK) | MCQ "plausible distractors" can produce altered Quran wording or hadith wrongly attributed to the Prophet. | R5. |

**Respectful-handling rules** (add as a `RELIGIOUS_RULES` block whenever `family==="azhar"` or the subject matches قرآن|تفسير|حديث|توحيد|فقه|عقيدة|تربية دينية, including general Thanaweya religion):
- **R1 No fatwa.** Answer only from the student's book: "الحكم في كتابك على المذهب {x}: …". For personal or real-life rulings, reply "اسأل شيخك أو دار الإفتاء" with no opinion.
- **R2 Register.** Explaining in عامية is fine. Verses, hadith, متون and definitions are quoted in fusha with tashkeel exactly as printed, never paraphrased into عامية. Use ﷺ / رضي الله عنه conventions.
- **R3 Quran text is immutable.** Never "correct" it. Always tag verses `{سورة:آية}`. If OCR confidence is low, show "⚠ راجع الآية من المصحف" rather than guessing.
- **R4 Audio.** No jokes or banter in sharia podcasts (tone: "respectful study circle"). TTS **skips** Quranic verses and says "(الآية في الكتاب)". Hadith matn is read only after a human check.
- **R5 Questions.** No MCQ whose options are variants of a verse or hadith wording, and no invented isnad/attribution as a distractor. Use "اذكر الشاهد / أكمل من حفظك" (graded against the book) and fiqh/tawheed conceptual MCQs instead.
- **R6 Disputed matters.** Present only the book's view, plus "الراجح كما في المقرر". No sectarian comparison beyond the syllabus.
- **R7 Feedback button.** "ملاحظة شرعية" routes to a human Azhari reviewer, separate from the generic "wrong answer" queue.

## 4. Top 3 new features

1. **«حفظ المتون والشواهد» (Azhar memorisation track).** The student picks a range (verses, hadith, ألفية شواهد, أبيات النصوص). SRS cards (existing `srs.ts`) show cloze by *whole word* only, with the text always from the uploaded book. A voice-recitation check uses STT to compare against the text and highlights missed words (never tajweed grading; label it "مراجعة حفظ"). Daily target, plus a line in the parent report: "سمّع 12 آية / 4 شواهد".
2. **Verified parent link «ولي الأمر».** An OTP-confirmed parent number (fixes gap 3) gets a read-only weekly report (§1). The parent can pay from it (reusing `parentPayText`, Checkout:146) and get an alert "مذاكرش 3 أيام" (student opt-in). The student can see exactly what is shared, at any time.
3. **«كود المستر» classroom.** The §2 MVP: join code + teacher pack + aggregate weak-topic heatmap + weekly auto-graded homework. Success metric: students acquired per teacher per month. Pilot with 10 teachers across Thanaweya chemistry/physics and Azhar نحو before adding payouts.
