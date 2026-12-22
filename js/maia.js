// Maia: нейросеть, которая играет как человек заданного рейтинга (CSSLab, GPLv3).
// Свой маленький запуск на чистом JS: одна оценка позиции занимает доли секунды.
(function (root) {
  const cache = {}; let MAP = null;
  const url = p => (root.MAIA_BASE || '') + 'data/maia/' + p;
  async function load(r) {
    MAP ??= await (await fetch(url('map.json'))).json();
    return cache[r] ??= parse(await (await fetch(url(r + '.bin'))).arrayBuffer());
  }
  function parse(buf) {
    const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), T = {}; let o = 4 + n;
    for (const [k, len, lo, hi] of head) { const u = new Uint16Array(buf.slice(o, o + len * 2)), f = new Float32Array(len); for (let i = 0; i < len; i++) f[i] = lo + (hi - lo) * u[i] / 65535; T[k] = f; o += len * 2; }
    const conv = (k, ci, co) => { const w = T[k + '.w'], b = new Float32Array(co), sz = ci * 9; for (let c = 0; c < co; c++) { const s = T[k + '.g'][c] / Math.sqrt(T[k + '.s'][c] + 1e-5); for (let i = 0; i < sz; i++) w[c * sz + i] *= s; b[c] = T[k + '.b'][c] - T[k + '.m'][c] * s; } return { w, b, ci, co }; };
    const N = { in: conv('in', 112, 64), res: [], p1: conv('p1', 64, 64), p: { w: T['p.w'], b: T['p.b'], ci: 64, co: 80 } };
    for (let i = 0; i < 6; i++) N.res.push({ a: conv(`r${i}a`, 64, 64), b: conv(`r${i}b`, 64, 64), w1: T[`r${i}.w1`], b1: T[`r${i}.b1`], w2: T[`r${i}.w2`], b2: T[`r${i}.b2`] });
    return N;
  }
  function conv(x, L) { // свёртка 3x3 на доске 8x8
    const y = new Float32Array(L.co * 64), { w, b, ci, co } = L;
    for (let o = 0; o < co; o++) { const yo = o * 64; for (let q = 0; q < 64; q++) y[yo + q] = b[o];
      for (let i = 0; i < ci; i++) { const xo = i * 64, wo = (o * ci + i) * 9; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) { const k = w[wo + a * 3 + c], dr = a - 1, dc = c - 1, r0 = dr < 0 ? 1 : 0, r1 = dr > 0 ? 7 : 8, c0 = dc < 0 ? 1 : 0, c1 = dc > 0 ? 7 : 8; for (let r = r0; r < r1; r++) { const R = yo + r * 8, X = xo + (r + dr) * 8 + dc; for (let z = c0; z < c1; z++) y[R + z] += k * x[X + z]; } } } }
    return y;
  }
  const relu = x => { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x; };
  function forward(N, x) {
    x = relu(conv(x, N.in));
    for (const R of N.res) { const y = conv(relu(conv(x, R.a)), R.b), m = new Float32Array(64), h = new Float32Array(8);
      for (let c = 0; c < 64; c++) { let s = 0; for (let q = 0; q < 64; q++) s += y[c * 64 + q]; m[c] = s / 64; }
      for (let j = 0; j < 8; j++) { let s = R.b1[j]; for (let c = 0; c < 64; c++) s += R.w1[j * 64 + c] * m[c]; h[j] = Math.max(0, s); }
      for (let c = 0; c < 64; c++) { let g = R.b2[c], b = R.b2[64 + c]; for (let j = 0; j < 8; j++) { g += R.w2[c * 8 + j] * h[j]; b += R.w2[(64 + c) * 8 + j] * h[j]; } g = 1 / (1 + Math.exp(-g)); for (let q = 0; q < 64; q++) { const i = c * 64 + q; x[i] = Math.max(0, x[i] + y[i] * g + b); } } }
    return conv(relu(conv(x, N.p1)), N.p);
  }
  function planes(fens) { // fens: история, последняя позиция в конце; доска всегда глазами того, кто ходит
    const x = new Float32Array(112 * 64), f = fens.at(-1).split(' '), black = f[1] === 'b', set = (p, v = 1) => x.fill(v, p * 64, p * 64 + 64), H = fens.slice(-8).reverse(), key = s => s.split(' ').slice(0, 4).join(' ');
    H.forEach((fen, h) => { fen.split(' ')[0].split('/').forEach((row, i) => { let c = 0; for (const p of row) { if (/\d/.test(p)) { c += +p; continue; } const w = p === p.toUpperCase(), rank = black ? i : 7 - i; x[(h * 13 + 'pnbrqk'.indexOf(p.toLowerCase()) + (w === black ? 6 : 0)) * 64 + rank * 8 + c] = 1; c++; } }); if (fens.filter(z => key(z) === key(fen)).length > 1 && fens.findIndex(z => key(z) === key(fen)) < fens.length - 1 - h) set(h * 13 + 12); });
    const [K, Q, k, q] = ['K', 'Q', 'k', 'q'].map(z => f[2].includes(z)), us = black ? [q, k] : [Q, K], th = black ? [Q, K] : [q, k]; if (us[0]) set(104); if (us[1]) set(105); if (th[0]) set(106); if (th[1]) set(107); if (black) set(108); set(109, +f[4]); set(111); return x;
  }
  const flip = s => s[0] + (9 - s[1]);
  root.Maia = {
    levels: [1100, 1300, 1500, 1700, 1900], load,
    // вероятности ходов живого игрока: [{move, p}], по убыванию
    async policy(r, fens) {
      const N = await load(r), ch = new Vendor.Chess(fens.at(-1)), b = ch.turn() === 'b', y = forward(N, planes(fens)); let s = 0, mx = -1e9;
      const L = ch.moves({ verbose: true }).map(m => { let a = b ? flip(m.from) : m.from, z = b ? flip(m.to) : m.to; if (/[kq]/.test(m.flags)) z = (m.flags.includes('k') ? 'h' : 'a') + '1'; const v = y[MAP[a + z + (m.promotion && m.promotion !== 'n' ? m.promotion : '')]]; mx = Math.max(mx, v); return { move: m, v }; });
      for (const l of L) s += l.p = Math.exp(l.v - mx); for (const l of L) l.p /= s; return L.sort((a, b) => b.p - a.p);
    },
    // выбор хода: чаще всего самый человеческий, но с разнообразием
    async pick(r, fens) { const L = (await this.policy(r, fens)).filter((l, i) => !i || l.p > .06), t = 1.6, W = L.map(l => l.p ** t), s = W.reduce((a, b) => a + b); let z = Math.random() * s; for (let i = 0; i < L.length; i++) if ((z -= W[i]) <= 0) return L[i].move; return L[0].move; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
