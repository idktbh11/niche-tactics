/*
 * Class select art. Drawn on the hi-res pass (like the title logo), so the
 * cards and the "choose your class" title can sway smoothly and stay sharp.
 *
 * ClassArt   - loads the card images and the title (drawn stand-ins if a
 *              file is missing) and keeps a mip chain of each, so a shrunken
 *              card never shimmers.
 * ClassCard  - one card: position, sway, slam-in, hover lift, glow, flash and
 *              the class name above it.
 * ClassTitle - "choose your class", swinging like a hanging sign.
 */
(function (NT) {
  'use strict';

  const { clamp, approach, TAU } = NT.Utils;
  const K = NT.UITheme.COLORS;
  const CFG = NT.Config.classSelect;

  const SWAY_DEGREES = 2.2;
  const SWAY_PERIOD = 3.6;
  const LABEL_H = 30;
  const LABEL_GAP = 4;

  /** An image plus halving downscales of it (largest first). */
  class Art {
    constructor(img, pixelated) {
      this.pixelated = pixelated;
      this.width = img.naturalWidth || img.width;
      this.height = img.naturalHeight || img.height;
      this.levels = [img];
      let src = img, w = this.width, h = this.height;
      while (!pixelated && w > 64) {
        w = Math.ceil(w / 2);
        h = Math.ceil(h / 2);
        const c = NT.Sprite.canvas(w, h);
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(src, 0, 0, w, h);
        this.levels.push(c);
        src = c;
      }
    }

    /** The smallest level that is still at least `w` pixels wide. */
    level(w) {
      for (let i = this.levels.length - 1; i >= 0; i--) if (this.levels[i].width >= w) return this.levels[i];
      return this.levels[0];
    }

    draw(ctx, x, y, w, h) {
      ctx.imageSmoothingEnabled = !this.pixelated;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.level(w), x, y, w, h);
    }
  }

  function fallbackCard(def) {
    const w = CFG.cardWidth, h = CFG.cardHeight;
    const c = NT.Sprite.canvas(w, h);
    const ctx = NT.Sprite.context(c);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(4, 4, w - 8, 2);
    ctx.fillRect(4, h - 6, w - 8, 2);
    ctx.fillRect(4, 4, 2, h - 8);
    ctx.fillRect(w - 6, 4, 2, h - 8);
    NT.Fonts.large.draw(ctx, '?', w / 2, h / 2 - 20, { color: def.light, align: 'center' });
    NT.Fonts.small.draw(ctx, '(card art missing)', w / 2, h / 2 + 8, { color: K.textDim, align: 'center' });
    return c;
  }

  function fallbackTitle() {
    const c = NT.Sprite.canvas(CFG.titleWidth, 104);
    const ctx = NT.Sprite.context(c);
    NT.Fonts.large.draw(ctx, 'choose your\nclass', CFG.titleWidth / 2, 30, { color: '#ffffff', align: 'center', lineHeight: 24 });
    return c;
  }

  function glow(color) {
    const c = NT.Sprite.canvas(64, 64);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, NT.Color.rgba(color, 0.75));
    g.addColorStop(0.45, NT.Color.rgba(color, 0.3));
    g.addColorStop(1, NT.Color.rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return c;
  }

  /** "niche" over the class name, in pixel text (drawn scaled with the card). */
  function makeLabel(def) {
    const small = NT.Fonts.small, big = NT.Fonts.large;
    const w = Math.max(small.measure('niche'), big.measure(def.short)) + 4;
    const c = NT.Sprite.canvas(w, LABEL_H);
    const ctx = NT.Sprite.context(c);
    small.draw(ctx, 'niche', w / 2, 1, { color: K.textDim, align: 'center' });
    big.draw(ctx, def.short, w / 2, 10, { color: def.light, shadow: def.color, shadowX: 0, shadowY: 2, align: 'center' });
    return c;
  }

  // ---------------------------------------------------------------------------

  class ClassArt {
    constructor(images) {
      this.ready = false;
      this.title = null;
      this.cards = new Map();
      this.glows = new Map();
      const missing = [];
      const jobs = [
        NT.Sprite.load(images.classTitle).then((img) => {
          if (!img) missing.push(images.classTitle);
          this.title = img ? new Art(img, false) : new Art(fallbackTitle(), true);
        }),
      ];
      for (const def of NT.Classes.list) {
        const src = images.classCards[def.id];
        jobs.push(NT.Sprite.load(src).then((img) => {
          if (!img) missing.push(src);
          const art = img ? new Art(img, false) : new Art(fallbackCard(def), true);
          art.white = NT.Sprite.silhouette(art.level(200), '#ffffff');
          this.cards.set(def.id, art);
        }));
        this.glows.set(def.id, glow(def.color));
      }
      Promise.all(jobs).then(() => {
        this.ready = true;
        if (missing.length) console.warn('[niche tactics] missing class art (using stand-ins): ' + missing.join(', '));
      });
    }

    card(id) {
      return this.cards.get(id) || null;
    }

    glow(id) {
      return this.glows.get(id);
    }
  }

  // ---------------------------------------------------------------------------

  class ClassCard {
    constructor(def, art, index) {
      this.def = def;
      this.art = art;
      this.index = index;
      this.x = 0; // center, internal pixels
      this.y = 0;
      this.homeX = 0;
      this.homeY = 0;
      this.scale = 1;
      this.alpha = 0;
      this.spin = 0; // extra rotation (radians) on top of the sway
      this.sway = 1; // sway strength
      this.lift = 0; // hover / focus raise, 0..1
      this.glow = 0;
      this.flash = 0;
      this.labelAlpha = 1;
      this.visible = false;
      this.hover = false;
      this.focus = false;
      this.selected = false;
      this.time = 0;
      this.label = makeLabel(def);
    }

    get zoom() {
      return this.scale * (1 + 0.05 * this.lift);
    }

    angle() {
      const a = Math.sin((this.time * TAU) / SWAY_PERIOD + this.index * 0.9) * SWAY_DEGREES * this.sway;
      return this.spin + (a * Math.PI) / 180;
    }

    /** Where the card is drawn: its spot plus the hover lift and a slow bob. */
    center() {
      const bob = Math.sin((this.time * TAU) / 2.9 + this.index * 1.7) * 1.2 * this.sway;
      return { x: this.x, y: this.y + bob - 5 * this.lift };
    }

    /** Hit test (the card and its name; the small sway is ignored). */
    contains(px, py) {
      if (!this.visible || this.alpha < 0.5) return false;
      const c = this.center(), z = this.zoom;
      const w = CFG.cardWidth * z, h = CFG.cardHeight * z;
      return Math.abs(px - c.x) <= w / 2 && py <= c.y + h / 2 && py >= c.y - h / 2 - (LABEL_H + LABEL_GAP) * z;
    }

    update(dt) {
      this.time += dt;
      const lit = this.hover || this.focus;
      this.lift = approach(this.lift, lit ? 1 : 0, dt * 7);
      this.glow = approach(this.glow, lit || this.selected ? 1 : 0, dt * 4);
      this.flash = Math.max(0, this.flash - dt * 3);
    }

    draw(ctx, view, ox = 0, oy = 0) {
      const art = this.art.card(this.def.id);
      if (!this.visible || !art || this.alpha <= 0.002) return;
      const s = view.scale, z = this.zoom, c = this.center();
      const w = CFG.cardWidth * z * s, h = CFG.cardHeight * z * s;
      const a = clamp(this.alpha, 0, 1);
      ctx.save();
      ctx.translate(view.x + (c.x + ox) * s, view.y + (c.y + oy) * s);
      ctx.rotate(this.angle());
      if (this.glow > 0.01) {
        ctx.globalAlpha = a * this.glow * 0.8;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.art.glow(this.def.id), -w * 0.85, -h * 0.75, w * 1.7, h * 1.5);
      }
      ctx.globalAlpha = a;
      art.draw(ctx, -w / 2, -h / 2, w, h);
      if (this.flash > 0) {
        ctx.globalAlpha = a * Math.min(1, this.flash);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(art.white, -w / 2, -h / 2, w, h);
      }
      if (this.labelAlpha > 0) {
        const k = z * s; // screen pixels per label pixel
        const lw = this.label.width * k, lh = this.label.height * k;
        ctx.globalAlpha = a * clamp(this.labelAlpha, 0, 1);
        ctx.imageSmoothingEnabled = k < 1.5;
        ctx.drawImage(this.label, -lw / 2, -h / 2 - LABEL_GAP * k - lh, lw, lh);
      }
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------

  class ClassTitle {
    constructor(art) {
      this.art = art;
      this.x = NT.Config.width / 2;
      this.y = CFG.titleCenterY;
      this.scale = 1;
      this.alpha = 0;
      this.spin = 0;
      this.visible = false;
      this.time = 0;
    }

    get height() {
      const t = this.art.title;
      return t ? (CFG.titleWidth * t.height) / t.width : 0;
    }

    angle() {
      return this.spin + (Math.sin((this.time * TAU) / 4.8) * 3 * Math.PI) / 180;
    }

    update(dt) {
      this.time += dt;
    }

    draw(ctx, view, ox = 0, oy = 0) {
      const art = this.art.title;
      if (!this.visible || !art || this.alpha <= 0.002) return;
      const s = view.scale, h = this.height;
      const pivotY = this.y - h * 1.2; // above the title, like the main logo
      const w = CFG.titleWidth * this.scale * s, hh = h * this.scale * s;
      ctx.save();
      ctx.globalAlpha = clamp(this.alpha, 0, 1);
      ctx.translate(view.x + (this.x + ox) * s, view.y + (pivotY + oy) * s);
      ctx.rotate(this.angle());
      ctx.translate(0, (this.y - pivotY) * s);
      art.draw(ctx, -w / 2, -hh / 2, w, hh);
      ctx.restore();
    }
  }

  NT.ClassArt = ClassArt;
  NT.ClassCard = ClassCard;
  NT.ClassTitle = ClassTitle;
})(window.NT);
