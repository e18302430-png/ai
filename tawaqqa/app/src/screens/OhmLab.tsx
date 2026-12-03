import { useState } from "react";
import { useT } from "../ui/context";

const VOLTAGE = 12;
const START_RESISTANCE = 3;
const TARGET_RESISTANCE = 6;

export function OhmLab() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [prediction, setPrediction] = useState<"higher" | "same" | "lower" | null>(null);
  const [resistance, setResistance] = useState(START_RESISTANCE);
  const [observedTarget, setObservedTarget] = useState(false);
  const [transfer, setTransfer] = useState<number | null>(null);
  const current = VOLTAGE / resistance;
  const reading = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en", { maximumFractionDigits: 2 });

  return (
    <section className="ohm-lab" id="live-lesson" aria-labelledby="ohm-lab-title">
      <div className="ohm-lab-intro">
        <h2 id="ohm-lab-title">{tr("لو زوّدت المقاومة، التيار هيعمل إيه؟", "What happens to current when resistance rises?")}</h2>
        <p>{tr("جرّب قانون أوم بنفسك. الجهد ثابت عند ١٢ فولت.", "Try Ohm’s law yourself. Voltage stays fixed at 12 V.")}</p>
        <p>{tr("ابدأ من ٣ أوم وتوقّع النتيجة عند ٦ أوم.", "Start at 3 Ω and predict what happens at 6 Ω.")}</p>
        <div className="ohm-lab-options" role="group" aria-label={tr("توقّع التيار", "Predict the current")}>
          {(["higher", "same", "lower"] as const).map((choice) => (
            <button key={choice} type="button" className="btn" aria-pressed={prediction === choice} disabled={prediction !== null && prediction !== choice}
              onClick={() => setPrediction(choice)}>
              {choice === "higher" ? tr("هيزيد", "It rises") : choice === "same" ? tr("هيثبت", "It stays the same") : tr("هيقل", "It falls")}
            </button>
          ))}
        </div>
      </div>
      <div className="ohm-lab-bench">
        <div className="ohm-lab-reading" aria-live="polite">
          <span>{tr("شدة التيار", "Current")}</span>
          <strong dir="ltr">{reading.format(current)} A</strong>
        </div>
        <div className="ohm-lab-scale" aria-hidden="true"><span style={{ width: `${current / (VOLTAGE / START_RESISTANCE) * 100}%` }} /></div>
        <label htmlFor="ohm-resistance">{tr("المقاومة", "Resistance")} <output dir="ltr" htmlFor="ohm-resistance">{reading.format(resistance)} Ω</output></label>
        <input id="ohm-resistance" type="range" min={START_RESISTANCE} max={12} step={1} value={resistance} disabled={prediction === null}
          onChange={(event) => {
            const next = Number(event.target.value);
            setResistance(next);
            if (next === TARGET_RESISTANCE) setObservedTarget(true);
          }} />
        <p aria-live="polite">
          {observedTarget
            ? prediction === "lower"
              ? tr("توقّعك صح. عند نفس الجهد، لما المقاومة تتضاعف، التيار ينزل للنص.", "Your prediction was right. At fixed voltage, doubling resistance halves the current.")
              : tr("عند ٦ أوم التيار بقى ٢ أمبير. عند نفس الجهد، التيار بيقل لما المقاومة تزيد لأننا بنقسم الجهد عليها.", "At 6 Ω the current was 2 A. At fixed voltage, current falls as resistance rises because voltage is divided by resistance.")
            : prediction
              ? tr("حرّك المقاومة لحد ٦ أوم وشوف قراءة التيار.", "Move the resistance to 6 Ω and read the current.")
              : tr("اختار توقّعك عشان تفتح التجربة.", "Choose a prediction to unlock the experiment.")}
        </p>
        {observedTarget && (
          <div className="ohm-lab-transfer">
            <p>{tr("دائرة تانية: ١٨ فولت ومقاومة ٦ أوم. التيار كام؟", "A new circuit has 18 V and 6 Ω. What is the current?")}</p>
            <div className="ohm-lab-options" role="group" aria-label={tr("إجابة الدائرة التانية", "Answer for the new circuit")}>
              {[2, 3, 6].map((answer) => <button type="button" className="btn" key={answer} aria-pressed={transfer === answer} disabled={transfer === 3} onClick={() => setTransfer(answer)} dir="ltr">{reading.format(answer)} A</button>)}
            </div>
            <p aria-live="polite">{transfer === null ? "" : transfer === 3
              ? tr("صح. ١٨ ÷ ٦ = ٣ أمبير.", "Correct. 18 ÷ 6 = 3 A.")
              : tr("جرّب تاني: اقسم الجهد الجديد على المقاومة. الجهد هنا ١٨ فولت.", "Try again. Divide the new voltage by the resistance. This circuit supplies 18 V.")}</p>
          </div>
        )}
      </div>
    </section>
  );
}
