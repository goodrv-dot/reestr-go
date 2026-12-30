// ЗІБРАНО з src/cabinet/*.js (tools/build-cabinet.mjs) — правити там, не тут
// ============================================================
// Робочий кабінет 200 / 300: справи, етапи супроводу, нагадування, історія
// Етапи й статуси налаштовуються (таблиці case_stage_defs, case_statuses).
// ============================================================
window.Cabinet = (() => {
  const $ = (id) => document.getElementById(id);
  let db = null, me = null, isAdmin = false;
  let module = '200';
  const keep = (k, v) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* ок */ } };
  try { module = sessionStorage.getItem('cab_module') || module; } catch { /* ок */ }
  let defs = [], statuses = [], staff = new Map(), cases = [];
  let awardTypes = [];          // довідник видів нагород [{id, name}] (таблиця award_types)
  const AWARD_SEL = 'case_awards(id, award_type_id, award_other, posthumous, status, recipient_person_id, handed_at, handed_by, doc_no, note)';
  let listY = null, lastOpened = null;   // місце в списку справ і остання відкрита справа (повернення «Назад» — туди ж)
  let dgeo = new Map();         // case_id → {o, p} — місце загибелі (200): область і населений пункт, розібрані з тексту
  let marks = new Map();        // case_id → [1..5] — особисті мітки адміністратора
  const MARK_COLORS = ['#d64545', '#e8912d', '#e3c13b', '#3f9a5a', '#3b7dd8'];
  const MARK_NAMES = ['червона', 'помаранчева', 'жовта', 'зелена', 'синя'];
  let current = null;           // відкрита справа
  let shownCase = null;         // справа, чиї поля зараз намальовані (поле може зберегтися вже після закриття — тоді пишемо саме в неї)
  let preset = null;            // вибірка з дашборда: {ids:Set, label}
  let quick = '';               // mine | overdue | problem | fresh | nocell
  let seen = new Map();         // case_id → коли я відкривав справу
  let returnTo = null;          // справа, до якої повернутися після картки реєстру
  const acc = () => window.ACCESS || { admin: isAdmin, registry: true, cab200: true, cab300: true, cells: [] };
  const isNew = (c) => !!c.transferred_at && c.transferred_by !== me && !(seen.get(c.id) >= c.transferred_at);
  // Модулі кабінету: назва, ключова дата (для фільтра періоду й сортування), слово для шапки справи
  const MOD_UI = {
    '200': { title: 'Кабінет 200 — супровід родин загиблих', short: '200', word: 'загиблий', date: 'burial_date', dateWord: 'поховання', reg: 'notice_date', exec: 'виконавець', newTitle: 'Нова справа 200 — загиблий' },
    '300': { title: 'Кабінет 300 — супровід поранених', short: '300', word: 'поранений', date: 'wound_date', dateWord: 'поранення', reg: 'appeal_date', exec: 'відповідальний', newTitle: 'Нова справа 300 — поранений' },
    bzv: { title: 'Зниклі безвісти', short: 'БЗВ', word: 'зниклий безвісти', val: 'missing_date', dateWord: 'зникнення', reg: 'notice_date', exec: 'виконавець', newTitle: 'Нова справа — зниклий безвісти' },
    pol: { title: 'Звільнені з полону', short: 'Звільнені з полону', word: 'звільнений з полону', val: 'release_date', dateWord: 'звільнення', reg: 'release_date', exec: 'відповідальний', newTitle: 'Нова справа — звільнений з полону' },
    vet: { title: 'Ветерани', short: 'Ветерани', word: 'ветеран', date: 'birth_date', dateWord: 'народження', reg: '', exec: 'виконавець', newTitle: 'Нова справа — ветеран' }
  };
  const MODS = Object.keys(MOD_UI);
  const ui = () => MOD_UI[module] || MOD_UI['200'];
  // дата для фільтра періоду: 200 — поховання, 300 — поранення, БЗВ — зникнення, Звільнені з полону — звільнення, Ветерани — народження
  // Стан проблеми (поле «Стан проблеми» у розділі «Проблеми»): Гостра / Незначна підсвічують справу в списку
  const probState = (c) => { const v = (c.vals || {}).problem_state; return v === 'Гостра' || v === 'Незначна' ? v : ''; };
  const hasProblem = (c) => c.status === 'Проблема' || !!probState(c);
  const dateOf = (c) => (ui().val ? (c.vals || {})[ui().val] : c.person[ui().date]) || null;
  const today = () => new Date().toISOString().slice(0, 10);
  const fmt = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
  const callLink = (phone) => V.callLink(phone);
  // «нікого немає»: понад 15 хв без миші й клавіатури — фонові перевірки пропускаємо
  const idleNow = () => window.__lastAct && Date.now() - window.__lastAct > 15 * 60 * 1000;   // 📞 (validation.js)
  // Коли створено справу: заведені в програмі — точна дата й час; перенесені з журналів (імпорт) — лише проміжок
  const createdOf = (c) => {
    if (c.person && c.person.import_batch_id) return { short: 'з журналу', full: 'створено: квітень – 23.10.2026 (перенесено з журналу)' };
    if (!c.created_at) return null;
    const d = new Date(c.created_at);
    const t = d.toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
    return { short: 'ств. ' + t.slice(0, 5) + t.slice(10), full: 'створено ' + t };
  };
  const fio = (p) => [p.last_name, p.first_name, p.patronymic].filter(Boolean).join(' ');
  // Кольори статусів: з бази, з уточненнями; текст темний на світлому тлі
  const STATUS_OVERRIDE = {};   // кольори беруться з налаштувань статусів у базі
  const statusColor = (name, fromDb) => STATUS_OVERRIDE[name] || fromDb || '#8a96a1';
  const inkFor = (hex) => {
    const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#3d2e00' : '#ffffff';
  };
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

  function init(client, userId, admin) {
    db = client; me = userId; isAdmin = admin;
    // інший модуль — чистий список: фільтри з 200 (виконавець, статус, мітки, період…) у 300 приховали б усе
    document.querySelectorAll('.cab-mod').forEach((b) => b.addEventListener('click', () => { module = b.dataset.m; preset = null; picked.clear(); withClosed = false; clearFilters(true); load(); }));
    $('cab-preset-clear').addEventListener('click', () => { preset = null; render(); });
    initAllSearch();
    const lb = $('cab-lists-btn'); lb.hidden = !(window.ACCESS && window.ACCESS.lists);
    lb.addEventListener('click', () => { window.__listsFrom = 'cabinet'; document.querySelector('.tab[data-tab="lists"]').click(); });
    try { $('cab-sort').value = localStorage.getItem('cab_sort') || 'new'; } catch { /* без сховища — типовий порядок */ }
    if (!$('cab-sort').value) $('cab-sort').value = 'new';
    try { $('cab-pin').checked = localStorage.getItem('cab_pin') !== '0'; } catch { /* ок */ }
    $('cab-pin').addEventListener('change', () => { try { localStorage.setItem('cab_pin', $('cab-pin').checked ? '1' : '0'); } catch { /* ок */ } render(); });
    $('cab-sort').addEventListener('change', () => { try { localStorage.setItem('cab_sort', $('cab-sort').value); } catch { /* ок */ } render(); });
    ['cab-search', 'cab-status', 'cab-exec', 'cab-resp', 'cab-mark', 'cab-cell', 'cab-region', 'cab-unit', 'cab-dobl', 'cab-dplace', 'cab-mbox', 'cab-kids', 'cab-award', 'cab-from', 'cab-to'].forEach((id) => $(id).addEventListener('input', render));
    $('cab-dobl').addEventListener('change', () => { $('cab-dplace').value = ''; fillDeath(); render(); });
    $('cab-date-clear').addEventListener('click', () => { $('cab-from').value = ''; $('cab-to').value = ''; render(); });
    document.querySelectorAll('.cab-quick').forEach((b) => b.addEventListener('click', () => { quick = quick === b.dataset.q ? '' : b.dataset.q; render(); }));
    $('cab-back').addEventListener('click', closeCase);
    $('cab-back2').addEventListener('click', closeCase);   // унизу довгої справи (зручно на телефоні)
    $('cab-pager').addEventListener('click', (e) => { const b = e.target.closest('.pg-btn'); if (!b || b.disabled) return; page = Number(b.dataset.page); render(); $('cab-table').scrollIntoView({ block: 'start' }); });
    $('cab-settings-btn').hidden = !isAdmin;
    if (isAdmin) { mirrorStatus(); initBulk(); }   // «Кілька справ» — лише адміністратор
    $('cab-mark-ui').hidden = false; initMarkFilter();   // особисті мітки — у всіх (кожен бачить свої)
    $('cab-settings-btn').addEventListener('click', openSettings);
    $('cab-new-btn').addEventListener('click', openNew);
    $('cab-new-form').addEventListener('submit', submitNew);
    $('cab-new-cancel').addEventListener('click', () => $('cab-new').close());
    $('cab-set-close').addEventListener('click', () => { $('cab-settings').close(); load({ full: true }); });
    window.addEventListener('popstate', () => { if (!$('cab-case').hidden) closeCase(true); });
    // зміни колег підтягуються самі: раз на 3 хв і при поверненні до вкладки (лише змінені справи)
    const auto = () => { if (!document.hidden && !$('cabinet-view').hidden && syncAt) load(); };
    // раз на 5 хв — лише коли вкладка на екрані й людина працює (менше запитів і логів); повернулись — одразу оновлюємо
    setInterval(() => { if (!idleNow()) auto(); }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', auto);
    // Enter — перехід до наступного поля (як Tab), щоб не тягнутися до мишки. У багаторядкових полях новий рядок — Shift+Enter.
    // У формі «Нова справа» з останнього поля Enter переводить на «Створити справу» (ще раз Enter — створити).
    const enterNext = (root, sel) => root.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      const el = e.target;
      if (!el.matches || !el.matches(sel) || el.matches('[type=checkbox],[type=radio],[type=file],button')) return;
      const all = [...root.querySelectorAll(sel)].filter((x) => !x.disabled && !x.readOnly && x.offsetParent !== null && !x.matches('[type=checkbox],[type=radio],[type=file]'));
      const i = all.indexOf(el); if (i < 0) return;
      const go = () => {
        const nx = all[i + 1] || root.querySelector('button[type=submit]');
        if (nx) { nx.focus(); if (nx.select && /^(text|tel|url|search)$/.test(nx.type || '')) nx.select(); } else el.blur();
      };
      if (el.hasAttribute('list')) { setTimeout(go, 0); return; }   // підказка зі списку має встигнути підставитись
      e.preventDefault(); go();
    });
    enterNext($('cab-case'), '.stage input, .stage select, .stage textarea');
    // черга збереження: як надсилати поля справи / картки, коли зв’язок повернеться
    const withSig = (q, s) => (s && q.abortSignal ? q.abortSignal(s) : q);
    Outbox.register('cv', { run: (a, s) => withSig(db.rpc('case_value_set', a), s) });
    Outbox.register('pf', { run: (a, s) => withSig(db.rpc('person_field_set', a), s) });
    Outbox.register('case', { run: (a, s) => withSig(db.from('cases').update(a.patch).eq('id', a.id), s) });
    Outbox.on((it, what, data) => {
      if (it.kind === 'cv') {
        const c = cases.find((x) => x.id === it.args.p_case);
        if (what === 'sent' && c) { c.base = c.base || {}; c.base[it.args.p_key] = it.args.p_value; }
        if (what === 'conflict') Persons.toast(`⚠ Справа ${(it.meta && it.meta.title) || ''}: поле «${(it.meta && it.meta.field) || it.args.p_key}» тим часом змінив(ла) ${data.by} — вашу зміну без зв’язку НЕ надіслано. Відкрийте справу, щоб вирішити.`);
        if (c && current === c) showCasePending(c);
      }
      if (it.kind === 'pf' && what === 'conflict') Persons.toast(`⚠ Поле картки тим часом змінив(ла) ${data.by} — вашу зміну без зв’язку НЕ надіслано. Відкрийте справу, щоб вирішити.`);
    });
    enterNext($('cab-new'), 'input, select');
    $('cab-case').addEventListener('focusout', () => {
      if (stagesPending) setTimeout(() => { if (stagesPending && !editingInCase()) renderStages(); }, 0);
    });
    // вкладку «Кабінет» відкрили, поки ще йшов вхід — тепер завантажуємо
    if (!$('cabinet-view').hidden) load();
  }

  // ---------- Завантаження ----------
  // Кілька завантажень можуть стартувати майже одночасно (вкладка + відновлення після F5) —
  // рахується лише найсвіжіше, старіші відкидаються, щоб список не задвоювався.
  let loadSeq = 0;
  // Закриті справи («Не беремо в роботу», «Архів», «Документи ✅») не вантажимо одразу — їх тисячі,
  // а працюють із відкритими. Довантажуємо, щойно знадобились: пошук, «Завершені», закритий статус, вибірка.
  let withClosed = false, closedTotal = 0, closedFor = '';
  // Економія трафіку: повністю справи вантажимо раз на 30 хв (або при зміні модуля / налаштувань),
  // а між тим — лише ті, що змінились (updated_at; база сама позначає справу зміненою при правці особи чи рідних)
  let lastFull = 0, syncAt = '', loadedKey = '', fullSeq = 0;
  const extraDone = new Set();   // які довантаження завершених справ уже зроблено (пошук, мітки)
  const CASE_SEL = '*, person:persons!cases_person_id_fkey(id, last_name, first_name, patronymic, military_status, death_date, burial_date, wounded, wound_date, birth_date, callsign, burial_place, burial_katottg, burial_lat, burial_lon, military_unit_code, mp_unit_id, region_id, settlement, phone, extra_phones, comment, import_batch_id), case_values(stage_key, value), ' + AWARD_SEL;
  async function fetchKin(pids) {
    const kin = new Map();
    const chunks = []; for (let i = 0; i < pids.length; i += 150) chunks.push(pids.slice(i, i + 150));
    for (let i = 0; i < chunks.length; i += 4) {
      const res = await Promise.all(chunks.slice(i, i + 4).map((part) => db.from('military_relations')
        .select('id, related_person_id, relation_degree, created_at, person:persons!military_relations_person_id_fkey(id, last_name, first_name, patronymic, phone, extra_phones, settlement)')
        .in('related_person_id', part).order('created_at')));
      res.forEach(({ data }) => (data || []).forEach((r) => { if (r.person) kin.set(r.related_person_id, [...(kin.get(r.related_person_id) || []), r]); }));
    }
    return kin;
  }
  function prep(c, kin) {
    c.vals = Object.fromEntries((c.case_values || []).map((v) => [v.stage_key, v.value]));
    c.base = { ...c.vals };   // що було в базі (для перевірки «хтось змінив, поки ви редагували»)
    // зміни, ще не надіслані (не було зв’язку), — показуємо як є, щоб оновлення списку їх не «стерло»
    if (window.Outbox) Outbox.items('cv').forEach((x) => { if (x.args.p_case === c.id && !x.conflict) c.vals[x.args.p_key] = x.args.p_value || null; });
    c.kin = kin.get(c.person_id) || [];
    c.next = nextAction(c);
  }
  const maxUpd = (list, from) => list.reduce((m, c) => (c.updated_at && c.updated_at > m ? c.updated_at : m), from || '');
  // лише зміни з минулого разу (з запасом 2 хв); нічого не змінилось — майже порожня відповідь
  async function refresh() {
    const my = ++loadSeq;
    const since = new Date(Date.parse(syncAt) - 120000).toISOString();
    const { data, error } = await db.from('cases').select(CASE_SEL).eq('module', module).gt('updated_at', since).order('updated_at').limit(1000);
    if (error) { console.error(error); return; }
    if (my !== loadSeq) return;
    if (data.length >= 1000) return load({ full: true });
    const byId = new Map(cases.map((c) => [c.id, c]));
    const fresh = data.filter((c) => { const o = byId.get(c.id); return !o || o.updated_at !== c.updated_at; });
    syncAt = maxUpd(data, syncAt);
    if (!fresh.length) return;
    const kin = await fetchKin([...new Set(fresh.map((c) => c.person_id))]);
    if (my !== loadSeq) return;
    fresh.forEach((c) => {
      const o = byId.get(c.id);
      if (o) { Object.assign(o, c); prep(o, kin); return; }          // той самий об’єкт — відкрита справа не «відривається»
      if (isClosed(c) && !withClosed) return;                       // нова завершена — не тягнемо в список
      prep(c, kin); cases.push(c);
    });
    if ($('cab-case').hidden) render();
    badge();
  }
  async function load(opts = {}) {
    if (!db) return;   // вкладку натиснули раніше, ніж кабінет ініціалізувався (вхід ще не завершено) — init сам завантажить
    if (!opts.full && syncAt && loadedKey === module + '|' + (withClosed ? 1 : 0) && Date.now() - lastFull < 30 * 60 * 1000) return refresh();
    const my = ++loadSeq; fullSeq++;
    const A = acc();
    if (!MOD_UI[module] || !A['cab' + module]) module = MODS.find((m) => A['cab' + m]) || '200';
    document.querySelectorAll('.cab-mod').forEach((b) => { b.hidden = !A['cab' + b.dataset.m]; });
    $('cq-nocell-btn').hidden = false;   // справи без осередку бачать усі з доступом до кабінету (беруть у роботу за вказівкою адміна)
    keep('cab_module', module);
    document.querySelectorAll('.cab-mod').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === module)));
    $('cab-title').textContent = ui().title;
    $('cab-status-line').textContent = 'Завантажуємо…';
    $('cab-date-label').textContent = `Дата ${ui().dateWord}:`;
    $('cab-sort').querySelector('[value="date"]').textContent = `за датою ${ui().dateWord}`;
    const [d, st, ops, aw] = await Promise.all([
      db.from('case_stage_defs').select('*').eq('module', module).eq('active', true).order('sort'),
      db.from('case_statuses').select('*').eq('module', module).order('sort'),
      db.from('operators').select('user_id, full_name, active').order('full_name'),
      db.from('award_types').select('id, name').eq('active', true).order('sort')
    ]);
    if (my !== loadSeq) return;
    defs = d.data || []; statuses = st.data || []; awardTypes = aw.data || [];
    staff = new Map((ops.data || []).map((o) => [o.user_id, o.full_name]));

    if (withClosed && closedFor !== module) withClosed = false;   // «закриті» довантажено для іншого модуля
    closedFor = module;
    const closedNames = statuses.filter((x) => x.closed).map((x) => x.name);
    const inList = `(${closedNames.map((n) => `"${n.replace(/"/g, '')}"`).join(',')})`;
    const skipClosed = !withClosed && closedNames.length;
    const closedP = skipClosed ? db.from('cases').select('id', { count: 'exact', head: true }).eq('module', module).in('status', closedNames) : null;   // лічильник закритих — паралельно
    // паралельно зі справами (на слабкому зв’язку кожен запит — окреме очікування): переглянуті, особисті мітки, місце загибелі
    const sideP = Promise.all([
      db.from('case_seen').select('case_id, seen_at'),
      (async () => {   // особисті кольорові мітки (кожен співробітник бачить лише свої)
        const mk = new Map();
        for (let from = 0; ; from += 1000) {
          const { data, error } = await db.from('case_marks').select('case_id, colors').order('case_id').range(from, from + 999);
          if (error) { console.error(error); break; }
          (data || []).forEach((r) => mk.set(r.case_id, r.colors || []));
          if (!data || data.length < 1000) break;
        }
        return mk;
      })(),
      (async () => {   // місце загибелі (лише 200): область / населений пункт — для фільтрів
        const dg = new Map();
        if (module !== '200') return dg;
        for (let from = 0; ; from += 1000) {
          const { data, error } = await db.from('case_death_geo').select('case_id, oblast, place').order('case_id').range(from, from + 999);
          if (error) { console.error(error); break; }
          (data || []).forEach((r) => { if (r.oblast || r.place) dg.set(r.case_id, { o: r.oblast || '', p: r.place || '' }); });
          if (!data || data.length < 1000) break;
        }
        return dg;
      })()
    ]);
    const list = [];
    for (let from = 0; ; from += 1000) {
      let q = db.from('cases').select(CASE_SEL).eq('module', module);
      if (skipClosed) q = q.or(`status.is.null,status.not.in.${inList}`);
      const { data, error } = await q.order('journal_id').range(from, from + 999);
      if (error) { console.error(error); $('cab-status-line').textContent = 'Не вдалося завантажити справи.'; return; }
      if (my !== loadSeq) return;
      list.push(...data);
      if (data.length < 1000) break;
    }
    // родина: перший пов’язаний родич (отримувач)
    const kin = await fetchKin(list.map((c) => c.person_id));
    if (!skipClosed) closedTotal = 0;
    if (closedP) closedTotal = (await closedP).count || 0;
    const [sn, mk, dg] = await sideP;   // мітки, «переглянуто», місце загибелі — вантажились паралельно зі справами
    if (my !== loadSeq) return;
    dgeo = dg;
    marks = mk;
    cases = list;
    seen = new Map((sn.data || []).map((r) => [r.case_id, r.seen_at]));
    cases.forEach((c) => prep(c, kin));
    loadedKey = module + '|' + (withClosed ? 1 : 0); lastFull = Date.now(); syncAt = maxUpd(list) || new Date(0).toISOString(); extraDone.clear();
    fillFilters();
    $('cab-status-line').textContent = '';
    render();
    badge();
    if (returnTo) { const id = returnTo; returnTo = null; if (cases.some((c) => c.id === id)) openCase(id, true); }
  }

  // Найближча дія за правилами нагадувань
  // Завершені справи («Документи ✅», «Архів» — позначка closed у статусі): термінів і нагадувань немає
  const isClosed = (c) => statuses.some((s) => s.name === c.status && s.closed);
  // Анкета «Діти»: 200 — поховання + 30 днів (немає — третій дзвінок; немає — сповіщення + 60); 300 — поранення + 30; полон — звільнення + 30 (як kids_form_due у базі)
  const KIDS_FROM = '2026-11-10';   // у «Наступну дію» / «Сьогодні» — лише строки від цієї дати; старі справи розбираємо окремо
  function kidsDue(c) {
    const d = (v) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? String(v).slice(0, 10) : null);
    if (module === '300') { const w = d(c.person && c.person.wound_date); return w ? addDays(w, 30) : null; }   // 30 днів після поранення
    if (module === 'pol') { const r = d(c.vals.release_date); return r ? addDays(r, 30) : null; }             // 30 днів після звільнення
    if (module !== '200') return null;                                                                        // БЗВ, ветерани — без строку
    const b = d(c.person && c.person.burial_date); if (b) return addDays(b, 30);
    const c3 = d(c.vals.call3); if (c3) return c3;
    const n = d(c.vals.notice_date); return n ? addDays(n, 60) : null;
  }
  // Стан анкети (як kids_form_state у базі): none → wait1 (чекаємо 21 день) → repeat → wait2 (ще 21 день) → dnd «Не турбувати»; filled
  const KIDS_WAIT = 21;
  function kidsState(c) {
    if (!defs.some((d) => d.key === 'kids_form_sent')) return null;
    const v = c.vals, d10 = (x) => String(x).slice(0, 10);
    const ago = (x) => Math.round((new Date(today() + 'T00:00:00Z') - new Date(d10(x) + 'T00:00:00Z')) / 86400000);
    // явна позначка «Дітей немає» важливіша за автоматичне «заповнено» (напр., у анкету вписали не дітей бійця)
    if (v.kids_form_none) return { k: 'nokids', date: d10(v.kids_form_none) };
    if (v.kids_form_filled) return { k: 'filled', date: d10(v.kids_form_filled) };
    if (v.kids_form_resent) { const n = ago(v.kids_form_resent); return { k: n >= KIDS_WAIT ? 'dnd' : 'wait2', n, sent: d10(v.kids_form_sent || v.kids_form_resent), resent: d10(v.kids_form_resent), due: addDays(d10(v.kids_form_resent), KIDS_WAIT) }; }
    if (v.kids_form_sent) { const n = ago(v.kids_form_sent); return { k: n >= KIDS_WAIT ? 'repeat' : 'wait1', n, sent: d10(v.kids_form_sent), due: addDays(d10(v.kids_form_sent), KIDS_WAIT) }; }
    return { k: 'none', due: kidsDue(c) };
  }
  const KIDS_LABEL = { none: '📨 Не надсилали', wait1: '⏳ Надіслано — чекаємо', repeat: '🔁 Повторити', wait2: '⏳ Повторно — чекаємо', dnd: '🔕 Не турбувати', nokids: '🚫 Дітей немає', filled: '✅ Заповнено' };
  function nextAction(c) {
    let best = null;
    if (isClosed(c)) return null;
    defs.filter((d) => d.remind_after && d.remind_days != null && !(c.vals.no_calls && /^call/.test(d.key))).forEach((d) => {   // 📵 рідних немає — без нагадувань про дзвінки
      if (c.vals[d.key]) return;                    // уже зроблено
      const base = c.vals[d.remind_after];
      if (!base || !/^\d{4}-\d{2}-\d{2}/.test(base)) return;
      const due = addDays(base.slice(0, 10), d.remind_days);
      if (!best || due < best.due) best = { key: d.key, kind: d.kind, label: d.label, due };
    });
    { const ks = kidsState(c);
      if (ks && ks.k === 'none' && !c.vals.no_calls && ks.due && ks.due >= KIDS_FROM && (!best || ks.due < best.due)) best = { key: 'kids_form_sent', kind: 'date', label: 'Надіслати анкету «Діти»', due: ks.due };
      if (ks && ks.k === 'repeat' && (!best || ks.due < best.due)) best = { key: 'kids_form_resent', kind: 'date', label: 'Анкета «Діти» — надіслати повторно', due: ks.due };
    }
    if (best) {
      best.days = Math.round((new Date(best.due + 'T00:00:00Z') - new Date(today() + 'T00:00:00Z')) / 86400000);   // <0 — прострочено
      best.overdue = best.days < 0;
      best.level = best.days < 0 ? 'over' : best.days <= 3 ? 'soon' : 'later';
    }
    return best;
  }
  const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k >= 2 && k <= 4 ? b : c; };
  const dueText = (x) => (x.days < 0 ? `прострочено на ${-x.days} ${plural(-x.days, 'день', 'дні', 'днів')}` : x.days === 0 ? 'сьогодні'
    : x.days <= 3 ? `залишилось ${x.days} ${plural(x.days, 'день', 'дні', 'днів')}` : `до ${fmt(x.due)}`);

  // ---------- «Сьогодні»: що горить у моїх справах ----------
  let todayAll = false;
  function renderToday() {
    const box = $('cab-today');
    const mineN = cases.filter((c) => c.executor_id === me).length;
    const scopeAll = todayAll || !mineN;
    const pool = cases.filter((c) => c.next && c.next.days <= 7 && (scopeAll || c.executor_id === me)).sort((a, b) => a.next.days - b.next.days);
    const over = pool.filter((c) => c.next.days < 0), now = pool.filter((c) => c.next.days === 0), week = pool.filter((c) => c.next.days > 0);
    box.hidden = false; box.className = 'cab-today' + (over.length ? ' has-over' : now.length ? ' has-now' : '');
    box.innerHTML = `<div class="today-head"><h2></h2><span class="today-counts"></span><span class="today-scope"></span></div><ul class="today-list"></ul><p class="today-more"></p>`;
    box.querySelector('h2').textContent = scopeAll ? 'На контролі — усі справи' : 'Мої справи на сьогодні';
    const cnt = box.querySelector('.today-counts');
    const groups = { over, now, week };
    if (!todayTab || !groups[todayTab].length) todayTab = over.length ? 'over' : now.length ? 'now' : week.length ? 'week' : 'over';
    [['over', 'Прострочено', over.length], ['now', 'На сьогодні', now.length], ['week', 'На цьому тижні', week.length]].forEach(([k, l, n]) => {
      const sp = document.createElement('button'); sp.type = 'button'; sp.className = 'today-n today-' + k + (n ? '' : ' is-zero');
      sp.setAttribute('aria-pressed', String(k === todayTab)); sp.disabled = !n; sp.title = n ? 'Показати ці справи' : 'Таких справ немає';
      sp.innerHTML = '<b></b> '; sp.firstChild.textContent = n; sp.append(l);
      sp.onclick = () => { todayTab = k; todayOpen = false; renderToday(); };
      cnt.appendChild(sp);
    });
    const shown = groups[todayTab];
    if (mineN) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-link'; b.textContent = scopeAll ? 'лише мої' : 'показати всі справи'; b.onclick = () => { todayAll = !todayAll; renderToday(); }; box.querySelector('.today-scope').appendChild(b); }
    const ul = box.querySelector('.today-list'); const LIMIT = todayOpen ? 60 : 4;
    shown.slice(0, LIMIT).forEach((c) => {
      const li = document.createElement('li'); li.className = 'today-item lvl-' + c.next.level;
      li.innerHTML = '<button type="button" class="btn-link today-name"></button><span class="today-what"></span><span class="today-due"></span><span class="today-act"></span>';
      li.children[0].textContent = fio(c.person); tabLink(li.children[0], caseHref(c.journal_id), () => openCase(c.id));
      li.children[1].textContent = c.next.label; li.children[2].textContent = dueText(c.next);
      const done = document.createElement('button'); done.type = 'button'; done.className = 'btn-secondary btn-small';
      if (c.next.kind === 'date') { done.textContent = 'Зроблено'; done.title = 'Поставити сьогоднішню дату'; done.onclick = () => markDone(c, done); }
      else { done.textContent = 'Заповнити'; done.onclick = () => openCase(c.id); }
      li.children[3].appendChild(done); ul.appendChild(li);
    });
    const more = box.querySelector('.today-more');
    if (!pool.length) { ul.remove(); more.textContent = 'Нічого термінового: прострочених і найближчих дій немає.'; more.className = 'today-more today-ok'; }
    else if (shown.length > LIMIT || todayOpen) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-link'; b.textContent = todayOpen ? 'згорнути' : `показати ще ${Math.min(shown.length, 60) - LIMIT}` + (shown.length > 60 ? ` (усього ${shown.length} — решта у фільтрі «Прострочені»)` : ''); b.onclick = () => { todayOpen = !todayOpen; renderToday(); }; more.appendChild(b); }
    else more.remove();
  }
  let todayOpen = false, todayTab = '';
  async function markDone(c, btn) {
    const k = c.next.key, label = c.next.label; btn.disabled = true;
    const { error } = await db.from('case_values').upsert({ case_id: c.id, stage_key: k, value: today(), source: 'app', updated_by: me, updated_at: new Date().toISOString() }, { onConflict: 'case_id,stage_key' });
    if (error) { console.error(error); Persons.toast('Не вдалося зберегти'); btn.disabled = false; return; }
    c.vals[k] = today(); c.next = nextAction(c);
    Persons.toast(`${label}: зроблено сьогодні` + (c.next ? `. Далі — ${c.next.label}, ${dueText(c.next)}` : ''));
    render(); badge();
  }

  // «Місце загибелі» (200): область → населені пункти цієї області, з кількістю справ
  function fillDeath() {
    const on = module === '200' && dgeo.size > 0;
    $('cab-dobl').hidden = !on; $('cab-dplace').hidden = !on;
    if (!on) { $('cab-dobl').value = ''; $('cab-dplace').value = ''; return; }
    const geo = [...dgeo.values()];   // усі справи модуля, і завершені теж
    const cnt = (arr) => { const m = new Map(); arr.forEach((k) => m.set(k, (m.get(k) || 0) + 1)); return m; };
    const byUa = (a, b) => (a[0].includes('(рф)') || a[0] === 'Росія') - (b[0].includes('(рф)') || b[0] === 'Росія') || b[1] - a[1] || a[0].localeCompare(b[0], 'uk');
    const so = $('cab-dobl'), vo = so.value;
    so.innerHTML = '<option value="">Місце загибелі: усі області</option><option value="none">— не вказано / не розпізнано —</option>';
    const olab = (o) => (/обл|^м\. |^Росія$/.test(o) ? o : o + ' обл.');
    [...cnt(geo.filter((g) => g.o).map((g) => g.o))].sort(byUa).forEach(([o, n]) => so.add(new Option(`${olab(o)} (${n})`, o)));
    so.value = [...so.options].some((x) => x.value === vo) ? vo : '';
    const ob = so.value;
    const sp = $('cab-dplace'), vp = sp.value;
    const pool = geo.filter((g) => g.p && (!ob || ob === 'none' ? true : g.o === ob));
    sp.innerHTML = `<option value="">${ob && ob !== 'none' ? 'Усі н.п. області' : 'Місто / н.п. загибелі: усі'}</option>`;
    [...cnt(pool.map((g) => g.p))].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'uk')).forEach(([p, n]) => sp.add(new Option(`${p} (${n})`, p)));
    sp.disabled = ob === 'none';
    sp.value = [...sp.options].some((x) => x.value === vp) ? vp : '';
  }

  function fillFilters() {
    const keep = (id) => $(id).value;
    const fill = (id, items, all) => {
      const v = keep(id); const sel = $(id);
      sel.innerHTML = `<option value="">${all}</option>`;
      items.forEach(([val, label]) => sel.add(new Option(label, val)));
      sel.value = v;
    };
    fill('cab-status', statuses.map((s) => [s.name, s.name]), 'Усі статуси');
    fill('cab-exec', [['none', '— без виконавця —'], ...[...staff].map(([id, n]) => [id, n])], 'Усі виконавці');
    fill('cab-resp', [['none', '— без відповідального —'], ...[...staff].map(([id, n]) => [id, n])], 'Усі відповідальні');
    const { cells } = Persons.ctx();
    fill('cab-cell', [['none', '— без осередку —'], ...[...cells].map(([id, n]) => [String(id), n])], 'Усі осередки');
    { const { regions } = Persons.ctx();
      fill('cab-region', [['none', '— без регіону —'], ...[...regions].map(([id, n]) => [String(id), n])], 'Усі регіони'); }
    { const { units } = Persons.ctx();
      fill('cab-unit', [['none', '— без бригади —'], ...[...units].map(([id, n]) => [String(id), n])], 'Усі бригади'); }
    fillDeath();
    { // «Меморіальна скринька» (200): варіанти — з налаштувань поля
      const d = defs.find((x) => x.key === 'memorial_box'), sel = $('cab-mbox'), v = sel.value;
      sel.hidden = !d;
      sel.innerHTML = '<option value="">Меморіальна скринька: усі</option><option value="none">— скриньку не відмічено —</option>';
      (d ? d.options || [] : []).forEach((o) => sel.add(new Option(o, o)));
      sel.value = d && [...sel.options].some((x) => x.value === v) ? v : '';
    }
    { const sel = $('cab-award'), v = sel.value;
      sel.querySelectorAll('option[data-t]').forEach((o) => o.remove());
      awardTypes.forEach((t) => { const o = new Option('· ' + t.name, 't:' + t.id); o.dataset.t = '1'; sel.add(o); });
      sel.value = v; }
    if (isAdmin) {
      const people = [...staff].sort((a, b) => a[1].localeCompare(b[1], 'uk'));
      fill('bk-exec', [['none', '— прибрати виконавця —'], ...people], 'Виконавець: не змінювати');
      fill('bk-resp', [['none', '— прибрати відповідального —'], ...people], 'Відповідальний: не змінювати');
      fill('bk-cell', [['none', '— без осередку —'], ...[...cells].map(([id, n]) => [String(id), n])], 'Осередок: не змінювати');
      fill('bk-status', statuses.map((x) => [x.name, x.name]), 'Статус: не змінювати');
    }
  }

  // ---------- Масові дії (адміністратор): кілька справ одразу ----------
  let bulkMode = false, lastList = [];
  const picked = new Set();
  function initBulk() {
    $('cab-bulk-btn').hidden = false;
    document.querySelector('#cab-bulk .bk-admin').hidden = !isAdmin;
    { const m = $('bk-mark'); m.innerHTML = '';
      const o = (v, t) => { const x = document.createElement('option'); x.value = v; x.textContent = t; m.append(x); };
      o('', 'Мітка: не змінювати');
      MARK_NAMES.forEach((n, i) => o('+' + (i + 1), '+ ' + n));
      MARK_NAMES.forEach((n, i) => o('-' + (i + 1), '− зняти ' + n.replace(/а$/, 'у').replace(/я$/, 'ю')));
      o('clear', '− зняти всі мої мітки'); }
    $('cab-bulk-btn').addEventListener('click', () => {
      bulkMode = !bulkMode; picked.clear(); bulkDisarm(); bkMsg('');
      $('cab-bulk-btn').setAttribute('aria-pressed', String(bulkMode));
      render();
    });
    $('cab-sel-page').addEventListener('change', (e) => {
      pageItems().forEach((c) => (e.target.checked ? picked.add(c.id) : picked.delete(c.id))); render();
    });
    $('cab-bulk-page').addEventListener('click', () => { pageItems().forEach((c) => picked.add(c.id)); render(); });
    $('cab-bulk-all').addEventListener('click', () => { lastList.forEach((c) => picked.add(c.id)); render(); });
    $('cab-bulk-none').addEventListener('click', () => { picked.clear(); render(); });
    $('bk-apply').addEventListener('click', applyBulk);
    $('bk-cancel').addEventListener('click', () => { bulkDisarm(); bkMsg(''); });
    ['bk-mark', 'bk-exec', 'bk-resp', 'bk-cell', 'bk-status'].forEach((id) => $(id).addEventListener('change', () => { bulkDisarm(); bkMsg(''); }));
    if (!isAdmin) return;
    $('cab-load-btn').hidden = false;
    $('cab-load-btn').addEventListener('click', openLoad);
    $('cab-load-close').addEventListener('click', () => $('cab-load').close());
  }
  const pageItems = () => lastList.slice((page - 1) * PAGE, page * PAGE);
  function renderBulkBar() {
    $('cab-bulk').hidden = !bulkMode;
    document.querySelector('#cab-table th.cab-sel').hidden = !bulkMode;
    if (!bulkMode) return;
    $('cab-bulk-n').textContent = picked.size;
    $('cab-bulk-total').textContent = lastList.length;
    const pi = pageItems();
    $('cab-sel-page').checked = pi.length > 0 && pi.every((c) => picked.has(c.id));
    if (bulkArmed && !bulkArmed.endsWith('|' + [...picked].sort().join(','))) { bulkDisarm(); bkMsg(''); }
  }
  // оновлення порціями; кожна зміна потрапляє в історію справи (тригер у базі)
  // не чекаємо вічно: якщо сервер не відповів за 30 с — показуємо помилку, а не нескінченне «Зберігаємо…»
  const withTimeout = (p, ms = 30000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  async function updateCases(ids, patch, onStep) {
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await withTimeout(db.from('cases').update(patch).in('id', ids.slice(i, i + 100)));
      if (error) throw error;
      if (onStep) onStep(Math.min(i + 100, ids.length), ids.length);
    }
  }
  // мої мітки для багатьох справ: «+3» — додати жовту, «-3» — зняти, «clear» — зняти всі
  async function bulkMarks(ids, mk, onStep) {
    const up = [], del = [];
    ids.forEach((id) => {
      const cur = new Set(marks.get(id) || []);
      if (mk === 'clear') cur.clear(); else { const n = Number(mk.slice(1)); mk[0] === '+' ? cur.add(n) : cur.delete(n); }
      const colors = [...cur].sort();
      if (colors.length) up.push({ case_id: id, user_id: me, colors, updated_at: new Date().toISOString() }); else if (marks.has(id)) del.push(id);
    });
    let done = 0;
    for (let i = 0; i < up.length; i += 200) {
      const part = up.slice(i, i + 200);
      const { error } = await withTimeout(db.from('case_marks').upsert(part));
      if (error) throw error;
      part.forEach((r) => marks.set(r.case_id, r.colors)); done += part.length; if (onStep) onStep(done, ids.length);
    }
    for (let i = 0; i < del.length; i += 200) {
      const part = del.slice(i, i + 200);
      const { error } = await withTimeout(db.from('case_marks').delete().eq('user_id', me).in('case_id', part));
      if (error) throw error;
      part.forEach((id) => marks.delete(id)); done += part.length; if (onStep) onStep(done, ids.length);
    }
  }
  // Підтвердження — прямо на панелі (без вікна браузера: Chrome інколи тихо блокує такі вікна,
  // і тоді здається, що кнопка «залипла»). Кожен крок пише, що відбувається.
  let bulkArmed = null;
  const bkMsg = (t, bad) => { const m = $('bk-msg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad); };
  function bulkPatch() {
    const v = (id) => $(id).value;
    const patch = {};
    if (v('bk-exec')) patch.executor_id = v('bk-exec') === 'none' ? null : v('bk-exec');
    if (v('bk-resp')) patch.responsible_id = v('bk-resp') === 'none' ? null : v('bk-resp');
    if (v('bk-cell')) patch.cell_id = v('bk-cell') === 'none' ? null : Number(v('bk-cell'));
    if (v('bk-status')) patch.status = v('bk-status');
    return patch;
  }
  function bulkDisarm() {
    bulkArmed = null;
    $('bk-apply').textContent = 'Застосувати'; $('bk-cancel').hidden = true;
  }
  async function applyBulk() {
    const btn = $('bk-apply');
    if (!picked.size) { bkMsg('Спершу позначте справи галочками зліва (або «усі на сторінці»).', true); return; }
    const patch = isAdmin ? bulkPatch() : {};
    const mk = $('bk-mark').value;
    if (!Object.keys(patch).length && !mk) { bkMsg(isAdmin ? 'Оберіть, що змінити: мітку, виконавця, відповідального, осередок чи статус.' : 'Оберіть мітку: поставити чи зняти колір.', true); return; }
    const key = JSON.stringify(patch) + mk + '|' + [...picked].sort().join(',');
    if (bulkArmed !== key) {
      const what = [mk && 'мітку', patch.executor_id !== undefined && 'виконавця', patch.responsible_id !== undefined && 'відповідального', patch.cell_id !== undefined && 'осередок', patch.status && 'статус'].filter(Boolean).join(', ');
      bulkArmed = key;
      btn.textContent = `Так, змінити (${picked.size})`; $('bk-cancel').hidden = false;
      bkMsg(`Змінити ${what} у ${picked.size} справах? Натисніть «Так, змінити» ще раз.`);
      return;
    }
    bulkDisarm();
    btn.disabled = true; btn.textContent = 'Зберігаємо…';
    const n = picked.size;
    bkMsg(`Надсилаємо зміни: 0 з ${n}…`);
    try {
      if (mk) await bulkMarks([...picked], mk, (d, t) => { bkMsg(`Мітки: ${d} з ${t}…`); });
      if (Object.keys(patch).length) await updateCases([...picked], patch, (d, t) => { bkMsg(`Збережено ${d} з ${t}…`); });
      picked.clear(); ['bk-mark', 'bk-exec', 'bk-resp', 'bk-cell', 'bk-status'].forEach((id) => { $(id).value = ''; });
      Persons.toast(`Оновлено справ: ${n}`);
      if (Object.keys(patch).length) { bkMsg(`✓ Оновлено справ: ${n}. Оновлюємо список…`); await load(); } else render();
      bkMsg(`✓ Оновлено справ: ${n}.`);
    } catch (e) {
      console.error(e);
      bkMsg(e.message === 'timeout'
        ? 'Сервер не відповів за 30 с — нічого не змінено або змінено частково. Оновіть сторінку (F5) і перевірте.'
        : 'Не вдалося оновити: ' + (e.message || e.code || 'помилка') , true);
    } finally { btn.textContent = 'Застосувати'; btn.disabled = false; }
  }

  // ---------- Навантаження (адміністратор): хто скільки веде, де просідає ----------
  function openLoad() {
    const open = cases.filter((c) => !isClosed(c));
    const { cells } = Persons.ctx();
    const stat = (keyOf) => {
      const m = new Map();
      open.forEach((c) => {
        const k = keyOf(c); const r = m.get(k) || { all: 0, over: 0, noContact: 0, problem: 0, noExec: 0 };
        r.all++; if (c.next && c.next.overdue) r.over++; if (!contactOf(c) && !isOrphan(c)) r.noContact++;
        if (c.status === 'Проблема') r.problem++; if (!c.executor_id) r.noExec++;
        m.set(k, r);
      });
      return [...m].sort((a, b) => b[1].over - a[1].over || b[1].all - a[1].all);
    };
    const table = (el, rows, nameOf, onPick, withNoExec) => {
      const t = $(el);
      t.innerHTML = `<thead><tr><th></th><th>Відкритих</th><th>Прострочено</th><th>«Проблема»</th><th>Без контактної особи</th>${withNoExec ? '<th>Без виконавця</th>' : ''}</tr></thead><tbody></tbody>`;
      rows.forEach(([k, r]) => {
        const tr = document.createElement('tr'); tr.className = 'is-click';
        tr.innerHTML = `<td></td><td>${r.all}</td><td class="${r.over ? 'n-bad' : ''}">${r.over}</td><td>${r.problem}</td><td class="${r.noContact ? 'n-warn' : ''}">${r.noContact}</td>${withNoExec ? `<td class="${r.noExec ? 'n-warn' : ''}">${r.noExec}</td>` : ''}`;
        tr.children[0].textContent = nameOf(k);
        tr.addEventListener('click', () => { onPick(k); $('cab-load').close(); });
        t.tBodies[0].appendChild(tr);
      });
    };
    const reset = () => { quick = ''; preset = null; ['cab-search', 'cab-status', 'cab-exec', 'cab-resp', 'cab-mark', 'cab-cell', 'cab-region', 'cab-unit', 'cab-dobl', 'cab-dplace', 'cab-mbox', 'cab-kids', 'cab-award', 'cab-from', 'cab-to'].forEach((id) => { $(id).value = ''; }); };
    table('cab-load-exec', stat((c) => c.executor_id || ''), (k) => (k ? staff.get(k) || '(невідомий)' : '— без виконавця —'),
      (k) => { reset(); $('cab-exec').value = k || 'none'; render(); }, false);
    table('cab-load-cell', stat((c) => c.cell_id || 0), (k) => (k ? cells.get(k) || '—' : '— без осередку —'),
      (k) => { reset(); $('cab-cell').value = k ? String(k) : 'none'; render(); }, true);
    $('cab-load').showModal();
  }

  // ---------- Особисті мітки (адміністратор): 5 кольорів, можна кілька або жодної ----------
  function markDots(c) {
    const box = document.createElement('span'); box.className = 'mark-dots';
    const on = new Set(marks.get(c.id) || []);
    MARK_COLORS.forEach((col, i) => {
      const n = i + 1;
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'mark-dot' + (on.has(n) ? ' is-on' : '');
      b.style.setProperty('--mk', col);
      b.title = (on.has(n) ? 'Зняти ' : 'Поставити ') + MARK_NAMES[i] + ' мітку';
      b.setAttribute('aria-pressed', String(on.has(n)));
      b.addEventListener('click', (e) => { e.stopPropagation(); toggleMark(c, n, b); });
      box.appendChild(b);
    });
    return box;
  }
  // Фільтр за мітками: кілька кольорів і «без міток» (АБО); значення — у прихованому полі cab-mark («1,3,none»)
  function initMarkFilter() {
    const list = document.querySelector('#cab-mark-ui .mark-ms-list'); list.innerHTML = '';
    const opt = (val, label, col) => {
      const l = document.createElement('label'); l.className = 'check';
      l.innerHTML = '<input type="checkbox"> <span class="mark-dot"></span> <span></span>';
      l.firstChild.value = val; l.lastChild.textContent = label;
      const dot = l.querySelector('.mark-dot');
      if (col) { dot.style.setProperty('--mk', col); dot.classList.add('is-on'); } else dot.classList.add('is-empty');
      list.appendChild(l);
    };
    MARK_COLORS.forEach((col, i) => opt(String(i + 1), MARK_NAMES[i], col));
    opt('none', 'без міток', null);
    list.addEventListener('change', () => {
      $('cab-mark').value = [...list.querySelectorAll('input:checked')].map((i) => i.value).join(',');
      render();
    });
    document.addEventListener('click', (e) => { const d = $('cab-mark-ui'); if (d.open && !d.contains(e.target)) d.open = false; });
    syncMarkFilter();
    $('cab-reset').addEventListener('click', () => clearFilters());
  }
  const FILTER_IDS = ['cab-search', 'cab-status', 'cab-exec', 'cab-resp', 'cab-mark', 'cab-cell', 'cab-region', 'cab-unit', 'cab-dobl', 'cab-dplace', 'cab-mbox', 'cab-kids', 'cab-award', 'cab-from', 'cab-to'];
  function clearFilters(silent) {
    if (!silent && $('cab-date-clear')) $('cab-date-clear').hidden = true;
    FILTER_IDS.forEach((id) => { const el = $(id); if (el) el.value = ''; });
    quick = ''; preset = null; page = 1;
    syncMarkFilter(); fillDeath();
    if (!silent) render();
  }
  function syncMarkFilter() {
    const ui = $('cab-mark-ui'); if (!ui || ui.hidden) return;
    const sel = new Set($('cab-mark').value.split(',').filter(Boolean));
    ui.querySelectorAll('.mark-ms-list input').forEach((i) => { i.checked = sel.has(i.value); });
    ui.querySelector('.mark-ms-label').textContent = sel.size ? 'Мітки:' : 'Усі мітки';
    const dots = ui.querySelector('.mark-ms-dots'); dots.innerHTML = '';
    // для наочності: без вибору — усі 5 кольорів блідо; з вибором — лише обрані
    MARK_COLORS.forEach((col, i) => {
      if (sel.size && !sel.has(String(i + 1))) return;
      const d = document.createElement('span'); d.className = 'mark-dot' + (sel.size ? ' is-on' : ''); d.style.setProperty('--mk', col); dots.appendChild(d);
    });
    if (sel.has('none')) { const d = document.createElement('span'); d.className = 'mark-dot is-empty'; d.title = 'без міток'; dots.appendChild(d); }
    ui.classList.toggle('is-active', sel.size > 0);
  }

  async function toggleMark(c, n, btn) {
    const cur = new Set(marks.get(c.id) || []);
    cur.has(n) ? cur.delete(n) : cur.add(n);
    const colors = [...cur].sort();
    btn.classList.toggle('is-on', cur.has(n)); btn.setAttribute('aria-pressed', String(cur.has(n)));
    const { error } = colors.length
      ? await db.from('case_marks').upsert({ case_id: c.id, user_id: me, colors, updated_at: new Date().toISOString() })
      : await db.from('case_marks').delete().eq('case_id', c.id).eq('user_id', me);
    if (error) { console.error(error); Persons.toast('Не вдалося зберегти мітку'); btn.classList.toggle('is-on'); return; }
    if (colors.length) marks.set(c.id, colors); else marks.delete(c.id);
    if ($('cab-mark').value) render();
  }

  // ---------- Список ----------
  // Пошук. Одне слово — як раніше: частина ПІБ, ID справи чи телефону.
  // Кілька слів («Богдан Олександр Олександрович») — усі слова мають належати ОДНІЙ людині
  // (військовому або одному з рідних), кожне — окремій частині ПІБ, з її початку
  // («Олександр» не «з’їдає» по батькові «Олександрович», якщо його вже вписано окремо).
  // Якщо є точний збіг усіх слів — показуємо лише точні.
  const norm = (t) => String(t || '').toLowerCase().replace(/[’'ʼ`]/g, '').replace(/\s+/g, ' ');
  const tokens = (p) => norm(fio(p)).split(/[\s-]+/).filter(Boolean);
  // чи можна розкласти слова по різних частинах ПІБ (перебір; слів і частин — до 4–5)
  function fits(words, toks, exact, used = []) {
    if (!words.length) return true;
    const [w, ...rest] = words;
    return toks.some((t, i) => !used.includes(i) && (exact ? t === w : t.startsWith(w)) && fits(rest, toks, exact, [...used, i]));
  }
  function matchCase(c, words, exact) {
    const names = [], other = [];
    words.forEach((w) => (/\d/.test(w) ? other : names).push(w));
    // основний і додаткові телефони («Ще телефон») — бійця й усіх рідних
    const phones = [c.person.phone, ...(c.person.extra_phones || []), ...c.kin.flatMap((k) => [k.person.phone, ...(k.person.extra_phones || [])])].filter(Boolean).join(' ');
    const jid = norm(c.journal_id);
    if (!other.every((w) => { const d = w.replace(/\D/g, ''); return jid.includes(w) || (d.length >= 3 && d.length === w.replace(/[\s()+-]/g, '').length && phones.includes(d)); })) return false;
    if (!names.length) return true;
    return [c.person, ...c.kin.map((k) => k.person)].some((p) => p && fits(names, tokens(p), exact));
  }
  // «200 3150», «200-3150», «пол 12» — це номер справи: шукаємо лише його (не телефони з тими цифрами)
  const jidQuery = (q) => { const m = String(q || '').trim().match(/^(200|300|бзв|пол|вет)\s*[-–—\s]\s*(\d{1,4})$/i); return m ? `${m[1].toUpperCase()}-${m[2].padStart(4, '0')}` : null; };
  let exactMemo = { q: null, n: -1, v: false };
  function matchSearch(c, q) {
    const jq = jidQuery(q); if (jq) return String(c.journal_id).toUpperCase() === jq;
    const words = norm(q).split(' ').filter(Boolean);
    if (words.length === 1 && !/\d/.test(words[0])) {   // одне слово — частина будь-якого ПІБ
      const w = words[0];
      return norm(c.journal_id).includes(w) || [c.person, ...c.kin.map((k) => k.person)].some((p) => p && norm(fio(p)).includes(w));
    }
    if (words.length === 1) return matchCase(c, words, false);
    if (exactMemo.q !== q || exactMemo.n !== cases.length) exactMemo = { q, n: cases.length, v: cases.some((x) => matchCase(x, words, true)) };
    return matchCase(c, words, exactMemo.v);
  }

  // Довантажити лише потрібні завершені справи: знайдені пошуком (пошук робить база) або з моїми мітками
  let closedTimer = null;
  function wantClosed(q, withMarks) {
    clearTimeout(closedTimer);
    closedTimer = setTimeout(async () => {
      const seq = fullSeq, ids = new Set();
      const nq = norm(q);
      const qk = module + '|q|' + nq;
      if (nq && (/\d/.test(nq) || nq.replace(/\s/g, '').length >= 2) && !extraDone.has(qk)) {
        extraDone.add(qk);
        const { data, error } = await db.rpc('search_closed_cases', { p_module: module, p_q: jidQuery(q) || q });
        if (error) { console.error(error); extraDone.delete(qk); }
        (data || []).forEach((r) => ids.add(typeof r === 'string' ? r : Object.values(r)[0]));
      }
      const mk = module + '|marks|' + marks.size;
      if (withMarks && !extraDone.has(mk)) { extraDone.add(mk); marks.forEach((_, id) => ids.add(id)); }
      if (seq !== fullSeq) return;
      const have = new Set(cases.map((c) => c.id));
      const need = [...ids].filter((id) => !have.has(id));
      if (need.length) await addCases(need);
    }, 300);
  }
  async function addCases(ids) {
    const seq = fullSeq, got = [];
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await db.from('cases').select(CASE_SEL).eq('module', module).in('id', ids.slice(i, i + 150));
      if (error) { console.error(error); return; }
      got.push(...(data || []));
    }
    if (seq !== fullSeq || !got.length) return;
    const kin = await fetchKin([...new Set(got.map((c) => c.person_id))]);
    if (seq !== fullSeq) return;
    const have = new Set(cases.map((c) => c.id));
    got.forEach((c) => { if (!have.has(c.id)) { prep(c, kin); cases.push(c); } });
    if ($('cab-case').hidden) render();
  }

  function filtered() {
    const q = $('cab-search').value.trim().toLowerCase();
    const st = $('cab-status').value, ex = $('cab-exec').value, rs = $('cab-resp').value, ce = $('cab-cell').value, rg = $('cab-region').value, un = $('cab-unit').value, dob = $('cab-dobl').value, dpl = $('cab-dplace').value;
    const mkf = new Set($('cab-mark').value.split(',').filter(Boolean));
    const from = $('cab-from').value, to = $('cab-to').value;
    const stSel = $('cab-status').value;
    // вибрано колір мітки — показуємо справи з цією міткою з усіма статусами (і завершені теж)
    const markColors = [...mkf].some((x) => x !== 'none');
    const kf = $('cab-kids').value;
    const af = $('cab-award').value;   // фільтр «Нагороди» — теж серед закритих (нагороди вручають і по архівних справах)   // фільтр «Анкета «Діти»» — шукаємо і серед закритих (розсилки йдуть і їм)
    const mb = $('cab-mbox').value;   // меморіальна скринька — теж серед закритих
    const dgf = !!($('cab-dobl').value || $('cab-dplace').value || mb);   // місце загибелі — шукаємо і серед закритих
    const showClosed = !!preset || quick === 'closed' || !!q || markColors || !!kf || !!af || dgf || statuses.some((s) => s.name === stSel && s.closed);
    if (showClosed && !withClosed && closedTotal) {
      // «Завершені» або завершений статус — потрібні всі; пошук і мітки — лише знайдені / позначені (сервер шукає сам)
      if (quick === 'closed' || kf || af || dgf || statuses.some((s) => s.name === stSel && s.closed)) { withClosed = true; $('cab-status-line').textContent = 'Довантажуємо закриті справи…'; load(); }
      else wantClosed($('cab-search').value.trim(), markColors);
    }
    return cases.filter((c) => {
      if (preset && !preset.ids.has(c.id)) return false;
      if (!showClosed && isClosed(c)) return false;
      if (quick === 'closed' && !isClosed(c)) return false;
      if (from || to) { const d = dateOf(c); if (!d || (from && d < from) || (to && d > to)) return false; }
      if (q && !matchSearch(c, q)) return false;
      if (st && c.status !== st) return false;
      if (ex === 'none' ? c.executor_id : ex && c.executor_id !== ex) return false;
      if (rs === 'none' ? c.responsible_id : rs && c.responsible_id !== rs) return false;
      if (mkf.size) {
        const m = marks.get(c.id) || []; const hit = m.some((x) => mkf.has(String(x)));
        if (!((mkf.has('none') && !m.length) || hit)) return false;
        // завершені справи — лише якщо на них є обрана мітка (а не «без міток»), щоб не висипати тисячі закритих
        if (markColors && isClosed(c) && !hit && !q && !preset && quick !== 'closed' && !statuses.some((s) => s.name === stSel && s.closed)) return false;
      }
      if (kf) { const ks = kidsState(c); if (!ks || ks.k !== kf) return false; }
      if (af && !awardMatch(c, af)) return false;
      if (ce === 'none' ? c.cell_id : ce && String(c.cell_id) !== ce) return false;
      { const r = c.person && c.person.region_id; if (rg === 'none' ? r : rg && String(r) !== rg) return false; }
      if (mb) { const v = (c.vals.memorial_box || '').trim(); if (mb === 'none' ? v : v !== mb) return false; }
      if (dob || dpl) { const g = dgeo.get(c.id); if (dob === 'none' ? g && g.o : dob && (!g || g.o !== dob)) return false; if (dpl && (!g || g.p !== dpl)) return false; }
      { const u = c.person && c.person.mp_unit_id; if (un === 'none' ? u : un && String(u) !== un) return false; }
      if (quick === 'mine' && c.executor_id !== me) return false;
      if (quick === 'overdue' && !(c.next && c.next.overdue)) return false;
      if (quick === 'problem' && !hasProblem(c)) return false;
      if (quick === 'acute' && probState(c) !== 'Гостра') return false;
      if (quick === 'minor' && probState(c) !== 'Незначна') return false;
      if (quick === 'fresh' && !isNew(c)) return false;
      if (quick === 'nocell' && c.cell_id) return false;
      return true;
    });
  }

  // Порядок списку. «Додавання»: час створення справи; для справ з одного імпорту (час однаковий) —
  // дата сповіщення (200) / звернення (300), далі номер справи.
  function sorted(list) {
    const mode = $('cab-sort').value || 'new';
    const reg = (c) => (ui().reg && c.vals[ui().reg]) || '';
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    const num = (c) => Number(String(c.journal_id || '').split('-').pop()) || 0;
    // 200: суворо за номером справи (номери = порядок рядків старого журналу, нові справи — наступні номери)
    const added = module === '200' ? (a, b) => num(a) - num(b)
      : (a, b) => cmp((a.created_at || '').slice(0, 16), (b.created_at || '').slice(0, 16)) || cmp(reg(a), reg(b)) || cmp(a.journal_id, b.journal_id);
    const byDate = (a, b) => { const x = dateOf(a) || '', y = dateOf(b) || ''; return (!x) - (!y) || cmp(y, x); };
    const f = mode === 'old' ? added : mode === 'abc' ? (a, b) => fio(a.person).localeCompare(fio(b.person), 'uk') : mode === 'date' ? byDate : (a, b) => added(b, a);
    const pin = $('cab-pin').checked;
    const ov = (c) => (c.next && c.next.overdue ? 0 : 1);
    return [...list].sort((a, b) => (pin ? ov(a) - ov(b) || (ov(a) === 0 ? a.next.days - b.next.days : 0) : 0) || f(a, b));
  }

  // Скільки не заповнено у справі: важливе (червоне) і решта (жовте) — та сама логіка, що в підказках справи
  function gaps(c) {
    let crit = 0, soft = 0; const p = c.person, k = contactOf(c);
    if (!c.status) crit++; if (!c.executor_id) crit++; if (!c.cell_id) crit++;
    if (k ? !k.person.phone : !isOrphan(c)) crit++;
    Object.values(PERSON_FIELDS[module] || {}).flat().forEach(([key]) => {
      if (key === 'settlement' && module !== 'vet') return;   // місце проживання бійця — довідково, у «незаповнені» не рахуємо
      if (p[key] === null || p[key] === undefined || p[key] === '') (CRIT.has('p-' + key) ? crit++ : soft++);
    });
    defs.forEach((d) => {
      if ((d.section || 'other') === 'head' || c.vals[d.key]) return;
      const base = d.remind_after && c.vals[d.remind_after];
      const overdue = !isClosed(c) && base && /^\d{4}-\d{2}-\d{2}/.test(base) && addDays(base.slice(0, 10), d.remind_days || 0) < today();
      (overdue || CRIT.has('s-' + d.key) ? crit++ : soft++);
    });
    return { crit, soft };
  }
  const PAGE = 100; let page = 1, lastSig = '';

  // Справи без дати, які пройшли б решту фільтрів (тобто «загубилися» саме через період)
  function noDateCount() {
    const f = $('cab-from').value, t = $('cab-to').value; $('cab-from').value = ''; $('cab-to').value = '';
    const n = filtered().filter((c) => !dateOf(c)).length;
    $('cab-from').value = f; $('cab-to').value = t; return n;
  }

  function render() {
    { const r = $('cab-reset'); if (r) r.hidden = !(quick || preset || FILTER_IDS.some((id) => $(id) && $(id).value)); }
    syncMarkFilter();
    const list = sorted(filtered());
    lastList = list;
    const sig = [module, quick, ...['cab-search', 'cab-status', 'cab-exec', 'cab-resp', 'cab-mark', 'cab-cell', 'cab-region', 'cab-unit', 'cab-dobl', 'cab-dplace', 'cab-mbox', 'cab-kids', 'cab-award', 'cab-from', 'cab-to', 'cab-sort'].map((id) => $(id).value), $('cab-pin').checked, preset ? preset.label : ''].join('|');
    if (sig !== lastSig) { page = 1; lastSig = sig; }
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); if (page > pages) page = pages;
    // лічильники швидких фільтрів — з урахуванням усіх інших фільтрів (виконавець, статус, осередок, пошук…)
    const base = (() => { const q0 = quick; quick = ''; try { return filtered().filter((c) => !isClosed(c)); } finally { quick = q0; } })();
    const cnt = (f) => base.filter(f).length;
    // «Завершені»: коли закриті вже завантажені — теж з урахуванням інших фільтрів; до того — загальне число з бази
    const closedN = withClosed ? (() => { const q0 = quick; quick = 'closed'; try { return filtered().length; } finally { quick = q0; } })() : closedTotal;
    $('cq-closed').textContent = closedN; $('cq-closed-btn').hidden = !closedN && quick !== 'closed';
    $('cq-mine').textContent = cnt((c) => c.executor_id === me);
    $('cq-overdue').textContent = cnt((c) => c.next && c.next.overdue);
    $('cq-problem').textContent = cnt(hasProblem);
    { const n = cnt((c) => probState(c) === 'Гостра'); $('cq-acute').textContent = n; $('cq-acute-btn').hidden = !n && quick !== 'acute'; }
    { const n = cnt((c) => probState(c) === 'Незначна'); $('cq-minor').textContent = n; $('cq-minor-btn').hidden = !n && quick !== 'minor'; }
    $('cq-fresh').textContent = cnt(isNew);
    $('cq-fresh-btn').hidden = !cnt(isNew) && quick !== 'fresh';
    $('cq-nocell').textContent = cnt((c) => !c.cell_id);
    document.querySelectorAll('.cab-quick').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.q === quick)));
    $('cab-preset').hidden = !preset; if (preset) $('cab-preset-label').textContent = preset.label;
    const hasDate = !!($('cab-from').value || $('cab-to').value);
    $('cab-date-clear').hidden = !hasDate;
    $('cab-count').textContent = `${list.length} з ${cases.length}` + (closedN && !list.some(isClosed) ? ` · завершених приховано: ${closedN}` : '') + (hasDate ? ` · без дати: ${noDateCount()} (у період не потрапляють)` : '');
    const { cells } = Persons.ctx();
    const color = new Map(statuses.map((s) => [s.name, s.color]));
    const totalStages = defs.filter((d) => (d.section || 'other') !== 'head').length;
    const tb = $('cab-table').tBodies[0];
    tb.innerHTML = '';
    if (!list.length && cases.length) {
      // усе сховали фільтри — кажемо прямо й даємо одну кнопку
      const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 20; td.className = 'cab-empty';
      td.textContent = `Фільтри приховують усі справи (${cases.length}). `;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-link'; b.textContent = 'Скинути фільтри';
      b.onclick = () => clearFilters(); td.appendChild(b); tr.appendChild(td); tb.appendChild(tr);
    }
    list.slice((page - 1) * PAGE, page * PAGE).forEach((c) => {
      const tr = document.createElement('tr');
      tr.dataset.cid = c.id; if (c.id === lastOpened) tr.classList.add('is-last-opened');   // справа, з якої щойно повернулись
      const rec = contactOf(c);
      const filled = defs.filter((d) => (d.section || 'other') !== 'head' && c.vals[d.key]).length;
      const pct = totalStages ? Math.round((filled / totalStages) * 100) : 0;
      tr.innerHTML = `
        <td class="cab-id"></td>
        <td class="cell-name"></td>
        <td class="cab-family"></td>
        <td class="cab-note"><span></span></td>
        <td></td>
        <td><span class="cab-status"></span></td>
        <td class="cab-exec"></td>
        <td class="cab-next"></td>
        <td><span class="cab-progress"><i style="width:${pct}%"></i></span> <span class="muted">${filled}/${totalStages}</span></td>`;
      { const a = document.createElement('a'); a.className = 'row-link'; a.textContent = c.journal_id; tr.children[0].appendChild(tabLink(a, caseHref(c.journal_id), () => openCase(c.id))); }
      { const g = gaps(c); const q = document.createElement('span'); q.className = 'cab-q';
        if (!g.crit && !g.soft) q.innerHTML = '<span class="q-ok" title="Усе заповнено">✓</span>';
        else q.innerHTML = (g.crit ? `<span class="q-pill q-pill-crit" title="Потрібно заповнити: ${g.crit}">${g.crit}</span>` : '') + (g.soft ? `<span class="q-pill q-pill-warn" title="Бажано заповнити: ${g.soft}">${g.soft}</span>` : '');
        tr.children[0].append(document.createElement('br'), q);
        const cr = createdOf(c); if (cr) { const s = document.createElement('span'); s.className = 'cab-created muted'; s.textContent = cr.short; s.title = cr.full; tr.children[0].append(document.createElement('br'), s); } }
      { const a = document.createElement('a'); a.className = 'row-link'; a.textContent = fio(c.person); tr.children[1].appendChild(tabLink(a, caseHref(c.journal_id), () => openCase(c.id))); }
      { const p = c.person; const lines = [];
        // 200: народження й загибель — одним рядком, поховання — окремим
        if (module === '200') { const b = [p.birth_date && 'н. ' + fmt(p.birth_date), p.death_date && 'заг. ' + fmt(p.death_date)].filter(Boolean).join(' · '); if (b) lines.push(b); }
        const d = dateOf(c); if (d && module !== 'vet') lines.push(ui().dateWord + ' ' + fmt(d));
        lines.forEach((t) => { const m = document.createElement('span'); m.className = 'muted cab-date'; m.textContent = t; tr.children[1].append(document.createElement('br'), m); }); }
      tr.children[1].append(document.createElement('br'), markDots(c));
      if (awardsOf(c).length) { const b = document.createElement('span'); b.className = 'cab-award-mark'; b.textContent = '🎖 ' + awardsChip(c); b.title = 'Нагороди:\n' + awardsText(c); tr.children[1].append(' ', b); }
      if (isNew(c)) { const b = document.createElement('span'); b.className = 'cab-new-mark'; b.textContent = 'нова'; b.title = 'Справу передано у ваш осередок'; tr.children[1].append(' ', b); }
      tr.children[2].innerHTML = rec ? '<span></span><br><span class="muted"></span>' : (isOrphan(c) ? `<span class="muted">${noFamText(c)}</span>` : '<span class="muted">родину не встановлено</span>');
      if (rec) {
        tr.children[2].firstChild.textContent = `${rec.relation_degree}: ${fio(rec.person)}` + (c.kin.length > 1 ? ` (+${c.kin.length - 1})` : '');
        tr.children[2].lastChild.textContent = V.formatPhone(rec.person.phone) || 'без телефону';
        { const cl = callLink(rec.person.phone); if (cl) tr.children[2].append(' ', cl); }
      }
      { const n = String(c.person.comment || '').trim(); const el = tr.children[3].firstChild;
        el.textContent = n; if (n) tr.children[3].title = n; else tr.children[3].innerHTML = '<span class="muted">—</span>'; }
      tr.children[4].textContent = cells.get(c.cell_id) || '—';
      { const rn = c.person && Persons.ctx().regions.get(c.person.region_id);
        if (rn && rn !== cells.get(c.cell_id)) { const m = document.createElement('span'); m.className = 'muted cab-date'; m.textContent = 'рег.: ' + rn; tr.children[4].append(document.createElement('br'), m); } }
      const sp = tr.children[5].firstChild;
      sp.textContent = c.status || '—';
      const col = statusColor(c.status, color.get(c.status));
      sp.style.setProperty('--st', col); sp.style.color = inkFor(col);
      { const ps = probState(c);
        if (ps) {
          const acute = ps === 'Гостра'; if (acute) tr.classList.add('cab-acute');
          const pb = document.createElement('span'); pb.className = 'cab-prob ' + (acute ? 'is-acute' : 'is-minor');
          pb.textContent = acute ? '⚠ Гостра проблема' : 'Незначна проблема';
          const txt = String(c.vals.problems || '').trim(); if (txt) pb.title = txt;
          tr.children[5].append(document.createElement('br'), pb);
          if (acute) { const d = document.createElement('span'); d.className = 'cab-prob-dot'; d.title = 'Гостра проблема' + (txt ? ': ' + txt : ''); tr.children[1].prepend(d); }
        } }
      tr.children[6].textContent = staff.get(c.executor_id) || (c.vals.executor_legacy ? `(${c.vals.executor_legacy})` : '—');
      { const r = staff.get(c.responsible_id) || (c.vals.responsible ? `(${c.vals.responsible})` : '');
        if (r) { const m = document.createElement('span'); m.className = 'muted cab-resp-line'; m.textContent = 'відп.: ' + r; tr.children[6].append(document.createElement('br'), m); } }
      if (c.next) {
        tr.children[7].innerHTML = '<span></span><br><span class="due-tag"></span>';
        tr.children[7].firstChild.textContent = c.next.label;
        tr.children[7].lastChild.textContent = dueText(c.next); tr.children[7].lastChild.classList.add('due-' + c.next.level);
        tr.classList.add('row-' + c.next.level);
      } else tr.children[7].textContent = '—';
      if (bulkMode) {
        const td = document.createElement('td'); td.className = 'cab-sel';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = picked.has(c.id);
        cb.setAttribute('aria-label', 'Вибрати справу ' + c.journal_id);
        td.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => { cb.checked ? picked.add(c.id) : picked.delete(c.id); renderBulkBar(); });
        td.appendChild(cb); tr.prepend(td);
        if (picked.has(c.id)) tr.classList.add('is-picked');
      }
      tr.addEventListener('click', () => openCase(c.id));
      tb.appendChild(tr);
    });
    renderBulkBar();
    // сторінки по 100
    const pg = $('cab-pager'); pg.hidden = pages <= 1; pg.innerHTML = '';
    if (pages > 1) {
      const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
      let html = `<button type="button" class="pg-btn" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Попередня сторінка">‹</button>`, prev = 0;
      nums.forEach((n) => { if (n - prev > 1) html += '<span class="pg-gap">…</span>'; html += `<button type="button" class="pg-btn${n === page ? ' is-current' : ''}" data-page="${n}" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`; prev = n; });
      html += `<button type="button" class="pg-btn" data-page="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Наступна сторінка">›</button>`;
      html += `<span class="pg-info">${(page - 1) * PAGE + 1}–${Math.min(list.length, page * PAGE)} з ${list.length}</span>`;
      pg.innerHTML = html;
    }
    $('cab-empty').hidden = list.length > 0;
    renderToday();
    renderMyLists();
  }

  // ---------- Справа ----------
  const SECTIONS = {
    '200': [['person', 'Особа'], ['notice', 'Сповіщення'], ['family', 'Родина'], ['burial', 'Поховання'], ['support', 'Супровід'], ['awards', 'Нагороди і юридичне'], ['problems', 'Проблеми'], ['docs', 'Документи'], ['other', 'Інше']],
    '300': [['person', 'Особа'], ['treat', 'Лікування'], ['docs', 'Документи'], ['family', 'Родина'], ['awards', 'Нагороди'], ['problems', 'Проблеми'], ['other', 'Інше']],
    bzv: [['person', 'Особа'], ['notice', 'Сповіщення'], ['search', 'Пошук'], ['family', 'Родина'], ['awards', 'Нагороди'], ['problems', 'Проблеми'], ['docs', 'Документи'], ['other', 'Інше']],
    pol: [['person', 'Особа'], ['release', 'Звільнення'], ['treat', 'Реінтеграція і лікування'], ['docs', 'Документи'], ['family', 'Родина'], ['awards', 'Нагороди'], ['problems', 'Проблеми'], ['other', 'Інше']],
    vet: [['person', 'Особа'], ['state', 'Стан і інвалідність'], ['family', 'Родина'], ['awards', 'Нагороди'], ['problems', 'Проблеми'], ['docs', 'Документи'], ['other', 'Інше']]
  };
  // Поля особи, які редагуються у справі й одразу потрапляють у картку реєстру
  const PERSON_FIELDS = {
    '200': {
      person: [['last_name', 'Прізвище'], ['first_name', 'Ім’я'], ['patronymic', 'По батькові'], ['callsign', 'Позивний'], ['birth_date', 'Дата народження', 'date'],
        ['death_date', 'Дата загибелі', 'date'], ['military_unit_code', 'Військова частина', 'code'], ['mp_unit_id', 'Бригада', 'unit'], ['region_id', 'Регіон (область)', 'region']],
      // «Місце проживання» бійця в 200 не показуємо: з журналу там та сама адреса, що в родича (працюємо з адресою в «Родині»)
      burial: [['burial_place', 'Місце поховання'], ['burial_date', 'Дата поховання', 'date']]
    },
    '300': {
      person: [['last_name', 'Прізвище'], ['first_name', 'Ім’я'], ['patronymic', 'По батькові'], ['callsign', 'Позивний'], ['birth_date', 'Дата народження', 'date'],
        ['phone', 'Номер телефону', 'phone'], ['military_unit_code', 'Військова частина', 'code'], ['mp_unit_id', 'Бригада', 'unit'], ['region_id', 'Регіон (область)', 'region'],
        ['wound_date', 'Дата поранення', 'date'], ['settlement', 'Місце проживання']]
    },
    bzv: {
      person: [['last_name', 'Прізвище'], ['first_name', 'Ім’я'], ['patronymic', 'По батькові'], ['callsign', 'Позивний'], ['birth_date', 'Дата народження', 'date'],
        ['military_unit_code', 'Військова частина', 'code'], ['mp_unit_id', 'Бригада', 'unit'], ['region_id', 'Регіон (область)', 'region'], ['settlement', 'Місце проживання']]
    },
    pol: {
      person: [['last_name', 'Прізвище'], ['first_name', 'Ім’я'], ['patronymic', 'По батькові'], ['callsign', 'Позивний'], ['birth_date', 'Дата народження', 'date'],
        ['phone', 'Номер телефону', 'phone'], ['military_unit_code', 'Військова частина', 'code'], ['mp_unit_id', 'Бригада', 'unit'], ['region_id', 'Регіон (область)', 'region'],
        ['settlement', 'Місце проживання']]
    },
    vet: {
      person: [['last_name', 'Прізвище'], ['first_name', 'Ім’я'], ['patronymic', 'По батькові'], ['callsign', 'Позивний'], ['birth_date', 'Дата народження', 'date'],
        ['phone', 'Номер телефону', 'phone'], ['military_unit_code', 'Військова частина', 'code'], ['mp_unit_id', 'Бригада', 'unit'], ['region_id', 'Регіон (область)', 'region'],
        ['settlement', 'Місце проживання']]
    }
  };
  // «Сирота» / «Нема родини» — позначка у справі 200 замість контактної особи (case_values.no_family)
  // Тимчасово вимкнено (10.11.2026): команда узгоджує, як правильно. Увімкнути — NO_FAMILY_ON = true.
  const NO_FAMILY_ON = false;
  // «📵 Рідних немає — дзвінки не потрібні» (case_values.no_calls = дата): дзвінки й нагадування про них вимкнено, контактна особа не вимагається
  const noCalls = (c) => !!(c && c.vals && c.vals.no_calls);
  const isOrphan = (c) => !c.kin.length && (noCalls(c) || (NO_FAMILY_ON && !!(c.vals && c.vals.no_family)));
  const noFamText = (c) => (noCalls(c) ? 'рідних немає — дзвінків немає' : c.vals && c.vals.no_family === 'нема родини' ? 'нема родини' : 'сирота');
  const P_LABELS = Object.fromEntries([['no_family', 'Рідних немає (сирота / нема родини)'], ['no_calls', 'Рідних немає — дзвінки вимкнено'], ['p_comment', 'Примітки'], ['p_burial_point', 'Точка поховання (координати)'], ...Object.values(PERSON_FIELDS).flatMap((m) => Object.values(m).flat()).map(([k, l]) => ['p_' + k, l])]);
  const UNIT_CODES = ['А0216', 'А0878', 'А1275', 'А1325', 'А1965', 'А2062', 'А2611', 'А2613', 'А2777', 'А2802', 'А3821', 'А4210', 'А4217', 'А4548', 'А4635', 'А4656', 'А4765', 'А4822', 'А4916', 'А4935', 'А5025', 'А5074', 'А5105', 'А7053', 'А7382'];
  const unitCodes = () => [...new Set([...UNIT_CODES, ...cases.map((c) => c.person.military_unit_code).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'uk'));
  let tab = 'all';
  // Телефон: рівно 10 цифр після 0 (або +380…); помилку показуємо біля поля й не зберігаємо
  function phoneOf(el) {
    const raw = el.value.trim(); const r = V.normalizePhone(raw);
    let hint = el.parentElement.querySelector('.field-err');
    if (!hint) { hint = document.createElement('span'); hint.className = 'field-err'; el.after(hint); }
    const bad = raw && !r.value;
    el.classList.toggle('is-bad', !!bad);
    hint.textContent = bad ? `Невірний номер (${raw.replace(/\D/g, '').length} цифр) — не збережено. Приклад: 050 123 45 67` : (r.warning || '');
    if (bad) { Persons.toast('Телефон введено з помилкою — не збережено'); el.focus(); return undefined; }
    return r.value;
  }
  // Телефони всередині тексту («черговий 050 123 45 67»): неправильний номер не зберігаємо
  function phonesInText(el) {
    const ex = V.extractPhones(el.value); const phones = ex.phones;
    // «схоже на телефон»: починається з +, 0, 380 чи 80 і має від 9 цифр (дати й номери наказів не чіпаємо)
    const bad = ex.bad.filter((r) => /^(\+|0|380|80)/.test(r.trim()) && r.replace(/\D/g, '').length >= 9);
    let hint = el.parentElement.querySelector('.field-err');
    if (!hint) { hint = document.createElement('span'); hint.className = 'field-err'; el.after(hint); }
    el.classList.toggle('is-bad', bad.length > 0);
    hint.textContent = bad.length ? `Невірний номер: ${bad.join(', ')} — не збережено. Приклад: 050 123 45 67, іноземний — з «+»` : (phones.map((p) => p.warning).filter((w) => w && /ноземн/.test(w))[0] || '');
    if (bad.length) { Persons.toast('Телефон введено з помилкою — не збережено'); el.focus(); return false; }
    return true;
  }
  const nm = (x) => V.normalizeName(x).value || null;
  const badName = (...xs) => { const e = xs.map((x) => V.normalizeName(x).error).find(Boolean); if (e) Persons.toast('ПІБ: ' + e); return !!e; };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const openPerson = (id) => { returnTo = current ? current.id : null; document.querySelector('.tab[data-tab="registry"]').click(); Persons.openForm(id); };
  const secDefs = (sec) => defs.filter((d) => (d.section || 'other') === sec);
  const contactOf = (c) => c.kin.find((k) => k.person.id === c.contact_person_id) || c.kin[0] || null;

  async function openCase(id, noPush) {
    setBackLabel();
    current = cases.find((c) => c.id === id);
    if (!current) return;
    // запам’ятати місце в списку справ, щоб після «Назад» повернутись туди ж (а не на початок)
    if (!$('cab-list').hidden) listY = window.scrollY;
    lastOpened = id;
    $('cab-list').hidden = true; $('cab-case').hidden = false;
    if (!noPush) history.pushState({ view: 'case' }, '');
    window.scrollTo(0, 0);
    tab = 'all';
    const c = current, p = c.person;
    keep('cab_case', c.journal_id);           // після F5 відкриємо цю ж справу
    { // позначка «переглянуто» — при КОЖНОМУ відкритті (не частіше разу на 5 хв): так сповіщення «Вас призначено» зникає, щойно справу відкрили
      const was = seen.get(c.id), now = Date.now();
      if (isNew(c) || !was || now - new Date(was).getTime() > 5 * 60 * 1000) { const at = new Date().toISOString(); seen.set(c.id, at); db.from('case_seen').upsert({ case_id: c.id, user_id: me, seen_at: at }, { onConflict: 'user_id,case_id' }).then(() => badge()); }
    }
    $('case-link').onclick = () => copyLink(`?case=${encodeURIComponent(c.journal_id)}`, `Посилання на справу ${c.journal_id} скопійовано`);
    { const b = $('case-open-person'); if (b.tagName === 'A') { b.href = personHref(p.id); } else tabLink(b, personHref(p.id), () => openPerson(current.person.id)); }

    const sSel = $('case-status'); sSel.innerHTML = '';
    statuses.forEach((s) => sSel.add(new Option(s.name, s.name)));
    if (c.status && !statuses.some((s) => s.name === c.status)) sSel.add(new Option(c.status, c.status));
    sSel.value = c.status || '';
    const staffSel = (id, val, empty) => {
      const sel = $(id); sel.innerHTML = `<option value="">${empty}</option>`;
      [...staff].forEach(([uid, n]) => sel.add(new Option(n, uid)));
      sel.value = val || ''; return sel;
    };
    const eSel = staffSel('case-exec', c.executor_id, '— не призначено —');
    const rSel = staffSel('case-resp', c.responsible_id, '— не вказано —');
    const cSel = $('case-cell'); cSel.innerHTML = '<option value="">— не вказано —</option>';
    [...Persons.ctx().cells].forEach(([cid, n]) => cSel.add(new Option(n, cid)));
    cSel.value = c.cell_id || '';
    cSel.disabled = !!acc().readOnly;   // осередок змінюють і оператори (у чужий — з підтвердженням)
    sSel.onchange = () => saveCase({ status: sSel.value });
    eSel.onchange = () => saveCase({ executor_id: eSel.value || null });
    rSel.onchange = () => saveCase({ responsible_id: rSel.value || null });
    cSel.onchange = () => saveCase({ cell_id: cSel.value ? Number(cSel.value) : null });
    $('case-take').onclick = () => { eSel.value = me; saveCase({ executor_id: me }); };
    renderHelpers();
    $('case-history-box').open = window.matchMedia('(min-width: 961px)').matches;   // на телефоні історію згорнуто
    const legacy = [c.vals.executor_legacy && `${ui().exec} — ${c.vals.executor_legacy}`, c.vals.responsible && `відповідальний — ${c.vals.responsible}`].filter(Boolean);
    $('case-legacy').textContent = legacy.length ? `Як було в журналі: ${legacy.join('; ')}` : '';
    // спершу прибираємо вміст попередньої справи — щоб за будь-якого збою не бачити чужі примітки / історію
    $('case-notes').innerHTML = ''; $('case-history').innerHTML = '<li class="muted">Завантаження…</li>'; $('case-history').dataset.case = c.id;
    safe('renderHead', renderHead);
    safe('renderStages', renderStages);
    safe('casePending', () => showCasePending(c));   // конфлікти змін, зроблених без зв’язку
    loadHistory();
  }

  function renderHead() {
    const c = current; if (!c) return; const p = c.person;
    $('case-title').textContent = fio(p) + (p.callsign ? ` «${p.callsign}»` : '');
    const sub = $('case-sub');
    sub.textContent = `${c.journal_id} · ${ui().word}`;
    { const cr = createdOf(c); if (cr) sub.append(' · ' + cr.full); }
    if (p.death_date) { const d = document.createElement('b'); d.className = 'death-date'; d.textContent = `дата смерті ${fmt(p.death_date)}`; sub.append(' · ', d); }
    sub.append((p.burial_date ? ` · поховання ${fmt(p.burial_date)}` : '') +
      (p.wound_date ? ` · поранення ${fmt(p.wound_date)}` : '') + (c.next ? ` · далі: ${c.next.label}, ${dueText(c.next)}` : ''));
    $('case-take').hidden = c.executor_id === me;
    const box = $('case-contact'); const k = contactOf(c);
    // посилання на папку з документами (поле типу «посилання» з «Налаштування полів»)
    const docsLink = () => {
      const d = defs.find((x) => x.kind === 'link' && safeUrl(c.vals[x.key]));
      if (!d) return;
      const a = document.createElement('a');
      a.className = 'case-docs'; a.href = c.vals[d.key]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '📁 Документи'; a.title = d.label;
      box.append(' · ', a);
    };
    if (!k && isOrphan(c)) { box.innerHTML = '<span class="muted">Контактна особа:</span> <b></b>'; box.querySelector('b').textContent = noFamText(c); docsLink(); return; }
    if (!k) { box.innerHTML = '<span class="muted">Контактну особу не вказано — додайте рідних у розділі «Родина» або позначте «Родини немає».</span>'; docsLink(); return; }
    box.innerHTML = '<span class="muted">Контактна особа:</span> <button type="button" class="btn-link case-contact-name" title="Відкрити картку в реєстрі"></button> <span class="muted"></span> <b class="case-phone"></b>';
    box.children[1].textContent = fio(k.person);
    tabLink(box.children[1], personHref(k.person.id), () => openPerson(k.person.id));
    box.children[2].textContent = `(${k.relation_degree})`;
    box.children[3].textContent = k.person.phone ? V.formatPhone(k.person.phone) : 'без телефону';
    { const cl = callLink(k.person.phone); if (cl) box.children[3].after(' ', cl); }
    docsLink();
  }

  function renderHelpers() {
    const c = current; const box = $('case-helpers');
    const names = (c.helper_ids || []).map((u) => staff.get(u)).filter(Boolean);
    box.innerHTML = `<summary></summary><div class="case-helpers-list"></div>`;
    box.firstChild.textContent = names.length ? names.join(', ') : '— ніхто —';
    [...staff].forEach(([uid, n]) => {
      if (uid === c.executor_id) return;
      const l = document.createElement('label');
      l.innerHTML = '<input type="checkbox"> <span></span>';
      l.lastChild.textContent = n;
      l.firstChild.checked = (c.helper_ids || []).includes(uid);
      l.firstChild.onchange = async () => {
        const set = new Set(c.helper_ids || []); l.firstChild.checked ? set.add(uid) : set.delete(uid);
        await saveCase({ helper_ids: [...set] });
        box.firstChild.textContent = (c.helper_ids || []).map((u) => staff.get(u)).filter(Boolean).join(', ') || '— ніхто —';
      };
      box.lastChild.appendChild(l);
    });
  }

  function closeCase(fromPop) {
    $('cab-case').hidden = true; $('cab-list').hidden = false;
    current = null; keep('cab_case', null);
    if (!fromPop && history.state && history.state.view === 'case') history.back();
    render();
    // справу відкрили зі «Списку» — повертаємось у той самий список і на те саме місце
    const r = window.__caseReturn; window.__caseReturn = null; setBackLabel();
    if (r && r.tab === 'lists') { document.querySelector('.tab[data-tab="lists"]').click(); restoreScroll(r.y || 0, null); return; }
    // назад у список справ — на те саме місце; рядок справи, з якої повернулись, підсвічено
    restoreScroll(listY, `#cab-list tr[data-cid="${lastOpened}"]`);
  }
  // Повернути прокрутку, коли список уже домалювався (він може перемальовуватись після дозавантаження):
  // кілька секунд підтягуємо сторінку на потрібне місце, доки людина сама не почне гортати
  function restoreScroll(y, rowSel) {
    if (y == null && !rowSel) return;
    let stop = false, n = 0;
    const quit = () => { stop = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((ev) => window.addEventListener(ev, quit, { once: true, passive: true }));
    const tick = () => {
      if (stop || ++n > 60) return;
      const row = rowSel ? document.querySelector(rowSel) : null;
      const tall = document.documentElement.scrollHeight - window.innerHeight;
      if (y != null && tall >= y - 5) { if (Math.abs(window.scrollY - y) > 5) window.scrollTo(0, y); }
      else if (row) row.scrollIntoView({ block: 'center' });
      setTimeout(tick, 120);
    };
    requestAnimationFrame(tick);
  }
  function setBackLabel() {
    const r = window.__caseReturn;
    const t = r && r.tab === 'lists' ? '← Назад до списку' + (r.name ? ` «${r.name}»` : '') : 'Назад до справ';
    $('cab-back').textContent = t; $('cab-back2').textContent = t;
  }

  // Одне поле: {id,label,kind,options,value,hint,state,onSave}
  const safeUrl = (u) => /^https?:\/\/\S+$/i.test(String(u || '').trim());
  // «Контакти підрозділу»: варіанти з усіх справ (без дублів), ті, що з тієї ж в/ч, — першими. Кеш на 2 хв.
  let ucCache = { key: null, t: 0 };
  async function unitContactList(p) {
    let dl = document.getElementById('dl-unit-contacts');
    if (!dl) { dl = document.createElement('datalist'); dl.id = 'dl-unit-contacts'; document.body.appendChild(dl); }
    const key = (p.military_unit_code || '') + '|' + (p.mp_unit_id || '');
    if (ucCache.key === key && Date.now() - ucCache.t < 120000) return;
    ucCache = { key, t: Date.now() };
    const { data, error } = await db.rpc('unit_contact_options', { p_unit_code: p.military_unit_code || null, p_mp: p.mp_unit_id || null });
    if (error) { console.error(error); ucCache.key = null; return; }
    dl.innerHTML = '';
    (data || []).forEach((r) => { const o = document.createElement('option'); o.value = r.value; if (r.same_unit) o.label = 'ця ж в/ч'; dl.appendChild(o); });
  }
  function fieldEl(f) {
    const wrap = document.createElement('div');
    wrap.className = 'stage' + (f.cls ? ' ' + f.cls : '') + (f.id.endsWith('p-death_date') ? ' is-death' : '');
    const id = 'cf-' + f.id; const v = f.value ?? '';
    let control;
    if (f.kind === 'date') control = `<input id="${id}" type="date" value="${/^\d{4}-\d{2}-\d{2}/.test(v) ? String(v).slice(0, 10) : ''}">`;
    else if (f.kind === 'list' || f.kind === 'bool') {
      const base = f.kind === 'bool' ? ['Так', 'Ні'] : (f.options || []);
      const opts = [...new Set([...base, ...(v && !base.includes(v) ? [v] : [])])];
      control = `<select id="${id}"><option value=""></option>${opts.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
    } else if (f.kind === 'map') {
      control = `<select id="${id}"><option value=""></option>${[...f.options].map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select>`;
    } else if (f.kind === 'link') {
      control = `<span class="link-field"><input id="${id}" type="url" inputmode="url" placeholder="https://drive.google.com/…"><a class="link-open" target="_blank" rel="noopener" hidden>Відкрити ↗</a></span>`;
    } else if (f.kind === 'line' || f.kind === 'phone') control = `<input id="${id}" type="${f.kind === 'phone' ? 'tel' : 'text'}"${f.list ? ` list="${f.list}" autocomplete="off"` : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>`;
    else control = `<textarea id="${id}" rows="1"></textarea>`;
    wrap.innerHTML = `<label for="${id}"></label>${control}<p class="stage-hint"></p>`;
    wrap.querySelector('label').textContent = f.label;
    { const lab = wrap.querySelector('label');
      if (f.kind === 'phone') { const cl = V.callLink(v); if (cl) lab.append(' ', cl); }
      else if ((f.kind === 'line' || f.kind === 'text') && v) lab.append(V.callLinks(v)); }
    const el = wrap.querySelector('#' + id);
    if (f.kind !== 'date') el.value = f.kind === 'phone' ? (V.formatPhone(v) || '') : String(v);
    if (f.kind === 'link') { const a = wrap.querySelector('.link-open'); if (safeUrl(v)) { a.href = v; a.hidden = false; } }
    if (f.hint) { wrap.querySelector('.stage-hint').textContent = f.hint; wrap.classList.add(f.state || 'is-due'); }
    if (f.extra) wrap.appendChild(f.extra);
    if (f.onFocus) { el.addEventListener('focus', f.onFocus); if (document.activeElement === el) f.onFocus(); }
    if (v !== '' && v != null) wrap.classList.add('is-done');
    if (f.kind === 'date') {
      // поки рік набирається («2» → 0002, «20» → 0020) браузер уже вважає дату повною — не зберігаємо, чекаємо 4 цифри
      const okYear = () => !el.value || Number(el.value.slice(0, 4)) >= 1900;
      el.addEventListener('change', () => { if (okYear()) f.onSave(el.value.trim(), el); });
      el.addEventListener('blur', () => {
        if (okYear()) return;
        Persons.toast('Рік має бути з чотирьох цифр, наприклад 2026');
        el.value = /^\d{4}-\d{2}-\d{2}/.test(v) ? String(v).slice(0, 10) : '';
      });
    } else el.addEventListener('change', () => f.onSave(el.value.trim(), el));
    if (f.oneLine && el.tagName === 'TEXTAREA') {
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
      el.addEventListener('input', () => { if (/\n/.test(el.value)) el.value = el.value.replace(/\s*\n\s*/g, ' '); });
    }
    if (el.tagName === 'TEXTAREA') {
      const grow = () => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
      el.addEventListener('input', grow); setTimeout(grow);
    }
    return wrap;
  }

  function sectionFields(sec) {
    const c = current || shownCase; if (!c) return [];
    const p = c.person; const { units, regions } = Persons.ctx();
    const out = [];
    ((PERSON_FIELDS[module] || {})[sec] || []).forEach(([key, label, type]) => {
      const kind = type === 'code' ? 'list' : type === 'date' ? 'date' : type === 'unit' || type === 'region' ? 'map' : type === 'phone' ? 'phone' : key === 'comment' || key === 'burial_place' ? 'text' : 'line';
      const wideLine = key === 'burial_place';   // довга адреса — на всю ширину, у кілька рядків, але без Enter
      out.push({ id: 'p-' + key, label, kind, wide: wideLine, oneLine: wideLine, cls: wideLine ? 'stage-wide' : '', options: type === 'code' ? unitCodes() : type === 'unit' ? units : type === 'region' ? regions : null,
        value: p[key], onSave: (val, el) => savePerson(key, val, type, el),
        extra: key === 'burial_place' && window.BurialMap ? BurialMap.placeLine(p, { cellId: c.cell_id, journalId: c.journal_id, onChange: () => { refreshStages(); loadHistory(); }, onDriver: module === '200' ? (link) => openDriverMsg(link) : null }) : null });
    });
    secDefs(sec).forEach((d) => {
      const v = c.vals[d.key] ?? ''; const f = { id: 's-' + d.key, label: d.label, kind: d.kind === 'text' ? 'text' : d.kind, options: d.options, value: v,
        onSave: (val, el) => {
          if (d.kind === 'link' && val && !safeUrl(val)) { Persons.toast('Вставте повне посилання, що починається з https://'); el.value = v; return; }
          if (/контакт/i.test(d.label) && !phonesInText(el)) return; saveValue(d.key, val);
          if (d.key === 'unit_contacts') ucCache.key = null;   // новий контакт — одразу в списку
        } };
      if (d.key === 'unit_contacts') {   // випадний список з уже внесених контактів (спершу — з тієї ж в/ч) + можна вписати новий
        f.kind = 'line'; f.list = 'dl-unit-contacts'; f.placeholder = 'Оберіть зі списку або впишіть новий контакт';
        f.onFocus = () => unitContactList(p);
      }
      if (d.key === 'kids_form_filled' && v) { f.label = '✅ ' + d.label; f.cls = 'is-kids-filled'; }   // одразу видно: анкету заповнено
      if (d.key === 'kids_form_sent') {   // кнопка «Анкета «Діти» → WhatsApp» + стан відстеження
        f.extra = kidsFormEl(c);
        const ks = kidsState(c), cl = isClosed(c);
        if (ks.k === 'none' && noCalls(c)) { f.hint = '📵 Рідних немає — анкету надсилати нікому'; f.state = 'is-info'; }
        else if (ks.k === 'none' && !cl) {
          const due = ks.due;
          const src = module === '300' ? 'через 30 днів після поранення' : module === 'pol' ? 'через 30 днів після звільнення'
            : c.person.burial_date ? 'через 30 днів після поховання' : c.vals.call3 ? 'після третього дзвінка' : 'через 2 місяці після сповіщення';
          if (due && due >= KIDS_FROM) { f.hint = `📨 Надішліть родині анкету «Діти» (${src}) — до ${fmt(due)}`; f.state = due < today() ? 'is-overdue' : 'is-due'; }
          else if (due) { f.hint = '📨 Анкету «Діти» цій родині ще не надсилали'; f.state = 'is-due'; }
          else { f.hint = '📨 Анкету «Діти» ще не надсилали — можна надіслати кнопкою нижче'; f.state = 'is-info'; }
        } else if (ks.k === 'wait1') { f.hint = `⏳ Надіслано ${fmt(ks.sent)} (${ks.n} дн. тому) — чекаємо відповідь до ${fmt(ks.due)}`; f.state = 'is-kids-wait'; }
        else if (ks.k === 'repeat') { f.hint = `🔁 Не заповнили за ${ks.n} дн. — надішліть анкету повторно (кнопка нижче)`; f.state = cl ? 'is-due' : 'is-kids-repeat'; }
        else if (ks.k === 'wait2') { f.hint = `⏳ Повторно надіслано ${fmt(ks.resent)} — чекаємо до ${fmt(ks.due)}. Якщо не заповнять — більше не надсилаємо`; f.state = 'is-kids-wait'; }
        else if (ks.k === 'nokids') { f.hint = `🚫 Родина відповіла, що дітей немає / не актуально (${fmt(ks.date)}) — більше не надсилаємо`; f.state = 'is-kids-dnd'; }
        else if (ks.k === 'dnd') { f.hint = `🔕 Не турбувати: анкету надсилали двічі (${fmt(ks.sent)}, ${fmt(ks.resent)}) — не заповнили. Більше не надсилаємо`; f.state = 'is-kids-dnd'; }
      }
      if (d.key === 'solutions' && !v && c.vals.problem_state === 'Вирішена') { f.hint = 'Проблему позначено «Вирішена» — опишіть, як вирішено'; f.state = 'is-due'; }
      if (d.key === 'problem_state' && !v && String(c.vals.problems || '').trim()) { f.hint = 'Оцініть стан проблеми'; f.state = 'is-due'; }
      if (noCalls(c) && /^call/.test(d.key) && !v) { f.hint = '📵 Дзвінки вимкнено: рідних немає'; f.state = 'is-info'; }
      else if (!isClosed(c) && d.remind_after && !v && c.vals[d.remind_after] && /^\d{4}-\d{2}-\d{2}/.test(c.vals[d.remind_after])) {
        const due = addDays(c.vals[d.remind_after].slice(0, 10), d.remind_days || 0);
        f.hint = `Потрібно до ${fmt(due)}`; f.state = due < today() ? 'is-overdue' : 'is-due';
      }
      out.push(f);
    });
    return out;
  }
  const isFilled = (f) => f.value !== '' && f.value != null;

  // Після збереження поля справу перемальовуємо НЕ одразу, якщо оператор уже пише в іншому полі цієї справи:
  // інакше перемальовка стирала б набраний текст і збивала курсор («підвисання»). Перемальовуємо, щойно він вийде з полів.
  let stagesPending = false;
  const editingInCase = () => {
    const a = document.activeElement;
    return !!a && !$('cab-case').hidden && $('cab-case').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  };
  function refreshStages() {
    if (editingInCase()) { stagesPending = true; return; }
    stagesPending = false; renderStages();
  }
  function renderStages() {
    stagesPending = false;
    if (!current) return;   // справу вже закрили, поки чекали — малювати нічого
    const c = current; shownCase = c;
    const secs = SECTIONS[module].filter(([k]) => k === 'family' || k === 'awards' || sectionFields(k).length);
    if (tab !== 'all' && !secs.some(([k]) => k === tab)) tab = 'all';
    const tabs = $('case-tabs'); tabs.innerHTML = '';
    const chip = (k, label, count, crit) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'qchip case-tab sec-' + k + (crit ? ' qchip-crit' : ''); b.setAttribute('aria-pressed', String(k === tab));
      b.innerHTML = '<span></span> <b></b>'; b.firstChild.textContent = label; b.lastChild.textContent = count;
      b.onclick = () => { tab = k; renderStages(); };
      tabs.appendChild(b);
    };
    const all = secs.filter(([k]) => k !== 'family').flatMap(([k]) => sectionFields(k));
    chip('all', 'Усі розділи', `${all.filter(isFilled).length}/${all.length}`, false);
    secs.forEach(([k, label]) => {
      const fs = sectionFields(k);
      chip(k, label, k === 'family' ? (isOrphan(c) ? noFamText(c) : String(c.kin.length)) : k === 'awards' && !fs.length ? (awardsChip(c) || '0') : `${fs.filter(isFilled).length}/${fs.length}`, fs.some((f) => f.state === 'is-overdue'));
    });
    const box = $('case-stages'); box.innerHTML = '';
    secs.filter(([k]) => tab === 'all' || k === tab).forEach(([k, label]) => {
      if (tab === 'all') { const h = document.createElement('h3'); h.className = 'case-sec-title sec-' + k; h.textContent = label; box.appendChild(h); }
      if (k === 'family') box.appendChild(familyEl());
      if (k === 'awards') box.appendChild(awardsEl());
      const fs = sectionFields(k);
      const shown = fs.filter((f) => isFilled(f) || f.hint), hidden = fs.filter((f) => !isFilled(f) && !f.hint);
      if (shown.length) { const grid = document.createElement('div'); grid.className = 'case-stages'; shown.forEach((f) => grid.appendChild(fieldEl(f))); box.appendChild(grid); }
      if (hidden.length) {
        const det = document.createElement('details'); det.className = 'case-empty';
        det.open = (tab !== 'all' && !shown.length) || emptyOpen.has(k);
        det.innerHTML = `<summary>Незаповнені поля (${hidden.length}): ${esc(hidden.map((f) => f.label).join(', '))}</summary><div class="case-stages"></div>`;
        det.addEventListener('toggle', () => { det.open ? emptyOpen.add(k) : emptyOpen.delete(k); });
        hidden.forEach((f) => det.lastChild.appendChild(fieldEl(f)));
        box.appendChild(det);
      }
    });
    // Примітки — завжди на видноті (малюємо раніше за підказки: збій у підказках не має лишати примітки чужої справи)
    const nb = $('case-notes'); nb.innerHTML = '';
    nb.appendChild(fieldEl({ id: 'p-comment', label: 'Примітки (з журналу й картки)', kind: 'text', value: c.person.comment, onSave: (val, el) => savePerson('comment', val, null, el) }));
    safe('renderMissing', () => renderMissing(secs));
    safe('renderSummary', () => renderSummary(secs));
  }
  // Частина справи не намалювалась — не ламаємо решту, показуємо попередження й пишемо помилку в журнал
  function safe(what, fn) {
    try { return fn(); } catch (e) {
      console.error(what, e);
      if (window.ClientErr) ClientErr.report(e, { where: 'cabinet.' + what, case: current && current.journal_id });
      Persons.toast('⚠ Частину справи не вдалося показати — оновіть сторінку. Помилку записано для адміністратора.');
    }
  }
  const emptyOpen = new Set();

  // ---------- Повідомлення для водія (200): кнопка «📋 Скопіювати для водія» під «Місцем поховання» ----------
  // Текст збирається з даних справи; розклад, «кому вручати», відповідальну й посилання вписують у вікні —
  // у справу вони не пишуться, лише пам’ятаються до перезавантаження сторінки (для кожної справи окремо).
  const drvManual = new Map();
  const PLACE_PREFIX = { M: 'м.', K: 'м.', T: 'смт', X: 'с-ще', C: 'с.' };
  async function burialSettlement(p) {
    if (!p.burial_katottg) return '';
    const { data } = await db.from('katottg').select('name, cat').eq('code', p.burial_katottg).maybeSingle();
    if (!data || !data.name) return '';
    const pre = PLACE_PREFIX[(data.cat || '').trim()];
    return pre ? `${pre} ${data.name}` : data.name;
  }
  function driverText(c, place, m) {
    const p = c.person, v = c.vals || {};
    const name = [p.last_name && p.last_name.toUpperCase(), p.first_name, p.patronymic].filter(Boolean).join(' ');
    const unit = p.mp_unit_id ? Persons.ctx().units.get(p.mp_unit_id) : '';
    const dates = [fmt(p.birth_date), fmt(p.death_date)].filter(Boolean).join('-');
    const tck = [v.tck, v.tck_contacts].map((x) => (x || '').trim()).filter(Boolean).join(' ');
    const cs = (p.callsign || '').trim().replace(/^["«“'„]+|["»”'“]+$/g, '');
    const who = [v.rank, name].filter(Boolean).join(' ') + (cs ? `, позивний «${cs}»` : '');
    const dot = (s) => { s = (s || '').trim(); return s && !/[.!?…]$/.test(s) ? s + '.' : s; };
    const block = (...xs) => xs.filter((x) => x && String(x).trim()).join('\n');
    const parts = [
      block('Дата поховання', fmt(p.burial_date) || '—', place, who, dates, v.position, p.military_unit_code, unit),
      block(dot(v.circumstances), v.attributes && 'Атрибутика: ' + dot(v.attributes), m.handover && 'Атрибутику вручати ' + dot(m.handover)),
      block(m.schedule && 'Поховання:\n' + m.schedule.trim()),
      block(m.link),
      block(v.unit_contacts && 'ЦВС: ' + v.unit_contacts.trim(), tck && 'ТЦК: ' + tck, m.resp && 'Відповідальна: ' + m.resp.trim())
    ];
    return parts.filter(Boolean).join('\n\n');
  }
  async function openDriverMsg(routeLink) {
    const c = current; if (!c) return;
    const p = c.person, v = c.vals || {};
    const dlg = $('drv-dialog');
    const pointLink = p.burial_lat != null && p.burial_lon != null ? `https://maps.google.com/?q=${p.burial_lat},${p.burial_lon}` : '';
    const m = drvManual.get(c.id) || { schedule: '', handover: '', resp: '', link: pointLink };
    drvManual.set(c.id, m);
    if (routeLink) m.link = routeLink;   // з кнопки «Скопіювати для водія» — маршрут від точки виїзду до місця поховання
    $('drv-schedule').value = m.schedule; $('drv-handover').value = m.handover; $('drv-resp').value = m.resp; $('drv-link').value = m.link;
    const place = (await burialSettlement(p)) || (p.burial_place || '').trim();
    const missing = [!p.burial_date && 'дата поховання', !place && 'місце поховання', !v.rank && 'звання', !m.link && 'посилання на локацію',
      !v.unit_contacts && 'контакти підрозділу (ЦВС)', !v.tck && !v.tck_contacts && 'ТЦК'].filter(Boolean);
    $('drv-warn').textContent = missing.length ? '⚠ У справі не заповнено: ' + missing.join(', ') + '.' : '';
    const rebuild = () => { $('drv-text').value = driverText(c, place, m); };
    [['drv-schedule', 'schedule'], ['drv-handover', 'handover'], ['drv-resp', 'resp'], ['drv-link', 'link']].forEach(([id, k]) => {
      $(id).oninput = () => { m[k] = $(id).value; rebuild(); };
    });
    $('drv-reset').onclick = rebuild;
    $('drv-copy').onclick = async () => {
      const t = $('drv-text').value;
      try { await navigator.clipboard.writeText(t); Persons.toast('Повідомлення водію скопійовано'); }
      catch { $('drv-text').select(); Persons.toast('Виділено — натисніть Ctrl+C'); }
    };
    $('drv-close').onclick = () => dlg.close();
    rebuild();
    dlg.showModal();
    $('drv-schedule').focus();
  }
  // ---------- Зведення справи: усі поля дрібно, порожні підсвічені, правка на місці ----------
  const CRIT = new Set(['p-last_name', 'p-first_name', 'p-birth_date', 'p-death_date', 'p-wound_date', 'p-military_unit_code', 'p-mp_unit_id', 's-notice_date', 's-rank', 's-appeal_date']);
  function showVal(f) {
    if (!isFilled(f)) return '—';
    if (f.kind === 'date') return fmt(String(f.value));
    if (f.kind === 'map') return f.options.get(Number(f.value)) || f.options.get(f.value) || String(f.value);
    if (f.kind === 'phone') return V.formatPhone(f.value) || String(f.value);
    if (f.kind === 'link') return 'посилання ✓';
    return String(f.value);
  }
  // Підказки вгорі справи: що не заповнено (як «Стан картки» в реєстрі)
  function renderMissing(secs) {
    const c = current; const box = $('case-missing'); box.innerHTML = '';
    const k = contactOf(c); const crit = [], soft = [];
    const top = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    const goField = (key, f) => () => {
      tab = 'all'; emptyOpen.add(key); renderStages();
      const el = document.getElementById('cf-' + f.id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus({ preventScroll: true }); }
    };
    const goFamily = () => { tab = 'family'; renderStages(); $('case-tabs').scrollIntoView({ behavior: 'smooth', block: 'start' }); const d = document.querySelector('.fam-add'); if (d && !c.kin.length) d.open = true; };
    if (!c.status) crit.push(['Статус', top]);
    if (!c.executor_id) crit.push(['Виконавець', top]);
    if (!c.cell_id) crit.push(['Осередок', top]);
    if (!k && !isOrphan(c)) crit.push(['Контактна особа (рідних не додано)', goFamily]);
    else if (k && !k.person.phone) crit.push(['Телефон контактної особи', goFamily]);   // «рідних немає» (k = null) — телефону не вимагаємо
    secs.filter(([key]) => key !== 'family').forEach(([key]) => sectionFields(key).forEach((f) => {
      if (f.state === 'is-overdue') crit.push([`${f.label} — прострочено`, goField(key, f)]);
      else if (!isFilled(f)) (CRIT.has(f.id) ? crit : soft).push([f.label, goField(key, f)]);
    }));
    const line = (cls, title, items) => {
      if (!items.length) return;
      const p = document.createElement('p'); p.className = 'miss ' + cls;
      const b = document.createElement('b'); b.textContent = title; p.appendChild(b);
      items.forEach(([label, go]) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'miss-chip'; x.textContent = label; x.onclick = go; p.append(' ', x); });
      box.appendChild(p);
    };
    line('miss-crit', `Потрібно заповнити (${crit.length}):`, crit);
    if (soft.length) {
      const det = document.createElement('details'); det.className = 'miss miss-soft';
      det.innerHTML = '<summary></summary>'; det.firstChild.textContent = `Бажано заповнити (${soft.length})`;
      soft.forEach(([label, go]) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'miss-chip'; x.textContent = label; x.onclick = go; det.append(' ', x); });
      det.open = missOpen; det.addEventListener('toggle', () => { missOpen = det.open; });
      box.appendChild(det);
    }
    if (!crit.length && !soft.length) { const p = document.createElement('p'); p.className = 'miss miss-ok'; p.textContent = 'Усе заповнено.'; box.appendChild(p); }
  }
  let missOpen = false;

  // Після зміни з «Зведення» — оновити шапку, списки вгорі й обидва подання
  function syncAll() {
    const c = current;
    $('case-status').value = c.status || ''; $('case-exec').value = c.executor_id || '';
    $('case-resp').value = c.responsible_id || ''; $('case-cell').value = c.cell_id || '';
    renderHelpers(); renderHead(); renderStages();
  }
  function renderSummary(secs) {
    const c = current; const box = $('case-summary'); box.innerHTML = '';
    let empty = 0, crit = 0;
    const group = (title, key) => { const g = document.createElement('div'); g.className = 'sum-group sec-' + key; g.innerHTML = '<h3></h3><div class="sum-grid"></div>'; g.firstChild.textContent = title; box.appendChild(g); return g.lastChild; };
    // Клітинка: f = {id,label,kind,options,value,onSave}; state: '' | soft | crit (коли порожня); custom — власний редактор
    const add = (grid, f, level, custom) => {
      const filled = f.text !== undefined ? !!f.text : isFilled(f);
      const state = filled ? '' : level === 'crit' ? 'is-crit' : 'is-empty';
      if (!filled) { empty++; if (level === 'crit') crit++; }
      const d = document.createElement('div'); d.className = 'sum-cell' + (state ? ' ' + state : '') + (f.wide ? ' sum-wide' : '') + (f.id === 'p-death_date' ? ' is-death' : '');
      d.innerHTML = '<span class="sum-l"></span><span class="sum-v"></span>';
      d.firstChild.textContent = f.label; d.lastChild.textContent = f.text !== undefined ? (f.text || '—') : showVal(f);
      if (f.text === undefined && isFilled(f)) {   // 📞 біля телефонів (і телефонів у тексті)
        if (f.kind === 'phone') { const cl = V.callLink(f.value); if (cl) d.lastChild.after(' ', cl); }
        else if (f.kind === 'line' || f.kind === 'text') d.append(V.callLinks(String(f.value)));
      }
      if (f.readonly || (window.ACCESS && window.ACCESS.readOnly)) { d.classList.add('is-ro'); grid.appendChild(d); return d; }
      const open = () => {
        if (d.classList.contains('is-edit')) return;
        if (custom) { custom(d); return; }
        d.classList.add('is-edit'); d.lastChild.remove();
        const ed = fieldEl({ ...f, id: 'sum-' + f.id, hint: null }); ed.className = 'sum-edit';
        d.appendChild(ed);
        const inp = ed.querySelector('input, select, textarea'); inp.focus();
        inp.addEventListener('blur', () => setTimeout(() => { if (current === c && !inp.classList.contains('is-bad') && document.activeElement !== inp) renderSummary(secs); }, 250));
      };
      d.tabIndex = 0; d.title = 'Натисніть, щоб змінити'; d.onclick = open;
      d.onkeydown = (e) => { if (e.key === 'Enter' && e.target === d) open(); };
      grid.appendChild(d); return d;
    };
    const k = contactOf(c); const cells = Persons.ctx().cells;
    const save = (patch) => async () => { await saveCase(patch()); syncAll(); };
    // ---- Справа
    const head = group('Справа', 'head');
    add(head, { id: 'h-status', label: 'Статус', kind: 'list', options: statuses.map((x) => x.name), value: c.status, onSave: (v) => { if (v) saveCase({ status: v }).then(syncAll); } }, 'crit');
    add(head, { id: 'h-exec', label: 'Виконавець', kind: 'map', options: staff, value: c.executor_id, onSave: (v) => saveCase({ executor_id: v || null }).then(syncAll) }, 'crit');
    add(head, { id: 'h-help', label: 'Допомагають', text: (c.helper_ids || []).map((u) => staff.get(u)).filter(Boolean).join(', ') }, 'soft', (d) => {
      d.classList.add('is-edit'); d.lastChild.remove();
      const w = document.createElement('div'); w.className = 'sum-checks';
      [...staff].filter(([uid]) => uid !== c.executor_id).forEach(([uid, n]) => {
        const l = document.createElement('label'); l.innerHTML = '<input type="checkbox"> <span></span>'; l.lastChild.textContent = n;
        l.firstChild.checked = (c.helper_ids || []).includes(uid);
        l.firstChild.onchange = () => { const set = new Set(c.helper_ids || []); l.firstChild.checked ? set.add(uid) : set.delete(uid); saveCase({ helper_ids: [...set] }).then(() => { renderHelpers(); }); };
        w.appendChild(l);
      });
      const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'btn-link'; ok.textContent = 'Готово'; ok.onclick = (e) => { e.stopPropagation(); renderSummary(secs); };
      w.appendChild(ok); d.appendChild(w);
    });
    add(head, { id: 'h-resp', label: 'Відповідальний (по осередку)', kind: 'map', options: staff, value: c.responsible_id, onSave: (v) => saveCase({ responsible_id: v || null }).then(syncAll) }, 'soft');
    add(head, { id: 'h-cell', label: 'Осередок', kind: 'map', options: cells, value: c.cell_id, readonly: !!acc().readOnly, onSave: (v) => saveCase({ cell_id: v ? Number(v) : null }).then(syncAll) }, 'crit');
    if (isOrphan(c)) add(head, { id: 'h-contact', label: 'Контактна особа', text: noFamText(c), readonly: true }, 'soft');
    else add(head, { id: 'h-contact', label: 'Контактна особа', kind: 'map', options: new Map(c.kin.map((x) => [x.person.id, `${fio(x.person)} (${x.relation_degree})`])), value: k ? k.person.id : '',
      readonly: !c.kin.length, onSave: (v) => { if (v) saveCase({ contact_person_id: v }).then(syncAll); } }, 'crit');
    // ---- розділи
    secs.forEach(([key, label]) => {
      const grid = group(label, key);
      if (key === 'family') {
        c.kin.forEach((x, i) => {
          const n = c.kin.length > 1 ? ` ${i + 1}` : '';
          add(grid, { id: 'k-n' + i, label: 'Родич' + n, text: fio(x.person) }, 'soft', () => openPerson(x.person.id));
          add(grid, { id: 'k-d' + i, label: 'Спорідненість' + n, kind: 'list', options: OPT.relation_degree, value: x.relation_degree, onSave: async (v) => {
            if (!v) return; const { error } = await db.from('military_relations').update({ relation_degree: v }).eq('id', x.id);
            if (error) { console.error(error); Persons.toast('Не вдалося зберегти'); return; } x.relation_degree = v; Persons.toast('Збережено'); syncAll(); } }, 'soft');
          add(grid, { id: 'k-p' + i, label: 'Телефон' + n, kind: 'phone', value: x.person.phone, onSave: async (v, el) => {
            const ph = phoneOf(el); if (ph === undefined) return; if (await updPerson(x.person.id, { phone: ph })) { x.person.phone = ph; syncAll(); } } }, x === k ? 'crit' : 'soft');
          add(grid, { id: 'k-s' + i, label: 'Населений пункт, адреса' + n, kind: 'line', value: x.person.settlement, onSave: async (v) => {
            if (await updPerson(x.person.id, { settlement: v || null })) { x.person.settlement = v || null; syncAll(); } } }, 'soft');
        });
        add(grid, { id: 'k-add', label: 'Рідні', text: c.kin.length ? '+ додати ще родича' : isOrphan(c) ? noFamText(c) : '' }, c.kin.length || isOrphan(c) ? 'soft' : 'crit', () => {
          tab = 'family'; renderStages(); $('case-tabs').scrollIntoView({ behavior: 'smooth', block: 'start' });
          const det = document.querySelector('.fam-add'); if (det) { det.open = true; const i = det.querySelector('input'); if (i) i.focus({ preventScroll: true }); }
        });
        if (!c.kin.length && !isOrphan(c)) grid.lastChild.querySelector('.sum-v').textContent = 'не додано — натисніть, щоб додати';
      }
      sectionFields(key).forEach((f) => add(grid, f, CRIT.has(f.id) || f.state === 'is-overdue' ? 'crit' : 'soft'));
    });
    // ---- Примітки
    add(group('Примітки', 'notes'), { id: 'p-comment', label: 'Примітки (з журналу й картки)', kind: 'text', value: c.person.comment, wide: true, onSave: (val, el) => savePerson('comment', val, null, el).then(() => refreshStages()) }, 'soft');
    $('case-summary-note').textContent = (empty
      ? `Незаповнено: ${empty}` + (crit ? `, з них важливих: ${crit} (червоні)` : '') + '.'
      : 'Усе заповнено.') + ' Натисніть на будь-яке поле, щоб заповнити чи виправити — зберігається одразу.';
  }

  // ---------- Родина у справі ----------
  function familyEl() {
    const c = current; const wrap = document.createElement('div'); wrap.className = 'case-fam';
    const contact = contactOf(c);
    if (!c.kin.length) {
      wrap.innerHTML = '<p class="muted">Рідних ще не додано.</p>';
      {   // 📵 рідних немає зовсім: дзвінки 1–4 і нагадування про них вимикаються, контактна особа не вимагається
        const lab = document.createElement('label'); lab.className = 'fam-orphan-opt fam-nocalls';
        lab.innerHTML = '<input type="checkbox"> <b>📵 Рідних немає — дзвінки не потрібні</b> <span class="muted">(вимикає дзвінки й нагадування про них; щойно додасте родича — позначка зніметься сама)</span>';
        const cb = lab.firstChild; cb.checked = !!c.vals.no_calls;
        if (window.ACCESS && window.ACCESS.readOnly) cb.disabled = true;
        cb.onchange = async () => {
          await saveValue('no_calls', cb.checked ? today() : '');
          if (cb.checked && c.status === 'Родину не встановлено' && statuses.some((s) => s.name === 'В роботі')) { await saveCase({ status: 'В роботі' }); $('case-status').value = 'В роботі'; }
          c.next = nextAction(c); renderHead(); refreshStages();
        };
        wrap.appendChild(lab);
      }
      if (module === '200' && NO_FAMILY_ON) {   // рідних немає: «Сирота» або «Нема родини» — позначка замість контактної особи (case_values.no_family)
        const box = document.createElement('div'); box.className = 'fam-orphan';
        box.innerHTML = '<span class="muted">Якщо рідних немає зовсім, позначте — тоді справа не вимагатиме контактної особи:</span>';
        const opts = [['сирота', 'Сирота'], ['нема родини', 'Нема родини']];
        const cbs = opts.map(([val, text]) => {
          const lab = document.createElement('label'); lab.className = 'fam-orphan-opt';
          lab.innerHTML = '<input type="checkbox"> <b></b>'; lab.querySelector('b').textContent = text;
          const cb = lab.firstChild; cb.checked = c.vals.no_family === val || (val === 'сирота' && !!c.vals.no_family && !opts.some((o) => o[0] === c.vals.no_family));
          if (window.ACCESS && window.ACCESS.readOnly) cb.disabled = true;
          cb.onchange = async () => {
            cbs.forEach((x) => { if (x !== cb) x.checked = false; });   // лише одна позначка
            await saveValue('no_family', cb.checked ? val : '');
            if (cb.checked && c.status === 'Родину не встановлено' && statuses.some((s) => s.name === 'В роботі')) { await saveCase({ status: 'В роботі' }); $('case-status').value = 'В роботі'; }
            renderHead();
          };
          box.appendChild(lab); return cb;
        });
        wrap.appendChild(box);
      }
    }
    c.kin.forEach((k) => {
      const row = document.createElement('div'); row.className = 'fam-row';
      row.innerHTML = `
        <button type="button" class="btn-link fam-name" title="Відкрити картку в реєстрі"></button>
        <label>Спорідненість<select data-f="deg">${OPT.relation_degree.map((o) => `<option>${esc(o)}</option>`).join('')}</select></label>
        <label>Телефон<input data-f="phone" type="tel"></label>
        <label title="Другий (третій…) номер: напр., окремий для WhatsApp / Viber. Кілька — через кому">Ще телефон<input data-f="phone2" type="tel" placeholder="напр., для месенджерів"></label>
        <label class="fam-addr">Населений пункт, адреса<input data-f="settlement"></label>
        <label class="fam-contact"><input type="radio" name="fam-contact"> контактна особа</label>`;
      const q = (f) => row.querySelector(`[data-f="${f}"]`);
      row.children[0].textContent = fio(k.person); tabLink(row.children[0], personHref(k.person.id), () => openPerson(k.person.id));
      q('deg').value = k.relation_degree; q('phone').value = V.formatPhone(k.person.phone) || ''; q('settlement').value = k.person.settlement || ''; q('settlement').title = k.person.settlement || '';
      { const cl = callLink(k.person.phone); const lab = q('phone').parentElement;   // «Телефон 📞» над полем
        if (cl) { const h = document.createElement('span'); h.append('Телефон ', cl); lab.replaceChild(h, lab.firstChild); } }
      const radio = row.querySelector('[type=radio]'); radio.checked = contact === k;
      radio.onchange = async () => { await saveCase({ contact_person_id: k.person.id }); renderHead(); };
      q('deg').onchange = async () => {
        const { error } = await db.from('military_relations').update({ relation_degree: q('deg').value }).eq('id', k.id);
        if (error) { console.error(error); Persons.toast('Не вдалося зберегти'); return; }
        k.relation_degree = q('deg').value; Persons.toast('Збережено'); renderHead();
      };
      q('phone').onchange = async () => {
        const ph = phoneOf(q('phone')); if (ph === undefined) return;
        if (await updPerson(k.person.id, { phone: ph })) { k.person.phone = ph; refreshStages(); renderHead(); }
      };
      // додаткові номери (persons.extra_phones): «Ще телефон», кілька — через кому
      const showExtra = () => {
        const ex = k.person.extra_phones || [];
        q('phone2').value = ex.map((x) => V.formatPhone(x) || x).join(', ');
        const lab = q('phone2').parentElement, links = ex.map((x) => callLink(x)).filter(Boolean);
        const h = document.createElement('span'); h.append('Ще телефон'); links.forEach((l) => h.append(' ', l));
        lab.replaceChild(h, lab.firstChild);
      };
      showExtra();
      q('phone2').onchange = async () => {
        const el = q('phone2'), raw = el.value.trim();
        const { phones, bad } = raw ? V.extractPhones(raw) : { phones: [], bad: [] };
        el.classList.toggle('is-bad', bad.length > 0);
        if (bad.length) { Persons.toast(`Номер «${bad.join(', ')}» не розпізнано — не збережено. Приклад: 050 123 45 67`); el.focus(); return; }
        const list = [...new Set(phones.map((x) => x.value))].filter((x) => x !== k.person.phone);
        if (await updPerson(k.person.id, { extra_phones: list })) { k.person.extra_phones = list; showExtra(); Persons.toast('Збережено'); }
      };
      q('settlement').onchange = async () => {
        const v = q('settlement').value.trim() || null;
        if (await updPerson(k.person.id, { settlement: v })) k.person.settlement = v;
      };
      wrap.appendChild(row);
    });
    const add = document.createElement('details'); add.className = 'fam-add';
    add.innerHTML = `<summary>+ Додати родича</summary>
      <form class="fam-row" novalidate>
        <label>Прізвище<input name="ln" required></label><label>Ім’я<input name="fn" required></label><label>По батькові<input name="pn"></label>
        <label>Спорідненість<select name="deg">${OPT.relation_degree.map((o) => `<option>${esc(o)}</option>`).join('')}</select></label>
        <label>Телефон<input name="phone" type="tel"></label><label>Населений пункт, адреса<input name="st"></label>
        <button class="btn-primary btn-small" type="submit">Додати</button>
      </form>`;
    add.querySelector('form').onsubmit = (e) => { e.preventDefault(); addKin(e.target); };
    wrap.appendChild(add);
    return wrap;
  }

  async function updPerson(id, patch, base, force) {
    // одне поле — через чергу (без зв’язку не губиться) і з перевіркою чужих змін; кілька полів разом — як раніше
    const keys = Object.keys(patch);
    let error;
    if (keys.length === 1 && base !== undefined) {
      const k = keys[0];
      const res = await Outbox.send('pf', id + '|' + k, { p_id: id, p_key: k, p_value: patch[k] ?? null, p_base: base ?? null, p_force: !!force }, { field: k });
      if (res.offline) return true;
      if (res.data && res.data.conflict) {
        const theirs = res.data.value == null ? '(порожньо)' : `«${res.data.value}»`;
        if (confirm(`⚠ Поле картки тим часом змінив(ла) ${res.data.by} на ${theirs}.\n\nОК — залишити ВАШЕ значення.\nСкасувати — взяти їхнє.`)) return updPerson(id, patch, base, true);
        return { theirs: res.data.value };
      }
      error = res.error;
    } else ({ error } = await db.from('persons').update(patch).eq('id', id));
    if (error) {
      console.error(error);
      if (error.code === '23505' && patch.phone) {
        const { data: o } = await db.rpc('phone_owner', { p_phone: patch.phone, p_except: id });
        Persons.toast(o ? `Цей телефон уже є в картці: ${o.name}${o.cases ? ' (справа ' + o.cases + ')' : ''}` : 'Такий телефон уже є в іншій картці реєстру');
      } else Persons.toast(error.code === '23505' ? 'Такий телефон уже є в іншій картці реєстру' : error.code === '23514' ? 'Значення не пройшло перевірку (дата чи формат)' : 'Не вдалося зберегти');
      return false;
    }
    Persons.toast('Збережено'); return true;
  }

  async function addKin(form) {
    const c = current, p = c.person; const g = (n) => form.elements[n].value.trim();
    if (!g('ln') || !g('fn')) { Persons.toast('Вкажіть прізвище та ім’я'); return; }
    if (badName(g('ln'), g('fn'), g('pn'))) return;
    const phv = phoneOf(form.elements.phone); if (phv === undefined) return;
    const ph = { value: phv };
    const btn = form.querySelector('button'); if (btn.disabled) return; btn.disabled = true;
    try {
      let kinRec = { last_name: nm(g('ln')), first_name: nm(g('fn')), patronymic: g('pn') ? nm(g('pn')) : null, phone: ph.value, settlement: g('st') || null };
      // Телефон уже є в реєстрі → пропонуємо прив’язати наявну картку замість створення дубля
      let ex = null;
      if (ph.value) {
        const r0 = await db.rpc('case_kin_by_phone', { p_case: c.id, p_phone: ph.value });
        if (r0.error) { console.error(r0.error); Persons.toast('Не вдалося перевірити телефон'); return; }
        ex = r0.data;
      }
      let res, error;
      if (ex) {
        if (ex.self) { Persons.toast('Це телефон самої особи справи'); return; }
        if (ex.already) { Persons.toast(`${ex.name} уже є в родині цієї справи`); return; }
        if (!confirm(`Людина з таким телефоном уже є в реєстрі:\n${ex.name}\n\nДодати її до цієї справи як «${g('deg')}»?\n(Нову картку не буде створено — буде прив’язано наявну.)`)) return;
        ({ data: res, error } = await db.rpc('link_case_kin', { p_case: c.id, p_person: ex.person_id, p_degree: g('deg') }));
        kinRec = { last_name: ex.last_name, first_name: ex.first_name, patronymic: ex.patronymic, phone: ex.phone, settlement: ex.settlement };
      } else {
        ({ data: res, error } = await db.rpc('add_case_kin', { p_case: c.id, p_last: kinRec.last_name, p_first: kinRec.first_name, p_patr: kinRec.patronymic || '',
          p_degree: g('deg'), p_phone: ph.value || '', p_settlement: kinRec.settlement || '' }));
      }
      if (error) { console.error(error); Persons.toast(error.code === '23505' ? 'Людина з таким телефоном уже є в реєстрі — оновіть сторінку і спробуйте ще раз' : 'Не вдалося додати родича'); return; }
      const np = { id: res.person_id, ...kinRec };
      const r2 = { data: { id: res.relation_id, related_person_id: p.id, relation_degree: g('deg') } };
      c.kin.push({ ...r2.data, person: np });
      if (c.vals.no_family) await saveValue('no_family', '');
      if (c.vals.no_calls) await saveValue('no_calls', '');     // рідних знайшли — дзвінки знову потрібні   // рідних знайшли — позначку «Сирота» / «Нема родини» знімаємо
      if (module === '200' && c.status === 'Родину не встановлено' && statuses.some((s) => s.name === 'В роботі')) { await saveCase({ status: 'В роботі' }); $('case-status').value = 'В роботі'; }
      form.reset();    // щоб повторне «Додати» не створило того самого родича ще раз
      Persons.toast(ex ? 'Наявну картку прив’язано до справи' : 'Родича додано');
      renderHead(); refreshStages();
    } finally { btn.disabled = false; }
  }

  async function savePerson(key, val, type, el) {
    const c = current || shownCase; if (!c) return;   // поле зберігається після закриття справи — пишемо в ту справу, чиї поля були на екрані
    const p = c.person; let v = val || null;
    if (type === 'phone') { v = phoneOf(el); if (v === undefined) return; }
    if (type === 'unit' || type === 'region') v = val ? Number(val) : null;
    if (['last_name', 'first_name', 'patronymic'].includes(key) && v && badName(v)) { el.value = p[key] || ''; return; }
    if ((key === 'last_name' || key === 'first_name')) { if (!v) { Persons.toast('Прізвище та ім’я обов’язкові'); el.value = p[key] || ''; return; } v = nm(v); }
    if (key === 'patronymic' && v) v = nm(v);
    const dd = key === 'death_date' ? v : p.death_date, bd = key === 'burial_date' ? v : p.burial_date;
    if ((key === 'burial_date' || key === 'death_date') && dd && bd && bd < dd) { Persons.toast('Дата поховання раніше дати загибелі — перевірте'); el.value = p[key] || ''; return; }
    const r = await updPerson(p.id, { [key]: v }, p[key] ?? null);
    if (!r) { refreshStages(); return; }
    if (r.theirs !== undefined) { p[key] = r.theirs; renderHead(); refreshStages(); return; }   // взяли чуже значення
    p[key] = v;
    if (!navigator.onLine) { renderHead(); return; }
    if (key === 'burial_place') {   // населений пункт для карти визначає база — беремо результат
      const { data: bk } = await db.from('persons').select('burial_katottg').eq('id', p.id).maybeSingle();
      p.burial_katottg = bk ? bk.burial_katottg : null;
    }
    if (current !== c) return;   // поки зберігалось, справу закрили / відкрили іншу — збережено, перемальовувати нічого
    renderHead(); if (key !== 'comment') refreshStages(); loadHistory();
  }

  // ---------- Анкета «Діти» у WhatsApp (усі кабінети; строки — kidsDue) ----------
  // Посилання і два тексти — app_settings (kids_form_url, kids_form_text — родині, kids_form_text_self — самому бійцю), змінює адміністратор.
  // Підстановки: {ім’я} — ім’я та по батькові отримувача, {оператор} — хто надсилає, {посилання}, {загиблий} — ПІБ особи справи.
  const KIDS_TEXT_DEFAULT = 'Доброго дня, {ім’я}!\nМене звати {оператор}, я з ГО «Ветеранський корпус Морської піхоти». Ми поруч із вашою родиною.\n\nЯкщо у вашій родині є діти до 18 років, просимо заповнити коротку анкету — так ми зможемо запрошувати їх на оздоровлення, табори та інші програми підтримки:\n{посилання}\n\nЯкщо це не стосується вашої родини — просто напишіть нам про це у відповідь.\n\nЗбережіть, будь ласка, цей номер — за ним ви завжди можете звернутися до нас з питаннями чи по підтримку.\nБудь ласка, підтвердіть коротким повідомленням, що отримали. Дякуємо.';
  const KIDS_TEXT_SELF_DEFAULT = KIDS_TEXT_DEFAULT.replace('Ми поруч із вашою родиною.', 'Дякуємо вам за службу.');
  // kids_form_text_cold — «холодний» текст для справ «Не беремо в роботу» (першого контакту ще не було): обирається автоматично за статусом
  const COLD_STATUS = 'Не беремо в роботу';
  const kidsSet = { loaded: false, url: '', text: '', textSelf: '', textCold: '', entry: '' };
  async function loadKidsSet(force) {
    if (kidsSet.loaded && !force) return kidsSet;
    const { data, error } = await db.from('app_settings').select('key, value').in('key', ['kids_form_url', 'kids_form_text', 'kids_form_text_self', 'kids_form_text_cold', 'kids_form_code_entry']);
    if (error) { console.error(error); return kidsSet; }
    kidsSet.url = ''; kidsSet.text = ''; kidsSet.textSelf = ''; kidsSet.textCold = '';
    (data || []).forEach((r) => { if (r.key === 'kids_form_url') kidsSet.url = r.value || ''; else if (r.key === 'kids_form_text') kidsSet.text = r.value || ''; else if (r.key === 'kids_form_code_entry') kidsSet.entry = r.value || ''; else if (r.key === 'kids_form_text_cold') kidsSet.textCold = r.value || ''; else kidsSet.textSelf = r.value || ''; });
    kidsSet.loaded = true; return kidsSet;
  }
  const waDigits = (phone) => { const d = String(phone || '').replace(/\D/g, ''); return d.length >= 9 ? d : ''; };
  // «Код анкети» — нейтральний код справи (перші 8 знаків її id), щоб відповідь прив’язалась саме до цієї справи.
  // Номер справи («200-…») родині не показуємо — це боляче.
  const caseCode = (c) => String(c.id).replace(/-/g, '').slice(0, 8).toUpperCase();
  const kidsLink = (c) => (kidsSet.entry && kidsSet.url
    ? kidsSet.url.replace(/[?#].*$/, '') + '?usp=pp_url&' + encodeURIComponent(kidsSet.entry) + '=' + caseCode(c) : kidsSet.url);
  const kidsText = (k) => ((k.self ? kidsSet.textSelf || KIDS_TEXT_SELF_DEFAULT
      : (current.status === COLD_STATUS && kidsSet.textCold) || kidsSet.text || KIDS_TEXT_DEFAULT))
    .replace(/\{ім[’'`]?я\}/gi, [k.person.first_name, k.person.patronymic].filter(Boolean).join(' ') || '')
    .replace(/\{оператор\}/gi, staff.get(me) || 'співробітник')
    .replace(/\{посилання\}/gi, kidsLink(current))
    .replace(/\{загиблий\}/gi, fio(current.person));

  // extra — анкету вже надіслано, але треба написати ще й іншому родичу (напр., додали дружину): позначки не змінюємо
  function kidsFormEl(c, extra) {
    const box = document.createElement('div'); box.className = 'kids-form';
    const ks = kidsState(c);
    if (c.vals.kids_form_filled && ks.k !== 'nokids') {   // діти вже є в картці родича (анкета / імпорт) або позначено вручну
      box.innerHTML = '<span class="kids-done">✅ Анкету «Діти» заповнено — надсилати не потрібно</span> ';
      if (!acc().readOnly) {   // у анкету вписали не дітей бійця (онуки, діти сестри…) — оператор може виправити
        const no = document.createElement('button'); no.type = 'button'; no.className = 'btn-link btn-small';
        no.textContent = '🚫 Це не діти бійця — дітей немає';
        no.title = 'Напр., сестра чи мати вписала своїх дітей або онуків. Позначка «Дітей немає» замінить «заповнено»; самих дітей у картці родича адміністратор позначить «⛔ Не включати».';
        no.onclick = async () => { if (!confirm('Позначити «Дітей немає»? Анкету вважатимемо не про дітей бійця.')) return; await saveValue('kids_form_none', today()); Persons.toast('Позначено «Дітей немає». Попросіть адміністратора позначити тих дітей «⛔ Не включати»'); };
        box.append(no);
      }
      return box;
    }
    if (ks.k === 'nokids') { box.innerHTML = '<span class="kids-dnd">🚫 Дітей немає / не актуально — не надсилаємо</span>'; return box; }
    if (ks.k === 'dnd') { box.innerHTML = '<span class="kids-dnd">🔕 Не турбувати — більше не надсилаємо</span>'; return box; }
    const repeat = ks.k === 'repeat' && !extra;
    if ((ks.k === 'wait1' || ks.k === 'wait2') && !extra) {
      box.innerHTML = `<span class="kids-wait">⏳ Чекаємо відповідь до ${fmt(ks.due)}</span> `;
      const more = document.createElement('button'); more.type = 'button'; more.className = 'btn-secondary btn-small';
      more.textContent = '💬 Надіслати ще іншому родичу';
      more.title = 'Напр., додали родича вже після розсилки — анкету можна надіслати і йому; позначки «надіслано» й термін не змінюються';
      more.onclick = () => box.replaceWith(kidsFormEl(c, true));
      box.append(more, ' ');
      const no = document.createElement('button'); no.type = 'button'; no.className = 'btn-secondary btn-small';
      no.textContent = '🚫 Відповіли: дітей немає / не актуально';
      no.onclick = async () => { if (!c.vals.kids_form_none) await saveValue('kids_form_none', today()); };
      box.append(no); return box;
    }
    // 300 / полон / ветерани — першим пропонуємо саму особу справи (вона жива й знає своїх дітей), далі рідних
    const self = ['300', 'pol', 'vet'].includes(module) && waDigits(c.person.phone) ? [{ person: c.person, relation_degree: 'сам(а)', self: true }] : [];
    // кожен номер — окремий варіант (основний + «Ще телефон»: часто один для дзвінків, інший для месенджерів)
    const withPhone = [...self, ...c.kin].flatMap((k) => [k.person.phone, ...(k.self ? [] : k.person.extra_phones || [])]
      .filter((ph, i, a) => waDigits(ph) && a.indexOf(ph) === i).map((ph, i) => ({ ...k, phone: ph, extra: i > 0 })));
    if (!withPhone.length) { box.innerHTML = (['300', 'pol', 'vet'].includes(module) ? '<span class="muted">Щоб надіслати анкету, внесіть телефон особи або додайте в «Родині» родича з телефоном.</span>' : '<span class="muted">Щоб надіслати анкету, додайте в «Родині» родича з телефоном.</span>'); return box; }
    const contact = contactOf(c);
    const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Кому надіслати');
    withPhone.forEach((k, i) => {
      const o = document.createElement('option'); o.value = String(i);
      o.textContent = `${fio(k.person)}${k.relation_degree ? ' (' + k.relation_degree + ')' : ''} · ${V.formatPhone(k.phone) || k.phone}${k.extra ? ' (дод.)' : ''}`;
      if (!k.extra && (self.length ? k.self : contact && k.person.id === contact.person.id)) o.selected = true; sel.appendChild(o);
    });
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn-primary btn-small';
    btn.textContent = extra ? '💬 Надіслати цьому родичу → WhatsApp' : repeat ? '🔁 Надіслати повторно → WhatsApp' : '💬 Анкета «Діти» → WhatsApp';
    btn.title = 'Відкриє WhatsApp з цим абонентом і вже набраним повідомленням з посиланням — лишиться натиснути «Надіслати»';
    btn.onclick = async () => {
      const k = withPhone[Number(sel.value)] || withPhone[0];
      // вікно відкриваємо одразу (інакше браузер заблокує як спливне), адресу ставимо після завантаження налаштувань
      const w = window.open('', '_blank');
      await loadKidsSet();
      if (!kidsSet.url) { if (w) w.close(); Persons.toast('Посилання на анкету не задано — адміністратор вносить його в «Налаштування полів»'); return; }
      const href = `https://wa.me/${waDigits(k.phone)}?text=${encodeURIComponent(kidsText(k))}`;
      if (w) { try { w.opener = null; } catch (e) { /* */ } w.location.href = href; } else location.href = href;
      if (extra) { Persons.toast('Відкрито WhatsApp — позначки анкети не змінюються'); return; }
      if (!c.vals.kids_form_sent) await saveValue('kids_form_sent', today());
      else if (repeat && !c.vals.kids_form_resent) await saveValue('kids_form_resent', today());
    };
    // родина відповіла, що дітей немає / не стосується — більше не надсилаємо
    const no = document.createElement('button'); no.type = 'button'; no.className = 'btn-secondary btn-small';
    no.textContent = '🚫 Дітей немає / не актуально';
    no.title = 'Родина відповіла, що анкета їх не стосується — більше не надсилаємо й не нагадуємо';
    no.onclick = async () => { if (!c.vals.kids_form_none) await saveValue('kids_form_none', today()); };
    if (extra) {
      const back = document.createElement('button'); back.type = 'button'; back.className = 'btn-link'; back.textContent = 'скасувати';
      back.onclick = () => box.replaceWith(kidsFormEl(c)); box.append(sel, ' ', btn, ' ', back);
    } else box.append(sel, ' ', btn, ' ', no);
    if (withPhone.length === 1) sel.hidden = true, box.prepend(document.createTextNode(`Кому: ${fio(withPhone[0].person)} `));
    return box;
  }

  // Налаштування (адміністратор): посилання і текст
  async function loadKidsFormEditor() {
    const box = $('cab-kids-form'); if (!box) return;
    box.hidden = false;
    await loadKidsSet(true);
    // зведення по всіх кабінетах (лише адміністратор)
    const { data: sm } = await db.rpc('kids_form_summary');
    const MOD = { '200': '200', '300': '300', bzv: 'БЗВ', pol: 'Полон', vet: 'Ветерани' }, ORDER = ['none', 'wait1', 'repeat', 'wait2', 'dnd', 'nokids', 'filled'];
    const by = {}; (sm || []).forEach((r) => { (by[r.module] = by[r.module] || {})[r.state] = Number(r.n); });
    $('kf-summary').innerHTML = !sm || !sm.length ? '' : `<table class="kf-sum"><thead><tr><th></th>${ORDER.map((k) => `<th>${KIDS_LABEL[k]}</th>`).join('')}</tr></thead><tbody>${
      Object.keys(MOD).filter((m) => by[m]).map((m) => `<tr><th>${MOD[m]}</th>${ORDER.map((k) => `<td>${by[m][k] || ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    $('kf-url').value = kidsSet.url; $('kf-text').value = kidsSet.text || KIDS_TEXT_DEFAULT; $('kf-text-self').value = kidsSet.textSelf || KIDS_TEXT_SELF_DEFAULT; if ($('kf-text-cold')) $('kf-text-cold').value = kidsSet.textCold || '';
    $('kf-save').onclick = async (ev) => {
      const b = ev.currentTarget; if (b.disabled) return;
      const url = $('kf-url').value.trim(), text = $('kf-text').value.trim(), textSelf = $('kf-text-self').value.trim(), textCold = $('kf-text-cold') ? $('kf-text-cold').value.trim() : kidsSet.textCold;
      if (url && !safeUrl(url)) { Persons.toast('Вставте повне посилання, що починається з https://'); return; }
      b.disabled = true;
      const now = new Date().toISOString();
      const { error } = await db.from('app_settings').upsert([{ key: 'kids_form_url', value: url, updated_at: now }, { key: 'kids_form_text', value: text, updated_at: now }, { key: 'kids_form_text_self', value: textSelf, updated_at: now }, { key: 'kids_form_text_cold', value: textCold, updated_at: now }], { onConflict: 'key' });
      b.disabled = false;
      if (error) { console.error(error); Persons.toast('Не вдалося зберегти'); return; }
      kidsSet.url = url; kidsSet.text = text; kidsSet.textSelf = textSelf; kidsSet.textCold = textCold; Persons.toast('Анкету «Діти» збережено');
    };
  }
  // ---------- Нагороди у справі ----------
  // Одна справа — кілька нагород. Кожна: вид (довідник), посмертно, стан, кому вручено (з «Родини»), дата, ким/де, № документа, примітка.
  const AWARD_ST = ['подано', 'погоджено', 'є', 'вручено', 'відмовлено', 'не подаємо'];
  const AWARD_ST_LABEL = { 'подано': '📝 подано', 'погоджено': '👍 погоджено', 'є': '🎖 є (ще не вручено)', 'вручено': '✅ вручено', 'відмовлено': '✖ відмовлено', 'не подаємо': '— не подаємо' };
  const awardsOf = (c) => c.case_awards || (c.case_awards = []);
  const awardName = (a) => {
    const t = awardTypes.find((x) => x.id === a.award_type_id);
    return [t ? t.name : 'Нагорода', a.award_other].filter(Boolean).join(': ');
  };
  // коротко для списку справ і підказки
  const awardsText = (c) => awardsOf(c).map((a) => `${awardName(a)} — ${a.status}${a.posthumous ? ' (посмертно)' : ''}`).join('\n');
  // фільтр у списку: any | handed | notyet | submitted | refused | none | t:<id>
  function awardMatch(c, f) {
    const xs = awardsOf(c);
    if (f === 'none') return !xs.some((a) => !['відмовлено', 'не подаємо'].includes(a.status));
    if (f === 'any') return xs.some((a) => !['відмовлено', 'не подаємо'].includes(a.status));
    if (f === 'handed') return xs.some((a) => a.status === 'вручено');
    if (f === 'notyet') return xs.some((a) => a.status === 'є' || a.status === 'погоджено');
    if (f === 'submitted') return xs.some((a) => a.status === 'подано');
    if (f === 'refused') return xs.some((a) => a.status === 'відмовлено' || a.status === 'не подаємо');
    if (f.startsWith('t:')) return xs.some((a) => String(a.award_type_id) === f.slice(2));
    return true;
  }
  function awardsChip(c) {
    const xs = awardsOf(c); if (!xs.length) return '';
    const h = xs.filter((a) => a.status === 'вручено').length;
    const live = xs.filter((a) => !['відмовлено', 'не подаємо'].includes(a.status)).length;
    return live ? (h === live ? `✅ ${h}` : `${h}/${live}`) : '—';
  }

  function awardsEl() {
    const c = current; const ro = !!acc().readOnly;
    const wrap = document.createElement('div'); wrap.className = 'case-awards';
    const xs = awardsOf(c);
    if (!xs.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Нагород ще не внесено.'; wrap.appendChild(p); }
    xs.forEach((a) => wrap.appendChild(awardRow(c, a, ro)));
    if (!ro) {
      const add = document.createElement('button'); add.type = 'button'; add.className = 'btn-secondary'; add.textContent = '➕ Додати нагороду';
      add.onclick = async () => {
        add.disabled = true;
        const row = { case_id: c.id, award_type_id: null, posthumous: module === '200', status: 'є' };
        const { data, error } = await db.from('case_awards').insert(row).select('id, award_type_id, award_other, posthumous, status, recipient_person_id, handed_at, handed_by, doc_no, note').single();
        add.disabled = false;
        if (error) { console.error(error); Persons.toast('Не вдалося додати нагороду'); return; }
        xs.push(data); c.updated_at = new Date().toISOString();
        renderStages(); loadHistory();
        const sel = document.querySelector(`.award-row[data-id="${data.id}"] [data-f="award_type_id"]`); if (sel) sel.focus();
      };
      wrap.appendChild(add);
    }
    return wrap;
  }

  function awardRow(c, a, ro) {
    const row = document.createElement('div'); row.className = 'award-row' + (a.status === 'вручено' ? ' is-handed' : ''); row.dataset.id = a.id;
    const kinOpts = c.kin.map((k) => `<option value="${k.person.id}">${esc(k.relation_degree + ': ' + fio(k.person))}</option>`).join('');
    row.innerHTML = `
      <label class="aw-type">Нагорода<select data-f="award_type_id"><option value="">— оберіть —</option>${awardTypes.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label>
      <label class="aw-other">Назва / уточнення<input data-f="award_other" placeholder="напр., ступінь, назва іншої нагороди"></label>
      <label class="aw-st">Стан<select data-f="status">${AWARD_ST.map((s) => `<option value="${s}">${esc(AWARD_ST_LABEL[s])}</option>`).join('')}</select></label>
      <label class="aw-post"><input type="checkbox" data-f="posthumous"> посмертно</label>
      <label class="aw-to">Кому вручено<select data-f="recipient_person_id"><option value="">—</option>${kinOpts}</select></label>
      <label class="aw-date">Дата вручення<input type="date" data-f="handed_at"></label>
      <label class="aw-by">Ким / де вручено<input data-f="handed_by" placeholder="напр., командир бригади, м. Запоріжжя"></label>
      <label class="aw-doc">№ указу / наказу<input data-f="doc_no"></label>
      <label class="aw-note">Примітка<textarea rows="1" data-f="note"></textarea></label>
      <button type="button" class="btn-link aw-del" title="Видалити цю нагороду зі справи">🗑 Видалити</button>`;
    const q = (f) => row.querySelector(`[data-f="${f}"]`);
    q('award_type_id').value = a.award_type_id || '';
    q('award_other').value = a.award_other || '';
    q('status').value = a.status || 'є';
    q('posthumous').checked = !!a.posthumous;
    if (a.recipient_person_id && !c.kin.some((k) => k.person.id === a.recipient_person_id)) q('recipient_person_id').add(new Option('(родич не в цій справі)', a.recipient_person_id));
    q('recipient_person_id').value = a.recipient_person_id || '';
    q('handed_at').value = a.handed_at || '';
    q('handed_by').value = a.handed_by || '';
    q('doc_no').value = a.doc_no || '';
    q('note').value = a.note || '';
    const save = async (patch) => {
      const { error } = await db.from('case_awards').update(patch).eq('id', a.id);
      if (error) { console.error(error); Persons.toast('Не вдалося зберегти'); return false; }
      Object.assign(a, patch); c.updated_at = new Date().toISOString();
      Persons.toast('Збережено'); loadHistory(); return true;
    };
    q('award_type_id').onchange = () => save({ award_type_id: q('award_type_id').value ? Number(q('award_type_id').value) : null });
    ['award_other', 'handed_by', 'doc_no', 'note'].forEach((f) => { q(f).onchange = () => save({ [f]: q(f).value.trim() || null }); });
    q('posthumous').onchange = () => save({ posthumous: q('posthumous').checked });
    q('recipient_person_id').onchange = () => save({ recipient_person_id: q('recipient_person_id').value || null });
    q('handed_at').onchange = async () => {
      const d = q('handed_at').value || null;
      const patch = { handed_at: d };
      if (d && a.status !== 'вручено') { patch.status = 'вручено'; q('status').value = 'вручено'; }   // є дата вручення — отже вручено
      if (await save(patch)) row.classList.toggle('is-handed', a.status === 'вручено');
    };
    q('status').onchange = async () => { if (await save({ status: q('status').value })) { row.classList.toggle('is-handed', a.status === 'вручено'); renderStages(); } };
    row.querySelector('.aw-del').onclick = async () => {
      if (!confirm(`Видалити нагороду «${awardName(a)}» зі справи?`)) return;
      const { error } = await db.from('case_awards').delete().eq('id', a.id);
      if (error) { console.error(error); Persons.toast('Не вдалося видалити'); return; }
      c.case_awards = awardsOf(c).filter((x) => x !== a);
      Persons.toast('Нагороду видалено'); renderStages(); loadHistory();
    };
    if (ro) row.querySelectorAll('input, select, textarea, button').forEach((el) => { el.disabled = true; });
    return row;
  }
  // ---------- Нова справа ----------
  function openNew() {
    const d = $('cab-new'); d.querySelector('form').reset();
    $('cab-new-title').textContent = ui().newTitle;
    const sel = $('cab-new-cell'); sel.innerHTML = '<option value="">— не вказано —</option>';
    const A = acc();
    if (!isAdmin) sel.innerHTML = '';
    [...Persons.ctx().cells].filter(([cid]) => isAdmin || A.cells.includes(cid)).forEach(([cid, n]) => sel.add(new Option(n, cid)));
    if (!isAdmin && !sel.options.length) { Persons.toast('Вам не призначено жодного осередку — зверніться до адміністратора'); return; }
    d.showModal();
  }
  // адміністратору: коли Google-дзеркало оновлювалось і чи без помилок
  async function mirrorStatus() {
    const el = $('cab-mirror'); if (!el) return;
    const { data } = await db.rpc('mirror_status');
    if (!data || !(data.sheet_200 || data.sheet_300 || data.sheet_bzv || data.sheet_pol || data.sheet_vet)) return;
    const t = data.last_write ? new Date(data.last_write).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    const bad = /^помилка/.test(data.last_status || '');
    el.innerHTML = '';
    el.append(bad ? '⚠ Google-дзеркало: помилка · ' : `Google-дзеркало: оновлено ${t} · `);
    // кожен модуль — своя таблиця; якщо таблиця спільна — одне посилання
    const links = [];
    [['200', data.sheet_200], ['300', data.sheet_300], ['БЗВ', data.sheet_bzv], ['Звільнені з полону', data.sheet_pol], ['Ветерани', data.sheet_vet]]
      .forEach(([label, id]) => { if (!id) return; const same = links.find((l) => l[1] === id); if (same) same[0] += ' / ' + label; else links.push([label, id]); });
    links.forEach(([label, id], i) => {
      if (i) el.append(' · ');
      const a = document.createElement('a');
      a.href = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = label;
      el.append(a);
    });
    // джерело анкет «Діти» (Google Форма) — не дзеркало, лише для зручності
    if (data.sheet_kids) {
      const a = document.createElement('a');
      a.href = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(data.sheet_kids)}/edit`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'анкети «Діти»';
      el.append(' · ', a);
    }
    // резервна копія бази
    const bkBad = /^помилка/.test(data.backup_status || '');
    const bk = data.backup_last ? new Date(data.backup_last).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null;
    el.append(bk && !bkBad ? ` · копія бази: ${bk}` : ' · копія бази: ⚠ не налаштована');
    el.title = [data.last_status, data.backup_status].filter(Boolean).join('\n');
    el.classList.toggle('is-bad', bad); el.hidden = false;
  }

  let creating = false;
  async function submitNew(e) {
    e.preventDefault(); const f = e.target; const g = (n) => f.elements[n].value.trim();
    if (!g('ln') || !g('fn')) { Persons.toast('Вкажіть прізвище та ім’я'); return; }
    if (badName(g('ln'), g('fn'), g('pn'))) return;
    // двійники: база шукає серед УСІХ справ модуля (і завершених, і чужих осередків) — повертає лише номери справ
    let dups = [];
    { const r = await db.rpc('find_case_duplicates', { p_module: module, p_last: nm(g('ln')), p_first: nm(g('fn')), p_patr: g('pn') ? nm(g('pn')) : '' });
      if (!r.error) dups = r.data || [];
      else { const full = [g('ln'), g('fn')].join(' ').toLowerCase(); dups = cases.filter((c) => fio(c.person).toLowerCase().startsWith(full)).map((c) => c.journal_id); } }
    if (dups.length && !confirm(`Справа з таким ПІБ уже є: ${dups.join(', ')}.\n\nСкоріше за все, це та сама людина — відкрийте наявну справу (пошук за номером), а не створюйте нову.\n\nСтворити ще одну справу все одно (лише якщо це точно інша людина — повний тезка)?`)) return;
    // одне натискання — одна справа: кнопка блокується до відповіді сервера
    if (creating) return;
    creating = true;
    const btn = f.querySelector('button[type="submit"]'); const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Створюємо…';
    let data, error;
    try {
      ({ data, error } = await db.rpc('create_case', { p_module: module, p_last: nm(g('ln')), p_first: nm(g('fn')),
        p_patr: g('pn') ? nm(g('pn')) : '', p_cell: g('cell') ? Number(g('cell')) : null }));
    } finally { creating = false; btn.disabled = false; btn.textContent = label; }
    if (error) { console.error(error); Persons.toast(/Немає доступу/.test(error.message || '') ? 'Немає доступу до цього осередку' : 'Не вдалося створити справу'); return; }
    $('cab-new').close();
    await load();
    openCase(data);
  }

  // у справі є зміни, зроблені без зв’язку і не надіслані через чужі правки — показати й дати вибрати
  function showCasePending(c) {
    let box = $('case-pending');
    if (!box) { box = document.createElement('div'); box.id = 'case-pending'; box.className = 'form-pending'; $('case-stages').before(box); }
    const its = Outbox.items('cv').filter((x) => x.args.p_case === c.id && x.conflict);
    if (!its.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false; box.innerHTML = '';
    its.forEach((it) => {
      const lab = (defs.find((d) => d.key === it.args.p_key) || {}).label || it.args.p_key;
      const row = document.createElement('div');
      row.innerHTML = `⚠ «<b></b>»: ваше (без зв’язку) — <q class="mine"></q>, зараз у справі — <q class="theirs"></q> (змінив(ла) <span class="who"></span>). <button type="button" class="btn-small" data-a="mine">Залишити моє</button> <button type="button" class="btn-small btn-link" data-a="theirs">Взяти чинне</button>`;
      row.querySelector('b').textContent = lab;
      row.querySelector('.mine').textContent = it.args.p_value || '(порожньо)';
      row.querySelector('.theirs').textContent = it.conflict.value == null ? '(порожньо)' : it.conflict.value;
      row.querySelector('.who').textContent = it.conflict.by || '—';
      row.querySelector('[data-a="mine"]').onclick = () => { Outbox.drop('cv', it.key); c.base[it.args.p_key] = it.conflict.value; saveValue(it.args.p_key, it.args.p_value, true).then(() => showCasePending(c)); };
      row.querySelector('[data-a="theirs"]').onclick = () => { Outbox.drop('cv', it.key); c.vals[it.args.p_key] = it.conflict.value; c.base[it.args.p_key] = it.conflict.value; refreshStages(); renderHead(); showCasePending(c); };
      box.appendChild(row);
    });
  }

  async function saveValue(key, value, force) {
    const c = current || shownCase; if (!c) return;   // так само: зберегти в справу, чиє поле редагували
    if (!c.base) c.base = { ...c.vals };
    const prev = c.vals[key];
    c.vals[key] = value || null;   // одразу в справі — навіть без зв’язку перемальовка не «зітре» введене
    const res = await Outbox.send('cv', c.id + '|' + key,
      { p_case: c.id, p_key: key, p_value: value || null, p_base: c.base[key] == null ? null : String(c.base[key]), p_force: !!force },
      { title: c.journal_id, field: (defs.find((d) => d.key === key) || {}).label || key });
    if (res.offline) { c.next = nextAction(c); renderHead(); return; }   // плашка внизу: «Немає зв’язку — N змін чекають»
    if (res.data && res.data.conflict) {
      const lab = (defs.find((d) => d.key === key) || {}).label || key;
      const theirs = res.data.value == null ? '(порожньо)' : `«${res.data.value}»`;
      if (confirm(`⚠ Поле «${lab}» у справі ${c.journal_id} тим часом змінив(ла) ${res.data.by} на ${theirs}.\n\nОК — залишити ВАШЕ значення «${value || ''}».\nСкасувати — взяти їхнє ${theirs}.`)) return saveValue(key, value, true);
      c.vals[key] = res.data.value; c.base[key] = res.data.value;
      c.next = nextAction(c); renderHead(); refreshStages(); loadHistory();
      return;
    }
    if (res.error) { console.error(res.error); c.vals[key] = prev; Persons.toast('Не вдалося зберегти: ' + (res.error.message || '')); refreshStages(); return; }
    c.base[key] = value || null;
    c.next = nextAction(c);
    Persons.toast('Збережено');
    renderHead(); refreshStages();
    loadHistory();
  }

  async function saveCase(patch) {
    const c = current;
    let error;
    if ('cell_id' in patch && !isAdmin) {
      // осередок оператор змінює сам (через базу — з перевіркою доступу); у чужий осередок — після підтвердження
      const mine = (acc().cells || []).includes(patch.cell_id);
      if (patch.cell_id && !mine && !confirm(`Передати справу в осередок «${Persons.ctx().cells.get(patch.cell_id) || ''}»?\n\nЦе не ваш осередок — після передачі справа зникне з вашого кабінету.`)) {
        $('case-cell').value = c.cell_id || ''; renderHead(); return false;
      }
      ({ error } = await db.rpc('set_case_cell', { p_case: c.id, p_cell: patch.cell_id }));
      const rest = { ...patch }; delete rest.cell_id;
      if (!error && Object.keys(rest).length) ({ error } = await db.from('cases').update(rest).eq('id', c.id));
      if (!error && patch.cell_id && !mine) { Object.assign(c, patch); cases = cases.filter((x) => x.id !== c.id); Persons.toast('Справу передано в інший осередок'); closeCase(); load(); return; }
    } else {   // статус, виконавець тощо — через чергу: без зв’язку не губиться
      const res = await Outbox.send('case', c.id + '|' + Object.keys(patch).sort().join(','), { id: c.id, patch }, { title: c.journal_id });
      if (res.offline) { Object.assign(c, patch); if ('status' in patch) c.next = nextAction(c); renderHead(); refreshStages(); return true; }
      error = res.error;
    }
    if (error) { console.error(error); Persons.toast('Не вдалося зберегти' + (error.message && /осередок|доступу|перегляд/.test(error.message) ? ': ' + error.message : '')); return; }
    Object.assign(c, patch);
    if ('status' in patch) { c.next = nextAction(c); renderHead(); refreshStages(); }
    $('case-take').hidden = c.executor_id === me;
    if ('executor_id' in patch) renderHelpers();
    Persons.toast('Збережено');
    loadHistory();
  }

  let histSeq = 0;
  async function loadHistory() {
    const c = current; if (!c) return;
    { const u = $('case-history'); if (u.dataset.case !== c.id) { u.innerHTML = '<li class="muted">Завантаження…</li>'; u.dataset.case = c.id; } }
    const my = ++histSeq;   // швидко відкрили іншу справу — стару відповідь не показуємо (була історія чужої справи)
    const { data } = await db.from('case_history').select('*').eq('case_id', c.id).order('changed_at', { ascending: false }).limit(100);
    if (my !== histSeq || current !== c) return;
    const label = new Map(defs.map((d) => [d.key, d.label]));
    label.set('status', 'Статус'); label.set('executor', 'Виконавець'); label.set('cell', 'Осередок');
    label.set('helpers', 'Допомагають'); label.set('responsible_staff', 'Відповідальний (по осередку)'); label.set('contact_person', 'Контактна особа'); label.set('award', '🎖 Нагорода');
    Object.entries(P_LABELS).forEach(([k, l]) => label.set(k, l));
    const ul = $('case-history'); ul.innerHTML = '';
    (data || []).forEach((h) => {
      const li = document.createElement('li');
      const src = h.source === 'sheet' ? 'у таблиці' : h.source === 'import' ? 'імпорт' : 'у кабінеті';
      li.innerHTML = '<span class="muted"></span> <b></b>: <span></span>';
      li.children[0].textContent = `${new Date(h.changed_at).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' })} · ${staff.get(h.changed_by) || '—'} · ${src}`;
      li.children[1].textContent = label.get(h.field) || h.field;
      const fmtV = (x) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? fmt(x) : x);
      li.children[2].textContent = h.old_value ? `${fmtV(h.old_value)} → ${fmtV(h.new_value) || '(порожньо)'}` : (fmtV(h.new_value) || '(порожньо)');
      ul.appendChild(li);
    });
    if (!ul.children.length) ul.innerHTML = '<li class="muted">Змін ще не було.</li>';
  }

  async function copyLink(query, okText) {
    const url = `${location.origin}${location.pathname}${query}`;
    try { await navigator.clipboard.writeText(url); Persons.toast(okText); }
    catch { prompt('Скопіюйте посилання:', url); }
  }

  // ---------- Налаштування етапів (адміністратор) ----------
  async function openSettings() {
    loadUnitsEditor(); loadKidsFormEditor();
    const { data } = await db.from('case_stage_defs').select('*').eq('module', module).order('sort');
    const tb = $('cab-set-table').tBodies[0]; tb.innerHTML = '';
    $('cab-set-title').textContent = `Поля справи — ${ui().short === ui().title ? ui().title : 'кабінет ' + ui().short}`;
    const keys = (data || []).map((d) => [d.key, d.label]);
    const row = (d) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input data-f="label"></td>
        <td><select data-f="section">${SECTIONS[module].filter(([k]) => k !== 'family' || module).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}<option value="head">Шапка (з журналу)</option></select></td>
        <td><select data-f="kind"><option value="text">текст</option><option value="date">дата</option><option value="list">список</option><option value="bool">так/ні</option><option value="link">посилання</option></select></td>
        <td><input data-f="options" placeholder="через кому"></td>
        <td><select data-f="remind_after"><option value="">—</option>${keys.map(([k, l]) => `<option value="${k}">${l.replace(/</g, '&lt;')}</option>`).join('')}</select></td>
        <td><input data-f="remind_days" type="number" min="0" style="width:5rem"></td>
        <td><input data-f="sort" type="number" style="width:5rem"></td>
        <td><input data-f="active" type="checkbox"></td>
        <td><button type="button" class="btn-link" data-save>Зберегти</button></td>`;
      const q = (f) => tr.querySelector(`[data-f="${f}"]`);
      q('label').value = d.label || ''; q('kind').value = d.kind || 'text'; q('section').value = d.section || 'other';
      q('options').value = (d.options || []).join(', '); q('remind_after').value = d.remind_after || '';
      q('remind_days').value = d.remind_days ?? ''; q('sort').value = d.sort ?? 0; q('active').checked = d.active !== false;
      tr.querySelector('[data-save]').onclick = async (ev) => {
        const sbtn = ev.currentTarget; if (sbtn.disabled) return;
        const rec = {
          module, label: q('label').value.trim(), kind: q('kind').value, section: q('section').value,
          options: q('options').value.split(',').map((x) => x.trim()).filter(Boolean),
          remind_after: q('remind_after').value || null,
          remind_days: q('remind_days').value === '' ? null : Number(q('remind_days').value),
          sort: Number(q('sort').value || 0), active: q('active').checked,
          sheet_column: d.sheet_column || q('label').value.trim()
        };
        if (!rec.label) { Persons.toast('Вкажіть назву етапу'); return; }
        sbtn.disabled = true;     // подвійний клік не створить два однакові поля
        const res = d.id
          ? await db.from('case_stage_defs').update(rec).eq('id', d.id)
          : await db.from('case_stage_defs').insert({ ...rec, key: 'custom_' + Date.now().toString(36) });
        sbtn.disabled = false;
        if (res.error) { console.error(res.error); Persons.toast('Не вдалося зберегти етап'); return; }
        Persons.toast('Етап збережено');
        openSettings();
      };
      return tr;
    };
    (data || []).forEach((d) => tb.appendChild(row(d)));
    tb.appendChild(row({ sort: ((data || []).slice(-1)[0]?.sort || 0) + 10, active: true }));
    if (!$('cab-settings').open) $('cab-settings').showModal();
  }

  // ---------- Довідник бригад (адміністратор) ----------
  async function loadUnitsEditor() {
    const tb = $('cab-units-table').tBodies[0]; tb.innerHTML = '';
    const { data, error } = await db.from('mp_units').select('id, name, sort, active').order('sort').order('name');
    if (error) { console.error(error); tb.innerHTML = '<tr><td colspan="4" class="muted">Не вдалося завантажити бригади</td></tr>'; return; }
    const row = (u) => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td><input data-f="name" placeholder="Назва, напр. 42 ОБрМП"></td><td><input data-f="sort" type="number" style="width:5rem"></td><td><input data-f="active" type="checkbox"></td><td><button type="button" class="btn-link" data-save></button></td>';
      const q = (f) => tr.querySelector(`[data-f="${f}"]`);
      q('name').value = u.name || ''; q('sort').value = u.sort ?? ''; q('active').checked = u.active !== false;
      const b = tr.querySelector('[data-save]'); b.textContent = u.id ? 'Зберегти' : 'Додати';
      b.onclick = async () => {
        if (b.disabled) return;
        const name = q('name').value.replace(/\s+/g, ' ').trim();
        if (!name) { Persons.toast('Вкажіть назву бригади'); return; }
        const sortN = q('sort').value === '' ? (parseInt(name, 10) || 999) : Number(q('sort').value);
        const rec = { name, sort: sortN, active: q('active').checked };
        b.disabled = true;
        const res = u.id ? await db.from('mp_units').update(rec).eq('id', u.id) : await db.from('mp_units').insert(rec);
        b.disabled = false;
        if (res.error) { console.error(res.error); Persons.toast(/duplicate|unique/i.test(res.error.message) ? 'Така бригада вже є' : 'Не вдалося зберегти бригаду'); return; }
        Persons.toast(u.id ? 'Бригаду збережено' : 'Бригаду додано');
        await Persons.reloadUnits().catch((e) => console.error(e));
        loadUnitsEditor();
      };
      return tr;
    };
    (data || []).forEach((u) => tb.appendChild(row(u)));
    tb.appendChild(row({ active: true }));
  }

  // Відкрити справу за посиланням ?case=200-0123
  async function openByJournal(jid) {
    module = /^300/.test(jid) ? '300' : /^БЗВ/i.test(jid) ? 'bzv' : /^ПОЛ/i.test(jid) ? 'pol' : /^ВЕТ/i.test(jid) ? 'vet' : '200';
    await load();
    let c = cases.find((x) => x.journal_id === jid);
    if (!c) {   // завершена справа — довантажуємо лише її
      const { data } = await db.from('cases').select('id').eq('journal_id', jid).maybeSingle();
      if (data) { await addCases([data.id]); c = cases.find((x) => x.journal_id === jid); }
    }
    if (c) openCase(c.id);
    else Persons.toast(`Справу ${jid} не знайдено або немає доступу`);
  }

  // ---------- «Мої списки» під блоком «Сьогодні» ----------
  // Показуємо списки, де я — адресат (shared_with) або автор, і в яких ще хтось є. Клік — відкриває список;
  // у списку «Анкета «Діти»» — одразу кнопка «▶ Розіслати». Запит — не частіше ніж раз на хвилину.
  let myListsAt = 0, myLists = [];
  async function renderMyLists(force) {
    const box = $('cab-mylists'); if (!box || !db || !me) return;
    if (force || Date.now() - myListsAt > 60000) {
      const { data, error } = await db.from('person_lists').select('id, name, due_date, status, person_list_members(count)')
        .or(`owner_id.eq.${me},shared_with.cs.{${me}}`).order('name');
      if (error) { console.error(error); return; }
      myListsAt = Date.now();
      myLists = (data || []).map((l) => ({ ...l, n: (l.person_list_members && l.person_list_members[0] && l.person_list_members[0].count) || 0 }))
        .filter((l) => l.n > 0 && l.status !== 'Виконано' && l.status !== 'Архів');
    }
    box.hidden = !myLists.length; box.innerHTML = '';
    if (!myLists.length) return;
    const kids = (l) => /^Анкета «Діти» (·|\(тест\))/.test(l.name);
    const order = (l) => (kids(l) ? 0 : /^Адреси/.test(l.name) ? 1 : /^Поховання/.test(l.name) ? 2 : 3);
    const h = document.createElement('h2'); h.textContent = 'Мої списки'; box.appendChild(h);
    const ul = document.createElement('ul'); ul.className = 'mylists';
    [...myLists].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, 'uk')).forEach((l) => {
      const li = document.createElement('li'); li.className = 'mylist' + (kids(l) ? ' mylist-kids' : '');
      const due = l.due_date && l.due_date < today() ? ' mylist-over' : '';
      li.innerHTML = `<button type="button" class="btn-link mylist-name"></button> <span class="mylist-n${due}"></span> <span class="mylist-act"></span>`;
      const nm = li.querySelector('.mylist-name');
      let nmTxt = l.name; const cm = nmTxt.match(/ · ((?:🧊|🔀)[^·]*)$/); if (cm) nmTxt = nmTxt.slice(0, cm.index);
      const om = nmTxt.match(/ · (⚠ ПРОСТРОЧЕНО: перенесено на .+)$/);
      nm.textContent = (om ? nmTxt.slice(0, om.index) : nmTxt).replace(/ — до виконання$/, '');
      if (cm) { const sp = document.createElement('span'); sp.className = 'list-cold'; sp.textContent = cm[1]; nm.after(' ', sp); }
      if (om) { const sp = document.createElement('span'); sp.className = 'list-overdue'; sp.textContent = om[1]; nm.after(' ', sp); }
      nm.title = 'Відкрити список'; nm.onclick = () => Lists.openById(l.id);
      li.querySelector('.mylist-n').textContent = `${l.n} ${plural(l.n, 'особа', 'особи', 'осіб')}`;
      if (kids(l)) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-primary btn-small';
        b.textContent = '▶ Розіслати'; b.title = 'Відкрити список і почати розсилку анкети через WhatsApp';
        b.onclick = () => Lists.openById(l.id, true);
        li.querySelector('.mylist-act').appendChild(b);
      }
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }
  // ---------- Пошук по всіх модулях ----------
  // Сервер (search_all_cases) повертає лише справи, які співробітник має право відкрити. Клік — відкриває справу в її модулі.
  let allTimer = null, allSeq = 0;
  function initAllSearch() {
    const btn = $('cab-all-btn'), dlg = $('cab-all-dlg'), inp = $('cab-all-q'), out = $('cab-all-res');
    if (!btn || !dlg) return;
    btn.addEventListener('click', () => {
      const q = $('cab-search').value.trim();   // що вже набрано в пошуку модуля — переносимо
      if (q && !inp.value) inp.value = q;
      dlg.showModal(); inp.focus(); inp.select();
      if (inp.value.trim().length >= 2) runAll();
    });
    $('cab-all-close').addEventListener('click', () => dlg.close());
    inp.addEventListener('input', () => { clearTimeout(allTimer); allTimer = setTimeout(runAll, 350); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(allTimer); runAll(); } });
    async function runAll() {
      const q = inp.value.trim();
      if (q.length < 2) { out.innerHTML = '<p class="muted">Введіть щонайменше 2 символи: прізвище, ім’я, номер справи або телефон.</p>'; return; }
      const seq = ++allSeq;
      out.innerHTML = '<p class="muted">Шукаю…</p>';
      const { data, error } = await db.rpc('search_all_cases', { p_q: q });
      if (seq !== allSeq) return;   // уже набрали інше
      if (error) { console.error(error); out.innerHTML = '<p class="muted">Не вдалося виконати пошук.</p>'; return; }
      if (!data || !data.length) { out.innerHTML = '<p class="muted">Нічого не знайдено в жодному модулі (серед справ, до яких у вас є доступ).</p>'; return; }
      const by = {};
      data.forEach((r) => { (by[r.module] = by[r.module] || []).push(r); });
      out.innerHTML = '';
      const sum = document.createElement('p'); sum.className = 'muted';
      sum.textContent = `Знайдено: ${data.length}${data.length >= 200 ? ' (показано перші 200 — уточніть запит)' : ''} — ` +
        MODS.filter((m) => by[m]).map((m) => `${MOD_UI[m].short}: ${by[m].length}`).join(', ');
      out.appendChild(sum);
      MODS.filter((m) => by[m]).forEach((m) => {
        const h = document.createElement('h3'); h.className = `cab-all-mod cab-mod-${m}`; h.textContent = MOD_UI[m].title; out.appendChild(h);
        const ul = document.createElement('ul'); ul.className = 'cab-all-list';
        by[m].forEach((r) => {
          const li = document.createElement('li');
          const a = document.createElement('a'); a.href = caseHref(r.journal_id);
          a.innerHTML = `<b>${esc(r.journal_id)}</b> ${esc(r.fio)}`;
          a.addEventListener('click', (e) => { e.preventDefault(); dlg.close(); openByJournal(r.journal_id); });
          li.appendChild(a);
          const meta = [r.status, r.executor ? 'вик.: ' + r.executor : '', r.hit ? 'знайдено за: ' + r.hit : ''].filter(Boolean).join(' · ');
          if (meta) { const s = document.createElement('span'); s.className = 'muted'; s.textContent = ' — ' + meta; li.appendChild(s); }
          ul.appendChild(li);
        });
        out.appendChild(ul);
      });
    }
  }
  // ---------- Дзвіночок: сповіщення для мене (виконавця) + лічильники на вкладці ----------
  const NOTE = {
    overdue: ['Прострочено', 'n-over'], today: ['На сьогодні', 'n-now'],
    new: ['Нова справа у вашому осередку', 'n-new'], assigned: ['Вас призначено у справі (виконавець / відповідальна особа)', 'n-new']
  };
  let notes = [], bellWired = false;
  // дзвіночок: не частіше ніж раз на 20 с (відкриття кількох справ поспіль — один запит)
  let badgeAt = 0, badgeTimer = null;
  function badge() {
    const wait = badgeAt + 20000 - Date.now();
    if (wait > 0) { if (!badgeTimer) badgeTimer = setTimeout(() => { badgeTimer = null; badge(); }, wait); return Promise.resolve(); }
    badgeAt = Date.now();
    return badgeNow();
  }
  async function badgeNow() {
    const tabEl = document.querySelector('.tab[data-tab="cabinet"]'); if (!tabEl || !db) return;
    const { data, error } = await db.rpc('my_notifications');
    if (error) { console.error(error); return; }
    let n = data || [];   // збираємо окремо: два одночасні виклики не мають додавати пункти в один масив
    if (isAdmin) {                                   // адміністратору — ще й збій робота-дзеркала
      const r = await db.rpc('robot_alert');
      if (r.data) n = [{ kind: 'robot', label: r.data }, ...n];
    }
    // «Чат / Задачі»: розмови, де є щось нове не від мене
    if (window.Feedback) {
      const fb = await Feedback.counts().catch(() => ({ fresh: 0 }));
      if (fb.fresh) n.push({ kind: 'fb', label: `Нове в чаті / задачах: ${fb.fresh}` });
      Feedback.refreshDot(fb);   // ті самі числа — без другого запиту
    }
    // Календар: дні народження й свята — за 3 дні (або скільки вказано)
    if (window.StaffCalendar) {
      await StaffCalendar.ready.catch(() => {});
      StaffCalendar.soon().forEach((x) => n.push({ kind: 'cal', label: x.text }));
    }
    notes = n;
    appBadge(notes.length);
    const cnt = (k) => notes.filter((x) => x.kind === k).length;
    tabEl.textContent = 'Кабінет';
    const pill = (n, cls, title) => { if (!n) return; const b = document.createElement('span'); b.className = 'tab-badge ' + cls; b.textContent = n; b.title = title; tabEl.append(' ', b); };
    pill(cnt('new') + cnt('assigned'), '', 'Нові та призначені вам справи');
    pill(cnt('overdue'), 'tab-badge-over', 'Прострочені дії у моїх справах');
    const bell = $('bell-btn'); if (!bell) return;
    bell.hidden = false;
    const nb = $('bell-count'); nb.textContent = notes.length > 99 ? '99+' : notes.length; nb.hidden = !notes.length;
    bell.classList.toggle('has-over', cnt('overdue') + cnt('robot') > 0);
    bell.title = notes.length ? `Сповіщень: ${notes.length}` : 'Сповіщень немає';
    ring();
    if (!bellWired) {
      bellWired = true;
      bell.addEventListener('click', (e) => { e.stopPropagation(); const p = $('bell-panel'); p.hidden = !p.hidden; if (!p.hidden) { renderBell(); markHeard(); } });
      document.addEventListener('click', (e) => { if (!e.target.closest('#bell-panel')) $('bell-panel').hidden = true; });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('bell-panel').hidden = true; });
      setInterval(() => { if (!document.hidden && !idleNow()) badge(); }, 10 * 60 * 1000);   // раз на 10 хв, коли людина працює; повернулись на вкладку — одразу
      document.addEventListener('visibilitychange', () => { if (!document.hidden) badge(); });
    }
    if (!$('bell-panel').hidden) renderBell();
  }
  // Мерехтіння й звук: дзвіночок блимає, доки є сповіщення, яких я ще не бачив (відкриття панелі = «побачив»).
  // Звук — коли під час роботи з’являється нове сповіщення. Без додаткових запитів до бази.
  const nkey = (x) => [x.kind, x.case_id || '', x.label || ''].join('|');
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* приватний режим */ } };
  let heard = null, heardFor = null, ringFirst = true, prevFresh = 0;
  function ring() {
    if (heardFor !== me) { heardFor = me; try { heard = new Set(JSON.parse(lsGet('bell_heard_' + me) || '[]')); } catch { heard = new Set(); } }
    const fresh = notes.filter((x) => !heard.has(nkey(x))).length;
    $('bell-btn').classList.toggle('bell-ring', fresh > 0);
    if (!ringFirst && fresh > prevFresh && lsGet('bell_mute') !== '1') beep();
    ringFirst = false; prevFresh = fresh;
  }
  function markHeard() {
    heard = new Set(notes.map(nkey)); lsSet('bell_heard_' + me, JSON.stringify([...heard].slice(0, 500)));
    prevFresh = 0; $('bell-btn').classList.remove('bell-ring');
  }
  function beep() {
    try {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const ac = beep.ac || (beep.ac = new A()); if (ac.state === 'suspended') ac.resume();
      [[880, 0], [1320, 0.18]].forEach(([f, t]) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
        const t0 = ac.currentTime + t; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
        o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + 0.4);
      });
    } catch { /* без звуку */ }
  }
  // Число сповіщень — на ярлику: у назві вкладки, на значку вкладки і (для встановленого застосунку) на іконці
  const BASE_TITLE = document.title;
  let favBase = null;
  function appBadge(n) {
    document.title = n ? `(${n > 99 ? '99+' : n}) ${BASE_TITLE}` : BASE_TITLE;
    try { if ('setAppBadge' in navigator) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch { /* немає підтримки */ }
    const link = document.querySelector('link[rel="icon"][sizes="32x32"]'); if (!link) return;
    const draw = (img) => {
      const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 32, 32);
      if (n) {
        g.fillStyle = '#d64545'; g.beginPath(); g.arc(22, 10, 10, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(n > 9 ? '9+' : String(n), 22, 11);
      }
      // svg-іконку прибираємо, щоб браузер показав саме намальований значок
      document.querySelectorAll('link[rel="icon"][type="image/svg+xml"]').forEach((l) => l.remove());
      link.href = c.toDataURL('image/png');
    };
    if (favBase) { draw(favBase); return; }
    const img = new Image(); img.onload = () => { favBase = img; draw(img); }; img.src = 'icons/favicon-32.png';
  }

  function renderBell() {
    const p = $('bell-panel'); p.innerHTML = '<h2>Сповіщення</h2>';
    { const b = document.createElement('button'); b.type = 'button'; b.className = 'link-btn bell-mute';
      const lbl = () => { b.textContent = lsGet('bell_mute') === '1' ? '🔕 Звук вимкнено' : '🔔 Звук увімкнено'; };
      lbl(); b.title = 'Звук при новому сповіщенні'; b.onclick = (e) => { e.stopPropagation(); lsSet('bell_mute', lsGet('bell_mute') === '1' ? '0' : '1'); lbl(); if (lsGet('bell_mute') !== '1') beep(); };
      p.appendChild(b); }
    if (!notes.length) { p.insertAdjacentHTML('beforeend', '<p class="muted">Нічого нового: прострочених дій, нових справ і відповідей немає.</p>'); badgeHint(p); return; }
    notes.filter((x) => x.kind === 'robot').forEach((x) => {
      const h = document.createElement('h3'); h.className = 'n-over'; h.textContent = '⚠ Робот-дзеркало'; p.appendChild(h);
      const m = document.createElement('p'); m.className = 'bell-robot'; m.textContent = x.label + '. Дані в базі в порядку; не оновлюється лише Google-таблиця. Напишіть розробнику.'; p.appendChild(m);
    });
    const cal = notes.filter((x) => x.kind === 'cal');
    if (cal.length) {
      const h = document.createElement('h3'); h.className = 'n-cal'; h.textContent = '📅 Календар'; p.appendChild(h);
      const ul = document.createElement('ul');
      cal.forEach((x) => {
        const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.className = 'bell-item';
        b.innerHTML = '<b></b>'; b.firstChild.textContent = x.label;
        b.onclick = (e) => { e.stopPropagation(); p.hidden = true; StaffCalendar.open(); };
        li.appendChild(b); ul.appendChild(li);
      });
      p.appendChild(ul);
    }
    const fbn = notes.filter((x) => x.kind === 'fb');
    if (fbn.length) {
      const h = document.createElement('h3'); h.className = 'n-new'; h.textContent = '💬 Чат / Задачі'; p.appendChild(h);
      const ul = document.createElement('ul');
      fbn.forEach((x) => {
        const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.className = 'bell-item';
        b.innerHTML = '<b></b>'; b.firstChild.textContent = x.label;
        b.onclick = () => { p.hidden = true; Feedback.open(); };
        li.appendChild(b); ul.appendChild(li);
      });
      p.appendChild(ul);
    }
    ['overdue', 'today', 'new', 'assigned'].forEach((k) => {
      const list = notes.filter((x) => x.kind === k); if (!list.length) return;
      const h = document.createElement('h3'); h.className = NOTE[k][1]; h.textContent = `${NOTE[k][0]} — ${list.length}`; p.appendChild(h);
      const ul = document.createElement('ul');
      list.slice(0, 15).forEach((x) => {
        const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.className = 'bell-item';
        b.innerHTML = '<b></b><span></span>';
        b.firstChild.textContent = x.fio;
        b.lastChild.textContent = k === 'assigned' ? `справа ${x.journal_id}${x.label ? ' · ' + x.label : ''}` : x.label ? `${x.label} · ${x.days < 0 ? `прострочено на ${-x.days} ${plural(-x.days, 'день', 'дні', 'днів')}` : 'сьогодні'}` : `справа ${x.journal_id}`;
        li.appendChild(b);
        tabLink(b, caseHref(x.journal_id), () => { p.hidden = true; document.querySelector('.tab[data-tab="cabinet"]').click(); openByJournal(x.journal_id); }); ul.appendChild(li);
      });
      p.appendChild(ul);
      if (list.length > 15) { const m = document.createElement('p'); m.className = 'muted'; m.textContent = `…і ще ${list.length - 15} — дивіться в кабінеті`; p.appendChild(m); }
    });
    badgeHint(p);
  }

  // Число на значку встановленої програми. iPhone/iPad (iOS 16.4+) показують його лише після дозволу на сповіщення —
  // просимо дозвіл кнопкою (без натиску телефон не дозволяє). Android число на значку від сайтів не показує.
  function badgeHint(p) {
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (!standalone || !('setAppBadge' in navigator) || !('Notification' in window)) return;
    const box = document.createElement('p'); box.className = 'bell-hint';
    if (Notification.permission === 'default') {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary btn-small';
      b.textContent = '📱 Показувати число на значку програми';
      b.onclick = async (e) => { e.stopPropagation(); await Notification.requestPermission().catch(() => {}); badge(); };
      box.appendChild(b);
    } else if (Notification.permission === 'denied') {
      box.classList.add('muted');
      box.textContent = 'Число на значку вимкнено в налаштуваннях телефону: Параметри → Сповіщення → Реєстр → дозволити.';
    } else return;
    p.appendChild(box);
  }

  // Відкрити кабінет із готовою вибіркою справ (з дашборда)
  function openPreset(mod, ids, label) {
    module = mod; quick = ''; preset = { ids: new Set(ids), label }; withClosed = true; closedFor = mod;
    ['cab-search', 'cab-status', 'cab-exec', 'cab-resp', 'cab-mark', 'cab-cell', 'cab-region', 'cab-unit', 'cab-dobl', 'cab-dplace', 'cab-mbox', 'cab-kids', 'cab-award', 'cab-from', 'cab-to'].forEach((id) => { $(id).value = ''; });
    if (!$('cab-case').hidden) { $('cab-case').hidden = true; $('cab-list').hidden = false; current = null; }
    document.querySelector('.tab[data-tab="cabinet"]').click();
  }

  return { init, load, openByJournal, badge, openPreset };
})();
