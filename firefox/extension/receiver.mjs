import { startViewer } from './viewer/app.mjs';
import { renderSettings } from './render-settings.mjs';
import { readDefaults } from './preferences.mjs';

// Le document est transmis uniquement par le script de l'onglet qui a créé
// cette vue. Aucun JSON dans l'adresse, le stockage ou les messages de la page.
const token = location.hash.slice(1);
if (window !== window.top && token) {
  const source = await browser.runtime.sendMessage({action:'source',token});
  if (typeof source === 'string') {
    const [{view, theme}, storage] = await Promise.all([readDefaults(), renderSettings()]);
    const viewer = startViewer({storage, siteUrl: new URL('https://jsonpastel.net/')});
    viewer.openConfiguration({
      config: {...storage.read().config, themeMode: theme, hierarchicalColors: view !== 'raw'},
      graphic: view === 'graphic', fullscreen: true, linkFullscreen: true
    });
    const enhanced = viewer.loadDocument(source);
    // Un changement de préférence ne doit pas modifier les autres onglets.
    window.addEventListener('message', ({data}) => {
      if (data?.action === 'theme' && data.token === token &&
          ['light','dark','system'].includes(data.theme)) viewer.setTheme(data.theme);
    });
    let colors = viewer.watchPalette(next => {
      if (next.length === colors.length && next.every((color,i)=>color === colors[i])) return;
      colors = next;
      browser.runtime.sendMessage({action:'palette',token,colors});
    });
    await browser.runtime.sendMessage({action:'rendered',token,colors,enhanced});
  }
}
