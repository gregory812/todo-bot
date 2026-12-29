const test = require('node:test');
const assert = require('node:assert/strict');
const { createLimit } = require('../src/limit');
const { createExpiringMap } = require('../src/expiring');

test('the request limit is per user and refills with time', () => {
  const limit = createLimit({ burst: 3, perSecond: 2 });
  for (let i = 0; i < 3; i++) assert.equal(limit.take('1', 0), true);
  assert.equal(limit.take('1', 0), false);
  assert.equal(limit.take('2', 0), true); // others are not affected
  assert.equal(limit.take('1', 500), true); // one request has come back
  assert.equal(limit.take('1', 500), false);
  limit.sweep(60000);
  assert.equal(limit.size(), 0);
});

test('a waiting entry is forgotten after its lifetime', () => {
  const map = createExpiringMap(1000);
  map.set('1', 'file', 0);
  assert.equal(map.get('1', 999), 'file');
  assert.equal(map.get('1', 1000), undefined);
  map.sweep(1000);
  assert.equal(map.size(), 0);
});
