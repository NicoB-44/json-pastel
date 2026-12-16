import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { buildSurfaces, surfaceMarkup, withSearchContrast } from "./surfaces.mjs";
import { parseJson, formatTree, filterTreeLines, richHtml, backgroundColor, hexToHsl, intensityAt, paletteAt } from "./engine.mjs";
import { freshConfig, encodeConfig, decodeConfig, validateConfig } from "./config.mjs";
import { pngBlob } from "./png-export.mjs";
import { paintGraphicBlock } from "./graphic.mjs";

const sample = '{"observations":[{"secteur":"Rosee","mesures":{"temperature":-18.4,"luminosite":0.82}},{"secteur":"Brume","mesures":{"temperature":-31.2,"luminosite":0.64}}]}';
const makeModel = (config = {}, options = {}) => formatTree(parseJson(sample), "light", { config: { ...freshConfig(), ...config }, ...options });

test("search separates matched surfaces from context without tinting syntax or the original document", () => {
  const tree = parseJson('{"wrapper":{"nav":{"child":1,"label":"navigation"}}}');
  for (const theme of ["dark", "light"]) {
    for (const graphic of [false, true]) {
      const { lines } = formatTree(tree, theme, { graphic });
      const original = structuredClone(lines);
      const result = filterTreeLines(lines, "nav", { graphic });
      const painted = withSearchContrast(result, theme);
      assert.equal(painted.matchCount, 2);
      assert.deepEqual([...painted.hits.keys()].map(line => line.path), ["0.0.0", "0.0.0.1"]);
      for (const [i, line] of painted.lines.entries()) {
        const direct = ["0.0.0", "0.0.0.1"].includes(line.path);
        if (direct) {
          assert.equal(line, lines[i]);
        } else {
          const tint = theme === "dark" ? "black" : "white";
          assert.ok(line.background.includes(tint));
          assert.ok(line.gradientEnd.includes(tint));
        }
        assert.equal(line.tokens, lines[i].tokens);
        assert.equal(painted.hits.get(line), result.hits.get(lines[i]));
      }
      assert.deepEqual(lines, original);
      assert.equal(withSearchContrast(filterTreeLines(lines, ""), theme).lines, lines);
    }
  }
});

test("search contrast preserves hidden results for navigation through folded branches", () => {
  const tree = parseJson('{"nav":{"child":"nav"},"other":"nav"}');
  for (const graphic of [false, true]) {
    const full = formatTree(tree, "dark", { graphic }).lines;
    const collapsed = new Map([["0.0", true]]);
    const result = filterTreeLines(full, "nav", { graphic, collapsed });
    const painted = withSearchContrast(result, "dark");
    assert.equal(painted.hits.size, 3);
    assert.ok(painted.hits.has(full[2]));
    assert.ok(!painted.lines.includes(full[2]));
    assert.equal(painted.lines[1].kind, "collapsed");
    assert.equal(painted.lines[1].background, full[1].background);
    assert.ok(painted.hits.has(painted.lines[1]));
  }
});

test("adjacent objects share one contour but keep distinct continuous color zones", () => {
  const model = makeModel();
  const surfaces = buildSurfaces(model.lines);
  const objects = surfaces.filter(surface => surface.depth === 2);
  assert.equal(objects.length, 1, "no new contour between consecutive array objects");
  assert.deepEqual(objects[0].zones.map(zone => [zone.path, zone.start, zone.end]), [["0.0.0", 2, 9], ["0.0.1", 9, 16]]);
  assert.deepEqual([objects[0].start, objects[0].end], [2, 16]);
  assert.equal(surfaces.filter(surface => surface.depth === 3).length, 2, "returning to the parent separates deeper surfaces");
  assert.equal(surfaces.filter(surface => surface.depth === 4).length, 2);
  assert.notEqual(objects[0].zones[0].background, objects[0].zones[1].background);
  assert.equal(surfaces[0].end, model.lines.length, "parent continues behind all descendants");
});

test("search recomputes both corners and bounds when only a middle sibling remains", () => {
  const model = formatTree(parseJson('{"first":1,"middle":2,"last":3}'));
  const { lines } = filterTreeLines(model.lines, "middle");
  const surfaces = buildSurfaces(lines);
  assert.deepEqual(surfaces.map(surface => [surface.depth, surface.start, surface.end]), [[0, 0, 3], [1, 1, 2]]);
  const html = surfaceMarkup(surfaces, model);
  assert.equal((html.match(/class="level-surface"/g) || []).length, 2);
  assert.equal((html.match(/border-top-left-radius/g) || []).length, 4);
  assert.equal((html.match(/border-bottom-left-radius/g) || []).length, 4);
  assert.equal((html.match(/border-top-right-radius/g) || []).length, 4);
  assert.equal((html.match(/border-bottom-right-radius/g) || []).length, 4);
  assert.deepEqual(buildSurfaces(filterTreeLines(model.lines, "missing").lines), []);
});

test("folding shrinks surfaces and preserves each element's color endpoints", () => {
  const full = makeModel();
  const folded = makeModel({}, { collapsed: new Map([["0.0.0", true]]) });
  const objects = buildSurfaces(folded.lines).find(surface => surface.depth === 2);
  assert.equal(objects.zones.length, 2);
  assert.equal(objects.zones[0].end - objects.zones[0].start, 1);
  assert.equal(objects.zones[1].end - objects.zones[1].start, 7);
  const original = full.lines.find(line => line.path === "0.0.0");
  assert.equal(objects.zones[0].background, original.background);
  assert.equal(objects.zones[0].gradientEnd, original.gradientEnd);
});

test("without gradients each painted band retains the original ancestor or row color", () => {
  for (const paletteMode of ["interpolated", "alternating"]) {
    const model = makeModel({ paletteMode });
    const surfaces = buildSurfaces(model.lines);
    model.lines.forEach((line, i) => {
      const expected = [...line.indents.map(indent => indent.background), line.background];
      expected.forEach((color, depth) => {
        const surface = surfaces.find(surface => surface.depth === depth && surface.start <= i && surface.end > i);
        const zone = surface.zones.find(zone => zone.start <= i && zone.end > i);
        assert.equal(zone.background, color, `row ${i}, depth ${depth}`);
      });
    });
  }
});

test("gradient endpoints use the next alternating swatch or the end of the interpolated interval", () => {
  const root = parseJson('{"a":1,"b":2,"c":3}');
  const config = { ...freshConfig(), palette: ["#FF0000", "#00FF00", "#0000FF"], neutralSingleLevels: false };
  const colors = config.palette.map(hexToHsl);
  for (const mode of ["alternating", "interpolated"]) {
    const model = formatTree(root, "light", { config: { ...config, paletteMode: mode } });
    const siblings = model.lines.slice(1, -1);
    siblings.forEach((line, i) => {
      const endpoint = mode === "alternating" ? colors[(i + 1) % colors.length] : paletteAt((i + 1) / 3, colors);
      assert.equal(line.gradientEnd, backgroundColor(endpoint, intensityAt(0, 1, config), "light", config.transparencyStart / 100));
    });
  }
  const mono = makeModel({ palette: ["#123456"] });
  assert.ok(mono.lines.every(line => line.background === line.gradientEnd));
});

test("graphic and colored blocks blend from the bottom right in OKLab in all palette modes", () => {
  for (const paletteMode of ["interpolated", "hybrid", "alternating"]) {
    const model = makeModel({ paletteMode, palette: ["#FFFF00", "#0000FF"], gradientIntensity: 75 });
    const line = model.lines.find(line => line.colored && line.gradientEnd !== line.background);
    const expected = `radial-gradient(ellipse 85% 110% at 100% 100% in oklab, ${line.gradientEnd}, ${line.background} 100%)`;
    const style = { setProperty(key, value) { this[key] = value; }, removeProperty(key) { delete this[key]; } };
    const block = { style, classList: { add() {} } };
    paintGraphicBlock(block, line, model);
    assert.equal(style["--graphic-gradient"], expected);
    assert.equal(style["--graphic-opacity"], .75);
    assert.ok(surfaceMarkup(buildSurfaces(model.lines), model).includes(expected));
    assert.ok(richHtml(model, "light", true).includes(expected));
    paintGraphicBlock(block, line, { ...model, radialGradients: false });
    assert.equal(style["--graphic-gradient"], undefined);
  }
});

test("shadows, gradients and rounding work independently and disappear on neutral surfaces", () => {
  for (const levelShadows of [false, true]) for (const radialGradients of [false, true]) for (const roundedLines of [false, true]) {
    const model = makeModel({ levelShadows, radialGradients, roundedLines });
    const surfaces = buildSurfaces(model.lines);
    const html = surfaceMarkup(surfaces, model);
    const colored = surfaces.filter(surface => surface.zones.some(zone => zone.colored));
    assert.equal((html.match(/box-shadow:/g) || []).length, levelShadows ? colored.length : 0);
    assert.equal(html.includes("radial-gradient("), radialGradients);
    assert.equal(html.includes("border-top-left-radius:"), roundedLines);
    for (const config of [{ hierarchicalColors: false }, { transparencyStart: 0, transparencyEnd: 0 }]) {
      const neutral = makeModel({ ...config, levelShadows, radialGradients, roundedLines });
      const paint = surfaceMarkup(buildSurfaces(neutral.lines), neutral);
      assert.equal(paint.includes("box-shadow:"), levelShadows && config.hierarchicalColors !== false);
      assert.ok(!paint.includes("radial-gradient("));
    }
  }
});

test("Encoding restores independent effects without altering published JP8 settings", () => {
  const legacy = { ...decodeConfig("A"), levelShadows: false, radialGradients: false,
    shadowIntensity: 100, gradientIntensity: 100, shadowBlur: 6 };
  assert.deepEqual(decodeConfig("JP8.gAAA.8a7531c3"), { ...legacy, autoMinimize: true });
  for (const levelShadows of [false, true]) for (const radialGradients of [false, true]) {
    const config = { ...legacy, levelShadows, radialGradients, palette: ["#123456", "#ABCDEF"] };
    const code = encodeConfig(config);
    assert.deepEqual(decodeConfig(code), config);
    assert.throws(() => decodeConfig(code + "A"));
  }
  for (const key of ["levelShadows", "radialGradients"]) assert.throws(() => validateConfig({ ...freshConfig(), [key]: "true" }));
});

test("intensities scale effects independently, with 0 invisible and 100 preserving the original rendering", () => {
  const full = makeModel({ levelShadows: true, radialGradients: true, shadowIntensity: 100, gradientIntensity: 100 });
  const geometry = buildSurfaces(full.lines);
  const html = surfaceMarkup(geometry, full);
  assert.equal(surfaceMarkup(geometry, { ...full, shadowIntensity: 100, gradientIntensity: 100 }), html);
  assert.equal(surfaceMarkup(geometry, { ...full, shadowIntensity: 0, gradientIntensity: 0 }),
    surfaceMarkup(geometry, { ...full, levelShadows: false, radialGradients: false }));
  const half = surfaceMarkup(geometry, { ...full, shadowIntensity: 50, gradientIntensity: 25 });
  assert.ok(half.includes("rgb(0 0 0 / 12%)"));
  assert.ok(half.includes("opacity:0.25;"));
  assert.ok(!surfaceMarkup(geometry, { ...full, shadowIntensity: 0 }).includes("box-shadow"));
  assert.ok(surfaceMarkup(geometry, { ...full, shadowIntensity: 0 }).includes("radial-gradient"));
  assert.ok(!surfaceMarkup(geometry, { ...full, gradientIntensity: 0 }).includes("radial-gradient"));
  assert.ok(surfaceMarkup(geometry, { ...full, gradientIntensity: 0 }).includes("box-shadow"));
});

test("Encoding retains both intensities even when effects are unchecked, and old links restore 100 percent", () => {
  for (const shadowIntensity of [0, 1, 25, 50, 99, 100]) for (const gradientIntensity of [0, 1, 50, 100]) {
    for (const enabled of [false, true]) {
      const config = { ...freshConfig(), levelShadows: enabled, radialGradients: !enabled, shadowIntensity, gradientIntensity, shadowBlur: 6 };
      const code = encodeConfig(config);
      assert.deepEqual(decodeConfig(code), config);
      assert.equal(encodeConfig(decodeConfig(code)), code);
    }
  }
  for (const code of ["JP8.gAAA.8a7531c3", "JP9.gAFHg.d970555b"]) {
    assert.equal(decodeConfig(code).shadowIntensity, 100);
    assert.equal(decodeConfig(code).gradientIntensity, 100);
  }
  for (const key of ["shadowIntensity", "gradientIntensity"]) for (const invalid of [-1, 101, .5, "50", NaN]) {
    assert.throws(() => validateConfig({ ...freshConfig(), [key]: invalid }));
  }
});

test("shadow blur round-trips independently, retaining published defaults and validating bounds", () => {
  for (let shadowBlur = 1; shadowBlur <= 24; shadowBlur++) for (const enabled of [false, true]) {
    const config = { ...freshConfig(), shadowBlur, levelShadows: enabled, shadowIntensity: 50 };
    const code = encodeConfig(config);
    assert.deepEqual(decodeConfig(code), config);
    assert.throws(() => decodeConfig(code + "A"));
    const model = makeModel(config);
    const markup = surfaceMarkup(buildSurfaces(model.lines), model);
    assert.equal(markup.includes(`box-shadow:0 0 ${shadowBlur}px rgb(0 0 0 / 12%);`), enabled);
  }
  for (const code of ["JP8.gAAA.8a7531c3", "JP9.gAFHg.d970555b"]) assert.equal(decodeConfig(code).shadowBlur, 6);
  for (const shadowBlur of [0, -1, 25, 1.5, "6", NaN]) assert.throws(() => validateConfig({ ...freshConfig(), shadowBlur }));
});

test("standalone HTML reuses surface geometry and custom shadow blur after folding and reopening", () => {
  for (const transparency of [0, 100]) {
  const model = makeModel({ levelShadows: true, radialGradients: true, shadowBlur: 19, transparencyStart: transparency, transparencyEnd: transparency });
  const html = richHtml(model, "light");
  const layer = { innerHTML: "" };
  const rows = model.lines.map(line => ({ dataset: { path: line.path, kind: line.kind }, hidden: false,
    querySelector: () => ({ hidden: false }) }));
  const buttons = model.lines.flatMap((line, i) => line.container ? [{ dataset: { collapsePath: line.path },
    setAttribute() {}, closest: () => rows[i], addEventListener(event, callback) { this.click = callback; } }] : []);
  vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {
    document: { querySelectorAll: selector => selector === ".json-row" ? rows : buttons, querySelector: () => layer },
  });
  const full = surfaceMarkup(buildSurfaces(model.lines), model);
  assert.equal(layer.innerHTML, full);
  buttons.find(button => button.dataset.collapsePath === "0.0.0").click();
  const visible = model.lines.filter((_, i) => !rows[i].hidden);
  assert.equal(visible.length, 12);
  assert.equal(layer.innerHTML, surfaceMarkup(buildSurfaces(visible), model));
  buttons.find(button => button.dataset.collapsePath === "0.0.0").click();
  assert.equal(layer.innerHTML, full);
  assert.ok(!richHtml(model, "light", false).includes("<script>"));
  const clipboard = richHtml(model, "light", false);
  assert.ok(!clipboard.includes("surface-layer"));
  assert.ok(!clipboard.includes("radial-gradient"));
  for (const line of model.lines) assert.ok(clipboard.includes(`background-color:${line.background};`));
  }
});

test("surface construction handles deep and broad trees without multiplying contours per line", () => {
  const model = formatTree(parseJson(JSON.stringify(Array.from({ length: 3000 }, (_, i) => ({ index: i })))));
  const surfaces = buildSurfaces(model.lines);
  assert.equal(surfaces.filter(surface => surface.depth === 1).length, 1);
  assert.equal(surfaces.length, 3002);
  const deep = formatTree(parseJson('['.repeat(99) + '0' + ']'.repeat(99)));
  assert.equal(buildSurfaces(deep.lines).length, 100);
});

// A 1×1 PNG stands in for the browser encoder.
const canvasPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

async function assertPngAttribution(blob) {
  assert.equal(blob.type, "image/png");
  const png = Buffer.from(await blob.arrayBuffer());
  let offset = 33;
  assert.deepEqual(png.subarray(0, offset), canvasPng.subarray(0, offset));
  for (const [text, crc] of [
    ["Software\0JSON Pastel", 0x34e02272],
    ["Comment\0https://jsonpastel.net/", 0x10283b72],
  ]) {
    assert.equal(png.readUInt32BE(offset), text.length);
    assert.equal(png.toString("latin1", offset + 4, offset + 8 + text.length), "tEXt" + text);
    assert.equal(png.readUInt32BE(offset + 8 + text.length), crc);
    offset += 12 + text.length;
  }
  assert.deepEqual(png.subarray(offset), canvasPng.subarray(33));
}

test("PNG preserves attribution and paints independent shadows even with fully transparent backgrounds", async () => {
  for (const transparency of [0, 50, 100]) for (const intensity of [0, 50, 100]) for (const shadowBlur of [1, 6, 24]) {
  const model = makeModel({ levelShadows: true, radialGradients: true, shadowIntensity: intensity, gradientIntensity: intensity, shadowBlur, transparencyStart: transparency, transparencyEnd: transparency });
  const calls = [];
  const stack = [];
  let scale = 1;
  const context = {
    shadowColor: "transparent", shadowOffsetX: 0, shadowBlur: 0, globalAlpha: 1,
    save() { stack.push({ scale, shadowColor: this.shadowColor, shadowOffsetX: this.shadowOffsetX, shadowBlur: this.shadowBlur, globalAlpha: this.globalAlpha }); },
    restore() { const { scale: savedScale, ...state } = stack.pop(); scale = savedScale; Object.assign(this, state); },
    scale(x) { scale *= x; },
    getTransform() { return { a: scale }; },
    measureText(text) { return { width: text.length * 8 }; },
    fill() {
      if (this.shadowColor === "transparent") calls.push({ type: "fill", color: this.fillStyle });
      else calls.push({ type: "shadow", blur: this.shadowBlur, offset: this.shadowOffsetX, color: this.shadowColor });
    },
    fillText(text, x, y) { calls.push({ type: "text", text, x, y, shadow: this.shadowColor, color: this.fillStyle, font: this.font }); },
    createRadialGradient(...args) {
      calls.push({ type: "gradient", args, alpha: this.globalAlpha });
      return { addColorStop(offset, color) { calls.push({ type: "stop", offset, color }); } };
    },
  };
  for (const name of ["beginPath", "moveTo", "lineTo", "arcTo", "closePath", "clip", "rect", "fillRect", "translate", "roundRect"]) {
    context[name] = (...args) => { calls.push({ type: name, args }); };
  }
  const canvas = { getContext: () => context, toBlob: callback => callback(new Blob([canvasPng], { type: "image/png" })) };
  const oldDocument = globalThis.document;
  globalThis.document = { fonts: { ready: Promise.resolve() }, createElement: () => canvas };
  try {
    await assertPngAttribution(await pngBlob({ model, theme: "light", mode: "colored" }));
    const surfaces = buildSurfaces(model.lines);
    const shadowed = surfaces.filter(surface => surface.zones.some(zone => zone.shadowed));
    assert.equal(calls.filter(call => call.type === "shadow").length, intensity ? shadowed.length : 0);
    assert.ok(calls.filter(call => call.type === "shadow").every(call => call.blur === shadowBlur * 2 && call.offset === 0));
    assert.ok(calls.filter(call => call.type === "shadow").every(call => call.color === `rgb(0 0 0 / ${24 * intensity / 100}%)`));
    assert.equal(calls.filter(call => call.type === "gradient").length, intensity ? surfaces.flatMap(surface => surface.zones).filter(zone => zone.colored).length : 0);
    assert.ok(calls.filter(call => call.type === "gradient").every(call => call.alpha === intensity / 100));
    const stops = calls.filter(call => call.type === "stop");
    const blends = surfaces.flatMap(surface => surface.zones).filter(zone => zone.colored && zone.gradientEnd !== zone.background);
    for (const t of [.25, .5, .75]) {
      assert.deepEqual(stops.filter(stop => stop.offset === t).map(stop => stop.color), intensity
        ? blends.map(zone => `color-mix(in oklab, ${zone.gradientEnd}, ${zone.background} ${t * 100}%)`) : []);
    }
    const firstJson = calls.findIndex(call => call.type === "text" && call.text === "{");
    assert.ok(calls.findLastIndex(call => call.type === "gradient") < firstJson);
    assert.ok(calls.filter(call => call.type === "text").every(call => call.shadow === "transparent"));
    assert.equal(canvas.height, (model.lines.length * model.lineHeight + 96) * 2);
    const [brand, pastel, dot, summary] = calls.slice(-4);
    assert.equal(brand.text + pastel.text + dot.text, "json pastel.");
    assert.notEqual(brand.font, pastel.font);
    assert.equal(brand.color, "#242731");
    assert.equal(dot.color, "#e36190");
    const logo = calls.filter(call => call.type === "roundRect").map(call => call.args);
    assert.deepEqual(logo.map(([x, y, width, height]) => [x - 32, width, height]), [[0, 12, 3], [4, 14, 3], [7, 8, 3], [0, 8, 3]]);
    assert.deepEqual(calls.filter(call => call.type === "fill").map(call => call.color), ["#e36190", "#5192df", "#32a08b", "#dda91e"]);
    assert.equal(summary.text, `${model.lines.length} lines · ${model.depth} levels`);
    assert.equal(brand.y, summary.y);
    assert.ok(brand.y > 32 + model.lines.length * model.lineHeight);
    assert.equal(logo[0][0], canvas.width / 2 - summary.x);
    assert.ok(logo[0][1] < brand.y && logo[1][0] + logo[1][2] < brand.x && dot.x < summary.x);
    assert.equal(stack.length, 0);
  } finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  }
  }
});
