/*
 * Small yes/no dialog. The safe choice (cancel) has focus by default.
 * onCancel runs for every way of saying no (button, x, escape).
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const K = NT.UITheme.COLORS;

  class ConfirmScreen extends NT.PanelScreen {
    constructor(game, { title = 'are you sure?', message = '', confirmLabel = 'yes', cancelLabel = 'no', danger = false, onConfirm = null, onCancel = null } = {}) {
      super(game, { w: 300, h: 124, title });
      this.message = message;
      this.onConfirm = onConfirm;
      this.onCancel = onCancel;
      const Button = danger ? UI.DangerButton : UI.SmallButton;
      this.confirmButton = this.add(new Button({ label: confirmLabel, onClick: () => this.confirm() }));
      this.cancelButton = this.add(new UI.SmallButton({ label: cancelLabel, onClick: () => this.back() }));
      this.cancelButton.sound = 'back';
      this.focused = this.cancelButton;
    }

    confirm() {
      if (this.closing) return;
      this.close();
      if (this.onConfirm) this.onConfirm();
    }

    back() {
      if (this.closing) return;
      super.back();
      if (this.onCancel) this.onCancel();
    }

    layout() {
      super.layout();
      const gap = 12;
      const total = this.cancelButton.w + this.confirmButton.w + gap;
      const x0 = Math.round(this.px + this.pw / 2 - total / 2);
      this.cancelButton.x = x0;
      this.confirmButton.x = x0 + this.cancelButton.w + gap;
      this.cancelButton.y = this.confirmButton.y = this.py + this.ph - 30;
    }

    renderContent(ctx) {
      const font = NT.Fonts.small;
      font.wrap(this.message, this.pw - 44).forEach((line, i) => {
        font.draw(ctx, line, this.px + this.pw / 2, this.py + 30 + i * 11, { color: K.text, align: 'center' });
      });
    }
  }

  NT.ConfirmScreen = ConfirmScreen;
})(window.NT);
