/* Browser demo runtime: answers every request the app sends to its server with the real server
   functions (demo/server.bundle.js) running against an in-memory database. No network, no setup. */
(function () {
  'use strict';
  var S = window.CommonsDemoServer;
  if (!S) { return; }
  S.load();
  var handlers = window.__commonsHandlers || [];
  var realFetch = window.fetch.bind(window);
  var PERSONAS_KEY = 'commons.demo.personas';
  var HOST = 'demo-project.supabase.co';

  function personas() { try { return JSON.parse(localStorage.getItem(PERSONAS_KEY) || '[]'); } catch (e) { return []; } }

  function call(action, body, token) {
    var h = { 'content-type': 'application/json', apikey: 'demo' };
    if (token) { h['x-commons-token'] = token; }
    return handlers[0](new Request('https://' + HOST + '/functions/v1/commons-api', { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ action: action }, body || {})) }))
      .then(function (r) { return r.json(); });
  }
  var bypass = 0;
  function proj(action, body, token) {
    bypass++;
    return handlers[1](new Request('https://' + HOST + '/functions/v1/commons-projekte', { method: 'POST', headers: { 'content-type': 'application/json', apikey: 'demo', 'x-commons-token': token }, body: JSON.stringify(Object.assign({ action: action }, body || {})) }))
      .then(function (r) { return r.json(); }).then(function (x) { bypass--; return x; }, function (e) { bypass--; throw e; });
  }
  function day(offset) { var d = new Date(Date.now() + offset * 864e5); return d.toISOString().slice(0, 10); }

  function seed() {
    if (personas().length) { return Promise.resolve(); }
    var db = S.db, list = [], T = {};
    return db.from('commons_profiles').insert({ name: 'Commons', handle: 'commons', code_hash: 'none', is_admin: false, confirmed: true, verified: true })
      .then(function () {
        var people = [
          { name: 'Maya Lindqvist', handle: 'maya', role: 'Admin', admin: true },
          { name: 'Ben Okafor', handle: 'ben', role: 'Team lead' },
          { name: 'Chloe Martin', handle: 'chloe', role: 'Accountant' },
          { name: 'Dev Rao', handle: 'dev', role: 'Developer' }
        ];
        return people.reduce(function (p, who) {
          return p.then(function () {
            return call('register', { name: who.name, handle: who.handle }).then(function (r) {
              T[who.handle] = { token: r.token, id: r.profile.id };
              list.push({ name: who.name, handle: who.handle, role: who.role, code: r.code });
              var flags = { confirmed: true, verified: true, wallet_frei: true, entwickler: who.handle === 'dev' || !!who.admin };
              if (who.admin) { flags.is_admin = true; }
              return db.from('commons_profiles').update(flags).eq('handle', who.handle);
            });
          });
        }, Promise.resolve());
      })
      .then(function () {
        var steps = [
          function () { return call('mail_send', { to: 'ben@commons.post', subject: 'Q4 cash book sign-off', body: 'Hi Ben,\n\nthe December cash book is ready for your signature. Two receipts are still missing a photo.\n\nMaya' }, T.maya.token); },
          function () { return call('mail_send', { to: 'maya@commons.post', subject: 'Re: Q4 cash book sign-off', body: 'Thanks Maya, I will sign it tomorrow morning.\n\nBen' }, T.ben.token); },
          function () { return call('mail_send', { to: 'maya@commons.post', subject: 'Invoice 2026-114 from Harbor Hardware', body: 'Net 412.00, VAT 20% 82.40, gross 494.40. Booked under Materials.\n\nChloe' }, T.chloe.token); },
          function () { return call('mail_send', { to: 'dev@commons.post', subject: 'Time clock export', body: 'Can we get the monthly time clock report as CSV as well as PDF?\n\nMaya' }, T.maya.token); },
          function () { return call('chat_send', { to_user: T.ben.id, body: 'Morning! Did the bank statement import go through?' }, T.maya.token); },
          function () { return call('chat_send', { to_user: T.maya.id, body: 'Yes, 212 lines imported, 3 need a category.' }, T.ben.token); },
          function () { return call('chat_send', { to_user: T.ben.id, body: 'Great, I will sort those after lunch.' }, T.maya.token); },
          function () { return call('chat_send', { to_user: T.maya.id, body: 'Invoice 2026-114 is booked.' }, T.chloe.token); },
          function () { return call('termin_save', { tag: day(1), zeit: '09:30', titel: 'Month-end close', notiz: 'Cash book, VAT, time clock' }, T.maya.token); },
          function () { return call('termin_save', { tag: day(3), zeit: '14:00', titel: 'Review with accountant', notiz: '' }, T.maya.token); },
          function () { return call('termin_save', { tag: day(0), zeit: '17:00', titel: 'Send invoices', notiz: '' }, T.maya.token); }
        ];
        steps.push(function () { return proj('projekt_anlegen', { aktion: 'projekt_anlegen', name: 'Operations' }, T.maya.token).then(function (r) { var id = r.projekt && r.projekt.id; if (!id) { return; } return proj('stempel_ein', { aktion: 'stempel_ein', projekt: id }, T.maya.token).then(function () { return proj('stempel_aus', { aktion: 'stempel_aus', projekt: id }, T.maya.token); }); }); });
        steps.push(function () { return proj('projekt_anlegen', { aktion: 'projekt_anlegen', name: 'Website relaunch' }, T.maya.token); });
        steps.push(function () { return proj('kassa_anlegen', { aktion: 'kassa_anlegen', name: 'Office cash book' }, T.maya.token); });
        return steps.reduce(function (p, f) { return p.then(f).catch(function () {}); }, Promise.resolve());
      })
      .then(function () { localStorage.setItem(PERSONAS_KEY, JSON.stringify(list)); });
  }

  var ready = seed().catch(function (e) { console.warn('demo seed failed', e); });

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.indexOf(HOST) < 0) { return realFetch(input, init); }
    return (bypass > 0 ? Promise.resolve() : ready).then(function () {
      if (url.indexOf('/functions/v1/commons-projekte') >= 0) { return handlers[1](new Request(url, init)); }
      if (url.indexOf('/functions/v1/commons-api') >= 0) { return handlers[0](new Request(url, init)); }
      if (url.indexOf('/realtime/v1/api/broadcast') >= 0 && window.__commonsBroadcast) {
        try { var b = JSON.parse(init && init.body || '{}'); window.__commonsBroadcast(b.messages); } catch (e) { /* ignore */ }
      }
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    });
  };


  /* ---------- Demo panel: pick a person to sign in as, switch roles any time ---------- */
  var STYLE = {
    box: 'margin:14px 0;padding:14px;border:1px dashed rgba(148,163,184,.55);border-radius:14px;font-size:14px;line-height:1.45',
    row: 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px',
    btn: 'cursor:pointer;border:1px solid rgba(148,163,184,.5);background:transparent;color:inherit;border-radius:10px;padding:7px 12px;font:inherit',
    pill: 'position:fixed;right:12px;bottom:84px;z-index:2147483000;cursor:pointer;border:1px solid rgba(148,163,184,.6);background:rgba(15,23,42,.92);color:#e2e8f0;border-radius:999px;padding:8px 14px;font:600 13px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.35)',
    menu: 'position:fixed;right:12px;bottom:130px;z-index:2147483000;min-width:240px;background:rgba(15,23,42,.97);color:#e2e8f0;border:1px solid rgba(148,163,184,.5);border-radius:14px;padding:10px;font:13px system-ui,sans-serif'
  };
  function el(tag, style, text) { var e = document.createElement(tag); if (style) { e.setAttribute('style', style); } if (text) { e.textContent = text; } return e; }
  function signInAs(p) {
    var go = function () { return window.Api.login(p.code).then(function () { S.flush(); location.hash = '#/'; location.reload(); }); };
    return (window.Api.loggedIn() ? window.Api.logout() : Promise.resolve()).then(go, go);
  }
  function loginBox() {
    var input = document.querySelector('input[placeholder^="CMN-"]');
    if (!input || document.getElementById('demo-login')) { return; }
    var card = input.closest('.card') || input.parentNode;
    var box = el('div', STYLE.box); box.id = 'demo-login';
    box.appendChild(el('strong', '', 'Demo: no password needed'));
    box.appendChild(el('div', 'opacity:.8', 'Everything here runs in your browser with invented data. Pick a person to sign in:'));
    personas().forEach(function (p) {
      var row = el('div', STYLE.row);
      row.appendChild(el('span', '', p.name + ' · ' + p.role));
      var b = el('button', STYLE.btn, 'Sign in'); b.type = 'button';
      b.addEventListener('click', function () { b.disabled = true; signInAs(p); });
      row.appendChild(b); box.appendChild(row);
    });
    var code = el('div', 'margin-top:10px;opacity:.7;font-size:12px', 'Access codes: ' + personas().map(function (p) { return p.handle + ' ' + p.code; }).join('  ·  '));
    box.appendChild(code);
    card.parentNode.insertBefore(box, card);
  }
  function switcher() {
    if (!window.Api || !window.Api.loggedIn || !window.Api.loggedIn() || document.getElementById('demo-pill')) { return; }
    var me = window.Api.profile || {};
    var pill = el('button', STYLE.pill, 'Demo · ' + (me.name || 'switch user')); pill.id = 'demo-pill'; pill.type = 'button';
    var menu = null;
    pill.addEventListener('click', function () {
      if (menu) { menu.remove(); menu = null; return; }
      menu = el('div', STYLE.menu);
      menu.appendChild(el('div', 'opacity:.7;margin-bottom:6px', 'Switch demo user'));
      personas().forEach(function (p) {
        var b = el('button', STYLE.btn + ';display:block;width:100%;text-align:left;margin-top:6px', p.name + ' · ' + p.role);
        b.type = 'button'; b.addEventListener('click', function () { signInAs(p); }); menu.appendChild(b);
      });
      var r = el('button', STYLE.btn + ';display:block;width:100%;text-align:left;margin-top:10px;opacity:.8', 'Reset demo data'); r.type = 'button';
      r.addEventListener('click', function () { window.CommonsDemo.reset(); }); menu.appendChild(r);
      document.body.appendChild(menu);
    });
    document.body.appendChild(pill);
  }
  function tick() { loginBox(); switcher(); }
  ready.then(function () {
    document.addEventListener('DOMContentLoaded', tick);
    new MutationObserver(tick).observe(document.documentElement, { childList: true, subtree: true });
    tick();
  });

  window.addEventListener('pagehide', function () { S.flush(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { S.flush(); } });

  window.CommonsDemo = {
    personas: personas,
    ready: function () { return ready; },
    reset: function () { S.reset(); localStorage.removeItem(PERSONAS_KEY); ['commons.token.v1', 'commons.profile.v1'].forEach(function (k) { localStorage.removeItem(k); }); location.reload(); }
  };
})();
