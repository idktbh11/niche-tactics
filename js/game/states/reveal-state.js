/*
 * RevealState: where loading or creating a save leads (for now).
 *
 * The camera drops down through the ground into the unfinished part of the
 * game (or, after class select, fades straight in down there). Your
 * character falls in, lands next to a man who looks straight at you and
 * tells you to leave. Then you leave.
 */
(function (NT) {
  'use strict';

  const { Ease, pick } = NT.Utils;
  const UI = NT.UI;

  const NAGS = [
    '...',
    'it\'s up there.',
    'go on. git.',
    'i\'m not gonna say it twice.',
    '...i\'m gonna say it twice. back to the menu.',
    'this is a hard hat area, pal.',
    'the menu misses you. i can tell.',
    'i\'ll just stand here, then.',
  ];
  const POKES = [
    'hey. no touching the placeholder.',
    'personal space, pal.',
    'i\'m load-bearing.',
    'do you poke every placeholder you meet?',
    'that tickles. leave.',
  ];
  const GOODBYES = ['good.', 'atta kid.', 'that\'s the spirit.', 'off you go.', 'come back when it\'s done.'];

  class RevealState {
    constructor(game) {
      this.game = game;
      this.tmp = null;
    }

    get stageY() {
      return NT.Config.height + NT.Config.reveal.undergroundHeight;
    }

    /** params: { hero: save slot to show, menuGone: menu already slid away, arrive: start down here (after class select) } */
    enter(params) {
      const g = this.game;
      const f = g.stage.foreman;
      this.hero = params.hero || null;
      this.arrive = !!params.arrive;
      g.stage.setHero(this.hero);
      this.phase = 'dropping';
      this.dialogue = null;
      this.zoom = 0;
      this.bang = 0;
      this.nags = 0;
      this.pokes = 0;
      this.leaving = false;
      f.pose = 'clipboard';
      f.eyes = 'down';
      f.brows = 'neutral';
      f.mouth = 'closed';
      f.talking = false;
      f.tap = 0;
      this.button = new UI.MenuButton({ id: 'back', label: 'back to menu', w: 156, h: 24, x: Math.round(NT.Config.width / 2 - 78), y: 314, onClick: () => this.leave() });
      this.button.offsetY = 90;
      this.button.visible = false;
      g.cursor.set('arrow');
      if (!params.menuGone) g.menu.dropOut();
      this.menuDelay = params.menuGone ? 0.2 : NT.Config.reveal.menuDropTime;
      g.audio.music.setDuck(0.6);
      if (this.arrive) {
        // straight out of the class select's white flash
        g.camera.y = this.stageY;
        g.tweens.to(g, { fade: 0 }, 0.8, { ease: Ease.inQuad, onComplete: () => (g.fadeColor = '#000000') });
      }
      this.script = g.scripts.start(this.run());
    }

    exit() {
      this.game.scripts.stop(this.script);
    }

    *run() {
      const g = this.game, st = g.stage, f = st.foreman, cfg = NT.Config.reveal;
      if (this.arrive) {
        this.phase = 'arrived';
        yield 0.5;
      } else {
        yield this.menuDelay;
        // follow the menu down
        this.phase = 'descending';
        g.audio.play('whoosh', { dur: cfg.descendTime });
        const descent = g.tweens.to(g.camera, { y: this.stageY }, cfg.descendTime, { ease: Ease.inOutCubic });
        yield () => descent.done;
        this.phase = 'arrived';
        g.camera.shake(0.3);
        g.audio.play('thud');
        st.nudgeBulb(1.8);
        yield 0.6;
      }
      if (this.hero) {
        // your character falls in after the camera
        st.dropHero();
        yield () => st.heroLanded;
        g.camera.shake(0.3);
        g.audio.play('thud');
        st.nudgeBulb(-1.4);
        yield 0.5;
      }
      // he notices you
      g.audio.music.pause();
      g.audio.play('scratch');
      f.eyes = 'look';
      f.brows = 'up';
      this.bang = 0.9;
      yield 0.12;
      g.audio.play('alert');
      yield 0.75;
      f.pose = 'crossed';
      f.brows = 'neutral';
      this.phase = 'stare';
      // the awkward pause
      yield 0.9;
      g.audio.play('cricket');
      yield 1.05;
      f.blink = 0.3;
      yield 0.6;
      g.audio.play('cricket');
      yield 0.45;
      // dramatic zoom
      f.brows = 'angry';
      f.eyes = 'narrow';
      this.zoom = 1;
      g.audio.play('thud');
      g.camera.shake(0.2);
      yield 0.8;
      this.zoom = 0;
      f.eyes = 'look';
      yield 0.25;
      // the line
      this.phase = 'talking';
      yield* this.say(cfg.line, 26);
      f.brows = 'neutral';
      f.pose = 'thumb';
      g.audio.play('pop');
      yield 0.5;
      this.showButton();
      this.phase = 'waiting';
      // nag the player if they linger
      const nags = this.hero ? ['that goes for you too, ' + this.hero.name + '.'].concat(NAGS) : NAGS;
      for (;;) {
        yield 6.5;
        const line = nags[Math.min(this.nags, nags.length - 1)];
        this.nags++;
        f.pose = this.nags % 2 ? 'crossed' : 'thumb';
        f.tap = this.nags >= 3 ? 1 : 0;
        f.brows = this.nags >= 4 ? 'angry' : 'neutral';
        yield* this.say(line, 24);
      }
    }

    makeDialogue(text, speed) {
      const g = this.game;
      return new NT.Dialogue(text, {
        name: 'gary (placeholder)',
        speed,
        onChar: (ch) => {
          if (/[a-z0-9]/i.test(ch)) g.audio.play('voice', { pitch: 92 + Math.random() * 46 });
        },
      });
    }

    *say(text, speed = 28) {
      const f = this.game.stage.foreman;
      const dialogue = (this.dialogue = this.makeDialogue(text, speed));
      f.talking = true;
      yield () => dialogue.finished || this.dialogue !== dialogue;
      f.talking = false;
      f.mouth = 'closed';
    }

    showButton() {
      this.button.visible = true;
      this.game.tweens.to(this.button, { offsetY: 0 }, 0.5, { ease: Ease.outBack });
    }

    leave() {
      if (this.leaving || this.phase === 'dropping' || this.phase === 'descending') return;
      this.leaving = true;
      const g = this.game, f = g.stage.foreman, cfg = NT.Config.reveal;
      g.scripts.stop(this.script);
      f.talking = false;
      f.pose = 'thumb';
      f.brows = 'neutral';
      f.eyes = 'look';
      f.tap = 0;
      f.nod = 0.35;
      this.zoom = 0;
      const early = this.phase === 'arrived' || this.phase === 'stare';
      const state = this;
      // the goodbye plays while the camera starts rising (no waiting around)
      this.dialogue = this.makeDialogue(early ? '...huh. fine.' : pick(GOODBYES), 32);
      f.talking = true;
      this.script = g.scripts.start(function* () {
        yield 0.75;
        g.tweens.to(state.button, { offsetY: 90 }, 0.35, { ease: Ease.inBack });
        g.audio.play('whoosh', { up: true, dur: cfg.ascendTime });
        g.audio.music.setDuck(1);
        g.audio.music.backToPlaylist();
        const ascent = g.tweens.to(g.camera, { y: 0 }, cfg.ascendTime, { ease: Ease.inOutCubic });
        yield () => ascent.done;
        g.states.change('menu', { returning: true });
      }());
    }

    update(dt) {
      const g = this.game;
      g.scene.update(dt);
      g.underground.update(dt);
      g.stage.update(dt);
      g.logo.update(dt, null, 0);
      if (this.dialogue) {
        this.dialogue.update(dt);
        if (this.leaving && this.dialogue.finished) g.stage.foreman.talking = false;
      }
      this.bang = Math.max(0, this.bang - dt);
      this.button.update(dt);
    }

    renderWorld(ctx) {
      this.game.renderWorld(ctx);
      if (this.zoom > 0) {
        // snap zoom (2x, so the pixel grid stays intact) onto his face
        const W = NT.Config.width, H = NT.Config.height;
        if (!this.tmp) this.tmp = NT.Sprite.canvas(W, H);
        const t = this.tmp.getContext('2d');
        t.drawImage(ctx.canvas, 0, 0);
        const fy = this.stageY - this.game.camera.y + 234;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.tmp, W / 4, Math.round(fy - H / 4), W / 2, H / 2, 0, 0, W, H);
        ctx.restore();
      }
    }

    renderUI(ctx) {
      const g = this.game;
      g.screens.render(ctx);
      const oy = this.stageY - g.camera.y;
      const K = NT.UITheme.COLORS;
      if (this.bang > 0 && !this.zoom) {
        const pop = Math.min(1, (0.9 - this.bang) * 8);
        const by = Math.round(oy + 192 - pop * 6);
        NT.UITheme.frame(ctx, 324, by, 11, 15, K.paper);
        NT.Fonts.large.draw(ctx, '!', 330, by - 1, { color: K.danger, align: 'center' });
      }
      if (this.dialogue && !this.zoom) this.dialogue.render(ctx, 358, Math.round(oy + 164), 340, Math.round(oy + 240));
      if (this.button.visible) this.button.render(ctx);
    }

    // --- input ---------------------------------------------------------------------

    overForeman(x, y) {
      const oy = this.stageY - this.game.camera.y;
      return x > 290 && x < 350 && y > oy + 212 && y < oy + 300;
    }

    pointerMove(x, y) {
      const g = this.game;
      const on = this.button.visible && !this.leaving && this.button.contains(x, y);
      this.button.setHover(on);
      if (this.phase === 'waiting' && !this.leaving) {
        if (on) g.stage.foreman.eyes = 'side';
        else if (g.stage.foreman.eyes === 'side') g.stage.foreman.eyes = 'look';
      }
      g.cursor.set(on || (this.overForeman(x, y) && this.phase !== 'descending') ? 'pointer' : 'arrow');
    }

    pointerDown(x, y) {
      if (this.button.visible && !this.leaving && this.button.contains(x, y)) {
        this.button.pointerDown(x, y);
        return;
      }
      if (this.dialogue && !this.dialogue.finished && this.phase === 'talking') {
        this.dialogue.skip();
        return;
      }
      if (this.overForeman(x, y) && (this.phase === 'waiting' || this.phase === 'stare')) this.poke();
    }

    pointerUp(x, y) {
      if (this.button.press) this.button.pointerUp(x, y);
    }

    poke() {
      const g = this.game, f = g.stage.foreman;
      this.pokes++;
      g.audio.play('boop');
      g.camera.shake(0.12);
      f.brows = 'skeptic';
      if (this.phase === 'waiting') this.dialogue = this.makeDialogue(POKES[(this.pokes - 1) % POKES.length], 34);
    }

    key(code) {
      if (code === 'Escape' || code === 'Enter' || code === 'NumpadEnter' || code === 'Space' || code === 'Backspace') {
        if (this.phase === 'talking' && this.dialogue && !this.dialogue.finished) {
          this.dialogue.skip();
          return;
        }
        this.leave();
      }
    }

    wheel() {}
  }

  NT.RevealState = RevealState;
})(window.NT);
