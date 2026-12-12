import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import github from "../api/fixtures/github.json";
import footprintCreate from "../api/fixtures/footprint_create.json";
import footprintDone from "../api/fixtures/footprint_done.json";
import { AppRoutes } from "../App";
import { lookupEntry, type HistoryStore } from "../history/store";
import type { PlannedLookup } from "../search/plan";
import { freshHistory, TestProviders } from "./testing";

afterEach(cleanup);

const ALLOWED = ["github", "reddit", "footprint_create"];
const ANSWERS: Record<string, unknown> = {
  "/v1/github-lookup": github,
  "/v1/footprint/create-task": footprintCreate,
  "/v1/footprint/get-task": footprintDone,
};

function open(historyStore: HistoryStore, path: string) {
  const requested: string[] = [];
  const fetchFn = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/v1/endpoints") return Response.json({ endpoints: ALLOWED.map((name) => ({ name })) });
    requested.push(url);
    const answer = ANSWERS[url.replace(/^\/api/, "").split("?")[0]!];
    return answer ? Response.json(answer) : Response.json({ error: "not_found", message: "Nothing found for this target." }, { status: 404 });
  };
  render(
    <TestProviders fetchFn={fetchFn} path={path} historyStore={historyStore}>
      <AppRoutes />
    </TestProviders>,
  );
  return { requested };
}

async function search(value: string, tick: string[] = []) {
  await screen.findByRole("button", { name: "Run 0 lookups" });
  fireEvent.change(screen.getByLabelText("Who or what are you looking into?"), { target: { value } });
  for (const name of tick) fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(name) }));
  fireEvent.click(screen.getByRole("button", { name: /^Run \d+ lookups?$/ }));
}

const torvalds = { kind: "username", value: "torvalds" } as const;
const githubLookup: PlannedLookup = { key: "github", endpointId: "github", path: "/v1/github-lookup", title: "GitHub", params: {}, defaultOn: true, needsPurpose: false };

describe("history", () => {
  test("answers that come back are saved, and reopening the target later spends nothing", async () => {
    const store = freshHistory();
    open(store, "/");
    await search("torvalds");
    await screen.findByRole("article", { name: "GitHub" });
    await waitFor(async () => expect((await store.forTarget(torvalds)).map((e) => e.title)).toEqual(["GitHub"]));
    cleanup();

    const { requested } = open(store, "/target/username/torvalds");
    const card = await screen.findByRole("article", { name: "GitHub" });
    expect(await within(card).findByText("Linus Torvalds")).toBeDefined();
    expect(screen.getByText("1 saved result")).toBeDefined();
    expect((screen.getByRole("checkbox", { name: /GitHub/ }) as HTMLInputElement).checked).toBe(false);
    expect(requested).toEqual([]);
  });

  test("a finished background job is still there after the API has forgotten it", async () => {
    const store = freshHistory();
    open(store, "/");
    await search("torvalds", ["Footprint"]);
    await waitFor(async () => expect((await store.forTarget(torvalds)).map((e) => e.title)).toContain("Footprint"));
    cleanup();

    const { requested } = open(store, "/target/username/torvalds");
    const saved = await screen.findByRole("article", { name: "Footprint for torvalds" });
    expect(within(saved).getByText("Found on 3 sites")).toBeDefined();
    expect(within(saved).getByText(/^Saved /)).toBeDefined();
    expect(requested).toEqual([]);
  });

  test("lists saved targets and deletes one or all of them", async () => {
    const store = freshHistory();
    await store.save(lookupEntry(torvalds, { lookup: githubLookup, params: { username: "torvalds" } }, github, 1));
    await store.save(lookupEntry({ kind: "username", value: "gvanrossum" }, { lookup: githubLookup, params: { username: "gvanrossum" } }, github, 2));
    open(store, "/history");
    expect((await screen.findByRole("link", { name: "torvalds" })).getAttribute("href")).toBe("/target/username/torvalds");
    fireEvent.click(screen.getByRole("button", { name: "Delete torvalds from history" }));
    await waitFor(async () => expect(await store.forTarget(torvalds)).toEqual([]));
    await waitFor(() => expect(screen.queryByRole("link", { name: "torvalds" })).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Delete all history…" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete all history" }));
    expect(await screen.findByText(/Nothing saved yet/)).toBeDefined();
    expect(await store.targets()).toEqual([]);
  });
});
