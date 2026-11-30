import { describe, expect, it, vi } from "vitest";

describe("secret admin address", () => {
  it("only the exact long secret path opens the admin gate", async () => {
    vi.stubEnv("VITE_ADMIN_PATH", "x7k2-control-9fq4");
    vi.resetModules();
    const { isAdminPath } = await import("./config");
    expect(isAdminPath("/x7k2-control-9fq4")).toBe(true);
    expect(isAdminPath("/x7k2-control-9fq4/")).toBe(true);
    expect(isAdminPath("/admin")).toBe(false);
    expect(isAdminPath("/x7k2-control")).toBe(false);
    expect(isAdminPath("/")).toBe(false);
  });
  it("is closed when the secret is missing or too short", async () => {
    vi.stubEnv("VITE_ADMIN_PATH", "abc");
    vi.resetModules();
    const { isAdminPath } = await import("./config");
    expect(isAdminPath("/abc")).toBe(false);
  });
});
