import { language, localize, message } from './locale.mjs';
import { readDefaults, access } from './preferences.mjs';
import { applyInterfacePalette } from './viewer/accent.mjs';
import { DEFAULT_CONFIG } from './viewer/config.mjs';

const $ = id => document.getElementById(id);
const auto = $('auto');
const themeButton = $('theme-toggle');
localize();
const themes = {
  dark: { next:'light', label:'themeDarkNext' },
  light: { next:'system', label:'themeLightNext' },
  system: { next:'dark', label:'themeSystemNext' }
};
const make = $('make');
const why = $('why');
const options = $('options');
options.title = message('settingsTitle');
$('site').href = language === 'fr' ? 'https://jsonpastel.net/fr/' : 'https://jsonpastel.net/';
$('about').href = $('site').href + 'about.html';
const label = message('manualAction');
const pastel = document.createElement('b');
const offset = Math.max(0, label.indexOf('Pastel'));
pastel.textContent = label.slice(offset);
make.append(label.slice(0,offset), pastel);

function refresh(on) {
  auto.checked = on;
  $('manual').hidden = on;
  why.hidden = on;
}
function showTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.title = message(themes[theme].label);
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
  const number = new Intl.NumberFormat(browser.i18n.getUILanguage());
  $('session').textContent = number.format(status.session);
  $('total').textContent = number.format(status.total);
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
      $('error').textContent = message('saveError');
      showDefaults(await readDefaults());
    }
  }
  $('defaults').onchange = ({target}) => save('view',target.value);
  themeButton.onclick = () => {
    const theme = themes[document.documentElement.dataset.theme].next;
    showTheme(theme);
    return save('theme',theme);
  };
  function display(state) {
    const visible = ['valid','invalid'].includes(state);
    make.hidden = visible;
    const keys = {other:'noJson', blocked:'restricted', large:'largeDocument', reload:'manualReload', error:'openError'};
    why.textContent = message(visible ? 'jsonShown' : keys[state] || 'manualHelp');
  }
  let reload;
  async function showDetection(on) {
    const state = status.view?.state;
    reload = !on && !['valid','invalid'].includes(state)
      ? await browser.runtime.sendMessage({id,action:'manualPlan'}) : null;
    display(reload ? 'reload' : state);
    if (reload?.host) why.textContent += ' ' + message('temporaryHost');
    refresh(on);
  }
  // Ne pas réutiliser le diagnostic du document précédent.
  browser.tabs.onUpdated.addListener((tabId, change) => {
    if (tabId === id && (change.status === 'loading' || change.url)) window.close();
  }, {properties:['status','url']});
  await showDetection(status.auto);
  make.onclick = async () => {
    make.disabled = true;
    try {
      if (reload?.host) return await request({origins:[reload.host]},'reload',reload.host);
      if (reload) {
        await browser.runtime.sendMessage({id,action:'reload'});
        window.close();
        return;
      }
      const result = await browser.runtime.sendMessage({id,action:'manual'});
      display(result.state);
      if (make.hidden) window.close();
    } catch {
      display('error');
    } finally { make.disabled = false; }
  };

  // La popup doit se fermer pour laisser la demande native au premier plan.
  async function request(origins, action, host) {
    const prepared = browser.runtime.sendMessage({action:'prepare',id,kind:action,host});
    browser.permissions.request(origins).catch(() => { $('error').textContent = message('accessError'); });
    await prepared;
    window.close();
  }
  auto.onchange = async () => {
    $('error').textContent = '';
    auto.disabled = true;
    try {
      if (auto.checked && !status.allowed) return await request(access,'auto');
      await browser.runtime.sendMessage({id,action:'automatic',value:auto.checked});
      await showDetection(auto.checked);
      if (auto.checked) window.close();
    } catch {
      $('error').textContent = message('accessError');
      refresh(!auto.checked);
    } finally { auto.disabled = false; }
  };
  themeButton.disabled = $('defaults').disabled = auto.disabled = make.disabled = false;
  document.body.dataset.state = status.view?.state || 'other';
}

start().catch(() => { $('error').textContent = message('settingsError'); });
