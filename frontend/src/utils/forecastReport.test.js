import test from "node:test";
import assert from "node:assert/strict";
import { buildForecastComparisonCsv } from "./forecastReport.js";

function makeRun(id, name, value) {
  return {
    id, name, created_at: "2026-12-02T10:00:00Z",
    dataset_sha256: "a".repeat(64), model_version: "trend-v1",
    configuration: { min_train_size: 24, horizon: 4, step_size: 4 },
    metrics: {},
    folds: [{
      fold: 1, training_slots: 24, test_start: "2026-01-02T00:00:00Z", test_end: "2026-01-02T03:00:00Z",
      linear_trend: { mae_kw: value, rmse_kw: value + 1, smape_percent: value + 2 },
      persistence_baseline: { mae_kw: value + 3, rmse_kw: value + 4, smape_percent: value + 5 },
    }],
  };
}

test("exports aggregate and fold metrics with baseline deltas", () => {
  const runs = [makeRun(1, "Baseline", 1), makeRun(2, "Candidate", 2)];
  const comparison = {
    metrics: [{ label: "Trend MAE", values: [{ runId: 1, value: 1 }, { runId: 2, value: 2 }] }],
  };
  const csv = buildForecastComparisonCsv(runs, comparison);
  assert.match(csv, /aggregate_metric/);
  assert.match(csv, /fold_metric/);
  assert.match(csv, /"Trend MAE","2","1"/);
  assert.match(csv, /"Trend RMSE","3"/);
});

test("quotes commas, quotes and formula-like values safely", () => {
  const runs = [makeRun(1, 'Site, "A"', 1), makeRun(2, "=HYPERLINK(1)", 2)];
  const csv = buildForecastComparisonCsv(runs, { metrics: [{ label: "Trend MAE", values: [{ runId: 1, value: 1 }, { runId: 2, value: 2 }] }] });
  assert.match(csv, /"Site, ""A"""/);
  assert.match(csv, /"'=HYPERLINK\(1\)"/);
});

test("requires at least two runs and a comparison", () => {
  assert.throws(() => buildForecastComparisonCsv([], null), /at least two/);
});
