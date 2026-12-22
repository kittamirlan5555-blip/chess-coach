// Тренер-LLM. Бесплатный ключ Gemini или Groq хранится в браузере и уходит только самому провайдеру.
(function () {
  const P = {
    gemini: { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', key: 'https://aistudio.google.com/apikey', smart: /^gemini-[\d.]+-flash$/, like: [/flash-lite/, /flash/], bad: /image|tts|audio|live|embedding|vision|robot|computer/ },
    groq: { name: 'Groq', url: 'https://api.groq.com/openai/v1', key: 'https://console.groq.com/keys', like: [/gpt-oss-120b/, /qwen/, /llama.*70b/, /gpt-oss/, /llama/], bad: /whisper|guard|tts|orpheus|safeguard|compound/ }
  };
  const SYS = `Ты сильный шахматный тренер, объясняешь живо и точно, как гроссмейстер ученику. Ученик играет на уровне 900–1200 и хочет дойти до 2000. Говори по-русски, на «ты».
Как отвечать:
1. Первым предложением отвечай прямо на вопрос. Не пересказывай, что произошло: ученик это видел.
2. Объясняй через «если… то…»: назови конкретный ход, что ответит соперник и что в итоге потеряно. Бери варианты только из раздела «Что было бы иначе», он посчитан движком.
3. Если ученик спрашивает, почему не сыграли иначе, найди этот ход в списке и покажи, чем он хуже или что он тоже проигрывал.
4. Если в данных отмечено, что ход ученика или его идея лучше сыгранного, прямо скажи, что он прав.
5. В конце одна мысль, которую можно применить в своих партиях.
Числовые оценки не называй, говори словами: выиграно, лучше, равно. Длина 3–6 предложений, без заголовков, списков и звёздочек. Ходы пиши как в списке (Kd1, Nxa1) и сразу поясняй словами.
Называй только фигуры, поля и линии из описания. Следи, чья фигура и кому шах. Если ответа в данных нет, скажи честно.
Пример. Вопрос: «зачем бить коня ферзём, если можно уйти королём?» Хороший ответ: «Уйти можно, но это не спасало. Конь на c2 дал вилку: шах королю и удар по ладье a1. Если Kd1, чёрные отвечают Nxa1 и забирают ладью. Если Qxc2, то Bxc2: ферзь ушёл за коня, потому что c2 прикрывал слон с f5. То есть белые выбирали, что потерять, и проиграно было уже до этого хода. Запомни: вилку конём надо предотвращать на ход раньше, держи поле c2 под защитой, пока король на e1.»`;
  let claude = null; const ready = window.claude?.use ? Promise.race([window.claude.use('sample').then(s => claude = s).catch(() => null), new Promise(r => setTimeout(r, 9000))]) : Promise.resolve();
  const cfg = () => LS.get('llm', { p: 'gemini', key: '', model: '' });
  async function api(c, path, body, ms = 30000) {
    const r = await fetch(P[c.p].url + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + c.key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(ms) }).catch(e => { throw e.name === 'TimeoutError' ? Error('Тренер думает слишком долго, попробуй ещё раз.') : e; });
    if (!r.ok) throw Error({ 400: 'Ключ не подошёл.', 401: 'Ключ не подошёл.', 403: 'Ключ не подошёл или закрыт доступ.', 404: 'Модель больше не доступна, проверь ключ ещё раз в настройках.', 429: 'Бесплатный лимит на сейчас закончился. Попробуй позже.' }[r.status] || `Тренер не ответил (${r.status}).`);
    return r.json();
  }
  window.Coach = {
    P, cfg, ready, get on() { return !!(claude || cfg().key); }, get who() { return claude ? 'Claude' : P[cfg().p].name; },
    async connect(p, key) { // берём подходящую модель из живого списка, чтобы имя не устаревало
      const c = { p, key }, ids = (await api(c, '/models')).data.map(m => m.id.replace(/^models\//, '')).filter(i => !P[p].bad.test(i));
      let m; for (const re of P[p].like) { m = ids.filter(i => re.test(i)).sort((a, b) => /preview|exp/.test(a) - /preview|exp/.test(b) || b.localeCompare(a, 'en', { numeric: true }))[0]; if (m) break; }
      if (!m) throw Error('Не нашёл подходящую модель.'); c.model = m; await this.raw(c, [{ role: 'user', content: 'Ответь одним словом: готов' }]); LS.set('llm', c); return m;
    },
    async raw(c, messages, model = c.model, smart) { const j = await api(c, '/chat/completions', { model, messages, temperature: .2, ...(smart ? { reasoning_effort: 'low' } : {}) }, smart ? 11000 : 30000); return (j.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[`*#]+/g, '').trim(); },
    async best(c) { // самая сильная бесплатная модель; лимит у неё маленький, поэтому обычная остаётся запасной
      if (c.smart === undefined && P[c.p].smart) { try { c.smart = (await api(c, '/models')).data.map(m => m.id.replace(/^models\//, '')).filter(i => P[c.p].smart.test(i)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0] || ''; } catch { c.smart = ''; } LS.set('llm', c); } return c.smart; },
    async say(messages) { const c = cfg(), day = dayNo(), s = LS.get('smartOff', 0) === day || Date.now() < (this.slow || 0) ? '' : await this.best(c); if (s) try { const t = await this.raw(c, messages, s, true); this.used = 'smart'; if (t) return t; } catch (e) { if (/лимит/.test(e.message)) LS.set('smartOff', day); else this.slow = Date.now() + 18e5; } this.used = 'lite'; for (let k = 0; ; k++) try { return await this.raw(c, messages); } catch (e) { if (k > 2 || !/\(5\d\d\)/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 1500 * (k + 1))); } },
    // сверяем ответ с доской: фигуры на полях и линии должны существовать
    errors(text, fens = []) {
      if (!fens.length) return []; const on = new Set(), sl = new Set(), bad = [], T = { фер: 'q', лад: 'r', сло: 'b', кон: 'n', кор: 'k', пеш: 'p' };
      for (const f of fens) f.split(' ')[0].split('/').forEach((row, i) => { let c = 0; for (const p of row) { if (/\d/.test(p)) { c += +p; continue; } const q = 'abcdefgh'[c] + (8 - i); on.add(p.toLowerCase() + q); if (/[qrb]/i.test(p)) sl.add(q); c++; } });
      for (const m of text.matchAll(/(?<![а-яё])(ферз(?:ь|я|ю|ем|ём|е)|ладь(?:я|и|ю|ей|е)|ладье|слон(?:а|у|ом|е)?|кон(?:ь|я|ю|ём|ем|е)|корол(?:ь|я|ю|ём|ем|е)|пешк(?:а|и|у|ой|е))\s+(?:на\s+)?([a-h][1-8])(?!\s?[-–—])/gi)) if (!on.has(T[m[1].toLowerCase().slice(0, 3)] + m[2])) bad.push(m[0]);
      for (const m of text.matchAll(/([a-h])([1-8])\s?[-–—]\s?([a-h])([1-8])/g)) { const x = m[1].charCodeAt(0), y = +m[2], dx = m[3].charCodeAt(0) - x, dy = m[4] - y, n = Math.max(Math.abs(dx), Math.abs(dy)); let ok = n && (!dx || !dy || Math.abs(dx) === Math.abs(dy)); if (ok) { ok = false; for (let i = 0; i <= n; i++) if (sl.has(String.fromCharCode(x + dx / n * i) + (y + dy / n * i))) ok = true; } if (!ok) bad.push(m[0]); }
      return bad;
    },
    async ask(F, hist) { // F: {text, fens}; hist: [{role, content}], последний вопрос от ученика
      await ready; if (typeof F === 'string') F = { text: F }; const h = hist.map((m, i) => i ? m : { ...m, content: F.text + '\n\nВопрос ученика: ' + m.content });
      const go = async m => claude ? (await claude([{ ...m[0], content: SYS + '\n\n' + m[0].content }, ...m.slice(1)], { modelTier: 'default' })).text : this.say([{ role: 'system', content: SYS }, ...m]);
      if (!claude && !cfg().key) throw Error('nokey'); let t = await go(h);
      if (!claude && this.used === 'lite') try { t = await this.raw(cfg(), [{ role: 'system', content: SYS }, { role: 'user', content: `${F.text}\n\nВопрос ученика: ${hist.at(-1).content}\n\nЧерновик ответа:\n${t}\n\nПроверь черновик как строгий редактор. 1) Первое предложение прямо отвечает на вопрос? 2) Нет ли противоречий с данными: например, «других ходов не было», когда они есть в списке; перепутано, чья фигура или кому шах? 3) Вывод в конце верный и полезный, а не общий? Напиши исправленный ответ целиком, только его.` }]) || t; } catch { }
      let bad = this.errors(t, F.fens);
      if (bad.length) { t = await go([...h, { role: 'assistant', content: t }, { role: 'user', content: `Проверка по доске: этого на доске нет: ${[...new Set(bad)].join(', ')}. Перепиши ответ заново без ошибок, только по описанию доски. Про проверку не упоминай.` }]); bad = this.errors(t, F.fens); if (bad.length) t = t.split(/(?<=[.!?])\s+/).filter(z => !bad.some(b => z.includes(b))).join(' ') || 'Тут я не уверен в ответе. Посмотри вариант движка на доске.'; }
      return t;
    }
  };
})();
