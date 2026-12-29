const test = require('node:test');
const assert = require('node:assert/strict');
const { toEnglish } = require('../translate');

const reply = (status, text) => async () => ({ json: async () => ({ responseStatus: status, responseData: { translatedText: text } }) });

test('translates Cyrillic names and remembers the result', async () => {
  assert.equal(await toEnglish('Бег', { request: reply(200, 'Running') }), 'Running');
  assert.equal(await toEnglish('Бег', { request: reply(429, '') }), 'Running');
});

test('returns null for Latin names, used up limit and network errors', async () => {
  assert.equal(await toEnglish('Run', { request: reply(200, 'x') }), null);
  assert.equal(await toEnglish('Сон', { request: reply(429, 'MYMEMORY WARNING: limit') }), null);
  assert.equal(await toEnglish('Чай', { request: reply(200, 'MYMEMORY WARNING: limit') }), null);
  assert.equal(await toEnglish('Дом', { request: async () => { throw new Error('offline'); } }), null);
});

test('each user has a daily limit, remembered names are free', async () => {
  const sent = [];
  const request = async (url) => { sent.push(url); return reply(200, 'ok')(); };
  const name = (i) => 'ы'.repeat(98) + String(i).padStart(2, '0'); // 100 characters
  const day = Date.parse('2026-01-01T12:00:00Z');
  const ask = (i, user = '1', now = day) => toEnglish(name(i), { user, request, now });
  for (let i = 0; i < 10; i++) assert.equal(await ask(i), 'ok');
  assert.equal(await ask(10), null); // used up: the service is not asked
  assert.equal(sent.length, 10);
  assert.equal(await ask(0), 'ok'); // remembered
  assert.equal(await ask(11, '2'), 'ok'); // others are not affected
  assert.equal(await ask(10, '1', day + 86400000), 'ok'); // the next day
});
