// rental.js — каталог "Напрокат" з фільтрами (країна, жанр, вік, тривалість, ціна)
(async () => {
  await App.ready;
  const { api, esc, money, posterHtml, hours, openMovie } = App;
  const list = document.getElementById('list');

  let movies = [];
  try { movies = await api('GET', '/api/movies'); }
  catch (e) { list.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
  movies = movies.filter(m => m.status === 'showing');

  // Перемішуємо картки, щоб порядок був різний
  for (let i = movies.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [movies[i], movies[j]] = [movies[j], movies[i]];
  }

  // ---------- Фільтри ----------
  const countries = [...new Set(movies.map(m => m.country))].sort();
  const ages = [...new Set(movies.map(m => m.age))].sort((a, b) => parseInt(a) - parseInt(b));
  const genres = [...new Set(movies.map(m => m.genre))].sort();
  const durMax = Math.max(...movies.map(m => m.duration_min), 1);
  const priceMax = Math.max(...movies.map(m => m.rental_price), 1);
  const f = { countries: new Set(), genres: new Set(), ages: new Set(), dur: durMax, price: priceMax };

  const panel = document.getElementById('fPanel');
  const durRange = document.getElementById('durRange');
  const priceRange = document.getElementById('priceRange');
  const checks = (arr, name) => arr.map(v => `<label class="check"><input type="checkbox" data-${name}="${esc(v)}"> ${esc(v)}</label>`).join('');
  document.getElementById('fCountries').innerHTML = checks(countries, 'country');
  document.getElementById('fGenres').innerHTML = checks(genres, 'genre');
  document.getElementById('fAges').innerHTML = checks(ages, 'age');
  durRange.min = Math.min(...movies.map(m => m.duration_min), durMax); durRange.max = durMax; durRange.value = durMax;
  priceRange.min = Math.min(...movies.map(m => m.rental_price), priceMax); priceRange.max = priceMax; priceRange.value = priceMax;
  priceRange.step = 50;

  document.getElementById('fBtn').onclick = () => panel.classList.toggle('open');
  panel.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.country !== undefined) t.checked ? f.countries.add(t.dataset.country) : f.countries.delete(t.dataset.country);
    if (t.dataset.age !== undefined) t.checked ? f.ages.add(t.dataset.age) : f.ages.delete(t.dataset.age);
    if (t.dataset.genre !== undefined) t.checked ? f.genres.add(t.dataset.genre) : f.genres.delete(t.dataset.genre);
    render();
  });
  durRange.oninput = () => { f.dur = Number(durRange.value); render(); };
  priceRange.oninput = () => { f.price = Number(priceRange.value); render(); };
  document.getElementById('fReset').onclick = reset;

  function reset() {
    f.countries.clear(); f.genres.clear(); f.ages.clear(); f.dur = durMax; f.price = priceMax;
    panel.querySelectorAll('input[type=checkbox]').forEach(c => c.checked = false);
    durRange.value = durMax; priceRange.value = priceMax;
    render();
  }

  // ---------- Показ карток ----------
  function render() {
    document.getElementById('durVal').textContent = f.dur + ' хв';
    document.getElementById('priceVal').textContent = money(f.price);

    const active = f.countries.size + f.genres.size + f.ages.size + (f.dur < durMax ? 1 : 0) + (f.price < priceMax ? 1 : 0);
    document.getElementById('fCount').textContent = active ? `(${active})` : '';
    document.getElementById('fReset').classList.toggle('hidden', !active);  // "Скинути" видно лише коли є фільтри

    const shown = movies.filter(m =>
      (!f.countries.size || f.countries.has(m.country)) &&
      (!f.ages.size || f.ages.has(m.age)) &&
      (!f.genres.size || f.genres.has(m.genre)) &&
      m.duration_min <= f.dur && m.rental_price <= f.price);
    document.getElementById('fFound').textContent = `Знайдено: ${shown.length}`;

    list.innerHTML = shown.length ? shown.map(m => `
      <article class="card movie-card" data-id="${m.id}">
        ${posterHtml(m)}
        <h3>${esc(m.title)}</h3>
        <div class="meta"><span class="badge">${esc(m.genre)}</span><span class="badge">${esc(m.age)}</span><span>${Icon('timer')} ${hours(m.duration_min)}</span></div>
        <div class="meta">${esc(m.country)}</div>
        <div class="price">${money(m.rental_price)}</div>
      </article>`).join('')
      : '<div class="card empty" style="grid-column:1/-1">Нічого не знайдено. Спробуйте змінити фільтри.</div>';
  }

  list.onclick = e => {
    const c = e.target.closest('.movie-card');
    if (c) openMovie(movies.find(m => m.id === Number(c.dataset.id)));
  };
  render();
})();
