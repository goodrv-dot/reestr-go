// ============================================================
// Журнал помилок сайту: збій у браузері співробітника записується в таблицю client_errors
// (бачить лише адміністратор). Не більше 5 записів за одне відкриття сторінки, однакові — один раз.
// ============================================================
window.ClientErr = (function () {
  var sent = 0, seen = {};
  var IGNORE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|The user aborted/i;
  function cut(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) : s; }
  function report(err, extra) {
    try {
      extra = extra || {};
      var msg = err && err.message ? err.message : String(err);
      if (IGNORE.test(msg)) return;
      var key = (extra.where || '') + '|' + msg;
      if (seen[key] || sent >= 5) return;
      seen[key] = 1; sent++;
      if (typeof db === 'undefined' || !db) return;
      db.auth.getSession().then(function (r) {
        if (!r || !r.data || !r.data.session) return;   // до входу не пишемо
        return db.from('client_errors').insert({
          where_: cut(extra.where || 'window', 100), case_ref: cut(extra.case || '', 40),
          message: cut(msg, 500), stack: cut(err && err.stack, 2000),
          url: cut(location.pathname + location.search, 300), ua: cut(navigator.userAgent, 300)
        });
      }).then(null, function () { /* журнал — не критично */ });
    } catch (e) { /* не заважаємо роботі */ }
  }
  window.addEventListener('error', function (e) {
    // лише наші файли (не розширення браузера й не сторонні скрипти)
    if (e && e.filename && e.filename.indexOf(location.origin) !== 0) return;
    report(e.error || e.message, { where: 'window' });
  });
  window.addEventListener('unhandledrejection', function (e) { report(e.reason, { where: 'promise' }); });
  return { report: report };
})();
