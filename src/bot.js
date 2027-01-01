// Messages and buttons of the chat
const { DEFAULT, translator } = require('../public/i18n');
const { parseTask } = require('../tasks');
const { TASK_LIMIT } = require('../public/i18n');
const { db, save, useZone, greet, today, tr } = require('./users');
const { apply } = require('./actions');
const { announce } = require('./sync');
const { tg, LIST_BTN, hasApp, menuButton, commands, setChatLang, buttons, enqueue } = require('./telegram');
const { isAdmin, seen, alertsOn, alertButton, reportNewUser, statsText, ownStats } = require('./stats');
const { sendFeedback } = require('./feedback');
const { PHONE_WIDTH, PC_WIDTH, textList } = require('./chatlist');
const { sendBackup, pending, readBackup, restore } = require('./backup');
const { pressReminder } = require('./reminders');
const { searchTasks } = require('./search');
const { loginLink } = require('./weblogin');
const { createLimit } = require('./limit');
const { formatter } = require('../dates');

// messages and pressed buttons of one user; what is over the limit is skipped
const chatLimit = createLimit({ burst: 30, perSecond: 1 });
const taken = new Set(); // "Make it a task" buttons already pressed

// q: the pressed button under a message (if any), m: the message itself
async function handleUpdate(user, q, m) {
  useZone(user);
  const t = tr(user);
  const send = (text, extra = {}) => tg('sendMessage', { chat_id: m.chat.id, text, ...extra });
  const sendStats = () => {
    const own = ownStats(user);
    if (!isAdmin(user)) return send(own, { reply_markup: buttons(t) });
    const rows = [...buttons(t).inline_keyboard, ...alertButton(alertsOn()).inline_keyboard];
    const all = statsText();
    useZone(user);
    return send(`${own}\n\n${all}`, { reply_markup: { inline_keyboard: rows } });
  };
  const sendHelp = () => send(t('help'), { parse_mode: 'HTML', reply_markup: buttons(t) });
  const sendList = async (width) => {
    const parts = textList(user, width);
    for (const [i, part] of parts.entries()) {
      await send(part, { parse_mode: 'HTML', ...(i === parts.length - 1 && { reply_markup: buttons(t) }) });
    }
  };

  // the new text also drops the buttons, so they work once
  const finish = (text) => tg('editMessageText', { chat_id: m.chat.id, message_id: m.message_id, text }).catch(console.error);
  const added = (task) => {
    const date = task.date && formatter(t('locale'), { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long' })
      .format(new Date(task.date));
    const when = [date, task.time].filter(Boolean).join(', ');
    return t('added', { name: task.name + (when ? ` (${when})` : '') });
  };

  if (q) {
    await tg('answerCallbackQuery', { callback_query_id: q.id }).catch(console.error);
    if (q.data.startsWith('rem:')) await finish(`${m.text || '⏰'}\n${pressReminder(user, q.data)}`);
    // the button can be tapped twice before it disappears
    if (q.data === 'forward' && !taken.has(`${user}:${m.message_id}`)) {
      taken.add(`${user}:${m.message_id}`);
      // the button message is a reply to the forwarded one, so nothing has to be stored
      const source = m.reply_to_message?.text || m.reply_to_message?.caption || '';
      const lines = source.trim().split('\n');
      const name = lines[0].replace(/\s+/g, ' ').trim();
      if (!name) await finish(t('forwardGone'));
      else {
        // a long or multiline message is kept whole in the description
        const { full } = apply(user, { action: 'add', name, note: lines.length > 1 || name.length > 100 ? source : undefined });
        await finish(full ? t('listFull', { n: TASK_LIMIT }) : added({ name }));
      }
    }
    if (q.data === 'restore' || q.data === 'cancel') {
      const waiting = pending.get(user);
      // the buttons work once and only for the file they were sent for
      const valid = waiting && waiting.message === m.message_id;
      await tg('editMessageReplyMarkup', { chat_id: m.chat.id, message_id: m.message_id }).catch(console.error);
      if (!valid) await send(t('stale'));
      else {
        pending.delete(user);
        if (q.data === 'cancel') await send(t('restoreCancelled'));
        else {
          await sendBackup(user, true, 'before-restore'); // if this fails, nothing is replaced
          restore(user, waiting.backup);
          if (waiting.backup.settings.lang) await setChatLang(user).catch((e) => console.error(e.message));
          const restored = tr(user); // the language may have changed
          await send(restored('restored'), { reply_markup: buttons(restored) });
        }
      }
    }
    if (q.data === 'alerts' && isAdmin(user)) {
      const on = !alertsOn();
      db[user].userAlerts = on;
      save(user);
      // only this button changes, the others under the message stay
      const rows = (m.reply_markup?.inline_keyboard || [[]]).map((row) =>
        (row[0]?.callback_data === 'alerts' ? alertButton(on).inline_keyboard[0] : row));
      await tg('editMessageReplyMarkup', { chat_id: m.chat.id, message_id: m.message_id, reply_markup: { inline_keyboard: rows } }).catch(console.error);
    }
    if (q.data === 'list') await sendList(PHONE_WIDTH);
    if (q.data === 'listpc') await sendList(PC_WIDTH);
    if (q.data === 'help') await sendHelp();
    if (q.data === 'stats') await sendStats();
  } else if (m.document?.file_name?.toLowerCase().endsWith('.json')) {
    const backup = await readBackup(m.document).catch((e) => console.error('Restore: ' + e.message));
    if (!backup) await send(t('badFile'));
    else {
      const warning = backup.tips || Object.keys(backup.settings).length > 1 ? `\n${t('tipsReplaced')}` : '';
      const sent = await send(t('confirmRestore', { date: backup.date, n: backup.tasks.length }) + warning,
        { reply_markup: { inline_keyboard: [[{ text: t('replace'), callback_data: 'restore' }, { text: t('cancel'), callback_data: 'cancel' }]] } });
      pending.set(user, { backup, message: sent.message_id });
    }
  } else if (m.forward_origin && (m.text || m.caption)) {
    await send(t('forwardAsk'), {
      disable_notification: true, reply_parameters: { message_id: m.message_id },
      reply_markup: { inline_keyboard: [[{ text: t('forwardAdd'), callback_data: 'forward' }]] },
    });
  } else if (!m.text) {
    // other files stay in the chat as notes
  } else if (m.text === LIST_BTN || m.text === '/list') {
    await sendList(PHONE_WIDTH);
  } else if (/^\/add(\s|$)/.test(m.text)) {
    const task = parseTask(m.text.slice('/add'.length), today());
    if (!task.name) await send(t('addHow'));
    else {
      const { full } = apply(user, { action: 'add', ...task }); // the same path as in the Mini App, so it can be undone there
      await send(full ? t('listFull', { n: TASK_LIMIT }) : added(task), { reply_markup: buttons(t) });
    }
  } else if (/^\/find(\s|$)/.test(m.text)) {
    const text = m.text.slice('/find'.length).trim();
    if (text.length < 2) await send(t('findHow'));
    else {
      const date = (day) => formatter(t('locale'), { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(day));
      const marks = { open: '▫️', planned: '📅', done: '✅' };
      // names are at most 100 characters, so 30 lines fit into one message
      const lines = searchTasks(user, undefined, text).slice(0, 30)
        .map((x) => `${marks[x.status]} ${x.name}${x.date ? ` — ${date(x.date)}` : ''}`);
      await send(lines.join('\n') || t('findNone'), { reply_markup: buttons(t) });
    }
  } else if (m.text === '/help') {
    await sendHelp();
  } else if (m.text === '/backup') {
    await sendBackup(user, true);
  } else if (m.text === '/web') {
    const url = loginLink(user);
    // no preview: nothing but the person should open the link
    await send(url ? t('webMessage', { url }) : t('webNoUrl'), { link_preview_options: { is_disabled: true } });
  } else if (m.text === '/stats') {
    await sendStats();
  } else if (m.text === '/id') {
    await send(t('yourId', { id: user }));
  } else if (/^\/feedback(\s|$)/.test(m.text)) {
    const text = m.text.slice('/feedback'.length).trim();
    if (!text) await send(t('feedbackHow'));
    else await send((await sendFeedback(m.from, text)).message);
  } else if (m.text === '/listpc') {
    await sendList(PC_WIDTH);
  } else if (m.text.startsWith('/') || m.text === '🗑 Очистить') {
    await send(t('keyboardRemoved'), { reply_markup: { remove_keyboard: true } });
    await send(t('addHint'), { reply_markup: buttons(t) });
  }
  // plain text stays in the chat as a note: the bot does not reply
}

async function bot() {
  let offset = 0;
  const t = translator(DEFAULT); // defaults for chats that have not chosen a language
  if (hasApp) await tg('setChatMenuButton', { menu_button: menuButton(t) }).catch(console.error);
  await tg('setMyCommands', { commands: commands(t) }).catch(console.error);
  for (;;) {
    try {
      const updates = await tg('getUpdates',
        { offset, timeout: 30, allowed_updates: ['message', 'callback_query'] });
      for (const u of updates) {
        offset = u.update_id + 1;
        const q = u.callback_query; // a button under a message was pressed
        const m = q ? q.message : u.message;
        if (!m || m.chat.type !== 'private' || (!q && !m.text && !m.document && !(m.forward_origin && m.caption))) continue;
        const user = String(q ? q.from.id : m.from.id);
        if (!chatLimit.take(user)) {
          // the pressed button must stop showing that it is loading
          if (q) tg('answerCallbackQuery', { callback_query_id: q.id }).catch(console.error);
          continue;
        }
        // not awaited: the next update must not wait; a command may have changed the list
        const from = q ? q.from : m.from;
        enqueue(user, async () => {
          if (greet(user, from.language_code)) {
            await setChatLang(user).catch((e) => console.error(e.message));
            await reportNewUser(user, db[user].lang).catch((e) => console.error(e.message));
          }
          seen(user);
          await handleUpdate(user, q, m).finally(() => announce(user));
        });
      }
    } catch (e) {
      console.error(e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

module.exports = { bot };
