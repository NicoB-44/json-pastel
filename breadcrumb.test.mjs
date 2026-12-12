import test from "node:test";
import assert from "node:assert/strict";
import { parseJson, formatTree, filterTreeLines } from "./engine.mjs";
import { describePath, createHoverDelay } from "./breadcrumb.mjs";

test("breadcrumb types come from the parsed node, including strings that look like other types", () => {
  const tree = parseJson('["42",42,"false",false,"null",null,{},[]]');
  assert.equal(describePath(tree, "0").type, "array");
  ["string", "number", "string", "boolean", "string", "null", "object", "array"].forEach((type, i) => {
    assert.equal(describePath(tree, `0.${i}`).type, type);
  });
});

test("breadcrumbs preserve original array positions through search and folding", () => {
  const tree = parseJson('{"voitures":[{"Volant":"cuir"},{"Volant":"bois"},{"Habitacle":{"Volant":"Peau de mouton"}}]}');
  const full = formatTree(tree);
  const { lines } = filterTreeLines(full.lines, "Peau de mouton");
  const leaf = lines.find(line => line.text.includes("Peau de mouton"));
  const description = describePath(tree, leaf.path);
  assert.equal(description.text, 'voitures › #2 › Habitacle › Volant : "Peau de mouton"');
  assert.deepEqual(description.segments.map(segment => segment.path), ["0.0", "0.0.2", "0.0.2.0", "0.0.2.0.0"]);
  const folded = formatTree(tree, "dark", { collapsed: new Map([["0.0.2", true]]) });
  const row = folded.lines.find(line => line.kind === "collapsed");
  assert.equal(row.container.label, "#2");
  assert.equal(describePath(tree, row.path).text, "voitures › #2 : {…}");
});

test("root arrays, nested arrays, empty containers and primitive roots have readable paths", () => {
  assert.equal(describePath(parseJson('[[1,2],[true,null]]'), "0.1.1").text, "#1 › #1 : null");
  assert.equal(describePath(parseJson('["bleu"]'), "0.0").text, '#0 : "bleu"');
  for (const source of ["[]", "{}", "null", "false", "-0", '"hello"']) {
    assert.equal(describePath(parseJson(source), "0", "racine").text, `racine : ${source}`);
  }
});

test("duplicate and ambiguous keys stay distinct without losing numeric precision", () => {
  const tree = parseJson('{"a":1,"a":900719925474099312345,"#3":{"":1.00e+10},"a > b":"<script>"}');
  assert.equal(describePath(tree, "0.1").text, "a : 900719925474099312345");
  assert.equal(describePath(tree, "0.2.0").text, '"#3" › "" : 1.00e+10');
  assert.equal(describePath(tree, "0.3").text, '"a > b" : "<script>"');
  for (const path of ["", "1", "0.a", "0.99", "0.0.0"]) assert.equal(describePath(tree, path), null);
  assert.equal(describePath(null, "0"), null);
});

test("hover waits 1500 ms and movement within the same row does not postpone it", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls = [];
  const hover = createHoverDelay(value => calls.push(value));
  const row = {};
  assert.equal(hover.enter(row, "0.0"), true);
  t.mock.timers.tick(1000);
  assert.equal(hover.enter(row, "0.0"), false);
  t.mock.timers.tick(499);
  assert.deepEqual(calls, []);
  t.mock.timers.tick(1);
  assert.deepEqual(calls, ["0.0"]);
  hover.enter(row, "0.0");
  t.mock.timers.tick(2000);
  assert.deepEqual(calls, ["0.0"]);
});

test("leaving, replacing a row or resetting cancels stale hover activations", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls = [];
  const hover = createHoverDelay(value => calls.push(value));
  hover.enter({}, "old");
  t.mock.timers.tick(1000);
  hover.enter({}, "new");
  t.mock.timers.tick(1000);
  assert.deepEqual(calls, []);
  t.mock.timers.tick(500);
  assert.deepEqual(calls, ["new"]);
  hover.enter({}, "cancelled");
  t.mock.timers.tick(1499);
  hover.cancel();
  t.mock.timers.tick(2000);
  assert.deepEqual(calls, ["new"]);
});
