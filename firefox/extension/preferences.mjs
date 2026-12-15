// Les réglages graphiques et l'état du document restent dans le visualiseur.
export async function readDefaults() {
  const {view,theme} = await browser.storage.local.get(['view','theme']);
  return {
    view:['colored','raw'].includes(view) ? view : 'graphic',
    theme:['light','system'].includes(theme) ? theme : 'dark'
  };
}
