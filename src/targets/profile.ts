import { detect } from "../search/detect";

export type LeakRecord = Record<string, unknown>;

export type Profile = {
  emails: string[];
  usernames: string[];
  name?: string;
  title?: string;
  company?: string;
  location?: string;
  links: string[];
  passwordExposed: boolean;
  source: string;
};

const RECORD_LISTS: Record<string, string> = { breach: "breach_data", breach_search: "breach_data", database_search: "results" };

export function recordsOf(endpointId: string, data: unknown): LeakRecord[] {
  const key = RECORD_LISTS[endpointId];
  const list = key && data && typeof data === "object" ? (data as Record<string, unknown>)[key] : undefined;
  return Array.isArray(list) ? list.filter((row): row is LeakRecord => typeof row === "object" && row !== null && !Array.isArray(row)) : [];
}

const norm = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, "");
const NAME_KEYS = ["fullname", "name"];
const FIRST_KEYS = ["firstname", "givenname"];
const LAST_KEYS = ["lastname", "surname", "familyname"];
const TITLE_KEYS = ["jobtitle", "title", "position", "occupation"];
const COMPANY_KEYS = ["thenameofthecompany", "company", "companyname", "organization", "employer"];
const LOCATION_KEYS = ["location", "address"];
const LINK_KEYS = new Set(["link", "url", "linkedin", "linkedinurl", "profileurl", "website", "facebook", "twitter"]);
const USERNAME_KEYS = new Set(["username", "login", "handle", "user", "nickname", "screenname"]);
const SOURCE_KIND_LABELS: Record<string, string> = { stealer_log: "Stealer log" };

function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed && !/^\d+ characters$/.test(trimmed) ? trimmed : undefined;
}

const titleCase = (value: string) => (value === value.toLowerCase() ? value.replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase()) : value);
const isEmail = (value: string) => detect(value)[0]?.kind === "email";
const withScheme = (link: string) => (/^https?:\/\//i.test(link) ? link : `https://${link}`);
const push = (list: string[], value: string) => {
  if (!list.some((v) => v.toLowerCase() === value.toLowerCase())) list.push(value);
};

export function profileFromRecord(record: LeakRecord, fallbackSource: string): Profile {
  const fields = new Map<string, string>();
  for (const [key, value] of Object.entries(record)) {
    const t = text(value);
    if (t) fields.set(norm(key), t);
  }
  const first = (keys: string[]) => keys.map((k) => fields.get(k)).find(Boolean);

  const emails: string[] = [];
  const usernames: string[] = [];
  const links: string[] = [];
  let passwordExposed = false;
  for (const [key, value] of fields) {
    if (key.includes("password") || key === "pass") passwordExposed = true;
    else if (key.includes("email") || key === "mail") {
      if (isEmail(value)) push(emails, value.toLowerCase());
    } else if (USERNAME_KEYS.has(key)) {
      if (isEmail(value)) push(emails, value.toLowerCase());
      else push(usernames, value);
    } else if (LINK_KEYS.has(key)) push(links, withScheme(value));
  }

  const given = first(FIRST_KEYS);
  const family = first(LAST_KEYS);
  const single = first(NAME_KEYS);
  const fullName = given || family ? [given ?? single, family].filter(Boolean).join(" ") : single;
  const city = fields.get("city");
  const country = fields.get("country");
  const location = first(LOCATION_KEYS) ?? ([city, country].filter(Boolean).join(", ") || undefined);
  const kind = fields.get("kind");

  const title = first(TITLE_KEYS);
  const company = first(COMPANY_KEYS);
  return {
    emails,
    usernames,
    ...(fullName ? { name: titleCase(fullName) } : {}),
    ...(title ? { title } : {}),
    ...(company ? { company } : {}),
    ...(location ? { location } : {}),
    links,
    passwordExposed,
    source: fields.get("sourcedb") ?? (kind && SOURCE_KIND_LABELS[kind]) ?? kind ?? fallbackSource,
  };
}
