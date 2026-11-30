import test from "node:test";
import assert from "node:assert/strict";
import { buildTimelineRows, formatPower, formatSlotTime } from "../src/utils/chargingTimeline.js";

test("slot labels respect each supported slot resolution", () => {
  assert.equal(formatSlotTime(0, 15), "00:00");
  assert.equal(formatSlotTime(3, 15), "00:45");
  assert.equal(formatSlotTime(3, 20), "01:00");
  assert.equal(formatSlotTime(2, 30), "01:00");
  assert.equal(formatSlotTime(25, 60), "01:00");
});

test("power labels remove redundant trailing zeroes", () => {
  assert.equal(formatPower(7.2), "7.2");
  assert.equal(formatPower(10), "10");
  assert.equal(formatPower(0.05), "0.05");
});

test("timeline rows expose active interval and energy outcomes", () => {
  const rows = buildTimelineRows({
    ev_charge_kw: { "APT-01": [0, 3.5, 3.5, 0], "APT-02": [0, 0, 0, 0] },
    ev_energy_delivered_kwh: { "APT-01": 3.5 },
    ev_energy_unmet_kwh: { "APT-01": 1.25, "APT-02": 2 },
  });
  assert.equal(rows.length, 2);
  assert.deepEqual(
    { first: rows[0].firstActiveSlot, last: rows[0].lastActiveSlot, delivered: rows[0].delivered, unmet: rows[0].unmet, max: rows[0].maxPower },
    { first: 1, last: 2, delivered: 3.5, unmet: 1.25, max: 3.5 },
  );
  assert.equal(rows[1].firstActiveSlot, -1);
  assert.equal(rows[1].lastActiveSlot, -1);
});

test("missing schedules safely produce no timeline rows", () => {
  assert.deepEqual(buildTimelineRows(null), []);
});
