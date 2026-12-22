// Партии с открытого API Chess.com
(function () {
  const { Chess } = Vendor, low = s => String(s || '').toLowerCase();
  function fromPgn(pgn, nick, extra = {}) {
    const ch = new Chess(); ch.loadPgn(pgn); const h = ch.getHeaders ? ch.getHeaders() : ch.header(); if (h.SetUp === '1' || h.FEN) return null;
    const w = low(h.Black) !== low(nick), san = ch.history(), r = h.Result; if (san.length < 4) return null;
    const clk = [...pgn.matchAll(/\[%clk ([\d:.]+)\]/g)].map(m => m[1].split(':').reduce((s, x) => s * 60 + +x, 0));
    return { id: h.Link || 'p' + Core.bookKey(san.join(' ') + ' ' + h.Date), w, op: (w ? h.Black : h.White) || '?', oor: +(w ? h.BlackElo : h.WhiteElo) || 0, mr: +(w ? h.WhiteElo : h.BlackElo) || 0, s: r === '1/2-1/2' ? .5 : (r === '1-0') === w ? 1 : 0, san, clk: clk.length === san.length ? clk : null, inc: +((h.TimeControl || '').split('+')[1] || 0), t: Math.floor(Date.now() / 1000), cl: '', ...extra };
  }
  const brief = (g, nick) => { const w = low(g.white.username) === low(nick), me = w ? g.white : g.black, op = w ? g.black : g.white, san = (g.pgn.split('\n\n')[1] || '').replace(/\{[^}]*\}/g, '').replace(/\d+\.+/g, '').trim().split(/\s+/).slice(0, 8);
    return { t: g.end_time, w, op: op.username, oor: op.rating, mr: me.rating, cl: g.time_class, rated: g.rated, s: me.result === 'win' ? 1 : /agreed|repetition|stalemate|insufficient|50move/.test(me.result) ? .5 : 0, fam: Core.family(san) }; };
  async function months(nick) { const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(low(nick))}/games/archives`); if (!r.ok) throw Error(r.status === 404 ? 'Такого ника нет на Chess.com.' : 'Chess.com не ответил, попробуй ещё раз.'); return (await r.json()).archives; }
  const month = async u => { const r = await fetch(u); if (!r.ok) throw Error('Chess.com не ответил, попробуй ещё раз.'); return (await r.json()).games.filter(g => g.rules === 'chess' && g.pgn); };
  window.CC = {
    fromPgn, brief,
    async history(nick, say) { const A = await months(nick), H = []; for (const [i, u] of A.entries()) { say?.(`История партий: ${i + 1} из ${A.length}`); H.push(...(await month(u)).map(g => brief(g, nick))); } return H.sort((a, b) => a.t - b.t); },
    async find(nick, { n = 20, vs = '', have, since = 0 }) { const A = (await months(nick)).reverse(), L = [];
      for (const u of A) { if (L.length >= n) break; const J = (await month(u)).reverse(); for (const g of J) { if (g.end_time <= since) return L.reverse(); if (L.length >= n) break; if (vs && ![g.white.username, g.black.username].some(x => low(x) === low(vs))) continue; let x = null; try { x = fromPgn(g.pgn, nick, { t: g.end_time, cl: g.time_class }); } catch { } if (x && !have.has(x.san.join(' '))) L.push(x); } }
      return L.reverse(); }
  };
})();
