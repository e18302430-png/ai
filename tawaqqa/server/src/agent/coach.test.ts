import { beforeAll, describe, expect, it, vi } from "vitest";
import { analyze } from "../engine.js";
import type { AnalysisResult } from "../schemas.js";
import { coachCommand, daysLeft, expectedScore, isCoachCommand, rescuePlan, routeTo, type CoachCourse } from "./coach.js";
import { handleInbound, type Deps } from "./waHandler.js";

let result: AnalysisResult;
beforeAll(async () => {
  result = await analyze([], { level: "thanaweya", track: "علمي", subject: "فيزياء", teacher: "", examDate: "", lang: "ar", hints: "", files: [] } as never, undefined, { demo: true });
});
const NOW = new Date("2026-12-05T18:00:00Z"); // 8 PM in Cairo
const course = (over: Partial<CoachCourse> = {}): CoachCourse => ({ id: "a1", result, mastery: {}, examDate: "2026-12-15", ...over });

describe("WhatsApp coach commands", () => {
  it("recognises the commands, in Arabic or Western digits, and ignores ordinary questions", () => {
    for (const t of ["جاهزيتي", "أنا فين؟", "مواضيع", "قوي ٢", "ضعيف 3", "عايز ٧٥", "هدفي 80%", "طوارئ", "طوارئ 4", "طوارئ 3 ساعات", "بطاقة", "اعرض 3", "سؤال", "الإجابة 2", "ورقة"])
      expect(isCoachCommand(t), t).toBe(true);
    for (const t of ["اشرح قانون أوم", "عايز أفهم الحث", "سؤال: ليه التيار بيتأخر؟", "كويز", "مواد"])
      expect(isCoachCommand(t), t).toBe(false);
  });

  it("«جاهزيتي» says where the student is, how many days are left and what to do next", () => {
    const out = coachCommand("جاهزيتي", course(), NOW)!;
    expect(out.body).toContain("30%");
    expect(out.body).toContain("فاضل 10 يوم");
    expect(out.body).toContain("قيّم نفسك");
    const rated = coachCommand("جاهزيتي", course({ mastery: { [result.topics[1].id]: 1 } }), NOW)!;
    expect(rated.body).toContain("ابدأ بـ");
  });

  it("«قوي 2» rates the topic, returns the new ratings to save, and shows the estimate moving", () => {
    const out = coachCommand("قوي 2", course(), NOW)!;
    expect(out.mastery).toEqual({ [result.topics[1].id]: 2 });
    expect(out.body).toMatch(/30% ← \d+%/);
    expect(coachCommand("قوي 99", course(), NOW)!.mastery).toBeUndefined();
  });

  it("«عايز 75» lists the route in order, with the same numbers as the site's maths", () => {
    const out = coachCommand("عايز 75", course(), NOW)!;
    const route = routeTo(result.topics, {}, 0.75);
    expect(out.body).toContain(`1. ${route.steps[0].topic.name}`);
    expect(out.body).toContain(`${route.steps.length} مواضيع`);
    expect(out.body).toMatch(/دقيقة في اليوم/);
    expect(coachCommand("عايز 99", course(), NOW)!.body).toContain("90%");
    const all = Object.fromEntries(result.topics.map((t) => [t.id, 2 as const]));
    expect(coachCommand("عايز 70", course({ mastery: all }), NOW)!.body).toContain("فوق 70%");
  });

  it("«طوارئ 4» builds a timed plan in Cairo time that ends with the one-page sheet", () => {
    const out = coachCommand("طوارئ 4", course(), NOW)!;
    expect(out.body).toContain("وضع الطوارئ");
    expect(out.body).toContain("ورقة الصفحة الواحدة");
    expect(out.body).toMatch(/٨:٠٠/); // starts now: 8:00 PM in Cairo
    const plan = rescuePlan(result.topics, {}, 4);
    expect(plan.after).toBeGreaterThan(plan.now);
    expect(plan.blocks.at(-1)!.start + plan.blocks.at(-1)!.minutes).toBeLessThanOrEqual(240);
  });

  it("flashcards and mock questions come with a reveal code that shows the right answer", () => {
    const card = coachCommand("بطاقة", course(), NOW)!.body;
    const n = Number(/اعرض (\d+)/.exec(card)![1]);
    expect(coachCommand(`اعرض ${n}`, course(), NOW)!.body).toContain(result.flashcards![n - 1].back);
    const q = coachCommand("سؤال", course(), NOW)!.body;
    const k = Number(/الإجابة (\d+)/.exec(q)![1]);
    expect(coachCommand(`الإجابة ${k}`, course(), NOW)!.body).toContain(result.mock_exam.questions[k - 1].model_answer);
    expect(coachCommand("ورقة", course(), NOW)!.body).toContain(result.last_night_summary[0]);
  });

  it("counts days in Cairo time and keeps the estimate honest (never above 90%)", () => {
    expect(daysLeft("2026-12-06", new Date("2026-12-05T23:30:00Z"))).toBe(0); // 1:30 AM on the 6th in Cairo
    expect(daysLeft("", NOW)).toBeNull();
    const all = Object.fromEntries(result.topics.map((t) => [t.id, 2 as const]));
    expect(expectedScore(result.topics, all)).toBeCloseTo(0.9);
  });
});

describe("coach inside the WhatsApp handler", () => {
  const deps = (over: Partial<Deps> = {}) => {
    const sent: string[] = [];
    const d: Deps = {
      siteUrl: "https://tawaqo.example",
      claimEvent: vi.fn(async () => true),
      linkByPhone: vi.fn(async () => ({ user_id: "u1", phone: "201", opted_out_at: null, active_analysis: null })),
      redeemCode: vi.fn(async () => null),
      phoneTakenByOther: vi.fn(async () => false),
      saveLink: vi.fn(async () => {}),
      patchLink: vi.fn(async () => {}),
      courses: vi.fn(async () => [{ id: "a1", subject: "فيزياء" }]),
      course: vi.fn(async () => course()),
      saveMastery: vi.fn(async () => {}),
      turn: vi.fn(async () => ({ ok: true as const, reply: "unused", conversationId: "c", analysisId: null })),
      send: vi.fn(async (_to, m) => { sent.push((m as { body: string }).body); return "id"; }),
      logOut: vi.fn(async () => {}),
      ...over,
    };
    return { d, sent };
  };

  it("answers from the only course without calling the AI, and saves a rating", async () => {
    const { d, sent } = deps();
    expect(await handleInbound(d, { id: "m1", from: "201", type: "text", text: "ضعيف 1", timestamp: 1 })).toBe("coach");
    expect(d.turn).not.toHaveBeenCalled();
    expect(d.saveMastery).toHaveBeenCalledWith("u1", "a1", { [result.topics[0].id]: 0 });
    expect(d.patchLink).toHaveBeenCalledWith("u1", { active_analysis: "a1" });
    expect(sent.at(-1)).toContain("ضعيف");
  });

  it("asks which course when there are several, and points to uploading when there are none", async () => {
    const many = deps({ courses: vi.fn(async () => [{ id: "a1", subject: "فيزياء" }, { id: "a2", subject: "كيمياء" }]) });
    expect(await handleInbound(many.d, { id: "m2", from: "201", type: "text", text: "جاهزيتي", timestamp: 1 })).toBe("choose_course");
    const none = deps({ courses: vi.fn(async () => []) });
    expect(await handleInbound(none.d, { id: "m3", from: "201", type: "text", text: "جاهزيتي", timestamp: 1 })).toBe("coach_no_material");
    expect(none.sent.at(-1)).toContain("ارفع");
  });
});

describe("Telegram coach extras", () => {
  it("«جاهزيتي» uses the student's goal and offers next-step buttons", () => {
    const out = coachCommand("جاهزيتي", course({ goal: 85, mastery: { [result.topics[0].id]: 1 } }), NOW)!;
    expect(out.body).toContain("🎯 هدفك 85%");
    expect(out.buttons?.map((b) => b.id)).toEqual(expect.arrayContaining(["cmd:عايز 85", "cmd:سؤال", "cmd:بطاقة"]));
  });
  it("«طريقي» routes to the goal", () => {
    expect(isCoachCommand("طريقي")).toBe(true);
    expect(coachCommand("طريقي", course({ goal: 80 }), NOW)!.body).toContain("طريقك لـ 80%");
  });
  it("cards reveal with a button, and the answer offers self-rating that updates readiness", () => {
    const card = coachCommand("بطاقة", course(), NOW)!;
    expect(card.buttons?.[0].id).toMatch(/^cmd:اعرض \d+$/);
    const shown = coachCommand(card.buttons![0].id.slice(4), course(), NOW)!;
    expect(shown.buttons?.some((b) => /^cmd:(قوي|ضعيف) \d+$/.test(b.id))).toBe(true);
  });
  it("multiple-choice questions come with a quiz Telegram can show natively", () => {
    const withMcq = { ...result, mock_exam: { ...result.mock_exam, questions: [{ ...result.mock_exam.questions[0], options: ["أ", "ب", "ج"], correct_option: 1, model_answer: "ب لأن…" }] } } as AnalysisResult;
    const out = coachCommand("سؤال", course({ result: withMcq }), NOW)!;
    expect(out.quiz).toMatchObject({ options: ["أ", "ب", "ج"], correct: 1, explanation: "ب لأن…" });
  });

  it("new services: plan, challenge, predictions, focus session, fact, surprise", () => {
    for (const t of ["خطة", "تحدي", "توقعات", "جلسة", "معلومة", "فاجئني"]) expect(isCoachCommand(t), t).toBe(true);
    const plan = coachCommand("خطة", course(), NOW)!;
    expect(plan.body).toContain("خطتك النهارده");
    expect(plan.buttons?.some((b) => b.id.startsWith("cmd:قوي "))).toBe(true);
    const qs = Array.from({ length: 7 }, (_, k) => ({ ...result.mock_exam.questions[0], n: k + 1, prompt: `س${k}`, options: ["أ", "ب"], correct_option: 0, model_answer: "أ" }));
    const challenge = coachCommand("تحدي", course({ result: { ...result, mock_exam: { ...result.mock_exam, questions: qs } } as AnalysisResult }), NOW)!;
    expect(challenge.quizzes).toHaveLength(5);
    expect(coachCommand("توقعات", course(), NOW)!.body).toContain("🔮");
    const focus = coachCommand("جلسة", course(), NOW)!;
    expect(focus.body).toContain("25 دقيقة");
    expect(focus.buttons).toHaveLength(4);
    expect(coachCommand("معلومة", course(), NOW)!.body).toContain("💡");
    expect(coachCommand("فاجئني", course(), NOW)).not.toBeNull();
  });
});

describe("«مهم» — what the doctor stressed", () => {
  const ds = (topicId: string | null, point: string, count: number) => ({ key: point, topicId, point, count, last: "2026-12-01", quotes: [{ quote: `ده مهم: ${point}`, time: "12:30", lectureId: "l1", title: "محاضرة 3" }] });
  it("is a coach command", () => {
    expect(isCoachCommand("مهم")).toBe(true);
    expect(isCoachCommand("الدكتور قال مهم؟")).toBe(true);
  });
  it("explains how to get it when no lecture was uploaded", () => {
    expect(coachCommand("مهم", course())!.body).toContain("استوديو المحاضرة");
  });
  it("lists the doctor's own words, repeated + unmastered first", () => {
    const t0 = result.topics[0].id;
    const out = coachCommand("مهم", course({ mastery: { [t0]: 2 }, doctorSaid: [ds(t0, "Mastered point", 5), ds(null, "Once", 1), ds(result.topics[1].id, "Twice", 2)] }))!;
    expect(out.body.indexOf("Twice")).toBeLessThan(out.body.indexOf("Once"));
    expect(out.body.indexOf("Once")).toBeLessThan(out.body.indexOf("Mastered point"));
    expect(out.body).toContain("«ده مهم: Twice»");
    expect(out.body).toContain("قالها 2 مرات");
    expect(out.buttons!.some((b) => b.id === "cmd:قوي 2")).toBe(true);
  });
});

describe("free trial in the bot matches the website", () => {
  it("shows only the free topics and a lock line", () => {
    const out = coachCommand("توقعات", course({ paid: false }))!;
    expect(out.body).toContain("🔒");
    expect(out.body).not.toMatch(/\n4\. /);
    expect(coachCommand("توقعات", course({ paid: true }))!.body).not.toContain("🔒");
  });
});
