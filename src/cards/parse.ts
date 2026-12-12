type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export type GithubRepo = { name: string; description?: string; language?: string; stars?: number; forks?: number; url?: string };
export type GithubProfile = {
  taken: boolean;
  login?: string;
  name?: string;
  bio?: string;
  company?: string;
  location?: string;
  blog?: string;
  email?: string;
  followers?: number;
  following?: number;
  publicRepos?: number;
  createdAt?: string;
  profileUrl?: string;
  repos?: GithubRepo[];
};

function compact<T extends Obj>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

export function parseGithub(data: unknown): GithubProfile | null {
  if (!isObj(data) || typeof data.taken !== "boolean") return null;
  const extra = data.ExtraData;
  if (!isObj(extra)) return { taken: data.taken };
  const profileUrl = str(extra.ProfileUrl);
  const repos = Array.isArray(extra.Repositories)
    ? extra.Repositories.filter(isObj).flatMap((r) => {
        const name = str(r.name);
        return name ? [compact({ name, description: str(r.description), language: str(r.language), stars: num(r.stars), forks: num(r.forks), url: str(r.url) })] : [];
      })
    : [];
  return compact({
    taken: data.taken,
    login: profileUrl?.split("/").filter(Boolean).pop(),
    name: str(extra.Name),
    bio: str(extra.Bio),
    company: str(extra.Company),
    location: str(extra.Location),
    blog: str(extra.Blog),
    email: str(extra.Email),
    followers: num(extra.Followers),
    following: num(extra.Following),
    publicRepos: num(extra.PublicRepos),
    createdAt: str(extra.CreatedAt),
    profileUrl,
    repos,
  });
}

export type IpService = { port: number; transport?: string; product?: string };
export type IpReport = {
  ip?: string;
  org?: string;
  isp?: string;
  asn?: string;
  city?: string;
  region?: string;
  country?: string;
  hostnames: string[];
  domains: string[];
  ports: number[];
  services: IpService[];
  isProxy?: boolean;
  lastUpdate?: string;
};

export function parseIp(data: unknown): IpReport | null {
  if (!isObj(data)) return null;
  const leaks = isObj(data.ipleaks) ? data.ipleaks : undefined;
  const info = isObj(data.ipinfo) ? data.ipinfo : undefined;
  if (!leaks && !info) return null;
  const services = Array.isArray(leaks?.data)
    ? leaks.data.filter(isObj).flatMap((s) => {
        const port = num(s.port);
        return port === undefined ? [] : [compact({ port, transport: str(s.transport), product: str(s.product) })];
      })
    : [];
  const ports = [...new Set([...(Array.isArray(leaks?.ports) ? leaks.ports.filter((p): p is number => typeof p === "number") : []), ...services.map((s) => s.port)])].sort((a, b) => a - b);
  return compact({
    ip: str(info?.ipAddress) ?? str(leaks?.ip_str),
    org: str(info?.asnOrganization) ?? str(leaks?.org),
    isp: str(leaks?.isp),
    asn: str(info?.asn) ?? str(leaks?.asn)?.replace(/^AS/i, ""),
    city: str(info?.cityName) ?? str(leaks?.city),
    region: str(info?.regionName) ?? str(leaks?.region_code),
    country: str(info?.countryName) ?? str(leaks?.country_name),
    hostnames: strList(leaks?.hostnames),
    domains: strList(leaks?.domains),
    ports,
    services,
    isProxy: typeof info?.isProxy === "boolean" ? info.isProxy : undefined,
    lastUpdate: str(leaks?.last_update),
  });
}

export type BreachRow = Record<string, string>;
export type BreachReport = { total: number; rows: BreachRow[]; sources: Array<{ name: string; status?: string; count?: number }> };

export function parseBreach(data: unknown): BreachReport | null {
  if (!isObj(data) || !Array.isArray(data.breach_data)) return null;
  const rows = data.breach_data.filter(isObj).map((row) => {
    const out: BreachRow = {};
    for (const [key, value] of Object.entries(row)) {
      if (value === null || value === undefined || value === "") continue;
      out[key === "source_db" ? "source" : key] = typeof value === "string" ? value : JSON.stringify(value);
    }
    return out;
  });
  const sources = isObj(data.sources)
    ? Object.entries(data.sources).map(([name, s]) => compact({ name, status: isObj(s) ? str(s.status) : undefined, count: isObj(s) ? num(s.count) : undefined }))
    : [];
  return { total: num(data.results_count) ?? rows.length, rows, sources };
}

export type VinReport = { vin?: string; title: string; decodedClean: boolean; message?: string; facts: Array<[string, string]> };

const MEANINGLESS = new Set(["Not Applicable", "0"]);
const field = (data: Obj, key: string) => {
  const value = str(data[key]);
  return value && !MEANINGLESS.has(value) ? value : undefined;
};
const join = (parts: Array<string | undefined>, separator = " ") => parts.filter(Boolean).join(separator) || undefined;

export function parseVin(data: unknown): VinReport | null {
  if (!isObj(data) || !("VIN" in data || "Make" in data)) return null;
  const f = (key: string) => field(data, key);
  const litres = Number(f("DisplacementL"));
  const engine = join(
    [
      join([f("EngineCylinders") && `${f("EngineCylinders")}-cylinder`, f("EngineConfiguration")]),
      f("EngineHP") && `${f("EngineHP")} hp`,
      Number.isFinite(litres) && litres > 0 ? `${litres.toFixed(1)} L` : undefined,
    ],
    ", ",
  );
  const facts: Array<[string, string | undefined]> = [
    ["Body", f("BodyClass")],
    ["Engine", engine],
    ["Fuel", f("FuelTypePrimary")],
    ["Transmission", join([f("TransmissionSpeeds") && `${f("TransmissionSpeeds")}-speed`, f("TransmissionStyle")])],
    ["Doors", f("Doors")],
    ["Vehicle type", f("VehicleType")],
    ["Manufacturer", f("Manufacturer")],
    ["Built in", join([f("PlantCity"), f("PlantState"), f("PlantCountry")], ", ")],
  ];
  return compact({
    vin: str(data.VIN),
    title: join([f("ModelYear"), f("Make"), f("Model"), f("Trim")]) ?? "Unknown vehicle",
    decodedClean: str(data.ErrorCode) === "0",
    message: str(data.ErrorText),
    facts: facts.filter((fact): fact is [string, string] => fact[1] !== undefined),
  });
}

export type DnsRecord = { host: string; address: string };

export function parseDns(data: unknown): DnsRecord[] | null {
  if (!isObj(data)) return null;
  const records = Object.entries(data).flatMap(([host, value]) =>
    host.startsWith("_") ? [] : typeof value === "string" ? [{ host, address: value }] : strList(value).map((address) => ({ host, address })),
  );
  return records.length ? records : null;
}

export type FootprintAccount = { site: string; domain?: string; category: string; url?: string; details: Array<[string, string]> };
export type FootprintReport = { checked?: number; total?: number; found?: number; elapsed?: string; accounts: FootprintAccount[] };

const DETAIL_SKIP = new Set(["category"]);

export function parseFootprint(data: unknown): FootprintReport | null {
  if (!isObj(data) || !Array.isArray(data.results)) return null;
  const stats = isObj(data.stats) ? data.stats : {};
  const accounts = data.results.filter(isObj).flatMap((r): FootprintAccount[] => {
    const site = str(r.name);
    if (!site || r.taken !== true) return [];
    const extra = isObj(r.ExtraData) ? r.ExtraData : {};
    const details = Object.entries(extra).flatMap(([key, value]): Array<[string, string]> => {
      if (DETAIL_SKIP.has(key) || value === "") return [];
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return [];
      return [[key, String(value)]];
    });
    return [compact({ site, domain: str(r.domain), category: str(r.category) ?? "other", url: str(r.profile_url), details })];
  });
  return compact({ checked: num(stats.checked), total: num(stats.total_modules), found: num(stats.found), elapsed: str(stats.elapsed), accounts });
}
