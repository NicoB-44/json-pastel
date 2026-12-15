import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONFIG } from "./config.mjs";
import { parseJson, formatTree, formatCopyTarget, filterTreeLines, exportSnapshot } from "./engine.mjs";
import { graphicTree } from "./graphic.mjs";
import { describePath } from "./breadcrumb.mjs";

test("key order is recursive and reversible, including objects inside arrays", () => {
  const tree = parseJson('{"z":[{"y":0,"x":2},3,1],"a":{"b":1,"a":2},"m":null}');
  const original = formatTree(tree).text;
  const format = keyOrder => formatTree(tree, "light", { keyOrder }).text.replace(/\s/g, "");
  assert.equal(format("asc"), '{"a":{"a":2,"b":1},"m":null,"z":[{"x":2,"y":0},3,1]}');
  assert.equal(format("desc"), '{"z":[{"y":0,"x":2},3,1],"m":null,"a":{"b":1,"a":2}}');
  assert.equal(formatTree(tree).text, original);
  assert.equal(format("source"), '{"z":[{"y":0,"x":2},3,1],"a":{"b":1,"a":2},"m":null}');
});

test("sorting compares decoded keys, preserving exact tokens, duplicates and case ties", () => {
  const tree = parseJson('{"z":900719925474099312345,"\\u0061":-0,"A":1e+9,"a":2,"a":3,"é":"\\u0041"}');
  const format = keyOrder => formatTree(tree, "dark", { keyOrder }).text.replace(/\s/g, "");
  const tied = '"\\u0061":-0,"A":1e+9,"a":2,"a":3';
  assert.equal(format("asc"), '{' + tied + ',"é":"\\u0041","z":900719925474099312345}');
  assert.equal(format("desc"), '{"z":900719925474099312345,"é":"\\u0041",' + tied + '}');
});

test("folds, search, breadcrumbs, graphics and branch copies follow source paths when sorted", () => {
  const tree = parseJson('{"z":{"z":1,"a":"find"},"b":2,"a":{"a":3}}');
  const options = { keyOrder: "asc", graphic: true };
  const { lines } = formatTree(tree, "dark", options);
  const rows = graphicTree(tree, lines).children;
  assert.deepEqual(rows.map(row => row.key), ["a", "b", "z"]);
  const match = rows[2].children[0].line;
  assert.equal(match.path, "0.0.1");
  assert.deepEqual(describePath(tree, match.path).segments.map(s => s.label), ["z", "a"]);
  assert.equal(filterTreeLines(lines, "find", options).hits.has(match), true);
  const collapsed = new Map([["0.0", true]]);
  const folded = formatTree(tree, "dark", { ...options, collapsed });
  assert.equal(folded.lines.find(line => line.kind === "collapsed").container.label, "z");
  assert.equal(formatCopyTarget(tree, "0.0", DEFAULT_CONFIG, "asc"), '{\n  "a": "find",\n  "z": 1\n}');
  assert.equal(formatCopyTarget(tree, match.path, DEFAULT_CONFIG, "asc"), '"a": "find"');
});

test("all exports keep the selected order in each preview mode", () => {
  const tree = parseJson('{"z":1,"a":2}');
  for (const graphic of [false, true]) for (const hierarchicalColors of [false, true]) {
    const config = { ...DEFAULT_CONFIG, hierarchicalColors };
    const fullModel = formatTree(tree, "light", { graphic, config, keyOrder: "asc" });
    for (const kind of ["json", "html", "png"]) {
      const { model } = exportSnapshot(kind, { tree, fullModel, graphic, theme: "light", config });
      assert.equal(model.text, '{\n  "a": 2,\n  "z": 1\n}');
    }
  }
});
