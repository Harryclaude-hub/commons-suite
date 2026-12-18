"use strict";

var RaumAbrechnung = function() {
  var MAX_CENT = 1e10;
  var MAX_OFFENE = 300;
  var KENNUNG = /^[A-Za-z0-9._:-]{1,80}$/;
  var TAG = /^\d{4}-\d{2}-\d{2}$/;
  var SEITEN_MAX = 25;
  function ganzOk(x, min, max) {
    return typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max;
  }
  function istTag(t) {
    if (typeof t !== "string" || !TAG.test(t)) {
      return false;
    }
    var d = new Date(t + "T00:00:00Z");
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
  }
  function cent(x) {
    if (typeof x !== "number" || !isFinite(x)) {
      return null;
    }
    var c = Math.round(x * 100);
    if (c === 0) {
      c = 0;
    }
    return Number.isSafeInteger(c) && Math.abs(c) <= MAX_CENT ? c : null;
  }
  function tagPlus(t, n) {
    var d = new Date(t + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function rechnen(eingabe) {
    var x = eingabe || {};
    var zeilen = Array.isArray(x.zeilen) ? x.zeilen : null;
    if (!zeilen) {
      return {
        ok: false,
        code: "form",
        fehler: "Die Buchungen fehlen."
      };
    }
    if (!istTag(x.von) || !istTag(x.stichtag)) {
      return {
        ok: false,
        code: "form",
        fehler: "Zeitraum oder Stichtag ist kein Datum."
      };
    }
    if (x.stichtag < x.von) {
      return {
        ok: false,
        code: "stichtag",
        fehler: "Der Stichtag liegt vor dem Beginn des Zeitraums."
      };
    }
    var vorher = Array.isArray(x.offeneVorher) ? x.offeneVorher : [];
    var vortragVorher = x.vortragen === true && ganzOk(x.vortragVorher, -MAX_CENT, 0) ? x.vortragVorher : 0;
    var mitnehmen = x.mitnehmen === true;
    var vMap = {};
    for (var i = 0; i < vorher.length; i++) {
      var v = vorher[i];
      if (!v || typeof v.k !== "string" || !KENNUNG.test(v.k) || vMap[v.k]) {
        return {
          ok: false,
          code: "basis",
          fehler: "Die vorige Abrechnung ist unlesbar."
        };
      }
      if (!ganzOk(v.e, 0, MAX_CENT) || !istTag(v.t)) {
        return {
          ok: false,
          code: "basis",
          fehler: "Die vorige Abrechnung ist unlesbar."
        };
      }
      vMap[v.k] = {
        k: v.k,
        t: v.t,
        e: v.e,
        m: v.m === true,
        gesehen: false
      };
    }
    var r = {
      ok: true,
      von: x.von,
      stichtag: x.stichtag,
      mitnehmen: mitnehmen,
      ergebnis: 0,
      ausgewertet: 0,
      ausgewertet_ergebnis: 0,
      nachgeholt: 0,
      nachgeholt_ergebnis: 0,
      nachtrag: 0,
      nachtrag_ergebnis: 0,
      mitgenommen: 0,
      mitgenommen_betrag: 0,
      weg: 0,
      weg_betrag: 0,
      offen: 0,
      offen_betrag: 0,
      unklar: 0,
      ausserhalb: 0,
      doppelt: 0,
      offene: []
    };
    var gesehen = {};
    var offene = [];
    for (var j = 0; j < zeilen.length; j++) {
      var z = zeilen[j];
      if (!z || typeof z.k !== "string" || !KENNUNG.test(z.k) || !istTag(z.tag)) {
        r.unklar++;
        continue;
      }
      if (gesehen[z.k]) {
        r.doppelt++;
        continue;
      }
      gesehen[z.k] = true;
      if (z.tag > x.stichtag && !vMap[z.k]) {
        continue;
      }
      var e = ganzOk(z.e, 0, MAX_CENT) ? z.e : null;
      var entschieden = (z.a === "W" || z.a === "L" || z.a === "V") && ganzOk(z.g, -MAX_CENT, MAX_CENT);
      var alt = vMap[z.k] || null;
      if (alt) {
        alt.gesehen = true;
        if (entschieden && alt.m) {
          r.nachtrag++;
          r.nachtrag_ergebnis += z.g - alt.e;
        } else if (entschieden) {
          r.nachgeholt++;
          r.nachgeholt_ergebnis += z.g;
        } else if (z.a === "O" && !alt.m && mitnehmen && e !== null && e > 0) {
          offene.push({
            k: z.k,
            t: alt.t,
            e: e,
            m: true
          });
          r.mitgenommen++;
          r.mitgenommen_betrag += e;
        } else {
          if (z.a !== "O") {
            r.unklar++;
          }
          offene.push({
            k: z.k,
            t: alt.t,
            e: alt.e,
            m: alt.m
          });
        }
        continue;
      }
      if (z.tag < x.von) {
        r.ausserhalb++;
        continue;
      }
      if (entschieden) {
        r.ausgewertet++;
        r.ausgewertet_ergebnis += z.g;
      } else if (z.a === "O") {
        var mit = mitnehmen && e !== null && e > 0;
        offene.push({
          k: z.k,
          t: z.tag,
          e: e === null ? 0 : e,
          m: mit
        });
        if (mit) {
          r.mitgenommen++;
          r.mitgenommen_betrag += e;
        }
      } else {
        r.unklar++;
        offene.push({
          k: z.k,
          t: z.tag,
          e: e === null ? 0 : e,
          m: false
        });
      }
    }
    Object.keys(vMap).forEach(function(k) {
      var alt2 = vMap[k];
      if (alt2.gesehen) {
        return;
      }
      r.weg++;
      if (alt2.m) {
        r.weg_betrag += alt2.e;
      }
    });
    offene.sort(function(a, b) {
      return a.t < b.t ? -1 : a.t > b.t ? 1 : a.k < b.k ? -1 : a.k > b.k ? 1 : 0;
    });
    if (offene.length > MAX_OFFENE) {
      return {
        ok: false,
        code: "zu_viele_offen",
        fehler: "Mehr als " + MAX_OFFENE + " offene Buchungen. So viele trägt eine Abrechnung nicht."
      };
    }
    offene.forEach(function(o) {
      r.offen_betrag += o.e;
    });
    r.offen = offene.length;
    r.offene = offene;
    r.ergebnis = r.ausgewertet_ergebnis + r.nachgeholt_ergebnis + r.nachtrag_ergebnis + r.mitgenommen_betrag - r.weg_betrag;
    var grenzen = [ r.ergebnis, r.ausgewertet_ergebnis, r.nachgeholt_ergebnis, r.nachtrag_ergebnis ];
    if (grenzen.some(function(g) {
      return !ganzOk(g, -MAX_CENT, MAX_CENT);
    }) || !ganzOk(r.mitgenommen_betrag, 0, MAX_CENT) || !ganzOk(r.weg_betrag, 0, MAX_CENT) || !ganzOk(r.offen_betrag, 0, MAX_CENT * MAX_OFFENE)) {
      return {
        ok: false,
        code: "zu_gross",
        fehler: "Die Beträge sind größer, als eine Kassa rechnet (100.000.000,00 €)."
      };
    }
    var v2 = verteilen(r.ergebnis, x.vortragen === true, vortragVorher);
    if (!v2.ok) {
      return v2;
    }
    r.vortragen = x.vortragen === true;
    r.vortrag_vorher = vortragVorher;
    r.einnahmen = v2.einnahmen;
    r.vortrag_nachher = v2.vortrag_nachher;
    return r;
  }
  function verteilen(ergebnis, vortragen, vortragVorher) {
    if (!ganzOk(ergebnis, -MAX_CENT, MAX_CENT)) {
      return {
        ok: false,
        code: "zu_gross",
        fehler: "Das Ergebnis ist zu groß."
      };
    }
    var vv = vortragen && ganzOk(vortragVorher, -MAX_CENT, 0) ? vortragVorher : 0;
    var v = ergebnis + vv;
    var einnahmen = vortragen ? Math.max(v, 0) : Math.max(ergebnis, 0);
    var nachher = vortragen ? Math.min(v, 0) : 0;
    if (einnahmen === 0) {
      einnahmen = 0;
    }
    if (nachher === 0) {
      nachher = 0;
    }
    if (!ganzOk(einnahmen, 0, MAX_CENT) || !ganzOk(nachher, -MAX_CENT, 0)) {
      return {
        ok: false,
        code: "zu_gross",
        fehler: "Der Vortrag ist größer, als eine Kassa rechnet (100.000.000,00 €)."
      };
    }
    return {
      ok: true,
      einnahmen: einnahmen,
      vortrag_nachher: nachher
    };
  }
  var MAX_TAGE = 400;
  function tageVon(a, b) {
    return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
  }
  function zeitraumPruefen(min, von, bis, heute) {
    if (!istTag(von)) {
      return {
        ok: false,
        feld: "von",
        code: "von",
        fehler: "Bitte den ersten Tag wählen."
      };
    }
    if (!istTag(bis)) {
      return {
        ok: false,
        feld: "bis",
        code: "bis",
        fehler: "Bitte den letzten Tag wählen."
      };
    }
    if (istTag(min) && von < min) {
      return {
        ok: false,
        feld: "von",
        code: "von",
        fehler: "Bis " + tagKurz(tagPlus(min, -1)) + " ist schon abgerechnet. Frühestens ab " + tagKurz(min) + "."
      };
    }
    if (istTag(heute) && bis > heute) {
      return {
        ok: false,
        feld: "bis",
        code: "bis",
        fehler: "Der letzte Tag liegt in der Zukunft. Spätestens heute."
      };
    }
    if (bis < von) {
      return {
        ok: false,
        feld: "bis",
        code: "bis",
        fehler: "Der letzte Tag liegt vor dem ersten."
      };
    }
    if (tageVon(von, bis) + 1 > MAX_TAGE) {
      return {
        ok: false,
        feld: "bis",
        code: "lang",
        fehler: "Höchstens " + MAX_TAGE + " Tage auf einmal. Bitte öfter abrechnen."
      };
    }
    var luecke = istTag(min) && von > min ? {
      von: min,
      bis: tagPlus(von, -1),
      tage: tageVon(min, von)
    } : null;
    return {
      ok: true,
      von: von,
      bis: bis,
      tage: tageVon(von, bis) + 1,
      luecke: luecke
    };
  }
  function tagKurz(t) {
    return istTag(t) ? t.slice(8, 10) + "." + t.slice(5, 7) + "." + t.slice(0, 4) : "";
  }
  function zeitraumText(von, bis) {
    if (!istTag(von) || !istTag(bis)) {
      return "";
    }
    if (von === bis) {
      return tagKurz(von);
    }
    if (von.slice(0, 4) === bis.slice(0, 4)) {
      return von.slice(8, 10) + "." + von.slice(5, 7) + ".-" + tagKurz(bis);
    }
    return tagKurz(von) + "-" + tagKurz(bis);
  }
  function monatEnde(monat) {
    var d = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5, 7)), 0));
    return d.toISOString().slice(0, 10);
  }
  function monatZeitraum(monat, min, heute) {
    if (typeof monat !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monat)) {
      return null;
    }
    var von = monat + "-01", bis = monatEnde(monat), laeuft = false;
    if (istTag(min) && von < min) {
      von = min;
    }
    if (istTag(heute) && bis > heute) {
      bis = heute;
      laeuft = true;
    }
    if (bis < von) {
      return null;
    }
    return {
      von: von,
      bis: bis,
      laeuft: laeuft,
      ganz: von === monat + "-01" && !laeuft
    };
  }
  function monateWahl(min, heute) {
    if (!istTag(min) || !istTag(heute) || min > heute) {
      return [];
    }
    var l = [], m = min.slice(0, 7), ende = heute.slice(0, 7);
    while (m <= ende && l.length < 24) {
      l.push(m);
      var j = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)) + 1;
      if (mo > 12) {
        mo = 1;
        j++;
      }
      m = j + "-" + (mo < 10 ? "0" : "") + mo;
    }
    return l;
  }
  function koerper(kassa, stand, r, quelle) {
    return {
      kassa: kassa,
      stichtag: r.stichtag,
      mitnehmen: r.mitnehmen,
      basis: stand.basis ? stand.basis.id : null,
      von: istTag(r.von) ? r.von : stand.von,
      liste: quelle.liste,
      filter: quelle.filter || {},
      ergebnis: r.ergebnis,
      ausgewertet: r.ausgewertet,
      ausgewertet_ergebnis: r.ausgewertet_ergebnis,
      nachgeholt: r.nachgeholt,
      nachgeholt_ergebnis: r.nachgeholt_ergebnis,
      nachtrag: r.nachtrag,
      nachtrag_ergebnis: r.nachtrag_ergebnis,
      mitgenommen: r.mitgenommen,
      mitgenommen_betrag: r.mitgenommen_betrag,
      weg: r.weg,
      weg_betrag: r.weg_betrag,
      unklar: r.unklar,
      offene: r.offene.map(function(o) {
        return {
          k: o.k,
          t: o.t,
          e: o.e,
          m: o.m
        };
      })
    };
  }
  function standKoerper(kassa, stand, r) {
    return {
      kassa: kassa,
      stand: {
        von: stand.von,
        bis: r.stichtag,
        ausgewertet: r.ausgewertet,
        ausgewertet_ergebnis: r.ausgewertet_ergebnis,
        nachgeholt: r.nachgeholt,
        nachgeholt_ergebnis: r.nachgeholt_ergebnis,
        nachtrag: r.nachtrag,
        nachtrag_ergebnis: r.nachtrag_ergebnis,
        weg_betrag: r.weg_betrag,
        offen: r.offen,
        offen_betrag: r.offen_betrag,
        unklar: r.unklar,
        ergebnis: r.ergebnis
      }
    };
  }
  function listeWaehlen(kat, wunsch) {
    if (!kat || typeof kat !== "object") {
      return null;
    }
    if (kat.waehrung !== void 0 && kat.waehrung !== null && kat.waehrung !== "EUR") {
      return null;
    }
    var L = Array.isArray(kat.listen) ? kat.listen : [];
    function teile(l2) {
      var sp = (l2 && Array.isArray(l2.spalten) ? l2.spalten : []).filter(Boolean);
      function finde(f) {
        for (var i2 = 0; i2 < sp.length; i2++) {
          if (f(sp[i2])) {
            return sp[i2];
          }
        }
        return null;
      }
      var text = function(s) {
        return String(s.schluessel || "") + " " + String(s.name || "");
      };
      var kennung = finde(function(s) {
        return /^(kennung|id)$/i.test(String(s.schluessel || ""));
      });
      var betrag = finde(function(s) {
        return s.rolle === "betrag";
      }) || finde(function(s) {
        return /betrag|stake/i.test(text(s));
      });
      var ausgang = finde(function(s) {
        return s.rolle === "ausgang";
      }) || finde(function(s) {
        return /stand|status|ausgang/i.test(text(s)) && s.art === "text";
      });
      var ergebnis = finde(function(s) {
        return s.rolle === "ergebnis";
      }) || finde(function(s) {
        return /ergebnis|gewinn/i.test(text(s)) && s.art === "geld";
      });
      var tag = finde(function(s) {
        return String(s.schluessel) === "datum" && s.art === "datum";
      }) || finde(function(s) {
        return s.art === "datum" && !/anstoss|anstoß|beginn|ende|bis/i.test(text(s));
      });
      if (!kennung || !betrag || !tag || !ausgang && !ergebnis) {
        return null;
      }
      if (betrag.art !== "geld" && kat.waehrung !== "EUR") {
        return null;
      }
      return {
        liste: l2,
        kennung: kennung.schluessel,
        tag: tag.schluessel
      };
    }
    for (var i = 0; i < L.length; i++) {
      var l = L[i];
      if (!l || typeof l.schluessel !== "string") {
        continue;
      }
      if (wunsch && l.schluessel !== wunsch) {
        continue;
      }
      var t = teile(l);
      if (t) {
        return t;
      }
    }
    return null;
  }
  function filterWaehlen(kat, basisFilter) {
    if (basisFilter && typeof basisFilter === "object" && !Array.isArray(basisFilter)) {
      return basisFilter;
    }
    var f = {};
    (kat && Array.isArray(kat.filter) ? kat.filter : []).forEach(function(x) {
      var w = (x && Array.isArray(x.werte) ? x.werte : []).filter(function(v) {
        return v && v.eigen === true;
      })[0];
      if (w && typeof x.schluessel === "string" && typeof w.wert === "string") {
        f[x.schluessel] = w.wert;
      }
    });
    return f;
  }
  function zeilenAus(wahl, roh, A) {
    var Aw = A || (typeof window !== "undefined" ? window.Auswertung : null);
    var l = wahl.liste;
    var r = Aw.rollen(l, roh);
    var zsp = Aw.zurueckSpalte(l);
    return roh.filter(Boolean).map(function(z) {
      var k = z[wahl.kennung];
      var a = Aw.ausgangVon(r, z);
      var eE = r.betrag ? z[r.betrag] : null;
      var e = cent(eE);
      if (e !== null && e < 0) {
        e = null;
      }
      var g = null;
      if (a === "W") {
        var p = Aw.auszahlung(r, z, zsp);
        if (p && !p.geschaetzt && e !== null) {
          var aus = cent(p.wert);
          g = aus === null ? null : aus - e;
        }
      } else if (a === "L") {
        g = e === null ? null : -e;
      } else if (a === "V") {
        g = 0;
      }
      return {
        k: typeof k === "string" || typeof k === "number" ? String(k) : "",
        tag: String(z[wahl.tag] || ""),
        e: e,
        g: g,
        a: a
      };
    });
  }
  function holen(prog, von, bis, basis) {
    if (typeof Api === "undefined" || !Api.call) {
      return Promise.resolve({
        art: "fehler",
        warum: "Die Verbindung fehlt."
      });
    }
    function frage(o) {
      return Api.call("programm_daten", o);
    }
    function fehlerArt(f) {
      if (f === "ohne-adresse" || f === "ohne-katalog") {
        return {
          art: "keine",
          warum: "Dieses Programm liefert COMMONS keine Daten."
        };
      }
      if (f === "nicht-verbunden") {
        return {
          art: "verbinden",
          warum: "Dein Konto ist mit diesem Programm noch nicht verbunden."
        };
      }
      return {
        art: "fehler",
        warum: "Das Programm hat gerade nicht geantwortet."
      };
    }
    return frage({
      program: prog,
      aktion: "katalog"
    }).then(function(j) {
      if (!j || j.fehler) {
        return fehlerArt(j && j.fehler);
      }
      var kat = j.katalog;
      var wahl = listeWaehlen(kat, basis && basis.liste ? basis.liste : null);
      if (!wahl) {
        return {
          art: "keine",
          warum: basis && basis.liste ? "Die Liste der vorigen Abrechnung gibt es in diesem Programm nicht mehr." : "Dieses Programm liefert keine Liste mit einer Zeile je Buchung (Kennung, Betrag, Ausgang)."
        };
      }
      var filter = filterWaehlen(kat, basis ? basis.filter : null);
      var alle = [];
      function seite(n) {
        var o = {
          program: prog,
          aktion: "liste",
          schluessel: wahl.liste.schluessel,
          von: von,
          bis: bis,
          seite: n
        };
        if (Object.keys(filter).length) {
          o.filter = filter;
        }
        return frage(o).then(function(s) {
          if (!s || s.fehler) {
            return fehlerArt(s && s.fehler);
          }
          if (s.gekuerzt) {
            return {
              art: "fehler",
              warum: "Das Programm hat mehr Zeilen geschickt, als eine Seite fasst."
            };
          }
          alle = alle.concat(Array.isArray(s.zeilen) ? s.zeilen : []);
          if (!s.weiter) {
            return null;
          }
          if (n + 1 >= SEITEN_MAX) {
            return {
              art: "fehler",
              warum: "Mehr als " + SEITEN_MAX * 200 + " Buchungen im Zeitraum. Bitte öfter abrechnen."
            };
          }
          return seite(n + 1);
        });
      }
      return seite(0).then(function(halt) {
        if (halt) {
          return halt;
        }
        return {
          art: "da",
          wahl: wahl,
          filter: filter,
          zeilen: zeilenAus(wahl, alle),
          roh: alle.length,
          katalogName: kat && kat.name
        };
      });
    }, function(e) {
      var t = String(e && e.message || "");
      if (/freigeschaltet/i.test(t)) {
        return {
          art: "keine",
          warum: "Dieses Programm ist für dein Konto nicht freigeschaltet."
        };
      }
      return {
        art: "fehler",
        warum: "Das Programm hat gerade nicht geantwortet."
      };
    });
  }
  function abWann(von, offeneVorher) {
    var ab = von;
    (offeneVorher || []).forEach(function(o) {
      if (o && istTag(o.t) && o.t < ab) {
        ab = o.t;
      }
    });
    return ab;
  }
  return {
    rechnen: rechnen,
    verteilen: verteilen,
    koerper: koerper,
    standKoerper: standKoerper,
    listeWaehlen: listeWaehlen,
    filterWaehlen: filterWaehlen,
    zeilenAus: zeilenAus,
    holen: holen,
    abWann: abWann,
    cent: cent,
    istTag: istTag,
    tagPlus: tagPlus,
    zeitraumPruefen: zeitraumPruefen,
    zeitraumText: zeitraumText,
    monatZeitraum: monatZeitraum,
    monateWahl: monateWahl,
    tageVon: tageVon,
    MAX_TAGE: MAX_TAGE,
    MAX_OFFENE: MAX_OFFENE,
    MAX_CENT: MAX_CENT,
    KENNUNG: KENNUNG
  };
}();

if (typeof module !== "undefined" && module.exports) {
  module.exports = RaumAbrechnung;
}
