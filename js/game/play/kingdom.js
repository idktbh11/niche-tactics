/*
 * The elven kingdom, as a place you go about in (js/game/states/kingdom-state.js runs it): where everything is, and
 * everything you see. Painted with js/art/kingdom-art.js, js/art/kingdom-views.js, js/art/gate-art.js and, inside the
 * castle and behind it, js/art/castle-hall.js and js/art/castle-grounds.js.
 *
 *   the town     one long street, left to right (AT): the gate behind you (its inside, barred), a quiet lane, the
 *                guards' street, the arch into the market, the market (stalls, the fountain, people everywhere),
 *                then the castle district - gardens, and the castle at the end of it, its training grounds over
 *                the wall on its right. Along the far side, the houses (houses: you can slip in at any of their
 *                doors but the ones with a stall or the fountain in front, and wait just inside - the door open a
 *                crack, you peeking out through it: each house's open, how far its door's open (px, on its latch
 *                side), peek, the rig of whoever's peeking), a garden instead of a house here and there (plots:
 *                PLOTS); this side of the street, the barrels and crates and carts you can duck down behind (cover);
 *                over all of it, the great trees, the city's towers off in the haze, the rooftops of the next street
 *                back. Everything in it that's only there to look at - the old city on its crags, the part of it
 *                that's up in the trees, the grass behind the houses and the gardens, signs and washing lines and
 *                pots by the doors, the gutter and the pigeons, sunbeams, lanterns, smoke - is its street
 *                (js/game/play/kingdom-street.js), drawn in amongst these layers
 *   the hall     the castle's: in from the district at the left, out to the training grounds at the right
 *   the grounds  the training grounds, out behind the castle: the door in from the hall (door: 'shut', 'bolted',
 *                'broken'), the iron gate out at the far end. What's stood about in these two, and everything in them
 *                that moves, is js/game/play/castle.js (castle)
 *                (Over that gate it's the forest again, and somewhere else: js/game/play/backwoods.js)
 *
 * setArea(area) moves you between them (the bounds you can go in, the camera's). Everything's laid out once.
 */
(function (NT) {
  'use strict';

  const { Utils } = NT;
  const { clamp, rand, TAU } = Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const K = () => NT.KingdomArt, V = () => NT.KingdomViews, GA = () => NT.GateArt, FA = () => NT.ForestArt;

  const FLOOR = 300; // the walking line
  const BACK = 296; // the far side of the street: where the houses stand
  // along the street (x): the gate's seam (behind you), where you come down off it, where the houses start, where you
  // see the guards from (and where they're talking), the arch into the market, the market, its far end, the castle
  const AT = { gate: 120, land: 170, rows: 320, guards: 560, talk: 1180, arch: 2720, crowd: 2830, quiet: 4700, castle: 5040 };
  const CASTLE = NT.KingdomViews.CASTLE, HALL = NT.CastleHall.HALL, GROUNDS = NT.CastleGrounds.GROUNDS;
  AT.door = AT.castle + CASTLE.door.x; // (the castle's)
  const ROW_SEEDS = [3, 8, 1, 12, 5, 10, 0, 7, 13, 2, 9, 4, 11, 6];
  // places along the rows with no house in them, but a garden, and the grass going away behind it (which place, counting
  // from the gate; what's in it: js/game/play/kingdom-street.js) - two in the guards' street, one behind the fountain
  const PLOTS = { 4: 'orchard', 11: 'patch', 19: 'green' };

  // the market's stalls (at the back of the street, in front of the houses: [x, kind] - set between the doors, so
  // nearly every door in the market's one you can hide behind), its fountain
  const STALLS = [[2964, 'fruit'], [3242, 'bread'], [3418, 'flowers'], [3700, 'cloth'], [3910, 'pots'], [4295, 'fish']];
  const FOUNTAIN = 3560;
  // what you can duck down behind, along this side of the street: [kind, x, seed] (never in front of a door you can
  // use: you'd not see yourself go in at it)
  const COVER = [
    ['barrels', 430], ['crates', 700, 1], ['hay', 815], ['barrels', 1000], ['cart', 1250, 0], ['crates', 1460, 2], ['planter', 1660, 0],
    ['barrels', 1850], ['hay', 2075], ['crates', 2170, 0], ['cart', 2440, 1], ['barrels', 2620],
    ['crates', 2890, 1], ['barrels', 3040], ['cart', 3290, 1], ['planter', 3470, 1], ['hay', 3690], ['crates', 3900, 2],
    ['barrels', 4120], ['cart', 4420, 0], ['planter', 4590, 2],
  ];
  // the castle district: what's in its gardens (at the back) - [kind, x, seed]
  const GARDEN = [['hedge', 4720, 160], ['topiary', 4760, 0], ['statue', 4850, 1], ['topiary', 4940, 1], ['hedge', 4900, 140], ['topiary', 5020, 2]];

  let laid = null; // (the town, laid out the first time it's needed)

  /** Where every house goes, which doors you can use, where the gardens are, where the lamps are. */
  function layOut() {
    const houses = [], plots = [];
    let si = 0;
    const row = (from, to) => {
      let x = from;
      for (;;) {
        const seed = ROW_SEEDS[si % ROW_SEEDS.length], art = K().house(seed), plot = PLOTS[si];
        if (x + art.wallW > to) break;
        si++;
        const left = x - art.x0, door = left + art.door.x;
        const blocked = STALLS.some(([sx]) => Math.abs(sx - door) < 48) || Math.abs(FOUNTAIN - door) < 80;
        if (plot) plots.push({ kind: plot, x0: x, x1: x + art.wallW });
        else houses.push({ seed, x: left, art, door, usable: !blocked, open: 0, peek: null });
        x += art.wallW + 10 + (Utils.hash2(si, 5) * 26 | 0);
      }
    };
    row(AT.rows, AT.arch - 90);
    row(AT.arch + 100, AT.quiet - 70);
    // (a lamp never stands behind a stall or the fountain: along a bit, if it would)
    const lamps = [], clash = (v) => STALLS.some(([sx]) => Math.abs(sx - v) < 46) || Math.abs(FOUNTAIN - v) < 72;
    for (let x = AT.rows + 120; x < AT.castle; x += 280) {
      let lx = x + (Utils.hash2(x, 3) * 40 | 0);
      for (let k = 0; k < 6 && clash(lx); k++) lx += 24;
      lamps.push(lx);
    }
    return { houses, plots, lamps };
  }

  class Kingdom {
    constructor(game) {
      this.game = game;
      if (!laid) laid = layOut();
      this.houses = laid.houses;
      this.plots = laid.plots; // the gardens among them: [{ kind, x0, x1 }]
      this.lamps = laid.lamps;
      this.floor = FLOOR;
      this.solids = [{ x: -1e9, y: FLOOR, w: 2e9, h: 200 }];
      this.platforms = [];
      this.width = Infinity;
      this.time = 0;
      this.particles = new NT.ParticleSystem(200);
      this.door = 'shut'; // the grounds' door, in from the hall
      this.doorShake = 0; // (it's being hit)
      this.street = new NT.KingdomStreet(this); // (everything in the town that's only to look at)
      this.castle = new NT.KingdomCastle(this); // (and in the castle's hall, and its training grounds)
      this.setArea('town');
    }

    get quality() {
      return this.game.quality;
    }

    /** Into another part of it: the bounds you can go in, the camera's. */
    setArea(area) {
      this.area = area;
      let b;
      if (area === 'hall') b = [36, HALL.w - 36, 0, HALL.w - W];
      else if (area === 'grounds') b = [GROUNDS.door - 30, GROUNDS.gate - 52, 0, GROUNDS.w - W];
      else b = [AT.gate - 92, AT.door + 6, AT.gate - 196, AT.castle + CASTLE.w - W];
      [this.minX, this.maxX, this.camMin, this.camMax] = b;
    }

    /** Where the camera goes, for you at x. */
    cameraFor(x) {
      return clamp(x - W / 2, this.camMin, this.camMax);
    }

    // --- what's where ----------------------------------------------------------------------------

    /** The house whose door you're at (x), if you can go in at it. */
    doorAt(x) {
      for (const h of this.houses) if (h.usable && Math.abs(h.door - x) < 13) return h;
      return null;
    }

    /** Where a house's doorway is, in the world: { x, y (its top left), w, h }. */
    doorRect(h) {
      const d = h.art.door;
      return { x: h.x + d.x0, y: BACK - h.art.floor + d.y0, w: d.w, h: d.h };
    }

    /** Every door shut again, nobody in any of them. */
    shutDoors() {
      for (const h of this.houses) {
        h.open = 0;
        h.peek = null;
        h.pried = false;
      }
    }

    /** What there is to duck down behind: [{ kind, x (its middle), half (how far either side of that hides you) }]. */
    get covers() {
      if (!this._covers) this._covers = COVER.map(([kind, x]) => ({ kind, x, half: K().COVER[kind][0] / 2 - 3 }));
      return this._covers;
    }

    /** The cover you're behind at x (if you ducked), if any. */
    coverAt(x) {
      if (this.area !== 'town') return null;
      for (const c of this.covers) if (Math.abs(x - c.x) <= c.half) return c;
      return null;
    }

    /** The stall (or the fountain) somebody at x on the far side of the street is stood behind: { x, x0, x1 (its ends, for going round) }. */
    stallAt(x) {
      for (const [sx] of STALLS) if (Math.abs(x - sx) < 40) return { x: sx, x0: sx - 42, x1: sx + 42 };
      return Math.abs(x - FOUNTAIN) < 68 ? { x: FOUNTAIN, x0: FOUNTAIN - 70, x1: FOUNTAIN + 70 } : null;
    }

    // --- the loop ----------------------------------------------------------------------------------

    update(dt, camX, player) {
      this.time += dt;
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      this.doorShake = Math.max(0, this.doorShake - dt * 3);
      if (this.area === 'town') this.street.update(dt, camX, player, this.quality.ambient);
      else {
        this.castle.update(dt, camX, player);
        this.street.time += dt; // (the river's still coming down off the crags, over the grounds' walls)
      }
      if (this.area !== 'town' || !this.quality.ambient) return;
      // smoke from a chimney or two, pollen in the light
      if (Math.random() < dt * 4) this.particles.spawn({ x: camX + rand(-20, W + 20), y: rand(60, 280), vx: rand(-8, 3), vy: rand(-5, 5), life: rand(4, 7), colors: ['#ffffe0', '#f6f2a0', '#d8e87a'], size: 1, wobble: 5, wobbleSpeed: rand(0.6, 1.4), layer: Math.random() < 0.4 ? 1 : 0 });
    }

    // --- drawing -----------------------------------------------------------------------------------

    /** A TILE-wide layer at a parallax factor (it wraps). */
    wrapped(ctx, canvas, f, y, camX, ox, oy) {
      const T = canvas.width, x = -Math.round((((camX * f) % T) + T) % T);
      ctx.drawImage(canvas, x + ox, y + oy);
      if (x + T < W + 8) ctx.drawImage(canvas, x + T + ox, y + oy);
    }

    /** What's over the town: the light, the great trees, their leaves; the towers off in the haze, the next street's roofs. */
    backdrop() {
      if (this._back) return this._back;
      const A = FA();
      this._back = {
        light: A.light(W, H),
        trunks: A.trunks({ h: 300, base: 250, seed: 61, w: [24, 44], gap: [150, 320], haze: 0.55, glare: 0.7, branches: 0.5, under: 8, fill: '#9acb78' }), // (under: never 0)
        canopy: A.canopy({ h: 96, seed: 23, haze: 0.25, holes: 0.3, size: 22, sky: 60 }),
        heights: V().heights(150),
        skyline: V().skyline(170),
        roofs: V().roofs(130, 5),
        cobbles: K().cobbles(H - BACK + 2, 3),
        castle: V().castle(), // (big: made now, while the screen's black, and not as you come up to it)
      };
      return this._back;
    }

    /** Behind you: everything on the far side of the street (and the street). */
    renderBack(ctx, camX, ox, oy) {
      if (this.area === 'hall') return this.castle.renderHall(ctx, camX, ox, oy);
      if (this.area === 'grounds') return this.renderGrounds(ctx, camX, ox, oy);
      const B = this.backdrop(), wx = -camX + ox, S = this.street;
      ctx.drawImage(B.light, ox, oy);
      this.wrapped(ctx, B.trunks, 0.12, -40, camX, ox, oy);
      S.renderHeights(ctx, B.heights, camX, ox, oy);
      this.wrapped(ctx, B.skyline, 0.2, 40, camX, ox, oy);
      S.renderSky(ctx, camX, ox, oy);
      this.wrapped(ctx, B.roofs, 0.5, 112, camX, ox, oy);
      S.renderGreen(ctx, camX, ox, oy);
      S.renderLanterns(ctx, camX, ox, oy);
      this.wrapped(ctx, B.canopy, 0.3, 0, camX, ox, oy);
      S.renderLight(ctx, camX, ox, oy);
      // the gate behind you (its inside); the castle at the end
      const G = GA().GATE;
      if (AT.gate - G.w / 2 - camX < W) ctx.drawImage(GA().inner(), Math.round(AT.gate - G.w / 2) + wx, FLOOR - G.floor + 2 + oy);
      if (AT.castle - camX < W) ctx.drawImage(B.castle, AT.castle + wx, BACK + 2 - CASTLE.floor + oy);
      S.renderGarden(ctx, camX, ox, oy);
      // the houses along the far side
      for (const h of this.houses) {
        const x = h.x + wx;
        if (x > W || x + h.art.w < 0) continue;
        ctx.drawImage(h.art.canvas, x, BACK - h.art.floor + oy);
        if (h.open > 0.5) this.renderHouseDoor(ctx, h, x, BACK - h.art.floor + oy);
      }
      S.renderHouses(ctx, camX, ox, oy);
      // the street
      this.wrapped(ctx, B.cobbles, 1, BACK - 2, camX, ox, oy);
      S.renderStreet(ctx, camX, ox, oy);
      const shade = NT.Transitions.ditherStyle(ctx, 0.25, '#2a2620');
      if (shade) {
        ctx.fillStyle = shade;
        ctx.fillRect(0, BACK - 2 + oy, W, 3); // (the houses' shadow along the foot of them)
      }
      S.renderSteps(ctx, camX, ox, oy);
      // the gardens, the lamps, the stalls, the fountain
      for (const [kind, x, s] of GARDEN) {
        const c = kind === 'hedge' ? K().hedge(s, 2) : kind === 'statue' ? K().statue(s) : K().topiary(s);
        const cx = kind === 'hedge' ? x : x - (c.width >> 1);
        if (cx + wx > W || cx + c.width + wx < 0) continue;
        ctx.drawImage(c, cx + wx, BACK + 1 - c.height + oy);
      }
      const lamp = K().lamp();
      for (const x of this.lamps) if (x + wx > -30 && x + wx < W + 30) ctx.drawImage(lamp, x - 11 + wx, BACK + 2 - lamp.height + oy);
      S.renderSun(ctx, camX, ox, oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 0);
    }

    /** In front of the far side's folk (they're stood behind these): the stalls' counters, the fountain's basin. */
    renderStalls(ctx, camX, ox, oy) {
      if (this.area !== 'town') return;
      const wx = -camX + ox;
      for (const [x, kind] of STALLS) {
        const c = K().stall(kind);
        if (x - c.width / 2 + wx > W || x + c.width / 2 + wx < 0) continue;
        ctx.drawImage(c, Math.round(x - c.width / 2) + wx, BACK + 4 - c.height + oy);
      }
      const f = K().fountain();
      if (FOUNTAIN - f.width / 2 + wx < W && FOUNTAIN + f.width / 2 + wx > 0) ctx.drawImage(f, Math.round(FOUNTAIN - f.width / 2) + wx, BACK + 4 - f.height + oy);
    }

    /** In front of you: what you can duck down behind, the arch over the street. */
    renderFront(ctx, camX, ox, oy) {
      if (this.area === 'hall') return this.castle.renderHallFront(ctx, camX, ox, oy);
      if (this.area === 'grounds') return this.renderGroundsFront(ctx, camX, ox, oy);
      if (this.area !== 'town') return;
      const wx = -camX + ox;
      for (const [kind, x, s] of COVER) {
        const c = K()[kind](s || 0);
        if (x - c.width / 2 + wx > W || x + c.width / 2 + wx < 0) continue;
        ctx.drawImage(c, Math.round(x - c.width / 2) + wx, FLOOR + 6 - c.height + oy);
      }
      const arch = V().arch();
      if (AT.arch - 75 + wx < W && AT.arch + 75 + wx > 0) ctx.drawImage(arch, AT.arch - 75 + wx, FLOOR + 8 - arch.height + oy);
      this.street.renderNear(ctx, camX, ox, oy);
      this.street.renderClose(ctx, camX, ox, oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 1);
      this.renderLeaves(ctx, camX, ox, oy);
    }

    /** Leaves (and petals) coming down out of the great trees. */
    renderLeaves(ctx, camX, ox, oy) {
      const n = this.quality.ambient ? 10 : 4, t = this.time, span = W + 60, A = FA();
      for (let i = 0; i < n; i++) {
        const a = Utils.hash2(i, 11), b = Utils.hash2(i, 12), sp = 0.6 + Utils.hash2(i, 13) * 0.7, f = 0.8 + Utils.hash2(i, 14) * 0.5;
        const x = (((a * span - camX * f - t * 8 * sp + Math.sin(t * 1.1 * sp + i) * 14) % span) + span) % span - 30;
        const y = ((b * 400 + t * 22 * sp) % 400) - 30;
        ctx.drawImage(A.leaf(i, Math.floor(t * 3.2 * sp + i)), Math.round(x) + ox, Math.round(y) + oy);
      }
    }

    // --- a house's door ------------------------------------------------------------------------------

    /**
     * A door that's open (h.open: px, on its latch side): the dark through it, its leaf turned in toward the hinges
     * (narrower, and in shade the further it's turned) - and in the crack, whoever's peeking out (h.peek).
     */
    renderHouseDoor(ctx, h, x, y) {
      const d = h.art.door, gap = Math.min(d.w - 2, Math.round(h.open)), dx = x + d.x0, dy = y + d.y0;
      ctx.drawImage(d.dark, dx, dy);
      if (h.peek && gap >= 2) this.renderPeek(ctx, h.peek, dx + d.w - gap, dy, gap, d);
      const lw = d.w - gap;
      if (lw > 0) ctx.drawImage(d.leaf[gap < d.w * 0.3 ? 0 : gap < d.w * 0.6 ? 1 : 2], 0, 0, d.w, d.h, dx, dy, lw, d.h);
    }

    /**
     * Someone just inside a door, looking out through the crack (x: its left edge; gap: how wide it is): a strip of
     * their face, an eye, the hair either side; their shoulder below, in the dark.
     */
    renderPeek(ctx, rig, x, dy, gap, d) {
      const P = rig.pal, app = rig.app, foot = dy + d.h, top = foot - 31; // (they're stood just inside, on the step)
      const long = app.hairStyle && app.hairStyle !== 'none' && app.hairStyle !== 'bald';
      const half = d.w / 2, left = x + gap - d.w; // (the doorway's left edge)
      const fill = (c, x0, y0, w, h) => {
        ctx.fillStyle = NT.Color.intToHex(c);
        for (let yy = y0; yy < y0 + h; yy++) {
          for (let xx = x0; xx < x0 + w; xx++) {
            const u = xx - left + 0.5, v = yy - dy + 0.5; // (only inside the arch)
            if (v < half - Math.sqrt(Math.max(0, half * half - (u - half) * (u - half)))) continue;
            ctx.fillRect(xx, yy, 1, 1);
          }
        }
      };
      // the face, in the light through the crack, an eye on it; the hair over the top (and down the side, if long)
      fill(P.skin[1], x, top + 2, gap, 9);
      fill(P.skin[0], x, top + 10, gap, 1);
      fill(P.eye, x + Math.min(1, gap - 1), top + 5, 1, 2);
      if (long) {
        fill(P.hair[1], x, top, gap, 3);
        fill(P.hair[0], x + gap - 1, top + 3, 1, 9);
      } else {
        fill(P.skin[1], x, top, gap, 2);
      }
      // ...a shoulder, in the dark
      fill(P.top[0], x, top + 12, gap, 6);
    }

    // --- the training grounds ------------------------------------------------------------------------

    renderGrounds(ctx, camX, ox, oy) {
      const wx = -camX + ox;
      this.castle.renderGrounds(ctx, camX, ox, oy);
      this.renderDoor(ctx, wx, oy);
      // the gate out, at the far end
      const g = V().backGate();
      ctx.drawImage(g, GROUNDS.gate - (g.width >> 1) + wx, FLOOR + 1 - g.height + oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 0);
    }

    /** The door in from the hall: shut (and bolted, a bar across it), or in pieces. */
    renderDoor(ctx, wx, oy) {
      const x = GROUNDS.door + wx, F = GROUNDS.wall + oy;
      if (this.door === 'broken') {
        // splinters round the frame
        ctx.fillStyle = '#5c3a24';
        for (let i = 0; i < 6; i++) ctx.fillRect(x - 22 + (i % 2 ? 40 : 0), F - 66 + i * 10, 4, 3);
        return;
      }
      const jig = this.doorShake > 0 ? Math.round(Math.sin(this.time * 70) * 2 * this.doorShake) : 0;
      const c = this.doorCanvas || (this.doorCanvas = doorArt());
      ctx.drawImage(c, x - (c.width >> 1) + jig, F - c.height);
      if (this.door === 'bolted') {
        ctx.fillStyle = '#20242b';
        ctx.fillRect(x - 20 + jig, F - 40, 40, 5);
        ctx.fillStyle = '#7d858f';
        ctx.fillRect(x - 20 + jig, F - 40, 40, 1);
        ctx.fillStyle = '#535a65';
        ctx.fillRect(x - 24 + jig, F - 42, 6, 9);
        ctx.fillRect(x + 18 + jig, F - 42, 6, 9);
      }
    }

    renderGroundsFront(ctx, camX, ox, oy) {
      this.castle.renderGroundsFront(ctx, camX, ox, oy);
      this.particles.render(ctx, ox - Math.round(camX), oy, 1);
    }
  }

  /** The grounds' door (in from the hall): planks, iron bands, a ring. */
  function doorArt() {
    const { PixelBuffer, Color } = NT, Wd = GA().WOOD, I = GA().IRON;
    const w = 44, h = 74, b = new PixelBuffer(w + 2, h + 1), F = h;
    for (let y = 0; y < F; y++) for (let x = 1; x <= w; x++) {
      const u = x - 1 - w / 2, v = y;
      if (v < 22 - Math.sqrt(Math.max(0, 484 - u * u))) continue;
      const plank = Math.floor((x - 1) / 7);
      b.set(x, y, Wd[(x - 1) % 7 === 0 ? 1 : (x - 1) % 7 === 6 ? 5 : 3 + (Utils.hash2(plank, y >> 3) > 0.8 ? 1 : 0)]);
    }
    for (const by of [24, 56]) for (let x = 1; x <= w; x++) {
      b.set(x, by, I[4]);
      b.set(x, by + 1, I[2]);
      b.set(x, by + 2, I[1]);
    }
    for (let a = 0; a < TAU; a += 0.2) b.set(Math.round(w - 8 + Math.cos(a) * 3), Math.round(44 + Math.sin(a) * 3), I[3]);
    b.outline((c) => Color.darkenInt(c, 0.45));
    return b.toCanvas();
  }

  Kingdom.FLOOR = FLOOR;
  Kingdom.BACK = BACK;
  Kingdom.AT = AT;
  Kingdom.COVER = COVER;
  Kingdom.STALLS = STALLS;
  Kingdom.FOUNTAIN = FOUNTAIN;
  NT.Kingdom = Kingdom;
})(window.NT);
