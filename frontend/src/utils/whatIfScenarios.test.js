import test from "node:test";
import assert from "node:assert/strict";
import { applyChargerPowerMultiplier, buildMultiVariableMatrix, scenarioCsvCell, scaleScenarioFleet } from "./whatIfScenarios.js";

const scenario = {
  site_limit_kw: 100,
  slot_minutes: 60,
  building_load_kw: [20, 30],
  evs: [
    { id: "EV-1", arrival_slot: 1, departure_slot: 2, required_energy_kwh: 6, max_power_kw: 7.2, priority: 1 },
    { id: "EV-2", arrival_slot: 0, departure_slot: 2, required_energy_kwh: 10, max_power_kw: 11, priority: 2 },
  ],
};

test("applies a supported charger-power multiplier without changing other request data", () => {
  const result = applyChargerPowerMultiplier(scenario, 0.5);
  assert.equal(result.evs[0].max_power_kw, 3.6);
  assert.equal(result.evs[1].max_power_kw, 5.5);
  assert.equal(result.evs[0].required_energy_kwh, 6);
  assert.equal(result.evs[1].priority, 2);
  assert.deepEqual(scenario.evs.map((ev) => ev.max_power_kw), [7.2, 11]);
});

test("rejects unsupported multipliers and missing EV inputs", () => {
  assert.throws(() => applyChargerPowerMultiplier(scenario, 0.8), /supported charger-power/);
  assert.throws(() => applyChargerPowerMultiplier({ evs: [] }, 1), /at least one EV/);
});

test("caps transformed charger power at the API validation ceiling", () => {
  const highPower = { evs: [{ id: "EV-HIGH", max_power_kw: 300 }] };
  assert.equal(applyChargerPowerMultiplier(highPower, 1.5).evs[0].max_power_kw, 350);
});

test("CSV cells escape quotes and protect spreadsheet formula prefixes", () => {
  assert.equal(scenarioCsvCell('=1+1'), '"\'=1+1"');
  assert.equal(scenarioCsvCell('site "A"'), '"site ""A"""');
});

test("scales fleet by deterministic request replication without mutating the source", () => {
  const result = scaleScenarioFleet(scenario, 2);
  assert.equal(result.evs.length, 4);
  assert.equal(result.evs[0].id, "EV-1");
  assert.equal(result.evs[2].required_energy_kwh, 6);
  assert.notEqual(result.evs[2].id, "EV-1");
  assert.equal(scenario.evs.length, 2);
});

test("rejects unsupported or over-limit fleet sizes", () => {
  assert.throws(() => scaleScenarioFleet(scenario, 1.25), /supported fleet-size/);
  assert.throws(() => scaleScenarioFleet({ evs: Array(200).fill(scenario.evs[0]) }, 3), /500 EV/);
});


test("builds a reproducible 3-variable matrix and enforces the run budget", () => {
  const matrix = buildMultiVariableMatrix([80, 100, 120]);
  assert.equal(matrix.length, 27);
  assert.deepEqual(matrix[0], { limit: 80, chargerPowerMultiplier: 0.75, fleetScaleFactor: 1 });
  assert.deepEqual(matrix.at(-1), { limit: 120, chargerPowerMultiplier: 1.25, fleetScaleFactor: 2 });
  assert.throws(() => buildMultiVariableMatrix([80, 90, 100, 110]), /limit is 27/);
  assert.throws(() => buildMultiVariableMatrix([]), /positive site ceiling/);
});
