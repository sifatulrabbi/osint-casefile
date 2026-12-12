import { describe, expect, test } from "bun:test";
import { CATALOG, availableEndpoints } from "../api/endpoints";
import { planLookups, readyParams } from "./plan";

const all = CATALOG;
const summary = (plan: ReturnType<typeof planLookups>) => plan.map((l) => `${l.endpointId}${l.defaultOn ? "" : " (off)"} ${JSON.stringify(l.params)}`);

describe("planLookups", () => {
  test("an email runs the email, breach and stealer-log lookups", () => {
    expect(summary(planLookups({ kind: "email", value: "a@b.co" }, all))).toEqual([
      'email_osint {"query":"a@b.co"}',
      'breach {"query":"a@b.co","type":"email"}',
      'database_search {"query":"a@b.co","type":"email"}',
      'minecraft (off) {"query":"a@b.co","type":"email"}',
      'breach_search (off) {"query":"a@b.co","type":"email"}',
      'footprint_create (off) {"query":"a@b.co","type":"email"}',
    ]);
  });

  test("a username runs the profile lookups and leaves the niche ones off", () => {
    const plan = planLookups({ kind: "username", value: "torvalds" }, all);
    expect(plan.filter((l) => l.defaultOn).map((l) => l.endpointId)).toEqual([
      "breach", "github", "reddit", "twitter", "twitch", "steam", "xbox", "chess", "minecraft_profile",
    ]);
    expect(plan.filter((l) => !l.defaultOn).map((l) => l.endpointId)).toEqual(["roblox", "discord", "gta_players", "breach_search", "footprint_create"]);
    expect(plan.find((l) => l.endpointId === "github")?.params).toEqual({ username: "torvalds" });
  });

  test("a domain runs the deep breach search by default, since only it finds the people there", () => {
    const plan = planLookups({ kind: "domain", value: "example.com" }, all);
    expect(plan.every((l) => l.defaultOn)).toBe(true);
    expect(plan.find((l) => l.endpointId === "breach_search")?.job).toBe("breach_search");
  });

  test("covers every other kind", () => {
    const ids = (kind: Parameters<typeof planLookups>[0]["kind"], value: string) => planLookups({ kind, value }, all).map((l) => l.endpointId);
    expect(ids("phone", "+14155550123")).toEqual(["phone_osint", "breach", "breach_search"]);
    expect(ids("ip", "1.1.1.1")).toEqual(["ip", "breach", "minecraft", "breach_search"]);
    expect(ids("domain", "example.com")).toEqual(["dns_resolver", "breach", "database_search", "breach_search"]);
    expect(ids("vin", "1HGCM82633A004352")).toEqual(["vin"]);
    expect(ids("hash", "5f4dcc3b5aa765d61d8327deb882cf99")).toEqual(["breach", "breach_search"]);
    expect(ids("tiktok_link", "https://vm.tiktok.com/x")).toEqual(["tiktok_resolver"]);
    expect(ids("instagram_link", "https://instagram.com/p/x")).toEqual(["instagram_resolver"]);
    expect(ids("discord_id", "80351110224678912")).toEqual(["discord", "discord_to_roblox"]);
    expect(ids("name", "Jane Doe")).toEqual(["breach", "breach_search"]);
  });

  test("drops lookups the key may not use", () => {
    const plan = planLookups({ kind: "email", value: "a@b.co" }, availableEndpoints(["breach"]));
    expect(plan.map((l) => l.endpointId)).toEqual(["breach"]);
  });

  test("gives each lookup a stable, unique key", () => {
    const plan = planLookups({ kind: "username", value: "x" }, all);
    expect(new Set(plan.map((l) => l.key)).size).toBe(plan.length);
    expect(planLookups({ kind: "username", value: "x" }, all).map((l) => l.key)).toEqual(plan.map((l) => l.key));
  });
});

test("background jobs are marked and start unticked", () => {
  const jobs = planLookups({ kind: "username", value: "x" }, all).filter((l) => l.job);
  expect(jobs.map((l) => [l.endpointId, l.job, l.defaultOn])).toEqual([
    ["breach_search", "breach_search", false],
    ["footprint_create", "footprint", false],
  ]);
});

describe("readyParams", () => {
  const [emailLookup] = planLookups({ kind: "email", value: "a@b.co" }, all);

  test("adds the purpose to the email lookup", () => {
    expect(readyParams(emailLookup!, "fraud prevention")).toEqual({ query: "a@b.co", purpose: "fraud prevention" });
  });

  test("is not ready without a purpose", () => {
    expect(readyParams(emailLookup!, "  ")).toBeNull();
  });

  test("other lookups need no purpose", () => {
    const breach = planLookups({ kind: "email", value: "a@b.co" }, all)[1]!;
    expect(readyParams(breach, "")).toEqual({ query: "a@b.co", type: "email" });
  });
});

describe("planner and catalog agree", () => {
  const samples: Parameters<typeof planLookups>[0][] = [
    { kind: "email", value: "a@b.co" }, { kind: "phone", value: "+14155550123" }, { kind: "ip", value: "1.1.1.1" },
    { kind: "domain", value: "example.com" }, { kind: "vin", value: "1HGCM82633A004352" }, { kind: "hash", value: "5f4dcc3b5aa765d61d8327deb882cf99" },
    { kind: "tiktok_link", value: "https://vm.tiktok.com/x" }, { kind: "instagram_link", value: "https://instagram.com/p/x" },
    { kind: "discord_id", value: "80351110224678912" }, { kind: "username", value: "x" }, { kind: "name", value: "Jane Doe" },
  ];
  for (const sample of samples) {
    test(`every ${sample.kind} lookup sends only parameters its endpoint declares, with allowed values`, () => {
      for (const lookup of planLookups(sample, all)) {
        const spec = all.find((s) => s.id === lookup.endpointId)!;
        const sent = readyParams(lookup, "testing")!;
        expect(spec.params.filter((p) => p.required).map((p) => p.name).every((n) => n in sent)).toBe(true);
        for (const [name, value] of Object.entries(sent)) {
          const param = spec.params.find((p) => p.name === name);
          expect(param).toBeDefined();
          if (param?.options) expect(param.options).toContain(value);
        }
      }
    });
  }
});
