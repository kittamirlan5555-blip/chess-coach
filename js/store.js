// Всё хранится только в этом браузере: партии в IndexedDB, настройки и прогресс в localStorage.
(function () {
  const mem = {};
  // прогресс у каждого ника свой, общие только настройки
  const COMMON = /^(nick|llm|smartOff|board|sound|auto)$/, full = k => { if (COMMON.test(k)) return 'coach:' + k; let n = 'deqoon'; try { n = JSON.parse(localStorage.getItem('coach:nick') || '"deqoon"').toLowerCase(); } catch { } return n === 'deqoon' ? 'coach:' + k : `coach:${n}:${k}`; };
  window.LS = {
    get(k, d) { try { const v = localStorage.getItem(full(k)); return v == null ? (full(k) in mem ? mem[full(k)] : d) : JSON.parse(v); } catch { return full(k) in mem ? mem[full(k)] : d; } },
    set(k, v) { mem[full(k)] = v; try { localStorage.setItem(full(k), JSON.stringify(v)); } catch { } }
  };
  const db = new Promise(ok => { try { const r = indexedDB.open('coach', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
  window.DB = {
    async get(k) { const d = await db; if (!d) return; return new Promise(ok => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(); }); },
    async set(k, v) { const d = await db; if (!d) return; return new Promise(ok => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = t.onerror = () => ok(); }); }
  };
  // Локальная дата, номер дня
  window.dayNo = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
})();
