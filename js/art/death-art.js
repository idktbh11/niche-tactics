/*
 * What dying's drawn with (js/game/play/death.js, js/ui/screens/death-screen.js):
 *
 *   lettering(text)   the big red letters, one at a time so each can go its own way: [{ ch, plain, cracked (canvases),
 *                     ax, ay, x (its place along the line), w, h }], and .width. The game's own small font made four
 *                     times the size with its corners rounded off, thickened, lit from above; cracked: the same, after
 *                     it's hit something. Drawn at twice the size again (SCALE), like everything else by then
 *   Weapon            your weapon, out of your hand: spins off, bounces once, comes to rest lying down - or a sword, on
 *                     anything soft, sticks in point first and stands there wobbling. (A VFX: vfx.add())
 *   ghost(rig)        your ghost: whatever you were wearing, all pale blue, down to the hips; a tail on it after that.
 *                     .frame(anim, i, facing, wave) -> { canvas, ax, ay (its hips), top }
 *   halo(ctx, x, y)   goes over it
 *   vignette()        the corners of the picture gone dark (half size: the picture's drawn at twice the size)
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer } = NT;
  const { rand, hash2 } = NT.Utils;
  const C = (hex) => Color.toInt(hex);
  const bayer = PixelBuffer.bayer;

  // --- the letters ----------------------------------------------------------------------------------

  const SCALE = 2;
  const RAMP = ['#ff9c78', '#f2543a', '#d32c22', '#a81a1c', '#7a1018', '#500a12'].map(C);
  const LIT = C('#ffd2b4'), DEEP = C('#36060c'), INK = C('#12060a'), SPLIT = C('#1c060a');
  const GROW = 4; // times the small font's size

  /** Scale2x: twice the size, its stairsteps rounded off. */
  function grow(bits, w, h) {
    const out = new Uint8Array(w * h * 4);
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : bits[y * w + x]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = at(x, y), a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1);
        const i = y * 2 * w * 2 + x * 2;
        out[i] = c === a && c !== d && a !== b ? a : p;
        out[i + 1] = a === b && a !== c && b !== d ? b : p;
        out[i + w * 2] = d === c && d !== b && c !== a ? c : p;
        out[i + w * 2 + 1] = b === d && b !== a && d !== c ? d : p;
      }
    }
    return out;
  }

  /** One letter's shape: [bits, w, h], `GROW` times the size and a bit thicker. */
  function shape(ch) {
    const g = NT.Fonts.small.glyph(ch);
    let bits = Uint8Array.from(g.bits, (b) => (b ? 1 : 0)), w = g.w, h = g.h;
    for (let k = GROW; k > 1; k /= 2) {
      bits = grow(bits, w, h);
      w *= 2;
      h *= 2;
    }
    const W = w + 1, H = h + 1, fat = new Uint8Array(W * H);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bits[y * w + x]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) fat[(y + dy) * W + x + dx] = 1;
    return [fat, W, H];
  }

  const PAD = 3;
  const CAP = 7 * GROW + 1; // (how tall a letter that doesn't hang below the line is)

  function letter(ch, seed, cracked) {
    const [bits, w, h] = shape(ch);
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && bits[y * w + x] === 1;
    const buf = new PixelBuffer(w + PAD * 2, h + PAD * 2 + 2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!at(x, y)) continue;
        // lit from above, and darker the further down it goes; a hard light edge on top, a hard dark one underneath
        const k = Math.min(0.999, y / CAP) * RAMP.length, i = Math.floor(k);
        let c = RAMP[Math.min(RAMP.length - 1, bayer(x, y) < (k - i) * 0.8 ? i + 1 : i)];
        if (!at(x, y - 1)) c = y < CAP * 0.6 ? LIT : RAMP[0];
        else if (!at(x - 1, y)) c = RAMP[Math.max(0, i - 1)];
        else if (!at(x, y + 1)) c = DEEP;
        buf.set(x + PAD, y + PAD, c);
      }
    }
    if (cracked) {
      // split across in a couple of places, each crack catching the light along its lower edge; a corner or two gone
      const rng = new NT.Utils.Random(seed);
      for (let n = 0; n < 3; n++) {
        let x = rng.int(0, w - 1), y = rng.int(Math.floor((h * n) / 3), Math.floor((h * (n + 0.7)) / 3));
        const dx = rng.chance(0.5) ? 1 : -1;
        for (let k = 0; k < 13; k++) {
          if (at(x, y)) {
            buf.set(x + PAD, y + PAD, SPLIT);
            if (at(x, y + 1)) buf.set(x + PAD, y + 1 + PAD, RAMP[1]);
          }
          if (rng.chance(0.72)) x += dx;
          if (rng.chance(0.62)) y += 1;
        }
      }
      for (let n = 0; n < 2; n++) {
        const y = rng.pick([0, 1, h - 2, h - 1]);
        let x = -1;
        for (let k = 0; k < w; k++) if (at(k, y) && (x < 0 || rng.chance(0.2))) x = k;
        if (x >= 0) for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) buf.set(x + a + PAD, y + b + PAD, 0);
      }
    }
    buf.outline(INK, true);
    buf.outline(INK);
    // ...and it's got some depth to it: another two rows of ink under every edge
    const { data } = buf, bw = buf.w, bh = buf.h;
    for (let y = bh - 1; y >= 2; y--) for (let x = 0; x < bw; x++) if (!data[y * bw + x] && (data[(y - 1) * bw + x] === INK || data[(y - 2) * bw + x] === INK)) data[y * bw + x] = INK;
    return buf.toCanvas();
  }

  const words = new Map();
  function lettering(text) {
    let list = words.get(text);
    if (list) return list;
    list = [];
    let x = 0;
    [...text].forEach((ch, i) => {
      if (ch === ' ') {
        x += 3 * GROW;
        return;
      }
      const [, w, h] = shape(ch);
      const seed = 11 + i * 37 + ch.charCodeAt(0);
      list.push({ ch, x, w, h, ax: PAD, ay: PAD, plain: letter(ch, seed, false), cracked: letter(ch, seed, true) });
      x += w + 3;
    });
    list.width = x - 3;
    words.set(text, list);
    return list;
  }

  // --- your weapon -----------------------------------------------------------------------------------

  const CELL = 56, MID = CELL / 2;
  // where along it (from the hand holding it, toward the end you hit things with) it balances; how thick it is lying down
  const KINDS = { sword: { mid: 6, rest: 0 }, staff: { mid: 5, rest: 0 }, bow: { mid: 0, rest: 90 } };
  const STEP = 10; // degrees between the angles it's drawn at
  const DEG = Math.PI / 180;
  const sprites = new Map();

  /** It at an angle: { canvas, low (the lowest row there's anything on) }. */
  function sprite(visual, deg) {
    const a = ((Math.round(deg / STEP) * STEP) % 360 + 360) % 360, key = visual + a;
    let s = sprites.get(key);
    if (!s) {
      const def = NT.Weapons.VISUALS[visual], K = KINDS[def.kind];
      const buf = new PixelBuffer(CELL, CELL);
      const hand = [Math.round(MID - Math.cos(a * DEG) * K.mid), Math.round(MID - Math.sin(a * DEG) * K.mid)];
      NT.Weapons.draw(buf, visual, { a }, hand, null, false);
      buf.outline((n) => Color.darkenInt(n, 0.35));
      NT.Weapons.draw(buf, visual, { a }, hand, null, true);
      let low = 0;
      for (let y = CELL - 1; y >= 0 && !low; y--) for (let x = 0; x < CELL; x++) if (buf.get(x, y)) { low = y; break; }
      s = { canvas: buf.toCanvas(), low };
      sprites.set(key, s);
    }
    return s;
  }

  class Weapon {
    /**
     * play; visual: which (NT.Weapons.VISUALS); from: { x, y (its middle), a (degrees), vx, vy }; soft: the ground here is
     * something a sword would stick in. It holds still until go().
     */
    constructor(play, visual, from, soft) {
      this.play = play;
      this.visual = visual;
      this.kind = NT.Weapons.VISUALS[visual].kind;
      this.body = new NT.Physics.Body(from.x, from.y, 6, 6);
      this.a = from.a;
      this.from = from;
      this.soft = soft && this.kind === 'sword';
      this.spin = 0;
      this.layer = 'front';
      this.state = 'held'; // held | loose | stuck | rest
      this.bounced = false;
      this.wobble = 0;
      this.gone = false;
    }

    go() {
      if (this.state !== 'held') return;
      this.state = 'loose';
      this.body.vx = this.from.vx;
      this.body.vy = this.from.vy;
      this.spin = (Math.sign(this.from.vx) || 1) * rand(560, 760);
    }

    update(dt) {
      if (this.gone) return false;
      const b = this.body, lv = this.play.level, sfx = (n, o) => this.play.game.audio.play(n, o);
      if (this.state === 'stuck') {
        this.wobble += dt;
        return true;
      }
      if (this.state !== 'loose') return true;
      const pool = lv.poolAt ? lv.poolAt(b.x) : null, wet = pool && b.y > pool.surface + 3;
      b.vy = Math.min(wet ? 46 : 460, b.vy + (wet ? 200 : 820) * dt);
      if (wet) b.vx *= Math.max(0, 1 - dt * 3);
      this.a += this.spin * (wet ? 0.25 : 1) * dt;
      const fast = b.vy;
      NT.Physics.move(b, lv, dt);
      if (lv.minX !== undefined) b.x = NT.Utils.clamp(b.x, lv.minX + 10, lv.maxX - 10);
      if (!b.onGround) return true;
      if (this.soft && !wet) {
        // point first, and in it goes
        this.state = 'stuck';
        this.a = 90 + (b.vx < 0 ? -1 : 1) * STEP;
        sfx('dieStick');
        this.play.vfx.dust(b.x, b.y, 5, { spread: 4, up: 34 });
      } else if (!this.bounced && fast > 90) {
        this.bounced = true;
        b.vy = -fast * 0.34;
        b.vx *= 0.5;
        this.spin *= -0.5;
        sfx('dieClatter');
        this.play.vfx.dust(b.x, b.y, 3, { spread: 4, up: 14 });
      } else {
        // down flat, whichever way up it was nearest to
        const rest = KINDS[this.kind].rest;
        this.a = Math.round((this.a - rest) / 180) * 180 + rest;
        this.state = 'rest';
        if (!wet) sfx('dieClatter', { small: true });
      }
      return true;
    }

    render(ctx, ox, oy) {
      const b = this.body;
      let a = this.a, sink = 0;
      if (this.state === 'stuck') {
        const k = Math.max(0, 1 - this.wobble / 0.8);
        a += Math.sin(this.wobble * 34) * 22 * k * k;
        sink = 5;
      }
      const s = sprite(this.visual, a), x = Math.round(b.x + ox) - MID;
      // (lying there, or stood in it, it's its lowest bit that's on the ground - not its middle)
      const floor = Math.round(b.y + oy), down = this.state === 'rest' || this.state === 'stuck';
      const y = down ? floor - s.low - 1 + sink : Math.round(b.y - 3 + oy) - MID;
      const h = sink ? Math.max(1, floor - y) : CELL;
      ctx.drawImage(s.canvas, 0, 0, CELL, h, x, y, CELL, h);
    }
  }

  // --- your ghost -------------------------------------------------------------------------------------

  const PALE = ['#27509a', '#4a82c8', '#86b8ec', '#bfe0fc', '#f0faff'].map(C);
  const EDGE = C('#1d3f80');
  const TAIL = 15; // rows of it
  const WAVES = 4;

  /** The same creature, however it's dressed, for as long as it's dressed that way (rig: NT.HeroRig). */
  function ghost(rig) {
    const { W, H, FOOT_X, FOOT_Y } = NT.HeroRig.CELL;
    const bodies = new Map(), frames = new Map();

    /** You, in blues, as far down as the hips. */
    function body(name, i, facing) {
      const key = name + i + '|' + facing;
      let b = bodies.get(key);
      if (b) return b;
      const f = rig.frame(name, i, facing), spec = rig.spec(name, i);
      const src = f.canvas.getContext('2d').getImageData(0, 0, W, H).data;
      const hips = FOOT_Y - 43 + rig.build.hipY + (spec.b ? spec.b[1] : 0) + 2;
      const buf = new PixelBuffer(W, H);
      let top = H, x0 = W, x1 = 0;
      for (let y = 0; y < hips; y++) {
        for (let x = 0; x < W; x++) {
          const o = (y * W + x) * 4;
          if (src[o + 3] < 128) continue;
          const l = (src[o] * 0.3 + src[o + 1] * 0.59 + src[o + 2] * 0.11) / 255;
          buf.set(x, y, PALE[Math.min(PALE.length - 1, Math.floor(l * PALE.length))]);
          if (y < top) top = y;
          if (y === hips - 1) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
          }
        }
      }
      if (x1 < x0) [x0, x1] = [FOOT_X - 4, FOOT_X + 4];
      b = { buf, hips, top, x0, x1 };
      bodies.set(key, b);
      return b;
    }

    return {
      rig,
      /** wave: 0-3, where its tail's got to. */
      frame(name, i, facing = 1, wave = 0) {
        const key = name + i + '|' + facing + '|' + wave;
        let f = frames.get(key);
        if (f) return f;
        const b = body(name, i, facing), buf = new PixelBuffer(W, H);
        buf.data.set(b.buf.data);
        const mid = (b.x0 + b.x1) / 2, half = (b.x1 - b.x0) / 2;
        for (let r = -1; r < TAIL; r++) {
          const k = Math.max(0, r) / TAIL, w = half * (1 - Math.pow(k, 1.5)) + 0.4;
          const x = mid + Math.sin(r * 0.42 + (wave / WAVES) * Math.PI * 2) * k * 4 - facing * k * k * 5;
          for (let px = Math.round(x - w); px <= Math.round(x + w); px++) {
            const u = (px - x) / (w + 0.5), c = u < -0.3 ? 4 : u < 0.45 ? 3 : 2;
            // (and it thins out to nothing much, toward the end)
            if (k > 0.55 && bayer(px, r + 16) < (k - 0.55) * 1.7) continue;
            buf.set(px, b.hips + r, PALE[Math.max(1, c - (k > 0.6 ? 1 : 0))]);
          }
        }
        buf.outline(EDGE);
        f = { canvas: buf.toCanvas(), ax: FOOT_X, ay: b.hips, top: b.top };
        frames.set(key, f);
        return f;
      },
    };
  }

  let ring = null;
  /** A halo, seen a little from above: (x, y) is its middle. (unit: the size of its pixels) */
  function halo(ctx, x, y, unit = 1) {
    if (!ring) {
      const buf = new PixelBuffer(15, 7);
      buf.template(['...bbbbbbb...', '.bb.......bb.', 'g...........g', '.gg.......gg.', '...ggggggg...'], { b: C('#e8a83a'), g: C('#fff0b0') }, 1, 1);
      buf.outline(C('#5a3a10'));
      ring = buf.toCanvas();
    }
    ctx.drawImage(ring, Math.round(x - 7.5 * unit), Math.round(y - 3.5 * unit), 15 * unit, 7 * unit);
  }

  // --- the picture --------------------------------------------------------------------------------------

  let corners = null;
  /** Dark coming in from the edges (half the screen's size: it's drawn at twice). */
  function vignette() {
    if (corners) return corners;
    const w = NT.Config.width / 2, h = NT.Config.height / 2, buf = new PixelBuffer(w, h), ink = C('#07050a');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5 - w / 2) / (w / 2), v = (y + 0.5 - h * 0.52) / (h / 2);
        const d = Math.sqrt(u * u * 0.9 + v * v * 0.75) + (hash2(x >> 2, y >> 2) - 0.5) * 0.02;
        if (bayer(x, y) < (d - 0.62) * 1.7) buf.set(x, y, ink);
      }
    }
    corners = buf.toCanvas();
    return corners;
  }

  NT.DeathArt = { lettering, SCALE, Weapon, sprite, ghost, WAVES, halo, vignette };
})(window.NT);
