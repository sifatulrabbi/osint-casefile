import { useState, type ReactNode } from "react";
import { safeHref } from "../ui/JsonView";
import { Facts, Identifier } from "./Facts";
import { parseBreach, parseDns, parseFootprint, parseGithub, parseIp, parseVin, type BreachReport } from "./parse";

const number = new Intl.NumberFormat("en-US");

function ExternalLink({ href, children }: { href: string | undefined; children: ReactNode }) {
  const safe = href ? safeHref(href) : null;
  if (!safe) return <>{children}</>;
  return (
    <a href={safe} target="_blank" rel="noreferrer noopener" className="text-clear underline decoration-rule underline-offset-2 hover:decoration-clear">
      {children}
    </a>
  );
}

function NotFound({ children }: { children: ReactNode }) {
  return <p className="text-sm text-ink-soft">{children}</p>;
}

function GithubCard({ data }: { data: unknown }) {
  const profile = parseGithub(data);
  if (!profile) return null;
  if (!profile.taken || !profile.login) return <NotFound>No GitHub account uses this username.</NotFound>;
  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">
        <ExternalLink href={profile.profileUrl}>{profile.name ?? profile.login}</ExternalLink>{" "}
        <span className="font-mono text-sm font-normal text-ink-soft">@{profile.login}</span>
      </p>
      {profile.bio && <p className="max-w-prose text-sm">{profile.bio}</p>}
      <Facts
        items={[
          ["Company", profile.company],
          ["Location", profile.location],
          ["Email", profile.email && <Identifier>{profile.email}</Identifier>],
          ["Website", profile.blog && <ExternalLink href={profile.blog}>{profile.blog}</ExternalLink>],
          ["Followers", profile.followers !== undefined ? number.format(profile.followers) : undefined],
          ["Public repos", profile.publicRepos],
          ["Joined", profile.createdAt?.slice(0, 10)],
        ]}
      />
      {profile.repos && profile.repos.length > 0 && (
        <ul className="divide-y divide-rule border-y border-rule text-sm">
          {profile.repos.map((repo) => (
            <li key={repo.name} className="flex flex-wrap items-baseline gap-x-3 py-1.5">
              <ExternalLink href={repo.url}>{repo.name}</ExternalLink>
              {repo.language && <span className="text-ink-soft">{repo.language}</span>}
              {repo.stars !== undefined && <span className="text-ink-soft">{number.format(repo.stars)} stars</span>}
              {repo.description && <span className="basis-full text-ink-soft">{repo.description}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function IpCard({ data }: { data: unknown }) {
  const ip = parseIp(data);
  if (!ip) return null;
  return (
    <div className="space-y-4">
      <Facts
        items={[
          ["Address", ip.ip && <Identifier>{ip.ip}</Identifier>],
          ["Network", ip.org && `${ip.org}${ip.asn ? ` (AS${ip.asn})` : ""}`],
          ["ISP", ip.isp !== ip.org ? ip.isp : undefined],
          ["Location", [ip.city, ip.region, ip.country].filter(Boolean).join(", ") || undefined],
          ["Proxy", ip.isProxy === undefined ? undefined : ip.isProxy ? <span className="text-leak">Yes</span> : "No"],
          ["Hostnames", ip.hostnames.length ? <Identifier>{ip.hostnames.join(", ")}</Identifier> : undefined],
          ["Domains", ip.domains.length ? <Identifier>{ip.domains.join(", ")}</Identifier> : undefined],
          ["Last scanned", ip.lastUpdate?.slice(0, 10)],
        ]}
      />
      {ip.ports.length > 0 && (
        <div>
          <h4 className="text-sm text-ink-soft">{ip.ports.length} open ports</h4>
          <ul className="mt-1 flex flex-wrap gap-1.5 font-mono text-sm">
            {ip.ports.map((port) => (
              <li key={port} className="rounded-sm border border-rule px-1.5">
                {port}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const PAGE = 100;
const PREFERRED_COLUMNS = ["email", "username", "password", "hash", "name", "phone", "ip", "domain", "source"];

function columnsOf(report: BreachReport): string[] {
  const present = new Set(report.rows.flatMap((row) => Object.keys(row)));
  return PREFERRED_COLUMNS.filter((c) => present.has(c));
}

function otherFields(row: Record<string, string>): Array<[string, string]> {
  return Object.entries(row).filter(([key]) => !PREFERRED_COLUMNS.includes(key));
}

function BreachCard({ data }: { data: unknown }) {
  const report = parseBreach(data);
  const [shown, setShown] = useState(PAGE);
  const [revealed, setRevealed] = useState(false);
  const [filter, setFilter] = useState("");
  if (!report) return null;
  if (report.total === 0) return <NotFound>Not found in any breach index.</NotFound>;

  const columns = columnsOf(report);
  const hasOther = report.rows.some((row) => otherFields(row).length > 0);
  const needle = filter.trim().toLowerCase();
  const rows = needle ? report.rows.filter((row) => Object.values(row).some((v) => v.toLowerCase().includes(needle))) : report.rows;
  const hasPasswords = columns.includes("password");

  return (
    <div className="space-y-3">
      <p>
        <span className="marker font-semibold">{number.format(report.total)} leaked records</span>
        {report.rows.length < report.total && <span className="text-sm text-ink-soft"> ({number.format(report.rows.length)} returned)</span>}
      </p>
      {report.sources.length > 0 && (
        <p className="text-sm text-ink-soft">
          {report.sources.map((s) => `${s.name}: ${s.count ?? "?"} ${s.status ?? ""}`.trim()).join("; ")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter rows"
          aria-label="Filter leaked records"
          className="rounded-sm border border-rule bg-sheet px-2 py-1 text-sm"
        />
        {hasPasswords && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={revealed} onChange={(e) => setRevealed(e.target.checked)} />
            Show passwords
          </label>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-ink">
              {columns.map((c) => (
                <th key={c} scope="col" className="py-1 pr-4 font-semibold capitalize">
                  {c}
                </th>
              ))}
              {hasOther && (
                <th scope="col" className="py-1 pr-4 font-semibold">
                  Other fields
                </th>
              )}
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.slice(0, shown).map((row, index) => (
              <tr key={index} className="border-b border-rule">
                {columns.map((c) => (
                  <td key={c} className="max-w-72 py-1 pr-4 align-top whitespace-nowrap overflow-hidden text-ellipsis" title={c === "password" && !revealed ? undefined : row[c]}>
                    {c === "password" && row[c] && !revealed ? "••••••••" : row[c] ?? ""}
                  </td>
                ))}
                {hasOther && (
                  <td className="py-1 pr-4 align-top text-xs">
                    {otherFields(row).map(([key, value]) => (
                      <div key={key} className="min-w-48 break-words">
                        <span className="font-sans text-ink-soft">{key}</span> {value}
                      </div>
                    ))}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="text-sm underline underline-offset-2">
          Show {Math.min(PAGE, rows.length - shown)} more of {number.format(rows.length - shown)}
        </button>
      )}
    </div>
  );
}

function VinCard({ data }: { data: unknown }) {
  const vin = parseVin(data);
  if (!vin) return null;
  return (
    <div className="space-y-3">
      <p className="text-lg font-semibold">{vin.title}</p>
      {vin.vin && <Identifier>{vin.vin}</Identifier>}
      {!vin.decodedClean && vin.message && <p className="text-sm text-leak">{vin.message}</p>}
      <Facts items={vin.facts} />
    </div>
  );
}

function DnsCard({ data }: { data: unknown }) {
  const records = parseDns(data);
  if (!records) return null;
  return <Facts items={records.map((r): [string, ReactNode] => [r.host, <Identifier>{r.address}</Identifier>])} />;
}

function FootprintCard({ data }: { data: unknown }) {
  const report = parseFootprint(data);
  const [filter, setFilter] = useState("");
  if (!report) return null;
  const needle = filter.trim().toLowerCase();
  const accounts = needle
    ? report.accounts.filter((a) => [a.site, a.domain, a.category, a.url].some((v) => v?.toLowerCase().includes(needle)))
    : report.accounts;
  const categories = [...new Set(accounts.map((a) => a.category))].sort();
  return (
    <div className="space-y-4">
      <p>
        {report.accounts.length > 0 ? (
          <span className="marker font-semibold">Found on {number.format(report.accounts.length)} sites</span>
        ) : (
          <span className="text-ink-soft">No accounts found yet.</span>
        )}
        {report.checked !== undefined && report.total !== undefined && (
          <span className="text-sm text-ink-soft">
            {" "}
            ({number.format(report.checked)} of {number.format(report.total)} checked{report.elapsed ? ` in ${report.elapsed}` : ""})
          </span>
        )}
      </p>
      {report.accounts.length > 8 && (
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter sites"
          aria-label="Filter sites"
          className="rounded-sm border border-rule bg-sheet px-2 py-1 text-sm"
        />
      )}
      {categories.map((category) => (
        <section key={category}>
          <h4 className="text-sm font-semibold capitalize text-ink-soft">{category}</h4>
          <ul className="mt-1 divide-y divide-rule border-y border-rule text-sm">
            {accounts
              .filter((a) => a.category === category)
              .map((account) => (
                <li key={`${account.site}-${account.url ?? ""}`} className="py-1.5">
                  <ExternalLink href={account.url}>{account.site}</ExternalLink>
                  {account.details.length > 0 && (
                    <span className="ml-3 break-words text-ink-soft">
                      {account.details.map(([k, v]) => `${k} ${v}`).join(", ")}
                    </span>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const CARDS: Record<string, (props: { data: unknown }) => ReactNode> = {
  github: GithubCard,
  ip: IpCard,
  breach: BreachCard,
  breach_search: BreachCard,
  footprint: FootprintCard,
  vin: VinCard,
  dns_resolver: DnsCard,
};

const PARSERS: Record<string, (d: unknown) => unknown> = {
  github: parseGithub,
  ip: parseIp,
  breach: parseBreach,
  breach_search: parseBreach,
  footprint: parseFootprint,
  vin: parseVin,
  dns_resolver: parseDns,
};

export function hasCard(endpointId: string, data: unknown): boolean {
  return Boolean(PARSERS[endpointId]?.(data));
}

export function CardFor({ endpointId, data }: { endpointId: string; data: unknown }) {
  const Card = CARDS[endpointId];
  return Card ? <Card data={data} /> : null;
}
