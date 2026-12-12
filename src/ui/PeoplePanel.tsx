import { useState, type FormEvent } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { sourceId } from "../history/store";
import type { Candidate } from "../search/detect";
import { planLookups, readyParams, type PlannedLookup } from "../search/plan";
import type { Mention, Person } from "../targets/people";
import { targetKey, targetPath } from "../targets/runs";
import { summarize } from "../targets/summary";
import { useApiClient } from "./ApiClientContext";
import { HISTORY_KEY, useHistory } from "./HistoryContext";
import { safeHref } from "./JsonView";
import { lookupQuery } from "./LookupResult";
import { plural, useStartRun } from "./PlanChoice";
import { useTargetRuns } from "./TargetRunsContext";
import { useAvailableEndpoints } from "./useAvailableEndpoints";

const shortLink = (href: string) => href.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
const MAX_LINKS = 3;
const emailOf = (value: string): Candidate => ({ kind: "email", value });
const peopleCount = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

function useEmailStatus(email: string): string | null {
  const target = emailOf(email);
  const client = useApiClient();
  const queryClient = useQueryClient();
  const { store } = useHistory();
  const runs = useTargetRuns(target);
  const results = useQueries({ queries: runs.map((item) => lookupQuery(client, queryClient, item)) });
  const saved = useQuery({ queryKey: [...HISTORY_KEY, "target", targetKey(target)], queryFn: () => store.forTarget(target) });
  if (results.some((r) => r.isPending)) return "Looking up…";
  const live = runs.findIndex((item, i) => item.lookup.endpointId === "email_osint" && results[i]?.data?.ok);
  const liveResult = live >= 0 ? results[live]?.data : undefined;
  const data = liveResult?.ok ? liveResult.data : saved.data?.find((e) => sourceId(e.source) === "email_osint")?.data;
  if (data !== undefined) return summarize("email_osint", data);
  return runs.length || saved.data?.length ? "Looked up" : null;
}

function EmailLine({ email }: { email: string }) {
  const status = useEmailStatus(email);
  return (
    <div className="min-w-0">
      <Link to={targetPath(emailOf(email))} className="font-mono text-sm break-all underline decoration-rule underline-offset-2 hover:decoration-ink">
        {email}
      </Link>
      {status && <p className="text-sm text-clear">{status}</p>}
    </div>
  );
}

function PersonRow({ person, selected, onSelect }: { person: Person; selected: boolean; onSelect: (on: boolean) => void }) {
  const named = person.names.length > 0;
  const role = [person.titles[0], person.companies[0]].filter(Boolean).join(", ");
  const links = person.links.map((l) => [l, safeHref(l)] as const).filter((pair): pair is readonly [string, string] => pair[1] !== null);
  return (
    <tr aria-label={person.label} className="align-top max-md:grid max-md:grid-cols-[2rem_minmax(0,1fr)] max-md:py-3">
      <td className="py-2 pr-3 max-md:row-span-5 max-md:py-0">
        {person.emails.length > 0 && <input type="checkbox" aria-label={`Select ${person.label}`} checked={selected} onChange={(e) => onSelect(e.target.checked)} />}
      </td>
      <td className="min-w-0 py-2 pr-4 max-md:pb-1 max-md:col-start-2 max-md:py-0">
        {named && <p className="font-semibold">{person.label}</p>}
        {person.emails.map((email) => (
          <EmailLine key={email} email={email} />
        ))}
        {person.usernames.map((username) => (
          <p key={username} className={`font-mono text-sm ${named || person.emails.length ? "text-ink-soft" : "font-semibold"}`}>
            {username}
          </p>
        ))}
      </td>
      <td className="py-2 pr-4 text-sm max-md:col-start-2 max-md:py-0">{role}</td>
      <td className="py-2 pr-4 text-sm text-ink-soft max-md:col-start-2 max-md:py-0">{person.locations[0]}</td>
      <td className="py-2 pr-4 text-sm max-md:col-start-2 max-md:py-0">
        {links.slice(0, MAX_LINKS).map(([text, href]) => (
          <p key={href} className="truncate md:max-w-56">
            <a href={href} target="_blank" rel="noreferrer noopener" className="underline decoration-rule underline-offset-2 hover:decoration-ink">
              {shortLink(text)}
            </a>
          </p>
        ))}
      </td>
      <td className="py-2 text-sm text-ink-soft max-md:col-start-2 max-md:py-0">
        <p title={person.sources.join(", ")}>{person.sources.length === 1 ? "1 source" : `${person.sources.length} sources`}</p>
        {person.passwordExposed && <p className="text-leak">password exposed</p>}
      </td>
    </tr>
  );
}

function useBatchLookup() {
  const endpoints = useAvailableEndpoints();
  const startRun = useStartRun();
  const quickPlan = (email: string): PlannedLookup[] => (endpoints.data ? planLookups(emailOf(email), endpoints.data).filter((l) => l.defaultOn && !l.job) : []);
  return {
    ready: Boolean(endpoints.data),
    cost: (emails: string[]) => emails.reduce((total, email) => total + quickPlan(email).length, 0),
    needsPurpose: (emails: string[]) => emails.some((email) => quickPlan(email).some((l) => l.needsPurpose)),
    run(emails: string[], purpose: string): string | null {
      const batches = emails.map((email) => ({ email, plan: quickPlan(email) }));
      if (batches.some(({ plan }) => plan.some((lookup) => !readyParams(lookup, purpose)))) return "Fill in Purpose to run the email lookups.";
      for (const { email, plan } of batches) startRun(emailOf(email), plan.map((lookup) => ({ lookup, params: readyParams(lookup, purpose)! })));
      return null;
    },
  };
}

export function PeoplePanel({ domain, people, mentions, deepSearched }: { domain: string; people: Person[]; mentions: Mention[]; deepSearched: boolean }) {
  const batch = useBatchLookup();
  const [selected, setSelected] = useState<string[]>([]);
  const [purpose, setPurpose] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const selectable = people.flatMap((p) => p.emails.slice(0, 1));
  const select = (email: string, on: boolean) => setSelected((s) => (on ? [...s, email] : s.filter((e) => e !== email)));

  function submit(event: FormEvent) {
    event.preventDefault();
    const failure = batch.run(selected, purpose);
    setProblem(failure);
    if (!failure) setSelected([]);
  }

  return (
    <section aria-label={`People at ${domain}`} className="space-y-3">
      <h3 className="text-lg font-bold tracking-tight">
        People at <span className="font-mono">{domain}</span> <span className="text-base font-normal text-ink-soft">({people.length})</span>
      </h3>
      {people.length === 0 && (
        <p className="text-ink-soft">
          {deepSearched
            ? "Nobody at this domain shows up in the leaks searched so far."
            : "Run the deep breach search to find the people at this domain. The quick lookups rarely list them."}
        </p>
      )}
      {people.length > 0 && (
        <div className="border-y border-rule md:overflow-x-auto">
          <table className="w-full text-left max-md:block">
            <thead className="text-sm text-ink-soft max-md:block">
              <tr className="border-b border-rule max-md:grid max-md:grid-cols-[2rem_minmax(0,1fr)]">
                <th className="w-8 py-2 pr-3 font-normal">
                  <input
                    type="checkbox"
                    aria-label="Select everyone with an email"
                    checked={selectable.length > 0 && selected.length === selectable.length}
                    onChange={(e) => setSelected(e.target.checked ? selectable : [])}
                  />
                </th>
                <th className="py-2 pr-4 font-normal">Person</th>
                <th className="py-2 pr-4 font-normal max-md:hidden">Role</th>
                <th className="py-2 pr-4 font-normal max-md:hidden">Location</th>
                <th className="py-2 pr-4 font-normal max-md:hidden">Links</th>
                <th className="py-2 font-normal max-md:hidden">Found in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule max-md:block">
              {people.map((person) => (
                <PersonRow
                  key={person.label + person.emails.join()}
                  person={person}
                  selected={person.emails[0] !== undefined && selected.includes(person.emails[0])}
                  onSelect={(on) => person.emails[0] && select(person.emails[0], on)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected.length > 0 && batch.ready && (
        <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-4">
          {batch.needsPurpose(selected) && (
            <div className="min-w-0 basis-72">
              <label htmlFor="batch-purpose" className="block text-sm font-semibold">
                Purpose
              </label>
              <input id="batch-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} className="mt-1 w-full rounded-sm border border-rule bg-sheet px-3 py-2" />
            </div>
          )}
          <button type="submit" className="rounded-sm bg-ink px-5 py-2 font-semibold text-sheet hover:bg-ink/90">
            Look up {peopleCount(selected.length)} ({plural(batch.cost(selected))})
          </button>
          {problem && (
            <p role="alert" className="basis-full text-leak">
              {problem}
            </p>
          )}
        </form>
      )}
      {mentions.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-soft hover:text-ink">Other mentions ({mentions.length})</summary>
          <ul className="mt-2 space-y-1">
            {mentions.map((m) => (
              <li key={m.source + m.text}>
                <span className="font-mono break-all">{m.text}</span> <span className="text-ink-soft">in {m.source}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
