import type { ReactNode } from "react";

export function Facts({ items }: { items: Array<[string, ReactNode | undefined]> }) {
  const shown = items.filter(([, value]) => value !== undefined && value !== "");
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-1 text-sm">
      {shown.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Identifier({ children }: { children: ReactNode }) {
  return <span className="font-mono">{children}</span>;
}
