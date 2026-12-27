// Date formatters are expensive: each new one takes memory outside the JavaScript heap, which the
// process is slow to give back. So one formatter is made for each set of options and then reused.
const cache = new Map();

function formatter(locale, options) {
  const key = locale + JSON.stringify(options);
  let format = cache.get(key);
  if (!format) cache.set(key, (format = new Intl.DateTimeFormat(locale, options))); // throws on a wrong time zone
  return format;
}

module.exports = { formatter };
