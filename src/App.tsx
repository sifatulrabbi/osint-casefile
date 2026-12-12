import { NavLink, Route, Routes } from "react-router";
import { useJobs } from "./ui/JobsContext";
import { HistoryPage } from "./ui/HistoryPage";
import { JobsPage } from "./ui/JobsPage";
import { LookupsPage } from "./ui/LookupsPage";
import { QuotaBar } from "./ui/QuotaBar";
import { SearchPage } from "./ui/SearchPage";
import { TargetPage } from "./ui/TargetPage";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 pb-0.5 ${isActive ? "border-ink font-semibold" : "border-transparent text-ink-soft hover:text-ink"}`;

function JobsLink() {
  const running = useJobs().filter((j) => j.status === "starting" || j.status === "running").length;
  return (
    <NavLink to="/jobs" className={navClass}>
      Jobs
      {running > 0 && <span className="ml-1.5 rounded-full bg-clear px-1.5 text-xs font-semibold text-sheet">{running} running</span>}
    </NavLink>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<SearchPage />} />
      <Route path="/target/:kind/:value" element={<TargetPage />} />
      <Route path="/lookups" element={<LookupsPage />} />
      <Route path="/jobs" element={<JobsPage />} />
      <Route path="/history" element={<HistoryPage />} />
    </Routes>
  );
}

export function App() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-rule bg-sheet">
        <div className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-x-10 gap-y-2 px-6 py-3">
          <div className="flex items-baseline gap-8">
            <h1 className="text-lg font-bold tracking-tight">Casefile</h1>
            <nav aria-label="Main" className="flex gap-5 text-sm">
              <NavLink to="/" end className={navClass}>
                Search
              </NavLink>
              <NavLink to="/lookups" className={navClass}>
                All lookups
              </NavLink>
              <JobsLink />
              <NavLink to="/history" className={navClass}>
                History
              </NavLink>
            </nav>
          </div>
          <QuotaBar />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <AppRoutes />
      </main>
    </div>
  );
}
