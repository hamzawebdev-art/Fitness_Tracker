// Copies the app's collections from one database to another on the same MongoDB cluster.
// Usage:  node scripts/moveDb.js test fitnesstracker
// (the source database is NOT deleted or changed; delete it yourself in Atlas when you are happy)
require('dotenv').config();
const { MongoClient } = require('mongodb');

const COLLECTIONS = ['users', 'workouts', 'meals', 'progresses', 'follows', 'notifications', 'tickets', 'announcements'];
const [from, to] = process.argv.slice(2);

(async () => {
  if (!from || !to || from === to) { console.log('Usage: node scripts/moveDb.js <from-db> <to-db>   e.g. node scripts/moveDb.js test fitnesstracker'); process.exit(1); }
  if (!process.env.MONGO_URI) { console.log('MONGO_URI is missing in .env'); process.exit(1); }
  const client = new MongoClient(process.env.MONGO_URI);
  await client.connect();
  const src = client.db(from), dst = client.db(to);
  let copied = 0;
  for (const name of COLLECTIONS) {
    const docs = await src.collection(name).find({}).toArray();
    if (!docs.length) { console.log(`- ${name}: nothing to copy`); continue; }
    const existing = await dst.collection(name).countDocuments();
    if (existing) { console.log(`- ${name}: skipped (target already has ${existing} documents)`); continue; }
    await dst.collection(name).insertMany(docs);
    console.log(`- ${name}: copied ${docs.length}`); copied += docs.length;
  }
  console.log(`Done. ${copied} documents copied from "${from}" to "${to}".`);
  await client.close();
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
