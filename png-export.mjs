import { surfaceColor } from "./engine.mjs";

export async function pngBlob(snapshot, selectedTheme) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Votre navigateur ne permet pas l’export PNG.");
  const font = `${snapshot.fontSize}px Consolas, "Liberation Mono", monospace`;
  const lineHeight = snapshot.lineHeight;
  context.font = font;
  const width = Math.max(640, Math.ceil(Math.max(...snapshot.lines.map((line) => context.measureText(line.text).width))) + 68);
  const height = snapshot.lines.length * lineHeight + 96;
  const scale = 2;
  if (width * scale > 16384 || height * scale > 16384 || width * height * scale * scale > 32_000_000) {
    throw new Error("Ce JSON est trop grand pour un PNG 2× complet. Exportez en HTML pour conserver toutes les lignes et les couleurs.");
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
  snapshot.lines.forEach((line, index) => {
    const top = 64 + index * lineHeight;
    let x = 32;
    context.fillStyle = line.underlay;
    context.fillRect(32, top, width - 64, lineHeight);
    line.indents.forEach((indent) => {
      const segmentWidth = context.measureText(indent.text).width;
      context.fillStyle = indent.background;
      context.fillRect(x, top, segmentWidth, lineHeight);
      x += segmentWidth;
    });
    const radius = Math.min(snapshot.cornerRadius, lineHeight / 2, (width - 32 - x) / 2);
    const topLeft = line.roundTop ? radius : 0;
    const bottomLeft = line.roundBottom ? radius : 0;
    context.beginPath();
    context.moveTo(x + topLeft, top);
    context.lineTo(width - 32, top);
    context.lineTo(width - 32, top + lineHeight);
    context.lineTo(x + bottomLeft, top + lineHeight);
    context.quadraticCurveTo(x, top + lineHeight, x, top + lineHeight - bottomLeft);
    context.lineTo(x, top + topLeft);
    context.quadraticCurveTo(x, top, x + topLeft, top);
    context.closePath();
    context.fillStyle = line.background;
    context.fill();
    x += 4;
    line.tokens.forEach((token) => {
      context.fillStyle = token.color;
      context.fillText(token.text, x, top + (lineHeight + snapshot.fontSize * .7) / 2);
      x += context.measureText(token.text).width;
    });
  });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("La création du PNG a échoué. Essayez l’export HTML.")), "image/png");
  });
}

