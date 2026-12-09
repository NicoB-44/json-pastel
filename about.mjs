import { decodeConfig } from "./config.mjs";

// Reuse the editor's saved theme without writing settings from this page.
let mode = "dark";
try {
  const stored = localStorage.getItem("json-pastel-config");
  mode = stored ? decodeConfig(stored).themeMode : localStorage.getItem("json-pastel-theme") || "dark";
} catch {
  // The page remains readable when storage is unavailable or invalid.
}
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => {
  document.documentElement.dataset.theme = mode === "light" || (mode === "system" && !systemTheme.matches) ? "light" : "dark";
};
applyTheme();
systemTheme.addEventListener("change", applyTheme);
