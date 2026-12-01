import { afterEach, describe, expect, it } from "vitest";
import { _resetLearningMemory, createAttempt, publicQuestions, recordAnswer } from "./learning.js";
afterEach(() => _resetLearningMemory());
describe("durable learning quiz flow", () => {
 const questions = [
  { stem: "Q1", options: ["a","b","c","d"], explanation: "because a", correct_option: 0 },
  { stem: "Q2", options: ["a","b","c","d"], explanation: "because b", correct_option: 1 },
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
