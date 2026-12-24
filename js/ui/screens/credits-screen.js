/*
 * Credits: an auto-scrolling roll. Edit CREDITS to add people - each entry is
 * a { type, text } object, nothing else to touch.
 *   type: 'title' | 'heading' | 'name' | 'note' | 'gap'
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const K = NT.UITheme.COLORS;
  const { clamp } = NT.Utils;

  const CREDITS = [
    { type: 'gap' },
    { type: 'title', text: 'niche tactics' },
    { type: 'note', text: 'a game that will exist eventually' },
    { type: 'gap' },
    { type: 'heading', text: 'created by' },
    { type: 'name', text: 'the developer' },
    { type: 'note', text: '(name pending, like the rest of the game)' },
    { type: 'heading', text: 'game design' },
    { type: 'name', text: 'a person with a dream' },
    { type: 'name', text: 'and no plan' },
    { type: 'heading', text: 'lead pixel placer' },
    { type: 'name', text: 'also them' },
    { type: 'heading', text: 'music' },
    // Add composer / license attribution for the tracks here if required.
    { type: 'name', text: '"main theme"' },
    { type: 'name', text: '"funktastic"' },
    { type: 'name', text: '"get a groove-on"' },
    { type: 'name', text: '"jazz-like"' },
    { type: 'name', text: '"class select"' },
    { type: 'heading', text: 'sound effects' },
    { type: 'name', text: '"bwap" and "bwapmultiple"' },
    { type: 'note', text: 'everything else is synthesized live by your browser' },
    { type: 'heading', text: 'special guest star' },
    { type: 'name', text: 'gary (placeholder)' },
    { type: 'note', text: 'the guy under the menu' },
    { type: 'heading', text: 'background actors' },
    { type: 'name', text: 'the bartender (also named bartender)' },
    { type: 'name', text: 'the man in the desert (still walking)' },
    { type: 'name', text: 'the runner (still running)' },
    { type: 'name', text: 'the elk (not technically alive)' },
    { type: 'name', text: 'a goose (uncredited, honked anyway)' },
    { type: 'heading', text: 'blackrift consultant' },
    { type: 'name', text: 'none. they\'re dangerous.' },
    { type: 'heading', text: 'quality assurance' },
    { type: 'name', text: 'we pressed play once' },
    { type: 'name', text: 'it told us to leave' },
    { type: 'heading', text: 'catering' },
    { type: 'name', text: 'one sarsaparilla (spilled)' },
    { type: 'heading', text: 'special thanks' },
    { type: 'name', text: 'you, for reading the credits' },
    { type: 'note', text: '(nobody reads the credits)' },
    { type: 'gap' },
    { type: 'note', text: 'no npcs were harmed in the making of this menu.' },
    { type: 'note', text: 'the desert guy is fine. probably.' },
    { type: 'gap' },
    { type: 'gap' },
    { type: 'title', text: 'thanks for playing' },
    { type: 'note', text: '(nothing)' },
    { type: 'gap' },
    { type: 'gap' },
  ];

  const SPACING = { title: 28, heading: 22, name: 12, note: 12, gap: 18 };

  class CreditsScreen extends NT.PanelScreen {
    constructor(game) {
      super(game, { w: 400, h: 256, title: 'credits' });
      // start with the title already in view
      this.scroll = this.ph - 60 - 34;
      this.speed = 16;
      this.boost = 0;
      this.backButton = this.add(new UI.SmallButton({ label: 'back', onClick: () => this.back() }));
      this.backButton.sound = 'back';
      this.height = CREDITS.reduce((h, e) => h + SPACING[e.type] + (e.type === 'heading' ? 4 : 0), 0);
    }

    wheel(d) {
      this.scroll += d * 14;
      return true;
    }

    key(code) {
      if (code === 'ArrowDown' || code === 'KeyS') { this.boost = 0.25; this.scroll += 10; return true; }
      if (code === 'ArrowUp' || code === 'KeyW') { this.scroll -= 14; return true; }
      return super.key(code);
    }

    update(dt) {
      super.update(dt);
      const held = this.game.input.pointer.down && !this.captured;
      this.boost = Math.max(0, this.boost - dt);
      this.scroll += dt * this.speed * (held || this.boost > 0 ? 5 : 1);
      const viewH = this.ph - 60;
      if (this.scroll > this.height) this.scroll = -viewH + 10;
      if (this.scroll < -viewH) this.scroll = -viewH;
    }

    layout() {
      super.layout();
      this.backButton.x = this.px + 18;
      this.backButton.y = this.py + this.ph - 27;
    }

    renderContent(ctx) {
      const x = this.px, y = this.py;
      const top = y + 18, viewH = this.ph - 60;
      NT.UITheme.divider(ctx, x + 14, y + this.ph - 34, this.pw - 28);
      NT.Fonts.small.draw(ctx, 'hold click or scroll to speed up', x + this.pw - 18, y + this.ph - 23, { color: K.textFaint, align: 'right' });
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 8, top, this.pw - 16, viewH);
      ctx.clip();
      let cy = top + viewH - Math.round(this.scroll);
      const cx = x + this.pw / 2;
      for (const e of CREDITS) {
        const h = SPACING[e.type];
        if (cy > top - 30 && cy < top + viewH + 10 && e.text) {
          if (e.type === 'title') NT.Fonts.large.draw(ctx, e.text, cx, cy, { color: K.paper, outline: K.ink, align: 'center' });
          else if (e.type === 'heading') NT.Fonts.small.draw(ctx, e.text, cx, cy + 4, { color: K.gold, align: 'center' });
          else if (e.type === 'name') NT.Fonts.small.draw(ctx, e.text, cx, cy, { color: K.text, align: 'center' });
          else NT.Fonts.small.draw(ctx, e.text, cx, cy, { color: K.textDim, align: 'center' });
        }
        cy += h + (e.type === 'heading' ? 4 : 0);
      }
      ctx.restore();
      // soft fade at the top and bottom edges of the roll (dithered)
      NT.Transitions.ditherFade(ctx, 0.75, K.panel, x + 8, top, this.pw - 16, 4);
      NT.Transitions.ditherFade(ctx, 0.4, K.panel, x + 8, top + 4, this.pw - 16, 4);
      NT.Transitions.ditherFade(ctx, 0.4, K.panel, x + 8, top + viewH - 8, this.pw - 16, 4);
      NT.Transitions.ditherFade(ctx, 0.75, K.panel, x + 8, top + viewH - 4, this.pw - 16, 4);
      // scrollbar
      const p = clamp((this.scroll + viewH) / (this.height + viewH), 0, 1);
      ctx.fillStyle = K.panelDark;
      ctx.fillRect(x + this.pw - 12, top, 3, viewH);
      ctx.fillStyle = K.goldShade;
      ctx.fillRect(x + this.pw - 12, top + Math.round(p * (viewH - 16)), 3, 16);
    }
  }

  NT.CreditsScreen = CreditsScreen;
})(window.NT);
