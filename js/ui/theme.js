/*
 * UI theme: colors and pixel-art drawing helpers for buttons, panels and
 * frames. Everything is drawn at internal resolution with hard edges; the
 * chunky black outline + cream fill matches the logo's sticker style.
 */
(function (NT) {
  'use strict';

  const COLORS = {
    ink: '#1b1420',
    paper: '#f4ecd8',
    paperLight: '#fffaf0',
    paperShade: '#d9cba9',
    paperDark: '#a8946e',
    gold: '#ffcc4d',
    goldLight: '#fff0b0',
    goldShade: '#d9962e',
    goldDark: '#9c6a1e',
    panel: '#2a2232',
    panelLight: '#3a3044',
    panelDark: '#1d1724',
    panelEdge: '#4b3f58',
    text: '#f4ecd8',
    textDim: '#a99db4',
    textFaint: '#6f6380',
    danger: '#e2574c',
    good: '#7ad070',
    dim: 'rgba(14, 9, 18, 0.66)',
  };

  /** Rectangle with 1px cut corners (the classic pixel "rounded" box). */
  function box(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y, w - 2, h);
    ctx.fillRect(x, y + 1, w, h - 2);
  }

  /** Outlined box: ink outline, fill, optional top highlight / bottom shade. */
  function frame(ctx, x, y, w, h, fill, { outline = COLORS.ink, light = null, shade = null } = {}) {
    box(ctx, x, y, w, h, outline);
    box(ctx, x + 1, y + 1, w - 2, h - 2, fill);
    if (light) {
      ctx.fillStyle = light;
      ctx.fillRect(x + 2, y + 1, w - 4, 1);
    }
    if (shade) {
      ctx.fillStyle = shade;
      ctx.fillRect(x + 2, y + h - 2, w - 4, 1);
    }
  }

  /**
   * Chunky menu button. state: { hover, press, focus, disabled, flash }
   * Returns the y offset of the face (for placing labels).
   */
  function button(ctx, x, y, w, h, state = {}) {
    const lifted = state.hover || state.focus;
    const pressed = state.press;
    const depth = pressed ? 1 : lifted ? 4 : 3;
    const faceY = y + (pressed ? 2 : lifted ? -1 : 0);
    let face = COLORS.paper, light = COLORS.paperLight, shade = COLORS.paperShade, side = COLORS.paperDark;
    if (lifted) { face = COLORS.gold; light = COLORS.goldLight; shade = COLORS.goldShade; side = COLORS.goldDark; }
    if (pressed) { face = COLORS.goldShade; light = COLORS.gold; shade = COLORS.goldDark; side = COLORS.goldDark; }
    if (state.disabled) { face = '#8a8090'; light = '#a49aa8'; shade = '#6a6070'; side = '#4a4250'; }
    if (state.flash) { face = COLORS.paperLight; light = '#ffffff'; }
    // drop shadow
    ctx.fillStyle = 'rgba(14, 9, 18, 0.45)';
    ctx.fillRect(x + 2, y + h + 2, w - 2, 2);
    // body (side / thickness)
    box(ctx, x, faceY, w, h + depth, COLORS.ink);
    box(ctx, x + 1, faceY + h - 2, w - 2, depth + 1, side);
    // face
    box(ctx, x + 1, faceY + 1, w - 2, h - 2, face);
    ctx.fillStyle = light;
    ctx.fillRect(x + 2, faceY + 1, w - 4, 1);
    ctx.fillRect(x + 1, faceY + 2, 1, h - 5);
    ctx.fillStyle = shade;
    ctx.fillRect(x + 2, faceY + h - 3, w - 4, 1);
    // rivets
    ctx.fillStyle = shade;
    ctx.fillRect(x + 4, faceY + 4, 1, 1);
    ctx.fillRect(x + w - 5, faceY + 4, 1, 1);
    ctx.fillRect(x + 4, faceY + h - 6, 1, 1);
    ctx.fillRect(x + w - 5, faceY + h - 6, 1, 1);
    return faceY;
  }

  /** Large dialog panel with a title plate. */
  function panel(ctx, x, y, w, h, title) {
    // shadow
    ctx.fillStyle = 'rgba(10, 6, 14, 0.5)';
    ctx.fillRect(x + 4, y + 5, w, h);
    box(ctx, x, y, w, h, COLORS.ink);
    box(ctx, x + 1, y + 1, w - 2, h - 2, COLORS.paper);
    box(ctx, x + 3, y + 3, w - 6, h - 6, COLORS.ink);
    box(ctx, x + 4, y + 4, w - 8, h - 8, COLORS.panel);
    // subtle inner bevel + dithered texture
    ctx.fillStyle = COLORS.panelLight;
    ctx.fillRect(x + 5, y + 4, w - 10, 1);
    ctx.fillStyle = COLORS.panelDark;
    ctx.fillRect(x + 5, y + h - 5, w - 10, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let yy = y + 6; yy < y + h - 6; yy += 4) {
      for (let xx = x + 6 + ((yy >> 2) & 1) * 2; xx < x + w - 6; xx += 4) ctx.fillRect(xx, yy, 1, 1);
    }
    // corner studs
    ctx.fillStyle = COLORS.paperDark;
    for (const [cx, cy] of [[x + 1, y + 1], [x + w - 3, y + 1], [x + 1, y + h - 3], [x + w - 3, y + h - 3]]) ctx.fillRect(cx, cy, 2, 2);
    if (title) {
      const font = NT.Fonts.large;
      const tw = font.measure(title) + 24;
      const tx = Math.round(x + w / 2 - tw / 2);
      const ty = y - 11;
      box(ctx, tx, ty, tw, 24, COLORS.ink);
      box(ctx, tx + 1, ty + 1, tw - 2, 22, COLORS.gold);
      ctx.fillStyle = COLORS.goldLight;
      ctx.fillRect(tx + 2, ty + 1, tw - 4, 1);
      ctx.fillStyle = COLORS.goldShade;
      ctx.fillRect(tx + 2, ty + 21, tw - 4, 1);
      font.draw(ctx, title, x + w / 2, ty + 3, { color: COLORS.ink, align: 'center' });
    }
  }

  /** Thin divider line inside panels. */
  function divider(ctx, x, y, w) {
    ctx.fillStyle = COLORS.panelEdge;
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = COLORS.panelDark;
    ctx.fillRect(x, y + 1, w, 1);
  }

  NT.UITheme = { COLORS, box, frame, button, panel, divider };
})(window.NT);
