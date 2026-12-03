import { expect, it } from "vitest";
import { duplicateSources } from "./sourceDuplicates";
it("detects identical content despite renames while retaining equal-sized different documents", async () => {
  const input = ["abc", "abd", "abc"].map((text, i) => ({ key: String(i), file: new File([text], i + ".pdf") }));
  expect(await duplicateSources(input)).toEqual([["0", "2"]]);
});
