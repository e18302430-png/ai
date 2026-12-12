import { describe, expect, it } from "vitest";
import { collectExams, examClock, leftText, DAY, HOUR } from "./examClock";

const at = (s: string) => new Date(s).getTime();

describe("collectExams", () => {
  it("timetable wins over an analysis day for the same subject, and sorts", () => {
    const l = collectExams({
      exams: [{ subject: "كيمياء", exam_at: "2027-01-10T10:00:00" }],
      items: [{ subject: "كيمياء", examDate: "2027-01-10" }, { subject: "فيزياء", examDate: "2027-01-05" }],
    });
    expect(l.map((e) => [e.subject, e.source])).toEqual([["فيزياء", "analysis"], ["كيمياء", "schedule"]]);
  });
  it("uses the hours tool only when nothing is near it", () => {
    expect(collectExams({ hoursAt: at("2027-01-05T09:00:00"), items: [{ subject: "x", examDate: "2027-01-05" }] })).toHaveLength(1);
    expect(collectExams({ hoursAt: at("2027-02-05T09:00:00") })[0].source).toBe("hours");
  });
  it("ignores bad dates", () => {
    expect(collectExams({ exams: [{ subject: "x", exam_at: "nope" }], items: [{ subject: "y", examDate: "bad" }] })).toEqual([]);
  });
});

describe("examClock modes", () => {
  const ex = [{ subject: "كيمياء", at: at("2027-01-10T09:00:00"), source: "schedule" as const }];
  it("none without exams", () => expect(examClock([], at("2027-01-01T10:00:00")).mode).toBe("none"));
  it("term > 14 days", () => expect(examClock(ex, at("2026-12-20T10:00:00")).mode).toBe("term"));
  it("week within 14 days", () => expect(examClock(ex, at("2027-01-03T10:00:00")).mode).toBe("week"));
  it("night within 24 h", () => expect(examClock(ex, at("2027-01-09T20:00:00")).mode).toBe("night"));
  it("still night before 5 AM on exam day", () => expect(examClock(ex, at("2027-01-10T03:00:00")).mode).toBe("night"));
  it("morning from 5 AM on exam day", () => expect(examClock(ex, at("2027-01-10T06:30:00")).mode).toBe("morning"));
  it("during the exam", () => expect(examClock(ex, at("2027-01-10T10:00:00")).mode).toBe("during"));
  it("after, then none once the window passes", () => {
    expect(examClock(ex, at("2027-01-10T13:00:00")).mode).toBe("after");
    expect(examClock(ex, at("2027-01-11T02:00:00")).mode).toBe("none");
  });
  it("after gives way to tonight's next exam", () => {
    const two = [...ex, { subject: "فيزياء", at: at("2027-01-11T09:00:00"), source: "schedule" as const }];
    const c = examClock(two, at("2027-01-10T14:00:00"));
    expect(c.mode).toBe("night");
    expect(c.exam?.subject).toBe("فيزياء");
  });
  it("after points at the next exam when it isn't tonight", () => {
    const two = [...ex, { subject: "فيزياء", at: at("2027-01-15T09:00:00"), source: "schedule" as const }];
    const c = examClock(two, at("2027-01-10T14:00:00"));
    expect(c.mode).toBe("after");
    expect(c.next?.subject).toBe("فيزياء");
  });
});

describe("leftText", () => {
  it("Arabic, the two biggest units", () => {
    expect(leftText(3 * DAY + 4 * HOUR)).toBe("فاضل ٣ أيام و٤ ساعات");
    expect(leftText(2 * HOUR)).toBe("فاضل ساعتين");
    expect(leftText(40 * 60_000)).toBe("فاضل ٤٠ دقيقة");
    expect(leftText(-5)).toBe("دلوقتي");
  });

  it("a date-only exam (analysis) never says «in the exam» or «after»: it stays on exam morning all day", () => {
    const guess = [{ subject: "فيزياء", at: at("2027-01-10T09:00:00"), source: "analysis" as const }];
    expect(examClock(guess, at("2027-01-10T10:00:00")).mode).toBe("morning");
    expect(examClock(guess, at("2027-01-10T15:00:00")).mode).toBe("morning");
    expect(examClock(guess, at("2027-01-11T08:00:00")).mode).toBe("none");
  });
});
