import { surfaceColor } from "./engine.mjs";
import { buildSurfaces, paintSurfaceCanvas } from "./surfaces.mjs";

export async function pngBlob(snapshot, selectedTheme) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser cannot export PNG images.");
  const font = `${snapshot.fontSize}px Consolas, "Liberation Mono", monospace`;
  const lineHeight = snapshot.lineHeight;
  context.font = font;
  const characterWidth = context.measureText(" ").width;
  // Each line needs room for its mirrored indentation and a gap after the text.
  const width = Math.max(640, Math.ceil(Math.max(...snapshot.lines.map((line) =>
    context.measureText(line.text).width + line.indents.length * snapshot.indent * characterWidth))) + 86);
  const height = snapshot.lines.length * lineHeight + 96;
  const scale = 2;
  if (width * scale > 16384 || height * scale > 16384 || width * height * scale * scale > 32_000_000) {
    throw new Error("This JSON is too large for a full 2× PNG. Export HTML to keep all lines and colors.");
  }
  canvas.width = width * scale;
  canvas.height = height * scale;
  context.scale(scale, scale);
  context.fillStyle = surfaceColor(selectedTheme);
  context.fillRect(0, 0, width, height);
  context.font = '600 16px "Segoe UI", sans-serif';
  context.fillStyle = selectedTheme === "dark" ? "#f1f0f4" : "#242731";
  context.fillText("json pastel.", 32, 37);
  context.font = '11px "Segoe UI", sans-serif';
  context.fillStyle = selectedTheme === "dark" ? "#93969f" : "#697080";
  context.textAlign = "right";
  context.fillText(`${snapshot.lines.length} lignes · ${snapshot.depth} niveaux`, width - 32, 37);
  context.textAlign = "left";
  context.font = font;
  paintSurfaceCanvas(context, buildSurfaces(snapshot.lines), snapshot, { x: 32, y: 64, width: width - 64, characterWidth });
  snapshot.lines.forEach((line, index) => {
    const top = 64 + index * lineHeight;
    let x = 36 + line.indents.length * snapshot.indent * characterWidth;
    line.tokens.forEach((token) => {
      context.fillStyle = token.color;
      context.fillText(token.text, x, top + (lineHeight + snapshot.fontSize * .7) / 2);
      x += context.measureText(token.text).width;
    });
  });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not create the PNG. Try exporting HTML.")), "image/png");
  });
}

