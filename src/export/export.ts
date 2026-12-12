import type { HistoryEntry } from "../history/store";
import type { Candidate } from "../search/detect";

type Cell = string | number | boolean;
type Row = Record<string, Cell>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isRecordList = (v: unknown): v is Record<string, unknown>[] => Array.isArray(v) && v.length > 0 && v.every(isRecord);

function recordsOf(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (!isRecord(data)) return [data];
  const lists = Object.entries(data)
    .filter(([key, value]) => key !== "_meta" && isRecordList(value))
    .map(([, value]) => value as unknown[]);
  return lists.length ? lists.reduce((a, b) => (b.length > a.length ? b : a)) : [data];
}

function flatten(value: unknown, prefix: string, row: Row) {
  if (value === null || value === undefined) return;
  if (isRecord(value)) {
    for (const [key, inner] of Object.entries(value)) if (key !== "_meta") flatten(inner, prefix ? `${prefix}.${key}` : key, row);
    return;
  }
  const column = prefix || "value";
  if (Array.isArray(value)) row[column] = value.some((v) => typeof v === "object" && v !== null) ? JSON.stringify(value) : value.join("; ");
  else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") row[column] = value;
  else row[column] = String(value);
}

const rowsOf = (data: unknown): Row[] =>
  recordsOf(data).map((record) => {
    const row: Row = {};
    flatten(record, "", row);
    return row;
  });

function cell(value: Cell | undefined): string {
  if (value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(rows: Row[]): string {
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) if (!seen.has(key)) seen.add(key), columns.push(key);
  return [columns.map(cell), ...rows.map((row) => columns.map((c) => cell(row[c])))].map((line) => line.join(",")).join("\r\n") + "\r\n";
}

export const lookupCsv = (data: unknown) => toCsv(rowsOf(data));

export const targetCsv = (entries: HistoryEntry[]) => toCsv(entries.flatMap((entry) => rowsOf(entry.data).map((row) => ({ lookup: entry.title, ...row }))));

export const targetJson = (target: Candidate, entries: HistoryEntry[], now: number) =>
  JSON.stringify(
    {
      target,
      exportedAt: new Date(now).toISOString(),
      results: entries.map((e) => ({ lookup: e.title, params: e.params, savedAt: new Date(e.savedAt).toISOString(), data: e.data })),
    },
    null,
    2,
  );

export function exportFileName(target: { kind: string; value: string }, extension: "json" | "csv", lookup?: string) {
  const value = target.value.replace(/[^A-Za-z0-9._@-]+/g, "_").slice(0, 80);
  const suffix = lookup ? `-${lookup.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` : "";
  return `casefile-${target.kind}-${value}${suffix}.${extension}`;
}
