import { describe, expect, test } from "bun:test";
import { resolveTarget } from "./resolve";

describe("resolveTarget", () => {
  test("cleans up the value the way the search box does", () => {
    expect(resolveTarget("email", "Jane@Example.ORG")).toEqual({ ok: true, target: { kind: "email", value: "jane@example.org" }, alternatives: [] });
  });

  test("offers the other ways to read the same value", () => {
    expect(resolveTarget("domain", "example.com")).toEqual({
      ok: true,
      target: { kind: "domain", value: "example.com" },
      alternatives: [{ kind: "username", value: "example.com" }],
    });
  });

  test("a value that is not that kind suggests what it could be", () => {
    expect(resolveTarget("ip", "jane")).toEqual({ ok: false, suggestions: [{ kind: "username", value: "jane" }] });
    expect(resolveTarget("planet", "jane")).toEqual({ ok: false, suggestions: [{ kind: "username", value: "jane" }] });
  });
});
