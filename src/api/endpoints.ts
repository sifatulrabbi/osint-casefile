import type { JobKind } from "../jobs/definitions";

export type ParamSpec = {
  name: string;
  label: string;
  kind: "text" | "multiline" | "select" | "checkbox";
  required?: boolean;
  options?: string[];
  defaultValue?: string;
  hint?: string;
};

export type EndpointGroup = "Breach & leaks" | "People & contact" | "Network" | "Social & gaming" | "Vehicles";

export type EndpointSpec = {
  id: string;
  job?: JobKind;
  path: string;
  group: EndpointGroup;
  title: string;
  summary: string;
  params: ParamSpec[];
};

const query = (label: string, hint?: string): ParamSpec => ({ name: "query", label, kind: "text", required: true, hint });
const username = (label: string): ParamSpec => ({ name: "username", label, kind: "text", required: true });
const link = (label: string): ParamSpec => ({ name: "link", label, kind: "text", required: true });
const typeSelect = (options: string[], required = false): ParamSpec => ({ name: "type", label: "Type", kind: "select", options, required });

export const CATALOG: EndpointSpec[] = [
  { id: "breach", path: "/v1/breach", group: "Breach & leaks", title: "Breach search", summary: "Search breach and leak indexes.", params: [query("Search for"), typeSelect(["email", "username", "password", "name", "domain", "ip", "hash", "phone"])] },
  {
    id: "breach_search",
    job: "breach_search",
    path: "/v1/breach/search",
    group: "Breach & leaks",
    title: "Deep breach search",
    summary: "Every breach source at once, in the background. Takes a minute or two.",
    params: [query("Search for"), typeSelect(["email", "username", "password", "name", "domain", "ip", "hash", "phone"])],
  },
  { id: "database_search", path: "/v1/database-search", group: "Breach & leaks", title: "Stealer logs and combo lists", summary: "Search stealer-log and combo-list collections.", params: [query("Email or domain"), typeSelect(["email", "domain"])] },
  { id: "discord", path: "/v1/discord", group: "Breach & leaks", title: "Leaked Discord records", summary: "Search leaked Discord account records.", params: [query("Discord username or ID")] },
  { id: "email_osint", path: "/v1/email-osint", group: "People & contact", title: "Email", summary: "Where an email address is registered and which breaches it appears in.", params: [query("Email address"), { name: "purpose", label: "Purpose", kind: "text", required: true, hint: "Why you run this lookup, for example fraud prevention." }] },
  {
    id: "footprint_create",
    job: "footprint",
    path: "/v1/footprint/create-task",
    group: "People & contact",
    title: "Footprint",
    summary: "Which of about 2,500 sites an email or username is registered on, in the background. Takes a few minutes.",
    params: [query("Email or username"), typeSelect(["email", "username"])],
  },
  { id: "phone_osint", path: "/v1/phone-osint", group: "People & contact", title: "Phone number", summary: "Carrier, line type, country, linked accounts and risk score.", params: [query("Phone number", "Include the country code, for example +14155550123.")] },
  { id: "ip", path: "/v1/ip", group: "Network", title: "IP address", summary: "Open ports, services, location and network.", params: [query("IP address")] },
  { id: "dns_resolver", path: "/v1/dns-resolver", group: "Network", title: "DNS", summary: "Resolve hostnames to IP addresses.", params: [query("Hostname")] },
  { id: "twitter", path: "/v1/twitter-osint", group: "Social & gaming", title: "X (Twitter)", summary: "Public profile, recent posts and a summary.", params: [query("X username")] },
  { id: "github", path: "/v1/github-lookup", group: "Social & gaming", title: "GitHub", summary: "Public GitHub profile.", params: [username("GitHub username")] },
  { id: "reddit", path: "/v1/reddit", group: "Social & gaming", title: "Reddit", summary: "Public Reddit profile.", params: [username("Reddit username")] },
  { id: "twitch", path: "/v1/twitch", group: "Social & gaming", title: "Twitch", summary: "Public Twitch profile.", params: [username("Twitch username")] },
  { id: "steam", path: "/v1/steam-lookup", group: "Social & gaming", title: "Steam", summary: "Public Steam profile.", params: [username("Steam username")] },
  { id: "xbox", path: "/v1/xbox-lookup", group: "Social & gaming", title: "Xbox", summary: "Public Xbox profile.", params: [username("Xbox gamertag")] },
  { id: "tiktok_resolver", path: "/v1/tiktok-resolver", group: "Social & gaming", title: "TikTok link", summary: "Who shared a TikTok link.", params: [link("TikTok link")] },
  { id: "instagram_resolver", path: "/v1/instagram-resolver", group: "Social & gaming", title: "Instagram link", summary: "Who shared an Instagram post or reel link.", params: [link("Instagram link")] },
  { id: "roblox", path: "/v1/roblox", group: "Social & gaming", title: "Roblox to Discord", summary: "Discord accounts linked to a Roblox account.", params: [query("Roblox username or ID")] },
  { id: "discord_to_roblox", path: "/v1/discord-to-roblox", group: "Social & gaming", title: "Discord to Roblox", summary: "Roblox accounts linked to a Discord account.", params: [query("Discord user ID")] },
  { id: "minecraft", path: "/v1/minecraft", group: "Social & gaming", title: "Minecraft", summary: "Profile, name history and leaked records.", params: [query("Search for"), typeSelect(["username", "uuid", "email", "ip"])] },
  { id: "minecraft_profile", path: "/v1/minecraft-lookup-v2", group: "Social & gaming", title: "Minecraft profile", summary: "Public Minecraft profile.", params: [username("Minecraft username")] },
  { id: "chess", path: "/v1/chess-osint", group: "Social & gaming", title: "Chess.com", summary: "Profile, ratings, clubs and leaked records.", params: [query("Chess.com username")] },
  { id: "gta_players", path: "/v1/gta/players", group: "Social & gaming", title: "GTA Online players", summary: "Find players by name or Rockstar ID.", params: [query("Player name or Rockstar ID"), typeSelect(["name", "rid"])] },
  { id: "gta_spotted", path: "/v1/gta/spotted", group: "Social & gaming", title: "GTA Online sightings", summary: "Where and when players were seen.", params: [query("Player name or Rockstar ID"), typeSelect(["name", "rid"])] },
  {
    id: "vin",
    path: "/v1/vin",
    group: "Vehicles",
    title: "VIN",
    summary: "Decode VINs and look up makes, models and manufacturers.",
    params: [
      { name: "type", label: "Operation", kind: "select", options: ["decode", "batch", "wmi", "makes", "manufacturers", "variables", "canadian"], defaultValue: "decode" },
      { name: "query", label: "VIN, WMI, make or manufacturer", kind: "multiline", hint: "For batch, up to 50 VINs, one per line." },
      { name: "model_year", label: "Model year", kind: "text", hint: "Decode only. Improves accuracy." },
      { name: "extended", label: "Extended fields", kind: "checkbox", hint: "Decode only." },
      { name: "search_type", label: "Sub-search", kind: "text", hint: "Makes and manufacturers only." },
      { name: "year", label: "Year", kind: "text", hint: "Makes and Canadian only." },
      { name: "make", label: "Make", kind: "text", hint: "Canadian only." },
      { name: "model", label: "Model", kind: "text", hint: "Canadian only." },
    ],
  },
];

export function findEndpoint(id: string): EndpointSpec | undefined {
  return CATALOG.find((spec) => spec.id === id);
}

export function availableEndpoints(allowedNames: string[]): EndpointSpec[] {
  const allowed = new Set(allowedNames);
  return CATALOG.filter((spec) => allowed.has(spec.id));
}

export type FormValues = Record<string, string | boolean | undefined>;

export type BuiltParams = { ok: true; params: Record<string, string> } | { ok: false; missing: string[] };

export function buildParams(spec: EndpointSpec, values: FormValues): BuiltParams {
  const params: Record<string, string> = {};
  const missing: string[] = [];
  for (const param of spec.params) {
    const raw = values[param.name];
    const value = raw === true ? "true" : typeof raw === "string" ? raw.trim() : "";
    if (value) params[param.name] = value;
    else if (param.required) missing.push(param.label);
  }
  return missing.length ? { ok: false, missing } : { ok: true, params };
}
