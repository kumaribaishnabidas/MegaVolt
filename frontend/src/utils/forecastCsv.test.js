import test from "node:test";
import assert from "node:assert/strict";
import { parseForecastCsv } from "./forecastCsv.js";

function csv(count = 16, separator = "\n") {
  return ["timestamp,load_kw", ...Array.from({ length: count }, (_, index) => `2026-01-${String(index + 1).padStart(2, "0")}T00:00:00Z,${index * 1.5}`)].join(separator);
}

test("parses timestamped load CSV with CRLF and BOM", () => {
  const result = parseForecastCsv("\uFEFF" + csv(16, "\r\n"));
  assert.equal(result.timestamps.length, 16);
  assert.equal(result.load_kw[3], 4.5);
});

test("supports quoted CSV fields and escaped quotes", () => {
  const result = parseForecastCsv('timestamp,load_kw,note\n' + Array.from({ length: 15 }, (_, i) => `"2026-02-${String(i + 1).padStart(2, "0")}T00:00:00Z",${i},"site ""A"""`).join("\n"));
  assert.equal(result.load_kw.length, 15);
});

test("rejects missing required headers", () => {
  assert.throws(() => parseForecastCsv("date,value\n2026-01-01,3"), /headers must include/);
});

test("rejects fewer than fifteen observations", () => {
  assert.throws(() => parseForecastCsv(csv(14)), /At least 15/);
});

test("rejects invalid or negative load values", () => {
  assert.throws(() => parseForecastCsv("timestamp,load_kw\n" + Array.from({ length: 14 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z,1`).concat("2026-01-15T00:00:00Z,-1").join("\n")), /non-negative/);
});

test("rejects unclosed quoted fields", () => {
  assert.throws(() => parseForecastCsv('timestamp,load_kw\n"2026-01-01T00:00:00Z,1'), /unclosed quoted/);
});
