import { describe, expect, it } from "vitest";
import { adminIntent, lastStudentText, TICKET_BUTTON, TICKET_SOLVED } from "./notify.js";

describe("admin talking to the bot", () => {
  it("understands admin words and buttons", () => {
    expect(adminIntent("ادمن")).toBe("menu");
    expect(adminIntent("أدمن")).toBe("menu");
    expect(adminIntent("/admin")).toBe("menu");
    expect(adminIntent("تقرير")).toBe("report");
    expect(adminIntent("مستني")).toBe("pending");
    expect(adminIntent("تذاكر")).toBe("tickets");
    expect(adminIntent("", "adm:pending")).toBe("pending");
  });
  it("leaves study messages to the normal bot", () => {
    expect(adminIntent("اشرحلي قانون أوم")).toBeNull();
    expect(adminIntent("", "pay:ok:123")).toBeNull();
    expect(adminIntent("خطة")).toBeNull();
  });
  it("«💬 رد على الطالب» is a ticket reply, not an admin command", () => {
    const id = "0f8a3c1e-2b4d-4e6f-8a9b-1c2d3e4f5a6b";
    expect(TICKET_BUTTON.exec(`tk:r:${id}`)?.[1]).toBe(id);
    expect(TICKET_BUTTON.test("tk:r:nope")).toBe(false);
    expect(adminIntent("", `tk:r:${id}`)).toBeNull();
    expect(`tk:r:${id}`.length).toBeLessThanOrEqual(64); // Telegram callback_data limit
  });
});

import { emailToTelegram } from "../reminders.js";
describe("email → Telegram copy", () => {
  it("keeps the message and drops the unsubscribe footer", () => {
    const html = `<p>أهلًا محمد 👋</p><p>امتحان <b>فيزياء</b> بكرة.</p><p><a href="https://x.app/">افتح خطة المادة</a></p></td></tr><tr><td>بتوصلك الرسالة دي لأنك مفعّل التذكيرات في توقّع. <a href="https://x.app/api/unsubscribe?u=1">إيقاف كل الإيميلات</a></td></tr>`;
    const t = emailToTelegram("⏳ امتحان فيزياء", html);
    expect(t).toContain("امتحان فيزياء بكرة");
    expect(t).toContain("https://x.app/");
    expect(t).not.toContain("unsubscribe");
  });
});

import { tutorContext } from "../tutor.js";
describe("tutor knows «الدكتور قال مهم»", () => {
  it("puts the doctor's points in the context, most repeated first", () => {
    const a = { meta: { subject: "فيزياء", level: "university", track: "" }, examiner_style: { summary: "" }, topics: [{ id: "t1", name: "قانون أوم", probability: 0.8, chapter: "", key_points: [], likely_question_forms: [] }], last_night_summary: [], mock_exam: { questions: [] } } as never;
    const ctx = tutorContext(a, [{ topicId: "t1", point: "قانون أوم هييجي مسألة", count: 3, quotes: [{ quote: "ركزوا هنا" }] }, { topicId: null, point: "تعريف المقاومة", count: 1 }]);
    expect(ctx).toContain("THE DOCTOR SAID IT'S IMPORTANT");
    expect(ctx.indexOf("قانون أوم هييجي مسألة")).toBeLessThan(ctx.indexOf("تعريف المقاومة"));
    expect(ctx).toContain("said 3 times");
    expect(tutorContext(a)).not.toContain("DOCTOR SAID");
  });
});

import { subjectWeek, weeklyText } from "./weekly.js";
describe("📊 weekly digest", () => {
  const topics = [{ id: "a", name: "قانون أوم", probability: 0.9 }, { id: "b", name: "المكثفات", probability: 0.5 }];
  it("matches the app's marks bank: 30/100 with nothing rated, best lesson first", () => {
    const w = subjectWeek("فيزياء", topics, {}, 75, new Set(), null);
    expect(w.now).toBe(30);
    expect(w.best?.name).toBe("قانون أوم");
  });
  it("the doctor's «مهم» can move the best lesson", () => {
    expect(subjectWeek("فيزياء", topics, {}, null, new Set(["b"]), null).best?.name).toBe("المكثفات");
  });
  it("writes a clear message", () => {
    const t = weeklyText("محمد أحمد", [subjectWeek("فيزياء", topics, { a: 2 }, 60, new Set(), null)]);
    expect(t).toContain("يا محمد");
    expect(t).toContain("درجتك المتوقعة");
    expect(t).toContain("أغلى درس");
  });
});

describe("support ticket as a conversation", () => {
  it("the student's last word is the follow-up, else the first message", () => {
    expect(lastStudentText({ message: "أول رسالة", context: {} })).toBe("أول رسالة");
    expect(lastStudentText({ message: "أول رسالة", context: null })).toBe("أول رسالة");
    const thread = [
      { by: "admin", text: "رد", at: "2026-12-10T10:00:00Z" },
      { by: "student", text: "لسه مش شغال", at: "2026-12-10T11:00:00Z" },
      { by: "admin", text: "جرب تاني", at: "2026-12-10T12:00:00Z" },
    ];
    expect(lastStudentText({ message: "أول رسالة", context: { thread } })).toBe("لسه مش شغال");
  });
});

describe("«✅ اتحلت» on Telegram", () => {
  it("is its own button, not a reply and not an admin word", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(TICKET_SOLVED.exec(`tk:s:${id}`)?.[1]).toBe(id);
    expect(TICKET_BUTTON.test(`tk:s:${id}`)).toBe(false);
    expect(adminIntent("", `tk:s:${id}`)).toBeNull();
    expect(`tk:s:${id}`.length).toBeLessThanOrEqual(64);
  });
});
