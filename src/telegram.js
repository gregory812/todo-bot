// Telegram API, the menu and buttons of a chat, the order of work for one user
const { TOKEN, URL_APP } = require('./config');
const { useZone, tr } = require('./users');
const { send, PRIORITY } = require('./sendqueue');

// these post to a chat, so they wait for their turn in the send queue
const QUEUED = ['sendMessage', 'sendDocument', 'editMessageText', 'editMessageReplyMarkup'];

async function request(method, options) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', ...options });
  const json = await r.json();
  if (!json.ok) throw Object.assign(new Error(json.description), { code: json.error_code, retryAfter: json.parameters?.retry_after });
  return json.result;
}

// body: an object, or a FormData with a file
function tg(method, body, priority = PRIORITY.reply) {
  const form = body instanceof FormData;
  const options = form ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  if (!QUEUED.includes(method)) return request(method, options);
  return send(form ? body.get('chat_id') : body.chat_id, priority, () => request(method, options));
}

const LIST_BTN = '📋 Список';
const hasApp = URL_APP.startsWith('https://') && !URL_APP.includes('ваш');
const menuButton = (t) => ({ type: 'web_app', text: t('appName'), web_app: { url: URL_APP } });

const commands = (t) => [['add', 'cmdAdd'], ['list', 'cmdList'], ['listpc', 'cmdListPc'], ['find', 'cmdFind'], ['backup', 'cmdBackup'], ['web', 'cmdWeb'], ['stats', 'cmdStats'], ['help', 'cmdHelp']]
  .map(([command, key]) => ({ command, description: t(key) }));

// the command menu and the app button of one chat follow the chosen language
async function setChatLang(user) {
  useZone(user);
  const t = tr(user);
  await tg('setMyCommands', { scope: { type: 'chat', chat_id: user }, commands: commands(t) });
  if (hasApp) await tg('setChatMenuButton', { chat_id: user, menu_button: menuButton(t) });
}

const buttons = (t) => ({ inline_keyboard: [[{ text: t('phone'), callback_data: 'list' },
  { text: t('pc'), callback_data: 'listpc' }],
  [{ text: t('helpButton'), callback_data: 'help' }, { text: t('statsButton'), callback_data: 'stats' }]] });

// Updates of one user are handled strictly in the order they arrived,
// different users do not wait for each other.
const queues = new Map(); // user -> promise of the last queued task

function enqueue(user, task) {
  const next = (queues.get(user) || Promise.resolve())
    .then(task)
    .catch((e) => console.error(e.message)); // a failed task must not stop the queue
  queues.set(user, next);
  next.then(() => { if (queues.get(user) === next) queues.delete(user); });
}

module.exports = { tg, LIST_BTN, hasApp, menuButton, commands, setChatLang, buttons, enqueue };
