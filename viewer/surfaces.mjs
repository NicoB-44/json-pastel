// Only dim context. Both edges of a matched block keep the original paint.
export function withSearchContrast(result, theme) {
  if (!result.matchCount) return result;
  const context = theme === "dark" ? "black 38%" : "white 60%";
  const paths = new Set();
  for (const line of result.hits.keys()) paths.add(line.path);
  const lines = result.lines.map(line => {
    if (paths.has(line.path)) return line;
    return {
      ...line,
      background: `color-mix(in srgb, ${line.background}, ${context})`,
      gradientEnd: `color-mix(in srgb, ${line.gradientEnd}, ${context})`,
    };
  });
  return { ...result, lines };
}

// Geometry uses visible row indices, independently of colors and rendering backend.
// A depth remains present behind its descendants; adjacent siblings share its contour.
export function buildSurfaces(lines) {
  const surfaces = [];
  const active = [];
  const finish = (end) => {
    const surface = active.pop();
    surface.end = end;
    surface.zones.at(-1).end = end;
  };
  lines.forEach((line, index) => {
    const depth = line.depth ?? line.indents.length;
    while (active.length > depth + 1) finish(index);
    if (!active[depth]) {
      const surface = { depth, start: index, end: index, zones: [] };
      active.push(surface);
      surfaces.push(surface);
    }
    const surface = active[depth];
    const previous = surface.zones.at(-1);
    if (!previous || previous.path !== line.path) {
      if (previous) previous.end = index;
      surface.zones.push({ path: line.path, start: index, end: index,
        background: line.background, gradientEnd: line.gradientEnd ?? line.background,
        colored: Boolean(line.colored), shadowed: Boolean(line.shadowed ?? line.colored) });
    }
  });
  while (active.length) finish(lines.length);
  return surfaces.sort((a, b) => a.depth - b.depth || a.start - b.start);
}

// Both functions also run inside standalone HTML when a branch is folded.
export function blockGradient({ gradientEnd, background }) {
  return `radial-gradient(ellipse 85% 110% at 100% 100% in oklab, ${gradientEnd}, ${background} 100%)`;
}

// Inputs come from the validated color model, never from raw JSON strings.
export function surfaceMarkup(surfaces, settings) {
  const shadowAmount = settings.levelShadows ? (settings.shadowIntensity ?? 100) / 100 : 0;
  const gradientAmount = settings.radialGradients ? (settings.gradientIntensity ?? 100) / 100 : 0;
  return surfaces.map(surface => {
    const height = (surface.end - surface.start) * settings.lineHeight;
    const radius = settings.roundedLines ? Math.min(settings.cornerRadius, settings.lineHeight / 2, height / 2) : 0;
    const corners = radius ? `border-top-left-radius:${radius}px;border-bottom-left-radius:${radius}px;border-top-right-radius:${radius}px;border-bottom-right-radius:${radius}px;` : "";
    const shadow = shadowAmount > 0 && surface.zones.some(zone => zone.shadowed)
      ? `box-shadow:0 0 ${settings.shadowBlur ?? 6}px rgb(0 0 0 / ${24 * shadowAmount}%);` : "";
    const zones = surface.zones.map(zone => {
      const gradient = gradientAmount > 0 && zone.colored
        ? `<span style="position:absolute;inset:0;opacity:${gradientAmount};background-image:${blockGradient(zone)};"></span>` : "";
      return `<span style="position:absolute;left:0;right:0;top:${(zone.start - surface.start) * settings.lineHeight}px;height:${(zone.end - zone.start) * settings.lineHeight}px;background-color:${zone.background};">${gradient}</span>`;
    }).join("");
    return `<span class="level-surface" data-depth="${surface.depth}" style="position:absolute;left:${surface.depth * settings.indent}ch;right:${surface.depth * settings.indent}ch;top:${surface.start * settings.lineHeight}px;height:${height}px;${corners}${shadow}"><span style="position:absolute;inset:0;overflow:hidden;${corners}">${zones}</span></span>`;
  }).join("");
}

export function surfaceLayerStyle(gutter = 0, shadowBlur = 6) {
  // Leave room for shadows around all four edges.
  return `position:absolute;inset:0 0 0 ${gutter}px;pointer-events:none;clip-path:inset(-${Math.max(12, shadowBlur * 2)}px);`;
}

export function paintSurfaceCanvas(context, surfaces, settings, { x, y, width, characterWidth }) {
  const shadowAmount = settings.levelShadows ? (settings.shadowIntensity ?? 100) / 100 : 0;
  const gradientAmount = settings.radialGradients ? (settings.gradientIntensity ?? 100) / 100 : 0;
  context.save();
  context.beginPath();
  const shadowMargin = Math.max(12, (settings.shadowBlur ?? 6) * 2);
  context.rect(x - shadowMargin, y - shadowMargin, width + shadowMargin * 2, Math.max(0, ...surfaces.map(surface => surface.end)) * settings.lineHeight + shadowMargin * 2);
  context.clip();
  for (const surface of surfaces) {
    const left = x + surface.depth * settings.indent * characterWidth;
    const top = y + surface.start * settings.lineHeight;
    const w = width - 2 * surface.depth * settings.indent * characterWidth;
    const h = (surface.end - surface.start) * settings.lineHeight;
    const radius = settings.roundedLines ? Math.min(settings.cornerRadius, settings.lineHeight / 2, h / 2, w / 2) : 0;
    context.save();
    context.beginPath();
    context.moveTo(left + radius, top);
    context.lineTo(left + w - radius, top);
    if (radius) context.arcTo(left + w, top, left + w, top + radius, radius);
    context.lineTo(left + w, top + h - radius);
    if (radius) context.arcTo(left + w, top + h, left + w - radius, top + h, radius);
    context.lineTo(left + radius, top + h);
    if (radius) context.arcTo(left, top + h, left, top + h - radius, radius);
    context.lineTo(left, top + radius);
    if (radius) context.arcTo(left, top, left + radius, top, radius);
    context.closePath();
    if (shadowAmount > 0 && surface.zones.some(zone => zone.shadowed)) {
      context.shadowColor = `rgb(0 0 0 / ${24 * shadowAmount}%)`;
      // Canvas shadows use device pixels, independently of the drawing transform.
      const scale = Math.abs(context.getTransform().a);
      context.shadowOffsetX = 0;
      context.shadowBlur = (settings.shadowBlur ?? 6) * scale;
      context.fillStyle = surface.zones[0].background;
      context.fill();
      context.shadowColor = "transparent";
      context.shadowBlur = context.shadowOffsetX = 0;
    }
    context.clip();
    for (const zone of surface.zones) {
      const zoneTop = y + zone.start * settings.lineHeight;
      const zoneHeight = (zone.end - zone.start) * settings.lineHeight;
      context.fillStyle = zone.background;
      context.fillRect(left, zoneTop, w, zoneHeight);
      if (gradientAmount > 0 && zone.colored) {
        context.save();
        context.globalAlpha *= gradientAmount;
        context.translate(left + w, zoneTop + zoneHeight);
        context.scale(w * .85, zoneHeight * 1.1);
        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
        gradient.addColorStop(0, zone.gradientEnd);
        // Canvas blends adjacent stops in sRGB. Sample the CSS OKLab ramp
        // before applying the same layer opacity as the viewer.
        if (zone.gradientEnd !== zone.background) {
          const steps = 64;
          for (let i = 1; i < steps; i++) {
            const t = i / steps;
            gradient.addColorStop(t, `color-mix(in oklab, ${zone.gradientEnd}, ${zone.background} ${t * 100}%)`);
          }
        }
        gradient.addColorStop(1, zone.background);
        context.fillStyle = gradient;
        context.fillRect(-1 / .85, -1 / 1.1, 1 / .85, 1 / 1.1);
        context.restore();
      }
    }
    context.restore();
  }
  context.restore();
}
