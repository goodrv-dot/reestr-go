// ============================================================
// Новорічний настрій (до 15.01.2027 включно; 16.01 вимикається сам — файл можна прибрати)
// Сніжок (на сторінці й густіший — у темній шапці сайту), шапка на «Реєстр», сніговий край, Дід Мороз і Снігурочка у вільному місці шапки.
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
    '.fx-grandpa{position:absolute;top:6px;width:104px;height:60px;z-index:3;cursor:pointer;background:none;border:0;padding:0;display:flex;align-items:flex-end;gap:2px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transition:transform .2s}',
    '.fx-grandpa[hidden]{display:none}',
    '.fx-gp{width:52px;height:60px;transform-origin:50% 100%;animation:fx-sway 4s ease-in-out infinite}',
    '.fx-sn{width:46px;height:56px;transform-origin:50% 100%;animation:fx-sway 3.4s ease-in-out infinite reverse}',
    '.fx-tw{animation:fx-twinkle 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}',
    '.fx-tw.b{animation-delay:.55s}.fx-tw.c{animation-delay:1.1s}',
    '@keyframes fx-twinkle{0%,100%{opacity:.15;transform:scale(.6)}50%{opacity:1;transform:scale(1.15)}}',
    '.fx-grandpa:hover{transform:translateY(-2px) scale(1.06)}',
    '.fx-grandpa:focus-visible{outline:2px solid #ffd54a;outline-offset:2px;border-radius:6px}',
    '@keyframes fx-sway{0%,100%{rotate:-3deg}50%{rotate:3deg}}',
    '@media (prefers-reduced-motion:reduce){.fx-gp,.fx-sn,.fx-tw{animation:none}}',
    '.fx-bubble{position:fixed;z-index:60;background:#fff;color:#1d2a35;border:1px solid #d7e0e7;border-radius:12px;padding:.45rem .7rem;font-size:.85rem;box-shadow:0 4px 14px rgba(0,0,0,.18);max-width:240px}',
    '.fx-bubble::before{content:"";position:absolute;left:var(--fx-arrow,50%);top:-7px;margin-left:-7px;border:7px solid transparent;border-bottom-color:#fff;border-top:0}',
    '@media print{.fx-snowcanvas,.fx-topsnow,.fx-grandpa,.fx-bubble,.fx-hat{display:none!important}.topbar::after{display:none}}'
  ].join('');

  // Шапка: червона з білим хутром і помпоном (власний малюнок)
  var HAT = '<svg class="fx-hat" viewBox="0 0 60 52" aria-hidden="true">' +
    '<path d="M6 40 C10 18 26 4 44 6 C52 7 56 14 55 22 C50 16 44 15 40 20 C36 26 36 34 38 40 Z" fill="#d62f2f"/>' +
    '<path d="M44 6 C52 7 56 14 55 22 C52 18 48 16 44 17 Z" fill="#b51f24"/>' +
    '<rect x="2" y="36" width="42" height="11" rx="5.5" fill="#fff"/>' +
    '<circle cx="55" cy="25" r="5.5" fill="#fff"/></svg>';

  // Дід Мороз (власний малюнок): довга червона шуба з білим хутром, борода, палиця з зіркою, мішок з подарунками
  var GRANDPA = '<svg viewBox="0 0 64 72" width="100%" height="100%" aria-hidden="true">' +
    '<ellipse cx="30" cy="69.5" rx="20" ry="2.2" fill="rgba(0,0,0,.18)"/>' +
    '<path d="M50 14 L52 68" stroke="#c9a55a" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M51 4 l2.1 4.3 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z" fill="#ffd54a" stroke="#e8b923" stroke-width=".6"/>' +
    '<path d="M6 46 C3 38 8 32 16 33 C21 34 23 40 21 47 C19 54 9 54 6 46 Z" fill="#8a5a2b"/>' +
    '<path d="M10 34 q4 -4 8 0" stroke="#6b4420" stroke-width="2" fill="none"/>' +
    '<rect x="9" y="38" width="6" height="5" rx="1" fill="#2f8f5b"/><rect x="11.4" y="38" width="1.2" height="5" fill="#f2c94c"/>' +
    '<path d="M18 30 Q30 25 42 30 L48 66 Q30 70 12 66 Z" fill="#d62f2f"/>' +
    '<path d="M29 30 L31 30 L31 66 L29 66 Z" fill="#fff"/>' +
    '<path d="M12 64 Q30 69 48 64 L48.6 68 Q30 72.5 11.4 68 Z" fill="#fff"/>' +
    '<rect x="17" y="47" width="26" height="3.4" rx="1.7" fill="#fff"/>' +
    '<path d="M18 31 Q12 36 13 45" stroke="#d62f2f" stroke-width="7" stroke-linecap="round" fill="none"/>' +
    '<circle cx="13.5" cy="46" r="3.6" fill="#fff"/>' +
    '<path d="M42 31 Q48 33 49 40" stroke="#d62f2f" stroke-width="7" stroke-linecap="round" fill="none"/>' +
    '<circle cx="49.5" cy="40.5" r="3.6" fill="#fff"/>' +
    '<circle cx="30" cy="20" r="8.5" fill="#f3c9a6"/>' +
    '<path d="M20.5 21 Q21 37 30 39 Q39 37 39.5 21 Q35 27 30 26 Q25 27 20.5 21 Z" fill="#fff"/>' +
    '<path d="M25 25.5 Q30 23 35 25.5 Q30 27.5 25 25.5 Z" fill="#f2f4f7"/>' +
    '<circle cx="26.6" cy="19.2" r="1.15" fill="#2a2a2a"/><circle cx="33.4" cy="19.2" r="1.15" fill="#2a2a2a"/>' +
    '<circle cx="30" cy="22.6" r="1.7" fill="#eb9a8a"/>' +
    '<path d="M24.5 16.6 q2.2 -1.4 4.2 0 M31.3 16.6 q2.2 -1.4 4.2 0" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
    '<path d="M21 14 C22 5 33 1 40 6 C43 8 43.5 12 41.5 14 Z" fill="#d62f2f"/>' +
    '<rect x="20" y="11.8" width="21" height="5" rx="2.5" fill="#fff"/></svg>';

  // Снігурочка (власний малюнок): блакитна шубка з білим хутром, коса, кокошник зі сніжинкою, рум’янець, мерехтливі зірочки
  var SNOW_MAIDEN = '<svg viewBox="0 0 56 68" width="100%" height="100%" aria-hidden="true">' +
    '<ellipse cx="26" cy="66" rx="16" ry="2" fill="rgba(0,0,0,.16)"/>' +
    '<path d="M15 30 Q26 26 37 30 L43 63 Q26 67 9 63 Z" fill="#5fa8dc"/>' +
    '<path d="M25 30 L27 30 L27 63 L25 63 Z" fill="#fff"/>' +
    '<path d="M9 61 Q26 66 43 61 L43.6 65 Q26 69.5 8.4 65 Z" fill="#fff"/>' +
    '<circle cx="21" cy="40" r="1.3" fill="#d7ecfa"/><circle cx="31" cy="46" r="1.3" fill="#d7ecfa"/><circle cx="20" cy="53" r="1.3" fill="#d7ecfa"/><circle cx="33" cy="56" r="1.3" fill="#d7ecfa"/>' +
    '<path d="M16 31 Q11 37 12 45" stroke="#5fa8dc" stroke-width="6" stroke-linecap="round" fill="none"/>' +
    '<circle cx="12.3" cy="46" r="3" fill="#fff"/>' +
    '<path d="M36 31 Q42 27 44 20" stroke="#5fa8dc" stroke-width="6" stroke-linecap="round" fill="none"/>' +
    '<circle cx="44.5" cy="18.5" r="3" fill="#f6d2b8"/>' +
    '<path d="M18 29.5 Q26 34 34 29.5 Q32 27 26 27.5 Q20 27 18 29.5 Z" fill="#fff"/>' +
    '<path d="M17.5 17 Q14 30 15 44 Q16 50 19 52 Q20 46 19.5 38 Q19 28 21 19 Z" fill="#e9b949"/>' +
    '<path d="M16.4 33 l3 1.4 M16 38 l3.2 1.2 M16.3 43 l3 1" stroke="#c99a2e" stroke-width="1.1"/>' +
    '<circle cx="19" cy="52.5" r="1.8" fill="#5fa8dc"/>' +
    '<circle cx="26" cy="18.5" r="8" fill="#f6d2b8"/>' +
    '<path d="M18 17 Q19 10 26 10 Q33 10 34 17 Q30 13.5 26 13.6 Q21 13.5 18 17 Z" fill="#e9b949"/>' +
    '<path d="M22.4 18.6 q1.3 1.2 2.6 0 M27 18.6 q1.3 1.2 2.6 0" stroke="#3a2a22" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
    '<path d="M24 22.3 Q26 23.9 28 22.3" stroke="#c4544e" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
    '<circle cx="21.2" cy="21" r="1.7" fill="#f4a6a6" opacity=".75"/><circle cx="30.8" cy="21" r="1.7" fill="#f4a6a6" opacity=".75"/>' +
    '<path d="M17 12 Q26 0 35 12 Q31 9.6 26 9.6 Q21 9.6 17 12 Z" fill="#5fa8dc" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/>' +
    '<g stroke="#fff" stroke-width="1" stroke-linecap="round"><path d="M26 3.6 v5 M23.8 6.1 h4.4 M24.4 4.5 l3.2 3.2 M27.6 4.5 l-3.2 3.2"/></g>' +
    '<path class="fx-tw" d="M47 8 l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="#fff8c4"/>' +
    '<path class="fx-tw b" d="M6 22 l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8z" fill="#fff"/>' +
    '<path class="fx-tw c" d="M50 30 l.7 1.5 1.5.7-1.5.7-.7 1.5-.7-1.5-1.5-.7 1.5-.7z" fill="#d7ecfa"/></svg>';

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

  // Дід Мороз — у найширшому вільному проміжку верхнього рядка шапки (між «Реєстр»/вкладками й значками праворуч);
  // місця немає (вузький екран) — ховаємо
  function place() {
    var tb = document.querySelector('.topbar'), g = tb && tb.querySelector('.fx-grandpa');
    if (!g) return;
    if (off()) { g.hidden = true; return; }
    var L = tb.querySelector('.topbar-left'), R = tb.querySelector('.topbar-user');
    if (!L || !R) { g.hidden = true; return; }
    var tr = tb.getBoundingClientRect(), W = 104, best = null;
    var brand = tb.querySelector('.brand-box'), tabs = tb.querySelector('.tabs');
    var right = R.getBoundingClientRect().left - tr.left;
    // кандидати: праворуч від вкладок (якщо вони в одному рядку з «Реєстр») і праворуч від «Реєстр»
    [tabs, brand].forEach(function (el) {
      if (!el || best) return;
      var er = el.getBoundingClientRect();
      if (er.top - tr.top > 40) return;   // перенесено в нижній рядок — не наш випадок
      var from = er.right - tr.left, gap = right - from;
      if (gap >= W + 40) best = from + (gap - W) / 2;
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
      g.title = 'З Новим роком! (сховати — «❄ Без снігу» під «Реєстр»)'; g.setAttribute('aria-label', 'Новорічне привітання від Діда Мороза й Снігурочки'); g.innerHTML = '<span class="fx-gp">' + GRANDPA + '</span><span class="fx-sn">' + SNOW_MAIDEN + '</span>';
      tb.appendChild(g);
      var bub = null, k = 0;
      g.addEventListener('click', function () {
        if (bub) { bub.remove(); bub = null; return; }
        bub = document.createElement('div'); bub.className = 'fx-bubble'; bub.setAttribute('role', 'status');
        bub.textContent = WISHES[k++ % WISHES.length]; document.body.appendChild(bub);
        var r = g.getBoundingClientRect(), w = bub.offsetWidth;
        var left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
        bub.style.left = left + 'px'; bub.style.top = (r.bottom + 10) + 'px';
        bub.style.setProperty('--fx-arrow', (r.left + r.width / 2 - left) + 'px');
        setTimeout(function () { if (bub) { bub.remove(); bub = null; } }, 6000);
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
