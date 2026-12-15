import { InviteFriends } from "../ui/InviteFriends";
import { ParentInvite } from "../ui/ParentInvite";
import { ProofStrip } from "../ui/ProofStrip";
import { familyCheck } from "../lib/api";
import { familyPrice, familyToken } from "../lib/family";
import { TrustCard } from "../ui/TrustCard";
import { useEffect, useState } from "react";
import { OFFER_SHORT_PLANS, PAY_INSTAPAY, PAY_VODAFONE_CASH, PLAN, SHORT_PLANS, chosenPlan, discountLabel, planName, termEnd, type PlanCode } from "../lib/config";
import { isUniStudent, perDay, perSubject } from "../lib/paywall";
import { myPayments, paySettings, submitPayment, type PayMethod, type PaySettings, type Payment } from "../lib/cloudData";
import { health, paymentSubmitted, payWithPaymob } from "../lib/api";
import { cloud, normalizeEgyptPhone } from "../lib/supabase";
import { compressImage } from "../lib/api";
import { useT } from "../ui/context";
import { BatchProof } from "../ui/BatchProof";
import { ReviewWall } from "../ui/ReviewWall";
import { markPayStarted } from "../lib/track";
import { savedExamAt } from "../lib/hoursPlan";

/** Instant payment (Paymob: card or any mobile wallet) when it is switched on, plus manual transfer + receipt approved by an admin. */
/** No plan picked yet: the exam's closeness decides (≤ 3 days → the exam pass, else the month). */
function defaultPlan(): PlanCode {
  if (!OFFER_SHORT_PLANS) return "all";
  const at = savedExamAt();
  return at && at - Date.now() <= 3 * 86_400_000 ? "exam_pass" : "monthly";
}

export function Checkout({ paidUntil, notice, onDone, onPaid }: { paidUntil: string | null; notice?: string | null; onDone: () => void; /** Refreshes the app's quota/profile; resolves true when the account is open now. */ onPaid?: () => Promise<boolean> }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  // Short plans appear once the database knows how long each one lasts (migration 0027).
  const [shortOk, setShortOk] = useState(OFFER_SHORT_PLANS);
  const [instant, setInstant] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payErr, setPayErr] = useState<string | null>(null);
  useEffect(() => { void health().then((h) => { if (!OFFER_SHORT_PLANS || (h && Number(h.schema) < 27)) setShortOk(false); setInstant(!!h?.services?.paymob && Number(h?.schema) >= 29); }); }, []);
  // No plan chosen: pick by how close the exam is (a «من 20 ج» button must not land on 125).
  const [code, setCode] = useState<PlanCode>(() => (OFFER_SHORT_PLANS ? chosenPlan() ?? defaultPlan() : "all"));
  const short = shortOk ? SHORT_PLANS.find((p) => p.code === code) : undefined;
  const [history, setHistory] = useState<Payment[]>([]);
  // «ادفع الفرق بس»: a short pass bought in the last 14 days counts toward the term plan.
  const credit = (() => {
    const p = history.find((x) => x.status === "approved" && (x.plan_code === "exam_pass" || x.plan_code === "monthly") && Date.now() - new Date(x.created_at).getTime() < 14 * 86_400_000);
    return p && Number(p.amount_egp) > 0 && Number(p.amount_egp) < PLAN.egp ? Number(p.amount_egp) : 0;
  })();
  // «👨‍👩‍👧 خصم الإخوات»: a brother/sister behind the family link is subscribed → half price (not with the upgrade credit).
  const [family, setFamily] = useState<{ token: string; name: string } | null>(null);
  useEffect(() => {
    const t = familyToken();
    if (t) void familyCheck(t).then((r) => r.ok && setFamily({ token: t, name: r.name ?? "" })).catch(() => {});
  }, []);
  const base = short ? { code: short.code, egp: short.egp } : { code: PLAN.code, egp: PLAN.egp - credit };
  const familyOn = !!family && !(credit > 0 && !short);
  const plan = familyOn ? { ...base, egp: familyPrice(base.egp) } : base;
  // Numbers come from the admin panel (fallback: build-time env) — change them any time without a redeploy.
  const [nums, setNums] = useState<PaySettings>({ vodafone_cash: PAY_VODAFONE_CASH, instapay: PAY_INSTAPAY });
  const [method, setMethod] = useState<PayMethod>(PAY_VODAFONE_CASH || !PAY_INSTAPAY ? "vodafone_cash" : "instapay");
  useEffect(() => {
    void paySettings({ vodafone_cash: PAY_VODAFONE_CASH, instapay: PAY_INSTAPAY }).then((s) => {
      setNums(s);
      setMethod((m) => (m === "vodafone_cash" && !s.vodafone_cash && s.instapay ? "instapay" : m === "instapay" && !s.instapay && s.vodafone_cash ? "vodafone_cash" : m));
    });
  }, []);
  const [sender, setSender] = useState("");
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<boolean | "fail">(false);


  const refresh = () => cloud && myPayments().then(setHistory).catch(() => {});
  useEffect(() => {
    refresh();
  }, []);

  const receiver = method === "vodafone_cash" ? nums.vodafone_cash : nums.instapay;
  // Vodafone Cash «تحويل فلوس» code: the dialer opens with receiver + amount filled in; the student only types their PIN.
  const vfDigits = nums.vodafone_cash.replace(/\D/g, "");
  const ussd = /^01\d{9}$/.test(vfDigits) ? `*9*7*${vfDigits}*${plan.egp}#` : "";
  const senderOk = method === "instapay" ? sender.trim().length >= 3 : !!normalizeEgyptPhone(sender);
  // The transfer screenshot is required: no screenshot, no request (the admin checks it before activating).
  const ready = senderOk && !!receipt && !busy;
  const [shot, setShot] = useState<string | null>(null);
  useEffect(() => {
    if (!receipt) { setShot(null); return; }
    const u = URL.createObjectURL(receipt);
    setShot(u);
    return () => URL.revokeObjectURL(u);
  }, [receipt]);
  const active = paidUntil && new Date(paidUntil) > new Date();
  const pending = history.some((p) => p.status === "pending" && p.method !== "paymob");
  const shown = history.filter((p) => !(p.method === "paymob" && p.status === "pending"));

  async function payNow() {
    setPaying(true);
    setPayErr(null);
    markPayStarted();
    try {
      location.href = await payWithPaymob(plan.code);
    } catch {
      setPaying(false);
      setPayErr(tr("الدفع الفوري مش متاح دلوقتي. جرّب كمان شوية، أو حوّل بالطريقة اللي تحت.", "Instant payment isn't available right now. Try again soon, or use the transfer below."));
    }
  }

  async function submit() {
    if (!receipt) { setMsg({ ok: false, text: tr("ارفع سكرين شوت التحويل الأول 📸", "Upload the transfer screenshot first 📸") }); return; }
    setBusy(true);
    setMsg(null);
    const pendingMsg = tr("عندك طلب دفع لسه بيتراجع ✅ مش محتاج تبعت تاني. هيوصلك إشعار أول ما يتفعّل.", "You already have a request under review ✅ No need to send again.");
    try {
      // Ask fresh before sending: the history on screen may be stale or may have failed to load (double receipts).
      const latest = await myPayments().catch(() => null);
      if (latest) setHistory(latest);
      if (latest?.some((x) => x.status === "pending" && x.method !== "paymob")) { setMsg({ ok: true, text: pendingMsg }); return; }
      const paymentId = await submitPayment({
        plan_code: plan.code,
        amount_egp: plan.egp,
        method,
        sender_phone: method === "vodafone_cash" ? normalizeEgyptPhone(sender)! : sender.trim().slice(0, 80),
        reference: `${credit && !short ? `${reference.trim()} [ترقية: خصم ${credit} ج]` : reference.trim()}${familyOn ? ` [👨‍👩‍👧 خصم إخوات: ${family!.name || "أخ/أخت مشترك"} ${family!.token.slice(0, 6)}]` : ""}`.trim().slice(0, 80),
        receipt: await compressImage(receipt!),
      });
      markPayStarted();
      if (paymentId) void paymentSubmitted(paymentId);
      // Tell the truth: unlocked now only if the server actually opened it (the provisional day is once per student).
      const open = (await onPaid?.()) ?? true;
      setMsg({ ok: true, text: open
        ? tr(`وصلنا طلبك ✅ كل حاجة اتفتحتلك دلوقتي فورًا، وكمّل مذاكرة عادي. بنراجع التحويل (غالبًا أقل من ساعتين) وبعدها ${short ? `«${short.ar}» بتشتغل ${short.days} أيام` : "الاشتراك بيتفعّل للترم كله"}.`, "Request received ✅ Everything is unlocked right now, keep studying. We verify the transfer (usually under 2 hours), then your plan starts.")
        : tr("وصلنا طلبك ✅ هيتفعّل أول ما نراجع التحويل (غالبًا أقل من ساعتين)، وهيوصلك إشعار. فلوسك في أمان.", "Request received ✅ It activates as soon as we verify the transfer (usually under 2 hours).") });
      setReceipt(null);
      setReference("");
      refresh();
    } catch (e) {
      // 23505: the database already holds a pending request for this student (migration 0040).
      if ((e as { code?: string })?.code === "23505") { setMsg({ ok: true, text: pendingMsg }); refresh(); return; }
      setMsg({ ok: false, text: tr("حصلت مشكلة في الإرسال. جرّب تاني أو كلّمنا على الواتساب.", "Couldn't submit. Try again or message us on WhatsApp.") });
    } finally {
      setBusy(false);
    }
  }

  // A request in review (or Paymob opened) = not someone who walked away: App won't ask «ليه مشيت».
  useEffect(() => { if (pending) markPayStarted(); }, [pending]);

  if (!cloud) {
    return (
      <main className="screen stack-lg">
        <h2 style={{ fontSize: 24 }}>{tr("الباقات", "Plans")}</h2>
        <div className="banner">{tr("الدفع بيشتغل بعد ربط المنصة بـ Supabase (وضع العرض الحالي محلي).", "Payments work once the platform is connected to Supabase (current demo is local).")}</div>
        <PlanCard />
      </main>
    );
  }

  return (
    <main className="screen stack-lg">
      <header className="section-head">
        <h2 style={{ fontSize: 24 }}>{tr("اشترك في توقّع", "Subscribe to Tawaqqa")}</h2>
        <button className="link-btn" onClick={onDone}>{tr("رجوع", "Back")}</button>
      </header>
      {notice && <div className="banner" role="status">ℹ️ {notice}</div>}
      {isUniStudent() && <InviteFriends compact />}
      {active && <div className="banner">{tr(`باقتك شغالة لحد ${new Date(paidUntil!).toLocaleDateString("ar-EG")}. لو اشتركت تاني المدة هتتزود.`, `Your plan is active until ${new Date(paidUntil!).toLocaleDateString("en-GB")}. Buying again extends it.`)}</div>}

      {shortOk && (
        <div className="plan-pick" role="radiogroup" aria-label={tr("اختار الباقة", "Choose a plan")}>
          {SHORT_PLANS.map((p) => (
            <button key={p.code} type="button" role="radio" aria-checked={code === p.code} className="plan-opt" onClick={() => setCode(p.code)}>
              <b>{p[lang]}</b><span className="plan-opt-price">{p.was > p.egp && <s>{p.was}</s>} {p.egp} {tr("ج", "EGP")}</span><small>{lang === "ar" ? p.noteAr : p.noteEn}</small>
            </button>
          ))}
          <button type="button" role="radio" aria-checked={code === "all"} className="plan-opt best" onClick={() => setCode("all")}>
            <b>{tr("الترم كله", "Whole term")}</b><span className="plan-opt-price">{PLAN.was > PLAN.egp && <s>{PLAN.was}</s>} {PLAN.egp} {tr("ج", "EGP")}</span><small>{tr("الأوفر · لحد آخر امتحان", "Best value · until your last exam")}</small>
          </button>
        </div>
      )}
      {lang === "ar" && <ProofStrip compact />}
      {familyOn && <div className="banner upgrade-credit" role="status">👨‍👩‍👧 {tr(`خصم الإخوات: عشان ${family!.name || "أخوك/أختك"} مشترك، اشتراكك بنص التمن (${plan.egp} جنيه بدل ${base.egp}).`, `Sibling discount: half price (EGP ${plan.egp} instead of ${base.egp}).`)}</div>}
      {credit > 0 && !short && <div className="banner upgrade-credit" role="status">🎁 {tr(`الـ${credit} جنيه اللي دفعتهم في الباقة القصيرة اتخصموا: كمّل الترم كله بـ${plan.egp} جنيه بس.`, `The EGP ${credit} you paid for the short pass is deducted: the whole term is EGP ${plan.egp}.`)}</div>}
      <div className="pay-trust" role="note">
        <b>{tr("⚡ أول ما تبعت التحويل، كل حاجة بتتفتحلك علطول لحد ما نراجع (أول مرة)", "⚡ First time: everything unlocks as soon as you send the transfer, until we verify")}</b>
        <span>{tr("ابعت سكرين شوت التحويل وكمّل مذاكرة على طول · ضمان استرجاع 7 أيام", "Send the transfer screenshot and keep studying · 7-day refund")}</span>
      </div>

      {instant && !(credit > 0 && !short) && !familyOn && (
        <section className="card stack pay-instant">
          <h3>{tr("⚡ ادفع فورًا واتفعّل في ثانية", "⚡ Pay now, unlocked in seconds")}</h3>
          <p className="muted small" style={{ margin: 0 }}>{tr("بالكارت (ميزة / فيزا / ماستركارد) أو أي محفظة موبايل: فودافون كاش، أورنج، اتصالات، WE. صفحة الدفع آمنة من Paymob، وإحنا مش بنشوف بيانات الكارت.", "Card (Meeza / Visa / Mastercard) or any mobile wallet. Secure Paymob page; we never see your card.")}</p>
          {payErr && <div className="error" role="alert">{payErr}</div>}
          <button className="btn primary block" disabled={paying} onClick={payNow}>{paying ? tr("بنجهّز صفحة الدفع…", "Opening checkout…") : tr(`ادفع ${plan.egp} جنيه دلوقتي`, `Pay EGP ${plan.egp} now`)}</button>
          <small className="muted" style={{ textAlign: "center" }}>{tr("أو حوّل يدوي بالطريقة اللي تحت ↓", "Or transfer manually below ↓")}</small>
        </section>
      )}

      <section className="card stack">
        <h3>{tr("1. حوّل المبلغ", "1. Send the payment")}</h3>
        <div className="seg block" role="group">
          {nums.vodafone_cash && <button aria-pressed={method === "vodafone_cash"} onClick={() => setMethod("vodafone_cash")}>{tr("فودافون كاش", "Vodafone Cash")}</button>}
          {nums.instapay && <button aria-pressed={method === "instapay"} onClick={() => setMethod("instapay")}>InstaPay</button>}
        </div>
        <div className="pay-box">
          <span className="muted small">{tr(`حوّل ${plan.egp} جنيه على`, `Send EGP ${plan.egp} to`)}</span>
          <b dir="ltr" style={{ userSelect: "all" }}>{receiver || tr("(لسه ما اتضبطش رقم الاستلام)", "(receiver not configured)")}</b>
          {receiver && (
            <button className="link-btn" onClick={async () => {
              // Only say «copied» when it really was: a wrong clipboard means money sent to the wrong number.
              try { await navigator.clipboard.writeText(receiver); setCopied(true); setTimeout(() => setCopied(false), 1500); }
              catch { setCopied("fail"); }
            }}>
              {copied === "fail" ? tr("مانتسخش: اكتب الرقم بإيدك", "Not copied: type the number") : copied ? tr("اتنسخ ✓", "Copied ✓") : tr("انسخ", "Copy")}
            </button>
          )}
        </div>
        {method === "vodafone_cash" && ussd && (
          <a className="btn block pay-ussd" href={`tel:${ussd.replace(/#/g, "%23")}`}>
            📲 {tr(`حوّل بضغطة من موبايلك (${plan.egp} ج)`, `Transfer in one tap (EGP ${plan.egp})`)}
            <small dir="ltr">{ussd}</small>
          </a>
        )}
      </section>

      <section className="card stack">
        <h3>{tr("2. ابعتلنا سكرين شوت التحويل ورقمك", "2. Send the transfer screenshot and your number")}</h3>
        <label className="field">
          <span>{method === "vodafone_cash" ? tr("الرقم اللي حوّلت منه", "Number you sent from") : tr("اسم حساب InstaPay أو رقمه", "Your InstaPay handle or number")}</span>
          <input className="input" dir="ltr" style={{ textAlign: "left" }} value={sender} onChange={(e) => setSender(e.target.value)} placeholder={method === "vodafone_cash" ? "01xxxxxxxxx" : "name@instapay"} />
        </label>
        <label className="field">
          <span>{tr("رقم العملية (اختياري)", "Transaction reference (optional)")}</span>
          <input className="input" dir="ltr" style={{ textAlign: "left" }} value={reference} onChange={(e) => setReference(e.target.value)} />
        </label>
        <label className={`receipt-pick ${receipt ? "has" : ""}`}>
          <input type="file" accept="image/*" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
          {shot ? <img src={shot} alt={tr("سكرين شوت التحويل", "Transfer screenshot")} /> : <span className="receipt-ico" aria-hidden>📸</span>}
          <span className="stack" style={{ gap: 2 }}>
            <b>{receipt ? tr("✅ السكرين شوت جاهز — دوس تاني لو عايز تغيّره", "✅ Screenshot ready — tap to change") : tr("ارفع سكرين شوت التحويل (لازم)", "Upload the transfer screenshot (required)")}</b>
            <small className="muted">{tr("صوّر رسالة فودافون كاش أو شاشة InstaPay اللي فيها المبلغ والرقم والتاريخ.", "The Vodafone Cash SMS or InstaPay screen showing amount, number and date.")}</small>
          </span>
        </label>
        {msg && <div className={msg.ok ? "banner" : "error"} role="status">{msg.text}</div>}
        <button className="btn primary block" disabled={!ready || pending} aria-busy={busy} onClick={submit}>
          {pending ? tr("عندك طلب لسه بيتراجع", "You have a request under review") : busy ? tr("⏳ بنرفع السكرين شوت… ثواني", "⏳ Uploading the screenshot…") : !senderOk ? (method === "instapay" ? tr("اكتب حساب InstaPay اللي حوّلت منه", "Enter the InstaPay account you paid from") : tr("اكتب الرقم اللي حوّلت منه (01xxxxxxxxx)", "Enter the number you paid from (01xxxxxxxxx)")) : !receipt ? tr("📸 ارفع السكرين شوت الأول", "📸 Add the screenshot first") : tr(`أكّد الدفع (${plan.egp} ج)`, `Confirm payment (EGP ${plan.egp})`)}
        </button>
      </section>

      <TrustCard official={nums.vodafone_cash} />
      <ReviewWall variant="pay" ar={lang === "ar"} />
      {/* Paying steps first; asking a parent is the alternative, below them (not a competing first button). */}
      {!active && !pending && <ParentInvite compact where="checkout" />}

      <PlanCard short={short} price={plan.egp} />
      <BatchProof />
      {!isUniStudent() && <InviteFriends compact />}
      {shown.length > 0 && (
        <section className="stack">
          <h3>{tr("طلباتك", "Your requests")}</h3>
          {shown.map((p) => (
            <div key={p.id} className="card row between wrap">
              <span>{planName(p.plan_code, lang)} · {p.amount_egp} {tr("ج", "EGP")}</span>
              <span className={`status ${p.status}`}>{p.status === "pending" ? tr("بيتراجع", "Pending") : p.status === "approved" ? tr("اتفعّلت ✓", "Activated ✓") : tr("مرفوض", "Rejected")}</span>
              {p.admin_note && <span className="muted small" style={{ flexBasis: "100%" }}>{p.admin_note}</span>}
            </div>
          ))}
        </section>
      )}
    </main>
  );
}

function PlanCard({ short, price }: { short?: (typeof SHORT_PLANS)[number]; price?: number }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const until = termEnd().toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <section className="plan-hero">
      <div className="plan-hero-top">
        <span className="pill brand">{tr("كل حاجة مفتوحة", "Everything unlocked")}</span>
        <b className="plan-name">{short ? short[lang] : PLAN[lang]}</b>
        {OFFER_SHORT_PLANS && discountLabel(lang) && <i className="plan-launch">🎉 {discountLabel(lang)}</i>}
        <div className="plan-price">{(short ? short.was > short.egp : (price ?? PLAN.egp) < PLAN.was) && <s className="muted">{short ? short.was : PLAN.was}</s>}<span>{short ? short.egp : price ?? PLAN.egp}</span><small>{tr("جنيه", "EGP")}</small></div>
        <span className="muted">{short ? (lang === "ar" ? short.noteAr : short.noteEn) : <>{lang === "ar" ? PLAN.periodAr : PLAN.periodEn} · {tr(`شغال لحد ${until}`, `active until ${until}`)}</>}</span>
        {!short && <span className="tiny muted">{isUniStudent()
          ? tr(`حوالي ${perSubject()} ج للمادة طول الترم · أرخص من كورس مراجعة مادة واحدة في السنتر`, `About EGP ${perSubject()} per subject for the term · less than one subject's revision course`)
          : tr(`الترم كله بتمن حصة واحدة · حوالي ${perDay().egp} ج في اليوم لحد آخر الترم`, `The whole term for the price of one tutoring session · about EGP ${perDay().egp}/day`)}</span>}
      </div>
      <ul className="plan-features">
        {(lang === "ar" ? PLAN.featuresAr : PLAN.featuresEn).map((f) => <li key={f}>{f}</li>)}
      </ul>
      <div className="plan-guarantee">🛡️ {tr("مش عاجبك؟ فلوسك ترجعلك كاملة خلال 7 أيام من الاشتراك (مرة واحدة لكل طالب).", "Not for you? Full refund within 7 days (once per student).")}</div>
    </section>
  );
}
