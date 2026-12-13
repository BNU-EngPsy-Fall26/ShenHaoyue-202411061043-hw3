/* Optional standalone Cloudflare Worker. Bind D1 as DB and set a private
   random ADMIN_SECRET in the Worker dashboard, not in this source file. */
const origin = 'https://bnu-engpsy-fall26.github.io';
const ids = ['P01','P02','P03','P04','P05'];
const revision = '2026-12-13.3';
const counters = ['starts','switches','searches','questions','citations','quizzes','reviews','resumes','hints'];
const headers = {
  'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type, Authorization', 'Cache-Control':'no-store',
  'Content-Type':'application/json; charset=utf-8', 'Vary':'Origin', 'X-Content-Type-Options':'nosniff'
};
const json = (status,data={}) => new Response(JSON.stringify({ok:status===200,...data}),{status,headers});
const encode = text => new TextEncoder().encode(text);
async function signature(secret,id) {
  const key = await crypto.subtle.importKey('raw',encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig = await crypto.subtle.sign('HMAC',key,encode(`xingong:submit:${revision}:${id}`));
  return Array.from(new Uint8Array(sig),n=>n.toString(16).padStart(2,'0')).join('');
}
async function same(a,b) {
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256',encode(s)));
  const [x,y] = await Promise.all([hash(a),hash(b)]);
  return x.reduce((dif,b,i)=>dif | (b ^ y[i]),0) === 0;
}
function validate(r,id) {
  const n = (x,max) => Number.isInteger(x) && x>0 && x<=max;
  const text = x => typeof x === 'string' && x.trim() && x.length <= 600;
  if (r?.schema !== 'xingong.feedback.v2' || r.revision !== revision || r.participant !== id ||
      r.consent !== true || !['手机','电脑','平板','其他'].includes(r.device) ||
      !Array.isArray(r.sus) || r.sus.length!==10 || !r.sus.every(x=>n(x,5)) ||
      !n(r.trust,7) || !text(r.trustWhy) || !text(r.problem) || !Array.isArray(r.tasks) || r.tasks.length!==3 ||
      !r.tasks.every((t,i)=>t?.category==='ABC'[i] && typeof t.variant==='string' && /^[ABC][1-5]$/.test(t.variant) && t.variant[0]===t.category &&
        counters.every(k=>Number.isInteger(t.events?.[k]) && t.events[k]>=0 && t.events[k]<=99999) && (t.status==='未完成' || t.events.starts>0) &&
        ['独立完成','求助后完成','未完成'].includes(t.status) && (t.seconds===null || n(t.seconds,86400)) && (t.measured===null || n(t.measured,86400)) && text(t.outcome))) return null;
  return {schema:r.schema,revision,participant:id,consent:true,device:r.device,
    tasks:r.tasks.map(({category,variant,status,seconds,outcome,measured,events})=>({category,variant,status,seconds,outcome,measured,
      events:Object.fromEntries(counters.map(k=>[k,events[k]]))})),
    sus:r.sus,trust:r.trust,trustWhy:r.trustWhy,problem:r.problem};
}
async function handle(req,env) {
  const path = new URL(req.url).pathname;
  if (req.headers.get('Origin')!==origin) return json(403);
  if (req.method==='OPTIONS') return new Response(null,{status:204,headers});
  const secret = env.ADMIN_SECRET;
  if (!env.DB || typeof secret!=='string' || !/^[!-~]{32,128}$/.test(secret)) return json(503);
  const auth = req.headers.get('Authorization')?.match(/^Bearer ([!-~]{1,128})$/)?.[1];
  if (!auth) return json(403);
  if (req.method==='GET' && path==='/inbox') {
    if (!(await same(auth,secret))) return json(403);
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS feedback (revision TEXT, participant TEXT, payload TEXT NOT NULL, PRIMARY KEY (revision, participant))').run();
    const {results} = await env.DB.prepare('SELECT payload FROM feedback WHERE revision=? ORDER BY participant').bind(revision).all();
    const links = Object.fromEntries(await Promise.all(ids.map(async id=>[id,await signature(secret,id)])));
    return json(200,{rows:results.map(r=>JSON.parse(r.payload)),links});
  }
  const id = path.match(/^\/submit\/(P0[1-5])$/)?.[1];
  if (req.method!=='POST' || !id) return json(404);
  if (!(await same(auth,await signature(secret,id)))) return json(403);
  if (req.headers.get('Content-Type')!=='application/json' || Number(req.headers.get('Content-Length'))>32768) return json(400);
  let row;
  try {
    const body = await req.text();
    if (encode(body).length>32768) return json(413);
    row = validate(JSON.parse(body),id);
  } catch (_) { return json(400); }
  if (!row) return json(400);
  const payload = JSON.stringify(row);
  // The primary key makes retries idempotent without allowing an invitee to replace a submission.
  await env.DB.prepare('INSERT OR IGNORE INTO feedback (revision,participant,payload) VALUES (?,?,?)').bind(revision,id,payload).run();
  const saved = await env.DB.prepare('SELECT payload FROM feedback WHERE revision=? AND participant=?').bind(revision,id).first();
  if (!saved) return json(503);
  return saved.payload===payload ? json(200,{saved:id}) : json(409);
}
export default {async fetch(req,env) { try { return await handle(req,env); } catch (_) { return json(503); } }};
