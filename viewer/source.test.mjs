import test from "node:test";
import assert from "node:assert/strict";
import { parseJson } from "./engine.mjs";
import { lineNumberWidth, lineStarts } from "./source.mjs";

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
