// Réutiliser le SVG natif pour conserver le tracé et le thème de la barre d’outils.
const iconTemplate = fetch(browser.runtime.getURL('icon-active.svg')).then(r=>r.text());

const paletteModule = import('./viewer/accent.mjs');

async function paletteIcon(colors) {
  if (!Array.isArray(colors) || !colors.length || colors.length > 24 ||
      !colors.every(c=>typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) {
    return 'icon-active.svg';
  }
  const {iconColors} = await paletteModule;
  // Le SVG choisit la paire selon le thème de la surface qui l'affiche.
  const styles = ['light','dark'].map(theme => {
    const [first,last] = iconColors(colors,theme);
    return `--first-${theme}:${first};--last-${theme}:${last}`;
  }).join(';');
  const svg = (await iconTemplate).replace('<svg ', `<svg style="${styles}" `);
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
