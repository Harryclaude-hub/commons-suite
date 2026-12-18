"use strict";

var Wallet = window.Wallet || function() {
  var WALLET_DATEIEN = [ [ "js/wallet.js", "sha384-L/3nRrBXocYKBCDcxTaHThSSY2yqLCWcrXS5+z+/Z7OUwPe2F7BLUHQs2NlN4vqV" ] ];
  var laeuft = null;
  var platz;
  function eine(datei) {
    return new Promise(function(fertig, fehler) {
      var s = document.createElement("script");
      s.src = datei[0];
      s.integrity = datei[1];
      s.onload = fertig;
      s.onerror = function() {
        fehler(new Error("Die Wallet ließ sich gerade nicht laden. Prüf die Verbindung und versuch es noch einmal."));
      };
      document.head.appendChild(s);
    });
  }
  function holen() {
    if (laeuft) {
      return laeuft;
    }
    laeuft = WALLET_DATEIEN.reduce(function(kette, d) {
      return kette.then(function() {
        return eine(d);
      });
    }, Promise.resolve()).then(function() {
      if (!window.Wallet || window.Wallet === platz || typeof window.Wallet.render !== "function") {
        throw new Error("Die Wallet ließ sich gerade nicht laden.");
      }
      return window.Wallet;
    });
    laeuft.catch(function() {
      laeuft = null;
    });
    return laeuft;
  }
  function aufWalletSeite() {
    return /^#\/wallet(?:[/?]|$)/.test(location.hash || "");
  }
  platz = {
    platzhalter: true,
    laden: holen,
    hatLokaleWallet: function() {
      try {
        var w = JSON.parse(localStorage.getItem("commons.wallet.v1") || "null");
        return !!(w && w.v === 1 && w.tresor && w.adressen && w.adressen.btc && w.adressen.evm);
      } catch (e) {
        return false;
      }
    },
    render: function() {
      var v = document.getElementById("view");
      if (v && !v.querySelector(".wallet-laedt")) {
        v.innerHTML = '<div class="card wallet-laedt" role="status"><p class="sub">Die Wallet wird geöffnet …</p></div>';
      }
      holen().then(function(W) {
        if (aufWalletSeite()) {
          W.render();
        }
      }, function(e) {
        if (!aufWalletSeite() || !v) {
          return;
        }
        v.innerHTML = '<div class="card" role="alert"><h3>Die Wallet ist gerade nicht da</h3><p class="sub neg">' + String(e.message).replace(/[<>&"]/g, "") + "</p></div>";
      });
    },
    sperren: function() {},
    vergessen: function() {},
    qrSvg: function(text) {
      return holen().then(function(W) {
        return W.qrSvg(text);
      });
    },
    sendenAn: function(p, o) {
      holen().then(function(W) {
        W.sendenAn(p, o);
      }, function(e) {
        if (window.UI && UI.toast) {
          UI.toast(e.message);
        }
      });
    }
  };
  return platz;
}();

var App = function() {
  if (window.COMMONS_GERAHMT) {
    return {
      renderProfil: function() {},
      render: function() {}
    };
  }
  var view = document.getElementById("view");
  var sheetRoot = document.getElementById("sheet-root");
  var installBtn = document.getElementById("btn-install");
  var esc = UI.esc;
  var now = new Date;
  var cur = {
    y: now.getFullYear(),
    m: now.getMonth()
  };
  var projFilter = function() {
    var p = UI.gemerkt("programm", null);
    return typeof p === "string" ? p : null;
  }();
  (function() {
    var c = UI.gemerkt("monat", null, 12 * 36e5);
    if (c && isFinite(c.y) && isFinite(c.m) && c.m >= 0 && c.m <= 11 && c.y > 2e3 && c.y < 2100) {
      cur.y = c.y;
      cur.m = c.m;
    }
  })();
  var deferredPrompt = null;
  var postHeaderBtn = document.getElementById("btn-post-header");
  var adminHeaderBtn = document.getElementById("btn-admin-header");
  var projekteHeaderBtn = document.getElementById("btn-projekte-header");
  UI.initSheet(sheetRoot);
  function isGuest() {
    try {
      return sessionStorage.getItem("commons.guest") === "1";
    } catch (e) {
      return false;
    }
  }
  function setGuest() {
    try {
      sessionStorage.setItem("commons.guest", "1");
    } catch (e) {}
  }
  var zugang = null;
  var zugangRows = [];
  var zugangGesamt = 0;
  var zugangFuer = null;
  var zugangLaeuft = null;
  var zugangFehler = null;
  var zugangWecker = null;
  var zugangVersuche = 0;
  var pushStand = null;
  var pushGefragt = false;
  function darfZahlenSehen() {
    return Api.enabled() ? Api.loggedIn() : true;
  }
  function zugangIds() {
    if (!darfZahlenSehen()) {
      return [];
    }
    if (!Api.loggedIn()) {
      return Store.PROGRAM_IDS;
    }
    return zugang;
  }
  window.addEventListener("commons-pause", function() {
    zugangLaden(true, true);
  });
  function zugangLaden(neuZeichnen, erzwingen) {
    if (!Api.loggedIn() || !Api.profile) {
      zugang = null;
      zugangRows = [];
      zugangFuer = null;
      return Promise.resolve(null);
    }
    if (zugangFuer !== Api.profile.id) {
      zugang = null;
      zugangRows = [];
      zugangFuer = Api.profile.id;
      zugangLaeuft = null;
    }
    if (zugangLaeuft) {
      return zugangLaeuft;
    }
    if (zugang && !erzwingen) {
      return Promise.resolve(zugang);
    }
    var vorher = zugang;
    var fuer = Api.profile.id;
    zugangLaeuft = Api.call("programs_list").then(function(j) {
      zugangLaeuft = null;
      if (!Api.profile || Api.profile.id !== fuer) {
        return null;
      }
      zugangRows = (j.programs || []).filter(function(p) {
        return p && !Store.entfernt(p.id) && !Store.pausiert(p.id);
      });
      zugangGesamt = j.programme_gesamt || 0;
      zugang = zugangRows.map(function(p) {
        return p.id;
      });
      zugangFehler = null;
      zugangVersuche = 0;
      Store.setProgramme(zugangRows);
      if (neuZeichnen) {
        render();
      } else if (route() === "zentrale") {
        zentraleBald();
      }
      return zugang;
    }).catch(function(e) {
      zugangLaeuft = null;
      if (erzwingen && vorher && zugang === vorher) {
        if (window.UI && UI.toast) {
          UI.toast("Die Programmliste kam nicht neu an (" + (e && e.message || "nicht erreichbar") + "). Die bisherige gilt weiter.");
        }
        return zugang;
      }
      zugangFehler = e && e.message ? e.message : "Die Programmliste kam nicht an.";
      zugangVersuche++;
      zugangWeckerStellen(neuZeichnen);
      if (neuZeichnen) {
        render();
      }
      return null;
    });
    return zugangLaeuft;
  }
  function pushStandPruefen() {
    if (!Api.loggedIn() || !Api.pushStatus) {
      return;
    }
    Api.pushStatus().then(function(st) {
      if (st === pushStand) {
        return;
      }
      pushStand = st;
      if (route() === "start") {
        startBaldZeichnen();
      }
    }).catch(function() {});
  }
  function pushHinweis() {
    if (!Api.loggedIn() || !Api.profile || !Api.profile.verified) {
      return "";
    }
    if (pushStand === "on" || pushStand === "unsupported" || pushStand === null) {
      return "";
    }
    if (pushStand === "denied") {
      var alsApp = false;
      try {
        alsApp = !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || !!(Api.huelle && Api.huelle.da);
      } catch (e) {
        alsApp = false;
      }
      return '<div class="notice warn"><b>Benachrichtigungen sind blockiert.</b> ' + (alsApp ? "Sie wurden für COMMONS einmal verboten, und nur du kannst das zurücknehmen: in den Einstellungen deines Geräts bei COMMONS die Mitteilungen wieder erlauben. " : "Du hast sie diesem Browser einmal verboten, und nur du kannst das zurücknehmen: auf das Schloss links in der Adresszeile tippen und Benachrichtigungen wieder erlauben. ") + "Ohne sie merkst du einen Anruf nur, wenn COMMONS gerade offen ist.</div>";
    }
    return '<div class="notice warn"><b>Benachrichtigungen sind aus.</b> Ohne sie merkst du einen Anruf oder eine Nachricht nur, solange COMMONS offen ist. Mit ihnen klingelt dein Handy, und am PC kommt ein Fenster, auch wenn COMMONS zu ist.<div class="btn-row" style="margin-top:10px"><button type="button" class="btn" data-action="push-an">Benachrichtigungen einschalten</button></div></div>';
  }
  function pushEinschalten() {
    if (!Api.enablePush) {
      return;
    }
    UI.toast("Dein Browser fragt gleich nach der Erlaubnis.");
    Api.enablePush().then(function() {
      pushStand = "on";
      UI.toast("Benachrichtigungen sind an. Anrufe und Nachrichten erreichen dich jetzt auch bei geschlossener App.");
      render();
    }).catch(function(e) {
      pushStandPruefen();
      UI.toast(e && e.message ? e.message : "Benachrichtigungen wurden nicht erlaubt.");
      render();
    });
  }
  function zugangWeckerStellen(neuZeichnen) {
    if (zugangWecker) {
      return;
    }
    var abstaende = [ 3e3, 6e3, 12e3, 24e3 ];
    var warten = abstaende[Math.min(zugangVersuche - 1, abstaende.length - 1)] || 3e4;
    zugangWecker = setTimeout(function() {
      zugangWecker = null;
      if (!Api.loggedIn()) {
        return;
      }
      if (navigator.onLine === false) {
        zugangWeckerStellen(neuZeichnen);
        return;
      }
      zugangLaden(neuZeichnen !== false);
    }, warten);
  }
  function zugangNochmal() {
    if (zugangWecker) {
      clearTimeout(zugangWecker);
      zugangWecker = null;
    }
    zugangVersuche = 0;
    zugangFehler = null;
    zugangLaeuft = null;
    render();
    zugangLaden(true);
  }
  var liveLaeuft = {};
  var liveGeladen = {};
  function monatsRand(y, m) {
    var p2 = function(n) {
      return String(n).padStart(2, "0");
    };
    return {
      von: y + "-" + p2(m + 1) + "-01",
      bis: y + "-" + p2(m + 1) + "-" + p2(new Date(y, m + 1, 0).getDate())
    };
  }
  function liveVergessen() {
    Termine.leeren();
    liveGeladen = {};
    liveLaeuft = {};
    Store.liveLeeren();
    if (typeof Live !== "undefined") {
      Live.leeren();
    }
  }
  var zeitraum = function() {
    var z = UI.gemerkt("zeitraum", null);
    var tag = /^\d{4}-\d{2}-\d{2}$/;
    if (z && typeof z.art === "string" && /^(monat|eigen|\d{1,4})$/.test(z.art)) {
      return {
        art: z.art,
        von: tag.test(z.von || "") ? z.von : null,
        bis: tag.test(z.bis || "") ? z.bis : null
      };
    }
    return {
      art: "monat",
      von: null,
      bis: null
    };
  }();
  function tagText(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function zeitraumGrenzen() {
    var heute = new Date;
    if (zeitraum.art === "monat") {
      return Live.monat(cur.y, cur.m);
    }
    if (zeitraum.art === "eigen" && zeitraum.von && zeitraum.bis) {
      return {
        von: zeitraum.von,
        bis: zeitraum.bis
      };
    }
    var tage = parseInt(zeitraum.art, 10);
    if (!tage || tage < 1) {
      return Live.monat(cur.y, cur.m);
    }
    var start = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - (tage - 1));
    return {
      von: tagText(start),
      bis: tagText(heute)
    };
  }
  function uhrVon(ms) {
    if (!ms) {
      return null;
    }
    var d = new Date(ms);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function standText(prog) {
    var u = uhrVon(window.Live && Live.zuletzt ? Live.zuletzt(prog) : 0);
    return u ? "Abgefragt um " + u + ' · neu holen mit "Neu einlesen"' : "Wird abgefragt …";
  }
  function standZeile(prog) {
    return '<p class="sub daten-stand" data-abgefragt="' + esc(prog) + '">' + esc(standText(prog)) + "</p>";
  }
  function geldHinweis(prog, kz) {
    var k = kz && kz.kennzahlen;
    if (!k || typeof k.geld_stimmt !== "string") {
      return "";
    }
    var satz = k.geld_stimmt.trim();
    if (!satz || satz === "aktuell" || satz === "noch keine Buchungen") {
      return "";
    }
    var stand = typeof k.geld_stand === "string" && k.geld_stand.trim() ? " (Stand " + k.geld_stand.trim() + ")" : "";
    return '<p class="sub ts-zeile geld-hinweis">Zahlen noch unvollständig' + hinweisPunkt(satz.slice(0, 160) + stand + ".") + ' <button type="button" class="btn-ghost btn-small" data-action="prog-open" data-prog="' + esc(prog) + '">' + esc(Store.prog(prog).name) + " öffnen</button></p>";
  }
  function hinweisPunkt(text) {
    return window.Info && Info.ende ? " " + Info.ende(text).replace('class="info-punkt', 'data-solo="1" class="info-punkt') : " (" + esc(text) + ")";
  }
  function standZeilenNachziehen() {
    var els = document.querySelectorAll("[data-abgefragt]");
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = standText(els[i].getAttribute("data-abgefragt"));
    }
  }
  function zeitraumName() {
    if (zeitraum.art === "monat") {
      return monatsName();
    }
    if (zeitraum.art === "eigen" && zeitraum.von && zeitraum.bis) {
      return tagLesbarKurz(zeitraum.von) + " bis " + tagLesbarKurz(zeitraum.bis);
    }
    var z = ZEITRAEUME.filter(function(x) {
      return x.art === zeitraum.art;
    })[0];
    if (z && z.art === "365") {
      return "das letzte Jahr";
    }
    return z ? "die letzten " + z.name : monatsName();
  }
  var ZEITRAEUME = [ {
    art: "7",
    name: "7 Tage"
  }, {
    art: "30",
    name: "30 Tage"
  }, {
    art: "monat",
    name: "Monat"
  }, {
    art: "90",
    name: "3 Monate"
  }, {
    art: "365",
    name: "Jahr"
  } ];
  function zeitraumLeiste() {
    var r = zeitraumGrenzen();
    return '<div class="zeit-leiste"><div class="modus-leiste zeit-knoepfe mit-info">' + ZEITRAEUME.map(function(z) {
      return '<button type="button" class="modus-knopf' + (zeitraum.art === z.art ? " active" : "") + '" data-action="zeit-art" data-wert="' + z.art + '">' + esc(z.name) + "</button>";
    }).join("") + '<button type="button" class="modus-knopf' + (zeitraum.art === "eigen" ? " active" : "") + '" data-action="zeit-art" data-wert="eigen">Eigener</button>' + infoReihe("stat:zeitraum") + "</div>" + (zeitraum.art === "monat" ? monthPill() : "") + (zeitraum.art === "eigen" ? '<div class="zeit-eigen"><label class="filter-feld"><span>von</span><input type="date" id="zeit-von" value="' + esc(r.von) + '" data-action="zeit-eigen"></label><label class="filter-feld"><span>bis</span><input type="date" id="zeit-bis" value="' + esc(r.bis) + '" data-action="zeit-eigen"></label></div>' : '<div class="zeit-text">' + esc(zeitraumText(r)) + "</div>") + "</div>";
  }
  function zeitraumText(r) {
    function kurz(t) {
      var d = new Date(t + "T00:00:00");
      return isNaN(d.getTime()) ? t : String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + ".";
    }
    return kurz(r.von) + " bis " + kurz(r.bis);
  }
  function monthPill() {
    return '<div class="month-pill"><button type="button" data-action="prev-month" aria-label="Voriger Monat">&#8249;</button><span>' + UI.MONTHS[cur.m] + " " + cur.y + '</span><button type="button" data-action="next-month" aria-label="Nächster Monat">&#8250;</button></div>';
  }
  var KREISEL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4.5h-4.5"/></svg>';
  var frischtSeit = 0;
  var frischWecker = null;
  function frischtGerade() {
    return frischtSeit > 0;
  }
  function neuEinlesenKnopf() {
    if (!Api.loggedIn() || !darfZahlenSehen()) {
      return "";
    }
    var an = frischtGerade();
    return '<button type="button" class="neu-knopf' + (an ? " dreht" : "") + '"' + (an ? " disabled" : "") + ' data-action="neu-einlesen" title="Die Zahlen bei den Programmen neu holen" aria-label="Neu einlesen">' + KREISEL + '<span class="neu-knopf-text">' + (an ? "Wird geholt …" : "Neu einlesen") + "</span></button>";
  }
  var PDF_ZEICHEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10"/><path d="m8 10 4 4 4-4"/><path d="M5 19h14"/></svg>';
  function pdfKnopf(prog) {
    if (!window.Kategorie || !window.PdfBericht || !Api.loggedIn() || !darfZahlenSehen()) {
      return "";
    }
    if (Api.huelle && (Api.huelle.art === "android" || Api.huelle.art === "iphone")) {
      return "";
    }
    return '<button type="button" class="neu-knopf pdf-kopf" data-st="pdf" data-prog="' + esc(prog) + '" title="Als PDF herunterladen" aria-label="Als PDF herunterladen">' + PDF_ZEICHEN + '<span class="neu-knopf-text">PDF</span></button>';
  }
  function neuEinlesen() {
    if (frischtGerade() || !window.Live) {
      return;
    }
    Live.frisch(true);
    frischtSeit = Date.now();
    zugangLaden(true, true);
    einstellungenHolen(true);
    (zugangIds() || []).forEach(function(id) {
      if (Live.katalogAuffrischen) {
        Live.katalogAuffrischen(id, function() {
          render();
        });
      }
    });
    render();
    frischPruefen();
  }
  function frischPruefen() {
    if (frischWecker) {
      clearTimeout(frischWecker);
    }
    frischWecker = setTimeout(function() {
      frischWecker = null;
      if (!frischtGerade()) {
        return;
      }
      var offen = Live.laeuftAnzahl ? Live.laeuftAnzahl() : 0;
      if (offen > 0 && Date.now() - frischtSeit < 25e3) {
        frischPruefen();
        return;
      }
      frischtSeit = 0;
      render();
    }, 400);
  }
  function bigTotalRoh(v, art, klasse) {
    var cls = (v >= 0 ? "pos" : "neg") + (klasse ? " " + klasse : "");
    var text = art && art !== "geld" ? wertZeigen(art, v) : UI.eurS.format(v);
    return '<div class="big-total ' + cls + '">' + esc(text) + '</div><div class="glow-bar' + (v >= 0 ? "" : " neg") + '"></div>';
  }
  function bigTotal(v, art) {
    var cls = v >= 0 ? "pos" : "neg";
    var text = art && art !== "geld" ? wertZeigen(art, v) : UI.eurS.format(v);
    return '<div class="big-total ' + cls + '">' + esc(text) + '</div><div class="glow-bar' + (v >= 0 ? "" : " neg") + '"></div>';
  }
  function gastSperre() {
    if (darfZahlenSehen()) {
      return "";
    }
    return '<div class="notice">Kalender und Statistik zeigen die Zahlen deiner Programme. Dafür brauchst du ein Konto, und der Admin muss dir das jeweilige Programm freischalten.</div>';
  }
  function entryRow(e) {
    var p = Store.prog(e.program);
    var right;
    if (e.status === "open") {
      right = '<span class="tag tag-open">offen</span>';
    } else if (e.status === "termin") {
      right = '<span class="tag" style="color:var(--teal);border-color:rgba(45,212,191,0.5)">Termin</span>';
    } else if (e.status === "info") {
      right = '<span class="tag">Eintrag</span>';
    } else {
      right = '<span class="' + (e.profit >= 0 ? "pos" : "neg") + '">' + esc(UI.eurS.format(e.profit)) + "</span>";
    }
    var subParts = [ p ? p.name : e.program ];
    if (e.stake) {
      subParts.push("Betrag " + UI.eurP.format(e.stake));
    }
    return '<div class="row"><div><div class="row-title">' + esc(e.label) + '</div><div class="row-sub">' + esc(subParts.join(" · ")) + '</div></div><div class="row-right">' + right + "</div></div>";
  }
  function projRail() {
    function item(value, label, iconHtml) {
      var active = (projFilter || "") === (value || "");
      return '<button type="button" class="proj-item' + (active ? " active" : "") + '" data-action="proj-pick" data-value="' + esc(value || "") + '">' + iconHtml + '<span class="proj-label">' + esc(label) + "</span></button>";
    }
    if (!darfZahlenSehen()) {
      return "";
    }
    var ids = sortiert(zugangIds() || []);
    return '<aside class="proj-rail">' + ids.map(function(id) {
      return item(id, Store.prog(id).name, UI.progLogo(id, "proj-ic"));
    }).join("") + "</aside>";
  }
  var chatWidgetLaeuft = false;
  var chatListeStand = {
    um: 0,
    unread: -1,
    chats: null
  };
  function chatWidgetHtml() {
    var c = chatListeStand.chats;
    var fuss = '<div class="btn-row"><button type="button" class="btn-ghost" data-action="goto" data-route="chat">Chat öffnen</button></div>';
    if (c === null) {
      return '<div class="card" id="chat-widget"><h3>Chat</h3><p class="sub"><span class="laedt">…</span></p></div>';
    }
    if (c === "fehler") {
      return '<div class="card" id="chat-widget"><h3>Chat</h3><p class="sub">Die Chats sind gerade nicht erreichbar.</p>' + fuss + "</div>";
    }
    if (!c.length) {
      return '<div class="card" id="chat-widget"><h3>Chat</h3><p class="sub">Noch keine Nachrichten. Du erreichst jedes COMMONS-Konto über seine Adresse.</p>' + fuss + "</div>";
    }
    return '<div class="card" id="chat-widget"><h3>Chat</h3><div class="a-liste">' + c.map(function(x) {
      var txt = x.last && x.last.body ? String(x.last.body) : "";
      return '<button type="button" class="a-zeile" data-action="goto" data-route="chat">' + UI.avatar(x.user.name, null, x.user) + '<span class="a-zeile-mitte"><span class="a-zeile-name">' + esc(x.user.name) + '</span><span class="a-zeile-sub">' + esc(txt.slice(0, 40)) + "</span></span>" + (x.unread ? '<span class="pill pill-gut">' + x.unread + "</span>" : "") + "</button>";
    }).join("") + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="goto" data-route="chat">Alle Chats</button></div></div>';
  }
  function chatListeHolen() {
    if (!Api.loggedIn() || chatWidgetLaeuft) {
      return;
    }
    var jetzt = Number((Api.counts || {}).chat) || 0;
    if (chatListeStand.chats !== null && Date.now() - chatListeStand.um < 45e3 && chatListeStand.unread === jetzt) {
      return;
    }
    chatWidgetLaeuft = true;
    var fuer = Api.profile && Api.profile.id;
    function nochDasselbe() {
      return Api.loggedIn() && Api.profile && Api.profile.id === fuer;
    }
    Api.call("chat_list").then(function(j) {
      chatWidgetLaeuft = false;
      if (!nochDasselbe()) {
        return;
      }
      chatListeStand = {
        um: Date.now(),
        unread: Number((Api.counts || {}).chat) || 0,
        chats: (j.chats || []).slice(0, 3)
      };
      try {
        if (UI.kontakteMerken) {
          UI.kontakteMerken("chat", (j.chats || []).map(function(c) {
            return c && c.user;
          }));
        }
      } catch (e) {}
      startBaldZeichnen();
    }).catch(function() {
      chatWidgetLaeuft = false;
      if (!nochDasselbe()) {
        return;
      }
      chatListeStand = {
        um: Date.now(),
        unread: jetzt,
        chats: "fehler"
      };
      startBaldZeichnen();
    });
  }
  function koppelKnopf(id) {
    var k = Live.kopplung(id);
    if (k && k.stand === "da") {
      return "";
    }
    if (k && k.stand === "laeuft") {
      return '<button type="button" class="mini-btn" disabled>Prüfe …</button> ';
    }
    if (k && k.stand === "nein") {
      return '<button type="button" class="mini-btn koppel-nein" data-action="prog-code" data-prog="' + esc(id) + '" title="' + esc(koppelGrund(k.datenFehler)) + '">Koppeln</button> ';
    }
    return '<button type="button" class="mini-btn koppel" data-action="prog-koppeln" data-prog="' + esc(id) + '" title="Prüfen, ob dieses Programm deine Zahlen liefern kann">Koppeln</button> ';
  }
  function koppelKlasse(id) {
    var k = Live.kopplung(id);
    if (!k) {
      return "";
    }
    if (k.stand === "da") {
      return " verbunden";
    }
    if (k.stand === "laeuft") {
      return " pruefend";
    }
    return " getrennt";
  }
  function koppelBand(id) {
    var k = Live.kopplung(id);
    if (!k) {
      return "";
    }
    if (k.stand === "laeuft") {
      return '<span class="verb-band verb-pruef">prüfe …</span>';
    }
    if (k.stand === "da") {
      var seit = k.seit ? " seit " + new Date(k.seit).toLocaleDateString("de-DE") : "";
      if (k.daten) {
        return '<span class="verb-band verb-da" title="Verbunden' + esc(seit) + '. Die Zahlen stehen in Kalender und Statistik.">verbunden</span>';
      }
      return '<span class="verb-band verb-da" title="Verbunden' + esc(seit) + '.">verbunden</span><span class="verb-band verb-pruef" title="' + esc(datenGrund(k.datenFehler)) + '">noch keine Zahlen</span>';
    }
    return '<span class="verb-band verb-weg" title="' + esc(koppelGrund(k.datenFehler)) + '">nicht verbunden</span>';
  }
  function datenGrund(g) {
    if (g === "ohne-adresse") {
      return "Für dieses Programm ist noch keine Daten-Adresse hinterlegt. Der Admin trägt sie beim Programm ein.";
    }
    if (g === "ohne-katalog") {
      return "Die Datenluke antwortet, sagt aber noch nicht, was sie kann.";
    }
    if (g === "ohne-unterschrift" || g === "falsche-unterschrift") {
      return "Die Antwort war nicht echt unterschrieben. Der Daten-Schlüssel stimmt dort nicht.";
    }
    if (g === "nicht-erreichbar") {
      return "Die Datenluke ist gerade nicht erreichbar.";
    }
    return "Die Datenluke dieses Programms steht noch nicht.";
  }
  function kopplungenPruefen() {
    var ids = zugangIds() || [];
    var offen = ids.filter(function(id) {
      return !Live.kopplung(id);
    });
    if (!offen.length) {
      return;
    }
    offen.forEach(function(id) {
      Live.kopplungPruefen(id, startBaldZeichnen);
    });
  }
  function koppelGrund(_g) {
    return "Du warst hier noch nie über COMMONS drin. Tippe auf Code, hol dir den Anmelde-Code aus deiner Post und melde dich dort einmal an. Danach ist es gekoppelt.";
  }
  function ersteWahl() {
    var ids = sortiert(zugangIds() || []);
    if (projFilter && ids.indexOf(projFilter) >= 0) {
      return projFilter;
    }
    return ids.length ? ids[0] : null;
  }
  function wahlUebernehmen() {
    var w = ersteWahl();
    if (w || zugang !== null) {
      projFilter = w;
    }
    return w;
  }
  function keinProgramm() {
    if (zugang === null) {
      zugangLaden(true);
      return '<div class="card"><p class="sub">Deine Programme werden geladen …</p></div>';
    }
    return '<div class="a-leer"><div>Für dich ist noch kein Programm freigeschaltet.<br>Der Admin gibt jedes einzeln frei; sobald es soweit ist, steht es hier.</div></div>';
  }
  var GEWINN_KEY = "commons.gewinn.v1";
  var ORDNUNG_KEY = "commons.reihenfolge.v1";
  function ordnungLesen() {
    try {
      var roh = localStorage.getItem(ORDNUNG_KEY);
      if (roh) {
        var a = JSON.parse(roh);
        if (Object.prototype.toString.call(a) === "[object Array]") {
          return a;
        }
      }
    } catch (e) {}
    return [];
  }
  function ordnungSchreiben(ids) {
    try {
      localStorage.setItem(ORDNUNG_KEY, JSON.stringify(ids));
    } catch (e) {}
  }
  function sortiert(ids) {
    if (!ids || !ids.length) {
      return ids || [];
    }
    var wunsch = ordnungLesen();
    var kopie = ids.slice();
    kopie.sort(function(a, b) {
      var ia = wunsch.indexOf(a);
      var ib = wunsch.indexOf(b);
      if (ia < 0 && ib < 0) {
        return ids.indexOf(a) - ids.indexOf(b);
      }
      if (ia < 0) {
        return 1;
      }
      if (ib < 0) {
        return -1;
      }
      return ia - ib;
    });
    return kopie;
  }
  function verschieben(id, richtung) {
    var ids = sortiert(zugangIds() || []);
    var i = ids.indexOf(id);
    var j = i + richtung;
    if (i < 0 || j < 0 || j >= ids.length) {
      return false;
    }
    ids.splice(j, 0, ids.splice(i, 1)[0]);
    ordnungSchreiben(ids);
    return true;
  }
  function verschiebenSichtbar(id, richtung) {
    var lay = startLayout(startFassung());
    var ids = sortiert(zugangIds() || []);
    var i = ids.indexOf(id);
    if (i < 0) {
      return false;
    }
    for (var j = i + richtung; j >= 0 && j < ids.length; j += richtung) {
      if (lay.aus["prog:" + ids[j]]) {
        continue;
      }
      ids.splice(i, 1);
      ids.splice(j, 0, id);
      ordnungSchreiben(ids);
      return true;
    }
    return false;
  }
  (function() {
    var zieht = null;
    var behaelter = null;
    function karten() {
      return behaelter ? Array.prototype.slice.call(behaelter.querySelectorAll(".prog-card")) : [];
    }
    function unterZeiger(y) {
      var alle = karten();
      for (var i = 0; i < alle.length; i++) {
        var r = alle[i].getBoundingClientRect();
        if (y >= r.top && y <= r.bottom) {
          return alle[i];
        }
      }
      return null;
    }
    document.addEventListener("pointerdown", function(e) {
      var griff = e.target && e.target.closest ? e.target.closest(".zieh-griff") : null;
      if (!griff) {
        return;
      }
      var karte = griff.closest(".prog-card");
      if (!karte || !karte.parentNode) {
        return;
      }
      behaelter = karte.parentNode;
      if (karten().length < 2) {
        behaelter = null;
        return;
      }
      zieht = karte;
      karte.classList.add("zieht");
      document.body.classList.add("am-ziehen");
      try {
        griff.setPointerCapture(e.pointerId);
      } catch (x) {}
      e.preventDefault();
    });
    document.addEventListener("pointermove", function(e) {
      if (!zieht) {
        return;
      }
      e.preventDefault();
      var ziel = unterZeiger(e.clientY);
      if (!ziel || ziel === zieht) {
        return;
      }
      var r = ziel.getBoundingClientRect();
      behaelter.insertBefore(zieht, e.clientY < r.top + r.height / 2 ? ziel : ziel.nextSibling);
    });
    function loslassen() {
      if (!zieht) {
        return;
      }
      zieht.classList.remove("zieht");
      document.body.classList.remove("am-ziehen");
      var neue = karten().map(function(k2) {
        return k2.getAttribute("data-prog");
      }).filter(function(x) {
        return !!x;
      });
      zieht = null;
      behaelter = null;
      if (neue.length) {
        var ganz = sortiert(zugangIds() || []);
        var sicht = {};
        neue.forEach(function(id) {
          sicht[id] = true;
        });
        var k = 0;
        var folge = ganz.map(function(id) {
          return sicht[id] ? neue[k++] : id;
        });
        neue.slice(k).forEach(function(id) {
          if (folge.indexOf(id) < 0) {
            folge.push(id);
          }
        });
        ordnungSchreiben(folge);
        if (route() === "start") {
          renderStart();
        }
      }
    }
    document.addEventListener("pointerup", loslassen);
    document.addEventListener("pointercancel", loslassen);
  })();
  function gewinnWahl() {
    try {
      var roh = localStorage.getItem(GEWINN_KEY);
      if (roh) {
        return JSON.parse(roh) || {};
      }
    } catch (e) {}
    return {};
  }
  function zaehltMit(id) {
    var w = gewinnWahl();
    if (typeof w[id] === "boolean") {
      return w[id];
    }
    return id === "ledger-board";
  }
  function setZaehltMit(id, an) {
    var w = gewinnWahl();
    w[id] = !!an;
    try {
      localStorage.setItem(GEWINN_KEY, JSON.stringify(w));
    } catch (e) {}
  }
  function startZahlen(id, r, neuZeichnen) {
    var kat = Live.katalog(id);
    if (!kat) {
      Live.katalogLaden(id, neuZeichnen);
      return {
        id: id,
        kat: null,
        stand: Live.katalogFehler(id)
      };
    }
    var kz = Live.hole(id, "kennzahlen", {
      von: r.von,
      bis: r.bis
    }, neuZeichnen);
    var stand = Live.standVon(id, "kennzahlen", {
      von: r.von,
      bis: r.bis
    });
    var haupt = hauptFeld(kat, Live.modus(id));
    var werte = kz && kz.kennzahlen || null;
    var roh = haupt && werte ? werte[haupt.schluessel] : null;
    var wert = roh === null || roh === void 0 ? null : Number(roh);
    return {
      id: id,
      kat: kat,
      haupt: haupt,
      werte: werte,
      stand: stand,
      wert: wert !== null && isFinite(wert) ? wert : null,
      geld: !!(haupt && haupt.art === "geld")
    };
  }
  var startWecker = null;
  var startLetztesHtml = null;
  var startWurzel = null;
  var zeigerUnten = false;
  var startNachgeholt = false;
  window.addEventListener("pointerdown", function() {
    zeigerUnten = true;
  }, {
    passive: true
  });
  [ "pointerup", "pointercancel", "blur" ].forEach(function(n) {
    window.addEventListener(n, function() {
      if (!zeigerUnten) {
        return;
      }
      zeigerUnten = false;
      if (startNachgeholt) {
        startNachgeholt = false;
        startBaldZeichnen();
      }
    }, {
      passive: true
    });
  });
  function startBaldZeichnen() {
    if (startWecker) {
      return;
    }
    startWecker = setTimeout(function() {
      startWecker = null;
      if (route() !== "start") {
        return;
      }
      if (zeigerUnten || UI.sheetOpen()) {
        startNachgeholt = true;
        return;
      }
      renderStart();
    }, 60);
  }
  function startSchreiben(html) {
    if (startGehoertMir() && html === startLetztesHtml) {
      return false;
    }
    startLetztesHtml = html;
    view.innerHTML = html;
    startWurzel = view.firstElementChild;
    return true;
  }
  function startGehoertMir() {
    return !!(startWurzel && view.firstElementChild === startWurzel);
  }
  var START_MOBIL = window.matchMedia ? window.matchMedia("(max-width: 899px)") : null;
  function startMobil() {
    return !!(START_MOBIL && START_MOBIL.matches);
  }
  function designNeu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  var startPanelOffen = false;
  var startPanelVorher = null;
  function startPanelSetzen(offen, fokus) {
    startPanelOffen = !!offen;
    var pn = document.querySelector(".start-panel"), sl = document.querySelector(".start-panel-schleier");
    if (pn) {
      pn.classList.toggle("offen", startPanelOffen);
      pn.setAttribute("aria-hidden", startPanelOffen ? "false" : "true");
    }
    if (sl) {
      sl.classList.toggle("offen", startPanelOffen);
    }
    startLetztesHtml = null;
    if (startPanelOffen) {
      startPanelVorher = document.activeElement;
      if (UI.zurueckMerken) {
        UI.zurueckMerken("panel");
      }
      var zu = fokus && pn ? pn.querySelector(".start-panel-zu") : null;
      if (zu) {
        try {
          zu.focus({
            preventScroll: true
          });
        } catch (e) {}
      }
      return;
    }
    var z = startPanelVorher;
    startPanelVorher = null;
    if (!fokus) {
      return;
    }
    if (!(z && z.focus && document.contains(z) && z.getClientRects().length)) {
      z = pn && pn.contains(document.activeElement) ? document.querySelector(".start-panel-knopf, .start-panel-griff") : null;
    }
    if (z) {
      try {
        z.focus({
          preventScroll: true
        });
      } catch (e) {}
    }
  }
  if (START_MOBIL) {
    var startBreiteNeu = function() {
      startPanelOffen = false;
      if (route() === "start" && startGehoertMir()) {
        startLetztesHtml = null;
        renderStart();
      }
      if (route() === "profil") {
        meineProgrammeNeu(null);
      }
    };
    if (START_MOBIL.addEventListener) {
      START_MOBIL.addEventListener("change", startBreiteNeu);
    } else if (START_MOBIL.addListener) {
      START_MOBIL.addListener(startBreiteNeu);
    }
  }
  function renderStart() {
    var rollVorher = window.scrollY || window.pageYOffset || 0;
    if (!startGehoertMir()) {
      startLetztesHtml = null;
    }
    var name = Api.loggedIn() ? Api.profile.name : Store.state.profile.name;
    var ids = zugangIds();
    var laedtNoch = Api.loggedIn() && ids === null;
    var gast = !darfZahlenSehen();
    var kopf = UI.head("Alles an einem Ort", name ? "Hallo, " + name : "Willkommen", neuEinlesenKnopf() + (startMobil() && !gast ? '<button type="button" class="start-panel-knopf" data-action="start-panel" aria-label="Seitenpanel öffnen" title="Programme, Chat und mehr"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M10 17h10"/></svg></button>' : ""));
    if (gast) {
      startSchreiben(kopf + '<div class="card"><h3>Was hier drin ist</h3><p class="sub">Ein Konto, eine eigene Adresse, ein Postfach, Chat und Anrufe. Dazu Kalender und Statistik über deine Programme.</p><p class="sub">Welche Programme das sind und welche Zahlen darin stehen, siehst du erst, wenn du angemeldet und freigeschaltet bist. Vorher zeigt COMMONS davon nichts.</p></div>');
      return;
    }
    var liste = sortiert(ids || []);
    var r = gesamtZeitraum();
    var neuZeichnen = startBaldZeichnen;
    var zahlen = liste.map(function(id) {
      return startZahlen(id, r, neuZeichnen);
    });
    var zaehlend = zahlen.filter(function(x) {
      return x.geld && zaehltMit(x.id);
    });
    var waehrungen = {};
    zaehlend.forEach(function(x) {
      var w = x.kat && x.kat.waehrung ? String(x.kat.waehrung) : "EUR";
      waehrungen[w] = (waehrungen[w] || 0) + 1;
    });
    var gemischt = Object.keys(waehrungen).length > 1;
    var summe = 0;
    var fehlend = 0;
    zaehlend.forEach(function(x) {
      if (x.wert === null) {
        fehlend++;
      } else {
        summe += x.wert;
      }
    });
    var namen = zaehlend.map(function(x) {
      return Store.prog(x.id).name;
    }).join(" + ");
    var seit = ersterTagImVerlauf(zaehlend, r, neuZeichnen);
    var summenKopf;
    var katalogeLaden = zahlen.some(function(x) {
      return !x.kat && !x.stand;
    });
    if (!zaehlend.length && (katalogeLaden || laedtNoch)) {
      summenKopf = '<div class="big-total leer"><span class="laedt">…</span></div><p class="sub summen-zeile">Deine Programme werden geholt …</p>';
    } else if (!zaehlend.length) {
      summenKopf = '<div class="big-total leer">–</div><p class="sub summen-zeile">Kein Programm zählt gerade in die Summe. An jeder Programmkarte nimmst du eines mit „zählt mit“ dazu.</p>';
    } else if (fehlend === zaehlend.length && zaehlend.some(function(x) {
      return !x.stand || x.stand === "laeuft";
    })) {
      summenKopf = '<div class="big-total leer"><span class="laedt">…</span></div><p class="sub summen-zeile">' + esc(namen) + " wird geholt …</p>";
    } else if (fehlend === zaehlend.length) {
      summenKopf = '<div class="big-total leer">–</div><p class="sub summen-zeile">' + esc(namen) + " liefert gerade keine Zahl. „Neu einlesen“ fragt noch einmal.</p>";
    } else {
      var fremde = zaehlend.map(function(x) {
        return sichtVon(x.id, x.kat);
      }).filter(function(v) {
        return !!v;
      }).map(function(v) {
        return v.name;
      });
      summenKopf = gemischt ? '<div class="big-total leer">–</div><p class="sub summen-zeile warn-text">Diese Programme rechnen in ' + esc(Object.keys(waehrungen).join(" und ")) + ". Eine gemeinsame Summe wäre erfunden; nimm an einer Programmkarte eines heraus.</p>" : bigTotalRoh(summe, "geld", fehlend ? "unfertig" : "") + '<p class="sub summen-zeile">' + (fehlend ? '<b class="warnt">Zwischenstand</b> · noch ohne ' + fehlend + " Programm · " : "") + "Kontostand aus dem Auswerten · <b>" + esc(namen) + "</b>" + (seit ? " · alles seit " + esc(seit) : "") + "</p>" + (fremde.length ? '<p class="sub sicht-zeile">Gezeigt wird der Bereich von <b>' + esc(fremde.join(", ")) + "</b>, nicht dein eigener.</p>" : "");
    }
    var startFas = startFassung();
    var lay = startLayout(startFas);
    var cards = zahlen.filter(function(x) {
      return !lay.aus["prog:" + x.id];
    }).map(startKarte).join("");
    var hinweise = pushHinweis() + (Api.loggedIn() && Api.profile && !Api.profile.is_admin ? !Api.profile.confirmed ? '<div class="notice warn">Bestätige zuerst dein Konto: in deiner <b>Post</b> liegt eine Nachricht von COMMONS. Öffne sie und tippe auf "Konto bestätigen".<div class="btn-row"><button type="button" class="btn-ghost" data-action="goto" data-route="post">Post öffnen</button></div></div>' : !Api.profile.verified ? '<div class="notice warn">Dein Konto wartet auf die Freischaltung durch den Admin. Bis dahin kannst du deine <b>Post lesen</b> und den <b>Kalender</b> benutzen. Schreiben, Chat, Anrufe, die Programme und die Wallet kommen danach.</div>' : zugangFehler ? designNeu() ? '<div class="n-zustand n-warn"><h3 class="n-zustand-titel">Deine Programme sind gerade nicht da</h3><p class="n-zustand-warum">Die Liste deiner Programme kam nicht an. COMMONS versucht es von selbst weiter.</p><ol class="n-zustand-schritte"><li>Prüf, ob dein Gerät Internet hat (WLAN oder mobile Daten).</li><li>Tipp dann auf „Noch einmal“.</li></ol><button type="button" class="btn-ghost" data-action="zugang-nochmal">Noch einmal</button><details class="n-zustand-details"><summary>Einzelheiten</summary>' + esc(zugangFehler) + "</details></div>" : '<div class="notice warn">Die Liste deiner Programme kam nicht an: <b>' + esc(zugangFehler) + '</b><br>COMMONS versucht es von selbst weiter.<div class="btn-row" style="margin-top:10px"><button type="button" class="btn-ghost" data-action="zugang-nochmal">Jetzt nochmal versuchen</button></div></div>' : laedtNoch ? '<div class="notice">Deine Programme werden geladen …</div>' : liste.length === 0 ? '<div class="notice">Für dich ist noch kein Programm freigeschaltet. Der Admin gibt jedes einzeln frei; sobald es soweit ist, bekommst du Post und das Programm steht hier.</div>' : "" : "");
    var mobil = startMobil();
    var geldHeute = Termine.sicht() === "termine" ? null : heuteGeld(neuZeichnen, r);
    var kalender = '<div class="start-termine">' + Termine.widget(neuZeichnen, geldHeute) + "</div>";
    var hg = heuteGeld(neuZeichnen, r);
    var hgWert = null;
    if (hg && hg.zeilen && hg.zeilen.length && !hg.gemischt) {
      hgWert = 0;
      hg.zeilen.forEach(function(z) {
        hgWert += z.wert;
      });
    }
    var hgFertig = !!(hg && !hg.offen && !laedtNoch);
    var hgUnter = hgWert !== null ? "Ergebnis heute" : !hgFertig ? "wird geholt" : hg.gemischt ? "verschiedene Währungen" : hg.fehler && !hg.zeilen.length ? "nicht geladen" : "noch keine Zahl";
    var tz = Termine.zaehlen ? Termine.zaehlen() : null;
    var cnt = Api.counts || {};
    var ungelesen = (Number(cnt.post) || 0) + (Number(cnt.chat) || 0);
    function kpi(name2, wert, unter, klasse, ziel) {
      var lang = String(wert).replace(/<[^>]*>/g, "").length > 6 ? " lang" : "";
      return '<button type="button" class="start-kpi" data-action="goto" data-route="' + ziel + '"><span class="start-kpi-name">' + esc(name2) + '</span><span class="start-kpi-wert ' + (klasse || "") + lang + '">' + wert + '</span><span class="start-kpi-unter">' + esc(unter) + "</span></button>";
    }
    var kpis = '<div class="start-kpis">' + kpi("Heute", hgWert === null ? hgFertig ? "–" : '<span class="laedt">…</span>' : esc(UI.eurS.format(hgWert)), hgUnter, hgWert === null ? "" : hgWert >= 0 ? "pos" : "neg", "statistik") + kpi("Termine", tz === null ? '<span class="laedt">…</span>' : String(tz.heute), tz === null ? "wird geholt" : "fällig" + (tz.woche ? " · " + tz.woche + " diese Woche" : ""), tz && tz.heute ? "warnt" : "", "kalender") + kpi("Ungelesen", String(ungelesen), (Number(cnt.chat) || 0) + " Chat · " + (Number(cnt.post) || 0) + " Post", ungelesen ? "gut" : "", Number(cnt.chat) || 0 ? "chat" : "post") + "</div>";
    var bild = gemischt ? "" : startVerlauf(zaehlend, r, neuZeichnen);
    var verlaufKarte = '<div class="card start-verlauf-karte mit-info">' + infoEcke("start:summe") + '<div class="start-summe">' + summenKopf + "</div>" + hinweise + kpis + (bild ? '<div class="start-bild">' + bild + "</div>" : "") + "</div>";
    if (!gemischt) {
      verlaufKarte += gesamtErgebnisKarte(zaehlend, neuZeichnen);
    }
    var programme = cards ? '<div class="start-block"><div class="spalten-titel">Deine Programme</div><div class="start-programme">' + cards + "</div></div>" : "";
    var chat = chatWidgetHtml();
    var SCHNELL = [ [ "statistik", "Statistik", '<path d="M5 19V11M12 19V5M19 19v-6"/>' ], [ "kalender", "Kalender", '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>' ], [ "post", "Post", '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>' ], [ "chat", "Chat", '<path d="M5 18.5V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9z"/>' ], [ "wallet", "Wallet", '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2M3 9h18"/>' ], [ "profil", "Profil", '<circle cx="12" cy="9" r="3.5"/><path d="M5 19c1.4-3 4-4.5 7-4.5s5.6 1.5 7 4.5"/>' ] ];
    var schnellzugriff = '<div class="card start-schnell"><h3>Schnellzugriff</h3><div class="start-schnell-raster">' + SCHNELL.map(function(x) {
      return '<button type="button" class="start-schnell-knopf" data-action="goto" data-route="' + x[0] + '"><span class="start-schnell-icon"><svg viewBox="0 0 24 24">' + x[2] + "</svg></span><span>" + esc(x[1]) + "</span></button>";
    }).join("") + "</div></div>";
    var bloecke = {
      summe: verlaufKarte,
      programme: programme,
      heute: kalender,
      chat: chat,
      schnellzugriff: schnellzugriff,
      zentrale: zentraleKarte(),
      stempel: window.Stempel && Stempel.startKarte ? Stempel.startKarte() : ""
    };
    function bereich(ids2) {
      return ids2.map(function(id) {
        if (lay.aus[id]) {
          return "";
        }
        if (id.indexOf("widget:") === 0) {
          return startWidgetHtml(id, neuZeichnen);
        }
        return bloecke[id] || "";
      }).join("");
    }
    var hinweiseAllein = lay.aus.summe && hinweise ? '<div class="start-hinweise">' + hinweise + "</div>" : "";
    var bloeckeA = bereich(lay.a);
    var teilA = hinweiseAllein + bloeckeA;
    var teilB = bereich(lay.b);
    if (!bloeckeA && !teilB && startBearbeitbar()) {
      teilA = hinweiseAllein + '<div class="card start-leer"><p class="sub">Auf deinem Start ist gerade alles ausgeblendet. Mit „Start bearbeiten“ holst du Anzeigen zurück.</p></div>';
    }
    var bearbeiten = startBearbeitenKnopf();
    var neuesHtml;
    if (mobil) {
      var mitPanel = !!teilB;
      if (!mitPanel) {
        startPanelOffen = false;
        kopf = UI.head("Alles an einem Ort", name ? "Hallo, " + name : "Willkommen", neuEinlesenKnopf());
      }
      neuesHtml = kopf + '<div class="start-neu start-mobil">' + teilA + (mitPanel ? '<button type="button" class="start-panel-griff" data-action="start-panel" aria-label="Seitenpanel öffnen"><span>Programme, Chat und mehr</span><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>' : "") + bearbeiten + "</div>" + (mitPanel ? '<div class="start-panel-schleier' + (startPanelOffen ? " offen" : "") + '" data-action="start-panel-zu"></div><aside class="start-panel' + (startPanelOffen ? " offen" : "") + '" aria-label="Seitenpanel" aria-hidden="' + (startPanelOffen ? "false" : "true") + '"><div class="start-panel-kopf"><b>Mehr</b><button type="button" class="start-panel-zu" data-action="start-panel-zu" aria-label="Schließen">×</button></div>' + teilB + bearbeiten + "</aside>" : "");
    } else {
      neuesHtml = kopf + '<div class="start-neu start-gross"><div class="start-haupt">' + teilA + '</div><div class="start-seite2">' + teilB + bearbeiten + "</div></div>";
    }
    if (!startSchreiben(neuesHtml)) {
      return;
    }
    if (rollVorher > 0) {
      window.scrollTo(0, rollVorher);
    }
    chatListeHolen();
    kopplungenPruefen();
    knoepfeAnhaengen();
    if (!pushGefragt) {
      pushGefragt = true;
      pushStandPruefen();
    }
  }
  var START_FEST = [ "summe", "programme", "heute", "chat", "schnellzugriff", "zentrale", "stempel" ];
  var START_NAMEN = {
    summe: "Summe und Verlauf",
    programme: "Deine Programme",
    heute: "Heute und Kalender",
    chat: "Chat",
    schnellzugriff: "Schnellzugriff",
    zentrale: "Kommandozentrale",
    stempel: "Stempel"
  };
  var START_BEREICH_NAME = {
    handy: {
      a: "Startseite",
      b: "Seitenpanel „Mehr“"
    },
    desktop: {
      a: "Linke Spalte",
      b: "Rechte Spalte"
    }
  };
  var START_FASSUNG_NAME = {
    handy: "Handy",
    desktop: "Desktop"
  };
  var KOPF_FEST = [ "admin", "projekte", "post" ];
  var START_WIDGETS_MAX = 12;
  var KOPF_EIGENE_MAX = 16;
  var START_NAME_MAX = 60;
  var KOPF_MESS_MIN = 200;
  var START_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var START_PROG = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
  var START_SPEICHER = "commons.start.v1.";
  function startFassung() {
    return startMobil() ? "handy" : "desktop";
  }
  function startStandard(fassung) {
    return fassung === "handy" ? {
      a: [ "summe", "stempel", "heute", "zentrale" ],
      b: [ "schnellzugriff", "chat", "programme" ]
    } : {
      a: [ "summe", "programme", "zentrale" ],
      b: [ "stempel", "heute", "chat", "schnellzugriff" ]
    };
  }
  function startBearbeitbar() {
    return !!(Api.loggedIn() && Api.profile && Api.profile.id && !(window.Oeffentlich && Oeffentlich.aktiv()));
  }
  var startSpeicherMerk = {};
  function startLayoutSpeicher(fassung, neu) {
    var konto = Api.profile && Api.profile.id;
    if (!konto || !START_FASSUNG_NAME[fassung]) {
      return neu === void 0 ? null : false;
    }
    var schluessel = START_SPEICHER + konto + "." + fassung;
    if (neu === void 0) {
      if (Object.prototype.hasOwnProperty.call(startSpeicherMerk, schluessel)) {
        return startSpeicherMerk[schluessel];
      }
      var roh = null;
      try {
        roh = JSON.parse(localStorage.getItem(schluessel) || "null");
      } catch (e) {
        roh = null;
      }
      startSpeicherMerk[schluessel] = roh;
      return roh;
    }
    startSpeicherMerk[schluessel] = neu;
    try {
      if (neu === null) {
        localStorage.removeItem(schluessel);
      } else {
        localStorage.setItem(schluessel, JSON.stringify(neu));
      }
      return true;
    } catch (e) {
      return false;
    }
  }
  function startWidgetCfg(id) {
    if (id === "widget:alle") {
      return {
        art: "alle"
      };
    }
    if (id === "widget:schnell") {
      return {
        art: "schnell"
      };
    }
    var m = /^widget:projekt:(.+)$/.exec(id);
    return m && START_UUID.test(m[1]) ? {
      art: "projekt",
      projekt: m[1]
    } : null;
  }
  function kopfIdGueltig(id) {
    if (KOPF_FEST.indexOf(id) >= 0) {
      return true;
    }
    if (id.indexOf("prog:") === 0) {
      return START_PROG.test(id.slice(5));
    }
    if (id.indexOf("projekt:") === 0) {
      return START_UUID.test(id.slice(8));
    }
    return false;
  }
  function startLayoutPruefen(roh, fassung) {
    var std = startStandard(fassung);
    var r = roh && typeof roh === "object" && !Array.isArray(roh) ? roh : {};
    var lay = {
      a: [],
      b: [],
      aus: {},
      pn: {},
      kopf: {
        r: [],
        aus: {}
      }
    };
    var gesehen = {}, widgets = 0;
    function nimm(liste, ziel) {
      (Array.isArray(liste) ? liste : []).forEach(function(id) {
        if (typeof id !== "string" || gesehen[id]) {
          return;
        }
        var widget = id.indexOf("widget:") === 0;
        if (widget ? !startWidgetCfg(id) : START_FEST.indexOf(id) < 0) {
          return;
        }
        if (widget && ++widgets > START_WIDGETS_MAX) {
          return;
        }
        gesehen[id] = true;
        ziel.push(id);
      });
    }
    nimm(r.a, lay.a);
    nimm(r.b, lay.b);
    [ "a", "b" ].forEach(function(k2) {
      std[k2].forEach(function(id, i) {
        if (gesehen[id]) {
          return;
        }
        gesehen[id] = true;
        lay[k2].splice(Math.min(i, lay[k2].length), 0, id);
      });
    });
    (Array.isArray(r.aus) ? r.aus : []).forEach(function(id) {
      if (typeof id !== "string") {
        return;
      }
      if (START_FEST.indexOf(id) >= 0 || id.indexOf("prog:") === 0 && START_PROG.test(id.slice(5))) {
        lay.aus[id] = true;
      }
    });
    var k = r.kopf && typeof r.kopf === "object" ? r.kopf : {};
    var kg = {}, eigene = 0;
    (Array.isArray(k.r) ? k.r : []).forEach(function(id) {
      if (typeof id !== "string" || kg[id] || !kopfIdGueltig(id)) {
        return;
      }
      if (KOPF_FEST.indexOf(id) < 0 && ++eigene > KOPF_EIGENE_MAX) {
        return;
      }
      kg[id] = true;
      lay.kopf.r.push(id);
    });
    KOPF_FEST.forEach(function(id, i) {
      if (!kg[id]) {
        kg[id] = true;
        lay.kopf.r.splice(Math.min(i, lay.kopf.r.length), 0, id);
      }
    });
    (Array.isArray(k.aus) ? k.aus : []).forEach(function(id) {
      if (id === "admin" || id === "post") {
        lay.kopf.aus[id] = true;
      }
    });
    var pn = r.pn && typeof r.pn === "object" ? r.pn : {};
    lay.kopf.r.concat(lay.a, lay.b).forEach(function(id) {
      var u = id.indexOf("projekt:") === 0 ? id.slice(8) : id.indexOf("widget:projekt:") === 0 ? id.slice(15) : null;
      if (u && typeof pn[u] === "string") {
        lay.pn[u] = pn[u].slice(0, START_NAME_MAX);
      }
    });
    return lay;
  }
  function startLayout(fassung) {
    return startLayoutPruefen(startBearbeitbar() ? startLayoutSpeicher(fassung) : null, fassung);
  }
  function startHatWidgets() {
    var lay = startLayout(startFassung());
    return lay.a.concat(lay.b).some(function(id) {
      return id.indexOf("widget:") === 0 && !lay.aus[id];
    });
  }
  function startRoh(lay) {
    return {
      v: 1,
      a: lay.a,
      b: lay.b,
      aus: Object.keys(lay.aus),
      pn: lay.pn,
      kopf: {
        r: lay.kopf.r,
        aus: Object.keys(lay.kopf.aus)
      }
    };
  }
  function startLayoutAendern(fassung, aenderung) {
    var lay = startLayout(fassung);
    aenderung(lay);
    lay = startLayoutPruefen(startRoh(lay), fassung);
    var ok = startLayoutSpeicher(fassung, startRoh(lay));
    if (!ok) {
      UI.toast("Dieser Browser legt gerade nichts ab. Die Änderung gilt bis zum Neuladen.");
    }
    return lay;
  }
  function startVerschieben(liste, id, richtung, sichtbar) {
    var i = liste.indexOf(id);
    if (i < 0) {
      return false;
    }
    for (var j = i + richtung; j >= 0 && j < liste.length; j += richtung) {
      if (!sichtbar || sichtbar(liste[j])) {
        liste[i] = liste[j];
        liste[j] = id;
        return true;
      }
    }
    return false;
  }
  function startWidgetHtml(id, neuZeichnen) {
    var cfg = startWidgetCfg(id);
    if (!cfg) {
      return "";
    }
    if (!window.Aufgaben || typeof Aufgaben.startWidget !== "function") {
      return '<div class="card start-widget-platz"><p class="sub">Projekte werden geladen …</p></div>';
    }
    try {
      var h = Aufgaben.startWidget(cfg, neuZeichnen);
      return typeof h === "string" ? h : "";
    } catch (e) {
      return '<div class="card start-widget-platz"><p class="sub warn-text">Dieses Widget ließ sich nicht zeichnen: ' + esc(e && e.message || "unbekannter Fehler") + "</p></div>";
    }
  }
  var startQuellen = {
    stand: null,
    liste: []
  };
  var START_QUELLEN_OHNE = [ {
    art: "alle",
    name: "Alle Projekte"
  }, {
    art: "schnell",
    name: "Nur schnelle Listen"
  } ];
  function startQuellenLaden(fertig) {
    if (!window.Aufgaben || typeof Aufgaben.widgetQuellen !== "function") {
      startQuellen = {
        stand: "ohne",
        liste: START_QUELLEN_OHNE.slice()
      };
      fertig();
      return;
    }
    startQuellen.stand = "laeuft";
    var p;
    try {
      p = Promise.resolve(Aufgaben.widgetQuellen());
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(function(liste) {
      var gut = [];
      (Array.isArray(liste) ? liste : []).forEach(function(q) {
        if (!q || typeof q !== "object") {
          return;
        }
        var name = String(q.name == null ? "" : q.name).slice(0, START_NAME_MAX);
        if (q.art === "alle" || q.art === "schnell") {
          gut.push({
            art: q.art,
            name: name
          });
        } else if (q.art === "projekt") {
          var u = String(q.projekt || "").toLowerCase();
          if (START_UUID.test(u)) {
            gut.push({
              art: "projekt",
              projekt: u,
              name: name
            });
          }
        }
      });
      startQuellen = {
        stand: "da",
        liste: gut.slice(0, 80),
        fehler: liste && liste.fehler ? String(liste.fehler).replace(/[.\s]+$/, "") : ""
      };
      fertig();
    }, function(e) {
      startQuellen = {
        stand: String(e && e.message || "nicht erreichbar").replace(/[.\s]+$/, ""),
        liste: []
      };
      fertig();
    });
  }
  function quelleId(q) {
    return q.art === "projekt" ? "widget:projekt:" + q.projekt : "widget:" + q.art;
  }
  function projektName(u, lay) {
    var q = startQuellen.liste.filter(function(x) {
      return x.art === "projekt" && x.projekt === u;
    })[0];
    return q && q.name || lay && lay.pn[u] || "";
  }
  function projektKuerzel(name) {
    var w = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!w.length) {
      return "P";
    }
    return ((w[0].charAt(0) || "") + (w.length > 1 ? w[1].charAt(0) : w[0].charAt(1) || "")).toUpperCase();
  }
  function startName(id, lay) {
    if (START_NAMEN[id]) {
      return START_NAMEN[id];
    }
    var cfg = startWidgetCfg(id);
    if (!cfg) {
      return id;
    }
    var q = startQuellen.liste.filter(function(x) {
      return quelleId(x) === id;
    })[0];
    if (cfg.art === "alle") {
      return q && q.name || "Alle Projekte";
    }
    if (cfg.art === "schnell") {
      return q && q.name || "Nur schnelle Listen";
    }
    return "Projekt: " + (projektName(cfg.projekt, lay) || "ohne Namen");
  }
  var SB_HOCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 14 5-5 5 5"/></svg>';
  var SB_RUNTER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
  var SB_TAUSCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h13l-3-3M19 16H6l3 3"/></svg>';
  var SB_AUGE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var SB_AUGE_ZU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>';
  var SB_WEG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var SB_DAZU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var SB_REGLER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
  function startBearbeitenKnopf() {
    if (!startBearbeitbar()) {
      return "";
    }
    return '<button type="button" class="start-bearbeiten" data-action="startb-oeffnen">' + SB_REGLER + "<span>Start bearbeiten</span></button>";
  }
  var startbFassung = null;
  var startbFrage = "";
  function startbOeffnen() {
    if (!startBearbeitbar()) {
      return;
    }
    if (window.Anordnen && typeof Anordnen.oeffnen === "function") {
      startAnordnen();
      return;
    }
    startbFassung = startFassung();
    startbFrage = "";
    UI.openSheet('<div class="startb" id="startb">' + startbInhalt() + "</div>");
    startQuellenLaden(function() {
      startbNeu(null);
    });
  }
  var START_ANR_NAMEN = {
    summe: [ "Gesamt und Verlauf", "Kopfzahl, drei Kacheln und der Verlauf" ],
    heute: [ "Heute", "Geld von heute, der Monat und offene Einträge" ],
    programme: [ "Deine Programme", "Je Programm eine Karte" ],
    chat: [ "Chat", "Die letzten drei Gespräche" ],
    schnellzugriff: [ "Schnellzugriff", "Sechs Sprungknöpfe" ],
    zentrale: [ "Kommandozentrale", "Alles auf einen Blick: Offenes, Programme, Projekte, Kassen" ],
    stempel: [ "Stempel", "Ein Knopf: einstempeln, ausstempeln, Tagesbericht" ]
  };
  function anrVon(fas) {
    return fas === "desktop" ? "rechner" : "handy";
  }
  function startVon(af) {
    return af === "rechner" ? "desktop" : "handy";
  }
  function startAnrPlaetze(af) {
    var fas = startVon(af);
    return [ {
      id: "kopf",
      name: "Kopfzeile",
      art: "reihe",
      hinweis: fas === "handy" ? "Projekte ist immer da. Was oben keinen Platz hat, liegt im Knopf „Mehr“." : "Projekte ist immer da. Programme und Projekte nimmst du unten bei „Dazunehmen“ dazu."
    }, {
      id: "a",
      name: fas === "handy" ? "Startseite" : "Linke Spalte"
    }, {
      id: "b",
      name: fas === "handy" ? "Seitenpanel „Mehr“" : "Rechte Spalte"
    }, {
      id: "programme",
      name: "In „Deine Programme“",
      hinweis: "Diese Reihenfolge gilt auf beiden Geräten, in der Statistik und im Kalender. Ausgeblendete Programme zählen weiter in die große Zahl, wenn sie „zählt mit“ haben."
    } ];
  }
  function startAnrListe(af) {
    var fas = startVon(af);
    var std = startStandard(fas);
    var l = [];
    if (kopfIstAdmin()) {
      l.push({
        id: "kopf:admin",
        name: "Admin-Bereich",
        platz: "kopf"
      });
    }
    l.push({
      id: "kopf:projekte",
      name: "Projekte",
      platz: "kopf",
      immer: true,
      grund: "Projekte bleibt immer in der Kopfzeile."
    });
    l.push({
      id: "kopf:post",
      name: "Post",
      platz: "kopf"
    });
    [ "a", "b" ].forEach(function(k) {
      std[k].forEach(function(id) {
        l.push({
          id: id,
          name: START_ANR_NAMEN[id][0],
          beschreibung: START_ANR_NAMEN[id][1],
          platz: k,
          erlaubt: [ "a", "b" ]
        });
      });
    });
    sortiert(zugangIds() || []).forEach(function(pid) {
      if (START_PROG.test(pid)) {
        l.push({
          id: "prog:" + pid,
          name: Store.prog(pid).name,
          platz: "programme"
        });
      }
    });
    return l;
  }
  function startAnrVorrat(af) {
    var fas = startVon(af);
    var lay = startLayout(fas);
    var wohin = fas === "handy" ? "a" : "b";
    var v = [], da = {};
    function widget(id) {
      var cfg = startWidgetCfg(id);
      if (da[id] || !cfg) {
        return;
      }
      da[id] = true;
      var name = cfg.art === "alle" ? "Meine Aufgaben" : cfg.art === "schnell" ? "Schnelle Listen" : "Projekt: " + (projektName(cfg.projekt, lay) || "ohne Namen");
      var satz = cfg.art === "alle" ? "Widget: Aufgaben aus allen Projekten" : cfg.art === "schnell" ? "Widget: nur die schnellen Listen" : "Widget: offene Aufgaben in diesem Projekt";
      v.push({
        id: id,
        name: name,
        beschreibung: satz,
        platz: wohin,
        erlaubt: [ "a", "b" ],
        art: "widget"
      });
    }
    var quellen = startQuellen.stand === "da" || startQuellen.stand === "ohne" ? startQuellen.liste : START_QUELLEN_OHNE;
    quellen.forEach(function(q) {
      widget(quelleId(q));
    });
    lay.a.concat(lay.b).forEach(function(id) {
      if (id.indexOf("widget:") === 0) {
        widget(id);
      }
    });
    function kopf(id) {
      if (da["kopf:" + id] || !kopfIdGueltig(id) || KOPF_FEST.indexOf(id) >= 0) {
        return;
      }
      da["kopf:" + id] = true;
      v.push({
        id: "kopf:" + id,
        name: kopfName(id, lay),
        beschreibung: id.indexOf("prog:") === 0 ? "Programm" : "",
        platz: "kopf",
        art: "kopf"
      });
    }
    var progs = zugangIds() || [];
    sortiert(progs).forEach(function(pid) {
      kopf("prog:" + pid);
    });
    quellen.forEach(function(q) {
      if (q.art === "projekt") {
        kopf("projekt:" + q.projekt);
      }
    });
    lay.kopf.r.forEach(function(id) {
      if (id.indexOf("projekt:") === 0 || id.indexOf("prog:") === 0 && progs.indexOf(id.slice(5)) >= 0) {
        kopf(id);
      }
    });
    return v;
  }
  function startAnrStand(fas) {
    var lay = startLayout(fas);
    var aus = Object.keys(lay.aus).concat(Object.keys(lay.kopf.aus).map(function(id) {
      return "kopf:" + id;
    }));
    return {
      v: 1,
      reihenfolge: {
        kopf: lay.kopf.r.map(function(id) {
          return "kopf:" + id;
        }),
        a: lay.a.slice(),
        b: lay.b.slice(),
        programme: sortiert(zugangIds() || []).map(function(pid) {
          return "prog:" + pid;
        })
      },
      aus: aus
    };
  }
  function startNachAnordnen() {
    if (route() === "start") {
      startLetztesHtml = null;
      renderStart();
    }
    kopfZeichnen();
  }
  var START_ANR_SPEICHER_FEHLER = {
    titel: "Die Anordnung ist nicht gespeichert.",
    warum: "Dieser Browser legt gerade nichts ab, etwa in einem privaten Fenster oder bei vollem Speicher.",
    schritte: [ "Bis du COMMONS neu lädst, gilt die neue Anordnung trotzdem.", "Damit sie bleibt: COMMONS in einem normalen Fenster öffnen und noch einmal anordnen." ]
  };
  function startAnrSpeichern(stand, af) {
    var fas = startVon(af);
    var alt = startLayout(fas);
    var r = stand && typeof stand === "object" && stand.reihenfolge && typeof stand.reihenfolge === "object" ? stand.reihenfolge : {};
    function liste(x) {
      return Array.isArray(x) ? x.filter(function(id) {
        return typeof id === "string";
      }) : [];
    }
    var aus = {};
    liste(stand && stand.aus).forEach(function(id) {
      aus[id] = true;
    });
    var bekannt = {};
    startAnrListe(af).concat(startAnrVorrat(af)).forEach(function(it) {
      bekannt[it.id] = true;
    });
    var lay = {
      a: liste(r.a),
      b: liste(r.b),
      aus: {},
      pn: {},
      kopf: {
        r: [],
        aus: {}
      }
    };
    START_FEST.forEach(function(id) {
      if (aus[id]) {
        lay.aus[id] = true;
      }
    });
    var progs = liste(r.programme).filter(function(id) {
      return id.indexOf("prog:") === 0;
    });
    progs.forEach(function(id) {
      if (aus[id]) {
        lay.aus[id] = true;
      }
    });
    Object.keys(alt.aus).forEach(function(id) {
      if (id.indexOf("prog:") === 0 && !bekannt[id]) {
        lay.aus[id] = true;
      }
    });
    var kopf = liste(r.kopf).filter(function(id) {
      return id.indexOf("kopf:") === 0;
    }).map(function(id) {
      return id.slice(5);
    });
    alt.kopf.r.forEach(function(id, i) {
      if (!bekannt["kopf:" + id] && kopf.indexOf(id) < 0) {
        kopf.splice(Math.min(i, kopf.length), 0, id);
      }
    });
    lay.kopf.r = kopf;
    [ "admin", "post" ].forEach(function(id) {
      if (bekannt["kopf:" + id] ? aus["kopf:" + id] : alt.kopf.aus[id]) {
        lay.kopf.aus[id] = true;
      }
    });
    Object.keys(alt.pn).forEach(function(u) {
      lay.pn[u] = alt.pn[u];
    });
    lay.kopf.r.concat(lay.a, lay.b).forEach(function(id) {
      var u = id.indexOf("projekt:") === 0 ? id.slice(8) : id.indexOf("widget:projekt:") === 0 ? id.slice(15) : null;
      var n = u ? projektName(u, alt) : "";
      if (n) {
        lay.pn[u] = n.slice(0, START_NAME_MAX);
      }
    });
    var ok = startLayoutSpeicher(fas, startRoh(startLayoutPruefen(startRoh(lay), fas)));
    var neuO = progs.map(function(id) {
      return id.slice(5);
    });
    if (neuO.length) {
      var altO = ordnungLesen();
      var ganz = neuO.concat(altO.filter(function(p) {
        return typeof p === "string" && neuO.indexOf(p) < 0;
      }));
      if (JSON.stringify(ganz) !== JSON.stringify(altO)) {
        ordnungSchreiben(ganz);
      }
    }
    startNachAnordnen();
    return ok ? true : Promise.reject(START_ANR_SPEICHER_FEHLER);
  }
  function startAnrZuruecksetzen(af) {
    var fas = startVon(af);
    var ok = startLayoutSpeicher(fas, null);
    startNachAnordnen();
    return ok ? startAnrStand(fas) : Promise.reject(START_ANR_SPEICHER_FEHLER);
  }
  function startAnrAlleGeraete(stand, af) {
    var fas = startVon(af);
    if (!Api.loggedIn() || !Api.profile || !Api.profile.id) {
      return Promise.reject({
        warum: "Du bist gerade nicht angemeldet.",
        schritte: [ "Melde dich wieder an.", "Öffne dann „Start bearbeiten“ und tippe noch einmal auf „Auf allen Geräten speichern“." ]
      });
    }
    var konto = String(Api.profile.id);
    var e = {
      start: {}
    };
    e.start[fas] = startRoh(startLayout(fas));
    return Api.call("einstellungen_speichern", {
      einstellungen: e
    }).then(function(j) {
      if (j && j.staende && j.teile) {
        einstMerken(konto, j.staende, j.teile);
      }
      return true;
    }, function(err) {
      var alteTuer = !!(err && err.daten && /^Unbekannte Aktion/i.test(String(err.daten.error || "")));
      return Promise.reject(alteTuer ? {
        warum: "Der Server kennt das Speichern für alle Geräte noch nicht.",
        schritte: [ "Auf diesem Gerät ist alles schon gespeichert.", "Für die anderen Geräte kommt es mit dem nächsten Stand des Servers." ]
      } : {
        warum: err && err.message || "Der Server hat gerade nicht geantwortet.",
        schritte: [ "Prüf, ob dein Gerät online ist.", "Tipp noch einmal auf „Auf allen Geräten speichern“.", "Auf diesem Gerät gilt die Anordnung trotzdem." ]
      });
    });
  }
  function startAnrSatz() {
    if (startQuellen.stand === "da" && startQuellen.fehler) {
      return "Die Liste deiner Projekte kam nicht an (" + startQuellen.fehler + "). Einzelne Projekte fehlen deshalb bei „Dazunehmen“; öffne das Blatt später noch einmal.";
    }
    if (startQuellen.stand && startQuellen.stand !== "da" && startQuellen.stand !== "ohne" && startQuellen.stand !== "laeuft") {
      return "Die Liste deiner Projekte kam nicht an (" + startQuellen.stand + "). Einzelne Projekte fehlen deshalb bei „Dazunehmen“; öffne das Blatt später noch einmal.";
    }
    return "";
  }
  function startAnordnenAuf() {
    if (route() !== "start" || !startBearbeitbar() || !window.Anordnen) {
      return;
    }
    if (startPanelOffen) {
      startPanelSetzen(false, false);
    }
    Anordnen.oeffnen({
      seite: "start",
      fassung: anrVon(startFassung()),
      titel: "Start bearbeiten",
      satz: startAnrSatz(),
      plaetze: startAnrPlaetze,
      liste: startAnrListe,
      vorrat: startAnrVorrat,
      grenzen: {
        widget: START_WIDGETS_MAX,
        kopf: KOPF_EIGENE_MAX
      },
      grenzSaetze: {
        widget: "Mehr als " + START_WIDGETS_MAX + " Widgets gehen nicht. Entferne zuerst eines.",
        kopf: "Mehr als " + KOPF_EIGENE_MAX + " eigene Knöpfe gehen in der Kopfzeile nicht. Entferne zuerst einen."
      },
      staende: {
        handy: startAnrStand("handy"),
        rechner: startAnrStand("desktop")
      },
      speichern: startAnrSpeichern,
      zuruecksetzen: startAnrZuruecksetzen,
      sofort: true,
      alleGeraete: startAnrAlleGeraete
    });
  }
  var startAnrUhr = null;
  function startAnordnen() {
    if (startAnrUhr) {
      return;
    }
    if (startQuellen.stand === "da" || startQuellen.stand === "ohne") {
      startAnordnenAuf();
      startQuellenLaden(function() {});
      return;
    }
    var fertig = false;
    function auf() {
      if (fertig) {
        return;
      }
      fertig = true;
      if (startAnrUhr) {
        clearTimeout(startAnrUhr);
      }
      startAnrUhr = null;
      startAnordnenAuf();
    }
    startAnrUhr = setTimeout(auf, 1200);
    startQuellenLaden(auf);
  }
  function startbNeu(fokus) {
    var box = document.getElementById("startb");
    if (!box) {
      return;
    }
    var akt = document.activeElement;
    if (!fokus && akt && box.contains(akt) && akt.getAttribute("data-action")) {
      fokus = {
        a: akt.getAttribute("data-action"),
        id: akt.getAttribute("data-id") || ""
      };
    }
    box.innerHTML = startbInhalt();
    if (!fokus) {
      return;
    }
    var sel = '[data-action="' + fokus.a + '"][data-id="' + fokus.id + '"]';
    var el = null;
    try {
      el = box.querySelector(sel);
    } catch (e) {
      el = null;
    }
    if (!el || el.disabled) {
      var zeile = null;
      try {
        zeile = box.querySelector('[data-zeile="' + fokus.id + '"]');
      } catch (e2) {
        zeile = null;
      }
      el = zeile ? zeile.querySelector("button:not([disabled])") : null;
    }
    if (!el) {
      el = document.getElementById("startb-t-" + fokus.id);
    }
    if (el) {
      el.focus();
    }
  }
  function sbKnopf(aktion, id, svg, label, an) {
    return '<button type="button" class="startb-knopf" data-action="' + aktion + '" data-id="' + esc(id) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (an === false ? " disabled" : "") + ">" + svg + "</button>";
  }
  function sbZeile(id, zeichen, name, zustand, knoepfe, klasse) {
    return '<div class="startb-zeile' + (klasse ? " " + klasse : "") + '" data-zeile="' + esc(id) + '" role="listitem">' + zeichen + '<span class="startb-name"><b>' + esc(name) + "</b><small>" + esc(zustand) + '</small></span><span class="startb-knoepfe">' + knoepfe + "</span></div>";
  }
  var SB_HANDY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/></svg>';
  var SB_DESKTOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="1.8"/><path d="M9 20h6M12 16v4"/></svg>';
  function startbFrageText(teil, fas) {
    var bn = START_BEREICH_NAME[fas];
    if (teil === "kopf") {
      return "Kopfzeile wieder wie anfangs? Eigene Knöpfe (Programme, Projekte) gehen dort weg.";
    }
    if (teil === "a" || teil === "b") {
      return bn[teil] + " wieder wie anfangs? Die festen Blöcke kommen an ihren alten Platz und sind wieder sichtbar. Widgets bleiben.";
    }
    if (teil === "widgets") {
      return "Alle Widgets vom Start nehmen?";
    }
    if (teil === "programme") {
      return "Alle Programme wieder einblenden? Die Reihenfolge bleibt.";
    }
    return "Start und Kopfzeile der " + START_FASSUNG_NAME[fas] + "-Fassung ganz wieder wie anfangs?";
  }
  function sbTeil(id, nr, titel, erkl, inhalt, zurueck, fas) {
    var frage = startbFrage === id;
    return '<section class="startb-teil" id="startb-teil-' + id + '" aria-labelledby="startb-t-' + id + '"><div class="startb-teil-kopf"><span class="startb-nr" aria-hidden="true">' + nr + '</span><h4 class="startb-titel" id="startb-t-' + id + '" tabindex="-1">' + esc(titel) + "</h4>" + (zurueck && !frage ? '<button type="button" class="startb-teil-zurueck" data-action="startb-teil-zurueck" data-id="' + id + '">' + esc(zurueck) + "</button>" : "") + "</div>" + (erkl ? '<p class="startb-erkl">' + esc(erkl) + "</p>" : "") + inhalt + (frage ? '<div class="startb-frage-box"><p class="startb-frage">' + esc(startbFrageText(id, fas)) + '</p><div class="btn-row"><button type="button" class="btn-ghost btn-danger" data-action="startb-teil-ja" data-id="' + id + '">Ja, zurücksetzen</button><button type="button" class="btn-ghost" data-action="startb-teil-nein" data-id="' + id + '">Abbrechen</button></div></div>' : "") + "</section>";
  }
  function startbKarte(fas, lay) {
    var bn = START_BEREICH_NAME[fas];
    function bloecke(k) {
      var sicht = lay[k].filter(function(id) {
        return !lay.aus[id];
      });
      if (!sicht.length) {
        return '<span class="startb-k-leer">leer</span>';
      }
      return sicht.map(function(id) {
        var widget = id.indexOf("widget:") === 0;
        return '<span class="startb-k-block' + (widget ? " widget" : "") + '">' + esc(widget ? startName(id, lay).replace(/^Projekt: /, "") : START_NAMEN[id]) + "</span>";
      }).join("");
    }
    var kopfZahl = lay.kopf.r.filter(function(id) {
      return !lay.kopf.aus[id] && (id !== "admin" || kopfIstAdmin());
    }).length;
    return '<div class="startb-karte ' + fas + '" role="group" aria-label="Vorschau der ' + START_FASSUNG_NAME[fas] + '-Fassung"><button type="button" class="startb-k-kopf" data-action="startb-sprung" data-id="kopf"><span class="startb-nr-klein" aria-hidden="true">1</span>Kopfzeile <small>' + kopfZahl + ' Knöpfe</small></button><div class="startb-k-flaeche"><button type="button" class="startb-k-a" data-action="startb-sprung" data-id="a"><span class="startb-k-name"><span class="startb-nr-klein" aria-hidden="true">2</span>' + esc(bn.a) + "</span>" + bloecke("a") + '</button><button type="button" class="startb-k-b" data-action="startb-sprung" data-id="b"><span class="startb-k-name"><span class="startb-nr-klein" aria-hidden="true">3</span>' + esc(bn.b) + "</span>" + bloecke("b") + '</button></div><div class="startb-k-weiter"><button type="button" class="startb-k-chip" data-action="startb-sprung" data-id="widgets"><span class="startb-nr-klein" aria-hidden="true">4</span>Widget hinzufügen</button><button type="button" class="startb-k-chip" data-action="startb-sprung" data-id="programme"><span class="startb-nr-klein" aria-hidden="true">5</span>Programme</button></div></div>';
  }
  function startbInhalt() {
    var fas = startbFassung || startFassung();
    var lay = startLayout(fas);
    var bn = START_BEREICH_NAME[fas];
    var ander = fas === "handy" ? "Desktop" : "Handy";
    var ids = sortiert(zugangIds() || []);
    function bereich(k) {
      var liste = lay[k];
      return '<div class="startb-liste" role="list">' + (liste.map(function(id, i) {
        var name = startName(id, lay);
        var widget = id.indexOf("widget:") === 0;
        var aus = !!lay.aus[id];
        var knoepfe = sbKnopf("startb-hoch", id, SB_HOCH, name + " nach oben", i > 0) + sbKnopf("startb-runter", id, SB_RUNTER, name + " nach unten", i < liste.length - 1) + sbKnopf("startb-bereich", id, SB_TAUSCH, name + ": " + (fas === "handy" ? k === "a" ? "ins Seitenpanel" : "auf die Startseite" : k === "a" ? "in die rechte Spalte" : "in die linke Spalte"), true) + (widget ? sbKnopf("startb-weg", id, SB_WEG, "Widget " + name + " entfernen", true) : sbKnopf("startb-schalten", id, aus ? SB_AUGE_ZU : SB_AUGE, name + (aus ? " einblenden" : " ausblenden"), true));
        var zustand = widget ? "Widget" : aus ? "ausgeblendet" : "sichtbar";
        if (id === "programme" && !aus && ids.length) {
          zustand += ", einzeln unter 5";
        }
        return sbZeile(id, '<span class="startb-platz" aria-hidden="true">' + (i + 1) + "</span>", name, zustand, knoepfe, (aus ? "aus" : "") + (widget ? " widget" : ""));
      }).join("") || '<p class="sub startb-leer">Hier steht gerade nichts. Hol einen Block mit dem Pfeil-Knopf aus dem anderen Bereich.</p>') + "</div>";
    }
    var dazu;
    var widgetZahl = lay.a.concat(lay.b).filter(function(id) {
      return id.indexOf("widget:") === 0;
    }).length;
    if (startQuellen.stand === "laeuft" || startQuellen.stand === null) {
      dazu = '<p class="sub">Projekte werden geholt …</p>';
    } else if (startQuellen.stand !== "da" && startQuellen.stand !== "ohne") {
      dazu = '<p class="sub warn-text">Die Projekte kamen nicht an: ' + esc(startQuellen.stand) + "</p>";
    } else if (!startQuellen.liste.length) {
      dazu = '<p class="sub">Du bist noch in keinem Projekt. Widgets gibt es, sobald du eines hast.</p>';
    } else {
      var drin = {};
      lay.a.concat(lay.b).forEach(function(id) {
        drin[id] = true;
      });
      var voll = widgetZahl >= START_WIDGETS_MAX;
      dazu = '<div class="startb-dazu">' + startQuellen.liste.map(function(q) {
        var id = quelleId(q);
        var name = q.art === "projekt" ? q.name || "Projekt ohne Namen" : q.name || startName(id, lay);
        var schon = !!drin[id];
        return '<button type="button" class="startb-dazu-knopf" data-action="startb-dazu" data-id="' + esc(id) + '"' + (schon || voll ? " disabled" : "") + ">" + SB_DAZU + "<span>" + esc(name) + (schon ? "<small>ist schon da</small>" : "") + "</span></button>";
      }).join("") + "</div>" + (voll ? '<p class="sub">Mehr als ' + START_WIDGETS_MAX + " Widgets gehen nicht.</p>" : "");
    }
    if (startQuellen.fehler) {
      dazu += '<p class="sub warn-text">Die Liste deiner Projekte kam nicht an: ' + esc(startQuellen.fehler) + ". Einzelne Projekte fehlen deshalb hier.</p>";
    }
    var progAus = !!lay.aus.programme;
    var progHatAus = ids.some(function(pid) {
      return !!lay.aus["prog:" + pid];
    });
    var progInhalt = ids.length ? '<div class="startb-liste" role="list" aria-label="Programme einzeln">' + ids.map(function(pid, j) {
      var pname = Store.prog(pid).name;
      var paus = !!lay.aus["prog:" + pid];
      return sbZeile("prog:" + pid, UI.progLogo(pid, "startb-logo"), pname, paus ? "ausgeblendet" : progAus ? "Block ist aus" : "sichtbar", sbKnopf("startb-prog-hoch", "prog:" + pid, SB_HOCH, pname + " nach oben (überall)", j > 0) + sbKnopf("startb-prog-runter", "prog:" + pid, SB_RUNTER, pname + " nach unten (überall)", j < ids.length - 1) + sbKnopf("startb-schalten", "prog:" + pid, paus ? SB_AUGE_ZU : SB_AUGE, pname + (paus ? " einblenden" : " ausblenden"), true), paus ? "aus" : "");
    }).join("") + "</div>" + (progAus ? '<p class="sub warn-text startb-hinweis">Der Block „Deine Programme“ ist gerade ausgeblendet; einblenden in 2 oder 3.</p>' : "") : '<p class="sub">Du hast noch kein Programm freigeschaltet.</p>';
    var fragAlles = startbFrage === "alles";
    return '<div class="sheet-title">Start bearbeiten ' + (window.Info && Info.punkt ? Info.punkt(Info.satz("start:bearbeiten")) : "") + '</div><div class="startb-geraet ' + fas + '">' + (fas === "handy" ? SB_HANDY : SB_DESKTOP) + '<span class="startb-geraet-text"><span>Du bearbeitest</span><b>' + START_FASSUNG_NAME[fas] + '</b></span></div><p class="sheet-sub startb-fassung">Die ' + ander + "-Fassung bleibt, wie sie ist; sie stellst du am " + (fas === "handy" ? "Rechner" : "Handy") + " ein. Jede Änderung gilt sofort.</p>" + startbKarte(fas, lay) + sbTeil("kopf", 1, "Kopfzeile", "Die Knöpfe oben, von links nach rechts." + (fas === "handy" ? " Was nicht in eine Zeile passt, liegt im Knopf „Mehr“." : ""), kopfBearbeiten(fas, lay), "Zurücksetzen", fas) + sbTeil("a", 2, bn.a, fas === "handy" ? "Was du beim Öffnen siehst, von oben nach unten." : "Die breite Spalte links, von oben nach unten.", bereich("a"), "Zurücksetzen", fas) + sbTeil("b", 3, bn.b, fas === "handy" ? "Liegt im Seitenpanel, das du über „Mehr“ öffnest." : "Die schmale Spalte rechts, von oben nach unten.", bereich("b"), "Zurücksetzen", fas) + sbTeil("widgets", 4, "Widget hinzufügen", "Ein Widget zeigt Aufgaben aus deinen Projekten auf dem Start. Tippe eines an: es kommt " + (fas === "handy" ? "unten auf die Startseite" : "unten in die rechte Spalte") + ". Verschieben und entfernen kannst du es danach in 2 und 3." + (widgetZahl ? " Auf dem Start: " + widgetZahl + " von " + START_WIDGETS_MAX + "." : ""), dazu, widgetZahl ? "Alle entfernen" : "", fas) + sbTeil("programme", 5, "Programme", "Reihenfolge und Sichtbarkeit im Block „Deine Programme“. Die Reihenfolge gilt überall: beide Fassungen, Statistik, Kalender. Ein ausgeblendetes Programm zählt weiter in die große Zahl, wenn es „zählt mit“ hat.", progInhalt, progHatAus ? "Alle einblenden" : "", fas) + '<div class="startb-fuss">' + (fragAlles ? '<p class="startb-frage">' + esc(startbFrageText("alles", fas)) + '</p><div class="btn-row"><button type="button" class="btn-ghost btn-danger" data-action="startb-zurueck-ja" data-id="zurueck">Ja, alles zurücksetzen</button><button type="button" class="btn-ghost" data-action="startb-zurueck-nein" data-id="zurueck">Abbrechen</button></div>' : '<div class="einst-alle startb-alle"><button type="button" class="btn-ghost einst-alle-knopf" data-action="einst-alle" data-teil="start">Auf allen Geräten speichern</button><p class="startb-erkl einst-alle-satz">Wird auf jedem Gerät, auf dem du angemeldet bist, beim nächsten Öffnen dein Standard. Gilt für die ' + START_FASSUNG_NAME[fas] + '-Fassung.</p><p class="startb-erkl einst-alle-status" data-einst-status="start" role="status" aria-live="polite"></p></div><div class="btn-row"><button type="button" class="btn-ghost" data-action="startb-zurueck" data-id="zurueck">Alles zurücksetzen</button><button type="button" class="btn" data-action="close-sheet">Fertig</button></div>') + "</div>";
  }
  function kopfName(id, lay) {
    if (id === "admin") {
      return "Admin-Bereich";
    }
    if (id === "projekte") {
      return "Projekte";
    }
    if (id === "stempel") {
      return "Stempel";
    }
    if (id === "kassa") {
      return "Kassa";
    }
    if (id === "post") {
      return "Post";
    }
    if (id.indexOf("prog:") === 0) {
      return Store.prog(id.slice(5)).name;
    }
    return "Projekt: " + (projektName(id.slice(8), lay) || "ohne Namen");
  }
  function kopfZeichen(id, lay, klasse) {
    if (id.indexOf("prog:") === 0) {
      return UI.progLogo(id.slice(5), klasse);
    }
    if (id.indexOf("projekt:") === 0) {
      return '<span class="kopf-kuerzel' + (klasse ? " " + klasse : "") + '" aria-hidden="true">' + esc(projektKuerzel(projektName(id.slice(8), lay))) + "</span>";
    }
    var fest = id === "admin" ? adminHeaderBtn : id === "projekte" ? projekteHeaderBtn : id === "stempel" ? kopfStempelKnopf : id === "kassa" ? kopfKassaKnopf : postHeaderBtn;
    var svg = fest ? fest.querySelector("svg") : null;
    return '<span class="kopf-fest-zeichen' + (klasse ? " " + klasse : "") + '" aria-hidden="true">' + (svg ? svg.outerHTML : "") + "</span>";
  }
  function kopfIstAdmin() {
    return !!(Api.loggedIn() && Api.profile && Api.profile.is_admin);
  }
  function kopfBearbeiten(fas, lay) {
    var admin = kopfIstAdmin();
    var sichtbar = function(id) {
      if (id === "admin") {
        return admin;
      }
      if (id.indexOf("prog:") === 0) {
        return (zugangIds() || []).indexOf(id.slice(5)) >= 0;
      }
      return true;
    };
    var liste = lay.kopf.r.filter(sichtbar);
    var zeilen = liste.map(function(id, i) {
      var name = kopfName(id, lay);
      var fest = KOPF_FEST.indexOf(id) >= 0;
      var aus = !!lay.kopf.aus[id];
      var knoepfe = sbKnopf("startb-kopf-hoch", id, SB_HOCH, name + " nach links", i > 0) + sbKnopf("startb-kopf-runter", id, SB_RUNTER, name + " nach rechts", i < liste.length - 1) + (id === "projekte" ? "" : fest ? sbKnopf("startb-kopf-schalten", id, aus ? SB_AUGE_ZU : SB_AUGE, name + (aus ? " einblenden" : " ausblenden"), true) : sbKnopf("startb-kopf-weg", id, SB_WEG, name + " aus der Kopfzeile nehmen", true));
      return sbZeile(id, kopfZeichen(id, lay, "startb-logo"), name, id === "projekte" ? "immer da" : aus ? "ausgeblendet" : fas === startFassung() && kopfUeber.indexOf(id) >= 0 ? "im Knopf „Mehr“ (oben kein Platz)" : "in der Kopfzeile", knoepfe, aus ? "aus" : "");
    }).join("");
    var eigene = lay.kopf.r.filter(function(id) {
      return KOPF_FEST.indexOf(id) < 0;
    }).length;
    var voll = eigene >= KOPF_EIGENE_MAX;
    var progDazu = sortiert(zugangIds() || []).filter(function(pid) {
      return lay.kopf.r.indexOf("prog:" + pid) < 0;
    }).map(function(pid) {
      return '<button type="button" class="startb-dazu-knopf" data-action="startb-kopf-dazu" data-id="prog:' + esc(pid) + '"' + (voll ? " disabled" : "") + ">" + UI.progLogo(pid, "startb-logo") + "<span>" + esc(Store.prog(pid).name) + "</span></button>";
    }).join("");
    var projDazu = "";
    if (startQuellen.stand === "da") {
      projDazu = startQuellen.liste.filter(function(q) {
        return q.art === "projekt" && lay.kopf.r.indexOf("projekt:" + q.projekt) < 0;
      }).map(function(q) {
        return '<button type="button" class="startb-dazu-knopf" data-action="startb-kopf-dazu" data-id="projekt:' + esc(q.projekt) + '"' + (voll ? " disabled" : "") + '><span class="kopf-kuerzel startb-logo" aria-hidden="true">' + esc(projektKuerzel(q.name)) + "</span><span>" + esc(q.name || "Projekt ohne Namen") + "</span></button>";
      }).join("");
    }
    var projSatz = startQuellen.stand === "da" ? startQuellen.fehler ? '<p class="sub warn-text">Die Liste deiner Projekte kam nicht an: ' + esc(startQuellen.fehler) + "</p>" : "" : startQuellen.stand === "laeuft" || startQuellen.stand === null ? '<p class="sub">Projekte werden geholt …</p>' : startQuellen.stand === "ohne" ? '<p class="sub">Einzelne Projekte stehen hier, sobald die Projektliste geladen ist.</p>' : '<p class="sub warn-text">Die Projekte kamen nicht an: ' + esc(startQuellen.stand) + "</p>";
    return '<div class="startb-liste" role="list">' + zeilen + "</div>" + (progDazu || projDazu || projSatz ? '<h4 class="startb-titel startb-titel-klein">In die Kopfzeile</h4>' + (progDazu || projDazu ? '<div class="startb-dazu">' + progDazu + projDazu + "</div>" : "") + projSatz + (voll ? '<p class="sub">Mehr als ' + KOPF_EIGENE_MAX + " eigene Knöpfe gehen nicht.</p>" : "") : "");
  }
  function startbNach(fokus) {
    if (route() === "start") {
      startLetztesHtml = null;
      renderStart();
    }
    kopfZeichnen();
    startbNeu(fokus);
  }
  function startbTeilZurueck(lay, teil, fas) {
    if (teil === "kopf") {
      lay.kopf = {
        r: [],
        aus: {}
      };
      return;
    }
    if (teil === "widgets") {
      [ "a", "b" ].forEach(function(k) {
        lay[k] = lay[k].filter(function(x) {
          return x.indexOf("widget:") !== 0;
        });
      });
      return;
    }
    if (teil === "programme") {
      Object.keys(lay.aus).forEach(function(x) {
        if (x.indexOf("prog:") === 0) {
          delete lay.aus[x];
        }
      });
      return;
    }
    if (teil !== "a" && teil !== "b") {
      return;
    }
    var std = startStandard(fas)[teil];
    var ander = teil === "a" ? "b" : "a";
    lay[ander] = lay[ander].filter(function(x) {
      return std.indexOf(x) < 0;
    });
    var hier = lay[teil].filter(function(x) {
      return std.indexOf(x) < 0;
    });
    hier.filter(function(x) {
      return START_FEST.indexOf(x) >= 0;
    }).forEach(function(x) {
      lay[ander].push(x);
    });
    lay[teil] = std.concat(hier.filter(function(x) {
      return START_FEST.indexOf(x) < 0;
    }));
    std.forEach(function(x) {
      delete lay.aus[x];
    });
  }
  function startbAktion(a, el) {
    var id = el.getAttribute("data-id") || "";
    var fas = startbFassung || startFassung();
    var fokus = {
      a: a,
      id: id
    };
    if (a === "startb-oeffnen") {
      startbOeffnen();
      return;
    }
    if (a === "startb-kopf-geh") {
      UI.closeSheet();
      kopfGehen(id);
      return;
    }
    if (a === "startb-mp") {
      meineProgrammeSchalten(id, el.getAttribute("data-an") === "1");
      return;
    }
    if (a === "startb-zurueck") {
      startbFrage = "alles";
      startbNeu({
        a: "startb-zurueck-nein",
        id: "zurueck"
      });
      return;
    }
    if (a === "startb-zurueck-nein") {
      startbFrage = "";
      startbNeu({
        a: "startb-zurueck",
        id: "zurueck"
      });
      return;
    }
    if (a === "startb-sprung") {
      var ziel = document.getElementById("startb-teil-" + id);
      var kopfEl = document.getElementById("startb-t-" + id);
      if (ziel) {
        ziel.scrollIntoView({
          block: "start"
        });
      }
      if (kopfEl) {
        try {
          kopfEl.focus({
            preventScroll: true
          });
        } catch (e) {
          kopfEl.focus();
        }
      }
      return;
    }
    if (a === "startb-teil-zurueck") {
      startbFrage = id;
      startbNeu({
        a: "startb-teil-nein",
        id: id
      });
      return;
    }
    if (a === "startb-teil-nein") {
      startbFrage = "";
      startbNeu({
        a: "startb-teil-zurueck",
        id: id
      });
      return;
    }
    if (a === "startb-teil-ja") {
      startbFrage = "";
      startLayoutAendern(fas, function(lay) {
        startbTeilZurueck(lay, id, fas);
      });
      UI.toast(id === "widgets" ? "Die Widgets sind vom Start genommen." : id === "programme" ? "Alle Programme sind wieder eingeblendet." : (id === "kopf" ? "Die Kopfzeile" : START_BEREICH_NAME[fas][id] || "Der Bereich") + " ist wieder wie anfangs.");
      startbNach({
        a: "startb-teil-zurueck",
        id: id
      });
      return;
    }
    if (a === "startb-zurueck-ja") {
      startbFrage = "";
      startLayoutSpeicher(fas, null);
      UI.toast("Die " + START_FASSUNG_NAME[fas] + "-Fassung ist wieder wie anfangs.");
      startbNach({
        a: "startb-zurueck",
        id: "zurueck"
      });
      return;
    }
    if (a === "startb-prog-hoch" || a === "startb-prog-runter") {
      if (verschieben(id.slice(5), a === "startb-prog-hoch" ? -1 : 1)) {
        startbNach(fokus);
      }
      return;
    }
    if (a === "startb-dazu") {
      if (!startWidgetCfg(id)) {
        return;
      }
      startLayoutAendern(fas, function(lay) {
        if (lay.a.indexOf(id) >= 0 || lay.b.indexOf(id) >= 0) {
          return;
        }
        if (lay.a.concat(lay.b).filter(function(x) {
          return x.indexOf("widget:") === 0;
        }).length >= START_WIDGETS_MAX) {
          return;
        }
        lay[fas === "handy" ? "a" : "b"].push(id);
        var cfg = startWidgetCfg(id);
        var pname = cfg.art === "projekt" ? projektName(cfg.projekt, lay) : "";
        if (pname) {
          lay.pn[cfg.projekt] = pname.slice(0, START_NAME_MAX);
        }
      });
      UI.toast("Das Widget steht jetzt auf dem Start.");
      startbNach({
        a: "startb-weg",
        id: id
      });
      return;
    }
    if (a === "startb-kopf-dazu") {
      if (!kopfIdGueltig(id)) {
        return;
      }
      startLayoutAendern(fas, function(lay) {
        if (lay.kopf.r.indexOf(id) >= 0) {
          return;
        }
        if (lay.kopf.r.filter(function(x) {
          return KOPF_FEST.indexOf(x) < 0;
        }).length >= KOPF_EIGENE_MAX) {
          return;
        }
        if (id.indexOf("projekt:") === 0) {
          var n = projektName(id.slice(8), lay);
          if (n) {
            lay.pn[id.slice(8)] = n.slice(0, START_NAME_MAX);
          }
        }
        var vorFest = lay.kopf.r.findIndex(function(x) {
          return KOPF_FEST.indexOf(x) >= 0;
        });
        lay.kopf.r.splice(vorFest < 0 ? lay.kopf.r.length : vorFest, 0, id);
      });
      startbNach({
        a: "startb-kopf-weg",
        id: id
      });
      return;
    }
    startLayoutAendern(fas, function(lay) {
      var k = lay.a.indexOf(id) >= 0 ? "a" : lay.b.indexOf(id) >= 0 ? "b" : null;
      var admin = kopfIstAdmin();
      if (a === "startb-hoch" && k) {
        startVerschieben(lay[k], id, -1);
      } else if (a === "startb-runter" && k) {
        startVerschieben(lay[k], id, 1);
      } else if (a === "startb-bereich" && k) {
        var ziel2 = k === "a" ? "b" : "a";
        lay[k].splice(lay[k].indexOf(id), 1);
        lay[ziel2].push(id);
      } else if (a === "startb-schalten") {
        if (lay.aus[id]) {
          delete lay.aus[id];
        } else if (START_FEST.indexOf(id) >= 0 || id.indexOf("prog:") === 0) {
          lay.aus[id] = true;
        }
      } else if (a === "startb-weg" && k && id.indexOf("widget:") === 0) {
        lay[k].splice(lay[k].indexOf(id), 1);
      } else if (a === "startb-kopf-hoch" || a === "startb-kopf-runter") {
        startVerschieben(lay.kopf.r, id, a === "startb-kopf-hoch" ? -1 : 1, function(x) {
          if (x === "admin") {
            return admin;
          }
          if (x.indexOf("prog:") === 0) {
            return (zugangIds() || []).indexOf(x.slice(5)) >= 0;
          }
          return true;
        });
      } else if (a === "startb-kopf-schalten" && (id === "admin" || id === "post")) {
        if (lay.kopf.aus[id]) {
          delete lay.kopf.aus[id];
        } else {
          lay.kopf.aus[id] = true;
        }
      } else if (a === "startb-kopf-weg" && KOPF_FEST.indexOf(id) < 0) {
        var i = lay.kopf.r.indexOf(id);
        if (i >= 0) {
          lay.kopf.r.splice(i, 1);
        }
      }
    });
    if (a === "startb-weg" || a === "startb-kopf-weg") {
      fokus = null;
    }
    startbNach(fokus);
  }
  var kopfLeiste = document.querySelector(".topbar .header-actions");
  var kopfTopbar = document.querySelector(".topbar");
  var kopfEigene = {};
  var kopfUeber = [];
  var kopfMehrKnopf = null;
  function kopfEigenerKnopf(id, lay) {
    var name = kopfName(id, lay);
    var el = kopfEigene[id];
    if (!el) {
      el = document.createElement("button");
      el.type = "button";
      el.className = "icon-btn kopf-eigen" + (id.indexOf("prog:") === 0 ? " kopf-prog" : " kopf-projekt");
      el.setAttribute("data-kopf", id);
      kopfEigene[id] = el;
    }
    var inhalt = kopfZeichen(id, lay, "kopf-logo");
    if (el.getAttribute("data-inhalt") !== inhalt) {
      el.innerHTML = inhalt;
      el.setAttribute("data-inhalt", inhalt);
    }
    el.title = name;
    el.setAttribute("aria-label", name + " öffnen");
    return el;
  }
  var kopfMarke = document.querySelector(".topbar .brand");
  function kopfPasst() {
    var cs = getComputedStyle(kopfTopbar);
    var innen = kopfTopbar.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    var marke = kopfMarke ? kopfMarke.getBoundingClientRect().width : 0;
    var abstand = parseFloat(cs.columnGap) || 0;
    return marke + abstand + kopfLeiste.scrollWidth <= innen + .5;
  }
  function kopfZeichnen() {
    if (!kopfLeiste || !kopfTopbar) {
      return;
    }
    var darf = startBearbeitbar();
    var lay = startLayout(startFassung());
    var admin = kopfIstAdmin();
    var progs = zugangIds();
    var r = route();
    var pAktiv = /[?&]p=([0-9a-f-]{36})(?:&|$)/i.exec(location.hash || "");
    var knoten = [];
    var benutzt = {};
    var kassa = kopfKassaZeigen();
    var stempel = kopfStempelZeigen();
    lay.kopf.r.forEach(function(id) {
      var el = null, zeigen = true;
      if (id === "projekte" && kassa) {
        var kk = kopfKassa(r);
        kopfLeiste.appendChild(kk);
        knoten.push({
          id: "kassa",
          el: kk
        });
      }
      if (id === "projekte" && stempel) {
        var ks = kopfStempel(r);
        kopfLeiste.appendChild(ks);
        knoten.push({
          id: "stempel",
          el: ks
        });
      }
      if (id === "admin") {
        el = adminHeaderBtn;
        zeigen = admin && !lay.kopf.aus.admin;
      } else if (id === "projekte") {
        el = projekteHeaderBtn;
        zeigen = Api.loggedIn();
      } else if (id === "post") {
        el = postHeaderBtn;
        zeigen = !lay.kopf.aus.post;
      } else if (darf && (id.indexOf("projekt:") === 0 || progs && progs.indexOf(id.slice(5)) >= 0)) {
        el = kopfEigenerKnopf(id, lay);
        benutzt[id] = true;
        el.classList.toggle("active", id.indexOf("prog:") === 0 ? r === "programm" && projFilter === id.slice(5) : r === "projekte" && !!pAktiv && pAktiv[1].toLowerCase() === id.slice(8));
        ortMarkieren(el, el.classList.contains("active"));
      }
      if (!el) {
        return;
      }
      el.classList.toggle("hidden", !zeigen);
      kopfLeiste.appendChild(el);
      if (zeigen) {
        knoten.push({
          id: id,
          el: el
        });
      }
    });
    Object.keys(kopfEigene).forEach(function(id) {
      if (!benutzt[id]) {
        if (kopfEigene[id].parentNode) {
          kopfEigene[id].parentNode.removeChild(kopfEigene[id]);
        }
        delete kopfEigene[id];
      }
    });
    if (!kassa && kopfKassaKnopf && kopfKassaKnopf.parentNode) {
      kopfKassaKnopf.parentNode.removeChild(kopfKassaKnopf);
    }
    if (!stempel && kopfStempelKnopf && kopfStempelKnopf.parentNode) {
      kopfStempelKnopf.parentNode.removeChild(kopfStempelKnopf);
    }
    if (!kopfMehrKnopf) {
      kopfMehrKnopf = document.createElement("button");
      kopfMehrKnopf.type = "button";
      kopfMehrKnopf.className = "icon-btn kopf-mehr hidden";
      kopfMehrKnopf.setAttribute("data-kopf", "mehr");
      kopfMehrKnopf.title = "Mehr";
      kopfMehrKnopf.setAttribute("aria-label", "Weitere Knöpfe der Kopfzeile");
      kopfMehrKnopf.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/></svg>';
    }
    kopfLeiste.appendChild(kopfMehrKnopf);
    kopfPlatzMachen(knoten);
  }
  function kopfPlatzMachen(knoten) {
    kopfTopbar.classList.remove("kopf-voll");
    kopfMehrKnopf.classList.add("hidden");
    kopfUeber = [];
    if (installBtn) {
      installBtn.classList.toggle("hidden", !deferredPrompt);
    }
    if (kopfTopbar.clientWidth < KOPF_MESS_MIN) {
      return;
    }
    if (kopfMarke) {
      kopfMarke.style.flexShrink = "0";
    }
    try {
      if (kopfPasst()) {
        return;
      }
      kopfTopbar.classList.add("kopf-voll");
      if (kopfPasst()) {
        return;
      }
      kopfMehrKnopf.classList.remove("hidden");
      if (installBtn && !installBtn.classList.contains("hidden") && !kopfPasst()) {
        installBtn.classList.add("hidden");
        kopfUeber.push("install");
      }
      for (var i = knoten.length - 1; i >= 0 && !kopfPasst(); i--) {
        if (knoten[i].id === "projekte" || knoten[i].id === "post" || knoten[i].id === "kassa" || knoten[i].id === "stempel") {
          continue;
        }
        knoten[i].el.classList.add("hidden");
        kopfUeber.unshift(knoten[i].id);
      }
      for (var j = 0; j < knoten.length && !kopfPasst(); j++) {
        if (knoten[j].id !== "stempel") {
          continue;
        }
        knoten[j].el.classList.add("hidden");
        kopfUeber.push("stempel");
      }
      if (!kopfUeber.length) {
        kopfMehrKnopf.classList.add("hidden");
      }
    } finally {
      if (kopfMarke) {
        kopfMarke.style.flexShrink = "";
      }
    }
  }
  var kopfKassaKnopf = null;
  var KOPF_KASSA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.75" y="6" width="18.5" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.75"/><path d="M6.25 9.6v4.8M17.75 9.6v4.8"/></svg>';
  var KOPF_STEMPEL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.6M9.5 2.8h5M12 2.8V6M18.3 6.6l1.4-1.4"/></svg>';
  var kopfStempelKnopf = null;
  function kopfStempelZeigen() {
    try {
      return !!(Api.loggedIn() && window.Stempel && typeof Stempel.kopfZeigen === "function" && Stempel.kopfZeigen());
    } catch (e) {
      return false;
    }
  }
  function kopfStempel(r) {
    if (!kopfStempelKnopf) {
      kopfStempelKnopf = document.createElement("button");
      kopfStempelKnopf.type = "button";
      kopfStempelKnopf.id = "btn-stempel-header";
      kopfStempelKnopf.className = "icon-btn kopf-stempel";
      kopfStempelKnopf.setAttribute("data-kopf", "stempel");
      kopfStempelKnopf.title = "Stempel";
      kopfStempelKnopf.innerHTML = KOPF_STEMPEL_SVG + '<span class="kopf-punkt" aria-hidden="true"></span>';
    }
    var n = 0;
    try {
      n = Math.max(0, Number(Stempel.kopfLaeuft ? Stempel.kopfLaeuft() : 0) || 0);
    } catch (e) {
      n = 0;
    }
    kopfStempelKnopf.classList.toggle("laeuft", n > 0);
    kopfStempelKnopf.setAttribute("aria-label", n ? "Stempel: du bist eingestempelt, tippen zum Ausstempeln" : "Stempel");
    kopfStempelKnopf.title = n ? "Ausstempeln" : "Stempel";
    kopfStempelKnopf.classList.toggle("active", r === "stempel");
    ortMarkieren(kopfStempelKnopf, r === "stempel");
    kopfStempelKnopf.classList.remove("hidden");
    return kopfStempelKnopf;
  }
  function kopfKassaZeigen() {
    try {
      return !!(Api.loggedIn() && window.Kassa && typeof Kassa.kopfZeigen === "function" && Kassa.kopfZeigen());
    } catch (e) {
      return false;
    }
  }
  function kopfKassa(r) {
    if (!kopfKassaKnopf) {
      kopfKassaKnopf = document.createElement("button");
      kopfKassaKnopf.type = "button";
      kopfKassaKnopf.id = "btn-kassa-header";
      kopfKassaKnopf.className = "icon-btn has-badge kopf-kassa";
      kopfKassaKnopf.setAttribute("data-kopf", "kassa");
      kopfKassaKnopf.title = "Kassa";
      kopfKassaKnopf.innerHTML = KOPF_KASSA_SVG + '<span class="tab-badge" id="badge-kassa"></span>';
    }
    var n = 0;
    try {
      n = Math.max(0, Math.floor(Number(Kassa.kopfZahl ? Kassa.kopfZahl() : 0) || 0));
    } catch (e) {
      n = 0;
    }
    var zahl = kopfKassaKnopf.querySelector(".tab-badge");
    if (zahl) {
      zahl.textContent = n > 99 ? "99+" : String(n);
      zahl.classList.toggle("show", n > 0);
    }
    kopfKassaKnopf.setAttribute("aria-label", "Kassa" + (n ? ", " + n + (n === 1 ? " offene Unterschrift" : " offene Unterschriften") : ""));
    kopfKassaKnopf.classList.toggle("active", r === "kassa");
    ortMarkieren(kopfKassaKnopf, r === "kassa");
    kopfKassaKnopf.classList.remove("hidden");
    return kopfKassaKnopf;
  }
  function kopfGehen(id) {
    if (id === "install") {
      doInstall();
      return;
    }
    if (id === "kassa") {
      location.hash = "#/kassa";
      render();
      return;
    }
    if (id === "stempel") {
      if (window.Stempel && Stempel.schnellAus && Stempel.kopfLaeuft && Stempel.kopfLaeuft() > 0) {
        Stempel.schnellAus();
        return;
      }
      location.hash = "#/stempel";
      render();
      return;
    }
    if (id === "admin") {
      location.hash = "#/admin";
      render();
      return;
    }
    if (id === "post") {
      location.hash = "#/post";
      render();
      return;
    }
    if (id === "projekte") {
      location.hash = "#/projekte";
      render();
      return;
    }
    if (id.indexOf("prog:") === 0) {
      programmOeffnen(id.slice(5));
      return;
    }
    if (id.indexOf("projekt:") === 0 && START_UUID.test(id.slice(8))) {
      var ziel = "#/projekte?p=" + id.slice(8);
      if (location.hash === ziel) {
        render();
      } else {
        location.hash = ziel;
      }
    }
  }
  function kopfMehrZeigen() {
    var lay = startLayout(startFassung());
    var zeilen = kopfUeber.filter(function(id) {
      return id !== "install" || !!deferredPrompt;
    }).map(function(id) {
      var zeichen = id === "install" ? '<span class="kopf-fest-zeichen startb-logo" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10"/><path d="m8 10 4 4 4-4"/><path d="M5 19h14"/></svg></span>' : kopfZeichen(id, lay, "startb-logo");
      return '<button type="button" class="kopf-mehr-zeile" data-action="startb-kopf-geh" data-id="' + esc(id) + '">' + zeichen + "<span>" + esc(id === "install" ? "App installieren" : kopfName(id, lay)) + "</span></button>";
    }).join("");
    UI.openSheet('<div class="sheet-title">Mehr</div><div class="kopf-mehr-liste">' + (zeilen || '<p class="sub">Hier liegt gerade nichts.</p>') + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button></div>');
  }
  if (kopfLeiste) {
    kopfLeiste.addEventListener("click", function(ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest("[data-kopf]") : null;
      if (!b) {
        return;
      }
      var id = b.getAttribute("data-kopf");
      if (id === "mehr") {
        kopfMehrZeigen();
      } else {
        kopfGehen(id);
      }
    });
  }
  var kopfWecker = null;
  window.addEventListener("resize", function() {
    if (kopfWecker) {
      clearTimeout(kopfWecker);
    }
    kopfWecker = setTimeout(function() {
      kopfWecker = null;
      kopfZeichnen();
    }, 150);
  }, {
    passive: true
  });
  function meineProgrammeKarte() {
    if (!startBearbeitbar()) {
      return "";
    }
    var fas = startFassung();
    var lay = startLayout(fas);
    var ids = zugangIds();
    var inhalt;
    if (ids === null) {
      if (zugangFehler) {
        inhalt = '<p class="sub warn-text">Die Liste deiner Programme kam nicht an: ' + esc(zugangFehler) + "</p>";
      } else {
        inhalt = '<p class="sub">Deine Programme werden geholt …</p>';
        if (!zugangLaeuft) {
          zugangLaden(false).then(function() {
            meineProgrammeNeu(null);
            kopfZeichnen();
          });
        }
      }
    } else if (!ids.length) {
      inhalt = '<p class="sub">Für dich ist noch kein Programm freigeschaltet. Der Admin gibt jedes einzeln frei.</p>';
    } else {
      var blockAus = !!lay.aus.programme;
      var imPanel = fas === "handy" && lay.b.indexOf("programme") >= 0;
      inhalt = '<div class="mp-liste" role="list">' + sortiert(ids).map(function(pid) {
        var name = Store.prog(pid).name;
        var aus = blockAus || !!lay.aus["prog:" + pid];
        var zustand = aus ? blockAus && !lay.aus["prog:" + pid] ? "ausgeblendet (der Block „Deine Programme“ ist aus)" : "ausgeblendet" : "auf dem Start" + (imPanel ? ", im Seitenpanel „Mehr“" : "");
        return '<div class="mp-zeile' + (aus ? " aus" : "") + '" role="listitem" data-zeile="prog:' + esc(pid) + '"><button type="button" class="mp-oeffnen" data-action="open-program" data-prog="' + esc(pid) + '" title="' + esc(name) + ' öffnen">' + UI.progLogo(pid) + '<span class="mp-name"><b>' + esc(name) + "</b><small>" + esc(zustand) + '</small></span></button><button type="button" class="btn-ghost btn-small mp-schalter" data-action="startb-mp" data-id="' + esc(pid) + '" data-an="' + (aus ? "1" : "0") + '">' + (aus ? "Auf dem Start zeigen" : "Ausblenden") + "</button></div>";
      }).join("") + "</div>";
    }
    return '<div class="card pf-karte mp-karte" id="pf-meine-programme"><div class="pf-kopf"><span class="pf-icon pf-icon-programme"></span><h3>Meine Programme</h3>' + (ids && ids.length ? '<span class="pf-pille">' + ids.length + " frei</span>" : "") + (window.Info && Info.punkt ? " " + Info.punkt(Info.satz("profil:programme")) : "") + '</div><p class="sub mp-fassung">Was hier steht, gilt für die <b>' + START_FASSUNG_NAME[fas] + "-Fassung</b> deines Starts (dieser Bildschirm). Die " + (fas === "handy" ? "Desktop" : "Handy") + "-Fassung stellst du dort getrennt ein.</p>" + inhalt + "</div>";
  }
  function meineProgrammeNeu(fokus) {
    var alt = document.getElementById("pf-meine-programme");
    if (!alt) {
      return;
    }
    var tmp = document.createElement("div");
    tmp.innerHTML = meineProgrammeKarte();
    if (tmp.firstChild) {
      alt.parentNode.replaceChild(tmp.firstChild, alt);
    }
    if (fokus) {
      var el = document.querySelector('#pf-meine-programme [data-action="startb-mp"][data-id="' + fokus + '"]');
      if (el) {
        el.focus();
      }
    }
  }
  function meineProgrammeSchalten(pid, an) {
    if (!START_PROG.test(pid)) {
      return;
    }
    var fas = startFassung();
    startLayoutAendern(fas, function(lay) {
      if (an) {
        delete lay.aus["prog:" + pid];
        delete lay.aus.programme;
      } else {
        lay.aus["prog:" + pid] = true;
      }
    });
    meineProgrammeNeu(pid);
    if (route() === "start") {
      startLetztesHtml = null;
      renderStart();
    }
  }
  var EINST_MERK = "commons.einstellungen.v1.";
  var EINST_TEILE = [ "darstellung", "logo", "start.handy", "start.desktop" ];
  var einstGeholtFuer = null;
  var einstLaeuft = false;
  function einstUebernommen(konto) {
    try {
      var o = JSON.parse(localStorage.getItem(EINST_MERK + konto) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }
  function einstMerken(konto, staende, teile) {
    try {
      var o = einstUebernommen(konto);
      teile.forEach(function(t) {
        if (typeof staende[t] === "string") {
          o[t] = staende[t];
        }
      });
      localStorage.setItem(EINST_MERK + konto, JSON.stringify(o));
    } catch (e) {}
  }
  function einstZeit(x) {
    var t = typeof x === "string" ? Date.parse(x) : NaN;
    return isNaN(t) ? 0 : t;
  }
  function einstellungenHolen(erzwingen) {
    if (!Api.loggedIn() || !Api.profile || !Api.profile.id || !Api.rufLeise) {
      return;
    }
    var konto = String(Api.profile.id);
    if (!erzwingen && einstGeholtFuer === konto || einstLaeuft) {
      return;
    }
    einstGeholtFuer = konto;
    einstLaeuft = true;
    Api.rufLeise("einstellungen_lesen").then(function(j) {
      einstLaeuft = false;
      if (!Api.profile || String(Api.profile.id) !== konto) {
        return;
      }
      einstUebernehmen(konto, j);
    }, function() {
      einstLaeuft = false;
    });
  }
  function einstUebernehmen(konto, j) {
    if (!j || typeof j !== "object") {
      return;
    }
    var d = j.einstellungen, st = j.staende;
    if (!d || typeof d !== "object" || Array.isArray(d) || !st || typeof st !== "object" || Array.isArray(st)) {
      return;
    }
    var schon = einstUebernommen(konto);
    var neu = EINST_TEILE.filter(function(t) {
      return einstZeit(st[t]) > einstZeit(schon[t]);
    });
    if (!neu.length) {
      return;
    }
    var etwas = false, startNeu = false;
    if (neu.indexOf("darstellung") >= 0 && window.Darstellung && Darstellung.uebernehmen) {
      try {
        if (Darstellung.uebernehmen(d.darstellung)) {
          etwas = true;
        }
      } catch (e) {}
    }
    if (neu.indexOf("logo") >= 0 && typeof d.logo === "string" && window.Logos && Logos.setzen) {
      try {
        if (Logos.aktuell && Logos.aktuell() !== d.logo && Logos.setzen(d.logo)) {
          etwas = true;
        }
      } catch (e) {}
    }
    [ "handy", "desktop" ].forEach(function(fas) {
      if (neu.indexOf("start." + fas) < 0) {
        return;
      }
      var roh = d.start && typeof d.start === "object" ? d.start[fas] : null;
      if (!roh || typeof roh !== "object" || Array.isArray(roh)) {
        return;
      }
      if (startLayoutSpeicher(fas, startRoh(startLayoutPruefen(roh, fas)))) {
        etwas = true;
        startNeu = true;
      }
    });
    einstMerken(konto, st, neu);
    if (!etwas) {
      return;
    }
    if (startNeu) {
      kopfZeichnen();
      if (route() === "start") {
        startLetztesHtml = null;
        renderStart();
      }
    }
    if (route() === "profil") {
      renderProfil();
    }
    UI.toast("Deine Standard-Einstellungen wurden übernommen.");
  }
  function einstFuerAlle(teil, el) {
    if (!Api.loggedIn() || !Api.profile || !Api.profile.id) {
      return;
    }
    var konto = String(Api.profile.id);
    var e = {};
    var wasText = "";
    if (teil === "gestaltung") {
      if (!window.Darstellung || !Darstellung.alles) {
        return;
      }
      e.darstellung = Darstellung.alles();
      if (window.Logos && Logos.aktuell) {
        e.logo = Logos.aktuell();
      }
      wasText = "Gestaltung und Logo";
    } else if (teil === "start") {
      var fas = startbFassung || startFassung();
      e.start = {};
      e.start[fas] = startRoh(startLayout(fas));
      wasText = "Start und Kopfzeile (" + START_FASSUNG_NAME[fas] + ")";
    } else {
      return;
    }
    var box = el && el.closest ? el.closest(".einst-alle") : null;
    var status = box ? box.querySelector("[data-einst-status]") : null;
    function melden(text, neg) {
      if (status) {
        status.textContent = text;
        status.classList.toggle("neg", !!neg);
      }
    }
    el.disabled = true;
    melden("Wird gespeichert …", false);
    Api.call("einstellungen_speichern", {
      einstellungen: e
    }).then(function(j) {
      el.disabled = false;
      if (j && j.staende && j.teile) {
        einstMerken(konto, j.staende, j.teile);
      }
      melden(wasText + " gespeichert. Jedes Gerät mit deinem Konto übernimmt das beim nächsten Öffnen.", false);
      try {
        el.focus();
      } catch (f) {}
    }).catch(function(err) {
      el.disabled = false;
      var t = err && err.daten && /^Unbekannte Aktion/i.test(String(err.daten.error || "")) ? "Das kommt mit dem nächsten Stand des Servers. Auf diesem Gerät ist alles schon gespeichert." : err && err.message || "Das ging gerade nicht.";
      melden(t, true);
    });
  }
  function monatsName() {
    return UI.MONTHS[cur.m] + " " + cur.y;
  }
  function gesamtZeitraum() {
    var heute = new Date;
    var frueher = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 1800);
    return {
      von: tagText(frueher),
      bis: tagText(heute)
    };
  }
  function geldReihe(kat) {
    var reihen = kat && kat.reihen || [];
    for (var i = 0; i < reihen.length; i++) {
      if (reihen[i].art === "geld") {
        return reihen[i];
      }
    }
    return null;
  }
  function ersterTagImVerlauf(zaehlend, r, neuZeichnen) {
    var frueh = null;
    zaehlend.forEach(function(x) {
      var reihe = geldReihe(x.kat);
      if (!reihe) {
        return;
      }
      var antwort = Live.hole(x.id, "reihe", {
        schluessel: reihe.schluessel,
        von: r.von,
        bis: r.bis
      }, neuZeichnen);
      var punkte = antwort && antwort.punkte || [];
      if (!punkte.length) {
        return;
      }
      var erster = punkte[0].datum;
      if (!frueh || erster < frueh) {
        frueh = erster;
      }
    });
    return frueh ? tagLesbarKurz(frueh).replace(/\.$/, "") + (frueh.slice(0, 4) !== String((new Date).getFullYear()) ? frueh.slice(0, 4) : "") : null;
  }
  function startVerlauf(zaehlend, r, neuZeichnen) {
    if (!zaehlend.length) {
      return "";
    }
    var jeTag = {};
    var offen = 0;
    var fehler = null;
    var hatQuelle = false;
    zaehlend.forEach(function(x) {
      var reihe = geldReihe(x.kat);
      if (!reihe) {
        return;
      }
      hatQuelle = true;
      var o = {
        schluessel: reihe.schluessel,
        von: r.von,
        bis: r.bis
      };
      var antwort = Live.hole(x.id, "reihe", o, neuZeichnen);
      var stand = Live.standVon(x.id, "reihe", o);
      if (!antwort) {
        if (stand && stand !== "da" && stand !== "laeuft") {
          fehler = stand;
        } else {
          offen++;
        }
        return;
      }
      (antwort.punkte || []).forEach(function(pkt) {
        var w = Number(pkt.wert);
        if (!isFinite(w)) {
          return;
        }
        jeTag[pkt.datum] = (jeTag[pkt.datum] || 0) + w;
      });
    });
    if (!hatQuelle) {
      return "";
    }
    var kopf = '<div class="card karte-diagramm"><h3>Verlauf<span class="karte-zusatz">laufender Stand, alles</span></h3>';
    if (fehler) {
      return kopf + '<p class="sub warn-text">' + esc(datenGrund(fehler)) + "</p></div>";
    }
    if (offen) {
      return kopf + '<p class="sub">Der Verlauf wird geholt …</p></div>';
    }
    var tage = Object.keys(jeTag).sort();
    if (tage.length < 2) {
      return kopf + '<p class="sub">Für diesen Zeitraum liegt noch kein Verlauf vor.</p></div>';
    }
    var lauf = 0;
    var werte = tage.map(function(t) {
      lauf += jeTag[t];
      return lauf;
    });
    var marken = tage.map(function(t) {
      return tagLesbarKurz(t);
    });
    var texte = tage.map(function(t, ix) {
      return tagLesbarKurz(t) + " · " + wertZeigen("geld", werte[ix]);
    });
    return kopf + Charts.area(werte, marken, texte) + "</div>";
  }
  function sichtVon(prog, kat) {
    var f = kat && kat.filter || [];
    for (var i = 0; i < f.length; i++) {
      var werte = f[i].werte || [];
      if (werte.length < 2) {
        continue;
      }
      var gewaehlt = Live.filterWert(prog, f[i].schluessel);
      var gilt = gewaehlt ? werte.filter(function(w) {
        return w.wert === gewaehlt;
      })[0] : werte.filter(function(w) {
        return w.standard;
      })[0];
      if (!gilt) {
        continue;
      }
      if (gilt.eigen) {
        return null;
      }
      return {
        feld: f[i].name || "",
        name: gilt.name || ""
      };
    }
    return null;
  }
  function sichtBand(prog, kat) {
    var s = sichtVon(prog, kat);
    if (!s) {
      return "";
    }
    return '<span class="sicht-band" title="' + esc(s.feld) + ": " + esc(s.name) + '">' + esc(s.name) + "</span>";
  }
  function heuteGeld(neuZeichnen, r) {
    var h = tagText(new Date);
    var zeilen = [];
    var offen = 0;
    var fehler = 0;
    var waehrungen = {};
    sortiert(zugangIds() || []).forEach(function(id) {
      if (!zaehltMit(id)) {
        return;
      }
      var kat = Live.katalog(id);
      if (!kat) {
        offen++;
        return;
      }
      var reihe = geldReihe(kat);
      if (!reihe) {
        return;
      }
      var o = {
        schluessel: reihe.schluessel,
        von: r.von,
        bis: r.bis
      };
      var antwort = Live.hole(id, "reihe", o, neuZeichnen);
      var st = Live.standVon(id, "reihe", o);
      if (!antwort) {
        if (!st || st === "laeuft") {
          offen++;
        } else {
          fehler++;
        }
        return;
      }
      waehrungen[String(kat.waehrung || "EUR")] = true;
      var treffer = null;
      (antwort.punkte || []).forEach(function(pkt) {
        if (pkt.datum === h) {
          treffer = pkt;
        }
      });
      if (!treffer) {
        return;
      }
      var w = Number(treffer.wert);
      if (!isFinite(w)) {
        return;
      }
      zeilen.push({
        id: id,
        name: Store.prog(id).name,
        wert: w
      });
    });
    return {
      zeilen: zeilen,
      offen: offen,
      fehler: fehler,
      gemischt: Object.keys(waehrungen).length > 1
    };
  }
  var gesamtPeriode = "monat";
  var GESAMT_NAMEN = {
    heute: "Heute",
    woche: "Woche",
    monat: "Monat",
    gesamt: "Gesamt"
  };
  function gesamtErgebnisKarte(zaehlend, neuZeichnen) {
    var jetzt = new Date;
    var heute = tagText(jetzt);
    var mo = tagText(new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() - (jetzt.getDay() + 6) % 7));
    var monat = heute.slice(0, 7);
    var z = gesamtZeitraum();
    var zeilen = [], offen = 0, fehler = 0, waehrungen = {};
    (zaehlend || []).forEach(function(x) {
      var id = x.id;
      var kat = x.kat || Live.katalog(id);
      if (!kat) {
        offen++;
        return;
      }
      var reihe = geldReihe(kat);
      if (!reihe) {
        return;
      }
      var o = {
        schluessel: reihe.schluessel,
        von: z.von,
        bis: heute
      };
      var a = Live.hole(id, "reihe", o, neuZeichnen);
      if (!a) {
        var st = Live.standVon(id, "reihe", o);
        if (!st || st === "laeuft") {
          offen++;
        } else {
          fehler++;
        }
        return;
      }
      waehrungen[String(kat.waehrung || "EUR")] = true;
      var s = {
        heute: null,
        woche: null,
        monat: null,
        gesamt: null
      };
      var add = function(k, w) {
        s[k] = (s[k] === null ? 0 : s[k]) + w;
      };
      (a.punkte || []).forEach(function(p) {
        var w = Number(p && p.wert), d = String(p && p.datum || "");
        if (!isFinite(w) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
          return;
        }
        add("gesamt", w);
        if (d >= mo && d <= heute) {
          add("woche", w);
        }
        if (d.slice(0, 7) === monat) {
          add("monat", w);
        }
        if (d === heute) {
          add("heute", w);
        }
      });
      zeilen.push({
        id: id,
        name: Store.prog(id).name,
        s: s
      });
    });
    if (!zeilen.length && !offen && !fehler) {
      return "";
    }
    if (Object.keys(waehrungen).length > 1) {
      return '<div class="card gesamt-karte"><h3 class="gesamt-titel">Gesamtergebnis</h3><p class="sub">Die Programme rechnen in verschiedenen Währungen, darum wird nichts addiert.</p></div>';
    }
    var per = gesamtPeriode;
    var summe = null;
    zeilen.forEach(function(x) {
      if (x.s[per] !== null) {
        summe = (summe === null ? 0 : summe) + x.s[per];
      }
    });
    var leiste = '<div class="modus-leiste gesamt-leiste" role="group" aria-label="Zeitraum">' + Object.keys(GESAMT_NAMEN).map(function(k) {
      return '<button type="button" class="modus-knopf' + (k === per ? " active" : "") + '" aria-pressed="' + (k === per) + '" data-action="gesamt-zeit" data-wert="' + k + '">' + GESAMT_NAMEN[k] + "</button>";
    }).join("") + "</div>";
    var gross = summe === null ? '<span class="pv pv-still">–</span>' : '<span class="pv ' + (summe >= 0 ? "pos" : "neg") + '">' + esc(centVz(Math.round(summe * 100) / 100)) + "</span>";
    var rows = zeilen.filter(function(x) {
      return x.s[per] !== null;
    }).sort(function(x, y) {
      return Math.abs(y.s[per]) - Math.abs(x.s[per]);
    }).map(function(x) {
      return '<li class="gesamt-zeile"><span class="gesamt-logo">' + UI.progLogo(x.id) + '</span><span class="gesamt-name">' + esc(x.name) + '</span><span class="gesamt-wert ' + (x.s[per] >= 0 ? "pos" : "neg") + '">' + esc(centVz(Math.round(x.s[per] * 100) / 100)) + "</span></li>";
    }).join("");
    var unter = (offen ? "Wird geholt …" : "") + (fehler ? " " + fehler + (fehler === 1 ? " Programm" : " Programme") + " nicht geladen." : "");
    return '<div class="card gesamt-karte mit-info">' + infoEcke("Summe der Tagesergebnisse aller Programme, die oben „zählt mit“ tragen. Woche beginnt am Montag. Ein Strich heißt: für diesen Zeitraum hat das Programm nichts geliefert, das ist nicht null Euro. Pausierte Programme fehlen (Profil, Verbundene Programme).") + '<h3 class="gesamt-titel">Gesamtergebnis</h3>' + leiste + '<div class="gesamt-gross">' + gross + "</div>" + (rows ? '<ul class="gesamt-liste">' + rows + "</ul>" : "") + (unter ? '<p class="sub">' + esc(unter) + "</p>" : "") + "</div>";
  }
  function startKarte(x, i, alle) {
    var p = Store.prog(x.id);
    var kat = x.kat;
    var stand;
    if (Api.loggedIn() && Api.profile && (Api.profile.is_admin || Api.profile.verified)) {
      stand = "Zugang über COMMONS";
    } else {
      stand = "Zugang nach Freischaltung";
    }
    var grossWert;
    if (!kat) {
      grossWert = '<span class="pv"><span class="laedt">…</span></span>';
    } else if (x.wert === null) {
      var warum = x.stand && x.stand !== "laeuft" ? x.stand === "da" ? "Das Programm liefert diese Kennzahl gerade nicht." : datenGrund(x.stand) : null;
      grossWert = warum ? '<span class="pv pv-still" title="' + esc(warum) + '">–</span>' : '<span class="pv"><span class="laedt">…</span></span>';
    } else {
      grossWert = '<span class="pv ' + (x.geld ? x.wert >= 0 ? "pos" : "neg" : "") + '">' + esc(wertZeigen(x.haupt.art, x.wert)) + "</span>";
    }
    var neben = "";
    if (kat && x.werte) {
      var rest = sichtbareFelder(kat, Live.modus(x.id)).filter(function(f) {
        return f !== x.haupt;
      }).filter(function(f) {
        var w = x.werte[f.schluessel];
        return w !== null && w !== void 0;
      }).slice(0, 3);
      if (rest.length) {
        neben = '<div class="prog-neben">' + rest.map(function(f) {
          return '<span class="pn"><span class="pn-l">' + esc(f.name) + '</span><span class="pn-w">' + esc(kzZeigen(f, x.werte[f.schluessel])) + "</span></span>";
        }).join("") + "</div>";
      }
    }
    var an = zaehltMit(x.id);
    var schalter;
    if (!kat) {
      schalter = "";
    } else if (!x.geld) {
      schalter = '<span class="zaehl-schalter aus tot" title="' + esc(p.name) + ' liefert keine Geldzahl, also gibt es nichts zu addieren.">kein Gewinn</span>' + (designNeu() ? '<span class="start-zaehl-grund">Liefert keine Geldzahl, zählt darum nicht in die Summe.</span>' : "");
    } else {
      schalter = '<button type="button" class="zaehl-schalter' + (an ? " an" : " aus") + '" data-action="gewinn-zaehlen" data-prog="' + esc(x.id) + '" aria-pressed="' + (an ? "true" : "false") + '" title="' + (an ? "Zählt in die Summe oben. Antippen nimmt es heraus." : "Zählt nicht mit. Antippen nimmt es dazu.") + '">' + (an || designNeu() ? "zählt mit" : "zählt nicht") + "</button>";
    }
    return '<div class="card prog-card' + koppelKlasse(x.id) + '" id="progcard-' + esc(x.id) + '" data-prog="' + esc(x.id) + '"><div class="prog-kopf"><span class="zieh-griff" data-griff="' + esc(x.id) + '" title="Verschieben" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 7h8M8 12h8M8 17h8"/></svg></span><span class="prog-klick" data-action="open-program" data-prog="' + esc(x.id) + '" role="button" tabindex="0" aria-label="' + esc(p.name + ": Übersicht öffnen") + '">' + UI.progLogo(x.id) + '<div class="prog-main"><div class="row-title">' + esc(p.name) + koppelBand(x.id) + sichtBand(x.id, kat) + (kat && window.Info && Info.punkt ? " " + Info.punkt(Info.satz("start:programm")) : "") + "</div>" + (stand === "Zugang über COMMONS" ? "" : '<div class="row-sub">' + esc(stand) + "</div>") + '</div><div class="prog-right">' + grossWert + (kat && x.haupt ? '<span class="pv-l">' + esc(x.haupt.name) + "</span>" : "") + '</div></span><span class="prog-pfeile"><button type="button" class="pfeil" data-action="prog-hoch" data-prog="' + esc(x.id) + '" title="Nach oben" aria-label="Nach oben"' + (i === 0 ? " disabled" : "") + '><svg viewBox="0 0 24 24"><path d="m7 14 5-5 5 5"/></svg></button><button type="button" class="pfeil" data-action="prog-runter" data-prog="' + esc(x.id) + '" title="Nach unten" aria-label="Nach unten"' + (alle && i === alle.length - 1 ? " disabled" : "") + '><svg viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg></button></span></div>' + neben + '<div class="prog-fuss">' + schalter + '<span class="prog-knoepfe">' + progKnoepfe(x.id) + "</span></div></div>";
  }
  function progKnoepfe(id) {
    if (window.Oeffentlich && Oeffentlich.aktiv()) {
      return "";
    }
    var p = (zugangRows || []).filter(function(r) {
      return r.id === id;
    })[0];
    if (!p || !p.url) {
      return "";
    }
    return koppelKnopf(id) + '<button type="button" class="mini-btn" data-action="prog-open" data-prog="' + esc(id) + '">Öffnen</button> <button type="button" class="mini-btn" data-action="prog-code" data-prog="' + esc(id) + '" title="Anmelde-Code in den eigenen Posteingang legen">Code</button>';
  }
  function knoepfeAnhaengen() {
    if (!Api.loggedIn()) {
      return;
    }
    zugangLaden(true).then(function() {
      var fehlt = (zugangRows || []).some(function(p) {
        if (!p.url) {
          return false;
        }
        var card = document.getElementById("progcard-" + p.id);
        var platz = card && card.querySelector(".prog-knoepfe");
        return !!(platz && !platz.childElementCount);
      });
      if (fehlt) {
        startBaldZeichnen();
      }
    }).catch(function() {});
  }
  var EUR_OHNE = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  });
  function betragKarte(tage, kz) {
    var bild = betragBild(tage);
    if (!bild) {
      return "";
    }
    var summe = 0;
    (tage || []).forEach(function(t) {
      summe += Math.max(0, Number(t.betrag) || 0);
    });
    var kachel2 = kz && kz.kennzahlen ? Number(kz.kennzahlen.betrag) : NaN;
    var gleich = isFinite(kachel2) && Math.abs(kachel2 - summe) < .01;
    return '<div class="card karte-diagramm karte-betrag"><h3>Betrag je Tag' + (window.Info ? " " + Info.punkt("Der Betrag aller Buchungen, die an diesem Tag gesetzt wurden. Unten der Teil, der schon ausgewertet ist, oben drauf blau der noch offene. Nicht nach Gewinn oder Verlust gefärbt: der Balken zeigt, wie viel Geld gesetzt wurde, nicht was dabei herauskam.") : "") + "</h3>" + bild + '<p class="sub">Zusammen <b>' + EUR_OHNE.format(summe) + "</b>" + (gleich ? " · gleich der Kachel „Betrag“" : isFinite(kachel2) ? ' · <b class="neg">Kachel „Betrag“ sagt ' + EUR_OHNE.format(kachel2) + "</b>" : "") + "</p></div>";
  }
  function tagDanach(t) {
    var d = new Date(t + "T12:00:00");
    d.setDate(d.getDate() + 1);
    return tagText(d);
  }
  function reiheSatz(rr, kat) {
    if (rr.hilfe) {
      return rr.hilfe;
    }
    var k = rr.form === "balken" ? rr.art === "anzahl" ? "reihe:anzahl" : "reihe:balken" : "reihe:flaeche";
    return window.Info && Info.satz ? Info.satz(k, kat && kat.einheit) : "";
  }
  function einheitVon(art, kat) {
    if (art === "geld") {
      return kat && kat.waehrung ? String(kat.waehrung) : "EUR";
    }
    if (art === "anzahl") {
      return "Anzahl";
    }
    return "";
  }
  function tagLesbarKurz(tag) {
    var d = new Date(String(tag) + "T00:00:00");
    if (isNaN(d.getTime())) {
      return String(tag);
    }
    return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + ".";
  }
  function wertZeigen(art, w) {
    if (w === null || w === void 0 || w === "") {
      return "-";
    }
    if (art === "geld") {
      return UI.eurS0.format(Number(w) || 0);
    }
    if (art === "anzahl") {
      return String(Math.round(Number(w) || 0));
    }
    if (art === "prozent") {
      return UI.pct1o.format(Number(w) || 0) + " %";
    }
    if (art === "datum") {
      var d = new Date(String(w) + "T00:00:00");
      return isNaN(d.getTime()) ? String(w) : String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear();
    }
    return String(w);
  }
  function kzZeigen(f, w) {
    if (f && f.art === "geld" && !f.gut && w !== null && w !== void 0 && w !== "") {
      return UI.eurP.format(Number(w) || 0);
    }
    return wertZeigen(f ? f.art : "", w);
  }
  function lukeGrund(g, ersatz) {
    var bekannt = [ "ohne-adresse", "ohne-katalog", "ohne-unterschrift", "falsche-unterschrift", "nicht-erreichbar" ];
    return bekannt.indexOf(g) >= 0 ? datenGrund(g) : ersatz;
  }
  function wertKlasse(feld, w) {
    if (!feld.gut || typeof w !== "number" || w === 0) {
      return "";
    }
    var gut = feld.gut === "hoch" ? w > 0 : w < 0;
    return gut ? " pos" : " neg";
  }
  function infoEcke(k, einheit) {
    return window.Info && Info.ecke ? Info.ecke(k, einheit) : "";
  }
  function infoReihe(k, einheit) {
    return window.Info && Info.reihe ? Info.reihe(k, einheit) : "";
  }
  function ansichtUmschalter(wo) {
    return '<div class="modus-leiste ansicht-leiste mit-info"><button type="button" class="modus-knopf' + (wo === "statistik" ? " active" : "") + '" data-action="goto" data-route="statistik">Zahlen</button><button type="button" class="modus-knopf' + (wo === "verlauf" ? " active" : "") + '" data-action="goto" data-route="verlauf">Kalender</button>' + infoReihe("stat:ansicht") + "</div>";
  }
  var statSichtJe = {};
  function statSicht(prog) {
    var s = statSichtJe[prog] || {
      buchungen: true,
      tipps: true
    };
    return {
      buchungen: s.buchungen !== false,
      tipps: s.tipps !== false
    };
  }
  function artLeiste(prog, kat) {
    if (!tippsMoeglich(prog, kat)) {
      return "";
    }
    var s = statSicht(prog);
    return '<div class="modus-leiste art-leiste" role="group" aria-label="Welche Statistik zeigen"><button type="button" class="modus-knopf' + (s.buchungen ? " active" : "") + '" aria-pressed="' + s.buchungen + '" data-action="stat-sicht" data-prog="' + esc(prog) + '" data-art="buchungen">Buchung-Statistik</button><button type="button" class="modus-knopf' + (s.tipps ? " active" : "") + '" aria-pressed="' + s.tipps + '" data-action="stat-sicht" data-prog="' + esc(prog) + '" data-art="tipps">Tipps-Statistik</button></div>';
  }
  function modusLeiste(prog, kat) {
    var modi = kat.modi || [];
    if (modi.length < 2) {
      return "";
    }
    var jetzt = Live.modus(prog);
    var erklaert = modi.map(function(m) {
      return "„" + m.name + "“" + (m.hilfe ? ": " + m.hilfe : ".");
    }).join(" ") + " " + (window.Info && Info.satz ? Info.satz("stat:modus") : "");
    return '<div class="modus-leiste mit-info" role="group" aria-label="Rechenart">' + modi.map(function(m) {
      return '<button type="button" class="modus-knopf' + (m.schluessel === jetzt ? " active" : "") + '" data-action="live-modus" data-prog="' + esc(prog) + '" data-wert="' + esc(m.schluessel) + '"' + (m.hilfe ? ' title="' + esc(m.hilfe) + '"' : "") + ">" + esc(m.name) + "</button>";
    }).join("") + infoReihe(erklaert) + "</div>";
  }
  function filterLeiste(prog, kat) {
    var f = kat.filter || [];
    if (!f.length) {
      return "";
    }
    var anzahl = Live.filterAnzahl(prog);
    return '<div class="filter-leiste mit-info">' + f.map(function(x) {
      var jetzt = Live.filterWert(prog, x.schluessel);
      var werte = x.werte || [];
      var vorgabe = werte.filter(function(w) {
        return w.standard;
      })[0];
      var offen = !vorgabe;
      return '<label class="filter-feld"><span>' + esc(x.name) + '</span><select data-action="live-filter" data-prog="' + esc(prog) + '" data-f="' + esc(x.schluessel) + '">' + (offen ? '<option value=""' + (jetzt ? "" : " selected") + ">alle</option>" : "") + werte.map(function(w) {
        var an = jetzt ? w.wert === jetzt : !!w.standard;
        return '<option value="' + esc(w.wert) + '"' + (an ? " selected" : "") + ">" + esc(w.name) + "</option>";
      }).join("") + "</select></label>";
    }).join("") + (anzahl ? '<button type="button" class="btn-ghost" data-action="live-filter-weg" data-prog="' + esc(prog) + '">Filter zurücksetzen</button>' : "") + infoReihe("stat:filter") + "</div>";
  }
  function kachelnVon(kat, werte, modus) {
    var felder = sichtbareFelder(kat, modus);
    if (!felder.length) {
      return "";
    }
    return '<div class="tiles">' + felder.map(function(f) {
      return kachel(f, werte, "", kat);
    }).join("") + "</div>";
  }
  function sichtbareFelder(kat, modus) {
    return (kat.kennzahlen || []).filter(function(f) {
      return !f.modus || !modus || f.modus === modus;
    });
  }
  function hauptFeld(kat, modus) {
    var felder = sichtbareFelder(kat, modus);
    var mitGut = felder.filter(function(f) {
      return !!f.gut;
    })[0];
    return mitGut || felder[0] || null;
  }
  var ZAHL1 = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 1
  });
  function buchungenProTag(tage, r) {
    var t = (tage || []).filter(function(x) {
      return x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.datum)) && Number(x.anzahl) > 0 && (!r || (!r.von || x.datum >= r.von) && (!r.bis || x.datum <= r.bis));
    }).sort(function(a, b) {
      return a.datum < b.datum ? -1 : 1;
    });
    if (!t.length) {
      return null;
    }
    var summe = 0, meist = t[0];
    t.forEach(function(x) {
      summe += Number(x.anzahl);
      if (Number(x.anzahl) > Number(meist.anzahl)) {
        meist = x;
      }
    });
    var heute = tagText(new Date);
    var heuteDrin = !r || (!r.von || heute >= r.von) && (!r.bis || heute <= r.bis);
    var h = t.filter(function(x) {
      return x.datum === heute;
    })[0];
    return {
      tage: t.length,
      summe: summe,
      schnitt: summe / t.length,
      meist: meist,
      letzter: t[t.length - 1],
      heute: heuteDrin ? h ? Number(h.anzahl) : 0 : null
    };
  }
  function zaehltBuchungen(kat) {
    return !!kat && /buchung/i.test(String(kat.einheit || ""));
  }
  function buchungWort() {
    return "Buchungen";
  }
  function kurzTag(d) {
    return String(d).slice(8, 10) + "." + String(d).slice(5, 7) + ".";
  }
  function buchungTagKachel(kat, tage, r, laedt) {
    if (!zaehltBuchungen(kat) || !kat.kalender) {
      return "";
    }
    var k = buchungenProTag(tage, r);
    if (!k && !laedt) {
      return "";
    }
    var wort = buchungWort(kat);
    var wert = k ? "Ø " + ZAHL1.format(k.schnitt) : '<span class="laedt">…</span>';
    var unter = !k ? "" : k.heute !== null ? "heute " + k.heute : "zuletzt " + kurzTag(k.letzter.datum) + ": " + Number(k.letzter.anzahl);
    var hilfe = !k ? "Wird geholt." : "So viele " + wort + " wurden im Schnitt an einem Tag gesetzt: " + (k.tage === 1 ? "im Zeitraum wurde nur an einem Tag gesetzt, " + k.summe + (k.summe === 1 ? " Buchung." : " Buchungen.") : "alle " + k.summe + " " + wort + " im Zeitraum, geteilt durch die " + k.tage + " Tage, an denen gesetzt wurde.") + " Tage ohne " + wort + " zählen nicht mit. Am meisten am " + kurzTag(k.meist.datum) + ": " + Number(k.meist.anzahl) + ". Jeden Tag einzeln zeigt die Grafik „Buchungen je Tag“.";
    return '<div class="tile mit-info tile-schnitt"><div class="tl">' + esc(wort) + " pro Tag" + (window.Info && Info.punkt ? Info.punkt(hilfe) : "") + '</div><div class="tv">' + (k ? esc(wert) : wert) + "</div>" + (unter ? '<div class="tile-unter">' + esc(unter) + "</div>" : "") + '<span class="tile-punkt" aria-hidden="true"></span></div>';
  }
  function buchungTagZeile(kat, tage, r) {
    if (!zaehltBuchungen(kat)) {
      return "";
    }
    var k = buchungenProTag(tage, r);
    if (!k) {
      return "";
    }
    var wort = buchungWort(kat);
    return '<p class="sub">Ø <b>' + ZAHL1.format(k.schnitt) + "</b> " + (k.schnitt === 1 ? "Buchung" : esc(wort)) + " pro Tag" + (k.heute !== null ? " · heute <b>" + k.heute + "</b>" : " · zuletzt <b>" + Number(k.letzter.anzahl) + "</b> am " + kurzTag(k.letzter.datum)) + " · am meisten <b>" + Number(k.meist.anzahl) + "</b> am " + kurzTag(k.meist.datum) + " · zusammen <b>" + k.summe + "</b> an " + k.tage + (k.tage === 1 ? " Tag" : " Tagen") + "</p>";
  }
  var EUR_CENT = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  function kachelInfo(f, kat, istHaupt) {
    if (!window.Info || !Info.punkt) {
      return "";
    }
    var t = f.hilfe || Info.satz(Info.hat("kz:" + f.schluessel) ? "kz:" + f.schluessel : "kz:", kat && kat.einheit);
    var m = f.modus && kat ? (kat.modi || []).filter(function(x) {
      return x.schluessel === f.modus;
    })[0] : null;
    if (m) {
      t += " Nur bei „" + m.name + "“.";
    }
    if (istHaupt) {
      t += " Dieselbe Zahl wie groß oben.";
    }
    return Info.punkt(t);
  }
  function kachel(f, werte, extraKlasse, kat) {
    var w = werte ? werte[f.schluessel] : null;
    var leer = w === null || w === void 0;
    var laedt = leer && !werte;
    return '<div class="tile mit-info' + (extraKlasse ? " " + extraKlasse : "") + '"><div class="tl">' + esc(f.name) + kachelInfo(f, kat, extraKlasse === "tile-weit") + '</div><div class="tv' + (f.art === "text" ? " tv-text" : "") + (leer ? "" : wertKlasse(f, w)) + '">' + (laedt ? '<span class="laedt">…</span>' : esc(kzZeigen(f, w))) + '</div><span class="tile-punkt" aria-hidden="true"></span></div>';
  }
  function lukeHinweis(prog, st) {
    var name = esc(Store.prog(prog).name);
    if (!st || st === "da" || st === "laeuft") {
      return "";
    }
    if (st === "ohne-adresse") {
      return '<div class="notice">Für ' + name + " ist noch keine Daten-Adresse hinterlegt. Du trägst sie im Admin-Bereich beim Programm ein.</div>";
    }
    if (st === "nicht-verbunden") {
      return '<div class="notice warn">Dein COMMONS-Konto ist in ' + name + " noch nicht verbunden. Melde dich dort einmal über COMMONS an, dann stehen die Zahlen hier.</div>";
    }
    if (st === "ohne-unterschrift" || st === "falsche-unterschrift") {
      return '<div class="notice warn"><b>Die Antwort von ' + name + " ist nicht echt unterschrieben.</b> COMMONS zeigt sie deshalb nicht an. Entweder stimmt der Daten-Schlüssel dort nicht mit dem hier überein, oder unter dieser Adresse antwortet nicht das Programm, das antworten soll. Den richtigen Schlüssel holst du im Admin-Bereich beim Programm.</div>";
    }
    if (st === "ohne-katalog") {
      return '<div class="notice warn">' + name + " liefert noch keinen Katalog. Das Programm muss erst sagen, welche Zahlen es liefern kann; das richtet der Betreiber des Programms ein.</div>";
    }
    return '<div class="notice warn">Die Zahlen von ' + name + " sind gerade nicht erreichbar (" + esc(st) + ").</div>";
  }
  var tagesteileStand = {};
  var tagesteileGewaehlt = {};
  var EUR_CENT_VZ = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero"
  });
  var ZAHL_CENT = new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  var ZAHL_CENT_VZ = new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero"
  });
  function minusZeichen(s) {
    return String(s).replace(/^-/, "−");
  }
  function centVz(v) {
    return minusZeichen(EUR_CENT_VZ.format(Number(v) || 0));
  }
  function cent(v) {
    return minusZeichen(EUR_CENT.format(Number(v) || 0));
  }
  function euroOhne(v) {
    return minusZeichen(EUR_OHNE.format(Number(v) || 0));
  }
  function euroOhneVz(v) {
    return minusZeichen(UI.eurS0.format(Number(v) || 0));
  }
  function tagesteileTagAn(ev, x, y) {
    var huelle = ev.target && ev.target.closest ? ev.target.closest(".karte-tagesteile .chart-huelle") : null;
    if (!huelle) {
      return null;
    }
    var svg = huelle.querySelector("svg[data-tage][data-punkte]");
    var karte = huelle.closest(".karte-tagesteile");
    if (!svg || !karte) {
      return null;
    }
    var pk, tg;
    try {
      pk = JSON.parse(svg.getAttribute("data-punkte"));
      tg = JSON.parse(svg.getAttribute("data-tage"));
    } catch (e) {
      return null;
    }
    var rc = svg.getBoundingClientRect(), vb = svg.viewBox && svg.viewBox.baseVal;
    if (!rc.width || !vb || !vb.width || !pk || !pk.length) {
      return null;
    }
    var vx = (x - rc.left) / rc.width * vb.width, beste = 0, ab = Infinity;
    for (var i = 0; i < pk.length; i++) {
      var d = Math.abs(pk[i][0] - vx);
      if (d < ab) {
        ab = d;
        beste = i;
      }
    }
    return tg[beste] ? {
      prog: karte.getAttribute("data-prog"),
      tag: tg[beste],
      karte: karte
    } : null;
  }
  function tagesteileKnopf(f) {
    if (!f || tagesteileGewaehlt[f.prog] === f.tag) {
      return;
    }
    tagesteileGewaehlt[f.prog] = f.tag;
    var k = f.karte.querySelector(".ts-knopf");
    if (k) {
      k.setAttribute("data-tag", f.tag);
      k.textContent = "Buchungen vom " + tagLesbarKurz(f.tag) + " ansehen";
    }
  }
  (function() {
    if (typeof document === "undefined") {
      return;
    }
    var lang = null, langeUm = 0;
    document.addEventListener("contextmenu", function(ev) {
      var f = tagesteileTagAn(ev, ev.clientX, ev.clientY);
      if (!f) {
        return;
      }
      ev.preventDefault();
      if (Date.now() - langeUm < 900) {
        return;
      }
      tagesteileKnopf(f);
      tagesteileBlatt(f.prog, f.tag);
    });
    document.addEventListener("pointermove", function(ev) {
      if (lang && (Math.abs(ev.clientX - lang.x) > 10 || Math.abs(ev.clientY - lang.y) > 10)) {
        clearTimeout(lang.uhr);
        lang = null;
      }
      if (ev.pointerType === "mouse") {
        tagesteileKnopf(tagesteileTagAn(ev, ev.clientX, ev.clientY));
      }
    }, {
      passive: true
    });
    document.addEventListener("pointerdown", function(ev) {
      var f = tagesteileTagAn(ev, ev.clientX, ev.clientY);
      if (!f) {
        return;
      }
      tagesteileKnopf(f);
      if (ev.pointerType === "mouse") {
        return;
      }
      if (lang) {
        clearTimeout(lang.uhr);
      }
      lang = {
        x: ev.clientX,
        y: ev.clientY,
        uhr: setTimeout(function() {
          lang = null;
          langeUm = Date.now();
          tagesteileBlatt(f.prog, f.tag);
        }, 550)
      };
    }, {
      passive: true
    });
    var weg = function() {
      if (lang) {
        clearTimeout(lang.uhr);
        lang = null;
      }
    };
    document.addEventListener("pointerup", weg, {
      passive: true
    });
    document.addEventListener("pointercancel", weg, {
      passive: true
    });
  })();
  function renderKalenderLive(prog) {
    var kat = Live.katalog(prog);
    var r = Live.monat(cur.y, cur.m);
    var neuZeichnen = function() {
      if (route() === "verlauf") {
        renderKalender();
      }
    };
    if (!kat) {
      Live.katalogLaden(prog, neuZeichnen);
      return Live.katalogStand(prog) === "fehlt" ? lukeHinweis(prog, Live.katalogFehler(prog) || "ohne-katalog") : '<div class="card"><p class="sub">Die Angaben werden geholt …</p></div>';
    }
    if (!kat.kalender) {
      return '<div class="card"><h3>Kein Kalender</h3><p class="sub">' + esc(kat.name) + " hat nichts, was sich auf Tage verteilen ließe. Die Zahlen stehen unter Statistik.</p></div>";
    }
    var antwort = Live.hole(prog, "tage", {
      von: r.von,
      bis: r.bis
    }, neuZeichnen);
    var st = Live.standVon(prog, "tage", {
      von: r.von,
      bis: r.bis
    });
    var tage = antwort && antwort.tage || [];
    var jeTag = {};
    var summe = 0;
    for (var i = 0; i < tage.length; i++) {
      var t = tage[i];
      jeTag[parseInt(t.datum.slice(8), 10)] = t;
      summe += Number(t.wert) || 0;
    }
    var links = kat.kalender.fuss_links || "";
    var rechts = kat.kalender.fuss_rechts || "";
    var wertFeld = (kat.kennzahlen || []).concat(kat.reihen || []).filter(function(f) {
      return f.schluessel === kat.kalender.faerbt_nach;
    })[0];
    var wertArt = wertFeld ? wertFeld.art : "anzahl";
    var tageImMonat = new Date(cur.y, cur.m + 1, 0).getDate();
    var lead = (new Date(cur.y, cur.m, 1).getDay() + 6) % 7;
    var heute = new Date;
    var zellen = "";
    var hatFussLinks = false;
    var unpassend = [];
    var d;
    for (d = 0; d < lead; d++) {
      zellen += '<div class="cal-cell cal-empty"></div>';
    }
    for (d = 1; d <= tageImMonat; d++) {
      var info = jeTag[d];
      var cls = [ "cal-cell" ];
      var val = "";
      var wZahl = info && info.wert !== null && info.wert !== void 0 ? Number(info.wert) : NaN;
      if (isFinite(wZahl) && wZahl !== 0) {
        info = info;
        cls.push(wZahl > 0 ? "cal-pos" : "cal-neg");
        val = '<span class="cal-val">' + esc(wertArt === "geld" ? UI.numS0.format(Math.round(wZahl)) : wertZeigen(wertArt, wZahl)) + "</span>";
      }
      if (info && info.ausgewertet) {
        cls.push("cal-fertig");
      }
      if (heute.getFullYear() === cur.y && heute.getMonth() === cur.m && heute.getDate() === d) {
        cls.push("cal-today");
      }
      var punkt = "";
      if (info) {
        var pc = info.offen_anzahl > 0 ? " cal-dot-open" : info.zeit ? " cal-dot-termin" : "";
        punkt = '<span class="cal-dot' + pc + '"></span>';
      }
      var fuss = "";
      var fussL = links && window.Auswertung && Auswertung.kalenderFuss ? Auswertung.kalenderFuss(info, kat) : null;
      var fussTitel = "";
      var unpl = window.Auswertung && Auswertung.tagGeldUnplausibel ? Auswertung.tagGeldUnplausibel(info) : null;
      if (unpl) {
        unpassend.push(String(d).padStart(2, "0") + "." + String(cur.m + 1).padStart(2, "0") + ".");
        fussTitel = unpl;
      }
      if (fussL) {
        fussTitel = fussTitel ? fussTitel + ". " + fussL.titel : fussL.titel;
        hatFussLinks = fussL;
        fuss += '<span class="cal-offen" title="' + esc(fussL.titel) + '">' + esc(fussL.text) + "</span>";
      }
      if (info && rechts && info[rechts]) {
        fuss += '<span class="cal-zeit">' + esc(String(info[rechts])) + "</span>";
      }
      zellen += '<div class="' + cls.join(" ") + '" data-action="live-tag" data-prog="' + esc(prog) + '" data-tag="' + (cur.y + "-" + String(cur.m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0")) + '"' + (info && info.hinweis || fussTitel ? ' title="' + esc([ info && info.hinweis, fussTitel ].filter(Boolean).join(". ")) + '"' : "") + '><span class="cal-num">' + d + "</span>" + val + punkt + (fuss ? '<span class="cal-fuss">' + fuss + "</span>" : "") + "</div>";
    }
    var kopf = tage.length ? bigTotal(summe, wertArt) : st === "da" ? '<p class="sub" style="margin:6px 0 16px">Für diesen Zeitraum liegt nichts vor.</p>' : !st || st === "laeuft" ? '<p class="sub" style="margin:6px 0 16px">Die Tage werden geholt …</p>' : "";
    var kzMonat = tage.length ? Live.hole(prog, "kennzahlen", {
      von: r.von,
      bis: r.bis
    }, neuZeichnen) : null;
    var unpassendSatz = unpassend.length ? '<p class="sub ts-zeile ts-hinweise">Hinweise zu den Zahlen' + hinweisPunkt("Am " + unpassend.join(", ") + " steht Gewinn, aber keine gewonnene Buchung (oder mehr Gewinn als Rückfluss). Die Zahl ist älter als die Auswertung; sie wird neu gerechnet, sobald die Tafel geöffnet wird.") + "</p>" : "";
    return lukeHinweis(prog, st) + geldHinweis(prog, kzMonat) + unpassendSatz + modusLeiste(prog, kat) + filterLeiste(prog, kat) + '<div class="held mit-info kal-kopf">' + infoEcke("stat:kalender") + kopf + '</div><div class="cal-head">' + UI.WEEKDAYS.map(function(w) {
      return "<span>" + w + "</span>";
    }).join("") + '</div><div class="cal-grid">' + zellen + "</div>" + (designNeu() ? '<div class="cal-legende" role="list" aria-label="Zeichen im Kalender"><span class="cal-leg" role="listitem"><span class="cal-leg-zeichen cal-leg-daten" aria-hidden="true"></span>Einträge</span><span class="cal-leg" role="listitem"><span class="cal-leg-zeichen cal-leg-offen" aria-hidden="true"></span>noch offen</span><span class="cal-leg" role="listitem"><span class="cal-leg-zeichen cal-leg-termin" aria-hidden="true"></span>Termin</span><span class="cal-leg" role="listitem"><span class="cal-leg-vorlaeufig" aria-hidden="true">+120</span>punktiert: noch nicht ausgewertet</span></div>' : "") + (hatFussLinks ? '<p class="sub cal-fuss-erklaerung" style="margin-top:10px">Gelbe Zahl unten links: ' + esc(hatFussLinks.name) + (hatFussLinks.offen ? ", noch nicht ausgewertet. Das ist kein Gewinn; das Ergebnis des Tages ist die Zahl darüber." : ".") + "</p>" : "") + hinweiseListe(tage) + '<p class="sub" style="margin-top:12px">Tag antippen für die Einzelheiten.</p>';
  }
  function hinweiseListe(tage) {
    var mit = (tage || []).filter(function(t) {
      return t.hinweis;
    });
    if (!mit.length) {
      return "";
    }
    var zeigen = mit.slice(0, 5);
    return '<div class="card mit-info">' + infoEcke("stat:hinweise") + "<h3>Dazu gesagt</h3>" + zeigen.map(function(t) {
      var d = new Date(t.datum + "T00:00:00");
      var tag = isNaN(d.getTime()) ? t.datum : String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + ".";
      return '<div class="pk-zeile"><span class="pk-label">' + esc(tag) + "</span><span>" + esc(t.hinweis) + "</span></div>";
    }).join("") + (mit.length > zeigen.length ? '<p class="sub">Und an ' + (mit.length - zeigen.length) + " weiteren Tagen. Tippe den Tag an.</p>" : "") + "</div>";
  }
  function listeZeigen(prog, schluessel) {
    var kat = Live.katalog(prog);
    if (!kat) {
      return;
    }
    var l = (kat.listen || []).filter(function(x) {
      return x.schluessel === schluessel;
    })[0];
    if (!l) {
      return;
    }
    var r = route() === "verlauf" ? Live.monat(cur.y, cur.m) : zeitraumGrenzen();
    var erstesMal = true;
    var seiten = 1;
    var zeichnen = function() {
      var alle = [], weiter = false, laedt = false, fehlerStand = null;
      for (var s = 0; s < seiten; s++) {
        var o = {
          schluessel: schluessel,
          von: r.von,
          bis: r.bis
        };
        if (s) {
          o.seite = s;
        }
        var a = Live.hole(prog, "liste", o, zeichnen);
        if (!a) {
          var st = Live.standVon(prog, "liste", o);
          if (st && st !== "laeuft") {
            fehlerStand = st;
          } else {
            laedt = true;
          }
          break;
        }
        alle = alle.concat(Array.isArray(a.zeilen) ? a.zeilen : []);
        weiter = !!a.weiter;
        if (!weiter) {
          break;
        }
      }
      if (!erstesMal && !UI.sheetOpen()) {
        return;
      }
      erstesMal = false;
      var inhalt;
      if (!alle.length && fehlerStand) {
        inhalt = '<p class="sub">' + esc(lukeGrund(fehlerStand, "Die Liste ist gerade nicht abrufbar. Versuch es gleich noch einmal.")) + "</p>";
      } else if (!alle.length && laedt) {
        inhalt = '<p class="sub">Wird geholt …</p>';
      } else if (!alle.length) {
        inhalt = '<p class="sub">Für diesen Zeitraum steht nichts drin.</p>';
      } else {
        var spalten = l.spalten || [];
        inhalt = '<div class="tabelle-rahmen"><table class="tabelle"><thead><tr>' + spalten.map(function(c) {
          return "<th>" + esc(c.name) + "</th>";
        }).join("") + "</tr></thead><tbody>" + alle.map(function(z) {
          return "<tr>" + spalten.map(function(c) {
            return '<td class="' + (c.art === "geld" || c.art === "anzahl" || c.art === "prozent" ? "zahl" : "") + '">' + esc(wertZeigen(c.art, z[c.schluessel])) + "</td>";
          }).join("") + "</tr>";
        }).join("") + "</tbody></table></div>" + (laedt ? '<p class="sub">Wird geholt …</p>' : weiter ? '<p class="sub">' + alle.length + " Zeilen geladen, es gibt mehr.</p>" : "");
      }
      UI.openSheet('<div class="sheet-title">' + esc(l.name) + " · " + esc(zeitraumText(r)) + "</div>" + inhalt + '<div class="btn-row" style="margin-top:12px">' + (weiter && !laedt ? '<button type="button" class="btn-ghost" id="liste-mehr-knopf">Mehr laden</button>' : "") + '<button type="button" class="btn" data-action="close-sheet">Schließen</button></div>');
      var mehrK = document.getElementById("liste-mehr-knopf");
      if (mehrK) {
        mehrK.onclick = function() {
          seiten += 1;
          zeichnen();
        };
      }
    };
    zeichnen();
  }
  function renderStatistik() {
    view.innerHTML = UI.head("Statistik", "Kassen im Überblick", "") + '<div class="proj-shell"><section class="proj-main" id="stat-haupt"><div class="card"><p class="sub">Lädt …</p></div></section></div>';
    Api.projekte("kassa_uebersicht", {}).then(function(d) {
      var haupt = document.getElementById("stat-haupt");
      if (haupt) { haupt.innerHTML = statistikKarten(d); }
    }).catch(function(e) {
      var haupt = document.getElementById("stat-haupt");
      if (haupt) { haupt.innerHTML = '<div class="card"><p class="sub">' + esc(e.message || "Nicht verfügbar") + "</p></div>"; }
    });
  }
  function statistikKarten(d) {
    var k = d && d.kassen || [];
    var offen = d && d.offen_anzahl || 0;
    var html = '<div class="card"><h3>Kassen</h3><p class="sub">' + k.length + (k.length === 1 ? " Kasse" : " Kassen") + ", " + offen + " offene Abrechnungen</p></div>";
    k.forEach(function(x) {
      html += '<div class="card"><h3>' + esc(x.name) + '</h3><p class="sub">' + x.mitglieder + (x.mitglieder === 1 ? " Mitglied" : " Mitglieder") + " · Rolle: " + esc(x.rolle) + " · offen für dich: " + x.offen_meine + "</p></div>";
    });
    return html;
  }

  function renderKalender() {
    var f = projFilter;
    var titel = designNeu() ? "Statistiken" : "Kalender";
    if (Api.loggedIn() && darfZahlenSehen()) {
      f = wahlUebernehmen();
      if (!f) {
        view.innerHTML = UI.head(titel, "Kein Programm", "") + keinProgramm();
        return;
      }
      view.innerHTML = UI.head(Store.prog(f).name, titel, monthPill()) + '<div class="proj-shell">' + projRail() + '<section class="proj-main"><div class="steuer">' + ansichtUmschalter("verlauf") + "</div>" + renderKalenderLive(f) + "</section></div>";
      return;
    }
    view.innerHTML = UI.head(titel, "Ohne Konto", "") + '<div class="proj-shell">' + projRail() + '<section class="proj-main">' + gastSperre() + "</section></div>";
  }
  function openDay(d) {
    var key = cur.y + "-" + String(cur.m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    var list = Store.entries(projFilter).filter(function(e) {
      return e.date === key;
    });
    var t = Store.totals(list);
    var rows = list.length ? list.map(entryRow).join("") : '<div class="empty">Keine Einträge an diesem Tag</div>';
    UI.openSheet('<div class="sheet-title">' + d + ". " + UI.MONTHS[cur.m] + " " + cur.y + '</div><div class="sheet-sub">' + list.length + " Einträge · Ergebnis " + esc(UI.eurS.format(t.profit)) + "</div>" + rows + '<div class="btn-row" style="margin-top:14px"><button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button></div>');
  }
  function renderProfil() {
    if (!Api.loggedIn()) {
      var extra = buildExtraCards();
      view.innerHTML = UI.head("Dein Bereich", "Profil", "") + '<div class="card"><h3>Noch kein Konto</h3><p class="sub" style="margin-bottom:10px">Für Post, Chat und Anrufe brauchst du ein Konto (nur Name plus Wunschadresse).</p>' + (Api.enabled() ? '<button type="button" class="btn" data-action="account-create">Konto erstellen oder anmelden</button>' : '<p class="sub">Der Server wird gerade eingerichtet, danach geht es hier los.</p>') + "</div>" + extra;
      wireImport();
      swFassungLesen();
      standFuellen();
      return;
    }
    var teile = extraTeile();
    Social.renderProfil(teile.gestaltung + teile.app + teile.alsApp + teile.entwickler, meineProgrammeKarte(), teile);
    wireImport();
    swFassungLesen();
    standFuellen();
    return;
  }
  function fassungHolen() {
    return new Promise(function(fertig) {
      var sw = "serviceWorker" in navigator ? navigator.serviceWorker.controller : null;
      if (!sw || typeof MessageChannel === "undefined") {
        fertig(null);
        return;
      }
      var kanal = new MessageChannel;
      var wecker = setTimeout(function() {
        fertig(null);
      }, 3e3);
      kanal.port1.onmessage = function(ev) {
        clearTimeout(wecker);
        var f = ev.data && ev.data.fassung;
        fertig(typeof f === "string" && /^commons-[a-z0-9.-]{1,40}$/.test(f) ? f : null);
      };
      try {
        sw.postMessage({
          frage: "fassung"
        }, [ kanal.port2 ]);
      } catch (e) {
        clearTimeout(wecker);
        fertig(null);
      }
    });
  }
  var fassungBeimLaden = fassungHolen();
  function ladezeitKarte() {
    if (!(Api.loggedIn() && Api.profile && Api.profile.is_admin) || !Api.ladezeit) {
      return "";
    }
    var l = Api.ladezeit().sort(function(a, b) {
      return a.ab - b.ab;
    });
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
    var ms = function(x) {
      return x === null || x === void 0 ? "…" : x >= 1e3 ? (x / 1e3).toFixed(2).replace(".", ",") + " s" : x + " ms";
    };
    var start = l.filter(function(x) {
      return x.art !== "marke" && x.ab < 1e4;
    });
    var fertig = start.reduce(function(m, x) {
      return x.dauer === null ? m : Math.max(m, x.ab + x.dauer);
    }, 0);
    var steht = l.filter(function(x) {
      return x.art === "marke" && x.name === "Seite steht";
    })[0];
    var zeilen = l.slice(0, 60).map(function(x) {
      var langsam = x.dauer !== null && x.dauer >= 800;
      return '<tr class="' + (langsam ? "ldz-langsam" : "") + '"><td>' + esc(ms(x.ab)) + "</td><td>" + esc(x.art === "marke" ? "" : ms(x.dauer)) + "</td><td>" + esc(x.art === "marke" ? "■ " + x.name : x.art + ": " + (x.name || "?")) + (x.status && x.status >= 400 ? " (" + x.status + ")" : "") + "</td></tr>";
    }).join("");
    return '<div class="card ldz-karte"><h3>Ladezeit (nur für dich)</h3><p class="sub">' + esc("Leiste: Höhe " + window.innerHeight + " von " + Math.max(screen.width, screen.height) + " · oben " + Math.round(sichererOben()) + " · versetzt " + Math.max(0, leisteVersatzLetzt) + " px") + '</p><p class="sub">' + esc("Skripte bereit: " + ms(nav ? Math.round(nav.domContentLoadedEventEnd) : null) + " · Seite steht: " + ms(steht ? steht.ab : null) + " · Start-Abfragen fertig: " + ms(fertig || null) + " · " + start.length + " Abfragen in den ersten 10 s") + '</p><div class="ldz-rahmen"><table class="ldz-tabelle"><thead><tr><th>ab</th><th>dauer</th><th>was</th></tr></thead><tbody>' + zeilen + '</tbody></table></div><div class="btn-row"><button type="button" class="btn-ghost" data-action="ladezeit-auf">Aktualisieren</button><button type="button" class="btn-ghost" data-action="ladezeit-kopieren">Kopieren</button><button type="button" class="btn-ghost" data-action="ladezeit-neu">Neu laden und messen</button></div></div>';
  }
  function ladezeitText() {
    return Api.ladezeit().sort(function(a, b) {
      return a.ab - b.ab;
    }).map(function(x) {
      return x.ab + "\t" + (x.dauer === null ? "" : x.dauer) + "\t" + x.art + "\t" + x.name + "\t" + (x.status || "");
    }).join("\n");
  }
  function fassungsKarte() {
    return '<div class="card"><h3>Fassung</h3><div class="pk-zeile"><span class="pk-label">Diese Oberfläche</span><span class="mono" id="ui-fassung">wird gelesen …</span></div><div class="pk-zeile"><span class="pk-label">Im Zwischenspeicher</span><span class="mono" id="sw-fassung">wird gelesen …</span></div><div class="btn-row"><button type="button" class="btn" id="fassung-neu" data-action="fassung-neu">Neueste Fassung laden</button></div><p class="sub" id="fassung-msg" role="status" aria-live="polite"></p></div>';
  }
  function swFassungLesen() {
    var el = document.getElementById("sw-fassung");
    var ui = document.getElementById("ui-fassung");
    fassungBeimLaden.then(function(fassung) {
      if (ui) {
        ui.textContent = fassung ? fassung.replace(/^commons-/, "") : "ohne Service Worker geladen";
      }
      if (!el || !window.caches || !caches.keys) {
        return;
      }
      return caches.keys().then(function(namen) {
        var meine = namen.filter(function(k) {
          return k.indexOf("commons-") === 0;
        });
        el.textContent = meine.length ? meine.join(", ").replace(/commons-/g, "") : "keiner";
        el.classList.toggle("pos", !!fassung && meine.length === 1 && meine[0] === fassung);
        el.classList.toggle("neg", !!fassung && meine.length > 0 && meine.indexOf(fassung) < 0);
      });
    }).catch(function() {
      if (el) {
        el.textContent = "nicht lesbar";
      }
    });
  }
  var fassungLaedt = false;
  function neuesteFassungLaden() {
    var msg = document.getElementById("fassung-msg");
    var knopf = document.getElementById("fassung-neu");
    function sag(text) {
      if (msg) {
        msg.textContent = text;
      }
    }
    function frei(text) {
      fassungLaedt = false;
      if (knopf) {
        knopf.disabled = false;
      }
      sag(text);
    }
    if (fassungLaedt) {
      return;
    }
    if (navigator.onLine === false) {
      sag("Ohne Internet lässt sich keine neue Fassung laden.");
      return;
    }
    fassungLaedt = true;
    if (knopf) {
      knopf.disabled = true;
    }
    sag("Suche die neueste Fassung …");
    var server = null;
    function neuLaden(text, fassung) {
      sag(text);
      try {
        sessionStorage.setItem("commons.fassung.frisch", JSON.stringify({
          zeit: Date.now(),
          fassung: fassung || null
        }));
      } catch (e) {}
      setTimeout(function() {
        location.reload();
      }, 600);
    }
    function nameKurz(f) {
      return String(f || "").replace(/^commons-/, "");
    }
    fetch("sw.js?frisch=" + Date.now(), {
      cache: "no-store"
    }).then(function(r) {
      return r.ok ? r.text() : "";
    }).catch(function() {
      return "";
    }).then(function(text) {
      var m = /var CACHE = '(commons-[a-z0-9.-]{1,40})'/.exec(text || "");
      server = m ? m[1] : null;
      if (!server) {
        return "unbekannt";
      }
      if (!("serviceWorker" in navigator) || !navigator.serviceWorker.getRegistration) {
        return "ohne";
      }
      return navigator.serviceWorker.getRegistration().then(function(reg) {
        if (!reg) {
          return "ohne";
        }
        sag("Lade Fassung " + nameKurz(server) + " …");
        return reg.update().catch(function() {}).then(function() {
          var neu = reg.installing || reg.waiting;
          if (!neu) {
            return "mit";
          }
          return new Promise(function(fertig) {
            var wecker = setTimeout(function() {
              fertig("mit");
            }, 3e4);
            function sehen() {
              if (neu.state === "activated" || neu.state === "redundant") {
                clearTimeout(wecker);
                fertig("mit");
              }
            }
            neu.addEventListener("statechange", sehen);
            sehen();
          });
        });
      });
    }).then(function(art) {
      if (art === "unbekannt") {
        frei("Der Server ist gerade nicht erreichbar. Es wurde nichts geändert, COMMONS läuft weiter wie bisher.");
        return;
      }
      if (art === "ohne") {
        return fetch("index.html", {
          cache: "reload"
        }).then(function(r) {
          return r.ok ? r.text() : "";
        }).then(function(html) {
          var urls = [];
          String(html || "").replace(/\b(?:src|href)="((?:\.\/)?[a-z0-9_\/.-]+\.(?:js|css))"/gi, function(ganz, u) {
            urls.push(u);
            return ganz;
          });
          return Promise.all(urls.map(function(u) {
            return fetch(u, {
              cache: "reload"
            }).catch(function() {});
          }));
        }).catch(function() {}).then(function() {
          neuLaden("Wird frisch geladen …", server);
        });
      }
      return fassungHolen().then(function(jetzt) {
        if (jetzt === server) {
          neuLaden("Fassung " + nameKurz(server) + " ist geladen, die Seite startet neu …", server);
          return;
        }
        if (!jetzt) {
          neuLaden("Wird frisch geladen …", server);
          return;
        }
        frei("Auf dem Server liegt " + nameKurz(server) + ", sie ließ sich aber noch nicht laden" + (jetzt ? ". COMMONS bleibt auf " + nameKurz(jetzt) : "") + ". Bitte in ein paar Minuten noch einmal.");
      });
    }).catch(function(e) {
      frei(e && e.message ? "Das ging nicht: " + e.message : "Das ging gerade nicht. Bitte noch einmal.");
    });
  }
  setTimeout(function() {
    var f = null;
    try {
      f = JSON.parse(sessionStorage.getItem("commons.fassung.frisch") || "null");
      sessionStorage.removeItem("commons.fassung.frisch");
    } catch (e) {
      f = null;
    }
    if (!f || !(Date.now() - Number(f.zeit) < 12e4) || !window.UI || !UI.toast) {
      return;
    }
    fassungBeimLaden.then(function(jetzt) {
      function kurz(x) {
        return String(x || "").replace(/^commons-/, "");
      }
      if (f.fassung && jetzt === f.fassung) {
        UI.toast("Neueste Fassung geladen: " + kurz(jetzt) + ".");
        return;
      }
      if (!jetzt) {
        UI.toast("COMMONS wurde frisch geladen.");
        return;
      }
      UI.toast(f.fassung ? "COMMONS läuft mit " + kurz(jetzt) + ". " + kurz(f.fassung) + " ließ sich noch nicht laden." : "COMMONS läuft mit " + kurz(jetzt) + ".");
    });
  }, 1200);
  function buildExtraCards() {
    var t = extraTeile();
    return t.gestaltung + t.app + t.alsApp + t.entwickler;
  }
  function extraTeile() {
    return {
      gestaltung: window.Darstellung ? Darstellung.karte() : "",
      app: fassungsKarte() + ladezeitKarte(),
      alsApp: installKarte(),
      entwickler: Api.loggedIn() && Api.profile && (Api.profile.is_admin || Api.profile.entwickler || typeof Api.profile.entwickler === "undefined" && Api.profile.verified) ? '<div class="card"><h3>Für Entwickler</h3><p class="sub">Du hast ein eigenes Projekt und willst dort den Knopf „Mit COMMONS anmelden"? Hier legst du dir den Schlüssel dafür an. Der Admin hat dir dafür ' + (Api.profile.is_admin ? "alle Rechte" : (Api.profile.key_limit || 0) + " Schlüssel") + ' freigegeben.</p><div class="btn-row"><button type="button" class="btn-ghost" data-action="goto" data-route="entwickler">COMMONS einbauen</button></div></div>' : ""
    };
  }
  var LADEN = {
    windows: {
      datei: "COMMONS-Setup.exe",
      name: "Windows"
    },
    android: {
      datei: "COMMONS.apk",
      name: "Android"
    },
    iphone: {
      datei: "COMMONS.ipa",
      name: "iPhone"
    }
  };
  var FASSUNG_MUSTER = /^[0-9]{1,4}(\.[0-9]{1,6}){0,3}$/;
  var standVersprechen = null;
  var standZeit = 0;
  function standPruefen(roh) {
    var aus = {};
    if (!roh || typeof roh !== "object" || !roh.dateien || typeof roh.dateien !== "object") {
      return aus;
    }
    Object.keys(LADEN).forEach(function(g) {
      var e = Object.prototype.hasOwnProperty.call(roh.dateien, g) ? roh.dateien[g] : null;
      if (!e || typeof e !== "object" || e.datei !== LADEN[g].datei) {
        return;
      }
      var w = {};
      if (typeof e.groesse === "number" && Number.isSafeInteger(e.groesse) && e.groesse > 0 && e.groesse <= 4e9) {
        w.groesse = e.groesse;
      }
      if (typeof e.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.datum)) {
        var t = e.datum.split("-");
        var j = Number(t[0]), m = Number(t[1]), d = Number(t[2]);
        var probe = new Date(Date.UTC(j, m - 1, d));
        if (j >= 2020 && j <= 2100 && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d) {
          w.datum = t[2] + "." + t[1] + "." + t[0];
        }
      }
      if (typeof e.fassung === "string" && FASSUNG_MUSTER.test(e.fassung)) {
        w.fassung = e.fassung;
      }
      if (typeof e.sha256 === "string" && /^[0-9a-f]{64}$/.test(e.sha256)) {
        w.sha256 = e.sha256;
      }
      aus[g] = w;
    });
    return aus;
  }
  function standLaden() {
    var jetzt = Date.now();
    if (standVersprechen && jetzt - standZeit < 5 * 60 * 1e3) {
      return standVersprechen;
    }
    standZeit = jetzt;
    standVersprechen = (typeof fetch === "function" ? fetch("download/stand.json", {
      cache: "no-cache",
      credentials: "same-origin",
      redirect: "error"
    }) : Promise.reject(new Error("ohne fetch"))).then(function(r) {
      if (!r.ok) {
        throw new Error("nicht da");
      }
      return r.text();
    }).then(function(text) {
      if (text.length > 32768) {
        throw new Error("zu gross");
      }
      return standPruefen(JSON.parse(text));
    }).catch(function() {
      standZeit = 0;
      return {};
    });
    return standVersprechen;
  }
  function groesseText(n) {
    if (n < 1024 * 1024) {
      return Math.max(1, Math.round(n / 1024)) + " KB";
    }
    if (n < 1024 * 1024 * 1024) {
      return String(Math.round(n / 104857.6) / 10).replace(".", ",") + " MB";
    }
    return String(Math.round(n / 107374182.4) / 10).replace(".", ",") + " GB";
  }
  function standText(s) {
    var teile = [];
    if (s.fassung) {
      teile.push("Fassung " + s.fassung);
    }
    if (s.datum) {
      teile.push(s.datum);
    }
    if (s.groesse) {
      teile.push(groesseText(s.groesse));
    }
    return teile.join(" · ");
  }
  function fassungVergleich(a, b) {
    var x = String(a).split("."), y = String(b).split(".");
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var p = parseInt(x[i], 10) || 0, q = parseInt(y[i], 10) || 0;
      if (p !== q) {
        return p > q ? 1 : -1;
      }
    }
    return 0;
  }
  function appFassungHier() {
    var m = /COMMONS-(?:Windows|Android|iOS)\/([0-9]{1,4}(?:\.[0-9]{1,6}){0,3})(?![0-9.])/.exec(navigator.userAgent || "");
    return m ? m[1] : "";
  }
  function geraetHier() {
    var ua = navigator.userAgent || "";
    if (Api.huelle && Api.huelle.da) {
      return "drin";
    }
    return /iPhone|iPod/i.test(ua) ? "iphone" : /Android/i.test(ua) ? "android" : /Windows/i.test(ua) ? "windows" : /Macintosh/i.test(ua) ? "mac" : "sonst";
  }
  function standFuellen() {
    standLaden().then(function(stand) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-app-stand]"), function(el) {
        var s = stand[el.getAttribute("data-app-stand")];
        var text = s ? standText(s) : "";
        el.textContent = text;
        el.classList.toggle("app-stand-leer", !text);
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-app-sha]"), function(el) {
        var s = stand[el.getAttribute("data-app-sha")];
        var huelleEl = el.closest ? el.closest(".app-pruef") : null;
        el.textContent = s && s.sha256 ? s.sha256 : "";
        if (huelleEl) {
          huelleEl.hidden = !(s && s.sha256);
        }
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-app-vergleich]"), function(el) {
        var g = el.getAttribute("data-app-vergleich");
        var s = stand[g] || {};
        var hat = appFassungHier();
        var karte = el.closest ? el.closest(".card") : null;
        var neu = karte ? karte.querySelector("[data-app-neu]") : null;
        var satz = "";
        var neuer = false;
        if (hat && s.fassung) {
          var v = fassungVergleich(hat, s.fassung);
          satz = "Diese App: Fassung " + hat + ". Zum Laden: Fassung " + s.fassung + (s.datum ? " vom " + s.datum : "") + ". " + (v > 0 ? "Deine App ist neuer als die Datei zum Laden, nichts zu tun." : v === 0 ? "Du hast die neueste Fassung." : "Es gibt eine neuere Fassung.");
          neuer = v < 0;
        } else if (hat) {
          satz = "Diese App: Fassung " + hat + ".";
        } else if (s.fassung) {
          satz = "Zum Laden: Fassung " + s.fassung + (s.datum ? " vom " + s.datum : "") + ".";
        }
        el.textContent = satz;
        el.classList.toggle("app-stand-leer", !satz);
        if (neu) {
          neu.hidden = !neuer;
          neu.style.display = neuer ? "" : "none";
        }
      });
    });
  }
  function installKarte() {
    var g = geraetHier();
    var alle = '<button type="button" class="btn-ghost" data-action="goto" data-route="app">Alle Geräte</button>';
    var kopf = function(titel) {
      return '<div class="card pf-karte app-pf" id="pf-alsapp"><div class="pf-kopf"><span class="pf-icon pf-icon-geraet"></span><h3>' + esc(titel) + "</h3></div>";
    };
    if (g === "drin") {
      var art = Api.huelle.art === "iphone" ? "iphone" : Api.huelle.art === "android" ? "android" : "windows";
      return kopf(LADEN[art].name + "-App") + '<p class="app-stand" data-app-vergleich="' + art + '"></p><div class="btn-row">' + (art === "windows" ? '<a class="btn" data-app-neu hidden style="display:none" href="download/COMMONS-Setup.exe" download="COMMONS-Setup.exe">Neue Fassung laden</a>' : "") + alle + "</div></div>";
    }
    if (g === "windows" || g === "android") {
      return kopf("Für dieses Gerät: " + LADEN[g].name) + '<p class="app-stand" data-app-stand="' + g + '"></p><div class="btn-row"><a class="btn" href="download/' + LADEN[g].datei + '" download="' + LADEN[g].datei + '" aria-label="COMMONS für ' + LADEN[g].name + ' herunterladen">Herunterladen</a>' + alle + "</div>" + (g === "windows" ? '<p class="sub app-hinweis">Smart App Control kann neue, unsignierte Setups blockieren. Deine installierte App bleibt dann, wie sie ist.</p>' : "") + "</div>";
    }
    if (g === "iphone") {
      return kopf("Für dieses Gerät: iPhone") + '<p class="app-stand" data-app-stand="iphone"></p><div class="btn-row"><a class="btn" href="' + STORE_ADRESSE + '" target="_blank" rel="noopener">Über den COMMONS Store</a>' + alle + "</div></div>";
    }
    if (g === "mac") {
      return kopf("Für dieses Gerät: Mac") + '<p class="sub">In Safari: Menü Ablage, dann „Zum Dock hinzufügen“.</p><div class="btn-row">' + alle + "</div></div>";
    }
    return kopf("Für dieses Gerät") + '<p class="sub">Hierfür gibt es keine eigene App. Dein Browser kann COMMONS aber als App anlegen.</p><div class="btn-row"><button type="button" class="btn" data-action="install">Jetzt installieren</button>' + alle + "</div></div>";
  }
  var NUR_APP_AUF_IPHONE = false;
  function aufIphone() {
    return /iPhone|iPod/i.test(navigator.userAgent || "");
  }
  function nurAppSperre() {
    return NUR_APP_AUF_IPHONE && aufIphone() && !(Api.huelle && Api.huelle.da) && window.navigator.standalone !== true;
  }
  function lokaleWallet() {
    try {
      return !!(window.Wallet && Wallet.hatLokaleWallet && Wallet.hatLokaleWallet());
    } catch (e) {
      return false;
    }
  }
  var STORE_ADRESSE = "https://example.com/";
  var STORE = STORE_ADRESSE;
  function appKarteKopf(titel, eigen, g) {
    return '<div class="card app-karte' + (eigen ? " app-eigen" : "") + '" id="app-k-' + g + '"><div class="app-karte-kopf"><h3>' + esc(titel) + "</h3>" + (eigen ? '<span class="app-hier">Dieses Gerät</span>' : "") + "</div>" + (LADEN[g] ? '<p class="app-stand" data-app-stand="' + g + '"></p>' : "");
  }
  function appSchritte(eigen, inhalt) {
    return eigen ? inhalt : '<details class="app-mehr"><summary>So geht es</summary>' + inhalt + "</details>";
  }
  function appPruefsumme(g) {
    return '<details class="app-pruef" hidden><summary>Prüfsumme (SHA-256)</summary><p class="sub">Stimmt sie mit der geladenen Datei überein, kam die Datei unverändert an.</p><code class="mono app-sha" data-app-sha="' + g + '"></code></details>';
  }
  var OHNE_LADEN = '<p class="sub">Laden geht im Browser: öffne COMMONS dort und tippe im Profil auf „Alle Geräte“.</p>';
  function appKarteIphone(eigen) {
    var alsApp = window.navigator.standalone === true;
    return appKarteKopf("iPhone", eigen, "iphone") + '<p class="sub">Die eigene iPhone-App installiert der COMMONS Store, mit deiner kostenlosen Apple-ID.</p><div class="btn-row"><a class="btn" href="' + STORE_ADRESSE + '" target="_blank" rel="noopener">Über den COMMONS Store</a></div>' + (alsApp ? '<p class="sub">COMMONS liegt schon als App auf deinem Home-Bildschirm.</p>' : appSchritte(eigen, '<p class="sub app-weg">Ohne PC: COMMONS kommt aus Safari als eigene App auf deinen Home-Bildschirm, mit Symbol, im Vollbild und mit Mitteilungen.</p><ol class="app-schritte"><li>Unten in Safari auf Teilen tippen (das Quadrat mit dem Pfeil).</li><li>„Zum Home-Bildschirm“ wählen, dann „Hinzufügen“.</li><li>COMMONS vom Home-Bildschirm öffnen und dort einmal anmelden.</li></ol>')) + "</div>";
  }
  function appKarteWindows(eigen, ohneLaden) {
    return appKarteKopf("Windows", eigen, "windows") + '<p class="sub">Ein eigenes Programm mit Startmenü, eigenem Fenster und Symbol unten rechts.</p>' + (ohneLaden ? OHNE_LADEN : '<div class="btn-row"><a class="btn" href="download/COMMONS-Setup.exe" download="COMMONS-Setup.exe" aria-label="COMMONS für Windows herunterladen">Herunterladen</a></div>') + '<p class="sub app-hinweis">Windows kann neue, unsignierte Setups mit Smart App Control blockieren („Eine Anwendungssteuerungsrichtlinie hat diese Datei blockiert“). Dann bleibt deine installierte App, wie sie ist.</p>' + appSchritte(eigen, '<ol class="app-schritte"><li>„Herunterladen“ tippen.</li><li>Die Datei öffnen. Fragt Windows nach: „Weitere Informationen“, dann „Trotzdem ausführen“.</li><li>„Installieren“, dann „Fertig“.</li></ol><p class="sub">In der App meldest du dich einmal an. Im Browser bleibt alles, wie es ist.</p>') + (ohneLaden ? "" : appPruefsumme("windows")) + "</div>";
  }
  function appKarteAndroid(eigen, ohneLaden) {
    var store = '<p class="sub app-weg">Oder mit dem COMMONS Store: er installiert und aktualisiert alle Apps von COMMONS, ohne Play Store und ohne Konto.</p><ol class="app-schritte"><li>„COMMONS Store laden“ tippen und die Datei öffnen.</li><li>Android fragt, ob der Browser Apps installieren darf: erlauben, dann „Installieren“.</li><li>Den COMMONS Store öffnen und bei COMMONS auf „Installieren“ tippen. Beim ersten Mal fragt Android noch einmal, diesmal für den Store.</li></ol>' + (ohneLaden ? "" : '<div class="btn-row"><a class="btn-ghost" href="' + STORE + 'download/COMMONS-Store.apk" download="COMMONS-Store.apk">COMMONS Store laden</a><a class="btn-ghost" href="' + STORE + '">Store ansehen</a></div>') + '<p class="sub app-weg">Ohne App geht es auch: in Chrome wird COMMONS zur App auf dem Startbildschirm, mit Benachrichtigungen auch bei geschlossener App.</p>' + (ohneLaden ? "" : '<div class="btn-row"><button type="button" class="btn-ghost" data-action="install">In Chrome installieren</button></div>');
    return appKarteKopf("Android", eigen, "android") + '<p class="sub">COMMONS als eigene App, mit Benachrichtigungen, solange sie im Hintergrund läuft.</p>' + (ohneLaden ? OHNE_LADEN : '<div class="btn-row"><a class="btn" href="download/COMMONS.apk" download="COMMONS.apk" aria-label="COMMONS für Android herunterladen">Herunterladen</a></div>') + appSchritte(eigen, '<ol class="app-schritte"><li>„Herunterladen“ tippen und die Datei öffnen.</li><li>Android fragt, ob der Browser Apps installieren darf: erlauben, dann „Installieren“.</li><li>COMMONS öffnen und einmal anmelden.</li></ol>' + store) + (ohneLaden ? "" : appPruefsumme("android")) + "</div>";
  }
  function appKarteMac(eigen) {
    return appKarteKopf("Mac", eigen, "mac") + '<p class="sub">In Safari: Menü Ablage, dann „Zum Dock hinzufügen“. Danach liegt COMMONS als App im Dock.</p></div>';
  }
  function renderAppLaden(gesperrt) {
    var geraet = geraetHier();
    var drin = geraet === "drin";
    var art = drin ? Api.huelle.art === "iphone" ? "iphone" : Api.huelle.art === "android" ? "android" : "windows" : "";
    var ohneLaden = drin && art !== "windows";
    var html = UI.head("COMMONS", "App laden", "");
    if (gesperrt) {
      html += '<div class="notice"><b>Auf dem iPhone läuft COMMONS nur als App.</b> Im Browser-Tab ist es hier gesperrt; die COMMONS-App oder COMMONS vom Home-Bildschirm gehen.<ol style="margin:8px 0 0;padding-left:20px"><li>Lade unten die App, oder tippe in Safari auf Teilen und „Zum Home-Bildschirm“.</li><li>Öffne COMMONS von dort und melde dich mit deinem Zugangscode an.</li></ol></div>';
      if (lokaleWallet()) {
        html += '<div class="card"><h3>Deine Wallet liegt noch hier in Safari</h3><p class="sub">Bevor du umziehst: lege den Tresor auf dein Konto oder schreib dir deine zwölf Wörter auf. In der App schaltest du sie dann mit deinem Wallet-Passwort frei oder setzt die Wörter ein.</p><div class="btn-row"><button type="button" class="btn-ghost" data-action="goto" data-route="wallet">Zur Wallet</button></div></div>';
      }
    }
    var karte = {
      windows: function(e) {
        return appKarteWindows(e, ohneLaden);
      },
      android: function(e) {
        return appKarteAndroid(e, ohneLaden);
      },
      iphone: function(e) {
        return appKarteIphone(e);
      },
      mac: function(e) {
        return appKarteMac(e);
      }
    };
    var reihe = [ "windows", "android", "iphone", "mac" ];
    var oben = "";
    if (drin) {
      html += '<div class="card app-karte app-eigen"><div class="app-karte-kopf"><h3>Du nutzt schon die App</h3><span class="app-hier">Dieses Gerät</span></div><p class="sub">' + (art === "iphone" ? "Das ist die iPhone-App." : art === "android" ? "Das ist die Android-App." : "Das ist die Windows-App.") + ' Neue Fassungen von COMMONS kommen darin von selbst.</p><p class="app-stand" data-app-vergleich="' + art + '"></p>' + (art === "windows" ? '<div class="btn-row"><a class="btn" data-app-neu hidden style="display:none" href="download/COMMONS-Setup.exe" download="COMMONS-Setup.exe">Neue Fassung laden</a></div>' : "") + "</div>";
    } else if (karte[geraet]) {
      oben = geraet;
      html += karte[geraet](true);
    } else {
      html += '<div class="card app-karte app-eigen"><div class="app-karte-kopf"><h3>Dieses Gerät</h3></div><p class="sub">Hierfür gibt es keine eigene App. Dein Browser kann COMMONS aber als App anlegen.</p><div class="btn-row"><button type="button" class="btn" data-action="install">Jetzt installieren</button></div></div>';
    }
    if (!gesperrt) {
      html += '<h2 class="app-andere-titel">Andere Geräte</h2><div class="app-andere">' + reihe.filter(function(g) {
        return g !== oben;
      }).map(function(g) {
        return karte[g](false);
      }).join("") + "</div>";
    } else {
      html += '<div class="card"><h3>Abmelden</h3><div class="btn-row"><button type="button" class="btn-ghost btn-danger" data-action="profil-logout">Abmelden</button></div></div>';
    }
    view.innerHTML = '<div class="app-seite">' + html + "</div>";
    standFuellen();
  }
  function wireImport() {
    var fileInput = document.getElementById("import-file");
    if (fileInput) {
      fileInput.addEventListener("change", function() {
        var f = fileInput.files && fileInput.files[0];
        if (!f) {
          return;
        }
        var reader = new FileReader;
        reader.onload = function() {
          var msg = document.getElementById("data-msg");
          try {
            Store.importJson(String(reader.result));
            if (msg) {
              msg.textContent = "Import erfolgreich.";
            }
            setTimeout(render, 600);
          } catch (e) {
            if (msg) {
              msg.textContent = "Import fehlgeschlagen: " + e.message;
            }
          }
        };
        reader.readAsText(f);
      });
    }
  }
  function exportData() {
    var blob = new Blob([ Store.exportJson() ], {
      type: "application/json"
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "commons-daten.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() {
      URL.revokeObjectURL(a.href);
    }, 5e3);
  }
  window.addEventListener("beforeinstallprompt", function(e) {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.classList.remove("hidden");
    kopfZeichnen();
  });
  window.addEventListener("appinstalled", function() {
    deferredPrompt = null;
    installBtn.classList.add("hidden");
    kopfZeichnen();
  });
  function doInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function() {
        deferredPrompt = null;
        installBtn.classList.add("hidden");
        kopfZeichnen();
      });
    } else {
      UI.openSheet('<div class="sheet-title">App installieren</div><div class="sheet-sub">Falls kein Knopf erscheint, geht es so:</div><div class="mail-body">Windows (Edge oder Chrome): Installieren-Symbol rechts in der Adressleiste anklicken.\n\nAndroid (Chrome): Menü mit drei Punkten, dann App installieren.\n\niPhone (Safari): Teilen-Symbol, dann Zum Home-Bildschirm.</div><div class="btn-row" style="margin-top:14px"><button type="button" class="btn-ghost" data-action="close-sheet">Schließen</button></div>');
    }
  }
  installBtn.addEventListener("click", doInstall);
  if (postHeaderBtn) {
    postHeaderBtn.addEventListener("click", function() {
      location.hash = "#/post";
      render();
    });
  }
  if (adminHeaderBtn) {
    adminHeaderBtn.addEventListener("click", function() {
      location.hash = "#/admin";
      render();
    });
  }
  var zentraleWecker = null;
  var zentraleKassa = {
    daten: null,
    am: 0,
    laeuft: false,
    fehler: null
  };
  var zentraleKassaWarte = null;
  var ZEN_AUS = "commons.zentrale.aus.v1.";
  var ZEN_TEILE = [ [ "schnell", "Schnellknöpfe" ], [ "offen", "Jetzt offen" ], [ "zahlen", "Zahlen" ], [ "woche", "Meine Woche" ], [ "team", "Team jetzt" ], [ "gruppen", "Gruppen" ], [ "fristen", "Nächste Fristen" ], [ "programme", "Programme" ], [ "projekte", "Projekte" ], [ "kassen", "Kassen" ], [ "verlauf", "Zuletzt geöffnet" ] ];
  var zenAusNotfall = null, zenBearbeiten = false;
  function zenAus() {
    var roh = null;
    try {
      roh = localStorage.getItem(ZEN_AUS + (Api.profile && Api.profile.id ? Api.profile.id : "ohne"));
    } catch (e) {
      roh = null;
    }
    var l;
    try {
      l = roh === null ? zenAusNotfall || [] : JSON.parse(roh);
    } catch (e) {
      l = [];
    }
    return Array.isArray(l) ? l.filter(function(x) {
      return ZEN_TEILE.some(function(t) {
        return t[0] === x;
      });
    }) : [];
  }
  function zenAusUmschalten(id) {
    if (!ZEN_TEILE.some(function(t) {
      return t[0] === id;
    })) {
      return;
    }
    var l = zenAus();
    var i = l.indexOf(id);
    if (i >= 0) {
      l.splice(i, 1);
    } else {
      l.push(id);
    }
    zenAusNotfall = l;
    try {
      localStorage.setItem(ZEN_AUS + (Api.profile && Api.profile.id ? Api.profile.id : "ohne"), JSON.stringify(l));
    } catch (e) {}
    renderZentrale();
  }
  var ZEN_SYMBOL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.4 20.3 7.2v9.6L12 21.6 3.7 16.8V7.2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path class="zen-strahl" d="M12 12V6.4A5.6 5.6 0 0 1 17.26 10.08Z" fill="currentColor" stroke="none" opacity=".38"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="1" opacity=".45"/><path d="M12 12V6.4M12 12l4.85 2.8M12 12l-4.85 2.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><circle cx="12" cy="6.4" r="1.6" fill="currentColor" stroke="none"/><circle cx="16.85" cy="14.8" r="1.6" fill="currentColor" stroke="none"/><circle cx="7.15" cy="14.8" r="1.6" fill="currentColor" stroke="none"/></svg>';
  function zentraleBald() {
    if (zentraleWecker) {
      return;
    }
    zentraleWecker = setTimeout(function() {
      zentraleWecker = null;
      if (route() !== "zentrale" || UI.sheetOpen()) {
        return;
      }
      renderZentrale();
    }, 80);
  }
  function zentraleKassaHolen(erzwingen) {
    var k = zentraleKassa;
    if (k.laeuft || !Api.loggedIn() || !Api.projekte) {
      return;
    }
    if (!erzwingen && k.daten && Date.now() - k.am < 6e4) {
      return;
    }
    k.laeuft = true;
    Api.projekte("kassa_gesamt", {}).then(function(j) {
      k.laeuft = false;
      k.daten = j;
      k.am = Date.now();
      k.fehler = null;
      zentraleBald();
    }, function(e) {
      k.laeuft = false;
      k.am = Date.now();
      k.fehler = e && e.message || "nicht erreichbar";
      zentraleBald();
    });
  }
  function zentraleNeu() {
    zentraleKassaHolen(true);
    if (window.Stempel && Stempel.zentraleLaden) {
      Stempel.zentraleLaden(zentraleBald, true);
    }
    if (window.Aufgaben && Aufgaben.zentraleLaden) {
      Aufgaben.zentraleLaden(zentraleBald, true);
    }
    if (window.Live && Live.veralten) {
      try {
        Live.veralten();
      } catch (e) {}
    }
    if (Api.refreshMe) {
      Api.refreshMe().then(zentraleBald, zentraleBald);
    }
    UI.toast("Wird aufgefrischt …");
    zentraleBald();
  }
  function zLaedt(n) {
    var z = "";
    for (var i = 0; i < (n || 2); i++) {
      z += '<div class="zen-zeile zen-laedt" aria-hidden="true"><span class="laedt">…</span><span class="laedt">…</span></div>';
    }
    return '<div class="zen-laedt-gruppe" role="status"><span class="sr-only">Wird geholt</span>' + z + "</div>";
  }
  function zKopf(titel, id, rechts) {
    return '<div class="zen-kopf"><h2 class="spalten-titel zen-titel" id="' + id + '">' + esc(titel) + "</h2>" + (rechts || "") + "</div>";
  }
  function zentraleKarte() {
    var cnt = Api.counts || {};
    var post = Number(cnt.post) || 0, chat = Number(cnt.chat) || 0;
    var unt = window.Kassa && Kassa.kopfZahl ? Number(Kassa.kopfZahl()) || 0 : 0;
    var az = window.Aufgaben && Aufgaben.zentrale ? Aufgaben.zentrale() : null;
    var auf = az && typeof az.offenMir === "number" ? az.offenMir : null;
    var offen = post + chat + unt + (auf || 0);
    return '<button type="button" class="card zen-start-karte" data-action="goto" data-route="zentrale" aria-label="' + esc("Kommandozentrale öffnen, " + (offen ? offen + " offene Dinge" : "nichts offen")) + '"><span class="zen-start-zeichen" aria-hidden="true">' + ZEN_SYMBOL + '</span><span class="zen-start-text"><span class="zen-start-name">Kommandozentrale</span><span class="zen-start-sub">' + esc("Alles auf einen Blick: Gruppen, Aufgaben, Stempel, Kassen, Programme") + '</span></span><span class="zen-start-zahl' + (offen ? " an" : "") + '">' + (offen ? esc(String(offen)) + '<span class="zen-start-zahl-wort"> offen</span>' : esc("ruhig")) + "</span></button>";
  }
  function renderZentrale() {
    var view2 = document.getElementById("view");
    if (!view2) {
      return;
    }
    if (!Api.loggedIn()) {
      renderStart();
      return;
    }
    zentraleKassaHolen(false);
    if (window.Stempel && Stempel.zentraleLaden) {
      Stempel.zentraleLaden(zentraleBald, false);
    }
    if (window.Aufgaben && Aufgaben.zentraleLaden) {
      Aufgaben.zentraleLaden(zentraleBald, false);
    }
    var cnt = Api.counts || {};
    var post = Number(cnt.post) || 0, chat = Number(cnt.chat) || 0;
    var unt = window.Kassa && Kassa.kopfZahl ? Number(Kassa.kopfZahl()) || 0 : null;
    var az = window.Aufgaben && Aufgaben.zentrale ? Aufgaben.zentrale() : null;
    var tz = window.Termine && Termine.zaehlen ? Termine.zaehlen() : null;
    var sz = window.Stempel && Stempel.zentrale ? Stempel.zentrale() : null;
    if (tz === null && window.Termine && Termine.widget) {
      try {
        Termine.widget(zentraleBald, false);
      } catch (e) {}
    }
    var name = Api.profile && Api.profile.name ? String(Api.profile.name).split(" ")[0] : "";
    var schonDa = view2.innerHTML.indexOf("zen-seite") >= 0;
    var DA = schonDa ? ' data-auftritt="1"' : "";
    function kachel2(titel, wert, unter, ziel, an, laedt) {
      return '<button type="button" class="card zen-kachel' + (an ? " an" : "") + '"' + DA + ' data-action="zentrale-geh" data-hash="' + esc(ziel) + '"><span class="zen-kachel-titel">' + esc(titel) + '</span><span class="zen-kachel-wert">' + (laedt ? '<span class="laedt">…</span>' : esc(String(wert))) + '</span><span class="zen-kachel-unter">' + esc(unter) + "</span></button>";
    }
    var offenHtml = '<section class="zen-teil" aria-labelledby="zen-g-offen">' + zKopf("Jetzt offen", "zen-g-offen") + '<div class="zen-kacheln">' + kachel2("Post", post, post === 1 ? "Brief ungelesen" : "Briefe ungelesen", "#/post", post > 0) + kachel2("Chat", chat, chat === 1 ? "Nachricht ungelesen" : "Nachrichten ungelesen", "#/chat", chat > 0) + kachel2("Aufgaben", az && typeof az.offenMir === "number" ? az.offenMir : 0, az && !az.laedt ? "für dich offen" + (az.offenMir ? " · in " + az.projekte.filter(function(x) {
      return x.offen_meine > 0;
    }).length + " Projekt" + (az.projekte.filter(function(x) {
      return x.offen_meine > 0;
    }).length === 1 ? "" : "en") : "") : "für dich offen", "#/projekte", !!(az && az.offenMir), !az || az.laedt) + kachel2("Unterschriften", unt === null ? 0 : unt, "warten in der Kassa", "#/kassa", !!unt, unt === null) + kachel2("Termine", tz ? tz.heute : 0, tz && tz.woche ? "fällig · " + tz.woche + " diese Woche" : "fällig", "#/kalender", !!(tz && tz.heute), !tz) + kachel2("Stempel", sz && !sz.laedt ? sz.laeuft : 0, sz && sz.laeuft ? "eingestempelt" : "nicht eingestempelt", "#/stempel", !!(sz && sz.laeuft), !sz || sz.laedt) + "</div></section>";
    var ids = zugangIds() || [];
    if (!ids.length && zugang === null && Api.loggedIn()) {
      zugangLaden(false);
    }
    var r = gesamtZeitraum();
    var zahlenL = ids.map(function(id) {
      return startZahlen(id, r, zentraleBald);
    });
    var geldL = zahlenL.filter(function(x) {
      return x.geld && zaehltMit(x.id);
    });
    var geldFertig = geldL.every(function(x) {
      return x.wert !== null || !x.kat && x.stand && x.stand !== "laeuft";
    });
    var gesamt = geldL.reduce(function(s2, x) {
      return s2 + (x.wert || 0);
    }, 0);
    var hg = heuteGeld(zentraleBald, r);
    var hgWert = hg && hg.zeilen.length && !hg.gemischt ? hg.zeilen.reduce(function(s2, z) {
      return s2 + z.wert;
    }, 0) : null;
    var kd0 = zentraleKassa.daten, su0 = kd0 && kd0.summen ? kd0.summen : null;
    var zahlenHtml = '<section class="zen-teil" aria-labelledby="zen-g-zahlen">' + zKopf("Zahlen", "zen-g-zahlen") + '<div class="zen-kacheln zen-kacheln-klein">' + kachel2("Gesamtstand", geldL.length ? UI.eurS.format(gesamt) : "–", geldL.length ? "aus " + geldL.length + (geldL.length === 1 ? " Programm" : " Programmen") + ", seit Beginn" : "kein Programm mit Geld", "#/statistik", geldL.length > 0 && gesamt > 0, ids.length > 0 && geldL.length > 0 && !geldFertig) + kachel2("Heute", hgWert === null ? hg && hg.offen ? "…" : "–" : UI.eurS.format(hgWert), hgWert === null ? hg && hg.offen ? "wird geholt" : "noch keine Zahl" : "Ergebnis heute", "#/statistik", hgWert !== null && hgWert > 0, !!(hg && hg.offen && hgWert === null)) + kachel2("Diese Woche", tz ? tz.woche : 0, "Termine", "#/kalender", !!(tz && tz.woche), !tz) + kachel2("Dein Anteil", su0 ? UI.eurS.format(cent0(su0.anteil_monat_cent) / 100).replace(/^\+/, "") : "…", "im " + monatWort(), "#/kassa?g=ich", !!(su0 && cent0(su0.anteil_monat_cent) > 0), !su0) + "</div></section>";
    var fr = window.Aufgaben && Aufgaben.fristen ? Aufgaben.fristen(5) : null;
    var fristHtml = '<section class="zen-teil" aria-labelledby="zen-g-frist">' + zKopf("Nächste Fristen", "zen-g-frist", '<button type="button" class="mini-btn" data-action="zentrale-geh" data-hash="#/projekte">Alle Aufgaben</button>');
    if (fr === null) {
      fristHtml += zLaedt(2);
    } else if (!fr.length) {
      fristHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Keine offene Aufgabe mit Frist. Gut so.</p></div>';
    } else {
      fristHtml += '<div class="card karte-liste zen-liste"' + DA + ">" + fr.map(function(f) {
        return '<button type="button" class="zen-zeile zen-frist' + (f.ueberfaellig ? " ueber" : "") + '" data-action="zentrale-geh" data-hash="' + esc("#/projekte?p=" + f.projekt) + '"><span class="zen-frist-tag' + (f.ueberfaellig ? " ueber" : "") + '">' + esc(f.wann) + '</span><span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(f.titel) + '</span><span class="zen-zeile-sub">' + esc(f.projekt_name || "Projekt") + "</span></span>" + (f.ueberfaellig ? '<span class="zen-zeile-wert warnt">überfällig</span>' : "") + "</button>";
      }).join("") + "</div>";
    }
    fristHtml += "</section>";
    var SCHNELL_Z = [ [ "#/projekte", "Aufgabe geben" ], [ "#/stempel", "Einstempeln" ], [ "#/post", "Post schreiben" ], [ "#/kassa", "Abrechnen" ], [ "#/kalender", "Termin" ] ];
    var schnellHtml = '<div class="zen-schnell" role="group" aria-label="Schnell">' + SCHNELL_Z.map(function(x) {
      return '<button type="button" class="btn-ghost zen-schnell-knopf" data-action="zentrale-geh" data-hash="' + x[0] + '">' + esc(x[1]) + "</button>";
    }).join("") + "</div>";
    var EURO_Z = new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: "EUR"
    });
    var euroZ = function(c) {
      return EURO_Z.format((Number(c) || 0) / 100);
    };
    var UHR_Z = new Intl.DateTimeFormat("de-AT", {
      timeZone: "Europe/Vienna",
      hour: "2-digit",
      minute: "2-digit"
    });
    var grHtml = '<section class="zen-teil" aria-labelledby="zen-g-gruppen">' + zKopf("Gruppen", "zen-g-gruppen", '<button type="button" class="mini-btn" data-action="zentrale-geh" data-hash="#/stempel">Stempel</button>');
    if (!sz || sz.laedt) {
      grHtml += zLaedt(2);
    } else if (sz.fehler) {
      grHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Die Gruppen ließen sich gerade nicht laden. „Auffrischen“ versucht es noch einmal.</p></div>';
    } else if (!sz.gruppen.length) {
      grHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Noch keine Gruppe. Tippe in „Stempel“ oder „Projekte“ auf ein Programm, dann ist deine Gruppe da.</p></div>';
    } else {
      var projJe = {};
      (az && az.projekte || []).forEach(function(pj) {
        if (pj && pj.id) {
          projJe[pj.id] = pj;
        }
      });
      var kd1 = zentraleKassa.daten;
      var ROLLE_Z = {
        inhaber: "Inhaber",
        chef: "Chef",
        mitarbeiter: "Mitarbeiter"
      };
      var teil = function(titel, wert, unter, ziel, an) {
        return '<button type="button" class="zen-gruppe-teil' + (an ? " an" : "") + '" data-action="zentrale-geh" data-hash="' + esc(ziel) + '"><span class="zen-gruppe-teil-titel">' + esc(titel) + '</span><span class="zen-gruppe-teil-wert">' + esc(wert) + '</span><span class="zen-gruppe-teil-unter">' + esc(unter) + "</span></button>";
      };
      grHtml += '<div class="zen-gruppen">' + sz.gruppen.slice(0, 12).map(function(g) {
        if (!g || !START_UUID.test(String(g.projekt || ""))) {
          return "";
        }
        var pj = projJe[g.projekt] || null;
        var chefG = g.rolle === "inhaber" || g.rolle === "chef";
        var aufN = pj ? Number(pj.offen_meine) || 0 : null;
        var team = chefG && Array.isArray(g.team) ? g.team : null;
        var daN = team ? team.filter(function(t) {
          return t && t.offen_seit;
        }).length : 0;
        var kid = window.Kassa && Kassa.zuProgramm && g.programm ? Kassa.zuProgramm(g.programm) : null;
        if (kid === void 0 && !zentraleKassaWarte) {
          zentraleKassaWarte = setTimeout(function() {
            zentraleKassaWarte = null;
            zentraleBald();
          }, 1500);
        }
        var kx = kid && kd1 && Array.isArray(kd1.kassen) ? kd1.kassen.filter(function(x) {
          return x && x.id === kid;
        })[0] : null;
        var seit = g.offen_seit && isFinite(Date.parse(g.offen_seit)) ? UHR_Z.format(new Date(Date.parse(g.offen_seit))) : "";
        var mitgl = pj ? Number(pj.mitglieder) || 0 : team ? team.length : 0;
        var sub = (ROLLE_Z[g.rolle] || "") + (g.inhaber_name && g.rolle !== "inhaber" ? " · Inhaber " + g.inhaber_name : "") + (mitgl ? " · " + mitgl + (mitgl === 1 ? " Person" : " Personen") : "");
        return '<div class="card zen-gruppe"' + DA + '><button type="button" class="zen-gruppe-kopf" data-action="zentrale-geh" data-hash="' + esc("#/stempel?p=" + g.projekt) + '">' + (g.programm && UI.progLogo ? UI.progLogo(g.programm, "zen-logo") : '<span class="zen-punkt" aria-hidden="true"></span>') + '<span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(g.name || "Gruppe") + '</span><span class="zen-zeile-sub">' + esc(sub) + '</span></span></button><div class="zen-gruppe-teile">' + teil("Aufgaben", aufN === null ? az && !az.laedt ? "–" : "…" : String(aufN), aufN === null && az && !az.laedt ? "öffnen" : "für dich offen", "#/projekte?p=" + g.projekt, !!aufN) + (team ? teil("Stempel", daN + " von " + team.length, "eingestempelt", "#/stempel?p=" + g.projekt, daN > 0) : teil("Stempel", g.offen_seit ? "läuft" : "aus", g.offen_seit ? "seit " + seit : "nicht eingestempelt", "#/stempel?p=" + g.projekt, !!g.offen_seit)) + (kid === void 0 ? teil("Kassa", "…", "wird geholt", "#/kassa", false) : kid ? teil("Kassa", kx ? euroZ(kx.offen_cent) : "…", kx && Number(kx.offen_cent) > 0 ? "warten auf Unterschrift" : "nichts offen", "#/kassa?k=" + kid, !!(kx && Number(kx.offen_cent) > 0)) : teil("Kassa", "–", g.programm ? "noch keine Kassa" : "ohne Programm", "#/kassa", false)) + "</div></div>";
      }).join("") + "</div>";
    }
    grHtml += "</section>";
    var dauerZ = function(m) {
      m = Math.max(0, Math.round(Number(m) || 0));
      return m < 60 ? m + " min" : Math.floor(m / 60) + ":" + ("0" + m % 60).slice(-2) + " h";
    };
    var chefGruppen = sz && !sz.laedt ? sz.gruppen.filter(function(g) {
      return g && Array.isArray(g.team) && START_UUID.test(String(g.projekt || ""));
    }) : [];
    var teamHtml = "";
    if (chefGruppen.length) {
      var ich0 = Api.profile && Api.profile.id ? String(Api.profile.id).toLowerCase() : "";
      var da = [], ohneBericht = [];
      chefGruppen.forEach(function(g) {
        g.team.forEach(function(t) {
          if (!t || t.person === ich0) {
            return;
          }
          if (t.offen_seit) {
            da.push({
              t: t,
              g: g
            });
          } else if (!t.bericht_heute && (Number(t.heute_min) || 0) > 0) {
            ohneBericht.push({
              t: t,
              g: g
            });
          }
        });
      });
      var leute = chefGruppen.reduce(function(s2, g) {
        return s2 + g.team.filter(function(t) {
          return t && t.person !== ich0;
        }).length;
      }, 0);
      teamHtml = '<section class="zen-teil" aria-labelledby="zen-g-team">' + zKopf("Team jetzt" + (leute ? " (" + da.length + " von " + leute + " da)" : ""), "zen-g-team", '<button type="button" class="mini-btn" data-action="zentrale-geh" data-hash="#/stempel">Stempel</button>');
      if (!da.length && !ohneBericht.length) {
        teamHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Gerade ist niemand aus deinen Teams eingestempelt.</p></div>';
      } else {
        teamHtml += '<div class="card karte-liste zen-liste"' + DA + ">" + da.slice(0, 20).map(function(x) {
          var seit = x.t.offen_seit && isFinite(Date.parse(x.t.offen_seit)) ? UHR_Z.format(new Date(Date.parse(x.t.offen_seit))) : "";
          return '<button type="button" class="zen-zeile" data-action="zentrale-geh" data-hash="' + esc("#/stempel?p=" + x.g.projekt) + '">' + UI.avatar(x.t.name || "?") + '<span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(x.t.name || "Gelöschtes Konto") + '</span><span class="zen-zeile-sub">' + esc((x.g.name || "Gruppe") + " · seit " + seit + (x.t.bericht_heute ? " · Bericht da" : "")) + '</span></span><span class="zen-zeile-wert pos">' + esc(dauerZ(x.t.heute_min)) + "</span></button>";
        }).join("") + ohneBericht.slice(0, 10).map(function(x) {
          return '<button type="button" class="zen-zeile" data-action="zentrale-geh" data-hash="' + esc("#/stempel?p=" + x.g.projekt) + '">' + UI.avatar(x.t.name || "?") + '<span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(x.t.name || "Gelöschtes Konto") + '</span><span class="zen-zeile-sub">' + esc((x.g.name || "Gruppe") + " · heute " + dauerZ(x.t.heute_min) + " gestempelt") + '</span></span><span class="zen-zeile-wert warnt">kein Bericht</span></button>';
        }).join("") + "</div>";
      }
      teamHtml += "</section>";
    }
    var wocheHtml = "";
    if (sz && !sz.laedt && !sz.fehler && sz.gruppen.length) {
      var su7 = 0, suH = 0;
      sz.gruppen.forEach(function(g) {
        su7 += Number(g.woche_min) || 0;
        suH += Number(g.heute_min) || 0;
      });
      wocheHtml = '<section class="zen-teil" aria-labelledby="zen-g-woche">' + zKopf("Meine Woche", "zen-g-woche") + '<div class="zen-kacheln zen-kacheln-klein">' + kachel2("Heute", dauerZ(suH), sz.laeuft ? "läuft gerade" : "gestempelt", "#/stempel", !!sz.laeuft) + kachel2("7 Tage", dauerZ(su7), "in " + sz.gruppen.length + (sz.gruppen.length === 1 ? " Gruppe" : " Gruppen"), "#/stempel", false) + kachel2("Berichte heute", sz.gruppen.filter(function(g) {
        return g.bericht_heute;
      }).length + " von " + sz.gruppen.length, "geschrieben", "#/stempel", sz.gruppen.every(function(g) {
        return g.bericht_heute;
      })) + "</div></section>";
    }
    var progHtml = '<section class="zen-teil" aria-labelledby="zen-g-prog">' + zKopf("Programme", "zen-g-prog");
    if (!ids.length) {
      progHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Noch kein Programm verbunden.</p></div>';
    } else {
      progHtml += '<div class="card karte-liste zen-liste"' + DA + ">" + ids.map(function(id) {
        var p = Store.prog(id);
        var z = startZahlen(id, r, zentraleBald);
        var wert = z.wert === null || z.wert === void 0 || !isFinite(z.wert) ? null : z.wert;
        var unter = !z.kat ? z.stand && z.stand !== "laeuft" ? "gerade nicht erreichbar" : "wird geholt" : z.haupt ? z.haupt.name || "Gesamt" : "verbunden";
        var zahl = wert === null ? !z.kat && z.stand && z.stand !== "laeuft" ? "–" : '<span class="laedt">…</span>' : esc(z.geld ? UI.eurS.format(wert) : String(wert));
        return '<button type="button" class="zen-zeile zen-prog" data-action="open-program" data-prog="' + esc(id) + '">' + (UI.progLogo ? UI.progLogo(id, "zen-logo") : "") + '<span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(p.name) + '</span><span class="zen-zeile-sub">' + esc(unter) + '</span></span><span class="zen-zeile-wert' + (wert === null ? "" : wert >= 0 ? " pos" : " neg") + '">' + zahl + "</span></button>";
      }).join("") + "</div>";
    }
    progHtml += "</section>";
    var projHtml = '<section class="zen-teil" aria-labelledby="zen-g-proj">' + zKopf("Projekte" + (az && !az.laedt && az.projekte.length ? " (" + az.projekte.length + ")" : ""), "zen-g-proj", '<button type="button" class="mini-btn" data-action="zentrale-geh" data-hash="#/projekte">Alle</button>');
    if (!az || az.laedt) {
      projHtml += zLaedt(2);
    } else if (az.fehler) {
      projHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Die Projekte ließen sich gerade nicht laden. „Auffrischen“ versucht es noch einmal.</p></div>';
    } else if (!az.projekte.length) {
      projHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Noch kein Projekt. Tippe in „Projekte“ auf ein Programm, dann ist dein Raum da.</p></div>';
    } else {
      projHtml += '<div class="card karte-liste zen-liste"' + DA + ">" + az.projekte.slice(0, 12).map(function(pj) {
        var n = Number(pj.offen_meine) || 0;
        return '<button type="button" class="zen-zeile" data-action="zentrale-geh" data-hash="' + esc("#/projekte?p=" + pj.id) + '">' + (pj.programm && UI.progLogo ? UI.progLogo(pj.programm, "zen-logo") : '<span class="zen-punkt" aria-hidden="true"></span>') + '<span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(pj.name) + '</span><span class="zen-zeile-sub">' + esc((Number(pj.mitglieder) || 0) + ((Number(pj.mitglieder) || 0) === 1 ? " Person" : " Personen")) + '</span></span><span class="zen-zeile-wert' + (n ? " warnt" : "") + '">' + esc(n ? n + (n === 1 ? " Aufgabe" : " Aufgaben") + " für dich" : "nichts für dich") + "</span></button>";
      }).join("") + "</div>";
    }
    projHtml += "</section>";
    var kd = zentraleKassa.daten;
    var kasHtml = '<section class="zen-teil" aria-labelledby="zen-g-kassa">' + zKopf("Kassen", "zen-g-kassa", '<button type="button" class="mini-btn" data-action="zentrale-geh" data-hash="#/kassa?g=ich">Übersicht</button>');
    if (!kd) {
      kasHtml += zentraleKassa.fehler ? '<div class="card zen-leer"' + DA + '><p class="sub">Die Kassen ließen sich gerade nicht laden.</p></div>' : zLaedt(2);
    } else {
      var su = kd.summen || {};
      var EURO_OHNE = new Intl.NumberFormat("de-DE", {
        style: "currency",
        currency: "EUR"
      });
      var euro = function(c) {
        return EURO_OHNE.format((Number(c) || 0) / 100);
      };
      kasHtml += '<div class="zen-kacheln zen-kacheln-klein">' + kachel2("Kassen", Number(su.kassen) || 0, "aktiv", "#/kassa", false) + kachel2("Ausgezahlt", euro(su.ausgezahlt_cent), "von allen unterschrieben", "#/kassa?g=ich", false) + kachel2("Dein Anteil", euro(su.anteil_erhalten_cent), "erhalten", "#/kassa?g=ich", false) + kachel2("Wartet", euro(su.offen_cent), "auf Unterschrift", "#/kassa?g=ich", Number(su.offen_cent) > 0) + "</div>";
      var kl = Array.isArray(kd.kassen) ? kd.kassen.filter(function(x) {
        return x && !x.archiviert;
      }) : [];
      if (kl.length) {
        kasHtml += '<div class="card karte-liste zen-liste"' + DA + ">" + kl.slice(0, 8).map(function(x) {
          var ziel = x.mitglied ? "#/kassa?k=" + x.id : "#/kassa?g=ich";
          return '<button type="button" class="zen-zeile" data-action="zentrale-geh" data-hash="' + esc(ziel) + '">' + (x.programm && UI.progLogo ? UI.progLogo(x.programm, "zen-logo") : '<span class="zen-punkt" aria-hidden="true"></span>') + '<span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(x.name) + '</span><span class="zen-zeile-sub">' + esc("ausgezahlt " + euro(x.ausgezahlt_cent) + (Number(x.offen_cent) > 0 ? " · " + euro(x.offen_cent) + " warten" : "")) + '</span></span><span class="zen-zeile-wert">' + esc(x.anteil ? euro(x.anteil.erhalten_cent) : "") + "</span></button>";
        }).join("") + "</div>";
      }
    }
    kasHtml += "</section>";
    var zl = zuletztLesen();
    var verHtml = '<section class="zen-teil" aria-labelledby="zen-g-verlauf">' + zKopf("Zuletzt geöffnet", "zen-g-verlauf", zl.length ? '<button type="button" class="mini-btn" data-action="zuletzt-alle-weg">Verlauf löschen</button>' : "");
    if (!zl.length) {
      verHtml += '<div class="card zen-leer"' + DA + '><p class="sub">Noch nichts. Was du in COMMONS öffnest, steht hier, nur auf diesem Gerät.</p></div>';
    } else {
      verHtml += '<div class="card karte-liste zen-liste"' + DA + ">" + zl.slice(0, 15).map(function(e) {
        return '<div class="zen-zeile zen-verlauf"><button type="button" class="zen-verlauf-link" data-action="zentrale-geh" data-hash="' + esc(e.h) + '"><span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(e.t) + '</span><span class="zen-zeile-sub">' + esc((e.k ? e.k + " · " : "") + zeitKurz(e.am)) + '</span></span></button><button type="button" class="mini-btn zen-weg" data-action="zuletzt-weg" data-hash="' + esc(e.h) + '" aria-label="' + esc(e.t + " aus dem Verlauf nehmen") + '">×</button></div>';
      }).join("") + "</div>";
    }
    verHtml += '<p class="sub zen-fuss">Das Sicherheitsprotokoll (Anmeldungen, Geräte, zweiter Faktor) bleibt bewusst stehen, damit du siehst, ob jemand Fremdes in deinem Konto war. <button type="button" class="mini-btn n-schlicht" data-action="goto" data-route="profil">Im Profil ansehen</button></p></section>';
    var kopf = '<div class="kicker zen-kicker"><span class="zen-symbol" aria-hidden="true">' + ZEN_SYMBOL + "</span>" + esc("Alles auf einen Blick" + (name ? ", " + name : "")) + '</div><div class="page-head-row"><h1 class="page-title">Kommandozentrale</h1><div class="zen-kopf-knoepfe"><button type="button" class="btn-ghost" data-action="zentrale-bearbeiten" aria-pressed="' + (zenBearbeiten ? "true" : "false") + '">' + (zenBearbeiten ? "Fertig" : "Bearbeiten") + '</button><button type="button" class="btn-ghost" data-action="zentrale-neu">Auffrischen</button></div></div>';
    var zAus = zenAus();
    var zeig = function(id, h) {
      return zAus.indexOf(id) >= 0 ? "" : h;
    };
    var bearbHtml = zenBearbeiten ? '<section class="zen-teil" aria-labelledby="zen-g-bearb">' + zKopf("Was hier steht", "zen-g-bearb") + '<div class="card karte-liste zen-liste zen-bearb">' + ZEN_TEILE.filter(function(t) {
      return t[0] !== "team" || chefGruppen.length;
    }).map(function(t) {
      var an = zAus.indexOf(t[0]) < 0;
      return '<div class="zen-zeile zen-bearb-zeile"><span class="zen-zeile-text"><span class="zen-zeile-titel">' + esc(t[1]) + '</span></span><button type="button" class="mini-btn" data-action="zentrale-teil" data-t="' + t[0] + '" aria-pressed="' + (an ? "true" : "false") + '">' + (an ? "Ausblenden" : "Einblenden") + "</button></div>";
    }).join("") + "</div></section>" : "";
    var obenHtml = chefGruppen.length ? zeig("team", teamHtml) + zeig("gruppen", grHtml) + zeig("woche", wocheHtml) : zeig("woche", wocheHtml) + zeig("gruppen", grHtml);
    var html = '<div class="zen-seite">' + kopf + bearbHtml + zeig("schnell", schnellHtml) + zeig("offen", offenHtml) + obenHtml + zeig("zahlen", zahlenHtml) + '<div class="zen-raster"><div class="zen-spalte">' + zeig("fristen", fristHtml) + zeig("programme", progHtml) + zeig("projekte", projHtml) + '</div><div class="zen-spalte">' + zeig("kassen", kasHtml) + zeig("verlauf", verHtml) + "</div></div></div>";
    if (view2.getAttribute("data-zen") !== html.length + ":" + html.slice(-60) || view2.innerHTML.indexOf("zen-seite") < 0) {
      var y = window.scrollY;
      view2.innerHTML = html;
      view2.setAttribute("data-zen", html.length + ":" + html.slice(-60));
      if (y) {
        window.scrollTo(0, y);
      }
    }
  }
  function cent0(x) {
    var n = Number(x);
    return isFinite(n) ? n : 0;
  }
  function monatWort() {
    return UI.MONTHS ? UI.MONTHS[(new Date).getMonth()] : "Monat";
  }
  function zeitKurz(ms) {
    var d = new Date(Number(ms) || 0);
    if (isNaN(d.getTime())) {
      return "";
    }
    var heute = new Date;
    var gleich = d.toDateString() === heute.toDateString();
    return gleich ? "heute " + d.toLocaleTimeString("de-AT", {
      hour: "2-digit",
      minute: "2-digit"
    }) : d.toLocaleDateString("de-AT", {
      day: "2-digit",
      month: "2-digit"
    }) + " " + d.toLocaleTimeString("de-AT", {
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  var ZULETZT = "commons.zuletzt.v1.";
  var ZULETZT_NAMEN = {
    kalender: "Kalender",
    verlauf: "Statistik",
    wallet: "Wallet",
    statistik: "Statistik",
    post: "Post",
    chat: "Chat",
    profil: "Profil",
    admin: "Admin",
    projekte: "Projekte",
    programm: "Programm",
    kassa: "Kassa",
    stempel: "Stempel"
  };
  function zuletztSchluessel() {
    return ZULETZT + (Api.profile && Api.profile.id ? Api.profile.id : "ohne");
  }
  function zuletztLesen() {
    try {
      var l = JSON.parse(localStorage.getItem(zuletztSchluessel()) || "[]");
      return Array.isArray(l) ? l.filter(function(e) {
        return e && typeof e.h === "string" && typeof e.t === "string";
      }) : [];
    } catch (e) {
      return [];
    }
  }
  function zuletztSchreiben(l) {
    try {
      localStorage.setItem(zuletztSchluessel(), JSON.stringify(l.slice(0, 30)));
    } catch (e) {}
  }
  var zuletztWecker = null;
  function zuletztMerkenBald(r) {
    if (!ZULETZT_NAMEN[r] || !Api.loggedIn() || window.Oeffentlich && Oeffentlich.aktiv()) {
      return;
    }
    if (zuletztWecker) {
      clearTimeout(zuletztWecker);
    }
    zuletztWecker = setTimeout(function() {
      zuletztWecker = null;
      if (route() !== r) {
        return;
      }
      var h = String(location.hash || "");
      if (!/^#\/[a-z]+(\?[A-Za-z0-9=&_-]*)?$/.test(h)) {
        return;
      }
      var t = document.querySelector("#view .page-title");
      var titel = t ? String(t.textContent || "").trim() : "";
      if (!titel || titel === "…") {
        titel = ZULETZT_NAMEN[r];
      }
      var l = zuletztLesen().filter(function(e) {
        return e.h !== h;
      });
      l.unshift({
        h: h,
        t: titel.slice(0, 80),
        k: ZULETZT_NAMEN[r],
        am: Date.now()
      });
      zuletztSchreiben(l);
    }, 2500);
  }
  function zuletztWeg(h) {
    zuletztSchreiben(h ? zuletztLesen().filter(function(e) {
      return e.h !== h;
    }) : []);
    UI.toast(h ? "Aus dem Verlauf genommen." : "Verlauf gelöscht.");
    renderZentrale();
  }
  function route() {
    if (window.Oeffentlich && Oeffentlich.aktiv()) {
      return Oeffentlich.route((location.hash || "").replace("#/", "").split("?")[0]);
    }
    var leer = !location.hash || location.hash === "#" || location.hash === "#/";
    var zuletzt = leer && Api.loggedIn() ? UI.gemerkt("seite", null, 20 * 6e4) : null;
    var h = (leer ? typeof zuletzt === "string" && /^#\/[a-z]+$/.test(zuletzt) ? zuletzt : startMobil() && Api.loggedIn() ? "#/chat" : "#/start" : location.hash).replace("#/", "").split("?")[0];
    if (h === "uebersicht") {
      h = "start";
    }
    if (h === "mehr") {
      h = "profil";
    }
    return [ "start", "kalender", "verlauf", "wallet", "statistik", "post", "chat", "profil", "admin", "entwickler", "erlauben", "app", "projekte", "programm", "kassa", "zentrale", "stempel" ].indexOf(h) >= 0 ? h : "start";
  }
  var appZahlen = null;
  function appMelden(c) {
    if (!Api.huelle || !Api.huelle.da) {
      return;
    }
    var post = c.post || 0, chat = c.chat || 0;
    Api.huelle.melden("zaehler:" + (post + chat));
    if (appZahlen && document.hidden && Api.loggedIn()) {
      if (chat > appZahlen.chat) {
        Api.huelle.melden("hinweis:chat");
      } else if (post > appZahlen.post) {
        Api.huelle.melden("hinweis:post");
      }
    }
    appZahlen = Api.loggedIn() ? {
      post: post,
      chat: chat
    } : null;
  }
  function updateBadges() {
    var c = Api.counts || {
      post: 0,
      chat: 0
    };
    appMelden(c);
    var post = document.getElementById("badge-post");
    var chat = document.getElementById("badge-chat");
    if (post) {
      post.textContent = c.post > 99 ? "99+" : String(c.post);
      post.classList.toggle("show", c.post > 0);
    }
    if (chat) {
      chat.textContent = c.chat > 99 ? "99+" : String(c.chat);
      chat.classList.toggle("show", c.chat > 0);
    }
    if (navigator.setAppBadge) {
      var total = (c.post || 0) + (c.chat || 0);
      if (total > 0) {
        navigator.setAppBadge(total).catch(function() {});
      } else if (navigator.clearAppBadge) {
        navigator.clearAppBadge().catch(function() {});
      }
    }
  }
  function ortMarkieren(b, an) {
    if (!b) {
      return;
    }
    if (an) {
      b.setAttribute("aria-current", "page");
    } else {
      b.removeAttribute("aria-current");
    }
  }
  var renderRouteZuletzt = null;
  function render(opt) {
    var r = route();
    if (Api.loggedIn()) {
      UI.merken("seite", "#/" + r);
      try {
        sessionStorage.removeItem("commons.abgemeldet.v1");
      } catch (e) {}
    }
    stelleZurueckBald(r);
    var tabs = document.querySelectorAll(".tabbar button");
    var tabR = r === "verlauf" ? "statistik" : r === "kalender" || r === "programm" || r === "zentrale" ? "start" : r;
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("active", tabs[i].getAttribute("data-route") === tabR);
      ortMarkieren(tabs[i], tabs[i].getAttribute("data-route") === tabR);
    }
    var zuErzwingen = !!(opt && opt.zu === true) || r !== renderRouteZuletzt || Api.enabled() && !Api.loggedIn() && !isGuest();
    if (zuErzwingen || !(UI.blattHalten && UI.blattHalten())) {
      UI.closeSheet();
    }
    renderRouteZuletzt = r;
    document.body.classList.remove("no-tabs");
    leisteAnwenden();
    masseMessen();
    document.body.setAttribute("data-route", r);
    if (r !== "chat") {
      document.body.classList.remove("im-gespraech");
    }
    if (postHeaderBtn) {
      postHeaderBtn.classList.toggle("active", r === "post");
      ortMarkieren(postHeaderBtn, r === "post");
    }
    if (projekteHeaderBtn) {
      projekteHeaderBtn.classList.toggle("active", r === "projekte");
      ortMarkieren(projekteHeaderBtn, r === "projekte");
      projekteHeaderBtn.classList.toggle("hidden", !Api.loggedIn());
    }
    var isAdmin = !!(Api.loggedIn() && Api.profile && Api.profile.is_admin);
    if (adminHeaderBtn) {
      adminHeaderBtn.classList.toggle("hidden", !isAdmin);
      adminHeaderBtn.classList.toggle("active", r === "admin");
      ortMarkieren(adminHeaderBtn, r === "admin");
    }
    kopfZeichnen();
    Store.setSichtbar(darfZahlenSehen());
    if (window.Live && Live.neueSeite) {
      Live.neueSeite();
    }
    if (Api.huelle && Api.huelle.da) {
      Api.huelle.melden(r === "wallet" ? "sicher:an" : "sicher:aus");
    }
    var needsAccount = Api.enabled() && !Api.loggedIn() && !isGuest();
    if (needsAccount) {
      Social.renderOnboarding();
      return;
    }
    einstellungenHolen(false);
    if (nurAppSperre() && !(r === "wallet" && lokaleWallet())) {
      document.body.classList.add("no-tabs");
      renderAppLaden(true);
      window.scrollTo(0, 0);
      return;
    }
    if (r === "verlauf") {
      renderKalender();
    } else if (r === "kalender") {
      Termine.render();
    } else if (r === "wallet") {
      renderWallet();
    } else if (r === "statistik") {
      renderStatistik();
    } else if (r === "programm") {
      renderProgramm();
    } else if (r === "post") {
      Social.renderPost();
    } else if (r === "chat") {
      Social.renderChat();
    } else if (r === "profil") {
      renderProfil();
    } else if (r === "admin") {
      Social.renderAdminPage();
    } else if (r === "entwickler") {
      Projekte.renderEntwickler();
    } else if (r === "erlauben") {
      Projekte.renderErlauben();
    } else if (r === "projekte") {
      Aufgaben.render();
    } else if (r === "kassa" && window.Kassa) {
      Kassa.render();
    } else if (r === "stempel" && window.Stempel) {
      Stempel.render();
    } else if (r === "app") {
      renderAppLaden(false);
    } else if (r === "zentrale") {
      renderZentrale();
    } else {
      renderStart();
    }
    window.scrollTo(0, 0);
    zuletztMerkenBald(r);
  }
  document.addEventListener("change", function(ev) {
    var el = ev.target;
    if (!el) {
      return;
    }
    if (el.getAttribute("data-action") === "zeit-eigen") {
      var v = document.getElementById("zeit-von");
      var b = document.getElementById("zeit-bis");
      if (v && b && v.value && b.value) {
        zeitraum.von = v.value <= b.value ? v.value : b.value;
        zeitraum.bis = v.value <= b.value ? b.value : v.value;
        renderStatistik();
      }
      return;
    }
    if (el.getAttribute("data-action") !== "live-filter") {
      return;
    }
    Live.setFilter(el.getAttribute("data-prog"), el.getAttribute("data-f"), el.value);
    if (route() === "verlauf") {
      renderKalender();
    } else {
      renderStatistik();
    }
  });
  function shiftMonth(delta) {
    cur.m += delta;
    if (cur.m < 0) {
      cur.m = 11;
      cur.y -= 1;
    }
    if (cur.m > 11) {
      cur.m = 0;
      cur.y += 1;
    }
    liveVergessen();
    if (route() === "verlauf") {
      renderKalender();
    } else {
      renderStatistik();
    }
  }
  function programmOeffnen(id) {
    projFilter = id;
    location.hash = window.ProgrammSeite ? "#/programm" : "#/statistik";
    render();
  }
  function onAction(ev) {
    var el = ev.target.closest("[data-action]");
    if (!el) {
      return;
    }
    var a = el.getAttribute("data-action");
    if (a === "close-sheet") {
      var schleier = el.classList.contains("sheet-backdrop");
      if (schleier && ev.target !== el) {
        return;
      }
      var allgemein = schleier || el.classList.contains("sheet-grip") || el.classList.contains("sheet-zu");
      if (allgemein && UI.blattFest && UI.blattFest()) {
        UI.festHinweis();
        return;
      }
      if (schleier && Date.now() - tastaturZuUm < 600 && UI.blattGeschuetzt && UI.blattGeschuetzt()) {
        return;
      }
      if (UI.schliessenGewuenscht) {
        UI.schliessenGewuenscht(el.hasAttribute("data-verwerfen"));
      } else {
        UI.closeSheet();
      }
      return;
    }
    if (a.indexOf("startb-") === 0) {
      startbAktion(a, el);
      return;
    }
    if (a === "einst-alle") {
      einstFuerAlle(el.getAttribute("data-teil"), el);
      return;
    }
    if (a.indexOf("kassa-") === 0) {
      if (window.Kassa) {
        Kassa.action(a, el, ev);
      }
      return;
    }
    if (a.indexOf("stempel-") === 0) {
      if (window.Stempel) {
        Stempel.action(a, el, ev);
      }
      return;
    }
    if (Social.action(a, el, ev)) {
      return;
    }
    if (Projekte.action(a, el, ev)) {
      return;
    }
    if (Aufgaben.action(a, el, ev)) {
      return;
    }
    var tm = Termine.action(a, el, ev);
    if (tm === "neu") {
      render();
      return;
    }
    if (tm) {
      return;
    }
    if (a === "start-panel" || a === "start-panel-zu") {
      startPanelSetzen(a === "start-panel", true);
      return;
    }
    if (a === "prev-month") {
      shiftMonth(-1);
    } else if (a === "next-month") {
      shiftMonth(1);
    } else if (a === "open-day") {
      openDay(parseInt(el.getAttribute("data-day"), 10));
    } else if (a === "prog-koppeln") {
      var kid = el.getAttribute("data-prog");
      var koppelZeichnen = function() {
        if (route() === "start") {
          renderStart();
        } else if (route() === "programm") {
          renderProgramm();
        }
      };
      Live.kopplungPruefen(kid, function() {
        koppelZeichnen();
        var k = Live.kopplung(kid);
        if (k && k.stand === "da") {
          UI.toast(Store.prog(kid).name + " ist gekoppelt. Die Zahlen stehen jetzt in Kalender und Statistik.");
        } else if (k && k.stand === "nein") {
          UI.toast(koppelGrund(k.grund));
        }
      });
      koppelZeichnen();
    } else if (a === "goto-statistik") {
      projFilter = el.getAttribute("data-prog");
      location.hash = "#/statistik";
      render();
    } else if (a === "zeit-art") {
      zeitraum.art = el.getAttribute("data-wert");
      if (zeitraum.art === "eigen" && !zeitraum.von) {
        var jetzt = zeitraumGrenzen();
        zeitraum.von = jetzt.von;
        zeitraum.bis = jetzt.bis;
      }
      renderStatistik();
    } else if (a === "stat-sicht") {
      var sp = el.getAttribute("data-prog");
      var sa = el.getAttribute("data-art") === "tipps" ? "tipps" : "buchungen";
      var cur2 = statSicht(sp);
      cur2[sa] = !cur2[sa];
      if (!cur2.buchungen && !cur2.tipps) {
        cur2[sa === "tipps" ? "buchungen" : "tipps"] = true;
      }
      statSichtJe[sp] = cur2;
      renderStatistik();
    } else if (a === "live-modus") {
      if (Live.setModus(el.getAttribute("data-prog"), el.getAttribute("data-wert"))) {
        if (route() === "verlauf") {
          renderKalender();
        } else {
          renderStatistik();
        }
      }
    } else if (a === "live-filter-weg") {
      Live.filterLeeren(el.getAttribute("data-prog"));
      if (route() === "verlauf") {
        renderKalender();
      } else {
        renderStatistik();
      }
    } else if (a === "live-liste") {
      listeZeigen(el.getAttribute("data-prog"), el.getAttribute("data-schluessel"));
    } else if (a === "tagesteile-blatt") {
      tagesteileBlatt(el.getAttribute("data-prog"), el.getAttribute("data-tag"));
    } else if (a === "live-tag") {
      var katT = Live.katalog(el.getAttribute("data-prog"));
      if (katT && (katT.listen || []).length) {
        listeZeigen(el.getAttribute("data-prog"), katT.listen[0].schluessel);
      }
    } else if (a === "proj-pick") {
      projFilter = el.getAttribute("data-value") || null;
      if (route() === "verlauf") {
        renderKalender();
      } else {
        renderStatistik();
      }
    } else if (a === "goto") {
      location.hash = "#/" + el.getAttribute("data-route");
    } else if (a === "zentrale-neu") {
      zentraleNeu();
    } else if (a === "ladezeit-auf") {
      renderProfil();
    } else if (a === "ladezeit-kopieren") {
      if (Api.ladezeit) {
        UI.copy(ladezeitText());
      }
    } else if (a === "ladezeit-neu") {
      location.hash = "#/profil";
      location.reload();
    } else if (a === "zentrale-bearbeiten") {
      zenBearbeiten = !zenBearbeiten;
      renderZentrale();
    } else if (a === "zentrale-teil") {
      zenAusUmschalten(String(el.getAttribute("data-t") || ""));
    } else if (a === "zentrale-geh") {
      var zh = String(el.getAttribute("data-hash") || "");
      if (/^#\/[a-z]+(\?[A-Za-z0-9=&_-]*)?$/.test(zh)) {
        location.hash = zh;
      }
    } else if (a === "zuletzt-weg") {
      zuletztWeg(el.getAttribute("data-hash"));
    } else if (a === "zuletzt-alle-weg") {
      UI.frageDann({
        titel: "Verlauf löschen?",
        satz: "Die Liste „Zuletzt geöffnet“ wird auf diesem Gerät geleert. Sonst ändert sich nichts.",
        ja: "Löschen",
        nein: "Abbrechen",
        gefahr: true
      }, function() {
        zuletztWeg(null);
      });
    } else if (a === "goto-kalender") {
      location.hash = "#/kalender";
    } else if (a === "gesamt-zeit") {
      var gw = el.getAttribute("data-wert");
      if (GESAMT_NAMEN[gw]) {
        gesamtPeriode = gw;
        renderStart();
      }
    } else if (a === "gewinn-zaehlen") {
      var gid = el.getAttribute("data-prog");
      setZaehltMit(gid, !zaehltMit(gid));
      renderStart();
    } else if (a === "neu-einlesen") {
      neuEinlesen();
    } else if (a === "zugang-nochmal") {
      zugangNochmal();
    } else if (a === "push-an") {
      pushEinschalten();
    } else if (a === "leiste-schalten") {
      leisteSchalten();
    } else if (a === "fassung-pruefen" || a === "fassung-neu") {
      neuesteFassungLaden();
    } else if (a === "prog-hoch") {
      if (verschiebenSichtbar(el.getAttribute("data-prog"), -1)) {
        renderStart();
      }
    } else if (a === "prog-runter") {
      if (verschiebenSichtbar(el.getAttribute("data-prog"), 1)) {
        renderStart();
      }
    } else if (a === "open-program") {
      programmOeffnen(el.getAttribute("data-prog"));
    } else if (a === "prog-open") {
      var fenster = window.open("", "_blank");
      if (fenster) {
        try {
          fenster.opener = null;
        } catch (e2) {}
      }
      Api.call("program_ticket", {
        program: el.getAttribute("data-prog")
      }).then(function(j) {
        if (!j.url) {
          if (fenster) {
            fenster.close();
          }
          UI.toast("Für dieses Programm ist noch keine Adresse hinterlegt.");
          return;
        }
        var sep = j.url.indexOf("?") >= 0 ? "&" : "?";
        var ziel = j.url + sep + "commons=" + encodeURIComponent(j.ticket);
        if (fenster) {
          fenster.location.replace(ziel);
        } else {
          location.href = ziel;
        }
      }).catch(function(e) {
        if (fenster) {
          fenster.close();
        }
        UI.toast(e.message);
      });
    } else if (a === "prog-code") {
      Api.call("link_code", {
        program: el.getAttribute("data-prog")
      }).then(function() {
        UI.toast("Dein Anmelde-Code liegt in deinem Posteingang (15 Minuten gültig).");
        location.hash = "#/post";
      }).catch(function(e) {
        UI.toast(e.message);
      });
    } else if (a === "guest-mode") {
      setGuest();
      document.body.classList.remove("no-tabs");
      location.hash = "#/start";
      render();
    } else if (a === "account-create") {
      try {
        sessionStorage.removeItem("commons.guest");
      } catch (err) {}
      Social.renderOnboarding();
    } else if (a === "export-data") {
      exportData();
    } else if (a === "import-data") {
      var fi = document.getElementById("import-file");
      if (fi) {
        fi.click();
      }
    } else if (a === "install") {
      doInstall();
    }
  }
  var leisteBtn = document.getElementById("leiste-schalter");
  if (leisteBtn) {
    leisteBtn.addEventListener("click", leisteSchalten);
  }
  view.addEventListener("click", onAction);
  sheetRoot.addEventListener("click", onAction);
  document.getElementById("call-overlay").addEventListener("click", onAction);
  document.addEventListener("keydown", function(ev) {
    if (ev.key !== "Enter" && ev.key !== " ") {
      return;
    }
    var el = ev.target;
    if (ev.defaultPrevented || !el || !el.matches || !el.matches('[role="button"]:not(button):not(a):not(input)')) {
      return;
    }
    ev.preventDefault();
    el.click();
  });
  var tabButtons = document.querySelectorAll(".tabbar button");
  for (var ti = 0; ti < tabButtons.length; ti++) {
    tabButtons[ti].addEventListener("click", function() {
      if (this.getAttribute("data-route") === "chat") {
        Social.resetThread();
      }
      location.hash = "#/" + this.getAttribute("data-route");
      render();
    });
  }
  var stelleUhr = null, stelleErledigt = false, stelleEingriff = false;
  function stelleMerken() {
    if (!Api.loggedIn()) {
      return;
    }
    UI.merken("stelle|" + route(), Math.round(window.scrollY || window.pageYOffset || 0));
  }
  window.addEventListener("scroll", function() {
    clearTimeout(stelleUhr);
    stelleUhr = setTimeout(stelleMerken, 400);
  }, {
    passive: true
  });
  window.addEventListener("pagehide", stelleMerken);
  document.addEventListener("visibilitychange", function() {
    if (document.hidden) {
      stelleMerken();
    }
  });
  [ "wheel", "touchstart", "keydown", "mousedown" ].forEach(function(art) {
    window.addEventListener(art, function() {
      stelleEingriff = true;
    }, {
      passive: true,
      capture: true
    });
  });
  function stelleZurueckBald(r) {
    if (stelleErledigt) {
      return;
    }
    stelleErledigt = true;
    var y = UI.gemerkt("stelle|" + r, 0, 20 * 6e4);
    if (!y || y < 40) {
      return;
    }
    [ 60, 400, 1e3, 2e3, 3500 ].forEach(function(ms) {
      setTimeout(function() {
        if (stelleEingriff || route() !== r) {
          return;
        }
        var platz = document.documentElement.scrollHeight - window.innerHeight;
        if (platz >= y - 4 && Math.abs((window.scrollY || 0) - y) > 30) {
          window.scrollTo(0, y);
        }
      }, ms);
    });
  }
  window.addEventListener("hashchange", render);
  window.addEventListener("hashchange", function() {
    if (!window.Laden) {
      return;
    }
    Laden.start();
    setTimeout(function() {
      Laden.ende();
    }, 120);
  });
  window.addEventListener("hashchange", function() {
    if (startPanelOffen) {
      startPanelOffen = false;
    }
  });
  document.addEventListener("keydown", function(ev) {
    if (ev.key === "Escape" && startPanelOffen) {
      startPanelSetzen(false, true);
    }
  });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    let jemandArbeitet = function() {
      if (UI.sheetOpen()) {
        return true;
      }
      var felder = document.querySelectorAll("#view input, #view textarea, #sheet-root input, #sheet-root textarea");
      for (var i = 0; i < felder.length; i++) {
        var t = (felder[i].type || "").toLowerCase();
        if (t === "checkbox" || t === "radio" || t === "hidden" || t === "button") {
          continue;
        }
        if (felder[i].value && felder[i].value !== felder[i].defaultValue) {
          return true;
        }
      }
      return false;
    }, neuLadenWennFrei = function() {
      if (!neuLadenWartet || jemandArbeitet()) {
        return;
      }
      neuLadenWartet = false;
      location.reload();
    }, nachFassungSehen = function(reg) {
      var jetzt = Date.now();
      if (jetzt - zuletztGesehen < 6e4) {
        return;
      }
      zuletztGesehen = jetzt;
      reg.update().catch(function() {}).then(function() {
        return Promise.all([ fassungBeimLaden, fassungHolen() ]);
      }).then(function(f) {
        if (!f || !f[0] || !f[1] || f[0] === f[1]) {
          return;
        }
        if (jemandArbeitet()) {
          neuLadenWartet = true;
          return;
        }
        location.reload();
      }).catch(function() {});
    };
    var hatteSteuerung = !!navigator.serviceWorker.controller;
    var schonGeladen = false;
    var neuLadenWartet = false;
    window.addEventListener("hashchange", neuLadenWennFrei);
    document.addEventListener("visibilitychange", function() {
      if (!document.hidden) {
        setTimeout(neuLadenWennFrei, 400);
      }
    });
    navigator.serviceWorker.addEventListener("controllerchange", function() {
      if (!hatteSteuerung || schonGeladen || fassungLaedt) {
        return;
      }
      schonGeladen = true;
      if (jemandArbeitet()) {
        neuLadenWartet = true;
        UI.toast("Eine neue Fassung ist bereit. Sie kommt, sobald du hier fertig bist.");
        return;
      }
      location.reload();
    });
    var zuletztGesehen = 0;
    navigator.serviceWorker.register("sw.js", {
      updateViaCache: "none"
    }).then(function(reg) {
      reg.update().catch(function() {});
      function sehen() {
        if (!document.hidden) {
          nachFassungSehen(reg);
        }
      }
      document.addEventListener("visibilitychange", sehen);
      window.addEventListener("focus", sehen);
      window.addEventListener("pageshow", sehen);
      setInterval(sehen, 10 * 6e4);
    }).catch(function() {});
  }
  function renderWallet() {
    if (window.Wallet && typeof Wallet.render === "function") {
      try {
        Wallet.render();
        return;
      } catch (e) {
        view.innerHTML = UI.head("Fehler", "Kryptowallet", "") + '<div class="card"><h3>Die Wallet konnte nicht gezeichnet werden</h3><p class="sub neg">' + esc(e && e.message ? e.message : "Unbekannter Fehler.") + '</p><p class="sub">Dein Geld ist davon nicht betroffen: es liegt auf der Blockchain, nicht in dieser Seite.</p></div>';
        return;
      }
    }
    view.innerHTML = UI.head("Noch nicht gebaut", "Kryptowallet", "") + '<div class="card leer-karte"><div class="leer-zeichen" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12.5" rx="3.5"/><path d="M3 10.5h18"/><circle cx="16.8" cy="14.6" r="1.35"/></svg></div><h3>Hier kommt dein Wallet hin</h3><p class="sub">Der Platz unten ist dafür reserviert, gebaut ist noch nichts. Sobald du sagst, was es können soll, steht es hier: welche Ketten, welche Adressen, nur ansehen oder auch bewegen.</p><p class="sub">Solange hier nichts steht, wird auch nichts behauptet. COMMONS zeigt keine Zahl, die es nicht wirklich geholt hat.</p></div>';
  }
  var LEISTE_KEY = "commons.leiste.v1";
  function leisteZu() {
    try {
      return localStorage.getItem(LEISTE_KEY) === "zu";
    } catch (e) {
      return false;
    }
  }
  function leisteSchalten() {
    var zu = !leisteZu();
    try {
      localStorage.setItem(LEISTE_KEY, zu ? "zu" : "auf");
    } catch (e) {}
    leisteAnwenden();
  }
  function leisteAnwenden() {
    document.body.classList.toggle("leiste-zu", leisteZu());
    var s = document.getElementById("leiste-schalter");
    if (s) {
      s.setAttribute("aria-label", leisteZu() ? "Leiste ausklappen" : "Leiste einklappen");
      s.setAttribute("title", leisteZu() ? "Leiste ausklappen" : "Leiste einklappen");
    }
  }
  Social.initCallEvents();
  Api.on("counts", updateBadges);
  Api.on("auth-lost", function() {
    if (window.Wallet && Wallet.sperren) {
      Wallet.sperren();
    }
    if (window.Wallet && Wallet.vergessen) {
      Wallet.vergessen();
    }
    liveVergessen();
    chatListeStand = {
      um: 0,
      unread: -1,
      chats: null
    };
    Aufgaben.leeren();
    Social.resetThread();
    try {
      sessionStorage.setItem("commons.abgemeldet.v1", "1");
    } catch (e) {}
    render({
      zu: true
    });
    UI.toast("Du bist abgemeldet. Bitte mit dem Zugangscode neu anmelden.");
  });
  Api.on("programme", function() {
    zugang = null;
    zugangRows = [];
    zugangLaeuft = null;
    zugangLaden(true);
  });
  Api.on("verified", function() {
    zugang = null;
    zugangRows = [];
    zugangLaeuft = null;
    zugangLaden(true);
  });
  if (Api.loggedIn()) {
    Api.connect();
    Api.refreshMe().catch(function() {});
    Social.checkActiveCall();
  }
  window.addEventListener("online", function() {
    if (Api.loggedIn() && zugangFehler) {
      zugangNochmal();
    }
  });
  document.addEventListener("visibilitychange", function() {
    if (!document.hidden && Api.loggedIn()) {
      Api.refreshMe().catch(function() {});
      Social.checkActiveCall();
      katalogeAuffrischen();
      if (route() === "start" && startHatWidgets()) {
        startBaldZeichnen();
      }
    }
  });
  var letztesAuffrischen = 0;
  function katalogeAuffrischen() {
    if (!window.Live || !Live.katalogAuffrischen) {
      return;
    }
    var jetzt = Date.now();
    if (jetzt - letztesAuffrischen < 2e4) {
      return;
    }
    letztesAuffrischen = jetzt;
    if (Live.veralten) {
      Live.veralten();
      setTimeout(standZeilenNachziehen, 4e3);
    }
    (zugangIds() || []).forEach(function(id) {
      var kat = Live.katalog(id);
      if (!kat || !(kat.filter || []).length) {
        return;
      }
      Live.katalogAuffrischen(id, function() {
        render();
      });
    });
  }
  setInterval(function() {
    if (!document.hidden && Api.loggedIn()) {
      Api.refreshMe().catch(function() {});
    }
  }, 3e5);
  var tastaturLetzte = -1;
  var tastaturZuUm = 0;
  var beruehrtUm = 0;
  document.addEventListener("touchstart", function() {
    beruehrtUm = Date.now();
  }, {
    capture: true,
    passive: true
  });
  document.addEventListener("focusout", function(ev) {
    var f = ev.target;
    if (Date.now() - beruehrtUm > 800) {
      return;
    }
    if (f && (f.tagName === "INPUT" || f.tagName === "TEXTAREA" || f.isContentEditable)) {
      tastaturZuUm = Date.now();
    }
  }, true);
  var leisteVersatzLetzt = -1;
  var sichererObenWert = null;
  function sichererOben() {
    if (sichererObenWert !== null) {
      return sichererObenWert;
    }
    try {
      var p = document.createElement("div");
      p.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top)";
      document.body.appendChild(p);
      var w = parseFloat(getComputedStyle(p).paddingTop) || 0;
      p.remove();
      if (w > 0) {
        sichererObenWert = w;
      }
      return w;
    } catch (e) {
      return 0;
    }
  }
  function leisteVersatzMessen() {
    var v = 0;
    try {
      var voll = window.navigator.standalone === true || !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || !!(Api.huelle && Api.huelle.da && Api.huelle.art === "iphone");
      var iphone = /iPhone|iPod/i.test(navigator.userAgent || "") || !!(Api.huelle && Api.huelle.art === "iphone");
      if (voll && iphone && window.innerWidth < 1080 && sichererOben() > 15) {
        var hochformat = window.innerHeight >= window.innerWidth;
        var schirm = hochformat ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
        var fehlt = Math.round(schirm - window.innerHeight);
        var vv = window.visualViewport;
        var tastatur = vv && window.innerHeight - vv.height > 90;
        if (!tastatur && fehlt >= 20 && fehlt <= 80) {
          v = fehlt;
        }
      }
    } catch (e) {
      v = 0;
    }
    if (v !== leisteVersatzLetzt) {
      leisteVersatzLetzt = v;
      document.documentElement.style.setProperty("--leiste-versatz", v + "px");
      document.documentElement.classList.toggle("leiste-versetzt", v > 0);
    }
  }
  function masseMessen() {
    leisteVersatzMessen();
    var tb = document.querySelector(".topbar");
    if (tb) {
      var h = Math.round(tb.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty("--kopf", h + "px");
      }
    }
    var vv = window.visualViewport;
    if (!vv) {
      return;
    }
    var oben = Math.max(0, Math.round(vv.offsetTop || 0));
    var sichtbar = Math.round(vv.height);
    var wurzel = document.documentElement.style;
    if (wurzel.getPropertyValue("--vv-oben") !== oben + "px") {
      wurzel.setProperty("--vv-oben", oben + "px");
    }
    if (wurzel.getPropertyValue("--vv-hoehe") !== sichtbar + "px") {
      wurzel.setProperty("--vv-hoehe", sichtbar + "px");
    }
    var hoch = Math.max(0, Math.round(window.innerHeight - vv.height));
    if (hoch < 90) {
      hoch = 0;
    }
    if (hoch === tastaturLetzte) {
      return;
    }
    if (hoch === 0 && tastaturLetzte > 0) {
      tastaturZuUm = Date.now();
    }
    tastaturLetzte = hoch;
    document.documentElement.style.setProperty("--tastatur", hoch + "px");
    document.body.classList.toggle("tastatur-offen", hoch > 0);
    if (hoch > 0) {
      if (window.pageYOffset || document.documentElement.scrollTop) {
        window.scrollTo(0, 0);
      }
      var box = document.getElementById("thread-box");
      if (box) {
        box.scrollTop = box.scrollHeight;
      }
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", masseMessen);
    window.visualViewport.addEventListener("scroll", masseMessen);
  }
  window.addEventListener("resize", masseMessen);
  function leisteFestigen() {
    masseMessen();
    var leiste = document.getElementById("tabbar");
    if (!leiste || window.innerWidth >= 1080) {
      return;
    }
    leiste.style.display = "none";
    void leiste.offsetHeight;
    leiste.style.display = "";
    if (document.body.classList.contains("im-gespraech") || UI.sheetOpen()) {
      return;
    }
    var y = window.pageYOffset || 0;
    window.scrollTo(0, y + 1);
    window.scrollTo(0, y);
  }
  [ 60, 300, 900, 2e3, 3500 ].forEach(function(ms) {
    setTimeout(leisteFestigen, ms);
  });
  window.addEventListener("pageshow", function() {
    setTimeout(leisteFestigen, 60);
    setTimeout(leisteFestigen, 600);
  });
  window.addEventListener("orientationchange", function() {
    setTimeout(leisteFestigen, 300);
  });
  document.addEventListener("visibilitychange", function() {
    if (!document.hidden) {
      setTimeout(leisteFestigen, 120);
      setTimeout(leisteFestigen, 800);
    }
  });
  function gespraechOben() {
    if (!document.body.classList.contains("im-gespraech") || window.innerWidth > 899) {
      return;
    }
    if (window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop) {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }
  window.addEventListener("scroll", gespraechOben, {
    passive: true
  });
  document.addEventListener("focusin", function(ev) {
    if (!ev.target || ev.target.id !== "chat-input") {
      return;
    }
    [ 50, 300, 700 ].forEach(function(ms) {
      setTimeout(function() {
        masseMessen();
        gespraechOben();
      }, ms);
    });
  });
  (function() {
    var WEG = "commons.weg.am";
    var zuletzt = 0;
    try {
      zuletzt = Number(localStorage.getItem(WEG)) || 0;
    } catch (e) {
      zuletzt = 0;
    }
    var merken = function() {
      try {
        localStorage.setItem(WEG, String(Date.now()));
      } catch (e) {}
    };
    window.addEventListener("pagehide", merken);
    document.addEventListener("visibilitychange", function() {
      if (document.hidden) {
        merken();
      }
    });
    var such = location.search || "";
    if (/[?&]push=1(&|$)/.test(such)) {
      var rest = such.replace(/([?&])push=1(&|$)/, "$1").replace(/[?&]$/, "");
      try {
        history.replaceState(null, "", location.pathname + rest + location.hash);
      } catch (e) {}
      return;
    }
    if (such) {
      return;
    }
    var h = location.hash || "";
    if (h.indexOf("?") >= 0) {
      return;
    }
    var route2 = h.replace(/^#\/?/, "");
    if (!route2 || route2 === "start") {
      return;
    }
    if (zuletzt && Date.now() - zuletzt < 12e4) {
      return;
    }
    try {
      history.replaceState(null, "", location.pathname + "#/start");
    } catch (e) {
      location.hash = "#/start";
    }
  })();
  (function() {
    var marke = document.querySelector(".topbar .brand");
    if (!marke) {
      return;
    }
    marke.setAttribute("role", "link");
    marke.setAttribute("tabindex", "0");
    marke.setAttribute("aria-label", "COMMONS, zum Start");
    marke.classList.add("brand-zum-start");
    var los = function() {
      if (document.documentElement.classList.contains("ist-oeffentlich")) {
        return;
      }
      if ((location.hash || "#/start").replace(/^#\/?/, "").split("?")[0] === "start" || !location.hash) {
        try {
          window.scrollTo({
            top: 0,
            behavior: "smooth"
          });
        } catch (e) {
          window.scrollTo(0, 0);
        }
        return;
      }
      location.hash = "#/start";
    };
    marke.addEventListener("click", los);
    marke.addEventListener("keydown", function(ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        los();
      }
    });
  })();
  if (window.Laden) {
    Laden.schritt(60, "Oberfläche");
  }
  leisteVersatzMessen();
  render();
  (function() {
    var pruefung = Api.loggedIn() && Api.refreshMe ? Api.refreshMe() : null;
    if (pruefung) {
      pruefung.catch(function() {});
    }
    if (!window.Laden) {
      return;
    }
    Laden.schritt(85, "Deine Seite");
    var zu = false;
    function aus() {
      if (!zu) {
        zu = true;
        Laden.fertig();
        if (Api.ladeMarke) {
          Api.ladeMarke("Seite steht");
        }
      }
    }
    if (!pruefung || Api.profile) {
      setTimeout(aus, 0);
      return;
    }
    Laden.schritt(92, "Dein Konto");
    setTimeout(aus, 2500);
    pruefung.then(aus, aus);
  })();
  return {
    renderProfil: renderProfil,
    render: render,
    kopfNeu: function() {
      kopfZeichnen();
    }
  };
}();
