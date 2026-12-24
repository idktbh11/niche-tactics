/*
 * The cross-section the camera falls through after pressing PLAY:
 * the top matches the current background's ground (floorboards, sand,
 * soil, cobbles), then soil and stone strata full of small jokes, ending in
 * the unfinished "construction void" below.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Props, Utils } = NT;
  const C = (h) => Color.toInt(h);
  const { noise1 } = Utils;

  const H = 360;

  class Underground {
    constructor(game, ground) {
      this.game = game;
      this.w = NT.Config.width;
      this.h = H;
      this.ground = ground || { kind: 'soil', top: ['#6b4a2e', '#5a3c25', '#4a3020'] };
      this.time = 0;
      this.build();
    }

    build() {
      const W = this.w;
      const buf = new PixelBuffer(W, H);
      const rng = new Utils.Random(2024);
      const kind = this.ground.kind;
      // theme-specific top band
      if (kind === 'wood') {
        buf.rect(0, 0, W, 44, C('#1a100c'));
        const beam = Color.ramp('#5e3a24', 2, 1, 0.08).map(C);
        buf.rect(0, 0, W, 6, beam[2]);
        buf.hline(0, W - 1, 5, beam[0]);
        for (let x = 10; x < W; x += 52) {
          buf.rect(x, 6, 10, 34, beam[1]);
          buf.vline(x, 6, 39, beam[3]);
          buf.vline(x + 9, 6, 39, beam[0]);
        }
        buf.rect(0, 38, W, 4, beam[1]);
        // cobwebs
        for (const cx of [22, 178, 386, 542]) {
          buf.line(cx, 6, cx + 8, 14, C('#5a5060'));
          buf.line(cx, 10, cx + 6, 6, C('#5a5060'));
          buf.line(cx + 2, 14, cx + 9, 7, C('#4a4250'));
        }
      } else if (kind === 'sand') {
        Props.strata(buf, 0, 0, W, 44, ['#d9a05e', '#c98f52', '#b97f48', '#a87040'], { seed: 7, pebbles: 0.01, wave: 4 });
      } else if (kind === 'cobble') {
        Props.cobbles(buf, 0, 0, W, 22, { base: '#7a7470', mortar: '#3a322e', seed: 8, size: 8 });
        buf.rect(0, 22, W, 22, C('#3a2a20'));
        buf.rect(0, 28, W, 9, C('#4a5058'));
        buf.hline(0, W - 1, 28, C('#6a7078'));
        buf.hline(0, W - 1, 36, C('#2a3038'));
        for (let x = 30; x < W; x += 90) buf.rect(x, 27, 4, 11, C('#5a6068'));
      } else {
        Props.strata(buf, 0, 0, W, 44, ['#5a3c25', '#4e3420', '#45301e'], { seed: 9, pebbles: 0.01 });
      }
      // soil strata
      Props.strata(buf, 0, 44, W, 160, ['#4a3020', '#3f2a1c', '#4a3324', '#3a281c', '#33241a'], { seed: 11, pebbles: 0.05, wave: 5 });
      // stone strata
      Props.strata(buf, 0, 204, W, 126, ['#3c3a46', '#34323e', '#3a3644', '#2e2c38', '#28262f'], { seed: 13, pebbles: 0.04, wave: 4 });
      // roots dangling from the top
      for (let i = 0; i < 14; i++) {
        let x = rng.int(0, W), y = 44;
        const len = rng.int(10, 40);
        for (let k = 0; k < len; k++) {
          buf.set(x, y + k, C(k % 5 === 0 ? '#6b4a2e' : '#5a3c25'));
          if (rng.chance(0.25)) x += rng.chance(0.5) ? 1 : -1;
        }
      }
      // ore veins
      const ores = [['#c26b3a', '#e89a6a'], ['#9aa4b4', '#dfe6ee'], ['#e4b43c', '#fff0a0'], ['#5fbfa0', '#b0f0d8']];
      for (let i = 0; i < 16; i++) {
        const [a, b] = rng.pick(ores);
        const ox = rng.int(10, W - 20), oy = rng.int(214, 318);
        for (let k = 0; k < 5; k++) {
          const px = ox + rng.int(-6, 6), py = oy + rng.int(-4, 4);
          buf.rect(px, py, 2, 2, C(a));
          buf.set(px, py, C(b));
        }
      }
      // fossil spiral
      this.paintFossil(buf, 96, 120);
      // dinosaur-ish bone
      buf.rect(470, 150, 22, 3, C('#d8cba8'));
      buf.rect(468, 148, 4, 7, C('#d8cba8'));
      buf.rect(490, 148, 4, 7, C('#d8cba8'));
      // buried skeleton holding a sign
      this.paintSkeleton(buf, 520, 92);
      // cave pocket with stalactites + glowing mushrooms
      buf.ellipse(250, 268, 70, 24, C('#16141c'));
      buf.ellipse(250, 274, 64, 16, C('#1c1a24'));
      for (let x = 188; x < 312; x += 9) {
        const len = 4 + ((x * 7) % 9);
        for (let k = 0; k < len; k++) buf.hline(x - Math.floor((len - k) / 4), x + Math.floor((len - k) / 4), 246 + k, C('#34323e'));
      }
      for (const mx of [214, 226, 270, 286]) {
        buf.rect(mx, 286, 1, 3, C('#c8d8c0'));
        buf.rect(mx - 1, 284, 3, 2, C('#7af0c8'));
      }
      // transition into the unfinished void: missing-texture checker + editor grid
      buf.rect(0, 330, W, 30, C('#0d0b16'));
      for (let x = 0; x < W; x += 8) {
        const edge = 324 + Math.round(noise1(x * 0.07, 3) * 10);
        for (let y = edge; y < edge + 8; y += 4) {
          for (let xx = x; xx < x + 8; xx += 4) {
            const magenta = ((xx >> 2) + (y >> 2)) % 2 === 0;
            buf.rect(xx, y, 4, 4, C(magenta ? '#d02ad0' : '#120c16'));
          }
        }
        buf.rect(x, edge + 8, 8, H - edge - 8, C('#0d0b16'));
      }
      for (let x = 0; x < W; x += 16) buf.vline(x, 342, H - 1, C('#171428'));
      buf.hline(0, W - 1, 352, C('#171428'));
      this.bg = buf.toCanvas();
      const ctx = this.bg.getContext('2d');
      // signs (text is drawn with the font onto the baked layer)
      ctx.drawImage(Props.signBoard('you are now leaving\nthe main menu', { base: '#8a5a36', posts: true }), 420, 52);
      ctx.drawImage(Props.signBoard('nothing down here\neither', { base: '#7a6a58', ink: '#2a2026' }), 540, 120);
      ctx.drawImage(Props.signBoard('the game \u2193\n(coming soon)', { base: '#6b6070', ink: '#f4ecd8', posts: true }), 360, 286);
      this.paintChest(ctx, 150, 186);
      this.gems = [];
      for (let i = 0; i < 12; i++) this.gems.push({ x: rng.int(10, W - 10), y: rng.int(210, 320), p: rng.range(0, 10) });
      this.worms = [{ x: 60, y: 70 }, { x: 330, y: 110 }, { x: 600, y: 64 }];
    }

    paintFossil(buf, cx, cy) {
      const c = C('#a8987a'), d = C('#7a6a58');
      let a = 0, r = 1;
      while (r < 9) {
        buf.set(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), r % 2 < 1 ? d : c);
        a += 0.35;
        r += 0.09;
      }
    }

    paintSkeleton(buf, x, y) {
      const bone = C('#e8dcc0'), dark = C('#3a2a20');
      // lying down, waving hello forever
      buf.ellipse(x, y, 5, 4, bone);
      buf.set(x - 2, y - 1, dark);
      buf.set(x + 1, y - 1, dark);
      buf.hline(x - 2, x + 2, y + 2, dark);
      buf.rect(x + 5, y - 1, 16, 2, bone);
      for (let k = 0; k < 4; k++) buf.rect(x + 8 + k * 3, y - 3, 1, 6, bone);
      buf.line(x + 21, y, x + 30, y - 2, bone);
      buf.line(x + 21, y, x + 30, y + 3, bone);
      buf.line(x + 10, y - 2, x + 14, y - 9, bone);
      buf.line(x + 14, y - 9, x + 18, y - 14, bone);
    }

    paintChest(ctx, x, y) {
      const s = NT.Sprite.fromTemplate(`
        .aaaaaaaaaaaa.
        aAAAAAAAAAAAAa
        aAZZAAAAAAAAAa
        GGGGGGkkGGGGGG
        aAAAAAkkAAAAAa
        aAAAAAAAAAAAAa
        aAAAAAAAAAAAAa
        .aaaaaaaaaaaa.
      `, { a: '#5a3a20', A: '#8a5a30', Z: '#b07c4c', G: '#c9983a', k: '#3a2418' }, { outline: '#1a100c' });
      ctx.drawImage(s, x, y);
      NT.Fonts.small.draw(ctx, '(empty)', x + 8, y + 12, { color: '#c9b48e', align: 'center' });
    }

    update(dt) {
      this.time += dt;
    }

    render(ctx, ox, oy) {
      if (oy > NT.Config.height || oy + H < 0) return;
      ctx.drawImage(this.bg, ox, oy);
      const t = this.time;
      // gem sparkles
      for (const g of this.gems) {
        const s = (t * 1.5 + g.p) % 3;
        if (s < 0.4) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(g.x + ox, g.y + oy - 1, 1, 3);
          ctx.fillRect(g.x + ox - 1, g.y + oy, 3, 1);
        }
      }
      // wriggling worms
      ctx.fillStyle = '#d88a8a';
      for (const w of this.worms) {
        for (let k = 0; k < 7; k++) ctx.fillRect(w.x + k + ox, Math.round(w.y + Math.sin(t * 6 + k * 0.9) * 1.2) + oy, 1, 2);
      }
    }
  }

  NT.Underground = Underground;
})(window.NT);
