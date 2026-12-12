import { describe, expect, test } from "bun:test";
import { availableEndpoints, buildParams, CATALOG, findEndpoint } from "./endpoints";
import recorded from "./fixtures/endpoints.json";

describe("CATALOG", () => {
  test("every entry matches a real endpoint name and path", () => {
    const real = new Map(recorded.endpoints.map((e) => [e.name, e.path]));
    for (const spec of CATALOG) expect([spec.id, real.get(spec.id)]).toEqual([spec.id, spec.path]);
  });

  test("leaves out job polling and the machine viewer", () => {
    const ids = CATALOG.map((s) => s.id);
    for (const excluded of ["breach_search_poll", "footprint_poll", "machine_viewer_search", "machine_info", "file_download"]) {
      expect(ids).not.toContain(excluded);
    }
    expect(ids).toContain("database_search");
  });

  test("marks the two background jobs and nothing else", () => {
    expect(CATALOG.filter((s) => s.job).map((s) => [s.id, s.job])).toEqual([
      ["breach_search", "breach_search"],
      ["footprint_create", "footprint"],
    ]);
  });
});

describe("availableEndpoints", () => {
  test("keeps only what the key may use", () => {
    expect(availableEndpoints(["ip", "github", "unknown_thing"]).map((s) => s.id)).toEqual(["ip", "github"]);
  });
});

describe("buildParams", () => {
  const vin = findEndpoint("vin")!;

  test("drops empty optional values and turns checkboxes into true", () => {
    expect(buildParams(vin, { type: "decode", query: "1HGCM82633A004352", model_year: " ", extended: true })).toEqual({
      ok: true,
      params: { type: "decode", query: "1HGCM82633A004352", extended: "true" },
    });
  });

  test("trims values", () => {
    expect(buildParams(findEndpoint("ip")!, { query: "  1.1.1.1 " })).toEqual({ ok: true, params: { query: "1.1.1.1" } });
  });

  test("reports missing required fields by label", () => {
    expect(buildParams(findEndpoint("email_osint")!, { query: "a@b.co" })).toEqual({ ok: false, missing: ["Purpose"] });
  });
});
