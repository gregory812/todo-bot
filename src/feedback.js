// Feedback to the owner of the bot
const { ADMIN_ID } = require('./config');
const { db, save, useZone, today, tr } = require('./users');
const { tg } = require('./telegram');
const FEEDBACK_PER_DAY = 5;

// forwards a user's feedback to the admin; returns the text to show to the user
async function sendFeedback(from, text) {
  const clean = String(text || '').trim().slice(0, 2000);
  const user = String(from.id);
  useZone(user);
  const t = tr(user);
  if (!ADMIN_ID) return { ok: false, message: t('noFeedback') };
  if (!clean) return { ok: false, message: t('emptyFeedback') };
  const day = today();
  const u = db[user];
  const count = u.feedback?.day === day ? u.feedback.count : 0;
  if (count >= FEEDBACK_PER_DAY) return { ok: false, message: t('feedbackLimit') };
  u.feedback = { day, count: count + 1 }; // counted before sending, so parallel requests cannot pass the limit
  save(user);
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Без имени';
  const author = `${name}${from.username ? ' @' + from.username : ''} (ID ${user})`;
  // plain text without parse_mode: nothing in the message is treated as markup
  await tg('sendMessage', { chat_id: ADMIN_ID, text: `💬 Отзыв от ${author}\n\n${clean}` });
  return { ok: true, message: t('feedbackSent') };
}

module.exports = { sendFeedback };
