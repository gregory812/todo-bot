// Telegram API, the menu and buttons of a chat, the order of work for one user
const { TOKEN, URL_APP } = require('./config');
const { useZone, tr } = require('./users');

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const json = await r.json();
  if (!json.ok) throw new Error(json.description);
  return json.result;
}

const LIST_BTN = '📋 Список';
const hasApp = URL_APP.startsWith('https://') && !URL_APP.includes('ваш');
const menuButton = (t) => ({ type: 'web_app', text: t('appName'), web_app: { url: URL_APP } });

const commands = (t) => [['add', 'cmdAdd'], ['list', 'cmdList'], ['listpc', 'cmdListPc'], ['find', 'cmdFind'], ['backup', 'cmdBackup'], ['stats', 'cmdStats'], ['help', 'cmdHelp']]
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
