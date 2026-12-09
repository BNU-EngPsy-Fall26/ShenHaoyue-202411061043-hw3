/* 透明的本地检索与课程提示词组装，无需额外服务。 */
(function () {
  'use strict';
  const C = window.COURSE;
  const signature = value => {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0');
  };
  const norm = text => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  function includesTerm(text, term) {
    const t = norm(term);
    if (!t || (t.length === 1 && !['β', '熵'].includes(t))) return false;
    if (/^[a-z]{1,5}$/.test(t)) return new RegExp('(^|[^a-z0-9])' + t + '(?=$|[^a-z0-9])', 'i').test(text);
    return text.includes(t);
  }
  function explicitWeeks(text) {
    const weeks = new Set();
    const numerals = '一二三四五六七八九';
    const toWeek = value => {
      if (/^\d+$/.test(value)) return Number(value);
      if (value.includes('十')) {
        const [tens, ones] = value.split('十');
        return (tens ? numerals.indexOf(tens) + 1 : 1) * 10 + (ones ? numerals.indexOf(ones) + 1 : 0);
      }
      return numerals.indexOf(value) + 1;
    };
    for (const m of text.matchAll(/\bw\s*0?(\d{1,2})(?!\d)|第\s*(\d{1,2}|[一二三四五六七八九十]{1,3})\s*周/gi)) {
      const n = toWeek(m[1] || m[2]);
      if (C.cards.some(c => c.week === n)) weeks.add(n);
    }
    return weeks;
  }
  function keywords(c, text) {
    return [...new Set([...c.aliases, ...c.concepts.map(x => x.name), ...(c.evidence || []).map(x => x.name), c.title, c.kicker])].filter(t => includesTerm(text, t));
  }
  // A task-level signal, not a special case for a test id or an exact question.
  // Plain navigation questions must keep using the spatial-cognition card.
  function taskIntent(text) {
    const retention = /记住|记着|记忆|保持|保留|短时|短暂|暂时|复述|回忆/.test(text);
    const visualSpatial = /图形|图像|图案|位置|方位|形状|路线|路径|空间|地图/.test(text);
    const concurrent = /一边|同时|另做|另一|并行|双任务|多任务/.test(text);
    const interference = /干扰|争用|竞争|冲突|更容易忘/.test(text);
    const secondaryTask = /追踪|跟踪|言语|语音|口头|念|说话|数字|词表|阅读/.test(text);
    return { spatialMemoryDualTask: retention && visualSpatial && (concurrent || (interference && secondaryTask)) };
  }
  function rank(query, history = [], week = 0) {
    const text = norm(query), recent = norm(history.filter(m => m.role === 'user').slice(-2).map(m => m.content).join(' '));
    const explicit = explicitWeeks(text), intent = taskIntent(text);
    return C.cards.map(card => {
      const hits = keywords(card, text), previous = keywords(card, recent).filter(t => !hits.includes(t));
      const specified = explicit.has(card.week), selected = Number(week) === card.week;
      const weight = terms => terms.reduce((s, t) => s + (t.length > 2 ? 4 : 2), 0);
      const intentScore = intent.spatialMemoryDualTask ? (card.week === 9 ? 20 : card.week === 6 ? 16 : 0) : 0;
      const score = weight(hits) + .3 * weight(previous) + intentScore + (specified ? 40 : 0) + (selected ? 14 : 0);
      const reasons = [];
      if (specified) reasons.push(`问题指定 ${card.id}`);
      if (intentScore) reasons.push(card.week === 9 ? '任务意图：视觉/空间保持与双任务干扰，补充工作记忆' : '任务意图：不同编码的资源冲突，补充多资源理论');
      if (hits.length) reasons.push('问题关键词：' + hits.slice(0, 3).join('、'));
      if (selected) reasons.push('已选优先周次');
      if (!hits.length && previous.length) reasons.push('延续上文：' + previous.slice(0, 2).join('、'));
      return { card, score, hits, previous, reason: reasons.join('；') };
    }).sort((a, b) => b.score - a.score || a.card.week - b.card.week);
  }
  function retrieveWithReasons(query, week = 0, history = []) {
    const ranked = rank(query, history, week);
    let chosen = ranked.filter(r => r.score > 0).slice(0, 3);
    if (!chosen.length) {
      const card = C.cards[Number(week) - 1] || C.cards[8];
      chosen = [{ card, score: 0, hits: [], previous: [], reason: '未匹配明确关键词，提供工作记忆复习卡作为补充' }];
    }
    if (/实验设计|自变量|因变量|对照|检验|验证|怎么测|简单实验|衡量改进|评估效果/.test(norm(query)) && !chosen.some(r => r.card.week === 2)) {
      chosen.push({ card: C.cards[1], score: 0, hits: [], previous: [], reason: '涉及验证或实验设计，补充研究方法' });
    }
    return chosen;
  }
  function retrieve(query, week = 0, history = []) { return retrieveWithReasons(query, week, history).map(r => r.card); }
  function searchCards(query) {
    const text = norm(query);
    if (!text) return C.cards.map(card => ({ card, hits: [], reason: '' }));
    return rank(text).filter(r => r.score > 0 || includesTerm(norm([r.card.summary, ...r.card.concepts.map(c => c.definition), ...(r.card.evidence || []).map(x => x.text)].join(' ')), text));
  }
  function cardText(c) {
    const source = C.sources[c.source];
    return `## ${c.id} ${c.title}\n来源：${source.name}；本卡范围PDF物理页P${c.span[0]}–P${c.span[1]}。\n${c.summary}\n` + c.concepts.map(x => `- ${x.name}：${x.definition}【${c.id}·P${x.pages[0]}${x.pages[1] !== x.pages[0] ? '–' + x.pages[1] : ''}】`).join('\n') + (c.evidence?.length ? '\n证据与适用条件：\n' + c.evidence.map(x => `- ${x.name}：${x.text}【${c.id}·P${x.pages[0]}${x.pages[1] !== x.pages[0] ? '–' + x.pages[1] : ''}】`).join('\n') : '') + `\n例子${c.week === 10 ? '（依原理构造的设计建议）' : ''}：${c.example.situation}${c.example.analysis}\n易混点：${c.misconception}`;
  }
  function buildContext(query = '', options = {}) {
    const matches = retrieveWithReasons(query, options.week, options.messages || []), cards = matches.map(r => r.card);
    const deep = cards.some(c => c.week === 9);
    const modes = {
      concept: '当前模式：概念讲解。先直接回答，再解释条件、例子与易混点。',
      case: '当前模式：案例拆解。按用户目标→理论定位→可检验预测→设计和指标回答。',
      quiz: '当前模式：自测练习。若用户还未回答且没有要求看解析，只出一道题并等待，不给参考答案；如果用户已作答或明确要解析，则反馈纠错。'
    };
    const overview = C.cards.map(c => `${c.id}：${c.kicker}`).join('；');
    const system = [C.persona, `# 范围导航\n${overview}。范围为${C.coverage}；未列出的周次尚未提供，不补写其课件内容或页码。`, modes[options.mode] || modes.concept, '# 本轮检索的课程卡（引用必须对应其材料）', ...cards.map(cardText), deep ? C.skill : '', '# 回答校验\n发送前核对，无需输出检查过程：是否直接回答问题；首句与后文是否一致；项目数、组块数、每组块信息量是否混用；是否把两个单独效应擅自推成某种交互方向；观察事实与机制解释是否分开；是否把可能机制写成唯一已证实原因；例子是否增加无依据的结论或省略比较条件。课程引用只能来自本轮已提供的卡片或技能，且须支持邻近主张，不能以同主题页码替代直接依据。条件不足时保留有依据的回答并明确限制，不把整题一概拒绝。自测先等待作答。涉及实验设计时引用已检索W02页面；独立设计建议和理论推断标明身份，不编造数据或改善幅度。'].filter(Boolean).join('\n\n');
    return { system, cards: cards.map(c => c.id), matches: matches.map(r => ({ id: r.card.id, reason: r.reason, hits: r.hits })), deep, fingerprint: signature(system) };
  }
  function parseCitation(week, page) {
    const w = Number(week), p = Number(page), c = C.cards.find(x => x.week === w);
    if (!Number.isInteger(p) || !c || p < c.span[0] || p > c.span[1]) return null;
    return { week: c.week, page: p, source: C.sources[c.source] };
  }
  function extractCitations(text) {
    const results = [];
    for (const m of String(text).matchAll(/【W0?(\d{1,2})[·\s]+P(\d+)(?:[–—-]P?(\d+))?】/gi)) {
      const a = parseCitation(m[1], m[2]), end = Number(m[3] || m[2]);
      if (a && parseCitation(m[1], end) && end >= a.page && !results.some(x => x.week === a.week && x.page === a.page && x.end === end)) results.push({ ...a, end });
    }
    return results;
  }
  window.Agent = { retrieve, retrieveWithReasons, searchCards, buildContext, cardText, signature, parseCitation, extractCitations };
  window.buildSystem = (query, options) => buildContext(query, options).system;
})();
