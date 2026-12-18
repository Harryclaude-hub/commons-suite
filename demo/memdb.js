// A tiny in-memory stand-in for the Supabase client. It implements the part of the query builder
// that server/functions uses (select, insert, update, upsert, delete, filters, order, limit),
// so the real server code can run in the browser against a plain JavaScript object.
// Data lives in localStorage; Commons.demo.reset() wipes it.

import schema from './schema.json';

const KEY = 'commons.demo.db.v1';
const RPC = {};
let tables = {};
let seq = 1;
let timer = null;

export const registerRpc = (name, fn) => { RPC[name] = fn; };
export const dump = () => tables;
export function load(seedFn) {
  try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && raw.tables) { tables = raw.tables; seq = raw.seq || 1; return; } } catch { /* fall through */ }
  tables = {}; seq = 1;
  seedFn && seedFn(api);
  save();
}
export function reset() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
function write() { try { localStorage.setItem(KEY, JSON.stringify({ tables, seq })); } catch { /* quota */ } }
export function flush() { clearTimeout(timer); timer = null; write(); }
function save() {
  if (timer) return;
  timer = setTimeout(flush, 40);
}

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
const table = (t) => (tables[t] ||= []);

function withDefaults(t, row) {
  const cols = schema[t] || {};
  const out = {};
  for (const [name, c] of Object.entries(cols)) {
    if (c.kind === 'uuid') out[name] = uuid();
    else if (c.kind === 'now') out[name] = new Date().toISOString();
    else if (c.kind === 'seq') out[name] = seq++;
    else if ('value' in c) out[name] = structuredClone(c.value);
    else out[name] = null;
  }
  const merged = { ...out, ...row };
  if (merged.id == null) merged.id = uuid();
  return merged;
}

const cmp = (a, b) => (a === b ? 0 : a == null ? -1 : b == null ? 1 : a < b ? -1 : 1);
const norm = (v) => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v);

function test(row, f) {
  const v = row[f.col];
  const w = f.val;
  switch (f.op) {
    case 'eq': return v === w || (v != null && w != null && String(v) === String(w));
    case 'neq': return !(v === w || (v != null && w != null && String(v) === String(w)));
    case 'gt': return v != null && cmp(norm(v), norm(w)) > 0;
    case 'gte': return v != null && cmp(norm(v), norm(w)) >= 0;
    case 'lt': return v != null && cmp(norm(v), norm(w)) < 0;
    case 'lte': return v != null && cmp(norm(v), norm(w)) <= 0;
    case 'is': return w === null || w === 'null' ? v == null : w === true || w === 'true' ? v === true : v === false;
    case 'in': return (Array.isArray(w) ? w : String(w).replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''))).some((x) => String(x) === String(v));
    case 'like': case 'ilike': {
      const re = new RegExp('^' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', f.op === 'ilike' ? 'i' : '');
      return v != null && re.test(String(v));
    }
    case 'contains': return Array.isArray(v) && [].concat(w).every((x) => v.includes(x));
    case 'not': return !test(row, f.inner);
    case 'or': return f.list.some((g) => testAll(row, g));
    case 'and': return testAll(row, f.list);
    default: return true;
  }
}
const testAll = (row, fs) => fs.every((f) => test(row, f));

function splitTop(s) {
  const parts = []; let d = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') d++; if (ch === ')') d--;
    if (ch === ',' && d === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}
function parseCond(s) {
  const a = s.match(/^(and|or)\((.*)\)$/s);
  if (a) return { op: a[1], list: splitTop(a[2]).map(parseCond) };
  const m = s.match(/^([a-z_0-9]+)\.(not\.)?([a-z]+)\.(.*)$/s);
  if (!m) return { op: 'true' };
  let val = m[4].replace(/^"(.*)"$/s, '$1');
  const f = { col: m[1], op: m[3], val };
  if (f.op === 'is') f.val = val === 'null' ? null : val;
  return m[2] ? { op: 'not', inner: f } : f;
}

function uniqueCols(t) { return Object.entries(schema[t] || {}).filter(([, c]) => c.unique).map(([n]) => n); }

class Query {
  constructor(t) {
    this.t = t; this.mode = 'select'; this.filters = []; this.orders = []; this.lim = null; this.skip = 0;
    this.cols = '*'; this.opts = {}; this.one = null; this.payload = null; this.wantRows = false; this.onConflict = null;
  }
  select(cols = '*', opts = {}) { this.cols = cols; this.opts = opts; if (this.mode !== 'select') this.wantRows = true; return this; }
  insert(p) { this.mode = 'insert'; this.payload = p; return this; }
  update(p) { this.mode = 'update'; this.payload = p; return this; }
  upsert(p, o = {}) { this.mode = 'upsert'; this.payload = p; this.onConflict = o.onConflict || null; return this; }
  delete() { this.mode = 'delete'; return this; }
  eq(col, val) { this.filters.push({ col, op: 'eq', val }); return this; }
  neq(col, val) { this.filters.push({ col, op: 'neq', val }); return this; }
  gt(col, val) { this.filters.push({ col, op: 'gt', val }); return this; }
  gte(col, val) { this.filters.push({ col, op: 'gte', val }); return this; }
  lt(col, val) { this.filters.push({ col, op: 'lt', val }); return this; }
  lte(col, val) { this.filters.push({ col, op: 'lte', val }); return this; }
  is(col, val) { this.filters.push({ col, op: 'is', val }); return this; }
  in(col, val) { this.filters.push({ col, op: 'in', val }); return this; }
  like(col, val) { this.filters.push({ col, op: 'like', val }); return this; }
  ilike(col, val) { this.filters.push({ col, op: 'ilike', val }); return this; }
  contains(col, val) { this.filters.push({ col, op: 'contains', val }); return this; }
  match(obj) { for (const [k, v] of Object.entries(obj || {})) this.eq(k, v); return this; }
  not(col, op, val) { this.filters.push({ op: 'not', inner: { col, op, val: op === 'is' && val === null ? null : val } }); return this; }
  filter(col, op, val) { this.filters.push({ col, op, val }); return this; }
  or(expr) { this.filters.push({ op: 'or', list: splitTop(String(expr)).map(parseCond).map((c) => [c]) }); return this; }
  order(col, o = {}) { this.orders.push({ col, asc: o.ascending !== false }); return this; }
  limit(n) { this.lim = n; return this; }
  range(a, b) { this.skip = a; this.lim = b - a + 1; return this; }
  single() { this.one = 'single'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }

  run() {
    const rows = table(this.t);
    const hit = () => rows.filter((r) => testAll(r, this.filters));
    let result = [];
    let error = null;
    const mutated = this.mode !== 'select';

    if (this.mode === 'insert' || this.mode === 'upsert') {
      const list = [].concat(this.payload).map((p) => withDefaults(this.t, p));
      const keys = this.onConflict ? this.onConflict.split(',').map((s) => s.trim()) : uniqueCols(this.t).concat(['id']);
      for (const row of list) {
        const clash = rows.find((r) => keys.length && keys.every((k) => r[k] != null && String(r[k]) === String(row[k])));
        if (clash && this.mode === 'insert') { error = { code: '23505', message: 'duplicate key value violates unique constraint' }; break; }
        if (clash) { Object.assign(clash, this.payload && !Array.isArray(this.payload) ? this.payload : row); result.push(clash); } else { rows.push(row); result.push(row); }
      }
    } else if (this.mode === 'update') {
      result = hit();
      for (const r of result) Object.assign(r, structuredClone(this.payload));
    } else if (this.mode === 'delete') {
      result = hit();
      tables[this.t] = rows.filter((r) => !result.includes(r));
    } else {
      result = hit();
    }

    if (this.mode === 'select' || this.wantRows) {
      for (const o of [...this.orders].reverse()) result = [...result].sort((a, b) => (o.asc ? 1 : -1) * cmp(norm(a[o.col]), norm(b[o.col])));
    }
    const count = result.length;
    if (this.skip) result = result.slice(this.skip);
    if (this.lim != null) result = result.slice(0, this.lim);
    const cols = this.cols === '*' ? null : this.cols.split(',').map((s) => s.trim()).filter(Boolean);
    const shape = (r) => { if (!cols) return structuredClone(r); const o = {}; for (const c of cols) o[c] = r[c] === undefined ? null : structuredClone(r[c]); return o; };

    if (mutated) save();
    if (error) return { data: null, error, count: null };
    if (this.opts.head) return { data: null, error: null, count };
    if (mutated && !this.wantRows) return { data: null, error: null, count: null };
    const data = result.map(shape);
    if (this.one) {
      if (data.length > 1 && this.one === 'single') return { data: null, error: { code: 'PGRST116', message: 'multiple rows' }, count };
      if (!data.length && this.one === 'single') return { data: null, error: { code: 'PGRST116', message: 'no rows' }, count };
      return { data: data[0] || null, error: null, count };
    }
    return { data, error: null, count };
  }
  then(ok, bad) { return Promise.resolve().then(() => this.run()).then(ok, bad); }
}

// `or` conditions are parsed into lists of lists so that testAll() can evaluate nested and()/or().
const origOr = Query.prototype.or;
Query.prototype.or = function (expr) {
  this.filters.push({ op: 'or', list: splitTop(String(expr)).map((c) => { const p = parseCond(c); return p.op === 'and' ? p.list : [p]; }) });
  return this;
};
void origOr;

const api = {
  from: (t) => new Query(t),
  rpc: (name, args) => {
    const fn = RPC[name];
    if (!fn) return Promise.resolve({ data: null, error: { code: 'DEMO', message: `${name} is not part of the browser demo` } });
    return Promise.resolve().then(() => fn(args || {}, api)).then((data) => ({ data, error: null }), (e) => ({ data: null, error: { message: String(e && e.message || e) } }));
  },
  auth: { getUser: async () => ({ data: { user: null } }) },
  channel: () => ({ send: async () => 'ok', subscribe() { return this; }, unsubscribe() {} }),
  removeChannel: async () => {},
};

export const createClient = () => api;
export default api;
