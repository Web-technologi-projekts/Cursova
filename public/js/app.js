// app.js — спільний код для всіх сторінок: запити до сервера, шапка, меню, вікна, теми
const App = (() => {
  const state = { user: null };

  // ---------- Запити до сервера ----------
  async function api(method, url, body) {
    const token = localStorage.getItem('token');
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* порожня відповідь */ }
    if (res.status === 401 && token) { localStorage.removeItem('token'); state.user = null; }
    if (!res.ok) throw new Error(data.error || 'Помилка сервера');
    return data;
  }

  // ---------- Допоміжні функції ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n).toLocaleString('uk-UA') + ' грн';
  const pad = n => String(n).padStart(2, '0');
  const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const DAYS = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const niceDate = s => { const d = new Date(s.slice(0, 10) + 'T00:00:00'); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
  const hours = min => `${Math.floor(min / 60)} год ${pad(min % 60)} хв`;

  function toast(msg, type) {
    let box = document.querySelector('.toast-box');
    if (!box) { box = document.createElement('div'); box.className = 'toast-box'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast' + (type === 'err' ? ' err' : '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  // ---------- Модальне вікно (overlay) ----------
  const stack = [];
  function modal(html, wide) {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal ${wide === 'card' ? 'card-modal' : wide ? 'wide' : ''}"><button class="modal-x" aria-label="Закрити">${Icon('close')}</button>${html}</div>`;
    document.body.appendChild(ov);
    const api_ = { el: ov.firstElementChild, close() { ov.remove(); stack.splice(stack.indexOf(api_), 1); } };
    stack.push(api_);
    ov.querySelector('.modal-x').onclick = api_.close;
    ov.addEventListener('mousedown', e => { if (e.target === ov) api_.close(); });
    return api_;
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });

  // ---------- Вхід / реєстрація ----------
  function requireLogin() {
    return new Promise(resolve => {
      let done = false;
      const m = modal(`
        <div class="tabs" style="margin-top:.5rem">
          <button class="tab active" data-mode="login">Вхід</button>
          <button class="tab" data-mode="register">Реєстрація</button>
        </div>
        <form id="authForm">
          <div id="nameWrap" class="hidden"><label>Ім'я</label><input name="name" autocomplete="name"></div>
          <label>Email</label><input name="email" type="email" required autocomplete="email">
          <label>Пароль</label><input name="password" type="password" required autocomplete="current-password">
          <div class="error-text" id="authErr"></div>
          <button class="btn" style="width:100%;margin-top:.6rem" id="authBtn">Увійти</button>
        </form>
        <p class="muted" style="font-size:.85rem;margin-bottom:0">Демо: user@cinema.ua / user123 · admin@cinema.ua / admin123</p>`);
      let mode = 'login';
      const root = m.el;
      root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
        mode = b.dataset.mode;
        root.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === b));
        root.querySelector('#nameWrap').classList.toggle('hidden', mode === 'login');
        root.querySelector('#authBtn').textContent = mode === 'login' ? 'Увійти' : 'Створити акаунт';
      });
      root.querySelector('#authForm').onsubmit = async e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        try {
          const r = await api('POST', '/api/' + mode, f);
          localStorage.setItem('token', r.token);
          state.user = r.user;
          done = true; m.close(); renderUser();
          toast('Вітаємо, ' + r.user.name + '!');
          resolve(true);
        } catch (err) { root.querySelector('#authErr').textContent = err.message; }
      };
      // якщо вікно закрили без входу
      const check = setInterval(() => { if (!stack.includes(m)) { clearInterval(check); if (!done) resolve(false); } }, 200);
    });
  }

  async function logout() {
    try { await api('POST', '/api/logout'); } catch (e) { /* ігноруємо */ }
    localStorage.removeItem('token'); state.user = null;
    if (['profile', 'admin'].includes(document.body.dataset.page)) location.href = '/index.html';
    else renderUser();
  }

  // ---------- Шапка, меню, підвал ----------
  const NAV = [
    ['schedule', '/schedule.html', 'Розклад сеансів'],
    ['soon', '/soon.html', 'Незабаром у кіно'],
    ['rental', '/rental.html', 'Напрокат'],
    ['help', '/help.html', 'Допомога'],
  ];

  const THEMES = [['dark', 'moon', 'Темна'], ['light', 'sun', 'Світла']];

  function renderLayout() {
    const page = document.body.dataset.page;
    const saved = localStorage.getItem('theme');
    const theme = THEMES.some(t => t[0] === saved) ? saved : 'dark';   // стару тему «sea» замінюємо на темну
    document.documentElement.dataset.theme = theme;
    document.body.insertAdjacentHTML('afterbegin', `
      <header class="top"><div class="container bar">
        <a class="logo" href="/index.html"><span class="logo-icon">${Icon('film')}</span><span>КіноХвиля</span></a>
        <nav class="main" id="mainNav">
          ${NAV.map(n => `<a href="${n[1]}" class="${page === n[0] ? 'active' : ''}">${n[2]}</a>`).join('')}
        </nav>
        <div class="top-right">
          <button type="button" class="btn ghost small theme" id="themeBtn"></button>
          <span id="userBox"></span>
          <button class="btn ghost small burger" id="burger" aria-label="Меню">${Icon('menu')}</button>
        </div>
      </div></header>`);
    document.body.insertAdjacentHTML('beforeend', `
      <footer><div class="container">
        <div class="cols">
          <div><h4>${Icon('film')} КіноХвиля</h4><p>Навчальний проєкт: автоматизована система управління кінотеатром.</p></div>
          <div><h4>Сторінки</h4>${NAV.map(n => `<a href="${n[1]}">${n[2]}</a>`).join('')}</div>
          <div><h4>Контакти</h4><p>${Icon('pin')} м. Київ, вул. Морська, 12</p><p>${Icon('phone')} +380 44 123 45 67</p><p>${Icon('mail')} info@kinokhvylia.ua</p></div>
          <div><h4>Графік роботи</h4><p>Щодня 09:30 – 00:30</p><p>Каса працює до початку останнього сеансу</p></div>
        </div>
        <div class="copy">© ${new Date().getFullYear()} КіноХвиля · Курсова робота</div>
      </div></footer>`);
    // Кнопка теми: значок і назва поточної теми, натискання перемикає на наступну
    const themeBtn = document.getElementById('themeBtn');
    const showTheme = key => {
      const [, icon, name] = THEMES.find(t => t[0] === key);
      document.documentElement.dataset.theme = key;
      themeBtn.innerHTML = `${Icon(icon)}<span class="theme-name">${name}</span>`;
      themeBtn.title = `Тема: ${name}. Натисніть, щоб змінити`;
      themeBtn.setAttribute('aria-label', themeBtn.title);
    };
    showTheme(theme);
    themeBtn.onclick = () => {
      const i = THEMES.findIndex(t => t[0] === document.documentElement.dataset.theme);
      const next = THEMES[(i + 1) % THEMES.length][0];
      showTheme(next); localStorage.setItem('theme', next);
    };
    document.getElementById('burger').onclick = () => document.getElementById('mainNav').classList.toggle('open');
  }

  function renderUser() {
    const box = document.getElementById('userBox');
    const u = state.user;
    if (!u) {
      box.innerHTML = '<button class="btn small" id="loginBtn">Увійти</button>';
      document.getElementById('loginBtn').onclick = requireLogin;
      return;
    }
    box.innerHTML = `<button class="btn small" id="umBtn">${Icon('user')}<span class="u-name"> ${esc(u.name.split(' ')[0])}</span> ${Icon('down')}</button>
      <div class="user-menu hidden" id="um">
        <a href="/profile.html">${Icon('ticket')} Мої квитки</a>
        ${u.role === 'admin' ? `<a href="/admin.html">${Icon('settings')} Адмін-панель</a>` : ''}
        <button id="logoutBtn">${Icon('logout')} Вийти</button>
      </div>`;
    document.getElementById('umBtn').onclick = e => { e.stopPropagation(); document.getElementById('um').classList.toggle('hidden'); };
    document.getElementById('logoutBtn').onclick = logout;
  }
  document.addEventListener('click', () => { const m = document.getElementById('um'); if (m) m.classList.add('hidden'); });

  // ---------- Лічильник відвідувань ----------
  function trackView() {
    let v = localStorage.getItem('visitor');
    if (!v) { v = 'v' + Math.random().toString(36).slice(2, 10); localStorage.setItem('visitor', v); }
    api('POST', '/api/view', { page: document.body.dataset.page, visitor: v }).catch(() => {});
  }

  // ---------- Запуск ----------
  const ready = (async () => {
    if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r));
    renderLayout();
    if (localStorage.getItem('token')) {
      try { state.user = (await api('GET', '/api/me')).user; } catch (e) { /* токен застарів */ }
    }
    renderUser();
    trackView();
  })();

  // ---------- Спільні шматочки для кількох сторінок ----------
  // Постер: якщо в фільму є картинка — показуємо її, інакше кольоровий фон зі значком
  const posterHtml = (m, cls = '') => m.image
    ? `<div class="poster has-img ${cls}" style="background-image:url('${esc(m.image)}')" role="img" aria-label="${esc(m.title)}"></div>`
    : `<div class="poster ${cls}" style="--h:${Number(m.hue) || 200}">${Icon.movie(m.emoji)}</div>`;
  const daysLeft = s => Math.ceil((new Date(s + 'T00:00:00') - new Date().setHours(0, 0, 0, 0)) / 86400000);
  const reminders = () => { try { return JSON.parse(localStorage.getItem('reminders') || '[]'); } catch (e) { return []; } };

  // Вікно підтвердження: "Ви впевнені?"
  function confirmBox(text, okLabel, onYes, safe) {
    const m = modal(`<h3 style="margin-right:2rem">${esc(text)}</h3>
      <div style="display:flex;gap:.6rem;margin-top:1.2rem">
        <button class="btn ${safe ? '' : 'danger'}" id="cbYes">${esc(okLabel)}</button>
        <button class="btn ghost" id="cbNo">Скасувати</button></div>`);
    m.el.querySelector('#cbNo').onclick = m.close;
    m.el.querySelector('#cbYes').onclick = async () => { m.close(); await onYes(); };
  }

  // Вікно з описом фільму. У прокаті — форма заявки на оренду, для "незабаром" — кнопка нагадування.
  function openMovie(m) {
    const soon = m.status === 'soon';
    const u = state.user;
    const extra = soon ? `
      <p>${Icon('calendar')} Прем'єра <b>${niceDate(m.release_date)}</b> (через ${Math.max(0, daysLeft(m.release_date))} дн.)</p>
      <button class="btn" id="remindBtn" style="width:100%"></button>` : `
      <h3 style="margin-top:1.2rem">Заявка на оренду</h3>
      <p class="muted" style="margin-top:0">Ціна оренди: <b class="price">${money(m.rental_price)}</b>. Залиште контакти — ми зателефонуємо.</p>
      <form id="rentForm">
        <div class="field-row">
          <div><label>Ім'я</label><input name="name" required value="${esc(u ? u.name : '')}"></div>
          <div><label>Телефон</label><input name="phone" type="tel" required placeholder="+380..."></div>
        </div>
        <div class="field-row">
          <div><label>Дата перегляду</label><input name="date" type="date" required min="${dstr(new Date())}"></div>
          <div><label>Коментар</label><input name="comment" placeholder="Необов'язково"></div>
        </div>
        <div class="error-text" id="rentErr"></div>
        <button class="btn" style="width:100%">Надіслати заявку</button>
      </form>`;
    const md = modal(`
      ${posterHtml(m, 'modal-poster')}
      <h2 style="margin-top:1rem">${esc(m.title)}</h2>
      <div class="pill-row"><span class="badge">${esc(m.genre)}</span><span class="badge">${esc(m.country)}</span><span class="badge">${esc(m.age)}</span>
        <span class="badge">${Icon('timer')} ${hours(m.duration_min)}</span></div>
      <p class="muted">${esc(m.description)}</p>${extra}`, 'card');

    if (soon) {
      const btn = md.el.querySelector('#remindBtn');
      const upd = () => { btn.innerHTML = reminders().includes(m.id) ? `${Icon('check')} Нагадаємо! (натисніть, щоб скасувати)` : `${Icon('bell')} Нагадати мені про прем'єру`; };
      upd();
      btn.onclick = () => {
        const r = reminders();
        const next = r.includes(m.id) ? r.filter(x => x !== m.id) : [...r, m.id];
        localStorage.setItem('reminders', JSON.stringify(next));
        upd(); toast(next.includes(m.id) ? 'Нагадування збережено' : 'Нагадування скасовано');
      };
    } else {
      md.el.querySelector('#rentForm').onsubmit = async e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        try {
          await api('POST', '/api/rentals', { ...f, movie_id: m.id });
          md.close(); toast('Заявку надіслано! Ми зателефонуємо вам.');
        } catch (err) { md.el.querySelector('#rentErr').textContent = err.message; }
      };
    }
  }

  // Вікно оплати — одне і те саме для сторінки "Схема залу" і для "Мої квитки"
  function openPay({ title, lines, total, onPay }) {
    const m = modal(`<div id="payBody">
      <h2 style="margin-right:2rem">Оплата квитків</h2>
      <p class="muted" style="margin:0">${esc(title)}</p>
      <ul class="pay-list">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      <p>До сплати: <b class="price">${money(total)}</b></p>
      <form id="payForm">
        <label>Номер картки</label><input name="card" inputmode="numeric" placeholder="0000 0000 0000 0000" required>
        <div class="field-row">
          <div><label>Термін дії</label><input name="exp" placeholder="ММ/РР" maxlength="5" required></div>
          <div><label>CVV</label><input name="cvv" type="password" inputmode="numeric" maxlength="3" required></div>
        </div>
        <div class="error-text" id="payErr"></div>
        <button class="btn" style="width:100%" id="payBtn">Сплатити ${money(total)}</button>
      </form>
      <p class="muted" style="font-size:.8rem;margin-bottom:0">Навчальний проєкт: гроші не списуються, дані картки не зберігаються.</p></div>`);

    const form = m.el.querySelector('#payForm'), err = m.el.querySelector('#payErr'), btn = m.el.querySelector('#payBtn');
    form.card.oninput = () => { form.card.value = form.card.value.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '); };
    form.exp.oninput = () => { let v = form.exp.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2); form.exp.value = v; };
    form.onsubmit = async e => {
      e.preventDefault();
      if (form.card.value.replace(/\D/g, '').length !== 16) return err.textContent = 'Номер картки має містити 16 цифр';
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(form.exp.value)) return err.textContent = 'Термін дії у форматі ММ/РР';
      if (!/^\d{3}$/.test(form.cvv.value)) return err.textContent = 'CVV — 3 цифри';
      btn.disabled = true;
      try {
        await onPay();
        const toProfile = location.pathname !== '/profile.html';
        m.el.querySelector('#payBody').innerHTML = `<div class="center">
          <div style="font-size:3.5rem">${Icon('party')}</div><h2>Дякуємо за покупку!</h2>
          <p class="muted">Квитки оплачено і збережено у розділі «Мої квитки».</p>
          ${toProfile ? '<a class="btn" href="/profile.html">Мої квитки</a>' : '<button class="btn" id="payOk">Гаразд</button>'}</div>`;
        const ok = m.el.querySelector('#payOk'); if (ok) ok.onclick = m.close;
      } catch (e2) { err.textContent = e2.message; btn.disabled = false; }
    };
    return m;
  }

  return { state, api, esc, money, dstr, pad, DAYS, niceDate, hours, toast, modal, requireLogin, ready,
    posterHtml, daysLeft, confirmBox, openMovie, openPay };
})();
