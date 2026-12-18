"use strict";

var Live = function() {
  var kataloge = {};
  var katFehler = {};
  var antworten = {};
  var stand = {};
  var laeuft = {};
  var fehler = {};
  var zuletztDa = {};
  var letzter = {};
  var wecker = {};
  var WARTEN = 2e4;
  var KURZ = 4e3;
  var schonKurz = {};
  var frist = {};
  function aussetzer(txt) {
    return txt === "nicht-erreichbar" || txt === "Keine Verbindung zum Server." || /^antwort-50[234]$/.test(String(txt || "")) || /^Serverfehler \(HTTP 50[234]\)$/.test(String(txt || ""));
  }
  function warteNoch(k) {
    return Date.now() - (letzter[k] || 0) < (frist[k] || WARTEN);
  }
  function geklappt(k) {
    delete schonKurz[k];
    delete frist[k];
  }
  function weckerStellen(k, fertig, txt) {
    var ms = WARTEN;
    if (aussetzer(txt) && !schonKurz[k]) {
      ms = KURZ;
      schonKurz[k] = true;
    }
    frist[k] = ms;
    if (wecker[k] || !fertig) {
      return;
    }
    wecker[k] = setTimeout(function() {
      delete wecker[k];
      fertig();
    }, ms + 400);
  }
  function weckerLoeschen(k) {
    if (wecker[k]) {
      clearTimeout(wecker[k]);
      delete wecker[k];
    }
  }
  var generation = {};
  var epoche = 0;
  function gen(programm) {
    return epoche + "." + (generation[programm] || 0);
  }
  function stempel(programm) {
    return [ gen(programm), modus(programm) || "", JSON.stringify(filter[programm] || {}), vorwahl(programm) ].join("|");
  }
  var modi = {};
  var filter = {};
  function p2(n) {
    return String(n).padStart(2, "0");
  }
  function monat(y, m) {
    return {
      von: y + "-" + p2(m + 1) + "-01",
      bis: y + "-" + p2(m + 1) + "-" + p2(new Date(y, m + 1, 0).getDate())
    };
  }
  function vorwahl(programm) {
    var k = kataloge[programm];
    if (!k || k === "fehlt") {
      return "";
    }
    return (k.filter || []).map(function(f) {
      var v = (f.werte || []).filter(function(w) {
        return w.standard;
      })[0];
      return (f.schluessel || "") + "=" + (v ? v.wert : "");
    }).join(",");
  }
  function kennung(programm, aktion, o) {
    return [ programm, aktion, o.schluessel || "", o.von || "", o.bis || "", modus(programm) || "", JSON.stringify(filter[programm] || {}), vorwahl(programm), o.seite || 0 ].join("|");
  }
  function logoMerken(programm, kat) {
    try {
      if (window.UI && UI.progLogoMerken) {
        UI.progLogoMerken(programm, kat ? kat.logo : null, kat ? kat.logo_bild : null);
      }
    } catch (e) {}
  }
  var KONTO_MODUS = /konto|einzahl|auszahl|deposit|withdraw/i;
  function ohneKontostand(kat) {
    if (!kat || !Array.isArray(kat.modi)) {
      return kat;
    }
    var weg = {};
    kat.modi.forEach(function(m) {
      if (m && KONTO_MODUS.test(String(m.schluessel) + " " + String(m.name))) {
        weg[m.schluessel] = true;
      }
    });
    if (!Object.keys(weg).length) {
      return kat;
    }
    var neu = Object.assign({}, kat);
    neu.modi = kat.modi.filter(function(m) {
      return m && !weg[m.schluessel];
    });
    [ "kennzahlen", "reihen", "listen", "filter" ].forEach(function(f) {
      if (Array.isArray(kat[f])) {
        neu[f] = kat[f].filter(function(x) {
          return !(x && x.modus && weg[x.modus]);
        });
      }
    });
    return neu;
  }
  function katalog(programm) {
    var k = kataloge[programm];
    return k && k !== "fehlt" ? k : null;
  }
  function katalogFehler(programm) {
    return katFehler[programm] || null;
  }
  function katalogStand(programm) {
    if (!kataloge[programm]) {
      return null;
    }
    return kataloge[programm] === "fehlt" ? "fehlt" : "da";
  }
  function katalogAuffrischen(programm, fertig) {
    if (!programm || !Api.loggedIn()) {
      return Promise.resolve(null);
    }
    var vorher = vorwahl(programm);
    return Api.call("programm_daten", {
      program: programm,
      aktion: "katalog"
    }).then(function(j) {
      if (j.fehler || !j.katalog) {
        katFehler[programm] = j.fehler || "ohne-katalog";
        return katalog(programm);
      }
      kataloge[programm] = j.katalog;
      delete katFehler[programm];
      logoMerken(programm, j.katalog);
      if (vorwahl(programm) !== vorher) {
        vergessen(programm);
        if (fertig) {
          fertig();
        }
      }
      return katalog(programm);
    }).catch(function() {
      katFehler[programm] = "nicht-erreichbar";
      return katalog(programm);
    });
  }
  function vergessen(programm) {
    var vorsilbe = programm + "|";
    [ antworten, stand, fehler, letzter, laeuft, alt, fragen, benutzt ].forEach(function(topf) {
      Object.keys(topf).forEach(function(k) {
        if (k.indexOf(vorsilbe) === 0) {
          delete topf[k];
        }
      });
    });
    generation[programm] = (generation[programm] || 0) + 1;
  }
  function katalogLaden(programm, fertig) {
    if (!programm || !Api.loggedIn()) {
      return Promise.resolve(null);
    }
    if (kataloge[programm] && kataloge[programm] !== "fehlt") {
      return Promise.resolve(katalog(programm));
    }
    var k = "kat|" + programm;
    if (laeuft[k]) {
      return laeuft[k];
    }
    if (kataloge[programm] === "fehlt" && warteNoch(k)) {
      return Promise.resolve(null);
    }
    letzter[k] = Date.now();
    var meineEpoche = epoche;
    var auftrag = Api.call("programm_daten", {
      program: programm,
      aktion: "katalog"
    }).then(function(j) {
      if (laeuft[k] === auftrag) {
        delete laeuft[k];
      }
      if (meineEpoche !== epoche) {
        return katalog(programm);
      }
      if (j.fehler || !j.katalog) {
        kataloge[programm] = "fehlt";
        stand[k] = j.fehler || "ohne-katalog";
        katFehler[programm] = j.fehler || "ohne-katalog";
        weckerStellen(k, fertig, j.fehler);
      } else {
        weckerLoeschen(k);
        geklappt(k);
        j.katalog = ohneKontostand(j.katalog);
        kataloge[programm] = j.katalog;
        delete katFehler[programm];
        logoMerken(programm, j.katalog);
        if (modi[programm] && !(j.katalog.modi || []).some(function(x) {
          return x.schluessel === modi[programm];
        })) {
          delete modi[programm];
        }
        if (!modi[programm]) {
          var m = (j.katalog.modi || []).filter(function(x) {
            return x.standard;
          })[0] || (j.katalog.modi || [])[0];
          if (m) {
            modi[programm] = m.schluessel;
          }
        }
      }
      if (fertig) {
        fertig();
      }
      return katalog(programm);
    }).catch(function() {
      if (laeuft[k] === auftrag) {
        delete laeuft[k];
      }
      if (meineEpoche !== epoche) {
        return katalog(programm);
      }
      kataloge[programm] = "fehlt";
      stand["kat|" + programm] = "nicht-erreichbar";
      katFehler[programm] = "nicht-erreichbar";
      weckerStellen("kat|" + programm, fertig, "nicht-erreichbar");
      if (fertig) {
        fertig();
      }
      return null;
    });
    laeuft[k] = auftrag;
    return auftrag;
  }
  function hole(programm, aktion, o, fertig) {
    o = o || {};
    var k = kennung(programm, aktion, o);
    fragen[k] = {
      programm: programm,
      aktion: aktion,
      o: o,
      fertig: fertig
    };
    benutzt[k] = seite;
    if (antworten[k]) {
      if (alt[k] && !laeuft[k] && Api.loggedIn()) {
        anfragen(k, true);
      }
      return antworten[k];
    }
    if (laeuft[k] || !Api.loggedIn()) {
      return null;
    }
    if (fehler[k] && warteNoch(k)) {
      return null;
    }
    anfragen(k, false);
    return null;
  }
  function anfragen(k, leise) {
    var frage = fragen[k];
    var programm = frage.programm, aktion = frage.aktion, o = frage.o, fertig = frage.fertig;
    var anfrage = {
      program: programm,
      aktion: aktion
    };
    if (o.von) {
      anfrage.von = o.von;
      anfrage.bis = o.bis;
    }
    if (o.schluessel) {
      anfrage.schluessel = o.schluessel;
    }
    if (o.seite) {
      anfrage.seite = o.seite;
    }
    if (modus(programm)) {
      anfrage.modus = modus(programm);
    }
    var f = filter[programm];
    if (f && Object.keys(f).length) {
      anfrage.filter = f;
    }
    if (!leise) {
      stand[k] = "laeuft";
    }
    letzter[k] = Date.now();
    var meine = gen(programm);
    var auftrag = Api.call("programm_daten", anfrage).then(function(j) {
      if (laeuft[k] === auftrag) {
        delete laeuft[k];
      }
      if (meine !== gen(programm)) {
        return {
          verworfen: true
        };
      }
      if (leise) {
        delete alt[k];
        if (j.fehler) {
          return {
            fehler: j.fehler
          };
        }
        if (!antworten[k]) {
          return {
            verworfen: true
          };
        }
        zuletztDa[programm] = Date.now();
        var anders = JSON.stringify(j) !== JSON.stringify(antworten[k]);
        if (!anders) {
          return {
            ok: true
          };
        }
        antworten[k] = j;
        if (fertig) {
          fertig();
        }
        return {
          ok: true
        };
      }
      if (j.fehler) {
        stand[k] = j.fehler;
        fehler[k] = j.fehler;
        weckerStellen(k, fertig, j.fehler);
      } else {
        antworten[k] = j;
        stand[k] = "da";
        delete fehler[k];
        weckerLoeschen(k);
        geklappt(k);
        zuletztDa[programm] = Date.now();
      }
      if (fertig) {
        fertig();
      }
      return j.fehler ? {
        fehler: j.fehler
      } : {
        ok: true
      };
    }).catch(function(e) {
      if (laeuft[k] === auftrag) {
        delete laeuft[k];
      }
      if (meine !== gen(programm)) {
        return {
          verworfen: true
        };
      }
      var txt = e && e.message ? e.message : "nicht-erreichbar";
      if (leise) {
        delete alt[k];
        return {
          fehler: txt
        };
      }
      stand[k] = txt;
      fehler[k] = txt;
      weckerStellen(k, fertig, txt);
      if (fertig) {
        fertig();
      }
      return {
        fehler: txt
      };
    });
    laeuft[k] = auftrag;
  }
  function frischHolen(programm, aktion, o) {
    o = o || {};
    if (!Api.loggedIn()) {
      return Promise.reject(new Error("Nicht angemeldet."));
    }
    var k = kennung(programm, aktion, o);
    if (!fragen[k]) {
      fragen[k] = {
        programm: programm,
        aktion: aktion,
        o: o,
        fertig: null
      };
    }
    if (!laeuft[k]) {
      anfragen(k, !!antworten[k]);
    }
    return laeuft[k].then(function(r) {
      if (r && r.fehler) {
        throw new Error(r.fehler);
      }
      if (!antworten[k]) {
        throw new Error("Neu eingelesen. Bitte noch einmal nachrechnen.");
      }
      return antworten[k];
    });
  }
  var alt = {};
  var fragen = {};
  var benutzt = {};
  var seite = 1;
  var JE_TAKT = 30;
  function neueSeite() {
    seite++;
  }
  function veralten() {
    if (!Api.loggedIn()) {
      return 0;
    }
    var n = 0;
    Object.keys(antworten).forEach(function(k) {
      alt[k] = true;
      if (n < JE_TAKT && !laeuft[k] && fragen[k] && benutzt[k] === seite) {
        anfragen(k, true);
        n++;
      }
    });
    return n;
  }
  function standVon(programm, aktion, o) {
    var k = kennung(programm, aktion, o || {});
    if (antworten[k]) {
      return "da";
    }
    if (fehler[k]) {
      return fehler[k];
    }
    return stand[k] || null;
  }
  var kopplungen = {};
  var kopplungenVorher = {};
  function kopplung(programm) {
    return kopplungen[programm] || null;
  }
  function kopplungPruefen(programm, fertig) {
    if (!programm || !Api.loggedIn()) {
      return Promise.resolve(null);
    }
    var k = "kopp|" + programm;
    if (laeuft[k]) {
      return laeuft[k];
    }
    var war = kopplungen[programm] || kopplungenVorher[programm] || null;
    kopplungen[programm] = {
      stand: "laeuft"
    };
    if (fertig) {
      fertig();
    }
    var meineEpoche = epoche;
    var auftrag = Api.call("programm_kopplung", {
      program: programm
    }).then(function(j) {
      if (laeuft[k] === auftrag) {
        delete laeuft[k];
      }
      if (meineEpoche !== epoche) {
        return kopplung(programm);
      }
      kopplungen[programm] = {
        stand: j.gekoppelt ? "da" : "nein",
        daten: !!j.daten,
        datenFehler: j.daten_fehler || null,
        seit: j.seit || null,
        url: j.url || ""
      };
      if (j.gekoppelt && war && war.stand !== "da") {
        antwortenLeeren(programm);
        delete kataloge[programm];
      } else if (j.gekoppelt && !war) {
        fehlerLeeren(programm);
      }
      if (fertig) {
        fertig();
      }
      return kopplungen[programm];
    }).catch(function(e) {
      if (laeuft[k] === auftrag) {
        delete laeuft[k];
      }
      if (meineEpoche !== epoche) {
        return kopplung(programm);
      }
      kopplungen[programm] = {
        stand: "nein",
        daten: false,
        datenFehler: e && e.message || "fehler"
      };
      if (fertig) {
        fertig();
      }
      return kopplungen[programm];
    });
    laeuft[k] = auftrag;
    return auftrag;
  }
  function modus(programm) {
    return modi[programm] || null;
  }
  function setModus(programm, wert) {
    if (modi[programm] === wert) {
      return false;
    }
    modi[programm] = wert;
    antwortenLeeren(programm);
    return true;
  }
  function filterWert(programm, schluessel) {
    return (filter[programm] || {})[schluessel] || "";
  }
  function setFilter(programm, schluessel, wert) {
    if (!filter[programm]) {
      filter[programm] = {};
    }
    if (wert) {
      filter[programm][schluessel] = wert;
    } else {
      delete filter[programm][schluessel];
    }
    antwortenLeeren(programm);
  }
  function filterLeeren(programm) {
    filter[programm] = {};
    antwortenLeeren(programm);
  }
  function filterAnzahl(programm) {
    return Object.keys(filter[programm] || {}).length;
  }
  function fehlerLeeren(programm) {
    Object.keys(fehler).forEach(function(k) {
      if (k.indexOf(programm + "|") !== 0) {
        return;
      }
      delete fehler[k];
      weckerLoeschen(k);
      if (stand[k] !== "laeuft" && stand[k] !== "da") {
        delete stand[k];
      }
    });
    if (kataloge[programm] === "fehlt") {
      delete kataloge[programm];
      delete katFehler[programm];
      delete letzter["kat|" + programm];
      delete stand["kat|" + programm];
      weckerLoeschen("kat|" + programm);
    }
  }
  function antwortenLeeren(programm) {
    generation[programm] = (generation[programm] || 0) + 1;
    Object.keys(wecker).forEach(function(k) {
      if (k.indexOf(programm + "|") === 0 || k === "kat|" + programm) {
        weckerLoeschen(k);
      }
    });
    Object.keys(antworten).forEach(function(k) {
      if (k.indexOf(programm + "|") === 0) {
        delete antworten[k];
      }
    });
    Object.keys(stand).forEach(function(k) {
      if (k.indexOf(programm + "|") === 0) {
        delete stand[k];
      }
    });
    Object.keys(fehler).forEach(function(k) {
      if (k.indexOf(programm + "|") === 0) {
        delete fehler[k];
      }
    });
    Object.keys(letzter).forEach(function(k) {
      if (k.indexOf(programm + "|") === 0) {
        delete letzter[k];
      }
    });
    [ alt, fragen, benutzt ].forEach(function(topf) {
      Object.keys(topf).forEach(function(k) {
        if (k.indexOf(programm + "|") === 0) {
          delete topf[k];
        }
      });
    });
  }
  var zuletztFrisch = 0;
  var FRISCH_SPERRE = 2e4;
  function frisch(erzwingen) {
    var jetzt = Date.now();
    if (!erzwingen && jetzt - zuletztFrisch < FRISCH_SPERRE) {
      return false;
    }
    zuletztFrisch = jetzt;
    antworten = {};
    stand = {};
    fehler = {};
    letzter = {};
    frist = {};
    schonKurz = {};
    alt = {};
    epoche++;
    laeuft = {};
    Object.keys(wecker).forEach(function(k) {
      weckerLoeschen(k);
    });
    if (erzwingen) {
      kopplungenVorher = kopplungen;
      kopplungen = {};
    }
    return true;
  }
  function laeuftAnzahl() {
    return Object.keys(laeuft).length;
  }
  function leeren() {
    Object.keys(wecker).forEach(weckerLoeschen);
    epoche++;
    kataloge = {};
    katFehler = {};
    antworten = {};
    stand = {};
    laeuft = {};
    fehler = {};
    letzter = {};
    wecker = {};
    modi = {};
    filter = {};
    frist = {};
    schonKurz = {};
    kopplungen = {};
    kopplungenVorher = {};
    alt = {};
    fragen = {};
    benutzt = {};
    zuletztDa = {};
  }
  return {
    monat: monat,
    katalog: katalog,
    katalogStand: katalogStand,
    katalogFehler: katalogFehler,
    katalogLaden: katalogLaden,
    katalogAuffrischen: katalogAuffrischen,
    frisch: frisch,
    veralten: veralten,
    neueSeite: neueSeite,
    laeuftAnzahl: laeuftAnzahl,
    kopplung: kopplung,
    kopplungPruefen: kopplungPruefen,
    hole: hole,
    frischHolen: frischHolen,
    stempel: stempel,
    standVon: standVon,
    modus: modus,
    setModus: setModus,
    filterWert: filterWert,
    setFilter: setFilter,
    filterLeeren: filterLeeren,
    filterAnzahl: filterAnzahl,
    zuletzt: function(programm) {
      return zuletztDa[programm] || 0;
    },
    leeren: leeren
  };
}();
