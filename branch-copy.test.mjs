import test from "node:test";
import assert from "node:assert/strict";
import { parseJson, formatTree, formatBranch, formatCopyTarget, nodeAtPath, filterTreeLines } from "./engine.mjs";
import { DEFAULT_CONFIG } from "./config.mjs";

test("branch copy preserves duplicate keys, numeric lexemes and string escapes", () => {
  const tree = parseJson('{"branch":{"id":900719925474099312345,"id":-0,"ratio":1.00e+10,"text":"\\u00e9"},"branch":{"second":true}}');
  assert.equal(formatBranch(tree, "0.0"), '{\n  "id": 900719925474099312345,\n  "id": -0,\n  "ratio": 1.00e+10,\n  "text": "\\u00e9"\n}');
  assert.equal(formatBranch(tree, "0.1"), '{\n  "second": true\n}');
});

test("copy always includes the full branch, irrespective of filtering and folds", () => {
  const tree = parseJson('{"items":[{"name":"one","extra":[1,2]},{"name":"two","extra":[3,4]}],"other":false}');
  const folded = formatTree(tree, "dark", { maxLevel: 0 });
  const row = folded.lines.find(line => line.kind === "collapsed");
  assert.equal(row.path, "0.0");
  assert.deepEqual(JSON.parse(formatBranch(tree, row.path)), [
    { name: "one", extra: [1, 2] }, { name: "two", extra: [3, 4] },
  ]);
  const search = filterTreeLines(formatTree(tree).lines, "two");
  const header = search.lines.find(line => line.path === "0.0.1" && line.kind === "open");
  assert.equal(formatBranch(tree, header.path, { ...DEFAULT_CONFIG, indent: 4 }), '{\n    "name": "two",\n    "extra": [\n        3,\n        4\n    ]\n}');
});

test("empty containers, root arrays, and invalid or scalar targets", () => {
  const tree = parseJson('[{},[],{"nested":[]},42]');
  assert.equal(formatBranch(tree, "0"), formatTree(tree).text);
  assert.equal(formatBranch(tree, "0.0"), "{}");
  assert.equal(formatBranch(tree, "0.1"), "[]");
  assert.equal(formatBranch(tree, "0.2.0"), "[]");
  for (const path of ["", "1", "0.a", "0.01", "0.-1", "0.99", "0.3.0"]) {
    assert.equal(nodeAtPath(tree, path), null);
    assert.equal(formatBranch(tree, path), null);
  }
  assert.equal(formatBranch(tree, "0.3"), null);
  assert.equal(formatBranch(null, "0"), null);
});

test("property copies include the key and value without a trailing comma or normalization", () => {
  const tree = parseJson('{"id":900719925474099312345,"id":-0,"ratio":1.00e+10,"te\\u0078te":"\\u00e9","empty":null,"flag":false}');
  assert.equal(formatCopyTarget(tree, "0.0"), '"id": 900719925474099312345');
  assert.equal(formatCopyTarget(tree, "0.1"), '"id": -0');
  assert.equal(formatCopyTarget(tree, "0.2"), '"ratio": 1.00e+10');
  assert.equal(formatCopyTarget(tree, "0.3"), '"te\\u0078te": "\\u00e9"');
  assert.equal(formatCopyTarget(tree, "0.4"), '"empty": null');
  assert.equal(formatCopyTarget(tree, "0.5"), '"flag": false');
  assert.equal(formatCopyTarget(tree, "0.99"), null);
  assert.equal(formatCopyTarget(parseJson('[true,"hello",-0]'), "0.1"), '"hello"');
  assert.equal(formatCopyTarget(parseJson('-0'), "0"), '-0');
});

test("opening and closing lines copy the same complete block", () => {
  const tree = parseJson('{"items":[{"name":"one","extra":[1,2]},{}],"other":false}');
  const lines = formatTree(tree).lines;
  for (const close of lines.filter(line => line.kind === "close")) {
    const open = lines.find(line => line.path === close.path && line.kind === "open");
    const copy = formatCopyTarget(tree, close.path);
    assert.equal(copy, formatCopyTarget(tree, open.path));
    assert.equal(copy, formatTree(nodeAtPath(tree, close.path)).text);
    assert.ok(!copy.endsWith(','));
  }
});
