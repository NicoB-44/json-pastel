import test from "node:test";
import assert from "node:assert/strict";
import { deriveAccent, applyInterfacePalette, iconColors, paletteBackdrop } from "./accent.mjs";

test("the first swatch drives accents, the endpoints drive icons, and the whole palette drives the page", () => {
  const colors = ["#F7C8D8", "#CFE6FF", "#FFF1C9"];
  const vars = {};
  const style = { setProperty: (name, value) => { vars[name] = value; } };
  applyInterfacePalette(style, colors);
  assert.equal(vars["--accent"], deriveAccent(colors[0]).fill);
  assert.deepEqual(iconColors(colors), ["#e3608c", "#e8c55f"]);
  const icons = vars["--mode-gradient"];
  const page = vars["--palette-backdrop"];
  assert.equal(icons, "linear-gradient(135deg, #e3608c, #e8c55f)");
  assert.deepEqual(page.match(/#[0-9A-F]{6}/g), [...colors].reverse());
  assert.match(page, /at 100% 100%/);
  assert.ok(page.endsWith("var(--page) 100%)"));
  applyInterfacePalette(style, [colors[0], "#FF00FF", colors[2]]);
  assert.notEqual(vars["--palette-backdrop"], page);
  assert.equal(vars["--mode-gradient"], icons);
  assert.equal(vars["--accent"], deriveAccent(colors[0]).fill);
  assert.deepEqual(iconColors([...colors].reverse()), iconColors(colors).reverse());
});

test("the radial wash handles one swatch and the full 24-swatch range", () => {
  const [first, last] = iconColors(["#123456"]);
  assert.equal(first, last);
  for (const n of [1, 2, 5, 24]) {
    const palette = Array(n).fill("#123456");
    const radii = Array.from(paletteBackdrop(palette).matchAll(/var\(--page\)\) ([\d.]+)%/g), m => Number(m[1]));
    assert.equal(radii.length, n);
    assert.equal(radii[0], 0);
    assert.ok(radii.every((r, i) => r < 100 && (!i || r > radii[i-1])));
  }
});

test("the title follows the full palette from the bottom right and gives the middle hues more space", () => {
  const vars = {};
  const style = { setProperty: (name, value) => { vars[name] = value; } };
  for (const n of [1, 2, 5, 24]) {
    const palette = Array.from({ length: n }, (_, i) => "#" + i.toString(16).padStart(6, "0"));
    const expected = [...palette].reverse();
    applyInterfacePalette(style, palette);
    const title = vars["--title-gradient"];
    assert.match(title, /^radial-gradient\(ellipse farthest-corner at 100% 100% in oklab,/);
    assert.deepEqual(title.match(/#[0-9a-f]{6}/g), n === 1 ? [...expected, ...expected] : expected);
    const radii = Array.from(title.matchAll(/\) ([\d.]+)%/g), m => Number(m[1]));
    assert.equal(radii.length, Math.max(2, n));
    assert.ok(radii.every((r, i) => r >= 0 && r <= 100 && (!i || r > radii[i - 1])));
    if (n === 5) {
      assert.ok(radii[2] - radii[1] > radii[1] - radii[0]);
      assert.ok(radii[3] - radii[2] > radii[4] - radii[3]);
    }
  }
});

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
