// The web server of the Mini App: its files and its API
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const { LANGS } = require('../public/i18n');
const { toEnglish } = require('../translate');
const { BUILD, file, TOKEN, PORT } = require('./config');
const { db, greet } = require('./users');
const { calendarInfo } = require('./days');
const { apply } = require('./actions');
const { versionOf, announce, subscribe } = require('./sync');
const { setChatLang, enqueue } = require('./telegram');
const { seen, reportNewUser, userStatsData } = require('./stats');
const { sendFeedback } = require('./feedback');
const { searchTasks } = require('./search');
const { createLimit } = require('./limit');

const requestLimit = createLimit({ burst: 60, perSecond: 2 });
// separate and stricter: the daily quota of the translation service is shared by all users
const translateLimit = createLimit({ burst: 20, perSecond: 20 / 60 });

// Make sure the request really comes from Telegram
function userFrom(initData) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');
  const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const sign = crypto.createHmac('sha256', secret).update(check).digest();
  const given = Buffer.from(hash || '', 'hex');
  // constant-time comparison: the response time does not reveal how much of the signature matched
  const valid = given.length === sign.length && crypto.timingSafeEqual(given, sign);
  const fresh = Date.now() / 1000 - params.get('auth_date') < 86400;
  return valid && fresh ? String(JSON.parse(params.get('user')).id) : null;
}

// Styles and scripts of the page. Only the files found at startup are served,
// so a request path can never point outside of these folders.
const TYPES = { css: 'text/css', js: 'text/javascript' };

const ASSETS = new Set(['/i18n.js', '/dancer.js',
  ...['css', 'js', 'vendor'].flatMap((dir) => fs.readdirSync(file('public/' + dir)).map((name) => `/${dir}/${name}`))]);

const startWeb = () => http.createServer((req, res) => {
  const asset = req.url.split('?')[0];
  if (req.method === 'GET' && ASSETS.has(asset)) {
    // no-cache: after an update the page must not run with files of the previous version;
    // a library has its version in the name, so the browser may keep it
    const cache = asset.startsWith('/vendor/') ? 'max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': `${TYPES[asset.split('.').pop()]}; charset=utf-8`, 'Cache-Control': cache });
    return fs.createReadStream(file('public' + asset)).pipe(res);
  }
  // the optional mascot model is a local file that is not kept in the repository
  if (req.method === 'GET' && req.url.split('?')[0] === '/mascot.glb') {
    const model = file('public/mascot.glb');
    if (!fs.existsSync(model)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Cache-Control': 'max-age=86400' });
    return fs.createReadStream(model).pipe(res);
  }
  if (req.method === 'POST' && req.url === '/events') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
    req.on('end', () => {
      try {
        const user = userFrom(JSON.parse(body).initData);
        if (!user) return res.writeHead(401).end();
        if (!requestLimit.take(user)) return res.writeHead(429).end();
        subscribe(user, res);
      } catch (e) { console.error(e.message); res.writeHead(400).end(); }
    });
    return;
  }
  if (req.method === 'POST' && req.url === '/api') {
    let body = '';
    req.setEncoding('utf8'); // a letter must not be split between two chunks
    req.on('data', (c) => { body += c; if (body.length > 500000) req.destroy(); }); // a full list of advice fits
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const user = userFrom(data.initData);
        if (!user) return res.writeHead(401).end();
        const limit = data.action === 'translate' ? translateLimit : requestLimit;
        if (!limit.take(user)) return res.writeHead(429).end();
        if (data.action === 'list') {
          const code = JSON.parse(new URLSearchParams(data.initData).get('user')).language_code;
          if (greet(user, code)) {
            enqueue(user, () => setChatLang(user));
            reportNewUser(user, db[user].lang).catch((e) => console.error(e.message));
          }
        }
        seen(user);
        // the device already shows this version: there is nothing to send
        const same = data.action === 'list' && !data.offset && data.version && data.version === versionOf(user, data.tz);
        const result = same ? { same: true }
          : data.action === 'feedback'
          ? await sendFeedback(JSON.parse(new URLSearchParams(data.initData).get('user')), data.text)
          : data.action === 'calendar' ? calendarInfo(user, data.tz)
          : data.action === 'stats' ? userStatsData(user, data.tz)
          : data.action === 'search' ? { found: searchTasks(user, data.tz, data.text) }
          : data.action === 'translate' ? { text: await toEnglish(data.text, { user }) }
          : apply(user, data);
        if (data.action === 'settings' && LANGS.includes(data.lang)) enqueue(user, () => setChatLang(user));
        if (result.tasks) {
          result.version = versionOf(user);
          if (data.action !== 'list') announce(user); // tell the other devices
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (e) { console.error(e.message); res.writeHead(400).end(); }
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(file('public/index.html')).pipe(res);
}).listen(PORT, () => console.log(`Сервер запущен, порт ${PORT}, сборка ${BUILD}`));

module.exports = { startWeb };
