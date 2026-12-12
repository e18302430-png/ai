import { useEffect, useState } from "react";
import type { Subject } from "../lib/library";
import { FREE_TOPICS } from "../lib/paywall";
import { useT } from "./context";
import { TopicMapArt } from "./TopicMapArt";
import "./subject-maps.css";

/** Turn off to hide «🗺️ خرايط موادك» from Home (each map still lives inside its subject). */
export const SUBJECT_MAPS = true;

/**
 * «🗺️ خرايط موادك» on Home: one tab per subject the student uploaded, each with its own map (the same
 * graphic as inside the subject). Tap a bubble → that subject opens on its map. Zero tokens.
 */
export function SubjectMaps({ subjects, focus, paid, colorOf, onOpen, onUpgrade }: {
  subjects: Subject[];
  focus?: string;
  paid: boolean;
  colorOf: (s: Subject) => string;
  onOpen: (id: string) => void;
  onUpgrade: () => void;
}) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [pick, setPick] = useState<string | undefined>();
  // A subject picked on the board above wins again.
  useEffect(() => setPick(undefined), [focus]);
  const withTopics = subjects.filter((s) => s.main.result.topics.length > 0);
  if (!withTopics.length) return null;
  const cur = withTopics.find((s) => s.key === (pick ?? focus)) ?? withTopics[0];
  const item = cur.main;
  const rank = new Map(item.result.topics.map((t, i) => [t.id, i]));
  const isLocked = (id: string) => !paid && (rank.get(id) ?? 0) >= FREE_TOPICS;
  const pctOf = (s: Subject) => {
    const ts = s.main.result.topics;
    return ts.length ? Math.round((ts.filter((t) => (s.main.mastery[t.id] ?? 0) === 2).length / ts.length) * 100) : 0;
  };
  return (
    <section className="smaps" aria-label={ar ? "خرايط موادك" : "Your subject maps"}>
      <div className="smaps-head">
        <h2>🗺️ {ar ? (withTopics.length > 1 ? `خرايط موادك (${withTopics.length})` : "خريطة مادتك") : "Your maps"}</h2>
        <small>{ar ? "كل مادة ليها خريطتها: الأهم في الأول" : "One map per subject, most likely first"}</small>
      </div>
      {withTopics.length > 1 && (
        <div className="smaps-tabs" role="tablist">
          {withTopics.map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={s.key === cur.key} style={{ ["--c" as string]: colorOf(s) }} onClick={() => setPick(s.key)}>
              <i style={{ ["--p" as string]: pctOf(s) }} aria-hidden />
              <span dir="auto">{s.name}</span>
            </button>
          ))}
        </div>
      )}
      <div key={cur.key} className="smaps-body" style={{ ["--c" as string]: colorOf(cur) }}>
        <TopicMapArt
          subject={cur.name}
          topics={item.result.topics}
          mastery={item.mastery}
          locked={isLocked}
          onPick={(id) => (isLocked(id) ? onUpgrade() : onOpen(item.result.id))}
        />
      </div>
    </section>
  );
}
