/*
 * The skill tree (full screen): a dark field with the class crest on the
 * right (like a medal: a rim, a laurel wreath and the class symbol, with a
 * shine going over it now and then), the level, talent points and an XP bar
 * of triangles along the top, the selected ability's details on the left,
 * and the tree: nodes linked by lines that light up gold as you learn them.
 *
 * Mouse: point at a skill to read it, click to learn it. Keys: arrows move,
 * enter learns, esc leaves. Learning the last skill there is sets off the
 * "skill tree complete" banner, and the header says so from then on.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const T = NT.UITheme;
  const K = T.COLORS;
  const { clamp, Ease } = NT.Utils;

  // 11x11-ish pixel icons ('#' = ink)
  const ICONS = {
    fist: '..#.#.#....|.#######...|.#######...|.########..|.#######.#.|.#######.#.|..######...|..#####....|...####....|...####....',
    hourglass: '.#########.|..#######..|...#####...|....###....|.....#.....|....#.#....|...#...#...|..#.....#..|.#########.',
    heart: '.##...##.|####.####|#########|#########|.#######.|..#####..|...###...|....#....',
    boot: '...####....|...####....|...####....|...####....|...#####...|...#######.|.#########.|.#########.',
    launch: '.....#.....|....###....|...#####...|..#######..|.....#.....|.#...#...#.|.....#.....|.#...#...#.|.....#.....',
    shield: '.#######.|#########|#########|#########|.#######.|.#######.|..#####..|...###...|....#....',
    wing: '........##|......####|....######|..########|.#####.##.|####.##...|##.##.....|.#........',
    wave: '..####.....|....###....|......##...|.......##..|.......##..|......##...|....###....|..####.....',
    spark: '....#....|....#....|...###...|..#####..|#########|..#####..|...###...|....#....|....#....',
    target: '....#....|..#####..|.#..#..#.|.#.....#.|###.#.###|.#.....#.|.#..#..#.|..#####..|....#....',
    bolt: '.....###|....###.|...###..|..######|.....##.|....##..|...##...|..##....|.##.....',
    rush: '#...####..|...######.|##.######.|...######.|#..#####..|....####..',
    burst: '#...#...#|.#..#..#.|..#.#.#..|...###...|#########|...###...|..#.#.#..|.#..#..#.|#...#...#',
    sword: '........##|.......###|......###.|.....###..|....###...|.#.###....|..###.....|..##......|.#..#.....|#.........',
    swords: '#.......#|.#.....#.|..#...#..|...#.#...|....#....|...#.#...|.##...##.|.#.....#.|#.......#',
    eye: '...#####...|.##.....##.|#...###...#|#..#####..#|#...###...#|.##.....##.|...#####...',
    deflect: '#######...|#######..#|#######.##|.#####.###|..###...##|...#.....#',
    arrow: '.......###|........##|.......#.#|......#...|.....#....|....#.....|...#......|.##.......|###.......|.#........',
    arrows: '....###...###|.....##....##|....#.#...#.#|...#.....#...|..#.....#....|.#.....#.....',
    quiver: '...#.#.#.|...#.#.#.|..#######|..#######|..#######|..#######|..#######|...#####.',
    pierce: '......#.....|......#..###|......#...##|.....##..#.#|....#.#.#...|...#..##....|..#...#.....',
    orb: '...###...|..#####..|.###..##.|.##...##.|.#######.|..#####..|...###...',
    droplet: '....#....|....#....|...###...|..#####..|.#######.|.######..|.######..|..####...',
    staff: '........##.|.......####|.......####|......#.##.|.....#.....|....#......|...#.......|..#........|.#.........|#..........',
    spiral: '.#######.|#.......#|#.#####.#|#.#...#.#|#.#.#.#.#|#.#.###.#|#.#.....#|#.#######',
    beam: '###........|####.......|###########|###########|####.......|###........',
    cannon: '..........#.|..##########|############|..##########|...###....#.|..#...#.....|..#.#.#.....|..#...#.....|...###......',
    // the class symbols (the HUD emblem) and the moves
    bow: '...##......|..#..#.....|..#...#....|..#....#.#.|###########|..#....#.#.|..#...#....|..#..#.....|...##......',
    lock: '..###..|.#...#.|.#...#.|#######|###.###|###.###|#######',
    haymaker: '......###..|.....#####.|#....######|.....######|##...######|.....#####.|#.....###..',
    snap: '.........#.|.##.......#|.###...#...|..#########|...########|..........#|.........#.',
    uppercut: '...###.....|..#####..#.|..#####....|..#####..#.|...###.....|...###..#..|#..###.....|...###.....',
    dive: '#..........|.#.........|..#..#.....|...###.....|...####....|....####...|.....####..|......####.|.......###.',
    aircut: '....###....|......##...|#......##..|.#......#..|##......#..|.#......#..|#......##..|......##...|....###....',
    whirl: '...#####...|..#.....#..|.#.......#.|.#.......#.|.#.......#.|..#.....#..|...###..##.|.......###.',
    thrust: '.#.........|.##........|###########|.##........|.#.........',
    rapid: '......#....|#######....|......#....|...........|........#..|..#######..|........#..',
    volley: '.#...#...#.|.#...#...#.|.#...#...#.|###.###.###|.#...#...#.',
    wind: '..#######..|.#.......#.|.....###.#.|....#...#..|#########..|...........|.#######...|#.......#..',
    blast: '#..........|.#....#....|..########.|.##########|..########.|.#....#....|#..........',
    turret: '....#....|...###...|..#####..|...###...|....#....|.........|..#####..|.#######.',
    bubble: '..#####..|.#.....#.|#.......#|#...#...#|#..###..#|#...#...#|.#.....#.|..#####..',
    slam: '....#....|....#....|....#....|....#....|#...#...#|.#..#..#.|.........|#########',
    power: '.........#.|........###|#########.#|........###|.........#.',
  };
  const iconCache = new Map();
  function icon(name, color) {
    const key = name + color;
    let c = iconCache.get(key);
    if (!c) {
      const rows = (ICONS[name] || ICONS.spark).split('|');
      const w = Math.max(...rows.map((r) => r.length));
      const b = new NT.PixelBuffer(w, rows.length);
      const col = NT.Color.toInt(color);
      rows.forEach((r, y) => {
        for (let x = 0; x < r.length; x++) if (r[x] === '#') b.set(x, y, col);
      });
      c = b.toCanvas();
      iconCache.set(key, c);
    }
    return c;
  }

  /** A pixel line of width 1 or 2. */
  function line(ctx, x0, y0, x1, y1, color, width = 1) {
    ctx.fillStyle = color;
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), width, width);
    }
  }

  const COMPLETE_HOLD = 4.2, COMPLETE_OUT = 0.35; // the "tree complete" banner: seconds up, seconds closing

  // the class symbols (the HUD's emblem has them too)
  const SYMBOL = { fighter: 'fist', 'sword-holder': 'sword', archer: 'bow', mage: 'staff' };

  // --- the crest --------------------------------------------------------------------------
  // Behind the tree on the right, half off the screen: the class's crest, like a medal. A rim,
  // a laurel wreath tied with a bow at the bottom, and the class symbol in the middle (four
  // times the size of the HUD's). Painted once a class - and once more a bit lighter, which is
  // the shine that goes over it now and then.
  const CREST = { x: 598, y: 196, r: 128, wreath: 104, scale: 4 };
  const SHINE = { every: 7, takes: 1.5, w: 20 }; // how often it goes over (s), how long it takes (s), how wide
  const crests = new Map();

  /** A leaf on the pixel grid: from (x, y) out along ang, pointed at both ends. */
  function leaf(ctx, x, y, ang, len, wid) {
    const c = Math.cos(ang), s = Math.sin(ang), a = len / 2, b = wid / 2;
    const mx = x + c * a, my = y + s * a, R = Math.ceil(a) + 1;
    for (let py = Math.floor(my - R); py <= Math.ceil(my + R); py++) {
      for (let px = Math.floor(mx - R); px <= Math.ceil(mx + R); px++) {
        const dx = px + 0.5 - mx, dy = py + 0.5 - my;
        const u = (dx * c + dy * s) / a, v = -dx * s + dy * c;
        if (Math.abs(u) <= 1 && Math.abs(v) <= b * (1 - u * u)) ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  /** A filled triangle on the pixel grid. */
  function triangle(ctx, ax, ay, bx, by, cx, cy) {
    const side = (px, py, x0, y0, x1, y1) => (x1 - x0) * (py - y0) - (y1 - y0) * (px - x0);
    for (let py = Math.floor(Math.min(ay, by, cy)); py <= Math.ceil(Math.max(ay, by, cy)); py++) {
      for (let px = Math.floor(Math.min(ax, bx, cx)); px <= Math.ceil(Math.max(ax, bx, cx)); px++) {
        const X = px + 0.5, Y = py + 0.5;
        const d0 = side(X, Y, ax, ay, bx, by), d1 = side(X, Y, bx, by, cx, cy), d2 = side(X, Y, cx, cy, ax, ay);
        if ((d0 >= 0 && d1 >= 0 && d2 >= 0) || (d0 <= 0 && d1 <= 0 && d2 <= 0)) ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  /** The crest in one pair of colours: ink (the rim, the leaves, the bow, the symbol) and dim (the inner rim, the stems). */
  function paintCrest(symbol, ink, dim) {
    const { x: X, y: Y, r, wreath: R, scale: S } = CREST;
    const size = r * 2 + 4, ox = X - size / 2, oy = Y - size / 2;
    const c = NT.Sprite.canvas(size, size), ctx = c.getContext('2d');
    const D = (k, col) => NT.Transitions.ditherStyle(ctx, k, col);
    ctx.translate(-ox, -oy); // (painted where it goes on the screen, so its dither lines up with everything else's)
    // the rim
    ctx.fillStyle = D(0.85, ink);
    NT.VFX.fillRing(ctx, X, Y, r, 2);
    ctx.fillStyle = D(0.6, dim);
    NT.VFX.fillRing(ctx, X, Y, r - 6, 1);
    // the wreath: a branch up each side from the bottom (where their stems cross), nearly meeting at the top
    const cross = 0.14, span = 2.62, at = (side, t) => Math.PI / 2 + side * (t * (span + cross) - cross);
    for (const side of [1, -1]) {
      ctx.fillStyle = dim;
      for (let t = 0; t <= 1; t += 0.002) {
        const a = at(side, t);
        ctx.fillRect(Math.round(X + Math.cos(a) * R - 0.5), Math.round(Y + Math.sin(a) * R - 0.5), 1, 1);
      }
      ctx.fillStyle = D(0.85, ink);
      // a leaf at t along it, tilted out from the middle (out 1), in towards it (-1) or neither (0)
      const leafAt = (t, out) => {
        const a = at(side, t), nx = Math.cos(a), ny = Math.sin(a);
        const gx = -ny * side, gy = nx * side; // (the way the branch grows)
        const tilt = out * 0.62, dx = gx * Math.cos(tilt) + nx * Math.sin(tilt), dy = gy * Math.cos(tilt) + ny * Math.sin(tilt);
        leaf(ctx, X + nx * R, Y + ny * R, Math.atan2(dy, dx), 11.5 - t * 4, 5.6 - t * 2);
      };
      for (let i = 0; i < 13; i++) {
        leafAt(0.1 + i * 0.066, 1);
        leafAt(0.133 + i * 0.066, -1);
      }
      leafAt(1, 0);
    }
    // the bow, where the stems cross: two loops, two tails and the knot
    const ink1 = D(0.85, ink), by = Y + R;
    ctx.fillStyle = ink1;
    triangle(ctx, X, by, X - 9, by - 5, X - 9, by + 4);
    triangle(ctx, X, by, X + 9, by - 5, X + 9, by + 4);
    line(ctx, X - 1, by + 2, X - 6, by + 12, ink1, 2);
    line(ctx, X, by + 2, X + 5, by + 12, ink1, 2);
    ctx.fillStyle = ink;
    ctx.fillRect(X - 2, by - 2, 4, 4);
    // the class symbol (where it only goes corner to corner, the corners joined up: a staff, not a string of beads)
    const rows = ICONS[symbol].split('|'), inked = (x, y) => (rows[y] || '')[x] === '#';
    const w = Math.max(...rows.map((row) => row.length)) * S, h = rows.length * S;
    const sx = Math.round(X - w / 2), sy = Math.round(Y - h / 2);
    ctx.fillStyle = D(0.85, ink);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!inked(x, y)) continue;
        ctx.fillRect(sx + x * S, sy + y * S, S, S);
        for (const d of [-1, 1]) {
          if (inked(x + d, y + 1) && !inked(x + d, y) && !inked(x, y + 1)) ctx.fillRect(sx + (x + (d > 0 ? 1 : 0)) * S - S / 4, sy + (y + 1) * S - S / 4, S / 2, S / 2);
        }
      }
    });
    return c;
  }

  /** The class's crest (painted the first time it's wanted): { base, lit }. */
  function crest(classId, def) {
    let c = crests.get(classId);
    if (!c) {
      const bg = '#0c0a10', mix = NT.Color.mix, symbol = SYMBOL[classId] || 'fist';
      c = {
        base: paintCrest(symbol, mix(def.color, bg, 0.55), mix(def.color, bg, 0.75)),
        lit: paintCrest(symbol, mix(def.light, bg, 0.3), mix(def.light, bg, 0.55)),
      };
      crests.set(classId, c);
    }
    return c;
  }

  class SkillTreeScreen extends NT.Screen {
    constructor(game, play) {
      super(game);
      this.play = play;
      this.hero = play.hero;
      this.tree = this.hero.tree;
      this.def = this.hero.def;
      this.nodes = this.tree.nodes.map((n, i) => ({ n, i, burst: 0, shake: 0, wave: 0 }));
      this.selected = this.nodes[0];
      this.status = null;
      this.complete = null; // the banner: { time }
      this.fx = new NT.ParticleSystem(240);
      this.exitButton = this.add(new UI.SmallButton({ label: 'exit', onClick: () => this.back() }));
      this.exitButton.sound = 'back';
      this.learnButton = this.add(new UI.SmallButton({ label: 'learn \u25b6', onClick: () => this.learn(this.selected) }));
      this.learnButton.sound = 'none';
    }

    enter() {
      this.game.tweens.to(this, { open: 1 }, 0.35, { ease: Ease.outCubic });
      UI.sfx('treeOpen');
    }

    back() {
      if (this.closing) return;
      UI.sfx('close');
      this.close();
    }

    get interactive() {
      return !this.closing && this.open > 0.6;
    }

    pos(entry) {
      return { x: 204 + entry.n.col * 54, y: 196 + entry.n.row * 44 };
    }

    nodeAt(x, y) {
      for (const e of this.nodes) {
        const p = this.pos(e);
        if ((x - p.x) ** 2 + (y - p.y) ** 2 <= 14 * 14) return e;
      }
      return null;
    }

    learn(entry) {
      if (!entry || !this.interactive) return;
      const hero = this.hero, n = entry.n;
      if (hero.learn(n.id)) {
        entry.burst = 1;
        const text = n.move ? n.name + ' learned! press [' + this.moveKey(n) + '] to use it.' : n.name + ' is now level ' + hero.rank(n.id) + '.';
        this.status = { text, color: K.gold, time: 2.4 };
        this.play.onHeroChanged();
        if (hero.treeMaxed) this.celebrate();
        else UI.sfx(n.move || n.col >= 6 ? 'learnBig' : 'learn');
        return;
      }
      entry.shake = 0.3;
      UI.sfx('error');
      let why = 'you can\'t learn that.';
      const cost = hero.cost(n.id);
      if (hero.rank(n.id) >= n.max) why = 'that one is maxed out.';
      else if (!hero.unlocked(n.id)) why = 'learn a skill linked to it first.';
      else if (hero.points < cost) why = 'that takes ' + cost + ' talent point' + (cost > 1 ? 's' : '') + '. take down some enemies to level up.';
      this.status = { text: why, color: '#ff9a8a', time: 2.4 };
    }

    /** That was the last one: a wave of light through the whole tree, and a banner that says so. */
    celebrate() {
      this.complete = { time: 0 };
      UI.sfx('treeComplete');
      for (const e of this.nodes) e.wave = 0.2 + e.n.col * 0.07;
    }

    /** The banner goes after a few seconds, or when you press something. */
    dismissComplete() {
      if (this.complete && this.complete.time < COMPLETE_HOLD) this.complete.time = COMPLETE_HOLD;
    }

    /** The key a move node is used with (move 1 / 2 / 3 in tree order). */
    moveKey(n) {
      const slot = this.tree.moves.indexOf(n) + 1;
      return NT.Keybinds.label(this.game.keybinds.get('move' + slot)[0]);
    }

    update(dt) {
      super.update(dt);
      for (const e of this.nodes) {
        e.burst = Math.max(0, e.burst - dt * 1.8);
        e.shake = Math.max(0, e.shake - dt);
        if (e.wave > 0 && (e.wave -= dt) <= 0) {
          // the wave reaches this node: it flares and throws off sparks
          e.wave = 0;
          e.burst = 1;
          const p = this.pos(e);
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + Math.random() * 0.4;
            this.fx.spawn({ x: p.x, y: p.y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 20, ay: 60, drag: 2, life: 0.6, color: k % 2 ? '#ffcc4d' : '#ffffff', force: true });
          }
        }
      }
      if (this.complete) {
        const c = this.complete;
        c.time += dt;
        // gold sparks spray off the ends of the banner while it's opening
        if (c.time < 1.4 && Math.random() < dt * 50) {
          const side = Math.random() < 0.5 ? -1 : 1;
          this.fx.spawn({ x: NT.Config.width / 2 + side * NT.Utils.rand(60, 300), y: 196 + NT.Utils.rand(-30, 30), vx: side * NT.Utils.rand(20, 80), vy: -NT.Utils.rand(30, 90), ay: 90, drag: 1, life: 0.9, color: NT.Utils.pick(['#ffcc4d', '#ffe9a0', '#ffffff', this.def.light]), force: true });
        }
        if (c.time > COMPLETE_HOLD + COMPLETE_OUT) this.complete = null;
      }
      this.fx.update(dt);
      if (this.status) {
        this.status.time -= dt;
        if (this.status.time <= 0) this.status = null;
      }
      this.learnButton.enabled = this.hero.canLearn(this.selected.n.id);
    }

    layout() {
      this.exitButton.x = NT.Config.width - 16 - this.exitButton.w;
      this.exitButton.y = NT.Config.height - 24;
      this.learnButton.x = 16;
      this.learnButton.y = 296;
    }

    // --- input -------------------------------------------------------------------------

    pointerMove(x, y) {
      const cursor = super.pointerMove(x, y);
      const hit = this.interactive ? this.nodeAt(x, y) : null;
      if (hit && hit !== this.selected) {
        this.selected = hit;
        UI.sfx('hover', { pitch: 1.1 });
      }
      return hit ? 'pointer' : cursor;
    }

    /** While the banner is up, a press just puts it away (after a moment, so the last learn doesn't). */
    bannerUp() {
      const c = this.complete;
      if (!c || c.time >= COMPLETE_HOLD) return false;
      if (c.time > 0.5) this.dismissComplete();
      return true;
    }

    pointerDown(x, y) {
      if (!this.interactive) return true;
      if (this.bannerUp()) return true;
      const hit = this.nodeAt(x, y);
      if (hit) {
        this.selected = hit;
        this.learn(hit);
        return true;
      }
      return super.pointerDown(x, y);
    }

    key(code) {
      if (!this.interactive) return true;
      if (this.bannerUp()) return true;
      const dirs = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
      if (dirs[code]) {
        const [dx, dy] = dirs[code];
        const cur = this.pos(this.selected);
        let best = null, score = Infinity;
        for (const e of this.nodes) {
          if (e === this.selected) continue;
          const p = this.pos(e);
          const along = (p.x - cur.x) * dx + (p.y - cur.y) * dy;
          if (along <= 0) continue;
          const s = along + (Math.abs((p.x - cur.x) * dy) + Math.abs((p.y - cur.y) * dx)) * 2;
          if (s < score) { score = s; best = e; }
        }
        if (best) {
          this.selected = best;
          UI.sfx('hover', { pitch: 1.1 });
        }
        return true;
      }
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
        this.learn(this.selected);
        return true;
      }
      if (code === 'Escape') {
        this.back();
        return true;
      }
      return true;
    }

    // --- drawing --------------------------------------------------------------------------

    render(ctx) {
      const a = clamp(this.open, 0, 1);
      if (a <= 0.01) return;
      const W = NT.Config.width, H = NT.Config.height;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#0c0a10';
      ctx.fillRect(0, 0, W, H);
      NT.Transitions.ditherFade(ctx, 0.25, NT.Color.mix(this.def.color, '#0c0a10', 0.8));
      this.renderCrest(ctx);
      this.renderHeader(ctx);
      this.renderEdges(ctx);
      this.renderNodes(ctx);
      this.renderInfo(ctx);
      for (const w of this.widgets) if (w.visible) w.render(ctx, this.game.input.pointer);
      NT.Fonts.small.draw(ctx, '[click] learn   [esc] exit', W - 70, H - 20, { color: K.textFaint, align: 'right' });
      this.renderComplete(ctx);
      if (a >= 0.99) this.fx.render(ctx, 0, 0, 0); // (particles reset the alpha, so not while fading)
      ctx.restore();
    }

    /** "skill tree complete!": a dark band with gold edges that opens out of a line across the tree. */
    renderComplete(ctx) {
      const c = this.complete;
      if (!c) return;
      const W = NT.Config.width, cy = 196;
      const open = Ease.outCubic(clamp(c.time / 0.3, 0, 1)) * (1 - Ease.inCubic(clamp((c.time - COMPLETE_HOLD) / COMPLETE_OUT, 0, 1)));
      if (open <= 0) return;
      const h = Math.max(2, Math.round(72 * open)), y = cy - (h >> 1);
      ctx.fillStyle = '#0c0a10';
      ctx.fillRect(0, y, W, h);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.5, NT.Color.mix(this.def.color, '#0c0a10', 0.65)) || '#0c0a10';
      ctx.fillRect(0, y, W, h);
      ctx.fillStyle = K.gold;
      ctx.fillRect(0, y - 2, W, 2);
      ctx.fillRect(0, y + h, W, 2);
      // a glint running along each edge
      const gx = Math.round(((c.time * 420) % (W + 80)) - 40);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx, y - 2, 24, 2);
      ctx.fillRect(W - gx - 24, y + h, 24, 2);
      if (open < 0.9) return;
      const big = NT.Fonts.large, small = NT.Fonts.small;
      big.draw(ctx, 'skill tree complete!', W / 2, cy - 27, { color: K.gold, align: 'center', shadow: K.ink, shadowX: 0, shadowY: 2 });
      small.draw(ctx, 'you unlocked everything and maxed out every single skill.', W / 2, cy + 1, { color: '#ffffff', align: 'center' });
      small.draw(ctx, 'there is nothing left to learn. (in here.)', W / 2, cy + 15, { color: this.def.light, align: 'center' });
    }

    /** The class crest, and now and then a shine going over it, corner to corner (a band of the lighter one). */
    renderCrest(ctx) {
      const c = crest(this.hero.classId, this.def), size = c.base.width;
      const ox = CREST.x - size / 2, oy = CREST.y - size / 2;
      ctx.drawImage(c.base, ox, oy);
      const k = (this.time % SHINE.every) / SHINE.takes;
      if (k >= 1) return;
      const p = Math.round(-SHINE.w + k * (size * 2 + SHINE.w)); // (the band: where x + y is from p to p + w)
      for (let y = 0; y < size; y++) {
        const x0 = Math.max(0, p - y), x1 = Math.min(size, p + SHINE.w - y);
        if (x1 > x0) ctx.drawImage(c.lit, x0, y, x1 - x0, 1, ox + x0, oy + y, x1 - x0, 1);
      }
    }

    renderHeader(ctx) {
      const hero = this.hero;
      const small = NT.Fonts.small, big = NT.Fonts.large;
      big.draw(ctx, 'skill tree', 16, 10, { color: '#d8d0e8' });
      small.draw(ctx, this.tree.title, 17, 32, { color: this.def.light });
      if (hero.treeMaxed) small.draw(ctx, 'complete: everything unlocked and maxed out.', 17, 44, { color: K.gold });
      // level | talents
      const cx = 360;
      small.draw(ctx, 'level', cx - 52, 12, { color: K.textDim, align: 'right' });
      big.draw(ctx, String(hero.level), cx - 46, 6, { color: '#ffffff' });
      ctx.fillStyle = K.panelEdge;
      ctx.fillRect(cx, 8, 1, 18);
      big.draw(ctx, String(hero.points), cx + 10, 6, { color: hero.points ? K.gold : K.textDim });
      small.draw(ctx, hero.points === 1 ? 'talent' : 'talents', cx + 14 + big.measure(String(hero.points)), 12, { color: K.textDim });
      // xp: a row of triangles
      const n = 28, x0 = cx - 104, y0 = 32;
      const k = hero.xp / hero.xpNeeded;
      for (let i = 0; i < n; i++) {
        const lit = i / n < k;
        ctx.fillStyle = lit ? '#e2483c' : '#3a2a30';
        const x = x0 + i * 7.5;
        ctx.fillRect(Math.round(x), y0, 5, 1);
        ctx.fillRect(Math.round(x) + 1, y0 + 1, 3, 1);
        ctx.fillRect(Math.round(x) + 2, y0 + 2, 1, 1);
      }
      small.draw(ctx, String(hero.xp), x0 - 6, y0 - 2, { color: K.textDim, align: 'right' });
      small.draw(ctx, String(hero.xpNeeded), x0 + n * 7.5 + 4, y0 - 2, { color: K.textDim });
    }

    edgeColor(a, b) {
      const ra = this.hero.rank(a), rb = this.hero.rank(b);
      if (ra && rb) return '#ffcc4d';
      if (ra) return '#8a7a5a';
      return '#3a3248';
    }

    renderEdges(ctx) {
      for (const [a, b] of this.tree.edges) {
        const ea = this.nodes.find((e) => e.n.id === a), eb = this.nodes.find((e) => e.n.id === b);
        const pa = this.pos(ea), pb = this.pos(eb);
        const color = this.edgeColor(a, b);
        line(ctx, pa.x, pa.y, pb.x, pb.y, color, color === '#ffcc4d' ? 2 : 1);
      }
    }

    renderNodes(ctx) {
      const hero = this.hero;
      for (const e of this.nodes) {
        const p = this.pos(e);
        const n = e.n;
        const rank = hero.rank(n.id);
        const can = hero.canLearn(n.id);
        const open = hero.unlocked(n.id);
        const jitter = e.shake > 0 ? Math.round(Math.sin(e.shake * 80) * 2) : 0;
        const x = p.x + jitter, y = p.y;
        let fill = '#18141e', ring = '#4a4058', ink = '#5a5068';
        if (rank) { fill = '#3a2a12'; ring = '#ffcc4d'; ink = '#ffe9a0'; }
        else if (can) { fill = '#2a2232'; ring = Math.floor(this.time * 3) % 2 ? '#ffffff' : '#d8d0e8'; ink = '#ffffff'; }
        else if (open) { fill = '#221c2a'; ring = '#a99db4'; ink = '#c9c0d8'; }
        if (rank) {
          ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.5, '#7a5a1a');
          NT.VFX.fillRing(ctx, x, y, 16, 3);
        }
        if (n.move) {
          // moves wear an extra ring in the class colour
          ctx.fillStyle = rank ? this.def.light : this.def.color;
          NT.VFX.fillRing(ctx, x, y, 15, 2);
        }
        ctx.fillStyle = fill;
        NT.VFX.fillRing(ctx, x, y, 11, 11);
        ctx.fillStyle = ring;
        NT.VFX.fillRing(ctx, x, y, 12, 2);
        const ic = icon(n.icon, ink);
        ctx.drawImage(ic, Math.round(x - ic.width / 2), Math.round(y - ic.height / 2));
        if (e === this.selected) {
          ctx.fillStyle = '#ffffff';
          const r = 16, sp = Math.floor(this.time * 8) % 4;
          for (let k = 0; k < 8; k++) {
            if ((k + sp) % 2) continue;
            const ang = (k * Math.PI) / 4;
            ctx.fillRect(Math.round(x + Math.cos(ang) * r), Math.round(y + Math.sin(ang) * r), 2, 2);
          }
        }
        // level pips
        for (let k = 0; k < n.max; k++) {
          ctx.fillStyle = k < rank ? '#ffcc4d' : '#3a3248';
          ctx.fillRect(Math.round(x - (n.max * 4 - 1) / 2 + k * 4), y + 15, 3, 2);
        }
        if (e.burst > 0) {
          ctx.fillStyle = NT.Transitions.ditherStyle(ctx, e.burst, '#fff0a0') || '#fff0a0';
          NT.VFX.fillRing(ctx, x, y, 12 + (1 - e.burst) * 18, 2);
        }
      }
    }

    renderInfo(ctx) {
      const hero = this.hero, n = this.selected.n;
      const small = NT.Fonts.small, big = NT.Fonts.large;
      const x = 16, y = 70, w = 150;
      const rank = hero.rank(n.id);
      let ty = y;
      ty += big.drawWrapped(ctx, n.name, x, ty, w + 20, { color: '#ffffff', lineHeight: 18 });
      small.draw(ctx, n.move ? 'move' : 'ability level', x, ty + 4, { color: n.move ? this.def.light : K.gold });
      small.draw(ctx, rank + '/' + n.max, x + w, ty + 4, { color: K.gold, align: 'right' });
      ty += 18;
      ty += small.drawWrapped(ctx, n.text, x, ty, w, { color: K.text, lineHeight: 11 });
      ty += 6;
      if (n.move) {
        const def = NT.Abilities.get(n.move);
        const bits = ['key [' + this.moveKey(n) + ']', def.cd + 's cooldown'];
        ty += small.drawWrapped(ctx, bits.join('   '), x, ty, w, { color: this.def.light, lineHeight: 11 });
        ty += 4;
      }
      const cost = hero.cost(n.id);
      const pts = cost + ' talent point' + (cost > 1 ? 's' : '');
      let state = 'learn it for ' + pts + (n.max > 1 ? ' a level.' : '.');
      let color = K.textDim;
      if (rank >= n.max) { state = 'maxed out.'; color = K.gold; }
      else if (!hero.unlocked(n.id)) { state = 'locked. learn a skill linked to it first. (' + pts + ')'; color = '#8a7e96'; }
      else if (hero.points < cost) { state = 'needs ' + pts + '. level up first.'; color = '#8a7e96'; }
      if ((n.flag || n.move) && rank) state = (n.move ? 'learned. ' : 'active. ') + (rank < n.max ? state : '');
      small.drawWrapped(ctx, state, x, ty, w, { color, lineHeight: 11 });
      if (this.status) small.drawWrapped(ctx, this.status.text, x, 318, 170, { color: this.status.color, lineHeight: 10 });
    }
  }

  SkillTreeScreen.icon = icon;
  SkillTreeScreen.SYMBOL = SYMBOL;
  NT.SkillTreeScreen = SkillTreeScreen;
})(window.NT);
