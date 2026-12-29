// Who has to be checked. A periodic job looks at a user only when something of his may be due,
// instead of loading and checking everybody on every round. The schedule is kept in memory:
// after a start every user is checked once.
const { formatter } = require('../dates');

const PORTION = 200; // users checked before other requests get their turn
const GAP = 10 * 60000; // after a longer break the minutes of the clock do not tell what was missed
const jobs = [];

const minuteOf = (zone, now) => {
  const [h, m] = formatter('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(now)).split(':').map(Number);
  return h * 60 + m;
};

// whether the clock went over the minute m on the way from one minute of the day to another
const passed = (from, to, m) => {
  const step = (m - from + 1440) % 1440;
  return step > 0 && step <= (to - from + 1440) % 1440;
};

// run(user) does the work. plan(user) tells when to look again:
// { zone, minutes: [minute of the day, by the clock of the user], at: moment in milliseconds }
function createJob({ users, run, plan, failed }) {
  const entries = new Map(); // user -> entry; null = check on the next round
  let started = false;
  let running = false;

  const isDue = (entry, now, clock) => {
    if (!entry || (entry.at && now >= entry.at)) return true;
    if (!entry.minutes.length) return false;
    if (now - entry.checkedAt > GAP) return true;
    entry.checkedAt = now;
    if (!clock.has(entry.zone)) clock.set(entry.zone, minuteOf(entry.zone, now));
    const minute = clock.get(entry.zone);
    const due = entry.minutes.some((m) => passed(entry.seen, minute, m));
    entry.seen = minute;
    return due;
  };

  async function tick() {
    if (running) return;
    running = true;
    try {
      if (!started) {
        for (const user of users()) entries.set(user, null);
        started = true;
      }
      let checked = 0;
      let clock = new Map(); // zone -> minute of the day
      for (const [user, entry] of entries) {
        const now = Date.now();
        if (!isDue(entry, now, clock)) continue;
        try {
          run(user);
          const next = plan(user);
          // the minute before the work: a time that came during it is not lost
          entries.set(user, { ...next, checkedAt: now, seen: next.minutes.length ? minuteOf(next.zone, now) : 0 });
        } catch (e) {
          entries.set(user, null); // tried again on the next round
          failed(e);
        }
        if (++checked % PORTION === 0) {
          await new Promise((resolve) => setImmediate(resolve));
          clock = new Map();
        }
      }
    } finally {
      running = false;
    }
  }

  jobs.push(entries);
  return tick;
}

// something of the user has changed: every job has to look at him again
const wake = (user) => { for (const entries of jobs) entries.set(user, null); };

module.exports = { createJob, wake };
