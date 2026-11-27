// Manual backup: npm run backup   (the server also does this automatically every 24h)
require('dotenv').config();
const mongoose = require('mongoose');
const { runBackup } = require('../utils/backup');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const r = await runBackup();
  Object.entries(r.counts).forEach(([n, c]) => console.log(`Backed up ${n}: ${c} documents`));
  console.log('Backup saved in', r.dir);
  await mongoose.disconnect();
})();
