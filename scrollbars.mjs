// Keep the native scroll container for keyboard, touch, selection and focus.
// The two pointer controls occupy separate grid cells outside its viewport.
function thumbGeometry(view, content, offset) {
  const range = content - view;
  if (view <= 0 || range <= 0) return null;
  const maxSize = view - Math.min(12, view / 4);
  const size = Math.min(maxSize, Math.max(40, view * view / content));
  const travel = view - size;
  const start = travel * Math.max(0, Math.min(1, offset / range));
  return { size, start, travel, range, offset };
}

export function scrollLayout(scroller, frame) {
  const { clientHeight, clientWidth, scrollHeight, scrollWidth, scrollTop, scrollLeft } = scroller;
  // When content shrinks, the two gutters can keep each other visible even
  // though the whole document fits once both are removed.
  const fits = scrollWidth <= frame.clientWidth && scrollHeight <= frame.clientHeight;
  return {
    vertical: fits ? null : thumbGeometry(clientHeight, scrollHeight, scrollTop),
    horizontal: fits ? null : thumbGeometry(clientWidth, scrollWidth, scrollLeft),
    above: !fits && scrollTop > 1,
    below: !fits && scrollHeight - clientHeight - scrollTop > 1,
  };
}

function createTrack(scroller, vertical) {
  const track = document.createElement("div");
  track.className = vertical ? "scroll-track vertical" : "scroll-track horizontal";
  track.hidden = true;
  track.setAttribute("aria-hidden", "true");
  const thumb = document.createElement("div");
  thumb.className = "scroll-thumb";
  track.append(thumb);
  scroller.parentElement.append(track);

  const axis = vertical ? "scrollTop" : "scrollLeft";
  const size = vertical ? "height" : "width";
  const coordinate = vertical ? "clientY" : "clientX";
  let geometry, drag, idleTimer;

  function showActivity() {
    clearTimeout(idleTimer);
    track.classList.add("scrolling");
    idleTimer = setTimeout(() => track.classList.remove("scrolling"), 850);
  }

  function update(next) {
    if (!next && !geometry) return;
    if (!next || !geometry) track.hidden = !next;
    if (next) {
      thumb.style[size] = `${next.size}px`;
      thumb.style.transform = `translate${vertical ? "Y" : "X"}(${next.start}px)`;
      if (next.offset !== (geometry?.offset ?? 0)) showActivity();
    } else {
      clearTimeout(idleTimer);
      track.classList.remove("scrolling");
    }
    geometry = next;
  }

  function move(event) {
    if (!geometry || drag?.id !== event.pointerId) return;
    const start = event[coordinate] - drag.origin;
    scroller[axis] = start * geometry.range / geometry.travel;
  }
  track.addEventListener("pointerdown", event => {
    if (event.button !== 0 || drag || !geometry) return;
    event.preventDefault();
    const position = event[coordinate];
    const edge = track.getBoundingClientRect()[vertical ? "top" : "left"];
    // Keep the grab point on the thumb. A click on the track seeks directly.
    const origin = event.target === thumb ? position - geometry.start : edge + geometry.size / 2;
    drag = { id: event.pointerId, origin };
    track.setPointerCapture(event.pointerId);
    track.classList.add("dragging");
    move(event);
  });
  track.addEventListener("pointermove", move);
  track.addEventListener("lostpointercapture", () => {
    drag = null;
    track.classList.remove("dragging");
    showActivity();
  });
  track.addEventListener("wheel", event => {
    if (event.ctrlKey) return;
    const delta = vertical ? event.deltaY : event.deltaX || event.deltaY;
    const page = vertical ? scroller.clientHeight : scroller.clientWidth;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? page : 1;
    scroller[axis] += delta * unit;
    event.preventDefault();
  }, { passive: false });
  return update;
}

export function bindScrollbars(scroller) {
  const frame = scroller.parentElement;
  const vertical = createTrack(scroller, true);
  const horizontal = createTrack(scroller, false);
  let pending;
  function refresh() {
    pending = null;
    if (!scroller.clientWidth || !scroller.clientHeight) return;
    const layout = scrollLayout(scroller, frame);
    vertical(layout.vertical);
    horizontal(layout.horizontal);
    frame.classList.toggle("has-more-above", layout.above);
    frame.classList.toggle("has-more-below", layout.below);
  }
  function schedule() {
    pending ??= requestAnimationFrame(refresh);
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(scroller);
  // Content resizing covers folding animations, filtering and error messages.
  for (const content of scroller.children) resize.observe(content);
  scroller.addEventListener("scroll", schedule, { passive: true });
  return schedule;
}
