/*
 * Class kits: what each class does with M1, dash and block, and how it looks
 * and sounds doing it. Moves are data (animation, hitbox, damage, knockback,
 * hitstop); the swing / hit / dash hooks fire the VFX and sound.
 *
 * Hitboxes are [x, y, w, h] relative to the player's feet, facing right
 * (x = forward, y = up is negative). Hit windows come from the animation's
 * 'hit' / 'hitEnd' marks (js/art/hero-anims.js), so they match the frames.
 *
 * Damage, by design: the fighter's m1s hit hardest and keep coming (the most
 * damage over a fight); the sword holder's are quicker and lighter (m1Speed),
 * its damage comes in bursts from its moves.
 *
 * block.guard is the class's guard meter: every hit you block takes a chunk
 * out of it (hit + damage * perDmg); it refills `delay` seconds after you let
 * go of block, at regen/s, and when it runs out your guard breaks until it's
 * back to `reset` of the way full.
 */
(function (NT) {
  'use strict';

  const { rand } = NT.Utils;

  const COLORS = {
    fighter: { main: '#e2483c', light: '#ff9c86', slash: ['#c03a2a', '#ffb09a', '#ffffff'], spark: ['#ffffff', '#ffe27a', '#ff9a3a', '#c84a1a'], line: '#ffd0c4' },
    'sword-holder': { main: '#3f7cf0', light: '#9cc2ff', slash: ['#2a5fd8', '#8fb8ff', '#ffffff'], spark: ['#ffffff', '#cfe2ff', '#7fb0ff', '#3a6ad8'], line: '#d8e8ff' },
    archer: { main: '#36b457', light: '#9ee8a2', slash: ['#2a8a44', '#9ee8a2', '#ffffff'], spark: ['#ffffff', '#d8ffd8', '#7ee08a', '#2a8a44'], line: '#d8ffd8' },
    mage: { main: '#9a50e6', light: '#d6abff', slash: ['#6a2fb8', '#c9a2ff', '#ffffff'], spark: ['#ffffff', '#e6d6ff', '#b07cff', '#6a2fb8'], line: '#eadcff' },
    unarmed: { main: '#c9c4d6', light: '#ffffff', slash: ['#8a8698', '#d8d4e4', '#ffffff'], spark: ['#ffffff', '#ffe27a', '#ff9a3a', '#c84a1a'], line: '#ffffff' },
  };

  const metalSparks = ['#ffffff', '#ffe27a', '#ff9a3a', '#c84a1a'];

  /** Punch/kick wind: streaks, a pop ring at the fist and a few tiny lines. */
  function punchFx(p, at, heavy) {
    const v = p.play.vfx;
    v.wind(at.x, at.y, p.facing, { n: heavy ? 6 : 4, len: heavy ? 15 : 11, speed: heavy ? 300 : 250, color: p.colors.light });
    v.pop(at.x + p.facing * 7, at.y, '#ffffff', heavy ? 8 : 6);
  }

  // --- fighter ------------------------------------------------------------------------

  // (skill) the launcher sends things up; the slam spikes them back down
  function verticalFx(p, move, at) {
    const v = p.play.vfx;
    if (move.launch) {
      v.slash(p.x + p.facing * 3, p.y - 22, p.facing, { r: 21, w: 6, a0: 75, a1: -95, colors: p.colors.slash, fps: 34 });
      v.windV(at.x, at.y, -1, { n: 6, color: p.colors.light, speed: 280, len: 13, spread: 5 });
      v.pop(at.x, at.y, '#ffffff', 8);
    } else {
      v.slash(p.x + p.facing * 5, p.y - 16, p.facing, { r: 21, w: 7, a0: -100, a1: 80, colors: p.colors.slash, fps: 34 });
      v.windV(at.x, at.y, 1, { n: 7, color: p.colors.light, speed: 300, len: 13, spread: 7 });
    }
  }

  const fighter = {
    id: 'fighter',
    kind: 'melee',
    // (skill) a fourth hit, the haymaker; (skill) holding jump as it goes in turns it into the launcher
    combo: (p) => ['jab', 'cross', 'kick'].concat(p.hero.has('haymaker') ? [p.wantsLaunch() ? 'launch' : 'haymaker'] : []),
    // in the air: four hits that hold you (and whatever you're hitting) right where you are, the fourth slamming it down
    airCombo: () => ['airJab', 'airCross', 'airKick', 'slam'],
    airComboCd: 2, // after a full air combo, no air attacks for this long (no infinite juggles; the uppercut starts a fresh one)
    moves: {
      jab: { anim: 'm1a', dmg: 8, box: [3, -25, 25, 11], kb: 45, hitstop: 0.045, step: 60, swing: 'whiffLight', hit: 'hitPunch', fist: [12, -18] },
      cross: { anim: 'm1b', dmg: 9, box: [3, -25, 27, 11], kb: 55, hitstop: 0.05, step: 80, swing: 'whiffLight', hit: 'hitPunch', fist: [14, -18] },
      kick: { anim: 'm1c', dmg: 14, box: [2, -19, 27, 12], kb: 170, hitstop: 0.085, step: 50, swing: 'whiffHeavy', hit: 'hitKick', fist: [11, -10], finisher: true, kick: true },
      launch: { anim: 'launch', dmg: 10, box: [0, -46, 33, 42], kb: 25, hitstop: 0.075, step: 30, swing: 'whiffHeavy', hit: 'hitLaunch', fist: [7, -30], launch: 350, finisher: true },
      haymaker: { anim: 'm1d', dmg: 18, box: [3, -27, 31, 14], kb: 230, hitstop: 0.1, step: 140, swing: 'whiffHeavy', hit: 'hitHaymaker', fist: [16, -19], finisher: true, heavy: true, haymaker: true },
      airJab: { anim: 'air1', dmg: 8, box: [3, -27, 25, 12], kb: 30, hitstop: 0.045, step: 0, swing: 'whiffLight', hit: 'hitPunch', fist: [12, -19], air: true, hold: true },
      airCross: { anim: 'air2', dmg: 9, box: [3, -27, 27, 12], kb: 30, hitstop: 0.05, step: 0, swing: 'whiffLight', hit: 'hitPunch', fist: [14, -19], air: true, hold: true },
      airKick: { anim: 'air3', dmg: 12, box: [2, -24, 29, 18], kb: 40, hitstop: 0.07, step: 0, swing: 'whiffHeavy', hit: 'hitKick', fist: [12, -12], air: true, kick: true, hold: true },
      slam: { anim: 'slam', dmg: 16, box: [-4, -30, 33, 36], kb: 30, hitstop: 0.11, step: 0, swing: 'whiffHeavy', hit: 'hitKick', fist: [11, -12], air: true, spike: 620, finisher: true, heavy: true, hold: true },
    },
    dash: { kind: 'rush', speed: 400, time: 0.17, sfx: 'dashRush' },
    block: { parry: 0.2, sfx: 'block', guard: { max: 100, hit: 8, perDmg: 1.6, regen: 50, delay: 0.5, reset: 0.4, style: 'segments' } },
    strike(p, move) {
      const at = p.at(move.fist[0], move.fist[1]);
      if (move.launch || move.spike) return verticalFx(p, move, at);
      punchFx(p, at, move.kick || move.haymaker);
      if (move.kick) p.play.vfx.slash(p.x + p.facing * 1, p.y - 11, p.facing, { r: 15, w: 5, a0: 70, a1: -25, colors: p.colors.slash, fps: 36 });
      if (move.haymaker) {
        p.play.vfx.slash(p.x + p.facing * 5, p.y - 19, p.facing, { r: 17, w: 6, a0: -60, a1: 35, colors: p.colors.slash, fps: 34 });
        p.play.vfx.ring(at.x, at.y, 3, 14, 2, 0.16, '#ffffff');
      }
      if (move.kick && p.hero.has('shockKick')) p.play.spawnWave(p, { kind: 'shock', dmg: 8, speed: 260, life: 0.45, y: -14, color: p.colors });
    },
  };

  // --- sword holder ---------------------------------------------------------------------

  const sword = {
    id: 'sword-holder',
    kind: 'melee',
    combo: (p) => (p.hero.has('fourthSlash') ? ['slash1', 'slash2', 'slash3', 'lunge'] : ['slash1', 'slash2', 'slash3']),
    airCombo: () => ['airSlash'],
    m1Speed: 1.18, // the sword is about speed: its m1s come out quicker (and hit lighter) than the fighter's
    moves: {
      slash1: { anim: 'm1a', dmg: 6, box: [0, -38, 35, 32], kb: 60, hitstop: 0.05, step: 70, swing: 'swordSwing', hit: 'hitBlade', arc: { r: 27, w: 7, a0: -150, a1: 35, cx: 5, cy: -18 } },
      slash2: { anim: 'm1b', dmg: 6, box: [0, -42, 33, 38], kb: 60, hitstop: 0.05, step: 50, swing: 'swordSwing', hit: 'hitBlade', arc: { r: 27, w: 7, a0: 110, a1: -85, cx: 4, cy: -18 } },
      slash3: { anim: 'm1c', dmg: 10, box: [2, -44, 35, 44], kb: 190, hitstop: 0.09, step: 90, swing: 'swordHeavy', hit: 'hitBladeHeavy', arc: { r: 30, w: 9, a0: -125, a1: 60, cx: 6, cy: -16 }, finisher: true, heavy: true },
      lunge: { anim: 'm1d', dmg: 12, box: [6, -24, 41, 12], kb: 210, hitstop: 0.09, step: 260, swing: 'swordHeavy', hit: 'hitBladeHeavy', thrust: true, finisher: true, heavy: true },
      airSlash: { anim: 'air1', dmg: 7, box: [0, -38, 35, 40], kb: 90, hitstop: 0.06, step: 40, swing: 'swordSwing', hit: 'hitBlade', arc: { r: 27, w: 7, a0: -120, a1: 70, cx: 4, cy: -18 }, air: true },
    },
    dash: { kind: 'flash', speed: 540, time: 0.12, sfx: 'dashFlash' },
    block: { parry: 0, deflect: true, sfx: 'blockBlade', guard: { max: 90, hit: 9, perDmg: 1.8, regen: 45, delay: 0.6, reset: 0.4, style: 'blade' } },
    strike(p, move) {
      const v = p.play.vfx;
      if (move.thrust) {
        const tip = p.at(36, -16);
        v.wind(tip.x, tip.y, p.facing, { n: 5, len: 16, speed: 320, color: p.colors.light, spread: 2 });
        v.burst(tip.x, tip.y, 5, 10, p.colors.line, 0.12, 0.5, p.facing > 0 ? 0 : Math.PI);
      } else if (move.arc) {
        const a = move.arc;
        v.slash(p.x + p.facing * a.cx, p.y + a.cy, p.facing, { r: a.r, w: a.w, a0: a.a0, a1: a.a1, colors: p.colors.slash, fps: 32 });
      }
      if (move.finisher && p.hero.has('swordBeam') && !move.thrust) p.play.spawnWave(p, { kind: 'blade', dmg: 10, speed: 300, life: 0.6, y: -18, color: p.colors });
    },
  };

  // --- archer (shots are handled by the player: draw, hold, release) ----------------------

  const archer = {
    id: 'archer',
    kind: 'bow',
    combo: () => [],
    airCombo: () => [],
    moves: {},
    dash: { kind: 'roll', speed: 270, time: 0.24, sfx: 'roll' },
    block: { parry: 0, sfx: 'block', guard: { max: 70, hit: 10, perDmg: 2, regen: 40, delay: 0.7, reset: 0.45, style: 'notches' } },
    arrow: { quick: { dmg: 5, speed: 300, gravity: 260 }, full: { dmg: 18, speed: 620, gravity: 30 }, drawTime: 0.7 },
  };

  // --- mage: the staff (attack) and the beam (its own button) --------------------------------

  const staffCombo = (p) => ['staff1', 'staff2', 'staff3'].concat(p.hero.has('staffSlam') ? ['staff4'] : []);

  const mage = {
    id: 'mage',
    kind: 'magic',
    combo: staffCombo,
    airCombo: staffCombo,
    moves: {
      staff1: { anim: 'm1a', dmg: 5, box: [0, -36, 26, 30], kb: 70, hitstop: 0.05, step: 50, swing: 'staffSwing', hit: 'hitStaff', staff: true, arc: { r: 21, w: 5, a0: -165, a1: 30, cx: 5, cy: -18 } },
      staff2: { anim: 'm1b', dmg: 5, box: [0, -40, 24, 36], kb: 70, hitstop: 0.05, step: 40, swing: 'staffSwing', hit: 'hitStaff', staff: true, arc: { r: 21, w: 5, a0: 120, a1: -80, cx: 4, cy: -18 } },
      staff3: { anim: 'm1c', dmg: 9, box: [2, -40, 28, 40], kb: 180, hitstop: 0.08, step: 70, swing: 'staffSwing', hit: 'hitStaffHeavy', staff: true, finisher: true, heavy: true, arc: { r: 23, w: 7, a0: -100, a1: 45, cx: 6, cy: -16 } },
      staff4: { anim: 'm1d', dmg: 11, box: [0, -34, 30, 34], kb: 160, hitstop: 0.09, step: 40, swing: 'staffSwing', hit: 'hitStaffHeavy', staff: true, finisher: true, heavy: true, slam: true, arc: { r: 22, w: 6, a0: -110, a1: 80, cx: 6, cy: -14 } },
    },
    beam: { dmg: 12, cost: 14, range: 230, cd: 2 }, // (2 s between beams: it can't be spammed)
    dash: { kind: 'blink', distance: 74, time: 0.18, sfx: 'blink' },
    block: { parry: 0, barrier: true, sfx: 'barrier', guard: { max: 110, hit: 6, perDmg: 2.2, regen: 32, delay: 0.8, reset: 0.4, style: 'runes' } },
    strike(p, move) {
      const a = move.arc;
      p.play.vfx.slash(p.x + p.facing * a.cx, p.y + a.cy, p.facing, { r: a.r, w: a.w, a0: a.a0, a1: a.a1, colors: p.colors.slash, fps: 30 });
      // (skill) the slam: the staff hits the floor and a wave of magic runs along it
      if (move.slam && p.onGround) {
        p.play.vfx.quake(p.x + p.facing * 16, p.y, { r: 30, color: '#d6abff', debris: ['#ffffff', '#c9a2ff', '#6a2fb8'] });
        p.play.spawnWave(p, { kind: 'arcane', dmg: 7, speed: 250, life: 0.5, y: -6, color: p.colors, quiet: true });
        p.game.camera.shake(0.2);
        p.sfx('staffSlam');
      }
      if (move.last && p.hero.has('nova')) p.play.nova(p);
    },
  };

  // --- unarmed: anyone without their weapon throws hands (weakly) -------------------------

  const unarmed = Object.assign({}, fighter, {
    id: 'unarmed',
    moves: Object.fromEntries(Object.entries(fighter.moves).map(([k, m]) => [k, Object.assign({}, m, { dmg: Math.max(2, Math.round(m.dmg * 0.6)) })])),
    block: { parry: 0.2, sfx: 'block', guard: Object.assign({}, fighter.block.guard, { max: 70 }) },
    strike(p, move) {
      const at = p.at(move.fist[0], move.fist[1]);
      if (move.launch || move.spike) return verticalFx(p, move, at);
      punchFx(p, at, move.kick);
    },
  });

  const KITS = { fighter, 'sword-holder': sword, archer, mage, unarmed };

  NT.Kits = {
    COLORS,
    metalSparks,
    /** The kit a hero fights with: their class's, or fists without their weapon. */
    for(hero) {
      return hero.armed ? KITS[hero.classId] : KITS.unarmed;
    },
    colors(hero) {
      return hero.armed ? COLORS[hero.classId] : COLORS.unarmed;
    },
    rand,
  };
})(window.NT);
