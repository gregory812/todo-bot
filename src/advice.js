// Advice and notes of the user, sent to the chat from time to time
const { DEFAULT, TIP_COUNT, translator } = require('../public/i18n');
const { formatter } = require('../dates');
const { tipDue } = require('../tasks');
const { storage, db, save, useZone, currentZone, today, tipEvery, tipIdle, tipsOf } = require('./users');
const { tg, enqueue } = require('./telegram');

// the next tip of the user, from the top of his list, or null when it is not time yet
function takeTip(user) {
  useZone(user);
  const u = db[user];
  const every = tipEvery(u);
  const idle = tipIdle(u);
  if (!every && !idle) return null;
  const day = today();
  // the count starts now: nothing is sent right after an update or a first visit
  if (!u.tipSentAt) {
    u.tipSentAt = day;
    save(user);
    return null;
  }
  const hour = Number(formatter('en-GB', { timeZone: currentZone(), hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  if (!tipDue({ every, idle, sentAt: u.tipSentAt, lastSeen: u.lastSeen }, day, hour)) return null;
  const t = translator(u.lang || DEFAULT);
  const tips = tipsOf(u) || Array.from({ length: TIP_COUNT }, (x, i) => t(`tip${i + 1}`));
  if (!tips.length) return null;
  const next = (u.tipNext || 0) % tips.length;
  // marked before sending: a failed message is not repeated on every check
  Object.assign(u, { tipSentAt: day, tipNext: next + 1 });
  save(user);
  return tips[next];
}

function sendTips() {
  for (const user of storage.userIds()) {
    try {
      const tip = takeTip(user);
      if (tip) enqueue(user, () => tg('sendMessage', { chat_id: user, text: `💡 ${tip}`, disable_notification: true }));
    } catch (e) { console.error('Advice failed: ' + e.message); }
  }
}

module.exports = { sendTips };
