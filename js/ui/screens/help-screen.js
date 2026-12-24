/*
 * Help panel: what niche tactics is (and isn't, yet). Five illustrated pages.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const K = NT.UITheme.COLORS;
  const P = NT.Palettes;

  const PAGES = [
    {
      title: 'what is this?',
      art: 'world',
      text: 'niche tactics is a retro pixel-art rpg about wandering a large, strange world and helping the people in it.\n\nright now you wake up in a weird facility with a training dummy and a locked door. the door is not as sturdy as it looks. past it: security, robots, a very long hallway, and an empty room with a vent in it. after that: a lot of sand, and at the end of it, a very big wall.',
    },
    {
      title: 'how to play',
      art: 'controls',
      text: 'take down guards, robots, angry snowmen and worse to get experience (the training dummy is just for practice). levels give talent points for the skill tree: three moves and a fourth m1 per class.\n\nthe console makes the dummy fight back, so you can practice blocking. blocked hits wear down the meter over your head; let it run out and your guard breaks.\n\nout of a fight, your health comes back on its own. progress saves on its own too.',
    },
    {
      title: 'blackrifts',
      art: 'rift',
      text: 'blackrifts are tears between realms. monsters from other worlds pour through them and ruin everyone\'s day.\n\neach rift is nastier than the last. you will close them all. eventually. probably.',
    },
    {
      title: 'the four classes',
      art: 'classes',
      text: null,
    },
    {
      title: 'the plan',
      art: 'plan',
      text: 'travel the world. help people during blackrifts. get mildly famous.\n\nthe game is intentionally ridiculous. please lower your expectations to a comfortable height.',
    },
  ];

  const CLASSES = [
    { name: 'niche fighter', blurb: 'punches problems.', anim: 'heroFighter', app: { skin: P.skin.tan, hair: P.hair.black, hairStyle: 'mohawk', top: P.cloth.red, topStyle: 'shirt', shortSleeves: true, bottom: P.cloth.black, shoes: P.leather.dark, hat: 'bandana', hatColor: P.cloth.red, hatBand: P.cloth.white } },
    { name: 'niche sword holder', blurb: 'holds a sword. sometimes swings it.', anim: 'heroSword', app: { skin: P.skin.fair, hair: P.hair.blonde, hairStyle: 'messy', top: P.metal.steel, topStyle: 'armor', bottom: P.cloth.navy, shoes: P.leather.brown, cape: P.cloth.blue } },
    { name: 'niche archer', blurb: 'points arrows at things.', anim: 'heroArcher', app: { skin: P.skin.brown, hair: P.hair.chestnut, hairStyle: 'ponytail', top: P.cloth.forest, topStyle: 'tunic', bottom: P.cloth.brown, shoes: P.leather.tan, hat: 'feather', hatColor: P.cloth.green, hatBand: P.cloth.red } },
    { name: 'niche mage', blurb: 'does magic. mostly sparkles.', anim: 'heroMage', app: { skin: P.skin.pale, hair: P.hair.white, hairStyle: 'long', facial: 'beard', facialColor: P.hair.white, top: P.cloth.purple, topStyle: 'robe', bottom: P.cloth.purple, shoes: P.leather.dark, hat: 'wizard', hatColor: P.cloth.purple, hatBand: P.metal.gold } },
  ];

  class HelpScreen extends NT.PanelScreen {
    constructor(game) {
      super(game, { w: 448, h: 256, title: 'help' });
      this.page = 0;
      this.prev = this.add(new UI.SmallButton({ label: '\u25c0 prev', onClick: () => this.turn(-1) }));
      this.next = this.add(new UI.SmallButton({ label: 'next \u25b6', onClick: () => this.turn(1) }));
      this.backButton = this.add(new UI.SmallButton({ label: 'back', onClick: () => this.back() }));
      this.backButton.sound = 'back';
      this.heroes = CLASSES.map((c) => ({ def: c, sprite: NT.Characters.create(c.app) }));
      this.fx = new NT.ParticleSystem(200);
      this.slide = 0;
    }

    turn(d) {
      const n = (this.page + d + PAGES.length) % PAGES.length;
      if (n === this.page) return;
      this.page = n;
      this.slide = d * 10;
    }

    key(code) {
      if ((code === 'ArrowLeft' || code === 'KeyA') && this.focused !== this.next && this.focused !== this.prev) {
        UI.sfx('click');
        this.turn(-1);
        return true;
      }
      if ((code === 'ArrowRight' || code === 'KeyD') && this.focused !== this.next && this.focused !== this.prev) {
        UI.sfx('click');
        this.turn(1);
        return true;
      }
      return super.key(code);
    }

    wheel(d) {
      UI.sfx('click');
      this.turn(d > 0 ? 1 : -1);
      return true;
    }

    update(dt) {
      super.update(dt);
      this.fx.update(dt);
      this.slide += (0 - this.slide) * Math.min(1, dt * 14);
      const page = PAGES[this.page];
      if (page.art === 'classes' && Math.random() < dt * 8) {
        const hx = this.px + 52 + 3 * 102 + 10;
        this.fx.spawn({ x: hx + NT.Utils.rand(-8, 8), y: this.py + 72 + NT.Utils.rand(-6, 6), vy: -12, life: 0.8, color: NT.Utils.pick(['#e9dcff', '#9b6bff', '#ffcc4d']), force: true });
      }
      if (page.art === 'rift' && Math.random() < dt * 25) {
        const cx = this.px + 340, cy = this.py + 112;
        const a = Math.random() * Math.PI * 2;
        this.fx.spawn({ x: cx + Math.cos(a) * 34, y: cy + Math.sin(a) * 50, vx: -Math.cos(a) * 20, vy: -Math.sin(a) * 30, life: 1.2, color: NT.Utils.pick(['#9b6bff', '#e05aa8', '#1b1420', '#5a2a8a']), force: true });
      }
    }

    layout() {
      super.layout();
      const x = this.px, y = this.py;
      this.backButton.x = x + 18;
      this.backButton.y = y + this.ph - 27;
      this.next.x = x + this.pw - 18 - this.next.w;
      this.next.y = y + this.ph - 27;
      this.prev.x = this.next.x - this.prev.w - 6;
      this.prev.y = y + this.ph - 27;
    }

    renderContent(ctx) {
      const x = this.px, y = this.py;
      const page = PAGES[this.page];
      const font = NT.Fonts.small;
      NT.UITheme.divider(ctx, x + 14, y + this.ph - 34, this.pw - 28);
      const sx = Math.round(this.slide);
      NT.Fonts.large.draw(ctx, page.title, x + 24 + sx, y + 24, { color: K.gold, shadow: K.ink, shadowX: 0, shadowY: 2 });
      // page dots
      for (let i = 0; i < PAGES.length; i++) {
        ctx.fillStyle = i === this.page ? K.gold : K.panelEdge;
        ctx.fillRect(x + this.pw / 2 - PAGES.length * 5 + i * 10, y + this.ph - 21, 6, 3);
      }
      if (page.text) font.drawWrapped(ctx, page.text, x + 24 + sx, y + 52, 236, { color: K.text, lineHeight: 11 });
      this['art_' + page.art](ctx, x + sx, y);
      this.fx.render(ctx, 0, 0, 0);
    }

    art_world(ctx, x, y) {
      const ox = x + 280, oy = y + 50, w = 146, h = 130;
      NT.UITheme.frame(ctx, ox, oy, w, h, '#e9d9b0', { light: '#f6ead0', shade: '#c9b48a' });
      // land masses
      ctx.fillStyle = '#9cc47a';
      ctx.fillRect(ox + 10, oy + 14, 60, 40);
      ctx.fillRect(ox + 20, oy + 50, 44, 30);
      ctx.fillStyle = '#e6c27a';
      ctx.fillRect(ox + 76, oy + 20, 56, 36);
      ctx.fillStyle = '#7aa85a';
      ctx.fillRect(ox + 70, oy + 70, 64, 44);
      ctx.fillStyle = '#5fa8d8';
      ctx.fillRect(ox + 6, oy + 92, 50, 28);
      // dotted route between the four menu locations
      const stops = [[ox + 30, oy + 30], [ox + 104, oy + 36], [ox + 98, oy + 92], [ox + 42, oy + 66]];
      ctx.fillStyle = '#7a4a2a';
      for (let i = 0; i < stops.length - 1; i++) {
        const [ax, ay] = stops[i], [bx, by] = stops[i + 1];
        const n = Math.round(Math.hypot(bx - ax, by - ay) / 4);
        for (let k = 0; k < n; k += 2) ctx.fillRect(Math.round(ax + (bx - ax) * k / n), Math.round(ay + (by - ay) * k / n), 1, 1);
      }
      const icons = ['#a9392f', '#e4b43c', '#4b8946', '#6b3e8a'];
      stops.forEach(([sx, sy], i) => {
        ctx.fillStyle = K.ink;
        ctx.fillRect(sx - 3, sy - 3, 7, 7);
        ctx.fillStyle = icons[i];
        ctx.fillRect(sx - 2, sy - 2, 5, 5);
      });
      // blinking "you are here"
      if (Math.floor(this.time * 2) % 2) {
        font(ctx, 'you are', ox + 6, oy + 4);
        font(ctx, 'here (menu)', ox + 6, oy + 120);
      }
      ctx.fillStyle = K.danger;
      ctx.fillRect(stops[0][0] - 1, stops[0][1] - 9, 3, 4);
      function font(c, t, tx, ty) {
        NT.Fonts.small.draw(c, t, tx, ty, { color: '#7a4a2a' });
      }
    }

    art_rift(ctx, x, y) {
      const cx = x + 340, cy = y + 112, t = this.time;
      // jagged glowing tear
      for (let r = 0; r < 3; r++) {
        ctx.fillStyle = ['#5a2a8a', '#9b6bff', '#e05aa8'][r];
        for (let yy = -54 + r * 4; yy <= 54 - r * 4; yy += 2) {
          const k = 1 - Math.abs(yy) / 56;
          const wob = Math.sin(yy * 0.4 + t * 6 + r) * 2;
          const half = Math.max(1, Math.round((24 - r * 7) * Math.sqrt(k) + wob));
          ctx.fillRect(cx - half, cy + yy, half * 2, 2);
        }
      }
      ctx.fillStyle = '#0c0812';
      for (let yy = -40; yy <= 40; yy += 2) {
        const k = 1 - Math.abs(yy) / 42;
        const half = Math.max(1, Math.round(9 * Math.sqrt(k) + Math.sin(yy * 0.5 + t * 4)));
        ctx.fillRect(cx - half, cy + yy, half * 2, 2);
      }
      // something peeks out
      const peek = Math.max(0, Math.sin(t * 0.9)) * 6;
      ctx.fillStyle = '#7ad070';
      ctx.fillRect(cx - 5 + Math.round(peek), cy - 2, 7, 6);
      ctx.fillStyle = K.ink;
      ctx.fillRect(cx - 3 + Math.round(peek), cy, 1, 2);
      ctx.fillRect(cx + Math.round(peek), cy, 1, 2);
      NT.Fonts.small.draw(ctx, 'actual blackrift', cx, cy + 62, { color: K.textDim, align: 'center' });
      NT.Fonts.small.draw(ctx, '(artist\'s impression)', cx, cy + 72, { color: K.textFaint, align: 'center' });
    }

    art_classes(ctx, x, y) {
      this.heroes.forEach((h, i) => {
        const cx = x + 62 + i * 102;
        const frame = h.sprite.frame(h.def.anim, Math.floor(this.time * 2), 1);
        ctx.fillStyle = 'rgba(14, 9, 18, 0.5)';
        ctx.fillRect(cx - 14, y + 140, 28, 3);
        ctx.drawImage(frame, Math.round(cx - 22), y + 143 - frame.height * 2, frame.width * 2, frame.height * 2);
        NT.Fonts.small.draw(ctx, h.def.name, cx, y + 150, { color: K.gold, align: 'center' });
        NT.Fonts.small.drawWrapped(ctx, h.def.blurb, cx - 44, y + 163, 88, { color: K.text, lineHeight: 10 });
      });
    }

    art_controls(ctx, x, y) {
      const kb = this.game.keybinds;
      const key = (a) => NT.Keybinds.label(kb.get(a)[0]);
      const both = (a) => kb.get(a).filter(Boolean).map(NT.Keybinds.label).join(' / ') || '-';
      const rows = [
        [key('moveLeft') + ' / ' + key('moveRight'), 'move'],
        [key('moveDown'), 'down'],
        [key('jump'), 'jump'],
        [both('attack'), 'attack (m1)'],
        [both('beam'), 'mage beam'],
        [both('block'), 'block'],
        [key('dash'), 'dash'],
        [['move1', 'move2', 'move3'].map(key).join(' / '), 'moves'],
        [key('interact'), 'use / pick up'],
        [key('inventory'), 'inventory'],
        [key('skills'), 'skill tree'],
        [key('pause'), 'pause'],
      ];
      const font = NT.Fonts.small;
      const ox = x + 276, oy = y + 46;
      NT.UITheme.frame(ctx, ox - 6, oy - 6, 158, rows.length * 13 + 10, K.panelDark);
      rows.forEach(([k, label], i) => {
        const ly = oy + i * 13;
        const w = font.measure(k) + 8;
        NT.UITheme.frame(ctx, ox, ly, w, 11, K.paper, { light: K.paperLight, shade: K.paperShade });
        font.draw(ctx, k, ox + 4, ly + 2, { color: K.ink });
        font.draw(ctx, label, ox + 146, ly + 2, { color: K.text, align: 'right' });
      });
    }

    art_plan(ctx, x, y) {
      const items = [
        [true, 'make a main menu'],
        [true, 'make the menu funny'],
        [true, 'make a training facility'],
        [true, 'break out of it'],
        [true, 'walk down a long hallway'],
        [true, 'fall on koa'],
        [true, 'get sent somewhere awful'],
        [false, 'make the rest of the game'],
        [false, 'close every blackrift'],
        [false, 'become mildly famous'],
      ];
      const ox = x + 286, oy = y + 56;
      NT.UITheme.frame(ctx, ox - 6, oy - 8, 150, items.length * 16 + 12, '#efe3c2', { light: '#fbf3dc', shade: '#cdb98e' });
      items.forEach(([done, text], i) => {
        const ly = oy + i * 16;
        NT.UITheme.frame(ctx, ox, ly, 9, 9, '#fbf3dc');
        if (done) {
          ctx.fillStyle = '#4b8946';
          ctx.fillRect(ox + 2, ly + 4, 2, 2);
          ctx.fillRect(ox + 4, ly + 5, 1, 2);
          ctx.fillRect(ox + 5, ly + 3, 1, 3);
          ctx.fillRect(ox + 6, ly + 2, 1, 2);
        }
        NT.Fonts.small.draw(ctx, text, ox + 14, ly + 1, { color: done ? '#7a6a5a' : '#3d2a20' });
        if (done) {
          ctx.fillStyle = '#7a6a5a';
          ctx.fillRect(ox + 13, ly + 4, NT.Fonts.small.measure(text) + 2, 1);
        }
      });
    }
  }

  NT.HelpScreen = HelpScreen;
})(window.NT);
