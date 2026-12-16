// The two strokes share a 275 × 124 design space. Sample at 4× so fine
// bristles survive scaling down to the mobile header.
const width = 275, height = 124, scale = 4;
const broad = {
  start: [69, 47, 37, 48, 33, 12, 23, 17, 28, 54, 34, 27, 42, 60, 78, 56, 48, 53, 75, 92],
  end: [198, 219, 210, 212, 224, 225, 222, 233, 229, 226, 246, 254, 248, 257, 253, 261, 258, 245, 219, 228, 220, 224, 207, 194],
};
const fine = {
  start: [95, 66, 54, 48, 45, 65, 75, 59, 68, 93],
  end: [203, 209, 231, 218, 237, 235, 223, 226, 212, 190],
};

function profile(points, ratio) {
  const index = ratio * (points.length - 1);
  const left = Math.floor(index);
  return points[left] + ((points[left + 1] ?? points[left]) - points[left]) * (index - left);
}

function layer() {
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  return ctx;
}

// Draw a fixed silhouette and a separate translucent texture once. Moving a
// color picker only repaints the fills, without shifting or retracing fibers.
function makeStroke(thin) {
  const { start, end } = thin ? fine : broad;
  const mask = layer(), texture = layer();
  let seed = thin ? 499 : 2026;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const noise = () => random() * 2 - 1;
  function curve(x, r) {
    const t = (x - 8) / 257;
    const arc = 76 * t * (1 - t);
    const tilt = 14 * (.5 - t);
    const top = thin ? 113 - 44 * t - arc * .72 : 83 - 72 * t - arc * 1.08;
    const bottom = thin ? 118 - 31 * t - arc * .60 : 105 - 40 * t - arc * .87;
    const tip = Math.max(0, t - .65) ** 2 * (thin ? 68 : 76);
    return top + tilt + (bottom - top) * r + Math.sin(7 * t + 6 * r) * (thin ? .42 : 1.04) + tip;
  }
  function fiber(ctx, from, to, r, spread, size, opacity) {
    const steps = Math.max(2, Math.ceil((to - from) / 2.3));
    const phase = random() * 2 * Math.PI, wobble = (.24 + random() * .68) * spread;
    ctx.beginPath();
    for (let j = 0; j <= steps; j++) {
      const x = from + (to - from) * j / steps;
      const dy = wobble * (Math.sin(.067 * x + phase) + .35 * Math.sin(.29 * x + phase) + noise() * .3);
      ctx.lineTo(x, curve(x, r) + dy);
    }
    ctx.globalAlpha = opacity;
    ctx.lineWidth = size;
    ctx.stroke();
  }
  const count = thin ? 190 : 510;
  for (let i = 0; i < count; i++) {
    const r = (i + random()) / count, edge = Math.abs(2 * r - 1) ** 7;
    const from = profile(start, r) + noise() * (thin ? 5 : 7) + Math.sin(121 * r) * 2;
    const to = profile(end, r) + noise() * (thin ? 3 : 4) + Math.sin(182 * r) * 1.5;
    fiber(mask, from, to, r, .12 + edge * 1.7, .53 + random() * .74, 1 - .6 * edge);
  }
  for (let i = 0; i < 85; i++) {
    const r = random(), from = profile(start, r), to = profile(end, r);
    if (i % 2) fiber(mask, Math.max(4, from - 16 * random()), from + 22, r, .4, .18 + random() * .65, .4 + random() * .58);
    else fiber(mask, to - 25, Math.min(272, to + random() * 9), r, .32, .2 + random() * .48, .6 + random() * .4);
  }
  function fleck(x, y, rx, ry, angle) {
    mask.beginPath();
    mask.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    mask.fill();
  }
  for (let i = 0; i < (thin ? 125 : 290); i++) {
    const r = i % 2, x = 25 + random() * 207;
    const y = curve(x, r) + (r ? 1 : -1) * random() ** 3 * 4.2;
    if (x < profile(start, r) - 34 || x > profile(end, r) + 12) continue;
    mask.globalAlpha = .35 + random() * .65;
    fleck(x, y, .18 + random() ** 2 * 1.07, .18 + random() * .58, -.35);
  }
  for (let i = 0; i < (thin ? 34 : 116); i++) {
    const r = random(), x = Math.max(6, profile(start, r) - random() * 23);
    mask.globalAlpha = .35 + random() * .65;
    fleck(x, curve(x, r) + noise() * 2, .28 + random() ** 3 * 1.2, .15 + random() * .56, -.52);
  }
  for (let i = 0; i < (thin ? 60 : 180); i++) {
    const r = random(), from = 15 + random() ** 2 * 142;
    const to = Math.min(270, from + 24 + random() * 178);
    texture.strokeStyle = i % 4 ? "#fff" : "#10172a";
    fiber(texture, from, to, r, .22, .17 + random() ** 3 * .76, .017 + random() * .075);
  }
  texture.strokeStyle = "#fff";
  for (let i = 0; i < 26; i++) {
    const r = .51 + noise() * .065;
    fiber(texture, 30 + random() * 50, 155 + random() * 65, r, .08, .2 + random() * .48, .047);
  }
  return { mask: mask.canvas, texture: texture.canvas };
}

function fillStroke(ctx, stroke, colors, thin) {
  ctx.save();
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(stroke.mask, 0, 0, width, height);
  ctx.globalCompositeOperation = "source-in";
  const fill = ctx.createLinearGradient(thin ? 55 : 23, 0, thin ? 228 : 254, 0);
  colors.forEach((color, i) => {
    if (!thin) fill.addColorStop(i / Math.max(1, colors.length - 1), color);
    else {
      fill.addColorStop(i / colors.length, color);
      fill.addColorStop((i + 1) / colors.length, color);
    }
  });
  ctx.save();
  if (thin) {
    // Slant the color boundaries around the middle of the lower stroke.
    const slope = Math.tan(30 * Math.PI / 180);
    ctx.transform(1, 0, -slope, 1, 87 * slope, 0);
  }
  ctx.fillStyle = fill;
  ctx.fillRect(-60, 0, width + 120, height);
  ctx.restore();
  ctx.globalCompositeOperation = "source-atop";
  ctx.drawImage(stroke.texture, 0, 0, width, height);
  ctx.restore();
}

let strokes;
export function paintPalette(canvas, colors) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.style.background = colors.length === 1 ? colors[0] : `linear-gradient(to right, ${colors.join(",")})`;
    return;
  }
  strokes ??= { broad: makeStroke(false), fine: makeStroke(true), buffer: layer() };
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  fillStroke(ctx, strokes.broad, colors, false);
  fillStroke(strokes.buffer, strokes.fine, colors, true);
  ctx.drawImage(strokes.buffer.canvas, 0, 0, width, height);
}
