import { exportFooter, surfaceColor } from "./engine.mjs";
import { buildSurfaces, paintSurfaceCanvas } from "./surfaces.mjs";
import { graphicImage, drawGraphicImage } from "./graphic-export.mjs";

export async function pngBlob(view) {
  const { model: snapshot, theme: selectedTheme } = view;
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser cannot export PNG images.");
  const font = `${snapshot.fontSize}px Consolas, "Liberation Mono", monospace`;
  const lineHeight = snapshot.lineHeight;
  context.font = font;
  const characterWidth = context.measureText(" ").width;
  const image = view.mode === "graphic" ? graphicImage(view) : null;
  // Text lines need room for their mirrored indentation and a gap after the text.
  const width = image ? image.width + 64 : Math.max(640, Math.ceil(Math.max(...snapshot.lines.map((line) =>
    context.measureText(line.text).width + line.indents.length * snapshot.indent * characterWidth))) + 86);
  const height = (image ? image.height : snapshot.lines.length * lineHeight) + 96;
  const scale = 2;
  if (width * scale > 16384 || height * scale > 16384 || width * height * scale * scale > 32_000_000) {
    throw new Error("This JSON is too large for a full 2× PNG. Export HTML to keep all lines and colors.");
  }
  canvas.width = width * scale;
  canvas.height = height * scale;
  context.scale(scale, scale);
  context.fillStyle = surfaceColor(selectedTheme);
  context.fillRect(0, 0, width, height);
  if (image) await drawGraphicImage(context, image, scale);
  else drawLines(context, snapshot, font, width, characterWidth);

  const footer = exportFooter(snapshot, selectedTheme);
  const baseline = height - 26;
  drawLogo(context, footer, 32, baseline);
  context.font = '11px "Segoe UI", sans-serif';
  context.fillStyle = footer.muted;
  context.textAlign = "right";
  context.fillText(footer.summary, width - 32, baseline);
  const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("Could not create the PNG. Try exporting HTML.");

  // The PNG signature (8 bytes) and mandatory IHDR chunk (25 bytes) come first.
  const afterHeader = 8 + 25;
  return new Blob([
    png.slice(0, afterHeader),
    pngText("Software", "JSON Pastel"),
    pngText("Comment", footer.url),
    png.slice(afterHeader),
  ], { type: "image/png" });
}

function drawLogo(context, footer, x, baseline) {
  context.save();
  context.translate(x + 8, baseline - 6);
  context.rotate(-8 * Math.PI / 180);
  footer.tiles.forEach((color, i) => {
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(i % 2 * 9 - 8, i < 2 ? -8 : 1, 7, 7, 1.5);
    context.fill();
  });
  context.restore();

  context.save();
  context.letterSpacing = "-0.7px";
  context.fillStyle = footer.ink;
  const bold = '700 18px "Segoe UI", sans-serif';
  context.font = bold;
  x += 26;
  context.fillText("json", x, baseline);
  x += context.measureText("json").width;
  context.font = '18px "Segoe UI", sans-serif';
  context.fillText(" pastel", x, baseline);
  x += context.measureText(" pastel").width;
  context.font = bold;
  context.fillStyle = footer.tiles[0];
  context.fillText(".", x, baseline);
  context.restore();
}

// Both attribution fields are ASCII, a subset of the Latin-1 used by PNG tEXt.
function pngText(key, value) {
  const body = new TextEncoder().encode("tEXt" + key + "\0" + value);
  const chunk = new Uint8Array(body.length + 8);
  const fields = new DataView(chunk.buffer);
  fields.setUint32(0, body.length - 4);
  chunk.set(body, 4);
  // PNG checksums cover the chunk type and data, excluding the length.
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  fields.setUint32(4 + body.length, ~crc);
  return chunk;
}

function drawLines(context, snapshot, font, width, characterWidth) {
  const lineHeight = snapshot.lineHeight;
  context.font = font;
  paintSurfaceCanvas(context, buildSurfaces(snapshot.lines), snapshot, { x: 32, y: 32, width: width - 64, characterWidth });
  snapshot.lines.forEach((line, index) => {
    const top = 32 + index * lineHeight;
    let x = 36 + line.indents.length * snapshot.indent * characterWidth;
    line.tokens.forEach((token) => {
      context.fillStyle = token.color;
      context.fillText(token.text, x, top + (lineHeight + snapshot.fontSize * .7) / 2);
      x += context.measureText(token.text).width;
    });
  });
}

