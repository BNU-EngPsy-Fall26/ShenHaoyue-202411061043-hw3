/* 可选线上收件箱。只填写自己部署的 HTTPS 服务地址，不放口令；留空时完全离线收表。 */
(function () {
  'use strict';
  const endpoint = '';
  const site = 'https://bnu-engpsy-fall26.github.io/ShenHaoyue-202411061043-hw3/';
  const enabled = /^https:\/\/[a-z\d.-]+$/i.test(endpoint) && location.href.startsWith(site);
  const host = enabled ? new URL(endpoint).host : '';
  const invitations = new Map();
  let links = {};
  const valid = code => typeof code === 'string' && /^[0-9a-f]{64}$/.test(code);
  const key=(id,code)=>`xingong:invitation:${COURSE.revision}:${id}:${code}`;
  function invite(id, code, token) {
    if (!enabled || !FeedbackData.people.includes(id) || !FeedbackData.validCode(code) || !valid(token)) return;
    invitations.set(key(id,code),token);
    try { sessionStorage.setItem(key(id,code),token); } catch (_) { /* page only */ }
  }
  function ticket(id,code) {
    if (!enabled) return '';
    let value = invitations.get(key(id,code));
    try { value ||= sessionStorage.getItem(key(id,code)); } catch (_) { /* page only */ }
    return valid(value) ? value : '';
  }
  function forget(id,code) {
    invitations.delete(key(id,code));
    try { sessionStorage.removeItem(key(id,code)); } catch (_) { /* page only */ }
  }
  function url(id,code) {
    const suffix = enabled && valid(links[id]) ? '/' + links[id] : '';
    return site + '#feedback/' + id + '/' + code + suffix;
  }
  async function request(path, auth, form) {
    if (!enabled || !auth) throw new Error('线上收件箱未连接。');
    const ctl = new AbortController(), timer = setTimeout(()=>ctl.abort(),15000);
    try {
      const response = await fetch(endpoint+path,{
        method:form ? 'POST' : 'GET', signal:ctl.signal, cache:'no-store', credentials:'omit',
        redirect:'error', referrerPolicy:'no-referrer',
        headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},
        body:form ? JSON.stringify(form) : undefined
      });
      if (response.status === 409) throw new Error('这个编号已有不同的答卷。没有覆盖原记录，请私发给邀请人核对。');
      if (response.status === 403) throw new Error(form ? '邀请已失效，请向邀请人索取新链接或私发结果。' : '无法验证收件箱口令。');
      const data = await response.json();
      if (response.ok && data?.ok === true) return data;
    } catch (err) {
      if (err.message.startsWith('这个编号') || err.message.startsWith('邀请已') || err.message.startsWith('无法验证')) throw err;
    } finally { clearTimeout(timer); }
    throw new Error('没有收到线上确认。请重试或改用下载回传。');
  }
  async function submit(row) {
    const id = row.participant;
    const data = await request('/submit/'+id,ticket(id,FeedbackData.codeOf(row)),row);
    if (data.saved !== id) throw new Error('收件箱未确认此编号，请下载备份。');
  }
  async function sync(password) {
    const data = await request('/inbox',password);
    if (!Array.isArray(data.rows) || !FeedbackData.people.every(id=>valid(data.links?.[id]))) throw new Error('收件箱格式不符，请检查部署。');
    links = data.links;
    return data.rows;
  }
  window.FeedbackCloud = {site,enabled,host,invite,ticket,forget,url,submit,sync,
    ready:()=>enabled && valid(links.P01), lock:()=>{links={};}};
})();
