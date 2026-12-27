// Sync between devices
const crypto = require('crypto');
const { db, useZone, today, prefs } = require('./users');
const { list } = require('./list');

// Sync between devices. The version is a fingerprint of everything a device shows for today:
// it changes with the list, the settings and the day.
function versionOf(user, tz) {
  useZone(user, tz);
  return crypto.createHash('sha1').update(JSON.stringify([today(), list(user), prefs(db[user]), db[user].plans])).digest('base64url').slice(0, 12);
}

// every open app holds one connection, through which it learns the current version
const streams = new Map(); // user -> Set of responses

function announce(user) {
  const open = streams.get(user);
  if (!open) return;
  const version = versionOf(user);
  for (const res of open) res.write(version + '\n');
}

// empty lines keep the idle connections from being cut off on the way
setInterval(() => { for (const open of streams.values()) for (const res of open) res.write('\n'); }, 25000);

function subscribe(user, res) {
  const open = streams.get(user) || new Set();
  if (open.size >= 5) { const [oldest] = open; open.delete(oldest); oldest.end(); } // forgotten tabs
  streams.set(user, open.add(res));
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.write(versionOf(user) + '\n');
  res.on('close', () => {
    open.delete(res);
    if (!open.size && streams.get(user) === open) streams.delete(user);
  });
}

module.exports = { versionOf, announce, subscribe };
