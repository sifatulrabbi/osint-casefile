import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, screen, within } from "@testing-library/react";
import stealer from "../api/fixtures/database_search_domain.json";
import { CATALOG } from "../api/endpoints";
import { lookupEntry } from "../history/store";
import { planLookups } from "../search/plan";
import { freshHistory, openApp, savedDeepSearch } from "./testing";

afterEach(cleanup);

const domain = { kind: "domain", value: "example.com" } as const;
const saveLookup = (endpointId: string, data: unknown) => {
  const lookup = planLookups(domain, CATALOG).find((l) => l.endpointId === endpointId)!;
  return lookupEntry(domain, { lookup, params: lookup.params }, data, 3);
};

describe("results on a target page", () => {
  test("fold to a one-line summary when there are several", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    await store.save(saveLookup("database_search", stealer));
    await store.save(saveLookup("dns_resolver", { records: [] }));
    openApp("/target/domain/example.com", store);
    const results = await screen.findByRole("region", { name: "Results" });
    const deep = await within(results).findByRole("article", { name: "Deep breach search for example.com" });
    expect(within(deep).getByText("8 records from 4 sources")).toBeDefined();
    expect(deep.querySelector("details")?.open).toBe(false);
    const stealerLogs = await within(results).findByRole("article", { name: /stealer/i });
    expect(await within(stealerLogs).findByText("1 record")).toBeDefined();
    const dns = await within(results).findByRole("article", { name: /DNS/i });
    expect(await within(dns).findByText("Answer received")).toBeDefined();
  });

  test("stay open when there is only one", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    openApp("/target/domain/example.com", store);
    const deep = await screen.findByRole("article", { name: "Deep breach search for example.com" });
    expect(deep.querySelector("details")?.open).toBe(true);
  });
});
