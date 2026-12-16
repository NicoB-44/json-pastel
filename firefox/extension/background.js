const { session } = browser.storage;
const globalAccess = {origins: browser.runtime.getManifest().optional_host_permissions};
const enabled = () => browser.permissions.contains(globalAccess);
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
      ? 'JSON Pastel · Visualiseur ouvert dans cet onglet' : action.default_title})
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

async function inspect(id, type) {
  try {
    const [frame] = await browser.scripting.executeScript({
      target:{tabId:id}, func:inspectDocument, args:[type,crypto.randomUUID()]
    });
    const result = frame?.result || {state:'blocked'};
    if (result.state !== 'other' && !result.existing) await updateTab(id,result);
    if (result.enhanced) await countDisplay();
    return result;
  } catch (error) {
    return {state:'blocked',inaccessible:/Missing host permission/i.test(error.message)};
  }
}

browser.runtime.onInstalled.addListener(async ({reason, temporary}) => {
  // Retirer les anciennes autorisations ponctuelles lors d'une mise à jour.
  const legacy = (await browser.permissions.getAll()).origins.filter(origin =>
    /^https?:\/\//.test(origin) && !globalAccess.origins.includes(origin));
  if (legacy.length) await browser.permissions.remove({origins:legacy});
  const keys = Object.keys(await browser.storage.local.get(null)).filter(k => /^https?:\/\//.test(k));
  if (keys.length) await browser.storage.local.remove(keys);
  if (reason === 'install' && !temporary) await browser.runtime.openOptionsPage();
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
  if ((!json && type !== 'text/plain') || !await enabled()) return;
  await session.set({[pageKey(tabId)]: {type, origin:new URL(details.url).origin, requestId:details.requestId}});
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
  if (!page) return;
  await session.remove(pageKey(id));
  const tab = await browser.tabs.get(id).catch(() => null);
  if (tab?.url && new URL(tab.url).origin === page.origin && await enabled()) {
    await inspect(id,page.type);
  }
}, {properties:['status','url']});
browser.tabs.onRemoved.addListener(id => {
  session.remove([pageKey(id),viewKey(id)]);
  cancelPending(id);
});
browser.webRequest.onErrorOccurred.addListener(async ({tabId,requestId}) => {
  const page = (await session.get(pageKey(tabId)))[pageKey(tabId)];
  if (page?.requestId === requestId) await session.remove(pageKey(tabId));
}, navigation);

// Seulement au passage explicite en mode automatique depuis la popup.
// L’ouverture de la popup ne lit pas la page et ne lance aucune analyse.
browser.permissions.onAdded.addListener(async ({origins}) => {
  if (!origins?.length || !await enabled()) return;
  const pending = (await session.get(pendingKey))[pendingKey];
  if (!pending) return;
  await session.remove(pendingKey);
  const {id, expires} = pending;
  const tab = await browser.tabs.get(id).catch(() => null);
  if (!tab?.active || tab.status !== 'complete' || Date.now()>expires || !/^https?:\/\//.test(tab.url)) return;
  const result = await inspect(id,null);
  if (!result.inaccessible || !await enabled()) return;
  const current = await browser.tabs.get(id).catch(() => null);
  if (current?.active && current.url === tab.url && current.status === 'complete') {
    await browser.tabs.reload(id);
  }
});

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
  if (sender.url !== browser.runtime.getURL('popup.html')) throw Error('Source inconnue');
  if (msg.action === 'prepare') {
    const tab = await browser.tabs.get(msg.id);
    if (tab.active && tab.status === 'complete') {
      await session.set({[pendingKey]:{id:msg.id,expires:Date.now()+120000}});
    }
    return;
  }
  if (msg.action === 'status') {
    await session.remove(pendingKey);
    await pendingUsage;
    const [values,{enhancedTotal = 0}] = await Promise.all([
      session.get([viewKey(msg.id),'enhanced']), browser.storage.local.get('enhancedTotal')
    ]);
    return {auto:await enabled(),view:values[viewKey(msg.id)],session:values.enhanced || 0,total:enhancedTotal};
  }
  throw Error('Action inconnue.');
});
