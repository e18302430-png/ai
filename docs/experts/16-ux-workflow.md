# 16 — UX & Workflow Architecture (expert 2 of 5)

Scope: sign-in → onboarding → personalised app → exam day, for «توقّع». Based on a read of
`App.tsx`, `ui/EmailLogin.tsx`, `screens/Onboarding.tsx`, `screens/Landing.tsx`, `screens/Home.tsx`,
`screens/Settings.tsx`, `ui/Shell.tsx`, `lib/catalog.ts`, `lib/catalog-data.json`, `lib/subjects.ts`,
`lib/supabase.ts`, and `supabase/ALL_MIGRATIONS.sql`.

## 0. What the code does today (problems to fix)

| # | Finding | Where |
|---|---|---|
| A | The gate to onboarding is just `if (!p.whatsapp)`. Once a phone number is saved, the student counts as "ready" even with no grade, university or faculty. | `App.tsx` `resolve()` |
| B | Onboarding asks for name, phone, *thanaweya/university* (2 buttons), age and consent. There is no governorate, university, faculty, grade or track step. The comment still says "after the first Google sign-in". | `screens/Onboarding.tsx` |
| C | `profiles` only has `level` and a free-text `track`. There is nowhere to store governorate, university, faculty, grade or academic year. | `ALL_MIGRATIONS.sql` l.4–19 |
| D | The catalog has `g1/g2/g3/bac` but **no Azhar secondary**. It has 118 universities with `gov` set to the main campus only, and 46 faculties with **no university→faculty mapping**. | `catalog-data.json` |
| E | `signInWithOtp` sends `emailRedirectTo`. If the email template contains both a magic link and a code, a phone user who taps the link in Gmail's in-app browser gets signed in **there**, not in the PWA/app. PKCE then fails with "invalid flow state". | `lib/supabase.ts` l.51 |
| F | Wrong-code and expired-code errors show the same message. The code-entry state is lost on a refresh or when the app is killed (Android often kills the app while the user is in Gmail). | `ui/EmailLogin.tsx` |
| G | The sidebar has 11 flat items. The phone bottom bar shows Home, Lectures, ＋, Schedule and Tools. Settings and sign-out are hidden: you reach them only by tapping the greeting on Home, and sign-out sits mid-page with no confirmation. | `ui/Shell.tsx`, `screens/Settings.tsx` |
| H | Home does not use the profile. Subjects come only from past analyses, so a new student sees an empty dashboard. `Bank` gets only `level`. | `screens/Home.tsx`, `App.tsx` |
| I | Sign-out does not clear local IndexedDB/settings, so the next person on a shared phone sees the previous student's data. | `App.tsx` `onSignOut` |

---

## 1. Sign-in flow fixes (email + 6-digit code)

**Principle: the code is primary and the link is a fallback. The student must never be told to "open the link on this device".**

1. **Email template (Supabase → Auth → Templates → Magic Link / OTP).** Put `{{ .Token }}` big and centred at the top. Keep the link in small text underneath: «أو افتح الرابط ده من نفس المتصفح». Subject: `كود الدخول لتوقّع: {{ .Token }}`. With the code in the subject, students can read it from the notification without opening Gmail.
2. **Link opened in another browser or app (edge case E).**
   - Keep `emailRedirectTo`, but point it to `https://<domain>/auth/callback`.
   - On that route: if `exchangeCodeForSession` / `verifyOtp(token_hash)` succeeds, continue as normal.
   - If it fails with flow-state or PKCE errors, show this screen instead of a raw error:
     «الرابط اتفتح في متصفح تاني. ارجع للتطبيق واكتب الكود اللي في نفس الإيميل (6 أرقام).» with a button «نسخت الكود – افتح توقّع».
   - Better: make the email link use `token_hash` (`{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email`). Verifying with `verifyOtp({token_hash,type:'email'})` needs no PKCE verifier, so it works in **any** browser. The session then lives in that browser, so also show «تم الدخول هنا. لو بتستخدم التطبيق، اكتب الكود فيه.»
3. **Keep the pending state.** On send, save `{email, sentAt}` to `localStorage` (`tq_pending_login`, 15-min TTL). On mount, `EmailLogin` restores step = "code" and recomputes the resend timer from `sentAt`. This covers the Android app being killed while the student is in Gmail.
4. **Code arrives late.**
   - After 20 s, show the hint «الكود ممكن يتأخر لحد دقيقة. بُص في Spam / Promotions / «كل الرسائل».»
   - After 60 s, enable «ابعت تاني».
   - After the 2nd resend, also offer «جرّب إيميل تاني» and «ادخل بجوجل» (if Google is enabled) and «كلّمنا واتساب».
   - Note: **any** of the codes sent within the expiry window is valid. Supabase keeps only the latest, so the copy must say «استخدم آخر كود وصلك».
5. **Resend timer.** Use 60 s, then 120 s, then 300 s (exponential), stored with `sentAt`. Show it as `ابعت تاني بعد 0:45`. Map the server 429 "rate limit" to the same countdown, not to an error.
6. **Wrong vs expired code.**
   - Map `otp_expired` to «الكود ده انتهى. ابعت كود جديد.» and focus the resend button.
   - Map an invalid token to «الكود مش مظبوط — راجع الأرقام.» Clear the field, keep focus, and shake the field.
   - After 5 wrong tries, show «كتير غلط. اطلب كود جديد.» and disable the input until resend.
7. **Input polish.**
   - Use one `<input autocomplete="one-time-code" inputMode="numeric" pattern="\d{6}">` with `dir="ltr"`. Keep the current component, but also accept paste with spaces/dashes and Arabic-Indic digits (٠-٩ → 0-9). Today `replace(/\D/g,"")` **strips Arabic digits**, which is a bug for Arabic keyboards.
   - Auto-submit at 6 digits, as today.
8. **Email typos.** Suggest corrections for `gmial.com`, `gmail.con`, `yahoo.co` and similar: «قصدك ahmed@gmail.com؟».
9. **After verify.** Show a full-screen «بندخّلك…» spinner while `loadProfile` runs, so the Landing page does not flash back.
10. **Clean sign-out.** Ask for confirmation, then call `supabase.auth.signOut()`, `store.deleteEverything()` (local cache only, since cloud data is safe), clear `tq_pending_login`, and reset to Landing. Copy: «تسجيل الخروج؟ بياناتك محفوظة على حسابك وهترجعلك أول ما تدخل تاني.» Buttons «اخرج» / «لا، خليني».

---

## 2. Onboarding spec

The gate is a new derived flag, `profile_complete`. The app is "ready" only when
`full_name && whatsapp && stage && (stage==='university' ? university_id && faculty_id && academic_year : grade && (track || grade==='g1'))`.
Replace `if (!p.whatsapp)` in `App.tsx` with `isProfileComplete(p)` from `lib/profile.ts`, so existing users with a phone but no academic data go back through steps 2–3, pre-filled.

The wizard is one route with a progress bar of 3 steps (`١ من ٣`), a back arrow, and state kept in `sessionStorage` so a refresh loses nothing. Each step is one screen on a phone.

### Step 1 — «عرّفنا بيك»
| Field | UI | Validation | Copy |
|---|---|---|---|
| الاسم | text, `autocomplete=name`, max 60 | ≥ 2 letters, Arabic or Latin, no digits | «اسمك (هنناديك بيه)» |
| موبايل واتساب | `+20` prefix chip and 10/11-digit input, `dir=ltr` | `normalizeEgyptPhone` → `^\+201[0125]\d{8}$`; accept Arabic digits and a leading 0 | «رقم الواتساب» · helper «للدعم وتذكير الامتحانات بس — مش هنبعت إعلانات.» · error «الرقم لازم يبدأ بـ 010 / 011 / 012 / 015 ويكون 11 رقم» |
| السن | segmented control «أقل من 18 / 18 أو أكتر» | required | if under 18, show the guardian checkbox (existing copy) |
| موافقة | checkbox | required | existing `wa_consent` |

Button: «التالي».

### Step 2 — «بتدرس فين؟» (stage)
Four large cards with icons:
- «ثانوي عام» (الصف الأول / التاني / التالت)
- «البكالوريا المصرية»
- «ثانوي أزهري»
- «جامعة / معهد»

### Step 3a — School (ثانوي عام / بكالوريا / أزهري)
1. **المحافظة**: searchable list of the 27 governorates (`GOVERNORATES`). Used for local exam-centre info, leaderboards and future «طلاب محافظتك».
2. **الصف**
   - ثانوي عام: g1 / g2 / g3.
   - بكالوريا: «السنة الأولى» (shared with g1) / «السنة التانية» / «السنة التالتة». *Catalog gap: the `bac` entry is one grade. Split it into `bac1/bac2/bac3` in `catalog-data.json`, per doc 10.*
   - أزهري: «أولى / تانية / تالتة ثانوي أزهري». *Catalog gap: add an `azhar` stage with grades `az1..az3` and tracks `sci`/`lit`, with subjects that include القرآن الكريم، الفقه، التفسير، الحديث، التوحيد، النحو، الصرف، البلاغة، الأدب، plus the culture subjects of each track.*
3. **الشعبة / المسار**: shown only when the grade has more than one track. g1 skips it (`general`). g2: علمي / أدبي. g3: علمي علوم / علمي رياضة / أدبي. bac: الطب وعلوم الحياة / الهندسة وعلوم الحاسب / الأعمال / الآداب والفنون.
4. **Subject preview (confirm)**: chips from `track.subjects`, all pre-selected. The student can deselect, and can add a second-language choice (فرنساوي / ألماني / إيطالي…). Copy: «دي موادك — شيل اللي مش بتذاكره أو زوّد». The result is saved to `profiles.subjects`.
5. **العام الدراسي**: auto-set (`2026/2027`, computed from today with a 1-Aug rollover). Not shown, but editable in Settings.

### Step 3b — University cascade
1. **المحافظة** (27).
2. **الجامعة**: list filtered by `u.gov === governorate`, grouped by `UNI_GROUPS` type headers. A search box searches **all 118**, because many universities have branches in other governorates (Azhar branches, the Ahliya universities). A footer link reads «جامعتي مش موجودة» and opens a free-text field saved to `university_other`; admins review these in AdminPanel.
3. **الكلية**: searchable list of the 46 `FACULTIES`. The ones most common at that university type sort first. A footer link «كليتي مش موجودة» opens free text (`faculty_other`). *Recommended catalog addition: `universities[].faculties: string[]`, so the list can be filtered. Until then, show all 46 with search.*
4. **الفرقة**: «إعدادي / أولى / تانية / تالتة / رابعة / خامسة / سادسة / امتياز». The options are capped by faculty: med goes to 6 plus امتياز, eng goes إعدادي to 4, most others go to 4.
5. **القسم / الشعبة** (optional, free text with suggestions): e.g. «كهرباء»، «محاسبة»، «إنجليزي».
6. **Subject preview**: chips from `FACULTY_SUBJECTS[faculty_id]`, plus subjects other students used in the exam bank for the same uni+faculty+year. Copy: «اختار مواد الترم ده (تقدر تغيّرها بعدين)». Saved to `profiles.subjects`.

Finish: «يلا نبدأ 🎯». The save is a single `updateProfile`. Then show `WelcomeParty`, whose first CTA is «ارفع أول محاضرة/ملزمة».

Validation rule for every pick: «التالي» stays disabled until the step is valid, and the missing field is outlined with a one-line reason. Never show a blocking alert.

### Database changes

```sql
-- 2026-12 profile academic identity
alter table public.profiles
  add column if not exists governorate      text,
  add column if not exists stage            text check (stage in ('thanaweya','bac','azhar','university')),
  add column if not exists grade            text,   -- g1|g2|g3|bac1|bac2|bac3|az1|az2|az3|prep|y1..y6|intern
  add column if not exists track            text,   -- exists already; now holds catalog track id (sci|math|lit|med|eng|biz|arts|general)
  add column if not exists university_id    text,
  add column if not exists university_other text,
  add column if not exists faculty_id       text,
  add column if not exists faculty_other    text,
  add column if not exists department       text,
  add column if not exists academic_year    text check (academic_year is null or academic_year ~ '^\d{4}/\d{4}$'),
  add column if not exists subjects         jsonb not null default '[]'::jsonb,  -- [{ar,en,key}]
  add column if not exists onboarded_at     timestamptz;

-- keep legacy `level` consistent for existing code (Bank, analyze)
create or replace function public.profiles_sync_level() returns trigger language plpgsql as $$
begin
  if new.stage is not null then
    new.level := case when new.stage = 'university' then 'university' else 'thanaweya' end;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists profiles_sync_level on public.profiles;
create trigger profiles_sync_level before insert or update on public.profiles
  for each row execute function public.profiles_sync_level();

alter table public.profiles add constraint profiles_uni_complete check (
  stage is distinct from 'university'
  or (coalesce(university_id, university_other) is not null and coalesce(faculty_id, faculty_other) is not null)
) not valid;

create index if not exists profiles_cohort_idx
  on public.profiles(stage, grade, track, university_id, faculty_id, governorate);
```

RLS: the existing own-row update policy covers these columns. Make sure the policy (or a trigger) still prevents students from writing `role`, `plan` and `paid_until`.

`Profile` type (`lib/supabase.ts`): add these fields. Add `lib/profile.ts` exporting `isProfileComplete`, `profileSubjects(p)` and `profileLabel(p)`. For example, `profileLabel` returns «تالتة ثانوي — علمي رياضة» or «هندسة القاهرة — أولى».

---

## 3. Information architecture

### Services, grouped into 5 destinations
| Destination | Contains (existing screens) |
|---|---|
| **الرئيسية** Home | personalised dashboard (below) |
| **موادي** Subjects | one page per profile subject. Inside a subject: analyses (`Result`), lectures (`LectureTool`/Studio), cards (`CardsTab`), q-bank (`QBankTab`), tutor (`TutorTab`), plan for that subject. *This is the main structural change: services hang off the subject, not a flat menu.* |
| **＋ ارفع** (centre FAB) | a sheet with «حلّل ملزمة/امتحانات سابقة» (`NewAnalysis`), «سجّل/ارفع محاضرة» (`LectureStudio`), «صوّر سؤال» (`tools:scan`), «ورقة إجابة بابل» (`BubbleSheet`) |
| **جدولي** Plan | `Schedule` (exams + lectures calendar) with `PlanAll` (today's tasks) as tabs «النهارده / الأسبوع / الامتحانات» |
| **أنا** Me | `Progress`, `Bank` (بنك الامتحانات), `Tools` (Focus, Nafas, Calculators, GradeBox, Parent report), `Suggestions`, `Support`, `Checkout`, Settings, **sign-out**, **لوحة الإدارة** (admin only) |

### Phone (bottom bar, 5 slots)
`الرئيسية · موادي · [＋] · جدولي · أنا`

- The 💡 suggestions FAB goes away; it lives under «أنا».
- A top app bar on every main screen shows the logo, a quota pill, a support icon, and an avatar. The avatar opens «أنا».

### Desktop (sidebar)
```
[logo] توقّع
  الرئيسية
  موادي ▸ (expands to the student's subjects, each clickable)
  جدولي
  بنك الامتحانات
  أدوات المذاكرة
  تقدّمي
  ───────────
  [ + ارفع ملزمة/محاضرة ]   (primary button)
  ───────────
  مساعدة · اقتراحات
  ───────────
  [avatar] أحمد — تالتة ثانوي علمي رياضة ▾
       الملف الشخصي والإعدادات
       الاشتراك
       لوحة الإدارة   (role=admin only, with badge «أدمن»)
       تسجيل الخروج
```
The account block is pinned at the bottom of the sidebar. This is the standard place users look for sign-out.

### Settings (`screens/Settings.tsx`), reordered
1. **ملفي الدراسي**: name, phone, governorate, stage/grade/track or university/faculty/year, subjects. Each opens the same onboarding step component in edit mode. Add a yearly prompt in August: «بدأت سنة جديدة؟ حدّث صفّك».
2. الاشتراك.
3. الإشعارات (email/WhatsApp toggles that already exist in the DB).
4. المظهر واللغة.
5. الخصوصية (export/delete).
6. **تسجيل الخروج**: a full-width red-outline button at the bottom, with confirmation.

### Home dashboard (personalised), top to bottom
1. **Greeting with identity**: «صباح الخير يا أحمد 👋» / «تالتة ثانوي — علمي رياضة · فاضل ١٨٣ يوم على امتحانات الثانوية». The date is the official exam date from the catalog per stage; for university, it is the student's nearest exam from `exams`.
2. **Next-step card** (`NextStepCard`, `lib/nextStep.ts`): exactly one big action. Examples: «راجع ٢٠ بطاقة فيزياء (٨ دقايق)», «امتحان كيمياء بعد ٣ أيام — حل الامتحان التجريبي», «ارفع ملزمة أول مادة».
3. **مهام النهارده**: 3–5 tasks across subjects, with checkboxes (existing `todays_plan`).
4. **موادي**: horizontal chips/cards from `profile.subjects`, **shown even before any upload**. Each card shows mastery % or the empty state «ارفع أول ملف». Tapping a card opens the subject page.
5. **الامتحانات الجاية**: next 3 from `exams`, with countdown.
6. **من بنك الامتحانات**: «امتحانات سابقة لـ هندسة القاهرة — رياضة ١» (filtered by profile, not just level).
7. **Streak / weekly minutes** (from `stats.ts`), plus the Nafas/Focus shortcut.
8. A quota/paywall pill, shown only when relevant.

---

## 4. Core loop: first day to exam day

| Phase | Student does | Platform does | Screens |
|---|---|---|---|
| **Day 0 (≈3 min)** | Signs in with the email code, then the 3-step onboarding | Pre-lists subjects; Home already looks full | EmailLogin → Onboarding → WelcomeParty → Home |
| **Day 0 first value (<2 min)** | Taps ＋, uploads a chapter, old exams or a lecture recording | Analysis: topic map, likely questions, cards, plan | NewAnalysis → Processing → Result |
| **Day 0 commit** | Enters exam dates (school dates are auto-filled from the catalog) | Builds a back-planned schedule across subjects | Schedule |
| **Daily (15–60 min)** | Opens the app, follows the Next-step card, ticks tasks, reviews SRS cards, asks the tutor | Spaced repetition, daily WhatsApp/email reminder at the student's chosen time, streak | Home → Subject → Cards/QBank/Tutor |
| **After each lecture** | Records or uploads the lecture | Summary, cards, questions, all added to that subject | LectureStudio |
| **Weekly** | Takes a mixed quiz and checks progress | Weak-topic report, parent report (optional), plan re-balance | Progress, Tools:parent |
| **T-14 days** | — | Switches to exam mode: past papers from Bank, timed mocks, bubble sheet | Bank, BubbleSheet, QBank |
| **T-1 day** | Opens «ليلة الامتحان» | One-page cheat-sheet of the highest-probability topics, Nafas breathing, sleep reminder | Result:map, Tools:nafas |
| **Exam day** | — | Morning message «بالتوفيق يا أحمد 💪 راجع الـ ٥ نقط دول بس» | WhatsApp/email |
| **After the exam** | Rates the exam («جه زي التوقّع؟») and optionally uploads the paper to Bank | Improves predictions, unlocks the next subject focus | Bank upload, Suggestions |

Loop metric: **days with ≥1 completed task per week** (target 4/7).

---

## 5. Ten most important UX changes (prioritised)

1. **Full academic onboarding and a `profile_complete` gate.** Add the 3-step wizard with the governorate→university→faculty→year cascade and the stage→grade→track picks, plus the SQL migration above.
   *Files:* `screens/Onboarding.tsx` (rewrite into steps, or `screens/onboarding/*`), new `lib/profile.ts`, `App.tsx` (`resolve()` gate), `lib/supabase.ts` (Profile type), `supabase/ALL_MIGRATIONS.sql` (+ new migration file).
2. **Catalog gaps.** Add Azhar secondary (az1–3 × sci/lit with subjects), split the Baccalaureate into its 3 years, add `universities[].faculties` and branch governorates.
   *Files:* `lib/catalog-data.json`, `lib/catalog.ts` (`STAGES`, `gradesFor(stage)`, `tracksFor(grade)`, `universitiesIn(gov)`).
3. **Robust email-code sign-in.** Code-first template, `token_hash` callback route, persisted pending state, Arabic-digit support, wrong vs expired errors, back-off resend, typo hints.
   *Files:* `ui/EmailLogin.tsx`, `lib/supabase.ts` (`sendEmailCode` redirect, `verifyTokenHash`), `App.tsx` (handle `/auth/callback`), Supabase email template.
4. **Personalised Home from the profile, not only from uploads.** Subjects are pre-listed, with a countdown, a Bank teaser filtered by uni/faculty/grade, and one Next-step card.
   *Files:* `screens/Home.tsx`, `lib/nextStep.ts`, `App.tsx` (pass `profile`), `ui/NextStepCard.tsx`.
5. **Navigation restructure: 5 tabs plus a pinned account block.**
   *Files:* `ui/Shell.tsx` (`MainTab`, sidebar groups, bottom bar `home·subjects·＋·plan·me`, remove 💡 FAB), `App.tsx` (`BOTTOM_NAV`, new `me`/`subjects` routes).
6. **Subject-centric pages («موادي»).** A subject hub that aggregates analyses, lectures, cards, q-bank and tutor for one subject.
   *Files:* new `screens/Subjects.tsx` + `screens/SubjectHub.tsx`, reusing `Result.tsx` tabs, `CardsTab.tsx`, `QBankTab.tsx`, `TutorTab.tsx`, `LectureTool.tsx`.
7. **Clear, safe sign-out.** Confirmation, clearing of the local cache, a fixed position in the sidebar footer and at the bottom of Settings, and an entry in «أنا».
   *Files:* `screens/Settings.tsx`, `ui/Shell.tsx`, `App.tsx` (`onSignOut` → `store.deleteEverything()` + reset state), `lib/store.ts`.
8. **No re-asking: profile pre-fills every form.** NewAnalysis level/university/faculty/subject, Bank filters, Schedule subjects and LectureStudio subject all default from the profile, and each shows a "change" link instead of a picker.
   *Files:* `screens/NewAnalysis.tsx`, `screens/Bank.tsx`, `screens/Schedule.tsx`, `screens/LectureStudio.tsx`, `App.tsx` (pass `profile`/`profileSubjects`).
9. **The ＋ action sheet makes services obvious.** Four clearly named entry points with a one-line benefit each, e.g. «حلّل ملزمة — اعرف إيه اللي هيجي في الامتحان».
   *Files:* new `ui/CreateSheet.tsx`, `ui/Shell.tsx` (`onNew` opens the sheet), `App.tsx`.
10. **Editable profile and yearly rollover.** «ملفي الدراسي» in Settings reuses the onboarding step components; an August prompt advances the grade/year; admin sees «university_other / faculty_other» submissions to grow the catalog.
   *Files:* `screens/Settings.tsx`, `screens/Onboarding.tsx` (export step components), `screens/AdminPanel.tsx`, `lib/profile.ts`.

### Key Arabic copy (reference)
- Landing login: «ادخل بإيميلك — هنبعتلك كود من ٦ أرقام» / button «ابعتلي الكود».
- Code screen: «اكتب الكود اللي وصلك على ahmed@gmail.com» · «مش لاقيه؟ بُص في Spam أو Promotions» · «ابعت تاني بعد 0:45» · «غيّر الإيميل».
- Onboarding headers: «عرّفنا بيك (١ من ٣)» · «بتدرس فين؟ (٢ من ٣)» · «اختار صفّك وشعبتك (٣ من ٣)» / «جامعتك وكليتك (٣ من ٣)».
- Subjects confirm: «دي موادك — شيل اللي مش بتذاكره أو زوّد».
- Finish: «جاهزين! توقّع اتظبط على مقاسك 🎯» / CTA «ارفع أول ملزمة».
- Sign-out confirm: «تسجيل الخروج؟ بياناتك محفوظة على حسابك.» — «اخرج» / «لا، خليني».
