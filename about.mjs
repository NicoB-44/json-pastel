import { applyInterfacePalette, deriveAccent } from "./viewer/accent.mjs";
import { paintPalette } from "./viewer/brush.mjs";
import { createConfigStorage } from "./viewer/config-storage.mjs";
import { DEFAULT_CONFIG } from "./viewer/config.mjs";
import { createJsonWidget } from "./json-widget.mjs";
import { setupContact } from "./contact.mjs";
import { language, setupLanguage, t } from "./viewer/language.mjs";

const $ = selector => document.querySelector(selector);
const article = $("#about");
const paths = {
  browser: "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM3 9h18M6 6.5h.2M9 6.5h.2",
  extension: "M4 5h6a3 3 0 1 1 6 0h3v6a3 3 0 1 1 0 6v3h-6a3 3 0 1 0-6 0H4Z",
  coffee: "M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2",
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18",
  repeat: "M20 5v5h-5m-11 9v-5h5M4 9a8 8 0 0 1 15-1l1 2M4 14l1 2a8 8 0 0 0 15-1",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  moon: "M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"
};
const icon = key => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[key] + '"/></svg>';
for (const slot of document.querySelectorAll("[data-icon]")) slot.innerHTML = icon(slot.dataset.icon);
const openContact = setupContact();
setupLanguage(() => {
  localizeDocuments();
  refresh();
});
const saved = createConfigStorage().read()?.config ?? DEFAULT_CONFIG;
const palettes = [saved.palette, ["#ea7f9b","#f1b16e","#ebd983"], ["#ab8ae3","#7cc0ee","#53d0c0","#c1e886"]];
const media = matchMedia("(prefers-color-scheme: dark)");
const requestedTheme = new URLSearchParams(location.hash.slice(1)).get("theme");
let themeMode = ["light", "dark", "system"].includes(requestedTheme) ? requestedTheme : saved.themeMode;
function currentTheme() {
  return themeMode === "system" ? (media.matches ? "dark" : "light") : themeMode;
}
const toolbar = $(".file");
const modeSelector = $(".preview-modes");
let index = 0;
try {
  const params = JSON.parse(sessionStorage.getItem("json-pastel-about"));
  if (["graphic","colored","raw"].includes(params?.mode)) modeSelector.querySelector('[value="' + params.mode + '"]').checked = true;
  if (Number.isInteger(params?.index) && palettes[params.index]) index = params.index;
} catch { /* Optional, scoped to this preview tab. */ }
const showSample = createJsonWidget($("#demo"));
const showPage = createJsonWidget($("#page-view"), { wrap: true });
let example, page;

// Build the JSON from the same localized copy as the article.
function localizeDocuments() {
  const fr = language === "fr";
  example = fr
    ? { nom: "JSON Pastel", auteur: "NicoB-44", projet: { personnel: true, expérimental: true }, traitement: "local", publicité: false, carburant: "café ☕" }
    : { name: "JSON Pastel", author: "NicoB-44", project: { personal: true, experimental: true }, processing: "local", ads: false, fuel: "coffee ☕" };
  const sections = [...article.querySelectorAll("section")].map(section => ({
    [fr ? "rubrique" : "heading"]: [...section.querySelectorAll("h2")].map(h => h.textContent.trim()).join(" / "),
    [fr ? "contenu" : "content"]: [...section.querySelectorAll("summary, p:not(.eyebrow)")].map(el => el.textContent.trim().replace(/\s+/g, " "))
  }));
  page = {
    [fr ? "titre" : "title"]: t("About"),
    [fr ? "idée" : "idea"]: $("#statement").textContent,
    [fr ? "rubriques" : "sections"]: sections,
    [fr ? "liens" : "links"]: Object.fromEntries([...article.querySelectorAll("a[href]")].map(link => [link.textContent.trim(), link.getAttribute("href")]))
  };
}
localizeDocuments();

// The diagonal spans the entire document. A scroll changes neither endpoint.
// Interpolate accessible ink and fill stops separately, including intermediate swatches.
const paper = $(".paper");
const accents = paper.querySelectorAll(".brand-dot, .eyebrow, em, #read, .sign, .preview-modes label, .jump, #ink [data-icon], article [data-icon], article a, summary, .contact-link");
function tintPage() {
  const box = paper.getBoundingClientRect();
  const colors = palettes[index].map(deriveAccent);
  const positions = Array.from(accents, element => {
    const rect = element.getBoundingClientRect();
    if (!rect.width) return null;
    const x = (rect.left - box.left + (element.matches("summary") ? rect.width - 6 : rect.width / 2)) / box.width;
    const y = (rect.top - box.top + rect.height / 2) / box.height;
    return {element, position: Math.min(1, Math.max(0, (x + y) / 2)) * (colors.length - 1)};
  });
  for (const point of positions) {
    if (!point) continue;
    const {element, position} = point;
    const i = Math.floor(position);
    const mix = key => i === colors.length - 1 ? colors[i][key] :
      `color-mix(in oklab, ${colors[i][key]}, ${colors[i+1][key]} ${(position-i)*100}%)`;
    const ink = `light-dark(${mix("lightInk")}, ${mix("darkInk")})`;
    element.style.setProperty("--accent-ink", ink);
    element.style.setProperty("--accent", mix("fill"));
    element.style.setProperty("--focus-ring", ink);
    if (element.matches(".primary")) element.style.setProperty("--primary-fill", "oklch(from var(--accent) l calc(c * 1.15) h)");
  }
}
new ResizeObserver(tintPage).observe(paper);
paper.addEventListener("toggle", tintPage, true);

function refresh() {
  const theme = currentTheme();
  document.documentElement.dataset.theme = theme;
  applyInterfacePalette(document.documentElement.style, palettes[index]);
  paintPalette($("canvas"), palettes[index]);
  $("#theme").innerHTML = icon(theme === "dark" ? "sun" : "moon");
  $("#theme").title = theme === "dark" ? t("Switch to light theme") : t("Switch to dark theme");
  $("#theme").setAttribute("aria-label", $("#theme").title);
  const show = article.hidden ? showPage : showSample;
  show({
    data: article.hidden ? page : example, theme,
    mode: modeSelector.querySelector(":checked").value,
    config: { ...saved, palette: palettes[index] }
  });
  requestAnimationFrame(tintPage);
  $("#read").innerHTML = article.hidden ? icon("book") + t("Back to text") : icon("code") + t("Read this page as JSON");
  $("#read").setAttribute("aria-pressed", article.hidden);
}
function remember() {
  try { sessionStorage.setItem("json-pastel-about", JSON.stringify({index, mode:modeSelector.querySelector(":checked").value})); } catch {}
  refresh();
}
modeSelector.onchange = remember;
media.addEventListener("change", () => { if (themeMode === "system") refresh(); });
$("#theme").onclick = () => {
  themeMode = currentTheme() === "light" ? "dark" : "light";
  refresh();
};
$("#ink").onclick = () => { index = (index + 1) % palettes.length; remember(); };
$("#read").onclick = () => {
  article.hidden = !article.hidden;
  $("#document").hidden = !article.hidden;
  (article.hidden ? $("#document") : $(".sample")).prepend(toolbar);
  refresh();
  $("#read").scrollIntoView({block: "start"});
};
refresh();
function followFragment() {
  if (location.hash === "#contact") openContact();
}
window.addEventListener("hashchange", followFragment);
followFragment();
