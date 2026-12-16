import test from "node:test";
import assert from "node:assert/strict";
import { formatTree, MAX_LENGTH, parseJson } from "./engine.mjs";
import { DEFAULT_CONFIG } from "./config.mjs";
import { formatSource, lineNumberWidth, lineStarts } from "./source.mjs";

test("source formatting preserves key order, duplicates, escapes, whitespace in strings and exact numbers", () => {
  const compact = '{"z":[900719925474099312345,1.20e-5,-0],"id":"\\u00e9  \\" /","id":null,"a":[{},[]]}';
  const tree = parseJson(compact);
  for (const indent of [1, 2, 4, 8]) {
    const pretty = formatSource(tree, indent);
    assert.equal(pretty, formatTree(tree, "light", { config: { ...DEFAULT_CONFIG, indent } }).text);
    assert.equal(formatSource(parseJson(pretty), 0), compact);
    assert.equal(formatSource(parseJson(pretty), indent), pretty);
  }
});

test("source formatting leaves scalars and empty containers on one line", () => {
  for (const literal of ["true", "null", "-0.1", '"a  b"', "{}", "[]"]) {
    const tree = parseJson(" \n" + literal + "\t");
    assert.equal(formatSource(tree, 0), literal);
    assert.equal(formatSource(tree, 2), literal);
  }
});

test("too much indentation never yields a partial or oversized source", () => {
  const source = '["' + "a".repeat(MAX_LENGTH - 4) + '"]';
  const tree = parseJson(source);
  assert.throws(() => formatSource(tree, 2), /1,000,000/);
  assert.equal(formatSource(tree, 0), source);
});

test("source line numbers follow newlines, including blank lines and a final newline", () => {
  assert.deepEqual(lineStarts(""), [0]);
  assert.deepEqual(lineStarts("a\n\n\tb\n"), [0, 2, 3, 6]);
  assert.deepEqual(lineStarts("🪐" + "x".repeat(2000) + "\ny"), [0, 2003]);
  assert.equal(lineNumberWidth(1), lineNumberWidth(999));
  assert.equal(lineNumberWidth(15003), 32);
});

test("source error markers use the parser's original line and UTF-16 position", () => {
  const long = "[\n" + "  true,\n".repeat(15000);
  for (const [source, line, offset] of [
    ['{\n  "🪐": 1,\n}', 2, 9],
    ['{\n\n  "nom":\n', 4, 0],
    ['"abc\n"', 1, 4],
    [long + "  x\n]", 15002, 2],
  ]) {
    assert.throws(() => parseJson(source), {
      name: "JsonError", line, position: lineStarts(source)[line - 1] + offset,
    });
  }
});
