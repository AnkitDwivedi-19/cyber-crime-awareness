require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Database } = require('node:sqlite');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, 'bookings.sqlite'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec(`CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  institution TEXT NOT NULL,
  institution_type TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  preferred_date TEXT NOT NULL,
  students INTEGER NOT NULL,
  session_type TEXT NOT NULL,
  message TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const bookingLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many booking attempts. Please try again in a little while.' } });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' } });
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[+()\d\s-]{7,20}$/;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@12345';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const SESSION_COOKIE = 'cca_admin_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex');
}
function makeSession() {
  const payload = `${Date.now()}.${crypto.randomBytes(24).toString('hex')}`;
  return `${payload}.${sign(payload)}`;
}
function isAuthenticated(req) {
  if (!SESSION_SECRET) return false;
  const raw = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith(`${SESSION_COOKIE}=`));
  if (!raw) return false;
  const token = decodeURIComponent(raw.slice(SESSION_COOKIE.length + 1));
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const issued = Number(parts[0]);
  if (!Number.isFinite(issued) || Date.now() - issued > SESSION_TTL_MS || issued > Date.now() + 60000) return false;
  return safeEqual(parts[2], sign(payload));
}
function requireAdmin(req, res, next) {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Your admin session has expired. Please log in again.' });
  next();
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/bookings', bookingLimiter, (req, res) => {
  const body = req.body || {};
  if (body.website) return res.status(200).json({ message: 'Your request has been received.' });
  const fields = ['institution', 'institutionType', 'contactName', 'email', 'phone', 'address', 'preferredDate', 'students', 'sessionType'];
  for (const field of fields) {
    if (body[field] === undefined || String(body[field]).trim() === '') return res.status(400).json({ error: `Please complete the ${field} field.` });
  }
  const students = Number(body.students);
  const preferredDate = String(body.preferredDate);
  if (!emailPattern.test(String(body.email).trim())) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (!phonePattern.test(String(body.phone).trim())) return res.status(400).json({ error: 'Please enter a valid phone number.' });
  if (!Number.isInteger(students) || students < 1 || students > 10000) return res.status(400).json({ error: 'Student count must be between 1 and 10,000.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || Number.isNaN(Date.parse(preferredDate)) || preferredDate < new Date().toISOString().slice(0, 10)) return res.status(400).json({ error: 'Please choose a valid future date.' });
  const clean = (value, max = 500) => String(value).trim().slice(0, max);
  try {
    const result = db.prepare(`INSERT INTO bookings
      (institution, institution_type, contact_name, email, phone, address, preferred_date, students, session_type, message)
      VALUES (@institution, @institution_type, @contact_name, @email, @phone, @address, @preferred_date, @students, @session_type, @message)`)
      .run({ institution: clean(body.institution, 160), institution_type: clean(body.institutionType, 40),
        contact_name: clean(body.contactName, 120), email: clean(body.email, 180).toLowerCase(), phone: clean(body.phone, 30),
        address: clean(body.address, 500), preferred_date: preferredDate, students,
        session_type: clean(body.sessionType, 80), message: clean(body.message || '', 1500) });
    res.status(201).json({ message: 'Your booking request has been submitted successfully.', bookingId: result.lastInsertRowid });
  } catch (error) {
    console.error('Booking save failed:', error.message);
    res.status(500).json({ error: 'We could not save your request. Please try again later.' });
  }
});

app.post('/api/admin/login', loginLimiter, (req, res) => {
  if (!SESSION_SECRET || SESSION_SECRET.length < 32) return res.status(500).json({ error: 'Admin login is not configured. Set SESSION_SECRET in your .env file (at least 32 characters).' });
  const usernameOk = safeEqual(req.body?.username || '', ADMIN_USERNAME);
  const passwordOk = safeEqual(req.body?.password || '', ADMIN_PASSWORD);
  if (!usernameOk || !passwordOk) return res.status(401).json({ error: 'Incorrect username or password.' });
  const token = makeSession();
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure}`);
  res.json({ message: 'Logged in successfully.' });
});
app.post('/api/admin/logout', (_req, res) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
  res.json({ message: 'Logged out.' });
});
app.get('/api/admin/session', requireAdmin, (_req, res) => res.json({ authenticated: true, username: ADMIN_USERNAME }));
app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM bookings ORDER BY created_at DESC, id DESC LIMIT 500').all();
  const stats = db.prepare(`SELECT COUNT(*) AS total,
    SUM(CASE WHEN status IN ('New','Contacted') THEN 1 ELSE 0 END) AS pending,
    SUM(CASE WHEN status = 'Confirmed' THEN 1 ELSE 0 END) AS approved,
    SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS rejected FROM bookings`).get();
  res.json({ bookings: rows, stats });
});
app.patch('/api/admin/bookings/:id/status', requireAdmin, (req, res) => {
  const allowed = ['New', 'Contacted', 'Confirmed', 'Completed', 'Cancelled'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ error: 'Invalid status.' });
  const result = db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(req.body.status, Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Booking not found.' });
  res.json({ message: 'Booking status updated.' });
});
app.delete('/api/admin/bookings/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM bookings WHERE id = ?').run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Booking not found.' });
  res.json({ message: 'Booking deleted.' });
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => console.log(`Cyber Crime Awareness is running at http://localhost:${PORT}`));
