// schedule.js — розклад сеансів по днях
(async () => {
  await App.ready;
  const { api, esc, money, pad, dstr, DAYS, posterHtml, hours } = App;
  const daysBox = document.getElementById('days');
  const list = document.getElementById('list');

  // 7 днів, починаючи із сьогодні
  const days = [];
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() + i); days.push(d); }
  const label = (d, i) => i === 0 ? 'Сьогодні' : i === 1 ? 'Завтра' : `${DAYS[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;

  daysBox.innerHTML = days.map((d, i) => `<button class="tab ${i === 0 ? 'active' : ''}" data-d="${dstr(d)}">${label(d, i)}</button>`).join('');
  daysBox.querySelectorAll('.tab').forEach(b => b.onclick = () => {
    daysBox.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));
    load(b.dataset.d);
  });

  async function load(date) {
    list.innerHTML = '<div class="empty">Завантаження…</div>';
    let rows;
    try { rows = await api('GET', '/api/screenings?date=' + date); }
    catch (e) { list.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
    if (!rows.length) { list.innerHTML = '<div class="card empty">На цей день сеансів немає</div>'; return; }

    // Групуємо сеанси за фільмом
    const byMovie = new Map();
    rows.forEach(r => { if (!byMovie.has(r.movie_id)) byMovie.set(r.movie_id, []); byMovie.get(r.movie_id).push(r); });

    const now = new Date();
    const nowStr = `${dstr(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    list.innerHTML = [...byMovie.values()].map(g => {
      const f = g[0];
      const chips = g.map(s => {
        const free = s.capacity - s.taken;
        const past = s.starts_at < nowStr;
        const off = past || free <= 0;
        const note = past ? 'минув' : free <= 0 ? 'місць немає' : `${s.hall.split(' (')[0]} · ${money(s.price)}`;
        return `<button class="time-chip" data-id="${s.id}" ${off ? 'disabled' : ''}>
          <b>${s.starts_at.slice(11)}</b><small>${esc(note)}</small></button>`;
      }).join('');
      return `<div class="card session-row">
        ${posterHtml(f)}
        <div class="info">
          <h3>${esc(f.title)}</h3>
          <div class="pill-row"><span class="badge">${esc(f.genre)}</span><span class="badge">${Icon('timer')} ${hours(f.duration_min)}</span></div>
          <div class="times">${chips}</div>
        </div></div>`;
    }).join('');

    list.querySelectorAll('.time-chip').forEach(b => b.onclick = () => { location.href = '/hall.html?id=' + b.dataset.id; });
  }

  load(dstr(days[0]));
})();
