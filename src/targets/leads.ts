import { parseDns } from "../cards/parse";
import { detect, type Candidate, type Kind } from "../search/detect";

export type LeadKind = Extract<Kind, "email" | "username" | "phone" | "ip" | "domain" | "hash">;
export type Lead = { kind: LeadKind; value: string; count: number; foundIn: string[] };
export type LeadSource = { endpointId: string; title: string; data: unknown };

const USERNAME_KEYS = new Set(["username", "login", "handle", "screenname", "nickname", "gamertag", "personaname", "twitterusername", "user"]);
const IP_KEYS = new Set(["ip", "ipstr", "ipaddress", "ipv4", "ipv6", "lastip", "regip", "loginip", "signupip", "registrationip", "lastloginip", "clientip", "remoteip"]);
const DOMAIN_KEYS = new Set(["domain", "domains", "hostname", "hostnames", "website", "blog", "homepage"]);

function hintFor(key: string): LeadKind | null {
  const norm = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (norm.includes("email") || norm === "mail") return "email";
  if (USERNAME_KEYS.has(norm)) return "username";
  if (norm.includes("phone") || norm.includes("mobile") || norm === "msisdn") return "phone";
  if (IP_KEYS.has(norm)) return "ip";
  if (DOMAIN_KEYS.has(norm)) return "domain";
  if (norm.includes("hash")) return "hash";
  return null;
}

const SCOPES: Record<string, (data: unknown) => unknown> = {
  dns_resolver: (data) => ({ ip: (parseDns(data) ?? []).map((r) => r.address) }),
  footprint: (data) => {
    const results = (data as { results?: unknown })?.results;
    return Array.isArray(results) ? results.map((r) => (r as { ExtraData?: unknown })?.ExtraData) : [];
  },
};

function leadFrom(text: string, hint: LeadKind | null): Candidate | null {
  const candidates = detect(text);
  if (hint) {
    const hinted = candidates.find((c) => c.kind === hint);
    if (hinted) return hinted;
  }
  return candidates[0]?.kind === "email" ? candidates[0] : null;
}

function walk(value: unknown, hint: LeadKind | null, found: (lead: Candidate) => void) {
  if (typeof value === "string") {
    const lead = leadFrom(value, hint);
    if (lead) found(lead);
  } else if (Array.isArray(value)) {
    for (const item of value) walk(item, hint, found);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) walk(child, hintFor(key), found);
  }
}

export function collectLeads(target: Candidate, sources: LeadSource[]): Lead[] {
  const leads = new Map<string, Lead>();
  const id = (c: Candidate) => `${c.kind}\u0000${c.value.toLowerCase()}`;
  const targetId = id(target);
  const sourceSize = new Map<string, number>();
  for (const source of sources) {
    const scoped = SCOPES[source.endpointId]?.(source.data) ?? source.data;
    walk(scoped, null, (candidate) => {
      const key = id(candidate);
      if (key === targetId) return;
      const lead = leads.get(key) ?? { kind: candidate.kind as LeadKind, value: candidate.value, count: 0, foundIn: [] };
      lead.count++;
      if (!lead.foundIn.includes(source.title)) lead.foundIn.push(source.title);
      leads.set(key, lead);
      sourceSize.set(source.title, (sourceSize.get(source.title) ?? 0) + 1);
    });
  }
  const focus = (lead: Lead) => Math.min(...lead.foundIn.map((title) => sourceSize.get(title) ?? Infinity));
  return [...leads.values()].sort((a, b) => focus(a) - focus(b) || b.count - a.count || a.value.localeCompare(b.value));
}
