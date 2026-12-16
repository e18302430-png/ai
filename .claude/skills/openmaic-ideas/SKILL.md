---
name: openmaic-ideas
description: Reference-only notes on OpenMAIC (Tsinghua's open AI-classroom platform, MIT) — ideas worth borrowing for توقّع without vendoring their 149 MB Next.js codebase. Use when deciding whether a classroom/interactive feature is worth building for tawaqqa, or comparing tawaqqa's AI routing to theirs.
---
# أفكار من OpenMAIC (مرجع، مش كود)

المصدر: github.com/THU-MAIC/OpenMAIC (MIT، ورقة JCST'26). **ما اتنسخش كود**: منصة كاملة ١٤٩ ميجا بـ Next.js/PostgreSQL،
وهي منافِس تعليمي مش مكتبة. ده ملف أفكار بس — تقارن بيه قرارات توقّع. آخر مراجعة: 16 ديسمبر 2026 (v1.6.1).

## اللي يستاهل ناخد منه فكرة (مش كود)
- **توجيه الموديلات بـ provider/slot** (`openmaic.yml`): كل «مهمة» (outline, slide, TTS, search) ليها موديل محدد،
  والمفاتيح في env كـ `${VAR}`. **توقّع عنده نظام أقوى بالفعل** (`server/src/ai-chain.ts`: free قبل paid، breaker، دور) —
  فمفيش حاجة ننقلها، بس المبدأ (مهمة ← موديل) هو نفسه.
- **Deep Interactive Mode**: بدل ما الطالب يتفرّج، بيلعب — محاكاة/تجربة/لعبة/٣D/خريطة ذهنية HTML.
  **ده الفرق الحقيقي الوحيد الناقص في توقّع.** مكلف وبطيء في البناء؛ ماينفعش دلوقتي (مشكلة توقّع الأهم: الطالب
  مش عارف يستخدم الموجود). سجّلناه كفكرة مستقبلية لو الطاقة والفلوس سمحوا.
- **سبورة + معلم بيتكلم + زملاء**: توقّع عنده «مدرّس بودكاست» و«السبورة» بالفعل، فإحنا مش بعيد.
- **تصدير الدرس** (PPTX/HTML/ZIP) وundo على مستوى الكورس: أفكار واجهة كويسة، مش أولوية.

## القرار الثابت
ماتثبتش كودهم في `tawaqqa`. أي ميزة تفاعلية تتبني **بستايل توقّع وأدواته** (Remotion/React الموجودين)،
مش بنسخ منهم، وبس لما تخدم الطالب المصري فعلاً. البساطة (خطوة أولى واضحة) أهم من أي ميزة جديدة.
