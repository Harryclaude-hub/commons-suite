"use strict";

var KassaEinfach = function() {
  var H = null;
  var S = {};
  var Zahl = {};
  var Meins = {
    daten: null,
    laeuft: false,
    fehler: null,
    am: 0
  };
  var Auto = {};
  var Entwurf = {
    k: null,
    art: "alles",
    bis: null
  };
  var monatWahl = null;
  var NEU_NACH_MS = 2e4;
  var VOLL = 1e4;
  var PLAETZE = 3;
  var ARTEN = {
    ausgabe: "Kosten",
    steuer: "Steuer",
    extern: "Nichtmitglied",
    sonst: "Sonstiges"
  };
  var MONATE = [ "Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember" ];
  function esc(t) {
    return H ? H.esc(t) : String(t);
  }
  function eintrag(k) {
    return S[k] || (S[k] = {
      daten: null,
      laeuft: false,
      fehler: null,
      am: 0
    });
  }
  function ganz(n) {
    return typeof n === "number" && isFinite(n) ? Math.trunc(n) : 0;
  }
  function vz(c) {
    return (c > 0 ? "+" : c < 0 ? "−" : "") + H.euroText(Math.abs(c));
  }
  function istTag(t) {
    return typeof t === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t);
  }
  function tagText(t) {
    return typeof t === "string" && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(8, 10) + "." + t.slice(5, 7) + "." + t.slice(0, 4) : "";
  }
  function tagPlus(t, n) {
    var d = new Date(Date.parse(t + "T00:00:00Z") + n * 864e5);
    return d.toISOString().slice(0, 10);
  }
  function monatName(m) {
    return MONATE[Number(m.slice(5, 7)) - 1] + " " + m.slice(0, 4);
  }
  function monatPlus(m, n) {
    var d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1));
    return d.toISOString().slice(0, 7);
  }
  function zeitraum(a) {
    return a.art === "betrag" ? "Fester Betrag, " + tagText(a.bis) : tagText(a.von) + " bis " + tagText(a.bis);
  }
  function fehlerSatz(e, ersatz) {
    return e && e.message ? e.message : ersatz || "Das ging gerade nicht. Bitte gleich noch einmal.";
  }
  function progName(p) {
    var r = window.UI && UI.programmRaum ? UI.programmRaum(p) : null;
    return r ? r.name : p;
  }
  function progLogo(p) {
    return window.UI && UI.progLogo ? UI.progLogo(p, "kas-prog-logo") : "";
  }
  function info(text) {
    return window.Info && Info.punkt ? Info.punkt(text) : "";
  }
  function rechnen(basis, posten, anteile) {
    if (!(typeof basis === "number" && Number.isSafeInteger(basis) && basis >= 1)) {
      return {
        ok: false,
        code: "nichts_zu_verteilen",
        fehler: "Es gibt nichts zu verteilen."
      };
    }
    var echte = (anteile || []).filter(function(a) {
      return a.bp > 0;
    });
    var summeBp = 0;
    echte.forEach(function(a) {
      summeBp += a.bp;
    });
    if (!echte.length || summeBp !== VOLL) {
      return {
        ok: false,
        code: "anteile_nicht_100",
        fehler: "Die Anteile ergeben nicht 100 %."
      };
    }
    var frei = basis;
    var nach = function(p) {
      return p.wann === "nach";
    };
    var pOut = (posten || []).map(function(p) {
      return {
        id: p.id,
        name: p.name,
        art: p.art,
        modus: p.modus,
        bp: p.bp,
        cent: 0,
        wann: nach(p) ? "nach" : "vor",
        person: nach(p) ? p.person || null : null
      };
    });
    (posten || []).forEach(function(p, i2) {
      if (nach(p)) {
        return;
      }
      var will = p.modus === "prozent" ? Math.floor(basis * (p.bp || 0) / VOLL) : p.cent || 0;
      var kriegt = Math.min(will, frei);
      frei -= kriegt;
      pOut[i2].cent = kriegt;
    });
    var zeilen = echte.map(function(a) {
      var z = frei * a.bp;
      return {
        person: a.person,
        bp: a.bp,
        brutto: Math.floor(z / VOLL),
        rest: z % VOLL
      };
    });
    var summe = 0;
    zeilen.forEach(function(z) {
      summe += z.brutto;
    });
    var uebrig = frei - summe;
    var ordnung = zeilen.slice().sort(function(x, y) {
      return y.rest - x.rest || (x.person < y.person ? -1 : x.person > y.person ? 1 : 0);
    });
    for (var i = 0; uebrig > 0 && i < ordnung.length; i++) {
      ordnung[i].brutto += 1;
      uebrig -= 1;
    }
    var personen = zeilen.map(function(z) {
      var netto = z.brutto;
      (posten || []).forEach(function(p, j) {
        if (!nach(p) || p.person && p.person !== z.person) {
          return;
        }
        var will = p.modus === "prozent" ? Math.floor(z.brutto * (p.bp || 0) / VOLL) : p.cent || 0;
        var kriegt = Math.min(will, netto);
        netto -= kriegt;
        pOut[j].cent += kriegt;
      });
      return {
        person: z.person,
        bp: z.bp,
        brutto: z.brutto,
        cent: netto
      };
    });
    return {
      ok: true,
      ergebnis: {
        basis: basis,
        posten: pOut,
        personen: personen
      }
    };
  }
  function laden(k, erzwingen) {
    var e = eintrag(k);
    if (e.laeuft) {
      return;
    }
    if (!erzwingen && e.daten && Date.now() - e.am < NEU_NACH_MS) {
      return;
    }
    e.laeuft = true;
    H.ruf("kassa_n_holen", {
      kassa: k
    }).then(function(j) {
      e.daten = j;
      e.fehler = null;
    }, function(err) {
      e.fehler = err;
      if (err && (err.status === 404 || err.status === 503)) {
        e.daten = null;
      }
    }).then(function() {
      e.laeuft = false;
      e.am = Date.now();
      H.neuZeichnen();
      autoPruefen(k);
    });
  }
  function ladenMeins(erzwingen) {
    if (Meins.laeuft) {
      return;
    }
    if (!erzwingen && Meins.am && Date.now() - Meins.am < NEU_NACH_MS) {
      return;
    }
    Meins.laeuft = true;
    H.ruf("kassa_n_meins", {}).then(function(j) {
      Meins.daten = j;
      Meins.fehler = null;
    }, function(err) {
      Meins.fehler = err;
    }).then(function() {
      Meins.laeuft = false;
      Meins.am = Date.now();
      H.neuZeichnen();
    });
  }
  function nochMal(k) {
    Meins.am = 0;
    if (k) {
      laden(k, true);
    }
    ladenMeins(true);
  }
  function offenZahl() {
    var d = Meins.daten;
    return d ? d.eintraege.filter(function(a) {
      return a.status === "gilt" && a.mein_cent !== null && !a.unterschrieben;
    }).length : null;
  }
  function vorladen(h) {
    H = H || h;
    ladenMeins(false);
  }
  function zahlenSchl(k, p) {
    return k + "|" + p;
  }
  function zahlenLaden(k, p, erzwingen, danach) {
    var d = eintrag(k).daten;
    var pr = d && (d.programme || []).filter(function(x2) {
      return x2.programm === p;
    })[0];
    var s = zahlenSchl(k, p);
    var x = Zahl[s];
    if (x && x.laeuft) {
      if (danach) {
        x.warte.push(danach);
      }
      return;
    }
    if (x && !erzwingen && Date.now() - x.am < 6e4 && x.stand === "da") {
      if (danach) {
        danach(x);
      }
      return;
    }
    var st = pr && pr.raum;
    var neu = {
      laeuft: true,
      am: Date.now(),
      stand: "laedt",
      st: st || null,
      daten: null,
      warum: "",
      warte: danach ? [ danach ] : []
    };
    Zahl[s] = neu;
    var fertig = function() {
      neu.laeuft = false;
      neu.am = Date.now();
      H.neuZeichnen();
      var w = neu.warte;
      neu.warte = [];
      w.forEach(function(f) {
        f(neu);
      });
    };
    if (!st || typeof RaumAbrechnung === "undefined" || !RaumAbrechnung.rechnen) {
      neu.stand = "fehler";
      neu.warum = "Die Zahlen des Programms fehlen. Bitte COMMONS neu laden.";
      setTimeout(fertig, 0);
      return;
    }
    if (st.von > st.heute) {
      neu.stand = "da";
      neu.daten = {
        art: "da",
        zeilen: [],
        leer: true
      };
      setTimeout(fertig, 0);
      return;
    }
    var basis = st.basis && st.basis.quelle_gleich ? st.basis : null;
    RaumAbrechnung.holen(st.programm, RaumAbrechnung.abWann(st.von, basis ? basis.offene : []), st.heute, basis).then(function(h) {
      neu.daten = h;
      neu.stand = h.art === "da" ? "da" : h.art;
      neu.warum = h.warum || "";
    }, function() {
      neu.stand = "fehler";
      neu.warum = "Das Programm hat gerade nicht geantwortet.";
    }).then(fertig);
  }
  function programmRechnung(k, p, bis) {
    var x = Zahl[zahlenSchl(k, p)];
    if (!x || x.stand !== "da" || !x.st || !x.daten) {
      return null;
    }
    var basis = x.st.basis && x.st.basis.quelle_gleich ? x.st.basis : null;
    return RaumAbrechnung.rechnen({
      zeilen: x.daten.zeilen || [],
      von: x.st.von,
      stichtag: bis,
      offeneVorher: basis ? basis.offene : [],
      mitnehmen: false,
      vortragen: false,
      vortragVorher: 0
    });
  }
  function quelleVon(x) {
    return x.daten && x.daten.wahl ? {
      liste: x.daten.wahl.liste.schluessel,
      filter: x.daten.filter || {}
    } : {
      liste: x.st.basis && x.st.basis.liste ? x.st.basis.liste : "",
      filter: x.st.basis && x.st.basis.filter ? x.st.basis.filter : {}
    };
  }
  function aktive(d, bis) {
    return (d.programme || []).filter(function(p) {
      return p.ab <= bis;
    });
  }
  function handSumme(d, von, bis) {
    var s = 0;
    (d.buchungen || []).forEach(function(b) {
      if (b.tag >= von && b.tag <= bis) {
        s += ganz(b.cent);
      }
    });
    return s;
  }
  function ersterTag(d) {
    if (d.ab) {
      return d.ab;
    }
    return (d.buchungen || []).reduce(function(m, b) {
      return b.tag < m ? b.tag : m;
    }, d.heute);
  }
  function kopf(text, id, rechts) {
    return '<div class="kas-kopf-zeile"><h2 class="kicker n-gruppe-kopf kas-gruppe-kopf"' + (id ? ' id="' + id + '"' : "") + ">" + esc(text) + "</h2>" + (rechts || "") + "</div>";
  }
  function gruppe(inhalt, extra, id) {
    return '<div class="card karte-liste n-gruppe kas-gruppe' + (extra ? " " + extra : "") + '"' + (id ? ' role="group" aria-labelledby="' + id + '"' : "") + ">" + inhalt + "</div>";
  }
  function zeile(o) {
    return '<div class="row n-zeile kas-zeile' + (o.klasse ? " " + o.klasse : "") + '">' + (o.fuehrung || "") + '<div class="row-main kas-zeile-text"><div class="row-title">' + o.titel + "</div>" + (o.sub ? '<div class="row-sub">' + o.sub + "</div>" : "") + "</div>" + (o.rechts ? '<div class="row-right kas-zeile-rechts">' + o.rechts + "</div>" : "") + "</div>";
  }
  function knopf(text, aktion, k, extra, klasse) {
    return '<button type="button" class="' + (klasse || "btn-ghost") + '" data-action="' + aktion + '"' + (k ? ' data-k="' + esc(k) + '"' : "") + (extra || "") + ">" + esc(text) + "</button>";
  }
  function mini(text, aktion, k, extra) {
    return knopf(text, aktion, k, extra, "mini-btn");
  }
  function betrag(c) {
    return '<span class="kas-betrag' + (c < 0 ? " kas-neg" : "") + '">' + esc(c < 0 ? vz(c) : H.euroText(c)) + "</span>";
  }
  function abrechnungHtml(a, namen, ich, o) {
    var erg = a.ergebnis || {};
    var nm = function(p) {
      return namen && namen[p] || "Gelöschtes Konto";
    };
    var sig = a.unterschriften || [];
    var mein = (erg.personen || []).filter(function(p) {
      return p.person === ich;
    })[0];
    var verw = a.status === "verworfen";
    var offenIch = !verw && !!mein && sig.indexOf(ich) < 0;
    var innen = zeile({
      klasse: "kas-anteil-zeile",
      titel: "Summe",
      sub: a.programm_cent ? esc("davon aus Programmen " + vz(ganz(a.programm_cent))) : "",
      rechts: betrag(ganz(a.basis_cent))
    });
    innen += (erg.posten || []).map(function(p) {
      return zeile({
        klasse: "kas-anteil-zeile",
        titel: esc(p.name),
        sub: esc((ARTEN[p.art] || p.art) + (p.wann === "nach" ? " · danach" + (p.person ? ", nur " + nm(p.person) : ", von jedem") : " · vor dem Aufteilen")),
        rechts: '<span class="kas-betrag kas-neg">−' + esc(H.euroText(ganz(p.cent))) + "</span>"
      });
    }).join("");
    innen += (erg.personen || []).map(function(p) {
      var hat = sig.indexOf(p.person) >= 0;
      return zeile({
        klasse: "kas-anteil-zeile",
        titel: esc(nm(p.person)),
        sub: esc(H.prozentText(p.bp) + (verw ? "" : hat ? " · unterschrieben" : " · Unterschrift offen")),
        rechts: betrag(ganz(p.cent))
      });
    }).join("");
    var knoepfe = (offenIch ? knopf("Unterschreiben", "kassa-n-sig", o.kassa, ' data-b="' + esc(a.id) + '" data-c="' + esc(String(mein.cent)) + '"', "btn") : "") + (o.darf && a.neueste && !verw ? knopf("Verwerfen", "kassa-n-verwerfen", o.kassa, ' data-b="' + esc(a.id) + '"', "btn-ghost btn-danger") : "");
    var unter = [ o.kassenName || "", verw ? "Verworfen" : offenIch ? "deine Unterschrift fehlt" : (erg.personen || []).length ? sig.length + " von " + erg.personen.length + " unterschrieben" : "", a.auto ? "automatisch" : "" ].filter(Boolean).join(" · ");
    var rechts = o.mein && mein ? mein.cent : ganz(a.basis_cent);
    return '<details class="kn-abr' + (verw ? " kn-verworfen" : "") + (offenIch ? " kn-offen" : "") + '"><summary>' + zeile({
      klasse: verw ? "kas-verworfen" : "",
      titel: esc(zeitraum(a)),
      sub: esc(unter),
      rechts: betrag(rechts)
    }) + "</summary>" + innen + (knoepfe ? '<div class="btn-row kn-abr-knoepfe">' + knoepfe + "</div>" : "") + "</details>";
  }
  function start(h, zwischen) {
    H = h;
    if (!Meins.laeuft && (!Meins.am || Date.now() - Meins.am > NEU_NACH_MS * 3)) {
      ladenMeins(true);
    }
    var d = Meins.daten;
    if (!d) {
      if (Meins.fehler && !Meins.laeuft) {
        return gruppe(zeile({
          titel: "Deine Kassen laden gerade nicht",
          sub: esc(fehlerSatz(Meins.fehler)),
          rechts: mini("Noch einmal", "kassa-n-meins", null)
        }), "kn-leer") + (zwischen || "");
      }
      return '<div class="card kas-held" role="status"><p class="kas-held-titel">Du hast bekommen</p><p class="kas-held-zahl"><span class="laedt">…</span></p></div>' + (zwischen || "");
    }
    var jetzt = d.heute.slice(0, 7);
    var m = monatWahl || jetzt;
    var namen = d.namen || {};
    var kasseVon = {};
    d.kassen.forEach(function(k) {
      kasseVon[k.id] = k;
    });
    var meine = d.eintraege.filter(function(a) {
      return a.status === "gilt" && a.mein_cent !== null;
    });
    var imMonat = meine.filter(function(a) {
      return String(a.bis).slice(0, 7) === m;
    });
    var summe = imMonat.reduce(function(s, a) {
      return s + a.mein_cent;
    }, 0);
    var sig = imMonat.reduce(function(s, a) {
      return s + (a.unterschrieben ? a.mein_cent : 0);
    }, 0);
    var html = '<div class="card kas-held"><div class="kas-held-kopf"><button type="button" class="mini-btn kas-held-pfeil" data-action="kassa-n-monat" data-w="-1" aria-label="Monat davor">‹</button><p class="kas-held-titel">' + esc("Du hast bekommen · " + monatName(m)) + '</p><button type="button" class="mini-btn kas-held-pfeil" data-action="kassa-n-monat" data-w="1" aria-label="Monat danach"' + (m >= jetzt ? " disabled" : "") + '>›</button></div><p class="kas-held-zahl">' + esc(H.euroText(summe)) + '</p><p class="kas-held-sub">' + esc(imMonat.length ? "unterschrieben " + H.euroText(sig) + (summe - sig > 0 ? " · offen " + H.euroText(summe - sig) : "") : "In diesem Monat noch keine Abrechnung.") + "</p></div>";
    var aktiv = d.kassen.filter(function(k) {
      return !k.archiviert;
    });
    var platz = function(k) {
      var seine = imMonat.filter(function(a) {
        return a.kassa === k.id;
      }).reduce(function(s, a) {
        return s + a.mein_cent;
      }, 0);
      var offen = meine.filter(function(a) {
        return a.kassa === k.id && !a.unterschrieben;
      }).length;
      return '<button type="button" class="card kas-platz" data-action="kassa-geh" data-k="' + esc(k.id) + '" aria-label="' + esc(k.name + " öffnen, " + H.euroText(seine) + " für dich in " + monatName(m) + (offen ? ", " + offen + " zu unterschreiben" : "")) + '"><span class="kas-platz-name">' + esc(k.name) + '</span><span class="kas-platz-progs">' + (k.programme.length ? k.programme.map(progLogo).join("") : '<span class="sub">ohne Programm</span>') + '</span><span class="kas-platz-zahl">' + esc(H.euroText(seine)) + '</span><span class="kas-platz-sub">' + (offen ? '<span class="kas-platz-offen">' + esc(offen + " zu unterschreiben") + "</span>" : "für dich") + "</span></button>";
    };
    var plaetze = aktiv.slice(0, PLAETZE).map(platz);
    while (plaetze.length < PLAETZE) {
      plaetze.push('<button type="button" class="card kas-platz kas-platz-frei" data-action="kassa-neu"><span class="kas-platz-plus" aria-hidden="true">+</span><span class="kas-platz-name">Kasse anlegen</span><span class="kas-platz-sub">Platz frei</span></button>');
    }
    var voll = aktiv.length >= PLAETZE;
    html += kopf("Deine Kassen · " + (voll ? "alle " + PLAETZE + " belegt" : aktiv.length + " von " + PLAETZE), "kn-g-plaetze", info("Höchstens drei Kassen. In jede kommen beliebig viele Programme, auch dasselbe in mehrere. Jede Kasse rechnet für sich.")) + '<div class="kas-plaetze">' + plaetze.join("") + "</div>";
    if (aktiv.length > PLAETZE) {
      html += gruppe(aktiv.slice(PLAETZE).map(function(k) {
        return zeile({
          titel: esc(k.name),
          sub: "Mehr als drei: archiviere eine, wenn du sie nicht mehr brauchst.",
          rechts: mini("Öffnen", "kassa-geh", k.id)
        });
      }).join(""), "kas-weitere");
    }
    if (voll && zwischen) {
      html += '<p class="sub kn-voll-hinweis" role="note">Alle drei Plätze sind belegt. Eine Einladung annehmen geht erst, wenn du eine Kasse archivierst oder aus einer austrittst.</p>';
    }
    html += zwischen || "";
    var offenL = meine.filter(function(a) {
      return !a.unterschrieben;
    });
    if (offenL.length) {
      html += kopf("Zu unterschreiben (" + offenL.length + ")", "kn-g-sig") + gruppe(offenL.slice(0, 20).map(function(a) {
        var k = kasseVon[a.kassa];
        return zeile({
          titel: esc(H.euroText(a.mein_cent)),
          sub: esc((k ? k.name + " · " : "") + zeitraum(a)),
          rechts: mini("Ansehen", "kassa-geh", a.kassa) + mini("Unterschreiben", "kassa-n-sig", a.kassa, ' data-b="' + esc(a.id) + '" data-c="' + esc(String(a.mein_cent)) + '"')
        });
      }).join(""), "kas-sig-liste", "kn-g-sig");
    }
    if (d.eintraege.length) {
      html += '<details class="kas-verlauf kas-verlauf-meins"><summary class="kicker n-gruppe-kopf kas-gruppe-kopf">' + esc("Verlauf (" + d.eintraege.length + ")") + "</summary>" + gruppe(d.eintraege.slice(0, 60).map(function(a) {
        return abrechnungHtml(a, namen, d.ich, {
          kassa: a.kassa,
          kassenName: kasseVon[a.kassa] ? kasseVon[a.kassa].name : "",
          mein: true
        });
      }).join(""), "kas-abrechnungen") + "</details>";
    }
    return html;
  }
  function abschnitte(k, h, kd) {
    H = h;
    var e = eintrag(k);
    if (!e.daten && !e.laeuft && !e.fehler) {
      laden(k, true);
    } else if (e.daten && Date.now() - e.am > NEU_NACH_MS * 3 && !e.laeuft) {
      laden(k, false);
    }
    var d = e.daten;
    if (!d) {
      if (e.fehler && !e.laeuft) {
        var nein = e.fehler.status === 503 || /nicht eingerichtet/i.test(e.fehler.message || "");
        return {
          oben: "",
          haupt: kopf("Geld", "kn-g-geld") + gruppe(zeile({
            titel: nein ? "Die Kasse ist auf dem Server noch nicht eingerichtet." : "Das Geld lädt gerade nicht.",
            sub: esc(nein ? "Die Abrechnungen unten bleiben, wie sie waren." : fehlerSatz(e.fehler)),
            rechts: nein ? "" : mini("Noch einmal", "kassa-n-neu", k)
          }), "kn-leer", "kn-g-geld")
        };
      }
      return {
        oben: "",
        haupt: kopf("Geld", "kn-g-geld") + gruppe('<div class="row n-zeile kas-zeile"><div class="row-main"><div class="row-title"><span class="laedt">…</span></div></div></div>', "kas-laedt-gruppe", "kn-g-geld")
      };
    }
    var darf = !!d.darf;
    var inhaber = d.rolle === "inhaber";
    var oben = offenKarte(k, d, inhaber, darf);
    var haupt = programmeGruppe(k, d, inhaber && darf) + anteileGruppe(k, d, darf) + postenGruppe(k, d, darf) + buchungenGruppe(k, d, darf) + abrechnungenGruppe(k, d, darf) + autoKarte(k, d, inhaber);
    return {
      oben: oben,
      haupt: haupt
    };
  }
  function offenKarte(k, d, inhaber, darf) {
    var hand = ganz(d.hand_offen);
    var summe = hand;
    var zeilen = "";
    var unklar = false;
    if (d.alt_offen) {
      zeilen += zeile({
        titel: "Eine alte Abrechnung ist noch nicht abgeschlossen",
        sub: "Sie zuerst abschließen oder verwerfen. Erst danach rechnet die Kasse neu ab, sonst zählte Geld doppelt."
      });
    }
    aktive(d, d.heute).forEach(function(p) {
      var name = esc(progName(p.programm));
      if (!inhaber) {
        unklar = true;
        zeilen += zeile({
          fuehrung: progLogo(p.programm),
          titel: name,
          sub: "Die Zahl rechnet der Inhaber beim Abrechnen."
        });
        return;
      }
      var x = Zahl[zahlenSchl(k, p.programm)];
      if (!x) {
        zahlenLaden(k, p.programm, false);
        x = Zahl[zahlenSchl(k, p.programm)];
      }
      if (!x || x.laeuft) {
        unklar = true;
        zeilen += zeile({
          fuehrung: progLogo(p.programm),
          titel: name,
          sub: "wird geholt …",
          rechts: '<span class="laedt">…</span>'
        });
        return;
      }
      var r = x.stand === "da" ? programmRechnung(k, p.programm, d.heute) : null;
      if (r && r.ok) {
        summe += r.ergebnis;
        zeilen += zeile({
          fuehrung: progLogo(p.programm),
          titel: name,
          sub: esc("seit " + tagText(p.von)),
          rechts: betrag(r.ergebnis)
        });
      } else {
        unklar = true;
        zeilen += zeile({
          fuehrung: progLogo(p.programm),
          titel: name,
          sub: esc(r ? r.fehler : x.warum || "Die Zahlen kamen gerade nicht."),
          rechts: mini("Neu holen", "kassa-n-zahlen", k, ' data-p="' + esc(p.programm) + '"')
        });
      }
    });
    if (hand || !(d.programme || []).length) {
      zeilen += zeile({
        titel: "Von Hand gebucht",
        rechts: betrag(hand)
      });
    }
    var kopfHtml = '<div class="card kas-held kas-held-kasse"><p class="kas-held-titel">' + (unklar ? "Offen, soweit bekannt" : "Offen zum Aufteilen") + '</p><p class="kas-held-zahl">' + esc(summe < 0 ? vz(summe) : H.euroText(summe)) + '</p><p class="kas-held-sub">' + esc(d.fest ? "Abgerechnet bis " + tagText(d.fest) : "Noch nie abgerechnet") + "</p>" + (darf ? '<div class="btn-row kas-held-knoepfe">' + knopf("Neue Abrechnung", "kassa-n-abrechnen", k, ' id="kassa-n-abrechnen"', "btn") + knopf("Buchung", "kassa-n-buchung", k) + "</div>" : "") + "</div>";
    var sig = (d.abrechnungen || []).filter(function(a) {
      return a.status === "gilt" && ((a.ergebnis || {}).personen || []).some(function(p) {
        return p.person === d.ich;
      }) && (a.unterschriften || []).indexOf(d.ich) < 0;
    });
    var sigHtml = sig.length ? kopf("Deine Unterschrift fehlt", "kn-g-sig") + gruppe(sig.slice(0, 6).map(function(a) {
      var mein = a.ergebnis.personen.filter(function(p) {
        return p.person === d.ich;
      })[0];
      return zeile({
        titel: esc(H.euroText(mein.cent)),
        sub: esc(zeitraum(a)),
        rechts: mini("Unterschreiben", "kassa-n-sig", k, ' data-b="' + esc(a.id) + '" data-c="' + esc(String(mein.cent)) + '"')
      });
    }).join(""), "kas-sig-liste", "kn-g-sig") : "";
    return kopfHtml + sigHtml + (zeilen ? gruppe(zeilen, "kas-raum-gruppe") : "");
  }
  function programmeGruppe(k, d, darfWaehlen) {
    var z = (d.programme || []).map(function(p) {
      return zeile({
        fuehrung: progLogo(p.programm),
        titel: esc(progName(p.programm)),
        sub: esc("zählt ab " + tagText(p.ab))
      });
    }).join("");
    return kopf("Programme", "kn-g-prog", darfWaehlen ? mini("Wählen", "kassa-n-programme", k) : "") + gruppe(z || zeile({
      titel: "Kein Programm",
      sub: darfWaehlen ? "Wähle deine Programme, dann zählen ihre Ergebnisse mit." : "Programme verbindet der Inhaber."
    }), "kas-programme", "kn-g-prog");
  }
  function autoKarte(k, d, inhaber) {
    if (!inhaber && !d.auto) {
      return "";
    }
    return '<div class="card kas-selbst"><label class="kas-schalter" for="kassa-n-auto-' + esc(k) + '"><input type="checkbox" id="kassa-n-auto-' + esc(k) + '" role="switch" data-action="kassa-n-auto" data-k="' + esc(k) + '"' + (d.auto ? " checked" : "") + (inhaber && d.darf ? "" : " disabled") + '><span class="kas-schalter-text">Jeden Monat automatisch abrechnen</span></label>' + info("Öffnet der Inhaber diese Kasse und der vorige Monat ist noch nicht abgerechnet, rechnet COMMONS ihn ab. Es gilt sofort. Ist nichts zu verteilen, passiert nichts; ein Minus zählt im nächsten Monat mit.") + "</div>";
  }
  function anteileGruppe(k, d, darf) {
    var z = d.leute.filter(function(l) {
      return l.bp > 0;
    }).map(function(l) {
      return zeile({
        fuehrung: H.avatar(l.name),
        titel: esc(l.name),
        rechts: '<span class="kas-betrag">' + esc(H.prozentText(l.bp)) + "</span>"
      });
    }).join("");
    var warn = d.anteile_summe !== VOLL ? zeile({
      klasse: "kas-neg",
      titel: "Noch nicht 100 %",
      sub: esc("Zusammen " + H.prozentText(d.anteile_summe) + ". Ohne 100 % rechnet die Kasse nicht ab.")
    }) : "";
    return kopf("Aufteilen", "kn-g-anteile", darf ? mini("Ändern", "kassa-n-anteile", k) : "") + gruppe(z + warn || zeile({
      titel: "Noch keine Anteile",
      sub: "Wer bekommt wie viel?"
    }), "kas-anteile", "kn-g-anteile");
  }
  function postenText(p) {
    return p.modus === "prozent" ? H.prozentText(p.bp) : H.euroText(p.cent);
  }
  function postenGruppe(k, d, darf) {
    var nm = function(p) {
      var l = d.leute.filter(function(x) {
        return x.person === p;
      })[0];
      return l ? l.name : "einer Person";
    };
    var z = (d.posten || []).map(function(p) {
      var wann = p.wann === "nach" ? "danach, " + (p.person ? "nur bei " + nm(p.person) : "bei jedem") : "vor dem Aufteilen";
      return zeile({
        titel: esc(p.name),
        sub: esc((ARTEN[p.art] || p.art) + " · " + wann),
        rechts: '<span class="kas-betrag">' + esc(postenText(p)) + "</span>"
      });
    }).join("");
    return kopf("Abzüge", "kn-g-posten", darf ? mini("Ändern", "kassa-n-posten", k) : "") + gruppe(z || zeile({
      titel: "Keine Abzüge",
      sub: "Steuer, Kosten oder Anteile für andere: vor dem Aufteilen oder danach."
    }), "kas-posten", "kn-g-posten");
  }
  function buchungenGruppe(k, d, darf) {
    var b = d.buchungen || [];
    if (!b.length) {
      return "";
    }
    var z = b.map(function(x) {
      return zeile({
        titel: esc(x.text || (x.cent < 0 ? "Verlust" : "Gewinn")),
        sub: esc(tagText(x.tag)),
        rechts: betrag(ganz(x.cent)) + (darf && !x.abrechnung ? ' <button type="button" class="mini-btn" data-action="kassa-n-buchung-weg" data-k="' + esc(k) + '" data-b="' + esc(x.id) + '" aria-label="Buchung löschen">✕</button>' : "")
      });
    }).join("");
    return kopf("Von Hand, noch offen", "kn-g-buch") + gruppe(z, "kas-buchungen", "kn-g-buch");
  }
  function abrechnungenGruppe(k, d, darf) {
    var l = d.abrechnungen || [];
    if (!l.length) {
      return "";
    }
    return kopf("Abrechnungen", "kn-g-abr") + gruppe(l.map(function(a) {
      return abrechnungHtml(a, d.namen, d.ich, {
        kassa: k,
        darf: darf
      });
    }).join(""), "kas-abrechnungen", "kn-g-abr");
  }
  function blatt(titel, inhalt, knoepfe) {
    UI.openSheet('<div class="sheet-title">' + esc(titel) + '</div><div id="kassa-n-blatt">' + inhalt + '</div><div class="btn-row kn-blatt-fuss">' + knoepfe + "</div>");
  }
  var ABBRECHEN = '<button type="button" class="btn-ghost" data-action="close-sheet">Abbrechen</button>';
  var MELDUNG = '<p class="sub kas-neg" id="kassa-n-meldung" role="alert"></p>';
  function meldung(t) {
    var m = document.getElementById("kassa-n-meldung");
    if (m) {
      m.textContent = t || "";
    } else if (t) {
      UI.toast(t);
    }
  }
  function lesen(id) {
    var f = document.getElementById(id);
    return f ? String(f.value || "") : "";
  }
  function programmeBlatt(k) {
    var d = eintrag(k).daten;
    if (!d) {
      return;
    }
    var erster = d.heute.slice(0, 8) + "01";
    var z = (window.UI ? UI.PROGRAMM_RAEUME : []).map(function(p) {
      var da = (d.programme || []).filter(function(x) {
        return x.programm === p.id;
      })[0];
      return '<div class="kn-prog-zeile"><label class="kn-prog-wahl">' + progLogo(p.id) + '<span class="kn-prog-name">' + esc(p.name) + '</span><input type="checkbox" data-prog="' + esc(p.id) + '"' + (da ? " checked" : "") + '></label><label class="kn-prog-ab">zählt ab <input type="date" data-ab="' + esc(p.id) + '" value="' + esc(da ? da.ab : erster) + '" max="' + esc(d.heute) + '"></label></div>';
    }).join("");
    blatt("Programme", '<p class="sub">Deine Programme in dieser Kasse. Es zählt, was ab dem Tag ausgewertet wird.</p>' + z + MELDUNG, ABBRECHEN + '<button type="button" class="btn" data-action="kassa-n-prog-los" data-k="' + esc(k) + '">Speichern</button>');
  }
  function programmeLos(k, el) {
    var liste = [];
    var haken = document.querySelectorAll("#kassa-n-blatt input[data-prog]");
    for (var i = 0; i < haken.length; i++) {
      if (!haken[i].checked) {
        continue;
      }
      var p = haken[i].getAttribute("data-prog");
      var f = document.querySelector('#kassa-n-blatt input[data-ab="' + p + '"]');
      if (!f || !istTag(f.value)) {
        meldung(progName(p) + ": bitte einen ersten Tag wählen.");
        return;
      }
      liste.push({
        programm: p,
        ab: f.value
      });
    }
    el.disabled = true;
    H.ruf("kassa_n_programme", {
      kassa: k,
      programme: liste
    }).then(function() {
      Zahl = {};
      UI.closeSheet();
      UI.toast("Gespeichert.");
      nochMal(k);
    }, function(e) {
      el.disabled = false;
      meldung(fehlerSatz(e));
    });
  }
  function anteileBlatt(k) {
    var d = eintrag(k).daten;
    if (!d) {
      return;
    }
    Entwurf.k = k;
    var z = d.leute.map(function(l, i) {
      return '<div class="kas-feldzeile"><label for="kn-an-' + i + '">' + esc(l.name) + '</label><input id="kn-an-' + i + '" type="text" inputmode="decimal" autocomplete="off" data-person="' + esc(l.person) + '" value="' + esc(l.bp ? H.prozentFeld(l.bp) : "") + '" data-action="kassa-n-an-summe" placeholder="0"> %</div>';
    }).join("");
    blatt("Aufteilen", '<p class="sub">Prozent je Person, zusammen 100. Wer nicht in der Kasse ist, kommt als Abzug dazu.</p>' + z + '<div class="btn-row"><button type="button" class="mini-btn" data-action="kassa-n-an-gleich">Gleich aufteilen</button></div><p class="sub" id="kn-an-summe" aria-live="polite"></p>' + MELDUNG, ABBRECHEN + '<button type="button" class="btn" data-action="kassa-n-an-los" data-k="' + esc(k) + '">Speichern</button>');
    anteileSumme();
  }
  function anteileGleich() {
    var felder = document.querySelectorAll("#kassa-n-blatt input[data-person]");
    var n = felder.length;
    if (!n) {
      return;
    }
    var je = Math.floor(VOLL / n);
    for (var i = 0; i < n; i++) {
      felder[i].value = H.prozentFeld(je + (i < VOLL - je * n ? 1 : 0));
    }
    anteileSumme();
  }
  function anteileLesen() {
    var felder = document.querySelectorAll("#kassa-n-blatt input[data-person]");
    var liste = [], summe = 0;
    for (var i = 0; i < felder.length; i++) {
      var t = String(felder[i].value || "").trim();
      var p = t === "" ? {
        bp: 0
      } : H.bpAus(t);
      if (p.fehler) {
        return {
          fehler: p.fehler
        };
      }
      var bp = p.bp || 0;
      summe += bp;
      if (bp > 0) {
        liste.push({
          person: felder[i].getAttribute("data-person"),
          bp: bp
        });
      }
    }
    return {
      liste: liste,
      summe: summe
    };
  }
  function anteileSumme() {
    var s = document.getElementById("kn-an-summe");
    if (!s) {
      return;
    }
    var r = anteileLesen();
    s.textContent = r.fehler ? r.fehler : "Zusammen: " + H.prozentText(r.summe) + (r.summe === VOLL ? "" : " (es müssen 100 sein)");
  }
  function anteileLos(k, el) {
    var r = anteileLesen();
    if (r.fehler) {
      meldung(r.fehler);
      return;
    }
    if (r.summe !== VOLL || !r.liste.length) {
      meldung("Die Anteile müssen zusammen genau 100 % ergeben.");
      return;
    }
    el.disabled = true;
    H.ruf("kassa_n_anteile", {
      kassa: k,
      anteile: r.liste
    }).then(function() {
      UI.closeSheet();
      UI.toast("Gespeichert.");
      nochMal(k);
    }, function(e) {
      el.disabled = false;
      meldung(fehlerSatz(e));
    });
  }
  function wahl(klasse, label, optionen, wert) {
    return '<select aria-label="' + esc(label) + '" class="' + klasse + '">' + optionen.map(function(o) {
      return '<option value="' + esc(o[0]) + '"' + (String(wert || "") === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("") + "</select>";
  }
  function postenZeileHtml(p, i, leute) {
    return '<fieldset class="kn-posten-zeile"><legend class="sr-only">Abzug ' + (i + 1) + '</legend><input type="text" maxlength="40" placeholder="Name, z. B. Steuer" aria-label="Name" value="' + esc(p.name) + '" class="kn-p-name"><button type="button" class="mini-btn kn-p-x" data-action="kassa-n-p-weg" data-i="' + i + '" aria-label="Abzug entfernen">✕</button><input type="text" inputmode="decimal" aria-label="Wert" class="kn-p-wert" value="' + esc(p.wert) + '" placeholder="0">' + wahl("kn-p-modus", "Prozent oder Euro", [ [ "prozent", "%" ], [ "betrag", "€" ] ], p.modus) + wahl("kn-p-wann", "Wann abziehen", [ [ "vor", "vor dem Aufteilen" ], [ "nach", "danach" ] ], p.wann) + wahl("kn-p-person", "Bei wem (nur danach)", [ [ "", "bei jedem" ] ].concat(leute.map(function(l) {
      return [ l.person, "nur " + l.name ];
    })), p.person) + wahl("kn-p-art", "Art", Object.keys(ARTEN).map(function(a) {
      return [ a, ARTEN[a] ];
    }), p.art) + "</fieldset>";
  }
  function postenAusDom() {
    var z = document.querySelectorAll("#kassa-n-blatt .kn-posten-zeile"), l = [];
    var w = function(x, s) {
      var f = x.querySelector(s);
      return f ? f.value : "";
    };
    for (var i = 0; i < z.length; i++) {
      l.push({
        name: w(z[i], ".kn-p-name"),
        art: w(z[i], ".kn-p-art"),
        modus: w(z[i], ".kn-p-modus"),
        wert: w(z[i], ".kn-p-wert"),
        wann: w(z[i], ".kn-p-wann"),
        person: w(z[i], ".kn-p-person")
      });
    }
    return l;
  }
  function postenBlatt(k, liste) {
    var d = eintrag(k).daten;
    if (!d) {
      return;
    }
    Entwurf.k = k;
    var l = liste || (d.posten || []).map(function(p) {
      return {
        name: p.name,
        art: p.art,
        modus: p.modus,
        wann: p.wann || "vor",
        person: p.person || "",
        wert: p.modus === "prozent" ? H.prozentFeld(p.bp) : H.euroFeld(p.cent)
      };
    });
    blatt("Abzüge", '<p class="sub">Vor dem Aufteilen: vom Gesamten. Danach: vom Anteil jeder Person oder nur einer. Reihenfolge wie hier.</p>' + l.map(function(p, i) {
      return postenZeileHtml(p, i, d.leute);
    }).join("") + '<div class="btn-row"><button type="button" class="btn-ghost" data-action="kassa-n-p-neu">+ Abzug</button></div>' + MELDUNG, ABBRECHEN + '<button type="button" class="btn" data-action="kassa-n-p-los" data-k="' + esc(k) + '">Speichern</button>');
    postenWannPruefen();
  }
  function postenWannPruefen() {
    var z = document.querySelectorAll("#kassa-n-blatt .kn-posten-zeile");
    for (var i = 0; i < z.length; i++) {
      var w = z[i].querySelector(".kn-p-wann"), p = z[i].querySelector(".kn-p-person");
      if (w && p) {
        p.disabled = w.value !== "nach";
        if (p.disabled) {
          p.value = "";
        }
      }
    }
  }
  function postenLos(k, el) {
    var l = postenAusDom(), aus = [];
    for (var i = 0; i < l.length; i++) {
      var p = l[i];
      if (!String(p.name || "").trim()) {
        meldung("Jeder Abzug braucht einen Namen.");
        return;
      }
      var z = {
        name: p.name.trim(),
        art: p.art,
        modus: p.modus,
        wann: p.wann === "nach" ? "nach" : "vor"
      };
      if (z.wann === "nach" && p.person) {
        z.person = p.person;
      }
      if (p.modus === "prozent") {
        var b = H.bpAus(p.wert);
        if (b.fehler || b.leer || !(b.bp >= 1)) {
          meldung(p.name + ": " + (b.fehler || "bitte Prozent zwischen 0,01 und 100 eintippen."));
          return;
        }
        z.bp = b.bp;
      } else {
        var c = H.centAus(p.wert);
        if (c.fehler || c.leer || !(c.cent >= 1)) {
          meldung(p.name + ": " + (c.fehler || "bitte einen Betrag eintippen."));
          return;
        }
        z.cent = c.cent;
      }
      aus.push(z);
    }
    el.disabled = true;
    H.ruf("kassa_n_posten", {
      kassa: k,
      posten: aus
    }).then(function() {
      UI.closeSheet();
      UI.toast("Gespeichert.");
      nochMal(k);
    }, function(e) {
      el.disabled = false;
      meldung(fehlerSatz(e));
    });
  }
  function buchungBlatt(k) {
    var d = eintrag(k).daten;
    if (!d) {
      return;
    }
    blatt("Buchung eintragen", '<p class="sub">Geld, das außerhalb der Programme dazukam oder wegging. Es zählt in der nächsten Abrechnung mit.</p><label class="lbl" for="kn-b-betrag">Betrag</label><input type="text" id="kn-b-betrag" inputmode="decimal" autocomplete="off" placeholder="0,00"><label class="lbl" for="kn-b-art">Art</label><select id="kn-b-art"><option value="plus">Dazu (plus)</option><option value="minus">Weg (minus)</option></select><label class="lbl" for="kn-b-tag">Tag</label><input type="date" id="kn-b-tag" value="' + esc(d.heute) + '" max="' + esc(d.heute) + '"' + (d.fest ? ' min="' + esc(tagPlus(d.fest, 1)) + '"' : "") + '><label class="lbl" for="kn-b-text">Wofür (freiwillig)</label><input type="text" id="kn-b-text" maxlength="80" autocomplete="off">' + MELDUNG, ABBRECHEN + '<button type="button" class="btn" data-action="kassa-n-b-los" data-k="' + esc(k) + '">Eintragen</button>');
  }
  function buchungLos(k, el) {
    var c = H.centAus(lesen("kn-b-betrag"));
    if (c.fehler || c.leer || !(c.cent >= 1)) {
      meldung(c.fehler || "Bitte einen Betrag eintippen.");
      return;
    }
    var cent = lesen("kn-b-art") === "minus" ? -c.cent : c.cent;
    el.disabled = true;
    H.ruf("kassa_n_buchung_neu", {
      kassa: k,
      tag: lesen("kn-b-tag"),
      cent: cent,
      text: lesen("kn-b-text")
    }).then(function() {
      UI.closeSheet();
      UI.toast("Eingetragen.");
      nochMal(k);
    }, function(e) {
      el.disabled = false;
      meldung(fehlerSatz(e));
    });
  }
  var WAHL = [ [ "alles", "Alles offen" ], [ "vormonat", "Voriger Monat" ], [ "zwei", "2 Wochen" ], [ "woche", "1 Woche" ], [ "datum", "Bis zu einem Tag" ], [ "betrag", "Fester Betrag" ] ];
  var ZEITRAUM_ARTEN = [ "alles", "vormonat", "zwei", "woche" ];
  function bisVon(art, von, heute) {
    if (art === "vormonat") {
      var e = tagPlus(heute.slice(0, 7) + "-01", -1);
      return e >= von ? e : null;
    }
    var b = art === "woche" ? tagPlus(von, 6) : art === "zwei" ? tagPlus(von, 13) : heute;
    return b > heute ? heute : b;
  }
  var Warte = {};
  function nurBetrag(d) {
    return (d.programme || []).length > 0 && d.rolle !== "inhaber";
  }
  function varianten(d) {
    if (nurBetrag(d)) {
      return [ {
        art: "betrag",
        titel: "Fester Betrag"
      } ];
    }
    var von = ersterTag(d), liste = [], gesehen = {};
    if (von <= d.heute) {
      ZEITRAUM_ARTEN.forEach(function(art) {
        var bis = bisVon(art, von, d.heute);
        if (!bis || gesehen[bis]) {
          return;
        }
        gesehen[bis] = true;
        var titel = art === "vormonat" ? "Bis Ende " + MONATE[Number(bis.slice(5, 7)) - 1] : WAHL.filter(function(w) {
          return w[0] === art;
        })[0][1];
        liste.push({
          art: art,
          titel: titel,
          von: von,
          bis: bis
        });
      });
      liste.push({
        art: "datum",
        titel: "Bis zu einem Tag",
        von: von
      });
    }
    liste.push({
      art: "betrag",
      titel: "Fester Betrag"
    });
    return liste;
  }
  function abrechnenBlatt(k) {
    var d = eintrag(k).daten;
    if (!d) {
      return;
    }
    Entwurf.k = k;
    var liste = varianten(d);
    if (!liste.some(function(v) {
      return v.art === Entwurf.art;
    })) {
      Entwurf.art = liste[0].art;
    }
    var von = ersterTag(d);
    var feld = "";
    if (Entwurf.art === "betrag") {
      feld = '<label class="lbl" for="kn-a-betrag">Wie viel auszahlen?</label><input type="text" id="kn-a-betrag" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(Entwurf.betrag || "") + '" data-action="kassa-n-a-vor"><p class="sub">Wird vom offenen Stand abgezogen, damit nichts doppelt zählt.</p>';
    } else if (Entwurf.art === "datum") {
      if (!istTag(Entwurf.bis) || Entwurf.bis < von || Entwurf.bis > d.heute) {
        Entwurf.bis = d.heute;
      }
      feld = '<label class="lbl" for="kn-a-bis">Bis einschließlich</label><input type="date" id="kn-a-bis" value="' + esc(Entwurf.bis) + '" min="' + esc(von) + '" max="' + esc(d.heute) + '" data-action="kassa-n-a-vor">';
    }
    var stand = von > d.heute ? "Bis heute ist alles abgerechnet. Es geht nur ein fester Betrag." : "Offen seit " + tagText(von) + (d.fest ? " · abgerechnet bis " + tagText(d.fest) : " · noch nie abgerechnet");
    blatt("Neue Abrechnung", '<p class="sub kn-a-stand">' + esc(stand) + '</p><div class="card karte-liste n-gruppe kas-gruppe kn-a-wahl" id="kn-a-wahl" role="radiogroup" aria-label="Was abrechnen">' + wahlZeilen(k) + "</div>" + feld + '<div id="kn-a-vorschau" aria-live="polite"></div>' + MELDUNG, ABBRECHEN + '<button type="button" class="btn" id="kassa-n-a-los" data-action="kassa-n-a-los" data-k="' + esc(k) + '">Abrechnen</button>');
    vorschau(k);
    var f = document.getElementById(Entwurf.art === "betrag" ? "kn-a-betrag" : "kn-a-bis");
    if (f && Entwurf.art === "betrag" && !Entwurf.betrag) {
      try {
        f.focus();
      } catch (e) {}
    }
  }
  function wahlZeilen(k) {
    var d = eintrag(k).daten;
    return varianten(d).map(function(v) {
      var an = Entwurf.art === v.art;
      var sub = "", rechts = "";
      if (v.art === "betrag") {
        var c = an && Entwurf.betrag ? H.centAus(Entwurf.betrag) : null;
        sub = "Einen Betrag eintippen";
        rechts = c && !c.fehler && !c.leer && c.cent >= 1 ? betrag(c.cent) : '<span class="kn-a-weiter" aria-hidden="true">›</span>';
      } else {
        var bis = v.art === "datum" ? an ? Entwurf.bis : null : v.bis;
        sub = bis ? tagText(v.von) + " bis " + tagText(bis) : "Tag wählen";
        var r = bis ? rechnungFuer(k, v.art, bis) : null;
        rechts = !r ? '<span class="kn-a-weiter" aria-hidden="true">›</span>' : r.wartet ? '<span class="laedt">…</span>' : r.fehler ? '<span class="sub">nicht möglich</span>' : betrag(r.programm + r.hand);
      }
      return '<button type="button" role="radio" aria-checked="' + (an ? "true" : "false") + '" class="row n-zeile kas-zeile kn-a-zeile' + (an ? " kn-a-an" : "") + '" data-action="kassa-n-a-art" data-k="' + esc(k) + '" data-w="' + v.art + '"><span class="kn-a-punkt" aria-hidden="true"></span><span class="row-main kas-zeile-text"><span class="row-title">' + esc(v.titel) + '</span><span class="row-sub">' + esc(sub) + '</span></span><span class="row-right kas-zeile-rechts">' + rechts + "</span></button>";
    }).join("");
  }
  function rechnungFuer(k, art, bis) {
    var d = eintrag(k).daten;
    var anteile = d.leute.filter(function(l) {
      return l.bp > 0;
    }).map(function(l) {
      return {
        person: l.person,
        bp: l.bp
      };
    });
    var von = ersterTag(d);
    if (von > d.heute) {
      return {
        fehler: "Bis heute ist alles abgerechnet."
      };
    }
    if (!istTag(bis) || bis < von || bis > d.heute) {
      return {
        fehler: "Bitte einen Tag zwischen " + tagText(von) + " und heute wählen."
      };
    }
    var teile = [], pc = 0, wartet = false, fehler = "";
    aktive(d, bis).forEach(function(p) {
      var s = zahlenSchl(k, p.programm);
      var x = Zahl[s];
      if (!x || x.laeuft) {
        wartet = true;
        if (!Warte[s]) {
          Warte[s] = true;
          zahlenLaden(k, p.programm, false, function() {
            Warte[s] = false;
            vorschau(k);
          });
        }
        return;
      }
      var r = x.stand === "da" ? programmRechnung(k, p.programm, bis) : null;
      if (!r || !r.ok) {
        fehler = progName(p.programm) + ": " + (r ? r.fehler : x.warum || "Die Zahlen kamen gerade nicht.");
        return;
      }
      pc += r.ergebnis;
      teile.push({
        programm: p.programm,
        r: r,
        x: x
      });
    });
    if (fehler) {
      return {
        fehler: fehler
      };
    }
    if (wartet) {
      return {
        wartet: true,
        fehler: "Holt die Zahlen aus deinen Programmen …"
      };
    }
    var hand = handSumme(d, von, bis);
    return {
      von: von,
      bis: bis,
      teile: teile,
      programm: pc,
      hand: hand,
      rr: rechnen(pc + hand, d.posten || [], anteile)
    };
  }
  function vorschauRechnung(k) {
    var d = eintrag(k).daten;
    var anteile = d.leute.filter(function(l) {
      return l.bp > 0;
    }).map(function(l) {
      return {
        person: l.person,
        bp: l.bp
      };
    });
    if (Entwurf.art === "betrag") {
      var t = lesen("kn-a-betrag");
      Entwurf.betrag = t;
      var c = H.centAus(t);
      if (c.fehler || c.leer || !(c.cent >= 1)) {
        return {
          fehler: c.fehler || "Tippe den Betrag ein."
        };
      }
      return {
        betrag: c.cent,
        rr: rechnen(c.cent, d.posten || [], anteile)
      };
    }
    var bis = Entwurf.art === "datum" ? lesen("kn-a-bis") : bisVon(Entwurf.art, ersterTag(d), d.heute);
    Entwurf.bis = bis;
    return rechnungFuer(k, Entwurf.art, bis);
  }
  function vorWas(posten, person) {
    var n = posten.filter(function(p) {
      return p.wann === "nach" && (!p.person || p.person === person);
    }).map(function(p) {
      return p.name;
    });
    if (!n.length) {
      return "vor den Abzügen danach";
    }
    return "vor " + (n.length === 1 ? n[0] : n.slice(0, -1).join(", ") + " und " + n[n.length - 1]);
  }
  function vorschau(k) {
    var el = document.getElementById("kn-a-vorschau");
    var d = eintrag(k).daten;
    if (!el || !d) {
      return;
    }
    var v = vorschauRechnung(k);
    var w = document.getElementById("kn-a-wahl");
    if (w) {
      w.innerHTML = wahlZeilen(k);
    }
    var los = document.getElementById("kassa-n-a-los");
    if (v.fehler) {
      el.innerHTML = '<p class="sub">' + esc(v.fehler) + "</p>";
      if (los) {
        los.disabled = true;
      }
      return;
    }
    var z = "";
    if (v.betrag === void 0) {
      z += zeile({
        klasse: "kas-zeitraum",
        titel: esc(tagText(v.von) + " bis " + tagText(v.bis))
      });
      v.teile.forEach(function(t) {
        z += zeile({
          fuehrung: progLogo(t.programm),
          titel: esc(progName(t.programm)),
          rechts: betrag(t.r.ergebnis)
        });
      });
      if (v.hand || !v.teile.length) {
        z += zeile({
          titel: "Von Hand",
          rechts: betrag(v.hand)
        });
      }
    }
    z += zeile({
      klasse: "kas-summe-zeile",
      titel: "Zusammen",
      rechts: betrag(v.betrag === void 0 ? v.programm + v.hand : v.betrag)
    });
    if (v.rr.ok) {
      var nm = function(p) {
        var l = d.leute.filter(function(x) {
          return x.person === p;
        })[0];
        return l ? l.name : "Gelöschtes Konto";
      };
      v.rr.ergebnis.posten.forEach(function(p) {
        z += zeile({
          titel: esc(p.name),
          sub: esc(p.wann === "nach" ? "danach" + (p.person ? ", nur " + nm(p.person) : "") : "vor dem Aufteilen"),
          rechts: '<span class="kas-betrag kas-neg">−' + esc(H.euroText(p.cent)) + "</span>"
        });
      });
      v.rr.ergebnis.personen.forEach(function(p) {
        z += zeile({
          fuehrung: H.avatar(nm(p.person)),
          titel: esc(nm(p.person)),
          sub: esc(H.prozentText(p.bp) + (p.cent !== p.brutto ? " · " + H.euroText(p.brutto) + " " + vorWas(v.rr.ergebnis.posten, p.person) : "")),
          rechts: betrag(p.cent)
        });
      });
    } else {
      z += '<p class="sub kas-neg">' + esc(v.rr.fehler) + (v.rr.code === "nichts_zu_verteilen" && v.betrag === void 0 ? " Der Zeitraum bleibt offen, ein Minus zählt später mit." : "") + "</p>";
    }
    el.innerHTML = gruppe(z, "kas-raum-gruppe");
    if (los) {
      los.disabled = !v.rr.ok || !!d.alt_offen;
    }
  }
  function koerperVon(k, teile) {
    var raume = {};
    teile.forEach(function(t) {
      var b = RaumAbrechnung.koerper(k, t.x.st, t.r, quelleVon(t.x));
      delete b.kassa;
      raume[t.programm] = b;
    });
    return raume;
  }
  function abrechnenLos(k, el) {
    var v = vorschauRechnung(k);
    if (v.fehler || !v.rr.ok) {
      meldung(v.fehler || v.rr.fehler);
      return;
    }
    var body = {
      kassa: k
    };
    if (v.betrag !== void 0) {
      body.art = "betrag";
      body.cent = v.betrag;
    } else if (v.teile.length) {
      body.bis = v.bis;
      body.raume = koerperVon(k, v.teile);
    } else {
      body.von = v.von;
      body.bis = v.bis;
    }
    el.disabled = true;
    H.ruf("kassa_n_abrechnen", body).then(function() {
      Zahl = {};
      Entwurf.betrag = "";
      Entwurf.art = "alles";
      UI.closeSheet();
      UI.toast("Abgerechnet. Jetzt unterschreibt jede Person ihren Anteil.");
      nochMal(k);
    }, function(e) {
      el.disabled = false;
      if (e && e.status === 409) {
        Zahl = {};
        nochMal(k);
      }
      meldung(fehlerSatz(e));
    });
  }
  function autoPruefen(k) {
    var d = eintrag(k).daten;
    if (!d || !d.auto || d.rolle !== "inhaber" || !d.darf || d.alt_offen || Auto[k] || !H) {
      return;
    }
    var vorMonatEnde = tagPlus(d.heute.slice(0, 7) + "-01", -1);
    var vorMonatAnfang = vorMonatEnde.slice(0, 7) + "-01";
    if (d.fest && d.fest >= vorMonatEnde) {
      return;
    }
    var min = d.ab || (d.buchungen || []).reduce(function(m, b) {
      return !m || b.tag < m ? b.tag : m;
    }, null);
    if (!min || min < vorMonatAnfang || min > vorMonatEnde) {
      return;
    }
    Auto[k] = true;
    var anteile = d.leute.filter(function(l) {
      return l.bp > 0;
    }).map(function(l) {
      return {
        person: l.person,
        bp: l.bp
      };
    });
    var progs = aktive(d, vorMonatEnde);
    var offen = progs.length;
    var weiter = function() {
      var teile = [], pc = 0;
      for (var i = 0; i < progs.length; i++) {
        var r = programmRechnung(k, progs[i].programm, vorMonatEnde);
        if (!r || !r.ok) {
          return;
        }
        pc += r.ergebnis;
        teile.push({
          programm: progs[i].programm,
          r: r,
          x: Zahl[zahlenSchl(k, progs[i].programm)]
        });
      }
      if (!rechnen(pc + handSumme(d, min, vorMonatEnde), d.posten || [], anteile).ok) {
        return;
      }
      var body = teile.length ? {
        raume: koerperVon(k, teile),
        bis: vorMonatEnde
      } : {
        von: min,
        bis: vorMonatEnde
      };
      H.ruf("kassa_n_abrechnen", Object.assign({
        kassa: k,
        auto: true
      }, body)).then(function() {
        Zahl = {};
        UI.toast("Der Monat ist abgerechnet.");
        nochMal(k);
      }, function() {});
    };
    if (!offen) {
      weiter();
      return;
    }
    progs.forEach(function(p) {
      zahlenLaden(k, p.programm, true, function() {
        offen--;
        if (!offen) {
          weiter();
        }
      });
    });
  }
  function unterschreiben(k, abr, cent) {
    var satz = "Du bestätigst deinen Anteil von " + H.euroText(ganz(Number(cent))) + ". Das lässt sich nicht zurücknehmen.";
    var frage = UI.frage ? UI.frage({
      titel: "Unterschreiben?",
      satz: satz,
      ja: "Unterschreiben",
      nein: "Abbrechen"
    }) : Promise.resolve(window.confirm(satz));
    frage.then(function(ja) {
      if (!ja) {
        return;
      }
      H.ruf("kassa_n_unterschreiben", {
        abrechnung: abr
      }).then(function() {
        UI.toast("Unterschrieben.");
        nochMal(k || null);
      }, function(e) {
        UI.toast(fehlerSatz(e));
        nochMal(k || null);
      });
    });
  }
  function action(a, el, h) {
    if (typeof a !== "string" || a.indexOf("kassa-n-") !== 0) {
      return false;
    }
    H = h || H;
    var k = String(el.getAttribute("data-k") || "").toLowerCase();
    switch (a) {
     case "kassa-n-neu":
      nochMal(k);
      return true;

     case "kassa-n-meins":
      ladenMeins(true);
      H.neuZeichnen();
      return true;

     case "kassa-n-monat":
      {
        var jetzt = Meins.daten ? Meins.daten.heute.slice(0, 7) : null;
        if (!jetzt) {
          return true;
        }
        var m = monatPlus(monatWahl || jetzt, Number(el.getAttribute("data-w")) || 0);
        monatWahl = m >= jetzt ? null : m;
        H.neuZeichnen();
        return true;
      }

     case "kassa-n-sig":
      unterschreiben(S[k] ? k : null, el.getAttribute("data-b"), el.getAttribute("data-c"));
      return true;

     case "kassa-n-zahlen":
      zahlenLaden(k, el.getAttribute("data-p"), true);
      H.neuZeichnen();
      return true;

     case "kassa-n-programme":
      programmeBlatt(k);
      return true;

     case "kassa-n-prog-los":
      programmeLos(k, el);
      return true;

     case "kassa-n-anteile":
      anteileBlatt(k);
      return true;

     case "kassa-n-an-summe":
      anteileSumme();
      return true;

     case "kassa-n-an-gleich":
      anteileGleich();
      return true;

     case "kassa-n-an-los":
      anteileLos(k, el);
      return true;

     case "kassa-n-posten":
      postenBlatt(k);
      return true;

     case "kassa-n-p-neu":
      {
        var l = postenAusDom();
        l.push({
          name: "",
          art: "sonst",
          modus: "prozent",
          wert: "",
          wann: "vor",
          person: ""
        });
        postenBlatt(Entwurf.k, l);
        return true;
      }

     case "kassa-n-p-weg":
      {
        var l2 = postenAusDom();
        l2.splice(Number(el.getAttribute("data-i")), 1);
        postenBlatt(Entwurf.k, l2);
        return true;
      }

     case "kassa-n-p-los":
      postenLos(k, el);
      return true;

     case "kassa-n-buchung":
      buchungBlatt(k);
      return true;

     case "kassa-n-b-los":
      buchungLos(k, el);
      return true;

     case "kassa-n-buchung-weg":
      H.ruf("kassa_n_buchung_weg", {
        kassa: k,
        id: el.getAttribute("data-b")
      }).then(function() {
        nochMal(k);
      }, function(e) {
        UI.toast(fehlerSatz(e));
      });
      return true;

     case "kassa-n-abrechnen":
      Entwurf.art = "alles";
      Entwurf.betrag = "";
      abrechnenBlatt(k);
      return true;

     case "kassa-n-a-art":
      Entwurf.art = el.getAttribute("data-w");
      abrechnenBlatt(k);
      return true;

     case "kassa-n-a-vor":
      vorschau(Entwurf.k || k);
      return true;

     case "kassa-n-a-los":
      abrechnenLos(k, el);
      return true;

     case "kassa-n-verwerfen":
      {
        var ab = el.getAttribute("data-b");
        var frage = UI.frage ? UI.frage({
          titel: "Abrechnung verwerfen?",
          satz: "Der Zeitraum ist danach wieder offen. Unterschriften dazu zählen nicht mehr.",
          ja: "Verwerfen",
          nein: "Abbrechen",
          gefahr: true
        }) : Promise.resolve(window.confirm("Diese Abrechnung verwerfen?"));
        frage.then(function(ja) {
          if (!ja) {
            return;
          }
          H.ruf("kassa_n_verwerfen", {
            kassa: k,
            abrechnung: ab
          }).then(function() {
            Zahl = {};
            UI.toast("Verworfen.");
            nochMal(k);
          }, function(e) {
            UI.toast(fehlerSatz(e));
          });
        });
        return true;
      }

     case "kassa-n-auto":
      {
        var an = !!el.checked;
        H.ruf("kassa_n_auto", {
          kassa: k,
          aktiv: an
        }).then(function() {
          delete Auto[k];
          nochMal(k);
        }, function(e) {
          el.checked = !an;
          UI.toast(fehlerSatz(e));
        });
        return true;
      }

     default:
      return false;
    }
  }
  function eingabe(el) {
    var a = el && el.getAttribute ? el.getAttribute("data-action") : "";
    if (a === "kassa-n-an-summe") {
      anteileSumme();
      return true;
    }
    if (a === "kassa-n-a-vor") {
      vorschau(Entwurf.k);
      return true;
    }
    if (el && el.classList && el.classList.contains("kn-p-wann")) {
      postenWannPruefen();
      return true;
    }
    return false;
  }
  function leeren() {
    S = {};
    Zahl = {};
    Warte = {};
    Auto = {};
    Meins = {
      daten: null,
      laeuft: false,
      fehler: null,
      am: 0
    };
    monatWahl = null;
    Entwurf = {
      k: null,
      art: "alles",
      bis: null
    };
  }
  return {
    offenZahl: offenZahl,
    vorladen: vorladen,
    start: start,
    abschnitte: abschnitte,
    action: action,
    eingabe: eingabe,
    rechnen: rechnen,
    leeren: leeren,
    nochMal: nochMal,
    _handSumme: handSumme,
    _bisVon: bisVon
  };
}();

if (typeof document !== "undefined" && document.addEventListener) {
  var kassaNEingabe = function(ev) {
    try {
      KassaEinfach.eingabe(ev.target);
    } catch (e) {}
  };
  document.addEventListener("input", kassaNEingabe);
  document.addEventListener("change", kassaNEingabe);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = KassaEinfach;
}
