import test from "node:test";
import assert from "node:assert/strict";
import { freshConfig, validateConfig, encodeConfig, decodeConfig } from "./config.mjs";
import { parseJson, formatTree } from "./engine.mjs";
import { buildSurfaces, surfaceMarkup } from "./surfaces.mjs";

const adjustments = ["saturation", "brightness", "transparency"];
const tree = parseJson('{"first":{"items":[{"value":1},{"value":2}]},"last":{"value":3}}');

test("disabled depth adjustments use 100% independently and retain their saved endpoints", () => {
  for (const theme of ["dark", "light"]) for (let mask = 0; mask < 8; mask++) {
    const config = { ...freshConfig(), saturationStart: 10, saturationEnd: 230,
      brightnessStart: 70, brightnessEnd: 180, transparencyStart: 0, transparencyEnd: 70 };
    const equivalent = { ...config };
    adjustments.forEach((key, index) => {
      config[`${key}Enabled`] = !(mask & (1 << index));
      if (!config[`${key}Enabled`]) equivalent[`${key}Start`] = equivalent[`${key}End`] = 100;
    });
    const snapshot = structuredClone(config);
    assert.deepEqual(formatTree(tree, theme, { config }), formatTree(tree, theme, { config: equivalent }));
    assert.deepEqual(config, snapshot, "rendering never overwrites saved endpoint values");
    const restored = decodeConfig(encodeConfig(config));
    assert.deepEqual(restored, config);
    if (mask) assert.match(encodeConfig(config), /^JP13\./);
    adjustments.forEach(key => { restored[`${key}Enabled`] = true; });
    assert.deepEqual(formatTree(tree, theme, { config: restored }), formatTree(tree, theme, {
      config: { ...config, saturationEnabled: true, brightnessEnabled: true, transparencyEnabled: true },
    }));
  }
});

test("JP13 supports every radius, preserved folds and all toggle combinations without changing old links", () => {
  for (let mask = 1; mask < 8; mask++) for (const cornerRadius of [0, 1, 5, 12]) {
    const config = { ...freshConfig(), cornerRadius, saturationStart: 0, brightnessEnd: 250,
      transparencyStart: 35, collapsed: [["0.0", true], ["0.0.0", false]] };
    adjustments.forEach((key, index) => { config[`${key}Enabled`] = !(mask & (1 << index)); });
    const code = encodeConfig(config);
    assert.match(code, /^JP13\./);
    assert.deepEqual(decodeConfig(code), config);
    assert.equal(encodeConfig(decodeConfig(code)), code);
    assert.throws(() => decodeConfig(code.slice(0, -8) + "00000000"));
  }
  for (const key of adjustments) {
    assert.equal(decodeConfig("JP8.gAAA.8a7531c3")[`${key}Enabled`], true);
    for (const invalid of [0, 1, "false", null]) {
      assert.throws(() => validateConfig({ ...freshConfig(), [`${key}Enabled`]: invalid }));
    }
  }
  assert.equal(encodeConfig(decodeConfig("JP8.gAAA.8a7531c3")), "JP8.gAAA.8a7531c3");
});

test("shadow geometry, blur and intensity stay identical at every background opacity", () => {
  for (const theme of ["dark", "light"]) {
    const config = { ...freshConfig(), levelShadows: true, shadowIntensity: 65, shadowBlur: 13 };
    const shadowStyles = model => surfaceMarkup(buildSurfaces(model.lines), model).match(/box-shadow:[^;]+;/g);
    const full = formatTree(tree, theme, { config });
    const expected = shadowStyles(full);
    assert.ok(expected.length > 0);
    for (const [transparencyStart, transparencyEnd] of [[0, 0], [1, 1], [50, 50], [0, 100], [100, 0]]) {
      const faded = formatTree(tree, theme, { config: { ...config, transparencyStart, transparencyEnd } });
      assert.deepEqual(shadowStyles(faded), expected);
      assert.deepEqual(buildSurfaces(faded.lines).map(({ depth, start, end }) => [depth, start, end]),
        buildSurfaces(full.lines).map(({ depth, start, end }) => [depth, start, end]));
    }
    assert.equal(shadowStyles(formatTree(tree, theme, { config: { ...config, levelShadows: false } })), null);
  }
});
