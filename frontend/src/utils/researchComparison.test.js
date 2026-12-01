import test from "node:test";
import assert from "node:assert/strict";
import { compareResearchExperiments } from "./researchComparison.js";

function experiment(id, overrides = {}) {
  return {
    id,
    algorithm_version: "cp-sat-v1",
    data_provenance: "synthetic",
    metrics: {
      per_run: [{ site_limit_kw: 100, slot_minutes: 60, ev_count: 8 }],
      distributions: {
        peak_reduction_kw: { mean: id === 1 ? 12 : 9 },
        mean_fulfillment_percent: { mean: 95 },
        unmet_energy_kwh: { mean: 2 },
      },
    },
    ...overrides,
  };
}

test("matched experiments return metric deltas and descriptive-only interpretation", () => {
  const result = compareResearchExperiments(experiment(1), experiment(2));
  assert.equal(result.comparable, true);
  assert.equal(result.leftRunCount, 1);
  assert.equal(result.rightRunCount, 1);
  assert.equal(result.metrics.find((item) => item.key === "peak_reduction_kw").difference, -3);
  assert.match(result.interpretation, /not a controlled trial/);
});

test("different site limits are flagged as not comparable", () => {
  const right = experiment(2, { metrics: { per_run: [{ site_limit_kw: 120, slot_minutes: 60, ev_count: 8 }], distributions: { peak_reduction_kw: { mean: 9 } } } });
  const result = compareResearchExperiments(experiment(1), right);
  assert.equal(result.comparable, false);
  assert.ok(result.reasons.some((reason) => reason.includes("Site limit")));
});

test("mixed configurations inside one experiment are flagged", () => {
  const left = experiment(1, { metrics: { per_run: [
    { site_limit_kw: 100, slot_minutes: 60, ev_count: 8 },
    { site_limit_kw: 100, slot_minutes: 30, ev_count: 8 },
  ], distributions: {} } });
  const result = compareResearchExperiments(left, experiment(2));
  assert.equal(result.comparable, false);
  assert.ok(result.reasons.some((reason) => reason.includes("mixed site limits")));
});

test("missing metrics stay unavailable rather than becoming zero", () => {
  const result = compareResearchExperiments(experiment(1), experiment(2, { metrics: { per_run: [{ site_limit_kw: 100, slot_minutes: 60, ev_count: 8 }], distributions: {} } }));
  const metric = result.metrics.find((item) => item.key === "peak_reduction_kw");
  assert.equal(metric.left, 12);
  assert.equal(metric.right, null);
  assert.equal(metric.difference, null);
});

test("same experiment cannot be compared against itself", () => {
  const item = experiment(1);
  assert.equal(compareResearchExperiments(item, item).comparable, false);
});

test("missing configuration metadata prevents a false compatibility match", () => {
  const left = experiment(1, { algorithm_version: "", data_provenance: null, metrics: { per_run: [{ ev_count: 8 }], distributions: {} } });
  const right = experiment(2, { algorithm_version: "", data_provenance: null, metrics: { per_run: [{ ev_count: 8 }], distributions: {} } });
  const result = compareResearchExperiments(left, right);
  assert.equal(result.comparable, false);
  assert.ok(result.reasons.some((reason) => reason.includes("Missing algorithm version")));
  assert.ok(result.reasons.some((reason) => reason.includes("lack site limit")));
});
