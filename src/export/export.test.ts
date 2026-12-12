import { describe, expect, test } from "bun:test";
import breachSearch from "../api/fixtures/breach_search_completed.json";
import footprint from "../api/fixtures/footprint_done.json";
import type { HistoryEntry } from "../history/store";
import { exportFileName, lookupCsv, targetCsv, targetJson } from "./export";

const lines = (csv: string) => csv.trimEnd().split("\r\n");

describe("lookupCsv", () => {
  test("a list of records becomes one row per record with every field as a column", () => {
    expect(lines(lookupCsv([{ a: 1, b: "x" }, { b: "y", c: true }]))).toEqual(["a,b,c", "1,x,", ",y,true"]);
  });

  test("takes the record list out of an answer that wraps it", () => {
    const csv = lines(lookupCsv(breachSearch));
    expect(csv[0]).toBe("domain,email,password,source_db,username,ip,country");
    expect(csv).toHaveLength(4);
    expect(csv[3]).toBe(",test@example.com,,0000_EXAMPLE_COM_1K_PLACEHOLDER_2020,placeholder-user,192.0.2.10,Placeholder");
  });

  test("nested fields get dotted columns and lists of values are joined", () => {
    expect(lines(lookupCsv({ name: "Linus", location: { city: "Portland" }, tags: ["a", "b"], links: [{ u: 1 }, "x"] }))).toEqual([
      "name,location.city,tags,links",
      'Linus,Portland,a; b,"[{""u"":1},""x""]"',
    ]);
  });

  test("quotes commas, quotes and line breaks", () => {
    expect(lines(lookupCsv([{ v: 'say "hi", then\nleave' }]))).toEqual(["v", '"say ""hi"", then\nleave"']);
  });

  test("text that a spreadsheet would run as a formula is kept as text", () => {
    expect(lines(lookupCsv([{ v: "=HYPERLINK(\"http://evil\")" }, { v: "@SUM(1)" }, { v: "+1" }, { v: "-1" }, { v: -1 }]))).toEqual([
      "v",
      `"'=HYPERLINK(""http://evil"")"`,
      "'@SUM(1)",
      "'+1",
      "'-1",
      "-1",
    ]);
  });

  test("footprint answers export their accounts", () => {
    const csv = lines(lookupCsv(footprint));
    expect(csv.length).toBeGreaterThan(2);
    expect(csv[0]).toContain("name");
  });
});

const target = { kind: "username", value: "torvalds" } as const;
const entries: HistoryEntry[] = [
  { id: "1", target, title: "GitHub", params: { username: "torvalds" }, source: { type: "job", kind: "footprint" }, savedAt: Date.UTC(2026, 0, 2), data: { login: "torvalds" } },
  { id: "2", target, title: "Reddit", params: { username: "torvalds" }, source: { type: "job", kind: "footprint" }, savedAt: Date.UTC(2026, 0, 3), data: [{ karma: 5 }, { karma: 7 }] },
];

describe("target exports", () => {
  test("JSON keeps every saved answer with what was asked and when", () => {
    expect(JSON.parse(targetJson(target, entries, Date.UTC(2026, 0, 4)))).toEqual({
      target,
      exportedAt: "2026-01-04T00:00:00.000Z",
      results: [
        { lookup: "GitHub", params: { username: "torvalds" }, savedAt: "2026-01-02T00:00:00.000Z", data: { login: "torvalds" } },
        { lookup: "Reddit", params: { username: "torvalds" }, savedAt: "2026-01-03T00:00:00.000Z", data: [{ karma: 5 }, { karma: 7 }] },
      ],
    });
  });

  test("CSV puts every lookup's rows in one table with the lookup named first", () => {
    expect(lines(targetCsv(entries))).toEqual(["lookup,login,karma", "GitHub,torvalds,", "Reddit,,5", "Reddit,,7"]);
  });

  test("file names are safe and say what is inside", () => {
    expect(exportFileName({ kind: "email", value: "Jane.Doe+x@example.com" }, "csv")).toBe("casefile-email-Jane.Doe_x@example.com.csv");
    expect(exportFileName({ kind: "domain", value: "../../etc" }, "json", "Deep breach search")).toBe("casefile-domain-.._.._etc-deep-breach-search.json");
  });
});
