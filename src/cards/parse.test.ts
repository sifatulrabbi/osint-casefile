import { describe, expect, test } from "bun:test";
import { parseBreach, parseDns, parseFootprint, parseGithub, parseIp, parseVin } from "./parse";

const fixture = async (name: string) => Bun.file(`${import.meta.dir}/../api/fixtures/${name}.json`).json();

describe("parseGithub", () => {
  test("reads the recorded profile", async () => {
    const profile = parseGithub(await fixture("github"))!;
    expect(profile).toMatchObject({ login: "torvalds", name: "Linus Torvalds", location: "Portland, OR", company: "Linux Foundation", profileUrl: "https://github.com/torvalds", publicRepos: 13 });
    expect(profile.repos?.[0]).toEqual({ name: "linux", description: "Linux kernel source tree", language: "C", stars: 257725, forks: 66987, url: "https://github.com/torvalds/linux" });
  });
  test("a free username has no profile", () => expect(parseGithub({ taken: false })).toEqual({ taken: false }));
});

describe("parseIp", () => {
  test("merges both sources of the recorded answer", async () => {
    const ip = parseIp(await fixture("ip"))!;
    expect(ip).toMatchObject({ ip: "1.1.1.1", org: "Cloudflare, Inc.", asn: "13335", city: "Sydney", country: "Australia", isProxy: false });
    expect(ip.ports).toContain(443);
    expect(ip.ports).toEqual([...ip.ports].sort((a, b) => a - b));
  });
  test("works with only one source", () => expect(parseIp({ ipinfo: { ipAddress: "8.8.8.8", countryName: "United States" } })).toMatchObject({ ip: "8.8.8.8", country: "United States", ports: [] }));
  test("rejects an unrelated shape", () => expect(parseIp({ hello: 1 })).toBeNull());
});

describe("parseBreach", () => {
  test("reads rows, total and per-source status", async () => {
    const breach = parseBreach(await fixture("breach"))!;
    expect(breach.total).toBe(1826);
    expect(breach.rows[0]).toEqual({ email: "test@example.com", password: "redacted-password-1", domain: "example.com", source: "My OSINT API" });
    expect(breach.sources).toEqual([{ name: "b1", status: "completed", count: 1000 }, { name: "b2", status: "completed", count: 826 }]);
  });
  test("rejects an unrelated shape", () => expect(parseBreach({ rows: [] })).toBeNull());
});

describe("parseVin", () => {
  test("summarizes the recorded decode", async () => {
    expect(parseVin(await fixture("vin"))).toMatchObject({
      vin: "1HGCM82633A004352",
      title: "2003 HONDA Accord EX-V6",
      decodedClean: true,
      facts: expect.arrayContaining([["Body", "Coupe"], ["Engine", "6-cylinder V-Shaped, 240 hp, 3.0 L"], ["Built in", "MARYSVILLE, OHIO, UNITED STATES (USA)"]]),
    });
  });
  test("leaves out empty facts", () => expect(parseVin({ VIN: "X", Make: "FORD", ErrorCode: "1" })).toMatchObject({ title: "FORD", decodedClean: false, facts: [] }));
});

describe("parseDns", () => {
  test("lists host to address pairs without the metadata", async () => {
    expect(parseDns(await fixture("dns_resolver"))).toEqual([{ host: "example.com", address: "172.66.147.243" }]);
  });
});

describe("parseFootprint", () => {
  test("lists found accounts by category with readable details", async () => {
    const report = parseFootprint(await fixture("footprint_done"))!;
    expect(report).toMatchObject({ checked: 2550, total: 2550, found: 3 });
    expect(report.accounts.map((a) => [a.site, a.category, a.url])).toEqual([
      ["Arduino", "dev", "https://forum.arduino.cc/u/torvalds"],
      ["Bitbucket", "dev", "https://bitbucket.org/torvalds/"],
      ["Codecademy", "dev", "https://www.codecademy.com/profiles/torvalds"],
    ]);
    expect(report.accounts[2]?.details).toEqual([["is_private", "false"]]);
  });
  test("leaves out sites where the name is free", () => {
    const report = parseFootprint({ results: [{ name: "A", taken: false }, { name: "B", taken: true, category: "x" }], stats: {} })!;
    expect(report.accounts.map((a) => a.site)).toEqual(["B"]);
  });
  test("keeps nested details out of the inline summary", () => {
    const report = parseFootprint({ results: [{ name: "Stack Overflow", taken: true, ExtraData: { location: "france", media: { avatar: "https://x" }, tags: ["a"] } }], stats: {} })!;
    expect(report.accounts[0]?.details).toEqual([["location", "france"]]);
  });
  test("a running job has no accounts yet", async () => expect(parseFootprint(await fixture("footprint_running"))?.accounts).toEqual([]));
});

describe("parseBreach with the deep search answer", () => {
  test("reads the completed job", async () => {
    const report = parseBreach(await fixture("breach_search_completed"))!;
    expect(report.total).toBe(2799);
    expect(report.sources.map((s) => s.status)).toEqual(["completed", "completed", "completed", "completed"]);
    expect(report.rows[2]).toMatchObject({ username: "placeholder-user", ip: "192.0.2.10", country: "Placeholder" });
  });
});
