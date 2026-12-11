import { describe, expect, it } from "vitest";
import { appLoginNonce, backToAppUrl, credFromReturn } from "./nativeLogin";

const JWT = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln-_";
describe("Google sign-in in the Android app", () => {
  it("reads the token only from tawaqqa://login", () => {
    expect(credFromReturn(`tawaqqa://login?cred=${JWT}`)).toBe(JWT);
    expect(credFromReturn(`tawaqqa://other?cred=${JWT}`)).toBeNull();
    expect(credFromReturn(`https://evil.example/login?cred=${JWT}`)).toBeNull();
    expect(credFromReturn("tawaqqa://login?cred=<script>")).toBeNull();
  });
  it("round-trips through the intent link", () => {
    const url = backToAppUrl(JWT);
    expect(url).toMatch(/^intent:\/\/login\?cred=.*#Intent;scheme=tawaqqa;package=app\.tawaqqa\.android;end$/);
    expect(credFromReturn(`tawaqqa://login?cred=${decodeURIComponent(url.slice("intent://login?cred=".length, url.indexOf("#")))}`)).toBe(JWT);
  });
  it("accepts only a sha256 hex nonce", () => {
    expect(appLoginNonce(`?app_login=${"a".repeat(64)}`)).toBe("a".repeat(64));
    expect(appLoginNonce("?app_login=xyz")).toBeNull();
    expect(appLoginNonce("")).toBeNull();
  });
});
