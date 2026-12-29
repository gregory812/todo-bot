// Request limits per user, so that one looping page or script does not slow down everybody.
// Every user has a supply of requests that is refilled with time (a token bucket).
function createLimit({ burst, perSecond }) {
  const buckets = new Map(); // user -> { left, at }
  const refilled = (b, now) => Math.min(burst, b.left + ((now - b.at) / 1000) * perSecond);
  // false: the supply is used up, the request has to be refused
  function take(user, now = Date.now()) {
    const b = buckets.get(user);
    const left = b ? refilled(b, now) : burst;
    if (left < 1) return false;
    buckets.set(user, { left: left - 1, at: now });
    return true;
  }
  // a full supply is the same as none saved
  function sweep(now = Date.now()) {
    for (const [user, b] of buckets) if (refilled(b, now) >= burst) buckets.delete(user);
  }
  setInterval(sweep, 60 * 1000).unref();
  return { take, sweep, size: () => buckets.size };
}

module.exports = { createLimit };
