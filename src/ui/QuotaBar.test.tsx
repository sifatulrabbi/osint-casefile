import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createApiClient } from "../api/client";
import { ApiClientProvider } from "./ApiClientContext";
import { QuotaBar } from "./QuotaBar";
import me from "../api/fixtures/me.json";

afterEach(cleanup);

function renderWithApi(status: number, body: unknown) {
  const client = createApiClient((async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ApiClientProvider client={client}>
        <QuotaBar />
      </ApiClientProvider>
    </QueryClientProvider>,
  );
}

describe("QuotaBar", () => {
  test("shows usage, reset time and rate limit for a working key", async () => {
    renderWithApi(200, me);
    expect(await screen.findByText("0 lookups today, no daily cap")).toBeDefined();
    expect(screen.getByText("internal-test")).toBeDefined();
    expect(screen.getByText("19h 12m")).toBeDefined();
    expect(screen.getByText("1 per second")).toBeDefined();
  });

  test("tells you to fix the key when the API rejects it", async () => {
    renderWithApi(403, { error: "invalid_api_key", message: "Key unknown or disabled", request_id: "req_x" });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Key unknown or disabled");
    expect(alert.textContent).toContain("Check OSINT_API_KEY in .env");
  });
});
