import { expect, it } from "vitest";
import { placeKeys } from "./social.js";

it("batch and faculty patterns ignore the governorate and can't be injected", () => {
  expect(placeKeys("uni|cairo|cu|commerce|2")).toEqual({ kind: "uni", batch: "uni|%|cu|commerce|2", faculty: "uni|%|cu|commerce|%" });
  expect(placeKeys("school|thanaweya|sci_bio|giza")).toEqual({ kind: "school", batch: "school|thanaweya|sci_bio%", faculty: "school|thanaweya|%" });
  expect(placeKeys("uni|x|c%u|com_merce|1")?.batch).toBe("uni|%|cu|com_merce|1");
  expect(placeKeys("")).toBeNull();
});
