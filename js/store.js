// Всё хранится только в этом браузере: партии в IndexedDB, настройки и прогресс в localStorage.
(function () {
  const mem = {};
  window.LS = {
    get(k, d) { try { const v = localStorage.getItem('coach:' + k); return v == null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch { return k in mem ? mem[k] : d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem('coach:' + k, JSON.stringify(v)); } catch { } }
  };
  const db = new Promise(ok => { try { const r = indexedDB.open('coach', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
  window.DB = {
    async get(k) { const d = await db; if (!d) return; return new Promise(ok => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(); }); },
    async set(k, v) { const d = await db; if (!d) return; return new Promise(ok => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = t.onerror = () => ok(); }); }
  };
  // Локальная дата, номер дня
  window.dayNo = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
})();
