import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { LeadsPanel } from "./LeadsPanel";

afterEach(cleanup);

describe("LeadsPanel", () => {
  test("each lead link is named by its value, so a list of them reads apart", () => {
    render(
      <MemoryRouter>
        <LeadsPanel leads={[{ kind: "ip", value: "192.0.2.1", count: 2, foundIn: ["Deep breach search"] }]} />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "192.0.2.1" });
    expect(link.getAttribute("href")).toBe("/target/ip/192.0.2.1");
    expect(link.getAttribute("title")).toBeNull();
    expect(screen.getByRole("listitem").getAttribute("title")).toBe("Found in Deep breach search");
  });
});
