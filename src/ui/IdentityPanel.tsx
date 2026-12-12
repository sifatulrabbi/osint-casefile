import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { JOB_TITLES } from "../jobs/definitions";
import { sourceId } from "../history/store";
import { likelyIdentity, type Evidence, type Identity } from "../targets/identity";
import type { LeadSource } from "../targets/leads";
import { HISTORY_KEY, useHistory } from "./HistoryContext";
import { safeHref } from "./JsonView";
import { useJobs } from "./JobsContext";

function useSearchedDomains(): LeadSource[] {
  const { store } = useHistory();
  const jobs = useJobs();
  const saved = useQuery({
    queryKey: [...HISTORY_KEY, "domains"],
    queryFn: async () => {
      const domains = (await store.targets()).filter(({ target }) => target.kind === "domain");
      return (await Promise.all(domains.map(({ target }) => store.forTarget(target)))).flat();
    },
  });
  return useMemo(
    () => [
      ...(saved.data ?? []).map((e) => ({ endpointId: sourceId(e.source), title: e.title, data: e.data })),
      ...jobs.filter((j) => j.target?.kind === "domain" && j.data !== undefined).map((j) => ({ endpointId: j.kind, title: JOB_TITLES[j.kind], data: j.data })),
    ],
    [saved.data, jobs],
  );
}

const ROWS: Array<[keyof Identity & ("names" | "titles" | "companies" | "locations" | "usernames"), string]> = [
  ["names", "Name"],
  ["titles", "Title"],
  ["companies", "Company"],
  ["locations", "Location"],
  ["usernames", "Usernames"],
];

function EvidenceList({ items }: { items: Evidence[] }) {
  return (
    <ul className="space-y-0.5">
      {items.map((e) => (
        <li key={e.value}>
          <span className="font-semibold">{e.value}</span> <span className="text-sm text-ink-soft">from </span>
          {e.sources.map((s, i) => (
            <span key={s} className="text-sm text-ink-soft">
              {i > 0 && ", "}
              {s}
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}

export function IdentityPanel({ email, own }: { email: string; own: LeadSource[] }) {
  const related = useSearchedDomains();
  const identity = useMemo(() => likelyIdentity(email, own, related), [email, own, related]);
  const links = identity.links.flatMap((e) => {
    const href = safeHref(e.value);
    return href ? [{ ...e, href }] : [];
  });
  const rows = ROWS.filter(([key]) => identity[key].length > 0);
  if (!rows.length && !links.length && !identity.services.length && !identity.breaches.length) return null;
  return (
    <section aria-label="Likely identity" className="space-y-3 border-l-4 border-marker bg-sheet px-5 py-4">
      <h3 className="text-lg font-bold tracking-tight">Likely identity</h3>
      <p className="text-sm text-ink-soft">What leaked records and sign-up checks say about this email. It is evidence to weigh, not proof of who owns it.</p>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
        {rows.map(([key, label]) => (
          <div key={key} className="contents">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd>
              <EvidenceList items={identity[key]} />
            </dd>
          </div>
        ))}
        {links.length > 0 && (
          <div className="contents">
            <dt className="text-sm text-ink-soft">Links</dt>
            <dd className="space-y-0.5">
              {links.map((l) => (
                <p key={l.href} className="truncate">
                  <a href={l.href} target="_blank" rel="noreferrer noopener" className="underline decoration-rule underline-offset-2 hover:decoration-ink">
                    {l.value.replace(/^https?:\/\/(www\.)?/i, "")}
                  </a>
                </p>
              ))}
            </dd>
          </div>
        )}
        {identity.services.length > 0 && (
          <div className="contents">
            <dt className="text-sm text-ink-soft">Registered with</dt>
            <dd>{identity.services.join(", ")}</dd>
          </div>
        )}
        {identity.breaches.length > 0 && (
          <div className="contents">
            <dt className="text-sm text-ink-soft">In breaches</dt>
            <dd>{identity.breaches.join(", ")}</dd>
          </div>
        )}
        {identity.passwordExposed && (
          <div className="contents">
            <dt className="text-sm text-ink-soft">Passwords</dt>
            <dd className="text-leak">password exposed</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
