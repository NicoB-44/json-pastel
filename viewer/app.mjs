import { language, t, localizedUrl, setupLanguage } from "./language.mjs";
import { EXAMPLE_JSON } from "./example.mjs";
import { EXAMPLE_JSON as EXAMPLE_JSON_FR } from "./example.fr.mjs";
import { createFileLoader } from "./file-input.mjs";
import { pngBlob } from "./png-export.mjs";
import { JsonError, parseJson, formatTree, formatCopyTarget, nodeAtPath, previewLines, expansionSteps, exportSnapshot, richHtml, randomPalette, neutralTextBackground } from "./engine.mjs";
import { freshConfig, normalizeHex, parsePalette, movePaletteColor, validateConfig, encodeConfig, decodeConfig } from "./config.mjs";
import { configurationUrl, configInputCode } from "./config-storage.mjs";
import { applyInterfacePalette } from "./accent.mjs";
import { paintPalette } from "./brush.mjs";
import { buildSurfaces, surfaceMarkup, surfaceLayerStyle, withSearchContrast } from "./surfaces.mjs";
import { bindFoldActions, createFoldMotion, linkFoldSpace } from "./fold-motion.mjs";
import { blockCount, createGraphicLabels, graphicShadow, paintGraphicBlock, renderGraphic } from "./graphic.mjs";
import { graphicHtml } from "./graphic-export.mjs";
import { createColorPicker } from "./color-picker.mjs";
import { bindScrollbars } from "./scrollbars.mjs";
import { bindSourceLines, formatSource, lineNumberWidth } from "./source.mjs";
import { createBreadcrumb } from "./breadcrumb.mjs";

const $ = (id) => document.getElementById(id);
const input = $("json-input");
const welcome = $("welcome");
const sourceArea = document.querySelector(".source-area");
const previewFrame = document.querySelector(".preview-frame");
const fileDrop = $("file-drop");
const filePicker = $("file-picker");
const preview = $("preview");
const replacePreview = createFoldMotion(preview);
const graphicLabels = createGraphicLabels(preview, document.querySelector(".topbar"));
const modes = document.querySelector(".preview-modes");
const keySort = $("key-sort");
let keyOrder = "source";
let graphic = modes.querySelector('[value="graphic"]').checked;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const colorPicker = createColorPicker();
const lineSearch = $("line-search");
const themeButtons = document.querySelectorAll(".theme-toggle");
const sourceFormat = $("source-format");
const fullscreenToggle = $("workspace-fullscreen");
const exportToggle = $("export-toggle");
const exportControl = document.querySelector(".export-control");
const topbarTools = document.querySelector(".topbar-tools");
const previewActions = document.querySelector(".preview-actions");
const menu = $("export-menu");
const maxLevelInput = $("max-level");
const mobileLayout = window.matchMedia("(max-width: 700px)");
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const refreshSourceScroll = bindScrollbars(input);
const sourceLines = bindSourceLines(input, $("error-message"), goToError);
bindScrollbars($("settings"));
bindScrollbars($("preview-scroll"));
input.addEventListener("input", refreshSourceScroll);
let config = freshConfig();
let themeMode = "dark";
let theme = "dark";
let emptySource = true;
let tree = null;
const breadcrumb = createBreadcrumb(preview, $("json-breadcrumb"), () => tree, () => t("root"));
let model = null;
let fullModel = null;
// UI levels start at 1. The formatter uses zero-based container depths.
let maxLevel = null;
let depthSteps = { minus: null, plus: null };
let collapsed = new Map();
let searchFolds = new Map();
const searchRows = new Map();
let searchMatches = [];
let searchIndex = -1;
let searchDepth = null;
let previousQuery = "";
const copyFeedbackTimers = new WeakMap();
let toastTimer;
let formatTimer;
let configStorage;
let siteUrl;
let onPaletteChange;
let activeSettingsCode;
let sourceHidden = true;
let sidebarMode = "source";
const sidebarScroll = { source: 0, settings: 0 };
let paletteDrag = null;
let paletteTouch = null;
let workspaceFullscreen = false;
let fullscreenSourceHidden = true;
let pageScroll = { left: 0, top: 0 };
let tabLeavesInput = false;
const fileLoader = createFileLoader({
  onLoad(text) {
    finishTour();
    loadDocument(text);
  },
  onError(error) { notify(t("Could not read the file: {message}", { message: t(error.message) }), true); },
});

function notify(message, error = false) {
  const toast = $("toast");
  clearTimeout(toastTimer);
  toast.textContent = t(message);
  toast.classList.toggle("error", error);
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, error ? 6500 : 3200);
}

function setStatus(message, kind = "") {
  const status = $("format-status");
  status.className = kind;
  const dot = document.createElement("span");
  dot.className = "status-dot";
  status.replaceChildren(dot, document.createTextNode(t(message)));
}

function updateAvailability(view = null) {
  const available = view !== null;
  lineSearch.disabled = $("search-toggle").disabled = !available;
  for (const radio of modes.querySelectorAll("input")) radio.disabled = !available && !showingSample();
  keySort.disabled = !available && !showingSample();
  exportToggle.disabled = !available;
  $("copy-json").disabled = !available;
  menu.querySelectorAll("button").forEach((button) => { button.disabled = !available; });
  maxLevelInput.value = view?.visibleDepth ?? "";
  $("depth-icon").dataset.level = Math.min(3, view?.visibleDepth ?? 1);
  sourceFormat.disabled = !available;
  if (!available) updateFormatButton();
  depthSteps = available ? expansionSteps(view, view.visibleDepth, fullModel.depth)
    : { minus: null, plus: null };
  $("depth-minus").disabled = depthSteps.minus === null;
  $("depth-plus").disabled = depthSteps.plus === null;
  maxLevelInput.disabled = depthSteps.minus === null && depthSteps.plus === null;
  if (!available && activePress?.button.disabled) cancelPress();
}

function setButtonLabel(button, label) {
  button.title = label;
  button.setAttribute("aria-label", label);
}

function setButtonVariant(button, label, alternate) {
  setButtonLabel(button, label);
  const [defaultIcon, alternateIcon] = button.querySelectorAll("svg");
  defaultIcon.toggleAttribute("hidden", alternate);
  alternateIcon.toggleAttribute("hidden", !alternate);
}

function updateSearchControl() {
  const hasQuery = lineSearch.value.length > 0;
  setButtonVariant($("search-toggle"), t(hasQuery ? "Clear search" : "Focus search"), hasQuery);
}

function foldControls(row, line, node) {
  const { expanded, count, label } = line.container;
  const summary = blockCount(node.type, count);
  const title = `${t(expanded ? "Collapse" : "Expand")} ${label || t("empty key")} — ${summary}`;
  row.classList.add("foldable");
  function control(className, text) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `fold-control ${className}`;
    button.setAttribute("aria-expanded", String(expanded));
    setButtonLabel(button, title);
    if (text) {
      button.dataset.expandPath = line.path;
      button.textContent = text;
    }
    return button;
  }
  const toggle = control("fold-toggle");
  toggle.dataset.collapsePath = line.path;
  toggle.innerHTML = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 2 4 4-4 4"/></svg>';
  return {
    toggle,
    count: expanded ? null : control("fold-count", summary),
    ellipsis: expanded || graphic ? null : control("fold-ellipsis", "…"),
  };
}

const copyIcon = () => $("copy-json").firstElementChild.cloneNode(true);
$("copy-config").prepend(copyIcon());
$("copy-config-footer").append(copyIcon());
$("copy-palette").append(copyIcon());

function copyButton(line, node) {
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "branch-copy";
  copy.dataset.copyPath = line.path;
  const label = t(node.type === "array" ? "Copy this array" : node.type === "object" ? "Copy this object"
    : line.tokens.some(token => token.type === "key") ? "Copy this property" : "Copy this value");
  setButtonLabel(copy, label);
  copy.append(copyIcon());
  return copy;
}

function highlightText(element, ranges) {
  if (!ranges?.length) return;
  const text = element.textContent;
  const content = document.createDocumentFragment();
  let offset = 0;
  for (const [start, end] of ranges) {
    if (start > offset) content.append(text.slice(offset, start));
    const mark = document.createElement("mark");
    mark.textContent = text.slice(start, end);
    content.append(mark);
    offset = end;
  }
  if (offset < text.length) content.append(text.slice(offset));
  element.replaceChildren(content);
}

function renderPreviewLines(options) {
  drawPreview({ tree, model, fullModel }, options);
}

function drawPreview({ tree, model, fullModel, sample = false }, { animateFolds = false, globalFold = false, animateSearch = false } = {}) {
  const previousMatches = new Set([...preview.querySelectorAll(".search-match")].map(row => row.dataset.lineId));
  searchRows.clear();
  breadcrumb.reset();
  graphicLabels.reset();
  if (!tree || !model || !fullModel) {
    replacePreview(document.createDocumentFragment(), [], config);
    searchMatches = [];
    searchIndex = -1;
    $("search-count").firstElementChild.textContent = "";
    delete $("search-count").dataset.total;
    $("search-navigation").hidden = true;
    $("search-empty").hidden = true;
    return;
  }
  const query = sample ? "" : lineSearch.value.trim();
  const searching = query.length > 0;
  if (query !== previousQuery) {
    if (activePress?.button.closest(".depth-control")) cancelPress();
    previousQuery = query;
    searchIndex = -1;
    searchFolds.clear();
    searchDepth = null;
  }
  if (!sample) maxLevelInput.max = String(fullModel.depth);
  maxLevelInput.setCustomValidity("");
  maxLevelInput.removeAttribute("aria-invalid");
  const result = previewLines(searching ? fullModel : model, query, {
    theme, config, graphic, collapsed: searchFolds, maxLevel: (searchDepth ?? Infinity) - 1,
  });
  updateAvailability(sample ? null : result);
  const { lines, matchCount, hits, foldable } = withSearchContrast(result, theme);
  const currentLine = searchMatches[searchIndex];
  // Follow display order, but keep the same hit selected when its line moves.
  searchMatches = [...hits.keys()].sort((a, b) => a.lineNumber - b.lineNumber);
  searchIndex = currentLine == null ? -1 : searchMatches.findIndex(line =>
    line.path === currentLine.path && (line.kind === "close") === (currentLine.kind === "close"));
  const controlsFor = (row, line, node) => !sample && line.container && line.path !== "0" && (!searching || foldable.has(line.path))
    ? foldControls(row, line, node) : null;
  function searchMarker(row, host, line) {
    if (graphic && !searching && !previousMatches.size) return;
    row.dataset.lineId = `${line.path}:${line.kind === "close" ? "close" : "body"}`;
    const matched = hits.has(line);
    if (matched) searchRows.set(line.lineNumber, row);
    const previous = previousMatches.has(row.dataset.lineId);
    row.classList.toggle("search-match", matched);
    const leaving = !matched && previous && !reducedMotion.matches;
    if (!matched && !leaving) return;
    const marker = document.createElement("span");
    marker.className = "search-marker";
    if (previous) marker.classList.add(leaving ? "marker-out" : "marker-retained");
    marker.setAttribute("aria-hidden", "true");
    host.append(marker);
    if (leaving) {
      row.classList.add("search-leaving");
      marker.addEventListener("animationend", () => {
        row.classList.remove("search-leaving");
        marker.remove();
      }, { once: true });
    }
  }
  $("empty-preview").hidden = true;
  $("search-empty").hidden = !searching || matchCount > 0;
  $("search-navigation").hidden = !searching;
  $("search-previous").hidden = $("search-next").hidden = matchCount < 2;
  $("search-count").dataset.total = `${matchCount.toLocaleString(language)} ${t(matchCount === 1 ? "result" : "results")}`;
  preview.style.setProperty("--surface-radius", `${model.roundedLines ? Math.min(model.cornerRadius, model.lineHeight / 2) : 0}px`);
  preview.closest(".preview-panel").style.setProperty("--system-color", config.syntax[theme].null);
  const motion = {
    graphic, order: fullModel.lines, search: animateSearch,
    animate: animateFolds || animateSearch, global: globalFold || animateSearch,
  };
  if (graphic) {
    const fragment = renderGraphic({
      tree, lines, model, syntax: config.syntax[theme], breadcrumb, labels: graphicLabels,
      controlsFor, hits, highlightText, searchMarker, copyButton: sample ? null : copyButton,
    });
    replacePreview(fragment, [], model, motion);
    updateSearchPosition();
    return;
  }
  const actionWidth = 20;
  const numberWidth = lineNumberWidth(fullModel.lines.length);
  const gutterWidth = 2 * actionWidth + numberWidth;
  preview.style.setProperty("--gutter-action-width", `${actionWidth}px`);
  preview.style.setProperty("--line-number-width", `${numberWidth}px`);
  preview.style.setProperty("--surface-gutter", `${gutterWidth}px`);
  preview.style.setProperty("--surface-neutral", neutralTextBackground(theme));
  preview.style.setProperty("--indent-width", `${model.indent}ch`);
  const fragment = document.createDocumentFragment();
  const backgrounds = document.createElement("div");
  backgrounds.className = "surface-layer";
  backgrounds.setAttribute("aria-hidden", "true");
  backgrounds.style.cssText = surfaceLayerStyle(gutterWidth, model.shadowBlur);
  backgrounds.innerHTML = surfaceMarkup(buildSurfaces(lines), model);
  fragment.append(backgrounds);
  const branches = [];
  lines.forEach((line) => {
    const row = document.createElement("div");
    row.className = "json-row";
    row.dataset.jsonPath = line.path;
    row.classList.toggle("collapsed", line.container !== null && !line.container.expanded);
    const number = document.createElement("span");
    number.className = "line-number";
    number.textContent = String(line.lineNumber);
    number.dataset.jsonPath = line.path;
    number.setAttribute("aria-hidden", "true");
    searchMarker(row, number, line);
    const gutter = document.createElement("span");
    gutter.className = "fold-gutter";
    const node = nodeAtPath(tree, line.path);
    const controls = controlsFor(row, line, node);
    if (controls) gutter.append(controls.toggle);
    // The opening and closing lines share a target. A primitive belongs to
    // its enclosing container. Context-only rows in a search have no toggle.
    const depth = line.indents.length;
    if (line.kind === "open") branches[depth] = controls ? row : null;
    const owner = controls ? row : branches[line.kind === "close" ? depth : depth - 1];
    const code = document.createElement("span");
    code.className = "line-code";
    line.indents.forEach((indent, level) => {
      const segment = document.createElement("span");
      segment.className = "indent";
      segment.textContent = indent.text;
      if (branches[level]) {
        linkFoldSpace(segment, branches[level]);
        segment.style.setProperty("--indent-offset", `${level * model.indent}ch`);
      }
      code.append(segment);
    });
    const surface = document.createElement("span");
    surface.className = "line-surface";
    surface.style.marginRight = `${depth * model.indent}ch`;
    linkFoldSpace(surface, owner);
    line.tokens.forEach((token) => {
      const span = document.createElement("span");
      span.textContent = token.text;
      highlightText(span, hits.get(line)?.get(token));
      if (token.type === "key") {
        span.className = "json-key";
        span.style.setProperty("--token-color", token.color);
        breadcrumb.registerKey(line.path, span);
      } else if (token.type !== "punctuation" || /^[{\[]/.test(token.text)) {
        span.className = "json-value";
        span.style.setProperty("--token-color", token.color);
        breadcrumb.registerValue(line.path, span);
      } else span.style.color = token.color;
      if (token.type !== "punctuation") {
        span.dataset.jsonPath = line.path;
      }
      if (controls?.ellipsis && token.type === "punctuation" && token.text.includes("…")) {
        const [open, close] = token.text.split("…");
        span.replaceChildren(open, controls.ellipsis, close);
      }
      surface.append(span);
    });
    if (controls?.count) surface.append(controls.count);
    code.append(surface);
    row.append(number, gutter, code);
    if (node && !sample) {
      row.classList.add("has-branch-copy");
      row.prepend(copyButton(line, node));
    }
    breadcrumb.registerRow(line, row);
    fragment.append(row);
  });
  replacePreview(fragment, lines, { ...model, gutterWidth }, motion);
  updateSearchPosition();
}

function showingSample() {
  return emptySource && !$("source-panel").inert && sidebarMode === "settings";
}

// Keep the sample out of the editor, search, shared folds, clipboard and exports.
function syncEmptyView() {
  const sample = showingSample();
  const inSource = !$("source-panel").inert && sidebarMode === "source";
  $("clear").disabled = emptySource && !input.value;
  welcome.hidden = !emptySource || sample;
  $("empty-preview").hidden = !emptySource || !inSource;
  preview.inert = sample;
  if (!emptySource) return;
  // Both entry points share one set of actions, labels and keyboard shortcuts.
  const host = inSource ? sourceArea : $("preview-scroll");
  if (welcome.parentElement !== host) host.append(welcome);
  $("write-json").hidden = inSource;
  if (sample) {
    const sampleTree = parseJson(language === "fr"
      ? '{"mission":"Aurore","équipage":[{"nom":"Luna","pilote":true},{"nom":"Orion","pilote":false}],"orbite":{"altitude":420,"cible":null}}'
      : '{"mission":"Aurora","crew":[{"name":"Luna","pilot":true},{"name":"Orion","pilot":false}],"orbit":{"altitude":420,"target":null}}');
    const sampleModel = formatTree(sampleTree, theme, { config: { ...config, hierarchicalColors: true }, graphic, keyOrder });
    drawPreview({ tree: sampleTree, model: sampleModel, fullModel: sampleModel, sample: true });
    setStatus("Settings preview · Sample data");
  } else {
    if (preview.hasChildNodes()) renderPreviewLines();
    updateAvailability();
    setStatus("Ready for your JSON");
  }
}

function render({ rebuildFullModel = true, animateFolds = false, globalFold = false } = {}) {
  preview.style.setProperty("--code-font-size", `${config.fontSize}px`);
  preview.style.setProperty("--code-line-height", `${config.lineHeight}px`);
  if (!tree) {
    updateColorControls();
    syncEmptyView();
    return;
  }
  // Keep the colored layer ready so toggling it never rebuilds the text or interrupts a fold.
  const previewConfig = { ...config, hierarchicalColors: true };
  if (rebuildFullModel || !fullModel) {
    fullModel = formatTree(tree, theme, { config: previewConfig, graphic, keyOrder });
    updateFormatButton();
  }
  // Clamp for display only, so a temporarily shallower edit preserves a manual limit.
  const visibleMaxLevel = Math.min(maxLevel ?? fullModel.depth, fullModel.depth);
  model = visibleMaxLevel === fullModel.depth && collapsed.size === 0
    ? fullModel
    : formatTree(tree, theme, { maxLevel: visibleMaxLevel - 1, collapsed, config: previewConfig, graphic, keyOrder });
  renderPreviewLines({ animateFolds, globalFold });
  $("depth-status").textContent = `${model.depth} ${t(model.depth === 1 ? "level" : "levels")}`;
  const lineCount = model.lines.length === fullModel.lines.length
    ? `${model.lines.length.toLocaleString(language)} ${t(fullModel.lines.length === 1 ? "line" : "lines")}`
    : `${model.lines.length.toLocaleString(language)} / ${fullModel.lines.length.toLocaleString(language)} ${t(fullModel.lines.length === 1 ? "line" : "lines")}`;
  setStatus(`${t("Valid JSON")} · ${lineCount}`, "valid");
  updateColorControls();
  updateConfigLink();
}

function updateSize(source) {
  const bytes = new TextEncoder().encode(source).length;
  $("input-size").textContent = bytes > 999 ? `${(bytes / 1000).toLocaleString(language, { maximumFractionDigits: 1 })} ${t("kB")}` : `${bytes} ${t(bytes === 1 ? "byte" : "bytes")}`;
}

function goToError(position) {
  setSidebarMode("source", { animate: false });
  setSourceHidden(false);
  // Focus at the final editor width so wrapping cannot scroll the caret out of view.
  for (const transition of $("workspace").getAnimations()) {
    if (transition.transitionProperty?.startsWith("grid-template-")) transition.finish();
  }
  input.setSelectionRange(position, position);
  input.focus();
  sourceLines.reveal();
  input.scrollIntoView({ block: "nearest" });
}

function showError(error) {
  const message = $("error-message");
  if (error instanceof JsonError) {
    sourceLines.mark(error);
    const jump = document.createElement("button");
    jump.type = "button";
    jump.title = t("Go to error");
    jump.setAttribute("aria-controls", input.id);
    jump.textContent = `${error.detail} — ${error.location}.`;
    jump.addEventListener("click", () => goToError(error.position));
    message.replaceChildren(jump);
  } else {
    message.textContent = t(error.message);
  }
  message.hidden = false;
}

function update({ loadedDocument = false, linesReady = false } = {}) {
  // A hold must never clear a different document loaded during the gesture.
  if (activePress?.button === $("clear")) cancelPress();
  refreshSourceScroll();
  clearTimeout(formatTimer);
  const source = input.value;
  if (!linesReady) sourceLines.reset(source);
  emptySource = source.trim().length === 0;
  if (emptySource || loadedDocument) {
    setKeyOrder("source");
    maxLevel = null;
    lineSearch.value = "";
    updateSearchControl();
  }
  updateSize(source);
  $("error-message").hidden = true;
  tree = null;
  model = null;
  fullModel = null;
  collapsed.clear();
  searchFolds.clear();
  searchDepth = null;
  updateColorControls();
  maxLevelInput.setCustomValidity("");
  maxLevelInput.removeAttribute("aria-invalid");
  preview.replaceChildren();
  renderPreviewLines();
  $("depth-status").textContent = "";
  updateAvailability();
  syncEmptyView();
  if (emptySource) return;
  try {
    tree = parseJson(source);
    render();
    if (loadedDocument && config.autoMinimize) showDocumentPreview();
  } catch (error) {
    tree = null;
    model = null;
    fullModel = null;
    preview.replaceChildren();
    renderPreviewLines();
    showError(error);
    updateAvailability();
    setStatus("Invalid JSON", "invalid");
    if (sidebarMode !== "source") setSidebarMode("source", { animate: false });
    if ($("source-panel").inert) setSourceHidden(false);
  }
  updateConfigLink();
}

function applyTheme() {
  theme = themeMode === "system" ? systemTheme.matches ? "dark" : "light" : themeMode;
  document.documentElement.dataset.theme = theme;
  const labels = {
    dark: "Dark theme. Click for light. Hold to follow the system theme.",
    light: "Light theme. Click for dark. Hold to follow the system theme.",
    system: theme === "dark" ? "System theme (dark). Click for light. Hold to follow the system theme." : "System theme (light). Click for dark. Hold to follow the system theme.",
  };
  const paths = {
    dark: '<path stroke-linejoin="round" d="M9.5 1.75a7.25 7.25 0 1 0 5.5 11.5 6.4 6.4 0 0 1-5.5-11.5Z"/>',
    light: '<circle cx="9" cy="9" r="3.5"/><path d="M9 1v2m0 12v2M1 9h2m12 0h2M3.5 3.5 5 5m8 8 1.5 1.5M3.5 14.5 5 13m8-8 1.5-1.5"/>',
    system: '<path stroke-linecap="round" d="M13 4.5h2A1.5 1.5 0 0 1 16.5 6v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 13v-1M10 14.5v2.25m-3 0h6"/><circle cx="6.5" cy="6.5" r="2.4" stroke-width="1.4"/><path stroke-width="1.4" stroke-linecap="round" d="M6.5 1v1.25m0 8.5V12M1 6.5h1.25m8.5 0H12M2.7 2.7l.8.8m6 6 .8.8M2.7 10.3l.8-.8m6-6 .8-.8"/>',
  };
  for (const button of themeButtons) {
    setButtonLabel(button, t(labels[themeMode]));
    button.querySelector("svg").innerHTML = paths[themeMode];
  }
  $("about-link").href = localizedUrl(new URL("./about.html", siteUrl)).href;
  $("about-link").hash = themeMode === "dark" ? "" : "theme=" + themeMode;
  $("settings-theme").value = themeMode;
  renderSyntaxEditor();
  render();
  updateConfigLink();
}

function currentConfig() {
  return { ...config, themeMode };
}

const configField = $("config-code");
const importButton = $("import-config");
const restoreButton = $("restore-config");
let previousValidCode;
let pendingConfig;

function editConfigCode(code) {
  if (configField.value !== code) configField.value = code;
  const changed = code !== configField.defaultValue;
  pendingConfig = null;
  if (changed) {
    try { pendingConfig = decodeConfig(code); }
    catch { /* Keep the last valid draft available for restoration. */ }
  }
  const invalid = changed && !pendingConfig;
  if (!invalid) previousValidCode = code;
  configField.setAttribute("aria-invalid", String(invalid));
  importButton.disabled = !pendingConfig;
  importButton.hidden = invalid;
  restoreButton.hidden = !invalid;
  $("copy-config").disabled = $("copy-config-footer").disabled = changed;
}

function importSettings() {
  if (!pendingConfig) return;
  previewFade.commit();
  loadConfiguration({ ...pendingConfig, hierarchicalColors: config.hierarchicalColors });
  saveSettings(true);
  notify("Settings imported.");
}

// Paste over the displayed code unless the user selected a specific part to edit.
configField.addEventListener("paste", () => {
  if (configField.selectionStart === configField.selectionEnd) configField.select();
});
configField.addEventListener("input", () => editConfigCode(configInputCode(configField.value)));
configField.addEventListener("keydown", event => {
  if (event.isComposing || !["Enter", "Escape"].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Escape") editConfigCode(configField.defaultValue);
  else importSettings();
});
importButton.addEventListener("click", importSettings);
restoreButton.addEventListener("click", () => editConfigCode(previousValidCode));

function shareUrl(code) {
  const url = localizedUrl(new URL(siteUrl));
  return configurationUrl(url, code, graphic, config.hierarchicalColors, $("link-fullscreen").checked);
}

function updateConfigLink() {
  const code = encodeConfig(currentConfig());
  // Rendering a fold or changing the view must not discard an unfinished edit.
  if (configField.defaultValue !== code) {
    configField.defaultValue = code;
    editConfigCode(code);
  }
  $("config-footer-url").textContent = shareUrl(code);
  return code;
}

// Only explicit edits adopt a shared configuration. Rendering, browsing and
// temporary settings used by the tour never write preferences.
function saveSettings(reset = false) {
  if (tourSnapshot) return;
  const code = updateConfigLink();
  if (!reset && code === activeSettingsCode) return;
  activeSettingsCode = code;
  configStorage?.write(currentConfig(), $("link-fullscreen").checked, reset);
}

function fieldError(id, message = "") {
  $(id).textContent = t(message);
  $(id).hidden = !message;
}

function updatePalettePreview() {
  applyInterfacePalette(document.documentElement.style, config.palette);
  onPaletteChange?.([...config.palette]);
  paintPalette($("hero-palette"), config.palette);
  // Keep the picker anchor mounted while its color changes.
  const swatches = $("palette-preview").children;
  config.palette.forEach((color, index) => {
    swatches[index].style.backgroundColor = color;
    swatches[index].title = color;
  });
  $("palette-card").setAttribute("aria-description", t("Palette: {colors}", { colors: config.palette.join(", ") }));
  $("palette-caption").textContent = t(config.palette.length === 1 ? "{n} color. Endless shades." : "{n} colors. Endless shades.", { n: config.palette.length });
  $("palette-hex").value = config.palette.join(", ");
  $("palette-hex").removeAttribute("aria-invalid");
  $("add-color").disabled = config.palette.length >= 24;
}

function paletteButton(index) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.paletteColor = String(index);
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "color-picker");
  button.setAttribute("aria-label", t("Edit color {n}", { n: index + 1 }));
  if (index === 0) button.setAttribute("aria-describedby", "palette-accent-help");
  return button;
}

function renderPaletteEditor() {
  colorPicker.close();
  clearPaletteDrag();
  paletteTouch = null;
  $("palette-preview").replaceChildren(...config.palette.map((_, index) => paletteButton(index)));
  const items = config.palette.map((color, index) => {
    const item = document.createElement("div");
    item.className = "palette-item";
    item.setAttribute("role", "listitem");
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "palette-drag-handle";
    handle.draggable = config.palette.length > 1;
    handle.disabled = config.palette.length === 1;
    handle.dataset.paletteDrag = String(index);
    handle.setAttribute("aria-label", t("Move color {n} ({color})", { n: index + 1, color }));
    handle.setAttribute("aria-describedby", "palette-reorder-help");
    handle.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight Home End");
    handle.title = t("Drag to move. Use the left and right arrow keys on the keyboard.");
    handle.innerHTML = '<svg viewBox="0 0 12 18" fill="currentColor" aria-hidden="true"><circle cx="4" cy="4" r="1"/><circle cx="8" cy="4" r="1"/><circle cx="4" cy="9" r="1"/><circle cx="8" cy="9" r="1"/><circle cx="4" cy="14" r="1"/><circle cx="8" cy="14" r="1"/></svg>';
    const picker = paletteButton(index);
    picker.className = "color-swatch";
    picker.style.setProperty("--swatch-color", color);
    const hex = document.createElement("input");
    hex.type = "text";
    hex.value = color;
    hex.className = "color-hex";
    hex.dataset.paletteHex = String(index);
    hex.setAttribute("aria-label", t("HEX value for color {n}", { n: index + 1 }));
    if (index === 0) hex.setAttribute("aria-describedby", "palette-accent-help");
    hex.spellcheck = false;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-color";
    remove.textContent = "×";
    remove.dataset.removeColor = String(index);
    remove.setAttribute("aria-label", t("Remove color {n}", { n: index + 1 }));
    remove.disabled = config.palette.length === 1;
    item.append(handle, picker, hex, remove);
    return item;
  });
  const addItem = document.createElement("div");
  addItem.className = "palette-add-item";
  addItem.setAttribute("role", "listitem");
  const addButton = document.createElement("button");
  addButton.id = "add-color";
  addButton.type = "button";
  addButton.className = "palette-add";
  addButton.textContent = "+";
  addButton.setAttribute("aria-label", t("Add a color"));
  addButton.title = t("Add a color");
  addButton.disabled = config.palette.length >= 24;
  addItem.append(addButton);
  $("palette-editor").replaceChildren(...items, addItem);
  const insertion = document.createElement("span");
  insertion.id = "palette-insertion";
  insertion.className = "palette-insertion";
  insertion.setAttribute("aria-hidden", "true");
  insertion.hidden = true;
  $("palette-editor").append(insertion);
  updatePalettePreview();
}

function clearPaletteDrag() {
  paletteDrag = null;
  $("palette-editor").classList.remove("is-dragging");
  $("palette-editor").querySelectorAll(".dragging").forEach((item) => item.classList.remove("dragging"));
  const insertion = $("palette-insertion");
  if (insertion) insertion.hidden = true;
}

function beginPaletteDrag(from) {
  clearPaletteDrag();
  paletteDrag = { from, slot: null };
  $("palette-editor").classList.add("is-dragging");
  $("palette-editor").querySelector(`[data-palette-drag="${from}"]`).closest(".palette-item").classList.add("dragging");
}

function showPaletteInsertion(clientX, clientY) {
  if (!paletteDrag) return;
  const editor = $("palette-editor").getBoundingClientRect();
  const insertion = $("palette-insertion");
  if (clientX < editor.left || clientX > editor.right || clientY < editor.top || clientY > editor.bottom) {
    paletteDrag.slot = null;
    insertion.hidden = true;
    return;
  }
  const items = [...$("palette-editor").querySelectorAll(".palette-item, .palette-add-item")]
    .map((element, index) => ({
      index: element.classList.contains("palette-add-item") ? config.palette.length : index,
      add: element.classList.contains("palette-add-item"),
      rect: element.getBoundingClientRect(),
    }));
  const closest = items.reduce((best, item) => {
    const distance = Math.max(item.rect.top - clientY, 0, clientY - item.rect.bottom);
    return distance < best.distance ? { ...item, distance } : best;
  }, { distance: Infinity });
  const row = items.filter((item) => Math.abs(item.rect.top - closest.rect.top) < 2);
  const before = row.find((item) => clientX < item.rect.left + item.rect.width / 2);
  const anchor = before ?? row.at(-1);
  paletteDrag.slot = anchor.add ? config.palette.length : before ? anchor.index : anchor.index + 1;
  const left = (before ? anchor.rect.left - 4 : anchor.rect.right + 4) - editor.left;
  insertion.style.left = `${Math.max(0, Math.min(editor.width - 3, left))}px`;
  insertion.style.top = `${anchor.rect.top - editor.top}px`;
  insertion.style.height = `${anchor.rect.height}px`;
  insertion.hidden = false;
}

function commitPaletteMove(from, slot) {
  const moved = movePaletteColor(config.palette, from, slot);
  if (moved.index === from) return;
  config.palette = moved.palette;
  fieldError("palette-error");
  renderPaletteEditor();
  settingsChanged();
  $("palette-editor").querySelector(`[data-palette-drag="${moved.index}"]`).focus({ preventScroll: true });
  notify(t("Color {color} moved to position {n}.", { color: config.palette[moved.index], n: moved.index + 1 }));
}

function finishPaletteDrag() {
  const drag = paletteDrag;
  clearPaletteDrag();
  if (drag?.slot !== null && drag?.slot !== undefined) commitPaletteMove(drag.from, drag.slot);
}

function renderSyntaxEditor() {
  colorPicker.close();
  const labels = { key: "Keys", string: "Strings", number: "Numbers", boolean: "Booleans", null: "Null", punctuation: "Punctuation" };
  $("syntax-theme-label").textContent = t(theme === "dark" ? "Dark theme" : "Light theme");
  $("syntax-editor").replaceChildren(...Object.entries(config.syntax[theme]).map(([type, color]) => {
    const label = document.createElement("div");
    label.className = "syntax-color";
    const picker = document.createElement("button");
    picker.type = "button";
    picker.className = "color-swatch";
    picker.style.setProperty("--swatch-color", color);
    picker.setAttribute("aria-haspopup", "dialog");
    picker.setAttribute("aria-expanded", "false");
    picker.setAttribute("aria-controls", "color-picker");
    picker.dataset.syntaxType = type;
    picker.setAttribute("aria-label", t("Syntax color: {type}", { type: t(labels[type]) }));
    const text = document.createElement("span");
    text.textContent = t(labels[type]);
    label.append(picker, text);
    return label;
  }));
}

let activeHelp = null;
let helpCloseTimer;

function closeHelp() {
  clearTimeout(helpCloseTimer);
  if (!activeHelp) return;
  if (activeHelp.tip.matches(":popover-open")) activeHelp.tip.hidePopover();
  activeHelp.tip.hidden = true;
  activeHelp.button.setAttribute("aria-expanded", "false");
  activeHelp = null;
}

function positionHelp() {
  if (!activeHelp) return;
  const { button, tip } = activeHelp;
  const box = button.getBoundingClientRect();
  const margin = 12;
  const ceiling = document.querySelector(".topbar").getBoundingClientRect().bottom;
  const settingsBounds = $("settings").getBoundingClientRect();
  if (!box.width || box.bottom <= Math.max(ceiling, settingsBounds.top) || box.top >= Math.min(innerHeight, settingsBounds.bottom)) return closeHelp();
  const below = innerHeight - box.bottom - margin;
  const above = box.top - ceiling - margin;
  const flip = tip.scrollHeight + 2 > below && above > below;
  tip.style.maxHeight = `${Math.max(0, flip ? above : below)}px`;
  tip.style.top = `${flip ? box.top - tip.offsetHeight : box.bottom}px`;
  const left = Math.min(box.left - 8, document.documentElement.clientWidth - tip.offsetWidth - margin);
  tip.style.left = `${Math.max(margin, left)}px`;
  tip.tabIndex = tip.scrollHeight > tip.clientHeight ? 0 : -1;
}

function showHelp(button, pinned = false) {
  clearTimeout(helpCloseTimer);
  if (activeHelp?.button === button) {
    if (pinned) activeHelp.pinned = true;
    return;
  }
  closeHelp();
  const tip = $(button.getAttribute("aria-describedby"));
  activeHelp = { button, tip, pinned };
  button.setAttribute("aria-expanded", "true");
  tip.hidden = false;
  tip.showPopover?.();
  tip.scrollTop = 0;
  positionHelp();
}

for (const button of document.querySelectorAll(".help-trigger")) {
  const tip = $(button.getAttribute("aria-describedby"));
  tip.setAttribute("popover", "manual");
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("pointerenter", event => {
    if (event.pointerType === "mouse" && !activeHelp?.pinned) showHelp(button);
  });
  button.addEventListener("focus", () => {
    if (!button.matches(":focus-visible")) return;
    const box = button.getBoundingClientRect();
    if (box.top < document.querySelector(".topbar").getBoundingClientRect().bottom || box.bottom > innerHeight) {
      button.scrollIntoView({ block: "center", behavior: "instant" });
    }
    showHelp(button);
  });
  button.addEventListener("click", () => {
    if (activeHelp?.button === button && activeHelp.pinned) closeHelp();
    else showHelp(button, true);
  });
  tip.addEventListener("pointerenter", () => clearTimeout(helpCloseTimer));
  for (const element of [button, tip]) {
    element.addEventListener("pointerleave", () => {
      if (activeHelp?.button !== button || activeHelp.pinned || button.matches(":focus-visible")) return;
      helpCloseTimer = setTimeout(closeHelp, 120);
    });
    element.addEventListener("focusout", event => {
      if (activeHelp?.button === button && !button.parentElement.contains(event.relatedTarget)) closeHelp();
    });
  }
}
document.addEventListener("pointerdown", event => {
  if (activeHelp && !activeHelp.button.parentElement.contains(event.target)) closeHelp();
});
window.addEventListener("resize", positionHelp);
window.addEventListener("scroll", positionHelp, { passive: true });
$("settings").addEventListener("scroll", positionHelp, { passive: true });

function renderSettings() {
  renderPaletteEditor();
  document.querySelector(`input[name="palette-mode"][value="${config.paletteMode}"]`).checked = true;
  document.querySelectorAll("[data-config-number]").forEach((field) => {
    const key = field.dataset.configNumber;
    field.value = String(key === "cornerRadius" && !config.roundedLines ? 0 : config[key]);
    field.removeAttribute("aria-invalid");
  });
  updateIntensityRanges();
  $("auto-minimize").checked = config.autoMinimize;
  $("level-shadows").checked = config.levelShadows;
  $("radial-gradients").checked = config.radialGradients;
  updateEffectControls();
  $("settings-theme").value = themeMode;
  renderSyntaxEditor();
  updateColorControls();
  document.querySelectorAll(".settings-grid [aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
  for (const id of ["palette-error", "intensity-error", "display-error", "effects-error", "config-error"]) fieldError(id);
}

function updateEffectControls() {
  for (const [key, toggle] of [["shadowIntensity", "levelShadows"], ["shadowBlur", "levelShadows"], ["gradientIntensity", "radialGradients"]]) {
    const number = $(key);
    const range = document.querySelector(`[data-effect-range="${key}"]`);
    number.value = range.value = String(config[key]);
    number.disabled = range.disabled = !config[toggle];
    number.removeAttribute("aria-invalid");
    const fill = (config[key] - Number(range.min)) / (Number(range.max) - Number(range.min)) * 100;
    range.style.setProperty("--effect-fill", `${fill}%`);
    range.setAttribute("aria-valuetext", `${config[key]} ${key === "shadowBlur" ? "px" : "%"}`);
  }
  fieldError("effects-error");
}

function updateIntensityRanges() {
  document.querySelectorAll("[data-intensity-range]").forEach((range) => {
    const key = range.dataset.intensityRange;
    const enabled = config[`${key}Enabled`];
    $(`${key}-enabled`).checked = enabled;
    range.setAttribute("aria-disabled", String(!enabled));
    const min = Number($(`${key}Start`).min);
    const max = Number($(`${key}Start`).max);
    const values = ["start", "end"].map((endpoint) => {
      const configKey = `${key}${endpoint[0].toUpperCase()}${endpoint.slice(1)}`;
      const value = config[configKey];
      $(configKey).disabled = !enabled;
      if (!enabled) {
        $(configKey).value = String(value);
        $(configKey).removeAttribute("aria-invalid");
      }
      const thumb = range.querySelector(`[data-intensity-endpoint="${endpoint}"]`);
      thumb.setAttribute("aria-disabled", String(!enabled));
      thumb.tabIndex = enabled ? 0 : -1;
      thumb.style.setProperty("--position", `${(value - min) / (max - min) * 100}%`);
      thumb.setAttribute("aria-valuenow", String(value));
      thumb.setAttribute("aria-valuetext", t("{n}% — {endpoint}", { n: value, endpoint: t(endpoint === "start" ? "Start" : "End") }));
      return (value - min) / (max - min) * 100;
    });
    range.style.setProperty("--fill-start", `${Math.min(...values)}%`);
    range.style.setProperty("--fill-width", `${Math.abs(values[1] - values[0])}%`);
  });
}

function updateColorControls() {
  const enabled = config.hierarchicalColors;
  const mode = graphic ? "graphic" : enabled ? "colored" : "raw";
  modes.querySelector(`[value="${mode}"]`).checked = true;
  preview.classList.toggle("graphic", graphic);
  preview.classList.toggle("hierarchy-off", mode === "raw");
  preview.setAttribute("aria-label", t(graphic ? "Graphical JSON preview" :
    enabled ? "Formatted JSON with hierarchical colors" : "Formatted JSON with syntax highlighting only"));
}

function settingsChanged({ palette = false } = {}) {
  if (palette) updatePalettePreview();
  updateIntensityRanges();
  updateEffectControls();
  render();
  saveSettings();
}

// Each panel has its own transition. A quick reversal resumes from the
// current opacity and cancels the pending swap without duplicating content.
function createViewFade(currentView) {
  let animation, pending;
  function cancel() {
    animation?.cancel();
    animation = null;
    pending = null;
  }
  function fadeIn(from) {
    animation = currentView().animate([{ opacity: from }, { opacity: 1 }], { duration: 120, easing: "ease-out" });
    animation.onfinish = event => { if (animation === event.target) animation = null; };
  }
  function commit() {
    if (!pending) return;
    const apply = pending;
    cancel();
    apply();
    fadeIn(0);
  }
  function change(apply, { animate = true, replace = true } = {}) {
    const viewport = currentView();
    const opacity = animation ? getComputedStyle(viewport).opacity : "1";
    cancel();
    if (!animate || reducedMotion.matches) {
      apply();
      return;
    }
    if (!replace) {
      apply();
      if (opacity !== "1") fadeIn(opacity);
      return;
    }
    pending = apply;
    animation = viewport.animate([{ opacity }, { opacity: 0 }], { duration: 80, easing: "ease-in", fill: "forwards" });
    animation.onfinish = event => { if (animation === event.target) commit(); };
  }
  return { change, cancel, commit };
}

const sidebarFade = createViewFade(() => $(`${sidebarMode}-view`));
function setSidebarMode(mode, { focusTab = false, focusEditor = false, animate = true, resetScroll = false } = {}) {
  colorPicker.close();
  closeHelp();
  for (const name of ["source", "settings"]) {
    const active = name === mode;
    const tab = $(`${name}-tab`);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  if (focusTab) $(`${mode}-tab`).focus({ preventScroll: true });
  sidebarFade.change(() => {
    sidebarScroll[sidebarMode] = sidebarMode === "source" ? input.scrollTop : $("settings").scrollTop;
    sidebarMode = mode;
    $("source-view").hidden = mode !== "source";
    $("settings-view").hidden = mode !== "settings";
    $("source-actions").hidden = mode !== "source";
    $("settings-theme-toggle").hidden = mode !== "settings";
    syncEmptyView();
    const scroller = mode === "source" ? input : $("settings");
    scroller.scrollTop = resetScroll ? 0 : sidebarScroll[mode];
    if (mode === "source") refreshSourceScroll();
    if (focusEditor) input.focus({ preventScroll: true });
  }, { animate, replace: mode !== sidebarMode });
}

for (const mode of ["source", "settings"]) {
  $(`${mode}-tab`).addEventListener("click", () => setSidebarMode(mode, { focusEditor: mode === "source" }));
}
$("palette-card").addEventListener("click", () => {
  if (sourceHidden) setSourceHidden(false);
  setSidebarMode("settings", { focusTab: true, resetScroll: true });
});
$("sidebar-tabs").addEventListener("keydown", (event) => {
  // Tab must enter the selected panel even during the outgoing fade.
  if (event.key === "Tab") return sidebarFade.commit();
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const mode = event.key === "Home" ? "source" : event.key === "End" ? "settings"
    : event.target === $("source-tab") ? "settings" : "source";
  setSidebarMode(mode, { focusTab: true });
});

function applySourcePanelVisibility(hidden, focusInput = false) {
  closeHelp();
  const panel = $("source-panel");
  const focusInPanel = panel.contains(document.activeElement);
  $("workspace").classList.toggle("source-hidden", hidden);
  panel.inert = hidden;
  syncEmptyView();
  panel.setAttribute("aria-hidden", String(hidden));
  $("source-toggle").setAttribute("aria-expanded", String(!hidden));
  const label = t(hidden ? "Open side panel" : "Hide side panel");
  setButtonVariant($("source-toggle"), label, hidden);
  if (hidden && focusInPanel) $("source-toggle").focus({ preventScroll: true });
  if (!hidden && focusInput) {
    const target = sidebarMode === "source" ? input : $("settings-tab");
    target.focus({ preventScroll: true });
  }
}

function setSourceHidden(hidden, focusInput = false) {
  if (workspaceFullscreen) {
    fullscreenSourceHidden = hidden;
    applySourcePanelVisibility(hidden, focusInput);
    return;
  }
  sourceHidden = hidden;
  applySourcePanelVisibility(hidden, focusInput);
}

function showDocumentPreview() {
  if (mobileLayout.matches && !workspaceFullscreen) setWorkspaceFullscreen(true);
  else setSourceHidden(true);
}

function setWorkspaceFullscreen(enabled) {
  if (!fullscreenToggle) enabled = true;
  if (enabled === workspaceFullscreen) return;
  const restoreFocus = document.activeElement === fullscreenToggle;
  if (enabled) pageScroll = { left: window.scrollX, top: window.scrollY };
  workspaceFullscreen = enabled;
  closeMenu();
  paletteTouch = null;
  clearPaletteDrag();
  document.body.classList.toggle("workspace-fullscreen", enabled);
  if (enabled) {
    previewActions.append(exportControl);
    if (fullscreenToggle) previewActions.append(fullscreenToggle);
    fullscreenSourceHidden = true;
    applySourcePanelVisibility(true);
  } else {
    topbarTools.after(fullscreenToggle, exportControl);
    applySourcePanelVisibility(sourceHidden);
  }
  updateFullscreenButton();
  if (restoreFocus) fullscreenToggle.focus({ preventScroll: true });
  if (!enabled) window.scrollTo(pageScroll);
}

function updateFullscreenButton() {
  if (!fullscreenToggle) return;
  const enabled = workspaceFullscreen;
  fullscreenToggle.setAttribute("aria-pressed", String(enabled));
  setButtonVariant(fullscreenToggle, t(enabled ? "Exit full screen (Esc)" : "Enter full screen"), enabled);
}

async function copySetting(text, success, errorId) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error(errorId === "config-error"
      ? "Could not copy the link. You can copy the code from the field."
      : "Select the field and copy its contents manually.");
    await navigator.clipboard.writeText(text);
    fieldError(errorId);
    notify(success);
    return true;
  } catch (error) {
    console.error("Settings copy failed:", error);
    fieldError(errorId, error.message);
    return false;
  }
}

function closeMenu() {
  menu.hidden = true;
  exportToggle.setAttribute("aria-expanded", "false");
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function performExport(kind) {
  if (!fullModel) return;
  // Commit a pending mode switch even if the outgoing view is still fading.
  previewFade.commit();
  closeMenu();
  try {
    const snapshot = exportSnapshot(kind, { tree, fullModel, graphic, theme, config });
    if (kind === "png") {
      notify("Creating a high-resolution PNG…");
      download(await pngBlob(snapshot), "json-pastel.png");
      notify("PNG exported at 2× resolution.");
    } else if (kind === "html") {
      const html = snapshot.mode === "graphic" ? graphicHtml(snapshot, collapsed)
        : richHtml(snapshot.model, snapshot.theme, true, collapsed);
      download(new Blob([html], { type: "text/html;charset=utf-8" }), "json-pastel.html");
      notify("HTML exported with text, colors, and fold controls.");
    } else if (kind === "json") {
      download(new Blob([snapshot.model.text + "\n"], { type: "application/json;charset=utf-8" }), "json-pastel.json");
      notify("Formatted JSON exported.");
    } else if (kind === "copy") {
      if (!navigator.clipboard?.write || !window.ClipboardItem) {
        return copyPreview($("copy-json"), snapshot.model.text, "Formatted JSON copied.");
      }
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([richHtml(snapshot.model, snapshot.theme, false)], { type: "text/html" }),
        "text/plain": new Blob([snapshot.model.text], { type: "text/plain" }),
      })]);
      notify("Formatted JSON copied.");
    }
  } catch (error) {
    console.error("JSON pastel export failed:", error);
    notify(error.message, true);
  }
}

function loadDocument(text) {
  fileLoader.cancel();
  input.value = text;
  input.setSelectionRange(0, 0);
  input.scrollTop = 0;
  update({ loadedDocument: true });
  return tree !== null;
}

function openEditor() {
  setSidebarMode("source", { animate: false });
  setSourceHidden(false, true);
}
$("write-json").addEventListener("click", openEditor);
for (const button of document.querySelectorAll(".open-file")) {
  button.addEventListener("click", () => filePicker.click());
}
filePicker.addEventListener("change", () => {
  const file = filePicker.files[0];
  filePicker.value = "";
  if (file) fileLoader.load(file);
});

// Only the visible welcome prompt accepts a document-wide paste. In particular,
// never intercept paste in a field, or overwrite a document in the viewer.
function awaitingPaste() {
  return !welcome.hidden && !input.value.trim() && !tourSnapshot && !fileDrag;
}
document.addEventListener("paste", event => {
  if (event.defaultPrevented || !awaitingPaste() || event.target.isContentEditable ||
      event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  const text = event.clipboardData?.getData("text/plain");
  if (!text?.trim()) return;
  event.preventDefault();
  loadDocument(text);
});
if (/Mac|iPhone|iPad/.test(navigator.platform)) $("welcome-paste").querySelector("kbd").textContent = "⌘ + V";
$("welcome-paste").addEventListener("click", async () => {
  let text;
  try { text = await navigator.clipboard.readText(); }
  catch { /* The browser may only allow native paste. */ }
  if (!awaitingPaste()) return;
  if (text?.trim()) loadDocument(text);
  else {
    openEditor();
    notify("Paste into the Source editor.");
  }
});

let fileDrag = null;
const draggingFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
function showFileDrop(event) {
  if (!draggingFiles(event)) return;
  event.preventDefault();
  if (tourSnapshot) return;
  event.dataTransfer.dropEffect = "copy";
  if (fileDrag) {
    fileDrag.target = event.target;
    return;
  }
  sidebarFade.commit();
  const inViewer = $("source-panel").inert;
  fileDrag = {
    target: event.target, mode: sidebarMode, inViewer,
    focus: document.activeElement, top: $("preview-scroll").scrollTop, left: $("preview-scroll").scrollLeft,
  };
  if (!inViewer && sidebarMode !== "source") setSidebarMode("source", { animate: false });
  (inViewer ? previewFrame : sourceArea).append(fileDrop);
  fileDrop.querySelector("strong").textContent = t(input.value.trim()
    ? "Drop to replace the current JSON" : "Drop your JSON file here");
  fileDrop.hidden = false;
}
function finishFileDrag(accepted = false) {
  if (!fileDrag) return;
  const previous = fileDrag;
  fileDrag = null;
  fileDrop.hidden = true;
  if (accepted) return;
  if (!previous.inViewer && sidebarMode !== previous.mode) setSidebarMode(previous.mode, { animate: false });
  $("preview-scroll").scrollTo(previous.left, previous.top);
  previous.focus?.focus({ preventScroll: true });
}
document.addEventListener("dragenter", showFileDrop);
document.addEventListener("dragover", showFileDrop);
document.addEventListener("dragleave", event => {
  if (!event.relatedTarget && fileDrag?.target === event.target) finishFileDrag();
});
document.addEventListener("dragend", () => finishFileDrag());
// A drag started outside the browser can be cancelled without a final
// dragleave. Normal pointer events resume once the browser leaves drag mode.
document.addEventListener("pointermove", event => {
  if (fileDrag && !event.buttons) finishFileDrag();
});
document.addEventListener("pointerdown", () => finishFileDrag());
window.addEventListener("blur", () => finishFileDrag());
document.addEventListener("drop", event => {
  const files = event.dataTransfer?.files;
  if (!fileDrag && !files?.length && !draggingFiles(event)) return;
  event.preventDefault();
  if (tourSnapshot) return;
  finishFileDrag(files?.length === 1);
  if (files?.length !== 1) {
    notify("Drop one file at a time.", true);
    return;
  }
  fileLoader.load(files[0]);
});
let formattingSource = false;
function updateFormatButton() {
  // Sorting changes only the preview. Its length stays the same, but only
  // source-order text can determine which action the button should offer.
  const indented = tree && fullModel && fullModel.lines.length > 1 &&
    fullModel.text.length === input.value.length &&
    input.value === (keyOrder === "source" ? fullModel.text : formatSource(tree, config.indent));
  sourceFormat.dataset.action = indented ? "compact" : "indent";
  setButtonLabel(sourceFormat, t(indented ? "Compact the JSON. Holding also compacts it." : "Indent the JSON. Hold to compact it."));
}

function reformatSource(held) {
  if (!tree || !fullModel || tourSnapshot || sourceFormat.disabled) return;
  const compact = held || sourceFormat.dataset.action === "compact";
  let next;
  try {
    next = formatSource(tree, compact ? 0 : config.indent);
  } catch (error) {
    notify(error.message, true);
    return;
  }
  if (next === input.value) {
    notify(compact ? "JSON is already compact." : "JSON is already indented.");
    return;
  }
  fileLoader.cancel();
  // One native edit keeps Ctrl+Z available. A whitespace-only change needs
  // no new preview, so sorting, folds, search and scroll remain untouched.
  formattingSource = true;
  try {
    input.focus({ preventScroll: true });
    input.select();
    if (!document.execCommand?.("insertText", false, next)) input.value = next;
    input.setSelectionRange(0, 0);
    input.scrollTop = input.scrollLeft = 0;
    sourceFormat.focus({ preventScroll: true });
  } finally {
    formattingSource = false;
  }
  sourceLines.reset(input.value);
  updateSize(input.value);
  refreshSourceScroll();
  updateFormatButton();
}

input.addEventListener("input", (event) => {
  if (formattingSource) return;
  fileLoader.cancel();
  const loadedDocument = event.inputType === "insertFromPaste" && (emptySource || event.data === input.value);
  clearTimeout(formatTimer);
  // Small inputs update immediately; debounce larger documents without exposing a stale export.
  if (input.value.length < 30_000) update({ loadedDocument });
  else {
    tree = null;
    model = null;
    fullModel = null;
    preview.replaceChildren();
    renderPreviewLines();
    emptySource = false;
    syncEmptyView();
    $("error-message").hidden = true;
    $("depth-status").textContent = "";
    updateAvailability();
    sourceLines.reset(input.value);
    setStatus("Formatting…");
    formatTimer = setTimeout(() => update({ loadedDocument, linesReady: true }), 100);
  }
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    tabLeavesInput = true;
    return;
  }
  if (event.key !== "Tab") {
    // Clear returns focus here while its activation key can still be repeating.
    if (event.repeat && !input.value && (event.key === " " || event.key === "Enter")) event.preventDefault();
    tabLeavesInput = false;
    return;
  }
  if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || tabLeavesInput) {
    tabLeavesInput = false;
    return;
  }
  event.preventDefault();
  const start = input.selectionStart;
  const end = input.selectionEnd;
  input.setRangeText(" ".repeat(config.indent), start, end, "end");
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
input.addEventListener("blur", () => { tabLeavesInput = false; });
bindHoldButton($("clear"), held => {
  if (!held) return notify("Hold to clear the source.");
  loadDocument("");
  input.focus({ preventScroll: true });
  notify("Source cleared.");
}, { delay: 0, duration: 1000 });
function loadExample() {
  loadDocument(language === "fr" ? EXAMPLE_JSON_FR : EXAMPLE_JSON);
  if (!$("source-panel").inert) input.focus();
  else $("source-toggle").focus({ preventScroll: true });
}
$("welcome-example").addEventListener("click", loadExample);
$("source-toggle").addEventListener("click", () => {
  const hidden = workspaceFullscreen ? fullscreenSourceHidden : sourceHidden;
  setSourceHidden(!hidden, hidden);
});
fullscreenToggle?.addEventListener("click", () => setWorkspaceFullscreen(!workspaceFullscreen));

function applySearch() {
  updateSearchControl();
  if (lineSearch.value.trim() === previousQuery) return;
  renderPreviewLines({ animateSearch: true });
  $("preview-scroll").scrollTop = 0;
}

$("search-toggle").addEventListener("click", () => {
  lineSearch.value = "";
  applySearch();
  lineSearch.focus({ preventScroll: true });
});
lineSearch.addEventListener("input", applySearch);

function updateSearchPosition() {
  const count = $("search-count");
  if (searchIndex < 0) {
    count.firstElementChild.textContent = count.dataset.total;
    return;
  }
  const row = searchRows.get(searchMatches[searchIndex]?.lineNumber);
  preview.querySelector("mark[aria-current]")?.removeAttribute("aria-current");
  row?.querySelector("mark")?.setAttribute("aria-current", "true");
  count.firstElementChild.textContent = !row || searchMatches.length < 2 ? count.dataset.total
    : `${(searchIndex + 1).toLocaleString(language)} / ${searchMatches.length.toLocaleString(language)}`;
}

function moveToResult(step) {
  const total = searchMatches.length;
  if (!total) return;
  if (searchIndex < 0) searchIndex = step > 0 ? 0 : total - 1;
  else searchIndex = (searchIndex + step + total) % total;
  const target = searchMatches[searchIndex];
  if (!searchRows.has(target.lineNumber)) {
    // Reveal only the parents needed to reach this result, leaving other folds intact.
    let path = target.path;
    while (path.includes(".")) {
      path = path.slice(0, path.lastIndexOf("."));
      searchFolds.set(path, false);
    }
    renderPreviewLines();
  } else if (preview.classList.contains("fold-animating")) {
    renderPreviewLines();
  } else {
    updateSearchPosition();
  }
  const row = searchRows.get(target.lineNumber);
  if (!row) return;
  const scroll = $("preview-scroll");
  const viewport = scroll.getBoundingClientRect();
  const mark = row.querySelector("mark");
  const text = (mark ?? row).getBoundingClientRect();
  // Sticky keys move with the viewport, so measure their containing block.
  const block = mark?.closest(".graphic-slot") ? row.getBoundingClientRect() : text;
  const top = scroll.scrollTop + block.top - viewport.top - Math.max(0, (scroll.clientHeight - block.height) / 2);
  const outside = text.left < viewport.left || text.right > viewport.left + scroll.clientWidth;
  const left = outside ? scroll.scrollLeft + text.left - viewport.left - Math.max(0, (scroll.clientWidth - text.width) / 2)
    : scroll.scrollLeft;
  scroll.scrollTo({ top, left, behavior: reducedMotion.matches ? "instant" : "smooth" });
}

$("search-previous").addEventListener("click", () => moveToResult(-1));
$("search-next").addEventListener("click", () => moveToResult(1));
lineSearch.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  moveToResult(event.shiftKey ? -1 : 1);
});

// Anchor on a property near the middle of the viewport. The two layouts have
// different heights, so retaining the raw scroll offset would lose our place.
function previewAnchor() {
  const scroll = $("preview-scroll");
  if (!scroll.scrollTop) return null;
  const rows = preview.querySelectorAll(graphic ? ".graphic-row" : '.json-row:not([data-line-id$=":close"])');
  if (!rows.length) return null;
  const center = scroll.getBoundingClientRect().top + scroll.clientHeight / 2;
  let low = 0, high = rows.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (rows[mid].getBoundingClientRect().top <= center) low = mid;
    else high = mid - 1;
  }
  return { path: rows[low].dataset.jsonPath, top: rows[low].getBoundingClientRect().top };
}

function applyPreviewMode(mode) {
  const nextGraphic = mode === "graphic";
  const rebuild = nextGraphic !== graphic;
  const anchor = rebuild && previewAnchor();
  graphic = nextGraphic;
  // Rich text keeps the last text-mode preference even in Graphic view.
  if (!graphic) config.hierarchicalColors = mode === "colored";
  if (rebuild) render();
  else updateColorControls();
  // Only a full document render already refreshed the link.
  if (!rebuild || !tree) updateConfigLink();
  if (anchor) {
    const row = preview.querySelector(`[data-json-path="${anchor.path}"]`);
    if (row) $("preview-scroll").scrollTop += row.getBoundingClientRect().top - anchor.top;
  }
}

const previewFade = createViewFade(() => $("preview-scroll"));
function changePreviewMode(mode) {
  // Raw and colored already transition via the background layer.
  previewFade.change(() => applyPreviewMode(mode), { animate: Boolean(tree), replace: (mode === "graphic") !== graphic });
}
modes.addEventListener("change", event => changePreviewMode(event.target.value));

function setKeyOrder(order) {
  keyOrder = order;
  keySort.dataset.order = order;
  keySort.setAttribute("aria-pressed", String(order !== "source"));
  const label = {
    source: "Sort keys from A to Z",
    asc: "Keys sorted A to Z. Sort from Z to A",
    desc: "Keys sorted Z to A. Restore source order",
  };
  setButtonLabel(keySort, t(label[order]));
}

keySort.addEventListener("click", () => {
  setKeyOrder({ source: "asc", asc: "desc", desc: "source" }[keyOrder]);
  render();
});

async function copyPreview(button, text, message) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error("The clipboard is unavailable. Use the JSON export.");
    await navigator.clipboard.writeText(text);
    if (!button.isConnected) return;
    const label = button.dataset.copyLabel ?? button.title;
    button.dataset.copyLabel = label;
    clearTimeout(copyFeedbackTimers.get(button));
    button.classList.add("is-copied");
    setButtonLabel(button, t("Copied"));
    notify(message);
    copyFeedbackTimers.set(button, setTimeout(() => {
      button.classList.remove("is-copied");
      setButtonLabel(button, button.id === "copy-json" ? t("Copy the complete formatted JSON") : label);
      delete button.dataset.copyLabel;
      copyFeedbackTimers.delete(button);
    }, 1500));
  } catch (error) {
    notify(t("Could not copy: {message}", { message: t(error.message) }), true);
  }
}
$("copy-json").addEventListener("click", event => {
  if (fullModel) copyPreview(event.currentTarget, fullModel.text, "Formatted JSON copied.");
});
function setMaxLevel(value) {
  if (!tree) return;
  if (!Number.isInteger(value) || value < 1 || value > fullModel.depth) {
    maxLevelInput.setCustomValidity(t("Enter a whole number between 1 and {max}.", { max: fullModel.depth }));
    maxLevelInput.setAttribute("aria-invalid", "true");
    return;
  }
  maxLevelInput.setCustomValidity("");
  maxLevelInput.removeAttribute("aria-invalid");
  const nextMaxLevel = value === fullModel.depth ? null : value;
  if (lineSearch.value.trim()) {
    searchDepth = nextMaxLevel;
    searchFolds.clear();
    renderPreviewLines({ animateFolds: true, globalFold: true });
    return;
  }
  if (maxLevel === nextMaxLevel && collapsed.size === 0) {
    maxLevelInput.value = model.visibleDepth;
    return;
  }
  maxLevel = nextMaxLevel;
  collapsed.clear();
  render({ rebuildFullModel: false, animateFolds: true, globalFold: true });
}
maxLevelInput.addEventListener("input", () => {
  if (maxLevelInput.value !== "") setMaxLevel(maxLevelInput.valueAsNumber);
});
maxLevelInput.addEventListener("change", () => {
  setMaxLevel(maxLevelInput.valueAsNumber);
  if (!maxLevelInput.checkValidity()) maxLevelInput.reportValidity();
});

let activePress = null;
function cancelPress() {
  activePress?.button.removeAttribute("data-holding");
  activePress?.animation.cancel();
  activePress = null;
}

function animatePress(button, { delay = 150, duration = 500 } = {}) {
  // Show a short segment from the first frame when progress starts immediately.
  return button.querySelector(".hold-ring rect").animate(
    { strokeDashoffset: [delay === 0 ? 0.94 : 1, 0], opacity: [1, 1] },
    { delay, duration, fill: "forwards", easing: reducedMotion.matches ? "steps(1, end)" : "linear" }
  );
}

function bindHoldButton(button, apply, timing) {
  function start(source) {
    if (button.disabled || activePress) return;
    // The animation is also the hold timer.
    // Touch browsers may delay :active until after the ring starts.
    button.setAttribute("data-holding", "");
    const animation = animatePress(button, timing);
    const press = { button, source, animation, applied: false };
    activePress = press;
    animation.onfinish = () => {
      if (activePress !== press) return;
      press.applied = true;
      apply(true);
    };
  }

  function release(source) {
    if (activePress?.button !== button || activePress.source !== source) return;
    // Release can fall between the last animation frame and its finish event.
    const { applied, animation } = activePress;
    const held = animation.playState === "finished";
    cancelPress();
    if (!applied) apply(held);
  }

  button.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || activePress) return;
    button.setPointerCapture(event.pointerId);
    start(event.pointerId);
  });
  button.addEventListener("pointermove", event => {
    if (activePress?.source !== event.pointerId) return;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) cancelPress();
  });
  button.addEventListener("pointerup", event => release(event.pointerId));
  function cancelPointer(event) {
    if (activePress?.source === event.pointerId) cancelPress();
  }
  button.addEventListener("pointercancel", cancelPointer);
  button.addEventListener("lostpointercapture", cancelPointer);
  button.addEventListener("contextmenu", event => event.preventDefault());
  button.addEventListener("keydown", event => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) start(event.key);
  });
  button.addEventListener("keyup", event => release(event.key));
  button.addEventListener("blur", () => {
    if (activePress?.button === button && !formattingSource) cancelPress();
  });
  // Assistive technology can activate the button without any down/up events.
  button.addEventListener("click", event => { if (!event.detail) apply(false); });
}
function bindDepthButton(button, step) {
  function applyDepth(held) {
    if (!tree || button.disabled) return;
    const limit = step < 0 ? 1 : fullModel.depth;
    const next = step < 0 ? depthSteps.minus : depthSteps.plus;
    setMaxLevel(held ? limit : next);
  }
  bindHoldButton(button, applyDepth);
}
bindDepthButton($("depth-minus"), -1);
bindDepthButton($("depth-plus"), 1);
window.addEventListener("blur", cancelPress);

preview.addEventListener("click", event => {
  const copy = event.target.closest("[data-copy-path]");
  if (!copy || !tree || copy.closest("[inert]")) return;
  const text = formatCopyTarget(tree, copy.dataset.copyPath, config, keyOrder);
  if (text !== null) copyPreview(copy, text, "JSON copied.");
});
bindFoldActions(preview, (button, { fromAnotherLine }) => {
  const path = button.dataset.collapsePath;
  const scroll = $("preview-scroll");
  const scrollTop = scroll.scrollTop;
  const previousTop = graphic && button.getBoundingClientRect().top;
  const searching = Boolean(lineSearch.value.trim());
  const folds = searching ? searchFolds : collapsed;
  folds.set(path, button.getAttribute("aria-expanded") === "true");
  if (searching) renderPreviewLines({ animateFolds: true });
  else render({ rebuildFullModel: false, animateFolds: true });
  scroll.scrollTop = scrollTop;
  const next = preview.querySelector(`[data-collapse-path="${path}"]`);
  if (next && folds.get(path) && graphic) {
    if (preview.classList.contains("fold-animating")) graphicLabels.follow(next, previousTop);
    else scroll.scrollTop += next.getBoundingClientRect().top - previousTop;
  } else if (next && folds.get(path) && fromAnotherLine) {
    // A click inside a long formatted block can collapse a header above
    // the viewport. Keep the resulting summary within reach.
    const offset = next.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    if (offset < 0) scroll.scrollTop += offset - 8;
  }
  next?.focus({ preventScroll: true });
});
bindHoldButton(sourceFormat, reformatSource);
function changeTheme(held) {
  themeMode = held ? "system" : theme === "dark" ? "light" : "dark";
  applyTheme();
  saveSettings();
  notify(themeMode === "system" ? "Using your system theme." : themeMode === "dark" ? "Dark theme." : "Light theme.");
}
for (const button of themeButtons) bindHoldButton(button, changeTheme);
systemTheme.addEventListener("change", () => { if (themeMode === "system") applyTheme(); });
exportToggle.addEventListener("click", () => {
  menu.hidden = !menu.hidden;
  exportToggle.setAttribute("aria-expanded", String(!menu.hidden));
  if (!menu.hidden) menu.querySelector("button").focus();
});
menu.addEventListener("click", (event) => {
  const button = event.target.closest("[data-export]");
  if (button) performExport(button.dataset.export);
});
document.addEventListener("click", (event) => { if (!tourSnapshot && !event.target.closest(".export-control")) closeMenu(); });
document.addEventListener("keydown", (event) => {
  if (tourSnapshot || event.key !== "Escape") return;
  if (fileDrag) {
    finishFileDrag();
    event.preventDefault();
    return;
  }
  if (activePress) {
    cancelPress();
    event.preventDefault();
    return;
  }
  if (activeHelp) {
    if (activeHelp.tip === document.activeElement) activeHelp.button.focus({ preventScroll: true });
    closeHelp();
    return;
  }
  if (document.activeElement === lineSearch && lineSearch.value.length) {
    event.preventDefault();
    lineSearch.value = "";
    applySearch();
    return;
  }
  if (!menu.hidden) {
    closeMenu();
    exportToggle.focus();
  } else if (workspaceFullscreen && fullscreenToggle) {
    event.preventDefault();
    setWorkspaceFullscreen(false);
    fullscreenToggle.focus({ preventScroll: true });
  }
});
document.querySelectorAll("[data-config-number]").forEach((field) => {
  if (["brightnessStart", "brightnessEnd"].includes(field.dataset.configNumber)) {
    field.addEventListener("change", () => {
      // Allow intermediate digits while typing (e.g. 2 → 25 → 250), then
      // display the normalized endpoint when the edit is committed.
      const value = field.valueAsNumber;
      if (Number.isInteger(value) && value >= 0 && value < 50) field.value = String(config[field.dataset.configNumber]);
    });
  }
  field.addEventListener("input", () => {
    const key = field.dataset.configNumber;
    const errorId = ["shadowIntensity", "gradientIntensity", "shadowBlur"].includes(key) ? "effects-error"
      : ["indent", "fontSize", "lineHeight", "cornerRadius"].includes(key) ? "display-error" : "intensity-error";
    try {
      const changes = { [key]: field.valueAsNumber };
      if (key === "cornerRadius") changes.roundedLines = field.valueAsNumber > 0;
      config = validateConfig({ ...currentConfig(), ...changes });
      field.removeAttribute("aria-invalid");
      fieldError(errorId);
      settingsChanged();
    } catch (error) {
      field.setAttribute("aria-invalid", "true");
      fieldError(errorId, error.message);
    }
  });
});
document.querySelectorAll("[data-effect-range]").forEach((range) => {
  range.addEventListener("input", () => {
    config = validateConfig({ ...currentConfig(), [range.dataset.effectRange]: range.valueAsNumber });
    settingsChanged();
  });
});
document.querySelectorAll("[data-intensity-range]").forEach((range) => {
  const key = range.dataset.intensityRange;
  const min = Number($(`${key}Start`).min);
  const max = Number($(`${key}Start`).max);
  const valueAtPointer = (event) => {
    const bounds = range.querySelector(".dual-range-lane").getBoundingClientRect();
    if (!bounds.width) return min;
    return Math.max(min, Math.min(max, Math.round(min + (event.clientX - bounds.left) / bounds.width * (max - min))));
  };
  const setValue = (thumb, value) => {
    if (!config[`${key}Enabled`]) return;
    const endpoint = thumb.dataset.intensityEndpoint;
    const configKey = `${key}${endpoint[0].toUpperCase()}${endpoint.slice(1)}`;
    if (config[configKey] === value) return;
    config = validateConfig({ ...currentConfig(), [configKey]: value });
    $(configKey).value = String(value);
    $(configKey).removeAttribute("aria-invalid");
    fieldError("intensity-error");
    settingsChanged();
  };
  range.addEventListener("pointerdown", (event) => {
    if (!config[`${key}Enabled`]) return;
    let thumb = event.target.closest("[data-intensity-endpoint]");
    const value = valueAtPointer(event);
    if (!thumb) {
      thumb = [...range.querySelectorAll("[data-intensity-endpoint]")]
        .sort((a, b) => Math.abs(Number(a.getAttribute("aria-valuenow")) - value)
          - Math.abs(Number(b.getAttribute("aria-valuenow")) - value))[0];
    }
    event.preventDefault();
    thumb.focus({ preventScroll: true });
    thumb.setPointerCapture(event.pointerId);
    setValue(thumb, value);
  });
  range.addEventListener("pointermove", (event) => {
    const thumb = event.target.closest("[data-intensity-endpoint]");
    if (thumb?.hasPointerCapture(event.pointerId)) setValue(thumb, valueAtPointer(event));
  });
  for (const type of ["pointerup", "pointercancel"]) {
    range.addEventListener(type, (event) => {
      const thumb = event.target.closest("[data-intensity-endpoint]");
      if (thumb?.hasPointerCapture(event.pointerId)) thumb.releasePointerCapture(event.pointerId);
    });
  }
  range.addEventListener("keydown", (event) => {
    if (!config[`${key}Enabled`]) return;
    const thumb = event.target.closest("[data-intensity-endpoint]");
    if (!thumb) return;
    const current = Number(thumb.getAttribute("aria-valuenow"));
    let value;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") value = current - 1;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") value = current + 1;
    else if (event.key === "PageDown") value = current - 10;
    else if (event.key === "PageUp") value = current + 10;
    else if (event.key === "Home") value = min;
    else if (event.key === "End") value = max;
    else return;
    event.preventDefault();
    setValue(thumb, Math.max(min, Math.min(max, value)));
  });
});
document.querySelectorAll("[data-depth-toggle]").forEach((checkbox) => {
  checkbox.addEventListener("change", () => {
    config = validateConfig({ ...currentConfig(), [`${checkbox.dataset.depthToggle}Enabled`]: checkbox.checked });
    fieldError("intensity-error");
    settingsChanged();
  });
});
document.querySelector(".palette-mode").addEventListener("change", (event) => {
  config.paletteMode = event.target.value;
  settingsChanged();
});
$("palette-editor").addEventListener("dragstart", (event) => {
  const handle = event.target.closest("[data-palette-drag]");
  if (!handle || config.palette.length < 2) return;
  const from = Number(handle.dataset.paletteDrag);
  beginPaletteDrag(from);
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", config.palette[from]);
  event.dataTransfer.setDragImage(handle.closest(".palette-item"), 16, 18);
});
$("palette-editor").addEventListener("dragover", (event) => {
  if (!paletteDrag) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  showPaletteInsertion(event.clientX, event.clientY);
});
$("palette-editor").addEventListener("dragleave", (event) => {
  if (!paletteDrag) return;
  showPaletteInsertion(event.clientX, event.clientY);
});
$("palette-editor").addEventListener("drop", (event) => {
  if (!paletteDrag) return;
  event.preventDefault();
  showPaletteInsertion(event.clientX, event.clientY);
  finishPaletteDrag();
});
$("palette-editor").addEventListener("dragend", clearPaletteDrag);
$("palette-editor").addEventListener("pointerdown", (event) => {
  const handle = event.target.closest("[data-palette-drag]");
  if (!handle || handle.disabled || event.pointerType === "mouse" || event.button !== 0) return;
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);
  paletteTouch = { id: event.pointerId, from: Number(handle.dataset.paletteDrag), x: event.clientX, y: event.clientY };
});
$("palette-editor").addEventListener("pointermove", (event) => {
  if (!paletteTouch || paletteTouch.id !== event.pointerId) return;
  if (!paletteDrag && Math.hypot(event.clientX - paletteTouch.x, event.clientY - paletteTouch.y) < 6) return;
  event.preventDefault();
  if (!paletteDrag) beginPaletteDrag(paletteTouch.from);
  showPaletteInsertion(event.clientX, event.clientY);
});
$("palette-editor").addEventListener("pointerup", (event) => {
  if (!paletteTouch || paletteTouch.id !== event.pointerId) return;
  paletteTouch = null;
  if (paletteDrag) {
    showPaletteInsertion(event.clientX, event.clientY);
    finishPaletteDrag();
  }
});
for (const name of ["pointercancel", "lostpointercapture"]) {
  $("palette-editor").addEventListener(name, (event) => {
    if (!paletteTouch || paletteTouch.id !== event.pointerId) return;
    paletteTouch = null;
    clearPaletteDrag();
  });
}
$("palette-editor").addEventListener("keydown", (event) => {
  const handle = event.target.closest("[data-palette-drag]");
  if (!handle) return;
  if (event.key === "Escape") {
    if (paletteDrag) event.stopPropagation();
    paletteTouch = null;
    clearPaletteDrag();
    return;
  }
  const from = Number(handle.dataset.paletteDrag);
  const slots = { ArrowLeft: from - 1, ArrowRight: from + 2, Home: 0, End: config.palette.length };
  const slot = slots[event.key];
  if (slot === undefined) return;
  event.preventDefault();
  if (slot >= 0 && slot <= config.palette.length) commitPaletteMove(from, slot);
});
function setPaletteColor(index, color) {
  config.palette[index] = color;
  const editor = $("palette-editor");
  editor.querySelector(`[data-palette-color="${index}"]`).style.setProperty("--swatch-color", color);
  const hex = editor.querySelector(`[data-palette-hex="${index}"]`);
  hex.value = color;
  hex.removeAttribute("aria-invalid");
  fieldError("palette-error");
  settingsChanged({ palette: true });
}

function openPalettePicker(event) {
  const picker = event.target.closest("[data-palette-color]");
  if (!picker) return;
  const index = Number(picker.dataset.paletteColor);
  closeHelp();
  colorPicker.open(picker, config.palette[index], (color) => setPaletteColor(index, color));
}
$("palette-preview").addEventListener("click", openPalettePicker);
$("palette-editor").addEventListener("click", openPalettePicker);
$("palette-editor").addEventListener("change", (event) => {
  const index = event.target.dataset.paletteHex;
  if (index === undefined) return;
  try {
    setPaletteColor(Number(index), normalizeHex(event.target.value));
  } catch (error) {
    event.target.setAttribute("aria-invalid", "true");
    fieldError("palette-error", error.message);
  }
});
$("palette-editor").addEventListener("click", (event) => {
  if (event.target.closest("#add-color")) {
    if (config.palette.length >= 24) return;
    config.palette.push("#D7F7F0");
    renderPaletteEditor();
    settingsChanged();
    $("add-color").focus();
    return;
  }
  const index = event.target.dataset.removeColor;
  if (index === undefined || config.palette.length <= 1) return;
  config.palette.splice(Number(index), 1);
  fieldError("palette-error");
  renderPaletteEditor();
  settingsChanged();
  $("palette-editor").querySelector(`[data-remove-color="${Math.min(Number(index), config.palette.length - 1)}"]`)?.focus();
});
$("randomize-palette").addEventListener("click", () => {
  const count = config.palette.length;
  config.palette = randomPalette(Math.random, count);
  fieldError("palette-error");
  renderPaletteEditor();
  settingsChanged();
  notify(t(count === 1 ? "Generated a palette with {n} color." : "Generated a palette with {n} colors.", { n: count }));
});
function applyPalette() {
  try {
    const colors = parsePalette($("palette-hex").value);
    config.palette = colors;
    fieldError("palette-error");
    $("palette-hex").removeAttribute("aria-invalid");
    renderPaletteEditor();
    settingsChanged();
  } catch (error) {
    $("palette-hex").setAttribute("aria-invalid", "true");
    fieldError("palette-error", error.message);
  }
}
$("apply-palette").addEventListener("click", applyPalette);
$("palette-hex").addEventListener("keydown", (event) => { if (event.key === "Enter") applyPalette(); });
$("copy-palette").addEventListener("click", () => copySetting(config.palette.join(", "), "HEX list copied.", "palette-error"));
$("syntax-editor").addEventListener("click", (event) => {
  const picker = event.target.closest(".syntax-color")?.querySelector("[data-syntax-type]");
  const type = picker?.dataset.syntaxType;
  if (!type) return;
  closeHelp();
  const selectedTheme = theme;
  colorPicker.open(picker, config.syntax[selectedTheme][type], (color) => {
    config.syntax[selectedTheme][type] = color;
    picker.style.setProperty("--swatch-color", color);
    settingsChanged();
  });
});
$("settings-theme").addEventListener("change", (event) => {
  themeMode = event.target.value;
  applyTheme();
  saveSettings();
});
$("auto-minimize").addEventListener("change", (event) => {
  config.autoMinimize = event.target.checked;
  saveSettings();
});
for (const [id, key] of [["level-shadows", "levelShadows"], ["radial-gradients", "radialGradients"]]) {
  $(id).addEventListener("change", (event) => {
    config[key] = event.target.checked;
    settingsChanged();
  });
}
function loadConfiguration(value) {
  colorPicker.close();
  config = value;
  themeMode = config.themeMode;
  renderSettings();
  applyTheme();
  editConfigCode(configField.defaultValue);
  applySourcePanelVisibility(workspaceFullscreen ? fullscreenSourceHidden : sourceHidden);
}
$("link-fullscreen").addEventListener("change", () => {
  updateConfigLink();
  if (!tourSnapshot && configStorage) configStorage.write(configStorage.read()?.config ?? freshConfig(), $("link-fullscreen").checked);
});
let copyFeedbackTimer;
function showCopyFeedback(copied) {
  for (const id of ["copy-config", "copy-config-footer"]) {
    const button = $(id);
    button.classList.toggle("copied", copied);
    setButtonLabel(button, t(copied ? "Configuration link copied." : "Copy configuration link"));
  }
}
async function copyConfigurationLink() {
  previewFade.commit();
  const copied = await copySetting(shareUrl(encodeConfig(currentConfig())), "Configuration link copied.", "config-error");
  clearTimeout(copyFeedbackTimer);
  showCopyFeedback(copied);
  if (copied) copyFeedbackTimer = setTimeout(() => showCopyFeedback(false), 2200);
}
$("copy-config").addEventListener("click", copyConfigurationLink);
$("copy-config-footer").addEventListener("click", copyConfigurationLink);
$("reset-settings").addEventListener("click", () => {
  $("link-fullscreen").checked = true;
  const reset = freshConfig();
  reset.hierarchicalColors = config.hierarchicalColors;
  loadConfiguration(reset);
  saveSettings(true);
  notify("Settings reset.");
});

function openConfiguration(linked) {
  finishTour();
  previewFade.cancel();
  graphic = linked.graphic;
  $("link-fullscreen").checked = linked.linkFullscreen;
  activeSettingsCode = encodeConfig(linked.config);
  loadConfiguration(linked.config);
  setWorkspaceFullscreen(linked.fullscreen);
  if (linked.invalid) notify("Invalid configuration link. Default settings loaded.", true);
}

const tourDialog = $("guided-tour");
const tourNote = $("tour-note");
const tourPreview = preview.closest(".preview-panel");
const tourCards = {
  palette: document.querySelector(".palette-settings"),
  depth: $("saturationStart").closest(".settings-card"),
  effects: $("effects-card"),
  display: $("settings-theme").closest(".settings-card"),
  syntax: $("syntax-theme-label").closest(".settings-card"),
  share: document.querySelector(".config-card"),
};
const tourTimers = new Set();
const tourGlow = $("tour-glow");
const guideStops = [];
let guideFrame;
const tourScroll = $("preview-scroll");
const tourPreviewFrame = tourScroll.closest(".preview-frame");
let tourRing;
let tourNoteAnimation;
const tourSteps = [...tourNote.querySelectorAll("[data-tour-step]")];
// The closing message follows the numbered steps.
const tourEndIndex = tourSteps.length - 1;
let tourStep = 0;
let tourSnapshot = null;

function drawTourSpotlight(width, height, target, note, side, sample) {
  const { left, top, right, bottom } = target;
  const outline = `M ${left + 8} ${top + 1}
    Q ${(left + right) / 2} ${top - 2} ${right - 9} ${top}
    Q ${right + 1} ${top - 1} ${right} ${top + 8}
    L ${right + 1} ${bottom - 10} Q ${right} ${bottom} ${right - 8} ${bottom}
    Q ${(left + right) / 2} ${bottom + 2} ${left + 9} ${bottom - 1}
    Q ${left - 1} ${bottom} ${left} ${bottom - 9}
    L ${left - 1} ${top + 10} Q ${left} ${top} ${left + 8} ${top + 1} Z`;
  $("tour-spotlight").setAttribute("viewBox", `0 0 ${width} ${height}`);
  $("tour-dimmer").setAttribute("d", `M 0 0 H ${width} V ${height} H 0 Z ${outline} ${sample}`);
  $("tour-target-outline").setAttribute("d", outline);

  // Draw the loop in the arrow's own coordinates, then rotate it toward the target.
  let startX, startY, endX, endY;
  if (side === "below" || side === "above") {
    const above = side === "above";
    endX = (left + right) / 2;
    endY = above ? top - 3 : bottom + 3;
    startX = endX + 12;
    startY = above ? note.top + tourNote.offsetHeight + 5 : note.top - 5;
  } else {
    const direction = side === "right" ? 1 : -1;
    endX = direction === 1 ? right + 3 : left - 3;
    endY = (top + bottom) / 2;
    startX = direction === 1 ? note.left - 5 : note.right + 5;
    startY = Math.max(note.top + 16, Math.min(endY - 10, note.top + tourNote.offsetHeight - 16));
  }
  const dx = endX - startX;
  const dy = endY - startY;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const arrow = $("tour-arrow");
  arrow.setAttribute("transform", `translate(${startX} ${startY}) rotate(${angle})`);
  const loopCrossing = length * .44;
  arrow.setAttribute("d", `M 0 0
    C 8 1 ${loopCrossing - 11} 9 ${loopCrossing} 2
    C ${loopCrossing + 11} -5 ${loopCrossing + 10} -16 ${loopCrossing + 2} -16
    C ${loopCrossing - 9} -16 ${loopCrossing - 11} -7 ${loopCrossing} 2
    C ${loopCrossing + 9} 9 ${length - 17} 5 ${length} 0
    M ${length - 11} -4 Q ${length - 5} -3 ${length} 0 Q ${length - 4} 4 ${length - 9} 8`);
}

function welcomeBounds() {
  // Frame the actual prompt, leaving its flex layout and the editor untouched.
  const rects = [...welcome.children].filter(el => el.getClientRects().length).map(el => el.getBoundingClientRect());
  const top = Math.min(...rects.map(rect => rect.top));
  return {
    top: top - 8, height: Math.max(...rects.map(rect => rect.bottom)) - top + 16,
    left: Math.min(...rects.map(rect => rect.left)) - 10,
    right: Math.max(...rects.map(rect => rect.right)) + 10,
  };
}

function tourBranchPath(key) {
  return model.lines.find(line => line.container?.label === key)?.path;
}

// Keep the full color range and complete branches in view, even on a phone.
function tourSampleTree(step, height) {
  const fr = language === "fr";
  const available = height - 16; // Viewer padding.
  const stations = ["Aurore", "Brume", "Corail", "Delta", "Écho", "Flore", "Glace", "Halo", "Iris", "Jade", "Lune", "Mistral"];
  const depth = step === "depth";
  const effects = step === "effects";
  const rows = effects || (!depth && available >= 300) ? 3 : 2;
  const groupHeight = rows * (config.lineHeight + 2) + (depth ? 6 : effects ? 4 : 2);
  const capacity = (available - (depth ? 6 : 4)) / groupHeight;
  // Leave the text at its natural line height as the Display demo zooms in.
  let groups = Math.max(2, step === "display" ? Math.round(capacity) : Math.floor(capacity));
  // With three branches and four colors, Hybrid and Interpolated coincide.
  if (step === "palette" && groups === 3) groups = 2;
  const data = {};
  for (let i = 0; i < groups; i++) {
    const station = stations[i] ?? `S${i + 1}`;
    const point = { x: 12 + i * 7, y: 38 - i * 3 };
    if (depth) {
      data[station] = { GPS: { position: point } };
    } else if (effects) {
      data[station] = { point, [fr ? "durée" : "time"]: 25 + i * 5 };
    } else if (step === "palette") {
      data[station] = {
        [fr ? "température" : "temperature"]: `${12 + i * 7 % 17} °C`,
        [fr ? "vent" : "wind"]: `${5 + i * 11 % 29} km/h`,
      };
      if (rows === 3) data[station][fr ? "humidité" : "humidity"] = `${42 + i * 13 % 47} %`;
    } else {
      data[station] = { signal: 94 - i * 3 % 45, stable: i % 3 !== 1 };
      if (rows === 3) data[station][fr ? "canal" : "channel"] = `V${i + 1}`;
    }
  }
  if (depth) return parseJson(JSON.stringify({ [fr ? "vol" : "flight"]: { plan: { [fr ? "étapes" : "stops"]: data } } }));
  if (effects) return parseJson(JSON.stringify({ [fr ? "vol" : "flight"]: { [fr ? "étapes" : "stops"]: data } }));
  return parseJson(JSON.stringify(data));
}

function layoutTour() {
  if (!tourDialog.open || !tourSnapshot) return;
  const margin = 14;
  const padding = 6;
  const width = tourDialog.clientWidth;
  const height = tourDialog.clientHeight;
  const step = tourSteps[tourStep].dataset.tourStep;
  if (step === "end") {
    tourNote.style.left = "";
    tourNote.style.top = "";
    tourNote.style.maxWidth = "";
    return;
  }
  const card = tourCards[step];
  const sample = card && step !== "share";
  const panel = $("source-panel");
  const workspace = $("workspace").getBoundingClientRect();
  const panelWidth = panel.offsetWidth;
  // A landscape phone can fit the settings and example side by side.
  const mobile = mobileLayout.matches && (!sample || panelWidth >= workspace.width - 2);
  const intro = step === "workspace" || step === "settings";
  const viewer = !intro && !card && step !== "welcome" && step !== "export";
  const gap = sample && height <= 600 ? 26 : height < 700 || width < 1150 ? 34 : 54;
  const room = viewer ? workspace.left + panelWidth : width - workspace.left - panelWidth;
  tourNote.style.maxWidth = !mobile && (viewer || intro || card)
    ? `${sample ? panelWidth - 12 : Math.max(260, room - gap - margin - padding - 4)}px` : "";
  const noteWidth = tourNote.offsetWidth;
  const noteHeight = tourNote.offsetHeight;
  const stackedHeight = height - 2 * margin - noteHeight - gap - 2 * padding;
  const beside = !mobile && room >= noteWidth + gap + margin + padding;
  const previewHeight = beside ? height - 2 * (margin + padding) : stackedHeight;
  tourPreview.style.height = "";
  tourPreview.style.maxHeight = viewer ? `${Math.max(160, previewHeight)}px` : "";
  if (step === "blocks") {
    const signal = preview.querySelector(`[data-json-path="${tourBranchPath("signal")}"]`);
    const row = signal.getBoundingClientRect();
    const view = tourScroll.getBoundingClientRect();
    tourScroll.scrollTop += row.top - view.top + (row.height - tourScroll.clientHeight) / 2;
  }

  const pane = $("settings");
  if (card) {
    // On wide screens the note sits under the controls, leaving the full viewer free.
    if (sample) {
      const minPreview = { palette: 104, depth: 122, effects: 142, display: 116, syntax: 116 }[step];
      const cardHeight = Math.min(card.offsetHeight, Math.max(76, stackedHeight - minPreview - 18));
      const paneHeight = mobile ? cardHeight + 56 + 18 : stackedHeight;
      $("workspace").style.setProperty("--tour-height", `${paneHeight}px`);
      if (mobile) tourPreview.style.height = `${Math.max(minPreview, stackedHeight - cardHeight - 18)}px`;
    }
    const focus = step === "display" ? $("fontSize") : card.querySelector(".number-field.tour-focus");
    const center = focus?.offsetHeight && card.offsetHeight > pane.clientHeight;
    const rect = (center ? focus : card).getBoundingClientRect();
    const offset = Math.max(sample && !mobile ? 0 : 8, (pane.clientHeight - rect.height) / 2);
    pane.scrollTop += rect.top - pane.getBoundingClientRect().top - offset;
    if (sample) {
      tree = tourSampleTree(step, tourPreviewFrame.clientHeight);
      render();
    }
  }

  let bounds;
  if (step === "welcome") bounds = welcomeBounds();
  else if (step === "export") bounds = menu.getBoundingClientRect();
  else if (intro) {
    // The opening control starts at the left edge of the future sidebar.
    bounds = { top: workspace.top, left: workspace.left, right: workspace.left + panelWidth,
      height: Math.min(panel.offsetHeight, mobile ? stackedHeight : height - 2 * (margin + padding)) };
  } else if (card) {
    const rect = card.getBoundingClientRect();
    const box = pane.getBoundingClientRect();
    const top = Math.max(box.top, rect.top);
    const bottom = mobile && sample ? tourPreviewFrame.getBoundingClientRect().bottom : Math.min(box.bottom, rect.bottom);
    bounds = { top, left: rect.left, right: rect.right, height: bottom - top };
  } else bounds = tourPreview.getBoundingClientRect();

  const left = Math.max(margin, bounds.left - padding);
  const right = Math.min(width - margin, bounds.right + padding);
  const roomLeft = left - margin;
  const roomRight = width - margin - right;
  const stacked = sample || Math.max(roomLeft, roomRight) < noteWidth + gap;
  const above = stacked && step === "welcome" && bounds.top - padding >= noteHeight + gap + margin &&
    bounds.top + bounds.height + padding <= height - margin &&
    bounds.top + bounds.height + padding + gap + noteHeight > height - margin;
  const side = stacked ? (above ? "above" : "below") : roomRight >= roomLeft ? "right" : "left";
  const availableHeight = height - 2 * margin - (stacked ? noteHeight + gap : 0);
  const targetHeight = Math.min(bounds.height + 2 * padding, Math.max(12, availableHeight));
  const groupHeight = stacked ? targetHeight + gap + noteHeight : Math.max(targetHeight, noteHeight);
  const targetPageTop = window.scrollY + bounds.top - padding;
  const desiredTop = (height - groupHeight) / 2 + (stacked ? 0 : (groupHeight - targetHeight) / 2);
  const fits = bounds.top - padding >= margin && bounds.top - padding + (stacked && !above ? groupHeight : targetHeight) <= height - margin;
  if (!fits || step !== "welcome") {
    const scroll = sample && !mobile ? window.scrollY + workspace.top - margin : targetPageTop - desiredTop;
    window.scrollTo({ top: scroll, behavior: "instant" });
  }

  const top = Math.max(margin, targetPageTop - window.scrollY);
  const bottom = top + targetHeight;
  const noteLeft = stacked
    ? Math.max(margin, Math.min((left + right - noteWidth) / 2, width - margin - noteWidth))
    : side === "right" ? right + gap : left - gap - noteWidth;
  const noteTop = Math.min(height - noteHeight - margin, stacked
    ? (above ? top - gap - noteHeight : bottom + gap)
    : Math.max(margin, (top + bottom - noteHeight) / 2));
  let windowPath = "";
  if (sample && !mobile) {
    const view = tourPreviewFrame.getBoundingClientRect();
    windowPath = `M ${view.left + 5} ${view.top} H ${view.right - 5} V ${view.bottom} H ${view.left + 5} Z`;
  }
  tourNote.style.left = `${noteLeft}px`;
  tourNote.style.top = `${noteTop}px`;
  drawTourSpotlight(width, height, { left, top, right, bottom }, {
    left: noteLeft, right: noteLeft + noteWidth, top: noteTop,
  }, side, windowPath);
}

function clearTourDemo() {
  for (const timer of tourTimers) clearTimeout(timer);
  tourTimers.clear();
  cancelAnimationFrame(guideFrame);
  guideStops.length = 0;
  clearPaletteDrag();
  tourGlow.style.removeProperty("--drag-color");
  tourGlow.style.opacity = "0";
  tourRing?.cancel();
  tourRing = null;
  tourNoteAnimation?.cancel();
  tourGlow.getAnimations().forEach(animation => animation.cancel());
  sidebarFade.cancel();
  previewFade.cancel();
  document.body.classList.remove("tour-opening", "tour-sample");
  tourPreview.style.height = "";
  $("workspace").style.removeProperty("--tour-height");
  document.querySelectorAll(".tour-focus").forEach(el => el.classList.remove("tour-focus"));
  closeMenu();
}

// Resolve each target again as the panel slides, rows fold or a control is redrawn.
function guideAt(time, target, action, gesture = "tap", onFrame) {
  guideStops.push({ time, target, action, gesture, onFrame });
}

function playGuide() {
  if (reducedMotion.matches || !guideStops.length) return;
  const start = performance.now();
  let index = 0;
  let previous;
  let origin;
  let position;

  function center(stop, approaching = false) {
    const element = typeof stop.target === "string" ? document.querySelector(stop.target) : stop.target();
    if (!element?.getClientRects().length) return null;
    const control = approaching && element.closest(".effect-setting, .dual-range");
    if (control) {
      // Keep the label, value and thumb together on short screens.
      const pane = $("settings");
      const view = pane.getBoundingClientRect();
      const box = control.getBoundingClientRect();
      const top = control.matches(".dual-range") ? box.top - 36 : box.top;
      const delta = Math.max(0, box.bottom + 12 - view.bottom) + Math.min(0, top - 8 - view.top);
      if (delta) pane.scrollBy({ top: delta, behavior: "smooth" });
    }
    const rect = element.getBoundingClientRect();
    if (element.matches(".effect-range")) {
      // The centre of the 14px native thumb stops short of the track edges.
      const ratio = (element.valueAsNumber - Number(element.min)) / (element.max - element.min);
      return { x: rect.left + 7 + (rect.width - 14) * ratio, y: rect.top + rect.height / 2 };
    }
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function tick(now) {
    const time = now - start;
    previous?.onFrame?.(time - previous.time);
    const next = guideStops[index];
    const travel = next && Math.min(540, next.time - (previous?.time ?? 0) - 160);
    const moving = next && time >= next.time - travel;
    const destination = moving && center(next, !origin);
    if (destination) {
      // Start close to the first target. Subsequent trips begin at the last
      // visible position, even when the previous element has been removed.
      origin ??= position ?? { x: destination.x + (destination.x < innerWidth / 2 ? 48 : -48), y: destination.y + 24 };
      const progress = Math.min(1, 1 + (time - next.time) / travel);
      const ease = (1 - Math.cos(progress * Math.PI)) / 2;
      position = {
        x: origin.x + (destination.x - origin.x) * ease,
        y: origin.y + (destination.y - origin.y) * ease,
      };
      if (!previous) tourGlow.style.opacity = String(ease * .42);
    } else if (previous) {
      position = center(previous) ?? position;
    }
    if (position) {
      tourGlow.style.left = `${position.x}px`;
      tourGlow.style.top = `${position.y}px`;
      if (paletteDrag) showPaletteInsertion(position.x, position.y);
    }
    if (!next) {
      const fade = Math.max(0, Math.min(1, (time - previous.time - 1050) / 480));
      tourGlow.style.opacity = String(.42 * (1 + Math.cos(Math.PI * fade)) / 2);
      if (fade === 1) return;
    } else if (time >= next.time) {
      const hold = next.gesture === "hold" || next.gesture === "drag";
      if (next.gesture !== "hover") {
        tourGlow.animate({
          scale: hold ? [1, .77, 1.18, 1] : [1, .64, 1.2, 1],
          opacity: [.42, .62, .5, .42],
          offset: [0, hold ? .16 : .35, hold ? .82 : .72, 1],
          easing: "ease-in-out",
        }, { duration: hold ? (next.gesture === "drag" ? 1080 : 810) : 360 });
      }
      next.action?.();
      previous = next;
      origin = null;
      index++;
    }
    guideFrame = requestAnimationFrame(tick);
  }
  guideFrame = requestAnimationFrame(tick);
}

function tourAfter(delay, action) {
  if (!reducedMotion.matches) tourTimers.add(setTimeout(action, delay));
}

function demonstrateDepth() {
  const minus = $("depth-minus");
  const plus = $("depth-plus");
  function hold(button, level) {
    const ring = animatePress(button);
    tourRing = ring;
    ring.onfinish = () => {
      if (tourRing !== ring) return;
      ring.cancel();
      setMaxLevel(level);
    };
  }
  guideAt(750, "#depth-minus", () => hold(minus, 1), "hold");
  for (let level = 1; level <= 2; level++) {
    guideAt(1600 + level * 750, "#depth-plus", () => setMaxLevel(level + 1));
  }
  guideAt(3950, "#depth-plus", () => {
    // The first branches are already fully open at level three.
    const path = tourBranchPath(language === "fr" ? "mesures" : "measurements");
    const row = preview.querySelector(`[data-json-path="${path}"]`).getBoundingClientRect();
    const view = tourScroll.getBoundingClientRect();
    tourScroll.scrollTo({
      top: row.top - view.top - tourScroll.clientHeight / 4,
      // Leave room for both readings when the branch opens on a phone.
      left: row.left - view.left - Math.max(0, tourScroll.clientWidth - 310),
      behavior: "smooth",
    });
    hold(plus, fullModel.depth);
  }, "hold");
}

function demonstrateSearch() {
  const query = language === "fr" ? "mesures" : "measurements";
  function search(text) {
    lineSearch.value = text;
    applySearch();
  }
  function showTemperature() {
    const row = searchRows.get(searchMatches[searchIndex]?.lineNumber);
    const child = row?.querySelector(".graphic-row");
    if (!child) return;
    breadcrumb.show(child.dataset.jsonPath);
  }
  function revealChildren() {
    const value = preview.querySelector(".search-match .json-value");
    if (!value) return;
    const rect = value.getBoundingClientRect();
    const view = tourScroll.getBoundingClientRect();
    tourScroll.scrollLeft += Math.max(0, rect.right - view.right + 20);
  }
  if (reducedMotion.matches) {
    search(query);
    moveToResult(1);
    revealChildren();
    tourTimers.add(setTimeout(showTemperature, 100));
    return;
  }
  guideAt(650, "#line-search");
  for (let i = 1; i <= query.length; i++) {
    tourAfter(800 + i * 1200 / query.length, () => search(query.slice(0, i)));
  }
  tourAfter(2500, revealChildren);
  for (const delay of [2950, 4200]) {
    guideAt(delay, "#search-next", () => moveToResult(1));
  }
  tourAfter(5050, () => {
    const row = searchRows.get(searchMatches[searchIndex]?.lineNumber);
    const value = row?.querySelector(".json-value");
    if (!value) return;
    const rect = value.getBoundingClientRect();
    revealChildren();
    tourScroll.scrollTop += rect.top - tourScroll.getBoundingClientRect().top - 18;
  });
  guideAt(5700, () => searchRows.get(searchMatches[searchIndex]?.lineNumber)?.querySelector(".json-value"), showTemperature, "hover");
}

function demonstratePalette() {
  function repaint() {
    const blocks = [...preview.querySelectorAll(".graphic-block")];
    renderSettings();
    render();
    preview.querySelectorAll(".graphic-block").forEach((block, index) => {
      block.animate({ backgroundColor: [blocks[index].style.backgroundColor, block.style.backgroundColor] },
        { duration: 360, easing: "ease-in-out" });
    });
  }
  for (const [index, mode] of ["hybrid", "alternating", "interpolated"].entries()) {
    guideAt(1300 + index * 1550, `[name="palette-mode"][value="${mode}"]`, () => {
      config.paletteMode = mode;
      repaint();
    });
  }
  guideAt(6100, '[data-remove-color="1"]', () => {
    config.palette.splice(1, 1);
    repaint();
  });
  guideAt(7650, '[data-palette-hex="1"]', () => {
    const field = document.querySelector('[data-palette-hex="1"]');
    const color = "#FFAA57";
    field.classList.add("tour-focus");
    for (let i = 1; i <= color.length; i++) {
      tourAfter(i * 110, () => { field.value = color.slice(0, i); });
    }
    tourAfter(950, () => {
      config.palette[1] = color;
      repaint();
    });
  });
  guideAt(10000, '[data-palette-drag="2"]', () => {
    beginPaletteDrag(2);
    tourGlow.style.setProperty("--drag-color", config.palette[2]);
  }, "drag");
  guideAt(11000, '[data-palette-drag="0"]', () => {
    config.palette = movePaletteColor(config.palette, 2, 0).palette;
    tourGlow.style.removeProperty("--drag-color");
    repaint();
  }, "hover");
}

function updateTourProgress(label = t(tourSteps[tourStep].dataset.chapter)) {
  $("tour-progress").textContent = `${tourStep + 1} / ${tourEndIndex} · ${label}`;
}

function demonstrateSliders(step) {
  // Only repaint the sample. Rebuilding the viewer would interrupt the drag.
  let rendered;
  let rows;
  let grids;
  function repaint(key) {
    if (rendered !== model) {
      // Resizing the tour can replace the sample and all its rows.
      rendered = model;
      grids = preview.querySelectorAll(".graphic-grid");
      rows = [...preview.querySelectorAll(".graphic-block[data-json-path]")].map(block => ({
        block, index: model.lines.findIndex(line => line.path === block.dataset.jsonPath),
      }));
    }
    if (key === "shadowIntensity" || key === "shadowBlur") {
      const shadow = graphicShadow(config);
      for (const grid of grids) grid.style.boxShadow = shadow;
    } else {
      const frame = formatTree(tree, theme, { config, graphic: true });
      for (const { block, index } of rows) paintGraphicBlock(block, frame.lines[index], frame);
    }
  }

  function sweep(time, name, extreme, endpoint) {
    const key = name + (endpoint ?? "");
    const initial = config[key];
    const field = $(key).closest(".number-field");
    const handle = endpoint
      ? document.querySelector(`[data-intensity-range="${name}"] .${endpoint.toLowerCase()}`)
      : document.querySelector(`[data-effect-range="${name}"]`);
    function drag(at, from, to) {
      let finished = false;
      guideAt(at, () => handle, () => {
        if (from !== initial) return;
        field.classList.add("tour-focus");
        if (endpoint) {
          const level = endpoint === "Start" ? t("root") : `${t("level")} ${tree.height}`;
          updateTourProgress(`${t(endpoint)} (${level})`);
        }
      }, "drag", elapsed => {
        if (finished) return;
        const progress = Math.min(1, elapsed / 800);
        finished = progress === 1;
        if (finished && to === initial) {
          field.classList.remove("tour-focus");
          if (key === "transparencyEnd") updateTourProgress();
        }
        const amount = (1 - Math.cos(progress * Math.PI)) / 2;
        const value = Math.round(from + (to - from) * amount);
        if (value === config[key]) return;
        config[key] = value;
        if (endpoint) {
          $(key).value = value;
          updateIntensityRanges();
        } else updateEffectControls();
        repaint(key);
      });
    }
    drag(time, initial, extreme);
    drag(time + 1400, extreme, initial);
  }

  if (step === "depth") {
    // Compare the same gesture at opposite ends of the seven-level tree.
    for (const [i, name] of ["saturation", "brightness", "transparency"].entries()) {
      const time = 950 + i * 6400;
      const extreme = name === "brightness" ? 250 : 0;
      sweep(time, name, extreme, "Start");
      sweep(time + 3050, name, extreme, "End");
    }
    return;
  }

  function toggle(time, id, key, enabled) {
    guideAt(time, `#${id}`, () => {
      config[key] = enabled;
      $(id).checked = enabled;
      updateEffectControls();
      render();
    });
  }
  toggle(950, "level-shadows", "levelShadows", false);
  toggle(2250, "level-shadows", "levelShadows", true);
  sweep(3400, "shadowIntensity", 15);
  sweep(6800, "shadowBlur", 1);
  toggle(10200, "radial-gradients", "radialGradients", true);
  sweep(11400, "gradientIntensity", 0);
  toggle(14800, "radial-gradients", "radialGradients", false);
}

// Both ends of every comparison use the editor's renderer and the same branch.
function demonstrateSetting(step) {
  const original = config;
  const sample = structuredClone(config);
  let control;
  let second;
  let intermediate;
  if (step === "display") {
    sample.fontSize = 19;
    control = "#fontSize";
    intermediate = structuredClone(sample);
    sample.lineHeight = 28;
    second = "#lineHeight";
  } else if (step === "syntax") {
    sample.syntax[theme].key = theme === "dark" ? "#64F7FF" : "#0558BD";
    control = '[data-syntax-type="key"]';
    intermediate = structuredClone(sample);
    sample.syntax[theme].number = theme === "dark" ? "#FF99E4" : "#A31364";
    second = '[data-syntax-type="number"]';
  }
  function compare(next) {
    config = next;
    renderSettings();
    render();
  }
  guideAt(1100, control, () => compare(intermediate));
  guideAt(1950, second, () => compare(sample));
  guideAt(3350, second, () => compare(intermediate));
  guideAt(4200, control, () => compare(original));
}

function demonstrateStep(step) {
  if (step === "workspace") {
    guideAt(880, "#source-toggle", () => {
      document.body.classList.add("tour-opening");
      applySourcePanelVisibility(false);
    });
    guideAt(2100, "#source-tab", null, "hover");
  } else if (step === "settings") {
    guideAt(900, "#settings-tab", () => setSidebarMode("settings", { resetScroll: true }));
    guideAt(1850, ".config-card .help-trigger", null, "hover");
  } else if (step === "modes") {
    for (const [i, mode] of ["colored", "raw", "graphic"].entries()) {
      const radio = modes.querySelector(`[value="${mode}"]`);
      guideAt(1500 + 1700 * i, () => radio.parentElement, () => {
        radio.checked = true;
        changePreviewMode(mode);
      });
    }
  } else if (step === "blocks") {
    const path = tourBranchPath("signal");
    const parent = path.slice(0, path.lastIndexOf("."));
    function fold(folded) {
      collapsed.set(path, folded);
      render({ rebuildFullModel: false, animateFolds: true });
    }
    function copy() {
      const button = preview.querySelector(`[data-copy-path="${path}"]`);
      button.classList.add("tour-focus");
      breadcrumb.show(path, "branch");
    }
    if (reducedMotion.matches) copy();
    const toggle = `[data-collapse-path="${path}"]`;
    const icon = `[data-copy-path="${path}"]`;
    guideAt(760, `[data-collapse-path="${parent}"]`, () => breadcrumb.show(parent, "branch"), "hover");
    guideAt(1850, toggle, () => fold(true));
    guideAt(2820, icon, copy);
    guideAt(4200, toggle, () => fold(false));
    guideAt(5100, icon, copy);
  } else if (step === "levels") demonstrateDepth();
  else if (step === "search") demonstrateSearch();
  else if (step === "palette") demonstratePalette();
  else if (step === "depth" || step === "effects") demonstrateSliders(step);
  else if (document.body.classList.contains("tour-sample")) demonstrateSetting(step);
  else if (step === "export") {
    menu.hidden = false;
    exportToggle.setAttribute("aria-expanded", "true");
    for (const [index, option] of menu.querySelectorAll("[data-export]").entries()) {
      guideAt(850 + index * 1450, () => option.querySelector("strong"), () => {
        option.classList.add("tour-focus");
        tourAfter(1150, () => option.classList.remove("tour-focus"));
      }, "hover");
    }
  }
}

function prepareTourStep(step) {
  updateTourProgress();
  const card = tourCards[step];
  const sample = Boolean(card && step !== "share");
  document.body.classList.toggle("tour-sample", sample);
  config = freshConfig();
  if (sample) {
    if (step === "palette") {
      config.palette = ["#FF82B7", "#FFCA61", "#55E4BC", "#879DFF"];
      config.saturationEnd = 110;
      config.brightnessStart = theme === "dark" ? 155 : 110;
      config.brightnessEnd = theme === "dark" ? 210 : 150;
      config.fontSize = 12;
      config.lineHeight = 18;
    }
    if (step === "display" || step === "syntax") {
      config.lineHeight = 20;
      config.palette = ["#F9CAD9", "#D0D9FF", "#BAF4DF"];
    }
    if (step === "syntax") {
      config.fontSize = 15;
      config.syntax[theme].key = theme === "dark" ? "#FFD383" : "#8A3702";
      config.syntax[theme].number = theme === "dark" ? "#83FFE4" : "#036452";
    }
    if (step === "depth") {
      // Start both ends alike, so only the moving handle alters the hierarchy.
      config.palette = ["#78B8FA"];
      config.saturationStart = config.saturationEnd = theme === "dark" ? 150 : 100;
      config.brightnessStart = config.brightnessEnd = theme === "dark" ? 145 : 100;
      config.fontSize = 12;
      config.lineHeight = 19;
    }
    if (step === "effects") {
      config.paletteMode = "interpolated";
      config.palette = ["#B3B7FA", "#87DEDC", "#F8CFA7"];
      config.brightnessStart = config.brightnessEnd = theme === "dark" ? 205 : 125;
      config.saturationStart = config.saturationEnd = 70;
      config.levelShadows = true;
      config.radialGradients = false;
      config.shadowIntensity = config.gradientIntensity = 100;
      config.shadowBlur = 10;
      config.fontSize = 12;
      config.lineHeight = 17;
    }
  }
  graphic = true;
  maxLevel = step === "search" ? 2 : null;
  collapsed.clear();
  lineSearch.value = "";
  updateSearchControl();
  emptySource = step === "welcome";
  tree = emptySource ? null : tourSnapshot.example;
  setKeyOrder("source");
  fullModel = model = null;
  renderPreviewLines();
  const hidden = emptySource || step === "workspace" && !reducedMotion.matches;
  applySourcePanelVisibility(hidden);
  const settings = card || step === "settings" && reducedMotion.matches;
  setSidebarMode(settings ? "settings" : "source", { animate: false, resetScroll: true });
  renderSettings();
  // The settings examples are built once the viewer has its final size.
  if (!sample) render();
  tourScroll.scrollTo(0, 0);
  $("tour-repeat").hidden = reducedMotion.matches || ["welcome", "share"].includes(step);
  demonstrateStep(step);
  playGuide();
}

function showTourStep(index) {
  const previous = tourNote.getBoundingClientRect();
  clearTourDemo();
  tourStep = index;
  tourSteps.forEach((step, position) => { step.hidden = position !== index; });
  const title = tourSteps[index].querySelector("h2");
  const copy = tourSteps[index].querySelector("p");
  tourDialog.setAttribute("aria-labelledby", title.id);
  tourDialog.setAttribute("aria-describedby", copy.id);
  const { tourStep: step } = tourSteps[index].dataset;
  $("tour-previous").hidden = index === 0;
  document.body.dataset.tour = step;
  if (step === "end") {
    copy.textContent = t(tourSnapshot.emptySource
      ? "Paste your JSON or try the example to find a palette you like."
      : "Pick up where you left off. Your JSON and settings are unchanged.");
    $("tour-next").textContent = t(tourSnapshot.emptySource ? "Get started" : "Back to my JSON");
    $("tour-repeat").hidden = true;
  } else {
    $("tour-next").textContent = t("Next");
    prepareTourStep(step);
  }
  tourNote.scrollTop = 0;
  layoutTour();
  const offset = previous.left - tourNote.getBoundingClientRect().left;
  if (!reducedMotion.matches && step === "end") {
    tourNoteAnimation = tourNote.animate([
      { opacity: 0, transform: "translateY(10px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: 360, easing: "ease-in-out" });
  } else if (!reducedMotion.matches && previous.width && Math.abs(offset) > 120) {
    tourNoteAnimation = tourNote.animate([
      { opacity: 0, transform: `translateX(${Math.sign(offset) * 32}px)` },
      { opacity: 1, transform: "translateX(0)" },
    ], { duration: 240, easing: "ease-out" });
  }
  title.focus({ preventScroll: true });
}

function finishTour() {
  if (!tourSnapshot) return;
  const snapshot = tourSnapshot;
  clearTourDemo();
  window.removeEventListener("resize", layoutTour);
  $("tour-source").hidden = true;
  updateSize(input.value);
  tourPreview.style.maxHeight = "";
  delete document.body.dataset.tour;
  tourDialog.close();
  ({ config, graphic, maxLevel, collapsed, tree, emptySource,
    previousQuery, searchFolds, searchDepth, searchMatches, searchIndex } = snapshot);
  lineSearch.value = snapshot.query;
  setKeyOrder(snapshot.keyOrder);
  updateSearchControl();
  renderSettings();
  applySourcePanelVisibility(sourceHidden);
  setSidebarMode(snapshot.sidebarMode, { animate: false });
  if (!tree) {
    model = fullModel = null;
    renderPreviewLines();
    $("depth-status").textContent = "";
    updateAvailability();
    if (!emptySource) setStatus("Invalid JSON", "invalid");
  }
  render();
  updateConfigLink();
  document.body.classList.remove("tour-active");
  input.scrollTop = snapshot.sourceScroll;
  input.scrollLeft = snapshot.sourceScrollLeft;
  $("settings").scrollTop = snapshot.settingsScroll;
  sidebarScroll.source = snapshot.sourceScroll;
  sidebarScroll.settings = snapshot.settingsScroll;
  $("preview-scroll").scrollTop = snapshot.previewScroll;
  $("preview-scroll").scrollLeft = snapshot.previewScrollLeft;
  tourSnapshot = null;
  snapshot.focus?.focus({ preventScroll: true });
  window.scrollTo({ left: snapshot.scrollX, top: snapshot.scrollY, behavior: "instant" });
}

function startTour() {
  if (tourSnapshot || workspaceFullscreen || typeof tourDialog.showModal !== "function") return;
  sidebarFade.commit();
  previewFade.commit();
  // Finish a debounced edit before borrowing the preview for the example.
  if (!tree && !emptySource && $("error-message").hidden) update();
  cancelPress();
  const example = language === "fr" ? EXAMPLE_JSON_FR : EXAMPLE_JSON;
  $("tour-source").value = example;
  $("tour-source").hidden = false;
  updateSize(example);
  tourSnapshot = {
    example: parseJson(example),
    keyOrder,
    config, graphic, maxLevel, collapsed, tree, emptySource,
    previousQuery, searchFolds, searchDepth, searchMatches, searchIndex,
    query: lineSearch.value,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    focus: document.activeElement,
    sidebarMode,
    sourceScroll: sidebarMode === "source" ? input.scrollTop : sidebarScroll.source,
    sourceScrollLeft: input.scrollLeft,
    settingsScroll: sidebarMode === "settings" ? $("settings").scrollTop : sidebarScroll.settings,
    previewScroll: $("preview-scroll").scrollTop,
    previewScrollLeft: $("preview-scroll").scrollLeft,
  };
  collapsed = new Map();
  searchFolds = new Map();
  searchDepth = null;
  searchIndex = -1;
  closeMenu();
  closeHelp();
  $("toast").hidden = true;
  document.body.classList.add("tour-active");
  tourDialog.showModal();
  showTourStep(0);
  window.addEventListener("resize", layoutTour);
}

function advanceTour() {
  if (tourStep === tourEndIndex) finishTour();
  else showTourStep(tourStep + 1);
}

$("tour-replay").addEventListener("click", startTour);
$("tour-repeat").addEventListener("click", () => {
  clearTourDemo();
  prepareTourStep(tourSteps[tourStep].dataset.tourStep);
  layoutTour();
});
$("tour-next").addEventListener("click", advanceTour);
$("tour-previous").addEventListener("click", () => { if (tourStep > 0) showTourStep(tourStep - 1); });
$("tour-skip").addEventListener("click", finishTour);
let pressedTourBackdrop = false;
tourDialog.addEventListener("pointerdown", (event) => {
  pressedTourBackdrop = event.target === tourDialog && event.button === 0;
});
tourDialog.addEventListener("click", (event) => {
  const clickedBackdrop = pressedTourBackdrop && event.target === tourDialog;
  pressedTourBackdrop = false;
  if (clickedBackdrop) advanceTour();
});
tourDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  finishTour();
});

function refreshLanguage() {
  setKeyOrder(keyOrder);
  $("toast").hidden = true;
  showCopyFeedback(false);
  renderSettings();
  applyTheme();
  updateSearchControl();
  updateFullscreenButton();
  applySourcePanelVisibility(workspaceFullscreen ? fullscreenSourceHidden : sourceHidden);
  updateSize(input.value);
  if (!tree) {
    if (!$("error-message").hidden) update();
    else if (!emptySource) setStatus("Formatting…");
  }
}

// Each page hosts one viewer. Each host supplies its own preferences storage.
export function startViewer(options) {
  siteUrl = options.siteUrl;
  configStorage = options.storage;
  setupLanguage(refreshLanguage);
  update();
  return {
    openConfiguration,
    loadDocument,
    setTheme(value) { themeMode = value; applyTheme(); },
    watchPalette(callback) {
      onPaletteChange = callback;
      return [...config.palette];
    },
  };
}
