# 27 — Learning-science audit (expert #27)

I audited the code itself, not the docs. Defects 1 and 2 were reproduced by running the real `plan.ts` and `srs.ts` in scratch scripts. Points that docs 04, 18 and 20 already raise are repeated here only where the code still has not fixed them.

## 1. Scorecard

| Technique | Status | Evidence |
|---|---|---|
| Retrieval practice | **Well** | The mock exam, Q-bank, lecture quiz, drill mode (`server/src/prompts.ts:150`) and "think first" cards (`CardsTab.tsx:47`) all make the student recall. |
| Spaced repetition (cards) | **Weak** | It is Leitner with intervals 0/1/3/7/16 days (`srs.ts:8`). Grading is only right/wrong (`srs.ts:44`) and intervals ignore the exam date. Lecture cards never enter the SRS; they live in component state only (`LectureStudio.tsx:199`). |
| Spacing in the plan | **Broken** | See defect 1. |
| Interleaving | **Weak** | Only the drill mode mixes topics. The card queue is sorted by probability, so it is blocked by topic (`srs.ts:34`). |
| Mastery learning | **Missing** | "Mastery" is a 3-button self-rating (`Result.tsx:247`, `types.ts:71`). It is never measured and never gates anything. |
| Calibration | **Missing** | The student is never asked how confident they are. `confidence` exists only for the analysis itself (`Result.tsx:76`). |
| Feedback loop | **Open** | Mock answers live only in `useState` (`Result.tsx:286`). Q-bank scores are never read back; its weak-topic filter uses the self-rating (`QBankTab.tsx:98`). |
| Elaboration | **Well** | Feynman and Socratic modes (`prompts.ts:148-149`) and "why…?" cards (`prompts.ts:26`). |
| Worked examples | **Partial** | Model answers show steps, but there is no fading. |
| Dual coding | **Partial** | LectureStudio has a mind map and a podcast (`prompts.ts:137,139`). Core cards are text only. |
| Desirable difficulty | **Partial** | Socratic mode withholds the answer. On written mock questions the student can open the model answer before submitting (`Result.tsx:391`). |
| Pretesting | **Missing** | Nothing asks questions before a "learn" task. |
| Streaks | **Weak** | Card reviews don't count toward the streak (`achievements.ts:17-22`), and there is no streak freeze. One badge rewards *self-rating* "strong" ten times, which rewards overconfidence (`achievements.ts:51`). |

## 2. Top 8 defects

**1. Plan reviews never arrive (ran).** `buildPlan` is re-anchored on today on every call (`stats.ts:18-20`, `Result.tsx:409`). It ignores `done`, and nothing records when a topic was learned.
- In a run with 12 topics from Nov 1 to Nov 12, "today" was `learn:t0` alone every day. t0's reviews stayed 2 days ahead.
- After rating t0 "strong", `learn:t1` became the permanent "today". t0's reviews kept bouncing between the 17th and the 18th.
- If no exam date is set, the deadline is always 14 days away (`stats.ts:19`).

*Fix:* store `learnedAt[topic]` when a learn task is ticked. Schedule expanding reviews from that date, with each gap at most 10–20% of the days left (Cepeda 2008, doc 04 §5). Drop learn tasks that are already done, and carry missed tasks forward.

**2. "لسه" traps the student on one card (ran).** A missed card goes back to box 1, due today, and the probability sort puts it first again. Four presses showed `c0,c0,c0,c0`. *Fix:* re-insert a missed card about 5 positions later and shuffle the due queue across topics.

**3. Self-rated mastery drives everything.** The plan's priority, the Q-bank's weak filter, Next-step and the badges all read `item.mastery`. *Fix:* measure mastery as a weighted accuracy over mock, Q-bank, drill and card outcomes. Every question already carries a `topic_id` (`schemas.ts:113`). Keep the self-rating only as a prediction to compare against (feature A).

**4. Mistakes never come back for re-study.**
- Mock attempts are thrown away.
- The bubble-sheet report shows only where the time went (`BubbleSheet.tsx:58-68`). Doc 18 #4's analysis of which question types the student gets wrong is marked ✅ there but is not in the code.
- The Q-bank prompt includes neither past misses nor past stems (`engine.ts:425`).

*Fix:* persist `attempts[]` as {item, topic, type, correct, confidence, seconds}. Route each wrong answer to an error log, then a card, then a re-test 1 and 3 days later.

**5. Explanations are paywalled exactly when they matter most.** Free users see only right or wrong (`Result.tsx:381`), and the bubble-sheet key is hidden (`Result.tsx:293`). A score without an explanation teaches the least (Butler & Roediger 2008). *Fix:* explain the first 3 wrong answers for free, and gate volume instead.

**6. The mock gets contaminated.** `tutorContext` puts the mock questions *and their answers* into every tutor and Q-bank prompt (`tutor.ts:20-24`), so practice can recycle the final mock. "Retry" also re-serves the same fixed set (`Result.tsx:349`). *Fix:* keep the mock out of that context. Generate a fresh parallel form for each retry. Schedule mocks at 60% and 85% of the run-up as well as at the end.

**7. Drill mode forgets and burns quota.** Each answer costs one tutor credit, and free users get one a day (`index.ts:325`). History is cut to 10 turns (`api.ts:252`), so the running score and the no-repeat rule are lost after 5 questions. Results are never saved. *Fix:* charge once per 10-question session, keep the drill state on the client and send it with each turn, and log outcomes to `attempts`.

**8. The SRS is crude.** The 16-day cap and binary grading suit neither a 4-month term nor the last week before the exam. Card ids are array positions (`srs.ts:24`), so regenerating the analysis scrambles the review history. *Fix:* move to FSRS-lite with Again/Hard/Good/Easy grades. Bound intervals so every card is seen in the final week. Use stable hashed ids.

## 3. Four new features

**A. «واثق؟» confidence tags and a calibration mirror.**
- *Research:* certainty-based marking (Gardner-Medwin, UCL Medical School); Brainscape's confidence rating; the hypercorrection effect, where confident errors are the ones fixed best (Butterfield & Metcalfe 2001).
- *Screen:* every mock, bubble-sheet and Q-bank item gets three chips: متأكد / شاكك / بخمّن.
- *Result:* a 2×2 grid with "confident and wrong" on top, and per topic the self-rating against measured accuracy (for example «قايل قوي في الكهربية وجبت 40%»).
- *AI:* explains the confident-wrong items first and names the misconception behind each.
- *Data:* `attempts.confidence`.
- *Framing:* a study tool, not exam tactics. Thanaweya marking is not negative.

**B. «دفتر الأخطاء» error log plus exam wrapper.**
- *Research:* exam wrappers (Lovett, Carnegie Mellon); successive relearning (Rawson & Dunlosky); the mistake log common in GCSE and A-level revision.
- *Screen:* every wrong attempt is logged automatically. After a mock, a 3-question wrapper asks why: didn't know / misread / careless / ran out of time.
- *Loop:* each entry becomes a card plus a twin question on days 1, 3 and 7. It leaves the log after 2 correct twins in a row.
- *AI:* writes an isomorphic twin (same idea, new numbers or context) and tags the error type.
- *Data:* `errors[]` {cause, twinsCorrect}.

**C. «فرّغ دماغك» blurting (free recall).**
- *Research:* free-recall practice beat concept mapping (Karpicke & Blunt 2011); "blurting" is a staple of UK GCSE revision.
- *Screen:* pick a topic, then a 3-minute timer and a blank page (typed or photographed). The result lists the points recalled ✓ and missed ✗.
- *AI:* matches the page against `key_points` and the lecture `sections`, and turns each missed point into a card.
- *Placement:* the default opening step of every plan "review" task.

**D. «كمّل الحل» pretest plus faded worked examples** (math, physics, chemistry, engineering, accounting).
- *Research:* the pretesting effect (Richland, Kornell & Kao 2009); worked examples and fading (Sweller; Renkl & Atkinson 2003).
- *Screen:* a learn task opens with 3 pre-questions, and errors are expected. Then a fading ladder: a fully worked example, then the last step blank, then two steps blank, then a problem the student solves alone and photographs.
- *AI:* builds the ladder from one `model_answer` and grades each step with GRADE_SYSTEM.
- *Fit:* Thanaweya numeric MCQs and university problem-based finals.
- *Data:* per-step grades, logged to `attempts`.
