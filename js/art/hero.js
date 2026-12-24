/*
 * The player character. Built with the same character system as everyone in
 * the background scenes (js/art/characters.js), so it shares their body,
 * proportions, shading and animations - but it's plain white, with eyes and
 * no nose or mouth.
 *
 * HeroSprite - the character for a body (male/female + hair color).
 * HeroPuppet - animates it: idle/cheer/wave/jump poses, blinking, hops.
 */
(function (NT) {
  'use strict';

  const { Utils } = NT;

  const HAIR_COLORS = [
    { id: 'black', label: 'black', hex: '#2c2329' },
    { id: 'brown', label: 'brown', hex: '#6b4128' },
    { id: 'blonde', label: 'blonde', hex: '#e2b85a' },
    { id: 'ginger', label: 'ginger', hex: '#c8602c' },
    { id: 'red', label: 'red', hex: '#c0303c' },
    { id: 'pink', label: 'pink', hex: '#ec88b4' },
    { id: 'purple', label: 'purple', hex: '#8a5ac8' },
    { id: 'blue', label: 'blue', hex: '#4a7ad8' },
    { id: 'green', label: 'green', hex: '#4caf6a' },
    { id: 'silver', label: 'silver', hex: '#b8bcc8' },
  ];

  const WHITE = '#ffffff';

  /** Character appearance: all white, eyes only; female = slimmer, a little hip flare, lashes and hair. (mask: the sun mask, on; blanket: the frostlands' blanket, round you; coat: the winter coat from its cave, hood up) */
  function appearance(gender, hairColor, mask, blanket, coat) {
    const female = gender === 'female';
    const app = {
      build: female ? 'slender' : 'normal',
      skin: WHITE,
      top: WHITE,
      top2: WHITE,
      topStyle: female ? 'tunic' : 'shirt',
      bottom: WHITE,
      shoes: WHITE,
      hair: hairColor || HAIR_COLORS[1].hex,
      hairStyle: female ? 'long' : 'none',
      plain: true,
      lashes: female,
      mask: mask || null,
      blanket: !!blanket && !coat,
    };
    if (coat) Object.assign(app, NT.Items.get('winterCoat').look);
    return app;
  }

  class HeroSprite {
    constructor({ gender = 'male', hairColor = null, mask = null, blanket = false, coat = false } = {}) {
      this.gender = null;
      this.hairColor = null;
      this.mask = null;
      this.blanket = !!blanket;
      this.coat = !!coat;
      this.set(gender, hairColor, mask);
    }

    set(gender, hairColor, mask = this.mask) {
      const hair = gender === 'female' ? hairColor || HAIR_COLORS[1].hex : null;
      if (gender === this.gender && hair === this.hairColor && mask === this.mask && this.character) return;
      this.gender = gender;
      this.hairColor = hair;
      this.mask = mask;
      this.character = NT.Characters.create(appearance(gender, hair, mask, this.blanket, this.coat));
      this._portrait = null;
    }

    frame(anim = 'idle', index = 0, facing = 1, blink = false) {
      return this.character.frame(anim, index, facing, blink);
    }

    /** Head-and-shoulders close-up for save slot cards (34x34). */
    portrait() {
      if (!this._portrait) {
        const c = NT.Sprite.canvas(34, 34);
        NT.Sprite.context(c).drawImage(this.frame('idle', 0, 1), 3, 9, 16, 16, 1, 1, 32, 32);
        this._portrait = c;
      }
      return this._portrait;
    }
  }

  class HeroPuppet {
    constructor(sprite) {
      this.sprite = sprite;
      this.anim = 'idle';
      this.animTime = Math.random() * 3;
      this.hold = -1;
      this.revert = 0;
      this.facing = 1;
      this.blink = 0;
      this.blinkTimer = Utils.rand(1.5, 3.5);
      this.eyesShut = 0;
      this.hopTime = 0;
    }

    /** Play an animation; `hold` freezes one frame, `duration` returns to idle after. */
    play(anim, { hold = -1, duration = 0 } = {}) {
      if (anim !== this.anim) this.animTime = 0;
      this.anim = anim;
      this.hold = hold;
      this.revert = duration;
    }

    hop() {
      this.hopTime = 0.36;
    }

    update(dt) {
      this.animTime += dt;
      if (this.revert > 0) {
        this.revert -= dt;
        if (this.revert <= 0) this.play('idle');
      }
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blink = 0.13;
        this.blinkTimer = Utils.rand(2.2, 5);
      }
      this.blink = Math.max(0, this.blink - dt);
      this.eyesShut = Math.max(0, this.eyesShut - dt);
      this.hopTime = Math.max(0, this.hopTime - dt);
    }

    frame() {
      const a = NT.Characters.ANIMS[this.anim] || NT.Characters.ANIMS.idle;
      const index = this.hold >= 0 ? this.hold : Math.floor(this.animTime * a.fps) % a.frames;
      return this.sprite.frame(this.anim, index, this.facing, this.blink > 0 || this.eyesShut > 0);
    }

    /** Draw with feet at (x, y), optionally pixel-scaled. */
    draw(ctx, x, y, scale = 1) {
      const f = this.frame();
      const W = NT.Characters.CELL_W, H = NT.Characters.CELL_H;
      const ax = this.facing > 0 ? 11 : W - 1 - 11;
      const t = this.hopTime > 0 ? 1 - this.hopTime / 0.36 : 0;
      const lift = this.hopTime > 0 ? Math.round(Math.sin(t * Math.PI) * 3) * scale : 0;
      ctx.drawImage(f, Math.round(x - ax * scale), Math.round(y - (H - 1) * scale - lift), W * scale, H * scale);
    }
  }

  NT.HeroSprite = HeroSprite;
  NT.HeroPuppet = HeroPuppet;
  NT.HAIR_COLORS = HAIR_COLORS;
})(window.NT);
