//@ Частина кабінету «Родина у справі».
//@ Файли src/cabinet/*.js склеюються по порядку в cabinet.js: node tools/build-cabinet.mjs (рядки //@ не потрапляють у збірку).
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

