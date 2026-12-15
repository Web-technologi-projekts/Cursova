// admin.js — адмін-панель: звіти, фільми, сеанси, зали і ціни, заявки, користувачі, база даних
(async () => {
  await App.ready;
  const { api, esc, money, toast, modal, state, niceDate, hours, confirmBox } = App;
  const root = document.getElementById('adminRoot');

  if (!state.user) {
    if (!(await App.requireLogin())) { location.href = '/index.html'; return; }
  }
  if (state.user.role !== 'admin') {
    root.innerHTML = `<div class="card empty">Ця сторінка тільки для адміністратора.<br>
      Увійдіть як <b>admin@cinema.ua</b> / <b>admin123</b>.</div>`;
    return;
  }

  const TABS = [
    ['reports', `${Icon('chart')} Звіти`], ['movies', `${Icon('film')} Фільми`], ['screenings', `${Icon('clock')} Сеанси`],
    ['rentals', `${Icon('inbox')} Заявки`], ['users', `${Icon('users')} Користувачі`], ['db', `${Icon('database')} База даних`],
  ];
  root.innerHTML = `<h1>${Icon('settings')} Адмін-панель</h1>
    <div class="tabs" id="aTabs">${TABS.map(([k, t], i) => `<button class="tab ${i ? '' : 'active'}" data-t="${k}">${t}</button>`).join('')}</div>
    <div id="aBody"></div>`;
  const body = document.getElementById('aBody');
  const views = { reports, movies, screenings, rentals, users, db };

  async function show(k) {
    document.querySelectorAll('#aTabs .tab').forEach(b => b.classList.toggle('active', b.dataset.t === k));
    body.innerHTML = '<div class="empty">Завантаження…</div>';
    try { await views[k](); } catch (e) { body.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  }
  document.getElementById('aTabs').onclick = e => { const b = e.target.closest('.tab'); if (b) show(b.dataset.t); };

  // ---------- Допоміжні функції для малювання ----------
  const table = (heads, rows) => `<div class="table-wrap"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('') || `<tr><td colspan="${heads.length}" class="muted">Порожньо</td></tr>`}</tbody></table></div>`;

  function bars(list, fmt = v => v) {
    if (!list.length) return '<p class="muted">Даних поки немає</p>';
    const max = Math.max(1, ...list.map(x => x.value));
    return list.map(x => `<div class="bar-row"><span class="lbl" title="${esc(x.label)}">${esc(x.label)}</span>
      <div class="bar-track"><div class="bar-fill" data-w="${Math.round(x.value / max * 100)}"></div></div><b>${fmt(x.value)}</b></div>`).join('');
  }
  const tile = (label, value, kind) => `<div class="card tile"><span class="muted">${label}</span><b data-count="${value}" data-kind="${kind || ''}">0</b></div>`;

  // Анімація: смужки ростуть, числа "накручуються"
  function animate(scope) {
    requestAnimationFrame(() => requestAnimationFrame(() =>
      scope.querySelectorAll('.bar-fill').forEach(b => { b.style.width = b.dataset.w + '%'; })));
    scope.querySelectorAll('[data-count]').forEach(el => {
      const to = Number(el.dataset.count), t0 = performance.now();
      const step = t => {
        const p = Math.min(1, (t - t0) / 700), v = Math.round(to * p);
        el.textContent = el.dataset.kind === 'money' ? money(v) : v.toLocaleString('uk-UA');
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  // Зменшує картинку до 900 px у браузері й повертає її як текст (data URL) — так вона швидко завантажується
  function shrinkImage(file, max = 900) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Не вдалося прочитати картинку'));
      img.src = url;
    });
  }

  // ======================= ЗВІТИ =======================
  async function reports() {
    const s = await api('GET', '/api/admin/stats');
    const TYPES = [['visits', `${Icon('eye')} Відвідування`], ['sales', `${Icon('card')} Продажі`], ['movies', `${Icon('film')} Популярні фільми`]];
    body.innerHTML = `<div class="tabs sub-tabs" id="rTabs">${TYPES.map(([k, t], i) => `<button class="tab ${i ? '' : 'active'}" data-r="${k}">${t}</button>`).join('')}</div><div id="rep"></div>`;
    const rep = document.getElementById('rep');

    const views_ = {
      visits: () => `<div class="tiles">${tile('Переглядів сторінок', s.views_total)}${tile('Сьогодні', s.views_today)}
          ${tile('Унікальних відвідувачів', s.visitors)}${tile('Зареєстрованих', s.users)}</div>
        <div class="card"><h3>Переглядів за останні дні</h3>${bars(s.views_by_day)}</div>
        <div class="card" style="margin-top:1rem"><h3>Які сторінки дивляться</h3>${bars(s.views_by_page)}</div>`,
      sales: () => `<div class="tiles">${tile('Оплачено квитків', s.paid.tickets)}${tile('Виручка', s.paid.money, 'money')}
          ${tile('У броні (квитків)', s.booked.tickets)}${tile('Скасованих замовлень', s.cancelled)}</div>
        <div class="card"><h3>Виручка за залами</h3>${bars(s.money_by_hall, money)}</div>`,
      movies: () => `<div class="card"><h3>Найпопулярніші фільми (квитків)</h3>${bars(s.top_movies)}</div>
        <div style="margin-top:1rem">${table(['Фільм', 'Квитків', 'Оплачено на суму'],
          s.top_movies.map(m => `<tr><td>${esc(m.label)}</td><td>${m.value}</td><td>${money(m.money)}</td></tr>`))}</div>`,
    };
    const draw = k => { rep.innerHTML = views_[k](); animate(rep); };
    document.getElementById('rTabs').onclick = e => {
      const b = e.target.closest('.tab'); if (!b) return;
      document.querySelectorAll('#rTabs .tab').forEach(x => x.classList.toggle('active', x === b));
      draw(b.dataset.r);
    };
    draw('visits');
  }

  // ======================= ФІЛЬМИ =======================
  const STATUS = { showing: ['У прокаті', 'ok'], soon: ['Незабаром', 'soon'], archived: ['Знято', 'bad'] };

  async function movies() {
    const [list, lk] = await Promise.all([api('GET', '/api/movies'), api('GET', '/api/lookups')]);
    body.innerHTML = `
      <div class="toolbar">
        <button class="btn" id="addMovie">${Icon('plus')} Додати фільм</button>
        <form id="newCountry" style="display:flex;gap:.4rem"><input name="name" placeholder="Нова країна" style="width:160px" required><button class="btn small ghost" aria-label="Додати">${Icon('plus')}</button></form>
        <form id="newGenre" style="display:flex;gap:.4rem"><input name="name" placeholder="Новий жанр" style="width:150px" required><button class="btn small ghost" aria-label="Додати">${Icon('plus')}</button></form>
      </div>
      ${table(['', 'Назва', 'Жанр', 'Країна', 'Вік', 'Тривалість', 'Ціна оренди', 'Статус', 'Дії'], list.map(m => `<tr>
        <td style="font-size:1.6rem">${m.image ? `<img class="thumb" src="${esc(m.image)}" alt="">` : Icon.movie(m.emoji)}</td><td><b>${esc(m.title)}</b></td><td>${esc(m.genre)}</td><td>${esc(m.country)}</td><td>${esc(m.age)}</td>
        <td>${m.duration_min} хв</td><td>${money(m.rental_price)}</td>
        <td><span class="badge ${STATUS[m.status][1]}">${STATUS[m.status][0]}</span></td>
        <td style="white-space:nowrap">
          <button class="btn small ghost" data-edit="${m.id}">Змінити</button>
          <button class="btn small ghost" data-toggle="${m.id}">${m.status === 'archived' ? 'Повернути' : 'Зняти'}</button>
          <button class="btn small danger" data-del="${m.id}">Видалити</button></td></tr>`))}`;

    document.getElementById('addMovie').onclick = () => movieForm(null, lk);
    const addLookup = (formId, url) => document.getElementById(formId).onsubmit = async e => {
      e.preventDefault();
      try { await api('POST', url, { name: e.target.elements.name.value }); toast('Додано'); show('movies'); }
      catch (err) { toast(err.message, 'err'); }
    };
    addLookup('newCountry', '/api/admin/countries'); addLookup('newGenre', '/api/admin/genres');

    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => movieForm(list.find(m => m.id === Number(b.dataset.edit)), lk));
    body.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
      const m = list.find(x => x.id === Number(b.dataset.toggle));
      try {
        await api('PUT', '/api/admin/movies/' + m.id, { ...m, status: m.status === 'archived' ? 'showing' : 'archived' });
        toast(m.status === 'archived' ? 'Фільм повернуто в прокат' : 'Фільм знято з прокату'); show('movies');
      } catch (err) { toast(err.message, 'err'); }
    });
    body.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const m = list.find(x => x.id === Number(b.dataset.del));
      confirmBox(`Видалити «${m.title}» разом з її сеансами і заявками?`, 'Видалити', async () => {
        try { await api('DELETE', '/api/admin/movies/' + m.id); toast('Видалено'); show('movies'); }
        catch (err) { toast(err.message, 'err'); }
      });
    });
  }

  // Форма фільму береться з шаблону <template id="movieForm"> у admin.html
  function movieForm(m, lk) {
    const md = modal(document.getElementById('movieForm').innerHTML, true);
    const form = md.el.querySelector('form');
    md.el.querySelector('.f-title').textContent = m ? 'Редагувати фільм' : 'Новий фільм';
    form.country_id.innerHTML = lk.countries.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    form.age_rating_id.innerHTML = lk.ages.map(s => `<option value="${s.id}">${esc(s.label)}</option>`).join('');
    form.genre_id.innerHTML = lk.genres.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('');

    form.elements.emoji.innerHTML = Object.entries(Icon.MOVIE).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');

    const data = m || { title: '', description: '', duration_min: 100, rental_price: 600, status: 'showing', emoji: 'film', hue: 200, image: '',
      release_date: App.dstr(new Date()), country_id: lk.countries[0].id, genre_id: lk.genres[0].id, age_rating_id: lk.ages[0].id };
    // form.elements — щоб поля "title" і "name" не плутались із вбудованими властивостями форми
    Object.keys(data).forEach(k => { if (form.elements[k]) form.elements[k].value = data[k]; });
    if (!(data.emoji in Icon.MOVIE)) form.elements.emoji.value = 'film';

    // Попередній перегляд афіші: картинка, а якщо її немає — колір + значок
    const prev = md.el.querySelector('.hue-preview');
    const imageInput = form.elements.image;
    const err = md.el.querySelector('.error-text');
    const paint = () => {
      const h = Number(form.hue.value);
      if (imageInput.value) { prev.style.background = `url('${imageInput.value}') center / cover`; prev.textContent = ''; }
      else {
        prev.style.background = `linear-gradient(135deg, hsl(${h} 55% 28%), hsl(${h + 40} 65% 12%))`;
        prev.innerHTML = Icon.movie(form.emoji.value);
      }
    };
    form.hue.oninput = paint; form.emoji.onchange = paint; paint();

    // Вибір файлу: зменшуємо картинку у браузері і надсилаємо на сервер
    const file = md.el.querySelector('#posterFile');
    file.onchange = async () => {
      if (!file.files[0]) return;
      err.textContent = 'Завантаження картинки…';
      try {
        const r = await api('POST', '/api/admin/upload', { data: await shrinkImage(file.files[0]) });
        imageInput.value = r.url; err.textContent = ''; paint();
      } catch (e2) { err.textContent = e2.message; }
    };
    md.el.querySelector('#posterClear').onclick = () => { imageInput.value = ''; file.value = ''; paint(); };

    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const payload = Object.fromEntries(new FormData(form));
        if (m) await api('PUT', '/api/admin/movies/' + m.id, payload); else await api('POST', '/api/admin/movies', payload);
        md.close(); toast('Збережено'); show('movies');
      } catch (e3) { err.textContent = e3.message; }
    };
  }

  // ======================= СЕАНСИ =======================
  async function screenings() {
    const [list, mv, lk] = await Promise.all([api('GET', '/api/admin/screenings'), api('GET', '/api/movies'), api('GET', '/api/lookups')]);
    const active = mv.filter(m => m.status !== 'archived');
    body.innerHTML = `<div class="toolbar"><button class="btn" id="addScr">${Icon('plus')} Додати сеанс</button>
        <span class="muted">Майбутні сеанси: ${list.length}</span></div>
      ${table(['Дата і час', 'Фільм', 'Зал', 'Ціна', 'Продано місць', 'Дії'], list.map(s => `<tr>
        <td>${niceDate(s.starts_at)} ${s.starts_at.slice(11)}</td><td>${esc(s.title)}</td><td>${esc(s.hall)}</td>
        <td>${money(s.price)}</td><td>${s.taken}</td>
        <td style="white-space:nowrap"><button class="btn small ghost" data-edit="${s.id}">Змінити</button>
          <button class="btn small danger" data-del="${s.id}">Видалити</button></td></tr>`))}`;

    document.getElementById('addScr').onclick = () => screeningForm(null);
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => screeningForm(list.find(s => s.id === Number(b.dataset.edit))));
    body.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const s = list.find(x => x.id === Number(b.dataset.del));
      confirmBox(`Видалити сеанс «${s.title}» ${s.starts_at}?${s.taken ? ` Проданих/заброньованих місць: ${s.taken} — квитки теж зникнуть.` : ''}`, 'Видалити', async () => {
        try { await api('DELETE', '/api/admin/screenings/' + s.id); toast('Сеанс видалено'); show('screenings'); }
        catch (err) { toast(err.message, 'err'); }
      });
    });

    function screeningForm(s) {
      const md = modal(`<h2>${s ? 'Редагувати сеанс' : 'Новий сеанс'}</h2><form>
        <label>Фільм</label><select name="movie_id">${active.map(m => `<option value="${m.id}">${esc(m.title)}</option>`).join('')}</select>
        <label>Зал</label><select name="hall_id">${lk.halls.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join('')}</select>
        <div class="field-row"><div><label>Дата і час</label><input name="starts_at" type="datetime-local" required></div>
          <div><label>Ціна квитка (грн)</label><input name="price" type="number" min="0" required></div></div>
        <label>Постер фільму (береться з картки фільму)</label><div class="hue-preview" id="scrPrev"></div>
        <div class="error-text"></div><button class="btn" style="width:100%">Зберегти</button></form>`);
      const form = md.el.querySelector('form');
      const prev = md.el.querySelector('#scrPrev');
      const paint = () => {
        const mv_ = active.find(x => x.id === Number(form.movie_id.value));
        if (!mv_) return;
        prev.style.background = mv_.image ? `url('${mv_.image}') center / cover`
          : `linear-gradient(135deg, hsl(${mv_.hue} 55% 28%), hsl(${mv_.hue + 40} 65% 12%))`;
        prev.innerHTML = mv_.image ? '' : Icon.movie(mv_.emoji);
      };
      form.movie_id.onchange = paint;
      if (s) { form.movie_id.value = s.movie_id; form.hall_id.value = s.hall_id; form.starts_at.value = s.starts_at.replace(' ', 'T'); form.price.value = s.price; }
      else form.price.value = 150;
      paint();
      form.onsubmit = async e => {
        e.preventDefault();
        try {
          const payload = Object.fromEntries(new FormData(form));
          if (s) await api('PUT', '/api/admin/screenings/' + s.id, payload); else await api('POST', '/api/admin/screenings', payload);
          md.close(); toast('Збережено'); show('screenings');
        } catch (err) { md.el.querySelector('.error-text').textContent = err.message; }
      };
    }
  }

  // ======================= ЗАЯВКИ НА ОРЕНДУ =======================
  async function rentals() {
    const list = await api('GET', '/api/admin/rentals');
    body.innerHTML = table(['Створено', 'Фільм', 'Клієнт', 'Телефон', 'Дата перегляду', 'Коментар', 'Статус'], list.map(r => `<tr>
      <td>${esc(r.created_at.slice(0, 16))}</td><td>${esc(r.title)}</td><td>${esc(r.customer_name)}</td><td>${esc(r.phone)}</td>
      <td>${niceDate(r.rent_date)}</td><td>${esc(r.comment) || '—'}</td>
      <td><button class="btn small ${r.status === 'done' ? 'ghost' : ''}" data-id="${r.id}" data-st="${r.status}">${r.status === 'done' ? `${Icon('check')} Опрацьовано` : 'Нова — позначити опрацьованою'}</button></td></tr>`));
    body.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => {
      try { await api('PUT', '/api/admin/rentals/' + b.dataset.id, { status: b.dataset.st === 'done' ? 'new' : 'done' }); show('rentals'); }
      catch (err) { toast(err.message, 'err'); }
    });
  }

  // ======================= КОРИСТУВАЧІ =======================
  async function users() {
    const list = await api('GET', '/api/admin/users');
    body.innerHTML = table(['ID', 'Ім\'я', 'Email', 'Роль', 'Реєстрація', 'Замовлень'], list.map(u => `<tr>
      <td>${u.id}</td><td>${esc(u.name)}</td><td>${esc(u.email)}</td>
      <td><span class="badge ${u.role === 'admin' ? 'soon' : ''}">${u.role === 'admin' ? 'адміністратор' : 'користувач'}</span></td>
      <td>${esc(u.created_at.slice(0, 16))}</td><td>${u.bookings}</td></tr>`));
  }

  // ======================= БАЗА ДАНИХ =======================
  async function db() {
    const r = await api('GET', '/api/admin/db');
    const NAMES = { roles: 'Ролі', users: 'Користувачі', auth_tokens: 'Сесії входу', countries: 'Країни', genres: 'Жанри', age_ratings: 'Вікові рейтинги', movies: 'Фільми',
      halls: 'Зали', screenings: 'Сеанси', bookings: 'Замовлення', tickets: 'Квитки (місця)', rentals: 'Заявки на оренду', page_views: 'Перегляди сторінок' };
    body.innerHTML = table(['Таблиця', 'Опис', 'Рядків'], r.tables.map(t => `<tr><td><code>${t.table}</code></td><td>${NAMES[t.table] || ''}</td><td>${t.rows}</td></tr>`));
  }

  show('reports');
})();
