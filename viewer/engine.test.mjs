import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { DEFAULT_CONFIG, decodeConfig } from "./config.mjs";
import { brandColors, faviconSvg } from "./brand.mjs";
import { EXAMPLE_JSON as frenchExample } from "./example.fr.mjs";
import { parseJson, formatTree, filterTreeLines, previewLines, expansionSteps, paletteAt, interpolateColor, hexToHsl, PALETTE, intensityAt, backgroundColor, SYNTAX, richHtml, MAX_DEPTH, MAX_LENGTH } from "./engine.mjs";

test("format preserves huge numbers, duplicate keys, escaped strings and numeric lexemes", () => {
  const source = '{"id":900719925474099312345,"id":-0,"ratio":1.00e+10,"text":"<script> & \\" \\\\ \\u00e9","empty":{}}';
  const model = formatTree(parseJson(source));
  assert.equal(model.text, '{\n  "id": 900719925474099312345,\n  "id": -0,\n  "ratio": 1.00e+10,\n  "text": "<script> & \\" \\\\ \\u00e9",\n  "empty": {}\n}');
  assert.deepEqual(JSON.parse(model.text), JSON.parse(source));
});

test("accepts every JSON root type, CRLF and nested empty containers", () => {
  for (const source of ['null', 'true', 'false', '"é 🥐"', '-12.5e-3', '[]', '{}', ' \r\n[{}, [], {"x": [1, 2]}]\t']) {
    assert.deepEqual(JSON.parse(formatTree(parseJson(source)).text), JSON.parse(source));
  }
});

test("rejects invalid JSON instead of rendering stale or partially parsed data", () => {
  for (const source of ['', ' ', '{"x":1,}', '[1,]', '{"x" 1}', '{x:1}', '[01]', '+1', 'NaN', 'Infinity', 'true false', '"\\x"', '"\\u00fg"', '"unterminated', '"a\nb"', '{"x":', '[1 2]', '\u00a0null']) {
    assert.throws(() => parseJson(source), /line \d+, column \d+/);
  }
});

test("syntax error positions point to the offending character or the end of the source", () => {
  for (const [source, position, location] of [
    ['{"x" 1}', 5, "line 1, column 6"],
    ['[1,\n  2 3]', 8, "line 2, column 5"],
    ['[1, \n ]', 2, "line 1, column 3"],
    ['"a\nb"', 2, "line 1, column 3"],
    ['"\\x"', 2, "line 1, column 3"],
    ['"\\u00fg"', 6, "line 1, column 7"],
    ['"abc\\', 5, "line 1, column 6"],
    ['{"x"', 4, "line 1, column 5"],
    ['[1', 2, "line 1, column 3"],
  ]) {
    assert.throws(() => parseJson(source), { name: "JsonError", position, location });
  }
});

test("bounds depth, source size and rendered line count", () => {
  assert.doesNotThrow(() => parseJson("[".repeat(MAX_DEPTH) + "0" + "]".repeat(MAX_DEPTH)));
  assert.throws(() => parseJson("[".repeat(MAX_DEPTH + 1) + "0" + "]".repeat(MAX_DEPTH + 1)), /Depth/);
  assert.throws(() => parseJson(" ".repeat(MAX_LENGTH + 1)), /character/);
  assert.throws(() => formatTree(parseJson("[" + Array(7000).fill('{"x":0}').join(",") + "]")), /lines/);
});

test("palette interpolates anchors and blends yellow and blue in OKLab", () => {
  PALETTE.forEach((hex, index) => {
    const expected = hexToHsl(hex);
    const actual = paletteAt(index / (PALETTE.length - 1));
    assert.ok(Math.abs(expected.h - actual.h) < 1e-8);
    assert.ok(Math.abs(expected.s - actual.s) < 1e-8);
    assert.ok(Math.abs(expected.l - actual.l) < 1e-8);
  });
  const siblings = Array.from({ length: 10 }, (_, index) => paletteAt(index / 9));
  assert.equal(new Set(siblings.map((base) => base.h)).size, 10);
  const halfway = paletteAt(.5, [hexToHsl("#FFFF00"), hexToHsl("#0000FF")]);
  assert.equal(backgroundColor(halfway, { saturation: 1, brightness: 1 }, "light"), "hsl(198.13 44.92% 60.15%)");
  const customHalfway = paletteAt(.5, [hexToHsl("#EEFF00"), hexToHsl("#2B00FF")]);
  assert.ok(Math.abs(customHalfway.h - 199.12) < .01);
  const tree = parseJson("[" + Array(10).fill("{}").join(",") + "]");
  const backgrounds = formatTree(tree).lines.slice(1, -1).map((line) => line.background);
  assert.equal(new Set(backgrounds).size, 10);
});

test("one root array stays neutral while its sibling items keep their own colors", () => {
  for (const source of ['[{"test":"bla"},{"test":"bli"}]', '[{"test":"bla"},{"test":"bla"}]', '[{},{}]']) {
    const root = parseJson(source);
    for (const paletteMode of ["interpolated", "alternating"]) {
      const config = { ...DEFAULT_CONFIG, paletteMode };
      for (const maxLevel of [0, 1]) {
        const { lines } = formatTree(root, "light", { config, maxLevel });
        const original = formatTree(root, "light", { config: { ...config, neutralSingleLevels: false }, maxLevel });
        assert.equal(lines[0].background, "#f7f8fa");
        assert.equal(lines.at(-1).background, "#f7f8fa");
        const items = lines.filter(line => line.indents.length === 1 && line.kind !== "close");
        assert.equal(items.length, 2);
        assert.notEqual(items[0].background, items[1].background);
        for (const line of lines.slice(1, -1)) {
          assert.equal(line.indents[0].background, "#f7f8fa");
          assert.equal(line.background, original.lines[line.lineNumber - 1].background);
          assert.notEqual(line.background, "#f7f8fa");
        }
      }
    }
  }
});

test("the final container is colored even when it is alone, empty or folded", () => {
  for (const source of ['{"a":1}', '{}', '[]', '[1]', '{"a":1,"b":2}']) {
    const tree = parseJson(source);
    assert.deepEqual(formatTree(tree), formatTree(tree, "dark", { config: { ...DEFAULT_CONFIG, neutralSingleLevels: false } }));
    assert.ok(formatTree(tree).lines.every(line => line.background !== "#14171b"));
    const nested = parseJson(`{"outer":[${source}]}`);
    for (const maxLevel of [1, Infinity]) {
      const { lines } = formatTree(nested, "dark", { maxLevel });
      assert.equal(lines[0].background, "#14171b");
      assert.equal(lines[1].background, "#14171b");
      assert.equal(lines[2].background, backgroundColor(paletteAt(0), intensityAt(0, 1), "dark", .55));
      assert.equal(lines.at(-3).background, lines[2].background);
      assert.ok(lines[2].indents.every(indent => indent.background === "#14171b"));
    }
  }
});

test("the example keeps root braces and indentation neutral with folded or expanded properties", () => {
  const tree = parseJson(frenchExample);
  for (const theme of ["dark", "light"]) {
    const surface = theme === "dark" ? "#14171b" : "#f7f8fa";
    const panel = theme === "dark" ? "#191c20" : "#ffffff";
    for (const maxLevel of [0, Infinity]) {
      const { lines } = formatTree(tree, theme, { maxLevel });
      assert.equal(lines[0].background, surface);
      assert.equal(lines.at(-1).background, surface);
      assert.equal(lines[0].underlay, panel);
      assert.equal(lines.at(-1).underlay, panel);
      assert.ok(lines.slice(1, -1).every(line => line.indents[0].background === surface));
      const properties = lines.filter(line => line.indents.length === 1 && line.kind !== "close");
      assert.equal(properties.length, tree.children.length);
      assert.ok(properties.every(line => line.background !== surface && line.underlay === surface));
      assert.equal(properties[0].background, backgroundColor(paletteAt(0), intensityAt(0, tree.height), theme, .55));
      assert.notEqual(properties[1].background, properties[0].background);
    }
  }
});

test("three single-item levels stay neutral through the parent of the first siblings", () => {
  const source = '{"a":{"only":1},"b":[true,false]}';
  const tree = parseJson(`{"outer":[${source}]}`);
  for (const theme of ["light", "dark"]) {
    const surface = theme === "dark" ? "#14171b" : "#f7f8fa";
    for (const paletteMode of ["interpolated", "alternating"]) {
      const config = { ...DEFAULT_CONFIG, paletteMode };
      const model = formatTree(tree, theme, { config });
      const bare = formatTree(parseJson(source), theme, { config });
      assert.equal(model.depth, bare.depth + 2);
      assert.ok([...model.lines.slice(0, 3), ...model.lines.slice(-3)].every(line => line.background === surface));
      model.lines.slice(2, -2).forEach((line, i) => {
        assert.ok(line.indents.slice(0, 3).every(indent => indent.background === surface));
        assert.deepEqual(line.indents.slice(2), bare.lines[i].indents);
        assert.equal(line.background, bare.lines[i].background);
        if (line.indents.length >= 3) assert.notEqual(line.background, surface);
      });
      const folded = formatTree(tree, theme, { config, maxLevel: 1 });
      assert.ok(folded.lines.every(line => line.background === surface));
      assert.equal(folded.lines[2].container.depth, 2);
      const restored = formatTree(tree, theme, { config: { ...config, neutralSingleLevels: false } });
      assert.deepEqual(restored, model, "the former opt-out no longer changes rendering");
    }
  }
});

test("alternating colors wrap by sibling position and restart in every object and array", () => {
  const tree = parseJson('[0,{"x":1,"x":2,"y":3,"z":4},[5,6,7,8],9,10]');
  for (const palette of [["#FFE0DD"], ["#EEFF00", "#2B00FF", "#AAFFCE"]]) {
    const config = { ...DEFAULT_CONFIG, palette, paletteMode: "alternating", transparencyEnabled: false };
    const { lines } = formatTree(tree, "dark", { config });
    for (const line of lines) {
      if (line.path === "0") {
        assert.equal(line.background, "#14171b");
        continue;
      }
      const path = line.path.split(".");
      const base = hexToHsl(palette[Number(path.at(-1)) % palette.length]);
      const intensity = intensityAt(Math.max(0, path.length - 2), tree.height, config);
      assert.equal(line.background, backgroundColor(base, intensity, "dark"));
    }
  }
});

test("zero transparency matches neutral backgrounds without removing hierarchy shadows", () => {
  const tree = parseJson('{"wrapper":{"a":{"b":[1,2]},"c":3}}');
  for (const theme of ["dark", "light"]) {
    for (const paletteMode of ["interpolated", "alternating"]) {
      const render = patch => formatTree(tree, theme, { config: { ...DEFAULT_CONFIG, paletteMode, ...patch } });
      const off = render({ hierarchicalColors: false });
      const transparent = render({ transparencyStart: 0, transparencyEnd: 0 });
      assert.deepEqual(transparent.lines.map(({ shadowed, ...line }) => line), off.lines.map(({ shadowed, ...line }) => line));
      assert.ok(transparent.lines.some(line => line.shadowed));
      assert.ok(off.lines.every(line => !line.shadowed));
      const ramp = render({ transparencyStart: 0, transparencyEnd: 100 });
      const reverse = render({ transparencyStart: 100, transparencyEnd: 0 });
      const full = render({ transparencyStart: 100, transparencyEnd: 100 });
      assert.deepEqual(render({ transparencyEnabled: false }).lines, full.lines);
      const midpoint = render({ transparencyStart: 50, transparencyEnd: 50 });
      for (const [i, line] of ramp.lines.entries()) {
        const depth = line.indents.length;
        const expected = depth === 4 ? full : depth === 3 ? midpoint : off;
        const reversed = depth === 4 ? off : depth === 3 ? midpoint : full;
        assert.equal(line.background, expected.lines[i].background);
        assert.equal(reverse.lines[i].background, reversed.lines[i].background);
        assert.deepEqual(line.tokens, full.lines[i].tokens);
      }
      const folded = formatTree(tree, theme, { maxLevel: 1, config: { ...DEFAULT_CONFIG, paletteMode, transparencyStart: 0 } });
      assert.equal(folded.lines[2].background, ramp.lines[2].background);
    }
  }
});

test("intermediate transparency blends against the neutral surface, independent of parent colors", () => {
  const black = { h: 0, s: 0, l: 0 };
  const intensity = { brightness: 0, saturation: 1 };
  assert.equal(backgroundColor(black, intensity, "dark", .5), "rgb(10, 12, 14)");
  assert.equal(backgroundColor(black, intensity, "light", .5), "rgb(124, 124, 125)");
  const config = { ...DEFAULT_CONFIG, transparencyStart: 0, transparencyEnd: 100 };
  const flat = formatTree(parseJson('{"a":1,"b":2}'), "dark", { config });
  assert.ok(flat.lines.every(line => line.background === "#14171b"));
});

test("intensity interpolates saturation and brightness", () => {
  assert.deepEqual(intensityAt(0, 4), { saturation: 1, brightness: 1.2 });
  assert.deepEqual(intensityAt(2, 4), { saturation: 1.325, brightness: 1.6 });
  assert.deepEqual(intensityAt(4, 4), { saturation: 1.65, brightness: 2 });
  assert.deepEqual(intensityAt(0, 0), { saturation: 1, brightness: 1.2 });
});

test("indentation keeps each ancestor background and closing braces match their opening", () => {
  const model = formatTree(parseJson('{"a":{"b":{"c":1}},"d":{"e":2}}'));
  const root = model.lines[0];
  const a = model.lines[1];
  const b = model.lines[2];
  const c = model.lines[3];
  assert.equal(c.indents.length, 3);
  assert.deepEqual(c.indents.map((indent) => indent.background), [root.background, a.background, b.background]);
  assert.equal(model.lines[4].background, b.background);
  assert.equal(model.lines[5].background, a.background);
  assert.equal(model.lines.at(-1).background, root.background);
  assert.notEqual(a.background, b.background);
  assert.notEqual(b.background, c.background);
});

test("global depth uses the full JSON depth for every branch by default", () => {
  const root = parseJson('{"deep":{"a":{"b":{"c":1}}},"shallow":{"x":1}}');
  const model = formatTree(root);
  const maxDepth = root.height;
  const shallow = model.lines.find((line) => line.text.includes('"shallow"'));
  const x = model.lines.find((line) => line.text.includes('"x"'));
  const parentColor = paletteAt(.5);
  const childColor = paletteAt(.5);
  assert.equal(shallow.background, backgroundColor(parentColor, intensityAt(0, maxDepth), "dark", .55));
  assert.equal(x.background, backgroundColor(childColor, intensityAt(1, maxDepth), "dark", .55 + .25 / (maxDepth - 1)));
});

test("legacy dynamic depth setting still uses the global scale", () => {
  const root = parseJson('{"deep":{"a":{"b":{"c":1}}},"shallow":{"x":1}}');
  const global = formatTree(root);
  const legacyMode = formatTree(root, "dark", { config: { ...structuredClone(DEFAULT_CONFIG), depthMode: "dynamic" } });
  assert.deepEqual(legacyMode.lines.map((line) => line.background), global.lines.map((line) => line.background));
});

test("children divide their parent's palette interval and use each interval start", () => {
  const children = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [`child${index}`, index]));
  const source = JSON.stringify({ rose: 0, lilas: 0, blue: children, green: {}, yellow: 0 });
  const model = formatTree(parseJson(source), "dark", { config: { ...DEFAULT_CONFIG, transparencyEnabled: false } });
  const hue = (line) => Number(line.background.match(/hsl\(([\d.]+)/)[1]);
  const lines = model.lines.filter((line) => line.text.includes('"child'));
  lines.forEach((line, index) => {
    const expected = paletteAt(.4 + .2 * index / 10);
    assert.ok(Math.abs(hue(line) - expected.h) < .01);
  });
  assert.equal(new Set(lines.map(hue)).size, 10);
});

test("grandchildren subdivide their parent's palette interval without restarting the palette", () => {
  const model = formatTree(parseJson('{"rose":0,"lilas":0,"blue":{"first":{"nested0":0,"nested1":1},"second":{"other":2}},"green":0,"yellow":0}'), "dark", { config: { ...DEFAULT_CONFIG, transparencyEnabled: false } });
  const hue = (label) => Number(model.lines.find((line) => line.text.includes(`"${label}"`)).background.match(/hsl\(([\d.]+)/)[1]);
  assert.ok(Math.abs(hue("first") - paletteAt(.4).h) < .02);
  assert.ok(Math.abs(hue("second") - paletteAt(.5).h) < .02);
  assert.ok(Math.abs(hue("nested0") - paletteAt(.4).h) < .02);
  assert.ok(Math.abs(hue("nested1") - paletteAt(.45).h) < .02);
  assert.ok(Math.abs(hue("other") - paletteAt(.5).h) < .02);
});

test("a single child inherits its parent's palette interval", () => {
  const model = formatTree(parseJson('{"only":{"a":1,"b":{"c":2}}}'), "dark", { config: { ...DEFAULT_CONFIG, transparencyEnabled: false } });
  const hue = (label) => Number(model.lines.find((line) => line.text.includes(`"${label}"`)).background.match(/hsl\(([\d.]+)/)[1]);
  assert.equal(model.lines.find(line => line.text.includes('"only"')).background, "#14171b");
  assert.ok(Math.abs(hue("a") - paletteAt(0).h) < .02);
  assert.ok(Math.abs(hue("b") - paletteAt(.5).h) < .02);
  assert.ok(Math.abs(hue("c") - paletteAt(.5).h) < .02);
});

test("the last branch and descendants use the final palette interval without wrapping", () => {
  for (const theme of ["dark", "light"]) {
    const root = parseJson('{"first":{"head":1},"last":{"a":1,"b":{"c":2}}}');
    const model = formatTree(root, theme, { config: { ...DEFAULT_CONFIG, transparencyEnabled: false } });
    const hue = (label) => Number(model.lines.find((line) => line.text.includes(`"${label}"`)).background.match(/hsl\(([\d.]+)/)[1]);
    assert.ok(Math.abs(hue("first") - paletteAt(0).h) < .01);
    assert.ok(Math.abs(hue("last") - paletteAt(.5).h) < .01);
    assert.ok(Math.abs(hue("a") - paletteAt(.5).h) < .01);
    assert.ok(Math.abs(hue("b") - paletteAt(.75).h) < .01);
    assert.ok(Math.abs(hue("c") - paletteAt(.75).h) < .01);
    const closing = model.lines.findLast((line) => line.text === "  }");
    const opening = model.lines.find((line) => line.text.includes('"last"'));
    assert.equal(closing.background, opening.background);
    assert.deepEqual(JSON.parse(model.text), JSON.parse('{"first":{"head":1},"last":{"a":1,"b":{"c":2}}}'));
  }
});

test("OKLab interpolation across red is symmetric", () => {
  const from = hexToHsl("#FF00AA");
  const to = hexToHsl("#FF3300");
  const halfway = interpolateColor(from, to, .5);
  assert.ok(Math.abs(halfway.h - 340.80) < .01);
  assert.ok(Math.abs(halfway.h - interpolateColor(to, from, .5).h) < 1e-8);
});

test("light and dark themes recolor both syntax and background without changing JSON", () => {
  const root = parseJson('{"a":{"b":true},"x":null}');
  const dark = formatTree(root, "dark");
  const light = formatTree(root, "light");
  assert.equal(dark.text, light.text);
  dark.lines.forEach((line, index) => {
    assert.notEqual(line.background, light.lines[index].background);
    line.tokens.forEach((token, tokenIndex) => assert.notEqual(token.color, light.lines[index].tokens[tokenIndex].color));
  });
});

test("max level expands containers at the boundary and folds only deeper containers", () => {
  const tree = parseJson('{"a":{"b":{"c":1}},"other":{"x":1},"empty":{}}');
  const limited = formatTree(tree, "dark", { maxLevel: 1 });
  assert.equal(limited.text, '{\n  "a": {\n    "b": { … }\n  },\n  "other": {\n    "x": 1\n  },\n  "empty": {}\n}');
  const containers = limited.lines.filter((line) => line.container).map((line) => line.container);
  assert.deepEqual(containers.map(({ depth, expanded }) => [depth, expanded]), [[0, true], [1, true], [2, false], [1, true]]);
  assert.ok(!limited.lines.find((line) => line.text.includes('"empty"')).container);
  assert.equal(formatTree(tree, "dark", { maxLevel: tree.height }).text, formatTree(tree).text);
});

test("the first level keeps the root open, folds nested blocks and retains simple values", () => {
  const model = formatTree(parseJson('{"a":[{"x":1}],"value":true,"empty":[]}'), "dark", { maxLevel: 0 });
  assert.equal(model.text, '{\n  "a": [ … ],\n  "value": true,\n  "empty": []\n}');
  assert.equal(model.lines[0].container.expanded, true);
  assert.equal(model.lines[1].container.expanded, false);
});

test("manual overrides fold shallow blocks and expand deeper blocks independently", () => {
  const tree = parseJson('{"a":{"b":{"c":1}},"other":{"x":1}}');
  const collapsed = new Map([["0.0", true], ["0.1", false]]);
  const model = formatTree(tree, "dark", { maxLevel: 0, collapsed });
  assert.ok(model.text.includes('"a": { … },'));
  assert.ok(model.text.includes('"x": 1'));
  assert.equal(model.lines.find((line) => line.container?.path === "0.1").container.expanded, true);
  collapsed.clear();
  const reset = formatTree(tree, "dark", { maxLevel: 1, collapsed });
  assert.equal(reset.lines.find((line) => line.container?.path === "0.0").container.expanded, true);
  assert.equal(reset.lines.find((line) => line.container?.path === "0.0.0").container.expanded, false);
});

test("child overrides survive parent toggles and theme changes without affecting siblings", () => {
  const tree = parseJson('{"a":{"b":{"x":1},"c":{"y":2}}}');
  const collapsed = new Map([["0.0.0", true], ["0.0", true]]);
  assert.ok(!formatTree(tree, "dark", { collapsed }).text.includes('"b"'));
  collapsed.set("0.0", false);
  for (const theme of ["dark", "light"]) {
    const model = formatTree(tree, theme, { collapsed });
    assert.equal(model.lines.find((line) => line.container?.path === "0.0.0").container.expanded, false);
    assert.equal(model.lines.find((line) => line.container?.path === "0.0.1").container.expanded, true);
    assert.ok(model.text.includes('"y": 2'));
  }
});

test("index paths distinguish array items and duplicate object keys", () => {
  for (const source of ['[{"x":1},{"x":2}]', '{"same":{"x":1},"same":{"x":2}}']) {
    const model = formatTree(parseJson(source), "dark", { collapsed: new Map([["0.0", true]]) });
    assert.ok(!model.text.includes('"x": 1'));
    assert.ok(model.text.includes('"x": 2'));
    assert.equal(model.lines.find((line) => line.container?.path === "0.0").container.expanded, false);
    assert.equal(model.lines.find((line) => line.container?.path === "0.1").container.expanded, true);
  }
});

test("folding the last deep block rescales its background and preserves the first colored level", () => {
  const tree = parseJson('{"a":{"b":{"x":1}},"next":{}}');
  const full = formatTree(tree);
  const folded = formatTree(tree, "dark", { maxLevel: 1 });
  const before = full.lines.find((line) => line.container?.path === "0.0.0");
  const after = folded.lines.find((line) => line.container?.path === "0.0.0");
  assert.notEqual(after.background, before.background);
  assert.equal(after.background, backgroundColor(paletteAt(0), intensityAt(1, 2), "dark", .8));
  assert.deepEqual(after.indents, before.indents);
  assert.equal(after.container.depth, before.container.depth);
});

test("only closing the final deepest branch changes the scale, including gradients and transparency", () => {
  const tree = parseJson('{"a":{"inner":[1]},"b":{"inner":[2]},"c":{"leaf":3}}');
  const short = parseJson('{"a":{"inner":[]},"b":{"inner":[]},"c":{"leaf":3}}');
  for (const graphic of [false, true]) for (const theme of ["light", "dark"]) {
    for (const paletteMode of ["interpolated", "alternating", "hybrid"]) {
      const config = { ...DEFAULT_CONFIG, paletteMode, transparencyStart: 95, transparencyEnd: 30 };
      const render = (options = {}) => formatTree(tree, theme, { config, graphic, ...options });
      const paint = view => view.lines.map(({ background, gradientEnd, underlay, indents }) =>
        [background, gradientEnd, underlay, indents]);
      const full = render();
      const collapsed = new Map([["0.0.0", true]]);
      const partial = render({ collapsed });
      assert.equal(partial.visibleDepth, 3);
      assert.equal(partial.lines.at(-3).background, full.lines.at(-3).background);
      collapsed.set("0.1.0", true);
      const folded = render({ collapsed });
      assert.equal(folded.depth, 3);
      assert.equal(folded.visibleDepth, 2);
      assert.notEqual(folded.lines.at(-3).background, full.lines.at(-3).background);
      assert.deepEqual(paint(folded), paint(render({ maxLevel: 1 })));
      assert.deepEqual(paint(folded), paint(formatTree(short, theme, { config, graphic })));
      const reopened = render({ maxLevel: 1, collapsed: new Map([["0.1.0", false]]) });
      assert.equal(reopened.visibleDepth, 3);
      assert.deepEqual(paint(reopened), paint(partial));
      assert.deepEqual(expansionSteps(reopened, reopened.visibleDepth, reopened.depth), { minus: 2, plus: 3 });
    }
  }
});

test("hidden manual expansions and filtered-out branches do not contribute to the visible depth", () => {
  const root = parseJson('{"nav":{"child":{"nav":1}},"deep":[[[2]]]}');
  const config = { ...DEFAULT_CONFIG, transparencyEnd: 0 };
  const full = formatTree(root, "dark", { config });
  const original = structuredClone(full);
  const collapsed = new Map([["0.1", true], ["0.1.0", false], ["0.0.0", true]]);
  const normal = formatTree(root, "dark", { config, collapsed });
  assert.equal(normal.visibleDepth, 2);
  const search = query => previewLines(full, query, { theme: "dark", config, collapsed });
  const folded = search("nav");
  assert.equal(folded.visibleDepth, 2);
  assert.equal(folded.lines[2].colored, false);
  assert.equal(folded.matchCount, 2);
  assert.ok(folded.hits.has(folded.lines[1]));
  assert.ok([...folded.hits.keys()].some(line => !folded.lines.includes(line)));
  collapsed.set("0.0.0", false);
  const revealed = search("nav");
  assert.equal(revealed.visibleDepth, 3);
  assert.equal(revealed.lines[2].colored, true);
  assert.equal(revealed.lines[3].colored, false);
  assert.ok(revealed.hits.has(revealed.lines[3]));
  assert.equal(search("absent").visibleDepth, null);
  assert.equal(search("").visibleDepth, 4);
  assert.deepEqual(full, original);
});

test("rounded blocks mark subtree boundaries and preserve square rendering when disabled", () => {
  const tree = parseJson('{"a":{"x":1,"nested":{"y":2}},"b":true}');
  const rounded = formatTree(tree, "dark", { config: { ...DEFAULT_CONFIG, cornerRadius: 9 } });
  assert.equal(rounded.cornerRadius, 9);
  const nestedStart = rounded.lines.findIndex((line) => line.text.includes('"nested": {'));
  assert.equal(rounded.lines[nestedStart].roundTop, undefined);
  const nestedClose = rounded.lines.findIndex((line, index) => index > nestedStart && line.text.trim() === "}");
  assert.equal(rounded.lines[nestedClose].roundBottom, true);
  const nestedValue = rounded.lines.find((line) => line.text.includes('"x": 1,'));
  assert.equal(nestedValue.roundTop, true);
  assert.equal(nestedValue.roundBottom, undefined);
  assert.equal(nestedValue.underlay, nestedValue.indents.at(-1).background);
  const siblingLines = formatTree(parseJson('{"first":1,"middle":2,"last":3}')).lines.slice(1, -1);
  assert.equal(siblingLines[0].roundTop, true);
  assert.equal(siblingLines[0].roundBottom, undefined);
  assert.equal(siblingLines[1].roundTop, undefined);
  assert.equal(siblingLines[1].roundBottom, undefined);
  assert.equal(siblingLines[2].roundTop, undefined);
  assert.equal(siblingLines[2].roundBottom, true);
  const html = richHtml(rounded);
  assert.ok(html.includes("border-top-left-radius:9px;"));
  assert.ok(html.includes("border-bottom-left-radius:9px;"));
  assert.ok(html.includes("padding:0 calc(18px + 0ch) 0 4px;"));
  assert.ok(html.includes("border-top-right-radius:9px;"));
  assert.ok(html.includes("border-bottom-right-radius:9px;"));
  assert.ok(html.includes(`background-color:${nestedValue.underlay};`));

  const square = formatTree(tree, "dark", { config: { ...DEFAULT_CONFIG, roundedLines: false } });
  assert.ok(square.lines.every((line) => !line.roundTop && !line.roundBottom));
  assert.ok(!richHtml(square).includes("border-radius:"));
});

test("search is a case-insensitive literal match and includes recursive parent context", () => {
  const lines = formatTree(parseJson('{"account":{"profile":{"name":"Alice"},"state":"ready"},"other":{"name":"Bob"}}')).lines;
  const result = filterTreeLines(lines, "ALICE");
  assert.equal(result.matchCount, 1);
  assert.deepEqual(result.lines.map((line) => [line.kind, line.path]), [
    ["open", "0"],
    ["open", "0.0"],
    ["open", "0.0.0"],
    ["value", "0.0.0.0"],
    ["close", "0.0.0"],
    ["close", "0.0"],
    ["close", "0"],
  ]);
  assert.equal(result.lines[3].text.trim(), '"name": "Alice"');
  assert.equal(filterTreeLines(lines, "aLiCe").matchCount, 1);
  assert.equal(filterTreeLines(lines, "Alic[e").matchCount, 0);
  assert.equal(filterTreeLines(lines, "missing").lines.length, 0);
  assert.equal(filterTreeLines(lines, "").lines, lines);
});

test("a matching container key keeps all descendants, while a value match keeps only its path", () => {
  const tree = parseJson('{"crew":["other","navigation"],"systems":{"navigation":{"route":{"x":1},"mode":"auto"},"power":2},"extra":3}');
  for (const graphic of [false, true]) {
    const full = formatTree(tree, "dark", { graphic }).lines;
    const { lines, hits, matchCount } = filterTreeLines(full, "NAV", { graphic });
    assert.equal(matchCount, 2);
    assert.deepEqual([...hits.keys()].map(line => line.path), ["0.0.1", "0.1.0"]);
    assert.deepEqual(lines, full.filter(line => !["0.0.0", "0.1.1", "0.2"].includes(line.path)));
  }
});

test("a matching array includes nested matches, later elements and empty containers exactly once", () => {
  const tree = parseJson('{"items":[{"items":[1,2],"after":3},[],{},false],"other":0,"items":[null]}');
  for (const graphic of [false, true]) {
    const full = formatTree(tree, "dark", { graphic }).lines;
    const { lines, hits, matchCount } = filterTreeLines(full, "items", { graphic });
    assert.equal(matchCount, 3);
    assert.deepEqual([...hits.keys()].map(line => line.path), ["0.0", "0.0.0.0", "0.2"]);
    assert.deepEqual(lines, full.filter(line => line.path !== "0.1"));
  }
});

test("search folds preserve direct hits, depth overrides and the original document", () => {
  const tree = parseJson('{"wrapper":{"nav":{"navChild":[{"x":1}],"mode":"auto"},"other":2}}');
  for (const graphic of [false, true]) {
    const full = formatTree(tree, "dark", { graphic }).lines;
    const collapsed = new Map([["0.0.0", true]]);
    const { lines, hits, matchCount, foldable } = filterTreeLines(full, "nav", { graphic, collapsed });
    assert.equal(matchCount, 2);
    assert.deepEqual([...foldable], ["0.0.0"]);
    assert.deepEqual(lines.map(line => line.kind), ["open", "open", "collapsed", "close", "close"]);
    const folded = lines[2];
    assert.equal(folded.text.trim(), '"nav": { … },');
    assert.equal(folded.lineNumber, 3);
    assert.equal(folded.container.expanded, false);
    assert.ok(hits.get(folded).has(folded.tokens[0]));

    collapsed.set("0.0.0", false);
    const limited = filterTreeLines(full, "nav", { graphic, collapsed, maxLevel: 1 });
    assert.equal(limited.lines[3].text.trim(), '"navChild": [ … ],');
    assert.equal(limited.lines[4].text.trim(), '"mode": "auto"');
    assert.equal(limited.matchCount, 2);
    assert.equal(full[2].container.expanded, true);
    assert.deepEqual(filterTreeLines(full, "nav", { graphic }).lines, full.filter(line => line.path !== "0.0.1"));
  }
});

test("every level reveals another layer, including the last one", () => {
  const mission = '{"mission":"Éclipse","équipe":["Hana","Noé"],"coordonnées":{"x":12,"y":-5},"actif":true}';
  for (const source of [mission, '[{"a":[{"b":true}]}]', '['.repeat(MAX_DEPTH) + '1' + ']'.repeat(MAX_DEPTH)]) {
    const root = parseJson(source);
    for (const graphic of [false, true]) {
      let previous = "";
      for (let level = 1; level <= root.height; level++) {
        const view = formatTree(root, "dark", { graphic, maxLevel: level - 1 });
        assert.equal(view.visibleDepth, level);
        assert.notEqual(view.text, previous);
        assert.deepEqual(expansionSteps(view, level, view.depth), {
          minus: level === 1 ? null : level - 1,
          plus: level === root.height ? null : level + 1,
        });
        previous = view.text;
      }
      assert.equal(previous, formatTree(root, "dark", { graphic }).text);
    }
  }
});

test("scalars, empty containers and flat documents have a single level", () => {
  for (const source of ['42', 'null', '{}', '[]', '[1,2]', '{"a":[],"b":{},"c":1}']) {
    const view = formatTree(parseJson(source));
    assert.equal(view.depth, 1);
    assert.deepEqual(expansionSteps(view, 1, view.depth), { minus: null, plus: null });
  }
});

test("depth limits only offer a reset when it would change visible folds", () => {
  const tree = parseJson('{"wrapper":{"nav":{"child":[1]}}}');
  for (const graphic of [false, true]) {
    const full = formatTree(tree, "dark", { graphic });
    for (const level of [1, tree.height]) {
      const depth = level - 1;
      const reset = view => expansionSteps(view, level, tree.height)[level === 1 ? "minus" : "plus"];
      const collapsed = new Map();
      const view = () => formatTree(tree, "dark", { graphic, collapsed, maxLevel: depth });
      const folded = depth === 0;
      collapsed.set("0.0", !folded);
      assert.equal(reset(view()), level);
      collapsed.set("0.0", folded);
      assert.equal(reset(view()), null);
      const search = () => filterTreeLines(full.lines, "nav", { graphic, collapsed, maxLevel: depth });
      collapsed.set("0.0.0", !folded);
      assert.equal(reset(search()), level);
      collapsed.set("0.0.0", folded);
      assert.equal(reset(search()), null);
    }
  }
});

test("search highlights just matched fragments and counts each property once", () => {
  const { lines } = formatTree(parseJson('{"group":{"AlphaKey":"alpha and ALPHA","value":"Alpha","alpha":"other"}}'));
  for (const graphic of [false, true]) {
    const { matchCount, hits } = filterTreeLines(lines, "aLpHa", { graphic });
    assert.equal(matchCount, 3);
    assert.equal(hits.has(lines[1]), false);
    const parts = [...hits.values()].map(row => [...row].map(([token, ranges]) => {
      const text = graphic ? JSON.parse(token.text) : token.text;
      return [token.type, ranges.map(([a, b]) => text.slice(a, b))];
    }));
    assert.deepEqual(parts, [
      [["key", ["Alpha"]], ["string", ["alpha", "ALPHA"]]],
      [["string", ["Alpha"]]],
      [["key", ["alpha"]]],
    ]);
  }
});

test("search respects visible escapes, exact numeric text, literal punctuation and casing offsets", () => {
  const { lines } = formatTree(parseJson('{"a":"İx.\\u00e9","v":[1.00e+3,"[.*]"]}'));
  const graphic = { graphic: true };
  const token = lines[1].tokens[2];
  assert.deepEqual(filterTreeLines(lines, "x.É", graphic).hits.get(lines[1]).get(token), [[1, 4]]);
  assert.deepEqual(filterTreeLines(lines, "x.").hits.get(lines[1]).get(token), [[2, 4]]);
  assert.equal(filterTreeLines(lines, "1.00E+3", graphic).matchCount, 1);
  assert.equal(filterTreeLines(lines, "[.*]", graphic).matchCount, 1);
  assert.equal(filterTreeLines(lines, "#1", graphic).matchCount, 0);
  const crossToken = filterTreeLines(lines, 'a": "İx').hits.get(lines[1]);
  assert.equal(crossToken.size, 3);
  assert.deepEqual(crossToken.get(token), [[0, 3]]);
});

test("the viewer, Firefox and offline HTML share the same logo in both themes", async () => {
  const css = await readFile(new URL("./theme.css", import.meta.url), "utf8");
  const model = formatTree(parseJson("null"));
  for (const [i, name] of ["pink", "blue", "mint", "yellow"].entries()) {
    assert.ok(css.includes(`--brand-${name}: light-dark(${brandColors.light[i]}, ${brandColors.dark[i]})`));
  }
  for (const theme of ["light", "dark"]) {
    const html = richHtml(model, theme);
    assert.ok(html.includes(`href="data:image/svg+xml,${encodeURIComponent(faviconSvg())}"`));
    const logo = html.match(/<footer>.*?<\/svg>/)[0];
    assert.deepEqual([...logo.matchAll(/fill="(#[a-f0-9]{6})"/g)].map(match => match[1]), brandColors[theme]);
  }
});

test("HTML is standalone, escaped, interactive and includes all backgrounds and syntax colors", () => {
  const model = formatTree(parseJson('{"nested":{"html":"</span><script>alert(1)</script>","text":"a & b"}}'));
  const html = richHtml(model);
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes('<meta charset="UTF-8">'));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("a &amp; b"));
  assert.ok(html.includes("<script>"));
  assert.ok(html.includes("class=\"fold-toggle\""));
  assert.ok(html.includes('data-collapse-path="0.0"'));
  assert.ok(!html.includes('data-collapse-path="0"'));
  assert.ok(html.includes("{ … }"));
  assert.ok(html.includes("button.addEventListener('click'"));
  assert.ok(html.indexOf("<footer>") > html.indexOf("</pre>"));
  for (const [theme, ink, pink] of [["dark", "#f1f0f4", "#ff8fb5"], ["light", "#242731", "#e36190"]]) {
    const page = richHtml(model, theme);
    const link = page.match(/<footer>(<a .*?<\/a>)/)[1];
    assert.ok(link.includes('href="https://jsonpastel.net/" target="_blank" rel="noopener noreferrer"'));
    assert.match(link, /<svg [^>]*aria-hidden="true"/);
    assert.deepEqual([...link.matchAll(/<rect x="(\d+)"/g)].map(match => Number(match[1])), [0, 4, 7, 0]);
    assert.ok(link.includes(`fill="${pink}"`));
    assert.equal(link.replace(/<[^>]+>/g, ""), "json pastel.");
    assert.ok(page.includes(`color:${ink};`));
  }
  assert.doesNotMatch(html, /analytics\.mjs|cloudflareinsights|data-cf-beacon/);
  assert.ok(html.includes(`${model.lines.length} lines · ${model.depth} levels`));
  for (const line of model.lines) {
    assert.ok(html.includes(`background-color:${line.background}`));
    for (const token of line.tokens) assert.ok(html.includes(`color:${token.color}`));
  }
  const fragment = richHtml(model, "dark", false);
  assert.ok(!fragment.includes("<html"));
  assert.ok(!fragment.includes("<script>"));
  assert.ok(!fragment.includes("<footer>"));
});

function assertSyntaxContrast(theme, syntax, backgrounds) {
  const luminance = (color) => {
    let rgb;
    if (color.startsWith("#")) {
      rgb = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16) / 255);
    } else if (color.startsWith("rgb(")) {
      rgb = color.match(/\d+/g).map(channel => Number(channel) / 255);
    } else {
      const [h, saturation, lightness] = color.match(/[\d.]+/g).map(Number);
      const l = lightness / 100;
      const a = saturation / 100 * Math.min(l, 1 - l);
      rgb = [0, 8, 4].map((n) => {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))) / 255;
      });
    }
    const linear = rgb.map((channel) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
  };
  const inks = Object.entries(syntax).map(([type, color]) => [type, luminance(color)]);
  for (const background of backgrounds) {
    const surface = luminance(background);
    for (const [type, ink] of inks) {
      const contrast = (Math.max(surface, ink) + .05) / (Math.min(surface, ink) + .05);
      assert.ok(contrast >= 4.5, `${theme} ${type} on ${background}: ${contrast}`);
    }
  }
}

test("default syntax maintains 4.5:1 on rendered backgrounds and gradient endpoints in both themes", () => {
  // One hundred siblings sample the palette. Wrapping each in single-child
  // arrays keeps its hue interval while the renderer applies depth and opacity.
  const trees = [parseJson(frenchExample)];
  for (const height of [1, 2, 3, 7, 11]) {
    let branch = "value";
    for (let i = 1; i < height; i++) branch = [branch];
    trees.push(parseJson(JSON.stringify(Array(100).fill(branch))));
  }
  for (const theme of ["dark", "light"]) {
    const backgrounds = new Set();
    for (const tree of trees) for (const graphic of [false, true]) {
      for (const line of formatTree(tree, theme, { graphic }).lines) {
        backgrounds.add(line.background);
        backgrounds.add(line.gradientEnd);
      }
    }
    assertSyntaxContrast(theme, SYNTAX[theme], backgrounds);
  }
});

test("the published five-color preset retains 4.5:1 across the full hue sweep", () => {
  const legacy = decodeConfig("A");
  const palette = legacy.palette.map(hexToHsl);
  for (const theme of ["dark", "light"]) {
    const backgrounds = new Set();
    for (let index = 0; index <= 100; index++) {
      const base = { ...paletteAt(index / 100, palette), h: index * 3.6 };
      for (let depth = 0; depth <= 10; depth++) {
        backgrounds.add(backgroundColor(base, intensityAt(depth, 10, legacy), theme));
      }
    }
    assertSyntaxContrast(theme, legacy.syntax[theme], backgrounds);
  }
});
