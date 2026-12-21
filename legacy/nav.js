// АВТОМАТИЧНО з nav.js (tools/build-legacy.mjs) — не редагувати вручну
const VIEWS = { registry: "registry-view", cabinet: "cabinet-view", kids: "kids-view", dashboard: "dashboard-view", import: "import-view", lists: "lists-view", staff: "staff-view", notes: "notes-view", sendpulse: "sendpulse-view", manual: "manual-view" };
function showTab(tab) {
  const lt = document.querySelector('.tab[data-tab="lists"]');
  const lit = tab === "lists" && lt && lt.hidden ? window.__listsFrom || (document.querySelector('.tab[data-tab="cabinet"]').hidden ? "registry" : "cabinet") : tab;
  document.querySelectorAll(".tab[data-tab]").forEach((b) => {
    const on = b.dataset.tab === lit;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-current", on ? "page" : "false");
    if (on) b.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  Object.entries(VIEWS).forEach(([k, id]) => {
    document.getElementById(id).hidden = k !== tab;
  });
  try {
    sessionStorage.setItem("last_tab", tab);
  } catch (e) {
  }
  if (window.Presence) Presence.tab(tab);
  if (tab === "dashboard") Dashboard.refresh();
  if (tab === "cabinet") Cabinet.load();
  if (tab === "lists") Lists.load();
  if (tab === "kids" && window.Kids) Kids.load();
  if (tab === "notes" && window.Notes) Notes.load();
}
document.querySelectorAll(".tab[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    const cur = history.state && history.state.tab;
    if (cur !== tab || history.state && history.state.view === "card") history.pushState({ view: "tab", tab }, "");
    showTab(tab);
    window.scrollTo(0, 0);
  });
});
history.replaceState({ view: "tab", tab: "registry" }, "");
window.addEventListener("popstate", (e) => {
  if (!e.state) return;
  if (e.state.view === "tab") showTab(e.state.tab || "registry");
});
document.addEventListener("click", (e) => {
  const a = e.target.closest('#manual-view a[href^="#"]');
  if (!a) return;
  const target = document.getElementById(a.getAttribute("href").slice(1));
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  const h = target.querySelector("h2") || target;
  h.setAttribute("tabindex", "-1");
  h.focus({ preventScroll: true });
});
{
  const rb = document.getElementById("app-reload");
  if (rb) rb.addEventListener("click", async () => {
    rb.disabled = true;
    rb.textContent = "⟳ Оновлюємо…";
    const urls = /* @__PURE__ */ new Set([location.pathname]);
    document.querySelectorAll('script[src], link[rel="stylesheet"][href]').forEach((el) => {
      try {
        const u2 = new URL(el.src || el.href, location.href);
        if (u2.origin === location.origin) urls.add(u2.pathname + u2.search);
      } catch (e) {
      }
    });
    const limit = new Promise((r) => setTimeout(r, 8e3));
    try {
      await Promise.race([Promise.all([
        ...[...urls].map((u2) => fetch(u2, { cache: "reload", credentials: "same-origin" }).catch(() => null)),
        (window.caches ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))) : Promise.resolve()).catch(() => null)
      ]), limit]);
    } catch (e) {
    }
    const u = new URL(location.href);
    u.searchParams.set("_r", Date.now().toString(36));
    location.replace(u.toString());
  });
  try {
    const u = new URL(location.href);
    if (u.searchParams.has("_r")) {
      u.searchParams.delete("_r");
      history.replaceState(history.state, "", u.toString());
    }
  } catch (e) {
  }
}
{
  let banner2 = function() {
    if (document.getElementById("upd-banner")) return;
    const b = document.createElement("div");
    b.id = "upd-banner";
    b.className = "upd-banner";
    b.setAttribute("role", "status");
    b.innerHTML = '🔄 Вийшла нова версія програми. <button type="button">Оновити зараз</button>';
    b.querySelector("button").onclick = reload;
    document.body.appendChild(b);
  };
  var banner = banner2;
  const cur = (() => {
    const s = document.querySelector('script[src*="boot.js"]');
    const m = s && /[?&]v=(\d+)/.exec(s.getAttribute("src"));
    return m ? m[1] : "";
  })();
  let last = Date.now(), found = "";
  ["mousemove", "keydown", "click", "touchstart", "scroll"].forEach((ev) => document.addEventListener(ev, () => {
    last = Date.now();
  }, { passive: true, capture: true }));
  const typing = () => {
    const a = document.activeElement;
    return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)));
  };
  const reload = () => {
    const rb = document.getElementById("app-reload");
    if (rb) rb.click();
    else location.reload();
  };
  async function check() {
    if (!cur) return;
    try {
      if (!found) {
        const r = await fetch(location.pathname + "?_vc=" + Date.now().toString(36), { cache: "no-store", credentials: "same-origin" });
        if (!r.ok) return;
        const m = /boot\.js\?v=(\d+)/.exec(await r.text());
        if (m && m[1] !== cur) found = m[1];
      }
      if (found) {
        banner2();
        if (Date.now() - last > 10 * 60 * 1e3 && !typing()) reload();
      }
    } catch (e) {
    }
  }
  if (cur) {
    setInterval(check, 5 * 60 * 1e3);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) check();
    });
  }
}
