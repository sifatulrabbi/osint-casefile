import { describe, expect, test } from "bun:test";
import { apiProxy, API_ORIGIN } from "./apiProxy";

describe("apiProxy", () => {
  test("forwards /api to the OSINT API origin with the key injected", () => {
    const route = apiProxy("wl_test_key")["/api"];
    expect(route?.target).toBe(API_ORIGIN);
    expect(route?.changeOrigin).toBe(true);
    expect(route?.headers).toEqual({ "X-API-KEY": "wl_test_key" });
  });

  test("strips the /api prefix so /api/v1/me reaches /v1/me", () => {
    const rewrite = apiProxy("k")["/api"]?.rewrite;
    expect(rewrite?.("/api/v1/me")).toBe("/v1/me");
    expect(rewrite?.("/api/v1/breach?query=a")).toBe("/v1/breach?query=a");
  });

  test("refuses to start without a key", () => {
    expect(() => apiProxy(undefined)).toThrow(/OSINT_API_KEY/);
    expect(() => apiProxy("  ")).toThrow(/OSINT_API_KEY/);
  });
});
