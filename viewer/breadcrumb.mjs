import { t } from "./language.mjs";
import { arrayIndexLabel } from "./engine.mjs";
import { foldTarget } from "./fold-motion.mjs";

// Resolve the formatter's positional paths against the original tree: duplicate
// keys and filtered array elements must keep their identity and position.
export function describePath(root, path, rootLabel = "root") {
  if (!root || !/^0(?:\.\d+)*$/.test(path)) return null;
  let node = root;
  let current = "0";
  const segments = [];
  for (const index of path.split(".").slice(1).map(Number)) {
    const child = node.children?.[index];
    if (!child) return null;
    current += `.${index}`;
    const array = node.type === "array";
    const key = array ? null : JSON.parse(child.key);
    // Quote ambiguous keys (including a literal "#3") and escaped whitespace.
    const label = array ? arrayIndexLabel(index)
      : !key || /^#\d+$/.test(key) || /[›>:\s]/.test(key) ? JSON.stringify(key) : key;
    segments.push({ path: current, label, array });
    node = child.node;
  }
  if (!segments.length) segments.push({ path: "0", label: rootLabel, array: false });
  const value = node.children
    ? node.type === "array" ? node.children.length ? "[…]" : "[]"
      : node.children.length ? "{…}" : "{}"
    : node.text;
  return { segments, value, type: node.type, text: `${segments.map(segment => segment.label).join(" › ")} : ${value}` };
}

export function createHoverDelay(activate, delay = 1500) {
  let target = null;
  let timer = null;
  function cancel() {
    clearTimeout(timer);
    timer = null;
    target = null;
  }
  return {
    enter(nextTarget, value) {
      if (target === nextTarget) return false;
      cancel();
      target = nextTarget;
      timer = setTimeout(() => { timer = null; activate(value); }, delay);
      return true;
    },
    cancel,
  };
}

export function createBreadcrumb(preview, footer, getTree, rootLabel) {
  const pathLabels = new Map();
  const values = new Map();
  const rows = [];
  const headers = new Map();
  const lineNumbers = new WeakMap();
  const keyNames = new Map();
  const matchingKeys = new Map();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let activePath = null;
  let activeMode = null;
  let activeLine = null;
  let highlighted = [];
  let markedRows = [];
  let pointer = null;
  let scrollFrame = 0;
  const hoverDelay = createHoverDelay(({ path, row }) => show(path, "path", row));
  const tip = document.createElement("span");
  tip.className = "type-tip";
  tip.setAttribute("aria-hidden", "true");
  preview.closest(".preview-panel").append(tip);
  const typeDelay = createHoverDelay(() => {
    if (!pointer) return;
    const type = footer.querySelector(".breadcrumb-type");
    if (!type) return;
    tip.textContent = type.textContent;
    const panel = tip.parentElement.getBoundingClientRect();
    const view = preview.parentElement.getBoundingClientRect();
    const x = Math.min(pointer.x + 12, view.right - tip.offsetWidth - 8);
    const y = pointer.y + 20 + tip.offsetHeight < view.bottom
      ? pointer.y + 20 : pointer.y - tip.offsetHeight - 8;
    tip.style.left = `${x - panel.left}px`;
    tip.style.top = `${y - panel.top}px`;
    tip.classList.add("is-active");
  }, 400);

  function hideType() {
    typeDelay.cancel();
    tip.classList.remove("is-active");
  }

  function clear(immediate = false, cancelHover = true) {
    const leaving = cancelHover && activePath !== null;
    if (cancelHover) {
      hoverDelay.cancel();
      hideType();
    }
    for (const key of highlighted) key.classList.remove("path-parent", "path-current");
    for (const row of markedRows) row.classList.remove("same-key", "path-ancestor", "branch-highlight");
    highlighted = [];
    markedRows = [];
    activePath = null;
    activeMode = null;
    footer.classList.remove("is-active");
    footer.setAttribute("aria-hidden", "true");
    if (immediate || reducedMotion.matches) footer.replaceChildren();
    else if (leaving) {
      // A same-frame exit has no fade. A later hover can interrupt one.
      const fade = footer.getAnimations().find(animation => animation.transitionProperty === "opacity");
      if (fade) fade.finished.then(finishFade, finishFade);
      else footer.replaceChildren();
    }
    footer.removeAttribute("title");
    footer.removeAttribute("aria-label");
  }

  function finishFade() {
    if (activePath === null && !footer.getAnimations().length) footer.replaceChildren();
  }

  function show(path, mode = "path", row = headers.get(path)) {
    const line = lineNumbers.get(row);
    if (path === activePath && mode === activeMode && line === activeLine) return;
    clear(false, false);
    const graphic = preview.classList.contains("graphic");
    const description = describePath(getTree(), path, rootLabel());
    if (!description) return;
    activePath = path;
    activeMode = mode;
    activeLine = line;
    const trail = document.createElement("span");
    trail.className = "breadcrumb-trail";
    const ancestors = document.createElement("span");
    ancestors.className = "breadcrumb-ancestors";
    trail.append(ancestors);
    description.segments.forEach((segment, index) => {
      const last = index === description.segments.length - 1;
      if (index) {
        const separator = document.createElement("span");
        separator.className = "breadcrumb-separator";
        separator.textContent = " › ";
        (last ? trail : ancestors).append(separator);
      }
      const label = document.createElement("span");
      label.className = segment.array ? "breadcrumb-index" : "breadcrumb-key";
      if (last) label.classList.add("breadcrumb-leaf");
      label.textContent = segment.label;
      (last ? trail : ancestors).append(label);
      const pathLabel = pathLabels.get(segment.path);
      if (pathLabel && mode === "path") {
        pathLabel.classList.add(segment.path === path ? "path-current" : "path-parent");
        highlighted.push(pathLabel);
      }
    });
    const selectedValue = values.get(path);
    if (selectedValue && mode === "path") {
      selectedValue.classList.add("path-current");
      highlighted.push(selectedValue);
    }
    if (mode === "path") {
      let ancestor = path;
      while (ancestor.includes(".")) {
        ancestor = ancestor.slice(0, ancestor.lastIndexOf("."));
        const row = headers.get(ancestor);
        if (row) { row.classList.add("path-ancestor"); markedRows.push(row); }
      }
      for (const key of matchingKeys.get(keyNames.get(path)) ?? []) {
        const row = key.closest(".json-row, .graphic-row");
        row.classList.add("same-key");
        markedRows.push(row);
      }
    } else if (mode === "branch" && graphic) {
      // One overlay covers the entire subtree without compounding its tint.
      const row = headers.get(path);
      if (row) { row.classList.add("branch-highlight"); markedRows.push(row); }
    } else if (mode === "branch") {
      // Use the copied block's indentation on every row, including descendants.
      const indents = headers.get(path)?.querySelectorAll(".indent") ?? [];
      const inset = [...indents].reduce((sum, indent) => sum + indent.textContent.length, 0);
      preview.style.setProperty("--branch-inset", `${inset}ch`);
      for (const entry of rows) {
        if (entry.path !== path && !entry.path.startsWith(`${path}.`)) continue;
        entry.row.classList.add("branch-highlight");
        markedRows.push(entry.row);
      }
    }
    const colon = document.createElement("span");
    colon.className = "breadcrumb-separator";
    colon.textContent = " : ";
    const value = document.createElement("span");
    value.className = "breadcrumb-value";
    value.textContent = description.value;
    const type = document.createElement("span");
    type.className = "breadcrumb-type system-text";
    type.textContent = t(description.type);
    const number = document.createElement("span");
    number.className = "breadcrumb-line";
    number.textContent = line ? " (" + line + ")" : "";
    footer.replaceChildren(trail, colon, value, type, number);
    footer.classList.add("is-active");
    footer.removeAttribute("aria-hidden");
    const title = `${description.text} · ${type.textContent}${number.textContent}`;
    footer.title = title;
    footer.setAttribute("aria-label", title);
  }

  function updateTarget(target) {
    const typed = target?.closest?.(".json-key, .json-value");
    if (typed && pointer && !target.closest("button, [inert]")) {
      if (typeDelay.enter(typed)) tip.classList.remove("is-active");
    } else hideType();
    const copy = target?.closest?.("[data-copy-path]");
    if (copy && preview.contains(copy) && !copy.closest("[inert]")) {
      hoverDelay.cancel();
      show(copy.dataset.copyPath, "branch", copy.closest(".json-row, .graphic-row, .graphic-root"));
      return;
    }
    const token = foldTarget(target) ?? target?.closest?.("[data-json-path]");
    if (token && preview.contains(token) && !token.closest("[inert]")) {
      const row = token.closest(".json-row, .graphic-row, .graphic-root");
      const path = token.dataset.jsonPath;
      if (hoverDelay.enter(row, { path, row })) show(path, "breadcrumb", row);
    }
    else clear();
  }
  function trackPointer(event) {
    if (event.pointerType === "touch") {
      pointer = null;
      clear();
      return;
    }
    pointer = { x: event.clientX, y: event.clientY };
    updateTarget(event.target);
  }
  preview.parentElement.addEventListener("pointerover", trackPointer);
  preview.parentElement.addEventListener("pointermove", trackPointer);
  preview.addEventListener("pointerout", event => updateTarget(event.relatedTarget));
  preview.parentElement.addEventListener("pointerleave", () => {
    pointer = null;
    clear();
  });
  preview.parentElement.addEventListener("scroll", () => {
    clear();
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => {
      if (!pointer) return;
      updateTarget(document.elementFromPoint(pointer.x, pointer.y));
    });
  }, { passive: true });
  window.addEventListener("blur", () => { pointer = null; clear(); });
  preview.addEventListener("focusin", event => {
    if (event.target.matches("[data-copy-path]")) updateTarget(event.target);
  });
  preview.addEventListener("focusout", () => {
    clear();
    if (pointer) updateTarget(document.elementFromPoint(pointer.x, pointer.y));
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") clear();
  });
  return {
    show,
    reset() {
      cancelAnimationFrame(scrollFrame); pointer = null; clear(true);
      pathLabels.clear(); values.clear(); keyNames.clear(); matchingKeys.clear(); headers.clear(); rows.length = 0;
    },
    // An index belongs to its own path, never to a group of equally named keys.
    registerIndex(path, label) { pathLabels.set(path, label); },
    registerKey(path, key, name = JSON.parse(key.textContent)) {
      pathLabels.set(path, key);
      keyNames.set(path, name);
      if (!matchingKeys.has(name)) matchingKeys.set(name, []);
      matchingKeys.get(name).push(key);
    },
    registerValue(path, value) { values.set(path, value); },
    registerRow({ path, kind, lineNumber }, row) {
      lineNumbers.set(row, lineNumber);
      rows.push({ path, row });
      if (kind !== "close") headers.set(path, row);
    },
  };
}
