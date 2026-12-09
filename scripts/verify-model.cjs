"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {ABALONE_COLUMNS, predictRings} = require("../app/src/main/assets/model.js");
const model = require("../app/src/main/assets/model.json");
const report = require("../app/src/main/assets/report.json");
const rows = fs.readFileSync(path.join(__dirname, "../results/test_predictions.csv"), "utf8")
  .trim().split(/\r?\n/);
const [headers, ...test] = rows.map(line => line.split(","));
const samples = test.map(row => Object.fromEntries(headers.map((name, i) => [name, row[i]])));
assert.equal(samples.length, report.test);
assert.ok(report.demo.length >= 5);
const splitRows = fs.readFileSync(path.join(__dirname, "../results/split.csv"), "utf8")
  .trim().split(/\r?\n/).slice(1).map(line => line.split(","));
const split = new Map(splitRows);
assert.equal(split.size, splitRows.length);
assert.equal(split.size, report.train + report.test + report.demo.length);
assert.ok(samples.every(item => split.get(item.id) === "test"));
assert.ok(report.demo.every(item => split.get(String(item.id)) === "demo"));
let worst = 0;
for (const item of [...samples, ...report.demo]) {
  const values = ABALONE_COLUMNS.slice(1).map(key => Number(item[key]));
  const actual = predictRings(model, item.Sex, values);
  const error = Math.abs(actual - Number(item.prediction));
  assert.ok(error < 1e-9, `UCI row ${item.id}: JS/Python discrepancy of ${error}`);
  worst = Math.max(worst, error);
}
console.log(`${samples.length + report.demo.length} predictions matched Python; max absolute difference ${worst}`);
