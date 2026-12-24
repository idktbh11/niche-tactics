/*
 * What's below the main menu: the unfinished "construction void" where the
 * actual game will go, and the one guy who works there.
 *
 * Foreman      - large front-facing character (looks straight at you).
 * Dialogue     - big typewriter speech bubble with a gruff voice.
 * RevealStage  - the void, its props and lighting.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Utils, Lighting } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, noise1, clamp } = Utils;

  const FW = 60, FH = 88;

  const PAL = {
    out: '#1b1420',
    hat: ['#c8851a', '#f2b52e', '#ffd34d', '#fff1a8'],
    skin: ['#a0604a', '#c4805c', '#e5a57e', '#f4c4a0'],
    hair: ['#2e1c14', '#4a3020', '#6b4a30'],
    eyeW: '#fff6e6',
    pupil: '#1b1420',
    blush: '#e0857a',
    mouth: '#3a1418',
    tongue: '#c8505a',
    shirt: ['#5a1e22', '#8e2e2e', '#b5423a', '#d8705a'],
    vest: ['#b8500c', '#f07a1a', '#ff9a3a', '#ffc070'],
    strip: ['#8a969c', '#d8e2e6', '#ffffff'],
    jeans: ['#24365c', '#34507e', '#4f6ea0', '#7090c0'],
    boot: ['#2a1a14', '#5a3420', '#7a4a2a', '#9a6a40'],
    belt: ['#3a2416', '#5a3a20'],
    metal: ['#7c8494', '#c0c8d4', '#eef2f6'],
    pen: '#3b5ca8',
    tape: '#e4b43c',
    paper: '#f4ecd8',
    board: '#a8744a',
  };

  /** Draws the foreman for a given expression/pose into a cached canvas. */
  class Foreman {
    constructor() {
      this.cache = new Map();
      this.pose = 'clipboard';
      this.eyes = 'down';
      this.brows = 'neutral';
      this.mouth = 'closed';
      this.breath = 0;
      this.time = 0;
      this.blink = 0;
      this.blinkTimer = 3;
      this.talking = false;
      this.talkFrame = 0;
      this.tap = 0;
      this.nod = 0;
    }

    update(dt) {
      this.time += dt;
      this.breath = Math.floor(this.time / 0.9) % 2;
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blink = 0.13;
        this.blinkTimer = rand(2.5, 5);
      }
      this.blink = Math.max(0, this.blink - dt);
      this.nod = Math.max(0, this.nod - dt);
      if (this.talking) this.talkFrame = Math.floor(this.time * 11) % 4;
    }

    currentKey() {
      const eyes = this.blink > 0 && this.eyes !== 'down' ? 'blink' : this.eyes;
      const mouth = this.talking ? ['open', 'wide', 'open', 'closed'][this.talkFrame] : this.mouth;
      const tap = this.pose === 'crossed' && this.tap > 0 ? Math.floor(this.time * 5) % 2 : 0;
      return [this.pose, eyes, this.brows, mouth, this.breath, tap, this.nod > 0 ? 1 : 0].join('|');
    }

    frame() {
      const key = this.currentKey();
      let c = this.cache.get(key);
      if (!c) {
        const [pose, eyes, brows, mouth, breath, tap, nod] = key.split('|');
        c = this.compose(pose, eyes, brows, mouth, +breath, +tap, +nod).toCanvas();
        this.cache.set(key, c);
      }
      return c;
    }

    compose(pose, eyes, brows, mouth, breath, tap, nod) {
      const b = new PixelBuffer(FW, FH);
      const P = {};
      for (const k in PAL) P[k] = Array.isArray(PAL[k]) ? PAL[k].map(C) : C(PAL[k]);
      const sym = (x, y, w, h, c) => {
        b.rect(x, y, w, h, c);
        b.rect(FW - x - w, y, w, h, c);
      };
      const symPx = (x, y, c) => {
        b.set(x, y, c);
        b.set(FW - 1 - x, y, c);
      };
      const up = -breath;
      const headUp = up + nod;

      // --- legs & boots (don't breathe) ---
      for (let y = 69; y < 83; y++) {
        b.hline(14, 28, y, P.jeans[2]);
        b.hline(31, 45, y, P.jeans[2]);
        b.set(14, y, P.jeans[1]);
        b.set(28, y, P.jeans[0]);
        b.set(31, y, P.jeans[1]);
        b.set(45, y, P.jeans[0]);
        if (y > 71) {
          b.set(29, y, 0);
          b.set(30, y, 0);
        } else {
          b.hline(29, 30, y, P.jeans[1]);
        }
      }
      b.vline(17, 70, 81, P.jeans[3]);
      b.vline(34, 70, 81, P.jeans[3]);
      b.rect(17, 75, 6, 4, P.jeans[1]);
      b.rect(18, 76, 4, 2, P.jeans[3]);
      for (const [x, lift] of [[11, tap], [31, 0]]) {
        b.rect(x, 82 - lift, 18, 4, P.boot[2]);
        b.rect(x + 1, 81 - lift, 16, 1, P.boot[2]);
        b.hline(x + 1, x + 16, 82 - lift, P.boot[3]);
        b.rect(x, 86 - lift, 18, 2, P.boot[0]);
        b.set(x + 6, 83 - lift, P.boot[1]);
        b.set(x + 8, 83 - lift, P.boot[1]);
        b.set(x + 10, 83 - lift, P.boot[1]);
      }

      // --- belt & tools ---
      b.rect(11, 65, 38, 4, P.belt[1]);
      b.hline(11, 48, 65, P.belt[0]);
      b.rect(26, 64, 8, 6, P.metal[1]);
      b.rect(27, 65, 6, 4, P.metal[0]);
      b.rect(28, 66, 4, 2, P.metal[2]);
      b.rect(9, 67, 2, 11, C('#7a5134'));
      b.rect(6, 65, 8, 3, P.metal[0]);
      b.hline(6, 13, 65, P.metal[1]);
      b.rect(45, 67, 6, 6, P.tape);
      b.rect(46, 68, 4, 4, C('#c9952a'));
      b.set(47, 69, P.out);

      // --- torso ---
      const ty = 44 + up;
      for (let y = 0; y < 23; y++) {
        const half = y === 0 ? 19 : y < 3 ? 22 : Math.round(22 - (y - 3) * 0.25);
        b.hline(30 - half, 29 + half, ty + y, P.shirt[2]);
      }
      // flannel plaid
      for (let y = ty + 1; y < ty + 23; y++) {
        for (let x = 6; x < 54; x++) {
          if (!b.get(x, y)) continue;
          if ((x + 1) % 5 === 0 || (y - ty) % 5 === 0) b.set(x, y, P.shirt[1]);
          if ((x + 1) % 5 === 0 && (y - ty) % 5 === 0) b.set(x, y, P.shirt[0]);
          if ((x + 3) % 5 === 0 && (y - ty) % 5 === 2) b.set(x, y, P.shirt[3]);
        }
      }
      // hi-vis vest panels
      for (let y = ty; y < ty + 23; y++) {
        for (let x = 6; x < 54; x++) {
          if (!b.get(x, y)) continue;
          if (x <= 22 || x >= 37) {
            let c = P.vest[1];
            if (x === 22 || x === 37) c = P.vest[0];
            if (y - ty < 2) c = P.vest[2];
            b.set(x, y, c);
          }
        }
      }
      for (const sy of [ty + 8, ty + 16]) {
        sym(7, sy, 16, 2, P.strip[1]);
        sym(7, sy, 16, 1, P.strip[2]);
      }
      sym(14, ty, 2, 8, P.strip[1]);
      // pocket + pen
      b.rect(10, ty + 10, 8, 5, P.vest[0]);
      b.rect(11, ty + 11, 6, 3, P.vest[1]);
      b.rect(12, ty + 8, 1, 4, P.pen);
      b.set(12, ty + 7, P.metal[1]);
      // collar
      b.rect(23, ty - 1, 14, 2, P.shirt[2]);
      symPx(23, ty + 1, P.shirt[3]);
      symPx(24, ty + 2, P.shirt[3]);
      symPx(25, ty + 3, P.shirt[3]);
      b.rect(27, ty, 6, 4, P.skin[1]);
      b.rect(28, ty + 3, 4, 1, P.skin[0]);

      // --- arms: flannel sleeves rolled up, bare outlined forearms ---
      const SLEEVE = [P.shirt[1], P.shirt[2], P.shirt[3], P.shirt[2], P.shirt[2], P.shirt[1]];
      const SKIN = [P.skin[3], P.skin[2], P.skin[2], P.skin[1], P.skin[0]];
      const limbO = (x0, y0, x1, y1, w, cols) => {
        b.limb(x0, y0, x1, y1, w + 2, P.out);
        b.limb(x0, y0, x1, y1, w, cols);
      };
      const upperArm = (x, y0, x1, y1) => {
        limbO(x, y0, x1, y1, 6, SLEEVE);
        b.rect(x1 - 3, y1 - 1, 7, 3, P.shirt[0]);
        b.hline(x1 - 3, x1 + 3, y1 - 1, P.shirt[3]);
      };
      const hairs = (x0, x1, y) => {
        for (let x = x0; x < x1; x += 4) b.set(x, y, P.skin[0]);
      };
      const fist = (x, y) => {
        b.rect(x - 1, y - 1, 8, 7, P.out);
        b.rect(x, y, 6, 5, P.skin[2]);
        b.hline(x, x + 5, y + 4, P.skin[1]);
        b.vline(x + 5, y, y + 4, P.skin[1]);
        b.set(x + 1, y + 1, P.skin[3]);
        b.set(x + 2, y + 2, P.skin[1]);
        b.set(x + 4, y + 2, P.skin[1]);
      };
      if (pose === 'crossed') {
        upperArm(4, ty + 2, 5, ty + 13);
        upperArm(55, ty + 2, 54, ty + 13);
        limbO(53, ty + 15, 15, ty + 12, 5, SKIN);
        fist(10, ty + 10);
        limbO(6, ty + 16, 44, ty + 13, 5, SKIN);
        hairs(14, 40, ty + 14);
        fist(44, ty + 10);
      } else if (pose === 'thumb') {
        upperArm(4, ty + 2, 5, ty + 13);
        limbO(6, ty + 16, 40, ty + 14, 5, SKIN);
        hairs(12, 36, ty + 15);
        fist(40, ty + 12);
        // raised arm: thumbs up toward the menu above
        upperArm(54, ty + 2, 56, ty - 2);
        limbO(56, ty - 3, 55, ty - 9, 5, SKIN);
        b.rect(50, ty - 17, 9, 8, P.out);
        b.rect(51, ty - 16, 7, 6, P.skin[2]);
        b.hline(51, 57, ty - 11, P.skin[1]);
        b.vline(57, ty - 16, ty - 11, P.skin[1]);
        b.hline(52, 56, ty - 13, P.skin[1]);
        b.rect(51, ty - 23, 5, 7, P.out);
        b.rect(52, ty - 22, 3, 6, P.skin[2]);
        b.set(52, ty - 22, P.skin[3]);
        b.vline(54, ty - 21, ty - 17, P.skin[1]);
      } else if (pose === 'hips') {
        upperArm(4, ty + 2, 1, ty + 12);
        upperArm(55, ty + 2, 58, ty + 12);
        limbO(1, ty + 12, 10, ty + 19, 5, SKIN);
        limbO(58, ty + 12, 49, ty + 19, 5, SKIN);
        fist(9, ty + 17);
        fist(45, ty + 17);
      } else {
        // clipboard held at the belly, pen in hand
        upperArm(4, ty + 2, 6, ty + 13);
        upperArm(55, ty + 2, 53, ty + 13);
        limbO(7, ty + 14, 16, ty + 18, 5, SKIN);
        limbO(52, ty + 14, 43, ty + 18, 5, SKIN);
        b.rect(16, ty + 8, 28, 20, P.out);
        b.rect(17, ty + 9, 26, 18, P.board);
        b.rect(19, ty + 11, 22, 15, P.paper);
        b.rect(26, ty + 7, 8, 4, P.out);
        b.rect(27, ty + 8, 6, 2, P.metal[1]);
        for (let k = 0; k < 5; k++) b.hline(21, 21 + 8 + ((k * 5) % 9), ty + 14 + k * 2, C('#8a7a6a'));
        b.set(21, ty + 13, C('#4b8946'));
        fist(13, ty + 17);
        fist(41, ty + 17);
        b.rect(45, ty + 12, 1, 6, P.pen);
      }

      // --- head ---
      const hy = 13 + headUp;
      for (let y = 0; y < 30; y++) {
        let x0 = 15, x1 = 44;
        if (y > 23) { const k = y - 23; x0 = 15 + [1, 2, 3, 5, 8, 11][k] ; x1 = 44 - [1, 2, 3, 5, 8, 11][k]; }
        if (y <= 29) b.hline(x0, x1, hy + y, P.skin[2]);
      }
      // ears
      for (const ex of [12, 45]) {
        b.rect(ex, hy + 9, 3, 8, P.skin[2]);
        b.rect(ex + (ex < 30 ? 1 : 1), hy + 11, 1, 4, P.skin[0]);
      }
      // shading: under the brim, sides, jaw
      b.rect(15, hy, 30, 3, P.skin[1]);
      b.vline(15, hy + 3, hy + 22, P.skin[1]);
      b.vline(44, hy + 3, hy + 22, P.skin[1]);
      b.rect(17, hy + 3, 3, 2, P.skin[3]);
      // stubble on jaw and chin
      for (let y = hy + 22; y < hy + 30; y++) {
        for (let x = 16; x < 44; x++) if (b.get(x, y) === P.skin[2] && ((x + y) % 3 === 0)) b.set(x, y, P.skin[1]);
      }
      // cheeks
      sym(17, hy + 17, 3, 2, C(PAL.blush));

      // eyes
      const eyeY = hy + 9;
      const drawEye = (x) => {
        if (eyes === 'blink') {
          b.hline(x, x + 5, eyeY + 2, P.out);
          b.hline(x, x + 5, eyeY + 3, P.skin[1]);
          return;
        }
        b.rect(x, eyeY, 6, 4, C(PAL.eyeW));
        b.hline(x, x + 5, eyeY - 1, P.out);
        b.set(x - 1, eyeY, P.out);
        b.set(x + 6, eyeY, P.out);
        b.hline(x, x + 5, eyeY + 4, P.skin[1]);
        let px = x + 2, py = eyeY + 1, ph = 3;
        if (eyes === 'down') { py = eyeY + 2; ph = 2; }
        if (eyes === 'side') px = x + 4;
        if (eyes === 'wide') { px = x + 2; ph = 2; py = eyeY + 1; }
        b.rect(px, py, 2, ph, P.pupil);
        if (eyes !== 'down') b.set(px, py, C('#5a4a60'));
        if (eyes === 'narrow' || eyes === 'down') b.rect(x, eyeY, 6, eyes === 'down' ? 2 : 2, P.skin[1]);
        if (eyes === 'narrow' || eyes === 'down') b.hline(x, x + 5, eyeY + (eyes === 'down' ? 2 : 1), P.out);
      };
      drawEye(18);
      drawEye(36);

      // eyebrows
      const browY = hy + 5;
      const brow = (x, dir) => {
        let dy = [0, 0, 0, 0, 0, 0, 0, 0];
        if (brows === 'up') dy = [-2, -2, -2, -2, -2, -2, -2, -2];
        else if (brows === 'angry') dy = dir > 0 ? [0, 0, 1, 1, 2, 2, 3, 3] : [3, 3, 2, 2, 1, 1, 0, 0];
        else if (brows === 'skeptic') dy = dir > 0 ? [-3, -3, -3, -3, -3, -2, -2, -2] : [0, 0, 0, 0, 0, 0, 0, 0];
        for (let k = 0; k < 8; k++) {
          const xx = x + k;
          const yy = browY + dy[k];
          b.vline(xx, yy, yy + 2, P.hair[1]);
          b.set(xx, yy, P.hair[2]);
          b.set(xx, yy + 2, P.hair[0]);
        }
      };
      brow(17, 1);
      brow(35, -1);

      // nose
      b.rect(28, hy + 11, 4, 5, P.skin[2]);
      b.rect(26, hy + 15, 8, 5, P.skin[2]);
      b.vline(27, hy + 13, hy + 18, P.skin[1]);
      b.vline(32, hy + 13, hy + 18, P.skin[1]);
      b.rect(28, hy + 15, 2, 2, P.skin[3]);
      b.hline(26, 33, hy + 20, P.skin[1]);
      b.set(28, hy + 19, P.skin[0]);
      b.set(31, hy + 19, P.skin[0]);

      // mouth (under the mustache)
      const mOpen = mouth === 'open' ? 2 : mouth === 'wide' ? 4 : 0;
      if (mOpen) {
        b.rect(25, hy + 23, 10, mOpen, C(PAL.mouth));
        if (mOpen > 2) b.rect(27, hy + 25, 6, 2, C(PAL.tongue));
        b.hline(26, 33, hy + 23, C('#f4ecd8'));
      }
      if (mouth === 'smirk') {
        b.hline(30, 35, hy + 24, C(PAL.mouth));
        b.set(36, hy + 23, C(PAL.mouth));
      }

      // the mustache (rises a pixel when he talks)
      const my = hy + 20 - (mOpen ? 1 : 0);
      const rows = [[22, 37], [19, 40], [17, 42], [16, 25, 34, 43], [15, 20, 39, 44]];
      rows.forEach((r, i) => {
        for (let k = 0; k < r.length; k += 2) {
          b.hline(r[k], r[k + 1], my + i, i === 0 ? P.hair[2] : P.hair[1]);
        }
      });
      b.hline(29, 30, my, P.hair[0]);
      b.hline(29, 30, my + 1, P.hair[0]);
      symPx(15, my + 4, P.hair[0]);
      symPx(18, my + 3, P.hair[0]);
      symPx(21, my + 1, P.hair[2]);

      // --- hard hat ---
      const hatY = hy - 13;
      for (let y = 0; y < 12; y++) {
        const t = (11 - y) / 11;
        const half = Math.round(15 * Math.sqrt(1 - t * t));
        b.hline(30 - half, 29 + half, hatY + y, P.hat[1]);
      }
      for (let y = 1; y < 11; y++) {
        const t = (11 - y) / 11;
        const half = Math.round(15 * Math.sqrt(1 - t * t));
        b.set(30 - half, hatY + y, P.hat[2]);
        b.set(31 - half, hatY + y, P.hat[3]);
        b.set(29 + half, hatY + y, P.hat[0]);
      }
      b.rect(28, hatY, 4, 12, P.hat[2]);
      b.vline(28, hatY + 1, hatY + 11, P.hat[3]);
      b.vline(31, hatY + 1, hatY + 11, P.hat[0]);
      b.rect(11, hatY + 11, 38, 3, P.hat[1]);
      b.hline(11, 48, hatY + 11, P.hat[2]);
      b.hline(12, 47, hatY + 13, P.hat[0]);
      b.set(10, hatY + 12, P.hat[1]);
      b.set(49, hatY + 12, P.hat[1]);
      // tiny niche tactics sticker
      b.rect(19, hatY + 4, 5, 5, C('#ffffff'));
      b.set(20, hatY + 5, P.out);
      b.set(22, hatY + 5, P.out);
      b.hline(20, 22, hatY + 7, P.out);

      b.outline(P.out);
      return b;
    }

    draw(ctx, x, y) {
      const c = this.frame();
      ctx.drawImage(c, Math.round(x - FW / 2), Math.round(y - FH + 1));
    }
  }

  // ---------------------------------------------------------------------------

  /** Large typewriter speech bubble (UI layer). */
  class Dialogue {
    constructor(text, { name = null, speed = 30, onChar = null, maxWidth = 214 } = {}) {
      this.text = text;
      this.name = name;
      this.speed = speed;
      this.onChar = onChar;
      this.lines = NT.Fonts.small.wrap(text, maxWidth);
      this.w = Math.max(...this.lines.map((l) => NT.Fonts.small.measureLine(l))) + 16;
      this.h = this.lines.length * 11 + 12;
      this.shown = 0;
      this.time = 0;
      this.pause = 0;
      this.pop = 0;
      this.total = this.lines.join('\n').length;
    }

    get finished() {
      return this.shown >= this.total;
    }

    skip() {
      this.shown = this.total;
    }

    update(dt) {
      this.pop = Math.min(1, this.pop + dt * 6);
      if (this.finished) return;
      if (this.pause > 0) {
        this.pause -= dt;
        return;
      }
      this.time += dt * this.speed;
      while (this.time >= 1 && !this.finished) {
        this.time -= 1;
        const ch = this.lines.join('\n').charAt(this.shown);
        this.shown++;
        if (this.onChar) this.onChar(ch);
        if (ch === ',' ) { this.pause = 0.28; break; }
        if (ch === '.' || ch === '!' || ch === '?') { this.pause = 0.4; break; }
      }
    }

    render(ctx, x, y, tailX, tailY) {
      const K = NT.UITheme.COLORS;
      const s = NT.Utils.Ease.outBack(this.pop);
      if (s < 0.3) {
        ctx.fillStyle = K.ink;
        ctx.fillRect(tailX - 2, tailY - 2, 4, 4);
        return;
      }
      const w = this.w, h = this.h;
      // tail toward the speaker
      ctx.fillStyle = K.ink;
      for (let i = 0; i < 8; i++) ctx.fillRect(x - 1 - i, Math.round(y + h - 12 + i * ((tailY - (y + h - 12)) / 8)), 3, 3);
      ctx.fillStyle = 'rgba(14, 9, 18, 0.45)';
      ctx.fillRect(x + 2, y + 3, w, h);
      NT.UITheme.frame(ctx, x, y, w, h, K.paper, { light: K.paperLight, shade: K.paperShade });
      if (this.name) {
        const nw = NT.Fonts.small.measure(this.name) + 10;
        NT.UITheme.frame(ctx, x + 6, y - 8, nw, 12, K.gold, { light: K.goldLight, shade: K.goldShade });
        NT.Fonts.small.draw(ctx, this.name, x + 11, y - 6, { color: K.ink });
      }
      let remaining = this.shown;
      this.lines.forEach((line, i) => {
        if (remaining <= 0) return;
        NT.Fonts.small.draw(ctx, line.slice(0, remaining), x + 8, y + 8 + i * 11, { color: K.ink });
        remaining -= line.length + 1;
      });
      if (this.finished && Math.floor(this.pop * 0 + performance.now() / 400) % 2) {
        ctx.fillStyle = K.ink;
        ctx.fillRect(x + w - 9, y + h - 6, 3, 2);
        ctx.fillRect(x + w - 8, y + h - 4, 1, 1);
      }
    }
  }

  // ---------------------------------------------------------------------------

  const FLOOR = 300;
  const GUY_X = 320;
  const HERO_X = 270;

  class RevealStage {
    constructor(game) {
      this.game = game;
      this.w = NT.Config.width;
      this.h = NT.Config.height;
      this.time = 0;
      this.foreman = new Foreman();
      this.particles = new NT.ParticleSystem(120);
      this.bulbSwing = 0;
      this.bulbVel = 0;
      this.hero = null;
      this.build();
    }

    /** Show the player's character (a save slot), or nobody (null). */
    setHero(slot) {
      this.hero = slot ? { puppet: new NT.HeroPuppet(new NT.HeroSprite(slot)), y: 0, vy: 0, state: 'waiting' } : null;
    }

    /** Drop the character in from above the screen. */
    dropHero() {
      if (!this.hero) return;
      this.hero.state = 'falling';
      this.hero.y = -40;
      this.hero.vy = 0;
      this.hero.puppet.facing = 1; // toward gary
      this.hero.puppet.play('jump', { hold: 1 }); // arms up, legs tucked
    }

    get heroLanded() {
      return !this.hero || this.hero.state === 'landed';
    }

    get guy() {
      return { x: GUY_X, y: FLOOR };
    }

    build() {
      const W = this.w, H = this.h;
      const buf = new PixelBuffer(W, H);
      buf.rect(0, 0, W, H, C('#0d0b16'));
      // editor grid
      for (let x = 0; x < W; x += 16) buf.vline(x, 0, H - 1, C('#15122a'));
      for (let y = 4; y < H; y += 16) buf.hline(0, W - 1, y, C('#15122a'));
      for (let x = 0; x < W; x += 16) for (let y = 4; y < H; y += 16) buf.set(x, y, C('#231d3e'));
      // dark vignette
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = (x - W / 2) / (W / 2), dy = (y - H * 0.55) / (H * 0.6);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > 0.75 && NT.PixelBuffer.bayer(x, y) < (d - 0.75) * 1.6) buf.set(x, y, C('#08070e'));
        }
      }
      // the unfinished floor: real tiles in the middle, placeholders at the edges
      const tile = 16;
      for (let tx = 6; tx < 34; tx++) {
        const x = tx * tile;
        const center = tx >= 12 && tx <= 27;
        const missing = tx === 9 || tx === 30;
        if (missing) continue;
        if (center) {
          buf.rect(x, FLOOR, tile, 16, C('#6b4a2e'));
          buf.rect(x, FLOOR, tile, 3, C('#4b8946'));
          buf.hline(x, x + tile - 1, FLOOR, C('#7ad070'));
          buf.set(x + 3, FLOOR + 3, C('#4b8946'));
          buf.set(x + 11, FLOOR + 3, C('#4b8946'));
          buf.rect(x, FLOOR + 16, tile, 12, C('#5a3c25'));
          for (let k = 0; k < 4; k++) buf.set(x + ((k * 5 + tx * 3) % 15), FLOOR + 7 + ((k * 7) % 18), C('#4a3020'));
        } else if (tx === 10 || tx === 11 || tx === 28 || tx === 29) {
          buf.rect(x, FLOOR, tile, tile, C('#5a5868'));
          buf.rect(x + 1, FLOOR + 1, tile - 2, tile - 2, C('#6c6a7a'));
          NT.PixelBuffer.prototype.hline.call(buf, x + 1, x + tile - 2, FLOOR + 1, C('#8a889a'));
        } else {
          for (let yy = 0; yy < tile; yy += 4) {
            for (let xx = 0; xx < tile; xx += 4) buf.rect(x + xx, FLOOR + yy, 4, 4, C(((xx + yy) / 4) % 2 ? '#120c16' : '#d02ad0'));
          }
        }
      }
      this.bg = buf.toCanvas();
      const ctx = this.bg.getContext('2d');
      // "?" on placeholder tiles
      for (const tx of [10, 11, 28, 29]) NT.Fonts.small.draw(ctx, '?', tx * tile + 8, FLOOR + 4, { color: '#a8a6b8', align: 'center' });
      // props
      this.drawCone(ctx, 178, FLOOR);
      this.drawCone(ctx, 432, FLOOR);
      this.drawBarricade(ctx, 452, FLOOR);
      this.drawSign(ctx, 206, FLOOR);
      this.drawToolbox(ctx, 372, FLOOR);
      this.drawLadder(ctx, 140, FLOOR);
      // hanging banner
      const banner = NT.Props.signBoard('coming soon(ish)', { base: '#e4b43c', ink: '#1b1420', padX: 8, padY: 4 });
      ctx.fillStyle = '#5a5060';
      ctx.fillRect(470, 0, 1, 40);
      ctx.fillRect(470 + banner.width - 1, 0, 1, 40);
      ctx.drawImage(banner, 470, 40);
      this.lightCone = this.makeLightCone();
      this.glowBulb = Lighting.glow(26, '#ffe8a0', 4);
    }

    drawCone(ctx, x, y) {
      const s = NT.Sprite.fromTemplate(`
        ....oo....
        ....oo....
        ...oooo...
        ...wwww...
        ...wwww...
        ..oooooo..
        ..oooooo..
        .wwwwwwww.
        .oooooooo.
        kkkkkkkkkk
      `, { o: '#f07a1a', w: '#f4ecd8', k: '#2a2230' }, { outline: '#1b1420' });
      ctx.drawImage(s, x - 6, y - 11);
    }

    drawBarricade(ctx, x, y) {
      const s = NT.Sprite.fromTemplate(`
        oowwoowwoowwoowwoo
        oowwoowwoowwoowwoo
        k................k
        k................k
        k................k
        kk..............kk
      `, { o: '#f07a1a', w: '#f4ecd8', k: '#5a5060' }, { outline: '#1b1420' });
      ctx.drawImage(s, x, y - 7);
    }

    drawSign(ctx, x, y) {
      const s = NT.Sprite.fromTemplate(`
        ......kk......
        .....kYYk.....
        ....kYYYYk....
        ...kYYkkYYk...
        ..kYYYkkYYYk..
        .kYYYkkkkYYYk.
        kYYYYYkkYYYYYk
        .kYYYkY.kYYYk.
        ..kYYkY.kYYk..
        ...kYYYYYYk...
        ....kYYYYk....
        .....kYYk.....
        ......kk......
        ......ww......
        ......ww......
        ......ww......
        ......ww......
        ......ww......
      `, { k: '#1b1420', Y: '#ffcc4d', w: '#8a8090' });
      ctx.drawImage(s, x - 7, y - 18);
    }

    drawToolbox(ctx, x, y) {
      const s = NT.Sprite.fromTemplate(`
        ....kkkk....
        ....k..k....
        RRRRRRRRRRRR
        RZZRRRRRRRRR
        rrrrrrrrrrrr
        RRRRRggRRRRR
        RRRRRRRRRRRR
      `, { R: '#c0392b', Z: '#e86a5a', r: '#8a2a20', g: '#c9983a', k: '#5a5060' }, { outline: '#1b1420' });
      ctx.drawImage(s, x, y - 8);
    }

    drawLadder(ctx, x, y) {
      ctx.fillStyle = '#a8744a';
      for (let k = 0; k < 44; k++) {
        ctx.fillRect(x + Math.round(k * 0.2), y - k, 1, 1);
        ctx.fillRect(x + 10 + Math.round(k * 0.2), y - k, 1, 1);
      }
      for (let k = 4; k < 44; k += 7) ctx.fillRect(x + Math.round(k * 0.2), y - k, 11, 1);
    }

    makeLightCone() {
      const W = 240, H = FLOOR - 70;
      const buf = new PixelBuffer(W, H);
      const col = C('#3a3150');
      const col2 = C('#2a2440');
      for (let y = 0; y < H; y++) {
        const t = y / H;
        const half = 10 + t * 96;
        for (let x = 0; x < W; x++) {
          const d = Math.abs(x - W / 2) / half;
          if (d > 1) continue;
          const v = (1 - d) * 0.9 + 0.1;
          if (NT.PixelBuffer.bayer(x, y) < v * (0.55 + t * 0.3)) buf.set(x, y, d < 0.6 ? col : col2);
        }
      }
      return buf.toCanvas();
    }

    update(dt) {
      this.time += dt;
      this.foreman.update(dt);
      this.particles.density = this.game.quality.particleDensity;
      this.particles.update(dt);
      // the bulb swings on its cord
      this.bulbVel += (-this.bulbSwing * 9 - this.bulbVel * 0.4) * dt;
      this.bulbSwing += this.bulbVel * dt;
      if (Math.random() < dt * 4) {
        this.particles.spawn({ x: GUY_X + rand(-70, 70), y: rand(90, 290), vx: rand(-2, 2), vy: rand(-2, 3), life: rand(3, 6), color: '#c8b88a', fade: true, wobble: 1, wobbleSpeed: 1 });
      }
      const hero = this.hero;
      if (hero) {
        hero.puppet.update(dt);
        if (hero.state === 'falling') {
          hero.vy += 900 * dt;
          hero.y += hero.vy * dt;
          if (hero.y >= FLOOR - 1) {
            hero.y = FLOOR - 1;
            hero.state = 'landed';
            hero.puppet.play('jump', { hold: 2, duration: 0.35 }); // crouch on landing, then stand
            for (let i = 0; i < 12; i++) {
              this.particles.spawn({ x: HERO_X + rand(-9, 9), y: FLOOR - 2, vx: rand(-40, 40), vy: rand(-36, -8), ay: 120, life: rand(0.4, 0.8), color: rand(0, 1) < 0.5 ? '#8a7a68' : '#5a4636', force: true });
            }
          }
        }
      }
    }

    nudgeBulb(force) {
      this.bulbVel += force;
    }

    render(ctx, ox, oy) {
      if (oy > NT.Config.height || oy + this.h < 0) return;
      ctx.drawImage(this.bg, ox, oy);
      const bx = Math.round(GUY_X + Math.sin(this.bulbSwing) * 70);
      const by = 70;
      // light cone (additive)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.lightCone, Math.round(bx - this.lightCone.width / 2 + (GUY_X - bx) * 0.2) + ox, by + oy);
      ctx.restore();
      // cord + bulb
      ctx.fillStyle = '#3a3448';
      const steps = 30;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        ctx.fillRect(Math.round(GUY_X + (bx - GUY_X) * t) + ox, Math.round(t * (by - 4)) + oy, 1, 2);
      }
      ctx.fillStyle = '#5a5060';
      ctx.fillRect(bx - 2 + ox, by - 5 + oy, 4, 3);
      ctx.fillStyle = '#fff6c8';
      ctx.fillRect(bx - 3 + ox, by - 2 + oy, 6, 5);
      ctx.fillRect(bx - 2 + ox, by + 3 + oy, 4, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 2 + ox, by - 1 + oy, 2, 2);
      Lighting.bloom(ctx, this.glowBulb, bx + ox, by + 1 + oy, 0.6);
      // floor shadow + the foreman
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(GUY_X - 22 + ox, FLOOR - 1 + oy, 44, 3);
      ctx.fillRect(GUY_X - 18 + ox, FLOOR + 2 + oy, 36, 1);
      this.foreman.draw(ctx, GUY_X + ox, FLOOR - 1 + oy);
      const hero = this.hero;
      if (hero && hero.state !== 'waiting') {
        if (hero.state === 'landed') {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
          ctx.fillRect(HERO_X - 7 + ox, FLOOR - 1 + oy, 14, 2);
        }
        hero.puppet.draw(ctx, HERO_X + ox, Math.round(hero.y) + oy);
      }
      this.particles.render(ctx, ox, oy, 0);
      // floating missing-texture cube
      const cy = Math.round(206 + Math.sin(this.time * 1.4) * 4);
      for (let yy = 0; yy < 12; yy += 3) {
        for (let xx = 0; xx < 12; xx += 3) {
          ctx.fillStyle = ((xx + yy) / 3) % 2 ? '#120c16' : '#d02ad0';
          ctx.fillRect(560 + xx + ox, cy + yy + oy, 3, 3);
        }
      }
      // mug of coffee with steam
      ctx.fillStyle = '#f4ecd8';
      ctx.fillRect(398 + ox, FLOOR - 6 + oy, 6, 6);
      ctx.fillRect(404 + ox, FLOOR - 5 + oy, 2, 3);
      ctx.fillStyle = '#5a3420';
      ctx.fillRect(399 + ox, FLOOR - 5 + oy, 4, 1);
      ctx.fillStyle = 'rgba(244, 236, 216, 0.5)';
      for (let k = 0; k < 3; k++) {
        const sy = (this.time * 6 + k * 4) % 12;
        ctx.fillRect(400 + Math.round(Math.sin(this.time * 3 + k) * 1.5) + ox, Math.round(FLOOR - 8 - sy) + oy, 1, 2);
      }
    }
  }

  NT.Foreman = Foreman;
  NT.Dialogue = Dialogue;
  NT.RevealStage = RevealStage;
})(window.NT);
