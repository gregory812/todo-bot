// The server as a whole: a copy of the project is started with a fake Telegram.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 20000 + (process.pid % 20000);
const MOCK = `
const send = (result) => ({ json: async () => ({ ok: true, result }) });
let backup, step = 0;
global.fetch = async (url, options) => {
  const method = url.split('/').pop();
  if (url.includes('/file/')) return { ok: true, text: async () => backup };
  if (method === 'sendDocument') backup ??= await options.body.get('document').text();
  if (method === 'getFile') return send({ file_path: 'b.json' });
  if (method === 'getUpdates') {
    const chat = { id: 5, type: 'private' }, from = { id: 5, language_code: 'uk' };
    const update = (body) => send([{ update_id: ++step, ...body }]);
    const next = await new Promise((resolve) => process.once('message', resolve));
    if (next === 'backup') return update({ message: { chat, from, text: '/backup' } });
    if (typeof next === 'object') return update(next);
    if (next === 'file') return update({ message: { chat, from, document: { file_id: 'f', file_size: 100, file_name: 'b.json' } } });
    return update({ callback_query: { id: '1', data: 'restore', from, message: { message_id: 1, chat } } });
  }
  if (typeof options?.body === 'string') process.send({ method, ...JSON.parse(options.body) });
  return send({ message_id: 1 });
};`;

// stops the server and waits for it to exit: Windows cannot remove the folder of a running process
async function stop(server) {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exited = new Promise((resolve) => server.once('exit', resolve));
  server.kill();
  await exited;
}
const remove = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

test('new user, undo, versions and restore from a backup', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['server.js', 'storage.js', 'tasks.js', 'dates.js', 'translate.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  fs.writeFileSync(path.join(dir, 'mock.js'), MOCK);
  const server = spawn(process.execPath, ['-r', './mock.js', 'server.js'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
    env: { ...process.env, BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64), SERVER_PORT: String(PORT) } });
  t.after(async () => { await stop(server); remove(dir); });
  await new Promise((resolve) => server.stdout.once('data', resolve));

  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: '{"id":5,"language_code":"uk"}' });
  const secret = crypto.createHmac('sha256', 'WebAppData').update('x').digest();
  params.set('hash', crypto.createHmac('sha256', secret).update([...params].map(([k, v]) => `${k}=${v}`).sort().join('\n')).digest('hex'));
  const api = async (action, extra, initData = params.toString()) => {
    const r = await fetch(`http://localhost:${PORT}/api`, { method: 'POST', body: JSON.stringify({ initData, action, ...extra }) });
    return r.status === 200 ? r.json() : r.status;
  };
  const names = (data) => data.tasks.map((x) => x.name);
  const chat = async (what) => { server.send(what); await new Promise((r) => setTimeout(r, 400)); };

  // every style and script of the page is served with its own content type
  const page = await (await fetch(`http://localhost:${PORT}/`)).text();
  const assets = [...page.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(assets.length > 2);
  assets.push('/vendor/three-r128.min.js', '/vendor/GLTFLoader-r128.js'); // loaded later, by the mascot
  for (const asset of assets) {
    const r = await fetch(`http://localhost:${PORT}${asset}`);
    const type = asset.endsWith('.css') ? 'text/css' : 'text/javascript';
    assert.equal(r.headers.get('content-type'), `${type}; charset=utf-8`, asset);
    assert.equal(await r.text(), fs.readFileSync(path.join(dir, 'public', asset), 'utf8'), asset);
  }

  assert.equal(await api('list', {}, 'hash=bad'), 401);
  const first = await api('list');
  assert.equal(first.lang, 'uk');
  assert.equal(first.tasks.length, 3);
  assert.deepEqual(await api('list', { version: first.version }), { same: true });

  const added = await api('add', { name: 'Bread' });
  assert.notEqual(added.version, first.version);
  assert.equal((await api('undo')).tasks.length, 3);
  assert.equal((await api('redo')).tasks.length, 4);

  // statistics endpoint reflects list state and completed tasks
  const statsBefore = await api('stats');
  assert.equal(statsBefore.doneToday, 0);
  assert.equal(statsBefore.total, 0);
  assert.equal(statsBefore.streak, 0);
  assert.equal(statsBefore.list.open, 4);
  assert.equal(statsBefore.weekdays.length, 7);

  const bread = added.tasks.find((x) => x.name === 'Bread');
  await api('toggle', { id: bread.id });
  const statsAfter = await api('stats');
  assert.equal(statsAfter.doneToday, 1);
  assert.equal(statsAfter.week, 1);
  assert.equal(statsAfter.month, 1);
  assert.equal(statsAfter.total, 1);
  assert.equal(statsAfter.streak, 1);
  assert.equal(statsAfter.bestStreak, 1);
  assert.equal(statsAfter.activeDays, 1);
  assert.equal(statsAfter.average, 1);
  assert.deepEqual(statsAfter.best, { date: statsAfter.today, count: 1 });
  assert.equal(statsAfter.list.open, 3);
  await api('toggle', { id: bread.id });

  // a task added on a future day can get a time there, but stays on that day
  const planned = (await api('add', { name: 'Call', offset: 2 })).tasks.find((x) => x.name === 'Call');
  const timed = await api('schedule', { id: planned.id, time: '18:30', date: '2000-01-01', offset: 2 });
  const call = timed.tasks.find((x) => x.id === planned.id);
  assert.deepEqual([call.time, call.date], ['18:30', planned.date]);
  // a task that is not planned for that day is left alone
  const other = await api('schedule', { id: added.tasks[0].id, time: '10:00', offset: 2 });
  assert.equal(other.tasks.find((x) => x.id === added.tasks[0].id).time, undefined);
  await api('delete', { id: planned.id });

  // chat: a dated task, the buttons of a reminder and a forwarded message
  const sent = [];
  server.on('message', (m) => sent.push(m));
  await api('list', { tz: 'UTC' });
  const from = { id: 5, language_code: 'uk' }, room = { id: 5, type: 'private' };
  await chat({ message: { chat: room, from, text: '/add Dentist tomorrow 10:00' } });
  const dentist = (await api('list')).tasks.find((x) => x.name === 'Dentist');
  assert.ok(dentist.date && dentist.deferred);

  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const today = new Date().toISOString().slice(0, 10);
  const press = async (action, id) => {
    await chat({ callback_query: { id: '2', from, data: `rem:${action}:${today}:${id}`, message: { message_id: 7, chat: room, text: 'x' } } });
  };
  const task = async (name) => (await api('list', { tz: 'UTC' })).tasks.find((x) => x.name === name);
  const pill = (await api('add', { name: 'Pill', time: now, tz: 'UTC' })).tasks.find((x) => x.name === 'Pill');
  await press('hour', pill.id);
  assert.equal((await task('Pill')).done, false);
  await press('done', pill.id);
  assert.equal((await task('Pill')).done, true);
  await press('done', pill.id); // a second press does not uncheck
  assert.equal((await task('Pill')).done, true);
  const move = (await api('add', { name: 'Move' })).tasks.find((x) => x.name === 'Move');
  await press('day', move.id);
  assert.ok((await task('Move')).date > today);
  await api('repeat', { id: pill.id, every: 1 });
  await api('toggle', { id: pill.id });
  await press('day', pill.id);
  assert.equal((await task('Pill')).every, 1);

  const forwarded = { message_id: 8, chat: room, from, forward_origin: { type: 'hidden_user' }, text: 'Call the bank\nabout the card' };
  await chat({ message: forwarded });
  assert.ok(sent.some((m) => m.reply_parameters?.message_id === 8));
  assert.equal(await task('Call the bank'), undefined);
  await chat({ callback_query: { id: '3', from, data: 'forward', message: { message_id: 9, chat: room, reply_to_message: forwarded } } });
  assert.equal((await task('Call the bank')).note, forwarded.text);
  await chat({ callback_query: { id: '4', from, data: 'forward', message: { message_id: 9, chat: room, reply_to_message: forwarded } } });
  assert.equal(names(await api('list')).filter((x) => x === 'Call the bank').length, 1);

  const found = (await api('search', { text: 'bank', tz: 'UTC' })).found;
  assert.deepEqual(found.map((x) => [x.name, x.status]), [['Call the bank', 'open']]);
  await chat({ message: { chat: room, from, text: '/find pill' } });
  assert.ok(sent.some((m) => m.text?.includes('Pill')));
  await api('early', { id: pill.id, early: 60 });
  assert.equal((await task('Pill')).early, 60);
  assert.equal((await api('settings', { digest: '08:30' })).digest, '08:30');

  // the "+" of a task and the places on tap cannot both be off
  const ways = async (data) => { const r = await api('settings', data); return [r.plus, r.tapPlaces]; };
  assert.deepEqual(await ways({ plus: false }), [false, true]);
  assert.deepEqual(await ways({ tapPlaces: false }), [true, false]);
  assert.deepEqual(await ways({ plus: false }), [false, true]);
  assert.deepEqual(await ways({ plus: true }), [true, true]);

  await chat('backup');
  await api('delete', { id: added.tasks.at(-1).id });
  await chat('file');
  await chat('confirm');
  assert.ok(names(await api('list')).includes('Bread'));
});
