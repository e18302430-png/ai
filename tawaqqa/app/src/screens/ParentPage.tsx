import { useEffect, useState } from "react";
import { compressImage, getParentReport, parentPay, type ParentReport } from "../lib/api";
import { OFFER_SHORT_PLANS, PLAN, SHORT_PLANS } from "../lib/config";
import { ProofStrip } from "../ui/ProofStrip";
import "./parent.css";

/**
 * «👨‍👩‍👦 تقرير ولي الأمر» — public page behind the student's private link (/p/<token>), no account needed.
 * The parent sees what their child really did this week (platform records only), then can pay for them here.
 */
type Code = "exam_pass" | "monthly" | "all";
const PLANS: { code: Code; egp: number; was: number; name: string; note: string }[] = OFFER_SHORT_PLANS ? [
  { code: SHORT_PLANS[0].code, egp: SHORT_PLANS[0].egp, was: SHORT_PLANS[0].was, name: "ليلة الامتحان", note: "٣ أيام" },
  { code: SHORT_PLANS[1].code, egp: SHORT_PLANS[1].egp, was: SHORT_PLANS[1].was, name: "امتحان المادة", note: "أسبوع" },
  { code: PLAN.code, egp: PLAN.egp, was: PLAN.was, name: "الترم كله", note: "لحد آخر امتحان" },
] : [{ code: PLAN.code, egp: PLAN.egp, was: PLAN.was, name: "الترم كله · كل المواد", note: "لحد آخر امتحان" }];
const n = (x: number) => x.toLocaleString("ar-EG");
const hm = (m: number) => (m < 60 ? `${n(m)} دقيقة` : `${n(Math.floor(m / 60))} س${m % 60 ? ` و${n(m % 60)} د` : ""}`);
const readAsDataUrl = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(f); });

export function ParentPage({ token }: { token: string }) {
  const [r, setR] = useState<ParentReport | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    document.title = "تقرير ولي الأمر · توقّع";
    getParentReport(token).then(setR).catch(() => setErr(true));
  }, [token]);

  if (err) return <main className="pp"><div className="pp-card pp-center"><b>اللينك ده مش شغال 😕</b><p className="muted">اطلب من ابنك/بنتك يبعتلك اللينك تاني من التطبيق.</p></div></main>;
  if (!r) return <main className="pp"><div className="pp-card pp-center pp-loading">بنجهّز التقرير…</div></main>;

  const who = r.name || "ابنك/بنتك";
  const empty = !r.week.minutes && !r.week.questions && !r.week.activeDays && !r.subjects.length;
  return (
    <main className="pp" dir="rtl" lang="ar">
      <header className="pp-head">
        <span className="pp-brand">توقّع</span>
        <h1>تقرير {who} 👨‍👩‍👦</h1>
        <p>اللي ذاكره فعلًا آخر ٧ أيام، من استخدامه للمنصة. أرقام حقيقية، من غير تجميل.</p>
      </header>

      {empty ? (
        <section className="pp-card pp-center">
          <b>{who} لسه في أول الطريق 🌱</b>
          <p className="muted">أول ما يرفع محاضراته ويبدأ يذاكر، الأرقام هتظهر هنا لوحدها. الصفحة دي بتتحدث كل ما تفتحها.</p>
        </section>
      ) : (
        <section className="pp-stats">
          <div className="pp-stat"><i>⏱</i><b>{hm(r.week.minutes)}</b><span>وقت مذاكرة مركّزة</span></div>
          <div className="pp-stat"><i>📅</i><b>{n(r.week.activeDays)} من ٧</b><span>أيام فتح فيها المذاكرة</span></div>
          <div className="pp-stat"><i>✍️</i><b>{n(r.week.questions)}</b><span>سؤال حلّه</span></div>
          <div className="pp-stat"><i>✅</i><b>{n(r.week.mastered)}</b><span>درس أتقنه</span></div>
        </section>
      )}

      {r.nextExam && (
        <section className="pp-card pp-exam">
          <span>⏳</span>
          <div><b>امتحان {r.nextExam.subject} {r.nextExam.days <= 1 ? "بكرة" : `بعد ${n(r.nextExam.days)} يوم`}</b><small>توقّع بيرتّبله المذاكرة لحد اليوم ده</small></div>
        </section>
      )}

      {r.subjects.length > 0 && (
        <section className="pp-card">
          <h2>📚 المواد اللي حللها</h2>
          {r.subjects.map((s) => (
            <div key={s.subject} className="pp-subject">
              <div className="pp-subject-top"><b>{s.subject}</b>{s.total > 0 && <small>{n(s.mastered)} من {n(s.total)} درس</small>}</div>
              {s.total > 0 && <div className="pp-bar"><i style={{ width: `${Math.round((s.mastered / s.total) * 100)}%` }} /></div>}
              {s.top.length > 0 && <p className="muted">🎯 أهم الدروس المتوقعة: {s.top.join(" · ")}</p>}
            </div>
          ))}
        </section>
      )}

      {r.bot && (
        <a className="pp-card pp-tg" href={`https://t.me/${r.bot}?start=P${token}`} target="_blank" rel="noreferrer">
          <span aria-hidden>📩</span>
          <div><b>عايز التقرير ده يوصلك كل جمعة؟</b><small>دوس هنا وافتح تيليجرام، وهيوصلك لوحده كل جمعة الصبح. مجانًا، وتقدر توقفه في أي وقت.</small></div>
        </a>
      )}

      {!r.paid && <ProofStrip compact />}

      {r.paid ? (
        <section className="pp-card pp-ok">
          <b>✅ {who} مشترك{r.paidUntil ? ` لحد ${new Date(r.paidUntil).toLocaleDateString("ar-EG", { day: "numeric", month: "long" })}` : ""}</b>
          <p>كل حاجة مفتوحة له. احفظ اللينك ده: التقرير بيتحدث لوحده كل أسبوع.</p>
        </section>
      ) : r.pending ? (
        <section className="pp-card pp-ok">
          <b>📩 فيه طلب اشتراك بيتراجع دلوقتي</b>
          <p>أول ما التحويل يتأكد، {who} هيوصله إشعار إن الاشتراك اتفعّل.</p>
        </section>
      ) : (
        <PaySection token={token} who={who} pay={r.pay} onDone={() => setR({ ...r, pending: true })} />
      )}

      {(r.paid || r.pending) && r.familyToken && <FamilyCard token={r.familyToken} who={who} />}

      <footer className="pp-foot">
        <span>🔒 اللينك ده خاص بـ{who}. محدش يقدر يشوفه غير اللي معاه اللينك.</span>
        <a href="/">tawaqqa.gaddedhaeg.com</a>
      </footer>
    </main>
  );
}

function PaySection({ token, who, pay, onDone }: { token: string; who: string; pay?: ParentReport["pay"]; onDone: () => void }) {
  const [code, setCode] = useState<Code>(OFFER_SHORT_PLANS ? "monthly" : "all");
  const plan = PLANS.find((p) => p.code === code)!;
  const vf = (pay?.vodafone_cash ?? "").replace(/\D/g, "");
  const insta = pay?.instapay ?? "";
  const [method, setMethod] = useState<"vodafone_cash" | "instapay">(vf || !insta ? "vodafone_cash" : "instapay");
  const [sender, setSender] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!file) { setShot(null); return; }
    const u = URL.createObjectURL(file);
    setShot(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const receiver = method === "vodafone_cash" ? vf : insta;
  const ussd = /^01\d{9}$/.test(vf) ? `*9*7*${vf}*${plan.egp}#` : "";
  const ready = sender.trim().length >= 3 && !!file && !busy;

  async function submit() {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const receipt = await readAsDataUrl(await compressImage(file, 1400, 0.8, true));
      await parentPay(token, { plan_code: code, method, sender: sender.trim(), receipt });
      setMsg({ ok: true, t: `وصلنا ✅ شكرًا ليك! كل حاجة اتفتحت لـ${who} دلوقتي، وهنأكد التحويل في خلال ساعات.` });
      setTimeout(onDone, 2500);
    } catch {
      setMsg({ ok: false, t: "حصلت مشكلة في الإرسال. جرّب تاني بعد دقيقة." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pp-card pp-pay">
      <h2>💜 اشترك لـ{who}</h2>
      <p className="muted">كل الباقات فيها كل حاجة مفتوحة: الدروس المتوقعة كاملة، والامتحانات التجريبية، والمدرّس الذكي، وخطة يوم بيوم.</p>
      <div className="pp-plans" role="radiogroup" aria-label="اختار الباقة">
        {PLANS.map((p) => (
          <button key={p.code} type="button" role="radio" aria-checked={code === p.code} className="pp-plan" onClick={() => setCode(p.code)}>
            <span className="pp-price">{p.was > p.egp && <s>{p.was}</s>}<b>{p.egp}</b> ج</span>
            <b>{p.name}</b>
            <small>{p.note}</small>
          </button>
        ))}
      </div>
      <div className="pp-guarantee">🛡️ مش عاجبكم؟ الفلوس ترجع كاملة خلال ٧ أيام.</div>

      {!vf && !insta ? (
        <p className="muted">الدفع هيتفتح هنا قريب. اطلب من {who} يشترك من التطبيق.</p>
      ) : (
        <>
          <h3>١. حوّل {plan.egp} جنيه</h3>
          {vf && insta && (
            <div className="pp-methods">
              <button type="button" aria-pressed={method === "vodafone_cash"} onClick={() => setMethod("vodafone_cash")}>فودافون كاش</button>
              <button type="button" aria-pressed={method === "instapay"} onClick={() => setMethod("instapay")}>InstaPay</button>
            </div>
          )}
          <div className="pp-receiver">
            <span>{method === "vodafone_cash" ? "على رقم" : "على حساب"}</span>
            <b dir="ltr">{receiver}</b>
            <button type="button" className="btn" onClick={() => { void navigator.clipboard?.writeText(receiver); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "اتنسخ ✓" : "انسخ"}</button>
          </div>
          {method === "vodafone_cash" && ussd && (
            <a className="btn primary block pp-ussd" href={`tel:${ussd.replace(/#/g, "%23")}`}>📲 حوّل بدوسة من موبايلك <small dir="ltr">{ussd}</small></a>
          )}

          <h3>٢. ارفع صورة التحويل</h3>
          <label className="field">
            <span>{method === "vodafone_cash" ? "الرقم اللي حوّلت منه" : "اسم حسابك على InstaPay"}</span>
            <input className="input" dir="ltr" style={{ textAlign: "left" }} inputMode={method === "vodafone_cash" ? "tel" : "text"} value={sender} onChange={(e) => setSender(e.target.value)} placeholder={method === "vodafone_cash" ? "01xxxxxxxxx" : "name@instapay"} />
          </label>
          <label className={`receipt-pick ${file ? "has" : ""}`}>
            <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {shot ? <img src={shot} alt="صورة التحويل" /> : <span className="receipt-ico" aria-hidden>📸</span>}
            <span className="stack" style={{ gap: 2 }}>
              <b>{file ? "✅ الصورة جاهزة" : "صوّر رسالة التحويل"}</b>
              <small className="muted">الرسالة اللي فيها المبلغ والرقم والتاريخ.</small>
            </span>
          </label>
          {msg && <div className={msg.ok ? "banner" : "error"} role="status">{msg.t}</div>}
          <button className="btn primary block" disabled={!ready} onClick={submit}>{busy ? "بنبعت…" : `أكّد الدفع لـ${who} (${plan.egp} ج)`}</button>
        </>
      )}
    </section>
  );
}

/** «👨‍👩‍👧 اشتراك العيلة»: once one child is subscribed, brothers and sisters pay half. */
function FamilyCard({ token, who }: { token: string; who: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/?family=${token}`;
  const text = `💜 عشان ${who} مشترك في «توقّع»، اشتراكك إنت كمان بنص التمن. سجّل من اللينك ده:\n${url}`;
  return (
    <section className="pp-card pp-family">
      <b>👨‍👩‍👧 عندك أخ أو أخت تانيين؟</b>
      <p className="muted">عشان {who} مشترك، إخواته يشتركوا <b>بنص التمن</b> في أي باقة. ابعتلهم اللينك ده يسجّلوا منه:</p>
      <div className="pp-family-btns">
        <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">ابعته على واتساب</a>
        <button type="button" className="btn" onClick={() => { void navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "اتنسخ ✓" : "انسخ اللينك"}</button>
      </div>
    </section>
  );
}
