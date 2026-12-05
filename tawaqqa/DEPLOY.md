# رفع منصة «توقّع»: GitHub ← Vercel + Supabase + دومين فرعي من Hostinger

الخطوات دي بتاخد حوالي ساعة، وكلها من المتصفح. الكود موجود على GitHub في الريبو `e18302430-png/ai`، فرع `main`، ومجلد `tawaqqa/`.

## 0) ابدأ ببلاش: إيه المجاني وإيه اللي بيتدفع

| الخدمة | بتعمل إيه | التكلفة في البداية |
|---|---|---|
| **GitHub** | مكان الكود | مجاني (جاهز) |
| **Vercel – Hobby** | استضافة الموقع والسيرفر | مجاني |
| **Supabase – Free** | قاعدة البيانات، والدخول، والملفات | مجاني (500 ميجا داتا + 1 جيجا ملفات) |
| **Hostinger** | الدومين الفرعي `tawaqqa.دومينك.com` | مجاني (الدومين عندك أصلًا) |
| **Resend – Free** | الإيميلات والتذكيرات | مجاني لحد 3000 إيميل في الشهر (100 في اليوم) |
| **cron-job.org** | التذكيرات كل 15 دقيقة | مجاني |
| **Groq** | تحويل صوت المحاضرة لنص | فيه باقة مجانية (حوالي 8 ساعات صوت في اليوم) |
| **Azure Speech – F0** | الصوت البشري للبودكاست («منّة» و«يوسف» بأصوات مصرية) | مجاني لحد 500 ألف حرف في الشهر (حوالي 150 بودكاست) |
| **Gemini (Google)** | الذكاء الاصطناعي نفسه: التحليل والتلخيص والأسئلة، وبيسمع تسجيل المحاضرة مباشرة | المفتاح ببلاش من Google AI Studio. ⚠️ **الباقة المجانية جوجل بيستخدم بياناتها في التدريب** — فعّل الدفع (Billing) قبل ما طلاب حقيقيين يستخدموا المنصة |

> **مهم:** شروط Vercel Hobby للاستخدام الشخصي وغير التجاري. ابدأ عليه وإنت بتجرّب ومع أول طلاب ببلاش، وأول ما تبدأ تاخد فلوس من الطلاب اطلع **Pro (20$/شهر)**. ونفس الكلام لـ Supabase: المجاني بيقف لو المشروع فضل أسبوع من غير استخدام.

> من غير مفتاح Claude المنصة بتشتغل **عرض تجريبي** ببيانات وهمية، وده ينفع تورّيه لحد بس مش للطلاب.

**الترتيب:** Supabase ← جوجل ← Vercel ← الدومين ← الإيميلات ← الصوت ← خلّي نفسك أدمن. وبعد كل خطوة افتح **لوحة الإدارة**، وهتلاقي **«🔌 حالة الربط»** بتقولك إيه اتوصّل وإيه لسه.

---

## 1) Supabase (قاعدة البيانات وتسجيل الدخول والملفات)

1. افتح [supabase.com](https://supabase.com) واعمل **New project**، واختار Region **Frankfurt (eu-central-1)** لأنها الأقرب لمصر.
2. افتح **SQL Editor** وشغّل الملفات دي **بالترتيب**: الصق محتوى كل ملف ودوس **Run**.
   1. `tawaqqa/supabase/migrations/0001_init.sql`
   2. `tawaqqa/supabase/migrations/0002_single_plan_tutor_schedule.sql`
   3. `tawaqqa/supabase/migrations/0003_suggestions_focus.sql`
   4. `tawaqqa/supabase/migrations/0004_bank_qbank_book_grade.sql`
   5. `tawaqqa/supabase/migrations/0005_lecture_audio.sql` (تسجيل المحاضرات: نوع استخدام `audio` وملفات صوت لحد 25 ميجا)
   6. `tawaqqa/supabase/migrations/0006_course_library.sql` (مكتبة المادة: نوع الملف محاضرة / امتحان / توصيف / ملخص)
   7. `tawaqqa/supabase/migrations/0007_voice_podcast.sql` (البودكاست بالصوت البشري)
   8. `tawaqqa/supabase/migrations/0010_manage_admins.sql` (إضافة مشرفين من لوحة الإدارة)
3. من **Project Settings → API** خد القيم دي:
   - `Project URL`
   - `anon public key`، ودي تنفع تظهر في المتصفح عادي.
   - `service_role key`، ودي **سرية جدًا**، ومكانها Vercel بس.

> المجاني بيقف لو المشروع فضل أسبوع من غير استخدام. وقت الإطلاق اشترك في **Pro (25$/شهر)**.

## 2) تسجيل الدخول بجوجل

1. افتح [console.cloud.google.com](https://console.cloud.google.com) واعمل مشروع جديد. من **OAuth consent screen** اختار External، واكتب اسم التطبيق «توقّع» وإيميل الدعم ولينك سياسة الخصوصية (`https://الدومين/privacy.html`).
2. ادخل على **Credentials → Create credentials → OAuth client ID** واختار **Web application**:
   - **Authorized JavaScript origins:** `https://tawaqqa.دومينك.com`
   - **Authorized redirect URIs:** `https://YOUR-PROJECT.supabase.co/auth/v1/callback`
3. في Supabase افتح **Authentication → Providers → Google**، وفعّله والصق **Client ID** و**Client Secret**.
4. في Supabase افتح **Authentication → URL Configuration**:
   - **Site URL:** `https://tawaqqa.دومينك.com`
   - **Redirect URLs:** `https://tawaqqa.دومينك.com`، و`https://*.vercel.app`، و`http://localhost:5173`

## 3) Vercel (ربط GitHub والاستضافة)

1. افتح [vercel.com](https://vercel.com) وسجّل دخول **بحساب GitHub**، ودوس **Add New → Project** واختار الريبو `ai`.
2. **Root Directory:** اكتب `tawaqqa`. الباقي متظبط لوحده من `vercel.json`.
3. **Production Branch:** من **Settings → Git** اختار الفرع `claude/fervent-allen-oox5wg`، أو ادمجه في `main`. كل push بعد كده بيترفع أوتوماتيك.
4. ضيف في **Environment Variables**:

| المتغير | القيمة |
|---|---|
| `GEMINI_API_KEY` | مفتاح Gemini من aistudio.google.com/apikey (سرّي) — الذكاء الاصطناعي الأساسي |
| `GEMINI_TIER` *(اختياري)* | `free` لو لسه على الباقة المجانية (بيستخدم موديل متاح فيها) |
| `GEMINI_MODEL_SMART` / `GEMINI_MODEL_FAST` / `GEMINI_MODEL_CHAT` *(اختياري)* | لتغيير الموديلات (الافتراضي: gemini-4-neon / gemini-4-hydrogen / gemini-3.8-flash) |
| `ANTHROPIC_API_KEY` *(اختياري)* | Claude كاحتياطي لو مفيش مفتاح Gemini |
| `STT_PROVIDER` | خدمة تحويل صوت المحاضرة لنص: `groq` (الأرخص والأسرع) أو `openai` أو `elevenlabs` (الأقوى في العربي المخلوط بإنجليزي) |
| `STT_API_KEY` | مفتاح خدمة الصوت (سرّي). من غيره «سجّل المحاضرة» بيرجع «الخدمة مش متفعّلة» |
| `STT_MODEL` / `STT_BASE_URL` | اختياري: موديل أو endpoint تاني متوافق مع OpenAI |
| `AZURE_SPEECH_KEY` | مفتاح Azure Speech للصوت البشري (سرّي) — خطوة 6 |
| `AZURE_SPEECH_REGION` | المنطقة اللي اخترتها في Azure، مثلًا `westeurope` |
| `SUPABASE_URL` / `VITE_SUPABASE_URL` | Project URL (نفس القيمة في الاتنين) |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role (**سرّي**) |
| `VITE_SUPABASE_ANON_KEY` | anon key |
| `VITE_SUPPORT_WHATSAPP` | رقم الدعم من غير +، مثلًا `2010xxxxxxxx` |
| `VITE_PAY_VODAFONE_CASH` | الرقم اللي الطلاب هيحولوا عليه |
| `VITE_PAY_INSTAPAY` | `name@instapay` |
| `APP_URL` | `https://tawaqqa.دومينك.com` |
| `CRON_SECRET` | أي كلمة سر طويلة عشوائية (للتذكيرات) |
| `RESEND_API_KEY` | من خطوة 5 |
| `EMAIL_FROM` | `توقّع <noreply@mail.دومينك.com>` |
| `EXAM_BLACKOUT` *(اختياري)* | مواعيد امتحانات الثانوية الرسمية، الأدوات بتقف فيها (الصيغة في `server/.env.example`) |
| `MODEL_TUTOR` / `MODEL_EXTRACT` *(اختياري)* | `claude-haiku-5-5` بيقلل التكلفة كتير، حسب تقرير النمو |

5. دوس **Deploy**.

> الإعداد متظبط إنه يترفع على **Hobby المجاني**: المهمة المجدولة جوه Vercel بتشتغل مرة في اليوم (الإيميلات اليومية والأسبوعية)، وتذكيرات المحاضرات كل 15 دقيقة بتيجي من cron-job.org (خطوة 5-هـ). لما تطلع **Pro**، ضيف متغير `VERCEL_PRO=1` واعمل Redeploy، والتذكيرات هتشتغل من Vercel نفسه كل 15 دقيقة.

## 4) الدومين الفرعي من Hostinger (من غير ما تشتري دومين جديد)

1. في Vercel افتح **Project → Settings → Domains → Add**، واكتب مثلًا `tawaqqa.دومينك.com`.
2. Vercel هيطلعلك سجل **CNAME** قيمته غالبًا `cname.vercel-dns.com`.
3. في Hostinger افتح **hPanel → Domains → دومينك → DNS / Nameservers → DNS records**، وضيف سجل:
   - **Type:** `CNAME`
   - **Name:** `tawaqqa`
   - **Target:** القيمة اللي Vercel إداهالك
   - **TTL:** الافتراضي
4. استنى من دقايق لساعة، وVercel هيفعّل HTTPS لوحده.
5. ارجع حدّث Site URL في Supabase وAuthorized origins في جوجل لو غيرت الاسم.

> لو اسم الـ CNAME مستخدم قبل كده في Hostinger، امسح السجل القديم الأول.

## 5) الإيميلات: الدخول بالإيميل، والتذكيرات، وإنها توصل للـ Inbox

### (أ) Resend
1. اعمل حساب على [resend.com](https://resend.com)، وادخل **Domains → Add Domain**، واكتب `mail.دومينك.com`.
2. Resend هيطلعلك سجلات **SPF** و**DKIM** و**MX**. ضيفهم بالظبط في Hostinger DNS.
3. **ضيف سجل DMARC** (من غيره جيميل بيحط الرسايل في Spam):
   - **Type:** `TXT`
   - **Name:** `_dmarc.mail`
   - **Value:** `v=DMARC1; p=none; rua=mailto:إيميلك@gmail.com`
4. لما الدومين يبقى **Verified**، اعمل **API Key**.

### (ب) إيميلات الدخول (الكود) عن طريق Supabase
خدمة الإيميل الافتراضية في Supabase **محدودة جدًا**: حوالي إيميلين في الساعة، ومش معمولة للإنتاج. لازم تربطها بـ Resend:
1. في Supabase افتح **Authentication → Emails → SMTP Settings → Enable custom SMTP**، واكتب:
   - **Host:** `smtp.resend.com`
   - **Port:** `465`
   - **Username:** `resend`
   - **Password:** الـ API Key بتاع Resend
   - **Sender email:** `noreply@mail.دومينك.com`
   - **Sender name:** `توقّع`
2. في **Authentication → Providers → Email**: فعّل **Email**، وسيب **Confirm email** شغال.
3. في **Authentication → Email Templates** الصق القالبين العربي اللي فيهم الكود:
   - **Magic Link** ← `supabase/email-templates/magic-link.html`
   - **Confirm signup** ← `supabase/email-templates/confirm-signup.html`
4. في **Authentication → Rate Limits**: خلّي «Emails per hour» مناسب لعدد طلابك (مثلًا 200).

### (ج) متغيرات Vercel
`RESEND_API_KEY` و`EMAIL_FROM` (مثلًا `توقّع <noreply@mail.دومينك.com>`) و`EMAIL_REPLY_TO` (إيميل الدعم بتاعك، عشان الطلاب يقدروا يردوا).

### (د) اتأكد إن الإيميلات بتوصل
- من لوحة الإدارة دوس **«📧 ابعت إيميل تجربة لنفسي»**. لو وصلت الـ Inbox يبقى SPF وDKIM وDMARC شغالين.
- جرّب الدخول بالإيميل من Gmail وOutlook وYahoo.
- كل إيميل تذكير فيه **نسخة نص عادي**، و**زرار إلغاء اشتراك بضغطة واحدة** (جيميل وياهو بيطلبوه عشان الرسايل ماتروحش Spam)، و**رد على إيميل الدعم**.
- أول ما الطالب يسجّل، بيوصله **إيميل ترحيب** بيقوله ينقل الرسالة للـ Inbox لو وصلت في Promotions.

### (هـ) التذكيرات

- Vercel بيشغّل التذكيرات **مرة في اليوم** (05:10 UTC، يعني حوالي 7–8 الصبح بتوقيت القاهرة). تقدر تشوفها تحت **Settings → Cron Jobs**.
- **عشان تذكيرات المحاضرات تشتغل كل 15 دقيقة ببلاش:**
  1. اعمل حساب على [cron-job.org](https://cron-job.org) (مجاني).
  2. **Create cronjob**:
     - **URL:** `https://tawaqqa.دومينك.com/api/cron/reminders`
     - **Schedule:** Every 15 minutes
     - من **Advanced → Headers** ضيف: `Authorization` = `Bearer <نفس قيمة CRON_SECRET>`
  3. احفظ، ودوس **Test run**. لازم يرجع `200`.

**التذكيرات اللي الطالب بيستقبلها** (وكل نوع يقدر يقفله من «جدولي»):
- قبل كل محاضرة (15، 30، 60، أو 120 دقيقة، حسب اختياره).
- عدّاد للامتحان: قبله بأسبوع، و3 أيام، ويوم، و3 ساعات، ومعاه أعلى المواضيع اللي لسه محتاجة شغل.
- خطة النهارده كل يوم الساعة 7 الصبح.
- تقرير أسبوعي يوم الجمعة.


### 5.1) قوالب إيميل الكود (لازم)
في Supabase ← Authentication ← Email Templates، حط محتوى `supabase/email-templates/magic-link.html` في **Magic Link** و`confirm-signup.html` في **Confirm signup**.
زرار «ادخل توقّع» في الإيميل بيروح على `https://tawaqqa.gaddedhaeg.com/?token_hash=…` مباشرة، فبيشتغل من أي جهاز ومش بيعدّي على Site URL.
العنوان المقترح: `كود دخولك في توقّع: {{ .Token }}` (الكود بيبان في إشعار الموبايل على طول).

### 5.2) سرعة وصول الكود
Authentication ← Rate Limits ← **Rate limit for sending emails = 100** في الساعة (الافتراضي مع SMTP خاص 30 بس).
خطة Resend المجانية: 100 إيميل في اليوم / 3000 في الشهر.

### 5.3) الإيميلات التلقائية
بتطلع لوحدها لما الأدمن: يفعّل اشتراك، يرفض دفع، يعلّق حساب أو يرجّعه، أو يوقف اشتراك.
ومن لوحة الإدارة ← «📣 إعلان للطلاب» تبعت خبر لكل الطلاب (أو المشتركين بس) في ثواني.
محتاجة في Vercel: `RESEND_API_KEY` و`EMAIL_FROM` و`EMAIL_REPLY_TO` و`APP_URL`.

## 6) الصوت: تفريغ المحاضرات + الصوت البشري للبودكاست (ببلاش)

### (أ) تحويل صوت المحاضرة لنص — Groq
1. اعمل حساب على [console.groq.com](https://console.groq.com) (مجاني) ← **API Keys → Create**.
2. في Vercel ضيف: `STT_PROVIDER` = `groq`، و`STT_API_KEY` = المفتاح.

### (ب) الصوت البشري للبودكاست — Azure Speech
1. اعمل حساب على [portal.azure.com](https://portal.azure.com). ممكن يطلب كارت للتأكد من الهوية بس، والباقة **F0 مجانية** ومبتسحبش فلوس.
2. **Create a resource** ← دوّر على **Speech** ← **Create**:
   - **Region:** `West Europe` (أو أي منطقة قريبة)
   - **Pricing tier:** **Free F0** ⚠️ اتأكد إنه F0 مش S0
3. بعد ما يتعمل، افتح **Keys and Endpoint** وخد **KEY 1** والـ **Location/Region**.
4. في Vercel ضيف: `AZURE_SPEECH_KEY` = KEY 1، و`AZURE_SPEECH_REGION` = المنطقة (مثلًا `westeurope`). اعمل Redeploy.

- الأصوات: «منّة» = `ar-EG-SalmaNeural` و«يوسف» = `ar-EG-ShakirNeural` (مصري). تقدر تغيّرهم بـ `TTS_VOICE_A` و`TTS_VOICE_B`.
- كل بودكاست بيتحفظ بعد أول مرة، فإعادة السماع مبتصرفش من الـ 500 ألف حرف.
- لو الحد المجاني خلص في الشهر، الطالب بيسمع بصوت الموبايل تلقائي لحد أول الشهر الجاي — ومفيش أي فلوس بتتسحب.
- الحدود للطالب: بودكاستين بالصوت البشري في التجربة المجانية، و30 للمشترك في الترم (`FREE_VOICE` و`PAID_VOICE_PER_TERM`).

## 7) خلّي نفسك أدمن

لوحة الإدارة **بتظهر لحسابك إنت بس**، بنفس الدخول العادي (جوجل أو الإيميل). أي طالب مبيشوفش زرارها، وقاعدة البيانات نفسها بترفض أي حد مش أدمن.

سجّل دخول من المنصة مرة واحدة، وبعدين نفّذ ده في Supabase SQL Editor:

```sql
update public.profiles set role = 'admin' where email = 'إيميلك@gmail.com';
```

ارجع للمنصة واعمل Refresh، وهتلاقي **لوحة الإدارة** في القايمة وفي «حسابي».

**مشرف تاني؟** من لوحة الإدارة ← تبويب **«المشرفين»** ← اكتب إيميله ← **ضيف كمشرف**. لازم يكون دخل المنصة بإيميله مرة واحدة قبل كده. ومن نفس المكان تقدر تشيل أي مشرف (ماعدا نفسك، ولازم يفضل مشرف واحد على الأقل).

> احمي إيميل جوجل بتاعك نفسه بالتحقق بخطوتين من إعدادات حساب جوجل (myaccount.google.com ← Security)، لأن اللي يدخل إيميلك يدخل اللوحة.

## 8) الاشتراك والشغل اليومي

- **الاشتراك:** 250 جنيه للترم كله، والترم الأول بيخلص 31 يناير والتاني 31 يوليو. لو الطالب اشترك قبل نهاية الترم بأقل من 14 يوم، الاشتراك بيغطي الترم اللي بعده كمان.
- **التجربة المجانية** (حسب خبير التحويل، `docs/experts/11`):
  - تحليل واحد كامل، بس أعلى 3 مواضيع ظاهرة والباقي مخفي.
  - الامتحان التجريبي والدرجة ببلاش، والإجابة النموذجية لسؤال واحد بس.
  - أول 3 أيام من الخطة.
  - 5 أسئلة للمدرّس، وبعدها سؤال واحد كل يوم.
  - البطاقات والورقة لأعلى 3 مواضيع بس.
  - ببلاش دايمًا: الجدول، والتذكيرات، والتحدي، وتقرير الأهل، ونَفَس، ووضع التركيز، والاقتراحات.
- **فترة مؤقتة:** أول ما الطالب يرفع الإيصال، كل حاجة بتفتحله 24 ساعة لحد المراجعة، ومرة واحدة بس لكل طالب. لو رفضت الإيصال، الفتح المؤقت بيتقفل.
- **الاستخدام العادل للمشترك:** 8 تحليلات و300 صفحة في الترم، و40 سؤال للمدرّس في اليوم. تقدر تغيّرهم من متغيرات Vercel (`PAID_*`).
- **لوحة الإدارة → بنك الامتحانات:** كل امتحان بيرفعه طالب بيستناك تراجعه:
  - افتح الملف واتأكد إنه امتحان قديم اتعقد قبل كده، مش مسرّب، وواضح، وبيانات المادة والسنة صح.
  - امتحانات الوزارة والنماذج الاسترشادية الرسمية علّم عليها «رسمي»، وتقدر ترفعها بنفسك من صفحة البنك.
- **لوحة الإدارة → المدفوعات:** افتح الإيصال، وطابق المبلغ، ودوس **«فعّل لحد …»**.
- **ضمان الاسترداد في 7 أيام:** مرة واحدة لكل طالب، والفلوس بترجع يدويًا على نفس المحفظة.

## 9) قبل الإطلاق

- [ ] افتح لوحة الإدارة واتأكد إن **«🔌 حالة الربط»** كلها ✅.
- [ ] جرّب التسجيل بجوجل من الموبايل والكمبيوتر، وجرّب تحليل حقيقي.
- [ ] ارفع PDF محاضرة في «استوديو المحاضرة»، ودوس «اسمعها بصوت بشري».
- [ ] جرّب الدفع من حساب تاني، ووافق عليه من لوحة الإدارة.
- [ ] ضيف محاضرة بعد ساعة، واتأكد إن إيميل التذكير وصل.
- [ ] حط بريد الدعم في `app/public/privacy.html`.
- [ ] راجع قائمة الجامعات مع موقع المجلس الأعلى للجامعات (`app/src/lib/catalog-data.json`).
- [ ] خلّي محامي يراجع سياسة الخصوصية وضمان الاسترداد (القانون 151/2020 وقانون حماية المستهلك 181/2018).

## ✈️ مساعد توقّع على تيليجرام (مجاني ورسمي)
1. في تيليجرام ابعت `/newbot` لـ **@BotFather**، اختار اسم (مثلًا «توقّع») ويوزر ينتهي بـ `bot`، وخد المفتاح.
2. في Vercel ← Environment Variables: `TELEGRAM_BOT_TOKEN` = المفتاح ← Redeploy.
3. في Supabase ← SQL Editor: شغّل `supabase/migrations/0024_telegram.sql`.
4. في لوحة الأدمن ← «💬 واتساب وتيليجرام» ← دوس **🚀 فعّل البوت**.
الطالب: الإعدادات ← «اربط توقّع بتيليجرام» ← يفتح تيليجرام ويدوس Start ← يتربط لوحده.
