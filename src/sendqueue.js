// One queue for everything the bot posts to chats, so that Telegram's limits are kept:
// about 30 messages a second in all and about one a second in one chat (the second one
// is applied to mailings only: a person who is waiting for an answer gets it at once).
// A request refused with "429 Too Many Requests" waits as long as Telegram asks and is sent again.
const PRIORITY = { reply: 0, reminder: 1, digest: 2, background: 3 };

const GAP = 40; // milliseconds between two requests: 25 a second
const BURST = 3; // a chat may get this many mailed at once, then one a second
const RETRIES = 5;
const CHATS_KEPT = 1000; // idle chats are forgotten above this number

function createSendQueue() {
  const lines = Object.values(PRIORITY).map(() => []); // the most urgent first
  const chats = new Map(); // chat -> { left, at }
  let nextAt = 0; // no request may start before this moment
  let pausedUntil = 0;
  let timer = null;

  function budget(chat, now) {
    const c = chats.get(chat);
    return c ? Math.min(BURST, c.left + (now - c.at) / 1000) : BURST;
  }

  function spend(chat, now) {
    chats.set(chat, { left: Math.max(0, budget(chat, now) - 1), at: now });
    if (chats.size <= CHATS_KEPT) return;
    for (const id of chats.keys()) if (budget(id, now) >= BURST) chats.delete(id);
  }

  function wait(ms) {
    clearTimeout(timer);
    timer = setTimeout(pump, Math.max(1, Math.ceil(ms)));
  }

  function pump() {
    timer = null;
    const now = Date.now();
    const hold = Math.max(nextAt, pausedUntil) - now;
    if (hold > 0) return lines.some((l) => l.length) ? wait(hold) : undefined;
    let soonest = Infinity; // when a chat that is waiting may get its next message
    for (const line of lines) {
      const i = line.findIndex((item) => {
        if (item.priority === PRIORITY.reply) return true;
        const left = budget(item.chat, now);
        if (left >= 1) return true;
        soonest = Math.min(soonest, (1 - left) * 1000);
        return false;
      });
      if (i < 0) continue;
      const [item] = line.splice(i, 1);
      spend(item.chat, now);
      nextAt = now + GAP;
      start(item);
      return wait(GAP);
    }
    if (soonest < Infinity) wait(soonest);
  }

  // not awaited by pump: a slow answer must not slow the queue down
  async function start(item) {
    try {
      item.resolve(await item.request());
    } catch (e) {
      if (!e.retryAfter || item.tries >= RETRIES) return item.reject(e);
      item.tries++;
      pausedUntil = Math.max(pausedUntil, Date.now() + e.retryAfter * 1000);
      lines[item.priority].unshift(item);
      pump();
    }
  }

  // request() does one attempt; its error carries retryAfter (seconds) if Telegram asked to wait
  return function send(chat, priority, request) {
    return new Promise((resolve, reject) => {
      lines[priority].push({ chat: String(chat), priority, request, resolve, reject, tries: 0 });
      pump();
    });
  };
}

module.exports = { createSendQueue, send: createSendQueue(), PRIORITY };
