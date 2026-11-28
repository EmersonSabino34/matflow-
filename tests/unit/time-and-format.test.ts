import { describe, expect, it } from "vitest";
import { addDays, ageOn, formatCalendarDate, startOfWeek, todayIn, zonedParts } from "@/lib/format";
import { localRangeToUtc, zonedMidnightUtc, zonedTimeToUtc } from "@/lib/domain/sessions";

describe("calendar helpers", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("finds the Monday of the week", () => {
    expect(startOfWeek("2026-11-27")).toBe("2026-11-23"); // Friday -> Monday
    expect(startOfWeek("2026-11-29")).toBe("2026-11-23"); // Sunday belongs to the same ISO week
    expect(startOfWeek("2026-11-23")).toBe("2026-11-23");
  });

  it("computes age on a reference date", () => {
    expect(ageOn("2010-05-10", "2026-05-09")).toBe(15);
    expect(ageOn("2010-05-10", "2026-05-10")).toBe(16);
    expect(ageOn("2008-02-29", "2026-02-28")).toBe(17);
  });

  it("returns today's date in the academy time zone", () => {
    const instant = new Date("2026-11-27T23:30:00Z");
    expect(todayIn("Europe/Lisbon", instant)).toBe("2026-11-27");
    expect(todayIn("Asia/Tokyo", instant)).toBe("2026-11-28");
    expect(todayIn("America/Sao_Paulo", instant)).toBe("2026-11-27");
  });

  it("never shifts plain calendar dates when formatting", () => {
    expect(formatCalendarDate("2026-01-01", "pt-PT", { day: "numeric", month: "numeric", year: "numeric" })).toBe("01/01/2026");
  });
});

describe("time zone conversion (wall clock <-> UTC)", () => {
  it("handles Lisbon DST (WET/WEST)", () => {
    expect(zonedTimeToUtc("2026-03-23", "19:00", "Europe/Lisbon")).toBe("2026-03-23T19:00:00.000Z");
    expect(zonedTimeToUtc("2026-03-30", "19:00", "Europe/Lisbon")).toBe("2026-03-30T18:00:00.000Z");
  });

  it("handles São Paulo (no DST, UTC-3)", () => {
    expect(zonedTimeToUtc("2026-07-01", "07:30", "America/Sao_Paulo")).toBe("2026-07-01T10:30:00.000Z");
  });

  it("round-trips through zonedParts", () => {
    const utc = zonedTimeToUtc("2026-10-25", "10:15", "Europe/Lisbon"); // DST end day
    expect(zonedParts(utc, "Europe/Lisbon")).toEqual({ date: "2026-10-25", time: "10:15" });
  });

  it("builds local-day ranges in UTC", () => {
    expect(zonedMidnightUtc("2026-07-01", "Europe/Lisbon")).toBe("2026-06-30T23:00:00.000Z");
    expect(localRangeToUtc("2026-01-10", "2026-01-11", "America/Sao_Paulo")).toEqual({
      from: "2026-01-10T03:00:00.000Z",
      to: "2026-01-11T03:00:00.000Z",
    });
  });
});
