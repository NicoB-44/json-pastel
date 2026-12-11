import test from "node:test";
import assert from "node:assert/strict";
import { freshConfig, encodeConfig, decodeConfig } from "./config.mjs";
import { parseJson, formatTree, hexToHsl, interpolateColor, intensityAt, backgroundColor, richHtml } from "./engine.mjs";
import { buildSurfaces } from "./surfaces.mjs";

const config = { ...freshConfig(), paletteMode: "hybrid", palette: ["#FFFF00", "#0000FF", "#FF0000"],
  saturationEnabled: false, brightnessEnabled: false, transparencyEnabled: false };
const colors = config.palette.map(hexToHsl);
const render = (source, theme = "light", options = {}) => formatTree(parseJson(source), theme, { config, ...options });
const row = (model, path) => model.lines.find(line => line.path === path && line.kind !== "close");
const paint = (base, theme) => backgroundColor(base, intensityAt(0, 1, config), theme);

test("hybrid alternates first siblings, wraps and recursively subdivides each branch", () => {
  const source = '[{"a":[0,1],"b":2},[3,4],{"c":5,"d":6},{"e":7,"f":8}]';
  for (const theme of ["light", "dark"]) {
    const model = render(source, theme);
    const expected = [
      ["0.0", colors[0], colors[1]],
      ["0.1", colors[1], colors[2]],
      ["0.2", colors[2], colors[0]],
      ["0.3", colors[0], colors[1]],
      ["0.0.0", colors[0], interpolateColor(colors[0], colors[1], .5)],
      ["0.0.1", interpolateColor(colors[0], colors[1], .5), colors[1]],
      ["0.0.0.1", interpolateColor(colors[0], colors[1], .25), interpolateColor(colors[0], colors[1], .5)],
      ["0.1.1", interpolateColor(colors[1], colors[2], .5), colors[2]],
      ["0.2.1", interpolateColor(colors[2], colors[0], .5), colors[0]],
    ];
    for (const [path, from, to] of expected) {
      assert.equal(row(model, path).background, paint(from, theme), path);
      assert.equal(row(model, path).gradientEnd, paint(to, theme), path);
    }
    assert.equal(row(model, "0.0.1").background, paint(hexToHsl("#00FF00"), theme), "yellow to blue goes through green");
    const surfaces = buildSurfaces(model.lines);
    for (const [path] of expected) {
      const zone = surfaces.flatMap(surface => surface.zones).find(zone => zone.path === path);
      assert.equal(zone.background, row(model, path).background);
      assert.equal(zone.gradientEnd, row(model, path).gradientEnd);
    }
    const html = richHtml(model, { standalone: true });
    assert.ok(html.includes(row(model, "0.2.1").gradientEnd));
  }
});

test("hybrid skips leading object and array wrappers and preserves ranges through later single children", () => {
  const source = '{"a":{"only":{"x":1,"y":2}},"b":[3,4]}';
  const bare = render(source);
  const wrapped = render(`{"data":[${source}]}`);
  for (const line of bare.lines.filter(line => line.path !== "0")) {
    const other = wrapped.lines.find(candidate => candidate.path === "0.0.0" + line.path.slice(1) && candidate.kind === line.kind);
    assert.equal(other.background, line.background);
    assert.equal(other.gradientEnd, line.gradientEnd);
  }
  assert.equal(row(bare, "0.0.0.1").background, paint(hexToHsl("#00FF00"), "light"));
  assert.equal(row(bare, "0.0.0.1").gradientEnd, paint(colors[1], "light"));
});

test("hybrid starts at sibling scalar properties too and handles degenerate trees and monochrome palettes", () => {
  const scalarSiblings = render('{"data":{"a":1,"b":2,"c":3,"d":4}}');
  assert.equal(row(scalarSiblings, "0.0.1").background, paint(colors[1], "light"));
  assert.equal(row(scalarSiblings, "0.0.3").background, paint(colors[0], "light"));
  for (const source of ['1', 'null', '{}', '[]', '{"only":[{"leaf":1}]}', '[[0,1],[2,3]]']) {
    const model = render(source);
    assert.deepEqual(JSON.parse(model.text), JSON.parse(source));
    const mono = render(source, "light", { config: { ...config, palette: ["#123456"] } });
    assert.ok(mono.lines.every(line => line.background === line.gradientEnd));
  }
});

test("hybrid branch colors survive folding and appending a first-level sibling", () => {
  const source = '{"data":[{"a":[1,2],"b":3},{"c":4,"d":5}]}';
  const full = render(source);
  const folded = render(source, "light", { collapsed: new Map([["0.0.0", true]]) });
  for (const line of folded.lines) {
    assert.equal(line.background, row(full, line.path).background);
    assert.equal(line.gradientEnd, row(full, line.path).gradientEnd);
  }
  const extended = render('{"data":[{"a":[1,2],"b":3},{"c":4,"d":5},{}]}');
  for (const line of full.lines) {
    assert.equal(line.background, row(extended, line.path).background);
    assert.equal(line.gradientEnd, row(extended, line.path).gradientEnd);
  }
});

test("JP14 round-trips hybrid with all depth toggles and previous display settings", () => {
  for (let mask = 0; mask < 8; mask++) {
    const settings = { ...freshConfig(), paletteMode: "hybrid", palette: ["#123456", "#ABCDEF"],
      cornerRadius: 0, shadowBlur: 24, gradientIntensity: 17, shadowIntensity: 0,
      saturationEnabled: Boolean(mask & 1), brightnessEnabled: Boolean(mask & 2), transparencyEnabled: Boolean(mask & 4),
      brightnessStart: 50, brightnessEnd: 250, transparencyStart: 80, transparencyEnd: 20,
      maxLevel: 3, collapsed: [["0.0", true], ["0.1.0", false]], sourceHidden: true };
    const code = encodeConfig(settings);
    assert.match(code, /^JP14\./);
    assert.deepEqual(decodeConfig(code), settings);
    assert.equal(encodeConfig(decodeConfig(code)), code);
    assert.throws(() => decodeConfig(code.replace("JP14.", "JP13.")));
    assert.throws(() => decodeConfig(code.slice(0, -8) + "00000000"));
  }
  for (const paletteMode of ["interpolated", "alternating"]) {
    assert.ok(!encodeConfig({ ...freshConfig(), paletteMode }).startsWith("JP14."));
  }
});
