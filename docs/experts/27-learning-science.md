# 27 — Learning-science audit (expert #27)

Scope: what the code actually does, checked against the cognitive-science evidence (Dunlosky et al. 2013; Roediger & Karpicke 2006; Cepeda et al. 2006/2008; Rohrer & Taylor 2007). I ran the two biggest defects (marked "ran") from scratch-pad scripts against the real `plan.ts` and `srs.ts`. Points already covered in docs 04, 18 and 20 are listed only where they are **still unfixed in code**.

## 1. Scorecard

| Technique | Status | Evidence |
|---|---|---|
| Retrieval practice | **Well** | Mock exam, Q-bank, lecture quiz, the drill tutor mode (`server/src/prompts.ts:146`), and cards that say "think first" (`CardsTab.tsx:47`) |
| Spaced repetition (cards) | **Weak** | Leitner with 5 boxes and intervals of 0/1/3/7/16 days (`srs.ts:8`), graded only right/wrong (`srs.ts:44`). The cap does not depend on the exam date. Lecture-studio cards are never put into the SRS (`LectureStudio.tsx:199`, held in component state only) |
| Spacing in the plan | **Broken** | See defect 1 |
| Interleaving | **Weak** | Only the drill mode mixes topics. The card queue is sorted by probability (`srs.ts:34`), so it is blocked by topic. The plan does one topic per learn block |
| Mastery learning | **Missing** | Mastery is a 3-button self-rating (`Result.tsx:247`). Nothing measures it, and nothing gates moving on (`types.ts:71`) |
| Calibration / metacognition | **Missing** | No confidence capture anywhere. `confidence` appears only as the *analysis* confidence (`Result.tsx:76`) |
| Formative feedback loop | **Open** | Mock answers live only in `useState` (`Result.tsx:286`). Q-bank misses are stored but never read back (`QBankTab.tsx:98` uses self-rating, not scores) |
| Elaboration / self-explanation | **Well** | Feynman and Socratic modes (`prompts.ts:144-145`) and the "why" field on cards (`prompts.ts:44`) |
| Worked examples | **Partial** | Model answers have worked steps, but there is no fading or completion problems |
| Dual coding | **Partial** | Mind map and podcast in LectureStudio (`prompts.ts:122,124`). The core cards are text only |
| Desirable difficulty / generation | **Partial** | The Socratic mode withholds the answer. The mock lets students peek at model answers before submitting (`Result.tsx:391`) |
| Pretesting | **Missing** | "Learn" tasks start with no pre-questions |
| Habit / streak | **Weak** | The streak counts plan ticks and focus minutes only, not card reviews (`achievements.ts:17-22`). There is no streak freeze. A badge rewards *self-rating* "strong" 10 times (`achievements.ts:47`), which rewards overconfidence |
| Focus (Pomodoro) | **OK** | 25/5 cycles that count toward study time (`Focus.tsx:10`) |

## 2. Top 8 defects (ranked)

**1. The plan's spacing does not work: reviews never arrive (ran).** `buildPlan` is re-anchored on *today* every time it runs (`stats.ts:18-20`, `Result.tsx:409`). It never reads `done` and never records when a topic was learned. So the top topic's "learn" lands on today *every day*, and its reviews always stay 2 days ahead. With 12 topics, Nov 1–12, "today" was only `learn:t0` every single day. Self-rating t0 as strong just made `learn:t1` the new permanent "today", and the reviews kept sliding (17→18→17→18). A missing exam date also means a deadline that is always 14 days away (`stats.ts:19`).
*Fix:* store `learnedAt[topicId]` when a learn task is ticked. Build reviews from that date with expanding gaps capped at 10–20% of the days left (Cepeda 2008, already asked for in doc 04 §5). Drop finished learn tasks before placing new ones. Carry missed tasks forward instead of rebuilding from scratch.

**2. "Not yet" traps the student on one card (ran).** A miss sets the card back to box 1, due today. The queue is sorted by probability, so the same card comes straight back. Four "لسه" presses showed `c0,c0,c0,c0`. That is massed rote repetition.
*Fix:* re-insert a missed card about 5 cards later (Anki-style learning steps), and shuffle the due queue across topics.

**3. Mastery is self-reported, so the whole plan and dashboard can be steered by overconfidence.** Plan priority, the weak-topic filter, Next-step and the badges all read `item.mastery`.
*Fix:* compute `mastery[t]` = an exponentially weighted accuracy over that topic's mock, Q-bank, drill and card outcomes (every item already carries `topic_id`, `schemas.ts:112`). Keep the self-rating only as a *prediction* for calibration (feature A).

**4. The feedback loop does not close.** Mock answers are discarded (`Result.tsx:286`). The bubble sheet reports time only (`BubbleSheet.tsx:58-68`). Doc 18 #4 marked "which question type you get wrong" as ✅, but it is not built. Q-bank requests never send previous misses or previous stems (`engine.ts:425`).
*Fix:* persist `attempts[]` as {item, topic, type, correct, confidence, seconds}. Feed wrong items into an error log, then into cards, then into a re-test 1 and 3 days later (feature B).

**5. Feedback sits behind the paywall at the moment it matters most.** Free users get right/wrong only (`Result.tsx:381`). The bubble sheet hides the key (`Result.tsx:293`). A score with no explanation produces the least learning (Butler & Roediger 2008).
*Fix:* show explanations for the first 3 wrong answers free, and gate *volume* instead.

**6. Practice material contaminates the mock.** `tutorContext` puts the 12 mock questions *with their answers* into every tutor and Q-bank prompt (`tutor.ts:20-24`). The drill mode and the Q-bank can therefore recycle the final mock, and then the mock measures recognition, not mastery. The mock is also a single fixed set, so "retry" (`Result.tsx:349`) re-tests memorised answers.
*Fix:* exclude the mock from the context and generate a fresh parallel mock on retry. Schedule more than one mock: at 60% and 85% of the time to the exam, plus the final one.

**7. The drill mode loses state and burns quota.** Each answer costs one tutor credit (`index.ts:325`), which means 1 a day for free users. History is cut to 10 turns (`api.ts:252`), so the "(3/4)" running score and the no-repeat rule forget after 5 questions. Results are never saved.
*Fix:* charge per 10-question drill session, keep drill state on the client (asked items, score) and send it with each turn, then write the outcomes to `attempts`.

**8. The SRS cap ignores the exam and the course.** The 16-day cap and right/wrong grading over-review easy cards early and under-review them across a 4-month term. Also, card ids are array positions (`srs.ts:24`), so a regenerated analysis scrambles the history.
*Fix:* move to FSRS-lite (difficulty and stability per card, Again/Hard/Good/Easy). Bound each interval so a card is seen again in the final week before the exam. Use stable ids (a hash of front and topic).

## 3. Four new features adapted from US/European practice

**A. «واثق؟» Confidence-tagged practice and a calibration mirror.** *Research:* certainty-based marking (Gardner-Medwin, UCL medical school); Brainscape's confidence rating; the hypercorrection effect (Butterfield & Metcalfe 2001: confidently held errors are corrected best once shown wrong).
*Screen:* every mock, bubble-sheet and Q-bank item gets three chips: متأكد / شاكك / بخمّن. After submission, show a 2×2 grid ("confident and wrong" in red at the top) and a per-topic chart: self-rating vs measured accuracy, for example «انت قايل قوي في الكهربية بس جبت 40%».
*AI:* explain the confident-wrong items first, with the misconception named.
*Data:* `attempts.confidence`.
Thanaweya bubble-sheet marking is not known to be negative, so frame this as a study tool, not an exam strategy.

**B. «دفتر الأخطاء» Error log with an exam wrapper.** *Research:* exam wrappers (Lovett, Carnegie Mellon); successive relearning (Rawson & Dunlosky 2011–2013: recall to criterion across 3+ sessions); the GCSE/A-level "mistake log".
*Screen:* every wrong attempt is logged automatically. After each mock, a 3-question wrapper asks for the cause (didn't know / misread / careless / ran out of time). Each entry becomes a card and gets a twin question on days 1, 3 and 7. It leaves the log only after 2 correct twins in a row.
*AI:* write an isomorphic twin question (same concept, new numbers or context) and tag the error type.
*Data:* `attempts`, `errors[]` {cause, twinsCorrect}.

**C. «فرّغ دماغك» Blurting / free recall.** *Research:* free-recall testing (Karpicke & Blunt 2011 beat concept mapping); "blurting", now standard in UK GCSE revision.
*Screen:* pick a topic, then a 3-minute timer and a blank box (typing or a photo of handwriting). The result shows ✓ the key points recalled and ✗ the ones missed, side by side.
*AI:* match the dump against `key_points` and the lecture `sections`, and make each missed point a card.
*Data:* existing `key_points`. Make it the default first step of every plan "review" task.

**D. «كمّل الحل» Faded worked examples plus a pretest, for math, physics, chemistry and engineering.** *Research:* the worked-example effect and fading (Sweller; Renkl & Atkinson 2003); the pretesting effect (Richland, Kornell & Kao 2009).
*Screen:* each "learn" task opens with 3 pre-questions (wrong answers are expected and fine). Then come problem pairs: a full worked example, a version with the last step blank, then one with two steps blank, and finally the student solves one alone. The student photographs the steps for grading.
*AI:* generate a fading ladder from one model answer and grade each step, reusing GRADE_SYSTEM.
*Data:* `model_answer` steps and a per-step grade, with the outcomes written to `attempts`. This fits university MCQ finals in engineering and commerce and the Thanaweya numeric MCQs.
