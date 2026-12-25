import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createClinic, cleanPhone, cairoNow } from './server.js';

// Saturday 2 January 2027, 11:10 in the morning at the clinic.
const now = () => ({ day: '2027-01-02', minute: 670 });
async function start(t) {
  const server = createClinic({ database: ':memory:', password: 'test-only', limits: { login: 3, write: 100 }, now });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return { status: res.status, body: await res.json() };
  };
}
const booking = { service: 'filling', day: '2027-01-03', time: 600, name: 'Test Patient', phone: '01012345678' };
const free = async (call, service, day, time) => Object.values((await call('GET', `/api/availability?service=${service}`)).body.days.find(d => d.day === day).periods).flat().find(s => s.time === time).free;

test('a booking blocks every slot it covers', async t => {
  const call = await start(t);
  assert.equal((await call('POST', '/api/bookings', booking)).status, 200);
  assert.equal(await free(call, 'checkup', '2027-01-03', 600), false);
  assert.equal(await free(call, 'checkup', '2027-01-03', 630), false);
  assert.equal(await free(call, 'checkup', '2027-01-03', 660), true);
  assert.equal((await call('POST', '/api/bookings', { ...booking, service: 'checkup', time: 630 })).body.error, 'taken');
});

test('only one of many simultaneous requests gets the slot', async t => {
  const call = await start(t);
  const results = await Promise.all(Array.from({ length: 20 }, () => call('POST', '/api/bookings', booking)));
  assert.equal(results.filter(r => r.status === 200).length, 1);
  assert.equal(results.filter(r => r.status === 409).length, 19);
});

test('past, closed and unsuitable times are refused', async t => {
  const call = await start(t);
  for (const change of [{ day: '2027-01-02', time: 660 }, { day: '2027-01-08' }, { time: 810 }, { time: 615 }, { time: 900 }]) assert.equal((await call('POST', '/api/bookings', { ...booking, ...change })).status, 409, JSON.stringify(change));
  for (const change of [{ day: '2027-02-20' }, { day: '2027-01-01' }, { service: 'toString' }, { name: ' ' }, { phone: '123' }]) assert.equal((await call('POST', '/api/bookings', { ...booking, ...change })).status, 400, JSON.stringify(change));
  assert.equal((await call('POST', '/api/bookings', { ...booking, service: 'checkup', day: '2027-01-02', time: 690 })).status, 200);
});

test('patients can cancel their own booking and free the time', async t => {
  const call = await start(t);
  const { token } = (await call('POST', '/api/bookings', booking)).body;
  assert.equal((await call('GET', `/api/bookings/${token}`)).body.time, 600);
  assert.equal((await call('DELETE', `/api/bookings/${'x'.repeat(22)}`, {})).status, 404);
  assert.equal((await call('DELETE', `/api/bookings/${token}`, {})).status, 200);
  assert.equal(await free(call, 'filling', '2027-01-03', 600), true);
});

test('only signed-in staff can see or cancel bookings', async t => {
  const call = await start(t);
  await call('POST', '/api/bookings', booking);
  assert.equal((await call('GET', '/api/staff/bookings')).status, 401);
  assert.equal((await call('DELETE', '/api/staff/bookings/1', {})).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'wrong' })).status, 401);
  await call('POST', '/api/login', { password: 'test-only' });
  const { bookings } = (await call('GET', '/api/staff/bookings')).body;
  assert.equal(bookings[0].phone, '01012345678');
  assert.equal((await call('DELETE', `/api/staff/bookings/${bookings[0].id}`, {})).status, 200);
  assert.equal(await free(call, 'filling', '2027-01-03', 600), true);
});

test('phone numbers and clinic time', () => {
  for (const ok of ['010 1234 5678', '+20 101-234-5678', '00201012345678', '٠١٠١٢٣٤٥٦٧٨']) assert.equal(cleanPhone(ok), '01012345678');
  for (const bad of ['', null, '0131234567', '02012345678', '010123456789']) assert.equal(cleanPhone(bad), null);
  assert.deepEqual(cairoNow(new Date('2027-01-02T22:30:00Z')), { day: '2027-01-03', minute: 30 });
});

test('the browser-only demo books, refuses a double booking and guards the staff view', async () => {
  const { demo } = await import('./public/demo.js');
  const { days } = await demo('GET', '/api/availability?service=filling');
  const day = days.find((d, i) => i > 0 && !d.closed && d.periods.morning.some(s => s.free));
  const time = day.periods.morning.find(s => s.free).time;
  const body = { service: 'filling', day: day.day, time, name: 'Test Patient', phone: '01012345678' };
  const mine = await demo('POST', '/api/bookings', body);
  await assert.rejects(demo('POST', '/api/bookings', { ...body, service: 'checkup', time: time + 30 }), { message: 'taken' });
  await assert.rejects(demo('GET', '/api/staff/bookings'), { message: 'signed_out' });
  await demo('POST', '/api/login', { password: 'demo' });
  assert.ok((await demo('GET', '/api/staff/bookings')).bookings.some(b => b.id === mine.id));
  await demo('DELETE', `/api/bookings/${mine.token}`, {});
  await assert.rejects(demo('GET', `/api/bookings/${mine.token}`), { message: 'not_found' });
});
