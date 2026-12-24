// MongoDB connection, collections, indexes and default passwords.
require('dotenv').config();
const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');

const YEARS = [1, 2, 3];
const NOCASE = { locale: 'en', strength: 2 }; // like SQLite COLLATE NOCASE
const dbName = process.env.MONGODB_DB || 'college_attendance';
let client;

async function connect() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set. Create a .env file (see .env.example).');
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  const db = client.db(dbName);
  const c = {};
  for (const n of ['users', 'students', 'attendance', 'year_passwords', 'year_cycles', 'app_locks', 'counters', 'meta']) c[n] = db.collection(n);
  await c.users.createIndex({ username: 1 }, { unique: true });
  await c.students.createIndex({ year: 1, roll_no: 1 }, { unique: true, collation: NOCASE });
  await c.students.createIndex({ year_no: 1, roll_no: 1 }, { collation: NOCASE });
  await c.attendance.createIndex({ student_id: 1, attendance_date: 1 }, { unique: true });
  await c.attendance.createIndex({ attendance_date: 1, status: 1 });
  return { client, db, c };
}

// Reserves `count` numeric ids and returns the first one.
async function nextId(c, name, count = 1) {
  const r = await c.counters.findOneAndUpdate({ _id: name }, { $inc: { seq: count } }, { upsert: true, returnDocument: 'after' });
  return r.seq - count + 1;
}

// Same as before: default passwords are created only if missing.
async function seedPasswords(c) {
  const add = async (col, _id, pw) => {
    if (!(await col.findOne({ _id }))) await col.updateOne({ _id }, { $setOnInsert: { password_hash: bcrypt.hashSync(pw, 10) } }, { upsert: true });
  };
  for (const y of YEARS) await add(c.year_passwords, y, `Year${y}@123`);
  await add(c.app_locks, 'students', 'Students@123');
  await add(c.app_locks, 'reports', 'Reports@123');
}

// Stops the app or a tool from using an empty database before migration.
async function requireSetup(c) {
  if (!(await c.meta.findOne({ _id: 'setup' }))) throw new Error('This database is not set up yet. Run: npm run migrate');
}

const nowText = () => new Date().toISOString().slice(0, 19).replace('T', ' '); // same format as SQLite

module.exports = { connect, nextId, seedPasswords, requireSetup, nowText, dbName, NOCASE, YEARS };
