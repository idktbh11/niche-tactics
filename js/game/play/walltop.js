/*
 * The top of the great desert wall (js/game/states/walltop-state.js plays it).
 *
 * The wall is a ring round a massive domed roof - tinted glass on steel ribs, so whatever's under it
 * stays hidden - and you walk round the top of the ring. It's all drawn so you can feel yourself going
 * round: the dome doesn't scroll past like scenery, it turns (its ribs and panels swing round, bunching
 * up and vanishing round its far side, while the light on the glass stays where it is), and the
 * walkway's slabs are drawn in perspective, their joins swinging under you as you go. The storm's
 * still blowing up here, but lighter: you can see, and you aren't slowed down.
 *
 *   ring        x along the walkway is an angle round the dome (R px a radian)
 *   OPENING_X   the way into the roof: an arched opening in the dome's base, there when you get
 *               round to it ([interact] to go in)
 *   ends        the walkway's caved in a little way behind where you climbed up, and just past the
 *               opening: that's as far as it goes either way
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils } = NT;
  const { clamp, rand } = Utils;
  const A = NT.WallTopArt;
  const W = NT.Config.width, H = NT.Config.height;

  const FLOOR = 262; // the walking line
  const DECK_TOP = 244; // the walkway's far edge (where it meets the dome's base)
  const PARAPET = 292; // the top of the parapet's merlons, in front of you
  const DOME = { cx: 284, base: 226, rx: 286, ry: 196 }; // (centred where you stand: the camera looks a little ahead of you)
  const R = 1500; // px of walkway to a radian of the ring
  const START_X = 140; // where you come up over the edge
  const OPENING_X = 3900; // the way in
  const MIN_X = 60, MAX_X = OPENING_X + 300;
  const RIBS = 28; // meridians round the dome
  const PILLARS = 36; // posts round its base ring

  /** How fast a row of the walkway goes by, from its far edge to the near one (1 at the walking line). */
  const rowFactor = (y) => 1 + (y - FLOOR) * 0.0075;

  class WallTop {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = MIN_X;
      this.maxX = MAX_X;
      this.width = Infinity;
      this.platforms = [];
      this.solids = [{ x: -1e5, y: FLOOR, w: 2e5, h: 200 }, { x: MIN_X - 400, y: -1000, w: 400, h: 2000 }, { x: MAX_X, y: -1000, w: 400, h: 2000 }];
      this.time = 0;
      this.storm = 0.5; // (a lighter storm than down below)
      this.particles = new NT.ParticleSystem(300);
      this.sky = A.sky(DOME.base + 20);
      this.deck = A.deckTile(PARAPET + 12 - DECK_TOP);
      this.parapet = A.parapet(H - PARAPET);
      this.mask = this.paintDomeLight();
      this.vig = null;
    }

    get quality() {
      return this.game.quality;
    }

    /** Where creatures may walk: the whole walkway. */
    groundSpan() {
      return { x0: MIN_X + 10, x1: MAX_X - 10 };
    }

    poolAt() {
      return null;
    }

    /** The ring's angle for a camera position (the middle of the view). */
    angle(camX) {
      return (camX + DOME.cx) / R;
    }

    update(dt, camX) {
      this.time += dt;
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      if (!this.quality.ambient) return;
      // sand blowing across, lighter than the storm down below
      const n = dt * 70 * this.storm;
      for (let i = 0; i < Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i++) {
        const y = rand(0, H);
        this.particles.spawn({ x: camX + W + rand(4, 30), y, vx: -rand(260, 420), vy: rand(-15, 25), life: rand(1.6, 2.6), colors: ['#f2dcb0', '#e2c08a', '#c89a62'], w: Math.round(rand(2, 7)), h: 1, layer: y > FLOOR - 40 && Math.random() < 0.5 ? 1 : 0, force: true });
      }
    }

    // --- drawing --------------------------------------------------------------------------------

    /** Light on the dome's glass that doesn't move as it turns (it's the sky in it): made once, in the dome's shape. */
    paintDomeLight() {
      const b = new PixelBuffer(W, DOME.base + 1);
      const white = Color.toInt('#ffffff');
      for (let y = DOME.base - DOME.ry; y <= DOME.base; y++) {
        const half = DOME.rx * Math.sqrt(Math.max(0, 1 - ((DOME.base - y) / DOME.ry) ** 2));
        for (let x = Math.round(DOME.cx - half); x <= Math.round(DOME.cx + half); x++) {
          const u = (x - DOME.cx) / DOME.rx, v = (DOME.base - y) / DOME.ry;
          // a band of reflected sky down the left of it, a soft glare near the top
          const band = Math.max(0, 1 - Math.abs(u + 0.45) / 0.12) * 0.7 + Math.max(0, 1 - Math.hypot(u + 0.2, v - 0.8) / 0.35) * 0.5;
          if (band > 0 && PixelBuffer.bayer(x, y) < band) b.set(x, y, white);
        }
      }
      return b.toCanvas();
    }

    /** Everything behind you: the sky, the dome turning on its base, the far edge of the walkway. */
    renderBack(ctx, camX, ox, oy) {
      ctx.drawImage(this.sky, ox, oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 0);
      this.renderDome(ctx, camX, ox, oy);
      this.renderDeck(ctx, camX, ox, oy);
      // the rubble at either end
      const rub = A.rubble();
      for (const [x, flip] of [[MIN_X - 40, false], [MAX_X - 20, true]]) {
        const sx = Math.round(x - camX + ox);
        if (sx < -80 || sx > W + 10) continue;
        ctx.save();
        if (flip) {
          ctx.translate(sx + rub.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(rub, 0, FLOOR - rub.height + 8 + oy);
        } else {
          ctx.drawImage(rub, sx, FLOOR - rub.height + 8 + oy);
        }
        ctx.restore();
      }
    }

    /**
     * The dome, turned to angle theta: tinted glass panels between steel ribs (each meridian at its own
     * angle, so they swing across and bunch up at the edges), rings of latitude, faint lights deep inside
     * it, the light on the glass (fixed), and the base ring it sits on with its posts - and the opening.
     */
    renderDome(ctx, camX, ox, oy) {
      const D = DOME, th = this.angle(camX), cx = D.cx + ox;
      const ribs = [];
      for (let i = 0; i < RIBS; i++) {
        let d = (i / RIBS) * Math.PI * 2 - th;
        d = ((d % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI; // -pi..pi
        if (Math.cos(d) > -0.05) ribs.push({ i, d, s: Math.sin(d), c: Math.cos(d) });
      }
      ribs.sort((a, b) => a.s - b.s);
      // the glass, a panel at a time, a row at a time (panels alternate a shade, so you see them go round)
      for (let y = D.base - D.ry + 2; y < D.base; y += 2) {
        const half = D.rx * Math.sqrt(Math.max(0, 1 - ((D.base - y) / D.ry) ** 2));
        const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
        ctx.fillStyle = '#2a2320';
        ctx.fillRect(x0, y + oy, x1 - x0, 2);
        for (let k = 0; k < ribs.length - 1; k++) {
          const a = ribs[k], b = ribs[k + 1];
          if ((a.i + 1) % RIBS !== b.i && (b.i + 1) % RIBS !== a.i) continue;
          const xa = Math.round(cx + half * a.s), xb = Math.round(cx + half * b.s);
          const face = (a.c + b.c) / 2; // facing you: lighter
          const shade = Math.round(36 + face * 14 + (Math.min(a.i, b.i) % 2 ? 6 : 0));
          ctx.fillStyle = 'rgb(' + (shade + 8) + ',' + shade + ',' + (shade - 4) + ')';
          ctx.fillRect(Math.min(xa, xb), y + oy, Math.abs(xb - xa), 2);
        }
      }
      // faint lights, deep inside (they turn slower: they're nearer the middle)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [ang, ry, amp] of [[0.4, 120, 0.5], [2.1, 160, 0.45], [3.7, 100, 0.55], [5.2, 140, 0.4]]) {
        let d = ang - th;
        d = ((d % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
        if (Math.cos(d) < 0) continue;
        const y = D.base - ry * 0.55, half = D.rx * Math.sqrt(Math.max(0, 1 - ((D.base - y) / D.ry) ** 2));
        const x = cx + half * amp * Math.sin(d);
        const k = 0.05 + 0.03 * Math.sin(this.time * 1.3 + ang * 3);
        ctx.fillStyle = 'rgba(220, 150, 70, ' + (k * Math.cos(d)).toFixed(3) + ')';
        ctx.fillRect(Math.round(x - 10), Math.round(y - 22 + oy), 20, 44);
        ctx.fillRect(Math.round(x - 4), Math.round(y - 40 + oy), 8, 80);
      }
      ctx.restore();
      // the ribs, lit as they face you
      for (const r of ribs) {
        const lit = r.c > 0.6 ? '#7a7066' : r.c > 0.25 ? '#5e564e' : '#443e38';
        ctx.fillStyle = lit;
        const w = r.c > 0.45 ? 2 : 1;
        for (let y = D.base - D.ry + 4; y < D.base; y += 2) {
          const half = D.rx * Math.sqrt(Math.max(0, 1 - ((D.base - y) / D.ry) ** 2));
          ctx.fillRect(Math.round(cx + half * r.s), y + oy, w, 2);
        }
      }
      // rings of latitude
      ctx.fillStyle = '#4e463e';
      for (const v of [0.22, 0.46, 0.68, 0.86]) {
        const y = Math.round(D.base - D.ry * v), half = D.rx * Math.sqrt(1 - v * v);
        ctx.fillRect(Math.round(cx - half), y + oy, Math.round(half * 2), 1);
      }
      // the light on the glass (it's the sky, so it doesn't turn)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16;
      ctx.drawImage(this.mask, ox, oy);
      ctx.restore();
      // the dome's top edge against the sky, and its base ring
      ctx.fillStyle = '#1e1a18';
      for (let x = -D.rx; x <= D.rx; x += 2) {
        const y = D.base - D.ry * Math.sqrt(Math.max(0, 1 - (x / D.rx) ** 2));
        ctx.fillRect(Math.round(cx + x), Math.round(y + oy) - 1, 2, 2);
      }
      this.renderBase(ctx, th, cx, ox, oy);
    }

    /** The ring the dome sits on: a concrete band, posts all the way round, lamps - and the opening, when it's this side. */
    renderBase(ctx, th, cx, ox, oy) {
      const D = DOME, top = D.base + oy, bottom = DECK_TOP + oy, rx = D.rx + 10;
      ctx.fillStyle = '#5a534a';
      ctx.fillRect(Math.round(cx - rx), top, Math.round(rx * 2), bottom - top);
      ctx.fillStyle = '#6e665a';
      ctx.fillRect(Math.round(cx - rx), top, Math.round(rx * 2), 2);
      ctx.fillStyle = '#463f38';
      ctx.fillRect(Math.round(cx - rx), bottom - 2, Math.round(rx * 2), 2);
      for (let i = 0; i < PILLARS; i++) {
        let d = (i / PILLARS) * Math.PI * 2 - th;
        d = ((d % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
        const c = Math.cos(d);
        if (c < 0.05) continue;
        const x = Math.round(cx + rx * Math.sin(d)), w = Math.max(1, Math.round(7 * c));
        ctx.fillStyle = c > 0.5 ? '#7a7266' : '#625a50';
        ctx.fillRect(x - Math.floor(w / 2), top - 3, w, bottom - top + 3);
        ctx.fillStyle = '#3a342e';
        ctx.fillRect(x + Math.ceil(w / 2), top - 3, 1, bottom - top + 3);
        if (i % 3 === 0 && c > 0.3) {
          // a lamp on every third post
          ctx.fillStyle = '#fff0c0';
          ctx.fillRect(x - 1, top + 4, 2, 2);
        }
      }
      // the opening: an arched way in, cut through the base ring and up into the dome
      let d = OPENING_X / R - th;
      d = ((d % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      const c = Math.cos(d);
      if (c > 0.12) {
        const x = cx + (D.rx + 4) * Math.sin(d), w = Math.round(30 * c), h = 66;
        const x0 = Math.round(x - w), y1 = bottom, y0 = y1 - h;
        // the frame round it, hazard-striped
        ctx.fillStyle = '#2a2622';
        ctx.fillRect(x0 - 4, y0 - 4, w * 2 + 8, h + 4);
        for (let yy = y0 - 4; yy < y1; yy += 4) {
          ctx.fillStyle = Math.floor((yy - y0) / 4) % 2 ? '#d8a82e' : '#262220';
          ctx.fillRect(x0 - 4, yy, 3, 4);
          ctx.fillRect(x0 + w * 2 + 1, yy, 3, 4);
        }
        // the dark inside, a light far down the hall, the arch's top
        ctx.fillStyle = '#0e0c10';
        ctx.fillRect(x0, y0 + 6, w * 2, h - 6);
        ctx.fillRect(x0 + 3, y0 + 2, w * 2 - 6, 4);
        ctx.fillStyle = 'rgba(255, 220, 150, ' + (0.35 + 0.1 * Math.sin(this.time * 3)).toFixed(3) + ')';
        ctx.fillRect(Math.round(x - 3 * c), y1 - 30, Math.max(1, Math.round(6 * c)), 22);
        ctx.fillStyle = '#e8c88a';
        ctx.fillRect(Math.round(x - 1), y0 - 10, 2, 4);
      }
    }

    /** The walkway's top, far edge to near: each row sliding at its own speed, the joins between slabs in perspective. */
    renderDeck(ctx, camX, ox, oy) {
      const tile = this.deck, T = A.TILE;
      const bottom = PARAPET + 12;
      for (let y = DECK_TOP; y < bottom; y++) {
        const f = rowFactor(y), off = (((camX + W / 2) * f - W / 2) % T + T) % T;
        const sy = y - DECK_TOP;
        const first = Math.min(W, T - Math.round(off));
        ctx.drawImage(tile, Math.round(off), sy, first, 1, ox, y + oy, first, 1);
        for (let x = first; x < W; x += T) ctx.drawImage(tile, 0, sy, Math.min(T, W - x), 1, x + ox, y + oy, Math.min(T, W - x), 1);
      }
      // the joins between the slabs, running from the far edge to the near one
      const mid = camX + W / 2;
      for (let s = Math.floor((mid - W) / 48) * 48; s < mid + W; s += 48) {
        const xf = W / 2 + (s - mid) * rowFactor(DECK_TOP), xn = W / 2 + (s - mid) * rowFactor(bottom);
        if (Math.max(xf, xn) < -4 || Math.min(xf, xn) > W + 4) continue;
        const steps = bottom - DECK_TOP;
        for (let k = 0; k < steps; k += 2) {
          const x = Math.round(xf + ((xn - xf) * k) / steps);
          ctx.fillStyle = '#463f38';
          ctx.fillRect(x + ox, DECK_TOP + k + oy, 1, 2);
          ctx.fillStyle = '#8e8676';
          ctx.fillRect(x + 1 + ox, DECK_TOP + k + oy, 1, 2);
        }
      }
    }

    /** In front of you: the parapet (going by faster: it's nearer), sand in the air, the storm's haze. */
    renderFront(ctx, camX, ox, oy) {
      const T = A.TILE, p = this.parapet;
      const off = ((((camX + W / 2) * rowFactor(PARAPET + 30) - W / 2) % T) + T) % T;
      for (let x = -Math.round(off); x < W; x += T) ctx.drawImage(p, x + ox, PARAPET + oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 1);
      ctx.fillStyle = 'rgba(206, 160, 104, ' + (0.12 * this.storm * 2).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.drawImage(this.vignette(), 0, 0);
      ctx.restore();
    }

    vignette() {
      if (this.vig) return this.vig;
      const buf = new PixelBuffer(W, H);
      const dark = Color.toInt('#7a5232'), mid = Color.toInt('#a87a4a');
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2);
          const k = clamp((Math.sqrt(dx * dx * 0.8 + dy * dy * 1.1) - 0.72) / 0.5, 0, 1);
          const b = PixelBuffer.bayer(x, y);
          if (b < k * 0.7) buf.set(x, y, b < k * 0.3 ? dark : mid);
        }
      }
      this.vig = buf.toCanvas();
      return this.vig;
    }
  }

  Object.assign(WallTop, { FLOOR, DECK_TOP, PARAPET, DOME, R, START_X, OPENING_X, MIN_X, MAX_X, rowFactor });
  NT.WallTop = WallTop;
})(window.NT);
