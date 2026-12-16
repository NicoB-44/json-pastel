export const message = key => browser.i18n.getMessage(key);
export const language = message('uiLanguage');

export function localize() {
  document.documentElement.lang = language;
  for (const el of document.querySelectorAll('[data-msg]')) {
    el.textContent = message(el.dataset.msg);
  }
  for (const el of document.querySelectorAll('[data-label]')) {
    el.setAttribute('aria-label', message(el.dataset.label));
  }
}
