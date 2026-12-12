import { describe, expect, test } from "bun:test";
import deep from "../api/fixtures/breach_search_domain.json";
import stealer from "../api/fixtures/database_search_domain.json";
import emailOsint from "../api/fixtures/email_osint.json";
import { summarize } from "./summary";

describe("summarize", () => {
  test("says how much a leak search found and where", () => {
    expect(summarize("breach_search", deep)).toBe("8 records from 4 sources");
    expect(summarize("breach", { breach_data: [{ email: "a@b.co" }], sources: { b1: { count: 1 } } })).toBe("1 record from 1 source");
    expect(summarize("breach", { breach_data: [], results_count: 0 })).toBe("No records");
    expect(summarize("database_search", stealer)).toBe("1 record");
  });

  test("says where an email is registered and which breaches it is in", () => {
    expect(summarize("email_osint", emailOsint)).toBe("Registered with 2 services, in 1 breach");
    expect(summarize("email_osint", { results: { api: [], breach: [], register: [] } })).toBe("Not registered anywhere checked, in no breaches");
  });

  test("has nothing to say about answers it doesn't know", () => {
    expect(summarize("twitch", { whatever: 1 })).toBeNull();
    expect(summarize("breach", "not an answer")).toBeNull();
  });
});
