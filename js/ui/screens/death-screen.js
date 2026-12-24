/*
 * The death menu: "you died", over the picture it all stopped on (js/game/play/death.js), one word and then the other,
 * each hard enough to crack; under you, what got you and a word on the subject (js/data/death-lines.js); and what now:
 * try again, or quit to the menu.
 *
 * Your ghost comes up out of you while you decide, and has a look at what it's come up out of. Once you've gone near the
 * choices it has an opinion on them, too. Try again, and back down into you it goes.
 *
 * The words, the choices: render() (over everything). The ghost: renderGhost() (in the picture).
 */
(function (NT) {
  'use strict';

  const { Ease, clamp, lerp, approach, rand, pick } = NT.Utils;
  const UI = NT.UI;
  const K = NT.UITheme.COLORS;
  const W = NT.Config.width, H = NT.Config.height;

  // when (seconds in): the words land; then what got you; then the choices, and when they start to count
  const SLAM = [0.12, 0.42], DROP = 0.12, GOT = 0.68, ASK = 0.86, READY = 1.05;
  const SLIP = 1.55; // (the last letter doesn't quite hold)
  const TITLE_Y = 24;
  const CHIPS = ['#ff9c78', '#d32c22', '#7a1018', '#36060c'];

  const RISE = { at: 0.2, sec: 1.5, up: 66 }; // the ghost: when, how long it takes, how far above you
  const MOTES = 18;

  class DeathScreen extends NT.Screen {
    constructor(game, death) {
      super(game);
      this.death = death;
      this.words = ['you', 'died'].map((w) => NT.DeathArt.lettering(w));
      this.landed = [false, false];
      this.slipped = false;
      this.chips = [];
      this.how = null; // how it was left: 'again' | 'quit'
      this.leftAt = 0;
      this.touched = false; // (the ghost keeps out of it till you've gone near the choices)
      const button = (label, act) => this.add(new UI.MenuButton({
        label, w: 132, h: 24,
        onClick: () => {
          UI.sfx('click');
          act();
        },
      }));
      this.againButton = button('try again', () => death.again());
      this.quitButton = button('quit to menu', () => death.quit());
      this.focused = this.againButton;
      this.keyboardMode = true;
      const p = death.play.player;
      this.ghost = { made: NT.DeathArt.ghost(p.rig), pose: 'ghostFloat', tick: 0, time: 0, alpha: 0, facing: p.facing };
      this.glow = NT.Lighting.glow(46, '#2a5a9a', 5, 1.6);
      this.motes = Array.from({ length: MOTES }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(3, 11), w: rand(0, 9), s: pick([1, 1, 2]) }));
    }

    enter() {
      this.open = 1; // (it brings itself on, a bit at a time)
    }

    /** (It stays up while everything goes dark. js/game/play/death.js takes it away.) */
    close() {
      this.closing = true;
    }

    get interactive() {
      return !this.closing && !this.how && this.time >= READY;
    }

    /** That's that decided. */
    leave(how) {
      if (this.how) return;
      this.how = how;
      this.leftAt = this.time;
      this.captured = null;
      this.pose(how === 'again' ? 'ghostPerk' : 'ghostWave');
      this.ghost.from = Object.assign({}, this.ghost.at);
      UI.sfx(how === 'again' ? 'ghostIn' : 'ghostOff');
    }

    // --- the loop ---------------------------------------------------------------------------------

    layout() {
      const y = 306, gap = 8;
      this.againButton.x = W / 2 - gap - this.againButton.w;
      this.quitButton.x = W / 2 + gap;
      this.againButton.y = this.quitButton.y = y;
      const k = clamp((this.time - ASK) / 0.24, 0, 1), out = this.how === 'again' ? clamp((this.time - this.leftAt) / 0.2, 0, 1) : 0;
      for (const b of [this.againButton, this.quitButton]) {
        b.alpha = k * (1 - out);
        b.offsetY = Math.round((1 - Ease.outBack(k)) * 16 + out * out * 24);
      }
    }

    update(dt) {
      const was = this.time;
      super.update(dt);
      const now = this.time, past = (t) => was < t && now >= t;
      this.landed.forEach((_, i) => past(SLAM[i]) && this.land(i));
      if (past(SLIP) && !this.how) {
        this.slipped = true;
        UI.sfx('dieSlip');
      }
      let n = 0;
      for (const c of this.chips) {
        c.t += dt;
        c.vy += 700 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (c.t < c.life) this.chips[n++] = c;
      }
      this.chips.length = n;
      this.updateGhost(dt);
    }

    /** A word lands. */
    land(i) {
      this.landed[i] = true;
      UI.sfx(i ? 'dieDied' : 'dieYou');
      this.game.camera.shake(i ? 0.6 : 0.42);
      const w = this.words[i], x0 = this.wordX(i), S = NT.DeathArt.SCALE;
      for (let k = 0; k < (i ? 26 : 16); k++) {
        this.chips.push({ x: x0 + rand(0, w.width * S), y: TITLE_Y + rand(30, 58), vx: rand(-90, 90), vy: -rand(20, 170), t: 0, life: rand(0.5, 0.9), s: pick([2, 2, 4]), c: pick(CHIPS) });
      }
    }

    wordX(i) {
      const S = NT.DeathArt.SCALE, gap = 15, all = this.words[0].width + gap + this.words[1].width;
      return Math.round(W / 2 - (all * S) / 2 + (i ? (this.words[0].width + gap) * S : 0));
    }

    /** What the ghost's up to: a look down at you, a look about; what it thinks of the choice you're on; or it's decided. */
    updateGhost(dt) {
      const G = this.ghost, t = this.time;
      G.time += dt;
      G.tick += dt * 60;
      if (this.interactive && (this.widgets.some((w) => w.hover) || !this.keyboardMode)) this.touched = true;
      if (!this.how) {
        const on = this.widgets.find((w) => w.hover) || (this.keyboardMode ? this.focused : null);
        if (this.touched && this.interactive && on) this.pose(on === this.againButton ? 'ghostPerk' : 'ghostWave');
        else this.pose(t < RISE.at + RISE.sec * 0.6 ? 'ghostFloat' : (t - RISE.at - RISE.sec * 0.6) % 6.4 < 2.6 ? 'ghostLook' : 'ghostFloat');
      }
      const D = this.death, p = D.play.player, body = D.at(p.x, p.y);
      const k = Ease.outCubic(clamp((t - RISE.at) / RISE.sec, 0, 1));
      const at = { x: body.x + Math.sin(t * 1.15) * 7 * k, y: body.y - 6 - (RISE.up + Math.sin(t * 2.1) * 4) * k };
      G.alpha = approach(G.alpha, t > RISE.at ? 0.9 : 0, dt * 1.4);
      if (this.how && G.from) {
        const s = t - this.leftAt;
        if (this.how === 'again') {
          // straight back down into you
          const q = Ease.inBack(clamp(s / 0.32, 0, 1));
          at.x = lerp(G.from.x, body.x, clamp(q, 0, 1));
          at.y = lerp(G.from.y, body.y - 4, q);
          G.alpha = 0.9 * (1 - clamp((s - 0.24) / 0.1, 0, 1));
        } else {
          at.y = G.from.y - s * 46;
          at.x = G.from.x + Math.sin(s * 3) * 8;
          G.alpha = 0.9 * (1 - clamp((s - 0.35) / 0.4, 0, 1));
        }
      }
      G.at = at;
      if (t >= RISE.at && !G.up) {
        G.up = true;
        UI.sfx('ghostUp');
      }
      for (const m of this.motes) {
        m.y -= m.v * dt;
        if (m.y < -4) Object.assign(m, { y: H + 4, x: rand(0, W) });
      }
    }

    pose(name) {
      const G = this.ghost;
      if (G.pose === name) return;
      if (this.touched && !this.how && (name === 'ghostPerk' || name === 'ghostWave')) UI.sfx(name);
      G.pose = name;
      G.tick = 0;
    }

    // --- input --------------------------------------------------------------------------------------

    pointerMove(x, y) {
      if (!this.interactive) return null;
      return super.pointerMove(x, y);
    }

    key(code) {
      const kb = this.game.keybinds;
      if (this.how) return true;
      if (!this.interactive) {
        // (you've seen it before)
        if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space' || kb.matches('interact', code)) this.time = Math.max(this.time, READY - 0.08);
        return true;
      }
      if (code === 'Escape' || kb.matches('pause', code)) return true; // (there's no backing out of this one)
      if (kb.matches('interact', code) && this.focused) {
        this.keyboardMode = true;
        this.focused.activate();
        return true;
      }
      if (code.startsWith('Arrow') || code === 'Tab' || code === 'KeyA' || code === 'KeyD') this.touched = true;
      return super.key(code);
    }

    // --- drawing --------------------------------------------------------------------------------------

    /** In the picture: dust, hanging about, and your ghost. */
    renderGhost(ctx) {
      const G = this.ghost;
      if (this.removed) return;
      ctx.fillStyle = 'rgba(150, 158, 184, 0.4)';
      const fade = clamp(this.time / 0.8, 0, 1);
      if (fade >= 1 || this.time > 0.3) for (const m of this.motes) ctx.fillRect(Math.round((m.x + Math.sin(this.time * 0.6 + m.w) * 6) / 2) * 2, Math.round(m.y / 2) * 2, m.s * 2, m.s * 2);
      if (G.alpha <= 0 || !G.at) return;
      const S = NT.DeathArt.SCALE, rig = G.made.rig;
      const f = G.made.frame(G.pose, rig.anim(G.pose).indexAt(G.tick), G.facing, Math.floor(G.time * 7) % NT.DeathArt.WAVES);
      const x = Math.round(G.at.x), y = Math.round(G.at.y);
      NT.Lighting.bloom(ctx, this.glow, x, y - 26, G.alpha * 0.8);
      ctx.save();
      ctx.globalAlpha = G.alpha;
      ctx.drawImage(f.canvas, x - f.ax * S, y - f.ay * S, f.canvas.width * S, f.canvas.height * S);
      NT.DeathArt.halo(ctx, x + G.facing * 2, y - (f.ay - f.top) * S - 9 + Math.round(Math.sin(G.time * 3)) * 2, S);
      ctx.restore();
    }

    render(ctx) {
      if (this.removed) return;
      const t = this.time, fall = this.how === 'again' ? t - this.leftAt : 0;
      this.words.forEach((w, i) => this.renderWord(ctx, w, i, t, fall));
      for (const c of this.chips) {
        ctx.fillStyle = c.c;
        ctx.fillRect(Math.round(c.x / 2) * 2, Math.round(c.y / 2) * 2, c.s, c.s);
      }
      const { got, line } = this.death.words, a = (at) => clamp((t - at) / 0.22, 0, 1) * (1 - clamp(fall / 0.18, 0, 1));
      const y = this.textY();
      ctx.save();
      ctx.globalAlpha = a(GOT);
      NT.Fonts.large.draw(ctx, got, W / 2, y + Math.round((1 - a(GOT)) * 5), { color: K.paper, align: 'center', outline: K.ink, outlineDiagonal: true });
      ctx.globalAlpha = a(GOT + 0.14);
      NT.Fonts.small.draw(ctx, line, W / 2, y + 22 + Math.round((1 - a(GOT + 0.14)) * 5), { color: '#d6cfe0', align: 'center', outline: K.ink, outlineDiagonal: true });
      ctx.restore();
      if (t > ASK) for (const w of this.widgets) w.render(ctx);
    }

    /** Under you (you're a bit lower down, in the water). */
    textY() {
      const D = this.death, p = D.play.player;
      return Math.round(clamp(D.at(p.x, p.y).y + 14, 252, 264));
    }

    /** A word: in from right up close, hard; then it's cracked, and it's shaking; then it isn't. */
    renderWord(ctx, word, i, t, fall) {
      const S = NT.DeathArt.SCALE, at = SLAM[i], x0 = this.wordX(i);
      const k = clamp((t - at + DROP) / DROP, 0, 1);
      if (k <= 0) return;
      const big = lerp(2.4, 1, k * k), hit = this.landed[i], since = t - at;
      const mid = x0 + (word.width * S) / 2, my = TITLE_Y + 30;
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.25 + k * 0.75) * (1 - clamp((fall - 0.1) / 0.2, 0, 1));
      word.forEach((L, j) => {
        const img = hit ? L.cracked : L.plain;
        let x = x0 + (L.x - L.ax) * S, y = TITLE_Y - L.ay * S;
        if (hit && since < 0.3) {
          const j2 = (1 - since / 0.3) * 3;
          x += Math.round(Math.sin(since * 90 + j * 2) * j2) * S * 0.5;
          y += Math.round(Math.cos(since * 77 + j * 3) * j2) * S * 0.5;
        }
        if (i === 1 && j === word.length - 1 && this.slipped) {
          // the last letter slips, and holds
          const q = clamp((t - SLIP) / 0.34, 0, 1);
          y += Math.round(Ease.outBounce(q) * 5) * S;
          x += Math.round(q * 1) * S;
        }
        if (fall > 0) y += Math.round(900 * Math.max(0, fall - j * 0.02 - i * 0.04) ** 2 * 1.6);
        const w = img.width * S, h = img.height * S;
        if (big > 1) ctx.drawImage(img, Math.round(mid + (x - mid) * big), Math.round(my + (y - my) * big - (big - 1) * 20), Math.round(w * big), Math.round(h * big));
        else ctx.drawImage(img, Math.round(x), Math.round(y), w, h);
      });
      ctx.restore();
    }
  }

  NT.DeathScreen = DeathScreen;
})(window.NT);
