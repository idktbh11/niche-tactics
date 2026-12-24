/*
 * How loud each song is as it goes, for the record room (js/world/record-room.js): its speakers, its needles and
 * everything else in there that moves to the music goes by this. Every song in NT.Config.assets, listened to with
 * ffmpeg and written to js/data/song-levels.js.
 *
 *   node tools/song-levels.js
 *
 * Run it again when a song's added or swapped for another version. (A song that isn't in there still plays: the room
 * just sways to it, instead of keeping its beat.)
 *
 * What's written: 20 steps a second, each one two characters of base64: 4 bits each of the bass, the middle and the
 * treble, 0-15, 15 being about as loud as that song's own ever gets. Not in the game: only what it writes is.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'js', 'data', 'song-levels.js');
const RATE = 22050, FPS = 20;
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The songs, as the game has them (js/core/config.js; the same list as NT.Config.songs()). */
function songs() {
  const window = { NT: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'core', 'config.js'), 'utf8'), { window });
  return window.NT.Config.songs();
}

/** A song, decoded: one channel of numbers, -1 to 1. */
function decode(file) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']);
    const parts = [];
    let complaint = '';
    ff.stdout.on('data', (d) => parts.push(d));
    ff.stderr.on('data', (d) => (complaint += d));
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code) return reject(new Error(complaint || 'ffmpeg stopped with ' + code));
      const all = Buffer.concat(parts);
      return resolve(new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + (all.length & ~3))));
    });
  });
}

/** A second-order filter ('low' or 'high' pass at hz), over the whole of it. */
function filter(x, kind, hz) {
  const w = (2 * Math.PI * hz) / RATE, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2, n = 1 + a;
  const b1 = kind === 'low' ? 1 - c : -(1 + c), b0 = Math.abs(b1) / 2, a1 = -2 * c, a2 = 1 - a;
  const out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2) / n;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

/** How loud that is, step by step: 0-15 against the loudest it gets (bar the odd one-off). */
function levels(x) {
  const step = RATE / FPS, n = Math.floor(x.length / step), out = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let sum = 0;
    const from = Math.round(k * step), to = Math.round((k + 1) * step);
    for (let i = from; i < to; i++) sum += x[i] * x[i];
    out[k] = Math.sqrt(sum / (to - from));
  }
  const top = Array.from(out).sort((a, b) => a - b)[Math.floor(n * 0.985)] || 1;
  return Array.from(out, (v) => Math.round(Math.min(1, v / top) * 15));
}

async function listen(song) {
  const x = await decode(path.join(ROOT, song.src));
  const [low, mid, high] = [filter(filter(x, 'low', 130), 'high', 30), filter(filter(x, 'high', 260), 'low', 2200), filter(x, 'high', 4200)].map(levels);
  return low.map((v, i) => {
    const bits = (v << 8) | (mid[i] << 4) | high[i];
    return ABC[bits >> 6] + ABC[bits & 63];
  }).join('');
}

(async () => {
  const list = songs();
  const heard = await Promise.all(list.map(async (s) => {
    try {
      return [s, await listen(s)];
    } catch (e) {
      console.log('  ! ' + s.src + ': ' + String(e.message).trim());
      return null;
    }
  }));
  const rows = heard.filter(Boolean).map(([s, data]) => `    '${s.id}': '${data}',`);
  fs.writeFileSync(OUT, `/*
 * How loud each song is as it goes (bass, middle, treble), for the record room to move to: js/world/record-room.js.
 * Written by tools/song-levels.js, which says how to read it. Don't edit it: run that again.
 */
(function (NT) {
  'use strict';

  NT.SongLevels = {
    fps: ${FPS},
    songs: {
${rows.map((r) => '  ' + r).join('\n')}
    },
  };
})(window.NT);
`);
  for (const [s, data] of heard.filter(Boolean)) console.log('  ' + s.title.padEnd(26) + Math.round(data.length / 2 / FPS) + ' s');
  console.log(rows.length + ' songs -> ' + path.relative(ROOT, OUT) + ' (' + Math.round(fs.statSync(OUT).size / 1024) + ' KB)');
})();
