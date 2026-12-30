// ============================================================
// Реєстр — вхід співробітника і запуск кабінету
// Порядок входу: пароль → код 2FA (якщо підключено) → перевірка доступу →
// зміна тимчасового пароля → обов'язкове підключення 2FA (якщо вимагається) → кабінет
// ============================================================
const { SUPABASE_URL, SUPABASE_KEY, IDLE_MINUTES } = window.APP_CONFIG;
// lock без очікування: стандартне блокування сесії між вкладками інколи «зависає» (особливо після
// тривалої паузи у фоновій вкладці) — і тоді жоден запит не відправляється, кнопки крутяться без кінця
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { lock: async (_name, _timeout, fn) => fn() }
});

const $ = (id) => document.getElementById(id);
const ROLE_LABELS = { admin: 'Адміністратор', operator: 'Оператор' };
let currentOperator = null;
let currentUserId = null;
let mfaRequiredForMe = false;
let iAmAdmin = false;   // вимкнути власну 2FA може лише адміністратор

Mfa.init(db);

// ---------- Екрани ----------
const SCREENS = ['loading', 'login-screen', 'pwchange-screen', 'app-screen', 'mfa-screen', 'mfa-enroll-screen'];
function show(id) { SCREENS.forEach((s) => { $(s).hidden = s !== id; }); }

function showLogin(message) {
  show('login-screen');
  setError(message || '');
  $('email').focus();
}

function showApp(operator, userId) {
  currentOperator = operator;
  currentUserId = userId;
  show('app-screen');
  $('user-name').textContent = operator.full_name;
  $('user-role').textContent = window.ACCESS && window.ACCESS.readOnly ? 'Керівник · лише перегляд' : (ROLE_LABELS[operator.role] || operator.role);
  startIdleTimer();
  try { Presence.start(db, userId, operator.full_name, operator.role === 'admin'); } catch (e) { console.error(e); }   // «хто зараз у програмі»
  $('staff-tab').hidden = operator.role !== 'admin';
  const A = window.ACCESS, hasCab = (A.cabMods || []).length > 0 || A.cab200 || A.cab300;
  const tabBtn = (t) => document.querySelector(`.tab[data-tab="${t}"]`);
  tabBtn('registry').hidden = !A.registry; tabBtn('dashboard').hidden = false;   // «Дашборд» — усім (без «Реєстру» — справи кабінету й карта поховань)
  tabBtn('import').hidden = !A.import; tabBtn('cabinet').hidden = !hasCab; tabBtn('lists').hidden = !(A.lists && !hasCab && !A.registry);   // «📋 Списки» — кнопки в кабінеті та в «Особах»
  tabBtn('sendpulse').hidden = !A.sendpulse;
  tabBtn('kids').hidden = !A.kids;
   // «📨 Розсилка» — лише кому увімкнули
  document.querySelectorAll('.sp-only').forEach((el) => { el.hidden = !A.sendpulse; });
  // перехід в ERP — лише для тих, хто має доступ «Реєстр» (і адміністраторів)
  const erp = $('erp-link'), erpUrl = window.APP_CONFIG.ERP_URL;
  erp.hidden = !erpUrl; // бачать усі співробітники
  if (!erp.hidden) erp.href = erpUrl;
  try { Doviday.init(db); } catch (e) { console.error(e); }   // «Доповіді ↗» — лише учасникам «Доповідей»
  try { Outbox.init(db, userId); } catch (e) { console.error(e); }   // черга збереження: досилає зміни, зроблені без зв’язку
  try { StaffStats.init(db, operator.role === 'admin'); } catch (e) { console.error(e); }   // «📊 Моя робота» + облік активного часу
  Persons.init(db, operator).then(() => {
    if (!window.__exp) {
      Exporter.init();
      Importer.init();
      if (operator.role === 'admin') Staff.init(db, userId);
      Segments.init(db, userId, operator.role === 'admin');
      Cabinet.init(db, userId, operator.role === 'admin');
      Feedback.init(db, userId, operator.role === 'admin');
      try { QuickLinks.init(db, userId, operator.role === 'admin'); } catch (e) { console.error(e); }
      try { StaffCalendar.init(db, operator.role === 'admin'); } catch (e) { console.error(e); }
      try { Notes.init(db, userId, operator.role === 'admin'); } catch (e) { console.error(e); }
      try { BurialMap.init(db); } catch (e) { console.error(e); }
      // Довгі однорядкові поля (місце поховання): ростуть у висоту, Enter не робить новий рядок
      document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('textarea.one-line')) e.preventDefault(); });
      document.addEventListener('input', (e) => { const t = e.target; if (t.matches && t.matches('textarea.one-line')) { if (/\n/.test(t.value)) t.value = t.value.replace(/\s*\n\s*/g, ' '); window.growOneLine(t); } });
      if (A.lists) Lists.init(db, userId, operator.role === 'admin');
      if (A.kids) try { Kids.init(db, operator.role === 'admin'); } catch (e) { console.error(e); }
      window.__exp = true;
    }
    const prm = new URLSearchParams(location.search);
    // після F5 повертаємось на ту саму вкладку (і в ту саму справу кабінету), якщо до неї є доступ
    let last = null, lastCase = null;
    try { last = sessionStorage.getItem('last_tab'); lastCase = sessionStorage.getItem('cab_case'); } catch { /* ок */ }
    const back = !prm.get('case') && !prm.get('person') && last && tabBtn(last) && (!tabBtn(last).hidden || (last === 'lists' && A.lists)) ? last : null;
    if (back) {
      tabBtn(back).click();
      if (back === 'cabinet' && lastCase) Cabinet.openByJournal(lastCase);
      if (hasCab && back !== 'cabinet') Cabinet.badge();
    } else if (!A.registry && !prm.get('case')) tabBtn(hasCab ? 'cabinet' : A.kids ? 'kids' : 'manual').click();
    else if (hasCab) Cabinet.badge();
    openDeepLink();
  }).catch((e) => {
    console.error(e);
    alert('Не вдалося завантажити довідники. Оновіть сторінку.');
  });
}

// ---------- «Лише перегляд» (керівник) ----------
// Захист — у базі (запис заборонено політиками); тут лише ховаємо кнопки змін і вимикаємо поля,
// щоб людина не натискала те, що однаково не збережеться.
function lockReadOnly() {
  document.body.classList.add('read-only');
  const KEEP = new Set(['back-btn', 'cancel-btn', 'person-link', 'cab-back', 'cab-back2', 'case-open-person', 'case-link']);
  const lock = (root) => {
    root.querySelectorAll('input, select, textarea').forEach((el) => { el.disabled = true; });
    root.querySelectorAll('button.btn-primary, button.btn-secondary, button.btn-danger, button[data-save]').forEach((b) => {
      if (!KEEP.has(b.id)) b.hidden = true;
    });
  };
  const roots = ['person-form', 'cab-case', 'cab-today'];
  const run = () => roots.forEach((id) => { const r = document.getElementById(id); if (r) lock(r); });
  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(run, 30); })
    .observe(document.body, { childList: true, subtree: true });
  run();
}

function setError(text) {
  $('login-error').textContent = text;
  $('login-error').hidden = !text;
}

// ---------- Послідовність входу ----------
async function enterWithSession(session) {
  try {
    const userId = session.user.id;

    // 1. Якщо 2FA підключена — спершу код
    const { data: aal, error: aalErr } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalErr) throw aalErr;
    if (aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
      Mfa.showVerify(() => continueEntry());
      return;
    }

    // 2. Чи є доступ
    const { data: acc, error } = await db.rpc('my_access');
    if (error) throw error;
    if (!acc.found || !acc.active) {
      await db.auth.signOut();
      showLogin('Цей обліковий запис не має доступу до реєстру. Зверніться до адміністратора.');
      return;
    }

    // 3. Тимчасовий пароль
    if (acc.must_change_password) {
      showPasswordChange();
      return;
    }

    // 4. Обов'язкова 2FA, а її ще не підключено
    mfaRequiredForMe = acc.mfa_required === 'all' || (acc.mfa_required === 'admins' && acc.role === 'admin');
    iAmAdmin = acc.role === 'admin';
    if (mfaRequiredForMe && aal.currentLevel !== 'aal2') {
      Mfa.showEnrollScreen(() => continueEntry());
      return;
    }

    // 5. Кабінет
    const { data: operator, error: opErr } = await db.from('operators')
      .select('full_name, role, can_export, must_change_password, email')
      .eq('user_id', userId).maybeSingle();
    if (opErr) throw opErr;
    if (!operator) {
      await db.auth.signOut();
      showLogin('Не вдалося підтвердити доступ. Увійдіть ще раз.');
      return;
    }
    const adm = operator.role === 'admin';
    window.ACCESS = { admin: adm, registry: adm || !!acc.can_registry, import: adm || !!acc.can_import,
      cab200: adm || !!acc.can_cab200, cab300: adm || !!acc.can_cab300, cells: acc.cell_ids || [],
      readOnly: !adm && !!acc.read_only, lists: adm || !!acc.can_lists, kids: adm || !!acc.can_kids, sendpulse: adm || !!acc.can_sendpulse, burialPoint: adm || !!acc.can_burial_point };
    // нові модулі кабінету (БЗВ, Полон, Ветерани): ACCESS.cabbzv / cabpol / cabvet
    (acc.cab_modules || []).forEach((m) => { window.ACCESS['cab' + m] = true; });
    window.ACCESS.cabMods = ['200', '300', ...(acc.cab_modules || [])].filter((m) => window.ACCESS['cab' + m]);
    if (window.ACCESS.readOnly) lockReadOnly();
    showApp(operator, userId);
  } catch (e) {
    console.error(e);
    showLogin('Не вдалося перевірити доступ. Перевірте інтернет і спробуйте ще раз.');
  }
}

async function continueEntry() {
  const { data } = await db.auth.getSession();
  if (data.session) await enterWithSession(data.session);
  else showLogin();
}

// ---------- Вхід ----------
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;

  if (!email || !password) {
    setError('Введіть електронну пошту і пароль.');
    return;
  }

  $('login-btn').disabled = true;
  $('login-btn').textContent = 'Перевіряємо…';
  setError('');

  const { data, error } = await db.auth.signInWithPassword({ email, password });

  $('login-btn').disabled = false;
  $('login-btn').textContent = 'Увійти';

  if (error) {
    const wrong = /invalid login credentials/i.test(error.message);
    const banned = /banned/i.test(error.message);
    setError(wrong ? 'Невірна пошта або пароль.'
      : banned ? 'Обліковий запис деактивовано. Зверніться до адміністратора.'
      : 'Не вдалося увійти. Перевірте інтернет і спробуйте ще раз.');
    return;
  }
  $('password').value = '';
  await enterWithSession(data.session);
});

// ---------- Вихід ----------
async function logout(message) {
  // ручний вихід: незбережені (без зв’язку) зміни — попередити й видалити; автовихід — лишити до наступного входу
  if (!message) { if (!Outbox.beforeLogout()) return; } else { try { Outbox.pause(); } catch { /* ок */ } }
  stopIdleTimer();
  try { Presence.stop(); } catch { /* ок */ }
  try { QuickLinks.stop(); } catch { /* ок */ }
  try { StaffCalendar.stop(); } catch { /* ок */ }
  try { Doviday.stop(); } catch { /* ок */ }
  try { StaffStats.stop(); } catch { /* ок */ }
  await db.auth.signOut();
  showLogin(message);
}
window.appLogout = logout;
$('logout-btn').addEventListener('click', () => logout());

// ---------- Автовихід після бездіяльності ----------
// Час останньої дії зберігається в браузері: так автовихід спрацює, навіть якщо телефон
// «заморозив» сторінку, екран був вимкнений або сайт закрили й відкрили пізніше.
const IDLE_MS = IDLE_MINUTES * 60 * 1000;
const IDLE_KEY = 'reestr_last_activity';
const IDLE_EVENTS = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
let idleWatch = null;
let lastWrite = 0;

function readLast() {
  try { return Number(localStorage.getItem(IDLE_KEY)) || 0; } catch { return 0; }
}
function markActivity() {
  const now = Date.now();
  const wasIdle = window.__lastAct && now - window.__lastAct > 15 * 60 * 1000;
  window.__lastAct = now;   // для фонових перевірок: якщо давно ніхто не працює — не опитуємо базу
  if (wasIdle && !document.hidden) document.dispatchEvent(new Event('visibilitychange'));   // повернулись — оновити дзвіночок і кабінет
  if (now - lastWrite < 10000) return;          // записуємо не частіше разу на 10 с
  lastWrite = now;
  try { localStorage.setItem(IDLE_KEY, String(now)); } catch { /* приватний режим */ }
}
function isStale() {
  const last = readLast();
  return last > 0 && Date.now() - last > IDLE_MS;
}
function checkIdle() {
  if ($('app-screen').hidden) return;
  // довгий імпорт (до години) — це робота, а не бездіяльність: поки він іде, автовихід не спрацьовує
  if (window.__importBusy) { lastWrite = 0; markActivity(); return; }
  if (isStale()) logout(`Сесію завершено після ${IDLE_MINUTES} хвилин бездіяльності. Увійдіть знову.`);
}
function startIdleTimer() {
  lastWrite = 0;
  markActivity();
  IDLE_EVENTS.forEach((ev) => window.addEventListener(ev, markActivity, { passive: true }));
  clearInterval(idleWatch);
  idleWatch = setInterval(checkIdle, 30000);
}
function stopIdleTimer() {
  clearInterval(idleWatch);
  IDLE_EVENTS.forEach((ev) => window.removeEventListener(ev, markActivity));
  try { localStorage.removeItem(IDLE_KEY); } catch { /* */ }
}
// Повернулися до вкладки / розблокували телефон — одразу перевіряємо
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkIdle(); });
window.addEventListener('pageshow', checkIdle);
window.addEventListener('focus', checkIdle);

// ---------- Зміна тимчасового пароля при першому вході ----------
function showPasswordChange() {
  show('pwchange-screen');
  $('pw-new').focus();
}

$('pwchange-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p1 = $('pw-new').value, p2 = $('pw-new2').value;
  const err = (t) => { $('pwchange-error').textContent = t; $('pwchange-error').hidden = !t; };
  if (p1.length < 10) return err('Пароль має містити щонайменше 10 символів.');
  if (p1 !== p2) return err('Паролі не збігаються.');
  err('');
  $('pwchange-btn').disabled = true;
  const { error } = await db.auth.updateUser({ password: p1 });
  if (!error) await db.rpc('password_changed');
  $('pwchange-btn').disabled = false;
  if (error) {
    console.error(error);
    return err(/same|different/i.test(error.message)
      ? 'Новий пароль має відрізнятися від тимчасового.'
      : 'Не вдалося змінити пароль. Спробуйте ще раз.');
  }
  $('pw-new').value = ''; $('pw-new2').value = '';
  continueEntry();
});

// ---------- Мій профіль ----------
$('profile-btn').addEventListener('click', openProfile);
$('profile-close').addEventListener('click', () => $('profile-dialog').close());

async function openProfile() {
  $('pf-name').textContent = currentOperator.full_name;
  $('pf-email').textContent = currentOperator.email || '';
  $('pf-role').textContent = ROLE_LABELS[currentOperator.role] || currentOperator.role;
  $('pf-enroll-box').innerHTML = '';
  $('profile-dialog').showModal();
  await renderMfaStatus();
}

async function renderMfaStatus() {
  const on = await Mfa.enabled().catch(() => false);
  $('pf-mfa-status').textContent = on ? 'Увімкнено' : 'Вимкнено';
  $('pf-mfa-status').className = 'mfa-state ' + (on ? 'is-on' : 'is-off');
  $('pf-mfa-on').hidden = on;
  $('pf-mfa-off').hidden = !on || mfaRequiredForMe || !iAmAdmin;
  $('pf-mfa-note').textContent = mfaRequiredForMe
    ? 'Для вашої ролі 2FA обов’язкова — вимкнути її не можна.'
    : on && !iAmAdmin ? 'При кожному вході після пароля система попросить код із додатку. Вимкнути 2FA може лише адміністратор; змінили або загубили телефон — напишіть адміністратору, він натисне «Скинути 2FA», і ви підключите її заново.'
    : on ? 'При кожному вході після пароля система попросить код із додатку.'
         : 'Рекомендуємо увімкнути: навіть якщо пароль стане відомий іншим, без вашого телефона увійти не вийде.';
}

$('pf-mfa-on').addEventListener('click', () => {
  $('pf-mfa-on').hidden = true;
  Mfa.renderEnroll($('pf-enroll-box'), async () => {
    $('pf-enroll-box').innerHTML = '<p class="tip">2FA увімкнено. Наступного разу після пароля введіть код із додатку.</p>';
    await renderMfaStatus();
    Persons.toast('2FA увімкнено');
  });
});

$('pf-mfa-off').addEventListener('click', async () => {
  if (!iAmAdmin) return;
  if (!confirm('Вимкнути двофакторний вхід? Обліковий запис буде захищено лише паролем.')) return;
  try {
    await Mfa.disable();
    Persons.toast('2FA вимкнено');
  } catch (e) {
    console.error(e);
    Persons.toast('Не вдалося вимкнути 2FA. Увійдіть заново з кодом і спробуйте ще раз.');
  }
  renderMfaStatus();
});

// ---------- Старт: якщо вже є сесія — продовжуємо вхід ----------
(async () => {
  const { data } = await db.auth.getSession();
  if (data.session && isStale()) {
    // сайт відкрили після довгої перерви — сесія вважається завершеною
    await db.auth.signOut();
    try { localStorage.removeItem(IDLE_KEY); } catch { /* */ }
    showLogin(`Сесію завершено після ${IDLE_MINUTES} хвилин бездіяльності. Увійдіть знову.`);
    return;
  }
  if (data.session) await enterWithSession(data.session);
  else showLogin();
})();

// ---------- Посилання на картку / справу: ?person=<id> або ?case=200-0123 ----------
function openDeepLink() {
  const prm = new URLSearchParams(location.search);
  const person = prm.get('person'), caseId = prm.get('case');
  if (!person && !caseId) return;
  history.replaceState(history.state, '', location.pathname);   // прибираємо параметр з адреси
  if (caseId) {
    document.querySelector('.tab[data-tab="cabinet"]').click();
    Cabinet.openByJournal(caseId);
  } else {
    Persons.openForm(person);
  }
}

// Service worker (без кешу) — для числа на значку програми на телефоні та майбутніх push-сповіщень
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e)); });
}
