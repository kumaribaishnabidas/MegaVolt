import test from "node:test";
import assert from "node:assert/strict";
import { analyzeResearchTrends, researchTrendCsv, researchTrendJson } from "./researchTrends.js";

function experiment(id, overrides = {}) {
  return {
    id,
    name: "Trial " + id,
    created_at: `2026-12-0${id}T10:00:00Z`,
    algorithm_version: "phase1-cp-sat-v1",
    data_provenance: "synthetic_demo",
    run_count: 2,
    metrics: {
      per_run: [
        { site_limit_kw: 50, slot_minutes: 60, ev_count: 4 },
        { site_limit_kw: 50, slot_minutes: 60, ev_count: 4 },
      ],
      distributions: { peak_reduction_kw: { mean: id * 2 }, unmet_energy_kwh: { mean: id } },
    },
    ...overrides,
  };
}

test("creates chronological trends only for groups with at least three matched experiments", () => {
  const result = analyzeResearchTrends([experiment(3), experiment(1), experiment(2)]);
  assert.equal(result.groups.length, 1);
  assert.deepEqual(result.groups[0].experiments.map((item) => item.id), [1, 2, 3]);
  assert.equal(result.groups[0].experiments[0].metrics.peak_reduction_kw, 2);
  assert.equal(result.excluded.length, 0);
});

test("separates incompatible configuration groups and explains insufficient group size", () => {
  const result = analyzeResearchTrends([
    experiment(1), experiment(2),
    experiment(3, { metrics: { per_run: [{ site_limit_kw: 75, slot_minutes: 60, ev_count: 4 }], distributions: {} } }),
  ]);
  assert.equal(result.groups.length, 0);
  assert.equal(result.excluded.length, 3);
  assert.ok(result.excluded.some((item) => item.reasons.some((reason) => reason.includes("Fewer than three"))));
});

test("excludes missing metadata and keeps unavailable metrics null", () => {
  const result = analyzeResearchTrends([
    experiment(1), experiment(2), experiment(3, { algorithm_version: "" }),
  ]);
  assert.equal(result.groups.length, 0);
  assert.ok(result.excluded.some((item) => item.reasons.some((reason) => reason.includes("Missing algorithm version"))));
});

test("missing metric means remain null inside an otherwise matched trend group", () => {
  const result = analyzeResearchTrends([
    experiment(1, { metrics: { per_run: [{ site_limit_kw: 50, slot_minutes: 60, ev_count: 4 }], distributions: {} } }),
    experiment(2),
    experiment(3),
  ]);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].experiments[0].metrics.peak_reduction_kw, null);
  assert.equal(result.groups[0].experiments[0].metrics.unmet_energy_kwh, null);
});

test("exports trend points and excluded reasons with safe CSV and versioned JSON", () => {
  const result = analyzeResearchTrends([
    experiment(1, { name: "=1+1" }), experiment(2), experiment(3),
  ]);
  const csv = researchTrendCsv(result, "fixed-time");
  assert.match(csv, /'=1\+1/);
  assert.match(csv, /trend_point/);
  const json = JSON.parse(researchTrendJson(result, "fixed-time"));
  assert.equal(json.export_schema, "megavolt.research-trends.v1");
  assert.equal(json.exported_at, "fixed-time");
});
