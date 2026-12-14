import { useT } from "./context";

/** Ch.27: every set of questions Tawaqqa writes says so — never presented as Ministry or past-exam questions. */
export function GeneratedNote() {
  const { lang } = useT();
  return (
    <p className="muted small generated-note" style={{ margin: 0 }}>
      {lang === "ar"
        ? "🧪 أسئلة تدريب كتبها توقّع من مادتك — بأسلوب الامتحان، لكنها مش أسئلة وزارة ولا امتحانات سابقة."
        : "🧪 Practice questions Tawaqqa wrote from your material — exam style, but not official or past-exam questions."}
    </p>
  );
}
