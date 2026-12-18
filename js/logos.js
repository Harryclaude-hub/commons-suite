"use strict";

var Logos = function() {
  var MERK = "commons.logo.v1";
  var PROFIL = "commons.profile.v1";
  var STANDARD = "smaragd";
  var GRUND_SVG = "icons/icon.svg";
  var GRUND_180 = "icons/icon-180.png";
  var GRUND_MANIFEST = "manifest.webmanifest";
  var HOECHSTENS_KONTEN = 12;
  var VARIANTEN = [ [ "smaragd", "Original", "Grünes A mit Licht und Funken" ], [ "klassisch", "Klassisch", "Das bisherige COMMONS-A" ], [ "gold", "Gold", "Warm, wie poliertes Metall" ], [ "saphir", "Saphir", "Tiefes Blau" ], [ "rubin", "Rubin", "Kräftiges Rot" ], [ "amethyst", "Amethyst", "Violett nach Pink" ], [ "silber", "Silber", "Graphit und Silber" ], [ "ozean", "Ozean", "Türkis nach Himmelblau" ], [ "abendrot", "Abendrot", "Orange nach Rot" ], [ "glas", "Glas", "Gespiegelt, glänzend" ], [ "hell", "Hell", "Grünes A auf Weiß" ], [ "nacht", "Nacht", "Mitternachtsblau mit Pink" ] ];
  function gueltig(id) {
    for (var i = 0; i < VARIANTEN.length; i++) {
      if (VARIANTEN[i][0] === id) {
        return true;
      }
    }
    return false;
  }
  function svg(id) {
    return id === STANDARD || !gueltig(id) ? GRUND_SVG : "icons/logos/" + id + ".svg";
  }
  function png180(id) {
    return id === STANDARD || !gueltig(id) ? GRUND_180 : "icons/logos/" + id + "-180.png";
  }
  function manifest(id) {
    return id === STANDARD || !gueltig(id) ? GRUND_MANIFEST : "manifest-" + id + ".webmanifest";
  }
  function name(id) {
    for (var i = 0; i < VARIANTEN.length; i++) {
      if (VARIANTEN[i][0] === id) {
        return VARIANTEN[i][1];
      }
    }
    return id;
  }
  function konto() {
    try {
      if (typeof Api !== "undefined" && Api) {
        var p = Api.profile;
        if (p && p.id) {
          return String(p.id);
        }
        if (typeof Api.loggedIn === "function" && !Api.loggedIn()) {
          return "";
        }
      }
    } catch (e) {}
    try {
      var roh = localStorage.getItem(PROFIL);
      var pr = roh ? JSON.parse(roh) : null;
      return pr && pr.id ? String(pr.id) : "";
    } catch (e) {
      return "";
    }
  }
  function lesenAlles() {
    var d = null;
    try {
      d = JSON.parse(localStorage.getItem(MERK) || "null");
    } catch (e) {
      d = null;
    }
    if (!d || typeof d !== "object") {
      d = {};
    }
    if (!d.konten || typeof d.konten !== "object") {
      d.konten = {};
    }
    return d;
  }
  function aktuell() {
    var d = lesenAlles();
    var k = konto();
    var id = k ? d.konten[k] : d.geraet;
    return gueltig(id) ? id : STANDARD;
  }
  function setzen(id) {
    if (!gueltig(id)) {
      return false;
    }
    var d = lesenAlles();
    var k = konto();
    if (k) {
      delete d.konten[k];
      d.konten[k] = id;
      var alle = Object.keys(d.konten);
      while (alle.length > HOECHSTENS_KONTEN) {
        delete d.konten[alle.shift()];
      }
    }
    d.geraet = id;
    try {
      localStorage.setItem(MERK, JSON.stringify(d));
    } catch (e) {}
    entwurf = null;
    anwenden(id);
    neuZeichnen();
    return true;
  }
  var BILDER = 'img[src="' + GRUND_SVG + '"]:not([data-logo-fest]),img[src^="icons/logos/"]:not([data-logo-fest])';
  var jetzt = STANDARD;
  var entwurf = null;
  var beobachter = null;
  function bildSetzen(img) {
    var soll = svg(jetzt);
    if (img.getAttribute("src") !== soll) {
      img.setAttribute("src", soll);
    }
  }
  function bilderIn(knoten) {
    if (!knoten || knoten.nodeType !== 1) {
      return;
    }
    if (knoten.matches && knoten.matches(BILDER)) {
      bildSetzen(knoten);
      return;
    }
    if (knoten.querySelectorAll) {
      var liste = knoten.querySelectorAll(BILDER);
      for (var i = 0; i < liste.length; i++) {
        bildSetzen(liste[i]);
      }
    }
  }
  function linkSetzen(rel, href) {
    var alt = document.querySelector('link[rel="' + rel + '"]');
    if (!alt) {
      return;
    }
    if (alt.getAttribute("href") === href) {
      return;
    }
    var neu = alt.cloneNode(false);
    neu.setAttribute("href", href);
    alt.parentNode.replaceChild(neu, alt);
  }
  function beobachten(an) {
    if (an && !beobachter && typeof MutationObserver !== "undefined" && document.documentElement) {
      beobachter = new MutationObserver(function(aenderungen) {
        for (var i = 0; i < aenderungen.length; i++) {
          var neu = aenderungen[i].addedNodes;
          for (var j = 0; j < neu.length; j++) {
            bilderIn(neu[j]);
          }
        }
      });
      beobachter.observe(document.documentElement, {
        childList: true,
        subtree: true
      });
    } else if (!an && beobachter) {
      beobachter.disconnect();
      beobachter = null;
    }
  }
  function anwenden(id) {
    var vorher = jetzt;
    jetzt = gueltig(id) ? id : aktuell();
    try {
      document.documentElement.setAttribute("data-logo", jetzt);
    } catch (e) {}
    linkSetzen("icon", svg(jetzt));
    linkSetzen("apple-touch-icon", png180(jetzt));
    linkSetzen("manifest", manifest(jetzt));
    bilderIn(document.documentElement);
    beobachten(jetzt !== STANDARD);
    if (jetzt !== vorher) {
      entwurf = null;
      neuZeichnen();
    }
    markieren();
    windowsMelden();
  }
  var gemeldet = null;
  function windowsMelden() {
    try {
      var h = typeof Api !== "undefined" && Api ? Api.huelle : null;
      if (!h || !h.da || h.art !== "windows" || typeof h.melden !== "function") {
        return;
      }
      if (!gueltig(jetzt) || gemeldet === jetzt) {
        return;
      }
      gemeldet = jetzt;
      h.melden("logo:" + jetzt);
    } catch (e) {}
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function(c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    });
  }
  function gezeigt() {
    return entwurf && gueltig(entwurf) ? entwurf : jetzt;
  }
  function standText(offen) {
    return offen ? "Noch nicht gespeichert. Gespeichert ist <b>" + esc(name(jetzt)) + "</b>." : "Gespeichert: <b>" + esc(name(jetzt)) + "</b>. Tippe ein Logo an, um es erst anzusehen.";
  }
  function waehlerInnen() {
    var zeige = gezeigt();
    var offen = zeige !== jetzt;
    return '<div class="logo-wahl" role="group" aria-label="COMMONS-Logo wählen">' + VARIANTEN.map(function(v) {
      var an = v[0] === zeige;
      return '<button type="button" class="logo-wahl-knopf" data-logo-wahl="' + esc(v[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"' + (v[0] === jetzt ? ' data-logo-gespeichert="1"' : "") + ' title="' + esc(v[1] + ": " + v[2]) + '"><img class="logo-wahl-bild" src="' + esc(svg(v[0])) + '" alt="" width="48" height="48" data-logo-fest><span class="logo-wahl-name">' + esc(v[1]) + "</span>" + (v[0] === jetzt ? '<span class="logo-wahl-marke">gespeichert</span>' : "") + "</button>";
    }).join("") + "</div>" + (jetzt !== STANDARD ? '<div class="logo-original-reihe"><button type="button" class="btn-ghost logo-original-knopf" data-logo-original><img class="logo-original-bild" src="' + esc(GRUND_SVG) + '" alt="" width="24" height="24" data-logo-fest>Original-Logo zurückholen</button></div>' : "") + '<div class="logo-probe" aria-label="So sieht es aus"><div class="logo-probe-titel">So sieht es aus' + (offen ? ": " + esc(name(zeige)) + " (Vorschau)" : "") + '</div><div class="logo-probe-reihe"><figure class="logo-probe-teil"><span class="logo-probe-kopf"><img src="' + esc(svg(zeige)) + '" alt="" width="26" height="26" data-logo-fest data-logo-probe><b>COMMONS</b></span><figcaption>Kopfzeile</figcaption></figure><figure class="logo-probe-teil"><span class="logo-probe-tab"><img src="' + esc(svg(zeige)) + '" alt="" width="16" height="16" data-logo-fest data-logo-probe><b>COMMONS</b></span><figcaption>Browser-Tab</figcaption></figure><figure class="logo-probe-teil"><span class="logo-probe-app"><img src="' + esc(svg(zeige)) + '" alt="" width="52" height="52" data-logo-fest data-logo-probe></span><figcaption>App-Symbol</figcaption></figure></div></div><div class="logo-speichern-reihe"><p class="sub logo-stand" id="logo-stand-satz" aria-live="polite">' + standText(offen) + '</p><button type="button" class="btn btn-small" data-logo-speichern aria-describedby="logo-stand-satz"' + (offen ? "" : " disabled") + '>Änderung speichern</button><button type="button" class="btn-ghost" data-logo-verwerfen aria-describedby="logo-stand-satz"' + (offen ? "" : " disabled") + ">Verwerfen</button></div>" + anleitungHtml();
  }
  function windowsStelltUm() {
    var m = null;
    try {
      m = /COMMONS-Windows\/(\d+)\.(\d+)/.exec(navigator.userAgent || "");
    } catch (e) {
      m = null;
    }
    if (!m) {
      return false;
    }
    var gross = parseInt(m[1], 10), klein = parseInt(m[2], 10);
    return gross > 1 || gross === 1 && klein >= 1;
  }
  function geraet() {
    var h = null;
    try {
      h = typeof Api !== "undefined" && Api && Api.huelle ? Api.huelle : null;
    } catch (e) {
      h = null;
    }
    if (h && h.da) {
      return h.art === "windows" && windowsStelltUm() ? "app-windows" : "app";
    }
    var ua = "", ios = false, installiert = false;
    try {
      ua = navigator.userAgent || "";
      ios = /iPhone|iPad|iPod/.test(ua) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
      installiert = !!(navigator.standalone || window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    } catch (e) {}
    if (ios) {
      return installiert ? "ios-app" : "ios-safari";
    }
    if (/Android/.test(ua)) {
      return installiert ? "android-app" : "android-browser";
    }
    return installiert ? "pc-app" : "pc-browser";
  }
  var WALLET = "Hast du in COMMONS eine Wallet: erst die Wiederherstellungswörter bereitlegen.";
  var ANLEITUNG = {
    "ios-app": [ "Neues Logo auf den Home-Bildschirm (iPhone)", [ "Ein schon abgelegtes Symbol ändert das iPhone nie von selbst. Das neue Symbol nimmt es aus Safari.", "In <b>Safari</b> COMMONS öffnen, anmelden, Profil, Gestaltung, Logo wählen und „Änderung speichern“.", "Dort Teilen, „Zum Home-Bildschirm“.", "Erst danach das alte Symbol lange drücken, „App entfernen“. Achtung: Das löscht alles, was COMMONS nur in dieser alten App gespeichert hat. " + WALLET ] ],
    "ios-safari": [ "Neues Logo auf den Home-Bildschirm (iPhone)", [ "Jetzt Teilen, „Zum Home-Bildschirm“: das neue Symbol zeigt dein gespeichertes Logo.", "Liegt schon ein altes COMMONS dort: das alte lange drücken, „App entfernen“. Achtung: Das löscht alles, was COMMONS nur in der alten App gespeichert hat. " + WALLET ] ],
    "android-app": [ "Neues Logo aufs App-Symbol (Android)", [ "Chrome holt das neue Symbol meist von selbst, wenn du die App öffnest (höchstens etwa einmal am Tag) und fragt dann nach.", "Sofort geht es so: Symbol lange drücken, „Deinstallieren“. Dann in Chrome COMMONS öffnen, Menü ⋮, „App installieren“. " + WALLET ] ],
    "android-browser": [ "Neues Logo aufs App-Symbol (Android)", [ "Installierst du COMMONS jetzt (Menü ⋮, „App installieren“), bekommt die App dein Logo.", "Ein schon installiertes COMMONS holt es meist beim nächsten Öffnen (Chrome fragt nach), sicher ist deinstallieren und neu installieren." ] ],
    "pc-app": [ "Neues Logo in Taskleiste und Startmenü (PC)", [ "Chrome oder Edge holt das neue Symbol meist beim nächsten Start der App (höchstens etwa einmal am Tag) und fragt dann nach.", "Sofort geht es so: in der App oben ⋮, „COMMONS deinstallieren“, das Häkchen „Daten löschen“ dabei <b>nicht</b> setzen. Dann im Browser COMMONS öffnen, „App installieren“ und wieder an die Taskleiste anheften." ] ],
    "pc-browser": [ "Neues Logo aufs App-Symbol (PC)", [ "Favicon und Kopfzeile wechseln sofort. Installierst du COMMONS jetzt („App installieren“), bekommt die App dein Logo.", "Eine schon installierte COMMONS-App holt es meist beim nächsten Start (mit Rückfrage), sicher ist deinstallieren und neu installieren (Häkchen „Daten löschen“ nicht setzen)." ] ],
    app: [ "Deine COMMONS-App", [ "Die eigene COMMONS-App (Windows, Android oder iPhone) behält ihr Symbol. Das Logo gilt hier für Kopfzeile und Favicon." ] ],
    "app-windows": [ "Deine COMMONS-App für Windows", [ "Die Windows-App stellt ihr Symbol (Taskleiste, Startmenü, Desktop) selbst um, sobald du „Änderung speichern“ drückst. Fenster und Infobereich wechseln sofort.", "Zeigt Windows irgendwo noch das alte Bild, liegt das am Symbol-Zwischenspeicher von Windows: einmal abmelden und neu anmelden, dann ist das neue Bild überall." ] ]
  };
  var geradeGespeichert = false;
  function anleitungHtml() {
    var a = ANLEITUNG[geraet()] || ANLEITUNG["pc-browser"];
    return '<div class="logo-anleitung' + (geradeGespeichert ? " frisch" : "") + '" data-logo-anleitung><div class="logo-anleitung-titel">' + esc(a[0]) + "</div><ol>" + a[1].map(function(s) {
      return "<li>" + s + "</li>";
    }).join("") + "</ol></div>";
  }
  function waehlerHtml() {
    return '<div class="logo-waehler" data-logo-waehler>' + waehlerInnen() + "</div>";
  }
  function neuZeichnen(fokusSel) {
    var boxen;
    try {
      boxen = document.querySelectorAll("[data-logo-waehler]");
    } catch (e) {
      return;
    }
    for (var i = 0; i < boxen.length; i++) {
      boxen[i].innerHTML = waehlerInnen();
      if (fokusSel) {
        var el = boxen[i].querySelector(fokusSel);
        if (el && !el.disabled) {
          try {
            el.focus();
          } catch (e) {}
        }
      }
    }
  }
  function vorschauNachziehen() {
    var boxen;
    try {
      boxen = document.querySelectorAll("[data-logo-waehler]");
    } catch (e) {
      return;
    }
    var zeige = gezeigt();
    var offen = zeige !== jetzt;
    markieren();
    for (var i = 0; i < boxen.length; i++) {
      var b = boxen[i];
      var titel = b.querySelector(".logo-probe-titel");
      if (titel) {
        titel.textContent = "So sieht es aus" + (offen ? ": " + name(zeige) + " (Vorschau)" : "");
      }
      var bilder = b.querySelectorAll("img[data-logo-probe]");
      for (var j = 0; j < bilder.length; j++) {
        if (bilder[j].getAttribute("src") !== svg(zeige)) {
          bilder[j].setAttribute("src", svg(zeige));
        }
      }
      var stand = b.querySelector(".logo-stand");
      if (stand) {
        stand.innerHTML = standText(offen);
      }
      var anl = b.querySelector("[data-logo-anleitung]");
      if (anl && !geradeGespeichert) {
        anl.classList.remove("frisch");
      }
      var sp = b.querySelector("[data-logo-speichern]");
      var vw = b.querySelector("[data-logo-verwerfen]");
      if (sp) {
        sp.disabled = !offen;
      }
      if (vw) {
        vw.disabled = !offen;
      }
    }
  }
  function markieren() {
    var knoepfe;
    try {
      knoepfe = document.querySelectorAll("[data-logo-wahl]");
    } catch (e) {
      return;
    }
    var zeige = gezeigt();
    for (var i = 0; i < knoepfe.length; i++) {
      knoepfe[i].setAttribute("aria-pressed", knoepfe[i].getAttribute("data-logo-wahl") === zeige ? "true" : "false");
    }
  }
  function klick(ev) {
    var t = ev && ev.target && ev.target.closest ? ev.target : null;
    if (!t) {
      return false;
    }
    var wahl = t.closest("[data-logo-wahl]");
    if (wahl) {
      var id = wahl.getAttribute("data-logo-wahl");
      if (!gueltig(id)) {
        return true;
      }
      entwurf = id === jetzt ? null : id;
      geradeGespeichert = false;
      vorschauNachziehen();
      return true;
    }
    if (t.closest("[data-logo-speichern]")) {
      if (entwurf && gueltig(entwurf) && entwurf !== jetzt) {
        var neu = entwurf;
        geradeGespeichert = true;
        setzen(neu);
        try {
          var knopf = document.querySelector('[data-logo-waehler] [data-logo-wahl="' + neu + '"]');
          if (knopf) {
            knopf.focus();
          }
        } catch (e) {}
        try {
          if (window.UI && UI.toast) {
            UI.toast("Logo gespeichert: " + name(neu) + (geraet() === "app-windows" ? ". Die App stellt ihr Symbol um." : ". Fürs App-Symbol: Anleitung darunter."));
          }
        } catch (e) {}
      }
      return true;
    }
    if (t.closest("[data-logo-original]")) {
      if (jetzt !== STANDARD) {
        geradeGespeichert = true;
        setzen(STANDARD);
        try {
          var orig = document.querySelector('[data-logo-waehler] [data-logo-wahl="' + STANDARD + '"]');
          if (orig) {
            orig.focus();
          }
        } catch (e) {}
        try {
          if (window.UI && UI.toast) {
            UI.toast("Original-Logo ist zurück.");
          }
        } catch (e) {}
      }
      return true;
    }
    if (t.closest("[data-logo-verwerfen]")) {
      var war = entwurf;
      entwurf = null;
      vorschauNachziehen();
      if (war) {
        try {
          var gesp = document.querySelector('[data-logo-waehler] [data-logo-wahl="' + jetzt + '"]');
          if (gesp) {
            gesp.focus();
          }
        } catch (e) {}
      }
      return true;
    }
    return false;
  }
  function waehlerBinden(wurzel) {
    if (!wurzel || wurzel.getAttribute("data-logo-gebunden") === "1") {
      return;
    }
    wurzel.setAttribute("data-logo-gebunden", "1");
    wurzel.addEventListener("click", klick);
  }
  anwenden();
  function anApiHaengen() {
    try {
      if (typeof Api !== "undefined" && Api && typeof Api.on === "function") {
        Api.on("me", function() {
          anwenden();
        });
        Api.on("auth-lost", function() {
          anwenden();
        });
      }
    } catch (e) {}
    anwenden();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", anApiHaengen);
  } else {
    anApiHaengen();
  }
  try {
    document.addEventListener("click", klick);
  } catch (e) {}
  function andereWahl(ev) {
    var t = ev && ev.target && ev.target.closest ? ev.target : null;
    if (t && t.closest("[data-ds], [data-ds-zurueck], [data-ds-farbe]")) {
      geradeGespeichert = false;
    }
  }
  try {
    document.addEventListener("click", andereWahl, true);
    document.addEventListener("change", andereWahl, true);
  } catch (e) {}
  try {
    window.addEventListener("storage", function(ev) {
      if (ev.key === MERK || ev.key === PROFIL) {
        anwenden();
      }
    });
  } catch (e) {}
  return {
    VARIANTEN: VARIANTEN,
    STANDARD: STANDARD,
    aktuell: function() {
      return jetzt;
    },
    setzen: setzen,
    anwenden: function() {
      anwenden();
    },
    svg: svg,
    png180: png180,
    manifest: manifest,
    entwurf: function() {
      return entwurf;
    },
    waehlerHtml: waehlerHtml,
    waehlerBinden: waehlerBinden,
    klick: klick
  };
}();
