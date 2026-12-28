// Third-party libraries of the page. The server downloads each file once and then serves its own copy.
const fs = require('fs');
const { file } = require('./config');

// the version is a part of the name, so a new version is a new file
const VENDOR = {
  '/vendor/three-r128.min.js': 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  '/vendor/GLTFLoader-r128.js': 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js',
};
const local = (asset) => file('public' + asset);
const pending = new Map(); // downloads in progress

function download(asset) {
  if (fs.existsSync(local(asset))) return Promise.resolve();
  if (!pending.has(asset)) {
    pending.set(asset, (async () => {
      const r = await fetch(VENDOR[asset], { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(file('public/vendor'), { recursive: true });
      // written aside first, so that a half of a file is never served
      fs.writeFileSync(local(asset) + '.tmp', body);
      fs.renameSync(local(asset) + '.tmp', local(asset));
    })().catch((e) => console.error(`${asset}: ${e.message}`)).finally(() => pending.delete(asset)));
  }
  return pending.get(asset);
}

// until there is a local copy, the browser is sent to the original address
function serveVendor(asset, res) {
  if (!fs.existsSync(local(asset))) {
    download(asset);
    return res.writeHead(302, { Location: VENDOR[asset], 'Cache-Control': 'no-store' }).end();
  }
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'max-age=31536000, immutable' });
  return fs.createReadStream(local(asset)).pipe(res);
}

const downloadVendor = () => Promise.all(Object.keys(VENDOR).map(download));

module.exports = { VENDOR, serveVendor, downloadVendor };
