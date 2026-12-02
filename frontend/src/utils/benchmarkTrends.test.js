import test from "node:test";
import assert from "node:assert/strict";
import { buildBenchmarkTrend } from "./benchmarkTrends.js";

const run = (id, scenario, created_at, overrides = {}) => ({
  id, name: "Run " + id, scenario, created_at, solver_status: "OPTIMAL",
  data_provenance: "synthetic_demo",
  configuration: { ev_count: 12, transformer_rating_kva: 160, site_grid_import_ceiling_kw: 118 },
  metrics: {
    peak_reduction_kw: id * 2,
    coordinated: { peak_transformer_loading_percent: 70 + id },
    fairness: { jain_fairness_index: 0.9 },
    energy_unmet_kwh: id,
  },
  ...overrides,
});

test("sorts points chronologically and retains run metadata", () => {
  const trend = buildBenchmarkTrend([run(2, "apartment", "2026-12-02"), run(1, "apartment", "2026-12-01")], "peak_reduction_kw");
  assert.deepEqual(trend.points.map((point) => point.id), [1, 2]);
  assert.equal(trend.points[0].value, 2);
  assert.equal(trend.points[0].data_provenance, "synthetic_demo");
});

test("filters runs by scenario", () => {
  const trend = buildBenchmarkTrend([run(1, "apartment", "2026-12-01"), run(2, "it_park", "2026-12-02")], "peak_reduction_kw", "it_park");
  assert.deepEqual(trend.points.map((point) => point.id), [2]);
});

test("keeps unavailable and invalid metrics as null", () => {
  const trend = buildBenchmarkTrend([
    run(1, "apartment", "2026-12-01", { metrics: { peak_reduction_kw: null } }),
    run(2, "apartment", "2026-12-02", { metrics: { peak_reduction_kw: "NaN" } }),
  ], "peak_reduction_kw");
  assert.equal(trend.availableCount, 0);
  assert.deepEqual(trend.points.map((point) => point.value), [null, null]);
});

test("rejects unknown metric keys", () => {
  assert.throws(() => buildBenchmarkTrend([], "not-a-metric"), /Unsupported/);
});
