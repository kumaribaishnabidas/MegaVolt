import test from "node:test";
import assert from "node:assert/strict";
import { compareResearchExperiments } from "./researchExperimentComparison.js";

const group = (id, name, peak, overrides = {}) => ({
  id, name, data_provenance: "synthetic_demo", algorithm_version: "phase1",
  metrics: { distributions: {
    peak_reduction_kw: { mean: peak, count: 3, sample_stddev: 1 },
    mean_fulfillment_percent: { mean: 90, count: 3 },
    peak_grid_import_kw: { mean: 80, count: 3 },
    unmet_energy_kwh: { mean: 2, count: 3 },
  } }, ...overrides,
});

test("compares group means and reports second-minus-first deltas", () => {
  const result = compareResearchExperiments(group(1, "A", 10), group(2, "B", 14));
  assert.equal(result.comparable, true);
  assert.equal(result.metrics[0].difference, 4);
  assert.equal(result.metrics[0].leftCount, 3);
});

test("flags provenance and algorithm differences", () => {
  const result = compareResearchExperiments(group(1, "A", 10), group(2, "B", 14, {
    data_provenance: "measured", algorithm_version: "phase2",
  }));
  assert.equal(result.comparable, false);
  assert.equal(result.warnings.length, 4);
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
