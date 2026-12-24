/*
 * WoodsState: being in the greenever forest, whichever end of it you're at - the forest itself
 * (js/game/states/forest-state.js), or round the back of the elven kingdom (js/game/states/backwoods-state.js). What's
 * the same about both of them:
 *
 *   what's about   things turn up as you go (js/game/play/forest-foes.js; where they do is each place's own: this.spots):
 *                  what of it you can hit, whether you're in the middle of something, drawing it all (and where it's dark -
 *                  darkAt, a place's own - only their eyes)
 *   webs           a spider's web sticks you where you are (webUp): tug at it, or dash, to tear it off
 *   old arrows     sticking out of the ground here and there: somebody's been through before you (stockArrows)
 *   going down     you come round where you fell, and whatever it was has gone
 *   your shadow    on the moss
 *
 * A place calls enterWoods() in its enter(), and stockArrows(), updateFoes() and updateWeb() once everything else has moved.
 */
(function (NT) {
  'use strict';

  const { rand } = NT.Utils;
  const W = NT.Config.width;
  const WEBBED = { pace: 0.38, time: 3, tug: 0.24 }; // caught in web: this much of your pace, for so long (each tug at it takes some off that)
  const TUGS = ['moveLeft', 'moveRight', 'jump', 'attack', 'block'];
  const ARROWS = { gap: 560, spread: 240 }; // old arrows stuck in the ground: how far apart
  const SILK = ['#ffffff', '#d2dae6', '#9aa6b8'];
  // in the dark, all you see of anything that's after you is its eyes: [px in front of its middle, px up, how big, colour]
  const EYES = {
    boar: [[16, 15, 2, 1, '#ff6a4a']],
    spider: [[6, 13, 1, 1, '#ff5a4a'], [9, 13, 1, 1, '#ff5a4a'], [7, 11, 1, 1, '#ff8a6a'], [10, 10, 1, 1, '#ff5a4a']],
    raccoon: [[3, 23, 1, 1, '#eaffb0'], [6, 23, 1, 1, '#eaffb0']],
    snapper: [[13, 43, 2, 1, '#d6f07a'], [17, 44, 2, 1, '#d6f07a'], [21, 45, 2, 1, '#d6f07a']], // (well: teeth)
    stump: [[-5, 34, 4, 3, '#ffb43a'], [4, 34, 4, 3, '#ffb43a']],
  };

  class WoodsState extends NT.BiomeState {
    enterWoods() {
      this.foes = [];
      this.kills = 0;
      this.lastCamX = null; // (which way the view's going: things turn up on that side)
      this.stocked = new Set(); // which lots of old arrows are out
      this.webbed = 0; // caught in a spider's web: seconds left of it
    }

    // --- what's about -----------------------------------------------------------------------------

    /** Everything you can hit. */
    targets() {
      return this.foes.filter((e) => !e.dead && !e.gone && !e.hidden);
    }

    /** Something close by after you: no passive regen (and no looking about). */
    inCombat() {
      const p = this.player;
      for (const e of this.foes) if (!e.dead && !e.gone && e.alerted && Math.abs(e.x - p.x) <= 320) return true;
      return false;
    }

    /** Everything out here gone (it turns up again as you go on). */
    clearOut() {
      for (const e of this.foes) e.gone = true;
      this.foes = [];
      this.projectiles = this.projectiles.filter((pr) => !pr.hostile);
    }

    onDeath() {
      this.webbed = 0;
    }

    /** Down in the moss: you come round where you fell, and whatever it was has gone. */
    comeRound() {
      this.clearOut();
      this.player.body.y = this.level.floor;
      this.camX = this.player.x - W / 2;
    }

    // --- webs -------------------------------------------------------------------------------------

    /** How fast you go: hardly at all, in web. */
    get speedScale() {
      return this.webbed > 0 ? WEBBED.pace : 1;
    }

    /** A spider's got you: you're stuck in it. */
    webUp() {
      const p = this.player;
      if (p.state === 'ko') return;
      this.webbed = WEBBED.time;
      this.vfx.label(p.x, p.y - 50, 'stuck!', '#d2dae6', true);
    }

    /** Struggling out of it: every tug helps, and a dash tears it right off. */
    updateWeb(dt) {
      if (this.webbed <= 0) return;
      const g = this.game, p = this.player;
      this.webbed -= dt;
      if (TUGS.some((a) => g.input.wasPressed(a))) {
        this.webbed -= WEBBED.tug;
        this.vfx.particles.spawn({ x: p.x + rand(-8, 8), y: p.y - rand(6, 30), vx: rand(-40, 40), vy: -rand(10, 50), ay: 160, life: 0.5, colors: SILK.slice(0, 2), size: 1, layer: 1 });
      }
      if (this.webbed > 0 && p.state !== 'dash' && p.state !== 'ko') return;
      this.tearWeb();
    }

    /** ...and it's off. */
    tearWeb() {
      const p = this.player;
      this.webbed = 0;
      this.game.audio.play('webTear');
      for (let i = 0; i < 14; i++) this.vfx.particles.spawn({ x: p.x + rand(-10, 10), y: p.y - rand(2, 34), vx: rand(-70, 70), vy: -rand(10, 80), ay: 220, drag: 1.4, life: rand(0.4, 0.8), colors: SILK, size: 1, layer: 1 });
    }

    // --- old arrows ---------------------------------------------------------------------------------

    /** Old arrows, stuck in the ground here and there along the way, between two places: each lot's there by the time you can see it. */
    stockArrows(from, to = Infinity) {
      const { hash2 } = NT.Utils;
      for (let n = Math.max(0, Math.floor((this.camX - 80 - from) / ARROWS.gap)); ; n++) {
        const x = from + n * ARROWS.gap + hash2(n, 17) * ARROWS.spread;
        if (from + n * ARROWS.gap > Math.min(this.camX + W + 80, to)) break;
        if (this.stocked.has(n) || x < this.camX - 60 || x > this.camX + W + 60) continue;
        this.stocked.add(n);
        const k = 1 + Math.floor(hash2(n, 23) * 3);
        for (let i = 0; i < k; i++) this.dropArrow(x + i * 7 + hash2(n, i) * 5, this.level.floor, i % 2 ? -1 : 1, Math.PI / 2 + (hash2(i, n) - 0.5) * 0.9);
      }
    }

    // --- drawing --------------------------------------------------------------------------------------

    /** Near enough to the screen to be worth drawing? */
    inView(e) {
      const sx = e.x - this.camX;
      return sx > -90 && sx < W + 90;
    }

    /** How dark it is at x (0-1: 1, there's nothing to see there but what shines). */
    darkAt() {
      return 0;
    }

    /** Everything that's out here. part: 'body', 'glow' (what shines through whatever's in front of it), or 'bars' (its health, and what it has to say). */
    renderFoes(ctx, ox, oy, part) {
      for (const e of this.foes) {
        if (!this.inView(e)) continue;
        if (part === 'body') e.render(ctx, ox, oy);
        else if (part === 'glow') {
          e.renderGlow(ctx, ox, oy);
          if (EYES[e.kind]) this.renderEyes(ctx, e, ox, oy);
        } else {
          if (this.darkAt(e.x) < 0.8) e.renderBar(ctx, ox, oy);
          e.renderBark(ctx, ox, oy);
        }
      }
    }

    /** Eyes, out in the dark. */
    renderEyes(ctx, e, ox, oy) {
      const dark = this.darkAt(e.x);
      if (dark < 0.25 || e.dead || e.gone || e.hidden || !e.alerted) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, dark * 1.4);
      for (const [x, y, w, h, color] of EYES[e.kind]) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(e.x + ox) + (e.facing > 0 ? x : -x - w + 1), Math.round(e.y + oy) - y, w, h);
      }
      ctx.restore();
    }

    /** The web you're in. */
    renderWeb(ctx, ox, oy) {
      if (this.webbed <= 0) return;
      const p = this.player;
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.webbed / 0.5);
      ctx.drawImage(NT.ForestFoesArt.webbed(), Math.round(p.x - 16 + ox), Math.round(p.y - 37 + oy));
      ctx.restore();
    }

    /** Your shadow on the moss (the light's from up on the right: it lies a little to the left). */
    renderShadow(ctx, ox, oy) {
      const p = this.player, F = this.level.floor;
      const lying = p.rig.spec(p.anim, p.frameIndex()).tilt > 40;
      const k = Math.max(0.3, 1 - Math.max(0, F - p.y) / 90);
      const w = Math.round((lying ? 30 : 15) * k);
      const x = Math.round(p.x - (lying ? 18 : w / 2 + 2) + ox);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.4 * k + 0.15, '#12302c') || '#12302c';
      ctx.fillRect(x, F - 1 + oy, w, 2);
      ctx.fillRect(x + 1, F + 1 + oy, Math.max(1, w - 4), 1);
    }
  }

  NT.WoodsState = WoodsState;
})(window.NT);
