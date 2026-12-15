import { setupLanguage } from "./language.mjs";
import { setupContact } from "./contact.mjs";
import { applyInterfacePalette } from "./accent.mjs";
import { DEFAULT_CONFIG } from "./config.mjs";
import { createConfigStorage } from "./config-storage.mjs";

setupContact();
setupLanguage();
const palette = createConfigStorage().read()?.config.palette ?? DEFAULT_CONFIG.palette;
applyInterfacePalette(document.documentElement.style, palette);
const mode = new URLSearchParams(location.hash.slice(1)).get("theme");
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => {
  document.documentElement.dataset.theme = mode === "light" || (mode === "system" && !systemTheme.matches) ? "light" : "dark";
};
applyTheme();
systemTheme.addEventListener("change", applyTheme);
