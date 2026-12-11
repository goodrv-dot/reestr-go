// ============================================================
// «🎨 Оформлення» (значок палітри біля календаря): тема (денна, нічна, для читання, морська хвиля)
// і розмір тексту. Кожен співробітник налаштовує під себе; зберігається на цьому пристрої.
// Тема застосовується ще в boot.js — до показу сторінки, без «спалаху».
// ============================================================
window.Theme = (() => {
  const $ = (id) => document.getElementById(id);
  const THEMES = [
    ['day', '☀️ Денна', 'Як зараз — світла', ['#f3f5f6', '#133c55', '#b08a3e']],
    ['night', '🌙 Нічна', 'Темна, для вечора й ночі', ['#16191c', '#cfe0ec', '#7aa6c8']],
    ['read', '📖 Для читання', 'Теплий «папір», м’якше для очей', ['#f4ecdc', '#5a4330', '#b8893c']],
    ['sea', '🌊 Морська хвиля', 'Бірюзові відтінки', ['#e9f5f5', '#0c6b74', '#2fb3a4']]
  ];
  const SIZES = [['', 'А', 'Звичайний'], ['l', 'А+', 'Більший'], ['xl', 'А++', 'Найбільший']];
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const set = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* без сховища — лише на цей сеанс */ } };
  function apply() {
    const th = get('ui_theme'), fs = get('ui_fs'), r = document.documentElement;
    if (th && th !== 'day') r.setAttribute('data-theme', th); else r.removeAttribute('data-theme');
    if (fs) r.setAttribute('data-fs', fs); else r.removeAttribute('data-fs');
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', th === 'sea' ? '#0c6b74' : th === 'read' ? '#5a4330' : th === 'night' ? '#0e1114' : '#133c55');
  }
  function render() {
    const p = $('theme-panel'); p.innerHTML = '<h2>🎨 Оформлення</h2>';
    const cur = get('ui_theme') || 'day', fs = get('ui_fs');
    const g = document.createElement('div'); g.className = 'theme-grid'; g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Тема');
    THEMES.forEach(([k, name, hint, sw]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'theme-card'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(cur === k));
      b.innerHTML = '<b></b><span class="theme-sw">' + sw.map((c) => '<i style="background:' + c + '"></i>').join('') + '</span><small></small>';
      b.querySelector('b').textContent = name; b.querySelector('small').textContent = hint;
      b.onclick = (e) => { e.stopPropagation(); set('ui_theme', k === 'day' ? '' : k); apply(); render(); };
      g.appendChild(b);
    });
    p.appendChild(g);
    const h = document.createElement('div'); h.className = 'theme-h'; h.textContent = 'Розмір тексту'; p.appendChild(h);
    const row = document.createElement('div'); row.className = 'theme-fs';
    SIZES.forEach(([k, lbl, title]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = lbl; b.title = title; b.setAttribute('aria-label', 'Розмір тексту: ' + title); b.setAttribute('aria-pressed', String(fs === k));
      b.style.fontSize = k === 'xl' ? '1.15em' : k === 'l' ? '1.05em' : '0.95em';
      b.onclick = (e) => { e.stopPropagation(); set('ui_fs', k); apply(); render(); };
      row.appendChild(b);
    });
    p.appendChild(row);
    const note = document.createElement('p'); note.className = 'muted'; note.style.fontSize = '0.78rem'; note.style.margin = '0.6rem 0 0';
    note.textContent = 'Налаштування — лише для вас і лише на цьому пристрої (комп’ютер і телефон — окремо).';
    p.appendChild(note);
  }
  let wired = false;
  function init() {
    apply();
    const btn = $('theme-btn'); if (!btn) return; btn.hidden = false;
    if (wired) return; wired = true;
    btn.addEventListener('click', (e) => { e.stopPropagation(); const p = $('theme-panel'); p.hidden = !p.hidden; if (!p.hidden) render(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#theme-panel') && !e.target.closest('#theme-btn')) $('theme-panel').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('theme-panel').hidden = true; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return { apply };
})();
