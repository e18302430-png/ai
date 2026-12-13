process.env.MOCK_AI = "1"; // demo AI for every test in this file (independent of run order)
// Unit tests with FAKE deps / demo AI — they prove the logic, not a live Meta or Gemini integration.
import { describe, expect, it, beforeEach } from "vitest";
import { createHmac } from "node:crypto";
import { extractCode, hashCode, isOptOut, newLinkCode, parseWebhook, toPayload, verifySignature } from "./whatsapp.js";
import { handleInbound, type Deps, type Link } from "./waHandler.js";
import { academicTurn, resolveCourse } from "./orchestrator.js";
import { _resetMemory, conversationFor, history } from "./store.js";
const RUN = `local-${process.pid}-${Date.now()}-`; // fresh demo quota per run (the local quota store is a real file)

const sign = (raw: string, secret: string) => "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");

describe("Meta webhook security", () => {
  it("accepts only the exact HMAC of the raw body", () => {
    const raw = JSON.stringify({ a: 1 });
    expect(verifySignature(Buffer.from(raw), sign(raw, "s3cret"), "s3cret")).toBe(true);
    expect(verifySignature(Buffer.from(raw + " "), sign(raw, "s3cret"), "s3cret")).toBe(false);
    expect(verifySignature(Buffer.from(raw), sign(raw, "other"), "s3cret")).toBe(false);
    expect(verifySignature(Buffer.from(raw), undefined, "s3cret")).toBe(false);
    expect(verifySignature(Buffer.from(raw), sign(raw, ""), "")).toBe(false); // no secret configured → reject
  });
  it("parses text, interactive replies and statuses", () => {
    const body = { entry: [{ changes: [{ value: {
      messages: [
        { id: "wamid.1", from: "201001234567", type: "text", timestamp: "1", text: { body: "عندي امتحان" } },
        { id: "wamid.2", from: "201001234567", type: "interactive", timestamp: "2", interactive: { type: "button_reply", button_reply: { id: "course:abc", title: "فيزياء" } } },
      ],
      statuses: [{ id: "wamid.out", status: "failed", recipient_id: "201001234567", errors: [{ code: 131047, title: "Re-engagement message" }] }],
    } }] }] };
    const { messages, statuses } = parseWebhook(body);
    expect(messages.map((m) => m.text)).toEqual(["عندي امتحان", "فيزياء"]);
    expect(messages[1].replyId).toBe("course:abc");
    expect(statuses[0].error).toContain("131047");
  });
  it("builds valid Cloud API payloads within WhatsApp limits", () => {
    const p = toPayload("2010", { kind: "buttons", body: "x", buttons: [{ id: "a", title: "اسم طويل جدا جدا جدا جدا" }, { id: "b", title: "b" }, { id: "c", title: "c" }, { id: "d", title: "d" }] }) as any;
    expect(p.messaging_product).toBe("whatsapp");
    expect(p.interactive.action.buttons).toHaveLength(3);
    expect(p.interactive.action.buttons[0].reply.title.length).toBeLessThanOrEqual(20);
  });
  it("finds link codes and opt-outs", () => {
    expect(extractCode("الكود TQ-482913 لو سمحت")).toBe("TQ-482913");
    expect(extractCode("tq 482913")).toBe("TQ-482913");
    expect(extractCode("482913")).toBeNull();
    expect(extractCode("/start TQ-7KQ2M9XB")).toBe("TQ-7KQ2M9XB");
    expect(extractCode("tq-7kq2m9xb")).toBe("TQ-7KQ2M9XB");
    expect(newLinkCode()).toMatch(/^TQ-[2-9A-HJ-NP-Z]{8}$/);
    expect(isOptOut("إيقاف")).toBe(true);
    expect(isOptOut("إيقاف الشرح ده")).toBe(false);
  });
});

function fakeDeps(over: Partial<Deps> = {}) {
  const seen = new Set<string>();
  const links = new Map<string, Link>();
  const codes = new Map<string, string>([[hashCode("TQ-111111"), "student-A"]]);
  const sent: { to: string; body: string }[] = [];
  const d: Deps = {
    siteUrl: "https://t.test",
    claimEvent: async (id) => (seen.has(id) ? false : (seen.add(id), true)),
    linkByPhone: async (phone) => [...links.values()].find((l) => l.phone === phone) ?? null,
    redeemCode: async (h) => { const u = codes.get(h) ?? null; codes.delete(h); return u; },
    phoneTakenByOther: async (phone, uid) => [...links.values()].some((l) => l.phone === phone && l.user_id !== uid),
    saveLink: async (uid, phone) => void links.set(uid, { user_id: uid, phone, opted_out_at: null, active_analysis: null }),
    patchLink: async (uid, patch) => { const l = links.get(uid); if (l) links.set(uid, { ...l, ...patch } as Link); },
    courses: async () => [{ id: "c1", subject: "فيزياء" }, { id: "c2", subject: "كيمياء" }],
    turn: async () => ({ ok: true, reply: "إجابة من ملزمتك", conversationId: "conv", analysisId: "c1" }),
    send: async (to, m) => { sent.push({ to, body: "body" in m ? m.body : "" }); return `wamid.out.${sent.length}`; },
    logOut: async () => {},
    ...over,
  };
  return { d, sent, links };
}
const msg = (id: string, text: string, from = "201001234567", extra: Record<string, unknown> = {}) => ({ id, from, type: "text", text, timestamp: 0, ...extra });

describe("WhatsApp inbound flow (fake deps)", () => {
  it("unlinked numbers never reach academic data", async () => {
    const turn = async () => { throw new Error("must not be called"); };
    const { d, sent } = fakeDeps({ turn });
    expect(await handleInbound(d, msg("1", "اشرحلي قانون أوم"))).toBe("unlinked");
    expect(sent[0].body).toContain("اربط رقمك");
  });
  it("gets the latest book for the linked student and returns its private entry point", async () => {
    const { d, sent } = fakeDeps({ latestBook: async (uid) => {
      expect(uid).toBe("student-A");
      return { id: "123", name: "اقتصاد", status: "running", done: 2, total: 4 };
    } });
    expect(await handleInbound(d, msg("0", "الكتاب خلص؟"))).toBe("unlinked");
    await handleInbound(d, msg("1", "TQ-111111"));
    expect(await handleInbound(d, msg("2", "الكتاب خلص؟"))).toBe("book_status");
    expect(sent.at(-1)?.body).toContain("2 من 4");
    expect(sent.at(-1)?.body).toContain("?book=123");
  });
  it("links with a valid one-time code, rejects reuse", async () => {
    const { d, links } = fakeDeps();
    expect(await handleInbound(d, msg("1", "TQ-111111"))).toBe("linked");
    expect(links.get("student-A")?.phone).toBe("201001234567");
    expect(await handleInbound(d, msg("2", "TQ-111111", "201009999999"))).toBe("bad_code");
  });
  it("locks a chat out after too many wrong codes", async () => {
    let tries = 0;
    const { d, sent } = fakeDeps({ allowCodeTry: async () => ++tries <= 2 });
    expect(await handleInbound(d, msg("1", "TQ-999999"))).toBe("bad_code");
    expect(await handleInbound(d, msg("2", "TQ-999998"))).toBe("bad_code");
    expect(await handleInbound(d, msg("3", "TQ-111111"))).toBe("code_locked");
    expect(sent.at(-1)?.body).toContain("محاولات كتير");
  });
  it("drops duplicate webhook deliveries", async () => {
    const { d } = fakeDeps();
    await handleInbound(d, msg("dup", "TQ-111111"));
    expect(await handleInbound(d, msg("dup", "TQ-111111"))).toBe("duplicate");
  });
  it("answers through the shared brain once linked, honours opt-out", async () => {
    const { d, sent } = fakeDeps();
    await handleInbound(d, msg("1", "TQ-111111"));
    expect(await handleInbound(d, msg("2", "اشرحلي قانون أوم"))).toBe("answered");
    expect(sent.at(-1)!.body).toBe("إجابة من ملزمتك");
    expect(await handleInbound(d, msg("3", "إيقاف"))).toBe("opted_out");
    expect(await handleInbound(d, msg("4", "سؤال"))).toBe("ignored_opted_out");
    expect(await handleInbound(d, msg("5", "ابدأ"))).toBe("opted_in");
  });
  it("asks which course when ambiguous, then remembers the choice", async () => {
    const { d, links } = fakeDeps({ turn: async () => ({ ok: false, error: "choose_course", courses: [{ id: "c1", subject: "فيزياء" }, { id: "c2", subject: "كيمياء" }] }) });
    await handleInbound(d, msg("1", "TQ-111111"));
    expect(await handleInbound(d, msg("2", "سؤال عام"))).toBe("choose_course");
    expect(await handleInbound(d, msg("3", "فيزياء", undefined, { type: "interactive", replyId: "course:c1" }))).toBe("course_set");
    expect(links.get("student-A")?.active_analysis).toBe("c1");
  });
  it("a phone already linked to another student cannot be stolen", async () => {
    const { d, links } = fakeDeps();
    links.set("student-B", { user_id: "student-B", phone: "201001234567", opted_out_at: null, active_analysis: null });
    expect(await handleInbound(d, msg("1", "TQ-111111"))).toBe("phone_taken");
  });
});

describe("course resolver", () => {
  const cs = [{ id: "p", subject: "فيزياء" }, { id: "c", subject: "كيمياء عضوية" }];
  it("explicit → only one → named → ask", () => {
    expect(resolveCourse(cs, "", "c").course?.id).toBe("c");
    expect(resolveCourse([cs[0]], "أي حاجة").course?.id).toBe("p");
    expect(resolveCourse(cs, "عندي سؤال في الكيمياء العضوية").course?.id).toBe("c");
    expect(resolveCourse(cs, "سؤال").ambiguous).toBe(true);
  });
});

describe("orchestrator (local mode, demo AI)", () => {
  beforeEach(() => _resetMemory());
  it("reuses the general WhatsApp conversation across two messages", async () => {
    const uid = RUN + "wa-general";
    const key = "subj:general";
    const { d, links } = fakeDeps({ turn: (user, text, analysisId, providerId) =>
      academicTurn({ uid: user, channel: "whatsapp", text, analysisId, providerId }) });
    links.set(uid, { user_id: uid, phone: "201001234567", opted_out_at: null, active_analysis: key });

    expect(await handleInbound(d, msg("wa-1", "لو الجهد ١٢ فولت والمقاومة ٣ أوم، التيار كام؟"))).toBe("answered");
    expect(await handleInbound(d, msg("wa-2", "طيب لو المقاومة بقت ٦؟"))).toBe("answered");

    const turns = await history(await conversationFor(uid, key), 10);
    expect(turns.filter((turn) => turn.role === "user").map((turn) => turn.content)).toEqual([
      "لو الجهد ١٢ فولت والمقاومة ٣ أوم، التيار كام؟", "طيب لو المقاومة بقت ٦؟",
    ]);
  });

  it("answers from the provided context and keeps one history per course", async () => {
    const r = await academicTurn({ uid: RUN + "1", channel: "website", text: "اشرحلي قانون أوم", localContext: "Course: فيزياء\n- Ohm" });
    expect(r.ok).toBe(true);
    const none = await academicTurn({ uid: RUN + "1", channel: "website", text: "سؤال" });
    expect(none.ok).toBe(false);
  });
});

describe("zero-upload general mode (local, demo AI)", () => {
  beforeEach(() => _resetMemory());
  it("answers without any material when a subject is picked, with an honest label", async () => {
    const r = await academicTurn({ uid: RUN + "z", channel: "website", text: "يعني إيه المقاومة؟", subject: "فيزياء" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.reply).toContain("شرح عام");
      expect(r.general).toBe(true);
    }
  });
  it("refuses general mode for Azhar sharia subjects (book-only)", async () => {
    const r = await academicTurn({ uid: RUN + "z", channel: "website", text: "حكم المسح على الخفين", subject: "الفقه" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe("sharia_needs_book");
  });
});

describe("Ch.23 care in the bots", () => {
  it("answers safety words first, without any AI turn", async () => {
    const turn = async () => { throw new Error("must not be called"); };
    const { d, sent } = fakeDeps({ turn });
    await handleInbound(d, msg("1", "TQ-111111"));
    expect(await handleInbound(d, msg("2", "انا عايز اموت"))).toBe("care_safety");
    expect(sent.at(-1)?.body).toContain("١٢٣");
    expect(await handleInbound(d, msg("3", "انا غبي"))).toBe("care_frustrated");
  });
  it("a caption on a photo never hijacks the solve", async () => {
    const { d } = fakeDeps({ solveMedia: async () => "حل" });
    await handleInbound(d, msg("1", "TQ-111111"));
    expect(await handleInbound(d, msg("2", "زهقت", "201001234567", { type: "image", file: { id: "f", mime: "image/jpeg", size: 10 } }))).toBe("media_solved");
  });
});
