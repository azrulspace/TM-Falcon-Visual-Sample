/**
 * Connects an imported Figma screen to the TM Falcon UI style guide.
 *
 * Every raw colour, font, gap, corner and shadow in the frame is matched to the Figma variables and
 * styles of the guide, so the frame follows the Color Mode (Dark or Light) like the rest of the file.
 * Run it with the Figma MCP `use_figma` tool: paste this function, then add
 *   return await bindToStyleGuide('<frame id>', 'Dark');
 * The second argument is the theme the screen was imported in. The result lists what had no match,
 * so nothing is guessed silently.
 */
export async function bindToStyleGuide(frameId, theme) {
  const root = await figma.getNodeByIdAsync(frameId);
  if (!root) throw new Error(`Frame ${frameId} not found`);
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const colorMode = collections.find((c) => c.name === 'Color Mode');
  const mode = colorMode.modes.find((m) => m.name === theme);
  if (!mode) throw new Error(`Unknown theme ${theme}`);
  const spacing = collections.find((c) => c.name === 'Spacing');
  const variables = await figma.variables.getLocalVariablesAsync();
  const byId = Object.fromEntries(variables.map((v) => [v.id, v]));
  const guideIds = new Set(variables.filter((v) => v.variableCollectionId === colorMode.id).map((v) => v.id));
  const resolve = (v) => {
    const value = v.valuesByMode[mode.modeId];
    const p = byId[value.id];
    return Object.values(p.valuesByMode)[0];
  };
  const tokens = variables.filter((v) => guideIds.has(v.id)).map((v) => ({ v, name: v.name, c: resolve(v) }));

  // Several tokens share one colour. The first name in the list wins for that kind of layer.
  const order = {
    fill: ['surface/background', 'surface/card', 'surface/muted', 'action/primary', 'action/error-solid', 'border/border', 'border/border-strong', 'status/', 'severity/', 'category/', 'sidebar/sidebar-accent', 'sidebar/sidebar', 'text/', 'surface/'],
    text: ['text/foreground', 'text/card-foreground', 'text/muted-foreground', 'text/disabled', 'action/primary', 'status/', 'severity/', 'action/', 'category/', 'sidebar/'],
    icon: ['icon/icon-default', 'text/foreground', 'text/card-foreground', 'icon/icon-inactive', 'action/primary', 'status/', 'severity/', 'action/', 'category/', 'sidebar/'],
    stroke: ['border/border', 'border/border-strong', 'action/primary', 'status/', 'severity/', 'border/', 'action/', 'sidebar/', 'category/'],
  };
  // Some tokens are equal in dark but differ in light (sidebar and card, white text on a button).
  // The place of the layer decides: its name, its parents and the fill behind it.
  const tokenName = (paints) => {
    const p = Array.isArray(paints) && paints.find((x) => x.type === 'SOLID' && x.visible !== false && x.boundVariables && x.boundVariables.color);
    return p ? (byId[p.boundVariables.color.id] || {}).name : undefined;
  };
  const contextOrder = (n, kind) => {
    const first = [];
    let behind;
    let inSidebar = false;
    for (let p = n; p && p.type !== 'PAGE'; p = p.parent) {
      if (/side ?bar|side ?nav|^aside$/i.test(p.name)) inSidebar = true;
      if (p !== n && !behind && 'fills' in p) behind = tokenName(p.fills);
      if (p === root) break;
    }
    if (kind === 'text' || kind === 'icon') {
      if (/^(action\/primary|sidebar\/sidebar-primary)$/.test(behind || '')) first.push('action/primary-foreground');
      if (/^action\/(destructive|error-solid)$/.test(behind || '')) first.push('action/destructive-foreground');
      if (inSidebar) first.push('sidebar/sidebar-accent-foreground', 'sidebar/sidebar-foreground');
    }
    if (kind === 'fill') {
      if (inSidebar) first.push('sidebar/sidebar', 'sidebar/sidebar-accent', 'sidebar/sidebar-primary');
      if (/dialog|popover|menu|sheet|tooltip/i.test(n.name)) first.push('surface/popover');
    }
    if (kind === 'stroke') {
      if (inSidebar) first.push('sidebar/sidebar-border');
      if (/input|field|select|search|combobox/i.test(n.name)) first.push('border/input');
    }
    return [...first, ...order[kind]];
  };
  const rank = (name, list) => {
    const i = list.findIndex((p) => (p.endsWith('/') ? name.startsWith(p) : name === p));
    return i < 0 ? 99 : i;
  };
  const alphaOf = (c, opacity) => (c.a === undefined ? 1 : c.a) * (opacity === undefined ? 1 : opacity);
  const matchColor = (c, opacity, list) => {
    const a = alphaOf(c, opacity);
    const near = tokens
      .map((t) => ({ ...t, d: Math.max(Math.abs(t.c.r - c.r), Math.abs(t.c.g - c.g), Math.abs(t.c.b - c.b)) * 255, da: Math.abs(t.c.a - a), r: rank(t.name, list) }))
      .filter((t) => t.d <= 4 && t.da <= 0.03 && t.r < 99)
      .sort((x, y) => x.r - y.r || x.d - y.d);
    return near[0] && near[0].v;
  };

  const report = { colors: 0, text: 0, numbers: 0, effects: 0, unmatchedColors: {}, adjustedText: {}, replacedFonts: {}, unmatchedEffects: 0, skipped: [] };
  const hex = (c, o) => `#${[c.r, c.g, c.b].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}@${alphaOf(c, o).toFixed(2)}`;
  const bindPaints = (n, paints, kind) => paints.map((p) => {
    if (p.type !== 'SOLID' || p.visible === false || alphaOf(p.color, p.opacity) === 0) return p;
    const bound = p.boundVariables && p.boundVariables.color;
    if (bound && guideIds.has(bound.id)) return p;
    const v = matchColor(p.color, p.opacity, contextOrder(n, kind));
    if (!v) {
      const key = `${kind} ${hex(p.color, p.opacity)}`;
      report.unmatchedColors[key] = (report.unmatchedColors[key] || 0) + 1;
      return p;
    }
    report.colors += 1;
    return figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: p.color, opacity: 1 }, 'color', v);
  });

  // Text styles are named "<role>/16 Semibold" for Inter and "Mono/16 Mono Semibold" for Geist Mono.
  const styles = {};
  for (const s of await figma.getLocalTextStylesAsync()) {
    const m = s.name.match(/\/(\d+) (Mono )?(Regular|Medium|Semibold|Bold)$/);
    if (m) styles[`${m[2] ? 'mono' : 'sans'} ${m[1]} ${m[3]}`] = s;
  }
  const sizes = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64];
  // A size between two steps goes to the larger one, so 11 becomes 12 and text never gets harder to read.
  const nearestSize = (n) => sizes.reduce((best, s) => (Math.abs(s - n) <= Math.abs(best - n) ? s : best));
  const weightOf = (style) => {
    if (/black|extra ?bold|^bold/i.test(style)) return 'Bold';
    if (/semi ?bold|demi/i.test(style)) return 'Semibold';
    return /medium/i.test(style) ? 'Medium' : 'Regular';
  };
  for (const s of Object.values(styles)) await figma.loadFontAsync(s.fontName);

  const numberVar = (group, px) => variables.find((v) => v.variableCollectionId === spacing.id && v.name.startsWith(group) && Object.values(v.valuesByMode)[0] === px);
  const effectStyles = await figma.getLocalEffectStylesAsync();
  const elevation = (name) => effectStyles.find((s) => s.name === name);

  const nodes = [root, ...('findAll' in root ? root.findAll(() => true) : [])];
  for (const n of nodes) {
    try {
      if (n.type === 'TEXT') {
        const segments = n.getStyledTextSegments(['fontName', 'fontSize', 'fills', 'textStyleId']);
        for (const f of segments) {
          const size = nearestSize(f.fontSize);
          const family = /mono|code|menlo|consolas/i.test(f.fontName.family) ? 'mono' : 'sans';
          const style = styles[`${family} ${size} ${weightOf(f.fontName.style)}`];
          // "Inter Variable" from a clipboard import does not exist in Figma, so it is replaced first.
          try {
            await figma.loadFontAsync(f.fontName);
          } catch {
            n.setRangeFontName(f.start, f.end, style.fontName);
            report.replacedFonts[f.fontName.family] = (report.replacedFonts[f.fontName.family] || 0) + 1;
          }
        }
        for (const f of segments) {
          const size = nearestSize(f.fontSize);
          const family = /mono|code|menlo|consolas/i.test(f.fontName.family) ? 'mono' : 'sans';
          const style = styles[`${family} ${size} ${weightOf(f.fontName.style)}`];
          if (f.textStyleId !== style.id) {
            if (size !== f.fontSize) {
              const key = `${Math.round(f.fontSize * 100) / 100} to ${size}`;
              report.adjustedText[key] = (report.adjustedText[key] || 0) + 1;
            }
            await n.setRangeTextStyleIdAsync(f.start, f.end, style.id);
            report.text += 1;
          }
          n.setRangeFills(f.start, f.end, bindPaints(n, f.fills, 'text'));
        }
      } else {
        const isIcon = ['VECTOR', 'BOOLEAN_OPERATION', 'LINE', 'STAR', 'POLYGON'].includes(n.type);
        if ('fills' in n && Array.isArray(n.fills) && n.fills.length) n.fills = bindPaints(n, n.fills, isIcon ? 'icon' : 'fill');
        if ('strokes' in n && n.strokes.length) n.strokes = bindPaints(n, n.strokes, isIcon ? 'icon' : 'stroke');
      }
      if ('layoutMode' in n && n.layoutMode !== 'NONE') {
        for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'itemSpacing']) {
          if (k === 'itemSpacing' && n.primaryAxisAlignItems === 'SPACE_BETWEEN') continue;
          const v = n[k] > 0 && numberVar('spacing/', n[k]);
          if (v) { n.setBoundVariable(k, v); report.numbers += 1; }
        }
      }
      if ('topLeftRadius' in n) {
        for (const k of ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius']) {
          const px = n[k] >= 100 ? 9999 : n[k];
          const v = px > 0 && numberVar('radius/', px);
          if (v) { n.setBoundVariable(k, v); report.numbers += 1; }
        }
      }
      if ('effects' in n && n.effects.some((e) => e.type === 'DROP_SHADOW' && e.visible)) {
        const blur = Math.max(...n.effects.filter((e) => e.type === 'DROP_SHADOW' && e.visible).map((e) => e.radius));
        const style = blur <= 4 ? elevation('Elevation/Card') : blur >= 16 ? elevation('Elevation/Overlay') : null;
        if (style) { await n.setEffectStyleIdAsync(style.id); report.effects += 1; } else report.unmatchedEffects += 1;
      }
    } catch (error) {
      report.skipped.push(`${n.id} ${n.name}: ${String(error && error.message).slice(0, 120)}`);
    }
  }
  root.setExplicitVariableModeForCollection(colorMode, mode.modeId);
  return { frameId, theme, layers: nodes.length, ...report, skipped: report.skipped.slice(0, 20), skippedCount: report.skipped.length };
}
