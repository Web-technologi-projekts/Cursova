// hall.js — схема залу, вибір місць, бронювання і купівля (вікно оплати)
(async () => {
  await App.ready;
  const { api, esc, money, toast, modal, state, niceDate } = App;
  const root = document.getElementById('hallPage');
  const id = new URLSearchParams(location.search).get('id');
  const MAX = 6;
  const selected = new Set();   // вибрані місця у вигляді "ряд-місце"
  let sc = null;

  async function load() {
    try { sc = await api('GET', '/api/screenings/' + id); }
    catch (e) {
      root.innerHTML = `<div class="card empty">${esc(e.message)}<br><br><a class="btn small" href="/schedule.html">${Icon('arrow-left')} До розкладу</a></div>`;
      return;
    }
    const taken = new Set(sc.taken.map(t => t.row + '-' + t.seat));
    selected.forEach(k => { if (taken.has(k)) selected.delete(k); });  // місце хтось встиг зайняти
    draw(taken);
  }

  function draw(taken) {
    let rows = '';
    for (let r = 1; r <= sc.rows_count; r++) {
      let seats = '';
      for (let c = 1; c <= sc.seats_per_row; c++) {
        const k = r + '-' + c;
        const cls = taken.has(k) ? 'taken' : selected.has(k) ? 'sel' : '';
        seats += `<button class="seat ${cls}" data-k="${k}" title="Ряд ${r}, місце ${c}" ${taken.has(k) || sc.started ? 'disabled' : ''}>${c}</button>`;
      }
      rows += `<div class="hall-row"><span class="row-label">${r}</span>${seats}</div>`;
    }
    root.innerHTML = `
      <a href="/schedule.html" class="muted">${Icon('arrow-left')} До розкладу</a>
      <div class="card hall-card" style="margin-top:.8rem">
        <h1 style="margin-bottom:.3rem">${Icon.movie(sc.emoji)} ${esc(sc.title)}</h1>
        <p class="muted" style="margin-top:0">${niceDate(sc.starts_at)}, ${sc.starts_at.slice(11)} · ${esc(sc.hall)} · квиток <b class="price">${money(sc.price)}</b></p>
        <div class="screen"></div><div class="screen-label">ЕКРАН</div>
        <div class="hall">${rows}</div>
        <div class="legend"><span><i></i>вільно</span><span><i class="s"></i>ваш вибір</span><span><i class="t"></i>зайнято</span></div>
        ${sc.started ? '<p class="center muted">Цей сеанс уже розпочався — бронювання закрито.</p>' : ''}
        <div class="summary">
          <div><div id="selText" class="muted"></div><div style="font-size:1.3rem;font-weight:800" id="selTotal"></div></div>
          <div style="display:flex;gap:.6rem;flex-wrap:wrap">
            <button class="btn ghost" id="bookBtn">Забронювати</button>
            <button class="btn" id="buyBtn">Купити</button>
          </div>
        </div>
      </div>`;

    root.querySelector('.hall').onclick = e => {
      const b = e.target.closest('.seat');
      if (!b || b.disabled) return;
      const k = b.dataset.k;
      if (selected.has(k)) selected.delete(k);
      else if (selected.size >= MAX) return toast(`Не більше ${MAX} місць за раз`, 'err');
      else selected.add(k);
      b.classList.toggle('sel');
      refresh();
    };
    root.querySelector('#bookBtn').onclick = book;
    root.querySelector('#buyBtn').onclick = buy;
    refresh();
  }

  const seatList = () => [...selected].map(k => { const [row, seat] = k.split('-').map(Number); return { row, seat }; })
    .sort((a, b) => a.row - b.row || a.seat - b.seat);

  function refresh() {
    const list = seatList();
    root.querySelector('#selText').textContent = list.length
      ? list.map(s => `Ряд ${s.row}, місце ${s.seat}`).join(' · ') : 'Оберіть місця на схемі';
    root.querySelector('#selTotal').textContent = list.length ? money(list.length * sc.price) : '';
    const off = !list.length || sc.started;
    root.querySelector('#bookBtn').disabled = off;
    root.querySelector('#buyBtn').disabled = off;
  }

  async function ensureLogin() { return state.user ? true : App.requireLogin(); }

  async function book() {
    if (!(await ensureLogin())) return;
    try {
      await api('POST', '/api/bookings', { screening_id: sc.id, seats: seatList(), pay: false });
      selected.clear();
      toast('Місця заброньовано! Оплатити можна у «Мої квитки».');
    } catch (e) { toast(e.message, 'err'); }
    load();
  }

  async function buy() {
    if (!(await ensureLogin())) return;
    const list = seatList();
    App.openPay({
      title: `${sc.title} · ${niceDate(sc.starts_at)}, ${sc.starts_at.slice(11)} · ${sc.hall}`,
      lines: list.map(s => `Ряд ${s.row}, місце ${s.seat} — ${money(sc.price)}`),
      total: list.length * sc.price,
      onPay: async () => {
        try { await api('POST', '/api/bookings', { screening_id: sc.id, seats: list, pay: true }); selected.clear(); }
        finally { load(); }   // оновити схему залу в будь-якому разі
      },
    });
  }

  load();
})();
