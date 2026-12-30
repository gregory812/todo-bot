// The history is stored compressed, and records written by earlier versions are converted
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const openStorage = require('../storage');

const key = 'a'.repeat(64);
const sealOld = (value, owner) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv).setAAD(Buffer.from(owner));
  const data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  return 'v1:' + Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
};

test('old history records are read, then converted, also after an interruption', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const file = path.join(dir, 'tasks.db');
  const tasks = Array.from({ length: 30 }, (_, i) => ({ id: 't' + i, name: 'task ' + i, daily: true, done_on: null }));
  const days = Array.from({ length: 5 }, (_, i) => `2026-01-0${i + 1}`);
  const undo = { undo: [{ tasks: JSON.stringify(tasks) }], redo: [] };

  let storage = openStorage(file, key);
  storage.saveUser('1', { tasks });
  const sql = new DatabaseSync(file);
  for (const d of days) sql.prepare('INSERT INTO log VALUES (?, ?, ?)').run('1', d, sealOld(tasks, `1/${d}`));
  sql.prepare('INSERT INTO history VALUES (?, ?)').run('1', sealOld(undo, '1/history'));
  const old = () => sql.prepare("SELECT (SELECT COUNT(*) FROM log WHERE tasks GLOB 'v1:*') + (SELECT COUNT(*) FROM history WHERE data GLOB 'v1:*') AS n").get().n;
  const size = () => sql.prepare('SELECT (SELECT IFNULL(SUM(LENGTH(tasks)), 0) FROM log) + (SELECT IFNULL(SUM(LENGTH(data)), 0) FROM weeks) AS n').get().n;
  const before = size();

  assert.deepEqual(storage.loadLog('1')[days[0]], tasks);
  storage.compressOld(undefined, 2); // stopped after the first portion
  assert.equal(old(), 1); // the days of one user are moved together, the undo history is next
  storage = openStorage(file, key);
  for (let at; (at = storage.compressOld(at, 2)) !== null;);
  assert.equal(old(), 0);
  assert.ok(size() < before / 8);
  assert.equal(storage.shrink(0), false);
  assert.equal(storage.shrink(), true);
  assert.deepEqual(storage.loadUser('1').log, Object.fromEntries(days.map((d) => [d, tasks])));
  assert.deepEqual(storage.loadHistory('1'), undo);

  storage.saveDay('1', '2026-02-01', tasks);
  assert.equal(old(), 0); // new records are compressed at once
  sql.close();
});

test('history is stored by weeks, and day rows of an earlier version are moved on the next change', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const file = path.join(dir, 'tasks.db');
  const storage = openStorage(file, key);
  const sql = new DatabaseSync(file);
  const count = (table) => sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  const day = (name) => [{ id: name }];

  storage.saveDay('1', '2026-01-04', day('sunday'));
  storage.saveDay('1', '2026-01-05', day('monday'));
  storage.saveDay('1', '2026-01-11', day('next sunday'));
  assert.equal(count('weeks'), 2);
  storage.saveDay('1', '2026-01-04');
  assert.equal(count('weeks'), 1); // an empty week is removed

  const insert = sql.prepare('INSERT INTO log VALUES (?, ?, ?)');
  insert.run('1', '2026-01-05', sealOld(day('changed'), '1/2026-01-05')); // newer than the week
  insert.run('1', '2025-12-31', sealOld(day('new year'), '1/2025-12-31'));
  insert.run('1', '2025-12-30', 'v1:broken');
  t.mock.method(console, 'warn', () => {});
  storage.saveDay('1', '2026-01-06', day('tuesday'));
  assert.equal(count('log'), 1); // the unreadable row is kept
  sql.exec('DELETE FROM log');
  assert.deepEqual(storage.loadLog('1'), {
    '2025-12-31': day('new year'), '2026-01-05': day('changed'),
    '2026-01-06': day('tuesday'), '2026-01-11': day('next sunday'),
  });

  storage.replaceLog('1', { '2026-03-01': day('restored') });
  assert.deepEqual(storage.loadLog('1'), { '2026-03-01': day('restored') });
  assert.equal(storage.loadLog('2')['2026-03-01'], undefined);
  sql.close();
});

test('tasks.json of an earlier version is imported with its history', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  const json = path.join(dir, 'tasks.json');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  t.mock.method(console, 'log', () => {});
  const log = { '2026-01-01': [{ id: 'a' }] };
  fs.writeFileSync(json, JSON.stringify({ 1: { tasks: [], log } }));
  const storage = openStorage(':memory:', key);
  storage.importJson(json, '2026-01-02');
  assert.deepEqual(storage.loadUser('1').log, log);
});
