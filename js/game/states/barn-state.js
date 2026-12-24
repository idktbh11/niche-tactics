/*
 * BarnState: inside the metal barn at the end of the marifad desert.
 *
 *   in         straight on from the cutscene of finding him (js/game/films/barn-film.js: in out of the
 *              storm, into the dark; the lights come on by themselves, and there's a man slumped against
 *              the far wall, beaten up, holding his arm - he comes round, and looks up at you): a few steps
 *              in, the lamps on, him looking at you. That's draxal (js/art/draxal-art.js).
 *   the talk   voiced, in the dialogue box (js/data/draxal-scene.js): who are you, what happened,
 *              koa, and the way on: up the wall and over it to its control center. He tells you to
 *              go. (A girl's side isn't recorded yet: her lines come up unvoiced.)
 *   after      walk about; talk to him again ([interact]) and he asks what you're still doing here,
 *              and you can ask him one of four things (js/ui/choice-box.js) - as many as you like.
 *              The doorway ([interact]) takes you back out into the storm.
 *
 * The lamps are on from then on (js/art/barn-art.js: ROOM.lamps), whenever you're in here. story.draxal is
 * saved once the talk's done. Hold [pause] to skip the talk.
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, rand, pick } = NT.Utils;
  const W = NT.Config.width, H = NT.Config.height;
  const A = NT.BarnArt, ROOM = A.ROOM, FLOOR = A.FLOOR;

  /** The room, as the play state's physics wants a level: a floor, the end walls. */
  class BarnLevel {
    constructor(game) {
      this.game = game;
      this.floor = FLOOR;
      this.minX = ROOM.door.x0 + 4;
      this.maxX = ROOM.endWall - 30; // (draxal's there)
      this.width = W;
      this.platforms = [];
      this.solids = [{ x: -400, y: FLOOR, w: W + 800, h: 200 }, { x: -400, y: -400, w: 400 + this.minX, h: 1000 }, { x: this.maxX, y: -400, w: 600, h: 1000 }];
      this.time = 0;
    }

    get quality() {
      return this.game.quality;
    }

    update(dt) {
      this.time += dt;
    }
  }

  class BarnState extends NT.PlayState {
    /** params: { slot } */
    enter(params) {
      const g = this.game;
      this.slot = params.slot;
      this.hero = new NT.Hero(params.slot);
      this.gender = this.slot.gender;
      this.level = new BarnLevel(g);
      this.vfx = new NT.VFX(g);
      this.time = 0;
      this.hitstop = 0;
      this.slow = 0;
      this.projectiles = [];
      this.floorArrows = [];
      this.timers = [];
      this.pickups = [];
      this.camX = 0;
      this.player = new NT.Player(this, this.hero, ROOM.door.x1 + 4, FLOOR);
      this.hud = new NT.HUD(this);
      this.hud.show = 0;
      this.lineIndex = {};
      this.saveTimer = 30;
      this.leaving = false;
      this.cutscene = true;
      this.recalling = false;
      this.hintCooldown = 0;
      this.skipHold = 0;
      this.skipHint = 0;
      this.cues = [];
      this.choice = null;
      this.asked = [false, false, false, false];
      this.talking = false;
      const st = this.hero.story;
      this.draxal = { x: ROOM.endWall - 14, y: FLOOR, anim: st.draxal ? 'idle' : 'look', tick: 0, facing: -1, rig: NT.DraxalArt.rig() };
      this.flash = 0;
      this.box = new NT.DialogueBox(g, {
        left: { name: this.slot.name, portrait: (face, talking) => NT.Portraits.player(this.slot, face, talking, { mask: this.hero.story.mask }) },
        right: { name: 'draxal', portrait: (face, talking) => NT.DraxalArt.portrait(face, talking) },
      });
      this.light = new NT.Lighting.LightLayer(W, H);
      this.glow = {
        door: NT.Lighting.glow(120, '#ffd8a0', 6, 1.1),
        beam: NT.Lighting.glow(46, '#f2d8a8', 5, 1.2),
        lamp: NT.Lighting.glow(150, '#e8b880', 6, 1.05), // (each lamp's pool of light, down under it)
        shade: NT.Lighting.glow(34, '#ffe0b0', 4, 1.2), // (...and round the shade)
        bulb: NT.Lighting.glow(18, '#ffd8a0', 4, 1.6), // (the bulb's own glare: bloom)
        draxal: NT.Lighting.glow(70, '#f0d0a0', 5, 1.3),
        hero: NT.Lighting.glow(44, '#bcae9c', 4, 1.4),
      };
      this.motes = Array.from({ length: 40 }, () => ({ x: rand(0, W), y: rand(40, FLOOR), v: rand(2, 7), p: rand(0, 6) }));
      g.logo.visible = false;
      g.menu.locked = true;
      g.toasts.clear();
      g.camera.y = 0;
      g.cursor.set('none');
      g.audio.voice.preload(NT.DraxalScene.files(this.gender));
      g.audio.music.stop(0.8);
      g.audio.ambient(true, 'barn');
      const p = this.player;
      p.control = false;
      p.state = 'scripted';
      p.facing = 1;
      p.rig.warm(['idle', 'walk', 'startle']);
      this.script = g.scripts.start(st.draxal ? this.back() : this.arrive());
    }

    exit() {
      this.game.audio.voice.stop();
      super.exit();
    }

    // --- the scene ------------------------------------------------------------------------------

    /** Straight on from the cutscene (it found him): a few steps in, the lights on, him looking up at you - and the talk. */
    *arrive() {
      const g = this.game, p = this.player, D = this.draxal;
      g.fadeColor = '#000000';
      g.fade = 1;
      p.body.x = ROOM.door.x1 + 4 + 74; // (where it left you)
      p.setAnim('idle', true);
      g.tweens.to(g, { fade: 0 }, 1, { ease: Ease.outQuad });
      yield 1.4;
      yield* this.talk(NT.DraxalScene.MAIN);
      this.hero.story.draxal = true;
      this.save();
      D.anim = 'idle';
      this.startFree();
    }

    /** Back in (the talk's been had): he's where you left him. */
    *back() {
      const g = this.game;
      g.fadeColor = '#000000';
      g.fade = 1;
      this.player.setAnim('idle', true);
      g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.outQuad });
      yield 0.5;
      this.startFree();
    }

    startFree() {
      const g = this.game, p = this.player;
      this.cutscene = false;
      this.talking = false;
      p.control = true;
      p.toFree();
      g.tweens.to(this.hud, { show: 1 }, 0.5, { ease: Ease.outBack });
    }

    /** Lines, one after another, in the box (and what draxal does through each). */
    *talk(lines) {
      for (const def of lines) yield* this.speak(def);
    }

    *speak(def) {
      const L = NT.DraxalScene.line(def, this.gender), D = this.draxal, g = this.game;
      if (def.who === 'draxal') this.setDraxal(def.act || 'talk');
      else if (D.anim === 'talk') this.setDraxal('look');
      const line = this.box.say({ who: L.who, text: L.text, face: L.face, voice: L.voice, dur: L.dur, auto: true, hold: 0.45 });
      yield () => line.done;
      if (L.after === 'rise') {
        // he goes to get up, to show you he's fine... gets partway, and it gives out under him: back
        // down against the wall, hard, and his head drops
        const A = D.rig.anim('rise'), v = this.vfx;
        this.setDraxal('rise');
        g.audio.play('bootScuff');
        this.box.face('right', 'pained');
        yield () => D.tick >= A.marks.give;
        g.audio.play('wallThud');
        this.box.face('right', 'wince');
        for (let i = 0; i < 14; i++) v.particles.spawn({ x: D.x + rand(-4, 12), y: FLOOR - rand(34, 80), vx: rand(-5, 5), vy: rand(14, 34), life: rand(0.9, 1.7), colors: ['#8a7a68', '#6a5c4c'], w: 1, h: 1, layer: 1 });
        yield () => D.tick >= A.marks.down + 24;
      }
    }

    setDraxal(anim) {
      const D = this.draxal;
      if (D.anim === anim) return;
      D.anim = anim;
      D.tick = 0;
    }

    // --- talking to him again --------------------------------------------------------------------

    startTalk() {
      if (this.talking || this.cutscene) return;
      const g = this.game, p = this.player, self = this;
      this.talking = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      p.facing = 1;
      p.setAnim('idle', true);
      this.script = g.scripts.start((function* () {
        yield* self.speak(NT.DraxalScene.QUESTION);
        self.ask();
      })());
    }

    /** What you can ask him: one of four things, or never mind. */
    ask() {
      const g = this.game, self = this, O = NT.DraxalScene.OPTIONS;
      this.setDraxal('look');
      this.choice = new NT.ChoiceBox(g, {
        title: 'ask draxal...',
        options: O.map((o, i) => ({ text: o.ask, done: this.asked[i] })),
        start: this.asked.indexOf(false) >= 0 ? this.asked.indexOf(false) : 0,
        onPick: (i) => {
          this.choice = null;
          this.asked[i] = true;
          this.script = g.scripts.start((function* () {
            yield* self.speak(O[i]);
            self.ask();
          })());
        },
        onCancel: () => {
          this.choice = null;
          this.setDraxal('idle');
          this.endTalk();
        },
      });
    }

    endTalk() {
      const p = this.player;
      this.talking = false;
      p.control = true;
      p.toFree();
    }

    // --- the world ----------------------------------------------------------------------------------

    targets() {
      return [];
    }

    inCombat() {
      return false;
    }

    interactables() {
      const list = [{ x: (ROOM.door.x0 + ROOM.door.x1) / 2 + 6, y: FLOOR, label: 'go back outside', act: () => this.goOut() }];
      if (this.hero.story.draxal && !this.talking) list.push({ x: this.level.maxX - 6, y: FLOOR, label: 'talk to draxal', act: () => this.startTalk() });
      return list;
    }

    onEnemyKilled() {}

    comeRound() {} // (nothing in here can kill you)

    /** Back out into the storm (outside the barn's door). */
    goOut() {
      if (this.leaving || this.cutscene || this.talking) return;
      const g = this.game, p = this.player, self = this;
      this.leaving = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      g.audio.play('doorOpen');
      g.scripts.start((function* () {
        g.fadeColor = '#000000';
        const out = g.tweens.to(g, { fade: 1 }, 0.7, { ease: Ease.inQuad });
        yield () => out.done;
        self.save();
        g.states.change('desert', { slot: self.slot, x: NT.Desert.HOUSE_X + 2, from: 'barn' });
      })());
    }

    /** The recall works in here too: to the facility, and back out to just outside. */
    recall() {
      const g = this.game, p = this.player, self = this;
      if (this.recalling || this.cutscene || this.leaving || this.talking || !p.control) {
        g.audio.play('error');
        g.toasts.show('the recall won\'t work right now.');
        return;
      }
      this.recalling = true;
      p.control = false;
      p.body.vx = 0;
      p.toFree();
      p.state = 'scripted';
      g.audio.play('recallCharge');
      g.scripts.start((function* () {
        self.vfx.add(new NT.VFX.GroundRing(p.x, p.y, 20, 0.6, '#7cf0e0', 2));
        yield 0.6;
        g.fadeColor = '#ffffff';
        const out = g.tweens.to(g, { fade: 1 }, 0.18, { ease: Ease.inQuad });
        yield () => out.done;
        self.leaving = true;
        self.save();
        g.states.change('play', { slot: self.slot, recalled: true, biomeX: NT.Desert.HOUSE_X + 2 });
      })());
    }

    /** Hold [pause]: the rest of the talk, skipped (it still counts as had). */
    skip() {
      if (!this.cutscene || this.leaving || this.hero.story.draxal) return;
      const g = this.game;
      g.scripts.stop(this.script);
      g.audio.voice.stop();
      this.box.hide();
      g.tweens.kill(this);
      g.tweens.kill(g);
      g.fade = 0;
      this.hero.story.draxal = true;
      this.save();
      this.player.setAnim('idle', true);
      this.setDraxal('idle');
      this.startFree();
    }

    // --- the loop ---------------------------------------------------------------------------------

    update(dt) {
      const g = this.game, p = this.player;
      if (this.top()) return;
      this.skipHint = Math.max(0, this.skipHint - dt);
      this.hintCooldown = Math.max(0, this.hintCooldown - dt);
      if (this.cutscene && !this.leaving && g.input.isDown('pause')) {
        this.skipHold += dt;
        if (this.skipHold >= 1) {
          this.skipHold = 0;
          this.skip();
        }
      } else {
        this.skipHold = Math.max(0, this.skipHold - dt * 3);
      }
      this.time += dt;
      this.level.update(dt);
      this.vfx.update(dt);
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        p.bufferInput();
      } else {
        p.update(dt);
        let w = 0;
        for (const pr of this.projectiles) if (pr.update(dt)) this.projectiles[w++] = pr;
        this.projectiles.length = w;
        for (const tm of this.timers.slice()) {
          tm.t -= dt;
          if (tm.t > 0) continue;
          this.timers.splice(this.timers.indexOf(tm), 1);
          tm.fn();
        }
        this.collectArrows(dt);
      }
      const D = this.draxal;
      D.tick += dt * 60;
      const a = D.rig.anim(D.anim);
      if (!a.loop && D.tick >= a.ticks && (D.anim === 'rise' || D.anim === 'shoo')) this.setDraxal('look');
      this.flash = Math.max(0, this.flash - dt * 2.2);
      for (const m of this.motes) {
        m.y += Math.sin(this.time * 0.7 + m.p) * dt * 3;
        m.x += m.v * dt;
        if (m.x > W) m.x -= W;
      }
      this.box.update(dt);
      if (this.choice) this.choice.update(dt);
      this.hud.prompt = !this.cutscene && p.control && !this.talking ? this.promptText() : null;
      this.hud.update(dt);
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 30;
        this.save();
      }
    }

    // --- drawing ----------------------------------------------------------------------------------

    renderWorld(ctx) {
      const cam = this.game.camera, p = this.player, D = this.draxal;
      const sx = Math.round(cam.shakeX), sy = Math.round(cam.shakeY);
      const ox = sx, oy = sy;
      ctx.drawImage(A.paint(), sx, sy);
      this.renderStorm(ctx, ox, oy);
      // draxal, against the end wall
      const f = D.rig.frame(D.anim, D.rig.anim(D.anim).indexAt(D.tick), D.facing);
      D.rig.drawFrame(ctx, f, D.x + ox, D.y + oy);
      for (const a of this.floorArrows) a.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'back');
      for (const pr of this.projectiles) pr.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'trail');
      p.render(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'front');
      this.renderLight(ctx, ox, oy);
      this.renderLamps(ctx, ox, oy);
      this.renderShafts(ctx, ox, oy);
      for (const pr of this.projectiles) if (pr.renderGlow) pr.renderGlow(ctx, ox, oy);
      p.renderGlow(ctx, ox, oy);
      this.vfx.render(ctx, ox, oy, 'glow');
      if (this.flash > 0) NT.Transitions.ditherFade(ctx, this.flash * 0.7, '#fff2d8');
      p.renderMeter(ctx, ox, oy);
    }

    /** The storm going past the open doorway. */
    renderStorm(ctx, ox, oy) {
      const Dr = ROOM.door, t = this.time;
      ctx.save();
      ctx.beginPath();
      ctx.rect(Dr.x0 + ox, Dr.top + oy, Dr.x1 - Dr.x0, FLOOR - Dr.top);
      ctx.clip();
      for (let i = 0; i < 16; i++) {
        const y = Dr.top + ((i * 37 + Math.floor(t * 30) * 3) % (FLOOR - Dr.top));
        const x = Dr.x1 - ((t * (420 + (i % 5) * 60) + i * 53) % (Dr.x1 - Dr.x0 + 30));
        ctx.fillStyle = i % 3 ? 'rgba(255, 236, 200, 0.7)' : 'rgba(200, 160, 110, 0.8)';
        ctx.fillRect(Math.round(x + ox), y + oy, 4 + (i % 4) * 2, 1);
      }
      ctx.restore();
    }

    /** The light: the lamps (a pool of it under each, a little everywhere), the doorway's, the roof holes', a little round you. */
    renderLight(ctx, ox, oy) {
      const L = this.light, c = L.ctx, Dr = ROOM.door, D = this.draxal;
      L.begin('#3a302c');
      for (const lx of ROOM.lamps) {
        L.add(this.glow.lamp, lx + ox, FLOOR - 70 + oy, 0.85);
        L.add(this.glow.shade, lx + ox, ROOM.LAMP_Y + 4 + oy, 0.8);
      }
      L.add(this.glow.door, (Dr.x0 + Dr.x1) / 2 + ox, FLOOR - 34 + oy, 1);
      // the wedge of light the doorway throws across the floor
      const reach = 200;
      c.globalAlpha = 0.5;
      for (let x = Dr.x1; x < reach; x += 2) {
        const u = (x - Dr.x1) / Math.max(1, reach - Dr.x1);
        const level = Math.round((1 - u) * 80 + 26);
        c.fillStyle = 'rgb(' + level + ',' + Math.round(level * 0.88) + ',' + Math.round(level * 0.7) + ')';
        const top = FLOOR - 70 + Math.round(u * 40);
        c.fillRect(x + ox, top + oy, 2, H - top);
      }
      c.globalAlpha = 1;
      for (const h of ROOM.holes) L.add(this.glow.beam, h.x + 22 + ox, FLOOR - 8 + oy, 0.55);
      L.add(this.glow.draxal, D.x - 4 + ox, FLOOR - 18 + oy, 0.7);
      L.add(this.glow.hero, this.player.x + ox, this.player.y - 16 + oy, 0.7);
      L.apply(ctx);
    }

    /** The lamps' bulbs, lit (not darkened by any of that), the glare off them, and the faint cone of light down from each. */
    renderLamps(ctx, ox, oy) {
      const y = ROOM.LAMP_Y + oy;
      for (const lx of ROOM.lamps) {
        const x = lx + ox;
        ctx.fillStyle = '#e8b070';
        ctx.fillRect(x - 9, y - 2, 19, 1); // (the inside of the shade's rim, lit)
        ctx.fillStyle = '#ffe6b4';
        ctx.fillRect(x - 2, y - 1, 5, 2); // (the bulb)
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(x - 1, y - 1, 3, 3);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const lx of ROOM.lamps) {
        const x = lx + ox;
        NT.Lighting.bloom(ctx, this.glow.bulb, x, y + 1, 0.8);
        for (let yy = y + 3; yy < FLOOR + oy; yy += 2) {
          const u = (yy - y) / (FLOOR + oy - y), w = 14 + u * 90;
          ctx.fillStyle = 'rgba(255, 220, 170, ' + (0.035 * (1 - u)).toFixed(3) + ')';
          ctx.fillRect(Math.round(x - w / 2), yy, Math.round(w), 2);
        }
      }
      ctx.restore();
    }

    /** Dust hanging in the light: the shafts from the roof holes, the cones under the lamps. */
    renderShafts(ctx, ox, oy) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const h of ROOM.holes) {
        for (let y = h.y + 3; y < FLOOR; y += 2) {
          const u = (y - h.y) / (FLOOR - h.y), x = h.x + u * 22, w = 4 + u * 10;
          ctx.fillStyle = 'rgba(255, 230, 180, ' + (0.07 * (1 - u * 0.6)).toFixed(3) + ')';
          ctx.fillRect(Math.round(x - w / 2 + ox), y + oy, Math.round(w), 2);
        }
      }
      ctx.fillStyle = 'rgba(255, 236, 200, 0.5)';
      for (const m of this.motes) {
        // only where the light is: the doorway's wedge, a shaft, a lamp's cone
        const inShaft = ROOM.holes.some((h) => Math.abs(m.x - (h.x + ((m.y - h.y) / (FLOOR - h.y)) * 22)) < 6);
        const inCone = m.y > ROOM.LAMP_Y && ROOM.lamps.some((lx) => Math.abs(m.x - lx) < 7 + (m.y - ROOM.LAMP_Y) * 0.45);
        if (inShaft || inCone || m.x < 160) ctx.fillRect(Math.round(m.x + ox), Math.round(m.y + oy), 1, 1);
      }
      ctx.restore();
    }

    renderUI(ctx) {
      const g = this.game, K = NT.UITheme.COLORS, font = NT.Fonts.small;
      this.hud.render(ctx);
      this.box.render(ctx);
      if (this.choice) this.choice.render(ctx);
      if (this.cutscene && !this.leaving && !this.hero.story.draxal && (this.time < 6 || this.skipHint > 0 || this.skipHold > 0)) {
        const key = NT.Keybinds.label(g.keybinds.get('pause')[0]);
        font.draw(ctx, 'hold [' + key + '] to skip', W - 8, 6, { color: this.skipHold > 0 ? K.paper : '#8a7a98', align: 'right', shadow: K.ink, shadowX: 0, shadowY: 1 });
        if (this.skipHold > 0) {
          ctx.fillStyle = K.panelDark;
          ctx.fillRect(W - 68, 17, 60, 3);
          ctx.fillStyle = K.gold;
          ctx.fillRect(W - 68, 17, Math.round(60 * Math.min(1, this.skipHold)), 3);
        }
      }
      for (const s of g.screens.list) if (s !== g.menu) s.render(ctx);
    }

    // --- input ----------------------------------------------------------------------------------

    key(code) {
      const kb = this.game.keybinds;
      if (this.top()) {
        super.key(code);
        return;
      }
      if (this.leaving) return;
      this.skipHint = 3;
      if (this.choice) {
        this.choice.key(code);
        return;
      }
      if (this.cutscene || this.talking) {
        const advance = kb.matches('interact', code) || kb.matches('attack', code) || kb.matches('jump', code) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
        if (advance && this.box.busy) this.box.advance();
        return;
      }
      super.key(code);
    }

    pointerMove(x, y) {
      if (this.choice) this.choice.pointerMove(x, y);
      else if (super.pointerMove) super.pointerMove(x, y);
    }

    pointerDown(x, y) {
      if (this.top()) {
        super.pointerDown(x, y);
        return;
      }
      if (this.choice) {
        this.choice.pointerDown(x, y);
        return;
      }
      if ((this.cutscene || this.talking) && this.box.busy) this.box.advance();
    }
  }

  BarnState.BarnLevel = BarnLevel;
  NT.BarnState = BarnState;
})(window.NT);
