// Runs the bundled server in Node against the in-memory database and calls a few actions.
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
runInThisContext(readFileSync(new URL('../demo/server.bundle.js', import.meta.url), 'utf8') + '\n;globalThis.__S = CommonsDemoServer;');
const S = globalThis.__S; S.load(); 
const [api] = globalThis.__commonsHandlers;
let token = null;
async function call(action, body = {}) {
  const res = await api(new Request('https://demo.invalid/functions/v1/commons-api', { method: 'POST', headers: { 'content-type': 'application/json', apikey: 'demo', ...(token ? { 'x-commons-token': token } : {}) }, body: JSON.stringify({ action, ...body }) }));
  const j = await res.json().catch(() => null);
  console.log(action, res.status, JSON.stringify(j).slice(0, 220));
  return j;
}
const r = await call('register', { name: 'Alex Demo', handle: 'alex' });
token = r && r.token;
await call('me');
await call('mail_list', { folder: 'inbox' });
await call('chat_list');
await call('termine_list', {});
