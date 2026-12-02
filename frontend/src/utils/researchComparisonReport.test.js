import test from "node:test";
import assert from "node:assert/strict";
import { buildResearchComparisonCsv, buildResearchComparisonPrintHtml } from "./researchComparisonReport.js";

const makeGroup = (id, name, provenance = "synthetic_demo") => ({
  id, name, description: "Study group", algorithm_version: "phase1",
  data_provenance: provenance, run_count: 2, source_run_ids: [id * 10, id * 10 + 1],
  created_at: "2026-12-02T08:00:00+05:30",
  metrics: {
    per_run: [{
      run_id: id * 10, created_at: "2026-12-02T07:00:00+05:30",
      solver_status: "OPTIMAL", data_provenance: provenance,
      site_limit_kw: 80, slot_minutes: 15, ev_count: 8,
      metrics: { peak_reduction_kw: 5 },
    }],
    distributions: {
      peak_reduction_kw: { count: 1, mean: 5, median: 5, sample_stddev: null, min: 5, max: 5 },
      unmet_energy_kwh: { count: 0, mean: null, median: null, sample_stddev: null, min: null, max: null },
    },
  },
});

const comparison = {
  comparable: true, warnings: ["Descriptive only."],
  metrics: [{
    key: "peak_reduction_kw", label: "Mean peak reduction", unit: "kW",
    left: 5, right: 8, difference: 3, leftCount: 1, rightCount: 1,
    leftStddev: null, rightStddev: null,
  }],
};

test("CSV contains group identity, source membership, assumptions and distributions", () => {
  const csv = buildResearchComparisonCsv(makeGroup(1, "A"), makeGroup(2, "B"), comparison, "fixed");
  assert.match(csv, /source_run_ids/);
  assert.match(csv, /10;11/);
  assert.match(csv, /run_metric/);
  assert.match(csv, /distribution/);
  assert.match(csv, /second_minus_first/);
  assert.match(csv, /fixed/);
});

test("CSV quotes text and neutralizes formula-like text fields", () => {
  const left = makeGroup(1, '=HYPERLINK("https://bad.invalid","x")');
  const csv = buildResearchComparisonCsv(left, makeGroup(2, "B"), comparison, "fixed");
  assert.match(csv, /"'=HYPERLINK(""https://bad.invalid"",""x"")"/);
});

test("CSV and print report preserve missing metrics as unavailable", () => {
  const left = makeGroup(1, "A");
  const csv = buildResearchComparisonCsv(left, makeGroup(2, "B"), comparison, "fixed");
  assert.match(csv, /""/);
  const html = buildResearchComparisonPrintHtml(left, makeGroup(2, "B"), comparison, "fixed");
  assert.match(html, /No distribution metrics saved|<td colspan='7'>No distribution metrics saved/);
});

test("print report escapes HTML in untrusted group names and includes limitations", () => {
  const left = makeGroup(1, "<script>alert(1)</script>");
  const html = buildResearchComparisonPrintHtml(left, makeGroup(2, "B"), comparison, "fixed");
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /not causal proof/);
});
