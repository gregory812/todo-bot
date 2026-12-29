// Translation of task names into English for the music search, through the free MyMemory service.
// Results are remembered, so the daily limit is not spent twice on the same name.
const cache = new Map();

// the quota of the service is shared by all users, so each of them may spend only a part of it a day
const DAILY = 1000; // characters
const spent = new Map(); // user -> characters sent to the service today
let spentDay = '';

function spend(user, length, now) {
  const day = new Date(now).toISOString().slice(0, 10); // UTC
  if (day !== spentDay) { spent.clear(); spentDay = day; }
  const total = (spent.get(user) || 0) + length;
  if (total > DAILY) return false;
  spent.set(user, total);
  return true;
}

// returns the English text, or null when there is nothing to translate or the service did not help
async function toEnglish(text, { user, email = process.env.MYMEMORY_EMAIL, request = fetch, now = Date.now() } = {}) {
  const source = String(text || '').trim().slice(0, 100);
  if (!/[а-яёіїєґ]/i.test(source)) return null;
  if (cache.has(source)) return cache.get(source); // costs nothing
  if (user && !spend(user, source.length, now)) return null;
  const from = /[іїєґ]/i.test(source) ? 'uk' : 'ru';
  const query = new URLSearchParams({ q: source, langpair: `${from}|en`, ...(email && { de: email }) });
  try {
    const r = await request('https://api.mymemory.translated.net/get?' + query, { signal: AbortSignal.timeout(3000) });
    const data = await r.json();
    const result = String(data.responseData?.translatedText || '')
      .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
    // the warning about the used up limit comes in place of the translation
    if (Number(data.responseStatus) !== 200 || !result || result.startsWith('MYMEMORY WARNING')) return null;
    if (cache.size >= 500) cache.delete(cache.keys().next().value);
    cache.set(source, result);
    return result;
  } catch {
    return null;
  }
}

module.exports = { toEnglish };
