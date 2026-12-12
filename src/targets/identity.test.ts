import { describe, expect, test } from "bun:test";
import deep from "../api/fixtures/breach_search_domain.json";
import emailOsint from "../api/fixtures/email_osint.json";
import { likelyIdentity } from "./identity";

const domainDeep = { endpointId: "breach_search", title: "Deep breach search", data: deep };
const services = { endpointId: "email_osint", title: "Email accounts and breaches", data: emailOsint };

describe("likelyIdentity", () => {
  test("takes from the domain's records only those that name this email", () => {
    const identity = likelyIdentity("ben@example.com", [services], [domainDeep]);
    expect(identity.names).toEqual([{ value: "Ben Okafor", sources: ["Deep breach search"] }]);
    expect(identity.titles).toEqual([{ value: "Co-Founder & CTO", sources: ["Deep breach search"] }]);
    expect(identity.companies.map((e) => e.value)).toEqual(["Example Co"]);
    expect(identity.locations.map((e) => e.value)).toEqual(["Ghent, Flemish Region, Belgium"]);
    expect(identity.usernames).toEqual([]);
    expect(identity.services).toEqual(["autods.com", "github.com"]);
    expect(identity.breaches).toEqual(["Peopledatalabs.com: 2015-01"]);
    expect(identity.passwordExposed).toBe(false);
  });

  test("ranks what more sources agree on first and keeps every record from the email's own lookups", () => {
    const own = {
      endpointId: "breach",
      title: "Breach search",
      data: {
        breach_data: [
          { name: "B. Okafor", username: "benok", source_db: "Forum 2020" },
          { name: "Ben Okafor", password: "x", source_db: "Shop 2019" },
        ],
      },
    };
    const identity = likelyIdentity("ben@example.com", [own], [domainDeep]);
    expect(identity.names).toEqual([
      { value: "Ben Okafor", sources: ["Shop 2019", "Deep breach search"] },
      { value: "B. Okafor", sources: ["Forum 2020"] },
    ]);
    expect(identity.usernames).toEqual([{ value: "benok", sources: ["Forum 2020"] }]);
    expect(identity.passwordExposed).toBe(true);
  });

  test("is empty when nothing names anyone", () => {
    const identity = likelyIdentity("nobody@example.com", [], [domainDeep]);
    expect(identity).toEqual({ names: [], titles: [], companies: [], locations: [], usernames: [], links: [], services: [], breaches: [], passwordExposed: false });
  });
});
