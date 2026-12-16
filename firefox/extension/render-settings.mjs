import { freshConfig, validateConfig } from './viewer/config.mjs';

// Only display preferences can cross documents. The popup owns view and theme.
// Keep typography together since the line height depends on the font size.
const groups = [
  ['palette'], ['paletteMode'], ['syntax'], ['fontSize', 'lineHeight'],
  ['indent'], ['roundedLines'], ['cornerRadius'], ['autoMinimize'],
  ['saturationEnabled'], ['saturationStart'], ['saturationEnd'],
  ['brightnessEnabled'], ['brightnessStart'], ['brightnessEnd'],
  ['transparencyEnabled'], ['transparencyStart'], ['transparencyEnd'],
  ['levelShadows'], ['shadowIntensity'], ['shadowBlur'],
  ['radialGradients'], ['gradientIntensity']
];
const key = group => 'render.' + group[0];

export async function renderSettings(storage = browser.storage.local) {
  let current = freshConfig();
  let stored;
  try {
    stored = await storage.get(groups.map(key));
  } catch {
    // A storage failure must not block opening the document.
    stored = {};
  }
  for (const group of groups) {
    const values = stored[key(group)];
    if (!Array.isArray(values) || group.length !== values.length) continue;
    const change = Object.fromEntries(group.map((field, i) => [field, values[i]]));
    try { current = validateConfig({...current, ...change}); }
    catch { /* Ignore an invalid preference without losing the others. */ }
  }
  return {
    read: () => ({config: structuredClone(current)}),
    write(config, _fullscreen, reset = false) {
      const next = validateConfig(config);
      const changes = {};
      // An older tab editing its font must not undo a palette picked in another tab.
      for (const group of groups) {
        const values = group.map(field => next[field]);
        if (reset || JSON.stringify(values) !== JSON.stringify(group.map(field => current[field]))) {
          changes[key(group)] = values;
        }
      }
      current = next;
      if (!Object.keys(changes).length) return;
      return storage.set(changes).catch(() => {
        console.warn('JSON Pastel: could not save display preferences.');
      });
    }
  };
}
