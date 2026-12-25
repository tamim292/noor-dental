import { $, el, store, api, language } from './common.js';

const SERVICES = [
  { id: 'checkup', mins: 30, name: { en: 'Check-up', ar: 'كشف' } },
  { id: 'cleaning', mins: 30, name: { en: 'Cleaning', ar: 'تنظيف الأسنان' } },
  { id: 'filling', mins: 60, name: { en: 'Filling', ar: 'حشو' } },
  { id: 'pain', mins: 30, name: { en: 'Tooth pain', ar: 'ألم في الأسنان' } }
];
const TEXT = {
  en: { page: 'Noor Dental: book an appointment', brand: 'Noor Dental', navBook: 'Book', navClinic: 'Staff', title: 'Book your dentist in under a minute.', intro: 'Pick a treatment, then a time that suits you. The clinic is open Saturday to Thursday.', chooseService: 'What do you need?', chooseDay: 'Which day?', chooseTime: 'What time?', yourDetails: 'Your details', name: 'Full name', phone: 'Egyptian mobile number', confirm: 'Confirm booking', confirming: 'Booking', hint: 'This is a demo clinic, so please use made-up details.', doneTitle: 'Your appointment is booked', calendar: 'Add to calendar', again: 'Book another', cancelMine: 'Cancel appointment', cancelled: 'Your appointment is cancelled.', clinicTitle: 'Clinic schedule', footer: 'Demo project by Tamim Moharam. Noor Dental is not a real clinic.', morning: 'Morning', evening: 'Evening', closed: 'Closed', mins: n => `${n} minutes`, pickTime: 'Choose a time to continue.', noTimes: 'No times are left on this day. Try another day.', at: (s, d, h) => `${s}, ${d} at ${h}`, cancel: 'Cancel', count: n => n === 1 ? '1 appointment' : `${n} appointments`, sure: 'Cancel this appointment?', signIn: 'Staff sign-in', password: 'Password', signInButton: 'Sign in', logout: 'Sign out', loading: 'Loading times',
    errors: { slot: 'Choose a time for your appointment.', taken: 'That time has just been taken. Choose another one.', name: 'Enter your name.', phone: 'Enter an 11-digit mobile number that starts with 010, 011, 012 or 015.', too_many: 'Too many attempts. Wait 10 minutes and try again.', wrong_password: 'That password is not right.', offline: 'You seem to be offline. Check your connection and try again.' }, other: 'Something went wrong. Try again.' },
  ar: { page: 'عيادة نور للأسنان: احجز موعدك', brand: 'عيادة نور للأسنان', navBook: 'الحجز', navClinic: 'الموظفون', title: 'احجز موعد الأسنان في أقل من دقيقة.', intro: 'اختر الخدمة ثم الوقت المناسب لك. العيادة مفتوحة من السبت إلى الخميس.', chooseService: 'ما الخدمة التي تحتاجها؟', chooseDay: 'أي يوم؟', chooseTime: 'أي ساعة؟', yourDetails: 'بياناتك', name: 'الاسم بالكامل', phone: 'رقم موبايل مصري', confirm: 'تأكيد الحجز', confirming: 'جارٍ الحجز', hint: 'هذه عيادة تجريبية، لذلك استخدم بيانات غير حقيقية.', doneTitle: 'تم حجز موعدك', calendar: 'أضف إلى التقويم', again: 'حجز موعد آخر', cancelMine: 'إلغاء الموعد', cancelled: 'تم إلغاء موعدك.', clinicTitle: 'جدول العيادة', footer: 'مشروع تجريبي من تصميم Tamim Moharam. عيادة نور للأسنان ليست عيادة حقيقية.', morning: 'صباحًا', evening: 'مساءً', closed: 'مغلق', mins: n => `${n} دقيقة`, pickTime: 'اختر الوقت للمتابعة.', noTimes: 'لا توجد مواعيد متاحة في هذا اليوم. جرّب يومًا آخر.', at: (s, d, h) => `${s}، ${d} الساعة ${h}`, cancel: 'إلغاء', count: n => `عدد المواعيد: ${n}`, sure: 'هل تريد إلغاء هذا الموعد؟', signIn: 'دخول الموظفين', password: 'كلمة المرور', signInButton: 'دخول', logout: 'تسجيل الخروج', loading: 'جارٍ تحميل المواعيد',
    errors: { slot: 'اختر وقت الموعد.', taken: 'تم حجز هذا الوقت للتو. اختر وقتًا آخر.', name: 'اكتب اسمك.', phone: 'اكتب رقم موبايل من 11 رقمًا يبدأ بـ 010 أو 011 أو 012 أو 015.', too_many: 'محاولات كثيرة. انتظر 10 دقائق ثم حاول مجددًا.', wrong_password: 'كلمة المرور غير صحيحة.', offline: 'يبدو أنك غير متصل بالإنترنت. تحقق من الاتصال وحاول مجددًا.' }, other: 'حدث خطأ. حاول مرة أخرى.' }
};

const state = { service: 'checkup', day: null, time: null, days: null };
const staff = { days: [], bookings: [], day: null };
let mine = store.get('noor-booking', null), timer;
const L = language(TEXT, draw);
const errorText = e => L.t.errors[e.message] ?? L.t.other;
const locale = () => L.code === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
const serviceOf = id => SERVICES.find(s => s.id === id);
const dateOf = key => new Date(`${key}T00:00`);
const clock = m => new Date(2000, 0, 1, 0, m).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit', hour12: true });
const longDay = key => dateOf(key).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
const describe = b => L.t.at(serviceOf(b.service).name[L.code], longDay(b.day), clock(b.time));
const hasSpace = d => Object.values(d.periods).flat().some(s => s.free);
const slotFree = () => Object.values(state.days?.find(d => d.day === state.day)?.periods ?? {}).flat().some(s => s.free && s.time === state.time);

function pick(group, value, checked, disabled, onPick, ...content) {
  return el('label', { className: 'pick' }, el('input', { type: 'radio', name: group, value, checked, disabled, onchange: onPick }), el('span', { className: 'tile' }, ...content));
}
const dayTiles = (group, days, selected, isOff, onPick) => days.map(d => pick(group, d.day, d.day === selected, isOff(d), () => onPick(d.day), dateOf(d.day).toLocaleDateString(locale(), { weekday: 'short' }),
  el('strong', { textContent: dateOf(d.day).getDate() }), el('small', { textContent: d.closed ? L.t.closed : dateOf(d.day).toLocaleDateString(locale(), { month: 'short' }) })));

// Booking page
async function loadTimes() {
  const service = state.service;
  try {
    const { days } = await api('GET', `/api/availability?service=${service}`);
    if (service !== state.service) return; // a newer choice is already loading
    state.days = days;
    if (!days.some(d => d.day === state.day && hasSpace(d))) state.day = days.find(hasSpace)?.day ?? null;
    if (!slotFree()) state.time = null;
    drawTimes();
  } catch (e) { $('slot-error').textContent = errorText(e); }
}
function drawTimes() {
  if (!state.days) return $('slots').replaceChildren(L.t.loading);
  $('days').replaceChildren(...dayTiles('day', state.days, state.day, d => !hasSpace(d), day => { state.day = day; state.time = null; drawSlots(); }));
  drawSlots();
}
function drawSlots() {
  const day = state.days.find(d => d.day === state.day);
  $('slots').replaceChildren(...(day ? Object.entries(day.periods).map(([name, slots]) => el('div', { className: 'period' }, el('h3', { textContent: L.t[name] }),
    el('div', { className: 'row' }, ...slots.map(s => pick('time', s.time, s.time === state.time, !s.free, () => { state.time = s.time; $('slot-error').textContent = ''; drawSummary(); }, clock(s.time)))))) : [el('p', { textContent: L.t.noTimes })]));
  drawSummary();
}
function drawSummary() { $('summary').textContent = state.time === null ? L.t.pickTime : describe(state); }
function drawMine() {
  $('done').hidden = !mine;
  $('form').hidden = Boolean(mine);
  if (mine) $('done-text').textContent = describe(mine);
}
function setError(id, code) {
  $(`${id}-error`).textContent = code ? errorText({ message: code }) : '';
  $(id)?.setAttribute('aria-invalid', Boolean(code));
}

$('form').onsubmit = async e => {
  e.preventDefault();
  if ($('confirm').disabled) return;
  const name = $('name').value.trim(), phone = $('phone').value.trim();
  setError('slot', state.time === null ? 'slot' : ''); setError('name', name ? '' : 'name'); setError('phone', phone ? '' : 'phone');
  if (state.time === null) return document.querySelector('[name=time]:not(:disabled)')?.focus();
  if (!name || !phone) return $(name ? 'phone' : 'name').focus();
  $('confirm').disabled = true;
  $('confirm').textContent = L.t.confirming;
  try {
    mine = await api('POST', '/api/bookings', { service: state.service, day: state.day, time: state.time, name, phone });
    store.set('noor-booking', mine);
    state.time = null;
    $('done-error').textContent = '';
    drawMine();
    $('done').focus();
  } catch (err) {
    const field = ['name', 'phone'].includes(err.message) ? err.message : 'slot';
    if (err.message === 'taken') await loadTimes();
    setError(field, err.message);
    if (field === 'slot') $('slots').scrollIntoView({ block: 'center' }); else $(field).focus();
  }
  $('confirm').disabled = false;
  $('confirm').textContent = L.t.confirm;
};
['name', 'phone'].forEach(id => { $(id).oninput = () => setError(id, ''); });

function forgetMine() { mine = null; store.set('noor-booking', null); drawMine(); loadTimes(); }
$('again').onclick = () => { forgetMine(); $('notice').textContent = ''; $('form').scrollIntoView(); };
$('cancel-mine').onclick = async () => {
  if (!confirm(L.t.sure)) return;
  try { await api('DELETE', `/api/bookings/${mine.token}`, {}); }
  catch (e) { if (e.message !== 'not_found') { $('done-error').textContent = errorText(e); return; } }
  forgetMine();
  $('notice').textContent = L.t.cancelled;
};
$('calendar').onclick = () => {
  const { name, mins } = serviceOf(mine.service), pad = n => String(n).padStart(2, '0');
  const at = m => `TZID=Africa/Cairo:${mine.day.replaceAll('-', '')}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Noor Dental demo//EN', 'BEGIN:VEVENT', `UID:${mine.token}@noor-dental-demo`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;${at(mine.time)}`, `DTEND;${at(mine.time + mins)}`, `SUMMARY:${L.t.brand}: ${name[L.code]}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  el('a', { href: url, download: 'appointment.ics' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Staff page
async function loadStaff() {
  clearTimeout(timer);
  if (location.hash !== '#clinic') return;
  try {
    const before = JSON.stringify(staff.bookings);
    const data = await api('GET', '/api/staff/bookings');
    Object.assign(staff, data);
    if (!staff.days.some(d => d.day === staff.day)) staff.day = staff.days.find(d => !d.closed).day;
    const opening = $('board').hidden;
    showBoard(true);
    $('staff-error').textContent = '';
    if (opening || before !== JSON.stringify(staff.bookings)) drawStaff();
  } catch (e) {
    if (e.message === 'signed_out') { showBoard(false); $('password').focus(); return; }
    $('staff-error').textContent = errorText(e);
  }
  timer = setTimeout(loadStaff, 10000);
}
function showBoard(on) { $('board').hidden = $('logout').hidden = !on; $('login').hidden = on; }
function drawStaff() {
  if (!staff.days.length) return;
  $('clinic-days').replaceChildren(...dayTiles('clinic-day', staff.days, staff.day, d => d.closed, day => { staff.day = day; drawSchedule(); }));
  drawSchedule();
}
function drawSchedule() {
  const list = staff.bookings.filter(b => b.day === staff.day);
  $('clinic-count').textContent = `${longDay(staff.day)}. ${L.t.count(list.length)}`;
  $('schedule').replaceChildren(...list.map(b => {
    const cancel = el('button', { type: 'button', textContent: L.t.cancel, onclick: async () => {
      if (!confirm(L.t.sure)) return;
      let failed = '';
      try { await api('DELETE', `/api/staff/bookings/${b.id}`, {}); } catch (e) { if (e.message !== 'not_found') failed = errorText(e); }
      await loadStaff();
      if (failed) $('staff-error').textContent = failed;
    } });
    cancel.setAttribute('aria-label', `${L.t.cancel}: ${b.name}, ${clock(b.time)}`);
    return el('li', {}, el('time', { textContent: clock(b.time) }), el('div', { textContent: b.name }, el('small', {}, `${serviceOf(b.service).name[L.code]} · `, el('bdi', { textContent: b.phone }))), cancel);
  }));
}
$('login').onsubmit = async e => {
  e.preventDefault();
  $('login-error').textContent = '';
  try { await api('POST', '/api/login', { password: $('password').value }); $('password').value = ''; await loadStaff(); }
  catch (err) { $('login-error').textContent = errorText(err); }
};
$('logout').onclick = async () => {
  try { await api('POST', '/api/logout', {}); clearTimeout(timer); Object.assign(staff, { days: [], bookings: [] }); $('schedule').replaceChildren(); showBoard(false); }
  catch (e) { $('staff-error').textContent = errorText(e); }
};

function route() {
  const clinic = location.hash === '#clinic';
  $('view-clinic').hidden = !clinic;
  $('view-book').hidden = clinic;
  $(clinic ? 'nav-clinic' : 'nav-book').setAttribute('aria-current', 'page');
  $(clinic ? 'nav-book' : 'nav-clinic').removeAttribute('aria-current');
  if (clinic) loadStaff(); else { clearTimeout(timer); loadTimes(); }
}
function draw() {
  ['slot', 'name', 'phone'].forEach(id => setError(id, ''));
  $('notice').textContent = '';
  $('services').replaceChildren(...SERVICES.map(s => pick('service', s.id, s.id === state.service, false, () => { state.service = s.id; loadTimes(); }, s.name[L.code], el('small', { textContent: L.t.mins(s.mins) }))));
  drawTimes(); drawMine(); drawStaff();
}
window.onhashchange = () => { route(); scrollTo(0, 0); };

L.apply();
route();
// Forget a saved booking that the clinic has cancelled.
if (mine) api('GET', `/api/bookings/${mine.token}`).catch(e => { if (e.message === 'not_found') { forgetMine(); $('notice').textContent = L.t.cancelled; } });
