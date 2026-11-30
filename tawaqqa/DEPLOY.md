# رفع منصة «توقّع»: GitHub ← Vercel + Supabase + دومين فرعي من Hostinger

الخطوات دي بتاخد حوالي ساعة، وكلها من المتصفح. الكود موجود على GitHub في الريبو `e18302430-png/ai`، فرع `claude/fervent-allen-oox5wg`، ومجلد `tawaqqa/`.

---

## 1) Supabase (قاعدة البيانات وتسجيل الدخول والملفات)

1. افتح [supabase.com](https://supabase.com) واعمل **New project**، واختار Region **Frankfurt (eu-central-1)** لأنها الأقرب لمصر.
2. افتح **SQL Editor** وشغّل الملفين دول **بالترتيب**: الصق محتوى كل ملف ودوس **Run**.
   1. `tawaqqa/supabase/migrations/0001_init.sql`
   2. `tawaqqa/supabase/migrations/0002_single_plan_tutor_schedule.sql`
   3. `tawaqqa/supabase/migrations/0003_suggestions_focus.sql`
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
| `ANTHROPIC_API_KEY` | مفتاح Claude (سرّي) |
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

> ⚠️ **لازم خطة Vercel Pro (20$/شهر):** الخطة المجانية ممنوعة على المشاريع التجارية، وكمان التذكير كل 15 دقيقة والتحليل اللي بياخد دقايق محتاجين Pro.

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

## 5) الإيميلات والتذكيرات (Resend)

1. اعمل حساب على [resend.com](https://resend.com). المجاني فيه 3000 إيميل في الشهر.
2. ادخل **Domains → Add Domain**، واكتب `mail.دومينك.com` (دومين فرعي للإيميل).
3. Resend هيطلعلك سجلات **TXT** و**MX** (SPF وDKIM). ضيفهم بالظبط في Hostinger DNS زي خطوة 4.
4. لما الدومين يبقى **Verified**، اعمل **API Key** وحطه في Vercel باسم `RESEND_API_KEY`.
5. التذكيرات بتشتغل لوحدها كل 15 دقيقة، والإعداد ده موجود في `scripts/build-vercel.mjs`. وتقدر تشوف كل تشغيل في Vercel تحت **Settings → Cron Jobs**.

**التذكيرات اللي الطالب بيستقبلها** (وكل نوع يقدر يقفله من «جدولي»):
- قبل كل محاضرة (15، 30، 60، أو 120 دقيقة، حسب اختياره).
- عدّاد للامتحان: قبله بأسبوع، و3 أيام، ويوم، و3 ساعات، ومعاه أعلى المواضيع اللي لسه محتاجة شغل.
- خطة النهارده كل يوم الساعة 7 الصبح.
- تقرير أسبوعي يوم الجمعة.

## 6) خلّي نفسك أدمن

سجّل دخول بجوجل مرة واحدة من المنصة، وبعدين نفّذ ده في Supabase SQL Editor:

```sql
update public.profiles set role = 'admin' where email = 'إيميلك@gmail.com';
```

## 7) الاشتراك والشغل اليومي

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
- **لوحة الإدارة → المدفوعات:** افتح الإيصال، وطابق المبلغ، ودوس **«فعّل لحد …»**.
- **ضمان الاسترداد في 7 أيام:** مرة واحدة لكل طالب، والفلوس بترجع يدويًا على نفس المحفظة.

## 8) قبل الإطلاق

- [ ] جرّب التسجيل بجوجل من الموبايل والكمبيوتر، وجرّب تحليل حقيقي.
- [ ] جرّب الدفع من حساب تاني، ووافق عليه من لوحة الإدارة.
- [ ] ضيف محاضرة بعد ساعة، واتأكد إن إيميل التذكير وصل.
- [ ] حط بريد الدعم في `app/public/privacy.html`.
- [ ] راجع قائمة الجامعات مع موقع المجلس الأعلى للجامعات (`app/src/lib/catalog-data.json`).
- [ ] خلّي محامي يراجع سياسة الخصوصية وضمان الاسترداد (القانون 151/2020 وقانون حماية المستهلك 181/2018).
