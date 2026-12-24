/*
 * Things that fly: arrows, waves (the fighter's shockwave kick, the sword
 * holder's sword beam and air cut, the mage's slam), the arrow storm and the
 * volley, the wind arrow, the dummy's orbs, and arrows lying around waiting
 * to be picked up. Each has update(dt) -> alive, render(ctx, ox, oy) and
 * optionally renderGlow(ctx, ox, oy).
 */
(function (NT) {
  'use strict';

  const { rand, clamp, pick } = NT.Utils;
  const { overlaps } = NT.Physics;

  /** Does the segment (x0,y0)-(x1,y1) touch the rect? (sampled; projectiles are fast) */
  function segmentHits(x0, y0, x1, y1, r) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 3));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { x, y };
    }
    return null;
  }

  function solidAt(level, x, y) {
    if (y >= level.floor) return true;
    return level.solids.some((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h);
  }

  /** Draw an arrow as a 1px shaft with a head and fletching at any angle. */
  function drawArrow(ctx, x, y, angle, ox, oy, glow) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const len = 11;
    ctx.fillStyle = glow ? '#e8ffe8' : '#c9a06a';
    for (let i = 0; i < len; i++) ctx.fillRect(Math.round(x + ox - dx * i), Math.round(y + oy - dy * i), 1, 1);
    ctx.fillStyle = glow ? '#ffffff' : '#a8b2c0';
    ctx.fillRect(Math.round(x + ox), Math.round(y + oy), 1, 1);
    ctx.fillRect(Math.round(x + ox - dx - dy), Math.round(y + oy - dy + dx), 1, 1);
    ctx.fillRect(Math.round(x + ox - dx + dy), Math.round(y + oy - dy - dx), 1, 1);
    ctx.fillStyle = '#e4e8ee';
    const tx = x - dx * (len - 1), ty = y - dy * (len - 1);
    ctx.fillRect(Math.round(tx + ox - dy), Math.round(ty + oy + dx), 1, 1);
    ctx.fillRect(Math.round(tx + ox + dy), Math.round(ty + oy - dx), 1, 1);
  }

  class Arrow {
    constructor(play, owner, o) {
      this.play = play;
      this.owner = owner;
      const a = (o.angle || 0) * Math.PI / 180;
      this.x = o.x;
      this.y = o.y;
      this.dir = o.dir;
      this.vx = o.dir * o.speed * Math.cos(a);
      this.vy = o.speed * Math.sin(a);
      this.gravity = o.gravity;
      this.dmg = o.dmg;
      this.power = o.power; // (skill) power shot: gold
      this.full = o.full || o.power;
      this.pierce = o.pierce;
      this.storm = o.storm;
      this.hit = new Set();
      this.time = 0;
      this.trail = [];
    }

    update(dt) {
      const play = this.play;
      this.time += dt;
      const x0 = this.x, y0 = this.y;
      this.vy += this.gravity * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.full) {
        this.trail.push({ x: this.x, y: this.y, t: 0 });
        if (this.trail.length > 8) this.trail.shift();
      }
      for (const t of play.targets()) {
        if (this.hit.has(t)) continue;
        const p = segmentHits(x0, y0, this.x, this.y, t.hurtbox());
        if (!p) continue;
        this.hit.add(t);
        const close = Math.abs(this.owner.x - t.x) < 70;
        this.owner.strikeTarget(t, this.dmg, {
          point: p, kb: this.full ? 120 : 50, hitstop: this.full ? 0.07 : 0.035, heavy: this.full,
          sound: 'arrowHit', dir: this.dir, close,
        });
        if (this.storm) play.arrowStorm(this.owner, t);
        if (!this.pierce) {
          if (t.stick) t.stick(p, this.dir);
          return false;
        }
      }
      // walls, crates, the floor
      if (solidAt(play.level, this.x, this.y)) {
        play.vfx.dust(this.x, this.y, 3, { spread: 2, up: 12 });
        play.vfx.burst(this.x, this.y, 4, 4, '#ffffff', 0.08);
        this.game().audio.play('arrowThunk');
        play.dropArrow(this.x - Math.sign(this.vx) * 2, Math.min(this.y, play.level.floor), this.dir, Math.atan2(this.vy, this.vx));
        return false;
      }
      return this.time < 3 && this.x > -50 && this.x < play.level.width + 50;
    }

    game() {
      return this.play.game;
    }

    render(ctx, ox, oy) {
      drawArrow(ctx, this.x, this.y, Math.atan2(this.vy, this.vx), ox, oy, false);
    }

    renderGlow(ctx, ox, oy) {
      if (!this.full) return;
      ctx.fillStyle = this.power ? '#ffe27a' : '#9ee8a2';
      this.trail.forEach((p, i) => {
        if (i % 2 || this.power) ctx.fillRect(Math.round(p.x + ox), Math.round(p.y + oy), 1, this.power ? 2 : 1);
      });
      drawArrow(ctx, this.x, this.y, Math.atan2(this.vy, this.vx), ox, oy, true);
    }
  }

  /** An arrow lying around (or stuck in the floor) waiting to be picked up. */
  class FloorArrow {
    constructor(play, x, y, dir, angle) {
      this.play = play;
      this.x = x;
      this.y = y;
      this.dir = dir || 1;
      this.angle = angle;
      this.vy = 0;
      this.resting = false;
      this.time = 0;
      // where it lands: the first surface below
      const L = play.level;
      let ground = L.floor;
      for (const s of L.solids) if (x >= s.x && x < s.x + s.w && s.y >= y - 1 && s.y < ground) ground = s.y;
      for (const p of L.platforms) if (x >= p.x && x < p.x + p.w && p.y >= y - 1 && p.y < ground) ground = p.y;
      this.ground = ground;
      if (y >= ground - 1) {
        // stuck in the floor at the angle it hit
        this.resting = true;
        this.y = ground;
        this.angle = angle !== undefined && Math.sin(angle) > 0.3 ? angle : 0.12 * this.dir;
      }
    }

    update(dt) {
      this.time += dt;
      if (!this.resting) {
        this.vy = Math.min(400, this.vy + 900 * dt);
        this.y += this.vy * dt;
        if (this.y >= this.ground) {
          this.y = this.ground;
          this.resting = true;
          this.angle = 0.1 * this.dir;
          this.play.game.audio.play('arrowDrop');
        }
      }
      return true;
    }

    near(body) {
      return this.resting && Math.abs(body.x - this.x) < 10 && Math.abs(body.y - this.y) < 14;
    }

    render(ctx, ox, oy) {
      const a = this.resting ? this.angle : Math.PI / 2;
      const dx = Math.cos(a), dy = Math.sin(a);
      const sunk = this.resting && Math.sin(a) > 0.3 ? 3 : 0;
      const x = this.x + dx * sunk, y = this.y - 1 + dy * sunk;
      drawArrow(ctx, x, y, a, ox, oy, false);
      // a glint so they're easy to spot
      if (this.resting && Math.floor(this.time * 2) % 4 === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(x + ox - dx * 5), Math.round(y + oy - dy * 5) - 1, 1, 1);
      }
    }
  }

  // wave kinds: crescent radius, thickness, half the height it hits, its hit sound
  const WAVES = {
    shock: { r: 11, w: 4, half: 14, sound: 'hitKick' },
    blade: { r: 14, w: 5, half: 14, sound: 'hitBlade' },
    cut: { r: 19, w: 6, half: 19, sound: 'hitBladeHeavy' },
    arcane: { r: 10, w: 4, half: 10, sound: 'hitStaff' },
  };

  /** A crescent of air (or blade light, or magic) that flies forward and hits once per target. */
  class Wave {
    constructor(play, owner, o) {
      this.play = play;
      this.owner = owner;
      this.dir = owner.facing;
      this.x = owner.x + this.dir * 14;
      this.y = owner.y + o.y;
      this.speed = o.speed;
      this.life = o.life;
      this.dmg = o.dmg;
      this.kind = o.kind;
      this.shape = WAVES[o.kind] || WAVES.shock;
      this.colors = o.color.slash;
      this.time = 0;
      this.hit = new Set();
      this.frames = NT.VFX.crescent(this.shape.r, this.shape.w, -70, 70, this.colors, 3);
    }

    update(dt) {
      this.time += dt;
      this.x += this.dir * this.speed * dt;
      const half = this.shape.half;
      const box = { x: this.x - 6, y: this.y - half, w: 12, h: half * 2 };
      for (const t of this.play.targets()) {
        if (this.hit.has(t) || !overlaps(box, t.hurtbox())) continue;
        this.hit.add(t);
        const big = this.kind === 'cut';
        this.owner.strikeTarget(t, this.dmg, { point: { x: this.x, y: this.y }, kb: big ? 130 : 90, hitstop: big ? 0.06 : 0.04, heavy: big, sound: this.shape.sound, dir: this.dir });
      }
      if (this.x < this.play.level.minX || this.x > this.play.level.maxX) return false;
      if (Math.random() < 0.5) this.play.vfx.wind(this.x, this.y, this.dir, { n: 1, len: 6, speed: 60, color: this.colors[1], spread: 10 });
      return this.time < this.life;
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      const k = this.time / this.life;
      const f = this.frames[Math.min(2, Math.floor(k * 3))];
      const x = Math.round(this.x + ox - f.width / 2), y = Math.round(this.y + oy - f.height / 2);
      if (this.dir > 0) ctx.drawImage(f, x, y);
      else {
        ctx.save();
        ctx.translate(x + f.width, y);
        ctx.scale(-1, 1);
        ctx.drawImage(f, 0, 0);
        ctx.restore();
      }
    }
  }

  /** Arrow storm: an arrow falling out of nowhere onto a target. */
  class RainArrow {
    constructor(play, owner, target, delay) {
      this.play = play;
      this.owner = owner;
      this.target = target;
      this.x = target.x + rand(-10, 10);
      this.y = -10;
      this.delay = delay;
      this.done = false;
      this.fade = 0;
    }

    update(dt) {
      if (this.delay > 0) {
        this.delay -= dt;
        return true;
      }
      if (this.done) {
        this.fade += dt;
        return this.fade < 0.4;
      }
      const y0 = this.y;
      this.y += 620 * dt;
      const r = this.target.hurtbox();
      if (segmentHits(this.x, y0, this.x, this.y, r)) {
        this.done = true;
        this.owner.strikeTarget(this.target, 5, { point: { x: this.x, y: this.y }, kb: 10, hitstop: 0.015, sound: 'arrowHit', dir: this.owner.facing });
      } else if (this.y >= this.play.level.floor) {
        this.y = this.play.level.floor;
        this.done = true;
        this.play.vfx.dust(this.x, this.y, 2, { spread: 2, up: 8 });
      }
      return true;
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      if (this.delay > 0 || (this.done && this.fade > 0.3)) return;
      drawArrow(ctx, this.x, this.y, Math.PI / 2, ox, oy, true);
      if (!this.done) {
        ctx.fillStyle = '#9ee8a2';
        for (let i = 12; i < 30; i += 3) ctx.fillRect(Math.round(this.x + ox), Math.round(this.y + oy - i), 1, 1);
      }
    }
  }

  /** The volley: an arrow dropping out of the sky onto a spot, hitting whatever it passes through. */
  class VolleyArrow {
    constructor(play, owner, x, delay, dmg) {
      this.play = play;
      this.owner = owner;
      this.x = x;
      this.y = -12;
      this.vx = owner.facing * 40;
      this.delay = delay;
      this.dmg = dmg;
      this.hit = new Set();
      this.done = false;
      this.fade = 0;
    }

    update(dt) {
      if (this.delay > 0) {
        this.delay -= dt;
        return true;
      }
      if (this.done) {
        this.fade += dt;
        return this.fade < 0.5;
      }
      const x0 = this.x, y0 = this.y;
      this.x += this.vx * dt;
      this.y += 640 * dt;
      for (const t of this.play.targets()) {
        if (this.hit.has(t)) continue;
        const p = segmentHits(x0, y0, this.x, this.y, t.hurtbox());
        if (!p) continue;
        this.hit.add(t);
        this.owner.strikeTarget(t, this.dmg, { point: p, kb: 15, hitstop: 0.015, sound: 'arrowHit', dir: this.owner.facing });
      }
      if (this.y >= this.play.level.floor) {
        this.y = this.play.level.floor;
        this.done = true;
        this.play.vfx.dust(this.x, this.y, 2, { spread: 2, up: 10 });
        this.play.vfx.burst(this.x, this.y - 1, 3, 4, '#d8ffd8', 0.08, Math.PI, -Math.PI / 2);
      }
      return true;
    }

    render(ctx, ox, oy) {
      // stuck in the floor for a moment after landing
      if (this.done && this.fade < 0.4) drawArrow(ctx, this.x, this.y + 2, Math.atan2(640, this.vx), ox, oy, false);
    }

    renderGlow(ctx, ox, oy) {
      if (this.delay > 0 || this.done) return;
      const a = Math.atan2(640, this.vx);
      drawArrow(ctx, this.x, this.y, a, ox, oy, true);
      ctx.fillStyle = '#9ee8a2';
      for (let i = 13; i < 34; i += 3) ctx.fillRect(Math.round(this.x + ox - Math.cos(a) * i), Math.round(this.y + oy - Math.sin(a) * i), 1, 1);
    }
  }

  /** The volley's first arrow, shot straight up out of sight (just for show). */
  class SkyArrow {
    constructor(play, x, y, dir) {
      Object.assign(this, { play, x, y, vx: dir * 60, time: 0 });
    }

    update(dt) {
      this.time += dt;
      this.x += this.vx * dt;
      this.y -= 720 * dt;
      return this.y > -30;
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      const a = Math.atan2(-720, this.vx);
      drawArrow(ctx, this.x, this.y, a, ox, oy, true);
      ctx.fillStyle = '#ffffff';
      for (let i = 13; i < 40; i += 2) ctx.fillRect(Math.round(this.x + ox - Math.cos(a) * i), Math.round(this.y + oy - Math.sin(a) * i), 1, 1);
    }
  }

  /**
   * The wind arrow: a lance of wind round an arrow. It flies dead straight through
   * everything in its way (hitting each thing once and leaving it confused), with a
   * cone of air pushed out in front, strands of wind corkscrewing round it and gusts
   * streaming off behind.
   */
  class WindArrow {
    constructor(play, owner, o) {
      this.play = play;
      this.owner = owner;
      this.x = o.x;
      this.y = o.y;
      this.dir = o.dir;
      this.speed = o.speed;
      this.dmg = o.dmg;
      this.confuse = o.confuse;
      this.power = o.power || 0;
      this.range = 380 + 160 * this.power;
      this.travel = 0;
      this.time = 0;
      this.gust = 0;
      this.hit = new Set();
    }

    update(dt) {
      const play = this.play, v = play.vfx;
      this.time += dt;
      const x0 = this.x;
      const step = this.dir * this.speed * dt;
      this.x += step;
      this.travel += Math.abs(step);
      this.gust -= dt;
      if (this.gust <= 0) {
        this.gust = 0.018;
        v.add(new NT.VFX.Streak(this.x - this.dir * rand(8, 14), this.y + rand(-7, 7), -this.dir * rand(30, 90), rand(10, 24), rand(0.18, 0.32), Math.random() < 0.5 ? '#ffffff' : '#9ff2e0'));
      }
      if (Math.random() < 0.9) {
        v.particles.spawn({
          x: this.x - this.dir * rand(4, 18), y: this.y + rand(-8, 8), vx: -this.dir * rand(10, 60), vy: rand(-30, 30), drag: 2.5,
          life: rand(0.25, 0.55), colors: ['#ffffff', '#cff8ee', '#7fe0cc'], size: pick([1, 1, 2]), layer: 1,
        });
      }
      for (const t of play.targets()) {
        if (this.hit.has(t)) continue;
        const r = t.hurtbox();
        const p = segmentHits(x0, this.y, this.x, this.y, r) || segmentHits(x0, this.y - 6, this.x, this.y - 6, r) || segmentHits(x0, this.y + 6, this.x, this.y + 6, r);
        if (!p) continue;
        // straight through, leaving a gust behind
        this.hit.add(t);
        this.owner.strikeTarget(t, this.dmg, { point: p, kb: 170, hitstop: 0.09, heavy: true, sound: 'windHit', dir: this.dir, status: { confuse: this.confuse } });
        this.burst(p.x, p.y, true);
        play.game.camera.shake(0.25);
      }
      if (solidAt(play.level, this.x, this.y) || this.travel > this.range) {
        this.burst(this.x, this.y, false);
        play.game.audio.play('windFade');
        return false;
      }
      return true;
    }

    burst(x, y, big) {
      const v = this.play.vfx;
      v.add(new NT.VFX.FramesType(NT.VFX.star(big ? 9 : 6, ['#ffffff', '#cff8ee', '#1b1420']), x, y, { fps: 24 }));
      v.ring(x, y, 2, big ? 22 : 14, 2, 0.24, '#cff8ee');
      v.ring(x, y, 2, big ? 12 : 8, 1, 0.16, '#ffffff');
      v.wind(x, y, this.dir, { n: big ? 8 : 5, len: 14, speed: 260, color: '#9ff2e0', spread: 10 });
      v.wind(x, y, -this.dir, { n: big ? 5 : 3, len: 10, speed: 150, color: '#ffffff', spread: 10 });
      v.twinkle(x, y, big ? 8 : 4, ['#ffffff', '#cff8ee'], 8);
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      const d = this.dir, x = this.x + ox, y = this.y + oy;
      // a tube of moving air round the shaft
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.35, '#7fe0cc') || '#7fe0cc';
      ctx.fillRect(Math.round(d > 0 ? x - 34 : x), Math.round(y - 2), 34, 5);
      // the cone of air it shoves out in front: three bow waves
      for (let c = 0; c < 3; c++) {
        const h = 4 + c * 2.5, cx = x + d * (6 - c * 3);
        ctx.fillStyle = c === 0 ? '#ffffff' : NT.Transitions.ditherStyle(ctx, 0.75 - c * 0.2, '#cff8ee') || '#cff8ee';
        for (let dy = -h; dy <= h; dy++) ctx.fillRect(Math.round(cx - (d * dy * dy) / (h * 1.4)), Math.round(y + dy), 1, 1);
      }
      // three strands corkscrewing round the shaft, opening out toward the back
      for (let s = 0; s < 3; s++) {
        for (let i = 0; i < 42; i++) {
          if (i > 8 && (i + s) % 2) continue;
          const amp = 2.5 + i * 0.15;
          const py = y + Math.sin(this.time * 34 - i * 0.42 + s * 2.1) * amp;
          ctx.fillStyle = i < 8 ? '#ffffff' : s === 1 ? '#9ff2e0' : '#cff8ee';
          ctx.fillRect(Math.round(x - d * i), Math.round(py), 1, 1);
        }
      }
      // the arrow itself, white hot, with a core line running back from it
      drawArrow(ctx, this.x, this.y, d > 0 ? 0 : Math.PI, ox, oy, true);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(d > 0 ? x - 22 : x + 11), Math.round(y), 11, 1);
    }
  }

  /**
   * A guard's bullet: a hot tracer, quick but not too quick to see coming.
   * Blocking stops it (and costs guard), a parry swats it, dashing goes
   * through it, and the sword holder's deflect sends it back - then it's
   * yours, and hits whoever it reaches first.
   */
  class Bullet {
    constructor(play, shooter, x, y, angle, o = {}) {
      this.play = play;
      this.shooter = shooter;
      this.x = x;
      this.y = y;
      const speed = o.speed || 330;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.dmg = o.dmg || 7;
      this.hostile = true;
      this.time = 0;
    }

    get dir() {
      return Math.sign(this.vx) || 1;
    }

    update(dt) {
      const play = this.play;
      this.time += dt;
      const x0 = this.x, y0 = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const p = play.player;
      if (this.hostile && p && p.state !== 'ko') {
        const hit = segmentHits(x0, y0, this.x, this.y, p.hurtbox());
        if (hit) {
          const result = p.takeHit({ amount: this.dmg, dir: this.dir, kb: 70, projectile: true, chip: 0.6, cold: !!this.cold, by: this.shooter });
          if (result === 'miss') return true; // dashed straight through it
          if (result === 'deflect') {
            const perfect = p.hero.has('perfectDeflect');
            this.vx = -this.vx * (perfect ? 1.6 : 1.15);
            this.vy = -this.vy * 0.4;
            this.x = hit.x + this.dir * 3;
            this.y = hit.y;
            this.hostile = false;
            this.dmg = Math.round(this.dmg * (perfect ? 3 : 2));
            play.game.audio.play('ricochet', { pitch: 1.2 });
            return true;
          }
          this.spark(hit.x, hit.y, result !== 'hurt');
          if (result === 'hurt') play.game.audio.play(this.hurtSound || 'bulletHurt');
          return false;
        }
      }
      if (!this.hostile) {
        for (const t of play.targets()) {
          const hit = segmentHits(x0, y0, this.x, this.y, t.hurtbox());
          if (!hit) continue;
          const s = p.hero.stats();
          p.strikeTarget(t, this.dmg / Math.max(0.1, s.power * s.dmg), { point: hit, kb: 110, hitstop: 0.05, heavy: true, sound: 'bulletHit', dir: this.dir });
          this.spark(hit.x, hit.y, false);
          return false;
        }
      }
      if (solidAt(play.level, this.x, this.y)) {
        this.spark(this.x - this.dir * 2, this.y, true);
        if (this.wallSound !== null) play.game.audio.play(this.wallSound || 'ricochet', { pitch: rand(0.8, 1.2) });
        return false;
      }
      return this.time < 2 && this.x > 0 && this.x < play.level.width;
    }

    spark(x, y, metal) {
      const v = this.play.vfx;
      v.sparks(x, y, -this.dir, metal ? 7 : 4, metal ? ['#ffffff', '#ffe27a', '#ff9a3a'] : ['#ffffff', '#ff9a8a', '#c84a3a']);
      v.ring(x, y, 1, 6, 1, 0.1, '#fff0a0');
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      // a white-hot head with a tail cooling to orange behind it (blue once it's been deflected)
      const len = Math.hypot(this.vx, this.vy) || 1;
      const ux = this.vx / len, uy = this.vy / len;
      const cols = this.hostile ? ['#ffffff', '#ffffff', '#fff0a0', '#fff0a0', '#ffb04a', '#ffb04a', '#c86a2a', '#8a4a2a'] : ['#ffffff', '#ffffff', '#cfe2ff', '#9cc2ff', '#9cc2ff', '#3f7cf0', '#3f7cf0', '#2a4a9a'];
      for (let i = cols.length - 1; i >= 0; i--) {
        ctx.fillStyle = cols[i];
        ctx.fillRect(Math.round(this.x + ox - ux * i), Math.round(this.y + oy - uy * i), 1, 1);
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(this.x + ox), Math.round(this.y + oy) - 1, 1, 1);
    }
  }

  /** The dummy's orb. Hostile until deflected, then it's yours. */
  class Orb {
    constructor(play, dummy, target) {
      this.play = play;
      this.dummy = dummy;
      this.x = dummy.x + dummy.facing * 8;
      this.y = dummy.y - 52;
      const tx = target ? target.x : this.x + dummy.facing * 100, ty = target ? target.y - 20 : this.y;
      const d = Math.max(1, Math.hypot(tx - this.x, ty - this.y));
      this.vx = ((tx - this.x) / d) * 150;
      this.vy = ((ty - this.y) / d) * 150;
      this.hostile = true;
      this.dmg = 8;
      this.time = 0;
      this.dead = false;
    }

    update(dt) {
      const play = this.play;
      this.time += dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (Math.random() < 0.6) play.vfx.particles.spawn({ x: this.x + rand(-1, 1), y: this.y + rand(-1, 1), vx: -this.vx * 0.1, vy: -this.vy * 0.1, life: 0.25, colors: this.hostile ? ['#ffe27a', '#ff9a3a', '#c84a1a'] : ['#ffffff', '#9cc2ff', '#3f7cf0'], size: 1, layer: 1 });
      const box = { x: this.x - 3, y: this.y - 3, w: 6, h: 6 };
      const p = play.player;
      if (this.hostile && p && overlaps(box, p.hurtbox())) {
        const result = p.takeHit({ amount: this.dmg, dir: Math.sign(this.vx) || 1, kb: 100, projectile: true, by: this.dummy });
        if (result === 'deflect') {
          const perfect = p.hero.has('perfectDeflect');
          this.vx = -this.vx * (perfect ? 2 : 1.3);
          this.vy = -this.vy * 0.5;
          this.hostile = false;
          this.dmg *= perfect ? 2 : 1;
          return true;
        }
        if (result === 'miss') return true;
        this.pop();
        return false;
      }
      if (!this.hostile) {
        const d = this.dummy;
        if (overlaps(box, d.hurtbox())) {
          p.strikeTarget(d, this.dmg / Math.max(0.1, p.hero.stats().power * p.hero.stats().dmg), { point: { x: this.x, y: this.y }, kb: 120, hitstop: 0.06, heavy: true, sound: 'orbHit', dir: Math.sign(this.vx) || 1 });
          this.pop();
          return false;
        }
      }
      if (solidAt(play.level, this.x, this.y) || this.time > 5) {
        this.pop();
        return false;
      }
      return true;
    }

    pop() {
      const v = this.play.vfx;
      v.ring(this.x, this.y, 2, 12, 2, 0.16, this.hostile ? '#ffb04a' : '#9cc2ff');
      v.sparks(this.x, this.y, Math.sign(this.vx) || 1, 8, this.hostile ? ['#ffffff', '#ffe27a', '#ff9a3a'] : ['#ffffff', '#cfe2ff', '#7fb0ff']);
      this.play.game.audio.play('orbPop');
    }

    render() {}

    renderGlow(ctx, ox, oy) {
      const x = Math.round(this.x + ox), y = Math.round(this.y + oy);
      const pulse = Math.floor(this.time * 20) % 2;
      ctx.fillStyle = this.hostile ? '#ff9a3a' : '#3f7cf0';
      ctx.fillRect(x - 3, y - 2, 7, 5);
      ctx.fillRect(x - 2, y - 3, 5, 7);
      ctx.fillStyle = this.hostile ? '#ffe27a' : '#9cc2ff';
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1 + pulse, y - 1, 2, 2);
    }
  }

  NT.Projectiles = { Arrow, FloorArrow, Wave, RainArrow, VolleyArrow, SkyArrow, WindArrow, Orb, Bullet, segmentHits, drawArrow, solidAt };
})(window.NT);
