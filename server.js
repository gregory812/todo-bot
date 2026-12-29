// The entry point: the web server of the Mini App, the chat bot and the periodic jobs. The code is in src/
const { startWeb } = require('./src/web');
const { bot } = require('./src/bot');
const { autoBackup } = require('./src/backup');
const { remind, resendReminders } = require('./src/reminders');
const { sendTips } = require('./src/advice');
const { sendDigests } = require('./src/digest');
const { copyDatabase } = require('./src/dbcopy');
const { compressHistory } = require('./src/compress');

startWeb();
bot();
autoBackup();
setInterval(autoBackup, 10 * 60 * 1000);
resendReminders(); // before remind(), which adds new ones
remind();
setInterval(remind, 30 * 1000);
sendTips();
setInterval(sendTips, 60 * 1000);
sendDigests();
setInterval(sendDigests, 60 * 1000);
copyDatabase();
setInterval(copyDatabase, 60 * 60 * 1000);
compressHistory();
