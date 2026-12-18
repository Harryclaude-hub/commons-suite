"use strict";

var Projekte = function() {
  var view = document.getElementById("view");
  var esc = UI.esc;
  var frischesGeheimnis = null;
  var dsWerte = {};
  var anlegenFehler = "";
  function hier() {
    return (location.hash || "#/start").replace("#/", "").split("?")[0];
  }
  var clients = null;
  var ladeFehler = null;
  var laedt = false;
  var gewaehlteArt = "programm";
  var meinLimit = 0;
  var binEntwickler = false;
  var alleProgramme = null;
  var stand = null;
  var standReihe = [];
  var standLaeuft = {};
  var standAm = 0;
  var standFehler = "";
  var adresseOffen = {};
  function standLaden(nur) {
    var key = nur || "*";
    if (standLaeuft[key]) {
      return;
    }
    standLaeuft[key] = true;
    if (hier() === "entwickler") {
      standZeichnen();
    }
    Api.call("luke_stand", nur ? {
      program: nur
    } : {}).then(function(j) {
      delete standLaeuft[key];
      standFehler = "";
      if (!stand || !nur) {
        stand = {};
        standReihe = [];
      }
      (j.programme || []).forEach(function(z) {
        if (!z || !z.program) {
          return;
        }
        if (standReihe.indexOf(z.program) < 0) {
          standReihe.push(z.program);
        }
        stand[z.program] = z;
        if (z.katalog && window.UI && UI.progLogoMerken) {
          try {
            UI.progLogoMerken(z.program, z.katalog.logo || null, z.katalog.logo_bild || null);
          } catch (e) {}
        }
      });
      if (!nur) {
        standAm = Date.now();
      }
      if (hier() === "entwickler") {
        standZeichnen();
      }
    }).catch(function(e) {
      delete standLaeuft[key];
      standFehler = e && e.message ? e.message : "Der Lieferstand ließ sich gerade nicht prüfen.";
      if (hier() === "entwickler") {
        standZeichnen();
      }
    });
  }
  var STAND_ART = {
    liefert: "gut",
    "nicht-verbunden": "gut",
    pausiert: "warte",
    "ohne-adresse": "warte"
  };
  var STAND_WORT = {
    liefert: "liefert",
    "nicht-verbunden": "erreichbar",
    pausiert: "pausiert",
    "ohne-adresse": "ohne Adresse",
    "adresse-unbekannt": "Adresse fehlt",
    "zu-langsam": "zu langsam",
    zertifikat: "Zertifikat",
    "nicht-erreichbar": "nicht erreichbar",
    abgelehnt: "abgelehnt",
    "falsche-unterschrift": "Unterschrift falsch",
    unlesbar: "unlesbar",
    "antwort-zu-gross": "zu groß",
    "fehler-im-programm": "Fehler",
    "ohne-katalog": "ohne Katalog"
  };
  function msText(ms) {
    if (typeof ms !== "number") {
      return "";
    }
    return ms >= 1e3 ? (ms / 1e3).toFixed(1).replace(".", ",") + " s" : ms + " ms";
  }
  function katalogText(k) {
    if (!k) {
      return "";
    }
    var teile = [];
    if (k.fassung) {
      teile.push("Fassung " + k.fassung);
    }
    var n = function(z, eins, viele) {
      if (z) {
        teile.push(z + " " + (z === 1 ? eins : viele));
      }
    };
    n(k.kennzahlen, "Kennzahl", "Kennzahlen");
    n(k.reihen, "Diagramm", "Diagramme");
    n(k.listen, "Liste", "Listen");
    n(k.filter, "Filter", "Filter");
    n(k.modi, "Modus", "Modi");
    if (k.kalender) {
      teile.push("Kalender");
    }
    if (k.logo_bild || k.logo) {
      teile.push("eigenes Logo");
    }
    return teile.join(" · ");
  }
  function programmReihe() {
    var eigene = {};
    (clients || []).forEach(function(c) {
      if (c.art === "programm" && c.programm_kennung) {
        eigene[c.programm_kennung] = c;
      }
    });
    var reihe = [];
    var da = {};
    var dazu = function(q) {
      if (!da[q.id]) {
        da[q.id] = true;
        reihe.push(q);
      }
    };
    (alleProgramme || []).forEach(function(g) {
      if (!g || window.Store && Store.entfernt(g.id)) {
        return;
      }
      dazu({
        id: g.id,
        name: g.name,
        eingebaut: !!g.eingebaut,
        laeuft: !!g.laeuft,
        besitzer: g.besitzer_name || "",
        nutzer: g.nutzer || 0,
        einheit: g.einheit || "",
        schluessel: g.schluessel || "",
        client: eigene[g.id] || null,
        wartet: false
      });
    });
    (clients || []).forEach(function(c) {
      if (c.art !== "programm" || !c.programm_kennung) {
        return;
      }
      var g = c.programm;
      dazu({
        id: c.programm_kennung,
        name: g ? g.name : c.name,
        eingebaut: false,
        laeuft: !!(g && g.laeuft),
        besitzer: "",
        nutzer: g ? g.nutzer || 0 : 0,
        einheit: g ? g.einheit || "" : "",
        schluessel: c.id,
        client: c,
        wartet: !g
      });
    });
    return reihe;
  }
  function programmKarte(q) {
    var istAdmin = !!(Api.profile && Api.profile.is_admin);
    var c = q.client;
    var z = stand ? stand[q.id] : null;
    var laeuft = !!standLaeuft[q.id] || !!standLaeuft["*"];
    var art;
    var wort;
    if (q.wartet) {
      art = "warte";
      wort = c && c.freigegeben ? "nicht angelegt" : "wartet auf Freigabe";
    } else if (z) {
      art = STAND_ART[z.grund] || "schlecht";
      wort = STAND_WORT[z.grund] || z.grund || "?";
    } else {
      art = "warte";
      wort = standFehler ? "unbekannt" : "wird geprüft …";
    }
    var unter = [];
    if (z && z.text) {
      unter.push(esc(z.text));
    }
    if (z && z.satz) {
      unter.push("Die Luke sagt: „" + esc(z.satz) + "“");
    }
    var meta = [];
    if (q.wartet) {
      meta.push(c && c.freigegeben ? "Der Schlüssel ist freigegeben, das Programm ist aber nicht entstanden." : "Der Admin sieht es sich an.");
    } else {
      meta.push(q.besitzer ? "verbunden von " + esc(q.besitzer) : c ? "von dir verbunden" : q.eingebaut ? "fest in COMMONS" : "<b>noch niemandem zugeordnet</b>");
      meta.push(q.laeuft ? "läuft in COMMONS" : "stillgelegt");
      meta.push(q.nutzer + (q.nutzer === 1 ? " Mensch" : " Menschen"));
      if (q.einheit) {
        meta.push("zählt " + esc(q.einheit));
      }
    }
    var kt = z ? katalogText(z.katalog) : "";
    var zahlen = [];
    if (z && typeof z.ms === "number") {
      zahlen.push("Antwort in " + msText(z.ms));
    }
    if (z && z.geprueft_am) {
      zahlen.push("geprüft " + esc(zeitText(z.geprueft_am).split(", ")[1] || ""));
    }
    var zeilen = "";
    if (c) {
      if (c.daten_schluessel) {
        dsWerte[c.id] = String(c.daten_schluessel);
      }
      zeilen += '<div class="pk-zeile"><span class="pk-label">Schlüssel</span>' + (c.daten_schluessel ? '<span class="sub">liegt bereit, wird nicht angezeigt</span></div><div id="ds-' + esc(c.id) + '"></div><div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-ds-zeigen" data-id="' + esc(c.id) + '">Einmal ansehen</button></div>' : '<span class="sub">vergeben (<span class="mono">' + esc(String(c.id).slice(0, 8)) + "…</span>). Du hast ihn beim Anlegen einmal gesehen, danach zeigt COMMONS ihn nicht mehr.</span></div>");
      if (c.daten_url) {
        zeilen += '<div class="pk-zeile"><span class="pk-label">Daten-Adresse</span><span class="mono">' + esc(c.daten_url) + "</span></div>" + (adresseOffen[c.id] ? '<div class="pk-adresse-neu"><label class="lbl" for="pj-adr-' + esc(c.id) + '">Neue Daten-Adresse</label><input id="pj-adr-' + esc(c.id) + '" type="url" maxlength="300" value="' + esc(c.daten_url || "") + '" autocomplete="off" spellcheck="false"><p class="sub">https:// und öffentlich erreichbar. Dein Schlüssel bleibt derselbe.</p><div class="btn-row"><button type="button" class="btn" data-action="pj-adresse-speichern" data-id="' + esc(c.id) + '">Speichern</button><button type="button" class="btn-ghost" data-action="pj-adresse-zu" data-id="' + esc(c.id) + '">Abbrechen</button></div></div>' : "");
      }
    } else if (istAdmin && !q.schluessel && !q.wartet) {
      zeilen += '<div class="pk-zeile"><span class="pk-label">Schlüssel</span><span class="sub">noch keiner. Mit einem gehört das Programm dir und liefert wie jedes andere.</span></div><div class="btn-row"><button type="button" class="btn" data-action="pj-prog-schluessel" data-id="' + esc(q.id) + '" data-name="' + esc(q.name || q.id) + '">Schlüssel anlegen</button></div>';
    } else if (q.schluessel) {
      zeilen += '<div class="pk-zeile"><span class="pk-label">Schlüssel</span><span class="sub">vergeben' + (q.besitzer ? " an " + esc(q.besitzer) : "") + "</span></div>";
    }
    var knoepfe = "";
    if (c) {
      knoepfe = '<div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-anleitung" data-id="' + esc(c.id) + '" aria-expanded="false" aria-controls="anl-' + esc(c.id) + '">Anleitung</button>' + (c.daten_url && !adresseOffen[c.id] ? '<button type="button" class="btn-ghost" data-action="pj-adresse-auf" data-id="' + esc(c.id) + '">Adresse ändern</button>' : "") + '<button type="button" class="btn-ghost" data-action="pj-anmeldung" data-id="' + esc(c.id) + '" aria-expanded="false" aria-controls="anm-' + esc(c.id) + '">Anmeldung (freiwillig)</button><button type="button" class="btn-ghost danger" data-action="pj-loeschen" data-id="' + esc(c.id) + '" data-name="' + esc(c.name || "") + '">Löschen</button></div><pre class="pk-anleitung hidden" id="anl-' + esc(c.id) + '">' + esc(anleitungDaten(q.id)) + '</pre><pre class="pk-anleitung hidden" id="anm-' + esc(c.id) + '">' + esc(beispiel(c.id, false)) + "</pre>";
    }
    return '<div class="card pg-karte" data-program="' + esc(q.id) + '"><div class="ls-zeile ls-' + art + '">' + UI.progLogo(q.id, "ls-logo") + '<span class="ls-text"><span class="ls-name">' + esc(q.name || q.id) + (q.eingebaut ? ' <span class="a-fest">fest</span>' : "") + "</span>" + (unter.length ? '<span class="ls-sub">' + unter.join(" ") + "</span>" : "") + '<span class="ls-sub">' + meta.join(" · ") + "</span>" + (kt ? '<span class="ls-sub ls-katalog">' + esc(kt) + "</span>" : "") + (zahlen.length ? '<span class="ls-sub ls-zahlen">' + zahlen.join(" · ") + "</span>" : "") + '</span><span class="ls-rechts"><span class="pill ls-pille ls-pille-' + art + '">' + esc(wort) + "</span>" + (q.wartet ? "" : '<button type="button" class="mini-btn" data-action="pj-stand-pruefen" data-id="' + esc(q.id) + '"' + (laeuft ? ' disabled aria-busy="true"' : "") + ">" + (laeuft ? "Prüft …" : "Prüfen") + "</button>") + "</span></div>" + zeilen + knoepfe + "</div>";
  }
  function standHtml() {
    var istAdmin = !!(Api.profile && Api.profile.is_admin);
    var entw = istAdmin || binEntwickler || !!(Api.profile && Api.profile.entwickler);
    if (!entw) {
      return "";
    }
    var alle = !!standLaeuft["*"];
    var reihe = programmReihe();
    var kopf;
    if (clients === null || laedt) {
      kopf = '<p class="sub">Wird geladen …</p>';
    } else if (!reihe.length) {
      kopf = '<p class="sub">' + (istAdmin ? "Es gibt noch kein Programm." : "Du hast noch kein Programm. Lege oben einen Schlüssel an.") + "</p>";
    } else {
      var gut = reihe.filter(function(q) {
        return stand && stand[q.id] && stand[q.id].ok;
      }).length;
      kopf = '<p class="sub">' + (stand ? gut + " von " + reihe.length + (reihe.length === 1 ? " Programm" : " Programmen") + " erreichbar" + (standAm ? " · zuletzt alle geprüft um " + esc(zeitText(new Date(standAm).toISOString()).split(", ")[1] || "") : "") : "Die Luken werden gefragt …") + "</p>" + (standFehler ? '<p class="sub warn">' + esc(standFehler) + "</p>" : "");
    }
    return '<h3 class="abschnitt" id="ls-titel">' + (istAdmin ? "Alle Programme" : "Deine Programme") + '</h3><div class="card ls-karte" aria-labelledby="ls-titel" aria-live="polite"><p class="sub">Jedes Programm hat <b>einen</b> Schlüssel und sonst nichts. Es liefert seine Zahlen an seiner Daten-Adresse, COMMONS holt sie, zeigt sie und sagt hier, ob es klappt und woran es liegt, wenn nicht. Den Schlüssel siehst du nur einmal, beim Anlegen.</p>' + kopf + '<div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-stand-alle"' + (alle ? ' disabled aria-busy="true"' : "") + ">" + (alle ? "Prüft alle …" : "Alle prüfen") + "</button></div></div>" + (clients === null || laedt ? "" : reihe.map(programmKarte).join(""));
  }
  function standZeichnen() {
    var box = document.getElementById("ls-box");
    if (!box) {
      renderEntwickler();
      return;
    }
    var getippt = {};
    Array.prototype.forEach.call(box.querySelectorAll('input[id^="pj-adr-"]'), function(f) {
      getippt[f.id] = f.value;
    });
    var fokus = document.activeElement && document.activeElement.id;
    box.innerHTML = standHtml();
    Object.keys(getippt).forEach(function(id) {
      var f = document.getElementById(id);
      if (f) {
        f.value = getippt[id];
        if (id === fokus) {
          f.focus();
        }
      }
    });
  }
  function beispiel(cid, istProgramm) {
    var basis = (COMMONS_CONFIG.supabaseUrl || "").replace(/\/+$/, "") + "/functions/v1/" + (COMMONS_CONFIG.functionName || "commons-api");
    return [ "1. Schick den Menschen auf diese Adresse:", "", "   " + location.origin + location.pathname + "#/erlauben?client=" + cid + "&redirect=DEINE_RUECKKEHR_ADRESSE", "", "2. Er kommt zurück auf deine Rückkehr-Adresse, mit ?code=... daran.", "", "3. Dein SERVER (nicht der Browser) tauscht den Code gegen die Auskunft:", "", "   POST " + basis, "   {", '     "action": "client_token",', '     "client_id": "' + cid + '",', '     "client_secret": "DEIN_GEHEIMNIS",', '     "code": "DER_CODE"', "   }", "", "4. Die Antwort sagt dir, wer es ist:", "", '   { "commons_user": "...", "handle": "maya",', '     "adresse": "admin@commons.post", "name": "der Admin",', '     "verifiziert": true }', "", "Das Geheimnis gehört auf deinen Server. Nie in den Browser, nie in ein", "öffentliches Repository.", "", "DAS IST SCHON DIE ANMELDUNG UND DIE PRÜFUNG ZUGLEICH. commons_user ist", "die Kennung, unter der du diesen Menschen bei dir führst; verifiziert", "sagt dir, ob COMMONS sein Konto bestätigt hat. Du brauchst kein", "Passwort, keine Mail und keine eigene Registrierung.", "", "UND DIE KOPPLUNG PASSIERT DABEI VON SELBST. In dem Moment, wo jemand", "sich bei dir über COMMONS anmeldet, merkt COMMONS sich, dass euer Konto", "und seines zusammengehören. Du musst dafür NICHTS tun und nichts", "melden. Ab dann steht dein Projekt bei ihm als verbunden, und COMMONS", "holt bei deiner Datenluke die Zahlen.", "" ].join("\n");
  }
  function anleitungDaten(kennung) {
    return [ "So kommen die Zahlen deines Programms nach COMMONS.", "Mehr als diesen einen Schlüssel brauchst du dafür nicht.", "", "1. Der Schlüssel heißt COMMONS_DATEN_SCHLUESSEL und liegt auf DEINEM", "   Server als Umgebungsvariable. Nie in eine Datei, nie in ein Repository.", "", "2. Deine Daten-Adresse nimmt POST an. COMMONS unterschreibt jede Anfrage", "   mit dem Schlüssel (HMAC-SHA256, Kopfzeile x-commons-signatur). Du prüfst", "   die Unterschrift und unterschreibst deine Antwort genauso.", "", '3. Auf die Aktion "katalog" sagst du, was du zeigen willst: Kennzahlen,', "   Diagramme, Listen, Filter, ein Logo. Das kleinste gültige Programm:", "", '   { "programm": "' + kennung + '", "name": "Dein Projekt", "fassung": 1,', '     "kennzahlen": [ { "schluessel": "eintraege", "name": "Einträge",', '                       "art": "anzahl" } ] }', "", "4. Den Rest macht COMMONS: Kachel, Statistik, Kalender und Diagramme.", "   Deine Daten-Adresse liest nur, sie ändert und löscht nichts.", "", 'Ob es klappt, zeigt die Ampel oben an der Karte (Knopf "Prüfen").', "Vollständig, mit einer fertigen Luke zum Abschreiben:", "backend/DATENPROTOKOLL.md im COMMONS-Repo, Abschnitt 8.5." ].join("\n");
  }
  function zeitText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) {
      return "";
    }
    var p2 = function(n) {
      return String(n).padStart(2, "0");
    };
    return p2(d.getDate()) + "." + p2(d.getMonth() + 1) + "." + d.getFullYear() + ", " + p2(d.getHours()) + ":" + p2(d.getMinutes());
  }
  function karte(c) {
    var stand2 = c.freigegeben ? '<span class="pill pill-gut">freigegeben</span>' : '<span class="pill pill-warte">wartet auf Freigabe</span>';
    var istProgramm = c.art === "programm";
    if (c.daten_schluessel) {
      dsWerte[c.id] = String(c.daten_schluessel);
    }
    var schluessel = c.daten_schluessel ? '<div class="pk-zeile"><span class="pk-label">Daten-Schlüssel</span><span class="sub">liegt bereit, wird nicht angezeigt</span></div><div id="ds-' + esc(c.id) + '"></div><div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-ds-zeigen" data-id="' + esc(c.id) + '">Einmal ansehen</button></div>' : "";
    var g = c.programm;
    var programmKasten = "";
    if (istProgramm) {
      if (g) {
        programmKasten = '<div class="pk-programm' + (g.laeuft ? " laeuft" : "") + '">' + UI.progLogo(g.id, "pk-logo") + '<span class="pk-prog-text"><span class="pk-prog-name">' + esc(g.name || g.id) + '</span><span class="pk-prog-sub">' + (g.laeuft ? "läuft in COMMONS" : "angelegt, aber stillgelegt") + " · " + (g.nutzer || 0) + (g.nutzer === 1 ? " Mensch freigeschaltet" : " Menschen freigeschaltet") + (g.einheit ? " · zählt " + esc(g.einheit) : "") + "</span></span></div>";
      } else {
        programmKasten = '<div class="pk-programm"><span class="pk-prog-zeichen leer">?</span><span class="pk-prog-text"><span class="pk-prog-name">Noch kein Programm</span><span class="pk-prog-sub">Es entsteht in dem Moment, in dem der Admin diesen Schlüssel freigibt. Dann holt COMMONS den Katalog bei deiner Daten-Adresse.</span></span></div>';
      }
    }
    return '<div class="card projekt-karte"><div class="pk-kopf"><div><div class="row-title">' + esc(c.name) + (istProgramm ? ' <span class="pill pill-aus">Programm</span>' : ' <span class="pill pill-aus">nur Login</span>') + '</div><div class="row-sub mono">' + esc(c.id) + "</div></div>" + stand2 + "</div>" + programmKasten + '<div class="pk-zeile"><span class="pk-label">Rückkehr-Adresse</span><span class="mono">' + esc(c.redirect) + "</span></div>" + (istProgramm ? '<div class="pk-zeile"><span class="pk-label">Programm-Kennung</span><span class="mono">' + esc(c.programm_kennung || "") + '</span></div><div class="pk-zeile"><span class="pk-label">Daten-Adresse</span><span class="mono">' + esc(c.daten_url || "") + "</span></div>" + (adresseOffen[c.id] ? '<div class="pk-adresse-neu"><label class="lbl" for="pj-adr-' + esc(c.id) + '">Neue Daten-Adresse</label><input id="pj-adr-' + esc(c.id) + '" type="url" maxlength="300" value="' + esc(c.daten_url || "") + '" autocomplete="off" spellcheck="false"><p class="sub">https:// und öffentlich erreichbar. Dein Daten-Schlüssel bleibt derselbe.</p><div class="btn-row"><button type="button" class="btn" data-action="pj-adresse-speichern" data-id="' + esc(c.id) + '">Speichern</button><button type="button" class="btn-ghost" data-action="pj-adresse-zu" data-id="' + esc(c.id) + '">Abbrechen</button></div></div>' : "") : "") + (c.zuletzt_genutzt ? '<div class="pk-zeile"><span class="pk-label">Zuletzt benutzt</span><span>' + esc(zeitText(c.zuletzt_genutzt)) + "</span></div>" : '<div class="pk-zeile"><span class="pk-label">Zuletzt benutzt</span><span class="sub">noch nie</span></div>') + schluessel + '<div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-anleitung" data-id="' + esc(c.id) + '" aria-expanded="false" aria-controls="anl-' + esc(c.id) + '">Anleitung</button>' + (istProgramm && !adresseOffen[c.id] ? '<button type="button" class="btn-ghost" data-action="pj-adresse-auf" data-id="' + esc(c.id) + '">Daten-Adresse ändern</button>' : "") + '<button type="button" class="btn-ghost danger" data-action="pj-loeschen" data-id="' + esc(c.id) + '" data-name="' + esc(c.name || "") + '">Löschen</button></div><pre class="pk-anleitung hidden" id="anl-' + esc(c.id) + '">' + esc(beispiel(c.id, istProgramm)) + "</pre></div>";
  }
  function renderEntwickler() {
    if (!Api.loggedIn()) {
      view.innerHTML = UI.head("Entwickler", "COMMONS in dein Projekt einbauen", "") + '<div class="card"><p class="sub">Dafür brauchst du ein COMMONS-Konto.</p></div>';
      return;
    }
    var istAdmin = !!(Api.profile && Api.profile.is_admin);
    var frei = istAdmin || !!(Api.profile && Api.profile.verified);
    var entw = clients === null ? istAdmin || !!(Api.profile && Api.profile.entwickler) : binEntwickler;
    var grenze = clients === null ? istAdmin ? 100 : Api.profile && Api.profile.key_limit || 0 : meinLimit;
    var habe = (clients || []).length;
    var darf = frei && entw && habe < grenze;
    var warum = "";
    if (!frei) {
      warum = '<div class="notice warn">Dein Konto ist noch nicht freigeschaltet. Der Admin sieht es sich an; danach geht es hier weiter.</div>';
    } else if (!entw) {
      warum = '<div class="notice warn">Der Entwicklerbereich ist für dein Konto nicht freigeschaltet. Der Admin gibt ihn einzeln frei, und legt dabei auch fest, wie viele Schlüssel du anlegen darfst.</div>';
    } else if (habe >= grenze) {
      warum = '<div class="notice warn">Du hast deine ' + grenze + (grenze === 1 ? " Schlüssel" : " Schlüssel") + " vergeben. Lösch einen, oder bitte den Admin um mehr.</div>";
    }
    var zaehler = frei && entw ? '<div class="pk-zeile"><span class="pk-label">Deine Schlüssel</span><span><b>' + habe + "</b> von " + grenze + " angelegt</span></div>" : "";
    var neuKasten = frischesGeheimnis ? '<div class="card gut-rahmen"><h3>Dein Schlüssel für ' + esc(frischesGeheimnis.name) + '</h3><p class="sub">Du siehst ihn <b>nur jetzt</b>. Kopier ihn an einen sicheren Ort: auf den Server deines Programms, niemals in den Browser und niemals in ein öffentliches Repository. Danach zeigt COMMONS ihn nicht mehr.</p>' + (frischesGeheimnis.daten_schluessel ? '<div class="pk-zeile"><span class="pk-label">Schlüssel</span><span class="mono geheim">' + esc(frischesGeheimnis.daten_schluessel) + '</span></div><p class="sub">Auf deinem Server als <span class="mono">COMMONS_DATEN_SCHLUESSEL</span>.</p><div class="btn-row"><button type="button" class="btn" data-action="pj-kopiere" data-wert="' + esc(frischesGeheimnis.daten_schluessel) + '">Schlüssel kopieren</button></div>' : frischesGeheimnis.art === "programm" ? '<p class="sub">Der Schlüssel für die Daten erscheint, sobald der Admin dein Programm freigibt.</p>' : "") + '<details class="pj-mehr"><summary>' + (frischesGeheimnis.art === "programm" ? "Nur für „Mit COMMONS anmelden“ (freiwillig)" : "Kennung und Geheimnis für die Anmeldung") + '</summary><div class="pk-zeile"><span class="pk-label">Kennung</span><span class="mono">' + esc(frischesGeheimnis.client_id) + '</span></div><div class="pk-zeile"><span class="pk-label">Geheimnis</span><span class="mono geheim">' + esc(frischesGeheimnis.client_secret) + '</span></div><div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-kopieren">Geheimnis kopieren</button></div></details><div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-verstanden">Verstanden, wegblenden</button></div></div>' : "";
    var nurLogin = (clients || []).filter(function(c) {
      return c.art !== "programm";
    });
    var liste = nurLogin.length ? '<h3 class="abschnitt">Nur Anmeldung, ohne Daten</h3>' + nurLogin.map(karte).join("") : "";
    view.innerHTML = UI.head("Entwickler", "COMMONS in dein Projekt einbauen", "") + '<div class="card"><h3>Wie es funktioniert</h3><p class="sub">Du legst ein Programm an und bekommst <b>einen Schlüssel</b>, den du nur einmal siehst. Dein Programm liefert seine Zahlen an einer Adresse, COMMONS holt sie und zeigt sie. Am COMMONS selbst musst du nichts ändern.</p><p class="sub">Freiwillig: ein Knopf „Mit COMMONS anmelden“. Dann erfährt dein Programm nur, <b>wer</b> jemand ist und <b>ob er verifiziert ist</b>. Keine Post, kein Chat, keine anderen Projekte.</p>' + zaehler + warum + "</div>" + neuKasten + (darf ? '<div class="card"><h3>Neues Programm</h3><label class="lbl" for="pj-name">Name des Programms</label><input id="pj-name" type="text" maxlength="60" placeholder="z. B. Meine Vereinsseite"><div class="lbl" id="pj-art-titel">Was soll es dürfen?</div><div class="modus-leiste" id="pj-art-leiste" role="group" aria-labelledby="pj-art-titel"><button type="button" class="modus-knopf' + (gewaehlteArt === "programm" ? " active" : "") + '" data-action="pj-art" data-wert="programm" aria-pressed="' + (gewaehlteArt === "programm") + '">Zahlen liefern</button><button type="button" class="modus-knopf' + (gewaehlteArt === "login" ? " active" : "") + '" data-action="pj-art" data-wert="login" aria-pressed="' + (gewaehlteArt === "login") + '">Nur anmelden</button></div><p class="sub">„Zahlen liefern“: dein Programm bekommt in COMMONS eine Kachel, Statistik und Kalender, gefüllt aus deiner eigenen Datenbank. Du brauchst dafür <b>einen Schlüssel</b>. „Nur anmelden“: dein Projekt erfährt nur, wer jemand ist.</p><label class="lbl" for="pj-redirect" id="pj-redirect-lbl">' + (gewaehlteArt === "programm" ? "Rückkehr-Adresse (nur für „Mit COMMONS anmelden“, sonst leer)" : "Rückkehr-Adresse") + '</label><input id="pj-redirect" type="url" maxlength="300" placeholder="https://beispiel.at/anmelden-zurueck"><p class="sub">Dorthin schickt COMMONS den Code zurück. https:// (zum Ausprobieren geht http://localhost).</p><div id="pj-programm-felder"' + (gewaehlteArt === "programm" ? "" : ' class="hidden"') + '><label class="lbl" for="pj-kennung">Programm-Kennung</label><input id="pj-kennung" type="text" maxlength="30" placeholder="vereinskasse" autocomplete="off" spellcheck="false"><p class="sub">Kleinbuchstaben, Ziffern und Striche. Sie wird zum Namen deines Programms in COMMONS und steckt in deinem Daten-Schlüssel, lässt sich also später nicht mehr ändern.</p><label class="lbl" for="pj-daten">Daten-Adresse deiner Luke</label><input id="pj-daten" type="url" maxlength="300" placeholder="https://beispiel.at/commons-daten"></div><div class="btn-row"><button type="button" class="btn" data-action="pj-anlegen">Schlüssel anlegen</button></div>' + (anlegenFehler ? '<p class="sub err-text pj-fehler" id="pj-fehler" role="alert">' + esc(anlegenFehler) + "</p>" : "") + "</div>" : "") + '<div id="ls-box">' + standHtml() + "</div>" + liste;
    if (ladeFehler && clients === null) {
      view.innerHTML = UI.head("Entwickler", "COMMONS in dein Projekt einbauen", "") + '<div class="card"><div class="notice warn">' + esc(ladeFehler) + '</div><div class="btn-row"><button type="button" class="btn" data-action="pj-neu-laden">Noch einmal</button></div></div>';
      return;
    }
    if (clients === null && !laedt) {
      laden();
    }
    if ((!stand || Date.now() - standAm > 6e4) && !standLaeuft["*"] && (istAdmin || entw)) {
      standLaden();
    }
  }
  function laden() {
    laedt = true;
    Api.call("client_list").then(function(j) {
      laedt = false;
      clients = j.clients || [];
      alleProgramme = j.alle_programme || null;
      if (typeof j.limit === "number") {
        meinLimit = j.limit;
        binEntwickler = !!j.entwickler;
      } else {
        meinLimit = Api.profile && Api.profile.is_admin ? 100 : Api.profile && Api.profile.key_limit || (clients.length ? clients.length : 10);
        binEntwickler = !!(Api.profile && (Api.profile.is_admin || Api.profile.verified));
      }
      if (hier() === "entwickler") {
        renderEntwickler();
      }
    }).catch(function(e) {
      laedt = false;
      ladeFehler = e && e.message ? e.message : "Die Schlüssel ließen sich gerade nicht laden.";
      if (hier() === "entwickler") {
        renderEntwickler();
      }
    });
  }
  var erlaubenStand = null;
  function hashParam(name) {
    var h = location.hash || "";
    var i = h.indexOf("?");
    if (i < 0) {
      return "";
    }
    var teile = h.slice(i + 1).split("&");
    for (var k = 0; k < teile.length; k++) {
      var kv = teile[k].split("=");
      if (decodeURIComponent(kv[0]) === name) {
        return decodeURIComponent(kv.slice(1).join("=") || "");
      }
    }
    return "";
  }
  var STATE_MUSTER = /^[A-Za-z0-9._~-]{1,200}$/;
  function linkWert(name) {
    try {
      return hashParam(name);
    } catch (e) {
      return "";
    }
  }
  function stateAusLink() {
    var s = linkWert("state");
    return STATE_MUSTER.test(s) ? s : "";
  }
  var SCHARF_NACH_MS = 800;
  function erlaubenScharf(knopf) {
    if (!knopf) {
      return;
    }
    var seit = null;
    var uhr = setInterval(function() {
      if (!knopf.isConnected) {
        clearInterval(uhr);
        return;
      }
      var sichtbar = document.visibilityState === "visible";
      if (!sichtbar) {
        seit = null;
        knopf.disabled = true;
        knopf.removeAttribute("data-scharf");
        return;
      }
      if (seit === null) {
        seit = Date.now();
      }
      if (knopf.getAttribute("data-laeuft") === "1") {
        return;
      }
      if (Date.now() - seit >= SCHARF_NACH_MS && knopf.disabled) {
        knopf.disabled = false;
        knopf.setAttribute("data-scharf", "1");
      }
    }, 100);
  }
  function zielHost(u) {
    try {
      var x = new URL(String(u || ""));
      return x.protocol + "//" + x.host;
    } catch (e) {
      return "unbekannt";
    }
  }
  function renderErlauben() {
    var cid = hashParam("client");
    var redirect = hashParam("redirect");
    var zurueck = '<div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-abbrechen">Zur Startseite</button></div>';
    if (!cid) {
      view.innerHTML = UI.head("Anmelden", "Mit COMMONS", "") + '<div class="card"><p class="sub">Dieser Link ist unvollständig. Geh zurück zu der Seite, von der du kommst, und starte die Anmeldung dort noch einmal.</p>' + zurueck + "</div>";
      return;
    }
    if (!Api.loggedIn()) {
      view.innerHTML = UI.head("Anmelden", "Mit COMMONS", "") + '<div class="card"><h3>Melde dich zuerst bei COMMONS an</h3><p class="sub">Ein fremdes Projekt möchte wissen, wer du bist. Dafür musst du hier angemeldet sein. Nach der Anmeldung kommst du automatisch hierher zurück.</p><div class="btn-row"><button type="button" class="btn" data-action="pj-zur-anmeldung">Zur Anmeldung</button></div></div>';
      return;
    }
    if (erlaubenStand && erlaubenStand.cid === cid) {
      if (erlaubenStand.fehler) {
        view.innerHTML = UI.head("Anmelden", "Mit COMMONS", "") + '<div class="card"><div class="notice warn" role="alert">' + esc(erlaubenStand.fehler) + '</div><p class="sub">Geh zurück zu der Seite, von der du kommst, und versuch es dort noch einmal. Klappt es wieder nicht, sag dem Betreiber dieser Seite Bescheid.</p>' + zurueck + "</div>";
        return;
      }
      var c = erlaubenStand.client;
      var ich = Api.profile;
      var sperrSatz = null;
      if (c.freigegeben && c.zugang === "gesperrt") {
        sperrSatz = "Dieses Programm ist für dich nicht freigeschaltet. Der Admin schaltet jedes Programm einzeln frei.";
      } else if (c.freigegeben && c.zugang === "unfertig") {
        sperrSatz = "Dieses Programm ist noch nicht fertig eingerichtet. Der Admin muss die Freigabe wiederholen.";
      } else if (c.freigegeben && c.zugang === "konto") {
        sperrSatz = "Dein Konto ist noch nicht freigeschaltet. Erst danach kannst du dich damit anderswo anmelden.";
      }
      view.innerHTML = UI.head("Anmelden", "Mit COMMONS", "") + '<div class="card erlauben-karte"><div class="erl-kopf"><span class="erl-ring">' + esc((c.name || "?").slice(0, 1).toUpperCase()) + '</span><div><div class="row-title">' + esc(c.name) + '</div><div class="row-sub">möchte wissen, wer du bist</div></div></div><div class="erl-ich"><span class="pk-label">Danach geht es zu</span><span class="mono">' + esc(zielHost(redirect || c.redirect)) + '</span></div><div class="erl-ich"><span class="pk-label">Du bist</span><span><b>' + esc(ich.name) + "</b> · " + esc(ich.handle) + "@" + esc(COMMONS_CONFIG.mailDomain || "commons.post") + '</span></div><h4 class="erl-titel">Weitergegeben wird nur</h4><ul class="erl-liste"><li>dein Name</li><li>deine COMMONS-Adresse</li><li>ob dein Konto verifiziert ist</li></ul><p class="sub">Nicht weitergegeben werden Post, Chat, Anrufe, deine anderen Projekte und dein Zugangscode.</p>' + (!c.freigegeben ? '<div class="notice warn">Dieses Projekt ist noch nicht vom Admin freigegeben. Bis dahin führt der Weg nicht weiter.</div>' + zurueck : sperrSatz ? '<div class="notice warn">' + esc(sperrSatz) + '</div><div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-abbrechen">Zurück</button></div>' : '<div class="btn-row">' + (designNeu() ? '<button type="button" class="btn-ghost" data-action="pj-abbrechen">Abbrechen</button>' : "") + '<button type="button" class="btn" id="pj-erlauben-knopf" disabled data-action="pj-erlauben" data-id="' + esc(cid) + '" data-redirect="' + esc(redirect || c.redirect) + '">Erlauben</button>' + (designNeu() ? "" : '<button type="button" class="btn-ghost" data-action="pj-abbrechen">Abbrechen</button>') + "</div>") + "</div>";
      erlaubenScharf(document.getElementById("pj-erlauben-knopf"));
      return;
    }
    view.innerHTML = UI.head("Anmelden", "Mit COMMONS", "") + '<div class="card"><p class="sub">Einen Moment …</p></div>';
    Api.call("client_info", {
      client_id: cid,
      redirect: redirect
    }).then(function(j) {
      erlaubenStand = {
        cid: cid,
        client: j.client,
        fehler: null
      };
      if (hier() === "erlauben") {
        renderErlauben();
      }
    }).catch(function(e) {
      erlaubenStand = {
        cid: cid,
        client: null,
        fehler: e.message
      };
      if (hier() === "erlauben") {
        renderErlauben();
      }
    });
  }
  function designNeu() {
    return document.documentElement.getAttribute("data-design") === "neu";
  }
  function knopfFuer(aktion, id) {
    var l = document.querySelectorAll('[data-action="' + aktion + '"]');
    for (var i = 0; i < l.length; i++) {
      if (l[i].getAttribute("data-id") === id) {
        return l[i];
      }
    }
    return null;
  }
  function fehlerBeiKnopf(knopf, text) {
    var reihe = knopf && knopf.closest ? knopf.closest(".btn-row") || knopf.parentNode : null;
    if (!reihe || !reihe.parentNode) {
      UI.toast(text);
      return;
    }
    var p = reihe.nextElementSibling && reihe.nextElementSibling.classList.contains("pj-fehler") ? reihe.nextElementSibling : null;
    if (!p) {
      p = document.createElement("p");
      p.className = "sub err-text pj-fehler";
      p.setAttribute("role", "alert");
      reihe.parentNode.insertBefore(p, reihe.nextSibling);
    }
    p.textContent = text;
  }
  var FELD_IM_FEHLER = [ [ /Rückkehr|Rücksprung|redirect/i, "pj-redirect" ], [ /Kennung/i, "pj-kennung" ], [ /Daten-Adresse|Luke/i, "pj-daten" ], [ /Name/i, "pj-name" ] ];
  function anlegenFehlerZeigen(text) {
    anlegenFehler = text;
    [ "pj-name", "pj-redirect", "pj-kennung", "pj-daten" ].forEach(function(id) {
      var f = document.getElementById(id);
      if (f) {
        f.removeAttribute("aria-invalid");
        if (f.getAttribute("aria-describedby") === "pj-fehler") {
          f.removeAttribute("aria-describedby");
        }
      }
    });
    var alt = document.getElementById("pj-fehler");
    if (!text) {
      if (alt) {
        alt.parentNode.removeChild(alt);
      }
      return;
    }
    var knopf = document.querySelector('[data-action="pj-anlegen"]');
    if (alt) {
      alt.textContent = text;
    } else if (knopf) {
      fehlerBeiKnopf(knopf, text);
      var neuP = knopf.closest(".btn-row") && knopf.closest(".btn-row").nextElementSibling;
      if (neuP) {
        neuP.id = "pj-fehler";
      }
    } else {
      UI.toast(text);
      return;
    }
    for (var i = 0; i < FELD_IM_FEHLER.length; i++) {
      if (FELD_IM_FEHLER[i][0].test(text)) {
        var feld = document.getElementById(FELD_IM_FEHLER[i][1]);
        if (feld && feld.offsetParent !== null) {
          feld.setAttribute("aria-invalid", "true");
          feld.setAttribute("aria-describedby", "pj-fehler");
        }
        break;
      }
    }
  }
  function action(a, el) {
    if (a === "pj-neu-laden") {
      ladeFehler = null;
      clients = null;
      renderEntwickler();
      return true;
    }
    if (a === "pj-art") {
      gewaehlteArt = el.getAttribute("data-wert");
      var leiste = document.getElementById("pj-art-leiste");
      if (leiste) {
        var kn = leiste.querySelectorAll(".modus-knopf");
        for (var i = 0; i < kn.length; i++) {
          kn[i].classList.toggle("active", kn[i].getAttribute("data-wert") === gewaehlteArt);
          kn[i].setAttribute("aria-pressed", String(kn[i].getAttribute("data-wert") === gewaehlteArt));
        }
      }
      var felder = document.getElementById("pj-programm-felder");
      if (felder) {
        felder.classList.toggle("hidden", gewaehlteArt !== "programm");
      }
      var rl = document.getElementById("pj-redirect-lbl");
      if (rl) {
        rl.textContent = gewaehlteArt === "programm" ? "Rückkehr-Adresse (nur für „Mit COMMONS anmelden“, sonst leer)" : "Rückkehr-Adresse";
      }
      return true;
    }
    if (a === "pj-kopiere") {
      UI.copy(el.getAttribute("data-wert"), "Kopiert.");
      return true;
    }
    if (a === "pj-anlegen") {
      if (el.disabled) {
        return true;
      }
      var name = (document.getElementById("pj-name") || {}).value || "";
      var red = (document.getElementById("pj-redirect") || {}).value || "";
      var anfrage = {
        name: name.trim(),
        redirect: red.trim(),
        art: gewaehlteArt
      };
      if (gewaehlteArt === "programm") {
        anfrage.programm_kennung = ((document.getElementById("pj-kennung") || {}).value || "").trim().toLowerCase();
        anfrage.daten_url = ((document.getElementById("pj-daten") || {}).value || "").trim();
        if (!anfrage.redirect) {
          try {
            anfrage.redirect = new URL(anfrage.daten_url).origin + "/";
          } catch (e) {
            anfrage.redirect = "";
          }
        }
      }
      el.disabled = true;
      el.setAttribute("aria-busy", "true");
      anlegenFehlerZeigen("");
      Api.call("client_create", anfrage).then(function(j) {
        anlegenFehler = "";
        frischesGeheimnis = {
          name: name.trim(),
          client_id: j.client_id,
          client_secret: j.client_secret,
          daten_schluessel: j.daten_schluessel || null,
          art: j.art
        };
        if (j.programm_fehler) {
          UI.toast("Schlüssel angelegt, aber das Programm nicht: " + j.programm_fehler);
        }
        clients = null;
        renderEntwickler();
        laden();
      }).catch(function(e) {
        el.disabled = false;
        el.removeAttribute("aria-busy");
        anlegenFehlerZeigen(e && e.message ? e.message : "Das Anlegen ging gerade nicht. Gleich noch einmal versuchen.");
      });
      return true;
    }
    if (a === "pj-ds-zeigen") {
      var ziel = document.getElementById("ds-" + el.getAttribute("data-id"));
      if (!ziel) {
        return true;
      }
      var wert = dsWerte[el.getAttribute("data-id")] || "";
      ziel.innerHTML = '<div class="code-box mono geheim" style="margin-top:8px">' + esc(wert) + '</div><p class="sub">Trag ihn in deiner Luke als Umgebungsvariable <span class="mono">COMMONS_DATEN_SCHLUESSEL</span> ein. Nie in eine Datei, nie in einen Commit, nie in ein öffentliches Repository.</p><div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-kopiere" data-wert="' + esc(wert) + '">Kopieren</button><button type="button" class="btn-ghost" data-action="pj-ds-zu" data-id="' + esc(el.getAttribute("data-id")) + '">Wieder verbergen</button></div>';
      return true;
    }
    if (a === "pj-ds-zu") {
      var zu = document.getElementById("ds-" + el.getAttribute("data-id"));
      if (zu) {
        zu.innerHTML = "";
      }
      return true;
    }
    if (a === "pj-prog-schluessel") {
      var pid = el.getAttribute("data-id");
      var pname = el.getAttribute("data-name") || pid;
      var frag = UI.frage ? UI.frage({
        titel: "Eigenen Schlüssel anlegen?",
        satz: "Für „" + pname + "“. Den Schlüssel siehst du nur einmal, direkt danach.",
        ja: "Schlüssel anlegen",
        nein: "Abbrechen"
      }) : Promise.resolve(window.confirm('Für "' + pname + '" einen eigenen Schlüssel anlegen? Den Schlüssel siehst du nur einmal, direkt danach.'));
      frag.then(function(ja) {
        if (!ja) {
          return;
        }
        var knopf = knopfFuer("pj-prog-schluessel", pid);
        if (knopf) {
          knopf.disabled = true;
        }
        Api.call("admin_programm_schluessel", {
          program: pid
        }).then(function(j) {
          var kopieren = '<button type="button" class="btn" data-action="pj-kopiere" data-wert="' + esc(j.client_secret) + '">Geheimnis kopieren</button>';
          var gespeichert = '<button type="button" class="btn-ghost" data-action="close-sheet">Gespeichert</button>';
          var dsKopieren = '<button type="button" class="btn" data-action="pj-kopiere" data-wert="' + esc(j.daten_schluessel || j.client_secret) + '">Schlüssel kopieren</button>';
          UI.openSheet('<div class="sheet-title">Schlüssel für ' + esc(pname) + '</div><p class="sub">Du siehst ihn <b>nur jetzt</b>. Danach zeigt COMMONS ihn nicht mehr; wer ihn verliert, holt ihn beim Admin.</p>' + (j.daten_schluessel ? '<div class="pk-zeile"><span class="pk-label">Schlüssel</span><span class="mono geheim">' + esc(j.daten_schluessel) + '</span></div><p class="sub">Auf dem Server des Programms als <span class="mono">COMMONS_DATEN_SCHLUESSEL</span>.</p>' : "") + '<details class="pj-mehr"><summary>Nur für „Mit COMMONS anmelden“ (freiwillig)</summary><div class="pk-zeile"><span class="pk-label">Kennung</span><span class="mono">' + esc(j.client_id) + '</span></div><div class="pk-zeile"><span class="pk-label">Geheimnis</span><span class="mono geheim">' + esc(j.client_secret) + '</span></div><div class="btn-row"><button type="button" class="btn-ghost" data-action="pj-kopiere" data-wert="' + esc(j.client_secret) + '">Geheimnis kopieren</button></div></details><div class="btn-row" style="margin-top:12px">' + (designNeu() ? gespeichert + dsKopieren : dsKopieren + gespeichert) + "</div>", {
            schutz: "Der Schlüssel wird nicht noch einmal angezeigt."
          });
          clients = null;
          renderEntwickler();
          laden();
        }).catch(function(e) {
          var k2 = knopfFuer("pj-prog-schluessel", pid);
          if (k2) {
            k2.disabled = false;
          }
          fehlerBeiKnopf(k2, e && e.message ? e.message : "Das Anlegen ging gerade nicht.");
        });
      });
      return true;
    }
    if (a === "pj-verstanden") {
      frischesGeheimnis = null;
      renderEntwickler();
      return true;
    }
    if (a === "pj-kopieren") {
      if (frischesGeheimnis) {
        try {
          navigator.clipboard.writeText(frischesGeheimnis.client_secret);
          UI.toast("Geheimnis kopiert. Leg es an einen sicheren Ort.");
        } catch (e) {
          UI.toast("Kopieren ging nicht. Markier es von Hand.");
        }
      }
      return true;
    }
    if (a === "pj-stand-alle") {
      standLaden();
      return true;
    }
    if (a === "pj-stand-pruefen") {
      standLaden(el.getAttribute("data-id"));
      return true;
    }
    if (a === "pj-adresse-auf") {
      adresseOffen[el.getAttribute("data-id")] = true;
      renderEntwickler();
      var f = document.getElementById("pj-adr-" + el.getAttribute("data-id"));
      if (f) {
        f.focus();
      }
      return true;
    }
    if (a === "pj-adresse-zu") {
      delete adresseOffen[el.getAttribute("data-id")];
      renderEntwickler();
      return true;
    }
    if (a === "pj-adresse-speichern") {
      if (el.disabled) {
        return true;
      }
      var acid = el.getAttribute("data-id");
      var feld = document.getElementById("pj-adr-" + acid);
      var neuAdr = feld ? String(feld.value || "").trim() : "";
      el.disabled = true;
      el.setAttribute("aria-busy", "true");
      Api.call("client_daten_url_setzen", {
        client_id: acid,
        daten_url: neuAdr
      }).then(function(j) {
        delete adresseOffen[acid];
        UI.toast(j && j.programm_auch ? "Adresse gespeichert. COMMONS fragt ab jetzt dort." : "Adresse gespeichert.");
        clients = null;
        stand = null;
        renderEntwickler();
        laden();
      }).catch(function(e) {
        el.disabled = false;
        el.removeAttribute("aria-busy");
        fehlerBeiKnopf(el, e && e.message ? e.message : "Die Adresse ließ sich gerade nicht speichern.");
      });
      return true;
    }
    if (a === "pj-anleitung") {
      var k = document.getElementById("anl-" + el.getAttribute("data-id"));
      if (k) {
        k.classList.toggle("hidden");
        el.setAttribute("aria-expanded", String(!k.classList.contains("hidden")));
      }
      return true;
    }
    if (a === "pj-anmeldung") {
      var anm = document.getElementById("anm-" + el.getAttribute("data-id"));
      if (anm) {
        anm.classList.toggle("hidden");
        el.setAttribute("aria-expanded", String(!anm.classList.contains("hidden")));
      }
      return true;
    }
    if (a === "pj-loeschen") {
      var id = el.getAttribute("data-id");
      var lname = el.getAttribute("data-name") || "";
      var frag2 = UI.frage ? UI.frage({
        titel: "Schlüssel löschen?",
        satz: (lname ? "Für „" + lname + "“. " : "") + "Dein Projekt kann danach niemanden mehr über COMMONS anmelden.",
        ja: "Schlüssel löschen",
        nein: "Abbrechen",
        gefahr: true
      }) : Promise.resolve(window.confirm("Diesen Schlüssel löschen? Dein Projekt kann sich danach niemanden mehr über COMMONS anmelden."));
      frag2.then(function(ja) {
        if (!ja) {
          return;
        }
        Api.call("client_delete", {
          client_id: id
        }).then(function() {
          clients = null;
          renderEntwickler();
          laden();
        }).catch(function(e) {
          fehlerBeiKnopf(knopfFuer("pj-loeschen", id), e && e.message ? e.message : "Das Löschen ging gerade nicht.");
        });
      });
      return true;
    }
    if (a === "pj-zur-anmeldung") {
      location.reload();
      return true;
    }
    if (a === "pj-abbrechen") {
      location.hash = "#/start";
      return true;
    }
    if (a === "pj-erlauben") {
      if (el.disabled || el.getAttribute("data-scharf") !== "1") {
        return true;
      }
      var cid2 = el.getAttribute("data-id");
      var red2 = el.getAttribute("data-redirect");
      var state2 = stateAusLink();
      var anfrage2 = {
        client_id: cid2,
        redirect: red2
      };
      var challenge2 = linkWert("code_challenge");
      if (challenge2) {
        anfrage2.code_challenge = challenge2;
        anfrage2.code_challenge_method = linkWert("code_challenge_method");
      }
      el.disabled = true;
      el.setAttribute("data-laeuft", "1");
      Api.call("client_authorize", anfrage2).then(function(j) {
        var sicher = false;
        try {
          var ru = new URL(String(j.redirect || ""));
          sicher = ru.protocol === "https:" || ru.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(ru.hostname);
        } catch (e3) {
          sicher = false;
        }
        if (!sicher) {
          throw new Error("Die Rücksprung-Adresse dieses Projekts ist nicht sicher. Es geht nicht weiter.");
        }
        var ziel2 = j.redirect + (j.redirect.indexOf("?") >= 0 ? "&" : "?") + "code=" + encodeURIComponent(j.code) + (state2 ? "&state=" + encodeURIComponent(state2) : "");
        location.href = ziel2;
      }).catch(function(e) {
        el.removeAttribute("data-laeuft");
        fehlerBeiKnopf(el, e && e.message ? e.message : "Das ging gerade nicht. Gleich noch einmal versuchen.");
      });
      return true;
    }
    return false;
  }
  function reset() {
    clients = null;
    frischesGeheimnis = null;
    erlaubenStand = null;
    gewaehlteArt = "programm";
    anlegenFehler = "";
    dsWerte = {};
    stand = null;
    standReihe = [];
    standAm = 0;
    standFehler = "";
    adresseOffen = {};
  }
  return {
    renderEntwickler: renderEntwickler,
    renderErlauben: renderErlauben,
    action: action,
    reset: reset
  };
}();
