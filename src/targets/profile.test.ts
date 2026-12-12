import { describe, expect, test } from "bun:test";
import domain from "../api/fixtures/breach_search_domain.json";
import { profileFromRecord, recordsOf } from "./profile";

const rows = domain.breach_data as Record<string, unknown>[];

describe("profileFromRecord", () => {
  test("reads a professional record into a profile", () => {
    expect(profileFromRecord(rows[2]!, "Deep breach search")).toEqual({
      emails: ["ben@example.com"],
      usernames: [],
      name: "Ben Okafor",
      title: "Co-Founder & CTO",
      company: "Example Co",
      location: "Ghent, Flemish Region, Belgium",
      links: ["https://www.linkedin.com/in/ben-okafor-000002", "https://example.com"],
      passwordExposed: false,
      source: "Deep breach search",
    });
  });

  test("names the leak it came from and capitalizes an all-lowercase name", () => {
    const profile = profileFromRecord(rows[1]!, "Deep breach search");
    expect(profile.source).toBe("1000_EXAMPLE_PEOPLE_DATA_2019");
    expect(profile.name).toBe("Ana Ruiz");
    expect(profile.usernames).toEqual(["ana-ruiz-000001"]);
  });

  test("ignores email fields that aren't email addresses and flags exposed passwords without keeping them", () => {
    const profile = profileFromRecord(rows[0]!, "Breach search");
    expect(profile.emails).toEqual([]);
    expect(profile.passwordExposed).toBe(true);
    expect(JSON.stringify(profile)).not.toContain("redacted-password");
  });

  test("labels stealer-log rows and adds a scheme to bare links", () => {
    const profile = profileFromRecord(rows[7]!, "Deep breach search");
    expect(profile.source).toBe("Stealer log");
    expect(profile.links).toEqual(["https://example.com"]);
    expect(profile.usernames).toEqual(["cara.login.000003"]);
  });

  test("reads first and last name fields and city with country", () => {
    const profile = profileFromRecord({ first_name: "Dee", last_name: "Park", city: "Oslo", country: "Norway", login: "dee@example.com" }, "x");
    expect(profile.name).toBe("Dee Park");
    expect(profile.location).toBe("Oslo, Norway");
    expect(profile.emails).toEqual(["dee@example.com"]);
    expect(profile.usernames).toEqual([]);
  });
});

describe("recordsOf", () => {
  test("finds the leaked rows in each answer that has them", () => {
    expect(recordsOf("breach_search", domain)).toHaveLength(8);
    expect(recordsOf("database_search", { results: [{ email: "a@example.com" }] })).toHaveLength(1);
    expect(recordsOf("github", { login: "x" })).toEqual([]);
  });
});
