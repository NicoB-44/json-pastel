import test from "node:test";
import assert from "node:assert/strict";
import { freshConfig } from "./config.mjs";
import { parseJson, formatTree, exportSnapshot } from "./engine.mjs";

const palette = ["#AD0D0D", "#15FF00"];
const config = { ...freshConfig(), palette, transparencyStart: 50 };
const row = (model, path) => model.lines.find(line => line.path === path);

test("L12 mixes the two swatches in OKLab before applying opacity and keeps RYB available", () => {
  const tree = parseJson("[0,1]");
  const original = formatTree(tree, "light", { config });
  const blended = formatTree(tree, "light", { config, oklab: true });
  assert.equal(blended.text, original.text);
  assert.equal(row(original, "0.1").background, "rgb(230, 203, 129)");
  assert.equal(row(blended, "0.1").background, "rgb(206, 200, 132)");
  assert.equal(row(blended, "0.0").gradientEnd, row(blended, "0.1").background);
  assert.equal(row(blended, "0.0").background, row(original, "0.0").background);
  assert.equal(row(blended, "0.1").gradientEnd, row(original, "0.1").gradientEnd);
});

test("OKLab preserves palette stops, grays and repeated colors", () => {
  const render = palette => formatTree(parseJson("[0,1,2,3]"), "light", {
    config: { ...freshConfig(), palette }, oklab: true,
  });
  const colors = render(["#FFFF00", "#0000FF", "#FFFFFF"]);
  assert.equal(row(colors, "0.1").background, "hsl(198.13 44.92% 60.15%)");
  assert.equal(row(colors, "0.2").background, "hsl(240.00 100.00% 50.00%)");
  const gray = render(["#000000", "#FFFFFF"]);
  assert.equal(row(gray, "0.2").background, "hsl(0.00 0.00% 38.86%)");
  for (const palette of [["#FF0000"], ["#FF0000", "#FF0000"]]) {
    assert.ok(render(palette).lines.every(line => line.background === line.gradientEnd));
  }
});

test("hybrid blends descendants in both directions while alternating skips interpolation", () => {
  const tree = parseJson("[[0,1],[2,3]]");
  for (const theme of ["light", "dark"]) {
    const render = (paletteMode, oklab) => formatTree(tree, theme, {
      config: { ...config, paletteMode }, oklab,
    });
    const original = render("hybrid", false);
    const blended = render("hybrid", true);
    assert.equal(row(original, "0.0").background, row(blended, "0.0").background);
    assert.notEqual(row(original, "0.0.1").background, row(blended, "0.0.1").background);
    assert.equal(row(blended, "0.0.1").background, row(blended, "0.1.1").background);
    assert.deepEqual(render("alternating", true).lines, render("alternating", false).lines);
  }
});

test("folded previews and rich text exported from graphic mode keep the experiment's colors", () => {
  const tree = parseJson("[[0,1],[2,3]]");
  const options = { config, graphic: true, oklab: true };
  const fullModel = formatTree(tree, "light", options);
  const folded = formatTree(tree, "light", { ...options, collapsed: new Map([["0.1", true]]) });
  const snapshot = exportSnapshot("rich", { tree, fullModel, config, theme: "light", graphic: true });
  for (const model of [fullModel, folded, snapshot.model]) {
    assert.equal(row(model, "0.1").background, "rgb(206, 200, 132)");
  }
});
