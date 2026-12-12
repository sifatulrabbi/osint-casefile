import { useId } from "react";
import type { ParamSpec } from "../api/endpoints";

const inputClass = "mt-1 block w-full rounded-sm border border-rule bg-sheet px-3 py-2 font-mono text-sm focus:border-ink";

export function ParamField({ param, value, onChange }: { param: ParamSpec; value: string | boolean | undefined; onChange: (value: string | boolean) => void }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const hint = param.hint && (
    <p id={hintId} className="mt-1 text-sm text-ink-soft">
      {param.hint}
    </p>
  );

  if (param.kind === "checkbox") {
    return (
      <div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} aria-describedby={param.hint ? hintId : undefined} />
          {param.label}
        </label>
        {hint}
      </div>
    );
  }

  const text = typeof value === "string" ? value : "";
  const label = (
    <label htmlFor={id} className="text-sm font-medium">
      {param.label}
      {!param.required && <span className="font-normal text-ink-soft"> (optional)</span>}
    </label>
  );
  const shared = { id, "aria-describedby": param.hint ? hintId : undefined, "aria-required": param.required || undefined };

  return (
    <div>
      {label}
      {param.kind === "select" ? (
        <select {...shared} value={text} onChange={(e) => onChange(e.target.value)} className={inputClass}>
          {!param.defaultValue && <option value="">Any</option>}
          {param.options?.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : param.kind === "multiline" ? (
        <textarea {...shared} rows={4} value={text} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      ) : (
        <input {...shared} type="text" autoComplete="off" spellCheck={false} value={text} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      )}
      {hint}
    </div>
  );
}
