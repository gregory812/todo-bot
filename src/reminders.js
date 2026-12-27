// Reminders about tasks with a time
const { formatter } = require('../dates');
const { due } = require('../tasks');
const { storage, db, save, useZone, currentZone, today } = require('./users');
const { list } = require('./list');
const { tg, enqueue } = require('./telegram');

// Reminders: a chat message when the time of a task comes (the user's local time)
function takeReminders(user) {
  useZone(user);
  const u = db[user];
  if (u.notify === false) return [];
  const [h, m] = formatter('en-GB', { timeZone: currentZone(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date()).split(':').map(Number);
  const day = today();
  const sent = u.reminded?.day === day ? u.reminded.keys : [];
  const key = (t) => `${t.id}@${t.time}`; // a changed time reminds again
  const tasks = due(list(user), day, h * 60 + m).filter((t) => !sent.includes(key(t)));
  if (tasks.length) {
    // marked before sending: a failed message is not repeated on every check
    u.reminded = { day, keys: [...sent, ...tasks.map(key)] };
    save(user);
  }
  return tasks;
}

function remind() {
  for (const user of storage.userIds()) {
    try {
      for (const { time, name } of takeReminders(user)) {
        enqueue(user, () => tg('sendMessage', { chat_id: user, text: `⏰ ${time} — ${name}` }));
      }
    } catch (e) { console.error('Reminder failed: ' + e.message); }
  }
}

module.exports = { remind };
