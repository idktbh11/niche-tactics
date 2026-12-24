/*
 * The record room, going: every song in the game (NT.Config.songs()) as a record on the wall, and a deck to play them on.
 * js/game/states/ost-state.js takes you there (type "ost" on the main menu) and passes on what you press; the room's
 * painted in js/art/record-room-art.js and record-room-bits.js, its records in record-art.js.
 *
 *   put(i)       a record on: the needle comes off, the one that's on goes back to its sleeve, the new one comes off the
 *                wall and onto the deck, and the needle goes down on it. It's on repeat until something else is put on (the
 *                arm swings back to the start of it, each time round). Asked for another while it's at it: that one's next.
 *   lift()       the needle up off the one that's on, or back down where it was
 *   all          the other way of being on repeat: every record there is, one after another, and round again
 *   the music    it's the game's own player (js/systems/audio.js) doing the playing: the room only ever shows what that's
 *                really up to. What moves to it - the cones, the needles, the lamps, the lights off the ball, the one in
 *                the armchair nodding, the cat's tail, the worm - goes by js/data/song-levels.js: how much bass, middle
 *                and treble there is wherever it's got to (a song that's not in there, it sways to instead)
 *   the light    lights (0 off, 1 on), neon: the state has them come on. The whole place takes its colour off the song
 *
 * at(x, y) says what's under the pointer: { song: i }, or 'deck', 'repeat' (the arrows on the display), 'cat', 'chair',
 * 'window'. touch(what) is a click on one of the last three (they notice).
 */
(function (NT) {
  'use strict';

  const { clamp, approach, damp, lerp, hash1, TAU, Ease } = NT.Utils;
  const { Lighting } = NT;
  const A = NT.RecordRoomArt, B = NT.RecordRoomBits, R = NT.RecordArt;
  const { ROOM, SPEAKER } = A;
  const INK = '#1b1420', GOLD = '#ffcc4d';
  const W = NT.Config.width, H = NT.Config.height;

  // the arm: how long it is, and its angles, in the record's own terms (its middle 0, its edge 1 away, as if from above)
  const { x: DX, y: DY, rx: RX, ry: RY, pivot } = ROOM.deck;
  const ARM = { u: (pivot[0] - DX) / RX, v: (pivot[1] - DY) / RY, l: 1.56 };
  const reach = Math.hypot(ARM.u, ARM.v), home = Math.atan2(-ARM.v, -ARM.u);
  /** The angle that puts the needle r out from the middle of the record. */
  const armAt = (r) => home - Math.acos(clamp((reach * reach + ARM.l * ARM.l - r * r) / (2 * reach * ARM.l), -1, 1));
  const EDGE = 0.93, LAST = 0.42, PARKED = home - 1.08, CLEAR = armAt(1.02);

  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  /** A line of pixels on a canvas. */
  function line(ctx, x0, y0, x1, y1, color, w = 1) {
    ctx.fillStyle = color;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, w);
  }

  class RecordRoom {
    constructor(game) {
      this.game = game;
      this.songs = NT.Config.songs();
      const per = Math.max(6, Math.ceil(this.songs.length / 2)), pitch = Math.min(64, Math.floor(396 / per)), left = W / 2 - (per * pitch) / 2;
      this.per = per;
      this.places = this.songs.map((s, i) => ({
        x: Math.round(left + (i % per) * pitch + (pitch - R.S) / 2), y: ROOM.rows[Math.floor(i / per)],
        lines: NT.Fonts.small.wrap(s.title, pitch - 8), up: 0,
      }));
      this.particles = new NT.ParticleSystem(90);
      this.discs = new Map(); // (a song's record going round, once it's been painted)
      this.all = false;
      this.reset();
    }

    /** As you find it: dark, and nothing on yet. */
    reset() {
      this.time = 0;
      this.isOpen = false;
      this.lights = 0;
      this.neon = 0;
      this.on = -1; // the record that's on the deck
      this.pick = -1; // the one you're on
      this.flying = []; // records on their way: { i, out (off the wall, or back to it), t }
      this.painting = null; // { i, job }: a record going round, being painted
      this.busy = false;
      this.next = -1;
      this.away = false; // (the arm's getting out of the way)
      this.turn = 0;
      this.spin = 0;
      this.arm = { a: PARKED, up: 1 };
      this.low = this.mid = this.high = this.slow = 0;
      this.beat = 0;
      this.sinceBeat = 0;
      this.beats = 0;
      this.nod = 0;
      this.nodV = 0;
      this.rings = [];
      this.tint = R.of(this.songs[0]).light;
      this.lastTint = this.tint;
      this.tintIn = 1;
      this.looking = null; // { way, left }: whoever's in the chair, looking round
      this.catAwake = 0;
      this.worm = 1;
      this.wormHides = 0;
      this.scroll = 0;
      this.particles.clear();
      this.scripts = new NT.Coroutines();
    }

    /** The painting of it, a bit each step (js/art/record-room-art.js), the sleeves, and what the first record needs. */
    *build() {
      yield* A.build();
      for (const s of this.songs) {
        yield* R.make(s);
        yield null;
      }
      for (let k = 0; k <= B.CONE; k++) {
        B.woofer(k);
        B.tweeter(k);
      }
      yield null;
      B.chair();
      for (const way of ['back', 'up', 'you']) {
        yield null;
        B.listener(way);
      }
    }

    get music() {
      return this.game.audio.music;
    }

    /** Is it playing (or just about to)? */
    get going() {
      return !this.busy && (this.music.state === 'playing' || this.music.state === 'starting');
    }

    // --- the records -----------------------------------------------------------------------------------------

    /** Somebody's here: whatever's been playing upstairs is on this deck, and stays on. */
    open() {
      this.isOpen = true;
      this.takeOver();
    }

    /** ...and they've gone. */
    close() {
      this.isOpen = false;
      this.pick = -1;
      this.scripts.stopAll();
    }

    takeOver() {
      this.music.keep();
      this.on = this.songs.indexOf(this.music.current);
      this.arm.a = this.wanted();
      this.arm.up = 0;
      this.spin = 1;
      this.colour(this.on, true);
    }

    put(i) {
      if (this.busy) this.next = i;
      else if (i === this.on) this.lift();
      else {
        this.busy = true; // (from now, not from its first step: there can be another click before that)
        this.next = -1;
        this.scripts.start(this.change(i));
      }
    }

    *change(i) {
      const audio = this.game.audio, old = this.on;
      if (old >= 0) audio.play('needleUp');
      this.music.playLoop(this.songs[i], { fadeIn: 0.05, hold: true }); // (got ready on the way: it comes in when the needle does)
      this.away = true;
      this.look('up', 1.4);
      yield 0.12;
      yield () => this.arm.a < CLEAR;
      audio.play('sleeve');
      this.on = -1;
      if (old >= 0) this.flying.push({ i: old, out: false, t: 0 });
      const mine = { i, out: true, t: old >= 0 ? -0.16 : 0 };
      this.flying.push(mine);
      yield () => mine.t >= 1;
      this.on = i;
      this.away = false;
      this.scroll = 0;
      this.colour(i);
      yield () => Math.abs(this.arm.a - this.wanted()) < 0.02 && this.arm.up <= 0.01;
      audio.play('needleDown');
      yield 0.12;
      this.music.resume();
      this.busy = false;
      if (this.next >= 0 && this.next !== i) this.put(this.next);
    }

    lift() {
      if (this.busy || this.on < 0) return;
      if (this.music.state === 'paused') {
        this.game.audio.play('needleDown');
        this.music.resume(0.05);
      } else {
        this.game.audio.play('needleUp');
        this.music.pause();
      }
    }

    colour(i, now = false) {
      const hex = i >= 0 ? R.of(this.songs[i]).light : this.tint;
      if (hex === this.tint) return;
      this.lastTint = now ? hex : this.tint;
      this.tint = hex;
      this.tintIn = now ? 1 : 0;
    }

    /** Where the arm ought to be: over the record, as far in as the song's got, or parked. */
    wanted() {
      if (this.on < 0 || this.away) return PARKED;
      const m = this.music, far = !this.busy && m.length ? clamp(m.position / m.length, 0, 1) : 0;
      return armAt(lerp(EDGE, LAST, far));
    }

    // --- who's in here -----------------------------------------------------------------------------------------

    look(way, sec) {
      this.looking = { way, left: sec };
    }

    touch(what) {
      const audio = this.game.audio;
      if (what === 'cat') {
        this.catAwake = 2.6;
        audio.play('meow');
      } else if (what === 'chair') {
        this.look('you', 1.6);
        audio.play('boop');
      } else if (what === 'window') {
        this.wormHides = 2.4;
        audio.play('pop');
      }
    }

    at(x, y) {
      for (let i = 0; i < this.places.length; i++) {
        const p = this.places[i];
        if (x >= p.x - 4 && x < p.x + R.S + 4 && y >= p.y - 5 && y < p.y + R.S + 6 + p.lines.length * 9 + 4) return { song: i };
      }
      if (x > ROOM.chair.x - 60 && y > 262) return 'chair';
      if (Math.hypot(x - ROOM.chair.x, y - 226) < 28) return 'chair';
      if (Math.abs(x - ROOM.cat.x) < 26 && y > ROOM.cat.y - 20 && y <= ROOM.cat.y) return 'cat';
      if (((x - DX) / (RX + 4)) ** 2 + ((y - DY) / (RY + 4)) ** 2 < 1 && this.on >= 0) return 'deck';
      const d = ROOM.display, w = ROOM.window;
      if (x >= d.x + d.w - 28 && x < d.x + d.w + 3 && y >= d.y - 3 && y < d.y + 20) return 'repeat';
      if (x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h) return 'window';
      return null;
    }

    // --- every step ----------------------------------------------------------------------------------------------

    /** How much bass, middle and treble there is, right where the song's got to. */
    listen(dt) {
      const m = this.music, song = m.current, on = this.going && m.state === 'playing' && m.fade > 0.02;
      let low = 0, mid = 0, high = 0;
      const data = on && NT.SongLevels.songs[song.id];
      if (data) {
        const at = m.position * NT.SongLevels.fps, n = data.length / 2, i = Math.floor(at) % n, f = at - Math.floor(at);
        const read = (k) => (ABC.indexOf(data[(k % n) * 2]) << 6) | ABC.indexOf(data[(k % n) * 2 + 1]);
        const a = read(i), b = read(i + 1), of = (s) => lerp((a >> s) & 15, (b >> s) & 15, f) / 15;
        low = of(8);
        mid = of(4);
        high = of(0);
      } else if (on) {
        const t = this.time * 2;
        low = Math.max(0, Math.sin(t * Math.PI)) ** 3;
        mid = 0.5 + Math.sin(t * 1.3) * 0.2;
        high = 0.4 + Math.sin(t * 2.9) * 0.3;
      }
      // (up at once, down a bit slower: how a needle, or a cone, goes)
      const go = (now, to) => (to > now ? to : damp(now, to, 14, dt));
      this.low = go(this.low, low);
      this.mid = go(this.mid, mid);
      this.high = go(this.high, high);
      this.slow = damp(this.slow, low, 2.2, dt);
      this.sinceBeat += dt;
      if (low - this.slow > 0.2 && this.sinceBeat > 0.24) {
        this.sinceBeat = 0;
        this.beat = 1;
        this.beats++;
        this.nodV = 46 * clamp(0.5 + low * 0.6, 0, 1);
        if (this.game.quality.effects && low > 0.55) for (const s of ROOM.speakers) this.rings.push({ x: s.x + SPEAKER.woofer[0], y: s.y + SPEAKER.woofer[1], r: SPEAKER.woofer[2] + 3 });
        if (this.beats % 2 === 0) this.note();
      }
      this.beat = Math.max(0, this.beat - dt * 4);
    }

    /** A note, off one of the speakers. */
    note() {
      if (!this.game.quality.ambient || this.lights < 0.5) return;
      const s = ROOM.speakers[this.beats % 4 ? 1 : 0], dir = s === ROOM.speakers[0] ? -1 : 1;
      this.particles.spawn({
        x: s.x + SPEAKER.w / 2 + dir * 24, y: s.y + 30, vx: dir * (6 + Math.random() * 10), vy: -22 - Math.random() * 12, drag: 0.35,
        life: 1.7 + Math.random() * 0.7, text: '\u266a', color: Math.random() < 0.6 ? this.tint : '#fff4d8', wobble: 3, wobbleSpeed: 3.4, fade: true,
      });
    }

    update(dt) {
      this.time += dt;
      for (const f of this.flying) f.t += dt / (f.out ? 0.46 : 0.4);
      if (this.flying.length) this.flying = this.flying.filter((f) => f.t < 1);
      this.scripts.update(dt); // (after them: a record that's landed is on the deck the same step)
      const m = this.music;
      // (whatever's playing is on repeat down here - even if a song's file wasn't there, and it had to go on to another)
      if (this.isOpen && !this.busy && m.current && m.current !== this.songs[this.on] && (m.state === 'playing' || m.state === 'starting')) this.takeOver();
      if (this.all && this.isOpen && !this.busy && this.on >= 0 && m.state === 'playing' && m.length && m.length - m.position < 0.3) this.put((this.on + 1) % this.songs.length);
      this.listen(dt);
      this.tintIn = Math.min(1, this.tintIn + dt * 1.6);
      // the record going round; the picture of it, if it's still being painted
      this.spin = approach(this.spin, this.on >= 0 && (this.busy || this.going) ? 1 : 0, dt * (this.spin < 1 && this.going ? 2.2 : 1.3));
      this.turn = (this.turn + dt * (33.3 / 60) * this.spin) % 1;
      this.paintDiscs();
      // the arm goes where it ought to be: up off the record first, if that's any distance
      const to = this.wanted(), far = Math.abs(this.arm.a - to) > 0.03, up = far || to === PARKED || (!this.busy && m.state === 'paused');
      this.arm.up = approach(this.arm.up, up ? 1 : 0, dt * 8);
      if (!far) this.arm.a = to;
      else if (this.arm.up > 0.7) this.arm.a = approach(this.arm.a, to, dt * 4.2);
      // everybody
      this.nodV += (-this.nod * 190 - this.nodV * 15) * dt;
      this.nod += this.nodV * dt;
      if (this.looking && (this.looking.left -= dt) <= 0) this.looking = null;
      this.catAwake = Math.max(0, this.catAwake - dt);
      this.wormHides = Math.max(0, this.wormHides - dt);
      this.worm = approach(this.worm, this.wormHides > 0 ? 0 : 1, dt * (this.wormHides > 0 ? 7 : 1.6));
      for (const r of this.rings) r.r += dt * 46;
      this.rings = this.rings.filter((r) => r.r < SPEAKER.woofer[2] + 18);
      this.places.forEach((p, i) => (p.up = approach(p.up, i === this.pick ? 1 : 0, dt * 9)));
      this.scroll += dt;
      this.particles.density = this.game.quality.particleDensity;
      if (this.game.quality.ambient && this.lights > 0.5 && Math.random() < dt * 3) {
        this.particles.spawn({ x: 120 + Math.random() * 400, y: 50 + Math.random() * 150, vx: Math.random() * 4 - 2, vy: 1 + Math.random() * 3, life: 4, color: '#c8a878', fade: true, wobble: 2, wobbleSpeed: 1, layer: 1 });
      }
      this.particles.update(dt);
    }

    /** The one that's on (or coming) is painted a few pictures a step, the first time it's played. */
    paintDiscs() {
      if (this.painting) {
        const r = this.painting.job.next();
        if (r.done) {
          this.discs.set(this.painting.i, r.value);
          this.painting = null;
        }
        return;
      }
      const coming = this.flying.find((f) => f.out), i = coming ? coming.i : this.on;
      if (i >= 0 && !this.discs.has(i)) this.painting = { i, job: R.spinning(this.songs[i], RX, RY) };
    }

    // --- drawing it ------------------------------------------------------------------------------------------------

    /** All of it, its top left corner (its ceiling's) at (ox, oy). */
    render(ctx, ox, oy) {
      if (oy - ROOM.cap > H || oy + H < 0) return;
      const fx = this.game.quality.effects;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.drawImage(A.art(), 0, -ROOM.cap);
      this.drawWindow(ctx);
      this.drawWall(ctx);
      this.drawDeck(ctx);
      this.drawSpeakers(ctx);
      this.drawCat(ctx);
      for (const f of this.flying) if (!this.inSleeve(f)) this.drawFlying(ctx, f);
      this.drawChair(ctx);
      this.drawBall(ctx);
      // the dark, until the lights are on (what's lit up itself comes after it)
      if (this.lights < 1) {
        const k = this.lights, c = (a, b) => Math.round(lerp(a, b, k));
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = 'rgb(' + c(34, 255) + ',' + c(26, 255) + ',' + c(52, 255) + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      }
      this.drawLava(ctx, fx);
      this.drawNeon(ctx, fx);
      this.drawBulbs(ctx, fx);
      if (fx) this.drawSpots(ctx);
      this.drawDisplay(ctx);
      if (fx) this.drawGlow(ctx);
      this.particles.render(ctx, 0, 0, 1);
      this.particles.render(ctx, 0, 0, 0);
      ctx.restore();
    }

    /** The view: dirt, and the neighbour. */
    drawWindow(ctx) {
      const { x: X, y: Y, w, h } = ROOM.window, t = this.time, up = this.worm;
      ctx.save();
      ctx.beginPath();
      ctx.rect(X, Y, w / 2 - 2, h);
      ctx.clip();
      const n = Math.round(17 * up), sway = 1.4 + this.mid * 2.6;
      let x = ROOM.hole.x, y = ROOM.hole.y + 2;
      for (let k = 0; k < n; k++) {
        x = ROOM.hole.x + Math.sin(t * 3.4 - k * 0.22) * sway * (k / 17) + k * 0.12;
        y = ROOM.hole.y + 2 - k;
        ctx.fillStyle = k % 4 === 3 ? '#b4606a' : '#dc8c8a';
        ctx.fillRect(Math.round(x) - 2, y, 4, 1);
        ctx.fillStyle = '#f4bcae';
        ctx.fillRect(Math.round(x) - 1, y, 1, 1);
      }
      if (n > 3) {
        // its head, and its own little pair of headphones
        const hx = Math.round(x), hy = y - Math.round(Math.max(0, this.nod) * 0.4);
        ctx.fillStyle = '#e49a94';
        ctx.fillRect(hx - 3, hy - 4, 6, 6);
        ctx.fillRect(hx - 2, hy - 5, 4, 1);
        ctx.fillStyle = '#1b1420';
        ctx.fillRect(hx - 2, hy - 2, 1, 2);
        ctx.fillRect(hx + 1, hy - 2, 1, 2);
        ctx.fillRect(hx - 3, hy - 6, 6, 1);
        ctx.fillRect(hx - 4, hy - 5, 1, 2);
        ctx.fillRect(hx + 3, hy - 5, 1, 2);
        ctx.fillStyle = '#ffcc4d';
        ctx.fillRect(hx - 5, hy - 3, 2, 4);
        ctx.fillRect(hx + 3, hy - 3, 2, 4);
      }
      ctx.restore();
    }

    /** The lamp on the shelf: it's never off. */
    drawLava(ctx, fx) {
      const { x: X, y: Y } = ROOM.lava, t = this.time;
      if (fx) Lighting.bloom(ctx, Lighting.glow(26, '#ff7a3c', 6, 1.8), X + 5, Y - 9, 0.42 - this.lights * 0.2);
      for (let k = 0; k < 18; k++) {
        const y = Y - k, inset = Math.floor((k / 18) * 2.2), w = 10 - inset * 2;
        for (let u = 0; u < w; u++) {
          let v = k < 3 ? 1.1 - k * 0.12 : k > 15 ? 0.7 : 0;
          for (let b = 0; b < 3; b++) {
            const by = (Math.sin(t * (0.34 + b * 0.11) + b * 2.1) * 0.5 + 0.5) * 15 + 1, bx = 4.5 + Math.sin(t * 0.5 + b * 3) * 1.8 - inset;
            v += 5.4 / (1.4 + (k - by) ** 2 + (u - bx) ** 2 * 1.2);
          }
          if (v < 0.86) continue;
          ctx.fillStyle = v > 1.7 ? '#ffd07a' : v > 1.15 ? '#ff8a4a' : '#d8503c';
          ctx.fillRect(X + inset + u, y, 1, 1);
        }
      }
    }

    /** Is it still half in its sleeve (or just about back in it)? It goes behind the front of it, then. */
    inSleeve(f) {
      return f.out ? f.t < 0.16 : f.t > 0.86;
    }

    /** The sleeves on their ledges, the cards under them. */
    drawWall(ctx) {
      for (const f of this.flying) if (this.inSleeve(f)) this.drawFlying(ctx, f);
      this.places.forEach((p, i) => {
        const on = i === this.on || (this.busy && this.flying.some((f) => f.out && f.i === i)), up = Math.round(Ease.outQuad(p.up) * 4), y = p.y - up;
        ctx.fillStyle = 'rgba(8, 4, 10, 0.55)';
        ctx.fillRect(p.x + 2, y + 3, R.S, R.S - 3 + up);
        ctx.drawImage(R.of(this.songs[i]).sleeve, p.x, y);
        if (p.up <= 0.4) {
          // (the light's from above: a sleeve's darker toward the foot of it)
          ctx.fillStyle = 'rgba(20, 8, 24, 0.13)';
          ctx.fillRect(p.x, y + 20, R.S, R.S - 20);
          ctx.fillRect(p.x, y + 36, R.S, R.S - 36);
        } else {
          ctx.fillStyle = GOLD;
          ctx.fillRect(p.x, y - 1, R.S, 1);
          ctx.fillRect(p.x, y + R.S, R.S, 1);
          ctx.fillRect(p.x - 1, y, 1, R.S);
          ctx.fillRect(p.x + R.S, y, 1, R.S);
        }
        const tag = B.tag(p.lines, on ? 'on' : i === this.pick ? 'lit' : 'plain'), tx = Math.round(p.x + R.S / 2 - tag.width / 2), ty = p.y + R.S + 3;
        ctx.drawImage(tag, tx, ty);
        if (on) this.drawBars(ctx, tx + tag.width - 1, ty + 3);
      });
    }

    /** Four little bars on the card of the one that's playing. */
    drawBars(ctx, x, y) {
      ctx.fillStyle = INK;
      ctx.fillRect(x, y - 1, 12, 11);
      [this.low, this.mid, (this.mid + this.high) / 2, this.high].forEach((v, i) => {
        const h = Math.max(1, Math.round(v * 8));
        ctx.fillStyle = i % 2 ? GOLD : this.tint;
        ctx.fillRect(x + 1 + i * 3, y + 9 - h, 2, h);
      });
    }

    drawFlying(ctx, f) {
      const p = this.places[f.i], t = clamp(f.t, 0, 1), e = f.out ? Ease.inOutQuad(t) : 1 - Ease.inOutQuad(t);
      if (f.t < 0) return;
      const sx = p.x + R.S / 2, sy = p.y + R.S / 2 - 4, cx = lerp(sx, DX, 0.4), cy = Math.min(sy, DY) - 46;
      const x = (1 - e) ** 2 * sx + 2 * e * (1 - e) * cx + e * e * DX, y = (1 - e) ** 2 * sy + 2 * e * (1 - e) * cy + e * e * DY;
      const rx = lerp(R.S / 2 - 2, RX, e), ry = lerp(R.S / 2 - 2, RY, e);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale((rx * 2) / R.D, (ry * 2) / R.D);
      ctx.rotate(e * 2.4);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(R.record(this.songs[f.i]), -R.D / 2, -R.D / 2);
      ctx.restore();
    }

    drawDeck(ctx) {
      // the record, going round
      if (this.on >= 0) {
        const d = this.discs.get(this.on);
        if (d) ctx.drawImage(d[Math.floor(this.turn * R.TURNS) % R.TURNS], DX - RX, DY - RY);
        else {
          ctx.save();
          ctx.translate(DX, DY);
          ctx.scale((RX * 2) / R.D, (RY * 2) / R.D);
          ctx.rotate(this.turn * TAU);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(R.record(this.songs[this.on]), -R.D / 2, -R.D / 2);
          ctx.restore();
        }
        ctx.fillStyle = '#e8ecf4';
        ctx.fillRect(DX - 1, DY - 2, 2, 2);
      }
      // the arm: its shadow, then it, over the record as high as it's lifted
      const { a, up } = this.arm, [px, py] = pivot, lift = Math.round(2 + up * 5);
      const at = (l) => [DX + (ARM.u + Math.cos(a) * l) * RX, DY + (ARM.v + Math.sin(a) * l) * RY];
      const [nx, ny] = at(ARM.l), [bx, by] = at(-0.24), [kx, ky] = at(ARM.l * 0.8);
      line(ctx, px, py + 2, nx + 2, ny + 1, 'rgba(4, 2, 8, 0.6)', 2);
      line(ctx, px, py - 3, bx, by - 3 - up, '#3a3a48', 4);
      line(ctx, px, py - 4, kx, ky - lift, '#8c94a8', 2);
      line(ctx, px, py - 4, kx, ky - lift - 1, '#eef2f8', 1);
      line(ctx, kx, ky - lift, nx, ny - lift + 1, '#c8505a', 3);
      line(ctx, kx, ky - lift - 1, nx, ny - lift, '#f09088', 1);
      ctx.fillStyle = '#1b1420';
      ctx.fillRect(Math.round(nx), Math.round(ny - lift + 3), 1, Math.max(1, lift - 2));
      ctx.fillStyle = '#5c6478';
      ctx.fillRect(px - 3, py - 6, 7, 5);
      ctx.fillStyle = '#b8c0d0';
      ctx.fillRect(px - 2, py - 7, 5, 2);
      // the needles: one on the bottom half of it, one on the top
      [this.low * 0.55 + this.mid * 0.5, this.high * 0.55 + this.mid * 0.45].forEach((v, i) => {
        const [x, y] = ROOM.needles[i], t = lerp(-0.86, 0.78, clamp(v, 0, 1));
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, 24, 16);
        ctx.clip();
        line(ctx, x + 12, y + 16, x + 12 + Math.sin(t) * 13, y + 16 - Math.cos(t) * 13, '#1b1420');
        ctx.restore();
      });
    }

    drawSpeakers(ctx) {
      const { woofer: [wx, wy, wr], tweeter: [tx, ty, tr] } = SPEAKER, kick = Math.max(0, this.low - this.slow);
      const w = B.woofer(Math.round(clamp(this.low * 0.4 + kick * 0.95, 0, 1) * B.CONE)), t = B.tweeter(Math.round(clamp(this.high * 0.8, 0, 1) * B.CONE));
      for (const s of ROOM.speakers) {
        ctx.drawImage(w, s.x + wx - wr, s.y + wy - wr);
        ctx.drawImage(t, s.x + tx - tr, s.y + ty - tr);
      }
    }

    drawCat(ctx) {
      const { x, y } = ROOM.cat, tail = [0, 1, 2, 1][this.beats % 4];
      ctx.fillStyle = 'rgba(8, 3, 12, 0.42)';
      for (let k = -3; k <= 3; k++) ctx.fillRect(x - 25 + Math.abs(k) * 2, y - 2 + k, 50 - Math.abs(k) * 4, 1);
      const c = this.catAwake > 0 ? B.catUp(this.catAwake > 1.2 && this.catAwake < 1.34) : B.cat(Math.floor(this.time / 1.2) % 2, this.going ? tail : 0);
      ctx.drawImage(c, x - B.CAT.x, y - B.CAT.y);
    }

    drawChair(ctx) {
      const { x, y } = ROOM.chair, l = this.looking, way = l ? l.way : 'back', nod = this.going && way !== 'you' ? Math.round(clamp(this.nod, -1, 4)) : 0;
      ctx.drawImage(B.listener(way, !!l && way === 'you' && l.left > 0.5 && l.left < 0.62), x - B.HEAD.x, y - B.CHAIR.h - B.HEAD.y + 14 + nod);
      ctx.drawImage(B.chair(), Math.round(x - B.CHAIR.w / 2), y - B.CHAIR.h);
    }

    /** Both colours of something, while the room's going from one to the other: fn(colour, how much). */
    inColour(fn) {
      if (this.tintIn < 1) fn(this.lastTint, 1 - this.tintIn);
      fn(this.tint, this.tintIn);
    }

    drawNeon(ctx, fx) {
      if (this.neon <= 0) return;
      const { x, y } = ROOM.neon;
      this.inColour((hex, k) => {
        ctx.globalAlpha = k * this.neon;
        ctx.drawImage(A.neon(hex), x, y);
        ctx.globalAlpha = 1;
        if (fx) Lighting.bloom(ctx, Lighting.glow(76, hex, 9, 1.8), x + 44, y + 26, k * this.neon * (0.34 + this.mid * 0.16));
      });
    }

    drawBulbs(ctx, fx) {
      const on = this.lights, glow = Lighting.glow(12, '#ffb050', 4, 1.5);
      ROOM.bulbs.forEach(([x, y], i) => {
        const lit = on > 0.5 + hash1(i) * 0.4, k = lit ? (hash1(i * 3 + Math.floor(this.time * 3 + hash1(i) * 9)) < this.high * 0.6 ? 2 : 1) : 0;
        ctx.drawImage(B.bulb(k), x - 2, y);
        if (fx && lit) Lighting.bloom(ctx, glow, x, y + 4, 0.34 + k * 0.1);
      });
    }

    /** The mirror ball... */
    drawBall(ctx) {
      const { x, y, r } = ROOM.ball, t = this.time * 0.16;
      ctx.fillStyle = '#14101a';
      ctx.fillRect(x - 1, 0, 1, y - r);
      ctx.fillStyle = '#6a6478';
      ctx.fillRect(x - 3, y - r - 2, 5, 2);
      ctx.drawImage(B.ball(Math.floor(((t * 4) % 1) * B.BALL)), x - r - 1, y - r - 1);
    }

    /** ...and its lights, going round the place (not much of them, if nothing's playing). */
    drawSpots(ctx) {
      if (this.lights < 0.2) return;
      const { x } = ROOM.ball, d = ROOM.display, t = this.time * 0.16, loud = this.going ? 0.24 + this.high * 0.4 + this.beat * 0.14 : 0.1, N = 46;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < N; i++) {
        const a = ((i / N + t * 0.35) % 1) * TAU - Math.PI, c = Math.cos(a);
        if (c < 0.36) continue;
        const px = x + Math.tan(a) * 142, py = 40 + hash1(i * 7.1) * 250 * (0.7 + 0.3 / c), w = Math.round(clamp(3 + 1.7 / c, 4, 9));
        if (px > d.x - 8 && px < d.x + d.w && py > d.y - 6 && py < d.y + d.h) continue; // (it's got a light of its own)
        ctx.globalAlpha = loud * this.lights * Math.min(1, (c - 0.36) * 5);
        ctx.drawImage(B.spot(w, i % 3 ? this.tint : '#ffe8c0'), Math.round(px), Math.round(py));
      }
      ctx.restore();
    }

    /** The display along the front of the deck: what's on, and how far it's got. */
    drawDisplay(ctx) {
      const { x: X, y: Y, w, h } = ROOM.display, m = this.music, big = NT.Fonts.large, small = NT.Fonts.small;
      const on = this.neon;
      if (on <= 0) return;
      ctx.save();
      ctx.globalAlpha = on;
      ctx.beginPath();
      ctx.rect(X, Y, w, h);
      ctx.clip();
      const song = m.current, hex = this.tint, dim = NT.Color.mix(hex, '#0c0a14', 0.68);
      const says = m.state === 'unavailable' ? 'no music files' : m.state === 'blocked' ? 'press any key' : this.busy ? '\u2022 \u2022 \u2022' : song ? song.title : '';
      const room = w - 28, wide = big.measure(says), lap = wide + 48;
      // (a name that's too long for it goes past, stops at the start of it for a bit, and goes past again)
      let tx = X + 5;
      if (wide > room) tx -= Math.round(Math.max(0, ((this.scroll * 26) % (lap + 60)) - 60));
      ctx.save();
      ctx.beginPath();
      ctx.rect(X + 4, Y, room + 2, h);
      ctx.clip();
      big.draw(ctx, says, tx, Y + 2, { color: hex });
      if (wide > room) big.draw(ctx, says, tx + lap, Y + 2, { color: hex });
      ctx.restore();
      this.drawRepeat(ctx, X + w - 14, Y + 6, m.state === 'paused' ? dim : hex);
      // how far it's got
      const len = m.length, pos = this.busy ? 0 : Math.min(m.position, len || Infinity), by = Y + 23, bx = X + 30, bw = w - 60;
      small.draw(ctx, m.state === 'paused' && Math.floor(this.time * 2) % 2 ? '-:--' : clock(pos), X + 6, by - 2, { color: hex });
      small.draw(ctx, len && !this.busy ? clock(len) : '-:--', X + w - 6, by - 2, { color: hex, align: 'right' });
      for (let i = 0; i < bw; i += 4) {
        ctx.fillStyle = len && (i + 2) / bw <= pos / len ? hex : dim;
        ctx.fillRect(bx + i, by + 1, 3, 3);
      }
      // (glass)
      ctx.globalAlpha = on * 0.07;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(X, Y, w, 9);
      ctx.fillStyle = '#000000';
      ctx.globalAlpha = on * 0.2;
      for (let y = Y + 1; y < Y + h; y += 2) ctx.fillRect(X, y, w, 1);
      ctx.restore();
      // the lamps over it: bass on the left, treble on the right
      const [lx, ly] = ROOM.lamps;
      for (let i = 0; i < 14; i++) {
        const p = i / 13, v = (p < 0.5 ? lerp(this.low, this.mid, p * 2) : lerp(this.mid, this.high, p * 2 - 1)) * (0.72 + hash1(i * 5 + Math.floor(this.time * 11)) * 0.42);
        const n = Math.round(v * 4);
        for (let k = 0; k < 4; k++) {
          if (k >= n) continue;
          ctx.fillStyle = k === 3 ? '#ff6a5a' : k === 2 ? '#ffd45c' : hex;
          ctx.fillRect(lx + i * 4, ly + 6 - k * 2, 3, 1);
        }
      }
    }

    /** Round and round: two arrows, and a 1 if it's just the one. */
    drawRepeat(ctx, x, y, color) {
      ctx.fillStyle = color;
      if (!this.all) {
        ctx.fillRect(x - 5, y + 2, 1, 6);
        ctx.fillRect(x - 6, y + 3, 1, 1);
        ctx.fillRect(x - 6, y + 7, 3, 1);
      }
      ctx.fillRect(x + 1, y + 1, 8, 1);
      ctx.fillRect(x, y + 2, 1, 3);
      ctx.fillRect(x + 7, y - 1, 1, 5);
      ctx.fillRect(x + 8, y, 1, 3);
      ctx.fillRect(x + 2, y + 7, 8, 1);
      ctx.fillRect(x + 10, y + 4, 1, 3);
      ctx.fillRect(x + 3, y + 5, 1, 5);
      ctx.fillRect(x + 2, y + 6, 1, 3);
    }

    /** What the song's colour does to the place: up the wall behind the deck, over the rug, out of the speakers. */
    drawGlow(ctx) {
      const k = this.neon;
      if (k <= 0) return;
      this.inColour((hex, a) => {
        const big = Lighting.glow(120, hex, 8, 2);
        Lighting.bloom(ctx, big, 320, 236, a * k * (0.1 + this.low * 0.16));
        ctx.save();
        ctx.translate(320, 322);
        ctx.scale(1.5, 0.36);
        Lighting.bloom(ctx, big, 0, 0, a * k * (0.18 + this.low * 0.2));
        ctx.restore();
      });
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const r of this.rings) {
        const n = Math.round(r.r);
        ctx.globalAlpha = clamp(1 - (n - SPEAKER.woofer[2] - 3) / 15, 0, 1) * 0.3;
        ctx.drawImage(B.ring(n, this.tint), r.x - n - 1, r.y - n - 1);
      }
      ctx.restore();
    }
  }

  NT.RecordRoom = RecordRoom;
})(window.NT);
