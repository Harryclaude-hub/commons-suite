"use strict";

var Anordnen = function() {
  var ANZEIGEN_MAX = 200;
  var ID_MAX = 100;
  var NAME_MAX = 80;
  var SATZ_MAX = 160;
  var FASSUNGEN = [ "handy", "rechner" ];
  var FASSUNG_NAME = {
    handy: "Handy",
    rechner: "Rechner"
  };
  var ID_FORM = /^[a-z][a-z0-9_-]{0,23}(?::[A-Za-z0-9_-]{1,64}){0,3}$/;
  var PLATZ_FORM = /^[a-z][a-z0-9_-]{0,23}$/;
  var ART_FORM = /^[a-z][a-z0-9_-]{0,23}$/;
  var S = "[a-z][a-z0-9_]{0,39}";
  var P = "[A-Za-z0-9][A-Za-z0-9_-]{0,63}";
  var U = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  var START_BLOCK = "(?:summe|heute|programme|chat|schnellzugriff|zentrale|stempel|widget:alle|widget:schnell|widget:projekt:" + U + ")";
  var REGELN = {
    start: {
      kopf: [ "kopf:(?:admin|projekte|post)", "kopf:prog:" + P, "kopf:projekt:" + U ],
      a: [ START_BLOCK ],
      b: [ START_BLOCK ],
      programme: [ "prog:" + P ]
    },
    statistik: {
      oben: [ "(?:steuer|zahl)" ],
      diagramme: [ "reihe:" + S, "karte:(?:betrag|kapital)" ],
      kacheln: [ "kz:" + S, "kachel:(?:schnitt|buchungtag)", "listen" ],
      auswertung: [ "aw:(?:schnitt|median|bester|schlechtester|trefferTage|serieP|rendite|betragSchnitt|jeStueck|anzahlSchnitt|offen|kreisTage|paareTage)", "aw:(?:liste|quoten|buchungbilder|quotenvert):" + S, "aw:spalte:" + S + ":" + S ]
    },
    programm: {
      ganz: [ "(?:kopf|kennzahlen|bilder|gaenge|aktiv)" ],
      zeitraum: [ "(?:zeitraum|mehrzahlen|vergleich|referenz|wenn|verlauf|bilderstrat|buchungen)" ]
    }
  };
  var REGEL_RE = {};
  Object.keys(REGELN).forEach(function(art) {
    REGEL_RE[art] = {};
    Object.keys(REGELN[art]).forEach(function(pl) {
      REGEL_RE[art][pl] = new RegExp("^(?:" + REGELN[art][pl].join("|") + ")$");
    });
  });
  var SEITE_FORM = new RegExp("^(?:start|statistik:" + P + "|programm:" + P + "|oeffentlich:" + U + "(?::statistik)?)$");
  function hat(o, k) {
    return !!o && Object.prototype.hasOwnProperty.call(o, k);
  }
  function regelArt(seite) {
    if (typeof seite !== "string" || !SEITE_FORM.test(seite)) {
      return null;
    }
    if (seite === "start") {
      return "start";
    }
    if (/^statistik:/.test(seite) || /:statistik$/.test(seite)) {
      return "statistik";
    }
    return "programm";
  }
  function idErlaubt(seite, platz, id) {
    var art = regelArt(seite);
    if (!art || typeof id !== "string" || id.length > ID_MAX || !ID_FORM.test(id)) {
      return false;
    }
    return hat(REGEL_RE[art], platz) && REGEL_RE[art][platz].test(id);
  }
  function esc(t) {
    return window.UI && UI.esc ? UI.esc(String(t === null || t === void 0 ? "" : t)) : String(t).replace(/[&<>"']/g, function(c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    });
  }
  function text(x, max) {
    return String(x === null || x === void 0 ? "" : x).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  }
  function wert(x, f) {
    return typeof x === "function" ? x(f) : x;
  }
  function svg(pfad) {
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + pfad + "</svg>";
  }
  var SYM_HOCH = svg('<path d="m6 15 6-6 6 6"/>');
  var SYM_RUNTER = svg('<path d="m6 9 6 6 6-6"/>');
  var SYM_GRIFF = svg('<path d="M5 8h14M5 12h14M5 16h14"/>');
  function beschreibung(o, f) {
    var seite = o.seite;
    var art = regelArt(seite);
    var rohP = wert(o.plaetze, f);
    var mitPlaetzen = true;
    var plaetze = [];
    var platzIdx = Object.create(null);
    (Array.isArray(rohP) ? rohP : []).forEach(function(p) {
      if (!p || typeof p !== "object") {
        return;
      }
      var id = String(p.id || "");
      if (!PLATZ_FORM.test(id) || platzIdx[id] || plaetze.length >= 12) {
        return;
      }
      if (!art || !hat(REGEL_RE[art], id)) {
        return;
      }
      var pl = {
        id: id,
        name: text(p.name, NAME_MAX) || id,
        hinweis: text(p.hinweis, SATZ_MAX),
        ordnen: p.ordnen !== false,
        art: p.art === "reihe" ? "reihe" : "spalte"
      };
      platzIdx[id] = pl;
      plaetze.push(pl);
    });
    var d = {
      seite: seite,
      art: art,
      mitPlaetzen: mitPlaetzen,
      plaetze: plaetze,
      platz: platzIdx,
      liste: [],
      vorrat: [],
      idx: Object.create(null),
      grenzen: Object.create(null),
      grenzSaetze: Object.create(null)
    };
    if (!plaetze.length) {
      return d;
    }
    function nimm(roh, ausVorrat) {
      if (!roh || typeof roh !== "object") {
        return;
      }
      var id = roh.id;
      if (typeof id !== "string" || id.length > ID_MAX || !ID_FORM.test(id) || d.idx[id]) {
        return;
      }
      if (d.liste.length + d.vorrat.length >= ANZEIGEN_MAX) {
        return;
      }
      var platz = typeof roh.platz === "string" && platzIdx[roh.platz] ? roh.platz : plaetze[0].id;
      var erlaubt = (Array.isArray(roh.erlaubt) ? roh.erlaubt : [ platz ]).filter(function(p, i, a) {
        return typeof p === "string" && !!platzIdx[p] && a.indexOf(p) === i;
      });
      if (erlaubt.indexOf(platz) < 0) {
        erlaubt.unshift(platz);
      }
      erlaubt = erlaubt.filter(function(p) {
        return idErlaubt(seite, p, id);
      });
      if (!erlaubt.length) {
        return;
      }
      if (erlaubt.indexOf(platz) < 0) {
        platz = erlaubt[0];
      }
      var it = {
        id: id,
        name: text(roh.name, NAME_MAX) || id,
        beschreibung: text(roh.beschreibung, SATZ_MAX),
        platz: platz,
        erlaubt: erlaubt,
        vorrat: !!ausVorrat,
        fest: !ausVorrat && roh.fest === true,
        immer: !ausVorrat && (roh.immer === true || roh.fest === true),
        grund: text(roh.grund, SATZ_MAX),
        art: ausVorrat && typeof roh.art === "string" && ART_FORM.test(roh.art) ? roh.art : ""
      };
      if (it.fest) {
        it.erlaubt = [ platz ];
      }
      d.idx[id] = it;
      (ausVorrat ? d.vorrat : d.liste).push(it);
    }
    var l = wert(o.liste, f);
    (Array.isArray(l) ? l : []).forEach(function(x) {
      nimm(x, false);
    });
    var v = wert(o.vorrat, f);
    (Array.isArray(v) ? v : []).forEach(function(x) {
      nimm(x, true);
    });
    var g = o.grenzen && typeof o.grenzen === "object" ? o.grenzen : {};
    Object.keys(g).forEach(function(k) {
      var n = Number(g[k]);
      if (ART_FORM.test(k) && isFinite(n) && n >= 0) {
        d.grenzen[k] = Math.floor(n);
      }
    });
    var gs = o.grenzSaetze && typeof o.grenzSaetze === "object" ? o.grenzSaetze : {};
    Object.keys(gs).forEach(function(k) {
      if (ART_FORM.test(k)) {
        d.grenzSaetze[k] = text(gs[k], SATZ_MAX);
      }
    });
    return d;
  }
  function einteilen(d, roh) {
    var je = Object.create(null);
    d.plaetze.forEach(function(p) {
      je[p.id] = [];
    });
    var aus = Object.create(null);
    if (!d.plaetze.length) {
      return {
        je: je,
        aus: aus
      };
    }
    var r = roh && typeof roh === "object" && !Array.isArray(roh) ? roh : {};
    var gesehen = Object.create(null);
    var zahl = Object.create(null);
    function nimm(id, pid) {
      if (typeof id !== "string" || gesehen[id] || !hat(d.idx, id)) {
        return;
      }
      var it = d.idx[id];
      if (it.fest) {
        return;
      }
      if (!pid || it.erlaubt.indexOf(pid) < 0) {
        pid = it.platz;
      }
      if (it.vorrat && it.art && hat(d.grenzen, it.art)) {
        if ((zahl[it.art] || 0) >= d.grenzen[it.art]) {
          return;
        }
        zahl[it.art] = (zahl[it.art] || 0) + 1;
      }
      gesehen[id] = true;
      je[pid].push(id);
    }
    var rf = r.reihenfolge;
    if (Array.isArray(rf)) {
      rf.slice(0, ANZEIGEN_MAX).forEach(function(id) {
        nimm(id, null);
      });
    } else if (rf && typeof rf === "object") {
      d.plaetze.forEach(function(p) {
        var l = hat(rf, p.id) && Array.isArray(rf[p.id]) ? rf[p.id] : [];
        l.slice(0, ANZEIGEN_MAX).forEach(function(id) {
          nimm(id, p.id);
        });
      });
    }
    d.liste.forEach(function(it) {
      if (it.fest || gesehen[it.id]) {
        return;
      }
      gesehen[it.id] = true;
      je[it.platz].push(it.id);
    });
    d.plaetze.forEach(function(p) {
      var feste = d.liste.filter(function(it) {
        return it.fest && it.platz === p.id;
      }).map(function(it) {
        return it.id;
      });
      if (!p.ordnen) {
        var drin = je[p.id];
        var ausListe = d.liste.filter(function(it) {
          return !it.fest && drin.indexOf(it.id) >= 0;
        }).map(function(it) {
          return it.id;
        });
        je[p.id] = ausListe.concat(drin.filter(function(id) {
          return ausListe.indexOf(id) < 0;
        }));
      }
      je[p.id] = feste.concat(je[p.id]);
    });
    (Array.isArray(r.aus) ? r.aus.slice(0, ANZEIGEN_MAX) : []).forEach(function(id) {
      if (typeof id !== "string" || !hat(d.idx, id) || !gesehen[id]) {
        return;
      }
      var it = d.idx[id];
      if (!it.vorrat && !it.immer) {
        aus[id] = true;
      }
    });
    return {
      je: je,
      aus: aus
    };
  }
  function standAus(d, e) {
    var rf = {};
    d.plaetze.forEach(function(p) {
      rf[p.id] = e.je[p.id].filter(function(id) {
        return !d.idx[id].fest;
      });
    });
    return {
      v: 1,
      reihenfolge: rf,
      aus: Object.keys(e.aus)
    };
  }
  function ordnen(o) {
    o = o || {};
    var d = beschreibung(o, o.fassung);
    var e = einteilen(d, o.stand);
    var plaetze = {}, sichtbar = {}, aus = {};
    d.plaetze.forEach(function(p) {
      plaetze[p.id] = e.je[p.id].slice();
      sichtbar[p.id] = e.je[p.id].filter(function(id) {
        return !e.aus[id];
      });
    });
    Object.keys(e.aus).forEach(function(id) {
      aus[id] = true;
    });
    return {
      plaetze: plaetze,
      sichtbar: sichtbar,
      aus: aus,
      stand: standAus(d, e)
    };
  }
  function pruefen(seite, stand) {
    var art = regelArt(seite);
    if (!art || !stand || typeof stand !== "object" || Array.isArray(stand)) {
      return null;
    }
    var keys = Object.keys(stand);
    for (var i = 0; i < keys.length; i++) {
      if ([ "v", "reihenfolge", "aus" ].indexOf(keys[i]) < 0) {
        return null;
      }
    }
    if (stand.v !== void 0 && stand.v !== 1) {
      return null;
    }
    var rf = stand.reihenfolge;
    if (!rf || typeof rf !== "object" || Array.isArray(rf)) {
      return null;
    }
    var gesehen = Object.create(null), zahl = 0, raus = {};
    var pk = Object.keys(rf);
    for (i = 0; i < pk.length; i++) {
      var p = pk[i];
      if (!hat(REGEL_RE[art], p) || !Array.isArray(rf[p])) {
        return null;
      }
      raus[p] = [];
      for (var j = 0; j < rf[p].length; j++) {
        var id = rf[p][j];
        if (typeof id !== "string" || gesehen[id] || !idErlaubt(seite, p, id) || ++zahl > ANZEIGEN_MAX) {
          return null;
        }
        gesehen[id] = true;
        raus[p].push(id);
      }
    }
    var a = stand.aus === void 0 ? [] : stand.aus;
    if (!Array.isArray(a) || a.length > ANZEIGEN_MAX) {
      return null;
    }
    var ausRaus = [], ausGes = Object.create(null);
    for (i = 0; i < a.length; i++) {
      var x = a[i];
      var irgendwo = typeof x === "string" && Object.keys(REGEL_RE[art]).some(function(pl) {
        return idErlaubt(seite, pl, x);
      });
      if (!irgendwo || ausGes[x]) {
        return null;
      }
      ausGes[x] = true;
      ausRaus.push(x);
    }
    return {
      v: 1,
      reihenfolge: raus,
      aus: ausRaus
    };
  }
  var z = null;
  var zug = null;
  var ansageUhr = null;
  function fassungZustand(f) {
    return z && hat(z.fz, f) ? z.fz[f] : null;
  }
  function aktuell() {
    return fassungZustand(z.fassung);
  }
  function oeffnen(cfg) {
    if (!cfg || typeof cfg !== "object" || !window.UI || !UI.openSheet) {
      return false;
    }
    var art = regelArt(cfg.seite);
    if (!art) {
      if (window.console) {
        console.warn("Anordnen: unbekannte Seite", cfg.seite);
      }
      return false;
    }
    if (typeof cfg.speichern !== "function") {
      if (window.console) {
        console.warn("Anordnen: speichern fehlt");
      }
      return false;
    }
    var fassungen = (Array.isArray(cfg.fassungen) ? cfg.fassungen : FASSUNGEN).filter(function(f, i, a) {
      return FASSUNGEN.indexOf(f) >= 0 && a.indexOf(f) === i;
    });
    if (!fassungen.length) {
      fassungen = FASSUNGEN.slice();
    }
    var fassung = fassungen.indexOf(cfg.fassung) >= 0 ? cfg.fassung : fassungen[0];
    zugAbbrechen();
    try {
      bilderMerken(document);
    } catch (x) {}
    z = {
      cfg: cfg,
      seite: cfg.seite,
      art: art,
      fassungen: fassungen,
      fassung: fassung,
      fz: {},
      sofort: cfg.sofort !== false,
      vorschau: cfg.vorschau !== false,
      titel: text(cfg.titel, NAME_MAX) || standardTitel(art, cfg.seite),
      satz: text(cfg.satz, 300),
      speichertGerade: false,
      nochmal: {},
      alle: null,
      nr: 0,
      vorschauOffen: !!(window.matchMedia && window.matchMedia("(min-width: 900px)").matches)
    };
    fassungen.forEach(function(f) {
      var vorhanden = hat(cfg.staende, f) ? cfg.staende[f] : f === fassung && cfg.stand !== void 0 ? cfg.stand : void 0;
      z.fz[f] = {
        d: null,
        e: null,
        roh: vorhanden === void 0 ? null : vorhanden,
        geladen: vorhanden !== void 0 ? "da" : null,
        schmutz: false,
        fehler: null,
        ladeFehler: null
      };
    });
    var fz = aktuell();
    vorbereiten(fassung);
    if (!fz.d || !fz.d.plaetze.length || !fz.d.liste.length && !fz.d.vorrat.length) {
      z = null;
      if (window.console) {
        console.warn("Anordnen: keine Plaetze oder Anzeigen fuer", cfg.seite);
      }
      return false;
    }
    if (fz.geladen === null) {
      laden(fassung, true);
    }
    UI.openSheet('<div class="anr" id="anr" data-anr-seite="' + esc(cfg.seite) + '"><div class="anr-inhalt" id="anr-inhalt">' + html() + '</div><p class="anr-ansage" id="anr-ansage" role="status" aria-live="polite"></p></div>', {
      schutz: true
    });
    if (inhalt()) {
      bilderEinsetzen(inhalt());
    }
    schutzSetzen();
    return true;
  }
  function standardTitel(art, seite) {
    if (art === "start") {
      return "Start anordnen";
    }
    if (/^oeffentlich:/.test(seite)) {
      return art === "statistik" ? "Statistik des Links anordnen" : "Link anordnen";
    }
    return art === "statistik" ? "Statistik anordnen" : "Übersicht anordnen";
  }
  function vorbereiten(f) {
    var fz = fassungZustand(f);
    if (!fz) {
      return;
    }
    try {
      fz.d = beschreibung(z.cfg, f);
    } catch (e) {
      fz.d = beschreibung({
        seite: z.seite,
        plaetze: [],
        liste: []
      }, f);
      if (window.console) {
        console.warn("Anordnen: Liste der Seite liess sich nicht lesen", e);
      }
    }
    fz.e = einteilen(fz.d, fz.roh);
  }
  function laden(f, still) {
    var fz = fassungZustand(f);
    if (!fz) {
      return;
    }
    if (typeof z.cfg.laden !== "function") {
      fz.geladen = "da";
      fz.roh = null;
      vorbereiten(f);
      return;
    }
    var r;
    try {
      r = z.cfg.laden(f);
    } catch (e) {
      r = Promise.reject(e);
    }
    if (!r || typeof r.then !== "function") {
      fz.geladen = "da";
      fz.roh = r || null;
      vorbereiten(f);
      return;
    }
    var meins = z;
    fz.geladen = "laeuft";
    fz.ladeFehler = null;
    r.then(function(stand) {
      if (z !== meins) {
        return;
      }
      fz.geladen = "da";
      fz.roh = stand || null;
      vorbereiten(f);
      if (!still || z.fassung === f) {
        zeichnen(null);
      }
    }, function(e) {
      if (z !== meins) {
        return;
      }
      fz.geladen = "fehler";
      fz.ladeFehler = fehlerVon(e, "laden");
      zeichnen(null);
    });
  }
  function html() {
    var fz = aktuell();
    var f = z.fassung;
    var h = '<div class="sheet-title" id="anr-titel">' + esc(z.titel) + "</div>";
    if (z.satz) {
      h += '<p class="sheet-sub anr-satz">' + esc(z.satz) + "</p>";
    }
    var ander = z.fassungen.filter(function(x) {
      return x !== f;
    })[0];
    if (z.fassungen.length > 1) {
      h += '<div class="n-segment seg-row anr-fassung" role="group" aria-label="Fassung">' + z.fassungen.map(function(x) {
        return '<button type="button" class="seg" data-action="anr-fassung" data-wert="' + x + '" aria-pressed="' + (x === f ? "true" : "false") + '">' + FASSUNG_NAME[x] + "</button>";
      }).join("") + "</div>";
    }
    if (fz.geladen === "laeuft") {
      return h + '<p class="anr-laedt sub" data-laedt="1">Die ' + FASSUNG_NAME[f] + "-Fassung wird geholt …</p>" + fussHtml();
    }
    if (fz.geladen === "fehler") {
      return h + zustandHtml(fz.ladeFehler, "anr-laden", "Noch einmal holen") + fussHtml();
    }
    h += '<p class="anr-hinweis sub">' + (ander ? "Gilt nur für die " + FASSUNG_NAME[f] + "-Fassung. " : "") + "Pfeile oder Griff ändern die Reihenfolge, der Schalter blendet aus." + (z.sofort ? " Jede Änderung gilt sofort." : " Erst „Speichern“ übernimmt die Änderung.") + "</p>";
    if (z.vorschau) {
      h += vorschauHtml(fz);
    }
    fz.d.plaetze.forEach(function(p) {
      h += gruppeHtml(fz, p);
    });
    h += vorratHtml(fz);
    if (fz.fehler) {
      h += zustandHtml(fz.fehler, "anr-nochmal", "Noch einmal speichern");
    } else if (z.speichertGerade) {
      h += '<p class="anr-stand sub" data-laedt="1">Wird gespeichert …</p>';
    }
    h += mehrHtml();
    return h + fussHtml();
  }
  function sichtbarZahl(fz, ids) {
    return ids.filter(function(id) {
      return !fz.e.aus[id];
    }).length;
  }
  function vorschauHtml(fz) {
    var d = fz.d;
    var reihen = d.plaetze.filter(function(p) {
      return p.art === "reihe";
    });
    var spalten = d.plaetze.filter(function(p) {
      return p.art !== "reihe";
    });
    var alle = 0, sicht = 0;
    function platzKnopf(p) {
      var ids = fz.e.je[p.id];
      var s = ids.filter(function(id) {
        return !fz.e.aus[id];
      });
      alle += ids.length;
      sicht += s.length;
      var zeigen = s.slice(0, 6);
      return '<button type="button" class="anr-v-platz" data-action="anr-sprung" data-platz="' + esc(p.id) + '" aria-label="' + esc(p.name + ": " + s.length + " von " + ids.length + " sichtbar. Zur Gruppe springen.") + '">' + (d.mitPlaetzen ? '<span class="anr-v-name" aria-hidden="true">' + esc(p.name) + "</span>" : "") + (zeigen.length ? zeigen.map(function(id) {
        return '<span class="anr-v-block" aria-hidden="true">' + esc(d.idx[id].name) + "</span>";
      }).join("") : '<span class="anr-v-leer" aria-hidden="true">leer</span>') + (s.length > zeigen.length ? '<span class="anr-v-mehr" aria-hidden="true">und ' + (s.length - zeigen.length) + " weitere</span>" : "") + "</button>";
    }
    var innen = "";
    if (reihen.length) {
      innen += '<div class="anr-v-reihen">' + reihen.map(platzKnopf).join("") + "</div>";
    }
    if (spalten.length) {
      innen += '<div class="anr-v-spalten anr-spalten-' + Math.min(spalten.length, 4) + '">' + spalten.map(platzKnopf).join("") + "</div>";
    }
    return '<details class="anr-vorschau"' + (z.vorschauOffen ? " open" : "") + '><summary class="n-gruppe-kopf anr-v-titel" id="anr-v-titel">Vorschau ' + FASSUNG_NAME[z.fassung] + ' <span class="anr-zahl">' + sicht + " von " + alle + ' sichtbar</span></summary><div class="anr-geraet" data-fassung="' + z.fassung + '">' + innen + "</div></details>";
  }
  function schrittZiel(fz, id, richtung) {
    var it = fz.d.idx[id];
    if (!it || it.fest) {
      return null;
    }
    var pl = fz.d.plaetze;
    var pi = -1, i = -1;
    for (var k = 0; k < pl.length; k++) {
      var x = fz.e.je[pl[k].id].indexOf(id);
      if (x >= 0) {
        pi = k;
        i = x;
        break;
      }
    }
    if (pi < 0 || !pl[pi].ordnen) {
      return null;
    }
    var liste = fz.e.je[pl[pi].id];
    var feste = liste.filter(function(y) {
      return fz.d.idx[y].fest;
    }).length;
    if (richtung < 0 && i - 1 >= feste) {
      return {
        platz: pl[pi].id,
        index: i - 1
      };
    }
    if (richtung > 0 && i + 1 < liste.length) {
      return {
        platz: pl[pi].id,
        index: i + 1
      };
    }
    for (var q = pi + richtung; q >= 0 && q < pl.length; q += richtung) {
      var p = pl[q];
      if (!p.ordnen || it.erlaubt.indexOf(p.id) < 0) {
        continue;
      }
      var l2 = fz.e.je[p.id];
      var f2 = l2.filter(function(y) {
        return fz.d.idx[y].fest;
      }).length;
      return {
        platz: p.id,
        index: richtung < 0 ? l2.length : f2
      };
    }
    return null;
  }
  function gruppeHtml(fz, p) {
    var d = fz.d;
    var ids = fz.e.je[p.id];
    var h = '<section class="anr-gruppe" aria-labelledby="anr-g-' + esc(p.id) + '">';
    if (d.mitPlaetzen || d.plaetze.length > 1) {
      h += '<h3 class="n-gruppe-kopf anr-gruppe-kopf" id="anr-g-' + esc(p.id) + '" tabindex="-1">' + esc(p.name) + ' <span class="anr-zahl">' + sichtbarZahl(fz, ids) + " von " + ids.length + " sichtbar</span></h3>";
    } else {
      h += '<h3 class="n-gruppe-kopf anr-gruppe-kopf" id="anr-g-' + esc(p.id) + '" tabindex="-1">Anzeigen <span class="anr-zahl">' + sichtbarZahl(fz, ids) + " von " + ids.length + " sichtbar</span></h3>";
    }
    if (p.hinweis) {
      h += '<p class="anr-gruppe-hinweis sub">' + esc(p.hinweis) + "</p>";
    }
    h += '<ul class="anr-liste" data-platz="' + esc(p.id) + '" aria-labelledby="anr-g-' + esc(p.id) + '">';
    if (!ids.length) {
      h += '<li class="anr-leer">Hier steht gerade nichts.' + (p.ordnen ? " Hol eine Anzeige mit den Pfeilen oder am Griff hierher." : "") + "</li>";
    }
    ids.forEach(function(id, i) {
      h += zeileHtml(fz, p, id, i, ids.length);
    });
    return h + "</ul></section>";
  }
  var zeilenNr = 0;
  function zeileHtml(fz, p, id, i, n) {
    var it = fz.d.idx[id];
    var aus = !!fz.e.aus[id];
    var k = ++zeilenNr;
    var name = it.name;
    var beweglich = !it.fest && p.ordnen;
    var hoch = beweglich ? schrittZiel(fz, id, -1) : null;
    var runter = beweglich ? schrittZiel(fz, id, 1) : null;
    var unter = it.beschreibung || ((it.fest || it.immer) && it.grund ? it.grund : "");
    var h = '<li class="anr-zeile' + (aus ? " anr-aus" : "") + (it.fest ? " anr-fest" : "") + (beweglich ? "" : " anr-ruhig") + '" data-id="' + esc(id) + '">';
    h += beweglich ? '<span class="anr-griff" data-anr-griff="1" aria-hidden="true">' + SYM_GRIFF + "</span>" : '<span class="anr-griff-platz" aria-hidden="true"></span>';
    h += '<span class="anr-bild" data-anr-bild="' + esc(id) + '" aria-hidden="true"></span>';
    h += '<span class="anr-name" id="anr-n-' + k + '">' + esc(name) + (aus ? '<span class="anr-aus-wort"> (ausgeblendet)</span>' : "") + (unter ? '<small id="anr-b-' + k + '">' + esc(unter) + "</small>" : "") + "</span>";
    if (beweglich) {
      h += '<span class="anr-pfeile"><button type="button" class="anr-hoch" data-action="anr-hoch" data-id="' + esc(id) + '" aria-label="' + esc(name + (hoch ? " nach oben" : " nach oben, steht schon ganz oben")) + '"' + (hoch ? "" : " disabled") + ">" + SYM_HOCH + '</button><button type="button" class="anr-runter" data-action="anr-runter" data-id="' + esc(id) + '" aria-label="' + esc(name + (runter ? " nach unten" : " nach unten, steht schon ganz unten")) + '"' + (runter ? "" : " disabled") + ">" + SYM_RUNTER + "</button></span>";
    }
    if (it.vorrat) {
      h += '<button type="button" class="mini-btn anr-weg" data-action="anr-weg" data-id="' + esc(id) + '" aria-label="' + esc(name + " entfernen") + '">Entfernen</button>';
    } else if (it.fest) {
      h += '<span class="anr-marke n-marke"' + (unter ? ' aria-describedby="anr-b-' + k + '"' : "") + ">fest</span>";
    } else if (it.immer) {
      h += '<span class="anr-marke n-marke"' + (unter ? ' aria-describedby="anr-b-' + k + '"' : "") + ">immer da</span>";
    } else {
      h += '<button type="button" class="pf-schalter n-schalter" role="switch" aria-checked="' + (aus ? "false" : "true") + '" data-action="anr-zeigen" data-id="' + esc(id) + '" aria-label="' + esc(name + " anzeigen") + '"' + (unter ? ' aria-describedby="anr-b-' + k + '"' : "") + "><span></span></button>";
    }
    return h + "</li>";
  }
  function vorratHtml(fz) {
    var d = fz.d;
    var da = Object.create(null);
    d.plaetze.forEach(function(p) {
      fz.e.je[p.id].forEach(function(id) {
        da[id] = true;
      });
    });
    var frei = d.vorrat.filter(function(it) {
      return !da[it.id];
    });
    if (!frei.length) {
      return "";
    }
    var voll = voll_(fz);
    var saetze = Object.keys(voll).filter(function(a) {
      return voll[a];
    }).map(function(a) {
      return '<p class="anr-gruppe-hinweis sub" id="anr-grenze-' + esc(a) + '">' + esc(d.grenzSaetze[a] || "Mehr als " + d.grenzen[a] + " gehen hier nicht. Entferne zuerst eine.") + "</p>";
    }).join("");
    return '<section class="anr-gruppe anr-dazu-gruppe" aria-labelledby="anr-g-dazu"><h3 class="n-gruppe-kopf anr-gruppe-kopf" id="anr-g-dazu" tabindex="-1">Dazunehmen</h3>' + saetze + '<ul class="anr-liste anr-vorrat">' + frei.map(function(it) {
      var gesperrt = it.art && voll[it.art];
      var wohin = d.platz[it.platz] ? "Platz: " + d.platz[it.platz].name : "";
      var unter = [ it.beschreibung, wohin ].filter(Boolean).join(" · ");
      return '<li class="anr-zeile anr-dazu-zeile" data-id="' + esc(it.id) + '"><span class="anr-griff-platz" aria-hidden="true"></span><span class="anr-name">' + esc(it.name) + (unter ? "<small>" + esc(unter) + "</small>" : "") + '</span><button type="button" class="mini-btn anr-dazu" data-action="anr-dazu" data-id="' + esc(it.id) + '" aria-label="' + esc(it.name + " dazunehmen") + '"' + (gesperrt ? ' disabled aria-describedby="anr-grenze-' + esc(it.art) + '"' : "") + ">Dazunehmen</button></li>";
    }).join("") + "</ul></section>";
  }
  function voll_(fz) {
    var zahl = Object.create(null), voll = {};
    fz.d.plaetze.forEach(function(p) {
      fz.e.je[p.id].forEach(function(id) {
        var it = fz.d.idx[id];
        if (it.vorrat && it.art) {
          zahl[it.art] = (zahl[it.art] || 0) + 1;
        }
      });
    });
    Object.keys(fz.d.grenzen).forEach(function(a) {
      voll[a] = (zahl[a] || 0) >= fz.d.grenzen[a];
    });
    return voll;
  }
  function zustandHtml(fe, aktion2, knopf) {
    fe = fe || {};
    return '<div class="n-zustand n-fehler anr-fehler" role="alert"><p class="n-zustand-titel"><b>' + esc(fe.titel || "Das hat nicht geklappt.") + "</b></p>" + (fe.warum ? '<p class="n-zustand-warum">' + esc(fe.warum) + "</p>" : "") + (fe.schritte && fe.schritte.length ? '<ol class="n-zustand-schritte">' + fe.schritte.map(function(s) {
      return "<li>" + esc(s) + "</li>";
    }).join("") + "</ol>" : "") + '<button type="button" class="btn-ghost btn-small" data-action="' + aktion2 + '">' + esc(knopf) + "</button></div>";
  }
  function fehlerVon(e, wobei) {
    var warum = text(e && (e.warum || e.message), 240);
    var schritte = e && Array.isArray(e.schritte) ? e.schritte.map(function(s) {
      return text(s, 200);
    }).filter(Boolean).slice(0, 5) : null;
    if (wobei === "laden") {
      return {
        titel: "Diese Fassung ließ sich nicht holen.",
        warum: warum || "Die Verbindung zum Server ist gerade weg.",
        schritte: schritte || [ "Prüf, ob dein Gerät online ist.", "Tipp auf „Noch einmal holen“." ]
      };
    }
    if (wobei === "alle") {
      return {
        titel: "Nicht auf allen Geräten gespeichert.",
        warum: warum || "Der Server hat die Reihenfolge gerade nicht angenommen.",
        schritte: schritte || [ "Prüf, ob dein Gerät online ist.", "Tipp noch einmal auf „Auf allen Geräten speichern“.", "Auf diesem Gerät gilt die Reihenfolge trotzdem." ]
      };
    }
    return {
      titel: "Die Reihenfolge ist nicht gespeichert.",
      warum: warum || "Das Gerät hat die Änderung gerade nicht abgelegt.",
      schritte: schritte || [ "Tipp auf „Noch einmal speichern“.", "Klappt es wieder nicht: COMMONS neu laden und noch einmal anordnen." ]
    };
  }
  function mehrHtml() {
    var h = '<div class="anr-mehr">';
    if (typeof z.cfg.alleGeraete === "function") {
      var a = z.alle;
      if (a && a.fehler) {
        h += zustandHtml(a.fehler, "anr-alle", "Noch einmal versuchen");
      } else {
        h += '<div class="anr-alle"><button type="button" class="n-schlicht anr-schlicht anr-alle-knopf" data-action="anr-alle" aria-describedby="anr-alle-satz"' + (a && a.laeuft ? " disabled" : "") + '>Auf allen Geräten speichern</button><p class="anr-alle-satz sub" id="anr-alle-satz">' + (a && a.laeuft ? "Wird gespeichert …" : a && a.ok ? "Auf allen Geräten gespeichert." : "Dann gilt diese " + FASSUNG_NAME[z.fassung] + "-Fassung auch auf deinen anderen Geräten.") + "</p></div>";
      }
    }
    h += '<div class="anr-alle"><button type="button" class="n-schlicht anr-schlicht anr-zurueck-knopf" data-action="anr-zurueck" aria-describedby="anr-zurueck-satz">Auf Standard zurücksetzen</button><p class="anr-alle-satz sub" id="anr-zurueck-satz">Nur die ' + FASSUNG_NAME[z.fassung] + "-Fassung: Reihenfolge wie COMMONS sie vorgibt, alles wieder eingeblendet.</p></div>";
    return h + "</div>";
  }
  function fussHtml() {
    var schmutz = !z.sofort && z.fassungen.some(function(f) {
      return z.fz[f].schmutz;
    });
    return '<div class="anr-fuss btn-row">' + (z.sofort ? '<button type="button" class="btn" data-action="anr-fertig">Fertig</button>' : '<button type="button" class="btn" data-action="anr-fertig"' + (z.speichertGerade ? " disabled" : "") + ">" + (z.speichertGerade ? "Wird gespeichert …" : schmutz ? "Speichern" : "Fertig") + "</button>") + "</div>";
  }
  function inhalt() {
    return document.getElementById("anr-inhalt");
  }
  var BILDER = Object.create(null);
  function bilderMerken(wurzel) {
    var r = wurzel || document;
    var marken = r.querySelectorAll ? r.querySelectorAll("[data-anr-schluessel]") : [];
    for (var m = 0; m < marken.length; m++) {
      var c = marken[m].closest ? marken[m].closest(".card, .tile") : null;
      if (c && !c.hasAttribute("data-anr-teil")) {
        c.setAttribute("data-anr-teil", marken[m].getAttribute("data-anr-schluessel"));
      }
    }
    var teile = r.querySelectorAll ? r.querySelectorAll("[data-anr-teil]") : [];
    for (var i = 0; i < teile.length; i++) {
      var el = teile[i];
      if (el.closest && el.closest("#sheet-root")) {
        continue;
      }
      var rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 16) {
        continue;
      }
      BILDER[el.getAttribute("data-anr-teil")] = {
        k: el.cloneNode(true),
        b: rect.width,
        h: rect.height
      };
    }
  }
  function bilderEinsetzen(box) {
    var plaetze = box.querySelectorAll("[data-anr-bild]");
    for (var i = 0; i < plaetze.length; i++) {
      var ort = plaetze[i], g = BILDER[ort.getAttribute("data-anr-bild")];
      if (!g) {
        continue;
      }
      var breite = 88, s = breite / g.b, hoch = Math.max(24, Math.min(64, Math.round(g.h * s)));
      var k = g.k.cloneNode(true);
      k.removeAttribute("id");
      k.removeAttribute("data-anr-teil");
      var mitId = k.querySelectorAll("[id]");
      for (var j = 0; j < mitId.length; j++) {
        mitId[j].removeAttribute("id");
      }
      var innen = document.createElement("div");
      innen.className = "anr-bild-innen";
      innen.setAttribute("inert", "");
      innen.style.width = Math.round(g.b) + "px";
      innen.style.transform = "scale(" + s.toFixed(4) + ")";
      innen.appendChild(k);
      ort.style.height = hoch + "px";
      ort.appendChild(innen);
      ort.classList.add("anr-bild-da");
    }
  }
  function zeichnen(fokus, ansage) {
    var box = inhalt();
    if (!z || !box) {
      return;
    }
    var vorher = !fokus && box.contains(document.activeElement) ? fokusMerken() : null;
    zeilenNr = 0;
    box.innerHTML = html();
    bilderEinsetzen(box);
    schutzSetzen();
    if (fokus) {
      fokusSetzen(fokus);
    } else if (vorher) {
      fokusSetzen(vorher);
    }
    if (ansage) {
      sagen(ansage);
    }
  }
  function holeFokus(el) {
    if (!el) {
      return;
    }
    if (!el.hasAttribute("tabindex") && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      el.setAttribute("tabindex", "-1");
    }
    try {
      el.focus({
        preventScroll: true
      });
    } catch (e) {}
    try {
      if (el.scrollIntoView) {
        el.scrollIntoView({
          block: "nearest"
        });
      }
    } catch (e) {}
  }
  function zeileVon(id) {
    var box = inhalt();
    if (!box) {
      return null;
    }
    var l = box.querySelectorAll(".anr-zeile[data-id]");
    for (var i = 0; i < l.length; i++) {
      if (l[i].getAttribute("data-id") === id && !l[i].classList.contains("anr-dazu-zeile")) {
        return l[i];
      }
    }
    return null;
  }
  function fokusSetzen(fk) {
    var box = inhalt();
    if (!box) {
      return;
    }
    var ziel = null;
    if (fk.id) {
      var zeile = zeileVon(fk.id);
      if (zeile) {
        var h = zeile.querySelector(".anr-hoch"), r = zeile.querySelector(".anr-runter");
        var frei = function(b) {
          return b && !b.disabled ? b : null;
        };
        if (fk.art === "hoch") {
          ziel = frei(h) || frei(r);
        } else if (fk.art === "runter") {
          ziel = frei(r) || frei(h);
        } else if (fk.art === "zeigen") {
          ziel = zeile.querySelector('[data-action="anr-zeigen"]');
        }
        if (!ziel) {
          ziel = zeile.querySelector("button:not([disabled])");
        }
      }
    }
    if (!ziel && fk.platz) {
      ziel = document.getElementById("anr-g-" + fk.platz);
    }
    if (!ziel && fk.sel) {
      ziel = box.querySelector(fk.sel);
    }
    if (!ziel) {
      ziel = document.getElementById("anr-titel");
    }
    holeFokus(ziel);
  }
  function sagen(satz) {
    var el = document.getElementById("anr-ansage");
    if (!el) {
      return;
    }
    el.textContent = "";
    clearTimeout(ansageUhr);
    ansageUhr = setTimeout(function() {
      if (el.isConnected) {
        el.textContent = satz;
      }
    }, 60);
  }
  function schutzSetzen() {
    var wurzel = document.getElementById("anr");
    if (!wurzel || !z) {
      return;
    }
    var offen = z.fassungen.some(function(f) {
      return z.fz[f].schmutz || z.fz[f].fehler;
    });
    if (offen) {
      wurzel.setAttribute("data-schutz", "Deine neue Reihenfolge ist noch nicht gespeichert.");
    } else {
      wurzel.removeAttribute("data-schutz");
    }
  }
  function platzName(fz, pid) {
    var p = fz.d.platz[pid];
    return fz.d.mitPlaetzen && p ? p.name + ", " : "";
  }
  function wo(fz, id) {
    for (var i = 0; i < fz.d.plaetze.length; i++) {
      var p = fz.d.plaetze[i], l = fz.e.je[p.id], x = l.indexOf(id);
      if (x >= 0) {
        return platzName(fz, p.id) + "Platz " + (x + 1) + " von " + l.length;
      }
    }
    return "";
  }
  function setzenNach(fz, id, platz, index) {
    fz.d.plaetze.forEach(function(p) {
      var l = fz.e.je[p.id], i = l.indexOf(id);
      if (i >= 0) {
        l.splice(i, 1);
      }
    });
    var ziel = fz.e.je[platz];
    ziel.splice(Math.max(0, Math.min(index, ziel.length)), 0, id);
  }
  function geaendert(fz, fokus, ansage) {
    fz.roh = standAus(fz.d, fz.e);
    fz.e = einteilen(fz.d, fz.roh);
    if (z.sofort) {
      sichern(z.fassung);
    } else {
      fz.schmutz = true;
    }
    zeichnen(fokus, ansage);
  }
  function blattZu() {
    if (document.getElementById("anr") && window.UI && UI.closeSheet) {
      UI.closeSheet();
    }
  }
  function sichern(f) {
    var fz = fassungZustand(f);
    if (!fz) {
      return;
    }
    if (z.speichertGerade) {
      z.nochmal[f] = true;
      return;
    }
    var stand = standAus(fz.d, fz.e);
    var r;
    try {
      r = z.cfg.speichern(stand, f);
    } catch (e) {
      r = Promise.reject(e);
    }
    if (r && typeof r.then === "function") {
      var meins = z;
      z.speichertGerade = true;
      r.then(function(ok) {
        if (z !== meins) {
          return;
        }
        fz.fehler = ok === false ? fehlerVon(null, "sichern") : null;
        if (ok !== false) {
          fz.schmutz = false;
        }
      }, function(e) {
        if (z !== meins) {
          return;
        }
        fz.fehler = fehlerVon(e, "sichern");
      }).then(function() {
        if (z !== meins) {
          return;
        }
        z.speichertGerade = false;
        var weiter = Object.keys(z.nochmal);
        z.nochmal = {};
        weiter.forEach(sichern);
        zeichnen(null);
        if (fz.fehler) {
          sagen("Nicht gespeichert.");
        }
        fertigPruefen();
      });
      return;
    }
    if (r === false) {
      fz.fehler = fehlerVon(null, "sichern");
    } else {
      fz.fehler = null;
      fz.schmutz = false;
    }
  }
  var fertigWartet = false;
  function offeneAenderungen() {
    return z.fassungen.some(function(f) {
      return z.fz[f].schmutz || z.fz[f].fehler;
    });
  }
  function fertigPruefen() {
    if (!fertigWartet || !z || z.speichertGerade) {
      return;
    }
    fertigWartet = false;
    if (!offeneAenderungen()) {
      blattZu();
    }
  }
  function fokusMerken() {
    var a = document.activeElement;
    if (!a || !a.closest) {
      return null;
    }
    var zeile = a.closest(".anr-zeile");
    if (zeile && !zeile.classList.contains("anr-dazu-zeile")) {
      var art = a.classList.contains("anr-hoch") ? "hoch" : a.classList.contains("anr-runter") ? "runter" : a.getAttribute("data-action") === "anr-zeigen" ? "zeigen" : "";
      return {
        id: zeile.getAttribute("data-id"),
        art: art
      };
    }
    var act = a.getAttribute("data-action");
    if (!act || !/^[a-z-]+$/.test(act)) {
      return a.id && /^anr-g-[a-z0-9_-]+$/.test(a.id) ? {
        platz: a.id.slice(6)
      } : null;
    }
    var platz = a.getAttribute("data-platz"), w = a.getAttribute("data-wert");
    return {
      sel: '[data-action="' + act + '"]' + (platz && /^[a-z0-9_-]+$/.test(platz) ? '[data-platz="' + platz + '"]' : "") + (w && /^[a-z]+$/.test(w) ? '[data-wert="' + w + '"]' : "")
    };
  }
  function aktion(a, el) {
    if (!z) {
      return;
    }
    var fz = aktuell();
    var id = el.getAttribute("data-id");
    if (a === "anr-fassung") {
      var w = el.getAttribute("data-wert");
      if (z.fassungen.indexOf(w) < 0 || w === z.fassung) {
        return;
      }
      z.fassung = w;
      z.alle = null;
      var neu = aktuell();
      if (!neu.d) {
        vorbereiten(w);
      }
      if (neu.geladen === null) {
        laden(w, false);
      }
      zeichnen({
        sel: '[data-action="anr-fassung"][data-wert="' + w + '"]'
      }, FASSUNG_NAME[w] + "-Fassung.");
      return;
    }
    if (a === "anr-laden") {
      laden(z.fassung, false);
      zeichnen(null);
      return;
    }
    if (a === "anr-sprung") {
      var pid = el.getAttribute("data-platz");
      if (fz.d && fz.d.platz[pid]) {
        fokusSetzen({
          platz: pid
        });
      }
      return;
    }
    if (a === "anr-fertig") {
      if (z.sofort) {
        if (UI.schliessenGewuenscht) {
          UI.schliessenGewuenscht(false);
        } else {
          UI.closeSheet();
        }
        return;
      }
      if (z.speichertGerade) {
        return;
      }
      var dreckig = z.fassungen.filter(function(f) {
        return z.fz[f].schmutz || z.fz[f].fehler;
      });
      if (!dreckig.length) {
        blattZu();
        return;
      }
      fertigWartet = true;
      dreckig.forEach(sichern);
      if (!z.speichertGerade && !offeneAenderungen()) {
        fertigWartet = false;
        blattZu();
        return;
      }
      if (!z.speichertGerade) {
        fertigWartet = false;
      }
      zeichnen({
        sel: '[data-action="anr-fertig"]'
      }, z.speichertGerade ? "Wird gespeichert." : "Nicht gespeichert.");
      return;
    }
    if (a === "anr-nochmal") {
      sichern(z.fassung);
      zeichnen({
        sel: '[data-action="anr-fertig"]'
      });
      return;
    }
    if (a === "anr-alle") {
      alleSpeichern();
      return;
    }
    if (a === "anr-zurueck") {
      zuruecksetzenFragen();
      return;
    }
    if (!fz || !fz.d || !id || !hat(fz.d.idx, id)) {
      return;
    }
    var it = fz.d.idx[id];
    if (a === "anr-hoch" || a === "anr-runter") {
      var r = a === "anr-hoch" ? -1 : 1;
      var ziel = schrittZiel(fz, id, r);
      if (!ziel) {
        return;
      }
      setzenNach(fz, id, ziel.platz, ziel.index);
      geaendert(fz, {
        id: id,
        art: r < 0 ? "hoch" : "runter"
      }, it.name + ", " + wo(fz, id) + ".");
      return;
    }
    if (a === "anr-zeigen") {
      if (it.vorrat || it.immer) {
        return;
      }
      if (fz.e.aus[id]) {
        delete fz.e.aus[id];
      } else {
        fz.e.aus[id] = true;
      }
      geaendert(fz, {
        id: id,
        art: "zeigen"
      }, it.name + (fz.e.aus[id] ? " ausgeblendet." : " eingeblendet."));
      return;
    }
    if (a === "anr-weg") {
      if (!it.vorrat) {
        return;
      }
      var platz = null, idx = 0;
      fz.d.plaetze.forEach(function(p) {
        var i = fz.e.je[p.id].indexOf(id);
        if (i >= 0) {
          platz = p.id;
          idx = i;
        }
      });
      if (!platz) {
        return;
      }
      fz.e.je[platz].splice(idx, 1);
      var nach = fz.e.je[platz][Math.min(idx, fz.e.je[platz].length - 1)];
      geaendert(fz, nach ? {
        id: nach,
        art: "zeigen"
      } : {
        platz: platz
      }, it.name + " entfernt.");
      return;
    }
    if (a === "anr-dazu") {
      if (!it.vorrat || el.disabled || it.art && voll_(fz)[it.art]) {
        return;
      }
      setzenNach(fz, id, it.platz, fz.e.je[it.platz].length);
      geaendert(fz, {
        id: id,
        art: "hoch"
      }, it.name + " dazugenommen: " + wo(fz, id) + ".");
    }
  }
  function zuruecksetzenFragen() {
    var meins = z, f = z.fassung, fz = aktuell();
    var satz = "Die " + FASSUNG_NAME[f] + "-Fassung bekommt wieder die Reihenfolge von COMMONS. Ausgeblendetes wird wieder gezeigt" + (fz.d && fz.d.vorrat.length ? ", Dazugenommenes fällt weg" : "") + ".";
    var p = UI.frage ? UI.frage({
      titel: "Auf Standard zurücksetzen?",
      satz: satz,
      ja: "Zurücksetzen",
      nein: "Abbrechen"
    }) : Promise.resolve(window.confirm("Auf Standard zurücksetzen?\n\n" + satz));
    p.then(function(ja) {
      if (!ja || z !== meins || !inhalt()) {
        return;
      }
      zuruecksetzen(f);
    });
  }
  function zuruecksetzen(f) {
    var fz = fassungZustand(f);
    var fertig = function(stand) {
      fz.roh = stand || null;
      fz.fehler = null;
      fz.e = einteilen(fz.d, fz.roh);
      if (!z.sofort) {
        fz.schmutz = true;
      }
      zeichnen({
        sel: '[data-action="anr-zurueck"]'
      }, "Auf Standard zurückgesetzt.");
    };
    if (!z.sofort) {
      fertig(null);
      return;
    }
    if (typeof z.cfg.zuruecksetzen !== "function") {
      fz.roh = null;
      fz.e = einteilen(fz.d, null);
      fz.roh = standAus(fz.d, fz.e);
      sichern(f);
      zeichnen({
        sel: '[data-action="anr-zurueck"]'
      }, "Auf Standard zurückgesetzt.");
      return;
    }
    var r, meins = z;
    try {
      r = z.cfg.zuruecksetzen(f);
    } catch (e) {
      r = Promise.reject(e);
    }
    if (r && typeof r.then === "function") {
      z.speichertGerade = true;
      zeichnen(null);
      r.then(function(stand) {
        if (z !== meins) {
          return;
        }
        z.speichertGerade = false;
        fertig(stand);
      }, function(e) {
        if (z !== meins) {
          return;
        }
        z.speichertGerade = false;
        fz.fehler = fehlerVon(e, "sichern");
        zeichnen({
          sel: '[data-action="anr-zurueck"]'
        }, "Nicht zurückgesetzt.");
      });
      return;
    }
    if (r === false) {
      fz.fehler = fehlerVon(null, "sichern");
      zeichnen({
        sel: '[data-action="anr-zurueck"]'
      }, "Nicht zurückgesetzt.");
      return;
    }
    fertig(r && typeof r === "object" ? r : null);
  }
  function alleSpeichern() {
    if (typeof z.cfg.alleGeraete !== "function" || z.alle && z.alle.laeuft) {
      return;
    }
    var meins = z, f = z.fassung, fz = aktuell();
    var r;
    try {
      r = z.cfg.alleGeraete(standAus(fz.d, fz.e), f);
    } catch (e) {
      r = Promise.reject(e);
    }
    z.alle = {
      laeuft: true
    };
    zeichnen({
      sel: ".anr-alle-knopf"
    });
    Promise.resolve(r).then(function(ok) {
      if (z !== meins) {
        return;
      }
      z.alle = ok === false ? {
        fehler: fehlerVon(null, "alle")
      } : {
        ok: true
      };
      zeichnen({
        sel: ".anr-alle-knopf"
      }, z.alle.ok ? "Auf allen Geräten gespeichert." : "Nicht auf allen Geräten gespeichert.");
    }, function(e) {
      if (z !== meins) {
        return;
      }
      z.alle = {
        fehler: fehlerVon(e, "alle")
      };
      zeichnen({
        sel: '[data-action="anr-alle"]'
      }, "Nicht auf allen Geräten gespeichert.");
    });
  }
  function rollerVon(el) {
    var x = el && el.parentElement;
    while (x && x !== document.body) {
      var s = getComputedStyle(x).overflowY;
      if ((s === "auto" || s === "scroll") && x.scrollHeight > x.clientHeight) {
        return x;
      }
      x = x.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }
  function zugStart(ev) {
    if (!z || zug || !ev.target || !ev.target.closest) {
      return;
    }
    var g = ev.target.closest("[data-anr-griff]");
    if (!g || !inhalt() || !inhalt().contains(g) || ev.pointerType === "mouse" && ev.button !== 0) {
      return;
    }
    var zeile = g.closest(".anr-zeile");
    var fz = aktuell();
    var id = zeile && zeile.getAttribute("data-id");
    if (!id || !fz || !fz.d || !hat(fz.d.idx, id)) {
      return;
    }
    ev.preventDefault();
    try {
      g.setPointerCapture(ev.pointerId);
    } catch (e) {}
    var roller = rollerVon(zeile);
    zug = {
      id: id,
      zeile: zeile,
      griff: g,
      pid: ev.pointerId,
      y0: ev.clientY,
      y: ev.clientY,
      roller: roller,
      roll0: roller.scrollTop,
      ziel: null,
      bewegt: false,
      v: 0,
      uhr: 0
    };
    zeile.classList.add("anr-zieht");
    document.documentElement.classList.add("anr-zieht-gerade");
  }
  function zielFinden(y) {
    var fz = aktuell(), it = fz.d.idx[zug.id], best = null;
    fz.d.plaetze.forEach(function(p) {
      if (!p.ordnen || it.erlaubt.indexOf(p.id) < 0) {
        return;
      }
      var ul = null, uls = inhalt().querySelectorAll(".anr-liste[data-platz]");
      for (var i = 0; i < uls.length; i++) {
        if (uls[i].getAttribute("data-platz") === p.id) {
          ul = uls[i];
        }
      }
      if (!ul) {
        return;
      }
      var zeilen = Array.prototype.filter.call(ul.children, function(c) {
        return c.classList.contains("anr-zeile") && c !== zug.zeile;
      });
      var ids = fz.e.je[p.id].filter(function(x) {
        return x !== zug.id;
      });
      var feste = ids.filter(function(x) {
        return fz.d.idx[x].fest;
      }).length;
      var rects = zeilen.map(function(c) {
        return c.getBoundingClientRect();
      });
      var ur = ul.getBoundingClientRect();
      for (var k = feste; k <= ids.length; k++) {
        var yk = k < rects.length ? rects[k].top : rects.length ? rects[rects.length - 1].bottom : ur.top + ur.height / 2;
        var abst = Math.abs(y - yk);
        if (!best || abst < best.abst) {
          best = {
            abst: abst,
            platz: p.id,
            index: k,
            vor: k < zeilen.length ? zeilen[k] : null,
            letzte: zeilen[zeilen.length - 1] || null,
            ul: ul
          };
        }
      }
    });
    return best;
  }
  function zielZeigen(ziel) {
    var box = inhalt();
    Array.prototype.forEach.call(box.querySelectorAll(".anr-ziel, .anr-ziel-ende, .anr-ziel-leer"), function(el) {
      el.classList.remove("anr-ziel", "anr-ziel-ende", "anr-ziel-leer");
    });
    if (!ziel) {
      return;
    }
    if (ziel.vor) {
      ziel.vor.classList.add("anr-ziel");
    } else if (ziel.letzte) {
      ziel.letzte.classList.add("anr-ziel-ende");
    } else {
      ziel.ul.classList.add("anr-ziel-leer");
    }
  }
  function zugSchritt() {
    if (!zug) {
      return;
    }
    var dy = zug.y - zug.y0 + (zug.roller.scrollTop - zug.roll0);
    zug.zeile.style.transform = "translateY(" + dy.toFixed(1) + "px)";
    zug.ziel = zielFinden(zug.y);
    zielZeigen(zug.ziel);
  }
  function rollUhr() {
    if (!zug) {
      return;
    }
    if (zug.v) {
      var vor = zug.roller.scrollTop;
      zug.roller.scrollTop += zug.v;
      if (zug.roller.scrollTop !== vor) {
        zugSchritt();
      }
    }
    zug.uhr = window.requestAnimationFrame ? requestAnimationFrame(rollUhr) : 0;
  }
  function zugBewegen(ev) {
    if (!zug || ev.pointerId !== zug.pid) {
      return;
    }
    ev.preventDefault();
    zug.y = ev.clientY;
    if (Math.abs(zug.y - zug.y0) > 4) {
      zug.bewegt = true;
    }
    var r = zug.roller === document.scrollingElement || zug.roller === document.documentElement ? {
      top: 0,
      bottom: window.innerHeight
    } : zug.roller.getBoundingClientRect();
    var fuss = inhalt().querySelector(".anr-fuss");
    var unten = fuss ? Math.min(r.bottom, fuss.getBoundingClientRect().top) : r.bottom;
    zug.v = zug.y < r.top + 48 ? -8 : zug.y > unten - 48 ? 8 : 0;
    if (zug.v && !zug.uhr) {
      rollUhr();
    }
    zugSchritt();
  }
  function zugEnde(ev) {
    if (!zug || ev && ev.pointerId !== zug.pid) {
      return;
    }
    var g = zug;
    zugAbbrechen();
    if (!ev || ev.type !== "pointerup" || !g.bewegt || !g.ziel || !z) {
      return;
    }
    var fz = aktuell(), it = fz.d.idx[g.id];
    var vorPlatz = null, vorIdx = -1;
    fz.d.plaetze.forEach(function(p) {
      var i = fz.e.je[p.id].indexOf(g.id);
      if (i >= 0) {
        vorPlatz = p.id;
        vorIdx = i;
      }
    });
    if (vorPlatz === g.ziel.platz && vorIdx === g.ziel.index) {
      return;
    }
    setzenNach(fz, g.id, g.ziel.platz, g.ziel.index);
    geaendert(fz, null, it.name + ", " + wo(fz, g.id) + ".");
  }
  function zugAbbrechen() {
    if (!zug) {
      return;
    }
    var g = zug;
    zug = null;
    if (g.uhr && window.cancelAnimationFrame) {
      cancelAnimationFrame(g.uhr);
    }
    try {
      g.griff.releasePointerCapture(g.pid);
    } catch (e) {}
    if (g.zeile) {
      g.zeile.classList.remove("anr-zieht");
      g.zeile.style.transform = "";
    }
    document.documentElement.classList.remove("anr-zieht-gerade");
    if (inhalt()) {
      zielZeigen(null);
    }
  }
  document.addEventListener("click", function(ev) {
    if (!z || !ev.target || !ev.target.closest) {
      return;
    }
    var el = ev.target.closest("[data-action]");
    var box = inhalt();
    if (!el || !box || !box.contains(el)) {
      return;
    }
    var a = el.getAttribute("data-action");
    if (a.indexOf("anr-") !== 0 || el.disabled) {
      return;
    }
    aktion(a, el);
  });
  document.addEventListener("toggle", function(ev) {
    var t = ev.target;
    if (z && t && t.classList && t.classList.contains("anr-vorschau") && inhalt() && inhalt().contains(t)) {
      z.vorschauOffen = !!t.open;
    }
  }, true);
  if (window.PointerEvent) {
    document.addEventListener("pointerdown", zugStart);
    document.addEventListener("pointermove", zugBewegen, {
      passive: false
    });
    document.addEventListener("pointerup", zugEnde);
    document.addEventListener("pointercancel", zugEnde);
  }
  function aufraeumen() {
    if (zug && !document.getElementById("anr")) {
      zugAbbrechen();
    }
  }
  if (typeof MutationObserver !== "undefined") {
    var beobachten = function() {
      var root = document.getElementById("sheet-root");
      if (root) {
        new MutationObserver(aufraeumen).observe(root, {
          childList: true
        });
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", beobachten);
    } else {
      beobachten();
    }
  }
  return {
    oeffnen: oeffnen,
    bilderMerken: bilderMerken,
    ordnen: ordnen,
    pruefen: pruefen,
    idErlaubt: idErlaubt,
    offen: function() {
      return !!z && !!document.getElementById("anr");
    },
    schliessen: function() {
      zugAbbrechen();
      blattZu();
    },
    REGELN: REGELN,
    GRENZEN: {
      anzeigen: ANZEIGEN_MAX,
      idZeichen: ID_MAX
    }
  };
}();
