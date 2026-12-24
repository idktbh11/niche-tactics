/*
 * Renderer: owns the visible canvas and the low-resolution layers.
 *
 *   world layer (opaque, 640x360) --nearest-neighbour--> screen
 *   hi-res pass (swaying art - the logo, the class cards - at display resolution)
 *   ui layer (transparent, 640x360) --nearest-neighbour--> screen
 *
 * Scaling modes:
 *   fit      - largest size that fits, nearest-neighbour (default)
 *   integer  - whole-number scale only (pixel perfect, more letterboxing)
 *   smooth   - "sharp bilinear": integer upscale then a soft final resize,
 *              keeps every pixel the same size without blur.
 */
(function (NT) {
  'use strict';

  function makeLayer(w, h, opaque) {
    const canvas = NT.Sprite.canvas(w, h);
    const ctx = canvas.getContext('2d', { alpha: !opaque });
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  }

  class Renderer {
    constructor(canvas, width, height) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.width = width;
      this.height = height;
      this.world = makeLayer(width, height, true);
      this.ui = makeLayer(width, height, false);
      this.mode = 'fit';
      this.dpr = 1;
      this.view = { x: 0, y: 0, w: width, h: height, scale: 1 };
      this.prescale = null;
      this.letterbox = '#000000';

      this.resize = this.resize.bind(this);
      window.addEventListener('resize', this.resize);
      document.addEventListener('fullscreenchange', this.resize);
      this.resize();
    }

    setMode(mode) {
      if (mode === this.mode) return;
      this.mode = mode;
      this.resize();
    }

    resize() {
      const dpr = window.devicePixelRatio || 1;
      const cssW = Math.max(1, window.innerWidth);
      const cssH = Math.max(1, window.innerHeight);
      const W = Math.round(cssW * dpr);
      const H = Math.round(cssH * dpr);
      if (this.canvas.width !== W) this.canvas.width = W;
      if (this.canvas.height !== H) this.canvas.height = H;
      this.canvas.style.width = cssW + 'px';
      this.canvas.style.height = cssH + 'px';

      let scale = Math.min(W / this.width, H / this.height);
      if (this.mode === 'integer') scale = Math.max(1, Math.floor(scale));
      const vw = Math.round(this.width * scale);
      const vh = Math.round(this.height * scale);
      this.view = { x: Math.floor((W - vw) / 2), y: Math.floor((H - vh) / 2), w: vw, h: vh, scale };
      this.dpr = dpr;

      if (this.mode === 'smooth') {
        const k = Math.max(1, Math.ceil(scale));
        if (!this.prescale || this.prescale.k !== k) {
          const layer = makeLayer(this.width * k, this.height * k, false);
          this.prescale = { k, canvas: layer.canvas, ctx: layer.ctx };
        }
      } else {
        this.prescale = null;
      }
      NT.events.emit('renderer:resize', this.view, this);
    }

    /** Convert a client (CSS) coordinate to internal pixel space. */
    toInternal(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const px = (clientX - rect.left) * this.dpr;
      const py = (clientY - rect.top) * this.dpr;
      return {
        x: (px - this.view.x) / this.view.scale,
        y: (py - this.view.y) / this.view.scale,
      };
    }

    /** Pixels-per-internal-pixel in CSS units (used for the pixel cursor). */
    cssPixelScale() {
      return this.view.scale / this.dpr;
    }

    beginFrame() {
      if ((window.devicePixelRatio || 1) !== this.dpr) this.resize();
      this.ui.ctx.clearRect(0, 0, this.width, this.height);
    }

    _drawLayer(src) {
      const ctx = this.ctx;
      const v = this.view;
      if (this.prescale && v.scale % 1 !== 0) {
        const p = this.prescale;
        p.ctx.imageSmoothingEnabled = false;
        p.ctx.clearRect(0, 0, p.canvas.width, p.canvas.height);
        p.ctx.drawImage(src, 0, 0, p.canvas.width, p.canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        ctx.drawImage(p.canvas, v.x, v.y, v.w, v.h);
      } else {
        // below 1x, nearest-neighbour would drop whole pixels; filter instead
        ctx.imageSmoothingEnabled = v.scale < 1;
        ctx.drawImage(src, v.x, v.y, v.w, v.h);
      }
    }

    /** Composite all layers onto the visible canvas. */
    present(hiResPass) {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = this.letterbox;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this._drawLayer(this.world.canvas);
      if (hiResPass) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(this.view.x, this.view.y, this.view.w, this.view.h);
        ctx.clip();
        hiResPass(ctx, this.view);
        ctx.restore();
      }
      this._drawLayer(this.ui.canvas);
    }
  }

  NT.Renderer = Renderer;
})(window.NT);
