import { describe, expect, test } from "bun:test";
import deep from "../api/fixtures/breach_search_domain.json";
import stealer from "../api/fixtures/database_search_domain.json";
import { collectPeople } from "./people";

const deepSource = { endpointId: "breach_search", title: "Deep breach search", data: deep };

describe("collectPeople", () => {
  test("turns a domain's leaked records into people, named ones first", () => {
    const { people } = collectPeople([deepSource]);
    expect(people.map((p) => p.label)).toEqual(["Ana Ruiz", "Ben Okafor", "cara.login.000003"]);
    const ben = people[1]!;
    expect(ben).toMatchObject({
      emails: ["ben@example.com"],
      titles: ["Co-Founder & CTO"],
      companies: ["Example Co"],
      locations: ["Ghent, Flemish Region, Belgium"],
      links: ["https://www.linkedin.com/in/ben-okafor-000002", "https://example.com"],
      records: 1,
      passwordExposed: false,
    });
    expect(people[2]).toMatchObject({ emails: [], usernames: ["cara.login.000003"], records: 2, passwordExposed: true, sources: ["Stealer log"] });
  });

  test("keeps records that name nobody as other mentions, once each", () => {
    const { mentions } = collectPeople([deepSource]);
    expect(mentions).toEqual([
      { source: "My OSINT API", text: "email 10001+200000000001, password exposed" },
      { source: "Deep breach search", text: "link example.com" },
    ]);
  });

  test("counts a record once when two lookups return it, and merges a person found by email in different records", () => {
    const quick = { endpointId: "database_search", title: "Stealer logs and combo lists", data: stealer };
    const extra = { endpointId: "breach", title: "Breach search", data: { breach_data: [{ email: "Ben@Example.com", username: "benok", source_db: "Forum 2020" }] } };
    const { people, mentions } = collectPeople([deepSource, quick, extra]);
    const ben = people.find((p) => p.emails.includes("ben@example.com"))!;
    expect(ben.records).toBe(2);
    expect(ben.usernames).toEqual(["benok"]);
    expect(ben.sources).toEqual(["Deep breach search", "Forum 2020"]);
    expect(mentions.filter((m) => m.text.startsWith("email 10001"))).toHaveLength(2);
  });

  test("ignores answers that hold no leaked records", () => {
    expect(collectPeople([{ endpointId: "dns_resolver", title: "DNS", data: { records: [] } }])).toEqual({ people: [], mentions: [] });
  });
});
