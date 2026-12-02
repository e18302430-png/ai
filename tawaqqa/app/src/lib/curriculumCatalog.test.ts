import { describe, expect, it } from "vitest";
import { buildSchoolCurriculumCatalog, buildSelectedUniversityCurriculum, buildUniversityDirectory } from "./curriculumCatalog";

describe("catalog curriculum hierarchy", () => {
  it("builds stable Thanaweya and Baccalaureate paths without inventing lessons", () => {
    const nodes = buildSchoolCurriculumCatalog();
    const ids = new Set(nodes.map((item) => item.id));
    expect(nodes.find((item) => item.key === "thanaweya:g3:sci")).toMatchObject({
      kind: "track", system: "thanaweya", verification: "catalog_only",
    });
    expect(nodes.find((item) => item.key === "thanaweya:bac:med")).toMatchObject({
      kind: "track", system: "bac", verification: "catalog_only",
    });
    expect(nodes.find((item) => item.key === "azhar:az3:sci")).toMatchObject({
      kind: "track", system: "azhar", verification: "catalog_only",
    });
    expect(nodes.some((item) => item.key === "thanaweya:g3:sci:biology" && item.kind === "subject")).toBe(true);
    expect(nodes.every((item) => item.parentId === null || ids.has(item.parentId))).toBe(true);
    expect(nodes.some((item) => String(item.kind) === "lesson")).toBe(false);
  });

  it("creates a university path from the student's selected place and labels generic subjects honestly", () => {
    const nodes = buildSelectedUniversityCurriculum({ kind: "uni", gov: "cairo", universityId: "cairo", facultyId: "med", year: 2 });
    expect(nodes.find((item) => item.kind === "year")?.key).toBe("university:cairo:med:year-2");
    expect(nodes.find((item) => item.kind === "subject")?.scopeNote).toContain("ليست إثباتًا");
    expect(buildSelectedUniversityCurriculum({ kind: "uni", gov: "cairo", universityId: "missing", facultyId: "med", year: 1 })).toEqual([]);
  });

  it("does not invent university-to-faculty relationships in the general directory", () => {
    const nodes = buildUniversityDirectory();
    expect(nodes.filter((item) => item.kind === "university")).toHaveLength(118);
    expect(nodes.filter((item) => item.kind === "faculty")).toHaveLength(47);
    expect(nodes.find((item) => item.key === "faculty-directory")?.scopeNote).toContain("لا تمثل ارتباطًا موثقًا");
  });
});
