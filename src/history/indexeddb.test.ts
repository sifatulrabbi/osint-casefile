import { describe, expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import type { Candidate } from "../search/detect";
import { indexedDbHistory } from "./indexeddb";
import { entryId, type HistoryEntry } from "./store";

const torvalds: Candidate = { kind: "username", value: "torvalds" };
const domain: Candidate = { kind: "domain", value: "example.com" };

function entry(target: Candidate, endpointId: string, savedAt: number, data: unknown = { from: endpointId }): HistoryEntry {
  const params = { query: target.value };
  return {
    id: entryId(target, endpointId, params),
    target,
    title: endpointId,
    params,
    source: { type: "job", kind: "footprint" },
    savedAt,
    data,
  };
}

const fresh = () => indexedDbHistory(new IDBFactory());

describe("indexedDbHistory", () => {
  test("keeps each target's results in the order they were saved", async () => {
    const history = fresh();
    await history.save(entry(torvalds, "reddit", 2));
    await history.save(entry(domain, "dns", 3));
    await history.save(entry(torvalds, "github", 1));
    expect((await history.forTarget(torvalds)).map((e) => e.title)).toEqual(["github", "reddit"]);
  });

  test("saving the same lookup again replaces it instead of adding a second copy", async () => {
    const history = fresh();
    await history.save(entry(torvalds, "github", 1, { v: 1 }));
    await history.save(entry(torvalds, "github", 5, { v: 2 }));
    expect((await history.forTarget(torvalds)).map((e) => e.data)).toEqual([{ v: 2 }]);
    expect(await history.targets()).toEqual([{ target: torvalds, results: 1, lastSavedAt: 5 }]);
  });

  test("lists targets newest first with how many results each has", async () => {
    const history = fresh();
    await history.save(entry(torvalds, "github", 1));
    await history.save(entry(torvalds, "reddit", 2));
    await history.save(entry(domain, "dns", 3));
    expect(await history.targets()).toEqual([
      { target: domain, results: 1, lastSavedAt: 3 },
      { target: torvalds, results: 2, lastSavedAt: 2 },
    ]);
  });

  test("deleting a target removes only its results", async () => {
    const history = fresh();
    await history.save(entry(torvalds, "github", 1));
    await history.save(entry(domain, "dns", 2));
    await history.removeTarget(torvalds);
    expect(await history.forTarget(torvalds)).toEqual([]);
    expect((await history.targets()).map((t) => t.target)).toEqual([domain]);
    await history.clear();
    expect(await history.targets()).toEqual([]);
    expect(await history.forTarget(domain)).toEqual([]);
  });

  test("survives reopening the database", async () => {
    const factory = new IDBFactory();
    await indexedDbHistory(factory).save(entry(torvalds, "github", 1));
    expect((await indexedDbHistory(factory).forTarget(torvalds)).map((e) => e.title)).toEqual(["github"]);
  });
});
