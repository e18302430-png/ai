# Expert design — lectures → map → plan → Telegram («⭐ الدكتور قال مهم»)

_P0 implemented in this PR; P1/P2 remain the backlog._

## ١. الحكم بصراحة: المحاضرات بتموت فين
  
  Lectures do get captured well (good notes, and `notes.emphasis` holds time, quote and point). After that, almost nothing in the app uses them:
  
  1. **The promise «🔮 تدخل في توقعات امتحانك» (LecturePage.tsx OUTPUTS) is false for the Studio.** The only path from a lecture into the predictions is `lectureAsFile()` (app/src/lib/api.ts:550), and only NewAnalysis.tsx:427 calls it, when the student re-runs a full analysis. A lecture saved to `extras.lectures` never changes `topics[].signals.emphasis` or `emphasis_evidence`. Those come only from the first analysis.
  2. **The map, plan, cards and mistakes ignore lectures.** `TopicCard` (Result.tsx:352) shows only `tp.emphasis_evidence`. `buildPlan`/`priorityOf` (lib/plan.ts) use only probability × weakness. A lecture's quiz and flashcards stay inside `LectureView` and never reach SRS or «دفتر الأخطاء».
  3. **The tutor and Telegram can't see lectures.** `tutorContext()` (server/src/tutor.ts) reads only `AnalysisResult`. The Telegram `course()` (waHandler.ts:341) and `sendMornings` (tgMorning.ts:26) already `select extras`, but they only pull `goal` out of it. So the data reaches the server and gets dropped there.
  4. **«مادة تانية» lectures sit in `localStorage tq-fresh-lectures`.** They're capped at 10, never sync, and are wiped on sign-out. There's no way to attach them to a subject later.
  5. **The Lectures tab in the subject is hidden.** `MAIN_TABS` = map, tutor, papers, exam, plan. Lectures and book sit in the overflow. Past exams («papers»), lectures and books are three separate places.
  6. **Hidden cost (a real risk):** `extras.lectures` keeps full transcripts (up to 2000 segments × 30 lectures). `saveAnalysis` rewrites all of `extras` on every mastery tap. Every Telegram command and the morning message download all of it too.
  7. **Name clash:** «مكتبة المادة» is already the name of the public Bank (Landing.tsx:123), and the `lectures` table is the schedule table. A new table would need a different name.
  
  ## ٢. التصميم: رحلة واحدة من المحاضرة لتيليجرام
  
  **الرفع:** In the Studio, pre-select the last subject used. When the Studio and the subject's tab call the server, send the subject's topic list (`id`, `name`, max 40). Gemini then returns `topic_id` with each emphasis moment. Old lectures get a fuzzy token-overlap matcher on the client as a fallback.
  
  **الفهرس:** Every time a lecture is saved, we rebuild a small index: `extras.doctorSaid` (≤ 80 items). It merges repeats: the same point said in 2 lectures counts as «قالها مرتين», which is a stronger signal.
  
  **الخريطة:** Topics that have doctorSaid items get a badge «⭐ الدكتور قال مهم ×2» and the latest quote with its time («محاضرة 3 · 14:20»). Tapping it opens the lecture at that moment. Among topics in the same tier, these come first.
  
  **الخطة:** `priorityOf` × (1 + 0.15·min(count, 3)). Each plan task for one of these topics shows «⭐ الدكتور ركّز عليها». The boost is capped on purpose, because some doctors say «مهم» about everything.
  
  **الكروت والاختبار:** Lecture flashcards and quiz items with a matched `topic_id` join the subject's deck. Wrong quiz answers go to «دفتر الأخطاء». The learning point here: a quote that is only re-read is weak, but a quote turned into a question builds memory.
  
  **تيليجرام:**
  - A menu button and a `/important` command, «⭐ الدكتور قال مهم»: up to 5 items for the active subject, each with its quote and lecture. Each item gets a «📝 اختبرني فيها» button that asks a question on that topic.
  - The morning message adds one rotating line, choosing topics the student hasn't mastered yet.
  - A weekly digest on Friday: «اللي الدكتور ركّز عليه الأسبوع ده».
  
  **ملفات المادة (one place per subject):** Merge papers, lectures and book into one main tab, «📂 ملفات المادة». It opens with a «⭐ الدكتور قال مهم» strip, then three sections: 🧾 امتحانات سابقة (solved), 🎙️ محاضرات (with a ⭐ count per lecture), 📚 كتب وملازم (`detectedFiles` + `books`), and one «➕ ضيف» button. I suggest «ملفات المادة» rather than «مكتبة المادة» so it doesn't clash with the Bank.
  
  ## ٣. خطة التنفيذ
  
  **P0 (one PR):**
  
  1. **types and schema**
     - `app/src/lib/types.ts` and `server/src/schemas.ts`: in LectureNotes, add `topic_id?: string` to emphasis.
     - In `Extras` add:
       `doctorSaid?: { key: string; topicId: string|null; point: string; quotes: { quote: string; time: string; lectureId: string; title: string }[]; count: number; last: string }[]`
  2. **server: lecture endpoints**
     - `server/src/index.ts`: add `topics: z.array(z.object({id, name})).max(40).optional()` to `LectureMeta` and to the lecture-doc meta.
     - `engine.ts lectureNotes()`: put the topic list in the prompt («map each emphasis to topic_id or null»).
     - `prompts.ts LECTURE_SYSTEM`: one line about this mapping.
  3. **app: sending topics**
     - `api.ts lectureFromAudio/lectureFromDocs`: send `topics`.
     - `LectureTool.tsx LectureRecorder`: accept a `topics` prop.
  4. **new file `app/src/lib/doctorSaid.ts`**
     - `matchTopic(point, topics)`: token overlap, as the fallback.
     - `buildDoctorSaid(lectures, topics)`: normalised-point dedupe, count, cap 80.
     - `boostOf(topicId, ds)`
     - Unit-test it like the other `lib/*.test.ts` files.
  5. **one save path**
     - Add `attachLecture(item, l)` in doctorSaid.ts. It adds the lecture and rebuilds `doctorSaid`.
     - Use it in LecturePage.tsx `done()` and in Result.tsx `LecturesTab`.
     - Strip `transcript.segments` beyond the first 600 before saving, to limit the bloat.
  6. **app: map and plan**
     - `Result.tsx TopicCard`: badge and quote. `MapTab`: in-tier sort.
     - `lib/plan.ts priorityOf(t, m, boost = 0)`, with `buildPlan` taking `doctorSaid`.
  7. **server: Telegram data**
     - `coach.ts`: add `doctorSaid?` to `CoachCourse`.
     - New branch in `coachCommand` for `/^(?:مهم|المهم|الدكتور قال)$/` that returns the body plus a `cmd("سؤال <topic>")` button.
     - Add the command to `isCoachCommand`.
     - `waHandler.ts course()` and `tgMorning.ts`: change the select to `id,result,mastery,exam_date,goal:extras->goal,doctorSaid:extras->doctorSaid`. This stops downloading transcripts and passes `doctorSaid` through.
  8. **server: Telegram menu**
     - `telegram.ts MENU`: add the row `[["⭐ الدكتور قال مهم","مهم"],["📚 موادي","مواد"]]` and move «مساعدة» into the help command.
     - `normalise` map: add `important: "مهم"`.
     - `setMyCommands`: add `{command: "important"}`.
     - `tgMorning.ts morningText`: add an optional emphasis line, picked by `dayIndex % n` among topics with mastery < 2.
  9. **tests:** update coach.test.ts, telegram.test.ts (menu shape) and a morning test.
  
  Nothing else is needed on the server for P0: `extras` already syncs to `analyses` through `saveAnalysis` in cloud mode. Local mode doesn't sync, but Telegram needs cloud mode anyway.
  
  **P1:**
  - The «📂 ملفات المادة» tab: merge papers, lectures and book, and add it to MAIN_TABS.
  - Lecture cards and quiz into CardsTab, SRS and mistakes.
  - `tutorContext(a, doctorSaid)`.
  - Move lectures with no subject into a subject («انقلها لـ…»).
  - Weekly digest, `server/src/agent/tgWeekly.ts`, from the daily cron on Friday, items where `last` ≥ 7 days ago, idempotent `weekly:${uid}:${isoWeek}`.
  
  **P2:**
  - Mirror the boost in `route.ts` and `coach.ts expectedScore`, so the readiness % reflects emphasis and the site and bot agree.
  - Move transcripts to a separate table `lecture_notes`.
  
  ## ٤. النصوص المقترحة
  
  - Badge: «⭐ الدكتور قال مهم» / «⭐ قالها في محاضرتين»
  - Under the quote: «🎙️ محاضرة ٣ · ١٤:٢٠ — اسمعها تاني»
  - Plan task: «⭐ الدكتور ركّز عليها — ابدأ بيها»
  - After saving a lecture: «اتحفظت في «فسيولوجي» ✅ لقينا ٤ مرات الدكتور قال «مهم» — وعلّمناها على الخريطة.»
  - Lecture with no subject: «المحاضرة دي لسه ملهاش مادة — نحطها فين؟»
  - Replace the false Studio promise with «⭐ بتعلّم على الخريطة اللي الدكتور قال عليه مهم».
  - Telegram «مهم»:
    «⭐ الدكتور قال مهم — فسيولوجي
    ١) Cardiac cycle ×2
    «ده هيجي في الامتحان أكيد» · محاضرة ٣
    ٢) …
    👇 اختار واحدة واختبر نفسك فيها»
  - Button: «📝 اختبرني فيها»
  - Morning line: «⭐ افتكر: الدكتور قال «Starling law مهم جدًا» — راجعها النهارده ٢٠ دقيقة.»
  - Weekly: «📌 اللي الدكتور ركّز عليه الأسبوع ده (٣ حاجات) — لو فاهمهم، إنت سابق ناس كتير.»
  - Empty state: «لسه مفيش «مهم» من الدكتور. ارفع محاضرة وأنا أطلّعلك كل مرة قال فيها كده.»
  
  ### Critical Files for Implementation
  - /home/user/ai/tawaqqa/app/src/screens/LecturePage.tsx
  - /home/user/ai/tawaqqa/app/src/screens/Result.tsx
  - /home/user/ai/tawaqqa/app/src/lib/plan.ts
  - /home/user/ai/tawaqqa/server/src/agent/coach.ts
  - /home/user/ai/tawaqqa/server/src/agent/telegram.ts
  - /home/user/ai/tawaqqa/server/src/agent/tgMorning.ts
  - /home/user/ai/tawaqqa/server/src/agent/waHandler.ts
  - /home/user/ai/tawaqqa/server/src/engine.ts
