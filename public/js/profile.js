// profile.js — "Мої квитки": історія замовлень, оплата і скасування
(async () => {
  await App.ready;
  const { api, esc, money, toast, state, niceDate, posterHtml, confirmBox } = App;
  const root = document.getElementById('profile');

  if (!state.user) {
    const ok = await App.requireLogin();
    if (!ok) { location.href = '/index.html'; return; }
  }

  const STATUS = {
    booked: ['Заброньовано', 'warn'],
    paid: ['Оплачено', 'ok'],
    cancelled: ['Скасовано', 'bad'],
  };

  async function load() {
    let items;
    try { items = await api('GET', '/api/bookings'); }
    catch (e) { root.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }

    const u = state.user;
    root.innerHTML = `
      <h1>Мої квитки</h1>
      <p class="lead">${esc(u.name)} · ${esc(u.email)}</p>
      <div id="items">${items.length ? items.map(card).join('')
        : `<div class="card empty">Замовлень ще немає. <a href="/schedule.html">Обрати сеанс ${Icon('arrow-right')}</a></div>`}</div>`;

    root.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => {
      const it = items.find(x => x.id === Number(b.dataset.pay));
      App.openPay({
        title: `${it.title} · ${niceDate(it.starts_at)}, ${it.starts_at.slice(11)} · ${it.hall}`,
        lines: it.seats.split(', ').map(s => `${s} — ${money(it.price)}`),
        total: it.total,
        onPay: async () => { await api('POST', `/api/bookings/${it.id}/pay`); load(); },
      });
    });
    root.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => {
      const it = items.find(x => x.id === Number(b.dataset.cancel));
      confirmBox(`Скасувати замовлення на «${it.title}»? Місця звільняться.`, 'Скасувати замовлення', () => act(it.id, 'cancel', 'Замовлення скасовано'));
    });
  }

  function card(it) {
    const [label, cls] = STATUS[it.status];
    const canChange = it.status !== 'cancelled' && !it.started;
    return `<div class="card ticket">
      ${posterHtml(it, '')}
      <div class="info">
        <h3 style="margin-bottom:.2rem">${esc(it.title)}</h3>
        <div class="muted">${niceDate(it.starts_at)}, ${it.starts_at.slice(11)} · ${esc(it.hall)}</div>
        <div class="muted">Місця: ${esc(it.seats || '—')}</div>
        <div style="margin-top:.4rem"><span class="badge ${cls}">${label}</span>
          ${it.started ? '<span class="badge">Сеанс минув</span>' : ''}
          <b class="price" style="margin-left:.4rem">${money(it.total)}</b></div>
      </div>
      <div class="actions">
        ${it.status === 'booked' && !it.started ? `<button class="btn small" data-pay="${it.id}">Оплатити</button>` : ''}
        ${canChange ? `<button class="btn small ghost" data-cancel="${it.id}">Скасувати</button>` : ''}
      </div></div>`;
  }

  async function act(id, what, msg) {
    try { await api('POST', `/api/bookings/${id}/${what}`); toast(msg); }
    catch (e) { toast(e.message, 'err'); }
    load();
  }

  load();
})();
