const playground = "https://github.com/documentdb/documentdb-playground";
const reportPath = "compatibility-data/site/status.json";

export const reportSource = `${playground}/blob/${reportPath}`;
export const methodology = `${playground}/tree/main/compatibility#coverage`;
const reportEndpoint = `https://raw.githubusercontent.com/documentdb/documentdb-playground/refs/heads/${reportPath}`;

export const evidenceStates = ["Working", "Failing", "Stale", "Not tested"] as const;
export type Evidence = (typeof evidenceStates)[number];

export type Result = {
  integration: string;
  integration_label: string;
  repository: string;
  documentdb_version: string;
  documentdb_release_tag: string;
  upstream_version: string;
  profile: string;
  demonstration: boolean;
  state: Evidence;
  previous_state: Evidence;
  freshness_days: number;
  conclusive_at: string | null;
  last_attempt: string | null;
  latest_attempt_state: Evidence;
  run_url: string | null;
  error: string | null;
  passed: number;
  expected: number;
  scenarios: string[];
};

type Workflow = {
  conclusion: string;
  started_at: string;
  run_url: string;
  errors: string[];
};

export type Report = {
  preview: boolean;
  latest_workflow: Workflow | null;
  integrations: Result[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isText);
}

function isHttpsUrl(value: unknown): value is string {
  return isText(value) && URL.canParse(value) && new URL(value).protocol === "https:";
}

function isDate(value: unknown): value is string {
  return isText(value) && Number.isFinite(Date.parse(value));
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isEvidence(value: unknown): value is Evidence {
  return evidenceStates.some((state) => state === value);
}

function isResult(value: unknown): value is Result {
  if (!isRecord(value)) return false;
  return isText(value.integration) &&
    isText(value.integration_label) &&
    isHttpsUrl(value.repository) &&
    isText(value.documentdb_version) &&
    isText(value.documentdb_release_tag) &&
    isText(value.upstream_version) &&
    isText(value.profile) &&
    typeof value.demonstration === "boolean" &&
    isEvidence(value.state) &&
    isEvidence(value.previous_state) &&
    isCount(value.freshness_days) &&
    (value.conclusive_at === null || isDate(value.conclusive_at)) &&
    (value.last_attempt === null || isDate(value.last_attempt)) &&
    isEvidence(value.latest_attempt_state) &&
    (value.run_url === null || isHttpsUrl(value.run_url)) &&
    (value.error === null || typeof value.error === "string") &&
    isCount(value.passed) &&
    isCount(value.expected) &&
    value.passed <= value.expected &&
    isTextList(value.scenarios);
}

function isWorkflow(value: unknown): value is Workflow {
  return isRecord(value) && isText(value.conclusion) && isDate(value.started_at) &&
    isHttpsUrl(value.run_url) && isTextList(value.errors);
}

export async function fetchReport(signal: AbortSignal): Promise<Report> {
  const response = await fetch(reportEndpoint, { signal, cache: "no-cache" });
  if (!response.ok) throw new Error("Compatibility report request failed");
  return parseReport(await response.json());
}

export function parseReport(value: unknown): Report {
  if (
    !isRecord(value) || value.schema_version !== 1 || typeof value.preview !== "boolean" ||
    (value.latest_workflow !== null && !isWorkflow(value.latest_workflow)) ||
    !Array.isArray(value.integrations) || !value.integrations.every(isResult)
  ) {
    throw new Error("Unsupported compatibility report");
  }
  return {
    preview: value.preview,
    latest_workflow: value.latest_workflow,
    integrations: value.integrations.filter((result) => !result.demonstration),
  };
}

export function getEvidence(result: Result, now: number): Evidence {
  if (
    result.conclusive_at &&
    now - Date.parse(result.conclusive_at) > result.freshness_days * 86_400_000
  ) {
    return "Stale";
  }
  return result.state;
}

export const compareVersions = new Intl.Collator("en", { numeric: true }).compare;

export function filterResults(
  results: Result[],
  { query, release, evidence }: { query: string; release: string; evidence: string },
  now: number,
): Result[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return results.filter((result) => {
    if (release && result.documentdb_version !== release) return false;
    if (evidence && getEvidence(result, now) !== evidence) return false;
    const text = [
      result.integration,
      result.integration_label,
      result.upstream_version,
      result.profile,
      result.documentdb_release_tag,
      result.documentdb_version,
      new URL(result.repository).pathname,
    ].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  }).sort((a, b) =>
    a.integration_label.localeCompare(b.integration_label) ||
    compareVersions(b.documentdb_version, a.documentdb_version) ||
    compareVersions(b.upstream_version, a.upstream_version) ||
    a.profile.localeCompare(b.profile),
  );
}
