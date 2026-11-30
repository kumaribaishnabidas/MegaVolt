import test from "node:test";
import assert from "node:assert/strict";
import {
  activeFilterCount,
  filterRuns,
  runMatches,
  sortRuns,
  uniqueValues,
} from "../src/utils/simulationHistory.js";

const runs = [
  {
    id: 1,
    created_at: "2026-12-01T10:00:00Z",
    simulation_type: "synthetic_scenario",
    data_provenance: "synthetic_demo",
    status: "OPTIMAL",
    metrics: { peak_reduction_kw: 5.5, total_energy_unmet_kwh: 0.2, completion_rate_percent: 98.4 },
  },
  {
    id: 2,
    created_at: "2026-12-02T10:00:00Z",
    simulation_type: "user_managed_scenario",
    data_provenance: "user_supplied_unverified",
    status: "FEASIBLE",
    metrics: { peak_reduction_kw: 12.1, total_energy_unmet_kwh: 1.5, completion_rate_percent: 88.2 },
  },
  {
    id: 3,
    created_at: "2026-11-30T10:00:00Z",
    simulation_type: "synthetic_scenario",
    data_provenance: "synthetic_demo",
    status: "OPTIMAL",
    metrics: { peak_reduction_kw: 2.4, total_energy_unmet_kwh: 0, completion_rate_percent: 100 },
  },
];

test("search matches run identifiers, status and provenance", () => {
  assert.equal(runMatches(runs[0], { search: "1" }), true);
  assert.equal(runMatches(runs[1], { search: "#2" }), true);
  assert.equal(runMatches(runs[1], { search: "feasible" }), true);
  assert.equal(runMatches(runs[1], { search: "user_supplied" }), true);
  assert.equal(runMatches(runs[0], { search: "no-such-run" }), false);
});

test("type and status filters combine", () => {
  const filtered = filterRuns(runs, { search: "", simulationType: "synthetic_scenario", status: "OPTIMAL" });
  assert.deepEqual(filtered.map((run) => run.id), [1, 3]);
  assert.equal(activeFilterCount({ search: "", simulationType: "synthetic_scenario", status: "OPTIMAL" }), 2);
  assert.equal(activeFilterCount({ search: " run ", simulationType: "all", status: "all" }), 1);
});

test("sorting by date and performance metrics is deterministic", () => {
  assert.deepEqual(sortRuns(runs, "date_desc").map((run) => run.id), [2, 1, 3]);
  assert.deepEqual(sortRuns(runs, "date_asc").map((run) => run.id), [3, 1, 2]);
  assert.deepEqual(sortRuns(runs, "reduction_desc").map((run) => run.id), [2, 1, 3]);
  assert.deepEqual(sortRuns(runs, "unmet_asc").map((run) => run.id), [3, 1, 2]);
  assert.deepEqual(sortRuns(runs, "completion_desc").map((run) => run.id), [3, 1, 2]);
});

test("missing metrics sort last without throwing", () => {
  const withMissing = [...runs, { id: 4, created_at: "2026-12-03T10:00:00Z", status: "FEASIBLE", metrics: {} }];
  assert.equal(sortRuns(withMissing, "unmet_asc")[0].id, 3);
  assert.equal(sortRuns(withMissing, "unmet_asc").at(-1).id, 4);
  assert.deepEqual(sortRuns(undefined), []);
});

test("unique filter values ignore blanks", () => {
  assert.deepEqual(uniqueValues(runs, "status"), ["FEASIBLE", "OPTIMAL"]);
  assert.deepEqual(uniqueValues(runs, "simulation_type"), ["synthetic_scenario", "user_managed_scenario"]);
  assert.deepEqual(uniqueValues(null, "status"), []);
});
