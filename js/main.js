/*
 * Entry point.
 */
(function (NT) {
  'use strict';

  function showFatal(canvas, err) {
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f4ecd8';
    ctx.font = '16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('niche tactics failed to start. (that\'s a new low, even for us.)', canvas.width / 2, canvas.height / 2 - 10);
    ctx.fillStyle = '#a99db4';
    ctx.fillText(String(err && err.message ? err.message : err), canvas.width / 2, canvas.height / 2 + 16);
  }

  function start() {
    const canvas = document.getElementById('game');
    try {
      const game = new NT.Game(canvas);
      game.boot().catch((err) => {
        console.error('[niche tactics] boot failed:', err);
        showFatal(canvas, err);
      });
    } catch (err) {
      console.error('[niche tactics] boot failed:', err);
      showFatal(canvas, err);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window.NT);
