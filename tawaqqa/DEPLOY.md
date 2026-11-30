# رفع منصة «توقّع» على Vercel + Supabase + دومين

الخطوات دي بتاخد حوالي ساعة. كل حاجة بتتعمل من المتصفح.

## 1) Supabase (قاعدة البيانات وتسجيل الدخول والملفات)

1. افتح [supabase.com](https://supabase.com) واعمل **New project**، واختار Region **Frankfurt (eu-central-1)** لأنها أقرب سيرفر لمصر.
2. افتح **SQL Editor** والصق محتوى الملف `supabase/migrations/0001_init.sql` كله، وبعدين دوس **Run**. ده بيعمل كل الجداول والصلاحيات ومخازن الملفات.
3. من **Project Settings → API** خد القيم دي:
   - `Project URL`
   - `anon public key`، ودي تنفع تظهر في المتصفح عادي.
   - `service_role key`، ودي **سرية جدًا**، ومكانها السيرفر بس.

> المجاني فيه 500MB داتا و1GB ملفات و50 ألف مستخدم في الشهر، **بس المشروع بيقف لو فضل أسبوع من غير استخدام**. فوقت الإطلاق الحقيقي اشترك في **Pro (25$/شهر)**.

## 2) تسجيل الدخول بجوجل

1. افتح [console.cloud.google.com](https://console.cloud.google.com) واعمل مشروع جديد.
2. ادخل على **APIs & Services → OAuth consent screen**: اختار External، واكتب اسم التطبيق «توقّع» وإيميل الدعم واللوجو ولينك سياسة الخصوصية.
3. ادخل على **Credentials → Create credentials → OAuth client ID** واختار **Web application**:
   - **Authorized JavaScript origins:** `https://دومينك.com`
   - **Authorized redirect URIs:** `https://YOUR-PROJECT.supabase.co/auth/v1/callback`
4. انسخ **Client ID** و**Client Secret**.
5. في Supabase افتح **Authentication → Providers → Google**، وفعّله والصق القيمتين.
6. في Supabase افتح **Authentication → URL Configuration**:
   - **Site URL:** `https://دومينك.com`
   - **Redirect URLs:** `https://دومينك.com`، و`https://*.vercel.app` (للتجربة)، و`http://localhost:5173`

## 3) Vercel (استضافة المنصة)

1. افتح [vercel.com](https://vercel.com)، ودوس **Add New → Project**، واختار ريبو GitHub.
2. **Root Directory:** اكتب `tawaqqa`. الباقي متظبط لوحده من ملف `vercel.json`.
3. في **Environment Variables** ضيف القيم دي:

| المتغير | القيمة | ملاحظة |
|---|---|---|
| `ANTHROPIC_API_KEY` | مفتاح Claude | سرّي |
| `SUPABASE_URL` | Project URL | |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role | **سرّي** |
| `VITE_SUPABASE_URL` | Project URL | بيظهر للمتصفح |
| `VITE_SUPABASE_ANON_KEY` | anon key | بيظهر للمتصفح |
| `VITE_SUPPORT_WHATSAPP` | `2010xxxxxxxx` | رقم الدعم من غير + |
| `VITE_PAY_VODAFONE_CASH` | `010xxxxxxxx` | الرقم اللي الطلاب هيحولوا عليه |
| `VITE_PAY_INSTAPAY` | `name@instapay` | |
| `FREE_ANALYSES_PER_MONTH` | `2` | |
| `MODEL_EXTRACT` | `claude-haiku-5-5` *(اختياري)* | بيقلل التكلفة لحوالي الثلث، حسب تقرير الأرباح |

4. دوس **Deploy**.

> ⚠️ **لازم خطة Vercel Pro (20$/شهر):** الخطة المجانية Hobby ممنوع تتستخدم في مشروع تجاري، وكمان التحليل بياخد لحد 3 دقايق.

## 4) الدومين

1. اشتري دومين `.com` من Namecheap أو Cloudflare (حوالي 10–12$ في السنة).
2. في Vercel افتح **Settings → Domains → Add** واكتب الدومين، ونفّذ سجلات DNS اللي Vercel هيطلعهالك (A أو CNAME).
3. ارجع حدّث **Site URL** في Supabase و**Authorized origins** في جوجل بالدومين الجديد.

## 5) خلّي نفسك أدمن

سجّل دخول بجوجل مرة واحدة من المنصة، وبعدين نفّذ ده في Supabase SQL Editor:

```sql
update public.profiles set role = 'admin' where email = 'إيميلك@gmail.com';
```

بعدها هيظهرلك زرار **«الإدارة»** في القائمة.

## 6) الشغل اليومي في لوحة الإدارة

- **المدفوعات:** الطالب يحوّل فودافون كاش أو InstaPay ويرفع صورة الإيصال، وإنت تفتح الإيصال وتطابقه مع الفلوس اللي وصلت، وبعدين تدوس **فعّل**. الاشتراك بيتمد أوتوماتيك حسب الباقة. ولو في مشكلة دوس **ارفض** واكتب السبب.
- **الدعم:** هنا بتوصل التذاكر وبلاغات المحتوى، وترد من نفس المكان أو تكلم الطالب على واتساب بضغطة.
- **آراء الطلاب:** وافق على الآراء اللي تنفع تتنشر كتجارب طلاب.

## 7) التكاليف الشهرية التقريبية

| البند | التكلفة |
|---|---|
| Vercel Pro | 20$ |
| Supabase Pro | 25$ |
| الدومين | حوالي 1$ (12$ في السنة) |
| Claude API | حسب الاستخدام، حوالي 0.15–0.40$ للتحليل الواحد |

## 8) قبل ما تفتح للناس

- [ ] جرّب تسجيل الدخول بجوجل من الموبايل والكمبيوتر.
- [ ] جرّب تحليل حقيقي بمحاضرات وامتحانات قديمة.
- [ ] جرّب الدفع من حساب تاني، وبعدين وافق عليه من لوحة الإدارة.
- [ ] حط بريد الدعم في `legal/privacy.html` وارفعها (ممكن تبقى `/privacy` على نفس الدومين).
- [ ] راجع أرقام الخطوط الساخنة في أداة «نَفَس» (`app/src/screens/Tools.tsx`).
- [ ] المرحلة الجاية: **Paymob** للدفع الأوتوماتيك (كروت ومحافظ). محتاج سجل تجاري وبطاقة ضريبية، والتفاصيل في `docs/experts/07-vercel-supabase-payments.md`.
