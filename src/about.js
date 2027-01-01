// The project site from docs/ at /about/: what a browser that is not signed in is shown.
// The folder is also published elsewhere as it is, so the line about /web is added here, not in the file.
const fs = require('fs');
const { LANGS, translator } = require('../public/i18n');
const { file } = require('./config');

const TYPES = { png: 'image/png', gif: 'image/gif' };
// only the pictures found at startup are served besides the page
// an installation without the folder still starts: it has no site
const NAMES = fs.existsSync(file('docs')) ? fs.readdirSync(file('docs')) : [];
const PICTURES = new Set(NAMES.filter((name) => TYPES[name.split('.').pop()]));
const LINES = Object.fromEntries(LANGS.map((lang) => [lang, translator(lang)('webGate')]));
// the line follows the language chosen on the page
const BANNER = `<p id="signin" style="text-align:center;font-weight:bold;padding:0 16px"></p>
<script>{
const lines = ${JSON.stringify(LINES)};
const line = document.getElementById('signin');
const say = () => { line.textContent = lines[document.documentElement.lang] || lines.en; };
document.body.prepend(line);
new MutationObserver(say).observe(document.documentElement, { attributeFilter: ['lang'] });
say();
}</script>
`;

// answers a GET of the site; false if the address is not a part of it
function about(path, res) {
  if (path === '/about') return res.writeHead(301, { Location: '/about/' }).end(), true;
  if (!path.startsWith('/about/')) return false;
  const name = path.slice('/about/'.length);
  if (!name && NAMES.includes('index.html')) {
    const page = fs.readFileSync(file('docs/index.html'), 'utf8').replace('</body>', () => BANNER + '</body>');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(page);
  } else if (PICTURES.has(name)) {
    res.writeHead(200, { 'Content-Type': TYPES[name.split('.').pop()], 'Cache-Control': 'max-age=86400' });
    fs.createReadStream(file('docs/' + name)).pipe(res);
  } else res.writeHead(404).end();
  return true;
}

module.exports = { about };
