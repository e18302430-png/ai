import { afterEach, describe, expect, it } from "vitest";
import { _resetLearningMemory, createAttempt, getActiveAttempt, getLearningProfile, listAttemptHistory, normalizeLearningKey, publicQuestions, recordAnswer } from "./learning.js";
afterEach(() => _resetLearningMemory());
describe("durable learning quiz flow", () => {
 const questions = [
  { stem: "Q1", concept: "Ohm law", options: ["a","b","c","d"], explanation: "because a", correct_option: 0 },
  { stem: "Q2", concept: "Resistance", options: ["a","b","c","d"], explanation: "because b", correct_option: 1 },
 ];
 it("hides keys and stores answers before final grading", async () => {
  const id = await createAttempt("student-123", { system:"university", track:"Engineering", subject:"Physics", lesson:"Ohm" }, questions);
  expect(publicQuestions(questions)).toEqual([{stem:"Q1",options:["a","b","c","d"]},{stem:"Q2",options:["a","b","c","d"]}]);
  expect(await recordAnswer("student-123",id,0,0)).toMatchObject({status:"saved",answered:1,total:2});
  const final = await recordAnswer("student-123",id,1,3);
  expect(final).toMatchObject({status:"completed",result:{score:1,total:2}});
  expect(await recordAnswer("student-123",id,1,3)).toMatchObject({status:"completed",result:{score:1,total:2}});
  if(final.status==="completed") expect(final.result.results[1]).toMatchObject({chosen:3,correct_option:1,correct:false,explanation:"because b"});
 });
 it("lists only the student's own attempts and includes completed scores", async () => {
  const meta = { system:"university" as const, track:"Engineering", subject:"Physics", lesson:"Ohm" };
  const own = await createAttempt("student-123", meta, questions);
  await createAttempt("student-456", { ...meta, subject:"Chemistry" }, questions);
  await recordAnswer("student-123", own, 0, 0);
  await recordAnswer("student-123", own, 1, 1);
  const history = await listAttemptHistory("student-123");
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ id:own, subject:"Physics", total:2, answered:2, score:2, result:{score:2,total:2} });
  expect(await listAttemptHistory("student-456")).toHaveLength(1);
 });
 it("resumes the selected unfinished quiz only for its owner", async () => {
  const meta = { system:"university" as const, track:"Engineering", subject:"Physics", lesson:"Ohm" };
  const first = await createAttempt("student-123", meta, questions);
  const latest = await createAttempt("student-123", { ...meta, lesson: "Circuits" }, questions);
  await recordAnswer("student-123", first, 0, 0);

  expect((await getActiveAttempt("student-123"))?.quiz.id).toBe(latest);
  expect(await getActiveAttempt("student-123", first)).toMatchObject({ quiz: { id: first }, answers: [0, null] });
  expect(await getActiveAttempt("student-456", first)).toBeNull();
  await recordAnswer("student-123", first, 1, 1);
  expect(await getActiveAttempt("student-123", first)).toBeNull();
 });
 it("marks a lesson as a focus area only after repeated low scores", async () => {
  const meta = { system:"university" as const, track:"Engineering", subject:"Physics", lesson:"Ohm" };
  for (let n = 0; n < 2; n++) {
    const id = await createAttempt("student-123", meta, questions);
    await recordAnswer("student-123", id, 0, 3);
    await recordAnswer("student-123", id, 1, 3);
  }
  const profile = await getLearningProfile("student-123");
  expect(profile).toMatchObject({ completedAttempts:2, totalQuestions:4 });
  expect(profile.lessons[0]).toMatchObject({ subject:"Physics", lesson:"Ohm", attempts:2, accuracy:0, status:"focus" });
 });
 it("tracks repeated concept-level performance without inventing labels for legacy questions", async () => {
  const meta = { system:"university" as const, track:"Engineering", subject:"Physics", lesson:"Circuits" };
  for (let n = 0; n < 2; n++) {
    const id = await createAttempt("student-123", meta, questions);
    await recordAnswer("student-123", id, 0, 3);
    await recordAnswer("student-123", id, 1, 1);
  }
  const profile = await getLearningProfile("student-123");
  expect(profile.concepts).toHaveLength(2);
  expect(profile.concepts.find((item) => item.concept === "Ohm law")).toMatchObject({ attempts:2, accuracy:0, status:"focus" });
  expect(profile.concepts.find((item) => item.concept === "Resistance")).toMatchObject({ attempts:2, accuracy:100, status:"strong" });
 });
 it("retains approved-source provenance through quiz completion and resume", async () => {
  const source = { id:"11111111-1111-4111-8111-111111111111", label:"Physics · Grade 3", year:"2025", kind:"exam", official:true };
  const id = await createAttempt("student-123", { system:"thanaweya", track:"science", subject:"Physics", lesson:"Circuits", source }, questions);
  const active = await getActiveAttempt("student-123");
  expect(active?.meta.sourceId).toBe(source.id);
  expect(active?.quiz.coverage_note).toContain("Physics · Grade 3");
  await recordAnswer("student-123", id, 0, 0);
  const final = await recordAnswer("student-123", id, 1, 1);
  if (final.status === "completed") expect(final.result.results[0].source).toEqual(source);
 });
 it("does not infer a confirmed weakness from one quiz", async () => {
  const id = await createAttempt("student-123", {system:"thanaweya",track:"science",subject:"Biology",lesson:"Cell"}, questions);
  await recordAnswer("student-123", id, 0, 3);
  await recordAnswer("student-123", id, 1, 3);
  const profile = await getLearningProfile("student-123");
  expect(profile.lessons[0].status).toBe("needs_more_data");
 });
 it("keeps identical subject names separate across curriculum tracks", async () => {
  const base = { system:"thanaweya" as const, subject:"الرياضيات", subjectKey:"mathematics", lesson:"الجبر" };
  const science = await createAttempt("student-123", { ...base, track:"الصف الثالث — علمي علوم", curriculumKey:"thanaweya:g3:sci" }, questions);
  const math = await createAttempt("student-123", { ...base, track:"الصف الثالث — علمي رياضة", curriculumKey:"thanaweya:g3:math" }, questions);
  for (const id of [science, math]) {
    await recordAnswer("student-123", id, 0, 0);
    await recordAnswer("student-123", id, 1, 1);
  }
  const profile = await getLearningProfile("student-123");
  expect(profile.lessons).toHaveLength(2);
  expect(profile.lessons.map((item) => item.curriculumKey).sort()).toEqual(["thanaweya:g3:math", "thanaweya:g3:sci"]);
 });
 it("normalizes Arabic spelling and punctuation for fallback identities", () => {
  expect(normalizeLearningKey("الـمُعَادَلاتُ — أ/إ/آ")).toBe(normalizeLearningKey("المعادلات ا ا ا"));
 });
 it("does not allow another student to answer an attempt", async () => {
  const id = await createAttempt("student-123", {system:"thanaweya",track:"",subject:"Math",lesson:""}, questions);
  expect(await recordAnswer("student-456",id,0,1)).toEqual({status:"not_found"});
 });
 it("prevents changing an answer already saved", async () => {
  const id = await createAttempt("student-123", {system:"bac",track:"",subject:"Biology",lesson:""}, questions);
  await recordAnswer("student-123",id,0,2);
  expect(await recordAnswer("student-123",id,0,2)).toMatchObject({status:"saved",answered:1,total:2});
  expect(await recordAnswer("student-123",id,0,0)).toEqual({status:"already_answered"});
 });
});
