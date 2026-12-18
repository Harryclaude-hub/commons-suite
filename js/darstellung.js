"use strict";

var Darstellung = function() {
  var MERK = "commons.darstellung";
  var WAHL = {
    design: [ [ "neu", "Neu", "Ruhig und klar, nach Apples Regeln" ], [ "bisher", "Bisher", "COMMONS wie vor dem Umbau" ] ],
    thema: [ [ "smaragd", "Smaragd", "COMMONS wie bisher" ], [ "mitternacht", "Mitternacht", "Tiefes Blau" ], [ "graphit", "Graphit", "Neutrales Grau" ], [ "sand", "Sand", "Warm, wie Papier" ], [ "ozean", "Ozean", "Blau und klar" ], [ "wald", "Wald", "Dunkles Grün" ], [ "bordeaux", "Bordeaux", "Weinrot mit Gold" ], [ "lavendel", "Lavendel", "Violett, ruhig" ], [ "kontrast", "Hoher Kontrast", "Stärkste Schrift" ], [ "papier", "Papier", "Tinte auf Papier" ] ],
    modus: [ [ "hell", "Hell", "Heller Grund, dunkle Schrift" ], [ "dunkel", "Dunkel", "Dunkler Grund, helle Schrift" ], [ "system", "Wie das Gerät", "Folgt der Einstellung von Handy oder Rechner" ] ],
    helligkeit: [ [ "normal", "Normal", "Standard" ], [ "hell", "Hell", "Heller Grund" ], [ "sehrhell", "Sehr hell", "Fast weiß" ] ],
    akzent: [ [ "thema", "Vom Thema", "Die Farbe, die zum Thema gehört" ], [ "smaragd", "Smaragd", "" ], [ "tuerkis", "Türkis", "" ], [ "blau", "Blau", "" ], [ "indigo", "Indigo", "" ], [ "violett", "Violett", "" ], [ "rosa", "Rosa", "" ], [ "orange", "Orange", "" ], [ "bernstein", "Bernstein", "" ], [ "limette", "Limette", "" ], [ "silber", "Silber", "" ], [ "frei", "Eigene Farbe", "" ] ],
    flaeche: [ [ "weich", "Weich", "Kaum Ränder" ], [ "normal", "Normal", "" ], [ "klar", "Klar", "Kräftige Ränder, hellere Nebenschrift" ], [ "flach", "Flach", "Ohne Schatten und Verlauf" ] ],
    schrift: [ [ "klein", "Klein", "Mehr auf den Schirm" ], [ "normal", "Normal", "" ], [ "gross", "Groß", "Alles ein Stück größer" ], [ "sehrgross", "Sehr groß", "Gut lesbar aus Abstand" ] ],
    schriftart: [ [ "standard", "Standard", "" ], [ "system", "System", "Die Schrift des Geräts" ], [ "rund", "Rund", "Weiche Buchstaben, wo das Gerät sie hat" ], [ "klassisch", "Klassisch", "Überschriften mit Serifen" ], [ "zahlen", "Ruhige Zahlen", "Alle Ziffern gleich breit" ] ],
    dichte: [ [ "kompakt", "Kompakt", "Mehr auf einen Blick" ], [ "normal", "Normal", "" ], [ "luftig", "Luftig", "Mehr Abstand" ] ],
    ecken: [ [ "eckig", "Eckig", "" ], [ "sanft", "Sanft", "" ], [ "normal", "Normal", "" ], [ "rund", "Rund", "" ] ],
    bewegung: [ [ "1", "1 Ruhig", "Keine Bewegung. Spart Akku, gut für schwache Geräte und langes Offenlassen." ], [ "2", "2 Normal", "Sanfte Übergänge, wie bisher." ], [ "3", "3 Voll", "Karten heben sich unter der Maus, Knöpfe federn. Kostet mehr Leistung." ] ],
    farben: [ [ "gruenrot", "Grün / Rot", "Plus grün, Minus rot" ], [ "blauorange", "Blau / Orange", "Gut unterscheidbar, auch bei Rot-Grün-Schwäche" ], [ "tuerkisrosa", "Türkis / Rosa", "Weich und hell" ], [ "goldviolett", "Gold / Violett", "Warm gegen kühl" ], [ "ruhig", "Ruhig", "Gedämpftes Grün und Rot" ], [ "akzentrot", "Akzent / Rot", "Plus in der Akzentfarbe" ], [ "blaurot", "Blau / Rot", "Klassisch wie in Tabellen" ], [ "mono", "Grau / Grau", "Ohne Farbe, nur hell und dunkel" ] ],
    kurve: [ [ "wolkig", "Wolkig", "Weiches Band um die Linie" ], [ "weich", "Weich", "Dünneres Band" ], [ "klar", "Linie", "Nur die Linie, scharf" ], [ "flaeche", "Fläche", "Linie mit gefüllter Fläche darunter" ], [ "balken", "Balken", "Ein Balken je Punkt" ] ],
    kraft: [ [ "sanft", "Sanft", "Diagramme gedämpft" ], [ "normal", "Normal", "" ], [ "kraeftig", "Kräftig", "Mehr Farbe und Kontrast" ] ],
    genau: [ [ "euro", "Ganze Euro", "1.235 €" ], [ "cent", "Auf den Cent", "1.234,56 €" ] ],
    achsen: [ [ "voll", "Voll", "12.500" ], [ "kurz", "Kurz", "12,5 Tsd" ] ],
    projekte: [ [ "blau", "Blau", "Wie bisher" ], [ "akzent", "Akzentfarbe", "" ], [ "tuerkis", "Türkis", "" ], [ "violett", "Violett", "" ], [ "orange", "Orange", "" ], [ "rosa", "Rosa", "" ], [ "grau", "Grau", "" ] ],
    abzeichen: [ [ "rot", "Rot", "Wie bisher" ], [ "akzent", "Akzentfarbe", "" ], [ "orange", "Orange", "" ], [ "blau", "Blau", "" ], [ "neutral", "Neutral", "Schrift auf Schriftfarbe" ] ]
  };
  var STANDARD = {
    design: "bisher",
    thema: "smaragd",
    modus: "dunkel",
    helligkeit: "normal",
    akzent: "thema",
    flaeche: "normal",
    schrift: "normal",
    schriftart: "standard",
    dichte: "normal",
    ecken: "normal",
    bewegung: "2",
    farben: "gruenrot",
    kurve: "wolkig",
    kraft: "normal",
    genau: "euro",
    achsen: "voll",
    projekte: "blau",
    abzeichen: "rot"
  };
  var FREI_STANDARD = "#3ddc97";
  var HEX = /^#[0-9a-f]{6}$/i;
  var ALT_WAHL = {
    dunkel: [ "smaragd", "dunkel" ],
    hell: [ "smaragd", "hell" ],
    mitternacht: [ "mitternacht", "dunkel" ],
    wald: [ "wald", "dunkel" ],
    graphit: [ "graphit", "dunkel" ],
    sand: [ "sand", "hell" ],
    kontrast: [ "kontrast", "dunkel" ]
  };
  var ALT_NAME = {
    "smaragd-dunkel": "dunkel",
    "smaragd-hell": "hell",
    "mitternacht-dunkel": "mitternacht",
    "wald-dunkel": "wald",
    "graphit-dunkel": "graphit",
    "sand-hell": "sand",
    "kontrast-dunkel": "kontrast"
  };
  function brauchtSchicht(k, v) {
    if (v === STANDARD[k]) {
      return false;
    }
    if (k === "thema") {
      return v === "ozean" || v === "bordeaux" || v === "lavendel" || v === "papier";
    }
    if (k === "farben") {
      return v === "akzentrot" || v === "blaurot" || v === "mono";
    }
    if (k === "kurve") {
      return v === "flaeche" || v === "balken";
    }
    return k === "akzent" || k === "flaeche" || k === "schrift" || k === "schriftart" || k === "ecken" || k === "bewegung" || k === "projekte" || k === "abzeichen" || k === "helligkeit";
  }
  var MISCHEN = function() {
    try {
      return !!(window.CSS && CSS.supports && CSS.supports("color", "color-mix(in srgb, red 50%, blue)"));
    } catch (x) {
      return false;
    }
  }();
  function schichtDa() {
    try {
      return getComputedStyle(document.documentElement).getPropertyValue("--themen-schicht").trim() === "1";
    } catch (x) {
      return false;
    }
  }
  function neuDa() {
    if (!MISCHEN) {
      return false;
    }
    try {
      return getComputedStyle(document.documentElement).getPropertyValue("--design-schicht").trim() === "1";
    } catch (x) {
      return false;
    }
  }
  function schichtNeuSchalten(an) {
    var l = document.querySelectorAll('link[rel="stylesheet"][href^="stil-neu.css"]');
    for (var i = 0; i < l.length; i++) {
      try {
        if (l[i].sheet && l[i].sheet.disabled !== !an) {
          l[i].sheet.disabled = !an;
        }
      } catch (x) {}
    }
  }
  function roh() {
    var e = {};
    try {
      e = JSON.parse(localStorage.getItem(MERK) || "{}") || {};
    } catch (x) {
      e = {};
    }
    return e && typeof e === "object" && !Array.isArray(e) ? e : {};
  }
  function lesen() {
    var e = roh();
    if (ALT_WAHL[e.thema]) {
      if (!WAHL.modus.some(function(w) {
        return w[0] === e.modus;
      })) {
        e.modus = ALT_WAHL[e.thema][1];
      }
      e.thema = ALT_WAHL[e.thema][0];
    }
    var o = {};
    Object.keys(STANDARD).forEach(function(k) {
      o[k] = WAHL[k].some(function(w) {
        return w[0] === e[k];
      }) ? e[k] : STANDARD[k];
    });
    o.akzentFrei = typeof e.akzentFrei === "string" && HEX.test(e.akzentFrei) ? e.akzentFrei.toLowerCase() : FREI_STANDARD;
    if (!MISCHEN) {
      o.helligkeit = "normal";
    }
    return o;
  }
  function systemHell() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
    } catch (x) {
      return false;
    }
  }
  function modusJetzt(o) {
    return o.modus === "system" ? systemHell() ? "hell" : "dunkel" : o.modus;
  }
  function kanal(c) {
    c /= 255;
    return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
  }
  function helligkeit(rgb) {
    return .2126 * kanal(rgb[0]) + .7152 * kanal(rgb[1]) + .0722 * kanal(rgb[2]);
  }
  function hexRgb(h) {
    return [ parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16) ];
  }
  function kontrast(a, b) {
    var la = helligkeit(a), lb = helligkeit(b);
    return (Math.max(la, lb) + .05) / (Math.min(la, lb) + .05);
  }
  function farbeLesen(s) {
    var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(s || "");
    if (m) {
      return [ +m[1], +m[2], +m[3] ];
    }
    m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(s || "");
    if (m) {
      return [ m[1] * 255, m[2] * 255, m[3] * 255 ];
    }
    return null;
  }
  function anwenden() {
    var o = lesen(), h = document.documentElement, schicht = schichtDa();
    var m = modusJetzt(o);
    var schluessel = o.thema + "-" + m;
    var thema = ALT_NAME[schluessel] || (schicht ? schluessel : m === "hell" ? "hell" : "dunkel");
    Object.keys(STANDARD).forEach(function(k) {
      if (k === "helligkeit" && !MISCHEN) {
        h.removeAttribute("data-helligkeit");
        return;
      }
      if (k !== "thema" && k !== "modus") {
        h.setAttribute("data-" + k, o[k]);
      }
    });
    if (o.design === "neu" && !neuDa()) {
      h.setAttribute("data-design", "bisher");
    }
    schichtNeuSchalten(h.getAttribute("data-design") === "neu");
    h.setAttribute("data-thema", thema);
    h.setAttribute("data-modus", m);
    h.classList.toggle("thema-hell", m === "hell");
    h.setAttribute("data-gestaltet", o.akzent !== "thema" || o.helligkeit !== "normal" || !ALT_NAME[schluessel] ? "1" : "0");
    if (o.akzent === "frei") {
      h.style.setProperty("--wahl-akzent", o.akzentFrei);
      h.setAttribute("data-akzent-ton", helligkeit(hexRgb(o.akzentFrei)) > .179 ? "hell" : "dunkel");
    } else {
      h.style.removeProperty("--wahl-akzent");
      h.removeAttribute("data-akzent-ton");
    }
    var leiste = "";
    try {
      var f = farbeLesen(getComputedStyle(h).backgroundColor);
      if (f && !/rgba\([^)]*,\s*0\)|\/\s*0\s*\)/.test(getComputedStyle(h).backgroundColor)) {
        leiste = "#" + f.map(function(x) {
          return ("0" + Math.max(0, Math.min(255, Math.round(x))).toString(16)).slice(-2);
        }).join("");
      }
    } catch (x) {
      leiste = "";
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", leiste || (m === "hell" ? "#eef3f1" : "#05070a"));
    }
    var schema = document.querySelector('meta[name="color-scheme"]');
    if (schema) {
      schema.setAttribute("content", m === "hell" ? "light" : "dark");
    }
  }
  function speichern(o) {
    try {
      localStorage.setItem(MERK, JSON.stringify(o));
      return true;
    } catch (x) {
      return false;
    }
  }
  function setzen(k, v) {
    var o = lesen();
    if (k === "akzentFrei") {
      if (typeof v !== "string" || !HEX.test(v)) {
        return;
      }
      o.akzentFrei = v.toLowerCase();
    } else {
      if (!WAHL[k] || !WAHL[k].some(function(w) {
        return w[0] === v;
      })) {
        return;
      }
      o[k] = v;
    }
    speichern(o);
    anwenden();
  }
  function zuruecksetzen() {
    try {
      localStorage.removeItem(MERK);
    } catch (x) {}
    anwenden();
  }
  function wert(k) {
    return lesen()[k];
  }
  function cent() {
    return lesen().genau === "cent";
  }
  function alles() {
    return lesen();
  }
  function uebernehmen(neu2) {
    if (!neu2 || typeof neu2 !== "object" || Array.isArray(neu2)) {
      return false;
    }
    var o = lesen(), etwas = false;
    Object.keys(neu2).forEach(function(k) {
      var v = neu2[k];
      if (k === "akzentFrei") {
        if (typeof v === "string" && HEX.test(v)) {
          o.akzentFrei = v.toLowerCase();
          etwas = true;
        }
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(STANDARD, k) || !WAHL[k]) {
        return;
      }
      if (typeof v === "string" && WAHL[k].some(function(w) {
        return w[0] === v;
      })) {
        o[k] = v;
        etwas = true;
      }
    });
    if (!etwas) {
      return false;
    }
    speichern(o);
    anwenden();
    karteNeu();
    return true;
  }
  function alleKnopf() {
    var an = false;
    try {
      an = !!(window.Api && Api.loggedIn && Api.loggedIn());
    } catch (x) {
      an = false;
    }
    if (!an) {
      return "";
    }
    return '<div class="einst-alle gs-alle"><button type="button" class="btn-ghost einst-alle-knopf" data-action="einst-alle" data-teil="gestaltung">Auf allen Geräten speichern</button><p class="sub einst-alle-satz">Wird auf jedem Gerät, auf dem du angemeldet bist, beim nächsten Öffnen dein Standard. Mit dabei: das Logo.</p><p class="sub einst-alle-status" data-einst-status="gestaltung" role="status" aria-live="polite"></p></div>';
  }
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
  function optionen(k, schicht) {
    if (k === "design" && !neuDa()) {
      return WAHL.design.filter(function(w) {
        return w[0] === "bisher";
      });
    }
    return WAHL[k].filter(function(w) {
      return schicht || !brauchtSchicht(k, w[0]);
    });
  }
  function nameVon(k, v) {
    var w = WAHL[k].filter(function(x) {
      return x[0] === v;
    })[0];
    return w ? w[1] : v;
  }
  function gruppe(k, titel, hilfe, vorschau, schicht) {
    var liste = optionen(k, schicht);
    if (liste.length < 2) {
      return "";
    }
    var jetzt = lesen()[k];
    return '<div class="ds-gruppe"><div class="ds-titel">' + esc(titel) + (hilfe && window.Info ? " " + Info.punkt(hilfe) : "") + '</div><div class="ds-wahl' + (vorschau ? " ds-mit-vorschau" : "") + '">' + liste.map(function(w) {
      var an = w[0] === jetzt;
      return '<button type="button" class="ds-knopf' + (an ? " active" : "") + '" data-ds="' + k + '" data-wert="' + esc(w[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"' + (w[2] ? ' title="' + esc(w[2]) + '"' : "") + ">" + (vorschau ? '<span class="ds-vorschau ds-' + k + "-" + esc(w[0]) + '" aria-hidden="true"><i></i><i></i><i></i></span>' : "") + '<span class="ds-name">' + esc(w[1]) + "</span></button>";
    }).join("") + "</div></div>";
  }
  var MODUS_ZEICHEN = {
    hell: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
    dunkel: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
    system: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>'
  };
  function modusWahl(o) {
    var geraet = systemHell() ? "hell" : "dunkel";
    return '<div class="gs-modus" role="group" aria-label="Hell oder dunkel">' + WAHL.modus.map(function(w) {
      var an = w[0] === o.modus;
      var unter = w[0] === "system" ? "Gerät ist gerade " + geraet : w[2];
      return '<button type="button" class="gs-modus-knopf' + (an ? " active" : "") + '" data-ds="modus" data-wert="' + esc(w[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"><span class="gs-modus-zeichen">' + MODUS_ZEICHEN[w[0]] + '</span><span class="gs-modus-name">' + esc(w[1]) + "</span><small>" + esc(unter) + "</small></button>";
    }).join("") + "</div>";
  }
  var DESIGN_ZEICHEN = {
    neu: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path d="M7.5 9.5h9M7.5 13.5h5.5"/></svg>',
    bisher: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/></svg>'
  };
  function designWahl(o) {
    if (optionen("design", true).length < 2) {
      return "";
    }
    return '<div class="gs-design"><div class="ds-titel gs-design-titel" id="gs-design-titel">Design' + (window.Info ? " " + Info.punkt("Neu ordnet Farben, Schrift, Knöpfe und Abstände nach Apples Regeln. Bisher zeigt COMMONS wie vor dem Umbau. Rechnen, Daten und alle anderen Einstellungen bleiben in beiden gleich.") : "") + '</div><div class="gs-modus gs-design-wahl" role="group" aria-label="Design">' + optionen("design", true).map(function(w) {
      var an = w[0] === o.design;
      return '<button type="button" class="gs-modus-knopf' + (an ? " active" : "") + '" data-ds="design" data-wert="' + esc(w[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"><span class="gs-modus-zeichen">' + (DESIGN_ZEICHEN[w[0]] || "") + '</span><span class="gs-modus-name">' + esc(w[1]) + "</span><small>" + esc(w[2]) + "</small></button>";
    }).join("") + '</div><p class="gs-erkl gs-design-satz">Gilt sofort für dieses Gerät. Du kannst jederzeit zurück.</p></div>';
  }
  function helligkeitWahl(o, schicht) {
    if (!MISCHEN || optionen("helligkeit", schicht).length < 2) {
      return "";
    }
    var m = modusJetzt(o);
    return '<div class="ds-gruppe"><div class="ds-titel">Helligkeit' + (window.Info ? " " + Info.punkt("Hellt Grund und Karten auf. Im hellen Modus bis fast Weiß, im dunklen Modus wird aus Schwarz ein Grau. Die Schrift bleibt gut lesbar.") : "") + '</div><div class="gs-hell" role="group" aria-label="Helligkeit">' + WAHL.helligkeit.map(function(w) {
      var an = w[0] === o.helligkeit;
      return '<button type="button" class="gs-hell-knopf' + (an ? " active" : "") + '" data-ds="helligkeit" data-wert="' + esc(w[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"><span class="gs-hb gs-hb-' + esc(w[0]) + '" aria-hidden="true"><i></i><i></i></span><span class="gs-hell-name">' + esc(w[1]) + "</span><small>" + esc(m === "hell" || w[0] === "normal" ? w[2] : w[0] === "hell" ? "Dunkelgrau" : "Grau statt Schwarz") + "</small></button>";
    }).join("") + "</div></div>";
  }
  function themen(o, schicht) {
    return '<div class="gs-themen" role="group" aria-label="Thema" data-zeigt="' + modusJetzt(o) + '" data-hell="' + esc(o.helligkeit) + '">' + optionen("thema", schicht).map(function(w) {
      var an = w[0] === o.thema;
      return '<button type="button" class="gs-thema' + (an ? " active" : "") + '" data-ds="thema" data-wert="' + esc(w[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"><span class="gs-thema-bild gs-v-' + esc(w[0]) + '" aria-hidden="true"><span class="d"><i></i></span><span class="h"><i></i></span></span><span>' + esc(w[1]) + "</span><small>" + esc(w[2]) + "</small></button>";
    }).join("") + "</div>";
  }
  function akzente(o) {
    return '<div class="gs-farben" role="group" aria-label="Akzentfarbe">' + WAHL.akzent.filter(function(w) {
      return w[0] !== "frei";
    }).map(function(w) {
      var an = w[0] === o.akzent;
      return '<button type="button" class="gs-farbe gs-f-' + esc(w[0]) + (an ? " active" : "") + '" data-ds="akzent" data-wert="' + esc(w[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"' + (w[2] ? ' title="' + esc(w[2]) + '"' : "") + '><i aria-hidden="true"></i>' + esc(w[1]) + "</button>";
    }).join("") + '<label class="gs-eigen' + (o.akzent === "frei" ? " active" : "") + '"><input type="color" data-ds-farbe value="' + esc(o.akzentFrei) + '" aria-label="Eigene Akzentfarbe wählen">Eigene Farbe</label></div><p class="gs-kontrast" data-gs-kontrast="akzent" aria-live="polite"></p>';
  }
  function farbReihe(k, o) {
    return '<div class="gs-farben" role="group">' + WAHL[k].map(function(w) {
      var an = w[0] === o[k];
      return '<button type="button" class="gs-farbe gs-f-' + esc(w[0]) + (an ? " active" : "") + '" data-ds="' + k + '" data-wert="' + esc(w[0]) + '" aria-pressed="' + (an ? "true" : "false") + '"><i aria-hidden="true"></i>' + esc(w[1]) + "</button>";
    }).join("") + "</div>";
  }
  function abschnitt(id, nr, titel, jetzt, inhalt2, offen) {
    if (!inhalt2) {
      return "";
    }
    return '<details class="gs-abschnitt" data-gs="' + id + '"' + (offen ? " open" : "") + '><summary><span class="gs-nr" aria-hidden="true">' + nr + '</span><span class="gs-was"><span>' + esc(titel) + "</span>" + (jetzt ? "<small>" + esc(jetzt) + "</small>" : "") + '</span></summary><div class="gs-inhalt">' + inhalt2 + "</div></details>";
  }
  var zurueckFrage = false;
  function inhalt() {
    var o = lesen(), schicht = schichtDa(), nr = 0;
    var logo = "";
    if (window.Logos && typeof Logos.waehlerHtml === "function") {
      try {
        logo = String(Logos.waehlerHtml() || "");
      } catch (x) {
        logo = "";
      }
    }
    function n() {
      nr += 1;
      return nr;
    }
    var hinweis = "";
    if (o.modus === "system" && !systemHell()) {
      hinweis = '<p class="gs-erkl gs-hinweis">Dein Gerät steht gerade auf Dunkel, darum ist COMMONS dunkel. Für immer hell tippe oben auf „Hell“.</p>';
    } else if (o.modus === "dunkel") {
      hinweis = '<p class="gs-erkl gs-hinweis">Jedes Thema gibt es hell und dunkel. Gerade gilt Dunkel; für die helle Fassung tippe oben auf „Hell“.</p>';
    }
    var teile = [ abschnitt("thema", n(), "Thema", nameVon("thema", o.thema) + ", " + nameVon("modus", o.modus) + (schicht && o.helligkeit !== "normal" ? ", " + nameVon("helligkeit", o.helligkeit) : ""), modusWahl(o) + hinweis + helligkeitWahl(o, schicht) + '<div class="ds-titel gs-themen-titel">Farbwelt</div>' + themen(o, schicht) + '<p class="gs-kontrast" data-gs-kontrast="thema" aria-live="polite"></p>', true), schicht ? abschnitt("akzent", n(), "Akzentfarbe", o.akzent === "frei" ? "Eigene Farbe " + o.akzentFrei : nameVon("akzent", o.akzent), '<p class="gs-erkl">Die Farbe der wichtigsten Knöpfe, der aktiven Reiter und der Hervorhebungen. Plus in der Statistik bleibt grün, außer du wählst dort etwas anderes.</p>' + akzente(o)) : "", abschnitt("flaeche", n(), "Flächen und Kontrast", nameVon("flaeche", o.flaeche), gruppe("flaeche", "Karten und Ränder", "Wie stark sich Karten vom Grund abheben.", false, schicht)), abschnitt("schrift", n(), "Schrift und Dichte", nameVon("schrift", o.schrift) + ", " + nameVon("schriftart", o.schriftart) + ", " + nameVon("dichte", o.dichte), gruppe("schrift", "Größe", "Vergrößert die ganze Ansicht ein Stück, Schrift und Knöpfe zusammen.", false, schicht) + gruppe("schriftart", "Schriftart", "Rund und Klassisch nutzen Schriften, die auf dem Gerät schon da sind; fehlt eine, bleibt die Standardschrift.", false, schicht) + gruppe("dichte", "Abstände", "Wie dicht Karten und Kacheln stehen.", false, schicht)), abschnitt("ecken", n(), "Ecken", nameVon("ecken", o.ecken), gruppe("ecken", "Rundung von Karten und Knöpfen", "", false, schicht)), abschnitt("bewegung", n(), "Bewegung", nameVon("bewegung", o.bewegung), gruppe("bewegung", "Stufe", "Stufe 2 ist der Standard. Stufe 3 braucht mehr Leistung und Akku; wer im Gerät „weniger Bewegung“ eingestellt hat, bekommt keine.", false, schicht) + '<p class="gs-erkl">' + esc((WAHL.bewegung.filter(function(w) {
      return w[0] === o.bewegung;
    })[0] || [ "", "", "" ])[2]) + "</p>"), abschnitt("statistik", n(), "Statistik", nameVon("kurve", o.kurve) + ", " + nameVon("farben", o.farben), gruppe("kurve", "Verlaufskurve", "Wie die Kurve „laufender Stand“ gezeichnet wird. Fläche und Balken gelten beim nächsten Zeichnen.", false, schicht) + gruppe("farben", "Farben für Plus und Minus", "Gilt für Zahlen, Kurven und Balken in der Statistik.", true, schicht) + gruppe("kraft", "Helligkeit der Diagramme", "Sanft dämpft die Farben, Kräftig hebt sie an.", false, schicht) + gruppe("genau", "Genauigkeit", "Beträge in der Statistik in ganzen Euro oder auf den Cent.", false, schicht) + gruppe("achsen", "Zahlen an den Achsen", "Kurz schreibt große Zahlen an den Achsen als „12,5 Tsd“. Die Beträge selbst bleiben genau.", false, schicht)), schicht ? abschnitt("projekte", n(), "Projekte und Aufgaben", nameVon("projekte", o.projekte), '<p class="gs-erkl">Die Farbe offener Aufgaben, der Projekt-Kacheln und des Projekte-Knopfs oben. Überfällig bleibt rot.</p>' + farbReihe("projekte", o)) : "", schicht ? abschnitt("abzeichen", n(), "Hinweise und Abzeichen", nameVon("abzeichen", o.abzeichen), '<p class="gs-erkl">Die kleinen Zähler an Post, Chat und den Reitern unten.</p>' + farbReihe("abzeichen", o)) : "", logo ? abschnitt("logo", n(), "Logo und Favicon", "", '<div class="gs-logo">' + logo + "</div>") : "" ];
    return '<div class="gs-kopf"><h3>Gestaltung</h3></div><p class="sub">Gilt für dieses Gerät und wirkt sofort.' + (schicht ? "" : " Weitere Themen und Farben fehlen gerade (Stildatei nicht geladen).") + "</p>" + designWahl(o) + teile.join("") + alleKnopf() + '<div class="gs-fuss">' + (zurueckFrage ? '<p class="sub">Alles in „Gestaltung“ wieder wie anfangs?</p><button type="button" class="btn-ghost btn-danger" data-ds-zurueck="ja">Ja, zurücksetzen</button><button type="button" class="btn-ghost" data-ds-zurueck="nein">Abbrechen</button>' : '<p class="sub">Thema, Farben, Schrift, Statistik und alles andere hier.</p><button type="button" class="btn-ghost" data-ds-zurueck="frage">Auf Standard zurücksetzen</button>') + "</div>";
  }
  function karte() {
    zurueckFrage = false;
    setTimeout(kontrastZeigen, 0);
    return '<div class="card ds-karte gs-karte" id="gs-karte">' + inhalt() + "</div>";
  }
  function kontrastZeigen() {
    var box = document.getElementById("gs-karte");
    if (!box) {
      return;
    }
    var probe = document.createElement("span");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    document.body.appendChild(probe);
    function farbe(token, art) {
      probe.style.color = "";
      probe.style.backgroundColor = "";
      if (art === "bg") {
        probe.style.backgroundColor = "var(" + token + ")";
        return farbeLesen(getComputedStyle(probe).backgroundColor);
      }
      probe.style.color = "var(" + token + ")";
      return farbeLesen(getComputedStyle(probe).color);
    }
    var karteF = farbe("--card", "bg");
    function zahl(token) {
      var f = farbe(token);
      return f && karteF ? kontrast(f, karteF) : null;
    }
    function z(x) {
      return x == null ? "?" : x.toFixed(1).replace(".", ",");
    }
    var t = box.querySelector('[data-gs-kontrast="thema"]');
    if (t) {
      t.innerHTML = "Gemessen gegen die Karten: Schrift <b>" + z(zahl("--text")) + " : 1</b>, Nebenschrift <b>" + z(zahl("--text-zweit")) + " : 1</b>, leise Schrift <b>" + z(zahl("--muted")) + " : 1</b>. Gut lesbar ab 4,5 : 1.";
    }
    var a = box.querySelector('[data-gs-kontrast="akzent"]');
    if (a) {
      var k = zahl("--green-strong");
      a.classList.toggle("schwach", k != null && k < 4.5);
      a.innerHTML = "Akzent als Schrift auf den Karten: <b>" + z(k) + " : 1</b>" + (k != null && k < 4.5 ? ". Zu schwach für kleine Schrift; wähle eine " + (document.documentElement.classList.contains("thema-hell") ? "dunklere" : "hellere") + " Farbe." : ".");
    }
    if (probe.parentNode) {
      probe.parentNode.removeChild(probe);
    }
  }
  function karteNeu(fokusSel) {
    var box = document.getElementById("gs-karte");
    if (!box) {
      return;
    }
    var offen = {};
    Array.prototype.forEach.call(box.querySelectorAll("details[data-gs]"), function(d) {
      offen[d.getAttribute("data-gs")] = d.open;
    });
    box.innerHTML = inhalt();
    Array.prototype.forEach.call(box.querySelectorAll("details[data-gs]"), function(d) {
      var id = d.getAttribute("data-gs");
      if (Object.prototype.hasOwnProperty.call(offen, id)) {
        d.open = offen[id];
      }
    });
    kontrastZeigen();
    if (fokusSel) {
      var el = null;
      try {
        el = box.querySelector(fokusSel);
      } catch (x) {
        el = null;
      }
      if (el) {
        el.focus();
      }
    }
  }
  document.addEventListener("click", function(ev) {
    var t = ev.target && ev.target.closest ? ev.target : null;
    if (!t) {
      return;
    }
    var z = t.closest("[data-ds-zurueck]");
    if (z) {
      var w = z.getAttribute("data-ds-zurueck");
      if (w === "frage") {
        zurueckFrage = true;
        karteNeu('[data-ds-zurueck="nein"]');
        return;
      }
      if (w === "nein") {
        zurueckFrage = false;
        karteNeu('[data-ds-zurueck="frage"]');
        return;
      }
      if (w === "ja") {
        zurueckFrage = false;
        zuruecksetzen();
        try {
          if (window.Logos && Logos.setzen) {
            Logos.setzen(Logos.STANDARD);
          }
        } catch (e) {}
        karteNeu('[data-ds-zurueck="frage"]');
        if (window.UI && UI.toast) {
          UI.toast("Die Gestaltung ist wieder wie anfangs.");
        }
      }
      return;
    }
    var b = t.closest("[data-ds]");
    if (!b) {
      return;
    }
    var k = b.getAttribute("data-ds"), v = b.getAttribute("data-wert");
    setzen(k, v);
    karteNeu('[data-ds="' + k + '"][data-wert="' + v + '"]');
  });
  function farbeGewaehlt(ev, fertig) {
    var t = ev.target;
    if (!t || !t.hasAttribute || !t.hasAttribute("data-ds-farbe") || !HEX.test(t.value || "")) {
      return;
    }
    var o = lesen();
    o.akzentFrei = t.value.toLowerCase();
    o.akzent = "frei";
    speichern(o);
    anwenden();
    if (fertig) {
      karteNeu("[data-ds-farbe]");
    } else {
      kontrastZeigen();
    }
  }
  document.addEventListener("input", function(ev) {
    farbeGewaehlt(ev, false);
  });
  document.addEventListener("change", function(ev) {
    farbeGewaehlt(ev, true);
  });
  window.addEventListener("storage", function(ev) {
    if (ev.key === MERK) {
      anwenden();
      karteNeu();
    }
  });
  try {
    var mq = window.matchMedia("(prefers-color-scheme: light)");
    var neu = function() {
      if (lesen().modus === "system") {
        anwenden();
      }
      karteNeu();
    };
    if (mq.addEventListener) {
      mq.addEventListener("change", neu);
    } else if (mq.addListener) {
      mq.addListener(neu);
    }
  } catch (x) {}
  anwenden();
  return {
    karte: karte,
    anwenden: anwenden,
    wert: wert,
    cent: cent,
    setzen: setzen,
    zuruecksetzen: zuruecksetzen,
    alles: alles,
    uebernehmen: uebernehmen
  };
}();
