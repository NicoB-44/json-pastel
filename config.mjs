import { t } from "./language.mjs";

// This baseline is part of the JP7 file format. Keep it when introducing future defaults.
const JP7_DEFAULTS = {
  version: 6,
  depthMode: "consistent",
  palette: ["#F7C8D8", "#FAD7F0", "#CFE6FF", "#D7F7F0", "#FFF1C9"],
  saturationStart: 100,
  saturationEnd: 50,
  brightnessStart: 100,
  brightnessEnd: 200,
  hueSpread: 100,
  hierarchicalColors: true,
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

export const DEFAULT_CONFIG = structuredClone(JP7_DEFAULTS);
export const freshConfig = () => structuredClone(DEFAULT_CONFIG);

export function normalizeHex(value) {
  if (typeof value !== "string" || !/^#?(?:[\da-f]{3}|[\da-f]{6})$/i.test(value.trim())) {
    throw new Error("Une couleur doit être au format HEX : #RVB ou #RRVVBB.");
  }
  const hex = value.trim().replace(/^#/, "");
  return "#" + (hex.length === 3 ? [...hex].map((character) => character.repeat(2)).join("") : hex).toUpperCase();
}

export function parsePalette(text) {
  if (text.length > 2000) throw new Error("La liste de couleurs est trop longue.");
  const values = text.trim().split(/[\s,;]+/).filter(Boolean);
  if (!values.length || values.length > 24) throw new Error("Le nuancier doit contenir entre 1 et 24 couleurs.");
  return values.map(normalizeHex);
}

export function movePaletteColor(palette, from, slot) {
  if (!Number.isInteger(from) || from < 0 || from >= palette.length
    || !Number.isInteger(slot) || slot < 0 || slot > palette.length) {
    throw new Error("Position de déplacement de couleur invalide.");
  }
  const index = slot > from ? slot - 1 : slot;
  const reordered = [...palette];
  const [color] = reordered.splice(from, 1);
  reordered.splice(index, 0, color);
  return { palette: reordered, index };
}

export function validateConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Configuration invalide.");
  if (![1, 2, 3, 4, 5, 6].includes(value.version)) throw new Error("Version de configuration non prise en charge.");
  if (value.version === 1) {
    if (Object.hasOwn(value, "saturationStart") || Object.hasOwn(value, "saturationEnd") || Object.hasOwn(value, "depthMode")) {
      throw new Error("Une configuration JP1 ne peut pas contenir les nouveaux réglages de saturation ou de profondeur.");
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
    if (Object.hasOwn(value, "depthMode")) throw new Error("Une configuration JP2 ne peut pas contenir le nouveau mode de profondeur.");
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
  const keys = Object.keys(DEFAULT_CONFIG);
  if (Object.keys(value).some((key) => !keys.includes(key))
    || keys.some((key) => key !== "hierarchicalColors" && !Object.hasOwn(value, key))) {
    throw new Error("La configuration contient des paramètres manquants ou inconnus.");
  }
  if (!Array.isArray(value.palette) || value.palette.length < 1 || value.palette.length > 24) {
    throw new Error("Le nuancier doit contenir entre 1 et 24 couleurs.");
  }
  const config = { hierarchicalColors: true, ...value, palette: value.palette.map(normalizeHex) };
  if (typeof config.hierarchicalColors !== "boolean") throw new Error("Le réglage de coloration hiérarchique doit être activé ou désactivé.");
  if (!["dynamic", "consistent"].includes(config.depthMode)) throw new Error("Le mode de profondeur doit être dynamique ou cohérent.");
  config.depthMode = "consistent";
  const ranges = {
    saturationStart: [0, 250], saturationEnd: [0, 250],
    brightnessStart: [0, 250], brightnessEnd: [0, 250],
    hueSpread: [0, 100], indent: [1, 8], fontSize: [10, 24], lineHeight: [14, 44], cornerRadius: [2, 12],
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!Number.isInteger(config[key]) || config[key] < min || config[key] > max) {
      throw new Error(t("Le paramètre {key} doit être un entier entre {min} et {max}.", { key, min, max }));
    }
  }
  // Keep the legacy field in configuration codes, but no longer allow it to reduce the hue range.
  config.hueSpread = 100;
  if (config.lineHeight < config.fontSize) throw new Error("L’interligne doit être au moins égal à la taille du texte.");
  if (!["dark", "light", "system"].includes(config.themeMode)) throw new Error("Thème invalide.");
  if (config.maxLevel !== null && (!Number.isInteger(config.maxLevel) || config.maxLevel < 0 || config.maxLevel > 100)) {
    throw new Error("Le niveau maximal doit être un entier entre 0 et 100, ou automatique.");
  }
  if (typeof config.autoMinimize !== "boolean" || typeof config.sourceHidden !== "boolean" || typeof config.roundedLines !== "boolean") {
    throw new Error("Les paramètres d’affichage sont invalides.");
  }
  if (!Array.isArray(config.collapsed) || config.collapsed.length > 20_000) throw new Error("Liste de replis invalide.");
  const paths = new Set();
  config.collapsed = config.collapsed.map((entry) => {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string"
      || entry[0].length > 610 || !/^0(?:\.(?:0|[1-9]\d{0,4})){0,100}$/.test(entry[0])
      || typeof entry[1] !== "boolean" || paths.has(entry[0])) throw new Error("Réglage de repli invalide ou dupliqué.");
    paths.add(entry[0]);
    return [...entry];
  });
  if (!config.syntax || Object.keys(config.syntax).length !== 2) throw new Error("Couleurs syntaxiques invalides.");
  config.syntax = Object.fromEntries(["dark", "light"].map((theme) => {
    const colors = config.syntax[theme];
    const types = Object.keys(DEFAULT_CONFIG.syntax[theme]);
    if (!colors || Object.keys(colors).length !== types.length || types.some((type) => !Object.hasOwn(colors, type))) {
      throw new Error(`Couleurs syntaxiques du thème ${theme} invalides.`);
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

// Arrays are ordered values; nested objects (including syntax colors) use sparse overrides.
function overrides(value, defaults) {
  const result = {};
  for (const [key, baseline] of Object.entries(defaults)) {
    const item = value[key];
    if (baseline && typeof baseline === "object" && !Array.isArray(baseline)) {
      const nested = overrides(item, baseline);
      if (Object.keys(nested).length) result[key] = nested;
    } else if (JSON.stringify(item) !== JSON.stringify(baseline)) {
      result[key] = item;
    }
  }
  return result;
}

function restoreOverrides(defaults, changes) {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) throw new Error("Configuration invalide.");
  for (const [key, item] of Object.entries(changes)) {
    if (!Object.hasOwn(defaults, key)) throw new Error("Paramètre de configuration inconnu.");
    const baseline = defaults[key];
    if (baseline && typeof baseline === "object" && !Array.isArray(baseline)) restoreOverrides(baseline, item);
    else defaults[key] = item;
  }
  return defaults;
}

export function encodeConfig(value) {
  const config = validateConfig(value);
  config.collapsed.sort(([a], [b]) => a.localeCompare(b));
  const text = JSON.stringify(overrides(config, JP7_DEFAULTS));
  const payload = btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `JP7.${payload}.${checksum(payload)}`;
}

export function decodeConfig(token) {
  if (typeof token !== "string" || token.length > 20_000_000) throw new Error("Code de configuration trop long ou invalide.");
  const match = /^JP([1-7])\.([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/.exec(token.trim());
  if (!match || checksum(match[2]) !== match[3]) throw new Error("Code de configuration invalide ou incomplet.");
  let value;
  try { value = JSON.parse(atob(match[2].replace(/-/g, "+").replace(/_/g, "/"))); }
  catch { throw new Error("Le code ne contient pas une configuration lisible."); }
  if (match[1] === "7") {
    if (value && Object.hasOwn(value, "version")) throw new Error("Version de configuration invalide.");
    return validateConfig(restoreOverrides(structuredClone(JP7_DEFAULTS), value));
  }
  if (value?.version !== Number(match[1])) throw new Error("La version du code ne correspond pas à sa configuration.");
  return validateConfig(value);
}
