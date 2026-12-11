// ============================================================
// «📅 Календар» (біля скріпки вгорі праворуч): дні народження співробітників і військові свята.
// За remind_days днів (типово 3) до дати — сповіщення в дзвіночку й крапка на значку календаря.
// Додає / прибирає записи лише адміністратор. Таблиця staff_calendar.
// ============================================================
window.StaffCalendar = (() => {
  const $ = (id) => document.getElementById(id);
  const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
  const MONTHS_N = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
  const WD = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  let db = null, isAdmin = false, wired = false, rows = [], readyResolve, loadedDay = '';
  const ready = new Promise((r) => { readyResolve = r; });

  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const dayKey = () => { const d = today(); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
  // дата події в заданому році (перша неділя місяця — для «плаваючих» свят)
  function dateIn(r, y) {
    if (r.rule === 'first_sun') { const d = new Date(y, r.month - 1, 1); d.setDate(1 + ((7 - d.getDay()) % 7)); return d; }
    const last = new Date(y, r.month, 0).getDate();   // 29 лютого в невисокосний рік → 28-го
    return new Date(y, r.month - 1, Math.min(r.day, last));
  }
  function next(r) {
    const t = today(); let d = dateIn(r, t.getFullYear());
    if (d < t) d = dateIn(r, t.getFullYear() + 1);
    return { date: d, days: Math.round((d - t) / 86400000) };
  }
  // «Ілюшкін Ігор Володимирович» → «Ігор Ілюшкін»
  function short(r) { if (r.kind !== 'birthday') return r.title; const p = r.title.trim().split(/\s+/); return p.length > 1 ? p[1] + ' ' + p[0] : r.title; }
  const icon = (r) => (r.kind === 'birthday' ? '🎂' : '');
  function when(days) { return days === 0 ? 'сьогодні' : days === 1 ? 'завтра' : days === 2 ? 'післязавтра' : `через ${days} ${days % 10 === 1 && days % 100 !== 11 ? 'день' : [2, 3, 4].includes(days % 10) && ![12, 13, 14].includes(days % 100) ? 'дні' : 'днів'}`; }
  function jubilee(r, d) { if (r.kind !== 'birthday' || !r.year) return ''; const age = d.getFullYear() - r.year; return age > 0 && age % 5 === 0 ? ` · ювілей — ${age}` : ''; }
  const fmt = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WD[d.getDay()]}`;

  async function load() {
    const { data, error } = await db.from('staff_calendar').select('*').eq('active', true);
    if (error) { console.error(error); return; }
    rows = data || []; loadedDay = dayKey(); dot();
  }
  // що нагадати зараз (для дзвіночка)
  function soon() {
    return rows.map((r) => ({ r, ...next(r) })).filter((x) => x.days <= (x.r.remind_days == null ? 3 : x.r.remind_days))
      .sort((a, b) => a.days - b.days)
      .map((x) => ({ days: x.days, text: `${x.r.kind === 'birthday' ? '🎂 День народження: ' + short(x.r) : x.r.title} — ${when(x.days)} (${fmt(x.date)})${jubilee(x.r, x.date)}` }));
  }
  function dot() { const b = $('cal-btn'); if (b) b.classList.toggle('cal-soon', soon().length > 0); }

  function init(client, admin) {
    db = client; isAdmin = !!admin;
    const btn = $('cal-btn'); if (!btn) { readyResolve(); return; }
    btn.hidden = false;
    load().finally(readyResolve);
    if (wired) return; wired = true;
    btn.addEventListener('click', (e) => { e.stopPropagation(); const p = $('cal-panel'); p.hidden = !p.hidden; if (!p.hidden) { if (loadedDay !== dayKey()) load().then(render); render(); } });
    document.addEventListener('click', (e) => { if (!e.target.closest('#cal-panel') && !e.target.closest('#cal-btn')) $('cal-panel').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('cal-panel').hidden = true; });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && loadedDay && loadedDay !== dayKey()) load(); });   // новий день — перерахувати нагадування
  }
  function stop() { const b = $('cal-btn'); if (b) b.hidden = true; const p = $('cal-panel'); if (p) p.hidden = true; rows = []; }
  function open() { const p = $('cal-panel'); if (!p) return; p.hidden = false; render(); }

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function render() {
    const p = $('cal-panel'); p.innerHTML = '';
    p.appendChild(el('h2', null, '📅 Календар'));
    const up = rows.map((r) => ({ r, ...next(r) })).filter((x) => x.days <= 30).sort((a, b) => a.days - b.days || a.r.kind.localeCompare(b.r.kind));
    p.appendChild(el('h3', 'cal-h', 'Найближчі 30 днів'));
    if (!up.length) p.appendChild(el('p', 'muted', 'Найближчим часом подій немає.'));
    else {
      const ul = el('ul', 'cal-list');
      up.forEach((x) => {
        const li = el('li', 'cal-item' + (x.days <= (x.r.remind_days == null ? 3 : x.r.remind_days) ? ' cal-near' : '') + (x.r.kind === 'birthday' ? ' cal-bd' : ' cal-hol'));
        li.appendChild(el('span', 'cal-date', fmt(x.date)));
        const t = el('span', 'cal-title', (icon(x.r) ? icon(x.r) + ' ' : '') + short(x.r) + jubilee(x.r, x.date));
        if (x.r.note) t.title = x.r.note;
        li.appendChild(t);
        li.appendChild(el('span', 'cal-when', when(x.days)));
        ul.appendChild(li);
      });
      p.appendChild(ul);
    }
    // усі дати — по місяцях
    const all = el('details', 'cal-all'); all.appendChild(el('summary', null, 'Усі дати за місяцями'));
    const y = today().getFullYear();
    for (let m = 1; m <= 12; m++) {
      const list = rows.filter((r) => r.month === m).map((r) => ({ r, d: dateIn(r, y) })).sort((a, b) => a.d - b.d || a.r.kind.localeCompare(b.r.kind));
      if (!list.length) continue;
      all.appendChild(el('h4', 'cal-month', MONTHS_N[m - 1]));
      const ul = el('ul', 'cal-list');
      list.forEach((x) => {
        const li = el('li', 'cal-item' + (x.r.kind === 'birthday' ? ' cal-bd' : ' cal-hol'));
        li.appendChild(el('span', 'cal-date', x.r.rule === 'first_sun' ? 'перша нд' : String(x.r.day).padStart(2, '0') + '.' + String(m).padStart(2, '0')));
        const t = el('span', 'cal-title', (icon(x.r) ? icon(x.r) + ' ' : '') + x.r.title);
        if (x.r.note) t.title = x.r.note;
        li.appendChild(t);
        if (isAdmin) {
          const del = el('button', 'cal-del', '✕'); del.type = 'button'; del.title = 'Прибрати з календаря'; del.setAttribute('aria-label', 'Прибрати: ' + x.r.title);
          del.onclick = async (e) => {
            e.stopPropagation();
            if (!confirm(`Прибрати з календаря «${x.r.title}»?`)) return;
            const { error } = await db.from('staff_calendar').update({ active: false }).eq('id', x.r.id);
            if (error) { Persons.toast('Не вдалося: ' + error.message); return; }
            rows = rows.filter((r) => r.id !== x.r.id); dot(); render(); $('cal-panel').querySelector('.cal-all').open = true;
          };
          li.appendChild(del);
        }
        ul.appendChild(li);
      });
      all.appendChild(ul);
    }
    p.appendChild(all);
    if (isAdmin) p.appendChild(addForm());
  }

  function addForm() {
    const f = el('form', 'cal-form');
    f.innerHTML = '<h3 class="cal-h">Додати (адміністратор)</h3>' +
      '<div class="cal-row"><select name="kind" aria-label="Тип"><option value="birthday">🎂 День народження</option><option value="holiday">🎖 Свято</option><option value="other">📌 Інше</option></select>' +
      '<input name="date" placeholder="дд.мм.рррр" aria-label="Дата (дд.мм або дд.мм.рррр)" inputmode="numeric" maxlength="10" required></div>' +
      '<input name="title" placeholder="Прізвище Ім’я По батькові / назва свята" aria-label="Хто / що" required maxlength="160">' +
      '<div class="cal-row"><label class="cal-small">Нагадати за <input name="rem" type="number" min="0" max="30" value="3" aria-label="За скільки днів нагадати"> дн.</label>' +
      '<button type="submit" class="btn-secondary btn-small">Додати</button></div>' +
      '<p class="muted cal-small">Для дня народження рік можна не вказувати — тоді без ювілеїв.</p>';
    f.addEventListener('click', (e) => e.stopPropagation());
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const m = f.date.value.trim().match(/^(\d{1,2})[.\-/](\d{1,2})(?:[.\-/](\d{4}))?$/);
      if (!m) { Persons.toast('Дата — у форматі дд.мм або дд.мм.рррр'); return; }
      const day = +m[1], month = +m[2], year = m[3] ? +m[3] : null;
      if (month < 1 || month > 12 || day < 1 || day > new Date(2024, month, 0).getDate()) { Persons.toast('Такої дати немає'); return; }
      const title = f.title.value.trim().replace(/\s+/g, ' '); if (!title) return;
      const rem = Math.max(0, Math.min(30, +f.rem.value || 0));
      const { data, error } = await db.from('staff_calendar').insert({ kind: f.kind.value, title, day, month, year: f.kind.value === 'birthday' ? year : null, remind_days: rem }).select('*').single();
      if (error) { Persons.toast('Не вдалося: ' + error.message); return; }
      rows.push(data); dot(); render(); Persons.toast('Додано в календар');
    });
    return f;
  }

  return { init, stop, open, soon, ready, reload: load };
})();
