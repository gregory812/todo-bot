const test = require('node:test');
const assert = require('node:assert/strict');
const { formatter } = require('../dates');

test('a formatter is made once for the same options', () => {
  const kyiv = formatter('en-CA', { timeZone: 'Europe/Kyiv' });
  assert.equal(formatter('en-CA', { timeZone: 'Europe/Kyiv' }), kyiv);
  assert.notEqual(formatter('en-CA', { timeZone: 'UTC' }), kyiv);
  assert.equal(kyiv.format(Date.UTC(2026, 11, 26, 23)), '2026-12-27');
  assert.throws(() => formatter('en-US', { timeZone: 'Nowhere/City' }), RangeError);
});
