require('dotenv').config();
const readline = require('readline');
const { connect, nextId, requireSetup, nowText } = require('./db');
const bcrypt = require('bcryptjs');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, r));
(async () => {
  let client;
  try {
    const con = await connect(); client = con.client; const c = con.c;
    await requireSetup(c);
    const year = Number((await ask('Which year? (1, 2 or 3): ')).trim());
    if (![1, 2, 3].includes(year)) { console.log('Please enter 1, 2 or 3.'); process.exitCode = 1; return; }
    const pw = await ask(`New password for Year ${year} (minimum 6 characters): `);
    if (pw.length < 6) { console.log('Password is too short.'); process.exitCode = 1; return; }
    await c.year_passwords.updateOne({ _id: year }, { $set: { password_hash: bcrypt.hashSync(pw, 10) } }, { upsert: true });
    console.log(`Year ${year} password updated successfully.`);
  } catch (e) { console.error('Failed:', e.message); process.exitCode = 1; }
  finally { rl.close(); await client?.close(); }
})();
