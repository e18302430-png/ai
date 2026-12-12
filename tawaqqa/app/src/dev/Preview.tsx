/**
 * DEV-ONLY screenshot harness (never in production builds: main.tsx imports it behind import.meta.env.DEV).
 * #preview=onboarding  |  #preview=gate&sys=thanaweya|bac|azhar|university&path=pass|understand
 */
import { Suspense } from "react";
import { Onboarding } from "../screens/Onboarding";
import { StartGate } from "../ui/StartGate";
import { AnalysingScene, factsFromFiles } from "../ui/AnalysingScene";
import { useEffect, useState } from "react";
import { LangCtx } from "../ui/context";
import { dict } from "../lib/i18n";
import { encodePlace, type StudyPlace } from "../lib/studentProfile";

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
        {what === "analysing" ? <AnalysingDemo /> : what === "onboarding" ? (
          <Onboarding profile={{ id: "dev", email: "dev@example.com", full_name: "سارة أحمد", track: encodePlace(place) } as never} onSave={async () => null} initialStep={Number(q.get("step") ?? 0) as 0 | 1 | 2} />
        ) : (
          <StartGate name="سارة" cloud={false} mandatory place={place} onAnalyze={() => {}} onBook={() => {}} />
        )}
      </Suspense>
    </LangCtx.Provider>
  );
}

/** SAMPLE DATA for the look only — real topics come from the server once wired. */
const SAMPLE_FILES = [
  { name: "امتحان الدكتور 2023.pdf", kind: "past_exam", pages: 4 },
  { name: "امتحان الدكتور 2022.pdf", kind: "past_exam", pages: 3 },
  { name: "محاضرة 3 — الدورة الدموية.pdf", kind: "lecture", pages: 22 },
  { name: "محاضرة 4 — الجهاز التنفسي.pdf", kind: "lecture", pages: 18 },
  { name: "مذكرة السكشن.pdf", kind: "notes", pages: 9 },
];
const SAMPLE_TOPICS = [
  { name: "الدورة الدموية", weight: 0.92 }, { name: "تبادل الغازات", weight: 0.74 },
  { name: "ضغط الدم", weight: 0.55 }, { name: "الرئتين", weight: 0.38 }, { name: "تشريح القلب", weight: 0.2 },
];
const STAGES = ["🔎 بنتعرّف على كل ملف…", "🎓 بنقرا المحاضرات ونطلّع المواضيع…", "🧾 بنحلل الامتحانين ونحلّ كل سؤال…", "🎯 بنكتشف نمط الممتحن…", "📝 بنكتب امتحان تجريبي بأسلوبه…"];

function AnalysingDemo() {
  const [stage, setStage] = useState(0);
  useEffect(() => { const i = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 3500); return () => clearInterval(i); }, []);
  return (
    <main className="screen" style={{ padding: 16 }}>
      <AnalysingScene p={{ stage, stages: STAGES, files: SAMPLE_FILES, facts: factsFromFiles(SAMPLE_FILES, true), topics: stage >= 3 ? SAMPLE_TOPICS : undefined }} />
    </main>
  );
}
