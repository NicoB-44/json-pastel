import { t } from "./language.mjs";
import { neutralTextBackground, nodeAtPath } from "./engine.mjs";
import { blockCount } from "./graphic.mjs";
import { linkFoldSpace } from "./fold-motion.mjs";
import { lineNumberWidth } from "./source.mjs";
import { buildSurfaces, surfaceLayerStyle, surfaceMarkup } from "./surfaces.mjs";

export function foldControls(row, line, node, graphic) {
  const { expanded, count, label } = line.container;
  const summary = blockCount(node.type, count);
  const title = `${t(expanded ? "Collapse" : "Expand")} ${label || t("empty key")} — ${summary}`;
  row.classList.add("foldable");
  function control(className, text) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `fold-control ${className}`;
    button.setAttribute("aria-expanded", String(expanded));
    button.title = title;
    button.setAttribute("aria-label", title);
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

// Both the editor and embedded examples paint the same nested surfaces.
// Search, breadcrumbs and clipboard controls belong to the full editor.
export function renderText({ preview, tree, lines, model, theme, totalLines = lines.length,
  controlsFor, breadcrumb, searchMarker, highlightText, hits, copyButton }) {
  const actionWidth = 20;
  const numberWidth = lineNumberWidth(totalLines);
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
    searchMarker?.(row, number, line);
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
      highlightText?.(span, hits.get(line)?.get(token));
      if (token.type === "key") {
        span.className = "json-key";
        span.style.setProperty("--token-color", token.color);
        breadcrumb?.registerKey(line.path, span);
      } else if (token.type !== "punctuation" || /^[{\[]/.test(token.text)) {
        span.className = "json-value";
        span.style.setProperty("--token-color", token.color);
        breadcrumb?.registerValue(line.path, span);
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
    if (node && copyButton) {
      row.classList.add("has-branch-copy");
      row.prepend(copyButton(line, node));
    }
    breadcrumb?.registerRow(line, row);
    fragment.append(row);
  });
  return { fragment, gutterWidth };
}
