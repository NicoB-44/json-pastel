import { readDefaults } from './preferences.mjs';
import { applyInterfacePalette } from './viewer/accent.mjs';
import { DEFAULT_CONFIG } from './viewer/config.mjs';

const $ = id => document.getElementById(id);
const auto = $('auto');
const themeButton = $('theme-toggle');
const themes = {
  dark: { next:'light', label:'Thème sombre. Passer au thème clair.' },
  light: { next:'system', label:'Thème clair. Suivre le thème du système.' },
  system: { next:'dark', label:'Thème du système. Passer au thème sombre.' }
};
const access = {origins: browser.runtime.getManifest().optional_host_permissions};
const options = $('options');
options.disabled = true;

function refresh(on) {
  auto.checked = on;
  $('why').hidden = on;
}
function showTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.title = themes[theme].label;
  themeButton.setAttribute('aria-label',themeButton.title);
}
function showDefaults({view,theme}) {
  document.querySelector('input[name=view][value='+view+']').checked = true;
  showTheme(theme);
}

async function start() {
  const [{id}] = await browser.tabs.query({currentWindow:true,active:true});
  const [status,defaults] = await Promise.all([
    browser.runtime.sendMessage({id,action:'status'}), readDefaults()
  ]);
  const colors = status.view?.colors ?? DEFAULT_CONFIG.palette;
  applyInterfacePalette(document.documentElement.style, colors);
  options.onclick = async () => {
    // Pass only the opening palette, including when Firefox reuses the options tab.
    await browser.storage.session.set({optionsPalette:colors});
    await browser.runtime.openOptionsPage();
    window.close();
  };
  options.disabled = false;
  $('icon').src = await paletteIcon(colors);
  const number = new Intl.NumberFormat('fr-FR');
  $('session').textContent = number.format(status.session);
  $('total').textContent = number.format(status.total);
  refresh(status.auto);
  showDefaults(defaults);
  async function save(name,value) {
    $('error').textContent = '';
    try {
      const writes = [browser.storage.local.set({[name]:value})];
      if (name === 'theme' && status.view?.colors) {
        writes.push(browser.tabs.sendMessage(id,{action:'theme',theme:value},{frameId:0}));
      }
      await Promise.all(writes);
    } catch {
      $('error').textContent = 'Impossible d’enregistrer ce réglage.';
      showDefaults(await readDefaults());
    }
  }
  $('defaults').onchange = ({target}) => save('view',target.value);
  themeButton.onclick = () => {
    const theme = themes[document.documentElement.dataset.theme].next;
    showTheme(theme);
    return save('theme',theme);
  };
  auto.onchange = async () => {
    $('error').textContent = '';
    auto.disabled = true;
    try {
      if (!auto.checked) {
        await browser.permissions.remove(access);
        refresh(await browser.permissions.contains(access));
        return;
      }
      // La demande doit partir pendant le clic. Firefox répond après la
      // fermeture de la popup, via permissions.onAdded en arrière-plan.
      const prepared = browser.runtime.sendMessage({action:'prepare',id});
      browser.permissions.request(access).catch(e => { $('error').textContent = e.message; });
      await prepared;
      window.close();
    } catch (e) {
      $('error').textContent = e.message;
      refresh(await browser.permissions.contains(access));
    } finally { auto.disabled = false; }
  };
  themeButton.disabled = $('defaults').disabled = auto.disabled = false;
  document.body.dataset.state = status.view?.state || 'other';
}
start().catch(e => { $('error').textContent = e.message; });
