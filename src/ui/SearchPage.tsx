import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { detect, type Kind } from "../search/detect";
import { KIND_LABELS } from "../search/kinds";
import type { PlannedLookup } from "../search/plan";
import { targetPath } from "../targets/runs";
import { PlanChecklist, plural, PurposeField, usePlanChoice, useStartRun } from "./PlanChoice";
import { RecentTargets } from "./RecentTargets";

export function SearchPage() {
  const navigate = useNavigate();
  const startRun = useStartRun();
  const [text, setText] = useState("");
  const [chosenKind, setChosenKind] = useState<Kind | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const candidates = useMemo(() => detect(text), [text]);
  const candidate = candidates.find((c) => c.kind === chosenKind) ?? candidates[0];
  const choice = usePlanChoice(candidate);

  function run(lookups?: PlannedLookup[]) {
    if (!candidate) return setProblem("Type an email, phone number, IP, domain, username, VIN or link.");
    const built = choice.build(lookups);
    if (!built.ok) return setProblem(built.problem);
    startRun(candidate, built.items);
    navigate(targetPath(candidate));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run();
  }

  const ready = Boolean(candidate && choice.plan.length);

  return (
    <div className="space-y-12">
      <form onSubmit={submit} noValidate className="space-y-5">
        <div>
          <label htmlFor="search" className="block text-2xl font-bold tracking-tight">
            Who or what are you looking into?
          </label>
          <p id="search-hint" className="mt-1 text-ink-soft">
            Email, phone number, IP, domain, username, VIN, password hash, or a TikTok or Instagram link.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <input
              id="search"
              type="search"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setProblem(null);
              }}
              aria-describedby="search-hint"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              className="min-w-0 flex-1 basis-80 rounded-sm border-2 border-ink bg-sheet px-4 py-3 font-mono text-lg"
            />
            <button
              type="button"
              onClick={() => run(choice.quick)}
              disabled={choice.endpoints.isPending}
              className="rounded-sm bg-ink px-6 py-3 font-semibold text-sheet hover:bg-ink/90 disabled:opacity-60"
            >
              Quick look{ready && ` (${plural(choice.quick.length)})`}
            </button>
            {ready && choice.deep.length > choice.quick.length && (
              <button type="button" onClick={() => run(choice.deep)} className="rounded-sm border-2 border-ink px-6 py-3 font-semibold hover:bg-ink hover:text-sheet">
                Go deep ({plural(choice.deep.length)})
              </button>
            )}
          </div>
        </div>

        {choice.endpoints.isError && (
          <p role="alert" className="text-leak">
            Could not load the lookups your key can use: {choice.endpoints.error.message}
          </p>
        )}

        {candidates.length > 1 && (
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mb-2 text-sm text-ink-soft">This could be more than one thing. Search it as:</legend>
            {candidates.map((c) => (
              <label key={c.kind} className="flex cursor-pointer items-center gap-2 rounded-sm border border-rule px-3 py-1 has-checked:border-ink has-checked:bg-ink has-checked:text-sheet">
                <input type="radio" name="kind" className="sr-only" checked={c.kind === candidate?.kind} onChange={() => setChosenKind(c.kind)} />
                {KIND_LABELS[c.kind]}
              </label>
            ))}
          </fieldset>
        )}

        {candidate && candidates.length === 1 && (
          <p className="text-ink-soft">
            Searching as <span className="marker font-semibold text-ink">{KIND_LABELS[candidate.kind]}</span>
          </p>
        )}

        {candidate && choice.plan.length === 0 && choice.endpoints.data && <p className="text-ink-soft">Your key has no lookups for this kind of input.</p>}

        <PurposeField choice={choice} whenPlanNeedsIt />

        {problem && (
          <p role="alert" className="text-leak">
            {problem}
          </p>
        )}

        <details className="group">
          <summary className="cursor-pointer text-ink-soft hover:text-ink">Choose lookups</summary>
          <div className="mt-3 space-y-4">
            <PlanChecklist choice={choice} legend="Each ticked lookup counts as one against your daily quota." />
            <button type="submit" disabled={choice.endpoints.isPending} className="rounded-sm border border-ink px-5 py-2 font-semibold hover:bg-ink hover:text-sheet disabled:opacity-60">
              Run {plural(choice.chosen.length)}
            </button>
          </div>
        </details>
      </form>
      <RecentTargets />
    </div>
  );
}
