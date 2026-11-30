# 30 — Growth & pricing: 1,000 paying students in one exam season with zero budget

> Egyptian edtech growth lead · 30 Nov 2026 · Code read + demo at 390×844 (screenshots in scratchpad `e30/`). I only list points that are new, or that docs 09/11/23 raised and the code still doesn't do. **[verify]** = unconfirmed number.

**Bottom line:** the product has the right *pieces* (class challenge, parent WhatsApp, honest paywalls, 24h unlock on payment), but **no loop closes**. Nothing records who brought whom, so teachers, ambassadors and group admins can't be paid. And every share leaves the app without a link back. 1,000 payers works out to roughly 25k signups at 4%. With no ad budget, that only happens if each payer brings in about 1.5 more.

## 1. Funnel audit

| Stage | What exists | Leak | Fix |
|---|---|---|---|
| **Acquisition** | Landing `Landing.tsx:186-222`. Challenge links `/c/:id` (`App.tsx:43`, `challenges.ts`) | No attribution anywhere: no `?ref`, no teacher/ambassador code (grep finds none). Doc 09's channels 2, 4 and 5 can't be paid out. The domain is a subdomain of an unrelated brand, which reads badly in a TikTok bio. | Store `?ref=CODE` → `profile.referred_by`, add a code field in Checkout, and show a referrer column in the admin panel. Buy a short brand domain (~$10/yr, the only spend) **[verify]**. |
| **Landing trust** | Pricing card `Landing.tsx:274,277` | "الأكثر اختيارًا" badge with zero users. "أقل من 2 جنيه في اليوم" is false today: 62 days left works out to ~4 EGP/day, and the in-app `perDay()` (`paywall.ts:82`) says so. Students screenshot mismatches like this. | Drop the badge. Use `perDay()` on the landing page too. Replace the stats row (`:219-222`, which shows market size, not traction) with a live count of challenge attempts once it passes 500. |
| **Activation** | 2-step onboarding (`Onboarding.tsx`) with required phone. 1 lifetime analysis (`limits.ts:12`) | No "how did you hear / teacher code" field. A sign-in wall comes before any value: a TikTok viewer can't see a sample map without an account. | Add an optional "كود مدرسك أو صاحبك" field in step 1, prefilled from `?ref`. Add a public sample map per subject from the shared bank (doc 09 SEO idea; still missing). |
| **Viral: challenge** | Friend plays with no account and gets **all answers + explanations** (`challenges.ts:129`, `ChallengePage.tsx:110-125`). The CTA is a bare `href="/"` at the very bottom (`:129`) | (a) The friend gets the full payoff with no reason to sign up. Doc 09 said "registration required to see answers": **not done**. (b) The owner can take their own challenge and see 10 model answers, which bypasses paywall moment 2 (`Result.tsx:320`). (c) The inviter gets no credit and no reward. | Show score + rank without an account, and gate the explanations behind a free sign-up that carries `ref=<owner>`. Credit the owner (see change #2). |
| **Viral: share** | Result share `Result.tsx:41` uses `share_text` (`i18n.ts:142`) | The text has **no URL**. No image card. The watermark (`Watermark.tsx`) puts name/phone on screenshots but no brand or link. | Share a 9:16 PNG "خريطة الأهم" with the top 3 topics, the student's first name, a QR code and a ref link. Add the domain to the watermark string. |
| **Parent** | Weekly report text `Tools.tsx:258`. Paywall parent message `paywall.ts:87` | The report has **no link and no pay button** (doc 11's moment 5 is still unfixed). The paywall's parent message links to `location.origin`, so there is no attribution and no prefilled checkout. | Append "اشتراك الترم كله 250 ج، ادفع من هنا: <domain>/pay?u=<id>". Build a `/pay` page a parent can complete without logging in. |
| **Revenue** | Manual Vodafone Cash/InstaPay + receipt (`Checkout.tsx`), 24h provisional unlock (`:46`) | 6 steps across 3 apps (copy number → leave → transfer → screenshot → return → upload). Teens often have no wallet. | Ship it now: a `tel:` link that prefills the Vodafone Cash USSD transfer (`*9*7*<number>*250#`) **[verify code]**. An InstaPay payment link (ipn.eg) **[verify]**. "ابعت الإيصال على واتساب بدل الرفع" as a fallback. Later: Paymob/Kashier wallets + cards ≈2.5–3% + ~2–3 EGP per transaction, Fawry reference codes ≈2–3% with a minimum fee. Both need a commercial register **[verify all]**. Fawry matters most for parents paying cash. |
| **Retention** | Exam/daily/weekly emails (`reminders.ts:100-151`), exam-in-3-days paywall (`Home.tsx:118`) | No lifecycle email for free users: nothing for "signed up, never analysed", "analysed, didn't pay", or "payment pending/rejected". The weekly email has no paywall or share hook. | Three triggered emails (D+1, D+3, exam-minus-5) using the same `layout()`. Add a "تحدّى دفعتك" button to the weekly email. |

## 2. Top 8 changes, ranked by expected paid conversions

1. **Referral attribution + teacher/ambassador codes.** `?ref` → localStorage → `profiles.referred_by`. Add a "كود (اختياري)" field in Checkout. Admin view: payers per code. This unlocks every zero-budget channel. Commission: 50 EGP per payer, paid by Vodafone Cash from that payment's revenue.
2. **"هات 3 = ترم ببلاش" double-sided reward.** The friend gets **+1 free analysis** at signup via your link, so the cost lands only on signups. The inviter gets 50 EGP off per paying friend, and 3 paying friends = a free term (manual refund at first). Show it on the Paywall card as the line "أو هات 3 صحابك يشتركوا وترمك ببلاش".
3. **Challenge sign-up gate.** After a friend submits: "جبت 6/10، الترتيب 4 من 23. سجّل ببلاش في ثانية وشوف الإجابات الصح وليه". Google button inline, carrying the owner's ref.
4. **Shareable 9:16 result card** (canvas → `navigator.share({files})`): top 3 topics with probability bars, "خريطة امتحان د. فلان — <subject>", QR + ref link. This is the TikTok/Status asset.
5. **Parent `/pay?u=` page + link in the weekly report.** The parent is the real payer. The page shows the child's minutes and mock score, the price and refund terms, and the Vodafone Cash `tel:` button.
6. **One-tap Vodafone Cash** (`tel:` USSD) + WhatsApp receipt fallback. Target: provisional unlock under 3 minutes from the paywall tap.
7. **Fix landing honesty**: per-day price, badge, and a sample map visible without login. Cheap, and it protects trust in group chats, where one "scam?" reply kills a post.
8. **Lifecycle emails**: D+1 "ارفع امتحان سنة واحدة بس وشوف أهم 3 مواضيع", D+3 locked-mass reminder using `lockedSummary().mass`, and exam-minus-5.

## 3. Zero-budget 30-day playbook (1–30 Dec, before the 2–21 Jan university exams; Thanaweya mid-years ~9–14 Jan)

- **Days 1–5:** ship changes #1, #3 and #6. The founder runs the analysis personally on the top 20 shared past papers (Commerce Ain Shams/Cairo, Law, Medicine 1st year) to fill the bank.
- **Days 3–30, TikTok/Reels:** one 25s screen-recording a day. Format: upload → map → "وطلع فعلًا في 2024". Use only real past exams (no "leaks").
- **Days 5–30, Telegram/WhatsApp batch groups:** offer admins a free term plus 50 EGP per payer under their code. Post a challenge, not an ad.
- **Teachers:** 10 Thanaweya center teachers get 30% under their code and a class leaderboard via a challenge from their own past exams.
- **Ambassadors:** 2 per faculty in 15 faculties. Free term + 50 EGP per payer. Weekly payouts by Vodafone Cash (paying fast is the recruitment message).
- **KPI gates:** day 10 ≥ 1,500 signups; day 30 ≥ 8k signups, ≥ 300 payers, ≥ 1.3 friends per sharer. If you're short, double down on whichever code ranks top.

**Post 1 (TikTok, 25s):**
"لو عندك امتحان محاسبة مع د. فلان في يناير… استنى. أنا رفعت امتحانات آخر 4 سنين على «توقّع»، شوف طلعلي إيه: الموضوع ده جه 4 مرات من 4. ده مش تسريب، دي امتحاناته القديمة متحللة. جرّبها ببلاش، اللينك في البايو، واكتب كود DOF عشان تاخد تحليل زيادة."

**Post 2 (batch group, admin-posted):**
"يا جماعة عملتلكم تحدّي 10 أسئلة بأسلوب د. فلان من امتحانات السنين اللي فاتت 🏆 من غير تسجيل. اللي هيقفل 10/10 هنحطه في البوست 👀 <link>"

**Post 3 (teacher to the parents' group):**
"السلام عليكم يا أولياء الأمور. ولادنا عندهم امتحان نص السنة بعد أسبوعين. أنا مجهزلهم على منصة «توقّع» خطة مرتبة من أهم الأجزاء في امتحاناتي القديمة، ومدرس ذكي يجاوب أسئلتهم بالليل. الاشتراك 250 ج للترم كله (أقل من حصة)، وفيه استرجاع خلال 7 أيام. كود الفصل: MR-AHMED."

## 4. Pricing recommendation

- **Keep 250 EGP all-subjects, one plan.** It is below one private session (150–400 EGP) and roughly 2–4 group-center sessions **[verify center prices]**. "الترم كله بتمن حصة" is true and fits in one sentence. Per-subject pricing (e.g. 79/subject) would look cheaper, but it adds a decision at the paywall and cuts revenue per payer for Thanaweya students (7 subjects). Don't split.
- **Fix the late-term problem:** buying on 30 Nov gets 62 days for 250. Doc 23's "باقي الترم + الترم الجاي" still isn't in code (`termEnd()` only rolls over within 14 days, `config.ts:165`). From 1 Dec, sell **250 = now through 31 Jul** as a launch-cohort offer, capped at the first 1,000 payers (a true cap, so a believable urgency).
- **Group price instead of discounts:** "5 من دفعتك = 200 ج للواحد" through a shared code. It costs ~20% of price, which matches the ambassador commission, and it creates 5 payers at once.
- **Don't add more free usage.** The current free tier (1 analysis, top 3 topics, 5 tutor questions + 1/day) is about right. Grow it only through referrals (+1 analysis per invite), so generosity buys distribution instead of leaking value.
