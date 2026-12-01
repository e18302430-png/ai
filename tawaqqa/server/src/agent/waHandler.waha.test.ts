import { describe, expect, it, vi } from "vitest";
import { handleInbound, type Deps } from "./waHandler.js";
import { parseWahaWebhook } from "./waha.js";
import type { OutMsg } from "./whatsapp.js";

describe("WAHA → shared student agent", () => {
  it("accepts numbered text replies to select a course", async () => {
    const patchLink = vi.fn(async () => {});
    const send = vi.fn(async () => "sent-course");
    const deps: Deps = {
      siteUrl: "https://tawaqo.example",
      claimEvent: vi.fn(async () => true),
      linkByPhone: vi.fn(async () => ({ user_id: "student-123", phone: "201000000000", opted_out_at: null, active_analysis: null })),
      redeemCode: vi.fn(async () => null),
      phoneTakenByOther: vi.fn(async () => false),
      saveLink: vi.fn(async () => {}),
      patchLink,
      courses: vi.fn(async () => [{ id: "analysis-physics", subject: "فيزياء" }, { id: "analysis-chemistry", subject: "كيمياء" }]),
      turn: vi.fn(async () => ({ ok: true as const, reply: "unused" })),
      send,
      logOut: vi.fn(async () => {}),
    };
    const result = await handleInbound(deps, { id: "choice-1", from: "201000000000", type: "text", text: "1", timestamp: 1 });
    expect(result).toBe("course_set");
    expect(patchLink).toHaveBeenCalledWith("student-123", { active_analysis: "analysis-physics" });
    expect(send).toHaveBeenCalledOnce();
  });

  it("routes a received message with the linked student and active course context", async () => {
    const sent: string[] = [];
    const turn = vi.fn(async (uid: string, text: string, analysisId: string | null, providerId: string) => {
      expect(uid).toBe("student-123");
      expect(text).toBe("اشرح قانون نيوتن");
      expect(analysisId).toBe("analysis-456");
      expect(providerId).toBe("waha-message-789");
      return { ok: true as const, reply: "قانون نيوتن يشرح العلاقة بين القوة والحركة.", analysisId: "analysis-456", conversationId: "conversation-1" };
    });
    const deps: Deps = {
      siteUrl: "https://tawaqo.example",
      claimEvent: vi.fn(async () => true),
      linkByPhone: vi.fn(async () => ({ user_id: "student-123", phone: "201000000000", opted_out_at: null, active_analysis: "analysis-456" })),
      redeemCode: vi.fn(async () => null),
      phoneTakenByOther: vi.fn(async () => false),
      saveLink: vi.fn(async () => {}),
      patchLink: vi.fn(async () => {}),
      courses: vi.fn(async () => []),
      turn,
      send: vi.fn(async (_to: string, message: OutMsg) => { sent.push(message.body); return "sent-1"; }),
      logOut: vi.fn(async () => {}),
    };
    const [message] = parseWahaWebhook({
      event: "message", session: "default",
      payload: { id: "waha-message-789", from: "201000000000@c.us", fromMe: false, body: "اشرح قانون نيوتن" }
    });
    expect(message).toBeDefined();
    const result = await handleInbound(deps, message!);
    expect(result).toBe("answered");
    expect(turn).toHaveBeenCalledOnce();
    expect(sent).toEqual(["قانون نيوتن يشرح العلاقة بين القوة والحركة."]);
  });
});
