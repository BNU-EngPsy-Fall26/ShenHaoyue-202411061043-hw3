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
  const norm = text => String(text || '').normalize('NFKC').toLowerCase()
    .replace(/d\s*['’‘′]/g,'d′').replace(/(\d)\s*\+\s*\/?\s*-\s*(\d)/g,'$1±$2')
    .replace(/\s*±\s*/g,'±').replace(/\s+/g, ' ').trim();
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
    for (const m of text.matchAll(/\bw\s*(\d{1,3})(?![a-z\d])|第\s*(\d{1,3}|[一二三四五六七八九十]{1,3})\s*周/gi)) weeks.add(toWeek(m[1] || m[2]));
    return weeks;
  }
  const available = week => C.cards.some(c => c.week === week);
  const onlyMissing = weeks => weeks.size > 0 && ![...weeks].some(available);
  const synonyms = {
    1: ['按错','误操作','防误触','按钮亮灯','操作提示','自然映射','操作线索','操作失误','可发现性'],
    2: ['对照组','比较两版','对比两版','如何测量','怎么验证','评价指标','衡量效果','因果关系','速度与准确'],
    3: ['信号侦测','误判率','辨别力','分辨能力','判断标准','报告标准','漏检率','误报率','噪声'],
    4: ['虚警','误报','假警报','不再理会','漏掉罕见目标','警觉下降','精确率','召回率'],
    5: ['注意分配','分配注意','视而不见','没看见变化','没注意到','注意力','注意力分散','吸引注意','看漏','眼动热图'],
    6: ['找目标','找东西','找按钮','视觉查找','找得快','颜色突出','特征搜索','反应冲突','干扰效应','多重资源理论'],
    7: ['看板','仪表盘','数据可视化','展示数据','折线图','柱状图','扇形图','对比数值','图形编码','刺激与反应的相容性','刺激反应相容性','显示相容性'],
    8: ['朝向','车头向上','上北下南','方向感','认路','迷路','转弯方向','情境意识','换乘','指路牌','指示牌','走错方向'],
    9: ['记住','记着','记不住','记不清','回忆','数字广度','即时广度','背数字','背单词','认知负荷','间隔练习','情景缓冲器','外部化'],
    10: ['脑力负担','操作负担','工作量','分心成本','同时做两件事','切回原任务','恢复原任务','双任务','多线操作','任务负荷']
  };
  function keywords(c, text) {
    return [...new Set([...c.aliases, ...(synonyms[c.week] || []), ...c.concepts.map(x => x.name), ...(c.evidence || []).map(x => x.name), c.title, c.kicker])].filter(t => includesTerm(text, t));
  }
  // A task-level signal, not a special case for a test id or an exact question.
  // Plain navigation questions must keep using the spatial-cognition card.
  function taskIntent(text) {
    const signals = new Map();
    function add(week, score, reason) {
      if ((signals.get(week)?.score || 0) < score) signals.set(week, { score, reason });
    }
    const retention = /记住|记着|记忆|保持|保留|短时|短暂|暂时|复述|回忆/.test(text);
    const visualSpatial = /图形|图像|图案|位置|方位|形状|路线|路径|空间|地图/.test(text);
    const concurrent = /一边|同时|另做|另一|并行|双任务|多任务/.test(text);
    const interference = /干扰|争用|竞争|冲突|更容易忘/.test(text);
    const secondaryTask = /追踪|跟踪|言语|语音|口头|念|说话|数字|词表|阅读/.test(text);
    if (retention && visualSpatial && (concurrent || (interference && secondaryTask))) {
      add(9, 20, '视觉或空间保持与双任务干扰');
      add(6, 16, '不同编码的资源冲突');
    }
    const missed = /没(有)?(能)?(注意|发现|察觉|觉察|看出|看到|看见|留意|发觉)|未(能)?(注意|发现|察觉|觉察|看出)|没看出来|忽略|漏掉|没意识到|看漏|察觉不到|没反应过来/.test(text);
    if (missed && /变化|改变|变了|变动|换了|更新|不同|差异|屏幕|画面|盯着|眼前|注视/.test(text)) add(5, 16, '视觉注意与变化觉察');
    const options = /菜单|选项|列表|按钮太多|条目太多/.test(text);
    if (options) {
      add(6, 8, '可见选项的视觉搜索');
      if (/\d+|[几多十百]|组织|分类|分组|分层|记忆|上限/.test(text)) add(9, 5, '选项组织与记忆负担');
    }
    if (/售票|购票|买票|取票|自助机|点餐机|自助终端/.test(text) && /设计|界面|操作|选项|不清|难用|改进|改版|按钮|提示|优化|看不懂/.test(text)) {
      add(1, 12, '自助界面的操作线索与反馈');
      add(6, 10, '界面选项与目标查找');
      add(7, 8, '信息呈现与显示设计');
    }
    if (/按钮|开关|按键|电梯/.test(text) && /亮灯|变亮|亮起|按下|反应|错按|按错|误触|哪一个|对应/.test(text)) add(1, 10, '控件映射与反馈');
    if (/挑出|找出|找到|寻找|找[红绿蓝黄]|分辨/.test(text) && /一堆|一排|一群|圆圈|颜色|图标|图形|目标/.test(text)) add(6, 10, '视觉目标与特征搜索');
    if (/心算|推理|语法|边记|倒背|保持数字|一串数字/.test(text) && /数字|边记|复述|记住|记着|回忆/.test(text)) add(9, 10, '短时保持与同时加工');
    if (/被打断|中断|打断|切换|切回/.test(text) && /继续|任务|恢复|重来|接着|原来|刚才|时间/.test(text)) add(10, 12, '打断后恢复任务');
    return signals;
  }
  const methodQuestion = text => /实验设计|自变量|因变量|对照|检验|验证|怎么测|简单实验|衡量改进|评估效果|如何评估/.test(text);
  function rank(text, week = 0, prior = []) {
    const explicit = explicitWeeks(text), signals = taskIntent(text);
    if (onlyMissing(explicit)) return [];
    return C.cards.map(card => {
      const hits = keywords(card, text), signal = signals.get(card.week);
      const specified = explicit.has(card.week), selected = Number(week) === card.week;
      const weight = terms => terms.reduce((s, t) => s + (t.length > 2 ? 4 : 2), 0);
      const previous = prior.indexOf(card.id);
      const score = Math.min(24, weight(hits) + (signal?.score || 0)) + (specified ? 80 : 0) + (selected ? 32 : 0) + (previous < 0 ? 0 : 1.5 - previous * .25);
      const reasons = [];
      if (specified) reasons.push(`问题指定 ${card.id}`);
      if (signal) reasons.push('任务意图：' + signal.reason);
      if (hits.length) reasons.push('问题关键词：' + hits.slice(0, 3).join('、'));
      if (selected) reasons.push('已选优先周次');
      if (previous >= 0) reasons.push('延续上文：' + card.kicker);
      return { card, score, hits, reason: reasons.join('；') };
    }).sort((a, b) => b.score - a.score || a.card.week - b.card.week);
  }
  function previousCards(history) {
    // Use our own retrieval metadata, never treat arbitrary assistant text as evidence.
    const last = history[history.length - 1];
    if (last?.role === 'assistant' && Array.isArray(last.meta?.context?.cards)) return last.meta.context.cards.slice(0, 4);
    for (const m of history.filter(m => m.role === 'user').slice(-2).reverse()) {
      const text = norm(m.content);
      if (onlyMissing(explicitWeeks(text))) break;
      const ids = rank(text).filter(r => r.score > 0).slice(0, 3).map(r => r.card.id);
      if (ids.length) return ids;
    }
    return [];
  }
  function retrieveWithReasons(query, week = 0, history = []) {
    const text = norm(query), weeks = explicitWeeks(text);
    if (onlyMissing(weeks)) return [];
    const followUp = !weeks.size && (/举.{0,4}例|例子|继续|再讲|再说|具体点|通俗|简单点|那[么它这要能有怎呢如果]|上面|刚才|上一|前面|这个|这种|它的|两者|前者|后者|我选|答对|为什么[？?]?$|怎么理解|怎么办|再来一|说详细|详细说|展开|如何改|怎么改|如何应用|怎么用|有什么区别|^[abcd]$/.test(text) || methodQuestion(text));
    const chosen = rank(text, week, followUp ? previousCards(history) : []).filter(r => r.score > 0).slice(0, 3);
    if (methodQuestion(text) && !chosen.some(r => r.card.week === 2)) {
      chosen.push({ card: C.cards[1], score: 0, hits: [], previous: [], reason: '涉及验证或实验设计，补充研究方法' });
    }
    return chosen;
  }
  function retrieve(query, week = 0, history = []) { return retrieveWithReasons(query, week, history).map(r => r.card); }
  // Alternate names used in the course; keep page-level search separate from model retrieval.
  const conceptTerms = {
    '四种结果':['虚报','漏报','击中','正确拒绝'],
    '四类注意与眼动':['选择性注意','注意力','分配注意','持续注意','集中注意'],
    '多资源理论 MRT':['多重资源理论','多重资源','多资源理论'],
    '相容性与PPR/PMP':['显示相容性','刺激与反应的相容性','刺激反应相容性','运动方向','操作预期'],
    '七与四的条件':['7±2','4±1','记忆容量','即时广度','米勒','米勒定律','科万'],
    '四成分模型':['多成分模型','情景缓冲器','语音环路','中央执行系统']
  };
  function searchCards(query) {
    const text = norm(query);
    if (!text) return C.cards.map(card => ({ card, hits: [], reason: '' }));
    return rank(text).map(row=>{
      const c=row.card;
      const entries=[...c.concepts,...(c.evidence||[])];
      const hits=[...new Set([text,...row.hits.map(norm)])];
      const matches=entries.map((entry,i)=>{
        const name=norm(entry.name),body=norm(entry.definition||entry.text);
        const terms=conceptTerms[entry.name]||[];
        const order=name===text?7:terms.some(t=>includesTerm(text,t))?6:includesTerm(name,text)?5:
          includesTerm(body,text)?4:hits.some(t=>includesTerm(name,t))?3:hits.some(t=>includesTerm(body,t))?1:0;
        return {entry,i,order};
      }).filter(x=>x.order).sort((a,b)=>b.order-a.order);
      const best=matches[0];
      const matched=row.score>0 || best || [c.title,c.kicker,c.summary].some(field=>includesTerm(norm(field),text));
      return {...row,matched,concept:best&&best.i<c.concepts.length ? best.i+1 : 0,
        matches:matches.map(m=>m.entry.name),relevance:row.score+(best?.order||0)*2};
    }).filter(r=>r.matched).sort((a,b)=>b.relevance-a.relevance);
  }
  function cardText(c) {
    const source = C.sources[c.source];
    return `## ${c.id} ${c.title}\n来源：${source.name}；本卡范围PDF物理页P${c.span[0]}–P${c.span[1]}。\n${c.summary}\n` + c.concepts.map(x => `- ${x.name}：${x.definition}【${c.id}·P${x.pages[0]}${x.pages[1] !== x.pages[0] ? '–' + x.pages[1] : ''}】`).join('\n') + (c.evidence?.length ? '\n证据与适用条件：\n' + c.evidence.map(x => `- ${x.name}：${x.text}【${c.id}·P${x.pages[0]}${x.pages[1] !== x.pages[0] ? '–' + x.pages[1] : ''}】`).join('\n') : '') + `\n例子${c.week === 10 ? '（依原理构造的设计建议）' : ''}：${c.example.situation}${c.example.analysis}\n易混点：${c.misconception}`;
  }
  function buildContext(query = '', options = {}) {
    const matches = retrieveWithReasons(query, options.week, options.messages || []), cards = matches.map(r => r.card);
    const deep = cards.some(c => c.week === 9);
    const modes = {
      concept: '当前模式：概念讲解。先用一句日常用语回答，再举一个熟悉的例子；术语首次出现时随即解释，保留必要条件和准确出处。',
      case: '当前模式：案例拆解。按用户目标→理论定位→可检验预测→设计和指标回答。',
      quiz: '当前模式：自测练习。若用户还未回答且没有要求看解析，只出一道题并等待，不给参考答案；如果用户已作答或明确要解析，则反馈纠错。'
    };
    const overview = C.cards.map(c => `${c.id}：${c.kicker}`).join('；');
    const missing = [...explicitWeeks(norm(query))].filter(w => !available(w)).map(w => `W${String(w).padStart(2,'0')}`);
    const notice = missing.length ? `${missing.join('、')} 未收录，课件范围为 ${C.coverage}。` : !cards.length ? '未匹配到课程卡。可补充概念名或周次。' : '';
    const grounding = cards.length ? '# 本轮检索的课程卡（引用必须对应其材料）' : '本轮没有可引用的课程卡。不能给出课件页码；对缺失周次明确说明，问题不明确时先澄清。仍可纠正错误前提或给出标明为一般知识的解释。';
    const system = [C.persona, `# 范围导航\n${overview}。范围为${C.coverage}；未列出的周次尚未提供，不补写其课件内容或页码。`, modes[options.mode] || modes.concept, notice, grounding, ...cards.map(cardText), deep ? C.skill : '', '# 回答校验\n发送前核对，无需输出检查过程：是否直接回答问题；首句与后文是否一致；项目数、组块数、每组块信息量是否混用；是否把两个单独效应擅自推成某种交互方向；观察事实与机制解释是否分开；是否把可能机制写成唯一已证实原因；例子是否增加无依据的结论或省略比较条件。课程引用只能来自本轮已提供的卡片或技能，且须支持邻近主张，不能以同主题页码替代直接依据。条件不足时保留有依据的回答并明确限制，不把整题一概拒绝。自测先等待作答。涉及实验设计时仅在已检索W02且有对应依据时引用；独立设计建议和理论推断标明身份，不编造数据或改善幅度。'].filter(Boolean).join('\n\n');
    return { system, notice, cards: cards.map(c => c.id), matches: matches.map(r => ({ id: r.card.id, reason: r.reason, hits: r.hits })), deep, fingerprint: signature(system) };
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
