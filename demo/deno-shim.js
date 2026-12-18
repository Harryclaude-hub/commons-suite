// Minimal Deno API surface the server functions need: environment values and Deno.serve.
export const handlers = [];
const ENV = {
  SUPABASE_URL: 'https://demo-project.supabase.co',
  SUPABASE_ANON_KEY: 'demo',
  SUPABASE_SERVICE_ROLE_KEY: 'demo',
};
globalThis.Deno = {
  env: { get: (k) => ENV[k] },
  serve: (h) => { handlers.push(h); return { finished: Promise.resolve() }; },
};
globalThis.__commonsHandlers = handlers;
