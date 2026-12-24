/*
 * The facility: layout, collision, flickering lights, ambient bits
 * (steam, bubbles, sparks from the broken light) and the things you can
 * interact with. Art comes from js/art/facility-art.js.
 *
 * The training room ends at a bulkhead whose door you have to break. Past
 * it, three sections (security, the robot bay, the junction) each end in a
 * security shutter that only opens once its guards and robots are down;
 * the junction's is the blast door to the main hallway. The hallway is a
 * section too (long, with a shutter at its far end), and past it is the
 * main room: big, dark, empty - apart from a vent low in its end wall.
 * The door and the shutters are added to `solids` by js/game/play/breakout.js.
 */
(function (NT) {
  'use strict';

  const { rand, pick, noise1, clamp } = NT.Utils;
  const { Lighting } = NT;

  const LAYOUT = {
    width: 5600, floor: 300, minX: 24, maxX: 5468,
    wake: { x: 152 },
    pod: { x: 64 },
    monitors: { x: 246, y: 176 },
    rack: { x: 372 },
    crates: [
      { x: 420, y: 276, w: 24, h: 24 }, { x: 444, y: 276, w: 24, h: 24 }, { x: 432, y: 252, w: 24, h: 24 },
      // the robot bay (stacked up by the far shutter, out of the robots' way) and the junction (cover)
      { x: 2524, y: 276, w: 24, h: 24 }, { x: 2548, y: 276, w: 24, h: 24 }, { x: 2536, y: 252, w: 24, h: 24 },
      { x: 2992, y: 276, w: 24, h: 24 }, { x: 3016, y: 276, w: 24, h: 24 },
      // a couple in the hallway to duck behind
      { x: 4300, y: 276, w: 24, h: 24 }, { x: 4324, y: 276, w: 24, h: 24 },
    ],
    catwalk: { x: 560, y: 250, w: 200 },
    catwalk2: { x: 2200, y: 250, w: 180 },
    tanks: [{ x: 586, content: 'blob' }, { x: 640, content: 'duck' }, { x: 694, content: 'empty' }],
    training: { x0: 840, x1: 1196 },
    dummy: { x: 1012 },
    console: { x: 1110 },
    // the wall at the end of the training room, and the door in it (the gap under the lintel)
    bulkhead: { x: 1256, w: 32, lintel: 234 },
    door: { x: 1260, w: 24 },
    sections: [
      { id: 'security', x0: 1288, x1: 1892, checkpoint: 1336 },
      { id: 'bay', x0: 1912, x1: 2588, checkpoint: 1956 },
      { id: 'junction', x0: 2608, x1: 3236, checkpoint: 2654 },
      { id: 'hallway', x0: 3268, x1: 4840, checkpoint: 3316 },
    ],
    gates: [
      { section: 'security', x: 1892, w: 20, kind: 'gate' },
      { section: 'bay', x: 2588, w: 20, kind: 'gate' },
      { section: 'junction', x: 3236, w: 32, kind: 'blast' },
      { section: 'hallway', x: 4840, w: 20, kind: 'gate' },
    ],
    booth: { x: 1388 },
    detector: { x: 1548 },
    lockers: { x: 1704 },
    docks: [{ x: 2090 }, { x: 2470 }, { x: 3168 }, { x: 3990 }],
    hallway: { x: 3268, x1: 4840, lamps: [3318, 3486, 3654, 3822, 4158, 4494, 4662, 4800] },
    // the main room: lights off until you walk in; the vent is in the end wall, down by the floor
    mainRoom: { x0: 4860, x1: 5468, checkpoint: 4790, vent: { y: 276, h: 24 }, wall: 40 },
    beacons: [1316, 1940, 2636, 3300],
    lights: [
      { x: 150, mode: 'broken' },
      { x: 390, mode: 'stable' },
      { x: 660, mode: 'buzz' },
      { x: 930, mode: 'stable' },
      { x: 1110, mode: 'stable' },
      { x: 1410, mode: 'stable' },
      { x: 1630, mode: 'buzz' },
      { x: 1810, mode: 'stable' },
      { x: 2010, mode: 'stable' },
      { x: 2250, mode: 'stable' },
      { x: 2480, mode: 'buzz' },
      { x: 2720, mode: 'stable' },
      { x: 2910, mode: 'stable' },
      { x: 3090, mode: 'broken' },
      { x: 3200, mode: 'stable' },
      { x: 4980, mode: 'stable', room: 'main' },
      { x: 5170, mode: 'buzz', room: 'main' },
      { x: 5360, mode: 'stable', room: 'main' },
    ],
  };

  const MONITOR_LINES = [
    ['subject 001', 'status: awake', 'expected: never'],
    ['vitals: yes', 'mouth: none', 'nose: none'],
    ['class: chosen', 'weapon: basic', 'odds: unclear'],
  ];

  class Facility {
    constructor(game) {
      this.game = game;
      this.L = LAYOUT;
      this.width = LAYOUT.width;
      this.floor = LAYOUT.floor;
      this.minX = LAYOUT.minX;
      this.maxX = LAYOUT.maxX;
      const F = LAYOUT.floor, B = LAYOUT.bulkhead;
      this.solids = [
        { x: 0, y: F, w: LAYOUT.width, h: 80 },
        { x: -40, y: -200, w: LAYOUT.minX + 40, h: 600 },
        { x: LAYOUT.maxX, y: -200, w: 80, h: 600 },
        { x: B.x, y: -200, w: B.w, h: B.lintel + 200 }, // the bulkhead above its door
      ].concat(LAYOUT.crates.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })));
      this.platforms = [LAYOUT.catwalk, LAYOUT.catwalk2].map((c) => ({ x: c.x, y: c.y, w: c.w }));
      this.time = 0;
      this.power = 1; // 0 = lights out (the cutscene turns them on)
      this.lights = LAYOUT.lights.map((l, i) => ({ x: l.x, mode: l.mode, room: l.room || null, on: !l.room, level: 1, seed: i * 7.3, burst: 0, wait: rand(1, 4) }));
      this.mainLit = false; // the main room's lights (they come on when you walk in)
      this.particles = new NT.ParticleSystem(260);
      this.bg = NT.FacilityArt.paint(LAYOUT);
      this.fixtureOn = NT.FacilityArt.fixture(true);
      this.fixtureOff = NT.FacilityArt.fixture(false);
      this.lightLayer = new Lighting.LightLayer(NT.Config.width, NT.Config.height);
      this.glow = {
        tube: Lighting.glow(150, '#c8d6ff', 6, 1.2),
        pool: Lighting.glow(80, '#b8c8f0', 5),
        green: Lighting.glow(60, '#58e08c', 5),
        screen: Lighting.glow(40, '#58e08c', 4),
        red: Lighting.glow(54, '#ff4a3a', 4),
        bloom: Lighting.glow(20, '#dfe8ff', 3),
        hero: Lighting.glow(46, '#8a86a8', 4),
      };
      this.monitorPage = 0;
    }

    get quality() {
      return this.game.quality;
    }

    /** Lights: 'stable' rarely blinks, 'buzz' stutters, 'broken' mostly dies and sparks. */
    updateLights(dt) {
      for (const l of this.lights) {
        let target = l.on && this.power > 0 ? 1 : 0;
        if (target && this.quality.effects) {
          l.wait -= dt;
          if (l.wait <= 0 && l.burst <= 0) {
            l.burst = l.mode === 'broken' ? rand(0.4, 1.4) : rand(0.08, 0.3);
            l.wait = l.mode === 'stable' ? rand(5, 11) : l.mode === 'buzz' ? rand(1.2, 3.5) : rand(0.6, 2);
            if (l.mode !== 'stable') this.game.audio.play('flicker', { pitch: rand(0.9, 1.1) });
          }
          if (l.burst > 0) {
            l.burst -= dt;
            target = noise1(this.time * 38 + l.seed, l.seed) > (l.mode === 'broken' ? 0.55 : 0.4) ? 1 : 0.05;
            if (l.mode === 'broken' && target > 0.5 && Math.random() < dt * 8) this.sparkFrom(l.x);
          } else if (l.mode === 'broken') {
            target = 0.12 + noise1(this.time * 3 + l.seed, 2) * 0.2;
          }
        }
        l.level = target;
      }
    }

    sparkFrom(x) {
      for (let i = 0; i < 5; i++) {
        this.particles.spawn({ x: x + rand(-14, 14), y: 42, vx: rand(-40, 40), vy: rand(10, 60), ay: 400, life: rand(0.3, 0.7), colors: ['#ffffff', '#ffe27a', '#ff9a3a'], size: 1, layer: 1, force: true });
      }
      this.game.audio.play('zap', { pitch: rand(0.8, 1.2) });
    }

    update(dt) {
      this.time += dt;
      this.updateLights(dt);
      this.particles.density = this.quality.particleDensity;
      this.particles.update(dt);
      if (!this.quality.ambient) return;
      const L = this.L;
      // steam from a pipe joint, bubbles in the tanks, goo dripping from the pod
      if (Math.random() < dt * 4) {
        this.particles.spawn({ x: 838 + rand(-2, 2), y: 100, vx: rand(4, 14), vy: -rand(8, 20), drag: 0.6, life: rand(0.8, 1.6), colors: ['#c8ccd8', '#9a9fb0', '#6a7080'], size: 2, layer: 0 });
      }
      if (Math.random() < dt * 5) {
        const t = pick(L.tanks);
        this.particles.spawn({ x: t.x + rand(6, 24), y: this.floor - 10, vy: -rand(18, 34), life: rand(1, 1.8), colors: ['#9ff0c0', '#6ad09a'], size: 1, layer: 1 });
      }
      if (Math.random() < dt * 1.2) {
        this.particles.spawn({ x: L.pod.x + rand(8, 36), y: this.floor - 82, vy: rand(20, 40), ay: 200, life: 0.5, color: '#5ad08a', size: 1, layer: 1, floor: this.floor - 1 });
      }
      if (Math.random() < dt * 0.25) this.monitorPage = (this.monitorPage + 1) % MONITOR_LINES.length;
    }

    /** Back layer: the wall, light fixtures, screens. */
    renderBack(ctx, ox, oy) {
      const W = NT.Config.width;
      const sx = Math.max(0, Math.floor(-ox));
      ctx.drawImage(this.bg, sx, 0, W + 2, NT.Config.height, sx + ox, oy, W + 2, NT.Config.height);
      for (const l of this.lights) {
        ctx.drawImage(l.level > 0.5 ? this.fixtureOn : this.fixtureOff, Math.round(l.x - 20 + ox), 34 + oy);
      }
      this.renderScreens(ctx, ox, oy);
      this.particles.render(ctx, ox, oy, 0);
    }

    renderScreens(ctx, ox, oy) {
      if (this.power <= 0) return;
      const M = this.L.monitors;
      const font = NT.Fonts.small;
      const t = this.time;
      const lines = MONITOR_LINES[this.monitorPage];
      ctx.save();
      ctx.beginPath();
      ctx.rect(M.x + 6 + ox, M.y + 34 + oy, 64, 22);
      ctx.clip();
      lines.forEach((line, i) => font.draw(ctx, line, M.x + 8 + ox, M.y + 35 + i * 7 + oy, { color: '#4ef08a' }));
      ctx.restore();
      // three small screens: a heartbeat, bars, a blinking cursor
      ctx.fillStyle = '#4ef08a';
      for (let i = 0; i < 27; i++) {
        const x = M.x + 7 + i, phase = (i + Math.floor(t * 20)) % 27;
        const h = phase === 8 ? -7 : phase === 9 ? 4 : phase === 10 ? -3 : 0;
        ctx.fillRect(x + ox, M.y + 17 + h + oy, 1, 1);
      }
      for (let i = 0; i < 5; i++) {
        const h = 2 + Math.round(noise1(t * 2 + i, i) * 12);
        ctx.fillRect(M.x + 44 + i * 5 + ox, M.y + 26 - h + oy, 3, h);
      }
      if (Math.floor(t * 2) % 2) ctx.fillRect(M.x + 78 + ox, M.y + 20 + oy, 4, 6);
      ctx.fillStyle = '#ff4a3a';
      if (Math.floor(t * 1.5) % 2) font.draw(ctx, '!!', M.x + 82 + ox, M.y + 41 + oy, { color: '#ff4a3a' });
    }

    /** Console screen: what the dummy is set to and how hard it's being hit. */
    renderConsole(ctx, ox, oy, dummy) {
      if (this.power <= 0) return;
      const x = this.L.console.x + 4 + ox, y = this.floor - 37 + oy;
      const font = NT.Fonts.small;
      const mode = { bag: 'bag', fight: 'fight', shoot: 'shoot' }[dummy.mode];
      font.draw(ctx, mode, x + 1, y + 1, { color: dummy.mode === 'bag' ? '#4ef08a' : '#ffb04a' });
      ctx.fillStyle = '#4ef08a';
      const bar = Math.min(16, Math.round(dummy.dps / 4));
      ctx.fillRect(x + 1, y + 9, bar, 1);
    }

    /** The light everything gets before the lamps: the main room is dark until its lights come on. */
    ambient(ox) {
      if (this.power <= 0) return '#141220';
      if (this.mainLit) return '#5a5470';
      const k = clamp((-ox + NT.Config.width - this.L.mainRoom.x0) / NT.Config.width, 0, 1);
      return k > 0 ? NT.Color.mix('#5a5470', '#0c0b14', k * 0.92) : '#5a5470';
    }

    renderLighting(ctx, ox, oy, extras) {
      const L = this.lightLayer;
      const fx = this.quality.effects;
      L.begin(this.ambient(ox));
      for (const l of this.lights) {
        if (l.level <= 0.02) continue;
        L.add(this.glow.tube, l.x + ox, 70 + oy, l.level);
        L.add(this.glow.pool, l.x + ox, this.floor - 24 + oy, l.level * 0.8);
      }
      const P = this.L;
      L.add(this.glow.green, P.pod.x + 22 + ox, this.floor - 40 + oy, 0.75);
      for (const t of P.tanks) L.add(this.glow.green, t.x + 15 + ox, this.floor - 36 + oy, 0.6);
      if (this.power > 0) {
        L.add(this.glow.screen, P.monitors.x + 40 + ox, P.monitors.y + 40 + oy, 0.7);
        L.add(this.glow.screen, P.console.x + 12 + ox, this.floor - 32 + oy, 0.8);
      }
      L.add(this.glow.red, P.bulkhead.x + 16 + ox, this.floor - 84 + oy, 0.5 + Math.sin(this.time * 4) * 0.3); // the exit sign
      // the hallway's pillar lamps
      for (const x of P.hallway.lamps) {
        if (x + ox < -120 || x + ox > NT.Config.width + 120) continue;
        L.add(this.glow.pool, x + ox, 66 + oy, 0.8);
        L.add(this.glow.pool, x + ox, this.floor - 18 + oy, 0.5);
      }
      if (extras) for (const e of extras) L.add(e.glow || this.glow.hero, e.x + ox, e.y + oy, e.k);
      L.apply(ctx);
      if (fx) {
        for (const l of this.lights) if (l.level > 0.5) Lighting.bloom(ctx, this.glow.bloom, l.x + ox, 40 + oy, 0.45 * l.level);
      }
      this.particles.render(ctx, ox, oy, 1);
    }
  }

  Facility.LAYOUT = LAYOUT;
  NT.Facility = Facility;
})(window.NT);
