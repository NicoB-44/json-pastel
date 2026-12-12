import { t } from "./language.mjs";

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
    const key = indexed ? `#${index}` : child ? JSON.parse(child.key) : null;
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
  function center() {
    if (!visible.size) return;
    const { top } = scroll.getBoundingClientRect();
    const viewTop = Math.max(header.getBoundingClientRect().bottom, top);
    const viewBottom = Math.min(window.innerHeight, top + scroll.clientHeight);
    const positions = [];
    for (const slot of visible) {
      const bounds = slot.getBoundingClientRect();
      const label = slot.firstElementChild;
      const dy = labelOffset(bounds.top, bounds.bottom, label.offsetHeight, viewTop, viewBottom);
      positions.push([label, dy]);
    }
    for (const [label, dy] of positions) label.style.translate = dy ? `0 ${dy}px` : "";
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && preview.contains(target)) visible.add(target);
      else visible.delete(target);
    }
    center();
  });
  const resize = new ResizeObserver(center);
  resize.observe(scroll);
  resize.observe(preview);
  scroll.addEventListener("scroll", center, { passive: true });
  window.addEventListener("scroll", center, { passive: true });
  window.addEventListener("resize", center);
  return {
    reset() { observer.disconnect(); visible.clear(); },
    observe(slot) { observer.observe(slot); },
  };
}

function element(tag, className) {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

export function renderGraphic({ tree, lines, model, syntax, breadcrumb, labels, searchTerm, blockCount, foldButton }) {
  const fragment = document.createDocumentFragment();
  const root = graphicTree(tree, lines);
  if (!root) return fragment;
  const shadow = model.levelShadows && model.shadowIntensity > 0
    ? `0 0 ${model.shadowBlur}px rgb(0 0 0 / ${model.shadowIntensity * .24}%)` : "none";

  function keySlot(item) {
    const { line, key, indexed } = item;
    const slot = element("div", "graphic-slot");
    const label = element("div", "graphic-label");
    if (line.container && !searchTerm) label.append(foldButton(line, item.node, key));
    const text = element("span", indexed ? "json-key graphic-index" : "json-key");
    text.style.setProperty("--token-color", indexed ? syntax.punctuation : syntax.key);
    text.textContent = key || t("empty key");
    if (!key) text.classList.add("graphic-empty");
    if (!indexed) breadcrumb.registerKey(line.path, text, key);
    label.append(text);
    slot.append(label);
    labels.observe(slot);
    return slot;
  }

  function draw(item) {
    const { node, line, children, indexed } = item;
    const block = element("div", "graphic-value");
    if (node.children || indexed || item === root) {
      block.classList.add("graphic-block");
      block.style.backgroundColor = line.background;
      if (line.shadowed) block.style.boxShadow = shadow;
      if (model.radialGradients && line.colored && model.gradientIntensity) {
        block.style.setProperty("--graphic-gradient",
          `radial-gradient(ellipse 85% 110% at 100% 100%, ${line.gradientEnd}, ${line.background} 100%)`);
        block.style.setProperty("--graphic-opacity", model.gradientIntensity / 100);
      }
    }
    if (children.length) {
      block.classList.add("graphic-grid", `graphic-${node.type}`);
      children.forEach((child, i) => {
        const row = element("div", "graphic-row");
        row.dataset.jsonPath = child.line.path;
        if (searchTerm && child.line.text.toLowerCase().includes(searchTerm)) row.classList.add("graphic-match");
        const value = draw(child);
        if (!child.indexed && child.node.children) {
          if (children[i - 1]?.node.children) value.classList.add("join-above");
          if (children[i + 1]?.node.children) value.classList.add("join-below");
        }
        row.append(keySlot(child), value);
        breadcrumb.registerRow(child.line.path, row, child.line.kind);
        block.append(row);
      });
    } else {
      const text = element("span", "json-value");
      if (node.children) {
        text.textContent = node.children.length ? blockCount(node.type, node.children.length)
          : t(node.type === "array" ? "empty array" : "empty object");
        text.classList.add("graphic-empty");
      } else {
        const value = node.type === "string" ? JSON.parse(node.text) : node.text;
        text.textContent = value || t("empty string");
        if (!value) text.classList.add("graphic-empty");
      }
      text.style.setProperty("--token-color", syntax[node.type] ?? syntax.null);
      text.title = node.children ? text.textContent : node.text;
      breadcrumb.registerValue(line.path, text);
      block.append(text);
    }
    return block;
  }

  const wrapper = element("div", "graphic-root");
  wrapper.dataset.jsonPath = root.line.path;
  if (root.line.container && !searchTerm) wrapper.append(foldButton(root.line, tree, t("root")));
  wrapper.append(draw(root));
  fragment.append(wrapper);
  return fragment;
}
