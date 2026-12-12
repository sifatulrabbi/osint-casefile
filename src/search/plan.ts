import type { EndpointSpec } from "../api/endpoints";
import type { JobKind } from "../jobs/definitions";
import type { Candidate, Kind } from "./detect";

export type PlannedLookup = {
  key: string;
  endpointId: string;
  path: string;
  title: string;
  params: Record<string, string>;
  defaultOn: boolean;
  needsPurpose: boolean;
  job?: JobKind;
};

type Rule = { endpointId: string; params: (value: string) => Record<string, string>; defaultOn?: boolean };

const q = (type?: string) => (value: string): Record<string, string> => (type ? { query: value, type } : { query: value });
const user = (value: string) => ({ username: value });
const link = (value: string) => ({ link: value });

const RULES: Record<Kind, Rule[]> = {
  email: [
    { endpointId: "email_osint", params: q() },
    { endpointId: "breach", params: q("email") },
    { endpointId: "database_search", params: q("email") },
    { endpointId: "minecraft", params: q("email"), defaultOn: false },
    { endpointId: "breach_search", params: q("email"), defaultOn: false },
    { endpointId: "footprint_create", params: q("email"), defaultOn: false },
  ],
  phone: [
    { endpointId: "phone_osint", params: q() },
    { endpointId: "breach", params: q("phone") },
    { endpointId: "breach_search", params: q("phone"), defaultOn: false },
  ],
  ip: [
    { endpointId: "ip", params: q() },
    { endpointId: "breach", params: q("ip") },
    { endpointId: "minecraft", params: q("ip"), defaultOn: false },
    { endpointId: "breach_search", params: q("ip"), defaultOn: false },
  ],
  domain: [
    { endpointId: "dns_resolver", params: q() },
    { endpointId: "breach", params: q("domain") },
    { endpointId: "database_search", params: q("domain") },
    { endpointId: "breach_search", params: q("domain"), defaultOn: false },
  ],
  vin: [{ endpointId: "vin", params: (value) => ({ type: "decode", query: value }) }],
  hash: [
    { endpointId: "breach", params: q("hash") },
    { endpointId: "breach_search", params: q("hash"), defaultOn: false },
  ],
  tiktok_link: [{ endpointId: "tiktok_resolver", params: link }],
  instagram_link: [{ endpointId: "instagram_resolver", params: link }],
  discord_id: [
    { endpointId: "discord", params: q() },
    { endpointId: "discord_to_roblox", params: q() },
  ],
  username: [
    { endpointId: "breach", params: q("username") },
    { endpointId: "github", params: user },
    { endpointId: "reddit", params: user },
    { endpointId: "twitter", params: q() },
    { endpointId: "twitch", params: user },
    { endpointId: "steam", params: user },
    { endpointId: "xbox", params: user },
    { endpointId: "chess", params: q() },
    { endpointId: "minecraft_profile", params: user },
    { endpointId: "roblox", params: q(), defaultOn: false },
    { endpointId: "discord", params: q(), defaultOn: false },
    { endpointId: "gta_players", params: q("name"), defaultOn: false },
    { endpointId: "breach_search", params: q("username"), defaultOn: false },
    { endpointId: "footprint_create", params: q("username"), defaultOn: false },
  ],
  name: [
    { endpointId: "breach", params: q("name") },
    { endpointId: "breach_search", params: q("name"), defaultOn: false },
  ],
};

export function planLookups(candidate: Candidate, available: EndpointSpec[]): PlannedLookup[] {
  const byId = new Map(available.map((spec) => [spec.id, spec]));
  return RULES[candidate.kind].flatMap((rule) => {
    const spec = byId.get(rule.endpointId);
    if (!spec) return [];
    const params = rule.params(candidate.value);
    return [{
      key: `${spec.id}:${JSON.stringify(params)}`,
      endpointId: spec.id,
      path: spec.path,
      title: spec.title,
      params,
      defaultOn: rule.defaultOn ?? true,
      needsPurpose: spec.params.some((p) => p.name === "purpose"),
      ...(spec.job ? { job: spec.job } : {}),
    }];
  });
}

export function readyParams(lookup: PlannedLookup, purpose: string): Record<string, string> | null {
  if (!lookup.needsPurpose) return lookup.params;
  const trimmed = purpose.trim();
  return trimmed ? { ...lookup.params, purpose: trimmed } : null;
}

export type RunItem = { lookup: PlannedLookup; params: Record<string, string> };
