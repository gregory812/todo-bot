// Automatic backups and restoring
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('a user who blocked the bot is not tried again the same day', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  let calls = 0;
  const realFetch = global.fetch;
  global.fetch = async () => {
    calls++;
    return { json: async () => ({ ok: false, error_code: 403, description: 'bot was blocked' }) };
  };
  t.after(() => { global.fetch = realFetch; });
  // the automatic backup is sent after 9 o'clock: a zone where it is about noon now
  const shift = 12 - new Date().getUTCHours();
  const tz = `Etc/GMT${shift > 0 ? '-' : '+'}${Math.abs(shift)}`;
  const { storage } = require(path.join(dir, 'src', 'users'));
  storage.saveUser('1', { tasks: [{ id: 'a', name: 'A', level: 0 }], tz, backup: 1 });
  const { autoBackup } = require(path.join(dir, 'src', 'backup'));
  t.mock.method(console, 'error', () => {});

  await autoBackup();
  await autoBackup();
  assert.equal(calls, 1);
});
