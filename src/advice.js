// Advice and notes of the user, sent to the chat from time to time
const { DEFAULT, TIP_COUNT, translator } = require('../public/i18n');
const { formatter } = require('../dates');
const { tipDue, pickTip } = require('../tasks');
const { storage, db, save, useZone, currentZone, tipEvery, tipIdle, tipsOf, atomic } = require('./users');
const { keep, deliver } = require('./outbox');
const { PRIORITY } = require('./sendqueue');
const { createJob } = require('./schedule');

// earlier versions stored only the dates
const moment = (x) => (typeof x === 'string' ? Date.parse(x) : x);
const DAY = 86400000;
const RETRY = 15 * 60000; // the advice is due, but it is night for the user

// the first moment when tipDue() can say yes
function tipPlan(user) {
  const u = db[user];
  const every = tipEvery(u);
  const idle = tipIdle(u);
  const sent = moment(u.tipSentAt);
  const seen = moment(u.lastSeenAt || u.lastSeen);
  const now = Date.now();
  // nothing to wait for; after a month away only a visit changes this, and a visit saves the user
  if ((!every && !idle) || !sent || (seen && now - seen > 30 * DAY)) return { minutes: [] };
  const at = Math.min(every ? sent + every * DAY : Infinity, idle && seen ? Math.max(sent, seen) + idle * DAY : Infinity);
  if (at === Infinity) return { minutes: [] };
  // at night: again at the next quarter of an hour, where 9:00 of every time zone falls
  return { minutes: [], at: at > now ? at : (Math.floor(now / RETRY) + 1) * RETRY };
}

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
  if (!tipDue({ every, idle, sentAt: moment(u.tipSentAt), seenAt: moment(u.lastSeenAt || u.lastSeen) }, now, hour)) return null;
  const t = translator(u.lang || DEFAULT);
  const picked = pickTip(tipsOf(u) || Array.from({ length: TIP_COUNT }, (x, i) => t(`tip${i + 1}`)), u.tipsShown);
  if (!picked) return null;
  // marked before sending: a failed message is not repeated on every check
  Object.assign(u, { tipSentAt: now, tipsShown: picked.sent });
  save(user);
  return picked.tip;
}

const sendTips = createJob({
  users: () => storage.userIds(),
  run(user) {
    // marked as sent and put into the outbox together: one is never saved without the other
    const items = atomic(user, () => {
      const tip = takeTip(user);
      if (!tip) return [];
      const message = { chat_id: user, text: `💡 ${tip}`, disable_notification: db[user].tipSound !== true };
      return keep(user, [message], PRIORITY.background);
    });
    deliver(items);
  },
  plan: tipPlan,
  failed: (e) => console.error('Advice failed: ' + e.message),
});

module.exports = { sendTips };
