require('dotenv').config();
const readline = require('readline');
const { connect, nextId, requireSetup, nowText } = require('./db');
const bcrypt = require('bcryptjs');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise(resolve => rl.question(q, resolve));
(async () => {
  let client;
  try {
    const con = await connect(); client = con.client; const c = con.c;
    await requireSetup(c);
    const username = (await ask('Enter Username: ')).trim();
    const password = await ask('Enter Password (minimum 8 characters): ');
    const fullName = (await ask('Enter Full Name: ')).trim();
    if (!username || password.length < 8 || !fullName) {
      console.log('Please enter username, full name, and a password with at least 8 characters.');
      process.exitCode = 1;
      return;
    }
    const hash = bcrypt.hashSync(password, 12);
    if (await c.users.findOne({ username })) {
      await c.users.updateOne({ username }, { $set: { password_hash: hash, full_name: fullName, role: 'admin' } });
      console.log('Admin account updated successfully.');
    } else {
      await c.users.insertOne({ _id: await nextId(c, 'users'), username, password_hash: hash, full_name: fullName, role: 'admin', created_at: nowText() });
      console.log('Admin account created successfully.');
    }
  } catch (err) {
    console.error('Could not create admin:', err.message);
    process.exitCode = 1;
  } finally { rl.close(); await client?.close(); }
})();
