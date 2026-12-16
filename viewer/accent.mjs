function luminance(channels) {
  const [red, green, blue] = channels.map((channel) => {
    const srgb = channel / 255;
    return srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4;
  });
  return .2126 * red + .7152 * green + .0722 * blue;
}

function matchLuminance(channels, target) {
  const current = luminance(channels);
  if (current === target) return channels;

  // Blending toward black or white preserves the hue, including neutral grays.
  const endpoint = current < target ? 255 : 0;
  const blend = (amount) => channels.map((channel) => channel + (endpoint - channel) * amount);
  let low = 0;
  let high = 1;
  for (let step = 0; step < 16; step++) {
    const middle = (low + high) / 2;
    if ((luminance(blend(middle)) < target) === (current < target)) low = middle;
    else high = middle;
  }
  return blend((low + high) / 2);
}

function toHex(channels) {
  return "#" + channels.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("");
}

function lightThemeAccent(channels, maximumLuminance) {
  if (luminance(channels) <= maximumLuminance) return channels;

  // Lower OKLab lightness while retaining the palette's hue and chroma.
  // Mixing a pale color with black also reduces its chroma, making pinks look gray.
  const [r, g, b] = channels.map((channel) => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const originalLightness = .2104542553 * l + .793617785 * m - .0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
  const labB = .0259040371 * l + .7827717662 * m - .808675766 * s;
  function linearRgb(lightness, chromaScale) {
    const aa = a * chromaScale;
    const bb = labB * chromaScale;
    const ll = (lightness + .3963377774 * aa + .2158037573 * bb) ** 3;
    const mm = (lightness - .1055613458 * aa - .0638541728 * bb) ** 3;
    const ss = (lightness - .0894841775 * aa - 1.291485548 * bb) ** 3;
    return [4.0767416621 * ll - 3.3077115913 * mm + .2309699292 * ss,
      -1.2684380046 * ll + 2.6097574011 * mm - .3413193965 * ss,
      -.0041960863 * ll - .7034186147 * mm + 1.707614701 * ss];
  }
  function atLightness(lightness) {
    let rgb = linearRgb(lightness, 1);
    if (rgb.some((value) => value < 0 || value > 1)) {
      // Reduce chroma only as needed to stay in sRGB, without rotating the hue.
      let low = 0;
      let high = 1;
      for (let step = 0; step < 16; step++) {
        const middle = (low + high) / 2;
        if (linearRgb(lightness, middle).every((value) => value >= 0 && value <= 1)) low = middle;
        else high = middle;
      }
      rgb = linearRgb(lightness, low);
    }
    return rgb.map((value) => {
      const bounded = Math.max(0, Math.min(1, value));
      return 255 * (bounded <= .0031308 ? bounded * 12.92 : 1.055 * bounded ** (1 / 2.4) - .055);
    });
  }
  let low = 0;
  let high = originalLightness;
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2;
    if (luminance(atLightness(middle)) <= maximumLuminance) low = middle;
    else high = middle;
  }
  return atLightness(low);
}

export function deriveAccent(hex) {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
  const current = luminance(channels);

  // Small text needs stronger contrast than large headings and control outlines.
  return {
    fill: toHex(matchLuminance(channels, Math.max(.48, Math.min(.70, current)))),
    lightInk: toHex(lightThemeAccent(channels, .15)),
    lightAccent: toHex(lightThemeAccent(channels, .24)),
    darkInk: toHex(matchLuminance(channels, .38)),
  };
}

// At 100% HSL saturation, rescaling the RGB range around L preserves hue.
// Achromatic swatches have no hue, so keep them neutral at the same L.
function iconColor(hex, lightness) {
  const rgb = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const min = Math.min(...rgb);
  const range = Math.max(...rgb) - min;
  if (!range) return toHex(rgb.map(() => lightness * 255));
  const low = Math.max(0, 2 * lightness - 1);
  const high = Math.min(1, 2 * lightness);
  return toHex(rgb.map(channel => 255 * (low + (high - low) * ((channel - min) / range))));
}

export function iconColors(palette, theme) {
  const lightness = theme === "light" ? .35 : .65;
  return [iconColor(palette[0], lightness), iconColor(palette.at(-1), lightness)];
}

// CSS lists stops from the center out. The last swatch belongs at the
// bottom right, the first on the outer ring, then the native page color.
export function paletteBackdrop(palette) {
  const stops = palette.map((color, index) => {
    const depth = (index + 1) / palette.length;
    const tint = `oklch(from ${color} var(--tint-lightness) min(c, var(--tint-chroma)) h)`;
    const weight = 52 + depth * 48;
    const radius = (100 * (1 - depth)).toFixed(3);
    return `color-mix(in oklab, ${tint} ${weight}%, var(--page)) ${radius}%`;
  }).reverse();
  return `radial-gradient(ellipse farthest-corner at 100% 100% in oklab, ${stops.join(", ")}, var(--page) 100%)`;
}

function titleGradient(palette) {
  const stops = palette.map(color =>
    `oklch(from ${color} var(--title-lightness) min(c * 2.5, 0.14) h)`
  ).reverse();
  if (stops.length === 1) stops.push(stops[0]);
  // Keep the period in the last color. On either axis the half-size ellipse
  // reaches the second swatch at 50% and fades to the first at 30% (1 - .5 × 1.4).
  stops[0] += " 30%";
  if (stops.length > 2) stops[stops.length - 2] += " 100%";
  stops[stops.length - 1] += " 140%";
  return `radial-gradient(ellipse 50% 50% at 100% 100% in oklab, ${stops.join(", ")})`;
}

export function applyInterfacePalette(style, palette) {
  const accent = deriveAccent(palette[0]);
  const light = iconColors(palette, "light");
  const dark = iconColors(palette, "dark");
  const stops = light.map((color, i) => `light-dark(${color}, ${dark[i]})`);
  style.setProperty("--accent", accent.fill);
  style.setProperty("--accent-ink-light", accent.lightInk);
  style.setProperty("--accent-ui-light", accent.lightAccent);
  style.setProperty("--accent-ink-dark", accent.darkInk);
  style.setProperty("--title-gradient", titleGradient(palette));
  style.setProperty("--palette-backdrop", paletteBackdrop(palette));
  style.setProperty("--mode-gradient", `linear-gradient(135deg, ${stops.join(", ")})`);
}
