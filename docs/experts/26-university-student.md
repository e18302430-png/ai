# 26 — University students: Kasr Al-Ainy Med 3, Cairo Engineering, Ain Shams Commerce

I clicked through the local demo at 390 and 1280 px; screenshots are in `/tmp/claude-0/-home-user-ai/a759c989-0266-559b-ad98-c70d7e4b2279/scratchpad/e26/`. The demo AI returns canned physics data, so I could not judge content quality or output language. Tags: **[obs]** = seen in the app, **[code]** = read in the code.

## 1. Verdicts
- **Med:** a 300-slide deck either exceeds the size cap or yields about 10 MCQs. Question bank and tutor work from a short digest, not the slides. ChatGPT with the PDF attached wins on volume.
- **Engineering:** you can't photograph a past-paper problem, formulas show as plain text, and problems have no answer check. For past-paper practice, ChatGPT is better.
- **Commerce:** the batch library fits a 2,000-student batch well, but free-text subjects and no year, section or professor filter scatter it.

## 2. Top 10 defects
1. **Lecture Studio results vanish when the subject has no analysis [obs].** Upload → result → Home → back showed 0 lectures (`50/51-studio-*.png`). The result lives only in component state (`LecturePage.tsx:13-22`), but a quota unit is still charged. *Fix:* auto-create a subject shell and save the lecture to it.
2. **Large files fail with the wrong message [code; curl returned 413].**
   - Limits: 22 MB total per request in cloud mode (`index.ts:33`, `cloud.ts:221`), 10 MB per file locally. Nothing checks size in the browser before upload (`LectureTool.tsx:177`, `NewAnalysis.tsx:128`).
   - `too_large` shows as "try a clearer PDF" (`LectureTool.tsx:186`).
   - The hint under the PDF button gives the audio limit: "25 MB, about 90 minutes" (`LectureTool.tsx:262`).
   - PPTX and DOCX are rejected (`index.ts:33`).

   *Fix:* pre-check sizes; split PDFs in the browser with pdf.js into about 40-page chunks; extract PPTX slide XML in the browser; add resumable Storage uploads up to 100 MB.
3. **Same-size pack whatever the length [code inference].** One call with a 40k-token output cap (`engine.ts:458-479`). The schema fixes 6-10 quiz questions, 10-20 cards and a 3-5 minute podcast (`schemas.ts:270-279`). *Fix:* one pack per page range, merged; about 1 MCQ per 3 slides; a "more on this section" button.
4. **Question bank and tutor see only an 18k-character digest [code; doc 19 still unfixed].** The context is 25 topics × 6 points plus 12 mock questions (`tutor.ts:7-25`, used at `index.ts:320` and `index.ts:431`). Saved `extras.lectures` are never included, so detailed recall MCQs are impossible. *Fix:* store page excerpts and lecture sections, and retrieve them by topic.
5. **The per-IP cap also blocks paying students [code + obs].** `guard.acquire(ipOf(req), false)` (`index.ts:157`) with `perIpPerDay = 6` (`guard.ts:14`). On campus Wi-Fi or carrier CGNAT, the 7th student that day gets a "server busy" message; I hit `ip_limit`. *Fix:* pass the paid flag and key the limit by user.
6. **No year, exam type or exam scope [code].**
   - The track sent is only "faculty — university" (`NewAnalysis.tsx:166`).
   - The medicine style asks for licensing-exam vignettes even from a 1st-year anatomy student (`faculty.ts`).
   - The file label field has `inputMode="numeric"` (`NewAnalysis.tsx:395`), which blocks typing "Midterm 2023".

   *Fix:* a year chip; midterm / final / practical / oral; a lecture-range picker; separate preclinical and clinical styles; remove `inputMode`.
7. **No incremental update [code].** Files are deleted after analysis and paid users get 8 analyses per term (`limits.ts:28`). Adding week 6 means uploading everything again and spending a full analysis. *Fix:* "add files to this analysis", re-ranked for about 0.25 credit.
8. **Recordings don't fit a university term [code].**
   - Recordings are capped at 25 MB per part (`index.ts:59`).
   - Each part becomes a separate lecture (`LectureTool.tsx:193`) and costs one of 40 audio credits per term, so a med student runs out in about 3 weeks.
   - The silent cap of 30 lectures per subject drops the oldest (`LecturePage.tsx:20`, `Result.tsx:640`).

   *Fix:* merge parts with offset timestamps; charge per hour; give lectures their own table.
9. **Engineering has no solver [obs].** The tutor takes text only, with no file input (`63-tutor-m.png`). There is no KaTeX. Question-bank problems only say "solve on paper" (`62-qbank-m.png`). *Fix:* a photo input in the tutor, KaTeX, and a numeric answer box checked within ±1%.
10. **Library and catalog fragmentation [obs + code].**
    - Bank uploads have no year or section field, and the subject is free text (`Bank.tsx:121-135`).
    - The professor is stored but can't be filtered (`index.ts:745-755`).
    - The faculty list isn't filtered by university: AUC lists «طب بشري» (`03-uni-medicine.png`; doc 16 still unfixed).
    - Cairo University is only under Giza (`catalog-data.json:510-515`), but onboarding requires a governorate (`Onboarding.tsx:131-146`).

    *Fix:* canonical subject IDs per university/faculty/year with aliases; professor and section filters; campuses listed in more than one governorate.

**Small:**
- The next-step card shows "most likely topic (0.95%)" (`nextStep.ts:58`, `20-map-m.png`).
- University screens use school wording: «المدرس», «ملزمتك», «مدرّسك الخاص».
- The pricing page says "300 pages", but each request costs one unit and the error message says "300 lectures".

## 3. Three new features
1. **Exam-scope vault.**
   - One permanent vault per subject; every PDF, PPTX and recording is indexed by page and timestamp.
   - The student picks the exam ("Midterm L1–L6", "Final", "Practical") and its date.
   - Prediction, question bank, tutor and plan then cover only that scope, with citations like "Path L9 p.147".
   - Each new lecture re-ranks topics for a fraction of a credit.
   - ChatGPT forgets between chats, and NotebookLM has no notion of exam scope or date.
2. **Past-paper recurrence radar with a batch answer key.**
   - Clusters past MCQs and problems from all years and the library into near-duplicates (embeddings plus normalised numbers): "same question: 2019, 2021, 2023" or "same problem, new numbers".
   - The batch votes on the answer key; if the votes and the AI's blind answer disagree, the question is flagged "disputed".
   - Exports a sheet of the repeats.
   - It exploits how often Med and Commerce exams recycle questions, which a single chat can't see.
3. **Print-ready high-yield booklet (ملزمة).**
   - Rebuilds the student's own 300-slide PDF at 6 slides per A4 page.
   - Each slide gets 1–3 yield stars, a «🔥 الدكتور قال مهم 23:14» badge and its count of linked questions.
   - Low-yield slides are greyed out, and a final page lists 30 MCQs keyed to slide numbers.
   - Output is under 5 MB and watermarked: ready for the copy shop and Telegram.
   - Neither ChatGPT nor NotebookLM gives you back your own deck, annotated.
