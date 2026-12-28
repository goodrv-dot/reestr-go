// ============================================================
// «📊 Моя робота» (значок біля календаря): лічильник на особистому екрані — що зроблено сьогодні й за тиждень.
// Адміністратор бачить ще «Команду»: усі співробітники за годину / день / тиждень / місяць / минулий тиждень,
// хто зараз онлайн, і кнопку «Скопіювати звіт».
// Активний час: раз на хвилину, лише коли вкладка відкрита І людина працювала (миша, клавіатура, дотик) за останні 3 хв.
// Дані: rpc activity_ping (запис часу) і staff_stats (підрахунок з історії справ і карток). Нічого натискати не треба.
// ============================================================
window.StaffStats = (() => {
  const $ = (id) => document.getElementById(id);
  let db = null, isAdmin = false, wired = false, pingTimer = null, stripTimer = null, myId = null, lastInput = Date.now(), period = 'day', openUser = null;
  const IDLE = 3 * 60 * 1000;

  // ---------- активний час ----------
  const touch = () => { lastInput = Date.now(); };
  async function ping() {
    if (!db || document.hidden || Date.now() - lastInput > IDLE) return;
    try { await db.rpc('activity_ping'); } catch (_) { /* мережа — наступної хвилини */ }
  }

  // ---------- періоди (місцевий час) ----------
  function range(p) {
    const now = new Date(), a = new Date(now);
    if (p === 'hour') { a.setMinutes(0, 0, 0); return [a, now, 'Поточна година']; }
    a.setHours(0, 0, 0, 0);
    if (p === 'day') return [a, now, 'Сьогодні'];
    if (p === 'yday') { const b = new Date(a); a.setDate(a.getDate() - 1); return [a, b, 'Вчора']; }
    const wd = (a.getDay() + 6) % 7; a.setDate(a.getDate() - wd);   // понеділок
    if (p === 'week') return [a, now, 'Цей тиждень'];
    if (p === 'prev') { const b = new Date(a); a.setDate(a.getDate() - 7); return [a, b, 'Минулий тиждень']; }
    const m = new Date(now.getFullYear(), now.getMonth(), 1);
    return [m, now, 'Цей місяць'];
  }
  const hm = (m) => { m = m | 0; const h = Math.floor(m / 60); return h ? `${h} год ${m % 60} хв` : `${m} хв`; };
  const online = (r) => r.last_seen && Date.now() - new Date(r.last_seen).getTime() < 3 * 60 * 1000;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const TILES = [
    ['active_min', '⏱ Активний час', hm],
    ['cases_changed', '📂 Справ опрацьовано'],
    ['changes', '✏️ Змін у справах'],
    ['cards_changed', '🪪 Карток змінено'],
    ['calls', '📞 Дзвінків внесено'],
    ['kids_sent', '📨 Анкет «Діти» надіслано'],
    ['cases_created', '➕ Справ заведено'],
    ['list_done', '✅ Опрацьовано зі списків']
  ];
  // плитки клікабельні: натиснули — під ними розшифровка (які справи / картки / години), клік по рядку відкриває справу чи картку
  function tiles(r, p, user) {
    return `<div class="st-tiles" data-p="${p}" data-u="${user || ''}">` + TILES.map(([k, l, f]) =>
      `<button type="button" class="st-tile" data-m="${k}" title="Показати, з чого складається"><b>${f ? f(r[k]) : (r[k] | 0)}</b><span>${l}</span></button>`).join('') +
      '</div><div class="st-drill" hidden></div>';
  }
  const DRILL_T = { active_min: 'Активний час по годинах', cases_changed: 'Справи, де були зміни', changes: 'Зміни по справах', cards_changed: 'Змінені картки',
    calls: 'Справи з внесеними дзвінками', kids_sent: 'Надіслані анкети «Діти»', cases_created: 'Заведені справи', list_done: 'Опрацьовано зі списків' };
  async function drill(btn) {
    const wrap = btn.closest('.st-tiles'), box = wrap.nextElementSibling, m = btn.dataset.m;
    if (btn.getAttribute('aria-pressed') === 'true') { btn.setAttribute('aria-pressed', 'false'); box.hidden = true; return; }
    wrap.querySelectorAll('.st-tile').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    box.hidden = false; box.innerHTML = '<p class="muted">Завантаження…</p>';
    const [a, b] = range(wrap.dataset.p);
    const { data, error } = await db.rpc('staff_stats_items', { p_from: a.toISOString(), p_to: b.toISOString(), p_user: wrap.dataset.u || null, p_metric: m });
    if (error) { console.error(error); box.innerHTML = '<p class="muted">Не вдалося завантажити.</p>'; return; }
    const rows = data || [];
    if (!rows.length) { box.innerHTML = `<p class="muted">${DRILL_T[m]}: нічого за цей період.</p>`; return; }
    const unit = m === 'active_min' ? ' хв' : m === 'calls' ? ' дзв.' : m === 'changes' || m === 'cases_changed' ? ' зм.' : '';
    let h = `<div class="st-drill-h"><b>${DRILL_T[m]}</b> · ${rows.length}`;
    const byMod = {};
    rows.filter((x) => x.kind === 'case' && x.case_id).forEach((x) => { (byMod[x.module] = byMod[x.module] || []).push(x.case_id); });
    Object.entries(byMod).forEach(([mod, ids]) => { h += ` <button type="button" class="st-open-all" data-mod="${esc(mod)}" data-ids="${ids.join(',')}">Відкрити ${ids.length} у Кабінеті (${esc(mod)})</button>`; });
    h += '</div><ul class="st-drill-list">';
    rows.forEach((x) => {
      const when = x.last_at ? new Date(x.last_at).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      const n = unit && m !== 'active_min' && (x.n | 0) > 0 ? ` · ${x.n}${unit}` : m === 'active_min' ? ` · <b>${x.n} хв</b>` : '';
      if (x.kind === 'hour') h += `<li class="st-hour">${esc(x.label)}${n}</li>`;
      else h += `<li><a href="#" data-kind="${x.kind}" data-ref="${esc(x.ref)}">${x.kind === 'case' ? `<b>${esc(x.ref)}</b> ` : '🪪 '}${esc(x.label)}</a><span class="muted">${n}${when ? ' · ' + when : ''}</span></li>`;
    });
    box.innerHTML = h + '</ul>';
  }
  function openItem(kind, ref) {
    $('stat-panel').hidden = true;
    if (kind === 'case') { document.querySelector('.tab[data-tab="cabinet"]').click(); Cabinet.openByJournal(ref); }
    else { document.querySelector('.tab[data-tab="registry"]').click(); Persons.openForm(ref); }
  }

  async function stats(p, user) {
    const [a, b] = range(p);
    const { data, error } = await db.rpc('staff_stats', { p_from: a.toISOString(), p_to: b.toISOString(), p_user: user || null });
    if (error) throw error;
    return data || [];
  }

  // ---------- смужка «Сьогодні» під меню — завжди перед очима ----------
  async function strip() {
    const el = $('my-strip'); if (!el || !db || document.hidden) return;
    try {
      if (!myId) myId = (await db.auth.getUser()).data.user?.id;
      const r = (await stats('day', myId)).find((x) => x.user_id === myId); if (!r) return;
      const part = (v, txt) => `<span class="ms-i"><b>${v}</b> ${txt}</span>`;
      el.innerHTML = '<span class="ms-h">📊 Сьогодні:</span>' + [
        part(hm(r.active_min), 'в роботі'), part(r.cases_changed | 0, 'справ'), part(r.changes | 0, 'змін'),
        part(r.calls | 0, 'дзвінків'), part(r.kids_sent | 0, 'анкет'), part(r.list_done | 0, 'зі списків')].join('<span class="ms-sep">·</span>') + '<span class="ms-more">детальніше ›</span>';
      el.hidden = false;
    } catch (_) { /* наступного разу */ }
  }

  // смужка закріплена вгорі: якщо шапка теж «липка» (комп’ютер) — стоїть одразу під нею, інакше — під краєм екрана
  function stickTop() {
    const tb = document.querySelector('.topbar'); if (!tb) return;
    const top = getComputedStyle(tb).position === 'sticky' ? tb.offsetHeight : 0;
    document.documentElement.style.setProperty('--strip-top', top + 'px');
  }

  // ---------- панель ----------
  async function render() {
    const p = $('stat-panel');
    p.classList.toggle('st-wide', isAdmin);
    p.innerHTML = '<h2>📊 Моя робота</h2><p class="muted">Завантаження…</p>';
    try {
      const uid = (await db.auth.getUser()).data.user?.id;
      const [d, w] = await Promise.all([stats('day', uid), stats('week', uid)]);
      const me = (rows) => rows.find((r) => r.user_id === uid) || {};
      let html = '<h2>📊 Моя робота</h2><h3>Сьогодні</h3>' + tiles(me(d), 'day', '') + '<h3>Цей тиждень</h3>' + tiles(me(w), 'week', '');
      try { const st = (await db.rpc('stats_start')).data; if (st && new Date(st) <= new Date()) html += `<p class="muted st-note">📌 Статистика рахується з ${new Date(st).toLocaleDateString('uk-UA')} — від цієї дати однаково для всіх.</p>`; } catch (_) { /* ок */ }
      html += '<p class="muted st-note">Рахується автоматично з історії справ і карток. Активний час — лише коли ви працюєте в програмі (після 3 хв бездіяльності не рахується). «Опрацьовано зі списків» — записи з ваших списків, у яких ви щось змінили після додавання.</p>';
      if (isAdmin) html += '<div id="st-team"></div>';
      p.innerHTML = html;
      if (isAdmin) await renderTeam();
    } catch (e) { console.error(e); p.innerHTML = '<h2>📊 Моя робота</h2><p class="muted">Не вдалося завантажити. Спробуйте ще раз.</p>'; }
  }

  async function renderTeam() {
    const box = $('st-team'); if (!box) return;
    const P = [['hour', 'Година'], ['day', 'День'], ['yday', 'Вчора'], ['week', 'Тиждень'], ['month', 'Місяць'], ['prev', 'Мин. тиждень']];
    const [, , title] = range(period);
    box.innerHTML = '<h3>👥 Команда</h3><div class="st-periods">' +
      P.map(([k, l]) => `<button type="button" data-p="${k}" aria-pressed="${k === period}">${l}</button>`).join('') +
      '<button type="button" class="st-copy" title="Скопіювати звіт для керівника">📋 Скопіювати звіт</button></div><p class="muted">Завантаження…</p>';
    box.querySelectorAll('[data-p]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); period = b.dataset.p; openUser = null; renderTeam(); }; });
    let rows;
    try { rows = await stats(period); } catch (e) { console.error(e); box.querySelector('p').textContent = 'Не вдалося завантажити.'; return; }
    rows.sort((x, y) => (y.active_min - x.active_min) || (y.changes - x.changes));
    const on = rows.filter(online).length;
    const cols = [['active_min', 'Час', hm], ['cases_changed', 'Справ'], ['changes', 'Змін'], ['calls', 'Дзв.'], ['kids_sent', 'Анкет'], ['cases_created', 'Завед.'], ['list_done', 'Списки']];
    let t = `<p class="muted">${title} · зараз онлайн: <b>${on}</b> · натисніть на людину — деталі</p><div class="st-table-wrap"><table class="st-table"><thead><tr><th>Співробітник</th>` +
      cols.map(([, l]) => `<th>${l}</th>`).join('') + '</tr></thead><tbody>';
    rows.forEach((r) => {
      const idle = !(r.active_min | 0) && !(r.changes | 0) && !(r.cards_changed | 0);
      t += `<tr data-u="${r.user_id}" class="${idle ? 'st-idle' : ''}${openUser === r.user_id ? ' is-open' : ''}" title="Показати деталі"><td><span class="st-dot${online(r) ? ' on' : ''}" title="${online(r) ? 'Зараз у програмі' : r.last_seen ? 'Був(ла): ' + new Date(r.last_seen).toLocaleString('uk-UA') : 'Ще не було даних'}"></span>${esc(r.full_name)}${(r.changes | 0) > 0 && !(r.active_min | 0) ? ' <span class="st-warn" title="Є зміни, але немає даних про час — схоже, у людини стара версія програми (не натиснула «Оновити»)">⚠</span>' : ''}</td>` +
        cols.map(([k, , f]) => `<td>${f ? f(r[k]) : (r[k] | 0)}</td>`).join('') + '</tr>';
      if (openUser === r.user_id) t += `<tr class="st-detail"><td colspan="${cols.length + 1}">${tiles(r, period, r.user_id)}<p class="muted">У списках усього: ${r.list_open | 0} · карток змінено: ${r.cards_changed | 0}</p></td></tr>`;
    });
    t += '</tbody></table></div><p class="muted st-note">Сірим — за період жодної дії. ⚠ — є зміни, але час не рахується (стара версія програми). Онлайн — зелена крапка (працював(ла) за останні 3 хв).</p>';
    box.querySelector('p').outerHTML = t;
    box.querySelectorAll('tr[data-u]').forEach((tr) => { tr.onclick = (e) => { e.stopPropagation(); openUser = openUser === tr.dataset.u ? null : tr.dataset.u; renderTeam(); }; });
    box.querySelector('.st-copy').onclick = async (e) => {
      e.stopPropagation();
      const [a, b] = range(period);
      const head = `Звіт: ${title} (${a.toLocaleDateString('uk-UA')} – ${new Date(b - 1).toLocaleDateString('uk-UA')})`;
      const lines = rows.map((r) => `${r.full_name}: час ${hm(r.active_min)}, справ ${r.cases_changed | 0}, змін ${r.changes | 0}, дзвінків ${r.calls | 0}, анкет ${r.kids_sent | 0}, заведено ${r.cases_created | 0}, зі списків ${r.list_done | 0}`);
      try { await navigator.clipboard.writeText([head, ...lines].join('\n')); Persons.toast('Звіт скопійовано — вставте в месенджер чи лист'); } catch { Persons.toast('Не вдалося скопіювати'); }
    };
  }

  function init(client, admin) {
    db = client; isAdmin = !!admin;
    const btn = $('stat-btn'); if (btn) btn.hidden = false;
    if (!pingTimer) { ping(); pingTimer = setInterval(ping, 60 * 1000); }
    myId = null; if (!stripTimer) { setTimeout(strip, 1500); stripTimer = setInterval(strip, 3 * 60 * 1000); }
    if (wired) return; wired = true;
    stickTop(); window.addEventListener('resize', stickTop);
    try { const tb = document.querySelector('.topbar'); if (tb && window.ResizeObserver) new ResizeObserver(stickTop).observe(tb); } catch (_) { /* ок */ }
    ['mousemove', 'keydown', 'click', 'touchstart', 'scroll', 'input'].forEach((ev) => document.addEventListener(ev, touch, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { touch(); ping(); strip(); } });
    const ms = $('my-strip'); if (ms) ms.addEventListener('click', (e) => { e.stopPropagation(); const p = $('stat-panel'); p.hidden = !p.hidden; if (!p.hidden) render(); });
    $('stat-panel').addEventListener('click', (e) => {
      const t = e.target.closest('.st-tile'); if (t) { e.stopPropagation(); drill(t); return; }
      const a = e.target.closest('.st-drill-list a'); if (a) { e.preventDefault(); e.stopPropagation(); openItem(a.dataset.kind, a.dataset.ref); return; }
      const o = e.target.closest('.st-open-all'); if (o) { e.stopPropagation(); $('stat-panel').hidden = true; Cabinet.openPreset(o.dataset.mod, o.dataset.ids.split(','), '📊 Моя робота: ' + o.closest('.st-drill').querySelector('b').textContent); }
    });
    if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); const p = $('stat-panel'); p.hidden = !p.hidden; if (!p.hidden) render(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#stat-panel') && !e.target.closest('#stat-btn') && !e.target.closest('#my-strip')) $('stat-panel').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('stat-panel').hidden = true; });
  }
  function stop() {
    if (pingTimer) clearInterval(pingTimer); pingTimer = null;
    if (stripTimer) clearInterval(stripTimer); stripTimer = null; myId = null;
    const ms = $('my-strip'); if (ms) ms.hidden = true;
    const p = $('stat-panel'); if (p) p.hidden = true;
    const b = $('stat-btn'); if (b) b.hidden = true;
  }
  return { init, stop, render, strip };
})();
