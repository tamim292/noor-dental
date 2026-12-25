// Browser helpers: elements, saved values, server calls and language switching.
export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
};

export async function api(method, url, body) {
  let res;
  try { res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
  catch { throw new Error('offline'); }
  const data = await res.json().catch(() => ({ error: 'server_error' }));
  if (!res.ok) throw new Error(data.error);
  return data;
}

// Language choice, page direction and every [data-t] text.
export function language(TEXT, onChange) {
  let lang = new URLSearchParams(location.search).get('lang') || store.get('lang', 'en');
  if (!TEXT[lang]) lang = 'en';
  const apply = () => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = TEXT[lang].page;
    document.querySelectorAll('[data-t]').forEach(n => { n.textContent = TEXT[lang][n.dataset.t]; });
    $('lang').textContent = lang === 'ar' ? 'English' : 'العربية';
    $('lang').lang = lang === 'ar' ? 'en' : 'ar';
    onChange();
  };
  $('lang').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; store.set('lang', lang); apply(); };
  return { get code() { return lang; }, get t() { return TEXT[lang]; }, apply };
}
