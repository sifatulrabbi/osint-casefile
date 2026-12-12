import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import emailOsint from "../api/fixtures/email_osint.json";
import { CATALOG } from "../api/endpoints";
import { lookupEntry } from "../history/store";
import { planLookups } from "../search/plan";
import { freshHistory, openApp, savedDeepSearch } from "./testing";

afterEach(cleanup);

describe("people at a domain", () => {
  test("lists the people found in the domain's saved results, without spending anything", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    const { requested } = openApp("/target/domain/example.com", store);
    const people = await screen.findByRole("region", { name: "People at example.com" });
    const rows = within(people).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual(["Ana Ruiz", "Ben Okafor", "cara.login.000003"]);
    const ben = rows[1]!;
    expect(within(ben).getByRole("link", { name: "ben@example.com" }).getAttribute("href")).toBe("/target/email/ben%40example.com");
    expect(within(ben).getByText("Co-Founder & CTO, Example Co")).toBeDefined();
    expect(within(ben).getByRole("link", { name: "linkedin.com/in/ben-okafor-000002" }).getAttribute("href")).toBe("https://www.linkedin.com/in/ben-okafor-000002");
    expect(within(rows[2]!).getByText("password exposed")).toBeDefined();
    expect(within(people).getByText("Other mentions (2)")).toBeDefined();
    expect(people.textContent).not.toContain("redacted-password");
    expect(requested).toEqual([]);
  });

  test("waits for saved results before saying the deep search hasn't run", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    let release = () => {};
    const loaded = new Promise<void>((resolve) => (release = resolve));
    const slowStore = { ...store, forTarget: async (target: Parameters<typeof store.forTarget>[0]) => (await loaded, store.forTarget(target)) };
    openApp("/target/domain/example.com", slowStore);
    await screen.findByRole("heading", { name: "example.com" });
    expect(screen.queryByText(/Run the deep breach search/)).toBeNull();
    release();
    const people = await screen.findByRole("region", { name: "People at example.com" });
    expect(within(people).getAllByRole("row").length).toBe(4);
  });

  test("tells you the deep search is where people come from when it hasn't run", async () => {
    openApp("/target/domain/example.com", freshHistory());
    const people = await screen.findByRole("region", { name: "People at example.com" });
    expect(within(people).getByText(/Run the deep breach search/)).toBeDefined();
  });

  test("looks up the people you pick without leaving the page, and saves what comes back", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    const answers = { "/v1/email-osint": emailOsint, "/v1/breach": { breach_data: [], results_count: 0 }, "/v1/database-search": { results: [], results_count: 0 } };
    const { requested } = openApp("/target/domain/example.com", store, answers);
    const people = await screen.findByRole("region", { name: "People at example.com" });
    expect(within(people).queryByRole("checkbox", { name: "Select cara.login.000003" })).toBeNull();
    fireEvent.click(within(people).getByRole("checkbox", { name: "Select Ana Ruiz" }));
    fireEvent.click(within(people).getByRole("checkbox", { name: "Select Ben Okafor" }));
    fireEvent.click(within(people).getByRole("button", { name: "Look up 2 people (6 lookups)" }));
    expect(within(people).getByRole("alert").textContent).toBe("Fill in Purpose to run the email lookups.");
    expect(requested).toEqual([]);

    fireEvent.change(within(people).getByLabelText("Purpose"), { target: { value: "Due diligence" } });
    fireEvent.click(within(people).getByRole("button", { name: "Look up 2 people (6 lookups)" }));
    const ben = within(people).getByRole("row", { name: "Ben Okafor" });
    expect(await within(ben).findByText("Registered with 2 services, in 1 breach")).toBeDefined();
    expect(screen.getByRole("region", { name: "People at example.com" })).toBeDefined();
    expect(requested.filter((url) => url.includes("ben%40example.com"))).toHaveLength(3);
    expect(requested).toContain("/api/v1/email-osint?query=ana.ruiz%40example.com&purpose=Due+diligence");
    await waitFor(async () => expect(await store.forTarget({ kind: "email", value: "ben@example.com" })).toHaveLength(3));
  });

  test("shows what a person's earlier email lookup found", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    const ben = { kind: "email", value: "ben@example.com" } as const;
    const lookup = planLookups(ben, CATALOG).find((l) => l.endpointId === "email_osint")!;
    await store.save(lookupEntry(ben, { lookup, params: { ...lookup.params, purpose: "Due diligence" } }, emailOsint, 2));
    const { requested } = openApp("/target/domain/example.com", store);
    const row = await screen.findByRole("row", { name: "Ben Okafor" });
    expect(await within(row).findByText("Registered with 2 services, in 1 breach")).toBeDefined();
    expect(requested).toEqual([]);
  });
});
