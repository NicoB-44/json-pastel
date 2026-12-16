// Input and output sRGB channels are normalized to [0, 1].
export function srgbToOklab(channels) {
  const [r, g, b] = channels.map(value =>
    value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const lightness = .2104542553 * l + .793617785 * m - .0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
  const labB = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [lightness, a, labB];
}

export function oklabToLinearRgb(lightness, aa, bb) {
  const ll = (lightness + .3963377774 * aa + .2158037573 * bb) ** 3;
  const mm = (lightness - .1055613458 * aa - .0638541728 * bb) ** 3;
  const ss = (lightness - .0894841775 * aa - 1.291485548 * bb) ** 3;
  return [4.0767416621 * ll - 3.3077115913 * mm + .2309699292 * ss,
    -1.2684380046 * ll + 2.6097574011 * mm - .3413193965 * ss,
    -.0041960863 * ll - .7034186147 * mm + 1.707614701 * ss];
}

export function linearToSrgb(value) {
  const bounded = Math.max(0, Math.min(1, value));
  return bounded <= .0031308 ? bounded * 12.92 : 1.055 * bounded ** (1 / 2.4) - .055;
}
