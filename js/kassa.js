var Kassa = function() {
  "use strict";
  var esc = UI.esc;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var MONAT = /^([0-9]{4})-(0[1-9]|1[0-2])$/;
  var MONATE = [ "Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember" ];
  var MAX_CENT = 1e10;
  var MAX_POSTEN = 50;
  var VOLL_BP = 1e4;
  var NBSP = " ";
  var ERKLAERUNG = {
    erhalten_und_gerecht: "Ich habe meinen Anteil erhalten und finde diese Aufteilung gerecht.",
    gerecht: "Ich finde diese Aufteilung gerecht."
  };
  var ROLLE = {
    inhaber: "Inhaber",
    chef: "Chef",
    mitarbeiter: "Mitarbeiter"
  };
  var STAND = {
    entwurf: {
      wort: "Entwurf",
      klasse: "pill pill-aus n-marke"
    },
    zur_unterschrift: {
      wort: "Zur Unterschrift",
      klasse: "pill pill-warte n-marke n-warn"
    },
    abgeschlossen: {
      wort: "Abgeschlossen",
      klasse: "pill pill-gut n-marke n-ok"
    },
    verworfen: {
      wort: "Verworfen",
      klasse: "pill pill-aus n-marke"
    }
  };
  var NEU_NACH_MS = 3e4;
  var NACHSEHEN_MS = 6e4;
  var RUHE_MS = 6e5;
  function ganz(x, min, max) {
    if (typeof x !== "number" || !Number.isSafeInteger(x) || x < min || x > max) {
      return null;
    }
    return x === 0 ? 0 : x;
  }
  function aufteilFehler(code, index) {
    return index === void 0 ? {
      ok: false,
      code: code
    } : {
      ok: false,
      code: code,
      index: index
    };
  }
  function restVerteilen(e, fehlend) {
    var sortiert = e.slice().sort(function(a, b) {
      return b.rest - a.rest || a.reihe - b.reihe || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    for (var i = 0; i < fehlend && i < sortiert.length; i++) {
      sortiert[i].c += 1;
    }
  }
  function aufteilen(eingabe) {
    var e = eingabe && typeof eingabe === "object" ? eingabe : {
      einnahmen_cent: null,
      posten: null
    };
    var einnahmen = ganz(e.einnahmen_cent, e.nullErlaubt === true ? 0 : 1, MAX_CENT);
    if (einnahmen === null) {
      return aufteilFehler("betrag");
    }
    if (!Array.isArray(e.posten)) {
      return aufteilFehler("form");
    }
    var liste = e.posten;
    if (liste.length > MAX_POSTEN) {
      return aufteilFehler("zu_viele");
    }
    var modus = e.modus;
    if (modus === void 0 || modus === null) {
      modus = liste.some(function(p2) {
        return p2 && typeof p2 === "object" && (p2.vorab === true || p2.bp !== void 0 && p2.bp !== null);
      }) ? "prozent" : "betrag";
    }
    if (modus !== "prozent" && modus !== "betrag") {
      return aufteilFehler("form");
    }
    var teile = [];
    var reihen = {};
    var ids = {};
    for (var i = 0; i < liste.length; i++) {
      var p = liste[i];
      if (!p || typeof p !== "object" || Array.isArray(p)) {
        return aufteilFehler("form", i);
      }
      if (p.vorab !== void 0 && p.vorab !== null && typeof p.vorab !== "boolean") {
        return aufteilFehler("form", i);
      }
      var vorab = p.vorab === true;
      var reihe = p.reihe === void 0 || p.reihe === null ? i : ganz(p.reihe, 0, 1e6);
      if (reihe === null || Object.prototype.hasOwnProperty.call(reihen, reihe)) {
        return aufteilFehler("form", i);
      }
      reihen[reihe] = true;
      if (p.id !== void 0 && p.id !== null && typeof p.id !== "string") {
        return aufteilFehler("form", i);
      }
      var id = typeof p.id === "string" ? p.id : "";
      if (id && Object.prototype.hasOwnProperty.call(ids, id)) {
        return aufteilFehler("form", i);
      }
      if (id) {
        ids[id] = true;
      }
      var bp = null, cent2 = null;
      if (modus === "betrag") {
        if (vorab) {
          return aufteilFehler("form", i);
        }
        cent2 = ganz(p.cent, 0, einnahmen);
        if (cent2 === null) {
          return aufteilFehler(ganz(p.cent, 0, MAX_CENT) === null ? "betrag" : "ueberverteilt", i);
        }
      } else if (vorab) {
        if (p.bp !== void 0 && p.bp !== null) {
          return aufteilFehler("form", i);
        }
        cent2 = ganz(p.cent, 0, einnahmen);
        if (cent2 === null) {
          return aufteilFehler(ganz(p.cent, 0, MAX_CENT) === null ? "betrag" : "ueberverteilt", i);
        }
      } else {
        bp = ganz(p.bp, 0, VOLL_BP);
        if (bp === null) {
          return aufteilFehler("prozent", i);
        }
      }
      teile.push({
        vorab: vorab,
        bp: bp,
        cent: cent2,
        reihe: reihe,
        id: id
      });
    }
    if (modus === "betrag") {
      var summe = 0;
      teile.forEach(function(t) {
        summe += t.cent;
      });
      if (summe > einnahmen) {
        return aufteilFehler("ueberverteilt");
      }
      var offen = einnahmen - summe;
      if (einnahmen === 0) {
        return {
          ok: true,
          modus: "betrag",
          posten: teile.map(function(t) {
            return {
              cent: t.cent,
              bp: 0
            };
          }),
          verteilt_cent: 0,
          offen_cent: 0,
          offen_bp: 0
        };
      }
      var e2 = teile.map(function(t) {
        var z = t.cent * VOLL_BP;
        var rest = z % einnahmen;
        return {
          c: (z - rest) / einnahmen,
          rest: rest,
          reihe: t.reihe,
          id: t.id
        };
      });
      var zo = offen * VOLL_BP;
      var restOffen = zo % einnahmen;
      var offenEintrag = {
        c: (zo - restOffen) / einnahmen,
        rest: restOffen,
        reihe: Number.MAX_SAFE_INTEGER,
        id: ""
      };
      var alle = e2.concat([ offenEintrag ]);
      var summeBp = 0;
      alle.forEach(function(x) {
        summeBp += x.c;
      });
      restVerteilen(alle, VOLL_BP - summeBp);
      return {
        ok: true,
        modus: "betrag",
        posten: teile.map(function(t, k) {
          return {
            cent: t.cent,
            bp: e2[k].c
          };
        }),
        verteilt_cent: summe,
        offen_cent: offen,
        offen_bp: offenEintrag.c
      };
    }
    var vorabSumme = 0, bpSumme = 0;
    teile.forEach(function(t) {
      if (t.vorab) {
        vorabSumme += t.cent;
      } else {
        bpSumme += t.bp;
      }
    });
    if (vorabSumme > einnahmen) {
      return aufteilFehler("ueberverteilt");
    }
    if (bpSumme > VOLL_BP) {
      return aufteilFehler("ueberverteilt");
    }
    var r = einnahmen - vorabSumme;
    var zZiel = r * bpSumme;
    var ziel2 = (zZiel - zZiel % VOLL_BP) / VOLL_BP;
    var anteile2 = teile.map(function(t) {
      if (t.vorab) {
        return null;
      }
      var z = r * t.bp;
      var rest = z % VOLL_BP;
      return {
        c: (z - rest) / VOLL_BP,
        rest: rest,
        reihe: t.reihe,
        id: t.id
      };
    });
    var echte = anteile2.filter(function(x) {
      return x !== null;
    });
    var s2 = 0;
    echte.forEach(function(x) {
      s2 += x.c;
    });
    restVerteilen(echte, ziel2 - s2);
    return {
      ok: true,
      modus: "prozent",
      posten: teile.map(function(t, k) {
        return t.vorab ? {
          cent: t.cent,
          bp: null
        } : {
          cent: anteile2[k].c,
          bp: t.bp
        };
      }),
      verteilt_cent: vorabSumme + ziel2,
      offen_cent: r - ziel2,
      offen_bp: VOLL_BP - bpSumme
    };
  }
  function tausender(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }
  function zwei(n) {
    return (n < 10 ? "0" : "") + n;
  }
  function euroFeld(cent2) {
    if (typeof cent2 !== "number" || !isFinite(cent2)) {
      return "";
    }
    var n = Math.abs(Math.trunc(cent2)), r = n % 100;
    return (cent2 < 0 ? "-" : "") + tausender((n - r) / 100) + "," + zwei(r);
  }
  function euroText(cent2) {
    return euroFeld(cent2) + NBSP + "€";
  }
  function prozentFeld(bp) {
    if (typeof bp !== "number" || !isFinite(bp)) {
      return "";
    }
    var r = bp % 100;
    return String((bp - r) / 100) + "," + zwei(r);
  }
  function prozentText(bp) {
    return prozentFeld(bp) + NBSP + "%";
  }
  var FEHLER_BETRAG = "Bitte einen Betrag wie 1.234,56 eintippen, höchstens zwei Stellen nach dem Komma.";
  function centAus(text) {
    var s = String(text === void 0 || text === null ? "" : text).replace(/[\s  ]/g, "").replace(/€|eur/gi, "");
    if (!s) {
      return {
        leer: true
      };
    }
    if (s.charAt(0) === "-" || s.charAt(0) === "−") {
      return {
        fehler: "Beträge sind nie negativ."
      };
    }
    var vorne, hinten;
    if (s.indexOf(",") >= 0) {
      var t = s.split(",");
      if (t.length !== 2) {
        return {
          fehler: FEHLER_BETRAG
        };
      }
      vorne = t[0];
      hinten = t[1];
      if (vorne.indexOf(".") >= 0) {
        if (!/^\d{1,3}(\.\d{3})+$/.test(vorne)) {
          return {
            fehler: FEHLER_BETRAG
          };
        }
        vorne = vorne.replace(/\./g, "");
      }
    } else if (s.indexOf(".") >= 0) {
      if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
        vorne = s.replace(/\./g, "");
        hinten = "";
      } else {
        var t2 = s.split(".");
        if (t2.length !== 2) {
          return {
            fehler: FEHLER_BETRAG
          };
        }
        vorne = t2[0];
        hinten = t2[1];
      }
    } else {
      vorne = s;
      hinten = "";
    }
    if (!/^\d*$/.test(vorne) || !/^\d{0,2}$/.test(hinten) || vorne === "" && hinten === "") {
      return {
        fehler: FEHLER_BETRAG
      };
    }
    vorne = vorne.replace(/^0+(?=\d)/, "");
    if (vorne.length > 9) {
      return {
        fehler: "Höchstens 100.000.000,00 €."
      };
    }
    var cent2 = Number(vorne || "0") * 100 + Number((hinten + "00").slice(0, 2));
    if (cent2 > MAX_CENT) {
      return {
        fehler: "Höchstens 100.000.000,00 €."
      };
    }
    return {
      cent: cent2
    };
  }
  function bpAus(text) {
    var s = String(text === void 0 || text === null ? "" : text).replace(/[\s  %]/g, "");
    if (!s) {
      return {
        leer: true
      };
    }
    if (s.charAt(0) === "-" || s.charAt(0) === "−") {
      return {
        fehler: "Prozent sind nie negativ."
      };
    }
    s = s.replace(",", ".");
    if (!/^\d{1,3}(\.\d{0,2})?$/.test(s)) {
      return {
        fehler: "Bitte Prozent wie 33,33 eintippen, höchstens zwei Stellen nach dem Komma."
      };
    }
    var t = s.split(".");
    var bp = Number(t[0]) * 100 + Number(((t[1] || "") + "00").slice(0, 2));
    if (bp > VOLL_BP) {
      return {
        fehler: "Höchstens 100 %."
      };
    }
    return {
      bp: bp
    };
  }
  function datumZeit(iso) {
    var d = new Date(String(iso || ""));
    if (isNaN(d.getTime())) {
      return "";
    }
    return d.toLocaleString("de-AT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  function datum(iso) {
    var d = new Date(String(iso || ""));
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("de-AT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }
  function uhrzeit() {
    var d = new Date;
    return zwei(d.getHours()) + ":" + zwei(d.getMinutes());
  }
  function monatText(monat, titel) {
    if (/^bis \d{2}\.\d{2}\.\d{4}$/.test(String(titel || ""))) {
      return "Abrechnung " + titel;
    }
    if (/^\d{2}\.\d{2}\.(\d{4})?(-\d{2}\.\d{2}\.\d{4})?$/.test(String(titel || ""))) {
      return "Abrechnung " + titel;
    }
    var m = MONAT.exec(String(monat || ""));
    var t = m ? MONATE[Number(m[2]) - 1] + " " + m[1] : String(monat || "");
    return titel ? t + " „" + titel + "“" : t;
  }
  function monatJetzt() {
    try {
      var teile = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Vienna",
        year: "numeric",
        month: "2-digit"
      }).formatToParts(new Date);
      var j = "", mo = "";
      teile.forEach(function(x) {
        if (x.type === "year") {
          j = x.value;
        }
        if (x.type === "month") {
          mo = x.value;
        }
      });
      if (/^\d{4}$/.test(j) && /^\d{2}$/.test(mo)) {
        return j + "-" + mo;
      }
    } catch (e) {}
    var d = new Date;
    return d.getFullYear() + "-" + zwei(d.getMonth() + 1);
  }
  var konto = null;
  var speicher = {
    u: {},
    k: {},
    a: {},
    o: {},
    g: {}
  };
  var raumStaende = {};
  var entwuerfe = {};
  var bearbeiten = {};
  var vorlageFuer = {};
  var einnahmeFuer = {};
  var regelVersucht = {};
  var blattNachLaden = {};
  var frisch = {};
  var gezeigt = {};
  var meldung = null;
  var letztesHtml = null;
  var nachholen = false, nachholenFokus = false, fokusNach = "";
  var kopfZuletzt = -1;
  var zeilenNr = 0;
  function leeren() {
    if (window.KassaEinfach) {
      KassaEinfach.leeren();
    }
    raumStaende = {};
    speicher = {
      u: {},
      k: {},
      a: {},
      o: {},
      g: {}
    };
    ordnerWahl = null;
    entwuerfe = {};
    bearbeiten = {};
    vorlageFuer = {};
    frisch = {};
    gezeigt = {};
    meldung = null;
    letztesHtml = null;
    nachholen = false;
    nachholenFokus = false;
    fokusNach = "";
    kopfMelden();
  }
  function ichId() {
    return Api.loggedIn() && Api.profile && Api.profile.id ? String(Api.profile.id).toLowerCase() : null;
  }
  function personOk(v) {
    return UUID.test(String(v || "")) || !!v && v === ichId();
  }
  function kontoPruefen() {
    var id = ichId();
    if (id !== konto) {
      konto = id;
      leeren();
    }
  }
  Api.on("auth-lost", function() {
    konto = null;
    leeren();
  });
  function eintrag(art, schluessel) {
    var s = speicher[art][schluessel];
    if (!s) {
      s = speicher[art][schluessel] = {
        stand: null,
        daten: null,
        fehler: null,
        am: 0,
        laeuft: false
      };
    }
    return s;
  }
  function veraltet(s, ms) {
    return !s || !s.laeuft && (!s.stand || Date.now() - s.am > (ms || NEU_NACH_MS));
  }
  function uebersicht() {
    return eintrag("u", "x");
  }
  function codeVon(e) {
    return e && e.daten && typeof e.daten.code === "string" ? e.daten.code : "";
  }
  function nichtEingerichtet(e) {
    var code = codeVon(e);
    if (code === "nicht_eingerichtet" || code === "unbekannt") {
      return true;
    }
    var satz = String(e && e.message || "");
    return !!(e && e.status === 404 && (!code || code === "kassa") && /Unbekannte Aktion|noch nicht eingerichtet/.test(satz));
  }
  function einordnen(e) {
    if (nichtEingerichtet(e)) {
      return "nicht_eingerichtet";
    }
    var code = codeVon(e);
    if (code === "nicht_frei") {
      return "nicht_frei";
    }
    if (code === "nicht_da" || e && e.status === 404) {
      return "nicht_da";
    }
    if (!e || !e.status) {
      return "netz";
    }
    return "fehler";
  }
  function fehlerTeile(e, titel) {
    var d = e && e.daten && typeof e.daten === "object" ? e.daten : {};
    var warum = typeof d.warum === "string" ? d.warum : "";
    var tun = typeof d.tun === "string" ? d.tun : "";
    var satz = String(e && e.message || "");
    if (e && e.abgebrochen) {
      return abbruchTeile(e.grund);
    }
    if (e && e.faktor === "einrichten") {
      return einrichtenTeile(warum);
    }
    if (!e || !e.status) {
      return {
        was: titel || "Keine Verbindung zum Server",
        art: "fehler",
        warum: "Die Anfrage kam nicht beim Server an" + (satz && satz !== "Keine Verbindung zum Server." ? " (" + satz.replace(/\.$/, "") + ")" : "") + ". Geändert wurde nichts.",
        schritte: [ "Internetverbindung prüfen.", "Dann noch einmal versuchen." ],
        details: uhrzeit()
      };
    }
    var was = tun && satz.slice(-tun.length) === tun ? satz.slice(0, satz.length - tun.length).trim() : satz;
    was = was.replace(/\.$/, "");
    return {
      was: was || titel || "Das ging gerade nicht",
      art: e.status >= 500 ? "fehler" : "warn",
      warum: warum,
      schritte: tun ? [ tun ] : [],
      details: "HTTP " + e.status + (d.code ? ", " + d.code : "") + ", " + uhrzeit()
    };
  }
  function abbruchTeile(grund) {
    if (grund === "abgelaufen") {
      return {
        was: "Nicht bestätigt: die Freigabe kam nicht zurück",
        art: "warn",
        warum: "Die Anfrage an dein Hauptgerät ist abgelaufen. Meist ist das Hauptgerät abgemeldet oder gerade nicht zur Hand. Ausgeführt wurde nichts.",
        schritte: [ "Auf dem Hauptgerät COMMONS öffnen und angemeldet bleiben.", "Hier noch einmal tippen und die Zahl dort bestätigen.", "Oder einen anderen Weg wählen: Passkey, Code oder Reservecode." ]
      };
    }
    if (grund === "abgelehnt") {
      return {
        was: "Auf dem Hauptgerät abgelehnt",
        art: "warn",
        warum: "Am Hauptgerät wurde die Anfrage mit Nein beantwortet. Ausgeführt wurde nichts.",
        schritte: [ "Warst du das selbst, einfach noch einmal tippen und dort zulassen.", "Warst du es nicht, im Profil unter Sicherheit alle anderen Geräte abmelden." ]
      };
    }
    if (grund === "keinweg") {
      return {
        was: "Auf diesem Gerät geht keine Bestätigung",
        art: "warn",
        warum: "Dafür braucht es deinen zweiten Faktor, und auf diesem Gerät ist gerade keiner davon nutzbar. Ausgeführt wurde nichts.",
        schritte: [ "Auf deinem Hauptgerät erledigen.", "Oder im Profil unter Sicherheit einen Passkey für dieses Gerät anlegen." ]
      };
    }
    if (grund === "abgemeldet") {
      return {
        was: "Du bist abgemeldet",
        art: "warn",
        warum: "Die Anmeldung auf diesem Gerät gilt nicht mehr. Ausgeführt wurde nichts.",
        schritte: [ "Mit deinem Zugangscode neu anmelden.", "Dann noch einmal versuchen." ]
      };
    }
    return {
      was: "Nicht bestätigt",
      art: "warn",
      warum: "Die Bestätigung mit dem zweiten Faktor wurde abgebrochen. Ohne sie zählt es nicht; ausgeführt wurde nichts.",
      schritte: [ "Noch einmal tippen und mit Passkey, Freigabe oder Code bestätigen." ]
    };
  }
  function einrichtenTeile(warum) {
    return {
      was: "Dafür brauchst du einen zweiten Faktor",
      art: "warn",
      warum: warum || "Eine Unterschrift in der Kassa gilt als echte Zustimmung zu Geld. Sie soll nur von dir kommen können, nicht von jemandem, der nur dein Gerät in der Hand hat.",
      schritte: [ "Im Profil den Bereich Sicherheit öffnen.", "Einen Passkey, die Freigabe auf dem Hauptgerät oder einen Code einrichten.", "Dann hier noch einmal tippen." ],
      knopf: {
        text: "Zum Profil",
        aktion: "kassa-profil"
      }
    };
  }
  function zustandHtml(t, id) {
    var art = t.art === "fehler" ? " n-fehler" : t.art === "warn" ? " n-warn" : "";
    var schritte = (t.schritte || []).filter(Boolean);
    return '<div class="card n-zustand kas-zustand' + art + '"' + (id ? ' id="' + esc(id) + '"' : "") + (t.art === "fehler" || t.art === "warn" ? ' role="alert"' : "") + '><h3 class="n-zustand-titel">' + esc(t.was) + "</h3>" + (t.warum ? '<p class="n-zustand-warum sub">' + esc(t.warum) + "</p>" : "") + (schritte.length ? '<ol class="n-zustand-schritte">' + schritte.map(function(s) {
      return "<li>" + esc(s) + "</li>";
    }).join("") + "</ol>" : "") + (t.knopf ? '<div class="btn-row"><button type="button" class="btn-ghost" data-action="' + esc(t.knopf.aktion) + '"' + (t.knopf.attr || "") + ">" + esc(t.knopf.text) + "</button></div>" : "") + (t.details ? '<details class="n-zustand-details"><summary>Einzelheiten</summary>' + esc(t.details) + "</details>" : "") + "</div>";
  }
  function ladeZustand(s, titel, knopfZurueck) {
    var st = s.stand;
    if (st === "nicht_eingerichtet") {
      return zustandHtml({
        was: "Die Kassa wird gerade eingerichtet",
        art: "",
        warum: "Die Seite ist schon da, der Server bekommt die Kassa mit dem nächsten Update. Bis dahin lässt sich hier noch nichts anlegen; verloren geht nichts.",
        schritte: [ "Später noch einmal hereinschauen.", "Dauert es länger als ein paar Tage, dem Admin Bescheid geben." ],
        knopf: {
          text: "Noch einmal prüfen",
          aktion: "kassa-nochmal"
        }
      });
    }
    if (st === "nicht_frei") {
      return zustandHtml({
        was: "Die Kassa ist für dein Konto noch gesperrt",
        art: "warn",
        warum: "In einer Kassa geht es um echtes Geld. Dabei sind nur Konten, die der Admin freigeschaltet hat.",
        schritte: [ "Warten, bis der Admin dein Konto freischaltet; du bekommst dazu Post.", "Dann diese Seite neu öffnen." ],
        knopf: {
          text: "Noch einmal prüfen",
          aktion: "kassa-nochmal"
        }
      });
    }
    var t = fehlerTeile(s.fehler, titel);
    if (st === "nicht_da") {
      t.art = "warn";
      if (!t.schritte.length) {
        t.schritte = [ "Zur Übersicht gehen und die Kassa dort öffnen." ];
      }
      t.knopf = knopfZurueck || {
        text: "Zur Übersicht",
        aktion: "kassa-geh",
        attr: ' data-w="uebersicht"'
      };
      return zustandHtml(t);
    }
    t.knopf = {
      text: "Noch einmal",
      aktion: "kassa-nochmal"
    };
    return zustandHtml(t);
  }
  function ruf(aktion, daten) {
    return Api.projekte(aktion, daten || {});
  }
  function holen(art, schluessel, aktion, daten, danach) {
    var s = eintrag(art, schluessel);
    if (s.laeuft) {
      s.nochmal = true;
      return s.p;
    }
    s.laeuft = true;
    s.nochmal = false;
    var meins = konto;
    s.p = ruf(aktion, daten).then(function(j) {
      if (meins !== konto) {
        return;
      }
      var vorher = s.daten;
      s.daten = j;
      s.stand = "da";
      s.fehler = null;
      if (j && Array.isArray(j.mitglieder)) {
        try {
          if (typeof UI !== "undefined" && UI.kontakteMerken) {
            UI.kontakteMerken("kassa", j.mitglieder);
          }
        } catch (e) {}
      }
      if (danach) {
        danach(j, vorher);
      }
    }, function(e) {
      if (meins !== konto) {
        return;
      }
      s.stand = einordnen(e);
      s.fehler = e;
      if (s.stand === "nicht_da" || s.stand === "nicht_eingerichtet" || s.stand === "nicht_frei") {
        s.daten = null;
      }
    }).then(function() {
      s.laeuft = false;
      s.am = Date.now();
      if (meins !== konto) {
        return null;
      }
      if (s.nochmal) {
        s.nochmal = false;
        return holen(art, schluessel, aktion, daten, danach);
      }
      kopfMelden();
      zeichnenBald();
      return null;
    });
    return s.p;
  }
  function ladeUebersicht() {
    if (window.KassaEinfach && KassaEinfach.vorladen) {
      KassaEinfach.vorladen(HELFER);
    }
    return holen("u", "x", "kassa_uebersicht", {}, standAuto);
  }
  function anteile() {
    return eintrag("u", "anteile");
  }
  function ladeAnteile() {
    return holen("u", "anteile", "kassa_meine_anteile", {});
  }
  function ladeKassa(k) {
    return holen("k", k, "kassa_holen", {
      kassa: k
    });
  }
  function ladeAbr(a) {
    return holen("a", a, "kassa_abrechnung_holen", {
      abrechnung: a
    }, function(j, vorher) {
      if (vorher && vorher.abrechnung && j && j.abrechnung && vorher.abrechnung.status === "zur_unterschrift" && j.abrechnung.status === "abgeschlossen") {
        frisch[a] = true;
      }
      if (j && j.kassa && UUID.test(String(j.kassa.id || "")) && veraltet(speicher.k[j.kassa.id])) {
        ladeKassa(j.kassa.id);
      }
    });
  }
  function laden(alles) {
    var z = ziel();
    var u = uebersicht();
    var ruhe = u.stand === "nicht_eingerichtet" ? RUHE_MS : NEU_NACH_MS;
    if (alles ? !u.laeuft : veraltet(u, ruhe)) {
      ladeUebersicht();
    }
    if (u.stand === "nicht_eingerichtet" && !alles) {
      return;
    }
    var an = anteile();
    if (!z.a && (alles ? !an.laeuft : veraltet(an, an.stand === "nicht_eingerichtet" ? RUHE_MS : NEU_NACH_MS))) {
      ladeAnteile();
    }
    if (z.k && (alles ? !(speicher.k[z.k] && speicher.k[z.k].laeuft) : veraltet(speicher.k[z.k]))) {
      ladeKassa(z.k);
    }
    if (z.a && (alles ? !(speicher.a[z.a] && speicher.a[z.a].laeuft) : veraltet(speicher.a[z.a]))) {
      ladeAbr(z.a);
    }
    var gl = gesamtEintrag(z.g || "ich");
    if (!z.k && (alles ? !gl.laeuft : veraltet(gl, gl.stand === "nicht_eingerichtet" ? RUHE_MS : NEU_NACH_MS))) {
      ladeGesamt(z.g || "ich");
    }
    if (z.o && (alles ? !(speicher.o[z.o] && speicher.o[z.o].laeuft) : veraltet(speicher.o[z.o]))) {
      ladeOrdner(z.o);
    }
  }
  function nachHandlung(k, a) {
    return Promise.all([ a ? ladeAbr(a) : null, k ? ladeKassa(k) : null, ladeUebersicht(), ladeAnteile(), gesamtEintrag("ich").stand ? ladeGesamt("ich") : null ]);
  }
  function kopfZeigen() {
    return !!(Api.loggedIn && Api.loggedIn());
  }
  function kopfZahl() {
    kontoPruefen();
    return offenZahl();
  }
  var kopfWecker = null;
  function offenZahl() {
    var u = speicher.u.x;
    var neu = konto && window.KassaEinfach && KassaEinfach.offenZahl ? KassaEinfach.offenZahl() : null;
    if (neu !== null) {
      return neu;
    }
    var n = konto && u && u.daten ? u.daten.offen_anzahl : 0;
    return typeof n === "number" && isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  function kopfMelden() {
    if (offenZahl() === kopfZuletzt || kopfWecker) {
      return;
    }
    kopfWecker = setTimeout(function() {
      kopfWecker = null;
      var n = offenZahl();
      if (n === kopfZuletzt) {
        return;
      }
      kopfZuletzt = n;
      if (window.App && typeof App.kopfNeu === "function") {
        try {
          App.kopfNeu();
        } catch (e) {}
      }
    }, 0);
  }
  function hier() {
    return /^#\/kassa(\?|$)/.test(location.hash || "");
  }
  function ziel() {
    var h = location.hash || "";
    var k = /[?&]k=([0-9a-fA-F-]{36})(?:&|$)/.exec(h);
    var a = /[?&]a=([0-9a-fA-F-]{36})(?:&|$)/.exec(h);
    var o = /[?&]o=([0-9a-fA-F-]{36})(?:&|$)/.exec(h);
    var g = /[?&]g=(ich|[0-9a-fA-F-]{36})(?:&|$)/.exec(h);
    var kk = k ? k[1].toLowerCase() : null, aa = a ? a[1].toLowerCase() : null, oo = o ? o[1].toLowerCase() : null, gg = g ? g[1].toLowerCase() : null;
    return {
      k: kk && UUID.test(kk) ? kk : null,
      a: aa && UUID.test(aa) ? aa : null,
      o: !kk && oo && UUID.test(oo) ? oo : null,
      g: !kk && !oo && gg && (gg === "ich" || UUID.test(gg)) ? gg : null
    };
  }
  function adresse(k, a, o, g) {
    return "#/kassa" + (k ? "?k=" + k + (a ? "&a=" + a : "") : o ? "?o=" + o : g ? "?g=" + g : "");
  }
  function gehe(k, a, o, g) {
    var neu = adresse(k, a, o, g);
    meldung = null;
    if (location.hash === neu) {
      render();
    } else {
      location.hash = neu;
    }
  }
  function feldAktiv() {
    var a = document.activeElement, view = document.getElementById("view");
    return !!(a && view && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  var modalWecker = null;
  var stillHalten = false;
  function zeichnenBald() {
    if (!hier() || stillHalten) {
      return;
    }
    if (UI.modalOffen ? UI.modalOffen() : UI.sheetOpen()) {
      nachholen = true;
      if (!modalWecker) {
        modalWecker = setInterval(function() {
          if (UI.modalOffen ? UI.modalOffen() : UI.sheetOpen()) {
            return;
          }
          clearInterval(modalWecker);
          modalWecker = null;
          if (nachholen) {
            nachholen = false;
            zeichnenBald();
          }
        }, 400);
      }
      return;
    }
    if (feldAktiv()) {
      nachholenFokus = true;
      return;
    }
    zeichnen();
  }
  function schreiben(html) {
    var view = document.getElementById("view");
    if (!view || !hier()) {
      return;
    }
    if (html === letztesHtml && view.querySelector(".kas-seite")) {
      fokusSetzen();
      return;
    }
    var a = document.activeElement;
    var fokusId = fokusNach || (a && view.contains(a) && a.id ? a.id : "");
    fokusNach = "";
    letztesHtml = html;
    view.innerHTML = html;
    if (fokusId) {
      var f = document.getElementById(fokusId);
      if (f && view.contains(f)) {
        try {
          f.focus({
            preventScroll: true
          });
        } catch (e) {}
      }
    }
  }
  function fokusSetzen() {
    if (!fokusNach) {
      return;
    }
    var f = document.getElementById(fokusNach);
    fokusNach = "";
    if (f) {
      try {
        f.focus();
      } catch (e) {}
    }
  }
  function zeichnen() {
    if (!hier()) {
      return;
    }
    var z = ziel();
    var html;
    if (z.k) {
      html = kassaSeite(z.k);
    } else if (z.o) {
      html = ordnerSeite(z.o);
    } else if (z.g) {
      html = gesamtSeite(z.g);
    } else {
      html = uebersichtSeite();
    }
    schreiben(html);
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
    laden(false);
    zeichnen();
  }
  function marke(klasse, wort, attr) {
    return '<span class="' + klasse + '"' + (attr || "") + ">" + esc(wort) + "</span>";
  }
  function gruppenKopf(text, id) {
    return '<h2 class="kicker n-gruppe-kopf kas-gruppe-kopf"' + (id ? ' id="' + esc(id) + '"' : "") + ">" + esc(text) + "</h2>";
  }
  function gruppe(inhalt, extra, beschriftung) {
    return '<div class="card karte-liste n-gruppe kas-gruppe' + (extra ? " " + extra : "") + '"' + (beschriftung ? ' role="group" aria-labelledby="' + esc(beschriftung) + '"' : "") + ">" + inhalt + "</div>";
  }
  function linkZeile(o) {
    return '<div class="row clickable n-zeile n-weiter kas-zeile' + (o.klasse ? " " + o.klasse : "") + '" role="link" tabindex="0" data-action="kassa-geh"' + (o.k ? ' data-k="' + esc(o.k) + '"' : "") + (o.a ? ' data-a="' + esc(o.a) + '"' : "") + (o.o ? ' data-o="' + esc(o.o) + '"' : "") + (o.w ? ' data-w="' + esc(o.w) + '"' : "") + (o.label ? ' aria-label="' + esc(o.label) + '"' : "") + ">" + (o.fuehrung || "") + '<div class="row-main kas-zeile-text"><div class="row-title">' + o.titel + "</div>" + (o.sub ? '<div class="row-sub">' + o.sub + "</div>" : "") + "</div>" + (o.rechts ? '<div class="row-right kas-zeile-rechts">' + o.rechts + "</div>" : "") + "</div>";
  }
  function zeile(o) {
    return '<div class="row n-zeile kas-zeile' + (o.klasse ? " " + o.klasse : "") + '"' + (o.attr || "") + ">" + (o.fuehrung || "") + '<div class="row-main kas-zeile-text"><div class="row-title">' + o.titel + "</div>" + (o.sub ? '<div class="row-sub">' + o.sub + "</div>" : "") + "</div>" + (o.rechts ? '<div class="row-right kas-zeile-rechts">' + o.rechts + "</div>" : "") + "</div>";
  }
  function avatar(name2) {
    return UI.avatar(name2 || "?");
  }
  function zurueckLink(text, k) {
    return '<p class="kas-zurueck-zeile"><button type="button" class="mini-btn n-schlicht kas-zurueck" data-action="kassa-geh"' + (k ? ' data-k="' + esc(k) + '"' : ' data-w="uebersicht"') + ">" + esc("‹ " + text) + "</button></p>";
  }
  function kopfLaedt(kicker) {
    return '<div class="kicker">' + esc(kicker) + '</div><div class="page-head-row"><h1 class="page-title"><span class="laedt kas-titel-laedt">…</span></h1></div>';
  }
  function laedtListe(n) {
    var z = "";
    for (var i = 0; i < n; i++) {
      z += '<div class="row n-zeile kas-zeile kas-laedt"><div class="row-main"><div class="row-title"><span class="laedt">…</span></div><div class="row-sub"><span class="laedt">…</span></div></div></div>';
    }
    return gruppe(z, "kas-laedt-gruppe");
  }
  function seite(art, html, breit) {
    return '<div class="kas-seite kas-' + art + (breit ? " kas-breit" : "") + '">' + (meldung ? '<div class="kas-meldung" id="kassa-meldung">' + meldung.html + "</div>" : "") + html + "</div>";
  }
  var BREIT = "(min-width: 1100px)";
  function breitJetzt() {
    try {
      return !!(window.matchMedia && window.matchMedia(BREIT).matches);
    } catch (e) {
      return false;
    }
  }
  function zweiSpalten(oben, haupt, unten, schluss) {
    if (breitJetzt()) {
      return '<div class="kas-zwei kas-zwei-breit"><div class="kas-spalte-links">' + haupt + (schluss || "") + '</div><div class="kas-spalte-rechts">' + (oben || "") + (unten || "") + "</div></div>";
    }
    return '<div class="kas-zwei">' + (oben || "") + haupt + (unten || "") + (schluss || "") + "</div>";
  }
  try {
    var breitMq = window.matchMedia ? window.matchMedia(BREIT) : null;
    var breitWechsel = function() {
      if (hier()) {
        zeichnenBald();
      }
    };
    if (breitMq && breitMq.addEventListener) {
      breitMq.addEventListener("change", breitWechsel);
    } else if (breitMq && breitMq.addListener) {
      breitMq.addListener(breitWechsel);
    }
  } catch (e) {}
  function designNeu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  function mitEndung(feld, endung, klasse) {
    if (!designNeu()) {
      return feld;
    }
    return '<div class="n-feld-endung kas-feld-endung' + (klasse ? " " + klasse : "") + '">' + feld + '<span class="n-endung" aria-hidden="true">' + esc(endung) + "</span></div>";
  }
  function name(personen, id, ersatz) {
    var p = personen && id && personen[id];
    return p && p.name ? p.name : ersatz || "Gelöschtes Konto";
  }
  function uebersichtSeite() {
    var u = uebersicht();
    var d = u.daten;
    var gesperrt = u.stand === "nicht_eingerichtet" || u.stand === "nicht_frei";
    var kopf = UI.head("Gemeinsam abrechnen", "Kassa", "");
    if (!d && (!u.stand || u.laeuft)) {
      return seite("uebersicht", kopf + laedtListe(3));
    }
    if (!d || gesperrt) {
      return seite("uebersicht", kopf + ladeZustand(u, "Die Übersicht lädt gerade nicht") + raeumeHtml());
    }
    var html = "";
    var einl = Array.isArray(d.einladungen) ? d.einladungen.filter(function(x) {
      return UUID.test(String(x.kassa || ""));
    }) : [];
    if (einl.length) {
      html += gruppenKopf("Einladungen (" + einl.length + ")", "kassa-g-einl") + gruppe(einl.map(function(x) {
        return '<div class="row n-zeile kas-zeile kas-einladung"><div class="row-main kas-zeile-text"><div class="row-title">' + esc(x.name) + '</div><div class="row-sub">' + esc((x.von_name || "Jemand") + " lädt dich ein, als " + (ROLLE[x.rolle] || "Mitarbeiter") + ". " + (x.programm ? RAUM_SICHT : "Alle in der Kassa sehen alle Beträge.")) + '</div></div><div class="btn-row kas-einladung-knoepfe"><button type="button" class="mini-btn" data-action="kassa-einladung" data-k="' + esc(x.kassa) + '" data-w="nein" aria-label="' + esc("Einladung in " + x.name + " ablehnen") + '">Ablehnen</button><button type="button" class="mini-btn kas-annehmen" data-action="kassa-einladung" data-k="' + esc(x.kassa) + '" data-w="ja" aria-label="' + esc("Einladung in " + x.name + " annehmen") + '">Annehmen</button></div></div>';
      }).join(""), "kas-einladungen", "kassa-g-einl");
    }
    html = window.KassaEinfach ? KassaEinfach.start(HELFER, html) : html;
    var archiv = (Array.isArray(d.kassen) ? d.kassen : []).filter(function(x) {
      return UUID.test(String(x.id || "")) && x.archiviert;
    });
    var mehr = raeumeHtml() + (archiv.length ? gruppenKopf("Archiviert (" + archiv.length + ")", "kassa-g-archiv") + gruppe(archiv.map(function(x) {
      return linkZeile({
        k: x.id,
        titel: esc(x.name),
        sub: "",
        rechts: marke("pill pill-aus n-marke n-archiv", "Archiviert")
      });
    }).join(""), "kas-kassen kas-archiviert", "kassa-g-archiv") : "") + gesamtBereich() + (anteileKopf() || anteileLeer()) + auszahlungVerlauf();
    html += '<details class="kas-mehr"><summary class="kicker n-gruppe-kopf kas-gruppe-kopf">Mehr: Programm-Räume, Archiv, frühere Abrechnungen</summary>' + mehr + "</details>";
    var vorne = u.stand !== "da" && u.fehler ? veraltetHinweis(u) : "";
    return seite("uebersicht", kopf + vorne + '<div class="kas-start">' + html + "</div>");
  }
  function veraltetHinweis(s) {
    var t = fehlerTeile(s.fehler, "Nicht aktuell");
    return '<div class="notice warn kas-hinweis" role="status"><p><b>Nicht aktuell.</b> Was du siehst, ist der Stand von ' + esc(datumZeit(new Date(s.am - 1).toISOString()) || "vorhin") + ". " + esc(t.warum || t.was) + '</p><div class="btn-row"><button type="button" class="mini-btn" data-action="kassa-nochmal">Noch einmal laden</button></div></div>';
  }
  var RAUM_SICHT = "Alle im Raum sehen den Stand des Inhabers aus dem Programm und jede Abrechnung mit allen Beträgen.";
  function raeumeDa(d) {
    return !!(d && d.programme && typeof d.programme === "object" && !Array.isArray(d.programme));
  }
  function raumVon(prog) {
    var d = uebersicht().daten;
    var e = raeumeDa(d) && Object.prototype.hasOwnProperty.call(d.programme, prog) ? d.programme[prog] : null;
    return e && typeof e === "object" && UUID.test(String(e.kassa || "")) ? e : null;
  }
  function raeumeStand() {
    var u = uebersicht(), d = u.daten;
    var st = {};
    UI.PROGRAMM_RAEUME.forEach(function(p) {
      var art, text;
      if (u.stand === "nicht_eingerichtet" || d && !raeumeDa(d) && !d.programme_fehler) {
        art = "kommt";
        text = "Kommt mit dem nächsten Update";
      } else if (d && d.programme_fehler) {
        art = "fehler";
        text = "Gerade nicht lesbar";
      } else if (!d) {
        art = u.stand && !u.laeuft ? "fehler" : "laedt";
        text = art === "fehler" ? "Gerade nicht lesbar" : "";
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
          text = (e.archiviert ? "Archiviert" : e.rolle === "inhaber" ? "Dein Raum" : "Dabei als " + (ROLLE[e.rolle] || "Mitglied")) + (n > 0 ? " · " + n + (n === 1 ? " Anfrage" : " Anfragen") : "");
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
      UI.programmeNeuZeichnen("kassa", zeichnenBald);
    }
    return UI.programmKacheln({
      aktion: "kassa-programm",
      staende: raeumeStand(),
      titelId: "kassa-g-programme",
      bereich: "kassa",
      satz: "Je Programm hast du genau einen Raum: deinen eigenen oder den von jemand anderem."
    });
  }
  function kommtTeile(p) {
    return {
      was: "Kommt mit dem nächsten Update",
      art: "",
      warum: "Der Server kennt die Räume je Programm noch nicht. Sobald das Update da ist, legst du hier deinen Raum für " + p.name + " an oder trittst einem bei. Verloren geht nichts.",
      schritte: [ "Später noch einmal hereinschauen." ]
    };
  }
  function raumTippen(prog) {
    var p = UI.programmRaum(prog);
    if (!p) {
      return;
    }
    var st = raeumeStand()[prog];
    if (st.art === "laedt") {
      ladeUebersicht();
      return;
    }
    if (st.art === "kommt") {
      blatt(p.name, zustandHtml(kommtTeile(p)), "", '<button type="button" class="btn" data-action="close-sheet">Fertig</button>');
      return;
    }
    if (st.art === "fehler") {
      ladeUebersicht();
      blatt(p.name, zustandHtml({
        was: "Gerade nicht lesbar",
        art: "warn",
        warum: "Deine Räume ließen sich eben nicht laden. Geändert wurde nichts.",
        schritte: [ "Kurz warten und die Kachel noch einmal tippen.", "Hilft das nicht, die Verbindung prüfen." ]
      }), "", '<button type="button" class="btn" data-action="close-sheet">Fertig</button>');
      return;
    }
    var e = raumVon(prog);
    if (!e) {
      raumBlatt(p);
      return;
    }
    if (e.stand === "dabei") {
      gehe(e.kassa, null);
      return;
    }
    if (e.stand === "eingeladen") {
      blatt(p.name, '<p class="sub kas-raum-satz">' + esc((e.von_name || "Jemand") + " lädt dich in „" + (e.name || p.name) + "“ ein, als " + (ROLLE[e.rolle] || "Mitarbeiter") + ". " + RAUM_SICHT) + '</p><p class="sub n-feld-hilfe">Nimmst du an, ist das dein Raum für ' + esc(p.name) + ". Lehnst du ab, kannst du einen eigenen anlegen oder woanders anfragen.</p>", "", '<button type="button" class="btn-ghost" data-action="kassa-einladung" data-k="' + esc(e.kassa) + '" data-w="nein">Ablehnen</button><button type="button" class="btn" data-action="kassa-einladung" data-k="' + esc(e.kassa) + '" data-w="ja">Annehmen</button>');
      return;
    }
    blatt(p.name, '<p class="sub kas-raum-satz">' + esc("Deine Anfrage an „" + (e.name || p.name) + "“" + (e.inhaber_name ? " (Inhaber " + e.inhaber_name + ")" : "") + " wartet" + (datum(e.seit) ? " seit " + datum(e.seit) : "") + ". Erst wenn der Inhaber oder ein Chef annimmt, bist du dabei.") + '</p><p class="sub n-feld-hilfe">' + esc("Solange sie wartet, legst du für " + p.name + " keinen eigenen Raum an und fragst nirgends sonst an.") + "</p>", "", '<button type="button" class="btn-ghost btn-danger" data-action="kassa-anfrage-weg" data-k="' + esc(e.kassa) + '">Anfrage zurückziehen</button><button type="button" class="btn" data-action="close-sheet">Fertig</button>');
  }
  function raumBlatt(p) {
    var dom = Api.mailDomain || "commons.post";
    var feld = '<input type="text" id="kassa-raum-adresse" data-adressfeld inputmode="email" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="60" placeholder="' + esc(designNeu() ? "name" : "name@" + dom) + '" aria-describedby="kassa-raum-adresse-hilfe kassa-raum-adresse-fehler">';
    blatt(p.name, '<p class="sub kas-raum-satz">Je Programm hast du genau einen Raum: deinen eigenen oder den von jemand anderem. Was du hier wählst, gilt, bis du wieder austrittst.</p><div class="seg-row n-segment kas-raum-wahl" role="group" aria-label="Wie du zu deinem Raum kommst"><button type="button" class="seg active" aria-pressed="true" data-action="kassa-raum-weg" data-w="eigen">Eigener Raum</button><button type="button" class="seg" aria-pressed="false" data-action="kassa-raum-weg" data-w="beitreten">Bei jemandem beitreten</button></div><div class="kas-raum-teil" id="kassa-raum-eigen"><label class="fld n-feld-label" for="kassa-raum-name">Name des Raums</label><input type="text" id="kassa-raum-name" maxlength="80" autocomplete="off" value="' + esc(p.name) + '" aria-describedby="kassa-raum-name-hilfe kassa-raum-name-fehler">' + feldFehler("kassa-raum-name", null) + '<p class="sub n-feld-hilfe" id="kassa-raum-name-hilfe">Du wirst Inhaber und lädst die anderen ein. Die Zahlen aus ' + esc(p.name) + ' rechnet dein Gerät; alle im Raum sehen deinen Stand und jede Abrechnung.</p></div><div class="kas-raum-teil" id="kassa-raum-beitreten" hidden><label class="fld n-feld-label" for="kassa-raum-adresse">COMMONS-Adresse des Inhabers oder eines Chefs</label>' + mitEndung(feld, "@" + dom) + '<p class="sub n-feld-hilfe" id="kassa-raum-adresse-hilfe">' + esc((designNeu() ? "Nur den Namen tippen, die Endung @" + dom + " steht schon da. " : "") + "Der Inhaber oder ein Chef muss deine Anfrage annehmen; erst dann bist du dabei, als Mitarbeiter.") + "</p>" + feldFehler("kassa-raum-adresse", null) + "</div>", "", abbrechenKnopf() + '<button type="button" class="btn" data-action="kassa-raum-los" data-prog="' + esc(p.id) + '" data-w="eigen" id="kassa-raum-los">Raum anlegen</button>');
  }
  function raumWeg(el, w) {
    var eigen = w !== "beitreten";
    var reihe = el.parentNode;
    if (reihe) {
      Array.prototype.forEach.call(reihe.querySelectorAll('[data-action="kassa-raum-weg"]'), function(b) {
        var an = b === el;
        b.setAttribute("aria-pressed", an ? "true" : "false");
        b.classList.toggle("active", an);
      });
    }
    var a = document.getElementById("kassa-raum-eigen"), b2 = document.getElementById("kassa-raum-beitreten");
    if (a) {
      a.hidden = !eigen;
    }
    if (b2) {
      b2.hidden = eigen;
    }
    var k = knopfVon("kassa-raum-los");
    if (k) {
      k.textContent = eigen ? "Raum anlegen" : "Anfrage senden";
      k.setAttribute("data-w", eigen ? "eigen" : "beitreten");
    }
    blattMeldung(null);
    var f = document.getElementById(eigen ? "kassa-raum-name" : "kassa-raum-adresse");
    if (f) {
      try {
        f.focus();
      } catch (e) {}
    }
  }
  function raumLos(prog, w) {
    var p = UI.programmRaum(prog);
    if (!p) {
      return;
    }
    var dom = String(Api.mailDomain || "commons.post").toLowerCase();
    if (w === "beitreten") {
      var f = document.getElementById("kassa-raum-adresse");
      var roh = f ? f.value.trim().toLowerCase() : "";
      if (roh.slice(-(dom.length + 1)) === "@" + dom) {
        roh = roh.slice(0, -(dom.length + 1));
      }
      roh = roh.replace(/^@/, "");
      if (!roh) {
        blattFeldFehler("kassa-raum-adresse", "Bitte die Adresse des Inhabers oder eines Chefs eintippen.");
        return;
      }
      if (roh.indexOf("@") >= 0) {
        blattFeldFehler("kassa-raum-adresse", "Anfragen geht nur an COMMONS-Adressen, sie enden auf @" + dom + ".");
        return;
      }
      if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(roh)) {
        blattFeldFehler("kassa-raum-adresse", "Eine COMMONS-Adresse hat 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich.");
        return;
      }
      blattFeldFehler("kassa-raum-adresse", "");
      laeuft(knopfVon("kassa-raum-los"), true);
      ruf("kassa_anfragen", {
        programm: prog,
        adresse: roh
      }).then(function() {
        UI.closeSheet();
        UI.toast("Anfrage gesendet. Du bist dabei, sobald sie angenommen ist.");
        ladeUebersicht();
      }, function(e) {
        laeuft(knopfVon("kassa-raum-los"), false);
        var c = codeVon(e);
        if (nichtEingerichtet(e)) {
          blattMeldung(kommtTeile(p));
          return;
        }
        if (c === "adresse" || c === "nicht_da") {
          var t = fehlerTeile(e);
          blattFeldFehler("kassa-raum-adresse", t.was + ". " + (t.warum ? t.warum + " " : "") + (t.schritte[0] || ""));
          return;
        }
        blattMeldung(fehlerTeile(e, "Die Anfrage ging nicht hinaus"));
        if (c === "programm_schon") {
          ladeUebersicht();
        }
      });
      return;
    }
    var n = document.getElementById("kassa-raum-name");
    var nameW = n ? n.value.trim() : "";
    if (nameW.length > 80) {
      blattFeldFehler("kassa-raum-name", "Höchstens 80 Zeichen.");
      return;
    }
    blattFeldFehler("kassa-raum-name", "");
    laeuft(knopfVon("kassa-raum-los"), true);
    ruf("kassa_anlegen", {
      programm: prog,
      name: nameW
    }).then(function(j) {
      UI.closeSheet();
      var id = j && j.kassa && UUID.test(String(j.kassa.id || "")) ? j.kassa.id : null;
      UI.toast("Raum angelegt.");
      ladeUebersicht();
      if (id) {
        gehe(id, null);
      }
    }, function(e) {
      laeuft(knopfVon("kassa-raum-los"), false);
      if (nichtEingerichtet(e)) {
        blattMeldung(kommtTeile(p));
        return;
      }
      blattMeldung(fehlerTeile(e, "Der Raum wurde nicht angelegt"));
      if (codeVon(e) === "programm_schon") {
        ladeUebersicht();
      }
    });
  }
  function anfrageWeg(k, el) {
    laeuft(el, true);
    ruf("kassa_anfrage_zurueckziehen", {
      kassa: k
    }).then(function() {
      if (UI.sheetOpen()) {
        UI.closeSheet();
      }
      UI.toast("Anfrage zurückgezogen.");
      ladeUebersicht();
    }, function(e) {
      laeuft(el && el.isConnected ? el : null, false);
      if (UI.sheetOpen()) {
        blattMeldung(fehlerTeile(e, "Nicht zurückgezogen"));
      } else {
        seitenMeldung(fehlerTeile(e, "Nicht zurückgezogen"));
      }
      ladeUebersicht();
    });
  }
  function anfrageAntworten(k, p, ja, el) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    var a = kd && (kd.anfragen || []).filter(function(x) {
      return x.person === p;
    })[0];
    var nm = a && a.name ? a.name : "diese Person";
    function los() {
      laeuft(el && el.isConnected ? el : null, true);
      ruf("kassa_anfrage_antworten", {
        kassa: k,
        person: p,
        annehmen: ja
      }).then(function() {
        UI.toast(ja ? nm + " ist jetzt dabei." : "Anfrage abgelehnt.");
        nachHandlung(k, null);
      }, function(e) {
        laeuft(el && el.isConnected ? el : null, false);
        seitenMeldung(fehlerTeile(e, "Die Anfrage ging gerade nicht"));
        nachHandlung(k, null);
      });
    }
    if (ja) {
      los();
      return;
    }
    UI.frageDann({
      titel: "Anfrage von " + nm + " ablehnen?",
      satz: "Die Person erfährt es per Post. Eine neue Anfrage an diesen Raum geht frühestens morgen.",
      ja: "Ablehnen",
      nein: "Abbrechen",
      gefahr: true
    }, los);
  }
  var HELFER = {
    ruf: ruf,
    esc: esc,
    euroText: euroText,
    euroFeld: euroFeld,
    prozentText: prozentText,
    prozentFeld: prozentFeld,
    centAus: centAus,
    bpAus: bpAus,
    avatar: avatar,
    neuZeichnen: function() {
      zeichnenBald();
      kopfMelden();
    }
  };
  function kassaSeite(k) {
    var s = speicher.k[k] || eintrag("k", k);
    var d = s.daten;
    if (!d) {
      var kopf0 = zurueckLink("Alle Kassen", null) + kopfLaedt("Kassa");
      if (!s.stand || s.laeuft) {
        return seite("kassa", kopf0 + laedtListe(3) + laedtListe(2));
      }
      return seite("kassa", zurueckLink("Alle Kassen", null) + UI.head("Kassa", "Kassa", "") + ladeZustand(s, "Die Kassa lädt gerade nicht"));
    }
    var kassa = d.kassa || {};
    var ich = ichId();
    var rolle = d.rolle;
    var chef = rolle === "inhaber" || rolle === "chef";
    var archiviert = !!kassa.archiviert;
    var darf = !!d.darf_bearbeiten;
    var mit = Array.isArray(d.mitglieder) ? d.mitglieder : [];
    var dabei = mit.filter(function(m) {
      return m.stand === "dabei";
    });
    var raumProg = kassa.programm ? UI.programmRaum(kassa.programm) : null;
    var neu = window.KassaEinfach ? KassaEinfach.abschnitte(k, HELFER, d) : {
      oben: "",
      haupt: ""
    };
    var html = zurueckLink("Alle Kassen", null) + UI.head("Kassa", kassa.name || "Kassa", "");
    html += '<p class="kas-marken">' + marke("pill n-marke kas-rolle", "Du bist " + (ROLLE[rolle] || "dabei")) + (raumProg ? " " + marke("pill n-marke kas-raum-marke", "Raum für " + raumProg.name) : "") + (archiviert ? " " + marke("pill pill-aus n-marke n-archiv", "Archiviert") : "") + "</p>";
    if (kassa.beschreibung) {
      html += '<p class="sub kas-beschreibung">' + esc(kassa.beschreibung) + "</p>";
    }
    if (s.stand !== "da" && s.fehler) {
      html += veraltetHinweis(s);
    }
    var oben = neu.oben;
    if (archiviert) {
      html += '<div class="notice kas-hinweis"><p>Diese Kassa ist archiviert und nur noch lesbar. Nichts wird mehr geändert, damit der Nachweis bleibt, wie er ist.' + (rolle === "inhaber" ? " Du kannst sie unten wiederherstellen." : "") + "</p></div>";
    }
    var abr = Array.isArray(d.abrechnungen) ? d.abrechnungen.filter(function(a) {
      return UUID.test(String(a.id || ""));
    }) : [];
    var offenIds = {};
    var u = uebersicht().daten;
    (u && u.offen || []).forEach(function(o) {
      offenIds[o.abrechnung] = true;
    });
    var anf = Array.isArray(d.anfragen) ? d.anfragen.filter(function(a) {
      return UUID.test(String(a.person || ""));
    }) : [];
    var kopfTeil = html;
    html = "";
    if (anf.length && !archiviert) {
      html += gruppenKopf("Anfragen (" + anf.length + ")", "kassa-g-anfragen") + gruppe(anf.map(function(a) {
        var nm = a.name || "Gelöschtes Konto";
        return '<div class="row n-zeile kas-zeile kas-anfrage">' + avatar(nm) + '<div class="row-main kas-zeile-text"><div class="row-title">' + esc(nm) + '</div><div class="row-sub">' + esc((a.handle ? a.handle + "@" + Api.mailDomain + " · " : "") + "möchte dazu" + (datum(a.am) ? ", seit " + datum(a.am) : "")) + '</div></div><div class="btn-row kas-einladung-knoepfe"><button type="button" class="mini-btn" data-action="kassa-anfrage" data-k="' + esc(k) + '" data-p="' + esc(a.person) + '" data-w="nein" aria-label="' + esc("Anfrage von " + nm + " ablehnen") + '">Ablehnen</button><button type="button" class="mini-btn kas-annehmen" data-action="kassa-anfrage" data-k="' + esc(k) + '" data-p="' + esc(a.person) + '" data-w="ja" aria-label="' + esc("Anfrage von " + nm + " annehmen") + '">Annehmen</button></div></div>';
      }).join(""), "kas-anfragen", "kassa-g-anfragen") + '<p class="sub kas-anfragen-satz">Wer angenommen wird, ist als Mitarbeiter dabei und sieht deinen Stand aus dem Programm und jede Abrechnung mit allen Beträgen.</p>';
    }
    html += neu.haupt;
    html += gruppenKopf("Mitglieder (" + dabei.length + ")", "kassa-g-mit");
    html += gruppe(mit.map(function(m) {
      var istIch = m.person === ich;
      var kann = !istIch && !archiviert && (rolle === "inhaber" || rolle === "chef") && m.rolle !== "inhaber";
      var titel = esc(m.name || "Gelöschtes Konto") + (istIch ? ' <span class="kas-du">(du)</span>' : "");
      var sub = m.stand === "eingeladen" ? "Eingeladen am " + datum(m.eingeladen_am) : m.handle ? m.handle + "@" + Api.mailDomain : "";
      var rechts = marke("pill n-marke kas-rolle", ROLLE[m.rolle] || m.rolle) + (m.stand === "eingeladen" ? " " + marke("pill pill-warte n-marke n-warn", "Eingeladen") : "") + (m.ohne_anteil ? " " + marke("pill n-marke kas-ohne-anteil", "ohne Anteil") : "");
      if (kann && UUID.test(String(m.person || ""))) {
        return '<div class="row clickable n-zeile n-weiter kas-zeile kas-mitglied" role="button" tabindex="0" data-action="kassa-mitglied" data-k="' + esc(k) + '" data-p="' + esc(m.person) + '" aria-label="' + esc((m.name || "Gelöschtes Konto") + ", " + (ROLLE[m.rolle] || "") + (m.stand === "eingeladen" ? ", eingeladen" : "") + (m.ohne_anteil ? ", ohne Anteil" : "") + ", Rolle oder Mitgliedschaft ändern") + '">' + avatar(m.name) + '<div class="row-main kas-zeile-text"><div class="row-title">' + titel + "</div>" + (sub ? '<div class="row-sub">' + esc(sub) + "</div>" : "") + '</div><div class="row-right kas-zeile-rechts">' + rechts + "</div></div>";
      }
      return zeile({
        klasse: "kas-mitglied",
        fuehrung: avatar(m.name),
        titel: titel,
        sub: sub ? esc(sub) : "",
        rechts: rechts
      });
    }).join(""), "kas-mitglieder", "kassa-g-mit");
    if (chef && !archiviert) {
      html += '<div class="btn-row kas-unter-gruppe"><button type="button" class="btn-ghost" data-action="kassa-einladen" data-k="' + esc(k) + '" id="kassa-einladen">Jemanden einladen</button></div>';
    }
    var vl = Array.isArray(d.verlauf) ? d.verlauf : [];
    if (vl.length) {
      var abrMap = {};
      abr.forEach(function(a) {
        abrMap[a.id] = a;
      });
      html += '<details class="kas-verlauf"><summary class="kicker n-gruppe-kopf kas-gruppe-kopf">Verlauf (' + vl.length + ")</summary>" + gruppe(vl.map(function(v) {
        return zeile({
          klasse: "kas-verlauf-zeile",
          titel: esc(verlaufSatz(v, abrMap)),
          sub: esc(datumZeit(v.am))
        });
      }).join(""), "kas-verlauf-liste") + "</details>";
    }
    var knoepfe = [];
    if (darf) {
      knoepfe.push('<button type="button" class="btn-ghost" data-action="kassa-aendern" data-k="' + esc(k) + '">Name und Beschreibung ändern</button>');
    }
    if (rolle === "inhaber" && !archiviert) {
      knoepfe.push('<button type="button" class="btn-ghost" data-action="kassa-uebergeben" data-k="' + esc(k) + '">Inhaber übergeben</button>');
    }
    if (darf && !archiviert) {
      knoepfe.push('<button type="button" class="btn-ghost btn-danger" data-action="kassa-archivieren" data-k="' + esc(k) + '">Archivieren</button>');
    }
    if ((rolle === "inhaber" || rolle === "chef") && archiviert) {
      knoepfe.push('<button type="button" class="btn-ghost" data-action="kassa-wiederherstellen" data-k="' + esc(k) + '">Wiederherstellen</button>');
    }
    knoepfe.push('<button type="button" class="btn-ghost btn-danger" data-action="kassa-austreten" data-k="' + esc(k) + '" aria-describedby="kassa-austreten-satz">Austreten</button>');
    var schluss = gruppenKopf("Diese Kassa", "kassa-g-selbst") + '<div class="card kas-selbst"><p class="sub kas-austreten-satz" id="kassa-austreten-satz">' + esc(austretenSatz(mit, rolle, ich)) + '</p><div class="btn-row kas-selbst-knoepfe">' + knoepfe.join("") + "</div></div>";
    var meinM = mit.filter(function(m) {
      return m.person === ich;
    })[0];
    var unten = (meinM && meinM.ohne_anteil ? '<p class="sub notice kas-hinweis kas-ohne-anteil-satz">Du bist in dieser Kassa ohne Anteil: du stehst in keiner Aufteilung und unterschreibst nur, dass sie gerecht ist.</p>' : "") + deineAnteile(k) + kassaAuszahlungen(d);
    return seite("kassa", kopfTeil + zweiSpalten(oben, html, unten, schluss), true);
  }
  function nachfolger(mit, ich) {
    var l = (mit || []).filter(function(m) {
      return m.stand === "dabei" && m.person !== ich;
    });
    if (!l.length) {
      return null;
    }
    function zeit(m) {
      var t = Date.parse(String(m.dabei_seit || ""));
      return isNaN(t) ? Infinity : t;
    }
    l.sort(function(a, b) {
      var ca = a.rolle === "chef" ? 0 : 1, cb = b.rolle === "chef" ? 0 : 1;
      return ca - cb || zeit(a) - zeit(b) || (a.person < b.person ? -1 : a.person > b.person ? 1 : 0);
    });
    return l[0];
  }
  function austretenSatz(mit, rolle, ich) {
    if (rolle !== "inhaber") {
      return "Du kannst jederzeit austreten. Danach siehst du diese Kassa nicht mehr; deine Belege in der Post bleiben.";
    }
    var n = nachfolger(mit, ich);
    if (!n) {
      return "Du bist allein in der Kassa. Trittst du aus, wird sie archiviert, nie gelöscht. Austreten bestätigst du mit deinem zweiten Faktor.";
    }
    return "Trittst du aus, übernimmt nach der Regel der Kassa " + (n.name || "ein anderes Mitglied") + (n.rolle === "chef" ? " (dienstältester Chef)" : " (dienstältestes Mitglied, es gibt keinen Chef)") + " die Rolle Inhaber. Austreten bestätigst du mit deinem zweiten Faktor.";
  }
  function verlaufSatz(v, abrMap) {
    var von = v.von_name || "Jemand", zielName = v.ziel_name || "jemanden";
    var d = v.details && typeof v.details === "object" ? v.details : {};
    var a = v.abrechnung && abrMap[v.abrechnung] ? monatText(abrMap[v.abrechnung].monat, abrMap[v.abrechnung].titel) : "eine Abrechnung";
    var nr = typeof d.nr === "number" ? " (Fassung " + d.nr + ")" : "";
    switch (v.art) {
     case "angelegt":
      return von + " hat die Kassa angelegt.";

     case "geaendert":
      return von + " hat " + felderText(d.felder) + " geändert.";

     case "eingeladen":
      return von + " hat " + zielName + " eingeladen" + (d.rolle === "chef" ? ", als Chef." : ".");

     case "beigetreten":
      return d.weg === "anfrage" && v.ziel ? von + " ist dabei, " + zielName + " hat die Anfrage angenommen." : von + " ist dabei.";

     case "abgelehnt":
      return von + " hat die Einladung abgelehnt.";

     case "rolle":
      return von + " hat " + zielName + " zum " + (d.rolle === "chef" ? "Chef" : "Mitarbeiter") + " gemacht.";

     case "entfernt":
      return von + " hat " + zielName + " aus der Kassa genommen.";

     case "ausgetreten":
      return von + " ist ausgetreten.";

     case "nachfolge":
      return v.ziel ? zielName + " ist jetzt Inhaber, weil " + von + " nicht mehr dabei ist." : "Niemand ist mehr dabei.";

     case "uebergeben":
      return von + " hat die Kassa an " + zielName + " übergeben.";

     case "archiviert":
      return d.grund === "niemand_mehr_dabei" ? "Die Kassa ist archiviert, weil niemand mehr dabei ist." : von + " hat die Kassa archiviert.";

     case "wiederhergestellt":
      return von + " hat die Kassa wiederhergestellt.";

     case "abrechnung":
      return d.regel === true ? "Monatlich: die Abrechnung " + a + " ist angelegt." : von + " hat die Abrechnung " + a + " angelegt.";

     case "fassung":
      return von + " hat " + a + " gespeichert" + nr + ".";

     case "freigegeben":
      return von + " hat " + a + " zur Unterschrift freigegeben.";

     case "zurueckgezogen":
      return von + " hat " + a + " zurück in den Entwurf genommen.";

     case "unterschrieben":
      return von + " hat " + a + " unterschrieben" + nr + ".";

     case "abgeschlossen":
      return a + " ist von allen unterschrieben" + nr + ".";

     case "geoeffnet":
      return von + " hat " + a + " wieder geöffnet" + (typeof d.grund === "string" && d.grund ? ": „" + d.grund + "“" : ".");

     case "verworfen":
      return von + " hat " + a + " verworfen.";

     case "einwand":
      return von + " hat einen Einwand zu " + a + (typeof d.text === "string" && d.text ? ": „" + d.text + "“" : ".");
    }
    return von + ": " + String(v.art || "");
  }
  function felderText(f) {
    var n = {
      name: "den Namen",
      beschreibung: "die Beschreibung",
      vorlage: "die Vorlage",
      regel: "„Monatlich abrechnen“"
    };
    var l = (Array.isArray(f) ? f : []).map(function(x) {
      return n[x];
    }).filter(Boolean);
    if (!l.length) {
      return "die Kassa";
    }
    return l.length === 1 ? l[0] : l.slice(0, -1).join(", ") + " und " + l[l.length - 1];
  }
  function feldFehler(id, f) {
    return '<p class="err-text n-feld-fehler kas-feld-fehler" id="' + esc(id) + '-fehler">' + (f ? esc(f.text) : "") + "</p>";
  }
  var sNr = 0;
  var gezeigtErh = {};
  function gesamtEintrag(g) {
    return eintrag("g", g || "ich");
  }
  function ladeGesamt(g) {
    return holen("g", g || "ich", "kassa_gesamt", g && g !== "ich" ? {
      von: g
    } : {});
  }
  function cent(x) {
    var n = Number(x);
    return isFinite(n) ? n : 0;
  }
  function anteilBalken(teile, opt) {
    opt = opt || {};
    var l = (teile || []).filter(function(t) {
      return t && cent(t.cent) > 0;
    });
    var summe = l.reduce(function(s2, t) {
      return s2 + cent(t.cent);
    }, 0);
    if (!l.length || summe <= 0) {
      return "";
    }
    var proz = function(c) {
      return Math.round(c * 1e3 / summe) / 10;
    };
    var label = (opt.titel || "Aufteilung") + ": " + l.map(function(t) {
      return t.name + " " + String(proz(t.cent)).replace(".", ",") + " %, " + euroText(cent(t.cent));
    }).join("; ");
    return '<figure class="kas-balken' + (opt.klein ? " kas-balken-klein" : "") + '">' + (opt.titel && !opt.klein ? '<figcaption class="kas-balken-titel">' + esc(opt.titel) + "</figcaption>" : "") + '<div class="kas-balken-leiste" role="img" aria-label="' + esc(label) + '">' + l.map(function(t, i) {
      return '<span class="kas-balken-teil kas-f' + (i % 6 + 1) + (t.ich ? " kas-balken-ich" : "") + (t.art === "posten" ? " kas-balken-posten" : "") + '" style="flex-grow:' + cent(t.cent) + '"></span>';
    }).join("") + "</div>" + (opt.klein ? "" : '<ul class="kas-balken-legende">' + l.map(function(t, i) {
      return '<li class="kas-balken-eintrag' + (t.ich ? " kas-balken-ich" : "") + '"><span class="kas-balken-punkt kas-f' + (i % 6 + 1) + (t.art === "posten" ? " kas-balken-posten" : "") + '" aria-hidden="true"></span><span class="kas-balken-name">' + esc(t.name) + (t.ich ? ' <span class="kas-du">(du)</span>' : "") + '</span><span class="kas-balken-wert"><span class="kas-betrag">' + esc(euroText(cent(t.cent))) + '</span> <span class="kas-prozent">' + esc(String(proz(t.cent)).replace(".", ",") + " %") + "</span></span></li>";
    }).join("") + "</ul>") + "</figure>";
  }
  function gesamtBereich() {
    var s = gesamtEintrag("ich"), d = s.daten;
    var kopf = gruppenKopf("Übersicht", "kassa-g-gesamt");
    if (!d) {
      if (!s.stand || s.laeuft) {
        return '<section class="kas-gesamt-bereich" aria-labelledby="kassa-g-gesamt" aria-busy="true">' + kopf + laedtListe(1) + "</section>";
      }
      if (s.stand === "nicht_eingerichtet" || s.stand === "nicht_frei") {
        return "";
      }
      return '<section class="kas-gesamt-bereich" aria-labelledby="kassa-g-gesamt">' + kopf + ladeZustand(s, "Die Übersicht lädt gerade nicht") + "</section>";
    }
    var su = d.summen || {};
    var html = '<section class="kas-gesamt-bereich" aria-labelledby="kassa-g-gesamt">' + kopf + gruppe(linkZeile({
      klasse: "kas-gesamt-zeile",
      titel: esc("Alle meine Kassen"),
      w: "gesamt",
      sub: esc(kassenZahl(cent(su.kassen)) + " · " + monatText(d.monat || monatJetzt()) + " zusammen " + euroText(cent(su.monat_cent))),
      fuehrung: '<span class="kas-gesamt-zeichen" aria-hidden="true"></span>',
      rechts: betrag(cent(su.anteil_erhalten_cent)) + '<span class="sub kas-gesamt-rechts-satz">dein Anteil erhalten</span>',
      label: "Alle meine Kassen, " + kassenZahl(cent(su.kassen)) + ", dein Anteil erhalten " + euroText(cent(su.anteil_erhalten_cent))
    }), "kas-gesamt-liste", "kassa-g-gesamt");
    var mir = Array.isArray(d.geteilt_mit_mir) ? d.geteilt_mit_mir.filter(function(x) {
      return x && UUID.test(String(x.eigentuemer || ""));
    }) : [];
    var einl = mir.filter(function(x) {
      return x.stand === "eingeladen";
    });
    var da = mir.filter(function(x) {
      return x.stand === "dabei";
    });
    if (einl.length) {
      html += gruppe(einl.map(function(x) {
        return '<div class="row n-zeile kas-zeile kas-einladung"><div class="row-main kas-zeile-text"><div class="row-title">' + esc("Übersicht von " + x.name) + '</div><div class="row-sub">' + esc(x.name + " möchte dir die Kassa-Übersicht zeigen. Du siehst die Summen und, wo du Mitglied bist, deinen Anteil.") + '</div></div><div class="btn-row kas-einladung-knoepfe"><button type="button" class="mini-btn" data-action="kassa-gesamt-antwort" data-g="' + esc(x.eigentuemer) + '" data-w="nein" aria-label="' + esc("Übersicht von " + x.name + " ablehnen") + '">Ablehnen</button><button type="button" class="mini-btn kas-annehmen" data-action="kassa-gesamt-antwort" data-g="' + esc(x.eigentuemer) + '" data-w="ja" aria-label="' + esc("Übersicht von " + x.name + " annehmen") + '">Annehmen</button></div></div>';
      }).join(""), "kas-einladungen");
    }
    if (da.length) {
      html += '<p class="sub kas-gesamt-mir-satz">Mit dir geteilt</p>' + gruppe(da.map(function(x) {
        return linkZeile({
          klasse: "kas-gesamt-zeile",
          titel: esc("Übersicht von " + x.name),
          sub: esc("Zuschauen, dein Anteil wo du Mitglied bist"),
          w: "gesamt-" + x.eigentuemer,
          fuehrung: avatar(x.name),
          label: "Übersicht von " + x.name
        });
      }).join(""), "kas-gesamt-liste");
    }
    return html + "</section>";
  }
  function gesamtSeite(g) {
    var s = gesamtEintrag(g), d = s.daten;
    var zur = zurueckLink("Kassa", null);
    if (!d || !d.eigentuemer) {
      if (!s.stand || s.laeuft) {
        return seite("gesamt", zur + kopfLaedt("Übersicht") + laedtListe(4));
      }
      return seite("gesamt", zur + ladeZustand(s, "Die Übersicht lädt gerade nicht"));
    }
    var eigen = d.eigentuemer.ich === true;
    var su = d.summen || {};
    var monat = d.monat || monatJetzt();
    var knopf = eigen && d.teilen ? '<button type="button" class="btn-ghost" data-action="kassa-gesamt-einladen">Übersicht teilen</button>' : "";
    var kopfTeil = zur + UI.head("Übersicht", eigen ? "Alle meine Kassen" : "Übersicht von " + (d.eigentuemer.name || "jemandem"), knopf) + '<p class="sub kas-einleitung">' + esc(eigen ? "Alles aus deinen Kassen, automatisch zusammengezählt. Unterschrieben wird weiter in jeder Kassa." : "Du schaust zu. Von Kassen, in denen du nicht Mitglied bist, siehst du nur Summen; wo du dabei bist, auch deinen Anteil.") + "</p>";
    if (s.stand !== "da" && s.fehler) {
      kopfTeil += veraltetHinweis(s);
    }
    var kacheln = [ [ "Kassen", String(cent(su.kassen)), "" ], [ monatText(monat), euroText(cent(su.monat_cent)), "abgerechnet" ], [ "Ausgezahlt", euroText(cent(su.ausgezahlt_cent)), "von allen unterschrieben" ], [ "Wartet", euroText(cent(su.offen_cent)), "auf Unterschrift" ] ];
    if (cent(su.mit_stand) > 0) {
      kacheln.push([ "Stand der Räume", vzEuro(cent(su.stand_cent)), "seit der letzten Abrechnung" ]);
    }
    var oben = '<div class="kas-gesamt-kacheln" role="list">' + kacheln.map(function(k2) {
      return '<div class="card kas-gesamt-kachel" role="listitem"><p class="kas-gesamt-kachel-titel">' + esc(k2[0]) + '</p><p class="kas-gesamt-kachel-wert">' + esc(k2[1]) + "</p>" + (k2[2] ? '<p class="sub kas-gesamt-kachel-sub">' + esc(k2[2]) + "</p>" : "") + "</div>";
    }).join("") + "</div>";
    if (cent(su.mitglied_in) > 0) {
      oben += gruppenKopf(eigen ? "Dein Anteil" : "Dein Anteil daran", "kassa-g-gesamt-anteil") + gruppe(zeile({
        klasse: "kas-summe-zeile",
        titel: esc("Erhalten"),
        sub: esc("aus " + kassenZahl(cent(su.mitglied_in)) + ", von allen unterschrieben"),
        rechts: betrag(cent(su.anteil_erhalten_cent))
      }) + zeile({
        titel: esc("Wartet auf Unterschrift"),
        rechts: betrag(cent(su.anteil_offen_cent))
      }) + zeile({
        titel: esc("Im " + monatText(monat)),
        rechts: betrag(cent(su.anteil_monat_cent))
      }), "kas-gesamt-anteil", "kassa-g-gesamt-anteil");
    } else if (!eigen) {
      oben += '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">' + esc("Du bist in keiner dieser Kassen Mitglied, dein Anteil ist 0. Du schaust zu.") + "</p></div>";
    }
    var kassen = Array.isArray(d.kassen) ? d.kassen.filter(function(k2) {
      return k2 && UUID.test(String(k2.id || ""));
    }) : [];
    var html = gruppenKopf("Kassen (" + kassen.length + ")", "kassa-g-gesamt-kassen");
    if (!kassen.length) {
      html += '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">' + esc(eigen ? "Noch keine Kassa. Sobald du in einer dabei bist, steht sie hier." : "Keine Kassa.") + "</p></div>";
    } else {
      var maxW = kassen.reduce(function(m, k2) {
        return Math.max(m, cent(k2.ausgezahlt_cent) + cent(k2.offen_cent));
      }, 0);
      html += gruppe(kassen.map(function(k2) {
        var art = k2.programm ? progName(k2.programm) || "Raum" : "Freie Kassa";
        var teile = [ art ];
        if (k2.mitglied && k2.inhaber_name) {
          teile.push("Inhaber " + k2.inhaber_name);
        }
        if (k2.stand && typeof k2.stand.ergebnis === "number") {
          teile.push("Stand " + vzEuro(k2.stand.ergebnis));
        }
        teile.push("ausgezahlt " + euroText(cent(k2.ausgezahlt_cent)));
        if (cent(k2.offen_cent) > 0) {
          teile.push(euroText(cent(k2.offen_cent)) + " warten");
        }
        var marken = k2.archiviert ? " " + marke("pill pill-aus n-marke n-archiv kas-zeilen-marke", "Archiviert") : "";
        if (k2.mitglied && cent(k2.warten) > 0) {
          marken += " " + marke("pill pill-warte n-marke n-warn kas-zeilen-marke", cent(k2.warten) === 1 ? "1 wartet auf Unterschrift" : k2.warten + " warten auf Unterschrift");
        }
        var balken = maxW > 0 ? '<span class="kas-gesamt-mini" aria-hidden="true"><span class="kas-gesamt-mini-aus" style="width:' + (cent(k2.ausgezahlt_cent) * 100 / maxW).toFixed(1) + '%"></span><span class="kas-gesamt-mini-offen" style="width:' + (cent(k2.offen_cent) * 100 / maxW).toFixed(1) + '%"></span></span>' : "";
        var rechts = k2.mitglied && k2.anteil ? betrag(cent(k2.anteil.erhalten_cent)) + '<span class="sub kas-gesamt-rechts-satz">dein Anteil</span>' : betrag(cent(k2.monat_cent));
        var o2 = {
          klasse: "kas-gesamt-kassa",
          titel: esc(k2.name),
          sub: esc(teile.join(" · ")) + marken + balken,
          fuehrung: '<span class="kas-zeichen" aria-hidden="true"></span>',
          rechts: rechts,
          label: k2.name + ", " + teile.join(", ") + (k2.mitglied && k2.anteil ? ", dein Anteil " + euroText(cent(k2.anteil.erhalten_cent)) : "")
        };
        return k2.mitglied ? linkZeile(Object.assign({
          k: k2.id
        }, o2)) : zeile(o2);
      }).join("") + zeile({
        klasse: "kas-summe-zeile",
        titel: esc("Zusammen im " + monatText(monat)),
        rechts: betrag(cent(su.monat_cent))
      }), "kas-gesamt-kassen", "kassa-g-gesamt-kassen");
    }
    var monate = Array.isArray(d.monate) ? d.monate.filter(function(m) {
      return m && MONAT.test(String(m.monat || ""));
    }) : [];
    var unten = gruppenKopf("Je Monat", "kassa-g-gesamt-monate");
    if (!monate.length) {
      unten += '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">Noch keine Abrechnung zur Unterschrift oder abgeschlossen.</p></div>';
    } else {
      var maxM = monate.reduce(function(m, x) {
        return Math.max(m, cent(x.einnahmen_cent));
      }, 0);
      unten += gruppe(monate.slice(0, 12).map(function(m) {
        var anteil = cent(m.anteil_cent);
        return zeile({
          klasse: "kas-gesamt-monat",
          titel: esc(monatText(m.monat)),
          sub: esc((m.abrechnungen === 1 ? "1 Abrechnung" : m.abrechnungen + " Abrechnungen") + (anteil > 0 ? " · dein Anteil " + euroText(anteil) + (cent(m.anteil_offen_cent) > 0 ? ", davon " + euroText(cent(m.anteil_offen_cent)) + " offen" : "") : "")) + (maxM > 0 ? '<span class="kas-gesamt-mini" aria-hidden="true"><span class="kas-gesamt-mini-aus" style="width:' + (cent(m.einnahmen_cent) * 100 / maxM).toFixed(1) + '%"></span></span>' : ""),
          rechts: betrag(cent(m.einnahmen_cent))
        });
      }).join(""), "kas-gesamt-monate", "kassa-g-gesamt-monate") + '<p class="sub kas-anteile-fuss kas-unter-gruppe">Gezählt wird der Monat der Abrechnung, aus allen Kassen dieser Übersicht.</p>';
    }
    var schluss = "";
    if (eigen) {
      var zs = Array.isArray(d.zuschauer) ? d.zuschauer.filter(function(z2) {
        return z2 && UUID.test(String(z2.person || ""));
      }) : [];
      schluss = gruppenKopf("Geteilt mit", "kassa-g-gesamt-mit") + (!d.teilen ? '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">Teilen kommt mit dem nächsten Update.</p></div>' : (zs.length ? gruppe(zs.map(function(z2) {
        return '<div class="row n-zeile kas-zeile kas-gesamt-zuschauer">' + avatar(z2.name) + '<div class="row-main kas-zeile-text"><div class="row-title">' + esc(z2.name) + '</div><div class="row-sub">' + esc(z2.stand === "dabei" ? "schaut zu seit " + datum(z2.seit) : "eingeladen am " + datum(z2.seit)) + '</div></div><div class="row-right"><button type="button" class="mini-btn" data-action="kassa-gesamt-raus" data-p="' + esc(z2.person) + '" aria-label="' + esc((z2.stand === "dabei" ? "Teilen mit " : "Einladung an ") + z2.name + " beenden") + '">' + esc(z2.stand === "dabei" ? "Beenden" : "Zurückziehen") + "</button></div></div>";
      }).join(""), "kas-gesamt-zuschauer-liste", "kassa-g-gesamt-mit") : '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">Noch mit niemandem geteilt.</p></div>') + '<p class="sub kas-anteile-fuss kas-unter-gruppe">Wer zuschaut, sieht alle Summen. Namen und Anteile siehst nur, wer selbst in der Kassa ist.</p><div class="btn-row"><button type="button" class="btn-ghost" data-action="kassa-gesamt-einladen">Jemanden einladen</button></div>');
    } else {
      schluss = gruppenKopf("Diese Übersicht", "kassa-g-gesamt-selbst") + '<div class="card kas-selbst"><p class="sub">' + esc("Geteilt von " + (d.eigentuemer.name || "jemandem") + ". Verlassen nimmt sie nur für dich weg; an den Kassen ändert sich nichts.") + '</p><div class="btn-row kas-selbst-knoepfe"><button type="button" class="btn-ghost btn-danger" data-action="kassa-gesamt-verlassen" data-g="' + esc(d.eigentuemer.id) + '">Übersicht verlassen</button></div></div>';
    }
    return seite("gesamt", kopfTeil + zweiSpalten(oben, html, unten, schluss), true);
  }
  function gesamtEinladenBlatt() {
    var dom = Api.mailDomain || "commons.post";
    var feld = '<input type="text" id="kassa-gesamt-adresse" data-adressfeld inputmode="email" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="60" placeholder="' + esc(designNeu() ? "name" : "name@" + dom) + '" aria-describedby="kassa-gesamt-adresse-hilfe kassa-gesamt-adresse-fehler">';
    blatt("Übersicht teilen", '<label class="fld n-feld-label" for="kassa-gesamt-adresse">COMMONS-Adresse</label>' + mitEndung(feld, "@" + dom) + '<p class="sub n-feld-hilfe" id="kassa-gesamt-adresse-hilfe">' + esc(designNeu() ? "Nur den Namen tippen, die Endung @" + dom + " steht schon da." : "Den Namen oder die ganze Adresse tippen, etwa lisa oder lisa@" + dom + ".") + "</p>" + feldFehler("kassa-gesamt-adresse", null) + '<p class="sub n-feld-hilfe">Die Person sieht alle deine Kassen mit ihren Summen. Wo sie selbst Mitglied ist, sieht sie auch ihren Anteil; Namen und Anteile anderer sieht sie dort nicht, wo sie nicht dabei ist. Erst wenn sie annimmt, sieht sie etwas.</p>', "Alle meine Kassen", abbrechenKnopf() + '<button type="button" class="btn" data-action="kassa-gesamt-einladen-los" id="kassa-gesamt-los">Einladen</button>');
  }
  function gesamtEinladenLos() {
    var f = document.getElementById("kassa-gesamt-adresse");
    var roh = f ? f.value.trim().toLowerCase() : "";
    var dom = String(Api.mailDomain || "commons.post").toLowerCase();
    if (roh.slice(-(dom.length + 1)) === "@" + dom) {
      roh = roh.slice(0, -(dom.length + 1));
    }
    roh = roh.replace(/^@/, "");
    if (!roh) {
      blattFeldFehler("kassa-gesamt-adresse", "Bitte eine Adresse eintippen.");
      return;
    }
    if (roh.indexOf("@") >= 0) {
      blattFeldFehler("kassa-gesamt-adresse", "Teilen geht nur mit COMMONS-Adressen, sie enden auf @" + dom + ".");
      return;
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(roh)) {
      blattFeldFehler("kassa-gesamt-adresse", "Eine COMMONS-Adresse hat 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich.");
      return;
    }
    blattFeldFehler("kassa-gesamt-adresse", "");
    laeuft(knopfVon("kassa-gesamt-los"), true);
    ruf("kassa_gesamt_einladen", {
      adresse: roh
    }).then(function(j) {
      UI.closeSheet();
      UI.toast("Eingeladen: " + (j && j.eingeladen && j.eingeladen.name || roh) + ".");
      ladeGesamt("ich");
    }, function(e) {
      laeuft(knopfVon("kassa-gesamt-los"), false);
      if (codeVon(e) === "adresse" || codeVon(e) === "selbst") {
        blattFeldFehler("kassa-gesamt-adresse", fehlerTeile(e).was);
        return;
      }
      blattMeldung(fehlerTeile(e, "Nicht eingeladen"));
    });
  }
  function gesamtAntwort(von, ja, el) {
    laeuft(el, true);
    ruf("kassa_gesamt_antworten", {
      von: von,
      annehmen: ja
    }).then(function() {
      UI.toast(ja ? "Angenommen." : "Abgelehnt.");
      ladeGesamt("ich");
      if (ja) {
        gehe(null, null, null, von);
      }
    }, function(e) {
      laeuft(el && el.isConnected ? el : null, false);
      seitenMeldung(fehlerTeile(e, "Nicht beantwortet"));
    });
  }
  function gesamtRaus(person, el) {
    var d = gesamtEintrag("ich").daten;
    var z2 = d && Array.isArray(d.zuschauer) ? d.zuschauer.filter(function(x) {
      return x.person === person;
    })[0] : null;
    UI.frageDann({
      titel: z2 && z2.stand === "dabei" ? "Teilen mit " + z2.name + " beenden?" : "Einladung zurückziehen?",
      satz: "Die Person sieht deine Übersicht dann nicht mehr. An den Kassen ändert sich nichts.",
      ja: z2 && z2.stand === "dabei" ? "Beenden" : "Zurückziehen",
      gefahr: true
    }, function() {
      laeuft(el, true);
      ruf("kassa_gesamt_entfernen", {
        person: person
      }).then(function() {
        UI.toast("Erledigt.");
        ladeGesamt("ich");
      }, function(e) {
        laeuft(el && el.isConnected ? el : null, false);
        seitenMeldung(fehlerTeile(e, "Nicht geändert"));
      });
    });
  }
  function gesamtVerlassen(von, el) {
    UI.frageDann({
      titel: "Übersicht verlassen?",
      satz: "Du siehst sie dann nicht mehr, bis du wieder eingeladen wirst.",
      ja: "Verlassen",
      gefahr: true
    }, function() {
      laeuft(el, true);
      ruf("kassa_gesamt_verlassen", {
        von: von
      }).then(function() {
        delete speicher.g[von];
        UI.toast("Verlassen.");
        ladeGesamt("ich");
        gehe(null, null);
      }, function(e) {
        laeuft(el && el.isConnected ? el : null, false);
        seitenMeldung(fehlerTeile(e, "Nicht verlassen"));
      });
    });
  }
  function ordnerListe() {
    return eintrag("u", "ordner");
  }
  function ladeOrdnerListe() {
    return holen("u", "ordner", "kassa_ordner_liste", {});
  }
  function ladeOrdner(o) {
    return holen("o", o, "kassa_ordner_holen", {
      ordner: o
    });
  }
  function progName(id) {
    var l = (UI.PROGRAMM_RAEUME || []).filter(function(p) {
      return p.id === id;
    });
    return l.length ? l[0].name : "";
  }
  function namenText(l) {
    var n = (l || []).map(function(p) {
      return p && p.name ? p.name : "Gelöschtes Konto";
    });
    if (n.length <= 1) {
      return n.join("");
    }
    return n.slice(0, -1).join(", ") + " und " + n[n.length - 1];
  }
  function kassenZahl(n) {
    return n + (n === 1 ? " Kassa" : " Kassen");
  }
  function betrag(cent2) {
    return '<span class="kas-betrag">' + esc(euroText(cent2)) + "</span>";
  }
  function ordnerSeite(o) {
    var s = speicher.o[o] || eintrag("o", o), d = s.daten;
    var zur = zurueckLink("Kassa", null);
    if (!d || !d.ordner) {
      if (!s.stand || s.laeuft) {
        return seite("ordner", zur + kopfLaedt("Ordner") + laedtListe(3));
      }
      return seite("ordner", zur + ladeZustand(s, "Der Ordner lädt gerade nicht"));
    }
    var od = d.ordner;
    var knopf = od.eigen ? '<button type="button" class="btn-ghost" data-action="kassa-ordner-bearbeiten" data-o="' + esc(o) + '">Bearbeiten</button>' : "";
    var andere = (od.personen || []).filter(function(p) {
      return !p.ich;
    });
    var mitSatz = od.geteilt ? "Geteilt mit " + (andere.length ? namenText(andere) : "niemandem mehr") : "Nur für dich";
    var kassen = Array.isArray(d.kassen) ? d.kassen.filter(function(k) {
      return k && UUID.test(String(k.id || ""));
    }) : [];
    var kopfTeil = zur + UI.head("Ordner", od.name, knopf) + '<p class="sub kas-einleitung kas-ordner-satz">' + esc(mitSatz + " · " + kassenZahl(kassen.length) + (od.eigen ? "" : " · angelegt von " + (od.angelegt_von || "jemandem"))) + "</p>";
    if (s.stand !== "da" && s.fehler) {
      kopfTeil += veraltetHinweis(s);
    }
    var monat = d.monat || monatJetzt();
    var html = gruppenKopf("Kassen", "kassa-g-ordner-kassen");
    if (!kassen.length) {
      html += '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">' + esc(od.eigen ? "Noch keine Kassa in diesem Ordner. Über „Bearbeiten“ fügst du gemeinsame Kassen hinzu." : "Keine Kassa mehr in diesem Ordner. Tritt jemand aus einer Kassa aus, fällt sie heraus.") + "</p></div>";
    } else {
      var su = d.summen || {};
      html += gruppe(kassen.map(function(k) {
        var art = k.programm ? progName(k.programm) || "Raum" : "Freie Kassa";
        var teile = [ art, "Inhaber " + (k.inhaber_name || "unbekannt") ];
        if (k.stand && typeof k.stand.ergebnis === "number") {
          teile.push("Stand " + vzEuro(k.stand.ergebnis) + (k.stand.bis ? " bis " + tagText(k.stand.bis) : ""));
        }
        var marken = Number(k.warten) > 0 ? " " + marke("pill pill-warte n-marke n-warn kas-zeilen-marke", Number(k.warten) === 1 ? "1 wartet auf Unterschrift" : k.warten + " warten auf Unterschrift") : "";
        if (k.archiviert) {
          marken += " " + marke("pill pill-aus n-marke n-archiv kas-zeilen-marke", "Archiviert");
        }
        return linkZeile({
          k: k.id,
          klasse: "kas-ordner-kassa",
          titel: esc(k.name),
          sub: esc(teile.join(" · ")) + marken,
          fuehrung: '<span class="kas-zeichen" aria-hidden="true"></span>',
          rechts: betrag(Number(k.monat_cent) || 0),
          label: k.name + ", " + teile.join(", ") + ", " + monatText(monat) + " " + euroText(Number(k.monat_cent) || 0)
        });
      }).join("") + zeile({
        klasse: "kas-summe-zeile",
        titel: esc("Zusammen im " + monatText(monat)),
        rechts: betrag(Number(su.monat_cent) || 0)
      }) + (Number(su.mit_stand) > 0 ? zeile({
        klasse: "kas-summe-zeile kas-ordner-stand",
        titel: "Stand der Räume zusammen",
        sub: "seit der letzten Abrechnung, laut Inhaber",
        rechts: '<span class="kas-betrag">' + esc(vzEuro(Number(su.stand_cent) || 0)) + "</span>"
      }) : ""), "kas-ordner-kassen", "kassa-g-ordner-kassen");
    }
    var unt = Array.isArray(d.unterschriften) ? d.unterschriften.filter(function(u) {
      return UUID.test(String(u.kassa || "")) && UUID.test(String(u.abrechnung || ""));
    }) : [];
    if (unt.length) {
      html += gruppenKopf("Wartet auf Unterschrift (" + unt.length + ")", "kassa-g-ordner-unt") + gruppe(unt.map(function(u) {
        return linkZeile({
          k: u.kassa,
          a: u.abrechnung,
          klasse: "kas-warte-zeile",
          titel: esc(monatText(u.monat, u.titel)),
          sub: esc(u.kassa_name || ""),
          rechts: u.meine ? marke("pill pill-warte n-marke n-warn", "Deine fehlt") : marke("pill n-marke", "Andere fehlen"),
          label: monatText(u.monat, u.titel) + " in " + (u.kassa_name || "der Kassa") + (u.meine ? ", deine Unterschrift fehlt" : ", andere Unterschriften fehlen")
        });
      }).join(""), "kas-offen", "kassa-g-ordner-unt") + '<p class="sub kas-anteile-fuss kas-unter-gruppe">Unterschrieben wird in jeder Kassa für sich. Der Ordner zählt nur zusammen.</p>';
    }
    var knoepfe = od.eigen ? '<button type="button" class="btn-ghost" data-action="kassa-ordner-bearbeiten" data-o="' + esc(o) + '">Bearbeiten</button><button type="button" class="btn-ghost btn-danger" data-action="kassa-ordner-weg" data-o="' + esc(o) + '">Ordner auflösen</button>' : '<button type="button" class="btn-ghost btn-danger" data-action="kassa-ordner-weg" data-o="' + esc(o) + '">Ordner verlassen</button>';
    var schluss = gruppenKopf("Dieser Ordner", "kassa-g-ordner-selbst") + '<div class="card kas-selbst"><p class="sub">' + esc(od.eigen ? od.geteilt ? "Du hast ihn angelegt: nur du änderst ihn. Auflösen nimmt ihn für alle weg; die Kassen bleiben." : "Nur du siehst ihn. Auflösen nimmt nur den Ordner weg; die Kassen bleiben." : "Verlassen nimmt ihn nur für dich weg. Die Kassen bleiben, wie sie sind.") + '</p><div class="btn-row kas-selbst-knoepfe">' + knoepfe + "</div></div>";
    return seite("ordner", kopfTeil + zweiSpalten("", html, ordnerMonate(d), schluss), true);
  }
  function ordnerMonate(d) {
    var l = Array.isArray(d.monate) ? d.monate.filter(function(m) {
      return m && MONAT.test(String(m.monat || "")) && Array.isArray(m.je);
    }) : [];
    var html = gruppenKopf("Je Monat für euch", "kassa-g-ordner-monate");
    if (!l.length) {
      return '<section class="kas-ordner-monate" aria-labelledby="kassa-g-ordner-monate">' + html + '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">Noch keine Abrechnung zur Unterschrift oder abgeschlossen. Dann steht hier, wie viel jede Person je Monat aus allen Kassen bekommt.</p></div></section>';
    }
    l.slice(0, 6).forEach(function(m, i) {
      var gid = "kassa-ordner-m" + i;
      html += '<h3 class="kicker n-gruppe-kopf kas-gruppe-kopf kas-anteile-monat" id="' + gid + '"><span>' + esc(monatText(m.monat)) + '</span><span class="kas-anteile-monat-summe">' + esc(euroText(Number(m.einnahmen_cent) || 0)) + "</span></h3>" + gruppe(m.je.map(function(j) {
        var offen = Number(j.offen_cent) || 0;
        return zeile({
          klasse: "kas-ausz-person",
          titel: esc(j.name || "Gelöschtes Konto") + (j.ich ? ' <span class="kas-du">(du)</span>' : ""),
          sub: offen > 0 ? esc(offen === j.cent ? "noch nicht von allen unterschrieben" : "davon " + euroText(offen) + " noch nicht unterschrieben") : "",
          rechts: betrag(Number(j.cent) || 0)
        });
      }).join("") + (Number(m.sonst_cent) > 0 ? zeile({
        klasse: "kas-ausz-person",
        titel: "Posten ohne Person",
        rechts: betrag(Number(m.sonst_cent))
      }) : "") + zeile({
        klasse: "kas-summe-zeile",
        titel: "Zusammen",
        sub: esc(m.abrechnungen === 1 ? "aus 1 Abrechnung" : "aus " + m.abrechnungen + " Abrechnungen"),
        rechts: betrag(Number(m.einnahmen_cent) || 0)
      }), "kas-ausz-je", gid);
    });
    return '<section class="kas-ordner-monate" aria-labelledby="kassa-g-ordner-monate">' + html + '<p class="sub kas-anteile-fuss kas-unter-gruppe">Gezählt wird der Monat der Abrechnung, aus allen Kassen dieses Ordners, die du siehst.</p></section>';
  }
  var ordnerWahl = null;
  function ordnerKandidaten() {
    var d = ordnerListe().daten;
    return d && Array.isArray(d.kassen) ? d.kassen.filter(function(k) {
      return k && UUID.test(String(k.id || ""));
    }) : [];
  }
  function ordnerLeute() {
    var zahl = {}, name2 = {};
    ordnerKandidaten().forEach(function(k) {
      (k.personen || []).forEach(function(p) {
        if (!UUID.test(String(p.person || ""))) {
          return;
        }
        zahl[p.person] = (zahl[p.person] || 0) + 1;
        name2[p.person] = p.name || "Gelöschtes Konto";
      });
    });
    return Object.keys(zahl).filter(function(p) {
      return zahl[p] >= 2;
    }).map(function(p) {
      return {
        person: p,
        name: name2[p],
        kassen: zahl[p]
      };
    }).sort(function(a, b) {
      return a.name.localeCompare(b.name, "de");
    });
  }
  function kassaPasst(k, personen) {
    var da = {};
    (k.personen || []).forEach(function(p) {
      da[p.person] = true;
    });
    return personen.every(function(p) {
      return da[p];
    });
  }
  function wahlKnopf(an, aus, w, titel, sub) {
    return '<button type="button" class="kas-wahl' + (an ? " kas-wahl-an" : "") + '" role="checkbox" aria-checked="' + (an ? "true" : "false") + '"' + (aus ? ' aria-disabled="true"' : "") + ' data-action="kassa-ordner-wahl" data-w="' + esc(w) + '"><span class="kas-wahl-kasten" aria-hidden="true"></span><span class="kas-wahl-text"><span class="kas-wahl-titel">' + esc(titel) + "</span>" + (sub ? '<span class="kas-wahl-sub">' + esc(sub) + "</span>" : "") + "</span></button>";
  }
  function ordnerWahlHtml() {
    var w = ordnerWahl;
    if (!w) {
      return "";
    }
    var h = "";
    var personen = Object.keys(w.personen).filter(function(p) {
      return w.personen[p];
    });
    if (w.art === "neu") {
      h += '<p class="fld n-feld-label" id="kassa-ordner-art-titel">Wer sieht ihn?</p><div class="seg-row n-segment kas-ordner-art" role="group" aria-labelledby="kassa-ordner-art-titel"><button type="button" class="seg' + (!w.geteilt ? " active" : "") + '" aria-pressed="' + !w.geteilt + '" data-action="kassa-ordner-art" data-w="privat">Nur ich</button><button type="button" class="seg' + (w.geteilt ? " active" : "") + '" aria-pressed="' + !!w.geteilt + '" data-action="kassa-ordner-art" data-w="geteilt">Geteilt</button></div>';
      if (w.geteilt) {
        var leute = ordnerLeute();
        h += '<p class="fld n-feld-label" id="kassa-ordner-leute-titel">Mit wem?</p>';
        if (!leute.length) {
          h += '<p class="sub n-feld-hilfe kas-ordner-erkl">Du teilst mit niemandem mindestens zwei Kassen. Ein geteilter Ordner fasst nur Kassen zusammen, in denen ihr alle dabei seid.</p>';
        } else {
          h += '<div class="kas-wahl-liste" role="group" aria-labelledby="kassa-ordner-leute-titel">' + leute.map(function(p) {
            return wahlKnopf(!!w.personen[p.person], false, "p:" + p.person, p.name, p.kassen + " gemeinsame Kassen");
          }).join("") + "</div>";
        }
      }
    }
    var kandidaten = ordnerKandidaten();
    var mitPruef = w.art === "neu" ? personen : w.mit;
    var geteilt = w.art === "neu" ? w.geteilt : w.mit.length > 0;
    h += '<p class="fld n-feld-label" id="kassa-ordner-kassen-titel">Kassen</p>';
    if (geteilt) {
      h += '<p class="sub n-feld-hilfe kas-ordner-erkl">Wählbar sind nur Kassen, in denen ' + esc(mitPruef.length ? "alle gewählten Personen" : "die gewählten Personen") + " dabei sind. So sieht niemand über den Ordner etwas aus einer Kassa, in der er nicht ist.</p>";
    }
    h += '<div class="kas-wahl-liste" role="group" aria-labelledby="kassa-ordner-kassen-titel">' + kandidaten.map(function(k) {
      var passt = !geteilt || mitPruef.length > 0 && kassaPasst(k, mitPruef);
      var an = !!w.kassen[k.id] && passt;
      var sub = (k.programm ? progName(k.programm) || "Raum" : "Freie Kassa") + (k.archiviert ? " · archiviert" : "") + (geteilt && !passt ? mitPruef.length ? " · nicht alle sind hier dabei" : " · erst Personen wählen" : "");
      return wahlKnopf(an, !passt, "k:" + k.id, k.name, sub);
    }).join("") + "</div>";
    var n = kandidaten.filter(function(k) {
      return w.kassen[k.id] && (!geteilt || mitPruef.length > 0 && kassaPasst(k, mitPruef));
    }).length;
    h += '<p class="sub n-feld-hilfe kas-ordner-zahl" aria-live="polite">' + esc(kassenZahl(n) + " gewählt, höchstens 20." + (w.art === "neu" && geteilt ? " Geteilt braucht mindestens zwei." : "")) + "</p>";
    return h;
  }
  function ordnerWahlNeu() {
    var box = document.getElementById("kassa-ordner-wahl");
    if (box) {
      box.innerHTML = ordnerWahlHtml();
    }
  }
  function ordnerBlatt(art, o) {
    var d = ordnerListe().daten;
    if (!d) {
      ladeOrdnerListe();
      UI.toast("Einen Moment, die Kassen laden noch.");
      return;
    }
    var od = null;
    if (art === "bearbeiten") {
      var s = speicher.o[o] && speicher.o[o].daten;
      od = s && s.ordner;
      if (!od) {
        var pr = ladeOrdner(o);
        if (pr && pr.then) {
          pr.then(function() {
            var z = speicher.o[o] && speicher.o[o].daten;
            if (z && z.ordner) {
              ordnerBlatt("bearbeiten", o);
            }
          });
        }
        return;
      }
      var drin = {};
      (s.kassen || []).forEach(function(k) {
        drin[k.id] = true;
      });
      ordnerWahl = {
        art: art,
        o: o,
        geteilt: od.geteilt,
        personen: {},
        kassen: drin,
        vorher: Object.assign({}, drin),
        mit: (od.personen || []).filter(function(p) {
          return !p.ich;
        }).map(function(p) {
          return p.person;
        })
      };
    } else {
      ordnerWahl = {
        art: "neu",
        o: null,
        geteilt: false,
        personen: {},
        kassen: {},
        mit: []
      };
    }
    blatt(art === "neu" ? "Neuer Ordner" : "Ordner bearbeiten", '<label class="fld n-feld-label" for="kassa-ordner-name">Name</label><input type="text" id="kassa-ordner-name" maxlength="60" autocomplete="off" placeholder="zum Beispiel Mit Lisa" aria-describedby="kassa-ordner-name-fehler" value="' + esc(od ? od.name : "") + '">' + feldFehler("kassa-ordner-name", null) + '<div id="kassa-ordner-wahl">' + ordnerWahlHtml() + "</div>", art === "neu" ? "Fasst Kassen zusammen. Unterschrieben wird weiter in jeder Kassa für sich." : od.name, abbrechenKnopf() + '<button type="button" class="btn" data-action="kassa-ordner-los" id="kassa-ordner-los">' + (art === "neu" ? "Ordner anlegen" : "Speichern") + "</button>");
  }
  function ordnerWahlTippen(el, w) {
    if (!ordnerWahl || el.getAttribute("aria-disabled") === "true") {
      return;
    }
    var m = /^([pk]):([0-9a-f-]{36})$/.exec(w);
    if (!m) {
      return;
    }
    var ziel2 = m[1] === "p" ? ordnerWahl.personen : ordnerWahl.kassen;
    ziel2[m[2]] = !ziel2[m[2]];
    var fokus = el.getAttribute("data-w");
    ordnerWahlNeu();
    var neuEl = document.querySelector('[data-action="kassa-ordner-wahl"][data-w="' + fokus + '"]');
    if (neuEl) {
      try {
        neuEl.focus();
      } catch (e) {}
    }
  }
  function ordnerArt(w) {
    if (!ordnerWahl) {
      return;
    }
    ordnerWahl.geteilt = w === "geteilt";
    ordnerWahlNeu();
  }
  function ordnerLos() {
    var w = ordnerWahl;
    if (!w) {
      return;
    }
    var n = document.getElementById("kassa-ordner-name");
    var nameW = n ? n.value.trim() : "";
    if (!nameW) {
      blattFeldFehler("kassa-ordner-name", "Bitte einen Namen für den Ordner.");
      return;
    }
    if (Array.from(nameW).length > 60) {
      blattFeldFehler("kassa-ordner-name", "Höchstens 60 Zeichen.");
      return;
    }
    blattFeldFehler("kassa-ordner-name", "");
    var personen = Object.keys(w.personen).filter(function(p2) {
      return w.personen[p2];
    });
    var mitPruef = w.art === "neu" ? personen : w.mit;
    var geteilt = w.art === "neu" ? w.geteilt : w.mit.length > 0;
    var kassen = ordnerKandidaten().filter(function(k) {
      return w.kassen[k.id] && (!geteilt || mitPruef.length > 0 && kassaPasst(k, mitPruef));
    }).map(function(k) {
      return k.id;
    });
    var knopf = knopfVon("kassa-ordner-los");
    var p;
    if (w.art === "neu") {
      if (w.geteilt && !personen.length) {
        blattMeldung({
          was: "Bitte mindestens eine Person wählen.",
          warum: "Geteilt heißt: die gewählten Personen sehen den Ordner auch.",
          schritte: [],
          art: "warn"
        });
        return;
      }
      if (kassen.length < (w.geteilt ? 2 : 1)) {
        blattMeldung({
          was: w.geteilt ? "Bitte mindestens zwei gemeinsame Kassen wählen." : "Bitte mindestens eine Kassa wählen.",
          warum: "",
          schritte: [],
          art: "warn"
        });
        return;
      }
      if (kassen.length > 20) {
        blattMeldung({
          was: "Höchstens 20 Kassen.",
          warum: "",
          schritte: [],
          art: "warn"
        });
        return;
      }
      p = ruf("kassa_ordner_anlegen", {
        name: nameW,
        geteilt: !!w.geteilt,
        kassen: kassen,
        mit: w.geteilt ? personen : []
      });
    } else {
      var dazu = kassen.filter(function(k) {
        return !w.vorher[k];
      });
      var weg = Object.keys(w.vorher).filter(function(k) {
        return kassen.indexOf(k) < 0;
      });
      if (kassen.length > 20) {
        blattMeldung({
          was: "Höchstens 20 Kassen.",
          warum: "",
          schritte: [],
          art: "warn"
        });
        return;
      }
      p = ruf("kassa_ordner_aendern", {
        ordner: w.o,
        name: nameW,
        dazu: dazu,
        weg: weg
      });
    }
    laeuft(knopf, true);
    p.then(function(j) {
      UI.closeSheet();
      var neu = w.art === "neu";
      var id = neu && j && j.ordner && UUID.test(String(j.ordner.id || "")) ? j.ordner.id : w.o;
      ordnerWahl = null;
      UI.toast(neu ? "Ordner angelegt." : "Ordner gespeichert.");
      ladeOrdnerListe();
      if (id) {
        delete speicher.o[id];
        ladeOrdner(id);
        gehe(null, null, id);
      }
    }, function(e) {
      laeuft(knopfVon("kassa-ordner-los"), false);
      blattMeldung(fehlerTeile(e, w.art === "neu" ? "Der Ordner wurde nicht angelegt" : "Der Ordner wurde nicht gespeichert"));
    });
  }
  function ordnerWeg(o) {
    var s = speicher.o[o] && speicher.o[o].daten;
    var od = s && s.ordner;
    if (!od) {
      return;
    }
    var eigen = !!od.eigen;
    UI.frageDann({
      titel: eigen ? "Ordner „" + od.name + "“ auflösen?" : "Ordner „" + od.name + "“ verlassen?",
      satz: eigen ? od.geteilt ? "Er verschwindet für alle. Die Kassen, Abrechnungen und Unterschriften bleiben, wie sie sind." : "Die Kassen bleiben, wie sie sind." : "Er verschwindet nur für dich. Die Kassen bleiben, wie sie sind.",
      ja: eigen ? "Auflösen" : "Verlassen",
      nein: "Abbrechen",
      gefahr: true
    }, function() {
      ruf(eigen ? "kassa_ordner_aufloesen" : "kassa_ordner_verlassen", {
        ordner: o
      }).then(function() {
        UI.closeSheet();
        UI.toast(eigen ? "Ordner aufgelöst." : "Ordner verlassen.");
        delete speicher.o[o];
        ladeOrdnerListe();
        gehe(null, null);
      }, function(e) {
        if (UI.sheetOpen()) {
          blattMeldung(fehlerTeile(e, eigen ? "Nicht aufgelöst" : "Nicht verlassen"));
        } else {
          seitenMeldung(fehlerTeile(e, eigen ? "Nicht aufgelöst" : "Nicht verlassen"));
        }
      });
    });
  }
  function blatt(titel, inhalt, unter, knoepfe, opt) {
    UI.openSheet('<div class="kas-blatt"' + (opt && opt.id ? ' id="' + esc(opt.id) + '"' : "") + '><div class="sheet-title">' + esc(titel) + "</div>" + (unter ? '<p class="sheet-sub">' + esc(unter) + "</p>" : "") + inhalt + '<div id="kassa-blatt-meldung" class="kas-blatt-meldung"></div></div><div class="btn-row">' + knoepfe + "</div>", opt && opt.schutz ? {
      schutz: opt.schutz
    } : void 0);
  }
  function blattMeldung(t) {
    var m = document.getElementById("kassa-blatt-meldung");
    if (!m) {
      return;
    }
    m.innerHTML = t ? zustandHtml(t) : "";
    if (t) {
      try {
        m.scrollIntoView({
          block: "nearest"
        });
      } catch (e) {}
    }
  }
  function abbrechenKnopf() {
    return '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
  }
  function laeuft(el, an) {
    if (!el) {
      return;
    }
    if (an) {
      el.setAttribute("aria-busy", "true");
      el.setAttribute("aria-disabled", "true");
    } else {
      el.removeAttribute("aria-busy");
      el.removeAttribute("aria-disabled");
    }
  }
  function knopfVon(id) {
    return document.getElementById(id);
  }
  function blattFeldFehler(id, text) {
    var el = document.getElementById(id);
    if (el) {
      if (text) {
        el.setAttribute("aria-invalid", "true");
      } else {
        el.removeAttribute("aria-invalid");
      }
    }
    var t = document.getElementById(id + "-fehler");
    if (t) {
      t.textContent = text || "";
    }
    if (text && el) {
      try {
        el.focus();
      } catch (e) {}
    }
  }
  function neueKassaBlatt() {
    blatt("Neue Kasse", '<label class="fld n-feld-label" for="kassa-neu-name">Name</label><input type="text" id="kassa-neu-name" maxlength="80" autocomplete="off" placeholder="zum Beispiel Büro Wien" aria-describedby="kassa-neu-name-fehler">' + feldFehler("kassa-neu-name", null) + '<label class="fld n-feld-label" for="kassa-neu-text">Beschreibung (freiwillig)</label><textarea id="kassa-neu-text" rows="3" maxlength="2000" placeholder="Wofür ist diese Kassa?"></textarea><p class="sub n-feld-hilfe">Du wirst Inhaber. Danach wählst du deine Programme, lädst die anderen ein und teilst auf. Alle in der Kasse sehen alle Beträge.</p>', "", abbrechenKnopf() + '<button type="button" class="btn" data-action="kassa-neu-los" id="kassa-neu-los">Kassa anlegen</button>');
  }
  function neueKassaLos() {
    var n = document.getElementById("kassa-neu-name"), t = document.getElementById("kassa-neu-text");
    var nameW = n ? n.value.trim() : "";
    if (!nameW) {
      blattFeldFehler("kassa-neu-name", "Bitte einen Namen für die Kassa.");
      return;
    }
    if (nameW.length > 80) {
      blattFeldFehler("kassa-neu-name", "Höchstens 80 Zeichen.");
      return;
    }
    blattFeldFehler("kassa-neu-name", "");
    var k = knopfVon("kassa-neu-los");
    laeuft(k, true);
    ruf("kassa_anlegen", {
      name: nameW,
      beschreibung: t ? t.value.trim() : ""
    }).then(function(j) {
      UI.closeSheet();
      var id = j && j.kassa && UUID.test(String(j.kassa.id || "")) ? j.kassa.id : null;
      UI.toast("Kassa angelegt.");
      ladeUebersicht();
      if (id) {
        gehe(id, null);
      }
    }, function(e) {
      laeuft(knopfVon("kassa-neu-los"), false);
      blattMeldung(fehlerTeile(e, "Die Kassa wurde nicht angelegt"));
    });
  }
  function aendernBlatt(k) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    if (!kd) {
      return;
    }
    blatt("Name und Beschreibung", '<label class="fld n-feld-label" for="kassa-aend-name">Name</label><input type="text" id="kassa-aend-name" maxlength="80" autocomplete="off" value="' + esc(kd.kassa.name || "") + '" aria-describedby="kassa-aend-name-fehler">' + feldFehler("kassa-aend-name", null) + '<label class="fld n-feld-label" for="kassa-aend-text">Beschreibung (freiwillig)</label><textarea id="kassa-aend-text" rows="3" maxlength="2000">' + esc(kd.kassa.beschreibung || "") + "</textarea>", kd.kassa.name, abbrechenKnopf() + '<button type="button" class="btn" data-action="kassa-aendern-los" data-k="' + esc(k) + '" id="kassa-aend-los">Speichern</button>');
  }
  function aendernLos(k) {
    var n = document.getElementById("kassa-aend-name"), t = document.getElementById("kassa-aend-text");
    var nameW = n ? n.value.trim() : "";
    if (!nameW) {
      blattFeldFehler("kassa-aend-name", "Der Name darf nicht leer sein.");
      return;
    }
    blattFeldFehler("kassa-aend-name", "");
    var b = knopfVon("kassa-aend-los");
    laeuft(b, true);
    ruf("kassa_aendern", {
      kassa: k,
      name: nameW,
      beschreibung: t ? t.value.trim() : ""
    }).then(function() {
      UI.closeSheet();
      UI.toast("Gespeichert.");
      nachHandlung(k, null);
    }, function(e) {
      laeuft(knopfVon("kassa-aend-los"), false);
      blattMeldung(fehlerTeile(e, "Nicht gespeichert"));
    });
  }
  function einladenBlatt(k) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    if (!kd) {
      return;
    }
    var inhaber = kd.rolle === "inhaber" || kd.rolle === "chef";
    var dom = Api.mailDomain || "commons.post";
    var dabei = (kd.mitglieder || []).filter(function(m) {
      return m && m.stand === "dabei" && m.handle;
    }).map(function(m) {
      return String(m.handle);
    }).join(" ");
    var feld = '<input type="text" id="kassa-einl-adresse" data-adressfeld data-adress-ohne="' + esc(dabei) + '" inputmode="email" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="60" placeholder="' + esc(designNeu() ? "name" : "name@" + dom) + '" aria-describedby="kassa-einl-adresse-hilfe kassa-einl-adresse-fehler">';
    blatt("Jemanden einladen", '<label class="fld n-feld-label" for="kassa-einl-adresse">COMMONS-Adresse</label>' + mitEndung(feld, "@" + dom) + '<p class="sub n-feld-hilfe" id="kassa-einl-adresse-hilfe">' + esc(designNeu() ? "Nur den Namen tippen, die Endung @" + dom + " steht schon da." : "Den Namen oder die ganze Adresse tippen, etwa lisa oder lisa@" + dom + ".") + "</p>" + feldFehler("kassa-einl-adresse", null) + '<p class="fld n-feld-label" id="kassa-einl-rolle-titel">Rolle</p>' + (inhaber ? '<div class="seg-row n-segment kas-rolle-wahl" role="group" aria-labelledby="kassa-einl-rolle-titel"><button type="button" class="seg active" aria-pressed="true" data-action="kassa-einl-rolle" data-w="mitarbeiter">Mitarbeiter</button><button type="button" class="seg" aria-pressed="false" data-action="kassa-einl-rolle" data-w="chef">Chef</button></div><p class="sub n-feld-hilfe" id="kassa-einl-rolle-satz">Mitarbeiter sehen alles und unterschreiben. Chefs bearbeiten auch die Abrechnungen; einen Chef einladen bestätigst du mit deinem zweiten Faktor.</p>' : '<p class="sub" id="kassa-einl-rolle-satz">Als Mitarbeiter: sieht alles und unterschreibt. Als Chef einladen kann nur der Inhaber.</p>') + '<p class="sub n-feld-hilfe">Alle in der Kassa sehen alle Beträge. Erst wenn die Person annimmt, ist sie dabei.</p>', kd.kassa.name, abbrechenKnopf() + '<button type="button" class="btn" data-action="kassa-einladen-los" data-k="' + esc(k) + '" id="kassa-einl-los">Einladen</button>');
  }
  function einladenLos(k) {
    var f = document.getElementById("kassa-einl-adresse");
    var roh = f ? f.value.trim().toLowerCase() : "";
    var dom = String(Api.mailDomain || "commons.post").toLowerCase();
    if (roh.slice(-(dom.length + 1)) === "@" + dom) {
      roh = roh.slice(0, -(dom.length + 1));
    }
    roh = roh.replace(/^@/, "");
    if (!roh) {
      blattFeldFehler("kassa-einl-adresse", "Bitte eine Adresse eintippen.");
      return;
    }
    if (roh.indexOf("@") >= 0) {
      blattFeldFehler("kassa-einl-adresse", "Einladen geht nur an COMMONS-Adressen, sie enden auf @" + dom + ".");
      return;
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(roh)) {
      blattFeldFehler("kassa-einl-adresse", "Eine COMMONS-Adresse hat 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich.");
      return;
    }
    blattFeldFehler("kassa-einl-adresse", "");
    var chefWahl = document.querySelector('#sheet-root [data-action="kassa-einl-rolle"][data-w="chef"]');
    var rolle = chefWahl && chefWahl.getAttribute("aria-pressed") === "true" ? "chef" : "mitarbeiter";
    var b = knopfVon("kassa-einl-los");
    laeuft(b, true);
    ruf("kassa_einladen", {
      kassa: k,
      adresse: roh,
      rolle: rolle
    }).then(function(j) {
      UI.closeSheet();
      UI.toast("Eingeladen: " + (j && j.name || roh) + ".");
      nachHandlung(k, null);
    }, function(e) {
      laeuft(knopfVon("kassa-einl-los"), false);
      var c = codeVon(e);
      if (c === "adresse" || c === "selbst" || c === "schon_dabei" || c === "nicht_frei") {
        var t = fehlerTeile(e);
        blattFeldFehler("kassa-einl-adresse", t.was + (t.schritte[0] ? " " + t.schritte[0] : ""));
        return;
      }
      blattMeldung(fehlerTeile(e, "Nicht eingeladen"));
    });
  }
  function mitgliedBlatt(k, p) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    if (!kd) {
      return;
    }
    var m = (kd.mitglieder || []).filter(function(x) {
      return x.person === p;
    })[0];
    if (!m) {
      return;
    }
    var inhaber = kd.rolle === "inhaber";
    var leitet = inhaber || kd.rolle === "chef";
    var k2 = [];
    var saetze = [];
    if (leitet && m.rolle === "mitarbeiter") {
      k2.push('<button type="button" class="btn-ghost" data-action="kassa-rolle" data-k="' + esc(k) + '" data-p="' + esc(p) + '" data-w="chef">Zum Chef machen</button>');
    }
    if (leitet && m.rolle === "chef") {
      k2.push('<button type="button" class="btn-ghost" data-action="kassa-rolle" data-k="' + esc(k) + '" data-p="' + esc(p) + '" data-w="mitarbeiter">Zum Mitarbeiter machen</button>');
      if (inhaber && m.stand === "dabei") {
        k2.push('<button type="button" class="btn-ghost" data-action="kassa-uebergeben-los" data-k="' + esc(k) + '" data-p="' + esc(p) + '">Inhaber übergeben</button>');
      }
    }
    if (leitet) {
      saetze.push("Wer Chef ist, änderst du nur mit deinem zweiten Faktor: der dienstälteste Chef folgt dem Inhaber nach.");
    }
    k2.push('<button type="button" class="btn-ghost" data-action="kassa-ohne-anteil" data-k="' + esc(k) + '" data-p="' + esc(p) + '" data-w="' + (m.ohne_anteil ? "nein" : "ja") + '">' + (m.ohne_anteil ? "Wieder mit Anteil" : "Ohne Anteil") + "</button>");
    saetze.push(m.ohne_anteil ? "Ohne Anteil: steht in keiner Aufteilung und unterschreibt nur, dass sie gerecht ist." : "Ohne Anteil heißt: steht in keiner Aufteilung und unterschreibt nur, dass sie gerecht ist. Bestehende Abrechnungen bleiben, wie sie sind.");
    k2.push('<button type="button" class="btn-ghost btn-danger" data-action="kassa-entfernen" data-k="' + esc(k) + '" data-p="' + esc(p) + '">' + (m.stand === "eingeladen" ? "Einladung zurückziehen" : "Aus der Kassa nehmen") + "</button>");
    blatt(m.name || "Mitglied", '<p class="sub">' + esc((ROLLE[m.rolle] || "") + (m.stand === "eingeladen" ? ", eingeladen am " + datum(m.eingeladen_am) : m.dabei_seit ? ", dabei seit " + datum(m.dabei_seit) : "") + (m.handle ? " · " + m.handle + "@" + Api.mailDomain : "")) + "</p>" + saetze.map(function(x) {
      return '<p class="sub n-feld-hilfe">' + esc(x) + "</p>";
    }).join("") + '<div class="kas-blatt-knoepfe">' + k2.join("") + "</div>", "", '<button type="button" class="btn-ghost" data-action="close-sheet">Fertig</button>');
  }
  function ohneAnteil(k, p, w, el) {
    laeuft(el, true);
    ruf("kassa_ohne_anteil_setzen", {
      kassa: k,
      person: p,
      ohne_anteil: w === "ja"
    }).then(function() {
      UI.closeSheet();
      UI.toast(w === "ja" ? "Ohne Anteil markiert." : "Wieder mit Anteil.");
      nachHandlung(k, null);
    }, function(e) {
      laeuft(el && el.isConnected ? el : null, false);
      blattMeldung(nichtEingerichtet(e) ? {
        was: "Kommt mit dem nächsten Update",
        art: "",
        warum: "Der Server kennt „ohne Anteil“ noch nicht. Geändert wurde nichts.",
        schritte: []
      } : fehlerTeile(e, "Nicht geändert"));
    });
  }
  function rolleSetzen(k, p, w, el) {
    laeuft(el, true);
    ruf("kassa_rolle_setzen", {
      kassa: k,
      person: p,
      rolle: w
    }).then(function() {
      UI.closeSheet();
      UI.toast(w === "chef" ? "Ist jetzt Chef." : "Ist jetzt Mitarbeiter.");
      nachHandlung(k, null);
    }, function(e) {
      laeuft(el && el.isConnected ? el : null, false);
      blattMeldung(fehlerTeile(e, "Rolle nicht geändert"));
    });
  }
  function entfernen(k, p) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    var m = kd ? (kd.mitglieder || []).filter(function(x) {
      return x.person === p;
    })[0] : null;
    var nm = m ? m.name : "Diese Person";
    var eingeladen = m && m.stand === "eingeladen";
    return UI.frageDann({
      titel: eingeladen ? "Einladung zurückziehen?" : nm + " aus der Kassa nehmen?",
      satz: eingeladen ? nm + " kann die Einladung dann nicht mehr annehmen." : nm + " sieht die Kassa danach nicht mehr. Bisherige Unterschriften bleiben als Nachweis.",
      ja: eingeladen ? "Zurückziehen" : "Herausnehmen",
      nein: "Abbrechen",
      gefahr: true
    }, function() {
      ruf("kassa_entfernen", {
        kassa: k,
        person: p
      }).then(function() {
        UI.closeSheet();
        UI.toast(eingeladen ? "Einladung zurückgezogen." : "Aus der Kassa genommen.");
        nachHandlung(k, null);
      }, function(e) {
        if (UI.sheetOpen()) {
          blattMeldung(fehlerTeile(e, "Nicht herausgenommen"));
        } else {
          seitenMeldung(fehlerTeile(e, "Nicht herausgenommen"));
        }
      });
    });
  }
  function uebergebenBlatt(k) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    if (!kd) {
      return;
    }
    var chefs = (kd.mitglieder || []).filter(function(m) {
      return m.rolle === "chef" && m.stand === "dabei" && UUID.test(String(m.person || ""));
    });
    if (!chefs.length) {
      blatt("Inhaber übergeben", zustandHtml({
        was: "Es gibt noch keinen Chef",
        art: "",
        warum: "Inhaber kann nur ein Chef werden. So bekommt niemand überraschend alle Rechte, dem vorher nichts zugetraut war.",
        schritte: [ "In der Liste der Mitglieder eine Person antippen.", "„Zum Chef machen“ wählen.", "Dann hier übergeben." ]
      }), kd.kassa.name, '<button type="button" class="btn-ghost" data-action="close-sheet">Fertig</button>');
      return;
    }
    blatt("Inhaber übergeben", '<p class="sub">Die neue Person wird Inhaber, du wirst Chef. Das bestätigst du mit deinem zweiten Faktor.</p><fieldset class="kas-wahl"><legend class="fld n-feld-label">An wen?</legend>' + chefs.map(function(m, i) {
      return '<label class="row n-zeile kas-wahl-zeile"><input type="radio" name="kassa-uebergabe" value="' + esc(m.person) + '"' + (i === 0 ? " checked" : "") + '><span class="row-title">' + esc(m.name || "Chef") + "</span></label>";
    }).join("") + "</fieldset>", kd.kassa.name, abbrechenKnopf() + '<button type="button" class="btn" data-action="kassa-uebergeben-los" data-k="' + esc(k) + '" id="kassa-uebergeben-los">Übergeben</button>');
  }
  function uebergebenLos(k, p, el) {
    if (!p) {
      var r = document.querySelector('#sheet-root input[name="kassa-uebergabe"]:checked');
      p = r ? String(r.value || "").toLowerCase() : "";
    }
    if (!UUID.test(p)) {
      return;
    }
    var kd = speicher.k[k] && speicher.k[k].daten;
    var m = kd ? (kd.mitglieder || []).filter(function(x) {
      return x.person === p;
    })[0] : null;
    UI.frageDann({
      titel: "An " + (m ? m.name : "diese Person") + " übergeben?",
      satz: "Du bist danach Chef und kannst das nicht selbst zurücknehmen. Danach fragt COMMONS deinen zweiten Faktor ab.",
      ja: "Übergeben",
      nein: "Abbrechen",
      gefahr: true
    }, function() {
      laeuft(el && el.isConnected ? el : null, true);
      ruf("kassa_inhaber_uebergeben", {
        kassa: k,
        person: p
      }).then(function() {
        UI.closeSheet();
        UI.toast("Übergeben. Du bist jetzt Chef.");
        nachHandlung(k, null);
      }, function(e) {
        laeuft(el && el.isConnected ? el : null, false);
        if (UI.sheetOpen()) {
          blattMeldung(fehlerTeile(e, "Nicht übergeben"));
        } else {
          seitenMeldung(fehlerTeile(e, "Nicht übergeben"));
        }
      });
    });
  }
  function austreten(k) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    if (!kd) {
      return;
    }
    var ich = ichId();
    UI.frageDann({
      titel: "Aus „" + kd.kassa.name + "“ austreten?",
      satz: austretenSatz(kd.mitglieder, kd.rolle, ich),
      ja: "Austreten",
      nein: "Abbrechen",
      gefahr: true
    }, function() {
      austretenLos(k, false);
    });
  }
  function austretenLos(k, trotzdem) {
    var ich = ichId();
    var b = {
      kassa: k,
      person: ich
    };
    if (trotzdem) {
      b.trotzdem = true;
    }
    ruf("kassa_entfernen", b).then(function(j) {
      delete speicher.k[k];
      var satz = "Du bist ausgetreten." + (j && j.neuer_inhaber && j.neuer_inhaber.name ? " " + j.neuer_inhaber.name + " ist jetzt Inhaber." : "") + (j && j.archiviert ? " Die Kassa ist archiviert." : "");
      UI.toast(satz);
      ladeUebersicht();
      gehe(null, null);
    }, function(e) {
      if (codeVon(e) === "unterschrift_offen" && !trotzdem) {
        var t = fehlerTeile(e);
        UI.frageDann({
          titel: "Trotzdem austreten?",
          satz: t.was + " " + (t.warum || ""),
          ja: "Trotzdem austreten",
          nein: "Abbrechen",
          gefahr: true
        }, function() {
          austretenLos(k, true);
        });
        return;
      }
      seitenMeldung(fehlerTeile(e, "Nicht ausgetreten"));
    });
  }
  function archivieren(k, an) {
    var kd = speicher.k[k] && speicher.k[k].daten;
    var nm = kd ? kd.kassa.name : "Kassa";
    UI.frageDann(an ? {
      titel: "„" + nm + "“ archivieren?",
      satz: "Danach ist sie nur noch lesbar: keine neuen Abrechnungen, keine Änderungen, keine Unterschriften. Du kannst sie wiederherstellen.",
      ja: "Archivieren",
      nein: "Abbrechen",
      gefahr: true
    } : {
      titel: "„" + nm + "“ wiederherstellen?",
      satz: "Danach lässt sie sich wieder bearbeiten.",
      ja: "Wiederherstellen",
      nein: "Abbrechen"
    }, function() {
      ruf(an ? "kassa_archivieren" : "kassa_wiederherstellen", {
        kassa: k
      }).then(function() {
        UI.toast(an ? "Archiviert." : "Wiederhergestellt.");
        nachHandlung(k, null);
      }, function(e) {
        seitenMeldung(fehlerTeile(e, an ? "Nicht archiviert" : "Nicht wiederhergestellt"));
      });
    });
  }
  function seitenMeldung(t) {
    meldung = {
      html: zustandHtml(t)
    };
    letztesHtml = null;
    zeichnen();
    var m = document.getElementById("kassa-meldung");
    if (m) {
      try {
        m.scrollIntoView({
          block: "start",
          behavior: "smooth"
        });
      } catch (e) {
        m.scrollIntoView();
      }
    }
  }
  function einladungAntworten(k, ja, el) {
    var u = uebersicht().daten;
    var x = u && (u.einladungen || []).filter(function(y) {
      return y.kassa === k;
    })[0];
    var nm = x ? x.name : "diese Kassa";
    function los() {
      laeuft(el && el.isConnected ? el : null, true);
      ruf("kassa_einladung_antworten", {
        kassa: k,
        annehmen: ja
      }).then(function() {
        UI.toast(ja ? "Du bist jetzt in „" + nm + "“ dabei." : "Einladung abgelehnt.");
        ladeUebersicht();
        if (ja) {
          gehe(k, null);
        }
      }, function(e) {
        laeuft(el && el.isConnected ? el : null, false);
        seitenMeldung(fehlerTeile(e, "Die Einladung ging gerade nicht"));
      });
    }
    if (ja) {
      los();
      return;
    }
    UI.frageDann({
      titel: "Einladung in „" + nm + "“ ablehnen?",
      satz: "Hinein kommst du dann nur mit einer neuen Einladung.",
      ja: "Ablehnen",
      nein: "Abbrechen",
      gefahr: true
    }, los);
  }
  var ANTEIL_STAND = {
    erhalten: {
      wort: "Erhalten",
      klasse: "pill pill-gut n-marke n-ok",
      satz: "erhalten, von allen unterschrieben"
    },
    unterschrieben: {
      wort: "Unterschrieben",
      klasse: "pill pill-warte n-marke",
      satz: "du hast bestätigt, andere fehlen noch"
    },
    offen: {
      wort: "Offen",
      klasse: "pill pill-warte n-marke n-warn",
      satz: "wartet auf deine Unterschrift"
    },
    einwand: {
      wort: "Einwand",
      klasse: "pill pill-warte n-marke n-warn",
      satz: "du hast Einwand erhoben"
    },
    entwurf: {
      wort: "Entwurf",
      klasse: "pill pill-aus n-marke",
      satz: "Entwurf, kann sich noch ändern"
    }
  };
  function anteileDaten() {
    var d = anteile().daten;
    if (!d || !d.summen || typeof d.summen !== "object" || !Array.isArray(d.eintraege)) {
      return null;
    }
    var zahl = function(v) {
      return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0;
    };
    return {
      summen: {
        gesamt: zahl(d.summen.gesamt),
        jahr: zahl(d.summen.jahr),
        monat: zahl(d.summen.monat),
        ausstehend: zahl(d.summen.ausstehend),
        anzahl_ausstehend: zahl(d.summen.anzahl_ausstehend),
        heute_monat: MONAT.test(String(d.summen.heute_monat || "")) ? d.summen.heute_monat : monatJetzt()
      },
      eintraege: d.eintraege.filter(function(e) {
        return e && UUID.test(String(e.kassa || "")) && UUID.test(String(e.abrechnung || "")) && typeof e.cent === "number" && ANTEIL_STAND[e.stand];
      }),
      gekuerzt: d.gekuerzt === true
    };
  }
  function anteilZahl(was, cent2, id) {
    return '<div class="kas-anteile-zahl"' + (id ? ' id="' + esc(id) + '"' : "") + '><span class="kas-anteile-wert">' + esc(euroText(cent2)) + '</span><span class="kas-anteile-was">' + esc(was) + "</span></div>";
  }
  function ausstehendSatz(su) {
    return "Steht noch aus: " + euroText(su.ausstehend) + " in " + (su.anzahl_ausstehend === 1 ? "1 Abrechnung" : su.anzahl_ausstehend + " Abrechnungen") + ".";
  }
  function anteileKopf() {
    var d = anteileDaten();
    if (!d || !d.eintraege.length) {
      return "";
    }
    var su = d.summen;
    return '<section class="kas-anteile-bereich" aria-labelledby="kassa-g-anteile">' + gruppenKopf("Meine Anteile", "kassa-g-anteile") + '<div class="card kas-anteile"><div class="kas-anteile-zahlen">' + anteilZahl("Gesamt", su.gesamt) + anteilZahl("Dieses Jahr", su.jahr) + anteilZahl("Dieser Monat", su.monat) + '</div><p class="sub kas-anteile-fuss">' + esc("Erhalten zählt, was abgerechnet ist." + (su.ausstehend > 0 ? " " + ausstehendSatz(su) : "")) + '</p><div class="btn-row kas-anteile-knoepfe"><button type="button" class="btn-ghost" data-action="kassa-anteile" id="kassa-anteile">Alle Anteile ansehen</button></div></div></section>';
  }
  function anteilZeile(e, mitKassa) {
    var st = ANTEIL_STAND[e.stand];
    var titel = mitKassa ? e.kassa_name || "Kassa" : monatText(e.abr_monat, e.titel);
    var sub = (mitKassa ? monatText(e.abr_monat, e.titel) + " · " : "") + (datum(e.datum) || "");
    return linkZeile({
      k: e.kassa,
      a: e.neu ? null : e.abrechnung,
      klasse: "kas-anteil-zeile" + (e.stand === "erhalten" ? "" : " kas-anteil-offen"),
      titel: esc(titel),
      sub: esc(sub),
      rechts: '<span class="kas-betrag">' + esc(euroText(e.cent)) + "</span>" + marke(st.klasse + " kas-stand", st.wort),
      label: titel + ", " + sub + ", dein Anteil " + euroText(e.cent) + ", " + st.satz
    });
  }
  function nachMonat(liste) {
    var m = {}, folge = [];
    liste.forEach(function(e) {
      var schl = MONAT.test(String(e.monat || "")) ? e.monat : "ohne";
      if (!m[schl]) {
        m[schl] = [];
        folge.push(schl);
      }
      m[schl].push(e);
    });
    folge.sort(function(a, b) {
      return a === "ohne" ? 1 : b === "ohne" ? -1 : a < b ? 1 : a > b ? -1 : 0;
    });
    return folge.map(function(schl) {
      return {
        monat: schl,
        liste: m[schl]
      };
    });
  }
  function summeErhalten(liste) {
    var c = 0;
    liste.forEach(function(e) {
      if (e.stand === "erhalten") {
        c += e.cent;
      }
    });
    return c;
  }
  function anteileBlatt() {
    var d = anteileDaten();
    if (!d) {
      ladeAnteile();
      return;
    }
    var su = d.summen;
    var html = '<div class="kas-anteile-zahlen kas-anteile-blatt-zahlen">' + anteilZahl("Gesamt", su.gesamt) + anteilZahl("Dieses Jahr", su.jahr) + anteilZahl("Dieser Monat", su.monat) + "</div>" + (su.ausstehend > 0 ? '<p class="sub kas-anteile-aus">' + esc(ausstehendSatz(su)) + "</p>" : "") + '<p class="sub n-feld-hilfe kas-anteile-erkl">Erhalten: von allen unterschrieben. Unterschrieben: du hast bestätigt, andere fehlen noch. Offen: wartet auf deine Unterschrift. Einwand: du hast gemeldet, dass etwas nicht stimmt.</p>';
    if (!d.eintraege.length) {
      html += '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">Noch kein Anteil. Sobald du in einer Abrechnung einen Anteil hast, steht er hier.</p></div>';
    }
    nachMonat(d.eintraege).forEach(function(g, i) {
      var kid = "kassa-anteile-m" + i;
      var erh = summeErhalten(g.liste);
      html += '<h3 class="kicker n-gruppe-kopf kas-gruppe-kopf kas-anteile-monat" id="' + kid + '"><span>' + esc(g.monat === "ohne" ? "Ohne Datum" : monatText(g.monat)) + "</span>" + (erh ? '<span class="kas-anteile-monat-summe">' + esc("erhalten " + euroText(erh)) + "</span>" : "") + "</h3>" + gruppe(g.liste.map(function(e) {
        return anteilZeile(e, true);
      }).join(""), "kas-anteile-liste", kid);
    });
    if (d.gekuerzt) {
      html += '<p class="sub kas-anteile-aus">Hier stehen die neuesten 500. Die Summen oben zählen alle.</p>';
    }
    blatt("Meine Anteile", html, "Über alle Kassen und Räume", '<button type="button" class="btn" data-action="close-sheet">Fertig</button>');
  }
  function deineAnteile(k) {
    var d = anteileDaten();
    if (!d) {
      return "";
    }
    var meine = d.eintraege.filter(function(e) {
      return e.kassa === k;
    });
    if (!meine.length) {
      return "";
    }
    var zeilen = nachMonat(meine).map(function(g) {
      var erh = summeErhalten(g.liste), aus = 0, nAus = 0;
      g.liste.forEach(function(e) {
        if (e.stand !== "erhalten" && e.stand !== "entwurf") {
          aus += e.cent;
          nAus++;
        }
      });
      var sub = (g.liste.length === 1 ? "1 Abrechnung" : g.liste.length + " Abrechnungen") + (nAus ? " · steht noch aus " + euroText(aus) : "");
      return zeile({
        klasse: "kas-anteil-monat",
        titel: esc(g.monat === "ohne" ? "Ohne Datum" : monatText(g.monat)),
        sub: esc(sub),
        rechts: '<span class="kas-betrag">' + esc(euroText(erh)) + "</span>"
      });
    }).join("");
    var ges = summeErhalten(meine);
    zeilen += zeile({
      klasse: "kas-summe-zeile kas-anteil-gesamt",
      titel: "Erhalten in dieser Kassa",
      rechts: '<span class="kas-betrag">' + esc(euroText(ges)) + "</span>"
    });
    return gruppenKopf("Deine Anteile", "kassa-g-deine") + gruppe(zeilen, "kas-deine-anteile", "kassa-g-deine") + '<p class="sub kas-anteile-fuss kas-unter-gruppe">Erhalten zählt, was abgerechnet ist. <button type="button" class="mini-btn n-schlicht kas-anteile-link" data-action="kassa-anteile">Alle Anteile</button></p>';
  }
  var RA_FRISCH_MS = 6e4;
  function tagText(t) {
    return RaumAbrechnung.istTag(t) ? t.slice(8, 10) + "." + t.slice(5, 7) + "." + t.slice(0, 4) : "";
  }
  function vzEuro(c) {
    return (c > 0 ? "+" : c < 0 ? "−" : "") + euroText(Math.abs(c));
  }
  var STAND_PAUSE_MS = 10 * 6e4;
  var STAND_ALT_MS = 24 * 36e5;
  var standGesendet = {};
  var standSpeicher = {};
  var standAutoWecker = null;
  function standAuto(j) {
    if (!hier()) {
      if (standAutoWecker) {
        clearTimeout(standAutoWecker);
      }
      standAutoWecker = setTimeout(function() {
        standAutoWecker = null;
        standAutoJetzt(j);
      }, 15e3);
      return;
    }
    standAutoJetzt(j);
  }
  function standAutoJetzt(j) {
    return;
  }
  var STAND_ZAHLEN = [ "ausgewertet", "ausgewertet_ergebnis", "nachgeholt", "nachgeholt_ergebnis", "nachtrag", "nachtrag_ergebnis", "weg_betrag", "offen", "offen_betrag", "unklar", "ergebnis", "vortrag_vorher", "einnahmen", "vortrag_nachher" ];
  function auszahlungVerlauf() {
    var d = anteileDaten();
    if (!d || !d.eintraege.length) {
      return "";
    }
    var l = d.eintraege.filter(function(e) {
      return e.stand !== "entwurf";
    }).slice(0, 6);
    if (!l.length) {
      return "";
    }
    return '<section class="kas-auszahlung-bereich" aria-labelledby="kassa-g-auszahlung">' + gruppenKopf("Auszahlungsverlauf", "kassa-g-auszahlung") + gruppe(l.map(function(e) {
      return anteilZeile(e, true);
    }).join(""), "kas-auszahlung-liste", "kassa-g-auszahlung") + '<p class="sub kas-anteile-fuss kas-unter-gruppe">Erhalten heißt: alle haben unterschrieben. <button type="button" class="mini-btn n-schlicht kas-anteile-link" data-action="kassa-anteile">Alle Anteile</button></p></section>';
  }
  function anteileLeer() {
    var d = anteileDaten();
    if (!d) {
      return "";
    }
    return '<section class="kas-anteile-bereich kas-nur-breit" aria-labelledby="kassa-g-anteile">' + gruppenKopf("Meine Anteile", "kassa-g-anteile") + '<div class="card kas-leer"><p class="n-leer empty kas-leer-satz">Noch kein Anteil. Sobald du in einer Abrechnung einen Anteil hast, stehen hier deine Summen und wann du was bekommen hast.</p></div></section>';
  }
  function monatAus(iso) {
    var t = datum(iso);
    return /^\d\d\.\d\d\.\d{4}$/.test(t) ? t.slice(6, 10) + "-" + t.slice(3, 5) : "ohne";
  }
  function kassaAuszahlungen(d) {
    var k = d.kassa && d.kassa.id;
    var l = Array.isArray(d.auszahlungen) ? d.auszahlungen.filter(function(z) {
      return z && UUID.test(String(z.abrechnung || "")) && Array.isArray(z.je) && typeof z.einnahmen_cent === "number";
    }) : [];
    if (!l.length || !UUID.test(String(k || ""))) {
      return "";
    }
    var jePerson = {}, folge = [], gesamt = 0;
    var gruppen = nachMonat(l.map(function(z) {
      return {
        monat: monatAus(z.datum),
        z: z
      };
    }));
    var html = gruppenKopf("Auszahlungsverlauf", "kassa-g-ausz");
    gruppen.forEach(function(g, i) {
      var gid = "kassa-ausz-m" + i, summe = 0;
      g.liste.forEach(function(x) {
        summe += x.z.einnahmen_cent;
      });
      html += '<h3 class="kicker n-gruppe-kopf kas-gruppe-kopf kas-anteile-monat" id="' + gid + '"><span>' + esc(g.monat === "ohne" ? "Ohne Datum" : monatText(g.monat)) + '</span><span class="kas-anteile-monat-summe">' + esc(euroText(summe)) + "</span></h3>" + gruppe(g.liste.map(function(x) {
        var z = x.z;
        var teile = z.je.filter(function(j) {
          return j && typeof j.cent === "number";
        }).map(function(j) {
          if (!jePerson[j.person]) {
            jePerson[j.person] = {
              name: j.name || "Gelöschtes Konto",
              cent: 0
            };
            folge.push(j.person);
          }
          jePerson[j.person].cent += j.cent;
          return (j.name || "Gelöschtes Konto") + " " + euroText(j.cent);
        });
        if (z.sonst_cent > 0) {
          teile.push("Posten " + euroText(z.sonst_cent));
        }
        gesamt += z.einnahmen_cent;
        var sub = "ausgezahlt am " + datum(z.datum) + (teile.length ? " · " + teile.join(", ") : "");
        var bal = anteilBalken(z.je.filter(function(j) {
          return j && typeof j.cent === "number";
        }).map(function(j) {
          return {
            name: j.name || "Gelöschtes Konto",
            cent: j.cent,
            ich: j.person === ichId()
          };
        }).concat(z.sonst_cent > 0 ? [ {
          name: "Posten",
          cent: z.sonst_cent,
          art: "posten"
        } ] : []), {
          klein: true,
          titel: monatText(z.monat, z.titel)
        });
        return linkZeile({
          k: k,
          a: z.abrechnung,
          klasse: "kas-ausz-zeile",
          titel: esc(monatText(z.monat, z.titel)),
          sub: esc(sub) + bal,
          rechts: '<span class="kas-betrag">' + esc(euroText(z.einnahmen_cent)) + "</span>",
          label: monatText(z.monat, z.titel) + ", " + sub + ", zusammen " + euroText(z.einnahmen_cent)
        });
      }).join(""), "kas-ausz-liste", gid);
    });
    folge.sort(function(a, b) {
      return jePerson[b].cent - jePerson[a].cent;
    });
    var ich = ichId();
    html += '<h3 class="kicker n-gruppe-kopf kas-gruppe-kopf" id="kassa-g-ausz-je">Bekommen je Person</h3>' + gruppe(folge.map(function(pid) {
      return zeile({
        klasse: "kas-ausz-person",
        titel: esc(jePerson[pid].name) + (pid === ich ? ' <span class="kas-du">(du)</span>' : ""),
        rechts: '<span class="kas-betrag">' + esc(euroText(jePerson[pid].cent)) + "</span>"
      });
    }).join("") + zeile({
      klasse: "kas-summe-zeile",
      titel: "Ausgezahlt gesamt",
      rechts: '<span class="kas-betrag">' + esc(euroText(gesamt)) + "</span>"
    }), "kas-ausz-je", "kassa-g-ausz-je") + (l.length >= 24 ? '<p class="sub kas-anteile-fuss kas-unter-gruppe">Hier stehen die letzten 24 Abrechnungen.</p>' : "");
    return '<section class="kas-ausz-bereich" aria-labelledby="kassa-g-ausz">' + html + "</section>";
  }
  var zeitraumWahl = {};
  function abgerechnet(k, j) {
    var a = j && j.abrechnung && UUID.test(String(j.abrechnung.id || "")) ? j.abrechnung.id : null;
    if (a && Array.isArray(j.vorlage)) {
      vorlageFuer[a] = j.vorlage;
    }
    UI.closeSheet();
    UI.toast(j && j.regel === "frei" ? "Abgerechnet. Alle können jetzt unterschreiben." : "Angelegt. Bitte die Aufteilung prüfen und freigeben.");
    ladeKassa(k);
    if (a) {
      gehe(k, a);
    }
  }
  var aufteilungLeute = [];
  var zuSchritten = {};
  var MIT_DATEN = {
    "ledger-board": true,
    "receipt-capture": true
  };
  var rg = null, rgNr = 0;
  function uuidVon(el, attr) {
    var v = String(el.getAttribute(attr) || "").toLowerCase();
    return UUID.test(v) || attr === "data-p" && personOk(v) ? v : null;
  }
  function action(a, el, ev) {
    if (typeof a !== "string" || a.indexOf("kassa-") !== 0) {
      return false;
    }
    kontoPruefen();
    if (a.indexOf("kassa-n-") === 0) {
      return window.KassaEinfach ? KassaEinfach.action(a, el, HELFER) : true;
    }
    if (a !== "kassa-einl-rolle") {
      meldung = null;
    }
    if (el.getAttribute("aria-busy") === "true" || el.getAttribute("aria-disabled") === "true") {
      return true;
    }
    var k = uuidVon(el, "data-k"), ab = uuidVon(el, "data-a"), p = uuidVon(el, "data-p"), o = uuidVon(el, "data-o");
    var w = String(el.getAttribute("data-w") || "");
    void ev;
    switch (a) {
     case "kassa-geh":
      if (UI.sheetOpen()) {
        UI.closeSheet();
      }
      if (w === "gesamt") {
        gehe(null, null, null, "ich");
        return true;
      }
      if (/^gesamt-[0-9a-f-]{36}$/.test(w) && UUID.test(w.slice(7))) {
        gehe(null, null, null, w.slice(7));
        return true;
      }
      if (w === "uebersicht" || !k && !ab && !o) {
        gehe(null, null);
      } else if (!k && !ab && o) {
        gehe(null, null, o);
      } else {
        gehe(k, ab);
      }
      return true;

     case "kassa-gesamt-einladen":
      gesamtEinladenBlatt();
      return true;

     case "kassa-gesamt-einladen-los":
      gesamtEinladenLos();
      return true;

     case "kassa-gesamt-antwort":
      {
        var gv = uuidVon(el, "data-g");
        if (gv) {
          gesamtAntwort(gv, w === "ja", el);
        }
        return true;
      }

     case "kassa-gesamt-raus":
      if (p) {
        gesamtRaus(p, el);
      }
      return true;

     case "kassa-gesamt-verlassen":
      {
        var gv2 = uuidVon(el, "data-g");
        if (gv2) {
          gesamtVerlassen(gv2, el);
        }
        return true;
      }

     case "kassa-ordner-neu":
      ordnerBlatt("neu", null);
      return true;

     case "kassa-ordner-bearbeiten":
      if (o) {
        ordnerBlatt("bearbeiten", o);
      }
      return true;

     case "kassa-ordner-wahl":
      ordnerWahlTippen(el, w);
      return true;

     case "kassa-ordner-art":
      ordnerArt(w);
      return true;

     case "kassa-ordner-los":
      ordnerLos();
      return true;

     case "kassa-ordner-weg":
      if (o) {
        ordnerWeg(o);
      }
      return true;

     case "kassa-nochmal":
      meldung = null;
      speicher.u = {};
      laden(true);
      letztesHtml = null;
      zeichnen();
      return true;

     case "kassa-neu-laden":
      if (UI.sheetOpen()) {
        UI.closeSheet();
      }
      if (ab) {
        delete entwuerfe[ab];
        ladeAbr(ab);
      }
      return true;

     case "kassa-profil":
      if (UI.sheetOpen()) {
        UI.closeSheet();
      }
      location.hash = "#/profil";
      return true;

     case "kassa-neu":
      neueKassaBlatt();
      return true;

     case "kassa-neu-los":
      neueKassaLos();
      return true;

     case "kassa-einladung":
      if (k) {
        if (UI.sheetOpen()) {
          UI.closeSheet();
        }
        einladungAntworten(k, w === "ja", el);
      }
      return true;

     case "kassa-programm":
      raumTippen(String(el.getAttribute("data-prog") || ""));
      return true;

     case "kassa-raum-weg":
      raumWeg(el, w);
      return true;

     case "kassa-raum-los":
      raumLos(String(el.getAttribute("data-prog") || ""), w);
      return true;

     case "kassa-anfrage-weg":
      if (k) {
        anfrageWeg(k, el);
      }
      return true;

     case "kassa-anfrage":
      if (k && p) {
        anfrageAntworten(k, p, w === "ja", el);
      }
      return true;

     case "kassa-aendern":
      if (k) {
        aendernBlatt(k);
      }
      return true;

     case "kassa-aendern-los":
      if (k) {
        aendernLos(k);
      }
      return true;

     case "kassa-einladen":
      if (k) {
        einladenBlatt(k);
      }
      return true;

     case "kassa-einl-rolle":
      {
        var reihe = el.parentNode;
        if (reihe) {
          Array.prototype.forEach.call(reihe.querySelectorAll('[data-action="kassa-einl-rolle"]'), function(b) {
            var an = b === el;
            b.setAttribute("aria-pressed", an ? "true" : "false");
            b.classList.toggle("active", an);
          });
        }
        return true;
      }

     case "kassa-einladen-los":
      if (k) {
        einladenLos(k);
      }
      return true;

     case "kassa-mitglied":
      if (k && p) {
        mitgliedBlatt(k, p);
      }
      return true;

     case "kassa-rolle":
      if (k && p && (w === "chef" || w === "mitarbeiter")) {
        rolleSetzen(k, p, w, el);
      }
      return true;

     case "kassa-entfernen":
      if (k && p) {
        entfernen(k, p);
      }
      return true;

     case "kassa-uebergeben":
      if (k) {
        uebergebenBlatt(k);
      }
      return true;

     case "kassa-uebergeben-los":
      if (k) {
        uebergebenLos(k, p, el);
      }
      return true;

     case "kassa-austreten":
      if (k) {
        austreten(k);
      }
      return true;

     case "kassa-archivieren":
      if (k) {
        archivieren(k, true);
      }
      return true;

     case "kassa-wiederherstellen":
      if (k) {
        archivieren(k, false);
      }
      return true;

     case "kassa-anteile":
      anteileBlatt();
      return true;

     case "kassa-ohne-anteil":
      if (k && p) {
        ohneAnteil(k, p, w, el);
      }
      return true;
    }
    return true;
  }
  document.addEventListener("keydown", function(ev) {
    if (ev.key !== "Enter" || ev.defaultPrevented) {
      return;
    }
    var el = ev.target;
    if (!el || !el.matches || !el.matches('[role="link"][data-action^="kassa-"]')) {
      return;
    }
    ev.preventDefault();
    el.click();
  });
  window.addEventListener("beforeunload", function(ev) {
    var offen = Object.keys(entwuerfe).some(function(a) {
      return entwuerfe[a] && entwuerfe[a].geaendert;
    });
    if (!offen) {
      return;
    }
    ev.preventDefault();
    ev.returnValue = "";
  });
  function nachsehen(alles) {
    if (!Api.loggedIn() || document.hidden) {
      return;
    }
    kontoPruefen();
    var u = uebersicht();
    if (!hier()) {
      if (veraltet(u, u.stand === "nicht_eingerichtet" ? RUHE_MS : 5 * NACHSEHEN_MS)) {
        ladeUebersicht();
      }
      return;
    }
    var z = ziel();
    if (z.a && entwuerfe[z.a] && entwuerfe[z.a].geaendert && !alles) {
      return;
    }
    laden(!!alles);
  }
  setInterval(function() {
    nachsehen(false);
  }, NACHSEHEN_MS);
  document.addEventListener("visibilitychange", function() {
    if (!document.hidden) {
      nachsehen(false);
    }
  });
  var postWecker = null;
  Api.on("mail", function() {
    if (postWecker) {
      return;
    }
    postWecker = setTimeout(function() {
      postWecker = null;
      if (Api.loggedIn()) {
        ladeUebersicht();
      }
    }, 800);
  });
  setTimeout(function() {
    if (!Api.loggedIn()) {
      return;
    }
    kontoPruefen();
    if (!uebersicht().stand) {
      ladeUebersicht();
    }
  }, 1500);
  var sheetRoot = document.getElementById("sheet-root");
  if (sheetRoot && window.MutationObserver) {
    new MutationObserver(function() {
      if (!UI.sheetOpen() && nachholen && !(UI.modalOffen && UI.modalOffen())) {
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
    kopfZahl: kopfZahl,
    leeren: leeren,
    zuProgramm: function(prog) {
      kontoPruefen();
      var u = uebersicht();
      if (!u.daten) {
        if (u.stand === "nicht_eingerichtet" || u.stand === "nicht_frei") {
          return null;
        }
        if (veraltet(u, NEU_NACH_MS)) {
          ladeUebersicht();
        }
        return u.stand && !u.laeuft ? null : void 0;
      }
      var e = typeof prog === "string" ? raumVon(prog) : null;
      return e && e.stand === "dabei" && !e.archiviert ? String(e.kassa).toLowerCase() : null;
    },
    _aufteilen: aufteilen,
    _centAus: centAus,
    _bpAus: bpAus
  };
}();
