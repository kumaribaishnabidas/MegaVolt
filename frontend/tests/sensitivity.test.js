import test from "node:test";
import assert from "node:assert/strict";
import { buildSiteLimitSweep } from "../src/utils/sensitivity.js";

test("builds an ordered symmetric site-limit sweep", () => {
  assert.deepEqual(buildSiteLimitSweep(100, 10, 5), [80, 90, 100, 110, 120]);
});

test("supports three and seven point experiments", () => {
  assert.deepEqual(buildSiteLimitSweep(40, 5, 3), [35, 40, 45]);
  assert.equal(buildSiteLimitSweep(50, 2.5, 7).length, 7);
});

test("rejects a sweep that crosses a non-positive scheduling ceiling", () => {
  assert.throws(() => buildSiteLimitSweep(2, 5, 3), /non-positive site ceiling/);
});

test("rejects invalid sensitivity parameters", () => {
  assert.throws(() => buildSiteLimitSweep(0, 5, 3), /Base site limit/);
  assert.throws(() => buildSiteLimitSweep(20, 0, 3), /step/);
  assert.throws(() => buildSiteLimitSweep(20, 5, 4), /3, 5 or 7/);
});
