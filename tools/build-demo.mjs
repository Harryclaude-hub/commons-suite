// Bundles the real server functions plus the in-memory database into demo/server.bundle.js.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
await build({
  entryPoints: [here('../demo/entry.js')],
  outfile: here('../demo/server.bundle.js'),
  bundle: true, format: 'iife', globalName: 'CommonsDemoServer', target: 'es2020', charset: 'utf8',
  plugins: [{
    name: 'swap-deps',
    setup(b) {
      b.onResolve({ filter: /^npm:@supabase\/supabase-js/ }, () => ({ path: here('../demo/memdb.js') }));
      b.onResolve({ filter: /^npm:/ }, (a) => {
        const m = a.path.match(/^npm:((?:@[^/]+\/)?[^@/]+)@[^/]+(\/.*)?$/);
        return b.resolve(m[1] + (m[2] || ''), { resolveDir: here('../'), kind: a.kind });
      });
      b.onResolve({ filter: /^jsr:@negrel\/webpush/ }, () => ({ path: here('../demo/webpush-stub.js') }));
    },
  }],
  logLevel: 'info',
});
