// Translation of task names into English for the music search, through the free MyMemory service.
// Results are remembered, so the daily limit is not spent twice on the same name.
const cache = new Map();

// returns the English text, or null when there is nothing to translate or the service did not help
async function toEnglish(text, { email = process.env.MYMEMORY_EMAIL, request = fetch } = {}) {
  const source = String(text || '').trim().slice(0, 100);
  if (!/[а-яёіїєґ]/i.test(source)) return null;
  if (cache.has(source)) return cache.get(source);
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
