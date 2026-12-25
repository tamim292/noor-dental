// Small web server: static files, JSON routes, staff sessions and rate limits. No packages needed.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export class Problem extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
const SESSION_MS = 12 * 60 * 60 * 1000;
const WINDOW_MS = 10 * 60 * 1000;

// Uses STAFF_PASSWORD, or makes a random one on first start and keeps it in the data folder.
export function staffPassword(dataDir) {
  if (process.env.STAFF_PASSWORD) return process.env.STAFF_PASSWORD;
  const file = path.join(dataDir, 'staff-password.txt');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(9).toString('base64url'), { mode: 0o600 });
  console.log(`Staff password is in ${file}`);
  return fs.readFileSync(file, 'utf8').trim();
}

export function createServer({ publicDir, password, routes, limits = { login: 10, write: 20 } }) {
  const sessions = new Map(), hits = new Map();
  const hash = s => crypto.createHash('sha256').update(String(s)).digest();
  const cookieToken = req => /(?:^|;\s*)staff=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
  const isStaff = req => (sessions.get(cookieToken(req)) ?? 0) > Date.now();
  // Behind a hosting proxy, set TRUST_PROXY=1 so limits apply per visitor and not to the proxy.
  const address = req => (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;

  function limit(req, kind) {
    const now = Date.now(), key = `${kind} ${address(req)}`;
    if (hits.size > 5000) for (const [k, h] of hits) if (h.until < now) hits.delete(k);
    let hit = hits.get(key);
    if (!hit || hit.until < now) hits.set(key, hit = { count: 0, until: now + WINDOW_MS });
    if (++hit.count > limits[kind]) throw new Problem(429, 'too_many');
    return key;
  }

  async function readBody(req) {
    // Requiring JSON also stops other websites from submitting forms here.
    if (!req.headers['content-type']?.startsWith('application/json')) throw new Problem(415, 'bad_request');
    let text = '';
    req.setEncoding('utf8');
    for await (const chunk of req) { text += chunk; if (text.length > 10_000) throw new Problem(413, 'bad_request'); }
    let body;
    try { body = JSON.parse(text); } catch { throw new Problem(400, 'bad_request'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem(400, 'bad_request');
    return body;
  }

  const sessionCookie = (req, value, age) => `staff=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
  const builtIn = [
    { method: 'POST', path: /^\/api\/login$/, run: ({ req, res, body }) => {
      const key = limit(req, 'login');
      if (!crypto.timingSafeEqual(hash(body.password), hash(password))) throw new Problem(401, 'wrong_password');
      hits.delete(key);
      for (const [k, until] of sessions) if (until < Date.now()) sessions.delete(k);
      const token = crypto.randomBytes(32).toString('base64url');
      sessions.set(token, Date.now() + SESSION_MS);
      res.setHeader('Set-Cookie', sessionCookie(req, token, SESSION_MS / 1000));
      return { ok: true };
    } },
    { method: 'POST', path: /^\/api\/logout$/, run: ({ req, res }) => {
      sessions.delete(cookieToken(req));
      res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
      return { ok: true };
    } }
  ];

  async function api(req, res, url) {
    const route = [...builtIn, ...routes].find(r => r.method === req.method && r.path.test(url.pathname));
    if (!route) throw new Problem(404, 'not_found');
    if (route.staff && !isStaff(req)) throw new Problem(401, 'signed_out');
    if (route.limited) limit(req, 'write');
    const body = req.method === 'GET' ? {} : await readBody(req);
    return route.run({ req, res, body, query: url.searchParams, params: route.path.exec(url.pathname).slice(1) });
  }

  function file(res, pathname) {
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    // Only plain file names in the public folder can be served.
    if (!/^[\w-]+\.(html|css|js)$/.test(name) || !fs.existsSync(path.join(publicDir, name))) throw new Problem(404, 'not_found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)], 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(path.join(publicDir, name)));
  }

  return http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
    const json = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) json(200, await api(req, res, url));
      else if (req.method === 'GET') file(res, url.pathname);
      else throw new Problem(405, 'bad_request');
    } catch (error) {
      if (!(error instanceof Problem)) console.error(error);
      if (!res.headersSent) json(error.status ?? 500, { error: error instanceof Problem ? error.code : 'server_error' });
    }
  });
}
