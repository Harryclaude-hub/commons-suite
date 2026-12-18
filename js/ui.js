"use strict";

var UI = function() {
  var MONTHS = [ "Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember" ];
  var MONTHS_SHORT = [ "Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez" ];
  var WEEKDAYS = [ "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So" ];
  var eurP = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  });
  var eurS = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    signDisplay: "exceptZero"
  });
  var eurS0 = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
    signDisplay: "exceptZero"
  });
  var numS0 = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 0,
    signDisplay: "exceptZero"
  });
  var pct1 = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero"
  });
  var pct1o = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 1
  });
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function(c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    });
  }
  var TYPEN_BILD = [ "image/jpeg", "image/png", "image/webp", "image/gif" ];
  function sichererTyp(typ, erlaubt, ersatz) {
    var t = String(typ == null ? "" : typ).split(";")[0].trim().toLowerCase();
    var gut = Array.isArray(erlaubt) ? erlaubt.indexOf(t) >= 0 : /^[a-z0-9][a-z0-9.+-]{0,40}\/[a-z0-9][a-z0-9.+-]{0,60}$/.test(t);
    return gut ? t : ersatz || "application/octet-stream";
  }
  document.addEventListener("error", function(ev) {
    var el = ev.target;
    if (!el || el.tagName !== "IMG" || !el.getAttribute) {
      return;
    }
    var art = el.getAttribute("data-fehler");
    if (art === "weg") {
      el.remove();
      return;
    }
    if (art === "ersatz") {
      var rahmen = el.parentNode;
      if (!rahmen || !rahmen.classList) {
        return;
      }
      rahmen.classList.remove("prog-ic-img");
      rahmen.textContent = el.getAttribute("data-ersatz") || "?";
    }
  }, true);
  function fmtTime(ts) {
    if (!ts) {
      return "";
    }
    var d = new Date(ts);
    if (isNaN(d.getTime()) || d.getTime() < 9466848e5) {
      return "";
    }
    var now = new Date;
    var hm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    if (d.toDateString() === now.toDateString()) {
      return hm;
    }
    return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + ". " + hm;
  }
  function head(kicker, title, extra) {
    return '<div class="kicker">' + esc(kicker) + '</div><div class="page-head-row"><h1 class="page-title">' + esc(title) + "</h1>" + (extra || "") + "</div>";
  }
  var sheetRoot = null;
  var blattVorher = null;
  var blattVorherMerk = null;
  var blattGeaendert = false;
  var blattKnoten = null;
  var blattFokus = null;
  var blattNr = 0;
  var blattAusgang = null;
  function designNeu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  function freigabeSichtbar() {
    var fr = document.getElementById("freigabe-ebene");
    return !!(fr && fr.isConnected && fr.style.display !== "none");
  }
  function frageEbene() {
    return document.querySelector(".n-frage-ebene");
  }
  function anrufSichtbar() {
    var ov = document.getElementById("call-overlay");
    if (!ov || !ov.classList.contains("show")) {
      return false;
    }
    try {
      return getComputedStyle(ov).display !== "none";
    } catch (e) {
      return true;
    }
  }
  function inertSetzen(el, an) {
    if (!el) {
      return;
    }
    if (an) {
      if (!el.hasAttribute("inert")) {
        el.setAttribute("inert", "");
      }
    } else if (el.hasAttribute("inert")) {
      el.removeAttribute("inert");
    }
  }
  var modalWaechter = null;
  var modalOben = "";
  function modalAbgleichen() {
    var an = !!modalWaechter && anrufSichtbar(), fr = freigabeSichtbar(), fe = frageEbene(), bl = sheetOpen();
    inertSetzen(document.getElementById("app"), an || fr || bl || !!fe);
    inertSetzen(sheetRoot, an || fr || !!fe);
    if (fe) {
      inertSetzen(fe, an || fr);
    }
    var oben = an ? "anruf" : fr ? "freigabe" : fe ? "frage" : bl ? "blatt" : "";
    if (oben === "blatt" && modalOben && modalOben !== "blatt") {
      fokusInsBlatt();
    }
    modalOben = oben;
  }
  function fokusInsBlatt() {
    var a = document.activeElement;
    if (a && a !== document.body && a !== document.documentElement) {
      return;
    }
    var karte = sheetRoot && sheetRoot.querySelector(".sheet-card");
    if (!karte) {
      return;
    }
    var z = blattFokus && karte.contains(blattFokus) ? blattFokus : karte;
    try {
      z.focus({
        preventScroll: true
      });
    } catch (e) {}
  }
  function modalOffen() {
    return sheetOpen() || !!frageEbene() || freigabeSichtbar();
  }
  function initSheet(rootEl) {
    sheetRoot = rootEl;
    if (!sheetRoot) {
      return;
    }
    function merken2(ev) {
      if (ev.isTrusted) {
        blattGeaendert = true;
      }
    }
    sheetRoot.addEventListener("input", merken2, true);
    sheetRoot.addEventListener("change", merken2, true);
    sheetRoot.addEventListener("focusin", function(ev) {
      blattFokus = ev.target;
      ausgangFeld(ev.target);
    });
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(function() {
        blattEinrichten(null);
      }).observe(sheetRoot, {
        childList: true
      });
      var frBeobachtet = null;
      modalWaechter = new MutationObserver(function() {
        var fr = document.getElementById("freigabe-ebene");
        if (fr && fr !== frBeobachtet) {
          frBeobachtet = fr;
          modalWaechter.observe(fr, {
            attributes: true,
            attributeFilter: [ "style" ]
          });
        }
        modalAbgleichen();
      });
      if (document.body) {
        modalWaechter.observe(document.body, {
          childList: true
        });
      }
      var anruf = document.getElementById("call-overlay");
      if (anruf) {
        modalWaechter.observe(anruf, {
          attributes: true,
          attributeFilter: [ "class" ]
        });
      }
    }
    griffEinrichten();
  }
  function fokusMerken() {
    var a = document.activeElement;
    return a && sheetRoot.contains(a) ? {
      id: a.id || "",
      aktion: a.getAttribute("data-action") || ""
    } : null;
  }
  function fokusFinden(karte, m) {
    if (!m) {
      return null;
    }
    var e = m.id ? document.getElementById(m.id) : null;
    if (e && karte.contains(e)) {
      return e;
    }
    return m.aktion && window.CSS && CSS.escape ? karte.querySelector('[data-action="' + CSS.escape(m.aktion) + '"]') : null;
  }
  function blattEinrichten(fokusVorher) {
    modalAbgleichen();
    var karte = sheetRoot && sheetRoot.querySelector(".sheet-card");
    if (!karte) {
      return;
    }
    if (karte.getAttribute("role") !== "dialog") {
      karte.setAttribute("role", "dialog");
      karte.setAttribute("aria-modal", "true");
      karte.tabIndex = -1;
    }
    var titel = karte.querySelector(".sheet-title");
    if (titel) {
      if (!titel.id) {
        titel.id = "blatt-titel";
      }
      karte.setAttribute("aria-labelledby", titel.id);
    } else if (!karte.hasAttribute("aria-label")) {
      karte.setAttribute("aria-label", "Blatt");
    }
    if (freigabeSichtbar() || frageEbene() || modalWaechter && anrufSichtbar() || karte.contains(document.activeElement)) {
      return;
    }
    var ziel = fokusFinden(karte, fokusVorher) || karte.querySelector("[autofocus]") || karte;
    try {
      ziel.focus({
        preventScroll: true
      });
    } catch (e) {}
  }
  function openSheet(html, opts) {
    if (!sheetRoot) {
      return;
    }
    opts = opts || {};
    var warOffen = sheetOpen();
    var fokus = warOffen ? fokusMerken() : null;
    if (!warOffen) {
      blattVorher = document.activeElement;
      blattVorherMerk = merkVon(blattVorher);
      blattGeaendert = false;
      blattAusgang = null;
      blattFokus = null;
      blattNr++;
    }
    var neu = designNeu();
    var schutz = opts.schutz ? typeof opts.schutz === "string" ? opts.schutz : "1" : "";
    sheetRoot.innerHTML = '<div class="sheet-backdrop" data-action="close-sheet"' + (warOffen ? "" : ' data-auftritt="1"') + '><div class="sheet-card" role="dialog" aria-modal="true" tabindex="-1"' + (schutz ? ' data-schutz="' + esc(schutz) + '"' : "") + (opts.fest ? ' data-fest="1"' : "") + '><div class="sheet-grip" aria-hidden="true"' + (neu ? ' data-action="close-sheet"' : "") + "></div>" + (neu && !opts.fest ? '<button type="button" class="sheet-zu" data-action="close-sheet" aria-label="Schließen"></button>' : "") + html + "</div></div>";
    blattKnoten = sheetRoot.firstElementChild;
    ausgangMerken(sheetRoot.querySelector(".sheet-card"));
    blattEinrichten(fokus);
    if (!warOffen) {
      zurueckMerken("blatt");
    }
  }
  function closeSheet() {
    if (!sheetRoot) {
      return;
    }
    if (frageEnde && sheetOpen()) {
      frageEnde(false);
    }
    sheetRoot.innerHTML = "";
    blattKnoten = null;
    blattGeaendert = false;
    blattAusgang = null;
    blattFokus = null;
    modalAbgleichen();
    var z = blattVorher;
    blattVorher = null;
    var m = blattVorherMerk;
    blattVorherMerk = null;
    if (!(z && document.contains(z))) {
      z = ersatzFinden(m);
    }
    if (z && z.focus && document.contains(z) && !freigabeSichtbar() && !frageEbene()) {
      try {
        z.focus({
          preventScroll: true
        });
      } catch (e) {}
    }
  }
  function merkVon(el) {
    if (!el || el === document.body || !el.getAttribute) {
      return null;
    }
    var m = {
      id: el.id || "",
      aktion: el.getAttribute("data-action") || "",
      seite: location.hash
    };
    return m.id || m.aktion ? m : null;
  }
  function ersatzFinden(m) {
    if (!m || m.seite !== location.hash) {
      return null;
    }
    var e = m.id ? document.getElementById(m.id) : null;
    if (e) {
      return e;
    }
    if (!m.aktion || !window.CSS || !CSS.escape) {
      return null;
    }
    var alle = document.querySelectorAll('[data-action="' + CSS.escape(m.aktion) + '"]');
    for (var i = 0; i < alle.length; i++) {
      var k = alle[i];
      if (sheetRoot && sheetRoot.contains(k) || k.closest('[aria-hidden="true"]') || !k.getClientRects().length) {
        continue;
      }
      return k;
    }
    return null;
  }
  function sheetOpen() {
    return !!(sheetRoot && sheetRoot.firstChild);
  }
  function blattFest() {
    return !!(sheetRoot && sheetRoot.querySelector(".sheet-card[data-fest]"));
  }
  function festHinweis() {
    toast("Bitte wähl unten im Blatt, wie es weitergehen soll.");
    var wahl = sheetRoot ? sheetRoot.querySelector(".sheet-card[data-fest] .btn-row") : null;
    try {
      if (wahl && wahl.scrollIntoView) {
        wahl.scrollIntoView({
          block: "nearest"
        });
      }
    } catch (e) {}
  }
  function blattBeiseite() {
    if (!sheetOpen()) {
      return null;
    }
    var a = document.activeElement;
    var t = {
      teile: document.createDocumentFragment(),
      vorher: blattVorher,
      merk: blattVorherMerk,
      geaendert: blattGeaendert,
      ausgang: blattAusgang,
      nr: blattNr,
      fokus: sheetRoot.contains(a) && a !== sheetRoot ? a : blattFokus && sheetRoot.contains(blattFokus) ? blattFokus : null
    };
    while (sheetRoot.firstChild) {
      t.teile.appendChild(sheetRoot.firstChild);
    }
    blattKnoten = null;
    blattVorher = null;
    blattVorherMerk = null;
    blattGeaendert = false;
    blattAusgang = null;
    blattFokus = null;
    return t;
  }
  function blattZurueck(t) {
    if (!t || !sheetRoot || sheetRoot.firstChild) {
      return false;
    }
    sheetRoot.appendChild(t.teile);
    t.teile = null;
    blattKnoten = sheetRoot.firstElementChild;
    blattVorher = t.vorher;
    blattVorherMerk = t.merk || null;
    blattGeaendert = t.geaendert;
    blattAusgang = t.ausgang;
    blattNr = t.nr;
    zurueckMerken("blatt");
    if (t.fokus && sheetRoot.contains(t.fokus) && !freigabeSichtbar() && !frageEbene() && !(modalWaechter && anrufSichtbar())) {
      blattFokus = t.fokus;
      try {
        t.fokus.focus({
          preventScroll: true
        });
      } catch (e) {}
    }
    blattEinrichten(null);
    return true;
  }
  var FELDER = "input, textarea, select";
  function feldZaehlt(f) {
    var t = String(f.type || "").toLowerCase();
    return !(f.disabled || f.readOnly || t === "hidden" || t === "file" || t === "button" || t === "submit" || t === "reset" || t === "image");
  }
  function feldSchluessel(f, i) {
    var t = String(f.type || "").toLowerCase();
    if (f.id) {
      return "#" + f.id;
    }
    if (f.name) {
      return "n:" + f.name + (t === "radio" || t === "checkbox" ? ":" + f.value : "");
    }
    return "i:" + i;
  }
  function feldWert(f) {
    var t = String(f.type || "").toLowerCase();
    if (t === "checkbox" || t === "radio") {
      return f.checked ? "1" : "0";
    }
    if (f.tagName === "SELECT") {
      return Array.prototype.map.call(f.options, function(o) {
        return o.selected ? "1" : "0";
      }).join("");
    }
    return String(f.value);
  }
  function feldVorgabe(f) {
    var t = String(f.type || "").toLowerCase(), i;
    if (t === "checkbox" || t === "radio") {
      return f.defaultChecked ? "1" : "0";
    }
    if (f.tagName === "SELECT") {
      var o = f.options, n = -1, s = "";
      if (f.multiple) {
        for (i = 0; i < o.length; i++) {
          s += o[i].defaultSelected ? "1" : "0";
        }
        return s;
      }
      for (i = 0; i < o.length; i++) {
        if (o[i].defaultSelected) {
          n = i;
        }
      }
      if (n < 0 && !(f.size > 1)) {
        for (i = 0; i < o.length; i++) {
          if (!o[i].disabled) {
            n = i;
            break;
          }
        }
      }
      for (i = 0; i < o.length; i++) {
        s += i === n ? "1" : "0";
      }
      return s;
    }
    return String(f.defaultValue);
  }
  function ausgangMerken(karte) {
    if (!karte) {
      return;
    }
    if (!blattAusgang) {
      blattAusgang = Object.create(null);
    }
    Array.prototype.forEach.call(karte.querySelectorAll(FELDER), function(f, i) {
      var k = feldSchluessel(f, i);
      if (!(k in blattAusgang)) {
        blattAusgang[k] = feldVorgabe(f);
      }
    });
  }
  function ausgangFeld(f) {
    if (!f || !f.tagName || !/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) || !blattAusgang) {
      return;
    }
    var karte = sheetRoot && sheetRoot.querySelector(".sheet-card");
    if (!karte || !karte.contains(f)) {
      return;
    }
    var k = feldSchluessel(f, Array.prototype.indexOf.call(karte.querySelectorAll(FELDER), f));
    if (!(k in blattAusgang)) {
      blattAusgang[k] = feldWert(f);
    }
  }
  function hatEingaben(karte) {
    return Array.prototype.some.call(karte.querySelectorAll(FELDER), function(f, i) {
      if (!feldZaehlt(f)) {
        return false;
      }
      var k = feldSchluessel(f, i), w = feldWert(f);
      if (blattAusgang && k in blattAusgang) {
        return w !== blattAusgang[k];
      }
      return w !== "" && w !== feldVorgabe(f);
    });
  }
  function entwurf() {
    var karte = sheetRoot && sheetRoot.querySelector(".sheet-card");
    return !!karte && blattGeaendert && hatEingaben(karte);
  }
  function schutzSatz() {
    var k = sheetRoot ? sheetRoot.querySelectorAll("[data-schutz]") : [];
    for (var i = 0; i < k.length; i++) {
      var s = k[i].getAttribute("data-schutz") || "";
      if (s && s !== "1") {
        return s;
      }
    }
    return "";
  }
  function blattHatSchutz() {
    return !!(sheetRoot && sheetRoot.querySelector("[data-schutz]"));
  }
  function blattGeschuetzt() {
    return blattHatSchutz() || entwurf();
  }
  function blattHalten() {
    return sheetOpen() && (blattHatSchutz() || !!frageEbene());
  }
  function frageNoetig() {
    return !!schutzSatz() || entwurf();
  }
  function schliessenGewuenscht(ohneFrage) {
    if (!sheetOpen() || frageEbene()) {
      return;
    }
    var satz = schutzSatz();
    if (!satz && (ohneFrage || !entwurf())) {
      closeSheet();
      return;
    }
    var nr = blattNr;
    frage(satz ? {
      titel: "Hast du alles gesichert?",
      satz: satz,
      ja: "Schließen",
      nein: "Zurück zum Blatt",
      gefahr: true
    } : {
      titel: "Entwurf verwerfen?",
      satz: "Was du in diesem Blatt eingegeben hast, geht verloren.",
      ja: "Verwerfen",
      nein: "Weiter bearbeiten",
      gefahr: true
    }).then(function(ja) {
      if (ja && sheetOpen() && blattNr === nr) {
        closeSheet();
      }
    });
  }
  var frageEnde = null;
  function frage(o) {
    o = o || {};
    if (!designNeu()) {
      return Promise.resolve(window.confirm((o.titel || "") + (o.satz ? "\n\n" + o.satz : "")));
    }
    if (frageEnde) {
      frageEnde(false);
    }
    return new Promise(function(fertig) {
      var vorher = document.activeElement, vorbei = false;
      var ebene = document.createElement("div");
      ebene.className = "n-frage-ebene";
      ebene.innerHTML = '<div class="n-frage" role="alertdialog" aria-modal="true" aria-labelledby="n-frage-titel"' + (o.satz ? ' aria-describedby="n-frage-satz"' : "") + ' tabindex="-1"><h2 class="n-frage-titel" id="n-frage-titel">' + esc(o.titel || "") + "</h2>" + (o.satz ? '<p class="n-frage-satz" id="n-frage-satz">' + esc(o.satz) + "</p>" : "") + '<div class="btn-row"><button type="button" class="btn-ghost" data-frage="nein">' + esc(o.nein || "Abbrechen") + '</button><button type="button" class="btn' + (o.gefahr ? " btn-danger" : "") + '" data-frage="ja">' + esc(o.ja || "Weiter") + "</button></div></div>";
      function ende(ja) {
        if (vorbei) {
          return;
        }
        vorbei = true;
        if (frageEnde === ende) {
          frageEnde = null;
        }
        if (ebene.parentNode) {
          ebene.parentNode.removeChild(ebene);
        }
        modalAbgleichen();
        try {
          if (vorher && vorher.focus && document.contains(vorher)) {
            vorher.focus({
              preventScroll: true
            });
          }
        } catch (e) {}
        fertig(ja);
      }
      ebene.addEventListener("click", function(ev) {
        var k = ev.target.closest ? ev.target.closest("[data-frage]") : null;
        if (k) {
          ende(k.getAttribute("data-frage") === "ja");
        } else if (ev.target === ebene) {
          ende(false);
        }
      });
      ebene.addEventListener("keydown", function(ev) {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          ende(false);
          return;
        }
        if (ev.key !== "Tab") {
          return;
        }
        var k = ebene.querySelectorAll("[data-frage]"), erst = k[0], letzt = k[k.length - 1];
        if (ev.shiftKey && (document.activeElement === erst || document.activeElement === ebene.firstChild)) {
          ev.preventDefault();
          letzt.focus();
        } else if (!ev.shiftKey && document.activeElement === letzt) {
          ev.preventDefault();
          erst.focus();
        }
      });
      frageEnde = ende;
      document.body.appendChild(ebene);
      if (!(history.state && history.state.commons)) {
        zurueckMerken("frage");
      }
      modalAbgleichen();
      try {
        ebene.firstChild.focus({
          preventScroll: true
        });
      } catch (e) {}
    });
  }
  function frageDann(o, tun) {
    frage(o).then(function(ja) {
      if (!ja) {
        return;
      }
      try {
        tun();
      } catch (e) {
        setTimeout(function() {
          throw e;
        }, 0);
      }
    });
    return true;
  }
  var escapeBlase = false;
  window.addEventListener("keydown", function(ev) {
    if (ev.key === "Escape") {
      escapeBlase = !!document.querySelector(".info-blase");
    }
  }, true);
  window.addEventListener("keydown", function(ev) {
    if (!sheetOpen() || ev.defaultPrevented || ev.isComposing || freigabeSichtbar() || frageEbene() || anrufSichtbar()) {
      return;
    }
    var t = ev.target;
    if (t && t.closest && t.closest("#call-overlay")) {
      return;
    }
    var karte = sheetRoot.querySelector(".sheet-card");
    if (!karte) {
      return;
    }
    if (ev.key === "Escape") {
      if (escapeBlase) {
        return;
      }
      ev.preventDefault();
      if (blattFest()) {
        festHinweis();
        return;
      }
      schliessenGewuenscht(false);
      return;
    }
    if (ev.key !== "Tab") {
      return;
    }
    var f = Array.prototype.filter.call(karte.querySelectorAll('a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), audio[controls], video[controls], summary, [contenteditable="true"], [tabindex]'), function(el) {
      var ti = el.getAttribute("tabindex");
      return (ti === null || Number(ti) >= 0) && el.getClientRects().length > 0;
    });
    if (!f.length) {
      ev.preventDefault();
      karte.focus();
      return;
    }
    var erst = f[0], letzt = f[f.length - 1];
    var drin = karte.contains(document.activeElement);
    if (ev.shiftKey && (document.activeElement === erst || document.activeElement === karte || !drin)) {
      ev.preventDefault();
      letzt.focus();
    } else if (!ev.shiftKey && (document.activeElement === letzt || !drin)) {
      ev.preventDefault();
      erst.focus();
    }
  });
  var zug = null;
  var zugKlickBis = 0;
  function wenigBewegung() {
    if (document.documentElement.getAttribute("data-bewegung") === "1") {
      return true;
    }
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }
  function griffEinrichten() {
    if (!window.PointerEvent) {
      return;
    }
    sheetRoot.addEventListener("pointerdown", function(ev) {
      var griff = ev.target && ev.target.closest ? ev.target.closest(".sheet-grip") : null;
      if (!griff || zug || !designNeu() || ev.button !== 0 || frageEbene() || !griff.getClientRects().length) {
        return;
      }
      var karte = griff.closest(".sheet-card");
      if (!karte) {
        return;
      }
      zug = {
        id: ev.pointerId,
        griff: griff,
        karte: karte,
        y0: ev.clientY,
        dy: 0,
        bewegt: false,
        h: karte.getBoundingClientRect().height || 1,
        spur: [ {
          y: ev.clientY,
          t: ev.timeStamp
        } ]
      };
      try {
        griff.setPointerCapture(ev.pointerId);
      } catch (e) {}
      karte.style.transition = "none";
    });
    sheetRoot.addEventListener("pointermove", function(ev) {
      if (!zug || ev.pointerId !== zug.id) {
        return;
      }
      var roh = ev.clientY - zug.y0;
      var dy = roh >= 0 ? roh : -(1 - 1 / (-roh * .55 / 40 + 1)) * 40;
      if (Math.abs(roh) > 4) {
        zug.bewegt = true;
      }
      zug.dy = dy;
      zug.spur.push({
        y: ev.clientY,
        t: ev.timeStamp
      });
      if (zug.spur.length > 8) {
        zug.spur.shift();
      }
      zug.karte.style.transform = "translateY(" + dy.toFixed(1) + "px)";
    });
    function zugEnde(ev) {
      if (!zug || ev.pointerId !== zug.id) {
        return;
      }
      var z = zug;
      zug = null;
      try {
        z.griff.releasePointerCapture(z.id);
      } catch (e) {}
      z.spur.push({
        y: ev.clientY,
        t: ev.timeStamp
      });
      zugKlickBis = z.bewegt && ev.type === "pointerup" ? Date.now() + 400 : 0;
      var letzt = z.spur[z.spur.length - 1], alt = letzt;
      for (var i = z.spur.length - 1; i >= 0; i--) {
        if (letzt.t - z.spur[i].t <= 100) {
          alt = z.spur[i];
        }
      }
      var v = letzt.t > alt.t ? (letzt.y - alt.y) / (letzt.t - alt.t) : 0;
      var karte = z.karte;
      function zurueckFedern() {
        if (!karte.isConnected) {
          return;
        }
        if (wenigBewegung()) {
          karte.style.transition = "";
          karte.style.transform = "";
          return;
        }
        karte.style.transition = "transform var(--n-dauer-blatt, 280ms) var(--n-kurve-feder, ease-out)";
        karte.style.transform = "";
        setTimeout(function() {
          if (karte.isConnected && !zug) {
            karte.style.transition = "";
          }
        }, 450);
      }
      var weg = ev.type === "pointerup" && z.bewegt && z.dy > 0 && (z.dy > z.h * .25 || v > .5);
      if (!weg) {
        zurueckFedern();
        return;
      }
      if (blattFest()) {
        zurueckFedern();
        festHinweis();
        return;
      }
      if (frageNoetig()) {
        zurueckFedern();
        schliessenGewuenscht(false);
        return;
      }
      if (wenigBewegung()) {
        closeSheet();
        return;
      }
      karte.style.transition = "transform var(--n-dauer-raus, 180ms) var(--n-kurve, ease-out)";
      karte.style.transform = "translateY(100%)";
      setTimeout(function() {
        if (karte.isConnected) {
          closeSheet();
        }
      }, 190);
    }
    sheetRoot.addEventListener("pointerup", zugEnde);
    sheetRoot.addEventListener("pointercancel", zugEnde);
    sheetRoot.addEventListener("click", function(ev) {
      if (!zugKlickBis || Date.now() > zugKlickBis) {
        zugKlickBis = 0;
        return;
      }
      zugKlickBis = 0;
      ev.stopImmediatePropagation();
      ev.preventDefault();
    }, true);
  }
  var aktuell = {
    state: null,
    href: ""
  };
  try {
    if (history.state && history.state.commons) {
      history.replaceState(null, "");
    }
    aktuell = {
      state: history.state || null,
      href: location.href
    };
  } catch (e) {}
  function zurueckMerken(art) {
    if (history.state && history.state.commons === art) {
      return;
    }
    try {
      history.pushState({
        commons: art
      }, "");
      aktuell = {
        state: history.state,
        href: location.href
      };
    } catch (e) {}
  }
  function zurueckSchliessen() {
    if (frageEnde) {
      frageEnde(false);
      if (sheetOpen()) {
        zurueckMerken("blatt");
      }
      return true;
    }
    if (sheetOpen()) {
      if (blattFest()) {
        zurueckMerken("blatt");
        festHinweis();
        return true;
      }
      if (frageEbene() || frageNoetig()) {
        zurueckMerken("blatt");
        schliessenGewuenscht(false);
        return true;
      }
      closeSheet();
      return true;
    }
    if (document.body.classList.contains("im-gespraech")) {
      var k = document.querySelector('[data-action="chat-back"]');
      if (k) {
        k.click();
        return true;
      }
    }
    var pz = document.querySelector(".start-panel.offen") ? document.querySelector('[data-action="start-panel-zu"]') : null;
    if (pz) {
      pz.click();
      return true;
    }
    return false;
  }
  window.COMMONS_zurueck = zurueckSchliessen;
  window.addEventListener("hashchange", function() {
    try {
      aktuell = {
        state: history.state || null,
        href: location.href
      };
    } catch (e) {}
    if (frageEnde) {
      frageEnde(false);
    }
  });
  window.addEventListener("popstate", function(ev) {
    var vorher = aktuell;
    aktuell = {
      state: ev.state || null,
      href: location.href
    };
    if (vorher.state && vorher.state.commons && location.href === vorher.href) {
      zurueckSchliessen();
    }
  });
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) {
      return;
    }
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(function() {
      el.classList.remove("show");
    }, 2600);
  }
  function copy(text, okMsg) {
    var done = function() {
      toast(okMsg || "Kopiert.");
    };
    var altWeg = function() {
      var ok = false;
      try {
        var f = document.createElement("textarea");
        f.value = text;
        f.setAttribute("readonly", "");
        f.style.position = "fixed";
        f.style.top = "-1000px";
        f.style.opacity = "0";
        document.body.appendChild(f);
        f.select();
        f.setSelectionRange(0, text.length);
        ok = document.execCommand("copy");
        f.remove();
      } catch (e) {
        ok = false;
      }
      if (ok) {
        done();
      } else {
        toast(text);
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(altWeg);
    } else {
      altWeg();
    }
  }
  var bildSpeicher = {};
  var bildLaeuft = {};
  var bekannt = {};
  var keinBild = {};
  function hat(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }
  function avatar(name, color, wer) {
    var letter = (name || "?").trim().charAt(0).toUpperCase() || "?";
    var grund = "background:" + (color || "var(--green)");
    var nur = '<span class="avatar" style="' + esc(grund) + '">' + esc(letter) + "</span>";
    if (!wer || !wer.id || !/^[0-9a-f-]{36}$/i.test(String(wer.id))) {
      return nur;
    }
    var id = String(wer.id).toLowerCase();
    var stand;
    if (hat(wer, "bild_stand")) {
      stand = wer.bild_stand ? String(wer.bild_stand) : null;
      bekannt[id] = stand;
    } else if (hat(bekannt, id)) {
      stand = bekannt[id];
    }
    if (stand === null) {
      return nur;
    }
    var k = id + "|" + (stand === void 0 ? "?" : stand);
    var da = bildSpeicher[k] || (stand === void 0 ? juengstesBild(id) : "");
    if (keinBild[k] && !da) {
      return nur;
    }
    return '<span class="avatar avatar-bild" data-avatar="' + esc(k) + '" style="' + esc(grund) + '"' + (da ? ' data-hat-bild="1"' : "") + ">" + (da ? '<img src="' + esc(da) + '" alt="">' : esc(letter)) + "</span>";
  }
  function juengstesBild(id) {
    var s = bekannt[id];
    if (s && bildSpeicher[id + "|" + s]) {
      return bildSpeicher[id + "|" + s];
    }
    var ks = Object.keys(bildSpeicher).filter(function(k) {
      return k.indexOf(id + "|") === 0;
    });
    return ks.length ? bildSpeicher[ks[ks.length - 1]] : "";
  }
  function bildVomServer(id) {
    return Api.call("profil_bild", {
      user_id: id
    }).then(function(j) {
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(String(j.bild || ""))) {
        throw new Error("kein Bild");
      }
      var url = "data:" + sichererTyp(j.typ, TYPEN_BILD, "image/webp") + ";base64," + j.bild;
      var st = j.stand ? String(j.stand) : "?";
      if (j.stand) {
        bekannt[id] = st;
      }
      bildSpeicher[id + "|" + st] = url;
      if (Api.bildMerken) {
        Api.bildMerken(id, st, url);
      }
      return url;
    });
  }
  function bildHolen(k) {
    if (bildSpeicher[k]) {
      return Promise.resolve(bildSpeicher[k]);
    }
    if (keinBild[k]) {
      return Promise.resolve("");
    }
    if (bildLaeuft[k]) {
      return bildLaeuft[k];
    }
    var teil = k.split("|");
    var id = teil[0], stand = teil[1];
    var lokal = Api.bildLokal ? Api.bildLokal(id) : Promise.resolve(null);
    bildLaeuft[k] = lokal.then(function(v) {
      if (v && v.url && (stand === "?" || v.stand === stand)) {
        bildSpeicher[k] = v.url;
        return v.url;
      }
      return bildVomServer(id).then(function(url) {
        bildSpeicher[k] = url;
        return url;
      });
    }).catch(function(e) {
      if (/kein bild/i.test(String(e && e.message || ""))) {
        keinBild[k] = true;
        if (stand === "?" && !hat(bekannt, id)) {
          bekannt[id] = null;
        }
      }
      return "";
    }).then(function(url) {
      delete bildLaeuft[k];
      return url;
    });
    return bildLaeuft[k];
  }
  function avatareNachladen() {
    if (!window.Api || !Api.loggedIn || !Api.loggedIn()) {
      return;
    }
    var offen = Array.prototype.slice.call(document.querySelectorAll(".avatar-bild[data-avatar]:not([data-hat-bild]):not([data-dran])"));
    if (!offen.length) {
      return;
    }
    offen.forEach(function(el) {
      el.setAttribute("data-dran", "1");
    });
    var i = 0;
    function weiter() {
      if (i >= offen.length) {
        return;
      }
      var el = offen[i++];
      bildHolen(el.getAttribute("data-avatar")).then(function(url) {
        if (!url || !el.parentNode) {
          el.setAttribute("data-hat-bild", "0");
          return;
        }
        el.setAttribute("data-hat-bild", "1");
        el.innerHTML = '<img src="' + esc(url) + '" alt="">';
      }).then(weiter, weiter);
    }
    weiter();
  }
  var nachladenBald = null;
  if (window.MutationObserver && document.body) {
    new MutationObserver(function() {
      if (nachladenBald) {
        return;
      }
      nachladenBald = setTimeout(function() {
        nachladenBald = null;
        avatareNachladen();
      }, 60);
    }).observe(document.body, {
      childList: true,
      subtree: true
    });
  }
  function avatarVergessen(id) {
    id = String(id).toLowerCase();
    delete bekannt[id];
    Object.keys(bildSpeicher).concat(Object.keys(keinBild)).forEach(function(k) {
      if (k.indexOf(id + "|") === 0) {
        delete bildSpeicher[k];
        delete keinBild[k];
      }
    });
  }
  var PROG_LOGO_WELTEN = {
    "ledger-board": [ "abendrot", "amethyst", "glas", "gold", "hell", "nacht", "ozean", "rubin", "saphir", "silber", "smaragd" ],
    "team-planner": [ "wellegruen", "welleabendrot", "wellegold", "wellerubin", "welleamethyst", "wellesaphir", "wellenacht", "welleozean", "welleglas", "wellesmaragd", "wellesilber", "wellehell", "purgruen", "purabendrot", "purgold", "purrubin", "puramethyst", "pursaphir", "purnacht", "purozean", "purglas", "pursmaragd", "pursilber", "purhell", "zweigruen", "zweiabendrot", "zweigold", "zweirubin", "zweiamethyst", "zweisaphir", "zweinacht", "zweiozean", "zweiglas", "zweismaragd", "zweisilber", "zweihell", "abstraktgruen", "abstraktabendrot", "abstraktgold", "abstraktrubin", "abstraktamethyst", "abstraktsaphir", "abstraktnacht", "abstraktozean", "abstraktglas", "abstraktsmaragd", "abstraktsilber", "abstrakthell" ]
  };
  function progLogoWelt(id) {
    var erlaubt = PROG_LOGO_WELTEN[id];
    if (!erlaubt) {
      return null;
    }
    var w = null;
    try {
      w = window.localStorage.getItem("commons_proglogo:" + id);
    } catch (e) {
      w = null;
    }
    return w && erlaubt.indexOf(w) >= 0 ? w : null;
  }
  var LOGO_BILD_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  function progLogoBild(id) {
    var b = null;
    try {
      b = window.localStorage.getItem("commons_proglogo_bild:" + id);
    } catch (e) {
      b = null;
    }
    return b && b.length <= 48 * 1024 && LOGO_BILD_RE.test(b) ? b : null;
  }
  function progLogoQuelle(id) {
    var w = progLogoWelt(id);
    if (w) {
      return "icons/programme/" + id + "/" + w + ".png";
    }
    return progLogoBild(id) || "icons/programme/" + id + ".png";
  }
  function progLogoMerken(id, welt, bild) {
    if (!id) {
      return;
    }
    var erlaubt = PROG_LOGO_WELTEN[id];
    var neu = erlaubt && typeof welt === "string" && erlaubt.indexOf(welt) >= 0 ? welt : null;
    var neuBild = typeof bild === "string" && bild.length <= 48 * 1024 && LOGO_BILD_RE.test(bild) ? bild : null;
    if (neu === progLogoWelt(id) && neuBild === progLogoBild(id)) {
      return;
    }
    try {
      if (erlaubt) {
        if (neu) {
          window.localStorage.setItem("commons_proglogo:" + id, neu);
        } else {
          window.localStorage.removeItem("commons_proglogo:" + id);
        }
      }
      if (neuBild) {
        window.localStorage.setItem("commons_proglogo_bild:" + id, neuBild);
      } else {
        window.localStorage.removeItem("commons_proglogo_bild:" + id);
      }
    } catch (e) {
      return;
    }
    var quelle = progLogoQuelle(id);
    var bilder = document.querySelectorAll('img[data-prog-logo="' + id + '"]');
    for (var i = 0; i < bilder.length; i++) {
      bilder[i].setAttribute("src", quelle);
    }
  }
  function progLogo(id, cls) {
    var p = typeof Store !== "undefined" && Store.prog ? Store.prog(id) : null;
    var short = p ? p.short : "?";
    var color = p ? p.color : "var(--green)";
    return '<span class="prog-ic prog-ic-img' + (cls ? " " + cls : "") + '" style="background:' + esc(color) + '"><img src="' + esc(progLogoQuelle(id)) + '" alt="" data-prog-logo="' + esc(id) + '" data-fehler="ersatz" data-ersatz="' + esc(short) + '"></span>';
  }
  var PROGRAMM_RAEUME = [ {
    id: "ledger-board",
    name: "Ledger Board"
  }, {
    id: "receipt-capture",
    name: "Receipt Capture"
  }, {
    id: "team-planner",
    name: "Team Planner"
  }, {
    id: "commons-store",
    name: "COMMONS Store"
  }, {
    id: "saldo",
    name: "Saldo"
  } ];
  var PROJEKT_EXTRA = [ {
    id: "commons",
    name: "COMMONS"
  } ];
  function programmeFuer(bereich) {
    return bereich === "projekte" ? PROJEKT_EXTRA.concat(PROGRAMM_RAEUME) : PROGRAMM_RAEUME;
  }
  function programmRaum(id) {
    var l = PROJEKT_EXTRA.concat(PROGRAMM_RAEUME);
    for (var i = 0; i < l.length; i++) {
      if (l[i].id === id) {
        return l[i];
      }
    }
    return null;
  }
  var PROG_AUS_MERK = "commons.programme.aus.v1.";
  var progNeuZeichnen = {};
  function progKonto() {
    try {
      return window.Api && Api.profile && Api.profile.id ? String(Api.profile.id) : "ohne";
    } catch (e) {
      return "ohne";
    }
  }
  function programmeAus(bereich) {
    try {
      var o = JSON.parse(localStorage.getItem(PROG_AUS_MERK + progKonto()) || "{}");
      var l = o && typeof o === "object" && Array.isArray(o[bereich]) ? o[bereich] : [];
      return l.filter(function(x) {
        return !!programmRaum(x);
      });
    } catch (e) {
      return [];
    }
  }
  function programmeAusSetzen(bereich, liste) {
    try {
      var schl = PROG_AUS_MERK + progKonto();
      var o = JSON.parse(localStorage.getItem(schl) || "{}");
      if (!o || typeof o !== "object" || Array.isArray(o)) {
        o = {};
      }
      o[bereich] = liste.filter(function(x) {
        return !!programmRaum(x);
      });
      localStorage.setItem(schl, JSON.stringify(o));
      return true;
    } catch (e) {
      return false;
    }
  }
  function programmeNeuZeichnen(bereich, fn) {
    if (typeof fn === "function") {
      progNeuZeichnen[bereich] = fn;
    }
  }
  function progVerbunden(art) {
    return art === "drin" || art === "aktion";
  }
  function programmeBearbeiten(bereich) {
    if (bereich !== "kassa" && bereich !== "projekte") {
      return;
    }
    var aus = programmeAus(bereich);
    var html = '<div class="kas-blatt prog-bearbeiten"><div class="sheet-title">Programme bearbeiten</div><p class="sheet-sub">' + esc(bereich === "kassa" ? "Welche Kacheln oben in der Kassa stehen." : "Welche Kacheln oben in den Projekten stehen.") + '</p><p class="sub n-feld-hilfe prog-bearbeiten-hilfe">Ausgeblendet heißt nur: die Kachel steht hier nicht. Dein Raum bleibt, wie er ist. Gilt auf diesem Gerät.</p><div class="prog-bearbeiten-liste">' + programmeFuer(bereich).map(function(p) {
      var an = aus.indexOf(p.id) < 0;
      return '<label class="kas-schalter prog-schalter" for="prog-aus-' + esc(p.id) + '">' + progLogo(p.id, "prog-schalter-logo") + '<span class="prog-schalter-text"><span class="prog-schalter-name">' + esc(p.name) + '</span><span class="prog-schalter-stand" id="prog-aus-' + esc(p.id) + '-stand">' + (an ? "sichtbar" : "ausgeblendet") + '</span></span><input type="checkbox" role="switch" id="prog-aus-' + esc(p.id) + '" data-prog-aus="' + esc(p.id) + '"' + (an ? " checked" : "") + ' aria-describedby="prog-aus-' + esc(p.id) + '-stand"></label>';
    }).join("") + '</div></div><div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Fertig</button></div>';
    openSheet(html);
    var root = document.querySelector(".prog-bearbeiten");
    if (!root) {
      return;
    }
    Array.prototype.forEach.call(root.querySelectorAll("input[data-prog-aus]"), function(inp) {
      inp.addEventListener("change", function() {
        var l = [];
        Array.prototype.forEach.call(root.querySelectorAll("input[data-prog-aus]"), function(x) {
          if (!x.checked) {
            l.push(x.getAttribute("data-prog-aus"));
          }
        });
        var st = document.getElementById(inp.id + "-stand");
        if (st) {
          st.textContent = inp.checked ? "sichtbar" : "ausgeblendet";
        }
        if (!programmeAusSetzen(bereich, l)) {
          toast("Auf diesem Gerät lässt sich das gerade nicht merken.");
        }
        if (progNeuZeichnen[bereich]) {
          try {
            progNeuZeichnen[bereich]();
          } catch (e) {}
        }
      });
    });
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", function(e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-prog-bearbeiten]") : null;
      if (!b) {
        return;
      }
      e.preventDefault();
      programmeBearbeiten(b.getAttribute("data-prog-bearbeiten"));
    });
  }
  function programmKacheln(o) {
    var titel = o.titelId || "prog-raeume-titel";
    var bereich = o.bereich === "kassa" || o.bereich === "projekte" ? o.bereich : "";
    var aus = bereich ? programmeAus(bereich) : [];
    var html = '<section class="prog-raeume" aria-labelledby="' + esc(titel) + '"><div class="prog-raeume-kopfzeile"><h2 class="kicker n-gruppe-kopf prog-raeume-kopf" id="' + esc(titel) + '">Programme</h2>' + (bereich ? '<button type="button" class="mini-btn n-schlicht prog-bearbeiten-knopf" data-prog-bearbeiten="' + esc(bereich) + '" aria-label="Programme bearbeiten: Kacheln ein- oder ausblenden">Bearbeiten</button>' : "") + "</div>" + (o.satz ? '<p class="sub prog-raeume-satz">' + esc(o.satz) + "</p>" : "") + '<div class="prog-raeume-raster">';
    var gezeigt = 0, versteckt = 0;
    programmeFuer(bereich).forEach(function(p) {
      var s = o.staende && o.staende[p.id] || {
        text: "",
        art: "laedt"
      };
      var art = /^(drin|warte|aktion|frei|kommt|laedt|fehler)$/.test(String(s.art)) ? s.art : "frei";
      if (aus.indexOf(p.id) >= 0 && art !== "warte" && art !== "aktion") {
        versteckt++;
        return;
      }
      gezeigt++;
      var verb = progVerbunden(art);
      html += '<button type="button" class="prog-raum" data-action="' + esc(o.aktion) + '" data-prog="' + esc(p.id) + '" data-art="' + esc(art) + '" data-verbunden="' + (verb ? "ja" : "nein") + '" aria-label="' + esc(p.name + (verb ? ", verbunden" : "") + ", " + (s.text || "lädt")) + '">' + progLogo(p.id, "prog-raum-logo") + '<span class="prog-raum-text"><span class="prog-raum-name">' + esc(p.name) + '</span><span class="prog-raum-stand">' + esc(s.text || "…") + "</span>" + (verb ? '<span class="prog-raum-verbunden" aria-hidden="true">verbunden</span>' : "") + "</span></button>";
    });
    html += "</div>";
    if (!gezeigt) {
      html += '<p class="sub prog-raeume-leer">Alle Programme sind ausgeblendet. Mit „Bearbeiten“ holst du sie zurück.</p>';
    } else if (versteckt) {
      html += '<p class="sub prog-raeume-versteckt">' + esc(versteckt === 1 ? "1 Programm ausgeblendet." : versteckt + " Programme ausgeblendet.") + "</p>";
    }
    return html + "</section>";
  }
  var AUGE_FELDER = 'input[type="password"]:not([data-auge])';
  var AUGE_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
  var AUGE_AUF = AUGE_SVG + '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var AUGE_ZU = AUGE_SVG + '<path d="M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.6 3.3"/><path d="M6.6 7.6C4 9.4 2.5 12 2.5 12S6 18 12 18c1.9 0 3.5-.6 4.9-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3.5 3.5l17 17"/></svg>';
  var augeNr = 0;
  function augeKnopf(feld) {
    var h = feld && feld.parentNode;
    return h && h.classList && h.classList.contains("pw-feld") ? h.querySelector(".pw-auge") : null;
  }
  function augeBeschriften(knopf, feld) {
    var offen = feld.getAttribute("data-auge") === "auf";
    var wort = feld.getAttribute("data-auge-wort") === "code" ? "Code" : "Passwort";
    knopf.setAttribute("aria-label", wort + (offen ? " verbergen" : " anzeigen"));
    knopf.setAttribute("aria-pressed", offen ? "true" : "false");
    knopf.innerHTML = offen ? AUGE_ZU : AUGE_AUF;
  }
  function feldStellen(feld, fn) {
    var hatteFokus = document.activeElement === feld;
    var von = null, bis = null;
    try {
      von = feld.selectionStart;
      bis = feld.selectionEnd;
    } catch (e) {}
    var wert = feld.value;
    fn();
    if (!hatteFokus) {
      return;
    }
    if (document.activeElement !== feld) {
      try {
        feld.focus({
          preventScroll: true
        });
      } catch (e) {
        try {
          feld.focus();
        } catch (e2) {}
      }
    }
    if (von === null || bis === null) {
      return;
    }
    var setzen = function() {
      if (document.activeElement !== feld || feld.value !== wert) {
        return;
      }
      try {
        feld.setSelectionRange(von, bis);
      } catch (e) {}
    };
    setzen();
    setTimeout(setzen, 0);
  }
  function augeStellen(feld, offen) {
    if (!feld || feld.getAttribute("data-auge") === (offen ? "auf" : "zu")) {
      return;
    }
    feldStellen(feld, function() {
      feld.setAttribute("data-auge", offen ? "auf" : "zu");
      try {
        feld.type = offen ? "text" : "password";
      } catch (e) {}
    });
    var knopf = augeKnopf(feld);
    if (knopf) {
      augeBeschriften(knopf, feld);
    }
  }
  function augeUmschalten(feld) {
    augeStellen(feld, feld.getAttribute("data-auge") !== "auf");
  }
  function augenZu() {
    var offen = document.querySelectorAll('input[data-auge="auf"]');
    for (var i = 0; i < offen.length; i++) {
      augeStellen(offen[i], false);
    }
  }
  function augeSetzen(feld) {
    if (!feld || feld.hasAttribute("data-auge") || !feld.parentNode) {
      return;
    }
    feld.setAttribute("data-auge", "zu");
    if (!feld.id) {
      feld.id = "pw-feld-" + ++augeNr;
    }
    if (!feld.hasAttribute("autocapitalize")) {
      feld.setAttribute("autocapitalize", "none");
    }
    if (!feld.hasAttribute("autocorrect")) {
      feld.setAttribute("autocorrect", "off");
    }
    if (!feld.hasAttribute("spellcheck")) {
      feld.setAttribute("spellcheck", "false");
    }
    var knopf = document.createElement("button");
    knopf.type = "button";
    knopf.className = "pw-auge";
    knopf.setAttribute("aria-controls", feld.id);
    augeBeschriften(knopf, feld);
    var huelle = document.createElement("span");
    huelle.className = "pw-feld";
    var lab = feld.closest ? feld.closest("label") : null;
    if (lab && !lab.parentNode) {
      lab = null;
    }
    if (lab) {
      lab.classList.add("pw-label");
      if (!lab.htmlFor) {
        lab.htmlFor = feld.id;
      }
      if (!feld.hasAttribute("aria-labelledby") && !feld.hasAttribute("aria-label")) {
        var name = lab.querySelector(".pk-label") || lab;
        if (!name.id) {
          name.id = feld.id + "-name";
        }
        feld.setAttribute("aria-labelledby", name.id);
      }
    }
    feldStellen(feld, function() {
      if (lab) {
        lab.parentNode.insertBefore(huelle, lab.nextSibling);
      } else {
        feld.parentNode.insertBefore(huelle, feld);
      }
      huelle.appendChild(feld);
      huelle.appendChild(knopf);
    });
    knopf.addEventListener("pointerdown", function(ev) {
      ev.preventDefault();
    });
    knopf.addEventListener("mousedown", function(ev) {
      ev.preventDefault();
    });
    var start = null;
    knopf.addEventListener("touchstart", function(ev) {
      var t = ev.touches && ev.touches[0];
      start = t ? {
        x: t.clientX,
        y: t.clientY
      } : null;
    }, {
      passive: true
    });
    knopf.addEventListener("touchend", function(ev) {
      var t = ev.changedTouches && ev.changedTouches[0];
      var s = start;
      start = null;
      if (!s || !t || Math.abs(t.clientX - s.x) > 10 || Math.abs(t.clientY - s.y) > 10) {
        return;
      }
      ev.preventDefault();
      augeUmschalten(feld);
    });
    knopf.addEventListener("click", function(ev) {
      ev.preventDefault();
      ev.stopPropagation();
      augeUmschalten(feld);
    });
  }
  function augenSuchen(wurzel) {
    if (!wurzel || wurzel.nodeType !== 1) {
      return;
    }
    if (wurzel.matches && wurzel.matches(AUGE_FELDER)) {
      augeSetzen(wurzel);
      return;
    }
    if (!wurzel.querySelectorAll) {
      return;
    }
    var felder = wurzel.querySelectorAll(AUGE_FELDER);
    for (var i = 0; i < felder.length; i++) {
      augeSetzen(felder[i]);
    }
  }
  if (window.MutationObserver && document.body) {
    new MutationObserver(function(eintraege) {
      for (var i = 0; i < eintraege.length; i++) {
        var neu = eintraege[i].addedNodes;
        for (var j = 0; j < neu.length; j++) {
          augenSuchen(neu[j]);
        }
      }
    }).observe(document.body, {
      childList: true,
      subtree: true
    });
    augenSuchen(document.body);
  }
  document.addEventListener("click", function(ev) {
    var t = ev.target;
    if (!t || !t.closest || t.closest(".pw-auge")) {
      return;
    }
    if (t.closest("button, a[href]")) {
      augenZu();
    }
  }, true);
  document.addEventListener("keydown", function(ev) {
    var t = ev.target;
    if (ev.key === "Enter" && t && t.getAttribute && t.getAttribute("data-auge") === "auf") {
      augeStellen(t, false);
    }
  }, true);
  document.addEventListener("visibilitychange", function() {
    if (document.hidden) {
      augenZu();
    }
  });
  window.addEventListener("pagehide", augenZu);
  var KONTAKTE_MAX = 500;
  var kontaktSpeicher = {
    konto: null,
    liste: {}
  };
  var adressNr = 0;
  function adressDomain() {
    var d = window.Api && Api.mailDomain || window.COMMONS_CONFIG && COMMONS_CONFIG.mailDomain || "commons.post";
    return String(d).toLowerCase();
  }
  function kontoJetzt() {
    return window.Api && Api.profile && Api.profile.id || null;
  }
  function handleAus(x) {
    var h = String(x == null ? "" : x).trim().toLowerCase().replace(/^@/, "");
    if (h.indexOf("@") >= 0) {
      var t = h.split("@");
      if (t.length !== 2 || t[1] !== adressDomain()) {
        return "";
      }
      h = t[0];
    }
    return /^[a-z0-9][a-z0-9._-]{2,19}$/.test(h) && h !== "commons" ? h : "";
  }
  var SCHWACHE_QUELLEN = {
    "post-eingang": true,
    chat: true,
    kalender: true
  };
  function kontakteMerken(quelle, eintraege) {
    var konto = kontoJetzt();
    if (!konto || !eintraege || typeof eintraege.length !== "number") {
      return;
    }
    if (kontaktSpeicher.konto !== konto) {
      kontaktSpeicher = {
        konto: konto,
        liste: {}
      };
    }
    var ich = handleAus(window.Api && Api.profile && Api.profile.handle);
    var l = kontaktSpeicher.liste, zahl = Object.keys(l).length;
    var stark = !Object.prototype.hasOwnProperty.call(SCHWACHE_QUELLEN, String(quelle));
    for (var i = 0; i < eintraege.length; i++) {
      var e = eintraege[i];
      if (!e || typeof e !== "object") {
        continue;
      }
      var h = handleAus(e.handle || e.adresse || e.address);
      if (!h || h === ich) {
        continue;
      }
      var name = String(e.name == null ? "" : e.name).replace(/\s+/g, " ").trim().slice(0, 80);
      if (!Object.prototype.hasOwnProperty.call(l, h)) {
        if (zahl >= KONTAKTE_MAX) {
          continue;
        }
        zahl++;
        l[h] = {
          handle: h,
          name: name,
          stark: stark
        };
      } else {
        if (name) {
          l[h].name = name;
        }
        if (stark) {
          l[h].stark = true;
        }
      }
    }
  }
  function falten(s) {
    s = String(s == null ? "" : s).toLowerCase();
    try {
      s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
    } catch (e) {}
    return s.replace(/ß/g, "ss");
  }
  function adressVorschlaege(text, alle, ohne) {
    var konto = kontoJetzt();
    if (!konto || kontaktSpeicher.konto !== konto) {
      return [];
    }
    var aus = {};
    String(ohne || "").toLowerCase().split(/\s+/).forEach(function(x) {
      if (x) {
        aus[x] = true;
      }
    });
    var q = String(text == null ? "" : text).trim().toLowerCase().replace(/^@/, "");
    if (q.indexOf("@") >= 0) {
      var t = q.split("@");
      if (t.length !== 2 || adressDomain().indexOf(t[1]) !== 0) {
        return [];
      }
      q = t[0];
    }
    if (!q && !alle) {
      return [];
    }
    var fq = falten(q), treffer = [];
    var namen = {};
    Object.keys(kontaktSpeicher.liste).forEach(function(h) {
      var nf = falten(kontaktSpeicher.liste[h].name).replace(/\s+/g, " ").trim();
      if (nf) {
        namen[nf] = (namen[nf] || 0) + 1;
      }
    });
    Object.keys(kontaktSpeicher.liste).forEach(function(h) {
      var k = kontaktSpeicher.liste[h], n = falten(k.name), rang;
      if (aus[h]) {
        return;
      }
      if (!q) {
        rang = 4;
      } else if (h.indexOf(q) === 0) {
        rang = 0;
      } else if (n.indexOf(fq) === 0 || n.indexOf(" " + fq) >= 0) {
        rang = 1;
      } else if (h.indexOf(q) > 0) {
        rang = 2;
      } else if (fq && n.indexOf(fq) > 0) {
        rang = 3;
      } else {
        return;
      }
      treffer.push({
        k: k,
        rang: rang,
        schwach: k.stark ? 0 : 1
      });
    });
    treffer.sort(function(a, b) {
      return a.schwach - b.schwach || a.rang - b.rang || String(a.k.name || a.k.handle).localeCompare(String(b.k.name || b.k.handle), "de") || (a.k.handle < b.k.handle ? -1 : 1);
    });
    return treffer.slice(0, 6).map(function(x) {
      var nf = falten(x.k.name).replace(/\s+/g, " ").trim();
      return {
        handle: x.k.handle,
        name: x.k.name,
        gleich: !!(nf && namen[nf] > 1)
      };
    });
  }
  function adressEndung(feldHtml) {
    if (!designNeu()) {
      return feldHtml;
    }
    return '<span class="n-feld-endung">' + feldHtml + '<span class="n-endung" aria-hidden="true">@' + esc(adressDomain()) + "</span></span>";
  }
  function adressHilfe(feldId) {
    if (!designNeu()) {
      return "";
    }
    return '<p class="n-feld-hilfe" id="' + esc(feldId) + '-hilfe">Nur den Namen tippen, die Endung @' + esc(adressDomain()) + " steht schon da.</p>";
  }
  function adressPlatzhalter(bisher) {
    return designNeu() ? "name" : bisher;
  }
  function beschreibungDazu(feld, id) {
    if (!id || !document.getElementById(id)) {
      return;
    }
    var l = (feld.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    if (l.indexOf(id) < 0) {
      l.push(id);
      feld.setAttribute("aria-describedby", l.join(" "));
    }
  }
  function adressFeldBeleben(feld) {
    if (!feld || feld.__adressfeld || !feld.parentNode || feld.tagName !== "INPUT") {
      return;
    }
    feld.__adressfeld = true;
    var mitVorschlag = feld.getAttribute("data-adressfeld") !== "eigen";
    if (!feld.hasAttribute("autocapitalize")) {
      feld.setAttribute("autocapitalize", "none");
    }
    if (!feld.hasAttribute("autocorrect")) {
      feld.setAttribute("autocorrect", "off");
    }
    if (!feld.hasAttribute("spellcheck")) {
      feld.setAttribute("spellcheck", "false");
    }
    var huelle = feld.parentNode, endung = null;
    if (huelle.classList && (huelle.classList.contains("n-feld-endung") || huelle.classList.contains("field-row"))) {
      for (var c = huelle.firstElementChild; c; c = c.nextElementSibling) {
        if (c.classList.contains("n-endung") || c.classList.contains("addr-suffix")) {
          endung = c;
          break;
        }
      }
    }
    if (!feld.id) {
      feld.id = "adressfeld-" + ++adressNr;
    }
    beschreibungDazu(feld, feld.id + "-hilfe");
    function endungStellen() {
      if (!endung) {
        return;
      }
      var ganz = String(feld.value || "").indexOf("@") >= 0;
      if (endung.hidden !== ganz) {
        endung.hidden = ganz;
      }
    }
    try {
      var d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      if (d && d.get && d.set) {
        Object.defineProperty(feld, "value", {
          configurable: true,
          get: function() {
            return d.get.call(this);
          },
          set: function(w) {
            d.set.call(this, w);
            endungStellen();
          }
        });
      }
    } catch (e) {}
    feld.addEventListener("input", endungStellen);
    feld.addEventListener("change", endungStellen);
    endungStellen();
    if (huelle.classList && huelle.classList.contains("n-feld-endung")) {
      var insFeld = function(ev) {
        if (ev.target === feld) {
          return;
        }
        if (ev.type === "mousedown") {
          ev.preventDefault();
        }
        try {
          feld.focus();
        } catch (e) {}
      };
      huelle.addEventListener("mousedown", insFeld);
      huelle.addEventListener("click", insFeld);
    }
    if (!mitVorschlag) {
      return;
    }
    var lbId = feld.id + "-vorschlaege";
    var liste = document.createElement("div");
    liste.id = lbId;
    liste.className = "sl-vorschlag n-adress-vorschlag";
    liste.setAttribute("role", "listbox");
    liste.setAttribute("aria-label", "Vorschläge aus deinen Kontakten");
    var stand = {
      vs: [],
      aktiv: -1,
      still: false
    };
    feld.setAttribute("role", "combobox");
    feld.setAttribute("aria-autocomplete", "list");
    feld.setAttribute("aria-expanded", "false");
    function anker() {
      return feld.closest("[data-adress-anker]") || feld.closest("label") || (huelle.classList && huelle.classList.contains("n-feld-endung") ? huelle : feld);
    }
    function offen() {
      return !!liste.parentNode;
    }
    function zu() {
      stand.vs = [];
      stand.aktiv = -1;
      if (liste.parentNode) {
        liste.parentNode.removeChild(liste);
      }
      feld.setAttribute("aria-expanded", "false");
      feld.removeAttribute("aria-activedescendant");
      feld.removeAttribute("aria-controls");
    }
    function zeichnen() {
      liste.textContent = "";
      stand.vs.forEach(function(k, i) {
        var o = document.createElement("div");
        o.id = lbId + "-" + i;
        o.className = "sl-vorschlag-eintrag" + (i === stand.aktiv ? " aktiv" : "");
        o.setAttribute("role", "option");
        o.setAttribute("aria-selected", i === stand.aktiv ? "true" : "false");
        var n = document.createElement("span");
        n.className = "sl-vorschlag-name";
        var z = document.createElement("span");
        z.className = "sl-vorschlag-zusatz";
        if (k.gleich) {
          n.textContent = k.handle + "@" + adressDomain();
          z.textContent = (k.name || k.handle) + " · Name doppelt";
        } else {
          n.textContent = k.name || k.handle;
          z.textContent = k.handle + "@" + adressDomain();
        }
        o.appendChild(n);
        o.appendChild(z);
        o.addEventListener("mousedown", function(ev) {
          ev.preventDefault();
        });
        o.addEventListener("click", function(ev) {
          ev.preventDefault();
          nehmen(i);
        });
        liste.appendChild(o);
      });
      if (!liste.parentNode) {
        var a = anker();
        if (!a.parentNode) {
          return;
        }
        a.parentNode.insertBefore(liste, a.nextSibling);
      }
      feld.setAttribute("aria-expanded", "true");
      feld.setAttribute("aria-controls", lbId);
      if (stand.aktiv >= 0) {
        feld.setAttribute("aria-activedescendant", lbId + "-" + stand.aktiv);
        var gew = document.getElementById(lbId + "-" + stand.aktiv);
        if (gew && gew.scrollIntoView) {
          try {
            gew.scrollIntoView({
              block: "nearest"
            });
          } catch (e) {}
        }
      } else {
        feld.removeAttribute("aria-activedescendant");
      }
    }
    function suchen(alle) {
      var w = String(feld.value || "");
      var vs = adressVorschlaege(w, alle && !w.trim(), feld.getAttribute("data-adress-ohne"));
      var h = handleAus(w);
      if (vs.length === 1 && h && vs[0].handle === h) {
        vs = [];
      }
      if (!vs.length) {
        zu();
        return;
      }
      stand.vs = vs;
      if (stand.aktiv >= vs.length) {
        stand.aktiv = -1;
      }
      zeichnen();
    }
    function nehmen(i) {
      var k = stand.vs[i];
      if (!k) {
        return;
      }
      stand.still = true;
      feld.value = endung ? k.handle : k.handle + "@" + adressDomain();
      try {
        feld.dispatchEvent(new Event("input", {
          bubbles: true
        }));
      } catch (e) {}
      stand.still = false;
      zu();
      try {
        feld.focus();
        var ende = feld.value.length;
        feld.setSelectionRange(ende, ende);
      } catch (e) {}
    }
    feld.addEventListener("input", function() {
      if (stand.still) {
        return;
      }
      stand.aktiv = -1;
      suchen(false);
    });
    feld.addEventListener("blur", function() {
      if (!offen()) {
        return;
      }
      var erledigt = false;
      var schliessen = function() {
        if (erledigt) {
          return;
        }
        erledigt = true;
        document.removeEventListener("click", nachKlick, true);
        if (document.activeElement !== feld) {
          zu();
        }
      };
      var nachKlick = function() {
        setTimeout(schliessen, 0);
      };
      document.addEventListener("click", nachKlick, true);
      setTimeout(schliessen, 1500);
    });
    huelle.addEventListener("keydown", function(ev) {
      if (ev.target !== feld || ev.isComposing || ev.altKey || ev.ctrlKey || ev.metaKey) {
        return;
      }
      var k = ev.key;
      if (k === "ArrowDown" || k === "ArrowUp") {
        if (!offen()) {
          stand.aktiv = -1;
          suchen(true);
          if (!offen()) {
            return;
          }
          stand.aktiv = k === "ArrowDown" ? 0 : stand.vs.length - 1;
        } else {
          var n = stand.vs.length;
          stand.aktiv = k === "ArrowDown" ? (stand.aktiv + 1) % n : stand.aktiv <= 0 ? n - 1 : stand.aktiv - 1;
        }
        ev.preventDefault();
        ev.stopPropagation();
        zeichnen();
        return;
      }
      if (!offen()) {
        return;
      }
      if (k === "Enter") {
        if (stand.aktiv >= 0) {
          ev.preventDefault();
          ev.stopPropagation();
          nehmen(stand.aktiv);
          return;
        }
        zu();
        return;
      }
      if (k === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        zu();
        return;
      }
      if (k === "Tab") {
        zu();
      }
    }, true);
  }
  function adressenSuchen(wurzel) {
    if (!wurzel || wurzel.nodeType !== 1) {
      return;
    }
    if (wurzel.matches && wurzel.matches("input[data-adressfeld]")) {
      adressFeldBeleben(wurzel);
      return;
    }
    if (!wurzel.querySelectorAll) {
      return;
    }
    var felder = wurzel.querySelectorAll("input[data-adressfeld]");
    for (var i = 0; i < felder.length; i++) {
      adressFeldBeleben(felder[i]);
    }
  }
  if (window.MutationObserver && document.body) {
    new MutationObserver(function(eintraege) {
      for (var i = 0; i < eintraege.length; i++) {
        var neu = eintraege[i].addedNodes;
        for (var j = 0; j < neu.length; j++) {
          adressenSuchen(neu[j]);
        }
      }
    }).observe(document.body, {
      childList: true,
      subtree: true
    });
    adressenSuchen(document.body);
  }
  var ANSICHT = "commons.ansicht.v1";
  function ansichtLesen() {
    try {
      var o = JSON.parse(localStorage.getItem(ANSICHT) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }
  function merken(k, w) {
    var o = ansichtLesen();
    if (w === void 0 || w === null) {
      delete o[k];
    } else {
      o[k] = {
        w: w,
        t: Date.now()
      };
    }
    var keys = Object.keys(o);
    if (keys.length > 300) {
      keys.sort(function(a, b) {
        return (o[a].t || 0) - (o[b].t || 0);
      }).slice(0, keys.length - 300).forEach(function(x) {
        delete o[x];
      });
    }
    try {
      localStorage.setItem(ANSICHT, JSON.stringify(o));
    } catch (e) {}
  }
  function gemerkt(k, ersatz, hoechstensMs) {
    var e = ansichtLesen()[k];
    if (!e || typeof e !== "object" || !("w" in e)) {
      return ersatz;
    }
    if (hoechstensMs && Date.now() - (e.t || 0) > hoechstensMs) {
      return ersatz;
    }
    return e.w;
  }
  return {
    merken: merken,
    gemerkt: gemerkt,
    MONTHS: MONTHS,
    MONTHS_SHORT: MONTHS_SHORT,
    WEEKDAYS: WEEKDAYS,
    eurP: eurP,
    eurS: eurS,
    eurS0: eurS0,
    numS0: numS0,
    pct1: pct1,
    pct1o: pct1o,
    esc: esc,
    fmtTime: fmtTime,
    head: head,
    sichererTyp: sichererTyp,
    TYPEN_BILD: TYPEN_BILD,
    initSheet: initSheet,
    openSheet: openSheet,
    closeSheet: closeSheet,
    sheetOpen: sheetOpen,
    modalAbgleichen: modalAbgleichen,
    modalOffen: modalOffen,
    schliessenGewuenscht: schliessenGewuenscht,
    frage: frage,
    frageDann: frageDann,
    blattBeiseite: blattBeiseite,
    blattZurueck: blattZurueck,
    blattGeschuetzt: blattGeschuetzt,
    blattHalten: blattHalten,
    blattFest: blattFest,
    festHinweis: festHinweis,
    zurueckMerken: zurueckMerken,
    toast: toast,
    copy: copy,
    avatar: avatar,
    progLogo: progLogo,
    progLogoQuelle: progLogoQuelle,
    progLogoMerken: progLogoMerken,
    avatareNachladen: avatareNachladen,
    avatarVergessen: avatarVergessen,
    adressEndung: adressEndung,
    adressHilfe: adressHilfe,
    adressPlatzhalter: adressPlatzhalter,
    kontakteMerken: kontakteMerken,
    adressVorschlaege: adressVorschlaege,
    PROGRAMM_RAEUME: PROGRAMM_RAEUME,
    programmRaum: programmRaum,
    programmeFuer: programmeFuer,
    programmKacheln: programmKacheln,
    programmeAus: programmeAus,
    programmeAusSetzen: programmeAusSetzen,
    programmeBearbeiten: programmeBearbeiten,
    programmeNeuZeichnen: programmeNeuZeichnen
  };
}();
