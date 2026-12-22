"use client";

import { useEffect, useState } from "react";
import {
  compareVersions,
  evidenceStates,
  fetchReport,
  filterResults,
  getEvidence,
  reportSource,
  type Evidence,
  type Report,
  type Result,
} from "./report";

const evidenceColors: Record<Evidence, string> = {
  Working: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  Failing: "border-red-500/30 bg-red-500/10 text-red-300",
  Stale: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  "Not tested": "border-neutral-600 bg-neutral-800 text-neutral-300",
};

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

const controlClass = "mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-sm text-neutral-100 focus-visible:outline-2 focus-visible:outline-blue-400";
const linkClass = "font-medium text-blue-300 underline underline-offset-4 hover:text-blue-200";
const buttonClass = "cursor-pointer rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm font-medium text-neutral-100 hover:border-neutral-500 hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-blue-400";

function RunTime({ value }: { value: string | null }) {
  return value
    ? <time dateTime={value}>{dateFormat.format(new Date(value))} UTC</time>
    : <span>None</span>;
}

function EvidenceBadge({ state }: { state: Evidence }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${evidenceColors[state]}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {state}
    </span>
  );
}

function ResultCard({ result, evidence }: { result: Result; evidence: Evidence }) {
  return (
    <article className="min-w-0 rounded-xl border border-neutral-800 bg-neutral-900/80">
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xl font-semibold break-words">
              <a href={result.repository} className="hover:text-blue-300 hover:underline">{result.integration_label}</a>
            </h3>
            <p className="mt-1 font-mono text-xs break-all text-neutral-400">{result.profile}</p>
          </div>
          <div className="text-right">
            <EvidenceBadge state={evidence} />
            {evidence === "Stale" && (
              <p className="mt-1 text-xs text-neutral-400">Last conclusive: {result.previous_state}</p>
            )}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 rounded-lg bg-neutral-950/80 px-3 py-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-neutral-400">Client version</dt>
            <dd className="mt-1 font-medium break-words">{result.upstream_version}</dd>
          </div>
          <div>
            <dt className="text-neutral-400">DocumentDB release</dt>
            <dd className="mt-1 font-medium break-words">{result.documentdb_release_tag}</dd>
          </div>
          <div>
            <dt className="text-neutral-400">Scenarios passed</dt>
            <dd className="mt-1 font-medium tabular-nums">{result.passed} / {result.expected}</dd>
          </div>
        </dl>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-neutral-400">Last conclusive result</dt>
            <dd className="mt-1 text-neutral-200"><RunTime value={result.conclusive_at} /></dd>
          </div>
          <div>
            <dt className="text-neutral-400">Latest attempt</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <strong className="font-medium">{result.latest_attempt_state}</strong>
              {result.last_attempt && (
                <span className="text-neutral-400"><RunTime value={result.last_attempt} /></span>
              )}
            </dd>
          </div>
        </dl>
        {result.error && (
          <p className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm break-words text-amber-200">
            <strong>Latest attempt diagnostic:</strong> {result.error}
          </p>
        )}
      </div>
      {(result.scenarios.length > 0 || result.run_url) && (
        <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3 border-t border-neutral-800 px-5 py-3 text-sm">
          {result.scenarios.length > 0 && (
            <details className="min-w-0 grow">
              <summary className="w-fit cursor-pointer font-medium text-neutral-200 hover:text-white">
                Scenarios ({result.scenarios.length})
              </summary>
              <ul className="mt-3 list-disc space-y-1 pl-5 font-mono text-xs break-words text-neutral-300">
                {result.scenarios.map((scenario) => <li key={scenario}>{scenario}</li>)}
              </ul>
            </details>
          )}
          {result.run_url && <a href={result.run_url} className={linkClass}>View latest run</a>}
        </div>
      )}
    </article>
  );
}

type LoadState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; report: Report };
const emptyFilters = { query: "", release: "", evidence: "" };

export default function CompatibilityDashboard() {
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const [request, setRequest] = useState(0);
  const [filters, setFilters] = useState(emptyFilters);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    fetchReport(signal).then((report) => {
      if (controller.signal.aborted) return;
      setNow(Date.now());
      setLoad({ kind: "ready", report });
    }).catch(() => {
      if (!controller.signal.aborted) setLoad({ kind: "error" });
    });
    return () => controller.abort();
  }, [request]);

  useEffect(() => {
    if (load.kind !== "ready") return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [load.kind]);

  const report = load.kind === "ready" ? load.report : null;
  const results = report?.integrations ?? [];
  const workflow = report?.latest_workflow;
  const releases = Array.from(new Map(
    results.map((result) => [result.documentdb_version, result.documentdb_release_tag]),
  )).sort(([a], [b]) => compareVersions(b, a));
  const visible = filterResults(results, filters, now);
  const counts = { Working: 0, Failing: 0, Stale: 0, "Not tested": 0 };
  for (const result of results) counts[getEvidence(result, now)]++;

  return (
    <section aria-label="Compatibility results" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {load.kind === "loading" && (
        <p role="status" className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-neutral-300">
          Loading compatibility results...
        </p>
      )}
      {load.kind === "error" && (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
          <p role="alert" className="text-neutral-200">Could not load the compatibility report.</p>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <button type="button" className={buttonClass} onClick={() => {
              setLoad({ kind: "loading" });
              setRequest((attempt) => attempt + 1);
            }}>Try again</button>
            <a href={reportSource} className={linkClass}>View report on GitHub</a>
          </div>
        </div>
      )}
      {report && (
        <>
          <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">Latest workflow</h2>
                <p className="mt-1 text-sm text-neutral-300">
                  {workflow ? <>Started <RunTime value={workflow.started_at} /> &middot; <span className="capitalize">{workflow.conclusion.replaceAll("_", " ")}</span></>
                    : "No completed workflow has been published."}
                </p>
              </div>
              {workflow && <a href={workflow.run_url} className={`text-sm ${linkClass}`}>View workflow</a>}
            </div>
            {report.preview && <p className="mt-3 text-sm text-amber-200">Preview report</p>}
            {workflow && workflow.errors.length > 0 && (
              <div className="mt-3 text-sm break-words text-amber-200">
                <p className="font-semibold">Workflow diagnostics</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {workflow.errors.map((error, index) => <li key={index}>{error}</li>)}
                </ul>
              </div>
            )}
          </div>
          {results.length === 0 ? (
            <p role="status" className="mt-6 text-neutral-300">No compatibility results have been published yet.</p>
          ) : (
            <>
              <dl aria-label="Evidence summary across all published results" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {evidenceStates.map((state) => (
                  <div key={state} className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
                    <dt><EvidenceBadge state={state} /></dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums">{counts[state]}</dd>
                  </div>
                ))}
              </dl>
              <h2 className="mt-6 text-2xl font-semibold tracking-tight">Tested integrations</h2>
              <p className="mt-2 text-sm text-neutral-300">
                The status badge reflects the last conclusive evidence. A newer attempt may not have completed the tests.
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
                <label className="text-sm font-medium text-neutral-200">
                  Search integrations
                  <input type="search" placeholder="Name, version, or profile" value={filters.query} className={controlClass}
                    onChange={(event) => setFilters({ ...filters, query: event.target.value })} />
                </label>
                <label className="text-sm font-medium text-neutral-200">
                  DocumentDB release
                  <select value={filters.release} className={controlClass}
                    onChange={(event) => setFilters({ ...filters, release: event.target.value })}>
                    <option value="">All releases</option>
                    {releases.map(([version, tag]) => <option key={version} value={version}>{tag}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-neutral-200">
                  Evidence status
                  <select value={filters.evidence} className={controlClass}
                    onChange={(event) => setFilters({ ...filters, evidence: event.target.value })}>
                    <option value="">All statuses</option>
                    {evidenceStates.map((state) => <option key={state}>{state}</option>)}
                  </select>
                </label>
              </div>
              <div className="my-3 flex min-h-9 flex-wrap items-center justify-between gap-3">
                <p role="status" className="text-sm text-neutral-400">
                  Showing {visible.length} of {results.length} results
                </p>
                {(filters.query || filters.release || filters.evidence) && (
                  <button type="button" className={buttonClass} onClick={() => setFilters(emptyFilters)}>Clear filters</button>
                )}
              </div>
              {visible.length === 0 ? (
                <p className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-neutral-300">
                  No results match these filters.
                </p>
              ) : (
                <div className="grid items-start gap-4 lg:grid-cols-2">
                  {visible.map((result) => (
                    <ResultCard
                      key={JSON.stringify([result.integration, result.documentdb_version, result.upstream_version, result.profile])}
                      result={result}
                      evidence={getEvidence(result, now)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
