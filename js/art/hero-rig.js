/*
 * The player's in-game sprite: the plain white character from hero.js,
 * dressed in their equipment and posed by the class animations
 * (NT.HeroAnims), composed in a 64x64 cell so swords, bows and kicks fit.
 * Frames are cached per look; anchors keep the feet (or, lying down, the
 * hips) on the same spot whatever the pose. A pose with back: true is drawn
 * from behind instead (js/art/hero-back.js: facing a wall, a door).
 */
(function (NT) {
  'use strict';

  const W = 64, H = 64;
  const FOOT_X = 32, FOOT_Y = 56; // the feet's bottom pixel in the cell
  const FRAME = { w: W, h: H, gx: FOOT_X - 11, gy: FOOT_Y - 43 };
  const EMPTY = { canvas: null, ax: FOOT_X, ay: FOOT_Y };

  /** Scale2x (EPX): doubles a pixel grid and rounds off its stair steps. */
  function scale2x(src, w, h) {
    const out = new Uint32Array(w * h * 4);
    const w2 = w * 2;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = src[y * w + x];
        const a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1);
        const i = y * 2 * w2 + x * 2;
        out[i] = c === a && c !== d && a !== b ? a : p;
        out[i + 1] = a === b && a !== c && b !== d ? b : p;
        out[i + w2] = d === c && d !== b && c !== a ? c : p;
        out[i + w2 + 1] = b === d && b !== a && d !== c ? d : p;
      }
    }
    return out;
  }

  /**
   * Tip everything drawn back by `deg` degrees around the hips at (px, py)
   * (90 = flat on its back, head to the left). Right angles are exact; other
   * angles are sampled from an 8x Scale2x copy (RotSprite-style), so edges
   * stay clean pixel art instead of nearest-neighbour noise.
   */
  function tip(buf, deg, px, py) {
    const { w, h, data } = buf;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!data[y * w + x]) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return;
    let sw = x1 - x0 + 1, sh = y1 - y0 + 1;
    let src = new Uint32Array(sw * sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) src[y * sw + x] = data[(y0 + y) * w + x0 + x];
    const exact = Math.abs(deg % 90) < 0.01;
    const k = exact ? 1 : 8;
    if (!exact) for (let i = 0; i < 3; i++) { src = scale2x(src, sw, sh); sw *= 2; sh *= 2; }
    const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const cx = px + 0.5, cy = py + 0.5;
    data.fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x + 0.5 - cx, v = y + 0.5 - cy;
        const sx = Math.floor((cx + u * c - v * s - x0) * k), sy = Math.floor((cy + u * s + v * c - y0) * k);
        if (sx >= 0 && sy >= 0 && sx < sw && sy < sh) data[y * w + x] = src[sy * sw + sx];
      }
    }
  }

  function lowestRow(buf) {
    for (let y = buf.h - 1; y >= 0; y--) for (let x = 0; x < buf.w; x++) if (buf.data[y * buf.w + x]) return y;
    return FOOT_Y;
  }

  /** Rotate the drawn part of a buffer by quarter turns (clockwise), resting on the same floor. */
  function rotateContent(buf, k) {
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!buf.data[y * W + x]) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return buf;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const turns = ((k % 4) + 4) % 4;
    const nw = turns % 2 ? h : w, nh = turns % 2 ? w : h;
    const left = Math.round((x0 + x1) / 2 - nw / 2), top = y1 + 1 - nh;
    const out = new NT.PixelBuffer(W, H);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = buf.data[(y0 + y) * W + x0 + x];
        if (!c) continue;
        let nx = x, ny = y;
        if (turns === 1) { nx = h - 1 - y; ny = x; }
        else if (turns === 2) { nx = w - 1 - x; ny = h - 1 - y; }
        else if (turns === 3) { nx = y; ny = w - 1 - x; }
        out.set(left + nx, top + ny, c);
      }
    }
    return out;
  }

  class HeroRig {
    /** look: { gender, hairColor, classId, weapon, wraps, headwear, outfit, mask, blanket } */
    constructor(look) {
      this.cache = new Map();
      this.silhouettes = new Map();
      this.lookKey = null;
      this.setLook(look);
    }

    setLook(look) {
      const key = JSON.stringify(look);
      if (key === this.lookKey) return false;
      this.lookKey = key;
      this.look = look;
      const female = look.gender === 'female';
      const app = {
        build: female ? 'slender' : 'normal',
        skin: '#ffffff', top: '#ffffff', top2: '#ffffff', topStyle: female ? 'tunic' : 'shirt',
        bottom: '#ffffff', shoes: '#ffffff',
        hair: look.hairColor || '#6b4128', hairStyle: female ? 'long' : 'none',
        plain: true, lashes: female,
      };
      if (look.outfit) Object.assign(app, look.outfit);
      if (look.headwear) Object.assign(app, look.headwear);
      if (look.mask) app.mask = look.mask; // over the face, whatever else is on your head
      if (look.blanket) app.blanket = true; // (the frostlands) wrapped round you, over whatever you're wearing
      app.weapon = look.weapon || null;
      app.wraps = look.wraps || null;
      this.app = app;
      this.pal = NT.Characters.palette(app);
      this.build = NT.Characters.BUILDS[app.build];
      this.lib = NT.HeroAnims.forClass(look.classId);
      this.cache.clear();
      this.silhouettes.clear();
      return true;
    }

    /** A rig for someone who isn't the player (the facility guards): a full appearance and an animation library. */
    static forActor(app, lib) {
      const rig = Object.create(HeroRig.prototype);
      rig.cache = new Map();
      rig.silhouettes = new Map();
      rig.lookKey = null;
      rig.look = null;
      rig.app = Object.assign({ build: 'normal' }, app);
      rig.pal = NT.Characters.palette(rig.app);
      rig.build = NT.Characters.BUILDS[rig.app.build] || NT.Characters.BUILDS.normal;
      rig.lib = lib;
      return rig;
    }

    anim(name) {
      return this.lib[name] || this.lib.idle;
    }

    spec(name, index) {
      const anim = this.anim(name);
      return anim.frames[Math.max(0, Math.min(anim.frames.length - 1, index | 0))].spec;
    }

    /** A frame of an animation. turn: which way the head's looking (0 ahead, 1 toward you, 2 back behind it). */
    frame(name, index, facing = 1, turn = 0) {
      const anim = this.anim(name);
      const i = Math.max(0, Math.min(anim.frames.length - 1, index | 0));
      const key = name + '|' + i + '|' + facing + (turn ? '|' + turn : '');
      let f = this.cache.get(key);
      if (!f) {
        const spec = anim.frames[i].spec;
        f = this.render(turn ? Object.assign({}, spec, { turn }) : spec, facing);
        this.cache.set(key, f);
      }
      return f;
    }

    /** The upper body of one animation's frame on the legs of another's (walking while guarding or aiming). */
    frameOnLegs(name, index, legs, legIndex, facing = 1) {
      const key = name + '|' + (index | 0) + '+' + legs + '|' + (legIndex | 0) + '|' + facing;
      let f = this.cache.get(key);
      if (!f) {
        f = this.render(NT.HeroAnims.withLegs(this.spec(name, index), this.spec(legs, legIndex)), facing);
        this.cache.set(key, f);
      }
      return f;
    }

    render(spec, facing) {
      if (spec.hidden) return EMPTY;
      const pose = NT.HeroAnims.toPose(spec, this.build);
      const tilt = spec.tilt || 0;
      const hipX = FRAME.gx + this.build.cx + pose.ux, hipY = FRAME.gy + this.build.hipY + pose.uy;
      const frame = tilt ? Object.assign({ shape: (b) => tip(b, tilt, hipX, hipY) }, FRAME) : FRAME;
      let buf = (pose.back ? NT.HeroBack : NT.Characters).compose(this.app, this.pal, pose, frame); // (back: from behind)
      let ax = FOOT_X, ay = FOOT_Y;
      // tipped over: the hips stay put and whatever is lowest rests on the floor
      if (tilt) { ax = hipX; ay = lowestRow(buf) - 1; }
      if (spec.rot) buf = rotateContent(buf, spec.rot);
      let canvas = buf.toCanvas();
      if (facing < 0) {
        canvas = NT.Sprite.flip(canvas);
        ax = W - 1 - ax;
      }
      return { canvas, ax, ay };
    }

    /** A one-color copy of a frame (afterimages, hit flashes). */
    silhouette(f, color) {
      if (!f.canvas) return f;
      let byColor = this.silhouettes.get(f);
      if (!byColor) this.silhouettes.set(f, (byColor = {}));
      if (!byColor[color]) byColor[color] = { canvas: NT.Sprite.silhouette(f.canvas, color), ax: f.ax, ay: f.ay };
      return byColor[color];
    }

    /** Draw with the feet (x, y): y is the floor surface under them. */
    draw(ctx, name, index, x, y, facing = 1) {
      const f = this.frame(name, index, facing);
      if (f.canvas) ctx.drawImage(f.canvas, Math.round(x - f.ax), Math.round(y - 1 - f.ay));
    }

    drawFrame(ctx, f, x, y) {
      if (f.canvas) ctx.drawImage(f.canvas, Math.round(x - f.ax), Math.round(y - 1 - f.ay));
    }

    /** Render every frame now (both directions; or just some animations; turns: with the head turned, too), so nothing is built mid-fight. */
    warm(names, turns = [0]) {
      for (const name of names || Object.keys(this.lib)) {
        if (!this.lib[name]) continue;
        const n = this.lib[name].frames.length;
        for (const turn of turns) {
          for (let i = 0; i < n; i++) {
            this.frame(name, i, 1, turn);
            this.frame(name, i, -1, turn);
          }
        }
      }
    }
  }

  HeroRig.CELL = { W, H, FOOT_X, FOOT_Y };
  NT.HeroRig = HeroRig;
})(window.NT);
