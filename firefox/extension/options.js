import { readDefaults } from './preferences.mjs';
import { applyInterfacePalette } from './viewer/accent.mjs';
import { DEFAULT_CONFIG } from './viewer/config.mjs';

// An options tab opened directly uses the default palette. A popup supplies
// a one-time snapshot without changing preferences or other viewers.
async function showPalette(colors) {
  const palette = colors ?? DEFAULT_CONFIG.palette;
  applyInterfacePalette(document.documentElement.style, palette);
  if (colors) await browser.storage.session.remove('optionsPalette');
  const icon = await paletteIcon(palette);
  document.querySelectorAll('img[data-active-icon]').forEach(img => { img.src = icon; });
}
browser.storage.session.onChanged.addListener(({optionsPalette}) => {
  if (optionsPalette?.newValue) showPalette(optionsPalette.newValue);
});
browser.storage.session.get('optionsPalette').then(({optionsPalette}) => showPalette(optionsPalette));

const toggle = document.getElementById('toggle');
const statusText = document.getElementById('status');
const feedback = document.getElementById('feedback');
const access = {origins:browser.runtime.getManifest().optional_host_permissions};
const themeSettings = document.getElementById('theme-settings');
const themeError = document.getElementById('theme-error');

async function refreshTheme() {
  const {theme} = await readDefaults();
  document.documentElement.dataset.theme = theme;
  themeSettings.querySelector('input[value='+theme+']').checked = true;
  themeSettings.disabled = false;
}
themeSettings.onchange = async ({target}) => {
  themeError.textContent = '';
  document.documentElement.dataset.theme = target.value;
  try {
    await browser.storage.local.set({theme:target.value});
  } catch {
    themeError.textContent = 'Impossible d’enregistrer le thème.';
    await refreshTheme();
  }
};
browser.storage.local.onChanged.addListener(changes => {
  if (changes.theme) refreshTheme();
});
refreshTheme();

async function refresh() {
  const active = await browser.permissions.contains(access);
  document.querySelector('section').dataset.enabled = String(active);
  statusText.textContent = active ? 'Active sur tous les sites' : 'Détection désactivée';
  toggle.textContent = active ? 'Désactiver et retirer l’accès' : 'Activer sur tous les sites';
  toggle.disabled = false;
}
toggle.onclick = async () => {
  toggle.disabled = true;
  feedback.textContent = '';
  try {
    if (document.querySelector('section').dataset.enabled === 'true') {
      await browser.permissions.remove(access);
    } else if (!await browser.permissions.request(access)) {
      feedback.textContent = 'Accès refusé. Vous pourrez réessayer ici.';
    }
  } catch (error) {
    feedback.textContent = error.message;
  } finally { await refresh(); }
};
browser.permissions.onAdded.addListener(refresh);
browser.permissions.onRemoved.addListener(refresh);
refresh();
