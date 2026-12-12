import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CardFor } from "./cards";

afterEach(cleanup);

const answer = { results_count: 1, breach_data: [{ email: "a@example.com", password: "hunter2-placeholder", source_db: "0000_EXAMPLE" }] };

describe("BreachCard", () => {
  test("keeps passwords out of the page until asked, hover titles included", () => {
    const { container } = render(<CardFor endpointId="breach_search" data={answer} />);
    expect(container.innerHTML).not.toContain("hunter2-placeholder");
    fireEvent.click(screen.getByLabelText("Show passwords"));
    expect(screen.getByText("hunter2-placeholder")).toBeDefined();
  });
});
