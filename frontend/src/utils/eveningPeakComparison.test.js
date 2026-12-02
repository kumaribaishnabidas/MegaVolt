import test from "node:test";
import assert from "node:assert/strict";
import { compareEveningPeakRuns } from "./eveningPeakComparison.js";

function run(id, overrides = {}) {
  const base = {
    id, name: "Run " + id, scenario: "apartment", schema_version: "megavolt.evening-peak-benchmark.v1",
    solver_seed: 20261202,
    configuration: { ev_count: 12, transformer_rating_kva: 160, site_grid_import_ceiling_kw: 118, time_window: { slot_minutes: 15, slot_count: 16 } },
    metrics: {
      peak_reduction_kw: 14,
      peak_reduction_percent: 11.5,
      unmanaged: { peak_total_load_kw: 130, peak_transformer_loading_percent: 90, max_phase_imbalance_percent: 5, max_estimated_voltage_drop_percent: 2, max_estimated_hotspot_temperature_c: 90 },
      coordinated: { peak_total_load_kw: 116, peak_transformer_loading_percent: 80, max_phase_imbalance_percent: 3, max_estimated_voltage_drop_percent: 1.5, max_estimated_hotspot_temperature_c: 85 },
      energy_delivered_kwh: 100, energy_unmet_kwh: 4,
    },
    ...overrides,
  };
  return base;
}

test("matching configurations produce descriptive metric deltas", () => {
  const result = compareEveningPeakRuns(run(1), run(2, { metrics: { ...run(2).metrics, peak_reduction_kw: 18 } }));
  assert.equal(result.comparable, true);
  assert.equal(result.metrics.find((metric) => metric.key === "peak_reduction_kw").difference, 4);
  assert.equal(result.metrics.find((metric) => metric.key === "energy_unmet_kwh").difference, 0);
});

test("different site ceilings are flagged but metric deltas remain available", () => {
  const right = run(2, { configuration: { ...run(2).configuration, site_grid_import_ceiling_kw: 125 } });
  const result = compareEveningPeakRuns(run(1), right);
  assert.equal(result.comparable, false);
  assert.ok(result.reasons.some((reason) => reason.includes("Site import ceiling")));
  assert.ok(result.metrics.length > 0);
});

test("missing metric values remain unavailable", () => {
  const right = run(2, { metrics: { peak_reduction_kw: null } });
  const result = compareEveningPeakRuns(run(1), right);
  const metric = result.metrics.find((item) => item.key === "peak_reduction_kw");
  assert.equal(metric.right, null);
  assert.equal(metric.difference, null);
});

test("a run cannot be compared with itself", () => {
  const item = run(1);
  assert.equal(compareEveningPeakRuns(item, item).comparable, false);
});
