import test from "node:test";
import assert from "node:assert/strict";
import { energySensitivityCsv, energySensitivityJson } from "./energySensitivityExport.js";

const payload = {
  building_load_kw: [5, 6],
  ev_charge_kw: [2, 3],
  solar_generation_kw: [0, 4],
  tariff_per_kwh: [5, 8],
  carbon_intensity_kg_per_kwh: [0.5, 0.4],
  slot_minutes: 60,
};
const result = {
  combination_count: 1,
  combinations: [{
    solar_factor: 1, tariff_factor: 1, carbon_factor: 1,
    total_solar_energy_kwh: 4, total_grid_energy_kwh: 12,
    peak_grid_import_kw: 7, estimated_grid_cost: 84,
    estimated_grid_emissions_kg_co2e: 4.8, final_battery_soc_kwh: 0,
  }],
  assumption_note: "User-supplied estimates only.",
  optimizer_schedule_modified: false,
};

test("sensitivity CSV includes input slots, scenario rows and provenance note", () => {
  const csv = energySensitivityCsv(payload, result, "fixed");
  assert.match(csv, /input_slot/);
  assert.match(csv, /scenario/);
  assert.match(csv, /User-supplied estimates only/);
  assert.match(csv, /estimated_grid_emissions_kg_co2e/);
  assert.equal(csv.split("\\r\\n").length, 5);
});

test("sensitivity CSV protects spreadsheet formula injection and escapes quotes", () => {
  const hostile = { ...result, assumption_note: '=HYPERLINK("x","open")' };
  const csv = energySensitivityCsv(payload, hostile, "fixed");
  assert.match(csv, /"'=HYPERLINK\(""x"",""open""\)"/);
});

test("sensitivity JSON preserves schema, inputs, results and caveats", () => {
  const json = JSON.parse(energySensitivityJson(payload, result, "fixed"));
  assert.equal(json.export_schema, "megavolt.energy-sensitivity.v1");
  assert.deepEqual(json.inputs.building_load_kw, [5, 6]);
  assert.equal(json.result.combination_count, 1);
  assert.equal(json.interpretation.measured_site_data, false);
});

test("exports reject missing analysis data", () => {
  assert.throws(() => energySensitivityCsv(payload, null), /completed sensitivity result/);
  assert.throws(() => energySensitivityJson(null, result), /input assumptions/);
});
