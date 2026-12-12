import { describe, it, expect } from "vitest";
import { birthdayFirstName, isBirthdayToday } from "@/lib/birthday";

describe("isBirthdayToday", () => {
  it("matches the IST calendar day, ignoring the birth year", () => {
    // 2026-12-12 02:30 IST is still 2026-12-11 in UTC
    const earlyIstMorning = new Date("2026-12-11T21:00:00.000Z");
    expect(isBirthdayToday("1990-12-12", earlyIstMorning)).toBe(true);
    expect(isBirthdayToday("1990-12-12T00:00:00.000Z", earlyIstMorning)).toBe(true);
  });

  it("does not match a different day", () => {
    const afternoonIst = new Date("2026-12-12T08:00:00.000Z");
    expect(isBirthdayToday("1990-12-11", afternoonIst)).toBe(false);
  });

  it("returns false when date of birth is missing or invalid", () => {
    const now = new Date("2026-12-12T08:00:00.000Z");
    expect(isBirthdayToday(null, now)).toBe(false);
    expect(isBirthdayToday(undefined, now)).toBe(false);
    expect(isBirthdayToday("", now)).toBe(false);
    expect(isBirthdayToday("not-a-date", now)).toBe(false);
  });
});

describe("birthdayFirstName", () => {
  it("uses a friendly first name", () => {
    expect(birthdayFirstName("TUSHAR D SHEKOKAR")).toBe("Tushar");
    expect(birthdayFirstName("mary-jane doe")).toBe("Mary-Jane");
  });

  it("returns null when there is no name", () => {
    expect(birthdayFirstName("  ")).toBe(null);
    expect(birthdayFirstName(null)).toBe(null);
  });
});
