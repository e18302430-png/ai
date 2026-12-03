import type { BookGuide } from "./types";

const normalize = (text: string) => text.toLowerCase().normalize("NFKC").replace(/[َ-ْـ]/gu, "").replace(/[أإآ]/gu, "ا");
const stop = new Set(["ما", "هو", "هي", "هل", "في", "من", "عن", "كيف", "ايه", "what", "is", "the", "of", "a"]);

export const chapterPassages = (chapter: BookGuide["chapters"][number]) =>
  [chapter.title, chapter.summary, ...chapter.key_points, ...chapter.terms.map((term) => term.term + " · " + term.meaning)];

export function searchChapters(chapters: BookGuide["chapters"], query: string) {
  const tokens = [...new Set(normalize(query).match(/[\p{L}\p{N}]+/gu) ?? [])].filter((token) => !stop.has(token));
  return chapters.flatMap((chapter, index) => {
    if (!query.trim()) return [{ chapter, index, snippet: "", score: 0 }];
    const passages = [...chapterPassages(chapter), chapter.pages];
    const scored = passages.map((text) => ({
      text, score: tokens.filter((token) => normalize(text).includes(token)).length,
    })).sort((a, b) => b.score - a.score);
    const best = scored[0];
    return best.score ? [{ chapter, index, snippet: best.text, score: best.score }] : [];
  }).sort((a, b) => b.score - a.score || a.index - b.index);
}

/** Look only in earlier chapters for a term explicitly used in the current chapter. */
export function earlierDefinitions(chapters: BookGuide["chapters"], index: number) {
  const current = chapters[index];
  if (!current) return [];
  const words = (value: string) => " " + (normalize(value).match(/[\p{L}\p{N}]+/gu) ?? []).join(" ") + " ";
  const text = words(chapterPassages(current).join(" "));
  return chapters.slice(0,index).flatMap((chapter, prior) => chapter.terms
    .filter(t => t.term.trim().length >= 2 && t.meaning.trim() && text.includes(words(t.term)))
    .map(t => ({ ...t, prior, title: chapter.title, pages: chapter.pages })));
}
