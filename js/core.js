// Логика разбора: дебюты, поиск ошибок, объяснения. Работает и на странице, и в node.
(function (root) {
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const NOM = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
  const ACC = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
  const INS = { p: 'пешкой', n: 'конём', b: 'слоном', r: 'ладьёй', q: 'ферзём', k: 'королём' };
  const KIND = {
    mate: 'Пропускаешь мат', missmate: 'Не видишь свой мат', free: 'Не берёшь то, что отдали',
    moved: 'Ставишь фигуру под бой', ignored: 'Не видишь нападение', opened: 'Снимаешь защиту',
    fork: 'Попадаешь на вилку', kick: 'Пропускаешь удар пешкой', tactic: 'Просчёт на 2–3 хода',
    pawn: 'Отдаёшь пешку', throw: 'Отпускаешь выигрыш', plan: 'Ход без плана'
  };
  const wp = c => 100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, c))));
  const opp = c => (c === 'w' ? 'b' : 'w');
  const uci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const mat = (fen, c) => { let s = 0; for (const x of fen.split(' ')[0]) { const v = VAL[x.toLowerCase()]; if (v) s += (x === x.toUpperCase()) === (c === 'w') ? v : -v; } return s; };
  const pieces = (ch, c) => ch.board().flat().filter(p => p && p.color === c);
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const bookKey = fen => hash(fen.split(' ').slice(0, 2).join(' '));

  let BOOK = null;
  function setBook(b) { // {names:[...], pos:"hash:idx hash:idx ..."}, idx пустой у промежуточных позиций
    BOOK = { names: b.names, m: new Map(b.pos.split(' ').map(x => { const [h, i] = x.split(':'); return [h, i === '' ? -1 : +i]; })) };
  }

  const isBook = fen => !!BOOK && BOOK.m.has(bookKey(fen));
  function family(san) {
    const w = san.filter((_, i) => i % 2 === 0), b = san.filter((_, i) => i % 2 === 1);
    const W = w.slice(0, 3), B = b.slice(0, 2);
    if (W.includes('e4') && B[0] === 'c6') return 'Каро-Канн';
    if (w[0] === 'e4') {
      if (B[0] === 'c5') return 'Сицилианская';
      if (B[0] === 'e6') return 'Французская';
      if (B[0] === 'd5') return 'Скандинавская';
      if (B[0] === 'd6') return 'Пирц';
      if (B[0] === 'g6') return 'Современная';
      if (B[0] === 'Nf6') return 'Алехина';
      if (B[0] === 'e5') {
        if (w[1] === 'f4') return 'Королевский гамбит';
        if (w[1] === 'Nf3' && b[1] === 'Nf6') return 'Русская';
        if (w[1] === 'Nf3' && b[1] === 'd6') return 'Филидора';
        if (w[1] === 'Nf3' && b[1] === 'Nc6') return { d4: 'Шотландская', Bb5: 'Испанская', Bc4: 'Итальянская', Nc3: 'Трёх коней' }[w[2]] || 'Открытый дебют';
        return 'Открытый дебют';
      }
    }
    if (w[0] === 'd4') {
      if (W.includes('Bf4')) return 'Лондонская';
      if (W.includes('c4') && (B.includes('d5') || B[0] === 'c6')) return B[0] === 'c6' || b.slice(0, 3).includes('c6') ? 'Славянская' : 'Ферзевый гамбит';
      return 'Дебют ферзевой пешки';
    }
    return { c4: 'Английское', Nf3: 'Рети' }[w[0]] || 'Редкий дебют';
  }

  // Готовит партию: позиции, дебют, момент выхода из теории, ошибки
  function prepare(g, Chess) {
    const ch = new Chess(); g.fens = [ch.fen()]; g.mv = [];
    for (const s of g.san) { g.mv.push(ch.move(s)); g.fens.push(ch.fen()); }
    g.fam = family(g.san);
    g.line = g.fam; g.exit = null;
    if (BOOK) for (let i = 1; i < g.fens.length; i++) {
      const k = BOOK.m.get(bookKey(g.fens[i]));
      if (k === undefined) { g.exit = { ply: i - 1, mine: (i % 2 === 1) === g.w }; break; }
      if (k >= 0) g.line = BOOK.names[k];
    }
    if (g.ev) { g.err = []; for (let i = 0; i < g.san.length; i++) if ((i % 2 === 0) === g.w) { const e = explain(g, i, Chess); if (e) g.err.push(e); } rateGame(g, Chess); }
    return g;
  }

  function sanLine(fen, pv, n, Chess) {
    const ch = new Chess(fen), out = [];
    for (const u of pv.split(' ').slice(0, n)) { if (!u) break; const no = ch.fen().split(' ')[5], w = ch.turn() === 'w'; let m; try { m = ch.move(uci(u)); } catch { break; } out.push((w ? no + '.' : out.length ? '' : no + '...') + m.san); }
    return out.join(' ');
  }
  // материал в конце варианта; если вариант обрывается на взятии, последнее взятие не считаем
  function settle(fen, pv, c, Chess) {
    const ch = new Chess(fen), ms = [mat(fen, c)]; let last;
    for (const u of pv.split(' ').filter(Boolean).slice(0, 8)) { try { last = ch.move(uci(u)); } catch { break; } ms.push(mat(ch.fen(), c)); }
    return last && last.captured && ms.length > 2 ? ms[ms.length - 2] : ms[ms.length - 1];
  }

  function openFile(fen, sq, c) { const ch = fen.split(' ')[0].split('/'); const f = sq.charCodeAt(0) - 97; let own = 0, his = 0; for (const r of ch) { let x = 0; for (const p of r) { if (/\d/.test(p)) x += +p; else { if (x === f && p.toLowerCase() === 'p') (p === 'P') === (c === 'w') ? own++ : his++; x++; } } } return own ? 0 : his ? 1 : 2; }

  // Зачем нужен ход: факты с доски, без догадок
  function purpose(fen, u, c, Chess, afterMate) {
    const ch = new Chess(fen), o = opp(c); let m; try { m = ch.move(uci(u)); } catch { return ''; }
    const pre = new Chess(fen), r = [];
    const was = pre.attackers(m.from, o), def = pre.attackers(m.from, c);
    if (m.san.includes('#')) return 'это мат';
    if (m.captured) r.push(`забирает ${ACC[m.captured]} на ${m.to}`);
    if (m.san.includes('O-O')) r.push('уводит короля в безопасность и вводит ладью в игру');
    if (m.san.includes('+')) r.push('даёт шах, соперник обязан отвечать');
    const lo = was.length ? Math.min(...was.map(s => VAL[pre.get(s).type] || 99)) : 99;
    if (was.length && m.piece !== 'k' && m.piece !== 'p' && (!def.length || lo < VAL[m.piece]) && !m.captured) r.push(`уводит ${ACC[m.piece]} из-под боя`);
    const hit = pieces(ch, o).filter(p => p.type !== 'k' && ch.attackers(p.square, c).includes(m.to) && (VAL[p.type] > VAL[m.piece] || !ch.attackers(p.square, o).length));
    const big = hit.filter(p => VAL[p.type] >= 3);
    if (big.length > 1) r.push(`создаёт вилку на ${big.slice(0, 2).map(p => ACC[p.type] + ' ' + p.square).join(' и ')}`);
    else if (hit.length) r.push(`нападает на ${ACC[(big[0] || hit[0]).type]} ${(big[0] || hit[0]).square}`);
    if (m.piece === 'r') { const f = openFile(ch.fen(), m.to, c); if (f && openFile(fen, m.from, c) < f) r.push(`${f === 2 ? 'занимает открытую' : 'встаёт на полуоткрытую'} линию «${m.to[0]}» для атаки`); }
    if (!m.captured) {
      const saved = pieces(ch, c).filter(p => p.square !== m.to && VAL[p.type] >= 3 && ch.attackers(p.square, o).length && !pre.attackers(p.square, c).length && ch.attackers(p.square, c).length);
      if (saved.length) r.push(`защищает ${ACC[saved[0].type]} ${saved[0].square}`);
    }
    if (!r.length && 'nb'.includes(m.piece) && m.from[1] === (c === 'w' ? '1' : '8')) r.push(`выводит ${ACC[m.piece]} в игру`);
    if (!r.length && m.piece === 'p' && 'cdef'.includes(m.to[0]) && '45'.includes(m.to[1])) r.push('борется за центр и открывает линии');
    if (!r.length && m.piece === 'p') r.push(+m.to[1] === (c === 'w' ? 6 : 3) || +m.to[1] === (c === 'w' ? 7 : 2) ? 'двигает пешку к превращению' : 'самый крепкий ход в позиции, закрывает слабые поля');
    if (!r.length && m.piece === 'k') r.push('ставит короля на более удачное поле');
    if (!r.length) r.push(`ставит ${ACC[m.piece]} на более активное поле`);
    return r.slice(0, 2).join(' и ');
  }

  // эндшпиль: у обеих сторон вместе не больше двух ладей и двух лёгких фигур
  const isEnd = fen => [...fen.split(' ')[0]].reduce((s, x) => s + ({ n: 3, b: 3, r: 5, q: 9 }[x.toLowerCase()] || 0), 0) <= 16;

  function explain(g, i, Chess) {
    const c = g.fens[i].split(' ')[1], o = opp(c), s = c === 'w' ? 1 : -1;
    const a = g.ev[i] * s, b = g.ev[i + 1] * s, d = wp(a) - wp(b);
    if (d < 10) return null;
    const fen = g.fens[i], aft = g.fens[i + 1], mv = g.mv[i], pvb = g.pv[i] || '', pvr = g.pv[i + 1] || '';
    const bu = pvb.split(' ')[0]; if (!bu || bu === mv.from + mv.to + (mv.promotion || '')) return null;
    const cb = new Chess(fen), bm = cb.move(uci(bu));
    const cr = new Chess(aft); let rm = null; if (pvr) try { rm = cr.move(uci(pvr.split(' ')[0])); } catch { }
    const m0 = mat(fen, c), net = pvr ? settle(aft, pvr, c, Chess) - m0 : 0, bnet = settle(fen, pvb, c, Chess) - m0;
    const pre = new Chess(fen), post = new Chess(aft), prev = g.mv[i - 1];
    const pb = pvb.split(' '), gain = bm.captured ? VAL[bm.captured] - (pb[1] && pb[1].slice(2, 4) === bm.to ? VAL[bm.piece] : 0) : 0;
    const line = pvr ? sanLine(aft, pvr, 5, Chess) : '';
    let k, t;
    if (b <= -9990 && a > -9990) { const n = Math.max(1, Math.ceil((10000 + b) / 1)); k = 'mate'; t = `После ${mv.san} тебе ставят мат${n > 1 ? ` в ${n} ${n < 5 ? "хода" : "ходов"}` : ' следующим ходом'}: ${line}.`; }
    else if (a >= 9990 && b < 9000) { const n = 10000 - a; k = 'missmate'; t = `У тебя был мат${n > 1 ? ` в ${n} ${n < 5 ? "хода" : "ходов"}` : ' в один ход'}: ${sanLine(fen, pvb, 2 * n - 1, Chess)}.`; }
    else if (gain >= 2 && bnet >= 1 && net < bnet - 1) {
      k = 'free'; const back = prev && prev.captured && prev.to === bm.to;
      t = back ? `Соперник только что побил на ${bm.to}, надо было отбить ${INS[bm.piece]}: ${bm.san}.` : `Соперник отдавал ${ACC[bm.captured]} на ${bm.to}, а ты не взял. ${bm.san} сразу выигрывает материал.`;
      if (net <= -2 && line) t += ` Вместо этого сам теряешь: ${line}.`;
    } else if (rm && rm.captured && net <= -2) {
      const p = ACC[rm.captured], sq = rm.to;
      if (sq === mv.to) { k = 'moved'; t = `${cap(NOM[rm.captured])} встаёт на ${sq} прямо под бой: ${rm.san}, и отыграть ${'pr'.includes(rm.captured) ? 'её' : 'его'} нечем.`; }
      else if (pre.attackers(sq, o).length) { k = 'ignored'; t = `${cap(NOM[rm.captured])} на ${sq} уже был${'pr'.includes(rm.captured) ? 'а' : ''} под боем, а ход ${mv.san} этого не решает. Соперник играет ${rm.san}.`; }
      else { k = 'opened'; t = `Ход ${mv.san} открывает дорогу к твоей фигуре на ${sq}: соперник берёт ${p} ходом ${rm.san}.`; }
      if (rm.captured === 'p') t += ` Дальше сыплется больше: ${line}.`;
    } else {
      let hit = [];
      if (rm && !rm.captured) hit = pieces(cr, c).filter(p => cr.attackers(p.square, o).includes(rm.to) && (p.type === 'k' || VAL[p.type] > VAL[rm.piece] || !cr.attackers(p.square, c).length) && VAL[p.type] !== 1);
      if (hit.length > 1 && net <= -1) { k = 'fork'; t = `Попадаешь на вилку: ${rm.san} бьёт сразу ${hit.slice(0, 2).map(p => ACC[p.type] + ' ' + p.square).join(' и ')}.`; }
      else if (rm && rm.piece === 'p' && hit.some(p => p.type !== 'k')) {
        k = 'kick'; t = `Пропускаешь удар пешкой ${rm.san}: она бьёт ${ACC[hit[0].type]} на ${hit[0].square}, и ты вынужден отвечать, а не играть своё.`;
        const lone = pieces(cr, c).find(p => VAL[p.type] >= 3 && p.square !== hit[0].square && cr.attackers(p.square, o).length && cr.attackers(p.square, c).length === 1 && cr.attackers(p.square, c)[0] === hit[0].square);
        if (lone) t += ` Этот ${NOM[hit[0].type]} один держал ${ACC[lone.type]} на ${lone.square}, теперь висит и он.`;
      } else if (net <= -2) { k = 'tactic'; t = `Сразу не видно, но через пару ходов теряешь материал: ${line}.`; }
      else if (a >= 300 && b < 130) { k = 'throw'; t = `Позиция была выиграна, а после ${mv.san} ${b > -60 ? 'уже примерно равна' : 'инициатива у соперника'}. Он играет ${line}.`; }
      else if (net === -1 && b < a) { k = 'pawn'; t = `Отдаёшь пешку, а с ней и инициативу: ${line}.`; }
      else { k = 'plan'; t = `Прямой потери нет, но ${mv.san} отдаёт инициативу. Соперник отвечает ${line}.`; }
    }
    const why = `Лучше ${bm.san}: ${purpose(fen, bu, c, Chess)}.`;
    const phase = isEnd(fen) ? 'end' : i < 20 ? 'open' : 'mid';
    return { i, k, d: Math.round(d), big: d >= 20, t, why, best: bm.san, bu, line: sanLine(fen, pvb, 5, Chess), a, b, phase };
  }
  // Качество хода. h: шанс в процентах, что этот ход нашёл бы человек 1100 (Maia), если посчитан
  const MARK = {
    brill: ['!!', 'Бриллиант', '#12a5a0'], great: ['!', 'Сильный ход', '#3f7fd0'], best: ['★', 'Лучший ход', '#2f9e5b'], fine: ['✓', 'Отличный ход', '#5fae5a'], good: ['•', 'Хороший ход', '#8aa86a'],
    book: ['≡', 'Теория', '#a98153'], inacc: ['?!', 'Неточность', '#d9a514'], mist: ['?', 'Ошибка', '#e07b2c'], miss: ['×', 'Упущено', '#e4574c'], blun: ['??', 'Зевок', '#c22d2d']
  };
  // настоящая жертва: соперник может забрать фигуру, и это не равный размен
  function sacrifice(aft, mv, Chess) {
    const ch = new Chess(aft), me = mv.color, got = mv.captured ? VAL[mv.captured] : 0; let top = 0, what = null;
    for (const m of ch.moves({ verbose: true })) { if (!m.captured || VAL[m.captured] < 3) continue; const back = ch.attackers(m.to, me).length, loss = VAL[m.captured] - (back ? VAL[m.piece] || 9 : 0) - got; if (loss > top) { top = loss; what = m; } }
    if (top < 2 || mv.promotion) return null;
    // фигуру отдали именно этим ходом, или оставили под боем ради удара посильнее
    return what.to === mv.to || top >= 8 || (what.captured === 'q' && top >= 3 && (mv.captured || /[+#]/.test(mv.san))) ? { loss: top, piece: what.captured, sq: what.to } : null;
  }
  function rateMove({ a, b, mv, bu, fen, aft, book, err, h, prev }, Chess) { // a, b: оценка до и после глазами ходившего
    const d = wp(a) - wp(b), u = mv.from + mv.to + (mv.promotion || ''), top = u === bu || mv.san.includes('#');
    if (book) return 'book'; if (d >= 12 && err && (err.k === 'free' || err.k === 'missmate')) return 'miss'; if (d >= 20) return 'blun'; if (d >= 12) return 'mist'; if (d >= 7) return 'inacc';
    const back = prev && prev.captured && prev.to === mv.to;
    if (d < 3 && !back && a < 700 && b >= -30 && mv.piece !== 'k') { const n = new Chess(fen).moves().length; if (n > 3 && (b >= 100 || !isEnd(fen)) && sacrifice(aft, mv, Chess)) return 'brill'; }
    if (top && h != null && h <= 8 && !back && Math.abs(a) < 600 && b > -150 && new Chess(fen).moves().length > 4) return 'great';
    return top || d < 1 ? 'best' : d < 3 ? 'fine' : 'good';
  }
  const QK = { brill: 'B', great: 'G', best: '1', fine: '2', good: '3', book: 'T', inacc: 'i', mist: 'm', miss: 'x', blun: 'b' }, KQ = Object.fromEntries(Object.entries(QK).map(([a, b]) => [b, a]));
  const accuracy = (g, white) => { let s = 0, n = 0; for (let i = white ? 0 : 1; i < g.san.length; i += 2) { const z = white ? 1 : -1, d = Math.max(0, wp(g.ev[i] * z) - wp(g.ev[i + 1] * z)); s += Math.max(0, Math.min(100, 103.1668 * Math.exp(-.04354 * d) - 3.1669)); n++; } return n ? Math.round(s / n) : 0; };
  // ход словами: «слон бьёт слона на d2»
  const words = m => m.san.startsWith('O-O-O') ? 'длинная рокировка' : m.san.startsWith('O-O') ? 'короткая рокировка' : `${NOM[m.piece]} ${m.captured ? `бьёт ${ACC[m.captured]} на` : 'идёт на'} ${m.to}${m.promotion ? `, превращается в ${ACC[m.promotion]}` : ''}${m.san.includes('#') ? ', мат' : m.san.includes('+') ? ', шах' : ''}`;
  function rateGame(g, Chess, force) { if (g.qs && !force) { g.q = [...g.qs].map(c => KQ[c]); return g; } const end = g.exit ? g.exit.ply : g.san.length; g.q = g.san.map((_, i) => { const s = g.fens[i].split(' ')[1] === 'w' ? 1 : -1; return rateMove({ a: g.ev[i] * s, b: g.ev[i + 1] * s, mv: g.mv[i], bu: (g.pv[i] || '').split(' ')[0], fen: g.fens[i], aft: g.fens[i + 1], book: i < end && i < 24, err: g.err.find(e => e.i === i), h: g.h?.[i], prev: g.mv[i - 1] }, Chess); }); g.qs = g.q.map(k => QK[k]).join(''); return g; }
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const fmt = e => Math.abs(e) >= 9000 ? (e > 0 ? '' : '−') + 'М' + (10000 - Math.abs(e)) : (e > 0 ? '+' : e < 0 ? '−' : '') + (Math.abs(e) / 100).toFixed(1);
  // Точное описание доски для ИИ-тренера: кто где стоит, кто под боем, какие линии открыты
  function board(fen, Chess) {
    const ch = new Chess(fen), N = { w: 'Белые', b: 'Чёрные' }, out = [];
    for (const c of ['w', 'b']) out.push(`${N[c]}: ${pieces(ch, c).map(p => NOM[p.type] + ' ' + p.square).join(', ')}.`);
    for (const c of ['w', 'b']) { const h = pieces(ch, c).filter(p => p.type !== 'k').map(p => [p, ch.attackers(p.square, opp(c)), ch.attackers(p.square, c)]).filter(x => x[1].length); if (h.length) out.push(`Под боем у ${c === 'w' ? 'белых' : 'чёрных'}: ${h.map(([p, a, d]) => `${NOM[p.type]} ${p.square} (бьют ${a.map(q => NOM[ch.get(q).type] + ' ' + q).join(', ')}; ${d.length ? 'защищают ' + d.map(q => NOM[ch.get(q).type] + ' ' + q).join(', ') : 'никто не защищает'})`).join('; ')}.`); }
    for (const c of ['w', 'b']) { const k = pieces(ch, c).find(p => p.type === 'k').square, f = k.charCodeAt(0), rk = +k[1], z = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = String.fromCharCode(f + a) + (rk + b); if ((a || b) && /^[a-h][1-8]$/.test(q)) { const at = ch.attackers(q, opp(c)); if (at.length) { const c2 = new Chess(fen); at.forEach(t => { try { c2.remove(t); } catch { } }); let more = []; try { more = c2.attackers(q, opp(c)).filter(t => !at.includes(t)); } catch { } z.push(`${q} (${at.map(t => NOM[ch.get(t).type] + ' ' + t).join(', ')}${more.length ? ', а за ними на той же линии ' + more.map(t => NOM[ch.get(t).type] + ' ' + t).join(', ') : ''})`); } } } if (z.length) out.push(`Рядом с ${c === 'w' ? 'белым' : 'чёрным'} королём соперник бьёт поля: ${z.join(', ')}.`); }
    const op = [...'abcdefgh'].filter(f => ![1, 2, 3, 4, 5, 6, 7, 8].some(n => ch.get(f + n)?.type === 'p')); if (op.length) out.push(`Открытые линии: ${op.join(', ')}.`);
    return out.join('\n');
  }

  // итог варианта словами: кто что забрал, чем кончилось
  function outcome(fen, pv, ev, Chess) {
    const ch = new Chess(fen), N = { w: 'белые', b: 'чёрные' }, got = { w: [], b: [] }, us = pv.split(' ').filter(Boolean).slice(0, 5); let n = 0;
    for (const u of us) { let m; try { m = ch.move(uci(u)); } catch { break; } n++; if (m.captured) got[m.color].push(ACC[m.captured]); if (m.promotion) got[m.color].push('новую фигуру (превращение)'); }
    if (Math.abs(ev) >= 9000) return `${ev > 0 ? 'белые' : 'чёрные'} ставят мат${10000 - Math.abs(ev) > 1 ? ` в ${10000 - Math.abs(ev)} ${10000 - Math.abs(ev) < 5 ? 'хода' : 'ходов'}` : ''}`;
    const t = ['w', 'b'].filter(c => got[c].length).map(c => `${N[c]} забирают ${got[c].join(', ')}`).join('; '), a = Math.abs(ev); return `${t || 'взятий нет'}; ${a < 60 ? 'позиция равная' : `${ev > 0 ? 'у белых' : 'у чёрных'} ${a < 150 ? 'чуть лучше' : a < 350 ? 'заметный перевес' : 'выигранная позиция'}`}`;
  }

  root.Core = { KIND, wp, uci, prepare, explain, purpose, sanLine, setBook, bookKey, family, fmt, mat, isEnd, board, outcome, MARK, rateMove, rateGame, sacrifice, accuracy, words, isBook, NOM, ACC };
})(typeof globalThis !== 'undefined' ? globalThis : this);
