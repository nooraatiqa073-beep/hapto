/**
 * HAPTO — Habit Tracker Server
 * Zero external dependencies. Uses Node.js built-in modules only.
 * Run: node server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const url = require('url');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// ─── In-Memory Database ───────────────────────────────────────────────────────
const db = { users: [], habits: [] };

// ─── Sessions (simple in-memory) ─────────────────────────────────────────────
const sessions = {};
const SESSION_TTL = 24 * 60 * 60 * 1000;

function createSession(userId, userName) {
  const id = crypto.randomBytes(32).toString('hex');
  sessions[id] = { userId, userName, expires: Date.now() + SESSION_TTL };
  return id;
}

function getSession(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const sid = cookies['hapto_sid'];
  if (!sid || !sessions[sid]) return null;
  if (sessions[sid].expires < Date.now()) { delete sessions[sid]; return null; }
  return sessions[sid];
}

function destroySession(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const sid = cookies['hapto_sid'];
  if (sid) delete sessions[sid];
}

function parseCookies(str) {
  return str.split(';').reduce((acc, part) => {
    const [k, v] = part.trim().split('=');
    if (k) acc[k.trim()] = decodeURIComponent((v || '').trim());
    return acc;
  }, {});
}

function sessionCookie(sid) {
  return `hapto_sid=${sid}; Path=/; HttpOnly; Max-Age=${SESSION_TTL / 1000}`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const uuidv4 = () => crypto.randomUUID();
const hashPw = (pw) => crypto.createHash('sha256').update(pw + 'hapto-salt-v1').digest('hex');
const verifyPw = (pw, hash) => hashPw(pw) === hash;

function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return {
    '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
    '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
  }[ext] || 'text/plain';
}

function json(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...extraHeaders });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); } catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Fallback to index.html for SPA
      fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, { 'Content-Type': mimeType(filePath) });
    res.end(data);
  });
}

// ─── Router ────────────────────────────────────────────────────────────────────
async function handleRequest(req, res) {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const method = req.method;

  // ── CORS (for dev)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // ── Static Files
  if (!pathname.startsWith('/api/')) {
    const filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      serveStatic(res, filePath);
    } else {
      serveStatic(res, path.join(PUBLIC_DIR, 'index.html'));
    }
    return;
  }

  // ── API Routes ────────────────────────────────────────────────────────────
  const session = getSession(req);

  // POST /api/register
  if (pathname === '/api/register' && method === 'POST') {
    const { name, email, password } = await readBody(req);
    if (!name || !email || !password) return json(res, 400, { error: 'All fields required' });
    if (db.users.find(u => u.email === email)) return json(res, 400, { error: 'Email already registered' });
    const user = { id: uuidv4(), name, email, password: hashPw(password), createdAt: new Date() };
    db.users.push(user);
    const sid = createSession(user.id, user.name);
    return json(res, 200, { success: true, user: { id: user.id, name, email } }, { 'Set-Cookie': sessionCookie(sid) });
  }

  // POST /api/login
  if (pathname === '/api/login' && method === 'POST') {
    const { email, password } = await readBody(req);
    const user = db.users.find(u => u.email === email);
    if (!user || !verifyPw(password, user.password)) return json(res, 400, { error: 'Invalid credentials' });
    const sid = createSession(user.id, user.name);
    return json(res, 200, { success: true, user: { id: user.id, name: user.name, email } }, { 'Set-Cookie': sessionCookie(sid) });
  }

  // POST /api/logout
  if (pathname === '/api/logout' && method === 'POST') {
    destroySession(req);
    return json(res, 200, { success: true }, { 'Set-Cookie': 'hapto_sid=; Path=/; Max-Age=0' });
  }

  // GET /api/me
  if (pathname === '/api/me' && method === 'GET') {
    if (!session) return json(res, 200, { user: null });
    const user = db.users.find(u => u.id === session.userId);
    if (!user) return json(res, 200, { user: null });
    return json(res, 200, { user: { id: user.id, name: user.name, email: user.email } });
  }

  // Require auth beyond here
  if (!session) return json(res, 401, { error: 'Unauthorized' });
  const userId = session.userId;

  // GET /api/habits
  if (pathname === '/api/habits' && method === 'GET') {
    const userHabits = db.habits.filter(h => h.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return json(res, 200, userHabits);
  }

  // POST /api/habits
  if (pathname === '/api/habits' && method === 'POST') {
    const { name, description, category, frequency, color } = await readBody(req);
    if (!name) return json(res, 400, { error: 'Habit name required' });
    const habit = {
      id: uuidv4(), userId, name,
      description: description || '', category: category || 'general',
      frequency: frequency || 'daily', color: color || '#22c55e',
      completed: false, streak: 0, completedDates: [], createdAt: new Date()
    };
    db.habits.push(habit);
    return json(res, 200, habit);
  }

  // PATCH /api/habits/:id/toggle
  const toggleMatch = pathname.match(/^\/api\/habits\/([^/]+)\/toggle$/);
  if (toggleMatch && method === 'PATCH') {
    const habit = db.habits.find(h => h.id === toggleMatch[1] && h.userId === userId);
    if (!habit) return json(res, 404, { error: 'Not found' });
    const today = new Date().toDateString();
    if (!habit.completed) {
      habit.completed = true;
      if (!habit.completedDates.includes(today)) { habit.completedDates.push(today); habit.streak += 1; }
    } else {
      habit.completed = false;
      habit.completedDates = habit.completedDates.filter(d => d !== today);
      if (habit.streak > 0) habit.streak -= 1;
    }
    return json(res, 200, habit);
  }

  // DELETE /api/habits/:id
  const habitMatch = pathname.match(/^\/api\/habits\/([^/]+)$/);
  if (habitMatch && method === 'DELETE') {
    const idx = db.habits.findIndex(h => h.id === habitMatch[1] && h.userId === userId);
    if (idx === -1) return json(res, 404, { error: 'Not found' });
    db.habits.splice(idx, 1);
    return json(res, 200, { success: true });
  }

  // PATCH /api/habits/:id
  if (habitMatch && method === 'PATCH') {
    const habit = db.habits.find(h => h.id === habitMatch[1] && h.userId === userId);
    if (!habit) return json(res, 404, { error: 'Not found' });
    const body = await readBody(req);
    Object.assign(habit, { name: body.name || habit.name, description: body.description ?? habit.description, category: body.category || habit.category, frequency: body.frequency || habit.frequency, color: body.color || habit.color });
    return json(res, 200, habit);
  }

  // GET /api/stats
  if (pathname === '/api/stats' && method === 'GET') {
    const userHabits = db.habits.filter(h => h.userId === userId);
    const total = userHabits.length;
    const completed = userHabits.filter(h => h.completed).length;
    const maxStreak = userHabits.reduce((m, h) => Math.max(m, h.streak), 0);
    return json(res, 200, { total, completed, pending: total - completed, maxStreak });
  }

  json(res, 404, { error: 'Not found' });
}

// ─── Start ─────────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  handleRequest(req, res).catch(err => {
    console.error(err);
    res.writeHead(500);
    res.end(JSON.stringify({ error: 'Server error' }));
  });
});

server.listen(PORT, () => {
  console.log(`\n🌱 Hapto is running!\n   → http://localhost:${PORT}\n`);
});
