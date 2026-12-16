import { t } from "./language.mjs";

const themeButtons = document.querySelectorAll(".theme-toggle");
export const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let toastTimer;
export function notify(message, error = false) {
  const toast = document.getElementById("toast");
  clearTimeout(toastTimer);
  toast.textContent = t(message);
  toast.classList.toggle("error", error);
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, error ? 6500 : 3200);
}

export function setButtonLabel(button, label) {
  button.title = label;
  button.setAttribute("aria-label", label);
}

let activePress = null;
export function cancelPress() {
  activePress?.button.removeAttribute("data-holding");
  activePress?.animation.cancel();
  activePress = null;
}

export function animatePress(button, { delay = 150, duration = 500 } = {}) {
  // Show a short segment from the first frame when progress starts immediately.
  return button.querySelector(".hold-ring rect").animate(
    { strokeDashoffset: [delay === 0 ? 0.94 : 1, 0], opacity: [1, 1] },
    { delay, duration, fill: "forwards", easing: reducedMotion.matches ? "steps(1, end)" : "linear" }
  );
}

export function bindHoldButton(button, apply, { keepOnBlur, ...timing } = {}) {
  function start(source) {
    if (button.disabled || activePress) return;
    // The animation is also the hold timer.
    // Touch browsers may delay :active until after the ring starts.
    button.setAttribute("data-holding", "");
    const animation = animatePress(button, timing);
    const press = { button, source, animation, applied: false };
    activePress = press;
    animation.onfinish = () => {
      if (activePress !== press) return;
      press.applied = true;
      apply(true);
    };
  }

  function release(source) {
    if (activePress?.button !== button || activePress.source !== source) return;
    // Release can fall between the last animation frame and its finish event.
    const { applied, animation } = activePress;
    const held = animation.playState === "finished";
    cancelPress();
    if (!applied) apply(held);
  }

  button.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || activePress) return;
    button.setPointerCapture(event.pointerId);
    start(event.pointerId);
  });
  button.addEventListener("pointermove", event => {
    if (activePress?.source !== event.pointerId) return;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) cancelPress();
  });
  button.addEventListener("pointerup", event => release(event.pointerId));
  function cancelPointer(event) {
    if (activePress?.source === event.pointerId) cancelPress();
  }
  button.addEventListener("pointercancel", cancelPointer);
  button.addEventListener("lostpointercapture", cancelPointer);
  button.addEventListener("contextmenu", event => event.preventDefault());
  button.addEventListener("keydown", event => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) start(event.key);
  });
  button.addEventListener("keyup", event => release(event.key));
  button.addEventListener("blur", () => {
    if (activePress?.button === button && !keepOnBlur?.()) cancelPress();
  });
  // Assistive technology can activate the button without any down/up events.
  button.addEventListener("click", event => { if (!event.detail) apply(false); });
}
window.addEventListener("blur", cancelPress);

export function pressedButton() {
  return activePress?.button;
}

export function applyThemeMode(themeMode) {
  const theme = themeMode === "system" ? systemTheme.matches ? "dark" : "light" : themeMode;
  document.documentElement.dataset.theme = theme;
  const labels = {
    dark: "Dark theme. Click for light. Hold to follow the system theme.",
    light: "Light theme. Click for dark. Hold to follow the system theme.",
    system: theme === "dark" ? "System theme (dark). Click for light. Hold to follow the system theme." : "System theme (light). Click for dark. Hold to follow the system theme.",
  };
  const paths = {
    dark: '<path stroke-linejoin="round" d="M9.5 1.75a7.25 7.25 0 1 0 5.5 11.5 6.4 6.4 0 0 1-5.5-11.5Z"/>',
    light: '<circle cx="9" cy="9" r="3.5"/><path d="M9 1v2m0 12v2M1 9h2m12 0h2M3.5 3.5 5 5m8 8 1.5 1.5M3.5 14.5 5 13m8-8 1.5-1.5"/>',
    system: '<path stroke-linecap="round" d="M13 4.5h2A1.5 1.5 0 0 1 16.5 6v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 13v-1M10 14.5v2.25m-3 0h6"/><circle cx="6.5" cy="6.5" r="2.4" stroke-width="1.4"/><path stroke-width="1.4" stroke-linecap="round" d="M6.5 1v1.25m0 8.5V12M1 6.5h1.25m8.5 0H12M2.7 2.7l.8.8m6 6 .8.8M2.7 10.3l.8-.8m6-6 .8-.8"/>',
  };
  for (const button of themeButtons) {
    setButtonLabel(button, t(labels[themeMode]));
    button.querySelector("svg").innerHTML = paths[themeMode];
  }
  return theme;
}

export function bindThemeButtons(onChange) {
  function changeTheme(held) {
    const themeMode = held ? "system" : document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    onChange(themeMode);
    notify(themeMode === "system" ? "Using your system theme." : themeMode === "dark" ? "Dark theme." : "Light theme.");
  }
  for (const button of themeButtons) bindHoldButton(button, changeTheme);
}
