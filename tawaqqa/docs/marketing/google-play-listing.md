# توقّع (Tawaqqa): مسودة صفحة Google Play

> **حالة الملف:** مسودة للمراجعة، مش جاهزة للرفع لسه. فيه بنود مكتوب جنبها **«يتأكد»** لازم تتراجع قبل الإرسال (أهمها في القسم ٨: الدفع، وحذف الحساب، وسياسة الخصوصية).
>
> **مصادر المميزات:** `app/index.html` (الـ meta) و`app/public/llms.txt` و`app/src/screens/*` و`app/src/lib/i18n.ts` و`app/public/privacy.html` و`app/capacitor.config.ts` و`AndroidManifest.xml`. مفيش ميزة هنا مش موجودة في الكود.
>
> **قواعد ثابتة في كل النصوص:** مفيش أرقام مستخدمين ولا تقييمات ولا آراء طلاب، ولا وعد بدرجات أو مجموع، ولا أي تلميح لتسريب امتحانات، ولا أسماء منافسين، ولا تكرار كلمات بحث. عدد الحروف محسوب بسكربت (`len()` في Python) على النص بالظبط، والشدّة في «توقّع» محسوبة حرف.

---

## ١. اسم التطبيق (Title، الحد ٣٠ حرف)

### بالعربي (اللغة الأساسية: ar-EG)

| # | العنوان | الحروف | ليه |
|---|---|---|---|
| 1 | `توقّع: خطة مذاكرة لحد الامتحان` | 30 | **المرشّح الأول.** نفس وعد الموقع («خطة مذاكرة لحد الامتحان»)، وفيه «خطة مذاكرة» اللي الطلاب بيكتبوها فعلًا. على الحد بالظبط، فلازم يتنسخ زي ما هو. |
| 2 | `توقّع - رتّب المنهج وذاكر صح` | 28 | بيقول الميزة الأساسية (ترتيب المنهج) بكلام الطالب. |
| 3 | `توقّع: مذاكرة ثانوي وجامعة` | 26 | بيوضّح الجمهور من أول نظرة. |

### بالإنجليزي (ترجمة en-US)

| # | Title | Chars |
|---|---|---|
| 1 | `Tawaqqa: Exam Study Planner` | 27 |
| 2 | `Tawaqqa - AI Study Plan` | 23 |
| 3 | `Tawaqqa: Plan to Exam Day` | 25 |

**ملاحظات على السياسة:** مفيش إيموجي، ولا «مجاني» أو «الأفضل» أو «#1»، ولا حروف كابيتال كلها، ولا علامات زيادة. اسم الأيقونة على الموبايل بيفضل «توقّع» (من `capacitor.config.ts`).

---

## ٢. الوصف القصير (Short description، الحد ٨٠ حرف)

### بالعربي

| # | الوصف القصير | الحروف |
|---|---|---|
| 1 | `ارفع ملازمك وامتحاناتك القديمة، وخد المنهج مترتّب من الأهم وخطة لحد الامتحان` | 76 |
| 2 | `المنهج من الأهم للأقل، وخطة مذاكرة بالساعة لحد ميعاد امتحانك` | 60 |
| 3 | `ثانوي وأزهر وبكالوريا وجامعة: رتّب منهجك وذاكر بخطة واضحة لحد الامتحان` | 70 |

**الترشيح:** رقم 1 مع العنوان رقم 1. بيشرح الخطوة (ارفع) والنتيجة (ترتيب + خطة) في سطر واحد. لو اخترت العنوان 1، الوصف رقم 2 بيكرر «خطة مذاكرة»، فالأحسن تبعد عنه.

### بالإنجليزي

| # | Short description | Chars |
|---|---|---|
| 1 | `Upload your notes and past papers. Get topics ranked and a plan to exam day.` | 76 |
| 2 | `Your syllabus ranked by importance, with an hour-by-hour plan to your exam.` | 75 |
| 3 | `For secondary, Azhar, Bac and university students in Egypt. Study with a plan.` | 78 |

---

## ٣. الوصف الكامل بالعربي (الحد ٤٠٠٠ حرف)

> العدد: **2,331 حرف** (محسوب على النص اللي بين الخطين تحت، من غير الخطين).

---

فاضلّك كام يوم، أو كام ساعة، على الامتحان؟ والمنهج كبير ومش عارف تبدأ منين؟

توقّع منصة مذاكرة بالذكاء الاصطناعي لطلاب مصر: ثانوية عامة، وثانوية أزهرية، والبكالوريا، والجامعات بكل كلياتها. بترفع ملازمك ومحاضراتك وامتحانات السنين اللي فاتت، وتوقّع يرتّبلك مواضيع المنهج من الأهم للأقل حسب تكرارها في الملفات اللي إنت رفعتها، ويبنيلك خطة مذاكرة لحد ميعاد امتحانك.

إزاي بيشتغل؟
١. اختار مرحلتك ومادتك وميعاد الامتحان.
٢. صوّر الصفحات بالموبايل أو ارفع ملفات PDF، وعلّم كل ملف: محاضرة، ولا امتحان قديم، ولا ملخص.
٣. خلال دقايق بتلاقي المواضيع مترتبة، ولكل موضوع أهم النقط والطريقة اللي غالبًا بيتسأل بيها في الامتحانات اللي رفعتها.
٤. خطتك جاهزة، وبتتعدل لوحدها لما تغيّر ميعاد الامتحان أو مستواك في أي موضوع.

خطة على قد وقتك
• فاضلّك ساعات؟ خطة بالساعة محسوبة من ميعاد امتحانك: تذاكر إيه، وتحل إيه، وإمتى تريّح وتنام.
• فاضلّك أيام؟ خطة يوم بيوم، وقايمة واحدة لمهام الأسبوع في كل موادك.
• جدول محاضراتك وامتحاناتك مع عدّاد قبل كل امتحان، وتذكير على الإيميل.

ذاكر واتدرّب
• امتحان تجريبي من موادك، وإجابات نموذجية تقارن بيها إجابتك.
• محاكي البابل شيت: امتحان بالوقت على ورقة إجابة زي الحقيقية، وتعرف وقتك راح فين في كل سؤال.
• «صحّحلي»: اكتب إجابتك على ورقة وصوّرها، وخد ملاحظات على اللي ناقص واللي غلط والإجابة الكاملة.
• بنك أسئلة على شكل أسئلة كليتك أو مرحلتك، معمول من موادك إنت.
• بطاقات مراجعة بالتكرار المتباعد، ودفتر أخطاء بيرجّعلك الأسئلة اللي غلطت فيها لحد ما تثبت.

افهم بدل ما تحفظ
• «اسأل توقّع»: مدرّس خاص بيرد عليك من ملفاتك إنت.
• استوديو المحاضرة: المحاضرة في ٣ سطور، وملاحظات منظمة بشرح مبسّط، وخريطة ذهنية، واختبار، وبطاقات مراجعة.
• ذاكر من غير ما ترفع ملف: اختار مادة من مرحلتك وخد شرح واختبار تشخيصي.

كمّل لحد الآخر
• وضع التركيز: مؤقت جلسات بيسجّل دقايق مذاكرتك.
• صفحة التقدم: وقت المذاكرة، والمهام اللي خلصت، ومستوى الإتقان، والأيام المتتالية.
• حاسبة المجموع للثانوية وحاسبة الـ GPA للجامعة (تقدير تقريبي).
• تقرير أسبوعي لولي الأمر لو حبيت تبعته (اختياري).
• أوضة الدفعة: اسأل زمايلك وجاوبهم باسم مستعار، من غير اسمك ولا صورتك.
• تحدّي الدفعة: شارك لينك أسئلة مع صحابك.

بالعربي وبالإنجليزي، وفيه وضع فاتح وداكن.

بكل وضوح
توقّع مش بيعرف أسئلة الامتحان، ومش بيضمن أي درجات. الترتيب تقدير مبني على المصادر اللي إنت رفعتها، وكل ما رفعت امتحانات قديمة أكتر بيبقى أوضح. ارفع بس محاضرات وامتحانات اتعقدت قبل كده؛ رفع امتحانات مسرّبة ممنوع.

ابدأ بمادة واحدة، وجرّب. وفيه اشتراك مدفوع لو عايز تكمّل بكل موادك.

---

## ٤. Full description in English (limit 4000)

> Count: **2,942 chars** (the text between the two rules below).

---

How many days, or hours, until your exam? Big syllabus, no idea where to start?

Tawaqqa is an AI study platform for students in Egypt: Thanaweya Amma, Azhar secondary, the Egyptian Baccalaureate, and every university faculty. Upload your lectures, notes and past exams, and Tawaqqa ranks the syllabus topics from most to least important, based on how often they recur in the files you uploaded. Then it builds your study plan up to your exam date.

How it works
1. Pick your stage, your subject and your exam date.
2. Snap pages with your phone or upload PDFs, and tag each file: lecture, past exam or notes.
3. In a few minutes your topics are ranked, each with its key points and the way it is usually asked in the exams you uploaded.
4. Your plan is ready, and it adapts when you change the exam date or your level in any topic.

A plan that fits your time
• Only hours left? An hour-by-hour plan timed from your exam: what to study, what to solve, when to rest and sleep.
• Days left? A day-by-day plan, plus one checklist of the week's tasks across all your subjects.
• Your lecture and exam timetable, with a countdown before each exam and email reminders.

Study and practise
• A mock exam built from your material, with model answers to compare against.
• Bubble-sheet simulator: a timed exam on a real-looking answer sheet that shows where your minutes went.
• "Check my answer": write your answer on paper, photograph it, and get feedback on what is missing, what is wrong and the complete answer.
• A question bank in the style of your faculty or stage, built from your own material.
• Spaced-repetition flashcards and a mistakes notebook that brings back the questions you got wrong until they stick.

Understand, don't just memorise
• "Ask Tawaqqa": a private tutor that answers from your own files.
• Lecture studio: the lecture in 3 lines, organised notes with simple explanations, a mind map, a quiz and flashcards.
• Study without uploading: pick a subject from your stage and get an explanation and a diagnostic quiz.

Keep going to the end
• Focus mode: a session timer that logs your study minutes.
• Progress: study time, tasks done, mastery and your day streak.
• Grade calculators for Thanaweya totals and university GPA (estimates only).
• An optional weekly report you can send to a parent.
• Batch room: ask and answer classmates under an anonymous nickname, without your name or photo.
• Batch challenge: share a link with practice questions with your friends.

Arabic and English, light and dark themes.

To be clear
Tawaqqa does not know the exam questions and does not guarantee any grades. The ranking is an estimate based on the sources you upload; the more past exams you add, the clearer it gets. Only upload lectures and exams that were already sat; uploading leaked papers is not allowed.

Start with one subject and try it. A paid subscription is available if you want to continue with all your subjects.

---

## ٥. أفكار كابشن للصور (Screenshots): ٨ صور مربوطة بشاشات حقيقية

المقاس المقترح لموبايل Google Play: 1080×1920 (9:16). الكابشن فوق الشاشة، سطر رئيسي قصير + سطر صغير. كل صورة لازم تبقى لقطة حقيقية من التطبيق ببيانات مادة تجريبية، مش تصميم مفبرك.

| # | الشاشة (الملف) | الكابشن بالعربي | English caption |
|---|---|---|---|
| 1 | الرئيسية + خطة الساعات (`Home.tsx`، `lib/hoursPlan.ts`) | **فاضلّك كام ساعة على الامتحان؟** خطة محسوبة من ميعاد امتحانك | **How many hours until your exam?** A plan timed from your exam |
| 2 | رفع الملفات (`NewAnalysis.tsx`) | **صوّر ملازمك أو ارفع PDF** محاضرة، امتحان قديم، أو ملخص | **Snap your notes or upload PDFs** Lectures, past exams or notes |
| 3 | خريطة المواضيع (`Result.tsx` / `Ready.tsx`) | **المنهج مترتّب من الأهم للأقل** حسب تكراره في ملفاتك إنت | **Your syllabus, most important first** Based on how often topics recur in your files |
| 4 | خطة كل المواد (`PlanAll.tsx`) أو تبويب الخطة | **خطة الأسبوع لكل موادك** في قايمة واحدة، وبتتعدل معاك | **This week, every subject** One checklist that adapts to you |
| 5 | محاكي البابل شيت (`BubbleSheet.tsx`) | **اتدرّب على البابل شيت بالوقت** واعرف وقتك راح فين | **Practise on a bubble sheet, timed** See where your minutes went |
| 6 | البطاقات ودفتر الأخطاء (`CardsTab.tsx`) | **غلطة النهارده متتكررش** بطاقات مراجعة ودفتر أخطاء | **Today's mistake won't repeat** Flashcards and a mistakes notebook |
| 7 | اسأل توقّع (`TutorTab.tsx`) | **اسأل في أي حتة مش فاهمها** والرد من ملفاتك إنت | **Ask about anything you're stuck on** Answers from your own files |
| 8 | التركيز + التقدم (`Focus.tsx`، `Progress.tsx`) | **ذاكر بتركيز وشوف تقدّمك** دقايقك وأيامك المتتالية | **Focus, then see your progress** Your minutes and day streak |

**بدايل لو حبيت تبدّل صورة:** «صحّحلي» (`GradeBox.tsx`: صوّر إجابتك واتصحّحلك)، استوديو المحاضرة (`LectureTool.tsx`)، «جدولي» بالعدّاد (`Schedule.tsx`)، حاسبة المجموع/GPA (`Calculators.tsx`).

**ممنوع في الصور:** نسب أو أرقام زي «احتماله X٪»، وكلمات زي «توقعات الامتحان» أو «هييجي أكيد»، وأي درجة أو مجموع على إنه نتيجة. لو الشاشة نفسها فيها نسبة أو تصنيف (زي «مرجّح جدًا»)، اختار لقطة يكون الكابشن فيها بيقول «حسب ملفاتك» بوضوح، أو صوّر جزء تاني.

**صورة الـ Feature graphic (1024×500):** اسم «توقّع» + سطر «المنهج من الأهم للأقل، وخطة لحد الامتحان». من غير أرقام ولا «مجاني».

---

## ٦. الفئة، والتصنيف العمري، والجمهور

### الفئة
- **App category:** Education (تعليم).
- **Tags المقترحة (من قايمة جوجل):** Study aids / Exam prep / Education. اختار الأقرب من القايمة اللي بتظهر في الكونسول.
- **Contains ads:** No (`privacy.html`: «لا نعرض إعلانات»، ومفيش SDK إعلانات في `package.json`).
- **In-app purchases:** **يتأكد.** فيه اشتراك مدفوع، بس وسم «In-app purchases» بيظهر أوتوماتيك بس لو الدفع عن طريق Google Play Billing. مع Paymob/التحويل اليدوي الحكم مختلف (القسم ٨).

### الجمهور المستهدف (Target audience and content)
- `privacy.html` بيقول: «التطبيق موجّه للطلاب من سن 16 عامًا فأكثر». عشان كده الاختيار المتسق: **16–17 و18+**.
- **متختارش أي فئة تحت 13.** ده بيدخل التطبيق في برنامج Families وشروطه (SDKs معتمدة، ومحتوى مختلف، وموافقة ولي الأمر).
- **يتأكد:** طلاب أولى وتانية ثانوي ممكن يكونوا ١٥ سنة. لو هتستهدفهم، لازم تضيف فئة 13–15 وتعدّل سياسة الخصوصية. لو لأ، خلّي الحد ١٦ في الاتنين.
- التطبيق **مش** «موجّه للأطفال» ومش محتاج يتقدّم لـ Teacher Approved.

### استبيان التصنيف العمري (IARC): الإجابات المتوقعة
| السؤال | الإجابة | السبب |
|---|---|---|
| عنف، رعب، محتوى جنسي، ألفاظ، مخدرات، قمار | لا | تطبيق مذاكرة. |
| المستخدمين بيتواصلوا مع بعض (User interaction) | **نعم** | «أوضة الدفعة» (`Room.tsx`): أسئلة وأجوبة بين الطلاب بأسماء مستعارة، و«تحدّي الدفعة» (`ChallengePage.tsx`) بيظهر فيه الاسم اللي الشخص كتبه ودرجته في الترتيب. |
| محتوى بيعمله المستخدمين (UGC) | **نعم** | مشاركات الأوضة، ومساهمات «مكتبة المادة» (`Bank.tsx`)، والاقتراحات (`Suggestions.tsx`). |
| مشاركة الموقع الجغرافي | لا | مفيش صلاحية موقع، و`privacy.html`: «مش بنجمع موقعك». |
| مشتريات رقمية | **نعم** | اشتراك مدفوع (`Checkout.tsx`). |
| محتوى مولّد بالذكاء الاصطناعي | **نعم** | التحليل والشرح والأسئلة والمدرّس. فيه زرار «إبلاغ عن محتوى غلط» (`report` في `i18n.ts`)، وده مطلوب في سياسة Google للـ AI-generated content. |

**التصنيف المتوقع:** كل الأعمار / PEGI 3 أو 3+ مع وسم «Users Interact» و«In-App Purchases». **يتأكد** بعد الاستبيان.

**مطلوب عشان وجود قُصّر + UGC (يتأكد إنه موجود):**
- طريقة إبلاغ عن مشاركة أو مستخدم جوه الأوضة والمكتبة (موجود بلاغ للمحتوى المولّد؛ **يتأكد** إنه موجود في الأوضة).
- مراجعة/إشراف على المشاركات (فيه `AdminRoomPanel.tsx`؛ **يتأكد** سياسة الإشراف وسرعة الحذف).
- منع/كتم مستخدم في الأوضة: **يتأكد**.
- شروط استخدام بتمنع المحتوى المسيء وبتوضح حقوق رفع ملفات «مكتبة المادة».

---

## ٧. نموذج Data safety: الإجابات المستنتجة من الكود

> المصدر الأساسي: `public/privacy.html` + الكود (`lib/supabase.ts`، `lib/cloudData.ts`، `lib/track.ts`، `lib/fingerprint.ts`، `screens/*`).
> **تعارض لازم يتحل:** نص `privacy_body` في `i18n.ts` بيقول «النتايج متخزنة على موبايلك بس… مفيش حساب» وإن المزوّد Anthropic، بينما `privacy.html` والكود بيقولوا فيه حساب (Google/إيميل/موبايل) والنتايج على Supabase والمزوّدين Google Gemini وxAI. النموذج تحت ماشي على `privacy.html` والكود. **لازم يتصلّح نص الإعدادات قبل الرفع**، لأن المراجع ممكن يقارن الاتنين.

### أسئلة عامة
| السؤال | الإجابة |
|---|---|
| التطبيق بيجمع أو يشارك أي بيانات مطلوبة؟ | **نعم** |
| البيانات مشفّرة أثناء النقل؟ | **نعم** (HTTPS، و`allowMixedContent: false` في `capacitor.config.ts`). |
| المستخدم يقدر يطلب حذف بياناته؟ | **نعم**: «امسح كل بياناتي» في الإعدادات، وحذف الحساب نهائيًا عن طريق الدعم خلال ٧ أيام (`privacy.html`). **يتأكد:** جوجل بتطلب **لينك ويب** لطلب حذف الحساب، وطريقة حذف جوه التطبيق بتمسح الحساب نفسه مش البيانات المحلية بس. |
| Independent security review | لا (إلا لو اتعمل). |

### أنواع البيانات

| الفئة في Play | النوع | جمع؟ | مشاركة؟ | إجباري/اختياري | الغرض | المصدر |
|---|---|---|---|---|---|---|
| Personal info | Name | نعم | لا | إجباري | App functionality، Account management | الاسم في الترحيب، واسم/صورة جوجل |
| Personal info | Email address | نعم | لا | إجباري | Account management، Developer communications (تذكيرات الإيميل) | تسجيل الدخول بكود على الإيميل أو جوجل |
| Personal info | User IDs | نعم | لا | إجباري | Account management، Fraud prevention | معرّف الحساب في Supabase |
| Personal info | Phone number | نعم | لا | إجباري (رقم الطالب)، اختياري (رقم ولي الأمر) | Account management، Developer communications (الدعم وتأكيد الاشتراك) | `Onboarding.tsx`، `wa_label`، `ParentInvite` |
| Personal info | Other info | نعم | لا | إجباري | App functionality، Personalization | المحافظة، المدرسة/الجامعة، الكلية، السنة، الهدف |
| Personal info | Photo (صورة حساب جوجل) | **يتأكد** | لا | اختياري | Account management | `privacy.html` بيذكر الصورة؛ Play بيحطها غالبًا تحت Photos |
| Financial info | Purchase history | نعم | لا | اختياري | App functionality، Account management | جدول `payments` |
| Financial info | Other financial info | نعم | لا | اختياري | App functionality، Fraud prevention | الرقم اللي اتحوّل منه وصورة الإيصال (`receipts`). مش بنجمع بيانات بطاقات. **يتأكد** لو Paymob بيرجّع أي بيانات دفع للسيرفر. |
| Photos and videos | Photos | نعم | **يتأكد** (بيتبعت لمزوّد AI) | اختياري (بس لازم ملف واحد على الأقل للتحليل) | App functionality | صور الصفحات، صور الإجابات في «صحّحلي»، صورة الإيصال |
| Files and docs | Files and docs | نعم | **يتأكد** (بيتبعت لمزوّد AI) | اختياري | App functionality | ملفات PDF. الملف بيتمسح بعد التحليل، بس نص المادة بيتخزن لحد ١٨٠ يوم |
| Audio | Voice or sound recordings | **يتأكد** | **يتأكد** | اختياري | App functionality | تسجيل المحاضرة في `LectureTool.tsx`؛ الـ manifest مفيهوش صلاحية مايك، فيتأكد هل الميزة شغالة على أندرويد |
| Messages | Other in-app messages | نعم | **يتأكد** (أسئلة المدرّس بتتبعت لمزوّد AI) | اختياري | App functionality، Customer support | محادثات المدرّس، مشاركات الأوضة، تذاكر الدعم، الاقتراحات، البلاغات |
| App activity | App interactions | نعم | لا | إجباري | Analytics، Fraud prevention، App functionality | `track.ts` (زيارة لكل صفحة)، جدول `activity`، جلسات التركيز |
| App activity | Other user-generated content | نعم | لا | اختياري | App functionality | مساهمات «مكتبة المادة»، نص الملاحظات، نتايج التحليل والخطة |
| App activity | In-app search history | **يتأكد** | لا | اختياري | App functionality | البحث في المكتبة؛ يتأكد هل بيتسجّل |
| App info and performance | Crash logs / Diagnostics | نعم | لا | إجباري | Analytics | `track.ts` بيسجّل الأخطاء والطلبات اللي فشلت |
| Device or other IDs | Device or other IDs | نعم | لا | إجباري | Fraud prevention، Account management | معرّف عشوائي للجهاز (حد جهازين للحساب) |
| Location | Approximate / Precise | **لا** | لا | — | — | عنوان IP بيتسجّل للأمان بس ومش بيتحوّل لموقع؛ **يتأكد** إنه مش بيستخدم لتحديد مكان |
| Contacts، Calendar، Health، Web browsing | — | **لا** | — | — | — | — |

### ملاحظات على «المشاركة» (Sharing)
- إرسال الملفات والأسئلة لمزوّدي الذكاء الاصطناعي عشان يعالجوها **نيابة عنك** بيتعتبر Service provider، وده مش «مشاركة» في تعريف Play.
- **بس:** `privacy.html` بيقول إن الخطة المجانية من Google «ممكن Google تستخدم فيها المحتوى المُرسَل لتحسين خدماتها». ده بيخرج عن تعريف مزوّد الخدمة، وممكن يخلّي إجابة الصور والملفات والرسائل تبقى **«مشاركة: نعم»**. **يتأكد:** إمّا تنقل للخطة اللي مش بتدرّب على البيانات قبل الرفع، أو تعلن المشاركة.
- **يتأكد:** مين مزوّد الـ AI الفعلي دلوقتي (الكود القديم بيقول Anthropic، والسياسة بتقول Gemini وxAI).
- تقرير ولي الأمر ولينك التحدي بيتبعتوا **بطلب من المستخدم**، فمش بيتحسبوا مشاركة.
- **العلامة المائية وبصمة النسخ** (`lib/fingerprint.ts`): رمز مخفي مربوط بالحساب في النص المنسوخ. مذكورة في `privacy.html`. مش نوع بيانات منفصل في Play، بس لازم تفضل مكتوبة في السياسة.

---

## ٨. لازم يتراجع قبل الإرسال (Blockers و«يتأكد»)

1. **الدفع (أهم بند):** `Checkout.tsx` بيستخدم Paymob (كارت/محفظة) وتحويل يدوي بإيصال. سياسة Google Play Payments بتلزم أي اشتراك في محتوى رقمي جوه التطبيق يبقى عن طريق Google Play Billing، إلا في حالات واستثناءات محددة. `i18n.ts` نفسه بيقول «الدفع عن طريق Google Play هيتفعل مع الإطلاق». **يتأكد** قبل الرفع: يا Play Billing في نسخة أندرويد، يا تخفي الدفع الخارجي في التطبيق (والصفحة العامة لولي الأمر `ParentPage.tsx` بتاخد نفس الحكم لو بتتفتح جوه التطبيق).
2. **سياسة الخصوصية:** `privacy.html` مكتوب فيها «يجب مراجعة هذا النص قانونيًا وتعبئة بيانات التواصل قبل النشر». لازم تتراجع، ويتحط إيميل تواصل، ولينكها يتحط في الكونسول.
3. **نص الخصوصية جوه التطبيق** (`privacy_body` في `i18n.ts`) قديم ومتعارض مع السياسة. لازم يتصلّح.
4. **حذف الحساب:** محتاج لينك ويب لطلب الحذف، ومسار حذف جوه التطبيق (القسم ٧).
5. **التطبيق بيفتح الموقع المباشر** (`server.url` في `capacitor.config.ts`): أي تعديل على الموقع بيوصل للتطبيق من غير مراجعة. ده مسموح، بس المحتوى لازم يفضل ملتزم بالسياسات طول الوقت، ولازم التطبيق يقدّم تجربة كاملة مش مجرد غلاف لموقع.
6. **صلاحيات أندرويد:** الـ manifest فيه `INTERNET` بس. **يتأكد** على جهاز حقيقي: «صوّر صفحة» (الكاميرا)، وتسجيل المحاضرة (المايك)، وإشعارات Web Push (غالبًا مش بتشتغل جوه WebView)، والقراءة بصوت الجهاز. أي ميزة مش شغالة على أندرويد متتذكرش في الوصف ولا الصور. **مهم:** الخطوة ٢ في الوصفين، والصورة ٢، و«صحّحلي» كلها بتتكلم عن التصوير، فلو الكاميرا مش شغالة جوه التطبيق غيّر «صوّر» لـ«ارفع صور» (اختيار صورة من الاستوديو شغال من غير صلاحية كاميرا). (الوصف فوق مش بيذكر التسجيل ولا الإشعارات ولا البودكاست لنفس السبب.)
7. **حدود المجاني** بتتغيّر من متغيرات Vercel (`docs/free-vs-paid.md`)، فالوصف بيقول «جرّب» بس من غير عدد. متضيفش أسعار ولا «خصم» في الصفحة.
8. **سن المستخدمين:** ١٦+ في السياسة مقابل طلاب ممكن يكونوا ١٥ (القسم ٦).
9. **مكتبة المادة:** ملفات بيرفعها طلاب (امتحانات قديمة وملخصات). **يتأكد** من الإشراف، وطريقة إبلاغ عن ملف، وشرط إن المرفوع امتحانات اتعقدت فعلًا (زي إقرار `integrity` في رفع التحليل).

---

## ٩. كلمات البحث اللي الطلاب بيكتبوها

Google Play **مفيهوش خانة كلمات مفتاحية**. الترتيب بييجي من العنوان والوصف القصير والكامل. عشان كده الكلمات دي متوزعة جوه النص بشكل طبيعي، مش في قايمة في آخر الوصف (ده بيتعتبر keyword stuffing).

### بالعربي
| الكلمة | موجودة فين في الصفحة |
|---|---|
| خطة مذاكرة | العنوان 1، الوصف الكامل |
| جدول مذاكرة | (جدول محاضراتك) الوصف الكامل؛ ممكن تتحط في كابشن صورة |
| ثانوية عامة | الوصف الكامل |
| ثانوية أزهرية / أزهر | الوصف القصير 3، الوصف الكامل |
| البكالوريا المصرية | الوصف الكامل |
| مذاكرة جامعة / كلية | العنوان 3، الوصف الكامل |
| امتحانات السنين اللي فاتت / امتحانات قديمة | الوصف القصير 1، الوصف الكامل |
| مراجعة ليلة الامتحان | فكرة لكابشن (من غير «توقعات») |
| بابل شيت | الوصف الكامل، صورة 5 |
| بنك أسئلة | الوصف الكامل |
| امتحان تجريبي | الوصف الكامل |
| ملخص محاضرة / تلخيص | الوصف الكامل (استوديو المحاضرة) |
| خريطة ذهنية | الوصف الكامل |
| بطاقات مراجعة / فلاش كارد | الوصف الكامل، صورة 6 |
| حساب المجموع / حساب GPA | الوصف الكامل |
| مؤقت مذاكرة / تركيز | الوصف الكامل، صورة 8 |
| مذاكرة بالذكاء الاصطناعي | الوصف الكامل |

### English
study planner, study plan, exam prep, Thanaweya Amma, Egyptian Baccalaureate, Azhar, past papers, mock exam, bubble sheet, question bank, flashcards, spaced repetition, mind map, lecture notes, GPA calculator, focus timer, AI tutor.

### كلمات متعمّد نسيبها برّه
- «توقعات امتحانات»، «أسئلة متوقعة»، «تسريب»، «هييجي في الامتحان»، «امتحان ليلة الامتحان توقعات»: الطلاب بيكتبوها فعلًا، بس بتوحي بمعرفة أسئلة الامتحان أو تسريبه، وده ضد قواعدنا وممكن يعرّض الصفحة للرفض. اسم التطبيق «توقّع» كافي كبراند.
- «مجاني»، «الأفضل»، «رقم 1»، وأي أسماء تطبيقات أو منصات تانية.
- «مجموع أعلى» أو «درجات مضمونة» أو أي وعد بنتيجة.

---

## ١٠. فحص نهائي (اتعمل على الملف ده)
- [x] كل العناوين ≤ ٣٠، وكل الأوصاف القصيرة ≤ ٨٠، والوصفين الكاملين ≤ ٤٠٠٠ (محسوبة بسكربت).
- [x] مفيش أرقام مستخدمين ولا تقييمات ولا آراء.
- [x] كلمة «درجات/grades» موجودة بس في جملة النفي («مش بيضمن أي درجات») وفي أسماء ميزات حقيقية («صحّحلي»/Check my answer، وحاسبة المجموع كتقدير تقريبي)، مش كوعد بنتيجة.
- [x] كلمة «مسرّبة/leaked» موجودة بس في جملة المنع.
- [x] مفيش أسماء منافسين.
- [ ] مراجعة بنود «يتأكد» في الأقسام ٦ و٧ و٨.
