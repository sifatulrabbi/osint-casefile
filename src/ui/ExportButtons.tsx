import { exportFileName, lookupCsv } from "../export/export";
import { download } from "./download";

type Subject = { kind: string; value: string };

const button = "underline underline-offset-2 hover:text-ink";

export function ExportButtons({ subject, title, data }: { subject: Subject; title: string; data: unknown }) {
  return (
    <>
      <button type="button" onClick={() => navigator.clipboard.writeText(JSON.stringify(data, null, 2))} className={button}>
        Copy JSON
      </button>
      <button
        type="button"
        onClick={() => download(exportFileName(subject, "json", title), "application/json", JSON.stringify(data, null, 2))}
        className={button}
        aria-label={`Download ${title} as JSON`}
      >
        Download JSON
      </button>
      <button
        type="button"
        onClick={() => download(exportFileName(subject, "csv", title), "text/csv", lookupCsv(data))}
        className={button}
        aria-label={`Download ${title} as CSV`}
      >
        Download CSV
      </button>
    </>
  );
}
