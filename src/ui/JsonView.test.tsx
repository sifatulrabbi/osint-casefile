import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { JsonView, safeHref } from "./JsonView";

afterEach(cleanup);

describe("safeHref", () => {
  test("allows http and https", () => {
    expect(safeHref("https://github.com/torvalds")).toBe("https://github.com/torvalds");
    expect(safeHref("http://example.com")).toBe("http://example.com/");
  });
  test("rejects every other scheme and plain text", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,<script>")).toBeNull();
    expect(safeHref(" JaVaScRiPt:alert(1)")).toBeNull();
    expect(safeHref("torvalds")).toBeNull();
  });
});

describe("JsonView", () => {
  test("renders hostile strings as text, never as markup", () => {
    const { container } = render(<JsonView value={{ bio: '<img src=x onerror="alert(1)">' }} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText('"<img src=x onerror="alert(1)">"')).toBeDefined();
  });

  test("links only safe URLs, opening them without a referrer", () => {
    const { container } = render(<JsonView value={{ site: "https://example.com/a", evil: "javascript:alert(1)" }} />);
    const links = [...container.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["https://example.com/a"]);
    expect(links[0]?.getAttribute("rel")).toBe("noreferrer noopener");
  });

  test("shows keys, nested values and empty containers", () => {
    render(<JsonView value={{ profile: { login: "torvalds", followers: 250000, hireable: null, repos: [] } }} />);
    expect(screen.getByText("login")).toBeDefined();
    expect(screen.getByText('"torvalds"')).toBeDefined();
    expect(screen.getByText("250000")).toBeDefined();
    expect(screen.getByText("null")).toBeDefined();
    expect(screen.getByText("[]")).toBeDefined();
  });
});

describe("JsonView with recorded API answers", () => {
  const fixtures = ["github", "ip", "dns_resolver", "vin", "breach"] as const;
  for (const name of fixtures) {
    test(`renders the ${name} answer`, async () => {
      const value = await Bun.file(`${import.meta.dir}/../api/fixtures/${name}.json`).json();
      const { container } = render(<JsonView value={value} />);
      expect(container.textContent?.length).toBeGreaterThan(0);
    });
  }

  test("links the GitHub profile URL", async () => {
    const value = await Bun.file(`${import.meta.dir}/../api/fixtures/github.json`).json();
    const { container } = render(<JsonView value={value} />);
    expect([...container.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toContain("https://github.com/torvalds");
  });
});
