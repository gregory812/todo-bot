// Mailed messages are kept in the database until Telegram has answered, so a restart does not lose them
const { storage } = require('./users');
const { tg } = require('./telegram');
const { PRIORITY } = require('./sendqueue');

const OLD = 3600000; // after a longer time a message is of no use

// Call inside the transaction that marks the messages as sent. "group": the messages of one group
// are parts of one text.
const keep = (user, messages, priority, group) => messages.map((message) => {
  const item = { at: Date.now(), priority, group, message };
  return { ...item, id: storage.addOutbox(user, item) };
});

// One after another. A refused message is not repeated, and the parts after it are dropped.
// Not through the queue of the user: his commands must not wait behind a mailing.
async function deliver(items) {
  let refused = false;
  for (const { id, message, priority = PRIORITY.reminder } of items) {
    try {
      if (!refused) await tg('sendMessage', message, priority);
    } catch (e) {
      refused = true;
      console.error(e.message);
    }
    try { storage.removeOutbox(id); } catch (e) { console.error('Outbox: ' + e.message); }
  }
}

// at the start, before the periodic jobs add new messages: sends what the previous run did not
function resend(now = Date.now()) {
  const groups = new Map();
  for (const item of storage.loadOutbox()) {
    if (now - item.at > OLD) storage.removeOutbox(item.id);
    else {
      const name = item.group || item.id;
      groups.set(name, [...(groups.get(name) || []), item]);
    }
  }
  for (const items of groups.values()) deliver(items);
}

module.exports = { keep, deliver, resend };
