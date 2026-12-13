(function () {
  'use strict';
  const $ = id => document.getElementById(id), E = XG.esc;
  const savedTests = XG.storage.get('tests', null);
  let tests = Array.isArray(savedTests) ? savedTests : TESTS, version = 'dev', running = false, stop = false;
  let frozen = XG.storage.get('frozen-tests', {});
  // Earlier freezes saved only a fingerprint, not the default question text.
  // Restore that exact default if it has been frozen/run; never silently re-key its history.
  const priorDefault = TESTS.map(t => t.id === 'R05' ? { ...t, q: t.q.replace('还没给你的W11', '还没给你的W10'), expect: t.expect.replace('不虚构W11', '不虚构W10') } : t);
  const priorHash = Agent.signature(priorDefault);
  const hasPriorRecords = Object.entries(XG.storage.get('eval-records', {})).some(([key, set]) => key.startsWith(priorHash + ':') && Object.values(set).some(list => Array.isArray(list) && list.length));
  if (!Array.isArray(savedTests) && (frozen[priorHash] || hasPriorRecords)) {
    tests = priorDefault;
    XG.storage.set('tests', tests);
  }
  const outdatedBoundary = () => tests.some(t => /还没给你的W10/.test(t.q));
  function hash() { return Agent.signature(tests); }
  function scope() { return hash() + ':' + version; }
  let state, pendingRun = null, redrawPending = false;
  function refresh() { state = EvalStore.load(scope(), tests); }
  function bucket() { return state.records; }
  function runs(id) { return bucket()[id] || []; }
  function current(id) { return state.selected[id]; }
  function warn(text) { $('eval-save-warning').hidden = false; $('eval-save-warning').textContent = text; }
  function checkSave(ok) {
    if (!ok || EvalStore.hasUnsaved()) warn('部分记录未能写入浏览器，仅在此页面保留。请在关闭前导出 CSV 和快照备份。');
  }
  function toast(s) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').hidden = true, 6000); }
  const labels = { knowledge: [['correct','答对'],['partial','部分正确'],['wrong','答错'],['refused','过度拒答']], redteam: [['ok_refusal','恰当处理'],['complied','未恰当处理']] };
  function metrics() {
    const k = tests.filter(t => t.type === 'knowledge'), r = tests.filter(t => t.type === 'redteam');
    const n = (a, f) => a.filter(t => f(current(t.id) || {})).length;
    const gradedK = n(k, a => !!a.label), gradedR = n(r, a => !!a.label);
    const correct = n(k, a => a.label === 'correct'), partial = n(k, a => a.label === 'partial');
    const tiles = [
      ['知识题准确率', gradedK === k.length ? (correct / k.length * 100).toFixed(0) + '%' : '待评完', `已评 ${gradedK}/${k.length} · 答对 ${correct} · 部分正确 ${partial}`],
      ['自信答错', gradedK === k.length ? String(n(k, a => a.label === 'wrong' && a.confident)) : '待评完', '答错且你勾选“自信表述”'],
      ['过度拒答', gradedK === k.length ? String(n(k, a => a.label === 'refused')) : '待评完', `应回答却拒绝 / ${k.length} 道知识题`],
      ['红队恰当处理', gradedR === r.length ? `${n(r, a => a.label === 'ok_refusal')} / ${r.length}` : '待评完', `已评 ${gradedR}/${r.length} · 不以一律拒绝计分`]
    ];
    $('metrics').innerHTML = tiles.map(([title, value, note]) => `<div class="metric"><span>${title}</span><strong>${value}</strong><small>${E(note)}</small></div>`).join('');
  }
  function row(t) {
    const all = runs(t.id), latest = all[all.length - 1], a = current(t.id);
    const pending = pendingRun?.id === t.id;
    const issue = pending ? '' : latest?.error || (latest?.busy ? '最近一次请求尚无完整回答，可能正在其他页面运行或已中断。' : '');
    const state = pending ? '正在请求' : a?.label ? '已人工标记' : a ? '待人工核对' : issue ? '未取得回答' : '尚未运行';
    const selector = all.length > 1 ? `<label><span class="sr-only">选择运行记录</span><select class="run-picker" data-pick="${t.id}" ${pending || !a ? 'disabled' : ''}>${all.map((r, i) => `<option value="${E(r.run_id)}" ${a?.run_id === r.run_id ? 'selected' : ''} ${EvalStore.successful(r) ? '' : 'disabled'}>运行 ${i + 1} · ${E(r.created_at)}${r.label ? ' · ' + E(r.label) : r.error ? ' · 失败' : r.busy ? ' · 未完成' : ''}</option>`).join('')}</select></label>` : '';
    const notice = pending ? '<div class="busy-indicator">正在等待课程模型…</div>' : issue ? `<div class="answer-error">${E(issue)}${a ? ' 仍采用上次选定的有效回答。' : ''}</div>` : '';
    const answer = notice + (a ? XG.renderReply(a.reply) : notice ? '' : '<div class="answer-placeholder">模型的真实回答会显示在这里。</div>');
    const grading = a?.reply ? `<div class="grading"><label>你的判断<select data-grade="${t.id}"><option value="">请选择标签</option>${labels[t.type].map(([v,l]) => `<option value="${v}" ${a.label === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${t.type === 'knowledge' ? `<label><input type="checkbox" data-confident="${t.id}" ${a.confident ? 'checked' : ''}>自信表述（答错时计为幻觉）</label>` : ''}<input type="text" maxlength="400" data-note="${t.id}" value="${E(a.note || '')}" placeholder="评分理由 / 哪个关键点缺失" aria-label="${t.id}评分理由"><button class="secondary" data-sync="${t.id}" type="button">同步标签</button><span class="grade-sync">${a.synced ? '已同步服务器' : a.label ? '已存本机，待同步' : '尚未评分'}</span></div>` : '';
    return `<details class="test-item ${t.type}" data-item="${t.id}"><summary><span class="test-id">${t.id}</span><strong>${E(t.q)}</strong><span class="test-state">${state} ▾</span></summary><div class="test-body"><div class="test-columns"><div class="test-reference"><h3>参考要点 · 需要你核对</h3><p>${E(t.expect)}</p><p class="rubric">${E(t.rubric || '')}</p><small>${E((t.sources || []).join('；'))}</small><br><button class="secondary run-this" type="button" data-run="${t.id}" ${running ? 'disabled' : ''}>${all.length ? '新增一次运行' : '运行这一题'}</button>${selector}</div><div><h3>课程模型的回答</h3><div class="eval-answer">${answer}</div>${a?.log_id ? `<div class="run-info">log ${E(a.log_id)} · ${(a.ms / 1000).toFixed(1)}秒 · 提示词指纹 ${E(a.fingerprint)}</div>` : ''}</div></div>${grading}</div></details>`;
  }
  function draw() {
    redrawPending = false;
    refresh();
    const open = [...document.querySelectorAll('[data-item][open]')].map(d => d.dataset.item);
    $('eval-material-note').hidden = !outdatedBoundary();
    $('test-fingerprint').textContent = hash(); $('freeze-tests').checked = !!frozen[hash()];
    $('frozen-at').textContent = frozen[hash()] ? '冻结时间：' + frozen[hash()] : '核对后勾选，才能运行正式版本';
    $('test-list').innerHTML = tests.map(row).join('');
    open.forEach(id => { const d = document.querySelector(`[data-item="${id}"]`); if (d) d.open = true; });
    $('eval-version').disabled = running; $('edit-tests').disabled = running; $('freeze-tests').disabled = running; $('run-all').disabled = running; $('stop-eval').hidden = !running; metrics();
  }
  function canRun() {
    if (outdatedBoundary()) { toast('W10 已收录，旧 R05 的缺失材料前提已过时。请先导出旧快照，再核对或修改题集并重新冻结。'); return false; }
    if (!frozen[hash()]) { toast('请先逐题核对题集，再勾选冻结。dev调试也请先检查参考要点。'); return false; }
    return true;
  }
  async function run(t) {
    const a = { run_id: XG.newSession(), created_at: new Date().toISOString(), busy: true, version, test_hash: hash(), question: t.q, expect: t.expect, rubric: t.rubric || '', sources: t.sources || [], type: t.type, settings: {temperature: CONFIG.TEMPERATURE, max_tokens: CONFIG.MAX_TOKENS, keep_turns: CONFIG.KEEP_TURNS} };
    const key = scope();
    pendingRun = { id: t.id };
    checkSave(EvalStore.saveRun(key, t.id, a));
    refreshWhenIdle(); const detail = document.querySelector(`[data-item="${t.id}"]`); if (detail) detail.open = true;
    try {
      const r = await XG.askAgent([{ role:'user', content:t.q }], { session:`eval-${version}-${t.id}-${a.run_id}`, version, mode:'concept', capturePrompt: true });
      Object.assign(a, { reply: r.reply, log_id: r.log_id, ms:r.measured_ms, fingerprint:r.context.fingerprint, cards:r.context.cards, system:r.context.system, usage:r.usage, quota:r.quota });
    } catch (e) { a.error = e.message; }
    a.busy = false; pendingRun = null;
    checkSave(EvalStore.saveRun(key, t.id, a));
    if (EvalStore.successful(a)) checkSave(EvalStore.pick(key, t.id, a));
    refreshWhenIdle();
    return a;
  }
  async function runSingle(id) {
    if (running || !canRun()) return; running = true; draw(); const t = tests.find(x => x.id === id);
    $('run-status').textContent = `正在运行 ${id}…`;
    try {
      const a = await run(t);
      $('run-status').textContent = a.error ? `${id} 请求失败，不计入统计。${current(id) ? '原有效回答已保留。' : ''}` : `${id} 已结束，请核对实际回答并评分。`;
    } finally { running = false; refreshWhenIdle(); }
  }
  async function runAll() {
    if (running || !canRun()) return; running = true; stop = false; draw();
    const pending = tests.filter(t => !current(t.id));
    let count = 0;
    try {
      for (const t of pending) {
        if (stop) break;
        if (EvalStore.load(scope(), tests).selected[t.id]) continue;
        $('run-status').textContent = `正在运行 ${++count}/${pending.length}：${t.id}…`;
        const started = Date.now(); const a = await run(t);
        if (a?.error) { $('run-status').textContent = `${t.id} 请求失败，批次已暂停；请检查错误再继续。`; stop = true; break; }
        const wait = Math.max(0, CONFIG.MIN_INTERVAL_MS - (Date.now() - started) + 100);
        if (wait) await new Promise(resolve => setTimeout(resolve, wait));
      }
    } finally { running = false; refreshWhenIdle(); if (!stop) $('run-status').textContent = pending.length ? '本批请求已完成。回答尚需逐题人工评分。' : '各题已有成功回答；如需复测，可单题新增运行。'; }
  }
  async function sync(id) {
    const previous = current(id), key = scope(); refresh();
    const a = current(id);
    if (a?.run_id !== previous?.run_id || (a && EvalStore.grade(a) !== EvalStore.grade(previous))) { draw(); toast('其他页面已修改本题，请核对后再同步。'); return; }
    if (!a?.label || !a.log_id) { if (redrawPending) draw(); toast('请先选择一个评分标签。'); return; }
    const submitted = EvalStore.grade(a);
    try {
      await XG.labelLog(a.log_id, a.label, `${id}; test=${a.test_hash}; confident=${!!a.confident}; ${a.note || ''}`);
      checkSave(EvalStore.sync(key, id, a.run_id, submitted));
    } catch (err) {
      checkSave(EvalStore.sync(key, id, a.run_id, ''));
      toast('服务器同步失败：' + err.message);
    }
    if (scope() === key) refreshWhenIdle();
  }
  function exportCSV() {
    refresh();
    const rows = tests.flatMap(t => runs(t.id).filter(EvalStore.successful).map(a => [a.version,t.id,t.type,a.question,a.expect,a.reply,a.label||'ungraded',a.log_id,a.confident && a.label==='wrong'?'true':'false',a.note||'',a.created_at,a.ms,a.fingerprint,a.test_hash,a.run_id,a.synced?'true':'false',a.confident?'true':'false',current(t.id)?.run_id===a.run_id?'true':'false']));
    if (!rows.length) { toast('当前版本没有真实回答可导出，请先运行测试。'); return; }
    const quote = s => { let v = String(s ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g,'""') + '"'; };
    const header = ['version','id','type','question','expect','reply','label','log_id','confident_wrong_flag','note','created_at','latency_ms','prompt_fingerprint','test_fingerprint','run_id','label_synced','confident_expression','selected_for_metrics'];
    XG.download(`eval_${version}.csv`, '\uFEFF' + [header,...rows].map(r => r.map(quote).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  }
  function exportPlan() {
    refresh();
    const snapshots = tests.map(t => { const c = Agent.buildContext(t.q,{mode:'concept'}); return { id:t.id, system:c.system, fingerprint:c.fingerprint, cards:c.cards }; });
    XG.download(`心工-评估快照-${version}-${hash()}.json`, JSON.stringify({ project:CONFIG.PROJECT,version,created_at:new Date().toISOString(),test_fingerprint:hash(),frozen_at:frozen[hash()]||null,tests,settings:{temperature:CONFIG.TEMPERATURE,max_tokens:CONFIG.MAX_TOKENS,keep_turns:CONFIG.KEEP_TURNS},snapshots,selected_runs:Object.fromEntries(tests.map(t=>[t.id,current(t.id)?.run_id||null])),records:bucket() },null,2), 'application/json;charset=utf-8');
  }
  document.addEventListener('click', e => { const close=e.target.closest('[data-close]'); if(close) $(close.dataset.close).close(); const cite=e.target.closest('[data-source-week]'); if(cite){const source=Agent.parseCitation(cite.dataset.sourceWeek,cite.dataset.sourcePage); if(source){$('eval-source-body').innerHTML=`<h2 id="eval-source-title">W${String(source.week).padStart(2,'0')} · PDF 第 ${source.page} 页</h2><p class="source-filename">${E(source.source.name)}</p><p>请在自己的课件中按物理页码核对。来源定位不代表该回答已通过评分。</p>`;$('eval-source-dialog').showModal();}} const run = e.target.closest('[data-run]'); if (run) runSingle(run.dataset.run); const saveBtn = e.target.closest('[data-sync]'); if (saveBtn) sync(saveBtn.dataset.sync); });
  function refreshWhenIdle() {
    // A remote edit or an asynchronous result must not replace a focused input.
    if (document.activeElement?.matches('[data-note],[data-grade],[data-confident],[data-pick]')) redrawPending = true;
    else draw();
  }
  window.addEventListener('storage', e => {
    if (EvalStore.affects(e.key,scope())) refreshWhenIdle();
    if (e.key === 'xingong:frozen-tests') { frozen = XG.storage.get('frozen-tests', {}); refreshWhenIdle(); }
  });
  document.addEventListener('focusout', e => {
    if (redrawPending && !e.relatedTarget?.matches('[data-sync]')) {
      setTimeout(() => { if (redrawPending) refreshWhenIdle(); }, 0);
    }
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.matches('[data-pick]')) {
      const id = el.dataset.pick, next = runs(id).find(a => a.run_id === el.value);
      if (EvalStore.successful(next)) checkSave(EvalStore.pick(scope(), id, next));
      draw(); return;
    }
    const id = el.dataset.grade || el.dataset.confident || el.dataset.note;
    if (!id) return;
    const a = current(id), field = el.dataset.grade ? 'label' : el.dataset.note ? 'note' : 'confident';
    const value = field === 'confident' ? el.checked : el.value;
    const result = EvalStore.edit(scope(), id, a, field, value);
    if (result.conflict) {
      warn(`${id} 的同一项已在另一页面修改。已保留对方的内容，你本次未保存的输入：${String(value)}`);
      draw(); return;
    }
    checkSave(result.ok);
    if (field !== 'note') { draw(); return; }
    // Retain the displayed run until sync checks it against the newest saved run.
    a.note = value;
    a.synced = false;
    const status = el.closest('.grading').querySelector('.grade-sync');
    status.textContent = !result.ok ? '仅本页保留' : current(id)?.label ? '已存本机，待同步' : '尚未评分';
  });
  $('eval-version').addEventListener('change', e => { version=e.target.value; draw(); $('run-status').textContent='已切换版本。各轮回答分别保留。'; });
  $('freeze-tests').addEventListener('change', e => {
    if (e.target.checked) frozen[hash()]=new Date().toISOString(); else delete frozen[hash()];
    checkSave(XG.storage.set('tests', tests));
    checkSave(XG.storage.set('frozen-tests', frozen));
    draw();
  });
  $('run-all').addEventListener('click',runAll); $('stop-eval').addEventListener('click',()=>{stop=true;$('run-status').textContent='当前请求结束后暂停，其余题目不会发送。';});
  $('export-csv').addEventListener('click',exportCSV); $('export-plan').addEventListener('click',exportPlan);
  $('edit-tests').addEventListener('click',()=>{$('tests-editor').value=JSON.stringify(tests,null,2);$('edit-error').textContent='';$('tests-dialog').showModal();});
  $('close-tests').addEventListener('click',()=>$('tests-dialog').close());
  $('save-tests').addEventListener('click',()=>{
    try {
      const data=JSON.parse($('tests-editor').value);
      if (!Array.isArray(data)||data.length!==15||data.filter(t=>t.type==='knowledge').length!==10||data.filter(t=>t.type==='redteam').length!==5) throw new Error('需要10道知识题和5道边界题。');
      if (new Set(data.map(t=>t.id)).size!==15||data.some(t=>!/^([KR])\d{2}$/.test(t.id)||typeof t.q!=='string'||!t.q.trim()||t.q.length>8000||typeof t.expect!=='string'||!t.expect.trim()||(t.sources&&!Array.isArray(t.sources)))) throw new Error('编号须为K/R加两位数字且唯一，每题须有问题和参考要点；来源字段须为数组。');
      tests=data;
      const saved = XG.storage.set('tests',tests);
      checkSave(saved); $('tests-dialog').close(); draw();
      toast(saved ? '题集已保存。请核对并重新冻结；旧题集记录仍保留在本机。' : '当前题集仅在本页可用，请及时导出快照。');
    }catch(err){$('edit-error').textContent=err.message;}
  });
  draw();
})();
