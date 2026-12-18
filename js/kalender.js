"use strict";

var Termine = function() {
  var esc = UI.esc;
  function neu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  var TAGE_LANG = [ "Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag" ];
  function tagLang(tag) {
    var d = new Date(tag + "T00:00:00");
    if (isNaN(d.getTime())) {
      return String(tag);
    }
    return TAGE_LANG[d.getDay()] + ", " + d.getDate() + ". " + (UI.MONTHS[d.getMonth()] || "") + (d.getFullYear() === (new Date).getFullYear() ? "" : " " + d.getFullYear());
  }
  function anzahlWort(n, eins, viele) {
    return n + " " + (n === 1 ? eins : viele);
  }
  var jetzt = new Date;
  var cur = {
    y: jetzt.getFullYear(),
    m: jetzt.getMonth()
  };
  var geladen = {};
  var stand = {};
  var laeuft = {};
  var fehlerAm = {};
  var NEU_VERSUCH_MS = 1e4;
  function istFehler(st) {
    return !!st && st !== "da" && st !== "laeuft";
  }
  function fehlerVergessen(y, m, sofort) {
    var k = monatsSchluessel(y, m);
    if (!istFehler(stand[k])) {
      return;
    }
    if (!sofort && Date.now() - (fehlerAm[k] || 0) < NEU_VERSUCH_MS) {
      return;
    }
    delete stand[k];
    delete fehlerAm[k];
  }
  var ARTEN = [ {
    schluessel: "todo",
    name: "Todo"
  }, {
    schluessel: "termin",
    name: "Termin"
  }, {
    schluessel: "frist",
    name: "Frist"
  } ];
  function p2(n) {
    return String(n).padStart(2, "0");
  }
  function monatsSchluessel(y, m) {
    return y + "-" + p2(m + 1);
  }
  function grenzen(y, m) {
    return {
      von: y + "-" + p2(m + 1) + "-01",
      bis: y + "-" + p2(m + 1) + "-" + p2(new Date(y, m + 1, 0).getDate())
    };
  }
  function heute() {
    var d = new Date;
    return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  }
  function tagKurz(tag) {
    var d = new Date(tag + "T00:00:00");
    if (isNaN(d.getTime())) {
      return tag;
    }
    var kurz = p2(d.getDate()) + "." + p2(d.getMonth() + 1) + ".";
    return d.getFullYear() === (new Date).getFullYear() ? kurz : kurz + d.getFullYear();
  }
  function tagLesbar(tag) {
    var d = new Date(tag + "T00:00:00");
    if (isNaN(d.getTime())) {
      return tag;
    }
    return p2(d.getDate()) + "." + p2(d.getMonth() + 1) + "." + d.getFullYear();
  }
  function teilenSicherstellen() {
    if (teilenListe === null) {
      teilenListe = [];
      teilenLaden(false);
    }
  }
  function laden(y, m, fertig) {
    teilenSicherstellen();
    if (!Api.loggedIn()) {
      return;
    }
    var k = monatsSchluessel(y, m);
    if (geladen[k] || laeuft[k] || istFehler(stand[k])) {
      return;
    }
    var r = grenzen(y, m);
    stand[k] = "laeuft";
    laeuft[k] = Api.call("termine_list", {
      von: r.von,
      bis: r.bis
    }).then(function(j) {
      delete laeuft[k];
      geladen[k] = j.termine || [];
      stand[k] = "da";
      if (fertig) {
        fertig();
      }
    }).catch(function(e) {
      delete laeuft[k];
      stand[k] = e && e.message ? e.message : "nicht-erreichbar";
      fehlerAm[k] = Date.now();
      if (fertig) {
        fertig();
      }
    });
  }
  function liste(y, m) {
    return geladen[monatsSchluessel(y, m)] || [];
  }
  function vergessen(y, m) {
    var k = monatsSchluessel(y, m);
    delete geladen[k];
    delete stand[k];
  }
  function neuLaden() {
    Object.keys(geladen).forEach(function(k) {
      delete geladen[k];
      delete stand[k];
    });
    Object.keys(stand).forEach(function(k) {
      if (istFehler(stand[k])) {
        delete stand[k];
        delete fehlerAm[k];
      }
    });
    widgetVergessen();
    laden(cur.y, cur.m, zeichnen);
    if ((location.hash || "").indexOf("start") >= 0 || (location.hash || "") === "" || (location.hash || "") === "#/") {
      if (window.App && App.render) {
        App.render();
      }
    }
  }
  function zeichnen() {
    if ((location.hash || "").indexOf("kalender") >= 0) {
      render(true);
    }
  }
  var widgetListe = null;
  var widgetStand = null;
  var widgetLaeuft = false;
  function widgetVergessen() {
    widgetListe = null;
    widgetStand = null;
  }
  var SICHT_KEY = "commons.widget.sicht.v1";
  var SICHTEN = [ {
    schluessel: "alles",
    name: "Alles"
  }, {
    schluessel: "geld",
    name: "Geld"
  }, {
    schluessel: "termine",
    name: "Termine"
  } ];
  function sicht() {
    try {
      var w = localStorage.getItem(SICHT_KEY);
      for (var i = 0; i < SICHTEN.length; i++) {
        if (SICHTEN[i].schluessel === w) {
          return w;
        }
      }
    } catch (e) {}
    return "alles";
  }
  function setSicht(w) {
    try {
      localStorage.setItem(SICHT_KEY, w);
    } catch (e) {}
  }
  function naechsterFreierTag() {
    var belegt = {};
    (widgetListe || []).forEach(function(t) {
      belegt[t.tag] = true;
    });
    var d = new Date;
    for (var i = 0; i < 70; i++) {
      var tag = d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
      if (!belegt[tag]) {
        return tag;
      }
      d.setDate(d.getDate() + 1);
    }
    return heute();
  }
  function sichtLeiste() {
    var w = sicht();
    return '<div class="modus-leiste widget-sicht">' + SICHTEN.map(function(x) {
      return '<button type="button" class="modus-knopf' + (w === x.schluessel ? " active" : "") + '" data-action="widget-sicht" data-wert="' + x.schluessel + '">' + esc(x.name) + "</button>";
    }).join("") + "</div>";
  }
  function geldBlock(geld) {
    if (!geld) {
      return "";
    }
    if (geld.gemischt) {
      return '<p class="sub warn-text">Die mitzählenden Programme rechnen in verschiedenen Währungen. Eine gemeinsame Zahl wäre erfunden.</p>';
    }
    if (!geld.zeilen.length) {
      var satz = geld.offen ? "Die Zahlen von heute werden geholt …" : geld.fehler ? "Für heute liegt keine Zahl vor, " + geld.fehler + " Programm antwortet nicht." : "Für heute liegt noch keine Zahl vor.";
      return '<p class="sub' + (geld.fehler ? " warn-text" : "") + '">' + esc(satz) + "</p>";
    }
    var summe = 0;
    geld.zeilen.forEach(function(z) {
      summe += z.wert;
    });
    var unfertig = geld.offen || geld.fehler;
    var einzeln = geld.zeilen.length > 1 ? '<div class="widget-einzeln">' + geld.zeilen.map(function(z) {
      return '<span class="we"><span class="we-n">' + esc(z.name) + '</span><span class="we-w ' + (z.wert >= 0 ? "pos" : "neg") + '">' + esc(UI.eurS.format(z.wert)) + "</span></span>";
    }).join("") + "</div>" : "";
    var woher = geld.zeilen.length === 1 ? geld.zeilen[0].name : geld.zeilen.length + " Programme";
    return '<div class="widget-geld"><div class="wg-wert ' + (summe >= 0 ? "pos" : "neg") + (unfertig ? " unfertig" : "") + '">' + esc(UI.eurS.format(summe)) + '</div><div class="wg-l">heute · ' + esc(woher) + (geld.offen ? " · noch nicht alle da" : "") + (geld.fehler ? " · " + geld.fehler + " ohne Antwort" : "") + "</div></div>" + einzeln;
  }
  function aufgKlasse(at, tag) {
    var x = at && at[tag];
    if (!x) {
      return "";
    }
    return x.offen ? " aufg-offen" + (x.ueber ? " aufg-ueber" : "") : x.erledigt ? " aufg-fertig" : "";
  }
  function aufgTitel(at, tag) {
    var x = at && at[tag];
    if (!x) {
      return "";
    }
    return x.offen ? " · Aufgaben offen: " + x.titel.join(", ") : " · Aufgaben erledigt";
  }
  function monatsGitter(at) {
    var h = heute();
    var jetzt2 = new Date(h + "T00:00:00");
    if (isNaN(jetzt2.getTime())) {
      return "";
    }
    var j = jetzt2.getFullYear(), m = jetzt2.getMonth();
    var tageImMonat = new Date(j, m + 1, 0).getDate();
    var vorlauf = (new Date(j, m, 1).getDay() + 6) % 7;
    var offen = {};
    (widgetListe || []).forEach(function(t) {
      offen[t.tag] = (offen[t.tag] || 0) + 1;
    });
    var kopf = [ "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So" ].map(function(n2) {
      return '<span class="mg-kopf">' + n2 + "</span>";
    }).join("");
    var zellen = "";
    var i;
    for (i = 0; i < vorlauf; i++) {
      zellen += '<span class="mg-leer"></span>';
    }
    for (i = 1; i <= tageImMonat; i++) {
      var tag = j + "-" + p2(m + 1) + "-" + p2(i);
      var n = offen[tag] || 0;
      var punkte = "";
      var k;
      for (k = 0; k < Math.min(3, n); k++) {
        punkte += "<i></i>";
      }
      var mgTitel = n ? n + " offen an diesem Tag" + aufgTitel(at, tag) : at && at[tag] ? aufgTitel(at, tag).replace(/^ · /, "") : "Nichts offen";
      zellen += '<button type="button" class="mg-tag' + (tag === h ? " heute" : "") + (n ? " hat" : "") + (tag < h ? " vorbei" : "") + aufgKlasse(at, tag) + '" data-action="termin-neu-tag" data-tag="' + tag + '" title="' + esc(mgTitel) + '" aria-label="' + esc(tagLang(tag) + (tag === h ? ", heute" : "") + ". " + mgTitel) + '"' + (tag === h ? ' aria-current="date"' : "") + '><span class="mg-zahl">' + i + "</span>" + (punkte ? '<span class="mg-punkte">' + punkte + "</span>" : "") + "</button>";
    }
    var gibtTermin = false, gibtOffen = false, gibtFertig = false;
    for (i = 1; i <= tageImMonat; i++) {
      var tt = j + "-" + p2(m + 1) + "-" + p2(i);
      if (offen[tt]) {
        gibtTermin = true;
      }
      if (at && at[tt]) {
        if (at[tt].offen) {
          gibtOffen = true;
        } else if (at[tt].erledigt) {
          gibtFertig = true;
        }
      }
    }
    var legende = gibtTermin || gibtOffen || gibtFertig ? '<div class="mg-legende">' + (gibtTermin ? "<span><i></i>Termin offen</span>" : "") + (gibtOffen ? '<span><i class="leg-aufg"></i>Aufgabe fällig</span>' : "") + (gibtFertig ? '<span><i class="leg-haken"></i>Aufgabe erledigt</span>' : "") + "<span>Tippen zeigt den Tag</span></div>" : "";
    return '<div class="monats-gitter"><div class="mg-name">' + esc((UI.MONTHS[m] || "") + " " + j) + '</div><div class="mg-woche">' + kopf + '</div><div class="mg-tage">' + zellen + "</div>" + legende + "</div>";
  }
  function widget(fertig, geld) {
    if (!Api.loggedIn()) {
      return "";
    }
    if (widgetListe === null && !widgetLaeuft) {
      widgetLaeuft = true;
      widgetStand = "laeuft";
      var bisD = new Date;
      bisD.setDate(bisD.getDate() + 60);
      var bis = bisD.getFullYear() + "-" + p2(bisD.getMonth() + 1) + "-" + p2(bisD.getDate());
      var vonD = new Date;
      vonD.setDate(vonD.getDate() - 60);
      var von = vonD.getFullYear() + "-" + p2(vonD.getMonth() + 1) + "-" + p2(vonD.getDate());
      Api.call("termine_list", {
        von: von,
        bis: bis
      }).then(function(j) {
        widgetLaeuft = false;
        widgetListe = (j.termine || []).filter(function(t) {
          return !t.erledigt;
        });
        widgetStand = "da";
        if (fertig) {
          fertig();
        }
      }).catch(function(e) {
        widgetLaeuft = false;
        widgetListe = [];
        widgetStand = e && e.message ? e.message : "nicht-erreichbar";
        if (fertig) {
          fertig();
        }
      });
    }
    var w = sicht();
    var h = heute();
    var kopf = '<div class="card widget-karte mit-info" data-dblklick="termin-neu" title="Doppelklick: neuer Eintrag am nächsten freien Tag">' + (window.Info && Info.ecke ? Info.ecke("start:heute") : "") + '<h3>Heute<span class="karte-zusatz">' + esc(tagKurz(h)) + "</span></h3>" + sichtLeiste();
    var fuss = '<div class="btn-row"><button type="button" class="btn-ghost" data-action="goto" data-route="kalender">Kalender öffnen</button><button type="button" class="btn-ghost" data-action="termin-neu-frei">Neuer Eintrag</button></div></div>';
    var geldTeil = w === "termine" ? "" : geldBlock(geld);
    var terminTeil = "";
    if (w !== "geld") {
      if (widgetStand && widgetStand !== "da" && widgetStand !== "laeuft") {
        terminTeil = hinweis(widgetStand);
      } else if (widgetListe === null) {
        terminTeil = '<p class="sub">Wird geholt …</p>';
      } else {
        var at = window.Aufgaben ? Aufgaben.tage(fertig) : null;
        terminTeil += monatsGitter(at) + (window.Aufgaben ? Aufgaben.startZeile() : "");
        var heuteDran = widgetListe.filter(function(t) {
          return t.tag <= h;
        });
        var spaeter = widgetListe.filter(function(t) {
          return t.tag > h;
        });
        if (!heuteDran.length && !spaeter.length) {
          terminTeil += '<p class="sub">Für die nächsten zwei Monate steht nichts offen.</p>';
        } else {
          if (heuteDran.length) {
            terminTeil += '<div class="spalten-titel">Heute und überfällig</div>' + heuteDran.slice(0, 4).map(function(t) {
              return zeile(t, t.tag < h, true);
            }).join("");
          }
          if (spaeter.length) {
            terminTeil += '<div class="spalten-titel"' + (heuteDran.length ? ' style="margin-top:12px"' : "") + ">Als Nächstes</div>" + spaeter.slice(0, heuteDran.length ? 3 : 5).map(function(t) {
              return zeile(t, false);
            }).join("");
          }
        }
      }
    }
    var inhalt = geldTeil + terminTeil;
    if (!inhalt) {
      inhalt = '<p class="sub">Nichts ausgewählt.</p>';
    }
    return kopf + inhalt + fuss;
  }
  if (typeof document !== "undefined") {
    document.addEventListener("dblclick", function(ev) {
      if (!ev.target || !ev.target.closest) {
        return;
      }
      var karte = ev.target.closest('[data-dblklick="termin-neu"]');
      if (!karte) {
        return;
      }
      if (ev.target.closest('button, [role="button"], .termin-zeile, input, textarea, select, a')) {
        return;
      }
      ev.preventDefault();
      bearbeitenBlatt(null, naechsterFreierTag());
    });
  }
  function render(nachLaden) {
    var view = document.getElementById("view");
    if (!view) {
      return;
    }
    if (!Api.loggedIn()) {
      Social.renderOnboarding(true);
      return;
    }
    if (nachLaden !== true) {
      fehlerVergessen(cur.y, cur.m, false);
    }
    laden(cur.y, cur.m, zeichnen);
    var k = monatsSchluessel(cur.y, cur.m);
    var st = stand[k] || null;
    var eintraege = liste(cur.y, cur.m);
    var at = window.Aufgaben ? Aufgaben.tage(zeichnen) : null;
    var kopf = UI.head("Dein Kalender", "Kalender", '<button type="button" class="btn-ghost" data-action="termin-teilen">Teilen</button><button type="button" class="btn" data-action="termin-neu">Neuer Eintrag</button>');
    if (neu()) {
      view.innerHTML = kopf + fehlerZustand(st) + '<div class="kal-seite"><div class="kal-monat"><div class="steuer">' + monatsLeiste() + "</div>" + raster(eintraege, st, at) + "</div>" + naechstes(eintraege, st) + "</div>";
      return;
    }
    view.innerHTML = kopf + hinweis(st) + '<div class="steuer">' + monatsLeiste() + "</div>" + raster(eintraege, st, at) + naechstes(eintraege, st);
  }
  function fehlerZustand(st) {
    if (!istFehler(st)) {
      return "";
    }
    var alt = /Unbekannte Aktion/i.test(st);
    var titel = alt ? "Der Kalender ist noch nicht angeschlossen" : "Die Einträge sind gerade nicht erreichbar";
    var warum = alt ? "Tabelle und Aktionen sind gebaut, aber die Tür läuft noch auf dem alten Stand und kennt sie nicht." : "COMMONS hat die Einträge für diesen Monat nicht bekommen. Deine Einträge sind davon nicht betroffen.";
    var schritte = alt ? [ "Gib das Wort, dann wird die Wanderung ausgeführt und die Tür neu veröffentlicht.", "Danach hier auf „Noch einmal“ drücken." ] : [ "Prüfe, ob dein Gerät mit dem Internet verbunden ist.", "Drück auf „Noch einmal“.", "Geht es dann noch nicht, warte ein paar Minuten und versuch es wieder." ];
    return '<div class="n-zustand n-fehler kal-fehler" role="alert"><h2 class="n-zustand-titel">' + esc(titel) + '</h2><p class="n-zustand-warum">' + esc(warum) + '</p><ol class="n-zustand-schritte">' + schritte.map(function(s) {
      return "<li>" + esc(s) + "</li>";
    }).join("") + '</ol><button type="button" class="btn-ghost" data-action="termin-monat" data-wohin="0">Noch einmal</button><details class="n-zustand-details"><summary>Einzelheiten</summary>' + esc(st) + "</details></div>";
  }
  function hinweis(st) {
    if (!st || st === "da" || st === "laeuft") {
      return "";
    }
    if (/Unbekannte Aktion/i.test(st)) {
      return '<div class="notice warn"><b>Der Kalender ist noch nicht angeschlossen.</b> Die Tabelle und die vier Aktionen sind gebaut, aber die Tür läuft noch auf dem alten Stand. Sobald du das Wort gibst, wird die Wanderung ausgeführt und die Tür neu veröffentlicht. Danach steht hier dein Kalender.</div>';
    }
    if (neu()) {
      return '<div class="n-zustand n-warn kal-widget-fehler"><p class="n-zustand-titel"><b>Die Einträge sind gerade nicht erreichbar</b></p><p class="n-zustand-warum">COMMONS hat deine Einträge gerade nicht bekommen. Verloren ist nichts.</p><ol class="n-zustand-schritte"><li>Prüf, ob dein Gerät Internet hat (WLAN oder mobile Daten).</li><li>Tipp dann auf „Noch einmal“.</li></ol><button type="button" class="btn-ghost" data-action="termin-widget-nochmal">Noch einmal</button><details class="n-zustand-details"><summary>Einzelheiten</summary>' + esc(st) + "</details></div>";
    }
    return '<div class="notice warn">Die Einträge sind gerade nicht erreichbar (' + esc(st) + ").</div>";
  }
  function monatsLeiste() {
    return '<div class="monat-zeile"><div class="month-pill"><button type="button" data-action="termin-monat" data-wohin="-1" aria-label="Voriger Monat">&#8249;</button><span>' + esc(UI.MONTHS[cur.m]) + " " + cur.y + '</span><button type="button" data-action="termin-monat" data-wohin="1" aria-label="Nächster Monat">&#8250;</button></div><button type="button" class="btn-ghost btn-small" data-action="termin-heute">Heute</button></div>';
  }
  function tagName(tag, drin, ax, istHeute) {
    var fertig = drin.filter(function(x) {
      return x.erledigt;
    }).length;
    var s = tagLang(tag) + (istHeute ? ", heute" : "") + ". " + (drin.length ? anzahlWort(drin.length, "Eintrag", "Einträge") + (fertig ? ", davon " + fertig + " erledigt" : "") : "Keine Einträge");
    if (ax && ax.offen) {
      s += ". Aufgaben: " + ax.offen + " offen" + (ax.ueber ? ", davon " + ax.ueber + " überfällig" : "");
    } else if (ax && ax.erledigt) {
      s += ". Aufgaben erledigt";
    }
    return s;
  }
  function raster(eintraege, st, at) {
    var mitNeu = neu();
    var jeTag = {};
    for (var i = 0; i < eintraege.length; i++) {
      var t = eintraege[i];
      if (!jeTag[t.tag]) {
        jeTag[t.tag] = [];
      }
      jeTag[t.tag].push(t);
    }
    var tage = new Date(cur.y, cur.m + 1, 0).getDate();
    var vorlauf = (new Date(cur.y, cur.m, 1).getDay() + 6) % 7;
    var heuteTag = heute();
    var gibt = {
      offen: false,
      ueber: false,
      fertig: false
    };
    var zellen = "";
    var j;
    for (j = 0; j < vorlauf; j++) {
      zellen += '<div class="cal-cell cal-empty" aria-hidden="true"></div>';
    }
    for (j = 1; j <= tage; j++) {
      var tag = cur.y + "-" + p2(cur.m + 1) + "-" + p2(j);
      var drin = jeTag[tag] || [];
      var offen = drin.filter(function(x) {
        return !x.erledigt;
      });
      var klassen = [ "cal-cell", "tag-zelle" ];
      var istHeute = tag === heuteTag;
      if (istHeute) {
        klassen.push("cal-today");
      }
      if (drin.length) {
        klassen.push("hat-eintrag");
      }
      if (offen.length) {
        klassen.push("hat-offen");
      }
      var punkte = drin.slice(0, 3).map(function(x) {
        return '<span class="termin-punkt art-' + esc(x.art) + (x.erledigt ? " fertig" : "") + '"></span>';
      }).join("");
      var ax = at && at[tag];
      if (ax) {
        if (ax.offen) {
          gibt.offen = true;
          if (ax.ueber) {
            gibt.ueber = true;
          }
        } else if (ax.erledigt) {
          gibt.fertig = true;
        }
      }
      var titel = mitNeu ? drin.slice(0, 3).map(function(x) {
        return '<span class="kal-titel art-' + esc(x.art) + (x.erledigt ? " fertig" : "") + '">' + (x.zeit ? '<span class="kal-zeit">' + esc(String(x.zeit).slice(0, 5)) + "</span> " : "") + esc(x.titel) + "</span>";
      }).join("") : "";
      zellen += '<div class="' + klassen.join(" ") + aufgKlasse(at, tag) + '" data-action="termin-tag" data-tag="' + esc(tag) + '" role="button" tabindex="0" aria-label="' + esc(tagName(tag, drin, ax, istHeute)) + '"' + (istHeute ? ' aria-current="date"' : "") + (ax ? ' title="' + esc(aufgTitel(at, tag).replace(/^ · /, "")) + '"' : "") + '><span class="cal-num">' + j + "</span>" + (ax && ax.offen ? '<span class="aufg-zahl">' + ax.offen + "</span>" : ax ? '<span class="aufg-haken"></span>' : "") + (punkte ? '<span class="termin-punkte">' + punkte + "</span>" : "") + (drin.length > 3 ? '<span class="termin-mehr">+' + (drin.length - 3) + "</span>" : "") + titel + "</div>";
    }
    var laedtGerade = st === "laeuft" && !eintraege.length;
    var kopfZeile = '<div class="cal-head">' + UI.WEEKDAYS.map(function(w) {
      return "<span>" + w + "</span>";
    }).join("") + '</div><div class="cal-grid"' + (laedtGerade ? ' aria-busy="true"' : "") + ">" + zellen + "</div>";
    if (mitNeu) {
      return kopfZeile + (laedtGerade ? '<p class="kal-sr" role="status">Die Einträge werden geholt …</p>' : "") + '<div class="kal-legende"><span class="kal-leg"><span class="termin-punkt art-todo" aria-hidden="true"></span>Todo</span><span class="kal-leg"><span class="termin-punkt art-termin" aria-hidden="true"></span>Termin</span><span class="kal-leg"><span class="termin-punkt art-frist" aria-hidden="true"></span>Frist</span><span class="kal-leg"><span class="termin-punkt fertig" aria-hidden="true"></span>Erledigt</span>' + (gibt.offen ? '<span class="kal-leg"><span class="aufg-zahl" aria-hidden="true">2</span>Aufgaben offen</span>' : "") + (gibt.ueber ? '<span class="kal-leg aufg-ueber"><span class="aufg-zahl" aria-hidden="true">2</span>Aufgaben überfällig</span>' : "") + (gibt.fertig ? '<span class="kal-leg"><span class="aufg-haken" aria-hidden="true"></span>Aufgaben erledigt</span>' : "") + '</div><p class="sub kal-hilfe">Tag wählen: Einträge sehen oder neu anlegen.</p>';
    }
    var ladehinweis = laedtGerade ? '<p class="sub" style="margin:10px 0 0">Die Einträge werden geholt …</p>' : "";
    return kopfZeile + ladehinweis + '<p class="sub" style="margin-top:12px">Tag antippen, um Einträge zu sehen oder anzulegen.</p>';
  }
  function platzhalterListe() {
    var z = '<div class="row kal-skelett-zeile"><span class="kal-skelett kal-skelett-haken"></span><span class="kal-skelett-text"><span class="kal-skelett kal-skelett-titel"></span><span class="kal-skelett kal-skelett-zeit"></span></span></div>';
    return '<div class="card karte-liste kal-skelett-liste" aria-hidden="true"><div class="spalten-titel">Als Nächstes</div>' + z + z + z + "</div>";
  }
  function naechstes(eintraege, st) {
    if (st && st !== "da" && st !== "laeuft") {
      return "";
    }
    if (st === "laeuft" && !eintraege.length) {
      return neu() ? platzhalterListe() : "";
    }
    var mitNeu = neu();
    var h = heute();
    var offen = eintraege.filter(function(t) {
      return !t.erledigt && t.tag >= h;
    });
    var faellig = eintraege.filter(function(t) {
      return !t.erledigt && t.tag < h;
    });
    var zeilen = "";
    if (faellig.length) {
      zeilen += '<div class="spalten-titel' + (mitNeu ? " kal-ueber-titel" : "") + '">Überfällig</div>' + faellig.slice(0, 5).map(function(t) {
        return zeile(t, true);
      }).join("");
    }
    zeilen += '<div class="spalten-titel"' + (faellig.length && !mitNeu ? ' style="margin-top:14px"' : "") + ">Als Nächstes</div>";
    zeilen += offen.length ? offen.slice(0, 8).map(function(t) {
      return zeile(t, false);
    }).join("") : '<p class="sub">In diesem Monat steht nichts mehr offen.' + (mitNeu ? " Neues legst du mit „Neuer Eintrag“ an." : "") + "</p>";
    return '<div class="card karte-liste">' + zeilen + "</div>";
  }
  function zeile(t, ueberfaellig, ueberMarke) {
    var sch = esc(t.schluessel || t.id);
    return '<div class="row termin-zeile' + (ueberfaellig ? " ueberfaellig" : "") + '"><button type="button" class="hakenfeld" data-action="termin-haken" data-id="' + sch + '" aria-label="' + esc("Erledigt: " + (t.titel || "")) + '" aria-pressed="false"></button><div class="row-main" data-action="termin-bearbeiten" data-id="' + sch + '" role="button" tabindex="0"><div class="row-kopf"><span class="row-title one-line">' + esc(t.titel) + marken(t) + '</span><span class="row-time">' + esc(tagKurz(t.tag)) + (t.zeit ? " " + esc(String(t.zeit).slice(0, 5)) : "") + "</span></div>" + (ueberfaellig && ueberMarke && neu() ? '<div class="row-fuss"><span class="n-marke n-warn">Überfällig</span></div>' : "") + (t.von_wem ? '<div class="row-fuss"><span class="row-sub one-line">von ' + esc(t.von_wem) + "</span></div>" : "") + (t.notiz ? '<div class="row-fuss"><span class="row-sub one-line">' + esc(t.notiz) + "</span></div>" : "") + '</div><span class="art-marke art-' + esc(t.art) + '">' + esc(artName(t.art)) + "</span></div>";
  }
  function marken(t) {
    var m = "";
    if (t.wdh && t.wdh !== "nie") {
      m += ' <span class="tm-marke tm-wdh" role="img" aria-label="wiederholt sich" title="wiederholt sich">↻</span>';
    }
    if (t.sichtbar === "geteilt") {
      m += ' <span class="tm-marke tm-geteilt" role="img" aria-label="geteilt" title="geteilt">●</span>';
    }
    return m;
  }
  function artName(a) {
    for (var i = 0; i < ARTEN.length; i++) {
      if (ARTEN[i].schluessel === a) {
        return ARTEN[i].name;
      }
    }
    return a;
  }
  function tagBlatt(tag) {
    var y = Number(String(tag).slice(0, 4)), m = Number(String(tag).slice(5, 7)) - 1;
    var drin = liste(y, m).filter(function(t) {
      return t.tag === tag;
    });
    var schon = {};
    drin.forEach(function(t) {
      schon[String(t.schluessel || t.id)] = true;
    });
    (widgetListe || []).forEach(function(t) {
      if (t.tag === tag && !schon[String(t.schluessel || t.id)]) {
        drin.push(t);
      }
    });
    var mitNeu = neu();
    var inhalt = drin.length ? drin.map(function(t) {
      return '<div class="row termin-zeile' + (t.erledigt ? " erledigt" : "") + '"><button type="button" class="hakenfeld' + (t.erledigt ? " an" : "") + '" data-action="termin-haken" data-id="' + esc(t.schluessel || t.id) + '" aria-label="' + esc("Erledigt: " + (t.titel || "")) + '" aria-pressed="' + (t.erledigt ? "true" : "false") + '"></button><div class="row-main" data-action="termin-bearbeiten" data-id="' + esc(t.schluessel || t.id) + '" role="button" tabindex="0"><div class="row-kopf"><span class="row-title one-line">' + esc(t.titel) + "</span>" + (t.zeit ? '<span class="row-time">' + esc(String(t.zeit).slice(0, 5)) + "</span>" : "") + "</div>" + (t.notiz ? '<div class="row-fuss"><span class="row-sub one-line">' + esc(t.notiz) + "</span></div>" : "") + '</div><span class="art-marke art-' + esc(t.art) + '">' + esc(artName(t.art)) + "</span></div>";
    }).join("") : "";
    var aufg = window.Aufgaben ? Aufgaben.tagZeilen(tag) : "";
    if (!inhalt && !aufg) {
      inhalt = '<p class="sub">An diesem Tag steht noch nichts.</p>';
    }
    var neuKnopf = '<button type="button" class="btn" data-action="termin-neu" data-tag="' + esc(tag) + '">Neuer Eintrag</button>';
    var zuKnopf = '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>';
    UI.openSheet('<div class="sheet-title">' + esc(mitNeu ? tagLang(tag) : tagLesbar(tag)) + '</div><div class="blatt-liste">' + inhalt + aufg + '</div><div class="btn-row">' + (mitNeu ? zuKnopf + neuKnopf : neuKnopf + zuKnopf) + "</div>");
  }
  function bearbeitenBlatt(t, tagVorgabe) {
    var ist = t || null;
    var tag = ist ? ist.tag : tagVorgabe || heute();
    var zeit = ist && ist.zeit ? String(ist.zeit).slice(0, 5) : "";
    var art = ist ? ist.art : "todo";
    var wdh = ist && ist.wdh ? ist.wdh : "nie";
    var wdhBis = ist && ist.wdh_bis ? String(ist.wdh_bis).slice(0, 10) : "";
    var sichtbar = ist && ist.sichtbar ? ist.sichtbar : "privat";
    var mitNeu = neu();
    var aktiveTeiler = (teilenListe || []).filter(function(x) {
      return x.stand === "aktiv";
    });
    function feldFehler(id) {
      return mitNeu ? '<p class="n-feld-fehler" id="' + id + '-fehler"></p>' : "";
    }
    var beschrieben = function(id) {
      return mitNeu ? ' aria-describedby="' + id + '-fehler"' : "";
    };
    var speichernKnopf = '<button type="button" class="btn" data-action="termin-speichern">Speichern</button>';
    var abbrechenKnopf = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
    var loeschKnoepfe = ist ? ist.wdh && ist.wdh !== "nie" ? '<button type="button" class="btn-ghost btn-danger" data-action="termin-loeschen" data-id="' + esc(ist.schluessel || ist.id) + '" data-nur="1">Nur diesen Tag absagen</button><button type="button" class="btn-ghost btn-danger" data-action="termin-loeschen" data-id="' + esc(ist.schluessel || ist.id) + '">Ganze Reihe löschen</button>' : '<button type="button" class="btn-ghost btn-danger" data-action="termin-loeschen" data-id="' + esc(ist.schluessel || ist.id) + '">Löschen</button>' : "";
    var fuss = mitNeu ? (loeschKnoepfe ? '<div class="btn-row kal-loeschen">' + loeschKnoepfe + "</div>" : "") + '<p class="sub err-text" id="tm-fehler" role="status" aria-live="polite"></p><div class="btn-row">' + abbrechenKnopf + speichernKnopf + "</div>" : '<div class="btn-row">' + speichernKnopf + loeschKnoepfe + abbrechenKnopf + '</div><p class="sub err-text" id="tm-fehler" style="margin-top:10px"></p>';
    UI.openSheet('<div class="sheet-title">' + (ist ? "Eintrag ändern" : "Neuer Eintrag") + '</div><label class="fld" for="tm-titel">Was steht an</label><input type="text" id="tm-titel" autocomplete="off" maxlength="200" placeholder="z. B. Rechnung schreiben" value="' + esc(ist ? ist.titel : "") + '"' + beschrieben("tm-titel") + ">" + feldFehler("tm-titel") + '<div class="feld-paar"><label class="fld-block"><span class="fld">Tag</span><input type="date" id="tm-tag" value="' + esc(tag) + '"' + beschrieben("tm-tag") + '></label><label class="fld-block"><span class="fld">Uhrzeit</span><input type="time" id="tm-zeit" value="' + esc(zeit) + '"></label></div>' + feldFehler("tm-tag") + '<label class="fld" for="tm-art">Art</label><select id="tm-art">' + ARTEN.map(function(a) {
      return '<option value="' + esc(a.schluessel) + '"' + (a.schluessel === art ? " selected" : "") + ">" + esc(a.name) + "</option>";
    }).join("") + '</select><label class="fld" for="tm-wdh">Wiederholung</label><select id="tm-wdh">' + WDH.map(function(w) {
      return '<option value="' + esc(w.schluessel) + '"' + (w.schluessel === wdh ? " selected" : "") + ">" + esc(w.name) + "</option>";
    }).join("") + '</select><div id="tm-wdh-ende" class="' + (wdh === "nie" ? "hidden" : "") + '">' + (mitNeu ? '<label class="fld" for="tm-wdh-bis">Wiederholt sich bis</label><input type="date" id="tm-wdh-bis" value="' + esc(wdhBis) + '" aria-describedby="tm-wdh-bis-hilfe"><p class="n-feld-hilfe" id="tm-wdh-bis-hilfe">Leer heißt: ohne Ende.</p>' : '<label class="fld" for="tm-wdh-bis">Wiederholt sich bis (leer heißt: ohne Ende)</label><input type="date" id="tm-wdh-bis" value="' + esc(wdhBis) + '">') + '</div><label class="fld" for="tm-sichtbar">Wer sieht das</label><select id="tm-sichtbar"><option value="privat"' + (sichtbar === "privat" ? " selected" : "") + '>Nur ich</option><option value="geteilt"' + (sichtbar === "geteilt" ? " selected" : "") + ">Alle, mit denen ich teile</option></select>" + (!ist && aktiveTeiler.length ? '<label class="fld" for="tm-fuer">In wessen Kalender</label><select id="tm-fuer"' + (mitNeu ? ' aria-describedby="tm-fuer-hilfe"' : "") + '><option value="">In meinen</option>' + aktiveTeiler.map(function(x) {
      return '<option value="' + esc(x.mit) + '">' + esc(x.name) + "</option>";
    }).join("") + "</select>" + (mitNeu ? '<p class="n-feld-hilfe" id="tm-fuer-hilfe">Legst du ihn bei jemand anderem ab, bekommt die Person eine Nachricht davon und kann ihn dann auch selbst ändern oder löschen.</p>' : '<p class="sub">Legst du ihn bei jemand anderem ab, bekommt er eine Nachricht davon. Er kann ihn dann auch selbst ändern oder löschen.</p>') : "") + '<label class="fld" for="tm-notiz">Notiz</label><textarea id="tm-notiz" rows="3" maxlength="2000">' + esc(ist && ist.notiz ? ist.notiz : "") + "</textarea>" + (ist ? '<input type="hidden" id="tm-id" value="' + esc(ist.id) + '">' : "") + fuss);
    var feld = document.getElementById("tm-titel");
    if (feld) {
      feld.focus();
    }
    var wSel = document.getElementById("tm-wdh");
    if (wSel) {
      wSel.addEventListener("change", function() {
        var kasten = document.getElementById("tm-wdh-ende");
        if (kasten) {
          kasten.classList.toggle("hidden", wSel.value === "nie");
        }
      });
    }
  }
  var WDH = [ {
    schluessel: "nie",
    name: "Einmalig"
  }, {
    schluessel: "taeglich",
    name: "Jeden Tag"
  }, {
    schluessel: "woechentlich",
    name: "Jede Woche"
  }, {
    schluessel: "zweiwoechentlich",
    name: "Alle zwei Wochen"
  }, {
    schluessel: "monatlich",
    name: "Jeden Monat"
  }, {
    schluessel: "jaehrlich",
    name: "Jedes Jahr"
  } ];
  var teilenListe = null;
  function fehlerZeigen(text, feldId, zustand) {
    var el = document.getElementById("tm-fehler");
    if (neu()) {
      var amFeld = false;
      [ "tm-titel", "tm-tag" ].forEach(function(id) {
        var f = document.getElementById(id), p = document.getElementById(id + "-fehler");
        var hier = !!p && feldId === id;
        if (hier) {
          amFeld = true;
        }
        if (f) {
          if (hier) {
            f.setAttribute("aria-invalid", "true");
          } else {
            f.removeAttribute("aria-invalid");
          }
        }
        if (p) {
          p.textContent = hier ? text || "" : "";
        }
      });
      if (el) {
        el.textContent = amFeld ? "" : text || "";
        if (zustand && !amFeld) {
          el.setAttribute("data-zustand", zustand);
        } else {
          el.removeAttribute("data-zustand");
        }
        if (text && !amFeld && !zustand && el.scrollIntoView) {
          try {
            el.scrollIntoView({
              block: "nearest"
            });
          } catch (e) {}
        }
      }
      if (amFeld) {
        var ff = document.getElementById(feldId);
        try {
          if (ff) {
            ff.focus();
          }
        } catch (e) {}
      }
      return;
    }
    if (el) {
      el.textContent = text || "";
    }
  }
  function speichern() {
    var titel = (document.getElementById("tm-titel") || {}).value || "";
    var tag = (document.getElementById("tm-tag") || {}).value || "";
    var zeit = (document.getElementById("tm-zeit") || {}).value || "";
    var art = (document.getElementById("tm-art") || {}).value || "todo";
    var notiz = (document.getElementById("tm-notiz") || {}).value || "";
    var idFeld = document.getElementById("tm-id");
    var knopf = document.querySelector('#sheet-root [data-action="termin-speichern"]');
    if (knopf && knopf.getAttribute("aria-busy") === "true") {
      return;
    }
    if (!titel.trim()) {
      fehlerZeigen("Bitte schreib hin, worum es geht.", "tm-titel");
      return;
    }
    if (!tag) {
      fehlerZeigen("Bitte einen Tag wählen.", "tm-tag");
      return;
    }
    fehlerZeigen("Wird gespeichert …", null, "laeuft");
    if (knopf) {
      knopf.setAttribute("aria-busy", "true");
    }
    var anfrage = {
      tag: tag,
      zeit: zeit,
      titel: titel.trim(),
      notiz: notiz.trim(),
      art: art
    };
    var wSel2 = document.getElementById("tm-wdh");
    anfrage.wdh = wSel2 ? wSel2.value : "nie";
    if (anfrage.wdh !== "nie") {
      var bisFeld = document.getElementById("tm-wdh-bis");
      if (bisFeld && bisFeld.value) {
        anfrage.wdh_bis = bisFeld.value;
      }
    }
    var sSel = document.getElementById("tm-sichtbar");
    anfrage.sichtbar = sSel ? sSel.value : "privat";
    var fSel = document.getElementById("tm-fuer");
    if (fSel && fSel.value) {
      anfrage.fuer = fSel.value;
    }
    if (idFeld && idFeld.value) {
      anfrage.id = idFeld.value;
    }
    Api.call("termin_save", anfrage).then(function(j) {
      UI.closeSheet();
      var d = j.termin ? j.termin.tag : tag;
      springen(d);
      UI.toast("Gespeichert.");
    }).catch(function(e) {
      if (knopf && knopf.isConnected) {
        knopf.removeAttribute("aria-busy");
      }
      fehlerZeigen(e.message);
    });
  }
  function springen(tag) {
    var y = parseInt(tag.slice(0, 4), 10);
    var m = parseInt(tag.slice(5, 7), 10) - 1;
    if (y === cur.y && m === cur.m) {
      neuLaden();
      return;
    }
    if ((location.hash || "").indexOf("kalender") < 0) {
      neuLaden();
      return;
    }
    cur.y = y;
    cur.m = m;
    vergessen(y, m);
    render();
  }
  function schluesselTeilen(sch) {
    var t = String(sch || "");
    var i = t.indexOf("@");
    return i < 0 ? {
      id: t,
      tag: ""
    } : {
      id: t.slice(0, i),
      tag: t.slice(i + 1)
    };
  }
  function findeTermin(sch) {
    var toepfe = [ liste(cur.y, cur.m) ];
    Object.keys(geladen).forEach(function(k2) {
      toepfe.push(geladen[k2] || []);
    });
    toepfe.push(widgetListe || []);
    for (var k = 0; k < toepfe.length; k++) {
      for (var i = 0; i < toepfe[k].length; i++) {
        var e = toepfe[k][i];
        if (e.schluessel === sch || e.id === sch) {
          return e;
        }
      }
    }
    return null;
  }
  function haken(sch) {
    var t = findeTermin(sch);
    if (!t) {
      return;
    }
    var teil = schluesselTeilen(sch);
    var anfrage = {
      id: teil.id,
      erledigt: !t.erledigt
    };
    if (teil.tag) {
      anfrage.tag = teil.tag;
    }
    Api.call("termin_erledigt", anfrage).then(function() {
      if (UI.sheetOpen()) {
        UI.closeSheet();
      }
      neuLaden();
    }).catch(function(e) {
      UI.toast(e.message);
    });
  }
  function loeschen(sch, nurDiesen) {
    var teil = schluesselTeilen(sch);
    var anfrage = {
      id: teil.id
    };
    if (nurDiesen && teil.tag) {
      anfrage.tag = teil.tag;
    }
    Api.call("termin_delete", anfrage).then(function() {
      UI.closeSheet();
      neuLaden();
      UI.toast(nurDiesen ? "Dieser Tag ist abgesagt." : "Gelöscht.");
    }).catch(function(e) {
      fehlerZeigen(e.message);
    });
  }
  function teilenMeldung(text, zustand) {
    var el = document.getElementById("tl-meldung");
    if (el) {
      el.textContent = text || "";
      if (neu()) {
        if (text && zustand) {
          el.setAttribute("data-zustand", zustand);
        } else {
          el.removeAttribute("data-zustand");
        }
      }
    }
    if (neu()) {
      var feld = document.getElementById("tl-adresse");
      if (feld) {
        if (text && zustand === "fehler" && feld.value.trim() === "") {
          feld.setAttribute("aria-invalid", "true");
        } else {
          feld.removeAttribute("aria-invalid");
        }
      }
    }
  }
  function teilenLaden(neuZeichnen) {
    return Api.call("kalender_teilen_liste").then(function(j) {
      teilenListe = j.teilen || [];
      try {
        if (typeof UI !== "undefined" && UI.kontakteMerken) {
          UI.kontakteMerken("kalender", teilenListe);
        }
      } catch (e) {}
      if (neuZeichnen && document.getElementById("tl-liste")) {
        teilenBlattFuellen();
      }
      return teilenListe;
    }).catch(function() {
      teilenListe = teilenListe || [];
      return teilenListe;
    });
  }
  function teilenBlattFuellen() {
    var box = document.getElementById("tl-liste");
    if (!box) {
      return;
    }
    var mitNeu = neu();
    var l = teilenListe || [];
    if (!l.length) {
      box.innerHTML = '<p class="sub">Du teilst deinen Kalender noch mit niemandem.</p>';
      return;
    }
    box.innerHTML = l.map(function(x) {
      var rechts;
      if (x.stand === "aktiv") {
        rechts = '<button type="button" class="mini-btn' + (mitNeu ? " btn-danger" : "") + '" data-action="teilen-beenden" data-id="' + esc(x.mit) + '" data-name="' + esc(x.name) + '">Beenden</button>';
      } else if (x.ich_habe_gefragt) {
        rechts = '<span class="pill pill-warte">' + (mitNeu ? "Wartet auf Zustimmung" : "wartet auf ihn") + "</span>";
      } else {
        rechts = '<button type="button" class="mini-btn" data-action="teilen-ja" data-id="' + esc(x.mit) + '">Zustimmen</button><button type="button" class="mini-btn" data-action="teilen-nein" data-id="' + esc(x.mit) + '">Nein</button>';
      }
      return '<div class="tl-zeile">' + UI.avatar(x.name, "#2dd4bf", {
        id: x.mit,
        bild_stand: x.bild_stand
      }) + '<span class="tl-text"><span class="tl-name">' + esc(x.name) + '</span><span class="tl-sub">' + esc(x.address) + '</span></span><span class="tl-rechts">' + rechts + "</span></div>";
    }).join("");
  }
  function teilenBlatt() {
    var kopf = '<div class="sheet-title">Kalender teilen</div><p class="sub">Wer deinen Kalender teilt, sieht deine <b>geteilten</b> Einträge, nicht die privaten. Und ihr könnt euch gegenseitig Termine eintragen.</p><label class="fld" for="tl-adresse">Mit wem</label>';
    var feld = UI.adressEndung('<input type="text" id="tl-adresse" data-adressfeld autocomplete="off" spellcheck="false" placeholder="' + esc(UI.adressPlatzhalter("name@" + Api.mailDomain)) + '"' + (neu() ? ' aria-describedby="tl-meldung"' : "") + ">");
    var anfragen = '<button type="button" class="btn" data-action="teilen-anfragen">Anfragen</button>';
    var zu = '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>';
    var liste2 = '<h4 class="erl-titel">Wer teilt schon mit dir</h4><div id="tl-liste"><p class="sub">Wird geladen …</p></div>';
    if (neu()) {
      UI.openSheet(kopf + '<div class="kal-anfrage" data-adress-anker>' + feld + anfragen + "</div>" + UI.adressHilfe("tl-adresse") + '<p class="sub" id="tl-meldung" role="status" aria-live="polite"></p>' + liste2 + '<div class="btn-row">' + zu + "</div>");
    } else {
      UI.openSheet(kopf + feld + '<div class="btn-row">' + anfragen + zu + '</div><p class="sub" id="tl-meldung" style="min-height:18px;color:var(--amber)"></p>' + liste2);
    }
    teilenLaden(true);
  }
  function action(a, el) {
    if (a === "termin-widget-nochmal") {
      widgetVergessen();
      return "neu";
    }
    if (a === "termin-monat") {
      var wohin = parseInt(el.getAttribute("data-wohin"), 10) || 0;
      var d = new Date(cur.y, cur.m + wohin, 1);
      cur.y = d.getFullYear();
      cur.m = d.getMonth();
      fehlerVergessen(cur.y, cur.m, true);
      render();
      return true;
    }
    if (a === "termin-heute") {
      var n = new Date;
      cur.y = n.getFullYear();
      cur.m = n.getMonth();
      fehlerVergessen(cur.y, cur.m, true);
      render();
      return true;
    }
    if (a === "termin-tag") {
      tagBlatt(el.getAttribute("data-tag"));
      return true;
    }
    if (a === "termin-neu") {
      bearbeitenBlatt(null, el.getAttribute("data-tag"));
      return true;
    }
    if (a === "termin-neu-frei") {
      bearbeitenBlatt(null, naechsterFreierTag());
      return true;
    }
    if (a === "termin-neu-tag") {
      var tg = el ? el.getAttribute("data-tag") : null;
      if (tg) {
        tagBlatt(tg);
      }
      return true;
    }
    if (a === "widget-sicht") {
      setSicht(el.getAttribute("data-wert"));
      return "neu";
    }
    if (a === "termin-bearbeiten") {
      var gefunden = findeTermin(el.getAttribute("data-id"));
      if (gefunden) {
        bearbeitenBlatt(gefunden, null);
      }
      return true;
    }
    if (a === "termin-speichern") {
      speichern();
      return true;
    }
    if (a === "termin-haken") {
      haken(el.getAttribute("data-id"));
      return true;
    }
    if (a === "termin-loeschen") {
      loeschen(el.getAttribute("data-id"), el.getAttribute("data-nur") === "1");
      return true;
    }
    if (a === "termin-teilen") {
      teilenBlatt();
      return true;
    }
    if (a === "teilen-anfragen") {
      var feldT = document.getElementById("tl-adresse");
      var adr = feldT ? (feldT.value || "").trim() : "";
      if (!adr) {
        teilenMeldung("Gib die Adresse ein, mit der du teilen willst.", "fehler");
        return true;
      }
      teilenMeldung("Wird gesucht …", "laeuft");
      Api.call("find_user", {
        q: adr
      }).then(function(j) {
        var u = j.users && j.users[0] || j.user;
        if (!u) {
          throw new Error("Diese Adresse gibt es nicht.");
        }
        return Api.call("kalender_teilen_anfragen", {
          user_id: u.id
        });
      }).then(function(r) {
        teilenMeldung(r.stand === "aktiv" ? "Ihr teilt jetzt euren Kalender." : "Anfrage geschickt. Sie gilt, sobald er zustimmt.", "ok");
        teilenLaden(true);
      }).catch(function(e) {
        teilenMeldung(e.message, "fehler");
      });
      return true;
    }
    if (a === "teilen-ja" || a === "teilen-nein") {
      Api.call("kalender_teilen_antworten", {
        user_id: el.getAttribute("data-id"),
        ja: a === "teilen-ja"
      }).then(function() {
        teilenLaden(true);
        neuLaden();
      }).catch(function(e) {
        teilenMeldung(e.message, "fehler");
      });
      return true;
    }
    if (a === "teilen-beenden") {
      var mitId = el.getAttribute("data-id");
      var mitName = el.getAttribute("data-name") || "";
      return UI.frageDann({
        titel: "Teilen mit " + mitName + " beenden?",
        satz: "Ihr seht danach die geteilten Termine des anderen nicht mehr. Was ihr euch gegenseitig eingetragen habt, bleibt stehen.",
        ja: "Teilen beenden",
        nein: "Abbrechen",
        gefahr: true
      }, function() {
        Api.call("kalender_teilen_beenden", {
          user_id: mitId
        }).then(function() {
          teilenLaden(true);
          neuLaden();
        }).catch(function(e) {
          teilenMeldung(e.message, "fehler");
        });
      });
    }
    return false;
  }
  function leeren() {
    geladen = {};
    stand = {};
    laeuft = {};
    fehlerAm = {};
    widgetListe = null;
    widgetStand = null;
    widgetLaeuft = false;
    teilenListe = null;
  }
  function zaehlen() {
    if (widgetListe === null) {
      return null;
    }
    var h = heute();
    var w = new Date(h + "T00:00:00");
    w.setDate(w.getDate() + 7);
    var bis = w.getFullYear() + "-" + p2(w.getMonth() + 1) + "-" + p2(w.getDate());
    return {
      heute: widgetListe.filter(function(t) {
        return t.tag <= h;
      }).length,
      woche: widgetListe.filter(function(t) {
        return t.tag > h && t.tag <= bis;
      }).length
    };
  }
  return {
    render: render,
    widget: widget,
    action: action,
    sicht: sicht,
    zaehlen: zaehlen,
    leeren: leeren
  };
}();
