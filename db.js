// db.js — база даних SQLite (вбудований модуль Node.js, нічого встановлювати не треба)
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const path = require('node:path');

const db = new DatabaseSync(path.join(__dirname, 'cinema.db'));
db.exec('PRAGMA foreign_keys = ON');

// ---------- Схема (3НФ): кожна таблиця про одну сутність ----------
const SCHEMA = `
CREATE TABLE IF NOT EXISTS roles (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role_id       INTEGER NOT NULL REFERENCES roles(id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS auth_tokens (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS countries (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS age_ratings (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL UNIQUE          -- '0+', '12+', '16+', '18+'
);
CREATE TABLE IF NOT EXISTS genres (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS movies (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  duration_min INTEGER NOT NULL CHECK (duration_min > 0),
  rental_price INTEGER NOT NULL DEFAULT 0 CHECK (rental_price >= 0),
  release_date TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'showing' CHECK (status IN ('showing','soon','archived')),
  emoji        TEXT NOT NULL DEFAULT 'film',
  hue          INTEGER NOT NULL DEFAULT 200,
  image        TEXT NOT NULL DEFAULT '',   -- шлях до постера, напр. /uploads/abc.jpg (порожньо = емодзі)
  country_id       INTEGER NOT NULL REFERENCES countries(id),
  genre_id         INTEGER NOT NULL REFERENCES genres(id),
  age_rating_id    INTEGER NOT NULL REFERENCES age_ratings(id)
);
CREATE TABLE IF NOT EXISTS halls (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL UNIQUE,
  rows_count     INTEGER NOT NULL CHECK (rows_count BETWEEN 1 AND 20),
  seats_per_row  INTEGER NOT NULL CHECK (seats_per_row BETWEEN 1 AND 30)
);
CREATE TABLE IF NOT EXISTS screenings (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id  INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  hall_id   INTEGER NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,            -- 'YYYY-MM-DD HH:MM'
  price     INTEGER NOT NULL CHECK (price >= 0),
  UNIQUE (hall_id, starts_at)
);
CREATE TABLE IF NOT EXISTS bookings (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  screening_id INTEGER NOT NULL REFERENCES screenings(id) ON DELETE CASCADE,
  status       TEXT NOT NULL CHECK (status IN ('booked','paid','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS tickets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  row_num    INTEGER NOT NULL,
  seat_num   INTEGER NOT NULL,
  UNIQUE (booking_id, row_num, seat_num)
);
CREATE TABLE IF NOT EXISTS rentals (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id      INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  phone         TEXT NOT NULL,
  rent_date     TEXT NOT NULL,
  comment       TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','done')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS page_views (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  page       TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  viewed_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
`;

const TABLES = ['page_views', 'rentals', 'tickets', 'bookings', 'screenings', 'halls',
  'movies', 'age_ratings', 'genres', 'countries', 'auth_tokens', 'users', 'roles'];

// ---------- Допоміжні функції ----------
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dtstr = d => `${dstr(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const nowStr = () => dtstr(new Date()).slice(0, 16);

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
function verifyPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(test, 'hex'));
}

// ---------- Демо-дані ----------
function seed() {
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  let s = 42; // простий генератор випадкових чисел, щоб демо-дані були однакові
  const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));

  db.exec('BEGIN');
  db.prepare('INSERT INTO roles (name) VALUES (?)').run('user');
  db.prepare('INSERT INTO roles (name) VALUES (?)').run('admin');
  const addUser = db.prepare('INSERT INTO users (name,email,password_hash,role_id) VALUES (?,?,?,?)');
  addUser.run('Адміністратор', 'admin@cinema.ua', hashPassword('admin123'), 2);
  addUser.run('Олена Коваль', 'user@cinema.ua', hashPassword('user123'), 1);
  addUser.run('Андрій Мороз', 'andriy@cinema.ua', hashPassword('user123'), 1);
  addUser.run('Марія Лис', 'maria@cinema.ua', hashPassword('user123'), 1);

  for (const n of ['Україна', 'США', 'Велика Британія'])
    db.prepare('INSERT INTO countries (name) VALUES (?)').run(n);
  for (const n of ['Фентезі', 'Комедія', 'Бойовик', 'Жахи', 'Драма', 'Фантастика'])
    db.prepare('INSERT INTO genres (name) VALUES (?)').run(n);
  for (const n of ['0+', '12+', '16+', '18+'])
    db.prepare('INSERT INTO age_ratings (label) VALUES (?)').run(n);
  // countries: 1 Україна, 2 США, 3 Велика Британія
  // genres: 1 Фентезі, 2 Комедія, 3 Бойовик, 4 Жахи, 5 Драма, 6 Фантастика
  // age_ratings: 1 '0+', 2 '12+', 3 '16+', 4 '18+'

  const addMovie = db.prepare(`INSERT INTO movies
    (title,description,duration_min,rental_price,release_date,status,emoji,hue,image,country_id,genre_id,age_rating_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  // m(назва, опис, хв, ціна оренди, прем'єра (дні від сьогодні), статус, емодзі, колір, постер, країна, жанр, вік)
  const m = (t, d, dur, price, rel, st, em, hue, img, country, genre, age) =>
    addMovie.run(t, d, dur, price, dstr(addDays(rel)), st, em, hue, '/img/posters/' + img, country, genre, age);
  // Спочатку 11 фільмів "у прокаті" (id 1-11), потім 4 "незабаром" (id 12-15)
  m('Вечори на хуторі біля Диканьки', 'Різдвяна ніч, кмітливий коваль Вакула і чорт, який вирішив підстроїти все так, щоб парубок не одружився. Весела казка за мотивами Гоголя.', 100, 450, -20, 'showing', 'moon', 215, 'vechory.jpg', 1, 1, 1);
  m('Мавка. Лісова пісня', 'Лісова дівчина Мавка зустрічає юного Лукаша, і їхня дружба змінює долю лісу. Українська анімація за мотивами драми Лесі Українки.', 99, 500, -14, 'showing', 'leaf', 160, 'mavka.jpg', 1, 1, 1);
  m('Скажене весілля', 'Наречений привозить наречену знайомитися з родиною, а в родині все дуже непросто. Весела українська комедія про великі родинні пристрасті.', 98, 450, -10, 'showing', 'ring', 50, 'skazhene.jpg', 1, 2, 2);
  m('Конотопська відьма', 'У козацькому місті починають діятися дивні речі, а всі підозри падають на одну жінку. Темна історія про страх і забобони.', 104, 600, -6, 'showing', 'orb', 195, 'konotop.jpg', 1, 4, 3);
  m('Барбі', 'Барбі живе в ідеальному рожевому світі, але одного дня їй доводиться вирушити в справжній, щоб зрозуміти, ким вона хоче бути.', 114, 650, -25, 'showing', 'heart', 330, 'barbie.jpg', 2, 2, 2);
  m('Оппенгеймер', 'Історія вченого, який очолив створення першої атомної бомби, і ціна цього рішення для нього самого і для світу.', 180, 800, -30, 'showing', 'atom', 20, 'oppenheimer.jpg', 2, 5, 3);
  m('Людина-павук: Крізь Всесвіт', 'Майлз Моралес подорожує мультивсесвітом і зустрічає інших Людей-павуків. Яскрава анімація про пошук власного шляху.', 140, 700, -12, 'showing', 'spider', 280, 'spiderman.jpg', 2, 6, 2);
  m('Сам удома', 'Восьмирічний Кевін випадково залишається вдома на Різдво, і двом незграбним злодіям доводиться дорого за це заплатити.', 103, 400, -40, 'showing', 'house', 130, 'samudoma.jpg', 2, 2, 1);
  m('Титанік', 'Історія кохання на борту легендарного лайнера, який вирушив у свій перший і останній рейс.', 194, 650, -35, 'showing', 'ship', 25, 'titanic.jpg', 2, 5, 2);
  m('Шрек', 'Зеленого велетня Шрека просять врятувати принцесу, щоб повернути собі болото. У дорозі до нього приєднується балакучий віслюк.', 90, 400, -50, 'showing', 'ogre', 100, 'shrek.jpg', 2, 2, 1);
  m('Гаррі Поттер і філософський камінь', 'Хлопчик дізнається, що він чарівник, і вирушає навчатися до школи Гоґвортс, де на нього чекають друзі та перша велика загадка.', 152, 550, -45, 'showing', 'bolt', 230, 'harry-potter.jpg', 3, 1, 1);
  m('Захар Беркут', 'Карпати, XIII століття. Громада на чолі з мудрим Захаром Беркутом стає на захист рідної землі від ворожого нашестя.', 117, 700, 9, 'soon', 'bird', 190, 'zakhar-berkut.jpg', 1, 3, 2);
  m('Аватар: Шлях води', 'Джейк Саллі з родиною шукає прихистку серед морських племен Пандори, але небезпека знову наближається.', 192, 800, 16, 'soon', 'wave', 200, 'avatar.jpg', 2, 6, 2);
  m('Дедпул і Росомаха', 'Язиковитий найманець Дедпул об\'єднується з Росомахою, щоб урятувати свій світ. Дуже жорстка комедія для дорослих.', 128, 750, 23, 'soon', 'swords', 355, 'deadpool.jpg', 2, 3, 4);
  m('Гравітація', 'Після аварії на орбіті двоє астронавтів залишаються самі в космосі й мають знайти шлях додому.', 91, 550, 30, 'soon', 'orbit', 215, 'gravity.jpg', 2, 6, 2);

  const addHall = db.prepare('INSERT INTO halls (name,rows_count,seats_per_row) VALUES (?,?,?)');
  addHall.run('Зал 1 (Великий)', 8, 12);
  addHall.run('Зал 2', 6, 10);
  addHall.run('Зал 3 (VIP)', 4, 8);

  const times = ['10:00', '12:30', '15:00', '17:30', '20:00', '22:30'];
  const addScr = db.prepare('INSERT INTO screenings (movie_id,hall_id,starts_at,price) VALUES (?,?,?,?)');
  let scrCount = 0;
  for (let day = 0; day < 7; day++) {
    for (let h = 0; h < 3; h++) {
      for (let t = (h === 2 ? 2 : 0); t < times.length; t++) {
        const movie = ((day * 2 + h * 3 + t) % 11) + 1;
        const base = [150, 120, 250][h] + (t >= 3 ? 30 : 0);
        addScr.run(movie, h + 1, `${dstr(addDays(day))} ${times[t]}`, base);
        scrCount++;
      }
    }
  }

  // Демо-замовлення
  const addBk = db.prepare('INSERT INTO bookings (user_id,screening_id,status,created_at) VALUES (?,?,?,?)');
  const addTk = db.prepare('INSERT INTO tickets (booking_id,row_num,seat_num) VALUES (?,?,?)');
  const halls = { 1: [8, 12], 2: [6, 10], 3: [4, 8] };
  const taken = new Set();
  for (let i = 0; i < 40; i++) {
    const sid = rint(1, scrCount);
    const hallId = db.prepare('SELECT hall_id FROM screenings WHERE id=?').get(sid).hall_id;
    const r = rnd(); const status = r < 0.7 ? 'paid' : r < 0.9 ? 'booked' : 'cancelled';
    const created = addDays(-rint(0, 8)); created.setHours(rint(9, 21), rint(0, 59), 0);
    const bk = Number(addBk.run(rint(2, 4), sid, status, dtstr(created)).lastInsertRowid);
    if (status === 'cancelled') continue;
    const n = rint(1, 3);
    for (let k = 0; k < n; k++) {
      const row = rint(1, halls[hallId][0]), seat = rint(1, halls[hallId][1]);
      const key = `${sid}-${row}-${seat}`;
      if (taken.has(key)) continue;
      taken.add(key);
      addTk.run(bk, row, seat);
    }
  }

  // Демо-відвідування сайту
  const pages = ['index', 'index', 'index', 'schedule', 'schedule', 'soon', 'rental', 'rental', 'help'];
  const addView = db.prepare('INSERT INTO page_views (page,visitor_id,viewed_at) VALUES (?,?,?)');
  for (let i = 0; i < 260; i++) {
    const d = addDays(-rint(0, 13)); d.setHours(rint(8, 23), rint(0, 59), rint(0, 59));
    addView.run(pages[rint(0, pages.length - 1)], 'demo' + rint(1, 45), dtstr(d));
  }
  db.exec('COMMIT');
}

function init() {
  db.exec(SCHEMA);
  // Стара база (до додавання країн, віку і картинок) не підходить: перестворюємо її з демо-даними
  const cols = db.prepare('PRAGMA table_info(movies)').all().map(c => c.name);
  if (!cols.includes('country_id') || !cols.includes('image')) { resetDemo(); return; }
  const has = db.prepare('SELECT COUNT(*) c FROM roles').get().c;
  if (!has) seed();
}

function resetDemo() {
  db.exec('PRAGMA foreign_keys = OFF');
  for (const t of [...TABLES, 'studios']) db.exec(`DROP TABLE IF EXISTS ${t}`);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA);
  seed();
}

function tableCounts() {
  return TABLES.slice().reverse().map(t => ({ table: t, rows: db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c }));
}

init();
module.exports = { db, hashPassword, verifyPassword, resetDemo, tableCounts, nowStr, dstr };
