import { setupLanguage } from "./language.mjs";
import { setupContact } from "./contact.mjs";

setupContact();
setupLanguage();
const mode = new URLSearchParams(location.hash.slice(1)).get("theme");
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => {
  document.documentElement.dataset.theme = mode === "light" || (mode === "system" && !systemTheme.matches) ? "light" : "dark";
};
applyTheme();
systemTheme.addEventListener("change", applyTheme);
