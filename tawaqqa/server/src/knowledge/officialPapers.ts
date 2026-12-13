/**
 * Prompt 1 · Phase 1a — official sample papers, LINK-ONLY (no copying, no AI), Thanaweya & Bac first
 * (prompt 2, Ch.11: Azhar is out of this phase). Every URL is the publisher's own page; checked 2026-12-13.
 * The Ministry site refuses automated reads, so nothing here claims what a page contains beyond its title.
 */
export type OfficialPage = { who: string; url: string; label: string };

export const OFFICIAL_PAPERS: OfficialPage[] = [
  { who: "أولى ثانوي", url: "https://moe.gov.eg/ar/guide_models_1sec/", label: "صفحة نماذج أولى ثانوي — موقع وزارة التربية والتعليم" },
  { who: "تانية ثانوي (بكالوريا)", url: "https://moe.gov.eg/ar/guide_models1_2sec", label: "صفحة نماذج أولى وتانية ثانوي — موقع وزارة التربية والتعليم" },
];

/** The bot's answer to «نماذج»: the official links + what to do with a paper (solve it here). */
export function officialPapersText(): string {
  const lines = OFFICIAL_PAPERS.map((p) => `• ${p.who}: ${p.label}\n${p.url}`);
  return [
    "📄 النماذج الاسترشادية الرسمية — من موقع الوزارة نفسه:",
    ...lines,
    "",
    "نزّل النموذج، وصوّره أو ابعت الـ PDF هنا ✍️ وأنا أحلّه وأشرحهولك سؤال سؤال.",
    "لو صفحة الوزارة لسه ما نزّلتش نموذج مادتك، يبقى لسه ما اتنشرش — مش هنألّف نموذج من عندنا.",
  ].join("\n");
}
