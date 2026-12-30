// WAL mode and the copy of the database
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const openStorage = require('../storage');

const key = 'a'.repeat(64);

test('the database uses WAL and its copy is complete and readable', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  const dbFile = path.join(dir, 'tasks.db');
  const dest = path.join(dir, 'backup', 'tasks.db');
  const storage = openStorage(dbFile, key);
  storage.saveUser('1', { tasks: [{ id: 'a' }] });
  const mode = new DatabaseSync(dbFile);
  assert.equal(mode.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  mode.close();

  assert.equal(storage.copyTo(dest), true);
  assert.deepEqual(openStorage(dest, key).loadData('1'), { tasks: [{ id: 'a' }] });

  // the next copy replaces the previous one; without free space the previous one stays
  storage.saveUser('2', { tasks: [] });
  assert.equal(storage.copyTo(dest, 0), false);
  assert.equal(openStorage(dest, key).loadData('2'), null);
  assert.equal(storage.copyTo(dest), true);
  assert.deepEqual(openStorage(dest, key).loadData('2'), { tasks: [] });
  assert.equal(fs.existsSync(dest + '.tmp'), false);
});

test('a new copy is sent to the owner, one message per day of the week', async (t) => {
  process.env.BOT_TOKEN ||= 'x';
  process.env.DATA_KEY ||= key;
  const { sendCopy } = require('../src/dbcopy');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.method(console, 'error', () => {});
  const dest = path.join(dir, 'tasks.db');
  const stateFile = path.join(dir, 'sent.json');
  const calls = [];
  let fail;
  const call = async (method, body) => {
    calls.push(method);
    if (fail) { const e = new Error(fail); fail = undefined; throw e; }
    if (method === 'sendDocument') assert.equal(body.get('document').size, 4);
    return { message_id: 7 };
  };
  const send = () => sendCopy({ dest, stateFile, chat: '1', call });
  const copy = (date) => { fs.writeFileSync(dest, 'data'); fs.utimesSync(dest, new Date(date), new Date(date)); };

  await send(); // there is no copy yet
  copy('2026-01-05T10:00:00Z');
  await send();
  await send(); // the same copy is not sent twice
  copy('2026-01-12T10:00:00Z'); // a week later
  fail = 'Too Many Requests';
  await send();
  await send(); // tried again
  copy('2026-01-19T10:00:00Z');
  fail = 'Bad Request: message to edit not found';
  await send();
  assert.deepEqual(calls, ['sendDocument', 'editMessageMedia', 'editMessageMedia', 'editMessageMedia', 'sendDocument']);
});
