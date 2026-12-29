// Mailed messages that were not sent are sent after a restart
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('a message stays in the database until it is sent, an old one is dropped', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  const sent = [];
  const realFetch = global.fetch;
  global.fetch = async (url, options) => {
    sent.push(JSON.parse(options.body).text);
    return { json: async () => ({ ok: true, result: {} }) };
  };
  t.after(() => { global.fetch = realFetch; });

  const { storage } = require(path.join(dir, 'src', 'users'));
  const { resend } = require(path.join(dir, 'src', 'outbox'));
  const now = Date.now();
  storage.addOutbox('1', { at: now - 2 * 3600000, message: { chat_id: '1', text: 'old' } });
  storage.addOutbox('1', { at: now, message: { chat_id: '1', text: 'fresh' } });

  for (const text of ['part 1', 'part 2']) {
    storage.addOutbox('2', { at: now, priority: 2, group: 'digest:2', message: { chat_id: '2', text } });
  }

  resend(now);
  assert.equal(storage.loadOutbox().length, 3); // still there while being sent
  await new Promise((resolve) => setTimeout(resolve, 2000));
  assert.deepEqual(sent.sort(), ['fresh', 'part 1', 'part 2']);
  assert.deepEqual(storage.loadOutbox(), []);
});
