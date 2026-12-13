import { language, t } from "./language.mjs";
import { arrayIndexLabel } from "./engine.mjs";

// Follow the formatter's visible rows, retaining original positions even when
// the search excludes siblings. A closing delimiter needs no graphic of its own.
export function graphicTree(tree, lines) {
  const stack = [];
  let root = null;
  for (const line of lines) {
    if (line.kind === "close") {
      stack.pop();
      continue;
    }
    const parent = stack.at(-1);
    const index = Number(line.path.slice(line.path.lastIndexOf(".") + 1));
    const child = parent?.node.children[index];
    const node = child?.node ?? tree;
    const indexed = parent?.node.type === "array";
    const key = indexed ? arrayIndexLabel(index) : child ? JSON.parse(child.key) : null;
    const item = { node, line, key, indexed, children: [] };
    if (parent) parent.children.push(item);
    else root = item;
    if (line.kind === "open") stack.push(item);
  }
  return root;
}

export function labelOffset(top, bottom, height, viewTop, viewBottom) {
  if (bottom - top <= height) return 0;
  const middle = (Math.max(top, viewTop) + Math.min(bottom, viewBottom)) / 2;
  const limit = (bottom - top - height) / 2;
  return Math.max(-limit, Math.min(limit, middle - (top + bottom) / 2));
}

// CSS sticky alone would pin a label to an edge. Center it on the visible
// portion of its own row, measuring only slots currently in view.
export function createGraphicLabels(preview, header) {
  const scroll = preview.parentElement;
  const visible = new Set();
  let anchor = null;
  function releaseAnchor() {
    if (anchor) resize.unobserve(anchor.row);
    anchor = null;
  }
  function followFold() {
    if (!anchor) return;
    if (!anchor.row.classList.contains("graphic-moving")) { releaseAnchor(); return; }
    // A tall branch can start several screens above its sticky label. Only
    // move the viewport once the collapsing edge catches up with the label.
    const { row, centerY } = anchor;
    const { top, height } = row.getBoundingClientRect();
    const edge = top + height - 2 * centerY + scroll.getBoundingClientRect().top;
    const middle = top + height / 2 - centerY;
    scroll.scrollTop += Math.min(0, Math.max(edge, middle));
  }
  function center() {
    if (!visible.size) return;
    const { top } = scroll.getBoundingClientRect();
    const viewTop = Math.max(header.getBoundingClientRect().bottom, top);
    const viewBottom = Math.min(window.innerHeight, top + scroll.clientHeight);
    const positions = [];
    for (const slot of visible) {
      const bounds = slot.parentElement.getBoundingClientRect();
      const label = slot.firstElementChild;
      const dy = labelOffset(bounds.top, bounds.bottom, label.offsetHeight, viewTop, viewBottom);
      positions.push([label, dy]);
    }
    for (const [label, dy] of positions) label.style.translate = dy ? `0 ${dy}px` : "";
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && preview.contains(target)) visible.add(target);
      else {
        visible.delete(target);
        if (target.isConnected) target.firstElementChild.style.translate = "";
      }
    }
    center();
  });
  const resize = new ResizeObserver(() => { followFold(); center(); });
  resize.observe(scroll);
  resize.observe(preview);
  scroll.addEventListener("scroll", center, { passive: true });
  window.addEventListener("scroll", center, { passive: true });
  window.addEventListener("resize", center);
  return {
    reset() { releaseAnchor(); observer.disconnect(); visible.clear(); },
    follow(button, previousTop) {
      const row = button.closest(".graphic-row");
      if (row.getBoundingClientRect().top >= scroll.getBoundingClientRect().top) return;
      anchor = { row, centerY: previousTop + button.offsetHeight / 2 };
      resize.observe(row);
    },
    observe(slot) { observer.observe(slot); },
  };
}

function element(tag, className) {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

// Keep the type marks on the same 16 px grid as the copy icon they replace.
const typePaths = {
  object: "M6 2.5q-2.5 0-2.5 2.5v1q0 2-2 2 2 0 2 2v1q0 2.5 2.5 2.5M10 2.5q2.5 0 2.5 2.5v1q0 2 2 2-2 0-2 2v1q0 2.5-2.5 2.5",
  array: "M6.5 2.5h-3v11h3m3-11h3v11h-3",
  value: "M8 4.5 11.5 8 8 11.5 4.5 8Z",
};

function typeIcon(type) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "graphic-type system-text");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 16 16");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", typePaths[type] ?? typePaths.value);
  svg.append(path);
  return svg;
}

export function blockCount(type, count) {
  const unit = type === "array" ? (count === 1 ? "item" : "items") : (count === 1 ? "property" : "properties");
  return `${count.toLocaleString(language)} ${t(unit)}`;
}

export function paintGraphicBlock(block, line, model) {
  block.classList.add("graphic-block");
  block.style.backgroundColor = line.background;
  if (model.radialGradients && line.colored && model.gradientIntensity) {
    block.style.setProperty("--graphic-gradient",
      `radial-gradient(ellipse 85% 110% at 100% 100%, ${line.gradientEnd}, ${line.background} 100%)`);
    block.style.setProperty("--graphic-opacity", model.gradientIntensity / 100);
  } else {
    block.style.removeProperty("--graphic-gradient");
    block.style.removeProperty("--graphic-opacity");
  }
}

export function graphicShadow(model) {
  return model.levelShadows && model.shadowIntensity > 0
    ? `0 0 ${model.shadowBlur}px rgb(0 0 0 / ${model.shadowIntensity * .24}%)` : "none";
}

// Exports use the same tree and layout, without the editor's transient UI.
export function renderGraphic({ tree, lines, model, syntax, breadcrumb, labels,
  controlsFor, hits, highlightText, searchMarker, copyButton }) {
  const fragment = document.createDocumentFragment();
  const root = graphicTree(tree, lines);
  if (!root) return fragment;
  const shadow = graphicShadow(model);

  function centeredSlot(content) {
    const slot = element("div", "graphic-slot");
    slot.append(content);
    labels?.observe(slot);
    return slot;
  }

  function keySlot({ line, key, indexed, node }, fold) {
    const label = element("div", "graphic-label");
    const marker = copyButton ? copyButton(line, node) : element("span", "graphic-marker");
    label.append(marker);
    const text = element("span", indexed ? "json-key graphic-index" : "json-key");
    text.style.setProperty("--token-color", indexed || !key ? syntax.null : syntax.key);
    text.textContent = key || t("empty key");
    if (!key || indexed) text.classList.add("system-text");
    if (indexed) {
      breadcrumb?.registerIndex(line.path, text);
      marker.append(text);
    } else {
      marker.append(typeIcon(node.type));
      highlightText?.(text, hits.get(line)?.get(line.tokens[0]));
      breadcrumb?.registerKey(line.path, text, key);
      label.append(text);
    }
    if (fold) label.append(fold);
    return centeredSlot(label);
  }

  function draw(item, controls) {
    const { node, line, children } = item;
    const block = element("div", "graphic-value");
    if (item === root) paintGraphicBlock(block, line, model);
    if (item === root || (children.length && node.type === "object")) {
      block.style.boxShadow = shadow;
    }
    if (children.length) {
      block.classList.add("graphic-grid", `graphic-${node.type}`);
      children.forEach(child => {
        const row = element("div", "graphic-row");
        row.dataset.jsonPath = child.line.path;
        // A key and an array index occupy the same column inside their row.
        // Only array rows have individual contours and gaps.
        paintGraphicBlock(row, child.line, model);
        if (child.indexed) row.style.boxShadow = shadow;
        const childControls = controlsFor?.(row, child.line, child.node);
        const slot = keySlot(child, childControls?.toggle);
        searchMarker?.(row, slot.firstElementChild, child.line);
        row.append(slot, draw(child, childControls));
        breadcrumb?.registerRow(child.line, row);
        block.append(row);
      });
    } else if (controls?.count) {
      block.append(controls.count);
    } else {
      const text = element("span", "json-value");
      if (node.children) {
        text.textContent = node.children.length ? blockCount(node.type, node.children.length)
          : t(node.type === "array" ? "empty array" : "empty object");
        text.classList.add("system-text");
      } else {
        const value = node.type === "string" ? JSON.parse(node.text) : node.text;
        text.textContent = value || t("empty string");
        highlightText?.(text, hits.get(line)?.get(line.tokens.find(token => token.type === node.type)));
        if (!value) text.classList.add("system-text");
      }
      text.style.setProperty("--token-color", text.classList.contains("system-text") ? syntax.null : syntax[node.type]);
      breadcrumb?.registerValue(line.path, text);
      block.append(text);
    }
    return block;
  }

  const content = draw(root);
  content.classList.add("graphic-root");
  content.dataset.jsonPath = root.line.path;
  breadcrumb?.registerRow(root.line, content);
  if (!tree.children) searchMarker?.(content, content, root.line);
  fragment.append(content);
  return fragment;
}
