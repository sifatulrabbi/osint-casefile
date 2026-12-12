import { describe, expect, test } from "bun:test";
import { detect, type Candidate } from "./detect";

const kinds = (input: string) => detect(input).map((c) => c.kind);

describe("detect", () => {
  const cases: Array<[string, Candidate["kind"][]]> = [
    ["jane.doe@example.com", ["email"]],
    ["  Jane@Example.COM ", ["email"]],
    ["1.1.1.1", ["ip"]],
    ["2606:4700:4700::1111", ["ip"]],
    ["256.1.1.1", ["username"]],
    ["+1 (415) 555-0123", ["phone"]],
    ["+8801712345678", ["phone"]],
    ["4155550123", ["phone", "username"]],
    ["80351110224678912", ["discord_id", "username"]],
    ["1HGCM82633A004352", ["vin", "username"]],
    ["5f4dcc3b5aa765d61d8327deb882cf99", ["hash"]],
    ["example.com", ["domain", "username"]],
    ["sub.example.co.uk", ["domain", "username"]],
    ["https://www.tiktok.com/@someone/video/7312345678901234567", ["tiktok_link"]],
    ["https://vm.tiktok.com/ZMabc123/", ["tiktok_link"]],
    ["https://www.instagram.com/reel/C1abcDEF/", ["instagram_link"]],
    ["https://example.com/some/page", ["domain"]],
    ["torvalds", ["username"]],
    ["dark_knight-99", ["username"]],
    ["Jane Doe", ["name"]],
    ["", []],
    ["   ", []],
  ];
  for (const [input, expected] of cases) {
    test(`${JSON.stringify(input)} → ${expected.join(", ") || "nothing"}`, () => expect(kinds(input)).toEqual(expected));
  }

  test("normalizes values per kind", () => {
    expect(detect("  Jane@Example.COM ")[0]?.value).toBe("jane@example.com");
    expect(detect("+1 (415) 555-0123")[0]?.value).toBe("+14155550123");
    expect(detect("https://example.com/some/page")[0]?.value).toBe("example.com");
    expect(detect("1hgcm82633a004352")[0]?.value).toBe("1HGCM82633A004352");
    expect(detect("Example.COM")[0]?.value).toBe("example.com");
  });

  test("keeps the original text for username guesses", () => {
    expect(detect("Example.COM")[1]).toEqual({ kind: "username", value: "Example.COM" });
  });
});
