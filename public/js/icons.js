// icons.js — усі значки сайту у форматі SVG. Підключається перед app.js.
// У JS: Icon('film'), у HTML: <i data-icon="film"></i>
const Icon = (() => {
  const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="1" fill="currentColor"/>`;
  const PATHS = {
    // інтерфейс
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M4 12.5 9.5 18 20 6"/>',
    left: '<path d="m15 5-7 7 7 7"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    'arrow-left': '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    'arrow-right': '<path d="M4 12h16M14 6l6 6-6 6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.3c2.4.7 4 2.6 4 5.7"/>',
    ticket: '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4Z"/><path d="M15 6v2M15 11v2M15 16v2"/>',
    settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>',
    logout: '<path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4"/>',
    pin: '<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2Z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4ZM10 21h4"/>',
    party: '<path d="M3 21 8 9l7 7ZM13 8c0-2 1-3 3-3M16 11c2 0 3-1 5 0M11 3v2M20 3l-1 1M20 17h1"/>',
    chart: '<path d="M4 4v16h16M9 16v-5M13 16V8M17 16v-3"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4M7 12h10"/>',
    inbox: '<path d="M3 13 6 5h12l3 8v6H3Z"/><path d="M3 13h5l1.5 3h5l1.5-3h5"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
    // переваги кінотеатру
    popcorn: '<path d="m5 9 2 12h10l2-12ZM9.5 9l.5 12M14.5 9 14 21M6 9a3 3 0 0 1 2-5 3 3 0 0 1 5-1 3 3 0 0 1 4 2 2.5 2.5 0 0 1 1 4"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
    sofa: '<path d="M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M5 14v-1a2 2 0 0 0-3 0v5h20v-5a2 2 0 0 0-3 0v1ZM5 18v2M19 18v2"/>',
    child: `<circle cx="12" cy="12" r="9"/>${dot(9, 11)}${dot(15, 11)}<path d="M9 15.5c1.8 1.5 4.2 1.5 6 0M12 3c-1 2 0 3.500 2 3"/>`,
    cap: '<path d="m2 9 10-5 10 5-10 5ZM6 11v5c3 3 9 3 12 0v-5M22 9v6"/>',
    parking: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
    gamepad: `<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M6 12.5h4M8 10.5v4"/>${dot(15, 11)}${dot(18, 14)}`,
    cup: '<path d="m6 8 1.5 13h9L18 8M4 8h16M12 8l2-6h4"/>',
    // значки фільмів
    leaf: '<path d="M5 19C4 9 10 4 20 4c0 10-5 16-15 15ZM4 21l10-11"/>',
    ring: '<circle cx="12" cy="15" r="6"/><path d="m12 9-3-4 1.500-2h3L15 5Z"/>',
    orb: '<circle cx="12" cy="10" r="7"/><path d="M7 21h10l-2-4.500H9ZM9 8a3.500 3.500 0 0 1 3-2"/>',
    heart: '<path d="M12 20S3 14.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 14.500 12 20 12 20Z"/>',
    atom: `${dot(12, 12)}<ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>`,
    spider: '<circle cx="12" cy="14" r="4"/><circle cx="12" cy="8" r="2"/><path d="M8.500 12 5 10V5M8 14H3M8.500 16 5 18v3M15.500 12 19 10V5M16 14h5M15.500 16l3.500 2v3"/>',
    house: '<path d="m3 11 9-8 9 8M5 10v11h14V10M10 21v-6h4v6"/>',
    ship: '<path d="M3 15h18l-3 5H6ZM7 15v-4h10v4M10 11V6M14 11V6M2 22c3-1 5 1 8 0s5 1 8 0l4-.500"/>',
    ogre: `<circle cx="12" cy="13" r="7"/><path d="M6 9 2 6l1 5M18 9l4-3-1 5M9 16c2 1.500 4 1.500 6 0"/>${dot(9.5, 12)}${dot(14.5, 12)}`,
    bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6Z"/>',
    bird: '<path d="M2 9c5-3 8-1 10 3 2-4 5-6 10-3-4 0-6 2-7 6l-1 5h-4l-1-5C8 11 6 9 2 9Z"/>',
    wave: '<path d="M2 8c3-3 4 3 7 0s4 3 7 0 4 1 6 0M2 14c3-3 4 3 7 0s4 3 7 0 4 1 6 0M2 20c3-3 4 3 7 0s4 3 7 0 4 1 6 0"/>',
    swords: '<path d="M4 4h3l12 12M20 4h-3L5 16M3 18l3 3M6 15l3 3M21 18l-3 3M18 15l-3 3"/>',
    orbit: '<circle cx="12" cy="12" r="5"/><path d="M7.500 10C3 12 1 14.500 2 16c1.500 2 8 .500 13-2.500s8-7 6-8.500c-1-.800-3-.500-5 .200"/>',
  };
  // Значки, які адміністратор може призначити фільму (ключ зберігається в колонці movies.emoji, до 8 символів)
  const MOVIE = {
    film: 'Кіноплівка', moon: 'Місяць', leaf: 'Листок', ring: 'Каблучка', orb: 'Магічна куля', heart: 'Серце',
    atom: 'Атом', spider: 'Павук', house: 'Дім', ship: 'Корабель', ogre: 'Велетень', bolt: 'Блискавка',
    bird: 'Птах', wave: 'Хвилі', swords: 'Мечі', orbit: 'Планета',
  };

  const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name] || PATHS.film}</svg>`;
  icon.MOVIE = MOVIE;
  icon.movie = key => icon(key in MOVIE ? key : 'film');   // невідоме значення (напр. зі старої бази) → кіноплівка
  icon.hydrate = (root = document) => root.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });
  icon.hydrate();
  return icon;
})();
