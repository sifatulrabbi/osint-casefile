import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, screen, within } from "@testing-library/react";
import emailOsint from "../api/fixtures/email_osint.json";
import { CATALOG } from "../api/endpoints";
import { lookupEntry } from "../history/store";
import { planLookups } from "../search/plan";
import { freshHistory, openApp, savedDeepSearch } from "./testing";

afterEach(cleanup);

describe("likely identity on an email page", () => {
  test("pulls who the email belongs to from its domain's deep search and its own lookups, as evidence", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    const ben = { kind: "email", value: "ben@example.com" } as const;
    const lookup = planLookups(ben, CATALOG).find((l) => l.endpointId === "email_osint")!;
    await store.save(lookupEntry(ben, { lookup, params: { ...lookup.params, purpose: "Due diligence" } }, emailOsint, 2));
    const { requested } = openApp("/target/email/ben%40example.com", store);
    const box = await screen.findByRole("region", { name: "Likely identity" });
    expect(await within(box).findByText("Ben Okafor")).toBeDefined();
    expect(within(box).getByText("Co-Founder & CTO")).toBeDefined();
    expect(within(box).getAllByText("Deep breach search").length).toBeGreaterThan(0);
    expect(within(box).getByText("autods.com, github.com")).toBeDefined();
    expect(within(box).getByText("Peopledatalabs.com: 2015-01")).toBeDefined();
    expect(within(box).getByText(/not proof of who owns it/)).toBeDefined();
    expect(requested).toEqual([]);
  });

  test("stays out of the way when nothing names the owner yet", async () => {
    openApp("/target/email/ben%40example.com", freshHistory());
    await screen.findByRole("form", { name: "Lookups for this target" });
    expect(screen.queryByRole("region", { name: "Likely identity" })).toBeNull();
  });

  test("finds the email in any searched domain, not only its own, since people often use a sister domain", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch(undefined, { breach_data: [{ email: "ben@okafor.dev", name: "Ben Okafor", source_db: "Example Co CRM" }] }));
    openApp("/target/email/ben%40okafor.dev", store);
    const box = await screen.findByRole("region", { name: "Likely identity" });
    expect(within(box).getByText("Ben Okafor")).toBeDefined();
  });
});
