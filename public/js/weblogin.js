// The list in an ordinary browser, where Telegram does not say who the user is: a link from the bot
// is exchanged for a session, which takes the place of the signature of Telegram.
const WEB_KEY = 'session';
const webToken = new URLSearchParams(location.hash.slice(1)).get('login');
let webSession = null;
try { webSession = localStorage.getItem(WEB_KEY); } catch {}
const inBrowser = !window.Telegram.WebApp.initData;
document.documentElement.classList.toggle('web', inBrowser); // base.css follows the theme of the system then

// Guest mode (/?guest): a temporary list with examples, its session lives in this tab only
const GUEST_KEY = 'guest';
const query = new URLSearchParams(location.search);
const guest = inBrowser && !webToken && query.has('guest');
let guestSession = null;
try { guestSession = sessionStorage.getItem(GUEST_KEY); } catch {}
const GUEST_NOTE = {
  ru: ['Гостевой режим: список исчезнет через час, напоминаний нет.', 'Открыть в Telegram'],
  uk: ['Гостьовий режим: список зникне за годину, нагадувань немає.', 'Відкрити в Telegram'],
  en: ['Guest mode: the list lasts an hour, no reminders.', 'Open in Telegram'],
};
const guestLang = (query.get('lang') || navigator.language).slice(0, 2);
if (guest && !guestSession) {
  fetch('/guest', { method: 'POST', body: JSON.stringify({ lang: guestLang, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((data) => {
      sessionStorage.setItem(GUEST_KEY, data.session);
      location.reload();
    })
    .catch(() => location.replace('/about/'));
}

function webApp(app) {
  return inBrowser ? Object.create(app, { initData: { value: guest ? `guest:${guestSession || ''}` : `web:${webSession || ''}` } }) : app;
}

// without a valid session there is no list to show: the project site tells how to get a link
function webGate() {
  location.replace('/about/');
}

function webForget() {
  if (guest) {
    if (!guestSession) return; // still being created
    sessionStorage.removeItem(GUEST_KEY); // the hour has passed: a new list
    return location.reload();
  }
  if (webToken) return; // the link is still being exchanged: an answer without a session means nothing
  try { localStorage.removeItem(WEB_KEY); } catch {}
  webGate();
}

if (inBrowser && webToken) {
  history.replaceState(null, '', location.pathname + location.search); // the link is not kept in the history
  fetch('/login', { method: 'POST', body: JSON.stringify({ token: webToken }) })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data) localStorage.setItem(WEB_KEY, data.session);
      else if (!webSession) return webGate();
      location.reload();
    })
    .catch(webGate);
}

addEventListener('DOMContentLoaded', () => {
  const $id = (id) => document.getElementById(id);
  for (const id of ['webOpen', 'webCopy']) $id(id).hidden = inBrowser;
  $id('webExit').hidden = !inBrowser;
  if (inBrowser && !webSession && !webToken && !guest) webGate();
  if (guest) {
    document.querySelector('details[data-group="web"]').hidden = true;
    const [text, open] = GUEST_NOTE[guestLang] || GUEST_NOTE.en;
    const note = document.createElement('p');
    note.className = 'guestNote';
    const link = Object.assign(document.createElement('a'), { href: 'https://t.me/AgendaMyBot', textContent: open });
    note.append(text + ' ', link);
    document.querySelector('footer').prepend(note);
  }

  const ask = async (action) => {
    const r = await fetch('/api', { method: 'POST', body: JSON.stringify({ initData: tg.initData, action }) });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  };
  const say = (key) => { $id('webNote').textContent = key ? t(key) : ''; };
  const withLink = async (use) => {
    say();
    $id('webLink').hidden = true;
    try {
      const { url } = await ask('weblink');
      if (url) await use(url);
      else say('webNoUrl');
    } catch { say('failed'); }
  };
  $id('webOpen').onclick = () => withLink((url) => tg.openLink(url));
  $id('webCopy').onclick = () => withLink(async (url) => {
    const field = $id('webLink');
    field.value = url;
    field.hidden = false;
    try {
      await navigator.clipboard.writeText(url);
      say('webCopied');
    } catch {
      field.select();
      say('webSelect');
    }
  });
  $id('webExit').onclick = () => ask('webexit').then(() => { webForget(); $id('options').close(); }, () => say('failed'));
  $id('webOut').onclick = () => ask('weblogout').then(() => {
    $id('webLink').hidden = true;
    if (!inBrowser) return say('webOutDone');
    webForget();
    $id('options').close();
  }, () => say('failed'));
});
