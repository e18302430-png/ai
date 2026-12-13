import type { RankedTopic } from "../lib/types";
import { useT } from "./context";
import "./topic-map-art.css";

/** Turn off to show the map as the list only (as before). */
export const MAP_ART = true;

const ZONES: { tiers: RankedTopic["tier"][]; cls: string; ar: string; en: string }[] = [
  { tiers: ["very_likely"], cls: "hot", ar: "🔥 الأكتر تكرارًا", en: "🔥 Very likely" },
  { tiers: ["likely"], cls: "warm", ar: "⚡ محتمل", en: "⚡ Likely" },
  { tiers: ["possible", "unlikely"], cls: "cool", ar: "💤 احتمال أقل", en: "💤 Less likely" },
];

/**
 * «🗺️ الخريطة بالجرافيك»: the subject on top (with how much is closed), three zones from the core of the exam
 * outwards, one bubble per topic sized by how likely it is. Tap a bubble → the same topic card opens below.
 * Locked topics (free plan) are bubbles with no name. Zero tokens: it only draws what the analysis already has.
 */
export function TopicMapArt({ subject, topics, mastery, locked, onPick }: {
  subject: string;
  topics: RankedTopic[];
  mastery: Record<string, number>;
  locked: (id: string) => boolean;
  onPick: (id: string) => void;
}) {
  const { lang } = useT();
  const ar = lang === "ar";
  const done = topics.filter((t) => (mastery[t.id] ?? 0) === 2).length;
  const pct = topics.length ? Math.round((done / topics.length) * 100) : 0;
  let n = 0;
  return (
    <section className="tma" aria-label={ar ? "خريطة المادة" : "Subject map"}>
      <div className="tma-core">
        <div className="tma-ring" style={{ ["--p" as string]: pct }} aria-hidden><span>{pct}%</span></div>
        <div className="tma-core-txt">
          <b dir="auto">{subject}</b>
          <small>{ar ? `قفلت ${done} من ${topics.length} موضوع` : `${done} of ${topics.length} topics closed`}</small>
        </div>
      </div>
      {ZONES.map((z) => {
        const list = topics.filter((t) => z.tiers.includes(t.tier));
        if (!list.length) return null;
        return (
          <div key={z.cls} className={`tma-zone ${z.cls}`}>
            <span className="tma-zone-t">{ar ? z.ar : z.en} <em>{list.length}</em></span>
            <div className="tma-bubbles">
              {list.map((t) => {
                const lock = locked(t.id);
                const m = mastery[t.id] ?? 0;
                const size = t.probability >= 0.7 ? "l" : t.probability >= 0.4 ? "m" : "s";
                const i = n++;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`tma-b ${size}${m === 2 ? " ok" : m === 1 ? " mid" : ""}${lock ? " lock" : ""}`}
                    style={{ ["--i" as string]: Math.min(i, 30) }}
                    onClick={() => onPick(t.id)}
                    aria-label={lock ? (ar ? "موضوع مقفول" : "Locked topic") : t.name}
                  >
                    {lock ? <span aria-hidden>🔒</span> : <>
                      {m === 2 && <i className="tma-ok" aria-hidden>✓</i>}
                      <span className="tma-name" dir="auto">{t.name}</span>
                    </>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="tma-how">{ar ? "👆 دوس على أي فقاعة تفتح الموضوع. كل ما الفقاعة أكبر، كل ما احتمال إنه ييجي أعلى." : "👆 Tap a bubble to open it. Bigger = more likely."}</p>
    </section>
  );
}
