/*
 * Inventory: your character (live preview, in their gear), the three
 * equipment slots (weapon, headwear, outfit), the bag, and your stats.
 * Click a bag item to equip it (it swaps with what you had on); click an
 * equipped item to take it off.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const T = NT.UITheme;
  const K = T.COLORS;
  const CELL = 28;
  const SLOT_LABELS = { weapon: 'weapon', headwear: 'headwear', outfit: 'outfit' };
  const STAT_NAMES = ['strength', 'speed', 'stamina', 'intellect'];

  class ItemSlot extends UI.Widget {
    constructor(opts) {
      super(Object.assign({ w: CELL, h: CELL }, opts));
      this.kind = opts.kind; // 'gear' | 'bag'
      this.key = opts.key; // slot name or bag index
      this.screen = opts.screen;
    }

    get itemId() {
      const hero = this.screen.hero;
      return this.kind === 'gear' ? hero.gear[this.key] : hero.bag[this.key] || null;
    }

    onHoverStart() {
      if (this.itemId) UI.sfx('hover', { pitch: 1.2 });
    }

    render(ctx) {
      const lit = this.hover || this.focus;
      const id = this.itemId;
      T.frame(ctx, this.x, this.y, this.w, this.h, lit ? K.panelEdge : K.panelDark, { outline: lit ? K.gold : K.ink, light: id ? K.panelLight : null });
      if (id) {
        const item = NT.Items.get(id);
        ctx.drawImage(NT.Weapons.icon(item.icon), this.x + 6, this.y + 6);
      } else if (this.kind === 'gear') {
        NT.Fonts.small.draw(ctx, '-', this.x + this.w / 2, this.y + 10, { color: K.textFaint, align: 'center' });
      }
    }
  }

  class InventoryScreen extends NT.PanelScreen {
    constructor(game, play) {
      super(game, { w: 516, h: 286, title: 'inventory' });
      this.play = play;
      this.hero = play.hero;
      this.time = 0;
      this.gearSlots = NT.Items.SLOTS.map((slot) => this.add(new ItemSlot({ kind: 'gear', key: slot, screen: this, onClick: () => this.clickGear(slot) })));
      this.bagSlots = [];
      for (let i = 0; i < NT.Items.BAG_SIZE; i++) this.bagSlots.push(this.add(new ItemSlot({ kind: 'bag', key: i, screen: this, onClick: () => this.clickBag(i) })));
      this.backButton = this.add(new UI.SmallButton({ label: 'back', onClick: () => this.back() }));
      this.backButton.sound = 'back';
      this.focused = this.gearSlots[0];
      this.info = null;
    }

    enter() {
      super.enter();
      UI.sfx('inventoryOpen');
    }

    clickGear(slot) {
      const r = this.hero.unequip(slot);
      if (!r.ok) {
        if (r.reason === 'full') {
          UI.sfx('error');
          this.game.toasts.show('your bag is full. where would it even go?');
        }
        return;
      }
      UI.sfx('unequip');
      this.play.onHeroChanged();
    }

    clickBag(i) {
      const id = this.hero.bag[i];
      if (!id) return;
      const tool = NT.Items.get(id);
      if (tool && tool.use) {
        // tools aren't worn: they do something (and the menu gets out of the way)
        this.back();
        this.play.useItem(id);
        return;
      }
      const r = this.hero.equip(id);
      if (!r.ok) {
        UI.sfx('error');
        if (r.reason === 'class') this.game.toasts.show('only a ' + NT.Classes.get(r.item.classId).name + ' knows how to use that.');
        return;
      }
      UI.sfx('equip');
      this.play.onHeroChanged();
      this.game.toasts.show('you put on the ' + r.item.name + '.' + (r.previous ? ' (took off the ' + r.previous.name + '.)' : ''));
    }

    update(dt) {
      super.update(dt);
      this.time += dt;
      const w = this.widgets.find((x) => (x.hover || (this.keyboardMode && x === this.focused)) && x instanceof ItemSlot && x.itemId);
      this.info = w ? { item: NT.Items.get(w.itemId), slot: w } : null;
    }

    layout() {
      super.layout();
      const x = this.px, y = this.py;
      this.gearSlots.forEach((s, i) => {
        s.x = x + 132;
        s.y = y + 38 + i * 36;
      });
      this.bagSlots.forEach((s, i) => {
        s.x = x + 290 + (i % 4) * (CELL + 4);
        s.y = y + 38 + Math.floor(i / 4) * (CELL + 4);
      });
      this.backButton.x = x + 16;
      this.backButton.y = y + this.ph - 26;
    }

    renderContent(ctx) {
      const x = this.px, y = this.py;
      const font = NT.Fonts.small;
      const hero = this.hero, s = hero.stats(), def = hero.def;
      // preview
      T.frame(ctx, x + 14, y + 24, 104, 112, '#1a1422');
      ctx.fillStyle = '#231c2c';
      ctx.fillRect(x + 15, y + 118, 102, 17);
      const rig = this.play.player.rig;
      const anim = rig.anim('idle');
      const f = rig.frame('idle', anim.indexAt(this.time * 60), 1);
      if (f.canvas) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(f.canvas, f.ax - 26, f.ay - 54, 52, 56, x + 14, y + 22, 104, 112);
        ctx.restore();
      }
      font.draw(ctx, hero.name, x + 66, y + 140, { color: K.paper, align: 'center' });
      font.draw(ctx, 'lv ' + hero.level + ' ' + def.name, x + 66, y + 150, { color: def.light, align: 'center' });
      // equipment labels
      font.draw(ctx, 'equipped', x + 132, y + 26, { color: K.textDim });
      this.gearSlots.forEach((slot) => {
        const item = NT.Items.get(hero.gear[slot.key]);
        font.draw(ctx, SLOT_LABELS[slot.key], slot.x + CELL + 6, slot.y + 6, { color: K.textFaint });
        font.draw(ctx, item ? item.name : 'nothing', slot.x + CELL + 6, slot.y + 16, { color: item ? K.paper : K.textFaint });
      });
      font.draw(ctx, 'bag', x + 290, y + 26, { color: K.textDim });
      font.draw(ctx, hero.bag.length + '/' + NT.Items.BAG_SIZE, x + 290 + 4 * (CELL + 4) - 4, y + 26, { color: K.textFaint, align: 'right' });
      // stats
      const sy = y + 166;
      T.divider(ctx, x + 14, sy - 6, this.pw - 28);
      STAT_NAMES.forEach((name, i) => {
        const v = s[name];
        const best = def.strongest === name;
        const ry = sy + i * 11;
        font.draw(ctx, name, x + 18, ry, { color: best ? def.light : K.text });
        ctx.fillStyle = K.panelDark;
        ctx.fillRect(x + 70, ry + 2, 60, 3);
        ctx.fillStyle = best ? def.color : K.goldShade;
        ctx.fillRect(x + 70, ry + 2, Math.min(60, v * 3), 3);
        font.draw(ctx, String(v), x + 136, ry, { color: best ? def.light : K.textDim });
      });
      const lines = ['health ' + s.maxHp, 'stamina ' + s.maxStamina];
      if (s.maxMana) lines.push('mana ' + s.maxMana);
      if (s.maxArrows) lines.push('arrows ' + hero.arrows + '/' + s.maxArrows);
      lines.push('power x' + (s.power * s.dmg).toFixed(2));
      lines.forEach((l, i) => font.draw(ctx, l, x + 160, sy + i * 11, { color: K.textDim }));
      // item details
      const bx = x + 262, by = sy - 2, bw = this.pw - 278, bh = 86;
      T.frame(ctx, bx, by, bw, bh, K.panelDark, { outline: K.ink });
      if (this.info) {
        const it = this.info.item;
        NT.Fonts.large.draw(ctx, it.name, bx + 8, by + 4, { color: K.gold });
        const owner = it.classId ? NT.Classes.get(it.classId) : null;
        font.draw(ctx, it.slot + (owner ? ' \u2022 ' + owner.name : ''), bx + 8, by + 24, { color: owner ? owner.light : K.textDim });
        const bonus = Object.entries(it.stats || {}).map(([k, v]) => '+' + v + ' ' + k).join('  ');
        if (bonus) font.draw(ctx, bonus, bx + 8, by + 35, { color: K.good });
        font.drawWrapped(ctx, it.text, bx + 8, by + 47, bw - 16, { color: K.text, lineHeight: 10 });
        const hint = this.info.slot.kind === 'gear' ? 'click to take it off' : it.use ? 'click to use it' : 'click to put it on';
        font.draw(ctx, hint, bx + bw - 8, by + bh - 12, { color: K.textFaint, align: 'right' });
      } else {
        font.drawWrapped(ctx, 'point at something to read about it. click to put things on and take them off (or to use them).', bx + 8, by + 8, bw - 16, { color: K.textFaint, lineHeight: 10 });
      }
    }
  }

  NT.InventoryScreen = InventoryScreen;
})(window.NT);
