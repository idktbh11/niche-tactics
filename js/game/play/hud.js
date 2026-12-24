/*
 * The in-game HUD: portrait, name and level, health (with a trailing damage
 * bar), stamina, the class resource (mana bar or arrow count), XP, anything a
 * place keeps track of of its own under that (play.renderHudExtra: the arcane
 * dimension's mana radiation meter), a badge when there are talent points to
 * spend, the interaction prompt, and in the bottom-left corner the class
 * emblem with the three move slots around it.
 *
 * The emblem's circles (1.5px outlines in the class colour, cooldown sweeps)
 * are drawn on the hi-res pass; the icons, keys and numbers on the pixel layer
 * on top of them.
 */
(function (NT) {
  'use strict';

  const T = NT.UITheme;
  const K = T.COLORS;
  const { clamp, approach } = NT.Utils;

  // the emblem and its three move slots (fanned round its top and right)
  const EMBLEM = { x: 31, y: 327, r: 21 };
  const SLOTS = [-98, -46, 6].map((deg) => {
    const a = (deg * Math.PI) / 180, d = EMBLEM.r + 14;
    return { x: EMBLEM.x + Math.cos(a) * d, y: EMBLEM.y + Math.sin(a) * d, r: 10 };
  });
  const SYMBOL = NT.SkillTreeScreen.SYMBOL; // (the class symbols: fist, sword, bow, staff)

  class HUD {
    constructor(play) {
      this.play = play;
      this.refreshPortrait();
      this.show = 0; // slides in after the cutscene
      this.hpTrail = 1;
      this.prompt = null;
      this.promptAlpha = 0;
      this.time = 0;
      this.controls = 0; // the "how to play" card
      this.lastCd = [0, 0, 0];
      this.ready = [0, 0, 0]; // a ring pulse when a move comes back
      this.used = [0, 0, 0]; // a flash when one is used
    }

    /** The face in the corner (again, after it's changed: the sun mask going on, the blanket going round you, the coat going on or off). */
    refreshPortrait() {
      const hero = this.play.hero, slot = hero.slot, st = hero.story;
      this.portrait = new NT.HeroSprite({ gender: slot.gender, hairColor: slot.hairColor, mask: st.mask ? 'sun' : null, blanket: st.blanket, coat: hero.coated }).portrait();
    }

    update(dt) {
      const p = this.play.player;
      const s = this.play.hero.stats();
      this.time += dt;
      const hp = p.hp / s.maxHp;
      this.hpTrail = this.hpTrail > hp ? approach(this.hpTrail, hp, dt * 0.6) : hp;
      this.promptAlpha = approach(this.promptAlpha, this.prompt ? 1 : 0, dt * 8);
      // (mage) the beam's line flashes the moment it's back
      if (this.lastBeamCd > 0 && p.beamCd <= 0) this.beamReady = 0.3;
      this.lastBeamCd = p.beamCd;
      this.beamReady = Math.max(0, (this.beamReady || 0) - dt);
      if (this.prompt) this.lastPrompt = this.prompt;
      this.play.hero.moves().forEach((m, k) => {
        const cd = p.cooldowns[m.id] || 0;
        if (cd > this.lastCd[k]) this.used[k] = 1;
        if (this.lastCd[k] > 0 && cd <= 0) {
          this.ready[k] = 1;
          this.play.game.audio.play('moveReady');
        }
        this.lastCd[k] = cd;
        this.ready[k] = Math.max(0, this.ready[k] - dt * 2.5);
        this.used[k] = Math.max(0, this.used[k] - dt * 4);
      });
    }

    /** Can the move in this slot be used right now (learned, ready, affordable)? */
    slotState(m) {
      const p = this.play.player, def = NT.Abilities.get(m.id);
      if (!m.learned || !def) return 'locked';
      if ((p.cooldowns[m.id] || 0) > 0) return 'cooling';
      if ((def.mana && p.mana < def.mana) || (def.arrows && this.play.hero.arrows < def.arrows)) return 'broke';
      return 'ready';
    }

    /** The hi-res part of the emblem: dark discs, 1.5px rings in the class colour, cooldown sweeps. */
    renderHiRes(ctx, view) {
      const g = this.play.game;
      const alpha = this.show * (1 - g.fade);
      if (alpha <= 0.01) return;
      const p = this.play.player, sc = view.scale;
      const slide = (1 - this.show) * -90;
      const X = (x) => view.x + (x + slide) * sc, Y = (y) => view.y + y * sc;
      const col = NT.Kits.COLORS[this.play.hero.classId].main;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.5 * sc;
      const disc = (c, fill) => {
        ctx.beginPath();
        ctx.arc(X(c.x), Y(c.y), c.r * sc, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.stroke();
      };
      disc(EMBLEM, 'rgba(20, 15, 27, 0.88)');
      this.play.hero.moves().forEach((m, k) => {
        const S = SLOTS[k];
        const def = NT.Abilities.get(m.id);
        disc(S, this.used[k] > 0 ? 'rgba(255, 255, 255, ' + (0.15 + this.used[k] * 0.5) + ')' : 'rgba(20, 15, 27, 0.88)');
        const cd = p.cooldowns[m.id] || 0;
        if (m.learned && def && cd > 0) {
          // what's left of the cooldown, unwinding clockwise from the top
          ctx.beginPath();
          ctx.moveTo(X(S.x), Y(S.y));
          ctx.arc(X(S.x), Y(S.y), (S.r - 0.75) * sc, -Math.PI / 2, -Math.PI / 2 + (cd / def.cd) * Math.PI * 2);
          ctx.closePath();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
          ctx.fill();
        }
        if (this.ready[k] > 0) {
          ctx.beginPath();
          ctx.arc(X(S.x), Y(S.y), (S.r + (1 - this.ready[k]) * 7) * sc, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, ' + this.ready[k] + ')';
          ctx.stroke();
        }
      });
      ctx.restore();
    }

    /** The pixel part of the emblem: the class symbol, move icons, keys, countdowns. */
    renderEmblem(ctx) {
      const play = this.play, p = play.player, hero = play.hero;
      const icon = NT.SkillTreeScreen.icon;
      const slide = Math.round((1 - this.show) * -90);
      const colors = NT.Kits.COLORS[hero.classId];
      const font = NT.Fonts.small;
      const sym = icon(SYMBOL[hero.classId] || 'fist', colors.light);
      ctx.drawImage(sym, Math.round(EMBLEM.x - sym.width + slide), Math.round(EMBLEM.y - sym.height), sym.width * 2, sym.height * 2);
      const kb = play.game.keybinds;
      hero.moves().forEach((m, k) => {
        const S = SLOTS[k];
        const x = Math.round(S.x + slide), y = Math.round(S.y);
        const state = this.slotState(m);
        const def = NT.Abilities.get(m.id);
        const ic = state === 'locked' ? icon('lock', '#5a5068') : icon(def.icon, state === 'ready' ? '#ffffff' : state === 'broke' ? '#ff9a8a' : '#4a4058');
        ctx.drawImage(ic, Math.round(x - ic.width / 2), Math.round(y - ic.height / 2));
        if (state === 'cooling') {
          const left = Math.ceil(p.cooldowns[m.id]);
          font.draw(ctx, String(left), x + 1, y - 3, { color: '#ffffff', outline: '#1b1420', align: 'center' });
        }
        // its key, in a little tag
        const key = NT.Keybinds.label(kb.get('move' + (k + 1))[0]);
        const w = font.measure(key) + 4;
        const tx = x + 5, ty = y + 4;
        ctx.fillStyle = K.ink;
        ctx.fillRect(tx - 1, ty - 1, w + 2, 9);
        ctx.fillStyle = state === 'locked' ? '#3a3248' : colors.main;
        ctx.fillRect(tx, ty, w, 7);
        font.draw(ctx, key, tx + 2, ty, { color: state === 'locked' ? '#8a8698' : '#ffffff' });
      });
    }

    bar(ctx, x, y, w, h, k, fill, light, back = '#1b1420') {
      ctx.fillStyle = K.ink;
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = back;
      ctx.fillRect(x, y, w, h);
      const fw = Math.round(w * clamp(k, 0, 1));
      if (fw > 0) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, fw, h);
        ctx.fillStyle = light;
        ctx.fillRect(x, y, fw, 1);
      }
    }

    render(ctx) {
      if (this.show <= 0.01) return;
      const play = this.play;
      const hero = play.hero, p = play.player, s = hero.stats();
      const font = NT.Fonts.small;
      const ox = Math.round((1 - this.show) * -160);
      const x = 6 + ox, y = 6;
      ctx.save();
      // portrait
      T.frame(ctx, x, y, 36, 36, '#231c2c');
      ctx.drawImage(this.portrait, 1, 1, 32, 32, x + 2, y + 2, 32, 32);
      // name + level
      font.draw(ctx, hero.name, x + 42, y + 1, { color: K.paper, outline: K.ink });
      const lv = 'lv ' + hero.level;
      font.draw(ctx, lv, x + 42 + font.measure(hero.name) + 6, y + 1, { color: K.gold, outline: K.ink });
      // health (with the damage trail), stamina
      const hw = 92;
      this.bar(ctx, x + 42, y + 12, hw, 5, this.hpTrail, '#ffffff', '#ffffff');
      ctx.fillStyle = '#e2483c';
      const hpw = Math.round(hw * clamp(p.hp / s.maxHp, 0, 1));
      ctx.fillRect(x + 42, y + 12, hpw, 5);
      ctx.fillStyle = '#ff8a7a';
      ctx.fillRect(x + 42, y + 12, hpw, 1);
      if (p.regenerating && hpw > 1) {
        // refilling out of combat: the bar's leading edge glows green
        ctx.fillStyle = Math.floor(this.time * 6) % 2 ? '#9ff2a0' : '#5ad07a';
        ctx.fillRect(x + 42 + hpw - 2, y + 12, 2, 5);
      }
      font.draw(ctx, Math.ceil(p.hp) + '', x + 42 + hw + 4, y + 11, { color: p.regenerating ? '#7eea8a' : K.text, outline: K.ink });
      const tired = p.stamina < 22 && Math.floor(this.time * 6) % 2;
      this.bar(ctx, x + 42, y + 21, 70, 3, p.stamina / s.maxStamina, tired ? '#ff9a3a' : '#e8c23a', '#fff0a0');
      // class resource
      if (s.maxMana) {
        this.bar(ctx, x + 42, y + 28, 70, 3, p.mana / s.maxMana, '#9a50e6', '#d6abff');
        font.draw(ctx, Math.floor(p.mana) + '', x + 116, y + 26, { color: '#d6abff', outline: K.ink });
        // the beam recharging (a couple of seconds between beams): a thin line under the mana, filling back up
        const B = p.kit.beam;
        if (B && B.cd) {
          const k = 1 - clamp(p.beamCd / B.cd, 0, 1);
          ctx.fillStyle = K.ink;
          ctx.fillRect(x + 41, y + 32, 72, 3);
          ctx.fillStyle = '#2e2240';
          ctx.fillRect(x + 42, y + 33, 70, 1);
          ctx.fillStyle = this.beamReady > 0 && Math.floor(this.time * 20) % 2 ? '#ffffff' : k >= 1 ? '#e6d6ff' : '#9a50e6';
          ctx.fillRect(x + 42, y + 33, Math.round(70 * k), 1);
        }
      } else if (s.maxArrows) {
        const icon = NT.Weapons.icon('arrows');
        ctx.drawImage(icon, x + 41, y + 24, 12, 12);
        const low = hero.arrows <= 3;
        font.draw(ctx, '\u00d7' + hero.arrows + '/' + s.maxArrows, x + 55, y + 27, { color: hero.arrows === 0 ? '#ff6a5a' : low ? K.gold : K.text, outline: K.ink });
      }
      // xp: a thin bar under the portrait
      this.bar(ctx, x, y + 39, 136, 2, hero.xp / hero.xpNeeded, K.gold, K.goldLight);
      // anything a place keeps track of of its own, under that (the arcane dimension: the mana radiation meter). It says how tall it is
      const extra = play.renderHudExtra ? play.renderHudExtra(ctx, x, y + 45) || 0 : 0;
      // unspent talent points
      if (hero.points > 0) {
        const bob = Math.round(Math.sin(this.time * 5) * 1);
        const keys = NT.Keybinds.label(play.game.keybinds.get('skills')[0]);
        const label = hero.points + ' skill point' + (hero.points > 1 ? 's' : '') + ' [' + keys + ']';
        const w = font.measure(label) + 10;
        T.frame(ctx, x, y + 46 + extra + bob, w, 12, K.gold, { light: K.goldLight, shade: K.goldShade });
        font.draw(ctx, label, x + 5, y + 48 + extra + bob, { color: K.ink });
      }
      ctx.restore();
      this.renderEmblem(ctx);
      this.renderPrompt(ctx);
      this.renderControls(ctx);
    }

    renderPrompt(ctx) {
      if (this.promptAlpha <= 0.01 || !this.lastPrompt) return;
      const font = NT.Fonts.small;
      const text = this.lastPrompt;
      const w = font.measure(text) + 14;
      const x = Math.round(NT.Config.width / 2 - w / 2), y = Math.round(NT.Config.height - 34 + (1 - this.promptAlpha) * 8);
      ctx.save();
      ctx.globalAlpha = this.promptAlpha;
      T.frame(ctx, x, y, w, 14, K.panel, { outline: K.ink, light: K.panelEdge, shade: K.panelDark });
      font.draw(ctx, text, x + 7, y + 3, { color: K.paper });
      ctx.restore();
    }

    /** The controls card shown once the cutscene ends. */
    renderControls(ctx) {
      if (this.controls <= 0.01) return;
      const kb = this.play.game.keybinds;
      const key = (a) => NT.Keybinds.label(kb.get(a)[0]);
      const both = (a) => kb.get(a).filter(Boolean).map(NT.Keybinds.label).join(' / ') || '-';
      const rows = [
        [key('moveLeft') + ' / ' + key('moveRight'), 'move'],
        [key('jump'), 'jump'],
        [both('attack'), this.play.player.kit.beam ? 'staff (m1)' : 'attack (m1)'],
      ];
      if (this.play.player.kit.beam) rows.push([both('beam'), 'beam']);
      rows.push(
        [both('block'), 'block'],
        [key('dash'), 'dash'],
        [key('move1') + ' ' + key('move2') + ' ' + key('move3'), 'moves'],
        [key('interact'), 'interact'],
        [key('inventory'), 'inventory'],
        [key('skills'), 'skill tree'],
        [key('pause'), 'pause'],
      );
      const font = NT.Fonts.small;
      const w = 176, h = rows.length * 10 + 22;
      const x = Math.round(NT.Config.width - w - 8 + (1 - this.controls) * 200), y = 8;
      ctx.save();
      T.frame(ctx, x, y, w, h, 'rgba(29, 23, 36, 0.92)', { outline: K.ink, light: K.panelEdge, shade: K.panelDark });
      font.draw(ctx, 'controls', x + 8, y + 5, { color: K.gold });
      rows.forEach(([k, label], i) => {
        font.draw(ctx, k, x + 8, y + 17 + i * 10, { color: K.paper });
        font.draw(ctx, label, x + w - 8, y + 17 + i * 10, { color: K.textDim, align: 'right' });
      });
      ctx.restore();
    }
  }

  NT.HUD = HUD;
})(window.NT);
