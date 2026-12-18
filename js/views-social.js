"use strict";

var Social = function() {
  var esc = UI.esc;
  var postFolder = "inbox";
  var postCache = {
    inbox: null,
    sent: null,
    drafts: null,
    stern: null
  };
  var chatPartner = null;
  var chatMessages = [];
  var wartendeAndere = [];
  var paintLetzteId = "";
  var incomingCall = null;
  var callTicker = null;
  var pendingCode = null;
  var obVorgang = null;
  var obArt = "code";
  var obInfo = null;
  var obZahl = null;
  var obTakt = null;
  var obUhr = null;
  var obLauf = 0;
  var obUnterwegs = false;
  var obPk = {
    nutzen: false,
    anlegen: false,
    grund: ""
  };
  var anhangCache = {};
  var anhangLaeuft = {};
  var aufnahme = null;
  var tonSpieler = null;
  var GRENZE_B64 = 135e4;
  var TON_MAX = 300;
  var TON_RATE = 2e4;
  var chatReaktionen = {};
  var postAnhaenge = [];
  var stickerListe = null;
  var stickerCache = {};
  var stickerWegModus = false;
  var stickerLadeOffen = false;
  var STICKER_B64 = 4e5;
  var antwortAuf = null;
  var chatSterne = {};
  var langDruck = null;
  var postAnhangCache = {};
  var wartetZaehler = 0;
  var REAKTIONEN = [ "👍", "❤️", "😂", "😮", "😢", "🙏" ];
  var tuerKann = null;
  var tuerFrage = null;
  function tuerPruefen(danach) {
    if (tuerKann !== null) {
      if (danach) {
        danach(tuerKann);
      }
      return;
    }
    if (!tuerFrage) {
      tuerFrage = Api.call("chat_zugestellt").then(function() {
        tuerKann = true;
      }).catch(function(e) {
        var m = e && e.message ? e.message : "";
        if (m.indexOf("Unbekannte Aktion") >= 0) {
          tuerKann = false;
        }
      }).then(function() {
        tuerFrage = null;
      });
    }
    if (danach) {
      tuerFrage.then(function() {
        danach(tuerKann);
      });
    }
  }
  function tuerKannAnhang() {
    return tuerKann !== false;
  }
  function fullAddress(handle) {
    return handle + "@" + Api.mailDomain;
  }
  function kontakteMelden(quelle, liste) {
    try {
      if (typeof UI !== "undefined" && UI.kontakteMerken) {
        UI.kontakteMerken(quelle, liste);
      }
    } catch (e) {}
  }
  var ZURUECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>';
  var RUF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h3l1.5 4-2 1.5a12 12 0 0 0 5.5 5.5L16 13l4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4Z"/></svg>';
  var SENDEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 20.5 21 12 3.6 3.5v6.7L14 12 3.6 13.8Z"/></svg>';
  var PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>';
  var GELD = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="15" height="10" rx="2"/><circle cx="10" cy="10" r="2.2"/><path d="M5.5 8v4M14.5 8v4"/><path d="M13 19h8M18 16l3 3-3 3"/></svg>';
  function geldMoeglich() {
    return !!(window.Wallet && typeof Wallet.sendenAn === "function" && typeof Wallet.hatLokaleWallet === "function" && Wallet.hatLokaleWallet());
  }
  var KLAMMER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.5 11.5 12 18a4.2 4.2 0 0 1-6-6l7-7a3 3 0 0 1 4.2 4.2l-7 7a1.8 1.8 0 0 1-2.5-2.5l6.4-6.4"/></svg>';
  var MIKRO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3"/></svg>';
  var ABSPIELEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5 18 12 8 18.5Z" fill="currentColor" stroke="none"/></svg>';
  var PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/></svg>';
  var UHR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 1.8"/></svg>';
  var HAKEN1 = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.8 7.6 14.4 16 6"/></svg>';
  var HAKEN2 = '<svg viewBox="0 0 26 20" aria-hidden="true"><path d="M2 10.8 5.6 14.4 14 6"/><path d="M10 14.4 18.4 6"/></svg>';
  var STICKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 3.2A9 9 0 1 0 20.8 10.5h-4.3a3 3 0 0 1-3-3Z"/><path d="M13.5 10.5a7.3 7.3 0 0 0 7.3 0"/></svg>';
  var ANTWORT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 7.5 4.5 12l5 4.5"/><path d="M4.5 12h9a6 6 0 0 1 6 6v1.5"/></svg>';
  var WEITER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 7.5 19.5 12l-5 4.5"/><path d="M19.5 12h-9a6 6 0 0 0-6 6v1.5"/></svg>';
  var NADEL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.5h6l-1 5 3.5 3v2H6.5v-2l3.5-3Z"/><path d="M12 13.5V21"/></svg>';
  var STERN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z"/></svg>';
  var KOPIE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 6.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h.5"/></svg>';
  var KREUZ_KLEIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
  var PAPIERKORB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14"/><path d="M9.5 7V5.2h5V7"/><path d="M6.6 7l.8 12h9.2l.8-12"/><path d="M10.3 10.5v5M13.7 10.5v5"/></svg>';
  var WEG_ZEICHEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="m7.5 7.5 9 9"/></svg>';
  var WORTMARKE = '<svg class="wortmarke wortmarke-gross" viewBox="0 0 574 180" aria-hidden="true" focusable="false"><text x="287" y="122" text-anchor="middle" font-size="104" font-weight="700" letter-spacing="6" fill="currentColor" font-family="system-ui, -apple-system, Segoe UI, sans-serif">COMMONS</text></svg>';
  function requireView() {
    return document.getElementById("view");
  }
  function designNeu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  function knopfReihe(haupt, neben) {
    return designNeu() ? neben + haupt : haupt + neben;
  }
  function meldeZeile(el, text) {
    if (!el) {
      return;
    }
    var t = text || "";
    el.textContent = t;
    if (/(…|\.\.\.)\s*$/.test(t)) {
      el.setAttribute("data-laeuft", "1");
    } else {
      el.removeAttribute("data-laeuft");
    }
  }
  function knopfLaeuft(k, an) {
    if (!k) {
      return;
    }
    k.disabled = !!an;
    if (an) {
      k.setAttribute("aria-busy", "true");
    } else {
      k.removeAttribute("aria-busy");
    }
  }
  var OB_ZIEL = {
    reg: {
      zeile: "ob-error",
      box: "ob-reg-warum",
      feld: "ob-name"
    },
    login: {
      zeile: "ob-login-error",
      box: "ob-login-warum",
      feld: "ob-code"
    },
    "2fa": {
      zeile: "ob-2fa-error",
      box: "ob-2fa-warum",
      feld: "ob-2fa"
    },
    zf: {
      zeile: "zf-ein-msg",
      box: "zf-ein-warum",
      feld: "zf-ein-code"
    }
  };
  var OB_NOCHMAL = {
    tun: "nochmal",
    text: "Noch einmal"
  };
  var OB_WARUM = {
    code_falsch: {
      ton: "fehler",
      feld: true,
      titel: "Dieser Zugangscode passt nicht",
      warum: "Er gehört zu keinem Konto. Meist fehlt ein Zeichen, oder es ist ein alter Code, der nicht mehr gilt.",
      schritte: [ "Prüf den Code Zeichen für Zeichen. Er beginnt mit CMN, dann kommen drei Vierergruppen.", "Hast du einen neuen Code erzeugt, gilt nur noch der neue.", "Code verloren? Auf deinem Hauptgerät bekommst du unter Profil, Sicherheit einen neuen, auch ohne den alten. Ohne Hauptgerät hilft der Admin." ],
      knopf: {
        tun: "feld",
        text: "Code neu eingeben"
      }
    },
    code_spaeter: {
      ton: "info",
      feld: true,
      titel: "Dein neuer Zugangscode gilt noch nicht",
      warum: function(e) {
        var m = /gilt erst ab ([\d.,: ]{8,25})/.exec(String(e && e.message || ""));
        return "Ein Code, den der Admin für dich beantragt hat, gilt erst 24 Stunden später. So kannst du widersprechen, falls ihn jemand anderer beantragt hat." + (m ? " Er gilt ab " + m[1].trim().replace(/[.,\s]+$/, "") + " Uhr." : "");
      },
      schritte: [ "Melde dich bis dahin mit deinem bisherigen Zugangscode an.", "Hast du den neuen Code nicht selbst beantragt, widersprich nach der Anmeldung oben im Profil." ],
      knopf: {
        tun: "feld",
        text: "Bisherigen Code eingeben"
      }
    },
    bremse: {
      ton: "warn",
      titel: "Kurz gesperrt: zu viele Versuche",
      warum: "Nach mehreren Versuchen hält COMMONS die Anmeldung eine Weile an. Das schützt dein Konto vor Leuten, die Codes durchprobieren.",
      schritte: [ "Warte ein paar Minuten. Steht unter Einzelheiten „für dieses Konto“, warte bis zu einer Stunde.", "Prüf in der Zeit deinen Code in Ruhe.", "Tippe dann auf „Noch einmal“." ],
      knopf: OB_NOCHMAL
    },
    server: {
      ton: "warn",
      titel: "Der Server antwortet gerade nicht",
      warum: "Die Anmeldung geht auf dem Server von COMMONS gerade nicht. An deiner Eingabe liegt es nicht.",
      schritte: [ "Warte eine Minute.", "Tippe auf „Noch einmal“.", "Geht es nach zehn Minuten noch immer nicht, sag dem Admin Bescheid." ],
      knopf: OB_NOCHMAL
    },
    netz: {
      ton: "warn",
      titel: "Keine Verbindung",
      warum: "Dein Gerät erreicht den Server von COMMONS gerade nicht.",
      schritte: [ "Prüf WLAN oder mobile Daten.", "Tippe auf „Noch einmal“." ],
      knopf: OB_NOCHMAL
    },
    tuer_alt: {
      ton: "warn",
      titel: "Der Server ist älter als die App",
      warum: "Diesen Schritt kennt der Server von COMMONS noch nicht. Die App ist schon neuer.",
      schritte: [ "Sag dem Admin: „Der Server von COMMONS muss neu veröffentlicht werden.“", "Tippe danach auf „Noch einmal“." ],
      knopf: OB_NOCHMAL
    },
    abgelaufen: {
      ton: "info",
      feld: true,
      titel: "Die Anmeldung ist abgelaufen",
      warum: "Nach dem Zugangscode hast du fünf Minuten für den zweiten Schritt.",
      schritte: [ "Gib deinen Zugangscode noch einmal ein.", "Halte vorher dein Hauptgerät, deinen Passkey oder einen Reservecode bereit." ],
      knopf: {
        tun: "feld",
        text: "Zugangscode eingeben"
      }
    },
    pk_abgelaufen: {
      ton: "info",
      feld: true,
      titel: "Die Passkey-Anfrage ist abgelaufen",
      warum: "Eine Anfrage für den Passkey gilt nur knapp zwei Minuten, dann braucht es den Zugangscode noch einmal.",
      schritte: [ "Gib deinen Zugangscode noch einmal ein.", "Bestätige danach gleich mit deinem Passkey." ],
      knopf: {
        tun: "feld",
        text: "Zugangscode eingeben"
      }
    },
    abgelehnt: {
      ton: "warn",
      feld: true,
      titel: "Auf deinem Hauptgerät abgelehnt",
      warum: "Auf dem Hauptgerät wurde „Ablehnen“ getippt. Diese Anmeldung ist damit beendet.",
      schritte: [ "Willst du dich anmelden: gib den Zugangscode noch einmal ein und tippe am Hauptgerät diesmal „Zulassen“.", "Hast du das Hauptgerät nicht bei dir: nimm deinen Passkey oder einen Reservecode." ],
      knopf: {
        tun: "feld",
        text: "Zugangscode eingeben"
      }
    },
    zu_viele: {
      ton: "warn",
      feld: true,
      titel: "Zu viele falsche Codes",
      warum: "Nach fünf falschen Codes bricht COMMONS die Anmeldung ab, damit niemand Codes durchprobieren kann.",
      schritte: [ "Gib deinen Zugangscode noch einmal ein.", "Nimm dann einen frischen Code vom Hauptgerät (er wechselt alle 30 Sekunden) oder einen anderen Reservecode." ],
      knopf: {
        tun: "feld",
        text: "Zugangscode eingeben"
      }
    },
    code2_falsch: {
      ton: "fehler",
      feld: true,
      titel: "Der Code stimmt nicht",
      warum: function() {
        return obInfo && obInfo.wege ? "Der Code vom Hauptgerät wechselt alle 30 Sekunden. Ein älterer oder vertippter Code gilt nicht." : "Der Code aus deiner App wechselt alle 30 Sekunden. Ein älterer oder vertippter Code gilt nicht.";
      },
      schritte: function() {
        return [ obInfo && obInfo.wege ? "Öffne auf dem Hauptgerät Profil, Sicherheit und tippe bei der Zwei-Faktor-Anmeldung auf „Code anzeigen“." : "Öffne die App, in der du COMMONS eingerichtet hast.", "Tipp den Code ab, solange er gilt.", "Nach fünf falschen Codes beginnt die Anmeldung von vorn." ];
      },
      knopf: {
        tun: "feld",
        text: "Code neu eingeben"
      }
    },
    reserve_falsch: {
      ton: "fehler",
      feld: true,
      titel: "Dieser Reservecode gilt nicht",
      warum: "Jeder Reservecode gilt genau einmal. Ein schon benutzter oder vertippter Code geht nicht.",
      schritte: [ "Nimm den nächsten Code von deiner Liste und streich den benutzten durch.", "Achte auf die Form: zweimal fünf Zeichen mit einem Strich dazwischen.", "Nach fünf falschen Codes beginnt die Anmeldung von vorn." ],
      knopf: {
        tun: "feld",
        text: "Reservecode neu eingeben"
      }
    },
    pk_falsch: {
      ton: "fehler",
      titel: "Der Passkey hat nicht gepasst",
      warum: "Der gewählte Passkey gehört nicht zu deinem Konto, oder er wurde im Konto entfernt.",
      schritte: [ "Tippe auf „Noch einmal“ und wähle den Passkey für COMMONS.", "Geht es nicht, nimm unten einen anderen Weg, etwa einen Reservecode." ],
      knopf: {
        tun: "passkey",
        text: "Noch einmal"
      }
    },
    pk_abbruch: {
      ton: "info",
      titel: "Der Passkey wurde nicht bestätigt",
      warum: "Die Abfrage wurde abgebrochen oder lief ab, bevor du bestätigt hast.",
      schritte: [ "Tippe auf „Noch einmal“.", "Bestätige dann mit deinem Passkey, also Face ID, Fingerabdruck oder dem Code deines Geräts." ],
      knopf: {
        tun: "passkey",
        text: "Noch einmal"
      }
    },
    pk_geht_nicht: {
      ton: "warn",
      titel: "Der Passkey geht hier nicht",
      warum: "Dieser Browser kann deinen Passkey für COMMONS gerade nicht fragen.",
      schritte: [ "Nimm unten einen anderen Weg, etwa einen Reservecode.", "Oder öffne COMMONS in Safari oder Chrome und melde dich dort an." ],
      knopf: {
        tun: "passkey",
        text: "Noch einmal versuchen"
      }
    },
    frei_nicht: {
      ton: "info",
      titel: "Die Freigabe ist nicht eingerichtet",
      warum: "Für dein Konto gibt es keine Freigabe auf dem Hauptgerät. Darum steht jetzt ein anderer Weg da.",
      schritte: [ "Nimm den Weg, der jetzt oben steht.", "Die Freigabe kannst du nach der Anmeldung im Profil einrichten." ],
      knopf: {
        tun: "feld",
        text: "Weiter mit diesem Weg"
      }
    },
    frei_grenze: {
      ton: "warn",
      titel: "Zu viele Freigabe-Anfragen",
      warum: "Je Stunde gehen höchstens zehn Anfragen an dein Hauptgerät. Darum steht jetzt ein anderer Weg da.",
      schritte: [ "Nimm den Code vom Hauptgerät oder einen Reservecode.", "Oder warte eine Stunde und frag dann noch einmal an." ],
      knopf: {
        tun: "feld",
        text: "Weiter mit diesem Weg"
      }
    },
    reg_bremse: {
      ton: "warn",
      titel: "Gerade keine neuen Konten von hier",
      warum: "Von diesem Anschluss wurden eben viele Konten angelegt. Dann bremst COMMONS eine Weile.",
      schritte: [ "Warte eine Stunde und tippe dann auf „Noch einmal“.", "Hast du schon ein Konto, melde dich mit deinem Zugangscode an." ],
      knopf: OB_NOCHMAL
    },
    reg_halb: {
      ton: "warn",
      titel: "Konto angelegt, aber nicht angemeldet",
      warum: "Der Server hat dein Konto angelegt, dich danach aber nicht angemeldet. Den Zugangscode hat er dabei nicht geschickt.",
      schritte: [ "Leg kein zweites Konto an.", "Sag dem Admin deine Adresse. Er kann dir für dieses Konto einen Zugangscode geben." ],
      knopf: {
        tun: "login",
        text: "Zur Anmeldung"
      }
    },
    reg_unbekannt: {
      ton: "fehler",
      titel: "Das Konto ließ sich nicht anlegen",
      warum: "Der Server hat das Anlegen abgelehnt. Den Grund siehst du unter Einzelheiten.",
      schritte: [ "Prüf Name und Adresse.", "Tippe auf „Noch einmal“.", "Bleibt es, schick dem Admin den Satz unter Einzelheiten." ],
      knopf: OB_NOCHMAL
    },
    zf_code: {
      ton: "fehler",
      feld: true,
      titel: "Der Zugangscode stimmt nicht",
      warum: "Zum Einschalten fragt COMMONS deinen Zugangscode. So kann niemand, der nur dein Gerät in der Hand hat, dein Konto an sein Gerät binden.",
      schritte: [ "Gib den Code ein, mit dem du dich anmeldest: CMN und drei Vierergruppen.", "Hast du ihn nicht mehr, erzeuge in der Karte „Zugangscode“ einen neuen und sichere ihn." ],
      knopf: {
        tun: "feld",
        text: "Code neu eingeben"
      }
    },
    zf_speicher: {
      ton: "warn",
      titel: "Dieser Browser kann keine Schlüssel ablegen",
      warum: "Freigabe und Code brauchen einen Schlüssel, der in diesem Browser liegt. Ein privates Fenster oder gesperrte Website-Daten lassen das nicht zu.",
      schritte: [ "Öffne COMMONS in einem normalen Fenster oder als App und schalte dort ein.", "Oder wähle Passkey und Reservecodes; die brauchen hier keinen Schlüssel." ],
      knopf: OB_NOCHMAL
    },
    zf_pk_abbruch: {
      ton: "info",
      titel: "Der Passkey wurde nicht angelegt",
      warum: "Die Abfrage wurde abgebrochen oder lief ab, bevor du bestätigt hast.",
      schritte: function(e) {
        return [ "Tippe auf „Noch einmal“ und bestätige mit Face ID, Fingerabdruck oder dem Code deines Geräts.", "Geht es nicht, wähle statt Passkey die Freigabe." ].concat(e && e.verwaist ? [ "Hat dein Gerät den Passkey schon gespeichert, lösche ihn dort (Einstellungen, Passwörter)." ] : []);
      },
      knopf: OB_NOCHMAL
    },
    zf_pk_geht_nicht: {
      ton: "warn",
      titel: "Ein Passkey geht hier nicht",
      warum: "Dieser Browser kann für COMMONS gerade keinen Passkey anlegen.",
      schritte: [ "Wähle statt Passkey die Freigabe und Reservecodes.", "Oder öffne COMMONS in Safari oder Chrome und schalte dort ein." ],
      knopf: OB_NOCHMAL
    },
    zf_unbekannt: {
      ton: "fehler",
      titel: "Einschalten ging nicht",
      warum: "Der Server hat einen Grund gemeldet, den diese Seite nicht kennt. Es ist nichts eingeschaltet.",
      schritte: [ "Tippe auf „Noch einmal“.", "Bleibt es, lade die Seite neu.", "Hilft das nicht, schick dem Admin den Satz unter Einzelheiten." ],
      knopf: OB_NOCHMAL
    },
    unbekannt: {
      ton: "fehler",
      titel: "Anmelden ging nicht",
      warum: "Der Server hat einen Grund gemeldet, den diese Seite nicht kennt.",
      schritte: [ "Tippe auf „Noch einmal“.", "Bleibt es, lade die Seite neu.", "Hilft das nicht, schick dem Admin den Satz unter Einzelheiten." ],
      knopf: OB_NOCHMAL
    }
  };
  function obFall(e, ort) {
    var t = String(e && e.message || "");
    var st = e && e.status;
    if (e && e.netz) {
      return "netz";
    }
    if (/kennt der Server noch nicht/.test(t)) {
      return "tuer_alt";
    }
    if (ort === "zf") {
      if (t === KEIN_SPEICHER) {
        return "zf_speicher";
      }
      if (/Zugangscode stimmt nicht/.test(t)) {
        return "zf_code";
      }
      if (e && (e.verwaist || e.passkeyFehler && e.nochmal)) {
        return "zf_pk_abbruch";
      }
      if (e && e.passkeyFehler) {
        return "zf_pk_geht_nicht";
      }
      if (st === 429) {
        return "bremse";
      }
      if (st >= 500) {
        return "server";
      }
      return "zf_unbekannt";
    }
    if (ort === "reg") {
      if (st === 429) {
        return "reg_bremse";
      }
      if (/angelegt, aber/.test(t)) {
        return "reg_halb";
      }
      if (st >= 500) {
        return "server";
      }
      return "reg_unbekannt";
    }
    if (e && e.passkeyFehler) {
      return e.nochmal ? "pk_abbruch" : "pk_geht_nicht";
    }
    if (/gilt erst ab/.test(t)) {
      return "code_spaeter";
    }
    if (/Passkey-Anfrage ist abgelaufen/.test(t)) {
      return "pk_abgelaufen";
    }
    if (/abgelehnt/.test(t)) {
      return "abgelehnt";
    }
    if (/Zu viele falsche Versuche/.test(t)) {
      return "zu_viele";
    }
    if (/abgelaufen/.test(t)) {
      return "abgelaufen";
    }
    if (st === 429) {
      return /Freigabe-Anfragen/.test(t) ? "frei_grenze" : "bremse";
    }
    if (st >= 500) {
      return "server";
    }
    if (/Reservecode gilt nicht/.test(t)) {
      return "reserve_falsch";
    }
    if (/Code stimmt nicht/.test(t)) {
      return "code2_falsch";
    }
    if (/Passkey hat nicht gepasst/.test(t)) {
      return "pk_falsch";
    }
    if (/Freigabe ist für dieses Konto nicht eingerichtet/.test(t)) {
      return "frei_nicht";
    }
    if (/passt zu keinem Konto/.test(t) || ort === "login" && st === 401) {
      return "code_falsch";
    }
    return "unbekannt";
  }
  function obEinzelheiten(e) {
    if (!e) {
      return "";
    }
    var t = String(e.message || "").replace(/\s+/g, " ").trim().slice(0, 200);
    var st = e.netz ? "keine Antwort" : e.status ? "Code " + e.status : "";
    return [ st, t ].filter(function(x) {
      return x;
    }).join(" · ");
  }
  function obWarumZeigen(ziel, fall, e) {
    var z = OB_ZIEL[ziel];
    if (!z) {
      return;
    }
    var f = OB_WARUM[fall] || OB_WARUM.unbekannt;
    var zeile = document.getElementById(z.zeile);
    var box = document.getElementById(z.box);
    var feld = document.getElementById(z.feld);
    if (!box) {
      meldeZeile(zeile, e && e.message || f.titel);
      return;
    }
    meldeZeile(zeile, "");
    var warum = typeof f.warum === "function" ? f.warum(e) : f.warum;
    var schritte = typeof f.schritte === "function" ? f.schritte(e) : f.schritte;
    var einz = obEinzelheiten(e);
    box.className = "notice " + (f.ton === "info" ? "" : "warn ") + "n-zustand " + (f.ton === "fehler" ? "n-fehler " : f.ton === "warn" ? "n-warn " : "") + "ob-warum";
    box.setAttribute("data-fall", fall);
    var neu = designNeu();
    box.innerHTML = '<p class="n-zustand-titel"><b>' + esc(f.titel) + '</b></p><p class="n-zustand-warum">' + esc(warum) + "</p>" + (schritte && schritte.length ? '<ol class="n-zustand-schritte">' + schritte.map(function(s) {
      return "<li>" + esc(s) + "</li>";
    }).join("") + "</ol>" : "") + (f.knopf ? '<div class="btn-row"><button type="button" class="btn-ghost" data-action="ob-warum" data-tun="' + esc(f.knopf.tun) + '" data-ziel="' + esc(ziel) + '">' + esc(f.knopf.text) + "</button></div>" : "") + (einz ? neu ? '<details class="n-zustand-details"><summary>Einzelheiten</summary><p>' + esc(einz) + "</p></details>" : '<p class="n-zustand-details">Einzelheiten: ' + esc(einz) + "</p>" : "");
    box.hidden = false;
    if (feld && f.feld) {
      feld.setAttribute("aria-invalid", "true");
    }
    try {
      box.scrollIntoView({
        block: "nearest"
      });
    } catch (x) {}
  }
  function obWarumWeg(ziel) {
    var z = OB_ZIEL[ziel];
    var box = z ? document.getElementById(z.box) : null;
    if (box) {
      box.hidden = true;
      box.innerHTML = "";
      box.removeAttribute("data-fall");
    }
    var feld = z ? document.getElementById(z.feld) : null;
    if (feld) {
      feld.removeAttribute("aria-invalid");
    }
  }
  function obFeldFehler(feldId, zeileEl, text) {
    var feld = document.getElementById(feldId);
    meldeZeile(zeileEl, text);
    if (feld) {
      feld.setAttribute("aria-invalid", "true");
      try {
        feld.focus();
      } catch (x) {}
    }
  }
  function obWarumTun(el) {
    var tun = el.getAttribute("data-tun");
    var ziel = el.getAttribute("data-ziel");
    if (tun === "nochmal") {
      if (ziel === "reg") {
        obRegister();
      } else if (ziel === "2fa") {
        ob2fa();
      } else if (ziel === "zf") {
        zfEin();
      } else {
        obLogin();
      }
      return;
    }
    if (tun === "passkey") {
      obPasskey();
      return;
    }
    var id = tun === "login" ? "ob-code" : (OB_ZIEL[ziel] || OB_ZIEL.login).feld;
    var feld = document.getElementById(id);
    if (!feld) {
      feld = document.getElementById("ob-2fa") || document.getElementById("ob-passkey") || document.getElementById("ob-code");
    }
    if (feld) {
      try {
        feld.focus();
        if (feld.select && tun !== "login") {
          feld.select();
        }
      } catch (x) {}
    }
  }
  function obFelderVerbinden(huelle) {
    if (!huelle) {
      return;
    }
    huelle.addEventListener("keydown", function(ev) {
      if (ev.key !== "Enter" || ev.isComposing) {
        return;
      }
      var id = ev.target && ev.target.id;
      if (id === "ob-code") {
        ev.preventDefault();
        obLogin();
      } else if (id === "ob-handle") {
        ev.preventDefault();
        obRegister();
      } else if (id === "ob-name") {
        ev.preventDefault();
        var h = document.getElementById("ob-handle");
        if (h) {
          h.focus();
        }
      }
    });
    huelle.addEventListener("input", function(ev) {
      var t = ev.target;
      if (t && t.getAttribute && t.getAttribute("aria-invalid") === "true") {
        t.removeAttribute("aria-invalid");
      }
    });
  }
  function abgemeldetHinweis() {
    var war = false;
    try {
      war = sessionStorage.getItem("commons.abgemeldet.v1") === "1";
    } catch (e) {
      war = false;
    }
    if (!war) {
      return "";
    }
    return '<div class="notice warn" role="status"><b>Du wurdest abgemeldet.</b> Das passiert, wenn du dich auf demselben Gerät in einem anderen Browser oder in der App neu anmeldest, oder wenn dich ein anderes Gerät abgemeldet hat. Melde dich unten mit deinem Zugangscode neu an' + (walletHier() ? "; deine Wallet auf diesem Gerät bleibt." : ".") + "</div>";
  }
  function walletHier() {
    try {
      return !!(window.Wallet && Wallet.hatLokaleWallet && Wallet.hatLokaleWallet());
    } catch (e) {
      return false;
    }
  }
  function wegeNachAbmelden() {
    var w = Api.zweifaktor && Api.zweifaktor.wege || null;
    var pk = !!(w && w.passkey === true);
    var res = !w || w.reserve !== false;
    var keiner = !!(w && w.passkey !== true && w.reserve === false);
    var satz = !w ? "An anderen Geräten bestätigst du dann mit deinem Passkey (Face ID) oder einem Reservecode, falls du sie eingerichtet hast." : keiner ? "An anderen Geräten bleibt dir dann kein Weg zum Bestätigen." : pk && res ? "An anderen Geräten bestätigst du dann mit deinem Passkey (Face ID) oder einem Reservecode." : pk ? "An anderen Geräten bestätigst du dann mit deinem Passkey (Face ID)." : "An anderen Geräten bestätigst du dann mit einem Reservecode.";
    return {
      keiner: keiner,
      satz: satz
    };
  }
  var WOERTER_GEHEN_IMMER = "Deine zwölf Wörter gehen immer: mit ihnen richtest du deine Wallet an jedem Gerät wieder ein, auch ganz ohne Bestätigung.";
  function renderOnboarding(keepTabs) {
    var view = requireView();
    if (keepTabs) {
      document.body.classList.remove("no-tabs");
    } else {
      document.body.classList.add("no-tabs");
    }
    if (!Api.enabled()) {
      view.innerHTML = '<div class="onboard"><img src="icons/icon.svg" alt="" class="onboard-logo">' + WORTMARKE + '<div class="notice warn">Der Server wird gerade eingerichtet. Konten, Postfach und Chat schalten sich frei, sobald er angeschlossen ist.</div><button type="button" class="btn-ghost" data-action="guest-mode">Erstmal ohne Konto umsehen</button></div>';
      return;
    }
    if (pendingCode) {
      renderCodeScreen();
      return;
    }
    if (obVorgang) {
      renderZweiterSchritt();
      return;
    }
    var kontoKarte = '<div class="card ob-konto"><h3>Konto erstellen</h3><label class="fld" for="ob-name">Dein Name</label><input type="text" id="ob-name" autocomplete="off" placeholder="z. B. Alex" aria-describedby="ob-error ob-reg-warum"><label class="fld" for="ob-handle">Deine Wunschadresse</label><div class="field-row"><input type="text" id="ob-handle" data-adressfeld="eigen" autocomplete="off" spellcheck="false" placeholder="wunschname" aria-describedby="ob-error ob-reg-warum"><span class="addr-suffix">@' + esc(Api.mailDomain) + '</span></div><button type="button" class="btn" data-action="ob-register">Konto erstellen</button><p class="sub err-text" id="ob-error" role="status" aria-live="polite" style="margin-top:10px"></p><div class="ob-warum" id="ob-reg-warum" role="alert" hidden></div></div>';
    view.innerHTML = '<div class="onboard"><img src="icons/icon.svg" alt="" class="onboard-logo">' + WORTMARKE + '<p class="sub ob-willkommen" role="heading" aria-level="1" style="margin-bottom:4px">Willkommen</p><p class="sub ob-satz" style="margin-bottom:18px">Ein Name, eine eigene Adresse, fertig. Damit hast du Postfach, Chat und Anrufe.</p>' + abgemeldetHinweis() + (designNeu() ? "" : kontoKarte) + '<div class="card ob-anmelden"><h3>Schon ein Konto?</h3><label class="fld" for="ob-code">Zugangscode</label><input type="password" id="ob-code" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="CMN-XXXX-XXXX-XXXX" aria-describedby="ob-login-error ob-login-warum"><button type="button" class="btn-ghost" data-action="ob-login">Anmelden</button><p class="sub err-text" id="ob-login-error" role="status" aria-live="polite" style="margin-top:10px"></p><div class="ob-warum" id="ob-login-warum" role="alert" hidden></div></div>' + (designNeu() ? kontoKarte : "") + "</div>";
    obFelderVerbinden(view.querySelector(".onboard"));
  }
  function renderCodeScreen() {
    var view = requireView();
    view.innerHTML = '<div class="onboard"><h1 class="page-title">Dein Zugangscode</h1><p class="sub" style="margin-bottom:14px">Mit diesem Code meldest du dich auf anderen Geräten an. Er wird nur EINMAL angezeigt, also jetzt sichern.</p><div class="code-box" id="code-box">' + esc(pendingCode) + '</div><div class="btn-row" style="justify-content:center"><button type="button" class="btn-ghost" data-action="ob-copy-code">Code kopieren</button><button type="button" class="btn" data-action="ob-code-done">Gespeichert, weiter</button></div></div>';
  }
  function obRegister() {
    var nameEl = document.getElementById("ob-name");
    var handleEl = document.getElementById("ob-handle");
    var errEl = document.getElementById("ob-error");
    var knopf = document.querySelector('[data-action="ob-register"]');
    if (knopf && knopf.disabled) {
      return;
    }
    var name = (nameEl.value || "").trim();
    var handle = (handleEl.value || "").trim().toLowerCase();
    var endungReg = "@" + String(Api.mailDomain || "commons.post").toLowerCase();
    if (handle.length > endungReg.length && handle.slice(-endungReg.length) === endungReg) {
      handle = handle.slice(0, -endungReg.length);
    }
    obWarumWeg("reg");
    if (handleEl) {
      handleEl.removeAttribute("aria-invalid");
    }
    if (name.length < 2) {
      obFeldFehler("ob-name", errEl, "Gib einen Namen mit mindestens 2 Zeichen ein.");
      return;
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(handle)) {
      obFeldFehler("ob-handle", errEl, "Die Adresse braucht 3 bis 20 Zeichen: Kleinbuchstaben, Zahlen, Punkt, Minus oder Unterstrich. Am Anfang steht ein Buchstabe oder eine Zahl.");
      return;
    }
    meldeZeile(errEl, "Erstelle Konto …");
    knopfLaeuft(knopf, true);
    Api.register(name, handle).then(function(j) {
      pendingCode = j.code;
      renderCodeScreen();
    }).catch(function(e) {
      knopfLaeuft(knopf, false);
      if (/vergeben/.test(String(e && e.message || ""))) {
        obFeldFehler("ob-handle", errEl, "Diese Adresse ist schon vergeben. Nimm eine andere, etwa mit einem Punkt oder einer Zahl.");
        return;
      }
      obWarumZeigen("reg", obFall(e, "reg"), e);
    });
  }
  function obLogin() {
    var codeEl = document.getElementById("ob-code");
    var errEl = document.getElementById("ob-login-error");
    var knopf = document.querySelector('[data-action="ob-login"]');
    if (!codeEl || knopf && knopf.disabled) {
      return;
    }
    var code = (codeEl.value || "").trim().toUpperCase();
    obWarumWeg("login");
    if (!code) {
      obFeldFehler("ob-code", errEl, "Gib deinen Zugangscode ein.");
      return;
    }
    meldeZeile(errEl, "Melde an …");
    knopfLaeuft(knopf, true);
    Api.login(code).then(function(j) {
      if (j && j.zweiter_schritt) {
        obVorgang = j.vorgang;
        obInfo = {
          konto: j.konto || null,
          wege: j.wege || null,
          fx: j.fx || null,
          code_seit: j.code_seit || null,
          passkeyFrage: j.passkey_frage || null,
          start: Date.now()
        };
        obZahl = null;
        obArt = j.wege && j.wege.freigabe ? "freigabe" : "code";
        var pkFrage = Api.passkeyMoeglich ? Api.passkeyMoeglich() : Promise.resolve(null);
        return Promise.all([ obStill(), pkFrage ]).then(function(r) {
          if (r[1]) {
            obPk = r[1];
          }
          if (r[0]) {
            return;
          }
          if (j.wege && j.wege.passkey === true && obPk.nutzen && obInfo && obInfo.passkeyFrage) {
            obArt = "passkey";
          }
          renderZweiterSchritt();
        });
      }
      nachAnmeldung();
    }).catch(function(e) {
      knopfLaeuft(knopf, false);
      obWarumZeigen("login", obFall(e, "login"), e);
    });
  }
  function nachAnmeldung() {
    document.body.classList.remove("no-tabs");
    location.hash = "#/start";
    window.dispatchEvent(new Event("hashchange"));
  }
  function obStill() {
    var i = obInfo, v = obVorgang;
    if (!i || !i.konto || !i.wege || !v || !Api.hauptSchluessel) {
      return Promise.resolve(false);
    }
    return Api.hauptSchluessel(i.konto).then(function(k) {
      if (k.freigabe && i.wege.freigabe && i.fx && k.freigabe.x.slice(0, i.fx.length) === i.fx) {
        return Api.signieren(i.konto, "commons-anmeldung-v1|" + v).then(function(sig) {
          return Api.login2fa(v, {
            signatur: sig
          });
        });
      }
      return null;
    }).then(function(j) {
      if (!j) {
        return false;
      }
      obFertig();
      return true;
    }).catch(function(e) {
      if (v !== obVorgang) {
        return true;
      }
      if (e && e.daten && e.daten.zurueck) {
        obZurueck(e.message);
        return true;
      }
      return false;
    });
  }
  function obTaktStop() {
    if (obTakt) {
      clearTimeout(obTakt);
      obTakt = null;
    }
    if (obUhr) {
      clearInterval(obUhr);
      obUhr = null;
    }
  }
  function obFertig() {
    obTaktStop();
    obVorgang = null;
    obInfo = null;
    obZahl = null;
    obArt = "code";
    nachAnmeldung();
    frZuletzt = 0;
    Api.refreshMe().catch(function() {});
  }
  function obZurueck(text) {
    obTaktStop();
    if (obVorgang && obInfo && obInfo.wege && obInfo.wege.freigabe && Api.loginFreigabeAbbrechen) {
      Api.loginFreigabeAbbrechen(obVorgang);
    }
    obVorgang = null;
    obInfo = null;
    obZahl = null;
    obArt = "code";
    renderOnboarding(!document.body.classList.contains("no-tabs"));
    var el = document.getElementById("ob-login-error");
    if (el && text) {
      obWarumZeigen("login", obFall({
        message: text
      }, "zurueck"), {
        message: text
      });
      var box = document.getElementById("ob-login-warum");
      try {
        (box && !box.hidden ? box : el).scrollIntoView({
          block: "center"
        });
      } catch (e) {}
      var feld = document.getElementById("ob-code");
      try {
        if (feld) {
          feld.focus({
            preventScroll: true
          });
        }
      } catch (e2) {}
    }
  }
  function renderZweiterSchritt() {
    obTaktStop();
    var view = requireView();
    var w = obInfo && obInfo.wege || null;
    var mitFrei = !!(w && w.freigabe);
    var mitCode = !w || !!w.code;
    var pkAn = !!(w && w.passkey === true);
    var mitPk = pkAn && obPk.nutzen && !!(obInfo && obInfo.passkeyFrage);
    var mitReserve = !w || w.reserve !== false;
    var geht = {
      passkey: mitPk,
      freigabe: mitFrei,
      code: mitCode,
      reserve: mitReserve
    };
    if (!geht[obArt]) {
      obArt = [ "passkey", "freigabe", "code", "reserve" ].filter(function(a) {
        return geht[a];
      })[0] || (pkAn ? "passkey" : "code");
    }
    var knoepfe = [];
    if (obArt !== "passkey" && mitPk) {
      knoepfe.push('<button type="button" class="mini-btn" data-action="ob-2fa-art" data-art="passkey">Mit Passkey anmelden</button>');
    }
    if (obArt !== "freigabe" && mitFrei) {
      knoepfe.push('<button type="button" class="mini-btn" data-action="ob-2fa-art" data-art="freigabe">Auf dem Hauptgerät freigeben</button>');
    }
    if (obArt !== "code" && mitCode) {
      knoepfe.push('<button type="button" class="mini-btn" data-action="ob-2fa-art" data-art="code">' + (w ? "Code vom Hauptgerät eingeben" : "Doch den Code") + "</button>");
    }
    if (obArt !== "reserve" && mitReserve) {
      knoepfe.push('<button type="button" class="mini-btn" data-action="ob-2fa-art" data-art="reserve">Reservecode</button>');
    }
    knoepfe.push('<button type="button" class="mini-btn" data-action="ob-2fa-zurueck">Zurück</button>');
    var inhalt;
    if (obArt === "passkey") {
      inhalt = "<h3>Mit Passkey anmelden</h3>" + (mitPk ? '<p class="sub zf-satz">Dein Zugangscode stimmt. Bestätige jetzt mit Face ID, Fingerabdruck oder Geräte-PIN.</p><div class="btn-row zf-pk-zeile"><button type="button" class="btn" id="ob-passkey" data-action="ob-passkey">Mit Passkey anmelden</button></div>' : '<p class="sub zf-satz">Dein Konto meldet sich mit einem Passkey an. ' + (obPk.grund === "huelle" ? "Der geht in dieser App nicht, nur in der Web-App (Safari, Chrome)." : "Dieser Browser kann ihn nicht fragen. Nimm die Web-App in Safari oder Chrome.") + "</p>") + '<p class="sub err-text" id="ob-2fa-error" role="status" aria-live="polite" style="margin-top:10px"></p><div class="ob-warum" id="ob-2fa-warum" role="alert" hidden></div>';
    } else if (obArt === "freigabe") {
      inhalt = '<h3>Auf deinem Hauptgerät bestätigen</h3><div class="zf-zahl" id="ob-frei-zahl" aria-live="polite">' + (obZahl ? esc(String(obZahl)) : "··") + '</div><p class="sub zf-satz">Öffne COMMONS auf deinem Hauptgerät und gib dort diese Zahl ein.</p><p class="sub zf-warte" id="ob-frei-stand" role="status">' + (obZahl ? "Warte auf Freigabe …" : "Frage dein Hauptgerät an …") + '</p><p class="sub" id="ob-frei-rest"></p><p class="sub err-text" id="ob-2fa-error" role="status" aria-live="polite" style="margin-top:10px"></p><div class="ob-warum" id="ob-2fa-warum" role="alert" hidden></div>';
    } else {
      var reserve = obArt === "reserve";
      inhalt = '<h3>Zweiter Schritt</h3><p class="sub" style="margin-bottom:10px">' + (reserve ? "Gib einen deiner Reservecodes ein. Jeder gilt genau einmal." : w ? "Dein Zugangscode stimmt. Öffne COMMONS auf deinem Hauptgerät: Profil, Zwei-Faktor, Code anzeigen." : "Dein Zugangscode stimmt. Gib jetzt den 6-stelligen Code deines zweiten Faktors ein.") + '</p><label class="fld" for="ob-2fa">' + (reserve ? "Reservecode" : w ? "Code vom Hauptgerät" : "Code") + "</label>" + (reserve ? '<input type="password" id="ob-2fa" autocomplete="one-time-code" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="XXXXX-XXXXX" aria-describedby="ob-2fa-error ob-2fa-warum">' : '<input type="text" id="ob-2fa" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" aria-describedby="ob-2fa-error ob-2fa-warum">') + '<button type="button" class="btn" data-action="ob-2fa">Anmelden</button><p class="sub err-text" id="ob-2fa-error" role="status" aria-live="polite" style="margin-top:10px"></p><div class="ob-warum" id="ob-2fa-warum" role="alert" hidden></div>';
    }
    view.innerHTML = '<div class="onboard"><img src="icons/icon.svg" alt="" class="onboard-logo">' + WORTMARKE + '<div class="card ob-schritt2">' + inhalt + '<div class="btn-row ob-wege">' + knoepfe.join("") + '</div><p class="sub ob-fuss" style="margin-top:10px">' + (w ? (pkAn ? mitFrei || mitCode ? "Passkey und Hauptgerät" : "Passkey" : "Hauptgerät") + " weg" + (mitReserve ? " und keine Reservecodes mehr?" : "?") + " Dann hilft nur der Admin." : "Zweiten Faktor verloren und keine Reservecodes mehr? Dann hilft nur der Admin.") + "</p></div></div>";
    obLauf++;
    if (obArt === "freigabe") {
      obUhr = setInterval(obRestZeigen, 1e3);
      obRestZeigen();
      obFreiTick();
      return;
    }
    if (obArt === "passkey") {
      var pkk = document.getElementById("ob-passkey");
      if (pkk) {
        setTimeout(function() {
          try {
            pkk.focus();
          } catch (e) {}
        }, 50);
      }
      return;
    }
    var feld = document.getElementById("ob-2fa");
    if (feld) {
      feld.addEventListener("keydown", function(ev) {
        if (ev.key === "Enter") {
          ob2fa();
        }
      });
      setTimeout(function() {
        try {
          feld.focus();
        } catch (e) {}
      }, 50);
    }
  }
  function obRest() {
    return obInfo ? obInfo.start + 3e5 - Date.now() : 0;
  }
  function obRestZeigen() {
    var el = document.getElementById("ob-frei-rest");
    if (!el) {
      obTaktStop();
      return;
    }
    var r = obRest();
    if (r <= 0) {
      obZurueck("Die Anmeldung ist abgelaufen. Bitte gib den Zugangscode noch einmal ein.");
      return;
    }
    var s = Math.ceil(r / 1e3);
    el.textContent = "Noch " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " Minuten gültig.";
  }
  function obFreiPlanen(ms) {
    if (!obTakt && obVorgang && obArt === "freigabe" && document.getElementById("ob-frei-zahl")) {
      obTakt = setTimeout(obFreiTick, ms);
    }
  }
  function obFreiTick() {
    obTakt = null;
    var v = obVorgang;
    if (!v || obArt !== "freigabe" || !document.getElementById("ob-frei-zahl")) {
      obTaktStop();
      return;
    }
    if (obRest() <= 0) {
      obRestZeigen();
      return;
    }
    if (document.hidden) {
      obTakt = setTimeout(obFreiTick, 1e3);
      return;
    }
    if (obUnterwegs) {
      obTakt = setTimeout(obFreiTick, 250);
      return;
    }
    var lauf = obLauf;
    obUnterwegs = true;
    Api.loginFreigabe(v).then(function(j) {
      obUnterwegs = false;
      if (j && j.fertig) {
        if (v === obVorgang) {
          obFertig();
        }
        return;
      }
      if (lauf !== obLauf || v !== obVorgang || obArt !== "freigabe") {
        return;
      }
      if (!document.getElementById("ob-frei-zahl")) {
        obTaktStop();
        return;
      }
      if (j && j.zahl && j.zahl !== obZahl) {
        obZahl = j.zahl;
        var z = document.getElementById("ob-frei-zahl");
        if (z) {
          z.textContent = String(j.zahl);
        }
      }
      var st = document.getElementById("ob-frei-stand");
      if (st && obZahl) {
        st.textContent = "Warte auf Freigabe …";
      }
      var er = document.getElementById("ob-2fa-error");
      if (er) {
        er.textContent = "";
      }
      obFreiPlanen(2500);
    }).catch(function(e) {
      obUnterwegs = false;
      if (lauf !== obLauf || v !== obVorgang || obArt !== "freigabe") {
        return;
      }
      if (e && e.daten && e.daten.zurueck) {
        obZurueck(e.message);
        return;
      }
      var err = document.getElementById("ob-2fa-error");
      if (!e || !e.status || e.status >= 500) {
        meldeZeile(err, e && e.status ? "Der Server antwortet gerade nicht richtig, es geht gleich weiter …" : "Gerade keine Verbindung, es geht gleich weiter …");
        obFreiPlanen(5e3);
        return;
      }
      var wf = obInfo && obInfo.wege || {};
      obArt = wf.passkey === true && obPk.nutzen && obInfo && obInfo.passkeyFrage ? "passkey" : wf.code ? "code" : "reserve";
      renderZweiterSchritt();
      obWarumZeigen("2fa", obFall(e, "2fa"), e);
    });
  }
  function ob2fa() {
    var feld = document.getElementById("ob-2fa");
    var errEl = document.getElementById("ob-2fa-error");
    if (!feld || !errEl || !obVorgang) {
      return;
    }
    var knopf = document.querySelector('[data-action="ob-2fa"]');
    if (knopf && knopf.disabled) {
      return;
    }
    var reserve = obArt === "reserve";
    var wert = (feld.value || "").trim();
    obWarumWeg("2fa");
    if (!wert) {
      obFeldFehler("ob-2fa", errEl, reserve ? "Gib einen Reservecode ein." : "Gib den 6-stelligen Code ein.");
      return;
    }
    meldeZeile(errEl, "Prüfe …");
    knopfLaeuft(knopf, true);
    Api.login2fa(obVorgang, reserve ? {
      reserve: wert
    } : {
      code: wert.replace(/\s+/g, "")
    }).then(function() {
      obFertig();
    }).catch(function(e) {
      knopfLaeuft(knopf, false);
      if (e && e.daten && e.daten.zurueck) {
        obZurueck(e.message);
        return;
      }
      var fall = obFall(e, "2fa");
      if (fall === "code2_falsch" || fall === "reserve_falsch" || fall === "unbekannt") {
        feld.value = "";
      }
      obWarumZeigen("2fa", fall, e);
      try {
        feld.focus({
          preventScroll: true
        });
      } catch (x) {}
    });
  }
  function obPasskey() {
    var v = obVorgang, i = obInfo;
    if (!v || !i) {
      return;
    }
    var f = i.passkeyFrage;
    if (!f || Date.now() - f.empfangen > (Api.passkeyAnmeldungFrist || 1e5)) {
      obZurueck("Die Passkey-Anfrage ist abgelaufen. Bitte gib den Zugangscode noch einmal ein.");
      return;
    }
    var knopf = document.getElementById("ob-passkey");
    var err = document.getElementById("ob-2fa-error");
    if (knopf && knopf.disabled) {
      return;
    }
    obWarumWeg("2fa");
    if (knopf) {
      knopf.disabled = true;
      knopf.setAttribute("aria-busy", "true");
    }
    meldeZeile(err, "Warte auf deinen Passkey …");
    Api.passkeyHolen(f).then(function(r) {
      if (v !== obVorgang) {
        return null;
      }
      meldeZeile(document.getElementById("ob-2fa-error"), "Prüfe …");
      return Api.login2fa(v, {
        passkey: r.passkey,
        zeit: r.zeit
      }).then(function() {
        if (v === obVorgang) {
          obFertig();
        }
      });
    }).catch(function(e) {
      if (v !== obVorgang) {
        return;
      }
      if (e && e.daten && e.daten.zurueck) {
        obZurueck(e.message);
        return;
      }
      var neu = null;
      if (e && e.daten && e.daten.passkey_frage && Api.passkeyFrageLesen) {
        try {
          neu = Api.passkeyFrageLesen(e.daten.passkey_frage, "anmeldung");
        } catch (x) {
          neu = null;
        }
      }
      if (neu && obInfo) {
        obInfo.passkeyFrage = neu;
      }
      var k2 = document.getElementById("ob-passkey");
      if (k2) {
        k2.disabled = false;
        k2.removeAttribute("aria-busy");
      }
      obWarumZeigen("2fa", neu ? "pk_abbruch" : obFall(e, "2fa"), e);
    });
  }
  function folderTitle(f) {
    return f === "sent" ? "Gesendet" : f === "drafts" ? "Entwürfe" : f === "stern" ? "Favoriten" : "Eingang";
  }
  var STERN = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
  function postEingang(m, folder) {
    return folder === "inbox" || folder === "stern" && Api.profile && m.to_user === Api.profile.id;
  }
  function ladeZeilen(n, satz) {
    if (!designNeu()) {
      return '<div class="empty">' + esc(satz) + "</div>";
    }
    var z = "";
    for (var i = 0; i < n; i++) {
      z += '<div class="n-laedt-zeile" aria-hidden="true"><i></i><b></b></div>';
    }
    return '<div class="n-laedt-zeilen" role="status"><span class="n-vorlesen">' + esc(satz) + "</span>" + z + "</div>";
  }
  function ladeFehler(titel, e, knopf) {
    var roh = e && e.message ? String(e.message) : "";
    if (!designNeu()) {
      return '<div class="empty">' + esc(roh || titel) + "</div>";
    }
    var netz = /fetch|network|netz|verbindung|offline|failed/i.test(roh) || typeof navigator !== "undefined" && navigator.onLine === false;
    var schritte = netz ? [ "Prüf, ob dein Gerät Internet hat (WLAN oder mobile Daten).", "Tipp dann auf „Noch einmal“." ] : [ "Warte einen Moment und tipp auf „Noch einmal“.", "Geht es dann immer noch nicht, lade COMMONS neu (Seite neu laden)." ];
    return '<div class="n-zustand n-fehler" role="alert"><h3 class="n-zustand-titel">' + esc(titel) + '</h3><p class="n-zustand-warum">' + (netz ? "Die Verbindung zum Server ist gerade weg." : "Der Server hat nicht wie erwartet geantwortet.") + '</p><ol class="n-zustand-schritte">' + schritte.map(function(s) {
      return "<li>" + esc(s) + "</li>";
    }).join("") + "</ol>" + knopf + (roh ? '<details class="n-zustand-details"><summary>Einzelheiten</summary>' + esc(roh) + "</details>" : "") + "</div>";
  }
  function renderPost() {
    var view = requireView();
    if (!Api.loggedIn()) {
      renderOnboarding(true);
      return;
    }
    if (postFolder === "welt") {
      postFolder = "inbox";
    }
    var tabs = [ "inbox", "stern", "sent", "drafts" ].map(function(f) {
      return '<button type="button" class="seg' + (postFolder === f ? " active" : "") + '" data-action="post-folder" data-folder="' + f + '">' + folderTitle(f) + "</button>";
    }).join("");
    view.innerHTML = UI.head("Dein Postfach", "Post", '<button type="button" class="btn" data-action="post-compose">Schreiben</button>') + '<div class="steuer"><div class="addr-line"><span class="addr-wert mono one-line">' + esc(Api.profile.address) + '</span><button type="button" class="mini-btn" data-action="copy-own-addr">kopieren</button></div><div class="seg-row">' + tabs + "</div>" + (postFolder === "stern" ? "" : '<div class="btn-row post-werkzeug">' + (postFolder === "inbox" ? '<button type="button" class="mini-btn" data-action="post-alle-gelesen">Alles gelesen</button>' : "") + '<button type="button" class="mini-btn post-leeren" data-action="post-leeren" data-folder="' + postFolder + '">' + esc(folderTitle(postFolder) + " leeren") + "</button></div>") + '</div><div class="card karte-liste" id="mail-list">' + ladeZeilen(4, "Lade ...") + "</div>";
    loadFolder(postFolder);
  }
  function loadFolder(folder) {
    Api.call("mail_list", {
      folder: folder
    }).then(function(j) {
      postCache[folder] = j.mails || [];
      if (folder === "inbox" || folder === "sent") {
        kontakteMelden(folder === "inbox" ? "post-eingang" : "post", postCache[folder].map(function(m) {
          return folder === "inbox" ? {
            adresse: m.from_addr,
            name: m.from_name
          } : {
            adresse: m.to_addr,
            name: m.to_name
          };
        }));
      }
      var box = document.getElementById("mail-list");
      if (!box || postFolder !== folder) {
        return;
      }
      if (!j.mails.length) {
        var hint = folder === "inbox" ? "Noch keine Post. Teile deine Adresse, dann geht es los." : folder === "stern" ? j.sterne_fehlen ? "Favoriten kommen mit dem nächsten Update." : "Noch keine Favoriten. Öffne einen Brief und tippe auf den Stern." : folder === "drafts" ? "Keine Entwürfe." : "Noch nichts gesendet.";
        box.innerHTML = '<div class="empty">' + hint + "</div>";
        return;
      }
      box.innerHTML = j.mails.map(function(m) {
        return mailRow(m, folder);
      }).join("");
    }).catch(function(e) {
      var box = document.getElementById("mail-list");
      if (box) {
        box.innerHTML = ladeFehler("Die Post ließ sich nicht laden", e, '<button type="button" class="btn-ghost" data-action="post-folder" data-folder="' + esc(folder) + '">Noch einmal</button>');
      }
    });
  }
  function mailRow(m, folder) {
    var ein = postEingang(m, folder);
    var other = ein ? m.from_name || m.from_addr : m.to_name || m.to_addr || "(ohne Empfänger)";
    var unread = ein && !m.read_at;
    return '<div class="row clickable' + (unread ? " unread" : "") + '" role="button" tabindex="0" data-action="post-open" data-id="' + esc(m.id) + '" data-folder="' + folder + '"><div class="row-flex">' + UI.avatar(other, null, {
      id: ein ? m.from_user : m.to_user
    }) + '<div class="row-main"><div class="row-kopf"><span class="row-title one-line">' + esc(m.subject || "(kein Betreff)") + '</span><span class="row-time">' + esc(UI.fmtTime(m.created_at)) + '</span></div><div class="row-fuss"><span class="row-sub one-line">' + esc(other) + "</span>" + (m.anhaenge ? '<span class="anh-klammer" role="img" aria-label="' + (m.anhaenge === 1 ? "1 Anhang" : m.anhaenge + " Anhänge") + '" title="' + (m.anhaenge === 1 ? "1 Anhang" : m.anhaenge + " Anhänge") + '">' + KLAMMER + (m.anhaenge > 1 ? m.anhaenge : "") + "</span>" : "") + (m.stern ? '<span class="post-stern-marke" role="img" aria-label="Favorit" title="Favorit">' + STERN + "</span>" : "") + (unread ? '<span class="punkt-neu" role="img" aria-label="ungelesen"></span>' : "") + "</div></div></div></div>";
  }
  function postStern(id, folder, an, el) {
    if (el) {
      el.disabled = true;
      el.setAttribute("aria-busy", "true");
    }
    Api.call("mail_stern", {
      id: id,
      an: an
    }).then(function() {
      [ "inbox", "sent", "stern" ].forEach(function(f) {
        (postCache[f] || []).forEach(function(m) {
          if (m.id === id) {
            m.stern = an;
          }
        });
      });
      if (el) {
        el.disabled = false;
        el.removeAttribute("aria-busy");
        el.setAttribute("aria-pressed", an ? "true" : "false");
        el.setAttribute("data-an", an ? "1" : "0");
        el.innerHTML = STERN + "<span>" + (an ? "Favorit" : "Als Favorit") + "</span>";
      }
      UI.toast(an ? "Zu den Favoriten gelegt." : "Aus den Favoriten genommen.");
      if (document.getElementById("mail-list")) {
        loadFolder(postFolder);
      }
    }).catch(function(e) {
      if (el) {
        el.disabled = false;
        el.removeAttribute("aria-busy");
      }
      UI.toast(e && e.message || "Der Stern ging gerade nicht.");
    });
  }
  function postAlleGelesen(el) {
    if (el) {
      el.disabled = true;
      el.setAttribute("aria-busy", "true");
    }
    Api.call("mail_alle_gelesen", {}).then(function(j) {
      var n = j && typeof j.gelesen === "number" ? j.gelesen : 0;
      UI.toast(n ? n === 1 ? "1 Brief als gelesen markiert." : n + " Briefe als gelesen markiert." : "Alles war schon gelesen.");
      loadFolder(postFolder);
      if (Api.refreshMe) {
        Api.refreshMe().catch(function() {});
      }
      if (el) {
        el.disabled = false;
        el.removeAttribute("aria-busy");
      }
    }).catch(function(e) {
      if (el) {
        el.disabled = false;
        el.removeAttribute("aria-busy");
      }
      UI.toast(e && e.message || "Das ging gerade nicht.");
    });
  }
  function postLeeren(folder) {
    var name = folderTitle(folder);
    UI.frageDann({
      titel: name + " leeren?",
      satz: folder === "drafts" ? "Alle Entwürfe werden gelöscht." : "Alle Briefe in „" + name + "“ verschwinden aus deinem Postfach. Briefe mit Stern (Favoriten) bleiben. Die andere Seite behält ihre Post.",
      ja: "Leeren",
      nein: "Abbrechen",
      gefahr: true
    }, function() {
      Api.call("mail_ordner_leeren", {
        folder: folder
      }).then(function(j) {
        var n = j && typeof j.geleert === "number" ? j.geleert : 0;
        UI.toast(n ? n === 1 ? "1 Brief entfernt." : n + " Briefe entfernt." : "Da war nichts zu leeren.");
        postCache[folder] = null;
        loadFolder(postFolder);
        if (Api.refreshMe) {
          Api.refreshMe().catch(function() {});
        }
      }).catch(function(e) {
        UI.toast(e && e.message || "Das Leeren ging gerade nicht.");
      });
    });
  }
  var CODE_ZEILE = /^(?:CMN-)?[A-Z0-9]{4}(?:-[A-Z0-9]{4}){1,4}$/;
  function mailKoerper(m) {
    var text = String(m.body || "");
    if ((m.from_addr || "").indexOf("commons@") !== 0) {
      return esc(text);
    }
    return text.split("\n").map(function(z) {
      var code = z.trim();
      if (!CODE_ZEILE.test(code)) {
        return esc(z);
      }
      return '<span class="mail-code"><code>' + esc(code) + '</code><button type="button" class="mini-btn mail-code-knopf" data-action="mail-code-kopieren" data-code="' + esc(code) + '">Kopieren</button></span>';
    }).join("\n");
  }
  function openMail(id, folder) {
    var list = postCache[folder] || [];
    var m = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        m = list[i];
      }
    }
    if (!m) {
      return;
    }
    if (folder === "drafts") {
      composeSheet({
        draft: m
      });
      return;
    }
    var ein = postEingang(m, folder);
    Api.call("mail_get", {
      id: id
    }).then(function(j) {
      mailAnhaengeZeichnen(j && j.anhaenge || []);
      return Api.refreshMe();
    }).catch(function() {});
    m.read_at = m.read_at || (new Date).toISOString();
    var who = ein ? "Von " + (m.from_name || "") + " (" + m.from_addr + ")" : "An " + (m.to_name || "") + " (" + (m.to_addr || "") + ")";
    var sternKnopf = '<button type="button" class="mini-btn post-stern' + (m.stern ? " an" : "") + '" data-action="post-stern" data-id="' + esc(m.id) + '" data-folder="' + folder + '" data-an="' + (m.stern ? "1" : "0") + '" aria-pressed="' + (m.stern ? "true" : "false") + '">' + STERN + "<span>" + (m.stern ? "Favorit" : "Als Favorit") + "</span></button>";
    UI.openSheet('<div class="sheet-title">' + esc(m.subject || "(kein Betreff)") + '</div><div class="sheet-sub">' + esc(who) + " · " + esc(UI.fmtTime(m.created_at)) + '</div><div class="post-stern-zeile">' + sternKnopf + '</div><div class="mail-body">' + mailKoerper(m) + '</div><div class="anh-liste" id="mail-anhaenge"></div><div class="btn-row" style="margin-top:14px">' + knopfReihe((ein && Api.profile && !Api.profile.confirmed && (m.from_addr || "").indexOf("commons@") === 0 ? '<button type="button" class="btn" data-action="account-confirm">Konto bestätigen</button>' : "") + (ein && (m.from_addr || "").indexOf("commons@") !== 0 ? '<button type="button" class="btn" data-action="post-reply" data-id="' + esc(m.id) + '">Antworten</button>' : ""), designNeu() ? '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button><button type="button" class="btn-ghost btn-danger" data-action="post-delete" data-id="' + esc(m.id) + '" data-folder="' + folder + '">Löschen</button>' : '<button type="button" class="btn-ghost btn-danger" data-action="post-delete" data-id="' + esc(m.id) + '" data-folder="' + folder + '">Löschen</button><button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>') + "</div>");
  }
  function anhangName(a) {
    return a.name || (a.art === "ton" ? "Sprachnachricht" : a.art === "foto" ? "Foto" : "Datei");
  }
  function groesseText(bytes) {
    var b = Number(bytes) || 0;
    if (b < 1024) {
      return b + " B";
    }
    if (b < 1024 * 1024) {
      return Math.round(b / 1024) + " kB";
    }
    return (b / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
  }
  function postAnhaengeZeichnen() {
    var box = document.getElementById("cmp-anhaenge");
    if (!box) {
      return;
    }
    if (postAnhaenge.length) {
      box.setAttribute("data-schutz", postAnhaenge.length === 1 ? "Der Anhang ist noch nicht gesendet und geht verloren." : "Die " + postAnhaenge.length + " Anhänge sind noch nicht gesendet und gehen verloren.");
    } else {
      box.removeAttribute("data-schutz");
    }
    if (!postAnhaenge.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = postAnhaenge.map(function(a, i) {
      return '<div class="anh-zeile"><span class="anh-art">' + esc(a.art === "ton" ? "Ton" : a.art === "foto" ? "Bild" : "Datei") + '</span><span class="anh-name one-line">' + esc(anhangName(a)) + '</span><span class="anh-gross">' + esc(groesseText(a.daten.length * 3 / 4)) + '</span><button type="button" class="anh-weg" data-action="post-anhang-weg" data-i="' + i + '" aria-label="Diesen Anhang wegnehmen">&times;</button></div>';
    }).join("");
  }
  function postAnhaengeDazu(neue) {
    if (postAnhaenge.length + neue.length > 6) {
      UI.toast("Höchstens sechs Anhänge je Nachricht.");
      return;
    }
    postAnhaenge = postAnhaenge.concat(neue);
    postAnhaengeZeichnen();
  }
  var TYP_MUSTER = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,62}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,98}$/;
  var BILD_TYPEN = [ "image/jpeg", "image/png", "image/webp", "image/gif" ];
  var TON_TYPEN = [ "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/wav", "audio/x-wav", "audio/x-m4a", "audio/flac" ];
  function sichererTyp(typ) {
    var t = String(typ || "").split(";")[0].trim().toLowerCase();
    return TYP_MUSTER.test(t) ? t : "application/octet-stream";
  }
  function fremdeDaten(typ, b64, nurBild) {
    var t = sichererTyp(typ);
    var ok = BILD_TYPEN.indexOf(t) >= 0 || !nurBild && TON_TYPEN.indexOf(t) >= 0;
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(String(b64 || ""))) {
      return "";
    }
    return "data:" + (ok ? t : "application/octet-stream") + ";base64," + b64;
  }
  function sichereArt(art, typ) {
    var t = sichererTyp(typ);
    if (art === "foto" && BILD_TYPEN.indexOf(t) >= 0) {
      return "foto";
    }
    if (art === "ton" && TON_TYPEN.indexOf(t) >= 0) {
      return "ton";
    }
    return "datei";
  }
  function b64ZuBlob(b64, typ) {
    var bin = atob(String(b64 || ""));
    var n = bin.length;
    var bytes = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new Blob([ bytes ], {
      type: typ
    });
  }
  function blobFreigebenBeimSchliessen(url, el) {
    var huelle = el && el.closest ? el.closest(".sheet-backdrop") : null;
    var wurzel = huelle ? huelle.parentNode : null;
    if (!wurzel || !window.MutationObserver) {
      return;
    }
    var mo = new MutationObserver(function() {
      if (!el.isConnected) {
        mo.disconnect();
        URL.revokeObjectURL(url);
      }
    });
    mo.observe(wurzel, {
      childList: true
    });
  }
  function dateiZuAnhang(datei) {
    if (/^image\//.test(datei.type || "")) {
      return fotoVerkleinern(datei).then(function(x) {
        return {
          art: "foto",
          name: datei.name || "foto.jpg",
          typ: x.typ,
          daten: x.b64,
          dauer: null
        };
      });
    }
    return blobZuB64(datei).then(function(b64) {
      if (b64.length > GRENZE_B64) {
        throw new Error('"' + (datei.name || "Die Datei") + '" ist zu groß. Höchstens rund ein Megabyte je Datei.');
      }
      var typ = sichererTyp(datei.type);
      return {
        art: TON_TYPEN.indexOf(typ) >= 0 ? "ton" : "datei",
        name: datei.name || "Datei",
        typ: typ,
        daten: b64,
        dauer: null
      };
    });
  }
  function postDateienWaehlen(dateien) {
    var liste = Array.prototype.slice.call(dateien || []);
    if (!liste.length) {
      return;
    }
    UI.toast(liste.length === 1 ? "Anhang wird vorbereitet …" : "Anhänge werden vorbereitet …");
    var fertig = [];
    var naechste = liste.reduce(function(kette, d) {
      return kette.then(function() {
        return dateiZuAnhang(d).then(function(a) {
          fertig.push(a);
        });
      });
    }, Promise.resolve());
    naechste.then(function() {
      postAnhaengeDazu(fertig);
    }).catch(function(e) {
      if (fertig.length) {
        postAnhaengeDazu(fertig);
      }
      UI.toast(e && e.message ? e.message : "Ein Anhang ging nicht.");
    });
  }
  function composeSheet(opts) {
    opts = opts || {};
    var draft = opts.draft || null;
    var to = draft ? draft.to_addr || "" : opts.to || "";
    var subject = draft ? draft.subject || "" : opts.subject || "";
    var body = draft ? draft.body || "" : "";
    UI.openSheet('<div class="sheet-title">' + (draft ? "Entwurf bearbeiten" : "Neue Post") + '</div><label class="fld" for="cmp-to">An (Adresse oder Name)</label>' + UI.adressEndung('<input type="text" id="cmp-to" data-adressfeld autocomplete="off" spellcheck="false" placeholder="' + esc(UI.adressPlatzhalter("name oder name@" + Api.mailDomain)) + '" value="' + esc(to) + '">') + UI.adressHilfe("cmp-to") + '<label class="fld" for="cmp-subject">Betreff</label><input type="text" id="cmp-subject" autocomplete="off" value="' + esc(subject) + '"><label class="fld" for="cmp-body">Nachricht</label><textarea id="cmp-body" rows="7">' + esc(body) + "</textarea>" + (draft ? '<input type="hidden" id="cmp-draft-id" value="' + esc(draft.id) + '">' : "") + (tuerKannAnhang() ? '<input type="file" id="cmp-datei" multiple hidden><div class="anh-leiste"><button type="button" class="btn-ghost btn-klein" data-action="post-datei">Datei anhängen</button><button type="button" class="btn-ghost btn-klein" id="post-ton-knopf" data-action="post-ton">Sprachnachricht aufnehmen</button></div><div class="anh-liste" id="cmp-anhaenge"></div>' : "") + (designNeu() ? '<p class="sub err-text" id="cmp-error" role="status"></p>' : "") + '<div class="btn-row" style="margin-top:12px">' + knopfReihe('<button type="button" class="btn" data-action="post-send">Senden</button>', designNeu() ? '<button type="button" class="btn-ghost" data-action="close-sheet" data-verwerfen>Verwerfen</button><button type="button" class="btn-ghost" data-action="post-save-draft">Als Entwurf speichern</button>' : '<button type="button" class="btn-ghost" data-action="post-save-draft">Als Entwurf speichern</button><button type="button" class="btn-ghost" data-action="close-sheet" data-verwerfen>Verwerfen</button>') + "</div>" + (designNeu() ? "" : '<p class="sub err-text" id="cmp-error" style="margin-top:8px"></p>'));
    postAnhaenge = [];
    postAnhaengeZeichnen();
    var df = document.getElementById("cmp-datei");
    if (df) {
      df.addEventListener("change", function() {
        var fs = df.files;
        df.value = "";
        postDateienWaehlen(fs);
      });
    }
    tuerPruefen(function() {});
  }
  function mailAnhaengeZeichnen(liste) {
    var box = document.getElementById("mail-anhaenge");
    if (!box) {
      return;
    }
    if (!liste.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = '<div class="anh-titel">' + (liste.length === 1 ? "1 Anhang" : liste.length + " Anhänge") + "</div>" + liste.map(function(a) {
      return '<div class="anh-zeile klickbar" role="button" tabindex="0" data-action="mail-anhang" data-id="' + esc(a.id) + '" data-art="' + esc(a.art) + '" data-name="' + esc(anhangName(a)) + '"><span class="anh-art">' + esc(a.art === "ton" ? "Ton" : a.art === "foto" ? "Bild" : "Datei") + '</span><span class="anh-name one-line">' + esc(anhangName(a)) + '</span><span class="anh-gross">' + esc(groesseText(a.groesse)) + "</span></div>";
    }).join("");
  }
  function mailAnhangHolen(id) {
    if (postAnhangCache[id]) {
      return Promise.resolve(postAnhangCache[id]);
    }
    return Api.call("mail_anhang", {
      anhang_id: id
    }).then(function(j) {
      var a = {
        typ: sichererTyp(j.typ),
        daten: String(j.daten || "")
      };
      postAnhangCache[id] = a;
      return a;
    });
  }
  function mailAnhangOeffnen(id, art, name) {
    UI.toast("Anhang wird geholt …");
    mailAnhangHolen(id).then(function(a) {
      var zeigen = sichereArt(art, a.typ);
      var url = URL.createObjectURL(b64ZuBlob(a.daten, zeigen === "datei" ? "application/octet-stream" : a.typ));
      var nameSauber = String(name || "").replace(/[\x00-\x1f\x7f/\\]/g, "_") || "Anhang";
      var speichern = function(klasse) {
        return '<a class="' + klasse + '" href="' + esc(url) + '" download="' + esc(nameSauber) + '">Speichern</a>';
      };
      if (zeigen === "foto") {
        UI.openSheet('<div class="foto-gross" id="anh-blatt"><img src="' + esc(url) + '" alt="' + esc(nameSauber) + '"></div><div class="btn-row">' + knopfReihe(speichern("btn btn-ghost"), '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>') + "</div>");
      } else if (zeigen === "ton") {
        UI.openSheet('<div class="sheet-title" id="anh-blatt">' + esc(nameSauber) + '</div><audio controls preload="metadata" src="' + esc(url) + '" style="width:100%"></audio><div class="btn-row">' + knopfReihe(speichern("btn btn-ghost"), '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>') + "</div>");
      } else {
        UI.openSheet('<div class="sheet-title" id="anh-blatt">' + esc(nameSauber) + '</div><p class="sub">Diese Datei wird nicht im Fenster geöffnet, sondern gespeichert. Was COMMONS nicht selbst anzeigen kann, soll es auch nicht ausführen lassen.</p><div class="btn-row">' + knopfReihe(speichern("btn"), '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>') + "</div>");
      }
      blobFreigebenBeimSchliessen(url, document.getElementById("anh-blatt"));
    }).catch(function(e) {
      UI.toast(e && e.message ? e.message : "Der Anhang ließ sich nicht holen.");
    });
  }
  function composeValues() {
    var draftEl = document.getElementById("cmp-draft-id");
    return {
      to: (document.getElementById("cmp-to").value || "").trim().toLowerCase(),
      subject: (document.getElementById("cmp-subject").value || "").trim(),
      body: document.getElementById("cmp-body").value || "",
      draft_id: draftEl ? draftEl.value : null
    };
  }
  function cmpFeldFehler(an) {
    var f = document.getElementById("cmp-to");
    if (!f) {
      return;
    }
    if (an) {
      f.setAttribute("aria-invalid", "true");
      f.setAttribute("aria-describedby", "cmp-error");
      f.addEventListener("input", function weg() {
        f.removeAttribute("aria-invalid");
        f.removeEventListener("input", weg);
      });
      try {
        f.focus();
      } catch (e) {}
    } else {
      f.removeAttribute("aria-invalid");
    }
  }
  function cmpSendKnopf() {
    return document.querySelector('#sheet-root [data-action="post-send"]');
  }
  function sendMail() {
    var v = composeValues();
    var errEl = document.getElementById("cmp-error");
    if (!v.to) {
      meldeZeile(errEl, "Bitte einen Empfänger eingeben.");
      cmpFeldFehler(true);
      return;
    }
    cmpFeldFehler(false);
    if (!v.subject && !v.body && !postAnhaenge.length) {
      meldeZeile(errEl, "Betreff, Nachricht oder einen Anhang eingeben.");
      return;
    }
    var wieViele = postAnhaenge.length;
    if (wieViele) {
      v.anhaenge = postAnhaenge;
    }
    var sk = cmpSendKnopf();
    knopfLaeuft(sk, true);
    meldeZeile(errEl, wieViele ? "Sende, die Anhänge brauchen einen Moment ..." : "Sende ...");
    Api.call("mail_send", v).then(function(j) {
      if (wieViele && j.anhaenge !== wieViele) {
        tuerKann = false;
        UI.closeSheet();
        postAnhaenge = [];
        postCache.sent = null;
        postCache.drafts = null;
        if (location.hash.indexOf("post") >= 0) {
          renderPost();
        }
        UI.toast("Die Post ist raus, aber OHNE die Anhänge: der Server kennt sie noch nicht. Schick sie noch einmal, sobald die Tür veröffentlicht ist.");
        return;
      }
      postAnhaenge = [];
      UI.closeSheet();
      UI.toast("Post an " + (j.mail.to_name || j.mail.to_addr) + " gesendet.");
      if (j.mail.to_user) {
        Api.poke(j.mail.to_user, {
          t: "mail"
        });
      }
      postCache.sent = null;
      postCache.drafts = null;
      if (location.hash.indexOf("post") >= 0) {
        renderPost();
      }
    }).catch(function(e) {
      knopfLaeuft(sk && sk.isConnected ? sk : cmpSendKnopf(), false);
      meldeZeile(errEl, e.message);
    });
  }
  function saveDraft() {
    var v = composeValues();
    var errEl = document.getElementById("cmp-error");
    meldeZeile(errEl, "Speichere ...");
    Api.call("draft_save", {
      id: v.draft_id || null,
      to: v.to,
      subject: v.subject,
      body: v.body
    }).then(function() {
      UI.closeSheet();
      UI.toast("Entwurf gespeichert.");
      postCache.drafts = null;
      if (location.hash.indexOf("post") >= 0) {
        postFolder = "drafts";
        renderPost();
      }
    }).catch(function(e) {
      meldeZeile(errEl, e.message);
    });
  }
  function deleteMail(id, folder) {
    Api.call("mail_delete", {
      id: id
    }).then(function() {
      UI.closeSheet();
      UI.toast("Gelöscht.");
      postCache[folder] = null;
      if (location.hash.indexOf("post") >= 0) {
        renderPost();
      }
    }).catch(function(e) {
      UI.toast(e.message);
    });
  }
  function replyFromSheet(id) {
    var list = postCache.inbox || [];
    var m = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        m = list[i];
      }
    }
    if (!m) {
      return;
    }
    var subj = m.subject && m.subject.indexOf("AW:") === 0 ? m.subject : "AW: " + (m.subject || "");
    composeSheet({
      to: m.from_addr,
      subject: subj
    });
  }
  var chatListCache = [];
  function renderChat() {
    var view = requireView();
    if (!Api.loggedIn()) {
      renderOnboarding(true);
      return;
    }
    view.innerHTML = '<div class="chat-shell' + (chatPartner ? " has-partner" : "") + '" id="chat-shell"><aside class="chat-left"><div class="chat-left-head"><span class="chat-left-title" role="heading" aria-level="1">Chats</span><button type="button" class="rund-knopf" data-action="chat-new" title="Neuer Chat" aria-label="Neuer Chat">' + PLUS + '</button></div><div class="chat-list" id="chat-list">' + ladeZeilen(5, "Lade ...") + '</div></aside><section class="chat-right" id="chat-right"></section></div>';
    loadChatList();
    renderRightPane();
    tuerPruefen(function(kann) {
      if (kann === false && location.hash.indexOf("chat") >= 0) {
        renderRightPane();
      }
    });
  }
  function loadChatList() {
    Api.call("chat_list").then(function(j) {
      chatListCache = j.chats || [];
      kontakteMelden("chat", chatListCache.map(function(c) {
        return c && c.user;
      }));
      paintChatList();
    }).catch(function(e) {
      var box = document.getElementById("chat-list");
      if (box) {
        box.innerHTML = ladeFehler("Die Chats ließen sich nicht laden", e, '<button type="button" class="btn-ghost" data-action="chat-neu-laden">Noch einmal</button>');
      }
    });
  }
  var PIN_KEY = "commons.chat.angepinnt.v1";
  function gepinnt() {
    try {
      var a = JSON.parse(localStorage.getItem(PIN_KEY) || "[]");
      return Array.isArray(a) ? a.map(String).slice(0, 50) : [];
    } catch (e) {
      return [];
    }
  }
  function chatPinSetzen(id, an) {
    var l = gepinnt().filter(function(x) {
      return x !== id;
    });
    if (an) {
      l.unshift(id);
    }
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify(l));
    } catch (e) {}
    paintChatList();
  }
  function chatMenue(id, name) {
    var an = gepinnt().indexOf(id) >= 0;
    UI.openSheet('<div class="sheet-title">' + esc(name || "Chat") + '</div><div class="menue-liste"><button type="button" class="menue-zeile" data-action="chat-pin" data-id="' + esc(id) + '" data-an="' + (an ? "0" : "1") + '">' + NADEL + "<span>" + (an ? "Nicht mehr oben anpinnen" : "Oben anpinnen") + '</span></button></div><div class="btn-row"><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function paintChatList() {
    var box = document.getElementById("chat-list");
    if (!box) {
      return;
    }
    if (!chatListCache.length) {
      box.innerHTML = '<div class="empty">Noch keine Chats. Starte einen mit der Adresse eines anderen Kontos.</div>';
      return;
    }
    var pins = gepinnt();
    var reihe = chatListCache.slice().sort(function(a, b) {
      var pa = pins.indexOf(a.user.id), pb = pins.indexOf(b.user.id);
      if (pa >= 0 || pb >= 0) {
        return (pa < 0 ? 999 : pa) - (pb < 0 ? 999 : pb);
      }
      return 0;
    });
    box.innerHTML = reihe.map(function(c) {
      var istPin = pins.indexOf(c.user.id) >= 0;
      var preview = c.last ? (c.last.from_user === Api.profile.id ? "Du: " : "") + (kurzText(c.last) || "") : "";
      var active = chatPartner && chatPartner.id === c.user.id;
      return '<div class="chat-item' + (active ? " active" : "") + (c.unread ? " ungelesen" : "") + (istPin ? " angepinnt" : "") + '" role="button" tabindex="0"' + (active ? ' aria-current="true"' : "") + ' data-action="chat-open" data-id="' + esc(c.user.id) + '" data-name="' + esc(c.user.name) + '" data-handle="' + esc(c.user.handle) + '" data-address="' + esc(c.user.address) + '">' + UI.avatar(c.user.name, "#2dd4bf", c.user) + '<div class="row-main"><div class="row-kopf"><span class="row-title one-line">' + esc(c.user.name) + '</span><span class="row-time">' + esc(c.last ? UI.fmtTime(c.last.created_at) : "") + '</span></div><div class="row-fuss"><span class="row-sub one-line">' + esc(preview) + "</span>" + (istPin ? '<span class="chat-pin-zeichen" title="Oben angepinnt">' + NADEL + "</span>" : "") + (c.unread ? '<span class="badge" role="img" aria-label="' + esc(c.unread) + ' ungelesen">' + c.unread + "</span>" : "") + "</div></div></div>";
    }).join("");
    UI.avatareNachladen();
    if (!box.getAttribute("data-menue")) {
      box.setAttribute("data-menue", "1");
      var druck = null;
      box.addEventListener("contextmenu", function(ev) {
        var it = ev.target.closest ? ev.target.closest(".chat-item[data-id]") : null;
        if (!it) {
          return;
        }
        ev.preventDefault();
        chatMenue(it.getAttribute("data-id"), it.getAttribute("data-name"));
      });
      box.addEventListener("touchstart", function(ev) {
        var it = ev.target.closest ? ev.target.closest(".chat-item[data-id]") : null;
        if (!it) {
          return;
        }
        clearTimeout(druck);
        druck = setTimeout(function() {
          druck = null;
          chatListeLang = Date.now();
          chatMenue(it.getAttribute("data-id"), it.getAttribute("data-name"));
        }, 500);
      }, {
        passive: true
      });
      [ "touchend", "touchmove", "touchcancel" ].forEach(function(n) {
        box.addEventListener(n, function() {
          clearTimeout(druck);
          druck = null;
        }, {
          passive: true
        });
      });
    }
  }
  var chatListeLang = 0;
  function newChatSheet() {
    UI.openSheet('<div class="sheet-title">Neuer Chat</div><label class="fld" for="nc-q">Adresse oder Name des anderen Kontos</label>' + UI.adressEndung('<input type="text" id="nc-q" data-adressfeld autocomplete="off" spellcheck="false" placeholder="' + esc(UI.adressPlatzhalter("name oder name@" + Api.mailDomain)) + '"' + (designNeu() ? ' autofocus aria-describedby="nc-error"' : "") + ">") + UI.adressHilfe("nc-q") + (designNeu() ? '<p class="sub err-text" id="nc-error" role="status"></p>' : "") + '<div class="btn-row" style="margin-top:10px">' + knopfReihe('<button type="button" class="btn" data-action="chat-find">Chat starten</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>" + (designNeu() ? "" : '<p class="sub err-text" id="nc-error" style="margin-top:8px"></p>'));
    var ncq = document.getElementById("nc-q");
    if (ncq) {
      ncq.addEventListener("keydown", function(ev) {
        if (ev.key === "Enter" && !ev.isComposing) {
          ev.preventDefault();
          findAndOpenChat();
        }
      });
    }
  }
  function findAndOpenChat() {
    var feld = document.getElementById("nc-q");
    if (!feld) {
      return;
    }
    var q = (feld.value || "").trim().toLowerCase();
    var errEl = document.getElementById("nc-error");
    if (!q) {
      meldeZeile(errEl, "Bitte eine Adresse eingeben.");
      feld.setAttribute("aria-invalid", "true");
      return;
    }
    feld.removeAttribute("aria-invalid");
    var knopf = document.querySelector('#sheet-root [data-action="chat-find"]');
    if (knopf && knopf.disabled) {
      return;
    }
    knopfLaeuft(knopf, true);
    meldeZeile(errEl, "Suche ...");
    Api.call("find_user", {
      q: q
    }).then(function(j) {
      UI.closeSheet();
      openThread(j.user);
    }).catch(function(e) {
      knopfLaeuft(knopf, false);
      meldeZeile(errEl, e.message);
      if (feld.isConnected) {
        feld.setAttribute("aria-invalid", "true");
      }
    });
  }
  function openThread(user) {
    chatPartner = user;
    antwortAuf = null;
    if (window.UI && UI.zurueckMerken) {
      UI.zurueckMerken("gespraech");
    }
    var shell = document.getElementById("chat-shell");
    if (shell) {
      shell.classList.add("has-partner");
      renderRightPane();
      paintChatList();
    } else {
      location.hash = "#/chat";
      renderChat();
    }
  }
  function renderRightPane() {
    var box = document.getElementById("chat-right");
    if (!box) {
      return;
    }
    document.body.classList.toggle("im-gespraech", !!chatPartner);
    if (!chatPartner) {
      box.innerHTML = '<div class="chat-placeholder"><img src="icons/icon.svg" alt="" class="chat-ph-logo"><p>Wähle links einen Chat<br>oder starte einen neuen.</p></div>';
      return;
    }
    var u = chatPartner;
    box.innerHTML = '<div class="thread-head"><button type="button" class="kopf-knopf kopf-zurueck" data-action="chat-back" title="Chat verlassen" aria-label="Chat verlassen">' + ZURUECK + '<span class="kopf-knopf-text">Chat verlassen</span></button><button type="button" class="thread-who" data-action="chat-profil" aria-label="Profil und gemeinsame Medien">' + UI.avatar(u.name, "#2dd4bf", u) + '<div class="thread-wer-text"><div class="row-title one-line">' + esc(u.name) + '</div><div class="row-sub one-line">' + esc(u.address) + "</div></div></button>" + (geldMoeglich() ? '<button type="button" class="kopf-knopf kopf-geld" data-action="chat-geld" title="Geld senden" aria-label="Geld senden">' + GELD + "</button>" : "") + '<button type="button" class="kopf-knopf kopf-ruf" data-action="call-user" data-id="' + esc(u.id) + '" data-name="' + esc(u.name) + '" data-handle="' + esc(u.handle) + '" data-address="' + esc(u.address) + '" title="Anrufen" aria-label="Anrufen">' + RUF + '</button></div><div class="pin-leiste" id="pin-leiste"></div><div class="thread-box" id="thread-box">' + (designNeu() ? '<div class="n-laedt-blasen" role="status"><span class="n-vorlesen">Lade ...</span><i></i><i></i><i></i><i></i></div>' : '<div class="empty">Lade ...</div>') + '</div><div class="thread-input" id="thread-input"><div class="sticker-lade" id="sticker-lade"></div><div class="antwort-leiste" id="antwort-leiste"></div><input type="file" id="chat-foto-datei" accept="image/*" hidden><div class="eingabe-reihe">' + (tuerKannAnhang() ? '<button type="button" class="anhang-knopf nur-schmal" data-action="chat-mehr" title="Anhängen" aria-label="Foto oder Sticker anhängen">' + KLAMMER + '</button><button type="button" class="anhang-knopf nur-breit" data-action="chat-foto" title="Foto senden" aria-label="Foto senden">' + KLAMMER + "</button>" : "") + '<div class="schreibfeld"><textarea id="chat-input" rows="1" autocomplete="off" aria-label="Nachricht an ' + esc(u.name || "") + '" placeholder="Nachricht ..."></textarea></div>' + (tuerKannAnhang() ? '<button type="button" class="anhang-knopf nur-breit' + (stickerLadeOffen ? " an" : "") + '" data-action="stk-blatt" title="Sticker" aria-label="Sticker senden">' + STICKER + "</button>" : "") + (tuerKannAnhang() ? '<button type="button" class="anhang-knopf knopf-mikro" data-action="ton-start" title="Sprachnachricht aufnehmen" aria-label="Sprachnachricht aufnehmen">' + MIKRO + "</button>" : "") + '<button type="button" class="send-knopf" data-action="chat-send" title="Senden" aria-label="Senden">' + SENDEN + '</button></div><div class="aufnahme-reihe"><span class="aufnahme-punkt" aria-hidden="true"></span><span class="aufnahme-zeit" id="aufnahme-zeit">0:00</span><span class="aufnahme-wort">Sprachnachricht läuft …</span><button type="button" class="anhang-knopf aufnahme-weg" data-action="ton-abbrechen" title="Verwerfen" aria-label="Aufnahme verwerfen">Verwerfen</button><button type="button" class="send-knopf" data-action="ton-fertig" title="Sprachnachricht senden" aria-label="Sprachnachricht senden">' + SENDEN + "</button></div></div>";
    loadThread();
    UI.avatareNachladen();
    var input = document.getElementById("chat-input");
    if (input) {
      input.addEventListener("keydown", function(ev) {
        if (ev.key !== "Enter") {
          return;
        }
        if (ev.shiftKey) {
          return;
        }
        if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
          return;
        }
        ev.preventDefault();
        sendChat();
      });
      input.addEventListener("input", function() {
        feldWachsen(input);
        knopfUmschalten(input);
      });
      feldWachsen(input);
      knopfUmschalten(input);
    }
    var kasten = document.getElementById("thread-box");
    if (kasten) {
      kasten.addEventListener("keydown", function(ev) {
        var row = ev.target;
        if (!row || !row.classList || !row.classList.contains("bubble-row") || !row.hasAttribute("data-mid")) {
          return;
        }
        var k = ev.key;
        if (k === "ArrowUp" || k === "ArrowDown" || k === "Home" || k === "End") {
          var reihen = Array.prototype.slice.call(kasten.querySelectorAll(".bubble-row[data-mid]"));
          var i = reihen.indexOf(row);
          var j = k === "ArrowUp" ? i - 1 : k === "ArrowDown" ? i + 1 : k === "Home" ? 0 : reihen.length - 1;
          if (j < 0 || j >= reihen.length || j === i) {
            return;
          }
          ev.preventDefault();
          row.tabIndex = -1;
          reihen[j].tabIndex = 0;
          try {
            reihen[j].focus();
          } catch (e) {}
          return;
        }
        if (k === "Enter" || k === " ") {
          ev.preventDefault();
          nachrichtMenue(row.getAttribute("data-mid"));
        }
      });
      kasten.addEventListener("contextmenu", function(ev) {
        var row = ev.target.closest ? ev.target.closest(".bubble-row[data-mid]") : null;
        if (!row) {
          return;
        }
        ev.preventDefault();
        nachrichtMenue(row.getAttribute("data-mid"));
      });
      kasten.addEventListener("touchstart", function(ev) {
        var row = ev.target.closest ? ev.target.closest(".bubble-row[data-mid]") : null;
        if (!row) {
          return;
        }
        if (langDruck) {
          clearTimeout(langDruck);
        }
        langDruck = setTimeout(function() {
          langDruck = null;
          nachrichtMenue(row.getAttribute("data-mid"));
        }, 480);
      }, {
        passive: true
      });
      [ "touchend", "touchmove", "touchcancel" ].forEach(function(n) {
        kasten.addEventListener(n, function() {
          if (langDruck) {
            clearTimeout(langDruck);
            langDruck = null;
          }
        }, {
          passive: true
        });
      });
      var wisch = null;
      kasten.addEventListener("touchstart", function(ev) {
        var row = ev.target.closest ? ev.target.closest(".bubble-row[data-mid]") : null;
        if (!row || ev.touches.length !== 1) {
          wisch = null;
          return;
        }
        wisch = {
          row: row,
          x: ev.touches[0].clientX,
          y: ev.touches[0].clientY,
          dx: 0,
          an: false
        };
      }, {
        passive: true
      });
      kasten.addEventListener("touchmove", function(ev) {
        if (!wisch || ev.touches.length !== 1) {
          return;
        }
        var dx = ev.touches[0].clientX - wisch.x, dy = ev.touches[0].clientY - wisch.y;
        if (!wisch.an) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
            wisch = null;
            return;
          }
          if (dx > 12 && dx > Math.abs(dy) * 1.5) {
            wisch.an = true;
            wisch.row.classList.add("wischt");
          } else {
            return;
          }
        }
        wisch.dx = Math.max(0, Math.min(90, dx));
        wisch.row.style.transform = "translateX(" + wisch.dx + "px)";
        wisch.row.classList.toggle("wisch-genug", wisch.dx >= 64);
      }, {
        passive: true
      });
      [ "touchend", "touchcancel" ].forEach(function(n) {
        kasten.addEventListener(n, function() {
          if (!wisch) {
            return;
          }
          var w = wisch;
          wisch = null;
          if (!w.an) {
            return;
          }
          w.row.style.transform = "";
          w.row.classList.remove("wischt", "wisch-genug");
          if (w.dx >= 64 && n === "touchend") {
            if (navigator.vibrate) {
              try {
                navigator.vibrate(12);
              } catch (e) {}
            }
            antwortSetzen(w.row.getAttribute("data-mid"));
          }
        }, {
          passive: true
        });
      });
    }
    var sendKnopf = document.querySelector(".eingabe-reihe .send-knopf");
    if (sendKnopf && input) {
      sendKnopf.addEventListener("mousedown", function(ev) {
        ev.preventDefault();
      });
      sendKnopf.addEventListener("touchend", function(ev) {
        ev.preventDefault();
        sendChat();
        input.focus();
      });
    }
    var datei = document.getElementById("chat-foto-datei");
    if (datei) {
      datei.addEventListener("change", function() {
        var f = datei.files && datei.files[0];
        datei.value = "";
        if (f) {
          fotoSenden(f);
        }
      });
    }
  }
  function knopfUmschalten(el) {
    var reihe = el && el.closest ? el.closest(".eingabe-reihe") : null;
    if (!reihe) {
      return;
    }
    reihe.classList.toggle("hat-text", !!(el.value || "").trim());
    reihe.classList.toggle("ohne-mikro", !reihe.querySelector(".knopf-mikro"));
  }
  function feldWachsen(el) {
    if (!el) {
      return;
    }
    el.style.height = "auto";
    var max = 132;
    el.style.height = Math.min(max, el.scrollHeight) + "px";
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }
  function loadThread() {
    if (!chatPartner) {
      return;
    }
    var forId = chatPartner.id;
    Api.call("chat_thread", {
      user_id: forId
    }).then(function(j) {
      if (!chatPartner || chatPartner.id !== forId) {
        return;
      }
      var uebrig = chatMessages.filter(function(m) {
        return m.wartet || m.fehler;
      }).concat(wartendeAndere);
      var wartende = [];
      wartendeAndere = [];
      uebrig.forEach(function(m) {
        if (String(m.to_user) === String(forId) || String(m.from_user) === String(forId)) {
          wartende.push(m);
        } else {
          wartendeAndere.push(m);
        }
      });
      chatMessages = (j.messages || []).concat(wartende);
      chatSterne = {};
      (j.sterne || []).forEach(function(id) {
        chatSterne[String(id)] = true;
      });
      chatReaktionen = {};
      (j.reaktionen || []).forEach(function(r) {
        var k = String(r.nachricht);
        if (!chatReaktionen[k]) {
          chatReaktionen[k] = [];
        }
        chatReaktionen[k].push({
          wer: String(r.wer),
          zeichen: String(r.zeichen)
        });
      });
      paintThread();
      Api.refreshMe().catch(function() {});
    }).catch(function(e) {
      if (!chatPartner || chatPartner.id !== forId) {
        return;
      }
      var box = document.getElementById("thread-box");
      if (box) {
        box.innerHTML = ladeFehler("Das Gespräch ließ sich nicht laden", e, '<button type="button" class="btn-ghost" data-action="thread-neu-laden">Noch einmal</button>');
      }
    });
  }
  function nurUhr(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) {
      return "";
    }
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function tagName(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) {
      return "";
    }
    var heute = new Date;
    var gestern = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 1);
    if (d.toDateString() === heute.toDateString()) {
      return "Heute";
    }
    if (d.toDateString() === gestern.toDateString()) {
      return "Gestern";
    }
    return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear();
  }
  function paintThread() {
    var box = document.getElementById("thread-box");
    if (!box) {
      return;
    }
    if (!chatMessages.length) {
      paintLetzteId = "";
      box.innerHTML = '<div class="empty">Noch keine Nachrichten. Schreib die erste.</div>';
      return;
    }
    var neuesteId = String(chatMessages[chatMessages.length - 1].id);
    box.classList.toggle("ohne-eintritt", neuesteId === paintLetzteId);
    paintLetzteId = neuesteId;
    var letzterTag = "";
    var letzterVon = "";
    var fokusMid = document.activeElement && box.contains(document.activeElement) && document.activeElement.classList.contains("bubble-row") ? document.activeElement.getAttribute("data-mid") : null;
    var partnerName = chatPartner ? chatPartner.name || "" : "";
    box.innerHTML = chatMessages.map(function(m) {
      var mine = m.from_user === Api.profile.id;
      var tag = tagName(m.created_at);
      var streifen = "";
      if (tag && tag !== letzterTag) {
        streifen = '<div class="tag-streifen"><span>' + esc(tag) + "</span></div>";
        letzterTag = tag;
        letzterVon = "";
      }
      var folge = letzterVon === (mine ? "ich" : "du");
      letzterVon = mine ? "ich" : "du";
      var uhr = '<span class="bubble-time">' + (chatSterne[String(m.id)] ? '<span class="stern-klein" title="Mit Stern">' + STERN + "</span>" : "") + esc(nurUhr(m.created_at)) + haken(m) + "</span>";
      return streifen + '<div class="bubble-row' + (mine ? " mine" : "") + (folge ? " folge" : "") + (m.fehler ? " ging-nicht" : "") + '" data-mid="' + esc(m.id) + '" role="group" tabindex="-1" aria-label="' + esc((mine ? "Du" : partnerName) + ", " + nurUhr(m.created_at)) + '">' + blaseninhalt(m, uhr) + reaktionsLeiste(m) + "</div>";
    }).join("");
    var reihen = box.querySelectorAll(".bubble-row[data-mid]");
    var ziel = null;
    if (fokusMid && window.CSS && CSS.escape) {
      ziel = box.querySelector('.bubble-row[data-mid="' + CSS.escape(fokusMid) + '"]');
    }
    if (!ziel && reihen.length) {
      ziel = reihen[reihen.length - 1];
    }
    if (ziel) {
      ziel.tabIndex = 0;
      if (fokusMid) {
        try {
          ziel.focus({
            preventScroll: true
          });
        } catch (e) {}
      }
    }
    box.scrollTop = box.scrollHeight;
    fotosNachladen();
    pinLeiste();
  }
  function blaseninhalt(m, uhr) {
    if (m.art === "foto") {
      var da = anhangCache[m.id];
      return '<div class="bubble bubble-foto">' + vorspann(m) + '<div class="foto-huelle" role="button" tabindex="0" aria-label="Foto groß ansehen" data-action="foto-gross" data-id="' + esc(m.id) + '"><img alt="Foto" data-foto-id="' + esc(m.id) + '"' + (da ? ' src="' + esc(da) + '"' : "") + ">" + (da ? "" : '<span class="foto-laedt">Lädt …</span>') + "</div>" + (m.body ? '<span class="bubble-text">' + esc(m.body) + "</span>" : "") + uhr + "</div>";
    }
    if (m.art === "geloescht") {
      return '<div class="bubble bubble-geloescht">' + WEG_ZEICHEN + '<span class="bubble-text">Diese Nachricht wurde gelöscht</span>' + uhr + "</div>";
    }
    if (m.art === "sticker") {
      var st = anhangCache[m.id];
      return '<div class="bubble bubble-sticker"><img class="sticker-bild" alt="Sticker" data-foto-id="' + esc(m.id) + '"' + (st ? ' src="' + esc(st) + '"' : "") + ">" + uhr + "</div>";
    }
    if (m.art === "ton") {
      return '<div class="bubble bubble-ton">' + vorspann(m) + '<button type="button" class="ton-knopf" data-action="ton-hoeren" data-id="' + esc(m.id) + '" aria-label="Sprachnachricht abspielen">' + ABSPIELEN + '</button><span class="ton-balken"><span class="ton-fort" data-ton-fort="' + esc(m.id) + '"></span></span><span class="ton-dauer" data-ton-dauer="' + esc(m.id) + '">' + esc(dauerText(m.anhang_dauer)) + "</span>" + uhr + "</div>";
    }
    return '<div class="bubble">' + vorspann(m) + '<span class="bubble-text">' + esc(m.body) + "</span>" + uhr + "</div>";
  }
  function vorspann(m) {
    var o = "";
    if (m.weitergeleitet) {
      o += '<span class="weiter-notiz">' + WEITER + "Weitergeleitet</span>";
    }
    if (m.antwort_auf) {
      var q = nachrichtVon(m.antwort_auf);
      o += '<span class="zitat' + (q ? "" : " fehlt") + '"' + (q ? ' role="button" tabindex="0" data-action="zu-nachricht" data-mid="' + esc(m.antwort_auf) + '"' : "") + ">" + (q ? '<span class="zitat-wer">' + esc(q.from_user === (Api.profile && Api.profile.id) ? "Du" : chatPartner ? chatPartner.name : "") + '</span><span class="zitat-text one-line">' + esc(kurzText(q)) + "</span>" : '<span class="zitat-text">Die Nachricht ist nicht mehr da</span>') + "</span>";
    }
    return o;
  }
  function nachrichtVon(id) {
    for (var i = 0; i < chatMessages.length; i++) {
      if (String(chatMessages[i].id) === String(id)) {
        return chatMessages[i];
      }
    }
    return null;
  }
  function kurzText(m) {
    if (!m) {
      return "";
    }
    if (m.art === "geloescht") {
      return "Gelöschte Nachricht";
    }
    if (m.art === "foto") {
      return m.body ? "Foto: " + m.body : "Foto";
    }
    if (m.art === "ton") {
      return "Sprachnachricht";
    }
    if (m.art === "sticker") {
      return "Sticker";
    }
    return m.body || "";
  }
  function haken(m) {
    if (!m || !Api.profile || m.from_user !== Api.profile.id) {
      return "";
    }
    if (m.fehler) {
      return '<span class="haken ging-nicht" role="img" aria-label="Nicht gesendet" title="Nicht gesendet">!</span>' + (designNeu() ? '<span class="haken-wort" aria-hidden="true">Nicht gesendet</span>' : "");
    }
    if (m.wartet) {
      return '<span class="haken wartet" role="img" aria-label="Wird gesendet" title="Wird gesendet">' + UHR + "</span>";
    }
    if (m.read_at) {
      return '<span class="haken gelesen" role="img" aria-label="Gelesen" title="Gelesen">' + HAKEN2 + "</span>";
    }
    if (m.delivered_at) {
      return '<span class="haken zugestellt" role="img" aria-label="Zugestellt" title="Zugestellt">' + HAKEN2 + "</span>";
    }
    return '<span class="haken gesendet" role="img" aria-label="Gesendet" title="Gesendet">' + HAKEN1 + "</span>";
  }
  function reaktionsLeiste(m) {
    if (!m || m.wartet || m.fehler) {
      return "";
    }
    var liste = chatReaktionen[String(m.id)] || [];
    var meine = null;
    var zaehler = {};
    var reihe = [];
    liste.forEach(function(r) {
      if (!zaehler[r.zeichen]) {
        zaehler[r.zeichen] = 0;
        reihe.push(r.zeichen);
      }
      zaehler[r.zeichen]++;
      if (Api.profile && r.wer === Api.profile.id) {
        meine = r.zeichen;
      }
    });
    var chips = reihe.map(function(z) {
      return '<button type="button" class="reakt' + (meine === z ? " meine" : "") + '" aria-pressed="' + (meine === z ? "true" : "false") + '" aria-label="Reaktion ' + esc(z) + ", " + zaehler[z] + '" data-action="reakt-setzen" data-id="' + esc(m.id) + '" data-z="' + esc(z) + '">' + esc(z) + (zaehler[z] > 1 ? '<span class="reakt-zahl">' + zaehler[z] + "</span>" : "") + "</button>";
    }).join("");
    if (!chips) {
      return "";
    }
    return '<div class="reakt-reihe">' + chips + "</div>";
  }
  function menueZeile(tat, zeichen, text, id, klasse) {
    return '<button type="button" class="menue-zeile' + (klasse ? " " + klasse : "") + '" data-action="' + tat + '" data-mid="' + esc(id) + '">' + zeichen + "<span>" + esc(text) + "</span></button>";
  }
  function nachrichtMenue(id) {
    var m = nachrichtVon(id);
    if (!m || m.wartet || m.fehler) {
      return;
    }
    var hatStern = !!chatSterne[String(id)];
    var angepinnt = !!m.angepinnt_at;
    var weg = m.art === "geloescht";
    var knoepfe = REAKTIONEN.map(function(z) {
      return '<button type="button" class="reakt-gross" data-action="reakt-setzen" data-id="' + esc(id) + '" data-z="' + esc(z) + '">' + esc(z) + "</button>";
    }).join("");
    UI.openSheet('<div class="sheet-title">Nachricht</div><div class="menue-vorschau one-line">' + esc(weg ? "Diese Nachricht wurde gelöscht" : kurzText(m) || "(ohne Text)") + "</div>" + (weg ? "" : '<div class="reakt-wahl">' + knoepfe + "</div>") + '<div class="menue-liste">' + (weg ? "" : menueZeile("msg-antworten", ANTWORT, "Antworten", id) + menueZeile("msg-weiterleiten", WEITER, "Weiterleiten", id) + menueZeile("msg-anpinnen", NADEL, angepinnt ? "Nicht mehr anpinnen" : "Anpinnen", id) + menueZeile("msg-stern", STERN, hatStern ? "Stern wegnehmen" : "Mit Stern markieren", id) + (m.art === "text" && m.body ? menueZeile("msg-kopieren", KOPIE, "Text kopieren", id) : "")) + menueZeile("msg-loeschen", PAPIERKORB, "Löschen", id, "gefahr") + '</div><p class="sub wl-msg" id="menue-msg"></p><div class="btn-row"><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function loeschenBlatt(id) {
    var m = nachrichtVon(id);
    if (!m) {
      return;
    }
    var meine = Api.profile && m.from_user === Api.profile.id;
    var schonWeg = m.art === "geloescht";
    UI.openSheet('<div class="sheet-title">Löschen</div><div class="menue-vorschau one-line">' + esc(schonWeg ? "Diese Nachricht wurde gelöscht" : kurzText(m) || "(ohne Text)") + '</div><div class="menue-liste"><button type="button" class="menue-zeile" data-action="msg-weg-mir" data-mid="' + esc(id) + '">' + PAPIERKORB + "<span><b>Bei mir löschen</b><small>Verschwindet nur bei dir. " + (meine ? "Der andere sieht sie weiter." : "Der Absender sieht sie weiter.") + "</small></span></button>" + (meine && !schonWeg ? '<button type="button" class="menue-zeile gefahr" data-action="msg-weg-alle" data-mid="' + esc(id) + '">' + WEG_ZEICHEN + "<span><b>Für alle löschen</b><small>Der Inhalt wird wirklich entfernt, auch beim anderen. Stehen bleibt nur der Hinweis, dass hier etwas war.</small></span></button>" : "") + '</div><p class="sub wl-msg" id="menue-msg"></p><div class="btn-row"><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function nachrichtLoeschen(id, fuerAlle) {
    Api.call("chat_loeschen", {
      message_id: id,
      fuer_alle: !!fuerAlle
    }).then(function() {
      var m = nachrichtVon(id);
      if (fuerAlle && m) {
        m.art = "geloescht";
        m.body = "";
        m.angepinnt_at = null;
        m.angepinnt_von = null;
        delete chatReaktionen[String(id)];
        delete anhangCache[id];
      } else {
        chatMessages = chatMessages.filter(function(x) {
          return String(x.id) !== String(id);
        });
      }
      UI.closeSheet();
      paintThread();
      pinLeiste();
      loadChatList();
      UI.toast(fuerAlle ? "Für alle gelöscht." : "Bei dir gelöscht.");
    }).catch(function(e) {
      blattMeldung("menue-msg", tuerText(e), false);
    });
  }
  function antwortSetzen(id) {
    antwortAuf = id;
    UI.closeSheet();
    antwortLeiste();
    var f = document.getElementById("chat-input");
    if (f) {
      f.focus();
    }
  }
  function antwortLeiste() {
    var box = document.getElementById("antwort-leiste");
    if (!box) {
      return;
    }
    var m = antwortAuf ? nachrichtVon(antwortAuf) : null;
    if (!m) {
      antwortAuf = null;
      box.innerHTML = "";
      box.classList.remove("an");
      return;
    }
    box.classList.add("an");
    box.innerHTML = '<div class="antwort-inhalt"><span class="zitat-wer">' + esc(m.from_user === (Api.profile && Api.profile.id) ? "Du" : chatPartner ? chatPartner.name : "") + '</span><span class="zitat-text one-line">' + esc(kurzText(m)) + '</span></div><button type="button" class="antwort-weg" data-action="antwort-weg" aria-label="Antwort verwerfen">' + KREUZ_KLEIN + "</button>";
  }
  function weiterBlatt(id) {
    var m = nachrichtVon(id);
    if (!m) {
      return;
    }
    var andere = (chatListCache || []).filter(function(c) {
      return !chatPartner || c.user.id !== chatPartner.id;
    });
    UI.openSheet('<div class="sheet-title">Weiterleiten</div><div class="menue-vorschau one-line">' + esc(kurzText(m) || "(ohne Text)") + "</div>" + (andere.length ? '<div class="menue-liste">' + andere.map(function(c) {
      return '<button type="button" class="menue-zeile" data-action="weiter-an" data-mid="' + esc(id) + '" data-zu="' + esc(c.user.id) + '" data-name="' + esc(c.user.name) + '">' + UI.avatar(c.user.name, "#2dd4bf", c.user) + "<span>" + esc(c.user.name) + "</span></button>";
    }).join("") + "</div>" : '<p class="sub">Du hast noch keinen anderen Chat, in den du das schicken könntest.</p>') + '<p class="sub wl-msg" id="menue-msg"></p><div class="btn-row"><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function weiterleiten(id, zuId, zuName) {
    var m = nachrichtVon(id);
    if (!m) {
      return;
    }
    blattMeldung("menue-msg", "Wird geschickt …", true);
    function fertig() {
      UI.closeSheet();
      UI.toast("An " + zuName + " weitergeleitet.");
      loadChatList();
      Api.poke(zuId, {
        t: "chat"
      });
    }
    function schiefgegangen(e) {
      blattMeldung("menue-msg", e && e.message ? e.message : "Das Weiterleiten ging nicht.", false);
    }
    if (m.art === "text") {
      Api.call("chat_send", {
        to_user: zuId,
        body: m.body,
        weitergeleitet: true
      }).then(fertig).catch(schiefgegangen);
      return;
    }
    anhangHolen(id).then(function(url) {
      var typ = url.slice(5, url.indexOf(";"));
      var b64 = url.slice(url.indexOf(",") + 1);
      return Api.call("chat_send", {
        to_user: zuId,
        body: "",
        art: m.art,
        anhang: b64,
        anhang_typ: typ,
        anhang_dauer: m.anhang_dauer || null,
        weitergeleitet: true
      });
    }).then(fertig).catch(schiefgegangen);
  }
  function anpinnen(id) {
    var m = nachrichtVon(id);
    if (!m) {
      return;
    }
    var an = !m.angepinnt_at;
    Api.call("chat_anpinnen", {
      message_id: id,
      an: an
    }).then(function(j) {
      chatMessages.forEach(function(x) {
        if (String(x.id) !== String(id)) {
          x.angepinnt_at = null;
          x.angepinnt_von = null;
        }
      });
      m.angepinnt_at = j.angepinnt ? j.angepinnt_at || (new Date).toISOString() : null;
      m.angepinnt_von = j.angepinnt ? j.angepinnt_von : null;
      UI.closeSheet();
      paintThread();
      pinLeiste();
      if (chatPartner) {
        Api.poke(chatPartner.id, {
          t: "chat"
        });
      }
    }).catch(function(e) {
      blattMeldung("menue-msg", tuerText(e), false);
    });
  }
  function sternSetzen(id) {
    var an = !chatSterne[String(id)];
    Api.call("chat_stern", {
      message_id: id,
      an: an
    }).then(function() {
      if (an) {
        chatSterne[String(id)] = true;
      } else {
        delete chatSterne[String(id)];
      }
      UI.closeSheet();
      paintThread();
    }).catch(function(e) {
      blattMeldung("menue-msg", tuerText(e), false);
    });
  }
  function tuerText(e) {
    var t = e && e.message ? e.message : "Das ging nicht.";
    if (t.indexOf("Unbekannte Aktion") >= 0) {
      return "Der Server kennt das noch nicht. Dafür muss die Tür neu veröffentlicht werden.";
    }
    return t;
  }
  function pinLeiste() {
    var box = document.getElementById("pin-leiste");
    if (!box) {
      return;
    }
    var m = null;
    for (var i = 0; i < chatMessages.length; i++) {
      if (chatMessages[i].angepinnt_at) {
        m = chatMessages[i];
      }
    }
    if (!m) {
      box.innerHTML = "";
      box.classList.remove("an");
      return;
    }
    box.classList.add("an");
    box.innerHTML = '<span class="pin-zeichen">' + NADEL + '</span><span class="pin-text one-line" role="button" tabindex="0" data-action="zu-nachricht" data-mid="' + esc(m.id) + '">' + esc(kurzText(m) || "(ohne Text)") + '</span><button type="button" class="pin-weg" data-action="msg-anpinnen" data-mid="' + esc(m.id) + '" aria-label="Nicht mehr anpinnen">' + KREUZ_KLEIN + "</button>";
  }
  function zuNachricht(id) {
    var el = document.querySelector('.bubble-row[data-mid="' + id + '"]');
    if (!el) {
      UI.toast("Diese Nachricht liegt weiter zurück als das Geladene.");
      return;
    }
    el.scrollIntoView({
      block: "center",
      behavior: "smooth"
    });
    el.classList.add("leuchtet");
    setTimeout(function() {
      el.classList.remove("leuchtet");
    }, 1400);
  }
  function reaktionsBlatt(id) {
    var knoepfe = REAKTIONEN.map(function(z) {
      return '<button type="button" class="reakt-gross" data-action="reakt-setzen" data-id="' + esc(id) + '" data-z="' + esc(z) + '">' + esc(z) + "</button>";
    }).join("");
    UI.openSheet('<div class="sheet-title">Reagieren</div><div class="reakt-wahl">' + knoepfe + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="reakt-setzen" data-id="' + esc(id) + '" data-z="">Reaktion wegnehmen</button><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function reaktionSetzen(id, zeichen) {
    if (!Api.profile) {
      return;
    }
    var liste = chatReaktionen[String(id)] || [];
    var meine = null;
    liste.forEach(function(r) {
      if (r.wer === Api.profile.id) {
        meine = r.zeichen;
      }
    });
    var neu = zeichen && meine === zeichen ? "" : zeichen;
    var vorher = liste.slice();
    var ohneMich = liste.filter(function(r) {
      return r.wer !== Api.profile.id;
    });
    chatReaktionen[String(id)] = neu ? ohneMich.concat([ {
      wer: Api.profile.id,
      zeichen: neu
    } ]) : ohneMich;
    UI.closeSheet();
    paintThread();
    Api.call("chat_reaktion", {
      message_id: id,
      zeichen: neu
    }).then(function() {
      if (chatPartner) {
        Api.poke(chatPartner.id, {
          t: "chat"
        });
      }
    }).catch(function(e) {
      chatReaktionen[String(id)] = vorher;
      paintThread();
      var t = e && e.message ? e.message : "Die Reaktion ging nicht.";
      if (t.indexOf("Unbekannte Aktion") >= 0) {
        tuerKann = false;
        t = "Der Server kennt Reaktionen noch nicht. Dafür muss die Tür neu veröffentlicht werden.";
      }
      UI.toast(t);
    });
  }
  function dauerText(sek) {
    var s = Math.max(0, Math.round(Number(sek) || 0));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function anhangHolen(id) {
    if (anhangCache[id]) {
      return Promise.resolve(anhangCache[id]);
    }
    if (anhangLaeuft[id]) {
      return anhangLaeuft[id];
    }
    anhangLaeuft[id] = Api.call("chat_anhang", {
      message_id: id
    }).then(function(j) {
      var url = fremdeDaten(j.anhang_typ, j.anhang, false);
      if (!url) {
        throw new Error("Der Anhang ist nicht lesbar.");
      }
      anhangCache[id] = url;
      delete anhangLaeuft[id];
      return url;
    }).catch(function(e) {
      delete anhangLaeuft[id];
      throw e;
    });
    return anhangLaeuft[id];
  }
  function fotosNachladen() {
    var box = document.getElementById("thread-box");
    var offen = Array.prototype.slice.call(document.querySelectorAll("img[data-foto-id]:not([src])"));
    if (!offen.length) {
      return;
    }
    var i = 0;
    function weiter() {
      if (i >= offen.length) {
        return;
      }
      var el = offen[i++];
      var id = el.getAttribute("data-foto-id");
      var huelle = el.parentNode;
      anhangHolen(id).then(function(url) {
        if (!el.parentNode) {
          return;
        }
        var unten = box ? box.scrollHeight - box.scrollTop - box.clientHeight < 60 : false;
        el.src = url;
        var h = huelle ? huelle.querySelector(".foto-laedt") : null;
        if (h && h.parentNode) {
          h.parentNode.removeChild(h);
        }
        if (unten && box) {
          el.addEventListener("load", function() {
            box.scrollTop = box.scrollHeight;
          });
        }
      }).catch(function(e) {
        var h = huelle ? huelle.querySelector(".foto-laedt") : null;
        if (h) {
          h.textContent = e && e.message ? e.message : "Foto nicht ladbar.";
        }
      }).then(weiter, weiter);
    }
    weiter();
  }
  function bildLaden(datei) {
    return new Promise(function(ok, nein) {
      function ueberImage() {
        var leser = new FileReader;
        leser.onerror = function() {
          nein(new Error("Die Datei konnte nicht gelesen werden."));
        };
        leser.onload = function() {
          var bild = new Image;
          bild.onload = function() {
            ok(bild);
          };
          bild.onerror = function() {
            nein(new Error("Das ist kein Bild, das der Browser öffnen kann."));
          };
          bild.src = leser.result;
        };
        leser.readAsDataURL(datei);
      }
      if (window.createImageBitmap) {
        var versprechen;
        try {
          versprechen = createImageBitmap(datei, {
            imageOrientation: "from-image"
          });
        } catch (e) {
          ueberImage();
          return;
        }
        versprechen.then(ok, function() {
          ueberImage();
        });
        return;
      }
      ueberImage();
    });
  }
  function fotoVerkleinern(datei) {
    return bildLaden(datei).then(function(bild) {
      var breit = bild.naturalWidth || bild.width;
      var hoch = bild.naturalHeight || bild.height;
      if (!breit || !hoch) {
        throw new Error("Das Bild hat keine lesbare Größe.");
      }
      var maxKante = 1600;
      var f = Math.min(1, maxKante / Math.max(breit, hoch));
      var nb = Math.max(1, Math.round(breit * f));
      var nh = Math.max(1, Math.round(hoch * f));
      var c = document.createElement("canvas");
      c.width = nb;
      c.height = nh;
      c.getContext("2d").drawImage(bild, 0, 0, nb, nh);
      if (bild.close) {
        bild.close();
      }
      var guete = .72;
      for (var versuch = 0; versuch < 6; versuch++) {
        var url = c.toDataURL("image/jpeg", guete);
        var b64 = url.slice(url.indexOf(",") + 1);
        if (b64.length <= GRENZE_B64) {
          return {
            b64: b64,
            typ: "image/jpeg"
          };
        }
        guete -= .12;
        if (guete < .25) {
          break;
        }
      }
      throw new Error("Dieses Foto bleibt auch verkleinert zu groß.");
    });
  }
  var PROFILBILD_GRENZE = 6e4;
  function profilbildMachen(datei) {
    return bildLaden(datei).then(function(bild) {
      var b = bild.naturalWidth || bild.width;
      var h = bild.naturalHeight || bild.height;
      if (!b || !h) {
        throw new Error("Das Bild hat keine lesbare Größe.");
      }
      var kante = Math.min(b, h);
      var sx = Math.round((b - kante) / 2);
      var sy = Math.round((h - kante) / 2);
      function zeichnen(ziel) {
        var c2 = document.createElement("canvas");
        c2.width = ziel;
        c2.height = ziel;
        c2.getContext("2d").drawImage(bild, sx, sy, kante, kante, 0, 0, ziel, ziel);
        return c2;
      }
      function inhalt(url2) {
        return url2.slice(url2.indexOf(",") + 1);
      }
      try {
        var c = zeichnen(128);
        var url = c.toDataURL("image/webp", .86);
        if (url.indexOf("data:image/webp") === 0) {
          var guete = [ .86, .7, .5 ];
          for (var i = 0; i < guete.length; i++) {
            var w = inhalt(i ? c.toDataURL("image/webp", guete[i]) : url);
            if (w.length <= PROFILBILD_GRENZE) {
              return {
                b64: w,
                typ: "image/webp"
              };
            }
          }
        }
        var kanten = [ 128, 112, 96, 80, 64 ];
        for (var k = 0; k < kanten.length; k++) {
          var p = inhalt(zeichnen(kanten[k]).toDataURL("image/png"));
          if (p.length <= PROFILBILD_GRENZE) {
            return {
              b64: p,
              typ: "image/png"
            };
          }
        }
        throw new Error("Dieses Bild ließ sich nicht klein genug machen. Bitte ein anderes wählen.");
      } finally {
        if (bild.close) {
          bild.close();
        }
      }
    });
  }
  function pbildMeldung(text, neg) {
    var m = document.getElementById("pbild-msg");
    if (!m) {
      return;
    }
    meldeZeile(m, text);
    m.classList.toggle("neg", !!neg);
  }
  function profilbildSetzen(datei) {
    pbildMeldung("Wird vorbereitet …", false);
    profilbildMachen(datei).then(function(x) {
      return Api.call("profil_bild_setzen", {
        bild: x.b64,
        typ: x.typ
      });
    }).then(function() {
      if (Api.profile) {
        UI.avatarVergessen(Api.profile.id);
      }
      return Api.refreshMe();
    }).then(function() {
      renderProfilIfOpen();
      pbildMeldung("Profilbild gesetzt.", false);
    }).catch(function(e) {
      pbildMeldung(tuerText(e), true);
    });
  }
  function profilbildWeg() {
    Api.call("profil_bild_setzen", {
      bild: ""
    }).then(function() {
      if (Api.profile) {
        UI.avatarVergessen(Api.profile.id);
      }
      return Api.refreshMe();
    }).then(function() {
      renderProfilIfOpen();
      pbildMeldung("Profilbild entfernt.", false);
    }).catch(function(e) {
      pbildMeldung(tuerText(e), true);
    });
  }
  function stickerVerkleinern(datei) {
    var typ = String(datei.type || "").split(";")[0].toLowerCase();
    if (typ === "image/gif") {
      return blobZuB64(datei).then(function(b64) {
        if (b64.length > STICKER_B64) {
          throw new Error("Dieses bewegte Bild ist zu groß. Bewegte Sticker werden nicht verkleinert, weil dabei die Bewegung verlorenginge. Höchstens rund 300 Kilobyte.");
        }
        return {
          b64: b64,
          typ: "image/gif"
        };
      });
    }
    return bildLaden(datei).then(function(bild) {
      var breit = bild.naturalWidth || bild.width;
      var hoch = bild.naturalHeight || bild.height;
      if (!breit || !hoch) {
        throw new Error("Das Bild hat keine lesbare Größe.");
      }
      var maxKante = 512;
      var f = Math.min(1, maxKante / Math.max(breit, hoch));
      var nb = Math.max(1, Math.round(breit * f));
      var nh = Math.max(1, Math.round(hoch * f));
      var c = document.createElement("canvas");
      c.width = nb;
      c.height = nh;
      c.getContext("2d").drawImage(bild, 0, 0, nb, nh);
      if (bild.close) {
        bild.close();
      }
      var url = c.toDataURL("image/webp", .9);
      var istWebp = url.indexOf("data:image/webp") === 0;
      if (!istWebp) {
        url = c.toDataURL("image/png");
      }
      var b64 = url.slice(url.indexOf(",") + 1);
      if (b64.length > STICKER_B64 && istWebp) {
        url = c.toDataURL("image/webp", .7);
        b64 = url.slice(url.indexOf(",") + 1);
      }
      if (b64.length > STICKER_B64) {
        throw new Error("Dieser Sticker bleibt auch verkleinert zu groß.");
      }
      return {
        b64: b64,
        typ: istWebp ? "image/webp" : "image/png"
      };
    });
  }
  function stickerLadeSchalten() {
    stickerLadeOffen = !stickerLadeOffen;
    stickerWegModus = false;
    stickerLadeZeichnen();
    if (!stickerLadeOffen) {
      return;
    }
    if (stickerListe === null) {
      stickerLadenUndZeigen();
    } else {
      stickerZeichnen();
      stickerBilderNachladen();
    }
  }
  function stickerLadeZu() {
    if (!stickerLadeOffen) {
      return;
    }
    stickerLadeOffen = false;
    stickerWegModus = false;
    stickerLadeZeichnen();
  }
  function stickerLadeZeichnen() {
    var box = document.getElementById("sticker-lade");
    if (!box) {
      return;
    }
    if (!stickerLadeOffen) {
      box.innerHTML = "";
      box.classList.remove("an");
      return;
    }
    box.classList.add("an");
    box.innerHTML = '<div class="stk-kopf"><span class="stk-titel">Deine Sticker</span><button type="button" class="stk-kopf-knopf" data-action="stk-waehlen">Foto oder Bild</button><button type="button" class="stk-kopf-knopf" data-action="stk-weg-modus" id="stk-weg-knopf">Aufräumen</button><button type="button" class="stk-kopf-knopf stk-zu" data-action="stk-lade-zu" aria-label="Sticker schließen">' + KREUZ_KLEIN + '</button></div><input type="file" id="stk-datei" accept="image/*" multiple hidden><div class="stk-gitter" id="stk-gitter"><div class="empty">Lade …</div></div><p class="sub wl-msg stk-msg" id="stk-msg"></p>';
    var df = document.getElementById("stk-datei");
    if (df) {
      df.addEventListener("change", function() {
        var fs = df.files;
        df.value = "";
        stickerHochladen(fs);
      });
    }
  }
  function stickerLadenUndZeigen() {
    Api.call("sticker_liste").then(function(j) {
      stickerListe = j.sticker || [];
      stickerZeichnen();
      stickerBilderNachladen();
    }).catch(function(e) {
      var g = document.getElementById("stk-gitter");
      if (!g) {
        return;
      }
      var t = e && e.message ? e.message : "Der Vorrat ließ sich nicht holen.";
      if (t.indexOf("Unbekannte Aktion") >= 0) {
        t = "Der Server kennt Sticker noch nicht. Dafür muss die Tür neu veröffentlicht werden.";
      }
      g.innerHTML = '<div class="empty">' + esc(t) + "</div>";
    });
  }
  function stickerZeichnen() {
    var g = document.getElementById("stk-gitter");
    if (!g) {
      return;
    }
    if (!stickerListe || !stickerListe.length) {
      g.innerHTML = '<div class="empty">Noch keine Sticker. Tippe auf <b>Foto oder Bild</b>: jedes Bild wird zu einem Sticker, auch ein gewöhnliches Foto. Danach steht es hier und du kannst es immer wieder schicken.</div>';
      return;
    }
    g.innerHTML = stickerListe.map(function(st) {
      var da = stickerCache[st.id];
      return '<button type="button" class="stk-feld' + (stickerWegModus ? " raeumt" : "") + '" data-action="' + (stickerWegModus ? "stk-weg" : "stk-senden") + '" data-id="' + esc(st.id) + '" title="' + esc(st.name || "Sticker") + '"><img alt="' + esc(st.name || "Sticker") + '" data-stk-id="' + esc(st.id) + '"' + (da ? ' src="' + esc(da) + '"' : "") + ">" + (stickerWegModus ? '<span class="stk-kreuz">&times;</span>' : "") + "</button>";
    }).join("");
  }
  function stickerBilderNachladen() {
    var offen = Array.prototype.slice.call(document.querySelectorAll("img[data-stk-id]:not([src])"));
    if (!offen.length) {
      return;
    }
    var i = 0;
    function weiter() {
      if (i >= offen.length) {
        return;
      }
      var el = offen[i++];
      var id = el.getAttribute("data-stk-id");
      if (stickerCache[id]) {
        el.src = stickerCache[id];
        weiter();
        return;
      }
      Api.call("sticker_holen", {
        id: id
      }).then(function(j) {
        var url = fremdeDaten(j.typ || "image/png", j.daten, true);
        if (!url) {
          return;
        }
        stickerCache[id] = url;
        if (el.parentNode) {
          el.src = url;
        }
      }).catch(function() {}).then(weiter, weiter);
    }
    weiter();
  }
  function stickerHochladen(dateien) {
    var liste = Array.prototype.slice.call(dateien || []);
    if (!liste.length) {
      return;
    }
    blattMeldung("stk-msg", liste.length === 1 ? "Wird vorbereitet …" : "Werden vorbereitet …", true);
    var kette = Promise.resolve();
    var dazu = 0;
    liste.forEach(function(d) {
      kette = kette.then(function() {
        return stickerVerkleinern(d).then(function(x) {
          return Api.call("sticker_hoch", {
            name: (d.name || "Sticker").slice(0, 80),
            typ: x.typ,
            daten: x.b64
          }).then(function(j) {
            if (j.sticker) {
              stickerCache[j.sticker.id] = "data:" + sichererTyp(x.typ) + ";base64," + x.b64;
              stickerListe = [ j.sticker ].concat(stickerListe || []);
              dazu++;
              stickerZeichnen();
            }
          });
        });
      });
    });
    kette.then(function() {
      blattMeldung("stk-msg", dazu === 1 ? "Ein Sticker ist dazugekommen." : dazu + " Sticker sind dazugekommen.", true);
    }).catch(function(e) {
      var t = e && e.message ? e.message : "Der Sticker ging nicht.";
      if (t.indexOf("Unbekannte Aktion") >= 0) {
        t = "Der Server kennt Sticker noch nicht. Dafür muss die Tür neu veröffentlicht werden.";
      }
      stickerZeichnen();
      blattMeldung("stk-msg", t, false);
    });
  }
  function stickerWeg(id) {
    Api.call("sticker_weg", {
      id: id
    }).then(function() {
      stickerListe = (stickerListe || []).filter(function(x) {
        return x.id !== id;
      });
      delete stickerCache[id];
      stickerZeichnen();
      blattMeldung("stk-msg", "Aus deinem Vorrat genommen. Schon verschickte Sticker bleiben in den Gesprächen stehen.", true);
    }).catch(function(e) {
      blattMeldung("stk-msg", e && e.message ? e.message : "Ging nicht.", false);
    });
  }
  function stickerSenden(id) {
    if (!chatPartner) {
      return;
    }
    var url = stickerCache[id];
    if (!url) {
      blattMeldung("stk-msg", "Das Bild ist noch nicht geladen. Einen Moment.", false);
      return;
    }
    var typ = url.slice(5, url.indexOf(";"));
    var b64 = url.slice(url.indexOf(",") + 1);
    var feld = document.querySelector('.stk-feld[data-id="' + id + '"]');
    if (feld) {
      feld.classList.add("geschickt");
      setTimeout(function() {
        feld.classList.remove("geschickt");
      }, 700);
    }
    anhangSenden("sticker", b64, typ, null);
  }
  function blattMeldung(id, text, gut) {
    var el = document.getElementById(id);
    if (!el) {
      return;
    }
    el.textContent = text;
    el.classList.toggle("neg", !gut);
  }
  function fotoSenden(datei) {
    if (!chatPartner) {
      return;
    }
    UI.toast("Foto wird vorbereitet …");
    fotoVerkleinern(datei).then(function(x) {
      return anhangSenden("foto", x.b64, x.typ, null);
    }).catch(function(e) {
      UI.toast(e && e.message ? e.message : "Das Foto ging nicht.");
    });
  }
  function blobZuB64(blob) {
    return new Promise(function(ok, nein) {
      var leser = new FileReader;
      leser.onerror = function() {
        nein(new Error("Die Aufnahme konnte nicht gelesen werden."));
      };
      leser.onload = function() {
        var t = String(leser.result);
        ok(t.slice(t.indexOf(",") + 1));
      };
      leser.readAsDataURL(blob);
    });
  }
  function anhangSenden(art, b64, typ, dauer) {
    if (!chatPartner) {
      return Promise.resolve();
    }
    var partner = chatPartner;
    var text = "";
    var feld = document.getElementById("chat-input");
    if (art === "foto" && feld) {
      text = (feld.value || "").trim();
      feld.value = "";
    }
    var bezug = antwortAuf;
    antwortAuf = null;
    antwortLeiste();
    return Api.call("chat_send", {
      to_user: partner.id,
      body: "",
      art: art,
      anhang: b64,
      anhang_typ: typ,
      anhang_dauer: dauer,
      antwort_auf: bezug
    }).then(function(j) {
      var m = j.message;
      if (!m || m.art !== art) {
        throw new Error("Der Server hat den Anhang nicht angenommen. Dort läuft wahrscheinlich noch der alte Stand.");
      }
      anhangCache[m.id] = "data:" + sichererTyp(typ) + ";base64," + b64;
      if (chatPartner && chatPartner.id === partner.id) {
        chatMessages.push(m);
        paintThread();
      }
      if (!text) {
        return null;
      }
      return Api.call("chat_send", {
        to_user: partner.id,
        body: text
      }).then(function(k) {
        if (chatPartner && chatPartner.id === partner.id && k && k.message) {
          chatMessages.push(k.message);
          paintThread();
        }
      });
    }).then(function() {
      loadChatList();
      Api.poke(partner.id, {
        t: "chat"
      });
    }).catch(function(e) {
      var meldung = e && e.message ? e.message : "Das ging nicht.";
      if (meldung.indexOf("Leere Nachricht") >= 0) {
        meldung = "Der Server kennt Anhänge noch nicht. Dafür muss die Tür neu veröffentlicht werden; bis dahin geht im Chat nur Text.";
      }
      UI.toast(meldung);
      if (text && feld && !(feld.value || "").trim()) {
        feld.value = text;
      }
    });
  }
  function aufnahmeLeiste(an) {
    var kasten = document.getElementById("thread-input");
    if (kasten) {
      kasten.classList.toggle("nimmt-auf", !!an);
    }
    var pknopf = document.getElementById("post-ton-knopf");
    if (pknopf) {
      pknopf.classList.toggle("nimmt-auf", !!an);
      if (!an) {
        pknopf.textContent = "Sprachnachricht aufnehmen";
      }
    }
  }
  function aufnahmeUhr() {
    if (!aufnahme) {
      return;
    }
    var s = Math.floor((Date.now() - aufnahme.start) / 1e3);
    var feld = document.getElementById("aufnahme-zeit");
    if (feld) {
      feld.textContent = dauerText(s);
    }
    var pknopf = document.getElementById("post-ton-knopf");
    if (pknopf) {
      pknopf.textContent = "Aufnahme läuft · " + dauerText(s) + " · Stopp";
    }
    if (s >= TON_MAX) {
      UI.toast("Fünf Minuten sind das Höchste. Die Aufnahme wurde beendet und wird gesendet.");
      tonFertig();
    }
  }
  function tonStart(ziel) {
    if (aufnahme) {
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      UI.toast("Dieser Browser kann keine Sprachnachrichten aufnehmen.");
      return;
    }
    if (window.Rtc) {
      Rtc.mikrofonAuf();
    }
    navigator.mediaDevices.getUserMedia({
      audio: true
    }).then(function(strom) {
      var typ = "";
      var kandidaten = [ "audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus" ];
      for (var i = 0; i < kandidaten.length; i++) {
        if (window.MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(kandidaten[i])) {
          typ = kandidaten[i];
          break;
        }
      }
      var einst = {
        audioBitsPerSecond: TON_RATE
      };
      if (typ) {
        einst.mimeType = typ;
      }
      var rec;
      try {
        rec = new MediaRecorder(strom, einst);
      } catch (e) {
        rec = typ ? new MediaRecorder(strom, {
          mimeType: typ
        }) : new MediaRecorder(strom);
      }
      var stuecke = [];
      rec.ondataavailable = function(ev) {
        if (ev.data && ev.data.size) {
          stuecke.push(ev.data);
        }
      };
      rec.onstop = function() {
        var lauf = aufnahme;
        aufnahme = null;
        if (lauf && lauf.timer) {
          clearInterval(lauf.timer);
        }
        strom.getTracks().forEach(function(t) {
          t.stop();
        });
        if (window.Rtc) {
          Rtc.mikrofonZu();
        }
        aufnahmeLeiste(false);
        if (!lauf || lauf.verworfen) {
          return;
        }
        var sek = Math.round((Date.now() - lauf.start) / 1e3);
        if (sek < 1 || !stuecke.length) {
          UI.toast("Zu kurz. Halte den Knopf, bis du fertig gesprochen hast.");
          return;
        }
        var blob = new Blob(stuecke, {
          type: stuecke[0].type || typ || "audio/webm"
        });
        blobZuB64(blob).then(function(b64) {
          if (b64.length > GRENZE_B64) {
            throw new Error("Diese Aufnahme ist " + dauerText(sek) + " lang und damit zu groß (" + Math.round(b64.length / 1e4) / 100 + " MB, erlaubt ist 1 MB). Dieser Browser hat die eingestellte Tonqualität nicht übernommen. Nimm sie kürzer auf.");
          }
          if (lauf.ziel === "post") {
            postAnhaengeDazu([ {
              art: "ton",
              name: "Sprachnachricht.webm",
              typ: blob.type || "audio/webm",
              daten: b64,
              dauer: sek
            } ]);
            return null;
          }
          UI.toast("Sprachnachricht wird gesendet …");
          return anhangSenden("ton", b64, blob.type || "audio/webm", sek);
        }).catch(function(e) {
          UI.toast(e && e.message ? e.message : "Die Sprachnachricht ging nicht.");
        });
      };
      aufnahme = {
        rec: rec,
        strom: strom,
        start: Date.now(),
        timer: null,
        verworfen: false,
        ziel: ziel === "post" ? "post" : "chat"
      };
      rec.start();
      aufnahmeLeiste(true);
      var feld = document.getElementById("aufnahme-zeit");
      if (feld) {
        feld.textContent = "0:00";
      }
      aufnahme.timer = setInterval(aufnahmeUhr, 250);
    }).catch(function() {
      if (!aufnahme && window.Rtc) {
        Rtc.mikrofonZu();
      }
      UI.toast("COMMONS bekommt das Mikrofon nicht. Erlaube es in der Adresszeile des Browsers.");
    });
  }
  function tonFertig() {
    if (!aufnahme) {
      return;
    }
    try {
      aufnahme.rec.stop();
    } catch (e) {
      aufnahme = null;
      aufnahmeLeiste(false);
    }
  }
  function tonAbbrechen() {
    if (!aufnahme) {
      return;
    }
    aufnahme.verworfen = true;
    try {
      aufnahme.rec.stop();
    } catch (e) {
      if (aufnahme.timer) {
        clearInterval(aufnahme.timer);
      }
      aufnahme.strom.getTracks().forEach(function(t) {
        t.stop();
      });
      if (window.Rtc) {
        Rtc.mikrofonZu();
      }
      aufnahme = null;
      aufnahmeLeiste(false);
    }
  }
  function tonKnopf(id, zeichen) {
    var k = document.querySelector('.ton-knopf[data-id="' + id + '"]');
    if (k) {
      k.innerHTML = zeichen;
      k.setAttribute("aria-label", zeichen === PAUSE ? "Sprachnachricht anhalten" : "Sprachnachricht abspielen");
    }
  }
  function tonHoeren(id) {
    if (tonSpieler && tonSpieler.id === id) {
      if (tonSpieler.el.paused) {
        if (window.Rtc) {
          Rtc.abspielen();
        }
        tonSpieler.el.play();
      } else {
        tonSpieler.el.pause();
      }
      return;
    }
    if (tonSpieler) {
      tonSpieler.el.pause();
      tonKnopf(tonSpieler.id, ABSPIELEN);
      tonSpieler = null;
    }
    anhangHolen(id).then(function(url) {
      var a = new Audio(url);
      tonSpieler = {
        id: id,
        el: a
      };
      a.addEventListener("play", function() {
        tonKnopf(id, PAUSE);
      });
      a.addEventListener("pause", function() {
        tonKnopf(id, ABSPIELEN);
      });
      a.addEventListener("timeupdate", function() {
        var bal = document.querySelector('.ton-fort[data-ton-fort="' + id + '"]');
        if (bal && a.duration && isFinite(a.duration)) {
          bal.style.width = Math.min(100, a.currentTime / a.duration * 100) + "%";
        }
      });
      a.addEventListener("ended", function() {
        tonKnopf(id, ABSPIELEN);
        var bal = document.querySelector('.ton-fort[data-ton-fort="' + id + '"]');
        if (bal) {
          bal.style.width = "0%";
        }
        tonSpieler = null;
      });
      if (window.Rtc) {
        Rtc.abspielen();
      }
      a.play().catch(function() {
        UI.toast("Der Browser hat das Abspielen abgelehnt. Tippe den Knopf noch einmal.");
      });
    }).catch(function(e) {
      UI.toast(e && e.message ? e.message : "Die Sprachnachricht ließ sich nicht laden.");
    });
  }
  function sendChat() {
    var feldHatteFokus = document.activeElement && document.activeElement.id === "chat-input";
    var input = document.getElementById("chat-input");
    if (!input || !chatPartner) {
      return;
    }
    var body = (input.value || "").trim();
    if (!body) {
      return;
    }
    input.value = "";
    feldWachsen(input);
    knopfUmschalten(input);
    var partner = chatPartner;
    var vorlaeufig = {
      id: "wartet-" + ++wartetZaehler,
      from_user: Api.profile.id,
      to_user: partner.id,
      body: body,
      art: "text",
      antwort_auf: antwortAuf,
      created_at: (new Date).toISOString(),
      wartet: true
    };
    var bezug = antwortAuf;
    antwortAuf = null;
    antwortLeiste();
    chatMessages.push(vorlaeufig);
    paintThread();
    if (feldHatteFokus) {
      var f2 = document.getElementById("chat-input");
      if (f2 && document.activeElement !== f2) {
        f2.focus();
      }
    }
    Api.call("chat_send", {
      to_user: partner.id,
      body: body,
      antwort_auf: bezug
    }).then(function(j) {
      vorlaeufigErsetzen(vorlaeufig.id, j.message);
      if (chatPartner && chatPartner.id === partner.id) {
        paintThread();
      }
      loadChatList();
      Api.poke(partner.id, {
        t: "chat"
      });
    }).catch(function(e) {
      vorlaeufig.wartet = false;
      vorlaeufig.fehler = true;
      if (chatPartner && chatPartner.id === partner.id) {
        paintThread();
      }
      UI.toast(e && e.message ? e.message : "Die Nachricht ging nicht.");
    });
  }
  function vorlaeufigErsetzen(altId, echt) {
    if (!echt) {
      return;
    }
    if (paintLetzteId === String(altId)) {
      paintLetzteId = String(echt.id);
    }
    for (var i = 0; i < chatMessages.length; i++) {
      if (chatMessages[i].id === altId) {
        chatMessages[i] = echt;
        return;
      }
    }
    for (var w = 0; w < wartendeAndere.length; w++) {
      if (wartendeAndere[w].id === altId) {
        wartendeAndere.splice(w, 1);
        break;
      }
    }
    if (chatPartner && (String(chatPartner.id) === String(echt.to_user) || String(chatPartner.id) === String(echt.from_user))) {
      chatMessages.push(echt);
    }
  }
  function onChatPoke() {
    if (tuerKannAnhang()) {
      Api.call("chat_zugestellt").catch(function(e) {
        var m = e && e.message ? e.message : "";
        if (m.indexOf("Unbekannte Aktion") >= 0) {
          tuerKann = false;
        }
      });
    }
    if (location.hash.indexOf("chat") >= 0) {
      loadChatList();
      if (chatPartner) {
        loadThread();
      }
    }
  }
  function onMailPoke() {
    postCache.inbox = null;
    if (location.hash.indexOf("post") >= 0 && postFolder === "inbox") {
      renderPost();
    }
  }
  function callOverlay() {
    return document.getElementById("call-overlay");
  }
  function showIncoming(payload) {
    incomingCall = payload;
    var from = payload.from || {};
    var ov = callOverlay();
    ov.innerHTML = '<div class="call-card ringing" role="alertdialog" aria-modal="true" aria-labelledby="call-name-text" aria-describedby="call-status-rein" tabindex="-1"><div class="call-pulse">' + UI.avatar(from.name, "#4ade80", from) + '</div><div class="call-name" id="call-name-text">' + esc(from.name || "Unbekannt") + '</div><div class="call-status" id="call-status-rein">Eingehender Anruf</div><div class="call-actions"><button type="button" class="call-btn decline" data-action="call-decline">Ablehnen</button><button type="button" class="call-btn accept" data-action="call-accept">Annehmen</button></div></div>';
    ov.classList.add("show");
    setTimeout(function() {
      var an = ov.querySelector('[data-action="call-accept"]');
      if (an && ov.classList.contains("show")) {
        try {
          an.focus({
            preventScroll: true
          });
        } catch (e) {}
      }
    }, 0);
    Rtc.ringStart();
    if (Api.huelle && Api.huelle.da) {
      Api.huelle.melden("anruf:" + (from.name || ""));
    }
  }
  function showActive(peer) {
    var ov = callOverlay();
    ov.innerHTML = '<div class="call-card" role="dialog" aria-modal="true" aria-labelledby="call-name-text" tabindex="-1">' + UI.avatar(peer.name, "#4ade80", peer) + '<div class="call-name" id="call-name-text">' + esc(peer.name || "") + '</div><div class="call-status" id="call-status-text">Verbinde ...</div><div class="call-actions"><button type="button" class="call-btn mute" data-action="call-mute" id="btn-mute" aria-pressed="false">Stumm</button><button type="button" class="call-btn decline" data-action="call-hangup">Auflegen</button></div></div>';
    ov.classList.add("show");
    setTimeout(function() {
      var st = document.getElementById("btn-mute");
      if (st && ov.classList.contains("show")) {
        try {
          st.focus({
            preventScroll: true
          });
        } catch (e) {}
      }
    }, 0);
    if (callTicker) {
      clearInterval(callTicker);
    }
    callTicker = setInterval(function() {
      var st = Rtc.state();
      var el = document.getElementById("call-status-text");
      if (!el) {
        return;
      }
      if (st && st.status === "laufend" && st.startedAt) {
        var s = Math.floor((Date.now() - st.startedAt) / 1e3);
        el.textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
      } else if (st) {
        el.textContent = st.status === "klingelt" ? "Klingelt ..." : "Verbinde ...";
      }
    }, 500);
  }
  function hideCallUi() {
    if (incomingCall && Api.huelle && Api.huelle.da) {
      Api.huelle.melden("anruf-ende");
    }
    incomingCall = null;
    var ov = callOverlay();
    ov.classList.remove("show");
    ov.innerHTML = "";
    if (callTicker) {
      clearInterval(callTicker);
      callTicker = null;
    }
    Rtc.ringStop();
  }
  function startCall(user) {
    Rtc.start(user).then(function() {
      showActive(user);
    }).catch(function(e) {
      UI.toast(e.name === "NotAllowedError" ? "Ohne Mikrofon-Erlaubnis geht kein Anruf." : e.message);
    });
  }
  function acceptIncoming() {
    if (!incomingCall) {
      return;
    }
    var payload = incomingCall;
    incomingCall = null;
    Rtc.accept(payload.call, payload.from).then(function() {
      showActive(payload.from);
    }).catch(function(e) {
      hideCallUi();
      UI.toast(e.name === "NotAllowedError" ? "Ohne Mikrofon-Erlaubnis geht kein Anruf." : e.message);
    });
  }
  function declineIncoming() {
    if (!incomingCall) {
      return;
    }
    var payload = incomingCall;
    hideCallUi();
    Rtc.decline(payload.call);
  }
  function initCallEvents() {
    Api.on("call", function() {
      checkActiveCall();
    });
    Api.on("call-cancel", function(p) {
      if (incomingCall && p.call && incomingCall.call.id === p.call.id) {
        hideCallUi();
        UI.toast("Verpasster Anruf.");
      }
    });
    Api.on("call-declined", function(p) {
      if (p.call) {
        Rtc.remoteDeclined(p.call.id);
      }
    });
    Api.on("call-ended", function(p) {
      if (p.call) {
        Rtc.remoteEnded(p.call.id);
      }
    });
    Rtc.on("ended", function() {
      hideCallUi();
    });
    Rtc.on("declined", function() {
      hideCallUi();
      UI.toast("Anruf abgelehnt.");
    });
    Rtc.on("noanswer", function() {
      UI.toast("Keine Antwort.");
    });
    Rtc.on("error", function(msg) {
      UI.toast(msg);
    });
    Api.on("chat", onChatPoke);
    Api.on("mail", onMailPoke);
    Api.on("freigabe", function() {
      anfragenPruefen();
    });
    Api.on("gleiches-geraet", function(namen) {
      setTimeout(function() {
        UI.toast("Auf diesem Gerät warst du noch angemeldet (" + namen.join(", ") + "). Dort bist du jetzt abgemeldet.");
      }, 900);
    });
    Api.on("me", anfragenNachMe);
    Api.on("me", ahNachMe);
    Api.on("zweifaktor", function() {
      if (!ahZuletzt) {
        ahPruefen();
      }
    });
    Api.on("admin_hilfe", function() {
      ahPruefen();
    });
    Api.on("mail", ahNachPost);
    Api.on("auth-lost", ahLeeren);
    Api.on("auth-lost", function() {
      frSchliessen(true);
      frZuletzt = 0;
    });
    document.addEventListener("visibilitychange", function() {
      if (document.hidden) {
        return;
      }
      frZuletzt = 0;
      setTimeout(function() {
        if (Date.now() - frZuletzt > 2500) {
          anfragenPruefen();
        }
      }, 1500);
    });
    anrufWacheStarten();
  }
  var anrufWache = null;
  function anrufWacheStarten() {
    if (anrufWache) {
      return;
    }
    anrufWache = setInterval(function() {
      if (document.hidden || !Api.loggedIn()) {
        return;
      }
      if (Rtc.state() || incomingCall) {
        return;
      }
      checkActiveCall();
    }, 8e3);
  }
  function rufTest() {
    var el = document.getElementById("ruf-test-msg");
    if (!el) {
      return;
    }
    el.classList.remove("neg");
    el.textContent = "Mikrofon wird gefragt …";
    if (window.Rtc) {
      Rtc.mikrofonAuf();
    }
    navigator.mediaDevices.getUserMedia({
      audio: true
    }).catch(function(e) {
      if (window.Rtc) {
        Rtc.mikrofonZu();
      }
      throw e;
    }).then(function(strom) {
      strom.getTracks().forEach(function(t) {
        t.stop();
      });
      if (window.Rtc) {
        Rtc.mikrofonZu();
      }
      el.textContent = "Mikrofon in Ordnung. Verbindungsweg wird geprüft, das dauert acht Sekunden …";
      return Rtc.testen();
    }).then(function(r) {
      if (!r || r.fehler) {
        el.textContent = r && r.fehler ? r.fehler : "Der Test lief nicht durch.";
        el.classList.add("neg");
        return;
      }
      if (r.relay > 0) {
        el.textContent = "Alles in Ordnung. Mikrofon geht, und der Weiterleitungsserver antwortet (" + r.relay + " Wege). Anrufe sollten auch zwischen Handynetz und WLAN funktionieren.";
        return;
      }
      if (r.srflx > 0) {
        el.textContent = r.hatTurn ? "Mikrofon geht, und dein Gerät wird von außen gesehen. Der Weiterleitungsserver ist eingerichtet, kommt hier aber NICHT durch (kein einziger Weg über ihn). Meist blockiert das Netz ihn. Probier es einmal im Mobilfunknetz statt im WLAN." : "Mikrofon geht, und dein Gerät wird von außen gesehen. Aber: " + (Rtc.grundText ? Rtc.grundText(r.grund) : "Es ist kein Weiterleitungsserver da.") + " Bis dahin klappen Anrufe nur, wenn beide Geräte im selben Netz sind.";
        el.classList.add("neg");
        return;
      }
      el.textContent = "Es kam gar kein Verbindungsweg zustande. Das Netz lässt offenbar nichts durch. " + (r.meldungen && r.meldungen.length ? "Gemeldet: " + r.meldungen.join(", ") : "");
      el.classList.add("neg");
    }).catch(function() {
      el.textContent = "COMMONS bekommt das Mikrofon nicht. Erlaube es in der Adresszeile des Browsers. Ohne Mikrofon geht kein Anruf.";
      el.classList.add("neg");
    });
  }
  function checkActiveCall() {
    if (!Api.loggedIn()) {
      return;
    }
    Api.call("call_active").then(function(j) {
      if (j.call && j.from && !Rtc.state() && !incomingCall) {
        showIncoming({
          call: j.call,
          from: j.from
        });
      }
    }).catch(function() {});
  }
  var frOffen = null;
  var frErledigt = {};
  var frFragt = false;
  var frZuletzt = 0;
  var frSpaeter = null;
  var FR_ID = /^[0-9a-f-]{36}$/i;
  var FR_SPERRE_MS = 800;
  var FR_ME_ABSTAND_MS = 27e4;
  function anfragenPruefen() {
    if (!Api.loggedIn() || !Api.hauptSchluessel || !Api.rufOhneBlatt || frFragt || document.hidden) {
      return;
    }
    if (frOffen && (frOffen.laeuft || frOffen.ergebnis || frOffen.beiseite)) {
      return;
    }
    var warten = frZuletzt + 2e3 - Date.now();
    if (warten > 0) {
      if (!frSpaeter) {
        frSpaeter = setTimeout(function() {
          frSpaeter = null;
          anfragenPruefen();
        }, warten);
      }
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    var z = Api.zweifaktor;
    if (z && z.wege && z.wege.freigabe === false) {
      frRuhendZu();
      return;
    }
    if (!Api.sitzung || Api.sitzung.haupt !== true) {
      frRuhendZu();
      return;
    }
    frFragt = true;
    frZuletzt = Date.now();
    Api.hauptSchluessel(konto).then(function(k) {
      if (!k.freigabe) {
        if (!k.unklar) {
          frRuhendZu();
        }
        return null;
      }
      var fx = z && typeof z.fx === "string" && z.fx.length >= 8 ? z.fx : "";
      if (fx && k.freigabe.x.slice(0, fx.length) !== fx) {
        frRuhendZu();
        if (Api.wegeAufraeumen) {
          Api.wegeAufraeumen(z, Api.zweifaktorZeit || 0, konto).catch(function() {});
        }
        return null;
      }
      return Api.rufOhneBlatt("freigabe_offen");
    }).then(function(j) {
      if (!j || !Api.profile || Api.profile.id !== konto) {
        return;
      }
      var jetzt = Date.now();
      var liste = (Array.isArray(j.anfragen) ? j.anfragen : []).filter(function(x) {
        return x && FR_ID.test(String(x.id || "")) && (x.zweck === "anmeldung" || x.zweck === "bestaetigung") && !(Date.parse(x.laeuft_ab_am) <= jetzt);
      });
      var anmeldungen = liste.filter(function(x) {
        return x.zweck === "anmeldung";
      }).length;
      var neu = liste.filter(function(x) {
        return !frErledigt[x.id];
      })[0];
      var o = frOffen;
      if (o) {
        if (o.laeuft || o.ergebnis || o.beiseite) {
          return;
        }
        var noch = liste.some(function(x) {
          return x.id === o.a.id;
        });
        if (neu) {
          frZeigen(neu, konto, {
            ersetzt: o,
            satz: "Neue Anfrage, die vorige ist überholt.",
            anmeldungen: anmeldungen
          });
          return;
        }
        if (!noch) {
          frSchliessen(true);
          return;
        }
        frWarnung(anmeldungen);
        return;
      }
      if (neu) {
        frZeigen(neu, konto, {
          anmeldungen: anmeldungen
        });
      }
    }).catch(function() {}).then(function() {
      frFragt = false;
    });
  }
  function frRuhendZu() {
    if (frOffen && !frOffen.laeuft && !frOffen.ergebnis && !frOffen.beiseite) {
      frSchliessen(true);
    }
  }
  function anfragenNachMe() {
    var z = Api.zweifaktor;
    if (z && z.wege && z.wege.freigabe === false || !Api.sitzung || Api.sitzung.haupt !== true) {
      frRuhendZu();
    }
    if (Date.now() - frZuletzt >= FR_ME_ABSTAND_MS) {
      anfragenPruefen();
    }
  }
  function frUnten(zu) {
    if (window.UI && UI.modalAbgleichen) {
      UI.modalAbgleichen();
      return;
    }
    [ "app", "sheet-root" ].forEach(function(id) {
      var x = document.getElementById(id);
      if (!x) {
        return;
      }
      if (zu) {
        x.setAttribute("inert", "");
      } else {
        x.removeAttribute("inert");
      }
    });
  }
  function frWarnung(anzahl) {
    var w = document.getElementById("fr-warnung");
    if (!w) {
      return;
    }
    var n = Number(anzahl) || 0;
    w.style.display = n < 2 ? "none" : "";
    w.textContent = n < 2 ? "" : "Gerade warten " + n + " Anmeldungen. Hast du nur eine begonnen, lehne ab.";
  }
  function frGesperrt(o) {
    return !o || Date.now() - o.seit < FR_SPERRE_MS;
  }
  function frZeigen(a, konto, opt) {
    opt = opt || {};
    var anm = a.zweck === "anmeldung";
    var erstellt = new Date(a.erstellt_am);
    var mitCode = !!(Api.zweifaktor && Api.zweifaktor.wege && Api.zweifaktor.wege.code);
    var vorher = document.activeElement;
    if (opt.ersetzt) {
      vorher = opt.ersetzt.vorher;
      frAbbauen(opt.ersetzt);
      if (frOffen === opt.ersetzt) {
        frOffen = null;
      }
    }
    var el = document.createElement("div");
    el.id = "freigabe-ebene";
    el.className = "fr-ebene";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "fr-titel");
    el.setAttribute("aria-describedby", "fr-text");
    el.style.position = "fixed";
    el.style.top = "0";
    el.style.right = "0";
    el.style.bottom = "0";
    el.style.left = "0";
    el.style.zIndex = "1050";
    el.style.overflowY = "auto";
    el.innerHTML = '<div class="fr-karte"><div class="fr-kopf"><span class="pf-icon pf-icon-schild" aria-hidden="true"></span><h2 id="fr-titel" tabindex="-1">' + (anm ? "Anmeldung auf einem neuen Gerät" : "Bestätigung für ein anderes Gerät") + '</h2></div><div class="notice warn fr-warnung" id="fr-warnung" role="alert" style="display:none"></div><p class="sub" id="fr-text">' + (anm ? "Jemand meldet sich gerade mit deinem Zugangscode an. Lass das nur zu, wenn du es selbst bist." : "Ein anderes Gerät mit deinem Konto will eine geschützte Aktion ausführen. Lass das nur zu, wenn du es selbst bist.") + '</p><dl class="fr-angaben"><div><dt>Gerät</dt><dd>' + esc(a.geraet || "Unbekanntes Gerät") + "</dd></div><div><dt>Netz</dt><dd>" + esc(a.netz || "unbekannt") + "</dd></div><div><dt>Zeit</dt><dd>" + esc(isNaN(erstellt.getTime()) ? "gerade eben" : erstellt.toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit"
    }) + " Uhr") + ' <span class="fr-rest" id="fr-rest"></span></dd></div></dl><div class="fr-frage" id="fr-frage"><label class="fld" for="fr-zahl" id="fr-zahl-frage">Welche Zahl zeigt das andere Gerät?</label><input type="text" id="fr-zahl" class="fr-zahl" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="00" aria-describedby="fr-hinweis"><p class="sub" id="fr-hinweis">' + (mitCode ? "Nimmst du auf dem anderen Gerät lieber den Code: tippe „Später“ und dann im Profil „Code anzeigen“. Warst du das nicht: Ablehnen." : "Warst du das nicht: Ablehnen. „Später“ schließt nur, die Anfrage läuft dann von selbst ab.") + '</p></div><p class="sub fr-msg" id="fr-msg" role="status" aria-live="polite">' + (opt.satz ? esc(opt.satz) : "") + '</p><div class="btn-row fr-knoepfe" id="fr-knoepfe"><button type="button" class="btn" id="fr-ja" disabled aria-describedby="fr-zahl-frage">Zulassen</button><button type="button" class="btn-ghost btn-danger" id="fr-nein">Ablehnen</button><button type="button" class="btn-ghost fr-spaeter" id="fr-spaeter">Später</button></div></div>';
    frErledigt[a.id] = true;
    var o = {
      a: a,
      konto: konto,
      el: el,
      vorher: vorher,
      uhr: null,
      laeuft: false,
      ergebnis: false,
      beiseite: false,
      anrufWache: null,
      seit: Date.now()
    };
    frOffen = o;
    document.body.appendChild(el);
    frUnten(true);
    frWarnung(opt.anmeldungen);
    var anruf = document.getElementById("call-overlay");
    if (anruf && typeof MutationObserver !== "undefined") {
      o.anrufWache = new MutationObserver(frSichtbar);
      o.anrufWache.observe(anruf, {
        attributes: true,
        attributeFilter: [ "class" ]
      });
    }
    frSichtbar();
    var feld = el.querySelector("#fr-zahl");
    var ja = el.querySelector("#fr-ja");
    var nein = el.querySelector("#fr-nein");
    var spaeter = el.querySelector("#fr-spaeter");
    feld.addEventListener("input", function() {
      if (frGesperrt(o)) {
        feld.value = "";
        ja.disabled = true;
        return;
      }
      var w = String(feld.value || "").replace(/\D+/g, "").slice(0, 2);
      if (feld.value !== w) {
        feld.value = w;
      }
      ja.disabled = !/^\d{2}$/.test(w) || o.laeuft;
    });
    ja.addEventListener("click", function() {
      if (!frGesperrt(o)) {
        frEntscheiden(true);
      }
    });
    nein.addEventListener("click", function() {
      if (!frGesperrt(o)) {
        frEntscheiden(false);
      }
    });
    spaeter.addEventListener("click", function() {
      if (!frGesperrt(o) && frOffen === o && !o.laeuft) {
        frSchliessen();
      }
    });
    el.addEventListener("keydown", frFalle);
    o.uhr = setInterval(frRest, 1e3);
    frRest();
    setTimeout(function() {
      try {
        if (frOffen === o) {
          el.querySelector("#fr-titel").focus({
            preventScroll: true
          });
        }
      } catch (e) {}
    }, 30);
  }
  function frFalle(ev) {
    if (!frOffen) {
      return;
    }
    if (ev.key === "Escape") {
      if (!frOffen.laeuft) {
        ev.preventDefault();
        frSchliessen();
      }
      return;
    }
    if (ev.key !== "Tab") {
      return;
    }
    var f = Array.prototype.filter.call(frOffen.el.querySelectorAll("button, input"), function(x) {
      return !x.disabled && x.offsetParent !== null;
    });
    if (!f.length) {
      return;
    }
    var erst = f[0], letzt = f[f.length - 1];
    if (ev.shiftKey && (document.activeElement === erst || document.activeElement === frOffen.el.querySelector("#fr-titel"))) {
      ev.preventDefault();
      letzt.focus();
    } else if (!ev.shiftKey && document.activeElement === letzt) {
      ev.preventDefault();
      erst.focus();
    }
  }
  function frMeldung(text) {
    var m = document.getElementById("fr-msg");
    meldeZeile(m, text);
  }
  function frRest() {
    var o = frOffen;
    if (!o || o.ergebnis) {
      return;
    }
    var el = document.getElementById("fr-rest");
    var bis = Date.parse(o.a.laeuft_ab_am);
    if (!isFinite(bis)) {
      if (el) {
        el.textContent = "";
      }
      return;
    }
    var r = bis - Date.now();
    if (r <= 0) {
      if (!o.laeuft) {
        frErgebnis("Die Anfrage ist abgelaufen. Es ist nichts passiert.", false, "info");
      }
      return;
    }
    var s = Math.ceil(r / 1e3);
    if (el) {
      el.textContent = "· läuft ab in " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }
  }
  function frKnoepfe(an) {
    var ja = document.getElementById("fr-ja");
    var nein = document.getElementById("fr-nein");
    var sp = document.getElementById("fr-spaeter");
    var feld = document.getElementById("fr-zahl");
    if (nein) {
      nein.disabled = !an;
    }
    if (sp) {
      sp.disabled = !an;
    }
    if (ja) {
      ja.disabled = !an || !(feld && /^\d{2}$/.test(feld.value || ""));
    }
  }
  function frEntscheiden(ja) {
    var o = frOffen;
    if (!o || o.laeuft || o.ergebnis) {
      return;
    }
    var anm = o.a.zweck === "anmeldung";
    var feld = document.getElementById("fr-zahl");
    var wert = feld ? String(feld.value || "").replace(/\D+/g, "") : "";
    if (ja && !/^\d{2}$/.test(wert)) {
      frMeldung("Bitte die zweistellige Zahl vom anderen Gerät eintippen.");
      return;
    }
    var zahl = ja ? Number(wert) : 0;
    o.laeuft = true;
    frKnoepfe(false);
    frMeldung(ja ? "Lasse zu …" : "Lehne ab …");
    var text = "commons-freigabe-v1|" + o.a.id + "|" + (ja ? String(zahl) : "0") + "|" + (ja ? "ja" : "nein");
    Api.signieren(o.konto, text).catch(function(e) {
      if (e && e.unklar) {
        throw e;
      }
      var f = new Error(e && e.message ? e.message + " Entscheiden kann nur dein Hauptgerät." : "Entscheiden kann nur dein Hauptgerät.");
      f.lokal = true;
      throw f;
    }).then(function(sig) {
      return frSenden({
        id: o.a.id,
        zahl: zahl,
        ja: ja,
        signatur: sig
      }, true);
    }).then(function(j) {
      if (frOffen !== o) {
        return;
      }
      o.laeuft = false;
      if (j && j.zugelassen) {
        frErgebnis(anm ? "Zugelassen. Das andere Gerät ist gleich angemeldet." : "Zugelassen. Das andere Gerät kann weitermachen.", false, "ok");
        setTimeout(function() {
          if (frOffen === o) {
            frSchliessen();
          }
        }, 6e3);
        return;
      }
      frErgebnis(anm ? "Abgelehnt. Über diese Anfrage kommt das andere Gerät nicht hinein. Warst du das nicht, kennt jemand deinen Zugangscode: erzeuge jetzt einen neuen." : "Abgelehnt. Kennst du das andere Gerät nicht, erzeuge einen neuen Zugangscode; das meldet alle anderen Geräte ab.", true, "warn");
    }).catch(function(e) {
      if (frOffen !== o) {
        return;
      }
      o.laeuft = false;
      if (e && e.lokal) {
        frErgebnis(e.message, false, "fehler");
        return;
      }
      var d = e && e.daten || {};
      if (d.falsche_zahl) {
        frErgebnis(e.message + " Warst du das nicht, erzeuge jetzt einen neuen Zugangscode.", true, "warn");
        return;
      }
      if (e && e.status === 403) {
        var gefragt = Date.now();
        Api.rufOhneBlatt("zweifaktor_stand").then(function(s) {
          if (s && typeof s.haupt === "boolean" && Api.sitzung) {
            Api.sitzung = Object.assign({}, Api.sitzung, {
              haupt: s.haupt
            });
          }
          return Api.wegeAufraeumen(s, gefragt);
        }).catch(function() {});
      }
      if (e && (e.status === 410 || e.status === 403)) {
        frErgebnis(e.message, false, "info");
        return;
      }
      frKnoepfe(true);
      frMeldung(e && e.message ? e.message : "Das ging gerade nicht. Bitte noch einmal.");
    });
  }
  function frSenden(d, nochmal) {
    return Api.rufOhneBlatt("freigabe_entscheiden", d).catch(function(e) {
      if (!nochmal || !e || e.faktor !== "noetig" || !Api.faktorBestaetigen) {
        throw e;
      }
      frBeiseite(true);
      return Api.faktorBestaetigen().then(function() {
        frBeiseite(false);
        return frSenden(d, false);
      }, function(e2) {
        frBeiseite(false);
        throw e2;
      });
    });
  }
  function frBeiseite(weg) {
    if (!frOffen) {
      return;
    }
    frOffen.beiseite = !!weg;
    frSichtbar();
  }
  function frSichtbar() {
    var o = frOffen;
    if (!o) {
      return;
    }
    var anruf = document.getElementById("call-overlay");
    var weg = o.beiseite || !!(anruf && anruf.classList.contains("show"));
    o.el.style.display = weg ? "none" : "";
    frUnten(!weg);
  }
  function frErgebnis(text, mitCodeKnopf, art) {
    var o = frOffen;
    if (!o) {
      return;
    }
    o.ergebnis = true;
    if (o.el) {
      o.el.setAttribute("data-ergebnis", art || (mitCodeKnopf ? "warn" : "info"));
    }
    if (o.uhr) {
      clearInterval(o.uhr);
      o.uhr = null;
    }
    var frage = document.getElementById("fr-frage");
    if (frage) {
      frage.hidden = true;
    }
    var rest = document.getElementById("fr-rest");
    if (rest) {
      rest.textContent = "";
    }
    frMeldung(text);
    var k = document.getElementById("fr-knoepfe");
    if (!k) {
      return;
    }
    k.innerHTML = (mitCodeKnopf ? '<button type="button" class="btn" id="fr-code-neu">Neuen Zugangscode erzeugen</button>' : "") + '<button type="button" class="' + (mitCodeKnopf ? "btn-ghost" : "btn") + '" id="fr-zu">Schließen</button>';
    var zu = document.getElementById("fr-zu");
    var cn = document.getElementById("fr-code-neu");
    if (zu) {
      zu.addEventListener("click", function() {
        frSchliessen();
      });
    }
    if (cn) {
      cn.addEventListener("click", function() {
        frSchliessen();
        newCode();
      });
    }
    setTimeout(function() {
      try {
        if (frOffen === o) {
          (cn || zu).focus();
        }
      } catch (e) {}
    }, 30);
  }
  function frAbbauen(o) {
    if (o.uhr) {
      clearInterval(o.uhr);
      o.uhr = null;
    }
    if (o.anrufWache) {
      o.anrufWache.disconnect();
      o.anrufWache = null;
    }
    if (o.el.parentNode) {
      o.el.parentNode.removeChild(o.el);
    }
  }
  function frSchliessen(still) {
    var o = frOffen;
    if (!o) {
      return;
    }
    frOffen = null;
    frAbbauen(o);
    frUnten(false);
    try {
      if (o.vorher && o.vorher.focus && document.body.contains(o.vorher)) {
        o.vorher.focus();
      }
    } catch (e) {}
    if (still !== true && Api.loggedIn()) {
      setTimeout(anfragenPruefen, 600);
    }
  }
  var PF_BEREICHE_MERK = "commons.profil.bereiche";
  function pfBereichOffen(schluessel, standard) {
    try {
      var o = JSON.parse(localStorage.getItem(PF_BEREICHE_MERK) || "{}");
      if (o && typeof o[schluessel] === "boolean") {
        return o[schluessel];
      }
    } catch (e) {}
    return standard;
  }
  function pfBereichMerken(schluessel, offen) {
    try {
      var o = JSON.parse(localStorage.getItem(PF_BEREICHE_MERK) || "{}");
      if (!o || typeof o !== "object") {
        o = {};
      }
      o[schluessel] = !!offen;
      localStorage.setItem(PF_BEREICHE_MERK, JSON.stringify(o));
    } catch (e) {}
  }
  function pfBereich(schluessel, titel, unter, inhalt, opt) {
    opt = opt || {};
    if (!inhalt) {
      return "";
    }
    var raster = '<div class="pf-raster">' + inhalt + "</div>";
    if (opt.fest) {
      return '<section class="pf-bereich pf-bereich-fest" id="pf-b-' + schluessel + '"' + (titel ? ' aria-labelledby="pf-bt-' + schluessel + '"' : ' aria-label="Ich"') + ">" + (titel ? '<h2 class="pf-bereich-titel" id="pf-bt-' + schluessel + '">' + esc(titel) + "</h2>" : "") + raster + "</section>";
    }
    var offen = pfBereichOffen(schluessel, !opt.zu);
    return '<details class="pf-bereich" id="pf-b-' + schluessel + '" data-pf-bereich="' + schluessel + '"' + (offen ? " open" : "") + '><summary class="pf-bereich-kopf"><span class="pf-bereich-text"><h2 class="pf-bereich-titel" id="pf-bt-' + schluessel + '">' + esc(titel) + "</h2>" + (unter ? '<span class="pf-bereich-unter">' + esc(unter) + "</span>" : "") + '</span><span class="pf-bereich-pfeil" aria-hidden="true"></span></summary>' + raster + "</details>";
  }
  function pfBereichAuf(el) {
    var d = el && el.closest ? el.closest("details.pf-bereich") : null;
    if (d && !d.open) {
      d.open = true;
    }
  }
  function renderProfil(extraCards, obenKarten, teile) {
    var view = requireView();
    if (!Api.loggedIn()) {
      renderOnboarding(true);
      return;
    }
    var p = Api.profile;
    var app = Api.huelle && Api.huelle.da ? Api.huelle.art : "";
    var pushKarte = app ? '<div class="card pf-karte" id="pf-push"><div class="pf-kopf"><span class="pf-icon pf-icon-glocke"></span><h3>Benachrichtigungen</h3><span class="pf-pille pf-an">An</span></div><p class="sub">' + (app === "windows" ? "Die Windows-App meldet Post, Nachrichten und Anrufe auch bei geschlossenem Fenster. Ganz beenden: Rechtsklick auf das COMMONS-Symbol neben der Uhr." : app === "android" ? "Die Android-App meldet Post, Nachrichten und Anrufe, solange sie im Hintergrund läuft." : "Die iPhone-App meldet Neues, solange sie offen ist.") + "</p></div>" : '<div class="card pf-karte" id="pf-push"><div class="pf-kopf"><span class="pf-icon pf-icon-glocke"></span><h3>Benachrichtigungen</h3><button type="button" class="pf-schalter" role="switch" aria-checked="false" id="pf-push-schalter" data-action="push-enable" aria-label="Benachrichtigungen an oder aus"><span></span></button></div><p class="sub" id="push-status">Wird geprüft …</p><div class="pf-zeilen"><div class="pf-zeile"><span>Neue Post</span><b>✓</b></div><div class="pf-zeile"><span>Neue Nachrichten</span><b>✓</b></div><div class="pf-zeile"><span>Anrufe, mit eigenem Klingeln</span><b>✓</b></div></div><div class="btn-row"><button type="button" class="btn-ghost btn-small" data-action="push-test">Test senden</button></div></div>';
    var heldKarte = '<div class="card pf-held"><div class="pf-bild">' + UI.avatar(p.name, "#2dd4bf", p) + '<input type="file" id="pbild-datei" accept="image/*" hidden><button type="button" class="pf-bild-knopf" data-action="pbild-waehlen" aria-label="Profilbild wählen" title="Profilbild wählen"></button></div><div class="pf-wer"><div class="pf-name-zeile"><input type="text" id="profile-name" class="pf-name" value="' + esc(p.name) + '" autocomplete="off" aria-label="Name"><button type="button" class="btn-ghost btn-small" data-action="profil-save-name">Speichern</button></div><div class="pf-adresse">' + esc(p.address) + (p.is_admin ? ' <span class="admin-badge">Admin</span>' : "") + '</div><div class="btn-row pf-held-knoepfe"><button type="button" class="btn-ghost btn-small" data-action="copy-own-addr">Adresse kopieren</button><button type="button" class="btn-ghost btn-small" data-action="pbild-waehlen">Bild wählen</button>' + (p.bild_stand ? '<button type="button" class="btn-ghost btn-small btn-danger" data-action="pbild-weg">Bild entfernen</button>' : "") + '</div><p class="sub" id="pbild-msg"></p></div></div>';
    var sicherheitKarten = '<div class="card pf-karte" id="zf-karte"><div class="pf-kopf"><span class="pf-icon pf-icon-schild"></span><h3>Zwei-Faktor-Anmeldung</h3><span class="pf-pille" id="zf-pille">…</span></div><div id="zf-inhalt"><p class="sub">Wird geladen …</p></div><p class="sub" id="zf-msg"></p></div><div class="card pf-karte"><div class="pf-kopf"><span class="pf-icon pf-icon-schluessel"></span><h3>Zugangscode</h3></div><p class="sub">Dein Schlüssel für andere Geräte. Ein neuer Code macht den alten ungültig und meldet alle anderen Geräte ab.</p><div class="btn-row"><button type="button" class="btn-ghost btn-small" data-action="profil-new-code">Neuen Code erzeugen</button></div><p class="sub" id="code-msg"></p></div><div class="card pf-karte"><div class="pf-kopf"><span class="pf-icon pf-icon-geraet"></span><h3>Angemeldete Geräte</h3></div><div id="geraete-liste"><p class="sub">Wird geladen …</p></div><p class="sub" id="geraete-msg"></p></div><div class="card pf-karte"><div class="pf-kopf"><span class="pf-icon pf-icon-verlauf"></span><h3>Sicherheitsverlauf</h3></div><p class="sub">Anmeldungen und Änderungen an deinem Konto. Steht hier etwas Fremdes: Gerät abmelden, neuen Code erzeugen.</p><div id="verlauf-liste"><button type="button" class="btn-ghost btn-small" data-action="verlauf-laden">Anzeigen</button></div></div>';
    var t = teile || {
      gestaltung: "",
      app: extraCards || "",
      entwickler: ""
    };
    var adminKarte = p.is_admin ? '<div class="card pf-karte"><div class="pf-kopf"><span class="pf-icon pf-icon-schild"></span><h3>Admin-Bereich</h3></div><p class="sub">Konten, Programme, Schlüssel und Anträge.</p><div class="btn-row"><button type="button" class="btn-ghost btn-small" data-action="goto" data-route="admin">Admin-Bereich öffnen</button></div></div>' : "";
    var abmeldenKarte = '<div class="card pf-karte pf-abmelden"><div class="pf-kopf"><span class="pf-icon pf-icon-tuer"></span><h3>Abmelden</h3></div><p class="sub">Meldet dieses Gerät ab. Mit dem Zugangscode kommst du wieder rein.</p><div class="btn-row"><button type="button" class="btn-ghost btn-small btn-danger" data-action="profil-logout">Abmelden</button></div></div>';
    view.innerHTML = UI.head("Dein Bereich", "Profil", "") + '<div id="ah-box" class="ah-box"></div><div class="pf-bereiche">' + pfBereich("ich", "", "", heldKarte, {
      fest: true
    }) + '<div class="pf-spalten"><div class="pf-spalte pf-spalte-links">' + pfBereich("verbunden", "Verbundene Programme", "Dein Profilbild in deinen Programmen", pvKarte()) + pfBereich("start", "Meine Programme", "Was auf deinem Start steht", obenKarten || "") + pfBereich("sicherheit", "Sicherheit", "Zwei-Faktor, Zugangscode, Geräte, Verlauf", sicherheitKarten) + '</div><div class="pf-spalte pf-spalte-rechts">' + pfBereich("alsapp", "COMMONS als App", "Neueste Fassung für dieses Gerät", t.alsApp || "") + pfBereich("gestaltung", "Gestaltung", "Thema, Farben, Schrift, Logo", t.gestaltung, {
      zu: true
    }) + pfBereich("app", "App und Gerät", "Benachrichtigungen, Fassung", pushKarte + (t.app || ""), {
      zu: true
    }) + pfBereich("mehr", p.is_admin ? "Admin und Entwickler" : "Für Entwickler", p.is_admin ? "Admin-Bereich, eigene Schlüssel" : "Eigene Schlüssel für „Mit COMMONS anmelden“", adminKarte + (t.entwickler || ""), {
      zu: true
    }) + '</div></div><div class="pf-raster pf-ende">' + abmeldenKarte + "</div></div>";
    Array.prototype.forEach.call(view.querySelectorAll("details.pf-bereich"), function(d) {
      var erstesMal = d.open;
      d.addEventListener("toggle", function() {
        if (erstesMal && d.open) {
          erstesMal = false;
          return;
        }
        erstesMal = false;
        pfBereichMerken(d.getAttribute("data-pf-bereich"), d.open);
      });
    });
    var pbf = document.getElementById("pbild-datei");
    if (pbf) {
      pbf.addEventListener("change", function() {
        var f = pbf.files && pbf.files[0];
        pbf.value = "";
        if (f) {
          profilbildSetzen(f);
        }
      });
    }
    UI.avatareNachladen();
    geraeteZeichnen();
    zfZeichnen();
    ahZeichnen();
    ahNachPost();
    pvLaden();
    Api.pushStatus().then(function(s) {
      var el = document.getElementById("push-status");
      if (!el) {
        return;
      }
      el.textContent = s === "on" ? "An auf diesem Gerät." : s === "denied" ? "Im Browser blockiert. In den Seiten-Einstellungen erlauben." : s === "unsupported" ? "Dieses Gerät kann keine Web-Benachrichtigungen." : "Aus auf diesem Gerät.";
      var sch = document.getElementById("pf-push-schalter");
      if (sch) {
        sch.setAttribute("aria-checked", s === "on" ? "true" : "false");
        sch.setAttribute("data-action", s === "on" ? "push-disable" : "push-enable");
        if (s === "unsupported" || s === "denied") {
          sch.disabled = true;
        }
      }
    });
  }
  var pvStand = null;
  var pvFuer = null;
  var pvFehler = "";
  var pvLaeuft = false;
  var pvFokus = null;
  var PV_PROGRAMM = /^[a-z][a-z0-9-]{1,39}$/;
  function pvKarte() {
    return '<div class="card pf-karte pv-karte" id="pf-verbunden">' + pvInhalt() + "</div>";
  }
  function pvDatum(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) {
      return "";
    }
    return d.toLocaleDateString("de-AT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }
  function pvInhalt() {
    var ich = Api.profile || {};
    if (pvFuer !== ich.id) {
      pvStand = null;
      pvFehler = "";
    }
    var kopf = '<div class="pf-kopf"><span class="pf-icon pf-icon-verbunden"></span><h3>Profilbild abgleichen</h3></div><div class="pv-quelle">' + UI.avatar(ich.name, "#2dd4bf", ich) + '<p class="sub">Dein COMMONS-Bild ist die Quelle. Schaltest du ein Programm ein, übernimmt es dein Bild beim nächsten Öffnen. Namen bleiben getrennt.</p></div>';
    var msg = '<p class="sub pv-msg" id="pv-msg" role="status" aria-live="polite"></p>';
    if (pvFehler) {
      return kopf + '<p class="sub neg">' + esc(pvFehler) + "</p>" + msg;
    }
    if (!pvStand) {
      return kopf + '<p class="sub">Wird geladen …</p>' + msg;
    }
    var liste = (pvStand.programme || []).filter(function(x) {
      return x && PV_PROGRAMM.test(String(x.program || "")) && !(window.Store && Store.entfernt && Store.entfernt(x.program));
    });
    if (!liste.length) {
      return kopf + '<p class="sub">Für dich ist noch kein Programm freigeschaltet. Der Admin gibt jedes einzeln frei.</p>' + msg;
    }
    var bereit = pvStand.bereit !== false;
    return kopf + (bereit ? "" : '<p class="sub warn-text">Der Abgleich ist auf dem Server noch nicht eingerichtet. Die Schalter gehen, sobald er da ist.</p>') + '<ul class="pv-liste">' + liste.map(function(x) {
      return pvZeile(x, bereit, !!pvStand.bild);
    }).join("") + "</ul>" + msg;
  }
  function pvZeile(x, bereit, hatBild) {
    var id = String(x.program);
    var name = String(x.name || id);
    var zustand = x.verbunden ? '<div class="pv-zustand pv-ja">Verbunden' + (x.seit ? " seit " + esc(pvDatum(x.seit)) : "") + "</div>" : '<div class="pv-zustand pv-nein">Nicht verbunden</div>';
    var rechts;
    var hinweis = "";
    var bald = "";
    if (!x.hat_profilbild) {
      rechts = '<span class="pv-ohne">hat kein Profilbild</span>';
    } else {
      var an = !!x.abgleich;
      var darf = bereit && (an || !!x.verbunden);
      rechts = '<span class="pv-schalter-feld"><span class="pv-schalter-text" id="pv-t-' + esc(id) + '">Profilbild abgleichen</span><button type="button" class="pf-schalter pv-schalter" role="switch" aria-checked="' + (an ? "true" : "false") + '" aria-labelledby="pv-t-' + esc(id) + " pv-n-" + esc(id) + '" aria-describedby="pv-h-' + esc(id) + '" data-action="pv-schalten" data-prog="' + esc(id) + '" data-an="' + (an ? "0" : "1") + '"' + (darf ? "" : " disabled") + "><span></span></button></span>";
      if (!x.nutzt) {
        bald = ' <span class="pf-pille pv-bald">kommt bald</span>';
      }
      if (!x.verbunden && !an) {
        hinweis = "Erst verbinden: melde dich einmal über COMMONS bei " + name + " an. Danach lässt sich das Bild abgleichen.";
      } else if (an && !x.nutzt) {
        hinweis = "Kommt bald: " + name + " holt dein Bild noch nicht ab. Sobald es so weit ist, übernimmt es dein COMMONS-Bild beim nächsten Öffnen.";
      } else if (an && x.aktuell) {
        hinweis = "Übernommen" + (x.abgeholt_am ? " am " + pvDatum(x.abgeholt_am) : "") + ". Änderst du dein Bild, zieht " + name + " beim nächsten Öffnen nach.";
      } else if (an) {
        hinweis = name + " übernimmt dein COMMONS-Bild beim nächsten Öffnen.";
      }
      if (an && !hatBild) {
        hinweis = (x.nutzt ? "" : "Kommt bald: " + name + " holt dein Bild noch nicht ab. ") + "Du hast in COMMONS noch kein Bild; oben wählst du eins.";
      }
    }
    var pause = !!(window.Store && Store.pausiert && Store.pausiert(id));
    var pauseHtml = '<span class="pv-schalter-feld pv-pause"><span class="pv-schalter-text" id="pv-p-' + esc(id) + '">In COMMONS anzeigen</span><button type="button" class="pf-schalter pv-schalter" role="switch" aria-checked="' + (pause ? "false" : "true") + '" aria-labelledby="pv-p-' + esc(id) + " pv-n-" + esc(id) + '" data-action="pv-pause" data-prog="' + esc(id) + '" data-an="' + (pause ? "0" : "1") + '"><span></span></button></span>';
    return '<li class="pv-zeile' + (x.abgleich ? " pv-an" : "") + (pause ? " pv-pausiert" : "") + '"><span class="pv-logo">' + UI.progLogo(id) + '</span><div class="pv-name"><b id="pv-n-' + esc(id) + '">' + esc(name) + "</b>" + zustand + bald + "</div>" + rechts + pauseHtml + (hinweis ? '<p class="pv-hinweis" id="pv-h-' + esc(id) + '">' + esc(hinweis) + "</p>" : "") + "</li>";
  }
  function pvZeichnen(meldung, neg) {
    var box = document.getElementById("pf-verbunden");
    if (!box) {
      return;
    }
    var akt = document.activeElement;
    var fokus = pvFokus || (akt && box.contains(akt) ? akt.getAttribute("data-prog") : null);
    pvFokus = null;
    box.innerHTML = pvInhalt();
    UI.avatareNachladen();
    if (meldung) {
      var m = document.getElementById("pv-msg");
      if (m) {
        m.textContent = meldung;
        m.classList.toggle("neg", !!neg);
      }
    }
    if (fokus) {
      var b = box.querySelector('[data-action="pv-schalten"][data-prog="' + fokus + '"]');
      if (b) {
        b.focus();
      }
    }
  }
  function pvLaden(meldung) {
    if (!Api.loggedIn() || !Api.profile) {
      return;
    }
    if (pvLaeuft) {
      return;
    }
    pvLaeuft = true;
    var fuer = Api.profile.id;
    Api.rufLeise("profilbild_abgleich_liste").then(function(j) {
      pvLaeuft = false;
      if (!Api.profile || Api.profile.id !== fuer) {
        return;
      }
      pvFuer = fuer;
      pvStand = j || {
        programme: []
      };
      pvFehler = "";
      pvZeichnen(meldung);
    }, function(e) {
      pvLaeuft = false;
      if (!Api.profile || Api.profile.id !== fuer) {
        return;
      }
      pvFuer = fuer;
      pvFehler = e && e.daten && /^Unbekannte Aktion/i.test(String(e.daten.error || "")) ? "Der Abgleich kommt mit dem nächsten Stand des Servers. Bis dahin bekommt kein Programm dein Bild." : tuerText(e);
      pvZeichnen();
    });
  }
  function pvSchalten(el) {
    var prog = String(el.getAttribute("data-prog") || "");
    var an = el.getAttribute("data-an") === "1";
    if (!PV_PROGRAMM.test(prog) || el.disabled) {
      return;
    }
    var x = (pvStand && pvStand.programme || []).filter(function(y) {
      return y && y.program === prog;
    })[0] || {};
    var name = String(x.name || prog);
    pvFokus = prog;
    el.disabled = true;
    el.setAttribute("aria-busy", "true");
    Api.call("profilbild_abgleich_setzen", {
      program: prog,
      an: an
    }).then(function() {
      pvLaden(an ? x.nutzt ? "An. " + name + " übernimmt dein Bild beim nächsten Öffnen." : "An. " + name + " holt dein Bild noch nicht ab (kommt bald)." : "Aus. " + name + " bekommt dein Bild nicht mehr.");
    }).catch(function(e) {
      pvFokus = null;
      el.disabled = false;
      el.removeAttribute("aria-busy");
      try {
        el.focus();
      } catch (f) {}
      var m = document.getElementById("pv-msg");
      if (m) {
        m.textContent = tuerText(e);
        m.classList.add("neg");
      }
    });
  }
  function isActiveNow(u) {
    if (!u.last_seen) {
      return false;
    }
    var t = new Date(u.last_seen).getTime();
    return !isNaN(t) && Date.now() - t < 3 * 6e4;
  }
  function activityText(u) {
    if (isActiveNow(u)) {
      return "gerade aktiv";
    }
    if (!u.last_seen) {
      return "noch nicht aktiv";
    }
    var s = UI.fmtTime(u.last_seen);
    return s ? "zuletzt " + s : "noch nicht aktiv";
  }
  var adminDaten = null;
  var adminAuswahl = null;
  var adminFilter = "alle";
  function renderAdminPage() {
    var view = requireView();
    if (!Api.loggedIn() || !Api.profile || !Api.profile.is_admin) {
      location.hash = "#/start";
      window.dispatchEvent(new Event("hashchange"));
      return;
    }
    view.innerHTML = UI.head("Alle Konten im Blick", "Admin", "") + '<div id="admin-box">' + adminLaedtMarkup() + "</div>";
    if (!adminDaten) {
      loadAdmin();
    } else {
      adminZeichnen();
    }
  }
  function adminLaedtMarkup() {
    return designNeu() ? '<div class="n-adm-laedt" role="status"><span class="n-vorlesen">Lade Übersicht ...</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div>' : '<div class="empty">Lade Übersicht ...</div>';
  }
  function loadAdmin() {
    Promise.all([ Api.call("admin_overview"), Api.call("admin_clients").catch(function() {
      return {
        clients: []
      };
    }), Api.rufLeise ? Api.rufLeise("admin_hilfe_liste").then(ahListeLesen, function() {
      return null;
    }) : null ]).then(function(res) {
      adminDaten = {
        uebersicht: res[0],
        clients: res[1] && res[1].clients || [],
        hilfe: res[2] || null
      };
      adminZeichnen();
    }).catch(function(e) {
      var box = document.getElementById("admin-box");
      if (box) {
        box.innerHTML = ladeFehler("Die Admin-Übersicht ließ sich nicht laden", e, '<button type="button" class="btn-ghost" data-action="admin-neu-laden">Noch einmal</button>');
      }
    });
  }
  var AH_ARTEN = {
    code_neu: "Neuer Zugangscode",
    zweifaktor_zurueck: "Zwei-Faktor zurücksetzen"
  };
  var AH_STATUS = {
    wartet: "wartet",
    ausgefuehrt: "ausgeführt",
    abgelehnt: "widersprochen",
    abgebrochen: "abgebrochen"
  };
  function ahListeLesen(j) {
    if (!j || typeof j !== "object") {
      return null;
    }
    var roh = [];
    [ "wartet", "erledigt" ].forEach(function(k) {
      if (Array.isArray(j[k])) {
        roh = roh.concat(j[k]);
      }
    });
    var gesehen = {};
    var l = roh.filter(function(x) {
      if (!x || !AH_ID.test(String(x.id || "")) || !AH_ARTEN[x.art] || !AH_STATUS[x.status || "wartet"]) {
        return false;
      }
      var id = String(x.id).toLowerCase();
      if (gesehen[id]) {
        return false;
      }
      gesehen[id] = true;
      return true;
    }).map(function(x) {
      return {
        id: String(x.id).toLowerCase(),
        art: x.art,
        status: x.status || "wartet",
        erstellt_am: x.erstellt_am || null,
        wirksam_ab: x.wirksam_ab || null,
        entschieden_am: x.entschieden_am || null,
        ziel_id: typeof x.ziel_id === "string" && AH_ID.test(x.ziel_id) ? x.ziel_id.toLowerCase() : "",
        ziel_handle: typeof x.ziel === "string" ? x.ziel.slice(0, 40) : "",
        admin_handle: typeof x.admin === "string" ? x.admin.slice(0, 40) : ""
      };
    });
    return {
      wartend: l.filter(function(x) {
        return x.status === "wartet";
      }),
      erledigt: l.filter(function(x) {
        return x.status !== "wartet";
      }).slice(0, 20),
      bereit: j.bereit !== false
    };
  }
  function ahAdminZeile(x, mitName) {
    var stand = x.status === "wartet" ? x.wirksam_ab ? "wirkt ab " + ahZeit(x.wirksam_ab) : "wartet" : AH_STATUS[x.status] + (x.entschieden_am ? " am " + ahZeit(x.entschieden_am) : "");
    return '<div class="ah-zeile" data-ah-admin="' + esc(x.id) + '" data-ah-status="' + esc(x.status) + '"><span><b>' + esc(AH_ARTEN[x.art]) + (mitName && x.ziel_handle ? " für " + esc(x.ziel_handle) : "") + "</b><small>" + (x.erstellt_am ? "beantragt am " + esc(ahZeit(x.erstellt_am)) + " · " : "") + esc(stand) + (x.admin_handle ? " · von " + esc(x.admin_handle) : "") + "</small></span>" + (x.status === "wartet" ? '<button type="button" class="mini-btn btn-danger" data-action="admin-hilfe-abbrechen" data-id="' + esc(x.id) + '" data-handle="' + esc(x.ziel_handle) + '">Abbrechen</button>' : '<span class="ah-stand ah-stand-' + esc(x.status) + '">' + esc(AH_STATUS[x.status]) + "</span>") + "</div>";
  }
  function ahAdminSpalte() {
    var h = adminDaten && adminDaten.hilfe;
    if (!h) {
      return "";
    }
    return '<section class="adm-bereich" aria-labelledby="adm-hilfe"><h2 class="spalten-titel adm-bereich-titel" id="adm-hilfe">Zugang wiederherstellen <span class="adm-zahl">' + h.wartend.length + ' wartend</span></h2><div class="card ah-admin-karte" id="ah-admin-karte">' + (h.wartend.length ? h.wartend.map(function(x) {
      return ahAdminZeile(x, true);
    }).join("") : h.bereit ? '<p class="sub">Kein Antrag wartet.</p>' : '<p class="sub">Die Admin-Hilfe ist auf dem Server noch nicht bereit.</p>') + (h.erledigt.length ? '<details class="ah-erledigt"><summary>Zuletzt erledigt (' + h.erledigt.length + ")</summary>" + h.erledigt.map(function(x) {
      return ahAdminZeile(x, true);
    }).join("") + "</details>" : "") + "</div></section>";
  }
  function ahAdminNeuLaden() {
    if (!Api.rufLeise || !adminDaten) {
      return;
    }
    Api.rufLeise("admin_hilfe_liste").then(ahListeLesen, function() {
      return null;
    }).then(function(h) {
      if (!adminDaten || !document.getElementById("admin-box")) {
        return;
      }
      if (h) {
        adminDaten.hilfe = h;
      }
      var m = document.getElementById("admin-rett-msg");
      var text = m ? m.textContent : "";
      var ton = m ? m.getAttribute("data-ton") || "" : "";
      adminZeichnen();
      var m2 = document.getElementById("admin-rett-msg");
      if (m2 && text) {
        rettMeldung(m2, text, ton);
      }
    });
  }
  function ahWartendFuer(u) {
    var h = adminDaten && adminDaten.hilfe;
    if (!h) {
      return [];
    }
    return h.wartend.filter(function(x) {
      return x.ziel_id ? x.ziel_id === u.id : !!x.ziel_handle && x.ziel_handle === u.handle;
    });
  }
  function adminRettKarte(u) {
    var neu = !!(adminDaten && adminDaten.hilfe);
    var warten = ahWartendFuer(u);
    return '<div class="card" id="admin-rett-karte"><h3>Zugang wiederherstellen</h3>' + (neu ? '<p class="sub">Nur, wenn dieser Mensch dich selbst darum bittet. <b>Wirkt erst nach 24 Stunden. Ist die Person noch angemeldet, kann sie widersprechen.</b> Danach sind alle ihre Geräte abgemeldet. Den neuen Code siehst nur du, einmal; gib ihn persönlich weiter, nicht über COMMONS.</p>' : '<p class="sub">Nur, wenn dieser Mensch dich selbst darum bittet. Beides meldet alle seine Geräte ab. Den neuen Code siehst nur du, einmal; gib ihn persönlich weiter, nicht über COMMONS.</p>') + (warten.length ? '<div class="ah-warten">' + warten.map(function(x) {
      return ahAdminZeile(x, false);
    }).join("") + "</div>" : "") + '<label class="zf-wahl admin-erkannt"><input type="checkbox" id="admin-erkannt"><span><b>Ich habe die Person persönlich oder am Telefon erkannt.</b><small>Nie auf eine Nachricht hin, die nur über COMMONS kam.</small></span></label><div class="btn-row"><button type="button" class="btn-ghost" data-action="admin-code-neu" data-id="' + esc(u.id) + '" data-handle="' + esc(u.handle) + '">Zugangscode neu ausstellen</button><button type="button" class="btn-ghost" data-action="admin-zf-zurueck" data-id="' + esc(u.id) + '" data-handle="' + esc(u.handle) + '">Zwei-Faktor zurücksetzen</button></div><p class="sub" id="admin-rett-msg" role="status"></p></div>';
  }
  function adminRang(u) {
    if (u.is_admin) {
      return 3;
    }
    if (u.confirmed && !u.verified) {
      return 0;
    }
    if (!u.confirmed) {
      return 1;
    }
    return 2;
  }
  function adminFarbe(f) {
    return /^#[0-9a-fA-F]{6}$/.test(String(f || "")) ? f : "#7dd3fc";
  }
  function adminKurz(p) {
    var k = String(p && p.kurz || "");
    if (/^[A-Za-z0-9]{1,3}$/.test(k)) {
      return k;
    }
    return String(p && (p.name || p.id) || "?").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
  }
  function adminLogo(p, cls) {
    var bekannt = typeof Store !== "undefined" && Store.prog ? Store.prog(p.id).short !== "?" : false;
    if (bekannt) {
      return UI.progLogo(p.id, cls);
    }
    return '<span class="prog-ic prog-ic-img' + (cls ? " " + cls : "") + '" style="background:' + adminFarbe(p.farbe) + '"><img src="icons/programme/' + esc(p.id) + '.png" alt="" data-fehler="ersatz" data-ersatz="' + esc(adminKurz(p)) + '"></span>';
  }
  var ADM_CHIP = {
    ok: "pill-gut",
    warn: "pill-warte",
    aus: "pill-aus",
    info: "pill-aus",
    gefahr: "pill-warte"
  };
  function adminChip(text, art) {
    var a = ADM_CHIP[art] ? art : "info";
    return '<span class="pill ' + ADM_CHIP[a] + " adm-chip adm-" + a + '">' + esc(text) + "</span>";
  }
  function adminStamm(name) {
    return String(name || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
  }
  function adminZuordnen(alleProgs, clients, adminIds) {
    var admins = {};
    (adminIds || []).forEach(function(id) {
      admins[id] = true;
    });
    var jeProg = {};
    var vergeben = {};
    alleProgs.forEach(function(p) {
      jeProg[p.id] = clients.filter(function(c) {
        if (vergeben[c.id]) {
          return false;
        }
        var eigen = p.aus_client && c.id === p.aus_client || c.art === "programm" && c.programm_kennung === p.id && !!admins[c.besitzer];
        if (eigen) {
          vergeben[c.id] = true;
        }
        return eigen;
      });
    });
    clients.forEach(function(c) {
      if (vergeben[c.id] || c.art === "programm") {
        return;
      }
      var stammC = adminStamm(c.name);
      var ziel = null;
      alleProgs.some(function(p) {
        var eigene = jeProg[p.id].filter(function(d) {
          return d.art === "programm";
        });
        var passt = eigene.length ? eigene.some(function(d) {
          var stammD = adminStamm(d.name);
          return d.besitzer && d.besitzer === c.besitzer && (d.redirect && d.redirect === c.redirect || stammD.length >= 4 && stammC.indexOf(stammD) === 0);
        }) : !!admins[c.besitzer] && adminStamm(p.name).length >= 4 && stammC.indexOf(adminStamm(p.name)) === 0;
        if (passt) {
          ziel = p.id;
        }
        return passt;
      });
      if (ziel) {
        jeProg[ziel].push(c);
        vergeben[c.id] = true;
      }
    });
    var gruppen = [];
    clients.forEach(function(c) {
      if (vergeben[c.id]) {
        return;
      }
      var g = gruppen.filter(function(x) {
        return x.some(function(d) {
          if (d.besitzer !== c.besitzer) {
            return false;
          }
          var a = adminStamm(d.name), b = adminStamm(c.name);
          return d.redirect && d.redirect === c.redirect || a.length >= 4 && b.indexOf(a) === 0 || b.length >= 4 && a.indexOf(b) === 0;
        });
      })[0];
      if (g) {
        g.push(c);
      } else {
        gruppen.push([ c ]);
      }
    });
    function ordnen(l) {
      return l.sort(function(a, b) {
        return (a.art === "programm" ? 0 : 1) - (b.art === "programm" ? 0 : 1);
      });
    }
    Object.keys(jeProg).forEach(function(k) {
      ordnen(jeProg[k]);
    });
    gruppen.forEach(ordnen);
    return {
      jeProg: jeProg,
      gruppen: gruppen
    };
  }
  function adminIdsVon(users) {
    return (users || []).filter(function(u) {
      return u && u.is_admin;
    }).map(function(u) {
      return u.id;
    });
  }
  function adminGruppenName(g) {
    return g.map(function(c) {
      return String(c.name || "");
    }).sort(function(a, b) {
      return a.length - b.length;
    })[0] || "Projekt";
  }
  function adminKundeBlock(c) {
    var programm = c.art === "programm";
    return '<div class="adm-schluessel' + (c.freigegeben ? "" : " adm-wartet") + '"><div class="adm-schluessel-kopf"><span class="adm-schluessel-art">' + (programm ? "Programm-Schlüssel" : "Anmelde-Schlüssel") + '</span><b class="adm-schluessel-name">' + esc(c.name) + "</b>" + (c.freigegeben ? adminChip("freigegeben", "ok") : adminChip("wartet auf Freigabe", "warn")) + '</div><p class="sub adm-rolle">' + (programm ? "Kachel, Kalender und Statistik über die Daten-Adresse. Anmelden damit nur, wem du das Programm freigeschaltet hast." : "Anmelden und Konto verbinden für jeden verifizierten COMMONS-Menschen, ohne eigene Freischaltung.") + '</p><div class="pk-zeile"><span class="pk-label">Was es darf</span><span>' + (programm ? "Anmelden <b>und</b> ein eigenes Programm in COMMONS" : "Nur anmelden, also erfahren wer jemand ist") + '</span></div><div class="pk-zeile"><span class="pk-label">Besitzer</span><span>' + esc(c.besitzer_name || "") + (c.besitzer_adresse ? " · " + esc(c.besitzer_adresse) : "") + '</span></div><div class="pk-zeile"><span class="pk-label">Kennung</span><span class="mono">' + esc(c.id) + '</span></div><div class="pk-zeile"><span class="pk-label">Rückkehr-Adresse</span><span class="mono">' + esc(c.redirect) + "</span></div>" + (programm ? '<div class="pk-zeile"><span class="pk-label">Programm-Kennung</span><span class="mono">' + esc(c.programm_kennung || "") + '</span></div><div class="pk-zeile"><span class="pk-label">Daten-Adresse</span><span class="mono">' + esc(c.daten_url || "") + "</span></div>" : "") + '<div class="pk-zeile"><span class="pk-label">Zuletzt benutzt</span><span>' + (c.zuletzt_genutzt ? esc(new Date(c.zuletzt_genutzt).toLocaleString("de-DE")) : "noch nie") + "</span></div>" + (programm && !c.freigegeben ? '<p class="sub">Beim Freigeben legt COMMONS daraus ein Programm an und holt sich den Katalog bei der Daten-Adresse, also Name, Kurzzeichen und Einheit. Du musst nichts eintragen. Danach schaltest du es wie die anderen je Mensch einzeln frei. Nimmst du die Freigabe zurück, wird das Programm still gelegt, aber nicht gelöscht: die Freischaltungen bleiben erhalten.</p>' : "") + '<div class="btn-row">' + (c.freigegeben ? '<button type="button" class="btn-ghost danger" data-action="admin-client" data-id="' + esc(c.id) + '" data-an="0">Freigabe zurücknehmen</button>' : '<button type="button" class="btn" data-action="admin-client" data-id="' + esc(c.id) + '" data-an="1">Projekt freigeben</button>') + "</div></div>";
  }
  function adminHinweise(users, alleProgs, zu, hilfe) {
    var z = [];
    function knopf(text, attr, art) {
      z.push('<button type="button" class="adm-hinweis adm-' + art + '" ' + attr + '><span class="adm-hinweis-punkt" aria-hidden="true"></span><span>' + text + "</span></button>");
    }
    var wartend = users.filter(function(u) {
      return !u.is_admin && u.confirmed && !u.verified;
    }).length;
    if (wartend) {
      knopf(wartend + (wartend === 1 ? " Konto wartet" : " Konten warten") + " auf deine Freischaltung", 'data-action="admin-filter" data-f="wartend"', "warn");
    }
    alleProgs.forEach(function(p) {
      (zu.jeProg[p.id] || []).forEach(function(c) {
        if (!c.freigegeben) {
          knopf(esc(p.name) + ": Schlüssel „" + esc(c.name) + '" wartet auf Freigabe', 'data-action="admin-waehle" data-art="programm" data-id="' + esc(p.id) + '"', "warn");
        }
      });
      if (!p.eingebaut && !p.url) {
        knopf(esc(p.name) + " hat keine Programm-Adresse", 'data-action="admin-waehle" data-art="programm" data-id="' + esc(p.id) + '"', "info");
      }
    });
    zu.gruppen.forEach(function(g) {
      g.forEach(function(c) {
        if (!c.freigegeben) {
          knopf("„" + esc(c.name) + '" möchte COMMONS nutzen' + (c.besitzer_name ? " (" + esc(c.besitzer_name) + ")" : ""), 'data-action="admin-waehle" data-art="projekt" data-id="' + esc(c.id) + '"', "warn");
        }
      });
    });
    var ahWartend = hilfe ? hilfe.wartend.length : 0;
    var ahText = hilfe && !hilfe.bereit ? '<p class="adm-hinweis-text">Die Admin-Hilfe (Zugang wiederherstellen) ist auf dem Server noch nicht bereit.</p>' : ahWartend ? '<p class="adm-hinweis-text">' + ahWartend + (ahWartend === 1 ? " Antrag" : " Anträge") + ' „Zugang wiederherstellen" ' + (ahWartend === 1 ? "wartet" : "warten") + " auf die 24 Stunden (unten in der Liste).</p>" : "";
    return '<section class="card adm-braucht" aria-labelledby="adm-braucht-titel"><h2 class="adm-titel" id="adm-braucht-titel">Braucht dich</h2>' + (z.length || ahText ? '<div class="adm-hinweise">' + z.join("") + "</div>" + ahText : '<p class="sub">Alles ruhig. Nichts wartet auf eine Entscheidung.</p>') + "</section>";
  }
  function ampeln(u, alleProgs) {
    if (u.is_admin) {
      return adminChip("alle", "ok");
    }
    var zug = u.zugang || [];
    return '<span class="a-ampeln">' + alleProgs.map(function(p) {
      var an = zug.indexOf(p.id) >= 0;
      return '<span class="a-ampel ' + (an ? "frei" : "zu") + '" style="background:' + adminFarbe(p.farbe) + '" title="' + esc(p.name) + (an ? ": freigeschaltet" : ": gesperrt") + '"><img src="' + esc(UI.progLogoQuelle ? UI.progLogoQuelle(p.id) : "icons/programme/" + p.id + ".png") + '" alt="" loading="lazy" data-prog-logo="' + esc(p.id) + '" data-fehler="ersatz" data-ersatz="' + esc(adminKurz(p)) + '"></span>';
    }).join("") + "</span>";
  }
  function adminZeichnen() {
    var box = document.getElementById("admin-box");
    if (!box || !adminDaten) {
      return;
    }
    var j = adminDaten.uebersicht;
    var users = j.users || [];
    var alleProgs = (j.programme || []).filter(function(p) {
      return !(p && p.eingebaut && p.freigegeben === false) && !(p && Store.entfernt(p.id));
    });
    var clients = adminDaten.clients || [];
    var s = j.stats || {};
    var zuordnung = adminZuordnen(alleProgs, clients, adminIdsVon(users));
    var aktive = users.filter(isActiveNow).length;
    var wartend = users.filter(function(u) {
      return !u.is_admin && u.confirmed && !u.verified;
    }).length;
    var unbest = users.filter(function(u) {
      return !u.is_admin && !u.confirmed;
    }).length;
    function kz(schluessel, zahl, text) {
      return '<button type="button" class="kz' + (adminFilter === schluessel ? " active" : "") + '" aria-pressed="' + (adminFilter === schluessel ? "true" : "false") + '" data-action="admin-filter" data-f="' + esc(schluessel) + '"><div class="kz-zahl">' + zahl + '</div><div class="kz-text">' + esc(text) + "</div></button>";
    }
    var kennzahlen = '<div class="admin-kennzahlen">' + kz("alle", s.konten || 0, "Konten") + kz("aktiv", aktive, "Gerade aktiv") + kz("wartend", wartend, "Warten auf dich") + kz("unbestaetigt", unbest, "Unbestätigt") + "</div>";
    var gefiltert = users.filter(function(u) {
      if (adminFilter === "aktiv") {
        return isActiveNow(u);
      }
      if (adminFilter === "wartend") {
        return !u.is_admin && u.confirmed && !u.verified;
      }
      if (adminFilter === "unbestaetigt") {
        return !u.is_admin && !u.confirmed;
      }
      return true;
    }).sort(function(a, b) {
      return adminRang(a) - adminRang(b);
    });
    var menschen = gefiltert.map(function(u) {
      var gewaehlt = adminAuswahl && adminAuswahl.art === "mensch" && adminAuswahl.id === u.id;
      var stand = u.is_admin ? "" : u.verified ? "" : u.confirmed ? adminChip("wartet", "warn") : adminChip("unbestätigt", "aus");
      var zugL = u.zugang || [];
      var freiL = alleProgs.filter(function(p) {
        return zugL.indexOf(p.id) >= 0;
      }).map(function(p) {
        return p.name;
      });
      var zuL = alleProgs.filter(function(p) {
        return zugL.indexOf(p.id) < 0;
      }).map(function(p) {
        return p.name;
      });
      var zeileName = (u.name || "") + ", " + (u.address || "") + ", " + (u.is_admin ? "Admin, hat alle Programme" : u.verified ? "freigeschaltet" : u.confirmed ? "wartet auf dich" : "unbestätigt") + ", " + activityText(u) + (u.is_admin || !alleProgs.length ? "" : ". Frei: " + (freiL.join(", ") || "keines") + ". Gesperrt: " + (zuL.join(", ") || "keines"));
      return '<button type="button" class="a-zeile adm-zeile' + (gewaehlt ? " active" : "") + '" ' + (gewaehlt ? 'aria-current="true" ' : "") + 'aria-label="' + esc(zeileName) + '" data-action="admin-waehle" data-art="mensch" data-id="' + esc(u.id) + '"><span class="a-punkt' + (isActiveNow(u) ? " aktiv" : "") + '" title="' + esc(activityText(u)) + '"></span>' + UI.avatar(u.name, null, u) + '<span class="a-zeile-mitte"><span class="a-zeile-name">' + esc(u.name) + '</span><span class="a-zeile-sub">' + esc(u.address) + "</span></span>" + stand + ampeln(u, alleProgs) + "</button>";
    }).join("");
    var programme = alleProgs.map(function(p) {
      var gewaehlt = adminAuswahl && adminAuswahl.art === "programm" && adminAuswahl.id === p.id;
      var wieViele = users.filter(function(u) {
        return u.is_admin || (u.zugang || []).indexOf(p.id) >= 0;
      }).length;
      var kunden = zuordnung.jeProg[p.id] || [];
      var anmelde = kunden.filter(function(c) {
        return c.art !== "programm";
      });
      var wartet = kunden.filter(function(c) {
        return !c.freigegeben;
      }).length;
      var chips = (p.freigegeben === false ? adminChip("stillgelegt", "aus") : adminChip("läuft", "ok")) + (p.daten_url ? adminChip("Daten", "ok") : adminChip("keine Daten", "aus")) + (p.aus_client ? adminChip("Schlüssel", "ok") : adminChip("ohne Schlüssel", "warn")) + (anmelde.length ? adminChip(anmelde.length === 1 ? "Anmeldung" : anmelde.length + " Anmeldungen", "ok") : "") + (wartet ? adminChip(wartet + " wartet", "warn") : "") + (p.eingebaut || p.url ? "" : adminChip("ohne Adresse", "warn"));
      return '<button type="button" class="a-zeile adm-prog' + (gewaehlt ? " active" : "") + '" ' + (gewaehlt ? 'aria-current="true" ' : "") + 'data-action="admin-waehle" data-art="programm" data-id="' + esc(p.id) + '">' + adminLogo(p, "proj-ic adm-prog-logo") + '<span class="a-zeile-mitte"><span class="a-zeile-name">' + esc(p.name) + (p.eingebaut ? ' <span class="a-fest">fest</span>' : "") + '</span><span class="a-zeile-sub mono adm-url">' + esc(p.url || "keine Adresse") + '</span><span class="adm-chips">' + chips + '</span><span class="a-zeile-sub">' + wieViele + " mit Zugang" + (kunden.length ? " · " + kunden.length + (kunden.length === 1 ? " Schlüssel" : " Schlüssel") : "") + "</span></span></button>";
    }).join("");
    var weitere = zuordnung.gruppen.length ? zuordnung.gruppen.map(function(g) {
      var erster = g[0];
      var gewaehlt = adminAuswahl && adminAuswahl.art === "projekt" && g.some(function(c) {
        return c.id === adminAuswahl.id;
      });
      var wartet = g.filter(function(c) {
        return !c.freigegeben;
      }).length;
      var name = adminGruppenName(g);
      return '<button type="button" class="a-zeile adm-zeile' + (gewaehlt ? " active" : "") + '" ' + (gewaehlt ? 'aria-current="true" ' : "") + 'data-action="admin-waehle" data-art="projekt" data-id="' + esc(erster.id) + '"><span class="prog-ic proj-ic adm-ring" aria-hidden="true">' + esc(adminKurz({
        name: name
      })) + '</span><span class="a-zeile-mitte"><span class="a-zeile-name">' + esc(name) + '</span><span class="a-zeile-sub">' + esc(erster.besitzer_adresse || "") + (g.length > 1 ? " · " + g.length + " Schlüssel" : "") + "</span></span>" + (wartet ? adminChip("wartet", "warn") : adminChip("frei", "ok")) + "</button>";
    }).join("") : '<p class="sub adm-leer-satz">Keine weiteren Anmeldungen. Neue Projekte legt man im Entwicklerbereich an.</p>';
    function bereich(id, titel, zahl, inhalt) {
      return '<section class="adm-bereich" aria-labelledby="adm-' + id + '"><h2 class="spalten-titel adm-bereich-titel" id="adm-' + id + '">' + esc(titel) + (zahl === null ? "" : ' <span class="adm-zahl">' + zahl + "</span>") + '</h2><div class="card adm-liste-karte"><div class="a-liste">' + inhalt + "</div></div></section>";
    }
    box.innerHTML = adminHinweise(users, alleProgs, zuordnung, adminDaten.hilfe) + kennzahlen + '<div class="admin-raster"><div class="admin-links">' + bereich("menschen", "Menschen", gefiltert.length, menschen || '<p class="sub adm-leer-satz">Keiner in dieser Auswahl.</p>') + bereich("programme", "Programme", alleProgs.length, programme) + bereich("anmeldungen", "Weitere Anmeldungen", zuordnung.gruppen.length, weitere) + ahAdminSpalte() + '</div><div class="admin-rechts">' + adminDetail(users, alleProgs, clients, zuordnung) + "</div></div>";
  }
  function schalterZeile(titel, hilfe, an, aktion, id, extra) {
    return '<div class="rechte-zeile' + (an ? " an" : "") + '"><div class="rechte-text"><span class="rechte-titel">' + esc(titel) + '</span><span class="rechte-hilfe">' + hilfe + '</span></div><div class="rechte-rechts"><span class="rechte-stand ' + (an ? "frei" : "zu") + '">' + (an ? "frei" : "zu") + '</span><button type="button" class="mini-btn" data-action="' + esc(aktion) + '" data-id="' + esc(id) + '" data-an="' + (an ? "0" : "1") + '"' + (extra || "") + ">" + (an ? "Sperren" : "Freischalten") + "</button></div></div>";
  }
  function rechteKarte(u) {
    if (u.is_admin) {
      return '<div class="card"><h3>Rechte</h3><p class="sub">Der Admin hat immer alles. Daran lässt sich hier nichts stellen, und der Server weist eine Änderung ebenfalls ab. Sich selbst auszusperren ist der eine Fehler, aus dem man nicht mehr herauskommt.</p></div>';
    }
    var gesperrt = !u.verified;
    var walletHilfe = u.wallet_da ? 'Dieses Konto hat bereits einen Tresor. <b class="warn">Sperren heisst: der Mensch kommt nicht mehr an seine zwölf Wörter.</b> Seine Guthaben bleiben in der Blockkette, aber nicht über COMMONS erreichbar.' : "Noch kein Tresor angelegt. Erst mit dieser Freigabe kann sich dieses Konto eine Wallet einrichten.";
    var entwHilfe = u.keys ? "Hat " + u.keys + " Schlüssel angelegt, davon " + u.keys_frei + ' freigegeben. <b>Das Recht zu entziehen löscht keinen davon</b>, es kommt nur keiner mehr dazu. Einen einzelnen Schlüssel stillzulegen geht beim Programm unter "Anmeldung und Verbindung" oder bei "Weitere Anmeldungen".' : "Noch kein Schlüssel angelegt. Mit diesem Recht erscheint bei ihm im Profil der Entwicklerbereich.";
    var limit = '<div class="rechte-zeile' + (u.key_limit ? " an" : "") + '"><div class="rechte-text"><span class="rechte-titel">Wie viele Schlüssel</span><span class="rechte-hilfe">Ein Schlüssel ist ein Programm, das er anschließen darf. Angelegt: <b>' + (u.keys || 0) + '</b>. Die Zahl darf unter das Angelegte: bestehende Projekte laufen weiter, es kommt nur keines mehr dazu.</span></div><div class="rechte-rechts"><input type="number" class="rechte-zahl" id="keylimit-' + esc(u.id) + '" aria-label="Wie viele Schlüssel" min="0" max="100" step="1" value="' + (u.key_limit || 0) + '"><button type="button" class="mini-btn" data-action="admin-keylimit" data-id="' + esc(u.id) + '">Setzen</button></div></div>';
    return '<div class="card' + (gesperrt ? " rechte-aus" : "") + '"><h3>Rechte</h3>' + (gesperrt ? '<p class="sub warn">Dieses Konto ist nicht freigeschaltet. Solange das so ist, gilt keiner der Schalter hier unten, auch wenn er auf "frei" steht. Erst das Konto oben freischalten.</p>' : "") + schalterZeile("Wallet", walletHilfe, !!u.wallet_frei, "admin-wallet", u.id, ' data-tresor="' + (u.wallet_da ? "1" : "0") + '"') + schalterZeile("Entwickler", entwHilfe, !!u.entwickler, "admin-entwickler", u.id, "") + limit + "</div>";
  }
  function adminDetail(users, alleProgs, clients, zuordnung) {
    zuordnung = zuordnung || adminZuordnen(alleProgs, clients, adminIdsVon(users));
    if (!adminAuswahl) {
      return '<div class="a-leer"><div>Tippe links auf einen Menschen, ein Programm oder ein Projekt.<br>Hier steht dann, was dort freigeschaltet und was gesperrt ist.</div></div>';
    }
    if (adminAuswahl.art === "mensch") {
      var u = users.filter(function(x) {
        return x.id === adminAuswahl.id;
      })[0];
      if (!u) {
        return '<div class="a-leer">Dieses Konto gibt es nicht mehr.</div>';
      }
      var stand = u.is_admin ? adminChip("Admin", "ok") : u.verified ? adminChip("freigeschaltet", "ok") : u.confirmed ? adminChip("wartet auf dich", "warn") : adminChip("unbestätigt", "aus");
      var knopf = u.is_admin ? "" : u.verified ? '<button type="button" class="btn-ghost danger" data-action="admin-verify" data-id="' + esc(u.id) + '" data-v="0">Konto sperren</button>' : '<button type="button" class="btn" data-action="admin-verify" data-id="' + esc(u.id) + '" data-v="1">Konto freischalten</button>';
      var zug = u.zugang || [];
      var progZeilen = alleProgs.map(function(p) {
        var an = u.is_admin || zug.indexOf(p.id) >= 0;
        return '<div class="a-prog-zeile">' + adminLogo(p, "proj-ic") + '<span class="a-prog-name">' + esc(p.name) + '</span><span class="a-prog-stand ' + (an ? "frei" : "zu") + '">' + (an ? "freigeschaltet" : "gesperrt") + "</span>" + (u.is_admin ? "" : '<button type="button" class="mini-btn" data-action="admin-zugang" data-id="' + esc(u.id) + '" data-prog="' + esc(p.id) + '" data-an="' + (an ? "0" : "1") + '">' + (an ? "Zusperren" : "Freischalten") + "</button>") + "</div>";
      }).join("");
      return '<div class="card"><div class="a-detail-kopf">' + UI.avatar(u.name, null, u) + '<div><div class="a-detail-titel" role="heading" aria-level="2" tabindex="-1">' + esc(u.name) + " " + stand + '</div><div class="a-detail-sub">' + esc(u.address) + " · " + esc(activityText(u)) + "</div></div></div>" + (knopf ? '<div class="btn-row">' + knopf + "</div>" : "") + "</div>" + rechteKarte(u) + '<div class="card adm-freischaltungen"><h3>Freischaltungen je Programm</h3><p class="sub">Zwei Schritte: erst das Konto freischalten, dann jedes Programm einzeln. Was hier gesperrt steht, sieht dieser Mensch gar nicht.</p>' + progZeilen + "</div>" + (u.is_admin || u.handle === "commons" ? "" : adminRettKarte(u)) + (u.is_admin ? "" : '<div class="card gefahr-karte"><h3>Konto löschen</h3><p class="sub">Danach ist dieser Mensch vollständig weg: Post, Chat, Anrufe, Termine, Sticker, Geräte, Freischaltungen und <b>seine Wallet</b>. Das lässt sich nicht zurücknehmen, und es gibt keine Kopie davon.</p><div class="btn-row"><button type="button" class="btn-ghost danger" data-action="admin-loeschen" data-id="' + esc(u.id) + '">Was wäre weg?</button></div></div>');
    }
    var progId = adminAuswahl.art === "programm" ? adminAuswahl.id : null;
    if (adminAuswahl.art === "projekt") {
      Object.keys(zuordnung.jeProg).some(function(k) {
        if (zuordnung.jeProg[k].some(function(c) {
          return c.id === adminAuswahl.id;
        })) {
          progId = k;
          return true;
        }
        return false;
      });
    }
    if (progId) {
      var p2 = alleProgs.filter(function(x) {
        return x.id === progId;
      })[0];
      if (!p2) {
        return '<div class="a-leer">Dieses Programm gibt es nicht mehr.</div>';
      }
      var mitZugang = users.filter(function(x) {
        return x.is_admin || (x.zugang || []).indexOf(p2.id) >= 0;
      });
      var kunden2 = zuordnung.jeProg[p2.id] || [];
      return '<div class="card"><div class="a-detail-kopf">' + adminLogo(p2, "proj-ic") + '<div><div class="a-detail-titel" role="heading" aria-level="2" tabindex="-1">' + esc(p2.name) + '</div><div class="a-detail-sub">' + (p2.eingebaut ? "Fest eingebautes Programm" : "Fremdes Projekt") + " · " + mitZugang.length + ' mit Zugang</div><div class="adm-chips">' + (p2.freigegeben === false ? adminChip("stillgelegt", "aus") : adminChip("läuft", "ok")) + (p2.daten_url ? adminChip("Daten angeschlossen", "ok") : adminChip("noch keine Daten", "aus")) + (kunden2.length ? adminChip(kunden2.length + " Schlüssel", "ok") : "") + '</div></div></div><h4 class="erl-titel">Programm-Adresse</h4>' + (p2.eingebaut ? '<div class="a-adresse">' + esc(p2.url || "noch keine Adresse hinterlegt") + '</div><p class="sub" style="margin-top:8px"><span class="a-fest">fest eingebaut</span> Diese Adresse wird hier nicht geändert. COMMONS bezieht Daten aus diesem Programm; eine falsche Adresse würde die Zahlen und den Eintritt zugleich abreißen. Der Server weist eine Änderung ebenfalls ab, nicht nur diese Anzeige.</p>' : '<input type="text" id="progurl-' + esc(p2.id) + '" aria-label="Programm-Adresse" value="' + esc(p2.url || "") + '" placeholder="https://..." autocomplete="off" spellcheck="false"><div class="btn-row"><button type="button" class="btn-ghost" data-action="admin-program-save" data-id="' + esc(p2.id) + '">Adresse speichern</button></div>') + '<h4 class="erl-titel">Daten-Adresse</h4><p class="sub">Hierher fragt COMMONS die Zahlen für Kalender und Statistik. Das ist nicht die Adresse für Menschen.</p><input type="text" id="progdaten-' + esc(p2.id) + '" aria-label="Daten-Adresse" value="' + esc(p2.daten_url || "") + '" placeholder="https://..." autocomplete="off" spellcheck="false"><div class="btn-row"><button type="button" class="btn-ghost" data-action="admin-daten-save" data-id="' + esc(p2.id) + '">Daten-Adresse speichern</button><button type="button" class="btn-ghost" data-action="admin-schluessel" data-id="' + esc(p2.id) + '">Schlüssel anzeigen</button></div><div id="schluessel-' + esc(p2.id) + '"></div></div><div class="card"><h3>Schlüssel dieses Programms</h3>' + (p2.aus_client ? '<div class="pk-zeile"><span class="pk-label">Kennung</span><span class="mono">' + esc(p2.aus_client) + '</span></div><p class="sub">Genau ein Schlüssel je Programm, und genau ein Programm je Schlüssel. Die Datenbank hält beide Richtungen. Das Geheimnis dazu gab es einmal beim Anlegen; ein neues gibt es nur mit einem neuen Schlüssel.</p>' + (p2.eingebaut ? '<p class="sub">Dieses Programm ist fest eingebaut. Nimmst du dem Schlüssel unten bei „Anmeldung und Verbindung" die Freigabe, bleibt das Programm trotzdem an: sonst wäre es mit einem Klick für alle weg.</p>' : "") : '<p class="sub">Dieses Programm hat <b>keinen eigenen Schlüssel</b>. Es steht seit der Entwicklung von Hand in der Tabelle. Mit einem Schlüssel ist es genauso angeschlossen wie jedes fremde Programm, und nichts an ihm ist mehr im Quelltext verdrahtet.</p><p class="sub">Das Geheimnis siehst du <b>nur einmal</b>, direkt nach dem Anlegen.</p><div class="btn-row"><button type="button" class="btn" data-action="admin-prog-schluessel" data-id="' + esc(p2.id) + '">Schlüssel anlegen</button></div>') + '</div><div class="card adm-verbindung"><h3>Anmeldung und Verbindung</h3>' + (kunden2.length ? '<p class="sub">Über diese Schlüssel meldet man sich bei ' + esc(p2.name) + " mit COMMONS an, verbindet sein Konto und holt COMMONS die Zahlen. Jeder Schlüssel hat seine eigene Freigabe. Ein freigegebener Schlüssel darf COMMONS-Konten fragen, wer sie sind: Name, Adresse und ob das Konto verifiziert ist, sonst nichts.</p>" + kunden2.map(adminKundeBlock).join("") : '<p class="sub">Für dieses Programm ist kein Schlüssel eingetragen. Anmelden über COMMONS geht dann nur über die Freischaltung je Mensch (Code per Post).</p>') + '</div><div class="card"><h3>Wer hat Zugang</h3>' + (mitZugang.length ? '<div class="a-liste">' + mitZugang.map(function(x) {
        return '<button type="button" class="a-zeile" data-action="admin-waehle" data-art="mensch" data-id="' + esc(x.id) + '">' + UI.avatar(x.name, null, x) + '<span class="a-zeile-mitte"><span class="a-zeile-name">' + esc(x.name) + '</span><span class="a-zeile-sub">' + esc(x.address) + "</span></span></button>";
      }).join("") + "</div>" : '<p class="sub">Noch niemand.</p>') + "</div>";
    }
    var gruppe = zuordnung.gruppen.filter(function(g) {
      return g.some(function(c) {
        return c.id === adminAuswahl.id;
      });
    })[0];
    if (!gruppe) {
      return '<div class="a-leer">Dieses Projekt gibt es nicht mehr.</div>';
    }
    var c2 = gruppe[0];
    var gName = adminGruppenName(gruppe);
    return '<div class="card"><div class="a-detail-kopf"><span class="erl-ring">' + esc(gName.slice(0, 1).toUpperCase()) + '</span><div><div class="a-detail-titel" role="heading" aria-level="2" tabindex="-1">' + esc(gName) + '</div><div class="a-detail-sub">' + esc(c2.besitzer_name || "") + " · " + esc(c2.besitzer_adresse || "") + '</div></div></div><p class="sub">Ein freigegebenes Projekt darf COMMONS-Konten fragen, wer sie sind. Es bekommt Name, Adresse und ob das Konto verifiziert ist, sonst nichts. Die Freischaltung je Mensch bleibt davon unberührt.</p>' + gruppe.map(adminKundeBlock).join("") + "</div>";
  }
  function loeschenBlattZeigen(j) {
    var k = j.konto || {};
    var w = j.weg || {};
    var b = j.bleibt || {};
    function zeile(name, wert) {
      return '<div class="pk-zeile"><span class="pk-label">' + esc(name) + "</span><span>" + wert + "</span></div>";
    }
    var wallethinweis = w.wallet ? '<div class="notice warn" style="margin-top:10px"><b>Dieser Mensch hat eine Wallet.</b> Sein Tresor wird gelöscht, und damit sind seine zwölf Wörter über COMMONS für immer weg. Hat er sie nirgends sonst aufgeschrieben, ist das darin liegende Guthaben verloren. Nicht von COMMONS eingezogen: unerreichbar, für alle. <b>Red vorher mit ihm.</b> Was auf seiner Wallet liegt, kann COMMONS weder sehen noch holen; wenn etwas zurückkommen soll, muss er es selbst überweisen, solange er noch hereinkommt.</div><div class="notice" style="margin-top:8px">Willst du ihn nur vorerst stoppen: oben die <b>Wallet sperren</b> oder das <b>Konto sperren</b>. Beides lässt sich zurücknehmen, das Löschen hier nicht.</div>' : "";
    var progs = b.programme || [];
    var proghinweis = progs.length ? '<div class="notice" style="margin-top:10px"><b>Das bleibt stehen:</b> ' + progs.length + (progs.length === 1 ? " Programm" : " Programme") + " von ihm (" + progs.map(function(g) {
      return esc(g.name || g.id);
    }).join(", ") + "), benutzt von " + (b.fremde_nutzer || 0) + ' Menschen. Sie laufen weiter, verlieren aber Besitzer und Schlüssel. Sollen sie auch weg, nimm ihnen vorher beim Programm unter „Anmeldung und Verbindung" die Freigabe.</div>' : "";
    UI.openSheet('<div class="sheet-title">' + esc(k.name || "") + ' löschen?</div><p class="sub">' + esc(k.address || "") + '</p><p class="sub" style="margin-top:10px">Das wird gelöscht:</p>' + zeile("Post", w.post || 0) + zeile("Nachrichten", w.nachrichten || 0) + zeile("Anrufe", w.anrufe || 0) + zeile("Termine", w.termine || 0) + zeile("Sticker", w.sticker || 0) + zeile("Angemeldete Geräte", w.geraete || 0) + zeile("Freischaltungen", w.freischaltungen || 0) + zeile("Schlüssel", w.schluessel || 0) + zeile("Wallet", w.wallet ? '<b class="neg">ja, ein Tresor</b>' : "keine") + wallethinweis + proghinweis + '<label class="lbl" for="loesch-bestaetigung" style="margin-top:14px">Tipp zur Bestätigung den Benutzernamen ab: <b>' + esc(k.handle || "") + '</b></label><input type="text" id="loesch-bestaetigung" aria-describedby="loesch-hinweis" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" placeholder="' + esc(k.handle || "") + '"><p class="sub" id="loesch-hinweis" role="status"' + (designNeu() ? "" : ' style="min-height:18px;color:var(--amber)"') + '></p><div class="btn-row" style="margin-top:6px" id="loesch-knoepfe"><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button><button type="button" class="btn-ghost danger" data-action="admin-loeschen-schritt2" disabled id="loesch-knopf" data-id="' + esc(k.id || "") + '" data-handle="' + esc(k.handle || "") + '" data-wallet="' + (w.wallet ? "1" : "0") + '" data-name="' + esc(k.name || "") + '">Weiter</button></div>');
    loeschFeldBeleben(String(k.handle || ""));
  }
  function loeschFeldBeleben(handle) {
    var feld = document.getElementById("loesch-bestaetigung");
    var knopf = document.getElementById("loesch-knopf");
    if (!feld || !knopf) {
      return;
    }
    function pruefen() {
      var passt = (feld.value || "").trim().toLowerCase() === handle.toLowerCase();
      knopf.disabled = !passt;
      var h = document.getElementById("loesch-hinweis");
      if (h) {
        h.textContent = passt ? "" : feld.value ? "Stimmt noch nicht." : "";
      }
      if (!passt && feld.value) {
        feld.setAttribute("aria-invalid", "true");
      } else {
        feld.removeAttribute("aria-invalid");
      }
    }
    feld.addEventListener("input", pruefen);
    pruefen();
  }
  function adminAuswahlLeeren() {
    adminAuswahl = null;
  }
  function rettMeldung(el, text, ton) {
    if (!el) {
      return;
    }
    el.textContent = text || "";
    if (ton && text) {
      el.setAttribute("data-ton", ton);
    } else {
      el.removeAttribute("data-ton");
    }
  }
  function hakenFehler(haken2) {
    haken2.setAttribute("aria-invalid", "true");
    haken2.setAttribute("aria-describedby", "admin-rett-msg");
    haken2.addEventListener("change", function weg() {
      haken2.removeAttribute("aria-invalid");
      haken2.removeEventListener("change", weg);
      var m = document.getElementById("admin-rett-msg");
      if (m && m.getAttribute("data-ton") === "fehler") {
        rettMeldung(m, "", "");
      }
    });
  }
  function geheimWache() {
    var wurzel = document.getElementById("sheet-root");
    var geheim = wurzel ? wurzel.querySelector("[data-adm-geheim]") : null;
    if (!geheim) {
      return;
    }
    function wache(ev) {
      if (!geheim.isConnected) {
        weg();
        return void 0;
      }
      ev.preventDefault();
      ev.returnValue = "";
      return "";
    }
    var mo = null;
    function weg() {
      window.removeEventListener("beforeunload", wache);
      if (mo) {
        mo.disconnect();
        mo = null;
      }
    }
    window.addEventListener("beforeunload", wache);
    if (window.MutationObserver) {
      mo = new MutationObserver(function() {
        if (!geheim.isConnected) {
          weg();
        }
      });
      mo.observe(wurzel, {
        childList: true,
        subtree: true
      });
    }
  }
  var gemStand = null;
  var gemTeil = "medien";
  function profilBlattZeigen(u) {
    gemStand = null;
    gemTeil = "medien";
    UI.openSheet(gemKopf(u) + '<div id="gem-inhalt"><p class="sub">Wird geladen …</p></div>');
    Api.call("chat_gemeinsam", {
      with_user: u.id
    }).then(function(j) {
      gemStand = {
        u: u,
        daten: j
      };
      gemBlattZeichnen();
    }).catch(function(e) {
      var box = document.getElementById("gem-inhalt");
      if (box) {
        box.innerHTML = '<p class="sub">' + esc(e.message) + "</p>";
      }
    });
  }
  function gemKopf(u) {
    return '<div class="gem-kopf">' + UI.avatar(u.name, "#2dd4bf", u) + '<div class="gem-kopf-text"><div class="gem-name">' + esc(u.name) + '</div><div class="sub">' + esc(u.address) + "</div></div></div>";
  }
  function sichereAdresse(roh) {
    var t = String(roh || "").trim();
    return /^https?:\/\//i.test(t) ? t : "";
  }
  function kurzeAdresse(roh) {
    var t = String(roh || "").replace(/^https?:\/\//i, "");
    return t.length > 60 ? t.slice(0, 58) + "…" : t;
  }
  function gemBlattZeichnen() {
    var box = document.getElementById("gem-inhalt");
    if (!box || !gemStand) {
      return;
    }
    var z = gemStand.daten.zahlen || {};
    var medien = gemStand.daten.medien || [];
    var links = gemStand.daten.links || [];
    function kachel(name, wert) {
      return '<div class="gem-zahl"><b>' + wert + "</b><span>" + esc(name) + "</span></div>";
    }
    var zahlen = '<div class="gem-zahlen">' + kachel("Nachrichten", z.nachrichten || 0) + kachel("Fotos", z.fotos || 0) + kachel("Sprache", z.toene || 0) + kachel("Sticker", z.sticker || 0) + kachel("Links", z.links || 0) + "</div>" + (gemStand.daten.seit ? '<p class="sub gem-seit">Ihr schreibt euch seit ' + esc(new Date(gemStand.daten.seit).toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    })) + ".</p>" : "") + (z.gekuerzt ? '<p class="sub gem-seit">Gezählt wurden die letzten 1500 Nachrichten. Davor gibt es mehr.</p>' : "");
    var fotos = medien.filter(function(m) {
      return m.art !== "ton";
    });
    var toene = medien.filter(function(m) {
      return m.art === "ton";
    });
    if (gemTeil === "medien") {
      gemTeil = "fotos";
    }
    function reiter(teil, name, n) {
      return '<button type="button" class="modus-knopf' + (gemTeil === teil ? " active" : "") + '" data-action="gem-teil" data-teil="' + teil + '">' + name + " <small>" + n + "</small></button>";
    }
    var umschalter = '<div class="modus-leiste gem-leiste">' + reiter("fotos", "Fotos", fotos.length) + reiter("sprache", "Sprache", toene.length) + reiter("links", "Links", links.length) + '</div><p class="sub gem-hilfe">Antippen öffnet, doppelt antippen zeigt die Stelle im Chat.</p>';
    var inhalt;
    if (gemTeil === "links") {
      inhalt = links.length ? '<div class="gem-links">' + links.map(function(l) {
        var adr = sichereAdresse(l.url);
        if (!adr) {
          return "";
        }
        return '<div class="gem-link-reihe"><a class="gem-link" href="' + esc(adr) + '" target="_blank" rel="noopener noreferrer"><span class="gem-link-text">' + esc(kurzeAdresse(adr)) + '</span><span class="gem-link-zeit">' + esc(new Date(l.created_at).toLocaleDateString("de-DE")) + (l.von_mir ? " · von dir" : "") + "</span></a>" + (l.id ? '<button type="button" class="btn-ghost btn-small" data-action="gem-zeigen" data-mid="' + esc(l.id) + '">Im Chat</button>' : "") + "</div>";
      }).join("") + "</div>" : '<p class="sub">Ihr habt euch noch keinen Link geschickt.</p>';
    } else if (gemTeil === "sprache") {
      inhalt = toene.length ? '<div class="gem-raster">' + toene.map(function(m) {
        var sek = Math.round(Number(m.anhang_dauer) || 0);
        return '<button type="button" class="gem-kachel gem-ton" data-gem-tipp="' + esc(m.id) + '" data-gem-art="ton" title="Sprachnachricht"><span class="gem-ton-zeichen">♪</span><span class="gem-ton-zeit">' + (sek ? sek + "s" : "Ton") + "</span></button>";
      }).join("") + "</div>" : '<p class="sub">Noch keine Sprachnachricht.</p>';
    } else {
      inhalt = fotos.length ? '<div class="gem-raster">' + fotos.map(function(m) {
        return '<button type="button" class="gem-kachel" data-gem-tipp="' + esc(m.id) + '" data-gem-art="foto"><img data-med-id="' + esc(m.id) + '" alt="Foto"></button>';
      }).join("") + "</div>" : '<p class="sub">Noch kein Foto.</p>';
    }
    box.innerHTML = zahlen + umschalter + inhalt;
    if (gemTeil === "fotos") {
      medienNachladen();
    }
  }
  var gemTippUhr = null, gemTippId = null;
  function gemZeigen(mid) {
    UI.closeSheet();
    var u = gemStand && gemStand.u;
    if (u && (!chatPartner || chatPartner.id !== u.id)) {
      openThread(u);
      setTimeout(function() {
        zuNachricht(mid);
      }, 900);
      return;
    }
    zuNachricht(mid);
  }
  document.addEventListener("click", function(ev) {
    var k = ev.target && ev.target.closest ? ev.target.closest("[data-gem-tipp]") : null;
    if (!k) {
      return;
    }
    var id = k.getAttribute("data-gem-tipp"), art = k.getAttribute("data-gem-art");
    if (gemTippUhr && gemTippId === id) {
      clearTimeout(gemTippUhr);
      gemTippUhr = null;
      gemTippId = null;
      gemZeigen(id);
      return;
    }
    clearTimeout(gemTippUhr);
    gemTippId = id;
    gemTippUhr = setTimeout(function() {
      gemTippUhr = null;
      gemTippId = null;
      if (art === "foto") {
        anhangHolen(id).then(function(url) {
          UI.openSheet('<div class="foto-gross"><img src="' + esc(url) + '" alt="Foto"></div><div class="btn-row"><a class="btn btn-ghost" href="' + esc(url) + '" download="commons-foto.jpg">Speichern</a><button type="button" class="btn btn-ghost" data-action="gem-zeigen" data-mid="' + esc(id) + '">Im Chat zeigen</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Schließen</button></div>');
        }).catch(function(e) {
          UI.toast(e && e.message ? e.message : "Foto nicht ladbar.");
        });
      } else {
        gemZeigen(id);
      }
    }, 280);
  });
  function medienNachladen() {
    var offen = Array.prototype.slice.call(document.querySelectorAll("img[data-med-id]:not([src])"));
    var i = 0;
    function weiter() {
      if (i >= offen.length) {
        return;
      }
      var el = offen[i++];
      anhangHolen(el.getAttribute("data-med-id")).then(function(url) {
        if (el.parentNode) {
          el.src = url;
        }
      }).catch(function() {
        if (el.parentNode) {
          el.parentNode.classList.add("gem-kachel-weg");
        }
      }).then(weiter, weiter);
    }
    weiter();
  }
  function wannText(ms, vorbei) {
    var d = Math.abs(ms), min = Math.round(d / 6e4), std = Math.round(d / 36e5), tage = Math.round(d / 864e5);
    var t = min < 2 ? "gerade eben" : min < 60 ? min + " Min." : std < 48 ? std + " Std." : tage + " Tagen";
    if (t === "gerade eben") {
      return t;
    }
    return (vorbei ? "vor " : "in ") + t;
  }
  function geraetZeile(x, neueTuer, zfTraegt) {
    var jetzt = Date.now();
    var zuletzt = new Date(x.zuletzt).getTime();
    var status;
    if (neueTuer) {
      var ab = x.laeuft_ab ? new Date(x.laeuft_ab).getTime() : NaN;
      status = x.haupt ? '<b class="geraet-haupt">Hauptgerät</b> · bleibt angemeldet' + (zfTraegt ? " · trägt deine Zwei-Faktor-Anmeldung" : "") : '<span class="geraet-an">angemeldet</span>' + (isNaN(ab) ? "" : " · ohne Nutzung abgemeldet " + esc(wannText(ab - jetzt, false)));
    } else {
      status = isNaN(zuletzt) ? "zuletzt aktiv ?" : "zuletzt aktiv " + esc(wannText(jetzt - zuletzt, true));
    }
    var aktiv = !neueTuer || isNaN(zuletzt) || x.dieses ? "" : " · zuletzt aktiv " + esc(wannText(jetzt - zuletzt, true));
    var knopf = "";
    if (!x.dieses && x.id) {
      knopf = '<button type="button" class="mini-btn" data-action="geraet-weg" data-id="' + esc(x.id) + '"' + (neueTuer && x.haupt ? ' data-haupt="1"' : "") + ">Abmelden</button>";
    } else if (x.dieses && neueTuer) {
      knopf = x.haupt ? zfTraegt ? "" : '<button type="button" class="mini-btn" data-action="geraet-haupt-weg">Hauptgerät aufheben</button>' : '<button type="button" class="mini-btn" data-action="geraet-haupt">Als Hauptgerät festlegen</button>';
    }
    return '<div class="pk-zeile geraet-zeile"><span class="pk-label">' + (x.dieses ? "<b>Dieses Gerät</b>" : esc(x.name || "Anderes Gerät")) + (x.dieses && x.name ? ' <span class="sub">' + esc(x.name) + "</span>" : "") + '</span><span class="sub">' + status + aktiv + (x.ip_kurz ? " · Netz " + esc(x.ip_kurz) : "") + (x.stufe === 2 ? " · mit zweitem Faktor" : "") + "</span>" + knopf + "</div>";
  }
  function geraeteZeichnen() {
    var box = document.getElementById("geraete-liste");
    if (!box) {
      return;
    }
    Api.call("geraete_liste").then(function(j) {
      var g = (j.geraete || []).slice();
      if (!g.length) {
        box.innerHTML = '<p class="sub">Nur dieses Gerät.</p>';
        return;
      }
      var neueTuer = g.some(function(x) {
        return x && (x.haupt !== void 0 || x.laeuft_ab !== void 0);
      });
      var meins = g.filter(function(x) {
        return x.dieses;
      })[0];
      if (meins && neueTuer) {
        sitzungMerken(!!meins.haupt, meins.id);
      }
      var zfTraegt = zfWegeAn();
      geraeteTraegt = zfTraegt;
      g.sort(function(a, b) {
        if (!!a.dieses !== !!b.dieses) {
          return a.dieses ? -1 : 1;
        }
        if (!!a.haupt !== !!b.haupt) {
          return a.haupt ? -1 : 1;
        }
        return String(b.zuletzt || "") < String(a.zuletzt || "") ? -1 : 1;
      });
      var andere = g.filter(function(x) {
        return !x.dieses;
      }).length;
      var oben = g.slice(0, 3), rest = g.slice(3);
      box.innerHTML = oben.map(function(x) {
        return geraetZeile(x, neueTuer, zfTraegt);
      }).join("") + (rest.length ? '<details class="geraete-mehr"><summary>' + (rest.length === 1 ? "1 weiteres Gerät zeigen" : "Weitere " + rest.length + " Geräte zeigen") + "</summary>" + rest.map(function(x) {
        return geraetZeile(x, neueTuer, zfTraegt);
      }).join("") + "</details>" : "") + '<p class="sub" style="margin-top:10px">' + (neueTuer ? "Ein Gerät, das 14 Tage nicht benutzt wird, meldet sich von selbst ab, jede Anmeldung endet spätestens nach 30 Tagen. Meldest du dich auf demselben Gerät in einem anderen Browser oder in der App an (gleiches System, gleiches Netz), meldet sich die ältere Anmeldung dort ab. Dein Hauptgerät bleibt angemeldet, und dort kannst du einen neuen Zugangscode auch ohne den alten bekommen." : "Ein Gerät, das du 90 Tage nicht benutzt, meldet sich von selbst ab.") + "</p>" + (zfTraegt && meins && meins.haupt ? '<p class="sub">Solange Zwei-Faktor an ist, lässt sich das Hauptgerät nicht aufheben, nur ersetzen: auf dem neuen Gerät „Als Hauptgerät festlegen“.</p>' : "") + (andere ? '<div class="btn-row"><button type="button" class="btn-ghost btn-danger" data-action="geraete-weg">Alle anderen abmelden</button></div>' : '<p class="sub">Sonst ist nichts angemeldet.</p>');
    }).catch(function(e) {
      pfLadeFehler(box, "geraete", e);
    });
  }
  function geraetAbmelden(gid) {
    Api.call("geraet_abmelden", {
      id: gid
    }).then(function() {
      meldeZeile(document.getElementById("geraete-msg"), "Gerät abgemeldet.");
      geraeteZeichnen();
    }).catch(function(e) {
      meldeZeile(document.getElementById("geraete-msg"), e.message);
    });
  }
  function geraeteAlleAbmelden() {
    Api.call("geraete_abmelden").then(function(j) {
      meldeZeile(document.getElementById("geraete-msg"), j.abgemeldet + " Gerät(e) abgemeldet.");
      geraeteZeichnen();
    }).catch(function(e) {
      meldeZeile(document.getElementById("geraete-msg"), e.message);
    });
  }
  var PF_LADEN_TITEL = {
    zf: "Der Stand der Zwei-Faktor-Anmeldung kam nicht an",
    geraete: "Die Liste der Geräte kam nicht an",
    verlauf: "Der Sicherheitsverlauf kam nicht an"
  };
  function pfLadeFehler(el, was, e) {
    if (!el) {
      return;
    }
    var warum = e && e.netz ? "Dein Gerät erreicht den Server von COMMONS gerade nicht." : e && e.status >= 500 ? "Der Server von COMMONS antwortet gerade nicht." : "Der Server hat abgelehnt: " + String(e && e.message || "ohne Grund").slice(0, 200);
    var schritte = e && e.netz ? [ "Prüf WLAN oder mobile Daten.", "Tippe auf „Noch einmal“." ] : e && e.status >= 500 ? [ "Warte eine Minute.", "Tippe auf „Noch einmal“." ] : [ "Tippe auf „Noch einmal“.", "Kommt es wieder, lade die Seite neu." ];
    el.innerHTML = '<div class="n-zustand n-fehler pf-ladefehler" role="alert"><p class="n-zustand-titel"><b>' + esc(PF_LADEN_TITEL[was] || "Das kam nicht an") + '</b></p><p class="n-zustand-warum">' + esc(warum) + '</p><ol class="n-zustand-schritte">' + schritte.map(function(x) {
      return "<li>" + esc(x) + "</li>";
    }).join("") + '</ol><div class="btn-row"><button type="button" class="btn-ghost btn-small" data-action="pf-neu-laden" data-was="' + esc(was) + '">Noch einmal</button></div></div>';
  }
  function hauptSetzen() {
    var z = Api.zweifaktor;
    if (zfWegeAn()) {
      UI.openSheet('<div class="sheet-title">Als Hauptgerät festlegen</div>' + (!(zfWege() || {}).freigabe && !(zfWege() || {}).code ? '<p class="sub" style="margin-bottom:10px">Dieses Gerät wird dein Hauptgerät. Deine Passkeys bleiben, wie sie sind. Gleich fragt COMMONS nach deinem zweiten Faktor.</p>' : '<p class="sub" style="margin-bottom:10px">Deine Zwei-Faktor-Anmeldung liegt danach auf diesem Gerät. War ein anderes Gerät dein Hauptgerät, kann es danach nichts mehr freigeben und keine Codes mehr zeigen. Gleich fragt COMMONS nach deinem zweiten Faktor.</p>' + zfSpeicherSatz()) + (zfCodeFaelltBeimWechsel() ? '<div class="notice warn zf-hinweis" id="hg-code-weg">Dein Code vom Hauptgerät fällt dabei weg: höchstens zwei Wege, und du hast schon drei. Willst du ihn danach wieder, nimm im Profil zuerst einen anderen Weg weg.</div>' : "") + '<p class="sub err-text" id="hg-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="geraet-haupt-zf">Festlegen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
      return;
    }
    if (z && z.aktiv) {
      hauptSenden("geraet_haupt", {}, "hg-msg");
      return;
    }
    UI.openSheet('<div class="sheet-title">Als Hauptgerät festlegen</div><p class="sub" style="margin-bottom:10px">Das Hauptgerät bleibt angemeldet, auch wenn du es länger nicht benutzt. Dort bekommst du einen neuen Zugangscode auch dann, wenn du den alten vergessen hast. Nimm dafür nur ein Gerät, das nur du benutzt und das gesperrt ist. Es gibt immer nur ein Hauptgerät.</p><p class="sub" style="margin-bottom:10px">Zur Sicherheit gib deinen Zugangscode ein:</p><input type="password" id="hg-code" aria-label="Zugangscode" aria-describedby="hg-msg" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="CMN-XXXX-XXXX-XXXX"><p class="sub err-text" id="hg-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="geraet-haupt-ok">Festlegen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function hauptSenden(aktion, d, msgId) {
    var el = document.getElementById(msgId);
    meldeZeile(el, "Einen Moment …");
    Api.call(aktion, d).then(function(j) {
      sitzungMerken(!!j.haupt);
      meldeZeile(document.getElementById(msgId), "");
      UI.closeSheet();
      UI.toast(j.haupt ? "Dieses Gerät ist jetzt dein Hauptgerät." : "Dieses Gerät ist kein Hauptgerät mehr.");
      geraeteZeichnen();
    }).catch(function(e) {
      var el2 = document.getElementById(msgId);
      if (el2) {
        meldeZeile(el2, e.message);
      } else {
        UI.toast(e.message);
      }
    });
  }
  function newCode() {
    var z = Api.zweifaktor;
    if (z && z.aktiv) {
      newCodeSenden({}, "code-msg");
      return;
    }
    if (Api.sitzung && Api.sitzung.haupt) {
      UI.openSheet('<div class="sheet-title">Neuer Zugangscode</div><p class="sub" style="margin-bottom:10px">Dieses Gerät ist dein Hauptgerät, deshalb brauchst du den alten Code nicht. Danach gilt nur noch der neue, und alle anderen Geräte werden abgemeldet.</p><p class="sub err-text" id="nc-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="profil-new-code-haupt">Neuen Code erzeugen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
      return;
    }
    UI.openSheet('<div class="sheet-title">Neuer Zugangscode</div><p class="sub" style="margin-bottom:10px">Zur Sicherheit gib zuerst deinen bisherigen Zugangscode ein. Danach gilt nur noch der neue, und alle anderen Geräte werden abgemeldet.</p><input type="password" id="nc-alt" aria-label="Bisheriger Zugangscode" aria-describedby="nc-msg" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="CMN-XXXX-XXXX-XXXX"><p class="sub err-text" id="nc-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="profil-new-code-ok">Neuen Code erzeugen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function newCodeSenden(d, msgId) {
    var el = document.getElementById(msgId);
    meldeZeile(el, "Erzeuge neuen Code …");
    Api.call("new_code", d).then(function(j) {
      UI.openSheet('<div class="sheet-title">Neuer Zugangscode</div><p class="sub" style="margin-bottom:12px">Der alte Code ist ab sofort ungültig. Diesen hier sichern:</p><div class="code-box" data-schutz="Der neue Code wird nicht noch einmal angezeigt. Der alte gilt nicht mehr.">' + esc(j.code) + "</div>" + (j.abgemeldet ? '<p class="sub" style="margin-top:8px">' + esc(String(j.abgemeldet)) + " andere(s) Gerät(e) wurden abgemeldet.</p>" : "") + '<div class="btn-row" style="margin-top:12px"><button type="button" class="btn-ghost" data-action="copy-any" data-copy="' + esc(j.code) + '">Kopieren</button><button type="button" class="btn" data-action="close-sheet">Gespeichert</button></div>');
      meldeZeile(document.getElementById("code-msg"), "");
      geraeteZeichnen();
    }).catch(function(e) {
      if (e && e.status === 403 && Api.sitzung && Api.sitzung.haupt && !document.getElementById("nc-alt")) {
        sitzungMerken(false);
        newCode();
        var neuMsg = document.getElementById("nc-msg");
        meldeZeile(neuMsg, "Dieses Gerät ist nicht mehr dein Hauptgerät. Bitte den bisherigen Zugangscode eingeben.");
        return;
      }
      meldeZeile(document.getElementById(msgId), e.message);
    });
  }
  var zfStand = null;
  function zfDatum(t) {
    var d = new Date(t);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("de-DE");
  }
  var geraeteTraegt = null;
  var zfLaeuft = false;
  function sitzungMerken(haupt, id) {
    var alt = Api.sitzung;
    var neu = {
      haupt: !!haupt
    };
    var sid = typeof id === "string" && id ? id : alt && typeof alt.id === "string" ? alt.id : "";
    if (sid) {
      neu.id = sid;
    }
    Api.sitzung = neu;
  }
  function zfWege() {
    var z = Api.zweifaktor;
    if (z && z.wege && typeof z.wege === "object") {
      return z.wege;
    }
    if (zfStand && zfStand.wege && typeof zfStand.wege === "object") {
      return zfStand.wege;
    }
    return null;
  }
  function zfWegeAn() {
    var w = zfWege();
    return !!(w && (w.code || w.freigabe || w.passkey));
  }
  function zfZeichnen() {
    var box = document.getElementById("zf-inhalt");
    if (!box) {
      return;
    }
    var gefragt = Date.now();
    Api.call("zweifaktor_stand").then(function(s) {
      s = s || {};
      zfStand = s;
      if (!s.wege || typeof s.wege !== "object" || !Api.wegeAufraeumen) {
        zfAltZeichnen(s);
        return null;
      }
      if (Api.zweifaktor) {
        Api.zweifaktor.wege = Api.wegeLesen(s.wege);
        Api.zweifaktor.aktiv = !!s.aktiv;
      }
      if (typeof s.haupt === "boolean") {
        sitzungMerken(s.haupt);
      }
      var vier = typeof s.wege.passkey === "boolean";
      return Promise.all([ Api.wegeAufraeumen(s, gefragt), Api.schluesselMoeglich(), vier ? Api.passkeyMoeglich() : null ]).then(function(r) {
        if (vier) {
          zfVierZeichnen(s, r[0] || {
            freigabe: null,
            totp: null
          }, !!r[1], r[2]);
        } else {
          zfNeuZeichnen(s, r[0] || {
            freigabe: null,
            totp: null
          }, !!r[1]);
        }
        if (geraeteTraegt !== null && geraeteTraegt !== zfWegeAn()) {
          geraeteZeichnen();
        }
      });
    }).catch(function(e) {
      pfLadeFehler(document.getElementById("zf-inhalt"), "zf", e);
      var pz = document.getElementById("zf-pille");
      if (pz) {
        pz.textContent = "Nicht geladen";
        pz.className = "pf-pille pf-aus";
      }
    });
  }
  function zfAltZeichnen(s) {
    var b = document.getElementById("zf-inhalt");
    if (!b) {
      return;
    }
    var pflichtHinweis = s.pflicht ? '<div class="notice warn" style="margin-bottom:10px">Für dein Konto ist das Pflicht. Ohne sie gehen Wallet, Admin-Bereich und Entwickler-Schlüssel nicht.</div>' : "";
    var pille = document.getElementById("zf-pille");
    function pilleSetzen(text, klasse) {
      if (pille) {
        pille.textContent = text;
        pille.className = "pf-pille " + klasse;
      }
    }
    function weg(name, wie, an) {
      return '<div class="pf-zeile' + (an ? "" : " pf-zeile-aus") + '"><span><b>' + esc(name) + "</b><small>" + esc(wie) + "</small></span><b>" + (an ? "✓" : "–") + "</b></div>";
    }
    if (!s.aktiv && !s.verfuegbar) {
      pilleSetzen("Bald", "pf-bald");
      b.innerHTML = pflichtHinweis + '<div class="pf-zeilen">' + weg("Zugangscode", "dein Schlüssel, heute schon", true) + weg("Authenticator-App", "6-stelliger Code vom Handy", false) + weg("Reservecodes", "für den Notfall", false) + '</div><p class="sub">Kommt, sobald der Admin sie auf dem Server freischaltet.</p>';
      return;
    }
    if (s.aktiv) {
      var n = Number(s.reserve_uebrig) || 0;
      pilleSetzen("An", "pf-an");
      b.innerHTML = '<div class="pf-zeilen">' + weg("Zugangscode", "dein Schlüssel", true) + weg("Authenticator-App", s.eingerichtet_am ? "eingerichtet am " + zfDatum(s.eingerichtet_am) : "eingerichtet", true) + weg("Reservecodes", n + " übrig" + (n <= 3 ? ", Zeit für neue" : ""), n > 0) + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="zf-reserve-neu">Neue Reservecodes</button><button type="button" class="btn-ghost" data-action="zf-einrichten">Anderes Handy einrichten</button>' + (s.pflicht ? "" : '<button type="button" class="btn-ghost btn-danger" data-action="zf-aus">Abschalten</button>') + "</div>" + (s.pflicht ? '<p class="sub">Für dein Konto ist sie Pflicht und lässt sich nicht abschalten.</p>' : "");
      return;
    }
    pilleSetzen("Aus", "pf-aus");
    b.innerHTML = pflichtHinweis + '<div class="pf-zeilen">' + weg("Zugangscode", "dein Schlüssel", true) + weg("Authenticator-App", "zum Beispiel Aegis, 2FAS, Google Authenticator", false) + '</div><div class="btn-row"><button type="button" class="btn btn-small" data-action="zf-einrichten">Jetzt einrichten</button></div>';
  }
  function zfZeile(name, wie, an, knopf) {
    return '<div class="pf-zeile zf-weg' + (an ? "" : knopf ? " zf-weg-aus" : " pf-zeile-aus") + '"><span><b>' + esc(name) + "</b><small>" + esc(wie) + "</small></span>" + (knopf ? '<div class="zf-weg-tun">' + knopf + "</div>" : "<b>" + (an ? "✓" : "–") + "</b>") + "</div>";
  }
  function zfNeuZeichnen(s, k, moeglich) {
    var b = document.getElementById("zf-inhalt");
    if (!b) {
      return;
    }
    var pille = document.getElementById("zf-pille");
    function pilleSetzen(text, klasse) {
      if (pille) {
        pille.textContent = text;
        pille.className = "pf-pille " + klasse;
      }
    }
    var haupt = !!s.haupt;
    var w = s.wege || {};
    var FREI = "Freigabe auf dem Hauptgerät", CODE = "Code vom Hauptgerät";
    var FREI_WIE = "Zahl eintippen, Zulassen", CODE_WIE = "6 Ziffern in COMMONS";
    var werkzeug = s.werkzeuge ? '<p class="sub zf-satz">Für Admin-, Wallet- und Entwickler-Werkzeuge brauchst du sie.</p>' : "";
    var ohneSpeicher = moeglich ? "" : '<div class="notice warn zf-hinweis">Dieser Browser kann hier keine Schlüssel ablegen. Richte Zwei-Faktor in einem normalen Fenster oder in der App ein.</div>';
    if (!s.aktiv && !s.verfuegbar) {
      pilleSetzen("Bald", "pf-bald");
      b.innerHTML = '<div class="pf-zeilen">' + zfZeile(FREI, FREI_WIE, false) + zfZeile(CODE, CODE_WIE, false) + '</div><p class="sub">Kommt, sobald der Admin sie auf dem Server freischaltet.</p>';
      return;
    }
    if (!s.aktiv) {
      if (s.pflicht === true) {
        pilleSetzen("Pflicht", "zf-pflicht");
      } else {
        pilleSetzen("Empfohlen", "zf-empfohlen");
      }
      b.innerHTML = (s.pflicht === true ? zfPflichtHinweis() : "") + '<p class="sub zf-satz">Dann bestätigt dein Hauptgerät jede Anmeldung auf einem neuen Gerät, zusätzlich zum Zugangscode. Ohne fremde App.</p>' + ohneSpeicher + '<div class="zf-wahlen" role="group" aria-label="Wege der Zwei-Faktor-Anmeldung"><label class="zf-wahl zf-wahl-fest"><input type="checkbox" id="zf-w-frei" checked disabled aria-describedby="zf-w-frei-satz"><span><b>' + FREI + "</b><small>(" + FREI_WIE + ')</small><small class="zf-grundlage" id="zf-w-frei-satz">Grundlage: macht dieses Gerät zu deinem Schlüssel</small></span></label><label class="zf-wahl"><input type="checkbox" id="zf-w-code" checked><span><b>' + CODE + "</b><small>(" + CODE_WIE + ", zusätzlich)</small></span></label></div>" + (haupt ? "" : '<p class="sub zf-satz">Dieses Gerät wird dabei dein Hauptgerät.</p>') + (moeglich ? zfSpeicherSatz() : "") + '<label class="fld" for="zf-ein-code">Zugangscode</label><input type="password" id="zf-ein-code" aria-describedby="zf-ein-msg zf-ein-warum" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="CMN-XXXX-XXXX-XXXX"><p class="sub err-text" id="zf-ein-msg" role="status"></p><div class="ob-warum" id="zf-ein-warum" role="alert" hidden></div><div class="btn-row"><button type="button" class="btn" data-action="zf-ein"' + (moeglich ? "" : " disabled") + ">Einschalten</button></div>" + werkzeug;
      var zcFeld = document.getElementById("zf-ein-code");
      if (zcFeld) {
        zcFeld.addEventListener("keydown", function(ev) {
          if (ev.key === "Enter") {
            zfEin();
          }
        });
      }
      return;
    }
    var n = Number(s.reserve_uebrig) || 0;
    var freiAn = !!w.freigabe, codeAn = !!w.code;
    function knopf(aktion, text, gefahr) {
      return '<button type="button" class="mini-btn' + (gefahr ? " btn-danger" : "") + '" data-action="' + aktion + '">' + text + "</button>";
    }
    function tun(an, hier, weg, dazu, darf) {
      if (an) {
        return (darf && !hier ? knopf(dazu, "Neu einrichten") : "") + (weg ? knopf(weg, "Entfernen", true) : "");
      }
      return darf ? knopf(dazu, "Hinzufügen") : "";
    }
    function stand(an, seit, name) {
      if (!an) {
        return "Aus";
      }
      var d = seit ? zfDatum(seit) : "";
      return "An" + (d ? " seit " + d : "") + (name ? ", " + name : "");
    }
    var hatSchluessel = !!(k.freigabe || k.totp);
    var ohneSchluessel = haupt && (freiAn && !k.freigabe || codeAn && !k.totp);
    pilleSetzen("An", "pf-an");
    b.innerHTML = '<div class="pf-zeilen">' + zfZeile(FREI, FREI_WIE + " · " + stand(freiAn, s.freigabe_seit, s.freigabe_name), freiAn, tun(freiAn, !!k.freigabe, "", "zf-dazu-frei", haupt && moeglich)) + zfZeile(CODE, CODE_WIE + " · " + stand(codeAn, s.code_seit, ""), codeAn, tun(codeAn, !!k.totp, "zf-weg-code", "zf-dazu-code", haupt && moeglich && !!k.freigabe)) + zfZeile("Reservecodes", n + " übrig" + (n <= 3 ? ", Zeit für neue" : ""), n > 0) + "</div>" + (ohneSchluessel ? '<div class="notice warn zf-hinweis">Auf diesem Gerät liegen die Schlüssel nicht mehr (etwa nach dem Löschen der Browserdaten). Richte die Wege hier mit „Neu einrichten“ wieder ein.</div>' : "") + (haupt || hatSchluessel ? "" : '<p class="sub zf-satz">Deine Wege liegen auf deinem Hauptgerät.</p>') + '<div class="btn-row">' + (codeAn && k.totp ? '<button type="button" class="btn btn-small" data-action="zf-code-zeigen">Code anzeigen</button>' : "") + (!haupt && hatSchluessel ? '<button type="button" class="btn-ghost btn-small" data-action="geraet-haupt">Wieder zum Hauptgerät machen</button>' : "") + '<button type="button" class="btn-ghost btn-small" data-action="zf-reserve-neu">Neue Reservecodes</button>' + (s.pflicht === true ? "" : '<button type="button" class="btn-ghost btn-small btn-danger" data-action="zf-aus-alle">Ganz ausschalten</button>') + "</div>" + (s.pflicht === true ? '<p class="sub zf-satz zf-pflicht-satz">' + ZF_PFLICHT_SATZ + "</p>" : "") + werkzeug;
  }
  var ZF4 = {
    freigabe: {
      name: "Freigabe auf dem Hauptgerät",
      wie: "Zahl eintippen, Zulassen"
    },
    code: {
      name: "Code vom Hauptgerät",
      wie: "6 Ziffern, in COMMONS angezeigt"
    },
    passkey: {
      name: "Passkey",
      wie: "Face ID, Fingerabdruck oder Geräte-PIN"
    },
    reserve: {
      name: "Reservecodes",
      wie: "10 Notfall-Codes, jeder einmal"
    }
  };
  var ZF4_REIHE = [ "freigabe", "code", "passkey", "reserve" ];
  var ZF4_ID = {
    freigabe: "zf-w-frei",
    code: "zf-w-code",
    passkey: "zf-w-pk",
    reserve: "zf-w-res"
  };
  var ZF_OHNE_RESERVE = "Ohne Reservecodes hilft bei Verlust nur der Admin.";
  var ZF_VOLL = "Höchstens zwei. Entferne zuerst einen anderen Weg.";
  var zfKarteHaupt = false;
  function zfRegelnOk(menge) {
    if (menge.length > 2) {
      return false;
    }
    return !menge.length || menge.indexOf("freigabe") >= 0 || menge.indexOf("passkey") >= 0;
  }
  function zfPkSatz(pk) {
    if (pk && pk.grund === "server") {
      return "Passkeys sind auf dem Server noch nicht bereit.";
    }
    return pk && pk.grund === "huelle" ? "Geht in dieser App nicht, nur in der Web-App (Safari, Chrome)." : "Geht in diesem Browser nicht (ohne Face ID, Fingerabdruck oder Geräte-PIN). Nimm die Web-App in Safari oder Chrome.";
  }
  function zfWegSatz(rest, pflicht) {
    if (pflicht) {
      return rest.length ? "Ohne diesen Weg bliebe keiner, der ein Gerät beweist (Freigabe oder Passkey), und für dein Konto ist Zwei-Faktor Pflicht." : "Das ist dein einziger Weg, und für dein Konto ist Zwei-Faktor Pflicht. Nimm zuerst einen anderen dazu.";
    }
    return rest.length ? "Ohne diesen Weg bliebe keiner, der ein Gerät beweist (Freigabe oder Passkey). Zum Abschalten: „Ganz ausschalten“." : "Das ist dein einziger Weg. Zum Abschalten: „Ganz ausschalten“.";
  }
  var ZF_PFLICHT_SATZ = "Für dein Konto ist die Zwei-Faktor-Anmeldung Pflicht (Admin oder Wallet). Du kannst Wege tauschen, aber nicht ganz ausschalten.";
  function zfPflichtHinweis() {
    var admin = !!(Api.profile && Api.profile.is_admin);
    return '<div class="notice warn zf-hinweis zf-pflicht-hinweis">Für Admin und Wallet ist Zwei-Faktor Pflicht. ' + (admin ? "Bis sie an ist, bleiben Admin-Bereich und Wallet zu." : "Bis sie an ist, bleibt die Wallet zu.") + "</div>";
  }
  function zfVierZeichnen(s, k, moeglich, pk) {
    var b = document.getElementById("zf-inhalt");
    if (!b) {
      return;
    }
    pk = pk || {
      nutzen: false,
      anlegen: false,
      grund: "browser"
    };
    if (s.passkey_bereit === false) {
      pk = {
        nutzen: pk.nutzen,
        anlegen: false,
        grund: "server"
      };
    }
    var pflicht = s.pflicht === true;
    var pille = document.getElementById("zf-pille");
    function pilleSetzen(text, klasse) {
      if (pille) {
        pille.textContent = text;
        pille.className = "pf-pille " + klasse;
      }
    }
    var haupt = !!s.haupt;
    zfKarteHaupt = haupt;
    var werkzeug = s.werkzeuge ? '<p class="sub zf-satz">Für Admin-, Wallet- und Entwickler-Werkzeuge brauchst du sie.</p>' : "";
    if (!s.aktiv && !s.verfuegbar) {
      pilleSetzen("Bald", "pf-bald");
      b.innerHTML = '<div class="pf-zeilen">' + ZF4_REIHE.map(function(id) {
        return zfZeile(ZF4[id].name, ZF4[id].wie, false);
      }).join("") + '</div><p class="sub">Kommt, sobald der Admin sie auf dem Server freischaltet.</p>';
      return;
    }
    if (!s.aktiv) {
      if (pflicht) {
        pilleSetzen("Pflicht", "zf-pflicht");
      } else {
        pilleSetzen("Empfohlen", "zf-empfohlen");
      }
      var geht = {
        freigabe: moeglich,
        code: moeglich,
        passkey: !!pk.anlegen,
        reserve: true
      };
      var KEIN_ABLEGEN_SATZ = "Braucht Schlüssel in diesem Browser, das geht hier nicht.";
      var grund = {
        freigabe: moeglich ? "" : KEIN_ABLEGEN_SATZ,
        code: moeglich ? "" : KEIN_ABLEGEN_SATZ,
        passkey: pk.anlegen ? "" : zfPkSatz(pk),
        reserve: ""
      };
      var std = moeglich ? [ "freigabe", "reserve" ] : pk.anlegen ? [ "passkey", "reserve" ] : [ "reserve" ];
      b.innerHTML = (pflicht ? zfPflichtHinweis() : "") + '<p class="sub zf-satz">Dann bestätigst du jede Anmeldung auf einem neuen Gerät zusätzlich zum Zugangscode. Ohne fremde App. Wähle bis zu zwei Wege, einer davon Freigabe oder Passkey.</p><div class="zf-wahlen" role="group" aria-label="Wege der Zwei-Faktor-Anmeldung, höchstens zwei">' + ZF4_REIHE.map(function(id) {
        var an2 = geht[id] && std.indexOf(id) >= 0;
        return '<label class="zf-wahl' + (geht[id] ? "" : " zf-wahl-nicht") + '" for="' + ZF4_ID[id] + '"><input type="checkbox" id="' + ZF4_ID[id] + '" data-zf-weg="' + id + '" data-zf-geht="' + (geht[id] ? "1" : "0") + '"' + (an2 ? " checked" : "") + (geht[id] ? "" : " disabled") + ' aria-describedby="zf-wg-' + id + '"><span><b>' + ZF4[id].name + "</b><small>" + ZF4[id].wie + '</small><small class="zf-wahl-grund" id="zf-wg-' + id + '">' + esc(grund[id]) + "</small></span></label>";
      }).join("") + '</div><p class="sub zf-wahl-satz" id="zf-wahl-satz" role="status" aria-live="polite"></p><div class="notice warn zf-hinweis" id="zf-ohne-reserve" hidden>' + ZF_OHNE_RESERVE + '</div><p class="sub zf-satz" id="zf-wird-haupt" hidden>Dieses Gerät wird dabei dein Hauptgerät.</p><div class="notice warn zf-hinweis" id="zf-pk-app" hidden></div><div id="zf-speicher-satz" hidden>' + zfSpeicherSatz() + '</div><label class="fld" for="zf-ein-code">Zugangscode</label><input type="password" id="zf-ein-code" aria-describedby="zf-ein-msg zf-ein-warum" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="CMN-XXXX-XXXX-XXXX"><p class="sub err-text" id="zf-ein-msg" role="status"></p><div class="ob-warum" id="zf-ein-warum" role="alert" hidden></div><div class="btn-row"><button type="button" class="btn" data-action="zf-ein">Einschalten</button></div>' + werkzeug;
      Array.prototype.forEach.call(b.querySelectorAll("input[data-zf-weg]"), function(x) {
        x.addEventListener("change", zfWahlPruefen);
      });
      var zcFeld = document.getElementById("zf-ein-code");
      if (zcFeld) {
        zcFeld.addEventListener("keydown", function(ev) {
          if (ev.key === "Enter") {
            zfEin();
          }
        });
      }
      zfWahlPruefen();
      return;
    }
    var w = s.wege || {};
    var an = {
      freigabe: !!w.freigabe,
      code: !!w.code,
      passkey: !!w.passkey,
      reserve: !!w.reserve
    };
    var menge = ZF4_REIHE.filter(function(id) {
      return an[id];
    });
    var n = Number(s.reserve_uebrig) || 0;
    var pks = (Array.isArray(s.passkeys) ? s.passkeys : []).filter(function(x) {
      return x && typeof x.id === "string" && /^[A-Za-z0-9_-]{4,1400}$/.test(x.id);
    }).slice(0, 10);
    var pkMax = Number(s.passkey_max) >= 1 && Number(s.passkey_max) <= 20 ? Number(s.passkey_max) : 5;
    function dazuOk(id) {
      return zfRegelnOk(menge.concat([ id ]));
    }
    function rest(id) {
      return menge.filter(function(x) {
        return x !== id;
      });
    }
    function wegOk(id) {
      var r = rest(id);
      return r.length > 0 && zfRegelnOk(r);
    }
    function knopf(aktion, text, gefahr, id) {
      return '<button type="button" class="mini-btn' + (gefahr ? " btn-danger" : "") + '" data-action="' + aktion + '"' + (id ? ' data-id="' + esc(id) + '"' : "") + ">" + text + "</button>";
    }
    function zeile(id, stand, tun, satz, extra, warn) {
      return '<div class="pf-zeile zf-weg zf-weg4' + (an[id] ? "" : " zf-weg-aus") + '" data-zf-zeile="' + id + '"><span><b>' + ZF4[id].name + "</b><small>" + ZF4[id].wie + " · " + esc(stand) + "</small>" + (satz ? '<small class="zf-weg-satz' + (warn ? " zf-weg-warn" : "") + '">' + esc(satz) + "</small>" : "") + "</span>" + (tun ? '<div class="zf-weg-tun">' + tun + "</div>" : '<b aria-hidden="true">' + (an[id] ? "✓" : "–") + "</b>") + (extra || "") + "</div>";
    }
    function seit(an1, d, name) {
      if (!an1) {
        return "Aus";
      }
      var t = d ? zfDatum(d) : "";
      return "An" + (t ? " seit " + t : "") + (name ? ", " + name : "");
    }
    var NUR_HAUPT = "Nur auf deinem Hauptgerät (festlegen unter „Angemeldete Geräte“).";
    var KEIN_SPEICHER_SATZ = "Dieser Browser kann hier keine Schlüssel ablegen.";
    var tF = "", sF = "";
    if (an.freigabe) {
      if (haupt && moeglich && !k.freigabe) {
        tF += knopf("zf-dazu-frei", "Neu einrichten");
      }
      if (wegOk("freigabe")) {
        tF += knopf("zf-weg-frei", "Entfernen", true);
      } else {
        sF = zfWegSatz(rest("freigabe"), pflicht);
      }
    } else if (!dazuOk("freigabe")) {
      sF = ZF_VOLL;
    } else if (!moeglich) {
      sF = KEIN_SPEICHER_SATZ;
    } else if (!haupt) {
      sF = NUR_HAUPT;
    } else {
      tF = knopf("zf-dazu-frei", "Hinzufügen");
    }
    var tC = "", sC = "";
    var codeGrund = an.freigabe ? !!k.freigabe : an.passkey;
    if (an.code) {
      if (haupt && moeglich && !k.totp && codeGrund) {
        tC += knopf("zf-dazu-code", "Neu einrichten");
      }
      if (wegOk("code")) {
        tC += knopf("zf-weg-code", "Entfernen", true);
      } else {
        sC = zfWegSatz(rest("code"), pflicht);
      }
    } else if (!dazuOk("code")) {
      sC = ZF_VOLL;
    } else if (!moeglich) {
      sC = KEIN_SPEICHER_SATZ;
    } else if (!haupt) {
      sC = NUR_HAUPT;
    } else if (!codeGrund) {
      sC = "Richte zuerst die Freigabe hier neu ein.";
    } else {
      tC = knopf("zf-dazu-code", "Hinzufügen");
    }
    var tP = "", sP = "", liste = "";
    if (an.passkey) {
      var einerWeg = pks.length > 1 || wegOk("passkey");
      if (pks.length < pkMax && pk.anlegen) {
        tP = knopf("zf-pk-dazu", "Weiteren anlegen");
      }
      if (!einerWeg) {
        sP = zfWegSatz(rest("passkey"), pflicht);
      } else if (!pk.anlegen && pks.length < pkMax) {
        sP = zfPkSatz(pk);
      }
      liste = pks.length ? '<div class="zf-pk-liste">' + pks.map(function(x) {
        var am = x.erstellt_am ? zfDatum(x.erstellt_am) : "";
        var zul = x.zuletzt_am ? zfDatum(x.zuletzt_am) : "";
        return '<div class="zf-pk"><span><b>' + esc(String(x.name || "Passkey").slice(0, 60)) + "</b><small>" + (am ? "angelegt am " + esc(am) : "angelegt") + (zul ? ", zuletzt am " + esc(zul) : "") + "</small></span>" + (einerWeg ? knopf("zf-pk-weg", "Entfernen", true, x.id) : "") + "</div>";
      }).join("") + "</div>" : "";
    } else if (!dazuOk("passkey")) {
      sP = ZF_VOLL;
    } else if (!pk.anlegen) {
      sP = zfPkSatz(pk);
    } else {
      tP = knopf("zf-pk-dazu", "Hinzufügen");
    }
    var standP = an.passkey ? "An, " + pks.length + (pks.length === 1 ? " Passkey" : " Passkeys") : "Aus";
    var tR = "", sR = "", warnR = false;
    if (an.reserve) {
      tR = knopf("zf-reserve-neu", "Neue Reservecodes") + (wegOk("reserve") ? knopf("zf-res-weg", "Entfernen", true) : "");
      if (!wegOk("reserve")) {
        sR = zfWegSatz(rest("reserve"), pflicht);
      }
    } else {
      warnR = true;
      sR = ZF_OHNE_RESERVE + (dazuOk("reserve") ? "" : " " + ZF_VOLL);
      if (dazuOk("reserve")) {
        tR = knopf("zf-res-dazu", "Hinzufügen");
      }
    }
    var standR = an.reserve ? n + " übrig" + (n <= 3 ? ", Zeit für neue" : "") : "Aus";
    var hatSchluessel = !!(k.freigabe || k.totp);
    var ohneSchluessel = haupt && (an.freigabe && !k.freigabe || an.code && !k.totp);
    pilleSetzen("An", "pf-an");
    b.innerHTML = '<p class="sub zf-satz zf-regel">Höchstens zwei Wege zugleich, einer davon Freigabe oder Passkey.</p><div class="pf-zeilen">' + zeile("freigabe", seit(an.freigabe, s.freigabe_seit, s.freigabe_name), tF, sF) + zeile("code", seit(an.code, s.code_seit, ""), tC, sC) + zeile("passkey", standP, tP, sP, liste) + zeile("reserve", standR, tR, sR, "", warnR) + "</div>" + (ohneSchluessel ? '<div class="notice warn zf-hinweis">Auf diesem Gerät liegen die Schlüssel nicht mehr (etwa nach dem Löschen der Browserdaten). Richte die Wege hier mit „Neu einrichten“ wieder ein.</div>' : "") + (!haupt && !hatSchluessel && (an.freigabe || an.code) ? '<p class="sub zf-satz">Freigabe und Code liegen auf deinem Hauptgerät.</p>' : "") + '<div class="btn-row">' + (an.code && k.totp ? '<button type="button" class="btn btn-small" data-action="zf-code-zeigen">Code anzeigen</button>' : "") + (!haupt && hatSchluessel ? '<button type="button" class="btn-ghost btn-small" data-action="geraet-haupt">Wieder zum Hauptgerät machen</button>' : "") + (pflicht ? "" : '<button type="button" class="btn-ghost btn-small btn-danger" data-action="zf-aus-alle">Ganz ausschalten</button>') + "</div>" + (pflicht ? '<p class="sub zf-satz zf-pflicht-satz">' + ZF_PFLICHT_SATZ + "</p>" : "") + werkzeug;
    if (tP) {
      Api.passkeyVorbereiten("anlegen");
    }
  }
  function zfWahlLesen() {
    return Array.prototype.slice.call(document.querySelectorAll("#zf-inhalt input[data-zf-weg]")).filter(function(x) {
      return x.checked && x.getAttribute("data-zf-geht") !== "0";
    }).map(function(x) {
      return x.getAttribute("data-zf-weg");
    });
  }
  function zfWahlPruefen() {
    var boxen = Array.prototype.slice.call(document.querySelectorAll("#zf-inhalt input[data-zf-weg]"));
    if (!boxen.length) {
      return;
    }
    var wahl = zfWahlLesen();
    var voll = wahl.length >= 2;
    boxen.forEach(function(x) {
      var geht = x.getAttribute("data-zf-geht") !== "0";
      x.disabled = !geht || voll && !x.checked;
      var l = x.closest(".zf-wahl");
      if (l) {
        l.classList.toggle("zf-wahl-zu", geht && voll && !x.checked);
      }
    });
    var r2 = wahl.indexOf("freigabe") >= 0 || wahl.indexOf("passkey") >= 0;
    var satz = r2 ? voll ? "Höchstens zwei." : "" : voll ? "Höchstens zwei. Tausche einen davon gegen Freigabe oder Passkey." : wahl.length ? "Wähle Freigabe oder Passkey dazu." : "Wähle Freigabe oder Passkey.";
    var se = document.getElementById("zf-wahl-satz");
    if (se) {
      se.textContent = satz;
      se.classList.toggle("zf-wahl-satz-warn", !r2);
    }
    var ohne = document.getElementById("zf-ohne-reserve");
    if (ohne) {
      ohne.hidden = wahl.indexOf("reserve") >= 0;
    }
    var geraet = wahl.indexOf("freigabe") >= 0 || wahl.indexOf("code") >= 0;
    var wh = document.getElementById("zf-wird-haupt");
    if (wh) {
      wh.hidden = !(geraet && !zfKarteHaupt);
    }
    var sp = document.getElementById("zf-speicher-satz");
    if (sp) {
      sp.hidden = !geraet;
    }
    var pkApp = document.getElementById("zf-pk-app");
    if (pkApp) {
      var nurPk = wahl.indexOf("passkey") >= 0 && !geraet;
      pkApp.hidden = !nurPk;
      pkApp.textContent = !nurPk ? "" : wahl.indexOf("reserve") >= 0 ? "In der iPhone- und Android-App geht der Passkey nicht. Dort brauchst du dann für jede Anmeldung einen Reservecode." : "In der iPhone- und Android-App geht der Passkey nicht. Dort kommst du dann nicht mehr hinein, nur hier in der Web-App.";
    }
    var knopf = document.querySelector('#zf-inhalt [data-action="zf-ein"]');
    if (knopf) {
      knopf.disabled = !r2 || zfLaeuft;
    }
    if (wahl.indexOf("passkey") >= 0 && Api.passkeyVorbereiten) {
      Api.passkeyVorbereiten("anlegen");
    }
  }
  function zfPasskeyAnlegen(d) {
    var f = Api.passkeyAusVorrat("anlegen");
    var p = f ? Api.passkeyErzeugen(f) : Api.passkeyFrage("anlegen").then(function(neu) {
      f = neu;
      return Api.passkeyErzeugen(neu);
    });
    return p.then(function(r) {
      return Api.call("passkey_anlegen", Object.assign({
        zeit: r.zeit,
        attestationObject: r.attestationObject,
        clientDataJSON: r.clientDataJSON,
        transports: r.transports
      }, d || {})).catch(function(e) {
        if (e && e.status >= 400 && e.status < 500) {
          e.verwaist = true;
        }
        throw e;
      });
    }, function(e) {
      if (e && e.passkeyFehler) {
        Api.passkeyZurueckLegen(f);
      }
      throw e;
    });
  }
  function zfPkText(e, knopfName) {
    var t = e && e.message ? e.message : "Das ging nicht.";
    if (e && e.nochmal) {
      t += " Tippe noch einmal auf „" + knopfName + "“.";
    }
    if (e && e.verwaist) {
      t += " Hat dein Gerät den Passkey schon gespeichert, lösche ihn dort (Einstellungen, Passwörter).";
    }
    return t;
  }
  function zfEinVier() {
    if (zfLaeuft) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    var wahl = zfWahlLesen();
    var fZc = document.getElementById("zf-ein-code");
    var zc = fZc ? String(fZc.value || "").trim() : "";
    function msg(t) {
      meldeZeile(document.getElementById("zf-ein-msg"), t);
    }
    function hat(x) {
      return wahl.indexOf(x) >= 0;
    }
    obWarumWeg("zf");
    if (!wahl.length || !zfRegelnOk(wahl)) {
      msg("Wähle höchstens zwei Wege, einer davon Freigabe oder Passkey.");
      return;
    }
    if (!zc) {
      obFeldFehler("zf-ein-code", document.getElementById("zf-ein-msg"), "Gib deinen Zugangscode ein.");
      return;
    }
    var mitFrei = hat("freigabe"), mitCode = hat("code"), mitPk = hat("passkey"), reserve = hat("reserve");
    var brauchtHaupt = mitFrei || mitCode;
    var haupt = !!(Api.sitzung && Api.sitzung.haupt);
    var zweiter = mitFrei ? mitPk ? "passkey" : mitCode ? "code" : null : mitCode ? "code" : null;
    var knopf = document.querySelector('[data-action="zf-ein"]');
    if (knopf) {
      knopf.disabled = true;
    }
    zfLaeuft = true;
    var erg = {
      erster: false,
      reserve: null,
      abgemeldet: 0,
      hinweis: "",
      ohneReserve: !reserve,
      dort: mitFrei || mitCode ? "Zugangscode und Hauptgerät" : "Zugangscode und Passkey (in der iPhone- und Android-App geht der Passkey nicht" + (reserve ? ", dort hilft ein Reservecode)" : ")")
    };
    var d1 = {
      zugangscode: zc,
      reserve: reserve
    };
    var einsDa = false;
    var p;
    if (!mitFrei && (!brauchtHaupt || haupt)) {
      msg("Lege den Passkey an …");
      p = zfPasskeyAnlegen(d1).then(function(j) {
        einsDa = true;
        zfErgebnis(erg, j);
      });
      if (mitCode) {
        Api.speicherBitten();
      }
    } else {
      msg("Einen Moment …");
      p = Api.schluesselMoeglich().then(function(ja) {
        if (brauchtHaupt && !ja) {
          throw new Error(KEIN_SPEICHER);
        }
        if (brauchtHaupt) {
          Api.speicherBitten();
        }
        if (!brauchtHaupt || haupt) {
          return null;
        }
        msg("Dieses Gerät wird dein Hauptgerät …");
        return Api.call("geraet_haupt", {
          alter_code: zc
        }).then(function(j) {
          sitzungMerken(!!(j && j.haupt));
        });
      }).then(function() {
        if (mitFrei) {
          msg("Richte die Freigabe ein …");
          return zfFreigabeEinrichten(konto, d1).then(function(j) {
            einsDa = true;
            zfErgebnis(erg, j);
          });
        }
        msg("Lege den Passkey an …");
        return zfPasskeyAnlegen(d1).then(function(j) {
          einsDa = true;
          zfErgebnis(erg, j);
        });
      });
    }
    p.then(function() {
      if (zweiter === "passkey") {
        msg("Lege den Passkey an …");
        return zfPasskeyAnlegen({}).then(function(j) {
          zfErgebnis(erg, j);
        });
      }
      if (zweiter === "code") {
        msg("Richte den Code ein …");
        return zfCodeEinrichten(konto, {}).then(function(j) {
          zfErgebnis(erg, j);
        });
      }
      return null;
    }).then(function() {
      zfLaeuft = false;
      zfFertig(erg, "");
    }).catch(function(e) {
      zfLaeuft = false;
      if (einsDa) {
        zfFertig(erg, (zweiter === "passkey" ? "Der Passkey" : "Der Code vom Hauptgerät") + " ging gerade nicht: " + zfPkText(e, "Hinzufügen") + " Du kannst ihn im Profil mit „Hinzufügen“ nachholen. ");
        return;
      }
      var k2 = document.querySelector('[data-action="zf-ein"]');
      if (k2) {
        k2.disabled = false;
      }
      obWarumZeigen("zf", obFall(e, "zf"), e);
      if (!(e && e.passkeyFehler) && (!e || !e.status || e.status >= 500)) {
        Api.rufOhneBlatt("zweifaktor_stand").then(function(st) {
          if (st && st.aktiv) {
            UI.toast(e && e.message ? e.message : "Das ging nicht.");
            zfZeichnen();
          }
        }, function() {});
      }
    });
  }
  function zfPkDazu() {
    if (zfLaeuft) {
      return;
    }
    zfLaeuft = true;
    zfKartenMeldung("Lege den Passkey an …");
    var z = Api.zweifaktor;
    var p = z && z.aktiv && !z.frisch ? Api.faktorBestaetigen().then(function() {
      return zfPasskeyAnlegen({});
    }) : zfPasskeyAnlegen({});
    p.then(function(j) {
      zfLaeuft = false;
      zfKartenMeldung("");
      if (j && j.erster && Array.isArray(j.reserve)) {
        zfReserveZeigen(j.reserve, "Zwei-Faktor ist eingeschaltet", "", true);
      } else {
        UI.toast("Der Passkey ist angelegt.");
      }
      Api.refreshMe().catch(function() {});
      zfZeichnen();
    }).catch(function(e) {
      zfLaeuft = false;
      zfKartenMeldung(zfPkText(e, zfStand && zfStand.wege && zfStand.wege.passkey ? "Weiteren anlegen" : "Hinzufügen"));
    });
  }
  function zfPkName(id) {
    var l = zfStand && Array.isArray(zfStand.passkeys) ? zfStand.passkeys : [];
    var x = l.filter(function(p) {
      return p && p.id === id;
    })[0];
    var voll = x && typeof x.credential_id === "string" && /^[A-Za-z0-9_-]{16,1400}$/.test(x.credential_id) ? x.credential_id : "";
    return {
      name: x && x.name ? String(x.name).slice(0, 60) : "Passkey",
      letzter: l.length <= 1,
      voll: voll
    };
  }
  function zfPkWegFrage(id) {
    if (!id) {
      return;
    }
    var p = zfPkName(id);
    UI.openSheet('<div class="sheet-title">Passkey entfernen</div><p class="sub zf-satz">„' + esc(p.name) + "“ entfernen? " + (p.letzter ? "Danach ist der Weg Passkey aus. " : "") + 'Den Passkey selbst löschst du danach in den Einstellungen deines Geräts (Passwörter).</p><p class="sub err-text" id="zf-sheet-msg" role="status"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn btn-danger" data-action="zf-pk-weg-ok" data-id="' + esc(id) + '">Entfernen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function zfPkWegSenden(kurz) {
    if (zfLaeuft || !kurz) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    zfLaeuft = true;
    zfMeldung("Einen Moment …");
    var bekannt = zfPkName(kurz).voll;
    (bekannt ? Promise.resolve(null) : Api.passkeyFrage("bestaetigung")).then(function(f) {
      if (!f) {
        return bekannt;
      }
      var alle = f.erlauben.concat(f.ausschliessen).map(function(x) {
        return x.text;
      });
      var treffer = alle.filter(function(t, i) {
        return alle.indexOf(t) === i && (t === kurz || kurz.length >= 8 && t.slice(0, kurz.length) === kurz);
      });
      return treffer.length === 1 ? treffer[0] : kurz;
    }, function() {
      return kurz;
    }).then(function(voll) {
      return Api.call("passkey_weg", {
        credential_id: voll
      });
    }).then(function(j) {
      zfLaeuft = false;
      return zfAusFertig(j, "passkey", konto);
    }).catch(function(e) {
      zfLaeuft = false;
      zfMeldung(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfFreiWegFrage() {
    UI.openSheet('<div class="sheet-title">Freigabe entfernen</div><p class="sub zf-satz">Die Freigabe auf dem Hauptgerät entfernen? Dein Passkey bleibt, und das Hauptgerät kann danach keine Anmeldungen mehr zulassen.</p><p class="sub err-text" id="zf-sheet-msg" role="status"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn btn-danger" data-action="zf-frei-weg-ok">Entfernen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function zfFreiWegSenden() {
    if (zfLaeuft) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    zfLaeuft = true;
    zfMeldung("Einen Moment …");
    Api.call("freigabe_aus").then(function(j) {
      zfLaeuft = false;
      return zfAusFertig(j, "freigabe", konto);
    }).catch(function(e) {
      zfLaeuft = false;
      zfMeldung(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfResDazu() {
    if (zfLaeuft) {
      return;
    }
    zfLaeuft = true;
    zfKartenMeldung("Einen Moment …");
    Api.call("zweifaktor_wahl", {
      reserve: true
    }).then(function(j) {
      zfLaeuft = false;
      zfKartenMeldung("");
      if (j && j.schon) {
        UI.toast("Die Reservecodes sind schon an.");
      } else {
        zfReserveZeigen(Array.isArray(j && j.reserve) ? j.reserve : [], "Reservecodes sind an", "", true);
      }
      Api.refreshMe().catch(function() {});
      zfZeichnen();
    }).catch(function(e) {
      zfLaeuft = false;
      zfKartenMeldung(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfResWegFrage() {
    UI.openSheet('<div class="sheet-title">Reservecodes ausschalten</div><p class="sub zf-satz">Deine Reservecodes gelten danach nicht mehr.</p><div class="notice warn zf-hinweis">' + ZF_OHNE_RESERVE + '</div><p class="sub err-text" id="zf-sheet-msg" role="status"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn btn-danger" data-action="zf-res-weg-ok">Ausschalten</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function zfResWegSenden() {
    if (zfLaeuft) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    zfLaeuft = true;
    zfMeldung("Einen Moment …");
    Api.call("zweifaktor_wahl", {
      reserve: false
    }).then(function(j) {
      zfLaeuft = false;
      return zfAusFertig(j, "reserve", konto);
    }).catch(function(e) {
      zfLaeuft = false;
      zfMeldung(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfMeldung(text) {
    var m = document.getElementById("zf-sheet-msg") || document.getElementById("zf-msg");
    meldeZeile(m, text);
  }
  function zfEinrichten() {
    var aktiv = !!(zfStand && zfStand.aktiv) || !!(Api.zweifaktor && Api.zweifaktor.aktiv);
    if (aktiv) {
      UI.openSheet('<div class="sheet-title">Anderes Handy einrichten</div><p class="sub" style="margin-bottom:10px">Gib zuerst den aktuellen 6-stelligen Code aus deiner <strong>bisherigen</strong> App ein. Danach bekommst du das neue Geheimnis für das neue Handy.</p><input type="text" id="zf-altcode" aria-label="6-stelliger Code aus der bisherigen App" aria-describedby="zf-sheet-msg" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456"><p class="sub err-text" id="zf-sheet-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="zf-start-alt">Weiter</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + '</div><p class="sub" style="margin-top:10px">Altes Handy weg? Dann setzt der Admin die Zwei-Faktor-Anmeldung zurück.</p>');
      return;
    }
    UI.openSheet('<div class="sheet-title">Zwei-Faktor einrichten</div><p class="sub" style="margin-bottom:10px">Schritt 1 von 3: Gib zur Sicherheit deinen Zugangscode ein. So kann niemand, der nur dein Gerät in der Hand hat, dein Konto an sein Handy binden.</p><input type="password" id="zf-zugangscode" aria-label="Zugangscode" aria-describedby="zf-sheet-msg" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="CMN-XXXX-XXXX-XXXX"><p class="sub err-text" id="zf-sheet-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="zf-start">Weiter</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function zfStarten(d) {
    zfMeldung("Einen Moment …");
    Api.call("zweifaktor_start", d).then(zfSchritt2).catch(function(e) {
      zfMeldung(e.message);
    });
  }
  function zfSchritt2(j) {
    if (!j || !j.uri) {
      zfMeldung("Bitte lade die Seite neu und versuche es noch einmal.");
      return;
    }
    var gruppen = String(j.geheim || "").match(/.{1,4}/g) || [];
    UI.openSheet('<div class="sheet-title">Zwei-Faktor einrichten</div><p class="sub">Schritt 2 von 3: Füge COMMONS in deiner Authenticator-App hinzu. Am Handy mit dem Knopf, am Rechner mit dem QR-Code.</p><div id="zf-qr" style="max-width:220px;margin:10px auto"></div><div class="btn-row"><a class="btn-ghost" href="' + esc(j.uri) + '">In Authenticator-App öffnen</a></div><p class="sub">Oder den Schlüssel von Hand eintragen:</p><div class="code-box">' + esc(gruppen.join(" ")) + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="copy-any" data-copy="' + esc(j.geheim) + '">Schlüssel kopieren</button></div><p class="sub">Schritt 3 von 3: Gib den 6-stelligen Code ein, den die App jetzt zeigt.</p><input type="text" id="zf-code" aria-label="6-stelliger Code aus der App" aria-describedby="zf-sheet-msg" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456"><p class="sub err-text" id="zf-sheet-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="zf-bestaetigen">Einschalten</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
    if (typeof Wallet !== "undefined" && Wallet.qrSvg) {
      Wallet.qrSvg(j.uri).then(function(svg) {
        var q = document.getElementById("zf-qr");
        if (q) {
          q.innerHTML = svg;
        }
      }).catch(function() {});
    }
  }
  function zfBestaetigen() {
    var f = document.getElementById("zf-code");
    var code = f ? String(f.value || "").replace(/\s+/g, "") : "";
    if (!/^\d{6}$/.test(code)) {
      zfMeldung("Bitte die 6 Ziffern aus der App eingeben.");
      return;
    }
    zfMeldung("Prüfe …");
    Api.call("zweifaktor_bestaetigen", {
      code: code
    }).then(function(j) {
      zfReserveZeigen(j.reserve || [], "Zwei-Faktor ist eingeschaltet", j.abgemeldet ? j.abgemeldet + " andere(s) Gerät(e) wurden abgemeldet. Dort braucht es ab jetzt Zugangscode und App." : "");
      Api.refreshMe().catch(function() {});
      zfZeichnen();
      geraeteZeichnen();
    }).catch(function(e) {
      zfMeldung(e.message);
      var f2 = document.getElementById("zf-code");
      if (f2) {
        f2.value = "";
        f2.focus();
      }
    });
  }
  function zfReserveZeigen(liste, titel, vorher, haupt) {
    var wo = haupt ? "Hauptgerät" : "Handy";
    UI.openSheet('<div class="sheet-title">' + esc(titel) + "</div>" + (vorher ? '<p class="sub" style="margin-bottom:8px">' + esc(vorher) + "</p>" : "") + (liste.length ? '<p class="sub" style="margin-bottom:8px">Das sind deine Reservecodes. Jeder gilt genau einmal, falls das ' + wo + " weg ist. Sie werden nur JETZT angezeigt: aufschreiben oder sicher ablegen, getrennt vom " + wo + '.</p><div class="code-box" style="white-space:pre-line" data-schutz="Die Reservecodes werden nicht noch einmal angezeigt.">' + liste.map(esc).join("\n") + '</div><div class="btn-row" style="margin-top:12px"><button type="button" class="btn-ghost" data-action="copy-any" data-copy="' + esc(liste.join("\n")) + '">Alle kopieren</button><button type="button" class="btn" data-action="close-sheet">Gesichert</button></div>' : '<p class="sub err-text">Die Reservecodes ließen sich gerade nicht erzeugen. Bitte gleich unter „Neue Reservecodes“ noch einmal.</p><div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Schließen</button></div>'));
  }
  function zfAus() {
    UI.openSheet('<div class="sheet-title">Zwei-Faktor abschalten</div><p class="sub" style="margin-bottom:10px">Danach genügt wieder der Zugangscode allein. Wer ihn kennt, ist dann in deinem Konto. Zum Abschalten den aktuellen Code aus der App eingeben.</p><input type="text" id="zf-aus-code" aria-label="6-stelliger Code aus der App" aria-describedby="zf-sheet-msg" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456"><p class="sub err-text" id="zf-sheet-msg" style="margin-top:8px"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn btn-danger" data-action="zf-aus-ok">Abschalten</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function zfAusSenden() {
    var f = document.getElementById("zf-aus-code");
    var code = f ? String(f.value || "").replace(/\s+/g, "") : "";
    if (!/^\d{6}$/.test(code)) {
      zfMeldung("Bitte die 6 Ziffern aus der App eingeben.");
      return;
    }
    zfMeldung("Einen Moment …");
    Api.call("zweifaktor_aus", {
      code: code
    }).then(function() {
      UI.closeSheet();
      UI.toast("Zwei-Faktor ist ausgeschaltet.");
      Api.refreshMe().catch(function() {});
      zfZeichnen();
      geraeteZeichnen();
    }).catch(function(e) {
      zfMeldung(e.message);
    });
  }
  function zfReserveNeu() {
    UI.frageDann({
      titel: "Neue Reservecodes erzeugen?",
      satz: "Du bekommst zehn neue Codes. Die alten gelten danach nicht mehr.",
      ja: "Neue Codes erzeugen",
      gefahr: true
    }, zfReserveNeuSenden);
  }
  function zfReserveNeuSenden() {
    var m = document.getElementById("zf-msg");
    meldeZeile(m, "Einen Moment …");
    var neueKarte = !!(zfStand && zfStand.wege && typeof zfStand.wege === "object");
    Api.call("zweifaktor_reserve_neu").then(function(j) {
      meldeZeile(m, "");
      zfReserveZeigen(j.reserve || [], "Neue Reservecodes", "Die alten gelten ab jetzt nicht mehr.", neueKarte);
      zfZeichnen();
    }).catch(function(e) {
      meldeZeile(document.getElementById("zf-msg"), e.message);
    });
  }
  function zfErgebnis(erg, j) {
    if (!j) {
      return;
    }
    if (j.erster) {
      erg.erster = true;
    }
    if (Array.isArray(j.reserve) && (j.reserve.length || j.reserve_fehlt)) {
      erg.reserve = j.reserve;
    }
    if (j.abgemeldet) {
      erg.abgemeldet += Number(j.abgemeldet) || 0;
    }
  }
  function zfFreigabeEinrichten(konto, d) {
    return Api.freigabeSchluesselNeu(konto).then(function(xy) {
      return Api.call("freigabe_einrichten", Object.assign({
        x: xy.x,
        y: xy.y
      }, d || {})).then(function(j) {
        Api.freigabeBehalten(konto);
        return j;
      }, function(e) {
        return Api.freigabeVerwerfen(konto, e).then(function() {
          throw e;
        });
      });
    });
  }
  function zfCodeEinrichten(konto, d) {
    return Api.call("zweifaktor_start", d).then(function(j) {
      if (!j || typeof j.geheim !== "string" || !j.geheim) {
        throw new Error("Der Server hat kein Geheimnis geschickt. Bitte noch einmal.");
      }
      var g = j.geheim;
      j.geheim = "";
      return Api.totpEinlesen(g, konto);
    }).then(function() {
      return Api.totpCodeSelbst(konto).then(function(c) {
        return Api.call("zweifaktor_bestaetigen", {
          code: c
        });
      }).then(function(j) {
        return Api.totpBehalten(konto, j && j.seit ? j.seit : null).then(function() {
          return j;
        });
      }, function(e) {
        return Api.totpVerwerfen(konto, e).then(function() {
          throw e;
        });
      });
    });
  }
  var KEIN_SPEICHER = "Dieser Browser kann hier keine Schlüssel ablegen. Nimm ein normales Fenster oder die App.";
  function zfSpeicherSatz() {
    var ios = false;
    try {
      var ua = navigator.userAgent || "";
      ios = navigator.standalone === false && !(Api.huelle && Api.huelle.da) && (/iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    } catch (e) {
      ios = false;
    }
    return '<p class="sub zf-satz zf-speicher">Die Schlüssel liegen nur in diesem Browser. In einem privaten Fenster oder nach dem Löschen der Browserdaten sind sie weg, dann hilft ein Reservecode.' + (ios ? " Leg COMMONS zuerst auf den Home-Bildschirm, sonst löscht Safari die Schlüssel nach 7 Tagen ohne Nutzung." : "") + "</p>";
  }
  function zfEin() {
    if (zfLaeuft) {
      return;
    }
    if (document.getElementById("zf-w-pk")) {
      zfEinVier();
      return;
    }
    var konto = Api.profile && Api.profile.id;
    var fCode = document.getElementById("zf-w-code");
    var fZc = document.getElementById("zf-ein-code");
    var code = !!(fCode && fCode.checked);
    var zc = fZc ? String(fZc.value || "").trim() : "";
    function msg(t) {
      meldeZeile(document.getElementById("zf-ein-msg"), t);
    }
    if (!konto) {
      return;
    }
    obWarumWeg("zf");
    if (!zc) {
      obFeldFehler("zf-ein-code", document.getElementById("zf-ein-msg"), "Gib deinen Zugangscode ein.");
      return;
    }
    var knopf = document.querySelector('[data-action="zf-ein"]');
    if (knopf) {
      knopf.disabled = true;
    }
    zfLaeuft = true;
    var erg = {
      erster: false,
      reserve: null,
      abgemeldet: 0,
      hinweis: ""
    };
    msg("Einen Moment …");
    Api.schluesselMoeglich().then(function(ja) {
      if (!ja) {
        throw new Error(KEIN_SPEICHER);
      }
      Api.speicherBitten();
      if (Api.sitzung && Api.sitzung.haupt) {
        return null;
      }
      msg("Dieses Gerät wird dein Hauptgerät …");
      return Api.call("geraet_haupt", {
        alter_code: zc
      }).then(function(j) {
        sitzungMerken(!!(j && j.haupt));
      });
    }).then(function() {
      msg("Richte die Freigabe ein …");
      return zfFreigabeEinrichten(konto, {
        zugangscode: zc
      }).then(function(j) {
        zfErgebnis(erg, j);
      });
    }).then(function() {
      if (!code) {
        return null;
      }
      msg("Richte den Code ein …");
      return zfCodeEinrichten(konto, erg.erster ? {} : {
        zugangscode: zc
      }).then(function(j) {
        zfErgebnis(erg, j);
      });
    }).then(function() {
      zfLaeuft = false;
      zfFertig(erg, "");
    }).catch(function(e) {
      zfLaeuft = false;
      var text = e && e.message ? e.message : "Das ging nicht.";
      if (erg.erster) {
        zfFertig(erg, "Der Code vom Hauptgerät ging gerade nicht: " + text + " Du kannst ihn später hinzufügen. ");
        return;
      }
      var k2 = document.querySelector('[data-action="zf-ein"]');
      if (k2) {
        k2.disabled = false;
      }
      obWarumZeigen("zf", obFall(e, "zf"), e);
      if (!e || !e.status || e.status >= 500) {
        Api.rufOhneBlatt("zweifaktor_stand").then(function(st) {
          if (st && st.aktiv) {
            UI.toast(text);
            zfZeichnen();
          }
        }, function() {});
      }
    });
  }
  function zfFertig(erg, zusatz) {
    var vorher = (erg.hinweis || "") + (zusatz || "") + (erg.abgemeldet ? erg.abgemeldet + " andere(s) Gerät(e) wurden abgemeldet. Dort braucht es ab jetzt " + (erg.dort || "Zugangscode und Hauptgerät") + "." : "");
    if (erg.reserve) {
      zfReserveZeigen(erg.reserve, "Zwei-Faktor ist eingeschaltet", vorher.trim(), true);
    } else if (erg.ohneReserve) {
      UI.openSheet('<div class="sheet-title">Zwei-Faktor ist eingeschaltet</div>' + (vorher.trim() ? '<p class="sub zf-satz">' + esc(vorher.trim()) + "</p>" : "") + '<div class="notice warn zf-hinweis">' + ZF_OHNE_RESERVE + ' Reservecodes kannst du im Profil dazunehmen, solange nur ein Weg an ist.</div><div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Verstanden</button></div>');
    } else {
      UI.toast(vorher.trim() || "Zwei-Faktor ist eingeschaltet.");
    }
    Api.refreshMe().catch(function() {});
    zfZeichnen();
    geraeteZeichnen();
  }
  function zfKartenMeldung(t) {
    var m = document.getElementById("zf-msg");
    meldeZeile(m, t);
  }
  function zfDazu(art) {
    if (zfLaeuft) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    zfLaeuft = true;
    zfKartenMeldung(art === "frei" ? "Richte die Freigabe ein …" : "Richte den Code ein …");
    Api.schluesselMoeglich().then(function(ja) {
      if (!ja) {
        throw new Error(KEIN_SPEICHER);
      }
      Api.speicherBitten();
      return art === "frei" ? zfFreigabeEinrichten(konto, {}) : zfCodeEinrichten(konto, {});
    }).then(function(j) {
      zfLaeuft = false;
      zfKartenMeldung("");
      if (j && j.erster && Array.isArray(j.reserve)) {
        zfReserveZeigen(j.reserve, "Zwei-Faktor ist eingeschaltet", "", true);
      } else {
        UI.toast(art === "frei" ? "Die Freigabe liegt jetzt auf diesem Gerät." : "Der Code liegt jetzt auf diesem Gerät.");
      }
      Api.refreshMe().catch(function() {});
      zfZeichnen();
    }).catch(function(e) {
      zfLaeuft = false;
      zfKartenMeldung(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfWegFrage() {
    var w = zfWege() || {};
    var vier = typeof w.passkey === "boolean";
    var letzter = !w.freigabe && !w.passkey;
    UI.openSheet('<div class="sheet-title">Code entfernen</div><p class="sub zf-satz">' + (letzter ? "Das ist dein letzter Weg. Danach ist die Zwei-Faktor-Anmeldung aus, der Zugangscode genügt wieder allein, und die Reservecodes gelten nicht mehr." : vier ? "Den Code vom Hauptgerät entfernen? Deine anderen Wege bleiben." : "Den Code vom Hauptgerät entfernen? Die Freigabe und die Reservecodes bleiben.") + '</p><p class="sub err-text" id="zf-sheet-msg" role="status"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn btn-danger" data-action="zf-weg-ok">Entfernen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function zfAusFertig(j, art, konto) {
    var neu4 = art === "freigabe" || art === "passkey" || art === "reserve";
    var noch = neu4 ? !(j && j.aktiv === false) : !!(j && j.aktiv);
    var weg = [];
    if (!noch || art === "freigabe") {
      weg.push(Api.freigabeLoeschen(konto));
    }
    if (!noch || art === "code") {
      weg.push(Api.totpLoeschen(konto));
    }
    var FERTIG = {
      code: "Der Code ist entfernt.",
      freigabe: "Die Freigabe ist entfernt.",
      passkey: "Der Passkey ist entfernt.",
      reserve: "Die Reservecodes sind aus. " + ZF_OHNE_RESERVE
    };
    return Promise.all(weg).then(function() {
      UI.closeSheet();
      UI.toast(!noch ? "Zwei-Faktor ist ausgeschaltet." : FERTIG[art] || "Erledigt.");
      Api.refreshMe().catch(function() {});
      zfZeichnen();
      geraeteZeichnen();
    });
  }
  function zfWegSenden() {
    if (zfLaeuft) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    zfLaeuft = true;
    zfMeldung("Einen Moment …");
    Api.call("zweifaktor_aus", {
      weg: "code"
    }).then(function(j) {
      zfLaeuft = false;
      return zfAusFertig(j, "code", konto);
    }).catch(function(e) {
      zfLaeuft = false;
      zfMeldung(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfAusAlle() {
    if (zfStand && zfStand.pflicht === true || Api.zweifaktor && Api.zweifaktor.pflicht === true && !!Api.zweifaktor.wege) {
      zfKartenMeldung(ZF_PFLICHT_SATZ);
      return;
    }
    var werkzeuge = !!(zfStand && zfStand.werkzeuge || Api.zweifaktor && Api.zweifaktor.werkzeuge);
    var w4 = zfWege() || {};
    var vier = typeof w4.passkey === "boolean";
    UI.openSheet('<div class="sheet-title">Zwei-Faktor ganz ausschalten</div><p class="sub zf-satz">Danach genügt wieder der Zugangscode allein. Wer ihn kennt, ist dann in deinem Konto. ' + (vier ? "Alle Wege, deine Passkeys bei COMMONS und alle Reservecodes fallen weg." + (w4.passkey ? " Den Passkey auf deinem Gerät löschst du danach in dessen Einstellungen (Passwörter)." : "") : "Beide Wege und alle Reservecodes fallen weg.") + "</p>" + (werkzeuge ? '<p class="sub zf-satz">Admin-, Wallet- und Entwickler-Werkzeuge gehen erst wieder, wenn du sie neu einschaltest.</p>' : "") + '<p class="sub err-text" id="zf-sheet-msg" role="status"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn btn-danger" data-action="zf-aus-alle-ok">Ausschalten</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
  }
  function zfAusAlleSenden() {
    if (zfLaeuft) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    zfLaeuft = true;
    zfMeldung("Einen Moment …");
    Api.call("zweifaktor_aus", {
      weg: "alle"
    }).then(function(j) {
      zfLaeuft = false;
      return zfAusFertig(j, "alle", konto);
    }).catch(function(e) {
      zfLaeuft = false;
      zfMeldung(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfCodeZeigen() {
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    UI.openSheet('<div id="zf-code-blatt"><div class="sheet-title">Code vom Hauptgerät</div><p class="sub zf-satz">Tippe diesen Code auf dem anderen Gerät ein. Er wechselt alle 30 Sekunden.</p><div class="zf-code-gross" id="zf-code-wert" aria-live="polite" aria-atomic="true">··· ···</div><p class="sub zf-code-hinweis" id="zf-code-hinweis" aria-live="polite"></p><div class="zf-balken" id="zf-code-balken" role="progressbar" aria-label="Restzeit des Codes" aria-valuemin="0" aria-valuemax="30" aria-valuenow="30"><span class="zf-balken-fuell" id="zf-code-fuell"></span></div><p class="sub zf-rest" id="zf-code-rest"></p><p class="sub err-text" id="zf-sheet-msg" role="status"></p><div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Fertig</button></div></div>');
    var fenster = -1;
    var gezeigt = -1;
    var spanne = 30;
    var uhr = null;
    function zeigen(text, hinweis) {
      var el = document.getElementById("zf-code-wert");
      var h = document.getElementById("zf-code-hinweis");
      if (el) {
        el.textContent = text;
      }
      if (h) {
        h.textContent = hinweis || "";
      }
    }
    function tick() {
      if (!document.getElementById("zf-code-blatt")) {
        if (uhr) {
          clearInterval(uhr);
          uhr = null;
        }
        return;
      }
      var jetzt = Date.now();
      var s0 = Math.floor(jetzt / 3e4);
      var rest = 30 - jetzt % 3e4 / 1e3 + (gezeigt > s0 ? 30 * (gezeigt - s0) : 0);
      var fuell = document.getElementById("zf-code-fuell");
      var balken = document.getElementById("zf-code-balken");
      var restEl = document.getElementById("zf-code-rest");
      if (fuell) {
        fuell.style.width = (Math.min(rest, spanne) / spanne * 100).toFixed(1) + "%";
      }
      if (balken) {
        balken.setAttribute("aria-valuemax", String(spanne));
        balken.setAttribute("aria-valuenow", String(Math.min(spanne, Math.ceil(rest))));
      }
      if (restEl) {
        restEl.textContent = "Noch " + Math.ceil(rest) + " Sekunden";
      }
      if (s0 === fenster) {
        return;
      }
      fenster = s0;
      Api.totpSchrittFrei(konto).then(function(s) {
        if (fenster !== s0) {
          return null;
        }
        if (s > s0 + 1) {
          gezeigt = -1;
          zeigen("··· ···", "Gleich kommt der nächste Code.");
          return null;
        }
        return Api.totpCode(konto, s).then(function(c) {
          if (fenster === s0) {
            gezeigt = s;
            spanne = s > s0 ? 60 : 30;
            zeigen(c.slice(0, 3) + " " + c.slice(3), s > s0 ? "Gilt ab sofort." : "");
          }
        });
      }).catch(function(e) {
        var m = document.getElementById("zf-sheet-msg");
        if (m) {
          m.textContent = e && e.message ? e.message : "Der Code ließ sich nicht rechnen.";
        }
        if (uhr) {
          clearInterval(uhr);
          uhr = null;
        }
      });
    }
    tick();
    uhr = setInterval(tick, 250);
  }
  function zfCodeFaelltBeimWechsel() {
    var w = zfWege() || {};
    if (!w.code || !(w.freigabe || w.passkey)) {
      return false;
    }
    return [ "code", "freigabe", "passkey", "reserve" ].filter(function(x) {
      return w[x] === true;
    }).length > 2;
  }
  function hauptZfSenden() {
    if (zfLaeuft) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      return;
    }
    var w0 = zfWege() || {};
    var mitFrei = !!w0.freigabe;
    var codeFaellt = !!w0.code && (!!w0.freigabe || !!w0.passkey);
    var codeWeg = false;
    function msg(t) {
      meldeZeile(document.getElementById("hg-msg"), t);
    }
    var knopf = document.querySelector('[data-action="geraet-haupt-zf"]');
    if (knopf) {
      knopf.disabled = true;
    }
    zfLaeuft = true;
    msg("Einen Moment …");
    Api.schluesselMoeglich().then(function(ja) {
      if (!ja) {
        throw new Error(KEIN_SPEICHER);
      }
      Api.speicherBitten();
      return mitFrei ? Api.freigabeSchluesselNeu(konto) : null;
    }).then(function(xy) {
      return Api.call("geraet_haupt", xy ? {
        x: xy.x,
        y: xy.y
      } : {}).then(function(j) {
        if (xy) {
          Api.freigabeBehalten(konto);
        }
        return j;
      }, function(e) {
        return (xy ? Api.freigabeVerwerfen(konto, e) : Promise.resolve()).then(function() {
          throw e;
        });
      });
    }).then(function(j) {
      sitzungMerken(!!(j && j.haupt));
      codeWeg = codeFaellt && !(j && j.code_neu);
      if (!(j && j.code_neu)) {
        return null;
      }
      msg("Richte den Code auf diesem Gerät ein …");
      return zfCodeEinrichten(konto, {}).then(function() {
        return null;
      }, function(e) {
        return e || new Error("Das ging nicht.");
      });
    }).then(function(codeFehler) {
      zfLaeuft = false;
      UI.closeSheet();
      if (codeWeg && !codeFehler) {
        UI.openSheet('<div class="sheet-title" id="hg-code-weg-blatt">Dieses Gerät ist jetzt dein Hauptgerät</div><p class="sub zf-satz">Der Code vom bisherigen Hauptgerät gilt nicht mehr und ist jetzt aus (höchstens zwei Wege). Willst du ihn wieder, nimm im Profil zuerst einen anderen Weg weg.</p><div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Verstanden</button></div>');
      } else {
        UI.toast(codeFehler ? "Dieses Gerät ist jetzt dein Hauptgerät. Den Code richte bitte im Profil neu ein: " + codeFehler.message : "Dieses Gerät ist jetzt dein Hauptgerät. Deine Zwei-Faktor-Anmeldung liegt jetzt hier.");
      }
      Api.refreshMe().catch(function() {});
      zfZeichnen();
      geraeteZeichnen();
    }).catch(function(e) {
      zfLaeuft = false;
      var k2 = document.querySelector('[data-action="geraet-haupt-zf"]');
      if (k2) {
        k2.disabled = false;
      }
      msg(e && e.message ? e.message : "Das ging nicht.");
    });
  }
  function zfHin() {
    profilHin("zf-karte");
  }
  function profilHin(kartenId) {
    UI.closeSheet();
    location.hash = "#/profil";
    window.dispatchEvent(new Event("hashchange"));
    setTimeout(function() {
      var k = document.getElementById(String(kartenId || ""));
      pfBereichAuf(k);
      if (k && k.scrollIntoView) {
        k.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    }, 120);
  }
  var zfHinweisDa = "";
  var zfHinweisWecker = null;
  function zfHinweisGemerkt(konto) {
    try {
      return String(sessionStorage.getItem("commons.zf-hinweis") || "").split(",").indexOf(konto) >= 0;
    } catch (e) {
      return false;
    }
  }
  function zfHinweisMerken(konto) {
    try {
      var l = String(sessionStorage.getItem("commons.zf-hinweis") || "").split(",").filter(function(x) {
        return /^[0-9a-f-]{36}$/i.test(x);
      });
      if (l.indexOf(konto) < 0) {
        l.push(konto);
      }
      sessionStorage.setItem("commons.zf-hinweis", l.slice(-5).join(","));
    } catch (e) {}
  }
  Api.on("zweifaktor", function(z) {
    var konto = Api.profile && Api.profile.id || "";
    if (!z || !z.pflicht || z.aktiv !== false || !konto || zfHinweisDa === konto) {
      return;
    }
    if (zfHinweisGemerkt(konto)) {
      zfHinweisDa = konto;
      return;
    }
    if (zfHinweisWecker) {
      return;
    }
    zfHinweisWecker = setTimeout(function() {
      zfHinweisWecker = null;
      zfPflichtBlatt();
    }, 900);
  });
  function zfPflichtBlatt() {
    var z = Api.zweifaktor;
    var konto = Api.profile && Api.profile.id || "";
    if (!Api.loggedIn() || !z || !z.pflicht || z.aktiv !== false || !konto || zfHinweisDa === konto) {
      return;
    }
    if (UI.sheetOpen()) {
      return;
    }
    zfHinweisDa = konto;
    zfHinweisMerken(konto);
    var mitWegen = !!(z.wege && typeof z.wege === "object");
    UI.openSheet('<div class="sheet-title" id="zf-pflicht-blatt">Zwei-Faktor ist für dein Konto Pflicht</div>' + (mitWegen ? '<p class="sub" style="margin-bottom:10px">Für Admin und Wallet ist Zwei-Faktor Pflicht. Neben dem Zugangscode bestätigst du dann jede Anmeldung auf einem neuen Gerät. Bis sie an ist, bleiben diese Bereiche zu. Das Einrichten dauert zwei Minuten.</p>' : '<p class="sub" style="margin-bottom:10px">Dein Konto darf mehr als andere (Admin, Wallet oder Entwickler). Deshalb braucht es neben dem Zugangscode einen zweiten Faktor. Bis er eingerichtet ist, bleiben diese Bereiche zu. Das Einrichten dauert zwei Minuten.</p>') + '<div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="zf-hin">Jetzt einrichten</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Später</button>') + "</div>");
  }
  Api.on("faktor-einrichten", function() {
    if (document.getElementById("zf-hin-karte") || location.hash.indexOf("profil") >= 0) {
      return;
    }
    if (UI.blattGeschuetzt && UI.blattGeschuetzt()) {
      UI.toast("Dafür brauchst du zuerst Zwei-Faktor. Du richtest sie im Profil ein.");
      return;
    }
    UI.openSheet('<div id="zf-hin-karte"><div class="sheet-title">Zuerst Zwei-Faktor einrichten</div><p class="sub" style="margin-bottom:10px">Das geht erst mit Zwei-Faktor-Anmeldung. Du richtest sie im Profil ein, das dauert zwei Minuten.</p><div class="btn-row">' + knopfReihe('<button type="button" class="btn" data-action="zf-hin">Zum Profil</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button>') + "</div></div>");
  });
  var ahOffen = [];
  var ahKonto = "";
  var ahZuletzt = 0;
  var ahFragt = false;
  var ahSpaeter = null;
  var ahUnbekannt = false;
  var ahLaeuft = false;
  var ahDanach = null;
  var ahBlattWecker = null;
  var ahBlattHinweis = null;
  var ahHalten = "";
  var AH_ME_ABSTAND_MS = 27e4;
  var AH_POST_ABSTAND_MS = 6e4;
  var AH_ID = /^[0-9a-f-]{36}$/i;
  var AH_LS = "commons.admin-hilfe.v1";
  function ahMerk() {
    try {
      var o = JSON.parse(localStorage.getItem(AH_LS) || "null");
      if (o && Array.isArray(o.gezeigt) && Array.isArray(o.passt)) {
        return o;
      }
    } catch (e) {}
    return {
      gezeigt: [],
      passt: []
    };
  }
  function ahMerken(feld, id) {
    var o = ahMerk();
    if (o[feld].indexOf(id) < 0) {
      o[feld].push(id);
      o[feld] = o[feld].slice(-20);
    }
    try {
      localStorage.setItem(AH_LS, JSON.stringify(o));
    } catch (e) {}
  }
  function ahZeit(t) {
    var d = new Date(t);
    if (isNaN(d.getTime())) {
      return "";
    }
    return d.toLocaleDateString("de-DE") + ", " + d.toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit"
    }) + " Uhr";
  }
  function ahLesen(j) {
    var l = j && Array.isArray(j.anfragen) ? j.anfragen : [];
    return l.filter(function(x) {
      return x && AH_ID.test(String(x.id || "")) && (x.art === "code_neu" || x.art === "zweifaktor_zurueck") && !isNaN(Date.parse(x.wirksam_ab)) && (!x.status || x.status === "wartet");
    }).slice(0, 4).map(function(x) {
      return {
        id: String(x.id).toLowerCase(),
        art: x.art,
        erstellt_am: x.erstellt_am || null,
        wirksam_ab: x.wirksam_ab
      };
    });
  }
  function ahWas(a) {
    return a.art === "code_neu" ? "deinen Zugangscode neu ausstellen" : "deine Zwei-Faktor-Anmeldung zurücksetzen";
  }
  function ahFolge(a) {
    return a.art === "code_neu" ? "Dann gilt dein jetziger Zugangscode nicht mehr, und alle deine Geräte werden abgemeldet." : "Dann sind alle Wege deiner Zwei-Faktor-Anmeldung weg, und alle deine Geräte werden abgemeldet.";
  }
  function ahSatz(a) {
    return "Der Admin will " + ahWas(a) + ", wirksam ab " + ahZeit(a.wirksam_ab) + ".";
  }
  function ahDanachRufen(ok) {
    var d = ahDanach;
    ahDanach = null;
    if (d) {
      try {
        d(ok);
      } catch (e) {}
    }
  }
  function ahPruefen(danach) {
    if (typeof danach === "function") {
      ahDanach = danach;
    }
    if (!Api.loggedIn() || !Api.rufLeise || ahUnbekannt || document.hidden) {
      ahDanachRufen(false);
      return;
    }
    if (ahFragt) {
      if (ahDanach && !ahSpaeter) {
        ahSpaeter = setTimeout(function() {
          ahSpaeter = null;
          ahPruefen();
        }, 700);
      }
      return;
    }
    var warten = ahZuletzt + 2e3 - Date.now();
    if (warten > 0) {
      if (!ahSpaeter) {
        ahSpaeter = setTimeout(function() {
          ahSpaeter = null;
          ahPruefen();
        }, warten);
      }
      return;
    }
    var konto = Api.profile && Api.profile.id;
    if (!konto) {
      ahDanachRufen(false);
      return;
    }
    var d = ahDanach;
    ahDanach = null;
    var gelesen = false;
    ahFragt = true;
    ahZuletzt = Date.now();
    Api.rufLeise("admin_hilfe_offen").then(function(j) {
      if (!Api.profile || Api.profile.id !== konto) {
        return;
      }
      ahKonto = konto;
      ahOffen = ahLesen(j);
      gelesen = true;
      var ahAlt = document.querySelector('#sheet-root [data-action="ah-nein"], #sheet-root [data-action="ah-nein-ok"]');
      var ahAltId = ahAlt ? String(ahAlt.getAttribute("data-id") || "").toLowerCase() : "";
      if (ahAltId && !ahLaeuft && ahAltId !== ahHalten && !ahOffen.some(function(x) {
        return x.id === ahAltId;
      })) {
        UI.closeSheet();
      }
      ahZeichnen();
      setTimeout(ahBlatt, 900);
    }, function(e) {
      if (e && (e.status === 404 || e.faktor)) {
        ahUnbekannt = true;
      }
    }).then(function() {
      ahFragt = false;
      if (d) {
        try {
          d(gelesen);
        } catch (e) {}
      }
    });
  }
  function ahNachMe() {
    if (Date.now() - ahZuletzt >= AH_ME_ABSTAND_MS) {
      ahPruefen();
    }
  }
  function ahNachPost() {
    if (Date.now() - ahZuletzt >= AH_POST_ABSTAND_MS) {
      ahPruefen();
    }
  }
  function ahLeeren() {
    ahOffen = [];
    ahKonto = "";
    ahZuletzt = 0;
    ahUnbekannt = false;
    ahDanach = null;
    ahBlattHinweis = null;
    ahHalten = "";
    if (ahBlattWecker) {
      clearTimeout(ahBlattWecker);
      ahBlattWecker = null;
    }
    var box = document.getElementById("ah-box");
    if (box) {
      box.innerHTML = "";
    }
  }
  function ahZeichnen() {
    var box = document.getElementById("ah-box");
    if (!box) {
      return;
    }
    var konto = Api.profile && Api.profile.id;
    var l = konto && konto === ahKonto ? ahOffen : [];
    var passt = ahMerk().passt;
    box.innerHTML = l.map(function(a) {
      var ja = passt.indexOf(a.id) >= 0;
      return '<div class="card ah-karte" data-ah-id="' + esc(a.id) + '" role="status"><div class="ah-kopf"><span class="pf-icon pf-icon-schild" aria-hidden="true"></span><h3>Der Admin will helfen</h3></div><p class="sub ah-satz"><b>' + esc(ahSatz(a)) + "</b> " + esc(ahFolge(a)) + "</p>" + (ja ? '<p class="sub ah-satz">Du hast bestätigt, dass das passt. Bis dahin kannst du noch widersprechen.</p><div class="btn-row"><button type="button" class="btn-ghost btn-small btn-danger" data-action="ah-nein" data-id="' + esc(a.id) + '">Doch widersprechen</button></div>' : '<p class="sub ah-satz">Warst du das nicht?</p><div class="btn-row"><button type="button" class="btn btn-small btn-danger" data-action="ah-nein" data-id="' + esc(a.id) + '">Nein, das war ich nicht</button><button type="button" class="btn-ghost btn-small" data-action="ah-ja" data-id="' + esc(a.id) + '">Ja, passt</button></div>') + '<p class="sub err-text ah-msg" id="ah-msg-' + esc(a.id) + '" role="status"></p></div>';
    }).join("");
  }
  function ahBlatt(runde) {
    var konto = Api.profile && Api.profile.id;
    if (!konto || konto !== ahKonto) {
      return;
    }
    var m = ahMerk();
    var a = ahOffen.filter(function(x) {
      return m.gezeigt.indexOf(x.id) < 0 && m.passt.indexOf(x.id) < 0;
    })[0];
    if (!a) {
      return;
    }
    if (UI.sheetOpen() || frOffen) {
      runde = (typeof runde === "number" ? runde : 0) + 1;
      if (!ahBlattWecker && runde <= 300) {
        ahBlattWecker = setTimeout(function() {
          ahBlattWecker = null;
          ahBlatt(runde);
        }, 2e3);
      }
      return;
    }
    UI.openSheet('<div class="sheet-title" id="ah-blatt">Der Admin will helfen</div><p class="sub zf-satz"><b>' + esc(ahSatz(a)) + "</b> " + esc(ahFolge(a)) + '</p><p class="sub zf-satz">Warst du das nicht? Dann widersprich jetzt. Danach passiert nichts, und der Admin bekommt Bescheid.</p><p class="sub err-text" id="ah-sheet-msg" role="status"></p><div class="btn-row"><button type="button" class="btn btn-danger" data-action="ah-nein" data-id="' + esc(a.id) + '">Nein, das war ich nicht</button><button type="button" class="btn-ghost" data-action="ah-ja" data-id="' + esc(a.id) + '">Ja, passt</button></div>');
    if (!document.getElementById("ah-blatt")) {
      return;
    }
    ahMerken("gezeigt", a.id);
    if (ahBlattHinweis && ahBlattHinweis.id === a.id) {
      var hm = document.getElementById("ah-sheet-msg");
      if (hm) {
        hm.textContent = ahBlattHinweis.text;
      }
    }
    ahBlattHinweis = null;
  }
  function ahMeldung(id, text) {
    var m = document.getElementById("ah-zc-msg") || document.getElementById("ah-sheet-msg") || document.getElementById("ah-msg-" + id);
    meldeZeile(m, text);
  }
  function ahJa(id) {
    if (!id || !AH_ID.test(id)) {
      return;
    }
    ahMerken("passt", id);
    if (document.getElementById("ah-blatt")) {
      UI.closeSheet();
    }
    ahZeichnen();
  }
  function ahNein(id) {
    if (!id || !AH_ID.test(id) || ahLaeuft) {
      return;
    }
    var z = Api.zweifaktor;
    if (z && z.aktiv === true) {
      ahNeinSenden(id, null);
      return;
    }
    UI.openSheet('<div class="sheet-title" id="ah-zc-blatt">Widersprechen</div><p class="sub zf-satz">Zur Sicherheit gib deinen jetzigen Zugangscode ein. So kann niemand, der nur dein Gerät in der Hand hat, den Widerspruch für dich einlegen.</p><label class="fld" for="ah-zc">Zugangscode</label><input type="password" id="ah-zc" aria-label="Zugangscode" aria-describedby="ah-zc-msg" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="CMN-XXXX-XXXX-XXXX"><p class="sub err-text" id="ah-zc-msg" role="status"></p><div class="btn-row">' + knopfReihe('<button type="button" class="btn btn-danger" data-action="ah-nein-ok" data-id="' + esc(id) + '">Widersprechen</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>') + "</div>");
    var f = document.getElementById("ah-zc");
    if (f) {
      f.addEventListener("keydown", function(ev) {
        if (ev.key === "Enter") {
          ahNeinMitCode(id);
        }
      });
      setTimeout(function() {
        try {
          f.focus();
        } catch (e) {}
      }, 50);
    }
  }
  function ahNeinMitCode(id) {
    var f = document.getElementById("ah-zc");
    var zc = f ? String(f.value || "").trim() : "";
    if (!zc) {
      ahMeldung(id, "Bitte den Zugangscode eingeben.");
      if (f) {
        f.focus();
      }
      return;
    }
    ahNeinSenden(id, zc);
  }
  function ahNeinSenden(id, zc) {
    if (ahLaeuft) {
      return;
    }
    ahLaeuft = true;
    ahMeldung(id, "Einen Moment …");
    var knoepfe = document.querySelectorAll('[data-action="ah-nein"], [data-action="ah-nein-ok"]');
    Array.prototype.forEach.call(knoepfe, function(k) {
      k.disabled = true;
    });
    var d = {
      id: id
    };
    if (zc) {
      d.zugangscode = zc;
    }
    Api.call("admin_hilfe_ablehnen", d).then(function() {
      ahLaeuft = false;
      ahOffen = ahOffen.filter(function(x) {
        return x.id !== id;
      });
      UI.closeSheet();
      UI.openSheet('<div class="sheet-title" id="ah-fertig">Widersprochen</div><p class="sub zf-satz">Der Antrag ist abgelehnt, an deinem Konto ändert sich nichts. Der Admin bekommt Bescheid.</p><p class="sub zf-satz">Hast du den Admin nicht selbst gefragt, kennt vielleicht jemand dein Konto. Sieh unter „Angemeldete Geräte“ nach und erzeuge, wenn dir etwas fremd ist, einen neuen Zugangscode.</p><div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Verstanden</button></div>');
      ahZeichnen();
      setTimeout(ahPruefen, 2500);
    }).catch(function(e) {
      ahLaeuft = false;
      var k2 = document.querySelectorAll('[data-action="ah-nein"], [data-action="ah-nein-ok"]');
      Array.prototype.forEach.call(k2, function(k) {
        k.disabled = false;
      });
      ahMeldung(id, e && e.message ? e.message : "Das ging nicht.");
      if (zc) {
        var f2 = document.getElementById("ah-zc");
        if (f2) {
          f2.value = "";
          f2.focus();
        }
      }
      if (e && (e.status === 404 || e.status === 409 || e.status === 410)) {
        var offenEl = document.getElementById("ah-blatt") || document.getElementById("ah-zc-blatt");
        var offenK = offenEl ? document.querySelector('#sheet-root [data-action="ah-nein"], #sheet-root [data-action="ah-nein-ok"]') : null;
        var offenId = offenK ? String(offenK.getAttribute("data-id") || "").toLowerCase() : "";
        if (offenId && offenId === String(id).toLowerCase()) {
          ahHalten = offenId;
          ahPruefen(function(gelesen) {
            ahHalten = "";
            var neu = gelesen ? ahOffen.filter(function(x) {
              return x.id !== offenId;
            })[0] : null;
            if (!neu) {
              return;
            }
            var satz = "Der Admin hat den Antrag erneuert. Bitte diesem widersprechen, falls du es nicht warst.";
            ahBlattHinweis = {
              id: neu.id,
              text: satz
            };
            ahMeldung(offenId, satz);
            UI.toast(satz);
            setTimeout(function() {
              var k3 = document.querySelector('#sheet-root [data-action="ah-nein"], #sheet-root [data-action="ah-nein-ok"]');
              if (k3 && String(k3.getAttribute("data-id") || "").toLowerCase() === offenId && !ahLaeuft) {
                UI.closeSheet();
              }
            }, 1500);
          });
        } else {
          setTimeout(ahPruefen, 2500);
        }
      }
    });
  }
  var VERLAUF_NAMEN = {
    new_code: "Neuer Zugangscode",
    geraete_abmelden: "Alle anderen Geräte abgemeldet",
    geraet_abmelden: "Ein Gerät abgemeldet",
    logout: "Abgemeldet",
    zweifaktor_start: "Zwei-Faktor: Einrichtung begonnen",
    zweifaktor_bestaetigen: "Zwei-Faktor: Code eingerichtet",
    zweifaktor_aus: "Zwei-Faktor ausgeschaltet oder Code entfernt",
    zweifaktor_reserve_neu: "Neue Reservecodes",
    faktor_bestaetigen: "Mit zweitem Faktor bestätigt",
    freigabe_einrichten: "Freigabe auf dem Hauptgerät eingerichtet",
    freigabe_aus: "Freigabe auf dem Hauptgerät ausgeschaltet",
    freigabe_entscheiden: "Auf dem Hauptgerät entschieden",
    faktor_freigabe: "Bestätigung per Freigabe",
    geraet_haupt: "Hauptgerät festgelegt",
    geraet_haupt_weg: "Hauptgerät aufgehoben",
    passkey_anlegen: "Passkey angelegt",
    passkey_weg: "Passkey entfernt",
    zweifaktor_wahl: "Reservecodes gewählt oder abgewählt",
    profilbild_abgleich_setzen: "Profilbild-Abgleich geändert",
    admin_code_neu: "Admin-Hilfe: neuer Zugangscode",
    admin_zweifaktor_zuruecksetzen: "Admin-Hilfe: Zwei-Faktor zurücksetzen",
    admin_hilfe_abbrechen: "Admin-Hilfe abgebrochen",
    admin_hilfe_ablehnen: "Widerspruch gegen eine Hilfe vom Admin",
    wallet_tresor_holen: "Wallet-Tresor geholt",
    wallet_tresor_sichern: "Wallet-Tresor gespeichert",
    wallet_tresor_loeschen: "Wallet-Tresor gelöscht",
    wallet_adresse_setzen: "Wallet-Adresse gesetzt",
    wallet_adresse_weg: "Wallet-Adresse entfernt",
    client_create: "Schlüssel angelegt",
    client_list: "Schlüssel angesehen",
    client_delete: "Schlüssel gelöscht",
    kassa_unterschreiben: "Kassa: Unterschrift",
    kassa_inhaber_uebergeben: "Kassa: Inhaber übergeben",
    kassa_abrechnung_oeffnen: "Kassa: Abrechnung wieder öffnen",
    kassa_entfernen: "Kassa: Austritt oder Herausnehmen",
    kassa_rolle_setzen: "Kassa: Rolle ändern",
    kassa_einladen: "Kassa: Einladung als Chef"
  };
  function verlaufText(e) {
    var a = String(e.aktion || "");
    var r = String(e.ergebnis || "");
    var d = e.details && typeof e.details === "object" ? e.details : {};
    var ART = {
      code: "Code",
      reserve: "Reservecode",
      geraet: "Hauptgerät",
      freigabe: "Freigabe",
      passkey: "Passkey"
    };
    var art = ART[d.art] || "";
    if (a === "freigabe") {
      var fuer = d.zweck === "bestaetigung" ? "Bestätigung" : "Anmeldung";
      return r === "angefragt" ? fuer + " wartet auf Freigabe am Hauptgerät" : r === "zugelassen" ? fuer + " auf dem Hauptgerät zugelassen" : r === "abgelehnt" ? fuer + " auf dem Hauptgerät abgelehnt" : r === "falsche_zahl" ? fuer + " abgelehnt: falsche Zahl eingetippt" : r === "abgebrochen" ? fuer + " am anderen Gerät zurückgezogen" : "Freigabe: " + r;
    }
    if (a === "admin_hilfe") {
      var wer = d.admin ? " (" + d.admin + ")" : "";
      var hWas = d.art === "code_neu" ? "neuer Zugangscode" : d.art === "zweifaktor_zurueck" ? "Zwei-Faktor zurücksetzen" : "";
      var hKlammer = hWas ? " (" + hWas + ")" : "";
      return r === "code_neu" ? "Der Admin" + wer + " hat dir einen neuen Zugangscode ausgestellt" : r === "zweifaktor_zurueck" ? "Der Admin" + wer + " hat deine Zwei-Faktor-Anmeldung zurückgesetzt" : r === "beantragt" ? d.art === "code_neu" ? "Der Admin" + wer + " hat beantragt, deinen Zugangscode neu auszustellen" : d.art === "zweifaktor_zurueck" ? "Der Admin" + wer + " hat beantragt, deine Zwei-Faktor-Anmeldung zurückzusetzen" : "Der Admin" + wer + " hat Hilfe beantragt" : r === "ausgefuehrt" ? d.art === "code_neu" ? "Neuer Zugangscode vom Admin ist jetzt wirksam" : d.art === "zweifaktor_zurueck" ? "Zwei-Faktor-Anmeldung vom Admin zurückgesetzt, jetzt wirksam" : "Hilfe vom Admin ist jetzt wirksam" : r === "abgelehnt" ? "Du hast der Hilfe vom Admin widersprochen" + hKlammer : r === "abgebrochen" ? "Der Admin" + wer + " hat seinen Antrag zurückgenommen" + hKlammer : "Hilfe vom Admin: " + r;
    }
    if (a === "faktor_freigabe" && r === "200") {
      return d.art === "freigabe" ? "Mit Freigabe vom Hauptgerät bestätigt" : "Bestätigung per Freigabe angefragt";
    }
    if (a === "anmeldung") {
      return r === "ok" ? "Anmeldung mit Zugangscode" : r === "code_ok_faktor_offen" ? "Zugangscode richtig, zweiter Faktor angefragt" : r === "gleiches_geraet" ? "Ältere Anmeldung auf demselben Gerät abgemeldet" : r === "faktor_nicht_pruefbar" ? "Anmeldung abgewiesen, Faktor nicht prüfbar" : r === "code_noch_nicht" ? "Anmeldung mit dem neuen Code vom Admin abgewiesen: er gilt noch nicht" : "Anmeldung: " + r;
    }
    if (a === "anmeldung_2fa") {
      return r === "ok" ? "Anmeldung mit zweitem Faktor" + (art ? " (" + art + ")" : "") : r === "falsch" ? d.art === "geraet" ? "Unterschrift des Hauptgeräts passte nicht" : d.art === "passkey" ? "Passkey passte nicht beim zweiten Faktor" : d.art === "reserve" ? "Falscher Reservecode beim zweiten Faktor" : "Falscher Code beim zweiten Faktor" : r === "gebremst" ? "Zu viele Versuche beim zweiten Faktor" : r === "abgelaufen" ? "Zweiter Faktor: Anfrage abgelaufen" + (art ? " (" + art + ")" : "") : "Zweiter Faktor: " + r;
    }
    if (a === "zweifaktor_wahl" && r === "200" && typeof d.reserve === "boolean") {
      return d.reserve ? "Reservecodes eingeschaltet" : "Reservecodes ausgeschaltet";
    }
    if (a === "konto_angelegt") {
      return "Konto angelegt";
    }
    if (a === "profilbild_abgleich_setzen" && r === "200" && typeof d.an === "boolean") {
      var pn = typeof d.programm === "string" ? d.programm.slice(0, 40) : "";
      if (pn && window.Store && Store.prog && Store.prog(pn).short !== "?") {
        pn = Store.prog(pn).name;
      }
      return "Profilbild-Abgleich" + (pn ? " mit " + pn : "") + (d.an ? " eingeschaltet" : " ausgeschaltet");
    }
    var name = VERLAUF_NAMEN[a] || (a.indexOf("admin_") === 0 ? "Admin: " + a.slice(6) : a);
    if (typeof d.ziel === "string" && d.ziel && a.indexOf("admin_") === 0) {
      name += " für " + d.ziel.slice(0, 40);
    }
    var wie = r === "200" ? "erledigt" : r === "403" ? "abgewiesen" : r === "429" ? "gebremst" : r === "400" ? "abgelehnt" : r === "410" ? "abgelaufen" : "Fehler " + r;
    return name + (art && a !== "faktor_freigabe" ? " (" + art + ")" : "") + ", " + wie;
  }
  function verlaufLaden() {
    var box = document.getElementById("verlauf-liste");
    if (!box) {
      return;
    }
    box.innerHTML = '<p class="sub">Wird geladen …</p>';
    Api.call("protokoll_meine").then(function(j) {
      var l = j.eintraege || [];
      var b = document.getElementById("verlauf-liste");
      if (!b) {
        return;
      }
      if (!l.length) {
        b.innerHTML = '<p class="sub">Noch nichts verzeichnet.</p>';
        return;
      }
      b.innerHTML = l.map(function(e) {
        var d = new Date(e.zeit);
        return '<div class="pk-zeile"><span class="pk-label">' + esc(verlaufText(e)) + '</span><span class="sub">' + esc(isNaN(d.getTime()) ? "" : d.toLocaleString("de-AT", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        })) + (e.geraet ? " · " + esc(e.geraet) : "") + (e.ip_kurz ? " · Netz " + esc(e.ip_kurz) : "") + "</span></div>";
      }).join("");
    }).catch(function(e) {
      pfLadeFehler(document.getElementById("verlauf-liste"), "verlauf", e);
    });
  }
  function action(a, el, ev) {
    switch (a) {
     case "ob-register":
      obRegister();
      return true;

     case "ob-login":
      obLogin();
      return true;

     case "ob-2fa":
      ob2fa();
      return true;

     case "ob-2fa-reserve":
      obArt = obArt === "reserve" ? "code" : "reserve";
      renderZweiterSchritt();
      return true;

     case "ob-2fa-art":
      {
        var obA = el.getAttribute("data-art");
        if (obA === "freigabe" || obA === "code" || obA === "reserve" || obA === "passkey") {
          obArt = obA;
          renderZweiterSchritt();
        }
        return true;
      }

     case "ob-passkey":
      obPasskey();
      return true;

     case "ob-warum":
      obWarumTun(el);
      return true;

     case "ob-2fa-zurueck":
      obZurueck("");
      return true;

     case "zf-einrichten":
      zfEinrichten();
      return true;

     case "zf-start":
      {
        var zfc = document.getElementById("zf-zugangscode");
        var zfcWert = zfc ? String(zfc.value || "").trim() : "";
        if (!zfcWert) {
          zfMeldung("Bitte den Zugangscode eingeben.");
          return true;
        }
        zfStarten({
          zugangscode: zfcWert
        });
        return true;
      }

     case "zf-start-alt":
      {
        var zfa = document.getElementById("zf-altcode");
        var zfaWert = zfa ? String(zfa.value || "").replace(/\s+/g, "") : "";
        if (!/^[0-9]{6}$/.test(zfaWert)) {
          zfMeldung("Bitte die 6 Ziffern aus der bisherigen App eingeben.");
          return true;
        }
        zfStarten({
          code: zfaWert
        });
        return true;
      }

     case "zf-bestaetigen":
      zfBestaetigen();
      return true;

     case "zf-aus":
      zfAus();
      return true;

     case "zf-aus-ok":
      zfAusSenden();
      return true;

     case "zf-reserve-neu":
      zfReserveNeu();
      return true;

     case "zf-hin":
      zfHin();
      return true;

     case "zf-ein":
      zfEin();
      return true;

     case "zf-dazu-frei":
      zfDazu("frei");
      return true;

     case "zf-dazu-code":
      zfDazu("code");
      return true;

     case "zf-weg-code":
      zfWegFrage();
      return true;

     case "zf-weg-ok":
      zfWegSenden();
      return true;

     case "zf-aus-alle":
      zfAusAlle();
      return true;

     case "zf-aus-alle-ok":
      zfAusAlleSenden();
      return true;

     case "zf-code-zeigen":
      zfCodeZeigen();
      return true;

     case "zf-weg-frei":
      zfFreiWegFrage();
      return true;

     case "zf-frei-weg-ok":
      zfFreiWegSenden();
      return true;

     case "zf-pk-dazu":
      zfPkDazu();
      return true;

     case "zf-pk-weg":
      zfPkWegFrage(el.getAttribute("data-id"));
      return true;

     case "zf-pk-weg-ok":
      zfPkWegSenden(el.getAttribute("data-id"));
      return true;

     case "zf-res-dazu":
      zfResDazu();
      return true;

     case "zf-res-weg":
      zfResWegFrage();
      return true;

     case "zf-res-weg-ok":
      zfResWegSenden();
      return true;

     case "verlauf-laden":
      verlaufLaden();
      return true;

     case "pf-neu-laden":
      {
        var plw = el.getAttribute("data-was");
        if (plw === "zf") {
          var zb = document.getElementById("zf-inhalt");
          if (zb) {
            zb.innerHTML = '<p class="sub">Wird geladen …</p>';
          }
          zfZeichnen();
        } else if (plw === "geraete") {
          var gb = document.getElementById("geraete-liste");
          if (gb) {
            gb.innerHTML = '<p class="sub">Wird geladen …</p>';
          }
          geraeteZeichnen();
        } else if (plw === "verlauf") {
          verlaufLaden();
        }
        return true;
      }

     case "ah-nein":
      ahNein(String(el.getAttribute("data-id") || ""));
      return true;

     case "ah-nein-ok":
      ahNeinMitCode(String(el.getAttribute("data-id") || ""));
      return true;

     case "ah-ja":
      ahJa(String(el.getAttribute("data-id") || ""));
      return true;

     case "profil-new-code-haupt":
      newCodeSenden({}, "nc-msg");
      return true;

     case "profil-new-code-ok":
      {
        var nca = document.getElementById("nc-alt");
        var ncaWert = nca ? String(nca.value || "").trim() : "";
        if (!ncaWert) {
          var ncm = document.getElementById("nc-msg");
          meldeZeile(ncm, "Bitte den bisherigen Zugangscode eingeben.");
          return true;
        }
        newCodeSenden({
          alter_code: ncaWert
        }, "nc-msg");
        return true;
      }

     case "geraet-haupt":
      hauptSetzen();
      return true;

     case "geraet-haupt-zf":
      hauptZfSenden();
      return true;

     case "geraet-haupt-ok":
      {
        var hgc = document.getElementById("hg-code");
        hauptSenden("geraet_haupt", {
          alter_code: hgc ? hgc.value : ""
        }, "hg-msg");
        return true;
      }

     case "geraet-haupt-weg":
      {
        return UI.frageDann({
          titel: "Hauptgerät aufheben?",
          satz: "Dieses Gerät ist dann kein Hauptgerät mehr. Es meldet sich wieder nach 14 Tagen ohne Nutzung ab, und ein neuer Zugangscode braucht wieder den alten.",
          ja: "Kein Hauptgerät mehr",
          gefahr: true
        }, function() {
          hauptSenden("geraet_haupt_weg", {}, "geraete-msg");
        });
      }

     case "geraet-weg":
      {
        var gid = el.getAttribute("data-id");
        if (!gid) {
          return true;
        }
        var nachG = wegeNachAbmelden();
        var gHaupt = el.getAttribute("data-haupt") === "1";
        return UI.frageDann(gHaupt ? {
          titel: "Dein Hauptgerät abmelden?",
          satz: "Nach dem Abmelden kommt dort keine Freigabe-Anfrage mehr an. " + nachG.satz + (nachG.keiner ? " Du hast keinen Passkey und keine Reservecodes: danach kannst du deine Wallet an keinem anderen Gerät mit dem Passwort freischalten. Richte vorher Reservecodes ein." : "") + " " + WOERTER_GEHEN_IMMER,
          ja: "Trotzdem abmelden",
          gefahr: true
        } : {
          titel: "Dieses Gerät abmelden?",
          satz: "Dort braucht es danach wieder den Zugangscode.",
          ja: "Abmelden",
          gefahr: true
        }, function() {
          geraetAbmelden(gid);
        });
      }

     case "geraete-weg":
      return UI.frageDann({
        titel: "Alle anderen Geräte abmelden?",
        satz: "Dieses hier bleibt angemeldet. Wer woanders drin war, braucht danach den Zugangscode.",
        ja: "Alle abmelden",
        gefahr: true
      }, geraeteAlleAbmelden);

     case "ob-copy-code":
      if (pendingCode) {
        UI.copy(pendingCode, "Zugangscode kopiert.");
      }
      return true;

     case "ob-code-done":
      pendingCode = null;
      document.body.classList.remove("no-tabs");
      location.hash = "#/start";
      window.dispatchEvent(new Event("hashchange"));
      return true;

     case "post-folder":
      postFolder = el.getAttribute("data-folder");
      renderPost();
      return true;

     case "post-compose":
      composeSheet();
      return true;

     case "post-stern":
      postStern(el.getAttribute("data-id"), el.getAttribute("data-folder"), el.getAttribute("data-an") !== "1", el);
      return true;

     case "post-alle-gelesen":
      postAlleGelesen(el);
      return true;

     case "post-leeren":
      {
        var lf = el.getAttribute("data-folder");
        if (lf === "inbox" || lf === "sent" || lf === "drafts") {
          postLeeren(lf);
        }
        return true;
      }

     case "post-open":
      openMail(el.getAttribute("data-id"), el.getAttribute("data-folder"));
      return true;

     case "post-send":
      sendMail();
      return true;

     case "post-save-draft":
      saveDraft();
      return true;

     case "post-delete":
      {
        var pdId = el.getAttribute("data-id"), pdOrdner = el.getAttribute("data-folder");
        return UI.frageDann({
          titel: "Brief löschen?",
          satz: "Er verschwindet aus deinem Postfach.",
          ja: "Löschen",
          nein: "Abbrechen",
          gefahr: true
        }, function() {
          deleteMail(pdId, pdOrdner);
        });
      }

     case "mail-code-kopieren":
      {
        UI.copy(el.getAttribute("data-code") || "", "Code kopiert.");
        el.textContent = "Kopiert";
        el.classList.add("kopiert");
        setTimeout(function() {
          el.textContent = "Kopieren";
          el.classList.remove("kopiert");
        }, 2e3);
        return true;
      }

     case "post-reply":
      replyFromSheet(el.getAttribute("data-id"));
      return true;

     case "post-datei":
      {
        var pd = document.getElementById("cmp-datei");
        if (pd) {
          pd.click();
        }
        return true;
      }

     case "post-ton":
      if (aufnahme && aufnahme.ziel === "post") {
        tonFertig();
      } else {
        tonStart("post");
      }
      return true;

     case "post-anhang-weg":
      postAnhaenge.splice(parseInt(el.getAttribute("data-i"), 10), 1);
      postAnhaengeZeichnen();
      return true;

     case "mail-anhang":
      mailAnhangOeffnen(el.getAttribute("data-id"), el.getAttribute("data-art"), el.getAttribute("data-name"));
      return true;

     case "copy-own-addr":
      UI.copy(Api.profile.address, "Adresse kopiert.");
      return true;

     case "account-confirm":
      Api.call("confirm_account").then(function() {
        return Api.refreshMe();
      }).then(function() {
        UI.closeSheet();
        UI.toast("Bestätigt. Der Admin wurde informiert und schaltet dich frei.");
        if (window.App && App.render) {
          App.render();
        }
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "copy-any":
      UI.copy(el.getAttribute("data-copy"), "Kopiert.");
      return true;

     case "chat-new":
      newChatSheet();
      return true;

     case "chat-neu-laden":
      {
        var clBox = document.getElementById("chat-list");
        if (clBox) {
          clBox.innerHTML = ladeZeilen(5, "Lade ...");
        }
        loadChatList();
        return true;
      }

     case "thread-neu-laden":
      {
        var tbBox = document.getElementById("thread-box");
        if (tbBox) {
          tbBox.innerHTML = '<div class="empty">Lade ...</div>';
        }
        loadThread();
        return true;
      }

     case "admin-neu-laden":
      {
        var anBox = document.getElementById("admin-box");
        if (anBox) {
          anBox.innerHTML = adminLaedtMarkup();
        }
        adminDaten = null;
        loadAdmin();
        return true;
      }

     case "chat-find":
      findAndOpenChat();
      return true;

     case "chat-open":
      if (Date.now() - chatListeLang < 900) {
        return true;
      }
      openThread({
        id: el.getAttribute("data-id"),
        name: el.getAttribute("data-name"),
        handle: el.getAttribute("data-handle"),
        address: el.getAttribute("data-address")
      });
      return true;

     case "chat-back":
      if (aufnahme) {
        tonAbbrechen();
      }
      if (tonSpieler) {
        tonSpieler.el.pause();
        tonSpieler = null;
      }
      stickerLadeOffen = false;
      chatPartner = null;
      antwortAuf = null;
      var shellEl = document.getElementById("chat-shell");
      if (shellEl) {
        shellEl.classList.remove("has-partner");
        renderRightPane();
        paintChatList();
      } else {
        renderChat();
      }
      return true;

     case "chat-send":
      sendChat();
      return true;

     case "chat-geld":
      {
        UI.closeSheet();
        if (!chatPartner || !geldMoeglich()) {
          return true;
        }
        var partnerG = chatPartner;
        Wallet.sendenAn({
          id: partnerG.id,
          name: partnerG.name,
          address: partnerG.address
        }, {
          nachricht: function(text) {
            if (!chatPartner || chatPartner.id !== partnerG.id) {
              return;
            }
            var feld3 = document.getElementById("chat-input");
            if (!feld3) {
              return;
            }
            feld3.value = text;
            feld3.dispatchEvent(new Event("input", {
              bubbles: true
            }));
            try {
              feld3.focus();
            } catch (e) {}
          }
        });
        return true;
      }

     case "chat-pin":
      UI.closeSheet();
      chatPinSetzen(el.getAttribute("data-id"), el.getAttribute("data-an") === "1");
      return true;

     case "chat-mehr":
      UI.openSheet('<div class="sheet-title">Anhängen</div><div class="menue-liste"><button type="button" class="menue-zeile" data-action="chat-foto">' + KLAMMER + '<span>Foto senden</span></button><button type="button" class="menue-zeile" data-action="stk-blatt">' + STICKER + "<span>Sticker</span></button>" + (geldMoeglich() ? '<button type="button" class="menue-zeile" data-action="chat-geld">' + GELD + "<span>Geld senden</span></button>" : "") + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
      return true;

     case "chat-foto":
      {
        UI.closeSheet();
        var dateiFeld = document.getElementById("chat-foto-datei");
        if (dateiFeld) {
          dateiFeld.click();
        }
        return true;
      }

     case "ton-start":
      tonStart();
      return true;

     case "ton-fertig":
      tonFertig();
      return true;

     case "ton-abbrechen":
      tonAbbrechen();
      return true;

     case "ton-hoeren":
      tonHoeren(el.getAttribute("data-id"));
      return true;

     case "msg-antworten":
      antwortSetzen(el.getAttribute("data-mid"));
      return true;

     case "antwort-weg":
      antwortAuf = null;
      antwortLeiste();
      return true;

     case "msg-weiterleiten":
      weiterBlatt(el.getAttribute("data-mid"));
      return true;

     case "weiter-an":
      weiterleiten(el.getAttribute("data-mid"), el.getAttribute("data-zu"), el.getAttribute("data-name"));
      return true;

     case "msg-anpinnen":
      anpinnen(el.getAttribute("data-mid"));
      return true;

     case "msg-stern":
      sternSetzen(el.getAttribute("data-mid"));
      return true;

     case "msg-loeschen":
      loeschenBlatt(el.getAttribute("data-mid"));
      return true;

     case "msg-weg-mir":
      nachrichtLoeschen(el.getAttribute("data-mid"), false);
      return true;

     case "msg-weg-alle":
      nachrichtLoeschen(el.getAttribute("data-mid"), true);
      return true;

     case "msg-kopieren":
      {
        var mk = nachrichtVon(el.getAttribute("data-mid"));
        if (mk) {
          UI.copy(mk.body, "Text kopiert.");
          UI.closeSheet();
        }
        return true;
      }

     case "zu-nachricht":
      UI.closeSheet();
      zuNachricht(el.getAttribute("data-mid"));
      return true;

     case "gem-zeigen":
      gemZeigen(el.getAttribute("data-mid"));
      return true;

     case "stk-blatt":
      UI.closeSheet();
      stickerLadeSchalten();
      return true;

     case "stk-lade-zu":
      stickerLadeZu();
      return true;

     case "stk-waehlen":
      {
        var sd = document.getElementById("stk-datei");
        if (sd) {
          sd.click();
        }
        return true;
      }

     case "stk-weg-modus":
      {
        stickerWegModus = !stickerWegModus;
        var wk = document.getElementById("stk-weg-knopf");
        if (wk) {
          wk.textContent = stickerWegModus ? "Fertig" : "Aufräumen";
        }
        blattMeldung("stk-msg", stickerWegModus ? "Tipp einen Sticker an, um ihn aus deinem Vorrat zu nehmen." : "", true);
        stickerZeichnen();
        return true;
      }

     case "stk-senden":
      stickerSenden(el.getAttribute("data-id"));
      return true;

     case "stk-weg":
      stickerWeg(el.getAttribute("data-id"));
      return true;

     case "ruf-test":
      rufTest();
      return true;

     case "pbild-waehlen":
      {
        var pf = document.getElementById("pbild-datei");
        if (pf) {
          pf.click();
        }
        return true;
      }

     case "pbild-weg":
      profilbildWeg();
      return true;

     case "pv-schalten":
      pvSchalten(el);
      return true;

     case "pv-pause":
      {
        var pp = String(el.getAttribute("data-prog") || "");
        if (PV_PROGRAMM.test(pp) && window.Store && Store.pauseSetzen) {
          Store.pauseSetzen(pp, el.getAttribute("data-an") === "1");
          var kk = document.getElementById("pf-verbunden");
          if (kk) {
            kk.innerHTML = pvInhalt();
          }
        }
        return true;
      }

     case "reakt-waehlen":
      reaktionsBlatt(el.getAttribute("data-id"));
      return true;

     case "reakt-setzen":
      reaktionSetzen(el.getAttribute("data-id"), el.getAttribute("data-z") || "");
      return true;

     case "foto-gross":
      anhangHolen(el.getAttribute("data-id")).then(function(url) {
        UI.openSheet('<div class="foto-gross"><img src="' + esc(url) + '" alt="Foto"></div><div class="btn-row"><a class="btn btn-ghost" href="' + esc(url) + '" download="commons-foto.jpg">Speichern</a><button type="button" class="btn btn-ghost" data-action="close-sheet">Schließen</button></div>');
      }).catch(function(e) {
        UI.toast(e && e.message ? e.message : "Foto nicht ladbar.");
      });
      return true;

     case "call-user":
      startCall({
        id: el.getAttribute("data-id"),
        name: el.getAttribute("data-name"),
        handle: el.getAttribute("data-handle"),
        address: el.getAttribute("data-address")
      });
      return true;

     case "call-accept":
      acceptIncoming();
      return true;

     case "call-decline":
      declineIncoming();
      return true;

     case "call-hangup":
      Rtc.hangup();
      hideCallUi();
      return true;

     case "call-mute":
      var muted = Rtc.toggleMute();
      var btn = document.getElementById("btn-mute");
      if (btn) {
        btn.textContent = designNeu() ? "Stumm" : muted ? "Laut" : "Stumm";
        btn.setAttribute("aria-pressed", muted ? "true" : "false");
      }
      return true;

     case "profil-save-name":
      var nameEl = document.getElementById("profile-name");
      var newName = (nameEl.value || "").trim();
      if (newName.length < 2) {
        UI.toast("Name zu kurz.");
        return true;
      }
      Api.call("update_name", {
        name: newName
      }).then(function() {
        return Api.refreshMe();
      }).then(function() {
        UI.toast("Gespeichert.");
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "profil-new-code":
      newCode();
      return true;

     case "admin-filter":
      adminFilter = el.getAttribute("data-f") || "alle";
      adminZeichnen();
      return true;

     case "admin-waehle":
      adminAuswahl = {
        art: el.getAttribute("data-art"),
        id: el.getAttribute("data-id")
      };
      adminZeichnen();
      return true;

     case "admin-daten-save":
      var datenInput = document.getElementById("progdaten-" + el.getAttribute("data-id"));
      Api.call("admin_daten_url_set", {
        program: el.getAttribute("data-id"),
        daten_url: datenInput ? datenInput.value.trim() : ""
      }).then(function() {
        UI.toast("Daten-Adresse gespeichert.");
        adminDaten = null;
        loadAdmin();
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "admin-schluessel":
      var pid = el.getAttribute("data-id");
      var ziel = document.getElementById("schluessel-" + pid);
      if (!ziel) {
        return true;
      }
      ziel.innerHTML = '<p class="sub" role="status" data-laeuft="1">Wird geholt …</p>';
      Api.call("admin_daten_schluessel", {
        program: pid
      }).then(function(j) {
        var z = document.getElementById("schluessel-" + pid);
        if (!z) {
          return;
        }
        z.innerHTML = '<h4 class="erl-titel">Schlüssel für ' + esc(pid) + '</h4><p class="sub">Trag ihn drüben in der Edge Function als Umgebungsvariable <span class="mono">COMMONS_DATEN_SCHLUESSEL</span> ein. Damit erkennt das Programm, dass eine Datenabfrage wirklich von COMMONS kommt. Niemals in eine Datei oder einen Commit.</p><div class="a-adresse">' + esc(j.schluessel) + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="copy-any" data-copy="' + esc(j.schluessel) + '">Kopieren</button><button type="button" class="btn-ghost" data-action="admin-schluessel-zu" data-id="' + esc(pid) + '">Wieder verbergen</button></div>';
      }).catch(function(e) {
        var z = document.getElementById("schluessel-" + pid);
        if (z) {
          z.innerHTML = designNeu() ? ladeFehler("Der Schlüssel ließ sich nicht holen", e, '<button type="button" class="btn-ghost" data-action="admin-schluessel" data-id="' + esc(pid) + '">Noch einmal</button>') : '<p class="sub">' + esc(e.message) + "</p>";
        }
      });
      return true;

     case "admin-schluessel-zu":
      var zu = document.getElementById("schluessel-" + el.getAttribute("data-id"));
      if (zu) {
        zu.innerHTML = "";
      }
      return true;

     case "admin-client":
      Api.call("admin_client_freigeben", {
        client_id: el.getAttribute("data-id"),
        an: el.getAttribute("data-an") === "1"
      }).then(function() {
        UI.toast(el.getAttribute("data-an") === "1" ? "Projekt freigegeben." : "Freigabe zurückgenommen.");
        adminDaten = null;
        loadAdmin();
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "admin-verify":
      Api.call("admin_verify", {
        user_id: el.getAttribute("data-id"),
        verified: el.getAttribute("data-v") === "1"
      }).then(function() {
        UI.toast("Gespeichert.");
        adminDaten = null;
        loadAdmin();
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "admin-wallet":
      {
        var wAn = el.getAttribute("data-an") === "1";
        var wId = el.getAttribute("data-id");
        var wSetzen = function() {
          Api.call("admin_konto_setzen", {
            user_id: wId,
            wallet_frei: wAn
          }).then(function() {
            UI.toast(wAn ? "Wallet freigeschaltet." : "Wallet gesperrt.");
            adminDaten = null;
            loadAdmin();
          }).catch(function(e) {
            UI.toast(e.message);
          });
        };
        if (!wAn && el.getAttribute("data-tresor") === "1") {
          return UI.frageDann({
            titel: "Wallet sperren?",
            satz: "Diese Wallet ist angelegt und enthält möglicherweise Guthaben. Nach dem Sperren kommt dieser Mensch über COMMONS nicht mehr an seine zwölf Wörter.",
            ja: "Sperren",
            nein: "Abbrechen",
            gefahr: true
          }, wSetzen);
        }
        wSetzen();
        return true;
      }

     case "admin-entwickler":
      {
        var eAn = el.getAttribute("data-an") === "1";
        Api.call("admin_konto_setzen", {
          user_id: el.getAttribute("data-id"),
          entwickler: eAn
        }).then(function() {
          UI.toast(eAn ? "Entwicklerbereich freigeschaltet." : "Entwicklerbereich geschlossen. Bestehende Schlüssel laufen weiter.");
          adminDaten = null;
          loadAdmin();
        }).catch(function(e) {
          UI.toast(e.message);
        });
        return true;
      }

     case "admin-keylimit":
      {
        var feld = document.getElementById("keylimit-" + el.getAttribute("data-id"));
        var zahl = feld ? parseInt(feld.value, 10) : NaN;
        if (!isFinite(zahl) || zahl < 0 || zahl > 100) {
          UI.toast("Eine Zahl von 0 bis 100.");
          return true;
        }
        Api.call("admin_konto_setzen", {
          user_id: el.getAttribute("data-id"),
          key_limit: zahl
        }).then(function() {
          UI.toast("Auf " + zahl + " gesetzt.");
          adminDaten = null;
          loadAdmin();
        }).catch(function(e) {
          UI.toast(e.message);
        });
        return true;
      }

     case "admin-zugang":
      Api.call("admin_zugang_setzen", {
        user_id: el.getAttribute("data-id"),
        program: el.getAttribute("data-prog"),
        an: el.getAttribute("data-an") === "1"
      }).then(function() {
        UI.toast(el.getAttribute("data-an") === "1" ? "Freigeschaltet." : "Wieder zugesperrt.");
        adminDaten = null;
        loadAdmin();
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "admin-code-neu":
     case "admin-zf-zurueck":
      {
        var rId = el.getAttribute("data-id");
        var rHandle = el.getAttribute("data-handle") || "";
        var rCode = a === "admin-code-neu";
        var rHaken = document.getElementById("admin-erkannt");
        if (!rHaken || !rHaken.checked) {
          var rMsg0 = document.getElementById("admin-rett-msg");
          var rText0 = "Bitte zuerst bestätigen, dass du die Person persönlich oder am Telefon erkannt hast.";
          if (rMsg0) {
            rettMeldung(rMsg0, rText0, "fehler");
          } else {
            UI.toast(rText0);
          }
          if (rHaken) {
            hakenFehler(rHaken);
            rHaken.focus();
          }
          return true;
        }
        var rNeu = !!(adminDaten && adminDaten.hilfe);
        var rSchon = ahWartendFuer({
          id: rId,
          handle: rHandle
        }).filter(function(x) {
          return x.art === (rCode ? "code_neu" : "zweifaktor_zurueck");
        }).length > 0;
        var rAktion = a;
        var rFrage = rNeu ? rCode ? {
          titel: "Neuen Zugangscode für " + rHandle + " beantragen?",
          ja: "Beantragen",
          satz: "Er gilt erst in 24 Stunden; bis dahin gilt der alte, und " + rHandle + " kann widersprechen. Wird er wirksam, sind alle Geräte abgemeldet."
        } : {
          titel: "Zwei-Faktor von " + rHandle + " zurücksetzen?",
          ja: "Beantragen",
          satz: "Es wirkt erst in 24 Stunden, und " + rHandle + " kann bis dahin widersprechen. Wird es wirksam, sind alle Geräte abgemeldet; danach richtet " + rHandle + " sie neu ein."
        } : rCode ? {
          titel: "Neuen Zugangscode für " + rHandle + " ausstellen?",
          ja: "Ausstellen",
          satz: "Der alte gilt dann nicht mehr, und alle Geräte werden abgemeldet."
        } : {
          titel: "Zwei-Faktor von " + rHandle + " zurücksetzen?",
          ja: "Zurücksetzen",
          satz: "Alle Geräte werden abgemeldet; danach richtet " + rHandle + " sie neu ein."
        };
        if (rNeu && rSchon) {
          rFrage.satz += " Der wartende Antrag derselben Art wird dabei ersetzt.";
        }
        rFrage.nein = "Abbrechen";
        rFrage.gefahr = true;
        return UI.frageDann(rFrage, function() {
          var rKnopf = el.isConnected ? el : window.CSS && CSS.escape ? document.querySelector('[data-action="' + rAktion + '"][data-id="' + CSS.escape(rId) + '"]') : null;
          var rMsg = document.getElementById("admin-rett-msg");
          if (rKnopf) {
            rKnopf.disabled = true;
          }
          Api.call(rCode ? "admin_code_neu" : "admin_zweifaktor_zuruecksetzen", {
            user_id: rId,
            bestaetigt: true
          }).then(function(j) {
            if (rKnopf) {
              rKnopf.disabled = false;
            }
            var rH2 = document.getElementById("admin-erkannt");
            if (rH2) {
              rH2.checked = false;
            }
            var rAb = j && typeof j.wirksam_ab === "string" && !isNaN(Date.parse(j.wirksam_ab)) ? j.wirksam_ab : "";
            if (rCode) {
              UI.openSheet('<div class="sheet-title">Neuer Zugangscode für ' + esc(rHandle) + '</div><p class="sub">Einmal angezeigt. Gib ihn persönlich weiter, nicht über COMMONS.</p><div class="code-box ah-code-gross" id="ah-code-neu" style="user-select:all" data-adm-geheim="1" data-schutz="Der Code wird nicht noch einmal angezeigt.">' + esc(j.code || "") + "</div>" + (rAb ? '<p class="sub ah-gilt-ab" id="ah-gilt-ab"><b>Gilt ab ' + esc(ahZeit(rAb)) + ".</b> Bis dahin gilt der alte Code. Widerspricht " + esc(rHandle) + " vorher, gilt dieser nie.</p>" : "") + '<div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Weitergegeben, schließen</button></div>');
              geheimWache();
            } else if (rMsg) {
              rettMeldung(rMsg, rAb ? "Beantragt. Wirkt ab " + ahZeit(rAb) + ", wenn " + rHandle + " nicht widerspricht. Danach meldet " + rHandle + " sich mit dem Zugangscode an und richtet den Faktor neu ein." : "Zurückgesetzt. " + rHandle + " meldet sich mit dem Zugangscode an und richtet den Faktor neu ein.", "ok");
            }
            if (rAb) {
              ahAdminNeuLaden();
            }
          }).catch(function(e) {
            if (rKnopf) {
              rKnopf.disabled = false;
            }
            if (rMsg && rMsg.isConnected) {
              rettMeldung(rMsg, e.message, "fehler");
            } else {
              UI.toast(e.message);
            }
          });
        });
      }

     case "admin-hilfe-abbrechen":
      {
        var hId = String(el.getAttribute("data-id") || "");
        var hHandle = el.getAttribute("data-handle") || "";
        if (!AH_ID.test(hId)) {
          return true;
        }
        return UI.frageDann({
          titel: "Antrag" + (hHandle ? " für " + hHandle : "") + " abbrechen?",
          satz: "Dann wirkt er nicht, und ein neuer Code daraus gilt nie.",
          ja: "Antrag abbrechen",
          nein: "Antrag behalten",
          gefahr: true
        }, function() {
          var hKnopf = el.isConnected ? el : window.CSS && CSS.escape ? document.querySelector('[data-action="admin-hilfe-abbrechen"][data-id="' + CSS.escape(hId) + '"]') : null;
          if (hKnopf) {
            hKnopf.disabled = true;
          }
          Api.call("admin_hilfe_abbrechen", {
            id: hId
          }).then(function() {
            UI.toast("Der Antrag ist abgebrochen.");
            ahAdminNeuLaden();
          }).catch(function(e) {
            if (hKnopf) {
              hKnopf.disabled = false;
            }
            UI.toast(e && e.message ? e.message : "Das ging nicht.");
          });
        });
      }

     case "admin-loeschen":
      Api.call("admin_konto_vorschau", {
        user_id: el.getAttribute("data-id")
      }).then(loeschenBlattZeigen).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "admin-loeschen-schritt2":
      {
        var s2id = el.getAttribute("data-id");
        var s2handle = el.getAttribute("data-handle");
        var s2wallet = el.getAttribute("data-wallet") === "1";
        var s2name = el.getAttribute("data-name");
        var reihe = document.getElementById("loesch-knoepfe");
        if (!reihe) {
          return true;
        }
        var s2neu = designNeu();
        reihe.innerHTML = (s2wallet ? '<p class="sub' + (s2neu ? ' n-adm-warnung" role="alert">' : '" style="width:100%;margin:0 0 8px;color:var(--amber)">') + "<b>Achtung, hier liegt eine Wallet.</b> Mit dem Konto verschwindet ihr Tresor. Weder du noch COMMONS können danach an das Guthaben.</p>" : "") + '<p class="sub"' + (s2neu ? "" : ' style="width:100%;margin:0 0 8px"') + ">" + esc(s2name) + " (" + esc(s2handle) + ') wirklich endgültig löschen?</p><button type="button" class="btn-ghost" data-action="close-sheet">Nein, abbrechen</button><button type="button" class="btn-ghost danger" data-action="admin-loeschen-los" data-id="' + esc(s2id) + '" data-handle="' + esc(s2handle) + '" data-wallet="' + (s2wallet ? "1" : "0") + '">' + (s2wallet ? "Ja, Konto und Wallet löschen" : "Ja, endgültig löschen") + "</button>";
        return true;
      }

     case "admin-loeschen-los":
      {
        var lid = el.getAttribute("data-id");
        var lhandle = el.getAttribute("data-handle");
        var feld2 = document.getElementById("loesch-bestaetigung");
        var getippt = feld2 ? (feld2.value || "").trim() : "";
        if (getippt.toLowerCase() !== String(lhandle).toLowerCase()) {
          var hinw = document.getElementById("loesch-hinweis");
          if (hinw) {
            hinw.textContent = "Der Name stimmt nicht mehr. Tipp genau: " + lhandle;
          }
          return true;
        }
        var lText = el.textContent;
        var lLos = function() {
          el.disabled = true;
          el.textContent = "Wird gelöscht ...";
          Api.call("admin_konto_loeschen", {
            user_id: lid,
            bestaetigung: getippt
          }).then(function(j) {
            var g = j.geloescht || {};
            UI.openSheet('<div class="sheet-title">' + esc(g.name || "") + ' ist gelöscht</div><p class="sub">Weg sind:</p><div class="pk-zeile"><span class="pk-label">Post</span><span>' + (g.post || 0) + '</span></div><div class="pk-zeile"><span class="pk-label">Nachrichten</span><span>' + (g.nachrichten || 0) + '</span></div><div class="pk-zeile"><span class="pk-label">Termine</span><span>' + (g.termine || 0) + '</span></div><div class="pk-zeile"><span class="pk-label">Sticker</span><span>' + (g.sticker || 0) + '</span></div><div class="pk-zeile"><span class="pk-label">Geräte</span><span>' + (g.geraete || 0) + '</span></div><div class="pk-zeile"><span class="pk-label">Wallet</span><span>' + (g.wallet ? "ja" : "keine") + '</span></div><div class="pk-zeile"><span class="pk-label">Schlüssel</span><span>' + (g.schluessel || 0) + '</span></div><div class="btn-row" style="margin-top:12px"><button type="button" class="btn" data-action="close-sheet">Schließen</button></div>');
            adminAuswahlLeeren();
            adminDaten = null;
            loadAdmin();
          }).catch(function(e) {
            el.disabled = false;
            el.textContent = lText || "Endgültig löschen";
            var h2 = document.getElementById("loesch-hinweis");
            if (h2) {
              h2.textContent = e.message;
            }
          });
        };
        if (el.getAttribute("data-wallet") === "1") {
          return UI.frageDann({
            titel: "Konto mit Wallet endgültig löschen?",
            satz: "Letzte Frage. Nach dem Löschen ist der Tresor weg, und niemand kommt mehr an das Guthaben, auch du nicht.",
            ja: "Endgültig löschen",
            nein: "Abbrechen",
            gefahr: true
          }, lLos);
        }
        lLos();
        return true;
      }

     case "admin-prog-schluessel":
      {
        var pgid = el.getAttribute("data-id");
        return UI.frageDann({
          titel: "Eigenen Schlüssel für dieses Programm anlegen?",
          satz: "Das Geheimnis siehst du nur einmal, direkt danach.",
          ja: "Schlüssel anlegen",
          nein: "Abbrechen",
          gefahr: false
        }, function() {
          var pgKnopf = el.isConnected ? el : window.CSS && CSS.escape ? document.querySelector('[data-action="admin-prog-schluessel"][data-id="' + CSS.escape(pgid) + '"]') : null;
          if (pgKnopf) {
            pgKnopf.disabled = true;
          }
          Api.call("admin_programm_schluessel", {
            program: pgid
          }).then(function(j) {
            UI.openSheet('<div class="sheet-title">Schlüssel für ' + esc(pgid) + '</div><p class="sub">Das Geheimnis siehst du <b>nur jetzt</b>. Es gehört auf den Server des Programms, niemals in den Browser und niemals in ein öffentliches Repository.</p><div class="pk-zeile"><span class="pk-label">Kennung</span><span class="mono">' + esc(j.client_id) + '</span></div><div class="pk-zeile"><span class="pk-label">Geheimnis</span><span class="mono geheim" data-adm-geheim="1" data-schutz="Das Geheimnis wird nicht noch einmal angezeigt.">' + esc(j.client_secret) + '</span></div><div class="btn-row" style="margin-top:12px">' + knopfReihe('<button type="button" class="btn" data-action="copy-any" data-copy="' + esc(j.client_secret) + '">Geheimnis kopieren</button>', '<button type="button" class="btn-ghost" data-action="close-sheet">Gespeichert</button>') + "</div>");
            geheimWache();
            adminDaten = null;
            loadAdmin();
          }).catch(function(e) {
            if (pgKnopf) {
              pgKnopf.disabled = false;
            }
            UI.toast(e.message);
          });
        });
      }

     case "chat-profil":
      if (chatPartner) {
        profilBlattZeigen(chatPartner);
      }
      return true;

     case "gem-teil":
      {
        var welcher = el.getAttribute("data-teil");
        gemTeil = [ "links", "sprache", "fotos" ].indexOf(welcher) >= 0 ? welcher : "fotos";
        if (gemStand) {
          gemBlattZeichnen();
        }
        return true;
      }

     case "admin-program-save":
      var progInput = document.getElementById("progurl-" + el.getAttribute("data-id"));
      Api.call("admin_program_set", {
        id: el.getAttribute("data-id"),
        url: progInput ? progInput.value.trim() : ""
      }).then(function() {
        UI.toast("Programm-Adresse gespeichert.");
        adminDaten = null;
        loadAdmin();
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "profil-logout":
      if (Api.sitzung && Api.sitzung.haupt === true && el.getAttribute("data-bestaetigt") !== "1") {
        var nachL = wegeNachAbmelden();
        UI.openSheet('<div class="sheet-title">Das ist dein Hauptgerät</div><p class="sub" style="margin-bottom:10px">Nach dem Abmelden kommt eine Freigabe-Anfrage nirgends mehr an. ' + esc(nachL.satz) + (walletHier() ? " Deine Wallet auf diesem Gerät bleibt." : "") + "</p>" + (nachL.keiner ? '<div class="notice warn" role="status" style="margin-bottom:10px"><b>Du hast keinen Passkey und keine Reservecodes.</b> Nach dem Abmelden kannst du deine Wallet an keinem anderen Gerät mit dem Passwort freischalten. Richte zuerst Reservecodes ein (Profil, Zwei-Faktor) und heb sie gut auf.</div>' : "") + '<p class="sub" style="margin-bottom:10px">' + esc(WOERTER_GEHEN_IMMER) + '</p><p class="sub" style="margin-bottom:10px">Willst du nur kurz wechseln, bleib hier angemeldet: ein Hauptgerät meldet sich nicht von selbst ab.</p><div class="btn-row">' + (nachL.keiner ? knopfReihe('<button type="button" class="btn" data-action="zf-hin">Erst Reservecodes einrichten</button>', '<button type="button" class="btn-ghost" data-action="profil-logout" data-bestaetigt="1">Trotzdem abmelden</button>') : '<button type="button" class="btn-ghost" data-action="profil-logout" data-bestaetigt="1">Trotzdem abmelden</button><button type="button" class="btn" data-action="close-sheet">Abbrechen</button>') + "</div>");
        return true;
      }
      if (window.Wallet && Wallet.sperren) {
        Wallet.sperren();
      }
      Api.logout().then(function() {
        if (typeof Live !== "undefined") {
          Live.leeren();
        }
        chatPartner = null;
        postCache = {
          inbox: null,
          sent: null,
          drafts: null,
          stern: null
        };
        location.replace(location.pathname + "#/start");
        location.reload();
      });
      return true;

     case "push-enable":
      UI.toast("Aktiviere ...");
      Api.enablePush().then(function() {
        UI.toast("Push ist aktiv.");
        renderProfilIfOpen();
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;

     case "push-disable":
      Api.disablePush().then(function() {
        UI.toast("Push ist aus.");
        renderProfilIfOpen();
      }).catch(function(e) {
        UI.toast(e && e.message ? e.message : "Ausschalten ging gerade nicht.");
      });
      return true;

     case "push-test":
      Api.call("push_test").then(function() {
        UI.toast("Test-Push unterwegs.");
      }).catch(function(e) {
        UI.toast(e.message);
      });
      return true;
    }
    return false;
  }
  document.addEventListener("touchstart", function(ev) {
    var a = document.activeElement;
    if (!a || !(a.tagName === "TEXTAREA" || a.tagName === "INPUT" && /^(text|search|email|number|password|tel|url)$/i.test(a.type || "text") || a.isContentEditable)) {
      return;
    }
    var t = ev.target;
    if (!t || !t.closest) {
      return;
    }
    if (t === a || t.closest('input, textarea, select, [contenteditable="true"], .eingabe-reihe, .sheet-card label, .pw-auge')) {
      return;
    }
    if (t.closest(".sheet-card button, .sheet-card [data-wl], .sheet-card [data-action]:not(.sheet-backdrop), #fb-karte button, .wl-frei button")) {
      return;
    }
    a.blur();
  }, {
    passive: true
  });
  function renderProfilIfOpen() {
    if (location.hash.indexOf("profil") >= 0 && window.App && App.renderProfil) {
      App.renderProfil();
    }
  }
  return {
    renderOnboarding: renderOnboarding,
    renderPost: renderPost,
    renderChat: renderChat,
    renderProfil: renderProfil,
    profilHin: profilHin,
    renderAdminPage: renderAdminPage,
    action: action,
    initCallEvents: initCallEvents,
    checkActiveCall: checkActiveCall,
    resetThread: function() {
      chatPartner = null;
      antwortAuf = null;
      wartendeAndere = [];
      paintLetzteId = "";
    },
    fotoVerkleinern: fotoVerkleinern,
    get inThread() {
      return !!chatPartner;
    }
  };
}();
