import { describe, expect, test } from "bun:test";
import breachCompleted from "../api/fixtures/breach_search_completed.json";
import type { Candidate } from "../search/detect";
import { collectLeads } from "./leads";

const leadsOf = (data: unknown, endpointId = "x", target: Candidate = { kind: "username", value: "target-user" }) =>
  collectLeads(target, [{ endpointId, title: "Some lookup", data }]).map((l) => `${l.kind} ${l.value}`);

describe("collectLeads", () => {
  test("reads identifiers from fields named for them, at any depth and in any case", () => {
    expect(
      leadsOf({
        Email: "Jane@Example.org",
        profile: { Username: "jane_d", Phone: "+1 (415) 555-0123", last_ip: "192.0.2.7" },
        hostnames: ["mail.example.org", "one.one"],
        password_hash: "5f4dcc3b5aa765d61d8327deb882cf99",
      }).sort(),
    ).toEqual([
      "domain mail.example.org",
      "domain one.one",
      "email jane@example.org",
      "hash 5f4dcc3b5aa765d61d8327deb882cf99",
      "ip 192.0.2.7",
      "phone +14155550123",
      "username jane_d",
    ]);
  });

  test("finds email addresses in any field", () => {
    expect(leadsOf({ notes: [{ contact: "a@b.co" }] })).toEqual(["email a@b.co"]);
  });

  test("skips values that do not fit their field and fields that only look alike", () => {
    expect(leadsOf({ email: "just-a-name", zip: "192.0.2.1", ip: 16843009, domain: "", username: "has spaces in it" })).toEqual([]);
  });

  test("leaves out the target itself and counts repeats across lookups", () => {
    const leads = collectLeads({ kind: "email", value: "me@x.io" }, [
      { endpointId: "breach", title: "Breach search", data: [{ email: "ME@x.io", username: "mx" }, { username: "mx" }] },
      { endpointId: "github", title: "GitHub", data: { login: "mx" } },
    ]);
    expect(leads).toEqual([{ kind: "username", value: "mx", count: 3, foundIn: ["Breach search", "GitHub"] }]);
  });

  test("leads from small, focused results come before repeats from bulk dumps", () => {
    const dump = Array.from({ length: 50 }, (_, i) => ({ ip: `198.51.100.${i % 5}`, username: `u${i}` }));
    const leads = collectLeads({ kind: "domain", value: "example.com" }, [
      { endpointId: "breach", title: "Breach search", data: dump },
      { endpointId: "dns_resolver", title: "DNS", data: { "example.com": "203.0.113.9" } },
    ]);
    expect(leads.filter((l) => l.kind === "ip").map((l) => `${l.value} ${l.count}`).slice(0, 2)).toEqual(["203.0.113.9 1", "198.51.100.0 10"]);
  });

  test("for footprints, reads only the account details, not the site's own domain", () => {
    const data = { results: [{ name: "Bitbucket", domain: "bitbucket.org", profile_url: "https://bitbucket.org/x/", ExtraData: { username: "jdoe" } }] };
    expect(leadsOf(data, "footprint")).toEqual(["username jdoe"]);
  });

  test("for DNS, every resolved address is an IP lead", async () => {
    expect(leadsOf(await Bun.file("src/api/fixtures/dns_resolver.json").json(), "dns_resolver", { kind: "domain", value: "example.com" })).toEqual(["ip 172.66.147.243"]);
  });

  test("pulls usernames and IPs out of a deep breach search", () => {
    const found = leadsOf(breachCompleted, "breach_search");
    expect(found).toContain("username placeholder-user");
    expect(found).toContain("ip 192.0.2.10");
  });
});
