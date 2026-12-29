// The periodic jobs check only the users whose time has come, and do not miss it
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('reminders: a start, a new time, a snooze, a new zone and midnight', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T10:00:00Z') });
  const sent = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    sent.push(JSON.parse(options.body).text);
    return { json: async () => ({ ok: true, result: {} }) };
  });
  const { storage, db, save, useZone } = require(path.join(dir, 'src', 'users'));
  const { remind } = require(path.join(dir, 'src', 'reminders'));
  const at = async (time) => {
    t.mock.timers.setTime(Date.parse(time));
    await remind();
    await new Promise((resolve) => setImmediate(resolve));
    return sent.splice(0);
  };
  const task = (name, time) => ({ id: name, name, level: 0, daily: true, done_on: null, time });
  // saved before the start of the job
  storage.saveUser('1', { tz: 'UTC', tasks: [task('saved', '10:05')] });

  assert.deepEqual(await at('2026-06-01T10:00:00Z'), []);
  assert.deepEqual(await at('2026-06-01T10:05:10Z'), ['⏰ 10:05 — saved']);

  useZone('1');
  db['1'].tasks.push(task('new', '10:07'));
  save('1');
  assert.deepEqual(await at('2026-06-01T10:06:00Z'), []);
  assert.deepEqual(await at('2026-06-01T10:07:20Z'), ['⏰ 10:07 — new']);

  db['1'].snoozed = [{ id: 'new', at: Date.parse('2026-06-01T11:07:00Z') }];
  save('1');
  assert.deepEqual(await at('2026-06-01T11:06:00Z'), []);
  assert.deepEqual(await at('2026-06-01T11:07:30Z'), ['⏰ 10:07 — new']);

  useZone('1', 'Europe/Kyiv'); // UTC+3 in summer
  db['1'].tasks = [task('night', '00:10')];
  save('1');
  assert.deepEqual(await at('2026-06-01T20:59:00Z'), []);
  assert.deepEqual(await at('2026-06-01T21:10:05Z'), ['⏰ 00:10 — night']);
  // exactly a day later without rounds in between: the clock shows the same minute
  assert.deepEqual(await at('2026-06-02T21:10:05Z'), ['⏰ 00:10 — night']);
});
