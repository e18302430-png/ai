import { expect, it } from "vitest";
import { createAttempt, getActiveAttempt, listAttemptHistory } from "../learning.js";
import { studyCommand } from "./studyCommands.js";

it("keeps WhatsApp and web answers on the same attempt and ignores stale replies", async () => {
  const uid = "student-study-command";
  const id = await createAttempt(uid, { system: "university", subject: "Math", lesson: "Limits", track: "Science" },
    ["First?", "Second?"].map((stem) => ({ stem, concept: "Limit", options: ["A", "B", "C", "D"], correct_option: 0, explanation: "A" })));
  const prefix = id.slice(0, 8);
  expect(await studyCommand(uid, "كويز", "https://example.test")).toContain("First?");
  expect(await studyCommand(uid, "حل " + prefix + "-1 ١", "")).toContain("Second?");
  await studyCommand(uid, "حل " + prefix + "-1 ٢", "");
  expect((await getActiveAttempt(uid))?.answers).toEqual([0, null]);
  await studyCommand(uid, "حل " + prefix + "-2 1", "");
  expect((await listAttemptHistory(uid))[0]).toMatchObject({ id, score: 2, answered: 2 });
});
