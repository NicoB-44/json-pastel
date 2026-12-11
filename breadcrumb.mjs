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
    const label = array ? `#${index + 1}`
      : !key || /^#\d+$/.test(key) || /[›>:\s]/.test(key) ? JSON.stringify(key) : key;
    segments.push({ path: current, label, array });
    node = child.node;
  }
  if (!segments.length) segments.push({ path: "0", label: rootLabel, array: false });
  const value = node.children
    ? node.type === "array" ? node.children.length ? "[…]" : "[]"
      : node.children.length ? "{…}" : "{}"
    : node.text;
  return { segments, value, text: `${segments.map(segment => segment.label).join(" › ")} : ${value}` };
}

export function createBreadcrumb(preview, footer, getTree, rootLabel) {
  const keys = new Map();
  const values = new Map();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let activePath = null;
  let highlighted = [];
  let pointer = null;
  let scrollFrame = 0;

  function clear(immediate = false) {
    for (const key of highlighted) key.classList.remove("path-parent", "path-current");
    highlighted = [];
    activePath = null;
    footer.classList.remove("is-active");
    footer.setAttribute("aria-hidden", "true");
    if (immediate || reducedMotion.matches) footer.replaceChildren();
    footer.removeAttribute("title");
    footer.removeAttribute("aria-label");
  }

  // The hover state ends immediately. Only its last painted frame fades out;
  // entering another token always replaces it, without a retention timer.
  footer.addEventListener("transitionend", event => {
    if (event.target === footer && event.propertyName === "opacity" && activePath === null) footer.replaceChildren();
  });

  function show(path) {
    if (path === activePath) return;
    clear();
    const description = describePath(getTree(), path, rootLabel());
    if (!description) return;
    activePath = path;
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
      const key = keys.get(segment.path);
      if (key) {
        key.classList.add(segment.path === path ? "path-current" : "path-parent");
        highlighted.push(key);
      }
    });
    const selectedValue = values.get(path);
    if (selectedValue) {
      selectedValue.classList.add("path-current");
      highlighted.push(selectedValue);
    }
    const colon = document.createElement("span");
    colon.className = "breadcrumb-separator";
    colon.textContent = " : ";
    const value = document.createElement("span");
    value.className = "breadcrumb-value";
    value.textContent = description.value;
    footer.replaceChildren(trail, colon, value);
    footer.classList.add("is-active");
    footer.removeAttribute("aria-hidden");
    footer.title = description.text;
    footer.setAttribute("aria-label", description.text);
  }

  function updateTarget(target) {
    const token = target?.closest?.("[data-json-path]");
    if (token && preview.contains(token) && !token.closest("[inert]")) show(token.dataset.jsonPath);
    else if (activePath !== null) clear();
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
  return {
    reset() { cancelAnimationFrame(scrollFrame); pointer = null; clear(true); keys.clear(); values.clear(); },
    registerKey(path, key) { keys.set(path, key); },
    registerValue(path, value) { values.set(path, value); },
  };
}
