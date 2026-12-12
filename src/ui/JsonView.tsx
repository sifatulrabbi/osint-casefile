export function safeHref(text: string): string | null {
  try {
    const url = new URL(text.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function Primitive({ value }: { value: unknown }) {
  if (value === null) return <span className="text-ink-soft">null</span>;
  if (typeof value === "string") {
    const href = safeHref(value);
    const text = `"${value}"`;
    if (href) {
      return (
        <a href={href} target="_blank" rel="noreferrer noopener" className="break-all text-clear underline decoration-rule underline-offset-2 hover:decoration-clear">
          {text}
        </a>
      );
    }
    return <span className="break-all whitespace-pre-wrap">{text}</span>;
  }
  if (typeof value === "number") return <span className="text-clear">{String(value)}</span>;
  if (typeof value === "boolean") return <span className="text-leak">{String(value)}</span>;
  return <span>{String(value)}</span>;
}

function entriesOf(value: object): Array<[string, unknown]> {
  return Array.isArray(value) ? value.map((item, index) => [String(index), item]) : Object.entries(value);
}

function Fields({ value, depth }: { value: object; depth: number }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[minmax(6rem,max-content)_minmax(0,1fr)]">
      {entriesOf(value).map(([key, child]) => (
        <div key={key} className="contents">
          <dt className="text-ink-soft">{key}</dt>
          <dd className="min-w-0">
            <JsonView value={child} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function JsonView({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (typeof value !== "object" || value === null) return <Primitive value={value} />;
  const isArray = Array.isArray(value);
  const count = entriesOf(value).length;
  if (count === 0) return <span className="text-ink-soft">{isArray ? "[]" : "{}"}</span>;
  if (depth === 0) {
    return (
      <div className="font-mono text-sm">
        <Fields value={value} depth={depth} />
      </div>
    );
  }
  return (
    <details open={depth < 3} className="group">
      <summary className="cursor-pointer text-ink-soft select-none">
        {isArray ? `${count} ${count === 1 ? "item" : "items"}` : `${count} ${count === 1 ? "field" : "fields"}`}
      </summary>
      <div className="mt-1 border-l border-rule pl-3">
        <Fields value={value} depth={depth} />
      </div>
    </details>
  );
}
