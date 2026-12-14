/**
 * DEV-ONLY screenshot harness (never in production builds: main.tsx imports it behind import.meta.env.DEV).
 * #preview=admin&tab=today|team|growth&state=full|zero|missing|error  |  #preview=landing  |  #preview=analysing  |  #preview=onboarding  |  #preview=promise  |  #preview=gate&sys=thanaweya|bac|azhar|university&path=pass|understand
 */
import { Suspense } from "react";
import { EmailLogin } from "../ui/EmailLogin";
import { Onboarding } from "../screens/Onboarding";
import { StartGate } from "../ui/StartGate";
import { Landing } from "../screens/Landing";
import { Learn } from "../screens/Learn";
import { Processing } from "../screens/Processing";
import { StagesPreview } from "./StagesPreview";
import { PromiseIntro } from "../ui/PromiseIntro";
import { HomePreview } from "./HomePreview";
import { Focus } from "../screens/Focus";
import { Calculators } from "../screens/Calculators";
import { MapPreview } from "./MapPreview";
import { MistakesPreview, SessionPreview } from "./SessionPreview";
import { AdminPreview } from "./AdminPreview";
import { TutorPreview } from "./TutorPreview";
import { LangCtx } from "../ui/context";
import { dict } from "../lib/i18n";
import { encodePlace, type StudyPlace } from "../lib/studentProfile";

const SAMPLE = `📚 شرح عام — (نص تجريبي للمعاينة)

## يعني إيه قانون أوم؟
التيار الكهربي اللي بيعدّي في موصل بيزيد كل ما فرق الجهد يزيد، طول ما درجة الحرارة ثابتة.

**القانون:**
V = I × R

### إزاي تحل أي مسألة عليه؟
1. اكتب المعطيات: الـ Voltage والـ Current والـ Resistance
2. حدد المطلوب
3. عوّض في القانون وخلي بالك من **الوحدات**

- الجهد (V) بالفولت
- التيار (I) بالأمبير
- المقاومة (R) بالأوم

مثال: سلك مقاومته 10 أوم ويمر فيه تيار 2 أمبير، يبقى الجهد بين طرفيه 20 فولت.
مهم: لو الحرارة اتغيرت القانون مش بيتطبق بنفس الشكل.

سؤال سريع: لو المقاومة اتضاعفت والجهد ثابت، التيار يحصله إيه؟`;

const PLACES: Record<string, StudyPlace> = {
  thanaweya: { kind: "school", system: "thanaweya", trackId: "g3:sci" },
  bac: { kind: "school", system: "thanaweya", trackId: "bac:med" },
  azhar: { kind: "school", system: "azhar", trackId: "az3:sci" },
  university: { kind: "uni", gov: "cairo", universityId: "cairo", facultyId: "med", year: 3 },
};

export function Preview() {
  const q = new URLSearchParams(location.hash.slice(1));
  const what = q.get("preview");
  if (q.get("path")) localStorage.setItem("tawaqqa.path.v1", q.get("path")!);
  const place = PLACES[q.get("sys") ?? "thanaweya"];
  return (
    <LangCtx.Provider value={{ lang: "ar", t: dict.ar } as never}>
      <Suspense fallback={null}>
        {what === "focus" ? <Focus subjects={[]} onBack={() => {}} /> : what === "calc" ? <Calculators level="thanaweya" onBack={() => {}} /> : what === "map" ? <MapPreview n={Number(q.get("n") ?? 40)} paid={q.get("paid") !== "0"} /> : what === "tutor" ? <TutorPreview /> : what === "session" ? <SessionPreview /> : what === "mistakes" ? <MistakesPreview /> : what === "home" ? <HomePreview hours={q.get("h") === null ? NaN : Number(q.get("h"))} paid={q.get("paid") === "1"} queued={q.get("q") === "1"} empty={q.get("empty") === "1"} /> : what === "promise" ? <PromiseIntro name="إبراهيم أحمد" onDone={() => {}} /> : what === "admin" ? <AdminPreview tab={q.get("tab")} state={q.get("state")} /> : what === "stages" ? <StagesPreview /> : what === "processing" ? <Processing onCancel={() => {}} launch={{ intent: "map", files: [{ name: "امتحان 2024.pdf", kind: "past_exam", pages: 4 }, { name: "الفصل الأول.pdf", kind: "lecture", pages: 20 }] } as never} /> : what === "learn" ? <Learn place={place} onUpload={() => {}} onLeave={() => {}} draft={{ subject: "فيزياء", lesson: "قانون أوم", text: SAMPLE }} /> : what === "login" ? <div className="lp-sheet" style={{ position: "static", margin: 16 }}><div className="lp-sheet-body"><EmailLogin /></div></div> : what === "landing" ? <Landing onLang={() => {}} onLocalStart={() => {}} onStudy={() => {}} /> : what === "onboarding" ? (
          <Onboarding profile={{ id: "dev", email: "dev@example.com", full_name: "سارة أحمد", track: encodePlace(place) } as never} onSave={async () => null} initialStep={Number(q.get("step") ?? 0) as 0 | 1 | 2} />
        ) : (
          <StartGate name="سارة" cloud={false} mandatory place={place} onAnalyze={() => {}} onBook={() => {}} />
        )}
      </Suspense>
    </LangCtx.Provider>
  );
}
