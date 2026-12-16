// The mark keeps its own colors when the document palette changes.
export const brandColors = {
  light: ["#db5183", "#458bda", "#219a84", "#bf8007"],
  dark: ["#ff8fb5", "#83c1ff", "#6fe3cb", "#ffda77"],
};

// Align the four strokes to whole pixels at the browser's 16px icon size.
// The browser chrome can use a different theme from the document.
export function faviconSvg({ light, dark } = brandColors) {
  const bars = [[0, 11], [3, 13], [6, 8], [0, 7]];
  const rules = dark.map((color, i) => `rect:nth-of-type(${i + 1}){fill:${color}}`).join("");
  const lines = bars.map(([x, width], i) =>
    `  <rect x="${x}" y="${i * 4}" width="${width}" height="3" rx="1.5" fill="${light[i]}"/>`).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
  <style>@media (prefers-color-scheme:dark){${rules}}</style>
${lines}
</svg>`;
}
