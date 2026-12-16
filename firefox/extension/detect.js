// Fonction autonome, injectée uniquement dans le document principal.
async function inspectDocument(sourceType, token, manual) {
  const type = document.contentType.toLowerCase();
  if (!['text/plain', 'application/json'].includes(type) && !/^application\/[^/;]+\+json$/.test(type)) {
    return { state: 'other', type };
  }
  const previous = document.getElementById('json-pastel-viewer');
  if (previous) return {state: previous.dataset.state, type: previous.dataset.type, existing:true};
  const declared = sourceType || type;
  const json = /^application\/(?:[^/;]+\+)?json$/.test(declared);
  const pre = document.querySelector('body > pre');
  if (!pre) return { state: 'blocked' };
  const raw = pre.textContent;
  let state;
  if (raw.length > 5000000) state = json ? 'large' : 'other';
  // En texte brut, exiger un objet ou un tableau complet.
  else if (!json && !/^\s*[\[{]/.test(raw)) state = 'other';
  else {
    try { JSON.parse(raw); state = 'valid'; }
    catch { state = json ? 'invalid' : 'other'; }
  }
  if (state === 'other' || state === 'large') return {state, type:declared};

  const frame = document.createElement('iframe');
  frame.id = 'json-pastel-viewer';
  frame.title = 'JSON Pastel';
  frame.dataset.state = state;
  frame.dataset.type = declared;
  frame.dataset.mode = manual ? 'manual' : 'automatic';
  frame.referrerPolicy = 'no-referrer';
  frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;visibility:hidden';
  frame.src = browser.runtime.getURL('index.html') + '#' + token;
  // Garder le texte original accessible si la vue échoue au chargement.
  return new Promise(resolve => {
    let colors;
    function finish(ready, enhanced = false) {
      clearTimeout(timer);
      if (!ready) {
        browser.runtime.onMessage.removeListener(receive);
        frame.remove();
        resolve({state:'blocked'});
        return;
      }
      pre.hidden = true;
      document.documentElement.style.overflow = 'hidden';
      frame.style.visibility = 'visible';
      frame.dataset.ready = 'true';
      window.addEventListener('pageshow', event => {
        if (event.persisted && frame.isConnected) {
          browser.runtime.sendMessage({action:'restored',state,type:declared,colors});
        }
      });
      resolve({state, type:declared, enhanced,colors});
    }
    function receive(message, sender) {
      if (message.action === 'theme' && sender.id === browser.runtime.id &&
          sender.url === browser.runtime.getURL('popup.html') && frame.isConnected) {
        frame.contentWindow.postMessage({action:'theme',token,theme:message.theme},new URL(frame.src).origin);
        return Promise.resolve(true);
      }
      if (sender.id !== browser.runtime.id || message.token !== token) return;
      if (message.action === 'source' && !colors) return Promise.resolve(pre.textContent);
      if (message.action === 'rendered' && !colors) {
        colors = message.colors;
        finish(true, message.enhanced === true);
        return Promise.resolve(true);
      }
      if (message.action === 'palette' && colors && frame.isConnected) {
        colors = message.colors;
        return browser.runtime.sendMessage({action:'paletteChanged',state,type:declared,colors});
      }
    }
    const timer = setTimeout(() => finish(false), 15000);
    browser.runtime.onMessage.addListener(receive);
    document.body.prepend(frame);
  });
}
