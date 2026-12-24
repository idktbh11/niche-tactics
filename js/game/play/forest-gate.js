/*
 * The far end of the greenever forest (the forest state, js/game/states/forest-state.js, runs it: this.gate):
 *
 *   the gate    a long way past the rustle (Forest.GATE_AT), the forest stops at a wall - and in it, a gate. A huge
 *               one: two round towers, doors of dark wood and iron with a tree in gold across them, gold leaves on
 *               spikes along the top (js/art/gate-art.js). You stop ("what the... a gate?"), and look up it - and up,
 *               and up (the camera goes with you: camY) - and back down. "uh... i think i'll just climb over it, i
 *               guess." (story.gate)
 *   the climb   up the middle of the doors, a hold at a time, facing them (from behind: js/art/hero-back.js): the
 *               next one lights up, where your hand will go, with the key it wants - [w] up to it, [space] a jump up
 *               to one further off, [a] / [d] across to one on the left / right (those keys themselves, or the
 *               arrows: not your keybinds). Get it right and you're up to it (the hand on that side up first: side);
 *               the wrong key, or too long about it (the ring round the key runs out, and it runs out quicker the
 *               higher you get), and your hand slips: down to the hold before. At the top you haul yourself over
 *               the rail
 *   the top     ...and sit on it, between two gold leaves, and look: the kingdom, all of it, spread out under the
 *               trees (the panorama). The forest's music goes. Then you hop down off it, into the kingdom
 *               (story.kingdom: js/game/states/kingdom-state.js)
 *
 * A save continued once you've seen the gate (not been over it) starts a way short of it: walk up to it and climb it
 * ([interact]). Hold [pause] to skip the gate's lines (to the climb) or the view from the top (into the kingdom); not
 * the climb itself.
 */
(function (NT) {
  'use strict';

  const { Ease, rand, approach, clamp, lerp } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const SPOT = 250; // px short of the gate: where you see it, and stop
  const LOOK = 370; // how far up the camera goes, looking up it (px: the tops of its towers)
  // the climb: the holds' keys in order (S: [space]) - each one up (w: 1, S: 1.8), across and a little up (a / d) - and
  // how long you've got at each (seconds, at the bottom and at the top)
  const ROUTE = 'WWDWSAWAWSDWDWSAWW';
  const STEP = { W: [0, 1], S: [0, 1.8], A: [-1, 0.35], D: [1, 0.35] };
  const ACROSS = 26; // px across, for a / d
  const LIMIT = [2.3, 1.25];
  const SLIP = { fall: 0.36, stun: 0.45 };
  const KEYS = { KeyW: 'W', ArrowUp: 'W', Space: 'S', KeyA: 'A', ArrowLeft: 'A', KeyD: 'D', ArrowRight: 'D' };
  const LABEL = { W: 'w', S: 'space', A: 'a', D: 'd' };
  const PERCH_X = 316; // (where you sit on the rail, up top: between two of its leaves)
  const HAND = { x: 7, y: 34 }; // (where the hand that's up is, from your feet: right of you on side 0, left on 1)

  /** Where each hold is: { dx (from the seam), h (your feet, up off the ground), key (to get to it) } - the first's the ground. */
  function holds() {
    const G = NT.GateArt.GATE, top = G.floor - G.rail - 38; // (your hands on the rail: you're up)
    const raw = [{ dx: 0, h: 0, key: null }];
    let dx = 0, h = 0;
    for (const k of ROUTE) {
      let [sx, up] = STEP[k];
      let key = k;
      if (sx && Math.abs(dx + sx * ACROSS) > 84) {
        sx = -sx;
        key = sx < 0 ? 'A' : 'D';
      }
      dx += sx * ACROSS;
      h += up;
      raw.push({ dx, h, key });
    }
    // (spread evenly up to the top)
    return raw.map((o) => ({ dx: o.dx, h: Math.round((o.h / h) * top), key: o.key }));
  }

  class ForestGate {
    constructor(play) {
      this.play = play;
      this.game = play.game;
      this.beat = null; // which beat is running ('gate' | 'climb' | 'top')
      this.cam = null; // the camera across, while a beat has it: { x }
      this.camY = 0; // ...and up (px: how far up it's looking)
      this.climb = null; // the minigame: { holds, i (the one you're on), time, limit, moving, stun, slips, side }
      this.perch = null; // the view from the top: { t, hop }
      this.route = holds();
    }

    get story() {
      return this.play.hero.story;
    }

    /** The highest the camera goes along (the right-hand tower at the right of the screen). */
    static camMax() {
      return NT.Forest.GATE_AT + NT.GateArt.GATE.w / 2 + 6 - W;
    }

    // --- the beats ----------------------------------------------------------------------------

    /** What happens next (called while you're out there, free and in control). */
    check() {
      const play = this.play, p = play.player;
      if (this.beat || this.story.gate || !p.onGround || (p.state !== 'idle' && p.state !== 'run')) return;
      if (p.x >= NT.Forest.GATE_AT - SPOT) this.start('gate', this.gateScene());
    }

    start(name, gen) {
      this.beat = name;
      this.freeze();
      this.play.script = this.game.scripts.start(gen);
    }

    freeze() {
      const play = this.play, p = play.player;
      play.cutscene = true;
      play.tip = null;
      play.look = null;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.headTurn = 0;
      p.invuln = 1e9;
      for (const e of play.foes) e.gone = true;
    }

    release() {
      const play = this.play, p = play.player;
      this.beat = null;
      this.cam = null;
      play.cutscene = false;
      p.invuln = 0.5;
      p.pinned = false;
      p.animRate = 1;
      p.control = true;
      p.toFree();
    }

    /** Walk to x (on the ground), at a walk. */
    *walkTo(x, rate = 0.9) {
      const p = this.play.player;
      p.facing = x >= p.x ? 1 : -1;
      p.setAnim('walk', true);
      while (Math.abs(p.x - x) > 0.5) {
        p.body.x = approach(p.body.x, x, rate);
        yield null;
      }
      p.setAnim('idle', true);
    }

    /** The gate: you stop, look up it (and up), and back down - and you'll just climb it, then. */
    *gateScene() {
      const play = this.play, g = this.game, p = play.player, v = play.vfx, Fo = NT.Forest;
      p.facing = 1;
      p.setAnim('idle', true);
      play.gait = null; // (you stand up for this)
      g.audio.play('gateReveal');
      v.label(p.x, p.y - 48, '?', '#ffe27a', true);
      this.cam = { x: play.camX };
      const across = g.tweens.to(this.cam, { x: ForestGate.camMax() }, 1.6, { ease: Ease.inOutCubic });
      yield 0.5;
      yield* this.walkTo(Fo.GATE_AT - 90, 0.7);
      yield () => across.done;
      // ...up it
      p.setAnim('lookUp', true);
      const up = g.tweens.to(this, { camY: LOOK }, 2.4, { ease: Ease.inOutCubic });
      yield* play.say('gate', { hold: 0.4 });
      yield () => up.done;
      yield 0.7;
      const down = g.tweens.to(this, { camY: 0 }, 1.3, { ease: Ease.inOutCubic });
      yield () => down.done;
      p.setAnim('idle', true);
      yield 0.3;
      this.story.gate = true;
      play.save();
      yield* play.say('climb', { hold: 0.3 });
      yield 0.2;
      yield* this.startClimb();
    }

    // --- the climb ---------------------------------------------------------------------------------

    /** Up to the seam, hands on the door, and up you go. */
    *startClimb() {
      const play = this.play, g = this.game, p = play.player, Fo = NT.Forest;
      this.beat = 'climb';
      this.cam = { x: ForestGate.camMax() };
      play.gait = null;
      yield* this.walkTo(Fo.GATE_AT, 0.9);
      p.facing = 1;
      p.pinned = true;
      p.body.vx = 0;
      p.body.vy = 0;
      p.setAnim('backIdle', true); // (turned to face it)
      yield 0.22;
      p.setAnim('gateA', true);
      g.audio.play('gateGrab');
      this.climb = { i: 0, time: 0, limit: LIMIT[0], moving: null, stun: 0, slips: 0, side: 0, flash: 0 };
      play.tip = null;
      yield () => !this.climb;
    }

    /** Which hand's up after the move to hold i: across to the left, the left (1); to the right, the right (0); up, the other one. */
    sideFor(i, side) {
      const k = this.route[i].key;
      return k === 'A' ? 1 : k === 'D' ? 0 : side ^ 1;
    }

    /** Where hold i puts you. */
    holdAt(i) {
      const o = this.route[i];
      return { x: NT.Forest.GATE_AT + o.dx, y: this.play.level.floor - o.h };
    }

    /** A key pressed while climbing: true if it was the climb's. */
    key(code) {
      const C = this.climb, play = this.play;
      if (!C) return false;
      if (this.game.keybinds.matches('pause', code) || code === 'Escape') {
        play.openPause();
        return true;
      }
      const k = KEYS[code];
      if (!k || !this.game.input.pressed.has(code)) return true; // (nothing else does anything up here; a key held down isn't pressed again)
      if (C.moving || C.stun > 0 || C.i >= this.route.length - 1) return true;
      if (k === this.route[C.i + 1].key) this.reach();
      else this.slip();
      return true;
    }

    /** The right key: up (across) to the next hold. */
    reach() {
      const C = this.climb, play = this.play, p = play.player, g = this.game, next = this.route[C.i + 1];
      const from = this.holdAt(C.i), to = this.holdAt(C.i + 1);
      C.moving = { from, to, t: 0, dur: next.key === 'S' ? 0.34 : 0.22, key: next.key };
      C.side = this.sideFor(C.i + 1, C.side);
      p.facing = 1; // (facing the gate the whole way: from behind, left is left)
      p.setAnim(next.key === 'S' ? 'gateJump' : C.side ? 'pullB' : 'pullA', true);
      g.audio.play(next.key === 'S' ? 'gateLeap' : 'gateGrab');
      if (next.key === 'S') play.vfx.dust(p.x, p.y, 3, { spread: 6, up: 6 });
    }

    /** The wrong key, or too slow: your hand slips, and you're down to the hold before. */
    slip() {
      const C = this.climb, play = this.play, p = play.player, g = this.game, v = play.vfx;
      C.slips++;
      g.audio.play('gateSlip');
      g.audio.play('gasp');
      g.camera.shake(0.12);
      p.setAnim('gateSlip', true);
      v.label(p.x, p.y - 50, '!', '#ff8a5a', true);
      const at = { x: p.x + (C.side ? -HAND.x : HAND.x), y: p.y - HAND.y }; // (the hand that let go)
      for (let k = 0; k < 6; k++) v.particles.spawn({ x: at.x + rand(-3, 3), y: at.y + rand(-2, 2), vx: rand(-30, 30), vy: rand(-40, 10), ay: 500, life: rand(0.5, 0.9), colors: ['#5c3a24', '#764d2f', '#3a3f48'], size: 1, layer: 1 });
      const back = Math.max(0, C.i - 1);
      C.moving = { from: { x: p.x, y: p.y }, to: this.holdAt(back), t: 0, dur: SLIP.fall, slip: true };
      C.i = back;
      C.stun = SLIP.fall + SLIP.stun;
    }

    /** Every frame, while climbing (the forest state's update). */
    updateClimb(dt) {
      const C = this.climb, play = this.play, p = play.player, g = this.game;
      if (!C) return;
      C.flash += dt;
      const M = C.moving;
      if (M) {
        M.t += dt;
        const k = Math.min(1, M.t / M.dur), e = M.slip ? Ease.inQuad(k) : Ease.outQuad(k);
        p.body.x = lerp(M.from.x, M.to.x, e);
        p.body.y = lerp(M.from.y, M.to.y, e) - (M.key === 'S' ? Math.sin(k * Math.PI) * 8 : 0);
        if (k >= 1) {
          C.moving = null;
          if (M.slip) {
            p.setAnim(C.side ? 'gateB' : 'gateA', true);
            if (C.i === 0) {
              play.vfx.dust(p.x, p.y, 6, { spread: 8, up: 10 });
              g.audio.play('grassLand');
            }
          } else {
            C.i++;
            p.setAnim(C.side ? 'gateB' : 'gateA', true);
            if (C.i >= this.route.length - 1) {
              this.top();
              return;
            }
          }
          C.time = 0;
          C.limit = lerp(LIMIT[0], LIMIT[1], C.i / (this.route.length - 1));
        }
      } else if (C.stun > 0) {
        C.stun -= dt;
      } else {
        C.time += dt;
        if (C.time >= C.limit) this.slip();
      }
      // the camera: up with you
      const want = clamp(this.play.level.floor - p.y - 120, 0, 380);
      this.camY += (want - this.camY) * Math.min(1, dt * 5);
    }

    /** At the rail: hauled over it, and sat on it - and the view. */
    top() {
      const play = this.play, g = this.game, p = play.player;
      this.climb = null;
      this.beat = 'top';
      g.audio.play('gateHaul');
      p.setAnim('perch', true);
      p.facing = 1;
      play.script = g.scripts.start(this.topScene());
    }

    *topScene() {
      const play = this.play, g = this.game, p = play.player;
      const G = NT.GateArt.GATE;
      p.body.y = play.level.floor - (G.floor - G.rail) + 2;
      yield 0.5;
      g.fadeColor = '#000000';
      const out = g.tweens.to(g, { fade: 1 }, 0.5, { ease: Ease.inQuad });
      yield () => out.done;
      // the view from up there
      this.perch = { t: 0, hop: 0 };
      play.hud.show = 0;
      g.audio.music.stop(2.4);
      g.audio.play('kingdomView');
      g.tweens.to(g, { fade: 0 }, 0.9, { ease: Ease.outQuad });
      yield 4.2;
      // ...and down off it, into it
      p.setAnim('hopOff', true);
      g.audio.play('whoosh');
      g.tweens.to(this.perch, { hop: 1 }, 0.55, { ease: Ease.inQuad });
      yield 0.35;
      const out2 = g.tweens.to(g, { fade: 1 }, 0.4, { ease: Ease.inQuad });
      yield () => out2.done;
      yield* this.over();
    }

    /** Over it: into the kingdom. */
    *over() {
      const play = this.play, g = this.game;
      this.story.gate = true;
      this.story.kingdom = true;
      play.leaving = true;
      play.save();
      g.audio.voice.stop();
      yield 0.3;
      g.states.change('kingdom', { slot: play.slot, arrive: true });
    }

    /** Hold [pause]: past the gate's lines (to the climb), or past the view from the top (into the kingdom). */
    skip() {
      const play = this.play, g = this.game, p = play.player;
      if (this.beat !== 'gate' && this.beat !== 'top') return false;
      g.scripts.stop(play.script);
      g.audio.voice.stop();
      play.box.hide();
      play.cues = [];
      g.tweens.kill(this);
      g.tweens.kill(this.cam || {});
      if (this.beat === 'top') {
        if (this.perch) g.tweens.kill(this.perch);
        g.tweens.kill(g);
        g.fadeColor = '#000000';
        g.fade = 1;
        play.script = g.scripts.start(this.over());
        return true;
      }
      this.camY = 0;
      this.story.gate = true;
      play.save();
      p.body.x = NT.Forest.GATE_AT - 40;
      play.camX = ForestGate.camMax();
      play.script = g.scripts.start(this.startClimb());
      return true;
    }

    skippable() {
      return this.beat === 'gate' || (this.beat === 'top' && !!this.perch && this.perch.hop === 0);
    }

    // --- you, at the gate ---------------------------------------------------------------------------

    interactables(list) {
      if (this.story.gate && !this.beat) list.push({ x: NT.Forest.GATE_AT, y: this.play.level.floor, label: 'climb the gate', act: () => this.start('climb', this.startClimb()) });
      return list;
    }

    // --- drawing -----------------------------------------------------------------------------------

    /** The climb, over the world: the hold you're after lit up, the key it wants on it, the time you've got going round. */
    renderClimb(ctx, ox, oy) {
      const C = this.climb;
      if (!C || C.i >= this.route.length - 1) return;
      const next = this.route[C.i + 1], at = this.holdAt(C.i + 1), p = this.play.player;
      const side = C.moving && !C.moving.slip ? C.side : this.sideFor(C.i + 1, C.side);
      const hx = Math.round(at.x + (side ? -HAND.x : HAND.x) + ox), hy = Math.round(at.y - HAND.y + oy); // (where your hand goes)
      const k = C.moving || C.stun > 0 ? 0 : 1 - C.time / C.limit;
      const pulse = 0.5 + 0.5 * Math.sin(C.flash * 10);
      const m = NT.GateArt.holdMark(pulse);
      ctx.drawImage(m, hx - (m.width >> 1), hy - (m.height >> 1));
      if (C.moving || C.stun > 0) return;
      // the key, on a little plate over the hold, the time round it
      const label = LABEL[next.key], font = NT.Fonts.small, K = NT.UITheme.COLORS;
      const tw = Math.max(14, font.measure ? font.measure(label) + 8 : label.length * 6 + 8), th = 14;
      const bx = hx - (tw >> 1), by = hy - 22 - (next.key === 'S' ? 2 : 0);
      ctx.fillStyle = K.ink;
      ctx.fillRect(bx - 1, by - 1, tw + 2, th + 2);
      ctx.fillStyle = k < 0.3 && Math.floor(C.flash * 12) % 2 ? '#7a2a22' : '#2a2433';
      ctx.fillRect(bx, by, tw, th);
      ctx.fillStyle = '#4a4058';
      ctx.fillRect(bx, by + th - 2, tw, 2);
      font.draw(ctx, label, hx, by + 3, { color: K.paper, align: 'center' });
      // the time left: a bar under it that runs out
      ctx.fillStyle = K.ink;
      ctx.fillRect(bx - 1, by + th + 2, tw + 2, 4);
      ctx.fillStyle = k < 0.3 ? '#ff6a4a' : K.gold;
      ctx.fillRect(bx, by + th + 3, Math.round(tw * clamp(k, 0, 1)), 2);
      // and which way it is from you
      const dx = at.x - p.x, dy = at.y - p.y;
      if (Math.hypot(dx, dy) > 4) {
        const a = Math.atan2(dy, dx), r = 14;
        const ax = Math.round(p.x + ox + Math.cos(a) * r + 4), ay = Math.round(p.y - 30 + oy + Math.sin(a) * r);
        ctx.fillStyle = K.gold;
        ctx.fillRect(ax - 1, ay - 1, 3, 3);
      }
    }

    /** How high you've got (screen space): a bar up the right side, the top marked in gold. */
    renderHeight(ctx) {
      const C = this.climb;
      if (!C) return;
      const K = NT.UITheme.COLORS, x = W - 18, y0 = 60, h = 200;
      const p = this.play.player, top = this.route[this.route.length - 1].h;
      const u = clamp((this.play.level.floor - p.y) / top, 0, 1);
      ctx.fillStyle = K.ink;
      ctx.fillRect(x - 2, y0 - 2, 8, h + 4);
      ctx.fillStyle = '#2a2433';
      ctx.fillRect(x, y0, 4, h);
      ctx.fillStyle = K.gold;
      ctx.fillRect(x, y0 + h - Math.round(h * u), 4, Math.round(h * u));
      ctx.fillStyle = '#fff2a8';
      ctx.fillRect(x - 3, y0 - 3, 10, 2);
      ctx.fillStyle = K.paper;
      ctx.fillRect(x - 3, y0 + h - Math.round(h * u) - 1, 10, 2);
    }

    /**
     * The view from the top: the kingdom, the rail across the bottom, you sat on it between two of its leaves - then
     * off it, down the far side (behind it).
     */
    renderPerch(ctx) {
      const P = this.perch, play = this.play, p = play.player, V = NT.KingdomViews;
      const t = play.time, sx = Math.round(this.game.camera.shakeX);
      ctx.drawImage(V.panorama(), sx, 0);
      // birds, going over
      for (let i = 0; i < 4; i++) {
        const bx = ((t * (18 + i * 5) + i * 170) % (W + 80)) - 40, by = 60 + i * 14 + Math.sin(t * 2 + i) * 4, k = Math.floor(t * 9 + i) % 4;
        ctx.drawImage(NT.ForestArt.bird(k === 3 ? 1 : k), Math.round(bx), Math.round(by));
      }
      const rail = V.rail(), ry = H - rail.height + 6;
      const f = p.rig.frame(p.anim, p.frameIndex(), 1);
      const x = Math.round(PERCH_X + P.hop * 18), y = Math.round(ry + 57 - P.hop * 6 + P.hop * P.hop * 70);
      const behind = P.hop > 0.3;
      if (behind && P.hop < 1) p.rig.drawFrame(ctx, f, x, y);
      ctx.drawImage(rail, sx, ry);
      if (!behind) p.rig.drawFrame(ctx, f, x, y);
    }
  }

  ForestGate.SPOT = SPOT;
  ForestGate.LOOK = LOOK;
  ForestGate.ROUTE = ROUTE;
  ForestGate.LIMIT = LIMIT;
  ForestGate.KEYS = KEYS;
  ForestGate.holds = holds;
  NT.ForestGate = ForestGate;
})(window.NT);
