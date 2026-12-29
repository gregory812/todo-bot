// The morning summary: the list of today, sent to the chat at the time chosen by the user
const { isDone, pausedIds } = require('../tasks');
const { storage, db, save, useZone, currentZone, today, localTime, tr, atomic } = require('./users');
const { list } = require('./list');
const { createJob } = require('./schedule');
const { buttons } = require('./telegram');
const { PRIORITY } = require('./sendqueue');
const { PHONE_WIDTH, textList } = require('./chatlist');
const { keep, deliver } = require('./outbox');

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

// returns the messages to send, or nothing when no summary is due
function takeDigest(user) {
  useZone(user);
  const u = db[user];
  if (!u.digest) return undefined;
  const day = today();
  const late = minutes(localTime()) - minutes(u.digest);
  // after a long downtime the morning summary is not sent in the evening
  if (u.digestDay === day || late < 0 || late >= 60) return undefined;
  u.digestDay = day;
  save(user);
  const tasks = list(user);
  const paused = pausedIds(tasks, day);
  // nothing to do today: no message
  if (!tasks.some((t) => !isDone(t, day) && !paused.has(t.id))) return undefined;
  const parts = textList(user, PHONE_WIDTH);
  return parts.map((part, i) => ({
    chat_id: user, parse_mode: 'HTML', text: i ? part : `☀️ ${part}`,
    ...(i === parts.length - 1 && { reply_markup: buttons(tr(user)) }),
  }));
}

const sendDigests = createJob({
  users: () => storage.userIds(),
  run(user) {
    // marked as sent and put into the outbox together
    const items = atomic(user, () => keep(user, takeDigest(user) || [], PRIORITY.digest, `digest:${user}`));
    deliver(items); // the parts of one summary go one after another
  },
  plan: (user) => ({ zone: currentZone(), minutes: db[user].digest ? [minutes(db[user].digest)] : [] }),
  failed: (e) => console.error('Summary failed: ' + e.message),
});

module.exports = { sendDigests, takeDigest };
