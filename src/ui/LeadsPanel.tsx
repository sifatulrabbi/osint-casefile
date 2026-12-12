import { useState } from "react";
import { Link } from "react-router";
import { KIND_LABELS } from "../search/kinds";
import type { Lead, LeadKind } from "../targets/leads";
import { targetPath } from "../targets/runs";

const ORDER: LeadKind[] = ["email", "username", "phone", "ip", "domain", "hash"];
const FIRST = 8;

function LeadGroup({ kind, leads }: { kind: LeadKind; leads: Lead[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? leads : leads.slice(0, FIRST);
  return (
    <section aria-label={`${KIND_LABELS[kind]} leads`}>
      <h3 className="text-sm font-semibold text-ink-soft">
        {KIND_LABELS[kind]} <span className="font-normal">({leads.length})</span>
      </h3>
      <ul className="mt-1 space-y-0.5">
        {shown.map((lead) => (
          <li key={lead.value} title={`Found in ${lead.foundIn.join(", ")}`} className="flex items-baseline justify-between gap-3 text-sm">
            <Link to={targetPath(lead)} className="min-w-0 truncate font-mono underline decoration-rule underline-offset-2 hover:decoration-ink">
              {lead.value}
            </Link>
            {lead.count > 1 && <span className="shrink-0 text-xs text-ink-soft">{lead.count} times</span>}
          </li>
        ))}
      </ul>
      {leads.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1 text-sm text-ink-soft underline underline-offset-2 hover:text-ink">
          {all ? "Show fewer" : `Show all ${leads.length}`}
        </button>
      )}
    </section>
  );
}

export function LeadsPanel({ leads }: { leads: Lead[] }) {
  return (
    <aside aria-labelledby="leads-title" className="space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-2">
      <div>
        <h2 id="leads-title" className="text-lg font-bold tracking-tight">
          Leads
        </h2>
        <p className="text-sm text-ink-soft">Identifiers found in the results. Opening one runs nothing until you choose.</p>
      </div>
      {leads.length === 0 ? (
        <p className="text-sm text-ink-soft">Leads appear here as results come in.</p>
      ) : (
        ORDER.map((kind) => {
          const group = leads.filter((l) => l.kind === kind);
          return group.length ? <LeadGroup key={kind} kind={kind} leads={group} /> : null;
        })
      )}
    </aside>
  );
}
