// soon.js — фільми, які скоро вийдуть
(async () => {
  await App.ready;
  const { api, esc, niceDate, daysLeft, posterHtml, hours, openMovie } = App;
  const list = document.getElementById('list');

  let movies = [];
  try { movies = await api('GET', '/api/movies'); }
  catch (e) { list.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }

  movies = movies.filter(m => m.status === 'soon').sort((a, b) => a.release_date.localeCompare(b.release_date));
  if (!movies.length) { list.innerHTML = '<div class="card empty">Нових прем\'єр поки не заплановано</div>'; return; }

  list.innerHTML = movies.map(m => `
    <article class="card movie-card" data-id="${m.id}">
      ${posterHtml(m)}
      <span class="badge soon" style="align-self:flex-start">Прем'єра ${niceDate(m.release_date)}</span>
      <h3>${esc(m.title)}</h3>
      <div class="meta"><span>${esc(m.genre)}</span><span>·</span><span>${Icon('timer')} ${hours(m.duration_min)}</span></div>
      <div class="muted">Через ${Math.max(0, daysLeft(m.release_date))} дн.</div>
    </article>`).join('');

  list.onclick = e => {
    const c = e.target.closest('.movie-card');
    if (c) openMovie(movies.find(m => m.id === Number(c.dataset.id)));
  };
})();
