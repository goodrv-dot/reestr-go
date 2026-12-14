// «Доповіді» (ERP 3.0): пункт меню з лічильником. Видно лише тим, хто бере участь у «Доповідях».
// Цифри дає міст у проєкті ERP (функція reestr-badge): він перевіряє вхід у Реєстр і повертає тільки лічильники.
(function () {
  const BADGE_URL = 'https://yabdjlwrxnovouxesqfw.supabase.co/functions/v1/reestr-badge';
  // «Доповіді» відкриваємо всередині ERP (вкладка doviday): та сама адреса, що в «ERP ↗», + ?tab=doviday
  const siteUrl = () => { const u = (window.APP_CONFIG && window.APP_CONFIG.ERP_URL) || ''; return u ? u + (u.includes('?') ? '&' : '?') + 'tab=doviday' : 'https://marinecorpserp.github.io/nexus-doviday/'; };
  const EVERY = 5 * 60 * 1000;
  let db = null, timer = null, busy = false;
  const el = () => document.getElementById('dv-link');

  function render(b) {
    const a = el(); if (!a) return;
    if (!b || !b.visible) { a.hidden = true; return; }
    a.href = siteUrl(); a.hidden = false;
    const parts = [], tip = [];
    if (b.overdue > 0) { parts.push(`<span class="dv-n dv-over">${b.overdue}</span>`); tip.push(`прострочено: ${b.overdue}`); }
    if (b.open_today > 0) { parts.push(`<span class="dv-n dv-open">${b.open_today}</span>`); tip.push(`на сьогодні: ${b.open_today}`); }
    if (b.missing > 0) { parts.push(`<span class="dv-n dv-miss">${b.missing}</span>`); tip.push(`ще не подали доповідь: ${b.missing}`); }
    a.innerHTML = 'Доповіді ↗' + parts.join('');
    a.title = 'Відкрити «Доповіді» у новій вкладці' + (tip.length ? ' — ' + tip.join(', ') : '');
  }

  async function refresh() {
    if (!db || busy || document.hidden) return;
    busy = true;
    try {
      const { data } = await db.auth.getSession();
      const tok = data && data.session && data.session.access_token;
      if (!tok) { render(null); return; }
      const r = await fetch(BADGE_URL, { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
      if (!r.ok) { if (r.status === 401) render(null); return; }   // інші збої — лишаємо як було
      render(await r.json());
    } catch (_) { /* мережа — спробуємо пізніше */ } finally { busy = false; }
  }
  const onVis = () => { if (!document.hidden) refresh(); };

  window.Doviday = {
    init(client) {
      db = client; this.stop(); db = client;
      refresh(); timer = setInterval(refresh, EVERY);
      document.addEventListener('visibilitychange', onVis);
      const a = el(); if (a) a.addEventListener('click', () => setTimeout(refresh, 60 * 1000));
    },
    stop() {
      if (timer) clearInterval(timer); timer = null;
      document.removeEventListener('visibilitychange', onVis);
      render(null);
    },
    refresh
  };
})();
