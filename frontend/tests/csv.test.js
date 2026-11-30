import test from "node:test";
import assert from "node:assert/strict";
import { numericCell, parseCsv } from "../src/utils/csv.js";

test("parses ordinary CSV and quoted commas", () => {
  assert.deepEqual(parseCsv('name,value\nEV-1,2.5\n"EV, special",3.5'), [
    { name: "EV-1", value: "2.5" },
    { name: "EV, special", value: "3.5" },
  ]);
});

test("parses escaped quotes, embedded newlines and CRLF", () => {
  assert.deepEqual(parseCsv('label,note\r\nA,"quote ""inside"""\r\nB,"two\nlines"'), [
    { label: "A", note: 'quote "inside"' },
    { label: "B", note: "two\nlines" },
  ]);
});

test("strips a UTF-8 BOM and ignores blank lines", () => {
  assert.deepEqual(parseCsv(String.fromCharCode(0xfeff) + 'a,b\n1,2\n\n'), [{ a: "1", b: "2" }]);
});

test("rejects malformed and empty-header CSV", () => {
  assert.throws(() => parseCsv('a,b\n1,"unfinished'), /unterminated/);
  assert.throws(() => parseCsv('a,\n1,2'), /empty column/);
});

test("numericCell safely handles numeric and missing values", () => {
  assert.equal(numericCell({ score: "2.75" }, "score"), 2.75);
  assert.equal(numericCell({ score: "NaN" }, "score"), null);
  assert.equal(numericCell({}, "score"), null);
});
