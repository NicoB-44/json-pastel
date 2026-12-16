import { t, language } from "./language.mjs";
import { DEFAULT_CONFIG } from "./config.mjs";
import { brandColors, faviconSvg } from "./brand.mjs";
import { srgbToOklab, oklabToLinearRgb, linearToSrgb } from "./oklab.mjs";
import { blockGradient, buildSurfaces, surfaceMarkup, surfaceLayerStyle } from "./surfaces.mjs";

export const PALETTE = DEFAULT_CONFIG.palette;
export const MAX_LENGTH = 1_000_000;
export const MAX_LINES = 20_000;
export const MAX_DEPTH = 100;
export const arrayIndexLabel = index => `#${index}`;

export class JsonError extends Error {
  constructor(message, source, position) {
    const before = source.slice(0, position);
    const line = before.split("\n").length;
    const column = position - before.lastIndexOf("\n");
    const detail = t(message);
    const location = t("line {line}, column {column}", { line, column });
    super(`${detail} — ${location}.`);
    this.name = "JsonError";
    this.detail = detail;
    this.location = location;
    this.line = line;
    this.position = position;
  }
}

// Keep original lexemes: JSON.parse/stringify would round large numbers and drop duplicate keys.
export function parseJson(source) {
  if (source.length > MAX_LENGTH) throw new Error("The JSON exceeds the 1,000,000-character limit.");
  let position = 0;
  let nodes = 0;
  const fail = (message, at = position) => { throw new JsonError(message, source, at); };
  const whitespace = () => { while (position < source.length && /[ \t\r\n]/.test(source[position])) position++; };
  const string = () => {
    const start = position++;
    while (position < source.length) {
      const character = source[position++];
      if (character === '"') return source.slice(start, position);
      if (character.charCodeAt(0) < 32) fail("Control characters are not allowed in strings", position - 1);
      if (character === "\\") {
        const escape = source[position++];
        if (escape === "u") {
          for (let digit = 0; digit < 4; digit++) {
            if (position >= source.length || !/[0-9a-fA-F]/.test(source[position])) fail("Invalid Unicode escape");
            position++;
          }
        } else if (!escape || !'"\\/bfnrt'.includes(escape)) fail("Invalid escape sequence", position - 1);
      }
    }
    fail("Unterminated string");
  };
  const value = (depth) => {
    whitespace();
    if (depth > MAX_DEPTH) fail(t("Depth exceeds {n} levels", { n: MAX_DEPTH }));
    if (++nodes > MAX_LINES) fail(t("The JSON exceeds the limit of {n} values", { n: MAX_LINES.toLocaleString(language) }));
    const character = source[position];
    if (character === "{" || character === "[") {
      const type = character === "{" ? "object" : "array";
      const close = character === "{" ? "}" : "]";
      const children = [];
      position++;
      whitespace();
      if (source[position] === close) {
        position++;
        return { type, children, height: 0 };
      }
      while (position < source.length) {
        let key;
        if (type === "object") {
          if (source[position] !== '"') fail("Expected a quoted key");
          key = string();
          whitespace();
          if (source[position] !== ":") fail("Expected a colon after the key");
          position++;
        }
        const child = value(depth + 1);
        children.push({ key, node: child });
        whitespace();
        if (source[position] === close) {
          position++;
          return { type, children, height: 1 + Math.max(...children.map((child) => child.node.height)) };
        }
        if (source[position] !== ",") fail(t("Expected a comma or “{closing}”", { closing: close }));
        const comma = position++;
        whitespace();
        if (source[position] === close) fail("Trailing commas are not allowed in JSON", comma);
      }
      fail(t("The block must end with “{closing}”", { closing: close }));
    }
    if (character === '"') return { type: "string", text: string(), height: 0 };
    const remainder = source.slice(position);
    const match = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(remainder);
    if (!match) fail(position >= source.length ? "Expected a JSON value" : "Invalid JSON value");
    const text = match[0];
    position += text.length;
    return { type: text === "null" ? "null" : text === "true" || text === "false" ? "boolean" : "number", text, height: 0 };
  };
  whitespace();
  if (position === source.length) fail("Paste a JSON value");
  const root = value(0);
  whitespace();
  if (position !== source.length) fail("Unexpected characters after the value");
  return root;
}

// Positional paths distinguish duplicate keys and preserve array positions.
export function nodeAtPath(root, path) {
  if (!root || !/^0(?:\.(?:0|[1-9]\d*))*$/.test(path)) return null;
  let node = root;
  for (const index of path.split(".").slice(1)) {
    node = node.children?.[Number(index)]?.node;
    if (!node) return null;
  }
  return node;
}

export function formatBranch(root, path, config = DEFAULT_CONFIG, keyOrder = "source") {
  const node = nodeAtPath(root, path);
  if (!node?.children) return null;
  // Format the original tree, never round-trip through JSON.parse/stringify.
  return formatTree(node, "dark", { config, keyOrder }).text;
}

export function formatCopyTarget(root, path, config = DEFAULT_CONFIG, keyOrder = "source") {
  const node = nodeAtPath(root, path);
  if (!node) return null;
  if (node.children) return formatBranch(root, path, config, keyOrder);
  const separator = path.lastIndexOf(".");
  const parent = separator < 0 ? null : nodeAtPath(root, path.slice(0, separator));
  const child = parent?.children[Number(path.slice(separator + 1))];
  // Copy a complete scalar property, with its original key/value lexemes and no comma.
  return child?.key === undefined ? node.text : `${child.key}: ${node.text}`;
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  let hue = 0;
  if (delta) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue = (hue * 60 + 360) % 360;
  }
  return { h: hue, s: delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1)) * 100, l: lightness * 100 };
}

function hexToRgb(hex) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
}

export function hexToHsl(hex) {
  return rgbToHsl(...hexToRgb(hex));
}

function hslToRgb(hue, saturation, lightness) {
  const l = lightness / 100;
  const amplitude = saturation / 100 * Math.min(l, 1 - l);
  return [0, 8, 4].map((offset) => {
    const step = (offset + hue / 30) % 12;
    return l - amplitude * Math.max(-1, Math.min(step - 3, 9 - step, 1));
  });
}

export function randomPalette(random = Math.random, count = 5) {
  if (!Number.isInteger(count) || count < 1 || count > 24) {
    throw new Error("A random palette must contain 1 to 24 colors.");
  }
  let hueValue = random() * 255;
  const baseStep = 24 + random() * 103;
  const humanization = 2 + random() * 10;
  const saturationBase = 44 + random() * 40;
  const lightnessBase = 73 + random() * 17;
  return Array.from({ length: count }, (_, index) => {
    if (index > 0) {
      const step = Math.max(24, Math.min(127, baseStep + (random() - .5) * humanization * 2));
      hueValue = (hueValue + step) % 255;
    }
    const saturation = Math.max(35, Math.min(95, saturationBase + (random() - .5) * 22));
    const lightness = Math.max(66, Math.min(96, lightnessBase + (random() - .5) * 12));
    const channels = hslToRgb(hueValue * 360 / 255, saturation, lightness);
    return "#" + channels.map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
  });
}

// Convert each swatch once. Branches always sample the original palette.
function paletteStop(hex) {
  const rgb = hexToRgb(hex);
  return { ...rgbToHsl(...rgb), lab: srgbToOklab(rgb) };
}

const anchors = PALETTE.map(paletteStop);
const mix = (start, end, ratio) => start + (end - start) * ratio;
const labOf = color => color.lab ?? srgbToOklab(hslToRgb(color.h, color.s, color.l));

export function interpolateColor(from, to, ratio) {
  if (ratio <= 0) return { ...from };
  if (ratio >= 1) return { ...to };
  if (from.h === to.h && from.s === to.s && from.l === to.l) return { ...from };
  const end = labOf(to);
  const lab = labOf(from).map((value, i) => mix(value, end[i], ratio));
  const rgb = oklabToLinearRgb(...lab).map(linearToSrgb);
  // Matrix round-off near white can give a neutral gray a saturated HSL hue.
  if (!from.s && !to.s) return { h: 0, s: 0, l: rgb[0] * 100 };
  return rgbToHsl(...rgb);
}

export function paletteAt(ratio, colors = anchors) {
  if (colors.length === 1) return { ...colors[0] };
  const position = Math.max(0, Math.min(1, ratio)) * (colors.length - 1);
  const index = Math.min(Math.floor(position), colors.length - 2);
  const fraction = position - index;
  return interpolateColor(colors[index], colors[index + 1], fraction);
}

export function intensityAt(depth, maxDepth, config = DEFAULT_CONFIG) {
  const ratio = maxDepth === 0 ? 0 : Math.min(1, Math.max(0, depth / maxDepth));
  return {
    saturation: config.saturationEnabled === false ? 1 : mix(config.saturationStart, config.saturationEnd, ratio) / 100,
    brightness: config.brightnessEnabled === false ? 1 : mix(Math.max(50, config.brightnessStart), Math.max(50, config.brightnessEnd), ratio) / 100,
  };
}

export function backgroundColor(base, intensity, theme, opacity = 1) {
  if (opacity === 0) return neutralTextBackground(theme);
  const brightness = intensity.brightness;
  // Preserve the adapted light-theme curve from 25% upward, extending it smoothly to black at 0%.
  const ratio = Math.max(.25, brightness) - 1;
  const lightness = theme === "dark"
    ? Math.min(100, (8.5 + base.l * .06) * brightness)
    : Math.min(99, Math.max(2, 100 - (100 - base.l) * (1 - .55 * ratio))) * Math.min(1, brightness / .25);
  const saturation = Math.min(100, base.s * intensity.saturation * (theme === "dark" ? .42 : 1));
  // Blend once against the text surface so nested bands and exports never stack alpha.
  if (opacity < 1) {
    const neutral = neutralTextBackground(theme);
    const channels = hslToRgb(base.h, saturation, lightness).map((channel, index) => {
      const start = 1 + index * 2;
      return Math.round(mix(parseInt(neutral.slice(start, start + 2), 16), channel * 255, opacity));
    });
    return `rgb(${channels.join(", ")})`;
  }
  return `hsl(${base.h.toFixed(2)} ${saturation.toFixed(2)}% ${lightness.toFixed(2)}%)`;
}

export const SYNTAX = DEFAULT_CONFIG.syntax;
export const surfaceColor = (theme) => theme === "dark" ? "#191c20" : "#ffffff";
export const neutralTextBackground = (theme) => theme === "dark" ? "#14171b" : "#f7f8fa";

function countNeutralLevels(root) {
  let depth = 0;
  let level = [{ node: root }];
  while (level.length === 1) {
    const next = level[0].node.children;
    // Keep the last container colored. Empty objects and arrays are containers too.
    if (!next?.some(({ node }) => node.children !== undefined)) break;
    depth++;
    level = next;
  }
  return depth;
}

// Compare decoded names, keeping the raw tokens and positional paths intact.
// A stable sort preserves duplicates and case variants in both directions.
const keyCollator = new Intl.Collator("fr", { sensitivity: "accent" });

function orderedChildren(node, keyOrder) {
  if (keyOrder === "source" || node.type !== "object" || node.children.length < 2) return node.children;
  const direction = keyOrder === "desc" ? -1 : 1;
  return node.children
    .map((child, sourceIndex) => ({ ...child, sourceIndex, name: JSON.parse(child.key) }))
    .sort((a, b) => direction * keyCollator.compare(a.name, b.name));
}

// A folded block stays on its parent’s last visible level.
function displayedDepth(lines) {
  return lines.reduce((deepest, line) => Math.max(deepest, line.depth), 1);
}

// Keep both palette stops so filtered views can repaint without changing the full model.
function paintLevels(lines, visibleDepth, theme, config) {
  // Root delimiters and first children share the start value in graphic mode.
  const start = Math.max(1, lines.find(line => line.shadowed)?.depth ?? 1);
  // Match a fully expanded document of this height, including its original
  // intensity curve and the transparency endpoint on the final level.
  const colorHeight = Math.max(1, visibleDepth - start + 1);
  const opacitySteps = Math.max(1, visibleDepth - start);
  const neutral = neutralTextBackground(theme);
  const indentation = " ".repeat(config.indent);
  const ancestors = [];
  for (const line of lines) {
    const offset = Math.max(0, line.depth - start);
    const intensity = intensityAt(offset, colorHeight, config);
    const opacity = config.transparencyEnabled === false ? 1
      : mix(config.transparencyStart, config.transparencyEnd, offset / opacitySteps) / 100;
    line.colored = line.shadowed && opacity > 0;
    line.background = line.colored ? backgroundColor(line.base, intensity, theme, opacity) : neutral;
    line.gradientEnd = line.colored ? backgroundColor(line.nextBase, intensity, theme, opacity) : neutral;
    line.indents = ancestors.slice(0, line.depth);
    line.underlay = line.indents.at(-1)?.background ?? surfaceColor(theme);
    if (line.kind === "open") ancestors[line.depth] = { text: indentation, background: line.background };
  }
}

export function formatTree(root, theme = "dark", { maxLevel = Infinity, collapsed = new Map(), config = DEFAULT_CONFIG, graphic = false, keyOrder = "source" } = {}) {
  const lines = [];
  const alternating = config.paletteMode === "alternating";
  const colors = config.palette.map(alternating ? hexToHsl : paletteStop);
  const hybrid = config.paletteMode === "hybrid";
  const firstColoredDepth = graphic ? 0 : countNeutralLevels(root);
  const indentation = " ".repeat(config.indent);
  // Row corner hints are retained for the portable rich-text clipboard fallback.
  // Preview, standalone HTML and PNG derive their contours from buildSurfaces.
  const roundBlock = (start, roundTop, roundBottom) => {
    if (!config.roundedLines) return;
    if (roundTop) lines[start].roundTop = true;
    if (roundBottom) lines[lines.length - 1].roundBottom = true;
  };
  const add = (tokens, context, depth, path, kind = "value", container = null) => {
    if (lines.length >= MAX_LINES) throw new Error(t("The preview exceeds the limit of {n} lines.", { n: MAX_LINES.toLocaleString(language) }));
    lines.push({
      lineNumber: lines.length + 1,
      path,
      kind,
      tokens,
      depth,
      base: context.base,
      nextBase: context.nextBase ?? context.base,
      shadowed: config.hierarchicalColors !== false && depth >= firstColoredDepth,
      text: indentation.repeat(depth) + tokens.map((token) => token.text).join(""),
      container,
    });
  };
  const token = (text, type = "punctuation") => ({ text, type, color: config.syntax[theme][type] });
  const walk = (node, key, comma, context, depth, path, roundTop, roundBottom) => {
    const blockStart = lines.length;
    const prefix = key === undefined ? [] : [token(key, "key"), token(": ")];
    const suffix = comma ? [token(",")] : [];
    if (node.type !== "object" && node.type !== "array") {
      add([...prefix, token(node.text, node.type), ...suffix], context, depth, path);
      roundBlock(blockStart, roundTop, roundBottom);
      return;
    }
    const open = node.type === "object" ? "{" : "[";
    const close = node.type === "object" ? "}" : "]";
    if (!node.children.length) {
      add([...prefix, token(open + close), ...suffix], context, depth, path);
      roundBlock(blockStart, roundTop, roundBottom);
      return;
    }
    // The graphic root has no label or control. Retain its fold only in text views.
    const folded = !(graphic && path === "0") &&
      (collapsed.has(path) ? collapsed.get(path) : depth > maxLevel);
    const container = {
      path,
      depth,
      expanded: !folded,
      count: node.children.length,
      label: key !== undefined ? JSON.parse(key) : path === "0" ? t("root") : arrayIndexLabel(path.split(".").at(-1)),
    };
    if (folded) {
      add([...prefix, token(`${open} … ${close}`), ...suffix], context, depth, path, "collapsed", container);
      roundBlock(blockStart, roundTop, roundBottom);
      return;
    }
    add([...prefix, token(open)], context, depth, path, "open", container);
    const intervalSize = alternating ? 0 : (context.end - context.start) / node.children.length;
    orderedChildren(node, keyOrder).forEach((child, index) => {
      let childContext;
      if (alternating) {
        childContext = { base: colors[index % colors.length], nextBase: colors[(index + 1) % colors.length] };
      } else if (hybrid && !context.branchColors) {
        // Single-child wrappers do not consume the initial alternation.
        const base = colors[index % colors.length];
        const nextBase = colors[(index + 1) % colors.length];
        childContext = node.children.length === 1 ? context
          : { start: 0, end: 1, base, nextBase, branchColors: [base, nextBase] };
      } else {
        const start = context.start + intervalSize * index;
        const end = context.start + intervalSize * (index + 1);
        const branchColors = context.branchColors;
        childContext = { start, end, base: paletteAt(start, branchColors ?? colors), nextBase: paletteAt(end, branchColors ?? colors), branchColors };
      }
      walk(
        child.node,
        child.key,
        index < node.children.length - 1,
        childContext,
        depth + 1,
        `${path}.${child.sourceIndex ?? index}`,
        index === 0,
        index === node.children.length - 1,
      );
    });
    add([token(close), ...suffix], context, depth, path, "close");
    roundBlock(blockStart, roundTop, roundBottom);
  };
  walk(root, undefined, false, { base: colors[0], nextBase: alternating || hybrid ? colors[1 % colors.length] : paletteAt(1, colors), start: 0, end: 1 }, 0, "0", true, true);
  const visibleDepth = displayedDepth(lines);
  paintLevels(lines, visibleDepth, theme, config);
  return {
    lines,
    keyOrder,
    text: lines.map((line) => line.text).join("\n"),
    depth: Math.max(1, root.height),
    visibleDepth,
    fontSize: config.fontSize,
    lineHeight: config.lineHeight,
    roundedLines: config.roundedLines,
    cornerRadius: config.cornerRadius,
    indent: config.indent,
    levelShadows: Boolean(config.levelShadows),
    radialGradients: Boolean(config.radialGradients),
    shadowIntensity: config.shadowIntensity ?? 100,
    shadowBlur: config.shadowBlur ?? 6,
    gradientIntensity: config.gradientIntensity ?? 100,
  };
}

// Collect literal matches in original UTF-16 offsets. Lowercasing some
// characters (e.g. İ) can increase their length and shift later hits.
function searchRanges(text, term) {
  const lower = text.toLowerCase();
  let start = lower.indexOf(term);
  if (start < 0) return [];
  let offsets;
  if (lower.length !== text.length) {
    offsets = [0];
    let offset = 0;
    for (const char of text) {
      offset += char.length;
      for (let i = 0; i < char.toLowerCase().length; i++) offsets.push(offset);
    }
  }
  const ranges = [];
  while (start >= 0) {
    const end = start + term.length;
    const from = offsets ? offsets[start] : start;
    const to = offsets ? offsets[end] : end;
    if (ranges.at(-1)?.[1] === from) ranges.at(-1)[1] = to;
    else if (to > from) ranges.push([from, to]);
    start = lower.indexOf(term, end);
  }
  return ranges;
}

function lineHits(line, term, graphic) {
  const hits = new Map();
  if (graphic) {
    // Search only the data that is drawn, never indices or system messages.
    for (const token of line.tokens) {
      if (token.type === "punctuation") continue;
      const text = token.type === "string" || token.type === "key" ? JSON.parse(token.text) : token.text;
      const ranges = searchRanges(text, term);
      if (ranges.length) hits.set(token, ranges);
    }
    return hits;
  }
  // Formatted JSON also allows searches spanning a key, punctuation and value.
  const ranges = searchRanges(line.text, term);
  if (!ranges.length) return hits;
  let offset = line.text.length - line.tokens.reduce((n, token) => n + token.text.length, 0);
  for (const token of line.tokens) {
    const end = offset + token.text.length;
    const parts = ranges.filter(([a, b]) => a < end && b > offset)
      .map(([a, b]) => [Math.max(a - offset, 0), Math.min(b, end) - offset]);
    if (parts.length) hits.set(token, parts);
    offset = end;
  }
  return hits;
}

// Reuse the original header (including its line number, palette and key
// tokens) and the closing line's comma without changing the full document.
function foldedSearchLine(open, close) {
  const start = open.tokens.at(-1);
  const end = close.tokens[0];
  const punctuation = { ...start, text: `${start.text} … ${end.text}` };
  const tokens = [...open.tokens.slice(0, -1), punctuation, ...close.tokens.slice(1)];
  return {
    ...open, kind: "collapsed", roundBottom: close.roundBottom,
    container: { ...open.container, expanded: false }, tokens,
    text: open.indents.map(indent => indent.text).join("") + tokens.map(token => token.text).join(""),
  };
}

// A container at zero-based depth d opens at level d + 1. Only offer steps
// that change visible branches, excluding ancestors kept for search context.
export function expansionSteps({ lines, foldable }, level, maximum) {
  let deepestOpen = 0;
  let firstClosed = Infinity;
  for (const { container } of lines) {
    if (!container || (foldable && !foldable.has(container.path))) continue;
    if (container.expanded) deepestOpen = Math.max(deepestOpen, container.depth);
    else firstClosed = Math.min(firstClosed, container.depth);
  }
  // At a limit a manual override can still be reset by pressing the same button.
  return {
    minus: deepestOpen ? Math.min(deepestOpen, Math.max(1, level - 1)) : null,
    plus: firstClosed < Infinity ? Math.max(firstClosed + 1, Math.min(maximum, level + 1)) : null,
  };
}

export function filterTreeLines(lines, query, { graphic = false, collapsed, maxLevel = Infinity } = {}) {
  const term = query.trim().toLowerCase();
  const hits = new Map();
  if (!term) return { lines, matchCount: 0, hits };

  const contextPaths = new Set();
  lines.forEach(line => {
    const found = lineHits(line, term, graphic);
    if (!found.size) return;
    hits.set(line, found);
    if (line.kind === "open" || line.kind === "close") contextPaths.add(line.path);
    let separator = line.path.lastIndexOf(".");
    while (separator !== -1) {
      const parentPath = line.path.slice(0, separator);
      contextPaths.add(parentPath);
      separator = parentPath.lastIndexOf(".");
    }
  });
  // A matched key selects its complete subtree. Keep the outermost match
  // until its closing line, without counting context as additional results.
  const visible = [];
  const foldable = new Set();
  let branch = null, hidden = null;
  for (const line of lines) {
    const found = hits.get(line);
    if (!branch && line.kind === "open" && found && line.tokens.some(token => token.type === "key" && found.has(token))) {
      branch = line.path;
    }
    if (branch && !hidden && line.kind === "open") {
      foldable.add(line.path);
      if (collapsed?.get(line.path) ?? (line.container.depth > maxLevel)) hidden = line;
    }
    if (hidden) {
      if (line.kind === "close" && line.path === hidden.path) {
        const folded = foldedSearchLine(hidden, line);
        visible.push(folded);
        if (hits.has(hidden)) {
          hits.set(folded, hits.get(hidden));
          hits.delete(hidden);
        }
        hidden = null;
      }
    } else if (branch || found || (contextPaths.has(line.path) && (line.kind === "open" || line.kind === "close"))) {
      visible.push(line);
    }
    if (line.kind === "close" && line.path === branch) branch = null;
  }
  return { lines: visible, matchCount: hits.size, hits, foldable };
}

export function previewLines(model, query, { theme, config, ...options }) {
  const result = filterTreeLines(model.lines, query, options);
  if (result.lines === model.lines) return { ...result, visibleDepth: model.visibleDepth };
  if (!result.lines.length) return { ...result, visibleDepth: null };

  const visibleDepth = displayedDepth(result.lines);
  if (visibleDepth === model.visibleDepth) return { ...result, visibleDepth };

  // Hits are keyed by row identity. Keep hidden matches for next/previous navigation.
  const lines = result.lines.map(line => {
    const copy = { ...line };
    if (result.hits.has(line)) {
      result.hits.set(copy, result.hits.get(line));
      result.hits.delete(line);
    }
    return copy;
  });
  paintLevels(lines, visibleDepth, theme, config);
  return { ...result, lines, visibleDepth };
}

export const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

// fullModel always has colors ready for the viewer's instant colored/raw
// switch. Raw exports need an explicitly neutral model instead of a CSS fade.
export function exportSnapshot(kind, { tree, fullModel, graphic, theme, config }) {
  if (graphic && (kind === "png" || kind === "html")) {
    return { mode: "graphic", tree, model: fullModel, theme, syntax: { ...config.syntax[theme] } };
  }
  if (kind === "json") return { mode: "json", model: fullModel, theme };
  const colored = config.hierarchicalColors;
  const model = !graphic && colored ? fullModel : formatTree(tree, theme, { config, keyOrder: fullModel.keyOrder });
  return { mode: colored ? "colored" : "raw", model, theme };
}

// Count formatted JSON lines, independently of grid rows or interactive folds.
export function exportFooter(model, theme) {
  const colors = brandColors[theme === "dark" ? "dark" : "light"];
  const count = model.lines.length;
  const lines = `${count.toLocaleString(language)} ${t(count === 1 ? "line" : "lines")}`;
  const levels = `${model.depth} ${t(model.depth === 1 ? "level" : "levels")}`;
  return {
    // Indented lines in an 18px square, shared by SVG and the 2× canvas.
    logo: [
      { x: 0, y: 1, width: 12, color: colors[0] },
      { x: 4, y: 5.5, width: 14, color: colors[1] },
      { x: 7, y: 10, width: 8, color: colors[2] },
      { x: 0, y: 14.5, width: 8, color: colors[3] },
    ],
    url: "https://jsonpastel.net/",
    summary: `${lines} · ${levels}`,
    ink: theme === "dark" ? "#f1f0f4" : "#242731",
    muted: theme === "dark" ? "#93969f" : "#697080",
  };
}

export function standaloneHtml(model, theme, { styles, content, script }) {
  const footer = exportFooter(model, theme);
  const logo = footer.logo.map(({ x, y, width, color }) =>
    `<rect x="${x}" y="${y}" width="${width}" height="3" rx="1.5" fill="${color}"/>`).join("");
  return `<!doctype html>
<html lang="${language}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="${theme}"><title>JSON pastel — Export</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(faviconSvg())}">
<style>
body { margin:0; padding:32px 32px 0; min-width:min-content; background:${surfaceColor(theme)}; }
footer { display:flex; align-items:baseline; justify-content:space-between; gap:16px; padding-block:22px; white-space:nowrap; color:${footer.muted}; font:11px/20px "Segoe UI",sans-serif; }
footer a { display:inline-flex; align-items:center; gap:8px; color:${footer.ink}; font-size:18px; letter-spacing:-.7px; text-decoration:none; }
footer b { color:${footer.logo[0].color}; }
footer a:is(:hover,:focus-visible) { text-decoration:underline; text-underline-offset:3px; }
@media (max-width:480px) { body { padding:16px 16px 0; } }
${styles}
</style></head>
<body>${content}
<footer><a href="${footer.url}" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" aria-hidden="true">${logo}</svg><span><strong>json</strong> pastel<b>.</b></span></a><span>${footer.summary}</span></footer>
<script>${script}</script></body></html>`;
}

export function richHtml(model, theme = "dark", standalone = true, collapsed = new Map()) {
  const background = surfaceColor(theme);
  const interactive = standalone;
  const foldedPaths = collapsed instanceof Map
    ? [...collapsed].filter(([path, folded]) => folded && path !== "0").map(([path]) => path)
    : [];
  const closingSuffixes = new Map(model.lines
    .filter((line) => line.kind === "close")
    .map((line) => [line.path, line.tokens.at(-1)?.text === "," ? line.tokens.at(-1) : null]));
  const content = model.lines.map((line) => {
    const indentation = line.indents.map((indent) => `<span style="display:block;flex:0 0 auto;${interactive ? "" : `background-color:${indent.background};`}white-space:pre;">${indent.text}</span>`).join("");
    const renderTokens = (tokens) => tokens.map((token) => `<span style="color:${token.color};">${escapeHtml(token.text)}</span>`).join("");
    const text = renderTokens(line.tokens);
    // Clipboard consumers often strip positioning and scripts. Keep the existing
    // in-flow colored rows there; standalone exports retain the complete effects.
    const fallback = interactive ? "" : `background-color:${line.background};${line.roundTop ? `border-top-left-radius:${model.cornerRadius}px;` : ""}${line.roundBottom ? `border-bottom-left-radius:${model.cornerRadius}px;` : ""}`;
    const container = interactive && line.path !== "0" && line.container;
    const foldControl = interactive
      ? container
        ? `<button class="fold-toggle" type="button" data-collapse-path="${escapeHtml(container.path)}" data-label-expanded="${escapeHtml(foldLabel("Collapse", container))}" data-label-collapsed="${escapeHtml(foldLabel("Expand", container))}" aria-expanded="true" aria-label="${escapeHtml(foldLabel("Collapse", container))}" title="${escapeHtml(foldLabel("Collapse", container))}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m4 2 4 4-4 4"/></svg></button>`
        : '<span class="fold-spacer" aria-hidden="true"></span>'
      : "";
    const alternateTokens = container
      ? [
        ...line.tokens.map((token) => token.type === "punctuation" && (token.text === "{" || token.text === "[")
          ? { ...token, text: `${token.text} … ${token.text === "{" ? "}" : "]"}` }
          : token),
        ...(closingSuffixes.get(line.path) ? [closingSuffixes.get(line.path)] : []),
      ]
      : null;
    const code = container
      ? `<span class="expanded-content">${text}</span><span class="folded-content" hidden>${renderTokens(alternateTokens)}</span>`
      : text;
    const rowAttributes = interactive
      ? ` class="json-row" data-path="${escapeHtml(line.path)}" data-kind="${escapeHtml(line.kind)}"`
      : "";
    const rightPadding = interactive ? `calc(18px + ${line.indents.length * model.indent}ch)` : "18px";
    const surface = `<span class="line-surface" style="display:block;flex:1;white-space:pre;padding:0 ${rightPadding} 0 4px;${fallback}">${code}</span>`;
    const lineCode = interactive
      ? `<span class="line-code" style="display:flex;flex:1;white-space:pre;">${indentation}${surface}</span>`
      : `${indentation}${surface}`;
    return `<span${rowAttributes} style="position:relative;display:flex;min-height:${model.lineHeight}px;white-space:pre;${interactive ? "" : `background-color:${line.underlay};`}">${foldControl}${lineCode}</span>`;
  }).join("");
  const settings = { lineHeight: model.lineHeight, indent: model.indent, cornerRadius: model.cornerRadius,
    roundedLines: model.roundedLines, levelShadows: model.levelShadows, radialGradients: model.radialGradients,
    shadowIntensity: model.shadowIntensity, gradientIntensity: model.gradientIntensity, shadowBlur: model.shadowBlur };
  const paintLines = model.lines.map(line => ({ depth: line.indents.length, path: line.path,
    background: line.background, gradientEnd: line.gradientEnd, colored: line.colored, shadowed: line.shadowed }));
  const backgrounds = interactive ? `<span class="surface-layer" aria-hidden="true" style="${surfaceLayerStyle(20, model.shadowBlur)}">${surfaceMarkup(buildSurfaces(paintLines), settings)}</span>` : "";
  const fragment = `<pre style="margin:0;padding:${standalone ? "0" : "24px"};background-color:${background};font-family:Consolas,'Liberation Mono',monospace;font-size:${model.fontSize}px;line-height:${model.lineHeight}px;white-space:pre;width:max-content;min-width:100%;box-sizing:border-box;"><span style="display:block;position:relative;isolation:isolate;">${backgrounds}${content}</span></pre>`;
  if (!standalone) return fragment;
  const collapseScript = `
const collapsedPaths = new Set(${JSON.stringify(foldedPaths)});
const rows = [...document.querySelectorAll('.json-row')];
const paintLines = ${JSON.stringify(paintLines)};
const paintSettings = ${JSON.stringify(settings)};
${buildSurfaces.toString()}
${blockGradient.toString()}
${surfaceMarkup.toString()}
function renderFolds() {
  for (const row of rows) {
    const path = row.dataset.path;
    let separator = path.lastIndexOf('.');
    let hiddenByAncestor = false;
    while (separator !== -1) {
      if (collapsedPaths.has(path.slice(0, separator))) {
        hiddenByAncestor = true;
        break;
      }
      separator = path.lastIndexOf('.', separator - 1);
    }
    const hiddenClose = row.dataset.kind === 'close' && collapsedPaths.has(path);
    row.hidden = hiddenByAncestor || hiddenClose;
  }
  for (const button of document.querySelectorAll('.fold-toggle')) {
    const expanded = !collapsedPaths.has(button.dataset.collapsePath);
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', expanded ? button.dataset.labelExpanded : button.dataset.labelCollapsed);
    button.title = expanded ? button.dataset.labelExpanded : button.dataset.labelCollapsed;
    const row = button.closest('.json-row');
    row.querySelector('.expanded-content').hidden = !expanded;
    row.querySelector('.folded-content').hidden = expanded;
  }
  document.querySelector('.surface-layer').innerHTML = surfaceMarkup(buildSurfaces(paintLines.filter((_, index) => !rows[index].hidden)), paintSettings);
}
for (const button of document.querySelectorAll('.fold-toggle')) {
  button.addEventListener('click', () => {
    const path = button.dataset.collapsePath;
    if (collapsedPaths.has(path)) collapsedPaths.delete(path);
    else collapsedPaths.add(path);
    renderFolds();
  });
}
renderFolds();`;
  const styles = `
.json-row[hidden], .folded-content[hidden], .expanded-content[hidden] { display:none !important; }
.fold-toggle,.fold-spacer { display:inline-flex; flex:0 0 20px; width:20px; height:${model.lineHeight}px; align-items:center; justify-content:center; box-sizing:border-box; margin:0; padding:0; border:0; background:transparent; color:#858b95; }
.fold-toggle { cursor:pointer; }
.fold-toggle:hover { color:inherit; }
.fold-toggle:focus-visible { outline:2px solid currentColor; outline-offset:-2px; }
.fold-toggle svg { width:12px; height:12px; fill:none; stroke:currentColor; stroke-width:1.5; transition:transform 100ms ease; }
.fold-toggle[aria-expanded="true"] svg { transform:rotate(90deg); }`;
  return standaloneHtml(model, theme, { styles, content: fragment, script: collapseScript });
}

function foldLabel(action, container) {
  const count = container.count;
  return `${t(action)} ${container.label} - ${count} ${t(count === 1 ? "item" : "items")}`;
}
