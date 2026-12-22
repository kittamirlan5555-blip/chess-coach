// Stockfish в отдельном потоке. Два экземпляра: один отвечает тебе, второй разбирает партии в фоне.
(function () {
  class Engine {
    constructor() { this.q = Promise.resolve(); this.w = null; this.skill = 20; }
    init() {
      return this.w ??= new Promise((ok, no) => {
        const w = new Worker('engine/stockfish.js'); const t = setTimeout(() => no(Error('движок не ответил')), 40000);
        w.onerror = e => { clearTimeout(t); no(Error(e.message || 'движок не запустился')); };
        w.onmessage = e => { if (String(e.data).includes('uciok')) { clearTimeout(t); ok(w); } }; w.postMessage('uci');
      }).catch(e => { this.w = null; throw e; });
    }
    run(fen, o = {}) { const j = this.q.then(() => this._run(fen, o)); this.q = j.catch(() => { }); return j; }
    async _run(fen, { nodes = 200000, depth, skill = 20, multi = 1, only = null }) {
      const ch = new Vendor.Chess(fen);
      if (ch.isCheckmate()) return { ev: ch.turn() === 'w' ? -10000 : 10000, pv: '', best: '' };
      if (ch.isGameOver()) return { ev: 0, pv: '', best: '' };
      const w = await this.init(), s = ch.turn() === 'w' ? 1 : -1; let r = { ev: 0, pv: '' }; const all = [];
      if (multi !== (this.multi || 1)) { w.postMessage('setoption name MultiPV value ' + multi); this.multi = multi; }
      if (skill !== this.skill) { w.postMessage('setoption name Skill Level value ' + skill); this.skill = skill; }
      return new Promise(ok => {
        w.onmessage = e => {
          const l = String(e.data), m = l.match(/score (cp|mate) (-?\d+)/), p = l.match(/ pv (.+)/);
          if (m && p && !/bound/.test(l)) { const k = +(l.match(/ multipv (\d+)/)?.[1] || 1), z = { ev: s * (m[1] === 'cp' ? Math.max(-3000, Math.min(3000, +m[2])) : (10000 - Math.abs(m[2])) * (m[2] > 0 ? 1 : -1)), pv: p[1].split(' ').slice(0, 8).join(' ') }; all[k - 1] = z; if (k === 1) r = z; }
          if (l.startsWith('bestmove')) { r = { ...r, best: l.split(' ')[1] }; if (multi > 1) r.all = all.filter(Boolean); ok(r); }
        };
        w.postMessage('position fen ' + fen); w.postMessage(depth ? `go depth ${depth}` : `go nodes ${nodes}${only ? ' searchmoves ' + only : ''}`);
      });
    }
  }
  window.Fish = new Engine(); window.FishBg = new Engine();
})();
