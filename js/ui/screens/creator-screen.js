/*
 * Character creation: step 1 picks a body (male: no hair; female: hair, with
 * a hair color), step 2 picks a name. Names go through NT.NameFilter; people
 * who try to sneak something nasty past it get roasted.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const T = NT.UITheme;
  const K = T.COLORS;
  const { pick, rand } = NT.Utils;

  const RANDOM_NAMES = [
    'dave', 'the chosen one', 'sir pixel', 'nameless', 'gerald', 'player one', 'big steve', 'lil kevin',
    'beans', 'noodle', 'captain ok', 'a person', 'two eyes', 'blank slate', 'mystery guy', 'barb', 'doug',
  ];

  const BODY_TEXT = {
    none: 'two options. no pressure. (some pressure.)',
    male: 'no hair. the wind will never touch you. extremely aerodynamic.',
    female: 'congratulations! you are lucky and privileged to have hair.',
  };

  class CreatorScreen extends NT.PanelScreen {
    constructor(game, { slotNumber = 1, onCancel, onCreate }) {
      super(game, { w: 480, h: 286, title: 'new character' });
      this.slotNumber = slotNumber;
      this.onCancel = onCancel;
      this.onCreate = onCreate;
      this.gender = null;
      this.hairColor = NT.HAIR_COLORS[1].hex;
      this.sprite = new NT.HeroSprite({ gender: 'male' });
      this.puppet = new NT.HeroPuppet(this.sprite);
      this.fx = new NT.ParticleSystem(160);
      this.attempts = 0;
      this.message = null;
      this.slide = 0;
      this.shine = 0;
      this.backdrop = this.makeBackdrop();

      this.maleButton = this.add(new UI.ChoiceButton({ label: 'male', onClick: () => this.pickGender('male') }));
      this.femaleButton = this.add(new UI.ChoiceButton({ label: 'female', onClick: () => this.pickGender('female') }));
      this.swatches = NT.HAIR_COLORS.map((c) => this.add(new UI.Swatch({ color: c.hex, label: c.label, onClick: () => this.pickHair(c.hex) })));
      this.field = this.add(new UI.TextField({
        w: 270,
        maxLength: NT.NameFilter.maxLength,
        placeholder: 'type a name...',
        allow: (ch) => NT.NameFilter.isAllowedChar(ch),
        onSubmit: () => this.submit(),
      }));
      this.randomButton = this.add(new UI.SmallButton({ label: 'random name', onClick: () => this.randomName() }));
      this.backButton = this.add(new UI.SmallButton({ label: 'back', onClick: () => this.back() }));
      this.backButton.sound = 'back';
      this.nextButton = this.add(new UI.SmallButton({ label: 'next \u25b6', onClick: () => this.next() }));
      this.createButton = this.add(new UI.SmallButton({ label: 'create \u25b6', onClick: () => this.submit() }));
      this.createButton.sound = 'confirm';
      this.showStep('body');
    }

    makeBackdrop() {
      const w = 148, h = 212;
      const buf = new NT.PixelBuffer(w, h);
      const C = NT.Color.toInt;
      buf.gradientV(0, 0, w, h - 34, ['#110d18', '#1c1626', '#2a2136'].map(C));
      // spotlight from above
      for (let y = 0; y < h - 34; y++) {
        const half = 14 + y * 0.32;
        for (let x = 0; x < w; x++) {
          const d = Math.abs(x + 0.5 - w / 2) / half;
          if (d < 1 && NT.PixelBuffer.bayer(x, y) < (1 - d) * 0.55) buf.set(x, y, C(d < 0.6 ? '#3c3150' : '#30283f'));
        }
      }
      buf.rect(0, h - 34, w, 34, C('#241d2e'));
      buf.hline(0, w - 1, h - 34, C('#3a3048'));
      buf.ellipse(w / 2, h - 22, 34, 6, C('#3a3048'));
      buf.ellipse(w / 2, h - 22, 22, 4, C('#4a3e5a'));
      return buf.toCanvas();
    }

    // --- steps ---------------------------------------------------------------------

    showStep(step) {
      this.step = step;
      this.slide = step === 'name' ? 14 : -14;
      const body = step === 'body';
      this.maleButton.visible = this.femaleButton.visible = this.nextButton.visible = body;
      for (const s of this.swatches) s.visible = body && this.gender === 'female';
      this.field.visible = this.randomButton.visible = this.createButton.visible = !body;
      this.nextButton.enabled = !!this.gender;
      this.focused = body ? (this.gender === 'female' ? this.femaleButton : this.maleButton) : this.field;
      this.keyboardMode = !body;
      this.message = null;
    }

    pickGender(gender) {
      const changed = gender !== this.gender;
      this.gender = gender;
      this.maleButton.selected = gender === 'male';
      this.femaleButton.selected = gender === 'female';
      this.sprite.set(gender, this.hairColor);
      this.nextButton.enabled = true;
      for (const s of this.swatches) {
        s.visible = gender === 'female';
        s.selected = s.color === this.hairColor;
      }
      this.message = null;
      if (!changed) return;
      this.puppet.hop();
      if (gender === 'female') {
        UI.sfx('sparkle');
        this.puppet.play('cheer', { duration: 1.2 });
        this.burst(['#ffcc4d', '#fff0b0', this.hairColor]);
      } else {
        UI.sfx('pop');
        this.puppet.play('wave', { duration: 1.2 });
        this.shine = 0.8;
      }
    }

    pickHair(hex) {
      this.hairColor = hex;
      this.sprite.set('female', hex);
      for (const s of this.swatches) s.selected = s.color === hex;
      this.puppet.hop();
      this.burst([hex, '#fff0b0']);
    }

    next() {
      if (!this.gender) {
        UI.sfx('error');
        this.message = { kind: 'info', text: 'pick one first. we can wait. (we can\'t.)' };
        return;
      }
      this.showStep('name');
    }

    randomName() {
      let name = pick(RANDOM_NAMES);
      if (name === this.field.value) name = pick(RANDOM_NAMES);
      this.field.set(name);
      this.message = null;
      this.puppet.hop();
    }

    submit() {
      if (this.step !== 'name' || this.closing) return;
      const result = NT.NameFilter.check(this.field.value);
      if (result.ok) {
        UI.sfx('bind');
        this.onCreate({ name: result.name, gender: this.gender, hairColor: this.gender === 'female' ? this.hairColor : null });
        return;
      }
      this.field.bump();
      UI.sfx('error');
      if (result.reason === 'empty') {
        this.message = { kind: 'info', text: 'your character needs a name. even "bob" works.' };
        return;
      }
      if (result.reason !== 'blocked') {
        this.message = { kind: 'info', text: 'letters, numbers and spaces only. ' + NT.NameFilter.maxLength + ' characters max.' };
        return;
      }
      this.attempts++;
      this.message = { kind: 'insult', text: NT.NameFilter.insult(this.attempts) };
      this.puppet.eyesShut = 2.4; // even your character can't look at you right now
      this.game.camera.shake(0.25);
      this.field.set(this.attempts >= 5 ? 'try harder' : '');
    }

    back() {
      if (this.closing) return;
      if (this.step === 'name') {
        UI.sfx('back');
        this.showStep('body');
        return;
      }
      UI.sfx('close');
      this.onCancel();
    }

    burst(colors) {
      const head = this.previewHead();
      for (let i = 0; i < 26; i++) {
        this.fx.spawn({
          x: head.x + rand(-22, 22), y: head.y + rand(-18, 10), vx: rand(-45, 45), vy: rand(-70, -10), ay: 140,
          life: rand(0.5, 0.95), color: pick(colors), size: 2, force: true,
        });
      }
    }

    // --- preview -----------------------------------------------------------------------

    previewBox() {
      return { x: this.px + 16, y: this.py + 28, w: 150, h: 214 };
    }

    previewFeet() {
      const b = this.previewBox();
      return { x: b.x + b.w / 2, y: b.y + b.h - 23 };
    }

    /** Preview is drawn at 4x, same character as the background people. */
    previewHead() {
      const f = this.previewFeet();
      return { x: f.x + 4 * this.puppet.facing, y: f.y - 104 };
    }

    overPreview(x, y) {
      const b = this.previewBox();
      return x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;
    }

    // --- input -----------------------------------------------------------------------

    pointerDown(x, y) {
      if (this.interactive && this.overPreview(x, y)) {
        this.puppet.hop();
        this.puppet.play('wave', { duration: 1.4 });
        UI.sfx('boop');
        this.message = { kind: 'info', text: '(it would say hi, but it has no mouth.)' };
        return true;
      }
      return super.pointerDown(x, y);
    }

    key(code) {
      if (!this.interactive) return true;
      if (this.step === 'name') {
        if (code === 'Backspace') {
          this.field.backspace();
          return true;
        }
        if (code === 'Delete') {
          this.field.set('');
          return true;
        }
        if (code === 'Enter' || code === 'NumpadEnter') {
          const f = this.focused;
          if (this.keyboardMode && f && f !== this.field && f.visible) f.activate();
          else this.submit();
          return true;
        }
        if (code === 'Escape' || code === 'Tab' || code.indexOf('Arrow') === 0) return super.key(code);
        return true; // printable keys arrive through text()
      }
      return super.key(code);
    }

    text(chars) {
      if (this.step !== 'name' || !this.interactive) return;
      if (this.message && this.message.kind === 'info') this.message = null;
      this.field.insert(chars);
    }

    // --- loop ------------------------------------------------------------------------

    update(dt) {
      super.update(dt);
      this.puppet.update(dt);
      this.fx.update(dt);
      this.slide += (0 - this.slide) * Math.min(1, dt * 14);
      this.shine = Math.max(0, this.shine - dt);
      // faces your cursor - or turns its back on you after a bad name
      const p = this.game.input.pointer;
      const fx = this.previewFeet().x;
      if (p.inside && Math.abs(p.x - fx) > 10) {
        const toward = p.x > fx ? 1 : -1;
        this.puppet.facing = this.puppet.eyesShut > 0 ? -toward : toward;
      }
    }

    layout() {
      super.layout();
      const x = this.px, y = this.py;
      const rx = x + 184 + Math.round(this.slide);
      this.maleButton.x = rx;
      this.femaleButton.x = rx + 142;
      this.maleButton.y = this.femaleButton.y = y + 62;
      this.swatches.forEach((s, i) => {
        s.x = rx + (i % 5) * 30;
        s.y = y + 156 + Math.floor(i / 5) * 24;
      });
      this.field.x = rx;
      this.field.y = y + 64;
      this.randomButton.x = rx;
      this.randomButton.y = y + 98;
      this.backButton.x = x + 18;
      this.backButton.y = y + this.ph - 27;
      this.nextButton.x = x + this.pw - 18 - this.nextButton.w;
      this.createButton.x = x + this.pw - 18 - this.createButton.w;
      this.nextButton.y = this.createButton.y = y + this.ph - 27;
    }

    renderPreview(ctx) {
      const b = this.previewBox();
      T.frame(ctx, b.x, b.y, b.w, b.h, '#1a1422');
      ctx.drawImage(this.backdrop, b.x + 1, b.y + 1);
      const f = this.previewFeet();
      this.puppet.draw(ctx, f.x, f.y, 4);
      if (this.shine > 0 && this.gender === 'male') {
        // a glint on that aerodynamic head
        const gx = f.x - 8 * this.puppet.facing, gy = f.y - 126;
        const s = Math.round(this.shine * 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gx - 1, gy - s, 2, 2 + s * 2);
        ctx.fillRect(gx - 2 - s, gy, 4 + s * 2, 2);
      }
      if (this.step === 'name' && this.field.value) {
        NT.Fonts.small.draw(ctx, this.field.value, f.x, f.y + 6, { color: K.gold, align: 'center' });
      }
    }

    renderContent(ctx) {
      const x = this.px, y = this.py;
      const rx = x + 184 + Math.round(this.slide);
      const font = NT.Fonts.small;
      const big = NT.Fonts.large;
      T.divider(ctx, x + 14, y + this.ph - 34, this.pw - 28);
      this.renderPreview(ctx);
      font.draw(ctx, 'slot #' + this.slotNumber + '  \u2022  step ' + (this.step === 'body' ? 1 : 2) + ' of 2', rx, y + 22, { color: K.textFaint });
      let messageY;
      if (this.step === 'body') {
        big.draw(ctx, 'pick a body', rx, y + 34, { color: K.gold, shadow: K.ink, shadowX: 0, shadowY: 2 });
        font.drawWrapped(ctx, BODY_TEXT[this.gender || 'none'], rx, y + 98, 270, {
          color: this.gender === 'female' ? K.gold : K.text, lineHeight: 11,
        });
        if (this.gender === 'female') font.draw(ctx, 'pick a hair color:', rx, y + 140, { color: K.textDim });
        if (this.gender === 'male') font.draw(ctx, 'hair color: not applicable.', rx, y + 140, { color: K.textFaint });
        messageY = y + 206;
      } else {
        big.draw(ctx, 'name yourself', rx, y + 34, { color: K.gold, shadow: K.ink, shadowX: 0, shadowY: 2 });
        font.draw(ctx, this.field.value.length + '/' + this.field.maxLength, rx + this.field.w, y + 102, { color: K.textFaint, align: 'right' });
        font.drawWrapped(ctx, 'letters, numbers and spaces. keep it clean. we check.', rx, y + 124, 270, { color: K.textDim, lineHeight: 11 });
        messageY = y + 150;
      }
      if (this.message) {
        if (this.message.kind === 'insult') {
          font.draw(ctx, 'the game would like a word:', rx, messageY, { color: K.danger });
          font.drawWrapped(ctx, this.message.text, rx, messageY + 12, 270, { color: '#ff9a8a', lineHeight: 11 });
        } else {
          font.drawWrapped(ctx, this.message.text, rx, messageY, 270, { color: K.gold, lineHeight: 11 });
        }
      }
      this.fx.render(ctx, 0, 0, 0);
    }
  }

  NT.CreatorScreen = CreatorScreen;
})(window.NT);
