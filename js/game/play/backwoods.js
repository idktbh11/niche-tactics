/*
 * The backwoods: the greenever forest again, round the back of the elven kingdom - down off the castle's back gate, and
 * away. (js/game/states/backwoods-state.js is what happens there.) The forest's the same painting as the first one
 * (js/game/play/forest.js), a long way further on; what there is in this bit of it:
 *
 *   the wall      the kingdom's, close up, all across the left, and the back gate you came over in it, with the training
 *                 grounds through its bars; a round tower at the end of it. You can't go back past it (minX)
 *   the forest    a good long run of it (AT.noise: how far you've got before you hear something)
 *   the clearing  (CLEAR is the left of the screen in it) one big tree on the near side to get behind, and room for
 *                 everybody else. It's bare underfoot there, but for some flowers and a couple of arrows out of
 *                 somebody's quiver (LITTER)
 *   and on        more forest (AT.out: from where there's anything out in it), and then not so much of it: from AT.fog
 *                 there's a black fog in among the trees, at AT.sky the light goes out, and at AT.end there's nothing left
 *                 to see at all (the fog's js/game/play/dark-forest.js, and who's in it js/game/play/forest-soul.js). It's
 *                 bare where those happen, too, so there's nothing in the way (scenes)
 */
(function (NT) {
  'use strict';

  const W = NT.Config.width, FLOOR = NT.Forest.FLOOR;
  const FA = () => NT.ForestArt, GA = () => NT.GateArt, V = () => NT.KingdomViews;

  const X0 = 30000; // (the left of the screen, as you come over the gate: the first forest's own gate is a long way back)
  const CLEAR = X0 + 2060; // the left of the screen, in the clearing
  const AT = {
    gate: X0 + 92, // the middle of the back gate
    wall: X0 + 170, // the end of the wall
    land: X0 + 150, // where you come down off it
    noise: X0 + 1640, // ...and where you hear it
    tree: CLEAR + 118, // the tree you get behind
    after: CLEAR + 152, // where a save picks up, with that all done
    out: CLEAR + 760, // from here on, there's things about again (and spies, further on)
    fog: CLEAR + 2300, // the first of the black fog
    sky: CLEAR + 3300, // where the light goes
    end: CLEAR + 8200, // ...and where there's nothing left but fog
  };

  // round the clearing: [what (NT.ForestArt's), which, x across it, the row its foot's on]
  const LITTER = [
    ['fern', 2, 40, 262], ['bush', 3, 8, 260], ['flowers', 1, 176, 259], ['tuft', 4, 210, 262], ['flowers', 5, 246, 256], ['fern', 5, 300, 257], ['toadstools', 1, 88, 263], ['tuft', 1, 334, 260],
    ['flowers', 7, 392, 258], ['tuft', 6, 440, 262], ['flowers', 3, 486, 257], ['fern', 0, 532, 260], ['stump', 1, 574, 262], ['bush', 8, 628, 260], ['toadstools', 3, 600, 264], ['oldArrow', 1, 318, 268], ['oldArrow', 0, 404, 266],
  ];
  // ...and this side of the walking line (over your feet): low things
  const NEAR = [['tuft', 2, 24, 292], ['flowers', 2, 210, 294], ['tuft', 7, 330, 296], ['flowers', 8, 470, 293], ['tuft', 5, 600, 295]];

  class Backwoods extends NT.Forest {
    constructor(game) {
      super(game);
      this.walled = false; // (its own wall's drawn here, close up)
      this.minX = X0 + 82;
      this.maxX = 1e9;
      this.solids = [{ x: -1e9, y: FLOOR, w: 2e9, h: 200 }, { x: this.minX - 4000, y: -2000, w: 4000, h: 4000 }];
      this.rattle = 0; // (s) somebody's got hold of the gate's bars
      this.scenes = [AT.land];
      for (let x = 30; x <= 610; x += 84) this.scenes.push(CLEAR + x);
      this.scenes.push(AT.sky, AT.sky + 70);
      for (let x = -240; x <= 440; x += 84) this.scenes.push(AT.end + x);
    }

    update(dt, camX, player) {
      super.update(dt, camX, player);
      this.rattle = Math.max(0, this.rattle - dt);
    }

    /** Is any of the kingdom's wall on the screen? */
    wallSeen(camX) {
      return camX < X0 + 300;
    }

    renderBack(ctx, camX, ox, oy) {
      super.renderBack(ctx, camX, ox, oy);
      this.renderLitter(ctx, LITTER, camX, ox, oy);
      // the one to get behind
      const t = FA().tree(3), x = Math.round(AT.tree - camX - t.width / 2) + ox;
      if (x < W && x + t.width > 0) {
        const shade = NT.Transitions.ditherStyle(ctx, 0.5, '#12302c');
        if (shade) {
          ctx.fillStyle = shade;
          ctx.fillRect(x + 28, FLOOR - 2 + oy, 74, 4);
        }
        ctx.drawImage(t, x, FLOOR + 3 - t.height + oy);
      }
    }

    renderFrontRows(ctx, camX, ox, oy) {
      super.renderFrontRows(ctx, camX, ox, oy);
      this.renderLitter(ctx, NEAR, camX, ox, oy);
    }

    renderLitter(ctx, list, camX, ox, oy) {
      const at = CLEAR - Math.round(camX) + ox;
      if (at > W + 60 || at < -W - 60) return;
      for (const [kind, i, x, y] of list) {
        const s = FA()[kind](i);
        ctx.drawImage(s, at + x - (s.width >> 1), y - s.height + 1 + oy);
      }
    }

    /**
     * The wall across the left, its tower, and the back gate in it: whoever's behind the bars is drawn (behind(ctx))
     * between the sand on the far side of it and the bars.
     */
    renderWall(ctx, camX, ox, oy, behind) {
      if (!this.wallSeen(camX)) return;
      const at = X0 - Math.round(camX) + ox, fl = FLOOR, wall = GA().wall(), g = V().backGate(), t = GA().turret();
      const gx = AT.gate - X0 - (g.width >> 1) + at;
      for (let x = AT.wall - X0 - wall.width; x + at > -wall.width; x -= wall.width) ctx.drawImage(wall, x + at, fl + 2 - GA().WALL.floor + oy);
      // through the gate: the training grounds' sand and arcade, in the shade of the wall
      ctx.drawImage(NT.CastleGrounds.art(), 992, NT.Kingdom.FLOOR - 66, g.width - 8, 70, gx + 4, fl - 70 + oy, g.width - 8, 70);
      ctx.fillStyle = NT.Transitions.ditherStyle(ctx, 0.28, '#101410') || 'rgba(16,20,16,0.28)';
      ctx.fillRect(gx + 4, fl - 70 + oy, g.width - 8, 70);
      // the stone round it
      ctx.fillStyle = '#454b51';
      ctx.fillRect(gx, fl - 74 + oy, g.width, 4);
      ctx.drawImage(t, AT.wall - X0 - (t.width >> 1) + at, fl + 2 - GA().TURRET.floor + oy);
      if (behind) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(gx + 4, fl - 70 + oy, g.width - 8, 70);
        ctx.clip();
        behind(ctx);
        ctx.restore();
      }
      ctx.drawImage(g, gx + (this.rattle > 0 ? Math.floor(this.rattle * 24) % 2 : 0), fl + 1 - g.height + oy);
    }
  }

  Object.assign(Backwoods, { X0, CLEAR, AT });
  NT.Backwoods = Backwoods;
})(window.NT);
