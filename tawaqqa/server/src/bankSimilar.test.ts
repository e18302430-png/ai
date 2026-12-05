import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("🔎 بحث الدفعة: similar exams from the batch bank", () => {
  it("adds approved same-subject exams, same professor first, skips years the student uploaded", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bank-"));
    process.env.BANK_DIR = dir;
    const row = (id: string, year: string, professor: string | null, extra: Record<string, unknown> = {}) => {
      fs.writeFileSync(path.join(dir, `${id}.pdf`), "%PDF-1.4 x");
      return { id, kind: "exam", uploader_id: null, level: "university", university_id: "cu", faculty_id: "med", track: null, subject: "التشريح", subject_key: "تشريح", professor, year, term: null, storage_path: `${id}.pdf`, mimetype: "application/pdf", bytes: 10, official: false, status: "approved", uses: 0, created_at: "", ...extra };
    };
    const ids = ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002", "00000000-0000-4000-8000-000000000003", "00000000-0000-4000-8000-000000000004", "00000000-0000-4000-8000-000000000005"];
    fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify([
      row(ids[0], "2021", "د. سامي"),
      row(ids[1], "2023", "أحمد علي"),
      row(ids[2], "2024", "أحمد علي"),
      row(ids[3], "2022", null, { status: "pending" }),
      row(ids[4], "2020", null, { subject: "فسيولوجي", subject_key: "فسيولوجي" }),
    ]));
    const bank = await import("./bank.js");
    const out = await bank.similarExams({ level: "university", university: "cu", faculty: "med", subject: "تشريح", professor: "د. أحمد علي", skipYears: ["2024"] }, { files: 3, bytes: 10_000_000 });
    expect(out.used.map((u) => u.year)).toEqual(["2023", "2021"]);
    expect(out.used[0].sameProfessor).toBe(true);
    expect(out.used[1].sameProfessor).toBe(false);
    expect(out.metas.every((m) => m.kind === "past_exam")).toBe(true);
    expect(out.files[0].originalname).toContain("بنك الدفعة");
  });
});
