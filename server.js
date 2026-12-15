// server.js — сервер на чистому Node.js (без Express і npm-пакетів)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, hashPassword, verifyPassword, resetDemo, tableCounts, nowStr } = require('./db');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const UPLOADS = path.join(PUBLIC, 'uploads');   // сюди зберігаються завантажені постери

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg, code = 400) => { throw new HttpError(code, msg); };

// ---------- Маршрутизатор ----------
const routes = [];
// auth: 'none' | 'user' | 'admin'
function route(method, pattern, auth, handler) {
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
  routes.push({ method, re, auth, handler });
}

function getUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  return db.prepare(`SELECT u.id, u.name, u.email, r.name AS role
    FROM auth_tokens t JOIN users u ON u.id = t.user_id JOIN roles r ON r.id = u.role_id
    WHERE t.token = ?`).get(token) || null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 4e6) req.destroy(); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new HttpError(400, 'Невірний JSON')); } });
  });
}

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

// ---------- Допоміжне ----------
const MOVIE_SELECT = `SELECT m.*, c.name AS country, g.name AS genre, a.label AS age
  FROM movies m JOIN countries c ON c.id = m.country_id JOIN genres g ON g.id = m.genre_id
  JOIN age_ratings a ON a.id = m.age_rating_id`;
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isDateTime = s => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s || '');
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);

function takenSeats(screeningId) {
  return db.prepare(`SELECT t.row_num AS row, t.seat_num AS seat FROM tickets t
    JOIN bookings b ON b.id = t.booking_id WHERE b.screening_id = ?`).all(screeningId);
}

function login(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO auth_tokens (token, user_id) VALUES (?, ?)').run(token, userId);
  return token;
}

// ---------- Публічні маршрути ----------
route('GET', '/api/lookups', 'none', () => ({
  countries: db.prepare('SELECT * FROM countries ORDER BY name').all(),
  genres: db.prepare('SELECT * FROM genres ORDER BY name').all(),
  ages: db.prepare('SELECT * FROM age_ratings ORDER BY id').all(),
  halls: db.prepare('SELECT * FROM halls ORDER BY id').all(),
}));

route('GET', '/api/movies', 'none', () =>
  db.prepare(MOVIE_SELECT + ' ORDER BY m.release_date DESC, m.id DESC').all());

route('GET', '/api/screenings', 'none', ({ query }) => {
  const date = query.get('date');
  if (!isDate(date)) bad('Вкажіть дату YYYY-MM-DD');
  return db.prepare(`SELECT s.id, s.starts_at, s.price, m.id AS movie_id, m.title, m.emoji, m.hue, m.image,
      m.duration_min, g.name AS genre, h.name AS hall, h.rows_count * h.seats_per_row AS capacity,
      (SELECT COUNT(*) FROM tickets t JOIN bookings b ON b.id = t.booking_id WHERE b.screening_id = s.id) AS taken
    FROM screenings s JOIN movies m ON m.id = s.movie_id JOIN genres g ON g.id = m.genre_id
    JOIN halls h ON h.id = s.hall_id
    WHERE substr(s.starts_at, 1, 10) = ? ORDER BY s.starts_at, h.id`).all(date);
});

route('GET', '/api/screenings/:id', 'none', ({ params }) => {
  const sc = db.prepare(`SELECT s.id, s.starts_at, s.price, m.title, m.emoji, h.name AS hall,
      h.rows_count, h.seats_per_row FROM screenings s
      JOIN movies m ON m.id = s.movie_id JOIN halls h ON h.id = s.hall_id WHERE s.id = ?`).get(params.id);
  if (!sc) bad('Сеанс не знайдено', 404);
  sc.taken = takenSeats(sc.id);
  sc.started = sc.starts_at < nowStr();
  return sc;
});

route('POST', '/api/register', 'none', ({ body }) => {
  const name = str(body.name, 60), email = str(body.email, 100).toLowerCase(), password = str(body.password, 100);
  if (name.length < 2) bad('Вкажіть ім\'я (мінімум 2 літери)');
  if (!/^\S+@\S+\.\S+$/.test(email)) bad('Невірний email');
  if (password.length < 6) bad('Пароль має містити мінімум 6 символів');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) bad('Такий email вже зареєстрований', 409);
  const id = Number(db.prepare('INSERT INTO users (name,email,password_hash,role_id) VALUES (?,?,?,1)')
    .run(name, email, hashPassword(password)).lastInsertRowid);
  return { token: login(id), user: { id, name, email, role: 'user' } };
});

route('POST', '/api/login', 'none', ({ body }) => {
  const email = str(body.email, 100).toLowerCase();
  const u = db.prepare(`SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = ?`).get(email);
  if (!u || !verifyPassword(str(body.password, 100), u.password_hash)) bad('Невірний email або пароль', 401);
  return { token: login(u.id), user: { id: u.id, name: u.name, email: u.email, role: u.role } };
});

route('POST', '/api/logout', 'none', ({ req }) => {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) db.prepare('DELETE FROM auth_tokens WHERE token = ?').run(h.slice(7));
  return { ok: true };
});

route('GET', '/api/me', 'none', ({ user }) => ({ user }));

route('POST', '/api/view', 'none', ({ body, user }) => {
  const page = str(body.page, 30), visitor = str(body.visitor, 40);
  if (page && visitor)
    db.prepare('INSERT INTO page_views (page, visitor_id, user_id) VALUES (?,?,?)').run(page, visitor, user ? user.id : null);
  return { ok: true };
});

route('POST', '/api/rentals', 'none', ({ body }) => {
  const movie = db.prepare('SELECT id FROM movies WHERE id = ?').get(Number(body.movie_id));
  if (!movie) bad('Фільм не знайдено', 404);
  const name = str(body.name, 60), phone = str(body.phone, 30), date = str(body.date, 10);
  if (name.length < 2) bad('Вкажіть ім\'я');
  if (phone.replace(/\D/g, '').length < 9) bad('Вкажіть коректний телефон');
  if (!isDate(date) || date < nowStr().slice(0, 10)) bad('Оберіть дату не раніше сьогодні');
  db.prepare('INSERT INTO rentals (movie_id, customer_name, phone, rent_date, comment) VALUES (?,?,?,?,?)')
    .run(movie.id, name, phone, date, str(body.comment, 300));
  return { ok: true };
});

// ---------- Маршрути авторизованого користувача ----------
route('POST', '/api/bookings', 'user', ({ body, user }) => {
  const sc = db.prepare(`SELECT s.*, h.rows_count, h.seats_per_row FROM screenings s
    JOIN halls h ON h.id = s.hall_id WHERE s.id = ?`).get(Number(body.screening_id));
  if (!sc) bad('Сеанс не знайдено', 404);
  if (sc.starts_at < nowStr()) bad('Цей сеанс уже розпочався');
  const seats = Array.isArray(body.seats) ? body.seats : [];
  if (seats.length < 1 || seats.length > 6) bad('Оберіть від 1 до 6 місць');
  const seen = new Set();
  for (const s of seats) {
    const r = Number(s.row), c = Number(s.seat);
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 1 || c < 1 || r > sc.rows_count || c > sc.seats_per_row)
      bad('Невірне місце');
    seen.add(r + '-' + c);
  }
  if (seen.size !== seats.length) bad('Місця повторюються');

  db.exec('BEGIN');
  try {
    const busy = new Set(takenSeats(sc.id).map(t => t.row + '-' + t.seat));
    for (const k of seen) if (busy.has(k)) bad('Одне з місць уже зайняте, оновіть схему залу', 409);
    const status = body.pay ? 'paid' : 'booked';
    const id = Number(db.prepare('INSERT INTO bookings (user_id, screening_id, status) VALUES (?,?,?)')
      .run(user.id, sc.id, status).lastInsertRowid);
    const ins = db.prepare('INSERT INTO tickets (booking_id, row_num, seat_num) VALUES (?,?,?)');
    for (const k of seen) { const [r, c] = k.split('-'); ins.run(id, Number(r), Number(c)); }
    db.exec('COMMIT');
    return { id, status, total: sc.price * seen.size };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
});

route('GET', '/api/bookings', 'user', ({ user }) => {
  const rows = db.prepare(`SELECT b.id, b.status, b.created_at, s.starts_at, s.price, m.title, m.emoji, m.hue, m.image,
      h.name AS hall,
      (SELECT group_concat('Р' || t.row_num || ' М' || t.seat_num, ', ') FROM tickets t WHERE t.booking_id = b.id) AS seats,
      (SELECT COUNT(*) FROM tickets t WHERE t.booking_id = b.id) AS cnt
    FROM bookings b JOIN screenings s ON s.id = b.screening_id JOIN movies m ON m.id = s.movie_id
    JOIN halls h ON h.id = s.hall_id WHERE b.user_id = ? ORDER BY b.id DESC`).all(user.id);
  return rows.map(r => ({ ...r, total: r.price * r.cnt, started: r.starts_at < nowStr() }));
});

function ownBooking(params, user) {
  const b = db.prepare(`SELECT b.*, s.starts_at FROM bookings b JOIN screenings s ON s.id = b.screening_id
    WHERE b.id = ? AND b.user_id = ?`).get(params.id, user.id);
  if (!b) bad('Замовлення не знайдено', 404);
  return b;
}
route('POST', '/api/bookings/:id/pay', 'user', ({ params, user }) => {
  const b = ownBooking(params, user);
  if (b.status !== 'booked') bad('Це замовлення не можна оплатити');
  if (b.starts_at < nowStr()) bad('Сеанс уже розпочався');
  db.prepare("UPDATE bookings SET status = 'paid' WHERE id = ?").run(b.id);
  return { ok: true };
});
route('POST', '/api/bookings/:id/cancel', 'user', ({ params, user }) => {
  const b = ownBooking(params, user);
  if (b.status === 'cancelled') bad('Вже скасовано');
  if (b.starts_at < nowStr()) bad('Сеанс уже розпочався');
  db.prepare('DELETE FROM tickets WHERE booking_id = ?').run(b.id); // місця звільняються
  db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(b.id);
  return { ok: true };
});

// ---------- Адміністратор ----------
route('GET', '/api/admin/stats', 'admin', () => {
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const sold = (st) => one(`SELECT COUNT(*) AS tickets, COALESCE(SUM(s.price),0) AS money FROM tickets t
    JOIN bookings b ON b.id = t.booking_id JOIN screenings s ON s.id = b.screening_id WHERE b.status = ?`, st);
  return {
    views_total: one('SELECT COUNT(*) c FROM page_views').c,
    views_today: one("SELECT COUNT(*) c FROM page_views WHERE substr(viewed_at,1,10) = ?", nowStr().slice(0, 10)).c,
    visitors: one('SELECT COUNT(DISTINCT visitor_id) c FROM page_views').c,
    users: one('SELECT COUNT(*) c FROM users').c,
    views_by_page: all('SELECT page AS label, COUNT(*) AS value FROM page_views GROUP BY page ORDER BY value DESC'),
    views_by_day: all(`SELECT d AS label, value FROM (SELECT substr(viewed_at,1,10) AS d, COUNT(*) AS value
      FROM page_views GROUP BY d ORDER BY d DESC LIMIT 7) ORDER BY d`),
    paid: sold('paid'),
    booked: sold('booked'),
    cancelled: one("SELECT COUNT(*) c FROM bookings WHERE status = 'cancelled'").c,
    money_by_hall: all(`SELECT h.name AS label, COALESCE(SUM(CASE WHEN b.status = 'paid' THEN s.price END),0) AS value
      FROM halls h LEFT JOIN screenings s ON s.hall_id = h.id
      LEFT JOIN bookings b ON b.screening_id = s.id LEFT JOIN tickets t ON t.booking_id = b.id
      GROUP BY h.id ORDER BY h.id`),
    top_movies: all(`SELECT m.title AS label, COUNT(t.id) AS value,
      COALESCE(SUM(CASE WHEN b.status = 'paid' THEN s.price END),0) AS money
      FROM tickets t JOIN bookings b ON b.id = t.booking_id JOIN screenings s ON s.id = b.screening_id
      JOIN movies m ON m.id = s.movie_id GROUP BY m.id ORDER BY value DESC LIMIT 8`),
  };
});

// Фільми
function movieFields(body) {
  const title = str(body.title, 100);
  const duration = Number(body.duration_min), price = Number(body.rental_price);
  const status = str(body.status, 10);
  const country = Number(body.country_id), genre = Number(body.genre_id), age = Number(body.age_rating_id);
  if (title.length < 2) bad('Вкажіть назву фільму');
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) bad('Тривалість: 1–600 хв');
  if (!Number.isInteger(price) || price < 0) bad('Ціна має бути числом від 0');
  if (!['showing', 'soon', 'archived'].includes(status)) bad('Невірний статус');
  if (!isDate(str(body.release_date, 10))) bad('Вкажіть дату прем\'єри');
  if (!db.prepare('SELECT 1 FROM countries WHERE id = ?').get(country)) bad('Оберіть країну');
  if (!db.prepare('SELECT 1 FROM genres WHERE id = ?').get(genre)) bad('Оберіть жанр');
  if (!db.prepare('SELECT 1 FROM age_ratings WHERE id = ?').get(age)) bad('Оберіть віковий рейтинг');
  const hue = Math.max(0, Math.min(360, Number(body.hue) || 200));
  const image = str(body.image, 120);
  if (image && !/^\/(uploads|img\/posters)\/[\w.\-]+$/.test(image)) bad('Невірний шлях до картинки');
  return [title, str(body.description, 1000), duration, price, str(body.release_date, 10), status,
    str(body.emoji, 8) || 'film', Math.round(hue), image, country, genre, age];
}
route('POST', '/api/admin/movies', 'admin', ({ body }) => {
  const id = Number(db.prepare(`INSERT INTO movies (title,description,duration_min,rental_price,release_date,status,emoji,hue,image,country_id,genre_id,age_rating_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(...movieFields(body)).lastInsertRowid);
  return { id };
});
route('PUT', '/api/admin/movies/:id', 'admin', ({ params, body }) => {
  const r = db.prepare(`UPDATE movies SET title=?,description=?,duration_min=?,rental_price=?,release_date=?,status=?,emoji=?,hue=?,image=?,country_id=?,genre_id=?,age_rating_id=?
    WHERE id=?`).run(...movieFields(body), params.id);
  if (!r.changes) bad('Фільм не знайдено', 404);
  return { ok: true };
});
route('DELETE', '/api/admin/movies/:id', 'admin', ({ params }) => {
  db.prepare('DELETE FROM movies WHERE id = ?').run(params.id);
  return { ok: true };
});

// Завантаження постера: клієнт надсилає картинку як текст (data URL), сервер зберігає файл у public/uploads
route('POST', '/api/admin/upload', 'admin', ({ body }) => {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data || ''));
  if (!m) bad('Потрібна картинка JPG, PNG або WebP');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 2e6) bad('Картинка завелика (максимум 2 МБ)');
  fs.mkdirSync(UPLOADS, { recursive: true });
  const name = crypto.randomBytes(8).toString('hex') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
  fs.writeFileSync(path.join(UPLOADS, name), buf);
  return { url: '/uploads/' + name };
});

// Довідники
route('POST', '/api/admin/countries', 'admin', ({ body }) => {
  const name = str(body.name, 60); if (name.length < 2) bad('Вкажіть назву');
  try { db.prepare('INSERT INTO countries (name) VALUES (?)').run(name); } catch { bad('Така країна вже є', 409); }
  return { ok: true };
});
route('POST', '/api/admin/genres', 'admin', ({ body }) => {
  const name = str(body.name, 40); if (name.length < 2) bad('Вкажіть назву');
  try { db.prepare('INSERT INTO genres (name) VALUES (?)').run(name); } catch { bad('Такий жанр вже є', 409); }
  return { ok: true };
});

// Сеанси
route('GET', '/api/admin/screenings', 'admin', () =>
  db.prepare(`SELECT s.id, s.starts_at, s.price, s.movie_id, s.hall_id, m.title, h.name AS hall,
      (SELECT COUNT(*) FROM tickets t JOIN bookings b ON b.id = t.booking_id WHERE b.screening_id = s.id) AS taken
    FROM screenings s JOIN movies m ON m.id = s.movie_id JOIN halls h ON h.id = s.hall_id
    WHERE s.starts_at >= ? ORDER BY s.starts_at, h.id`).all(nowStr().slice(0, 10)));

function screeningFields(body) {
  const movie = Number(body.movie_id), hall = Number(body.hall_id), price = Number(body.price);
  const at = str(body.starts_at, 16).replace('T', ' ');
  if (!db.prepare('SELECT 1 FROM movies WHERE id = ?').get(movie)) bad('Оберіть фільм');
  if (!db.prepare('SELECT 1 FROM halls WHERE id = ?').get(hall)) bad('Оберіть зал');
  if (!isDateTime(at)) bad('Вкажіть дату і час');
  if (!Number.isInteger(price) || price < 0) bad('Ціна має бути числом від 0');
  return [movie, hall, at, price];
}
route('POST', '/api/admin/screenings', 'admin', ({ body }) => {
  try { return { id: Number(db.prepare('INSERT INTO screenings (movie_id,hall_id,starts_at,price) VALUES (?,?,?,?)').run(...screeningFields(body)).lastInsertRowid) }; }
  catch (e) { if (e instanceof HttpError) throw e; bad('У цьому залі на цей час уже є сеанс', 409); }
});
route('PUT', '/api/admin/screenings/:id', 'admin', ({ params, body }) => {
  try { db.prepare('UPDATE screenings SET movie_id=?,hall_id=?,starts_at=?,price=? WHERE id=?').run(...screeningFields(body), params.id); }
  catch (e) { if (e instanceof HttpError) throw e; bad('У цьому залі на цей час уже є сеанс', 409); }
  return { ok: true };
});
route('DELETE', '/api/admin/screenings/:id', 'admin', ({ params }) => {
  db.prepare('DELETE FROM screenings WHERE id = ?').run(params.id);
  return { ok: true };
});

// Зали і ціни
function hallFields(body) {
  const name = str(body.name, 40), rows = Number(body.rows_count), seats = Number(body.seats_per_row);
  if (name.length < 2) bad('Вкажіть назву залу');
  if (!Number.isInteger(rows) || rows < 1 || rows > 20) bad('Рядів: 1–20');
  if (!Number.isInteger(seats) || seats < 1 || seats > 30) bad('Місць у ряду: 1–30');
  return [name, rows, seats];
}
route('POST', '/api/admin/halls', 'admin', ({ body }) => {
  try { db.prepare('INSERT INTO halls (name,rows_count,seats_per_row) VALUES (?,?,?)').run(...hallFields(body)); }
  catch (e) { if (e instanceof HttpError) throw e; bad('Зал з такою назвою вже є', 409); }
  return { ok: true };
});
route('PUT', '/api/admin/halls/:id', 'admin', ({ params, body }) => {
  const f = hallFields(body);
  const over = db.prepare(`SELECT 1 FROM tickets t JOIN bookings b ON b.id = t.booking_id
    JOIN screenings s ON s.id = b.screening_id WHERE s.hall_id = ? AND (t.row_num > ? OR t.seat_num > ?)`).get(params.id, f[1], f[2]);
  if (over) bad('Є квитки на місця, яких не буде в новій схемі залу');
  try { db.prepare('UPDATE halls SET name=?,rows_count=?,seats_per_row=? WHERE id=?').run(...f, params.id); }
  catch { bad('Зал з такою назвою вже є', 409); }
  return { ok: true };
});
route('PUT', '/api/admin/halls/:id/price', 'admin', ({ params, body }) => {
  const price = Number(body.price);
  if (!Number.isInteger(price) || price < 0) bad('Ціна має бути числом від 0');
  const r = db.prepare('UPDATE screenings SET price = ? WHERE hall_id = ? AND starts_at >= ?').run(price, params.id, nowStr());
  return { changed: r.changes };
});

// Оренда і користувачі
route('GET', '/api/admin/rentals', 'admin', () =>
  db.prepare(`SELECT r.*, m.title FROM rentals r JOIN movies m ON m.id = r.movie_id ORDER BY r.id DESC`).all());
route('PUT', '/api/admin/rentals/:id', 'admin', ({ params, body }) => {
  const st = body.status === 'done' ? 'done' : 'new';
  db.prepare('UPDATE rentals SET status = ? WHERE id = ?').run(st, params.id);
  return { ok: true };
});
route('GET', '/api/admin/users', 'admin', () =>
  db.prepare(`SELECT u.id, u.name, u.email, r.name AS role, u.created_at,
    (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS bookings
    FROM users u JOIN roles r ON r.id = u.role_id ORDER BY u.id`).all());

// База даних
route('GET', '/api/admin/db', 'admin', () => ({ tables: tableCounts() }));
route('POST', '/api/admin/db/reset', 'admin', ({ req }) => {
  resetDemo();
  return { ok: true, relogin: true };
});

// ---------- Обробка запитів ----------
async function handleApi(req, res, url) {
  const route_ = routes.find(r => r.method === req.method && r.re.test(url.pathname));
  if (!route_) return send(res, 404, { error: 'Невідомий маршрут' });
  try {
    const user = getUser(req);
    if (route_.auth !== 'none' && !user) bad('Увійдіть в систему', 401);
    if (route_.auth === 'admin' && user.role !== 'admin') bad('Тільки для адміністратора', 403);
    const body = ['POST', 'PUT'].includes(req.method) ? await readBody(req) : {};
    const params = url.pathname.match(route_.re).groups || {};
    const result = route_.handler({ req, params, query: url.searchParams, body, user });
    send(res, 200, result);
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    console.error(e);
    send(res, 500, { error: 'Помилка сервера' });
  }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(PUBLIC, path.normalize(p));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Сторінку не знайдено'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) handleApi(req, res, url);
  else serveStatic(req, res, url);
}).listen(PORT, () => console.log(`Кінотеатр запущено: http://localhost:${PORT}`));
