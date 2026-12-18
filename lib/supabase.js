/* Realtime stand-in for the browser demo. The app listens on a channel per user; the demo server
   "pokes" that channel when mail or chat arrives. Here the channels live in the page and are shared
   between tabs through BroadcastChannel, so two tabs signed in as different people update live. */
(function () {
  'use strict';
  var listeners = {};
  var bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel('commons-demo-bus') : null;
  function deliver(m) {
    (listeners[m.topic] || []).forEach(function (l) { if (l.event === m.event) { try { l.cb({ payload: m.payload }); } catch (e) { /* ignore */ } } });
  }
  if (bus) { bus.onmessage = function (e) { deliver(e.data); }; }
  window.__commonsBroadcast = function (messages) {
    (messages || []).forEach(function (m) { deliver(m); if (bus) { bus.postMessage(m); } });
  };
  function channel(topic) {
    var ch = {
      on: function (type, filter, cb) { (listeners[topic] = listeners[topic] || []).push({ event: filter && filter.event, cb: cb, owner: ch }); return ch; },
      subscribe: function (cb) { if (cb) { setTimeout(function () { cb('SUBSCRIBED'); }, 0); } return ch; },
      send: function () { return Promise.resolve('ok'); },
      unsubscribe: function () { listeners[topic] = (listeners[topic] || []).filter(function (l) { return l.owner !== ch; }); return Promise.resolve('ok'); }
    };
    return ch;
  }
  window.supabase = { createClient: function () { return { channel: channel, removeChannel: function (ch) { return ch && ch.unsubscribe(); } }; } };
}());
