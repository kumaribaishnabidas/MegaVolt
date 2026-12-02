import test from "node:test";
import assert from "node:assert/strict";
import { compareForecastRuns } from "./forecastComparison.js";

function run(id, overrides = {}) {
  return {
    id, name: `Run ${id}`, dataset_sha256: "a".repeat(64),
    model_version: "trend-v1",
    configuration: { min_train_size: 24, horizon: 4, step_size: 4 },
    created_at: "2026-12-02T10:00:00Z",
    metrics: {
      linear_trend: { mae_kw: id, rmse_kw: id + 1, smape_percent: id + 2 },
      persistence_baseline: { mae_kw: id + 3, rmse_kw: id + 4, smape_percent: id + 5 },
    },
    ...overrides,
  };
}

test("marks same-data same-config runs as like-for-like", () => {
  const result = compareForecastRuns([run(1), run(2)]);
  assert.equal(result.comparability, "like-for-like");
  assert.equal(result.sameDataset, true);
  assert.equal(result.sameConfiguration, true);
  assert.equal(result.metrics[0].values[1].value, 2);
});

test("flags configuration or model version differences on same data", () => {
  const result = compareForecastRuns([run(1), run(2, { model_version: "trend-v2" })]);
  assert.equal(result.comparability, "same-dataset-different-setup");
  assert.equal(result.sameDataset, true);
  assert.equal(result.sameConfiguration, false);
});

test("flags different datasets even when configuration matches", () => {
  const result = compareForecastRuns([run(1), run(2, { dataset_sha256: "b".repeat(64) })]);
  assert.equal(result.comparability, "different-datasets");
  assert.equal(result.sameDataset, false);
});

test("requires at least two runs", () => {
  assert.throws(() => compareForecastRuns([run(1)]), /at least two/);
});


test("configuration comparison ignores object key insertion order", () => {
  const result = compareForecastRuns([
    run(1, { configuration: { min_train_size: 24, horizon: 4, step_size: 4 } }),
    run(2, { configuration: { step_size: 4, horizon: 4, min_train_size: 24 } }),
  ]);
  assert.equal(result.comparability, "like-for-like");
});
