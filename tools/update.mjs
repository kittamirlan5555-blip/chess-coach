// Запускается на GitHub по расписанию: берёт новые партии с Chess.com, разбирает Stockfish и кладёт в data/.
import fs from 'node:fs'; import vm from 'node:vm'; import { spawn } from 'node:child_process';
const NICK = process.env.NICK || 'deqoon', MAX_NEW = +(process.env.MAX_NEW || 40), KEEP = 300, NODES = 150000;
for (const f of ['vendor', 'core']) vm.runInThisContext(fs.readFileSync(`js/${f}.js`, 'utf8').replace(/^"use strict";/, ''));
globalThis.window = globalThis; vm.runInThisContext(fs.readFileSync('js/chesscom.js', 'utf8'));
const { Chess } = Vendor, low = s => String(s).toLowerCase(), wait = ms => new Promise(r => setTimeout(r, ms));
async function get(u) { for (let i = 0; i < 4; i++) { const r = await fetch(u, { headers: { 'User-Agent': 'chess-coach (github.com/kittamirlan5555-blip/chess-coach)' } }); if (r.ok) return r.json(); if (r.status === 404) throw Error('404 ' + u); await wait(5000 * (i + 1)); } throw Error('Chess.com не ответил: ' + u); }
const p = spawn('node', ['engine/stockfish.js'], { stdio: ['pipe', 'pipe', 'inherit'] }); let on = () => { }, buf = ''; p.stdout.on('data', d => { buf += d; const L = buf.split('\n'); buf = L.pop(); L.forEach(l => on(l)); });
const send = s => p.stdin.write(s + '\n'), until = (w, f) => new Promise(ok => { on = l => { f?.(l); if (l.startsWith(w)) ok(l); }; });
send('uci'); await until('uciok');
async function run(fen) { const ch = new Chess(fen); if (ch.isCheckmate()) return [ch.turn() === 'w' ? -10000 : 10000, '']; if (ch.isGameOver()) return [0, '']; const s = ch.turn() === 'w' ? 1 : -1; let r = [0, '']; const q = until('bestmove', l => { const m = l.match(/score (cp|mate) (-?\d+)/), v = l.match(/ pv (.+)/); if (m && v && !/bound/.test(l)) r = [s * (m[1] === 'cp' ? Math.max(-3000, Math.min(3000, +m[2])) : (10000 - Math.abs(m[2])) * (m[2] > 0 ? 1 : -1)), v[1].trim().split(' ').slice(0, 8).join(' ')]; }); send('position fen ' + fen); send('go nodes ' + NODES); await q; return r; }
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(f)); } catch { return d; } };
let games = load('data/games.json', []); const seen = new Set(games.map(g => g.san.join(' ')));
const months = (await get(`https://api.chess.com/pub/player/${low(NICK)}/games/archives`)).archives.reverse(), hist = [], fresh = [];
for (const u of months) { const J = (await get(u)).games.filter(g => g.rules === 'chess' && g.pgn).reverse(); for (const g of J) { hist.push(CC.brief(g, NICK)); if (fresh.length < MAX_NEW && g.time_class !== 'bullet' && g.time_class !== 'daily') { let x = null; try { x = CC.fromPgn(g.pgn, NICK, { t: g.end_time, cl: g.time_class }); } catch { } if (x && !seen.has(x.san.join(' '))) { seen.add(x.san.join(' ')); fresh.push(x); } } } }
const oldest = games.length >= KEEP ? Math.min(...games.map(g => g.t)) : 0; let n = 0;
for (const g of fresh) { if (g.t < oldest) continue; const ch = new Chess(); g.ev = []; g.pv = []; for (let i = 0; i <= g.san.length; i++) { const [e, v] = await run(ch.fen()); g.ev.push(e); g.pv.push(v); if (i < g.san.length) ch.move(g.san[i]); } games.push(g); n++; console.log(n, g.op, g.s); }
p.kill(); games.sort((a, b) => a.t - b.t); games = games.slice(-KEEP); hist.sort((a, b) => a.t - b.t);
// качество ходов: насколько трудно найти лучший ход человеку 1100 (Maia), потом метки
const net = globalThis.fetch; globalThis.fetch = async u => { if (/^https?:/.test(u)) return net(u); const b = fs.readFileSync(u); return { json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
vm.runInThisContext(fs.readFileSync('js/maia.js', 'utf8')); Core.setBook(load('data/book.json'));
for (const g of games) { const { h, qs, ...z } = g, x = Core.prepare({ ...z }, Chess); if (!h) { g.h = []; for (let i = 0; i < g.san.length; i++) { const s = i % 2 ? -1 : 1, m = x.mv[i], u = m.from + m.to + (m.promotion || ''), pr = x.mv[i - 1]; let v = null; if (u === (g.pv[i] || '').split(' ')[0] && !(x.exit && i < x.exit.ply) && Math.abs(g.ev[i]) < 600 && g.ev[i + 1] * s > -150 && !(pr?.captured && pr.to === m.to)) v = Math.round(100 * (await Maia.policy(1100, x.fens.slice(Math.max(0, i - 11), i + 1))).find(l => l.move.san === m.san).p); g.h.push(v); } } x.h = g.h; g.qs = Core.rateGame(x, Chess, true).qs; }
const save = (f, v) => { const s = JSON.stringify(v); if (load(f, null) === null || JSON.stringify(load(f)) !== s) fs.writeFileSync(f, s); };
save('data/games.json', games); save('data/history.json', hist); if (n) save('data/meta.json', { nick: low(NICK), at: Date.now(), added: n });
console.log(`Добавлено: ${n}, всего разобрано: ${games.length}, в истории: ${hist.length}`); process.exit(0);
