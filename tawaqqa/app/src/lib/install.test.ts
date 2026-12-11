import { describe, expect, it } from "vitest";
import { installWay } from "./install";

const base = { standalone: false, inApp: false, hasPrompt: false, installedAt: null, now: Date.now() };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36";

describe("«📲 نزّل التطبيق»", () => {
  it("one tap where the browser offers it, the two-step guide on iPhone and other Android browsers", () => {
    expect(installWay({ ...base, ua: ANDROID, hasPrompt: true })).toBe("prompt");
    expect(installWay({ ...base, ua: DESKTOP, hasPrompt: true })).toBe("prompt");
    expect(installWay({ ...base, ua: IPHONE })).toBe("ios");
    expect(installWay({ ...base, ua: ANDROID })).toBe("android");
    expect(installWay({ ...base, ua: DESKTOP })).toBeNull();
  });
  it("never when it's already installed, opened from the icon, or inside Instagram/TikTok", () => {
    expect(installWay({ ...base, ua: ANDROID, standalone: true, hasPrompt: true })).toBeNull();
    expect(installWay({ ...base, ua: IPHONE, inApp: true })).toBeNull();
    expect(installWay({ ...base, ua: ANDROID, installedAt: Date.now() - 86_400_000 })).toBeNull();
  });
});
