import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import github from "../api/fixtures/github.json";
import footprintCreate from "../api/fixtures/footprint_create.json";
import footprintDone from "../api/fixtures/footprint_done.json";
import { AppRoutes } from "../App";
import { TestProviders } from "./testing";

afterEach(cleanup);

function renderPage(allowed: string[], answers: Record<string, unknown> = {}, path = "/") {
  const requested: string[] = [];
  const fetchFn = async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/v1/endpoints") return Response.json({ endpoints: allowed.map((name) => ({ name })) });
    requested.push(url);
    const path = url.replace(/^\/api/, "").split("?")[0]!;
    if (path in answers) return Response.json(answers[path]);
    return Response.json({ error: "not_found", message: "Nothing found for this target." }, { status: 404 });
  };
  render(
    <TestProviders fetchFn={fetchFn} path={path}>
      <AppRoutes />
    </TestProviders>,
  );
  return { requested };
}

const type = (value: string) => fireEvent.change(screen.getByLabelText("Who or what are you looking into?"), { target: { value } });

describe("SearchPage", () => {
  test("plans the lookups for what was typed and shows the cost", async () => {
    renderPage(["github", "reddit", "roblox", "ip"]);
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("torvalds");
    expect(screen.getByText("Username")).toBeDefined();
    expect((screen.getByLabelText("GitHub") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Roblox to Discord") as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByLabelText("IP address")).toBeNull();
    expect(screen.getByRole("button", { name: "Run 2 lookups" })).toBeDefined();
    fireEvent.click(screen.getByLabelText("Roblox to Discord"));
    expect(screen.getByRole("button", { name: "Run 3 lookups" })).toBeDefined();
  });

  test("runs the ticked lookups and shows a card for each", async () => {
    const { requested } = renderPage(["github", "reddit"], { "/v1/github-lookup": github });
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("torvalds");
    fireEvent.click(screen.getByRole("button", { name: "Run 2 lookups" }));
    const githubCard = await screen.findByRole("article", { name: "GitHub" });
    expect(await within(githubCard).findByText("Linus Torvalds")).toBeDefined();
    const redditCard = screen.getByRole("article", { name: "Reddit" });
    expect(await within(redditCard).findByText("Nothing found for this target.")).toBeDefined();
    expect(requested.sort()).toEqual(["/api/v1/github-lookup?username=torvalds", "/api/v1/reddit?username=torvalds"]);
  });

  test("lets an ambiguous input be searched as something else", async () => {
    renderPage(["phone_osint", "github"]);
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("4155550123");
    expect(screen.getByRole("checkbox", { name: "Phone number" })).toBeDefined();
    expect(screen.queryByLabelText("GitHub")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Username" }));
    expect(screen.getByLabelText("GitHub")).toBeDefined();
  });

  test("asks for a purpose before running the email lookup", async () => {
    const { requested } = renderPage(["email_osint"], { "/v1/email-osint": {} });
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("jane@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Run 1 lookup" }));
    expect(screen.getByRole("alert").textContent).toContain("Fill in Purpose");
    expect(requested).toEqual([]);
    fireEvent.change(screen.getByLabelText("Purpose"), { target: { value: "account recovery" } });
    fireEvent.click(screen.getByRole("button", { name: "Run 1 lookup" }));
    await screen.findByRole("article", { name: "Email" });
    expect(requested).toEqual(["/api/v1/email-osint?query=jane%40example.com&purpose=account+recovery"]);
  });

  test("says what to type when nothing is recognized", async () => {
    const { requested } = renderPage(["github"]);
    await screen.findByRole("button", { name: "Run 0 lookups" });
    fireEvent.click(screen.getByRole("button", { name: "Run 0 lookups" }));
    expect(screen.getByRole("alert").textContent).toContain("Type an email");
    expect(requested).toEqual([]);
  });

  test("starts a ticked background job and shows its results when it finishes", async () => {
    const { requested } = renderPage(["github", "footprint_create"], {
      "/v1/github-lookup": github,
      "/v1/footprint/create-task": footprintCreate,
      "/v1/footprint/get-task": footprintDone,
    });
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("torvalds");
    const footprint = screen.getByRole("checkbox", { name: /Footprint/ }) as HTMLInputElement;
    expect(footprint.checked).toBe(false);
    fireEvent.click(footprint);
    fireEvent.click(screen.getByRole("button", { name: "Run 2 lookups" }));
    const job = await screen.findByRole("article", { name: "Footprint for torvalds" });
    expect(await within(job).findByText("Found on 3 sites")).toBeDefined();
    expect(within(job).getByRole("link", { name: "Bitbucket" }).getAttribute("href")).toBe("https://bitbucket.org/torvalds/");
    expect(requested).toContain("/api/v1/footprint/create-task?query=torvalds&type=username");
    expect(requested).toContain("/api/v1/footprint/get-task?id=task_fixture");
  });

  test("opens the target page with the results and the leads found in them", async () => {
    const { requested } = renderPage(["github", "reddit"], { "/v1/github-lookup": github, "/v1/reddit": { username: "torvalds", linked: { contact: "linus@example.org" } } });
    await screen.findByRole("button", { name: "Run 0 lookups" });
    type("torvalds");
    fireEvent.click(screen.getByRole("button", { name: "Run 2 lookups" }));
    expect(await screen.findByRole("heading", { name: "torvalds" })).toBeDefined();
    expect((screen.getByRole("checkbox", { name: /Reddit/ }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getAllByText("already run")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Run 0 lookups" })).toBeDefined();
    const leads = screen.getByRole("complementary", { name: "Leads" });
    fireEvent.click(await within(leads).findByRole("link", { name: "linus@example.org" }));
    expect(await screen.findByRole("heading", { name: "linus@example.org" })).toBeDefined();
    expect(screen.getByText("Nothing has run for this target yet. Tick lookups above and run them.")).toBeDefined();
    expect(requested).toHaveLength(2);
  });

  test("a target link that does not fit its kind points to what it could be", async () => {
    renderPage(["github"], {}, "/target/ip/jane");
    expect(screen.getByRole("alert").textContent).toBe("IP address lookups don't accept this value.");
    expect(screen.getByRole("link", { name: "Username" }).getAttribute("href")).toBe("/target/username/jane");
  });
});
