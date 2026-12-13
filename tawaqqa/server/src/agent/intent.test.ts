import { describe, expect, it } from "vitest";
import { hoursOf, norm, understand } from "./intent.js";
import { handleInbound, type Deps, type Link } from "./waHandler.js";
import { hashCode } from "./whatsapp.js";

const site = "https://t.test";
const cmd = (t: string) => { const u = understand(t, site); return u?.kind === "coach" ? u.cmd : u?.kind ?? null; };

describe("the bot understands plain Egyptian Arabic", () => {
  it("normalises spelling", () => {
    expect(norm("شكراااااً!! 🙏")).toBe("شكرا");
    expect(norm("خطّة النهاردة؟")).toBe("خطه النهارده");
    expect(norm("إيه اللى هييجى")).toBe("ايه اللي هييجي");
  });
  it("reads hours in words and digits", () => {
    expect(hoursOf(norm("معايا ساعتين"))).toBe(2);
    expect(hoursOf(norm("عندي ٣ ساعات بس"))).toBe(3);
    expect(hoursOf(norm("فاضل اربع ساعات على الامتحان"))).toBe(4);
    expect(hoursOf(norm("ساعة ونص"))).toBe(2);
    expect(hoursOf(norm("معايا ساعات"))).toBeNull();
  });
  it("«أنا اللي هحط الخطة» → how to build your own plan, not the AI", () => {
    for (const t of ["انا الي هحط الخطه", "أنا اللي هعمل الخطة", "عايز اعمل الخطة بنفسي", "خطتي بنفسي", "انا هعمل جدولي"]) {
      const u = understand(t, site);
      expect(u?.kind, t).toBe("reply");
      expect(u?.kind === "reply" && u.body).toContain("أعملها بنفسي");
    }
  });
  it("maps everyday phrasing to the right feature", () => {
    expect(cmd("اعملي خطة")).toBe("خطة");
    expect(cmd("هذاكر ايه النهارده؟")).toBe("خطة");
    expect(cmd("ابدأ بإيه")).toBe("خطة");
    expect(cmd("امتحني")).toBe("سؤال");
    expect(cmd("اديني سؤال")).toBe("سؤال");
    expect(cmd("عايز تحدي")).toBe("تحدي");
    expect(cmd("إيه اللي هييجي في الامتحان")).toBe("توقعات");
    expect(cmd("ايه المهم")).toBe("توقعات");
    expect(cmd("أنا فين؟")).toBe("جاهزيتي");
    expect(cmd("هجيب كام")).toBe("جاهزيتي");
    expect(cmd("الامتحان بكرة الحقني")).toBe("طوارئ");
    expect(cmd("معايا ساعتين")).toBe("طوارئ 2");
    expect(cmd("عندي 6 ساعات")).toBe("طوارئ 6");
    expect(cmd("ملخص ليلة الامتحان")).toBe("ورقة");
    expect(cmd("عايز اركز")).toBe("جلسة");
    expect(cmd("راجعلي")).toBe("بطاقة");
  });
  it("greets, thanks, comforts, helps the lost and answers price", () => {
    expect(cmd("السلام عليكم")).toBe("reply");
    expect(cmd("ازيك")).toBe("reply");
    expect(cmd("شكرا يا بوت")).toBe("reply");
    expect(cmd("تمام")).toBe("reply");
    expect(cmd("أنا تايهة ومش عارفة اعمل ايه")).toBe("reply");
    expect(cmd("ازاي استخدمك")).toBe("reply");
    expect(cmd("أنا زهقانة ومش قادرة اذاكر")).toBe("reply");
    expect(cmd("الاشتراك بكام")).toBe("reply");
  });
  it("leaves real lesson questions to the tutor", () => {
    for (const t of ["اشرحلي قانون أوم", "ليه التيار بيقل لما المقاومة تزيد؟", "ازاي احسب المقاومة المكافئة", "السلام عليكم، ممكن تشرحلي الحث الكهرومغناطيسي بالتفصيل وأمثلة عليه؟", "ما هو الجهد الكهربي", "سؤال عام"]) {
      expect(understand(t, site), t).toBeNull();
    }
  });
});

describe("handler: understood messages never hit the AI", () => {
  function deps(turn: Deps["turn"]) {
    const links = new Map<string, Link>([["u", { user_id: "u", phone: "1", opted_out_at: null, active_analysis: null }]]);
    const sent: { kind: string; body: string }[] = [];
    const d: Deps = {
      siteUrl: site, channel: "telegram",
      claimEvent: async () => true,
      linkByPhone: async () => links.get("u")!,
      redeemCode: async (h) => (h === hashCode("TQ-111111") ? "u" : null),
      phoneTakenByOther: async () => false,
      saveLink: async () => {},
      patchLink: async () => {},
      courses: async () => [{ id: "c1", subject: "فيزياء" }],
      turn,
      send: async (_to, m) => { sent.push({ kind: m.kind, body: "body" in m ? m.body : "" }); return String(sent.length); },
      logOut: async () => {},
    };
    return { d, sent };
  }
  const m = (id: string, text: string) => ({ id, from: "1", type: "text", text, timestamp: 0 });

  it("«انا الي هحط الخطه» gets the own-plan steps, no AI call", async () => {
    const { d, sent } = deps(async () => { throw new Error("AI must not be called"); });
    expect(await handleInbound(d, m("1", "انا الي هحط الخطه"))).toBe("understood");
    expect(sent[0].body).toContain("أعملها بنفسي");
  });
  it("«نماذج» lists the Ministry's official pages, no AI call", async () => {
    const { d, sent } = deps(async () => { throw new Error("AI must not be called"); });
    expect(await handleInbound(d, m("3", "نماذج"))).toBe("official_papers");
    expect(sent[0].body).toContain("moe.gov.eg");
  });
  it("when the AI fails, Telegram offers buttons that work without it", async () => {
    const { d, sent } = deps(async () => ({ ok: false, error: "ai_error" }));
    expect(await handleInbound(d, m("2", "اشرحلي قانون أوم"))).toBe("ai_error");
    expect(sent[0].kind).toBe("buttons");
  });
});
