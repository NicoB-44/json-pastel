import { localize, message } from './locale.mjs';
import { readDefaults, access, readDetection } from './preferences.mjs';
import { applyInterfacePalette } from './viewer/accent.mjs';
import { DEFAULT_CONFIG } from './viewer/config.mjs';

localize();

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
const permission = document.getElementById('permission');
const section = document.getElementById('detection');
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
    themeError.textContent = message('themeError');
    await refreshTheme();
  }
};
browser.storage.local.onChanged.addListener(changes => {
  if (changes.theme) refreshTheme();
});
refreshTheme();

let busy = false;
let revision = 0;
async function refresh() {
  const request = ++revision;
  try {
    const {allowed,active} = await readDetection();
    if (request !== revision) return;
    section.dataset.enabled = String(active);
    section.dataset.allowed = String(allowed);
    toggle.setAttribute('aria-checked', String(active));
    toggle.title = message(active ? 'autoDisable' : 'autoEnable');
    toggle.firstElementChild.textContent = message(active ? 'autoEnabled' : 'autoEnable');
    document.getElementById('hint').hidden = active;
    statusText.textContent = message(allowed ? 'granted' : 'notGranted');
    permission.textContent = message(allowed ? 'revoke' : 'allow');
    toggle.disabled = permission.disabled = busy;
  } catch {
    feedback.textContent = message('settingsError');
  }
}

// L’accès seul n’active jamais la détection. La demande reste dans le geste utilisateur.
async function change(requestActivation) {
  busy = toggle.disabled = permission.disabled = true;
  feedback.textContent = '';
  // Une demande depuis cette page remplace toute tentative abandonnée dans la popup.
  browser.storage.session.remove('pendingReload');
  try {
    if (requestActivation && section.dataset.enabled === 'true') {
      await browser.storage.local.set({automatic:false});
    } else if (!requestActivation && section.dataset.allowed === 'true') {
      await browser.permissions.remove(access);
    } else if (!await browser.permissions.request(access)) {
      feedback.textContent = message('accessDenied');
    } else if (requestActivation) {
      await browser.storage.local.set({automatic:true});
    }
  } catch {
    feedback.textContent = message('accessError');
  } finally {
    busy = false;
    await refresh();
  }
}
toggle.onclick = () => change(true);
permission.onclick = () => change(false);
browser.permissions.onAdded.addListener(() => {
  feedback.textContent = '';
  refresh();
});
browser.permissions.onRemoved.addListener(refresh);
browser.storage.local.onChanged.addListener(changes => {
  if (changes.automatic) refresh();
});
refresh();
