require('dotenv').config();
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { connect, nextId, seedPasswords, requireSetup, nowText, dbName, NOCASE, YEARS } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === 'production';
let client, c;

// Sends errors from async routes to the error handler.
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
// Runs several changes as one all-or-nothing transaction.
const transaction = fn => client.withSession(s => s.withTransaction(() => fn(s)));

function setupApp() {
if (production) app.set('trust proxy', 1); // Render's HTTPS proxy: needed for the secure cookie
app.get('/healthz', (req, res) => res.send('ok'));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
 store: MongoStore.create({ client, dbName, collectionName: 'sessions', ttl: 8 * 60 * 60 }),
 secret: process.env.SESSION_SECRET || 'local-development-secret-change-this-before-deployment-2026',
 resave: false, saveUninitialized: false,
 cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 8 * 60 * 60 * 1000 }
}));
app.use('/api/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/lock', rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/year', rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use(express.static(path.join(__dirname, 'public')));

const auth = (req,res,next) => req.session.user ? next() : res.status(401).json({error:'Please log in again.'});
const validDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v+'T00:00:00Z'));
const SCOPES = ['students', 'reports'];
const scopeKey = s => s === 'students' ? 'studentsOpen' : 'reportsOpen';
const needLock = scope => (req, res, next) => req.session[scopeKey(scope)] ? next() : res.status(403).json({ error: scope === 'students' ? 'Student list is hidden. Unhide it with the password.' : 'Final reports are locked. Enter the password.', locked: true, scope });
const checkLockPassword = async (scope, pw) => { const row = await c.app_locks.findOne({ _id: scope }); return !!row && bcrypt.compareSync(String(pw || ''), row.password_hash); };
const dupRoll = async (roll, year, exceptId) => !!(await c.students.findOne({ year, roll_no: roll, _id: { $ne: exceptId || 0 } }, { collation: NOCASE }));
const dupMsg = (roll, year) => `Register number "${roll}" already exists in ${year}. Please use a different register number.`;
const parseYear = v => { const y = Number(v); return YEARS.includes(y) ? y : null; };
const isUnlocked = (req, y) => !!(req.session.unlocked && req.session.unlocked[y]);
const cycleStart = async y => (await c.year_cycles.findOne({ _id: y }))?.start_date || null;
const checkYearPassword = async (y, pw) => {
 const row = await c.year_passwords.findOne({ _id: y });
 return !!row && bcrypt.compareSync(String(pw || ''), row.password_hash);
};
const studentsOfYear = (y, options) => c.students.find({ year_no: y }, options).collation(NOCASE).sort({ roll_no: 1 }).toArray();
const statusByStudent = async (students, date) => new Map((await c.attendance.find({ attendance_date: date, student_id: { $in: students.map(s => s._id) } }).toArray()).map(a => [a.student_id, a.status]));
const toStudent = ({ _id, year_no, ...rest }) => ({ id: _id, ...rest });

app.post('/api/login', wrap(async (req,res) => {
 const { username, password } = req.body || {};
 const user = await c.users.findOne({ username: String(username||'').trim() });
 if (!user || !bcrypt.compareSync(String(password||''), user.password_hash)) return res.status(401).json({error:'Username or password is incorrect.'});
 req.session.regenerate(err => { if (err) return res.status(500).json({error:'Could not create login session.'}); req.session.user = { id:user._id, username:user.username, name:user.full_name, role:user.role }; res.json({user:req.session.user}); });
}));
app.post('/api/logout', auth, (req,res) => req.session.destroy(() => res.json({ok:true})));
app.get('/api/me', auth, (req,res) => res.json({user:req.session.user}));

app.get('/api/dashboard', auth, wrap(async (req,res) => {
 const today = validDate(req.query.date) ? req.query.date : new Date().toISOString().slice(0,10);
 const students = await c.students.countDocuments();
 const list = await c.students.find({}, { projection: { year_no: 1 } }).toArray();
 const marks = await c.attendance.find({ attendance_date: today }).toArray();
 const yearOf = new Map(list.map(s => [s._id, s.year_no]));
 const count = st => marks.filter(a => a.status === st).length;
 const byYear = {};
 for (const y of YEARS) {
  const row = { students: list.filter(s => s.year_no === y).length, present: 0, absent: 0, late: 0 };
  for (const a of marks) if (yearOf.get(a.student_id) === y) row[a.status.toLowerCase()]++;
  byYear[y] = row;
 }
 res.json({students, present: count('Present'), absent: count('Absent'), late: count('Late'), today, byYear});
}));

// Who was present / absent / late today in one year (for the dashboard buttons).
app.get('/api/dashboard/year/:y', auth, wrap(async (req,res) => {
 const y = parseYear(req.params.y); if (!y) return res.status(400).json({error:'Invalid year.'});
 const date = validDate(req.query.date) ? req.query.date : new Date().toISOString().slice(0,10);
 const students = await studentsOfYear(y);
 const marks = await statusByStudent(students, date);
 res.json({year:y, date, rows: students.map(s => ({ id:s._id, roll_no:s.roll_no, name:s.name, status: marks.get(s._id) || null }))});
}));

// ---- Student-list and Reports passwords ----
app.post('/api/lock/unlock', auth, wrap(async (req,res) => {
 const scope = req.body?.scope;
 if (!SCOPES.includes(scope)) return res.status(400).json({error:'Invalid request.'});
 if (!await checkLockPassword(scope, req.body?.password)) return res.status(403).json({error:'Wrong password.'});
 req.session[scopeKey(scope)] = true; res.json({ok:true});
}));
app.post('/api/lock/lock', auth, (req,res) => { const scope = req.body?.scope; if (SCOPES.includes(scope)) req.session[scopeKey(scope)] = false; res.json({ok:true}); });
app.post('/api/lock/password', auth, wrap(async (req,res) => {
 const { scope, current, next } = req.body || {};
 if (!SCOPES.includes(scope)) return res.status(400).json({error:'Invalid request.'});
 if (!await checkLockPassword(scope, current)) return res.status(403).json({error:'Current password is wrong.'});
 if (typeof next !== 'string' || next.length < 6) return res.status(400).json({error:'New password must be at least 6 characters.'});
 await c.app_locks.updateOne({ _id: scope }, { $set: { password_hash: bcrypt.hashSync(next, 10) } });
 res.json({ok:true});
}));

// ---- Year passwords / locks / reset ----
app.post('/api/year/unlock', auth, wrap(async (req,res) => {
 const y = parseYear(req.body?.year);
 if (!y) return res.status(400).json({error:'Choose a valid year.'});
 if (!await checkYearPassword(y, req.body?.password)) return res.status(403).json({error:'Wrong password for this year.'});
 req.session.unlocked = { ...(req.session.unlocked || {}), [y]: true };
 res.json({ok:true});
}));
app.post('/api/year/lock', auth, (req,res) => { req.session.unlocked = {}; res.json({ok:true}); });
app.get('/api/year/cycles', auth, wrap(async (req,res) => {
 const out = {}; for (const y of YEARS) out[y] = await cycleStart(y); res.json(out);
}));
app.post('/api/year/reset', auth, wrap(async (req,res) => {
 const y = parseYear(req.body?.year); const { start_date, password } = req.body || {};
 if (!y || !validDate(start_date)) return res.status(400).json({error:'Choose a year and a valid start date.'});
 if (!await checkYearPassword(y, password)) return res.status(403).json({error:'Wrong password for this year.'});
 await transaction(async session => {
  const ids = (await c.students.find({ year_no: y }, { session, projection: { _id: 1 } }).toArray()).map(r => r._id);
  await c.attendance.deleteMany({ student_id: { $in: ids } }, { session });
  await c.year_cycles.updateOne({ _id: y }, { $set: { start_date } }, { upsert: true, session });
 });
 res.json({ok:true, start_date});
}));
app.post('/api/year/password', auth, wrap(async (req,res) => {
 const y = parseYear(req.body?.year); const { current, next } = req.body || {};
 if (!y) return res.status(400).json({error:'Choose a valid year.'});
 if (!await checkYearPassword(y, current)) return res.status(403).json({error:'Current password is wrong.'});
 if (typeof next !== 'string' || next.length < 6) return res.status(400).json({error:'New password must be at least 6 characters.'});
 await c.year_passwords.updateOne({ _id: y }, { $set: { password_hash: bcrypt.hashSync(next, 10) } });
 res.json({ok:true});
}));

// ---- Students ----
app.get('/api/students', auth, needLock('students'), wrap(async (req,res) => res.json((await c.students.find().collation(NOCASE).sort({ year: 1, roll_no: 1 }).toArray()).map(toStudent))));
app.post('/api/students', auth, wrap(async (req,res) => {
 const {roll_no,name,department='Department of Computer Science',year,start_date,college='Government Arts and Science College, Mettur',email=''} = req.body || {};
 if (![roll_no,name,department,year,start_date].every(v=>typeof v==='string'&&v.trim()) || !validDate(start_date)) return res.status(400).json({error:'Fill register number, name, department, year and valid start date.'});
 const dup = () => res.status(400).json({error:dupMsg(roll_no.trim(), year.trim()), code:'DUPLICATE_ROLL'});
 if (await dupRoll(roll_no.trim(), year.trim())) return dup();
 try {
  const id = await nextId(c, 'students');
  await c.students.insertOne({ _id:id, roll_no:roll_no.trim(), name:name.trim(), college:college.trim(), department:department.trim(), year:year.trim(), year_no:parseInt(year,10)||0, start_date, email:String(email).trim(), created_at:nowText() });
  req.session.studentsOpen = false; res.status(201).json({id});
 } catch(e) { if (e.code === 11000) return dup(); res.status(400).json({error:'Could not save student.'}); }
}));
app.put('/api/students/:id', auth, needLock('students'), wrap(async (req,res) => {
 const {roll_no,name,department,year,start_date,college,email=''}=req.body||{};
 if (![roll_no,name,department,year,start_date,college].every(v=>typeof v==='string'&&v.trim()) || !validDate(start_date)) return res.status(400).json({error:'Please complete all required fields.'});
 const dup = () => res.status(400).json({error:dupMsg(roll_no.trim(), year.trim()), code:'DUPLICATE_ROLL'});
 if (await dupRoll(roll_no.trim(), year.trim(), Number(req.params.id))) return dup();
 try {
  const r = await c.students.updateOne({ _id: Number(req.params.id) }, { $set: { roll_no:roll_no.trim(), name:name.trim(), college:college.trim(), department:department.trim(), year:year.trim(), year_no:parseInt(year,10)||0, start_date, email:String(email).trim() } });
  if (!r.matchedCount) return res.status(404).json({error:'Student not found.'});
  req.session.studentsOpen = false; res.json({ok:true});
 } catch(e) { if (e.code === 11000) return dup(); res.status(400).json({error:'Could not update student.'}); }
}));
app.delete('/api/students/:id', auth, needLock('students'), wrap(async (req,res) => {
 const id = Number(req.params.id);
 await transaction(async session => { // also delete attendance (was ON DELETE CASCADE)
  await c.attendance.deleteMany({ student_id: id }, { session });
  await c.students.deleteOne({ _id: id }, { session });
 });
 res.json({ok:true});
}));

// ---- Attendance (per year, password protected) ----
app.get('/api/attendance', auth, wrap(async (req,res) => {
 const date=req.query.date, y=parseYear(req.query.year);
 if(!y) return res.status(400).json({error:'Choose a year.'});
 if(!validDate(date)) return res.status(400).json({error:'Choose a valid attendance date.'});
 if(!isUnlocked(req,y)) return res.status(403).json({error:'Password required for this year.', locked:true});
 const students = await studentsOfYear(y);
 const marks = await statusByStudent(students, date);
 res.json({start_date: await cycleStart(y), rows: students.map(s => ({ id:s._id, roll_no:s.roll_no, name:s.name, department:s.department, year:s.year, status: marks.get(s._id) || null }))});
}));
app.post('/api/attendance', auth, wrap(async (req,res) => {
 const {date,records}=req.body||{}; const y=parseYear(req.body?.year);
 if(!y||!validDate(date)||!Array.isArray(records))return res.status(400).json({error:'Select a year, a valid date and attendance records.'});
 if(!isUnlocked(req,y)) return res.status(403).json({error:'Password required for this year.', locked:true});
 const start = await cycleStart(y);
 if (start && date < start) return res.status(400).json({error:`This year's attendance starts on ${start}. Choose a later date.`});
 const ids = new Set((await c.students.find({ year_no: y }, { projection: { _id: 1 } }).toArray()).map(r => r._id));
 const items = records.filter(i => i && ids.has(Number(i.student_id)) && ['Present','Absent','Late'].includes(i.status));
 try {
  if (items.length) {
   const first = await nextId(c, 'attendance', items.length);
   const ops = items.map((i, n) => ({ updateOne: { filter: { student_id: Number(i.student_id), attendance_date: date }, update: { $set: { status: i.status }, $setOnInsert: { _id: first + n } }, upsert: true } }));
   await transaction(session => c.attendance.bulkWrite(ops, { session }));
  }
  res.json({ok:true,count:items.length});
 } catch(e) { console.error('Attendance save failed:', e.message); res.status(400).json({error:'Could not save attendance. Check the student list.'}); }
}));

// ---- Reports (all years, or one year) ----
app.get('/api/reports', auth, needLock('reports'), wrap(async (req,res) => {
 const y = req.query.year && req.query.year !== 'all' ? parseYear(req.query.year) : null;
 if (req.query.year && req.query.year !== 'all' && !y) return res.status(400).json({error:'Invalid year.'});
 const students = await c.students.find(y ? { year_no: y } : {}).collation(NOCASE).sort({ year_no: 1, roll_no: 1 }).toArray();
 const starts = new Map((await c.year_cycles.find().toArray()).map(r => [r._id, r.start_date]));
 const totals = new Map(students.map(s => [s._id, { present:0, absent:0, late:0, marked:0 }]));
 const marks = c.attendance.find({ student_id: { $in: students.map(s => s._id) } });
 const yearOf = new Map(students.map(s => [s._id, s.year_no]));
 // Attendance counts only from the year's current start date (set by Reset).
 for await (const a of marks) {
  if (a.attendance_date < (starts.get(yearOf.get(a.student_id)) || '0000-00-00')) continue;
  const t = totals.get(a.student_id); t[a.status.toLowerCase()]++; t.marked++;
 }
 res.json(students.map(s => { const t = totals.get(s._id); return { id:s._id, roll_no:s.roll_no, name:s.name, college:s.college, department:s.department, year:s.year, start_date:s.start_date, ...t, year_no:s.year_no, percentage:Math.min(100,(t.present/90)*100) }; }));
}));

app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
app.use((err, req, res, next) => {
 if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Invalid request.' });
 console.error('Server error:', err.message);
 res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
}

async function start() {
 if (production && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set.');
 ({ client, c } = await connect());
 await requireSetup(c);
 await seedPasswords(c);
 setupApp();
 const server = app.listen(PORT,'0.0.0.0',()=>console.log(`College Attendance app running at http://localhost:${PORT}`));
 const stop = () => {
  setTimeout(() => process.exit(1), 10000).unref();
  server.close(async () => { await client.close().catch(() => {}); process.exit(0); });
 };
 process.once('SIGTERM', stop); process.once('SIGINT', stop);
}
start().catch(async e => { console.error('Could not start:', e.message); await client?.close(); process.exit(1); });
