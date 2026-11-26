import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_FILE = process.env.DATA_FILE || path.join(ROOT, 'data', 'db.json');
const SESSION_TTL = 30 * 24 * 3600 * 1000;
const COOKIE = 'cb_session';

const store = new Store(DATA_FILE);
const db = store.data;

// ---------- auth ----------

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${crypto.scryptSync(pw, salt, 32).toString('hex')}`;
}

function verifyPassword(pw, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const actual = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

let initialPassword = null;
if (process.env.RESET_PASSWORD) {
  db.auth.passwordHash = hashPassword(process.env.RESET_PASSWORD);
  db.auth.sessions = {};
  store.save();
} else if (!db.auth.passwordHash) {
  initialPassword = String(crypto.randomInt(100000, 1000000));
  db.auth.passwordHash = hashPassword(initialPassword);
  store.save();
}

function getSession(req) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]+)`).exec(req.headers.cookie || '');
  if (!m) return null;
  const exp = db.auth.sessions[m[1]];
  return exp && exp > Date.now() ? m[1] : null;
}

// Simple per-IP lockout so a public IP can't be brute-forced.
const loginFails = new Map(); // ip -> { count, until }
function loginBlocked(ip) {
  const f = loginFails.get(ip);
  return f && f.until > Date.now();
}
function recordLoginFail(ip) {
  const f = loginFails.get(ip) || { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= 5) {
    f.until = Date.now() + 60_000;
    f.count = 0;
  }
  loginFails.set(ip, f);
}

// ---------- state ----------

function publicState() {
  const now = Date.now();
  return {
    className: db.className,
    lang: db.lang,
    duty: db.duty,
    notices: db.notices.filter((n) => !n.expireAt || n.expireAt > now),
    schedule: db.schedule,
    shout: db.shout.active,
    serverNow: now,
  };
}

function teacherState() {
  return {
    ...publicState(),
    roster: db.roster,
    scheduledShouts: db.shout.scheduled,
    screenOnline: [...clients].some((c) => c.role === 'screen'),
    screenKey: db.screenKey,
  };
}

// ---------- server-sent events ----------

const clients = new Set();

function write(client, data) {
  client.res.write(`event: state\ndata: ${data}\n\n`);
}

function broadcast() {
  const pub = JSON.stringify(publicState());
  const tea = JSON.stringify(teacherState());
  for (const c of clients) write(c, c.role === 'screen' ? pub : tea);
}

function openStream(req, res, role) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  const client = { res, role };
  clients.add(client);
  req.on('close', () => {
    clients.delete(client);
    if (role === 'screen') broadcast(); // teachers see the screen go offline
  });
  if (role === 'screen') broadcast();
  else write(client, JSON.stringify(teacherState()));
}

setInterval(() => {
  for (const c of clients) c.res.write(': ping\n\n');
}, 20_000);

// ---------- shout scheduler ----------

setInterval(() => {
  const now = Date.now();
  let changed = false;
  const s = db.shout;
  if (s.active && s.active.endAt <= now) {
    s.active = null;
    changed = true;
  }
  const due = s.scheduled.filter((x) => x.at <= now);
  if (due.length) {
    s.scheduled = s.scheduled.filter((x) => x.at > now);
    // Latest due one wins; ones whose whole window already passed (server was down) are dropped.
    for (const x of due.sort((a, b) => a.at - b.at)) {
      const endAt = x.at + x.duration * 1000;
      if (endAt > now) s.active = { id: x.id, text: x.text, rings: x.rings, startAt: x.at, endAt };
    }
    changed = true;
  }
  const before = db.notices.length;
  db.notices = db.notices.filter((n) => !n.expireAt || n.expireAt > now);
  if (db.notices.length !== before) changed = true;
  if (changed) {
    store.save();
    broadcast();
  }
}, 1000);

// ---------- validation helpers ----------

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const rawStr = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, min, max, def) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const isTime = (v) => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);
const week = (arr, max) => Array.from({ length: 7 }, (_, i) => rawStr(Array.isArray(arr) ? arr[i] : '', max));

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 256 * 1024) {
        reject(new HttpError(413, 'err.payload'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new HttpError(400, 'err.json'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}

function changed(res) {
  store.save();
  broadcast();
  sendJson(res, 200, { ok: true });
}

// ---------- API ----------

async function api(req, res, url) {
  const { pathname: p } = url;
  const m = req.method;

  if (m === 'POST' && p === '/api/login') {
    const ip = req.socket.remoteAddress;
    if (loginBlocked(ip)) throw new HttpError(429, 'err.tooMany');
    const body = await readJson(req);
    if (!verifyPassword(String(body.password ?? ''), db.auth.passwordHash)) {
      recordLoginFail(ip);
      throw new HttpError(401, 'err.password');
    }
    loginFails.delete(ip);
    const token = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    for (const [t, exp] of Object.entries(db.auth.sessions)) if (exp < now) delete db.auth.sessions[t];
    db.auth.sessions[token] = now + SESSION_TTL;
    store.save();
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL / 1000}`,
    });
  }

  if (m === 'GET' && p === '/api/events') {
    const key = url.searchParams.get('key');
    if (key) {
      if (!safeEqual(key, db.screenKey)) throw new HttpError(401, 'err.screenKey');
      return openStream(req, res, 'screen');
    }
    if (!getSession(req)) throw new HttpError(401, 'err.login');
    return openStream(req, res, 'teacher');
  }

  // Lets the screen tell "wrong key" apart from "server unreachable".
  if (m === 'GET' && p === '/api/screen-check') {
    if (!safeEqual(url.searchParams.get('key') ?? '', db.screenKey)) throw new HttpError(401, 'err.screenKey');
    return sendJson(res, 200, { ok: true });
  }

  const session = getSession(req);
  if (!session) throw new HttpError(401, 'err.login');

  if (m === 'POST' && p === '/api/logout') {
    delete db.auth.sessions[session];
    store.save();
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0` });
  }

  if (m === 'GET' && p === '/api/state') return sendJson(res, 200, teacherState());

  if (m === 'PUT' && p === '/api/settings') {
    const body = await readJson(req);
    db.className = str(body.className, 30) || db.className;
    if (body.lang === 'zh-CN' || body.lang === 'en') db.lang = body.lang;
    if (Array.isArray(body.roster)) {
      db.roster = [...new Set(body.roster.map((n) => str(n, 20)).filter(Boolean))].slice(0, 200);
    }
    return changed(res);
  }

  if (m === 'POST' && p === '/api/password') {
    const body = await readJson(req);
    if (!verifyPassword(String(body.current ?? ''), db.auth.passwordHash)) throw new HttpError(400, 'err.curPassword');
    const next = String(body.next ?? '');
    if (next.length < 6) throw new HttpError(400, 'err.newPassword');
    db.auth.passwordHash = hashPassword(next);
    db.auth.sessions = { [session]: Date.now() + SESSION_TTL }; // log out other devices
    store.save();
    return sendJson(res, 200, { ok: true });
  }

  if (m === 'PUT' && p === '/api/duty') {
    const body = await readJson(req);
    const t = body.tables || {};
    db.duty = {
      rotation: !!body.rotation,
      oddAnchor: typeof body.oddAnchor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.oddAnchor) ? body.oddAnchor : null,
      tables: { common: week(t.common, 1000), odd: week(t.odd, 1000), even: week(t.even, 1000) },
    };
    return changed(res);
  }

  if (m === 'PUT' && p === '/api/schedule') {
    const body = await readJson(req);
    // Reject other shapes (e.g. a page loaded before an upgrade) instead of saving blanks over the timetable.
    const isDay = (day) => Array.isArray(day) && day.every((x) => x && typeof x === 'object');
    if (!Array.isArray(body.days) || body.days.length !== 7 || !body.days.every(isDay)) {
      throw new HttpError(400, 'err.json');
    }
    const days = body.days.map((day) =>
      day.slice(0, 20).map((x) => ({
        name: str(x.name, 20),
        start: isTime(x.start) ? x.start : '',
        end: isTime(x.end) ? x.end : '',
        subject: str(x.subject, 20),
      })),
    );
    db.schedule = { days };
    return changed(res);
  }

  if (m === 'POST' && p === '/api/notices') {
    const body = await readJson(req);
    const text = str(body.text, 500);
    if (!text) throw new HttpError(400, 'err.noticeEmpty');
    const days = int(body.days, 0, 365, 3);
    const now = Date.now();
    db.notices.unshift({ id: crypto.randomUUID(), text, createdAt: now, expireAt: days ? now + days * 864e5 : null });
    db.notices = db.notices.slice(0, 50);
    return changed(res);
  }

  let mm;
  if (m === 'DELETE' && (mm = /^\/api\/notices\/([\w-]+)$/.exec(p))) {
    db.notices = db.notices.filter((n) => n.id !== mm[1]);
    return changed(res);
  }

  if (m === 'POST' && p === '/api/shout') {
    const body = await readJson(req);
    const text = str(body.text, 200);
    if (!text) throw new HttpError(400, 'err.shoutEmpty');
    const duration = int(body.duration, 5, 600, 30);
    const rings = int(body.rings, 0, 10, 3);
    const now = Date.now();
    const id = crypto.randomUUID();
    if (body.at != null) {
      const at = Number(body.at);
      if (!Number.isFinite(at) || at <= now) throw new HttpError(400, 'err.shoutPast');
      if (at > now + 30 * 864e5) throw new HttpError(400, 'err.shoutFar');
      db.shout.scheduled.push({ id, text, duration, rings, at });
      db.shout.scheduled.sort((a, b) => a.at - b.at);
    } else {
      db.shout.active = { id, text, rings, startAt: now, endAt: now + duration * 1000 };
    }
    return changed(res);
  }

  if (m === 'DELETE' && p === '/api/shout') {
    db.shout.active = null;
    return changed(res);
  }

  if (m === 'DELETE' && (mm = /^\/api\/shout\/scheduled\/([\w-]+)$/.exec(p))) {
    db.shout.scheduled = db.shout.scheduled.filter((x) => x.id !== mm[1]);
    return changed(res);
  }

  throw new HttpError(404, 'err.notFound');
}

// ---------- static files ----------

const PAGES = { '/': 'teacher.html', '/screen': 'screen.html' };
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function serveStatic(res, pathname) {
  const file = path.join(PUBLIC_DIR, PAGES[pathname] ?? pathname);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return sendJson(res, 404, { error: 'not found' });
  fs.readFile(file, (err, buf) => {
    if (err) return sendJson(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else if (req.method === 'GET') serveStatic(res, url.pathname);
    else sendJson(res, 405, { error: 'method not allowed' });
  } catch (err) {
    if (!(err instanceof HttpError)) console.error(err);
    if (!res.headersSent) sendJson(res, err.status || 500, { error: err.status ? err.message : 'err.server' });
  }
});

server.listen(PORT, HOST, () => {
  const ips = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  const hosts = ips.length ? ips : ['localhost'];
  console.log('Class Board server started / 班级看板服务器已启动');
  for (const h of hosts) {
    console.log(`  Teacher / 教师端: http://${h}:${PORT}/`);
    console.log(`  Screen / 大屏页:  http://${h}:${PORT}/screen?key=${db.screenKey}`);
  }
  if (initialPassword) {
    console.log(`  Initial password / 初始密码: ${initialPassword}  (change it in Settings / 登录后请在「设置」里修改)`);
  }
});

function shutdown() {
  store.flush();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
