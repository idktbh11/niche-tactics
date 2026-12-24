/*
 * The admin panel (pause menu > admin, or F9 in the game): hand yourself
 * talent points and skip the waiting around, for trying builds out.
 * Talent points come from levels, so "give N talent points" means N more levels;
 * it all saves like normal progress. ("die" is for trying out dying.)
 */
(function (NT) {
  'use strict';

  const UI = NT.UI;
  const K = NT.UITheme.COLORS;

  class AdminScreen extends NT.PanelScreen {
    constructor(game, play) {
      super(game, { w: 268, h: 288, title: 'admin' });
      this.play = play;
      const defs = [
        ['give 1 talent point', () => this.points(1)],
        ['give 5 talent points', () => this.points(5)],
        ['give 20 talent points', () => this.points(20)],
        ['max level (99)', () => this.points(99)],
        ['refund every skill', () => this.refund()],
        ['refill everything', () => this.refill()],
        ['all moves ready', () => this.ready()],
        ['die', () => this.die()],
      ];
      this.buttons = defs.map(([label, fn]) => this.add(new UI.MenuButton({
        label, w: 220, h: 20,
        onClick: () => {
          UI.sfx('click');
          fn();
        },
      })));
      this.focused = this.buttons[0];
    }

    points(n) {
      const play = this.play, hero = play.hero;
      if (hero.level >= 99) {
        this.game.toasts.show('already max level. that\'s all the points there are.');
        return;
      }
      hero.level = Math.min(99, hero.level + n);
      hero.xp = 0;
      hero._stats = null;
      play.onHeroChanged();
      this.game.audio.play('levelUp');
      this.game.toasts.show('level ' + hero.level + '. ' + hero.points + ' talent point' + (hero.points === 1 ? '' : 's') + ' to spend.');
    }

    refund() {
      const play = this.play, hero = play.hero;
      hero.skills = {};
      hero._stats = null;
      play.onHeroChanged();
      this.game.audio.play('unequip');
      this.game.toasts.show('skill tree cleared. ' + hero.points + ' talent points back.');
    }

    refill() {
      const play = this.play, p = play.player, s = play.hero.stats();
      p.hp = s.maxHp;
      p.stamina = s.maxStamina;
      p.mana = s.maxMana;
      p.guard = p.guardMax();
      p.guardBroken = false;
      if (s.maxArrows) play.hero.arrows = s.maxArrows;
      play.save();
      this.game.audio.play('pickup');
      this.game.toasts.show('topped up.');
    }

    ready() {
      const p = this.play.player;
      p.cooldowns = {};
      p.airComboCd = 0;
      this.game.audio.play('moveReady');
      this.game.toasts.show('every move is ready to go.');
    }

    /** (To see what that's like: js/game/play/death.js.) Not halfway through something, and not where you're not in a fit state to. */
    die() {
      const play = this.play, p = play.player;
      if (!p.control || p.state === 'ko' || play.cutscene || play.leaving || play.recalling) {
        this.game.audio.play('error');
        this.game.toasts.show('not right now.');
        return;
      }
      this.close();
      p.knockOut({ by: 'admin' });
    }

    key(code) {
      if (code === 'F9') {
        this.back();
        return true;
      }
      return super.key(code);
    }

    layout() {
      super.layout();
      this.buttons.forEach((b, i) => {
        b.x = Math.round(this.px + this.pw / 2 - b.w / 2);
        b.y = this.py + 22 + i * 26;
      });
    }

    renderContent(ctx) {
      const hero = this.play.hero;
      const font = NT.Fonts.small;
      const text = 'level ' + hero.level + '   |   ' + hero.points + ' talent point' + (hero.points === 1 ? '' : 's');
      font.draw(ctx, text, this.px + this.pw / 2, this.py + this.ph - 30, { color: K.gold, align: 'center' });
      font.draw(ctx, 'for testing. f9 opens this in the game.', this.px + this.pw / 2, this.py + this.ph - 18, { color: K.textFaint, align: 'center' });
    }
  }

  NT.AdminScreen = AdminScreen;
})(window.NT);
