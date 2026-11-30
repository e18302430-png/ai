import { useEffect, useState } from "react";
import { PAY_INSTAPAY, PAY_VODAFONE_CASH, PLANS, planByCode, type Plan } from "../lib/config";
import { myPayments, submitPayment, type PayMethod, type Payment } from "../lib/cloudData";
import { cloud, normalizeEgyptPhone } from "../lib/supabase";
import { compressImage } from "../lib/api";
import { useT } from "../ui/context";

/** Manual payments (Vodafone Cash / InstaPay + receipt) approved by an admin. Paymob comes later. */
export function Checkout({ paidUntil, onDone }: { paidUntil: string | null; onDone: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [plan, setPlan] = useState<Plan>(PLANS[1]);
  const [method, setMethod] = useState<PayMethod>(PAY_VODAFONE_CASH ? "vodafone_cash" : "instapay");
  const [sender, setSender] = useState("");
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [history, setHistory] = useState<Payment[]>([]);
  const [copied, setCopied] = useState(false);

  const refresh = () => cloud && myPayments().then(setHistory).catch(() => {});
  useEffect(() => {
    refresh();
  }, []);

  const receiver = method === "vodafone_cash" ? PAY_VODAFONE_CASH : PAY_INSTAPAY;
  const senderOk = method === "instapay" ? sender.trim().length >= 3 : !!normalizeEgyptPhone(sender);
  const ready = senderOk && !!receipt && !busy;
  const active = paidUntil && new Date(paidUntil) > new Date();
  const pending = history.some((p) => p.status === "pending");

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      await submitPayment({
        plan_code: plan.code,
        amount_egp: plan.egp,
        method,
        sender_phone: method === "vodafone_cash" ? normalizeEgyptPhone(sender)! : sender.trim().slice(0, 80),
        reference: reference.trim().slice(0, 80),
        receipt: receipt ? await compressImage(receipt) : null,
      });
      setMsg({ ok: true, text: tr("وصلنا طلبك ✅ هنراجع التحويل ونفعّل الباقة خلال ساعات (غالبًا أقل من ساعة في أوقات الشغل).", "Request received ✅ We'll verify the transfer and activate your plan within hours.") });
      setReceipt(null);
      setReference("");
      refresh();
    } catch {
      setMsg({ ok: false, text: tr("حصلت مشكلة في الإرسال. جرّب تاني أو كلّمنا على الواتساب.", "Couldn't submit. Try again or message us on WhatsApp.") });
    } finally {
      setBusy(false);
    }
  }

  if (!cloud) {
    return (
      <main className="screen stack-lg">
        <h2 style={{ fontSize: 24 }}>{tr("الباقات", "Plans")}</h2>
        <div className="banner">{tr("الدفع بيشتغل بعد ربط المنصة بـ Supabase (وضع العرض الحالي محلي).", "Payments work once the platform is connected to Supabase (current demo is local).")}</div>
        <PlanGrid plan={plan} setPlan={setPlan} />
      </main>
    );
  }

  return (
    <main className="screen stack-lg">
      <header className="section-head">
        <h2 style={{ fontSize: 24 }}>{tr("اشترك في توقّع", "Subscribe to Tawaqqa")}</h2>
        <button className="link-btn" onClick={onDone}>{tr("رجوع", "Back")}</button>
      </header>
      {active && <div className="banner">{tr(`باقتك شغالة لحد ${new Date(paidUntil!).toLocaleDateString("ar-EG")}. لو اشتركت تاني المدة هتتزود.`, `Your plan is active until ${new Date(paidUntil!).toLocaleDateString("en-GB")}. Buying again extends it.`)}</div>}

      <PlanGrid plan={plan} setPlan={setPlan} />

      <section className="card stack">
        <h3>{tr("1. حوّل المبلغ", "1. Send the payment")}</h3>
        <div className="seg block" role="group">
          {PAY_VODAFONE_CASH && <button aria-pressed={method === "vodafone_cash"} onClick={() => setMethod("vodafone_cash")}>{tr("فودافون كاش", "Vodafone Cash")}</button>}
          {PAY_INSTAPAY && <button aria-pressed={method === "instapay"} onClick={() => setMethod("instapay")}>InstaPay</button>}
        </div>
        <div className="pay-box">
          <span className="muted small">{tr(`حوّل ${plan.egp} جنيه على`, `Send EGP ${plan.egp} to`)}</span>
          <b dir="ltr">{receiver || tr("(لسه ما اتضبطش رقم الاستلام)", "(receiver not configured)")}</b>
          {receiver && (
            <button className="link-btn" onClick={() => { navigator.clipboard?.writeText(receiver); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              {copied ? tr("اتنسخ ✓", "Copied ✓") : tr("انسخ", "Copy")}
            </button>
          )}
        </div>
      </section>

      <section className="card stack">
        <h3>{tr("2. ابعتلنا بيانات التحويل", "2. Tell us about the transfer")}</h3>
        <label className="field">
          <span>{method === "vodafone_cash" ? tr("الرقم اللي حوّلت منه", "Number you sent from") : tr("اسم حساب InstaPay أو رقمه", "Your InstaPay handle or number")}</span>
          <input className="input" dir="ltr" style={{ textAlign: "left" }} value={sender} onChange={(e) => setSender(e.target.value)} placeholder={method === "vodafone_cash" ? "01xxxxxxxxx" : "name@instapay"} />
        </label>
        <label className="field">
          <span>{tr("رقم العملية (اختياري)", "Transaction reference (optional)")}</span>
          <input className="input" dir="ltr" style={{ textAlign: "left" }} value={reference} onChange={(e) => setReference(e.target.value)} />
        </label>
        <label className="field">
          <span>{tr("صورة إيصال التحويل", "Screenshot of the receipt")}</span>
          <input className="input" type="file" accept="image/*" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
        </label>
        {msg && <div className={msg.ok ? "banner" : "error"} role="status">{msg.text}</div>}
        <button className="btn primary block" disabled={!ready || pending} onClick={submit}>
          {pending ? tr("عندك طلب لسه بيتراجع", "You have a request under review") : tr(`أكّد الدفع (${plan.egp} ج)`, `Confirm payment (EGP ${plan.egp})`)}
        </button>
      </section>

      {history.length > 0 && (
        <section className="stack">
          <h3>{tr("طلباتك", "Your requests")}</h3>
          {history.map((p) => (
            <div key={p.id} className="card row between wrap">
              <span>{planByCode(p.plan_code)?.[lang] ?? p.plan_code} · {p.amount_egp} {tr("ج", "EGP")}</span>
              <span className={`status ${p.status}`}>{p.status === "pending" ? tr("بيتراجع", "Pending") : p.status === "approved" ? tr("اتفعّلت ✓", "Activated ✓") : tr("مرفوض", "Rejected")}</span>
              {p.admin_note && <span className="muted small" style={{ flexBasis: "100%" }}>{p.admin_note}</span>}
            </div>
          ))}
        </section>
      )}
    </main>
  );
}

function PlanGrid({ plan, setPlan }: { plan: Plan; setPlan: (p: Plan) => void }) {
  const { lang } = useT();
  return (
    <div className="plans">
      {PLANS.map((p) => (
        <button key={p.code} className="plan" aria-pressed={plan.code === p.code} onClick={() => setPlan(p)}>
          {p.best && <span className="pill brand plan-badge">{lang === "ar" ? "الأكثر اختيارًا" : "Most popular"}</span>}
          <b>{p[lang]}</b>
          <span className="price">{p.egp}<small> {lang === "ar" ? "ج" : "EGP"}</small></span>
          <span className="muted small">{lang === "ar" ? p.noteAr : p.noteEn}</span>
        </button>
      ))}
    </div>
  );
}
