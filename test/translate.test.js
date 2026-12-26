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
