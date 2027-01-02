// Requests to the server and sync between devices
// Sync with other devices: one open connection brings the version of the list;
// the list is downloaded only when it differs from what is shown.
let version = ''; // of the data on the screen
let shownOffset = 0;
let latest = ''; // the last version announced by the server
let sending = 0; // requests in progress: their answer may already bring the news
let syncTimer;
let connection;
function sync(delay = 300) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    if (sending || dragging || draft || pick) return sync(1000);
    if (latest && latest !== version) send('list');
  }, delay);
}
async function connect(wait = 3000) {
  connection?.abort();
  if (document.hidden) return;
  const own = (connection = new AbortController());
  try {
    const r = await fetch('/events', { method: 'POST', signal: own.signal, body: JSON.stringify({ initData: tg.initData }) });
    if (r.status === 401) return; // the sign-in has expired: the app has to be reopened
    if (!r.ok) throw new Error(r.status);
    const reader = r.body.getReader();
    let text = '';
    for (const decoder = new TextDecoder(); ;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (text + decoder.decode(value, { stream: true })).split('\n');
      text = lines.pop();
      const news = lines.filter(Boolean).pop();
      if (news) { latest = news; sync(); }
      wait = 3000;
    }
  } catch {} // no network: try again later
  if (own === connection && !document.hidden) setTimeout(() => { if (own === connection) connect(Math.min(wait * 2, 60000)); }, wait);
}

// Nothing is announced at midnight, so an app left open asks for the list of the new day itself.
let shownDate = new Date().toDateString();
function checkDay() {
  if (new Date().toDateString() === shownDate || document.hidden || dragging || draft || pick) return;
  shownDate = new Date().toDateString();
  send('list');
}
setInterval(checkDay, 15000);

// Tasks added or deleted here that the server has not answered yet, in the order of the taps:
// { day, apply(tasks), revert(tasks) }. A list drawn in the meantime keeps these changes.
let unanswered = [];
const withPending = (tasks) => unanswered.reduce((list, x) => (x.day === offset ? x.apply(list) : list), tasks);

let queue = Promise.resolve(); // requests go one by one, so their answers cannot overtake each other
// "drawAfter" holds back the drawing of the answer, not the request: requests keep the order of the taps.
function send(action, extra = {}, drawAfter, change) {
  const asked = offset; // the day on the screen at the moment of the action
  sending++;
  return (queue = queue.then(() => post(action, extra, asked, drawAfter, change)));
}
async function post(action, extra, asked, drawAfter, change) {
  // only today's list on the screen may be confirmed as unchanged
  if (action === 'list' && !asked && !shownOffset) extra = { version, ...extra };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20000);
  let waiting = action === 'toggle';
  // the change has its answer: from now on the list of the server is shown
  const settle = () => {
    unanswered = unanswered.filter((x) => x !== change);
    if (!waiting) return;
    waiting = false;
    const mark = checking.get(extra.id);
    if (mark && --mark.waiting <= 0) checking.delete(extra.id);
  };
  try {
    const r = await fetch('/api', { method: 'POST', signal: abort.signal, body: JSON.stringify({ initData: tg.initData, tz, action, offset: asked, ...extra }) });
    if (r.status === 401 && inBrowser) webForget();
    if (!r.ok) throw new Error(t(r.status === 401 ? 'reopen' : r.status === 429 ? 'tooMany' : 'serverError'));
    const data = await r.json();
    await drawAfter;
    settle();
    if (data.full) { // the list has no room: the message and the typed name stay until tapped
      const full = [t('listFull', { n: I18N.TASK_LIMIT }), change?.name && t('notAdded', { name: change.name })].filter(Boolean).join(' ');
      const shown = $('error').dataset.keep ? $('error').textContent : '';
      if (!shown.includes(full)) $('error').textContent = `${shown} ${full}`.trim();
      $('error').dataset.keep = '1';
    }
    if (draft && !data.same) {
      held = data; // drawn when the new row is closed
    } else if (!dragging && !data.same && !(action === 'toggle' && sending > 1)) { // the last answer draws several checks
      if (['undo', 'redo', 'delete', 'add', 'duplicate', 'template'].includes(action)) await scrollAndReplay(data); // the changes are animated
      else render(data);
      version = data.version || version;
      shownOffset = asked;
    }
    if (!$('error').dataset.keep) $('error').textContent = '';
    return true;
  } catch (e) {
    $('error').textContent = e.name === 'AbortError'
      ? t('noResponse') : t('failed') + ' ' + e.message;
    if (unanswered.includes(change)) takeBack(change);
    return false;
  } finally {
    settle();
    clearTimeout(timer);
    sending--;
  }
}

// the list of another day, read ahead of time and not shown; null if it could not be read
async function peek(day) {
  try {
    const r = await fetch('/api', { method: 'POST', signal: AbortSignal.timeout?.(20000), body: JSON.stringify({ initData: tg.initData, tz, action: 'list', offset: day }) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
