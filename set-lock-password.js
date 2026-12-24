// npm run set-students-password   (hidden student list)
// npm run set-reports-password    (final reports)
require('dotenv').config();
const readline = require('readline');
const { connect, nextId, requireSetup, nowText } = require('./db');
const bcrypt = require('bcryptjs');
const scope = process.argv[2];
if (!['students', 'reports'].includes(scope)) { console.log('Use: node set-lock-password.js students  OR  node set-lock-password.js reports'); process.exit(1); }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, r));
(async () => {
  let client;
  try {
    const con = await connect(); client = con.client; const c = con.c;
    await requireSetup(c);
    const label = scope === 'students' ? 'student list' : 'final reports';
    const pw = await ask(`New password for the ${label} (minimum 6 characters): `);
    if (pw.length < 6) { console.log('Password is too short.'); process.exitCode = 1; return; }
    await c.app_locks.updateOne({ _id: scope }, { $set: { password_hash: bcrypt.hashSync(pw, 10) } }, { upsert: true });
    console.log(`The ${label} password was updated successfully.`);
  } catch (e) { console.error('Failed:', e.message); process.exitCode = 1; }
  finally { rl.close(); await client?.close(); }
})();
