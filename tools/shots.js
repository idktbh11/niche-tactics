/*
 * Screenshots (not in the game): plays the game in a hidden, muted window and saves pictures of it.
 *
 *   npx electron tools/shots.js <driver.js> [out folder]
 *
 * The driver is the body of an async function run in the page, with T (below) to work with: start a character
 * anywhere, step time along, press keys, take pictures, e.g.
 *
 *   T.stop();
 *   T.g.states.change('frost', { slot: T.slot('sword-holder', 'male', { frost: true, blanket: true }) });
 *   T.step(2);
 *   T.shot('frostlands');
 *   return { x: T.g.states.current.player.x };
 *
 * What it returns is printed, with any errors. Its saves go to a throwaway profile in the out folder, never the
 * game's own. (Inside VS Code, unset ELECTRON_RUN_AS_NODE first.)
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// (never a dialog on the user's screen: anything that goes wrong is printed, and it quits)
const die = (e) => {
  console.log('HARNESS FAILED: ' + (e && e.stack ? e.stack : e));
  app.exit(2);
};
process.on('uncaughtException', die);
process.on('unhandledRejection', die);
setTimeout(() => die(new Error('took longer than 5 minutes')), 5 * 60 * 1000).unref();

const root = path.join(__dirname, '..');
const args = process.argv.slice(process.argv.findIndex((a) => path.basename(a) === 'shots.js') + 1);
if (!args.length) {
  console.log('usage: npx electron tools/shots.js <driver.js> [out folder]');
  process.exit(1);
}
const driver = path.resolve(args[0]);
const out = path.resolve(args[1] || path.join(os.tmpdir(), 'niche-tactics-shots'));
fs.mkdirSync(out, { recursive: true });
app.setPath('userData', path.join(out, 'profile'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const HELPERS = `
// (quiet voices: a line keeps the stepped time, not the real one, so its text types out as the game steps)
{ const v = NT.game.audio.voice, play = v.play.bind(v); v.play = (p, fb) => { const h = play(p, fb); h.silent = true; return h; }; }
window.T = {
  shots: [],
  errors: [],
  g: NT.game,
  /** Stop the game's own loop: from here on, time only moves with step(). */
  stop() { NT.game.loop.stop(); },
  /** Run the game for so many seconds (60 steps a second), then draw a frame. */
  step(sec, dt = 1 / 60) {
    const n = Math.max(1, Math.round(sec / dt));
    for (let i = 0; i < n; i++) {
      try { NT.game.update(dt); } catch (e) { T.errors.push(String(e && e.stack || e)); throw e; }
    }
    NT.game.render();
  },
  /** Step until fn() is true (or give up after max seconds). Returns how long it took, or -1. */
  until(fn, max = 30) {
    for (let t = 0; t < max; t += 1 / 60) {
      if (fn()) return t;
      NT.game.update(1 / 60);
    }
    NT.game.render();
    return -1;
  },
  /** The frame as it is (world + UI, at 640x360; scale 2: doubled, pixel for pixel). */
  shot(name, scale = 1, crop) {
    NT.game.render();
    const r = NT.game.renderer, W = r.width, H = r.height;
    const [cx, cy, cw, ch] = crop || [0, 0, W, H];
    const c = document.createElement('canvas');
    c.width = cw * scale;
    c.height = ch * scale;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(r.world.canvas, cx, cy, cw, ch, 0, 0, cw * scale, ch * scale);
    x.drawImage(r.ui.canvas, cx, cy, cw, ch, 0, 0, cw * scale, ch * scale);
    const g = NT.game;
    if (g.fade > 0) { x.globalAlpha = g.fade; x.fillStyle = g.fadeColor; x.fillRect(0, 0, c.width, c.height); }
    T.shots.push({ name, url: c.toDataURL('image/png') });
  },
  /** Every shot so far whose name starts with prefix, on one sheet (names under them), and dropped from the list. */
  async sheet(name, prefix, cols = 3) {
    const list = T.shots.filter((s) => s.name.startsWith(prefix));
    const imgs = await Promise.all(list.map((s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = s.url; })));
    const w = Math.max(...imgs.map((i) => i.width)), h = Math.max(...imgs.map((i) => i.height)) + 14;
    const c = document.createElement('canvas');
    c.width = w * Math.min(cols, imgs.length);
    c.height = h * Math.ceil(imgs.length / cols);
    const x = c.getContext('2d');
    x.fillStyle = '#101018';
    x.fillRect(0, 0, c.width, c.height);
    imgs.forEach((im, i) => {
      const X = (i % cols) * w, Y = Math.floor(i / cols) * h;
      x.drawImage(im, X, Y);
      x.fillStyle = '#ffffff';
      x.font = '11px sans-serif';
      x.fillText(list[i].name, X + 4, Y + h - 3);
    });
    T.shots = T.shots.filter((s) => !s.name.startsWith(prefix));
    T.shots.push({ name, url: c.toDataURL('image/png') });
  },
  key(action, down = true) {
    const code = NT.game.keybinds.get(action)[0];
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
  },
  /** A character to play with (not saved anywhere that matters). */
  slot(classId = 'sword-holder', gender = 'male', story = {}, extra = {}) {
    const progress = NT.Hero.fresh(classId);
    Object.assign(progress.story, { door: true, cleared: [], hallway: true, koa: true }, story);
    const s = { id: 'test-' + classId + '-' + gender, index: 0, name: gender === 'female' ? 'tess' : 'theo', gender, hairColor: gender === 'female' ? '#c0603a' : null, classId, progress, createdAt: Date.now(), lastPlayed: Date.now() };
    Object.assign(s.progress, extra);
    return s;
  },
};
true;
`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 720, show: false, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.setAudioMuted(true);
  const logs = [];
  win.webContents.on('console-message', (...args) => {
    const e = args[0];
    const level = e && e.level !== undefined ? e.level : args[1];
    const message = e && e.message !== undefined ? e.message : args[2];
    if (level === 'error' || level === 'warning' || level >= 2) logs.push(String(message).slice(0, 600));
  });
  win.webContents.on('render-process-gone', (_e, d) => logs.push('renderer gone: ' + JSON.stringify(d)));
  await win.loadFile(path.join(root, 'index.html'));
  await win.webContents.executeJavaScript(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (window.NT && NT.game && NT.game.states && NT.game.states.current) { clearInterval(t); res(); } else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error('the game never booted')); } }, 50); })`);
  await win.webContents.executeJavaScript(HELPERS);
  let result = null, failed = null;
  try {
    result = await win.webContents.executeJavaScript(`(async () => { ${fs.readFileSync(driver, 'utf8')} })()`);
  } catch (e) {
    failed = e;
  }
  const shots = await win.webContents.executeJavaScript('T.shots.map((s) => s)');
  for (const s of shots) {
    const file = path.join(out, s.name + '.png');
    fs.writeFileSync(file, Buffer.from(s.url.split(',')[1], 'base64'));
    console.log('shot: ' + file);
  }
  if (result !== undefined && result !== null) console.log('result: ' + (typeof result === 'string' ? result : JSON.stringify(result, null, 1)));
  if (failed) console.log('DRIVER FAILED: ' + (failed.message || failed));
  const errs = await win.webContents.executeJavaScript('T.errors');
  for (const e of errs) console.log('ERROR: ' + e);
  for (const l of logs) console.log('console: ' + l);
  app.exit(failed ? 1 : 0);
});
