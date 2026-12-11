// ============================================================
// Новорічний настрій (до 15.01.2027 включно; 16.01 вимикається сам — файл можна прибрати)
// Сніжок, шапка на «Реєстр», сніговий край шапки сайту й маленький морпіх у новорічному.
// Кнопка «❄» біля «⟳ Оновити» вмикає / вимикає сніг і морпіха (запам’ятовується на цьому пристрої).
// ============================================================
(function () {
  var END = new Date('2027-01-16T00:00:00+02:00');
  if (new Date() >= END) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY = 'festive_snow_off';
  function off() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function setOff(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* ок */ } }

  var css = [
    '.fx-snowcanvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40}',
    '.brand-box{position:relative}',
    '.fx-hat{position:absolute;left:-14px;top:-17px;width:30px;height:26px;transform:rotate(-18deg);pointer-events:none;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25))}',
    '.topbar::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:8px;pointer-events:none;z-index:2;',
    'background:radial-gradient(circle at 10px -2px,#fff 7px,transparent 7.5px) 0 0/26px 8px repeat-x,radial-gradient(circle at 4px -3px,#f4f8fb 6px,transparent 6.5px) 13px 0/26px 8px repeat-x;opacity:.95}',
    '.fx-snowbtn{font:inherit;font-size:.75rem;background:none;border:0;padding:.1rem 0;color:inherit;opacity:.75;cursor:pointer;white-space:nowrap}',
    '.fx-snowbtn:hover,.fx-snowbtn:focus-visible{opacity:1;text-decoration:underline}',
    '.fx-reload-row{display:flex;gap:.6rem;align-items:center}',
    '.fx-marine{position:fixed;left:12px;bottom:10px;width:58px;height:74px;z-index:41;cursor:pointer;background:none;border:0;padding:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.25));transition:transform .2s}',
    '.fx-marine:hover{transform:translateY(-3px) rotate(-3deg)}',
    '.fx-marine:focus-visible{outline:2px solid #2b6cb0;outline-offset:2px;border-radius:6px}',
    '.fx-bubble{position:fixed;left:72px;bottom:56px;z-index:41;background:#fff;color:#1d2a35;border:1px solid #d7e0e7;border-radius:12px;padding:.45rem .7rem;font-size:.85rem;box-shadow:0 4px 14px rgba(0,0,0,.12);max-width:220px}',
    '.fx-bubble::after{content:"";position:absolute;left:-7px;bottom:12px;border:7px solid transparent;border-right-color:#fff;border-left:0}',
    '@media (max-width:640px){.fx-marine{width:44px;height:56px;left:6px;bottom:6px}.fx-bubble{left:54px;bottom:40px}}',
    '@media print{.fx-snowcanvas,.fx-marine,.fx-bubble,.fx-hat{display:none!important}.topbar::after{display:none}}'
  ].join('');

  // Шапка: червона з білим хутром і помпоном (власний малюнок)
  var HAT = '<svg class="fx-hat" viewBox="0 0 60 52" aria-hidden="true">' +
    '<path d="M6 40 C10 18 26 4 44 6 C52 7 56 14 55 22 C50 16 44 15 40 20 C36 26 36 34 38 40 Z" fill="#d62f2f"/>' +
    '<path d="M44 6 C52 7 56 14 55 22 C52 18 48 16 44 17 Z" fill="#b51f24"/>' +
    '<rect x="2" y="36" width="42" height="11" rx="5.5" fill="#fff"/>' +
    '<circle cx="55" cy="25" r="5.5" fill="#fff"/></svg>';

  // Морпіх у новорічному: темно-синій однострій, тільник, новорічна шапка, подарунок (власний малюнок, без символіки)
  var MARINE = '<svg viewBox="0 0 58 74" width="100%" height="100%" aria-hidden="true">' +
    '<ellipse cx="29" cy="71" rx="17" ry="2.5" fill="rgba(0,0,0,.15)"/>' +
    '<rect x="17" y="54" width="9" height="15" rx="3" fill="#24324a"/><rect x="31" y="54" width="9" height="15" rx="3" fill="#24324a"/>' +
    '<rect x="15" y="66" width="12" height="5" rx="2.5" fill="#1b1b1b"/><rect x="30" y="66" width="12" height="5" rx="2.5" fill="#1b1b1b"/>' +
    '<path d="M14 36 Q14 30 20 29 L37 29 Q43 30 43 36 L43 57 L14 57 Z" fill="#2c3d5a"/>' +
    '<path d="M24 29 L33 29 L30.5 38 L26.5 38 Z" fill="#fff"/>' +
    '<path d="M24.8 31.5 H32.2 M25.6 34.3 H31.4" stroke="#24324a" stroke-width="1.6"/>' +
    '<rect x="6" y="34" width="9" height="17" rx="4.5" fill="#2c3d5a" transform="rotate(12 10 36)"/>' +
    '<rect x="42" y="33" width="9" height="15" rx="4.5" fill="#2c3d5a" transform="rotate(-38 46 35)"/>' +
    '<circle cx="9" cy="52" r="3.4" fill="#f3c9a6"/>' +
    '<rect x="44" y="18" width="12" height="11" rx="1.5" fill="#2f8f5b"/><rect x="49" y="18" width="2.4" height="11" fill="#f2c94c"/><rect x="44" y="22.3" width="12" height="2.4" fill="#f2c94c"/>' +
    '<path d="M50 18 q-4 -4 -1 -5 q2 0 1 5 q1 -5 3 -5 q3 1 -3 5" fill="none" stroke="#f2c94c" stroke-width="1.3"/>' +
    '<circle cx="50.5" cy="30" r="3.4" fill="#f3c9a6"/>' +
    '<circle cx="28.5" cy="20" r="10" fill="#f3c9a6"/>' +
    '<circle cx="25" cy="20.5" r="1.2" fill="#2a2a2a"/><circle cx="32" cy="20.5" r="1.2" fill="#2a2a2a"/>' +
    '<path d="M25.5 24.6 Q28.5 27 31.5 24.6" stroke="#8a4b3a" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
    '<circle cx="22.8" cy="23.6" r="1.6" fill="#f0a3a3" opacity=".7"/><circle cx="34.2" cy="23.6" r="1.6" fill="#f0a3a3" opacity=".7"/>' +
    '<path d="M17 14 C19 4 31 -1 41 4 C45 6 46 11 44 14 C41 10 37 10 35 13 Z" fill="#d62f2f"/>' +
    '<rect x="16" y="11.5" width="26" height="6" rx="3" fill="#fff"/><circle cx="44.5" cy="14.5" r="3.4" fill="#fff"/></svg>';

  var WISHES = ['З Новим роком! 🎄 Тепла, миру й сил вашим родинам.', 'Дякуємо за вашу роботу — вона важлива для кожної родини. ❄', 'Хай у новому році буде більше добрих новин! ✨'];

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
  function stopSnow() { running = false; cancelAnimationFrame(raf); if (cv) { cv.hidden = true; } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { running = false; cancelAnimationFrame(raf); }
    else if (cv && !cv.hidden && !reduce && !off()) { running = true; raf = requestAnimationFrame(step); }
  });

  // ---------- шапка, кнопка, морпіх ----------
  function decorate() {
    var tb = document.querySelector('.topbar');   // сніговий край — потрібне позиціювання, але «липку» шапку на телефоні не чіпаємо
    if (tb && getComputedStyle(tb).position === 'static') tb.style.position = 'relative';
    var box = document.querySelector('.brand-box');
    if (box && !box.querySelector('.fx-hat')) box.insertAdjacentHTML('afterbegin', HAT);
    if (!document.querySelector('.fx-marine')) {
      var m = document.createElement('button'); m.type = 'button'; m.className = 'fx-marine';
      m.title = 'З Новим роком! (сховати — «❄ Без снігу» вгорі)'; m.hidden = off(); m.setAttribute('aria-label', 'Новорічне привітання'); m.innerHTML = MARINE;
      document.body.appendChild(m);
      var bub = null, k = 0;
      m.addEventListener('click', function () {
        if (bub) { bub.remove(); bub = null; return; }
        bub = document.createElement('div'); bub.className = 'fx-bubble'; bub.setAttribute('role', 'status');
        bub.textContent = WISHES[k++ % WISHES.length]; document.body.appendChild(bub);
        setTimeout(function () { if (bub) { bub.remove(); bub = null; } }, 6000);
      });
    }
    var rb = document.getElementById('app-reload');
    if (rb && !document.getElementById('fx-snowbtn')) {
      var row = document.createElement('div'); row.className = 'fx-reload-row';
      rb.parentNode.insertBefore(row, rb); row.appendChild(rb);
      var b = document.createElement('button'); b.type = 'button'; b.id = 'fx-snowbtn'; b.className = 'fx-snowbtn';
      var upd = function () { b.textContent = off() ? '❄ Сніг' : '❄ Без снігу'; b.title = off() ? 'Увімкнути новорічний сніг і морпіха' : 'Вимкнути сніг і морпіха внизу (на цьому пристрої)'; var mm = document.querySelector('.fx-marine'); if (mm) mm.hidden = off(); };
      upd(); row.appendChild(b);
      b.addEventListener('click', function () { setOff(!off()); if (off()) stopSnow(); else startSnow(); upd(); });
    }
  }

  function init() { addStyle(); decorate(); startSnow(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
