/*
 * The castle's hall and its training grounds: everything in them that stands about or moves, put in over the paintings
 * of them (js/art/castle-hall.js, js/art/castle-grounds.js), as js/game/play/kingdom-street.js is for the town.
 * js/game/play/kingdom.js draws it in.
 *
 *   the hall     renderHall: suits of armour, orange trees, marble heads, urns, the chairs by the fire and a cat on the
 *                hearth; the fire going, candles on every pillar and in the chandeliers, each with its own flame and a
 *                bit of light round it; the clock's pendulum. renderHallFront (over you): the light down out of the
 *                windows, in their colours, dust turning in it; and nearer than you, along the very bottom - ropes on
 *                gold posts, benches, urns, in shade (they go by CLOSE times as fast)
 *   the grounds  renderGrounds: the town's own sky and trees behind the castle; along the wall and out on the sand, what
 *                they train with (OUT): racks, sacks to hit, dummies, targets, a straw stag, a climbing wall, a gong;
 *                the ring's rope. What's going: flags along the walls, two braziers, the sacks swinging, the quintain
 *                turning in the wind, water out of a lion's mouth, sunbeams. renderGroundsFront: pigeons on the sand
 *                (they're off when you come running through), leaves coming down, a fence and bales close up
 *
 * Nothing here gets in anybody's way: it's only to look at.
 */
(function (NT) {
  'use strict';

  const { Utils } = NT;
  const { hash2 } = Utils;
  const W = NT.Config.width;
  const CH = () => NT.CastleHall, CG = () => NT.CastleGrounds, KT = () => NT.KingdomTown, FA = () => NT.ForestArt;

  const CLOSE = 1.25; // how much faster than you what's close up goes by

  // --- the hall: what stands where ------------------------------------------------------------------------------

  const FOOT = 291; // where the things along the wall stand
  // [which, x (its middle), what of it, facing the other way]
  const STOOD = [
    ['urn', 29, 1], ['urn', 131, 1], ['tree', 184], ['tree', 296], ['chair', 336], ['chair', 464, 0, true],
    ['armour', 504], ['armour', 616, 0, true], ['urn', 655, 0], ['urn', 785, 0], ['bust', 826, 0], ['bust', 934, 1, true],
    ['armour', 1149], ['armour', 1251, 0, true],
  ];
  const CANDELABRA = [[675, 257], [765, 257], [354, 223], [446, 223]]; // on the long table, on the mantel
  const HUNG = 14; // where the chandeliers' chains start
  // close up, along the bottom: [which, x (at its own speed)]
  const NEAR = [['fern', 6], ['rope', 116], ['urn', 330], ['bench', 430], ['fern', 612], ['rope', 740], ['urn', 950], ['bench', 1050], ['fern', 1230], ['rope', 1330]];

  const LOW = { urn: 12, fern: 8, barrel: 24, helm: 14 }; // (how far off the bottom of the screen the tall ones go: they'd hide your feet)

  // --- the grounds: what's out there --------------------------------------------------------------------------------

  // [which, x (its middle), which of them, where it stands (y), facing the other way] - the furthest back first
  const OUT = [
    ['spout', 119, null, 290], ['rack', 268, 'swords', 292], ['rack', 405, 'bows', 292], ['rack', 456, 'helms', 293], ['bales', 974, 1, 293],
    ['climb', 886, 0, 294], ['stand', 1141, 0, 294], ['bags', 172, null, 295], ['barrel', 220, 0, 296], ['dummy', 303, 3, 296],
    ['brazier', 338, 0, 296], ['grind', 366, 0, 296], ['barrel', 434, 2, 298], ['dummy', 506, 2, 296], ['gong', 546, 0, 296],
    ['rope', 691, 276, 298], ['dummy', 624, 0, 299], ['dummy', 758, 1, 299, true], ['drum', 846, 0, 298], ['barrow', 902, 0, 299],
    ['target', 950, 0, 298], ['target', 1008, 2, 299], ['stag', 1066, 0, 298], ['rack', 1180, 'spears', 297], ['brazier', 1218, 0, 297], ['quintain', 1262, null, 298],
  ];
  const POLES = [[142, 0], [497, 1], [1200, 0]]; // tall flags: x, which colour
  const PENNANTS = [[262, 0], [342, 2], [422, 0], [966, 2], [1046, 0], [1126, 2]]; // little ones, along the battlements
  const BEAMS = [[214, 44, 3], [470, 34, 6], [640, 58, 7], [806, 40, 2], [1052, 62, 9], [1300, 46, 5]]; // x, how wide, which
  const MISSED = [[922, 308, 1], [978, 316, 0], [1036, 306, 3], [1049, 326, 4], [1108, 318, 1], [991, 338, 2]]; // arrows in the sand
  const PIGEONS = [420, 700, 1130];
  const NEAR_OUT = [['fence', 0], ['helm', 186], ['grass', 236], ['barrel', 392], ['bale', 456], ['grass', 560], ['fence', 690], ['helm', 878], ['grass', 922], ['bale', 1060], ['barrel', 1164], ['fence', 1236], ['grass', 1420], ['fence', 1530]];

  class KingdomCastle {
    constructor(level) {
      this.level = level;
      this.time = 0;
      this.flocks = new NT.Pigeons(level.game, PIGEONS, 310, 334, new Utils.Random(515)); // (out on the sand)
    }

    update(dt, camX, player) {
      this.time += dt;
      if (this.level.area === 'grounds') this.flocks.update(dt, camX, player);
    }

    /** A candle's flame at (x, y: its foot); i: which (none of them flicker together). */
    flame(ctx, x, y, i) {
      const beat = Math.floor(this.time * 8 + hash2(i, 1) * 8);
      ctx.drawImage(CH().flame(Math.floor(hash2(beat, i) * 4)), x - 2, y - 7);
    }

    /** Light round something, r px of it (it wavers a little; i: which). */
    glow(ctx, x, y, r, i, k = 1) {
      if (!this.level.quality.ambient) return;
      const t = this.time;
      ctx.globalAlpha = k * (0.8 + 0.12 * Math.sin(t * 5 + i * 2.3) + 0.08 * Math.sin(t * 11 + i));
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(KT().halo(r), Math.round(x) - r, Math.round(y) - r);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    renderHall(ctx, camX, ox, oy) {
      const A = CH(), h = A.HALL, wx = -camX + ox, t = this.time, seen = (x, half) => x + half + wx > 0 && x - half + wx < W;
      ctx.drawImage(A.art(), wx, oy);
      // the fire
      if (seen(h.fire, 90)) {
        const f = A.fire(Math.floor(t * 10) % A.FIRE), x = h.fire + wx;
        ctx.drawImage(f, x - (f.width >> 1), 285 - f.height + oy);
        this.glow(ctx, x, 270 + oy, 46, 1);
        this.glow(ctx, x, 300 + oy, 60, 2, 0.6);
      }
      // the clock
      if (seen(h.clock, 14)) ctx.drawImage(A.pendulum(Math.round(Math.sin(t * Math.PI) * 4)), h.clock - 6 + wx, 224 + oy);
      // candles on the pillars
      const sc = A.sconce();
      for (const [i, x] of h.pillars.entries()) {
        if (!seen(x, 40)) continue;
        ctx.drawImage(sc, x - (sc.width >> 1) + wx, 160 + oy);
        for (const [k, [dx, dy]] of A.SCONCE.entries()) this.flame(ctx, x + dx + wx, 160 + dy + 3 + oy, i * 2 + k);
        this.glow(ctx, x + wx, 162 + oy, 30, i);
      }
      // what stands along the wall
      for (const [kind, x, k, flip] of STOOD) {
        if (!seen(x, 26)) continue;
        const c = A[kind](k || 0);
        this.put(ctx, c, x - (c.width >> 1) + wx, FOOT - c.height + oy, flip);
      }
      if (seen(h.fire, 40)) ctx.drawImage(KT().cat(0, 0, Math.floor(t * 0.7) % 2), h.fire + 24 + wx, 283 + oy);
      const ca = A.candles();
      for (const [i, [x, y]] of CANDELABRA.entries()) {
        if (!seen(x, 30)) continue;
        ctx.drawImage(ca, x - (ca.width >> 1) + wx, y - ca.height + oy);
        for (const [k, [dx, dy]] of A.CANDLES.entries()) this.flame(ctx, x + dx + wx, y + dy + 2 + oy, 40 + i * 3 + k);
        this.glow(ctx, x + wx, y - 30 + oy, 24, 20 + i, 0.8);
      }
      // the chandeliers
      const ch = A.chandelier();
      for (const [i, bay] of [2, 4, 6].entries()) {
        const x = bay * h.bay + h.bay / 2;
        if (!seen(x, 80)) continue;
        this.glow(ctx, x + wx, HUNG + A.CHAIN + 34 + oy, 60, 30 + i);
        ctx.drawImage(ch, x - (ch.width >> 1) + wx, HUNG + oy);
        for (const [k, [dx, dy]] of A.LAMPS.entries()) this.flame(ctx, x + dx + wx, HUNG + dy + 6 + oy, 60 + i * 12 + k);
      }
    }

    /** Over you: the light down out of the windows, the dust in it; what's close up, along the bottom. */
    renderHallFront(ctx, camX, ox, oy) {
      const A = CH(), h = A.HALL, wx = -camX + ox, t = this.time;
      if (this.level.quality.ambient) {
        for (const [i, x] of h.windows.entries()) {
          const c = A.shaft(i), px = x - c.width + 44 + wx;
          if (px > W || px + c.width < 0) continue;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.62 + 0.1 * Math.sin(t * 0.6 + i * 2);
          ctx.drawImage(c, px, 64 + oy);
          ctx.globalCompositeOperation = 'source-over';
          for (let k = 0; k < 16; k++) { // (dust: down along it, turning over)
            const v = (hash2(k, i) + t * (0.012 + hash2(k, 5) * 0.02)) % 1, u = (hash2(k, 7) - 0.5) * 66 + Math.sin(t * 0.7 + k) * 5;
            ctx.globalAlpha = Math.max(0, Math.sin(v * Math.PI) * (0.5 + 0.4 * Math.sin(t * 1.6 + k * 2.1)));
            ctx.fillStyle = k % 3 ? '#fff6d8' : '#ffe9a0';
            ctx.fillRect(Math.round(x - v * 66 + u + wx), Math.round(84 + v * 220 + oy), 1, 1);
          }
          ctx.globalAlpha = 1;
        }
      }
      this.renderNear(ctx, NEAR, (kind) => A.near(kind), camX, ox, oy);
    }

    // --- the training grounds -------------------------------------------------------------------------------------

    renderGrounds(ctx, camX, ox, oy) {
      const lv = this.level, A = CG(), g = A.GROUNDS, B = lv.backdrop(), S = lv.street, wx = -camX + ox, t = this.time;
      const seen = (x, half) => x + half + wx > 0 && x - half + wx < W;
      // over the walls: the light, the great trees, the city
      ctx.drawImage(B.light, ox, oy);
      lv.wrapped(ctx, B.trunks, 0.12, -40, camX, ox, oy);
      S.renderHeights(ctx, B.heights, camX, ox, oy);
      lv.wrapped(ctx, B.skyline, 0.2, 40, camX, ox, oy);
      S.renderSky(ctx, camX, ox, oy);
      lv.wrapped(ctx, B.canopy, 0.3, 0, camX, ox, oy);
      for (const [i, [x, c]] of PENNANTS.entries()) { // (on the battlements)
        if (!seen(x, 24)) continue;
        ctx.fillStyle = '#4c311e';
        ctx.fillRect(x + wx, A.TOP - 40 + oy, 1, 30);
        ctx.fillStyle = '#e4bf55';
        ctx.fillRect(x + wx, A.TOP - 42 + oy, 1, 2);
        ctx.drawImage(KT().pennant(c, Math.floor(t * 6 + i * 1.7) & 3), x + wx, A.TOP - 42 + oy);
      }
      ctx.drawImage(A.art(), wx, oy);
      // the lamps in the covered walk, and either side of the door you came out of
      for (const [i, [x, y]] of g.lamps.entries()) if (seen(x, 40)) this.glow(ctx, x + wx, y + oy, 26, i, 0.9);
      const sc = CH().sconce();
      for (const [i, x] of [g.door - 43, g.door + 43].entries()) {
        if (!seen(x, 30)) continue;
        ctx.drawImage(sc, x - (sc.width >> 1) + wx, 218 + oy);
        for (const [k, [dx, dy]] of CH().SCONCE.entries()) this.flame(ctx, x + dx + wx, 218 + dy + 3 + oy, 90 + i * 2 + k);
        this.glow(ctx, x + wx, 220 + oy, 26, 60 + i);
      }
      this.beams(ctx, wx, oy);
      for (const [i, [x, c]] of POLES.entries()) {
        if (!seen(x + 16, 30)) continue;
        const p = A.pole(Math.floor(t * 4 + i * 1.3) & 3, c);
        ctx.drawImage(p, x + wx, 295 - p.height + oy);
      }
      for (const [i, [kind, x, k, y, flip]] of OUT.entries()) {
        if (!seen(x, kind === 'rope' ? 146 : 66)) continue;
        const f = kind === 'spout' ? Math.floor(t * 7) % 3 : kind === 'bags' ? Math.round(Math.sin(t * 1.3) * 2) : kind === 'quintain' ? Math.floor(t * 1.6 + Math.sin(t * 0.4) * 2 + 8) & 7 : k;
        const c = A[kind](f);
        this.put(ctx, c, x - (c.width >> 1) + wx, y - c.height + oy, flip);
        if (kind !== 'brazier') continue;
        const fire = A.coals(Math.floor(t * 11 + i));
        ctx.drawImage(fire, x - (fire.width >> 1) + wx, y - 36 - fire.height + oy);
        this.glow(ctx, x + wx, y - 42 + oy, 34, i);
      }
      for (const [x, y, k] of MISSED) if (y <= g.floor + 8 && seen(x, 10)) ctx.drawImage(A.arrow(k), x - 7 + wx, y - 16 + oy);
    }

    renderGroundsFront(ctx, camX, ox, oy) {
      const A = CG(), wx = -camX + ox;
      for (const [x, y, k] of MISSED) if (y > A.GROUNDS.floor + 8 && x + wx > -10 && x + wx < W + 10) ctx.drawImage(A.arrow(k), x - 7 + wx, y - 16 + oy);
      this.flocks.render(ctx, wx, oy);
      this.level.renderLeaves(ctx, camX, ox, oy);
      this.renderNear(ctx, NEAR_OUT, (kind) => A.near(kind), camX, ox, oy);
    }

    /** Sunbeams, slanting down over the wall onto the sand, the light where they land. */
    beams(ctx, wx, oy) {
      if (!this.level.quality.ambient) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [i, [x, w, seed]] of BEAMS.entries()) {
        const s = FA().beam(w, 300, seed), px = x + wx - (w >> 1), pool = FA().pool(Math.round(w * 1.8));
        if (px > W || px + s.width < 0) continue;
        const k = 0.2 * (0.75 + 0.25 * Math.sin(this.time * 0.45 + i * 1.7));
        ctx.globalAlpha = k;
        ctx.drawImage(s, px, 24 + oy);
        ctx.globalAlpha = k * 1.6;
        ctx.drawImage(pool, x + wx - (pool.width >> 1), 324 - (pool.height >> 1) + oy);
      }
      ctx.restore();
    }

    /** A picture, at (x, y), or the other way round. */
    put(ctx, c, x, y, flip) {
      if (!flip) return ctx.drawImage(c, x, y);
      ctx.save();
      ctx.translate(x + c.width, y);
      ctx.scale(-1, 1);
      ctx.drawImage(c, 0, 0);
      ctx.restore();
    }

    renderNear(ctx, list, art, camX, ox, oy) {
      for (const [kind, x] of list) {
        const c = art(kind), px = Math.round(x - camX * CLOSE) + ox;
        if (px > W || px + c.width < 0) continue;
        ctx.drawImage(c, px, 363 - c.height + (LOW[kind] || 0) + oy);
      }
    }
  }

  NT.KingdomCastle = KingdomCastle;
})(window.NT);
