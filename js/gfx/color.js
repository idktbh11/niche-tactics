/*
 * Color helpers. Pixel-art ramps here are hue-shifted (shadows drift toward
 * cool purple, highlights toward warm yellow) the way pixel artists shade by
 * hand, instead of plain darken/lighten.
 */
(function (NT) {
  'use strict';

  const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function hexToRgb(hex) {
    let h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h.slice(0, 6), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    return '#' + ((1 << 24) | (clamp255(r) << 16) | (clamp255(g) << 8) | clamp255(b)).toString(16).slice(1);
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) return { r: l * 255, g: l * 255, b: l * 255 };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return { r: f(h + 1 / 3) * 255, g: f(h) * 255, b: f(h - 1 / 3) * 255 };
  }

  /** Rotate hue `h` toward `target` by at most `amount` degrees. */
  function towardsHue(h, target, amount) {
    const d = ((target - h + 540) % 360) - 180;
    const step = Math.sign(d) * Math.min(Math.abs(d), amount);
    return (h + step + 360) % 360;
  }

  /** Shift lightness by `dl` (-1..1) with pixel-art hue shifting. */
  function shade(hex, dl, hueStrength = 1) {
    const { r, g, b } = hexToRgb(hex);
    const hsl = rgbToHsl(r, g, b);
    let { h, s, l } = hsl;
    if (dl < 0) {
      h = towardsHue(h, 250, -dl * 70 * hueStrength);
      s = clamp01(s + -dl * 0.25 * hueStrength);
    } else if (dl > 0) {
      h = towardsHue(h, 52, dl * 50 * hueStrength);
      s = clamp01(s - dl * 0.15 * hueStrength);
    }
    l = clamp01(l + dl);
    const o = hslToRgb(h, s, l);
    return rgbToHex(o.r, o.g, o.b);
  }

  /**
   * Build a ramp [dark_n .. dark_1, base, light_1 .. light_m].
   * `step` is the lightness distance between neighbours.
   */
  function ramp(hex, darkSteps = 2, lightSteps = 1, step = 0.11) {
    const out = [];
    for (let i = darkSteps; i >= 1; i--) out.push(shade(hex, -step * i));
    out.push(hex);
    for (let i = 1; i <= lightSteps; i++) out.push(shade(hex, step * i));
    return out;
  }

  function mix(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A.r + (B.r - A.r) * t, A.g + (B.g - A.g) * t, A.b + (B.b - A.b) * t);
  }

  function rgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  // Packed 32-bit pixels in ImageData byte order (little-endian ABGR).
  const intCache = new Map();
  function toInt(hex, alpha = 255) {
    const key = hex + '|' + alpha;
    let v = intCache.get(key);
    if (v === undefined) {
      const { r, g, b } = hexToRgb(hex);
      v = ((alpha << 24) | (b << 16) | (g << 8) | r) >>> 0;
      intCache.set(key, v);
    }
    return v;
  }

  function intToHex(c) {
    return rgbToHex(c & 255, (c >>> 8) & 255, (c >>> 16) & 255);
  }

  /** Fast darkening of a packed pixel, with a slight cool shift. */
  function darkenInt(c, f) {
    const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
    const nr = clamp255(r * f * 0.92), ng = clamp255(g * f * 0.9), nb = clamp255(b * f + 14 * (1 - f));
    return ((255 << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
  }

  NT.Color = {
    hexToRgb, rgbToHex, rgbToHsl, hslToRgb, shade, ramp, mix, rgba,
    toInt, intToHex, darkenInt, towardsHue,
  };
})(window.NT);
