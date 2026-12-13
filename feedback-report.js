/* 邀请与汇总只读取明确导入的答卷；参与者的草稿不会计入样本。 */
(function () {
  'use strict';
  const D = FeedbackData, cloud = FeedbackCloud, E = XG.esc, icon = fbIcon;
  const $ = id => document.getElementById(id), root = $('fb-content');
  let current = null, plan;
  function entries() {
    const values=current.read('inbox');
    if (!Array.isArray(values)) return [];
    const rows=new Map();
    for (const value of values) {
      const row=D.parse(value);
      if (row && !rows.has(row.participant)) rows.set(row.participant,row);
    }
    return [...rows.values()].sort((a,b)=>a.participant.localeCompare(b.participant));
  }
  const variants=code=>D.tasks.map((t,i)=>t.id+code[i]).join(' · ');
  const counts=events=>Object.entries(D.counters).filter(([k])=>events[k]).map(([k,name])=>`${name} ${events[k]}`).join('　') || '无操作记录';
  const str = value => JSON.stringify(value,null,2);
  function summary(rows) {
    const s = D.summarize(rows);
    const metrics = [['收到答卷',s.n,null,'份'],['自报完成三项',s.n ? s.completed : null,s.n || 5,'份'],['平均 SUS',s.sus,100,''],['平均信任评分',s.trust,7,'']];
    return `<div class="fb-metrics">${metrics.map(([name,value,total,unit])=>`<div><span>${name}</span><strong>${value ?? '—'} <small>${total?'/ '+total:''} ${unit}</small></strong></div>`).join('')}</div>`;
  }
  function detail(r) {
    return `<details class="fb-record"><summary><b>${r.participant}</b> ${r.device}<span>SUS ${D.sus(r.sus)}　信任 ${r.trust} / 7</span>${icon('ChevronDown')}</summary>
      <dl>${r.tasks.map(t=>`<dt>${t.variant} ${D.taskFor(t.variant).title} · ${t.status} · ${t.seconds===null?'未计时':t.seconds+' 秒'}</dt><dd>${E(t.outcome)}</dd><dd class="fb-muted">自动计时：${t.measured===null?'无':t.measured+' 秒'}　${counts(t.events)}</dd>`).join('')}
        <dt>SUS 原始作答</dt><dd>${r.sus.join('　')}</dd><dt>信任原因</dt><dd>${E(r.trustWhy)}</dd><dt>问题与建议</dt><dd>${E(r.problem)}</dd></dl>
      <button class="fb-plain" type="button" data-remove="${r.participant}">${icon('Trash2')}从本机汇总移除 ${r.participant}</button></details>`;
  }
  function stats(rows) {
    if (!rows.length) return '';
    const s=D.summarize(rows);
    return `<section class="fb-section"><h2>任务表现 · 回收题目 ${s.coverage} / 15</h2>
      <div class="fb-table-wrap"><table><thead><tr><th>任务</th><th>独立完成</th><th>求助后完成</th><th>未完成</th><th>中位用时</th></tr></thead>
      <tbody>${s.tasks.map(t=>`<tr><th>${t.title}</th>${t.counts.map(n=>`<td>${n}</td>`).join('')}<td>${t.timed ? t.median+' 秒（'+t.timed+' 份）':'未计时'}</td></tr>`).join('')}</tbody></table></div>
      <p class="fb-muted">完成情况为参与者自报，用时取确认值，缺失不记零。回收题号和操作次数不代表任务成功。</p>
      <details class="fb-counts"><summary>各类操作次数 ${icon('ChevronDown')}</summary><dl>${s.tasks.map(t=>`<dt>${t.title} · ${t.variants.join('、')}</dt><dd>${counts(t.events)}</dd>`).join('')}</dl></details>
      <h2>问题与建议</h2>${rows.map(detail).join('')}
      <div class="fb-actions"><button id="fb-csv" class="primary">${icon('FileSpreadsheet')}导出 CSV</button><button id="fb-json" class="secondary">${icon('ArrowDownToLine')}备份 JSON</button><button id="fb-report" class="secondary">${icon('FileText')}下载汇总报告</button></div>
      <p class="fb-muted">CSV 与 JSON 含原始回答，请私下保管。汇总报告不含原话，公开前请核对参与者人数并归纳问题。</p></section>`;
  }
  function cloudPanel() {
    if (!cloud.enabled) return `<p class="fb-muted">当前为本机回收，其他设备的答卷不会自动出现。${icon('LockKeyhole')} 线上收件箱未启用。</p>`;
    return `<div class="fb-inbox"><strong>线上收件箱 · ${E(cloud.host)}</strong>
      <form id="fb-sync"><input type="password" required maxlength="128" autocomplete="off" aria-label="独立收件箱口令" placeholder="独立收件箱口令，非课程密钥">
      <button class="primary" type="submit">${icon('CloudDownload')}同步答卷与邀请链接</button>
      ${cloud.ready()?`<button class="secondary" type="button" id="fb-lock">${icon('LockKeyhole')}锁定邀请链接</button>`:''}</form></div>`;
  }
  function render(message='') {
    if (!current) return;
    const rows=entries();
    root.innerHTML=`<header class="fb-heading"><h1>邀请与汇总</h1><span>${icon('UsersRound')} 5 份专属邀请 · 15 道任务</span></header>
      ${summary(rows)}${cloudPanel()}
      <div id="fb-report-msg" class="fb-notice" role="status" ${message?'':'hidden'}>${E(message)}</div>
      <section class="fb-section"><h2>分类随机邀请</h2>
      <p class="fb-muted">每人 3 题，每类 1 题。请在同一浏览器把下方 5 条链接分别私发给 5 人。${cloud.ready()?'线上邀请仅限本人使用。':'填完后请参与者私发结果。'}</p>
      <div class="fb-invites">${D.people.map(id=>{
        const row=rows.find(r=>r.participant===id);
        return `<div><span><b>${id}</b><small>${!row?'待回收':D.codeOf(row)===plan[id]?'已收录':'题号不同'}</small></span>
      <span class="fb-variants">${variants(plan[id])}</span>
      <button class="fb-plain" data-invite="${id}" aria-label="复制 ${id} ${cloud.ready()?'线上':''}邀请链接">${icon('Link2')}${cloud.ready()?'线上邀请':'复制链接'}</button></div>`;}).join('')}</div>
      <details class="fb-bank"><summary>查看任务题库</summary>${D.tasks.map(t=>`<h3>${t.id} · ${t.title}</h3><ol>${t.variants.map(v=>`<li>${v.title}</li>`).join('')}</ol>`).join('')}</details>
      </section><section class="fb-section"><h2>导入答卷</h2>
      <div class="fb-actions"><button id="fb-import" class="primary">${icon('Upload')}选择 JSON 文件</button><input type="file" multiple id="fb-files" accept=".json,application/json" hidden>
      <button id="fb-paste" class="secondary" aria-expanded="false" aria-controls="fb-pasted">${icon('ClipboardList')}粘贴回传内容</button></div>
      <form id="fb-pasted" hidden><textarea rows="4" aria-label="回传内容" maxlength="150000" placeholder="粘贴一份完整的回传内容" required></textarea><button class="primary">${icon('Check')}确认导入</button></form>
      </section>${stats(rows)}`;
  }
  function merge(list, rejected=0) {
    let added=0, duplicate=0;
    const conflicts = new Set(), rows=entries();
    for (const data of list) {
      const row = D.parse(data);
      if (!row) { rejected++; continue; }
      const prev=rows.find(r=>r.participant===row.participant);
      if (prev) {
        if (str(D.parse(prev))===str(row)) duplicate++; else conflicts.add(row.participant);
      } else { rows.push(row); added++; }
    }
    if (added) current.save('inbox',rows);
    const info = [`新增 ${added} 份`, `重复 ${duplicate} 份`];
    if (rejected) info.push(`无效或不完整 ${rejected} 项`);
    if (conflicts.size) info.push(`${[...conflicts].join('、')} 内容冲突，已保留原答卷，请核对`);
    render(info.join('，')+'。');
    $('fb-report-msg').scrollIntoView({block:'nearest',behavior:'instant'});
  }
  function unpack(text) {
    if (text.length>4000000) throw new Error();
    const value = JSON.parse(text.trim());
    if (!Array.isArray(value)) return [value];
    if (!value.length) throw new Error();
    return value;
  }
  root.addEventListener('change',async e=>{
    if (e.target.id!=='fb-files' || !current) return;
    const active=current, list=[];
    let rejected=0;
    for (const f of Array.from(e.target.files)) {
      try { if (f.size>4000000) throw new Error(); list.push(...unpack(await f.text())); } catch (_) { rejected++; }
    }
    if (active===current && (list.length||rejected)) merge(list,rejected);
  });
  root.addEventListener('submit',async e=>{
    if (!current) return;
    e.preventDefault();
    if (e.target.id==='fb-pasted') {
      try { merge(unpack(e.target.querySelector('textarea').value)); } catch (_) { current.toast('没有识别到完整的 JSON，请重新复制。'); }
    } else if (e.target.id==='fb-sync') {
      const active=current, input=e.target.querySelector('input'), btn=e.target.querySelector('button');
      const value=input.value.trim(); input.value=''; btn.disabled=true;
      try {
        const data=await cloud.sync(value);
        if (current===active) merge(data); else cloud.lock();
      } catch (err) { if (current===active) current.toast(err.message); }
      finally { btn.disabled=false; }
    }
  });
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button'); if (!current || !btn) return;
    const {invite,remove}=btn.dataset;
    if (invite) current.copy(cloud.url(invite,plan[invite]),`${invite} 邀请链接已复制，请单独发给一位参与者。`);
    if (remove && confirm(`从本机汇总移除 ${remove}？这不会删除线上答卷或参与者的原件。`)) {
      current.save('inbox',entries().filter(r=>r.participant!==remove));render(`已从本机移除 ${remove}。`);
    }
    switch (btn.id) {
      case 'fb-import': $('fb-files').click(); break;
      case 'fb-paste': {
        const form=$('fb-pasted'); form.hidden=!form.hidden; btn.setAttribute('aria-expanded',String(!form.hidden));
        if (!form.hidden) form.querySelector('textarea').focus(); break;
      }
      case 'fb-lock': cloud.lock(); render(); break;
      case 'fb-csv': XG.download('心工-可用性反馈.csv',D.csv(entries()),'text/csv;charset=utf-8'); break;
      case 'fb-json': XG.download('心工-答卷备份.json',str(entries()),'application/json'); break;
      case 'fb-report': XG.download('心工-可用性汇总.md',D.report(entries()),'text/markdown;charset=utf-8'); break;
    }
  });
  window.FeedbackReport={open(helpers){
    current=helpers;
    plan=current.read('plan');
    if (!D.validSchedule(plan)) { plan=D.schedule(); current.save('plan',plan); }
    render();
  }, close(){current=null;cloud.lock();}};
})();
