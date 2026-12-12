import test from "node:test";
import assert from "node:assert/strict";
import { parseJson, formatTree, filterTreeLines, exportSnapshot, neutralTextBackground } from "./engine.mjs";
import { freshConfig } from "./config.mjs";
import { describePath } from "./breadcrumb.mjs";
import { graphicTree, labelOffset } from "./graphic.mjs";

test("PNG and HTML use the active mode even when Graphic follows Raw", () => {
  const tree = parseJson('{"a":[{"b":1234567890123456789}],"a":"duplicate"}');
  for (const theme of ["light", "dark"]) for (const graphic of [false, true]) {
    const config = freshConfig();
    const fullModel = formatTree(tree, theme, { config, graphic });
    for (const hierarchicalColors of [false, true]) {
      config.hierarchicalColors = hierarchicalColors;
      const state = { tree, fullModel, graphic, theme, config };
      for (const kind of ["png", "html"]) {
        const view = exportSnapshot(kind, state);
        assert.equal(view.mode, graphic ? "graphic" : hierarchicalColors ? "colored" : "raw");
        assert.equal(view.theme, theme);
        assert.equal(view.model.text, fullModel.text);
        if (graphic) {
          assert.equal(view.tree, tree);
          assert.ok(view.model.lines[0].colored);
          assert.deepEqual(view.syntax, config.syntax[theme]);
          assert.notEqual(view.syntax, config.syntax[theme]);
        } else if (hierarchicalColors) {
          assert.ok(view.model.lines.some(line => line.colored));
        } else {
          assert.ok(view.model.lines.every(line => !line.shadowed && line.background === neutralTextBackground(theme)));
        }
      }
      assert.equal(exportSnapshot("json", state).model.text, fullModel.text);
      assert.equal(exportSnapshot("rich", state).mode, hierarchicalColors ? "colored" : "raw");
    }
  }
});

test("graphic colors start immediately, including singleton wrappers, in both themes", () => {
  for (const raw of ['{"a":1,"b":{"c":2}}', '{"a":{"b":{"c":2}}}', '[{"x":1}]']) {
    const root = parseJson(raw);
    for (const theme of ["dark", "light"]) {
      const text = formatTree(root, theme);
      const graphic = formatTree(root, theme, { graphic: true });
      assert.equal(text.lines[0].colored, false);
      assert.ok(graphic.lines.every(line => line.colored && line.shadowed));
      assert.equal(graphic.text, text.text);
    }
  }
});

test("graphic view ignores the root fold without disturbing other folds or text modes", () => {
  const tree = parseJson('{"palette":{"rose":"pink"},"version":1}');
  const collapsed = new Map([["0", true], ["0.0", true]]);
  const { lines } = formatTree(tree, "dark", { graphic: true, collapsed });
  assert.deepEqual(lines.map(line => line.kind), ["open", "collapsed", "value", "close"]);
  const text = formatTree(tree, "dark", { collapsed });
  assert.equal(text.lines.length, 1);
  assert.equal(text.lines[0].kind, "collapsed");
});

test("graphic objects keep duplicate keys, escaped content, raw numbers and empty containers", () => {
  const tree = parseJson('{"a":1.00e+3,"a":900719925474099312345,"\\u00e9":[],"":{}}');
  const { children } = graphicTree(tree, formatTree(tree).lines);
  assert.deepEqual(children.map(item => item.key), ["a", "a", "é", ""]);
  assert.deepEqual(children.map(item => item.line.path), ["0.0", "0.1", "0.2", "0.3"]);
  assert.equal(children[0].node.text, "1.00e+3");
  assert.equal(children[1].node.text, "900719925474099312345");
  assert.equal(children[2].node.type, "array");
  assert.equal(children[3].node.type, "object");
});

test("graphic arrays and their breadcrumb keep zero-based positions through search", () => {
  const tree = parseJson('[null,{"crew":[true,{"name":"Alice"}]},[]]');
  const full = formatTree(tree).lines;
  assert.deepEqual(graphicTree(tree, full).children.map(item => item.key), ["#0", "#1", "#2"]);
  const { lines } = filterTreeLines(full, "alice");
  const [ship] = graphicTree(tree, lines).children;
  assert.equal(ship.key, "#1");
  const [crew] = ship.children;
  assert.equal(crew.key, "crew");
  assert.equal(crew.children[0].key, "#1");
  const leaf = crew.children[0].children[0];
  assert.equal(describePath(tree, leaf.line.path).text, '#1 › crew › #1 › name : "Alice"');
  assert.equal(graphicTree(tree, []), null);
});

test("graphic preview handles primitive roots, collapsed branches and a key-only search", () => {
  for (const raw of ["null", "true", "-0", '""', "[]", "{}"]) {
    const tree = parseJson(raw);
    const root = graphicTree(tree, formatTree(tree).lines);
    assert.equal(root.node, tree);
    assert.equal(root.key, null);
    assert.deepEqual(root.children, []);
  }
  const tree = parseJson('{"ship":{"name":"Orion"},"mass":120}');
  const limited = graphicTree(tree, formatTree(tree, "light", { maxLevel: 0 }).lines);
  assert.equal(limited.children[0].line.kind, "collapsed");
  assert.equal(limited.children[1].key, "mass");
  const filtered = graphicTree(tree, filterTreeLines(formatTree(tree).lines, "ship", { graphic: true }).lines);
  assert.deepEqual(filtered.children.map(child => child.key), ["ship"]);
  assert.equal(filtered.children[0].children[0].key, "name");
  assert.equal(filtered.children[0].children[0].node.text, '"Orion"');
});

test("labels stay centered on the visible part and inside their own block at both edges", () => {
  assert.equal(labelOffset(50, 150, 20, 0, 200), 0);
  assert.equal(labelOffset(-500, 300, 20, 0, 200), 200);
  assert.equal(labelOffset(-100, 100, 20, 0, 200), 50);
  assert.equal(labelOffset(100, 300, 20, 0, 200), -50);
  assert.equal(labelOffset(-95, 5, 20, 0, 200), 40);
  assert.equal(labelOffset(195, 295, 20, 0, 200), -40);
  assert.equal(labelOffset(180, 204, 24, 0, 200), 0);
});
