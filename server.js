import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer, staffPassword, Problem } from './web.js';

const SLOT = 30; // minutes
const SERVICES = { checkup: 1, cleaning: 1, filling: 2, pain: 1 }; // how many slots each one takes
const PERIODS = { morning: [10 * 60, 14 * 60], evening: [17 * 60, 21 * 60] };
const CLOSED_DAY = 5; // Friday
const DAYS_AHEAD = 14;

// The clinic's own date and time, wherever the server is hosted.
export function cairoNow(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}
const addDays = (day, n) => { const d = new Date(`${day}T00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isClosed = day => new Date(`${day}T00:00Z`).getUTCDay() === CLOSED_DAY;
const timesIn = ([from, to]) => Array.from({ length: (to - from) / SLOT }, (_, i) => from + i * SLOT);

// Accepts Arabic digits, spaces, dashes and a +20 prefix.
export function cleanPhone(raw) {
  const digits = String(raw ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').replace(/^(00)?20(?=1)/, '0');
  return /^01[0125]\d{8}$/.test(digits) ? digits : null;
}

export function createClinic({ database, password, limits, now = cairoNow }) {
  const db = new DatabaseSync(database);
  // The primary key on slots makes a double booking impossible.
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS bookings (id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, service TEXT NOT NULL, day TEXT NOT NULL, time INTEGER NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS slots (day TEXT NOT NULL, time INTEGER NOT NULL, booking INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE, PRIMARY KEY (day, time));`);

  const dayList = () => { const { day } = now(); return Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(day, i)); };
  const slotsFor = (time, service) => Array.from({ length: SERVICES[service] }, (_, i) => time + i * SLOT);
  const takenOn = day => new Set(db.prepare('SELECT time FROM slots WHERE day = ?').all(day).map(r => r.time));
  function isFree(day, time, service, taken = takenOn(day)) {
    const today = now(), needed = slotsFor(time, service);
    return !isClosed(day) && Object.values(PERIODS).some(p => needed.every(m => timesIn(p).includes(m)))
      && !(day === today.day && time <= today.minute) && needed.every(m => !taken.has(m));
  }
  const view = b => ({ service: b.service, day: b.day, time: b.time, name: b.name });

  const routes = [
    { method: 'GET', path: /^\/api\/availability$/, run: ({ query }) => {
      const service = query.get('service');
      if (!Object.hasOwn(SERVICES, service)) throw new Problem(400, 'bad_request');
      return { days: dayList().map(day => {
        const taken = takenOn(day);
        return { day, closed: isClosed(day), periods: Object.fromEntries(Object.entries(PERIODS).map(([name, p]) => [name, timesIn(p).map(time => ({ time, free: isFree(day, time, service, taken) }))])) };
      }) };
    } },
    { method: 'POST', path: /^\/api\/bookings$/, limited: true, run: ({ body }) => {
      const { service, day, time } = body;
      if (!Object.hasOwn(SERVICES, service) || !dayList().includes(day) || !Number.isInteger(time)) throw new Problem(400, 'bad_request');
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '', phone = cleanPhone(body.phone);
      if (!name) throw new Problem(400, 'name');
      if (!phone) throw new Problem(400, 'phone');
      if (!isFree(day, time, service)) throw new Problem(409, 'taken');
      const token = crypto.randomBytes(16).toString('base64url');
      db.exec('BEGIN IMMEDIATE');
      try {
        const { lastInsertRowid } = db.prepare('INSERT INTO bookings (token, service, day, time, name, phone, created) VALUES (?, ?, ?, ?, ?, ?, ?)').run(token, service, day, time, name, phone, Date.now());
        for (const m of slotsFor(time, service)) db.prepare('INSERT INTO slots (day, time, booking) VALUES (?, ?, ?)').run(day, m, lastInsertRowid);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        if (/UNIQUE/.test(error.message)) throw new Problem(409, 'taken');
        throw error;
      }
      return { token, service, day, time, name };
    } },
    // The private token lets patients see or cancel their own booking only.
    { method: 'GET', path: /^\/api\/bookings\/([\w-]{22})$/, run: ({ params }) => {
      const booking = db.prepare('SELECT * FROM bookings WHERE token = ?').get(params[0]);
      if (!booking) throw new Problem(404, 'not_found');
      return view(booking);
    } },
    { method: 'DELETE', path: /^\/api\/bookings\/([\w-]{22})$/, run: ({ params }) => {
      if (!db.prepare('DELETE FROM bookings WHERE token = ?').run(params[0]).changes) throw new Problem(404, 'not_found');
      return { ok: true };
    } },
    { method: 'GET', path: /^\/api\/staff\/bookings$/, staff: true, run: () => {
      const days = dayList();
      return { days: days.map(day => ({ day, closed: isClosed(day) })), bookings: db.prepare('SELECT id, service, day, time, name, phone FROM bookings WHERE day BETWEEN ? AND ? ORDER BY day, time').all(days[0], days.at(-1)) };
    } },
    { method: 'DELETE', path: /^\/api\/staff\/bookings\/(\d+)$/, staff: true, run: ({ params }) => {
      if (!db.prepare('DELETE FROM bookings WHERE id = ?').run(Number(params[0])).changes) throw new Problem(404, 'not_found');
      return { ok: true };
    } }
  ];
  const server = createServer({ publicDir: path.join(import.meta.dirname, 'public'), password, routes, limits });
  server.on('close', () => db.close());
  return server;
}

if (import.meta.main) {
  const dataDir = process.env.DATA_DIR || path.join(import.meta.dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const port = Number(process.env.PORT) || 8125;
  createClinic({ database: path.join(dataDir, 'clinic.db'), password: staffPassword(dataDir) }).listen(port, () => console.log(`Noor Dental: http://localhost:${port}  Staff: http://localhost:${port}/#clinic`));
}
