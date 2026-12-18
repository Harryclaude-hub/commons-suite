// Recomputes the sha384 integrity values for local scripts and stylesheets after any edit.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const sri = (f) => 'sha384-' + createHash('sha384').update(readFileSync(f)).digest('base64');
let api = readFileSync('js/api.js', 'utf8');
api = api.replace(/(SUPA_INTEGRITAET = ")sha384-[^"]*/, (m, a) => a + sri('lib/supabase.js'));
writeFileSync('js/api.js', api);
let html = readFileSync('index.html', 'utf8');
html = html.replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^"#?]+)("[^>]*?\bintegrity=")[^"]*(")/g, (m, a, f, b, c) => (existsSync(f) ? a + f + b + sri(f) + c : m));
html = html.replace(/(<(?:script|link)\b[^>]*?\bintegrity=")[^"]*("[^>]*?\b(?:src|href)=")([^"#?]+)(")/g, (m, a, b, f, c) => (existsSync(f) ? a + sri(f) + b + f + c : m));
writeFileSync('index.html', html);
let sw = readFileSync('sw.js', 'utf8');
sw = sw.replace(/(var SHELL = ")sha384-[^"]*/, (m, a) => a + sri('index.html'));
writeFileSync('sw.js', sw);
let app = readFileSync('js/app.js', 'utf8');
app = app.replace(/\[\s*"(js\/[a-z0-9-]+\.js)",\s*"sha384-[^"]*"\s*\]/g, (m, f) => (existsSync(f) ? `[ "${f}", "${sri(f)}" ]` : m));
writeFileSync('js/app.js', app);
console.log('integrity values updated');
