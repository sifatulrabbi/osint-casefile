import { parseBreach } from "../cards/parse";
import { recordsOf } from "./profile";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (value: unknown) => (Array.isArray(value) ? value : []);

function leakSearch(data: unknown): string | null {
  const report = parseBreach(data);
  if (!report) return null;
  if (report.total === 0) return "No records";
  const records = count(report.total, "record");
  return report.sources.length ? `${records} from ${count(report.sources.length, "source")}` : records;
}

function databaseSearch(data: unknown): string | null {
  if (!data || typeof data !== "object" || !Array.isArray((data as { results?: unknown }).results)) return null;
  const total = recordsOf("database_search", data).length;
  return total ? count(total, "record") : "No records";
}

function emailOsint(data: unknown): string | null {
  const results = data && typeof data === "object" ? (data as { results?: Record<string, unknown> }).results : undefined;
  if (!results || typeof results !== "object") return null;
  const services = list(results.api).length + list(results.register).length;
  const breaches = list(results.breach).length;
  const where = services ? `Registered with ${count(services, "service")}` : "Not registered anywhere checked";
  return `${where}, in ${breaches ? count(breaches, "breach", "breaches") : "no breaches"}`;
}

const SUMMARIES: Record<string, (data: unknown) => string | null> = {
  breach: leakSearch,
  breach_search: leakSearch,
  database_search: databaseSearch,
  email_osint: emailOsint,
};

export function summarize(endpointId: string, data: unknown): string | null {
  return SUMMARIES[endpointId]?.(data) ?? null;
}
