import { describe, expect, it } from "vitest";
import { inAppBrowser, openInBrowserUrl } from "./inApp";

const IG = "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 358.0.0.39.97 Android";
const FB = "Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]";
const CHROME = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

describe("in-app browsers", () => {
  it("tells Instagram/Facebook/TikTok from a real browser and from our app", () => {
    expect(inAppBrowser(IG, false)).toBe("instagram");
    expect(inAppBrowser(FB, false)).toBe("facebook");
    expect(inAppBrowser("… BytedanceWebview/d8a21c6 …", false)).toBe("tiktok");
    expect(inAppBrowser(CHROME, false)).toBeNull();
    expect(inAppBrowser(IG, true)).toBeNull(); // our Capacitor app
  });
  it("builds an Android intent that opens the same page in the browser", () => {
    expect(openInBrowserUrl("https://tawaqqa.gaddedhaeg.com/?go=support&t=1", IG)).toBe("intent://tawaqqa.gaddedhaeg.com/?go=support&t=1#Intent;scheme=https;package=com.android.chrome;action=android.intent.action.VIEW;S.browser_fallback_url=https%3A%2F%2Ftawaqqa.gaddedhaeg.com%2F%3Fgo%3Dsupport%26t%3D1;end");
    expect(openInBrowserUrl("https://x.com/", "iPhone")).toBeNull();
  });
});
