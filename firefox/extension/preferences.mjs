// Les réglages graphiques et l'état du document restent dans le visualiseur.
export async function readDefaults() {
  const {view,theme} = await browser.storage.local.get(['view','theme']);
  return {
    view:['colored','raw'].includes(view) ? view : 'graphic',
    theme:['light','system'].includes(theme) ? theme : 'dark'
  };
}

export const access = { origins: browser.runtime.getManifest().optional_host_permissions };

export async function readDetection() {
  const [allowed, {automatic}] = await Promise.all([
    browser.permissions.contains(access), browser.storage.local.get('automatic')
  ]);
  return { allowed, active: allowed && automatic === true };
}
