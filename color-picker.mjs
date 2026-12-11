import { normalizeHex } from "./config.mjs";
import { t } from "./language.mjs";

const clamp = (value, max = 1) => Math.max(0, Math.min(max, value));

export function hexToHsv(hex) {
  const [r, g, b] = normalizeHex(hex).slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255);
  const value = Math.max(r, g, b), delta = value - Math.min(r, g, b);
  let hue = 0;
  if (delta) {
    hue = value === r ? (g - b) / delta : value === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    hue = (hue * 60 + 360) % 360;
  }
  return { h: hue, s: value ? delta / value : 0, v: value };
}

export function hsvToHex({ h, s, v }) {
  const hue = ((h % 360) + 360) % 360 / 60;
  const chroma = clamp(v) * clamp(s), x = chroma * (1 - Math.abs(hue % 2 - 1));
  const channels = [[chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x]][Math.floor(hue)];
  return "#" + channels.map(channel => Math.round((channel + clamp(v) - chroma) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

// One shared popover for palette and syntax colors. No browser/OS color dialog.
export function createColorPicker() {
  const panel = document.createElement("div");
  panel.id = "color-picker";
  panel.className = "color-picker";
  panel.setAttribute("popover", "auto");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "color-picker-title");
  panel.innerHTML = `
    <div class="color-picker-heading"><strong id="color-picker-title"></strong><button type="button" class="color-picker-close" data-close>×</button></div>
    <div class="color-picker-area" tabindex="0" role="group" aria-describedby="color-picker-help color-picker-position"><span class="color-picker-cursor" aria-hidden="true"></span></div>
    <span id="color-picker-help" class="sr-only"></span><span id="color-picker-position" class="sr-only"></span>
    <div class="color-picker-hue-row"><label for="color-picker-hue"></label><input id="color-picker-hue" type="range" min="0" max="360" step="1" value="0"></div>
    <div class="color-picker-fields">
      <label class="color-picker-hex">HEX<input id="color-picker-hex" type="text" spellcheck="false" autocomplete="off" maxlength="7" aria-describedby="color-picker-error"></label>
      <label><span data-channel-label="0"></span><input type="number" min="0" max="255" step="1" data-channel="0" aria-describedby="color-picker-error"></label>
      <label><span data-channel-label="1"></span><input type="number" min="0" max="255" step="1" data-channel="1" aria-describedby="color-picker-error"></label>
      <label><span data-channel-label="2"></span><input type="number" min="0" max="255" step="1" data-channel="2" aria-describedby="color-picker-error"></label>
    </div>
    <p id="color-picker-error" class="field-error" role="status" hidden></p>
    <div class="color-picker-footer"><div class="color-picker-comparison"><button type="button" class="color-picker-original"></button><span class="color-picker-current" aria-hidden="true"></span></div><button type="button" class="button primary" data-close></button></div>`;
  document.body.append(panel);
  const area = panel.querySelector(".color-picker-area");
  const hue = panel.querySelector("#color-picker-hue");
  const hexField = panel.querySelector("#color-picker-hex");
  const channels = [...panel.querySelectorAll("[data-channel]")];
  const error = panel.querySelector("#color-picker-error");
  const original = panel.querySelector(".color-picker-original");
  let active = null;
  let hsv = { h: 0, s: 0, v: 0 };
  let color = "#000000";
  let frame = 0;

  function flush() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (active && active.applied !== color) {
      active.applied = color;
      active.onChange(color);
    }
  }

  function paint(source = null) {
    panel.style.setProperty("--picker-hue", String(hsv.h));
    area.style.setProperty("--picker-x", `${hsv.s * 100}%`);
    area.style.setProperty("--picker-y", `${(1 - hsv.v) * 100}%`);
    panel.style.setProperty("--picker-color", color);
    hue.value = String(hsv.h);
    hue.setAttribute("aria-valuetext", `${Math.round(hsv.h)}°`);
    panel.querySelector("#color-picker-position").textContent = t("Saturation {s}%, value {v}%", { s: Math.round(hsv.s * 100), v: Math.round(hsv.v * 100) });
    if (source !== hexField) hexField.value = color;
    const rgb = color.slice(1).match(/../g).map(channel => parseInt(channel, 16));
    channels.forEach((field, index) => { if (field !== source) field.value = String(rgb[index]); });
    for (const field of [hexField, ...channels]) field.removeAttribute("aria-invalid");
    error.hidden = true;
  }

  function updateFromHsv() {
    color = hsvToHex(hsv);
    paint();
    if (!frame) frame = requestAnimationFrame(flush);
  }

  function updateFromHex(value, source = null) {
    color = normalizeHex(value);
    const next = hexToHsv(color);
    // Grays have no hue. Keep the chosen hue so saturation can be added again.
    hsv = { ...next, h: next.s ? next.h : hsv.h };
    paint(source);
    flush();
  }

  function close(restoreFocus = false) {
    if (!active) return;
    const anchor = active.anchor;
    panel.hidePopover();
    if (restoreFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
  }

  panel.addEventListener("beforetoggle", event => {
    if (event.newState !== "closed") return;
    flush();
    active?.anchor.setAttribute("aria-expanded", "false");
    active = null;
  });
  panel.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => close(true)));
  original.addEventListener("click", () => { if (active) updateFromHex(active.original); });

  function position() {
    if (!active) return;
    const anchor = active.anchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? innerWidth, height = viewport?.height ?? innerHeight;
    panel.style.maxHeight = `${Math.max(120, height - 24)}px`;
    const rect = panel.getBoundingClientRect();
    const below = anchor.bottom + 8;
    const y = below + rect.height <= top + height - 12 ? below : anchor.top - rect.height - 8;
    panel.style.left = `${Math.max(left + 12, Math.min(anchor.left, left + width - rect.width - 12))}px`;
    panel.style.top = `${Math.max(top + 12, Math.min(y, top + height - rect.height - 12))}px`;
  }

  function move(event) {
    const rect = area.getBoundingClientRect();
    hsv.s = clamp((event.clientX - rect.left) / rect.width);
    hsv.v = 1 - clamp((event.clientY - rect.top) / rect.height);
    updateFromHsv();
  }
  area.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    area.focus({ preventScroll: true });
    area.setPointerCapture(event.pointerId);
    move(event);
  });
  area.addEventListener("pointermove", event => { if (area.hasPointerCapture(event.pointerId)) move(event); });
  for (const type of ["pointerup", "pointercancel"]) area.addEventListener(type, event => {
    if (area.hasPointerCapture(event.pointerId)) area.releasePointerCapture(event.pointerId);
    flush();
  });
  area.addEventListener("keydown", event => {
    const step = event.shiftKey ? .1 : .01;
    if (event.key === "ArrowLeft") hsv.s = clamp(hsv.s - step);
    else if (event.key === "ArrowRight") hsv.s = clamp(hsv.s + step);
    else if (event.key === "ArrowUp") hsv.v = clamp(hsv.v + step);
    else if (event.key === "ArrowDown") hsv.v = clamp(hsv.v - step);
    else return;
    event.preventDefault();
    updateFromHsv();
  });
  hue.addEventListener("input", () => { hsv.h = hue.valueAsNumber; updateFromHsv(); });
  hue.addEventListener("change", flush);
  hexField.addEventListener("input", () => { hexField.removeAttribute("aria-invalid"); error.hidden = true; });
  function applyHex() {
    try { updateFromHex(hexField.value); }
    catch {
      hexField.setAttribute("aria-invalid", "true");
      error.textContent = t("Use #RGB or #RRGGBB.");
      error.hidden = false;
      position();
    }
  }
  hexField.addEventListener("change", applyHex);
  hexField.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); applyHex(); } });
  for (const field of channels) field.addEventListener("input", () => {
    const values = channels.map(input => input.valueAsNumber);
    if (values.some(value => !Number.isInteger(value) || value < 0 || value > 255)) {
      field.setAttribute("aria-invalid", "true");
      error.textContent = t("Enter whole numbers from 0 to 255.");
      error.hidden = false;
      position();
      return;
    }
    updateFromHex("#" + values.map(value => value.toString(16).padStart(2, "0")).join(""), field);
  });
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
  });
  document.addEventListener("focusin", event => {
    if (active && !panel.contains(event.target) && event.target !== active.anchor) close();
  });
  document.addEventListener("scroll", event => {
    if (!active || panel.contains(event.target)) return;
    const anchor = active.anchor.getBoundingClientRect();
    const bounds = event.target instanceof Element ? event.target.getBoundingClientRect() : { top: 0, bottom: innerHeight };
    if (anchor.bottom < bounds.top || anchor.top > bounds.bottom) close();
    else position();
  }, true);
  window.addEventListener("resize", position);
  window.visualViewport?.addEventListener("resize", position);
  window.visualViewport?.addEventListener("scroll", position);

  return {
    close,
    open(anchor, value, onChange) {
      const wasOpen = active?.anchor === anchor;
      close();
      if (wasOpen) return;
      color = normalizeHex(value);
      hsv = hexToHsv(color);
      active = { anchor, onChange, original: color, applied: color };
      panel.querySelector("#color-picker-title").textContent = anchor.getAttribute("aria-label");
      panel.querySelector(".color-picker-close").setAttribute("aria-label", t("Close color picker"));
      panel.querySelector(".color-picker-footer [data-close]").textContent = t("Done");
      panel.querySelector("label[for=color-picker-hue]").textContent = t("Hue");
      area.setAttribute("aria-label", t("Color area"));
      panel.querySelector("#color-picker-help").textContent = t("Left and right adjust saturation; up and down adjust value. Hold Shift for larger steps.");
      hexField.setAttribute("aria-label", t("HEX color"));
      ["Red", "Green", "Blue"].forEach((label, index) => {
        channels[index].setAttribute("aria-label", t(label));
        panel.querySelector(`[data-channel-label="${index}"]`).textContent = t(label).slice(0, 1);
      });
      original.title = t("Restore initial color");
      original.setAttribute("aria-label", t("Restore initial color"));
      original.style.background = color;
      paint();
      anchor.setAttribute("aria-expanded", "true");
      panel.showPopover();
      position();
      area.focus({ preventScroll: true });
    },
  };
}
