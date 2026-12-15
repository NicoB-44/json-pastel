import { t } from "./language.mjs";
import { standaloneHtml } from "./engine.mjs";
import { blockCount, renderGraphic } from "./graphic.mjs";

// Only the shared graphic stylesheet travels with the document. No editor
// controls, page styles, scripts or external resources are copied from the tab.
function layoutCSS() {
  const { sheet } = document.getElementById("graphic-styles");
  return [...sheet.cssRules].map(rule => rule.cssText).join("\n");
}

function exportGrid({ tree, model, syntax, theme }, controlsFor) {
  const grid = document.createElement("div");
  grid.className = "graphic graphic-export";
  grid.style.setProperty("--code-font-size", `${model.fontSize}px`);
  grid.style.setProperty("--code-line-height", `${model.lineHeight}px`);
  grid.style.setProperty("--surface-radius", `${model.roundedLines ? Math.min(model.cornerRadius, model.lineHeight / 2) : 0}px`);
  grid.style.setProperty("--system-color", syntax.null);
  grid.style.setProperty("--text", theme === "dark" ? "#f1f0f4" : "#242731");
  grid.append(renderGraphic({ tree, lines: model.lines, model, syntax, controlsFor }));
  return grid;
}

// Self-contained so that it can also run in the downloaded file.
function setExpanded(button, expanded) {
  const row = button.closest(".graphic-row");
  const count = row.querySelector(":scope > .fold-count");
  row.querySelector(":scope > .graphic-grid").hidden = !expanded;
  count.hidden = expanded;
  button.setAttribute("aria-expanded", String(expanded));
  button.title = expanded ? button.dataset.collapse : button.dataset.expand;
  button.setAttribute("aria-label", button.title);
}

function bindExportFolds() {
  document.addEventListener("click", event => {
    const control = event.target.closest("button");
    if (!control) return;
    const button = control.closest(".graphic-row").querySelector(".fold-toggle");
    setExpanded(button, button.getAttribute("aria-expanded") !== "true");
    if (control !== button) button.focus({ preventScroll: true });
  });
}

export function graphicHtml(snapshot, collapsed) {
  const grid = exportGrid(snapshot, (row, line, node) => {
    if (!line.container) return null;
    const { label, count } = line.container;
    const toggle = document.createElement("button");
    toggle.className = "fold-toggle";
    toggle.dataset.collapsePath = line.path;
    toggle.dataset.count = blockCount(node.type, count);
    const name = `${label || t("empty key")} — ${toggle.dataset.count}`;
    toggle.dataset.collapse = `${t("Collapse")} ${name}`;
    toggle.dataset.expand = `${t("Expand")} ${name}`;
    return { toggle };
  });
  for (const toggle of grid.querySelectorAll(".fold-toggle")) {
    const count = document.createElement("button");
    count.className = "fold-count";
    count.textContent = toggle.dataset.count;
    count.setAttribute("aria-label", toggle.dataset.expand);
    toggle.closest(".graphic-row").append(count);
    setExpanded(toggle, !collapsed.get(toggle.dataset.collapsePath));
  }
  return standaloneHtml(snapshot.model, snapshot.theme, {
    styles: layoutCSS(),
    content: grid.outerHTML,
    script: `${setExpanded.toString()}\n(${bindExportFolds.toString()})();`,
  });
}

// Measure an expanded grid independently of the visible scroll position,
// temporary search results and any fold animation still running.
export function graphicImage(snapshot) {
  const grid = exportGrid(snapshot);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;inset:0 auto auto 0;visibility:hidden;pointer-events:none;width:max-content;min-width:576px;max-width:1280px";
  host.append(grid);
  document.body.append(host);
  try {
    const bounds = grid.getBoundingClientRect();
    return { grid, width: Math.ceil(bounds.width), height: Math.ceil(bounds.height) };
  } finally {
    host.remove();
  }
}

export async function drawGraphicImage(context, { grid, width, height }, scale) {
  // Rasterize the same HTML at output resolution. The embedded stylesheet
  // and type icons are local, and all JSON strings are DOM text nodes.
  const style = document.createElement("style");
  style.textContent = layoutCSS();
  grid.prepend(style);
  // JSON can encode isolated surrogates and control characters forbidden in XML.
  const xml = new XMLSerializer().serializeToString(grid)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, "\ufffd");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${(width + 64) * scale}" height="${(height + 64) * scale}" viewBox="0 0 ${width + 64} ${height + 64}">
<foreignObject x="32" y="32" width="${width}" height="${height}" overflow="visible">${xml}</foreignObject></svg>`;
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  context.drawImage(image, 0, 0, width + 64, height + 64);
}
