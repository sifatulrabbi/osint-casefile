import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import breachCreate from "../api/fixtures/breach_search_create.json";
import breachCompleted from "../api/fixtures/breach_search_completed.json";
import { LookupsPage } from "./LookupsPage";
import { TestProviders } from "./testing";

afterEach(cleanup);

function renderPage(allowed: string[], answers: Record<string, unknown> = {}) {
  const requested: string[] = [];
  const fetchFn = async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    requested.push(_init?.method === "POST" ? `POST ${url} ${_init.body}` : url);
    if (url === "/api/v1/endpoints") return Response.json({ endpoints: allowed.map((name) => ({ name })) });
    const path = url.replace(/^\/api/, "").split("?")[0]!;
    return Response.json(answers[path] ?? {});
  };
  render(
    <TestProviders fetchFn={fetchFn}>
      <LookupsPage />
    </TestProviders>,
  );
  return { requested };
}

describe("LookupsPage", () => {
  test("lists only endpoints the key may use", async () => {
    renderPage(["ip", "github"]);
    expect(await screen.findByRole("button", { name: "IP address" })).toBeDefined();
    expect(screen.getByRole("button", { name: "GitHub" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Reddit" })).toBeNull();
  });

  test("runs the chosen lookup and shows the answer", async () => {
    const { requested } = renderPage(["ip", "github"], { "/v1/github-lookup": { login: "torvalds" } });
    fireEvent.click(await screen.findByRole("button", { name: "GitHub" }));
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "torvalds" } });
    fireEvent.click(screen.getByRole("button", { name: "Run GitHub lookup" }));
    expect(await screen.findByText('"torvalds"')).toBeDefined();
    expect(requested).toContain("/api/v1/github-lookup?username=torvalds");
  });

  test("names missing fields without calling the API", async () => {
    const { requested } = renderPage(["ip"]);
    fireEvent.click(await screen.findByRole("button", { name: "Run IP address lookup" }));
    expect((await screen.findByRole("alert")).textContent).toContain("IP address");
    expect(requested).toEqual(["/api/v1/endpoints"]);
  });

  test("starts a background job instead of a lookup and follows it", async () => {
    const { requested } = renderPage(["breach_search"], { "/v1/breach/search": breachCreate, "/v1/breach/search/job_fixture": breachCompleted });
    fireEvent.click(await screen.findByRole("button", { name: "Deep breach search" }));
    fireEvent.change(screen.getByLabelText("Search for"), { target: { value: "placeholder-user" } });
    fireEvent.change(screen.getByLabelText(/^Type/), { target: { value: "username" } });
    fireEvent.click(screen.getByRole("button", { name: "Run Deep breach search lookup" }));
    const job = await screen.findByRole("article", { name: "Deep breach search for placeholder-user" });
    expect(await within(job).findByText(/^Done in/)).toBeDefined();
    expect(requested).toContain('POST /api/v1/breach/search {"query":"placeholder-user","type":"username"}');
    expect(requested).toContain("/api/v1/breach/search/job_fixture");
  });
});
