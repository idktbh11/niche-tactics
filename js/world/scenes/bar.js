/*
 * Background 1 - "the thirsty slime", a busy frontier saloon at night.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Props, Critters, Palettes: P, Utils, Lighting } = NT;
  const C = (h) => Color.toInt(h);
  const R = (s) => NT.Sprite.rows(s);
  const { rand, pick, chance, noise1, clamp } = Utils;

  const WALL_BASE = 262;   // where the back wall meets the floor
  const LANE = 302;        // walking lane (feet y)
  const COUNTER = { x: 398, w: 216, top: 250, bottom: 276 };
  const STOOL_FEET = 292;
  const TABLE = { x: 150, feet: 320 };   // poker table
  const NAP = { x: 326, feet: 340 };     // napping table
  const ELK = { x: 320, y: 102 };
  const DOOR = { x0: 10, x1: 42, top: 160, cx: 26 };
  const CLOCK = { x: 218, y: 152 };

  const LINES = {
    patrons: [
      'did you hear? another blackrift opened.',
      'rifts? in THIS economy?',
      'i heard the desert guy is still walking.',
      'who keeps hovering over the menu?',
      'i\'m just a background guy.',
      'one more round!',
      'is the music coming from the piano?',
      'they say there\'s a guy under the menu.',
      'i\'m saving up for a personality.',
    ],
    bartender: [
      'what\'ll it be?',
      'no rifts in my bar.',
      'we\'re out of everything but this.',
      '*polishes glass ominously*',
      'tab\'s getting long, partner.',
    ],
  };

  class BarScene extends NT.BackgroundScene {
    constructor(game, meta) {
      super(game, Object.assign({ label: 'the thirsty slime', seed: 4141 }, meta));
      this.ground = { kind: 'wood', top: ['#5a3a24', '#3d2418', '#4a3426', '#3a2a20'] };
      this.doorSwing = 0;
      this.doorVel = 0;
      this.elkMood = 0;
    }

    // --- static art ------------------------------------------------------------------

    build() {
      const buf = new PixelBuffer(this.w, this.h);
      this.paintRoom(buf);
      this.paintWindow(buf, 52, 62, 66, 80);
      this.paintBackBar(buf);
      this.paintPiano(buf, 38, WALL_BASE);
      this.paintElk(buf, ELK.x, ELK.y);
      this.paintClock(buf, CLOCK.x, CLOCK.y);
      this.paintPoster(buf, 150, 98);
      this.paintSconce(buf, 252, 150);
      this.paintSconce(buf, 388, 150);
      this.bg = buf.toCanvas();
      const sctx = this.bg.getContext('2d');
      sctx.drawImage(Props.signBoard('the thirsty slime', { base: '#6b3e22', ink: '#f2d58a', padX: 7, padY: 4 }), 455, 106);
      this.paintSlimeMascot(sctx, 434, 106);
      NT.Fonts.small.draw(sctx, 'wanted', 168, 101, { color: '#6b3a24', align: 'center' });
      NT.Fonts.small.draw(sctx, 'a plot', 168, 132, { color: '#6b3a24', align: 'center' });

      this.counter = this.makeCounter();
      this.stool = this.makeStool();
      this.chair = this.makeChair();
      this.pokerTable = this.makeTable(62, '#2f6b45');
      this.napTable = this.makeTable(40, null);
      this.flames = Props.candleFlames();
      this.lantern = Props.lantern('#2c2430', '#f6c867');
      this.light = new Lighting.LightLayer(this.w, this.h);
      this.glow = {
        lantern: Lighting.glow(120, '#ffb15a', 6),
        candle: Lighting.glow(38, '#ffbe6a', 4),
        sconce: Lighting.glow(56, '#ffaa55', 5),
        bar: Lighting.glow(96, '#ff9f55', 5),
        moon: Lighting.glow(70, '#6f86c8', 4),
        door: Lighting.glow(60, '#6a7ab8', 4),
        bloom: Lighting.glow(16, '#ff9a3a', 3),
      };
      this.stars = [];
      for (let i = 0; i < 18; i++) this.stars.push({ x: 56 + this.rng.int(0, 58), y: 66 + this.rng.int(0, 40), p: this.rng.range(0, 10) });
    }

    paintRoom(buf) {
      const W = this.w;
      // ceiling boards and the main beam
      buf.rect(0, 0, W, 10, C('#2a1810'));
      for (let x = 0; x < W; x += 22) buf.vline(x, 0, 9, C('#1e110b'));
      const beam = Color.ramp('#5e3a24', 2, 1, 0.07).map(C);
      buf.rect(0, 10, W, 13, beam[2]);
      buf.hline(0, W - 1, 10, beam[3]);
      buf.hline(0, W - 1, 21, beam[1]);
      buf.hline(0, W - 1, 22, beam[0]);
      for (let x = 30; x < W; x += 96) {
        buf.rect(x, 13, 3, 3, beam[0]);
        buf.set(x, 13, beam[3]);
      }
      // wall planks
      Props.plankWall(buf, 0, 23, W, 196, { base: '#7b4a2b', plankW: 14, seed: 11, rows: [30, 212] });
      // shadow under the beam
      buf.dither(0, 23, W, 4, C('#3b2214'), 0.75, true);
      buf.dither(0, 27, W, 5, C('#4a2b19'), 0.35, true);
      // chair rail
      const rail = Color.ramp('#9a6238', 2, 1, 0.08).map(C);
      buf.rect(0, 216, W, 5, rail[2]);
      buf.hline(0, W - 1, 216, rail[3]);
      buf.hline(0, W - 1, 220, rail[0]);
      // wainscot panels
      const wain = Color.ramp('#5a3520', 2, 1, 0.07).map(C);
      buf.rect(0, 221, W, WALL_BASE - 221, wain[2]);
      for (let x = 4; x < W; x += 42) {
        buf.rect(x, 225, 36, 29, wain[1]);
        buf.hline(x, x + 35, 225, wain[0]);
        buf.vline(x, 225, 253, wain[0]);
        buf.hline(x + 1, x + 35, 253, wain[3]);
        buf.vline(x + 35, 226, 253, wain[3]);
        buf.rect(x + 3, 228, 30, 23, wain[2]);
      }
      buf.rect(0, WALL_BASE - 4, W, 4, C('#2e1b10'));
      buf.hline(0, W - 1, WALL_BASE - 4, wain[3]);
      // floor
      Props.floorPlanks(buf, 0, WALL_BASE, W, this.h - WALL_BASE, { base: '#6b4128', boardH: 6, seed: 21 });
      // rug under the poker table
      const rug = Color.ramp('#8a2f34', 2, 1, 0.08).map(C);
      const rx = 104, ry = 308, rw = 152, rh = 26;
      buf.rect(rx, ry, rw, rh, rug[2]);
      buf.rect(rx + 3, ry + 2, rw - 6, rh - 4, rug[1]);
      buf.rect(rx + 6, ry + 4, rw - 12, rh - 8, rug[2]);
      for (let x = rx + 10; x < rx + rw - 10; x += 12) {
        buf.set(x, ry + rh / 2, C('#e3b35a'));
        buf.set(x + 1, ry + rh / 2 - 1, C('#e3b35a'));
        buf.set(x + 1, ry + rh / 2 + 1, C('#e3b35a'));
        buf.set(x + 2, ry + rh / 2, C('#e3b35a'));
      }
      for (let x = rx; x < rx + rw; x += 2) {
        buf.set(x, ry - 1, rug[0]);
        buf.set(x + 1, ry + rh, rug[0]);
      }
      // doorway in the back wall: the night street outside
      const d = DOOR;
      buf.gradientV(d.x0, d.top, d.x1 - d.x0, WALL_BASE - d.top, ['#151634', '#20234a', '#2c2a52', '#3a3058'].map(C));
      buf.rect(d.x0, WALL_BASE - 14, d.x1 - d.x0, 14, C('#2a2236'));
      buf.dither(d.x0, WALL_BASE - 16, d.x1 - d.x0, 3, C('#2a2236'), 0.5);
      buf.rect(d.x0 + 4, WALL_BASE - 26, 2, 12, C('#3a2a2a'));
      buf.rect(d.x0 + 24, WALL_BASE - 26, 2, 12, C('#3a2a2a'));
      buf.rect(d.x0 + 2, WALL_BASE - 25, 26, 2, C('#4a3630'));
      for (let i = 0; i < 6; i++) buf.set(d.x0 + 3 + i * 6, d.top + 6 + (i * 7) % 20, C('#cfd2f0'));
      const post = Color.ramp('#6b4128', 2, 1, 0.08).map(C);
      for (const px of [d.x0 - 4, d.x1]) {
        buf.rect(px, d.top - 4, 4, WALL_BASE - d.top + 4, post[2]);
        buf.vline(px, d.top - 4, WALL_BASE - 1, post[3]);
        buf.vline(px + 3, d.top - 4, WALL_BASE - 1, post[0]);
      }
      buf.rect(d.x0 - 6, d.top - 8, d.x1 - d.x0 + 12, 5, post[2]);
      buf.hline(d.x0 - 6, d.x1 + 5, d.top - 8, post[3]);
      buf.hline(d.x0 - 6, d.x1 + 5, d.top - 4, post[0]);
      // horseshoe for luck
      const shoe = C('#9aa4b4');
      const hx = Math.floor((d.x0 + d.x1) / 2) - 4;
      buf.line(hx, d.top - 20, hx, d.top - 14, shoe);
      buf.line(hx + 8, d.top - 20, hx + 8, d.top - 14, shoe);
      buf.hline(hx + 1, hx + 7, d.top - 13, shoe);
      buf.set(hx, d.top - 21, C('#5a6170'));
      buf.set(hx + 8, d.top - 21, C('#5a6170'));
    }

    paintWindow(buf, x, y, w, h) {
      const frame = Color.ramp('#8a5a36', 2, 1, 0.08).map(C);
      // night sky (dithered bands)
      buf.gradientV(x + 3, y + 3, w - 6, h - 6, ['#141634', '#24264f', '#3a3263', '#5a3c6a'].map(C));
      // moon
      buf.ellipse(x + w - 18, y + 16, 7, 7, C('#f4ecd0'));
      buf.ellipse(x + w - 15, y + 14, 6, 6, C('#24264f'));
      // distant mesas + cactus silhouettes
      const sil = C('#1a1530');
      buf.poly([[x + 3, y + h - 3], [x + 3, y + h - 20], [x + 14, y + h - 22], [x + 22, y + h - 19], [x + 30, y + h - 26], [x + 44, y + h - 26], [x + 48, y + h - 18], [x + w - 3, y + h - 16], [x + w - 3, y + h - 3]], sil);
      buf.rect(x + 52, y + h - 30, 3, 14, sil);
      buf.rect(x + 49, y + h - 26, 2, 5, sil);
      buf.rect(x + 49, y + h - 22, 4, 2, sil);
      buf.rect(x + 56, y + h - 28, 2, 6, sil);
      buf.rect(x + 54, y + h - 23, 4, 2, sil);
      // frame + mullions
      buf.rect(x, y, w, 3, frame[2]);
      buf.rect(x, y + h - 3, w, 3, frame[1]);
      buf.rect(x, y, 3, h, frame[2]);
      buf.rect(x + w - 3, y, 3, h, frame[1]);
      buf.rect(x + Math.floor(w / 2) - 1, y, 2, h, frame[2]);
      buf.rect(x, y + Math.floor(h / 2) - 1, w, 2, frame[2]);
      buf.hline(x, x + w - 1, y, frame[3]);
      // sill
      buf.rect(x - 4, y + h, w + 8, 4, frame[2]);
      buf.hline(x - 4, x + w + 3, y + h, frame[3]);
      buf.hline(x - 4, x + w + 3, y + h + 3, frame[0]);
      // curtains
      const cur = Color.ramp('#8e2b33', 2, 1, 0.09).map(C);
      const curtain = (cx, dir) => {
        for (let yy = y - 6; yy < y + h + 8; yy++) {
          const t = (yy - (y - 6)) / (h + 14);
          const width = Math.round(9 + Math.sin(t * Math.PI) * -3 + (t > 0.7 ? (t - 0.7) * 20 : 0));
          for (let k = 0; k < width; k++) {
            const xx = dir > 0 ? cx + k : cx - k;
            const fold = (k + Math.floor(t * 3)) % 4;
            buf.set(xx, yy, fold === 0 ? cur[1] : fold === 3 ? cur[3] : cur[2]);
          }
        }
        // tie-back
        buf.rect(dir > 0 ? cx : cx - 8, y + Math.floor(h * 0.62), 9, 2, C('#e3b35a'));
      };
      curtain(x - 6, 1);
      curtain(x + w + 5, -1);
      // rod
      buf.rect(x - 10, y - 8, w + 20, 2, C('#c9983a'));
      buf.set(x - 11, y - 8, C('#e4b43c'));
      buf.set(x + w + 10, y - 8, C('#e4b43c'));
    }

    paintBackBar(buf) {
      const x0 = COUNTER.x + 6, x1 = COUNTER.x + COUNTER.w - 4;
      const wood = Color.ramp('#5e3a24', 2, 1, 0.08).map(C);
      // cabinet behind the bartender
      buf.rect(x0, 214, x1 - x0, 36, wood[2]);
      buf.hline(x0, x1 - 1, 214, wood[3]);
      buf.rect(x0, 216, x1 - x0, 3, wood[1]);
      for (let x = x0 + 4; x < x1 - 20; x += 24) {
        buf.rect(x, 222, 20, 10, wood[1]);
        buf.rect(x + 1, 223, 18, 8, wood[2]);
        buf.rect(x + 8, 226, 4, 1, C('#c9983a'));
      }
      // mirror with brass frame
      const mx = 446, my = 140, mw = 128, mh = 72;
      buf.rect(mx - 4, my - 4, mw + 8, mh + 8, C('#a67a2e'));
      buf.rect(mx - 3, my - 3, mw + 6, mh + 6, C('#e4b43c'));
      buf.rect(mx - 2, my - 2, mw + 4, mh + 4, C('#7a5420'));
      buf.gradientV(mx, my, mw, mh, ['#3a4258', '#2c3246', '#3a3a50', '#4a4458'].map(C));
      for (let k = 0; k < 3; k++) {
        const gx = mx + 18 + k * 40;
        buf.line(gx, my + 6, gx + 18, my + 30, C('#5a6680'));
        buf.line(gx + 3, my + 6, gx + 21, my + 30, C('#4a5470'));
      }
      // reflected lantern blobs
      buf.ellipse(mx + 30, my + 20, 3, 3, C('#a8865a'));
      buf.ellipse(mx + 98, my + 24, 2, 2, C('#8a7058'));
      // side shelves with bottles
      const shelf = (sx, sw) => {
        for (const sy of [160, 186, 212]) {
          buf.rect(sx, sy, sw, 3, wood[2]);
          buf.hline(sx, sx + sw - 1, sy, wood[3]);
          buf.hline(sx, sx + sw - 1, sy + 2, wood[0]);
        }
      };
      shelf(x0, 36);
      shelf(x1 - 34, 34);
      // bottles
      const rng = new Utils.Random(77);
      const colors = ['#2f6b3a', '#7a2f2a', '#8a5a26', '#3a4a7a', '#6a3a6a', '#2f5a5a', '#9a7a2a', '#c0c8d0'];
      const shapes = Object.keys(Props.BOTTLE_SHAPES).filter((s) => s !== 'potion');
      const placeRow = (sx, sw, sy) => {
        let x = sx + 2;
        while (x < sx + sw - 5) {
          const bb = Props.bottleBuffer(rng.pick(shapes), rng.pick(colors), rng.pick(['#e6dbc1', '#d9a54a', '#f2f2f2']));
          buf.blit(bb, x, sy - bb.h);
          x += bb.w + rng.int(1, 2);
        }
      };
      for (const sy of [160, 186, 212]) {
        placeRow(x0, 36, sy);
        placeRow(x1 - 34, 34, sy);
      }
      placeRow(mx + 4, mw - 8, 214);
    }

    paintPiano(buf, x, base) {
      const w = 64, h = 50;
      const top = base - h;
      const wood = Color.ramp('#3d2418', 2, 2, 0.07).map(C);
      buf.rect(x, top, w, h, wood[2]);
      buf.rect(x - 2, top - 3, w + 4, 4, wood[3]);
      buf.hline(x - 2, x + w + 1, top - 3, wood[4]);
      // upper panel with carving
      buf.rect(x + 4, top + 3, w - 8, 18, wood[1]);
      buf.rect(x + 6, top + 5, w - 12, 14, wood[2]);
      for (let k = 0; k < 3; k++) buf.ellipse(x + 16 + k * 16, top + 12, 4, 3, wood[3]);
      // music sheet
      buf.rect(x + 22, top + 6, 20, 13, C('#efe6cf'));
      for (let l = 0; l < 4; l++) buf.hline(x + 24, x + 39, top + 8 + l * 3, C('#8a7a6a'));
      buf.set(x + 27, top + 9, C('#1b1420'));
      buf.set(x + 33, top + 12, C('#1b1420'));
      buf.set(x + 36, top + 7, C('#1b1420'));
      // keybed
      buf.rect(x - 1, top + 23, w + 2, 3, wood[3]);
      buf.rect(x + 1, top + 26, w - 2, 5, C('#efe9dc'));
      for (let k = x + 2; k < x + w - 2; k += 3) buf.vline(k, top + 26, top + 30, C('#b8b0a0'));
      for (let k = x + 3; k < x + w - 3; k += 6) buf.rect(k, top + 26, 2, 3, C('#1b1420'));
      buf.rect(x, top + 31, w, 2, wood[0]);
      // lower panel + legs
      buf.rect(x + 3, top + 34, w - 6, 12, wood[1]);
      buf.rect(x + 5, top + 36, w - 10, 8, wood[2]);
      buf.rect(x + 2, base - 4, 4, 4, wood[0]);
      buf.rect(x + w - 6, base - 4, 4, 4, wood[0]);
      // candelabra + tip jar on top
      buf.rect(x + 8, top - 8, 2, 5, C('#c9983a'));
      buf.rect(x + 5, top - 4, 8, 1, C('#c9983a'));
      buf.rect(x + 5, top - 7, 1, 3, C('#efe6cf'));
      buf.rect(x + 12, top - 7, 1, 3, C('#efe6cf'));
      buf.rect(x + 8, top - 10, 2, 2, C('#efe6cf'));
      buf.rect(x + 48, top - 9, 7, 6, C('#a8c8d0'));
      buf.rect(x + 49, top - 6, 5, 3, C('#d9b45a'));
      buf.hline(x + 48, x + 54, top - 9, C('#d8eef2'));
      this.pianoCandles = [[x + 5, top - 10], [x + 12, top - 10], [x + 8, top - 13]];
    }

    paintElk(buf, cx, cy) {
      const wood = Color.ramp('#6b4128', 2, 1, 0.08).map(C);
      const fur = Color.ramp('#7a5236', 2, 2, 0.08).map(C);
      const bone = Color.ramp('#d8c8a0', 2, 1, 0.08).map(C);
      // plaque
      buf.poly([[cx - 12, cy + 8], [cx + 12, cy + 8], [cx + 14, cy + 30], [cx, cy + 38], [cx - 14, cy + 30]], wood[2]);
      buf.poly([[cx - 10, cy + 10], [cx + 10, cy + 10], [cx + 11, cy + 28], [cx, cy + 35], [cx - 11, cy + 28]], wood[3]);
      // antlers
      const antler = (dir) => {
        const ax = cx + dir * 7;
        buf.limb(ax, cy + 6, ax + dir * 10, cy - 4, 2, [bone[2], bone[1]]);
        buf.limb(ax + dir * 10, cy - 4, ax + dir * 24, cy - 6, 2, [bone[2], bone[1]]);
        buf.limb(ax + dir * 8, cy - 2, ax + dir * 9, cy - 12, 2, [bone[3], bone[2]]);
        buf.limb(ax + dir * 15, cy - 5, ax + dir * 17, cy - 14, 2, [bone[3], bone[2]]);
        buf.limb(ax + dir * 21, cy - 6, ax + dir * 25, cy - 13, 2, [bone[3], bone[2]]);
        buf.limb(ax + dir * 24, cy - 6, ax + dir * 29, cy - 2, 2, [bone[2], bone[1]]);
      };
      antler(-1);
      antler(1);
      // head
      buf.ellipse(cx, cy + 12, 9, 9, fur[2]);
      buf.ellipse(cx, cy + 23, 6, 8, fur[2]);
      buf.ellipse(cx, cy + 29, 5, 4, fur[3]);
      buf.ellipse(cx - 3, cy + 10, 3, 3, fur[3]);
      buf.rect(cx - 2, cy + 30, 2, 2, fur[0]);
      buf.rect(cx + 1, cy + 30, 2, 2, fur[0]);
      // ears
      buf.poly([[cx - 9, cy + 6], [cx - 17, cy + 3], [cx - 10, cy + 11]], fur[1]);
      buf.poly([[cx + 9, cy + 6], [cx + 17, cy + 3], [cx + 10, cy + 11]], fur[1]);
      // eye sockets (pupils are drawn live so they can follow the cursor)
      buf.rect(cx - 6, cy + 12, 4, 4, C('#f4ecd8'));
      buf.rect(cx + 3, cy + 12, 4, 4, C('#f4ecd8'));
      buf.hline(cx - 6, cx - 3, cy + 11, fur[0]);
      buf.hline(cx + 3, cx + 6, cy + 11, fur[0]);
      // tiny bow tie (he dressed up for the menu)
      buf.poly([[cx - 5, cy + 36], [cx, cy + 38], [cx - 5, cy + 40]], C('#a9392f'));
      buf.poly([[cx + 5, cy + 36], [cx, cy + 38], [cx + 5, cy + 40]], C('#a9392f'));
      buf.rect(cx - 1, cy + 37, 2, 2, C('#6e2a33'));
    }

    paintClock(buf, x, y) {
      const wood = Color.ramp('#5e3a24', 2, 1, 0.08).map(C);
      buf.rect(x, y, 20, 52, wood[2]);
      buf.rect(x - 1, y - 2, 22, 3, wood[3]);
      buf.rect(x + 2, y + 18, 16, 30, wood[1]);
      buf.rect(x + 3, y + 19, 14, 28, C('#2a1a12'));
      buf.ellipse(x + 10, y + 9, 7, 7, C('#efe6cf'));
      buf.ellipse(x + 10, y + 9, 5.5, 5.5, C('#f8f2e2'));
      buf.set(x + 10, y + 3, C('#1b1420'));
      buf.set(x + 16, y + 9, C('#1b1420'));
      buf.set(x + 10, y + 15, C('#1b1420'));
      buf.set(x + 4, y + 9, C('#1b1420'));
      buf.rect(x + 2, y + 50, 16, 2, wood[0]);
    }

    paintPoster(buf, x, y) {
      buf.rect(x, y, 36, 44, C('#e6d3a8'));
      buf.rect(x + 1, y + 1, 34, 42, C('#efe0bc'));
      buf.dither(x, y + 30, 36, 14, C('#d8c090'), 0.3, true);
      buf.set(x + 17, y + 1, C('#6b6b78'));
      // sketch of a suspicious face
      buf.ellipse(x + 18, y + 22, 6, 7, C('#d8b88a'));
      buf.rect(x + 13, y + 15, 11, 3, C('#5a3a24'));
      buf.set(x + 15, y + 21, C('#3a2a20'));
      buf.set(x + 21, y + 21, C('#3a2a20'));
      buf.hline(x + 15, x + 21, y + 25, C('#5a3a24'));
      buf.hline(x + 14, x + 22, y + 24, C('#5a3a24'));
    }

    paintSconce(buf, x, y) {
      buf.rect(x - 1, y, 3, 8, C('#c9983a'));
      buf.rect(x - 3, y + 6, 7, 2, C('#a67a2e'));
      buf.rect(x - 1, y - 5, 3, 5, C('#efe6cf'));
    }

    paintSlimeMascot(ctx, x, y) {
      const s = NT.Sprite.fromTemplate(`
        ....gggg....
        ..ggGGGGgg..
        .gGGZZGGGGg.
        gGGZGGGGGGGg
        gGGEGGGEGGGg
        gGGGGmmGGGGg
        gGGGGrrGGGGg
        .gggggggggg.
      `, { g: '#2f7a3a', G: '#5fbf5a', Z: '#b8f0a0', E: '#1b1420', m: '#1b1420', r: '#e0607a' }, { outline: '#14301a' });
      ctx.drawImage(s, x, y);
    }

    makeCounter() {
      const w = COUNTER.w, h = COUNTER.bottom - COUNTER.top + 2;
      const buf = new PixelBuffer(w, h);
      const top = Color.ramp('#9a6238', 2, 2, 0.08).map(C);
      const face = Color.ramp('#6b3e22', 2, 1, 0.08).map(C);
      buf.rect(0, 0, w, 5, top[3]);
      buf.hline(0, w - 1, 0, top[4]);
      buf.hline(0, w - 1, 4, top[1]);
      buf.rect(2, 5, w - 4, h - 7, face[2]);
      for (let x = 6; x < w - 24; x += 26) {
        buf.rect(x, 9, 22, h - 16, face[1]);
        buf.rect(x + 2, 11, 18, h - 20, face[2]);
        buf.hline(x + 2, x + 19, 11, face[0]);
      }
      // brass foot rail
      buf.rect(2, h - 7, w - 4, 2, C('#c9983a'));
      buf.hline(2, w - 3, h - 7, C('#ecc35a'));
      buf.rect(0, h - 3, w, 3, face[0]);
      // beer taps
      for (const tx of [w - 34, w - 26]) {
        buf.rect(tx, -0, 3, 1, C('#c9983a'));
      }
      buf.outline((n) => Color.darkenInt(n, 0.4));
      const canvas = buf.toCanvas();
      // taps + register drawn on top as small sprites
      const ctx = canvas.getContext('2d');
      return { canvas, ctx };
    }

    makeStool() {
      return NT.Sprite.fromTemplate(`
        .aAAAAAAa.
        aaaaaaaaaa
        ..w....w..
        ..w....w..
        ..wwwwww..
        ..w....w..
        ..w....w..
        ..w....w..
        .ww....ww.
      `, { a: '#5a2a26', A: '#8a3a34', w: '#5e3a24' }, { outline: '#24140c' });
    }

    makeChair() {
      return NT.Sprite.fromTemplate(`
        w.......
        w.......
        w.......
        w.......
        w.......
        wAAAAAAa
        waaaaaaa
        w.w...w.
        w.w...w.
        w.w...w.
      `, { w: '#5e3a24', A: '#8a5a36', a: '#5e3a24' }, { outline: '#24140c' });
    }

    makeTable(width, felt) {
      const h = 16;
      const buf = new PixelBuffer(width, h);
      const wood = Color.ramp('#6b4128', 2, 1, 0.08).map(C);
      if (felt) {
        const f = Color.ramp(felt, 1, 1, 0.08).map(C);
        buf.rect(1, 0, width - 2, 2, f[1]);
        buf.hline(2, width - 3, 0, f[2]);
      } else {
        buf.rect(1, 0, width - 2, 2, wood[3]);
      }
      buf.rect(0, 2, width, 3, wood[2]);
      buf.hline(0, width - 1, 4, wood[0]);
      const cx = Math.floor(width / 2);
      buf.rect(cx - 2, 5, 4, h - 8, wood[1]);
      buf.rect(cx - 8, h - 3, 16, 3, wood[1]);
      buf.hline(cx - 8, cx + 7, h - 3, wood[3]);
      buf.outline((n) => Color.darkenInt(n, 0.4));
      return buf.toCanvas();
    }

    // --- actors & scripts -----------------------------------------------------------

    setup() {
      const S = P.skin, Hc = P.hair, Cl = P.cloth, L = P.leather;
      const counterTop = COUNTER.top;

      // depth-sorted props
      this.sprite(this.counter.canvas, COUNTER.x, counterTop, 276);
      this.drawable(277, (ctx, ox, oy) => this.drawCounterTop(ctx, ox, oy));
      const stoolXs = [432, 474, 546, 588];
      for (const sx of stoolXs) this.sprite(this.stool, sx - 5, STOOL_FEET - 9, STOOL_FEET - 1);
      this.sprite(this.pokerTable, TABLE.x - 31, TABLE.feet - 15, TABLE.feet - 2);
      this.sprite(this.napTable, NAP.x - 6, NAP.feet - 15, NAP.feet - 2);
      this.sprite(Props.barrel('#7a4a2c'), 612, LANE - 17, LANE - 6);
      this.sprite(Props.barrel('#6b4128', 1), 622, LANE - 33, LANE - 7);
      this.drawable(LANE + 40, (ctx, ox, oy) => this.drawSpittoon(ctx, 388 + ox, 312 + oy));
      // doors sort with actors so people outside are hidden behind them
      this.drawable(WALL_BASE + 3, (ctx, ox, oy) => this.drawDoors(ctx, ox, oy));

      // bartender
      this.bartender = this.character({
        build: 'stout', skin: S.fair, hair: Hc.black, hairStyle: 'bald', facial: 'bigmustache', facialColor: Hc.black,
        brows: true, top: Cl.white, top2: Cl.maroon, topStyle: 'vest', bottom: Cl.black, shoes: L.black,
      }, { x: 528, y: WALL_BASE, idleAnim: 'wipe', anim: 'wipe', speed: 16 });
      this.hotspot(this.bartender, () => this.bartender.say(pick(['we don\'t serve cursors here.', 'no clicking the staff.', 'menu\'s up there, partner.']), 2.4));

      // pianist (faces the piano)
      this.pianist = this.character({
        build: 'tall', skin: S.brown, hair: Hc.black, hairStyle: 'short', hat: 'bowler', hatColor: Cl.black,
        top: Cl.white, top2: Cl.black, topStyle: 'vest', bottom: Cl.black, shoes: L.black, facial: 'mustache',
      }, { x: 116, y: WALL_BASE + 8, facing: -1, anim: 'piano', idleAnim: 'piano', z: WALL_BASE + 8 });
      this.sprite(NT.Sprite.flip(this.chair), 112, WALL_BASE - 2, WALL_BASE + 7);
      this.hotspot(this.pianist, () => this.pianist.say(pick(['requests? no.', 'the music isn\'t coming from me.', '\u266a la la la \u266a']), 2.4));

      // poker table
      this.cardA = this.character({
        skin: S.tan, hair: Hc.brown, hairStyle: 'short', hat: 'cowboy', hatColor: L.tan, hatBand: L.dark,
        facial: 'stubble', top: Cl.red, topStyle: 'shirt', bottom: Cl.denim, shoes: L.brown, scarf: Cl.navy,
      }, { x: TABLE.x - 36, y: TABLE.feet, anim: 'cards', idleAnim: 'cards', facing: 1 });
      this.sprite(this.chair, TABLE.x - 44, TABLE.feet - 9, TABLE.feet - 1);
      this.cardB = this.character({
        build: 'stout', skin: S.olive, hair: Hc.gray, hairStyle: 'short', hat: 'cowboy', hatColor: Cl.black, hatBand: P.metal.brass,
        facial: 'beard', facialColor: Hc.gray, top: Cl.tan, topStyle: 'vest', top2: L.brown, bottom: Cl.brown, shoes: L.dark,
      }, { x: TABLE.x + 36, y: TABLE.feet, anim: 'cards', idleAnim: 'cards', facing: -1 });
      this.sprite(NT.Sprite.flip(this.chair), TABLE.x + 37, TABLE.feet - 9, TABLE.feet - 1);
      this.cardC = this.character({
        skin: S.pale, hair: Hc.ginger, hairStyle: 'ponytail', top: Cl.green, topStyle: 'dress', bottom: Cl.forest, shoes: L.brown, blush: true,
      }, { x: TABLE.x + 2, y: TABLE.feet - 6, anim: 'cards', idleAnim: 'cards', facing: 1, z: TABLE.feet - 6 });

      // bar patrons on stools
      this.patronA = this.character({
        skin: S.dark, hair: Hc.black, hairStyle: 'curly', top: Cl.purple, topStyle: 'coat', bottom: Cl.black, shoes: L.black,
      }, { x: 474, y: STOOL_FEET, anim: 'stool', idleAnim: 'stool', facing: 1 });
      this.patronB = this.character({
        skin: S.fair, hair: Hc.blonde, hairStyle: 'messy', hat: 'cowboy', hatColor: L.brown, hatBand: Cl.red, facial: 'mustache',
        top: Cl.blue, topStyle: 'shirt', bottom: Cl.denim, shoes: L.tan, scarf: Cl.red,
      }, { x: 546, y: STOOL_FEET, anim: 'stoolDrink', idleAnim: 'stool', facing: -1 });

      // the napper
      this.napper = this.character({
        build: 'stout', skin: S.pale, hair: Hc.chestnut, hairStyle: 'messy', facial: 'stubble', top: Cl.mustard, topStyle: 'shirt',
        bottom: Cl.brown, shoes: L.brown,
      }, { x: NAP.x - 2, y: NAP.feet, anim: 'sleepTable', idleAnim: 'sleepTable', facing: 1, z: NAP.feet - 3 });
      this.sprite(this.chair, NAP.x - 12, NAP.feet - 9, NAP.feet - 4);
      this.hotspot(this.napper, () => this.napper.say(pick(['five more minutes...', 'zzz... is it out yet... zzz', 'mmf.']), 2.2));

      // dog
      this.dog = this.critter(Critters.dog('#a8703c'), { x: 196, y: LANE + 44, anim: 'sleep', fps: 1 });
      this.hotspot(this.dog, () => {
        this.dog.play('sit');
        this.sfx('pop');
        this.say(this.dog, pick(['woof?', '*thumps tail*', 'arf.']), 1.6);
        this.scripts.start(function* () { yield 2.5; this.dog.play('sleep', 1); }.call(this));
      });

      // elk interaction
      this.hotspot({ x: ELK.x - 16, y: ELK.y, w: 32, h: 40 }, () => {
        this.elkMood = 1.2;
        this.sfx('boop');
        this.say({ x: ELK.x, y: ELK.y + 8, headroom: 0 }, pick(['don\'t.', 'i\'m not part of the menu.', 'my eyes are up here.', '...']), 1.8);
      });
      this.hotspot({ x: CLOCK.x, y: CLOCK.y, w: 20, h: 52 }, () => {
        this.sfx('ding');
        this.say({ x: CLOCK.x + 10, y: CLOCK.y + 6, headroom: 0 }, 'it\'s menu o\'clock.', 1.8);
      });
      this.hotspot({ x: 150, y: 98, w: 36, h: 44 }, () => {
        this.say({ x: 168, y: 104, headroom: 0 }, 'wanted: a plot. reward: tbd.', 2.4);
      });

      this.startRoutines();
    }

    startRoutines() {
      const scene = this;
      // background chatter at the bar
      this.routine(function* () {
        yield 3;
        for (;;) {
          yield rand(5, 9);
          const who = pick([scene.patronA, scene.patronB, scene.cardC, scene.cardB]);
          if (!scene.busy) who.say(pick(LINES.patrons), 3);
        }
      });
      // patron B drinks every so often
      this.routine(function* () {
        for (;;) {
          scene.patronB.play('stool');
          yield rand(3, 7);
          if (scene.busy) continue;
          scene.patronB.play('stoolDrink', { restart: true });
          yield 2;
          scene.patronB.play('stool');
        }
      });
      // bartender idles: wipe, look around, mutter
      this.routine(function* () {
        for (;;) {
          yield rand(5, 10);
          if (scene.busy) continue;
          scene.bartender.walkTo(pick([470, 500, 540, 560]), { speed: 14 });
          yield () => scene.bartender.arrived;
          scene.bartender.facing = pick([1, -1]);
          if (chance(0.4)) scene.bartender.say(pick(LINES.bartender), 2.6);
        }
      });
      // napper snores
      this.routine(function* () {
        for (;;) {
          yield 1.4;
          if (scene.napper.anim === 'sleepTable') {
            scene.particles.spawn({ x: scene.napper.x + 10, y: NAP.feet - 30, vx: 4, vy: -7, life: 2.2, text: 'z', textColor: '#e6dbc1', force: true });
          }
        }
      });
      // patrons walk in and out
      this.routine(function* () {
        yield 6;
        for (;;) {
          yield* scene.visitor();
          yield rand(10, 18);
        }
      });
      // the joke director
      this.director([this.eventDrinkSlide, this.eventSleeve, this.eventNapper, this.eventDoorSmack, this.eventStareContest], 9, 16);
    }

    /** Someone comes in through the doors, hangs around, and leaves. */
    *visitor() {
      const app = NT.Characters.randomAppearance(null, { hat: chance(0.6) ? 'cowboy' : null });
      const v = this.character(app, { x: DOOR.cx, y: WALL_BASE - 1, speed: 18 });
      v.walkTo(DOOR.cx + 30, { y: LANE });
      yield () => v.arrived;
      v.walkTo(rand(250, 380));
      yield () => v.arrived;
      if (chance(0.6)) v.say(pick(['howdy.', 'nice menu.', 'is this place on the map?', 'evenin\'.']), 2.2);
      yield rand(2.5, 4.5);
      yield* this.leave(v);
    }

    *leave(v) {
      v.walkTo(DOOR.cx + 30);
      yield () => v.arrived;
      v.walkTo(DOOR.cx, { y: WALL_BASE - 1 });
      yield () => v.arrived;
      this.removeActor(v);
    }

    *eventDrinkSlide() {
      const s = this;
      s.busy = true;
      s.bartender.walkTo(560, { speed: 20 });
      yield () => s.bartender.arrived;
      s.bartender.facing = -1;
      s.bartender.say('one sarsaparilla, comin\' up!', 2);
      yield 1.2;
      s.bartender.play('slide', { restart: true, once: true });
      s.sfx('clink');
      s.slidingMug = { x: 548, y: COUNTER.top - 4, vx: -150 };
      s.patronA.facing = 1;
      yield () => s.slidingMug.x < 486;
      s.patronA.play('point');
      s.patronA.say('i got it-', 1.2);
      yield () => s.slidingMug.x < COUNTER.x - 2;
      // off the end of the counter
      s.slidingMug.vy = -30;
      s.slidingMug.falling = true;
      yield () => s.slidingMug.y > LANE + 6;
      s.sfx('crash');
      for (let i = 0; i < 10; i++) {
        s.particles.spawn({ x: s.slidingMug.x, y: LANE + 4, vx: rand(-40, 40), vy: rand(-60, -20), ay: 180, life: 0.8, color: pick(['#d9962e', '#f4efe0', '#bfd8de']), floor: LANE + 6, bounce: 0.3, force: true });
      }
      s.slidingMug = null;
      s.patronA.play('stool');
      s.patronA.facing = -1;
      yield 0.8;
      s.patronA.say('...i did not get it.', 2);
      yield 2;
      s.bartender.say('that one\'s on your tab.', 2.2);
      s.bartender.play('wipe');
      yield 2.4;
      s.busy = false;
    }

    *eventSleeve() {
      const s = this;
      s.busy = true;
      s.particles.spawn({ x: s.cardA.x + 6, y: TABLE.feet - 16, vx: 18, vy: -10, ay: 120, life: 1.1, sprite: s.cardSprite(), floor: TABLE.feet + 2, force: true });
      s.sfx('pop');
      yield 0.9;
      s.cardB.play('idle');
      s.cardC.play('idle');
      s.say(s.cardB, '!', 1.2);
      s.say(s.cardC, '!', 1.2);
      yield 1.3;
      s.cardA.say('...that\'s not mine.', 2);
      yield 2.2;
      s.cardB.play('slam', { restart: true, once: true });
      yield 0.45;
      s.sfx('thud');
      s.game.camera.shake(0.25);
      s.cardB.say('CHEATER!', 1.5);
      yield 1.8;
      s.cardA.say('ace of spades? never heard of it.', 2.4);
      yield 2.6;
      s.cardB.play('cards');
      s.cardC.play('cards');
      s.busy = false;
    }

    *eventNapper() {
      const s = this;
      s.busy = true;
      s.napper.play('idle');
      s.napper.y = NAP.feet;
      s.sfx('alert');
      s.napper.say('huh?! is the game out yet?', 2.4);
      yield 2.6;
      s.bartender.say('no.', 1.4);
      yield 1.6;
      s.napper.say('...wake me when it\'s out.', 2.2);
      yield 2.4;
      s.napper.play('sleepTable');
      s.busy = false;
    }

    *eventDoorSmack() {
      const s = this;
      s.busy = true;
      const a = s.character(NT.Characters.randomAppearance(null, { hat: 'cowboy' }), { x: DOOR.cx, y: WALL_BASE - 1, speed: 24 });
      a.walkTo(DOOR.cx + 34, { y: LANE });
      yield () => a.arrived;
      a.walkTo(90);
      const b = s.character(NT.Characters.randomAppearance(null), { x: DOOR.cx, y: WALL_BASE + 6, speed: 12 });
      b.visible = false;
      yield 0.25;
      // the doors swing back hard just as the second guy steps in
      s.doorVel = -14;
      b.visible = true;
      s.sfx('thud');
      b.play('jump', { restart: true, once: true });
      for (let i = 0; i < 5; i++) s.particles.spawn({ x: b.x + 2, y: WALL_BASE - 28, vx: rand(-20, 20), vy: rand(-30, -10), life: 0.7, color: '#ffd166', force: true });
      b.say('ow.', 1.4);
      yield 1.6;
      b.play('idle');
      b.walkTo(DOOR.cx + 22, { y: LANE });
      a.facing = -1;
      a.say('sorry, those doors are aggressive.', 2.4);
      yield 2.6;
      a.walkTo(380);
      b.walkTo(300);
      yield () => a.arrived && b.arrived;
      yield 3;
      const exitA = s.scripts.start(s.leave(a));
      yield 0.8;
      const exitB = s.scripts.start(s.leave(b));
      yield () => exitA.done && exitB.done;
      s.busy = false;
    }

    *eventStareContest() {
      const s = this;
      s.busy = true;
      s.patronA.facing = 1;
      s.patronB.facing = -1;
      s.patronB.play('stool');
      s.patronA.say('staring contest. go.', 1.8);
      yield 2;
      s.patronA.canBlink = false;
      s.patronB.canBlink = false;
      yield 3.2;
      s.patronB.blinking = 0.3;
      s.patronB.say('my eyes!', 1.4);
      yield 1.2;
      s.patronA.say('HA. undefeated.', 2);
      yield 2.4;
      s.patronA.canBlink = true;
      s.patronB.canBlink = true;
      s.patronA.facing = -1;
      s.busy = false;
    }

    cardSprite() {
      if (!this._card) {
        this._card = NT.Sprite.fromTemplate(`
          WWW
          WkW
          WWW
          WWW
        `, { W: '#f4efe0', k: '#1b1420' }, { outline: '#8a8070' });
      }
      return this._card;
    }

    // --- per-frame -----------------------------------------------------------------------

    tick(dt) {
      // swinging doors: spring toward closed, pushed by anyone in the doorway
      let push = 0;
      for (const a of this.actors) {
        if (!a.visible || a.target === null || a.target === undefined) continue;
        const d = Math.hypot(a.x - DOOR.cx, (a.y - WALL_BASE) * 1.4);
        if (d < 24) push = Math.max(push, 1 - d / 24);
      }
      const target = push * 0.95;
      this.doorVel += ((target - this.doorSwing) * 60 - this.doorVel * 6) * dt;
      this.doorSwing = clamp(this.doorSwing + this.doorVel * dt, -1, 1);
      if (this.elkMood > 0) this.elkMood -= dt;
      if (this.slidingMug) {
        const m = this.slidingMug;
        m.x += m.vx * dt;
        if (m.falling) {
          m.vy += 300 * dt;
          m.y += m.vy * dt;
        }
      }
      // floating music notes from the piano
      if (this.quality.ambient && Math.random() < dt * 0.9) {
        this.particles.spawn({ x: 72 + rand(-8, 8), y: 200, vx: rand(-4, 6), vy: -9, life: 3, text: '\u266a', textColor: pick(['#f2d58a', '#e6dbc1']), wobble: 2 });
      }
      // dust motes drifting in the lantern light
      if (this.quality.effects && Math.random() < dt * 3) {
        const lx = pick([100, 548]);
        this.particles.spawn({ x: lx + rand(-50, 50), y: rand(70, 250), vx: rand(-2, 2), vy: rand(-3, 3), life: rand(3, 6), color: '#f6d9a0', size: 1, fade: true, wobble: 1.5, wobbleSpeed: 1.2 });
      }
    }

    drawCounterTop(ctx, ox, oy) {
      // taps, register, glasses
      const x = COUNTER.x + ox, y = COUNTER.top + oy;
      ctx.fillStyle = '#c9983a';
      ctx.fillRect(x + 180, y - 9, 2, 9);
      ctx.fillRect(x + 188, y - 9, 2, 9);
      ctx.fillRect(x + 178, y - 10, 14, 2);
      ctx.fillStyle = '#ecc35a';
      ctx.fillRect(x + 180, y - 12, 2, 2);
      ctx.fillRect(x + 188, y - 12, 2, 2);
      // cash register
      ctx.fillStyle = '#8a6a2a';
      ctx.fillRect(x + 196, y - 14, 16, 14);
      ctx.fillStyle = '#c9983a';
      ctx.fillRect(x + 197, y - 13, 14, 6);
      ctx.fillStyle = '#e4b43c';
      ctx.fillRect(x + 199, y - 17, 10, 4);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x + 199, y - 6, 2, 2);
      ctx.fillRect(x + 203, y - 6, 2, 2);
      ctx.fillRect(x + 207, y - 6, 2, 2);
      // a couple of glasses
      ctx.fillStyle = '#bfd8de';
      ctx.fillRect(x + 64, y - 5, 4, 5);
      ctx.fillRect(x + 130, y - 5, 4, 5);
      ctx.fillStyle = '#d9962e';
      ctx.fillRect(x + 65, y - 3, 2, 3);
      if (this.slidingMug) {
        const m = this.slidingMug;
        ctx.fillStyle = '#f4efe0';
        ctx.fillRect(Math.round(m.x + ox), Math.round(m.y + oy) - 1, 6, 2);
        ctx.fillStyle = '#d9962e';
        ctx.fillRect(Math.round(m.x + ox), Math.round(m.y + oy) + 1, 6, 4);
        ctx.fillStyle = '#9c6a36';
        ctx.fillRect(Math.round(m.x + ox) + 6, Math.round(m.y + oy) + 1, 1, 3);
      }
    }

    drawSpittoon(ctx, x, y) {
      ctx.fillStyle = '#7a5a2a';
      ctx.fillRect(x - 4, y - 6, 9, 6);
      ctx.fillStyle = '#c9983a';
      ctx.fillRect(x - 5, y - 7, 11, 2);
      ctx.fillRect(x - 3, y - 5, 2, 4);
      ctx.fillStyle = '#4a3418';
      ctx.fillRect(x - 3, y, 7, 1);
    }

    renderBack(ctx, ox, oy) {
      ctx.drawImage(this.bg, ox, oy);
      const t = this.time;
      // twinkling stars in the window
      for (const s of this.stars) {
        const on = noise1(t * 1.5 + s.p, 3) > 0.45;
        if (!on) continue;
        ctx.fillStyle = '#f4ecd0';
        ctx.fillRect(s.x + ox, s.y + oy, 1, 1);
      }
      // a tumbleweed rolls past outside every now and then
      const tw = (t * 22) % 900;
      if (tw < 120 && this.quality.ambient) {
        const x = 52 + tw * 0.6, y = 62 + 66 - Math.abs(Math.sin(t * 6)) * 4;
        if (x < 116) {
          ctx.fillStyle = '#8a7048';
          ctx.fillRect(Math.round(x) + ox, Math.round(y) + oy, 5, 4);
          ctx.fillStyle = '#5a4630';
          ctx.fillRect(Math.round(x) + 1 + ox, Math.round(y) + 1 + oy, 2, 2);
        }
      }
      // elk pupils follow the cursor (and cross when annoyed)
      const px = this.pointer.x, py = this.pointer.y;
      const look = (ex, ey) => {
        let dx = Math.round(clamp((px - ex) / 60, -1, 1));
        let dy = Math.round(clamp((py - ey) / 60, -1, 1));
        if (px < -100) { dx = 0; dy = 0; }
        return [dx, dy];
      };
      const exL = ELK.x - 5, exR = ELK.x + 4, ey = ELK.y + 13;
      let [lx, ly] = look(exL, ey);
      let [rx, ry] = look(exR, ey);
      if (this.elkMood > 0) { lx = 1; rx = -1; ly = 0; ry = 0; }
      ctx.fillStyle = '#1b1420';
      ctx.fillRect(exL + lx + ox, ey + ly + oy, 2, 2);
      ctx.fillRect(exR + rx + ox, ey + ry + oy, 2, 2);
      // clock pendulum + hands
      const sw = Math.sin(t * 3.2);
      const cx = CLOCK.x + 10 + ox, cy = CLOCK.y + 20 + oy;
      const bx = Math.round(cx + sw * 4), by = cy + 22;
      ctx.fillStyle = '#c9983a';
      for (let i = 0; i <= 20; i += 2) ctx.fillRect(Math.round(cx + sw * 4 * (i / 22)), cy + i, 1, 2);
      ctx.fillRect(bx - 2, by - 2, 5, 5);
      ctx.fillStyle = '#ecc35a';
      ctx.fillRect(bx - 1, by - 1, 2, 2);
      ctx.fillStyle = '#1b1420';
      const hand = (ang, len) => {
        for (let i = 1; i <= len; i++) ctx.fillRect(Math.round(CLOCK.x + 10 + ox + Math.sin(ang) * i), Math.round(CLOCK.y + 9 + oy - Math.cos(ang) * i), 1, 1);
      };
      hand(t * 0.5, 4);
      hand(t * 0.04, 3);
      // piano candles + wall sconces
      this.drawFlames(ctx, ox, oy, this.pianoCandles);
      this.drawFlames(ctx, ox, oy, [[253, 145], [389, 145]]);
    }

    drawDoors(ctx, ox, oy) {
      // batwing doors: their visible width shrinks as they swing open
      const s = this.doorSwing;
      const half = (DOOR.x1 - DOOR.x0) / 2;
      const w = Math.max(2, Math.round(half * (1 - Math.abs(s) * 0.85)));
      const y = WALL_BASE - 58 + oy;
      const draw = (x, dir) => {
        const dx = dir > 0 ? x : x - w;
        ctx.fillStyle = '#4a2c1a';
        ctx.fillRect(dx + ox, y, w, 32);
        ctx.fillStyle = '#8a5a36';
        for (let k = 0; k < 5; k++) ctx.fillRect(dx + ox + 1, y + 4 + k * 5, Math.max(1, w - 2), 3);
        ctx.fillStyle = '#b07c4c';
        ctx.fillRect(dx + ox, y, w, 2);
        ctx.fillRect(dx + ox, y + 29, w, 2);
        ctx.fillStyle = '#c9983a';
        ctx.fillRect((dir > 0 ? dx : dx + w - 1) + ox, y + 6, 1, 2);
        ctx.fillRect((dir > 0 ? dx : dx + w - 1) + ox, y + 24, 1, 2);
      };
      draw(DOOR.x0, 1);
      draw(DOOR.x1, -1);
    }

    drawFlames(ctx, ox, oy, list) {
      const t = this.time;
      list.forEach(([x, y], i) => {
        const f = this.flames[Math.floor(t * 8 + i * 3) % this.flames.length];
        ctx.drawImage(f, x - 1 + ox, y - 3 + oy);
      });
    }

    lanterns() {
      return [[100, 46], [548, 46]];
    }

    renderFront(ctx, ox, oy) {
      const t = this.time;
      // hanging lanterns (in front of the wall, swaying slightly)
      for (const [lx, ly] of this.lanterns()) {
        const sway = this.quality.ambient ? Math.round(Math.sin(t * 1.3 + lx) * 1) : 0;
        ctx.fillStyle = '#2c2430';
        for (let y = 23; y < ly; y += 2) ctx.fillRect(lx + ox + Math.round(sway * (y - 23) / (ly - 23)), y + oy, 1, 1);
        ctx.drawImage(this.lantern, lx - 4 + sway + ox, ly + oy);
        const f = this.flames[Math.floor(t * 9 + lx) % this.flames.length];
        ctx.drawImage(f, lx - 1 + sway + ox, ly + 4 + oy);
      }
      // candles on tables
      this.drawFlames(ctx, ox, oy, [[TABLE.x, TABLE.feet - 19], [NAP.x + 20, NAP.feet - 19]]);
      ctx.fillStyle = '#efe6cf';
      ctx.fillRect(TABLE.x + ox, TABLE.feet - 18 + oy, 2, 4);
      ctx.fillRect(NAP.x + 20 + ox, NAP.feet - 18 + oy, 2, 4);
      this.renderLighting(ctx, ox, oy);
      this.drawForeground(ctx, ox, oy);
    }

    /** Dark out-of-focus silhouettes in the near corners add depth. */
    drawForeground(ctx, ox, oy) {
      if (!this._fg) {
        const fg = NT.Sprite.canvas(this.w, 40);
        const buf = new PixelBuffer(this.w, 40);
        const k = C('#120a0e'), k2 = C('#1c1016');
        // chair back + table edge, bottom left
        buf.rect(0, 22, 58, 18, k);
        buf.rect(0, 18, 64, 5, k2);
        buf.rect(12, 6, 4, 16, k);
        buf.rect(36, 6, 4, 16, k);
        buf.rect(10, 4, 32, 4, k2);
        buf.rect(14, 10, 24, 2, k);
        // barrel + bottle, bottom right
        buf.ellipse(606, 34, 30, 16, k);
        buf.rect(576, 26, 64, 14, k);
        buf.rect(592, 6, 6, 16, k2);
        buf.rect(594, 0, 2, 7, k2);
        buf.rect(606, 12, 10, 10, k2);
        fg.getContext('2d').drawImage(buf.toCanvas(), 0, 0);
        this._fg = fg;
      }
      ctx.drawImage(this._fg, ox, this.h - 40 + oy);
    }

    renderLighting(ctx, ox, oy) {
      const t = this.time;
      const fx = this.quality.effects;
      const flick = (seed, amt = 0.12) => (fx ? 1 - amt + noise1(t * 7 + seed, seed) * amt * 2 : 1);
      const L = this.light;
      L.begin('#66546f');
      for (const [lx, ly] of this.lanterns()) L.add(this.glow.lantern, lx + ox, ly + 10 + oy, flick(lx));
      L.add(this.glow.bar, 512 + ox, 200 + oy, 0.75 * flick(3, 0.06));
      L.add(this.glow.sconce, 253 + ox, 146 + oy, 0.8 * flick(5));
      L.add(this.glow.sconce, 389 + ox, 146 + oy, 0.8 * flick(6));
      L.add(this.glow.candle, 78 + ox, 200 + oy, 0.9 * flick(7, 0.2));
      L.add(this.glow.candle, TABLE.x + ox, TABLE.feet - 20 + oy, flick(8, 0.2));
      L.add(this.glow.candle, NAP.x + 20 + ox, NAP.feet - 20 + oy, flick(9, 0.2));
      L.add(this.glow.moon, 86 + ox, 100 + oy, 0.8);
      L.add(this.glow.door, 22 + ox, 240 + oy, 0.7);
      L.apply(ctx);
      if (fx) {
        for (const [lx, ly] of this.lanterns()) Lighting.bloom(ctx, this.glow.bloom, lx + ox, ly + 8 + oy, 0.35 * flick(lx + 1));
        Lighting.bloom(ctx, this.glow.bloom, 78 + ox, 200 + oy, 0.2);
      }
    }
  }

  NT.Backgrounds.register('bar', BarScene, { label: 'the thirsty slime' });
})(window.NT);
