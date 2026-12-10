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

export function deriveAccent(hex) {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
  const current = luminance(channels);

  // Keep fills pastel and give thin outlines and small links contrast on their theme's surfaces.
  return {
    fill: toHex(matchLuminance(channels, Math.max(.48, Math.min(.70, current)))),
    lightInk: toHex(matchLuminance(channels, .13)),
    darkInk: toHex(matchLuminance(channels, .38)),
  };
}
