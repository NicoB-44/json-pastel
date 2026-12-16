import { setupLanguage } from "./viewer/language.mjs";
import { setupContact } from "./contact.mjs";
import { applyInterfacePalette } from "./viewer/accent.mjs";
import { DEFAULT_CONFIG } from "./viewer/config.mjs";
import { createConfigStorage } from "./viewer/config-storage.mjs";

const openContact = setupContact();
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

// Open the localized form from the extension, without pre-filling any fields.
if (location.hash === "#contact") openContact();
