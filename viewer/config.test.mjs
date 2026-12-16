import test from "node:test";
import assert from "node:assert/strict";
import { freshConfig, normalizeHex, parsePalette, movePaletteColor, validateConfig, encodeConfig, decodeConfig } from "./config.mjs";
import { parseJson, formatTree, richHtml, randomPalette, intensityAt, backgroundColor, paletteAt, hexToHsl } from "./engine.mjs";

// Published formats keep their original effect defaults when the editor changes.
const legacyConfig = () => ({ ...decodeConfig("A"), levelShadows: false, radialGradients: false,
  shadowIntensity: 100, gradientIntensity: 100, shadowBlur: 6 });

function legacyCode(version, value) {
  const payload = btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return signedCode(version, payload);
}

function signedCode(version, payload) {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode((version === 8 ? "JP8." : "") + payload)) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  return `JP${version}.${payload}.${hash.toString(16).padStart(8, "0")}`;
}

test("HEX lists accept adjacent hash codes and arbitrary non-HEX separators", () => {
  assert.equal(normalizeHex(" abc "), "#AABBCC");
  assert.deepEqual(parsePalette("#abc, 123456;\n#def"), ["#AABBCC", "#123456", "#DDEEFF"]);
  assert.deepEqual(parsePalette("#A3BBF0#679AEC#ED6EB1#F0A07C"), ["#A3BBF0", "#679AEC", "#ED6EB1", "#F0A07C"]);
  assert.deepEqual(parsePalette('["#abc" / (123456) | #def] → #012345'), ["#AABBCC", "#123456", "#DDEEFF", "#012345"]);
  assert.deepEqual(parsePalette("#abc#123456#def"), ["#AABBCC", "#123456", "#DDEEFF"]);
  assert.deepEqual(parsePalette("fffz000"), ["#FFFFFF", "#000000"]);
  assert.deepEqual(parsePalette("#fff#12345#000#12345678"), ["#FFFFFF", "#000000"]);
  assert.deepEqual(parsePalette("#ffffff garbage #000000"), ["#FFFFFF", "#000000"]);
  assert.equal(parsePalette(Array(24).fill("#abc").join("")).length, 24);
  for (const text of ["", "#12345", "red", "#12345678", "#fff000fff", Array(25).fill("#fff").join(""), " ".repeat(2001)]) {
    assert.throws(() => parsePalette(text));
  }
});

test("palette insertion moves colors in both directions without losing or duplicating entries", () => {
  const palette = ["#111111", "#222222", "#333333", "#444444"];
  assert.deepEqual(movePaletteColor(palette, 0, 4), { palette: ["#222222", "#333333", "#444444", "#111111"], index: 3 });
  assert.deepEqual(movePaletteColor(palette, 3, 0), { palette: ["#444444", "#111111", "#222222", "#333333"], index: 0 });
  assert.deepEqual(movePaletteColor(palette, 0, 2), { palette: ["#222222", "#111111", "#333333", "#444444"], index: 1 });
  for (const slot of [1, 2]) assert.deepEqual(movePaletteColor(palette, 1, slot), { palette, index: 1 });
  assert.deepEqual(movePaletteColor(["#FFFFFF"], 0, 1), { palette: ["#FFFFFF"], index: 0 });
  assert.deepEqual(movePaletteColor(["#AAAAAA", "#AAAAAA", "#BBBBBB"], 0, 3).palette, ["#AAAAAA", "#BBBBBB", "#AAAAAA"]);
  assert.deepEqual(palette, ["#111111", "#222222", "#333333", "#444444"]);
  assert.throws(() => movePaletteColor(palette, -1, 0), /Invalid/);
  assert.throws(() => movePaletteColor(palette, 0, 5), /Invalid/);
});

test("random palettes humanize a repeated 24-to-127 hue step and vary saturation and lightness", () => {
  let seed = 123456;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const palettes = [randomPalette(() => 0), randomPalette(() => .999999), ...Array.from({ length: 100 }, () => randomPalette(random))];
  assert.ok(new Set(palettes.map((palette) => palette.join(","))).size > 90);
  const saturationSpreads = [];
  const lightnessSpreads = [];
  for (const palette of palettes) {
    assert.equal(palette.length, 5);
    assert.ok(palette.every((hex) => /^#[0-9A-F]{6}$/.test(hex)));
    const colors = palette.map(hexToHsl);
    const saturations = colors.map((color) => color.s);
    const lightnesses = colors.map((color) => color.l);
    saturationSpreads.push(Math.max(...saturations) - Math.min(...saturations));
    lightnessSpreads.push(Math.max(...lightnesses) - Math.min(...lightnesses));
    assert.ok(colors.every((color) => color.s >= 34 && color.s <= 96 && color.l >= 65 && color.l <= 97));
    const hueSteps = colors.slice(1).map((color, index) => (color.h - colors[index].h + 360) % 360 * 255 / 360);
    assert.ok(hueSteps.every((step) => step >= 18 && step <= 133));
    assert.ok(Math.max(...hueSteps) - Math.min(...hueSteps) <= 35);
  }
  assert.ok(Math.max(...saturationSpreads) > 8);
  assert.ok(Math.max(...lightnessSpreads) > 3);
});

test("random palettes preserve any supported size from one to twenty-four colors", () => {
  for (const count of [1, 2, 7, 24]) {
    const palette = randomPalette(() => 0, count);
    assert.equal(palette.length, count);
    const colors = palette.map(hexToHsl);
    if (count > 1) {
      const hueSteps = colors.slice(1).map((color, index) => (color.h - colors[index].h + 360) % 360 * 255 / 360);
      assert.ok(hueSteps.every((step) => step >= 18 && step <= 133));
    }
  }
  for (const count of [0, 25, 1.5]) assert.throws(() => randomPalette(Math.random, count), /1 to 24/);
});

test("configuration codes round-trip preferences and ignore session state without JSON document content", () => {
  const config = freshConfig();
  Object.assign(config, {
    palette: ["#123456", "#ABCDEF"],
    paletteMode: "alternating", neutralSingleLevels: true,
    saturationStart: 0, saturationEnd: 250,
    brightnessStart: 75, brightnessEnd: 225,
    transparencyStart: 85, transparencyEnd: 15,
    depthMode: "consistent",
    indent: 4, fontSize: 16, lineHeight: 28, themeMode: "light",
    maxLevel: 3, collapsed: [["0.1", true], ["0.2.0", false]],
    autoMinimize: false, sourceHidden: true, hierarchicalColors: false, roundedLines: false, cornerRadius: 9,
  });
  config.syntax.light.string = "#123123";
  const code = encodeConfig(config);
  assert.match(code, /^[A-H][\w-]*$/);
  assert.deepEqual(decodeConfig(code), { ...config, maxLevel: null, collapsed: [], sourceHidden: false, hierarchicalColors: true });
  assert.equal(encodeConfig(decodeConfig(code)), code);
  assert.ok(!Object.hasOwn(decodeConfig(code), "json"));
  const reordered = Object.fromEntries(Object.entries(config).reverse());
  reordered.collapsed = [...config.collapsed].reverse();
  assert.equal(encodeConfig(reordered), code);
});

test("older links default to interpolation with neutral single-item levels", () => {
  const legacy = freshConfig();
  delete legacy.paletteMode;
  delete legacy.neutralSingleLevels;
  delete legacy.transparencyStart;
  delete legacy.transparencyEnd;
  for (const code of [legacyCode(6, legacy), legacyCode(7, {})]) {
    const config = decodeConfig(code);
    assert.equal(config.paletteMode, "interpolated");
    assert.equal(config.neutralSingleLevels, true);
    assert.equal(config.transparencyStart, 100);
    assert.equal(config.transparencyEnd, 100);
  }
});

test("global is the default and legacy per-block settings normalize to global", () => {
  assert.equal(freshConfig().depthMode, "consistent");
  assert.equal(validateConfig({ ...freshConfig(), depthMode: "dynamic" }).depthMode, "consistent");
});

test("existing JP1 configuration codes keep their settings and enable hierarchical colors by default", () => {
  const legacyCode = "JP1.eyJ2ZXJzaW9uIjoxLCJwYWxldHRlIjpbIiNGN0M4RDgiLCIjRkFEN0YwIiwiI0NGRTZGRiIsIiNEN0Y3RjAiLCIjRkZGMUM5Il0sImNvbnRyYXN0U3RhcnQiOjEwMCwiY29udHJhc3RFbmQiOjUwLCJicmlnaHRuZXNzU3RhcnQiOjEwMCwiYnJpZ2h0bmVzc0VuZCI6MjAwLCJodWVTcHJlYWQiOjEwMCwiaW5kZW50IjoyLCJmb250U2l6ZSI6MTMsImxpbmVIZWlnaHQiOjI0LCJ0aGVtZU1vZGUiOiJkYXJrIiwibWF4TGV2ZWwiOm51bGwsImNvbGxhcHNlZCI6W10sImF1dG9NaW5pbWl6ZSI6dHJ1ZSwic291cmNlSGlkZGVuIjpmYWxzZSwic3ludGF4Ijp7ImRhcmsiOnsia2V5IjoiI0VFREFGNiIsInN0cmluZyI6IiNCRkU4RDQiLCJudW1iZXIiOiIjRkZFMUFBIiwiYm9vbGVhbiI6IiNCQURCRkYiLCJudWxsIjoiI0Q2QzRGNSIsInB1bmN0dWF0aW9uIjoiI0NDRDFEQyJ9LCJsaWdodCI6eyJrZXkiOiIjNzAzNDZCIiwic3RyaW5nIjoiIzI0NjU0NyIsIm51bWJlciI6IiM3QTRCMTAiLCJib29sZWFuIjoiIzI2NEY4NyIsIm51bGwiOiIjNkE0MjhEIiwicHVuY3R1YXRpb24iOiIjNDE0OTU4In19fQ.f6127c05";
  assert.deepEqual(decodeConfig(legacyCode), { ...legacyConfig(), autoMinimize: true });
});

test("existing JP2 codes migrate to the global depth scale", () => {
  const legacy = freshConfig();
  legacy.version = 2;
  delete legacy.depthMode;
  legacy.contrastStart = 90;
  legacy.contrastEnd = 180;
  const code = legacyCode(2, legacy);
  assert.equal(decodeConfig(code).version, 6);
  assert.equal(decodeConfig(code).depthMode, "consistent");
  assert.ok(!Object.hasOwn(decodeConfig(code), "contrastStart"));
});

test("existing JP3 codes migrate to global depth and preserve saturation while dropping contrast", () => {
  const legacy = { ...freshConfig(), version: 3, depthMode: "dynamic", contrastStart: 40, contrastEnd: 220 };
  const migrated = decodeConfig(legacyCode(3, legacy));
  assert.equal(migrated.version, 6);
  assert.equal(migrated.depthMode, "consistent");
  assert.equal(migrated.saturationStart, legacy.saturationStart);
  assert.equal(migrated.saturationEnd, legacy.saturationEnd);
  assert.ok(!Object.hasOwn(migrated, "contrastStart"));
});

test("existing JP4 codes enable rounded blocks by default", () => {
  const legacy = { ...freshConfig(), version: 4 };
  delete legacy.roundedLines;
  delete legacy.cornerRadius;
  const migrated = decodeConfig(legacyCode(4, legacy));
  assert.equal(migrated.version, 6);
  assert.equal(migrated.roundedLines, true);
  assert.equal(migrated.cornerRadius, 5);
});

test("existing JP5 codes keep rounded blocks and default their corner radius", () => {
  const legacy = { ...freshConfig(), version: 5 };
  delete legacy.cornerRadius;
  const migrated = decodeConfig(legacyCode(5, legacy));
  assert.equal(migrated.version, 6);
  assert.equal(migrated.roundedLines, true);
  assert.equal(migrated.cornerRadius, 5);
});

test("invalid or corrupted configurations fail without mutating the active config", () => {
  const config = freshConfig();
  const original = structuredClone(config);
  const code = encodeConfig(config);
  for (const token of ["", code.slice(0, -1), "AA", "Z", "E", "A#", "JP15.gAAA", "JP1.%%%%.00000000"]) {
    assert.throws(() => decodeConfig(token));
  }
  for (const patch of [
    { version: 7 }, { palette: [] }, { palette: ["blue"] }, { hueSpread: 101 }, { brightnessEnd: 251 }, { cornerRadius: -1 }, { cornerRadius: 13 },
    { indent: 2.5 }, { fontSize: 24, lineHeight: 14 }, { themeMode: "neon" },
    { depthMode: "periwinkle" }, { paletteMode: "unknown" }, { neutralSingleLevels: "true" },
    { maxLevel: -1 }, { autoMinimize: "true" }, { sourceHidden: 1 }, { hierarchicalColors: "true" }, { roundedLines: "true" }, { extra: "unknown" },
    { collapsed: [["0.1", true], ["0.1", false]] }, { collapsed: [["0.<script>", true]] },
    { collapsed: [["0.0", "false"]] }, { syntax: { dark: {}, light: {} } },
  ]) assert.throws(() => validateConfig({ ...config, ...patch }));
  assert.deepEqual(config, original);
});

test("compact codes restore defaults and individual syntax colors, including in older full codes", () => {
  const config = freshConfig();
  config.themeMode = "light";
  config.syntax.dark.string = "#012345";
  const full = legacyCode(6, config);
  const compact = encodeConfig(config);
  assert.ok(compact.length < full.length / 6);
  assert.deepEqual(decodeConfig(full), config);
  assert.deepEqual(decodeConfig(compact), config);
  assert.deepEqual(decodeConfig(encodeConfig(freshConfig())), freshConfig());
  for (const patch of [{ unknown: true }, { syntax: { dark: { missing: "x" } } }, { palette: [] }, { version: 1 }]) {
    assert.throws(() => decodeConfig(legacyCode(7, patch)));
  }
});

test("configuration codes discard deeply nested overrides from current and legacy sessions", () => {
  const config = freshConfig();
  const prefix = "0" + ".0".repeat(99);
  config.collapsed = Array.from({ length: 4000 }, (_, index) => [`${prefix}.${index}`, index % 2 === 0]);
  const code = encodeConfig(config);
  assert.equal(code, encodeConfig(freshConfig()));
  assert.deepEqual(decodeConfig(legacyCode(7, { collapsed: config.collapsed })).collapsed, []);
});

test("published JP8 fixtures accept missing and incorrect checksums", () => {
  const publishedDefaults = { ...legacyConfig(), autoMinimize: true };
  assert.deepEqual(decodeConfig("JP8.gAAA"), publishedDefaults);
  assert.deepEqual(decodeConfig("JP8.gAAA.8a7531c3"), publishedDefaults);
  const config = { ...publishedDefaults, fontSize: 16, themeMode: "light", indent: 4 };
  assert.deepEqual(decodeConfig("JP8.gAuygA.f056ba5b"), config);
  assert.deepEqual(decodeConfig("JP8.gAuygA.00000000"), config);
});

test("JP7 sparse links retain colors and discard document state when re-encoded", () => {
  const changes = {
    palette: ["#000000", "#FFFFFF", "#012345"], paletteMode: "alternating", neutralSingleLevels: true,
    transparencyStart: 0, transparencyEnd: 37, fontSize: 24, lineHeight: 44,
    syntax: { dark: { key: "#010203" }, light: { null: "#ABCDEF" } },
    maxLevel: 0, sourceHidden: true, collapsed: [["0", false], ["0.99999", true]],
  };
  const expected = legacyConfig();
  Object.assign(expected, { autoMinimize: true, ...changes, syntax: expected.syntax, maxLevel: null, sourceHidden: false, collapsed: [] });
  expected.syntax.dark.key = "#010203";
  expected.syntax.light.null = "#ABCDEF";
  const oldLink = legacyCode(7, changes);
  assert.deepEqual(decodeConfig(oldLink), expected);
  assert.deepEqual(decodeConfig(encodeConfig(decodeConfig(oldLink))), expected);
});

function personalizedConfig(count) {
  const config = legacyConfig();
  const color = i => "#" + ((0x123456 + i * 0x17539B) % 0x1000000).toString(16).padStart(6, "0").toUpperCase();
  Object.assign(config, {
    palette: Array.from({ length: count }, (_, i) => color(i)),
    saturationStart: 123, saturationEnd: 76, brightnessStart: 111, brightnessEnd: 177,
    transparencyStart: 92, transparencyEnd: 81,
    paletteMode: "alternating", neutralSingleLevels: true, roundedLines: false,
    cornerRadius: 7, indent: 4, fontSize: 16, lineHeight: 28, themeMode: "light",
    autoMinimize: false,
  });
  let i = count;
  for (const theme of ["dark", "light"]) for (const type of Object.keys(config.syntax[theme])) config.syntax[theme][type] = color(i++);
  return config;
}

test("compact encoding keeps fully personalized configurations compact without losing color precision", () => {
  for (const count of [1, 5, 24]) {
    const config = personalizedConfig(count);
    const original = structuredClone(config);
    const code = encodeConfig(config);
    assert.ok(code.length <= 78 + count * 4, `${count} colors: ${code.length} characters`);
    assert.deepEqual(decodeConfig(code), config);
    assert.deepEqual(config, original);
    const url = new URL("https://example.test/json-pastel/?lang=fr&fs=1");
    url.hash = "cfg=" + code;
    assert.deepEqual(decodeConfig(new URLSearchParams(new URL(url.href).hash.slice(1)).get("cfg")), config);
    assert.equal(url.searchParams.get("lang"), "fr");
    assert.equal(url.searchParams.get("fs"), "1");
  }
});

test("compact encoding restores randomized settings, all palette sizes and boundary values", () => {
  let seed = 984651;
  const random = max => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % max;
  };
  for (let i = 0; i < 300; i++) {
    const config = personalizedConfig(i % 24 + 1);
    for (const key of ["saturationStart", "saturationEnd", "brightnessStart", "brightnessEnd"]) config[key] = random(251);
    for (const key of ["transparencyStart", "transparencyEnd"]) config[key] = random(101);
    for (const key of ["hierarchicalColors", "neutralSingleLevels", "roundedLines", "autoMinimize", "sourceHidden"]) config[key] = Boolean(random(2));
    config.paletteMode = i % 2 ? "alternating" : "interpolated";
    config.themeMode = ["dark", "light", "system"][i % 3];
    config.cornerRadius = 2 + random(11);
    config.indent = 1 + random(8);
    config.fontSize = 10 + random(15);
    config.lineHeight = Math.max(config.fontSize, 14 + random(31));
    config.maxLevel = i % 3 ? random(101) : null;
    config.collapsed = [["0.99999.0", true], ["0", false], ["0.1", false], ["0.1.0", true]];
    const original = structuredClone(config);
    const code = encodeConfig(config);
    const expected = structuredClone(config);
    expected.brightnessStart = Math.max(50, expected.brightnessStart);
    expected.brightnessEnd = Math.max(50, expected.brightnessEnd);
    expected.neutralSingleLevels = true;
    Object.assign(expected, { maxLevel: null, sourceHidden: false, collapsed: [], hierarchicalColors: true });
    assert.deepEqual(decodeConfig(code), expected);
    assert.deepEqual(config, original, "encoding must not reorder the caller's folds");
    assert.equal(encodeConfig(decodeConfig(code)), code);
  }
  const bounds = { cornerRadius: [2, 12], indent: [1, 8], fontSize: [10, 24], lineHeight: [14, 44] };
  for (const [field, values] of Object.entries(bounds)) for (const value of values) {
    const config = { ...freshConfig(), lineHeight: 24, [field]: value };
    assert.deepEqual(decodeConfig(encodeConfig(config)), config);
  }
});

test("even the maximum fold count and path depth leave settings unchanged", () => {
  const config = freshConfig();
  config.collapsed = Array.from({ length: 20_000 }, (_, i) => [`0.${i}`, i % 2 === 0]);
  config.collapsed[0][0] = "0" + ".99999".repeat(100);
  const restored = decodeConfig(encodeConfig(config));
  assert.deepEqual(restored, freshConfig());
});

test("JP8 rejects malformed payloads even with a recomputed checksum", () => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  const fromBits = bits => signedCode(8, bits.padEnd(Math.ceil(bits.length / 6) * 6, "0").match(/.{6}/g).map(group => alphabet[parseInt(group, 2)]).join(""));
  const defaults = "1" + "0".repeat(18); // sparse scalars, no changes
  const invalidBits = [
    defaults + "1" + "11111", // palette count 32
    "1" + "1" + "11111111" + "0".repeat(17) + "000", // saturation 255
    "1" + "0".repeat(14) + "1" + "11" + "0".repeat(3) + "000", // unknown theme
    "1" + "0".repeat(15) + "1" + "1111111" + "00" + "000", // unknown maximum depth
    defaults + "001" + "0".repeat(15), // zero folds despite presence flag
    defaults + "001" + "1".repeat(15), // too many folds
    defaults + "001" + "000000000000001" + "0000001" + "0000000" + "0", // nonexistent prefix
    defaults + "001" + "000000000000001" + "0000000" + "1100101", // depth 101
    defaults + "001" + "000000000000001" + "0000000" + "0000001" + "1".repeat(17) + "0", // segment >99999
    defaults + "001" + "000000000000010" + "0".repeat(30), // duplicate root folds
  ];
  for (const bits of invalidBits) assert.throws(() => decodeConfig(fromBits(bits)));
  const payload = "gAuygA";
  for (let length = 1; length < payload.length; length++) assert.throws(() => decodeConfig(signedCode(8, payload.slice(0, length))));
  assert.throws(() => decodeConfig(signedCode(8, payload + "A")), /padding/);
  assert.throws(() => decodeConfig(fromBits(defaults + "000" + "01")), /padding/);
  const compact = encodeConfig(personalizedConfig(5));
  for (let i = 0; i < compact.length; i++) assert.throws(() => decodeConfig(compact.slice(0, i)));
  assert.throws(() => decodeConfig(compact + "A"));
});

test("custom palettes including a single color render without NaN and preserve JSON", () => {
  const root = parseJson('{"a":{"x":1,"y":2},"b":[true,null]}');
  for (const palette of [["#ABCDEF"], ["#FF0000", "#00FF00"], ["#000000", "#FFFFFF", "#123456"]]) {
    const config = { ...freshConfig(), palette };
    const model = formatTree(root, "dark", { config });
    assert.ok(model.lines.every((line) => !line.background.includes("NaN")));
    assert.deepEqual(JSON.parse(model.text), { a: { x: 1, y: 2 }, b: [true, null] });
  }
  const color = hexToHsl("#ABCDEF");
  assert.deepEqual(paletteAt(.75, [color]), color);
});

test("transparency endpoints accept only integer percentages from 0 to 100", () => {
  for (const field of ["transparencyStart", "transparencyEnd"]) {
    for (const value of [0, 1, 50, 100]) {
      const code = encodeConfig({ ...freshConfig(), [field]: value });
      assert.equal(decodeConfig(code)[field], value);
    }
    for (const value of [-1, 10.5, 101, "50"]) {
      assert.throws(() => validateConfig({ ...freshConfig(), [field]: value }));
    }
  }
});

test("configured endpoints determine linear intensity steps, including reversed ramps", () => {
  const config = { ...freshConfig(), saturationStart: 200, saturationEnd: 0, brightnessStart: 200, brightnessEnd: 50 };
  assert.deepEqual(intensityAt(0, 4, config), { saturation: 2, brightness: 2 });
  assert.deepEqual(intensityAt(2, 4, config), { saturation: 1, brightness: 1.25 });
  assert.deepEqual(intensityAt(4, 4, config), { saturation: 0, brightness: .5 });
});

test("brightness endpoints normalize to 50–250 while saturation retains 0–250", () => {
  const fields = ["saturationStart", "saturationEnd", "brightnessStart", "brightnessEnd"];
  for (const field of fields) {
    for (const value of [0, 49, 50, 250]) {
      const config = validateConfig({ ...freshConfig(), [field]: value });
      assert.equal(decodeConfig(encodeConfig(config))[field], field.startsWith("brightness") ? Math.max(50, value) : value);
      for (const theme of ["dark", "light"]) {
        const model = formatTree(parseJson('{"a":{"b":1},"next":true}'), theme, { config });
        assert.ok(model.lines.every((line) => !line.background.includes("NaN")));
      }
    }
    for (const value of [-1, 251]) assert.throws(() => validateConfig({ ...freshConfig(), [field]: value }));
  }
});

test("JP1 migration retains saturation and raises old brightness endpoints below 50", () => {
  const legacy = { ...freshConfig(), version: 1, contrastStart: 80, contrastEnd: 40, brightnessStart: 25, brightnessEnd: 250 };
  delete legacy.saturationStart;
  delete legacy.saturationEnd;
  delete legacy.depthMode;
  const migrated = validateConfig(legacy);
  assert.deepEqual([migrated.saturationStart, migrated.saturationEnd], [80, 40]);
  const base = { h: 200, s: 60, l: 90 };
  assert.equal(backgroundColor(base, intensityAt(0, 1, migrated), "dark"), "hsl(200.00 20.16% 6.95%)");
  assert.equal(backgroundColor(base, intensityAt(1, 1, migrated), "dark"), "hsl(200.00 10.08% 34.75%)");
  assert.equal(backgroundColor(base, intensityAt(0, 1, migrated), "light"), "hsl(200.00 48.00% 87.25%)");
  assert.equal(backgroundColor(base, intensityAt(1, 1, migrated), "light"), "hsl(200.00 24.00% 98.25%)");
  assert.deepEqual(decodeConfig(encodeConfig(legacy)), migrated);
  assert.equal(legacy.contrastStart, 80);
});

test("every link format migrates low brightness without altering its other settings", () => {
  const codes = [
    "JP8.kAmIAEA.09ef4468", "JP9.kAmIAEw.3577eb6d", "JP10.kAmIAELIA.4bac41a6",
    "JP11.kAmIAEC8A.2aa235cd", "JP12.kAmIEQAA.03e25708", "JP13.kAmIAABA.eecbdb92",
    legacyCode(7, { brightnessStart: 0, brightnessEnd: 49 }),
  ];
  for (let version = 1; version <= 6; version++) {
    const config = { ...legacyConfig(), version, brightnessStart: 0, brightnessEnd: 49 };
    if (version <= 2) delete config.depthMode;
    if (version === 1) {
      config.contrastStart = config.saturationStart;
      config.contrastEnd = config.saturationEnd;
      delete config.saturationStart;
      delete config.saturationEnd;
    }
    codes.push(legacyCode(version, config));
  }
  for (const code of codes) {
    const restored = decodeConfig(code);
    assert.deepEqual([restored.brightnessStart, restored.brightnessEnd], [50, 50], code);
    assert.deepEqual([restored.saturationStart, restored.saturationEnd], [100, 50]);
    assert.deepEqual(decodeConfig(encodeConfig(restored)), restored);
  }
  assert.equal(decodeConfig(codes[5]).brightnessEnabled, false);
  const legacy = { ...freshConfig(), brightnessStart: 0, brightnessEnd: 100 };
  assert.equal(intensityAt(1, 2, legacy).brightness, .75, "clamp endpoints before interpolating");
  assert.equal(legacy.brightnessStart, 0, "migration must not mutate the caller");
});

test("saturation and brightness independently produce grayscale and black endpoints", () => {
  const base = { h: 30, s: 40, l: 60 };
  const neutral = { saturation: 1, brightness: 1 };
  assert.equal(backgroundColor(base, neutral, "light"), "hsl(30.00 40.00% 60.00%)");
  assert.equal(backgroundColor(base, { ...neutral, saturation: 0 }, "light"), "hsl(30.00 0.00% 60.00%)");
  assert.equal(backgroundColor(base, { ...neutral, saturation: 2.5 }, "light"), "hsl(30.00 100.00% 60.00%)");
  for (const theme of ["dark", "light"]) {
    assert.match(backgroundColor(base, { ...neutral, brightness: 0 }, theme), / 0\.00%\)$/);
    for (const brightness of [0, .1, 1, 2.5]) {
      const color = backgroundColor(base, { saturation: 2.5, brightness }, theme);
      const [hue, saturation, lightness] = color.match(/[\d.]+/g).map(Number);
      assert.ok(hue >= 0 && hue < 360 && saturation >= 0 && saturation <= 100 && lightness >= 0 && lightness <= 100);
    }
  }
});

test("legacy hue amplitudes are normalized to 100% and cannot reduce rendering or exports", () => {
  const root = parseJson('{"blue":{"a":1,"b":2,"c":3},"green":{"d":4}}');
  const config = { ...freshConfig(), palette: ["#CFE6FF", "#D7F7F0"] };
  const expected = formatTree(root, "dark", { config });
  for (const hueSpread of [0, 25, 50, 100]) {
    const legacy = { ...config, hueSpread };
    const normalized = validateConfig(legacy);
    assert.equal(normalized.hueSpread, 100);
    assert.equal(decodeConfig(encodeConfig(legacy)).hueSpread, 100);
    const model = formatTree(root, "dark", { config: legacy });
    assert.deepEqual(model, expected);
    assert.equal(richHtml(model), richHtml(expected));
  }
});

test("disabling hierarchical colors removes every background band, preserving syntax, folds and exports", () => {
  const root = parseJson('{"a":{"x":123},"next":[true,null]}');
  for (const theme of ["dark", "light"]) {
    const config = freshConfig();
    const enabled = formatTree(root, theme, { config });
    config.hierarchicalColors = false;
    const disabled = formatTree(root, theme, { config });
    const background = theme === "dark" ? "#14171b" : "#f7f8fa";
    assert.equal(disabled.text, enabled.text);
    disabled.lines.forEach((line, index) => {
      assert.equal(line.background, background);
      assert.ok(line.indents.every((indent) => indent.background === background));
      assert.deepEqual(line.tokens, enabled.lines[index].tokens);
      assert.deepEqual(line.container, enabled.lines[index].container);
    });
    assert.ok(!richHtml(disabled, theme).includes("background-color:hsl("));
    const folded = formatTree(root, theme, { config, maxLevel: 0 });
    assert.ok(folded.text.includes('"a": { … },'));
    assert.ok(folded.lines.every((line) => line.background === background));
    config.hierarchicalColors = true;
    assert.deepEqual(formatTree(root, theme, { config }), enabled);
  }
});

test("custom indentation, typography and syntax colors carry through HTML exports", () => {
  const config = freshConfig();
  Object.assign(config, { indent: 4, fontSize: 18, lineHeight: 30 });
  config.syntax.dark.number = "#FEDCBA";
  const model = formatTree(parseJson('{"a":{"x":123}}'), "dark", { config });
  assert.ok(model.text.includes('\n        "x": 123'));
  assert.ok(model.lines[2].indents.every((indent) => indent.text === "    "));
  const html = richHtml(model);
  assert.ok(html.includes("font-size:18px"));
  assert.ok(html.includes("line-height:30px"));
  assert.ok(html.includes("min-height:30px"));
  assert.ok(html.includes("color:#FEDCBA"));
});


test("new configurations keep the source open while existing shared links retain auto-hide", () => {
  assert.equal(freshConfig().autoMinimize, false);
  assert.deepEqual(decodeConfig(encodeConfig(freshConfig())), freshConfig());
  assert.equal(decodeConfig("JP8.gAAA.8a7531c3").autoMinimize, true);
  assert.equal(decodeConfig(legacyCode(7, {})).autoMinimize, true);
});

test("compact encoding retains zero and one-pixel corners alongside effects and colors", () => {
  for (const cornerRadius of [0, 1]) for (const autoMinimize of [false, true]) {
    const config = personalizedConfig(7);
    Object.assign(config, { cornerRadius, roundedLines: cornerRadius > 0, autoMinimize,
      levelShadows: true, radialGradients: true, shadowIntensity: 43, gradientIntensity: 67, shadowBlur: 14 });
    const code = encodeConfig(config);
    assert.deepEqual(decodeConfig(code), config);
  }
  for (const cornerRadius of [2, 5, 12]) {
    const config = { ...legacyConfig(), cornerRadius };
    assert.deepEqual(decodeConfig(encodeConfig(config)), config);
  }
});


test("legacy neutral-level opt-outs normalize to the always-enabled behavior", () => {
  const legacy = { ...freshConfig(), neutralSingleLevels: false };
  assert.equal(validateConfig(legacy).neutralSingleLevels, true);
  for (const token of ["JP8.gEAg.62d294e9", legacyCode(7, { neutralSingleLevels: false }), legacyCode(6, legacy)]) {
    const restored = decodeConfig(token);
    assert.equal(restored.neutralSingleLevels, true);
    assert.equal(decodeConfig(encodeConfig(restored)).neutralSingleLevels, true);
  }
  assert.equal(legacy.neutralSingleLevels, false, "validation does not mutate its input");
});

test("the two-color default matches the shared preset without reinterpreting earlier links", () => {
  const code = "HDZccUrw3oMJpvGaHDSvrYNawASBaP7kjB6yn8O";
  assert.deepEqual(freshConfig(), decodeConfig(code));
  assert.equal(encodeConfig(freshConfig()), code);
  const previous = decodeConfig("GDZccUrw3oMJpvGaHDSvrYNaw");
  assert.deepEqual(previous.syntax, decodeConfig("A").syntax);
  Object.assign(previous.syntax.light, { string: "#205A3F", number: "#72460F", null: "#653F87" });
  assert.deepEqual(freshConfig(), previous);
  const published = decodeConfig("A");
  assert.deepEqual(published.palette, ["#F7C8D8", "#FAD7F0", "#CFE6FF", "#D7F7F0", "#FFF1C9"]);
  assert.deepEqual([published.fontSize, published.lineHeight, published.themeMode], [13, 24, "dark"]);
});

test("short preference codes have no view state, separators or checksum", () => {
  const config = decodeConfig("A");
  assert.equal(encodeConfig(config), "A");
  assert.equal(encodeConfig({ ...config, hierarchicalColors: false, maxLevel: 0,
    collapsed: [["0.0", true]], sourceHidden: true }), "A");
  assert.equal(encodeConfig({ ...config, themeMode: "light" }), "ELE");
  assert.equal(encodeConfig({ ...config, fontSize: 17 }), "EKn");
  config.palette[2] = "#ABCDEF";
  const code = encodeConfig(config);
  assert.equal(code.length, 7);
  assert.deepEqual(decodeConfig(code), config);
  assert.throws(() => decodeConfig(code + "A"));
  for (let i = 0; i < code.length; i++) assert.throws(() => decodeConfig(code.slice(0, i)));
});
