// Simple file + console logger (errors and user activity) - "Logging & Monitoring" requirement
const fs = require('fs');
const path = require('path');

const logDir = path.join(__dirname, '..', 'logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

const write = (file, level, message, meta) => {
  const line = `${new Date().toISOString()} [${level}] ${message}${meta ? ' ' + JSON.stringify(meta) : ''}\n`;
  fs.appendFile(path.join(logDir, file), line, () => {});
  if (process.env.NODE_ENV !== 'test') console.log(line.trim());
};

module.exports = {
  info: (m, meta) => write('app.log', 'INFO', m, meta),
  error: (m, meta) => write('error.log', 'ERROR', m, meta),
  // user activity: login, register, workout created, etc.
  activity: (userId, action, meta) => write('activity.log', 'ACTIVITY', `${action} user=${userId}`, meta),
};
