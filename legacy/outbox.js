// АВТОМАТИЧНО з outbox.js (tools/build-legacy.mjs) — не редагувати вручну
window.Outbox = /* @__PURE__ */ (() => {
  let db = null, uid = null, timer = null, busy = false, wired = false;
  const KEEP_DAYS = 7, TIMEOUT = 2e4;
  const handlers = {};
  const KEY = () => "reestr_outbox_" + uid;
  const load = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY()) || "[]");
    } catch (e) {
      return [];
    }
  };
  const store = (q) => {
    try {
      if (q.length) localStorage.setItem(KEY(), JSON.stringify(q));
      else localStorage.removeItem(KEY());
    } catch (e) {
      console.error(e);
    }
  };
  const isNet = (err) => !navigator.onLine || !!err && !err.code && /fetch|network|load failed|timeout|abort|internet|connection/i.test(String(err.message || err));
  let pillTimer = null;
  function pill(state, n) {
    let el = document.getElementById("net-pill");
    if (!el) {
      el = document.createElement("div");
      el.id = "net-pill";
      el.className = "net-pill";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    clearTimeout(pillTimer);
    el.dataset.state = state;
    el.textContent = state === "saving" ? "⏳ Зберігається…" : state === "ok" ? "✓ Збережено" : state === "wait" ? `⚠ Немає зв’язку — ${n} ${n === 1 ? "зміна чекає" : n < 5 ? "зміни чекають" : "змін чекають"}` : state === "conflict" ? "⚠ Конфлікт — відкрийте картку / справу" : "";
    el.hidden = !el.textContent;
    if (state === "ok") pillTimer = setTimeout(() => {
      el.hidden = true;
    }, 2500);
  }
  const pending = () => uid ? load().filter((x) => !x.conflict).length : 0;
  function paint() {
    const n = pending();
    if (n) pill("wait", n);
    else if (!navigator.onLine) pill("wait", 0);
  }
  async function call(kind, args) {
    const ctl = window.AbortController ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), TIMEOUT) : null;
    try {
      return await handlers[kind].run(args, ctl && ctl.signal);
    } catch (e) {
      return { error: e };
    } finally {
      if (t) clearTimeout(t);
    }
  }
  async function send(kind, key, args, meta) {
    pill("saving");
    const res = await call(kind, args);
    if (res.error && isNet(res.error)) {
      const q = load().filter((x) => !(x.kind === kind && x.key === key));
      q.push({ kind, key, args, meta: meta || {}, at: (/* @__PURE__ */ new Date()).toISOString() });
      store(q);
      paint();
      schedule();
      return { offline: true };
    }
    if (!res.error) {
      const q = load();
      const r = q.filter((x) => !(x.kind === kind && x.key === key));
      if (r.length !== q.length) store(r);
    }
    if (res.error) pill("");
    else if (res.data && res.data.conflict) pill("conflict");
    else {
      const n = pending();
      if (n) pill("wait", n);
      else pill("ok");
    }
    return res;
  }
  async function flush() {
    if (busy || !uid || !navigator.onLine) {
      paint();
      return;
    }
    let q = load();
    if (!q.some((x) => !x.conflict)) {
      paint();
      return;
    }
    busy = true;
    pill("saving");
    let sent = 0;
    try {
      for (const it of q.filter((x) => !x.conflict)) {
        const res = await call(it.kind, it.args);
        if (res.error && isNet(res.error)) break;
        q = load();
        const i = q.findIndex((x) => x.kind === it.kind && x.key === it.key && x.at === it.at);
        if (res.data && res.data.conflict) {
          if (i >= 0) {
            q[i].conflict = res.data;
            store(q);
          }
          notify(it, "conflict", res.data);
          continue;
        }
        if (res.error) {
          if (i >= 0) {
            q[i].conflict = { error: res.error.message || "помилка" };
            store(q);
          }
          notify(it, "error", res.error);
          continue;
        }
        if (i >= 0) {
          q.splice(i, 1);
          store(q);
        }
        sent++;
        notify(it, "sent", res.data);
      }
    } finally {
      busy = false;
    }
    const n = pending();
    if (n) pill("wait", n);
    else if (load().some((x) => x.conflict)) pill("conflict");
    else if (sent) pill("ok");
    else pill("");
    if (sent && window.Persons) Persons.toast(`Зв’язок є — надіслано збережені зміни (${sent})`);
  }
  const listeners = [];
  const notify = (it, what, data) => listeners.forEach((f) => {
    try {
      f(it, what, data);
    } catch (e) {
      console.error(e);
    }
  });
  function schedule() {
    if (!timer) timer = setInterval(flush, 2e4);
  }
  function init(client, userId) {
    db = client;
    uid = userId;
    const lim = Date.now() - KEEP_DAYS * 864e5;
    const q = load();
    const r = q.filter((x) => new Date(x.at).getTime() > lim);
    if (r.length !== q.length) store(r);
    if (!wired) {
      wired = true;
      window.addEventListener("online", () => flush());
      window.addEventListener("offline", () => paint());
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) flush();
      });
    }
    schedule();
    flush();
  }
  function beforeLogout() {
    if (!uid) return true;
    const n = load().length;
    if (n && !confirm(`Є ${n} незбережених змін (не було зв’язку). Якщо вийти зараз — вони загубляться.

Вийти все одно?`)) return false;
    store([]);
    uid = null;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    pill("");
    return true;
  }
  function pause() {
    uid = null;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    pill("");
  }
  const items = (kind) => uid ? load().filter((x) => !kind || x.kind === kind) : [];
  function drop(kind, key) {
    const q = load().filter((x) => !(x.kind === kind && x.key === key));
    store(q);
    paint();
    if (!q.length) pill("");
  }
  return { init, send, flush, beforeLogout, pause, items, drop, isNet, register: (k, h) => {
    handlers[k] = h;
  }, on: (f) => listeners.push(f), get db() {
    return db;
  } };
})();
window.PersonOutbox = {
  send: (args) => Outbox.send("person", args.p_id, args, { title: [args.p_rec.last_name, args.p_rec.first_name].filter(Boolean).join(" ") })
};
Outbox.register("person", {
  run: (args, signal) => {
    let q = Outbox.db.rpc("person_save", args);
    if (signal && q.abortSignal) q = q.abortSignal(signal);
    return q;
  }
});
