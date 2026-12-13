/* 问卷定义与计分。只将完整、同版本的作答加入汇总，导入后重新计分。 */
(function () {
  'use strict';
  const schema = 'xingong.feedback.v2', revision = COURSE.revision;
  const people = ['P01','P02','P03','P04','P05'];
  const devices = ['手机','电脑','平板','其他'];
  const statuses = ['独立完成','求助后完成','未完成'];
  const levels = ['非常不同意','不同意','中立','同意','非常同意'];
  const items = [
    '我愿意经常使用「心工」。',
    '我觉得「心工」比实际需要的复杂得多。',
    '我觉得「心工」很容易使用。',
    '我觉得需要技术人员的帮助才能使用「心工」。',
    '我觉得「心工」的各项功能衔接得很好。',
    '我觉得「心工」有太多前后不一致的地方。',
    '我认为大多数人都能很快学会使用「心工」。',
    '我觉得用「心工」操作起来很繁琐。',
    '我对自己使用「心工」很有信心。',
    '开始使用「心工」之前，我得先学会很多东西。'
  ];
  const tasks = [
    {id:'A',title:'知识查找与来源核验',icon:'BookOpen',route:'#library',action:'去知识库',
      outcome:'你找到的区别或要点、引用周次和页码',
      variants:[
        ['7±2 和 4±1','7±2 和 4±1 分别适用于什么条件？','工作记忆'],
        ['虚报和漏报','信号检测论中的虚报与漏报有什么不同？','四种结果'],
        ['选择性注意','什么是选择性注意？请用一个例子说明。','四类注意'],
        ['刺激与反应的相容性','从显示相容性看，界面的运动方向为什么要符合人的操作预期？','相容性与PPR'],
        ['多资源理论','多资源理论如何解释两个任务之间的干扰？','多资源']
      ].map(([title,topic,keyword])=>({title,text:`在知识库里找答案：${topic}打开一条相关引用，记下周次和页码。有课件可对照原文，没有也可以完成。`,
        hint:`试着搜索“${keyword}”，进入相关知识卡，点击概念下面的“课件依据”页码。`}))},
    {id:'B',title:'AI 对话与实际应用',icon:'MessagesSquare',route:'#chat',action:'去对话学习',
      outcome:'你追问后选中的一条改法和一个评估指标',
      hint:'可以复制题目发给心工。等回答后，再问：“用什么指标对比改动前后的效果？”',
      variants:[
        ['食堂点餐机','食堂点餐机有 12 个菜单选项，怎样让人更快找到想吃的菜？'],
        ['学习时的手机通知','学习时频繁收到手机通知，怎样减少打断，同时不错过重要消息？'],
        ['地铁换乘指引','乘客经常在地铁换乘通道走错方向，怎样改进指示牌？'],
        ['购物网站的分类','购物网站的分类层级很多，怎样让用户更快找到目标商品？'],
        ['在线学习平台','网课页面同时显示视频、课件、聊天和测验，怎样减轻学习者的认知负荷？']
      ].map(([title,question])=>({title,question,text:`向心工提问：“${question}”看完回答后，围绕改法的效果再追问一次。记下一条改法和一个可测量的指标。`}))},
    {id:'C',title:'自测与学习进度',icon:'ListChecks',
      outcome:'恢复到的概念、复习标记是否保留，以及你看到的自测反馈',
      hint:'从卡片的“来一道自测题”进入对话，发送题目请求并作答。回到知识卡勾选复习，读到某个概念后，回知识库点“继续上次阅读”。',
      variants:[9,3,5,7,10].map(week=>{
        const id='W'+String(week).padStart(2,'0');
        return {week,title:`${id} 自测与续读`,route:'#library/'+id.toLowerCase(),action:`打开第 ${week} 周`,
          text:`从第 ${week} 周知识卡发起自测，回答一道题并查看反馈。回到这张卡，确认已标记复习。读到一个概念，记住位置，返回知识库，再继续上次阅读。看看位置和标记是否保留。`};
      })}
  ];
  const counters={starts:'开始操作',switches:'页面切换',searches:'搜索',questions:'提问请求',citations:'查看引用',quizzes:'发起自测',reviews:'勾选复习',resumes:'继续阅读',hints:'查看提示'};
  const keys=Object.keys(counters);
  const validId=id=>typeof id==='string' && (people.includes(id) || /^R[0-9A-F]{8}$/.test(id));
  const validCode=code=>typeof code==='string' && /^[1-5]{3}$/.test(code);
  const randomId=()=>'R'+crypto.getRandomValues(new Uint32Array(1))[0].toString(16).toUpperCase().padStart(8,'0');
  const randomCode=()=>tasks.map(t=>1+Math.floor(Math.random()*t.variants.length)).join('');
  // Shuffle each column independently; each invitation carries only its own three digits.
  function schedule() {
    const columns=tasks.map(t=>{
      const values=t.variants.map((_,i)=>i+1);
      for(let i=values.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1));
        [values[i],values[j]]=[values[j],values[i]];
      }
      return values;
    });
    return Object.fromEntries(people.map((id,i)=>[id,columns.map(c=>c[i]).join('')]));
  }
  function validSchedule(plan) {
    return people.every(id=>validCode(plan?.[id])) && tasks.every((_,i)=>new Set(people.map(id=>plan[id][i])).size===people.length);
  }
  const codeOf=data=>data.tasks.map(t=>t.variant.slice(1)).join('');
  function taskFor(variant) {
    const category=tasks.find(t=>t.id===variant[0]);
    return {...category,...category.variants[Number(variant[1])-1],variant};
  }
  function empty(participant,code=randomCode()) {
    return {schema, revision, participant, consent:false, device:'',
      tasks:tasks.map((t,i) => ({category:t.id,variant:t.id+code[i],status:'',seconds:null,outcome:'',
        measured:null,events:Object.fromEntries(keys.map(k=>[k,0]))})),
      sus:items.map(() => null), trust:null, trustWhy:'', problem:''};
  }
  const rating = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
  const text = v => typeof v === 'string' && v.length <= 600 && v.trim().length > 0;
  const sameLength = (list, ref) => Array.isArray(list) && list.length === ref.length;
  // Validate drafts too, but allow blanks while editing. Only return whitelisted fields.
  function parse(data, draft = false) {
    if (data?.schema !== schema || data.revision !== revision || !validId(data.participant) ||
        data.consent !== true || !devices.includes(data.device) || !sameLength(data.tasks,tasks) || !sameLength(data.sus,items)) return null;
    const answer = v => text(v) || (draft && typeof v === 'string' && v.length <= 600);
    const score = (n,max) => rating(n,max) || (draft && n === null);
    for (const [i,t] of data.tasks.entries()) {
      if (t?.category!==tasks[i].id || typeof t.variant!=='string' || !/^[ABC][1-5]$/.test(t.variant) || t.variant[0]!==t.category ||
          !keys.every(k=>Number.isInteger(t.events?.[k]) && t.events[k]>=0 && t.events[k]<=99999) ||
          !(t.measured===null || rating(t.measured,86400)) || (!draft && t.status!=='未完成' && !t.events.starts) ||
          !(statuses.includes(t.status) || (draft && t.status === '')) || !answer(t.outcome) ||
          !(t.seconds === null || rating(t.seconds,86400) || (draft && typeof t.seconds === 'string' && t.seconds.length <= 10))) return null;
    }
    if (!Array.from(data.sus).every(n=>score(n,5)) || !score(data.trust,7) || !answer(data.trustWhy) || !answer(data.problem)) return null;
    return {schema,revision,participant:data.participant,consent:true,device:data.device,
      tasks:data.tasks.map(({category,variant,status,seconds,outcome,measured,events})=>({category,variant,status,seconds,outcome,measured,
        events:Object.fromEntries(keys.map(k=>[k,events[k]]))})),
      sus:[...data.sus],trust:data.trust,trustWhy:data.trustWhy,problem:data.problem};
  }
  function sus(values) {
    if (!sameLength(values,items) || !Array.from(values).every(n=>rating(n,5))) return null;
    return values.reduce((sum,n,i)=>sum + (i%2 ? 5-n : n-1),0) * 2.5;
  }
  function summarize(rows) {
    const n = rows.length;
    const mean = f => n ? Number((rows.reduce((sum,r)=>sum+f(r),0) / n).toFixed(2)) : null;
    return {n, sus:mean(r=>sus(r.sus)), trust:mean(r=>r.trust),
      completed:rows.filter(r=>r.tasks.every(t=>t.status !== '未完成')).length,
      coverage:new Set(rows.flatMap(r=>r.tasks.map(t=>t.variant))).size,
      tasks:tasks.map(({title},i)=>{
        const counts=statuses.map(s=>rows.filter(r=>r.tasks[i].status===s).length);
        const times=rows.map(r=>r.tasks[i].seconds).filter(Number.isInteger).sort((a,b)=>a-b);
        const k=times.length;
        const variants=[...new Set(rows.map(r=>r.tasks[i].variant))].sort();
        const events=Object.fromEntries(keys.map(key=>[key,rows.reduce((sum,r)=>sum+r.tasks[i].events[key],0)]));
        return {title,counts,variants,events,timed:k,median:k?(times[(k-1)>>1]+times[k>>1])/2:null};
      })};
  }
  function csv(rows) {
    const values = [['编号','版本','同意参与','设备',...tasks.flatMap((_,i)=>['类别','题号','题目','自报情况','确认秒数','结果或困难','自动秒数',...Object.values(counters)].map(label=>`任务${i+1}${label}`)),
      ...items.map((_,i)=>`SUS${i+1}`),'SUS总分','信任评分','信任原因','问题与改进建议']];
    for (const r of rows) values.push([r.participant,r.revision,'是',r.device,...r.tasks.flatMap(t=>[t.category,t.variant,taskFor(t.variant).title,t.status,t.seconds,t.outcome,t.measured,...keys.map(k=>t.events[k])]),...r.sus,sus(r.sus),r.trust,r.trustWhy,r.problem]);
    const cell = value => {
      const s = String(value ?? '');
      const safe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(s) ? "'" + s : s;
      return '"'+safe.replace(/"/g,'""')+'"';
    };
    return '\uFEFF' + values.map(row=>row.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function report(rows) {
    const s = summarize(rows);
    const lines = ['# 心工 · 可用性反馈汇总（待核对）','',`程序版本：${revision}。按编号去重后有 ${s.n} 份完整问卷，其中自报完成三项任务（含求助）${s.completed} 份。请另行核实是否来自不同的真实参与者。`,
      '',`平均 SUS：${s.sus ?? '未计分'} / 100；平均信任评分：${s.trust ?? '未计分'} / 7。SUS 不是正确率，信任也不代表答案准确。`,
      '', '| 任务 | 独立完成 | 求助后完成 | 未完成 | 用时中位数（秒） | 有用时记录 |','|---|---:|---:|---:|---:|---:|',
      ...s.tasks.map(t=>`| ${t.title} | ${t.counts.join(' | ')} | ${t.median ?? '未记录'} | ${t.timed} |`),
      '',`回收题目覆盖 ${s.coverage} / 15（按分配题号去重，不等于完成数）。用时取参与者确认值，缺失不记零。SUS 奇数题减 1，偶数题用 5 减原分，合计乘 2.5。`,
      '', '## 操作次数（不代表任务成功）','',
      `| 类别 | 回收题号 | ${Object.values(counters).join(' | ')} |`, `|---|---|${keys.map(()=>'---:|').join('')}`,
      ...s.tasks.map(t=>`| ${t.title} | ${t.variants.join('、')} | ${keys.map(k=>t.events[k]).join(' | ')} |`),
      '', '## 问题与改进', ''];
    for (const t of s.tasks) if (t.counts[1]+t.counts[2]) lines.push(`- ${t.title}：${t.counts[1]} 份报告需要求助后完成，${t.counts[2]} 份报告未完成。`);
    lines.push('', '待作者核对：根据原始反馈归类问题，写明出现人数、影响、改进方案与验证方式。请勿公开可识别个人的原话。','');
    return lines.join('\n');
  }
  window.FeedbackData = {people,devices,statuses,levels,items,tasks,counters,validId,validCode,randomId,randomCode,
    schedule,validSchedule,codeOf,taskFor,empty,parse,sus,summarize,csv,report};
})();
