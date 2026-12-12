import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { buildParams, type EndpointGroup, type EndpointSpec, type FormValues } from "../api/endpoints";
import type { ApiResult } from "../api/client";
import { useApiClient } from "./ApiClientContext";
import { ApiErrorNotice } from "./ApiErrorNotice";
import { JsonView } from "./JsonView";
import { JobById } from "./JobCard";
import { useJobStore } from "./JobsContext";
import { ParamField } from "./ParamField";
import { useAvailableEndpoints } from "./useAvailableEndpoints";

const GROUP_ORDER: EndpointGroup[] = ["People & contact", "Breach & leaks", "Network", "Social & gaming", "Vehicles"];

function initialValues(spec: EndpointSpec): FormValues {
  return Object.fromEntries(spec.params.filter((p) => p.defaultValue).map((p) => [p.name, p.defaultValue]));
}

export function LookupsPage() {
  const endpoints = useAvailableEndpoints();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (endpoints.isPending) return <p className="text-ink-soft">Loading the lookups your key can use…</p>;
  if (endpoints.isError) {
    return (
      <p role="alert" className="text-leak">
        Could not load the lookups your key can use: {endpoints.error.message}
      </p>
    );
  }
  if (endpoints.data.length === 0) return <p className="text-ink-soft">Your key does not include any lookups this app supports.</p>;

  const selected = endpoints.data.find((spec) => spec.id === selectedId) ?? endpoints.data[0]!;
  return (
    <div className="grid gap-10 md:grid-cols-[14rem_1fr]">
      <EndpointNav endpoints={endpoints.data} selectedId={selected.id} onSelect={setSelectedId} />
      <LookupRunner key={selected.id} spec={selected} />
    </div>
  );
}

function EndpointNav({ endpoints, selectedId, onSelect }: { endpoints: EndpointSpec[]; selectedId: string; onSelect: (id: string) => void }) {
  const groups = GROUP_ORDER.map((group) => ({ group, specs: endpoints.filter((s) => s.group === group) })).filter((g) => g.specs.length);
  return (
    <nav aria-label="Lookups" className="space-y-6">
      {groups.map(({ group, specs }) => (
        <section key={group}>
          <h2 className="mb-1.5 text-sm font-semibold text-ink-soft">{group}</h2>
          <ul className="flex flex-wrap gap-1 md:block md:space-y-0.5">
            {specs.map((spec) => (
              <li key={spec.id}>
                <button
                  type="button"
                  onClick={() => onSelect(spec.id)}
                  aria-current={spec.id === selectedId ? "page" : undefined}
                  className="w-full rounded-sm px-2 py-1 text-left text-sm hover:bg-sheet aria-[current=page]:bg-ink aria-[current=page]:text-sheet"
                >
                  {spec.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}

function LookupRunner({ spec }: { spec: EndpointSpec }) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<FormValues>(() => initialValues(spec));
  const [missing, setMissing] = useState<string[]>([]);
  const jobStore = useJobStore();
  const [jobId, setJobId] = useState<string | null>(null);
  const run = useMutation({
    mutationFn: (params: Record<string, string>) => client.get<unknown>(spec.path, params),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["account"] }),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const built = buildParams(spec, values);
    if (!built.ok) return setMissing(built.missing);
    setMissing([]);
    if (spec.job) return setJobId(jobStore.start(spec.job, built.params.query ?? spec.title, built.params));
    run.mutate(built.params);
  }

  return (
    <section aria-labelledby="lookup-title" className="min-w-0">
      <h2 id="lookup-title" className="text-2xl font-bold tracking-tight">
        {spec.title}
      </h2>
      <p className="mt-1 max-w-prose text-ink-soft">{spec.summary}</p>

      <form onSubmit={submit} noValidate className="mt-6 max-w-xl space-y-4">
        {spec.params.map((param) => (
          <ParamField key={param.name} param={param} value={values[param.name]} onChange={(value) => setValues((v) => ({ ...v, [param.name]: value }))} />
        ))}
        {missing.length > 0 && (
          <p role="alert" className="text-sm text-leak">
            Fill in {missing.join(", ")} to run this lookup.
          </p>
        )}
        <button
          type="submit"
          disabled={run.isPending}
          aria-label={`Run ${spec.title} lookup`}
          className="rounded-sm bg-ink px-4 py-2 font-semibold text-sheet hover:bg-ink/90 disabled:opacity-60"
        >
          {run.isPending ? "Running…" : spec.job ? "Start job" : "Run lookup"}
        </button>
      </form>

      <div className="mt-10">
        {spec.job ? jobId && <JobById id={jobId} /> : <ResultPanel pending={run.isPending} result={run.data} />}
      </div>
    </section>
  );
}

function ResultPanel({ pending, result }: { pending: boolean; result: ApiResult<unknown> | undefined }) {
  const json = useMemo(() => (result?.ok ? JSON.stringify(result.data, null, 2) : ""), [result]);
  if (pending) return <p className="text-ink-soft">Waiting for the API. Requests go out one per second.</p>;
  if (!result) return null;
  if (!result.ok) return <ApiErrorNotice error={result.error} />;
  return (
    <div className="border border-rule bg-sheet">
      <div className="flex items-center justify-between border-b border-rule px-4 py-2">
        <h3 className="text-sm font-semibold">Result</h3>
        <button type="button" onClick={() => navigator.clipboard.writeText(json)} className="text-sm text-ink-soft underline underline-offset-2 hover:text-ink">
          Copy JSON
        </button>
      </div>
      <div className="overflow-x-auto p-4">
        <JsonView value={result.data} />
      </div>
    </div>
  );
}
