export const message = key => browser.i18n.getMessage(key);
export const language = message('uiLanguage');

export function localize() {
  document.documentElement.lang = language;
  const site = language === 'fr' ? 'https://jsonpastel.net/fr/' : 'https://jsonpastel.net/';
  document.querySelector('.home-logo').href = site;
  document.getElementById('site').href = site;
  document.getElementById('about').href = site + 'about.html';
  for (const el of document.querySelectorAll('[data-msg]')) {
    el.textContent = message(el.dataset.msg);
  }
  for (const el of document.querySelectorAll('[data-label]')) {
    el.setAttribute('aria-label', message(el.dataset.label));
  }
}
