// Simple file + console logger (errors and user activity) - "Logging & Monitoring" requirement
const fs = require('fs');
const path = require('path');

// On Vercel the disk is read-only, so there we only log to the console (visible in Vercel > Logs)
const toFile = !process.env.VERCEL;
const logDir = path.join(__dirname, '..', 'logs');
if (toFile && !fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

const write = (file, level, message, meta) => {
  const line = `${new Date().toISOString()} [${level}] ${message}${meta ? ' ' + JSON.stringify(meta) : ''}\n`;
  if (toFile) fs.appendFile(path.join(logDir, file), line, () => {});
  if (process.env.NODE_ENV !== 'test') console.log(line.trim());
};

module.exports = {
  info: (m, meta) => write('app.log', 'INFO', m, meta),
  error: (m, meta) => write('error.log', 'ERROR', m, meta),
  // user activity: login, register, workout created, etc.
  activity: (userId, action, meta) => write('activity.log', 'ACTIVITY', `${action} user=${userId}`, meta),
};
