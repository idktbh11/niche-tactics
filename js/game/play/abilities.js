/*
 * Moves: the abilities each class learns in its skill tree, used with the
 * move 1 / 2 / 3 keys. The player runs one at a time in its 'ability' state:
 *   start(p, s, i, a)        set it up (a: scratch data for this use; a.slot is its key)
 *   update(p, dt, s, i, a)   every frame; return false when it's over
 * Fields: name, icon, cd (seconds), mana / arrows (needed to start; mana is
 * paid up front), air ('only': can't be used on the ground), hang (gravity
 * scale while it runs in the air). The player's ability helpers (useAnim,
 * crossed, inWindow, strikeBox...) are in player.js.
 */
(function (NT) {
  'use strict';

  const { rand, clamp } = NT.Utils;
  const TAU = Math.PI * 2;

  /**
   * A body turning on the spot (the spinning kicks): the frame squeezed as it goes side-on, flipped round
   * for the half of the turn it has its back to you. phi: how far round (0 = facing the way it started).
   */
  function drawTurning(p, ctx, ox, oy, phi, face) {
    const c = Math.cos(phi);
    const f = p.rig.frame(p.anim, p.frameIndex(), c >= 0 ? face : -face);
    if (!f.canvas) return;
    const sx = Math.max(0.25, Math.abs(c)), x = p.x + ox, y = p.y + oy;
    ctx.drawImage(f.canvas, Math.round(x - f.ax * sx), Math.round(y - 1 - f.ay), Math.max(1, Math.round(f.canvas.width * sx)), f.canvas.height);
  }

  /** The whirlwind's wooden sword, swung round level: foreshortened when it points at (or away from) you. */
  function drawSpinSword(ctx, cx, cy, phi, face) {
    const dx = face * Math.cos(phi), dy = Math.sin(phi) * 0.28;
    for (let r = 5; r <= 21; r++) {
      const px = Math.round(cx + dx * r), py = Math.round(cy + dy * r);
      ctx.fillStyle = '#6e4a2a';
      ctx.fillRect(px, py, 2, 2);
      ctx.fillStyle = r > 18 ? '#fff4d8' : '#e0b880';
      ctx.fillRect(px, py, 1, 1);
    }
    ctx.fillStyle = '#4a3020';
    ctx.fillRect(Math.round(cx + dx * 4) - 1, Math.round(cy + dy * 4) - 1, 3, 3);
  }

  const MOVES = {
    // --- fighter --------------------------------------------------------------------

    quickKick: {
      // a spinning kick: a step in, a whole turn on the standing foot, and the heel whips round high
      name: 'quick kick', icon: 'snap', cd: 4, hang: 0.3,
      start(p, s, i, a) {
        a.face = p.facing;
        a.phi = 0;
        p.useAnim('qkick');
        p.body.vx = p.facing * 70; // the step in
        p.sfx('whiffHeavy', { pitch: 0.9 });
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx, A = p.rig.anim('qkick');
        if (p.crossed('spin', a)) {
          p.sfx('kickSpin');
          v.dust(p.x, p.y, 5, { spread: 6, up: 10 });
        }
        // the turn: once round between 'spin' and 'hit', the chambered foot sweeping a ring round you
        const last = a.phi;
        a.phi = clamp((p.animTick - A.marks.spin) / (A.marks.hit - A.marks.spin), 0, 1) * TAU;
        if (a.phi > last && a.phi < TAU) {
          v.add(new NT.VFX.SpinArc(p.x, p.y - 12, 13, last, a.phi, a.face, p.colors.slash, 0.14));
          p.body.vx = a.face * 40;
        }
        if (p.crossed('hit', a)) {
          // round, and the leg comes out high, sweeping up through whatever's in front
          p.facing = a.face;
          const at = p.at(14, -22);
          p.body.vx = p.facing * 90;
          v.slash(p.x + p.facing * 4, p.y - 18, p.facing, { r: 22, w: 7, a0: 150, a1: -55, colors: p.colors.slash, fps: 42 });
          v.wind(at.x, at.y, p.facing, { n: 8, len: 16, speed: 340, color: p.colors.light, spread: 6 });
          v.pop(at.x, at.y, '#ffffff', 10);
          v.dust(p.x, p.y, 6, { spread: 8, up: 14 });
          p.sfx('quickKick');
        }
        if (p.inWindow('hit', 'hitEnd')) p.strikeBox([0, -40, 33, 38], { dmg: 18, kb: 150, hitstop: 0.1, heavy: true, sound: 'hitQuickKick', status: { stun: 1.4 } }, a);
        if (a.phi >= TAU || p.animTick < A.marks.spin) p.decelerate(dt, 700);
        return !p.animDone();
      },
      render(p, ctx, ox, oy, a) {
        const spinning = a.phi > 0 && a.phi < TAU;
        if (spinning) drawTurning(p, ctx, ox, oy, a.phi, a.face);
        else p.rig.drawFrame(ctx, p.currentFrame(), p.x + ox, p.y + oy);
      },
    },

    uppercut: {
      name: 'uppercut', icon: 'uppercut', cd: 5,
      start(p, s, i, a) {
        a.air = !p.onGround;
        p.useAnim('uppercut');
        p.sfx('whiffHeavy', { pitch: 0.9 });
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx;
        if (p.crossed('hit', a)) {
          // up you go, fist first - and the air combo starts over, even if it was cooling down (so a slam,
          // then an uppercut, then the whole air string again); the uppercut's own cooldown keeps it from going on forever
          p.body.vy = a.air ? -260 : -370;
          p.body.vx = p.facing * 50;
          p.body.onGround = false;
          p.jumping = true;
          p.cut = true;
          p.airComboCd = 0;
          p.airHits = 0;
          v.slash(p.x + p.facing * 4, p.y - 26, p.facing, { r: 20, w: 6, a0: 80, a1: -105, colors: p.colors.slash, fps: 36 });
          v.windV(p.x + p.facing * 8, p.y - 30, -1, { n: 6, color: p.colors.light, speed: 300, len: 14, spread: 5 });
          if (!a.air) v.dust(p.x, p.y, 6, { spread: 6, up: 24 });
          p.sfx('uppercut');
        }
        if (p.inWindow('hit', 'hitEnd')) p.strikeBox([0, -50, 25, 48], { dmg: 13, kb: 20, hitstop: 0.08, heavy: true, sound: 'hitUppercut', launch: a.air ? 300 : 380 }, a);
        if (p.passed('hitEnd')) {
          // free to keep the air combo going
          p.comboStep = 0;
          p.comboTimer = 0;
          return false;
        }
        return true;
      },
    },

    aerialKick: {
      // a spin in the air, tucked up tight, then the dive kick out of it
      name: 'aerial kick', icon: 'dive', cd: 2.5, air: 'only',
      SPIN: 0.24,
      start(p, s, i, a) {
        a.down = i.down || !i.dir;
        if (!a.down) p.facing = i.dir;
        a.face = p.facing;
        a.phi = 0;
        a.vx = a.down ? 0 : p.facing * 330;
        a.vy = a.down ? 480 : 360;
        p.useAnim('airSpin');
        p.body.vx = 0;
        p.body.vy = -80; // up a little into the spin
        p.play.vfx.ring(p.x, p.y - 16, 3, 14, 2, 0.16, p.colors.light);
        p.sfx('kickSpin', { pitch: 1.2 });
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx, SPIN = MOVES.aerialKick.SPIN;
        if (a.time < SPIN) {
          // once round, hanging there
          const last = a.phi;
          a.phi = (a.time / SPIN) * TAU;
          v.add(new NT.VFX.SpinArc(p.x, p.y - 16, 12, last, a.phi, a.face, p.colors.slash, 0.12));
          p.body.vx = 0;
          p.body.vy = Math.min(p.body.vy + 500 * dt, 10);
          return true;
        }
        if (!a.diving) {
          // ...and out of it, straight into the dive
          a.diving = true;
          a.phi = TAU;
          p.facing = a.face;
          p.setAnim(a.down ? 'stomp' : 'diveKick', true);
          v.ring(p.x, p.y - 16, 3, 16, 2, 0.16, p.colors.light);
          p.sfx('diveStart');
        }
        p.body.vx = a.vx;
        p.body.vy = a.vy;
        a.trail = (a.trail || 0) - dt;
        if (a.trail <= 0) {
          a.trail = 0.035;
          v.afterimage(p.rig.silhouette(p.currentFrame(), p.colors.main), p.x, p.y, 0.16, 0.45);
        }
        if (Math.random() < 0.6) v.windV(p.x + rand(-4, 4), p.y - 22, -1, { n: 1, color: p.colors.light, speed: 80, len: 10, spread: 3 });
        const box = a.down ? [-7, -12, 14, 14] : [-2, -14, 16, 16];
        if (p.strikeBox(box, { dmg: 15, kb: 150, hitstop: 0.08, heavy: true, sound: 'hitKick', spike: 520 }, a)) {
          // bounce off them, ready for more
          p.body.vy = -280;
          p.body.vx = -p.facing * 40;
          p.jumping = true;
          p.cut = true;
          p.comboStep = 0;
          p.comboTimer = 0;
          return false;
        }
        if (p.onGround) {
          if (a.time < MOVES.aerialKick.SPIN + 0.02) return true; // (still spinning up off the ground)
          v.quake(p.x, p.y, { r: 30, color: p.colors.light });
          p.strikeRadius(p.x, p.y - 6, 22, { dmg: 7, kb: 120, hitstop: 0.04, sound: 'hitKick' });
          p.game.camera.shake(0.2);
          p.sfx('diveLand');
          p.setState('land');
          p.setAnim('land', true);
          return false;
        }
        return a.time < 1.7;
      },
      render(p, ctx, ox, oy, a) {
        if (a.phi > 0 && a.phi < TAU) drawTurning(p, ctx, ox, oy, a.phi, a.face);
        else p.rig.drawFrame(ctx, p.currentFrame(), p.x + ox, p.y + oy);
      },
    },

    // --- sword holder ------------------------------------------------------------------

    airCut: {
      name: 'air cut', icon: 'aircut', cd: 3.5, hang: 0.3,
      start(p, s) {
        p.useAnim('cut', s.atkSpeed);
        p.sfx('swordDraw');
      },
      update(p, dt, s, i, a) {
        if (p.crossed('hit', a)) {
          p.body.vx = p.facing * 60;
          p.play.vfx.slash(p.x + p.facing * 6, p.y - 18, p.facing, { r: 26, w: 8, a0: -140, a1: 50, colors: p.colors.slash, fps: 34 });
          p.play.spawnWave(p, { kind: 'cut', dmg: 14, speed: 380, life: 0.7, y: -18, color: p.colors, quiet: true });
          p.sfx('airCut');
        }
        p.decelerate(dt, 700);
        return !p.animDone();
      },
    },

    whirlwind: {
      name: 'whirlwind', icon: 'whirl', cd: 6, hang: 0.25,
      start(p, s, i, a) {
        a.face = p.facing;
        a.phi = 0; // how far round you've spun
        a.cuts = 0;
        p.useAnim('whirl');
        p.sfx('whirlwind');
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx;
        const TURNS = 3, TIME = 0.6;
        const last = a.phi;
        a.phi = Math.min(1, a.time / TIME) * TURNS * Math.PI * 2;
        const cx = p.x, cy = p.y - 17;
        // the trail: the arcs the blade swept this frame, flattened like a circle seen from the side
        if (a.phi > last) {
          v.add(new NT.VFX.SpinArc(cx, cy - 1, 21, last, a.phi, a.face, p.colors.slash, 0.18));
          v.add(new NT.VFX.SpinArc(cx, cy - 1, 15, last, a.phi, a.face, p.colors.slash, 0.11));
        }
        // a cut every time the blade comes round the front
        const cuts = Math.min(TURNS, Math.floor(a.phi / (Math.PI * 2) + 0.9));
        while (a.cuts < cuts) {
          a.cuts++;
          v.wind(cx - 18, cy, -1, { n: 4, len: 12, speed: 200, color: p.colors.light, spread: 10 });
          v.wind(cx + 18, cy, 1, { n: 4, len: 12, speed: 200, color: p.colors.light, spread: 10 });
          v.dust(cx, p.y, 4, { spread: 14, up: 12 });
          p.sfx('whirlCut', { pitch: 0.9 + a.cuts * 0.1 });
          p.strikeRadius(cx, cy, 46, { dmg: 8, kb: 110, hitstop: 0.05, sound: 'hitBlade' });
        }
        p.decelerate(dt, 500);
        if (a.time >= TIME) {
          p.facing = a.face;
          v.ring(cx, cy, 6, 30, 2, 0.22, p.colors.light);
          return false;
        }
        return true;
      },
      /** The spin: the body narrows as it turns side-on and flips round, the sword sweeping past in front or behind. */
      render(p, ctx, ox, oy, a) {
        const c = Math.cos(a.phi), sn = Math.sin(a.phi);
        const f = p.rig.frame('whirl', 0, c >= 0 ? a.face : -a.face);
        if (!f.canvas) return;
        const sx = Math.max(0.3, Math.abs(c));
        const x = p.x + ox, y = p.y + oy;
        const sword = () => drawSpinSword(ctx, x, y - 18, a.phi, a.face);
        if (sn < 0) sword(); // round the back
        ctx.drawImage(f.canvas, Math.round(x - f.ax * sx), Math.round(y - 1 - f.ay), Math.max(1, Math.round(f.canvas.width * sx)), f.canvas.height);
        if (sn >= 0) sword();
      },
    },

    pierce: {
      name: 'pierce', icon: 'thrust', cd: 4, hang: 0.2,
      start(p) {
        p.useAnim('m1d', 1.25);
        p.sfx('swordDraw');
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx;
        if (p.crossed('hit', a)) {
          a.dash = 0.12;
          a.from = p.x;
          v.wind(p.x + p.facing * 30, p.y - 20, p.facing, { n: 7, len: 18, speed: 380, color: p.colors.light, spread: 3 });
          p.sfx('pierce');
        }
        if (a.dash > 0) {
          a.dash -= dt;
          p.body.vx = p.facing * 440;
          if (a.dash <= 0) {
            v.add(new NT.VFX.StreakLine(a.from + p.facing * 10, p.x + p.facing * 58, p.y - 20, p.colors.light, 0.2));
            v.burst(p.x + p.facing * 58, p.y - 20, 6, 10, p.colors.line, 0.12, 0.6, p.facing > 0 ? 0 : Math.PI);
          }
        } else {
          p.decelerate(dt, 1400);
        }
        if (p.inWindow('hit', 'hitEnd') || a.dash > 0) p.strikeBox([4, -27, 60, 14], { dmg: 16, kb: 170, hitstop: 0.06, heavy: true, sound: 'hitBladeHeavy' }, a);
        return !p.animDone();
      },
    },

    // --- archer ----------------------------------------------------------------------------

    quickShots: {
      name: 'quick shots', icon: 'rapid', cd: 5, arrows: 1, hang: 0.3,
      start(p, s, i, a) {
        a.shots = 0;
        a.next = 0.05;
        p.useAnim('rapid');
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx;
        a.next -= dt;
        if (a.shots < 4 && a.next <= 0) {
          if (p.hero.arrows <= 0) {
            a.shots = 4;
            v.label(p.x, p.y - 40, 'out of arrows!', '#ff9a8a');
          } else {
            a.shots++;
            a.next = 0.1;
            if (Math.random() >= s.keepArrow) p.hero.arrows--;
            const tip = p.at(14, -18);
            p.play.spawnArrow(p, { x: tip.x, y: tip.y, dir: p.facing, angle: rand(-2.5, 2.5), dmg: 7, speed: 540, gravity: 60 });
            v.ring(tip.x, tip.y, 1, 5, 1, 0.1, '#ffffff');
            v.wind(tip.x, tip.y, p.facing, { n: 2, len: 8, speed: 220, color: '#d8ffd8', spread: 2 });
            p.sfx('quickShot', { pitch: 1 + a.shots * 0.05 });
            p.setAnim('rapid', true);
            p.body.vx -= p.facing * 12;
          }
        }
        p.decelerate(dt, 600);
        return a.shots < 4 || a.next > -0.18;
      },
    },

    volley: {
      name: 'volley', icon: 'volley', cd: 8, arrows: 1,
      start(p) {
        p.useAnim('aimUp');
        p.sfx('bowDraw');
      },
      update(p, dt, s, i, a) {
        if (p.crossed('hit', a)) {
          if (Math.random() >= s.keepArrow) p.hero.arrows--;
          p.play.volley(p, p.at(8, -30));
          p.sfx('volleyUp');
        }
        if (p.onGround) p.decelerate(dt, 1200);
        return !p.animDone();
      },
    },

    windArrow: {
      name: 'wind arrow', icon: 'wind', cd: 7,
      start(p, s, i, a) {
        a.charge = 0;
        p.useAnim('windNock');
        a.vortex = p.play.vfx.add(new NT.VFX.WindVortex(p));
        a.vortex.ability = a;
        p.sfx('windCharge');
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx;
        if (!a.fired) {
          a.charge = Math.min(1, a.charge + dt / 0.9);
          a.vortex.power = a.charge;
          if (a.time > 0.12) {
            if (a.charge >= 1) p.setAnim('windFull');
            else {
              p.setAnim('windDraw');
              p.animTick = a.charge * (p.rig.anim('windDraw').ticks - 1);
            }
          }
          const tip = p.at(15, -21);
          // air pulled in to the arrowhead, and gusts blowing in past you from behind
          v.gather(tip.x, tip.y, 2, ['#ffffff', '#cff8ee', '#7fe0cc'], 14 + a.charge * 8);
          if (Math.random() < dt * 22) v.add(new NT.VFX.Streak(p.x - p.facing * rand(12, 26), p.y - rand(4, 34), p.facing * rand(70, 130), rand(6, 12), 0.25, Math.random() < 0.5 ? '#ffffff' : '#cff8ee'));
          if (a.charge >= 1 && !a.full) {
            a.full = true;
            v.ring(tip.x, tip.y, 2, 16, 2, 0.24, '#cff8ee');
            v.ring(p.x, p.y - 17, 8, 28, 2, 0.3, '#9ff2e0');
            p.sfx('windFull');
          }
          if (a.full && Math.random() < dt * 8) v.ring(tip.x, tip.y, 2, 9, 1, 0.16, '#ffffff');
          p.aimMove(dt, s, i);
          if ((!i.moveHeld[a.slot] && a.time > 0.12) || a.time > 3) {
            // let it go: a gust that blows you back a step and kicks up the floor
            const k = a.charge;
            a.fired = true;
            a.after = 0.3;
            a.vortex.done = true;
            p.legs = null;
            p.play.spawnWindArrow(p, { x: tip.x, y: tip.y, dir: p.facing, speed: 460 + 260 * k, dmg: 14 + 18 * k, confuse: 2 + 2 * k, power: k });
            v.ring(tip.x, tip.y, 2, 18, 3, 0.22, '#cff8ee');
            v.ring(tip.x, tip.y, 2, 30, 2, 0.32, '#9ff2e0');
            v.wind(tip.x, tip.y, p.facing, { n: 10, len: 18, speed: 440, color: '#9ff2e0', spread: 7 });
            v.wind(p.x, p.y - 16, -p.facing, { n: 6, len: 12, speed: 220, color: '#ffffff', spread: 12 });
            if (p.onGround) v.dust(p.x - p.facing * 6, p.y, 10, { spread: 10, up: 26 });
            v.flash('#cff8ee', 0.04 + 0.05 * k, 0.05);
            p.game.camera.shake(0.18 + 0.15 * k);
            p.useAnim('windLoose');
            p.sfx('windRelease', { power: k });
            p.body.vx = -p.facing * (80 + 80 * k);
          }
          return true;
        }
        a.after -= dt;
        if (p.onGround) p.decelerate(dt, 900);
        return a.after > 0;
      },
    },

    // --- mage --------------------------------------------------------------------------------

    blast: {
      name: 'blast', icon: 'blast', cd: 4, mana: 25, hang: 0.25,
      start(p) {
        p.useAnim('blast');
        p.sfx('blastCharge');
      },
      update(p, dt, s, i, a) {
        const v = p.play.vfx;
        if (!p.passed('hit')) {
          const orb = p.at(-8, -34);
          v.gather(orb.x, orb.y, 2, ['#ffffff', '#d6abff', '#9a50e6'], 18);
        }
        if (p.crossed('hit', a)) {
          p.play.castBeam(p, { dmg: 22, range: 290, big: true, pierce: true, thick: 9, life: 0.3 });
          p.game.camera.shake(0.3);
          p.body.vx -= p.facing * 90;
          p.sfx('blastFire');
        }
        p.decelerate(dt, 700);
        return !p.animDone();
      },
    },

    turrets: {
      name: 'arcane turrets', icon: 'turret', cd: 14, mana: 35,
      start(p) {
        p.useAnim('summon');
        p.sfx('summon');
      },
      update(p, dt, s, i, a) {
        if (p.crossed('hit', a)) p.play.summonTurrets(p);
        if (p.onGround) p.decelerate(dt, 1200);
        return !p.animDone();
      },
    },

    manaShield: {
      name: 'mana shield', icon: 'bubble', cd: 15, mana: 30,
      start(p) {
        p.useAnim('ward');
        p.shieldUp(4);
      },
      update(p, dt) {
        if (p.onGround) p.decelerate(dt, 1200);
        return !p.animDone();
      },
    },
  };

  NT.Abilities = {
    all: MOVES,
    get: (id) => MOVES[id] || null,
  };
})(window.NT);
