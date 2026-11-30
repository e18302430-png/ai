# 28 — Why not just ChatGPT? (competitive strategist + product marketer)

> Sources: code (`Landing.tsx`, `LandingMotion.tsx`, `Home.tsx`, `Result.tsx`, `scoring.ts`, `bank.ts`, `Tools.tsx`), running demo at 390/1280 (screenshots in scratchpad `e28/`), docs 01/09/13/14/18. Competitor facts come from those docs; re-verify before quoting in ads. Result screen audited from code (needs an uploaded analysis).

**Headline finding:** the word "ChatGPT" appears **nowhere** in the app or landing. The landing sells features a free chatbot also has (summary, mind map, tutor, quiz: 6 of 8 service cards), and the hero demo shows **bare percentages**, exactly what any LLM would invent. Our real proof, `اتسأل X من Y` (`times_asked`/`exams_seen`), is a 12px meta span inside `TopicCard`.

## 1. Honest matrix

✓ = does it well · ~ = possible with effort/prompting · ✗ = no

| Capability | Tawaqqa | ChatGPT (free/Plus, study mode) | NotebookLM / Gemini | Egyptian (Nafham, El Moasser, teacher YouTube, Telegram PDFs) |
|---|---|---|---|---|
| Explain / summarise / tutor from your files | ✓ | ✓ (better general model, voice) | ✓ (citations) | ~ (videos, not your file) |
| Mind map, flashcards, quiz, podcast | ✓ (Egyptian-dialect podcast; device voice unless TTS key) | ~ | ✓ (better audio quality today) | ✗ |
| Rank topics by past-exam frequency | ✓ deterministic `scoring.ts`, same result each run | ~ if prompted; varies per run, no recency/marks weighting | ~ | ~ (teacher's "توقعات" by intuition) |
| Saved result driving plan + mock + cards to exam date | ✓ | ✗ (projects keep files, not a plan state) | ✗ | ✗ |
| Shared batch/ministry past-exam bank per subject/professor | ✓ (`bank.ts`, admin-approved) | ✗ | ✗ | ~ (Telegram dumps, unsorted) |
| Egyptian catalog (118 unis, Azhar, Bac, tracks) | ✓ | ✗ | ✗ | ✓ (school only) |
| Bubble-sheet timed mock | ✓ | ✗ | ✗ | ~ (paper books) |
| Parent report | ~ (student-sent WhatsApp summary, not automatic) | ✗ | ✗ | ✗ |
| Answer quality on hard STEM / reasoning | ~ (Gemini Flash) | ✓ | ✓ | ✓ (human teacher) |
| Price / payment | 250 EGP/term, Vodafone Cash | free / Go ≈220 EGP/mo | free (uni students get free Gemini year) | cheap/free |

## 2. Moats vs. losses

**Real moats (a chat window structurally lacks state or data):**
1. **Your teacher's exam history, counted the same way every time.** Deterministic scoring with frequency, recency, marks share and emphasis, plus the evidence line "asked 4 of 5". ChatGPT *can* count if asked, but it gives no stable method, no recency weighting, and the student must know to ask.
2. **The batch bank.** Past papers approved per university/faculty/subject/professor (and ministry papers for Thanaweya). Each new student starts with what earlier students uploaded. Free tools start from zero, every time.
3. **A plan that remembers the exam date.** One analysis feeds map, plan, mock, bubble sheet, cards and "next step" until exam day. A chat forgets. Projects store files, not progress.

**Where we lose today:**
1. **Raw explanation quality and voice.** ChatGPT/Gemini voice and reasoning beat our tutor. Don't fight here; never imply a "smarter AI" (we run on Gemini).
2. **Price-to-free.** NotebookLM is free for uni students; ChatGPT study mode is free. Our 250 EGP only wins if the moat is *seen* before the paywall.
3. **Empty start.** With no past exams uploaded and no bank items, Tawaqqa is "a chatbot with a nicer UI". Bank coverage is the moat's fuel. Until it exists, we must say so honestly (low-confidence copy).

Minor: the proof strip's "+880 ألف / +4 مليون" are market sizes in a social-proof slot; label them "في مصر" (they already say that) and never call them users.

## 3. Landing section: «ليه مش ChatGPT؟»

Place in `Landing.tsx` **directly after `<ChaosToOrder>` and before `#how`** (the student has just accepted "not everything is asked equally"). Add nav link `#vs`.

**Headline:** «ChatGPT بيعرف كل حاجة. **توقّع** بيعرف امتحانك.»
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
- 1.5–5 s, left card «شات عادي — مثال توضيحي»: generic text types out: «أهم المواضيع: الباب الأول، الباب التاني، القوانين، التعريفات… ذاكرهم كلهم كويس.» No numbers, grey.
- 1.5–8 s, right card «توقّع»: a 5-column grid (years) × 4 topic rows fills cell-by-cell with ✓ dots. Each row then collapses into a count, «اتسأل 5 من 5», «4 من 5», «2 من 5», «0 من 5», and rows reorder by count (same transition as `HeroDemo`).
- 8–10 s: highlighter sweeps the top row; caption «ده مش رأي — ده عدّ.» CTA «جرّبها على امتحانات مدرسك».
- Both cards carry «مثال توضيحي». Contrast **method and evidence**, never answer correctness. Reduced motion shows the final frames.

Also: in `HeroDemo`, add `اتسأل 4 من 5` under each bar. The hero should show counts, not just percentages.

## 4. Five in-app moments

1. **Result header, `Result.tsx` `result-head`** (new card above `NextStepCard`, only when `topics[0].exams_seen >= 2`):
   «🔎 حلّلنا {exams_seen} امتحانات لـ{teacher||"مدرسك"}. **{topics[0].name}** اتسأل {times_asked} من {exams_seen}{last_asked ? `، آخر مرة ${last_asked}` : ""}. ده عدّ من ورقك، مش تخمين شات.»
   Fallback if no past exams: «لسه مفيش امتحانات قديمة، فالترتيب من المحاضرات بس (ثقة منخفضة). ضيف امتحان واحد والخريطة تبقى أدق.» + button to Bank.
2. **`TopicCard` evidence row.** Promote `asked_x_of_y` from meta to a year strip (5 dots, filled = asked) next to the %. When `examiner_style.repeats_questions`: pill «الممتحن ده بيكرر أسئلة».
3. **`Processing.tsx` steps.** Make the counting visible: «لقينا {n} امتحانات · {q} سؤال · بنربط كل سؤال بموضوعه…». The wait becomes proof of work. Needs a server progress event; static text until then.
4. **`NewAnalysis.tsx` bank picker** (when `bankItems.length > 0`): «📚 {bankItems.length} ملف من دفعتك لنفس المادة جاهزين، حاجة مفيش شات يقدر يجيبهالك.» When 0: «إنت أول واحد في المادة دي. ارفع امتحان قديم والدفعة كلها تستفيد.»
5. **Mock exam result, `Result.tsx` `ExamTab`** after submit: «الامتحان ده اتعمل على شكل ممتحنك: {type_mix top 2} و{typical_question_count} سؤال تقريبًا. جرّبه بالبابل شيت والوقت زي اللجنة.»

Bonus, `Home.tsx` empty state (the "أول خطوة: حلل مادة" card): add one line, «الشات بيرد. توقّع بيعدّ امتحانات مدرسك ويرتّبلك.», so the first screen states the difference.

Guardrails: every number comes from real fields; hide the line when the data is missing; never say "هييجي" without «غالبًا/احتمال»; no leak language.
