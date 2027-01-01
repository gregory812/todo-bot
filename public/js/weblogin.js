// The list in an ordinary browser, where Telegram does not say who the user is: a link from the bot
// is exchanged for a session, which takes the place of the signature of Telegram.
const WEB_KEY = 'session';
const webToken = new URLSearchParams(location.hash.slice(1)).get('login');
let webSession = null;
try { webSession = localStorage.getItem(WEB_KEY); } catch {}
const inBrowser = !window.Telegram.WebApp.initData;
document.documentElement.classList.toggle('web', inBrowser); // base.css follows the theme of the system then

function webApp(app) {
  return inBrowser ? Object.create(app, { initData: { value: `web:${webSession || ''}` } }) : app;
}

// without a valid session there is no list to show: the project site tells how to get a link
function webGate() {
  location.replace('/about/');
}

function webForget() {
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
  if (inBrowser && !webSession && !webToken) webGate();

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
