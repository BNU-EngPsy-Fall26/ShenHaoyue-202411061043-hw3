/* Same-document task flow. Only survey fields are persisted, never chat or PDFs. */
(function () {
  'use strict';
  const D=FeedbackData, cloud=FeedbackCloud, E=XG.esc, icon=fbIcon;
  const $=id=>document.getElementById(id), root=$('fb-content'), guide=$('fb-guide');
  const prefix=`feedback:${CONFIG.PROJECT}:${COURSE.revision}:`, volatile=new Map();
  const draftKey=(id,code)=>'response:'+id+':'+code;
  const current=()=>state.data.tasks[state.stage-1];
  const assigned=()=>D.taskFor(current().variant);
  const assignment=()=>D.codeOf(state.data);
  const path=()=>`#feedback/${selected()}/${assignment()}`;
  let toast, state, timer, activeView, pendingUpload=false, lastPage='';
  $('fb-nav-icon').innerHTML=icon('MessageSquareText');

  function read(key) { return volatile.has(key) ? volatile.get(key) : XG.storage.get(prefix+key,null); }
  function warn() {
    $('fb-warning').hidden=!volatile.size;
    $('fb-warning').textContent='浏览器无法保存部分记录。关闭或刷新前，请下载或复制结果。';
  }
  function save(key,value) {
    const ok=XG.storage.set(prefix+key,value);
    if (ok) volatile.delete(key); else volatile.set(key,value);
    warn();
    return ok;
  }
  function clear(key) {
    try { localStorage.removeItem('xingong:'+prefix+key); }
    catch (_) { toast('浏览器未允许删除，请在浏览器设置中检查网站数据。'); return false; }
    volatile.delete(key); warn(); return true;
  }
  async function copy(value,message) {
    try { await navigator.clipboard.writeText(value); toast(message); }
    catch (_) {
      const box=$('fb-copy'), area=box.querySelector('textarea');
      area.value=value; box.showModal(); area.select();
      box.addEventListener('close',()=>{area.value='';},{once:true});
    }
  }
  const selected=()=>state?.data.participant || '';
  function restore(id,code) {
    if (!D.validId(id) || !D.validCode(code)) return null;
    const v=read(draftKey(id,code)), data=D.parse(v?.data,true);
    if (!data || data.participant!==id || D.codeOf(data)!==code || !Number.isInteger(v.stage) || v.stage<0 || v.stage>5) return null;
    const stage=v.stage===5 && !D.parse(data) ? 4 : v.stage;
    return {data,stage,started:stage>0 && stage<4 && Number.isSafeInteger(v.started) ? v.started : 0,
      sent:stage===5 && v.sent===true};
  }
  function choose(id,code) {
    state=restore(id,code) || {data:D.empty(id,code),stage:0,started:0,sent:false};
    try { sessionStorage.setItem(prefix+'active',JSON.stringify({id,code})); } catch (_) { /* current tab only */ }
  }
  function saveState() {
    return `${selected()} · ${volatile.has(draftKey(selected(),assignment()))?'仅在当前页面':'已存本机'}`;
  }
  function store() {
    if (selected() && state.data.consent && state.data.device) save(draftKey(selected(),assignment()),state);
  }
  function transition(stage) {
    state.stage=stage; store(); draw();
  }
  function checked(value) { return value ? ' checked' : ''; }
  function options(name,choices,value,icons=[]) {
    return `<div class="fb-options">${choices.map((choice,i)=>`<label><input type="radio" name="${name}" value="${choice}" required${checked(choice===value)}><span>${icons[i]?icon(icons[i]):''}${choice==='未完成'?'无法完成':choice}</span></label>`).join('')}</div>`;
  }
  function start() {
    const data=state.data, code=data.participant;
    return `<header class="fb-heading"><h1>心工可用性测试</h1><span>${icon('ClipboardList')} 3 项任务 · 1 份问卷</span></header>
      <div class="fb-outline">${D.tasks.map((t,i)=>`<div>${icon(t.icon)}<span><small>任务 0${i+1}</small>${t.title}</span></div>`).join('')}</div>
      <form id="fb-start" class="fb-section">
        <div class="fb-code"><strong>${code}</strong><span>${D.people.includes(code)?'专属邀请':'匿名参加'} · 每类随机 1 题</span></div>
        <fieldset><legend>你正在使用什么设备？</legend>${options('device',D.devices,data.device,['Smartphone','Laptop','Tablet','Monitor'])}</fieldset>
        <div class="fb-privacy">${icon('ShieldCheck')}<div><strong>参与自愿，可以随时退出</strong>
          <p>测试的是网站，不是你的知识。答卷保存在此浏览器，用于课程作业和匿名问题总结。任务期间记录用时和操作次数，不记录搜索词和对话内容。</p>
          <p>课程服务器会另行记录学习对话。请勿输入姓名、学号、联系方式或密钥。${cloud.ticket(code,assignment())?`主动提交后，答卷会发送至邀请人的收件箱（${E(cloud.host)}）。`:'完成后请将结果私发给邀请人。'}</p></div></div>
        <label class="fb-consent"><input type="checkbox" name="consent" required${checked(data.consent)}>我已了解数据用途，自愿参加本次测试。</label>
        <div class="fb-actions"><button class="primary" id="fb-begin">开始体验 ${icon('ArrowRight')}</button><a href="#chat" class="fb-plain">暂不参加</a></div>
      </form>`;
  }
  function progress() {
    const done=state.stage===5;
    return `<header class="fb-heading"><h1>${done?'反馈已填写':state.stage===4?'使用后的感受':'体验任务'}</h1>
      <span id="fb-save-state">${icon('Save')} ${saveState()}</span></header>
      <ol class="fb-steps" aria-label="填写进度">${['任务一','任务二','任务三','评分','完成'].map((s,i)=>`<li ${state.stage===i+1?'aria-current="step"':state.stage>i+1?'class="done"':''}>${state.stage>i+1?icon('Check'):''}${s}</li>`).join('')}</ol>`;
  }
  function note(name,label,value,placeholder) {
    return `<label class="fb-field">${label}<textarea rows="2" name="${name}" placeholder="${placeholder}" maxlength="600" required>${E(value)}</textarea></label>`;
  }
  const hintButton=()=>`<button class="fb-plain" type="button" data-hint aria-expanded="false" aria-controls="fb-hint">${icon('BookOpen')}需要提示</button>`;
  const hintText=t=>`<div id="fb-hint" hidden>${t.hint}</div>`;
  const copyQuestion=()=>`<button class="fb-plain" type="button" data-copy-question>${icon('Copy')}复制问题</button>`;
  const back=()=>`<button class="fb-plain" type="button" id="fb-prev">${icon('ArrowLeft')}上一步</button>`;
  function task() {
    const i=state.stage-1, t=assigned(), row=current();
    return `<section class="fb-task"><h2>${icon(t.icon)}${t.variant} · ${t.title}</h2><p>${t.text}</p>
      <div class="fb-actions"><button class="primary" id="fb-launch" type="button">${icon('Play')}${t.action}</button>${t.question?copyQuestion():''}${hintButton()}
      <span>${icon('Clock3')} ${row.measured?'累计 '+row.measured+' 秒':'开始操作后计时'}</span></div>${hintText(t)}</section>
      <form id="fb-task" class="fb-section">
      <fieldset><legend>这次任务完成得怎么样？</legend>${options('status',D.statuses,row.status)}</fieldset>
      ${note('outcome',t.outcome,row.outcome,'没做完也没关系，请写下卡住的步骤。')}
      <label class="fb-duration">用时（秒）<input name="seconds" type="number" min="1" max="86400" step="1" inputmode="numeric" value="${E(row.seconds??'')}" placeholder="选填"><small>可修改，没计时可留空</small></label>
      <div class="fb-actions">${back()}<button class="primary" id="fb-next">${i===2?'填写感受':'下一项任务'} ${icon('ArrowRight')}</button></div>
      </form>`;
  }
  function scale(name,label,count,value) {
    return `<fieldset class="fb-scale"><legend>${label}</legend><div class="fb-options">${Array.from({length:count},(_,i)=>{
      const n=i+1, meaning = count===5 ? D.levels[i] : n===1?'很不信任':n===7?'很信任':'';
      return `<label title="${n} ${meaning}"><input type="radio" name="${name}" required aria-label="${n} ${meaning}" value="${n}"${checked(n===value)}><span>${n}</span></label>`;
    }).join('')}</div></fieldset>`;
  }
  function ratings() {
    const r=state.data;
    return `<form id="fb-ratings"><section class="fb-section"><h2>系统可用性量表（SUS）</h2>
      <div class="fb-legend">${D.levels.map((text,i)=>`<span>${i+1} ${text}</span>`).join('')}</div>
      ${D.items.map((label,i)=>scale('sus'+i,`<b>${String(i+1).padStart(2,'0')}</b>${label}`,5,r.sus[i])).join('')}
      <p class="fb-muted">依据 Brooke（1996），采用针对「心工」的中文表述。</p></section>
      <section class="fb-section"><h2>信任与建议</h2>
      ${scale('trust','你有多信任心工的回答？',7,r.trust)}<div class="fb-endpoints"><span>1 很不信任</span><span>7 很信任</span></div>
      ${note('trustWhy','什么影响了你的信任程度？',r.trustWhy,'请结合刚才看到的回答。')}
      ${note('problem','哪一步最不顺手？希望怎么改？',r.problem,'没有遇到问题也可以填“无”。')}
      <div class="fb-actions">${back()}<button class="primary" id="fb-finish">${icon('Save')}保存反馈</button></div></section></form>`;
  }
  function finish() {
    const id=selected(), online=!!cloud.ticket(id,assignment()), sent=state.sent;
    const msg=sent?'已提交给邀请人':online?'确认后提交给邀请人':'请把结果私发给邀请人';
    return `<section class="fb-done"><h2>${icon(sent?'CircleCheck':'MessageSquareText')}${msg}</h2>
      <p>${sent?'线上收件箱已确认收到这份答卷。':online?`目前尚未回传。提交后，邀请人可在收件箱查看本次作答。`:'目前只在你的设备上，邀请人还没有收到。请选择下载文件或复制结果，通过微信等方式私发。'}</p>
      <div class="fb-actions">${online&&!sent?`<button class="primary" id="fb-send" ${pendingUpload?'disabled':''}>${icon('CloudUpload')}${pendingUpload?'正在提交':'提交给邀请人'}</button>`:''}
      <button class="${online&&!sent?'secondary':'primary'}" id="fb-download">${icon('ArrowDownToLine')}下载 JSON</button>
      <button class="secondary" id="fb-copy-result">${icon('Copy')}复制结果</button></div>
      <div id="fb-receipt" role="status"></div></section>
      <div class="fb-actions">${!sent?`<button class="fb-plain" id="fb-edit" ${pendingUpload?'disabled':''}>${icon('Pencil')}修改反馈</button>`:''}<a class="fb-plain" href="#chat">返回对话学习 ${icon('ArrowRight')}</a></div>`;
  }
  function draw() {
    const s=state.stage;
    root.innerHTML=s===0?start():progress()+(s<4?task():s===4?ratings():finish())+
      `<div class="fb-foot"><button class="fb-plain" id="fb-reset" ${pendingUpload?'disabled':''}>${icon('Trash2')}清除此编号的本机答卷</button></div>`;
    root.querySelector('h1').tabIndex=-1;
    root.querySelector('h1').focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  }
  function record(key,week) {
    if (!state?.data.consent || state.stage<1 || state.stage>3 || !Object.hasOwn(D.counters,key)) return;
    if (key!=='hints' && !state.started) return;
    if (week && assigned().week && assigned().week!==week) return;
    const events=current().events;
    events[key]=Math.min(99999,events[key]+1);
    store();
  }
  function elapsed() { return Math.max(1,Math.round((Date.now()-state.started)/1000)); }
  function stop() {
    if (!state?.started) return;
    const row=current(), addition=elapsed(), total=(row.measured||0)+addition;
    row.measured=total<=86400 ? total : null;
    const seconds=(Number.isInteger(row.seconds)?row.seconds:0)+addition;
    row.seconds=seconds<=86400 ? seconds : null;
    state.started=0; store();
  }
  function showGuide() {
    clearInterval(timer);
    guide.hidden=!state?.started || activeView==='feedback';
    document.documentElement.classList.toggle('fb-guided',!guide.hidden);
    if (guide.hidden) { guide.replaceChildren(); return; }
    const t=assigned();
    guide.innerHTML=`<div class="fb-guide-bar"><button class="fb-plain" id="fb-tip" aria-controls="fb-help" aria-expanded="false">${icon('ClipboardList')}任务 ${state.stage}/3 <span>${t.title}</span>${icon('ChevronDown')}</button>
      <span class="fb-timer" id="fb-time"></span><a class="primary" href="${path()}">结束并记录 ${icon('ArrowRight')}</a></div>
      <div id="fb-help" hidden>${t.text}<div class="fb-actions">${t.question?copyQuestion():''}${hintButton()}</div>${hintText(t)}</div>`;
    function tick() {
      const s=elapsed()+(current().measured||0); $('fb-time').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
    }
    tick(); timer=setInterval(tick,1000);
  }
  function route(view,notify) {
    toast=notify; activeView=view;
    if (!state) {
      try {
        const saved=JSON.parse(sessionStorage.getItem(prefix+'active'));
        if (D.validId(saved?.id) && D.validCode(saved.code)) choose(saved.id,saved.code);
      } catch (_) { /* optional */ }
    }
    if (view==='feedback') { stop(); lastPage=''; }
    else if (state?.started) {
      const page=location.hash.split('/c')[0];
      if (lastPage && lastPage!==page) record('switches');
      lastPage=page;
    }
    showGuide();
    FeedbackReport.close();
    if (view!=='feedback') { root.replaceChildren(); return; }
    const manage=location.hash==='#feedback/manage';
    for (const el of [$('fb-fill'),$('fb-manage')]) {
      if ((el.id==='fb-manage')===manage) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
    }
    if (manage) {
      FeedbackReport.open({copy,toast,read,save,clear});
      window.scrollTo({top:0,behavior:'instant'}); return;
    }
    const match=location.hash.match(/^#feedback\/(P0[1-5]|R[0-9A-F]{8})\/([1-5]{3})(?:\/([a-f0-9]{64}))?$/i);
    if (match) {
      const id=match[1].toUpperCase(), code=match[2];
      if (match[3]) { cloud.invite(id,code,match[3]); history.replaceState(null,'',`#feedback/${id}/${code}`); }
      if (selected()!==id || assignment()!==code) choose(id,code);
    } else if (location.hash!=='#feedback') {
      root.innerHTML='<header class="fb-heading"><h1>邀请链接不完整或版本已更新</h1></header><p>请向邀请人索取本轮完整链接。</p><a class="fb-plain" href="#feedback">返回可用性反馈</a>';
      return;
    } else if (!state) {
      const last=read('last');
      if (D.validId(last?.id) && D.validCode(last.code)) choose(last.id,last.code);
      else choose(D.randomId(),D.randomCode());
    }
    draw();
  }
  function capture(form) {
    const values=new FormData(form), r=state.data;
    if (form.id==='fb-task') {
      const seconds=values.get('seconds');
      Object.assign(current(),{status:values.get('status') || '',outcome:values.get('outcome'),
        seconds:seconds==='' ? null : form.elements.seconds.validity.valid ? Number(seconds) : seconds.slice(0,10)});
    } else if (form.id==='fb-ratings') {
      r.sus=D.items.map((_,i)=>Number(values.get('sus'+i))||null);
      r.trust=Number(values.get('trust'))||null;
      r.trustWhy=values.get('trustWhy'); r.problem=values.get('problem');
    } else return;
    store();
    $('fb-save-state').innerHTML=icon('Save')+' '+saveState();
  }
  root.addEventListener('input',e=>{
    if (!state || !e.target.form) return;
    if (e.target.tagName==='TEXTAREA') e.target.setCustomValidity('');
    capture(e.target.form);
  });
  root.addEventListener('submit',e=>{
    const f=e.target;
    if (!['fb-start','fb-task','fb-ratings'].includes(f.id)) return;
    e.preventDefault();
    if (f.id==='fb-start') {
      const values=new FormData(f), id=selected();
      if (!D.validId(id) || !values.has('consent')) return;
      history.replaceState(null,'',path());
      state.data.device=values.get('device'); state.data.consent=true;
      save('last',{id,code:assignment()});
      transition(1); return;
    }
    for (const area of f.querySelectorAll('textarea')) {
      if (!area.value.trim()) { area.setCustomValidity('请填写实际体验，不要只输入空格。'); area.reportValidity(); return; }
    }
    capture(f);
    if (f.id==='fb-task' && !current().events.starts && current().status!=='未完成') {
      toast('请先开始操作，或选择“无法完成”并记录原因。');$('fb-launch').focus();return;
    }
    if (f.id==='fb-ratings' && !D.parse(state.data)) { toast('还有任务记录或评分不完整，请返回核对。');return; }
    transition(state.stage+1);
  });
  function reset() {
    const id=selected();
    if (pendingUpload || !confirm(`清除 ${id} 的答卷和草稿？不会删除已回传的结果，也不影响学习进度。`)) return;
    const code=assignment();
    if (!clear(draftKey(id,code))) return;
    const last=read('last');
    if (last?.id===id && last.code===code) clear('last');
    cloud.forget(id,code);
    if (D.people.includes(id)) choose(id,code); else choose(D.randomId(),D.randomCode());
    history.replaceState(null,'',D.people.includes(id)?path():'#feedback');draw();
  }
  async function upload() {
    const row=D.parse(state.data); if (!row || pendingUpload || !cloud.ticket(selected(),assignment()) || state.sent) return;
    const id=row.participant, code=D.codeOf(row);
    pendingUpload=true;draw();
    let error='';
    try {
      await cloud.submit(row);
      const stored=restore(id,code);
      if (stored && JSON.stringify(stored.data)===JSON.stringify(row)) {
        stored.sent=true; save(draftKey(id,code),stored);
        if (selected()===id && assignment()===code) state=stored;
      }
    } catch (err) { error=err.message; }
    finally {
      pendingUpload=false;
      if ($('fb-receipt')) {
        draw(); if (selected()===id && assignment()===code && error) $('fb-receipt').textContent=error;
      }
    }
  }
  function taskTools(e) {
    if (e.target.closest('[data-copy-question]')) copy(assigned().question,'问题已复制。');
    const btn=e.target.closest('[data-hint]');
    if (btn) {
      const hint=$('fb-hint'); hint.hidden=!hint.hidden;
      btn.setAttribute('aria-expanded',String(!hint.hidden));
      if (!hint.hidden) { record('hints'); hint.scrollIntoView({block:'nearest'}); }
    }
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button'); if (!b || !state) return;
    taskTools(e);
    switch(b.id) {
      case 'fb-launch': {
        capture($('fb-task'));
        state.started=Date.now(); record('starts'); location.hash=assigned().route; break;
      }
      case 'fb-prev': transition(state.stage-1);break;
      case 'fb-edit': if (!state.sent && !pendingUpload) transition(4);break;
      case 'fb-reset': reset();break;
      case 'fb-download': XG.download(`心工-可用性反馈-${selected()}.json`,JSON.stringify(D.parse(state.data),null,2),'application/json');break;
      case 'fb-copy-result': copy(JSON.stringify(D.parse(state.data)),'结果已复制，请私发给邀请人。');break;
      case 'fb-send': upload();break;
    }
  });
  guide.addEventListener('click',e=>{
    taskTools(e);
    if (e.target.closest('#fb-tip')) {
      $('fb-help').hidden=!$('fb-help').hidden;
      $('fb-tip').setAttribute('aria-expanded',String(!$('fb-help').hidden));
    }
  });
  window.Feedback={route,record};
})();
