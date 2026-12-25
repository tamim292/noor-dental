// Stands in for server.js when the site is on a static host such as GitHub Pages.
// Bookings stay in the visitor's own browser.
import { SERVICES, cairoNow, cleanPhone, dayList, isClosed, isFree, slotsFor, availability } from '../rules.js';

const KEY = 'noor-demo';
let memory; // used when the browser blocks localStorage

function seed() {
  const [first, second] = dayList(cairoNow()).slice(1).filter(day => !isClosed(day));
  return { nextId: 4, bookings: [
    { id: 1, token: 'sample-1', service: 'checkup', day: first, time: 630, name: 'Sample: Mona', phone: '01000000001' },
    { id: 2, token: 'sample-2', service: 'filling', day: first, time: 1080, name: 'Sample: Karim', phone: '01000000002' },
    { id: 3, token: 'sample-3', service: 'cleaning', day: second, time: 720, name: 'Sample: Salma', phone: '01000000003' }
  ] };
}
function load() { try { return JSON.parse(localStorage.getItem(KEY)) ?? memory ?? seed(); } catch { return memory ?? seed(); } }
function save(db) { memory = db; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* private mode */ } }
const fail = code => { throw new Error(code); };

function run(db, method, url, body) {
  const { pathname, searchParams } = new URL(url, 'http://demo');
  const [, path, id] = /^\/api\/(availability|login|logout|bookings|staff\/bookings)(?:\/([\w-]+))?$/.exec(pathname) ?? fail('not_found');
  const today = cairoNow();
  const takenOn = day => new Set(db.bookings.filter(b => b.day === day).flatMap(b => slotsFor(b.time, b.service)));
  if (path.startsWith('staff/') && !db.signedIn) fail('signed_out');

  if (path === 'availability') return availability(searchParams.get('service'), takenOn, today);
  if (path === 'login') { if (body.password !== 'demo') fail('wrong_password'); db.signedIn = true; return { ok: true }; }
  if (path === 'logout') { db.signedIn = false; return { ok: true }; }

  if (method === 'DELETE') {
    const i = db.bookings.findIndex(b => path === 'bookings' ? b.token === id : b.id === Number(id));
    if (i < 0) fail('not_found');
    db.bookings.splice(i, 1);
    return { ok: true };
  }
  if (path === 'staff/bookings') {
    const days = dayList(today);
    return { days: days.map(day => ({ day, closed: isClosed(day) })), bookings: db.bookings.filter(b => days.includes(b.day)).sort((a, b) => a.day.localeCompare(b.day) || a.time - b.time) };
  }
  if (method === 'GET') return db.bookings.find(b => b.token === id) ?? fail('not_found');

  const { service, day, time } = body, name = body.name.trim().slice(0, 60), phone = cleanPhone(body.phone);
  if (!name) fail('name');
  if (!phone) fail('phone');
  if (!Object.hasOwn(SERVICES, service) || !dayList(today).includes(day) || !isFree(day, time, service, takenOn(day), today)) fail('taken');
  const booking = { id: db.nextId++, token: crypto.randomUUID(), service, day, time, name, phone };
  db.bookings.push(booking);
  return booking;
}

export async function demo(method, url, body) {
  const db = load();
  const result = structuredClone(run(db, method, url, body));
  save(db);
  return result;
}
