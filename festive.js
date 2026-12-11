// ============================================================
// Новорічний настрій (до 15.01.2027 включно; 16.01 вимикається сам — файл можна прибрати)
// Сніжок (на сторінці й густіший — у темній шапці сайту), шапка на «Реєстр», сніговий край, Дід Мороз і Снігурочка у вільному місці шапки (натиск — велика картинка й привітання).
// Кнопка «❄» біля «⟳ Оновити» вмикає / вимикає сніг, Діда Мороза й Снігурочку (запам’ятовується на цьому пристрої).
// ============================================================
(function () {
  var END = new Date('2027-01-16T00:00:00+02:00');
  if (new Date() >= END) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY = 'festive_snow_off';
  function off() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function setOff(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* ок */ } }

  var css = [
    '.fx-snowcanvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:30}',
    '.brand-box{position:relative}',
    '.fx-hat{position:absolute;left:-14px;top:-17px;width:30px;height:26px;transform:rotate(-18deg);pointer-events:none;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25))}',
    '.topbar::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:8px;pointer-events:none;z-index:2;',
    'background:radial-gradient(circle at 10px -2px,#fff 7px,transparent 7.5px) 0 0/26px 8px repeat-x,radial-gradient(circle at 4px -3px,#f4f8fb 6px,transparent 6.5px) 13px 0/26px 8px repeat-x;opacity:.95}',
    '.fx-snowbtn{font:inherit;font-size:.75rem;background:none;border:0;padding:.1rem 0;color:inherit;opacity:.75;cursor:pointer;white-space:nowrap}',
    '.fx-snowbtn:hover,.fx-snowbtn:focus-visible{opacity:1;text-decoration:underline}',
    '.fx-reload-row{display:flex;gap:.6rem;align-items:center}',
    '.fx-topsnow{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}',
    '.fx-grandpa{position:absolute;top:1px;width:56px;height:76px;z-index:3;cursor:pointer;background:none;border:0;padding:0;display:flex;align-items:flex-end;gap:2px;filter:drop-shadow(0 0 5px rgba(255,255,255,.45)) drop-shadow(0 2px 3px rgba(0,0,0,.35));transition:transform .2s}',
    '.fx-grandpa[hidden]{display:none}',
    '.fx-duo{width:56px;height:76px;object-fit:contain;transform-origin:50% 100%;animation:fx-sway 5s ease-in-out infinite}',
    '.fx-tw{animation:fx-twinkle 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}',
    '.fx-tw.b{animation-delay:.55s}.fx-tw.c{animation-delay:1.1s}',
    '@keyframes fx-twinkle{0%,100%{opacity:.15;transform:scale(.6)}50%{opacity:1;transform:scale(1.15)}}',
    '.fx-glow{animation:fx-glow .5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center}',
    '@keyframes fx-glow{from{opacity:.75;transform:scale(.85)}to{opacity:1;transform:scale(1.15)}}',
    '.fx-grandpa:hover{transform:translateY(-2px) scale(1.06)}',
    '.fx-grandpa:focus-visible{outline:2px solid #ffd54a;outline-offset:2px;border-radius:6px}',
    '@keyframes fx-sway{0%,100%{rotate:-1.5deg}50%{rotate:1.5deg}}',
    '@media (prefers-reduced-motion:reduce){.fx-duo,.fx-tw,.fx-glow{animation:none}}',
    '.fx-bubble{position:fixed;z-index:60;background:#fff;color:#1d2a35;border:1px solid #d7e0e7;border-radius:12px;padding:.6rem .8rem;font-size:.9rem;box-shadow:0 8px 24px rgba(0,0,0,.22);width:250px;text-align:center}',
    '.fx-bubble img{display:block;width:100%;height:auto;margin:0 auto .4rem;max-height:46vh;object-fit:contain}',
    '.fx-bubble::before{content:"";position:absolute;left:var(--fx-arrow,50%);top:-7px;margin-left:-7px;border:7px solid transparent;border-bottom-color:#fff;border-top:0}',
    '@media print{.fx-snowcanvas,.fx-topsnow,.fx-grandpa,.fx-bubble,.fx-hat{display:none!important}.topbar::after{display:none}}'
  ].join('');

  // Шапка: червона з білим хутром і помпоном (власний малюнок)
  var HAT = '<svg class="fx-hat" viewBox="0 0 60 52" aria-hidden="true">' +
    '<path d="M6 40 C10 18 26 4 44 6 C52 7 56 14 55 22 C50 16 44 15 40 20 C36 26 36 34 38 40 Z" fill="#d62f2f"/>' +
    '<path d="M44 6 C52 7 56 14 55 22 C52 18 48 16 44 17 Z" fill="#b51f24"/>' +
    '<rect x="2" y="36" width="42" height="11" rx="5.5" fill="#fff"/>' +
    '<circle cx="55" cy="25" r="5.5" fill="#fff"/></svg>';

  // Дід Мороз і Снігурочка — ілюстрація, яку Денис згенерував у Gemini (img/festive-duo-*.webp, прозорий фон)
  var DUO_SMALL = 'img/festive-duo-small.webp', DUO_BIG = 'img/festive-duo-big.webp';

  var WISHES = ['Дід Мороз: З Новим роком! 🎄 Тепла, миру й сил вашим родинам.', 'Снігурочка: Дівчата, ви — справжні сонечка цього реєстру! ☀️❄', 'Дід Мороз: Дякуємо за вашу роботу — вона важлива для кожної родини.', 'Снігурочка: Хай у новому році буде більше добрих новин і усмішок! ✨', 'Дід Мороз і Снігурочка: Миру, Перемоги й затишку вдома! 🇺🇦'];

  function addStyle() { var s = document.createElement('style'); s.id = 'fx-style'; s.textContent = css; document.head.appendChild(s); }

  // ---------- сніг ----------
  var cv = null, ctx = null, flakes = [], raf = 0, running = false;
  function makeFlakes() {
    var n = Math.round(Math.min(window.innerWidth, 1600) / (reduce ? 60 : 26));
    flakes = [];
    for (var i = 0; i < n; i++) flakes.push(newFlake(true));
  }
  function newFlake(anywhere) {
    return { x: Math.random() * window.innerWidth, y: anywhere ? Math.random() * window.innerHeight : -8,
      r: 1 + Math.random() * 2.4, s: 0.35 + Math.random() * 0.9, d: Math.random() * Math.PI * 2, o: 0.45 + Math.random() * 0.5 };
  }
  function resize() { if (!cv) return; var dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (reduce) draw(); }
  function draw() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200,215,228,' + f.o + ')'; ctx.fill();
    }
  }
  function step() {
    if (!running) return;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i]; f.d += 0.01; f.y += f.s; f.x += Math.sin(f.d) * 0.35;
      if (f.y > window.innerHeight + 6) flakes[i] = newFlake(false);
    }
    draw(); raf = requestAnimationFrame(step);
  }
  function startSnow() {
    if (off()) return;
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'fx-snowcanvas'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv); ctx = cv.getContext('2d'); window.addEventListener('resize', function () { resize(); }); }
    cv.hidden = false; makeFlakes(); resize();
    if (reduce) { draw(); return; }   // без анімації — лише кілька нерухомих сніжинок
    if (!running) { running = true; raf = requestAnimationFrame(step); }
  }
  function startAll() { startSnow(); if (tcv) tcv._go(); }
  function stopSnow() { running = false; cancelAnimationFrame(raf); if (cv) { cv.hidden = true; } if (tcv) tcv._go(); }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { running = false; cancelAnimationFrame(raf); if (tcv) tcv._stop(); }
    else if (tcv) tcv._go();
    if (!document.hidden && !running && cv && !cv.hidden && !reduce && !off()) { running = true; raf = requestAnimationFrame(step); }
  });

  // Дід Мороз — у вільному місці верхнього рядка шапки (між «Реєстр»/вкладками й значками праворуч);
  // місця немає (вузький екран) — ховаємо
  function place() {
    var tb = document.querySelector('.topbar'), g = tb && tb.querySelector('.fx-grandpa');
    if (!g) return;
    if (off()) { g.hidden = true; return; }
    var L = tb.querySelector('.topbar-left'), R = tb.querySelector('.topbar-user');
    if (!L || !R) { g.hidden = true; return; }
    var tr = tb.getBoundingClientRect(), W = 56, best = null;
    var brand = tb.querySelector('.brand-box'), tabs = tb.querySelector('.tabs');
    var right = R.getBoundingClientRect().left - tr.left;
    // кандидати: праворуч від вкладок (якщо вони в одному рядку з «Реєстр») і праворуч від «Реєстр»
    [tabs, brand].forEach(function (el) {
      if (!el || best) return;
      var er = el.getBoundingClientRect();
      if (er.top - tr.top > 40) return;   // перенесено в нижній рядок — не наш випадок
      var from = er.right - tr.left, gap = right - from;
      if (gap >= W + 40) best = from + 22;   // одразу праворуч від «Реєстр» / вкладок
    });
    if (best == null) { g.hidden = true; return; }
    g.style.left = Math.round(best) + 'px'; g.hidden = false;
  }

  // густіший сніг у темній шапці сайту
  var tcv = null, tctx = null, tfl = [], traf = 0, trun = false;
  function topSnow(tb) {
    if (tcv) return;
    tcv = document.createElement('canvas'); tcv.className = 'fx-topsnow'; tcv.setAttribute('aria-hidden', 'true');
    tb.insertBefore(tcv, tb.firstChild); tctx = tcv.getContext('2d');
    function size() { var dpr = Math.min(window.devicePixelRatio || 1, 2); tcv.width = tb.clientWidth * dpr; tcv.height = tb.clientHeight * dpr; tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(tb.clientWidth / 14); while (tfl.length < n) tfl.push(nf(true)); tfl.length = n; }
    function nf(any) { return { x: Math.random() * tb.clientWidth, y: any ? Math.random() * tb.clientHeight : -4, r: 0.8 + Math.random() * 1.8, s: 0.25 + Math.random() * 0.6, d: Math.random() * 6.28, o: 0.5 + Math.random() * 0.5 }; }
    function draw() { tctx.clearRect(0, 0, tb.clientWidth, tb.clientHeight); tctx.fillStyle = '#fff';
      for (var i = 0; i < tfl.length; i++) { var f = tfl[i]; tctx.globalAlpha = f.o; tctx.beginPath(); tctx.arc(f.x, f.y, f.r, 0, 6.283); tctx.fill(); } tctx.globalAlpha = 1; }
    function step() { if (!trun) return; for (var i = 0; i < tfl.length; i++) { var f = tfl[i]; f.d += 0.012; f.y += f.s; f.x += Math.sin(f.d) * 0.3; if (f.y > tb.clientHeight + 3) tfl[i] = nf(false); } draw(); traf = requestAnimationFrame(step); }
    size(); window.addEventListener('resize', size); try { new ResizeObserver(size).observe(tb); } catch (e) { /* ок */ }
    tcv._go = function () { if (off()) { trun = false; cancelAnimationFrame(traf); tctx.clearRect(0, 0, tb.clientWidth, tb.clientHeight); return; }
      if (reduce) { draw(); return; } if (!trun && !document.hidden) { trun = true; traf = requestAnimationFrame(step); } };
    tcv._stop = function () { trun = false; cancelAnimationFrame(traf); };
    tcv._go();
  }

  // ---------- шапка, кнопка, Дід Мороз ----------
  function decorate() {
    var tb = document.querySelector('.topbar');   // сніговий край — потрібне позиціювання, але «липку» шапку на телефоні не чіпаємо
    if (tb && getComputedStyle(tb).position === 'static') tb.style.position = 'relative';
    var box = document.querySelector('.brand-box');
    if (box && !box.querySelector('.fx-hat')) box.insertAdjacentHTML('afterbegin', HAT);
    if (tb && !tb.querySelector('.fx-grandpa')) {
      var g = document.createElement('button'); g.type = 'button'; g.className = 'fx-grandpa'; g.hidden = true;
      g.title = 'З Новим роком! (сховати — «❄ Без снігу» під «Реєстр»)'; g.setAttribute('aria-label', 'Новорічне привітання від Діда Мороза й Снігурочки'); g.innerHTML = '<img class="fx-duo" src="' + DUO_SMALL + '" alt="" width="56" height="76" decoding="async">';
      tb.appendChild(g);
      var bub = null, k = 0;
      g.addEventListener('click', function () {
        if (bub) { bub.remove(); bub = null; return; }
        bub = document.createElement('div'); bub.className = 'fx-bubble'; bub.setAttribute('role', 'status');
        var im = document.createElement('img'); im.src = DUO_BIG; im.alt = 'Дід Мороз і Снігурочка'; bub.appendChild(im);
        bub.appendChild(document.createTextNode(WISHES[k++ % WISHES.length])); document.body.appendChild(bub);
        var r = g.getBoundingClientRect(), w = bub.offsetWidth;
        var left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
        bub.style.left = left + 'px'; bub.style.top = (r.bottom + 10) + 'px';
        bub.style.setProperty('--fx-arrow', (r.left + r.width / 2 - left) + 'px');
        setTimeout(function () { if (bub) { bub.remove(); bub = null; } }, 9000);
      });
      place(); window.addEventListener('resize', place);
      try { new ResizeObserver(place).observe(tb); } catch (e) { /* старий браузер — лише resize */ }
    }
    if (tb) topSnow(tb);
    var rb = document.getElementById('app-reload');
    if (rb && !document.getElementById('fx-snowbtn')) {
      var row = document.createElement('div'); row.className = 'fx-reload-row';
      rb.parentNode.insertBefore(row, rb); row.appendChild(rb);
      var b = document.createElement('button'); b.type = 'button'; b.id = 'fx-snowbtn'; b.className = 'fx-snowbtn';
      var upd = function () { b.textContent = off() ? '❄ Сніг' : '❄ Без снігу'; b.title = off() ? 'Увімкнути новорічний сніг, Діда Мороза й Снігурочку' : 'Вимкнути сніг, Діда Мороза й Снігурочку (на цьому пристрої)'; place(); };
      upd(); row.appendChild(b);
      b.addEventListener('click', function () { setOff(!off()); if (off()) stopSnow(); else startAll(); upd(); });
    }
  }

  function init() { addStyle(); decorate(); startSnow(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
