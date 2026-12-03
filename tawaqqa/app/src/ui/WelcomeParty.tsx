import { useEffect, useRef } from "react";
import { useT } from "./context";

export type FirstStudyAction = "upload" | "book" | "learn" | "whatsapp";

export function WelcomeParty({ name, onChoice, whatsappAvailable }: {
  name: string;
  onChoice: (choice: FirstStudyAction) => void;
  whatsappAvailable: boolean;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} className="first-study" aria-labelledby="first-study-title" onCancel={(event) => event.preventDefault()}>
      <div className="first-study-inner">
        <h1 id="first-study-title">{name ? tr(`أهلًا يا ${name.trim().split(/\s+/)[0]}`, `Welcome, ${name.trim().split(/\s+/)[0]}`) : tr("أهلًا بيك في توقّع", "Welcome to Tawaqqa")}</h1>
        <p>{tr("اختار أول خطوة. تقدر ترجع لباقي الاختيارات من الرئيسية.", "Choose your first step. The other options will be on your homepage.")}</p>
        <div className="first-study-options">
          <button onClick={() => onChoice("upload")}>
            <strong>{tr("معايا محاضرات أو امتحانات قديمة", "I have lectures or past exams")}</strong>
            <span>{tr("ارفعهم عشان تحلل مادتك وتفتح خريطة المذاكرة والاختبارات والمساعد من ملفاتك.", "Analyse your course to unlock a study map, quizzes and tutoring grounded in your files.")}</span>
          </button>
          <button onClick={() => onChoice("book")}>
            <strong>{tr("معايا كتاب PDF", "I have a textbook PDF")}</strong>
            <span>{tr("ارفعه عشان توقّع يقسّمه لأجزاء ويطلعلك خريطة فصول وملخص.", "Upload it to turn its chapters into a study map and summaries.")}</span>
          </button>
          <button onClick={() => onChoice("learn")}>
            <strong>{tr("عايز أبدأ من غير ملفات", "I want to start without files")}</strong>
            <span>{tr("اطلب شرح بالمصري أو سجّل سؤالك بصوتك في متصفح يدعم الإملاء.", "Ask for an explanation or dictate your question in a supported browser.")}</span>
          </button>
          {whatsappAvailable && <button onClick={() => onChoice("whatsapp")}>
            <strong>{tr("عايز أكمل مذاكرتي على واتساب", "I want to study on WhatsApp")}</strong>
            <span>{tr("افتح صفحة الربط، طلّع كود وابعتُه من رقمك. بعدها اسأل المساعد من نفس المحادثة.", "Open WhatsApp settings, get a code and send it from your number. Then ask the tutor in the same chat.")}</span>
          </button>}
        </div>
      </div>
    </dialog>
  );
}
