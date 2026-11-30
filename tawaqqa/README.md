# توقّع (Tawaqqa)

منصة ويب (وكمان تطبيق Android من نفس الكود) لطلاب **الثانوية العامة وكل الكليات**، بالعربي والإنجليزي.
الطالب يرفع محاضرات المادة وامتحانات السنين اللي فاتت لنفس المدرس، والتطبيق يطلعله:

1. **خريطة توقعات**: كل موضوع ونسبة احتمال إنه يجي في الامتحان، والسبب ("اتسأل 4 من 5 سنين"، "المدرس كرره في 3 محاضرات").
2. **امتحان تجريبي** بأسلوب نفس الممتحن، وبيصحح أسئلة الاختيارات أوتوماتيك.
3. **خطة مذاكرة يوم بيوم** لحد ميعاد الامتحان، بتتعدل لوحدها حسب مستوى الطالب في كل موضوع.
4. **ملخص ليلة الامتحان**.

## إزاي التحليل بيشتغل

```
ملفات (PDF / صور)
   │
   ▼  الخطوة 1: Claude يقرأ المادة: المواضيع، وحجم كل موضوع، وتركيز المدرس،
   │            وتصنيف كل سؤال في الامتحانات القديمة (structured output)
   ▼  الخطوة 2: نموذج إحصائي حتمي (server/src/scoring.ts) يحسب الاحتمالات:
   │            التكرار مع وزن أكبر للسنين الأحدث، ونسبة الدرجات، وتركيز المدرس،
   │            وحجم الموضوع، والمواضيع اللي عليها الدور عند ممتحن بيبدّل بين المواضيع
   ▼  الخطوة 3: Claude يكتب التفسيرات، والامتحان التجريبي بأسلوب الممتحن، والملخص
النتيجة → بتتخزن على الموبايل بس، والخطة بتتحسب على الموبايل (app/src/lib/plan.ts)
```

الترتيب نفسه بيتحسب بمعادلة مش بالـ AI، فبيبقى **قابل للتفسير والاختبار وثابت** بين كل مرة والتانية. والاحتمال محصور بين 5% و95%، يعني التطبيق عمره ما بيقول "مضمون".

## هيكل المشروع

| المسار | المحتوى |
|---|---|
| `server/` | Node + Express + TypeScript + Anthropic SDK. نقاط الاتصال: `/api/analyze`، و`/api/quota`، و`/api/report`، و`/api/health` |
| `app/` | React + Vite + Capacitor 8 (targetSdk 36). الواجهة عربي (RTL) وإنجليزي، وفيها وضع فاتح وداكن |
| `legal/privacy.html` | سياسة الخصوصية (Google Play بيطلب لينك ليها) |
| `../docs/experts/` | تقارير الخبراء: السوق والمنافسين، والتسعير والأرباح، وسياسات Google Play، ونظام الامتحانات، ومراجعة الكود |
| `../.github/workflows/tawaqqa.yml` | بيشغّل الاختبارات وبيبني APK للتجربة وAAB موقّع لـ Google Play |

## التشغيل محليًا

```bash
# السيرفر: من غير مفتاح بيشتغل في "وضع العرض" ببيانات توضيحية
cd server && npm install && npm run dev            # :8787
# بالـ AI الحقيقي
ANTHROPIC_API_KEY=sk-ant-... npm run dev

# التطبيق في المتصفح
cd app && npm install && npm run dev               # :5173
```

الاختبارات: `cd server && npm test` (16 اختبار)، و`cd app && npm test` (5 اختبارات).

## البناء لـ Android

البناء بيحتاج Android SDK، وأسهل طريقة هي GitHub Actions:

1. في إعدادات الريبو، تحت **Variables**، ضيف `TAWAQQA_API_URL` = عنوان السيرفر بعد ما ترفعه (https).
2. كل push بيطلع **APK للتجربة** في الـ Artifacts، تقدر تنزله وتسطبه على موبايلك على طول.
3. عشان يطلع AAB موقّع لـ Google Play، ضيف في الـ **Secrets**:
   `ANDROID_KEYSTORE_BASE64`، و`ANDROID_KEYSTORE_PASSWORD`، و`ANDROID_KEY_ALIAS`، و`ANDROID_KEY_PASSWORD`.
   ```bash
   keytool -genkey -v -keystore upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   base64 -w0 upload.jks   # ← ANDROID_KEYSTORE_BASE64
   ```

لو عندك Android Studio على جهازك: `cd app && npm run build && npx cap sync android && npx cap open android`.

## رفع المنصة (موقع + API في سيرفر واحد)

```bash
cd tawaqqa && docker build -t tawaqqa .
docker run -p 8787:8787 -e ANTHROPIC_API_KEY=... -v tawaqqa-data:/srv/server/data tawaqqa
# افتح http://localhost:8787
```

السيرفر بيقدّم الموقع والـ API على نفس الدومين، فمش محتاج تضبط CORS ولا `VITE_API_URL` للويب.
الواجهة: ترحيب ← رئيسية (خطة النهارده، أقرب امتحان، نصيحة) ← الخطة لكل المواد ← التقدم (إحصائيات ورسوم بيانية) ← حسابي.
على الكمبيوتر بتظهر قائمة جانبية، وعلى الموبايل شريط سفلي.

## رفع السيرفر لوحده (للتطبيق فقط)

```bash
cd server && docker build -t tawaqqa-server .
docker run -p 8787:8787 -e ANTHROPIC_API_KEY=... -v tawaqqa-data:/app/data tawaqqa-server
```

السيرفر بيشتغل على أي خدمة بتدعم Docker، زي Railway أو Fly.io أو Render أو Cloud Run. القيم المتاحة موجودة في `server/.env.example`.

## قبل النشر على Google Play (من تقرير الخبير 3)

- [ ] حساب مطوّر (25$) وتأكيد الهوية
- [ ] **اختبار مغلق: 12 مختبِر على الأقل لمدة 14 يوم متواصلة** (للحسابات الشخصية)
- [ ] رفع `legal/privacy.html` على لينك عام وإضافة بريد الدعم فيه
- [ ] نموذج Data Safety: الصور والملفات بتتبعت للمعالجة ومش بتتخزن، ومعرّف جهاز عشوائي
- [ ] الفئة العمرية: 16–17 و+18
- [ ] تفعيل Google Play Billing (الباقات في `docs/experts/02-revenue-pricing.md`)، والتحقق من الشراء على السيرفر (`quota.grantPaid`)
- [ ] **Google Play Integrity** قبل منح التحليلات المجانية (حاليًا الحماية بحد لكل IP وسقف يومي عام: `IP_ANALYSES_PER_DAY` و`GLOBAL_ANALYSES_PER_DAY`)
- [ ] قاعدة بيانات (Postgres/Redis) بدل ملف الحصص لو هتشغّل أكتر من نسخة سيرفر
- [ ] الإطلاق بعيد عن موسم امتحانات الثانوية في يونيو ويوليو
