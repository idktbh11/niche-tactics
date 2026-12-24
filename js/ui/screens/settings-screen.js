/*
 * Settings panel: audio / controls / graphics tabs.
 * Every change applies immediately and persists through NT.Settings.
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const K = NT.UITheme.COLORS;
  const { pick } = NT.Utils;

  const TABS = [
    { id: 'audio', label: 'audio' },
    { id: 'controls', label: 'controls' },
    { id: 'graphics', label: 'graphics' },
  ];

  const BIND_ROWS = 8; // keybinds per column
  const BIND_COL_X = [24, 222]; // label x of each column (slots follow at +68 and +124)

  const AUDIO_TIPS = [
    'tip: 100% volume does not add more content.',
    'tip: the sfx are made of pure math. listen closely.',
    'tip: muting the music makes the menu very quiet.',
  ];

  class SettingsScreen extends NT.PanelScreen {
    constructor(game, title = 'settings') {
      super(game, { w: 448, h: 292, title });
      const s = game.settings;
      this.listening = null;
      this.tip = pick(AUDIO_TIPS);

      this.tabs = this.add(new UI.Tabs({ tabs: TABS, tabW: 84, h: 17, onChange: (i) => this.showTab(i) }));
      this.backButton = this.add(new UI.SmallButton({ label: 'back', onClick: () => this.back() }));
      this.backButton.sound = 'back';
      this.resetButton = this.add(new UI.SmallButton({ label: 'reset to defaults', onClick: () => this.resetTab() }));

      // audio
      const slider = (key) => this.add(new UI.Slider({ w: 210, value: s.get(key), onChange: (v) => s.set(key, v) }));
      this.audioRows = [
        { label: 'master volume', key: 'audio.master', widget: slider('audio.master') },
        { label: 'music volume', key: 'audio.music', widget: slider('audio.music') },
        { label: 'sfx volume', key: 'audio.sfx', widget: slider('audio.sfx') },
      ];
      this.skipButton = this.add(new UI.SmallButton({
        label: 'skip track \u25b6',
        onClick: () => game.audio.music.skip(),
      }));

      // controls: two columns of actions, each with a primary and an alternate key
      this.bindRows = NT.Keybinds.actions.map((a, i) => ({
        action: a,
        col: i < BIND_ROWS ? 0 : 1,
        row: i % BIND_ROWS,
        slots: [0, 1].map((slot) => this.add(new UI.KeybindSlot({
          w: 52, action: a.id, slot, keybinds: game.keybinds, onListen: (w) => this.listen(w),
        }))),
      }));

      // graphics
      const toggle = (key, after) => this.add(new UI.Toggle({ value: s.get(key), onChange: (v) => { s.set(key, v); if (after) after(v); } }));
      const selector = (key, options) => this.add(new UI.Selector({ w: 116, options, value: s.get(key), onChange: (v) => s.set(key, v) }));
      this.fullscreenToggle = this.add(new UI.Toggle({ value: game.isFullscreen(), onChange: (v) => game.setFullscreen(v) }));
      this.gfxRows = [
        { label: 'pixel scaling', key: 'graphics.scaling', widget: selector('graphics.scaling', [
          { value: 'fit', label: 'fit (crisp)' },
          { value: 'integer', label: 'pixel perfect' },
          { value: 'smooth', label: 'fit (sharp)' },
        ]) },
        { label: 'visual effects', key: 'graphics.effects', widget: toggle('graphics.effects') },
        { label: 'ambient effects', key: 'graphics.ambient', widget: toggle('graphics.ambient') },
        { label: 'particles', key: 'graphics.particles', widget: selector('graphics.particles', [
          { value: 'off', label: 'off' },
          { value: 'low', label: 'low' },
          { value: 'high', label: 'high' },
        ]) },
        { label: 'screen shake', key: 'graphics.shake', widget: toggle('graphics.shake', (v) => { if (v) game.camera.shake(0.45); }) },
        { label: 'fullscreen', key: null, widget: this.fullscreenToggle },
        { label: 'show fps', key: 'graphics.fps', widget: toggle('graphics.fps') },
      ];
      this.groups = [
        this.audioRows.map((r) => r.widget).concat([this.skipButton]),
        [].concat(...this.bindRows.map((r) => r.slots)),
        this.gfxRows.map((r) => r.widget),
      ];
      this.showTab(0);
    }

    showTab(i) {
      this.stopListening();
      this.tab = i;
      this.tabs.active = i;
      this.groups.forEach((g, gi) => g.forEach((w) => (w.visible = gi === i)));
      this.resetButton.label = i === 1 ? 'reset keybinds' : 'reset to defaults';
      this.resetButton.w = NT.Fonts.small.measure(this.resetButton.label) + 16;
    }

    resetTab() {
      const g = this.game;
      if (this.tab === 0) g.settings.resetGroup('audio');
      else if (this.tab === 1) g.keybinds.reset();
      else g.settings.resetGroup('graphics');
      g.toasts.show(this.tab === 1 ? 'keybinds reset. everyone is back where they started.' : 'reset to defaults. fresh start.');
    }

    /** Keep widgets in sync with settings changed elsewhere (reset, F11...). */
    sync() {
      const s = this.game.settings;
      for (const r of this.audioRows) if (!r.widget.dragging) r.widget.value = s.get(r.key);
      for (const r of this.gfxRows) {
        if (!r.key) continue;
        const w = r.widget;
        if (w instanceof UI.Toggle) w.value = s.get(r.key);
        else if (w instanceof UI.Selector) w.index = Math.max(0, w.options.findIndex((o) => o.value === s.get(r.key)));
      }
      this.fullscreenToggle.value = this.game.isFullscreen();
    }

    // --- keybind capture --------------------------------------------------------

    listen(slot) {
      this.stopListening();
      this.listening = slot;
      slot.listening = true;
      this.game.input.captureKey((code) => this.onCapturedKey(slot, code));
    }

    stopListening() {
      if (!this.listening) return;
      this.listening.listening = false;
      this.listening = null;
      this.game.input.cancelCapture();
    }

    onCapturedKey(slot, code) {
      slot.listening = false;
      this.listening = null;
      const kb = this.game.keybinds;
      const toasts = this.game.toasts;
      const label = NT.Keybinds.label;
      const name = NT.Keybinds.actionLabel;
      if (code === 'Escape') {
        UI.sfx('back');
        return;
      }
      if (code === 'Backspace' || code === 'Delete') {
        kb.clear(slot.action, slot.slot);
        UI.sfx('back');
        toasts.show(name(slot.action) + ' (' + (slot.slot ? 'alternate' : 'primary') + ') cleared.');
        return;
      }
      const result = kb.assign(slot.action, slot.slot, code);
      if (!result.ok) {
        UI.sfx('error');
        toasts.show(result.reason === 'reserved' ? 'the browser owns that key. we asked nicely.' : 'that key can\'t be bound.', { color: K.danger });
        return;
      }
      UI.sfx('bind');
      slot.flash = 0.3;
      if (result.swapped) {
        const other = name(result.swapped.action);
        const msg = '"' + label(code) + '" moved from ' + other + ' to ' + name(slot.action) +
          (result.swapped.code ? '. ' + other + ' got "' + label(result.swapped.code) + '" instead.' : '. ' + other + ' is now keyless.');
        toasts.show(msg, { duration: 3.6 });
      }
    }

    // --- input -------------------------------------------------------------------

    pointerDown(x, y) {
      if (this.listening) {
        this.stopListening();
        UI.sfx('back');
        return true;
      }
      return super.pointerDown(x, y);
    }

    key(code) {
      if (this.listening) return true;
      if (code === 'KeyQ' || code === 'KeyE') {
        if (this.focused === this.tabs || !this.keyboardMode) {
          this.tabs.select(this.tab + (code === 'KeyE' ? 1 : -1));
          return true;
        }
      }
      return super.key(code);
    }

    back() {
      if (this.listening) {
        this.stopListening();
        return;
      }
      this.game.settings.save();
      super.back();
    }

    // --- layout & drawing -----------------------------------------------------------

    layout() {
      super.layout();
      this.sync();
      const x = this.px, y = this.py;
      this.tabs.x = x + 18;
      this.tabs.y = y + 20;
      this.tabs.w = 3 * 84 + 6;
      const top = y + 50;
      this.audioRows.forEach((r, i) => {
        r.widget.x = x + 160;
        r.widget.y = top + 6 + i * 30;
      });
      this.skipButton.x = x + 160;
      this.skipButton.y = top + 6 + 3 * 30;
      for (const r of this.bindRows) {
        r.slots[0].x = x + BIND_COL_X[r.col] + 68;
        r.slots[1].x = x + BIND_COL_X[r.col] + 124;
        r.slots[0].y = r.slots[1].y = top + 14 + r.row * 18;
      }
      this.gfxRows.forEach((r, i) => {
        r.widget.x = x + 210;
        r.widget.y = top + 2 + i * 21;
      });
      this.backButton.x = x + 18;
      this.backButton.y = y + this.ph - 27;
      this.resetButton.x = x + this.pw - 18 - this.resetButton.w;
      this.resetButton.y = y + this.ph - 27;
    }

    renderContent(ctx) {
      const font = NT.Fonts.small;
      const x = this.px, y = this.py;
      const top = y + 50;
      NT.UITheme.divider(ctx, x + 14, y + 37, this.pw - 28);
      NT.UITheme.divider(ctx, x + 14, y + this.ph - 34, this.pw - 28);
      const label = (text, lx, ly, color = K.text) => font.draw(ctx, text, lx, ly, { color });
      if (this.tab === 0) {
        this.audioRows.forEach((r, i) => {
          const lit = r.widget.hover || r.widget.focus || r.widget.dragging;
          label(r.label, x + 28, top + 9 + i * 30, lit ? K.gold : K.text);
        });
        const m = this.game.audio.music;
        const title = m.state === 'unavailable' ? 'music unavailable' : m.state === 'blocked' ? 'waiting for a click...' : m.current ? m.current.title : '...';
        label('now playing', x + 28, top + 10 + 3 * 30, K.textDim);
        label('\u266a ' + title, x + 240, top + 10 + 3 * 30, K.gold);
        label(this.tip, x + 28, top + 152, K.textFaint);
      } else if (this.tab === 1) {
        for (const cx of BIND_COL_X) {
          label('primary', x + cx + 76, top, K.textDim);
          label('alternate', x + cx + 128, top, K.textDim);
        }
        for (const r of this.bindRows) {
          const lit = r.slots.some((s) => s.hover || s.focus || s.listening);
          label(r.action.label, x + BIND_COL_X[r.col], top + 17 + r.row * 18, lit ? K.gold : K.text);
        }
        const hint = this.listening ? 'press a key or click a mouse button. esc cancels. backspace clears.' : 'click a slot, then press a key (or click a mouse button).';
        label(hint, x + 24, top + 166, this.listening ? K.gold : K.textFaint);
        label('conflicts swap automatically. moves 1-3 are the moves from your skill tree.', x + 24, top + 178, K.textFaint);
      } else {
        this.gfxRows.forEach((r, i) => {
          const lit = r.widget.hover || r.widget.focus;
          label(r.label, x + 28, top + 5 + i * 21, lit ? K.gold : K.text);
        });
      }
    }
  }

  NT.SettingsScreen = SettingsScreen;
})(window.NT);
