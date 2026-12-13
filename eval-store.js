/* Preserve the original evaluation database as a read-only baseline. New runs,
   individual grading fields and run choices have independent storage keys. */
(function () {
  'use strict';
  const prefix = 'eval-v2store:';
  const localPrefix = 'xingong:' + prefix;
  const memory = new Map();
  const fields = ['label', 'confident', 'note'];
  const successful = a => typeof a?.reply === 'string' && !!a.reply.trim() && !a.error && !a.busy;
  const grade = a => JSON.stringify([a.label || '', !!a.confident, a.note || '']);
  const read = (key, fallback) => memory.has(key) ? memory.get(key) : XG.storage.get(prefix + key, fallback);
  function write(key, value) {
    const ok = XG.storage.set(prefix + key, value);
    if (ok) memory.delete(key);
    else memory.set(key, value);
    return ok;
  }
  function keyList(scope) {
    const keys = new Set(memory.keys());
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(localPrefix + scope + ':')) keys.add(key.slice(localPrefix.length));
      }
    } catch (_) { /* In-memory runs are still available to export. */ }
    return [...keys].filter(k => k.startsWith(scope + ':'));
  }
  function load(scope, tests) {
    const legacy = XG.storage.get('eval-records', {})[scope] || {};
    const records = {}, selected = {}, keys = keyList(scope);
    for (const {id} of tests) {
      const base = `${scope}:${id}:`, runPrefix = base + 'run:';
      const runs = new Map((legacy[id] || []).map(a => [a.run_id, a]));
      const additions = keys.filter(k => k.startsWith(runPrefix)).map(k => read(k, null))
        .filter(a => a?.run_id && a.test_hash + ':' + a.version === scope)
        .sort((a,b) => a.created_at.localeCompare(b.created_at) || a.run_id.localeCompare(b.run_id));
      for (const a of additions) runs.set(a.run_id, { ...a });
      if (!runs.size) continue;
      const list = records[id] = [...runs.values()];
      for (const a of list) {
        if (!successful(a)) continue;
        const root = `${base}grade:${a.run_id}:`;
        let edited = false;
        for (const field of fields) {
          const value = read(root + field, null);
          if (value !== null) { a[field] = value; edited = true; }
        }
        const synced = read(root + 'synced', null);
        if (edited || synced !== null) a.synced = synced === grade(a);
      }
      const picked = runs.get(read(base + 'pick', null));
      selected[id] = successful(picked) ? picked : [...list].reverse().find(successful);
    }
    return { records, selected };
  }
  function edit(scope, id, a, field, value) {
    if (!successful(a) || !fields.includes(field)) return { ok:false };
    const key = `${scope}:${id}:grade:${a.run_id}:${field}`;
    const previous = read(key, a[field]);
    const conflict = previous !== a[field] && previous !== value;
    // Do not overwrite a changed field with a stale editor's draft.
    if (conflict) return { conflict, previous };
    return { ok:write(key, value) };
  }
  window.EvalStore = {
    load, edit, grade, successful,
    saveRun: (scope,id,a) => write(`${scope}:${id}:run:${a.run_id}`, a),
    pick: (scope,id,a) => successful(a) && write(`${scope}:${id}:pick`, a.run_id),
    sync: (scope,id,rid,value) => write(`${scope}:${id}:grade:${rid}:synced`, value),
    affects: (key,scope) => key === 'xingong:eval-records' || key?.startsWith(localPrefix + scope + ':'),
    hasUnsaved: () => memory.size > 0
  };
})();
