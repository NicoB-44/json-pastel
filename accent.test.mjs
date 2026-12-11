import test from "node:test";
import assert from "node:assert/strict";
import { deriveAccent } from "./accent.mjs";

function contrast(first, second) {
  const luminances = [first, second].map((hex) => {
    return [.2126, .7152, .0722].reduce((sum, weight, index) => {
      const start = index * 2 + 1;
      const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
      const linear = value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
      return sum + weight * linear;
    }, 0);
  });
  return (Math.max(...luminances) + .05) / (Math.min(...luminances) + .05);
}

test("palette accents keep buttons and links readable for extreme colors in both themes", () => {
  for (const seed of ["#000000", "#FFFFFF", "#FF0000", "#00FF00", "#0000FF", "#FFFF00", "#201233", "#FEFEFE", "#F7C8D8"]) {
    const { fill, lightInk, lightAccent, darkInk } = deriveAccent(seed);
    assert.ok(contrast(fill, "#232026") >= 4.5, `${seed}: button text`);
    assert.ok(contrast(lightInk, "#EFF1F6") >= 4.5, `${seed}: light theme`);
    assert.ok(contrast(lightAccent, "#EFF1F6") >= 3, `${seed}: light theme controls and large heading`);
    assert.ok(contrast(darkInk, "#24282F") >= 4.5, `${seed}: dark theme`);
    assert.ok(contrast(fill, "#383941") >= 4.5, `${seed}: guided tour`);
  }
});

test("light-theme pink stays colorful, with a lighter shade for controls than small text", () => {
  const { lightInk, lightAccent } = deriveAccent("#F7C8D8");
  for (const shade of [lightInk, lightAccent]) {
    const red = Number.parseInt(shade.slice(1, 3), 16);
    const green = Number.parseInt(shade.slice(3, 5), 16);
    assert.ok(red - green >= 38, "retain the pink instead of darkening it into gray");
  }
  assert.ok(contrast(lightAccent, "#FFFFFF") < contrast(lightInk, "#FFFFFF"));
  for (const seed of ["#201233", "#10364F"]) {
    assert.equal(deriveAccent(seed).lightInk, seed.toLowerCase(), "already readable colors remain unchanged");
    assert.equal(deriveAccent(seed).lightAccent, seed.toLowerCase());
  }
});

test("light-theme accents retain contrast across the sRGB gamut", () => {
  for (const red of [0, 51, 102, 153, 204, 255]) {
    for (const green of [0, 51, 102, 153, 204, 255]) {
      for (const blue of [0, 51, 102, 153, 204, 255]) {
        const seed = "#" + [red, green, blue].map(value => value.toString(16).padStart(2, "0")).join("");
        const { lightInk, lightAccent } = deriveAccent(seed);
        assert.ok(contrast(lightInk, "#EFF1F6") >= 4.5, `${seed}: small text`);
        assert.ok(contrast(lightAccent, "#EFF1F6") >= 3, `${seed}: controls`);
      }
    }
  }
});

test("a pastel can be used as supplied and monochrome extremes stay neutral", () => {
  assert.equal(deriveAccent("#F7C8D8").fill, "#f7c8d8");
  for (const seed of ["#000000", "#FFFFFF"]) {
    for (const shade of Object.values(deriveAccent(seed))) {
      assert.match(shade, /^#([\da-f]{2})\1\1$/);
    }
  }
  for (const shade of Object.values(deriveAccent("#FF0000"))) {
    assert.equal(shade.slice(3, 5), shade.slice(5, 7));
    assert.ok(Number.parseInt(shade.slice(1, 3), 16) > Number.parseInt(shade.slice(3, 5), 16));
  }
});
