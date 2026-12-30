// A daily copy of the whole database in backup/, to recover from a damaged database file.
// Every new copy is also sent to the owner of the bot, so that it survives the loss of the server.
const fs = require('fs');
const { storage } = require('./users');
const { file, ADMIN_ID } = require('./config');
const { tg } = require('./telegram');
const { PRIORITY } = require('./sendqueue');

const DAY = 24 * 3600 * 1000;

// the age of the copy is checked, so restarts do not make extra copies
function copyDatabase(dest = file('backup/tasks.db'), now = Date.now()) {
  try {
    if (fs.existsSync(dest) && now - fs.statSync(dest).mtimeMs < DAY) return;
    if (!storage.copyTo(dest)) console.warn('Database copy skipped: not enough free disk space');
  } catch (e) {
    console.error('Database copy failed: ' + e.message);
  }
}

const LIMIT = 50 * 1024 * 1024; // the largest file a bot can send
const WARN = 40 * 1024 * 1024;

// One message per day of the week: a new copy replaces the file of the same day a week ago, so the chat
// holds the last seven copies. A copy that could not be sent is tried again at the next call.
let sending = false;
async function sendCopy({ dest = file('backup/tasks.db'), stateFile = file('backup/sent.json'), chat = ADMIN_ID, call = tg } = {}) {
  if (!chat || sending || !fs.existsSync(dest)) return;
  sending = true;
  try {
    let state = { messages: {} };
    try { state = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {} // nothing was sent yet
    const { mtimeMs, mtime, size } = fs.statSync(dest);
    if (state.copy === mtimeMs) return;
    const date = mtime.toISOString().slice(0, 10);
    const mb = (size / 1024 / 1024).toFixed(2) + ' МБ';
    if (size > LIMIT) {
      await call('sendMessage', { chat_id: chat,
        text: `⚠️ Копия базы за ${date} (${mb}) больше 50 МБ и не помещается в Telegram. Нужно другое хранилище.` }, PRIORITY.background);
    } else {
      const day = mtime.getUTCDay();
      const caption = `🗄 Копия базы за ${date}, ${mb}. Для восстановления нужен DATA_KEY, храните его отдельно.`
        + (size > WARN ? '\n⚠️ Скоро копия не поместится в Telegram (предел 50 МБ).' : '');
      const blob = await fs.openAsBlob(dest);
      const form = (fields, part) => {
        const body = new FormData();
        for (const [name, value] of Object.entries({ chat_id: chat, ...fields })) body.append(name, String(value));
        body.append(part, blob, `tasks-${date}.db`);
        return body;
      };
      let replaced = false;
      if (state.messages[day]) {
        try {
          await call('editMessageMedia', form({ message_id: state.messages[day],
            media: JSON.stringify({ type: 'document', media: 'attach://db', caption }) }, 'db'), PRIORITY.background);
          replaced = true;
        } catch (e) {
          // the message was deleted: a new one is sent. Anything else is tried again later.
          if (!/not found|can't be edited/i.test(e.message)) throw e;
        }
      }
      if (!replaced) {
        const message = await call('sendDocument', form({ caption, disable_notification: true }, 'document'), PRIORITY.background);
        state.messages[day] = message.message_id;
      }
    }
    state.copy = mtimeMs;
    fs.writeFileSync(stateFile, JSON.stringify(state));
  } catch (e) {
    console.error('Sending the database copy failed: ' + e.message);
  } finally {
    sending = false;
  }
}

module.exports = { copyDatabase, sendCopy };
