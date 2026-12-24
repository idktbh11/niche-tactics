/*
 * Pixel-art mouse cursors applied as real CSS cursors (zero input lag),
 * regenerated whenever the pixel scale changes so they match the game.
 */
(function (NT) {
  'use strict';

  const SHAPES = {
    arrow: {
      hot: [0, 0],
      rows: NT.Sprite.rows(`
        K..........
        KK.........
        KWK........
        KWWK.......
        KWWWK......
        KWWWWK.....
        KWWWWWK....
        KWWWWWWK...
        KWWWWWWWK..
        KWWWWSSSSK.
        KWWWKKKKKKK
        KWWKWWK....
        KWK.KWWK...
        KK...KWWK..
        K....KWWK..
        ......KK...
      `),
    },
    pointer: {
      hot: [5, 0],
      rows: NT.Sprite.rows(`
        ....KK.......
        ...KWWK......
        ...KWWK......
        ...KWWK......
        ...KWWKKK....
        ...KWWKWWKKK.
        KK.KWWKWWKWWK
        KWKKWWWWWWWWK
        KWWKWWWWWWWWK
        .KWWWWWWWWWWK
        ..KWWWWWWWWSK
        ..KWWWWWWWSK.
        ...KWWWWWWSK.
        ....KWWWWSK..
        ....KKKKKKK..
      `),
    },
    grab: {
      hot: [6, 4],
      rows: NT.Sprite.rows(`
        ....KK.KK....
        ...KWWKWWKK..
        .KKKWWKWWKWK.
        KWWKWWWWWWWK.
        KWWWWWWWWWWK.
        .KWWWWWWWWWK.
        ..KWWWWWWWSK.
        ...KWWWWWSK..
        ....KKKKKK...
      `),
    },
  };

  class CursorManager {
    constructor(element) {
      this.el = element;
      this.scale = 0;
      this.css = {};
      this.current = null;
    }

    rebuild(scale) {
      scale = Math.max(1, Math.min(4, Math.round(scale)));
      if (scale === this.scale) return;
      this.scale = scale;
      const map = NT.Sprite.intMap({ K: '#1b1420', W: '#f4ecd8', S: '#c9b48e' });
      for (const name in SHAPES) {
        const shape = SHAPES[name];
        const buf = new NT.PixelBuffer(shape.rows[0].length, shape.rows.length);
        buf.template(shape.rows, map);
        const src = buf.toCanvas();
        const c = NT.Sprite.canvas(src.width * scale, src.height * scale);
        const ctx = NT.Sprite.context(c);
        ctx.drawImage(src, 0, 0, c.width, c.height);
        let url = '';
        try {
          url = c.toDataURL('image/png');
        } catch (e) {
          url = '';
        }
        const fallback = { arrow: 'default', grab: 'grabbing' }[name] || 'pointer';
        this.css[name] = url ? 'url(' + url + ') ' + shape.hot[0] * scale + ' ' + shape.hot[1] * scale + ', ' + fallback : fallback;
      }
      this.css.none = 'none'; // gameplay: no cursor at all
      const cur = this.current;
      this.current = null;
      this.set(cur || 'arrow');
    }

    set(name) {
      if (name === this.current || !this.css[name]) return;
      this.current = name;
      this.el.style.cursor = this.css[name];
    }
  }

  NT.CursorManager = CursorManager;
})(window.NT);
