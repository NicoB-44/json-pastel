import { buildSurfaces, surfaceMarkup, surfaceLayerStyle } from "./surfaces.mjs";

// Open and folded headers describe the same row; closing braces have their own key.
const rowKey = (line) => `${line.path}:${line.kind === "close" ? "close" : "body"}`;
const easeOut = (progress) => 1 - (1 - progress) ** 3;
const foldTiming = (global, opening) => ({
  duration: global ? 220 : opening ? 200 : 160,
  easing: "cubic-bezier(.333333, 1, .666667, 1)",
});
const lightTiming = { duration: 140, easing: "cubic-bezier(.16, 1, .3, 1)" };
const motionLimit = 1200;

// Capture the rendered grid before cancelling any interrupted animations.
function graphicLayout(preview) {
  const layout = new Map();
  for (const row of preview.querySelectorAll(".graphic-root, .graphic-row")) {
    if (row.closest(".graphic-outgoing")) continue;
    const root = row.classList.contains("graphic-root");
    const body = root ? row : row.lastElementChild;
    const grid = body.classList.contains("graphic-grid") ? body : null;
    const style = getComputedStyle(row);
    layout.set(row.dataset.jsonPath, {
      row, grid,
      column: grid && getComputedStyle(grid).gridTemplateColumns.split(" ")[0],
      size: {
        height: `${row.getBoundingClientRect().height}px`,
        paddingBlock: style.paddingBlockStart,
        marginTop: style.marginTop,
        opacity: style.opacity,
      },
    });
  }
  return layout;
}

const hiddenSize = { height: "0px", paddingBlock: "0px", marginTop: "0px", opacity: "0" };

// Graphic rows nest in the DOM. Formatted lines are siblings, so associate
// their empty spaces with the opening row as we walk the visible document.
const textOwners = new WeakMap();
export function linkFoldSpace(space, owner) {
  if (!owner) return;
  space.classList.add("fold-space");
  textOwners.set(space, owner);
}

// Hover, activation and the breadcrumb all resolve the same branch.
export function foldTarget(target) {
  if (!target?.closest || target.closest("[inert]")) return null;
  const owner = textOwners.get(target);
  if (owner) return owner;
  const hit = target.closest("button, .json-key, .json-value, .graphic-row.foldable");
  if (hit?.matches(".fold-control")) return hit.closest(".foldable");
  return hit?.matches(".graphic-row.foldable") ? hit : null;
}

export function bindFoldActions(preview, toggle) {
  let pressed = null;
  preview.addEventListener("pointerover", event => {
    if (event.pointerType !== "touch") foldTarget(event.target)?.classList.add("fold-hover");
  });
  preview.addEventListener("pointerout", event => {
    foldTarget(event.target)?.classList.remove("fold-hover");
  });
  preview.addEventListener("focusin", event => {
    if (event.target.matches(":focus-visible")) foldTarget(event.target)?.classList.add("fold-focus");
  });
  preview.addEventListener("focusout", event => {
    foldTarget(event.target)?.classList.remove("fold-focus");
  });
  preview.addEventListener("pointerdown", event => {
    pressed = event.button === 0 ? foldTarget(event.target) : null;
  });
  preview.addEventListener("pointercancel", () => { pressed = null; });
  preview.addEventListener("click", event => {
    const row = foldTarget(event.target);
    const startedHere = pressed === row;
    pressed = null;
    if (!row) return;
    // A drag between text tokens can end in a click on their common container.
    // Native buttons also support keyboard activation without a pointer press.
    if (!event.target.closest("button") && (!startedHere || !window.getSelection()?.isCollapsed)) return;
    toggle(row.querySelector(".fold-toggle"), { fromAnotherLine: !row.contains(event.target) });
  });
}

export function createFoldMotion(preview) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let current = [];
  let frame = 0;
  let finish = null;
  let lightAnimation = null;
  const turns = new Map();

  // Rows are rebuilt on every fold. Carry the visible angle across replacements.
  function stopTurns() {
    for (const { animation } of turns.values()) animation.cancel();
    turns.clear();
  }

  function rotateChevrons(changes, timing) {
    const angles = new Map();
    for (const [key, { animation, from, to }] of turns) {
      const progress = animation.effect.getComputedTiming().progress ?? 1;
      angles.set(key, from + (to - from) * progress);
    }
    stopTurns();
    for (const { key, icon, before, expanded } of changes) {
      const from = angles.get(key) ?? (before ? 90 : 0);
      const to = expanded ? 90 : 0;
      if (from === to) continue;
      const animation = icon.animate(
        [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], timing,
      );
      turns.set(key, { animation, from, to });
      animation.onfinish = () => {
        if (turns.get(key)?.animation === animation) turns.delete(key);
      };
    }
  }

  function lightFold(opening) {
    const style = getComputedStyle(preview);
    const from = lightAnimation
      ? { opacity: style.opacity, transform: style.transform }
      : { opacity: .75, transform: `translateY(${opening ? -5 : 5}px)` };
    lightAnimation?.cancel();
    lightAnimation = preview.animate([
      from,
      { opacity: 1, transform: "translateY(0)" },
    ], lightTiming);
    // Include the first large layout in the budget rather than waiting for
    // the compositor to acknowledge the new document before starting.
    lightAnimation.startTime = document.timeline.currentTime;
    lightAnimation.onfinish = event => {
      if (lightAnimation === event.target) lightAnimation = null;
    };
  }

  function settle() {
    stopTurns();
    cancelAnimationFrame(frame);
    frame = 0;
    finish?.();
    finish = null;
    lightAnimation?.cancel();
    lightAnimation = null;
    preview.classList.remove("fold-animating");
  }

  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) settle();
  });

  function replaceGraphicSearch(fragment, order) {
    if (order.length > motionLimit) {
      const opening = fragment.querySelectorAll(".graphic-row").length >= preview.querySelectorAll(".graphic-row").length;
      stopTurns();
      preview.replaceChildren(fragment);
      lightFold(opening);
      return;
    }

    const before = graphicLayout(preview);
    settle();
    preview.replaceChildren(fragment);
    const after = graphicLayout(preview);
    const timing = { ...foldTiming(true), fill: "both" };
    const animations = [];
    const outgoing = [];
    const moving = [];
    // Work backwards through the source so an exiting row can be inserted
    // before its next sibling, even if that sibling is itself entering.
    const siblings = new Map();
    for (let i = order.length - 1; i >= 0; i--) {
      const { path, kind } = order[i];
      if (kind === "close") continue;
      const old = before.get(path);
      const next = after.get(path);
      if (!old && !next) continue;
      const { row, grid } = next ?? old;
      const parent = path.slice(0, path.lastIndexOf("."));
      if (!next) {
        const host = path === "0" ? preview : (after.get(parent) ?? before.get(parent)).grid;
        if (!host) continue; // The parent now shows a folded count.
        host.insertBefore(row, siblings.get(parent) ?? null);
        row.inert = true;
        outgoing.push(row);
      }
      siblings.set(parent, row);
      const from = old?.size ?? hiddenSize;
      const to = next?.size ?? hiddenSize;
      if (!next || Object.keys(from).some(key => from[key] !== to[key])) {
        row.classList.add("graphic-moving");
        moving.push(row);
        animations.push(row.animate([from, to], timing));
      }
      // An exiting subtree keeps its current column, including a partial resize.
      if (grid && old?.grid && old.column !== next?.column) {
        animations.push(grid.animate([old, next ?? old].map(({ column }) => ({
          gridTemplateColumns: `${column} 1fr`,
        })), timing));
      }
    }
    if (!animations.length) return;
    preview.classList.add("fold-animating", "graphic-filtering");
    const cleanup = () => {
      for (const animation of animations) animation.cancel();
      for (const row of outgoing) row.remove();
      for (const row of moving) row.classList.remove("graphic-moving");
      preview.classList.remove("graphic-filtering");
    };
    finish = cleanup;
    animations[0].onfinish = () => { if (finish === cleanup) settle(); };
  }

  // The graphic layout has variable-height nested rows. Clip only the rows
  // whose own state changed. Their parents resize naturally with the grid.
  function replaceGraphic(fragment, global, large) {
    const old = new Map();
    for (const button of preview.querySelectorAll("[data-collapse-path]")) {
      if (!button.closest("[inert]")) old.set(button.dataset.collapsePath, button);
    }
    const changes = [];
    for (const button of fragment.querySelectorAll("[data-collapse-path]")) {
      const key = button.dataset.collapsePath;
      const previous = old.get(key);
      if (!previous) continue;
      const before = previous.ariaExpanded === "true";
      const expanded = button.ariaExpanded === "true";
      const oldRow = previous.closest(".graphic-row");
      if (before === expanded && !oldRow.classList.contains("graphic-moving")) continue;
      changes.push({
        key, icon: button.querySelector("svg"), before, expanded,
        row: button.closest(".graphic-row"),
        oldRow,
        height: oldRow.getBoundingClientRect().height,
        padding: getComputedStyle(oldRow).paddingBlockStart,
      });
    }
    // Sample the current size before cancelling a previous, interrupted fold.
    cancelAnimationFrame(frame);
    finish?.();
    finish = null;
    preview.replaceChildren(fragment);
    if (!changes.length) { settle(); return; }
    const opening = changes.some(change => change.expanded);
    const timing = large ? lightTiming : foldTiming(global, opening);
    rotateChevrons(changes, timing);
    if (large) { lightFold(opening); return; }

    const animations = [];
    for (const change of changes) {
      change.target = change.row.getBoundingClientRect().height;
      change.targetPadding = getComputedStyle(change.row).paddingBlockStart;
    }
    preview.classList.add("fold-animating");
    for (const change of changes) {
      const { row, oldRow, expanded, height, target, padding, targetPadding } = change;
      row.classList.add("graphic-moving");
      animations.push(row.animate([
        { height: `${height}px`, paddingBlock: padding },
        { height: `${target}px`, paddingBlock: targetPadding },
      ], { ...timing, fill: "both" }));
      const body = row.lastElementChild;
      if (expanded) {
        animations.push(body.animate([{ opacity: .45 }, { opacity: 1 }], timing));
      } else {
        // Keep the outgoing rows at their normal line height until clipped.
        // The live count takes over at the end, without stale click targets.
        const outgoing = oldRow.lastElementChild;
        if (outgoing.classList.contains("graphic-grid")) {
          outgoing.inert = true;
          outgoing.classList.add("graphic-outgoing");
          body.append(outgoing);
          change.outgoing = outgoing;
          animations.push(outgoing.animate([
            { opacity: 1 }, { opacity: 1, offset: .4 }, { opacity: 0, offset: .8 }, { opacity: 0 },
          ], { ...timing, fill: "both" }));
        }
        animations.push(body.firstElementChild.animate([
          { opacity: 0 }, { opacity: 0, offset: .8 }, { offset: 1 },
        ], timing));
      }
    }
    const cleanup = () => {
      for (const animation of animations) animation.cancel();
      for (const { row, outgoing } of changes) {
        outgoing?.remove();
        row.classList.remove("graphic-moving");
      }
      preview.classList.remove("fold-animating");
    };
    finish = cleanup;
    animations[0].onfinish = () => { if (finish === cleanup) settle(); };
  }

  return function replace(fragment, lines, settings, {
    animate = false, order = lines, global = false, graphic = false, search = false,
  } = {}) {
    if (graphic && animate && !reducedMotion.matches) {
      if (search) return replaceGraphicSearch(fragment, order);
      replaceGraphic(fragment, global, order.length > motionLimit);
      return;
    }
    const rows = [...fragment.querySelectorAll(".json-row")];
    const next = lines.map((line, index) => ({
      key: rowKey(line), line, row: rows[index], height: settings.lineHeight,
    }));
    const previous = new Map(current.map((entry) => [entry.key, entry]));
    const nextKeys = new Set(next.map((entry) => entry.key));
    const changing = next.some((entry) => !previous.has(entry.key))
      || current.some((entry) => !nextKeys.has(entry.key)) || Boolean(finish);

    if (!animate || reducedMotion.matches || !changing) {
      settle();
      preview.replaceChildren(fragment);
      current = next;
      return;
    }

    // Keep the last displayed heights when another click or keystroke interrupts the movement.
    cancelAnimationFrame(frame);
    finish = null;
    const chevrons = [];
    for (const { key, line, row } of next) {
      const before = previous.get(key)?.line.container;
      if (!before || !line.container || (before.expanded === line.container.expanded && !turns.has(key))) continue;
      const icon = row.querySelector(".fold-toggle svg");
      if (icon) chevrons.push({ key, icon, before: before.expanded, expanded: line.container.expanded });
    }
    const entries = next.map((entry) => ({ ...entry,
      height: previous.get(entry.key)?.height ?? 0, target: settings.lineHeight,
    }));
    for (const entry of current) {
      if (!nextKeys.has(entry.key)) entries.push({ ...entry, target: 0 });
    }
    // Large documents still acknowledge the action without thousands of layout
    // writes per frame. Keep the same motion as the search narrows the results.
    if (entries.length > motionLimit || (search && order.length > motionLimit)) {
      const opening = next.length >= current.filter((entry) => entry.height > 0).length;
      preview.classList.remove("fold-animating");
      preview.replaceChildren(fragment);
      current = next;
      rotateChevrons(chevrons, lightTiming);
      lightFold(opening);
      return;
    }

    lightAnimation?.cancel();
    lightAnimation = null;
    const rank = new Map(order.map((line, index) => [rowKey(line), index]));
    entries.sort((a, b) => rank.get(a.key) - rank.get(b.key));
    const finalBackground = fragment.querySelector(".surface-layer");
    const surfaces = buildSurfaces(entries.map((entry) => entry.line));
    const background = document.createElement("div");
    background.className = "surface-layer";
    background.setAttribute("aria-hidden", "true");
    background.style.cssText = surfaceLayerStyle(settings.gutterWidth, settings.shadowBlur);
    background.innerHTML = surfaceMarkup(surfaces, settings);
    const paints = surfaces.map((surface, index) => {
      const element = background.children[index];
      return { ...surface, element, zones: surface.zones.map((zone, i) => ({
        ...zone, element: element.firstElementChild.children[i],
      })) };
    });
    const starts = entries.map((entry) => entry.height);
    const moving = entries.filter((entry) => entry.height !== entry.target);
    // Reveal each contiguous run from its header, instead of squeezing every
    // line at once. Only the edge of a run is clipped; the text keeps its rhythm.
    const runs = [];
    entries.forEach((entry, index) => {
      const direction = Math.sign(entry.target - entry.height);
      if (!direction) return;
      let run = runs.at(-1);
      if (!run || run.end !== index || run.direction !== direction) {
        run = { start: index, end: index, direction, distance: 0 };
        runs.push(run);
      }
      run.end = index + 1;
      run.distance += Math.abs(entry.target - entry.height);
    });
    for (const entry of entries) {
      entry.row.inert = entry.target === 0;
      if (!entry.target) entry.row.setAttribute("aria-hidden", "true");
      else entry.row.removeAttribute("aria-hidden");
    }

    function paint(progress) {
      const eased = easeOut(progress);
      const offsets = [0];
      for (const run of runs) {
        let remaining = run.distance * eased;
        for (let step = 0; step < run.end - run.start; step++) {
          const index = run.direction > 0 ? run.start + step : run.end - step - 1;
          const entry = entries[index];
          const distance = Math.min(remaining, Math.abs(entry.target - starts[index]));
          entry.height = starts[index] + run.direction * distance;
          remaining -= distance;
        }
      }
      entries.forEach((entry, index) => {
        offsets.push(offsets[index] + entry.height);
      });
      for (const entry of moving) {
        entry.row.style.height = `${entry.height}px`;
        entry.row.style.minHeight = "0";
        entry.row.style.overflow = "clip";
        entry.row.style.opacity = String(Math.min(1, entry.height / (settings.lineHeight * .65)));
      }
      for (const surface of paints) {
        const top = offsets[surface.start];
        const height = offsets[surface.end] - top;
        surface.element.style.top = `${top}px`;
        surface.element.style.height = `${height}px`;
        surface.element.style.opacity = String(Math.min(1, height / settings.lineHeight));
        for (const zone of surface.zones) {
          zone.element.style.top = `${offsets[zone.start] - top}px`;
          zone.element.style.height = `${offsets[zone.end] - offsets[zone.start]}px`;
        }
      }
    }

    finish = () => {
      for (const entry of entries) {
        if (!entry.target) entry.row.remove();
        else {
          entry.row.removeAttribute("style");
          entry.row.inert = false;
          entry.height = settings.lineHeight;
        }
      }
      background.replaceWith(finalBackground);
      current = entries.filter((entry) => entry.target > 0);
      preview.classList.remove("fold-animating");
    };
    current = entries;
    const oldHeight = starts.reduce((sum, height) => sum + height, 0);
    const timing = foldTiming(global, next.length * settings.lineHeight >= oldHeight);
    preview.classList.add("fold-animating");
    paint(0);
    preview.replaceChildren(background, ...entries.map((entry) => entry.row));
    // The Bézier form of easeOut(t) = 1 - (1 - t)^3.
    rotateChevrons(chevrons, timing);
    const start = performance.now();
    function tick(now) {
      if (reducedMotion.matches) { settle(); return; }
      const progress = Math.max(0, Math.min(1, (now - start) / timing.duration));
      paint(progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else settle();
    }
    frame = requestAnimationFrame(tick);
  };
}
