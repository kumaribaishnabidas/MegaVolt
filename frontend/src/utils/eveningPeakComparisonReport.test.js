import test from "node:test";
import assert from "node:assert/strict";
import { buildEveningPeakComparisonCsv } from "./eveningPeakComparisonReport.js";

const run = (id, name) => ({
  id, name, scenario: "apartment", solver_status: "OPTIMAL", solver_seed: 20261202,
  data_provenance: "synthetic_demo", commit_sha: "a".repeat(40),
  created_at: "2026-12-02T08:00:00Z",
});

test("exports metadata, assumptions, metrics and limitations", () => {
  const csv = buildEveningPeakComparisonCsv(run(1, "Baseline"), run(2, "Candidate"), {
    configuration: [{ label: "EV fleet size", left: 12, right: 12, matches: true }],
    metrics: [{ label: "Peak reduction", left: 12, right: 15, difference: 3, unit: "kW" }],
  });
  assert.match(csv, /"metadata","data_provenance","synthetic_demo","synthetic_demo"/);
  assert.match(csv, /"configuration","EV fleet size","12","12"/);
  assert.match(csv, /"metric","Peak reduction","12","15","3","kW"/);
  assert.match(csv, /"simplified screening estimates"/);
});

test("escapes spreadsheet formulas and CSV quotes", () => {
  const csv = buildEveningPeakComparisonCsv(run(1, "Baseline"), run(2, "=cmd"), {
    configuration: [], metrics: [{ label: 'Test, "metric"', left: 1, right: 2, difference: 1, unit: "kW" }],
  });
  assert.match(csv, /"'=cmd"/);
  assert.match(csv, /"Test, ""metric"""/);
});

test("rejects missing or identical run selections", () => {
  assert.throws(() => buildEveningPeakComparisonCsv(null, run(2, "B"), { metrics: [] }), /Choose two/);
  const same = run(1, "A");
  assert.throws(() => buildEveningPeakComparisonCsv(same, same, { metrics: [] }), /Choose two/);
});
