import { formatTree, parseJson } from "./viewer/engine.mjs";
import { renderGraphic } from "./viewer/graphic.mjs";
import { foldControls, renderText } from "./viewer/preview.mjs";
import { bindFoldActions, createFoldMotion } from "./viewer/fold-motion.mjs";
import { buildSurfaces, surfaceMarkup } from "./viewer/surfaces.mjs";
import { t } from "./viewer/language.mjs";

// A read-only instance has its own document and folds. It never writes editor preferences.
export function createJsonWidget(host, { wrap = false } = {}) {
  let tree, order;
  const preview = document.createElement("div");
  preview.className = "json-preview";
  preview.setAttribute("role", "region");
  host.replaceChildren(preview);
  const replace = createFoldMotion(preview);
  const collapsed = new Map();
  let options;
  let model;

  // A paragraph in the full-page view may take several visual lines.
  // Keep the original line numbers, resizing the shared surfaces to match.
  function fitText() {
    if (!model || options.mode === "graphic" || !preview.offsetWidth) return;
    const rows = preview.querySelectorAll(".json-row");
    const painted = [];
    rows.forEach((row, i) => {
      const height = Math.round(row.offsetHeight / model.lineHeight);
      for (let n = 0; n < height; n++) painted.push(model.lines[i]);
    });
    preview.querySelector(".surface-layer").innerHTML = surfaceMarkup(buildSurfaces(painted), model);
  }
  if (wrap) {
    host.classList.add("wrap-text");
    new ResizeObserver(fitText).observe(preview);
  }

  function draw(animate = false) {
    const { mode, theme, config } = options;
    const graphic = mode === "graphic";
    model = formatTree(tree, theme, { config: { ...config, hierarchicalColors: true }, graphic, collapsed });
    preview.classList.toggle("graphic", graphic);
    preview.classList.toggle("hierarchy-off", mode === "raw");
    preview.setAttribute("aria-label", t(graphic ? "Graphical JSON preview" : mode === "raw"
      ? "Formatted JSON with syntax highlighting only" : "Formatted JSON with hierarchical colors"));
    preview.style.setProperty("--code-font-size", model.fontSize + "px");
    preview.style.setProperty("--code-line-height", model.lineHeight + "px");
    preview.style.setProperty("--system-color", config.syntax[theme].null);
    preview.style.setProperty("--surface-radius", (model.roundedLines ? Math.min(model.cornerRadius, model.lineHeight / 2) : 0) + "px");
    const controlsFor = (row, line, node) => line.container && line.path !== "0"
      ? foldControls(row, line, node, graphic) : null;
    const props = { tree, model, lines: model.lines, controlsFor };
    if (graphic) {
      const fragment = renderGraphic({ ...props, syntax: config.syntax[theme] });
      replace(fragment, [], model, { graphic, animate, order });
    } else {
      const { fragment, gutterWidth } = renderText({ ...props, preview, theme });
      replace(fragment, model.lines, { ...model, gutterWidth }, { animate: animate && !wrap, order });
      if (wrap) fitText();
    }
  }

  bindFoldActions(preview, button => {
    const path = button.dataset.collapsePath;
    collapsed.set(path, button.getAttribute("aria-expanded") === "true");
    draw(true);
    preview.querySelector('[data-collapse-path="' + path + '"]')?.focus({ preventScroll: true });
  });

  return function update(settings) {
    if (!options || settings.data !== options.data) {
      tree = parseJson(JSON.stringify(settings.data));
      order = formatTree(tree).lines;
      collapsed.clear();
    }
    options = settings;
    draw();
  };
}
