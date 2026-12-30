// ============================================================
// Завантажувач скриптів (ES5). Сучасні браузери отримують звичайні файли,
// старіші iPhone / Safari (до iOS 14) — версії з папки legacy/ (той самий код, переписаний старим синтаксисом).
// Якщо немає вікон <dialog> (Safari до 15.4) — підключається заміна вікон.
// Перевірити старий режим у будь-якому браузері: додати до адреси ?legacy=1
// ============================================================
(function () {
  // шрифт заголовків — не чекаємо на нього (на слабкому зв’язку сервер шрифтів відповідає довго): спершу показуємо екран
  try { var fl = document.getElementById('font-css'); if (fl) { var on = function () { fl.media = 'all'; }; if (fl.sheet) on(); else fl.addEventListener('load', on); } } catch (e) { /* ок */ }
  // оформлення (тема й розмір тексту) — одразу, щоб не блимало
  try { var th = localStorage.getItem('ui_theme'), fs = localStorage.getItem('ui_fs'); if (th) document.documentElement.setAttribute('data-theme', th); if (fs) document.documentElement.setAttribute('data-fs', fs); } catch (e) { /* без сховища — типове */ }
  var me = document.currentScript || document.querySelector('script[src*="boot.js"]');
  var m = me && me.src.match(/[?&]v=(\d+)/); var V = m ? m[1] : '';
  var force = /[?&]legacy=1/.test(location.search);
  var modern = !force;
  // eval заборонено політикою безпеки сайту (CSP), тож синтаксис не перевіряємо напряму:
  // Promise.any з’явився в тих самих версіях браузерів, що й «??=» (Safari 14, Chrome 85, Firefox 79) — найновіше, що є в коді
  if (modern && typeof Promise.any !== 'function') modern = false;
  var needDialog = force || typeof HTMLDialogElement !== 'function' || !('showModal' in document.createElement('dialog'));
  window.__legacy = !modern;

  var APP = ['config.js', 'options.js', 'ui.js', 'outbox.js', 'clienterr.js', 'festive.js', 'validation.js', 'filters.js', 'segments.js', 'picker.js', 'merge.js', 'persons.js',
    'export.js', 'import.js', 'mfa.js', 'staff.js', 'ua-map.js', 'dashboard.js', 'cabinet.js', 'lists.js', 'kids.js', 'presence.js', 'quicklinks.js', 'calendar.js', 'stats.js', 'doviday.js', 'theme.js', 'notes.js', 'map.js',
    'feedback.js', 'nav.js', 'app.js'];
  var list = ['polyfills.js'];
  if (needDialog) list.push('vendor/dialog-polyfill-0.5.6.js');
  list.push(modern ? 'vendor/supabase-2.117.3.js' : 'legacy/vendor/supabase-2.117.3.js');
  // Excel (300 КБ) — не при старті, а коли вперше знадобиться: window.needXLSX() (див. нижче)
  window.needXLSX = function () {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!window.__xlsxP) window.__xlsxP = new Promise(function (ok, bad) {
      var s = document.createElement('script'); s.src = 'vendor/xlsx-0.18.5.full.min.js';
      s.onload = function () { ok(window.XLSX); };
      s.onerror = function () { window.__xlsxP = null; bad(new Error('Не вдалося завантажити модуль Excel — перевірте зв’язок і спробуйте ще раз')); };
      document.head.appendChild(s);
    });
    return window.__xlsxP;
  };
  APP.forEach(function (f) { list.push(modern ? f : 'legacy/' + f); });

  if (needDialog) {
    // стилі заміни — перед нашими, щоб наш вигляд вікон мав перевагу
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/dialog-polyfill-0.5.6.css';
    var first = document.querySelector('link[rel="stylesheet"]'); first.parentNode.insertBefore(css, first);
  }
  // document.write — скрипти виконуються по черзі ще під час розбору сторінки (як звичайні <script>),
  // тож DOMContentLoaded і load працюють як раніше
  // Спершу «попередні завантаження» всіх файлів — браузер качає їх ОДНОЧАСНО (на слабкому зв’язку це −10 с),
  // а виконуються вони все одно по черзі, як і раніше.
  var html = '';
  var url = function (f) { return f + (/^vendor\//.test(f) ? '' : '?v=' + V); };
  list.forEach(function (f) { html += '<link rel="preload" as="script" href="' + url(f) + '">'; });
  list.forEach(function (f) { html += '<script src="' + url(f) + '"><\/script>'; });
  if (needDialog) html += '<script src="dialog-init.js?v=' + V + '"><\/script>';
  document.write(html);
})();
