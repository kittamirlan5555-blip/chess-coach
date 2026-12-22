// Тренер-LLM. Бесплатный ключ Gemini или Groq хранится в браузере и уходит только самому провайдеру.
(function () {
  const P = {
    gemini: { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', key: 'https://aistudio.google.com/apikey', like: [/flash-lite/, /flash/], bad: /image|tts|audio|live|embedding|vision|robot|computer/ },
    groq: { name: 'Groq', url: 'https://api.groq.com/openai/v1', key: 'https://console.groq.com/keys', like: [/gpt-oss-120b/, /qwen/, /llama.*70b/, /gpt-oss/, /llama/], bad: /whisper|guard|tts|orpheus|safeguard|compound/ }
  };
  const SYS = 'Ты шахматный тренер. Ученик играет на уровне 900–1200 и хочет дойти до 2000. Отвечай по-русски, на «ты», просто и коротко: 3–6 предложений, без заголовков и списков. Объясняй идею и план: какая угроза, какая фигура стоит плохо, какая линия открывается. Опирайся только на факты и варианты движка из сообщения. Если факта нет, так и скажи, свои варианты не выдумывай.';
  let claude = null; const ready = window.claude?.use ? Promise.race([window.claude.use('sample').then(s => claude = s).catch(() => null), new Promise(r => setTimeout(r, 9000))]) : Promise.resolve();
  const cfg = () => LS.get('llm', { p: 'gemini', key: '', model: '' });
  async function api(c, path, body) {
    const r = await fetch(P[c.p].url + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + c.key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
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
    async raw(c, messages) { const j = await api(c, '/chat/completions', { model: c.model, messages }); return (j.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim(); },
    async ask(facts, hist) { // hist: [{role, content}], последний вопрос от ученика
      await ready; const h = hist.map((m, i) => i ? m : { ...m, content: facts + '\n\nВопрос ученика: ' + m.content });
      if (claude) return (await claude([{ ...h[0], content: SYS + '\n\n' + h[0].content }, ...h.slice(1)], { modelTier: 'default' })).text;
      if (!cfg().key) throw Error('nokey'); return this.raw(cfg(), [{ role: 'system', content: SYS }, ...h]);
    }
  };
})();
