import { useEffect, useState } from "react";
import { ownBookActivity, type BookActivity } from "../lib/myBooks";
import { cloud } from "../lib/supabase";

/** Home, no subject yet: the books this student already uploaded are one tap away (never re-upload). */
export function MyBooksCard({ onOpen }: { onOpen: (id: string) => void }) {
  const [books, setBooks] = useState<BookActivity[]>([]);
  useEffect(() => {
    if (!cloud) return;
    let alive = true;
    void ownBookActivity().then((b) => { if (alive) setBooks(b); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!books.length) return null;
  return (
    <section className="card stack" style={{ gap: 8 }}>
      <b>📘 كتبك محفوظة — كمّل من مكانك</b>
      {books.slice(0, 3).map((b) => (
        <button key={b.id} className="btn" style={{ justifyContent: "space-between" }} onClick={() => onOpen(b.id)}>
          <span>{b.name || "كتاب PDF"} · {b.pages} صفحة</span>
          <span>{b.status === "done" ? "افتح ←" : "كمّل ←"}</span>
        </button>
      ))}
    </section>
  );
}
