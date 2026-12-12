import type { LeadSource } from "./leads";
import { profileFromRecord, recordsOf, type LeakRecord } from "./profile";

export type Person = {
  label: string;
  emails: string[];
  usernames: string[];
  names: string[];
  titles: string[];
  companies: string[];
  locations: string[];
  links: string[];
  sources: string[];
  records: number;
  passwordExposed: boolean;
};

export type Mention = { source: string; text: string };

const QUIET_KEYS = new Set(["domain", "_domain", "source_db", "_kind"]);
const add = (list: string[], values: Array<string | undefined>) => {
  for (const value of values) if (value && !list.some((v) => v.toLowerCase() === value.toLowerCase())) list.push(value);
};

function mentionText(record: LeakRecord, passwordExposed: boolean): string {
  const parts = Object.entries(record)
    .filter(([key, value]) => !QUIET_KEYS.has(key) && !/pass/i.test(key) && typeof value === "string" && value.trim())
    .map(([key, value]) => `${key.replace(/^_+/, "").replace(/_/g, " ")} ${value}`);
  if (passwordExposed) parts.push("password exposed");
  return parts.join(", ");
}

export function collectPeople(sources: LeadSource[]): { people: Person[]; mentions: Mention[] } {
  const seen = new Set<string>();
  const byId = new Map<string, Person>();
  const people: Person[] = [];
  const mentions: Mention[] = [];

  for (const source of sources) {
    for (const record of recordsOf(source.endpointId, source.data)) {
      const fingerprint = JSON.stringify(record);
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);
      const profile = profileFromRecord(record, source.title);
      const ids = profile.emails.length
        ? profile.emails.map((e) => `e:${e}`)
        : profile.name
          ? [`n:${profile.name.toLowerCase()}`]
          : profile.usernames.map((u) => `u:${u.toLowerCase()}`);
      if (!ids.length) {
        mentions.push({ source: profile.source, text: mentionText(record, profile.passwordExposed) });
        continue;
      }
      let person = ids.map((id) => byId.get(id)).find(Boolean);
      if (!person) {
        person = { label: "", emails: [], usernames: [], names: [], titles: [], companies: [], locations: [], links: [], sources: [], records: 0, passwordExposed: false };
        people.push(person);
      }
      for (const id of ids) byId.set(id, person);
      add(person.emails, profile.emails);
      add(person.usernames, profile.usernames);
      add(person.names, [profile.name]);
      add(person.titles, [profile.title]);
      add(person.companies, [profile.company]);
      add(person.locations, [profile.location]);
      add(person.links, profile.links);
      add(person.sources, [profile.source]);
      person.records++;
      person.passwordExposed ||= profile.passwordExposed;
      person.label = person.names[0] ?? person.emails[0] ?? person.usernames[0]!;
    }
  }

  const named = (p: Person) => (p.names.length ? 0 : 1);
  people.sort((a, b) => named(a) - named(b) || b.records - a.records || a.label.localeCompare(b.label));
  return { people, mentions };
}
