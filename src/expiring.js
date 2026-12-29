// A Map whose entries are forgotten some time after they were set
function createExpiringMap(lifetime) {
  const entries = new Map(); // key -> { value, until }
  function sweep(now = Date.now()) {
    for (const [key, entry] of entries) if (now >= entry.until) entries.delete(key);
  }
  setInterval(sweep, 60 * 1000).unref();
  return {
    set: (key, value, now = Date.now()) => { entries.set(key, { value, until: now + lifetime }); },
    get: (key, now = Date.now()) => {
      const entry = entries.get(key);
      return entry && now < entry.until ? entry.value : undefined;
    },
    delete: (key) => entries.delete(key),
    sweep,
    size: () => entries.size,
  };
}

module.exports = { createExpiringMap };
