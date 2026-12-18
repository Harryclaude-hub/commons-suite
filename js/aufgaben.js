"use strict";

var SchnellErkennung = function() {
  var BUCHST;
  try {
    BUCHST = new RegExp("[\\p{L}\\p{N}_]", "u");
  } catch (e) {
    BUCHST = /[A-Za-z0-9_À-ɏ]/;
  }
  var TAGE = [ "sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag" ];
  var WT_KURZ = [ "So", "Mo", "Di", "Mi", "Do", "Fr", "Sa" ];
  var VOR_MORGEN_NOMEN = [ "guten", "gutem", "am", "jeden", "jedem", "den", "der", "dem", "des", "diesen", "diesem", "heute", "gestern", "vom", "zum", "einen", "einem", "schoenen", "schoenem", "fruehen", "naechsten", "ganzen", "morgen" ];
  var VOR_TAG_NEIN = [ "ab", "seit", "jeden", "jedem", "letzten", "letztem", "vorigen", "vorigem", "vom", "naechsten", "kommenden", "diesen", "diesem" ];
  var EINHEIT = /^(stueck|stk|kisten?|euro|eur|prozent|leute|personen?|pakete?|kartons?|flaschen?|minuten|min|stunden|std|tage|kilo|kg|liter|l|meter|m|mal|x|teile?|stueckchen|grad|seiten?)$/;
  var VOR_ZEIT_NEIN = [ "joh", "johannes", "mt", "matth", "mk", "lk", "ps", "psalm", "roem", "kor", "gen", "jes", "offb", "apg", "kap", "kapitel", "vers", "seite", "s", "spiel", "ergebnis", "stand", "verhaeltnis", "quote", "tabelle", "zeile", "folie", "runde", "satz", "nr", "punkt", "score" ];
  var KURZ_TAG = {
    Mo: "montag",
    Di: "dienstag",
    Mi: "mittwoch",
    Do: "donnerstag",
    Fr: "freitag",
    Sa: "samstag",
    So: "sonntag"
  };
  var TAG_WOERTER = [ "heute", "morgen", "uebermorgen", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonnabend", "sonntag" ];
  function p2(n) {
    return String(n).padStart(2, "0");
  }
  function tagVon(d) {
    return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  }
  function plusTage(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0);
    return x;
  }
  function falten(s) {
    return String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "");
  }
  function buchst(c) {
    return !!c && BUCHST.test(c);
  }
  function vorname(n) {
    return String(n || "").trim().split(/\s+/)[0] || "";
  }
  function vorWort(text, i) {
    var j = i;
    while (j > 0 && /\s/.test(text[j - 1])) {
      j--;
    }
    var ende = j;
    while (j > 0 && buchst(text[j - 1])) {
      j--;
    }
    return ende > j ? {
      wort: falten(text.slice(j, ende)),
      start: j
    } : null;
  }
  function nachWort(text, i) {
    var j = i;
    while (j < text.length && /\s/.test(text[j])) {
      j++;
    }
    var a = j;
    while (j < text.length && (buchst(text[j]) || text[j] === "%" || text[j] === "€")) {
      j++;
    }
    var w = falten(text.slice(a, j));
    return w === "€" ? "euro" : w === "%" ? "prozent" : w;
  }
  function frei(funde, a, e) {
    return funde.every(function(f) {
      return e <= f.start || a >= f.ende;
    });
  }
  function erkennen(text, opt) {
    text = String(text || "");
    opt = opt || {};
    var jetzt = opt.jetzt instanceof Date ? opt.jetzt : new Date;
    var ohne = opt.ohne || {};
    var leute = Array.isArray(opt.leute) ? opt.leute : [];
    var mitPersonen = opt.personen !== false;
    var caret = typeof opt.caret === "number" ? opt.caret : text.length;
    var funde = [], m, re;
    re = /(übermorgen|uebermorgen|morgen|heute|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)/gi;
    while (m = re.exec(text)) {
      var a = m.index, e = a + m[0].length;
      if (buchst(text[a - 1]) || buchst(text[e])) {
        continue;
      }
      var w = falten(m[0]);
      var vw = vorWort(text, a);
      var start = a, tag = null;
      if (w === "morgen" && vw && VOR_MORGEN_NOMEN.indexOf(vw.wort) >= 0) {
        continue;
      }
      if (w === "heute" || w === "morgen" || w === "uebermorgen") {
        tag = tagVon(plusTage(jetzt, w === "heute" ? 0 : w === "morgen" ? 1 : 2));
        if (vw && vw.wort === "bis") {
          start = vw.start;
        }
      } else {
        if (vw && VOR_TAG_NEIN.indexOf(vw.wort) >= 0) {
          continue;
        }
        var ziel = w === "sonnabend" ? 6 : TAGE.indexOf(w);
        var abstand = (ziel - jetzt.getDay() + 7) % 7 || 7;
        tag = tagVon(plusTage(jetzt, abstand));
        if (vw && (vw.wort === "am" || vw.wort === "bis")) {
          start = vw.start;
        }
        if (vw && vw.wort === "zum") {
          var vv = vorWort(text, vw.start);
          if (vv && vv.wort === "bis") {
            start = vv.start;
          }
        }
      }
      funde.push({
        art: "tag",
        start: start,
        ende: e,
        roh: text.slice(start, e),
        schluessel: "tag:" + (w === "sonnabend" ? "samstag" : w),
        tag: tag,
        wort: w
      });
    }
    var zeitDazu = function(a2, e2, h, mi, mitUm) {
      h = Number(h);
      mi = Number(mi || 0);
      if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) {
        return;
      }
      if (buchst(text[a2 - 1]) || /[\d.:]/.test(text[a2 - 1] || "") || buchst(text[e2]) || /\d/.test(text[e2] || "")) {
        return;
      }
      var vw2 = mitUm ? null : vorWort(text, a2);
      if (vw2 && (vw2.wort === "ab" || vw2.wort === "von" || vw2.wort === "seit")) {
        return;
      }
      var start2 = vw2 && (vw2.wort === "um" || vw2.wort === "bis" || vw2.wort === "gegen") ? vw2.start : a2;
      if (!frei(funde, start2, e2)) {
        return;
      }
      var z = p2(h) + ":" + p2(mi);
      funde.push({
        art: "zeit",
        start: start2,
        ende: e2,
        roh: text.slice(start2, e2),
        schluessel: "zeit:" + z,
        zeit: z
      });
    };
    re = /(\d{1,2})[:.](\d{2})\s*uhr/gi;
    while (m = re.exec(text)) {
      zeitDazu(m.index, m.index + m[0].length, m[1], m[2]);
    }
    re = /(\d{1,2})\s*uhr/gi;
    while (m = re.exec(text)) {
      zeitDazu(m.index, m.index + m[0].length, m[1], 0);
    }
    re = /(\d{1,2}):(\d{2})/g;
    while (m = re.exec(text)) {
      if (!(m[1].length === 2 || Number(m[1]) >= 6)) {
        continue;
      }
      var vz = vorWort(text, m.index);
      if (vz && VOR_ZEIT_NEIN.indexOf(vz.wort) >= 0) {
        continue;
      }
      zeitDazu(m.index, m.index + m[0].length, m[1], m[2]);
    }
    var zeitOder = false;
    re = /um\s+(\d{1,2})(?::(\d{2}))?(?!\d)/gi;
    while (m = re.exec(text)) {
      var ua = m.index, ue = ua + m[0].length;
      if (buchst(text[ua - 1])) {
        continue;
      }
      var danach = text.slice(ue);
      if (/^\.\d/.test(danach)) {
        continue;
      }
      var naechstes = nachWort(text, ue);
      if (naechstes === "oder") {
        zeitOder = true;
        continue;
      }
      var passt = /^\s*$/.test(danach) || /^\s*[.,;!?)]/.test(danach) || /^\s*@/.test(danach) || TAG_WOERTER.indexOf(naechstes) >= 0 || /^\s*(Mo|Di|Mi|Do|Fr|Sa|So)\.?(?![A-Za-zäöüÄÖÜß])/.test(danach);
      if (!passt || EINHEIT.test(naechstes)) {
        continue;
      }
      zeitDazu(ua, ue, m[1], m[2] || 0, true);
    }
    re = /(Mo|Di|Mi|Do|Fr|Sa|So)(\.?)/g;
    while (m = re.exec(text)) {
      var ka = m.index, ke = ka + 2;
      if (buchst(text[ka - 1]) || buchst(text[ke])) {
        continue;
      }
      var kende = ke + m[2].length;
      var kvw = vorWort(text, ka);
      if (kvw && VOR_TAG_NEIN.indexOf(kvw.wort) >= 0) {
        continue;
      }
      var j = kende;
      while (j < text.length && /\s/.test(text[j])) {
        j++;
      }
      var vorZeit = funde.some(function(f) {
        return f.art === "zeit" && f.start === j;
      });
      var nachAm = kvw && (kvw.wort === "am" || kvw.wort === "bis");
      if (!vorZeit && !nachAm) {
        continue;
      }
      var kstart = nachAm ? kvw.start : ka;
      if (!frei(funde, kstart, kende)) {
        continue;
      }
      var voll = KURZ_TAG[m[1]];
      var kziel = TAGE.indexOf(voll);
      funde.push({
        art: "tag",
        start: kstart,
        ende: kende,
        roh: text.slice(kstart, kende),
        schluessel: "tag:" + voll,
        tag: tagVon(plusTage(jetzt, (kziel - jetzt.getDay() + 7) % 7 || 7)),
        wort: voll
      });
    }
    var offen = null;
    if (mitPersonen) {
      re = /@([^\s@,;:!?()]*)/g;
      while (m = re.exec(text)) {
        var ma = m.index;
        if (ma > 0 && !/[\s(\[,;]/.test(text[ma - 1])) {
          continue;
        }
        var tok = m[1].replace(/[.\-_]+$/, "");
        var me = ma + 1 + tok.length;
        if (caret >= ma + 1 && caret <= ma + 1 + m[1].length) {
          offen = {
            start: ma,
            ende: ma + 1 + m[1].length,
            praefix: tok
          };
        }
        if (!tok) {
          continue;
        }
        var tf = falten(tok);
        if (tf === "alle") {
          funde.push({
            art: "alle",
            start: ma,
            ende: me,
            roh: text.slice(ma, me),
            schluessel: "alle"
          });
          continue;
        }
        if (tf === "ich" || tf === "mich") {
          funde.push({
            art: "ich",
            start: ma,
            ende: me,
            roh: text.slice(ma, me),
            schluessel: "ich"
          });
          continue;
        }
        var treffer = leute.filter(function(p) {
          return falten(vorname(p.name)) === tf || falten(p.name).replace(/\s+/g, "") === tf || p.handle && falten(p.handle) === tf;
        });
        if (treffer.length !== 1) {
          continue;
        }
        var t1 = treffer[0];
        if (opt.ich && t1.person === opt.ich) {
          funde.push({
            art: "ich",
            start: ma,
            ende: me,
            roh: text.slice(ma, me),
            schluessel: "ich"
          });
          continue;
        }
        funde.push({
          art: "person",
          start: ma,
          ende: me,
          roh: text.slice(ma, me),
          schluessel: "person:" + t1.person,
          person: t1.person,
          name: t1.name
        });
      }
    }
    funde = funde.filter(function(f) {
      return !ohne[f.schluessel];
    });
    var zweifel = [];
    [ "tag", "zeit" ].forEach(function(art) {
      var werte = {};
      funde.forEach(function(f) {
        if (f.art === art) {
          werte[f[art]] = 1;
        }
      });
      if (Object.keys(werte).length > 1 || art === "zeit" && zeitOder) {
        zweifel.push(art);
        funde = funde.filter(function(f) {
          return f.art !== art;
        });
      }
    });
    if (funde.some(function(f) {
      return f.art === "alle";
    }) && funde.some(function(f) {
      return f.art === "person";
    })) {
      zweifel.push("fuer");
    }
    funde.sort(function(x, y) {
      return x.start - y.start;
    });
    var rest = "", pos = 0;
    funde.forEach(function(f) {
      if (f.start >= pos) {
        rest += text.slice(pos, f.start) + " ";
        pos = f.ende;
      }
    });
    rest += text.slice(pos);
    rest = rest.replace(/\(\s*\)|\[\s*\]/g, " ").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/^[\s,;:.\-–]+|[\s,;:\-–]+$/g, "").trim();
    var tagF = funde.filter(function(f) {
      return f.art === "tag";
    })[0];
    var zeitF = funde.filter(function(f) {
      return f.art === "zeit";
    })[0];
    var tagErg = tagF ? tagF.tag : "";
    if (!tagErg && zeitF) {
      var jetztZ = p2(jetzt.getHours()) + ":" + p2(jetzt.getMinutes());
      tagErg = tagVon(plusTage(jetzt, zeitF.zeit > jetztZ ? 0 : 1));
    }
    var personen = [], gesehen = {};
    funde.forEach(function(f) {
      if (f.art === "person" && !gesehen[f.person]) {
        gesehen[f.person] = 1;
        personen.push({
          person: f.person,
          name: f.name
        });
      }
    });
    return {
      text: rest,
      tag: tagErg,
      tagExplizit: !!tagF,
      zeit: zeitF ? zeitF.zeit : "",
      alle: funde.some(function(f) {
        return f.art === "alle";
      }),
      ich: funde.some(function(f) {
        return f.art === "ich";
      }),
      personen: personen,
      funde: funde,
      zweifel: zweifel,
      offen: offen
    };
  }
  function vorschlaege(praefix, leute, ich) {
    var p = falten(praefix);
    var l = (leute || []).filter(function(x) {
      if (ich && x.person === ich) {
        return false;
      }
      return !p || falten(x.name).indexOf(p) === 0 || falten(vorname(x.name)).indexOf(p) === 0 || x.handle && falten(x.handle).indexOf(p) === 0 || falten(x.name).split(/\s+/).some(function(t) {
        return t.indexOf(p) === 0;
      });
    }).map(function(x) {
      return {
        art: "person",
        person: x.person,
        name: x.name,
        handle: x.handle || ""
      };
    });
    l = l.slice(0, 5);
    if (p.length >= 2 && ("ich".indexOf(p) === 0 || "mich".indexOf(p) === 0)) {
      l.push({
        art: "ich",
        name: "ich"
      });
    }
    if (p.length >= 2 && "alle".indexOf(p) === 0) {
      l.push({
        art: "alle",
        name: "alle"
      });
    }
    return l.slice(0, 6);
  }
  function marke(p, leute) {
    var vn = vorname(p.name), alle = leute || [];
    var gleich = function(f) {
      return alle.filter(function(x) {
        return f(x);
      }).length === 1;
    };
    if (vn && gleich(function(x) {
      return falten(vorname(x.name)) === falten(vn);
    })) {
      return vn;
    }
    var ganz = String(p.name || "").replace(/\s+/g, "");
    if (ganz && gleich(function(x) {
      return falten(x.name).replace(/\s+/g, "") === falten(ganz);
    })) {
      return ganz;
    }
    return p.handle || ganz || vn;
  }
  function gleicheMenge(a, b) {
    if (a.length !== b.length) {
      return false;
    }
    var s = {};
    a.forEach(function(x) {
      s[x] = 1;
    });
    return b.every(function(x) {
      return s[x];
    });
  }
  function zielName(wahl, leute) {
    if (wahl.art === "ich") {
      return "Meine Liste";
    }
    if (wahl.art === "alle") {
      return wahl.ichMit ? "Für alle und mich" : "Für alle";
    }
    var alle = leute || [];
    var namen = wahl.personen.map(function(id) {
      var p = alle.filter(function(x) {
        return x.person === id;
      })[0];
      if (!p) {
        return "?";
      }
      var vn = vorname(p.name);
      var doppelt = alle.filter(function(x) {
        return falten(vorname(x.name)) === falten(vn);
      }).length > 1;
      return doppelt ? p.name : vn;
    });
    var mitMir = wahl.ichMit ? namen.concat([ "mich" ]) : namen;
    var n = mitMir.length === 1 ? mitMir[0] : mitMir.slice(0, -1).join(", ") + " und " + mitMir[mitMir.length - 1];
    var t = "Für " + n;
    return t.length <= 80 ? t : "Für " + namen.length + " Personen" + (wahl.ichMit ? " und mich" : "");
  }
  function zielFinden(listen, projekt, wahl, leute) {
    var k = (listen || []).filter(function(l) {
      if (l.projekt !== projekt || !l.eigen) {
        return false;
      }
      var n = falten(l.name);
      if (wahl.art === "ich") {
        return l.fuer === "ich" && n === "meine liste";
      }
      if (n.indexOf("fuer ") !== 0 || l.ich_mit !== !!wahl.ichMit) {
        return false;
      }
      if (wahl.art === "alle") {
        return l.fuer === "alle";
      }
      return l.fuer === "auswahl" && gleicheMenge(l.leute || [], wahl.personen || []);
    });
    var name = zielName(wahl, leute);
    return k.filter(function(l) {
      return l.name === name;
    })[0] || k[0] || null;
  }
  function projektWahl(projekte, merkProjekt, merkListe, listen) {
    var ids = (projekte || []).map(function(p) {
      return p.id;
    });
    if (merkProjekt && ids.indexOf(merkProjekt) >= 0) {
      return merkProjekt;
    }
    var l = (listen || []).filter(function(x) {
      return x.id === merkListe;
    })[0];
    if (l && ids.indexOf(l.projekt) >= 0) {
      return l.projekt;
    }
    return ids[0] || null;
  }
  function tagText(tag, jetzt) {
    jetzt = jetzt instanceof Date ? jetzt : new Date;
    if (!tag) {
      return "";
    }
    if (tag === tagVon(jetzt)) {
      return "Heute";
    }
    if (tag === tagVon(plusTage(jetzt, 1))) {
      return "Morgen";
    }
    if (tag === tagVon(plusTage(jetzt, 2))) {
      return "Übermorgen";
    }
    var d = new Date(tag + "T12:00:00");
    return WT_KURZ[d.getDay()] + " " + p2(d.getDate()) + "." + p2(d.getMonth() + 1) + ".";
  }
  return {
    erkennen: erkennen,
    vorschlaege: vorschlaege,
    marke: marke,
    zielName: zielName,
    zielFinden: zielFinden,
    projektWahl: projektWahl,
    tagText: tagText,
    falten: falten
  };
}();

var Aufgaben = function() {
  var esc = UI.esc;
  function designNeu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  function blattFuss(alt, neuReihe, klasse) {
    var k = klasse ? " " + klasse : "";
    var fehler = '<p class="sub err-text" id="ag-fehler" role="alert"></p>';
    return designNeu() ? fehler + '<div class="btn-row' + k + '">' + neuReihe + "</div>" : '<div class="btn-row' + k + '">' + alt + "</div>" + fehler;
  }
  function stoerung(titel, warum, schritte, knoepfe) {
    var liste = (schritte || []).filter(Boolean);
    if (designNeu()) {
      return '<div class="n-zustand n-fehler prj-stoerung" role="alert"><h3 class="n-zustand-titel">' + esc(titel) + "</h3>" + (warum ? '<p class="n-zustand-warum">' + esc(warum) + "</p>" : "") + (liste.length ? '<ol class="n-zustand-schritte">' + liste.map(function(s) {
        return "<li>" + esc(s) + "</li>";
      }).join("") + "</ol>" : "") + (knoepfe ? '<div class="prj-stoerung-knoepfe">' + knoepfe + "</div>" : "") + "</div>";
    }
    return '<div class="notice warn" role="alert"><b>' + esc(titel) + "</b> " + esc(warum || "") + (liste.length ? " " + esc(liste.join(" ")) : "") + "</div>" + (knoepfe ? '<div class="btn-row prj-stoerung-knoepfe">' + knoepfe + "</div>" : "");
  }
  function laedtHtml(satz, zeilen) {
    if (!designNeu()) {
      return '<p class="sub">' + esc(satz) + "</p>";
    }
    var z = "";
    for (var i = 0; i < (zeilen || 3); i++) {
      z += '<span class="prj-platzhalter-zeile"></span>';
    }
    return '<div class="prj-platzhalter" role="status"><span class="prj-nur-vorlesen">' + esc(satz) + "</span>" + z + "</div>";
  }
  var uebersicht = null, uebStand = null, uebLaeuft = false, uebAm = 0;
  var meine = null, meineStand = null, meineLaeuft = false, meineAm = 0;
  var wartende = [];
  var beobachter = [];
  var projekte = {};
  var projStand = {};
  var projAm = {};
  var ansicht = UI.gemerkt("projekt-ansicht", "offen");
  var entwurf = null;
  var anhaenge = {};
  var anhangLaeuft = {};
  var anhangRunde = 0;
  var anhangFolge = [];
  var ANHANG_MAX = 40;
  var aufnahme = null;
  var nachholen = false;
  var uebergabe = null;
  var stand = null, standStand = null, standLaeuft = false, standAm = 0;
  var standSicht = UI.gemerkt("projekt-stand", "erhalten") === "verteilt" ? "verteilt" : "erhalten";
  var STAND_ALT_MS = 10 * 6e4;
  var meineSchnell = [];
  var meineSchnellFehler = false;
  var meineVerteilt = [];
  var meineSchnellListen = null;
  var meineSchnellProjekte = null;
  var listen = {};
  var listenStand = {};
  var listenAm = {};
  var slEingabe = {};
  var slFokus = null;
  var slEntwurf = null;
  var SL_WIEDER = [ [ "", "Einmalig" ], [ "1", "Jeden Tag" ], [ "2", "Jeden 2. Tag" ], [ "7", "Jede Woche" ] ];
  function slWiederWort(n) {
    var t = SL_WIEDER.filter(function(o) {
      return o[0] === String(n);
    })[0];
    return t && t[0] ? t[1] : "";
  }
  function slWiederOptionen(v) {
    return SL_WIEDER.map(function(o) {
      return '<option value="' + o[0] + '"' + (String(v || "") === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("");
  }
  var kannWiederholen = false;
  var SL_VORLAUF = [ [ "0", "Zur Uhrzeit" ], [ "15", "15 Min. vorher" ], [ "60", "1 Std. vorher" ], [ "1440", "1 Tag vorher" ], [ "keine", "Keine Erinnerung" ] ];
  var SL_VORLAUF_STANDARD = "60";
  var SL_NUR_TAG_UHR = "08:00";
  var GRENZE_B64 = 135e4;
  var GRENZE_AUFTRAG = 6e6;
  var TON_MAX = 180;
  var WOCHENTAG = [ "So", "Mo", "Di", "Mi", "Do", "Fr", "Sa" ];
  var NEU_NACH_MS = 2e4;
  function call(aktion, daten) {
    return Api.projekte(aktion, daten);
  }
  function hier() {
    return /^#\/projekte(\?|$)/.test(location.hash || "");
  }
  function projektAusHash() {
    var m = /[?&]p=([0-9a-f-]{36})(?:&|$)/i.exec(location.hash || "");
    return m ? m[1].toLowerCase() : null;
  }
  function p2(n) {
    return String(n).padStart(2, "0");
  }
  function tagVon(d) {
    return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  }
  function tagIso(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : tagVon(d);
  }
  function heute() {
    return tagVon(new Date);
  }
  function tagPlus(tag, n) {
    var d = new Date(tag + "T12:00:00");
    d.setDate(d.getDate() + n);
    return tagVon(d);
  }
  function uhr(iso) {
    var d = new Date(iso);
    return p2(d.getHours()) + ":" + p2(d.getMinutes());
  }
  function wann(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) {
      return "";
    }
    var t = tagVon(d), h = heute();
    var wort = t === h ? "heute" : t === tagPlus(h, 1) ? "morgen" : t === tagPlus(h, -1) ? "gestern" : WOCHENTAG[d.getDay()] + " " + p2(d.getDate()) + "." + p2(d.getMonth() + 1) + ".";
    return wort + " " + uhr(iso);
  }
  function rest(iso) {
    var ms = Date.parse(iso) - Date.now();
    if (!isFinite(ms)) {
      return "";
    }
    var ab = Math.abs(ms), min = Math.round(ab / 6e4), std = Math.round(ab / 36e5), tg = Math.round(ab / 864e5);
    var t = min < 60 ? min + " Min." : std < 48 ? std + " Std." : tg + " Tagen";
    return ms >= 0 ? "in " + t : "seit " + t + " überfällig";
  }
  function lokal(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) {
      return "";
    }
    return tagVon(d) + "T" + p2(d.getHours()) + ":" + p2(d.getMinutes());
  }
  function ausLokal(wert) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(wert || ""))) {
      return null;
    }
    var d = new Date(wert);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  function tagWort(tag) {
    var h = heute();
    if (tag === h) {
      return "heute";
    }
    if (tag === tagPlus(h, 1)) {
      return "morgen";
    }
    if (tag === tagPlus(h, -1)) {
      return "gestern";
    }
    var d = new Date(tag + "T12:00:00");
    return isNaN(d.getTime()) ? "" : WOCHENTAG[d.getDay()] + " " + p2(d.getDate()) + "." + p2(d.getMonth() + 1) + ".";
  }
  function slWann(x) {
    return x && x.tag ? tagWort(x.tag) + (x.zeit ? " " + x.zeit : "") : "";
  }
  function slUeber(x) {
    if (!x || !x.tag) {
      return false;
    }
    return x.zeit ? Date.parse(x.faellig) < Date.now() : x.tag < heute();
  }
  function slMs(x) {
    var ms = Date.parse(x && x.faellig);
    return isFinite(ms) ? ms : Infinity;
  }
  function slVorlaufText(v) {
    var t = SL_VORLAUF.filter(function(o) {
      return o[0] === String(v);
    })[0];
    return t ? t[1] : "";
  }
  function schnellFrist(art, basis) {
    var d = new Date;
    var ab = Math.max(Date.parse(basis || "") || 0, Date.now());
    if (art === "heute20") {
      d.setHours(20, 0, 0, 0);
      if (d.getTime() < Date.now() + 15 * 6e4) {
        d.setDate(d.getDate() + 1);
      }
    } else if (art === "morgen9") {
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
    } else if (art === "morgen18") {
      d.setDate(d.getDate() + 1);
      d.setHours(18, 0, 0, 0);
    } else if (art === "woche") {
      d.setDate(d.getDate() + 7);
      d.setHours(18, 0, 0, 0);
    } else if (art === "stunde") {
      d = new Date(ab + 36e5);
      d.setSeconds(0, 0);
    } else if (art === "tag") {
      d = new Date(ab + 864e5);
      d.setSeconds(0, 0);
    }
    return lokal(d.toISOString());
  }
  var uebWarte = [];
  function ladeUebersicht(fertig) {
    if (fertig) {
      uebWarte.push(fertig);
    }
    if (!Api.loggedIn() || uebLaeuft) {
      return;
    }
    uebLaeuft = true;
    if (uebersicht === null) {
      uebStand = "laeuft";
    }
    var melden = function() {
      var w = uebWarte;
      uebWarte = [];
      w.forEach(function(f) {
        try {
          f();
        } catch (e) {}
      });
      widgetsNeu();
    };
    call("uebersicht").then(function(j) {
      uebLaeuft = false;
      uebersicht = j;
      uebStand = "da";
      uebAm = Date.now();
      kopfZahl();
      melden();
    }, function(e) {
      uebLaeuft = false;
      uebAm = Date.now();
      uebStand = e && e.message ? e.message : "nicht erreichbar";
      melden();
    });
  }
  var meineNochmal = false;
  function ladeMeine(fertig, frisch) {
    if (fertig) {
      wartende.push(fertig);
    }
    if (meineLaeuft && frisch) {
      meineNochmal = true;
    }
    if (!Api.loggedIn() || meineLaeuft) {
      return;
    }
    meineLaeuft = true;
    meineNochmal = false;
    if (meine === null) {
      meineStand = "laeuft";
    }
    call("meine_aufgaben").then(function(j) {
      meineLaeuft = false;
      if (meineNochmal) {
        ladeMeine(null, false);
        return;
      }
      meine = j.aufgaben || [];
      meineStand = "da";
      meineAm = Date.now();
      meineSchnell = Array.isArray(j.schnell) ? j.schnell : [];
      meineSchnellFehler = !!j.schnell_fehler;
      meineVerteilt = Array.isArray(j.verteilt) ? j.verteilt : [];
      meineSchnellListen = Array.isArray(j.schnell_listen) && !j.schnell_fehler ? j.schnell_listen : null;
      meineSchnellProjekte = Array.isArray(j.schnell_projekte) && !j.schnell_fehler ? j.schnell_projekte : null;
      if (meineSchnellProjekte) {
        meineSchnellProjekte.forEach(function(p) {
          if (p && Array.isArray(p.leute)) {
            kontakteMelden(p.leute);
          }
        });
      }
      if (meineSchnellListen) {
        lokaleListen = lokaleListen.filter(function(l) {
          return !meineSchnellListen.some(function(x) {
            return x.id === l.id;
          });
        });
      }
      kopfZahl();
      fertigMelden();
    }, function(e) {
      meineLaeuft = false;
      if (meineNochmal) {
        ladeMeine(null, false);
        return;
      }
      meineAm = Date.now();
      meineStand = e && e.message ? e.message : "nicht erreichbar";
      if (meine === null) {
        meine = [];
      }
      fertigMelden();
    });
  }
  var beobachterNachholen = false;
  function fertigMelden() {
    var w = wartende;
    wartende = [];
    if (feldImWidgetAktiv()) {
      w = w.filter(function(f) {
        return beobachter.indexOf(f) < 0;
      });
      beobachterNachholen = true;
    } else {
      beobachter.forEach(function(f) {
        if (w.indexOf(f) < 0) {
          w.push(f);
        }
      });
    }
    slLesen();
    w.forEach(function(f) {
      try {
        f();
      } catch (e) {}
    });
    widgetsNeu();
  }
  var standWarte = [];
  function standAn() {
    return designNeu();
  }
  function standVonVorher(e) {
    if (!e) {
      return false;
    }
    if (e.daten && e.daten.code === "nicht_eingerichtet") {
      return true;
    }
    return e.status === 404 && /Unbekannte Aktion|noch nicht eingerichtet/i.test(e.message || "");
  }
  function ladeStand(fertig) {
    if (fertig) {
      standWarte.push(fertig);
    }
    if (!Api.loggedIn() || standLaeuft) {
      return;
    }
    standLaeuft = true;
    if (stand === null && standStand !== "alt") {
      standStand = "laeuft";
    }
    var runde = feldRunde;
    var melden = function() {
      var w = standWarte;
      standWarte = [];
      w.forEach(function(f) {
        try {
          f();
        } catch (e) {}
      });
    };
    call("aufgaben_stand").then(function(j) {
      standLaeuft = false;
      if (runde !== feldRunde) {
        return;
      }
      standAm = Date.now();
      if (j && j.verteilt && j.erhalten) {
        stand = j;
        standStand = "da";
      } else if (!stand) {
        standStand = "unlesbar";
      }
      melden();
    }, function(e) {
      standLaeuft = false;
      if (runde !== feldRunde) {
        return;
      }
      standAm = Date.now();
      if (standVonVorher(e)) {
        stand = null;
        standStand = "alt";
      } else {
        standStand = stand ? "da" : e && e.message ? e.message : "nicht erreichbar";
      }
      melden();
    });
  }
  function standFaellig(still) {
    if (!standAn()) {
      return false;
    }
    if (!still) {
      return standStand !== "alt" || Date.now() - standAm > STAND_ALT_MS;
    }
    return Date.now() - standAm > (standStand === "alt" ? STAND_ALT_MS : NEU_NACH_MS);
  }
  var listenWarte = {};
  var listenNochmal = {};
  function ladeListen(id, fertig, frisch) {
    if (!Api.loggedIn()) {
      return;
    }
    if (listenWarte[id]) {
      if (fertig) {
        listenWarte[id].push(fertig);
      }
      if (frisch) {
        listenNochmal[id] = true;
      }
      return;
    }
    holeListen(id, fertig ? [ fertig ] : []);
  }
  function holeListen(id, warte2) {
    listenWarte[id] = warte2;
    delete listenNochmal[id];
    if (!listen[id]) {
      listenStand[id] = "laeuft";
    }
    var melden = function() {
      var w = listenWarte[id] || [];
      delete listenWarte[id];
      w.forEach(function(f) {
        try {
          f();
        } catch (e) {}
      });
    };
    var veraltet = function() {
      if (!listenNochmal[id]) {
        return false;
      }
      var w = listenWarte[id] || [];
      delete listenWarte[id];
      holeListen(id, w);
      return true;
    };
    call("schnell_listen", {
      projekt: id
    }).then(function(j) {
      if (veraltet()) {
        return;
      }
      listen[id] = {
        listen: Array.isArray(j.listen) ? j.listen : []
      };
      listenStand[id] = "da";
      listenAm[id] = Date.now();
      kannWiederholen = j.kann_wiederholen === true;
      melden();
    }, function(e) {
      if (veraltet()) {
        return;
      }
      listenAm[id] = Date.now();
      if (e && e.status === 404 && /Unbekannte Aktion/.test(e.message || "")) {
        listenStand[id] = "Die schnellen Listen sind auf dem Server noch nicht eingerichtet.";
        delete listen[id];
      } else {
        if (e && e.status === 404) {
          delete listen[id];
        }
        listenStand[id] = listen[id] ? "da" : e && e.message ? e.message : "nicht erreichbar";
      }
      melden();
    });
  }
  var projWarte = {};
  function ladeProjekt(id, fertig) {
    if (!Api.loggedIn()) {
      return;
    }
    if (projWarte[id]) {
      if (fertig) {
        projWarte[id].push(fertig);
      }
      return;
    }
    projWarte[id] = fertig ? [ fertig ] : [];
    if (!projekte[id]) {
      projStand[id] = "laeuft";
    }
    var melden = function() {
      var w = projWarte[id] || [];
      delete projWarte[id];
      w.forEach(function(f) {
        try {
          f();
        } catch (e) {}
      });
    };
    call("projekt_holen", {
      projekt: id
    }).then(function(j) {
      projekte[id] = j;
      projStand[id] = "da";
      projAm[id] = Date.now();
      if (j && Array.isArray(j.mitglieder)) {
        kontakteMelden(j.mitglieder);
      }
      melden();
    }, function(e) {
      projAm[id] = Date.now();
      if (e && e.status === 404) {
        delete projekte[id];
      }
      projStand[id] = projekte[id] ? "da" : e && e.message ? e.message : "nicht erreichbar";
      melden();
    });
  }
  function auffrischen(pid) {
    vorschauFehler = {};
    ladeUebersicht(zeichnenBald);
    ladeMeine(zeichnenBald, true);
    var p = pid || projektAusHash();
    if (p) {
      ladeProjekt(p, zeichnenBald);
      ladeListen(p, zeichnenBald, true);
    }
    if (standAn() && hier() && (standStand !== "alt" || Date.now() - standAm > STAND_ALT_MS)) {
      ladeStand(zeichnenBald);
    }
    Object.keys(projekte).forEach(function(id) {
      if (id !== p) {
        delete projekte[id];
        delete projStand[id];
      }
    });
    Object.keys(listen).forEach(function(id) {
      if (id !== p) {
        delete listen[id];
        delete listenStand[id];
        delete listenAm[id];
      }
    });
  }
  function kopfZahl() {
    var el = document.getElementById("badge-projekte");
    if (!el) {
      return;
    }
    var n = 0;
    (meine || []).forEach(function(a) {
      if (a.stand === "offen") {
        n++;
      }
    });
    n += uebersicht && uebersicht.einladungen ? uebersicht.einladungen.length : 0;
    var h = heute();
    n += meineSchnell.filter(function(x) {
      return x.tag && x.tag <= h && !x.lokalErledigt;
    }).length;
    el.textContent = n > 99 ? "99+" : String(n);
    el.classList.toggle("show", n > 0);
    var knopf = document.getElementById("btn-projekte-header");
    if (knopf) {
      var faellig = (meine || []).filter(function(a) {
        return a.stand === "offen" && Date.parse(a.frist) < Date.now();
      }).length + meineSchnell.filter(function(x) {
        return slUeber(x) && !x.lokalErledigt;
      }).length;
      knopf.classList.toggle("dringend", faellig > 0);
      knopf.setAttribute("aria-label", n > 0 ? "Projekte und Aufgaben, " + (n > 99 ? "mehr als 99" : n) + " offen" + (faellig > 0 ? ", davon " + faellig + " überfällig" : "") : "Projekte und Aufgaben");
    }
  }
  var letztesHtml = null;
  function schreiben(html) {
    var view = document.getElementById("view");
    if (!view) {
      return;
    }
    if (html === letztesHtml && view.innerHTML === letztesHtml) {
      return;
    }
    letztesHtml = html;
    view.innerHTML = html;
    vorschauenBeobachten(view);
  }
  var modalWecker = null;
  function zeichnenBald() {
    if (!hier()) {
      return;
    }
    if (UI.sheetOpen()) {
      nachholen = true;
      return;
    }
    if (UI.modalOffen && UI.modalOffen()) {
      nachholen = true;
      if (!modalWecker) {
        modalWecker = setInterval(function() {
          if (UI.modalOffen()) {
            return;
          }
          clearInterval(modalWecker);
          modalWecker = null;
          if (nachholen && !UI.sheetOpen()) {
            nachholen = false;
            zeichnenBald();
          }
        }, 500);
      }
      return;
    }
    render(true);
  }
  function render(still) {
    if (!Api.loggedIn()) {
      Social.renderOnboarding(true);
      return;
    }
    var pid = projektAusHash();
    if (pid) {
      renderProjekt(pid, still);
      return;
    }
    if (!still || Date.now() - uebAm > NEU_NACH_MS) {
      ladeUebersicht(zeichnenBald);
    }
    if (!still || Date.now() - meineAm > NEU_NACH_MS) {
      ladeMeine(zeichnenBald);
    }
    if (standFaellig(still)) {
      ladeStand(zeichnenBald);
    }
    var kopf = UI.head("Gemeinsam arbeiten", "Projekte", '<button type="button" class="btn" data-action="prj-neu">Neues Projekt</button>');
    var fehler = "";
    if (uebStand && uebStand !== "da" && uebStand !== "laeuft") {
      fehler = hinweis(uebStand);
    }
    var einl = "";
    if (uebersicht && uebersicht.einladungen && uebersicht.einladungen.length) {
      einl = '<div class="card prj-einladungen"><h3>Einladungen</h3>' + uebersicht.einladungen.map(function(e) {
        return '<div class="prj-einladung"><div class="prj-einladung-text"><b>' + esc(e.name) + '</b><span class="sub">' + esc(e.von_name || "Jemand") + " lädt dich ein, als " + esc(rolleName(e.rolle)) + '</span></div><div class="btn-row"><button type="button" class="btn btn-small" data-action="prj-einladung" data-p="' + esc(e.projekt) + '" data-ja="1">Annehmen</button><button type="button" class="btn-ghost btn-small" data-action="prj-einladung" data-p="' + esc(e.projekt) + '" data-ja="0">Ablehnen</button></div></div>';
      }).join("") + "</div>";
    }
    schreiben(kopf + fehler + einl + raeumeHtml() + (standAn() && stand ? standRaster() : '<div class="prj-raster"><div class="card prj-meine"><h3>Meine Aufgaben' + zaehlerText() + "</h3>" + gesamtLeiste() + meineListe() + '</div><div class="card prj-liste"><h3>Projekte</h3>' + projektListe() + "</div></div>"));
  }
  function zahlText(n) {
    n = Number(n) || 0;
    return n >= 1e4 ? n.toLocaleString("de-DE") : String(n);
  }
  function standRaster() {
    var v = stand.verteilt || {}, e = stand.erhalten || {};
    var doppel = '<div class="n-doppel prj-stand" role="group" aria-label="Deine Aufgaben: verteilt und erhalten">' + standKnopf("verteilt", v) + standKnopf("erhalten", e) + "</div>";
    return '<div class="prj-raster prj-mit-stand">' + doppel + '<div class="card prj-meine prj-stand-karte">' + (standSicht === "verteilt" ? standVerteilt(v) : standErhalten()) + '</div><div class="card prj-liste"><h3>Projekte</h3>' + projektListe() + "</div></div>";
  }
  function standKnopf(art, s) {
    var an = standSicht === art;
    var titel = art === "verteilt" ? "Verteilt" : "Erhalten";
    var g = Number(s.gesamt) || 0, o = Number(s.offen) || 0, u = Number(s.ueberfaellig) || 0;
    var offenText = art === "verteilt" ? zahlText(o) + " offen" : zahlText(o) + " offen für dich";
    var name = titel + ": " + zahlText(g) + " insgesamt, " + offenText + (u ? ", davon " + zahlText(u) + " überfällig" : "");
    return '<button type="button" aria-pressed="' + an + '" data-action="aufg-stand" data-w="' + art + '" aria-label="' + esc(name) + '"><span class="n-doppel-titel">' + titel + '</span><span class="n-doppel-zahl">' + zahlText(g) + '</span><span class="n-doppel-zeile"><span>' + offenText + "</span>" + (u ? '<span class="n-marke n-warn">' + zahlText(u) + " überfällig</span>" : "") + "</span></button>";
  }
  function leuteZeile(personen, satz, erhalten) {
    var l = (Array.isArray(personen) ? personen : []).filter(function(x) {
      return Number(x.offen) > 0;
    });
    if (!l.length) {
      return "";
    }
    var teile = l.slice(0, 6).map(function(x) {
      var wer = erhalten && x.selbst ? "dir selbst" : vorname(x.name || "?");
      return '<span class="prj-leute-eintrag">' + esc(wer) + " <b>" + zahlText(x.offen) + "</b>" + (Number(x.ueberfaellig) ? ', <span class="prj-leute-ueber">' + zahlText(x.ueberfaellig) + " überfällig</span>" : "") + "</span>";
    });
    return '<p class="sub prj-stand-leute">' + esc(satz) + " " + teile.join(" · ") + (l.length > 6 ? " · und " + (l.length - 6) + " weitere" : "") + "</p>";
  }
  function standVon() {
    var m = {};
    (stand && stand.erhalten && stand.erhalten.liste || []).forEach(function(x) {
      if (x && x.art === "schnell" && x.punkt && !x.selbst && x.von && x.von.name) {
        m[x.punkt] = x.von.name;
      }
    });
    return m;
  }
  function standErhalten() {
    var e = stand.erhalten || {};
    return "<h3>Für dich</h3>" + leuteZeile(e.personen, "Offen von", true) + (stand.schnell_fehler ? '<p class="sub sl-hinweis">Die schnellen Listen sind gerade nicht mitgezählt.</p>' : "") + meineListe(true);
  }
  function standVerteilt(v) {
    var liste = Array.isArray(v.liste) ? v.liste : [];
    var html = "<h3>Von dir verteilt</h3>" + leuteZeile(v.personen, "Offen bei", false) + (stand.schnell_fehler ? '<p class="sub sl-hinweis">Die schnellen Listen sind gerade nicht mitgezählt.</p>' : "");
    if (!liste.length) {
      return html + '<p class="sub prj-stand-leer">' + (Number(v.gesamt) ? "Alles, was du verteilt hast, ist erledigt." : "Du hast noch nichts verteilt. In einem Projekt geht das mit „Aufgabe geben“, in den Listen mit „@Name“.") + "</p>";
    }
    var h = heute(), m = tagPlus(h, 1);
    var tagVonX = function(x) {
      return x.frist ? tagIso(x.frist) : "";
    };
    var gruppen = [ {
      name: "Überfällig",
      klasse: "ueber",
      l: liste.filter(function(x) {
        return x.ueberfaellig;
      })
    }, {
      name: "Heute",
      klasse: "",
      l: liste.filter(function(x) {
        return !x.ueberfaellig && tagVonX(x) === h;
      })
    }, {
      name: "Morgen",
      klasse: "",
      l: liste.filter(function(x) {
        return !x.ueberfaellig && tagVonX(x) === m;
      })
    }, {
      name: "Später",
      klasse: "",
      l: liste.filter(function(x) {
        var t = tagVonX(x);
        return !x.ueberfaellig && t && t !== h && t !== m;
      })
    }, {
      name: "Ohne Datum",
      klasse: "",
      l: liste.filter(function(x) {
        return !x.ueberfaellig && !tagVonX(x);
      })
    } ].filter(function(g) {
      return g.l.length;
    });
    html += gruppen.map(function(g) {
      return '<div class="spalten-titel prj-gruppe ' + g.klasse + '">' + esc(g.name) + " <span>" + g.l.length + "</span></div>" + g.l.map(standZeile).join("");
    }).join("");
    var mehr = (Number(v.liste_zahl) || 0) - liste.length;
    if (mehr > 0) {
      html += '<p class="sub prj-stand-mehr">und ' + zahlText(mehr) + " weitere offen</p>";
    }
    return html;
  }
  function standZeile(x) {
    var schnell = x.art === "schnell";
    var an = Array.isArray(x.an) ? x.an : [];
    var namen = an.map(function(y) {
      return vorname(y.name || "?");
    });
    var wem = namen.length > 3 ? namen.slice(0, 3).join(", ") + " und " + (namen.length - 3) + " weitere" : namen.join(", ");
    var zeit = !x.frist ? "ohne Datum" : schnell && !x.mit_uhrzeit ? tagWort(tagIso(x.frist)) : wann(x.frist);
    var ueber = !!x.ueberfaellig;
    var ort = (x.projekt_name || "") + (schnell && x.liste_name ? " · " + x.liste_name : "");
    var aria = x.titel + ", " + zeit + (ueber ? ", überfällig" : "") + ", für " + (wem || "niemanden mehr") + ", " + ort + ". " + (schnell ? "Listen öffnen" : "Aufgabe öffnen");
    return '<div class="row aufg-zeile prj-stand-zeile' + (ueber ? " ueber" : "") + '"><button type="button" class="row-main prj-stand-knopf" data-action="' + (schnell ? "aufg-sl-oeffnen" : "aufg-oeffnen") + '" data-p="' + esc(x.projekt) + '"' + (schnell ? "" : ' data-a="' + esc(x.aufgabe) + '"') + ' aria-label="' + esc(aria) + '"><span class="row-kopf"><span class="row-title one-line">' + esc(x.titel) + '</span><span class="row-time">' + esc(zeit) + '</span></span><span class="row-fuss"><span class="row-sub one-line">' + esc(ort) + "</span>" + (ueber ? '<span class="n-marke n-warn prj-ueber-marke">Überfällig</span>' : "") + "</span>" + (wem ? '<span class="prj-stand-wer">für ' + esc(wem) + "</span>" : "") + "</button></div>";
  }
  function zaehlerText() {
    if (!meine) {
      return "";
    }
    var np = uebersicht && uebersicht.projekte ? uebersicht.projekte.length : -1;
    if (np >= 0) {
      return '<span class="karte-zusatz">' + (np === 1 ? "1 Projekt" : np + " Projekte") + "</span>";
    }
    if (meineStand !== "da" && meineStand !== "laeuft") {
      return "";
    }
    var n = meine.filter(function(a) {
      return a.stand === "offen";
    }).length + schnellMitDatum().length;
    return '<span class="karte-zusatz">' + (n ? n + " offen" : "alles erledigt") + "</span>";
  }
  var JUENGST_TAGE = 60;
  function gesamtLeiste() {
    if (meine === null) {
      return "";
    }
    if (meineStand !== "da" && meineStand !== "laeuft") {
      if (uebStand && uebStand !== "da" && uebStand !== "laeuft") {
        return "";
      }
      return '<div class="notice warn prj-gesamt-fehler" role="alert"><b>Deine Aufgaben ließen sich gerade nicht laden.</b> ' + esc(grundSatz(meineStand)) + ' Kurz warten und „Noch einmal“ tippen.</div><div class="btn-row prj-stoerung-knoepfe"><button type="button" class="btn-ghost btn-small" data-action="aufg-neu-laden">Noch einmal</button></div>';
    }
    var jetzt = Date.now();
    var offen = meine.filter(function(a) {
      return a.stand === "offen";
    });
    var ueber = offen.filter(function(a) {
      return Date.parse(a.frist) < jetzt;
    }).length;
    var sOffen = schnellMitDatum();
    var sUeber = sOffen.filter(slUeber).length;
    var pr = uebersicht && !uebersicht.zahlen_fehler && Array.isArray(uebersicht.projekte) ? uebersicht.projekte : null;
    var voll = !!pr && pr.every(function(p) {
      return typeof p.offen_alle === "number" && typeof p.erledigt_meine === "number";
    });
    var summe = function(k) {
      return pr.reduce(function(s, p) {
        return s + Number(p[k]);
      }, 0);
    };
    var kacheln = [];
    if (voll) {
      var alle = summe("offen_alle");
      kacheln.push(zahl("Offen gesamt", alle, alle ? "blau" : "gruen"));
    }
    kacheln.push(zahl("Für dich", offen.length, offen.length ? "blau" : "gruen", sOffen.length ? "+ " + sOffen.length + " aus Listen" : ""));
    kacheln.push(zahl("Überfällig", ueber, ueber ? "rot" : "", sUeber ? "+ " + sUeber + " aus Listen" : ""));
    var mitAllen = voll && pr.every(function(p) {
      return typeof p.erledigt_alle === "number";
    });
    if (voll) {
      kacheln.push(zahl("Von dir erledigt", summe("erledigt_meine"), "", mitAllen ? summe("erledigt_alle") + " insgesamt" : ""));
    } else {
      kacheln.push(zahl("Von dir erledigt", meine.length - offen.length, "", "letzte " + JUENGST_TAGE + " Tage"));
    }
    return '<div class="prj-zahlen prj-gesamt">' + kacheln.join("") + "</div>";
  }
  function schnellMitDatum() {
    return meineSchnell.filter(function(x) {
      return x.tag && !x.lokalErledigt;
    });
  }
  function gruppiert(aufg, schnell, ohneDatum) {
    var h = heute(), m = tagPlus(h, 1), jetzt = Date.now();
    var e = aufg.map(function(a) {
      return {
        art: "a",
        x: a,
        ms: Date.parse(a.frist),
        tag: tagIso(a.frist),
        ueber: Date.parse(a.frist) < jetzt
      };
    }).concat(schnell.map(function(x) {
      return {
        art: "s",
        x: x,
        ms: slMs(x),
        tag: x.tag || "",
        ueber: slUeber(x)
      };
    }));
    e.sort(function(p, q) {
      return p.ms === q.ms ? 0 : p.ms < q.ms ? -1 : 1;
    });
    var g = [ {
      name: "Überfällig",
      klasse: "ueber",
      liste: e.filter(function(y) {
        return y.ueber;
      })
    }, {
      name: "Heute",
      klasse: "",
      liste: e.filter(function(y) {
        return !y.ueber && y.tag === h;
      })
    }, {
      name: "Morgen",
      klasse: "",
      liste: e.filter(function(y) {
        return !y.ueber && y.tag === m;
      })
    }, {
      name: "Später",
      klasse: "",
      liste: e.filter(function(y) {
        return !y.ueber && y.tag > m;
      })
    } ];
    if (ohneDatum) {
      g.push({
        name: "Ohne Datum",
        klasse: "",
        liste: e.filter(function(y) {
          return !y.tag;
        })
      });
    }
    return g.filter(function(x) {
      return x.liste.length;
    });
  }
  function eintragZeile(y, mitBild) {
    return y.art === "a" ? meineZeile(y.x, mitBild) : schnellMeinZeile(y.x);
  }
  function schnellMeinZeile(x, von) {
    var fertig = !!x.lokalErledigt;
    var ueber = !fertig && slUeber(x);
    var vonText = typeof von === "string" && von ? " · von " + esc(von) : "";
    return '<div class="row aufg-zeile sl-meine' + (fertig ? " erledigt" : "") + (ueber ? " ueber" : "") + '"><button type="button" class="hakenfeld rund' + (fertig ? " an" : "") + '" data-action="aufg-sl-haken" data-punkt="' + esc(x.punkt) + '" data-p="' + esc(x.projekt) + '" data-an="' + (fertig ? "0" : "1") + '" aria-pressed="' + fertig + '" aria-label="' + esc((fertig ? "Wieder öffnen: " : "Abhaken: ") + x.text) + '"></button><div class="row-main" data-action="aufg-sl-oeffnen" data-p="' + esc(x.projekt) + '" role="button" tabindex="0"><div class="row-kopf"><span class="row-title one-line">' + esc(x.text) + "</span>" + (x.tag ? '<span class="row-time">' + esc(slWann(x)) + "</span>" : "") + '</div><div class="row-fuss"><span class="row-sub one-line">' + esc(x.projekt_name || "") + " · " + esc(x.liste_name || "") + vonText + "</span>" + (ueber && designNeu() ? '<span class="n-marke n-warn prj-ueber-marke">Überfällig</span>' : "") + "</div></div></div>";
  }
  function grundSatz(st) {
    var s = String(st || "").trim();
    if (!s || /^Serverfehler|HTTP \d/.test(s)) {
      return "Der Server hat gerade nicht geantwortet.";
    }
    if (/Keine Verbindung/i.test(s)) {
      return "Dein Gerät hat gerade keine Verbindung zum Server.";
    }
    return /[.!?]$/.test(s) ? s : s + ".";
  }
  function hinweis(st) {
    if (/noch nicht eingerichtet/i.test(st)) {
      return stoerung("Die Projekte sind auf dem Server noch nicht eingerichtet.", "Die Seite ist da, die Funktion commons-projekte noch nicht.", [ "Sobald sie veröffentlicht ist, geht es hier los." ], "");
    }
    return stoerung("Die Projekte sind gerade nicht erreichbar.", grundSatz(st), [ "Kurz warten und „Noch einmal“ tippen.", "Hilft das nicht, die Verbindung prüfen." ], '<button type="button" class="btn-ghost btn-small" data-action="aufg-neu-laden">Noch einmal</button>');
  }
  function rolleName(r) {
    return r === "inhaber" ? "Inhaber" : r === "chef" ? "Chef" : "Mitarbeiter";
  }
  function meineListe(mitStand) {
    mitStand = mitStand === true;
    if (meine === null) {
      return laedtHtml("Wird geholt …", 3);
    }
    if (meineStand !== "da" && meineStand !== "laeuft" && !meine.length && !meineSchnell.length) {
      return '<p class="sub prj-nicht-geladen">Nicht geladen.</p>';
    }
    var offen = meine.filter(function(a) {
      return a.stand === "offen";
    });
    var erledigt = meine.filter(function(a) {
      return a.stand === "erledigt";
    }).sort(function(x, y) {
      return String(y.erledigt_am).localeCompare(String(x.erledigt_am));
    });
    var sOffen = mitStand ? meineSchnell.filter(function(x) {
      return !x.lokalErledigt;
    }) : schnellMitDatum();
    var vonPunkt = mitStand ? standVon() : {};
    var sHinweis = meineSchnellFehler ? '<p class="sub sl-hinweis">Die schnellen Listen sind gerade nicht erreichbar.</p>' : "";
    var verteilt = mitStand ? "" : verteiltGruppe();
    if (!offen.length && !erledigt.length && !sOffen.length) {
      return sHinweis + '<div class="prj-leer"><div class="prj-leer-zeichen"></div><p class="sub">Dir ist gerade nichts zugeteilt.</p></div>' + verteilt;
    }
    var html = sHinweis + gruppiert(offen, sOffen, mitStand).map(function(g) {
      return '<div class="spalten-titel prj-gruppe ' + g.klasse + '">' + esc(g.name) + " <span>" + g.liste.length + "</span></div>" + g.liste.map(function(y) {
        return y.art === "a" ? meineZeile(y.x, true) : schnellMeinZeile(y.x, vonPunkt[y.x.punkt] || "");
      }).join("");
    }).join("");
    if (!offen.length && !sOffen.length) {
      html += '<p class="sub prj-alles">Alles erledigt. Stark.</p>';
    }
    html += verteilt;
    if (erledigt.length) {
      html += '<details class="prj-erledigt"><summary>Zuletzt erledigt <span>' + erledigt.length + "</span></summary>" + erledigt.slice(0, 15).map(function(a) {
        return meineZeile(a, true);
      }).join("") + "</details>";
    }
    return html;
  }
  function verteiltGruppe() {
    if (!meineVerteilt.length) {
      return "";
    }
    var offenV = meineVerteilt.filter(function(v) {
      return !v.erledigt_alle;
    }).length;
    return '<div class="spalten-titel prj-gruppe sl-verteilt-gruppe">Verteilt <span>' + (offenV || meineVerteilt.length) + "</span></div>" + meineVerteilt.map(verteiltZeile).join("");
  }
  function verteiltZeile(v) {
    var n = Number(v.erlediger_zahl || 0), k = Number(v.erledigt_zahl || 0);
    var stand2 = standText(n, v.erledigt || [], v.eine);
    var fertig = !!v.erledigt_alle;
    var ueber = !fertig && slUeber(v);
    return '<div class="row aufg-zeile sl-meine sl-verteilt-zeile' + (fertig ? " erledigt" : "") + (ueber ? " ueber" : "") + '">' + standZeichen(n, k, v.text + ": " + stand2) + '<button type="button" class="row-main sl-verteilt-knopf" data-action="aufg-sl-oeffnen" data-p="' + esc(v.projekt) + '" aria-label="' + esc(v.text + ", " + stand2 + ", " + (v.projekt_name || "") + ", " + (v.liste_name || "") + ". Liste öffnen") + '"><span class="row-kopf"><span class="row-title one-line">' + esc(v.text) + "</span>" + (v.tag ? '<span class="row-time">' + esc(slWann(v)) + "</span>" : "") + '</span><span class="row-fuss"><span class="row-sub one-line">' + esc(v.projekt_name || "") + " · " + esc(v.liste_name || "") + '</span></span><span class="sl-verteilt-stand' + (fertig || n === 1 && k === 1 ? " fertig" : "") + '">' + esc(stand2) + "</span></button></div>";
  }
  function meineZeile(a, mitBild) {
    var fertig = a.stand === "erledigt";
    var ueber = !fertig && Date.parse(a.frist) < Date.now();
    return '<div class="row aufg-zeile' + (fertig ? " erledigt" : "") + (ueber ? " ueber" : "") + '"><button type="button" class="hakenfeld' + (fertig ? " an" : "") + '" data-action="aufg-haken" data-z="' + esc(a.zuteilung) + '" data-p="' + esc(a.projekt) + '" aria-pressed="' + fertig + '" aria-label="' + esc((fertig ? "Wieder öffnen: " : "Als erledigt melden: ") + (a.titel || "")) + '"></button>' + (mitBild === true ? vorschauHtml(a.foto, a.titel) : "") + '<div class="row-main" data-action="aufg-oeffnen" data-p="' + esc(a.projekt) + '" data-a="' + esc(a.aufgabe) + '" role="button" tabindex="0"><div class="row-kopf"><span class="row-title one-line">' + esc(a.titel) + '</span><span class="row-time">' + esc(fertig ? "erledigt" : wann(a.frist)) + '</span></div><div class="row-fuss"><span class="row-sub one-line">' + esc(a.projekt_name) + (a.buendel_name ? " · " + esc(a.buendel_name) : "") + (a.von_name ? " · von " + esc(a.von_name) : "") + "</span>" + (!fertig ? '<span class="prj-rest">' + esc(rest(a.frist)) + "</span>" : "") + "</div></div></div>";
  }
  function projektListe() {
    if (uebersicht === null) {
      if (uebStand && uebStand !== "laeuft" && uebStand !== "da") {
        return '<p class="sub prj-nicht-geladen">Nicht geladen.</p>';
      }
      return laedtHtml("Wird geholt …", 2);
    }
    var alleP = uebersicht.projekte || [];
    var liste = alleP.filter(function(p) {
      return !p.programm;
    });
    if (!liste.length && alleP.length) {
      return '<div class="prj-leer"><p class="sub">Keine weiteren Projekte. Neben deinen Räumen oben legst du freie Projekte an und lädst Leute mit ihrer COMMONS-Adresse ein.</p><button type="button" class="btn" data-action="prj-neu">Projekt anlegen</button></div>';
    }
    if (!liste.length) {
      return '<div class="prj-leer"><p class="sub">Noch kein Projekt. Leg eins an und lade Leute mit ihrer COMMONS-Adresse ein.</p><button type="button" class="btn" data-action="prj-neu">Erstes Projekt anlegen</button></div>';
    }
    return '<div class="prj-kacheln">' + liste.map(function(p) {
      return '<button type="button" class="prj-kachel" data-action="prj-oeffnen" data-p="' + esc(p.id) + '"><span class="prj-kachel-kopf"><span class="prj-kachel-zeichen" aria-hidden="true">' + esc((p.name || "?").slice(0, 1).toUpperCase()) + '</span><span class="prj-kachel-name">' + esc(p.name) + '</span></span><span class="prj-kachel-fuss"><span class="prj-rolle r-' + esc(p.rolle) + '">' + esc(rolleName(p.rolle)) + "</span><span>" + Number(p.mitglieder || 0) + (Number(p.mitglieder) === 1 ? " Person" : " Personen") + "</span>" + (Number(p.offen_meine) ? '<span class="prj-offen-zahl">' + Number(p.offen_meine) + " für dich offen</span>" : '<span class="prj-ok">nichts offen</span>') + "</span></button>";
    }).join("") + "</div>";
  }
  function raeumeDa() {
    return !!(uebersicht && uebersicht.programme && typeof uebersicht.programme === "object" && !Array.isArray(uebersicht.programme));
  }
  function raumVon(prog) {
    var e = raeumeDa() && Object.prototype.hasOwnProperty.call(uebersicht.programme, prog) ? uebersicht.programme[prog] : null;
    return e && typeof e === "object" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(e.projekt || "")) ? e : null;
  }
  function raeumeStand() {
    var st = {};
    (UI.programmeFuer ? UI.programmeFuer("projekte") : UI.PROGRAMM_RAEUME).forEach(function(p) {
      var art, text;
      if (uebersicht === null) {
        art = uebStand && uebStand !== "laeuft" && uebStand !== "da" ? "fehler" : "laedt";
        text = art === "fehler" ? "Gerade nicht lesbar" : "";
      } else if (uebersicht.programme_fehler) {
        art = "fehler";
        text = "Gerade nicht lesbar";
      } else if (!raeumeDa()) {
        art = "kommt";
        text = "Kommt mit dem nächsten Update";
      } else {
        var e = raumVon(p.id);
        if (!e) {
          art = "frei";
          text = "Noch kein Raum";
        } else if (e.stand === "angefragt") {
          art = "warte";
          text = "Anfrage wartet";
        } else if (e.stand === "eingeladen") {
          art = "warte";
          text = "Einladung offen";
        } else {
          var n = Number(e.anfragen) || 0;
          art = n > 0 ? "aktion" : "drin";
          text = (e.rolle === "inhaber" ? "Dein Raum" : "Dabei als " + rolleName(e.rolle)) + (n > 0 ? " · " + n + (n === 1 ? " Anfrage" : " Anfragen") : "");
        }
      }
      st[p.id] = {
        art: art,
        text: text
      };
    });
    return st;
  }
  function raeumeHtml() {
    if (UI.programmeNeuZeichnen) {
      UI.programmeNeuZeichnen("projekte", zeichnenBald);
    }
    return UI.programmKacheln({
      aktion: "prj-programm",
      staende: raeumeStand(),
      titelId: "prj-g-programme",
      bereich: "projekte",
      satz: "Je Programm hast du genau einen Projekt-Raum: deinen eigenen oder den von jemand anderem."
    });
  }
  var RAUM_KOMMT = "Kommt mit dem nächsten Update: der Server kennt die Räume je Programm noch nicht. Verloren geht nichts.";
  function raumKommt(err) {
    var c = err && err.daten && err.daten.code;
    return c === "nicht_eingerichtet" || !!err && err.status === 404 && /Unbekannte Aktion/.test(String(err.message || ""));
  }
  function raumKopf(p) {
    return '<div class="sheet-kicker">Programm</div><div class="sheet-title">' + esc(p.name) + "</div>";
  }
  function raumTippen(prog) {
    var p = UI.programmRaum(prog);
    if (!p) {
      return;
    }
    var st = raeumeStand()[prog];
    var fertig = '<button type="button" class="btn" data-action="close-sheet">Fertig</button>';
    if (st.art === "laedt") {
      ladeUebersicht(zeichnenBald);
      return;
    }
    if (st.art === "kommt") {
      UI.openSheet(raumKopf(p) + '<div class="sheet-sub prj-raum-satz">' + esc("Kommt mit dem nächsten Update. Der Server kennt die Räume je Programm noch nicht. Sobald das Update da ist, legst du hier deinen Raum für " + p.name + " an oder trittst einem bei. Verloren geht nichts.") + "</div>" + blattFuss(fertig, fertig));
      return;
    }
    if (st.art === "fehler") {
      ladeUebersicht(zeichnenBald);
      UI.openSheet(raumKopf(p) + stoerung("Gerade nicht lesbar", "Deine Räume ließen sich eben nicht laden. Geändert wurde nichts.", [ "Kurz warten und die Kachel noch einmal tippen.", "Hilft das nicht, die Verbindung prüfen." ], "") + blattFuss(fertig, fertig));
      return;
    }
    var e = raumVon(prog);
    if (!e) {
      raumSofort(p);
      return;
    }
    if (e.stand === "dabei") {
      location.hash = "#/projekte?p=" + e.projekt;
      return;
    }
    if (e.stand === "eingeladen") {
      var nein = '<button type="button" class="btn-ghost" data-action="prj-einladung" data-p="' + esc(e.projekt) + '" data-ja="0">Ablehnen</button>';
      var ja = '<button type="button" class="btn" data-action="prj-einladung" data-p="' + esc(e.projekt) + '" data-ja="1">Annehmen</button>';
      UI.openSheet(raumKopf(p) + '<div class="sheet-sub prj-raum-satz">' + esc((e.von_name || "Jemand") + " lädt dich in „" + (e.name || p.name) + "“ ein, als " + rolleName(e.rolle) + ". Nimmst du an, ist das dein Raum für " + p.name + ". Lehnst du ab, kannst du einen eigenen anlegen oder woanders anfragen.") + "</div>" + blattFuss(ja + nein, nein + ja));
      return;
    }
    var weg = '<button type="button" class="btn-ghost btn-danger" data-action="prj-anfrage-weg" data-p="' + esc(e.projekt) + '">Anfrage zurückziehen</button>';
    UI.openSheet(raumKopf(p) + '<div class="sheet-sub prj-raum-satz">' + esc("Deine Anfrage an „" + (e.name || p.name) + "“" + (e.inhaber_name ? " (Inhaber " + e.inhaber_name + ")" : "") + " wartet. Erst wenn der Inhaber oder ein Chef annimmt, bist du dabei.") + '</div><p class="sub prj-raum-hilfe">' + esc("Solange sie wartet, legst du für " + p.name + " keinen eigenen Raum an und fragst nirgends sonst an.") + "</p>" + blattFuss(fertig + weg, weg + fertig));
  }
  var raumLegtAn = {};
  function raumSofort(p) {
    if (raumLegtAn[p.id]) {
      return;
    }
    raumLegtAn[p.id] = true;
    UI.toast("Dein Raum für " + p.name + " wird angelegt …");
    call("projekt_anlegen", {
      programm: p.id,
      name: p.name
    }).then(function(j) {
      delete raumLegtAn[p.id];
      uebersicht = null;
      UI.toast("Raum angelegt. Hier verteilst du Aufgaben.");
      location.hash = "#/projekte?p=" + j.projekt.id;
      auffrischen(j.projekt.id);
    }, function(err) {
      delete raumLegtAn[p.id];
      if (err && err.daten && err.daten.code === "programm_schon") {
        ladeUebersicht(zeichnenBald);
        return;
      }
      raumBlatt(p);
      if (!raumKommt(err)) {
        agFehler(err && err.daten && err.daten.error || "Der Raum ließ sich gerade nicht anlegen.");
      } else {
        agFehler(RAUM_KOMMT);
      }
    });
  }
  function raumBlatt(p) {
    var los = '<button type="button" class="btn" id="prj-raum-los" data-action="prj-raum-los" data-prog="' + esc(p.id) + '" data-w="eigen">Raum anlegen</button>';
    var abbrechen = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
    UI.openSheet(raumKopf(p) + '<div class="sheet-sub prj-raum-satz">Je Programm hast du genau einen Projekt-Raum: deinen eigenen oder den von jemand anderem. Was du hier wählst, gilt, bis du wieder austrittst.</div><div class="seg-row n-segment prj-raum-wahl" role="group" aria-label="Wie du zu deinem Raum kommst"><button type="button" class="seg active" aria-pressed="true" data-action="prj-raum-weg" data-w="eigen">Eigener Raum</button><button type="button" class="seg" aria-pressed="false" data-action="prj-raum-weg" data-w="beitreten">Bei jemandem beitreten</button></div><div class="prj-raum-teil" id="prj-raum-eigen"><label class="fld" for="prj-raum-name">Name des Raums</label><input type="text" id="prj-raum-name" maxlength="80" autocomplete="off" value="' + esc(p.name) + '"><p class="sub prj-raum-hilfe">Du wirst Inhaber, lädst Leute ein und verteilst Aufgaben.</p></div><div class="prj-raum-teil" id="prj-raum-beitreten" hidden><label class="fld" for="prj-raum-adresse">COMMONS-Adresse des Inhabers oder eines Chefs</label>' + UI.adressEndung('<input type="text" id="prj-raum-adresse" data-adressfeld maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="' + esc(UI.adressPlatzhalter("name@" + Api.mailDomain)) + '">') + UI.adressHilfe("prj-raum-adresse") + '<p class="sub prj-raum-hilfe">Der Inhaber oder ein Chef muss deine Anfrage annehmen; erst dann bist du dabei, als Mitarbeiter.</p></div>' + blattFuss(los + abbrechen, abbrechen + los));
  }
  function anfragenKarte(d, pid) {
    var anf = Array.isArray(d.anfragen) ? d.anfragen.filter(function(a) {
      return a && /^[0-9a-f-]{36}$/i.test(String(a.person || ""));
    }) : [];
    if (!anf.length) {
      return "";
    }
    return '<div class="card prj-anfragen"><h3>Anfragen (' + anf.length + ')</h3><p class="sub prj-anfragen-satz">Wer angenommen wird, ist als Mitarbeiter dabei und sieht alle Aufgaben des Projekts.</p>' + anf.map(function(a) {
      var nm = a.name || "Gelöschtes Konto";
      return '<div class="prj-mitglied prj-anfrage">' + UI.avatar(nm, "#60a5fa") + '<div class="prj-mitglied-text"><span class="one-line">' + esc(nm) + '</span><span class="sub one-line">' + esc((a.handle ? a.handle + "@" + Api.mailDomain + " · " : "") + "möchte dazu") + '</span></div><div class="btn-row prj-anfrage-knoepfe"><button type="button" class="btn-ghost btn-small" data-action="prj-anfrage" data-p="' + esc(pid) + '" data-person="' + esc(a.person) + '" data-ja="0" aria-label="' + esc("Anfrage von " + nm + " ablehnen") + '">Ablehnen</button><button type="button" class="btn btn-small" data-action="prj-anfrage" data-p="' + esc(pid) + '" data-person="' + esc(a.person) + '" data-ja="1" aria-label="' + esc("Anfrage von " + nm + " annehmen") + '">Annehmen</button></div></div>';
    }).join("") + "</div>";
  }
  function anfrageAntworten(el, pid, person, ja) {
    warte(el);
    call("projekt_anfrage_antworten", {
      projekt: pid,
      person: person,
      annehmen: ja
    }).then(function() {
      if (UI.sheetOpen()) {
        UI.closeSheet();
      }
      UI.toast(ja ? "Angenommen: die Person ist jetzt dabei." : "Anfrage abgelehnt.");
      auffrischen(pid);
    }, function(err) {
      schief(el, err);
      auffrischen(pid);
    });
  }
  function renderProjekt(pid, still) {
    if (!still || Date.now() - (projAm[pid] || 0) > NEU_NACH_MS) {
      ladeProjekt(pid, zeichnenBald);
    }
    if (!still || Date.now() - (listenAm[pid] || 0) > NEU_NACH_MS) {
      ladeListen(pid, zeichnenBald);
    }
    slLesen();
    var d = projekte[pid];
    var st = projStand[pid];
    var zurueck = '<button type="button" class="btn-ghost btn-small prj-zurueck" data-action="prj-alle">‹ Alle Projekte</button>';
    if (!d) {
      if (st && st !== "laeuft") {
        var weg = /gibt es nicht|nicht dabei|nicht mehr/i.test(st);
        schreiben(zurueck + UI.head("Projekt", weg ? "Projekt nicht gefunden" : "Projekt nicht erreichbar") + stoerung(weg ? "Dieses Projekt gibt es nicht, oder du bist nicht dabei." : "Das Projekt ließ sich gerade nicht laden.", weg ? "Entweder stimmt der Link nicht, oder du bist nicht oder nicht mehr Mitglied." : grundSatz(st), weg ? [ "Zu allen Projekten wechseln und dort wählen.", "Fehlt es dort, frag den Inhaber nach einer neuen Einladung." ] : [ "Kurz warten und „Noch einmal“ tippen.", "Hilft das nicht, die Verbindung prüfen." ], (weg ? "" : '<button type="button" class="btn-ghost btn-small" data-action="aufg-neu-laden">Noch einmal</button>') + '<button type="button" class="btn-ghost btn-small" data-action="prj-alle">Zu allen Projekten</button>'));
        return;
      }
      schreiben(zurueck + UI.head("Projekt", "…") + laedtHtml("Wird geholt …", 4));
      return;
    }
    var darf = d.rolle === "inhaber" || d.rolle === "chef";
    var knoepfe = (darf ? '<button type="button" class="btn" data-action="ag-neu" data-p="' + esc(pid) + '">Aufgabe geben</button><button type="button" class="btn-ghost" data-action="prj-einladen" data-p="' + esc(pid) + '">Einladen</button>' : "") + '<button type="button" class="btn-ghost prj-mehr" data-action="prj-menue" data-p="' + esc(pid) + '" aria-label="Mehr">···</button>';
    var ich = Api.profile ? Api.profile.id : "";
    var alle = d.aufgaben || [];
    var offenAlle = 0, offenMir = 0, erledigtAlle = 0;
    alle.forEach(function(a) {
      a.zuteilungen.forEach(function(z) {
        if (z.stand === "offen") {
          offenAlle++;
          if (z.person === ich) {
            offenMir++;
          }
        } else {
          erledigtAlle++;
        }
      });
    });
    var leiste = '<div class="prj-zahlen">' + zahl("Offen", offenAlle, offenAlle ? "blau" : "gruen") + zahl("Für dich", offenMir, offenMir ? "blau" : "gruen") + zahl("Erledigt", erledigtAlle, "") + zahl("Personen", (d.mitglieder || []).filter(function(m) {
      return m.stand === "dabei";
    }).length, "") + "</div>";
    var SICHT = [ [ "offen", "Offen" ], [ "meine", "Meine" ], [ "erledigt", "Erledigt" ], [ "alle", "Alle" ], [ "listen", "Listen" ] ];
    var nListen = listenOffen(pid);
    var seg = '<div class="seg-row prj-sicht">' + SICHT.map(function(s) {
      return '<button type="button" class="seg' + (ansicht === s[0] ? " active" : "") + '" data-action="prj-sicht" data-w="' + s[0] + '">' + s[1] + (s[0] === "listen" && nListen ? ' <span class="sl-seg-zahl">' + nListen + "</span>" : "") + "</button>";
    }).join("") + "</div>";
    schreiben(zurueck + UI.head(rolleName(d.rolle) + " in diesem Projekt", d.projekt.name, '<div class="prj-kopf-knoepfe">' + knoepfe + "</div>") + (d.projekt.beschreibung ? '<p class="prj-beschreibung">' + esc(d.projekt.beschreibung) + "</p>" : "") + (d.projekt.programm && UI.programmRaum(d.projekt.programm) ? '<p class="sub prj-raum-marke">Raum für ' + esc(UI.programmRaum(d.projekt.programm).name) + "</p>" : "") + anfragenKarte(d, pid) + leiste + '<div class="prj-zwei"><div class="prj-aufgaben">' + seg + (ansicht === "listen" ? listenSicht(pid) : aufgabenListe(d, ich)) + '</div><div class="card prj-mitglieder"><h3>Mitglieder</h3>' + mitgliederListe(d, ich, pid) + "</div></div>");
    slFokusZurueck();
  }
  function slIchMuss(l) {
    return l.ich_muss !== false;
  }
  function slN(l) {
    return typeof l.erlediger_zahl === "number" ? l.erlediger_zahl : Number(l.empfaenger || 0);
  }
  function slFertig(x, l) {
    return slIchMuss(l) ? !!x.erledigt_ich : !!x.erledigt_alle;
  }
  function vorname(n) {
    return String(n || "?").split(" ")[0];
  }
  function standText(n, erledigt, eine) {
    var namen = (erledigt || []).map(function(m) {
      return vorname(m.name);
    });
    if (!n) {
      return "Gerade muss das niemand abhaken";
    }
    if (n === 1) {
      var wer = eine && eine.name ? vorname(eine.name) : namen[0] || "Die Person";
      return namen.length ? wer + " hat es erledigt" : wer + ": noch offen";
    }
    if (namen.length >= n) {
      return "Von allen erledigt";
    }
    return namen.length + " von " + n + " erledigt" + (namen.length && namen.length <= 3 ? ": " + namen.join(", ") : "");
  }
  function standZeichen(n, k, text) {
    var fertig = n > 0 && k >= n;
    var anteil = n > 0 ? Math.max(0, Math.min(100, Math.round(k / n * 100))) : 0;
    return '<span class="sl-stand' + (fertig ? " fertig" : "") + '" role="img" aria-label="' + esc(text) + '" title="' + esc(text) + '" style="--anteil:' + anteil + '"></span>';
  }
  function listenOffen(pid) {
    var L = listen[pid];
    if (!L) {
      return 0;
    }
    var n = 0;
    L.listen.forEach(function(l) {
      if (!slIchMuss(l)) {
        return;
      }
      l.punkte.forEach(function(x) {
        if (!x.erledigt_ich && !x.neu) {
          n++;
        }
      });
    });
    return n;
  }
  function listenSicht(pid) {
    var L = listen[pid], st = listenStand[pid];
    if (!L) {
      if (st && st !== "laeuft") {
        return '<div class="card prj-leer sl-leer"><p class="sub">' + esc(st) + '</p><button type="button" class="btn-ghost btn-small" data-action="aufg-sl-nochmal" data-p="' + esc(pid) + '">Noch einmal</button></div>';
      }
      return '<div class="card prj-leer sl-leer sl-laedt">' + laedtHtml("Listen werden geholt …", 3) + "</div>";
    }
    var neu = '<button type="button" class="btn-ghost btn-small sl-neu-liste" data-action="aufg-sl-neu" data-p="' + esc(pid) + '">+ Neue Liste</button>';
    var feld = '<div class="card sl-schnell-karte">' + schnellFeld({
      modus: "projekt",
      pid: pid
    }) + "</div>";
    if (!L.listen.length) {
      return feld + '<div class="card prj-leer sl-leer"><p class="sub">Noch keine Liste. Schreib oben einfach los: dein erster Punkt landet in „Meine Liste“, mit „@Name“ oder „@alle“ in einer Liste für diese Leute. Oder leg eine Liste selbst an.</p><button type="button" class="btn-ghost" data-action="aufg-sl-neu" data-p="' + esc(pid) + '">Liste anlegen</button></div>';
    }
    return feld + '<div class="sl-leiste">' + neu + "</div>" + L.listen.map(function(l) {
      return listeKarte(l, pid);
    }).join("");
  }
  function fuerText(l) {
    if (l.fuer === "ich") {
      return "Nur ich";
    }
    var ich = Api.profile ? Api.profile.id : "";
    var mit = l.ich_mit !== false;
    var eigen = !!l.von && l.von === ich;
    if (l.fuer === "alle") {
      return eigen && mit ? "Alle und ich" : "Alle";
    }
    if (!eigen) {
      var n = slN(l);
      return n <= 1 ? "Nur du" : n + " Personen";
    }
    var leute = l.leute || [];
    if (!leute.length) {
      return mit ? "Nur ich" : "Niemand";
    }
    var basis = leute.length === 1 ? vorname(leute[0].name) : leute.length + " Personen";
    return mit ? basis + " und ich" : basis;
  }
  function fuerTitel(l) {
    if (l.fuer === "ich") {
      return "Nur wer sie angelegt hat, sieht sie.";
    }
    var ich = Api.profile ? Api.profile.id : "";
    var mit = l.ich_mit !== false;
    var wer = (l.leute || []).map(function(m) {
      return m.name;
    }).join(", ");
    if (l.von && l.von === ich) {
      if (l.fuer === "alle") {
        return mit ? "Alle im Projekt haken ab, du auch." : "Alle im Projekt außer dir haken ab. Du siehst, wer fertig ist.";
      }
      return "Abhaken: " + (wer || "niemand") + (mit ? " und du" : "") + ".";
    }
    return "Angelegt von " + (l.von_name || "jemandem") + (l.fuer === "auswahl" && wer ? ". Mit " + wer : "") + ".";
  }
  function listeKarte(l, pid) {
    var offen = l.punkte.filter(function(x) {
      return !slFertig(x, l);
    }).sort(function(x, y) {
      var a = slMs(x), b = slMs(y);
      return a === b ? x.erstellt_am < y.erstellt_am ? -1 : 1 : a < b ? -1 : 1;
    });
    var fertig = l.punkte.filter(function(x) {
      return slFertig(x, l);
    });
    var verteilt = !slIchMuss(l);
    return '<section class="card sl-liste' + (verteilt ? " sl-liste-verteilt" : "") + '" aria-label="' + esc("Liste " + l.name) + '"><div class="sl-kopf"><h3 class="sl-name">' + esc(l.name) + "</h3>" + (l.punkte.length ? '<span class="sl-offen' + (offen.length ? "" : " leer") + '">' + (offen.length ? offen.length + " offen" : "alles erledigt") + "</span>" : "") + '<span class="sl-fuer sl-fuer-' + esc(l.fuer) + '" title="' + esc(fuerTitel(l)) + '">' + esc(fuerText(l)) + "</span>" + (l.darf_aendern ? '<button type="button" class="prj-weg sl-menue" data-action="aufg-sl-liste" data-p="' + esc(pid) + '" data-liste="' + esc(l.id) + '" aria-label="' + esc("Liste " + l.name + " bearbeiten") + '" title="Liste bearbeiten">···</button>' : "") + "</div>" + (verteilt ? '<p class="sub sl-verteilt-satz">Verteilt: abhaken tun die anderen, du siehst, wer fertig ist.</p>' : "") + (offen.length ? '<div class="sl-punkte">' + offen.map(function(x) {
      return punktZeile(x, l, pid);
    }).join("") + "</div>" : !fertig.length ? '<p class="sub sl-nichts">Noch nichts eingetragen.</p>' : "") + (fertig.length ? '<details class="prj-erledigt sl-erledigt"><summary>Erledigt <span>' + fertig.length + "</span></summary>" + fertig.map(function(x) {
      return punktZeile(x, l, pid);
    }).join("") + wegKnopf(l, pid) + "</details>" : "") + schnellFeld({
      modus: "liste",
      liste: l,
      pid: pid
    }) + "</section>";
  }
  function wegKnopf(l, pid) {
    var n = l.punkte.filter(function(x) {
      return x.erledigt_alle;
    }).length;
    if (!l.darf_aendern || !n) {
      return "";
    }
    return '<div class="sl-weg"><button type="button" class="btn-ghost btn-small" data-action="aufg-sl-weg" data-p="' + esc(pid) + '" data-liste="' + esc(l.id) + '" data-n="' + n + '">' + (l.fuer === "ich" ? "Erledigte entfernen (" + n + ")" : "Von allen Erledigte entfernen (" + n + ")") + "</button></div>";
  }
  function punktZeile(x, l, pid) {
    var muss = slIchMuss(l);
    var an = slFertig(x, l);
    var ueber = !an && slUeber(x);
    var n = slN(l);
    var geteilt = l.fuer !== "ich" && (!muss || n > 1);
    var namen = (x.erledigt || []).map(function(m) {
      return vorname(m.name);
    });
    var werText = geteilt ? standText(n, x.erledigt || [], l.erlediger_eine) : "";
    var unter = (x.tag ? '<span class="sl-wann">' + esc(slWann(x)) + "</span>" : "") + (x.wiederholung ? '<span class="sl-wann sl-wieder">↻ ' + esc(slWiederWort(x.wiederholung)) + "</span>" : "") + (ueber && designNeu() ? '<span class="n-marke n-warn prj-ueber-marke">Überfällig</span>' : "") + (werText ? '<span class="sl-wer' + (n > 0 && namen.length >= n ? " fertig" : "") + '"' + (namen.length > 3 ? ' title="' + esc(namen.join(", ")) + '"' : "") + ">" + esc(werText) + "</span>" : "");
    var inhalt = '<span class="sl-text">' + esc(x.text) + "</span>" + (unter ? '<span class="sl-unter">' + unter + "</span>" : "");
    var links = muss ? '<button type="button" class="hakenfeld rund' + (an ? " an" : "") + '" data-action="aufg-sl-haken" data-punkt="' + esc(x.id) + '" data-p="' + esc(pid) + '" data-an="' + (an ? "0" : "1") + '" aria-pressed="' + an + '" aria-label="' + esc((an ? "Wieder öffnen: " : "Abhaken: ") + x.text) + '"' + (x.neu ? " disabled" : "") + "></button>" : standZeichen(n, namen.length, x.text + ": " + werText);
    return '<div class="sl-zeile' + (an ? " erledigt" : "") + (ueber ? " ueber" : "") + (x.neu ? " wartet" : "") + (muss ? "" : " verteilt") + '">' + links + (x.darf_aendern && !x.neu ? '<button type="button" class="sl-inhalt" data-action="aufg-sl-punkt" data-p="' + esc(pid) + '" data-liste="' + esc(l.id) + '" data-punkt="' + esc(x.id) + '" aria-label="' + esc("Punkt ändern: " + x.text) + '">' + inhalt + "</button>" : '<div class="sl-inhalt">' + inhalt + "</div>") + "</div>";
  }
  function slStand(id) {
    if (!slEingabe[id]) {
      slEingabe[id] = {
        text: "",
        fehler: "",
        unterwegs: 0,
        ohne: {},
        mich: null,
        alleKnopf: false,
        vorlauf: SL_VORLAUF_STANDARD,
        wieder: "",
        aktiv: null,
        caret: null,
        vorschlagZu: false,
        cfg: null
      };
    }
    return slEingabe[id];
  }
  function meinId() {
    return Api.profile ? Api.profile.id : "";
  }
  var SL_MERK = "commons.schnell.v1.";
  function merkLesen() {
    try {
      var k = meinId();
      if (!k || !window.localStorage) {
        return {};
      }
      var j = JSON.parse(localStorage.getItem(SL_MERK + k) || "{}");
      return j && typeof j === "object" ? j : {};
    } catch (e) {
      return {};
    }
  }
  function merkSchreiben(teil) {
    try {
      var k = meinId();
      if (!k || !window.localStorage) {
        return;
      }
      localStorage.setItem(SL_MERK + k, JSON.stringify(Object.assign(merkLesen(), teil)));
    } catch (e) {}
  }
  function feldKey(cfg) {
    return cfg.modus === "liste" ? cfg.liste.id : cfg.modus === "projekt" ? "p:" + cfg.pid : "start";
  }
  function feldDomId(key) {
    return "slf-" + String(key).replace(/[^a-z0-9-]/gi, "-");
  }
  var lokaleListen = [];
  function zielListen() {
    var basis = (meineSchnellListen || []).slice();
    var ich = meinId();
    Object.keys(listen).forEach(function(pid) {
      (listen[pid] && listen[pid].listen || []).forEach(function(l) {
        if (basis.some(function(x) {
          return x.id === l.id;
        })) {
          return;
        }
        basis.push({
          id: l.id,
          name: l.name,
          fuer: l.fuer,
          projekt: pid,
          eigen: !!l.von && l.von === ich,
          ich_mit: l.ich_mit !== false,
          leute: (l.leute || []).map(function(m) {
            return m.person;
          })
        });
      });
    });
    lokaleListen.forEach(function(l) {
      if (!basis.some(function(x) {
        return x.id === l.id;
      })) {
        basis.push(l);
      }
    });
    return basis;
  }
  function feldProjekte() {
    if (meineSchnellProjekte) {
      return meineSchnellProjekte;
    }
    return (uebersicht && uebersicht.projekte || []).map(function(p) {
      return {
        id: p.id,
        name: p.name,
        leute: null
      };
    });
  }
  function feldProjekt(key) {
    var c = slStand(key).cfg || {};
    if (c.modus === "liste" || c.modus === "projekt") {
      return c.pid;
    }
    var merk = merkLesen();
    return SchnellErkennung.projektWahl(feldProjekte(), merk.projekt, merk.liste, zielListen());
  }
  function feldLeute(pid) {
    var p = (meineSchnellProjekte || []).filter(function(x) {
      return x.id === pid;
    })[0];
    if (p && p.leute) {
      return p.leute;
    }
    var d = projekte[pid];
    return d ? (d.mitglieder || []).filter(function(m) {
      return m.stand === "dabei";
    }).map(function(m) {
      return {
        person: m.person,
        name: m.name,
        handle: m.handle || ""
      };
    }) : [];
  }
  function projektName(pid) {
    var p = feldProjekte().filter(function(x) {
      return x.id === pid;
    })[0];
    return p ? p.name : projekte[pid] && projekte[pid].projekt ? projekte[pid].projekt.name : "";
  }
  function feldAnalyse(key) {
    var e = slStand(key), c = e.cfg || {};
    var mitPersonen = c.modus !== "liste";
    return SchnellErkennung.erkennen(e.text, {
      leute: mitPersonen ? feldLeute(feldProjekt(key)) : [],
      ich: meinId(),
      ohne: e.ohne,
      personen: mitPersonen,
      caret: e.caret === null || e.caret === void 0 ? e.text.length : e.caret
    });
  }
  function feldWahl(key, r) {
    var e = slStand(key);
    var alle = r.alle || !!e.alleKnopf;
    var personen = r.personen.map(function(p) {
      return p.person;
    });
    var andere = alle || personen.length > 0;
    var ich = r.ich ? true : e.mich === true || e.mich === false ? e.mich : !andere;
    return {
      alle: alle,
      personen: personen,
      ich: ich,
      widerspruch: alle && personen.length > 0,
      niemand: !alle && !personen.length && !ich
    };
  }
  function feldZiel(key, r) {
    var e = slStand(key), c = e.cfg || {};
    if (c.modus === "liste") {
      return {
        listeId: c.listeId,
        name: c.listeName,
        projekt: c.pid,
        merken: c.listeFuer === "ich" && c.listeEigen
      };
    }
    var pid = feldProjekt(key);
    if (!pid) {
      return null;
    }
    var leute = feldLeute(pid), alleListen = zielListen();
    var w = feldWahl(key, r);
    if (w.widerspruch) {
      return {
        gesperrt: "„@alle“ und einzelne Personen zusammen geht nicht: bitte einen Chip wegtippen.",
        projekt: pid
      };
    }
    if (w.niemand) {
      return {
        gesperrt: "Für wen? Tippe „Mich“, „Alle“ oder eine Person.",
        projekt: pid
      };
    }
    var wahl = w.alle ? {
      art: "alle",
      ichMit: w.ich
    } : w.personen.length ? {
      art: "personen",
      personen: w.personen,
      ichMit: w.ich
    } : {
      art: "ich"
    };
    if (wahl.art !== "ich" && meineSchnellListen === null) {
      return {
        gesperrt: "Verteilen mit „@“ geht, sobald der Server auf dem neuen Stand ist. Ohne „@“ kommt der Punkt in deine Liste.",
        projekt: pid
      };
    }
    if (wahl.art === "ich") {
      var merk = merkLesen();
      var l = alleListen.filter(function(x) {
        return x.id === merk.liste && x.projekt === pid && x.fuer === "ich" && x.eigen;
      })[0];
      if (l) {
        return {
          listeId: l.id,
          name: l.name,
          projekt: pid,
          merken: true
        };
      }
    }
    var f = SchnellErkennung.zielFinden(alleListen, pid, wahl, leute);
    if (f) {
      return {
        listeId: f.id,
        name: f.name,
        projekt: pid,
        wahl: wahl,
        merken: wahl.art === "ich"
      };
    }
    return {
      listeId: null,
      name: SchnellErkennung.zielName(wahl, leute),
      projekt: pid,
      wahl: wahl,
      merken: wahl.art === "ich"
    };
  }
  function schnellFeld(cfg) {
    var key = feldKey(cfg), e = slStand(key), id = feldDomId(key);
    e.cfg = {
      modus: cfg.modus,
      pid: cfg.pid || "",
      listeId: cfg.liste ? cfg.liste.id : "",
      listeName: cfg.liste ? cfg.liste.name : "",
      listeFuer: cfg.liste ? cfg.liste.fuer : "",
      listeEigen: !!(cfg.liste && cfg.liste.von && cfg.liste.von === meinId())
    };
    var liste = cfg.modus === "liste";
    var titel = liste ? "Neuer Punkt in " + cfg.liste.name : "Was ist zu tun?";
    return '<div class="sl-feld sl-feld-' + cfg.modus + '" data-sl-feld="' + esc(key) + '"><div class="sl-feld-zeile"><input type="text" class="sl-feld-eingabe" id="' + id + '" data-sl-eingabe="' + esc(key) + '" maxlength="300" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" spellcheck="true" placeholder="' + (liste ? "Neuer Punkt" : "Was ist zu tun?") + '" aria-label="' + esc(titel) + '" aria-describedby="' + id + '-ziel"' + (liste ? "" : ' role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-vorschlag"') + ' value="' + esc(e.text) + '"><button type="button" class="btn sl-feld-los" data-action="aufg-sl-dazu" data-k="' + esc(key) + '" aria-label="' + esc(liste ? "Punkt eintragen" : "Eintragen") + '">' + (e.unterwegs ? "…" : "+") + '</button></div><div class="sl-feld-teile" data-sl-teile="' + esc(key) + '">' + feldTeile(key) + "</div></div>";
  }
  function chipText(f, r) {
    if (f.art === "tag") {
      return SchnellErkennung.tagText(f.tag);
    }
    if (f.art === "zeit") {
      return (r.tagExplizit ? "" : SchnellErkennung.tagText(r.tag) + " ") + f.zeit + " Uhr";
    }
    if (f.art === "alle") {
      return "Für alle";
    }
    if (f.art === "ich") {
      return "Für mich";
    }
    return "Für " + vorname(f.name);
  }
  function feldTeile(key) {
    var e = slStand(key), c = e.cfg || {}, id = feldDomId(key);
    var r = feldAnalyse(key);
    var liste = c.modus === "liste";
    var pid = feldProjekt(key);
    var html = "";
    var vs = [];
    if (!liste && r.offen && !e.vorschlagZu) {
      vs = SchnellErkennung.vorschlaege(r.offen.praefix, feldLeute(pid), meinId());
    }
    var fertigF = r.offen && r.funde.filter(function(f) {
      return f.start === r.offen.start;
    })[0];
    if (fertigF && vs.length === 1 && (vs[0].art === fertigF.art && (vs[0].art === "alle" || vs[0].art === "ich") || vs[0].person && vs[0].person === fertigF.person)) {
      vs = [];
    }
    e.vorschlaege = vs;
    var aktiv = e.aktiv !== null && e.aktiv !== void 0 && e.aktiv < vs.length ? e.aktiv : r.offen && r.offen.praefix ? 0 : -1;
    e.aktivEff = vs.length ? aktiv : -1;
    if (vs.length) {
      html += '<div class="sl-vorschlag" role="listbox" id="' + id + '-vorschlag" aria-label="Für wen?">' + vs.map(function(v, i) {
        return '<button type="button" role="option" id="' + id + "-v" + i + '" class="sl-vorschlag-eintrag' + (i === aktiv ? " aktiv" : "") + '" aria-selected="' + (i === aktiv) + '" data-action="aufg-sl-vorschlag" data-k="' + esc(key) + '" data-i="' + i + '"><span class="sl-vorschlag-name">' + (v.art === "alle" ? "Alle im Projekt" : v.art === "ich" ? "Ich selbst" : esc(v.name)) + "</span>" + (v.art === "alle" ? '<span class="sl-vorschlag-zusatz">@alle</span>' : v.art === "ich" ? '<span class="sl-vorschlag-zusatz">@ich</span>' : v.handle ? '<span class="sl-vorschlag-zusatz">@' + esc(v.handle) + "</span>" : "") + "</button>";
      }).join("") + "</div>";
    } else if (!liste && r.offen && r.offen.praefix && !e.vorschlagZu && !fertigF) {
      html += '<p class="sl-feld-hinweis">Niemand in diesem Projekt heißt so.</p>';
    }
    var gesehen = {};
    var chips = r.funde.filter(function(f) {
      if (gesehen[f.schluessel]) {
        return false;
      }
      gesehen[f.schluessel] = 1;
      return true;
    }).map(function(f) {
      var t = chipText(f, r);
      return '<button type="button" class="sl-chip sl-chip-' + f.art + '" data-action="aufg-sl-ohne" data-k="' + esc(key) + '" data-ohne="' + esc(f.schluessel) + '" aria-label="' + esc(t + " (erkannt aus „" + f.roh + "“). Tippen: nicht übernehmen") + '"><span>' + esc(t) + '</span><span class="sl-chip-x" aria-hidden="true">×</span></button>';
    });
    var zweifelZeigen = r.zweifel.filter(function(z2) {
      return z2 !== "fuer" || liste;
    });
    if (chips.length || zweifelZeigen.length) {
      html += '<div class="sl-chips" aria-label="Erkannt">' + chips.join("") + zweifelZeigen.map(function(z2) {
        return '<span class="sl-zweifel">' + (z2 === "tag" ? "Zwei Tage im Text, keiner wird genommen." : z2 === "zeit" ? "Zwei Uhrzeiten im Text, keine wird genommen." : "„@alle“ und Personen zusammen: einen Chip wegtippen.") + "</span>";
      }).join("") + "</div>";
    }
    if (!liste) {
      var pr = feldProjekte();
      var fw = feldWahl(key, r);
      var wahlAlle = fw.alle, wahlIch = fw.ich;
      var knopf = function(w, t, an) {
        return '<button type="button" class="chip sl-fuer-knopf' + (an ? " an" : "") + '" data-action="aufg-sl-fuerwahl" data-k="' + esc(key) + '" data-w="' + w + '" aria-pressed="' + an + '">' + t + "</button>";
      };
      html += '<div class="sl-steuer">' + (c.modus === "start" && pr.length > 1 ? '<label class="sl-steuer-zeile"><span class="sl-steuer-titel">Projekt</span><select class="sl-projekt-wahl" data-sl-projekt="' + esc(key) + '">' + pr.map(function(p) {
        return '<option value="' + esc(p.id) + '"' + (p.id === pid ? " selected" : "") + ">" + esc(p.name) + "</option>";
      }).join("") + "</select></label>" : "") + '<div class="sl-steuer-zeile" role="group" aria-label="Für wen"><span class="sl-steuer-titel" aria-hidden="true">Für</span>' + knopf("ich", "Mich", wahlIch) + knopf("alle", "Alle", wahlAlle) + '<button type="button" class="chip sl-fuer-knopf' + (r.personen.length ? " an" : "") + '" data-action="aufg-sl-feldperson" data-k="' + esc(key) + '" aria-pressed="' + (r.personen.length > 0) + '">' + (r.personen.length ? esc(r.personen.map(function(p) {
        return vorname(p.name);
      }).join(", ")) : "Person …") + "</button></div></div>";
    }
    if (r.tag) {
      html += '<label class="sl-erinnerung-zeile"><span>Erinnerung</span><select class="sl-erinnerung" data-sl-vorlauf="' + esc(key) + '">' + SL_VORLAUF.map(function(o) {
        return '<option value="' + o[0] + '"' + (String(e.vorlauf) === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>";
      }).join("") + "</select></label>";
    }
    if (kannWiederholen && (r.text || r.tag || e.wieder)) {
      html += '<label class="sl-erinnerung-zeile"><span>Wiederholen</span><select class="sl-erinnerung" data-sl-wieder="' + esc(key) + '">' + slWiederOptionen(e.wieder) + "</select></label>";
    }
    var zeile = "";
    if (e.fehler) {
      zeile = '<span class="sl-fehler" role="alert">' + esc(e.fehler) + "</span>";
    } else if (!liste) {
      var z = feldZiel(key, r);
      if (!z) {
        zeile = "Für schnelle Punkte brauchst du ein Projekt.";
      } else if (z.gesperrt) {
        zeile = '<span class="sl-gesperrt">' + esc(z.gesperrt) + "</span>";
      } else {
        var pn = projektName(z.projekt);
        zeile = "Kommt in: <b>" + esc((c.modus === "start" && pn ? pn + " · " : "") + z.name) + "</b>" + (z.listeId ? "" : " (wird angelegt)");
      }
    }
    html += '<p class="sl-ziel" id="' + id + '-ziel">' + zeile + "</p>";
    if (!liste && !e.text && !e.fehler) {
      html += '<p class="sl-tipp">Einfach dazuschreiben: „morgen 15 Uhr“, „Freitag“, „@Name“, „@alle“, mit „@ich“ machst du selbst mit.</p>';
    }
    return html;
  }
  function feldAktualisieren(key) {
    var box = document.querySelector('[data-sl-teile="' + key.replace(/"/g, "") + '"]');
    if (box) {
      box.innerHTML = feldTeile(key);
    }
    var e = slStand(key), id = feldDomId(key);
    var f = document.getElementById(id);
    if (f && f.getAttribute("role") === "combobox") {
      var offen = !!(e.vorschlaege && e.vorschlaege.length);
      f.setAttribute("aria-expanded", String(offen));
      if (offen && e.aktivEff >= 0) {
        f.setAttribute("aria-activedescendant", id + "-v" + e.aktivEff);
      } else {
        f.removeAttribute("aria-activedescendant");
      }
    }
    var k = document.querySelector('[data-sl-feld="' + key.replace(/"/g, "") + '"] .sl-feld-los');
    if (k) {
      k.textContent = e.unterwegs ? "…" : "+";
    }
  }
  function feldFokus(key, ende) {
    var f = document.getElementById(feldDomId(key));
    if (!f) {
      return;
    }
    try {
      f.focus();
      if (typeof ende === "number" && f.setSelectionRange) {
        f.setSelectionRange(ende, ende);
      }
    } catch (e) {}
  }
  function vorschlagNehmen(key, i) {
    var e = slStand(key), v = (e.vorschlaege || [])[i];
    var r = feldAnalyse(key);
    if (!v || !r.offen) {
      return;
    }
    var mk = v.art === "alle" ? "alle" : v.art === "ich" ? "ich" : SchnellErkennung.marke(v, feldLeute(feldProjekt(key)));
    var davor = e.text.slice(0, r.offen.start), danach = e.text.slice(r.offen.ende).replace(/^\s+/, "");
    e.text = davor + "@" + mk + " " + danach;
    e.caret = (davor + "@" + mk + " ").length;
    e.aktiv = null;
    e.fehler = "";
    var f = document.getElementById(feldDomId(key));
    if (f) {
      f.value = e.text;
    }
    feldAktualisieren(key);
    feldFokus(key, e.caret);
  }
  function zielListeAnlegen(ziel) {
    var w = ziel.wahl;
    var f = SchnellErkennung.zielFinden(zielListen(), ziel.projekt, w, feldLeute(ziel.projekt));
    if (f) {
      return Promise.resolve({
        id: f.id,
        name: f.name,
        neu: false
      });
    }
    var daten = {
      projekt: ziel.projekt,
      name: SchnellErkennung.zielName(w, feldLeute(ziel.projekt)),
      fuer: w.art === "ich" ? "ich" : w.art === "alle" ? "alle" : "auswahl"
    };
    if (daten.fuer !== "ich") {
      daten.ich_mit = !!w.ichMit;
    }
    if (daten.fuer === "auswahl") {
      daten.leute = w.personen.slice();
    }
    return call("schnell_liste_anlegen", daten).then(function(j) {
      var id = j && j.liste && j.liste.id;
      if (!id) {
        throw new Error("Die Liste ließ sich nicht anlegen.");
      }
      lokaleListen.push({
        id: id,
        name: daten.name,
        fuer: daten.fuer,
        projekt: ziel.projekt,
        projekt_name: projektName(ziel.projekt),
        eigen: true,
        ich_mit: daten.fuer === "ich" ? true : !!w.ichMit,
        leute: daten.leute || []
      });
      return {
        id: id,
        name: daten.name,
        neu: true
      };
    }, function(err) {
      var msg = err && err.message ? err.message : "";
      if (/Höchstens \d+ Listen/.test(msg)) {
        throw new Error("In diesem Projekt sind schon " + (msg.match(/\d+/) || [ "30" ])[0] + " Listen, „" + daten.name + "“ hat keinen Platz mehr. Lösch im Projekt eine Liste, die du nicht mehr brauchst.");
      }
      throw err;
    });
  }
  var feldKette = Promise.resolve();
  var feldRunde = 0;
  function feldSenden(key) {
    var e = slStand(key), c = e.cfg || {};
    var runde = feldRunde;
    var f = document.getElementById(feldDomId(key));
    if (f) {
      e.text = f.value;
    }
    var r = feldAnalyse(key);
    if (!r.text) {
      if (r.funde.length) {
        e.fehler = "Was ist zu tun? Bitte noch ein paar Worte dazu.";
        feldAktualisieren(key);
      }
      feldFokus(key);
      return;
    }
    if (r.text.length > 300) {
      e.fehler = "Höchstens 300 Zeichen.";
      feldAktualisieren(key);
      return;
    }
    var ziel = feldZiel(key, r);
    if (!ziel) {
      e.fehler = "Leg zuerst ein Projekt an, dann geht es hier los.";
      feldAktualisieren(key);
      return;
    }
    if (ziel.gesperrt) {
      e.fehler = ziel.gesperrt;
      feldAktualisieren(key);
      feldFokus(key);
      return;
    }
    var daten = {
      text: r.text
    };
    if (r.tag) {
      daten.tag = r.tag;
      daten.zeit = r.zeit || "";
      daten.vorlauf = e.vorlauf === "keine" ? "keine" : Number(e.vorlauf || SL_VORLAUF_STANDARD);
    }
    if (kannWiederholen && e.wieder) {
      daten.wiederholung = Number(e.wieder);
    }
    var vorher = {
      text: e.text,
      ohne: e.ohne,
      mich: e.mich,
      alleKnopf: e.alleKnopf,
      vorlauf: e.vorlauf,
      wieder: e.wieder
    };
    var L = listen[c.pid], lv = c.modus === "liste" && L ? L.listen.filter(function(x) {
      return x.id === c.listeId;
    })[0] : null;
    var vorlaeufig = null;
    if (lv) {
      vorlaeufig = {
        id: "neu-" + Date.now(),
        wiederholung: daten.wiederholung || null,
        text: r.text,
        tag: r.tag || null,
        zeit: r.zeit || null,
        mit_uhrzeit: !!r.zeit,
        erledigt_ich: false,
        erledigt: [],
        neu: true,
        faellig: r.tag ? new Date(r.tag + "T" + (r.zeit || SL_NUR_TAG_UHR) + ":00").toISOString() : null,
        erstellt_am: (new Date).toISOString()
      };
      lv.punkte.push(vorlaeufig);
    }
    e.text = "";
    e.ohne = {};
    e.mich = null;
    e.alleKnopf = false;
    e.caret = null;
    e.aktiv = null;
    e.fehler = "";
    e.vorschlagZu = false;
    e.vorlauf = SL_VORLAUF_STANDARD;
    e.wieder = "";
    e.unterwegs = (e.unterwegs || 0) + 1;
    if (f) {
      f.value = "";
    }
    if (lv) {
      slFokus = {
        id: feldDomId(key),
        ende: 0
      };
      render(true);
    } else {
      feldAktualisieren(key);
    }
    var kette = feldKette.then(function() {
      return ziel.listeId ? {
        id: ziel.listeId,
        name: ziel.name,
        neu: false
      } : zielListeAnlegen(ziel);
    }).then(function(l) {
      daten.liste = l.id;
      return call("schnell_punkt_anlegen", daten).then(function() {
        return l;
      });
    });
    feldKette = kette.catch(function() {});
    kette.then(function(l) {
      if (runde !== feldRunde) {
        return;
      }
      e.unterwegs = Math.max(0, (e.unterwegs || 1) - 1);
      if (ziel.merken) {
        merkSchreiben({
          liste: l.id,
          projekt: ziel.projekt
        });
      }
      var wem = ziel.wahl && ziel.wahl.art === "alle" ? "An alle verteilt" : ziel.wahl && ziel.wahl.art === "personen" ? "An " + r.personen.map(function(p) {
        return vorname(p.name);
      }).join(", ") + " verteilt" : "Eingetragen";
      UI.toast(wem + " (" + l.name + ")" + (l.neu ? ", Liste neu angelegt." : "."));
      feldAktualisieren(key);
      if (listen[ziel.projekt]) {
        ladeListen(ziel.projekt, zeichnenBald, true);
      }
      ladeMeine(null, true);
    }, function(err) {
      if (runde !== feldRunde) {
        return;
      }
      e.unterwegs = Math.max(0, (e.unterwegs || 1) - 1);
      if (vorlaeufig && lv) {
        lv.punkte = lv.punkte.filter(function(x) {
          return x !== vorlaeufig;
        });
      }
      var jetztFeld = document.getElementById(feldDomId(key));
      if (!e.text && !(jetztFeld && jetztFeld.value)) {
        e.text = vorher.text;
        e.ohne = vorher.ohne;
        e.mich = vorher.mich;
        e.alleKnopf = vorher.alleKnopf;
        e.vorlauf = vorher.vorlauf;
        e.wieder = vorher.wieder;
        if (jetztFeld) {
          jetztFeld.value = vorher.text;
        }
      }
      e.fehler = err && err.message ? err.message : "Der Punkt ließ sich nicht speichern.";
      if (lv) {
        zeichnenBald();
      }
      feldAktualisieren(key);
    });
  }
  function slLesen() {
    var akt = document.activeElement;
    Array.prototype.forEach.call(document.querySelectorAll("[data-sl-eingabe]"), function(f) {
      var st = slStand(f.getAttribute("data-sl-eingabe"));
      st.text = f.value;
      if (f === akt) {
        slFokus = {
          id: f.id,
          ende: f.selectionEnd
        };
        st.caret = f.selectionEnd;
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-sl-vorlauf]"), function(f) {
      slStand(f.getAttribute("data-sl-vorlauf")).vorlauf = f.value;
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-sl-wieder]"), function(f) {
      slStand(f.getAttribute("data-sl-wieder")).wieder = f.value;
    });
  }
  function slFokusZurueck() {
    if (!slFokus) {
      return;
    }
    var f = document.getElementById(slFokus.id);
    var ende = slFokus.ende;
    slFokus = null;
    if (!f || document.activeElement === f) {
      return;
    }
    try {
      f.focus();
      if (ende !== null && f.setSelectionRange) {
        f.setSelectionRange(ende, ende);
      }
    } catch (e) {}
  }
  function feldImWidgetAktiv() {
    var a = document.activeElement;
    return !!(a && a.closest && a.closest("[data-aufg-widget] [data-sl-feld]"));
  }
  var rueckWecker = null;
  function rueckWeg() {
    if (rueckWecker) {
      clearTimeout(rueckWecker);
      rueckWecker = null;
    }
    var el = document.getElementById("sl-rueck");
    if (el) {
      el.classList.remove("show");
      var k = el.querySelector("button");
      if (k) {
        k.onclick = null;
      }
    }
  }
  function rueckgaengig(text, fn) {
    var el = document.getElementById("sl-rueck");
    if (!el) {
      el = document.createElement("div");
      el.id = "sl-rueck";
      el.className = "sl-rueck";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    var weg = function() {
      el.classList.remove("show");
    };
    el.innerHTML = '<span class="sl-rueck-text">' + esc(text) + '</span><button type="button" class="sl-rueck-knopf">Rückgängig</button>';
    el.querySelector("button").onclick = function() {
      if (rueckWecker) {
        clearTimeout(rueckWecker);
      }
      weg();
      fn();
    };
    el.classList.add("show");
    if (rueckWecker) {
      clearTimeout(rueckWecker);
    }
    rueckWecker = setTimeout(weg, 6e3);
  }
  function slSetzen(punkt, pid, an) {
    var L = listen[pid];
    var ich = meinId();
    if (L) {
      L.listen.forEach(function(l) {
        l.punkte.forEach(function(x) {
          if (x.id !== punkt) {
            return;
          }
          x.erledigt_ich = an;
          x.erledigt = (x.erledigt || []).filter(function(m) {
            return m.person !== ich;
          });
          if (an) {
            x.erledigt.push({
              person: ich,
              name: "Du"
            });
          }
        });
      });
    }
    meineSchnell.forEach(function(x) {
      if (x.punkt === punkt) {
        x.lokalErledigt = an;
      }
    });
  }
  function punktText(punkt, pid) {
    var x = meineSchnell.filter(function(y) {
      return y.punkt === punkt;
    })[0];
    if (x) {
      return x.text;
    }
    var t = "";
    (listen[pid] && listen[pid].listen || []).forEach(function(l) {
      l.punkte.forEach(function(y) {
        if (y.id === punkt) {
          t = y.text;
        }
      });
    });
    return t;
  }
  function slHakenSetzen(punkt, pid, an, el) {
    var zeile = el && el.closest ? el.closest(".sl-zeile, .aufg-zeile") : null;
    var stellen = function(wert) {
      if (!el) {
        return;
      }
      el.classList.toggle("an", wert);
      el.setAttribute("data-an", wert ? "0" : "1");
      el.setAttribute("aria-pressed", String(wert));
      if (zeile) {
        zeile.classList.toggle("erledigt", wert);
        zeile.classList.toggle("ueber", false);
      }
    };
    var text = punktText(punkt, pid);
    var runde = feldRunde;
    stellen(an);
    slSetzen(punkt, pid, an);
    kopfZahl();
    if (el) {
      el.disabled = true;
    }
    if (!el) {
      zeichnenBald();
      widgetsNeu();
    }
    call("schnell_erledigt", {
      punkt: punkt,
      an: an
    }).then(function() {
      if (el) {
        el.disabled = false;
      }
      if (runde !== feldRunde) {
        return;
      }
      if (listen[pid]) {
        ladeListen(pid, zeichnenBald, true);
      }
      ladeMeine(zeichnenBald, true);
      if (an) {
        rueckgaengig("Erledigt: " + (text || "Punkt"), function() {
          slHakenSetzen(punkt, pid, false, null);
        });
      }
    }, function(err) {
      if (el) {
        el.disabled = false;
      }
      stellen(!an);
      slSetzen(punkt, pid, !an);
      kopfZahl();
      zeichnenBald();
      widgetsNeu();
      UI.toast((an ? "Abhaken ging nicht: " : "Zurücknehmen ging nicht: ") + (err && err.message ? err.message : "keine Verbindung."));
    });
  }
  function slHaken(el) {
    var punkt = el.getAttribute("data-punkt"), pid = el.getAttribute("data-p");
    if (!punkt || el.disabled) {
      return;
    }
    slHakenSetzen(punkt, pid, el.getAttribute("data-an") === "1", el);
  }
  function personenChips(personen, gewaehlt, aktion) {
    return personen.map(function(m) {
      var an = gewaehlt.indexOf(m.person) >= 0;
      return '<button type="button" class="chip' + (an ? " an" : "") + '" data-action="' + aktion + '" data-person="' + esc(m.person) + '" aria-pressed="' + an + '">' + esc(m.name) + "</button>";
    }).join("");
  }
  function slListeBlatt(pid, listeId) {
    var d = projekte[pid];
    if (!d) {
      UI.toast("Das Projekt wird noch geholt. Gleich noch einmal.");
      ladeProjekt(pid, zeichnenBald);
      return;
    }
    var l = listeId && listen[pid] ? listen[pid].listen.filter(function(x) {
      return x.id === listeId;
    })[0] : null;
    if (listeId && !l) {
      return;
    }
    slEntwurf = {
      projekt: pid,
      liste: l ? l.id : null,
      von: l ? l.von : Api.profile ? Api.profile.id : "",
      name: l ? l.name : "",
      fuer: l ? l.fuer : "alle",
      leute: l ? (l.leute || []).map(function(m) {
        return m.person;
      }) : [],
      laeuft: false,
      ichMit: l ? l.fuer === "ich" ? false : l.ich_mit !== false : false,
      fuerAlt: l ? l.fuer : "",
      leuteAlt: l ? (l.leute || []).map(function(m) {
        return m.person;
      }).sort().join(",") : ""
    };
    slBlattZeichnen();
    var f = document.getElementById("sl-name");
    if (f && !l) {
      f.focus();
    }
  }
  function slBlattLesen() {
    var f = document.getElementById("sl-name");
    if (slEntwurf && f) {
      slEntwurf.name = f.value;
    }
  }
  function slBlattZeichnen() {
    var e = slEntwurf;
    var d = e && projekte[e.projekt];
    if (!d) {
      return;
    }
    var andere = (d.mitglieder || []).filter(function(m) {
      return m.stand === "dabei" && m.person !== e.von;
    });
    var FUER = [ [ "ich", "Nur ich" ], [ "alle", "Alle" ], [ "auswahl", "Bestimmte Personen" ] ];
    var selbst = !e.von || Api.profile && e.von === Api.profile.id;
    var ersteller = selbst ? "" : ((d.mitglieder || []).filter(function(m) {
      return m.person === e.von;
    })[0] || {}).name || "Wer sie angelegt hat";
    var mitText = selbst ? "Ich mache auch mit" : vorname(ersteller) + " macht auch mit";
    var erkl = e.fuer === "ich" ? "Nur du siehst sie und hakst ab." : e.fuer === "alle" ? e.ichMit ? "Alle im Projekt sehen sie und haken für sich ab, " + (selbst ? "du auch" : "auch " + vorname(ersteller)) + ". Wer später dazukommt, ist dabei." : "Alle im Projekt außer " + (selbst ? "dir" : vorname(ersteller)) + " haken für sich ab, auch wer später dazukommt. " + (selbst ? "Du siehst" : vorname(ersteller) + " sieht") + " in „Meine Aufgaben“, wer fertig ist." : e.ichMit ? "Die gewählten Personen und " + (selbst ? "du" : vorname(ersteller)) + " haken für sich ab." : "Nur die gewählten Personen haken ab. " + (selbst ? "Du siehst" : vorname(ersteller) + " sieht") + " in „Meine Aufgaben“, wer fertig ist.";
    var slSpeichernKnopf = '<button type="button" class="btn" data-action="aufg-sl-speichern"' + (e.laeuft ? " disabled" : "") + ">" + (e.laeuft ? "Wird gespeichert …" : e.liste ? "Speichern" : "Liste anlegen") + "</button>";
    var slAbbrechen = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
    var slWeg = e.liste ? '<button type="button" class="btn-ghost btn-danger" data-action="aufg-sl-liste-weg" data-p="' + esc(e.projekt) + '" data-liste="' + esc(e.liste) + '">Liste löschen</button>' : "";
    UI.openSheet('<div class="sheet-kicker">' + esc(d.projekt.name) + '</div><div class="sheet-title">' + (e.liste ? "Liste ändern" : "Neue Liste") + '</div><label class="fld" for="sl-name">Name</label><input type="text" id="sl-name" maxlength="80" autocomplete="off" placeholder="z. B. Einkauf" value="' + esc(e.name) + '"><div class="fld" id="sl-fuer-titel">Für wen</div><div class="prj-schnell sl-fuer-wahl" role="group" aria-labelledby="sl-fuer-titel">' + FUER.map(function(f) {
      return '<button type="button" class="chip' + (e.fuer === f[0] ? " an" : "") + '" data-action="aufg-sl-fuer" data-w="' + f[0] + '" aria-pressed="' + (e.fuer === f[0]) + '">' + esc(f[1]) + "</button>";
    }).join("") + "</div>" + (e.fuer === "auswahl" ? andere.length ? '<div class="prj-schnell sl-leute">' + personenChips(andere, e.leute, "aufg-sl-person") + "</div>" : '<p class="sub">Im Projekt ist sonst noch niemand dabei. Lade zuerst jemanden ein.</p>' : "") + (e.fuer !== "ich" ? '<div class="sl-mit-zeile"><span class="sl-mit-text" id="sl-mit-text">' + esc(mitText) + '</span><button type="button" class="pf-schalter" role="switch" aria-checked="' + (e.ichMit ? "true" : "false") + '" data-action="aufg-sl-mit" aria-labelledby="sl-mit-text"><span></span></button></div>' : "") + '<p class="sub sl-erkl">' + esc(erkl) + "</p>" + blattFuss(slSpeichernKnopf + slAbbrechen + slWeg, slWeg + slAbbrechen + slSpeichernKnopf));
  }
  function slSpeichern(el) {
    slBlattLesen();
    var e = slEntwurf;
    if (!e || e.laeuft) {
      return;
    }
    var name = e.name.trim();
    if (!name) {
      agFehler("Bitte einen Namen für die Liste.");
      return;
    }
    var auswahlNeu = e.fuer === "auswahl" && (!e.liste || e.fuerAlt !== "auswahl" || e.leute.slice().sort().join(",") !== e.leuteAlt);
    if (auswahlNeu && !e.leute.length) {
      agFehler("Bitte mindestens eine Person wählen.");
      return;
    }
    var daten = {
      name: name,
      fuer: e.fuer
    };
    if (auswahlNeu) {
      daten.leute = e.leute.slice();
    }
    if (e.fuer !== "ich") {
      daten.ich_mit = !!e.ichMit;
    }
    e.laeuft = true;
    warte(el, "Wird gespeichert …");
    var r = e.liste ? call("schnell_liste_aendern", Object.assign({
      liste: e.liste
    }, daten)) : call("schnell_liste_anlegen", Object.assign({
      projekt: e.projekt
    }, daten));
    r.then(function() {
      var pid = e.projekt;
      slEntwurf = null;
      UI.closeSheet();
      UI.toast(e.liste ? "Liste gespeichert." : "Liste angelegt.");
      ansicht = "listen";
      UI.merken("projekt-ansicht", ansicht);
      ladeListen(pid, zeichnenBald, true);
      ladeMeine(null, true);
    }, function(err) {
      e.laeuft = false;
      schief(el, err);
    });
  }
  function slPunktBlatt(pid, listeId, punktId) {
    var L = listen[pid];
    var l = L && L.listen.filter(function(x2) {
      return x2.id === listeId;
    })[0];
    var x = l && l.punkte.filter(function(y) {
      return y.id === punktId;
    })[0];
    if (!x) {
      return;
    }
    var v = x.vorlauf === null || x.vorlauf === void 0 ? SL_VORLAUF_STANDARD : String(x.vorlauf);
    var kSp = '<button type="button" class="btn" data-action="aufg-sl-punkt-speichern" data-p="' + esc(pid) + '" data-punkt="' + esc(x.id) + '">Speichern</button>';
    var kAb = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
    var kWeg = '<button type="button" class="btn-ghost btn-danger" data-action="aufg-sl-punkt-weg" data-p="' + esc(pid) + '" data-punkt="' + esc(x.id) + '">Löschen</button>';
    UI.openSheet('<div class="sheet-kicker">' + esc(l.name) + '</div><div class="sheet-title">Punkt ändern</div>' + (x.von_name ? '<div class="sheet-sub">Eingetragen von ' + esc(x.von_name) + "</div>" : "") + '<label class="fld" for="slp-text">Was</label><input type="text" id="slp-text" maxlength="300" autocomplete="off" value="' + esc(x.text) + '"><div class="sl-blatt-zeit"><div><label class="fld" for="slp-tag">Tag (freiwillig)</label><input type="date" id="slp-tag" value="' + esc(x.tag || "") + '"></div><div><label class="fld" for="slp-zeit">Uhrzeit (freiwillig)</label><input type="time" id="slp-zeit" value="' + esc(x.zeit || "") + '"></div></div><p class="sub sl-erkl">Ohne Uhrzeit gilt der Tag ab 8 Uhr. Ohne Tag gibt es keine Erinnerung.</p><label class="fld" for="slp-vorlauf">Erinnerung</label><select id="slp-vorlauf">' + SL_VORLAUF.map(function(o) {
      return '<option value="' + o[0] + '"' + (v === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("") + "</select>" + (kannWiederholen || x.wiederholung ? '<label class="fld" for="slp-wieder">Wiederholen</label><select id="slp-wieder">' + slWiederOptionen(x.wiederholung) + "</select>" : "") + blattFuss(kSp + kAb + kWeg, kWeg + kAb + kSp));
  }
  function zahl(name, wert, farbe, zusatz) {
    return '<div class="prj-zahl ' + farbe + '"><span class="prj-zahl-wert">' + wert + '</span><span class="prj-zahl-name">' + esc(name) + "</span>" + (zusatz ? '<span class="prj-zahl-zusatz">' + esc(zusatz) + "</span>" : "") + "</div>";
  }
  function aufgabenListe(d, ich) {
    var liste = (d.aufgaben || []).filter(function(a) {
      var meinZ = a.zuteilungen.filter(function(z) {
        return z.person === ich;
      })[0];
      var offen = a.zuteilungen.some(function(z) {
        return z.stand === "offen";
      });
      if (ansicht === "meine") {
        return !!meinZ;
      }
      if (ansicht === "offen") {
        return offen;
      }
      if (ansicht === "erledigt") {
        return a.zuteilungen.length && !offen;
      }
      return true;
    });
    if (!liste.length) {
      var leer = ansicht === "offen" ? "Nichts offen in diesem Projekt." : ansicht === "meine" ? "Dir ist hier nichts zugeteilt." : ansicht === "erledigt" ? "Noch nichts erledigt." : "Noch keine Aufgaben.";
      return '<div class="card prj-leer"><p class="sub">' + leer + "</p></div>";
    }
    var gruppen = [], jeBuendel = {};
    liste.forEach(function(a) {
      if (a.buendel) {
        if (!jeBuendel[a.buendel]) {
          jeBuendel[a.buendel] = {
            buendel: a,
            aufgaben: []
          };
          gruppen.push(jeBuendel[a.buendel]);
        }
        jeBuendel[a.buendel].aufgaben.push(a);
      } else {
        gruppen.push({
          aufgaben: [ a ]
        });
      }
    });
    return gruppen.map(function(g) {
      var karten = g.aufgaben.map(function(a) {
        return aufgabeKarte(a, ich, d.projekt.id);
      }).join("");
      if (!g.buendel) {
        return karten;
      }
      var offen = g.aufgaben.filter(function(a) {
        return a.zuteilungen.some(function(z) {
          return z.stand === "offen";
        });
      }).length;
      return '<div class="prj-buendel"><div class="prj-buendel-kopf"><span class="prj-buendel-name">' + esc(g.buendel.buendel_name || "Bündel") + '</span><span class="sub">' + g.aufgaben.length + " Aufgaben · " + (offen ? offen + " offen" : "alle erledigt") + " · bis " + esc(wann(g.buendel.frist)) + "</span></div>" + karten + "</div>";
    }).join("");
  }
  function aufgabeKarte(a, ich, pid) {
    var meinZ = a.zuteilungen.filter(function(z) {
      return z.person === ich;
    })[0];
    var offen = a.zuteilungen.some(function(z) {
      return z.stand === "offen";
    });
    var frist = meinZ ? meinZ.frist : a.frist;
    var ueber = offen && Date.parse(frist) < Date.now() && (!meinZ || meinZ.stand === "offen");
    var punkte = a.punkte.length ? '<span class="prj-mini">' + (meinZ ? meinZ.punkte_erledigt.filter(function(x) {
      return a.punkte.some(function(p) {
        return p.id === x;
      });
    }).length + "/" : "") + a.punkte.length + " Punkte</span>" : "";
    var fotos = a.anhaenge.filter(function(x) {
      return x.art === "foto";
    }).length;
    var toene = a.anhaenge.filter(function(x) {
      return x.art === "ton";
    }).length;
    var leute = a.zuteilungen.map(function(z) {
      var ue = z.stand === "offen" && Date.parse(z.frist) < Date.now();
      return '<span class="prj-person ' + (z.stand === "erledigt" ? "fertig" : ue ? "ueber" : "offen") + '" title="' + esc(z.name + (z.stand === "erledigt" ? ": erledigt" : ": offen bis " + wann(z.frist))) + '"><i></i>' + esc(z.person === ich ? "Du" : z.name.split(" ")[0]) + "</span>";
    }).join("");
    var erstesFoto = a.anhaenge.filter(function(x) {
      return x.art === "foto";
    })[0];
    var meinFertig = !!meinZ && meinZ.stand === "erledigt";
    return '<div class="aufg-karte' + (!offen ? " fertig" : "") + (ueber ? " ueber" : "") + '">' + (meinZ ? '<button type="button" class="hakenfeld' + (meinFertig ? " an" : "") + '" data-action="aufg-haken" data-z="' + esc(meinZ.id) + '" data-p="' + esc(pid) + '" aria-pressed="' + meinFertig + '" aria-label="' + esc((meinFertig ? "Wieder öffnen: " : "Als erledigt melden: ") + a.titel) + '"></button>' : '<span class="aufg-platz"></span>') + (erstesFoto ? vorschauHtml(erstesFoto.id, a.titel) : "") + '<div class="aufg-inhalt" data-action="aufg-oeffnen" data-p="' + esc(pid) + '" data-a="' + esc(a.id) + '" role="button" tabindex="0"><div class="aufg-kopf"><span class="aufg-titel">' + esc(a.titel) + '</span><span class="aufg-frist">' + esc(offen ? wann(frist) : "erledigt") + "</span>" + (ueber && designNeu() ? '<span class="n-marke n-warn prj-ueber-marke">Überfällig</span>' : "") + "</div>" + (a.beschreibung ? '<div class="aufg-text one-line">' + esc(a.beschreibung) + "</div>" : "") + '<div class="aufg-fuss">' + leute + punkte + (fotos ? '<span class="prj-mini">' + fotos + (fotos === 1 ? " Foto" : " Fotos") + "</span>" : "") + (toene ? '<span class="prj-mini">Sprachnachricht</span>' : "") + "</div></div></div>";
  }
  function mitgliederListe(d, ich, pid) {
    var istInhaber = d.rolle === "inhaber", istChef = d.rolle === "chef";
    return (d.mitglieder || []).map(function(m) {
      var selbst = m.person === ich;
      var aktionen = "";
      if (istInhaber && !selbst && m.rolle !== "inhaber") {
        aktionen = '<select class="prj-rolle-wahl" data-aufg-rolle="' + esc(m.person) + '" data-p="' + esc(pid) + '" aria-label="' + esc("Rolle von " + m.name) + '"><option value="mitarbeiter"' + (m.rolle === "mitarbeiter" ? " selected" : "") + '>Mitarbeiter</option><option value="chef"' + (m.rolle === "chef" ? " selected" : "") + ">Chef</option></select>";
      } else {
        aktionen = '<span class="prj-rolle r-' + esc(m.rolle) + '">' + esc(rolleName(m.rolle)) + "</span>";
      }
      var darfWeg = !selbst && m.rolle !== "inhaber" && (istInhaber || istChef && m.rolle === "mitarbeiter");
      return '<div class="prj-mitglied">' + UI.avatar(m.name, "#60a5fa", {
        id: m.person
      }) + '<div class="prj-mitglied-text"><span class="one-line">' + esc(m.name) + (selbst ? " (du)" : "") + '</span><span class="sub one-line">' + esc(m.handle ? m.handle + "@" + Api.mailDomain : "") + (m.stand === "eingeladen" ? " · wartet auf Antwort" : "") + "</span></div>" + aktionen + (darfWeg ? '<button type="button" class="prj-weg" data-action="prj-entfernen" data-p="' + esc(pid) + '" data-person="' + esc(m.person) + '" aria-label="' + esc(m.name + " aus dem Projekt nehmen") + '" title="Aus dem Projekt nehmen">×</button>' : "") + "</div>";
    }).join("");
  }
  function finde(pid, aid) {
    var d = projekte[pid];
    if (!d) {
      return null;
    }
    var a = (d.aufgaben || []).filter(function(x) {
      return x.id === aid;
    })[0];
    return a ? {
      d: d,
      a: a
    } : null;
  }
  function aufgabeBlatt(pid, aid) {
    var f = finde(pid, aid);
    if (!f) {
      UI.openSheet('<div class="sheet-title">Aufgabe</div><p class="sub">Wird geholt …</p>');
      ladeProjekt(pid, function() {
        if (finde(pid, aid)) {
          aufgabeBlatt(pid, aid);
        } else {
          UI.closeSheet();
          UI.toast("Diese Aufgabe gibt es nicht mehr.");
        }
      });
      return;
    }
    var d = f.d, a = f.a, ich = Api.profile ? Api.profile.id : "";
    var meinZ = a.zuteilungen.filter(function(z) {
      return z.person === ich;
    })[0];
    var darf = d.rolle === "inhaber" || d.rolle === "chef" || a.von === ich;
    var darfLoeschen = d.rolle === "inhaber" || a.von === ich;
    var fertig = meinZ && meinZ.stand === "erledigt";
    var punkte = a.punkte.length ? '<div class="spalten-titel">Checkliste</div><div class="aufg-punkte">' + a.punkte.map(function(p) {
      var an = meinZ && meinZ.punkte_erledigt.indexOf(p.id) >= 0;
      var wer = a.zuteilungen.filter(function(z) {
        return z.punkte_erledigt.indexOf(p.id) >= 0;
      }).length;
      return '<div class="aufg-punkt' + (an ? " an" : "") + '">' + (meinZ ? '<button type="button" class="hakenfeld klein' + (an ? " an" : "") + '" data-action="aufg-punkt" data-z="' + esc(meinZ.id) + '" data-punkt="' + esc(p.id) + '" data-an="' + (an ? "0" : "1") + '" data-p="' + esc(pid) + '" data-a="' + esc(a.id) + '" aria-pressed="' + !!an + '" aria-label="' + esc("Punkt erledigt: " + p.text) + '"></button>' : "") + "<span>" + esc(p.text) + "</span>" + (!meinZ && a.zuteilungen.length ? '<span class="sub">' + wer + "/" + a.zuteilungen.length + "</span>" : "") + "</div>";
    }).join("") + "</div>" : "";
    var medien = a.anhaenge.length ? '<div class="spalten-titel">Anhänge</div><div class="aufg-medien">' + a.anhaenge.map(function(x) {
      return '<div class="aufg-medium ' + esc(x.art) + '" id="anh-' + esc(x.id) + '">' + anhangHtml(x) + "</div>";
    }).join("") + "</div>" : "";
    var leute = '<div class="spalten-titel">Zugeteilt</div>' + a.zuteilungen.map(function(z) {
      var ue = z.stand === "offen" && Date.parse(z.frist) < Date.now();
      return '<div class="aufg-zuteilung ' + (z.stand === "erledigt" ? "fertig" : ue ? "ueber" : "offen") + '"><span class="aufg-zt-punkt"></span><div class="aufg-zt-text"><b>' + esc(z.person === ich ? "Du" : z.name) + '</b><span class="sub">' + (z.stand === "erledigt" ? "erledigt " + esc(wann(z.erledigt_am)) : "offen bis " + esc(wann(z.frist)) + " · " + esc(rest(z.frist)) + (Number(z.verschoben) ? " · " + Number(z.verschoben) + "× verschoben" : "")) + "</span>" + (z.notiz ? '<div class="aufg-notiz">' + esc(z.notiz) + "</div>" : "") + "</div>" + ((d.rolle === "inhaber" || d.rolle === "chef") && z.person !== ich && z.stand === "offen" ? '<button type="button" class="btn-ghost btn-small" data-action="aufg-verschieben" data-z="' + esc(z.id) + '" data-p="' + esc(pid) + '" data-frist="' + esc(z.frist) + '">Verschieben</button>' : "") + "</div>";
    }).join("");
    var kErledigt = meinZ && !fertig ? '<button type="button" class="btn" data-action="aufg-erledigen" data-z="' + esc(meinZ.id) + '" data-p="' + esc(pid) + '">Erledigt …</button>' : "";
    var kVerschieben = meinZ && !fertig ? '<button type="button" class="btn-ghost" data-action="aufg-verschieben" data-z="' + esc(meinZ.id) + '" data-p="' + esc(pid) + '" data-frist="' + esc(meinZ.frist) + '">Deadline verschieben</button>' : "";
    var kOffen = fertig ? '<button type="button" class="btn-ghost" data-action="aufg-offen" data-z="' + esc(meinZ.id) + '" data-p="' + esc(pid) + '">Wieder offen</button>' : "";
    var kBearbeiten = darf ? '<button type="button" class="btn-ghost" data-action="aufg-bearbeiten" data-p="' + esc(pid) + '" data-a="' + esc(a.id) + '">Bearbeiten</button>' : "";
    var kLoeschen = darfLoeschen ? '<button type="button" class="btn-ghost btn-danger" data-action="aufg-loeschen" data-p="' + esc(pid) + '" data-a="' + esc(a.id) + '">Löschen</button>' : "";
    var kSchliessen = '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>';
    var reiheNeu = kLoeschen + kBearbeiten + kVerschieben + kOffen + kErledigt;
    UI.openSheet('<div class="sheet-kicker">' + esc(d.projekt.name) + (a.buendel_name ? " · " + esc(a.buendel_name) : "") + '</div><div class="sheet-title">' + esc(a.titel) + '</div><div class="sheet-sub">Von ' + esc(a.von_name || "unbekannt") + " · bis " + esc(wann(meinZ ? meinZ.frist : a.frist)) + "</div>" + (a.beschreibung ? '<div class="mail-body aufg-beschreibung">' + esc(a.beschreibung) + "</div>" : "") + punkte + medien + leute + (designNeu() ? reiheNeu ? '<div class="btn-row aufg-knoepfe">' + reiheNeu + "</div>" : "" : '<div class="btn-row aufg-knoepfe">' + kErledigt + kVerschieben + kOffen + kBearbeiten + kLoeschen + kSchliessen + "</div>"));
    a.anhaenge.forEach(function(x) {
      if (!anhaenge[x.id]) {
        anhangHolen(x);
      }
    });
  }
  function anhangHtml(x) {
    var url = anhaenge[x.id];
    if (!url) {
      return '<span class="sub">' + (x.art === "foto" ? "Foto" : "Sprachnachricht") + " wird geholt …</span>";
    }
    if (x.art === "foto") {
      return '<img src="' + url + '" alt="Foto zur Aufgabe" data-action="aufg-foto" data-id="' + esc(x.id) + '" role="button" tabindex="0" aria-label="Foto groß ansehen">';
    }
    return '<audio controls preload="metadata" src="' + url + '"></audio>' + (x.dauer ? '<span class="sub">' + dauerText(x.dauer) + "</span>" : "");
  }
  function anhangHolen(x) {
    anhangLaden(x).then(function() {
      var el = document.getElementById("anh-" + x.id);
      if (el) {
        el.innerHTML = anhangHtml(x);
      }
    }, function() {
      var el = document.getElementById("anh-" + x.id);
      if (el) {
        el.innerHTML = '<span class="sub">Der Anhang ließ sich nicht laden.</span>';
      }
    });
  }
  function anhangLaden(x) {
    if (anhaenge[x.id]) {
      return Promise.resolve(anhaenge[x.id]);
    }
    if (anhangLaeuft[x.id]) {
      return anhangLaeuft[x.id];
    }
    var runde = anhangRunde;
    var p = call("anhang_holen", {
      anhang: x.id
    }).then(function(j) {
      var erlaubt = x.art === "foto" ? [ "image/jpeg", "image/png", "image/webp" ] : [ "audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/aac" ];
      var typ = UI.sichererTyp(j.typ, erlaubt, x.art === "foto" ? "image/jpeg" : "audio/webm");
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(String(j.daten || ""))) {
        throw new Error("unlesbar");
      }
      if (runde !== anhangRunde) {
        throw new Error("abgemeldet");
      }
      anhaenge[x.id] = alsAdresse(typ, j.daten);
      anhangFolge.push(x.id);
      anhangAufraeumen(x.id);
      return anhaenge[x.id];
    });
    anhangLaeuft[x.id] = p;
    var fertig = function() {
      if (anhangLaeuft[x.id] === p) {
        delete anhangLaeuft[x.id];
      }
    };
    p.then(fertig, fertig);
    return p;
  }
  function anhangAufraeumen(neu) {
    if (anhangFolge.length <= ANHANG_MAX) {
      return;
    }
    var benutzt = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-aufg-vorschau] img, [id^="anh-"] img, [id^="anh-"] audio, img.aufg-foto-gross'), function(el) {
      benutzt[el.getAttribute("src")] = true;
    });
    var zuViel = anhangFolge.length - ANHANG_MAX;
    anhangFolge = anhangFolge.filter(function(id) {
      var url = anhaenge[id];
      if (!url) {
        return false;
      }
      if (zuViel <= 0 || id === neu || benutzt[url]) {
        return true;
      }
      if (/^blob:/.test(url)) {
        URL.revokeObjectURL(url);
      }
      delete anhaenge[id];
      zuViel--;
      return false;
    });
  }
  function alsAdresse(typ, b64) {
    if (window.Blob && window.URL && URL.createObjectURL && window.atob) {
      try {
        var roh = atob(b64), bytes = new Uint8Array(roh.length);
        for (var i = 0; i < roh.length; i++) {
          bytes[i] = roh.charCodeAt(i);
        }
        return URL.createObjectURL(new Blob([ bytes ], {
          type: typ
        }));
      } catch (e) {}
    }
    return "data:" + typ + ";base64," + b64;
  }
  var VORSCHAU_ZUGLEICH = 2;
  var VORSCHAU_VORLAUF = "200px 0px";
  var vorschauSicht = null, vorschauSchlange = [], vorschauAktiv = 0, vorschauFehler = {};
  var UUID_FORM = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function vorschauHtml(fotoId, titel) {
    if (typeof fotoId !== "string" || !UUID_FORM.test(fotoId)) {
      return "";
    }
    var url = anhaenge[fotoId];
    return '<button type="button" class="aufg-vorschau' + (url ? " da" : vorschauFehler[fotoId] ? " fehler" : "") + '" data-action="aufg-foto" data-id="' + esc(fotoId) + '" data-aufg-vorschau="' + esc(fotoId) + '" aria-label="' + esc("Foto groß ansehen: " + (titel || "Aufgabe")) + '">' + (url ? '<img src="' + esc(url) + '" alt="" decoding="async">' : "") + "</button>";
  }
  function vorschauenBeobachten(wurzel) {
    if (vorschauSicht) {
      vorschauSicht.disconnect();
    }
    vorschauSchlange = [];
    var offen = [];
    Array.prototype.forEach.call(wurzel.querySelectorAll("[data-aufg-vorschau]"), function(el) {
      var id = el.getAttribute("data-aufg-vorschau");
      if (anhaenge[id]) {
        vorschauSetzen(el, anhaenge[id]);
      } else if (!vorschauFehler[id]) {
        offen.push(el);
      }
    });
    if (!offen.length) {
      return;
    }
    if (!window.IntersectionObserver) {
      offen.forEach(function(el) {
        vorschauHolen(el.getAttribute("data-aufg-vorschau"));
      });
      return;
    }
    if (!vorschauSicht) {
      vorschauSicht = new IntersectionObserver(function(eintraege) {
        eintraege.forEach(function(e) {
          if (!e.isIntersecting) {
            return;
          }
          vorschauSicht.unobserve(e.target);
          vorschauHolen(e.target.getAttribute("data-aufg-vorschau"));
        });
      }, {
        rootMargin: VORSCHAU_VORLAUF
      });
    }
    offen.forEach(function(el) {
      vorschauSicht.observe(el);
    });
  }
  function vorschauHolen(id) {
    if (anhaenge[id]) {
      vorschauUeberall(id);
      return;
    }
    if (vorschauFehler[id] || vorschauSchlange.indexOf(id) >= 0) {
      return;
    }
    vorschauSchlange.push(id);
    vorschauWeiter();
  }
  function vorschauWeiter() {
    while (vorschauAktiv < VORSCHAU_ZUGLEICH && vorschauSchlange.length) {
      vorschauEins(vorschauSchlange.shift());
    }
  }
  function vorschauEins(id) {
    vorschauAktiv++;
    var runde = anhangRunde;
    var fertig = function() {
      if (runde === anhangRunde) {
        vorschauAktiv--;
        vorschauWeiter();
      }
    };
    anhangLaden({
      id: id,
      art: "foto"
    }).then(function() {
      vorschauUeberall(id);
      fertig();
    }, function() {
      if (runde === anhangRunde) {
        vorschauFehler[id] = true;
        vorschauUeberall(id);
      }
      fertig();
    });
  }
  function vorschauUeberall(id) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-aufg-vorschau]"), function(el) {
      if (el.getAttribute("data-aufg-vorschau") !== id) {
        return;
      }
      if (anhaenge[id]) {
        vorschauSetzen(el, anhaenge[id]);
      } else {
        el.classList.add("fehler");
        el.setAttribute("title", "Das Foto ließ sich nicht laden.");
      }
    });
  }
  function vorschauSetzen(el, url) {
    if (el.classList.contains("da")) {
      return;
    }
    var img = document.createElement("img");
    img.alt = "";
    img.decoding = "async";
    img.src = url;
    el.textContent = "";
    el.appendChild(img);
    el.classList.remove("fehler");
    el.classList.add("da");
  }
  function fotoGross(id) {
    var schliessen = '<div class="btn-row"><button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button></div>';
    var zeige = function(url) {
      UI.openSheet('<img class="aufg-foto-gross" src="' + esc(url) + '" alt="Foto zur Aufgabe">' + schliessen);
    };
    if (anhaenge[id]) {
      zeige(anhaenge[id]);
      return;
    }
    if (!UUID_FORM.test(String(id || ""))) {
      return;
    }
    UI.openSheet('<p class="sub" id="aufg-foto-laedt" data-foto="' + esc(id) + '">Foto wird geholt …</p>' + schliessen);
    var nochOffen = function() {
      var el = document.getElementById("aufg-foto-laedt");
      return !!el && el.getAttribute("data-foto") === id;
    };
    anhangLaden({
      id: id,
      art: "foto"
    }).then(function(url) {
      vorschauUeberall(id);
      if (nochOffen()) {
        zeige(url);
      }
    }, function(err) {
      if (nochOffen()) {
        UI.openSheet('<p class="sub">Das Foto ließ sich nicht laden. ' + esc(grundSatz(err && err.message)) + " Gleich noch einmal antippen.</p>" + schliessen);
      }
    });
  }
  function dauerText(s) {
    s = Math.max(0, Math.round(s));
    return Math.floor(s / 60) + ":" + p2(s % 60);
  }
  function erledigenBlatt(zid, pid) {
    UI.openSheet('<div class="sheet-title">Als erledigt melden</div><div class="sheet-sub">Wer dir die Aufgabe gegeben hat, bekommt Bescheid, mit deiner Notiz.</div><label class="fld" for="ag-notiz">Notiz (freiwillig)</label><textarea id="ag-notiz" rows="3" maxlength="2000" placeholder="z. B. Erledigt, Rechnung liegt im Büro"></textarea>' + blattFuss('<button type="button" class="btn" data-action="aufg-erledigt" data-z="' + esc(zid) + '" data-p="' + esc(pid) + '">Erledigt</button><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button><button type="button" class="btn" data-action="aufg-erledigt" data-z="' + esc(zid) + '" data-p="' + esc(pid) + '">Erledigt</button>'));
    var f = document.getElementById("ag-notiz");
    if (f) {
      f.focus();
    }
  }
  function verschiebenBlatt(zid, pid, frist) {
    UI.openSheet('<div class="sheet-title">Deadline verschieben</div><div class="sheet-sub">Bisher: ' + esc(wann(frist)) + '</div><label class="fld" for="ag-frist-neu">Neue Deadline</label><input type="datetime-local" id="ag-frist-neu" value="' + esc(lokal(new Date(Math.max(Date.parse(frist) || 0, Date.now()) + 36e5).toISOString())) + '"><div class="prj-schnell"><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist-neu" data-w="stunde" data-basis="' + esc(frist) + '">+1 Stunde</button><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist-neu" data-w="heute20">Heute 20:00</button><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist-neu" data-w="morgen9">Morgen 9:00</button><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist-neu" data-w="tag" data-basis="' + esc(frist) + '">+1 Tag</button></div>' + blattFuss('<button type="button" class="btn" data-action="aufg-verschoben" data-z="' + esc(zid) + '" data-p="' + esc(pid) + '">Verschieben</button><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button><button type="button" class="btn" data-action="aufg-verschoben" data-z="' + esc(zid) + '" data-p="' + esc(pid) + '">Verschieben</button>'));
  }
  function bearbeitenBlatt(pid, aid) {
    var f = finde(pid, aid);
    if (!f) {
      return;
    }
    var a = f.a;
    UI.openSheet('<div class="sheet-title">Aufgabe ändern</div><label class="fld" for="ab-titel">Titel</label><input type="text" id="ab-titel" maxlength="200" value="' + esc(a.titel) + '"><label class="fld" for="ab-beschr">Beschreibung</label><textarea id="ab-beschr" rows="4" maxlength="4000">' + esc(a.beschreibung || "") + '</textarea><label class="fld" for="ab-frist">Deadline für alle, die noch offen sind</label><input type="datetime-local" id="ab-frist" value="' + esc(lokal(a.frist)) + '" data-alt="' + esc(lokal(a.frist)) + '">' + blattFuss('<button type="button" class="btn" data-action="aufg-aendern" data-p="' + esc(pid) + '" data-a="' + esc(aid) + '">Speichern</button><button type="button" class="btn-ghost" data-action="aufg-oeffnen" data-p="' + esc(pid) + '" data-a="' + esc(aid) + '">Zurück</button>', '<button type="button" class="btn-ghost" data-action="aufg-oeffnen" data-p="' + esc(pid) + '" data-a="' + esc(aid) + '">Zurück</button><button type="button" class="btn" data-action="aufg-aendern" data-p="' + esc(pid) + '" data-a="' + esc(aid) + '">Speichern</button>'));
  }
  function neuerPosten() {
    return {
      titel: "",
      beschreibung: "",
      punkte: "",
      anhaenge: []
    };
  }
  function agNeu(pid) {
    var d = projekte[pid];
    if (!d) {
      return;
    }
    entwurf = {
      projekt: pid,
      fuer: "alle",
      frist: schnellFrist("heute20"),
      buendel_name: "",
      posten: [ neuerPosten() ],
      laeuft: false
    };
    agZeichnen();
  }
  function agLesen() {
    if (!entwurf) {
      return;
    }
    var f = document.getElementById("ag-frist");
    if (f) {
      entwurf.frist = f.value;
    }
    var b = document.getElementById("ag-bname");
    if (b) {
      entwurf.buendel_name = b.value;
    }
    entwurf.posten.forEach(function(p, i) {
      var t = document.getElementById("ag-titel-" + i), s = document.getElementById("ag-beschr-" + i), k = document.getElementById("ag-punkte-" + i);
      if (t) {
        p.titel = t.value;
      }
      if (s) {
        p.beschreibung = s.value;
      }
      if (k) {
        p.punkte = k.value;
      }
    });
  }
  function agZeichnen() {
    if (!entwurf) {
      return;
    }
    var d = projekte[entwurf.projekt];
    if (!d) {
      return;
    }
    var ich = Api.profile ? Api.profile.id : "";
    var andere = (d.mitglieder || []).filter(function(m) {
      return m.stand === "dabei" && m.person !== ich;
    });
    var fuer = '<button type="button" class="chip' + (entwurf.fuer === "alle" ? " an" : "") + '" data-action="ag-fuer" data-person="alle" aria-pressed="' + (entwurf.fuer === "alle") + '">Alle (' + andere.length + ")</button>" + personenChips(andere.concat([ {
      person: ich,
      name: "Ich selbst"
    } ]), entwurf.fuer === "alle" ? [] : entwurf.fuer, "ag-fuer");
    var viele = entwurf.posten.length > 1;
    var posten = entwurf.posten.map(function(p, i) {
      return '<div class="ag-posten">' + (viele ? '<div class="ag-posten-kopf"><span>Aufgabe ' + (i + 1) + '</span><button type="button" class="prj-weg" data-action="ag-posten-weg" data-i="' + i + '" aria-label="Aufgabe ' + (i + 1) + ' entfernen">×</button></div>' : "") + '<label class="fld" for="ag-titel-' + i + '">Was ist zu tun</label><input type="text" id="ag-titel-' + i + '" maxlength="200" autocomplete="off" placeholder="z. B. Lager aufräumen" value="' + esc(p.titel) + '"><label class="fld" for="ag-beschr-' + i + '">Beschreibung</label><textarea id="ag-beschr-' + i + '" rows="3" maxlength="4000" placeholder="Worauf es ankommt">' + esc(p.beschreibung) + '</textarea><label class="fld" for="ag-punkte-' + i + '">Checkliste (ein Punkt pro Zeile, freiwillig)</label><textarea id="ag-punkte-' + i + '" rows="3" maxlength="9000" placeholder="Regal leeren&#10;Boden wischen&#10;Foto schicken">' + esc(p.punkte) + '</textarea><div class="ag-anhaenge">' + p.anhaenge.map(function(x, k) {
        return '<span class="ag-anhang ' + x.art + '">' + (x.art === "foto" ? '<img src="data:' + esc(x.typ) + ";base64," + x.daten + '" alt="">' : "<b>Sprachnachricht " + dauerText(x.dauer) + "</b>") + '<button type="button" class="prj-weg" data-action="ag-anhang-weg" data-i="' + i + '" data-k="' + k + '" aria-label="Anhang entfernen">×</button></span>';
      }).join("") + (p.anhaenge.length < 4 ? '<label class="btn-ghost btn-small ag-datei" role="button" tabindex="0">Foto<input type="file" accept="image/*" multiple data-aufg-datei="' + i + '" hidden></label><button type="button" class="btn-ghost btn-small" id="ag-ton-' + i + '" data-action="ag-ton" data-i="' + i + '">' + (aufnahme && aufnahme.i === i ? "Aufnahme läuft · Stopp" : "Sprachnachricht") + "</button>" : '<span class="sub">Vier Anhänge sind das Höchste.</span>') + "</div></div>";
    }).join("");
    UI.openSheet('<div class="sheet-kicker">' + esc(d.projekt.name) + '</div><div class="sheet-title">' + (viele ? "Bündel geben" : "Aufgabe geben") + '</div><div class="fld">Für wen</div><div class="prj-schnell ag-fuer">' + fuer + '</div><div class="ag-frist-block"><label class="fld" for="ag-frist">Deadline</label><input type="datetime-local" id="ag-frist" value="' + esc(entwurf.frist) + '"><div class="prj-schnell"><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist" data-w="heute20">Heute 20:00</button><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist" data-w="morgen9">Morgen 9:00</button><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist" data-w="morgen18">Morgen 18:00</button><button type="button" class="chip" data-action="ag-frist-schnell" data-ziel="ag-frist" data-w="woche">In einer Woche</button></div></div>' + (viele ? '<label class="fld" for="ag-bname">Name des Bündels</label><input type="text" id="ag-bname" maxlength="80" placeholder="z. B. Heute Abend" value="' + esc(entwurf.buendel_name) + '">' : "") + posten + (entwurf.posten.length < 10 ? '<button type="button" class="btn-ghost ag-mehr" data-action="ag-posten-neu">+ Noch eine Aufgabe (als Bündel)</button>' : "") + blattFuss(agKnopf() + '<button type="button" class="btn-ghost" data-action="ag-abbrechen">Abbrechen</button>', '<button type="button" class="btn-ghost" data-action="ag-abbrechen">Abbrechen</button>' + agKnopf()), agSchutz() ? {
      schutz: AG_SCHUTZ
    } : void 0);
  }
  var AG_SCHUTZ = "Die Fotos und Sprachnachrichten in diesem Entwurf gehen verloren, wenn du das Blatt jetzt schließt.";
  function agSchutz() {
    return !!entwurf && (!!aufnahme || entwurf.posten.some(function(p) {
      return p.anhaenge.length > 0;
    }));
  }
  function agKnopf() {
    var viele = entwurf.posten.length > 1;
    return '<button type="button" class="btn" data-action="ag-senden"' + (entwurf.laeuft ? " disabled" : "") + ">" + (entwurf.laeuft ? "Wird gesendet …" : viele ? entwurf.posten.length + " Aufgaben geben" : "Aufgabe geben") + "</button>";
  }
  function agSchutzSetzen() {
    var karte = document.querySelector("#sheet-root .sheet-card");
    if (karte && entwurf && agSchutz()) {
      karte.setAttribute("data-schutz", AG_SCHUTZ);
    }
  }
  function agFehler(text) {
    var f = document.getElementById("ag-fehler");
    if (f) {
      f.textContent = text;
    } else {
      UI.toast(text);
    }
  }
  function agSenden() {
    agLesen();
    var e = entwurf;
    if (!e || e.laeuft) {
      return;
    }
    var frist = ausLokal(e.frist);
    if (!frist) {
      agFehler("Bitte eine Deadline wählen.");
      return;
    }
    if (Date.parse(frist) < Date.now()) {
      agFehler("Die Deadline liegt in der Vergangenheit.");
      return;
    }
    if (e.fuer !== "alle" && !e.fuer.length) {
      agFehler("Bitte wählen, für wen die Aufgabe ist.");
      return;
    }
    var aufgaben = e.posten.map(function(p) {
      return {
        titel: p.titel.trim(),
        beschreibung: p.beschreibung.trim(),
        punkte: p.punkte.split("\n").map(function(z) {
          return z.trim();
        }).filter(Boolean),
        anhaenge: p.anhaenge.map(function(x) {
          return {
            art: x.art,
            typ: x.typ,
            daten: x.daten,
            dauer: x.dauer
          };
        })
      };
    });
    if (aufgaben.some(function(a) {
      return !a.titel;
    })) {
      agFehler("Jede Aufgabe braucht einen Titel.");
      return;
    }
    if (aufgaben.some(function(a) {
      return a.punkte.length > 30;
    })) {
      agFehler("Höchstens 30 Punkte in einer Checkliste.");
      return;
    }
    var groesse = 0;
    aufgaben.forEach(function(a) {
      a.anhaenge.forEach(function(x) {
        groesse += x.daten.length;
      });
    });
    if (groesse > GRENZE_AUFTRAG) {
      agFehler("Zusammen sind die Anhänge zu groß (" + Math.round(groesse / 1e4) / 100 + " MB, höchstens 6 MB). Bitte auf zwei Aufträge verteilen.");
      return;
    }
    e.laeuft = true;
    agZeichnen();
    call("aufgaben_anlegen", {
      projekt: e.projekt,
      frist: frist,
      fuer: e.fuer,
      buendel_name: e.posten.length > 1 ? e.buendel_name.trim() : "",
      aufgaben: aufgaben
    }).then(function(j) {
      var n = (j.aufgaben || []).length;
      entwurf = null;
      UI.closeSheet();
      UI.toast(n > 1 ? n + " Aufgaben verteilt." : "Aufgabe verteilt.");
      auffrischen(e.projekt);
    }, function(err) {
      e.laeuft = false;
      agZeichnen();
      agFehler(err && err.message ? err.message : "Das ging nicht.");
    });
  }
  function dateienDazu(i, liste) {
    if (!entwurf || !entwurf.posten[i]) {
      return;
    }
    agLesen();
    var p = entwurf.posten[i];
    var dateien = Array.prototype.slice.call(liste || [], 0, 4 - p.anhaenge.length);
    if (!dateien.length) {
      return;
    }
    if (!Social.fotoVerkleinern) {
      UI.toast("Fotos gehen in dieser Fassung noch nicht.");
      return;
    }
    UI.toast(dateien.length > 1 ? "Fotos werden verkleinert …" : "Foto wird verkleinert …");
    dateien.reduce(function(kette, datei) {
      return kette.then(function() {
        return Social.fotoVerkleinern(datei).then(function(r) {
          if (entwurf && entwurf.posten[i] && entwurf.posten[i].anhaenge.length < 4) {
            entwurf.posten[i].anhaenge.push({
              art: "foto",
              typ: r.typ,
              daten: r.b64,
              dauer: null
            });
          }
        });
      });
    }, Promise.resolve()).then(function() {
      if (entwurf) {
        agZeichnen();
      }
    }, function(err) {
      if (entwurf) {
        agZeichnen();
      }
      UI.toast(err && err.message ? err.message : "Das Foto ging nicht.");
    });
  }
  function tonUmschalten(i) {
    if (aufnahme) {
      if (aufnahme.i === i) {
        try {
          aufnahme.rec.stop();
        } catch (e) {
          aufnahmeEnde();
        }
      }
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      UI.toast("Dieser Browser kann keine Sprachnachrichten aufnehmen.");
      return;
    }
    agLesen();
    var meinEntwurf = entwurf;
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
      if (aufnahme || !entwurf || entwurf !== meinEntwurf || !entwurf.posten[i] || !document.getElementById("ag-ton-" + i)) {
        strom.getTracks().forEach(function(t) {
          try {
            t.stop();
          } catch (e) {}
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
        audioBitsPerSecond: 32e3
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
      var stuecke = [];
      rec.ondataavailable = function(ev) {
        if (ev.data && ev.data.size) {
          stuecke.push(ev.data);
        }
      };
      rec.onstop = function() {
        var lauf = aufnahme;
        aufnahmeEnde();
        if (!lauf) {
          return;
        }
        var sek = Math.round((Date.now() - lauf.start) / 1e3);
        if (sek < 1 || !stuecke.length) {
          UI.toast("Zu kurz.");
          if (entwurf) {
            agLesen();
            agZeichnen();
          }
          return;
        }
        var blob = new Blob(stuecke, {
          type: stuecke[0].type || typ || "audio/webm"
        });
        var leser = new FileReader;
        leser.onload = function() {
          var url = String(leser.result || "");
          var b64 = url.slice(url.indexOf(",") + 1);
          if (b64.length > GRENZE_B64) {
            UI.toast("Die Aufnahme ist zu groß. Bitte kürzer.");
          } else if (entwurf && entwurf.posten[lauf.i] && entwurf.posten[lauf.i].anhaenge.length < 4) {
            agLesen();
            entwurf.posten[lauf.i].anhaenge.push({
              art: "ton",
              typ: String(blob.type || "audio/webm").replace(/\s+/g, ""),
              daten: b64,
              dauer: sek
            });
          }
          if (entwurf) {
            agZeichnen();
          }
        };
        leser.readAsDataURL(blob);
      };
      aufnahme = {
        rec: rec,
        strom: strom,
        start: Date.now(),
        i: i,
        timer: null
      };
      rec.start();
      agSchutzSetzen();
      aufnahme.timer = setInterval(function() {
        if (!aufnahme) {
          return;
        }
        var s = Math.round((Date.now() - aufnahme.start) / 1e3);
        var k = document.getElementById("ag-ton-" + aufnahme.i);
        if (k) {
          k.textContent = "Aufnahme " + dauerText(s) + " · Stopp";
          k.classList.add("nimmt-auf");
        }
        if (s >= TON_MAX) {
          try {
            aufnahme.rec.stop();
          } catch (e) {
            aufnahmeEnde();
          }
        }
      }, 250);
      var k0 = document.getElementById("ag-ton-" + i);
      if (k0) {
        k0.textContent = "Aufnahme 0:00 · Stopp";
        k0.classList.add("nimmt-auf");
      }
    }).catch(function() {
      UI.toast("COMMONS bekommt das Mikrofon nicht. Erlaube es in der Adresszeile des Browsers.");
    });
  }
  function aufnahmeEnde() {
    if (!aufnahme) {
      return;
    }
    if (aufnahme.timer) {
      clearInterval(aufnahme.timer);
    }
    try {
      aufnahme.strom.getTracks().forEach(function(t) {
        t.stop();
      });
    } catch (e) {}
    if (window.Rtc) {
      Rtc.mikrofonZu();
    }
    aufnahme = null;
  }
  function neuBlatt() {
    UI.openSheet('<div class="sheet-title">Neues Projekt</div><div class="sheet-sub">Danach lädst du Leute mit ihrer COMMONS-Adresse ein. Sie bekommen eine Mail und müssen annehmen.</div><label class="fld" for="prj-name">Name</label><input type="text" id="prj-name" maxlength="80" autocomplete="off" placeholder="z. B. Laden Wien"><label class="fld" for="prj-beschr">Worum geht es (freiwillig)</label><textarea id="prj-beschr" rows="3" maxlength="2000"></textarea>' + blattFuss('<button type="button" class="btn" data-action="prj-anlegen">Anlegen</button><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button><button type="button" class="btn" data-action="prj-anlegen">Anlegen</button>'));
    var f = document.getElementById("prj-name");
    if (f) {
      f.focus();
    }
  }
  function dabeiHandles(d) {
    return (d && d.mitglieder || []).filter(function(m) {
      return m && m.stand === "dabei" && m.handle;
    }).map(function(m) {
      return String(m.handle);
    }).join(" ");
  }
  function kontakteMelden(liste) {
    try {
      if (typeof UI !== "undefined" && UI.kontakteMerken) {
        UI.kontakteMerken("projekte", liste);
      }
    } catch (e) {}
  }
  function einladenBlatt(pid) {
    var d = projekte[pid];
    var inhaber = d && d.rolle === "inhaber";
    UI.openSheet('<div class="sheet-kicker">' + esc(d ? d.projekt.name : "") + '</div><div class="sheet-title">Jemanden einladen</div><div class="sheet-sub">Die Person bekommt eine Mail in ihre COMMONS-Post und ist erst dabei, wenn sie annimmt.</div><label class="fld" for="prj-adresse">COMMONS-Adresse</label>' + UI.adressEndung('<input type="text" id="prj-adresse" data-adressfeld data-adress-ohne="' + esc(dabeiHandles(d)) + '" maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="' + esc(UI.adressPlatzhalter("name@" + Api.mailDomain)) + '">') + UI.adressHilfe("prj-adresse") + (inhaber ? '<label class="fld" for="prj-rolle">Rolle</label><select id="prj-rolle"><option value="mitarbeiter">Mitarbeiter: bekommt Aufgaben</option><option value="chef">Chef: gibt auch Aufgaben und lädt ein</option></select>' : '<p class="sub">Als Chef lädst du Mitarbeiter ein. Chefs ernennt der Inhaber.</p>') + blattFuss('<button type="button" class="btn" data-action="prj-einladen-senden" data-p="' + esc(pid) + '">Einladen</button><button type="button" class="btn-ghost" data-action="close-sheet">Fertig</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Fertig</button><button type="button" class="btn" data-action="prj-einladen-senden" data-p="' + esc(pid) + '">Einladen</button>'));
    var f = document.getElementById("prj-adresse");
    if (f) {
      f.focus();
    }
  }
  function mitNachfolge(d) {
    return !!d && d.rolle === "inhaber" && Object.prototype.hasOwnProperty.call(d, "nachfolger");
  }
  function chefsAusser(d, ich) {
    return (d && d.mitglieder || []).filter(function(m) {
      return m.stand === "dabei" && m.rolle === "chef" && m.person !== ich;
    });
  }
  function menueBlatt(pid) {
    var d = projekte[pid];
    if (!d) {
      return;
    }
    var darf = d.rolle === "inhaber" || d.rolle === "chef";
    var ich = Api.profile ? Api.profile.id : "";
    var nachfolge = mitNachfolge(d);
    var chefs = nachfolge ? chefsAusser(d, ich) : [];
    var kLoeschen = '<button type="button" class="btn-ghost btn-danger" data-action="prj-loeschen" data-p="' + esc(pid) + '">Projekt löschen</button>';
    var kAustreten = '<button type="button" class="btn-ghost btn-danger" data-action="prj-austreten" data-p="' + esc(pid) + '">Aus dem Projekt austreten</button>';
    var kUebergeben = chefs.length ? '<button type="button" class="btn-ghost" data-action="prj-uebergeben" data-p="' + esc(pid) + '">An einen Chef übergeben</button>' : "";
    var kSchliessen = '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>';
    var inhaberTeil = nachfolge ? '<div class="spalten-titel prj-menue-titel">Inhaber</div><p class="sub prj-menue-satz">' + (chefs.length ? "Du kannst die Rolle an einen Chef übergeben. Du bleibst dann als Chef dabei." : "Übergeben geht nur an einen Chef. Mach zuerst jemanden zum Chef, dann erscheint hier „An einen Chef übergeben“.") + " Trittst du aus, wird " + (d.nachfolger && d.nachfolger.name ? esc(d.nachfolger.name) + " Inhaber" : "das Projekt archiviert, weil sonst niemand dabei ist") + ".</p>" + (kUebergeben && designNeu() ? '<div class="btn-row prj-menue-uebergeben">' + kUebergeben + "</div>" : "") : "";
    var gefahrAlt = d.rolle === "inhaber" ? kLoeschen + (nachfolge ? kAustreten : "") : kAustreten;
    UI.openSheet((darf && designNeu() ? '<div class="sheet-kicker">' + esc(d.projekt.name) + '</div><div class="sheet-title">Projekt bearbeiten</div>' : '<div class="sheet-title">' + esc(d.projekt.name) + "</div>") + (darf ? '<label class="fld" for="prj-name">Name</label><input type="text" id="prj-name" maxlength="80" value="' + esc(d.projekt.name) + '"><label class="fld" for="prj-beschr">Beschreibung</label><textarea id="prj-beschr" rows="3" maxlength="2000">' + esc(d.projekt.beschreibung || "") + '</textarea><div class="btn-row"><button type="button" class="btn" data-action="prj-speichern" data-p="' + esc(pid) + '">Speichern</button></div>' : "") + inhaberTeil + (designNeu() ? '<p class="sub err-text" id="ag-fehler" role="alert"></p><div class="btn-row prj-gefahr">' + (d.rolle === "inhaber" ? (nachfolge ? kAustreten : "") + kLoeschen : kAustreten) + "</div>" : '<div class="btn-row prj-gefahr">' + gefahrAlt + kUebergeben + kSchliessen + '</div><p class="sub err-text" id="ag-fehler" role="alert"></p>'));
  }
  function uebergebenBlatt(pid) {
    var d = projekte[pid];
    if (!d) {
      return;
    }
    var chefs = chefsAusser(d, Api.profile ? Api.profile.id : "");
    uebergabe = {
      projekt: pid,
      person: chefs.length === 1 ? chefs[0].person : null,
      laeuft: false
    };
    uebergebenZeichnen();
  }
  function uebergebenZeichnen() {
    var u = uebergabe, d = u && projekte[u.projekt];
    if (!d) {
      return;
    }
    var chefs = chefsAusser(d, Api.profile ? Api.profile.id : "");
    var wahl = chefs.map(function(m) {
      var an = u.person === m.person;
      return '<button type="button" class="chip' + (an ? " an" : "") + '" data-action="prj-uebergeben-wahl" data-person="' + esc(m.person) + '" aria-pressed="' + an + '">' + esc(m.name) + "</button>";
    }).join("");
    var knopf = '<button type="button" class="btn" data-action="prj-uebergeben-ja" data-p="' + esc(u.projekt) + '"' + (u.laeuft ? " disabled" : "") + ">" + (u.laeuft ? "Wird übergeben …" : "Übergeben") + "</button>";
    var abbrechen = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
    UI.openSheet('<div class="sheet-kicker">' + esc(d.projekt.name) + '</div><div class="sheet-title">An einen Chef übergeben</div><div class="sheet-sub">Wer Inhaber wird, vergibt die Rollen, lädt Chefs ein und kann das Projekt löschen. Du bleibst als Chef dabei.</div><div class="fld" id="prj-ueb-titel">Neuer Inhaber</div>' + (chefs.length ? '<div class="prj-schnell prj-ueb-wahl" role="group" aria-labelledby="prj-ueb-titel">' + wahl + "</div>" : '<p class="sub">Gerade ist kein Chef dabei. Mach zuerst jemanden zum Chef.</p>') + '<p class="sub">Inhaber kann nur ein Chef werden. So bekommt niemand überraschend alle Rechte, dem vorher nichts zugetraut war.</p>' + blattFuss(knopf + abbrechen, abbrechen + knopf));
  }
  function bestaetigen(titel, text, knopf, aktion, attrs) {
    var ja = '<button type="button" class="btn btn-danger" data-action="' + aktion + '"' + attrs + ">" + esc(knopf) + "</button>";
    var nein = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
    UI.openSheet('<div class="sheet-title">' + esc(titel) + '</div><div class="sheet-sub">' + esc(text) + "</div>" + blattFuss(ja + nein, nein + ja));
  }
  function warte(el, text) {
    if (el) {
      el.disabled = true;
      el.setAttribute("data-alt", el.textContent);
      el.textContent = text || "…";
    }
  }
  function wieder(el) {
    if (el) {
      el.disabled = false;
      el.textContent = el.getAttribute("data-alt") || el.textContent;
    }
  }
  function schief(el, err) {
    wieder(el);
    fehlerSetzen(err);
  }
  function fehlerSetzen(err) {
    var f = document.getElementById("ag-fehler");
    var msg = err && err.message ? String(err.message) : "Das ging nicht.";
    var d = err && err.daten;
    var was = msg, warum = "", tun = "";
    if (d && typeof d.warum === "string" && d.warum) {
      tun = typeof d.tun === "string" ? d.tun : "";
      was = tun && msg.slice(-tun.length) === tun ? msg.slice(0, msg.length - tun.length).trim() : msg;
      warum = d.warum;
    } else if (/^Keine Verbindung/i.test(msg)) {
      was = "Das ging gerade nicht.";
      warum = "Dein Gerät hat keine Verbindung zum Server.";
      tun = "Verbindung prüfen und noch einmal tippen.";
    }
    if (!f) {
      UI.toast(warum ? was + " " + warum : was);
      return;
    }
    if (!warum) {
      f.textContent = was;
    } else {
      f.innerHTML = '<span class="prj-f-was">' + esc(was) + '</span> <span class="prj-f-warum">' + esc(warum) + "</span>" + (tun ? ' <span class="prj-f-tun">' + esc(tun) + "</span>" : "");
    }
    try {
      if (f.scrollIntoView) {
        f.scrollIntoView({
          block: "nearest"
        });
      }
    } catch (e) {}
  }
  function action(a, el, ev) {
    if (!/^(prj|aufg|ag)-/.test(a)) {
      return false;
    }
    var pid = el.getAttribute("data-p");
    var zid = el.getAttribute("data-z");
    var aid = el.getAttribute("data-a");
    if (a === "prj-neu") {
      neuBlatt();
    } else if (a === "prj-alle") {
      location.hash = "#/projekte";
    } else if (a === "prj-oeffnen") {
      location.hash = "#/projekte?p=" + pid;
    } else if (a === "prj-sicht") {
      ansicht = el.getAttribute("data-w") || "offen";
      UI.merken("projekt-ansicht", ansicht);
      render(true);
    } else if (a === "prj-einladen") {
      einladenBlatt(pid);
    } else if (a === "prj-menue") {
      menueBlatt(pid);
    } else if (a === "prj-anlegen") {
      var name = (document.getElementById("prj-name") || {}).value || "";
      if (!name.trim()) {
        agFehler("Bitte einen Namen.");
        return true;
      }
      warte(el, "Wird angelegt …");
      call("projekt_anlegen", {
        name: name.trim(),
        beschreibung: ((document.getElementById("prj-beschr") || {}).value || "").trim()
      }).then(function(j2) {
        UI.closeSheet();
        uebersicht = null;
        location.hash = "#/projekte?p=" + j2.projekt.id;
        ladeProjekt(j2.projekt.id, function() {
          zeichnenBald();
          einladenBlatt(j2.projekt.id);
        });
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "prj-einladen-senden") {
      var adr = ((document.getElementById("prj-adresse") || {}).value || "").trim();
      if (!adr) {
        agFehler("Bitte eine Adresse.");
        return true;
      }
      var rolle = (document.getElementById("prj-rolle") || {}).value || "mitarbeiter";
      warte(el, "Wird eingeladen …");
      call("einladen", {
        projekt: pid,
        adresse: adr,
        rolle: rolle
      }).then(function(j2) {
        wieder(el);
        var feld = document.getElementById("prj-adresse");
        if (feld) {
          feld.value = "";
          feld.focus();
        }
        agFehler("");
        UI.toast((j2.name || "Die Person") + " ist eingeladen und bekommt eine Mail.");
        ladeProjekt(pid, function() {
          nachholen = true;
        });
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "prj-einladung") {
      var ja = el.getAttribute("data-ja") === "1";
      if (UI.sheetOpen()) {
        UI.closeSheet();
      }
      warte(el);
      call("einladung_antworten", {
        projekt: pid,
        annehmen: ja
      }).then(function() {
        UI.toast(ja ? "Du bist jetzt dabei." : "Einladung abgelehnt.");
        auffrischen();
        if (ja) {
          location.hash = "#/projekte?p=" + pid;
        }
      }, function(err) {
        wieder(el);
        UI.toast(err && err.message ? err.message : "Das ging nicht.");
      });
    } else if (a === "prj-programm") {
      raumTippen(el.getAttribute("data-prog") || "");
    } else if (a === "prj-raum-weg") {
      var eigenW = el.getAttribute("data-w") !== "beitreten";
      if (el.parentNode) {
        Array.prototype.forEach.call(el.parentNode.querySelectorAll('[data-action="prj-raum-weg"]'), function(b) {
          var an2 = b === el;
          b.setAttribute("aria-pressed", an2 ? "true" : "false");
          b.classList.toggle("active", an2);
        });
      }
      var teilE = document.getElementById("prj-raum-eigen"), teilB = document.getElementById("prj-raum-beitreten");
      if (teilE) {
        teilE.hidden = !eigenW;
      }
      if (teilB) {
        teilB.hidden = eigenW;
      }
      var losK = document.getElementById("prj-raum-los");
      if (losK) {
        losK.textContent = eigenW ? "Raum anlegen" : "Anfrage senden";
        losK.setAttribute("data-w", eigenW ? "eigen" : "beitreten");
      }
      agFehler("");
      var fokusF = document.getElementById(eigenW ? "prj-raum-name" : "prj-raum-adresse");
      if (fokusF) {
        fokusF.focus();
      }
    } else if (a === "prj-raum-los") {
      var rp = UI.programmRaum(el.getAttribute("data-prog") || "");
      if (!rp) {
        return true;
      }
      if (el.getAttribute("data-w") === "beitreten") {
        var radr = ((document.getElementById("prj-raum-adresse") || {}).value || "").trim();
        if (!radr) {
          agFehler("Bitte die Adresse des Inhabers oder eines Chefs eintippen.");
          return true;
        }
        warte(el, "Wird gesendet …");
        call("projekt_anfragen", {
          programm: rp.id,
          adresse: radr
        }).then(function() {
          UI.closeSheet();
          UI.toast("Anfrage gesendet. Du bist dabei, sobald sie angenommen ist.");
          auffrischen();
        }, function(err) {
          if (raumKommt(err)) {
            wieder(el);
            agFehler(RAUM_KOMMT);
            return;
          }
          schief(el, err);
          if (err && err.daten && err.daten.code === "programm_schon") {
            ladeUebersicht(zeichnenBald);
          }
        });
      } else {
        var rname = ((document.getElementById("prj-raum-name") || {}).value || "").trim();
        warte(el, "Wird angelegt …");
        call("projekt_anlegen", {
          programm: rp.id,
          name: rname
        }).then(function(j2) {
          UI.closeSheet();
          UI.toast("Raum angelegt.");
          uebersicht = null;
          location.hash = "#/projekte?p=" + j2.projekt.id;
          auffrischen(j2.projekt.id);
        }, function(err) {
          if (raumKommt(err)) {
            wieder(el);
            agFehler(RAUM_KOMMT);
            return;
          }
          schief(el, err);
          if (err && err.daten && err.daten.code === "programm_schon") {
            ladeUebersicht(zeichnenBald);
          }
        });
      }
    } else if (a === "prj-anfrage-weg") {
      warte(el, "Wird zurückgezogen …");
      call("projekt_anfrage_zurueckziehen", {
        projekt: pid
      }).then(function() {
        UI.closeSheet();
        UI.toast("Anfrage zurückgezogen.");
        auffrischen();
      }, function(err) {
        schief(el, err);
        ladeUebersicht(zeichnenBald);
      });
    } else if (a === "prj-anfrage") {
      var aPerson = el.getAttribute("data-person") || "";
      if (el.getAttribute("data-ja") === "1") {
        anfrageAntworten(el, pid, aPerson, true);
      } else {
        bestaetigen("Anfrage ablehnen?", "Die Person erfährt es per Post. Eine neue Anfrage an diesen Raum geht frühestens morgen.", "Ablehnen", "prj-anfrage-nein", ' data-p="' + esc(pid) + '" data-person="' + esc(aPerson) + '"');
      }
    } else if (a === "prj-anfrage-nein") {
      anfrageAntworten(el, pid, el.getAttribute("data-person") || "", false);
    } else if (a === "prj-speichern") {
      warte(el, "Wird gespeichert …");
      call("projekt_aendern", {
        projekt: pid,
        name: (document.getElementById("prj-name") || {}).value || "",
        beschreibung: (document.getElementById("prj-beschr") || {}).value || ""
      }).then(function() {
        UI.closeSheet();
        auffrischen(pid);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "prj-loeschen") {
      bestaetigen("Projekt löschen?", "Alle Aufgaben darin verschwinden für alle Mitglieder. Das lässt sich nicht zurücknehmen.", "Löschen", "prj-loeschen-ja", ' data-p="' + esc(pid) + '"');
    } else if (a === "prj-loeschen-ja") {
      warte(el);
      call("projekt_loeschen", {
        projekt: pid
      }).then(function() {
        UI.closeSheet();
        UI.toast("Projekt gelöscht.");
        delete projekte[pid];
        location.hash = "#/projekte";
        auffrischen();
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "prj-austreten" || a === "prj-entfernen") {
      var person = a === "prj-austreten" ? Api.profile ? Api.profile.id : "" : el.getAttribute("data-person");
      var d0 = projekte[pid], wer = d0 && (d0.mitglieder || []).filter(function(m) {
        return m.person === person;
      })[0];
      var satz = "Offene Aufgaben " + (a === "prj-austreten" ? "von dir" : "dieser Person") + " in diesem Projekt fallen weg. Erledigte bleiben stehen.";
      if (a === "prj-austreten" && mitNachfolge(d0)) {
        satz = (d0.nachfolger && d0.nachfolger.name ? "Nach der Regel des Projekts wird " + d0.nachfolger.name + " Inhaber: der dienstälteste Chef, ohne Chef das dienstälteste Mitglied. " : "Du bist als Letzter dabei. Das Projekt wird archiviert: gelöscht wird nichts, aber sehen kann es dann niemand mehr. ") + satz;
      }
      bestaetigen(a === "prj-austreten" ? "Austreten?" : (wer ? wer.name : "Person") + " entfernen?", satz, a === "prj-austreten" ? "Austreten" : "Entfernen", "prj-entfernen-ja", ' data-p="' + esc(pid) + '" data-person="' + esc(person) + '"');
    } else if (a === "prj-entfernen-ja") {
      var pers = el.getAttribute("data-person");
      var selbst = Api.profile && pers === Api.profile.id;
      warte(el);
      call("entfernen", {
        projekt: pid,
        person: pers
      }).then(function(j2) {
        UI.closeSheet();
        if (selbst && j2 && j2.archiviert) {
          UI.toast("Du bist ausgetreten. Das Projekt ist archiviert, gelöscht wird nichts.");
        } else if (selbst && j2 && j2.nachfolger && j2.nachfolger.name) {
          UI.toast("Du bist ausgetreten. " + j2.nachfolger.name + " ist jetzt Inhaber.");
        }
        if (selbst) {
          delete projekte[pid];
          location.hash = "#/projekte";
        }
        auffrischen(selbst ? null : pid);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "prj-uebergeben") {
      uebergebenBlatt(pid);
    } else if (a === "prj-uebergeben-wahl") {
      if (!uebergabe) {
        UI.closeSheet();
        return true;
      }
      uebergabe.person = el.getAttribute("data-person");
      uebergebenZeichnen();
    } else if (a === "prj-uebergeben-ja") {
      var ue = uebergabe;
      if (!ue || ue.laeuft) {
        return true;
      }
      if (!ue.person) {
        agFehler("Bitte wähl den Chef, der Inhaber werden soll.");
        return true;
      }
      var neuName = (((projekte[ue.projekt] || {}).mitglieder || []).filter(function(m) {
        return m.person === ue.person;
      })[0] || {}).name || "Der Chef";
      ue.laeuft = true;
      uebergebenZeichnen();
      call("projekt_inhaber_uebergeben", {
        projekt: ue.projekt,
        person: ue.person
      }).then(function(j2) {
        var nm = j2 && j2.inhaber && j2.inhaber.name ? j2.inhaber.name : neuName;
        uebergabe = null;
        UI.closeSheet();
        UI.toast(nm + " ist jetzt Inhaber. Du bist Chef.");
        auffrischen(ue.projekt);
      }, function(err) {
        if (uebergabe !== ue) {
          return;
        }
        ue.laeuft = false;
        uebergebenZeichnen();
        if (err && err.status === 404 && /Unbekannte Aktion/.test(err.message || "")) {
          fehlerSetzen({
            message: "Übergeben geht noch nicht.",
            daten: {
              warum: "Der Server ist noch nicht auf dem neuen Stand.",
              tun: "Bis dahin bleibst du Inhaber; der Admin richtet es ein."
            }
          });
          return;
        }
        fehlerSetzen(err);
      });
    } else if (a === "aufg-stand") {
      standSicht = el.getAttribute("data-w") === "verteilt" ? "verteilt" : "erhalten";
      UI.merken("projekt-stand", standSicht);
      render(true);
      var knopfNeu = document.querySelector('[data-action="aufg-stand"][data-w="' + standSicht + '"]');
      if (knopfNeu) {
        try {
          knopfNeu.focus({
            preventScroll: true
          });
        } catch (e) {}
      }
    } else if (a === "aufg-neu-laden") {
      uebStand = uebersicht ? "da" : "laeuft";
      uebAm = 0;
      meineAm = 0;
      if (meineStand !== "da" && meineStand !== "laeuft" && !meineLaeuft) {
        meine = null;
        meineStand = null;
      }
      var pNeu = projektAusHash();
      if (pNeu && !projekte[pNeu]) {
        projStand[pNeu] = "laeuft";
      }
      render(true);
      auffrischen();
    } else if (a === "aufg-oeffnen") {
      if (document.getElementById("ab-titel") && UI.blattGeschuetzt && UI.blattGeschuetzt() && UI.frageDann) {
        return UI.frageDann({
          titel: "Änderungen verwerfen?",
          satz: "Was du an der Aufgabe geändert hast, geht verloren.",
          ja: "Verwerfen",
          nein: "Weiter bearbeiten",
          gefahr: true
        }, function() {
          aufgabeBlatt(pid, aid);
        });
      }
      aufgabeBlatt(pid, aid);
    } else if (a === "aufg-haken") {
      if (el.classList.contains("an")) {
        el.classList.remove("an");
        el.setAttribute("aria-pressed", "false");
        call("wieder_offen", {
          zuteilung: zid
        }).then(function() {
          UI.toast("Wieder offen.");
          auffrischen(pid);
        }, function(err) {
          el.classList.add("an");
          el.setAttribute("aria-pressed", "true");
          UI.toast(err && err.message ? err.message : "Das ging nicht.");
        });
      } else {
        erledigenBlatt(zid, pid);
      }
    } else if (a === "aufg-erledigen") {
      erledigenBlatt(zid, pid);
    } else if (a === "aufg-erledigt") {
      warte(el, "Wird gemeldet …");
      call("erledigen", {
        zuteilung: zid,
        notiz: ((document.getElementById("ag-notiz") || {}).value || "").trim()
      }).then(function() {
        UI.closeSheet();
        UI.toast("Erledigt. Der Auftraggeber bekommt Bescheid.");
        auffrischen(pid);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-offen") {
      warte(el);
      call("wieder_offen", {
        zuteilung: zid
      }).then(function() {
        UI.closeSheet();
        UI.toast("Wieder offen.");
        auffrischen(pid);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-verschieben") {
      verschiebenBlatt(zid, pid, el.getAttribute("data-frist"));
    } else if (a === "aufg-verschoben") {
      var neu = ausLokal((document.getElementById("ag-frist-neu") || {}).value);
      if (!neu || Date.parse(neu) < Date.now()) {
        agFehler("Bitte eine Deadline in der Zukunft.");
        return true;
      }
      warte(el, "Wird verschoben …");
      call("frist_verschieben", {
        zuteilung: zid,
        frist: neu
      }).then(function() {
        UI.closeSheet();
        UI.toast("Neue Deadline: " + wann(neu) + ".");
        auffrischen(pid);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-punkt") {
      var an = el.getAttribute("data-an") === "1";
      el.classList.toggle("an", an);
      el.setAttribute("aria-pressed", String(an));
      call("punkt_haken", {
        zuteilung: zid,
        punkt: el.getAttribute("data-punkt"),
        an: an
      }).then(function() {
        ladeProjekt(pid, function() {
          if (UI.sheetOpen() && finde(pid, aid)) {
            aufgabeBlatt(pid, aid);
          }
          nachholen = true;
        });
      }, function(err) {
        el.classList.toggle("an", !an);
        el.setAttribute("aria-pressed", String(!an));
        UI.toast(err && err.message ? err.message : "Das ging nicht.");
      });
    } else if (a === "aufg-bearbeiten") {
      bearbeitenBlatt(pid, aid);
    } else if (a === "aufg-sl-haken") {
      slHaken(el);
    } else if (a === "aufg-sl-dazu") {
      feldSenden(el.getAttribute("data-k") || "");
    } else if (a === "aufg-sl-ohne") {
      var kO = el.getAttribute("data-k") || "", stO = slStand(kO);
      stO.ohne = Object.assign({}, stO.ohne);
      stO.ohne[el.getAttribute("data-ohne") || ""] = true;
      feldAktualisieren(kO);
      feldFokus(kO);
    } else if (a === "aufg-sl-fuerwahl") {
      var kF = el.getAttribute("data-k") || "", stF = slStand(kF), wF = el.getAttribute("data-w");
      if (wF === "alle") {
        stF.alleKnopf = !stF.alleKnopf;
      } else {
        stF.mich = !feldWahl(kF, feldAnalyse(kF)).ich;
      }
      stF.fehler = "";
      feldAktualisieren(kF);
    } else if (a === "aufg-sl-feldperson") {
      var kP = el.getAttribute("data-k") || "", stP = slStand(kP);
      var fP = document.getElementById(feldDomId(kP));
      if (fP) {
        stP.text = fP.value;
      }
      stP.text = stP.text.replace(/\s+$/, "") + (stP.text.trim() ? " @" : "@");
      stP.caret = stP.text.length;
      stP.vorschlagZu = false;
      stP.aktiv = null;
      stP.fehler = "";
      if (fP) {
        fP.value = stP.text;
      }
      feldAktualisieren(kP);
      feldFokus(kP, stP.caret);
    } else if (a === "aufg-sl-vorschlag") {
      vorschlagNehmen(el.getAttribute("data-k") || "", Number(el.getAttribute("data-i")) || 0);
    } else if (a === "aufg-sl-neu") {
      slListeBlatt(pid, null);
    } else if (a === "aufg-sl-liste") {
      slListeBlatt(pid, el.getAttribute("data-liste"));
    } else if (a === "aufg-sl-fuer" || a === "aufg-sl-person" || a === "aufg-sl-mit") {
      if (!slEntwurf) {
        UI.closeSheet();
        return true;
      }
      slBlattLesen();
      if (a === "aufg-sl-fuer") {
        slEntwurf.fuer = el.getAttribute("data-w") || "alle";
      } else if (a === "aufg-sl-mit") {
        slEntwurf.ichMit = !slEntwurf.ichMit;
      } else {
        var wer = el.getAttribute("data-person"), j = slEntwurf.leute.indexOf(wer);
        if (j >= 0) {
          slEntwurf.leute.splice(j, 1);
        } else {
          slEntwurf.leute.push(wer);
        }
      }
      slBlattZeichnen();
      if (a === "aufg-sl-mit") {
        var sch = document.querySelector(".sl-mit-zeile .pf-schalter");
        if (sch) {
          try {
            sch.focus();
          } catch (e) {}
        }
      }
    } else if (a === "aufg-sl-speichern") {
      slSpeichern(el);
    } else if (a === "aufg-sl-liste-weg") {
      bestaetigen("Liste löschen?", "Alle Punkte darin verschwinden, für alle, die sie sehen. Das lässt sich nicht zurücknehmen.", "Löschen", "aufg-sl-liste-weg-ja", ' data-p="' + esc(pid) + '" data-liste="' + esc(el.getAttribute("data-liste")) + '"');
    } else if (a === "aufg-sl-liste-weg-ja") {
      warte(el);
      call("schnell_liste_loeschen", {
        liste: el.getAttribute("data-liste")
      }).then(function() {
        UI.closeSheet();
        UI.toast("Liste gelöscht.");
        ladeListen(pid, zeichnenBald, true);
        ladeMeine(null, true);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-sl-weg") {
      var nWeg = Number(el.getAttribute("data-n")) || 0;
      bestaetigen(nWeg === 1 ? "Einen erledigten Punkt entfernen?" : nWeg + " erledigte Punkte entfernen?", "Entfernt wird nur, was jeder abgehakt hat, der die Liste sieht. Die Punkte verschwinden für alle.", "Entfernen", "aufg-sl-weg-ja", ' data-p="' + esc(pid) + '" data-liste="' + esc(el.getAttribute("data-liste")) + '"');
    } else if (a === "aufg-sl-weg-ja") {
      warte(el, "Wird entfernt …");
      call("schnell_erledigte_weg", {
        liste: el.getAttribute("data-liste")
      }).then(function(j2) {
        UI.closeSheet();
        UI.toast(Number(j2.entfernt) === 1 ? "Ein Punkt entfernt." : Number(j2.entfernt || 0) + " Punkte entfernt.");
        ladeListen(pid, zeichnenBald, true);
        ladeMeine(null, true);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-sl-punkt") {
      slPunktBlatt(pid, el.getAttribute("data-liste"), el.getAttribute("data-punkt"));
    } else if (a === "aufg-sl-punkt-speichern") {
      var wert = function(id) {
        return String((document.getElementById(id) || {}).value || "").trim();
      };
      var ptext = wert("slp-text"), ptag = wert("slp-tag"), pzeit = wert("slp-zeit"), pvor = wert("slp-vorlauf") || SL_VORLAUF_STANDARD;
      if (!ptext) {
        agFehler("Der Text darf nicht leer sein.");
        return true;
      }
      if (pzeit && !ptag) {
        agFehler("Zur Uhrzeit fehlt der Tag.");
        return true;
      }
      warte(el, "Wird gespeichert …");
      var paend = {
        punkt: el.getAttribute("data-punkt"),
        text: ptext,
        tag: ptag,
        zeit: pzeit,
        vorlauf: pvor === "keine" ? "keine" : Number(pvor)
      };
      if (document.getElementById("slp-wieder")) {
        paend.wiederholung = Number(wert("slp-wieder")) || 0;
      }
      call("schnell_punkt_aendern", paend).then(function() {
        UI.closeSheet();
        ladeListen(pid, zeichnenBald, true);
        ladeMeine(null, true);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-sl-punkt-weg") {
      var ptw = String((document.getElementById("slp-text") || {}).value || "").trim();
      bestaetigen("Punkt löschen?", (ptw ? "„" + ptw + "“ verschwindet " : "Der Punkt verschwindet ") + "für alle, die die Liste sehen. Das lässt sich nicht zurücknehmen.", "Löschen", "aufg-sl-punkt-weg-ja", ' data-p="' + esc(pid) + '" data-punkt="' + esc(el.getAttribute("data-punkt")) + '"');
    } else if (a === "aufg-sl-punkt-weg-ja") {
      warte(el, "Wird gelöscht …");
      call("schnell_punkt_loeschen", {
        punkt: el.getAttribute("data-punkt")
      }).then(function() {
        UI.closeSheet();
        UI.toast("Punkt gelöscht.");
        ladeListen(pid, zeichnenBald, true);
        ladeMeine(null, true);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-sl-oeffnen") {
      ansicht = "listen";
      UI.merken("projekt-ansicht", ansicht);
      if (location.hash === "#/projekte?p=" + pid) {
        render(true);
      } else {
        location.hash = "#/projekte?p=" + pid;
      }
    } else if (a === "aufg-sl-nochmal") {
      listenStand[pid] = "laeuft";
      ladeListen(pid, zeichnenBald);
      render(true);
    } else if (a === "aufg-widget-neu") {
      ladeMeine(null, true);
      ladeUebersicht();
      widgetsNeu();
    } else if (a === "aufg-aendern") {
      var feldF = document.getElementById("ab-frist");
      var daten = {
        aufgabe: aid,
        titel: (document.getElementById("ab-titel") || {}).value || "",
        beschreibung: (document.getElementById("ab-beschr") || {}).value || ""
      };
      if (feldF && feldF.value !== feldF.getAttribute("data-alt")) {
        var fr = ausLokal(feldF.value);
        if (!fr || Date.parse(fr) < Date.now()) {
          agFehler("Bitte eine Deadline in der Zukunft.");
          return true;
        }
        daten.frist = fr;
      }
      warte(el, "Wird gespeichert …");
      call("aufgabe_aendern", daten).then(function() {
        ladeProjekt(pid, function() {
          aufgabeBlatt(pid, aid);
          nachholen = true;
        });
        ladeMeine();
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-loeschen") {
      bestaetigen("Aufgabe löschen?", "Sie verschwindet für alle, denen sie zugeteilt ist.", "Löschen", "aufg-loeschen-ja", ' data-p="' + esc(pid) + '" data-a="' + esc(aid) + '"');
    } else if (a === "aufg-loeschen-ja") {
      warte(el);
      call("aufgabe_loeschen", {
        aufgabe: aid
      }).then(function() {
        UI.closeSheet();
        UI.toast("Aufgabe gelöscht.");
        auffrischen(pid);
      }, function(err) {
        schief(el, err);
      });
    } else if (a === "aufg-foto") {
      fotoGross(el.getAttribute("data-id"));
    } else if (a === "ag-neu") {
      if (projekte[pid]) {
        agNeu(pid);
      }
    } else if (a !== "ag-frist-schnell" && /^ag-/.test(a) && !entwurf) {
      UI.closeSheet();
    } else if (a === "ag-abbrechen") {
      if (UI.schliessenGewuenscht) {
        UI.schliessenGewuenscht(false);
        return true;
      }
      if (aufnahme) {
        aufnahme.rec.onstop = null;
        try {
          aufnahme.rec.stop();
        } catch (e) {}
        aufnahmeEnde();
      }
      entwurf = null;
      UI.closeSheet();
    } else if (a === "ag-fuer") {
      agLesen();
      var p = el.getAttribute("data-person");
      if (p === "alle") {
        entwurf.fuer = "alle";
      } else {
        var liste = entwurf.fuer === "alle" ? [] : entwurf.fuer.slice();
        var i = liste.indexOf(p);
        if (i >= 0) {
          liste.splice(i, 1);
        } else {
          liste.push(p);
        }
        entwurf.fuer = liste.length ? liste : "alle";
      }
      agZeichnen();
    } else if (a === "ag-frist-schnell") {
      var ziel = document.getElementById(el.getAttribute("data-ziel"));
      if (ziel) {
        ziel.value = schnellFrist(el.getAttribute("data-w"), el.getAttribute("data-basis"));
      }
    } else if (a === "ag-posten-neu") {
      agLesen();
      if (entwurf.posten.length < 10) {
        entwurf.posten.push(neuerPosten());
      }
      agZeichnen();
    } else if (a === "ag-posten-weg") {
      agLesen();
      entwurf.posten.splice(Number(el.getAttribute("data-i")), 1);
      if (!entwurf.posten.length) {
        entwurf.posten.push(neuerPosten());
      }
      agZeichnen();
    } else if (a === "ag-anhang-weg") {
      agLesen();
      entwurf.posten[Number(el.getAttribute("data-i"))].anhaenge.splice(Number(el.getAttribute("data-k")), 1);
      agZeichnen();
    } else if (a === "ag-ton") {
      tonUmschalten(Number(el.getAttribute("data-i")));
    } else if (a === "ag-senden") {
      agSenden();
    } else {
      return false;
    }
    if (ev && ev.preventDefault && el.tagName === "A") {
      ev.preventDefault();
    }
    return true;
  }
  document.addEventListener("change", function(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) {
      return;
    }
    var i = el.getAttribute("data-aufg-datei");
    if (i !== null) {
      dateienDazu(Number(i), el.files);
      el.value = "";
      return;
    }
    var slV = el.getAttribute("data-sl-vorlauf");
    if (slV) {
      slStand(slV).vorlauf = el.value;
      return;
    }
    var slW = el.getAttribute("data-sl-wieder");
    if (slW) {
      slStand(slW).wieder = el.value;
      return;
    }
    var slP = el.getAttribute("data-sl-projekt");
    if (slP) {
      merkSchreiben({
        projekt: el.value
      });
      feldAktualisieren(slP);
      return;
    }
    var person = el.getAttribute("data-aufg-rolle");
    if (person) {
      var pid = el.getAttribute("data-p");
      el.disabled = true;
      call("rolle_setzen", {
        projekt: pid,
        person: person,
        rolle: el.value
      }).then(function() {
        UI.toast("Rolle geändert.");
        ladeProjekt(pid, zeichnenBald);
      }, function(err) {
        el.disabled = false;
        UI.toast(err && err.message ? err.message : "Das ging nicht.");
        ladeProjekt(pid, zeichnenBald);
      });
    }
  });
  document.addEventListener("keydown", function(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) {
      return;
    }
    var schl = el.getAttribute("data-sl-eingabe");
    if (!schl) {
      return;
    }
    var st = slStand(schl);
    var vs = st.vorschlaege || [];
    var schonErkannt = false;
    if (vs.length && !st.vorschlagZu && ev.key === "Enter") {
      var rk = feldAnalyse(schl);
      schonErkannt = !!(rk.offen && rk.funde.some(function(f) {
        return f.start === rk.offen.start;
      }));
    }
    if (vs.length && !st.vorschlagZu && !schonErkannt) {
      var eff = typeof st.aktivEff === "number" ? st.aktivEff : -1;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        st.aktiv = ev.key === "ArrowDown" ? (eff + 1) % vs.length : eff <= 0 ? vs.length - 1 : eff - 1;
        feldAktualisieren(schl);
        return;
      }
      if (ev.key === "Enter" && !ev.isComposing && eff >= 0) {
        ev.preventDefault();
        vorschlagNehmen(schl, eff);
        return;
      }
      if (ev.key === "Escape") {
        ev.preventDefault();
        st.vorschlagZu = true;
        feldAktualisieren(schl);
        return;
      }
    }
    if (ev.key === "Enter" && !ev.isComposing) {
      ev.preventDefault();
      feldSenden(schl);
    }
  });
  document.addEventListener("input", function(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) {
      return;
    }
    var schl = el.getAttribute("data-sl-eingabe");
    if (!schl) {
      return;
    }
    var st = slStand(schl);
    st.text = el.value;
    st.caret = el.selectionEnd;
    st.fehler = "";
    st.vorschlagZu = false;
    st.aktiv = null;
    feldAktualisieren(schl);
  });
  document.addEventListener("keyup", function(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute || !/^(ArrowLeft|ArrowRight|Home|End)$/.test(ev.key)) {
      return;
    }
    var schl = el.getAttribute("data-sl-eingabe");
    if (!schl) {
      return;
    }
    var st = slStand(schl);
    if (st.caret !== el.selectionEnd) {
      st.caret = el.selectionEnd;
      feldAktualisieren(schl);
    }
  });
  document.addEventListener("focusin", function(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute || !el.getAttribute("data-sl-eingabe")) {
      return;
    }
    if (window.innerWidth > 899 || !el.scrollIntoView) {
      return;
    }
    setTimeout(function() {
      if (document.activeElement !== el) {
        return;
      }
      try {
        el.scrollIntoView({
          block: "center",
          behavior: "smooth"
        });
      } catch (e) {
        el.scrollIntoView();
      }
    }, 300);
  });
  document.addEventListener("focusout", function(ev) {
    var el = ev.target;
    if (!el || !el.closest || !el.closest("[data-aufg-widget] [data-sl-feld]") || !beobachterNachholen) {
      return;
    }
    setTimeout(function() {
      if (feldImWidgetAktiv() || !beobachterNachholen) {
        return;
      }
      beobachterNachholen = false;
      beobachter.slice().forEach(function(f) {
        try {
          f();
        } catch (e) {}
      });
    }, 250);
  });
  var sheetRoot = document.getElementById("sheet-root");
  if (sheetRoot && window.MutationObserver) {
    new MutationObserver(function() {
      if (!UI.sheetOpen()) {
        if (aufnahme) {
          aufnahme.rec.onstop = null;
          try {
            aufnahme.rec.stop();
          } catch (e) {}
          aufnahmeEnde();
        }
        entwurf = null;
        slEntwurf = null;
        uebergabe = null;
        if (nachholen) {
          nachholen = false;
          zeichnenBald();
        }
      }
    }).observe(sheetRoot, {
      childList: true
    });
  }
  function tage(fertig) {
    if (!Api.loggedIn()) {
      return null;
    }
    if (fertig && beobachter.indexOf(fertig) < 0) {
      beobachter.push(fertig);
      if (beobachter.length > 4) {
        beobachter.shift();
      }
    }
    if (meine === null) {
      ladeMeine(fertig);
      return null;
    }
    if (Date.now() - meineAm > 6e4) {
      ladeMeine(fertig);
    }
    var m = {};
    meine.forEach(function(a) {
      var t = tagIso(a.frist);
      if (!t) {
        return;
      }
      if (!m[t]) {
        m[t] = {
          offen: 0,
          erledigt: 0,
          ueber: 0,
          titel: []
        };
      }
      if (a.stand === "offen") {
        m[t].offen++;
        if (Date.parse(a.frist) < Date.now()) {
          m[t].ueber++;
        }
        m[t].titel.push(uhr(a.frist) + " " + a.titel);
      } else {
        m[t].erledigt++;
      }
    });
    schnellMitDatum().forEach(function(x) {
      if (!m[x.tag]) {
        m[x.tag] = {
          offen: 0,
          erledigt: 0,
          ueber: 0,
          titel: []
        };
      }
      m[x.tag].offen++;
      if (slUeber(x)) {
        m[x.tag].ueber++;
      }
      m[x.tag].titel.push((x.zeit ? x.zeit + " " : "") + x.text);
    });
    return m;
  }
  function amTag(tag) {
    return (meine || []).filter(function(a) {
      return tagIso(a.frist) === tag;
    }).sort(function(x, y) {
      return x.frist < y.frist ? -1 : 1;
    });
  }
  function tagZeilen(tag) {
    var l = amTag(tag);
    var sl = schnellMitDatum().filter(function(x) {
      return x.tag === tag;
    });
    if (!l.length && !sl.length) {
      return "";
    }
    return '<div class="spalten-titel" style="margin-top:12px">Aufgaben aus Projekten</div>' + l.map(meineZeile).join("") + sl.map(schnellMeinZeile).join("");
  }
  function startZeile() {
    if (!meine) {
      return "";
    }
    var offen = meine.filter(function(a) {
      return a.stand === "offen";
    }).map(function(a) {
      return {
        titel: a.titel,
        ms: Date.parse(a.frist),
        ueber: Date.parse(a.frist) < Date.now(),
        wann: wann(a.frist)
      };
    }).concat(schnellMitDatum().map(function(x2) {
      return {
        titel: x2.text,
        ms: slMs(x2),
        ueber: slUeber(x2),
        wann: slWann(x2)
      };
    })).sort(function(x2, y) {
      return x2.ms === y.ms ? 0 : x2.ms < y.ms ? -1 : 1;
    });
    if (!offen.length) {
      return "";
    }
    var ueberListe = offen.filter(function(a) {
      return a.ueber;
    });
    var ueber = ueberListe.length;
    var alleUeber = ueber >= offen.length;
    var x = alleUeber ? ueberListe[ueber - 1] : offen.filter(function(a) {
      return !a.ueber;
    })[0];
    return '<button type="button" class="aufg-start" data-action="goto" data-route="projekte"><span class="aufg-start-zahl">' + offen.length + '</span><span class="aufg-start-text"><b>' + (offen.length === 1 ? "Aufgabe offen" : "Aufgaben offen") + '</b><span class="sub">' + (ueber ? ueber + " überfällig · " : "") + (alleUeber ? "zuletzt fällig: " : "nächste: ") + esc(x.titel) + ", " + esc(x.wann) + "</span></span></button>";
  }
  var WIDGET_ZEILEN = 6;
  function widgetArt(cfg) {
    var art = cfg && (cfg.art === "projekt" || cfg.art === "schnell") ? cfg.art : "alle";
    var pid = art === "projekt" && /^[0-9a-f-]{36}$/i.test(String(cfg.projekt || "")) ? String(cfg.projekt).toLowerCase() : "";
    return {
      art: art,
      pid: pid
    };
  }
  function widgetHuelle(w, titel, zusatz, inhalt, fuss, oben) {
    return '<section class="card aufg-widget aufg-widget-' + w.art + '" data-aufg-widget="' + w.art + '"' + (w.pid ? ' data-aufg-widget-p="' + esc(w.pid) + '"' : "") + ' aria-label="' + esc(titel) + '"><div class="aufg-widget-kopf"><h3>' + esc(titel) + "</h3>" + (zusatz ? '<span class="karte-zusatz">' + zusatz + "</span>" : "") + "</div>" + (oben ? '<div class="aufg-widget-oben">' + oben + "</div>" : "") + '<div class="aufg-widget-inhalt">' + inhalt + "</div>" + (fuss ? '<div class="aufg-widget-fuss">' + fuss + "</div>" : "") + "</section>";
  }
  function widgetGruppen(aufg, schnell, ohneDatum) {
    var n = 0, rest2 = 0;
    var html = gruppiert(aufg, schnell, ohneDatum).map(function(g) {
      var zeilen = g.liste.filter(function() {
        n++;
        if (n > WIDGET_ZEILEN) {
          rest2++;
          return false;
        }
        return true;
      });
      if (!zeilen.length) {
        return "";
      }
      return '<div class="spalten-titel prj-gruppe ' + g.klasse + '">' + esc(g.name) + " <span>" + g.liste.length + "</span></div>" + zeilen.map(eintragZeile).join("");
    }).join("");
    return {
      html: html,
      n: n,
      rest: rest2
    };
  }
  function startWidget(cfg, fertig) {
    var w = widgetArt(cfg || {});
    if (fertig && beobachter.indexOf(fertig) < 0) {
      beobachter.push(fertig);
      if (beobachter.length > 4) {
        beobachter.shift();
      }
    }
    var titel = w.art === "schnell" ? "Schnelle Listen" : w.art === "projekt" ? "Projekt" : "Meine Aufgaben";
    if (w.art === "projekt" && uebersicht && uebersicht.projekte) {
      var pr = uebersicht.projekte.filter(function(x) {
        return x.id === w.pid;
      })[0];
      if (pr) {
        titel = pr.name;
      }
    }
    if (!Api.loggedIn()) {
      return widgetHuelle(w, titel, "", '<p class="sub">Nach der Anmeldung stehen hier deine Aufgaben.</p>', "");
    }
    if (meine === null || meineStand === "laeuft") {
      if (meine === null) {
        ladeMeine();
      }
      if (w.art === "projekt") {
        uebersichtNachholen();
      }
      return widgetHuelle(w, titel, "", '<p class="sub aufg-widget-laedt">Wird geholt …</p>', "");
    }
    if (Date.now() - meineAm > 6e4) {
      ladeMeine();
    }
    var alleLink = '<button type="button" class="btn-ghost btn-small" data-action="goto" data-route="projekte">Alle Projekte</button>';
    if (meineStand !== "da" && !meine.length && !meineSchnell.length) {
      return widgetHuelle(w, titel, "", '<div class="notice warn">' + esc(/noch nicht eingerichtet/i.test(meineStand) ? "Die Projekte sind auf dem Server noch nicht eingerichtet." : "Die Projekte sind gerade nicht erreichbar (" + meineStand + ").") + "</div>", '<button type="button" class="btn-ghost btn-small" data-action="aufg-widget-neu">Noch einmal</button>');
    }
    var offen = meine.filter(function(a) {
      return a.stand === "offen";
    });
    var sAlle = meineSchnell.filter(function(x) {
      return !x.lokalErledigt;
    });
    var hinweisS = meineSchnellFehler && w.art !== "alle" ? '<p class="sub sl-hinweis">Die schnellen Listen sind gerade nicht erreichbar.</p>' : "";
    if (w.art === "alle") {
      var g = widgetGruppen(offen, schnellMitDatum(), false);
      return widgetHuelle(w, titel, g.n ? g.n + " offen" : "", g.n ? g.html : '<div class="prj-leer"><div class="prj-leer-zeichen"></div><p class="sub">Nichts offen. Stark.</p></div>', (g.rest ? '<span class="sub">und ' + g.rest + " weitere</span>" : "") + alleLink);
    }
    if (w.art === "schnell") {
      var gs = widgetGruppen([], sAlle, true);
      return widgetHuelle(w, titel, gs.n ? gs.n + " offen" : "", hinweisS + (gs.n ? gs.html : '<p class="sub sl-widget-leer">Für dich ist nichts offen.</p>') + verteiltKurz(), (gs.rest ? '<span class="sub">und ' + gs.rest + " weitere</span>" : "") + alleLink, widgetFeld());
    }
    if (!w.pid) {
      return widgetHuelle(w, titel, "", '<p class="sub">Für dieses Widget ist kein Projekt gewählt.</p>', alleLink);
    }
    uebersichtNachholen();
    var dabei = !uebersicht || (uebersicht.projekte || []).some(function(x) {
      return x.id === w.pid;
    });
    if (!dabei) {
      return widgetHuelle(w, titel, "", '<p class="sub">Dieses Projekt gibt es nicht mehr, oder du bist nicht mehr dabei.</p>', alleLink);
    }
    var aHier = offen.filter(function(a) {
      return a.projekt === w.pid;
    });
    var sHier = sAlle.filter(function(x) {
      return x.projekt === w.pid;
    });
    var ga = widgetGruppen(aHier, [], false);
    var jeListe = {}, folge = [];
    sHier.forEach(function(x) {
      if (!jeListe[x.liste]) {
        jeListe[x.liste] = {
          name: x.liste_name,
          punkte: []
        };
        folge.push(x.liste);
      }
      jeListe[x.liste].punkte.push(x);
    });
    var listenHtml = folge.map(function(id) {
      var l = jeListe[id];
      return '<div class="aufg-widget-liste"><span class="aufg-widget-liste-name">' + esc(l.name) + '</span><span class="sub">' + l.punkte.length + " offen</span></div>" + l.punkte.slice(0, 3).map(schnellMeinZeile).join("");
    }).join("");
    var n = aHier.length + sHier.length;
    return widgetHuelle(w, titel, n ? n + " offen" : "", hinweisS + (n ? (ga.n ? '<div class="spalten-titel">Aufgaben</div>' + ga.html : "") + (listenHtml ? '<div class="spalten-titel">Listen</div>' + listenHtml : "") : '<div class="prj-leer"><p class="sub">In diesem Projekt ist für dich nichts offen.</p></div>'), (ga.rest ? '<span class="sub">und ' + ga.rest + " weitere</span>" : "") + '<button type="button" class="btn-ghost btn-small" data-action="prj-oeffnen" data-p="' + esc(w.pid) + '">Projekt öffnen</button>');
  }
  function uebersichtNachholen() {
    if (uebersicht === null && !uebLaeuft && Date.now() - uebAm > NEU_NACH_MS) {
      ladeUebersicht();
    }
  }
  function widgetFeld() {
    if (meineSchnellProjekte === null) {
      return "";
    }
    if (!meineSchnellProjekte.length) {
      return '<div class="sl-feld-leer"><p class="sub">Für schnelle Punkte brauchst du ein Projekt.</p><button type="button" class="btn-ghost btn-small" data-action="goto" data-route="projekte">Projekt anlegen</button></div>';
    }
    return schnellFeld({
      modus: "start"
    });
  }
  function verteiltKurz() {
    if (!meineVerteilt.length) {
      return "";
    }
    var offenV = meineVerteilt.filter(function(v) {
      return !v.erledigt_alle;
    });
    var zeigen = offenV.concat(meineVerteilt.filter(function(v) {
      return v.erledigt_alle;
    })).slice(0, 3);
    var rest2 = meineVerteilt.length - zeigen.length;
    return '<div class="spalten-titel prj-gruppe sl-verteilt-gruppe">Verteilt <span>' + (offenV.length || meineVerteilt.length) + "</span></div>" + zeigen.map(verteiltZeile).join("") + (rest2 > 0 ? '<p class="sub sl-verteilt-mehr">und ' + rest2 + " weitere verteilt</p>" : "");
  }
  function widgetsNeu() {
    if (!document.querySelectorAll) {
      return;
    }
    var karten = document.querySelectorAll("[data-aufg-widget]");
    if (!karten.length) {
      return;
    }
    var akt = document.activeElement;
    Array.prototype.forEach.call(karten, function(el) {
      var html = startWidget({
        art: el.getAttribute("data-aufg-widget"),
        projekt: el.getAttribute("data-aufg-widget-p") || ""
      });
      if (el.outerHTML === html) {
        return;
      }
      var hilfe = document.createElement("div");
      hilfe.innerHTML = html;
      var neu = hilfe.firstChild;
      if (!neu) {
        return;
      }
      var feldAlt = el.querySelector("[data-sl-feld]");
      if (feldAlt && akt && feldAlt.contains(akt) && el.children.length === neu.children.length && neu.querySelector('[data-sl-feld="' + feldAlt.getAttribute("data-sl-feld") + '"]')) {
        Array.prototype.slice.call(neu.children).forEach(function(kind, i) {
          var alt = el.children[i];
          if (!alt || alt.contains(feldAlt)) {
            return;
          }
          if (alt.outerHTML !== kind.outerHTML) {
            el.replaceChild(kind.cloneNode(true), alt);
          }
        });
        feldAktualisieren(feldAlt.getAttribute("data-sl-feld"));
        return;
      }
      el.parentNode.replaceChild(neu, el);
    });
    slFokusZurueck();
  }
  function widgetQuellen() {
    return new Promise(function(fertig) {
      var liste = function() {
        var l = [ {
          art: "alle",
          name: "Meine Aufgaben (alle Projekte)"
        }, {
          art: "schnell",
          name: "Schnelle Listen (alle Projekte)"
        } ];
        (uebersicht && uebersicht.projekte || []).forEach(function(p) {
          l.push({
            art: "projekt",
            projekt: p.id,
            name: p.name
          });
        });
        if (uebStand && uebStand !== "da" && uebStand !== "laeuft") {
          l.fehler = uebStand;
        }
        return l;
      };
      if (!Api.loggedIn() || uebersicht !== null && Date.now() - uebAm < NEU_NACH_MS) {
        fertig(liste());
        return;
      }
      ladeUebersicht(function() {
        fertig(liste());
      });
    });
  }
  function leeren() {
    uebersicht = null;
    uebStand = null;
    meine = null;
    meineStand = null;
    projekte = {};
    projStand = {};
    projAm = {};
    Object.keys(anhaenge).forEach(function(id) {
      if (/^blob:/.test(anhaenge[id])) {
        URL.revokeObjectURL(anhaenge[id]);
      }
    });
    anhangRunde++;
    anhangLaeuft = {};
    anhangFolge = [];
    if (vorschauSicht) {
      vorschauSicht.disconnect();
    }
    vorschauSchlange = [];
    vorschauAktiv = 0;
    vorschauFehler = {};
    anhaenge = {};
    entwurf = null;
    letztesHtml = null;
    uebAm = 0;
    meineAm = 0;
    meineSchnell = [];
    meineSchnellFehler = false;
    meineVerteilt = [];
    meineSchnellListen = null;
    meineSchnellProjekte = null;
    lokaleListen = [];
    feldKette = Promise.resolve();
    feldRunde++;
    rueckWeg();
    listen = {};
    listenStand = {};
    listenAm = {};
    slEingabe = {};
    slEntwurf = null;
    slFokus = null;
    stand = null;
    standStand = null;
    standAm = 0;
    standLaeuft = false;
    standWarte = [];
    uebergabe = null;
    kopfZahl();
    widgetsNeu();
  }
  var stupsWecker = null;
  Api.on("projekte", function() {
    if (stupsWecker) {
      return;
    }
    stupsWecker = setTimeout(function() {
      stupsWecker = null;
      auffrischen();
    }, 400);
  });
  document.addEventListener("visibilitychange", function() {
    if (!document.hidden && Api.loggedIn() && Date.now() - meineAm > 6e4) {
      auffrischen();
    }
  });
  var kopfKnopf = document.getElementById("btn-projekte-header");
  if (kopfKnopf) {
    kopfKnopf.addEventListener("click", function() {
      location.hash = "#/projekte";
    });
  }
  if (Api.loggedIn()) {
    setTimeout(function() {
      if (meine === null) {
        ladeMeine();
      }
      if (uebersicht === null) {
        ladeUebersicht();
      }
    }, 1200);
  }
  function zentrale() {
    if (uebersicht === null) {
      return {
        laedt: true,
        projekte: [],
        offenMir: null
      };
    }
    if (!Array.isArray(uebersicht.projekte)) {
      return {
        laedt: false,
        fehler: true,
        projekte: [],
        offenMir: null
      };
    }
    var l = uebersicht.projekte.filter(function(p) {
      return p && /^[0-9a-f-]{36}$/i.test(String(p.id || ""));
    }).map(function(p) {
      return {
        id: p.id,
        name: p.name || "Projekt",
        programm: p.programm || null,
        offen_meine: Number(p.offen_meine) || 0,
        mitglieder: Number(p.mitglieder) || 0
      };
    });
    l.sort(function(a, b) {
      return b.offen_meine - a.offen_meine || String(a.name).localeCompare(String(b.name), "de");
    });
    return {
      laedt: false,
      projekte: l,
      offenMir: l.reduce(function(s, p) {
        return s + p.offen_meine;
      }, 0)
    };
  }
  var zentraleAm = 0;
  function zentraleLaden(fertig, erzwingen) {
    if (!Api.loggedIn()) {
      return;
    }
    if (!erzwingen && uebersicht !== null && meine !== null && Date.now() - zentraleAm < 6e4) {
      return;
    }
    zentraleAm = Date.now();
    ladeUebersicht(fertig);
    ladeMeine(fertig, !!erzwingen);
  }
  function fristen(n) {
    if (meine === null) {
      return null;
    }
    var jetzt = Date.now();
    return meine.filter(function(a) {
      return a && a.stand === "offen" && a.frist && !isNaN(Date.parse(a.frist));
    }).sort(function(a, b) {
      return Date.parse(a.frist) - Date.parse(b.frist);
    }).slice(0, n || 5).map(function(a) {
      var t = Date.parse(a.frist);
      return {
        titel: a.titel || "Aufgabe",
        projekt: a.projekt,
        projekt_name: a.projekt_name || "",
        frist: a.frist,
        ueberfaellig: t < jetzt,
        wann: wann(a.frist).replace(/^(heute|morgen)/i, function(m) {
          return m.charAt(0).toUpperCase() + m.slice(1);
        })
      };
    });
  }
  return {
    zentrale: zentrale,
    zentraleLaden: zentraleLaden,
    fristen: fristen,
    render: function() {
      letztesHtml = null;
      render(false);
    },
    action: action,
    tage: tage,
    tagZeilen: tagZeilen,
    startZeile: startZeile,
    startWidget: startWidget,
    widgetQuellen: widgetQuellen,
    leeren: leeren,
    kopfZahl: kopfZahl,
    raeume: {
      stand: raeumeStand,
      von: raumVon,
      tippen: raumTippen,
      laden: ladeUebersicht
    }
  };
}();
