import test from "node:test";
import assert from "node:assert/strict";
import { compareResearchExperiments } from "./researchExperimentComparison.js";

const group = (id, name, peak, overrides = {}) => ({
  id, name, data_provenance: "synthetic_demo", algorithm_version: "phase1",
  metrics: {
    per_run: [
      { run_id: id * 10 + 1, ev_count: 12, site_limit_kw: 118, slot_minutes: 15 },
      { run_id: id * 10 + 2, ev_count: 12, site_limit_kw: 118, slot_minutes: 15 },
    ],
    distributions: {
      peak_reduction_kw: { mean: peak, count: 2, sample_stddev: 1 },
      mean_fulfillment_percent: { mean: 90, count: 2 },
      peak_grid_import_kw: { mean: 80, count: 2 },
      unmet_energy_kwh: { mean: 2, count: 2 },
    },
  }, ...overrides,
});

test("compares group means and reports second-minus-first deltas", () => {
  const result = compareResearchExperiments(group(1, "A", 10), group(2, "B", 14));
  assert.equal(result.comparable, true);
  assert.equal(result.sameConfigurationProfile, true);
  assert.equal(result.metrics[0].difference, 4);
  assert.equal(result.metrics[0].leftCount, 2);
});

test("flags provenance, algorithm and configuration differences", () => {
  const result = compareResearchExperiments(group(1, "A", 10), group(2, "B", 14, {
    data_provenance: "measured", algorithm_version: "phase2",
    metrics: {
      per_run: [{ run_id: 21, ev_count: 24, site_limit_kw: 200, slot_minutes: 30 }],
      distributions: { peak_reduction_kw: { mean: 14, count: 1 } },
    },
  }));
  assert.equal(result.comparable, false);
  assert.equal(result.sameConfigurationProfile, false);
  assert.equal(result.warnings.length, 5);
});

test("flags missing configuration metadata instead of assuming compatibility", () => {
  const left = group(1, "A", 10);
  delete left.metrics.per_run;
  const result = compareResearchExperiments(left, group(2, "B", 14));
  assert.equal(result.configurationKnown, false);
  assert.equal(result.comparable, false);
});

test("preserves missing distribution values", () => {
  const left = group(1, "A", 10);
  left.metrics.distributions.unmet_energy_kwh.mean = null;
  const result = compareResearchExperiments(left, group(2, "B", 14));
  assert.equal(result.metrics[3].left, null);
  assert.equal(result.metrics[3].difference, null);
});

test("rejects identical experiment selections", () => {
  const item = group(1, "A", 10);
  assert.throws(() => compareResearchExperiments(item, item), /two different/);
});
