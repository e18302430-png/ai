# 28 — Why not just ChatGPT? (competitive strategist + product marketer)

> Sources: code (`Landing.tsx`, `LandingMotion.tsx`, `Home.tsx`, `Result.tsx`, `scoring.ts`, `bank.ts`, `Tools.tsx`), running demo at 390/1280 (screenshots in scratchpad `e28/`), docs 01/09/13/14/18. Competitor facts come from those docs; re-verify before quoting in ads. Result screen audited from code (needs an uploaded analysis).

**Headline finding:** the word "ChatGPT" appears **nowhere** in the app or landing. The landing leads its services grid with features a free chatbot also has (tutor, lecture studio summary/mind map/podcast, snap-to-PDF), and gives the true differentiators (map, plan, library) the same visual weight, and the hero demo shows **bare percentages**, exactly what any LLM would invent. Our real proof, `اتسأل X من Y` (`times_asked`/`exams_seen`), is a small grey meta span inside `TopicCard`.

## 1. Honest matrix

✓ = does it well · ~ = possible with effort/prompting · ✗ = no

| Capability | Tawaqqa | ChatGPT (free/Plus, study mode) | NotebookLM / Gemini | Egyptian (Nafham, El Moasser, teacher YouTube, Telegram PDFs) |
|---|---|---|---|---|
| Explain / summarise / tutor from your files | ✓ | ✓ (better general model, voice) | ✓ (citations) | ~ (videos, not your file) |
| Mind map, flashcards, quiz, podcast | ✓ (Egyptian-dialect podcast; device voice unless TTS key) | ~ | ✓ (better audio quality today) | ✗ |
| Rank topics by past-exam frequency | ✓ fixed formula in `scoring.ts` (LLM only maps questions→topics) | ~ if prompted; varies per run, no recency/marks weighting | ~ | ~ (teacher's "توقعات" by intuition) |
| Saved result driving plan + mock + cards to exam date | ✓ | ✗ (projects keep files, not a plan state) | ✗ | ✗ |
| Shared batch/ministry past-exam bank per subject/professor | ✓ (`bank.ts`, admin-approved) | ✗ | ✗ | ~ (Telegram dumps, unsorted) |
| Egyptian catalog (118 unis, Azhar, Bac, tracks) | ✓ | ✗ | ✗ | ✓ (school only) |
| Bubble-sheet timed mock | ✓ | ✗ | ✗ | ~ (paper books) |
| Parent report | ~ (student-sent WhatsApp summary, not automatic) | ✗ | ✗ | ✗ |
| Answer quality on hard STEM / reasoning | ~ (Gemini Flash-class, `GEMINI_MODEL_*`) | ✓ | ✓ | ✓ (human teacher) |
| Price / payment | 250 EGP/term, Vodafone Cash | free / Go ≈220 EGP/mo | free (uni students get free Gemini year) | cheap/free |

## 2. Moats vs. losses

**Real moats (a chat window structurally lacks state or data):**
1. **Your teacher's exam history, counted the same way every time.** A fixed, testable formula with frequency, recency, marks share and emphasis, plus the evidence line "asked 4 of 5". ChatGPT *can* count if asked, but it gives no stable method, no recency weighting, and the student must know to ask.
2. **The batch bank.** Past papers approved per university/faculty/subject/professor (and ministry papers for Thanaweya). Each new student starts with what earlier students uploaded. Free tools start from zero, every time.
3. **A plan that remembers the exam date.** One analysis feeds map, plan, mock, bubble sheet, cards and "next step" until exam day. A chat forgets. Projects store files, not progress.

**Where we lose today:**
1. **Raw explanation quality and voice.** ChatGPT/Gemini voice and reasoning beat our tutor. Don't fight here; never imply a "smarter AI" (we run on Gemini).
2. **Price-to-free.** NotebookLM is free for uni students; ChatGPT study mode is free. Our 250 EGP only wins if the moat is *seen* before the paywall.
3. **Empty start.** With no past exams uploaded and no bank items, Tawaqqa is "a chatbot with a nicer UI". Bank coverage is the moat's fuel. Until it exists, we must say so honestly (low-confidence copy).

## 3. Landing section: «ليه مش ChatGPT؟»

Place in `Landing.tsx` **directly after `<ChaosToOrder>` and before `#how`** (the student has just accepted "not everything is asked equally"). Add nav link `#vs`.

**Headline:** «ChatGPT بيعرف كل حاجة. **توقّع** بيعرف ممتحنك.» (anchored to the examiner's past papers, never "your exam", to avoid leak connotation)
**Sub:** «الشات بيرد على اللي تسأله. توقّع بيقولك تسأل عن إيه أصلًا.»

**4 comparison rows** (two columns, "شات عادي" muted / "توقّع" highlighted):
1. «بيلخّص الملزمة.» → «بيعدّ كل موضوع اتسأل كام مرة في امتحانات **مدرسك أنت**، وبنفس الطريقة كل مرة.»
2. «كل مرة بتبدأ من الصفر.» → «امتحانات دفعتك القديمة مستنياك في مكتبة المادة.»
3. «ميعرفش امتحانك إمتى.» → «خطة يوم بيوم لحد يوم الامتحان، بتبدأ بالأهم.» *(add «وبتتعدل لو اتأخرت» only once missed-day rescheduling ships; not found in code today)*
4. «أسئلة عامة.» → «امتحان بأسلوب ممتحنك، وبابل شيت بالوقت زي اللجنة.»

Footer line (honesty): «ChatGPT أداة ممتازة للشرح، واستخدمه لو حابب. توقّع معمول لحاجة واحدة: امتحانك.»

**Interactive demo: "نفس الملفات، سؤالين مختلفين" (10 s).**
- Component `VsDemo` in `LandingMotion.tsx`, reuses `useInView`. Starts on scroll-in or on tap of «شغّل المقارنة».
- 0–1.5 s: the same 5 file chips (`امتحان 2021…2025`) drop into **two** cards side by side (stacked on 390px).
- 1.5–5 s, left card «شات عادي — مثال توضيحي»: the files land in an **empty prompt box** with a blinking cursor and the placeholder «اكتب سؤالك…», then a grey hint «لازم تعرف تسأل إيه، وتعيد الشرح كل مرة». No fake answer: we contrast *who does the work*, not answer quality (a chatbot can count if prompted).
- 1.5–8 s, right card «توقّع»: a 5-column grid (years) × 4 topic rows fills cell-by-cell with ✓ dots. Each row then collapses into a count, «اتسأل 5 من 5», «4 من 5», «2 من 5», «0 من 5», and rows reorder by count (same transition as `HeroDemo`).
- 8–10 s: highlighter sweeps the top row; caption «الترتيب من عدّ أسئلة ورقك، مش من إحساس.» CTA «جرّبها على امتحانات مدرسك».
- Both cards carry «مثال توضيحي». Contrast **method and evidence**, never answer correctness. Reduced motion shows the final frames.

Also: in `HeroDemo`, add `اتسأل 4 من 5` under each bar. The hero should show counts, not just percentages.

## 4. Five in-app moments

1. **Result header, `Result.tsx` `result-head`** (new card above `NextStepCard`, only when `exams_seen >= 2`):
   «🔎 حلّلنا {exams_seen} امتحانات لـ{teacher||"مدرسك"}. **{top.name}** اتسأل {times_asked} من {exams_seen}{last_asked ? `، آخر مرة ${last_asked}` : ""}. الترتيب ده من عدّ أسئلة ورقك.»
   `top` = topic with max `times_asked`; show only if `times_asked > 0`.
   Fallback if no past exams: «لسه مفيش امتحانات قديمة، فالترتيب من المحاضرات بس (ثقة منخفضة). ضيف امتحان واحد والخريطة تبقى أدق.» + button to Bank.
2. **`TopicCard` evidence row.** Promote `asked_x_of_y` from meta to an N-of-M dot strip (`exams_seen` dots, `times_asked` filled) next to the %. True per-year positions need a new field (e.g. `asked_in: string[]` from `past_exams[].label`) in `RankedTopic`. When `examiner_style.repeats_questions`: pill «الممتحن ده بيكرر أسئلة».
3. **`Processing.tsx` steps.** Make the counting visible: «لقينا {n} امتحانات · {q} سؤال · بنربط كل سؤال بموضوعه…». The wait becomes proof of work. Needs a server progress event; static text until then.
4. **`NewAnalysis.tsx` bank picker** (when `bankItems.length > 0`): uni: «📚 {bankItems.length} ملف من دفعتك لنفس المادة جاهزين، حاجة مفيش شات يقدر يجيبهالك.» Thanaweya/Azhar: «📚 {n} امتحان رسمي من السنين اللي فاتت جاهزين للمادة دي.» When 0: «لسه مفيش ملفات للمادة دي. لو حابب، شارك امتحان قديم من «مكتبة المادة» عشان اللي بعدك.» (sharing stays the separate opt-in `Contribute` flow in `Bank.tsx`, consistent with «ملفاتك ليك إنت بس»)
5. **Mock exam result, `Result.tsx` `ExamTab`** after submit: «الامتحان ده اتعمل على شكل ممتحنك: أغلبه {qTypeLabel(type_mix[0])}{typical_question_count ? ` وحوالي ${typical_question_count} سؤال` : ""}. جرّبه بالبابل شيت والوقت زي اللجنة.»

Bonus: `Home.tsx` empty state («أول خطوة: حلل مادة») and step 1 of the welcome sheet («حلّل أول مادة», seen in demo): add «الشات بيرد على سؤالك. توقّع بيعدّ امتحانات مدرسك القديمة ويرتّبلك.» Today neither screen states any difference from a chatbot.

Guardrails: every number comes from real fields; hide the line when the data is missing; never say "هييجي" without «غالبًا/احتمال»; no leak language.
