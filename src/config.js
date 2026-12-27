// Settings from the environment and config.json
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');

// the build of the running server: the last commit at the moment of the start
let BUILD = 'unknown';
try {
  BUILD = execFileSync('git', ['log', '-1', '--format=%h %cd', '--date=format:%Y-%m-%d %H:%M'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch {} // no git or not a clone: the app shows "unknown"

const file = (name) => path.join(ROOT, name);

const cfg = fs.existsSync(file('config.json'))
  ? JSON.parse(fs.readFileSync(file('config.json'), 'utf8').replace(/^\uFEFF/, '')) : {};

const TOKEN = process.env.BOT_TOKEN || cfg.BOT_TOKEN;
const URL_APP = process.env.WEBAPP_URL || cfg.WEBAPP_URL || '';
const TZ = cfg.TIMEZONE || 'Europe/Kyiv';
const ADMIN_ID = String(process.env.ADMIN_ID || cfg.ADMIN_ID || ''); // feedback is sent to this chat
const PORT = process.env.SERVER_PORT || process.env.PORT || 3000;

if (!TOKEN) throw new Error('Нет BOT_TOKEN: создайте config.json');

module.exports = { cfg, BUILD, file, TOKEN, URL_APP, TZ, ADMIN_ID, PORT };
