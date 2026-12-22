import { describe, expect, it } from "vitest";
import { filterResults, getEvidence, parseReport, type Result } from "../app/compatibility/report";

const row: Result = {
  integration: "nodejs",
  integration_label: "mongodb-node",
  repository: "https://github.com/mongodb/node-mongodb-native",
  documentdb_version: "1.2.0",
  documentdb_release_tag: "v1.2-0",
  upstream_version: "7.7.0",
  profile: "node24-linux-x64-async",
  demonstration: false,
  state: "Working",
  previous_state: "Working",
  freshness_days: 7,
  conclusive_at: "2026-12-22T12:57:21.275000+00:00",
  last_attempt: "2026-12-23T12:57:21Z",
  latest_attempt_state: "Not tested",
  run_url: "https://github.com/documentdb/documentdb-playground/actions/runs/123",
  error: "No validated profile result in this workflow attempt",
  passed: 1,
  expected: 1,
  scenarios: ["test_authenticated_ping"],
};

const report = { schema_version: 1, preview: false, latest_workflow: null, integrations: [row] };
const recent = Date.parse("2026-12-23T13:00:00Z");
const stale = Date.parse("2026-12-29T12:57:21.276Z");

describe("compatibility reports", () => {
  it("accepts an unpublished report and excludes intentional failure demonstrations", () => {
    expect(parseReport({ ...report, integrations: [] }).integrations).toEqual([]);
    expect(parseReport({
      ...report,
      integrations: [row, { ...row, demonstration: true, state: "Failing" }],
    }).integrations).toEqual([row]);
  });

  it("rejects malformed or unsupported evidence rather than displaying it as a valid report", () => {
    expect(() => parseReport({ ...report, schema_version: 2 })).toThrow();
    expect(() => parseReport({ ...report, integrations: [{ ...row, passed: 2 }] })).toThrow();
    expect(() => parseReport({ ...report, integrations: [{ ...row, run_url: "javascript:alert(1)" }] })).toThrow();
  });

  it("retains conclusive evidence after an incomplete attempt and ages it from the conclusive timestamp", () => {
    expect(getEvidence(row, recent)).toBe("Working");
    expect(getEvidence(row, stale - 1)).toBe("Working");
    expect(getEvidence(row, stale)).toBe("Stale");
    expect(getEvidence({ ...row, state: "Stale" }, recent)).toBe("Stale");
    expect(getEvidence({ ...row, state: "Not tested", conclusive_at: null }, stale)).toBe("Not tested");
  });

  it("keeps version pairs and profiles distinct and combines search, release, and evidence filters", () => {
    const older = { ...row, documentdb_version: "0.117.0", documentdb_release_tag: "v0.117-0" };
    const newer = { ...row, documentdb_version: "1.10.0", documentdb_release_tag: "v1.10-0" };
    const otherProfile = { ...row, profile: "node24-linux-x64-sync" };
    const rows = [older, row, newer, otherProfile];
    expect(filterResults(rows, { query: "", release: "", evidence: "" }, recent))
      .toEqual([newer, row, otherProfile, older]);
    expect(filterResults(rows, { query: "NODE-MONGODB-NATIVE   ASYNC", release: "1.2.0", evidence: "Stale" }, stale))
      .toEqual([row]);
    expect(filterResults(rows, { query: "", release: "", evidence: "Working" }, stale)).toEqual([]);
  });
});
