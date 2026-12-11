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
    '.fx-grandpa{position:absolute;top:2px;width:110px;height:70px;z-index:3;cursor:pointer;background:none;border:0;padding:0;display:flex;align-items:flex-end;gap:2px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transition:transform .2s}',
    '.fx-grandpa[hidden]{display:none}',
    '.fx-gp{width:56px;height:70px;transform-origin:50% 100%;animation:fx-sway 4s ease-in-out infinite}',
    '.fx-sn{width:50px;height:70px;transform-origin:50% 100%;animation:fx-sway 3.4s ease-in-out infinite reverse}',
    '.fx-tw{animation:fx-twinkle 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}',
    '.fx-tw.b{animation-delay:.55s}.fx-tw.c{animation-delay:1.1s}',
    '@keyframes fx-twinkle{0%,100%{opacity:.15;transform:scale(.6)}50%{opacity:1;transform:scale(1.15)}}',
    '.fx-glow{animation:fx-glow .5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center}',
    '@keyframes fx-glow{from{opacity:.75;transform:scale(.85)}to{opacity:1;transform:scale(1.15)}}',
    '.fx-grandpa:hover{transform:translateY(-2px) scale(1.06)}',
    '.fx-grandpa:focus-visible{outline:2px solid #ffd54a;outline-offset:2px;border-radius:6px}',
    '@keyframes fx-sway{0%,100%{rotate:-3deg}50%{rotate:3deg}}',
    '@media (prefers-reduced-motion:reduce){.fx-gp,.fx-sn,.fx-tw,.fx-glow{animation:none}}',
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

  // Дід Мороз і Снігурочка — власні малюнки (без символіки; на посоху — крижана сніжинка, у Снігурочки — в’язана шапочка,
  // полушубок, сапожки, жовто-блакитний шарфик і бенгальський вогник, що іскрить)
  var GRANDPA = '<svg width="100%" height="100%" aria-hidden="true" viewBox="0 0 80 100"> <defs> <linearGradient id="gpC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ef4a43"/><stop offset=".55" stop-color="#d22f2c"/><stop offset="1" stop-color="#a81d1f"/></linearGradient> <linearGradient id="gpF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe8f0"/></linearGradient> <linearGradient id="gpS" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9c6a3a"/><stop offset=".5" stop-color="#c79358"/><stop offset="1" stop-color="#8a5a2e"/></linearGradient> <radialGradient id="gpK" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#ffe0c8"/><stop offset="1" stop-color="#f1b994"/></radialGradient> <linearGradient id="gpB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#eef3f8"/><stop offset="1" stop-color="#d3dee8"/></linearGradient> <linearGradient id="gpSack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b07d4a"/><stop offset="1" stop-color="#7d5128"/></linearGradient> <linearGradient id="gpIce" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#9fd3f5"/></linearGradient> </defs> <ellipse cx="40" cy="97" rx="27" ry="2.6" fill="#000" opacity=".22"/> <path d="M5 66 C2 54 8 46 18 47 C26 48 28 57 26 66 C24 75 8 76 5 66 Z" fill="url(#gpSack)"/> <rect x="9" y="41" width="10" height="9" rx="1.2" fill="#2b6cb0"/><rect x="13" y="41" width="2" height="9" fill="#ffd34d"/><rect x="9" y="44.5" width="10" height="2" fill="#ffd34d"/> <rect x="17" y="43" width="8" height="7" rx="1.2" fill="#2f9e6a"/><rect x="20.2" y="43" width="1.6" height="7" fill="#fff"/> <path d="M10 49 Q16 52 24 49" stroke="#6b4420" stroke-width="2.2" fill="none" stroke-linecap="round"/> <path d="M66 22 L69 92" stroke="url(#gpS)" stroke-width="3.2" stroke-linecap="round"/> <g transform="translate(65.6 16)" stroke="url(#gpIce)" stroke-width="1.6" stroke-linecap="round" fill="none"> <path d="M0 -7 V7 M-6 -3.5 L6 3.5 M-6 3.5 L6 -3.5"/><path d="M-2 -5.5 L0 -3.6 L2 -5.5 M-2 5.5 L0 3.6 L2 5.5"/> </g> <circle cx="65.6" cy="16" r="1.6" fill="#e9f6ff"/> <path d="M25 90 h11 v5 h-13 q0 -3 2 -5z" fill="#3a2a22"/><path d="M44 90 h11 q2 2 2 5 h-13z" fill="#3a2a22"/> <path d="M26 44 Q40 39 54 44 L62 90 Q40 96 18 90 Z" fill="url(#gpC)"/> <path d="M38.4 44 h3.2 v48 h-3.2z" fill="url(#gpF)"/> <path d="M17.4 88 Q40 95 62.6 88 L63.2 93.5 Q40 100.5 16.8 93.5 Z" fill="url(#gpF)"/> <path d="M30 52 q2 18 -2 36" stroke="#b81f22" stroke-width="1.2" opacity=".55" fill="none"/> <path d="M50 52 q-1 18 3 36" stroke="#f26a62" stroke-width="1.2" opacity=".5" fill="none"/> <path d="M22.5 64.5 Q40 68 57.5 64.5 L58 69 Q40 72.6 22 69 Z" fill="#2d2d2d"/> <rect x="36" y="64.6" width="8" height="6.4" rx="1.2" fill="none" stroke="#e8c15a" stroke-width="1.6"/> <path d="M27 46 Q18 52 19 63" stroke="url(#gpC)" stroke-width="9" stroke-linecap="round" fill="none"/> <path d="M14.6 61 h9 v4 h-9z" fill="url(#gpF)" rx="2"/> <circle cx="19" cy="67.5" r="4" fill="#c4302b"/> <path d="M53 46 Q62 47 66 57" stroke="url(#gpC)" stroke-width="9" stroke-linecap="round" fill="none"/> <path d="M62.2 53.8 l6.8 -1.6 1 3.9 -6.8 1.6z" fill="url(#gpF)"/> <circle cx="67.5" cy="60" r="4" fill="#c4302b"/> <circle cx="40" cy="27" r="11.5" fill="url(#gpK)"/> <path d="M27.5 27 Q27 46 34 52 Q37 50 40 54 Q43 50 46 52 Q53 46 52.5 27 Q47 34 40 33.5 Q33 34 27.5 27 Z" fill="url(#gpB)"/> <path d="M33 41 q2 4 0 8 M40 40 q1.6 5 0 10 M47 41 q-2 4 0 8" stroke="#d0dbe6" stroke-width="1" fill="none"/> <path d="M40 31.5 Q35 29 31 31.8 Q33.5 35.2 40 33 Q46.5 35.2 49 31.8 Q45 29 40 31.5 Z" fill="#fff"/> <circle cx="40" cy="29.4" r="2.6" fill="#f39b86"/> <circle cx="35.4" cy="25.4" r="1.4" fill="#2a2a2a"/><circle cx="44.6" cy="25.4" r="1.4" fill="#2a2a2a"/> <circle cx="35.9" cy="24.9" r=".45" fill="#fff"/><circle cx="45.1" cy="24.9" r=".45" fill="#fff"/> <path d="M32 22 q3.4 -2.6 6.4 -.6 M41.6 21.4 q3 -2 6.4 .6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/> <circle cx="31.8" cy="29.5" r="2" fill="#f4a0a0" opacity=".55"/><circle cx="48.2" cy="29.5" r="2" fill="#f4a0a0" opacity=".55"/> <path d="M28 20 C29 8 41 2 52 7 C57 9 59 15 57 20 C54 15 49 14 46 18 Z" fill="url(#gpC)"/> <rect x="26.6" y="16.2" width="27.4" height="7" rx="3.5" fill="url(#gpF)"/> <circle cx="57.6" cy="21.4" r="4.2" fill="url(#gpF)"/> </svg>';

  var SNOW_MAIDEN = '<svg width="100%" height="100%" aria-hidden="true" viewBox="0 0 72 100"> <defs> <linearGradient id="snC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cc8f2"/><stop offset=".6" stop-color="#4fa6de"/><stop offset="1" stop-color="#3a86c4"/></linearGradient> <linearGradient id="snF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3edf6"/></linearGradient> <radialGradient id="snK" cx=".45" cy=".4" r=".62"><stop offset="0" stop-color="#ffe6d4"/><stop offset="1" stop-color="#f3c1a1"/></radialGradient> <linearGradient id="snH" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7d675"/><stop offset="1" stop-color="#d9a73a"/></linearGradient> <linearGradient id="snBoot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfe3f2"/></linearGradient> <linearGradient id="snHat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dbe9f5"/></linearGradient> <radialGradient id="spark" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd54a"/><stop offset="1" stop-color="#ffb300" stop-opacity="0"/></radialGradient> </defs> <ellipse cx="33" cy="97" rx="19" ry="2.4" fill="#000" opacity=".2"/> <path d="M26 66 h6 v22 h-6z M35 66 h6 v22 h-6z" fill="#2c3e5c"/> <path d="M24.5 84 h8.5 v8 q0 3 -3 3 h-7 q-2 0 -2 -2 q0 -2 3.5 -3z" fill="#7cc8f2"/> <path d="M34 84 h8.5 v8 q4 1 4 3 q0 2 -2 2 h-7.5 q-3 0 -3 -3z" fill="#7cc8f2"/> <path d="M23.6 82 h10.4 v4.4 h-10.4z M33 82 h10.4 v4.4 h-10.4z" fill="url(#snBoot)"/> <path d="M22 95 h11 M34 95 h12" stroke="#2a5a86" stroke-width="1.6" stroke-linecap="round"/> <path d="M22 40 Q33 36 44 40 L49 66 Q33 70.5 17 66 Z" fill="url(#snC)"/> <path d="M31.4 40 h3.2 v29.4 h-3.2z" fill="url(#snF)"/> <path d="M16.6 64.5 Q33 69.6 49.4 64.5 L50.2 69.8 Q33 75 15.8 69.8 Z" fill="url(#snF)"/> <circle cx="37" cy="52" r="1.1" fill="#fff"/><circle cx="37" cy="58" r="1.1" fill="#fff"/> <g fill="#d8eefb" opacity=".9"><path d="M23.4 55 l.9 1.8 1.8.9-1.8.9-.9 1.8-.9-1.8-1.8-.9 1.8-.9z"/><path d="M43 59 l.7 1.4 1.4.7-1.4.7-.7 1.4-.7-1.4-1.4-.7 1.4-.7z"/></g> <path d="M23 40 Q33 46 43 40 Q41 36 33 36.6 Q25 36 23 40 Z" fill="#ffd34d"/> <path d="M26.5 39.6 Q33 43 39.5 39.6" stroke="#2b6cb0" stroke-width="1.6" fill="none"/> <path d="M39 41 l3 12 l-5 -1 z" fill="#ffd34d"/><path d="M39.6 47 l2.4 -.4" stroke="#2b6cb0" stroke-width="1.4"/> <path d="M23 42 Q16 48 17 58" stroke="url(#snC)" stroke-width="7.4" stroke-linecap="round" fill="none"/> <path d="M13.4 56.6 h7.4 v3.6 h-7.4z" fill="url(#snF)"/> <circle cx="17" cy="63" r="3.4" fill="#fff"/> <path d="M43 42 Q50 38 53 30" stroke="url(#snC)" stroke-width="7.4" stroke-linecap="round" fill="none"/> <path d="M50 32.6 l6.4 2.3 1.2 -3.4 -6.4 -2.3z" fill="url(#snF)"/> <circle cx="54.6" cy="26.6" r="3.4" fill="#fff"/> <path d="M55.6 25 L61 9" stroke="#8d8d8d" stroke-width="1.2" stroke-linecap="round"/> <path d="M58.6 16 L61 9" stroke="#5a5a5a" stroke-width="1.8" stroke-linecap="round"/> <circle class="fx-glow" cx="61.2" cy="8.6" r="5.6" fill="url(#spark)"/> <g stroke="#ffe27a" stroke-width=".9" stroke-linecap="round"> <path class="fx-tw" d="M61.2 8.6 L67 4.6"/><path class="fx-tw b" d="M61.2 8.6 L68.4 10"/><path class="fx-tw c" d="M61.2 8.6 L62.6 1.4"/> <path class="fx-tw b" d="M61.2 8.6 L55.6 3.6"/><path class="fx-tw c" d="M61.2 8.6 L66 14.6"/><path class="fx-tw" d="M61.2 8.6 L57 12.8"/> </g> <g fill="#fff6c2"><circle class="fx-tw c" cx="68.6" cy="5.6" r=".8"/><circle class="fx-tw" cx="64.4" cy="1.6" r=".7"/><circle class="fx-tw b" cx="69" cy="13" r=".7"/></g> <path d="M23.6 22 Q19 34 21 48 Q22 55 25.6 57 Q26.6 50 25.6 41 Q25 30 27.6 23 Z" fill="url(#snH)"/> <path d="M21.6 32 l3.4 1.6 M21.2 38 l3.6 1.4 M21.8 44 l3.4 1.2 M22.8 50 l3 .8" stroke="#c4902a" stroke-width="1.2" stroke-linecap="round"/> <path d="M23.8 56 l-2 3 M25.4 57 l1.6 3" stroke="#2b6cb0" stroke-width="1.6" stroke-linecap="round"/> <circle cx="33" cy="24" r="10.5" fill="url(#snK)"/> <path d="M22.6 22 Q23 13 33 13 Q43 13 43.4 22 Q40 17 35 17.6 Q30 16.6 26 19.6 Q24 21 22.6 22 Z" fill="url(#snH)"/> <ellipse cx="29" cy="25" rx="1.9" ry="2.3" fill="#2b2b3a"/><ellipse cx="37" cy="25" rx="1.9" ry="2.3" fill="#2b2b3a"/> <circle cx="29.7" cy="24.1" r=".7" fill="#fff"/><circle cx="37.7" cy="24.1" r=".7" fill="#fff"/> <path d="M26.6 22.8 l-1.2 -1 M27.4 22.2 l-.7 -1.2 M39.4 22.8 l1.2 -1 M38.6 22.2 l.7 -1.2" stroke="#2b2b3a" stroke-width=".8" stroke-linecap="round"/> <path d="M30.6 29.4 Q33 31.6 35.4 29.4" stroke="#c4544e" stroke-width="1.3" fill="none" stroke-linecap="round"/> <ellipse cx="26.4" cy="28.4" rx="2.2" ry="1.5" fill="#f5a3a3" opacity=".7"/><ellipse cx="39.6" cy="28.4" rx="2.2" ry="1.5" fill="#f5a3a3" opacity=".7"/> <path d="M21.6 18.4 Q22 4.6 33 4.4 Q44 4.6 44.4 18.4 Q33 14.4 21.6 18.4 Z" fill="url(#snHat)"/> <path d="M24 9.6 q2 4 1 8 M28.6 6 q1.4 5 .6 10 M33 5 v10 M37.4 6 q-1.4 5 -.6 10 M42 9.6 q-2 4 -1 8" stroke="#c9dceb" stroke-width="1" fill="none"/> <path d="M20.8 16.6 Q33 12.4 45.2 16.6 L45.6 20.4 Q33 16.2 20.4 20.4 Z" fill="#4fa6de"/> <g stroke="#fff" stroke-width=".7" stroke-linecap="round"><path d="M33 14.6 v3.6 M31.45 15.5 l3.1 1.8 M31.45 17.3 l3.1 -1.8"/></g> <circle cx="33" cy="3.8" r="4" fill="url(#snHat)"/> <circle cx="31.6" cy="2.6" r="1.2" fill="#fff"/> </svg>';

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
    var tr = tb.getBoundingClientRect(), W = 110, best = null;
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
