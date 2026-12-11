import { t } from "./language.mjs";

// This baseline is part of the JP7 and JP8 file formats. Keep it when introducing future defaults.
const JP7_DEFAULTS = {
  version: 6,
  depthMode: "consistent",
  palette: ["#F7C8D8", "#FAD7F0", "#CFE6FF", "#D7F7F0", "#FFF1C9"],
  saturationStart: 100,
  saturationEnd: 50,
  brightnessStart: 100,
  brightnessEnd: 200,
  transparencyStart: 100,
  transparencyEnd: 100,
  hueSpread: 100,
  hierarchicalColors: true,
  paletteMode: "interpolated",
  neutralSingleLevels: true,
  roundedLines: true,
  cornerRadius: 5,
  indent: 2,
  fontSize: 13,
  lineHeight: 24,
  themeMode: "dark",
  maxLevel: null,
  collapsed: [],
  autoMinimize: true,
  sourceHidden: false,
  syntax: {
    dark: { key: "#EEDAF6", string: "#BFE8D4", number: "#FFE1AA", boolean: "#BADBFF", null: "#D6C4F5", punctuation: "#CCD1DC" },
    light: { key: "#70346B", string: "#246547", number: "#7A4B10", boolean: "#264F87", null: "#6A428D", punctuation: "#414958" },
  },
};

export const DEFAULT_CONFIG = { ...structuredClone(JP7_DEFAULTS), autoMinimize: false, levelShadows: true, radialGradients: true, shadowIntensity: 50, gradientIntensity: 80, shadowBlur: 16,
  saturationEnabled: true, brightnessEnabled: true, transparencyEnabled: true };
export const freshConfig = () => structuredClone(DEFAULT_CONFIG);

export function normalizeHex(value) {
  if (typeof value !== "string" || !/^#?(?:[\da-f]{3}|[\da-f]{6})$/i.test(value.trim())) {
    throw new Error("Enter a HEX color in #RGB or #RRGGBB format.");
  }
  const hex = value.trim().replace(/^#/, "");
  return "#" + (hex.length === 3 ? [...hex].map((character) => character.repeat(2)).join("") : hex).toUpperCase();
}

export function parsePalette(text) {
  if (text.length > 2000) throw new Error("The color list is too long.");
  // Keep whole 3/6-digit runs: never truncate a malformed or alpha-bearing code.
  const values = (text.match(/#?[0-9a-f]+/gi) ?? [])
    .filter(value => /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value));
  if (!values.length || values.length > 24) throw new Error("The palette must contain 1 to 24 colors.");
  return values.map(normalizeHex);
}

export function movePaletteColor(palette, from, slot) {
  if (!Number.isInteger(from) || from < 0 || from >= palette.length
    || !Number.isInteger(slot) || slot < 0 || slot > palette.length) {
    throw new Error("Invalid palette move.");
  }
  const index = slot > from ? slot - 1 : slot;
  const reordered = [...palette];
  const [color] = reordered.splice(from, 1);
  reordered.splice(index, 0, color);
  return { palette: reordered, index };
}

export function validateConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid configuration.");
  if (![1, 2, 3, 4, 5, 6].includes(value.version)) throw new Error("Unsupported configuration version.");
  if (value.version === 1) {
    if (Object.hasOwn(value, "saturationStart") || Object.hasOwn(value, "saturationEnd") || Object.hasOwn(value, "depthMode")) {
      throw new Error("A JP1 configuration cannot contain the newer saturation or depth settings.");
    }
    const legacy = { ...value };
    delete legacy.contrastStart;
    delete legacy.contrastEnd;
    value = {
      ...legacy,
      version: 2,
      saturationStart: value.contrastStart,
      saturationEnd: value.contrastEnd,
    };
  }
  if (value.version === 2) {
    if (Object.hasOwn(value, "depthMode")) throw new Error("A JP2 configuration cannot contain the newer depth mode.");
    const legacy = { ...value };
    delete legacy.contrastStart;
    delete legacy.contrastEnd;
    value = { ...legacy, version: 6, depthMode: "consistent", roundedLines: true, cornerRadius: 5 };
  } else if (value.version === 3) {
    const legacy = { ...value };
    delete legacy.contrastStart;
    delete legacy.contrastEnd;
    value = { ...legacy, version: 6, roundedLines: true, cornerRadius: 5 };
  } else if (value.version === 4) {
    value = { ...value, version: 6, roundedLines: true, cornerRadius: 5 };
  } else if (value.version === 5) {
    value = { ...value, version: 6, cornerRadius: 5 };
  }
  // Full configuration codes created before these settings omit them.
  value = {
    saturationEnabled: true,
    brightnessEnabled: true,
    transparencyEnabled: true,
    shadowBlur: 6,
    shadowIntensity: 100,
    gradientIntensity: 100,
    levelShadows: false,
    radialGradients: false,
    hierarchicalColors: true,
    paletteMode: DEFAULT_CONFIG.paletteMode,
    neutralSingleLevels: DEFAULT_CONFIG.neutralSingleLevels,
    transparencyStart: DEFAULT_CONFIG.transparencyStart,
    transparencyEnd: DEFAULT_CONFIG.transparencyEnd,
    ...value,
  };
  const keys = Object.keys(DEFAULT_CONFIG);
  if (Object.keys(value).some((key) => !keys.includes(key))
    || keys.some((key) => !Object.hasOwn(value, key))) {
    throw new Error("Missing or unknown configuration fields.");
  }
  if (!Array.isArray(value.palette) || value.palette.length < 1 || value.palette.length > 24) {
    throw new Error("The palette must contain 1 to 24 colors.");
  }
  const config = { ...value, palette: value.palette.map(normalizeHex) };
  if (!["interpolated", "alternating", "hybrid"].includes(config.paletteMode)) throw new Error("Invalid palette mode.");
  if ([config.neutralSingleLevels, config.levelShadows, config.radialGradients, config.saturationEnabled, config.brightnessEnabled, config.transparencyEnabled].some(value => typeof value !== "boolean")) throw new Error("Invalid display settings.");
  // Retain the field in older link formats, but always apply neutral leading levels.
  config.neutralSingleLevels = true;
  if (typeof config.hierarchicalColors !== "boolean") throw new Error("Hierarchical colors must be enabled or disabled.");
  if (!["dynamic", "consistent"].includes(config.depthMode)) throw new Error("Depth mode must be dynamic or consistent.");
  config.depthMode = "consistent";
  // Keep the published bit layouts intact; normalize older 0–49% endpoints
  // after decoding, including values saved while brightness was disabled.
  for (const key of ["brightnessStart", "brightnessEnd"]) {
    if (Number.isInteger(config[key]) && config[key] >= 0 && config[key] < 50) config[key] = 50;
  }
  const ranges = {
    saturationStart: [0, 250], saturationEnd: [0, 250],
    brightnessStart: [50, 250], brightnessEnd: [50, 250],
    transparencyStart: [0, 100], transparencyEnd: [0, 100],
    shadowIntensity: [0, 100], gradientIntensity: [0, 100],
    shadowBlur: [1, 24],
    hueSpread: [0, 100], indent: [1, 8], fontSize: [10, 24], lineHeight: [14, 44], cornerRadius: [0, 12],
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!Number.isInteger(config[key]) || config[key] < min || config[key] > max) {
      throw new Error(t("{key} must be a whole number between {min} and {max}.", { key, min, max }));
    }
  }
  // Keep the legacy field in configuration codes, but no longer allow it to reduce the hue range.
  config.hueSpread = 100;
  if (config.lineHeight < config.fontSize) throw new Error("Line height must be at least as large as text size.");
  if (!["dark", "light", "system"].includes(config.themeMode)) throw new Error("Invalid theme.");
  if (config.maxLevel !== null && (!Number.isInteger(config.maxLevel) || config.maxLevel < 0 || config.maxLevel > 100)) {
    throw new Error("Maximum depth must be automatic or an integer from 0 to 100.");
  }
  if (typeof config.autoMinimize !== "boolean" || typeof config.sourceHidden !== "boolean" || typeof config.roundedLines !== "boolean") {
    throw new Error("Invalid display settings.");
  }
  if (!Array.isArray(config.collapsed) || config.collapsed.length > 20_000) throw new Error("Invalid fold list.");
  const paths = new Set();
  config.collapsed = config.collapsed.map((entry) => {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string"
      || entry[0].length > 610 || !/^0(?:\.(?:0|[1-9]\d{0,4})){0,100}$/.test(entry[0])
      || typeof entry[1] !== "boolean" || paths.has(entry[0])) throw new Error("Invalid or duplicate fold setting.");
    paths.add(entry[0]);
    return [...entry];
  });
  if (!config.syntax || Object.keys(config.syntax).length !== 2) throw new Error("Invalid syntax colors.");
  config.syntax = Object.fromEntries(["dark", "light"].map((theme) => {
    const colors = config.syntax[theme];
    const types = Object.keys(DEFAULT_CONFIG.syntax[theme]);
    if (!colors || Object.keys(colors).length !== types.length || types.some((type) => !Object.hasOwn(colors, type))) {
      throw new Error(t("Invalid syntax colors for the {theme} theme.", { theme }));
    }
    return [theme, Object.fromEntries(types.map((type) => [type, normalizeHex(colors[type])]))];
  }));
  return config;
}

function checksum(text) {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  return hash.toString(16).padStart(8, "0");
}

// JP8 is a frozen wire format: field order, widths, enums and defaults must not
// change. Introduce a new code version when adding settings to this schema.
const JP8_DEFAULTS = structuredClone(JP7_DEFAULTS);
const JP8_FIELDS = [
  ["saturationStart", 8, 0], ["saturationEnd", 8, 0],
  ["brightnessStart", 8, 0], ["brightnessEnd", 8, 0],
  ["transparencyStart", 7, 0], ["transparencyEnd", 7, 0],
  ["hierarchicalColors", 1, [false, true]],
  ["paletteMode", 1, ["interpolated", "alternating"]],
  ["neutralSingleLevels", 1, [false, true]], ["roundedLines", 1, [false, true]],
  ["cornerRadius", 4, 2], ["indent", 3, 1], ["fontSize", 4, 10], ["lineHeight", 5, 14],
  ["themeMode", 2, ["dark", "light", "system"]],
  ["maxLevel", 7, [null, ...Array.from({ length: 101 }, (_, index) => index)]],
  ["autoMinimize", 1, [false, true]], ["sourceHidden", 1, [false, true]],
];
const JP8_SYNTAX = ["dark", "light"].flatMap(theme =>
  ["key", "string", "number", "boolean", "null", "punctuation"].map(type => [theme, type]));
// JP9 adds independent surface effects; JP7/JP8 baselines remain frozen.
const JP9_FIELDS = [...JP8_FIELDS, ["levelShadows", 1, [false, true]], ["radialGradients", 1, [false, true]]];
const JP9_DEFAULTS = { ...structuredClone(JP8_DEFAULTS), levelShadows: false, radialGradients: false };
const JP10_FIELDS = [...JP9_FIELDS, ["shadowIntensity", 7, 0], ["gradientIntensity", 7, 0]];
const JP10_DEFAULTS = { ...structuredClone(JP9_DEFAULTS), shadowIntensity: 100, gradientIntensity: 100 };
const JP11_FIELDS = [...JP10_FIELDS, ["shadowBlur", 5, 1]];
const JP11_DEFAULTS = { ...structuredClone(JP10_DEFAULTS), shadowBlur: 6 };
// JP12 extends the radius to 0–12 without changing the offset in older links.
const JP12_FIELDS = JP11_FIELDS.map(field => field[0] === "cornerRadius" ? ["cornerRadius", 4, 0] : field);
const JP12_DEFAULTS = { ...structuredClone(JP11_DEFAULTS), autoMinimize: false };
// JP13 adds optional depth adjustments while retaining all saved endpoints.
const JP13_FIELDS = [...JP12_FIELDS, ...["saturationEnabled", "brightnessEnabled", "transparencyEnabled"].map(key => [key, 1, [false, true]])];
const JP13_DEFAULTS = { ...structuredClone(JP12_DEFAULTS), saturationEnabled: true, brightnessEnabled: true, transparencyEnabled: true };
// JP14 adds a third palette mode without changing any older bit layout.
const JP14_FIELDS = JP13_FIELDS.map(field => field[0] === "paletteMode" ? ["paletteMode", 2, ["interpolated", "alternating", "hybrid"]] : field);
const JP14_DEFAULTS = structuredClone(JP13_DEFAULTS);
const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

// Pack directly into URL-safe six-bit characters without JSON or byte padding.
class ConfigBitsWriter {
  chars = [];
  value = 0;
  count = 0;
  write(value, width) {
    for (let bit = width - 1; bit >= 0; bit--) {
      this.value = this.value * 2 + ((value >>> bit) & 1);
      if (++this.count === 6) {
        this.chars.push(CODE_ALPHABET[this.value]);
        this.value = this.count = 0;
      }
    }
  }
  finish() {
    if (this.count) this.chars.push(CODE_ALPHABET[this.value << (6 - this.count)]);
    return this.chars.join("");
  }
}

class ConfigBitsReader {
  position = 0;
  constructor(payload) { this.payload = payload; }
  read(width) {
    if (this.position + width > this.payload.length * 6) throw new Error("Invalid or incomplete configuration code.");
    let value = 0;
    for (let bit = 0; bit < width; bit++, this.position++) {
      const digit = CODE_ALPHABET.indexOf(this.payload[Math.floor(this.position / 6)]);
      value = value * 2 + ((digit >>> (5 - this.position % 6)) & 1);
    }
    return value;
  }
  finish() {
    const remaining = this.payload.length * 6 - this.position;
    if (remaining > 5 || this.read(remaining) !== 0) throw new Error("Invalid configuration padding.");
  }
}

function encodeCompact(config, fields = JP8_FIELDS, defaults = JP8_DEFAULTS) {
  const bits = new ConfigBitsWriter();
  const changed = fields.map(([key]) => config[key] !== defaults[key]);
  const sparseCost = fields.length + fields.reduce((sum, [, width], i) => sum + (changed[i] ? width : 0), 0);
  const sparse = sparseCost < fields.reduce((sum, [, width]) => sum + width, 0);
  bits.write(Number(sparse), 1);
  fields.forEach(([key, width, values], i) => {
    if (sparse) bits.write(Number(changed[i]), 1);
    if (!sparse || changed[i]) bits.write(Array.isArray(values) ? values.indexOf(config[key]) : config[key] - values, width);
  });
  const customPalette = JSON.stringify(config.palette) !== JSON.stringify(JP8_DEFAULTS.palette);
  bits.write(Number(customPalette), 1);
  if (customPalette) {
    bits.write(config.palette.length - 1, 5);
    for (const hex of config.palette) bits.write(parseInt(hex.slice(1), 16), 24);
  }
  const customSyntax = JP8_SYNTAX.some(([theme, type]) => config.syntax[theme][type] !== JP8_DEFAULTS.syntax[theme][type]);
  bits.write(Number(customSyntax), 1);
  if (customSyntax) for (const [theme, type] of JP8_SYNTAX) {
    const changed = config.syntax[theme][type] !== JP8_DEFAULTS.syntax[theme][type];
    bits.write(Number(changed), 1);
    if (changed) bits.write(parseInt(config.syntax[theme][type].slice(1), 16), 24);
  }
  bits.write(Number(config.collapsed.length > 0), 1);
  if (config.collapsed.length) {
    bits.write(config.collapsed.length, 15);
    let previous = [];
    for (const [path, folded] of config.collapsed) {
      const parts = path.split(".").slice(1).map(Number);
      let shared = 0;
      while (shared < parts.length && shared < previous.length && parts[shared] === previous[shared]) shared++;
      bits.write(shared, 7);
      bits.write(parts.length - shared, 7);
      for (const part of parts.slice(shared)) bits.write(part, 17);
      bits.write(Number(folded), 1);
      previous = parts;
    }
  }
  return bits.finish();
}

function decodeCompact(payload, fields = JP8_FIELDS, defaults = JP8_DEFAULTS) {
  const bits = new ConfigBitsReader(payload);
  const config = structuredClone(defaults);
  const sparse = bits.read(1);
  for (const [key, width, values] of fields) {
    if (sparse && !bits.read(1)) continue;
    const value = bits.read(width);
    config[key] = Array.isArray(values) ? values[value] : value + values;
  }
  const color = () => "#" + bits.read(24).toString(16).padStart(6, "0").toUpperCase();
  if (bits.read(1)) {
    const count = bits.read(5) + 1;
    if (count > 24) throw new Error("Invalid palette size.");
    config.palette = Array.from({ length: count }, color);
  }
  if (bits.read(1)) for (const [theme, type] of JP8_SYNTAX) {
    if (bits.read(1)) config.syntax[theme][type] = color();
  }
  if (bits.read(1)) {
    const count = bits.read(15);
    if (count === 0 || count > 20_000) throw new Error("Invalid fold list.");
    let previous = [];
    for (let i = 0; i < count; i++) {
      const shared = bits.read(7), added = bits.read(7);
      if (shared > previous.length || shared + added > 100) throw new Error("Invalid fold path.");
      const parts = previous.slice(0, shared);
      for (let j = 0; j < added; j++) {
        const part = bits.read(17);
        if (part > 99_999) throw new Error("Invalid fold path.");
        parts.push(part);
      }
      config.collapsed.push([[0, ...parts].join("."), Boolean(bits.read(1))]);
      previous = parts;
    }
  }
  bits.finish();
  return validateConfig(config);
}

function restoreOverrides(defaults, changes) {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) throw new Error("Invalid configuration.");
  for (const [key, item] of Object.entries(changes)) {
    if (!Object.hasOwn(defaults, key)) throw new Error("Unknown configuration field.");
    const baseline = defaults[key];
    if (baseline && typeof baseline === "object" && !Array.isArray(baseline)) restoreOverrides(baseline, item);
    else defaults[key] = item;
  }
  return defaults;
}

export function encodeConfig(value) {
  const config = validateConfig(value);
  config.collapsed.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const effects = config.levelShadows || config.radialGradients;
  const intensities = config.shadowIntensity !== 100 || config.gradientIntensity !== 100;
  const blur = config.shadowBlur !== 6;
  const smallRadius = config.cornerRadius < 2;
  const disabledDepth = !config.saturationEnabled || !config.brightnessEnabled || !config.transparencyEnabled;
  const hybrid = config.paletteMode === "hybrid";
  const version = hybrid ? "JP14" : disabledDepth ? "JP13" : smallRadius ? "JP12" : blur ? "JP11" : intensities ? "JP10" : effects ? "JP9" : "JP8";
  const payload = hybrid ? encodeCompact(config, JP14_FIELDS, JP14_DEFAULTS)
    : disabledDepth ? encodeCompact(config, JP13_FIELDS, JP13_DEFAULTS)
    : smallRadius ? encodeCompact(config, JP12_FIELDS, JP12_DEFAULTS)
    : blur ? encodeCompact(config, JP11_FIELDS, JP11_DEFAULTS)
    : intensities ? encodeCompact(config, JP10_FIELDS, JP10_DEFAULTS)
    : effects ? encodeCompact(config, JP9_FIELDS, JP9_DEFAULTS) : encodeCompact(config);
  return `${version}.${payload}.${checksum(version + "." + payload)}`;
}

export function decodeConfig(token) {
  if (typeof token !== "string" || token.length > 20_000_000) throw new Error("Configuration code is too long or invalid.");
  const match = /^JP(14|13|12|11|10|[1-9])\.([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/.exec(token.trim());
  if (!match || checksum((Number(match[1]) >= 8 ? `JP${match[1]}.` : "") + match[2]) !== match[3]) throw new Error("Invalid or incomplete configuration code.");
  if (match[1] === "14") return decodeCompact(match[2], JP14_FIELDS, JP14_DEFAULTS);
  if (match[1] === "13") return decodeCompact(match[2], JP13_FIELDS, JP13_DEFAULTS);
  if (match[1] === "12") return decodeCompact(match[2], JP12_FIELDS, JP12_DEFAULTS);
  if (match[1] === "11") return decodeCompact(match[2], JP11_FIELDS, JP11_DEFAULTS);
  if (match[1] === "10") return decodeCompact(match[2], JP10_FIELDS, JP10_DEFAULTS);
  if (match[1] === "9") return decodeCompact(match[2], JP9_FIELDS, JP9_DEFAULTS);
  if (match[1] === "8") return decodeCompact(match[2]);
  let value;
  try { value = JSON.parse(atob(match[2].replace(/-/g, "+").replace(/_/g, "/"))); }
  catch { throw new Error("The code does not contain a readable configuration."); }
  if (match[1] === "7") {
    if (value && Object.hasOwn(value, "version")) throw new Error("Invalid configuration version.");
    return validateConfig(restoreOverrides(structuredClone(JP7_DEFAULTS), value));
  }
  if (value?.version !== Number(match[1])) throw new Error("The code version does not match the configuration version.");
  return validateConfig(value);
}
