(function () {
  'use strict';
  const $ = id => document.getElementById(id), E = XG.esc;
  const labels = { concept: '概念讲解', case: '案例拆解', quiz: '自测练习' };
  const modeIcons = { concept: 'BookOpen', case: 'PanelsTopLeft', quiz: 'ListChecks' };
  const modes = document.querySelector('.mode-tabs');
  $('nav-icon').innerHTML = fbIcon('Menu');
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = fbIcon(el.dataset.icon); });
  for (const btn of [$('close-references'),document.querySelector('[data-close="source-dialog"]')]) {
    btn.innerHTML=fbIcon('X'); btn.title=btn.getAttribute('aria-label');
  }
  modes.querySelectorAll('[data-mode]').forEach(b => b.insertAdjacentHTML('afterbegin',fbIcon(modeIcons[b.dataset.mode])));
  $('chat-form').insertAdjacentHTML('afterbegin','<div id="active-modes"></div>');
  const short = ['导论与设计','研究方法','信号检测论','警报与信息','选择性注意','搜索与多资源','显示设计','空间与态势','工作记忆','工作负荷与多资源'];
  const totalWeeks = COURSE.cards.length;
  const cleanProgress = value => Array.isArray(value) ? [...new Set(value.filter(w => Number.isInteger(w) && COURSE.cards.some(c => c.week === w)))] : [];
  const storedLearning = XG.storage.get('learning', {});
  const state = {
    view: 'chat', reader: 0, week: 0, mode: 'concept', filter: 'all', query: '',
    progress: cleanProgress(XG.storage.get('progress', [])),
    learning: storedLearning && typeof storedLearning === 'object' && !Array.isArray(storedLearning) ? storedLearning : {},
    messages: [], turns: new Map(), session: XG.newSession(), busy: false, abort: null,
    consent: !!XG.storage.get('consent', false), pending: '', files: {}, refTurn: null, refWeek: 0, chatScroll: 0
  };
  state.learning.positions = state.learning.positions && typeof state.learning.positions === 'object' ? state.learning.positions : {};
  const card = week => COURSE.cards.find(c => c.week === Number(week));
  const idWeek = id => Number(String(id).replace(/^W/i, ''));
  const routeFor = week => '#library/' + card(week).id.toLowerCase();
  function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').hidden = true, 4500); }
  function store(key, value) {
    const ok = XG.storage.set(key, value);
    if (!ok && !store.warned) { store.warned = true; toast('浏览器暂时无法保存本机进度；当前页面仍可使用。'); }
    return ok;
  }
  function drawProgress() {
    const n = state.progress.length;
    $('progress-text').textContent = `${n} / ${totalWeeks}`; $('progress-fill').style.width = n / totalWeeks * 100 + '%';
    document.querySelector('.progress-track').setAttribute('aria-valuenow', n);
    document.querySelector('.progress-track').setAttribute('aria-valuemax', totalWeeks);
    $('library-progress-number').textContent = n;
    $('library-progress-copy').textContent = n === totalWeeks ? '全部周次都已标记复习，也可以随时回顾。' : `已标记 ${n} 周复习，另有 ${totalWeeks - n} 周待复习。`;
    $('week-progress-dots').innerHTML = COURSE.cards.map(c => `<a class="${state.progress.includes(c.week) ? 'complete' : ''}" href="${routeFor(c.week)}" aria-label="${c.id} ${E(short[c.week - 1])}${state.progress.includes(c.week) ? '，已复习' : ''}"></a>`).join('');
    const last = card(state.learning.lastWeek);
    ['resume-sidebar','resume-learning'].forEach(id => { $(id).hidden = !last; if (last) { $(id).href = routeFor(last.week); $(id).innerHTML = `${id === 'resume-sidebar' ? '上次阅读' : '继续上次阅读'} · ${last.id} ${E(short[last.week - 1])} <span aria-hidden="true">↗</span>`; } });
  }
  function prompts() {
    const c = card(state.week) || card(9);
    if (state.mode === 'case') return state.week ? [`用${c.kicker}的知识分析一个生活设计。`, `怎样用${c.kicker}改进界面，并提出可检验的预测？`, `请用一个案例说明${c.concepts[1].name}。`] : ['警报总是误报，为什么后来没人理它？', '导航时，北向上还是航向上更合适？', '12个菜单选项，怎样组织才好找？'];
    if (state.mode === 'quiz') return [`请一次问我一道${c.kicker}题，等我回答后再解析。`, `用一个生活情境检查我是否理解${c.concepts[1].name}，先不给答案。`, `考考我对“${c.concepts[2].name}”的理解，答完再给反馈。`];
    return state.week ? c.prompts : ['7±2与4±1，究竟在说什么？', '看着屏幕，却没注意到变化，为什么？', 'd′与判断标准，有什么区别？'];
  }
  function drawChatSettings() {
    const target = state.turns.size ? $('active-modes') : document.querySelector('.learn-box');
    if (modes.parentElement !== target) target.insertBefore(modes, state.turns.size ? null : $('starter-cards'));
    $('chat-form').dataset.selected = state.mode;
    $('composer-mode').textContent = labels[state.mode]; $('chat-scope').value = state.week;
    $('scope-pill').textContent = state.week ? `${card(state.week).id} 优先参考` : `自动检索 · 前${totalWeeks}周`;
    $('question').placeholder = {concept:'你的工程心理学问题……',case:'想分析的设计或生活场景……',quiz:'想练习的知识点，或你的作答……'}[state.mode];
    document.querySelectorAll('[data-mode]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.mode === state.mode); b.disabled = state.busy; });
    const texts = prompts();
    $('starter-cards').innerHTML = texts.map((p,i) => `<button type="button" class="starter-card" data-prompt="${i}" ${state.busy ? 'disabled' : ''}><h3>${E(p)}</h3><span class="starter-bottom">${fbIcon('ArrowUpRight')}</span></button>`).join('');
  }
  function drawCollection() {
    const results = Agent.searchCards(state.query).filter(r => state.filter === 'all' || (state.filter === 'reviewed' ? state.progress.includes(r.card.week) : !state.progress.includes(r.card.week)));
    document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === state.filter));
    $('library-result-count').textContent = state.query ? `找到 ${results.length} 张相关卡片` : `${results.length} 张卡片`;
    $('collection-heading').textContent = state.query ? '搜索结果' : state.filter === 'reviewed' ? '已复习的知识卡' : state.filter === 'pending' ? '待复习的知识卡' : '课程知识卡';
    $('library-grid').innerHTML = results.length ? results.map(({card:c,hits}) => `<a class="collection-card" data-week="${c.week}" href="${routeFor(c.week)}"><div class="collection-card-top"><span>${c.id} <span style="letter-spacing:0">/ ${c.week <= 4 ? '建立框架' : c.week <= 8 ? '感知与注意' : c.week === 9 ? '深入专题' : '负荷与协作'}</span></span><span class="card-review-state ${state.progress.includes(c.week) ? 'complete' : ''}">${state.progress.includes(c.week) ? '✓ 已复习' : state.learning.positions[c.week] ? '浏览过' : '待复习'}</span></div><h3>${E(short[c.week - 1])}</h3><p>${E(c.summary)}</p><div class="collection-tags">${(hits.length ? hits.slice(0,3) : c.concepts.slice(0,3).map(x => x.name)).map(t => `<span>${E(t)}</span>`).join('')}</div><div class="collection-card-footer"><span>${c.concepts.length} 个概念 · PDF P${c.span[0]}–${c.span[1]}</span><b aria-hidden="true">↗</b></div></a>`).join('') : '<div class="library-empty"><h3>暂时没有匹配的知识卡</h3><p>试试更短的概念名，或切换到“全部”。</p><button type="button" class="secondary" id="clear-library-search">清除筛选</button></div>';
    if (state.query.trim()) $('library-grid').querySelectorAll('[data-week]').forEach((el,i) => {
      const {card:c,concept,matches} = results[i];
      if (matches?.length) el.querySelector('.collection-tags').innerHTML = matches.slice(0,3).map(t=>`<span>${E(t)}</span>`).join('');
      if (!concept) return;
      el.href = routeFor(c.week) + '/c' + concept;
      el.querySelector('.collection-card-footer span').textContent = '定位到：' + c.concepts[concept-1].name;
    });
  }
  // Reader buttons know their entry. A model citation only supplies a page range.
  const sourcesByWeek = new Map(COURSE.cards.map(c => [c.week, [
    ...c.concepts.map((x,i) => ({ ...x, key: `${c.id}-c${i+1}` })),
    ...(c.evidence || []).map((x,i) => ({ ...x, key: `${c.id}-e${i+1}`, definition: x.text }))
  ]]));
  function resolveSources(c, start, end, key) {
    const entries = sourcesByWeek.get(c.week);
    const exact = entries.filter(x => x.pages[0] === start && x.pages[1] === end);
    const origin = exact.find(x => x.key === key);
    if (origin) return [origin];
    return exact.length ? exact : entries.filter(x => x.pages[0] <= end && x.pages[1] >= start);
  }
  function citation(c, pages) {
    const origin = sourcesByWeek.get(c.week).find(x => x.pages === pages);
    return `<button type="button" class="citation" data-source-week="${c.week}" data-source-page="${pages[0]}" data-source-end="${pages[1]}" data-source-key="${origin?.key || ''}">【${c.id}·P${pages[0]}${pages[1] === pages[0] ? '' : '–' + pages[1]}】</button>`;
  }
  function renderReader(week) {
    const c = card(week); if (!c) return;
    const next = card(week + 1), previous = card(week - 1);
    $('library-reader').innerHTML = `<a href="#library" class="reader-back">← 返回知识库</a><header class="reader-heading"><div class="reader-meta"><span class="week-chip">${c.id}</span><span>${E(c.kicker)}</span><span>${c.concepts.length} 个核心概念${c.week === 9 ? ' · 深入专题' : ''}</span></div><h1>${E(c.title)}</h1><p>${E(c.summary)}</p></header><div class="reader-layout"><article class="reader-content" aria-label="${c.id} 完整知识卡">${c.concepts.map((x,i) => `<section class="concept-row" id="concept-${i + 1}" data-concept-index="${i + 1}"><div class="concept-label"><span>${String(i + 1).padStart(2,'0')}</span><h2>${E(x.name)}</h2></div><p>${E(x.definition)}</p><span class="source-caption">课件依据</span>${citation(c,x.pages)}</section>`).join('')}${c.evidence?.length ? `<section class="reader-section evidence-section"><h2>证据与适用条件</h2>${c.evidence.map(x => `<div class="evidence-note"><h3>${E(x.name)}</h3><p>${E(x.text)}</p>${citation(c,x.pages)}</div>`).join('')}</section>` : ''}<section class="reader-section"><h2>把概念放进生活</h2><div class="example-block"><p>${E(c.example.situation)}</p><p>${E(c.example.analysis)}</p></div></section><section class="reader-section"><h2>容易混淆的地方</h2><div class="misconception-block">${E(c.misconception)}</div></section><section class="reader-section"><h2>带着问题再想一步</h2><div class="prompt-list">${c.prompts.map((p,i) => `<button type="button" data-reader-prompt="${i}" data-prompt-week="${c.week}"><span>${E(p)}</span><span aria-hidden="true">↗</span></button>`).join('')}</div></section><p class="reader-source-note">来源：${E(COURSE.sources[c.source].name)}。引用使用 PDF 物理页码。知识卡为整理摘要，请对照原文核实。</p><nav class="reader-bottom-nav" aria-label="前后周知识卡">${previous ? `<a href="${routeFor(previous.week)}">← ${previous.id} ${E(short[previous.week - 1])}</a>` : '<span></span>'}${next ? `<a href="${routeFor(next.week)}">${next.id} ${E(short[next.week - 1])} →</a>` : '<a href="#library">返回全部知识卡 →</a>'}</nav></article><aside class="reader-tools" aria-label="本周学习工具"><h2>本周概念</h2><nav class="reader-toc">${c.concepts.map((x,i) => `<a href="${routeFor(c.week)}/c${i + 1}" data-toc="${i + 1}">${String(i + 1).padStart(2,'0')} ${E(x.name)}</a>`).join('')}</nav><hr class="reader-tool-divider"><div class="review-control"><label class="review-check"><input type="checkbox" id="review-check" data-review-week="${c.week}" ${state.progress.includes(c.week) ? 'checked' : ''}>我已复习这一周</label><p class="review-description">由你确认；打开卡片不会自动算作掌握。</p></div><button class="primary" type="button" data-ask-week="${c.week}">带着这张卡提问 ↗</button><button class="secondary" type="button" data-quiz-week="${c.week}">来一道自测题</button></aside></div>`;
  }
  let positionTimer;
  function rememberPosition() {
    if (state.view !== 'library' || !state.reader) return;
    const sections = [...document.querySelectorAll('[data-concept-index]')];
    const current = sections.filter(el => el.getBoundingClientRect().top < 190).pop() || sections[0];
    if (!current) return;
    const concept = Number(current.dataset.conceptIndex), old = state.learning.positions[state.reader];
    document.querySelectorAll('[data-toc]').forEach(a => a.classList.toggle('active', Number(a.dataset.toc) === concept));
    if (old?.concept !== concept) { state.learning.positions[state.reader] = { concept, viewedAt: new Date().toISOString() }; store('learning', state.learning); }
  }
  function closeNav() { $('sidebar').classList.remove('open'); $('menu-toggle').setAttribute('aria-expanded','false'); $('nav-backdrop').hidden = true; $('page-shell').inert = false; }
  function applyRoute() {
    clearTimeout(positionTimer); if (state.view === 'chat') state.chatScroll = scrollY; else rememberPosition();
    const m = location.hash.match(/^#library(?:\/w(\d{1,2}))?(?:\/c([1-6]))?$/i);
    const requestedWeek = m ? Number(m[1] || 0) : 0;
    const view = /^#feedback(?:\/|$)/i.test(location.hash) ? 'feedback' : m && (!requestedWeek || card(requestedWeek)) ? 'library' : 'chat';
    const week = view === 'library' ? requestedWeek : 0, changedReader = state.reader !== week;
    state.view = view;
    $('chat-view').hidden = view !== 'chat'; $('library-view').hidden = view !== 'library';
    $('connection-status').hidden = view !== 'chat'; $('export-chat').hidden = view !== 'chat'; $('library-top-label').hidden = view !== 'library';
    $('feedback-view').hidden = view !== 'feedback'; $('fb-switch').hidden = view !== 'feedback';
    $('export-chat').parentElement.hidden = view === 'feedback';
    $('breadcrumb-view').textContent = view === 'feedback' ? '可用性反馈' : view === 'chat' ? '对话学习' : week ? `知识库 · ${card(week).id}` : '知识库';
    document.querySelectorAll('[data-route]').forEach(a => { const active = a.dataset.route === view; a.classList.toggle('active', active); if (active) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); });
    closeNav();
    Feedback.route(view, toast);
    if (view === 'library') {
      $('library-overview').hidden = !!week; $('library-reader').hidden = !week;
      if (week) {
        const position = m[2] ? Number(m[2]) : state.learning.positions[week]?.concept || 0;
        if (changedReader || !$('library-reader').childElementCount) {
          renderReader(week);
          $('library-reader').querySelector('[data-quiz-week]').insertAdjacentHTML('afterbegin',fbIcon('ListChecks'));
        }
        $('library-reader').querySelectorAll('[data-concept-index]').forEach(el=>el.classList.toggle('target-concept',el.dataset.conceptIndex===m[2]));
        state.reader = week; state.learning.lastWeek = week;
        state.learning.positions[week] = { concept: Math.max(1, Math.min(6, position || 1)), viewedAt: new Date().toISOString() }; store('learning',state.learning);
        requestAnimationFrame(() => { if (position > 1 || m[2]) document.getElementById('concept-' + position)?.scrollIntoView({block:'start',behavior:'instant'}); else window.scrollTo({top:0,behavior:'instant'}); rememberPosition(); });
      } else { state.reader = 0; drawCollection(); window.scrollTo({top:0,behavior:'instant'}); }
    } else {
      state.reader = 0;
      if (view === 'chat') requestAnimationFrame(() => window.scrollTo({top:state.chatScroll,behavior:'instant'}));
    }
    drawProgress();
  }
  function navigate(hash) { if (location.hash === hash) applyRoute(); else location.hash = hash; }
  function askFromCard(week, quiz = false, text = '') {
    state.week = week; state.mode = quiz ? 'quiz' : 'concept'; drawChatSettings();
    $('question').value = text || (quiz ? `请用一道题检查我对${card(week).kicker}的理解，先等我作答再解析。` : `关于${card(week).kicker}，`);
    navigate('#chat'); requestAnimationFrame(() => { $('question').focus(); $('question').scrollIntoView({block:'center'}); });
  }
  function referenceEntries(turn) {
    const citedWeeks = [...new Set(turn.citations.map(c => c.week))];
    const weeks = [...new Set([...citedWeeks, ...turn.context.cards.map(idWeek)])];
    return weeks.map(week => ({ card: card(week), citations: turn.citations.filter(x => x.week === week), match: turn.context.matches?.find(r => r.id === card(week)?.id) })).filter(r => r.card);
  }
  function drawReferences() {
    const turn = state.refTurn; if (!turn?.context) return;
    const entries = referenceEntries(turn), active = entries.find(x => x.card.week === state.refWeek) || entries[0];
    if (!active) {
      $('reference-body').replaceChildren(); $('reference-rail').hidden = true;
      $('chat-workspace').classList.remove('with-references');
      return;
    }
    state.refWeek = active.card.week; const c = active.card;
    let concepts = [...new Set(active.citations.flatMap(p => resolveSources(c,p.page,p.end)))];
    if (!active.citations.length) {
      concepts = sourcesByWeek.get(c.week).filter(x => active.match?.hits.some(t => x.name.includes(t) || t.includes(x.name)));
      if (!concepts.length) concepts = c.concepts;
    }
    $('reference-body').innerHTML = `<p class="reference-query" title="${E(turn.question)}">提问：${E(turn.question)}</p><div class="reference-tabs" role="group" aria-label="本次相关知识卡">${entries.map(r => `<button type="button" data-ref-week="${r.card.week}" aria-pressed="${r.card.week === c.week}">${r.card.id}${r.citations.length ? ' · 引用' : ''}</button>`).join('')}</div>${!turn.citations.length ? '<p class="reference-no-citation">回答未给出可校验页码。以下仅为本轮检索参考。</p>' : ''}<article class="reference-card"><div class="ref-card-top"><span>${c.id} · ${active.citations.length ? '回答引用' : '检索参考'}</span>${active.citations.length ? '<span class="cited-badge">有页码</span>' : ''}</div><h3>${E(short[c.week - 1])}</h3><p class="card-summary">${E(c.summary)}</p><div class="reference-reason">${E(active.match?.reason || '来自回答中的引用；本轮未检索此卡，请特别核对。')}</div><ul class="reference-concepts">${concepts.slice(0,2).map(x => `<li><strong>${E(x.name)}</strong>${E(x.definition)}</li>`).join('')}</ul><div class="reference-pages"><span>${active.citations.length ? '回答页码' : '卡片依据'}</span>${(active.citations.length ? active.citations.slice(0,3).map(x => [x.page,x.end]) : concepts.slice(0,2).map(x => x.pages)).map(p => citation(c,p)).join('')}</div><a class="reference-open" href="${routeFor(c.week)}"><span>查看完整知识卡</span><span aria-hidden="true">↗</span></a></article>`;
    $('reference-rail').hidden = false; $('chat-workspace').classList.add('with-references');
  }
  function showReferences(turn, week = 0, scroll = false) {
    state.refTurn = turn; state.refWeek = week; drawReferences();
    if (scroll && !$('reference-rail').hidden && innerWidth <= 1050) $('reference-rail').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function openSource(week, page, end = page, key = '', shownPage = 0) {
    const source = Agent.parseCitation(week,page); if (!source) { toast('这条引用不在当前课件范围内。'); return; }
    const c = card(week), file = source.source, bound = state.files[file.id]; end = Agent.parseCitation(week,end) && Number(end) >= page ? Number(end) : page;
    const entries = resolveSources(c,page,end,key);
    const excerpts = entries.map(x => `<div class="source-excerpt"><b>${entries.length > 1 ? '相关条目' : x.text ? '证据与适用条件' : '对应知识卡'} · ${E(x.name)}</b>${E(x.definition)}</div>`).join('');
    $('source-dialog-title').textContent = `${c.id} · PDF 第 ${page}${end !== page ? '–' + end : ''} 页`;
    $('source-dialog-body').innerHTML = `<section class="course-preview" id="course-preview" aria-label="课件原页节选"></section>
      <div class="source-credit">北京师范大学 · 郑先隽《工程心理学》<br>${E(file.name)} · PDF 物理页码</div>
      ${excerpts ? '<h3>知识卡摘要</h3>' + excerpts : ''}
      ${bound ? `<a class="source-open" href="${bound}#page=${page}" target="_blank" rel="noopener">打开本机课件第 ${page} 页 ↗</a>` : ''}
      <div class="source-local"><label class="file-button">${fbIcon('FileText')}${bound ? '重新选择 PDF' : '选择本机 PDF 查看整页'}<input class="sr-only" type="file" accept="application/pdf,.pdf" data-pdf-id="${file.id}" data-week="${week}" data-page="${page}" data-end="${end}" data-source-key="${E(key)}"></label><small>仅本机读取，不上传</small></div>`;
    CoursePreview.mount($('course-preview'),file,page,end,key,bound,shownPage);
    if (!$('source-dialog').open) { $('source-dialog').showModal(); Feedback.record('citations'); }
    $('source-dialog').scrollTop = 0;
  }
  function status(kind, text) { $('connection-status').className = 'status ' + kind; $('connection-status').innerHTML = '<i></i>' + E(text); }
  function setBusy(value) {
    state.busy = value; $('send').disabled = value; $('new-chat').disabled = value; $('chat-scope').disabled = value;
    $('stop-answer').hidden = !value; $('question').setAttribute('aria-busy',String(value)); drawChatSettings();
  }
  function createTurn(text) {
    document.querySelectorAll('.retry-button').forEach(b => b.remove());
    const turn = { id:XG.newSession(), question:text, mode:state.mode, week:state.week, history:state.messages.slice() };
    const div = document.createElement('article'); div.className = 'chat-turn'; div.dataset.turnId = turn.id;
    div.innerHTML = `<div class="user-message"><div class="user-bubble">${E(text)}</div></div><div class="assistant-message"><div class="assistant-head"><img src="./assets/mark.svg" alt=""><span>心工</span><small>${labels[turn.mode]}</small></div><div class="assistant-body"></div></div>`;
    turn.element = div; state.turns.set(turn.id,turn); $('chat-log').appendChild(div); document.body.classList.add('has-chat');
    return turn;
  }
  async function send(text, reuse) {
    text = String(text).trim(); if (!text || state.busy) return;
    if (text.length > 8000) { toast('问题请控制在8000字以内。'); return; }
    if (!state.consent) { state.pending = text; $('consent-dialog').showModal(); return; }
    const turn = reuse || createTurn(text), body = turn.element.querySelector('.assistant-body');
    $('question').value = ''; setBusy(true); status('busy','正在生成回答');
    body.innerHTML = '<div class="waiting"><span aria-hidden="true">✳</span>正在检索相关知识，组织回答…</div><p class="wait-note">已向课程模型提交请求，请稍候。</p>';
    if (state.view === 'chat') turn.element.scrollIntoView({behavior:'smooth',block:'nearest'});
    state.abort = new AbortController();
    try {
      Feedback.record('questions');
      const r = await XG.askAgent([...turn.history,{role:'user',content:text}],{session:state.session,mode:turn.mode,week:turn.week,signal:state.abort.signal});
      Object.assign(turn,{context:r.context,reply:r.reply,citations:Agent.extractCitations(r.reply),log_id:r.log_id});
      state.messages.push({role:'user',content:text},{role:'assistant',content:r.reply,meta:{log_id:r.log_id,context:r.context}});
      body.innerHTML = XG.renderReply(r.reply);
      const meta = document.createElement('div'); meta.className = 'reply-meta';
      const remaining = Number.isFinite(r.quota?.calls_left) ? ` · 今日剩余 ${r.quota.calls_left} 次` : '';
      const chips = referenceEntries(turn).map(x => `<button class="reference-chip" data-turn-ref="${turn.id}" data-ref-week="${x.card.week}" type="button">${x.card.id} ${x.citations.length ? '· 引用' : '· 检索'} ↗</button>`).join('');
      meta.innerHTML = `<div class="reply-tools">
          <button type="button" data-copy-reply aria-live="polite">${fbIcon('Copy')}复制回答</button>
          <button type="button" data-explain title="生成一条可编辑的追问">${fbIcon('Lightbulb')}讲简单些</button>
          ${turn.mode==='quiz' && card(turn.week) ? `<a href="${routeFor(turn.week)}">${fbIcon('Undo2')}返回 ${card(turn.week).id} 复习</a>` : ''}
        </div><span>用时 ${(r.measured_ms/1000).toFixed(1)} 秒${E(remaining)}</span>
        ${r.context.notice ? `<span class="reference-reason">${E(r.context.notice)}</span>` : ''}
        ${chips ? `<div class="turn-references"><span>相关知识</span>${chips}</div>` : ''}`;
      body.appendChild(meta); showReferences(turn); status('connected','已连接课程模型');
    } catch (err) {
      const box = document.createElement('div'); box.className = 'assistant-error'; box.textContent = err.message;
      const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'retry-button'; retry.textContent = '重试这次提问';
      retry.addEventListener('click',() => send(text,turn)); box.appendChild(document.createElement('br')); box.appendChild(retry); body.replaceChildren(box); status('failed','本次请求未完成');
    } finally { state.abort = null; setBusy(false); if (state.view === 'chat') $('question').focus({preventScroll:true}); }
  }
  async function copyReply(button, text) {
    try {
      await navigator.clipboard.writeText(text);
      button.innerHTML = fbIcon('Check') + '已复制';
      clearTimeout(button.restoreLabel);
      button.restoreLabel = setTimeout(() => { button.innerHTML = fbIcon('Copy') + '复制回答'; },1800);
    } catch (_) {
      const dialog = $('reply-copy-dialog'), field = dialog.querySelector('textarea');
      field.value = text;
      if (!dialog.open) dialog.showModal();
      field.focus(); field.select(); field.setSelectionRange(0,text.length);
    }
  }
  $('reply-copy-dialog').addEventListener('close', e => { e.target.querySelector('textarea').value = ''; });
  function reset() {
    if (state.busy) return;
    state.messages = []; state.turns.clear(); state.session = XG.newSession(); state.chatScroll = 0; state.refTurn = null;
    state.week = 0; state.mode = 'concept'; state.refWeek = 0; state.pending = '';
    $('reference-body').replaceChildren();
    $('chat-log').replaceChildren(); $('reference-rail').hidden = true; $('chat-workspace').classList.remove('with-references'); document.body.classList.remove('has-chat');
    status('','等待首次提问'); $('question').value = ''; drawChatSettings(); navigate('#chat'); $('question').focus({preventScroll:true});
  }
  function transcript() {
    return '# 心工学习对话\n\n范围：' + COURSE.coverage + ' · 模型版本：' + CONFIG.VERSION + '\n\n' + state.messages.map(m => `## ${m.role === 'user' ? '我' : '心工'}\n\n${m.content}${m.meta ? '\n\n记录编号：' + m.meta.log_id + '；检索卡：' + m.meta.context.cards.join('、') : ''}`).join('\n\n');
  }
  document.addEventListener('click',e => {
    const tool = e.target.closest('[data-copy-reply],[data-explain]');
    if (tool) {
      const turn = state.turns.get(tool.closest('[data-turn-id]').dataset.turnId);
      if (!turn?.reply) return;
      if (tool.hasAttribute('data-copy-reply')) return void copyReply(tool,turn.reply);
      if (state.busy || ($('question').value.trim() && !confirm('用这条追问替换尚未发送的内容？'))) return;
      state.week = turn.week; state.mode = 'concept'; drawChatSettings();
      $('question').value = `关于“${turn.question.slice(0,240)}”，请用更简单的话解释，举一个生活例子，保留关键条件和课件出处。`;
      $('question').focus(); return;
    }
    if (e.target.closest('.skip-link')) { e.preventDefault(); $('main').focus(); return; }
    const sameRoute = e.target.closest('a[href^="#"]');
    if (sameRoute && sameRoute.getAttribute('href') === location.hash) { e.preventDefault(); applyRoute(); }
    const close = e.target.closest('[data-close]'); if (close) $(close.dataset.close).close();
    const mode = e.target.closest('[data-mode]'); if (mode && !state.busy) { state.mode = mode.dataset.mode; drawChatSettings(); }
    const prompt = e.target.closest('[data-prompt]'); if (prompt) { $('question').value = prompts()[Number(prompt.dataset.prompt)]; $('question').focus(); }
    const filter = e.target.closest('[data-filter]'); if (filter) { state.filter = filter.dataset.filter; drawCollection(); }
    if (e.target.closest('#clear-library-search')) { state.filter = 'all'; state.query = ''; $('library-search').value = ''; drawCollection(); }
    const ask = e.target.closest('[data-ask-week]'); if (ask) askFromCard(Number(ask.dataset.askWeek));
    const quiz = e.target.closest('[data-quiz-week]');
    if (quiz) { const week=Number(quiz.dataset.quizWeek); Feedback.record('quizzes',week); askFromCard(week,true); }
    if (e.target.closest('#resume-learning,#resume-sidebar')) Feedback.record('resumes',state.learning.lastWeek);
    const rp = e.target.closest('[data-reader-prompt]'); if (rp) { const w = Number(rp.dataset.promptWeek); askFromCard(w,false,card(w).prompts[Number(rp.dataset.readerPrompt)]); }
    const ref = e.target.closest('[data-ref-week]'); if (ref) { const turn = ref.dataset.turnRef ? state.turns.get(ref.dataset.turnRef) : state.refTurn; if (turn) showReferences(turn,Number(ref.dataset.refWeek),!!ref.dataset.turnRef); }
    const cite = e.target.closest('[data-source-week]'); if (cite) {
      const turnEl = cite.closest('[data-turn-id]'); if (turnEl) { const t = state.turns.get(turnEl.dataset.turnId); if (t?.context) showReferences(t,Number(cite.dataset.sourceWeek)); }
      openSource(Number(cite.dataset.sourceWeek),Number(cite.dataset.sourcePage),Number(cite.dataset.sourceEnd || cite.dataset.sourcePage),cite.dataset.sourceKey);
    }
  });
  document.addEventListener('change',e => {
    const el = e.target;
    if (el.matches('[data-review-week]')) {
      const w = Number(el.dataset.reviewWeek); state.progress = state.progress.filter(x => x !== w);
      if (el.checked) { state.progress.push(w); Feedback.record('reviews',w); }
      store('progress',state.progress); drawProgress();
    }
    if (el.matches('[data-pdf-id]')) {
      const file = el.files[0]; if (!file) return;
      if (!/\.pdf$/i.test(file.name)) { toast('请选择 PDF 文件。'); return; }
      const id = el.dataset.pdfId; if (state.files[id]) URL.revokeObjectURL(state.files[id]); state.files[id] = URL.createObjectURL(file); openSource(Number(el.dataset.week),Number(el.dataset.page),Number(el.dataset.end),el.dataset.sourceKey,Number(el.dataset.shownPage));
    }
  });
  $('library-search').addEventListener('input',e => { state.query = e.target.value; drawCollection(); });
  $('library-search').addEventListener('change',e => { if (e.target.value.trim()) Feedback.record('searches'); });
  $('chat-scope').innerHTML += COURSE.cards.map(c => `<option value="${c.week}">${c.id} · ${E(short[c.week - 1])} 优先</option>`).join('');
  $('chat-scope').addEventListener('change',e => { state.week = Number(e.target.value); drawChatSettings(); });
  $('chat-form').addEventListener('submit',e => { e.preventDefault(); send($('question').value); });
  $('question').addEventListener('keydown',e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('chat-form').requestSubmit(); } });
  $('accept-consent').addEventListener('click',() => { state.consent = true; store('consent',true); $('consent-dialog').close(); const text = state.pending; state.pending = ''; send(text); });
  $('new-chat').addEventListener('click',reset);
  $('export-chat').addEventListener('click',() => state.messages.length ? XG.download(`心工-对话-${new Date().toISOString().slice(0,10)}.md`,transcript()) : toast('还没有可导出的对话。'));
  $('stop-answer').addEventListener('click',() => state.abort?.abort());
  $('close-references').addEventListener('click',() => { $('reference-rail').hidden = true; $('chat-workspace').classList.remove('with-references'); });
  $('menu-toggle').addEventListener('click',() => {
    if ($('sidebar').classList.contains('open')) closeNav();
    else { $('sidebar').classList.add('open'); $('menu-toggle').setAttribute('aria-expanded','true'); $('nav-backdrop').hidden = false; $('page-shell').inert = true; $('sidebar').querySelector('[aria-current]')?.focus(); }
  });
  $('nav-backdrop').addEventListener('click',() => { closeNav(); $('menu-toggle').focus(); });
  document.addEventListener('keydown',e => {
    if (e.key === 'Escape' && $('sidebar').classList.contains('open')) { closeNav(); $('menu-toggle').focus(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); reset(); }
    if (e.key === '/' && state.view === 'library' && !state.reader && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); $('library-search').focus(); }
    if (e.key === 'Tab' && $('sidebar').classList.contains('open')) {
      const all = [...$('sidebar').querySelectorAll('a[href],button:not([disabled])')].filter(el => !el.hidden); const a = all[0], b = all[all.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
    }
  });
  window.addEventListener('hashchange',applyRoute);
  window.addEventListener('scroll',() => { clearTimeout(positionTimer); positionTimer = setTimeout(rememberPosition,160); },{passive:true});
  window.addEventListener('beforeunload',rememberPosition);
  window.addEventListener('resize',() => { if (innerWidth > 700) closeNav(); });
  window.addEventListener('storage',e => { if (e.key === 'xingong:progress') { state.progress = cleanProgress(XG.storage.get('progress',[])); drawProgress(); drawCollection(); const review = $('review-check'); if (review) review.checked = state.progress.includes(state.reader); } });
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click',e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }));
  drawChatSettings(); drawProgress(); applyRoute();
})();
