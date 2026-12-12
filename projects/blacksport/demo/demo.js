/* Blacksport home page — live prototype: content, screen switching, parallax, season. */
(() => {
  'use strict';

  /* ---------- content (placeholder copy of the original design, in English) ---------- */
  const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';
  const STORIES = [
    { date: '2020-09-09T16:14', title: 'Legend', text: `Short summary. ${LOREM}`, img: 'img/news-1.webp', crop: [0, -3.95, 101.61, 126.96] },
    { date: '2020-09-08T07:03', title: 'Mike or Roy?', text: `Short summary. ${LOREM}`, img: 'img/news-2.webp' },
    { date: '2020-09-05T12:29', title: 'Patrick Mahomes, NFL Kansas City Chiefs', text: 'Meet the world’s new highest-paid athlete — for eight hours now.', img: 'img/news-3.webp', crop: [-41.61, -18.71, 183.23, 137.42] },
    { date: '2020-09-03T22:45', title: 'News headline', text: `Short summary. ${LOREM}`, img: 'img/news-4.webp', crop: [-0.47, 0, 125, 100] },
  ];
  // the design's feed runs the four stories twice, to show that it scrolls sideways
  const NEWS = [...STORIES, ...STORIES];

  const WORK = {
    a: { img: 'img/work-1.webp', crop: [-27.43, 0, 154.64, 100] },
    b: { img: 'img/work-2.webp', crop: [0, -12.61, 100, 124.8] },
    c: { img: 'img/work-3.webp' },
    d: { img: 'img/work-4.webp' },
  };
  const SERVICE = { title: 'Service name', text: `Short description of the service. ${LOREM}` };
  const SERVICES = [
    { ...SERVICE, work: [WORK.a, WORK.b, WORK.c, WORK.d] },
    { ...SERVICE, work: [WORK.d, WORK.c, WORK.b, WORK.a] },
    { ...SERVICE, work: [WORK.b, WORK.a, WORK.d, WORK.c] },
    { ...SERVICE, work: [WORK.a, WORK.b, WORK.c, WORK.d] },
  ];

  const PRICE = '9 876';
  const PRODUCTS = [
    { name: 'Ankle and wrist weights', img: 'img/product-1.webp' },
    { name: 'Teeter Hang Ups EZ-Up gravity boots', img: 'img/product-2.webp', crop: [1.45, 3.07, 97.67, 92.39] },
    { name: 'HMS SK03 leather jump rope', img: 'img/product-3.webp', crop: [1.4, 7.61, 97.21, 84.78] },
    { name: 'PowerPlay 2229 fitness gloves, M, black', img: 'img/product-4.webp', crop: [0.79, 10.87, 98.41, 78.26] },
    { name: 'HMS SC20 spring hand grip', img: 'img/product-5.webp', crop: [8.15, 0.54, 83.7, 98.93] },
  ];

  /* ---------- behaviour tuning ---------- */
  const WHEEL_STEP = 40;      // px of wheel travel that turns one screen
  const WHEEL_IDLE = 160;     // ms of wheel silence that starts a new gesture
  const SWIPE_STEP = 48;      // px of vertical swipe that turns one screen
  const PARALLAX_EASE = 0.08; // share of the remaining distance covered per frame

  const root = document.getElementById('bs');
  const stage = root.querySelector('.stage');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit' });

  /* ---------- render ---------- */
  const fill = (tplId, items, into, paint) => {
    const tpl = document.getElementById(tplId);
    const frag = document.createDocumentFragment();
    items.forEach((item) => {
      const node = tpl.content.firstElementChild.cloneNode(true);
      paint(node, item);
      frag.append(node);
    });
    into.append(frag);
  };
  const setImg = (img, { img: src, crop }) => {
    img.src = src;
    if (crop) ['--cl', '--ct', '--cw', '--ch'].forEach((p, i) => img.style.setProperty(p, `${crop[i]}%`));
  };

  fill('tpl-news', NEWS, root.querySelector('.news__row'), (node, s) => {
    const when = new Date(s.date);
    const time = node.querySelector('time');
    time.dateTime = s.date;
    time.textContent = `${dateFmt.format(when)} • ${timeFmt.format(when)}`;
    setImg(node.querySelector('img'), s);
    node.querySelector('.card-news__title').textContent = s.title;
    node.querySelector('.card-news__text').textContent = s.text;
  });
  fill('tpl-service', SERVICES, root.querySelector('.services__list'), (node, s) => {
    node.querySelector('.svc__title').textContent = s.title;
    node.querySelector('.svc__text').textContent = s.text;
    const row = node.querySelector('.svc__examples-row');
    s.work.forEach((w) => {
      const box = document.createElement('div');
      box.className = 'crop';
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      setImg(img, w);
      box.append(img);
      row.append(box);
    });
  });
  fill('tpl-product', PRODUCTS, root.querySelector('.products__row'), (node, p) => {
    setImg(node.querySelector('img'), p);
    node.querySelector('.card-product__name').textContent = p.name;
    node.querySelector('.card-product__price b').textContent = PRICE;
  });

  /* ---------- fit the artboard to the window ---------- */
  const cssNumber = (name) => parseFloat(getComputedStyle(root).getPropertyValue(name));
  const cssTime = (name) => {
    const v = getComputedStyle(root).getPropertyValue(name).trim();
    return v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000;
  };
  const fit = () => {
    const dw = cssNumber('--dw');
    const dh = cssNumber('--dh');
    const vw = stage.clientWidth;
    const vh = stage.clientHeight;
    const k = Math.min(vw / dw, vh / dh);
    root.style.setProperty('--k', k);
    root.style.setProperty('--bleed', (vw / k - dw) / 2);
    root.style.setProperty('--ext', (vh / k - dh) / 2);
  };
  new ResizeObserver(fit).observe(stage);
  fit();

  /* ---------- screens ---------- */
  const last = Number(root.dataset.screens) - 1;
  let screen = 0;
  let lockedUntil = 0;

  const show = (n) => {
    root.dataset.screen = String(n);
    root.dataset.phase = n === 0 ? 'hero' : 'page';
  };
  const go = (n) => {
    const next = Math.max(0, Math.min(last, n));
    if (next === screen || root.dataset.phase === 'load') return;
    screen = next;
    show(screen);
    lockedUntil = performance.now() + cssTime('--t');
  };
  const step = (dir) => { if (performance.now() >= lockedUntil) go(screen + dir); };

  // a scroller keeps the gesture while it can still move that way
  const scrollerTakes = (target, dx, dy) => {
    const box = target.closest('[data-scroll]');
    if (!box) return false;
    if (box.dataset.scroll === 'x') return Math.abs(dx) > Math.abs(dy);
    if (dy > 0) return box.scrollTop + box.clientHeight < box.scrollHeight - 1;
    if (dy < 0) return box.scrollTop > 0;
    return false;
  };

  let wheelSum = 0;
  let wheelAt = 0;
  stage.addEventListener('wheel', (e) => {
    if (root.dataset.menu === 'open') { e.preventDefault(); return; }
    if (scrollerTakes(e.target, e.deltaX, e.deltaY)) return;
    const now = performance.now();
    // past the first or last screen the wheel goes back to the page around an embedded prototype
    const dir = Math.sign(e.deltaY);
    const atEdge = (dir < 0 && screen === 0) || (dir > 0 && screen === last);
    if (atEdge && Math.abs(e.deltaY) > Math.abs(e.deltaX) && now >= lockedUntil) return;
    e.preventDefault();
    if (now - wheelAt > WHEEL_IDLE) wheelSum = 0;
    wheelAt = now;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    wheelSum += e.deltaY;
    if (Math.abs(wheelSum) >= WHEEL_STEP) {
      step(Math.sign(wheelSum));
      wheelSum = 0;
    }
  }, { passive: false });

  let touch = null;
  stage.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touch = { x: t.clientX, y: t.clientY, target: e.target };
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!touch || root.dataset.menu === 'open') { touch = null; return; }
    const t = e.changedTouches[0];
    const dx = touch.x - t.clientX;
    const dy = touch.y - t.clientY;
    const from = touch.target;
    touch = null;
    if (Math.abs(dy) < SWIPE_STEP || Math.abs(dy) < Math.abs(dx)) return;
    if (scrollerTakes(from, 0, dy)) return;
    step(Math.sign(dy));
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { setMenu(false); return; }
    if (root.dataset.menu === 'open' || e.target.closest('[data-scroll], input, textarea')) return;
    const keys = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 };
    if (e.key in keys) { e.preventDefault(); step(keys[e.key]); }
    else if (e.key === 'Home') { e.preventDefault(); go(0); }
    else if (e.key === 'End') { e.preventDefault(); go(last); }
  });

  /* ---------- clicks: screen links, menu, season, work examples ---------- */
  const setMenu = (open) => {
    root.dataset.menu = open ? 'open' : 'closed';
    root.querySelector('.nav-toggle').setAttribute('aria-expanded', String(open));
  };
  const setSeason = (season) => {
    root.dataset.season = season;
    root.querySelectorAll('.season [data-season]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.season === season)));
  };

  root.addEventListener('click', (e) => {
    const toggle = e.target.closest('.nav-toggle');
    if (toggle) { setMenu(root.dataset.menu !== 'open'); return; }

    const season = e.target.closest('.season [data-season]');
    if (season) { setSeason(season.dataset.season); return; }

    const tab = e.target.closest('.svc__tab');
    if (tab) {
      const card = tab.closest('.svc');
      const open = !card.classList.contains('is-open');
      card.classList.toggle('is-open', open);
      tab.setAttribute('aria-expanded', String(open));
      return;
    }

    const link = e.target.closest('[data-go]');
    if (link) {
      e.preventDefault();
      const to = link.dataset.go;
      setMenu(false);
      go(/^[+-]/.test(to) ? screen + Number(to) : Number(to));
      return;
    }

    // everything else in the mock store is a placeholder link
    if (e.target.closest('a[href^="#"]')) e.preventDefault();
    if (root.dataset.menu === 'open' && !e.target.closest('.menu, .menu-links, .nav-menu')) setMenu(false);
  });

  // on a pointer device the work examples open on hover, as in the design
  root.querySelectorAll('.svc').forEach((card) => {
    const tab = card.querySelector('.svc__tab');
    const toggle = (open) => () => {
      card.classList.toggle('is-open', open);
      tab.setAttribute('aria-expanded', String(open));
    };
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') toggle(true)(); });
    card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') toggle(false)(); });
  });

  /* ---------- mouse parallax on the hero ---------- */
  const aim = { x: 0, y: 0 };
  const now = { x: 0, y: 0 };
  let frame = 0;
  const tick = () => {
    const live = root.dataset.phase === 'hero' && !reduceMotion.matches;
    const tx = live ? aim.x : 0;
    const ty = live ? aim.y : 0;
    now.x += (tx - now.x) * PARALLAX_EASE;
    now.y += (ty - now.y) * PARALLAX_EASE;
    root.style.setProperty('--mx', now.x.toFixed(4));
    root.style.setProperty('--my', now.y.toFixed(4));
    const settled = Math.abs(tx - now.x) < 0.001 && Math.abs(ty - now.y) < 0.001;
    frame = settled ? 0 : requestAnimationFrame(tick);
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = stage.getBoundingClientRect();
    aim.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    aim.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    wake();
  });
  stage.addEventListener('pointerleave', () => { aim.x = 0; aim.y = 0; wake(); });
  new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ['data-phase'] });

  /* ---------- start: season from the address, then the loading frame plays into the hero ---------- */
  const asked = new URLSearchParams(location.search).get('season');
  setSeason(['summer', 'winter'].includes(asked) ? asked : root.dataset.season);

  const loaded = (img) => (img.complete ? Promise.resolve() : new Promise((done) => {
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }));
  Promise.all([...root.querySelectorAll(`.hero--${root.dataset.season} img`)].map(loaded))
    .then(() => {
      root.classList.add('is-ready');
      if (reduceMotion.matches) { show(0); return; }
      // two frames so the loading frame is painted before the intro transition starts
      requestAnimationFrame(() => requestAnimationFrame(() => {
        root.classList.add('is-intro');
        show(0);
        setTimeout(() => root.classList.remove('is-intro'), cssTime('--t-intro'));
      }));
    });
})();
