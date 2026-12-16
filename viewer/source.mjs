import { MAX_LENGTH } from "./engine.mjs";

// Walk the original tree, independently of sorting, folding and search.
// A zero indent removes only whitespace between JSON tokens.
export function formatSource(root, indent) {
  const parts = [];
  let length = 0;
  function append(text) {
    length += text.length;
    if (length > MAX_LENGTH) throw new RangeError("Indentation would exceed the 1,000,000-character limit.");
    parts.push(text);
  }
  function visit(node, depth) {
    if (!node.children) return append(node.text);
    const object = node.type === "object";
    append(object ? "{" : "[");
    node.children.forEach(({ key, node: child }, index) => {
      if (index) append(",");
      if (indent) append("\n" + " ".repeat(indent * (depth + 1)));
      if (object) {
        append(key);
        append(indent ? ": " : ":");
      }
      visit(child, depth + 1);
    });
    if (indent && node.children.length) append("\n" + " ".repeat(indent * depth));
    append(object ? "}" : "]");
  }
  visit(root, 0);
  return parts.join("");
}

export function lineNumberWidth(count) {
  return Math.max(20, String(count).length * 6 + 2);
}

export function lineStarts(source) {
  const starts = [0];
  for (let i = source.indexOf("\n"); i !== -1; i = source.indexOf("\n", i + 1)) starts.push(i + 1);
  return starts;
}

// Keep native textarea editing. Measure the same wrapped text in one hidden
// text node, so even huge sources only need DOM labels for the visible lines.
export function bindSourceLines(input, message, goToError) {
  const overlay = input.parentElement.querySelector(".source-overlay");
  const mirror = overlay.querySelector(".source-measure");
  const gutter = overlay.querySelector(".source-lines");
  const issue = overlay.querySelector(".source-error");
  const marker = issue.querySelector("button");
  const highlight = issue.querySelector(".source-highlight");
  const character = issue.querySelector("mark");
  const range = document.createRange();
  let starts = [], error, pending, reveal;

  function draw() {
    pending = null;
    if (!input.clientWidth || !starts.length) return;
    const origin = mirror.getBoundingClientRect();
    const height = input.clientHeight;
    const lineHeight = parseFloat(getComputedStyle(input).lineHeight);
    function rectAt(offset) {
      range.setStart(mirror.firstChild, offset);
      range.setEnd(mirror.firstChild, offset + 1);
      return range.getClientRects()[0];
    }
    function topAt(index) {
      const rect = rectAt(starts[index]);
      return rect.top - origin.top + (rect.height - lineHeight) / 2;
    }
    const rect = error ? rectAt(error.position) : null;
    if (reveal && rect) {
      const y = rect.top - origin.top;
      if (y < input.scrollTop + lineHeight || y + lineHeight > input.scrollTop + height) {
        input.scrollTop = y - (height - rect.height) / 2;
      }
    }
    reveal = false;
    const scroll = input.scrollTop;
    let low = 0, high = starts.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (topAt(mid) + lineHeight < scroll) low = mid + 1;
      else high = mid;
    }
    const labels = document.createDocumentFragment();
    for (let i = low; i < starts.length; i++) {
      const top = topAt(i) - scroll;
      if (top > height) break;
      const label = document.createElement("span");
      label.textContent = i + 1;
      label.style.top = top + "px";
      label.className = "line-number";
      labels.append(label);
    }
    gutter.replaceChildren(labels);
    issue.hidden = !rect;
    if (rect) {
      const top = topAt(error.line - 1);
      let bottom;
      if (error.line < starts.length) bottom = topAt(error.line);
      else {
        const last = rectAt(mirror.firstChild.length - 1);
        bottom = last.top - origin.top + (last.height + lineHeight) / 2;
      }
      const y = rect.top - origin.top - scroll;
      marker.style.top = y + (rect.height - lineHeight) / 2 + "px";
      highlight.style.top = top - scroll + "px";
      highlight.style.height = bottom - top + "px";
      character.style.left = rect.left - origin.left - input.scrollLeft + "px";
      character.style.top = y + "px";
      character.style.width = Math.max(7, rect.width) + "px";
      character.style.height = rect.height + "px";
    }
  }
  function schedule() {
    pending ??= requestAnimationFrame(draw);
  }
  function revealError() {
    reveal = true;
    schedule();
  }
  message.addEventListener("pointerenter", revealError);
  message.addEventListener("focusin", revealError);
  marker.addEventListener("focus", revealError);
  marker.addEventListener("click", () => { if (error) goToError(error.position); });
  input.addEventListener("scroll", schedule, { passive: true });
  new ResizeObserver(schedule).observe(input);
  return {
    reset(source) {
      error = null;
      reveal = false;
      input.removeAttribute("aria-invalid");
      issue.hidden = true;
      const show = source.length > 0 && source.length <= MAX_LENGTH;
      overlay.hidden = !show;
      starts = show ? lineStarts(source) : [];
      // A zero-width sentinel gives EOF and an empty final line a measurable box.
      mirror.textContent = show ? source + "\u200b" : "";
      input.parentElement.style.setProperty("--line-number-width", lineNumberWidth(starts.length) + "px");
      schedule();
    },
    mark(problem) {
      error = problem;
      input.setAttribute("aria-invalid", "true");
      schedule();
    },
    reveal: revealError,
  };
}
