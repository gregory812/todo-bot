// Converts the history saved by earlier versions to the compressed form, without stopping the bot
const { storage } = require('./users');

async function compressHistory() {
  try {
    let at, total = 0;
    while ((at = storage.compressOld(at)) !== null) {
      total += at.count;
      await new Promise((done) => setTimeout(done, 20)); // let requests through between the portions
    }
    if (!total && storage.mostlyUsed()) return;
    if (total) console.log('History compressed, records: ' + total);
    if (!storage.shrink()) console.warn('Not enough disk space to shrink the database; the freed space will be reused');
  } catch (e) {
    console.error('History compression failed: ' + e.message);
  }
}

module.exports = { compressHistory };
