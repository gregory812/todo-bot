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

test('an advice stays in the database until it is sent', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  let answer;
  const realFetch = global.fetch;
  global.fetch = () => new Promise((resolve) => { answer = () => resolve({ json: async () => ({ ok: true, result: {} }) }); });
  t.after(() => { global.fetch = realFetch; });

  const { storage } = require(path.join(dir, 'src', 'users'));
  const { sendTips } = require(path.join(dir, 'src', 'advice'));
  // advice is sent only in the daytime: a zone where it is about noon now
  const shift = 12 - new Date().getUTCHours();
  const tz = `Etc/GMT${shift > 0 ? '-' : '+'}${Math.abs(shift)}`;
  storage.saveUser('1', { tasks: [], tz, tipEvery: 1, tipSentAt: Date.now() - 2 * 86400000 });

  await sendTips();
  const [item] = storage.loadOutbox();
  assert.ok(item.message.text.startsWith('💡 '));
  assert.ok(storage.loadUser('1').tipSentAt > Date.now() - 60000);
  await new Promise((resolve) => setTimeout(resolve, 100));
  answer();
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(storage.loadOutbox(), []);
});

test('a message is tried again after a network error, not after a refusal', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  let online = false;
  const sent = [];
  const realFetch = global.fetch;
  global.fetch = async (url, options) => {
    const { text } = JSON.parse(options.body);
    if (text === 'refused') return { json: async () => ({ ok: false, error_code: 403, description: 'blocked' }) };
    if (!online) throw new Error('fetch failed');
    sent.push(text);
    return { json: async () => ({ ok: true, result: {} }) };
  };
  t.after(() => { global.fetch = realFetch; });
  const { storage } = require(path.join(dir, 'src', 'users'));
  const { resend } = require(path.join(dir, 'src', 'outbox'));
  storage.addOutbox('1', { at: Date.now(), message: { chat_id: '1', text: 'refused' } });
  storage.addOutbox('2', { at: Date.now(), message: { chat_id: '2', text: 'later' } });

  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const run = async (ms) => {
    for (let passed = 0; passed < ms; passed += 100) {
      t.mock.timers.tick(100);
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  resend(Date.now());
  await run(2000);
  assert.deepEqual(storage.loadOutbox().map((i) => i.message.text), ['later']);
  online = true;
  await run(62000);
  assert.deepEqual(sent, ['later']);
  assert.deepEqual(storage.loadOutbox(), []);
});
