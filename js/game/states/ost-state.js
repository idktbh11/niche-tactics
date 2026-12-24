/*
 * OstState: a secret. Type "ost" on the main menu (js/game/states/menu-state.js hears it) and the floor goes: down past
 * the dirt, the way the reveal goes, and into the record room (js/world/record-room.js), where the menu's music has been
 * coming from all along. Every song in the game's on its wall, and whatever you put on is on repeat.
 *
 *   the mouse      a sleeve: put it on. The record that's playing: the needle up, and down again
 *   the keyboard   the arrows (or W A S D) go along the sleeves, enter (or space) puts one on - again, on the one that's
 *                  playing, and the needle comes up - and esc goes back to the menu
 *   on repeat      just the one that's on, or all of them, one after another: the arrows on the display, or R
 *
 * Back up there, one of the menu's own songs plays on to its end and the playlist goes on from it; any other fades out,
 * and the playlist starts again.
 */
(function (NT) {
  'use strict';

  const { Ease } = NT.Utils;
  const UI = NT.UI;
  const K = NT.UITheme.COLORS;
  const H = NT.Config.height, DIRT = NT.Config.reveal.undergroundHeight, BOTTOM = H + DIRT;
  const FALL = 2.2;
  const MOVES = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  // its lights coming on, in time with the sound of it (neonOn): how much, and for how long
  const FLICKER = [[0, 0.12], [0.55, 0.06], [0, 0.09], [0.7, 0.07], [0.08, 0.12], [1, 0]];

  class OstState {
    constructor(game) {
      this.game = game;
      this.room = null;
    }

    enter() {
      const g = this.game;
      if (!this.room) this.room = new NT.RecordRoom(g);
      this.room.reset();
      this.phase = 'falling'; // falling | here | leaving
      this.painting = this.room.build(); // (a bit each step, on the way down)
      this.tip = 0;
      this.over = null; // what the pointer's on
      this.told = 0; // (R was pressed: the line at the bottom says what that did, for a bit)
      this.button = new UI.SmallButton({ label: 'back to menu', x: 6, y: 4, onClick: () => this.leave() });
      g.cursor.set('arrow');
      g.menu.dropOut();
      this.script = g.scripts.start(this.arrive());
    }

    exit() {
      const g = this.game;
      g.scripts.stop(this.script);
      g.tweens.kill(g.camera);
      g.camera.y = 0;
      g.audio.music.setDuck(1);
    }

    *arrive() {
      const g = this.game, { audio, camera } = g, room = this.room;
      audio.play('secretWord');
      yield NT.Config.reveal.menuDropTime;
      audio.music.setDuck(0.35); // (through a floor)
      audio.play('whoosh', { dur: FALL });
      const fall = g.tweens.to(camera, { y: BOTTOM }, FALL, { ease: Ease.inOutCubic });
      yield () => fall.done && !this.painting;
      camera.shake(0.3);
      audio.play('thud');
      yield 0.3;
      room.open();
      audio.play('neonOn');
      for (const [k, sec] of FLICKER) {
        room.neon = k;
        room.lights = k * k;
        if (sec) yield sec;
      }
      audio.music.setDuck(1);
      room.look('you', 1.5);
      this.phase = 'here';
    }

    leave() {
      if (this.phase !== 'here') return;
      this.phase = 'leaving';
      const g = this.game, { audio } = g, sec = NT.Config.reveal.ascendTime;
      this.room.close();
      const plays = audio.music.letGo(); // (one of the menu's own: it comes with you)
      if (!plays) audio.music.stop(sec * 0.6);
      audio.play('whoosh', { up: true, dur: sec });
      g.scripts.stop(this.script);
      this.script = g.scripts.start(function* () {
        const rise = g.tweens.to(g.camera, { y: 0 }, sec, { ease: Ease.inOutCubic });
        yield () => rise.done;
        if (!plays) audio.music.backToPlaylist();
        g.states.change('menu', { returning: true });
      }());
    }

    update(dt) {
      const g = this.game;
      if (g.camera.y < H) g.scene.update(dt);
      g.underground.update(dt);
      g.logo.update(dt, null, 0);
      if (this.painting && this.painting.next().done) this.painting = null;
      this.room.update(dt);
      this.button.update(dt);
      this.told = Math.max(0, this.told - dt);
      if (this.phase === 'here') this.tip = Math.min(1, this.tip + dt * 1.5);
      else if (this.phase === 'leaving') this.tip = Math.max(0, this.tip - dt * 5);
    }

    renderWorld(ctx) {
      const g = this.game, cam = g.camera, y = Math.round(cam.y), ox = cam.shakeX, oy = cam.shakeY - y;
      if (y < H + 8) g.scene.render(ctx, ox, oy);
      if (y < BOTTOM + 8) {
        g.underground.render(ctx, ox, oy + H);
        ctx.drawImage(this.sign(), 356 + ox, H + 283 + oy); // (over the one that's about the game)
      }
      if (!this.painting) this.room.render(ctx, ox, oy + BOTTOM);
      else {
        ctx.fillStyle = '#07060b';
        ctx.fillRect(0, oy + BOTTOM - 40, NT.Config.width, H + 48);
      }
    }

    sign() {
      if (!this.board) this.board = NT.Props.signBoard('the music \u2193\n(you found it)', { base: '#6b6070', ink: '#f4ecd8', posts: true, padX: 8 });
      return this.board;
    }

    renderUI(ctx) {
      const g = this.game;
      g.screens.render(ctx); // (the menu, on its way out)
      if (this.tip <= 0) return;
      ctx.save();
      ctx.globalAlpha = this.tip;
      this.button.render(ctx);
      const says = this.says();
      const w = NT.Fonts.small.measure(says) + 14, x = Math.round((NT.Config.width - w) / 2), y = H - 15;
      ctx.fillStyle = 'rgba(14, 8, 18, 0.78)';
      ctx.fillRect(x, y + 1, w, 11);
      ctx.fillRect(x + 1, y, w - 2, 13);
      NT.Fonts.small.draw(ctx, says, x + 7, y + 2, { color: K.paper });
      ctx.restore();
    }

    /** The line at the bottom. */
    says() {
      const { all } = this.room, m = this.game.audio.music;
      if (this.over === 'repeat' || this.told > 0) {
        return all ? 'on repeat: all of them, one after another. (click or r: just the one)' : 'on repeat: just this one. (click or r: all of them, one after another)';
      }
      if (this.over === 'deck') return m.state === 'paused' ? 'click: the needle back down.' : 'click: the needle up.';
      if (m.volume <= 0.001) return 'your music\'s turned all the way down. (settings, on the menu)';
      return 'click a record, or arrows + enter: ' + (all ? 'they\'re all on repeat, one after another.' : 'it\'s on repeat till you put on another.');
    }

    // --- input ---------------------------------------------------------------------------------------------------

    /** You're on this one now. */
    choose(i) {
      if (i === this.room.pick) return;
      this.room.pick = i;
      if (i >= 0) UI.sfx('hover');
    }

    pointerMove(x, y) {
      const g = this.game, here = this.phase === 'here', on = here && this.button.contains(x, y);
      this.button.setHover(on);
      const what = here && !on ? this.room.at(x, y) : null;
      this.over = what;
      if (here) this.choose(what && what.song !== undefined ? what.song : -1);
      g.cursor.set(on || what ? 'pointer' : 'arrow');
    }

    pointerDown(x, y) {
      if (this.phase !== 'here') return;
      if (this.button.contains(x, y)) {
        this.button.pointerDown(x, y);
        return;
      }
      const what = this.room.at(x, y);
      if (!what) return;
      if (what === 'deck') this.room.lift();
      else if (what === 'repeat') this.repeat();
      else if (what.song === undefined) this.room.touch(what);
      else {
        this.choose(what.song);
        this.room.put(what.song);
      }
    }

    /** Just the one, or all of them. */
    repeat() {
      this.room.all = !this.room.all;
      UI.sfx('click');
    }

    pointerUp(x, y) {
      if (this.button.press) this.button.pointerUp(x, y);
    }

    key(code) {
      if (this.phase !== 'here') return;
      const room = this.room, n = room.songs.length, go = MOVES[code];
      if (!go) {
        if (!this.game.input.pressed.has(code)) return; // (held down isn't pressed again)
        if (code === 'Escape' || code === 'Backspace') this.leave();
        else if (code === 'KeyR') {
          this.repeat();
          this.told = 3;
        } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
          if (room.pick < 0) this.choose(Math.max(0, room.on));
          room.put(room.pick);
        }
        return;
      }
      if (room.pick < 0) this.choose(Math.max(0, room.on)); // (the first press only shows you where you are)
      else if (go[0]) this.choose((room.pick + go[0] + n) % n);
      else this.choose((((room.pick + go[1] * room.per) % n) + n) % n);
    }

    wheel() {}
  }

  NT.OstState = OstState;
})(window.NT);
