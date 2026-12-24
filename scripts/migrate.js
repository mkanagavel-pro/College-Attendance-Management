// Copies SQLite data into MongoDB.  npm run migrate
// The original files are never opened: a temporary copy is read instead.
require('dotenv').config();
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const Database = require('better-sqlite3');
const { connect, seedPasswords, nowText, dbName } = require('../db');

const dataDir = path.join(__dirname, '..', 'data');
const file = 'college-attendance.db';

(async () => {
  let client, sqlite, tmp;
  try {
    if (!fs.existsSync(path.join(dataDir, file))) {
      if (!process.argv.includes('--new')) throw new Error('data/college-attendance.db not found. Copy your data folder here. (Brand new install only: npm run migrate -- --new)');
    } else {
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-'));
      for (const f of [file, file + '-wal']) if (fs.existsSync(path.join(dataDir, f))) fs.copyFileSync(path.join(dataDir, f), path.join(tmp, f));
      sqlite = new Database(path.join(tmp, file));
    }
    const con = await connect(); client = con.client; const c = con.c;
    console.log('Target database:', dbName);
    if (await c.meta.findOne({ _id: 'setup' })) {
      console.log('Already migrated. Nothing was changed.');
      return;
    }
    const has = t => sqlite && sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
    const read = t => has(t) ? sqlite.prepare(`SELECT * FROM ${t}`).all() : [];
    const byId = ({ id, ...rest }) => ({ _id: id, ...rest });
    const plan = {
      users: read('users').map(byId),
      students: read('students').map(r => ({ ...byId(r), year_no: parseInt(r.year, 10) || 0 })),
      attendance: read('attendance').map(byId),
      year_passwords: read('year_passwords').map(({ year, ...r }) => ({ _id: year, ...r })),
      year_cycles: read('year_cycles').map(({ year, ...r }) => ({ _id: year, ...r })),
      app_locks: read('app_locks').map(({ scope, ...r }) => ({ _id: scope, ...r })),
    };
    let ok = true;
    for (const [name, docs] of Object.entries(plan)) {
      // $setOnInsert: running again never creates duplicates.
      if (docs.length) await c[name].bulkWrite(docs.map(({ _id, ...d }) => ({ updateOne: { filter: { _id }, update: { $setOnInsert: d }, upsert: true } })));
      const found = new Map((await c[name].find().toArray()).map(d => [d._id, d]));
      const good = docs.filter(d => isDeepStrictEqual({ ...found.get(d._id) }, d)).length;
      const match = good === docs.length && found.size === docs.length;
      if (!match) ok = false;
      console.log(`${name.padEnd(15)} SQLite ${docs.length} | MongoDB ${found.size} | verified ${good} ${match ? 'OK' : 'MISMATCH'}`);
    }
    if (!ok) throw new Error('Counts or values do not match. Use an empty database (change MONGODB_DB) and run again.');
    for (const name of ['users', 'students', 'attendance']) {
      const last = has('sqlite_sequence') ? sqlite.prepare('SELECT seq FROM sqlite_sequence WHERE name=?').get(name)?.seq : 0;
      const seq = Math.max(last || 0, ...plan[name].map(d => d._id));
      await c.counters.updateOne({ _id: name }, { $max: { seq } }, { upsert: true });
    }
    await seedPasswords(c);
    if (!plan.users.length) console.log('No admin found. Run "npm run create-admin" next.');
    await c.meta.updateOne({ _id: 'setup' }, { $setOnInsert: { at: nowText() } }, { upsert: true });
    console.log('Migration finished successfully.');
  } catch (e) {
    console.error('Migration failed:', e.message);
    process.exitCode = 1;
  } finally {
    sqlite?.close();
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
    await client?.close();
  }
})();
