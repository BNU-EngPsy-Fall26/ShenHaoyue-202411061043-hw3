/* 课程代理客户端与安全显示。所有网络请求都只包含公开项目码。 */
(function () {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const storage = {
    get(key, fallback) { try { const v = localStorage.getItem('xingong:' + key); return v === null ? fallback : JSON.parse(v); } catch (_) { return fallback; } },
    set(key, value) { try { localStorage.setItem('xingong:' + key, JSON.stringify(value)); return true; } catch (_) { return false; } }
  };
  function newSession() { return 'xg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function validHistory(messages) {
    const clean = messages.filter(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content }));
    if (!clean.length || clean[clean.length - 1].role !== 'user') throw new Error('对话结尾需要是一条问题。');
    const kept = clean.slice(-(CONFIG.KEEP_TURNS * 2 + 1));
    while (kept.length && kept[0].role !== 'user') kept.shift();
    if (kept.some(m => m.content.length > 8000)) throw new Error('单条消息请控制在8000字以内，可分段提问。');
    return kept;
  }
  let nextAt = 0;
  async function askAgent(messages, options = {}) {
    const kept = validHistory(messages);
    // Local context may contain the last turn's card IDs. Only sanitized messages go over the wire.
    const context = Agent.buildContext(kept[kept.length - 1].content, { week: options.week, mode: options.mode, messages: messages.slice(-kept.length, -1) });
    if (context.system.length > 40000) throw new Error('本轮资料超出课程代理上限，请缩小检索范围。');
    const now = Date.now();
    if (now < nextAt) throw new Error('提问较快，请稍等几秒后重试。');
    nextAt = now + CONFIG.MIN_INTERVAL_MS;
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (options.signal?.aborted) controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, CONFIG.TIMEOUT_MS);
    const started = performance.now();
    try {
      let response;
      try {
        response = await fetch(CONFIG.LAB + '/api/hw3/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
          body: JSON.stringify({ project: CONFIG.PROJECT, system: context.system, messages: kept, session: options.session || newSession(), version: options.version || CONFIG.VERSION, temperature: CONFIG.TEMPERATURE, max_tokens: CONFIG.MAX_TOKENS })
        });
      } catch (err) {
        if (controller.signal.aborted) throw new Error(timedOut ? '等待已超时。服务器可能仍在处理，可稍后重试。' : '已停止本地等待；服务器可能仍会记录这次请求。');
        throw new Error('暂时连不上课程服务器，请检查网络后重试。');
      }
      let data;
      try { data = await response.json(); } catch (_) { throw new Error(`服务器返回格式异常（HTTP ${response.status}），请稍后重试。`); }
      if (!response.ok || !data.ok) throw new Error(data.msg || (response.status === 429 ? '请求频率或今日额度已达上限，请稍后再试。' : `课程服务器返回错误（HTTP ${response.status}）。`));
      if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('没有收到有效回答，请重试。');
      return { ...data, measured_ms: Math.round(performance.now() - started), context: { cards: context.cards, matches: context.matches, notice: context.notice, fingerprint: context.fingerprint, deep: context.deep, ...(options.capturePrompt ? { system: context.system } : {}) } };
    } finally {
      clearTimeout(timer); options.signal?.removeEventListener('abort', abort);
    }
  }
  async function labelLog(id, label, note = '') {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(CONFIG.LAB + '/api/hw3/label', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ project: CONFIG.PROJECT, log_id: id, label, note }) });
      const data = await res.json(); if (!res.ok || !data.ok) throw new Error(data.msg || '标签同步失败'); return data;
    } finally { clearTimeout(timer); }
  }
  function inline(text) {
    let html = esc(text);
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    // 只生成已知本地课件范围的页码按钮；不执行模型生成的HTML或任意链接。
    return html.replace(/【W0?(\d{1,2})[·\s]+P(\d+)(?:[–—-]P?(\d+))?】/gi, (full, w, p, end) => {
      const a = Agent.parseCitation(w, p); const b = end ? Agent.parseCitation(w, end) : a;
      return a && b && b.page >= a.page ? `<button class="citation" data-source-week="${a.week}" data-source-page="${a.page}" data-source-end="${b.page}" type="button">${full}</button>` : `<span class="unverified" title="此引用超出已提供课件范围">${full}（待核对）</span>`;
    });
  }
  function renderReply(text) {
    const lines = String(text || '').split('\n'); let html = '', list = false, code = false;
    for (const line of lines) {
      if (/^```/.test(line.trim())) { if (list) { html += '</ul>'; list = false; } html += code ? '</code></pre>' : '<pre><code>'; code = !code; continue; }
      if (code) { html += esc(line) + '\n'; continue; }
      const bullet = line.match(/^\s*(?:[-*]|\d+[.、])\s+(.+)/);
      if (bullet) { if (!list) { html += '<ul>'; list = true; } html += '<li>' + inline(bullet[1]) + '</li>'; continue; }
      if (list) { html += '</ul>'; list = false; }
      if (!line.trim()) continue;
      const heading = line.match(/^#{1,4}\s+(.+)/);
      html += heading ? '<h4>' + inline(heading[1]) + '</h4>' : '<p>' + inline(line) + '</p>';
    }
    if (list) html += '</ul>'; if (code) html += '</code></pre>';
    return html;
  }
  function download(name, text, type = 'text/plain;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  window.XG = { esc, storage, askAgent, labelLog, newSession, renderReply, download, validHistory };
  window.askAgent = askAgent;
})();
