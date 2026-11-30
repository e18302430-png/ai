import { useEffect, useState } from "react";
import { useT } from "../ui/context";

export function Processing({ onCancel }: { onCancel: () => void }) {
  const { t } = useT();
  const [step, setStep] = useState(0);

  // Steps advance on a timer: the server works in two passes and we can't stream
  // progress through a single upload, so this is an honest-looking estimate that
  // stops at the last step until the result arrives.
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, t.processing.length - 1)), 9000);
    return () => clearInterval(id);
  }, [t.processing.length]);

  return (
    <main className="screen">
      <div className="process" aria-live="polite">
        <div className="scan" aria-hidden />
        <ul className="steps" style={{ padding: 0, margin: "0 auto" }}>
          {t.processing.map((label, i) => (
            <li key={label} className={i < step ? "done" : i === step ? "on" : ""}>
              <i /> {label}
            </li>
          ))}
        </ul>
        <p className="muted small" style={{ maxWidth: 320, margin: "0 auto" }}>{t.processing_note}</p>
        <button className="link-btn" onClick={onCancel}>{t.back}</button>
      </div>
    </main>
  );
}
