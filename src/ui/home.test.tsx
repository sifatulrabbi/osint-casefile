import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "../App";
import { freshHistory, openApp, savedDeepSearch, TestProviders } from "./testing";

afterEach(cleanup);

const type = (value: string) => fireEvent.change(screen.getByLabelText("Who or what are you looking into?"), { target: { value } });

describe("home", () => {
  test("Quick look runs the usual lookups and Go deep runs every one, background jobs included", async () => {
    const { requested } = openApp("/", freshHistory(), {}, ["github", "reddit", "roblox", "footprint_create"]);
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("torvalds");
    expect(screen.getByRole("button", { name: "Quick look (2 lookups)" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Go deep (4 lookups)" }));
    expect(await screen.findByRole("heading", { name: "torvalds" })).toBeDefined();
    expect(requested).toContain("/api/v1/roblox?query=torvalds");
    expect(requested).toContain("/api/v1/footprint/create-task?query=torvalds&type=username");
  });

  test("asks for the purpose up front when a quick look at an email needs it", async () => {
    const { requested } = openApp("/", freshHistory(), {}, ["email_osint", "breach"]);
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("jane@example.com");
    expect(screen.getByLabelText("Purpose")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Quick look (2 lookups)" }));
    expect(screen.getByRole("alert").textContent).toContain("Fill in Purpose");
    expect(requested).toEqual([]);
  });

  test("lists recent targets so you can go back to them", async () => {
    const store = freshHistory();
    await store.save(savedDeepSearch());
    openApp("/", store);
    const recent = await screen.findByRole("region", { name: "Recent" });
    expect((await within(recent).findByRole("link", { name: "example.com" })).getAttribute("href")).toBe("/target/domain/example.com");
    expect(within(recent).getByRole("link", { name: "All history" }).getAttribute("href")).toBe("/history");
  });

  test("keeps the main menu to Search, with the rest under Advanced", async () => {
    render(
      <TestProviders fetchFn={async () => Response.json({ endpoints: [] })}>
        <App />
      </TestProviders>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Search" })).toBeDefined();
    const advanced = within(nav).getByText("Advanced").closest("details")!;
    expect(within(advanced).getAllByRole("link").map((l) => l.textContent)).toEqual(["All lookups", "Jobs", "History"]);
  });
});
