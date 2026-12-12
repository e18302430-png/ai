import { beforeEach, describe, expect, it } from "vitest";
import { _reset, cached, giveBack, remember, take, tryKey } from "./tryLesson";

const env = { TRY_PER_DAY: "3", TRY_PER_VISITOR: "2", TRY_PER_IP: "10" } as NodeJS.ProcessEnv;
const T = Date.UTC(2026, 11, 12, 10);

describe("try a lesson without signing up", () => {
  beforeEach(() => _reset());

  it("allows two per visitor a day, then asks to sign up", () => {
    expect(take("v1", "ip", T, env)).toBe("ok");
    expect(take("v1", "ip", T, env)).toBe("ok");
    expect(take("v1", "ip", T, env)).toBe("limit");
    expect(take("v1", "ip", T + 86_400_000, env)).toBe("ok");
  });

  it("closes for everyone once the daily budget is spent, and when turned off", () => {
    take("a", "ip", T, env); take("b", "ip", T, env); take("c", "ip", T, env);
    expect(take("d", "ip", T, env)).toBe("off");
    _reset();
    expect(take("a", "ip", T, { ...env, TRY_PER_DAY: "0" })).toBe("off");
  });

  it("gives the try back when the AI fails", () => {
    take("v", "ip", T, env); take("v", "ip", T, env);
    giveBack("v", "ip");
    expect(take("v", "ip", T, env)).toBe("ok");
  });

  it("caches the same lesson regardless of spelling variants, for a day", () => {
    const k = tryKey("thanaweya", "الفيزياء", "قانون أوم");
    expect(tryKey("thanaweya", " الفيزياء ", "قانون اوم")).toBe(k);
    remember(k, "شرح", T);
    expect(cached(k, T + 1000)).toBe("شرح");
    expect(cached(k, T + 86_400_001)).toBeNull();
  });
});
