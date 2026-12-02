import test from "node:test";
import assert from "node:assert/strict";

import { researchExperimentCsv, researchExperimentJson } from "./researchExport.js";

const experiment = {
  id: 7,
  name: "Repeated evening trials",
  description: "Synthetic comparison",
  algorithm_version: "phase1-cp-sat-v1",
  data_provenance: "synthetic_demo",
  run_count: 2,
  source_run_ids: [12, 15],
  metrics: {
    per_run: [
      {
        run_id: 12,
        created_at: "2026-12-01T10:00:00+00:00",
        solver_status: "OPTIMAL",
        data_provenance: "synthetic_demo",
        site_limit_kw: 50,
        slot_minutes: 60,
        ev_count: 4,
        metrics: { peak_reduction_kw: 8, mean_fulfillment_percent: 90 },
      },
    ],
    distributions: {
      peak_reduction_kw: {
        count: 1, mean: 8, median: 8, sample_stddev: null, min: 8, max: 8,
      },
    },
    runtime_seconds: null,
  },
};

test("research CSV includes provenance, per-run metrics and distribution statistics", () => {
  const csv = researchExperimentCsv(experiment, "2026-12-01T12:00:00Z");
  assert.match(csv, /synthetic_demo/);
  assert.match(csv, /run_metric/);
  assert.match(csv, /distribution/);
  assert.match(csv, /sample_stddev/);
  assert.match(csv, /peak_reduction_kw/);
  assert.match(csv, /2026-12-01T12:00:00Z/);
});

test("research CSV escapes quotes and protects spreadsheet formula cells", () => {
  const hostile = {
    ...experiment,
    name: '=HYPERLINK("https://example.invalid","open")',
  };
  const csv = researchExperimentCsv(hostile, "fixed");
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.invalid"",""open""\)"/);
});

test("research JSON preserves full experiment snapshot and export schema", () => {
  const json = JSON.parse(researchExperimentJson(experiment, "fixed"));
  assert.equal(json.export_schema, "megavolt.research-experiment.v1");
  assert.equal(json.exported_at, "fixed");
  assert.deepEqual(json.experiment.source_run_ids, [12, 15]);
  assert.equal(json.experiment.metrics.runtime_seconds, null);
});
