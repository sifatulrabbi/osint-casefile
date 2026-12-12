import { detect, type Candidate } from "../search/detect";

export type Resolved = { ok: true; target: Candidate; alternatives: Candidate[] } | { ok: false; suggestions: Candidate[] };

export function resolveTarget(kind: string, value: string): Resolved {
  const candidates = detect(value);
  const target = candidates.find((c) => c.kind === kind);
  if (!target) return { ok: false, suggestions: candidates };
  return { ok: true, target, alternatives: candidates.filter((c) => c !== target) };
}
