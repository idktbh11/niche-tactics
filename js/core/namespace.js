/*
 * niche tactics - global namespace.
 *
 * Every module attaches itself to `window.NT`. Classic scripts (instead of ES
 * modules) let the game run straight from file:// without a server, while the
 * namespace keeps things organized. Load order is defined in index.html.
 */
(function () {
  'use strict';

  const NT = (window.NT = window.NT || {});

  NT.query = new URLSearchParams(window.location.search);
  NT.DEBUG = NT.query.has('debug');
})();
