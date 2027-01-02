// Own list templates of a user
const crypto = require('crypto');
const { cleanItems, copyBlock } = require('../tasks');
const { db, save, useZone, atomic } = require('./users');
const { list } = require('./list');

const MAX = 20;
const ITEMS = 50;

function templates(user, data) {
  return atomic(user, () => {
    useZone(user, data.tz);
    const tasks = list(user);
    const u = db[user];
    let all = u.templates || [];
    if (data.action === 'templateSave') {
      const block = copyBlock(tasks, data.id);
      if (!block.length) return { templates: all };
      if (block.length > ITEMS) return { error: 'templateLong' };
      const items = cleanItems(block);
      // saving under the same name replaces the template
      const others = all.filter((x) => x.name !== items[0].name);
      if (others.length >= MAX) return { error: 'templatesFull' };
      all = u.templates = [...others, { id: crypto.randomUUID(), name: items[0].name, items }];
      save(user);
    }
    if (data.action === 'templateDelete') {
      all = u.templates = all.filter((x) => x.id !== data.template);
      save(user);
    }
    return { templates: all };
  });
}

module.exports = { templates };
