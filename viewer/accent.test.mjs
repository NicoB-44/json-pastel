import test from "node:test";
import assert from "node:assert/strict";
import { brandColors } from "./brand.mjs";
import { deriveAccent, applyInterfacePalette, iconColors, paletteBackdrop } from "./accent.mjs";

test("the first swatch drives accents, the endpoints drive icons, and the whole palette drives the page", () => {
  const colors = ["#F7C8D8", "#CFE6FF", "#FFF1C9"];
  const vars = {};
  const style = { setProperty: (name, value) => { vars[name] = value; } };
  applyInterfacePalette(style, colors);
  assert.equal(vars["--accent"], deriveAccent(colors[0]).fill);
  assert.deepEqual(iconColors(colors, "light"), ["#b3003d", "#b38400"]);
  assert.deepEqual(iconColors(colors, "dark"), ["#ff4d89", "#ffd14d"]);
  const icons = vars["--mode-gradient"];
  const page = vars["--palette-backdrop"];
  assert.equal(icons, "linear-gradient(135deg, light-dark(#b3003d, #ff4d89), light-dark(#b38400, #ffd14d))");
  assert.deepEqual(page.match(/#[0-9A-F]{6}/g), [...colors].reverse());
  assert.match(page, /at 100% 100%/);
  assert.ok(page.endsWith("var(--page) 100%)"));
  applyInterfacePalette(style, [colors[0], "#FF00FF", colors[2]]);
  assert.notEqual(vars["--palette-backdrop"], page);
  assert.equal(vars["--mode-gradient"], icons);
  assert.equal(vars["--accent"], deriveAccent(colors[0]).fill);
  for (const theme of ["light", "dark"]) {
    assert.deepEqual(iconColors([...colors].reverse(), theme), iconColors(colors, theme).reverse());
  }
});

test("icons preserve the endpoint hues at full saturation and 35% or 65% HSL lightness", () => {
  for (const [colors, light, dark] of [
    [["#0049A4", "#00C191"], ["#004fb3", "#00b386"], ["#4d9cff", "#4dffd3"]],
    [["#182055", "#580d6b"], ["#0017b3", "#8e00b3"], ["#4d64ff", "#db4dff"]],
    [["#ff0000", "#0000ff"], ["#b30000", "#0000b3"], ["#ff4d4d", "#4d4dff"]],
    [["#000000", "#FFFFFF"], ["#595959", "#595959"], ["#a6a6a6", "#a6a6a6"]],
    [["#808080"], ["#595959", "#595959"], ["#a6a6a6", "#a6a6a6"]],
  ]) {
    assert.deepEqual(iconColors(colors, "light"), light);
    assert.deepEqual(iconColors(colors, "dark"), dark);
  }
});

test("the radial wash handles one swatch and the full 24-swatch range", () => {
  const [first, last] = iconColors(["#123456"], "dark");
  assert.equal(first, last);
  for (const n of [1, 2, 5, 24]) {
    const palette = Array(n).fill("#123456");
    const radii = Array.from(paletteBackdrop(palette).matchAll(/var\(--page\)\) ([\d.]+)%/g), m => Number(m[1]));
    assert.equal(radii.length, n);
    assert.equal(radii[0], 0);
    assert.ok(radii.every((r, i) => r < 100 && (!i || r > radii[i-1])));
  }
});

test("the title transitions from 30% to the half-size ellipse on both axes", () => {
  const vars = {};
  const style = { setProperty: (name, value) => { vars[name] = value; } };
  for (const n of [1, 2, 5, 24]) {
    const palette = Array.from({ length: n }, (_, i) => "#" + i.toString(16).padStart(6, "0"));
    const expected = [...palette].reverse();
    applyInterfacePalette(style, palette);
    const title = vars["--title-gradient"];
    assert.match(title, /^radial-gradient\(ellipse 50% 50% at 100% 100% in oklab,/);
    assert.deepEqual(title.match(/#[0-9a-f]{6}/g), n === 1 ? [...expected, ...expected] : expected);
    const radii = Array.from(title.matchAll(/ h\) (\d+)%/g), match => Number(match[1]));
    assert.deepEqual(radii, n > 2 ? [30, 100, 140] : [30, 140]);
  }
});

test("the four logo strokes stand out on the page and export backgrounds", () => {
  for (const [theme, backgrounds] of [["light", ["#f8f8fa", "#ffffff"]], ["dark", ["#111316", "#191c20"]]]) {
    for (const [index, color] of brandColors[theme].entries()) {
      // The short yellow stroke is lighter on purpose. The other strokes keep 3:1.
      const minimum = theme === "light" && index === 3 ? 2 : 3;
      for (const bg of backgrounds) assert.ok(contrast(color, bg) >= minimum, `${color} on ${bg}`);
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
