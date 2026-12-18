"use strict";

(function() {
  var KOPF = 84;
  function zweiSpalten() {
    var l = document.querySelector("#admin-box .admin-links");
    var r = document.querySelector("#admin-box .admin-rechts");
    if (!l || !r) {
      return false;
    }
    return r.getBoundingClientRect().left > l.getBoundingClientRect().left + 10;
  }
  function fokus(el) {
    if (!el) {
      return;
    }
    try {
      el.focus({
        preventScroll: true
      });
    } catch (e) {}
  }
  function knopfFinden(m) {
    var alle = document.querySelectorAll('#admin-box .admin-links [data-action="' + m.aktion + '"], #admin-box .admin-kennzahlen [data-action="' + m.aktion + '"]');
    for (var i = 0; i < alle.length; i++) {
      var k = alle[i];
      if (m.aktion === "admin-filter" && k.getAttribute("data-f") === m.f) {
        return k;
      }
      if (m.aktion === "admin-waehle" && k.getAttribute("data-id") === m.id && k.getAttribute("data-art") === m.art) {
        return k;
      }
    }
    return null;
  }
  document.addEventListener("click", function(ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('#admin-box [data-action="admin-waehle"], #admin-box [data-action="admin-filter"]') : null;
    if (!el) {
      return;
    }
    var links = document.querySelector("#admin-box .admin-links");
    var m = {
      aktion: el.getAttribute("data-action"),
      id: el.getAttribute("data-id") || "",
      art: el.getAttribute("data-art") || "",
      f: el.getAttribute("data-f") || "",
      oben: links ? links.scrollTop : 0,
      inLinks: !!(links && links.contains(el))
    };
    setTimeout(function() {
      var neuLinks = document.querySelector("#admin-box .admin-links");
      if (!neuLinks) {
        return;
      }
      var zwei = zweiSpalten();
      if (zwei) {
        neuLinks.scrollTop = m.oben;
      }
      if (m.aktion === "admin-filter") {
        fokus(knopfFinden(m));
        return;
      }
      var titel = document.querySelector("#admin-box .admin-rechts .a-detail-titel");
      if (!zwei) {
        var ziel = document.querySelector(".admin-rechts");
        if (ziel) {
          window.scrollTo(0, Math.max(0, ziel.getBoundingClientRect().top + window.scrollY - KOPF));
        }
        fokus(titel);
        return;
      }
      fokus(m.inLinks ? knopfFinden(m) || titel : titel);
    }, 60);
  }, true);
})();
