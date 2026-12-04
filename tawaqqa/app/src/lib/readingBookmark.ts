export interface ReadingBookmark {
  chapter: number;
  title: string;
  pages: string;
  passage: number;
  quote: string;
  note: string;
  updated: string;
}
export const bookmarkKey = (bookId: string) => "tawaqqa.book.bookmark:" + bookId;

export function readBookmark(bookId?: string): ReadingBookmark | null {
  if (!bookId) return null;
  try {
    const value = JSON.parse(localStorage.getItem(bookmarkKey(bookId)) ?? "null");
    if (!value || !Number.isInteger(value.chapter) || value.chapter < 0 || !Number.isInteger(value.passage)
      || value.passage < 0 || ![value.title,value.pages,value.quote,value.note,value.updated].every(v => typeof v === "string")
      || !Number.isFinite(Date.parse(value.updated))) return null;
    return value;
  } catch { return null; }
}
