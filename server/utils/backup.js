// Database backup: dumps every collection to backups/<date>/<collection>.json
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const logger = require('./logger');

const DEFAULT_DIR = path.join(__dirname, '..', 'backups');
const DAY = 24 * 60 * 60 * 1000;

async function runBackup({ dir = DEFAULT_DIR, keep = 7 } = {}) {
  const target = path.join(dir, new Date().toISOString().slice(0, 10));
  fs.mkdirSync(target, { recursive: true });
  const cols = await mongoose.connection.db.listCollections().toArray();
  const counts = {};
  for (const { name } of cols) {
    const docs = await mongoose.connection.db.collection(name).find({}).toArray();
    fs.writeFileSync(path.join(target, `${name}.json`), JSON.stringify(docs, null, 2));
    counts[name] = docs.length;
  }
  // keep only the newest `keep` daily folders
  const days = fs.readdirSync(dir).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  days.slice(0, Math.max(days.length - keep, 0)).forEach((d) =>
    fs.rmSync(path.join(dir, d), { recursive: true, force: true }));
  return { dir: target, counts };
}

// Runs a backup at start-up (if today's is missing) and then every 24 hours.
function scheduleBackups(opts = {}) {
  const dir = opts.dir || DEFAULT_DIR;
  const run = async () => {
    try {
      const r = await runBackup(opts);
      logger.info('Automatic backup saved', { dir: r.dir });
    } catch (e) { logger.error('Automatic backup failed', { message: e.message }); }
  };
  const today = path.join(dir, new Date().toISOString().slice(0, 10));
  if (!fs.existsSync(today)) run();
  const t = setInterval(run, DAY);
  t.unref();
  return t;
}

module.exports = { runBackup, scheduleBackups };
