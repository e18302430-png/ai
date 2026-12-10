import { describe, expect, it } from "vitest";
import { adopt, shareKey } from "./agent/sharedAnalysis.js";
import { AnalyzeMeta, type AnalysisResult } from "./schemas.js";

const meta = (over: Partial<AnalyzeMeta> = {}) =>
  AnalyzeMeta.parse({ level: "university", track: "Medicine", subject: "Biochemistry", lang: "ar", files: [{ kind: "lecture" }, { kind: "past_exam", label: "2024" }], ...over });
const file = (text: string, name: string) => ({ buffer: Buffer.from(text), originalname: name });

describe("«المحاضرة مرة واحدة للدفعة»", () => {
  it("same files + same request → same key, whatever the file names", () => {
    const a = shareKey([file("lecture-1", "ahmed.pdf"), file("exam", "x.pdf")], meta());
    const b = shareKey([file("lecture-1", "sara lec.pdf"), file("exam", "y.pdf")], meta({ subject: "  biochemistry " }));
    expect(a).toMatch(/^an\|[0-9a-f]{64}$/);
    expect(b).toBe(a);
  });

  it("different content, notes, exam date or teacher → different key", () => {
    const files = [file("lecture-1", "a.pdf"), file("exam", "b.pdf")];
    const base = shareKey(files, meta());
    expect(shareKey([file("lecture-2", "a.pdf"), file("exam", "b.pdf")], meta())).not.toBe(base);
    expect(shareKey(files, meta({ hints: "الدكتور قال الفصل ٣ مهم" }))).not.toBe(base);
    expect(shareKey(files, meta({ examDate: "2027-01-10" }))).not.toBe(base);
    expect(shareKey(files, meta({ teacher: "د. علي" }))).not.toBe(base);
    expect(shareKey([], meta({ files: [], hints: "x".repeat(50) }))).toBeNull(); // typed notes only: never shared
  });

  it("the reused result becomes the student's own: new id, their file names, their request", () => {
    const saved = {
      id: "old", created_at: "2020-01-01T00:00:00.000Z",
      meta: { level: "university", track: "Medicine", subject: "Biochemistry", lang: "ar", file_count: 2, request_id: "11111111-1111-4111-8111-111111111111" },
      topics: [{ id: "t1" }], bankUsed: [{ id: "b" }],
      detectedFiles: [{ name: "#2", kind: "past_exam", title: "Final 2024" }, { name: "#1", kind: "lecture", title: "Enzymes" }],
    } as unknown as AnalysisResult;
    const rid = "22222222-2222-4222-8222-222222222222";
    const r = adopt(saved, [file("lecture-1", "my lecture.pdf"), file("exam", "my exam.pdf")], meta({ request_id: rid }));
    expect(r.id).toBe(rid);
    expect(r.meta.request_id).toBe(rid);
    expect(r.created_at).not.toBe(saved.created_at);
    expect((r as AnalysisResult & { bankUsed?: unknown }).bankUsed).toBeUndefined();
    expect(r.detectedFiles?.map((d) => d.name)).toEqual(["my exam.pdf", "my lecture.pdf"]);
    expect(saved.id).toBe("old"); // the shared copy is never changed
  });
});
