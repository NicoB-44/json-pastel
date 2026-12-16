const iconModules = Promise.all([
  import('./viewer/brand.mjs'), import('./viewer/accent.mjs'), import('./viewer/config.mjs')
]);

async function paletteIcon(colors) {
  if (!Array.isArray(colors) || !colors.length || colors.length > 24 ||
      !colors.every(c=>typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) {
    return 'favicon.svg';
  }
  const [{faviconSvg}, {iconColors}, {DEFAULT_CONFIG}] = await iconModules;
  const defaults = DEFAULT_CONFIG.palette;
  if (colors.length === defaults.length && colors.every((color,i)=>color.toUpperCase() === defaults[i])) {
    return 'favicon.svg';
  }
  // Conserver les couleurs propres à l’onglet pour un nuancier personnalisé.
  function bars(theme) {
    const [first,last] = iconColors(colors,theme);
    return [first, `color-mix(in srgb, ${first} 67%, ${last})`,
      `color-mix(in srgb, ${first} 33%, ${last})`, last];
  }
  return 'data:image/svg+xml,' + encodeURIComponent(faviconSvg({light:bars('light'),dark:bars('dark')}));
}
