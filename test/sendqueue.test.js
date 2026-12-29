const test = require('node:test');
const assert = require('node:assert');
const { createSendQueue, PRIORITY } = require('../src/sendqueue');

// moves the mocked clock forward in small steps, letting promises settle in between
async function run(t, ms) {
  for (let i = 0; i < ms; i += 10) {
    t.mock.timers.tick(10);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e9 });
  const send = createSendQueue();
  const sent = [];
  const post = (chat, priority = PRIORITY.digest, name = chat) =>
    send(chat, priority, async () => { sent.push({ name, at: Date.now() }); });
  return { send, sent, post };
}

test('no more than 25 requests a second in all', async (t) => {
  const { sent, post } = setup(t);
  for (let i = 0; i < 100; i++) post(i);
  await run(t, 1000);
  assert.ok(sent.length >= 20 && sent.length <= 26, `sent ${sent.length}`);
  await run(t, 4000);
  assert.strictEqual(sent.length, 100);
});

test('one chat gets a short burst, then one message a second, and others do not wait for it', async (t) => {
  const { sent, post } = setup(t);
  for (let i = 0; i < 5; i++) post('a', PRIORITY.digest, `a${i}`);
  post('b');
  await run(t, 500);
  assert.deepStrictEqual(sent.map((x) => x.name), ['a0', 'a1', 'a2', 'b']);
  await run(t, 2500);
  assert.deepStrictEqual(sent.map((x) => x.name), ['a0', 'a1', 'a2', 'b', 'a3', 'a4']);
  assert.ok(sent[5].at - sent[4].at >= 900);
});

test('replies are not held back by the limit of one chat', async (t) => {
  const { sent, post } = setup(t);
  for (let i = 0; i < 6; i++) post('a', PRIORITY.reply);
  await run(t, 300);
  assert.strictEqual(sent.length, 6);
});

test('a reply goes ahead of a mailing', async (t) => {
  const { sent, post } = setup(t);
  for (let i = 0; i < 50; i++) post(i);
  post('reminder', PRIORITY.reminder);
  post('reply', PRIORITY.reply);
  await run(t, 200);
  assert.deepStrictEqual(sent.slice(1, 3).map((x) => x.name), ['reply', 'reminder']);
});

test('after 429 the queue waits and sends the same message again', async (t) => {
  const { send, sent, post } = setup(t);
  const tries = [];
  const result = send('a', PRIORITY.digest, async () => {
    tries.push(Date.now());
    if (tries.length === 1) throw Object.assign(new Error('Too Many Requests'), { retryAfter: 3 });
    return 'ok';
  });
  post('b');
  await run(t, 2900);
  assert.strictEqual(tries.length, 1);
  assert.strictEqual(sent.length, 0);
  await run(t, 500);
  assert.strictEqual(await result, 'ok');
  assert.ok(tries[1] - tries[0] >= 3000);
  assert.strictEqual(sent.length, 1);
});

test('other errors are not repeated and do not stop the queue; endless 429 gives up', async (t) => {
  const { send, sent, post } = setup(t);
  let blocked = 0;
  let flood = 0;
  const a = assert.rejects(send('a', PRIORITY.digest, async () => { blocked++; throw new Error('bot was blocked'); }), /blocked/);
  const b = assert.rejects(send('b', PRIORITY.digest, async () => { flood++; throw Object.assign(new Error('flood'), { retryAfter: 1 }); }), /flood/);
  post('c');
  await run(t, 10000);
  await Promise.all([a, b]);
  assert.strictEqual(blocked, 1);
  assert.strictEqual(flood, 6);
  assert.strictEqual(sent.length, 1);
});
