import { expect, it } from "vitest";
import { lectureSeconds } from "./lectureTime";
it("reads timestamps and rejects page references", () => {
  expect(lectureSeconds("١٢:٣٤")).toBe(754);
  expect(lectureSeconds("1:02:03")).toBe(3723);
  expect(lectureSeconds("page 12")).toBeNull();
  expect(lectureSeconds("12:88")).toBeNull();
});
