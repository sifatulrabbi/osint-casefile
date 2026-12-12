import { Link } from "react-router";
import { JobCard } from "./JobCard";
import { useJobs } from "./JobsContext";

export function JobsPage() {
  const jobs = useJobs();
  return (
    <section aria-labelledby="jobs-title" className="space-y-6">
      <div>
        <h2 id="jobs-title" className="text-2xl font-bold tracking-tight">
          Background jobs
        </h2>
        <p className="mt-1 max-w-prose text-ink-soft">
          Deep breach searches and footprints keep running while you use the rest of the app, and resume if you reload. The API keeps each job for 30 minutes.
        </p>
      </div>
      {jobs.length === 0 ? (
        <p className="text-ink-soft">
          No jobs yet. Tick Deep breach search or Footprint on the <Link to="/" className="underline underline-offset-2">search page</Link> to start one.
        </p>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      )}
    </section>
  );
}
