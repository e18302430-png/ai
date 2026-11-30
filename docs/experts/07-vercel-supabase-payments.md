# 07 — النشر على Vercel + Supabase، والمدفوعات المصرية، وواتساب

> تاريخ البحث: نوفمبر 2026. تعذّر فتح vercel.com وsupabase.com مباشرة من بيئة البحث، فالأرقام مأخوذة من مقتطفات نتائج البحث للصفحات الرسمية المذكورة في المصادر. أي رقم عليه علامة ⚠ لم يتأكد من مصدر رسمي، فراجعه قبل الإطلاق.

## 1) Vercel Functions: الحدود والمعمارية

| البند | Hobby | Pro |
|---|---|---|
| `maxDuration` مع Fluid compute | 300 ثانية (افتراضي = أقصى) | 300 افتراضي، حتى 800 ثانية (و1800 "extended" بيتا) |
| حجم body للطلب أو الاستجابة | **4.5MB** | **4.5MB** |
| الذاكرة القصوى | 2GB | 4GB |
| الاستخدام التجاري | **ممنوع** ("non-commercial personal use only") | مسموح، بسعر حوالي 20$ للمقعد شهريًا |

- **Streaming:** متاح في Node runtime. الاستجابة المتدفقة لا تخضع لحد 4.5MB بنفس الطريقة، لكن **body الطلب يظل 4.5MB**. الصفحات القديمة التي تذكر 10s/60s لـ Hobby تخص ما قبل Fluid compute ولم تعد سارية.
- **القرار:** خطة Pro إلزامية لأن المنصة تجارية. مدة 300 ثانية تكفي مهمة مدتها 1–3 دقائق، ونرفعها إلى 600–800 كهامش أمان.

**معمارية رفع 20MB وتشغيل مهمة مدتها 1–3 دقائق:**
1. يستدعي العميل `POST /api/uploads/sign`، فتتحقق الدالة من JWT وتُنشئ `createSignedUploadUrl(path)` في bucket خاص بالمسار `userId/jobId/file.pdf`.
2. يرفع المتصفح الملف مباشرة عبر `uploadToSignedUrl(path, token, file)`، فلا يمر الملف عبر Vercel أبدًا. هذا يتجاوز حد 4.5MB.
3. يستدعي العميل `POST /api/analyze {jobId}`، فتُنشئ الدالة صفًا في جدول `jobs` بالحالة `status='running'`، ثم تنزّل الملفات من Storage بالـ service role وترسلها إلى Claude.
4. يُكتب الناتج في `jobs.result` وتُحدَّث الحالة إلى `done`. يتابع العميل عبر Supabase Realtime أو polling كل 3–5 ثوانٍ، ولا يُبقي HTTP مفتوحًا 3 دقائق. يمكن بدل ذلك بث التقدم بالـ streaming.
5. حدود Claude: الطلب إلى Messages API حتى حوالي 32MB، وملفات PDF حتى 100 صفحة أو 32MB لكل طلب ⚠. ملف 20MB بترميز base64 يكبر حوالي 33% فيصير حوالي 27MB، وهو قريب من الحد. الأفضل رفع الملفات بـ Files API أو ضغط الصور قبل الإرسال.
6. لمهام أطول أو لإعادة المحاولة: طابور (Vercel Queues أو Inngest) ⚠، وهو اختياري للـ MVP.

**إعداد Vite SPA مع `/api/*.ts`:**
- البنية: `src/` لكود React، و`api/analyze.ts` و`api/uploads/sign.ts` تُصدّر `export default function handler(req, res)` أو Web `Request→Response`. يكتشف Vercel مجلد `api/` في الجذر تلقائيًا كـ Node functions. Framework Preset = Vite، وOutput = `dist`.
- `vercel.json`:
  - `"functions": { "api/**/*.ts": { "maxDuration": 800, "memory": 2048 } }`
  - `"rewrites": [{ "source": "/((?!api/).*)", "destination": "/index.html" }]` كـ SPA fallback لكل ما عدا `/api`.
- الأسرار (`ANTHROPIC_API_KEY` و`SUPABASE_SERVICE_ROLE_KEY`) تُعرَّف في Environment Variables بلا بادئة `VITE_`، لأن كل متغير يبدأ بـ `VITE_` يُضمَّن في الـ bundle ويصل إلى المتصفح.
- الدومين: Project → Domains، مع A/CNAME أو nameservers. شهادة TLS تلقائية.

## 2) Supabase

**Google OAuth:**
1. Google Cloud Console: نضبط OAuth consent screen (الاسم والدومين وسياسة الخصوصية)، ثم Credentials → OAuth client ID → Web application.
2. Authorized JavaScript origins: `https://app.example.com` و`http://localhost:5173`.
3. Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`. إن فعّلنا Custom Domain لـ Supabase (إضافة مدفوعة) تصبح `https://auth.example.com/auth/v1/callback`.
4. Supabase Dashboard → Authentication → Providers → Google: نفعّله ونلصق Client ID وSecret.
5. Authentication → URL Configuration: Site URL = `https://app.example.com`، وRedirect URLs تضم `https://app.example.com/**` و`http://localhost:5173/**` و`https://*-<team>.vercel.app/**` للـ previews.
- العميل: `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/auth/callback' } })`. التدفق الافتراضي في v2 هو PKCE، وsupabase-js يبدّل الكود بالجلسة تلقائيًا.

**التحقق من JWT داخل دالة Vercel:** يرسل العميل `Authorization: Bearer <access_token>`، فتستدعي الدالة `supabase.auth.getUser(token)`. تعمل الدالة بالـ anon key أو بالـ service role، وكلاهما يتحقق من الرمز لدى Auth server. لا نعتمد على `getSession()` في الخادم. البديل الأسرع هو `getClaims()` أو التحقق المحلي عبر JWKS إن كان المشروع يستخدم مفاتيح JWT غير متماثلة ⚠. أي عملية تتم بالـ service role تتجاوز RLS، فيجب التحقق من `user.id` يدويًا.

**RLS:** نفعّل `enable row level security` على كل جدول في schema `public`، ونكتب سياسات مثل `using (auth.uid() = user_id)` لعمليات select/update و`with check (auth.uid() = user_id)` لعمليات insert. لا نضع service role key في الواجهة أبدًا.

**Storage:** bucket خاص (`public=false`) ونحدد فيه `file_size_limit` و`allowed_mime_types` (`application/pdf` و`image/*`). سياسة على `storage.objects` تسمح للمستخدم بمجلده فقط: `(storage.foldername(name))[1] = auth.uid()::text`. نستخدم `createSignedUploadUrl` للرفع (صلاحيته حوالي ساعتين ⚠) و`createSignedUrl` للقراءة المؤقتة.

**Free tier:** قاعدة بيانات 500MB، وتخزين 1GB، وحد الملف الواحد **50MB**، وegress بحجم 5GB، و50,000 MAU، ومشروعان نشطان. **يُوقَف المشروع (pause) بعد أسبوع من خمول قاعدة البيانات.** لهذا يلزم الإنتاج خطة Pro بسعر 25$ شهريًا، وهي لا تتوقف وتشمل 100,000 MAU.

## 3) المدفوعات في مصر

**(أ) Paymob:** حاصلة على ترخيص Payment Facilitator من البنك المركزي منذ 2018، وتدعم البطاقات (Visa/Mastercard/Meeza) والمحافظ (Vodafone Cash وغيرها) وvalU والتقسيط والدفع في الكشك عبر Aman/Masary ⚠. الوسائل تُفعَّل لكل تاجر على حدة.
- **الـ API الحالي:** Intention API. يستدعي الخادم `POST /v1/intention/` بالمبلغ (بالقروش) وbilling_data و`payment_methods` (integration IDs)، فيرجع `client_secret`. بعدها يوجَّه المستخدم إلى **Unified Checkout** (`/unifiedcheckout/?publicKey=..&clientSecret=..`) أو يُضمَّن مكوّن **Pixel**. المسار القديم (auth token ثم order ثم payment key ثم iframe) ما زال قائمًا لكنه legacy.
- **Webhook:** يصل "Transaction processed callback" بطلب POST. نتحقق بأن نرتب حقول `obj` المحددة في التوثيق (amount_cents وcreated_at وcurrency وid وorder.id وsuccess وغيرها) أبجديًا ونضمّ قيمها، ثم نحسب HMAC-SHA512 بـ HMAC secret من لوحة التحكم، ونقارنه بـ `?hmac=` عبر `timingSafeEqual`. لا نعتمد على redirect المتصفح لتأكيد الدفع. نفعّل الاشتراك عند `success=true` فقط، ونجعل المعالجة idempotent على `transaction.id`.
- **Onboarding:** للتفعيل live يلزم سجل تجاري حديث وبطاقة ضريبية وبطاقة رقم قومي وحساب بنكي باسم الكيان. توجد مسارات للأفراد لكن شروطها تُراجَع مع Paymob ⚠.
- **الرسوم:** المنشور للبطاقات المحلية حوالي **2.75% + 3 ج.م** للعملية، يضاف إليها 14% ضريبة قيمة مضافة على الرسوم. المحافظ وvalU لها نسب مختلفة تُحدَّد في العقد ⚠.

**(ب) Fawry Pay:** شبكة أكشاك ضخمة وكود مرجعي للدفع النقدي، مع بطاقات ومحافظ. التسعير غير منشور ويتم بعرض سعر، والإعداد يستغرق 5–10 أيام وفق تقارير منافسين ⚠. مناسبة كوسيلة إضافية لاحقًا.

**(ج) InstaPay / Vodafone Cash يدويًا:** يحوّل المستخدم إلى IPA أو رقم محفظة، ويرفع صورة الإيصال، فيوافق الأدمن ويُفعَّل الاشتراك. هذه ممارسة شائعة جدًا لدى الشركات الصغيرة، والتحويل نفسه قانوني. أما الحذر فيلزم في ثلاثة أمور. الأول ضريبي: الدخل يجب أن يُقيَّد ويُفوتر إلكترونيًا عند التسجيل. الثاني تعاقدي: شروط البنوك ومحافظ الأفراد تقصرها على الاستخدام الشخصي، وتكرار تحصيل تجاري كبير على حساب شخصي قد يؤدي إلى تجميده أو مساءلته ضمن حدود المحافظ ومتطلبات AML. الثالث احتيالي: إيصالات مزوّرة، فنطابق رقم المرجع والمبلغ والوقت يدويًا قبل الموافقة. **نستخدم هذا المسار كحل MVP مؤقت فقط.**

**(د) Kashier:** بديل محلي برسوم منشورة مماثلة (**2.75% + 3 ج.م**)، ولا يحتسب رسومًا على العمليات الفاشلة أو المستردة، والتسوية same-day أو T+1 أو T+2. يقدم API بسيطًا وHosted Payment Page ويحتاج أيضًا KYC تجاري.

**الخطة المرحلية:**
- **المرحلة 0 (MVP، 0–2 شهر):** InstaPay أو Vodafone Cash يدويًا مع إيصال وموافقة أدمن. نبني جدول `payments(status: pending|approved|rejected, method, reference, proof_path)` ونفعّل الاشتراك تلقائيًا بعد الموافقة.
- **المرحلة 1:** نستخرج السجل التجاري والبطاقة الضريبية، ثم Paymob (Intention API + Unified Checkout) للبطاقات والمحافظ مع webhook HMAC. نُبقي المسار اليدوي احتياطيًا.
- **المرحلة 2:** نضيف valU والكشك، ونفعّل Kashier أو Fawry كمزوّد ثانٍ للتكرار والاحتياط، وكذلك الاشتراكات المتكررة عبر saved tokens.

## 4) واتساب

- **التحقق من الرقم المصري:** نطبّع الرقم أولًا بحذف المسافات و`+` و`0020`، والصفر البادئ يتحول إلى `20`. بعدها يجب أن يطابق `^20(10|11|12|15)\d{8}$`، أي `+20` ثم 10 أرقام. البادئات: 010 فودافون، 011 اتصالات (e&)، 012 أورانج، 015 WE. يُخزَّن بصيغة E.164 (`+201xxxxxxxxx`)، ويُفضَّل استخدام `libphonenumber-js` بدل regex يدوي.
- **Click-to-chat للدعم:** `https://wa.me/2010XXXXXXXX?text=<encodeURIComponent(msg)>`. الرقم دولي بلا `+` ولا أصفار ولا شرطات. لا يحتاج API ولا يكلف شيئًا.
- **WhatsApp Cloud API لاحقًا:** منذ **1 يوليو 2025** صار التسعير **لكل رسالة template مُسلَّمة** حسب الفئة والبلد، وانتهى نظام المحادثة. الردود الحرة داخل نافذة **24 ساعة** بعد آخر رسالة من المستخدم مجانية، وكذلك utility templates داخل النافذة. أسعار مصر وفق طرف ثالث (يوليو 2026) ⚠: marketing حوالي **0.0644$**، وutility حوالي **0.0036$**، وauthentication حوالي **0.0036$** للرسالة، يضاف إليها 14% ضريبة. Meta لا تغيّر الأسعار إلا أول كل ربع سنة. كل رسالة خارج النافذة يجب أن تكون template معتمدًا مسبقًا.
- **الموافقة:** Meta تشترط opt-in صريحًا للتواصل عبر واتساب باسم النشاط قبل إرسال أي template، مع وسيلة سهلة لإلغاء الاشتراك. وقانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020 يشترط موافقة صريحة على التسويق الإلكتروني وتحديد الغرض. عمليًا نضع checkbox غير مُفعَّل مسبقًا: "أوافق على استلام إشعارات عبر واتساب"، ونخزن `whatsapp_opt_in_at` ونسخة النص.

## المصادر
- Vercel Functions Limits: https://vercel.com/docs/functions/limitations
- Vercel Fluid compute (higher defaults): https://vercel.com/changelog/higher-defaults-and-limits-for-vercel-functions-running-fluid-compute
- Vercel Configuring duration: https://vercel.com/docs/functions/configuring-functions/duration
- Bypass body size limit: https://vercel.com/kb/guide/how-to-bypass-vercel-body-size-limit-serverless-functions
- Vercel Fair use (Hobby non-commercial): https://vercel.com/docs/limits/fair-use-guidelines
- Supabase Pricing: https://supabase.com/pricing
- Supabase project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Supabase file limits: https://supabase.com/docs/guides/storage/uploads/file-limits
- Supabase Google login: https://supabase.com/docs/guides/auth/social-login/auth-google
- Supabase Storage v3 (signed upload URLs): https://supabase.com/blog/storage-v3-resumable-uploads
- Paymob Intention APIs: https://developers.paymob.com/paymob-docs/developers/intention-apis/overview
- Paymob llms.txt (HMAC, credentials): https://developers.paymob.com/paymob-docs/llms.txt
- Odoo Paymob methods: https://www.odoo.com/documentation/master/applications/finance/payment_providers/paymob.html
- Startup payment gateways Egypt (Kashier/Paymob fees): https://startupik.com/payment-gateways-for-startups-in-egypt/
- Paymob alternatives (Fawry fee claim): https://dodopayments.com/blogs/paymob-alternatives
- Paystack Egypt compliance docs (CR/tax card norm): https://support.paystack.com/en/articles/2123778
- InstaPay/IPN legal requirements: https://eg.andersen.com/instant-payment-network-egypt/
- Meta WhatsApp pricing: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- WhatsApp API pricing Egypt (3rd-party): https://chatmaxima.com/whatsapp-api-pricing/egypt/
