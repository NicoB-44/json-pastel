const { session } = browser.storage;
const globalAccess = {origins: browser.runtime.getManifest().optional_host_permissions};
const preferences = import('./preferences.mjs');
const detection = async () => (await preferences).readDetection();
const enabled = async () => (await detection()).active;
const pageKey = id => 'page:' + id;
const viewKey = id => 'view:' + id;
const pendingKey = 'pendingReload';
const navigation = {urls:globalAccess.origins, types:['main_frame']};

// L’icône décrit le visualiseur dans cet onglet, indépendamment du réglage
// global. Une navigation rétablit l’icône neutre avant la prochaine analyse.
async function updateTab(id, result) {
  const visible = ['valid','invalid'].includes(result?.state);
  const action = browser.runtime.getManifest().action;
  const colors = result?.colors;
  const path = visible ? await paletteIcon(colors) : action.default_icon;
  await Promise.all([
    result ? session.set({[viewKey(id)]:{state:result.state,colors}})
           : session.remove(viewKey(id)),
    browser.action.setIcon({tabId:id,path}),
    browser.action.setTitle({tabId:id,title:visible
      ? browser.i18n.getMessage('toolbarOpen') : action.default_title})
  ]).catch(() => {}); // L'onglet peut avoir été fermé pendant le rendu.
}

let pendingUsage = Promise.resolve();
function countDisplay() {
  pendingUsage = pendingUsage.then(async () => {
    const [{enhanced = 0},{enhancedTotal = 0}] = await Promise.all([
      session.get('enhanced'), browser.storage.local.get('enhancedTotal')
    ]);
    await Promise.all([
      session.set({enhanced:enhanced+1}),
      browser.storage.local.set({enhancedTotal:enhancedTotal+1})
    ]);
  }).catch(() => console.warn('Compteur local indisponible.'));
  return pendingUsage;
}

const missingHostAccess = error => /Missing host permission/i.test(error.message);

async function inspect(id, type, manual = false) {
  try {
    const [frame] = await browser.scripting.executeScript({
      target:{tabId:id}, func:inspectDocument, args:[type,crypto.randomUUID(),manual]
    });
    const result = frame?.result || {state:'blocked'};
    if (result.state !== 'other' && !result.existing) await updateTab(id,result);
    if (result.enhanced) await countDisplay();
    return result;
  } catch (error) {
    return {state:'blocked',inaccessible:missingHostAccess(error)};
  }
}

// Seul le premier chargement de l’onglet créé à l’installation reçoit l’accueil.
// Aucun marqueur dans l’URL, le profil ou les préférences de l’utilisateur.
let installationTab;
browser.runtime.onInstalled.addListener(async ({reason}) => {
  // Ne retirer que les accès liés aux anciennes préférences par site.
  const keys = Object.keys(await browser.storage.local.get(null)).filter(k => /^https?:\/\//.test(k));
  if (keys.length) {
    const sites = new Set(keys.map(hostFor));
    const legacy = (await browser.permissions.getAll()).origins.filter(origin => sites.has(origin));
    if (legacy.length) await browser.permissions.remove({origins:legacy});
    await browser.storage.local.remove(keys);
  }
  if (reason === 'install') {
    installationTab = browser.tabs.create({url:browser.runtime.getURL('options.html')})
      .then(tab => tab.id);
    await installationTab;
  }
  if (reason === 'update' && (await browser.storage.local.get('automatic')).automatic === undefined) {
    await browser.storage.local.set({automatic:await browser.permissions.contains(globalAccess)});
  }
});

// Une seule navigation explicitement confirmée. L’URL reste en mémoire et
// n’est pas enregistrée dans les préférences ni transmise au visualiseur.
const reloads = new Map();
const hostFor = url => {
  const {protocol,hostname} = new URL(url);
  return protocol + '//' + hostname + '/*';
};
async function releaseHost(host) {
  if (host) await browser.permissions.remove({origins:[host]});
}
async function finishReload(id) {
  const job = reloads.get(id);
  if (!job) return;
  reloads.delete(id);
  clearTimeout(job.timer);
  await releaseHost(job.host);
}

async function reloadOnce(id, url, host) {
  const tab = await browser.tabs.get(id).catch(() => null);
  if (!tab?.active || tab.url !== url || tab.status !== 'complete' || reloads.has(id)) {
    await releaseHost(host);
    return;
  }
  const timer = setTimeout(() => finishReload(id), 25000);
  reloads.set(id,{url,host,timer});
  try { await browser.tabs.reload(id); }
  catch { await finishReload(id); }
}

browser.permissions.onRemoved.addListener(async ({origins}) => {
  if (origins?.some(origin => globalAccess.origins.includes(origin)) &&
      !await browser.permissions.contains(globalAccess)) {
    await browser.storage.local.set({automatic:false});
  }
});

// Le lecteur natif protège les documents JSON. Les présenter en texte à Firefox
// avant son intervention, uniquement pour une navigation principale autorisée.
browser.webRequest.onHeadersReceived.addListener(async details => {
  const {tabId, responseHeaders, statusCode} = details;
  if (tabId < 0 || !responseHeaders || [204,205,206].includes(statusCode) || (statusCode >= 300 && statusCode < 400)) return;
  const header = name => responseHeaders.find(h => h.name.toLowerCase() === name);
  const content = header('content-type');
  const type = content?.value?.split(';')[0].trim().toLowerCase();
  if (!type || /^\s*attachment/i.test(header('content-disposition')?.value || '')) return;
  const json = /^application\/(?:[^/;]+\+)?json$/.test(type);
  if (!json && type !== 'text/plain') return;
  const job = reloads.get(tabId);
  const manual = !!job && !job.claimed && details.method === 'GET' &&
    job.url.split('#')[0] === details.url.split('#')[0];
  if (!manual && !await enabled()) return;
  if (manual) job.claimed = true;
  await session.set({[pageKey(tabId)]: {type, manual, origin:new URL(details.url).origin, requestId:details.requestId}});
  if (json) {
    content.value = 'text/plain; charset=utf-8';
    return {responseHeaders};
  }
}, navigation, ['blocking','responseHeaders']);

async function cancelPending(id) {
  const pending = (await session.get(pendingKey))[pendingKey];
  if (pending?.id === id) await session.remove(pendingKey);
}

browser.tabs.onUpdated.addListener(async (id, info) => {
  if (info.status === 'loading' || info.url) await cancelPending(id);
  if (info.status === 'loading') return updateTab(id,null);
  if (info.status !== 'complete') return;
  const page = (await session.get(pageKey(id)))[pageKey(id)];
  try {
    if (!page) return;
    await session.remove(pageKey(id));
    const tab = await browser.tabs.get(id).catch(() => null);
    if (!tab?.url || new URL(tab.url).origin !== page.origin) return;
    if (page.manual ? reloads.get(id)?.claimed : await enabled()) {
      await inspect(id,page.type,page.manual);
    }
  } finally { await finishReload(id); }
}, {properties:['status','url']});
browser.tabs.onRemoved.addListener(id => {
  session.remove([pageKey(id),viewKey(id)]);
  cancelPending(id);
  finishReload(id);
});
browser.webRequest.onErrorOccurred.addListener(async ({tabId,requestId}) => {
  const page = (await session.get(pageKey(tabId)))[pageKey(tabId)];
  if (page?.requestId === requestId) await session.remove(pageKey(tabId));
  await finishReload(tabId);
}, navigation);

async function activePage(id) {
  const tab = await browser.tabs.get(id).catch(() => null);
  if (!tab?.active || tab.status !== 'complete' || !/^https?:/.test(tab.url)) return;
  return tab;
}

async function setAutomatic(id,value) {
  if (value && !await browser.permissions.contains(globalAccess)) throw Error('Missing permission');
  await browser.storage.local.set({automatic:value});
  if (!value) return;
  const tab = await activePage(id);
  if (!tab) return;
  const result = await inspect(id,null);
  if (!result.inaccessible || !await enabled()) return;
  const current = await activePage(id);
  if (current?.url === tab.url) await browser.tabs.reload(id);
}

// Firefox ferme la popup avant que l’utilisateur réponde. Seul un accord
// correspondant au clic dans ce même onglet peut terminer l’action.
browser.tabs.onActivated.addListener(() => session.remove(pendingKey));
browser.permissions.onAdded.addListener(async ({origins}) => {
  if (!origins?.length) return;
  const pending = (await session.get(pendingKey))[pendingKey];
  if (!pending) return;
  await session.remove(pendingKey);
  const {id,kind,host,expires} = pending;
  if (Date.now() > expires) {
    if (kind === 'reload' && origins.includes(host)) await releaseHost(host);
    return;
  }
  if (kind === 'auto' && await browser.permissions.contains(globalAccess)) {
    await setAutomatic(id,true);
  } else if (kind === 'reload' && origins.includes(host)) {
    const tab = await activePage(id);
    if (tab && hostFor(tab.url) === host) await reloadOnce(id,tab.url,host);
    else await releaseHost(host);
  }
});

// Avant d’afficher le bouton, vérifier uniquement si Firefox autorise
// l’injection. Aucun accès au contenu et aucune requête au site à ce stade.
async function manualPlan(id) {
  const tab = await activePage(id);
  if (!tab) return null;
  try {
    await browser.scripting.executeScript({target:{tabId:id}, func:() => true});
    return null;
  } catch (error) {
    if (!missingHostAccess(error)) return null;
  }
  const host = hostFor(tab.url);
  const allowed = await browser.permissions.contains({origins:[host]});
  return {host:allowed ? null : host};
}

browser.runtime.onMessage.addListener(async (msg, sender) => {
  if (['restored','paletteChanged'].includes(msg.action) && sender.tab && sender.frameId === 0) {
    return updateTab(sender.tab.id,msg);
  }
  if (['source','rendered','palette'].includes(msg.action)) {
    if (!sender.tab || !sender.frameId || !/^[a-f0-9-]{36}$/.test(msg.token) ||
        sender.url.split('#')[0] !== browser.runtime.getURL('index.html')) {
      throw Error('Vue inconnue.');
    }
    return browser.tabs.sendMessage(sender.tab.id, msg, {frameId:0});
  }
  if (msg.action === 'claimWelcome' && sender.url === browser.runtime.getURL('options.html')) {
    const pending = installationTab;
    if (!pending || await pending !== sender.tab?.id || pending !== installationTab) return false;
    installationTab = undefined;
    return true;
  }
  if (sender.url !== browser.runtime.getURL('popup.html')) throw Error('Source inconnue');
  if (msg.action === 'manualPlan') return manualPlan(msg.id);
  if (msg.action === 'manual') {
    if (!await activePage(msg.id)) return {state:'blocked'};
    const {state} = await inspect(msg.id,null,true);
    return {state};
  }
  if (msg.action === 'automatic') return setAutomatic(msg.id,msg.value === true);
  if (msg.action === 'reload') {
    const tab = await activePage(msg.id);
    if (tab && await browser.permissions.contains({origins:[hostFor(tab.url)]})) {
      await reloadOnce(msg.id,tab.url);
    }
    return;
  }
  if (msg.action === 'prepare') {
    const {id,kind,host} = msg;
    const tab = await browser.tabs.get(id);
    if (tab.active && (kind === 'auto' || (kind === 'reload' && host === hostFor(tab.url)))) {
      await session.set({[pendingKey]:{id,kind,host,expires:Date.now()+120000}});
    }
    return;
  }
  if (msg.action === 'status') {
    await session.remove(pendingKey);
    await pendingUsage;
    const [values,{enhancedTotal = 0}] = await Promise.all([
      session.get([viewKey(msg.id),'enhanced']), browser.storage.local.get('enhancedTotal')
    ]);
    const {allowed,active} = await detection();
    return {allowed,auto:active,view:values[viewKey(msg.id)],session:values.enhanced || 0,total:enhancedTotal};
  }
  throw Error('Action inconnue.');
});
