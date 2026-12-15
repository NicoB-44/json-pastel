// Réutiliser le SVG natif pour conserver le tracé et le thème de la barre d’outils.
const iconTemplate = fetch(browser.runtime.getURL('icon-active.svg')).then(r=>r.text());

const paletteModule = import('./viewer/accent.mjs');

async function paletteIcon(colors) {
  if (!Array.isArray(colors) || !colors.length || colors.length > 24 ||
      !colors.every(c=>typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) {
    return 'icon-active.svg';
  }
  const {iconColors} = await paletteModule;
  const pair = iconColors(colors);
  let index = 0;
  const svg = (await iconTemplate).replace(/(<stop\b[^>]*?\bstop-color=")#[0-9a-f]{6}/gi,
    (_, prefix) => prefix + pair[index++]);
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
