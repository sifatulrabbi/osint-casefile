import type { LeadSource } from "./leads";
import { profileFromRecord, recordsOf, type Profile } from "./profile";

export type Evidence = { value: string; sources: string[] };

export type Identity = {
  names: Evidence[];
  titles: Evidence[];
  companies: Evidence[];
  locations: Evidence[];
  usernames: Evidence[];
  links: Evidence[];
  services: string[];
  breaches: string[];
  passwordExposed: boolean;
};

type EvidenceKey = "names" | "titles" | "companies" | "locations" | "usernames" | "links";

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

function serviceList(data: unknown) {
  const results = data && typeof data === "object" ? (data as { results?: Record<string, unknown> }).results : undefined;
  const entries = (key: string) => list(results?.[key]).filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === "object");
  return {
    services: [...entries("api"), ...entries("register")].map((e) => text(e.website) ?? text(e.name)),
    breaches: entries("breach").flatMap((e) => (list(e.extraData).length ? list(e.extraData).map(text) : [text(e.website) ?? text(e.name)])),
  };
}

export function likelyIdentity(email: string, own: LeadSource[], related: LeadSource[]): Identity {
  const target = email.toLowerCase();
  const found = new Map<EvidenceKey, Evidence[]>();
  const services = new Set<string>();
  const breaches = new Set<string>();
  const seen = new Set<string>();
  let passwordExposed = false;

  const note = (key: EvidenceKey, value: string | undefined, source: string) => {
    if (!value) return;
    const bucket = found.get(key) ?? [];
    found.set(key, bucket);
    const known = bucket.find((e) => e.value.toLowerCase() === value.toLowerCase());
    if (!known) bucket.push({ value, sources: [source] });
    else if (!known.sources.includes(source)) known.sources.push(source);
  };
  const take = (profile: Profile) => {
    note("names", profile.name, profile.source);
    note("titles", profile.title, profile.source);
    note("companies", profile.company, profile.source);
    note("locations", profile.location, profile.source);
    for (const username of profile.usernames) note("usernames", username, profile.source);
    for (const link of profile.links) note("links", link, profile.source);
    passwordExposed ||= profile.passwordExposed;
  };
  const read = (sources: LeadSource[], mustName: boolean) => {
    for (const source of sources) {
      if (source.endpointId === "email_osint") {
        const found = serviceList(source.data);
        for (const s of found.services) if (s) services.add(s);
        for (const b of found.breaches) if (b) breaches.add(b);
        continue;
      }
      for (const record of recordsOf(source.endpointId, source.data)) {
        const fingerprint = JSON.stringify(record);
        if (seen.has(fingerprint)) continue;
        const profile = profileFromRecord(record, source.title);
        if (mustName && !profile.emails.includes(target)) continue;
        seen.add(fingerprint);
        take(profile);
      }
    }
  };
  read(own, false);
  read(related, true);

  const ranked = (key: EvidenceKey) => (found.get(key) ?? []).map((e, i) => ({ e, i })).sort((a, b) => b.e.sources.length - a.e.sources.length || a.i - b.i).map(({ e }) => e);
  return {
    names: ranked("names"),
    titles: ranked("titles"),
    companies: ranked("companies"),
    locations: ranked("locations"),
    usernames: ranked("usernames"),
    links: ranked("links"),
    services: [...services],
    breaches: [...breaches],
    passwordExposed,
  };
}
