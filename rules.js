// Booking rules, shared by server.js and the browser-only demo (public/demo.js).
const SLOT = 30; // minutes
export const SERVICES = { checkup: 1, cleaning: 1, filling: 2, pain: 1 }; // how many slots each one takes
const PERIODS = { morning: [10 * 60, 14 * 60], evening: [17 * 60, 21 * 60] };
const CLOSED_DAY = 5; // Friday
const DAYS_AHEAD = 14;

// The clinic's own date and time, wherever the code runs.
export function cairoNow(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}
const addDays = (day, n) => { const d = new Date(`${day}T00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const isClosed = day => new Date(`${day}T00:00Z`).getUTCDay() === CLOSED_DAY;
const timesIn = ([from, to]) => Array.from({ length: (to - from) / SLOT }, (_, i) => from + i * SLOT);

// Accepts Arabic digits, spaces, dashes and a +20 prefix.
export function cleanPhone(raw) {
  const digits = String(raw ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').replace(/^(00)?20(?=1)/, '0');
  return /^01[0125]\d{8}$/.test(digits) ? digits : null;
}

export const dayList = today => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today.day, i));
export const slotsFor = (time, service) => Array.from({ length: SERVICES[service] }, (_, i) => time + i * SLOT);

// `taken` is a Set of the times already booked on that day.
export function isFree(day, time, service, taken, today) {
  const needed = slotsFor(time, service);
  return !isClosed(day) && Object.values(PERIODS).some(p => needed.every(m => timesIn(p).includes(m)))
    && !(day === today.day && time <= today.minute) && needed.every(m => !taken.has(m));
}

export function availability(service, takenOn, today) {
  return { days: dayList(today).map(day => {
    const taken = takenOn(day);
    return { day, closed: isClosed(day), periods: Object.fromEntries(Object.entries(PERIODS).map(([name, p]) => [name, timesIn(p).map(time => ({ time, free: isFree(day, time, service, taken, today) }))])) };
  }) };
}
