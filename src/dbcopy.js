// A daily copy of the whole database in backup/, to recover from a damaged database file
const fs = require('fs');
const { storage } = require('./users');
const { file } = require('./config');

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

module.exports = { copyDatabase };
