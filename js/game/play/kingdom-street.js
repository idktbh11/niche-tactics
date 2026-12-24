/*
 * The elven kingdom's town, dressed: everything in it that's only there to look at. Laid out once (the same every
 * time), drawn in amongst js/game/play/kingdom.js's own layers; its pictures are js/art/kingdom-town.js (and the
 * grass and the gardens, js/art/kingdom-green.js).
 *
 *   up high      renderHeights: the old city on its crags, furthest off, the water coming down off them. renderSky:
 *                the city up in the trees, between the towers and the next street's roofs, people crossing its
 *                bridges. renderLanterns: paper ones, on long cords out of the great trees' leaves. renderLight:
 *                sunbeams slanting down through it all (behind the houses), now and then birds going over
 *   the green    renderGreen: the grass, from the next street's houses to the back of this one, in rows that go by at
 *                their own speeds (KingdomGreen.ROWS), what's stood in each (pieces), who's going by in the lane
 *                (STROLL), ducks on the pond behind the arch. renderGarden: what's right at the back of the street
 *                (fronts: something across every gap between two houses; the open gardens' trees and wells and hives;
 *                the oak where the children play, its swing going a little by itself); the castle district's wall, a
 *                row of trees behind it. Hens in two of the gardens (they're in renderSteps, with the long grass
 *                along the edge of the cobbles: verges)
 *   the houses   renderHouses: lines strung from one upstairs window to the next door's (washing, bunting, paper
 *                lanterns, garlands), striped awnings over windows, baskets of flowers hung off the walls, signs
 *                over some of the doors (they swing a little), the turrets' flags, pigeons sat along the roofs (and
 *                on the lamps, and the arch: perched), smoke from the chimneys
 *   the street   renderStreet: the gutter down the middle, the pavement along this side, what's lying on the
 *                cobbles (drains, moss, leaves, petals, puddles, straw, apples, the children's hopscotch).
 *                renderSteps: by the doors - pots and brooms and baskets and benches, a cat asleep or sat up -
 *                never in front of a door, a stall, the fountain or a lamp; the district's benches and beds of
 *                flowers. renderSun: sunbeams coming down this side of the houses, the light where they land
 *   in front     renderNear: pigeons, pecking about the street (come within SPOOK of them and they're off, all at
 *                once - back again when you've gone); butterflies over the flowers. renderClose: along the very
 *                bottom, nearer than the street (it goes by CLOSE times as fast) - railings, flower boxes, ferns,
 *                bollards, big pots, in shade
 *
 * Nothing here gets in anybody's way, or sees anybody: it's only to look at.
 */
(function (NT) {
  'use strict';

  const { Utils } = NT;
  const { clamp, rand } = Utils;
  const W = NT.Config.width;
  const KT = () => NT.KingdomTown, K = () => NT.KingdomArt, FA = () => NT.ForestArt, G = () => NT.KingdomGreen;

  const HEIGHTS = { f: 0.15, y: 60 }; // the old city on its crags, furthest off: its parallax, where its top is
  const CITY = { f: 0.25, y: -8, h: 214 }; // the city up in the trees: its parallax, where its top is, how tall
  const CORDS = { f: 0.3, n: 15, low: 150 }; // lanterns on long cords out of the leaves (they go by with them): how many, how low they come
  const GUTTER = 322; // (y) the channel down the middle of the street
  const KERB = 346; // (y) where the pavement along this side starts
  const CLOSE = 1.25; // how much faster than the street what's close up goes by
  const SPOOK = 58; // how near you can get to the pigeons before they're off (px)
  // sunbeams: behind the houses (they go by at half the speed), and this side of them (where they land, it shows)
  const BEAMS = [{ f: 0.5, every: 250, foot: 270, alpha: 0.34, on: 0.62 }, { f: 1, every: 430, foot: 338, alpha: 0.2, on: 0.55 }];
  const PIGEONS = [430, 1330, 1980, 2560, 3150, 4180, 4810]; // where they peck about (x)
  const STROLL = { n: 9, span: 1000 }; // the elves going by in the next street: how many, every so many px of it

  /**
   * Pigeons, pecking about in flocks (at: each flock's x; y0 to y1: how far down the ground they get). Come within SPOOK
   * of one and its whole flock's off; they're back once you've gone, and nobody's looking.
   */
  class Pigeons {
    constructor(game, at, y0, y1, rng) {
      this.game = game;
      this.birds = [];
      this.groups = at.map((x, g) => {
        for (let k = 3 + (g % 3); k > 0; k--) {
          const hx = x + rng.int(-22, 22), hy = rng.int(y0, y1);
          this.birds.push({ g, hx, hy, x: hx, y: hy, look: rng.int(0, 1), facing: rng.chance(0.5) ? 1 : -1, state: 'peck', t: rng.range(0, 2), f: 0, vx: 0, vy: 0 });
        }
        return { x, away: false };
      });
    }

    update(dt, camX, player) {
      const px = player ? player.x : -1e9, gone = player && player.y < NT.Kingdom.BACK - 40;
      this.groups.forEach((g, gi) => {
        if (!g.away && !gone && this.birds.some((p) => p.g === gi && Math.abs(p.x - px) < SPOOK)) {
          g.away = true;
          this.game.audio.play('pigeons', { volume: 0.5 });
          for (const p of this.birds) {
            if (p.g !== gi) continue;
            const away = p.x < px ? -1 : 1;
            p.state = 'fly';
            p.facing = away;
            p.vx = away * rand(60, 105);
            p.vy = rand(-110, -70);
            p.t = rand(0, 0.2);
          }
        } else if (g.away && Math.abs(px - g.x) > 330 && Math.abs(g.x - (camX + W / 2)) > W / 2 + 60) {
          g.away = false; // (back while nobody's looking)
          for (const p of this.birds) if (p.g === gi) Object.assign(p, { x: p.hx, y: p.hy, state: 'peck', vx: 0, vy: 0 });
        }
      });
      for (const p of this.birds) {
        p.t += dt;
        if (p.state === 'fly') {
          p.vy -= 20 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.f = 2 + (Math.floor(p.t * 14) % 2);
          if (p.y < -30) p.state = 'gone';
        } else if (p.state === 'peck') {
          // pecking, looking about, a hop now and then
          const k = Math.floor(p.t * 2.2 + p.hx) % 7;
          p.f = k === 1 || k === 2 || k === 5 ? 1 : 0;
          if (Math.random() < dt * 0.25) {
            const to = clamp(p.x + rand(-8, 8), p.hx - 16, p.hx + 16);
            p.facing = to < p.x ? -1 : 1;
            p.x = Math.round(to);
          }
        }
      }
    }

    render(ctx, wx, oy) {
      for (const p of this.birds) {
        if (p.state === 'gone' || p.x + wx < -12 || p.x + wx > W + 12) continue;
        const c = KT().pigeon(p.look, p.f), x = Math.round(p.x - c.width / 2) + wx, y = Math.round(p.y - c.height) + oy;
        if (p.facing > 0) {
          ctx.save();
          ctx.translate(x + c.width, y);
          ctx.scale(-1, 1);
          ctx.drawImage(c, 0, 0);
          ctx.restore();
        } else ctx.drawImage(c, x, y);
      }
    }
  }

  class KingdomStreet {
    constructor(level) {
      this.level = level;
      this.time = 0;
      this.puffs = []; // chimney smoke
      this.flock = null; // birds going over
      this.flockIn = 5;
      this.quiet = false; // (you've got as far as the castle: nobody about, back in the lane or up on the bridges either)
      this.lay();
    }

    /** Where everything goes. */
    lay() {
      const Kg = NT.Kingdom, { BACK, AT, STALLS, FOUNTAIN } = Kg, T = KT();
      const houses = this.level.houses, lamps = this.level.lamps, rng = new Utils.Random(9001);
      const market = (x) => x > AT.arch && x < AT.quiet;
      // (what's at the houses' feet already: every door, the stalls, the fountain, the lamps)
      const busy = [];
      const free = (a, b) => !busy.some(([p, q]) => b > p && a < q);
      for (const h of houses) busy.push([h.x + h.art.door.x0 - 5, h.x + h.art.door.x0 + h.art.door.w + 5]);
      for (const [sx] of STALLS) busy.push([sx - 40, sx + 40]);
      busy.push([FOUNTAIN - 68, FOUNTAIN + 68]);
      for (const lx of lamps) busy.push([lx - 10, lx + 10]);
      const spot = (x0, x1, w) => { // somewhere free between x0 and x1 for something w wide
        for (let tries = 0; tries < 10 && x1 - x0 > w; tries++) {
          const x = rng.int(x0, x1 - w);
          if (free(x - 2, x + w + 2)) {
            busy.push([x - 2, x + w + 2]);
            return x;
          }
        }
        return null;
      };

      // signs over the doors you can use (the others are behind a stall: that's their shop)
      this.signs = [];
      for (const h of houses) {
        if (!h.usable || !rng.chance(0.55)) continue;
        const A = h.art, dir = rng.chance(0.5) ? 1 : -1, kind = T.SIGNS[rng.int(0, T.SIGNS.length - 1)], style = rng.int(0, 2);
        const c = T.sign(kind, style, dir, 1), post = dir > 0 ? A.posts[A.doorBay] + 4 : A.posts[A.doorBay + 1];
        this.signs.push({ x: h.x + post - (dir > 0 ? 0 : c.width), y: BACK - 65, kind, style, dir, ph: rng.range(0, 6.28) });
      }

      // awnings over some of the windows downstairs (not in the market: the stalls are its awnings); baskets of
      // flowers hung off the walls, under the upstairs (or the eaves)
      this.awnings = [];
      this.hangings = [];
      for (const h of houses) {
        const A = h.art, y0 = BACK - A.floor;
        if (!market(h.x)) {
          const c = rng.int(0, 4);
          for (const w of A.windows) if (!w.up && rng.chance(0.35)) {
            const cv = T.awning(18, c);
            this.awnings.push({ x: Math.round(h.x + w.cx - 9), y: y0 + w.y - 6, canvas: cv });
          }
        }
        if (rng.chance(0.45)) {
          const posts = A.posts.filter((_, i) => i !== A.doorBay && i !== A.doorBay + 1);
          if (posts.length) this.hangings.push({ x: h.x + posts[rng.int(0, posts.length - 1)] + 2 - 8, y: BACK - (A.floors > 1 ? 70 : 67), canvas: T.hanging(rng.int(0, 6)) });
        }
      }

      // lines strung from an upstairs window to the next house's
      this.lines = [];
      for (let i = 0; i + 1 < houses.length; i++) {
        const a = houses[i], c = houses[i + 1];
        if (a.art.floors < 2 || c.art.floors < 2 || c.x - (a.x + a.art.w) > 20) continue;
        const wa = a.art.windows.filter((w) => w.up).pop(), wc = c.art.windows.find((w) => w.up);
        if (!wa || !wc) continue;
        const x0 = Math.round(a.x + wa.cx + 7), x1 = Math.round(c.x + wc.cx - 7), w = x1 - x0;
        if (w < 24 || w > 130) continue;
        const r = rng.next();
        const kind = market(a.x) ? (r < 0.4 ? 'bunting' : r < 0.8 ? 'lanterns' : 'garland') : r < 0.55 ? 'washing' : r < 0.8 ? 'bunting' : 'garland';
        this.lines.push({ x: x0, y: BACK - a.art.floor + wa.y + 3, canvas: T.line(w, kind, i) });
      }

      // the chimneys that are going
      this.chimneys = houses.filter((h) => h.art.chimney && h.seed % 3 !== 1).map((h) => ({ x: h.x + h.art.chimney.x, y: BACK - h.art.floor + h.art.chimney.y, next: rng.range(0, 1.5) }));

      this.layGreen();
      this.layHigh();

      // the gardens: the district's wall and trees, two trees by the arch; benches, beds of flowers
      const trees = [['blossom', AT.arch - 58, 3], ['leafy', AT.arch + 4, 6], ['leafy', AT.arch + 60, 4]];
      for (let x = AT.quiet + 14, i = 0; x < AT.castle - 10; x += 50 + (i * 17) % 13, i++) trees.push([['blossom', 'leafy', 'leafy', 'blossom', 'leafy'][i % 5], x, 7 + i]);
      this.trees = trees.map(([kind, x, s]) => ({ kind, x, canvas: T.tree(kind, s) }));
      this.wall = { x: AT.quiet - 8, canvas: T.gardenWall(AT.castle - AT.quiet + 6) };
      this.beds = [[AT.quiet - 4, 22, 4], [AT.quiet + 182, 18, 5]].map(([x, w, s]) => ({ x, canvas: K().flowerbed(w, s) }));
      this.benches = [AT.quiet + 108, AT.quiet + 280];

      // by the doors: a cat here and there; something or other, a few of them
      this.cats = [];
      [2, 7, 12, 17, 22].forEach((hi, k) => {
        const h = houses[hi];
        if (!h) return;
        const x = spot(h.x + h.art.x0 + 2, h.x + h.art.x0 + h.art.wallW - 2, 16);
        if (x !== null) this.cats.push({ x, look: k % 4, pose: k % 2, ph: rng.range(0, 6) });
      });
      this.steps = [];
      const TOWN = ['fern', 'flowers', 'bush', 'broom', 'logs', 'butt', 'can', 'stool', 'bucket', 'boots', 'ladder', 'bench', 'flowers', 'fern'];
      const SHOP = ['basket', 'sacks', 'apples', 'board', 'flowers', 'butt', 'basket', 'bush', 'sacks'];
      for (const h of houses) {
        const A = h.art, x0 = h.x + A.x0 + 3, x1 = h.x + A.x0 + A.wallW - 3;
        for (let j = rng.int(1, 3); j > 0; j--) {
          const list = market(h.x) ? SHOP : TOWN;
          let kind = list[rng.int(0, list.length - 1)];
          if (kind === 'ladder' && A.floors < 2) kind = 'fern';
          const c = kind === 'bench' ? K().bench() : T.prop(kind, rng.int(0, 5)), x = spot(x0, x1, c.width);
          if (x !== null) this.steps.push({ x, canvas: c });
        }
      }

      // on the cobbles: all along, moss and leaves and cracks and puddles (off the gutter, off the pavement)
      this.decals = [];
      const add = (kind, x, y, seed = rng.int(0, 7)) => this.decals.push({ x: Math.round(x), y: Math.round(y), canvas: T.decal(kind, seed) });
      for (let x = AT.gate + 60; x < AT.castle + 760; x += rng.range(30, 80)) {
        const r = rng.next(), kind = r < 0.3 ? 'moss' : r < 0.58 ? 'leaves' : r < 0.72 ? 'crack' : r < 0.84 ? 'puddle' : r < 0.9 ? 'feather' : 'moss';
        let y = rng.int(302, KERB - 8);
        if (y > GUTTER - 7 && y < GUTTER + 8) y += 14;
        add(kind, x, y);
      }
      for (let x = AT.gate + 150; x < AT.castle + 760; x += rng.range(220, 330)) add('drain', x, GUTTER, 0);
      // ...what's fallen off the stalls and the hay
      for (const [sx, kind] of STALLS) {
        if (kind === 'flowers') for (let k = 0; k < 3; k++) add('petals', sx + rng.int(-36, 24), rng.int(300, 314));
        if (kind === 'fruit') for (let k = 0; k < 3; k++) add('apple', sx + rng.int(-40, 40), rng.int(301, 320), 0);
        if (kind === 'bread') add('straw', sx + rng.int(-30, 10), rng.int(300, 310));
      }
      for (const [kind, cx] of Kg.COVER) if (kind === 'hay' || kind === 'cart') add('straw', cx + rng.int(-34, 16), rng.int(306, 318));
      // ...petals under the blossom; the children's hopscotch where they play, a chalk drawing or two
      for (const t of this.trees) if (t.kind === 'blossom') for (let k = 0; k < 3; k++) add('petals', t.x + rng.int(-44, 30), rng.int(300, 318));
      add('hopscotch', 4556, 306, 1);
      add('chalk', 3864, 312, 1);
      add('chalk', 1490, 316, 2);
      add('chalk', 2010, 330, 3);

      // the pigeons, in their flocks
      this.flocks = new Pigeons(this.level.game, PIGEONS, 312, 338, rng);
      this.pigeons = this.flocks.birds;
      this.groups = this.flocks.groups;

      // butterflies (over the near side's planters, or the far side's flowers)
      this.flutters = [[1660, true], [3418, false], [3470, true], [4590, true], [AT.quiet + 70, false], [AT.quiet + 250, false], [AT.arch, false]].map(([x, near], i) => ({ x, near, kind: i % 4, ph: rng.range(0, 6) }));

      // close up, along the bottom (x: where it is at its own speed)
      this.close = [];
      const CLOSES = ['railing', 'box', 'ferns', 'bollards', 'pots', 'ferns', 'railing'];
      for (let x = -120; x < (AT.castle + 800) * CLOSE; x += rng.range(130, 270)) {
        const kind = CLOSES[rng.int(0, CLOSES.length - 1)];
        this.close.push({ x: Math.round(x), canvas: T.front(kind, rng.int(0, 5)) });
      }
    }

    /**
     * The green: what's in the gaps between the houses, in the gardens among them, under the arch, where the children
     * play. pieces: { x (its middle), y (the row it stands on), canvas, f (how fast it goes by), row (which of the rows
     * of grass it's stood in: js/art/kingdom-green.js) }; fronts: the ones right at the back of the street.
     */
    layGreen() {
      const { BACK, AT } = NT.Kingdom, A = G(), T = KT(), houses = this.level.houses, rng = new Utils.Random(613);
      this.pieces = A.ROWS.map(() => []);
      this.fronts = [];
      this.verges = [];
      this.hens = [];
      this.ducks = [];
      const back = (x, y, row, canvas, f = A.ROWS[row].f) => this.pieces[row].push({ x, y, canvas, f });
      const front = (x, canvas, y = BACK + 1) => this.fronts.push({ x: Math.round(x - canvas.width / 2), y: y - canvas.height, canvas });
      const verge = (x0, x1) => this.verges.push({ x: Math.round(x0) - 4, canvas: A.verge(Math.round(x1 - x0), this.verges.length) });
      const hens = (x, n) => {
        for (let k = 0; k < n; k++) this.hens.push({ look: rng.int(0, 2), home: x, x: x + rng.int(-26, 26), y: rng.int(BACK - 3, BACK + 2), facing: rng.chance(0.5) ? 1 : -1, t: rng.range(0, 9) });
      };

      // wherever there's no wall: from one house's to the next one's
      const wall = (h) => [h.x + h.art.x0, h.x + h.art.x0 + h.art.wallW];
      const open = [[AT.gate + 178, wall(houses[0])[0]]];
      for (let i = 0; i + 1 < houses.length; i++) open.push([wall(houses[i])[1], wall(houses[i + 1])[0]]);
      open.push([wall(houses[houses.length - 1])[1], AT.quiet - 8]);
      let last = -1;
      for (const [x0, x1] of open) {
        const w = Math.round(x1 - x0);
        if (w < 6) continue;
        verge(x0 + 1, x1 - 1);
        if (w > 44) continue; // (that's a garden, or the arch: below)
        const kinds = A.GAPS.filter((k) => (k === 'gate' || k === 'stones' ? w >= 20 : k === 'roses' ? w >= 24 : k === 'logs' ? w >= 17 : true));
        let k = rng.int(0, kinds.length - 1);
        if (kinds[k] === last) k = (k + 1) % kinds.length;
        last = kinds[k];
        front((x0 + x1) / 2, A.gap(last, w + 2, rng.int(0, 20)));
      }

      // the gardens
      for (const p of this.level.plots) {
        const c = (p.x0 + p.x1) / 2;
        if (p.kind === 'orchard') {
          back(c, 283, 4, A.fence(196, 'picket', 13));
          back(c - 44, 287, 4, A.hives(), 0.93);
          front(c + 54, A.fruitTree('apple', 1));
          front(c - 62, A.fruitTree('pear', 2), BACK - 1);
          front(c + 40, T.prop('ladder', 0));
          front(c + 72, T.prop('apples', 1), BACK + 2);
          front(c - 36, T.prop('basket', 0), BACK + 2);
          hens(c - 6, 4);
        } else if (p.kind === 'patch') {
          back(c - 66, 281, 4, A.sunflowers(66, 3));
          back(c + 8, 283, 4, A.patch(170, 'leek', 1));
          back(c + 30, 288, 4, A.scarecrow(), 0.93);
          back(c + 4, 290, 4, A.patch(176, 'pumpkin', 2), 0.95);
          front(c + 12, A.patch(150, 'cabbage', 3), BACK - 1);
          front(c + 78, K().well());
          front(c - 58, A.barrow(), BACK + 2);
          hens(c + 40, 2);
        } else if (p.kind === 'green') {
          back(c, 285, 4, K().statue(1));
          back(c - 62, 289, 4, A.hedge(92, 15), 0.94);
          back(c + 66, 289, 4, A.hedge(92, 15), 0.94);
          back(c, 290, 4, A.gap('roses', 34, 4), 0.95);
          front(c + 34, A.dovecote(), BACK - 2);
          front(c - 84, T.tree('blossom', 5), BACK - 2);
          front(c + 88, T.tree('blossom', 8), BACK - 2);
          front(c + 4, T.line(130, 'lanterns', 2), BACK - 52);
        }
      }

      // behind the arch: a pond, ducks on it
      back(AT.arch + 6, 290, 4, A.pond(124), 0.94);
      for (const [dx, k] of [[-22, 0], [-6, 1.4], [30, 3]]) this.ducks.push({ x: AT.arch + 6 + dx, y: 285, f: 0.94, ph: k });
      back(AT.arch - 96, 285, 4, A.fence(80, 'rail', 13));
      back(AT.arch + 92, 285, 4, A.fence(60, 'rail', 13));
      // where the children play: the old oak, and the swing on it
      const x = AT.quiet - 130, oak = A.oak();
      back(x + 34, 284, 4, A.fence(190, 'rail', 13));
      this.fronts.push({ x: x - A.OAK.foot, y: BACK - oak.height, canvas: oak });
      this.swing = { x: x - A.OAK.foot + A.OAK.bough[0], y: BACK - oak.height + A.OAK.bough[1] + 3 };
      // the elves in the next street, going about their day
      this.strollers = Array.from({ length: STROLL.n }, (_, i) => ({ look: i * 7 + 1, u: (i * STROLL.span) / STROLL.n + rng.range(-30, 30), v: rng.range(7, 13) * (rng.chance(0.5) ? 1 : -1), ph: rng.range(0, 4) }));
    }

    /** Up high: who's crossing the bridges, the lanterns hung out of the leaves, the birds on the roofs, the turrets' flags. */
    layHigh() {
      const { BACK, AT, FLOOR } = NT.Kingdom, rng = new Utils.Random(2718), houses = this.level.houses;
      this.crossers = [];
      KT().treeCity(CITY.h).bridges.forEach((b, i) => {
        for (let k = i % 3 === 1 ? 3 : 2; k > 0; k--) this.crossers.push({ b, look: rng.int(0, 59), v: rng.range(5, 9) / (b.x1 - b.x0), ph: rng.range(0, 2) });
      });
      // (in twos and threes, some low, some hardly out of the leaves; only from where there are leaves: from, how far
      // down they come there)
      const leaves = this.level.backdrop().canopy, lw = leaves.width, px = leaves.getContext('2d').getImageData(0, 0, lw, leaves.height).data;
      const under = (x) => {
        for (let y = leaves.height - 1; y > 24; y--) {
          let n = 0;
          for (let v = 0; v < 6; v++) for (let u = -2; u <= 2; u++) if (px[((y - v) * lw + ((x + u + lw) % lw)) * 4 + 3]) n++;
          if (n > 23) return y;
        }
        return 0;
      };
      this.cords = [];
      for (let i = 0, x = 30; i < CORDS.n && x < lw - 20; i++) {
        let from = 0;
        for (let k = 0; k < 40 && !from; k++, x += 3) from = under(x % lw);
        if (from) this.cords.push({ x: x % lw, from: from - 3, len: rng.int(18, Math.max(24, CORDS.low - 20 - from)), c: rng.int(0, 4), ph: rng.range(0, 6.28) });
        x += i % 3 === 2 ? rng.int(100, 150) : rng.int(18, 44);
      }
      // the birds: a row of them down the slope of a roof, or on a chimney that's not going; on the lamps; on the arch
      this.perched = [];
      const bird = (x, y, facing) => this.perched.push({ x: Math.round(x), y: Math.round(y), look: rng.int(0, 1), facing: facing || (rng.chance(0.5) ? 1 : -1), ph: rng.range(0, 9) });
      houses.forEach((h, i) => {
        const R = h.art.roof, y0 = BACK - h.art.floor;
        if (i % 2 === 0) {
          const s = h.art.turret ? (h.seed % 8 < 4 ? 1 : -1) : rng.chance(0.5) ? 1 : -1;
          let out = R.half * rng.range(0.5, 0.66);
          for (let n = rng.int(2, 5); n > 0 && out < R.half - 2; n--, out += rng.range(8, 13)) {
            let y = R.base - R.rh;
            while (y < R.base && K().roofHalf(R.base, R.half, R.rh, y) < out) y++;
            bird(h.x + R.cx + s * out, y0 + y, rng.chance(0.7) ? s : -s);
          }
        }
        if (h.art.chimney && h.seed % 3 === 1) for (const d of rng.chance(0.5) ? [-3, 4] : [1]) bird(h.x + h.art.chimney.x + d, y0 + h.art.chimney.y);
      });
      this.level.lamps.forEach((x, i) => i % 3 === 1 && bird(x + 2, BACK - 71));
      for (const d of [-41, -27, 24]) bird(AT.arch + d, FLOOR + 8 - 190 + 84 - Math.sqrt(75 * 75 - d * d) / 1.15); // (the curve of it: KingdomViews.arch)
      this.flags = houses.filter((h) => h.art.flag).map((h) => ({ x: h.x + h.art.flag.x, y: BACK - h.art.floor + h.art.flag.y, c: (h.seed * 3 + 1) % 5, ph: h.seed }));
    }

    // --- the loop ------------------------------------------------------------------------------------

    update(dt, camX, player, ambient) {
      this.time += dt;
      const BACK = NT.Kingdom.BACK;
      // smoke from the chimneys on screen (and just off it)
      if (ambient) {
        for (const c of this.chimneys) {
          if (c.x < camX - 80 || c.x > camX + W + 80) continue;
          if ((c.next -= dt) > 0) continue;
          c.next = rand(0.45, 0.8);
          this.puffs.push({ x: c.x + rand(-1, 1), y: c.y, vx: rand(-7, -3), vy: rand(-12, -8), age: 0, life: rand(4.5, 6.5) });
        }
      }
      for (const p of this.puffs) {
        p.age += dt;
        p.x += (p.vx - p.age * 0.8) * dt;
        p.y += p.vy * dt;
        p.vy *= 1 - dt * 0.12;
      }
      this.puffs = this.puffs.filter((p) => p.age < p.life);
      // birds going over, now and then
      if (this.flock) {
        this.flock.t += dt;
        if (this.flock.t > 30) this.flock = null;
      } else if (ambient && (this.flockIn -= dt) <= 0) {
        this.flockIn = rand(11, 20);
        const dir = Math.random() < 0.5 ? 1 : -1, n = 3 + Math.floor(Math.random() * 4);
        this.flock = { dir, t: 0, y: rand(26, 96), cam: camX, speed: rand(42, 60), birds: Array.from({ length: n }, (_, i) => ({ dx: -i * rand(10, 16), dy: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * rand(4, 7), ph: rand(0, 3) })) };
      }
      // the pigeons
      this.flocks.update(dt, camX, player);
      // the hens: about their garden, a step or two at a time
      for (const h of this.hens) {
        h.t += dt;
        if (Math.random() < dt * 0.3) {
          const to = clamp(h.x + rand(-12, 12), h.home - 34, h.home + 34);
          h.facing = to < h.x ? -1 : 1;
          h.x = Math.round(to);
        }
      }
    }

    // --- drawing ---------------------------------------------------------------------------------------

    /** Where a wrapped layer's column x is on the screen, if it's on it: as wrapped() has it, to the px (pad: how far off still counts). */
    column(x, f, camX, T, pad) {
      let sx = x - Math.round((((camX * f) % T) + T) % T);
      while (sx < -pad) sx += T;
      while (sx > W + pad) sx -= T;
      return sx < -pad ? null : sx;
    }

    /** Furthest off of all: the old city up on its crags, the water coming down off them. */
    renderHeights(ctx, canvas, camX, ox, oy) {
      this.level.wrapped(ctx, canvas, HEIGHTS.f, HEIGHTS.y, camX, ox, oy);
      ctx.fillStyle = '#ffffff';
      for (const w of canvas.falls) {
        const x = this.column(w.x, HEIGHTS.f, camX, canvas.width, 10);
        if (x === null) continue;
        const deep = w.y1 - w.y0;
        for (let i = 0; i < w.w * 3; i++) {
          const at = (this.time * (24 + Utils.hash2(i, 5) * 14) + Utils.hash2(i, 6) * deep) % deep, len = Math.min(5, deep - at);
          ctx.fillRect(x + (i % w.w) + ox, Math.round(w.y0 + at) + HEIGHTS.y + oy, 1, Math.ceil(len));
        }
        // (the spray, where it lands)
        for (let i = 0; i < 7; i++) {
          const t = (this.time * 0.7 + i / 7) % 1;
          ctx.fillRect(Math.round(x + w.w / 2 + (Utils.hash2(i, 9) - 0.5) * (w.w + 12 * t)) + ox, Math.round(w.y1 - t * 6) + HEIGHTS.y + oy, 1, 1);
        }
      }
    }

    /** The city up in the trees (it wraps); whoever's crossing its bridges, there and back. */
    renderSky(ctx, camX, ox, oy) {
      const c = KT().treeCity(CITY.h), t = this.time;
      this.level.wrapped(ctx, c, CITY.f, CITY.y, camX, ox, oy);
      for (const m of this.crossers) {
        const at = (t * m.v + m.ph) % 2, u = at < 1 ? at : 2 - at, x = this.column(Math.round(m.b.x0 + (m.b.x1 - m.b.x0) * u), CITY.f, camX, c.width, 6);
        if (this.gone(m, x === null || u < 0.04 || u > 0.96) || x === null) continue;
        const body = KT().mite(m.look, Math.floor(t * 5 + m.ph * 4));
        this.flip(ctx, body, x - 3 + ox, m.b.deck(u) - 9 + CITY.y + oy, at >= 1);
        ctx.fillStyle = c.rope;
        ctx.fillRect(x - 3 + ox, m.b.rail(u) + CITY.y + oy, 6, 1); // (the rope this side of them)
      }
    }

    /** The lanterns on their long cords, hung out of the great trees (drawn before the leaves: they come out from under them). */
    renderLanterns(ctx, camX, ox, oy) {
      const T = KT(), t = this.time;
      for (const l of this.cords) {
        const x = this.column(l.x, CORDS.f, camX, this.level.backdrop().canopy.width, 20);
        if (x === null) continue;
        const sway = Math.sin(t * 0.7 + l.ph) * 2.2 + Math.sin(t * 1.7 + l.ph * 2) * 0.6;
        ctx.fillStyle = '#6a6a48';
        this.cord(ctx, l.len, (q) => Math.round(x + sway * (q / l.len) ** 2) + ox, l.from + oy);
        const c = T.lantern(l.c), lx = Math.round(x + sway) + ox, y = l.from + l.len + oy, halo = T.halo(20);
        ctx.drawImage(c, lx - 5, y);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.75 + 0.2 * Math.sin(t * 2.3 + l.ph * 3);
        ctx.drawImage(halo, lx - 20, y + 7 - 20);
        ctx.restore();
      }
    }

    /** The birds sat up on the roofs, the lamps, the arch (list): looking about, a peck, a shuffle of the wings now and then. */
    renderPerched(ctx, wx, oy, arch) {
      const X = NT.Kingdom.AT.arch;
      for (const p of this.perched) {
        if (Math.abs(p.x - X) < 40 !== arch || p.x + wx < -12 || p.x + wx > W + 12) continue;
        const k = Math.floor(this.time * 1.6 + p.ph) % 23, c = KT().pigeon(p.look, k === 4 || k === 5 ? 1 : k === 12 && this.time * 6.4 % 1 < 0.5 ? 2 : 0);
        this.flip(ctx, c, Math.round(p.x - c.width / 2) + wx, p.y - 7 + oy, (k > 15 ? -p.facing : p.facing) > 0);
      }
    }

    /** One depth of sunbeams (0, behind the houses; 1, this side of them), each brightening and dimming slowly. */
    renderBeams(ctx, i, camX, ox, oy) {
      const B = BEAMS[i], view = camX * B.f, A = FA();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let n = Math.floor((view - 200) / B.every); n <= Math.floor((view + W + 200) / B.every); n++) {
        if (Utils.hash2(n, 70 + i) > B.on) continue;
        const w = 26 + Math.round(Utils.hash2(n, 71 + i) * 40), seed = (n * 7 + i) & 15, s = A.beam(w, 300, seed);
        const x = Math.round(n * B.every + Utils.hash2(n, 72 + i) * B.every * 0.6 - view - w / 2);
        if (x > W || x + s.width < 0) continue;
        const k = B.alpha * (0.75 + 0.25 * Math.sin(this.time * 0.45 + n * 1.7));
        ctx.globalAlpha = k;
        ctx.drawImage(s, x + ox, B.foot - 300 + oy);
        if (i === 1) {
          const pool = A.pool(Math.round(w * 1.8));
          ctx.globalAlpha = Math.min(1, k * 1.6);
          ctx.drawImage(pool, Math.round(x + w / 2 - pool.width / 2) + ox, B.foot - (pool.height >> 1) + oy);
        }
      }
      ctx.restore();
    }

    /** Behind the houses: the far sunbeams; birds going over. */
    renderLight(ctx, camX, ox, oy) {
      this.renderBeams(ctx, 0, camX, ox, oy);
      const F = this.flock;
      if (!F) return;
      for (const b of F.birds) {
        const x = Math.round((F.dir > 0 ? -30 : W + 30) + F.dir * (F.speed * F.t + b.dx) - (camX - F.cam) * 0.4), y = Math.round(F.y + b.dy + Math.sin(F.t * 1.3 + b.ph) * 3);
        if (x < -20 || x > W + 20) continue;
        ctx.drawImage(FA().bird(Math.floor(F.t * 9 + b.ph * 3)), x + ox, y + oy);
      }
    }

    /** The grass, from the next street's houses to the back of this one, a row at a time; what's stood in each; who's going by in the lane. */
    renderGreen(ctx, camX, ox, oy) {
      const A = G(), t = this.time, half = W / 2;
      A.rows().forEach((r, i) => {
        this.level.wrapped(ctx, r.canvas, r.f, r.y, camX, ox, oy);
        if (i === A.LANE) for (const s of this.strollers) {
          const x = Math.round((((s.u + s.v * t - camX * r.f) % STROLL.span) + STROLL.span) % STROLL.span) - 120;
          const out = x < -10 || x > W;
          if (this.gone(s, out) || out) continue;
          const c = A.walker(s.look, Math.floor(t * (3 + Math.abs(s.v) * 0.25) + s.ph) % 4);
          this.flip(ctx, c, x + ox, r.base + 4 - c.height + oy, s.v < 0);
        }
        for (const p of this.pieces[i]) {
          const x = Math.round(half + (p.x - camX - half) * p.f - p.canvas.width / 2);
          if (x < W && x + p.canvas.width > 0) ctx.drawImage(p.canvas, x + ox, p.y - p.canvas.height + oy);
        }
        if (i === 4) for (const d of this.ducks) {
          const c = A.duck(Math.floor(t * 1.4 + d.ph) % 2), x = Math.round(half + (d.x + Math.sin(t * 0.25 + d.ph) * 9 - camX - half) * d.f - c.width / 2);
          if (x < W && x + c.width > 0) this.flip(ctx, c, x + ox, d.y - c.height + oy, Math.cos(t * 0.25 + d.ph) > 0);
        }
      });
    }

    /** Whoever's going by in the distance, once it's quiet (or you're through the castle): gone, from when they're out of sight (out) - till it isn't quiet any more. */
    gone(who, out) {
      if (this.level.area !== 'town') return true;
      who.gone = this.quiet && (who.gone || out);
      return who.gone;
    }

    /** A picture, turned round the other way (or not). */
    flip(ctx, c, x, y, turned) {
      if (!turned) return ctx.drawImage(c, x, y);
      ctx.save();
      ctx.translate(x + c.width, y);
      ctx.scale(-1, 1);
      ctx.drawImage(c, 0, 0);
      ctx.restore();
    }

    /** A cord hanging down from y0, len long, its column at each row q of it across(q): drawn a straight bit at a time. */
    cord(ctx, len, across, y0) {
      for (let q = 0, from = 0, x = across(0); q <= len; q++) {
        const next = q < len ? across(q) : null;
        if (next === x) continue;
        ctx.fillRect(x, y0 + from, 1, q - from);
        from = q;
        x = next;
      }
    }

    /** The swing, on the oak where the children play: going, a little, by itself. */
    renderSwing(ctx, wx, oy) {
      const S = this.swing, a = Math.sin(this.time * 1.5) * 0.22, len = 55, x0 = S.x + wx, y0 = S.y + oy;
      if (x0 < -60 || x0 > W + 60) return;
      const sx = x0 + Math.sin(a) * len, sy = y0 + Math.cos(a) * len;
      ctx.fillStyle = '#e2d2a4';
      for (const side of [-5, 5]) this.cord(ctx, Math.round(Math.cos(a) * len), (q) => Math.round(x0 + side + Math.tan(a) * q), y0);
      ctx.fillStyle = '#24170f';
      ctx.fillRect(Math.round(sx) - 8, Math.round(sy) - 1, 17, 5);
      ctx.fillStyle = '#b07c46';
      ctx.fillRect(Math.round(sx) - 7, Math.round(sy), 15, 3);
      ctx.fillStyle = '#e4b87a';
      ctx.fillRect(Math.round(sx) - 7, Math.round(sy), 15, 1);
    }

    /** The trees in the gardens, what's stood at the back of the street, the district's wall in front of them. */
    renderGarden(ctx, camX, ox, oy) {
      const wx = -camX + ox, BACK = NT.Kingdom.BACK;
      for (const p of this.fronts) if (p.x + wx < W && p.x + p.canvas.width + wx > 0) ctx.drawImage(p.canvas, p.x + wx, p.y + oy);
      this.renderSwing(ctx, wx, oy);
      for (const t of this.trees) {
        const c = t.canvas, x = t.x - (c.width >> 1) + wx;
        if (x > W || x + c.width < 0) continue;
        ctx.drawImage(c, x, BACK - 4 - c.height + oy);
      }
      const c = this.wall.canvas;
      if (this.wall.x + wx < W && this.wall.x + c.width + wx > 0) ctx.drawImage(c, this.wall.x + wx, BACK + 1 - c.height + oy);
    }

    /** On the houses: the lines strung between them, the signs, the chimneys' smoke. */
    renderHouses(ctx, camX, ox, oy) {
      const wx = -camX + ox, T = KT();
      for (const list of [this.awnings, this.hangings, this.lines]) for (const l of list) if (l.x + wx < W && l.x + l.canvas.width + wx > 0) ctx.drawImage(l.canvas, l.x + wx, l.y + oy);
      for (const s of this.signs) {
        if (s.x + wx > W || s.x + 40 + wx < 0) continue;
        const sw = Math.sin(this.time * 1.1 + s.ph) + Math.sin(this.time * 0.37 + s.ph * 2) * 0.6;
        ctx.drawImage(T.sign(s.kind, s.style, s.dir, sw > 0.9 ? 2 : sw < -0.9 ? 0 : 1), s.x + wx, s.y + oy);
      }
      for (const f of this.flags) if (f.x + wx > -20 && f.x + wx < W) ctx.drawImage(T.pennant(f.c, Math.floor(this.time * 6 + f.ph)), f.x + wx, f.y - 3 + oy);
      this.renderPerched(ctx, wx, oy, false);
      for (const p of this.puffs) {
        const t = p.age / p.life, r = Math.min(5, 1 + Math.floor(t * 5));
        ctx.globalAlpha = 0.8 * (1 - t) * Math.min(1, p.age * 3);
        const c = T.puff(r);
        ctx.drawImage(c, Math.round(p.x - c.width / 2) + wx, Math.round(p.y - c.height / 2) + oy);
      }
      ctx.globalAlpha = 1;
    }

    /** The street: its gutter, the pavement this side, what's lying on the cobbles. */
    renderStreet(ctx, camX, ox, oy) {
      const wx = -camX + ox, T = KT(), lv = this.level;
      lv.wrapped(ctx, T.gutter(), 1, GUTTER, camX, ox, oy);
      lv.wrapped(ctx, T.kerb(360 - KERB), 1, KERB, camX, ox, oy);
      for (const d of this.decals) if (d.x + wx < W && d.x + d.canvas.width + wx > 0) ctx.drawImage(d.canvas, d.x + wx, d.y + oy);
    }

    /** By the doors (and in the district's gardens): what's stood there; the cats; butterflies over the flowers. */
    renderSteps(ctx, camX, ox, oy) {
      const wx = -camX + ox, BACK = NT.Kingdom.BACK, T = KT();
      for (const v of this.verges) if (v.x + wx < W && v.x + v.canvas.width + wx > 0) ctx.drawImage(v.canvas, v.x + wx, BACK + 6 - v.canvas.height + oy);
      for (const h of this.hens) {
        if (h.x + wx > W + 10 || h.x + wx < -10) continue;
        const k = Math.floor(h.t * 1.7) % 9, c = G().hen(h.look, k === 2 || k === 3 || k === 6 ? 2 : k === 5 ? 1 : 0);
        this.flip(ctx, c, Math.round(h.x - c.width / 2) + wx, h.y + 2 - c.height + oy, h.facing > 0);
      }
      for (const s of this.steps) if (s.x + wx < W && s.x + s.canvas.width + wx > 0) ctx.drawImage(s.canvas, s.x + wx, BACK + 2 - s.canvas.height + oy);
      for (const c of this.cats) {
        if (c.x + wx > W || c.x + 16 + wx < 0) continue;
        const f = c.pose === 0 ? Math.floor(this.time * 0.7 + c.ph) % 2 : (Math.floor(this.time * 2.5 + c.ph) % 9) % 3;
        ctx.drawImage(T.cat(c.look, c.pose, f), c.x + wx, BACK + 2 - 13 + oy);
      }
      const bench = K().bench();
      for (const x of this.benches) if (x + wx < W && x + 36 + wx > 0) ctx.drawImage(bench, x - 18 + wx, BACK + 3 - bench.height + oy);
      for (const b of this.beds) if (b.x + wx < W && b.x + b.canvas.width + wx > 0) ctx.drawImage(b.canvas, b.x + wx, BACK + 4 - b.canvas.height + oy);
      this.renderFlutters(ctx, camX, ox, oy, false);
    }

    /** The sunbeams this side of the houses, and where they land. */
    renderSun(ctx, camX, ox, oy) {
      this.renderBeams(ctx, 1, camX, ox, oy);
    }

    /** Butterflies, over the near side's flowers (near) or the far side's. */
    renderFlutters(ctx, camX, ox, oy, near) {
      const wx = -camX + ox, A = FA(), t = this.time, Kg = NT.Kingdom;
      for (const b of this.flutters) {
        if (b.near !== near || b.x + wx < -40 || b.x + wx > W + 40) continue;
        const x = b.x + Math.sin(t * 0.7 + b.ph) * 16 + Math.sin(t * 1.9 + b.ph * 2) * 5, base = near ? Kg.FLOOR - 30 : Kg.BACK - 34;
        const y = base + Math.sin(t * 1.3 + b.ph) * 6 + Math.cos(t * 0.5 + b.ph) * 4;
        ctx.drawImage(A.butterfly(b.kind, Math.floor(t * 11 + b.ph * 5)), Math.round(x) + wx, Math.round(y) + oy);
      }
    }

    /** In front of everyone: the pigeons; butterflies over the planters this side. */
    renderNear(ctx, camX, ox, oy) {
      const wx = -camX + ox;
      this.flocks.render(ctx, wx, oy);
      this.renderPerched(ctx, wx, oy, true);
      this.renderFlutters(ctx, camX, ox, oy, true);
    }

    /** Along the very bottom, close up: it goes by faster than the street. */
    renderClose(ctx, camX, ox, oy) {
      const view = camX * CLOSE;
      for (const c of this.close) {
        const x = Math.round(c.x - view) + ox;
        if (x > W || x + c.canvas.width < 0) continue;
        ctx.drawImage(c.canvas, x, 362 - c.canvas.height + oy);
      }
    }
  }

  KingdomStreet.GUTTER = GUTTER;
  KingdomStreet.KERB = KERB;
  NT.KingdomStreet = KingdomStreet;
  NT.Pigeons = Pigeons;
})(window.NT);
