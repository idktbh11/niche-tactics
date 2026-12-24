/*
 * Transcribes voice lines with Whisper, for the subtitles (the `text` and `dur` of a line in
 * js/data/*-scene.js). Not part of the game: a tool for making it.
 *
 *   node tools/transcribe.js <mp3 or folder> [more...]      (npm run transcribe -- <...> works too)
 *
 *   --json          print JSON ([{ file, dur, text }]) instead
 *   --model <id>    another Whisper model from Hugging Face (default onnx-community/whisper-small.en;
 *                   onnx-community/whisper-base.en is smaller and quicker, and makes more mistakes)
 *
 * For each mp3 (a folder: every mp3 in it, and in the folders in it): its length in seconds, the
 * `dur` a line wants, and what's said, in lowercase (the font has no capitals). Whisper gets most of
 * it right; names (koa, draxal, marifad...) and mumbled words want checking by ear, and so do
 * stutters (it can get stuck on one: it tries again, and says so).
 *
 * The first run sets itself up: it installs what it needs (transformers.js, which runs Whisper, and an
 * mp3 decoder) and downloads the model (about 500 MB), into %LOCALAPPDATA%\niche-tactics-whisper -
 * outside the project, so OneDrive doesn't sync any of it. After that it runs offline, on the CPU.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const HOME = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.cache'), 'niche-tactics-whisper');
const DEPS = { '@huggingface/transformers': '4.3.2', 'mpg123-decoder': '1.0.3' };
const MODEL = 'onnx-community/whisper-small.en';
const RATE = 16000; // what Whisper listens at
const LOOPED = /(.{1,8}?)\1{5,}/; // the same few letters six times running: Whisper stuck in a loop

// --- setting up (once) ---------------------------------------------------------------------------

/** Install what's missing into HOME (its own package.json, so npm puts it there and nowhere else). */
function setup() {
  fs.mkdirSync(HOME, { recursive: true });
  const pkg = path.join(HOME, 'package.json');
  if (!fs.existsSync(pkg)) fs.writeFileSync(pkg, JSON.stringify({ name: 'niche-tactics-whisper', private: true, description: 'Whisper for tools/transcribe.js in niche tactics' }, null, 2) + '\n');
  const missing = Object.keys(DEPS).filter((d) => {
    const p = path.join(HOME, 'node_modules', d, 'package.json');
    return !fs.existsSync(p) || JSON.parse(fs.readFileSync(p, 'utf8')).version !== DEPS[d];
  });
  if (missing.length) {
    console.error('setting up (once): installing ' + missing.join(', ') + ' into ' + HOME + ' ...');
    // one string, through a shell (which finds npm.cmd on windows): the names are the fixed ones above, nothing to escape
    const cmd = 'npm install --no-audit --no-fund --no-update-notifier --loglevel=error ' + missing.map((d) => d + '@' + DEPS[d]).join(' ');
    const r = spawnSync(cmd, { cwd: HOME, stdio: 'inherit', shell: true });
    if (r.status !== 0) throw new Error('npm install failed (see above)');
  }
  // the packages are ES modules, found from HOME's node_modules: this file imports them from there
  const deps = path.join(HOME, 'deps.mjs');
  const src = "export { pipeline, env } from '@huggingface/transformers';\nexport { MPEGDecoder } from 'mpg123-decoder';\n";
  if (!fs.existsSync(deps) || fs.readFileSync(deps, 'utf8') !== src) fs.writeFileSync(deps, src);
  return import(pathToFileURL(deps).href);
}

/**
 * Says how the model's download is going, the first time: a line every 10% of it. transformers.js
 * reports each file as it comes down ('progress', a chunk at a time, two files at once) and, before
 * each of those, the model as a whole ('progress_total'), which is what's shown. Loaded from the
 * cache (every run after the first), each file reports 100% straight away: nothing is said until a
 * big file is actually part-way down.
 */
function downloadProgress(model) {
  const mb = (n) => Math.round(n / 1e6);
  let whole = null, started = false, shown = 0;
  return (p) => {
    if (p.status === 'progress_total') {
      whole = p;
      const step = Math.floor(p.progress / 10) * 10;
      if (started && step > shown) console.error('  ' + (shown = step) + '%  (' + mb(p.loaded) + ' of ' + mb(p.total) + ' MB)');
    } else if (p.status === 'progress' && !started && p.total >= 5e6 && p.progress < 100) {
      started = true;
      console.error('setting up (once): downloading ' + model + (whole ? ' (' + mb(whole.total) + ' MB)' : '') + ' ...');
    }
  };
}

// --- audio ---------------------------------------------------------------------------------------

/** An mp3 as mono samples: { samples (Float32Array), rate, dur (seconds) }. */
async function decode(file, MPEGDecoder) {
  const d = new MPEGDecoder();
  await d.ready;
  const { channelData, samplesDecoded, sampleRate, errors } = d.decode(new Uint8Array(fs.readFileSync(file)));
  d.free();
  if (!samplesDecoded) throw new Error('no audio in it' + (errors && errors.length ? ' (' + errors[0].message + ')' : ''));
  const samples = new Float32Array(samplesDecoded);
  for (const ch of channelData) for (let i = 0; i < samplesDecoded; i++) samples[i] += ch[i] / channelData.length;
  return { samples, rate: sampleRate, dur: samplesDecoded / sampleRate };
}

/** Down to Whisper's rate: a windowed-sinc low-pass (Hann), so nothing above the new Nyquist folds back in. */
function resample(x, from, to) {
  if (from === to) return x;
  const R = from / to;
  const fc = (0.5 / Math.max(1, R)) * 0.96; // cutoff, in cycles per source sample (a little under the new Nyquist)
  const half = Math.ceil(12 * Math.max(1, R)); // the kernel's half-width, in source samples
  const out = new Float32Array(Math.floor(x.length / R));
  for (let i = 0; i < out.length; i++) {
    const c = i * R;
    const j0 = Math.max(0, Math.ceil(c - half)), j1 = Math.min(x.length - 1, Math.floor(c + half));
    let s = 0, ws = 0;
    for (let j = j0; j <= j1; j++) {
      const k = j - c;
      const a = 2 * Math.PI * fc * k;
      const w = (k === 0 ? 1 : Math.sin(a) / a) * (0.5 + 0.5 * Math.cos((Math.PI * k) / half));
      s += x[j] * w;
      ws += w;
    }
    out[i] = ws ? s / ws : 0;
  }
  return out;
}

// --- text ----------------------------------------------------------------------------------------

/** What the subtitles want: lowercase, plain ascii punctuation, single spaces. */
function tidy(t) {
  return t
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// --- files ---------------------------------------------------------------------------------------

/** Every mp3 named (folders: everything in them), in number order (Boy(2) before Boy(10)). */
function mp3s(targets) {
  const out = [];
  const walk = (p) => {
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      const names = fs.readdirSync(p).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
      for (const n of names) walk(path.join(p, n));
    } else if (/\.mp3$/i.test(p)) {
      out.push(p);
    }
  };
  for (const t of targets) {
    if (!fs.existsSync(t)) throw new Error('not found: ' + t);
    walk(t);
  }
  return out;
}

// --- run -----------------------------------------------------------------------------------------

async function main() {
  const argv = process.argv.slice(2);
  const json = argv.includes('--json');
  const m = argv.indexOf('--model');
  const model = m >= 0 ? argv[m + 1] : MODEL;
  const targets = argv.filter((a, i) => !a.startsWith('--') && !(m >= 0 && i === m + 1));
  if (!targets.length) {
    console.error('usage: node tools/transcribe.js <mp3 or folder> [more...] [--json] [--model <id>]');
    process.exit(1);
  }
  const files = mp3s(targets);
  if (!files.length) throw new Error('no mp3s in ' + targets.join(', '));

  const { pipeline, env, MPEGDecoder } = await setup();
  env.cacheDir = path.join(HOME, 'models');
  const asr = await pipeline('automatic-speech-recognition', model, {
    // the encoder at full precision (quantizing it costs Whisper a lot of accuracy), the decoder 8-bit
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
    device: 'cpu',
    progress_callback: downloadProgress(model),
  });

  const results = [];
  for (const file of files) {
    const rel = path.relative(process.cwd(), file).split(path.sep).join('/');
    try {
      const a = await decode(file, MPEGDecoder);
      const samples = resample(a.samples, a.rate, RATE);
      // (no more words than anyone could say in that time: a stutter can set Whisper off repeating
      // itself - "w-w-w-w-..." - and it would go on to its limit, hundreds of them)
      const opts = { chunk_length_s: 30, stride_length_s: 5, max_new_tokens: Math.ceil(a.dur * 8) + 10 };
      const r = { file: rel, dur: Math.round(a.dur * 100) / 100, text: tidy((await asr(samples, opts)).text || '') };
      if (LOOPED.test(r.text)) {
        // once more, holding it back from repeats (only then: it drops real repeated words too)
        r.text = tidy((await asr(samples, { ...opts, repetition_penalty: 1.3 })).text || '');
        r.note = 'it got stuck repeating itself; this is a second try - check it by ear';
      }
      results.push(r);
      if (!json) console.log(rel + '\n  ' + r.dur.toFixed(2) + 's  "' + r.text + '"' + (r.note ? '\n  (' + r.note + ')' : ''));
    } catch (err) {
      results.push({ file: rel, error: err.message });
      if (!json) console.log(rel + '\n  FAILED: ' + err.message);
    }
  }
  if (json) console.log(JSON.stringify(results, null, 2));
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err && err.stack ? err.stack : err);
    process.exit(1);
  });
}

module.exports = { downloadProgress, resample, tidy }; // (for trying them out on their own)
