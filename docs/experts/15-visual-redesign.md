# 15 — إعادة التصميم البصري لـ«توقّع» (Visual Redesign Spec)

Expert 1/5 — Senior product/visual designer. Scope: `tawaqqa/app/src/index.css`, `screens/Landing.tsx`, `screens/Home.tsx`, `ui/Shell.tsx`, plus card/empty-state patterns used by `NewAnalysis.tsx`, `Result.tsx`, `LectureStudio.tsx`.

## ما المشكلة الحالية (تشخيص في 6 نقاط)

1. **Generic "AI-lavender" look**: lavender wash (`--bg #f1eefc`), violet gradient buttons, a gradient logo, a gradient hero, glowing purple shadows. It looks like every AI template from 2023–24 and has no tie to studying or to Egypt.
2. **No visual hierarchy**: every element is a white rounded card with the same 20px radius and the same shadow. Nothing is "the one thing to do now".
3. **The landing speaks to subjects, not students**: hero demo tabs are Physics / Anatomy / Accounting. A Grade 1 Azhari student or an Arts student at Assiut sees nothing that applies to them. Six emoji "problem cards", then a long trust block, then pricing — the visitor is never asked "who are you?".
4. **Emoji used as icons** (📚 🧭 🌙 🎙️ 🫁 💡 🗓️): inconsistent rendering across Android OEMs, so it looks cheap.
5. **Shell overload**: 10–11 sidebar items with equal weight. On mobile there's a floating pill nav, a raised FAB, *and* a floating "اقترح علينا" FAB, all competing in the bottom 120px.
6. **Home is a stack, not a dashboard**: hero, next step, paywall, studio promo, up-next, today, tip, library, stress card and subjects, all at the same weight. Above the fold on a 360×740 phone you see the greeting, a purple box and half a card.

---

## 1. Brand direction (5 lines)

1. **Personality: «كراسة المذاكرة الذكية»**, a smart study notebook. Warm paper, sharp ink, and one **yellow highlighter** that marks what matters. It's calm and confident, like the top student in class, not a sci‑fi robot.
2. **Why it fits Egyptian students**: every student, from Thanaweya to Azhar to Kasr El‑Aini, studies with a ملزمة, a pen and a highlighter (فسفوري). The product literally *highlights what's likely to come*, so the brand metaphor *is* the product.
3. **Color logic**: ink‑blue (`#2445C8`) for action and trust (it reads as the official exam/"pen" color), highlighter yellow (`#FFD23F`) only for "this matters" emphasis, and warm off‑white paper instead of a tinted wash.
4. **Form language**: flat surfaces with hairline borders, almost no shadow, 12–16px radii (not 20–26), a strong type scale, real SVG icons (one 2px stroke set), and a marker underline under key words in headlines.
5. **Avoid**: purple/violet gradients, glows, glassmorphism, sparkles ✦, robot‑as‑hero, emoji icons, gradient text, more than one accent per screen, and "AI" in headlines. The mascot stays only for empty states and celebrations, at ≤120px.

---

## 2. Design tokens (ready to paste over `:root` in `index.css`)

Contrast notes were computed with WCAG relative luminance. All text pairs are AA, most are AAA.

| Pair | Ratio |
|---|---|
| `--ink #14161F` on `--bg #FAF8F3` | ≈17:1 |
| `--muted #5B6070` on `--bg` | ≈5.9:1 (AA body) |
| `#FFFFFF` on `--brand #2445C8` | ≈7.6:1 (AAA) |
| `--ink` on `--hl #FFD23F` | ≈12.5:1 (highlighter is a *background* only, never text on white) |
| dark `--brand #8AA4FF` on dark `--bg #0E1117` | ≈7.9:1 |
| dark `--ink #ECEEF4` on dark `--card #161A23` | ≈15:1 |
| dark `--muted #9AA1B2` on dark `--card` | ≈6.6:1 |

```css
:root {
  /* ---------- Surfaces (warm paper) ---------- */
  --bg: #FAF8F3;          /* page */
  --bg-2: #F3F0E8;        /* alt section band */
  --card: #FFFFFF;
  --card-2: #F7F5EF;      /* inputs, inner rows */
  --sunk: #EFECE4;        /* tracks, skeletons */
  --line: #E6E2D8;        /* hairline */
  --line-strong: #D3CEC1; /* inputs, dividers that must be seen */

  /* ---------- Text ---------- */
  --ink: #14161F;
  --ink-2: #2E3240;       /* secondary headings */
  --muted: #5B6070;
  --faint: #8A8F9C;       /* placeholders, disabled — never body text */

  /* ---------- Brand ---------- */
  --brand: #2445C8;       /* ink blue: primary action, links, focus */
  --brand-hover: #1C379F;
  --brand-ink: #FFFFFF;
  --brand-soft: #E8EDFC;  /* selected nav, chips */
  --hl: #FFD23F;          /* highlighter: emphasis bg, active stage, "likely" marks */
  --hl-soft: #FFF3C4;
  --accent: #0E8A6A;      /* Nile green: success, streaks, "done" */

  /* ---------- Probability tiers (unchanged semantics, retuned) ---------- */
  --t-very: #D9480F;
  --t-likely: #B7791F;
  --t-possible: #0E8A6A;
  --t-unlikely: #8A8F9C;

  /* ---------- Chart series (brand-first) ---------- */
  --s1: #2445C8; --s2: #E8590C; --s3: #0E8A6A; --s4: #E0A800; --s5: #C2255C;

  --ok: #12804F;
  --warn: #B7791F;
  --bad: #C92A2A;

  /* ---------- Type ---------- */
  --f-body: "IBM Plex Sans Arabic", system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif;
  --f-display: "Readex Pro", "IBM Plex Sans Arabic", system-ui, sans-serif;
  --fs-xs: 12px;   /* labels, captions */
  --fs-sm: 14px;   /* meta, secondary */
  --fs-md: 16px;   /* body (never below 16 on inputs: iOS zoom) */
  --fs-lg: 18px;   /* card titles, lede on phone */
  --fs-xl: 22px;   /* section h2 (app) */
  --fs-2xl: clamp(24px, 3.2vw, 30px);  /* screen h1 (app), landing h2 */
  --fs-3xl: clamp(30px, 5.2vw, 52px);  /* landing hero h1 */
  --fs-num: clamp(28px, 4vw, 40px);    /* big stats, price */
  --lh-tight: 1.25;  /* display (Arabic needs > 1.15 for diacritics) */
  --lh-body: 1.7;

  /* ---------- Radii ---------- */
  --r-xs: 6px;    /* bars, tags */
  --r-sm: 10px;   /* inputs, small buttons, chips */
  --r: 14px;      /* cards, buttons */
  --r-lg: 20px;   /* hero panels, sheets, modals */
  --r-pill: 999px;

  /* ---------- Elevation (flat by default) ---------- */
  --shadow-0: none;
  --shadow-1: 0 1px 2px rgb(20 22 31 / .06);                                  /* cards */
  --shadow-2: 0 2px 4px rgb(20 22 31 / .06), 0 8px 24px rgb(20 22 31 / .08);   /* hover, sticky bars */
  --shadow-3: 0 12px 40px rgb(20 22 31 / .16);                                 /* modals, sheets */
  --shadow: var(--shadow-1); /* back-compat alias */

  /* ---------- Spacing (4px base) ---------- */
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 20px;
  --sp-6: 24px; --sp-8: 32px; --sp-10: 40px; --sp-12: 48px; --sp-16: 64px; --sp-20: 80px;
  --gutter: 16px;            /* phone side padding; 24 ≥640; 32 ≥960 */
  --lw: 1200px;              /* landing max width */
  --aw: 1160px;              /* app wide max width */
  --tap: 48px;               /* min touch target */

  /* ---------- Motion ---------- */
  --dur-1: 120ms;  /* press, hover color */
  --dur-2: 200ms;  /* toggles, tabs, chips */
  --dur-3: 320ms;  /* sheets, accordions, reveal */
  --dur-4: 600ms;  /* bar fills, count-ups */
  --ease: cubic-bezier(.2, .7, .2, 1);
  --ease-out: cubic-bezier(.16, 1, .3, 1);

  --safe-top: env(safe-area-inset-top, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  color-scheme: light;
}

/* Dark = "night study desk": blue-black, not purple-black */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #0E1117; --bg-2: #12161E; --card: #161A23; --card-2: #1C212C; --sunk: #222836;
    --line: #262C39; --line-strong: #353D4E;
    --ink: #ECEEF4; --ink-2: #CDD2DE; --muted: #9AA1B2; --faint: #6B7385;
    --brand: #8AA4FF; --brand-hover: #A8BCFF; --brand-ink: #0E1117; --brand-soft: #1B2442;
    --hl: #FFD23F; --hl-soft: #3A3316; --accent: #34C79B;
    --t-very: #FF8A5B; --t-likely: #E8B04A; --t-possible: #34C79B; --t-unlikely: #7D8597;
    --s1: #8AA4FF; --s2: #F08A4B; --s3: #34C79B; --s4: #E8B04A; --s5: #F06595;
    --ok: #4CC38A; --warn: #E8B04A; --bad: #FF7B72;
    --shadow-1: 0 0 0 1px rgb(255 255 255 / .02);
    --shadow-2: 0 8px 24px rgb(0 0 0 / .4);
    --shadow-3: 0 16px 48px rgb(0 0 0 / .55);
    color-scheme: dark;
  }
}
:root[data-theme="dark"] { /* duplicate the block above verbatim */ }

@media (prefers-reduced-motion: reduce) {
  :root { --dur-1: 0ms; --dur-2: 0ms; --dur-3: 0ms; --dur-4: 0ms; }
}
```

**Base rules that go with it**
```css
body { background: var(--bg); color: var(--ink); font: 400 var(--fs-md)/var(--lh-body) var(--f-body); } /* remove radial wash + background-attachment: fixed (janky on Android) */
h1, h2, h3 { font-family: var(--f-display); font-weight: 700; line-height: var(--lh-tight); letter-spacing: 0; }
.num, .stat .val, .plan-price { font-variant-numeric: tabular-nums; }
/* the signature: marker highlight under a key word */
.mark { background: linear-gradient(transparent 58%, var(--hl) 58% 92%, transparent 92%); padding-inline: .08em; border-radius: 2px; }
:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
.btn.primary { background: var(--brand); color: var(--brand-ink); box-shadow: none; border-radius: var(--r); }
.btn.primary:hover { background: var(--brand-hover); }
.btn:active { transform: translateY(1px); transition: transform var(--dur-1) var(--ease); }
.logo { background: var(--ink); color: var(--hl); border-radius: var(--r-sm); } /* flat ink tile, yellow mark */
```
Numerals: use Arabic‑Indic digits? **No.** Keep Western digits (Egyptian students read percentages and prices in Western digits on phones and in exams). Keep `250` and `92%` as they are.

---

## 3. Landing page (`Landing.tsx`): section by section

Max width `--lw` 1200px, gutter 16/24/32. Section padding: 56px on phone, 96px on desktop. Bands alternate `--bg` and `--bg-2`; there are **no** blobs or grid masks (delete `.l-blobs`, `.l-hero::before/::after`).

### 3.0 Nav (sticky, 64px)
- Right (RTL start): logo tile + «توقّع».
- Center (≥960 only): «إزاي بيشتغل» · «الخدمات» · «السعر» · «الأسئلة».
- Left: «ع/EN» text button, «دخول» ghost, «ابدأ مجانًا» primary (40px tall).
- Phone: logo + «ابدأ مجانًا» + a menu icon that opens a sheet. **Remove** «اقتراحات» from the nav; it moves to the footer.

### 3.1 Hero: speaks to everyone, then asks "who are you?"
Layout: ≥960 two columns 6/6 (copy on the right, live preview card on the left); phone is one column with the copy first.

- Eyebrow chip (`--hl-soft` bg, ink text): **«لكل طالب في مصر — ثانوي، أزهري، بكالوريا، وكل الجامعات»**
- H1 (`--fs-3xl`): **«ذاكر الأهم الأول.»** on line 1, and **«وتوقّع يعلّملك عليه.»** on line 2, with `<span class="mark">الأهم</span>`.
- Lede (`--fs-lg`, muted, max 52ch): **«ارفع ملازمك ومحاضراتك وامتحانات السنين اللي فاتت — وتوقّع يرتبلك المنهج حسب الأهم، ويعملك خطة يوم بيوم، وامتحانات تجريبية، ومدرّس يشرحلك بالعامية في أي وقت.»**
- **Stage picker** (the core change, replaces the demo tabs). It's a 3‑option segmented control, 56px tall and full width on phone:
  - **«ثانوي عام»** (sub: «أولى · تانية · تالتة · بكالوريا»)
  - **«أزهري»** (sub: «علمي · أدبي»)
  - **«جامعة»** (sub: «118 جامعة · كل الكليات»)

  Selecting one: (a) swaps the preview card on the left to a *generic, stage‑appropriate* example (see below); (b) stores `stage` in `localStorage` and passes it to onboarding so the student never picks it twice; (c) changes the CTA label.
- Primary CTA (56px, full width on phone, 360px on desktop): **«ابدأ مجانًا»**. Secondary text link: **«شوف إزاي بيشتغل ↓»**.
- Under the CTA, three inline checks in `--ok`: «من غير فيزا» · «احتمالات مش ضمانات» · «ملفاتك ليك إنت بس».
- Google/email login moves **out of the hero** into a bottom sheet/modal opened by the CTA. The hero must not contain a form.

**Preview card per stage** (one card, not a phone mock, no rotation). Title row: «خريطة الأهم» + chip «مثال توضيحي». Four rows, each with a % chip, a topic and a bar. Topics are deliberately cross‑subject and generic so no one feels excluded:
- ثانوي: «الباب الأول — أسئلة المقال» 88% · «المسائل على القوانين» 74% · «النصوص والقراءة» 61% · «التعريفات» 40%
- أزهري: «الفقه — أحكام العبادات» 86% · «النحو — الإعراب» 72% · «التفسير — الحفظ والمعنى» 58% · «المنطق» 37%
- جامعة: «Midterm topics المتكررة» 90% · «أسئلة الدكتور المفضلة» 76% · «Chapter 4–6» 55% · «المقدمة والتعريفات» 35%

Footnote (12px, muted): «مثال توضيحي — التوقع الحقيقي بيطلع من امتحانات مدرسك أو دكتورك أنت.»

### 3.2 Social proof strip (directly under the hero, `--bg-2` band)
One row of 4 stats (2×2 on phone, no cards, just number + label with a 1px divider):
«+880 ألف طالب ثانوية عامة في 2026» · «+4 مليون طالب جامعي» · «118 جامعة · 27 محافظة» · «250 جنيه للترم كله».
Below: a horizontal scroll of real testimonial cards (from `testimonials()`); only render when ≥3 exist. Each card shows the quote, then «الاسم · المرحلة · المحافظة». Sources line stays at 11px.

### 3.3 How it works: 3 steps (`#how`)
H2: **«3 خطوات وتبقى عارف تذاكر إيه»**. Three columns (≥768) / a vertical numbered list (phone). Each step has a 40px ink circle with a yellow number, a title and one line, plus a small UI snippet illustration (SVG, not a screenshot).
1. **«صوّر أو ارفع»**: «الملزمة، المحاضرة، أو امتحانات السنين اللي فاتت — صور أو PDF.»
2. **«توقّع يرتّب»**: «في دقايق بيطلعلك المواضيع مرتبة من الأهم للأقل، بأسلوب ممتحنك.»
3. **«ذاكر بخطة»**: «خطة يوم بيوم لحد الامتحان، وامتحان تجريبي، ومدرّس يرد عليك 24 ساعة.»

### 3.4 Services grid (`#services`), replaces the 6 emoji "problems"
H2: **«كل اللي محتاجه للمذاكرة.. في مكان واحد»**. Grid: 3 cols ≥960, 2 cols ≥560, 1 col below. Each card: 40px icon tile (`--brand-soft` bg, `--brand` stroke icon), title (`--fs-lg`), one line (muted). The first card spans 2 columns on desktop and gets a `--hl-soft` background (hero feature).
1. **«خريطة الأهم»**: «كل مواضيع المادة مرتبة حسب احتمال إنها تيجي.» *(featured)*
2. **«خطة يوم بيوم»**: «بتغطي المنهج كله وبتبدأ بالأهم، ومتظبطة على ميعاد امتحانك.»
3. **«امتحان تجريبي»**: «بأسلوب الممتحن، وبيتصحح فورًا.»
4. **«اسأل توقّع»**: «مدرّس بيشرح من ملزمتك أنت، بالعامية.»
5. **«استوديو المحاضرة»**: «ارفع المحاضرة أو سجّلها ← ملخص، خريطة ذهنية، وبطاقات.»
6. **«صوّرها وخلاص»**: «الشيت المصوّر يطلع ملف نضيف جاهز للطباعة.»
7. **«الجدول والتذكيرات»**: «عدّاد لكل امتحان وتذكير قبل كل محاضرة.»
8. **«مكتبة المادة»**: «امتحانات قديمة ومحاضرات لكل جامعة وكلية.»

Below the grid, one honesty line (replacing the long «ليه مش غش» block, which moves into the FAQ): «✓ مفيش امتحانات مسرّبة — بنحلل بس الامتحانات القديمة اللي إنت بترفعها. ✓ أدوات الحل بتقف وقت امتحانات الثانوية العامة الرسمية.»

### 3.5 Pricing (`#pricing`)
H2: **«سعر واحد للترم كله»**. Sub: «جرّب ببلاش الأول. ولما تقتنع، اشترك.»
Two cards side by side (≥768), stacked on phone with **paid first**:
- **Free card** (white): «مجاني» / «0 جنيه» / 5 checks (existing free list) / ghost button «ابدأ مجانًا».
- **Paid card** (2px `--brand` border, a «الأكثر اختيارًا» `--hl` chip on the top edge): «الترم كله» / **250** at `--fs-num` + «جنيه — مرة واحدة» / «يعني أقل من 2 جنيه في اليوم» / `PLAN.featuresAr` checks / primary «اشترك بـ 250 جنيه» / under it: «فودافون كاش · InstaPay» and «🛡 فلوسك ترجعلك كاملة خلال 7 أيام» (use a shield SVG, not an emoji).

### 3.6 FAQ (`#faq`)
H2: **«أسئلة الطلاب والأهالي»**. Keep the 8 existing Q&As and add «ليه توقّع مش غش؟» as Q2 (fold in the honesty block). Accordion rows are 56px min, have a hairline divider and a chevron on the inline‑end, and the max width is 760px, centered. Only one open at a time.

### 3.7 Final CTA + footer
Ink band (`--ink` bg, white text): H2 **«ذاكر بخطة، مش بخوف.»** + `--hl` button with ink text **«ابدأ مجانًا دلوقتي»**.
Footer: logo · «سياسة الخصوصية» · «الشروط» · «الدعم على واتساب» · «اقترح علينا» · ©. **Remove** the floating 💡 FAB and the inline `SuggestionsBoard` from the landing.

---

## 4. App shell, Home dashboard, cards, empty states

### 4.1 Desktop sidebar (≥960) — `Shell.tsx`
- 248px wide, `--card` bg, 1px `--line` inline‑end border, no blur.
- Top: logo + «توقّع». Then a full‑width primary «＋ تحليل مادة جديدة» (48px), **above** the nav, not below.
- Nav in **3 labeled groups** (12px muted group labels):
  - **«ذاكر»**: الرئيسية · خطتي · استوديو المحاضرة · المكتبة
  - **«تابع»**: الجدول · تقدّمي
  - **«أدوات»**: الأدوات
- Bottom (pinned): plan status chip («مجاني — باقي 1 تحليل» / «مشترك ✓»), then a compact row of 3 icon buttons: الإعدادات · الدعم · اقتراحات. Admin only appears in that row for admins.
- Active item: `--brand-soft` bg, `--brand` text, and a 3px `--brand` bar on the inline‑start edge. Item height 44px, radius `--r-sm`.
- Content area: `max-width: var(--aw)`, padding 32px.

### 4.2 Phone bottom nav (<960)
- **Docked, not floating**: full width, `--card` bg, top hairline, height 64px + safe‑area. No rounded pill.
- 5 slots: **الرئيسية · خطتي · [＋] · المحاضرات · المزيد**. The center ＋ is a 52px **square‑ish (r=16) ink‑blue** button sitting inside the bar (no −30px lift, no 5px ring, no glow).
- «المزيد» opens a bottom sheet with: الجدول, تقدّمي, الأدوات, المكتبة, الإعدادات, الدعم, اقتراحات.
- Labels are 12px/600; active state = `--brand` icon + label + a 4×20px pill indicator above the icon.
- **Delete the floating `.sugg-fab` everywhere in the app.** Suggestions live in «المزيد» and the desktop footer row.
- Screen bottom padding = 64 + safe + 16.

### 4.3 Home dashboard (`Home.tsx`)
**Above the fold on a 360×740 phone (must all be visible without scrolling):**
1. **Top bar (56px)**: «صباح الخير، أحمد» (`--fs-lg`, bold) + a muted line with the stage and the day, e.g. «تالتة ثانوي · الاتنين». Inline‑end: plan chip + avatar (32px). The help icon moves to «المزيد».
2. **«مهمة النهارده» focus card** (the single hero; replaces the purple `.hero` and merges `NextStepCard`). White card with a 4px `--hl` inline‑start bar; `--r-lg`; padding 20.
   - Line 1: subject chip + countdown chip «فاضل 12 يوم» (`--t-very` text if ≤3 days).
   - Title (`--fs-xl`): the next concrete task, e.g. «راجع: الحث الكهرومغناطيسي — 25 دقيقة».
   - Progress: «2 من 5 مهام النهارده» + 6px bar in `--accent`.
   - Primary «كمّل» (48px, full width on phone) + ghost «غيّر المهمة».
3. **Quick actions row**: 4 equal square tiles (72px tall, icon + 12px label): «تحليل جديد» · «اسأل توقّع» · «امتحان تجريبي» · «سجّل محاضرة». They're horizontally scrollable at <360px.

**Below the fold (phone order):** «القادم» (next lecture + next exam, 2‑up) → «خطة النهارده» task list → «موادي» → contextual paywall (only when triggered) → a single rotating «نصيحة» card. The "stressed?" (نَفَس) entry moves into the task list as an inline chip when the exam is ≤3 days away; the library and studio promos go away (they're in nav/quick actions).

**Desktop (≥960)**: 12‑col grid, gap 24.
- Row 1: focus card (8 cols) | «القادم» stacked (4 cols).
- Row 2: quick actions as 4 tiles across 12 cols.
- Row 3: «خطة النهارده» (8 cols) | «موادي» (4 cols).
- Row 4: tip / paywall (full width, only if present).

### 4.4 Card styles (one system, 4 variants)
```css
.card        { background: var(--card); border: 1px solid var(--line); border-radius: var(--r); padding: var(--sp-5); box-shadow: var(--shadow-1); }
.card.focus  { border-radius: var(--r-lg); border-inline-start: 4px solid var(--hl); padding: var(--sp-6); }
.card.quiet  { background: var(--card-2); box-shadow: none; }            /* secondary info */
.card.action { cursor: pointer; transition: border-color var(--dur-2) var(--ease), box-shadow var(--dur-2) var(--ease); }
.card.action:hover { border-color: var(--line-strong); box-shadow: var(--shadow-2); }
.card.action:active { transform: scale(.99); }
.list-row    { display: grid; grid-template-columns: 40px 1fr auto; gap: 12px; align-items: center; min-height: 64px; padding: 12px 16px; border-bottom: 1px solid var(--line); } /* task list: rows inside ONE card, not N cards */
.chip        { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: var(--r-pill); font: 600 var(--fs-xs)/1 var(--f-body); background: var(--sunk); color: var(--ink-2); }
.chip.hl     { background: var(--hl-soft); color: var(--ink); }
.chip.brand  { background: var(--brand-soft); color: var(--brand); }
```
Rules: lists are rows inside one card (task list, subjects). Never nest cards in cards. Subject color appears only as a 10px dot or the icon tile, never as a full card background. Icon tiles are 40px with radius `--r-sm` and `color-mix(var(--subject) 14%, var(--card))` bg with the subject‑color icon (instead of white‑on‑solid).

### 4.5 Empty states (one pattern)
Centered inside the card: 96px line illustration (or the mascot at ≤96px), title (`--fs-lg`), one muted line, one primary button. Copy:
- Home, no subjects: **«لسه مفيش مواد»** / «ارفع ملزمة أو امتحانات قديمة لأول مادة، وتوقّع يرتبلك الأهم في دقايق.» / **«حلّل أول مادة»**
- Today, nothing due: **«خلّصت مهام النهارده 🎉»** → use a check SVG instead of the emoji / «عايز تسبق؟ اعمل امتحان تجريبي سريع.» / ghost **«امتحان تجريبي»**
- Schedule empty: **«ضيف جدولك»** / «ضيف محاضراتك وامتحاناتك وهنفكّرك بكل حاجة.» / **«ضيف محاضرة»**
- Lecture studio empty: **«أول محاضرة؟»** / «ارفع PDF أو سجّل صوت المحاضرة.» / **«ارفع محاضرة»**
- Loading = skeletons (`--sunk` blocks with a `--dur-4` shimmer), never spinners on dashboard cards.

---

## 5. Responsive rules (320 → 1440)

| Breakpoint | Gutter | Layout |
|---|---|---|
| 320–359 | 12px | 1 col; quick actions scroll horizontally; stats 2×2; hero h1 30px; stage picker stacks vertically (3 rows of 56px) |
| 360–559 | 16px | 1 col; stage picker = 3 equal segments; quick actions 4‑up |
| 560–767 | 20px | services 2 cols; upnext 2‑up; pricing stacked |
| 768–959 | 24px | landing hero still 1 col but the preview card sits beside the stage picker; how‑it‑works 3 cols; pricing 2 cols; app still uses the bottom nav |
| 960–1279 | 32px | sidebar appears, bottom nav hidden; landing hero 2 cols; Home 12‑col grid |
| 1280–1440+ | 32px | content capped (`--lw` 1200 landing / `--aw` 1160 app), centered; never stretch text lines > 72ch |

Hard rules:
- **Touch targets ≥ 48×48px** (`--tap`) for every button, nav item, chip that acts, accordion row and checkbox label. Icon buttons are 44px visual but must keep a 48px hit area via padding. Keep ≥8px between adjacent targets.
- Inputs are ≥48px tall at 16px font (prevents iOS zoom).
- No horizontal page scroll at 320px. Only `.seg`, quick actions and testimonials may scroll inside themselves (`overflow-x: auto; scroll-snap-type: x mandatory`).
- Use logical properties only (`margin-inline-start`, `inset-inline-end`, `padding-inline`) so EN/LTR flips for free. Chevrons/arrows mirror via `[dir=rtl] .flip { transform: scaleX(-1) }`.
- Fixed/sticky elements respect `--safe-top/--safe-bottom`. At most one fixed element at the bottom per screen (the nav **or** a primary sticky CTA, never both stacked plus a FAB).
- Type is fluid only for display sizes (`clamp`); body stays 16px at every width.
- Charts: min height 180px on phone, labels ≥11px, tap‑to‑show tooltip.

---

## 6. The 12 highest‑impact visual changes (prioritized)

| # | Change | File(s) |
|---|---|---|
| 1 | Replace the lavender/violet token block with the paper/ink/highlighter tokens above (light + dark + reduced motion); remove the body radial wash | `app/src/index.css` (`:root`, dark blocks, `body`) |
| 2 | Kill all violet gradients and glow shadows: `.btn.primary`, `.logo`, `.nav-fab`, `.hero`, `.avatar`; switch to flat `--brand` and `--shadow-1/2` | `app/src/index.css` |
| 3 | Landing hero rewrite: new H1 with `.mark`, an all‑stages eyebrow, and **stage picker ثانوي/أزهري/جامعة** replacing the physics/anatomy/accounting `demos`; login moved into a sheet | `app/src/screens/Landing.tsx`, `index.css` (`.l-hero*`, new `.stage-pick`) |
| 4 | Replace the 6 emoji "problem" cards with the 8‑item services grid (SVG icons, one featured card) | `Landing.tsx`, `index.css` (`.l-problems` → `.l-services`) |
| 5 | Reorder the landing: hero → proof strip → 3 steps → services → pricing → FAQ (with the honesty Q folded in) → final CTA; remove `SuggestionsBoard`, `.l-blobs` and the 💡 FAB | `Landing.tsx` |
| 6 | Home: replace the purple `.hero` + `NextStepCard` with one «مهمة النهارده» focus card plus the quick‑action row above the fold | `app/src/screens/Home.tsx`, `ui/NextStepCard.tsx`, `index.css` |
| 7 | Home: 12‑col desktop grid; the task list and subjects become rows inside one card each; drop the studio/library/stress promo cards | `Home.tsx`, `index.css` (`.home-grid`, `.task-card` → `.list-row`) |
| 8 | Phone nav: docked 64px bar, inline ＋ button, «المزيد» sheet; remove `.sugg-fab` from the app | `app/src/ui/Shell.tsx`, `index.css` (`.bottom-nav`, `.nav-fab`, `.sugg-fab`) |
| 9 | Desktop sidebar: new‑analysis button on top, 3 grouped sections, utilities pinned at the bottom with a plan chip | `Shell.tsx`, `index.css` (`.side`) |
| 10 | Replace every emoji used as an icon (📚🧭🌙🎙️🫁💡🗓️⏰📅🛡️) with one 2px‑stroke SVG set | `app/src/ui/icons.tsx`, `Landing.tsx`, `Home.tsx`, `Shell.tsx` |
| 11 | Unify the card system (`.card`, `.card.focus`, `.card.quiet`, `.card.action`, `.chip`) and radii (14/20); apply it to the result tabs and the upload list | `index.css`, `screens/Result.tsx`, `screens/NewAnalysis.tsx` (`.file-row`, `.choice`) |
| 12 | Standard empty states + skeleton loaders; shrink the mascot to ≤96px and use it only in empty/celebration moments | `Home.tsx`, `screens/LectureStudio.tsx`, `screens/Schedule.tsx`, `ui/art.tsx`, `index.css` (`.empty`, new `.skeleton`) |

**Acceptance check for the redesign**: at 360×740, the landing shows the H1, the stage picker and the CTA without scrolling; Home shows the focus task, its «كمّل» button and the quick actions without scrolling; no violet hex values remain (`grep -i "6a4ce2\|8b74ff\|9f8bff" src` returns nothing); Lighthouse a11y ≥ 95.
