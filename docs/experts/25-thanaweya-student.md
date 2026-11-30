# 25 — A Thanaweya Grade-3 Student Walks the App (expert 25)

**Persona:** Youssef, 17, 3rd secondary (علمي رياضة), Mansoura. He studies on a mid-range Android phone and already uses free ChatGPT and YouTube teachers.

**What I walked through** (local demo, 390×844 viewport): landing → home → Physics analysis → result tabs → mock → tutor → exam night → studio → schedule → tools → bank → checkout.
- Screenshots: `/tmp/claude-0/-home-user-ai/a759c989-0266-559b-ad98-c70d7e4b2279/scratchpad/e25/`.
- The demo skips onboarding, so I reviewed it in code only.
- The AI output is canned, so I judged flows and copy, not answer quality.
- Only findings new to experts 15–24, or still unfixed in code.

## 1. Verdict
- **Would I pay 250 EGP?** Not today. Checkout says the subscription runs only to **31 Jan 2027**, but my exam is in June. Also, the "locked" content is only blurred, so I can get around the paywall.
- **Would I come back tomorrow?** Maybe, for the plan. But by day 2 it feels fake: it assumes my exam is in 14 days and that I study one subject for 2 hours a day.
- **Would I share it?** Only the challenge link. There is no number about *me*, like a predicted total or a national rank, worth screenshotting.

## 2. Top 10 defects (ranked by impact)

**1. The paywall is cosmetic.**
- **Evidence:**
  - Both `/api/analyze` paths return the full `result` (`server/src/index.ts:168-169`; the cloud path goes through it at `:204-210`).
  - Locked topics are rendered and then blurred (`Result.tsx:149-171`, `index.css:410`).
  - The page's `innerText` lists all 9 topics with their key points, while the screen blurs them (`08-r1.png`).
- **Fix:**
  - For unpaid users, send topics beyond `FREE_TOPICS` as `{id, pct_bucket}` only.
  - Strip locked `model_answer`/`correct_option`.
  - Serve the full result from `GET /api/analysis/:id/full`, gated on `paid_until`.

**2. Term pricing contradicts Grade 3.**
- **Evidence:**
  - Checkout says «للترم كله — لحد آخر امتحان · شغال لحد ٣١ يناير ٢٠٢٧» (`24-checkout.png`, `lib/config.ts:47`).
  - Grade 3 has no January exam, so a student who buys in December pays twice before June.
- **Fix:** For `g3:*`/`bac2:*` tracks, set `paid_until = 31 Jul` and change the copy to «لحد آخر امتحان ثانوية عامة».

**3. The tutor, the feature that competes with ChatGPT, is hidden.**
- **Evidence:** The result page has a 9-tab strip with no scroll hint (`Result.tsx:91`). At 390px, «اسأل توقّع» sits at x=−68..16, off-screen (`23-tabbar.png`).
- **Fix:**
  - Pin an «اسأل عن أي حاجة في الفيزياء…» bar on every result tab.
  - Cut the strip to 4 tabs plus «المزيد».

**4. The tutor is still text-only** (unfixed since expert 20 #1 and 21 #3).
- **Evidence:** `TutorTab.tsx` has no camera, file or mic input. «صحّحلي» grades my own answer, but it won't solve a photographed question, and that is my main reason for using ChatGPT.
- **Fix:** Add a 📷 button that sends the image plus the analysis context to `tutorAnswer`. Tag each reply with its topic and probability.

**5. The Thanaweya flow assumes a "same teacher" exam, but Thanaweya is national.**
- **Evidence:**
  - `i18n.ts:82-83`: «التوقع بيبقى أدق لما الامتحانات كلها لنفس الممتحن».
  - The home screen says «امتحانات السنين اللي فاتت لنفس المدرس» (`04-home.png`).
  - The Studio consent text asks about «الدكتور/المدرس».
- **Fix:** For the thanaweya level:
  - Hide the teacher field.
  - Label past papers «امتحانات الوزارة والنماذج الاسترشادية».
  - Add a «ملزمة مدرّس السنتر» file kind for emphasis signals.

**6. The Thanaweya library is empty.**
- **Evidence:**
  - The Bank promises «امتحانات الوزارة الرسمية للثانوية» (`Bank.tsx:181`).
  - It defaults to «جامعة» (`Bank.tsx:20`, `16-bank-top.png`).
  - `ALL_MIGRATIONS.sql` seeds no bank rows.
- **Fix:** Seed the public ministry papers 2015–2026 for each g3 subject. The auto-attach UI already exists (`NewAnalysis.tsx:325-336`).

**7. The default 14-day exam date buries the "aha" moment.**
- **Evidence:**
  - `lib/plan.ts:33` falls back to 14 days (`10-plan.png`: «فاضل 14 يوم»).
  - The result opens with «حدد ميعاد الامتحان» (`07-proc-1.png`), which pushes the top topic below the fold.
- **Fix:**
  - Keep an admin-editable timetable per track × subject and prefill `examDate`.
  - Make the first card the #1 topic plus its reason.

**8. The plan has no daily budget.**
- **Evidence:**
  - One subject's plan is 85–115 min/day (`10-plan.png`).
  - `PlanAll.tsx:7-16` just concatenates the subjects: 7 subjects ≈ 11 h/day on top of دروس.
  - There is no hours-per-day setting anywhere.
- **Fix:**
  - Ask once «عندك كام ساعة مذاكرة في اليوم غير الدروس؟».
  - Split that time across subjects by topic weight × days left to each exam.

**9. The free tier is too thin to beat free ChatGPT.**
- **Evidence:**
  - `limits.ts:12-15`: 1 analysis and 5 tutor questions in total, then 1 per day.
  - Paid users get only «15 سؤال يوميًا» (`24-checkout.png`).
- **Fix:**
  - Free users get the top 3 topics of *every* profile subject, built from the seeded papers with no upload.
  - Free users get 10 tutor questions/day for their first 3 days.
  - Paid users get ≥40/day on Flash-Lite.

**10. MCQ options are never shuffled.**
- **Evidence:** `engine.ts:249-250` and `:432-433` verify answer keys but never permute options, and no shuffle exists in `server/src`. Risk: LLM keys cluster early; on an 85%-MCQ exam students learn the pattern.
- **Fix:** After `verifyMcqKeys`, shuffle the options with Fisher–Yates and remap `correct_option`, in both the mock and the qbank.

## 3. Three new features that beat ChatGPT

**A. «مجموعك المتوقع»: predicted total score and التنسيق**
- **What the screen shows:**
  - A headline like «287/320 (±9)», plus a bar per subject.
  - «كليات في متناولك»: faculties within reach of last year's cutoffs (e.g. هندسة المنصورة, 2.1% away).
  - «أرخص 12 درجة»: the topics with the most marks per study hour.
- **What the AI does:**
  - Every mock, drill and bubble-sheet answer updates per-topic mastery.
  - The predicted total is mastery × predicted topic weight, with a confidence band.
- **Why ChatGPT can't:** It has no memory of my performance, no topic weights and no cutoff table.

**B. «كشكول أخطائي»: a misconception notebook**
- **What the screen shows:** One card per recurring trap, e.g. «بتخلط بين كثافة الفيض وشدة المجال — 4 مرات». Each card shows my wrong answers and a «5 أسئلة فخ» button.
- **What the AI does:**
  - Classifies each wrong choice by the misconception behind its distractor.
  - Generates trap questions and schedules them in the SRS.
  - Prints «أخطائي الـ12» on the exam-night sheet.
- **Why ChatGPT can't:** Every chat starts from zero.

**C. «امتحان الجمعة القومي»: a weekly live national mock**
- **What the screen shows:**
  - Every Friday at 8 pm, one timed bubble-sheet paper per track for all g3 students.
  - Afterwards: «ترتيبك 1,204 من 38,500 — الدقهلية: 212», with per-subject percentiles.
  - A shareable rank card that shows the rank, never the answers.
- **What the AI does:**
  - Builds the paper from the aggregate prediction map (seeded papers × cohort weights).
  - Keys it with `verifyMcqKeys` plus the shuffle.
  - Explains each student's lost marks and links them to their كشكول.
- **Why ChatGPT can't:** It has no cohort, no rank and no appointment. Network effect plus a shareable screenshot.
