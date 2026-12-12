import { describe, expect, test } from "bun:test";
import { formatDuration, formatElapsed, formatUsage } from "./format";

describe("formatDuration", () => {
  test("hours and minutes for long spans", () => expect(formatDuration(69151)).toBe("19h 12m"));
  test("minutes only under an hour", () => expect(formatDuration(600)).toBe("10m"));
  test("under a minute", () => expect(formatDuration(30)).toBe("under a minute"));
  test("never negative", () => expect(formatDuration(-5)).toBe("under a minute"));
});

describe("formatUsage", () => {
  test("an uncapped key shows only what was used", () =>
    expect(formatUsage({ usedToday: 0, dailyLimit: null })).toBe("0 lookups today, no daily cap"));
  test("a capped key shows used of limit", () =>
    expect(formatUsage({ usedToday: 12, dailyLimit: 200 })).toBe("12 of 200 lookups today"));
  test("singular lookup", () => expect(formatUsage({ usedToday: 1, dailyLimit: null })).toBe("1 lookup today, no daily cap"));
});

describe("formatElapsed", () => {
  test("seconds, then minutes and seconds, then hours and minutes", () => {
    expect(formatElapsed(0)).toBe("0s");
    expect(formatElapsed(45_400)).toBe("45s");
    expect(formatElapsed(75_000)).toBe("1m 15s");
    expect(formatElapsed(3_720_000)).toBe("1h 2m");
    expect(formatElapsed(-5)).toBe("0s");
  });
});
