import { describe, expect, test } from "bun:test";
import type { PlannedLookup } from "../search/plan";
import { createTargetRuns, targetKey, targetPath } from "./runs";

const lookup = (key: string): PlannedLookup => ({ key, endpointId: key, path: `/v1/${key}`, title: key, params: {}, defaultOn: true, needsPurpose: false });
const jane = { kind: "username" as const, value: "jane" };

describe("target runs", () => {
  test("remembers what ran for each target, once per lookup and params", () => {
    const runs = createTargetRuns();
    const before = runs.getSnapshot();
    runs.add(jane, [{ lookup: lookup("github"), params: { username: "jane" } }]);
    runs.add(jane, [{ lookup: lookup("github"), params: { username: "jane" } }, { lookup: lookup("reddit"), params: { username: "jane" } }]);
    runs.add({ kind: "email", value: "jane@x.io" }, [{ lookup: lookup("breach"), params: { query: "jane@x.io" } }]);
    expect(runs.getSnapshot()).not.toBe(before);
    expect(runs.getSnapshot()[targetKey(jane)]?.map((i) => i.lookup.key)).toEqual(["github", "reddit"]);
    expect(Object.keys(runs.getSnapshot())).toHaveLength(2);
  });

  test("forgetting a target drops only its runs", () => {
    const runs = createTargetRuns();
    const jo = { kind: "username" as const, value: "jo" };
    runs.add(jane, [{ lookup: lookup("github"), params: { username: "jane" } }]);
    runs.add(jo, [{ lookup: lookup("github"), params: { username: "jo" } }]);
    runs.remove(jane);
    expect(Object.keys(runs.getSnapshot())).toEqual([targetKey(jo)]);
  });

  test("target paths survive values with slashes and spaces", () => {
    expect(targetPath({ kind: "tiktok_link", value: "https://www.tiktok.com/@x" })).toBe("/target/tiktok_link/https%3A%2F%2Fwww.tiktok.com%2F%40x");
    expect(targetPath({ kind: "name", value: "Jane Doe" })).toBe("/target/name/Jane%20Doe");
  });
});
