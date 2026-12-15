// index.js — головна: афіша, що перемикається сама, і карусель з іконками
(async () => {
  await App.ready;
  const { api, esc, niceDate } = App;
  const hero = document.getElementById('hero');

  // ---------- Афіша ----------
  let movies = [];
  try { movies = await api('GET', '/api/movies'); } catch (e) { /* покажемо порожню афішу */ }
  const soon = movies.filter(m => m.status === 'soon').sort((a, b) => a.release_date.localeCompare(b.release_date));
  const showing = movies.filter(m => m.status === 'showing');

  // Чергуємо: "скоро" — "зараз у кіно" — "скоро" ...
  const slides = [];
  for (let i = 0; i < 4; i++) {
    if (soon[i]) slides.push(soon[i]);
    if (showing[i]) slides.push(showing[i]);
  }

  if (!slides.length) {
    hero.innerHTML = '<div class="empty">Афіша поки порожня</div>';
  } else {
    hero.innerHTML = slides.map(m => {
      const isSoon = m.status === 'soon';
      const short = m.description.length > 130 ? m.description.slice(0, 130) + '…' : m.description;
      return `<div class="slide" style="--h:${m.hue}"><div class="inner">
        ${m.image ? `<img class="slide-img" src="${esc(m.image)}" alt="${esc(m.title)}">` : `<div class="emoji">${Icon.movie(m.emoji)}</div>`}
        <div class="text">
          <span class="badge ${isSoon ? 'soon' : ''}">${isSoon ? 'СКОРО · ' + niceDate(m.release_date) : 'Зараз у кіно'}</span>
          <h2>${esc(m.title)}</h2>
          <p>${esc(short)}</p>
          <a class="btn" href="${isSoon ? '/soon.html' : '/schedule.html'}">${isSoon ? 'Детальніше' : 'Квитки на сеанс'}</a>
        </div></div></div>`;
    }).join('') + `
      <button class="hero-btn prev" aria-label="Назад">${Icon('left')}</button>
      <button class="hero-btn next" aria-label="Вперед">${Icon('right')}</button>
      <div class="dots">${slides.map(() => '<button aria-label="Слайд"></button>').join('')}</div>`;

    const els = hero.querySelectorAll('.slide');
    const dots = hero.querySelectorAll('.dots button');
    let cur = 0, timer;
    const show = i => {
      cur = (i + slides.length) % slides.length;
      els.forEach((el, k) => el.classList.toggle('active', k === cur));
      dots.forEach((d, k) => d.classList.toggle('on', k === cur));
    };
    const start = () => { clearInterval(timer); timer = setInterval(() => show(cur + 1), 5000); };
    hero.querySelector('.prev').onclick = () => { show(cur - 1); start(); };
    hero.querySelector('.next').onclick = () => { show(cur + 1); start(); };
    dots.forEach((d, k) => d.onclick = () => { show(k); start(); });
    hero.onmouseenter = () => clearInterval(timer);   // курсор на афіші — зупиняємо
    hero.onmouseleave = start;
    show(0); start();
  }

  // ---------- Карусель з іконками ----------
  const features = [
    ['popcorn', 'Попкорн-бар', 'Свіжий щодня'],
    ['headphones', 'Dolby Atmos', 'Об\'ємний звук'],
    ['sofa', 'VIP-зал', 'М\'які крісла'],
    ['child', 'Дитячі сеанси', 'Вранці у вихідні'],
    ['cap', 'Знижки', 'Для студентів'],
    ['parking', 'Паркінг', 'Безкоштовно 3 год'],
    ['gamepad', 'Ігрова зона', 'Поки чекаєте'],
    ['cup', 'Кафе', 'Напої та десерти'],
  ];
  const card = f => `<div class="feature"><div class="ic">${Icon(f[0])}</div><b>${f[1]}</b><span>${f[2]}</span></div>`;
  // Список двічі, щоб стрічка йшла по колу без розриву
  document.getElementById('marquee').innerHTML = features.concat(features).map(card).join('');
})();
