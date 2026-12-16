import test from "node:test";
import assert from "node:assert/strict";
import { freshConfig } from "./config.mjs";
import { parseJson, formatTree, exportSnapshot } from "./engine.mjs";

const palette = ["#AD0D0D", "#15FF00"];
const config = { ...freshConfig(), palette, brightnessStart: 100, transparencyStart: 50 };
const row = (model, path) => model.lines.find(line => line.path === path);

test("the viewer blends swatches in OKLab before applying opacity", () => {
  const tree = parseJson("[0,1]");
  const blended = formatTree(tree, "light", { config });
  assert.equal(row(blended, "0.1").background, "rgb(206, 200, 132)");
  assert.equal(row(blended, "0.0").gradientEnd, row(blended, "0.1").background);
  assert.equal(row(blended, "0.0").background, "rgb(210, 131, 132)");
  assert.equal(row(blended, "0.1").gradientEnd, "rgb(134, 252, 125)");
});

test("OKLab preserves palette stops, grays and repeated colors", () => {
  const render = palette => formatTree(parseJson("[0,1,2,3]"), "light", {
    config: { ...freshConfig(), palette, brightnessStart: 100, transparencyStart: 100 },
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
    const render = paletteMode => formatTree(tree, theme, {
      config: { ...config, paletteMode },
    });
    const alternating = render("alternating");
    const blended = render("hybrid");
    assert.equal(row(alternating, "0.0").background, row(blended, "0.0").background);
    assert.notEqual(row(alternating, "0.0.1").background, row(blended, "0.0.1").background);
    assert.equal(row(blended, "0.0.1").background, row(blended, "0.1.1").background);
    assert.equal(row(alternating, "0.0.1").background, row(alternating, "0.0.0").gradientEnd);
  }
});

test("folded previews and rich text exported from graphic mode keep OKLab colors", () => {
  const tree = parseJson("[[0,1],[2,3]]");
  const options = { config, graphic: true };
  const fullModel = formatTree(tree, "light", options);
  const folded = formatTree(tree, "light", { ...options, collapsed: new Map([["0.1", true]]) });
  const snapshot = exportSnapshot("copy", { tree, fullModel, config, theme: "light", graphic: true });
  for (const model of [fullModel, folded, snapshot.model]) {
    assert.equal(row(model, "0.1").background, "rgb(206, 200, 132)");
  }
});
