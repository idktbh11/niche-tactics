/*
 * `npm start` entry. package.json "main" points at index.html (that's what
 * NW.js runs), so Electron is pointed at electron/main.js explicitly here.
 *
 * Some editors (VS Code included) set ELECTRON_RUN_AS_NODE for their child
 * processes, which would make Electron start as plain Node instead of opening
 * a window, so clear it before launching.
 */
const { spawn } = require('child_process');
const path = require('path');
const electronPath = require('electron');

const env = Object.assign({}, process.env);
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, [path.join(__dirname, 'main.js')], { stdio: 'inherit', env, windowsHide: false });
child.on('close', (code) => process.exit(code === null ? 1 : code));
