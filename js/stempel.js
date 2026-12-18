var Stempel = function() {
  "use strict";
  var esc = UI.esc;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var TAG = /^\d{4}-\d{2}-\d{2}$/;
  var ROLLE = {
    inhaber: "Inhaber",
    chef: "Chef",
    mitarbeiter: "Mitarbeiter"
  };
  var H16 = 16 * 36e5;
  var TON_MAX = 300;
  var TON_GRENZE = 1e6;
  var B64_MAX = 14e5;
  var NACHSEHEN_MS = 6e4;
  var MITSCHRIFT = "commons.stempel.mitschrift";
  var ZEITRAUM = {
    woche: "Diese Woche",
    vorwoche: "Letzte Woche",
    monat: "Dieser Monat",
    vormonat: "Letzter Monat"
  };
  var WT = [ "So", "Mo", "Di", "Mi", "Do", "Fr", "Sa" ];
  var ART = {
    tag: "Tagesbericht",
    frueh: "Morgenbericht",
    abend: "Abendbericht",
    woche: "Wochenbericht"
  };
  var WOCHENTAGE = [ "", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag" ];
  var PAPIER_TYP = /^(image\/(jpeg|png|webp)|application\/pdf)$/;
  var MAX_PAPIER_B64 = 28e5;
  var konto = null;
  var ueb = {
    daten: null,
    stand: null,
    am: 0,
    laeuft: false,
    fehler: null,
    warte: []
  };
  var listen = {};
  var letztesHtml = null;
  var nachholen = false;
  var schnell = {
    notiz: "",
    pause: null
  };
  var entwurf = null;
  var aufnahme = null;
  var hoerUrls = [];
  function designNeu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  function ichId() {
    return Api.loggedIn() && Api.profile && Api.profile.id ? String(Api.profile.id).toLowerCase() : null;
  }
  function kontoPruefen() {
    var id = ichId();
    if (id !== konto) {
      konto = id;
      schnell = {
        notiz: "",
        pause: null
      };
      leeren();
    }
  }
  function leeren() {
    ueb = {
      daten: null,
      stand: null,
      am: 0,
      laeuft: false,
      fehler: null,
      warte: []
    };
    listen = {};
    letztesHtml = null;
    nachholen = false;
    entwurf = null;
    tonAus(true);
    hoerUrls.forEach(function(u) {
      try {
        URL.revokeObjectURL(u);
      } catch (e) {}
    });
    hoerUrls = [];
  }
  Api.on("auth-lost", function() {
    konto = null;
    leeren();
  });
  var WIEN_TAG = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Vienna",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  var WIEN_UHR = new Intl.DateTimeFormat("de-AT", {
    timeZone: "Europe/Vienna",
    hour: "2-digit",
    minute: "2-digit"
  });
  function wienTag(ms) {
    return WIEN_TAG.format(new Date(ms));
  }
  function heute() {
    return wienTag(Date.now());
  }
  function uhr(iso) {
    var t = Date.parse(iso);
    return isFinite(t) ? WIEN_UHR.format(new Date(t)) : "";
  }
  function tagPlus(t, n) {
    var d = new Date(t + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function tagKurz(t) {
    return t.slice(8, 10) + "." + t.slice(5, 7) + ".";
  }
  function montagVon(t) {
    return tagPlus(t, -((new Date(t + "T12:00:00Z").getUTCDay() + 6) % 7));
  }
  function faelligSatz(l) {
    return (l || []).filter(function(a) {
      return ART[a];
    }).map(function(a) {
      return ART[a];
    }).join(", ");
  }
  function tagName(t) {
    var h = heute();
    if (t === h) {
      return "Heute";
    }
    if (t === tagPlus(h, -1)) {
      return "Gestern";
    }
    return WT[new Date(t + "T12:00:00Z").getUTCDay()] + ", " + tagKurz(t);
  }
  function zeitraum(z) {
    var h = heute();
    var wd = (new Date(h + "T12:00:00Z").getUTCDay() + 6) % 7;
    if (z === "vorwoche") {
      var mo = tagPlus(h, -wd - 7);
      return {
        von: mo,
        bis: tagPlus(mo, 6)
      };
    }
    if (z === "monat") {
      return {
        von: h.slice(0, 8) + "01",
        bis: h
      };
    }
    if (z === "vormonat") {
      var letzter = tagPlus(h.slice(0, 8) + "01", -1);
      return {
        von: letzter.slice(0, 8) + "01",
        bis: letzter
      };
    }
    return {
      von: tagPlus(h, -wd),
      bis: h
    };
  }
  function dauer(min) {
    var m = Math.max(0, Math.round(Number(min) || 0));
    return m < 60 ? m + " min" : Math.floor(m / 60) + ":" + ("0" + m % 60).slice(-2) + " h";
  }
  function sekText(s) {
    s = Math.max(0, Math.round(Number(s) || 0));
    return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2);
  }
  function lauf(min, an) {
    var m = Math.max(0, Math.round(Number(min) || 0));
    return an ? '<span data-stp-lauf data-min="' + m + '" data-am="' + Date.now() + '">' + esc(dauer(m)) + "</span>" : esc(dauer(m));
  }
  function seitMin(iso) {
    var t = Date.parse(iso);
    return isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 6e4)) : 0;
  }
  function lokalFeld(ms) {
    var d = new Date(ms), p = function(n) {
      return ("0" + n).slice(-2);
    };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function ausFeld(v) {
    var t = Date.parse(String(v || ""));
    return isFinite(t) ? new Date(t).toISOString() : null;
  }
  function hier() {
    return /^#\/stempel(\?|$)/.test(location.hash || "");
  }
  function ziel() {
    var h = location.hash || "";
    var p = /[?&]p=([0-9a-fA-F-]{36})(?:&|$)/.exec(h);
    var w = /[?&]w=([0-9a-fA-F-]{36})(?:&|$)/.exec(h);
    var z = /[?&]z=(woche|vorwoche|monat|vormonat)(?:&|$)/.exec(h);
    var pp = p && UUID.test(p[1]) ? p[1].toLowerCase() : null;
    return {
      p: pp,
      w: pp && w && UUID.test(w[1]) ? w[1].toLowerCase() : null,
      z: z ? z[1] : "woche"
    };
  }
  function adresse(p, z, w) {
    return "#/stempel" + (p ? "?p=" + p + (z && z !== "woche" ? "&z=" + z : "") + (w ? "&w=" + w : "") : "");
  }
  function gehe(p, z, w) {
    var a = adresse(p, z, w);
    if (location.hash === a) {
      zeichnen();
    } else {
      location.hash = a;
    }
  }
  function fehlerArt(err) {
    var c = err && err.daten && err.daten.code;
    if (c === "nicht_eingerichtet" || err && err.status === 400 && /Unbekannte Aktion/.test(String(err.message || ""))) {
      return "nicht_eingerichtet";
    }
    return "fehler";
  }
  function ladeUebersicht(fertig) {
    kontoPruefen();
    if (fertig) {
      ueb.warte.push(fertig);
    }
    if (!Api.loggedIn() || ueb.laeuft) {
      return;
    }
    ueb.laeuft = true;
    var melden = function() {
      var w = ueb.warte;
      ueb.warte = [];
      w.forEach(function(f) {
        try {
          f();
        } catch (e) {}
      });
      ueberallNeu();
    };
    Api.projekte("stempel_uebersicht", {}).then(function(j) {
      ueb.laeuft = false;
      ueb.daten = j && Array.isArray(j.gruppen) ? j : {
        gruppen: []
      };
      ueb.stand = "da";
      ueb.am = Date.now();
      ueb.fehler = null;
      melden();
    }, function(err) {
      ueb.laeuft = false;
      ueb.am = Date.now();
      ueb.stand = fehlerArt(err);
      ueb.fehler = err && err.message || "nicht erreichbar";
      melden();
    });
  }
  function uebVeraltet(ms) {
    return !ueb.laeuft && (!ueb.stand || Date.now() - ueb.am > (ms || 3e4));
  }
  function gruppen() {
    return ueb.daten && Array.isArray(ueb.daten.gruppen) ? ueb.daten.gruppen : [];
  }
  function gruppe(p) {
    var g = gruppen().filter(function(x) {
      return x && x.projekt === p;
    });
    return g.length ? g[0] : null;
  }
  function chef(g) {
    return !!g && (g.rolle === "inhaber" || g.rolle === "chef");
  }
  function listeSchluessel(p, z, w) {
    return p + "|" + z + "|" + (w || "");
  }
  function ladeListe(p, z, w, erzwingen) {
    var k = listeSchluessel(p, z, w);
    var e = listen[k] || (listen[k] = {
      daten: null,
      stand: null,
      am: 0,
      laeuft: false
    });
    if (e.laeuft || !erzwingen && e.stand && Date.now() - e.am < 3e4) {
      return;
    }
    e.laeuft = true;
    var r = zeitraum(z);
    var body = {
      projekt: p,
      von: r.von,
      bis: r.bis
    };
    if (w) {
      body.person = w;
    }
    Api.projekte("stempel_liste", body).then(function(j) {
      e.laeuft = false;
      e.daten = j;
      e.stand = "da";
      e.am = Date.now();
      zeichnenBald();
    }, function(err) {
      e.laeuft = false;
      e.am = Date.now();
      e.stand = fehlerArt(err);
      e.fehler = err && err.message || "nicht erreichbar";
      zeichnenBald();
    });
  }
  function auffrischen() {
    listen = {};
    ladeUebersicht();
  }
  function zeichnenBald() {
    if (!hier()) {
      return;
    }
    var a = document.activeElement;
    if (a && a.hasAttribute && (a.hasAttribute("data-stp-notiz") || a.hasAttribute("data-stp-pause"))) {
      return;
    }
    if (UI.modalOffen ? UI.modalOffen() : UI.sheetOpen()) {
      nachholen = true;
      return;
    }
    zeichnen();
  }
  function schreiben(html) {
    var view = document.getElementById("view");
    if (!view || !hier()) {
      return;
    }
    if (html === letztesHtml && view.querySelector(".stp-seite")) {
      return;
    }
    var y = window.scrollY;
    var neu = !view.querySelector(".stp-seite");
    letztesHtml = html;
    view.innerHTML = html;
    if (!neu && y) {
      window.scrollTo(0, y);
    }
  }
  function zeichnen() {
    if (!hier()) {
      return;
    }
    kontoPruefen();
    var z = ziel();
    schreiben('<div class="stp-seite">' + (z.p ? gruppeSeite(z) : uebersichtSeite()) + "</div>");
  }
  function render() {
    if (!Api.loggedIn()) {
      if (window.Social && Social.renderOnboarding) {
        Social.renderOnboarding(true);
      }
      return;
    }
    kontoPruefen();
    letztesHtml = null;
    if (uebVeraltet(15e3)) {
      ladeUebersicht();
    }
    if (window.Aufgaben && Aufgaben.zentraleLaden) {
      Aufgaben.zentraleLaden(zeichnenBald, false);
    }
    var z = ziel();
    if (z.p) {
      ladeListe(z.p, z.z, z.w, false);
    }
    zeichnen();
  }
  function logo(g, klasse) {
    return g && g.programm && UI.progLogo ? UI.progLogo(g.programm, "stp-logo" + (klasse ? " " + klasse : "")) : '<span class="stp-logo stp-logo-punkt' + (klasse ? " " + klasse : "") + '" aria-hidden="true">' + esc(String(g && g.name || "?").trim().charAt(0).toUpperCase() || "?") + "</span>";
  }
  function standMarke(an) {
    return an ? '<span class="pill pill-gut n-marke n-ok stp-marke stp-an">Läuft</span>' : "";
  }
  function laedtKarte(n) {
    var z = "";
    for (var i = 0; i < (n || 1); i++) {
      z += '<div class="card stp-karte stp-laedt" aria-hidden="true"><span class="laedt">…</span><span class="laedt">…</span></div>';
    }
    return '<div role="status"><span class="sr-only">Wird geholt</span>' + z + "</div>";
  }
  function hinweis(titel, satz, knopf) {
    return '<div class="card notice stp-hinweis"><p class="stp-hinweis-titel">' + esc(titel) + "</p>" + (satz ? '<p class="sub">' + esc(satz) + "</p>" : "") + (knopf || "") + "</div>";
  }
  function kopf(kicker, titel, rechts) {
    return '<div class="kicker">' + esc(kicker) + '</div><div class="page-head-row"><h1 class="page-title">' + esc(titel) + "</h1>" + (rechts || "") + "</div>";
  }
  function infoP(text) {
    return window.Info && Info.punkt ? Info.punkt(text) : "";
  }
  function abschnitt(titel, id, rechts) {
    return '<div class="stp-abschnitt-kopf"><h2 class="kicker n-gruppe-kopf stp-gruppe-kopf" id="' + esc(id) + '">' + esc(titel) + "</h2>" + (rechts || "") + "</div>";
  }
  var PAUSEN = [ 0, 15, 30, 45, 60, 90 ];
  var TAG_KURZ = [ "", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So" ];
  function minuteJetzt() {
    var t = uhr((new Date).toISOString());
    return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  }
  function hm(m) {
    return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + m % 60).slice(-2);
  }
  function ausHm(v) {
    var t = /^(\d{2}):(\d{2})/.exec(String(v || ""));
    return t ? Number(t[1]) * 60 + Number(t[2]) : null;
  }
  function planHeute(g) {
    if (!g || !g.plan || !g.plan.an || !g.plan.tage) {
      return null;
    }
    var t = g.plan.tage[(new Date(heute() + "T12:00:00Z").getUTCDay() + 6) % 7 + 1];
    return Array.isArray(t) && t.length === 3 ? t.map(Number) : null;
  }
  function planRuf(g) {
    var t = planHeute(g);
    if (!t) {
      return "";
    }
    var m = minuteJetzt();
    if (g.offen_seit) {
      return m >= t[1] - 15 ? "aus" : "";
    }
    return m >= t[0] - 15 && m < t[1] && !(Number(g.heute_min) > 0) ? "ein" : "";
  }
  function planPause(g) {
    if (planRuf(g) !== "aus") {
      return 0;
    }
    var p = planHeute(g)[2];
    return p * 6e4 < Date.now() - Date.parse(g.offen_seit) ? p : 0;
  }
  function planRufHtml(gl) {
    return gl.map(function(g) {
      var r = planRuf(g);
      if (!r) {
        return "";
      }
      var t = planHeute(g);
      return '<p class="stp-plan-ruf" role="status">' + esc("Laut Plan jetzt " + (r === "ein" ? "einstempeln (ab " + hm(t[0]) : "ausstempeln (bis " + hm(t[1])) + "): " + (g.name || "Gruppe") + ". Tippe zum Bestätigen.") + "</p>";
    }).join("");
  }
  function kannPlan() {
    return gruppen().filter(function(g) {
      return g && g.kann_plan;
    });
  }
  function planBlatt(p) {
    var kann = kannPlan();
    if (!kann.length) {
      UI.toast("Die Automatik kommt mit dem nächsten Update.");
      return;
    }
    var g = kann.filter(function(x) {
      return x.projekt === p;
    })[0] || kann.filter(function(x) {
      return x.plan;
    })[0] || meistGenutzt(kann);
    var plan = g.plan || {
      an: true,
      tage: {
        1: [ 480, 1020, 30 ],
        2: [ 480, 1020, 30 ],
        3: [ 480, 1020, 30 ],
        4: [ 480, 1020, 30 ],
        5: [ 480, 1020, 30 ]
      }
    };
    var zeilen = [ 1, 2, 3, 4, 5, 6, 7 ].map(function(i) {
      var t = plan.tage[i], w = t || [ 480, 1020, 30 ], name = WOCHENTAGE[i];
      var pausen = PAUSEN.indexOf(w[2]) < 0 ? PAUSEN.concat([ w[2] ]) : PAUSEN;
      return '<div class="stp-plan-zeile"><label class="stp-plan-tag"><input type="checkbox" id="stp-pl-t' + i + '"' + (t ? " checked" : "") + ' aria-label="' + name + ' ist Arbeitstag"> ' + TAG_KURZ[i] + '</label><input type="time" id="stp-pl-v' + i + '" value="' + hm(w[0]) + '" aria-label="' + name + ' von"><input type="time" id="stp-pl-b' + i + '" value="' + hm(w[1]) + '" aria-label="' + name + ' bis"><select id="stp-pl-p' + i + '" aria-label="' + name + ' Pause in Minuten">' + pausen.map(function(m) {
        return '<option value="' + m + '"' + (m === w[2] ? " selected" : "") + ">" + m + "</option>";
      }).join("") + "</select></div>";
    }).join("");
    UI.openSheet('<div class="sheet-title">Automatik</div><div class="sheet-sub">COMMONS erinnert dich zur Uhrzeit. Gestempelt wird erst, wenn du bestätigst. Von Hand geht immer.</div>' + (kann.length > 1 ? '<label class="fld" for="stp-pl-gruppe">Gruppe</label><select id="stp-pl-gruppe" data-stp-wahl="plangruppe">' + kann.map(function(x) {
      return '<option value="' + esc(x.projekt) + '"' + (x.projekt === g.projekt ? " selected" : "") + ">" + esc((x.name || "Gruppe") + (x.plan && x.plan.an ? " (an)" : "")) + "</option>";
    }).join("") + "</select>" : '<p class="sub">' + esc(g.name || "Gruppe") + "</p>") + '<label class="stp-schalter"><input type="checkbox" id="stp-pl-an"' + (plan.an ? " checked" : "") + '> <span>Automatik an</span></label><div class="stp-plan"><div class="stp-plan-zeile stp-plan-kopf" aria-hidden="true"><span>Tag</span><span>Von</span><span>Bis</span><span>Pause</span></div>' + zeilen + '</div><div class="btn-row"><button type="button" class="mini-btn" data-action="stempel-plan-woche">Montag für Mo bis Fr übernehmen</button></div>' + fuss('<button type="button" class="btn" data-action="stempel-plan-los" data-p="' + esc(g.projekt) + '">Speichern</button>', abbrechen));
  }
  function planWoche() {
    var feld = function(k, i) {
      return document.getElementById("stp-pl-" + k + i);
    };
    [ 2, 3, 4, 5 ].forEach(function(i) {
      [ "v", "b", "p" ].forEach(function(k) {
        if (feld(k, i) && feld(k, 1)) {
          feld(k, i).value = feld(k, 1).value;
        }
      });
      if (feld("t", i) && feld("t", 1)) {
        feld("t", i).checked = feld("t", 1).checked;
      }
    });
  }
  function planLos(p, el) {
    var tage = {}, falsch = "";
    [ 1, 2, 3, 4, 5, 6, 7 ].forEach(function(i) {
      var feld = function(k) {
        return document.getElementById("stp-pl-" + k + i) || {};
      };
      if (!feld("t").checked) {
        return;
      }
      var von = ausHm(feld("v").value), bis = ausHm(feld("b").value), pause = Number(feld("p").value) || 0;
      if (von === null || bis === null || bis <= von || pause >= bis - von) {
        falsch = falsch || WOCHENTAGE[i];
        return;
      }
      tage[i] = [ von, bis, pause ];
    });
    var an = !!(document.getElementById("stp-pl-an") || {}).checked;
    if (falsch) {
      blattFehler(falsch + ": bitte von vor bis, die Pause kürzer als die Zeit.");
      return;
    }
    if (an && !Object.keys(tage).length) {
      blattFehler("Bitte mindestens einen Tag anhaken.");
      return;
    }
    var fertig = warte(el, "Wird gespeichert …");
    Api.projekte("stempel_plan_setzen", {
      projekt: p,
      an: an,
      tage: tage
    }).then(function() {
      fertig();
      UI.closeSheet();
      var stumm = an && window.Notification && Notification.permission !== "granted";
      UI.toast(!an ? "Automatik ist aus." : stumm ? "Gespeichert. Damit die Erinnerung ankommt, erlaube Mitteilungen im Profil." : "Gespeichert. COMMONS erinnert dich laut Plan.");
      auffrischen();
    }, function(err) {
      fertig();
      blattFehler(fehlerSatz(err, "Das ließ sich gerade nicht speichern."));
    });
  }
  function schnellFelder(an) {
    var gewaehlt = schnell.pause;
    if (gewaehlt === null) {
      gewaehlt = gruppen().reduce(function(m, g) {
        return g.offen_seit ? Math.max(m, planPause(g)) : m;
      }, 0);
    }
    var werte = PAUSEN.indexOf(gewaehlt) < 0 ? PAUSEN.concat([ gewaehlt ]) : PAUSEN;
    var pause = !an ? "" : '<select class="stp-schnell-pause" data-stp-pause aria-label="Pause">' + werte.map(function(m) {
      return '<option value="' + m + '"' + (m === gewaehlt ? " selected" : "") + ">" + (m ? m + " min Pause" : "Keine Pause") + "</option>";
    }).join("") + "</select>";
    return '<div class="stp-schnell"><input type="text" class="stp-schnell-notiz" data-stp-notiz maxlength="300" autocomplete="off" enterkeyhint="done" placeholder="Notiz (freiwillig)" aria-label="Notiz (freiwillig)" value="' + esc(schnell.notiz) + '">' + pause + "</div>";
  }
  function jetztKarte(g, ort) {
    var p = esc(g.projekt);
    var offen = !!g.offen_seit;
    var seit = offen ? seitMin(g.offen_seit) : 0;
    var heuteMin = (Number(g.heute_min) || 0) + (offen && ueb.am ? Math.floor((Date.now() - ueb.am) / 6e4) : 0);
    var wocheMin = (Number(g.woche_min) || 0) + (offen && ueb.am ? Math.floor((Date.now() - ueb.am) / 6e4) : 0);
    var alterTag = offen && wienTag(Date.parse(g.offen_seit)) !== heute();
    var uhrHtml = offen ? '<div class="stp-uhr stp-uhr-an"><span class="stp-uhr-zahl">' + lauf(seit, true) + '</span><span class="stp-uhr-satz">' + esc("läuft seit " + uhr(g.offen_seit) + (alterTag ? " am " + tagKurz(wienTag(Date.parse(g.offen_seit))) : "")) + "</span></div>" : '<div class="stp-uhr"><span class="stp-uhr-zahl">' + esc(dauer(heuteMin)) + '</span><span class="stp-uhr-satz">heute gestempelt</span></div>';
    var zahlen = '<div class="stp-zahlen"><span class="stp-zahl"><span class="stp-zahl-wort">Heute</span> <b>' + lauf(heuteMin, offen) + '</b></span><span class="stp-zahl"><span class="stp-zahl-wort">7 Tage</span> <b>' + lauf(wocheMin, offen) + '</b></span><span class="stp-zahl"><span class="stp-zahl-wort">Bericht</span> <b class="' + (g.bericht_heute ? "stp-gut" : "stp-offen") + '">' + (g.bericht_heute ? "geschrieben" : "noch offen") + "</b></span></div>";
    var haupt = offen ? '<button type="button" class="btn stp-knopf-aus" data-action="stempel-aus" data-p="' + p + '">Ausstempeln</button>' : '<button type="button" class="btn stp-knopf-ein" data-action="stempel-ein" data-p="' + p + '">Einstempeln</button>';
    var bericht = '<button type="button" class="btn-ghost" data-action="stempel-bericht" data-p="' + p + '">' + (g.bericht_heute ? "Bericht ändern" : "Tagesbericht") + "</button>";
    var weiter = ort === "gruppe" ? "" : '<button type="button" class="btn-ghost" data-action="stempel-geh" data-p="' + p + '">' + (chef(g) ? "Team und Zeiten" : "Meine Zeiten") + "</button>";
    var team = "";
    if (chef(g) && Array.isArray(g.team) && ort !== "gruppe") {
      var da = g.team.filter(function(t) {
        return t && t.offen_seit;
      }).length;
      var be = g.team.filter(function(t) {
        return t && t.bericht_heute;
      }).length;
      team = '<p class="sub stp-team-satz">' + esc("Team: " + da + " von " + g.team.length + " eingestempelt · " + be + (be === 1 ? " Bericht" : " Berichte") + " heute") + "</p>";
    }
    var name = ort === "gruppe" ? "" : '<div class="stp-karte-kopf">' + logo(g) + '<div class="stp-karte-name"><div class="stp-name">' + esc(g.name || "Gruppe") + '</div><div class="sub stp-rolle">' + esc((ROLLE[g.rolle] || "") + (g.inhaber_name && g.rolle !== "inhaber" ? " · Inhaber " + g.inhaber_name : "")) + "</div></div>" + standMarke(offen) + "</div>";
    return '<div class="card stp-karte' + (offen ? " stp-karte-an" : "") + '" data-stp-karte>' + name + uhrHtml + zahlen + team + planRufHtml([ g ]) + schnellFelder(offen) + (g.kann_plan && ort === "gruppe" ? '<div class="btn-row"><button type="button" class="mini-btn" data-action="stempel-plan" data-p="' + p + '">Automatik' + (g.plan && g.plan.an ? " (an)" : "") + "</button></div>" : "") + '<div class="btn-row stp-knoepfe">' + haupt + bericht + weiter + "</div></div>";
  }
  function aufgabenRaeume() {
    return window.Aufgaben && Aufgaben.raeume ? Aufgaben.raeume : null;
  }
  function kachelnHtml() {
    var A = aufgabenRaeume();
    if (!A || !UI.programmKacheln) {
      return "";
    }
    return UI.programmKacheln({
      aktion: "stempel-programm",
      staende: A.stand(),
      titelId: "stp-g-programme",
      bereich: "projekte",
      satz: "Deine Gruppen sind deine Projekt-Räume: je Programm einer, dazu eigene. Tippe ein Programm an, um deine Gruppe anzulegen oder bei jemandem beizutreten."
    });
  }
  var AUS = "commons.stempel.aus.", WAHL = "commons.stempel.wahl.";
  var merkNotfall = {};
  var bearbeiten = false;
  function merkLesen(k) {
    var schl = k + (konto || "ohne");
    var roh = null;
    try {
      roh = localStorage.getItem(schl);
    } catch (e) {
      roh = null;
    }
    var l;
    try {
      l = roh === null ? merkNotfall[schl] || [] : JSON.parse(roh);
    } catch (e) {
      l = [];
    }
    return Array.isArray(l) ? l.filter(function(x) {
      return typeof x === "string" && UUID.test(x);
    }).map(function(x) {
      return x.toLowerCase();
    }).slice(0, 200) : [];
  }
  function merkSchreiben(k, l) {
    var schl = k + (konto || "ohne");
    merkNotfall[schl] = l.slice(0, 200);
    try {
      localStorage.setItem(schl, JSON.stringify(l.slice(0, 200)));
    } catch (e) {}
  }
  function ausgeblendet() {
    return merkLesen(AUS);
  }
  function sichtbar() {
    var aus = ausgeblendet();
    return gruppen().filter(function(g) {
      return g && (g.offen_seit || aus.indexOf(g.projekt) < 0);
    });
  }
  function meistGenutzt(l) {
    return l.slice().sort(function(a, c) {
      return (Number(c.woche_min) || 0) - (Number(a.woche_min) || 0);
    })[0] || null;
  }
  function faelligListe(gl) {
    var l = [];
    gl.forEach(function(g) {
      (g.faellig || []).forEach(function(a) {
        if (ART[a]) {
          l.push({
            g: g,
            art: a
          });
        }
      });
    });
    return l;
  }
  function faelligHtml(gl) {
    var l = faelligListe(gl);
    if (!l.length) {
      return "";
    }
    return '<div class="stp-faellig" role="status">' + l.slice(0, 4).map(function(x) {
      return '<button type="button" class="stp-faellig-knopf" data-action="stempel-bericht" data-p="' + esc(x.g.projekt) + '" data-art="' + esc(x.art) + '"><span class="stp-faellig-wort">Fällig</span> ' + esc(ART[x.art] + (gl.length > 1 ? " · " + (x.g.name || "Gruppe") : "")) + "</button>";
    }).join("") + "</div>";
  }
  function heldHtml(gl) {
    var offen = gl.filter(function(g) {
      return g.offen_seit;
    });
    var faell = faelligHtml(gl);
    if (offen.length) {
      return '<div class="card stp-held stp-held-an" data-stp-karte><p class="stp-held-titel">Eingestempelt</p><ul class="stp-held-liste">' + offen.map(function(g) {
        return '<li class="stp-held-zeile">' + logo(g, "stp-logo-klein") + '<span class="stp-held-name">' + esc(g.name || "Gruppe") + '</span><span class="stp-held-zeit">' + esc("seit " + uhr(g.offen_seit) + " · ") + lauf(seitMin(g.offen_seit), true) + "</span></li>";
      }).join("") + "</ul>" + planRufHtml(gl) + schnellFelder(true) + '<button type="button" class="btn stp-held-knopf stp-knopf-aus" data-action="stempel-held-aus">' + (offen.length > 1 ? "Überall ausstempeln" : "Ausstempeln") + "</button>" + faell + '<div class="btn-row stp-held-neben"><button type="button" class="mini-btn" data-action="stempel-held-bericht">Bericht</button>' + (gl.length > offen.length ? '<button type="button" class="mini-btn" data-action="stempel-held-ein">Woanders einstempeln</button>' : "") + planKnopf() + "</div></div>";
    }
    var wahl = einWahl(gl);
    return '<div class="card stp-held" data-stp-karte><p class="stp-held-titel">Nicht eingestempelt</p>' + (wahl.length ? '<p class="sub stp-held-sub">' + esc("Einstempeln in " + wahl.map(function(g) {
      return g.name || "Gruppe";
    }).join(" und ")) + "</p>" : "") + planRufHtml(gl) + schnellFelder(false) + '<button type="button" class="btn stp-held-knopf stp-knopf-ein" data-action="stempel-held-ein">Einstempeln</button>' + faell + '<div class="btn-row stp-held-neben">' + (gl.length > 1 ? '<button type="button" class="mini-btn" data-action="stempel-held-wahl">Andere Gruppe</button>' : "") + '<button type="button" class="mini-btn" data-action="stempel-held-bericht">Bericht</button>' + planKnopf() + "</div></div>";
  }
  function planKnopf() {
    return kannPlan().length ? '<button type="button" class="mini-btn" data-action="stempel-plan">Automatik</button>' : "";
  }
  function einWahl(gl) {
    var frei = gl.filter(function(g) {
      return !g.offen_seit;
    });
    if (frei.length < 2) {
      return frei;
    }
    var ruf = frei.filter(function(g) {
      return planRuf(g) === "ein";
    });
    if (ruf.length) {
      return ruf;
    }
    var gemerkt = merkLesen(WAHL);
    return frei.filter(function(g) {
      return gemerkt.indexOf(g.projekt) >= 0;
    });
  }
  function gruppeZeile(g, aus) {
    var p = esc(g.projekt);
    var offen = !!g.offen_seit;
    var versteckt = aus.indexOf(g.projekt) >= 0;
    var heuteMin = (Number(g.heute_min) || 0) + (offen && ueb.am ? Math.floor((Date.now() - ueb.am) / 6e4) : 0);
    var teile = [ "heute " + dauer(heuteMin) ];
    if (chef(g) && Array.isArray(g.team)) {
      teile.push("Team " + g.team.filter(function(t) {
        return t && t.offen_seit;
      }).length + "/" + g.team.length);
    }
    if ((g.faellig || []).length) {
      teile.push("fällig: " + faelligSatz(g.faellig));
    }
    var rechts;
    if (bearbeiten) {
      rechts = offen ? '<span class="sub stp-klein-satz">läuft</span>' : '<button type="button" class="mini-btn stp-zeigen" data-action="stempel-zeigen" data-p="' + p + '" aria-pressed="' + (versteckt ? "false" : "true") + '">' + (versteckt ? "Einblenden" : "Ausblenden") + "</button>";
    } else {
      rechts = offen ? '<button type="button" class="mini-btn stp-mini stp-mini-aus" data-action="stempel-aus" data-p="' + p + '" aria-label="' + esc("In " + (g.name || "Gruppe") + " ausstempeln") + '">Aus</button>' : '<button type="button" class="mini-btn stp-mini stp-mini-ein" data-action="stempel-ein" data-p="' + p + '" aria-label="' + esc("In " + (g.name || "Gruppe") + " einstempeln") + '">Ein</button>';
    }
    return '<div class="row n-zeile stp-gruppe-zeile' + (offen ? " stp-gruppe-an" : "") + (versteckt ? " stp-versteckt" : "") + '"><button type="button" class="stp-gruppe-link" data-action="stempel-geh" data-p="' + p + '">' + logo(g) + '<span class="row-main"><span class="row-title">' + esc(g.name || "Gruppe") + (offen ? ' <span class="stp-punkt" aria-label="eingestempelt"></span>' : "") + (versteckt ? ' <span class="stp-aus-marke">ausgeblendet</span>' : "") + '</span><span class="row-sub">' + esc(teile.filter(Boolean).join(" · ")) + '</span></span></button><div class="row-right stp-gruppe-rechts">' + rechts + "</div></div>";
  }
  function uebersichtSeite() {
    var gl0 = gruppen();
    var knopfB = gl0.length ? '<button type="button" class="btn-ghost stp-bearbeiten" data-action="stempel-bearbeiten" aria-pressed="' + (bearbeiten ? "true" : "false") + '">' + (bearbeiten ? "Fertig" : "Bearbeiten") + "</button>" : "";
    var html = kopf("Arbeitszeit und Berichte", "Stempel", '<span class="stp-kopf-rechts">' + knopfB + infoP("Ein Knopf stempelt ein oder aus, auch in mehreren Gruppen zugleich. Mitglieder sehen nur ihre eigenen Zeiten und Berichte; Inhaber und Chefs sehen das ganze Team und können Zeiten korrigieren, mit Vermerk. Mit „Bearbeiten“ blendest du Gruppen aus, nur auf diesem Gerät.") + "</span>");
    if (!ueb.stand || ueb.laeuft && !ueb.daten) {
      return html + laedtKarte(2);
    }
    if (ueb.stand === "nicht_eingerichtet") {
      return html + hinweis("Kommt mit dem nächsten Update", "Der Server kennt den Stempel noch nicht. Verloren geht nichts.");
    }
    if (ueb.stand === "fehler" && !ueb.daten) {
      return html + hinweis("Gerade nicht erreichbar", "Deine Gruppen ließen sich eben nicht laden. Geändert wurde nichts.", '<div class="btn-row"><button type="button" class="btn" data-action="stempel-neu">Noch einmal</button></div>');
    }
    var aus = ausgeblendet();
    var gl = sichtbar();
    if (!gl0.length) {
      html += hinweis("Noch keine Gruppe", "");
    } else {
      if (!bearbeiten) {
        html += gl.length ? heldHtml(gl) : hinweis("Alle Gruppen sind ausgeblendet", "Mit „Bearbeiten“ holst du sie zurück.");
      }
      var liste = bearbeiten ? gl0 : gl;
      var versteckt = gl0.length - gl.length;
      html += '<section aria-labelledby="stp-g-gruppen">' + abschnitt(bearbeiten ? "Gruppen ein- und ausblenden" : "Deine Gruppen", "stp-g-gruppen") + '<div class="card karte-liste n-gruppe stp-liste">' + liste.map(function(g) {
        return gruppeZeile(g, aus);
      }).join("") + "</div>" + (!bearbeiten && versteckt ? '<p class="sub stp-satz">' + esc(versteckt + " ausgeblendet") + "</p>" : "") + "</section>";
    }
    html += '<div class="btn-row stp-unten"><button type="button" class="btn-ghost" data-action="stempel-hinzu">+ Gruppe hinzufügen</button></div>';
    return html;
  }
  function hinzuBlatt() {
    UI.openSheet('<div class="sheet-title">Gruppe hinzufügen</div><div class="stp-blatt-kacheln">' + kachelnHtml() + "</div>" + fuss('<button type="button" class="btn-ghost" data-action="prj-neu">Eigene Gruppe ohne Programm</button>', abbrechen));
  }
  function heldEin(el, waehlen) {
    var frei = sichtbar().filter(function(g) {
      return !g.offen_seit;
    });
    if (!frei.length) {
      UI.toast(gruppen().length ? "Du bist schon überall eingestempelt." : "Erst eine Gruppe hinzufügen.");
      return;
    }
    var ziele = einWahl(sichtbar());
    if (frei.length === 1 || !waehlen && ziele.length) {
      stempeln("ein", ziele, el);
      return;
    }
    var gemerkt = merkLesen(WAHL).filter(function(p) {
      return frei.some(function(g) {
        return g.projekt === p;
      });
    });
    if (!gemerkt.length) {
      gemerkt = [ meistGenutzt(frei).projekt ];
    }
    UI.openSheet('<div class="sheet-title">Wo stempelst du ein?</div><div class="card karte-liste n-gruppe stp-wahl-liste" role="group" aria-label="Gruppen zum Einstempeln">' + frei.map(function(g) {
      var id = "stp-w-" + esc(g.projekt);
      return '<label class="row n-zeile stp-wahl-zeile" for="' + id + '">' + logo(g) + '<span class="row-main"><span class="row-title">' + esc(g.name || "Gruppe") + '</span><span class="row-sub">' + esc((ROLLE[g.rolle] || "") + " · diese Woche " + dauer(g.woche_min)) + '</span></span><input type="checkbox" id="' + id + '" class="stp-wahl" value="' + esc(g.projekt) + '"' + (gemerkt.indexOf(g.projekt) >= 0 ? " checked" : "") + "></label>";
    }).join("") + "</div>" + notizFeld(schnell.notiz) + fuss('<button type="button" class="btn" data-action="stempel-ein-los" id="stp-ein-los">Einstempeln</button>', abbrechen));
  }
  function einLos(el) {
    var gewaehlt = Array.prototype.slice.call(document.querySelectorAll("#sheet-root .stp-wahl:checked")).map(function(x) {
      return String(x.value || "").toLowerCase();
    }).filter(function(p) {
      return UUID.test(p);
    });
    if (!gewaehlt.length) {
      blattFehler("Bitte mindestens eine Gruppe anhaken.");
      return;
    }
    merkSchreiben(WAHL, gewaehlt);
    var feld = document.getElementById("stp-a-notiz");
    if (feld) {
      schnell.notiz = String(feld.value || "");
    }
    stempeln("ein", gewaehlt.map(function(p) {
      return gruppe(p) || {
        projekt: p,
        name: "Gruppe"
      };
    }), el, true);
  }
  function stempeln(art, liste, el, ausBlattHeraus) {
    if (!liste.length) {
      auffrischen();
      return;
    }
    if (art === "aus") {
      var lang = liste.filter(function(g) {
        return Date.now() - Date.parse(g.offen_seit) > H16;
      })[0];
      if (lang) {
        ausBlatt(lang.projekt);
        return;
      }
    }
    var notiz = schnell.notiz.trim(), pause = schnell.pause;
    var f = document.activeElement;
    if (f && f.blur) {
      f.blur();
    }
    if (el && el.blur) {
      el.blur();
    }
    var auftraege = liste.map(function(g) {
      var body = {
        projekt: g.projekt,
        notiz: notiz
      };
      if (art === "aus") {
        var p = pause === null ? planPause(g) : pause;
        body.pause_min = liste.length > 1 && p * 6e4 >= Date.now() - Date.parse(g.offen_seit) ? 0 : p;
      }
      return {
        g: g,
        body: body
      };
    });
    if (ausBlattHeraus) {
      UI.closeSheet();
    }
    sendenAlle(art, auftraege, lokalStempeln(art, liste));
  }
  function lokalStempeln(art, liste) {
    var merk = {}, jetzt = Date.now(), ich = ichId();
    var seitLaden = ueb.am ? Math.floor((jetzt - ueb.am) / 6e4) : 0;
    liste.forEach(function(x) {
      var g = gruppe(x.projekt);
      if (!g) {
        return;
      }
      var t = ich && Array.isArray(g.team) ? g.team.filter(function(y) {
        return y && String(y.person || "").toLowerCase() === ich;
      })[0] : null;
      merk[g.projekt] = {
        g: g,
        offen_seit: g.offen_seit,
        heute_min: g.heute_min,
        t: t,
        t_offen: t ? t.offen_seit : null
      };
      if (art === "ein") {
        g.offen_seit = new Date(jetzt).toISOString();
        g.heute_min = (Number(g.heute_min) || 0) - seitLaden;
      } else {
        g.heute_min = (Number(g.heute_min) || 0) + seitLaden;
        g.offen_seit = null;
      }
      if (t) {
        t.offen_seit = g.offen_seit;
      }
    });
    ueberallNeu();
    return merk;
  }
  function stempelZurueck(m) {
    if (!m) {
      return;
    }
    m.g.offen_seit = m.offen_seit;
    m.g.heute_min = m.heute_min;
    if (m.t) {
      m.t.offen_seit = m.t_offen;
    }
  }
  function sendenAlle(art, auftraege, merk) {
    var ergebnis = [];
    Promise.all(auftraege.map(function(a, i) {
      return Api.projekte("stempel_" + art, a.body).then(function(j) {
        ergebnis[i] = {
          gut: (a.g.name || "Gruppe") + (art === "aus" ? " " + dauer(j && j.minuten) : "")
        };
      }, function(err) {
        stempelZurueck(merk[a.g.projekt]);
        ergebnis[i] = err && err.daten && err.daten.code === "zu_lang" ? {
          zuLang: a.g.projekt
        } : {
          schlecht: (a.g.name ? a.g.name + ": " : "") + fehlerSatz(err, "Das ging gerade nicht.")
        };
      });
    })).then(function() {
      var gut = ergebnis.filter(function(e) {
        return e.gut;
      }).map(function(e) {
        return e.gut;
      });
      var schlecht = ergebnis.filter(function(e) {
        return e.schlecht;
      }).map(function(e) {
        return e.schlecht;
      });
      var zuLang = (ergebnis.filter(function(e) {
        return e.zuLang;
      })[0] || {}).zuLang || null;
      var satz = !gut.length ? "" : art === "ein" ? "Eingestempelt um " + uhr((new Date).toISOString()) + ": " + gut.join(" und ") + "." : "Ausgestempelt: " + gut.join(", ") + ".";
      if (!schlecht.length && !zuLang) {
        schnell = {
          notiz: "",
          pause: null
        };
        UI.toast(satz);
      } else {
        ueberallNeu();
        if (schlecht.length) {
          UI.toast((satz ? satz + " " : "") + "Nicht gegangen: " + schlecht.join(" "));
        }
      }
      if (ueb.laeuft) {
        ueb.warte.push(function() {
          setTimeout(auffrischen, 0);
        });
      } else {
        auffrischen();
      }
      if (zuLang) {
        ueb.am = 0;
        ladeUebersicht(function() {
          if (!UI.sheetOpen()) {
            ausBlatt(zuLang);
          }
        });
      }
    });
  }
  function heldAus(vonKopf) {
    var offen = gruppen().filter(function(g) {
      return g.offen_seit;
    });
    if (!offen.length) {
      auffrischen();
      return;
    }
    var lang = offen.filter(function(g) {
      return Date.now() - Date.parse(g.offen_seit) > H16;
    })[0];
    if (offen.length === 1 || lang) {
      ausBlatt((lang || offen[0]).projekt, vonKopf);
      return;
    }
    UI.openSheet('<div class="sheet-title">Überall ausstempeln</div><div class="sheet-sub">' + esc(offen.map(function(g) {
      return g.name + " · " + dauer(seitMin(g.offen_seit));
    }).join(", ")) + "</div>" + notizFeld() + '<button type="button" class="btn stp-blatt-haupt stp-knopf-aus" id="stp-a-los" data-action="stempel-alle-aus-los">Überall ausstempeln</button>' + pauseTeil("Minuten", offen.reduce(function(m, g) {
      return Math.max(m, planPause(g));
    }, 0)) + fuss(vonKopf ? '<button type="button" class="btn-ghost" data-action="stempel-geh">Stempel öffnen</button>' : "", abbrechen));
    var f = document.getElementById("stp-a-notiz");
    if (f) {
      try {
        f.focus();
      } catch (e) {}
    }
  }
  function schnellAus() {
    kontoPruefen();
    if (!laeuftZahl()) {
      location.hash = "#/stempel";
      return;
    }
    heldAus(true);
  }
  function alleAusLos(el) {
    var offen = gruppen().filter(function(g) {
      return g.offen_seit;
    });
    var pause = Math.round(Number((document.getElementById("stp-a-pause") || {}).value || 0));
    if (!isFinite(pause) || pause < 0 || pause > 1440) {
      blattFehler("Die Pause in Minuten, zwischen 0 und 1440.");
      return;
    }
    var notiz = ((document.getElementById("stp-a-notiz") || {}).value || "").trim();
    var auftraege = offen.map(function(g) {
      var p = pause * 6e4 < Date.now() - Date.parse(g.offen_seit) ? pause : 0;
      return {
        g: g,
        body: {
          projekt: g.projekt,
          pause_min: p,
          notiz: notiz
        }
      };
    });
    UI.closeSheet();
    sendenAlle("aus", auftraege, lokalStempeln("aus", offen));
  }
  function heldBericht() {
    var gl = sichtbar();
    var f = faelligListe(gl)[0];
    if (f) {
      berichtBlatt(f.g.projekt, heute(), "", f.art);
      return;
    }
    var g = gl.filter(function(x) {
      return x.offen_seit && !x.bericht_heute;
    })[0] || gl.filter(function(x) {
      return x.offen_seit;
    })[0] || gl.filter(function(x) {
      return !x.bericht_heute && (Number(x.heute_min) || 0) > 0;
    })[0] || meistGenutzt(gl);
    if (!g) {
      UI.toast("Erst eine Gruppe hinzufügen.");
      return;
    }
    berichtBlatt(g.projekt, heute());
  }
  function verbundenHtml(g) {
    var p = esc(g.projekt);
    var k = window.Kassa && Kassa.zuProgramm && g.programm ? Kassa.zuProgramm(g.programm) : null;
    return '<div class="stp-verbunden" role="group" aria-label="Verbunden mit dieser Gruppe"><button type="button" class="mini-btn" data-action="stempel-hin" data-ziel="aufgaben" data-p="' + p + '">Aufgaben</button>' + (k ? '<button type="button" class="mini-btn" data-action="stempel-hin" data-ziel="kassa" data-p="' + esc(k) + '">Kassa</button>' : "") + '<button type="button" class="mini-btn" data-action="stempel-neu">Auffrischen</button></div>';
  }
  function gruppeSeite(z) {
    var g = gruppe(z.p);
    var zurueck = '<p class="stp-zurueck-zeile"><button type="button" class="mini-btn n-schlicht stp-zurueck" data-action="stempel-geh">‹ Stempel</button></p>';
    if (!g) {
      if (!ueb.stand || ueb.laeuft) {
        return zurueck + kopf("Gruppe", "…") + laedtKarte(1);
      }
      return zurueck + hinweis("Diese Gruppe gibt es nicht, oder du bist nicht dabei.", "Stempeln geht nur in Gruppen, in denen du dabei bist.");
    }
    var istChef = chef(g);
    var html = zurueck + kopf((ROLLE[g.rolle] || "Gruppe") + (g.inhaber_name && g.rolle !== "inhaber" ? " · Inhaber " + g.inhaber_name : ""), g.name || "Gruppe") + verbundenHtml(g) + jetztKarte(g, "gruppe");
    html += '<div class="seg-row n-segment stp-zeitraum" role="group" aria-label="Zeitraum">' + Object.keys(ZEITRAUM).map(function(k) {
      var an = k === z.z;
      return '<button type="button" class="seg' + (an ? " active" : "") + '" aria-pressed="' + (an ? "true" : "false") + '" data-action="stempel-zeitraum" data-z="' + k + '">' + esc(ZEITRAUM[k]) + "</button>";
    }).join("") + "</div>";
    var e = listen[listeSchluessel(z.p, z.z, z.w)];
    if (!e || !e.stand || e.laeuft && !e.daten) {
      ladeListe(z.p, z.z, z.w, false);
      return html + laedtKarte(2);
    }
    if (e.stand !== "da" && !e.daten) {
      return html + hinweis("Gerade nicht lesbar", e.stand === "nicht_eingerichtet" ? "Der Server kennt den Stempel noch nicht." : "Die Zeiten ließen sich eben nicht laden.", '<div class="btn-row"><button type="button" class="btn" data-action="stempel-neu">Noch einmal</button></div>');
    }
    var d = e.daten;
    var r = zeitraum(z.z);
    var personen = Array.isArray(d.personen) ? d.personen : [];
    var namen = {};
    personen.forEach(function(x) {
      namen[x.person] = x.name;
    });
    if (istChef) {
      html += teamHtml(g, personen, z);
    }
    if (istChef && (d.kann_regeln === true || g.kann_regeln === true)) {
      html += regelHtml(g, d.regel || g.regel);
    }
    var summe = personen.reduce(function(s, x) {
      return s + (Number(x.minuten) || 0);
    }, 0);
    html += zeitenHtml(d, z, namen, istChef, r, summe);
    html += berichteHtml(d, z, namen, istChef);
    return html;
  }
  function regelHtml(g, rg) {
    rg = rg || {};
    var p = esc(g.projekt);
    var stunden = function(id, von, bis, w) {
      var o = "";
      for (var h = von; h <= bis; h++) {
        o += '<option value="' + h + '"' + (h === Number(w) ? " selected" : "") + ">" + (h < 10 ? "0" : "") + h + ":00</option>";
      }
      return '<select id="' + id + '" class="stp-regel-wahl" aria-label="Uhrzeit">' + o + "</select>";
    };
    var tage = WOCHENTAGE.map(function(t, i) {
      return i ? '<option value="' + i + '"' + (i === Number(rg.woche_tag || 5) ? " selected" : "") + ">" + t + "</option>" : "";
    }).join("");
    var zeile = function(id, titel, satz, an, wahl) {
      return '<div class="row n-zeile stp-regel-zeile"><label class="stp-regel-schalter" for="' + id + '"><input type="checkbox" id="' + id + '"' + (an ? " checked" : "") + '><span class="row-main"><span class="row-title">' + esc(titel) + '</span><span class="row-sub">' + esc(satz) + "</span></span></label>" + wahl + "</div>";
    };
    return '<section aria-labelledby="stp-g-regel">' + abschnitt("Berichte verlangen", "stp-g-regel", infoP("Alle außer dem Inhaber geben ab: Text, Sprachnachricht mit Mitschrift oder ein Foto vom Papier. Wer nicht abgibt, bekommt einmal eine Erinnerung.")) + '<div class="card karte-liste n-gruppe stp-liste stp-regel">' + zeile("stp-r-frueh", "Morgenbericht", "ab", !!rg.frueh, stunden("stp-r-frueh-um", 5, 12, rg.frueh_um || 8)) + zeile("stp-r-abend", "Abendbericht", "ab", !!rg.abend, stunden("stp-r-abend-um", 14, 23, rg.abend_um || 18)) + zeile("stp-r-woche", "Wochenbericht", "am", !!rg.woche, '<select id="stp-r-woche-tag" class="stp-regel-wahl" aria-label="Wochentag">' + tage + "</select>") + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="stempel-regel-los" data-p="' + p + '">Speichern</button></div></section>';
  }
  function regelLos(p, el) {
    var an = function(id) {
      var x = document.getElementById(id);
      return !!(x && x.checked);
    };
    var zahl = function(id, d) {
      var x = document.getElementById(id);
      var v = Number(x && x.value);
      return isFinite(v) ? Math.round(v) : d;
    };
    var fertig = warte(el, "Wird gespeichert …");
    Api.projekte("stempel_regel_setzen", {
      projekt: p,
      frueh: an("stp-r-frueh"),
      abend: an("stp-r-abend"),
      woche: an("stp-r-woche"),
      frueh_um: zahl("stp-r-frueh-um", 8),
      abend_um: zahl("stp-r-abend-um", 18),
      woche_tag: zahl("stp-r-woche-tag", 5)
    }).then(function() {
      fertig();
      UI.toast("Gespeichert. Alle in der Gruppe bekommen Bescheid.");
      auffrischen();
    }, function(err) {
      fertig();
      UI.toast(fehlerSatz(err, "Das ließ sich gerade nicht speichern."));
    });
  }
  function teamHtml(g, personen, z) {
    var heuteJe = {};
    (g.team || []).forEach(function(t) {
      heuteJe[t.person] = t;
    });
    var titel = z.w ? "Person" : "Team";
    var rechts = z.w ? '<button type="button" class="mini-btn" data-action="stempel-person">Ganzes Team</button>' : "";
    var zeilen = personen.slice().sort(function(a, b) {
      var oa = heuteJe[a.person] && heuteJe[a.person].offen_seit ? 0 : 1, ob = heuteJe[b.person] && heuteJe[b.person].offen_seit ? 0 : 1;
      return oa - ob || String(a.name).localeCompare(String(b.name));
    }).map(function(x) {
      var t = heuteJe[x.person] || {};
      var offen = !!t.offen_seit;
      var sub = (ROLLE[x.rolle] || "") + " · " + (offen ? "eingestempelt seit " + uhr(t.offen_seit) : "nicht eingestempelt") + " · Bericht heute " + (t.bericht_heute ? "ja" : "nein") + ((t.faellig || []).length ? " · fällig: " + faelligSatz(t.faellig) : "");
      return '<div class="row clickable n-zeile n-weiter stp-person' + (offen ? " stp-person-an" : "") + '" role="button" tabindex="0" data-action="stempel-person" data-w="' + esc(x.person) + '" aria-label="' + esc(x.name + ", " + dauer(x.minuten) + " im Zeitraum, " + sub) + '">' + UI.avatar(x.name || "?") + '<div class="row-main"><div class="row-title">' + esc(x.name) + (offen ? ' <span class="stp-punkt" aria-hidden="true"></span>' : "") + '</div><div class="row-sub">' + esc(sub) + '</div></div><div class="row-right stp-person-rechts"><b>' + esc(dauer(x.minuten)) + '</b><span class="sub">heute ' + lauf(t.heute_min, offen) + "</span></div></div>";
    }).join("");
    return '<section aria-labelledby="stp-g-team">' + abschnitt(titel, "stp-g-team", rechts) + '<div class="card karte-liste n-gruppe stp-liste">' + (zeilen || '<p class="sub stp-leer">Niemand in dieser Gruppe.</p>') + "</div></section>";
  }
  function zeitenHtml(d, z, namen, istChef, r, summe) {
    var zeiten = Array.isArray(d.zeiten) ? d.zeiten : [];
    var titel = "Zeiten · " + ZEITRAUM[z.z] + " (" + tagKurz(r.von) + " bis " + tagKurz(r.bis) + ")";
    var html = '<section aria-labelledby="stp-g-zeiten">' + abschnitt(titel, "stp-g-zeiten", '<span class="stp-summe">' + esc(dauer(summe)) + "</span>");
    if (!zeiten.length) {
      return html + '<div class="card stp-leer-karte"><p class="sub">In diesem Zeitraum ist nichts gestempelt.</p></div></section>';
    }
    var jeTag = {}, tage = [];
    zeiten.forEach(function(s) {
      var t = TAG.test(String(s.tag || "")) ? s.tag : wienTag(Date.parse(s.ein_am));
      if (!jeTag[t]) {
        jeTag[t] = [];
        tage.push(t);
      }
      jeTag[t].push(s);
    });
    tage.sort().reverse();
    var zeigeName = istChef && !z.w;
    html += tage.map(function(t) {
      var l = jeTag[t];
      var su = l.reduce(function(s, x) {
        return s + (Number(x.minuten) || 0);
      }, 0);
      return '<div class="card karte-liste n-gruppe stp-liste stp-tag"><div class="row n-zeile stp-tag-kopf"><div class="row-main"><div class="row-title">' + esc(tagName(t)) + '</div></div><div class="row-right"><b>' + esc(dauer(su)) + "</b></div></div>" + l.map(function(s) {
        var offen = !s.aus_am;
        var von = uhr(s.ein_am), bis = offen ? "läuft" : uhr(s.aus_am);
        var sub = [];
        if (Number(s.pause_min) > 0) {
          sub.push("Pause " + s.pause_min + " min");
        }
        if (s.notiz) {
          sub.push(s.notiz);
        }
        if (s.geaendert_von_name) {
          sub.push("korrigiert von " + s.geaendert_von_name + (s.geaendert_am ? ", " + tagKurz(wienTag(Date.parse(s.geaendert_am))) : ""));
        }
        return '<div class="row n-zeile stp-zeit' + (offen ? " stp-zeit-an" : "") + '"><div class="row-main"><div class="row-title">' + (zeigeName ? esc((namen[s.person] || "Gelöschtes Konto") + " · ") : "") + esc(von + " bis " + bis) + "</div>" + (sub.length ? '<div class="row-sub">' + esc(sub.join(" · ")) + "</div>" : "") + '</div><div class="row-right stp-zeit-rechts"><b>' + lauf(s.minuten, offen) + "</b>" + (istChef && UUID.test(String(s.id || "")) ? '<button type="button" class="mini-btn" data-action="stempel-korrektur" data-s="' + esc(s.id) + '">Ändern</button>' : "") + "</div></div>";
      }).join("") + "</div>";
    }).join("");
    return html + "</section>";
  }
  function berichteHtml(d, z, namen, istChef) {
    var be = Array.isArray(d.berichte) ? d.berichte : [];
    var ich = ichId();
    var html = '<section aria-labelledby="stp-g-berichte">' + abschnitt("Berichte", "stp-g-berichte");
    if (!be.length) {
      return html + '<div class="card stp-leer-karte"><p class="sub">In diesem Zeitraum gibt es keinen Bericht.</p></div></section>';
    }
    var zeigeName = istChef && !z.w;
    html += be.map(function(b) {
      var id = UUID.test(String(b.id || "")) ? String(b.id) : "";
      var meins = b.person === ich;
      var art = ART[b.art] ? b.art : "tag";
      var darfAendern = meins && TAG.test(String(b.tag || "")) && b.tag >= tagPlus(heute(), art === "woche" ? -13 : -7);
      var wann = art === "woche" ? "Woche ab " + tagKurz(String(b.tag || "")) : tagName(String(b.tag || ""));
      return '<article class="card stp-bericht"><div class="stp-bericht-kopf">' + (zeigeName ? UI.avatar(namen[b.person] || "?") : "") + '<div class="stp-bericht-titel"><div class="stp-name">' + esc((zeigeName ? (namen[b.person] || "Gelöschtes Konto") + " · " : "") + (art !== "tag" ? ART[art] + " · " : "") + wann) + '</div><div class="sub">' + esc(b.geaendert_am ? "zuletzt " + tagKurz(wienTag(Date.parse(b.geaendert_am))) + " " + uhr(b.geaendert_am) : "") + "</div></div>" + (darfAendern ? '<button type="button" class="mini-btn" data-action="stempel-bericht" data-p="' + esc(z.p) + '" data-t="' + esc(b.tag) + '" data-art="' + esc(art) + '">Ändern</button>' : "") + "</div>" + (b.text ? '<p class="stp-bericht-text">' + esc(b.text) + "</p>" : "") + (b.audio && id ? '<div class="stp-hoeren" id="stp-hoer-' + esc(id) + '"><button type="button" class="btn-ghost stp-hoer-knopf" data-action="stempel-hoeren" data-b="' + esc(id) + '">' + esc("Aufnahme anhören" + (b.audio_dauer ? " (" + sekText(b.audio_dauer) + ")" : "")) + "</button></div>" : "") + (b.transkript ? '<div class="stp-mitschrift"><div class="stp-mitschrift-wort">Mitschrift</div><p class="stp-bericht-text">' + esc(b.transkript) + "</p></div>" : "") + (b.anhang && id ? '<div class="stp-papier" id="stp-pap-' + esc(id) + '"><button type="button" class="btn-ghost stp-hoer-knopf" data-action="stempel-papier-zeigen" data-b="' + esc(id) + '">' + esc((b.anhang_typ === "application/pdf" ? "PDF ansehen" : "Papier ansehen") + (b.anhang_name ? ": " + b.anhang_name : "")) + "</button></div>" : "") + "</article>";
    }).join("");
    return html + "</section>";
  }
  function warte(el, text) {
    if (!el) {
      return function() {};
    }
    var vorher = el.textContent;
    el.disabled = true;
    el.setAttribute("aria-busy", "true");
    el.textContent = text;
    return function() {
      if (el.isConnected) {
        el.disabled = false;
        el.removeAttribute("aria-busy");
        el.textContent = vorher;
      }
    };
  }
  function fehlerSatz(err, ersatz) {
    return err && err.daten && err.daten.error || err && err.message || ersatz;
  }
  function blattFehler(text) {
    var f = document.getElementById("stp-fehler");
    if (f) {
      f.textContent = text || "";
    } else if (text) {
      UI.toast(text);
    }
  }
  function fuss(haupt, neben) {
    var fe = '<p class="sub err-text" id="stp-fehler" role="alert"></p>';
    return designNeu() ? fe + '<div class="btn-row">' + neben + haupt + "</div>" : '<div class="btn-row">' + haupt + neben + "</div>" + fe;
  }
  var abbrechen = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
  function pauseTeil(satz, vorgabe) {
    var v = Number(vorgabe) || 0;
    var chips = [ 0, 15, 30, 45, 60 ].map(function(m) {
      return '<button type="button" class="seg' + (m === v ? " active" : "") + '" aria-pressed="' + (m === v ? "true" : "false") + '" data-action="stempel-pause" data-m="' + m + '">' + (m ? m + " min" : "Keine") + "</button>";
    }).join("");
    return '<details class="stp-pause-auf"' + (v ? " open" : "") + '><summary>Pause eintragen</summary><div class="seg-row n-segment stp-pausen" role="group" aria-label="Pause schnell wählen">' + chips + '</div><div class="field-row stp-pause-feld"><input type="number" id="stp-a-pause" inputmode="numeric" min="0" max="1440" step="1" value="' + v + '" aria-label="Pause in Minuten" aria-describedby="stp-a-pause-wort"><span class="sub" id="stp-a-pause-wort">' + esc(satz) + "</span></div></details>";
  }
  function notizFeld(wert) {
    return '<label class="fld" for="stp-a-notiz">Notiz (freiwillig)</label><input type="text" id="stp-a-notiz" maxlength="300" autocomplete="off" enterkeyhint="done" value="' + esc(wert || "") + '" placeholder="Zum Beispiel Lager, Kunde Huber">';
  }
  function ausBlatt(p, vonKopf) {
    var g = gruppe(p);
    if (!g || !g.offen_seit) {
      auffrischen();
      return;
    }
    var einMs = Date.parse(g.offen_seit);
    var lang = Date.now() - einMs > H16;
    UI.openSheet('<div class="sheet-kicker">' + esc(g.name || "Gruppe") + '</div><div class="sheet-title">Ausstempeln</div><div class="sheet-sub">' + esc("seit " + uhr(g.offen_seit) + (wienTag(einMs) !== heute() ? " am " + tagKurz(wienTag(einMs)) : "") + " · " + dauer(seitMin(g.offen_seit))) + "</div>" + (lang ? '<div class="notice stp-lang"><p>Das sind über 16 Stunden. Wahrscheinlich wurde das Ausstempeln vergessen. Wann hast du aufgehört?</p></div><label class="fld" for="stp-a-ende">Aufgehört um</label><input type="datetime-local" id="stp-a-ende" min="' + esc(lokalFeld(einMs + 6e4)) + '" max="' + esc(lokalFeld(Math.min(Date.now(), einMs + 24 * 36e5))) + '">' : "") + notizFeld() + '<button type="button" class="btn stp-blatt-haupt stp-knopf-aus" id="stp-a-los" data-action="stempel-aus-los" data-p="' + esc(p) + '">Ausstempeln</button>' + pauseTeil("Minuten", lang ? 0 : planPause(g)) + fuss(vonKopf ? '<button type="button" class="btn-ghost" data-action="stempel-geh">Stempel öffnen</button>' : "", abbrechen));
    var f = document.getElementById(lang ? "stp-a-ende" : "stp-a-notiz");
    if (f) {
      try {
        f.focus();
      } catch (e) {}
    }
  }
  function ausLos(p, el) {
    var pause = Math.round(Number((document.getElementById("stp-a-pause") || {}).value || 0));
    if (!isFinite(pause) || pause < 0 || pause > 1440) {
      blattFehler("Die Pause in Minuten, zwischen 0 und 1440.");
      return;
    }
    var body = {
      projekt: p,
      pause_min: pause,
      notiz: ((document.getElementById("stp-a-notiz") || {}).value || "").trim()
    };
    var endeFeld = document.getElementById("stp-a-ende");
    if (endeFeld) {
      var e = ausFeld(endeFeld.value);
      if (!e) {
        blattFehler("Bitte sag, wann du aufgehört hast.");
        try {
          endeFeld.focus();
        } catch (x) {}
        return;
      }
      body.aus_am = e;
    }
    var fertig = warte(el, "Wird gestempelt …");
    Api.projekte("stempel_aus", body).then(function(j) {
      fertig();
      UI.closeSheet();
      UI.toast("Ausgestempelt: " + dauer(j && j.minuten) + ".");
      auffrischen();
    }, function(err) {
      fertig();
      var c = err && err.daten && err.daten.code;
      if (c === "zu_lang") {
        ausBlatt(p);
        blattFehler(fehlerSatz(err, ""));
        return;
      }
      if (c === "nicht_ein" || c === "veraltet") {
        UI.closeSheet();
        UI.toast(fehlerSatz(err, "Schon ausgestempelt."));
        auffrischen();
        return;
      }
      blattFehler(fehlerSatz(err, "Ausstempeln ging gerade nicht."));
    });
  }
  function mitschriftAn() {
    try {
      return localStorage.getItem(MITSCHRIFT) !== "aus";
    } catch (e) {
      return true;
    }
  }
  function erkennerDa() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  function tonDa() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  }
  function berichtBlatt(p, tag, kicker, art) {
    var g = gruppe(p);
    if (!g) {
      auffrischen();
      return;
    }
    tonAus(true);
    var h = heute();
    tag = TAG.test(String(tag || "")) && tag <= h && tag >= tagPlus(h, -7) ? tag : h;
    var kann = g.kann_regeln === true;
    art = kann ? ART[art] ? art : g.faellig && g.faellig[0] || "tag" : "tag";
    entwurf = {
      p: p,
      tag: tag,
      art: art,
      laedt: true,
      alt: null,
      neuTon: null,
      tonWeg: false,
      papier: null,
      papierWeg: false,
      nr: (entwurf ? entwurf.nr : 0) + 1
    };
    var tage = [];
    for (var i = 0; i <= 7; i++) {
      tage.push(tagPlus(h, -i));
    }
    UI.openSheet('<div class="sheet-kicker">' + esc(kicker || g.name || "Gruppe") + '</div><div class="sheet-title" id="stp-b-titel">' + esc(ART[art]) + "</div>" + (kann ? '<label class="fld" for="stp-b-art">Art</label><select id="stp-b-art" data-stp-wahl="art">' + [ "tag", "frueh", "abend", "woche" ].map(function(a) {
      return '<option value="' + a + '"' + (a === art ? " selected" : "") + ">" + esc(ART[a] + ((g.faellig || []).indexOf(a) >= 0 ? " (fällig)" : "")) + "</option>";
    }).join("") + "</select>" : "") + function() {
      var gl = sichtbar();
      if (!gl.some(function(x) {
        return x.projekt === p;
      })) {
        gl = gl.concat([ g ]);
      }
      if (gl.length < 2) {
        return "";
      }
      return '<label class="fld" for="stp-b-gruppe">Gruppe</label><select id="stp-b-gruppe" data-stp-wahl="gruppe">' + gl.map(function(x) {
        return '<option value="' + esc(x.projekt) + '"' + (x.projekt === p ? " selected" : "") + ">" + esc((x.name || "Gruppe") + (x.bericht_heute ? " (heute schon geschrieben)" : "")) + "</option>";
      }).join("") + "</select>";
    }() + '<label class="fld" for="stp-b-tag">Tag</label><select id="stp-b-tag" data-stp-wahl="tag">' + tage.map(function(t) {
      return '<option value="' + t + '"' + (t === tag ? " selected" : "") + ">" + esc(tagName(t) + (t === h || t === tagPlus(h, -1) ? ", " + tagKurz(t) : "")) + "</option>";
    }).join("") + '</select><label class="fld" for="stp-b-text">Dein Bericht</label><textarea id="stp-b-text" rows="4" maxlength="4000" placeholder="Stichworte"></textarea><div class="stp-ton-teil">' + (tonDa() ? '<button type="button" class="btn-ghost stp-ton-knopf" id="stp-ton" data-action="stempel-ton">Aufnehmen</button>' : '<p class="sub">Dieser Browser kann nicht aufnehmen. Schreib den Bericht einfach.</p>') + '<div class="stp-ton-stand" id="stp-ton-stand" aria-live="polite"></div></div><label class="fld" for="stp-b-trans">Mitschrift</label><textarea id="stp-b-trans" rows="3" maxlength="8000" placeholder="' + esc(erkennerDa() ? "erscheint beim Aufnehmen" : "selbst tippen") + '"></textarea>' + (erkennerDa() ? '<label class="stp-schalter"><input type="checkbox" id="stp-b-mit" data-stp-wahl="mit"' + (mitschriftAn() ? " checked" : "") + "> <span>Beim Aufnehmen mitschreiben</span></label>" + infoP("Die Mitschrift macht dein Browser. In Chrome geht der Ton dafür an Google, in Safari an Apple. Die Aufnahme selbst geht nur an COMMONS. Danach kannst du die Mitschrift ändern.") : "") + (kann ? '<div class="stp-papier-teil"><input type="file" id="stp-b-papier" class="stp-datei" accept="image/jpeg,image/png,image/webp,application/pdf" data-stp-wahl="papier" hidden><button type="button" class="btn-ghost stp-ton-knopf" data-action="stempel-papier-waehlen">Papier (Foto oder PDF)</button><div class="stp-ton-stand" id="stp-papier-stand" aria-live="polite"></div></div>' : "") + fuss('<button type="button" class="btn" id="stp-b-los" data-action="stempel-bericht-los">Speichern</button>', abbrechen), {
      schutz: "stempel-bericht"
    });
    berichtVorhandenLaden();
  }
  function berichtVorhandenLaden() {
    var e = entwurf;
    if (!e) {
      return;
    }
    var nr = e.nr;
    var stand = document.getElementById("stp-ton-stand");
    if (stand) {
      stand.textContent = "Wird nachgesehen, ob es schon einen Bericht gibt …";
    }
    Api.projekte("stempel_liste", {
      projekt: e.p,
      von: e.tag,
      bis: e.tag,
      person: ichId()
    }).then(function(j) {
      if (!entwurf || entwurf.nr !== nr) {
        return;
      }
      var soll = e.art === "woche" ? montagVon(e.tag) : e.tag;
      var b = j && Array.isArray(j.berichte) ? j.berichte.filter(function(x) {
        return x && x.tag === soll && x.person === ichId() && (x.art || "tag") === (e.art || "tag");
      })[0] : null;
      e.laedt = false;
      e.alt = b || null;
      var t = document.getElementById("stp-b-text"), tr = document.getElementById("stp-b-trans");
      if (b) {
        if (t && !t.value) {
          t.value = b.text || "";
        }
        if (tr && !tr.value) {
          tr.value = b.transkript || "";
        }
      }
      tonStandZeigen();
      papierStandZeigen();
    }, function() {
      if (!entwurf || entwurf.nr !== nr) {
        return;
      }
      e.laedt = false;
      tonStandZeigen();
    });
  }
  function tonStandZeigen(satz) {
    var s = document.getElementById("stp-ton-stand");
    if (!s || !entwurf) {
      return;
    }
    if (satz) {
      s.textContent = satz;
      return;
    }
    var e = entwurf;
    if (aufnahme) {
      return;
    }
    if (e.neuTon) {
      s.innerHTML = '<audio controls preload="metadata" src="' + esc(e.neuTon.url) + '" class="stp-audio"></audio><div class="stp-ton-zeile"><span class="sub">' + esc("Neue Aufnahme, " + sekText(e.neuTon.dauer)) + '</span><button type="button" class="mini-btn" data-action="stempel-ton-weg">Aufnahme entfernen</button></div>';
      return;
    }
    if (e.alt && e.alt.audio && !e.tonWeg) {
      s.innerHTML = '<div class="stp-ton-zeile"><span class="sub">' + esc("Gespeicherte Aufnahme" + (e.alt.audio_dauer ? ", " + sekText(e.alt.audio_dauer) : "") + ". Eine neue ersetzt sie.") + '</span><button type="button" class="mini-btn" data-action="stempel-ton-weg">Entfernen</button></div>';
      return;
    }
    s.textContent = e.tonWeg ? "Die gespeicherte Aufnahme wird beim Speichern entfernt." : "";
  }
  function tonUmschalten() {
    if (aufnahme) {
      tonStopp();
      return;
    }
    if (!entwurf) {
      return;
    }
    if (!tonDa()) {
      UI.toast("Dieser Browser kann nicht aufnehmen.");
      return;
    }
    var meiner = entwurf;
    var mikro = window.Rtc ? Rtc : null;
    if (mikro) {
      mikro.mikrofonAuf();
    }
    navigator.mediaDevices.getUserMedia({
      audio: true
    }).catch(function(e) {
      if (mikro) {
        mikro.mikrofonZu();
      }
      throw e;
    }).then(function(strom) {
      if (aufnahme || entwurf !== meiner || !document.getElementById("stp-ton")) {
        strom.getTracks().forEach(function(t) {
          try {
            t.stop();
          } catch (x) {}
        });
        if (mikro) {
          mikro.mikrofonZu();
        }
        return;
      }
      var typ = "";
      [ "audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus" ].some(function(k) {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(k)) {
          typ = k;
          return true;
        }
        return false;
      });
      var einst = {
        audioBitsPerSecond: 24e3
      };
      if (typ) {
        einst.mimeType = typ;
      }
      var rec;
      try {
        rec = new MediaRecorder(strom, einst);
      } catch (e) {
        rec = new MediaRecorder(strom);
      }
      var a = {
        rec: rec,
        strom: strom,
        start: Date.now(),
        stuecke: [],
        bytes: 0,
        timer: null,
        erkenner: null,
        ende: false,
        typ: typ,
        entwurf: meiner
      };
      aufnahme = a;
      rec.ondataavailable = function(ev) {
        if (ev.data && ev.data.size) {
          a.stuecke.push(ev.data);
          a.bytes += ev.data.size;
          if (a.bytes > TON_GRENZE * .97 && !a.ende) {
            tonStopp("Die Aufnahme ist voll (etwa 1 MB).");
          }
        }
      };
      rec.onstop = function() {
        tonFertig(a);
      };
      try {
        rec.start(1e3);
      } catch (e) {
        rec.start();
      }
      erkennerStarten(a);
      var feld = document.getElementById("stp-b-trans");
      if (feld && a.erkenner) {
        feld.readOnly = true;
      }
      a.timer = setInterval(function() {
        if (aufnahme !== a) {
          return;
        }
        if (!document.getElementById("stp-ton")) {
          tonAus(true);
          return;
        }
        var s = Math.round((Date.now() - a.start) / 1e3);
        var k = document.getElementById("stp-ton");
        if (k) {
          k.textContent = "Aufnahme " + sekText(s) + " · Stopp";
        }
        if (s >= TON_MAX) {
          tonStopp("Fünf Minuten sind das Höchste.");
        }
      }, 250);
      var k0 = document.getElementById("stp-ton");
      if (k0) {
        k0.textContent = "Aufnahme 0:00 · Stopp";
        k0.classList.add("nimmt-auf");
        k0.setAttribute("aria-pressed", "true");
      }
      tonStandZeigen(a.erkenner ? "Sprich einfach. Die Mitschrift erscheint unten." : "Sprich einfach.");
    }).catch(function() {
      UI.toast("COMMONS bekommt das Mikrofon nicht. Erlaube es in der Adresszeile des Browsers.");
    });
  }
  function erkennerStarten(a) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || !mitschriftAn()) {
      return;
    }
    var feld = document.getElementById("stp-b-trans");
    if (!feld) {
      return;
    }
    var basis = feld.value ? feld.value.replace(/\s+$/, "") + "\n" : "";
    var fest = "";
    var r;
    try {
      r = new SR;
    } catch (e) {
      return;
    }
    r.lang = "de-DE";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = function(ev) {
      if (aufnahme !== a) {
        return;
      }
      var zwischen = "";
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var t = String(ev.results[i][0] && ev.results[i][0].transcript || "");
        if (ev.results[i].isFinal) {
          fest += t.trim() + " ";
        } else {
          zwischen += t;
        }
      }
      var f = document.getElementById("stp-b-trans");
      if (f) {
        f.value = (basis + fest + zwischen).replace(/ {2,}/g, " ").slice(0, 8e3);
      }
    };
    r.onerror = function(ev) {
      var c = ev && ev.error;
      if (c === "not-allowed" || c === "service-not-allowed" || c === "language-not-supported") {
        a.erkenner = null;
        var f = document.getElementById("stp-b-trans");
        if (f) {
          f.readOnly = false;
        }
        if (aufnahme === a) {
          tonStandZeigen("Mitschreiben geht hier nicht; die Aufnahme läuft weiter.");
        }
      }
    };
    r.onend = function() {
      if (aufnahme === a && !a.ende && a.erkenner === r) {
        try {
          r.start();
        } catch (e) {}
      }
    };
    try {
      r.start();
      a.erkenner = r;
    } catch (e) {
      a.erkenner = null;
    }
  }
  function tonStopp(satz) {
    var a = aufnahme;
    if (!a || a.ende) {
      return;
    }
    a.ende = true;
    a.satz = satz || "";
    if (a.erkenner) {
      try {
        a.erkenner.stop();
      } catch (e) {}
    }
    try {
      a.rec.stop();
    } catch (e) {
      tonFertig(a);
    }
  }
  function tonAus(verwerfen) {
    var a = aufnahme;
    if (!a) {
      return;
    }
    a.ende = true;
    if (verwerfen) {
      a.verworfen = true;
    }
    if (a.erkenner) {
      try {
        a.erkenner.abort();
      } catch (e) {}
    }
    try {
      if (a.rec.state !== "inactive") {
        a.rec.stop();
      }
    } catch (e) {}
    tonEnde(a);
  }
  function tonEnde(a) {
    if (a.timer) {
      clearInterval(a.timer);
      a.timer = null;
    }
    try {
      a.strom.getTracks().forEach(function(t) {
        t.stop();
      });
    } catch (e) {}
    if (a.mikroZu !== true) {
      a.mikroZu = true;
      if (window.Rtc) {
        Rtc.mikrofonZu();
      }
    }
    if (aufnahme === a) {
      aufnahme = null;
    }
    var feld = document.getElementById("stp-b-trans");
    if (feld) {
      feld.readOnly = false;
    }
    var k = document.getElementById("stp-ton");
    if (k) {
      k.textContent = "Neu aufnehmen";
      k.classList.remove("nimmt-auf");
      k.setAttribute("aria-pressed", "false");
    }
  }
  function tonFertig(a) {
    if (a.fertig) {
      return;
    }
    a.fertig = true;
    tonEnde(a);
    if (a.verworfen || entwurf !== a.entwurf) {
      return;
    }
    var sek = Math.round((Date.now() - a.start) / 1e3);
    if (sek < 1 || !a.stuecke.length) {
      tonStandZeigen("Zu kurz.");
      return;
    }
    var blob = new Blob(a.stuecke, {
      type: a.stuecke[0].type || a.typ || "audio/webm"
    });
    var leser = new FileReader;
    leser.onload = function() {
      if (entwurf !== a.entwurf) {
        return;
      }
      var url = String(leser.result || "");
      var b64 = url.slice(url.indexOf(",") + 1);
      if (b64.length > B64_MAX) {
        tonStandZeigen("Die Aufnahme ist zu groß. Bitte kürzer.");
        return;
      }
      if (entwurf.neuTon && entwurf.neuTon.url) {
        try {
          URL.revokeObjectURL(entwurf.neuTon.url);
        } catch (e) {}
      }
      var typ = String(blob.type || "audio/webm").toLowerCase().replace(/\s+/g, "");
      entwurf.neuTon = {
        typ: typ,
        daten: b64,
        dauer: Math.min(900, sek),
        url: URL.createObjectURL(blob)
      };
      hoerUrls.push(entwurf.neuTon.url);
      entwurf.tonWeg = false;
      tonStandZeigen();
      if (a.satz) {
        UI.toast(a.satz);
      }
    };
    leser.readAsDataURL(blob);
  }
  function tonWeg() {
    if (!entwurf || aufnahme) {
      return;
    }
    if (entwurf.neuTon) {
      entwurf.neuTon = null;
    } else if (entwurf.alt && entwurf.alt.audio) {
      entwurf.tonWeg = true;
    }
    tonStandZeigen();
  }
  function berichtLos(el) {
    var e = entwurf;
    if (!e) {
      return;
    }
    if (aufnahme) {
      blattFehler("Erst die Aufnahme stoppen.");
      return;
    }
    if (e.laedt) {
      blattFehler("Einen Moment, der Bericht des Tages wird noch geholt.");
      return;
    }
    var text = ((document.getElementById("stp-b-text") || {}).value || "").trim();
    var trans = ((document.getElementById("stp-b-trans") || {}).value || "").trim();
    var bleibtTon = !!(e.neuTon || e.alt && e.alt.audio && !e.tonWeg);
    var bleibtPapier = !!(e.papier || e.alt && e.alt.anhang && !e.papierWeg);
    if (!text && !trans && !bleibtTon && !bleibtPapier) {
      blattFehler("Der Bericht ist leer. Schreib etwas, nimm etwas auf oder lade ein Papier hoch.");
      return;
    }
    var body = {
      projekt: e.p,
      tag: e.tag,
      text: text,
      transkript: trans
    };
    if (e.art && e.art !== "tag") {
      body.art = e.art;
    }
    if (e.neuTon) {
      body.audio = {
        typ: e.neuTon.typ,
        daten: e.neuTon.daten,
        dauer: e.neuTon.dauer
      };
    } else if (e.tonWeg) {
      body.audio_weg = true;
    }
    if (e.papier) {
      body.anhang = {
        typ: e.papier.typ,
        daten: e.papier.daten,
        name: e.papier.name
      };
    } else if (e.papierWeg) {
      body.anhang_weg = true;
    }
    var fertig = warte(el, "Wird gespeichert …");
    Api.projekte("stempel_bericht", body).then(function() {
      fertig();
      entwurf = null;
      UI.closeSheet();
      UI.toast((ART[e.art] || "Bericht") + " gespeichert.");
      auffrischen();
    }, function(err) {
      fertig();
      blattFehler(fehlerSatz(err, "Der Bericht ließ sich gerade nicht speichern."));
    });
  }
  function papierStandZeigen(satz) {
    var s = document.getElementById("stp-papier-stand");
    if (!s || !entwurf) {
      return;
    }
    if (satz) {
      s.textContent = satz;
      return;
    }
    var e = entwurf;
    if (e.papier) {
      s.innerHTML = '<div class="stp-ton-zeile"><span class="sub">' + esc("Neu: " + (e.papier.name || "Papier") + (e.papier.typ === "application/pdf" ? " (PDF)" : " (Foto)")) + '</span><button type="button" class="mini-btn" data-action="stempel-papier-weg">Entfernen</button></div>';
    } else if (e.alt && e.alt.anhang && !e.papierWeg) {
      s.innerHTML = '<div class="stp-ton-zeile"><span class="sub">' + esc("Gespeichert: " + (e.alt.anhang_name || "Papier") + ". Ein neues ersetzt es.") + '</span><button type="button" class="mini-btn" data-action="stempel-papier-weg">Entfernen</button></div>';
    } else {
      s.textContent = e.papierWeg ? "Das gespeicherte Papier wird beim Speichern entfernt." : "";
    }
  }
  function papierLesen(datei) {
    var meiner = entwurf;
    if (!meiner || !datei) {
      return;
    }
    var name = String(datei.name || "Papier").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120);
    var typ = String(datei.type || "").toLowerCase();
    if (/^image\//.test(typ)) {
      if (!(window.Social && Social.fotoVerkleinern)) {
        papierStandZeigen("Fotos gehen in dieser Fassung noch nicht.");
        return;
      }
      papierStandZeigen("Foto wird verkleinert …");
      Social.fotoVerkleinern(datei).then(function(r) {
        if (entwurf !== meiner) {
          return;
        }
        if (!r || !PAPIER_TYP.test(String(r.typ || "")) || String(r.b64 || "").length > MAX_PAPIER_B64) {
          papierStandZeigen("Das Foto ist zu groß.");
          return;
        }
        meiner.papier = {
          typ: r.typ,
          daten: r.b64,
          name: name.replace(/\.[a-z0-9]{2,5}$/i, "") + ".jpg"
        };
        meiner.papierWeg = false;
        papierStandZeigen();
      }, function(err) {
        if (entwurf === meiner) {
          papierStandZeigen(err && err.message || "Das Foto ging nicht.");
        }
      });
      return;
    }
    if (typ !== "application/pdf") {
      papierStandZeigen("Bitte ein Foto oder ein PDF wählen.");
      return;
    }
    if (datei.size > MAX_PAPIER_B64 * .74) {
      papierStandZeigen("Das PDF ist zu groß (höchstens etwa 2 MB).");
      return;
    }
    var leser = new FileReader;
    leser.onload = function() {
      if (entwurf !== meiner) {
        return;
      }
      var url = String(leser.result || "");
      var b64 = url.slice(url.indexOf(",") + 1);
      if (!b64 || b64.length > MAX_PAPIER_B64) {
        papierStandZeigen("Das PDF ist zu groß (höchstens etwa 2 MB).");
        return;
      }
      meiner.papier = {
        typ: "application/pdf",
        daten: b64,
        name: name
      };
      meiner.papierWeg = false;
      papierStandZeigen();
    };
    leser.onerror = function() {
      if (entwurf === meiner) {
        papierStandZeigen("Das PDF ließ sich nicht lesen.");
      }
    };
    leser.readAsDataURL(datei);
  }
  function papierZeigen(id, el) {
    if (!UUID.test(String(id || ""))) {
      return;
    }
    var fertig = warte(el, "Wird geholt …");
    Api.projekte("stempel_bericht_holen", {
      bericht: id
    }).then(function(j) {
      fertig();
      var a = j && j.bericht && j.bericht.anhang;
      var platz = document.getElementById("stp-pap-" + id);
      if (!a || !platz || !PAPIER_TYP.test(String(a.typ || ""))) {
        UI.toast("Zu diesem Bericht gibt es kein Papier mehr.");
        return;
      }
      var roh;
      try {
        roh = atob(String(a.daten || ""));
      } catch (e) {
        UI.toast("Das Papier ist nicht lesbar.");
        return;
      }
      var bytes = new Uint8Array(roh.length);
      for (var i = 0; i < roh.length; i++) {
        bytes[i] = roh.charCodeAt(i);
      }
      var url = URL.createObjectURL(new Blob([ bytes ], {
        type: a.typ
      }));
      hoerUrls.push(url);
      var nm = String(a.name || (a.typ === "application/pdf" ? "Papier.pdf" : "Papier.jpg"));
      platz.innerHTML = a.typ === "application/pdf" ? '<a class="btn-ghost stp-hoer-knopf" href="' + esc(url) + '" target="_blank" rel="noopener" download="' + esc(nm) + '">' + esc("PDF öffnen: " + nm) + "</a>" : '<a href="' + esc(url) + '" target="_blank" rel="noopener"><img class="stp-papier-bild" src="' + esc(url) + '" alt="' + esc("Papier: " + nm) + '"></a>';
    }, function(err) {
      fertig();
      UI.toast(fehlerSatz(err, "Das Papier ließ sich gerade nicht holen."));
    });
  }
  function hoeren(id, el) {
    if (!UUID.test(String(id || ""))) {
      return;
    }
    var fertig = warte(el, "Wird geholt …");
    Api.projekte("stempel_bericht_holen", {
      bericht: id
    }).then(function(j) {
      fertig();
      var a = j && j.bericht && j.bericht.audio;
      var platz = document.getElementById("stp-hoer-" + id);
      if (!a || !platz) {
        UI.toast("Zu diesem Bericht gibt es keine Aufnahme mehr.");
        return;
      }
      var typ = /^audio\/(webm|mp4|ogg|mpeg|aac)(;codecs=[a-z0-9.]+)?$/.test(String(a.typ || "")) ? a.typ : "audio/webm";
      var roh;
      try {
        roh = atob(String(a.daten || ""));
      } catch (e) {
        UI.toast("Die Aufnahme ist nicht lesbar.");
        return;
      }
      var bytes = new Uint8Array(roh.length);
      for (var i = 0; i < roh.length; i++) {
        bytes[i] = roh.charCodeAt(i);
      }
      var url = URL.createObjectURL(new Blob([ bytes ], {
        type: typ
      }));
      hoerUrls.push(url);
      platz.innerHTML = '<audio controls preload="metadata" class="stp-audio" src="' + esc(url) + '"></audio>';
      var au = platz.querySelector("audio");
      if (au) {
        try {
          var pr = au.play();
          if (pr && pr.catch) {
            pr.catch(function() {});
          }
        } catch (e) {}
      }
    }, function(err) {
      fertig();
      UI.toast(fehlerSatz(err, "Die Aufnahme ließ sich gerade nicht holen."));
    });
  }
  function korrekturBlatt(sid) {
    var z = ziel();
    var e = listen[listeSchluessel(z.p, z.z, z.w)];
    var s = e && e.daten && Array.isArray(e.daten.zeiten) ? e.daten.zeiten.filter(function(x) {
      return x && x.id === sid;
    })[0] : null;
    if (!s) {
      UI.toast("Diese Zeit ist nicht mehr da. Neu laden.");
      return;
    }
    var namen = {};
    (e.daten.personen || []).forEach(function(x) {
      namen[x.person] = x.name;
    });
    var einMs = Date.parse(s.ein_am);
    var ausMs = s.aus_am ? Date.parse(s.aus_am) : Math.min(Date.now(), einMs + 8 * 36e5);
    UI.openSheet('<div class="sheet-kicker">' + esc(namen[s.person] || "Gelöschtes Konto") + '</div><div class="sheet-title">Zeit ändern</div><div class="sheet-sub">' + esc((s.aus_am ? "" : "Noch offen: mit einem Ende stempelst du die Person aus. ") + "Die Änderung bekommt einen Vermerk mit deinem Namen, und die Person bekommt Bescheid.") + '</div><label class="fld" for="stp-k-ein">Beginn</label><input type="datetime-local" id="stp-k-ein" value="' + esc(lokalFeld(einMs)) + '"><label class="fld" for="stp-k-aus">Ende</label><input type="datetime-local" id="stp-k-aus" value="' + esc(lokalFeld(ausMs)) + '" max="' + esc(lokalFeld(Date.now())) + '"><label class="fld" for="stp-k-pause">Pause in Minuten</label><input type="number" id="stp-k-pause" inputmode="numeric" min="0" max="1440" value="' + esc(String(Number(s.pause_min) || 0)) + '"><label class="fld" for="stp-k-notiz">Notiz</label><input type="text" id="stp-k-notiz" maxlength="300" value="' + esc(s.notiz || "") + '">' + fuss('<button type="button" class="btn" data-action="stempel-korrektur-los" data-s="' + esc(sid) + '">Speichern</button>', abbrechen));
  }
  function korrekturLos(sid, el) {
    var ein = ausFeld((document.getElementById("stp-k-ein") || {}).value);
    var aus = ausFeld((document.getElementById("stp-k-aus") || {}).value);
    var pause = Math.round(Number((document.getElementById("stp-k-pause") || {}).value || 0));
    if (!ein || !aus) {
      blattFehler("Beginn und Ende brauchen Tag und Uhrzeit.");
      return;
    }
    if (Date.parse(aus) <= Date.parse(ein)) {
      blattFehler("Das Ende liegt vor dem Beginn.");
      return;
    }
    if (!isFinite(pause) || pause < 0) {
      blattFehler("Die Pause in Minuten, ab 0.");
      return;
    }
    var fertig = warte(el, "Wird gespeichert …");
    Api.projekte("stempel_korrektur", {
      stempel: sid,
      ein_am: ein,
      aus_am: aus,
      pause_min: pause,
      notiz: ((document.getElementById("stp-k-notiz") || {}).value || "").trim()
    }).then(function(j) {
      fertig();
      UI.closeSheet();
      UI.toast("Geändert: " + dauer(j && j.minuten) + ".");
      auffrischen();
    }, function(err) {
      fertig();
      blattFehler(fehlerSatz(err, "Das ließ sich gerade nicht speichern."));
    });
  }
  function programmTippen(prog) {
    var A = aufgabenRaeume();
    var p = UI.programmRaum ? UI.programmRaum(prog) : null;
    if (!A || !p) {
      return;
    }
    var st = A.stand()[prog] || {};
    var e = A.von(prog);
    if (e && e.stand === "dabei" && UUID.test(String(e.projekt || ""))) {
      gehe(String(e.projekt).toLowerCase());
      return;
    }
    if (st.art !== "frei") {
      A.tippen(prog);
      return;
    }
    var los = '<button type="button" class="btn" id="stp-r-los" data-action="stempel-raum-los" data-prog="' + esc(p.id) + '" data-w="eigen">Gruppe anlegen</button>';
    UI.openSheet('<div class="sheet-kicker">Programm</div><div class="sheet-title">' + esc(p.name) + '</div><div class="sheet-sub">Je Programm bist du in genau einer Gruppe: deiner eigenen oder der von jemand anderem. Dieselbe Gruppe gilt für Aufgaben und Stempel.</div><div class="seg-row n-segment stp-raum-wahl" role="group" aria-label="Wie du zu deiner Gruppe kommst"><button type="button" class="seg active" aria-pressed="true" data-action="stempel-raum-weg" data-w="eigen">Eigene Gruppe</button><button type="button" class="seg" aria-pressed="false" data-action="stempel-raum-weg" data-w="beitreten">Bei jemandem beitreten</button></div><div id="stp-r-eigen"><label class="fld" for="stp-r-name">Name der Gruppe</label><input type="text" id="stp-r-name" maxlength="80" autocomplete="off" value="' + esc(p.name) + '"><p class="sub">Du wirst Inhaber, lädst Leute ein und siehst ihre Zeiten und Berichte.</p></div><div id="stp-r-beitreten" hidden><label class="fld" for="stp-r-adresse">COMMONS-Adresse des Inhabers oder eines Chefs</label>' + UI.adressEndung('<input type="text" id="stp-r-adresse" data-adressfeld maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="' + esc(UI.adressPlatzhalter("name@" + Api.mailDomain)) + '">') + UI.adressHilfe("stp-r-adresse") + '<p class="sub">Erst wenn der Inhaber oder ein Chef annimmt, bist du dabei.</p></div>' + fuss(los, abbrechen));
  }
  function raumWeg(el) {
    var eigen = el.getAttribute("data-w") !== "beitreten";
    Array.prototype.forEach.call(el.parentNode.querySelectorAll('[data-action="stempel-raum-weg"]'), function(b) {
      var an = b === el;
      b.classList.toggle("active", an);
      b.setAttribute("aria-pressed", an ? "true" : "false");
    });
    var a = document.getElementById("stp-r-eigen"), b2 = document.getElementById("stp-r-beitreten"), los = document.getElementById("stp-r-los");
    if (a) {
      a.hidden = !eigen;
    }
    if (b2) {
      b2.hidden = eigen;
    }
    if (los) {
      los.textContent = eigen ? "Gruppe anlegen" : "Anfrage senden";
      los.setAttribute("data-w", eigen ? "eigen" : "beitreten");
    }
    blattFehler("");
  }
  function raumLos(el) {
    var p = UI.programmRaum ? UI.programmRaum(el.getAttribute("data-prog") || "") : null;
    if (!p) {
      return;
    }
    var A = aufgabenRaeume();
    if (el.getAttribute("data-w") === "beitreten") {
      var adr = ((document.getElementById("stp-r-adresse") || {}).value || "").trim();
      if (!adr) {
        blattFehler("Bitte die Adresse des Inhabers oder eines Chefs eintippen.");
        return;
      }
      var f1 = warte(el, "Wird gesendet …");
      Api.projekte("projekt_anfragen", {
        programm: p.id,
        adresse: adr
      }).then(function() {
        f1();
        UI.closeSheet();
        UI.toast("Anfrage gesendet. Sobald sie angenommen ist, stempelst du dort.");
        if (A) {
          A.laden(zeichnenBald);
        }
      }, function(err) {
        f1();
        blattFehler(fehlerSatz(err, "Die Anfrage ging gerade nicht."));
      });
      return;
    }
    var name = ((document.getElementById("stp-r-name") || {}).value || "").trim() || p.name;
    var f2 = warte(el, "Wird angelegt …");
    Api.projekte("projekt_anlegen", {
      programm: p.id,
      name: name
    }).then(function(j) {
      f2();
      UI.closeSheet();
      UI.toast("Gruppe angelegt. Lade jetzt in „Aufgaben“ dein Team ein.");
      if (A) {
        A.laden(zeichnenBald);
      }
      ueb.am = 0;
      ladeUebersicht(function() {
        if (j && j.projekt && UUID.test(String(j.projekt.id || ""))) {
          gehe(String(j.projekt.id).toLowerCase());
        }
      });
    }, function(err) {
      f2();
      blattFehler(fehlerSatz(err, "Die Gruppe ließ sich gerade nicht anlegen."));
    });
  }
  function action(a, el) {
    kontoPruefen();
    var p = el.getAttribute("data-p");
    var pOk = p && UUID.test(p) ? p.toLowerCase() : null;
    switch (a) {
     case "stempel-geh":
      gehe(pOk);
      return true;

     case "stempel-neu":
      auffrischen();
      UI.toast("Wird aufgefrischt …");
      return true;

     case "stempel-ein":
      if (pOk) {
        stempeln("ein", [ gruppe(pOk) || {
          projekt: pOk,
          name: "Gruppe"
        } ], el);
      }
      return true;

     case "stempel-aus":
      if (pOk && gruppe(pOk) && gruppe(pOk).offen_seit) {
        stempeln("aus", [ gruppe(pOk) ], el);
      }
      return true;

     case "stempel-aus-los":
      if (pOk) {
        ausLos(pOk, el);
      }
      return true;

     case "stempel-pause":
      {
        var m = Number(el.getAttribute("data-m")) || 0;
        var f = document.getElementById("stp-a-pause");
        if (f) {
          f.value = String(m);
        }
        Array.prototype.forEach.call(el.parentNode.querySelectorAll('[data-action="stempel-pause"]'), function(b) {
          var an = b === el;
          b.classList.toggle("active", an);
          b.setAttribute("aria-pressed", an ? "true" : "false");
        });
        return true;
      }

     case "stempel-bericht":
      if (pOk) {
        berichtBlatt(pOk, el.getAttribute("data-t") || "", "", el.getAttribute("data-art") || "");
      }
      return true;

     case "stempel-papier-waehlen":
      {
        var dt = document.getElementById("stp-b-papier");
        if (dt) {
          dt.click();
        }
        return true;
      }

     case "stempel-papier-weg":
      if (entwurf) {
        if (entwurf.papier) {
          entwurf.papier = null;
        } else if (entwurf.alt && entwurf.alt.anhang) {
          entwurf.papierWeg = true;
        }
        papierStandZeigen();
      }
      return true;

     case "stempel-papier-zeigen":
      papierZeigen(el.getAttribute("data-b") || "", el);
      return true;

     case "stempel-regel-los":
      if (pOk) {
        regelLos(pOk, el);
      }
      return true;

     case "stempel-bericht-los":
      berichtLos(el);
      return true;

     case "stempel-ton":
      tonUmschalten();
      return true;

     case "stempel-ton-weg":
      tonWeg();
      return true;

     case "stempel-hoeren":
      hoeren(el.getAttribute("data-b") || "", el);
      return true;

     case "stempel-zeitraum":
      {
        var z = ziel();
        gehe(z.p, el.getAttribute("data-z") || "woche", z.w);
        return true;
      }

     case "stempel-person":
      {
        var z2 = ziel(), w = el.getAttribute("data-w");
        gehe(z2.p, z2.z, w && UUID.test(w) && w.toLowerCase() !== z2.w ? w.toLowerCase() : null);
        return true;
      }

     case "stempel-korrektur":
      {
        var s = el.getAttribute("data-s");
        if (s && UUID.test(s)) {
          korrekturBlatt(s);
        }
        return true;
      }

     case "stempel-korrektur-los":
      {
        var s2 = el.getAttribute("data-s");
        if (s2 && UUID.test(s2)) {
          korrekturLos(s2, el);
        }
        return true;
      }

     case "stempel-programm":
      programmTippen(el.getAttribute("data-prog") || "");
      return true;

     case "stempel-bearbeiten":
      bearbeiten = !bearbeiten;
      zeichnen();
      return true;

     case "stempel-zeigen":
      {
        if (!pOk) {
          return true;
        }
        var l = ausgeblendet();
        var i = l.indexOf(pOk);
        if (i >= 0) {
          l.splice(i, 1);
        } else {
          l.push(pOk);
        }
        merkSchreiben(AUS, l);
        zeichnen();
        ueberallNeu();
        return true;
      }

     case "stempel-hinzu":
      hinzuBlatt();
      return true;

     case "stempel-held-ein":
      heldEin(el);
      return true;

     case "stempel-ein-los":
      einLos(el);
      return true;

     case "stempel-held-aus":
      stempeln("aus", gruppen().filter(function(g) {
        return g.offen_seit;
      }), el);
      return true;

     case "stempel-held-wahl":
      heldEin(el, true);
      return true;

     case "stempel-plan":
      planBlatt(pOk);
      return true;

     case "stempel-plan-woche":
      planWoche();
      return true;

     case "stempel-plan-los":
      if (pOk) {
        planLos(pOk, el);
      }
      return true;

     case "stempel-alle-aus-los":
      alleAusLos(el);
      return true;

     case "stempel-held-bericht":
      heldBericht();
      return true;

     case "stempel-raum-weg":
      raumWeg(el);
      return true;

     case "stempel-raum-los":
      raumLos(el);
      return true;

     case "stempel-hin":
      {
        var zz = el.getAttribute("data-ziel");
        if (zz === "aufgaben" && pOk) {
          location.hash = "#/projekte?p=" + pOk;
        } else if (zz === "kassa" && pOk) {
          location.hash = "#/kassa?k=" + pOk;
        }
        return true;
      }
    }
    return false;
  }
  document.addEventListener("change", function(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) {
      return;
    }
    var w = el.getAttribute("data-stp-wahl");
    if (w === "mit") {
      try {
        localStorage.setItem(MITSCHRIFT, el.checked ? "an" : "aus");
      } catch (e) {}
    } else if (w === "papier" && entwurf) {
      if (el.files && el.files[0]) {
        papierLesen(el.files[0]);
      }
      el.value = "";
    } else if (w === "plangruppe") {
      if (UUID.test(String(el.value || ""))) {
        planBlatt(String(el.value).toLowerCase());
      }
    } else if ((w === "tag" || w === "gruppe" || w === "art") && entwurf) {
      if (aufnahme) {
        tonAus(true);
      }
      var t = String(el.value || "");
      if (w === "art") {
        if (!ART[t]) {
          return;
        }
        entwurf.art = t;
        var ti = document.getElementById("stp-b-titel");
        if (ti) {
          ti.textContent = ART[t];
        }
      } else if (w === "gruppe") {
        if (!UUID.test(t) || !gruppe(t.toLowerCase())) {
          return;
        }
        entwurf.p = t.toLowerCase();
        var kk = document.querySelector("#sheet-root .sheet-kicker");
        if (kk) {
          kk.textContent = gruppe(entwurf.p).name || "Gruppe";
        }
      } else {
        if (!TAG.test(t)) {
          return;
        }
        entwurf.tag = t;
      }
      entwurf.alt = null;
      entwurf.tonWeg = false;
      entwurf.laedt = true;
      entwurf.nr++;
      if (entwurf.neuTon) {
        entwurf.neuTon = null;
      }
      entwurf.papierWeg = false;
      var tx = document.getElementById("stp-b-text"), tr = document.getElementById("stp-b-trans");
      if (tx) {
        tx.value = "";
      }
      if (tr) {
        tr.value = "";
      }
      berichtVorhandenLaden();
    }
  });
  function schnellMerken(ev) {
    var el = ev.target;
    if (!el || !el.hasAttribute) {
      return;
    }
    if (el.hasAttribute("data-stp-notiz")) {
      schnell.notiz = String(el.value || "");
    } else if (el.hasAttribute("data-stp-pause")) {
      schnell.pause = Number(el.value) || 0;
    }
  }
  document.addEventListener("input", schnellMerken);
  document.addEventListener("change", schnellMerken);
  document.addEventListener("keydown", function(ev) {
    if (ev.key !== "Enter" || ev.defaultPrevented || !ev.target || !ev.target.hasAttribute || !ev.target.hasAttribute("data-stp-notiz")) {
      return;
    }
    var karte = ev.target.closest("[data-stp-karte]");
    var k = karte && karte.querySelector(".stp-knopf-aus, .stp-knopf-ein");
    if (k && !k.disabled) {
      ev.preventDefault();
      k.click();
    }
  });
  document.addEventListener("keydown", function(ev) {
    if (ev.key !== "Enter" || ev.defaultPrevented || !ev.target || ev.target.id !== "stp-a-notiz") {
      return;
    }
    var k = document.getElementById("stp-a-los");
    if (k && !k.disabled) {
      ev.preventDefault();
      k.click();
    }
  });
  document.addEventListener("keydown", function(ev) {
    if (ev.key !== "Enter" && ev.key !== " " || ev.defaultPrevented) {
      return;
    }
    var el = ev.target;
    if (!el || !el.matches || !el.matches('[role="button"][data-action^="stempel-"]')) {
      return;
    }
    ev.preventDefault();
    el.click();
  });
  function laeuftZahl() {
    return gruppen().filter(function(g) {
      return g && g.offen_seit;
    }).length;
  }
  function kopfZeigen() {
    return !!(Api.loggedIn && Api.loggedIn());
  }
  function kopfLaeuft() {
    kontoPruefen();
    return laeuftZahl();
  }
  function startKarte() {
    kontoPruefen();
    if (!Api.loggedIn()) {
      return "";
    }
    if (uebVeraltet(6e4)) {
      setTimeout(function() {
        ladeUebersicht();
      }, 0);
    }
    var gl = sichtbar();
    if (!ueb.daten) {
      return '<div class="card stp-start" data-stp-start>' + startZeichen() + '<span class="stp-start-text"><span class="stp-start-name">Stempel</span><span class="stp-start-sub">' + (ueb.stand === "nicht_eingerichtet" ? "Kommt mit dem nächsten Update" : ueb.stand === "fehler" ? "Gerade nicht erreichbar" : '<span class="laedt">…</span>') + '</span></span><button type="button" class="btn-ghost stp-start-knopf" data-action="goto" data-route="stempel">Öffnen</button></div>';
    }
    if (!gl.length) {
      return '<div class="card stp-start" data-stp-start>' + startZeichen() + '<span class="stp-start-text"><span class="stp-start-name">Stempel</span><span class="stp-start-sub">' + (gruppen().length ? "Alle Gruppen ausgeblendet" : "Noch keine Gruppe") + '</span></span><button type="button" class="btn-ghost stp-start-knopf" data-action="goto" data-route="stempel">Öffnen</button></div>';
    }
    var offen = gl.filter(function(g) {
      return g.offen_seit;
    });
    var sub, knopf, wahl = einWahl(gl);
    if (offen.length) {
      sub = "Eingestempelt in " + offen.map(function(g) {
        return g.name;
      }).join(" und ") + " seit " + uhr(offen[0].offen_seit);
      knopf = '<button type="button" class="btn stp-start-knopf stp-knopf-aus" data-action="stempel-held-aus">' + (offen.length > 1 ? "Überall aus" : "Ausstempeln") + "</button>";
    } else {
      sub = "Nicht eingestempelt" + (wahl.length ? " · " + wahl.map(function(g) {
        return g.name || "Gruppe";
      }).join(" und ") : "");
      knopf = (gl.length > 1 && wahl.length ? '<button type="button" class="mini-btn stp-start-wahl" data-action="stempel-held-wahl">Andere</button>' : "") + '<button type="button" class="btn stp-start-knopf stp-knopf-ein" data-action="stempel-held-ein">Einstempeln</button>';
    }
    return '<div class="card stp-start' + (offen.length ? " stp-start-an" : "") + '" data-stp-start data-stp-karte>' + startZeichen() + '<button type="button" class="stp-start-text stp-start-link" data-action="goto" data-route="stempel" aria-label="' + esc("Stempel öffnen. " + sub) + '"><span class="stp-start-name">Stempel' + (offen.length ? ' · <span class="stp-start-lauf">' + lauf(seitMin(offen[0].offen_seit), true) + "</span>" : "") + '</span><span class="stp-start-sub">' + esc(sub) + "</span></button>" + planRufHtml(gl) + schnellFelder(offen.length > 0) + knopf + "</div>";
  }
  function startZeichen() {
    return '<span class="stp-start-zeichen" aria-hidden="true">' + SYMBOL + "</span>";
  }
  var SYMBOL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.6M9.5 2.8h5M12 2.8V6M18.3 6.6l1.4-1.4"/></svg>';
  function zentrale() {
    kontoPruefen();
    if (!ueb.daten) {
      return {
        laedt: !ueb.stand || ueb.laeuft,
        fehler: ueb.stand === "fehler" || ueb.stand === "nicht_eingerichtet",
        gruppen: [],
        laeuft: 0
      };
    }
    return {
      laedt: false,
      fehler: false,
      gruppen: sichtbar(),
      alle: gruppen().length,
      laeuft: laeuftZahl()
    };
  }
  function zentraleLaden(fertig, erzwingen) {
    kontoPruefen();
    if (!Api.loggedIn()) {
      return;
    }
    if (erzwingen || uebVeraltet(6e4)) {
      ladeUebersicht(fertig);
    }
  }
  function ueberallNeu() {
    zeichnenBald();
    Array.prototype.forEach.call(document.querySelectorAll("[data-stp-start]"), function(el) {
      var html = startKarte();
      if (!html || el.outerHTML === html) {
        return;
      }
      var fa = document.activeElement;
      if (fa && el.contains(fa) && fa.hasAttribute && (fa.hasAttribute("data-stp-notiz") || fa.hasAttribute("data-stp-pause"))) {
        return;
      }
      var hilfe = document.createElement("div");
      hilfe.innerHTML = html;
      if (hilfe.firstChild) {
        el.parentNode.replaceChild(hilfe.firstChild, el);
      }
    });
    if (window.App && App.kopfNeu) {
      try {
        App.kopfNeu();
      } catch (e) {}
    }
  }
  function ticken() {
    if (document.hidden) {
      return;
    }
    var jetzt = Date.now();
    Array.prototype.forEach.call(document.querySelectorAll("[data-stp-lauf]"), function(el) {
      var m = Number(el.getAttribute("data-min")) || 0, am = Number(el.getAttribute("data-am")) || jetzt;
      var t = dauer(m + Math.floor((jetzt - am) / 6e4));
      if (el.textContent !== t) {
        el.textContent = t;
      }
    });
  }
  setInterval(ticken, 2e4);
  setInterval(function() {
    if (!Api.loggedIn() || document.hidden) {
      return;
    }
    if (hier() && !UI.sheetOpen()) {
      auffrischen();
    } else if (uebVeraltet(5 * NACHSEHEN_MS)) {
      ladeUebersicht();
    }
  }, NACHSEHEN_MS);
  document.addEventListener("visibilitychange", function() {
    if (!document.hidden && Api.loggedIn()) {
      ticken();
      if (uebVeraltet(3e4)) {
        auffrischen();
      }
    }
  });
  Api.on("stempel", function() {
    if (Api.loggedIn()) {
      auffrischen();
    }
  });
  Api.on("projekte", function() {
    if (Api.loggedIn()) {
      ueb.am = 0;
      if (hier()) {
        auffrischen();
      }
    }
  });
  setTimeout(function() {
    if (Api.loggedIn() && !ueb.stand) {
      ladeUebersicht();
    }
  }, 1800);
  var sheetRoot = document.getElementById("sheet-root");
  if (sheetRoot && window.MutationObserver) {
    new MutationObserver(function() {
      if (aufnahme && !document.getElementById("stp-ton")) {
        tonAus(true);
      }
      if (!UI.sheetOpen() && entwurf && !document.getElementById("stp-b-text")) {
        entwurf = null;
      }
      if (!UI.sheetOpen() && nachholen) {
        nachholen = false;
        zeichnenBald();
      }
    }).observe(sheetRoot, {
      childList: true
    });
  }
  return {
    render: render,
    action: action,
    kopfZeigen: kopfZeigen,
    kopfLaeuft: kopfLaeuft,
    startKarte: startKarte,
    schnellAus: schnellAus,
    zentrale: zentrale,
    zentraleLaden: zentraleLaden,
    leeren: leeren,
    SYMBOL: SYMBOL,
    _zeitraum: zeitraum,
    _dauer: dauer,
    _tagPlus: tagPlus
  };
}();
