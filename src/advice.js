// Advice and notes of the user, sent to the chat from time to time
const { DEFAULT, TIP_COUNT, translator } = require('../public/i18n');
const { formatter } = require('../dates');
const { tipDue, pickTip } = require('../tasks');
const { storage, db, save, useZone, currentZone, tipEvery, tipIdle, tipsOf } = require('./users');
const { tg, enqueue } = require('./telegram');

// a random tip of the user, or null when it is not time yet
function takeTip(user) {
  useZone(user);
  const u = db[user];
  const every = tipEvery(u);
  const idle = tipIdle(u);
  if (!every && !idle) return null;
  const now = Date.now();
  // the count starts now: nothing is sent right after an update or a first visit
  if (!u.tipSentAt) {
    u.tipSentAt = now;
    save(user);
    return null;
  }
  const hour = Number(formatter('en-GB', { timeZone: currentZone(), hour: '2-digit', hourCycle: 'h23' }).format(new Date(now)));
  // earlier versions stored only the dates
  const moment = (x) => (typeof x === 'string' ? Date.parse(x) : x);
  if (!tipDue({ every, idle, sentAt: moment(u.tipSentAt), seenAt: moment(u.lastSeenAt || u.lastSeen) }, now, hour)) return null;
  const t = translator(u.lang || DEFAULT);
  const picked = pickTip(tipsOf(u) || Array.from({ length: TIP_COUNT }, (x, i) => t(`tip${i + 1}`)), u.tipsShown);
  if (!picked) return null;
  // marked before sending: a failed message is not repeated on every check
  Object.assign(u, { tipSentAt: now, tipsShown: picked.sent });
  save(user);
  return picked.tip;
}

function sendTips() {
  for (const user of storage.userIds()) {
    try {
      const tip = takeTip(user);
      if (tip) enqueue(user, () => tg('sendMessage', { chat_id: user, text: `💡 ${tip}`, disable_notification: db[user].tipSound !== true }));
    } catch (e) { console.error('Advice failed: ' + e.message); }
  }
}

module.exports = { sendTips };
