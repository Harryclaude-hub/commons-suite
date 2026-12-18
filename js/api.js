"use strict";

var Api = function() {
  var LS_TOKEN = "commons.token.v1";
  var LS_PROFILE = "commons.profile.v1";
  var LS_GERAET = "commons.geraet.v1";
  function geraetKennung() {
    try {
      var g = localStorage.getItem(LS_GERAET);
      if (g && /^[a-f0-9]{32}$/.test(g)) {
        return g;
      }
      var b = new Uint8Array(16);
      crypto.getRandomValues(b);
      g = Array.prototype.map.call(b, function(x) {
        return ("0" + x.toString(16)).slice(-2);
      }).join("");
      localStorage.setItem(LS_GERAET, g);
      return g;
    } catch (e) {
      return "";
    }
  }
  var cfg = typeof COMMONS_CONFIG !== "undefined" ? COMMONS_CONFIG : {};
  var fnUrl = cfg.supabaseUrl ? cfg.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/" + (cfg.functionName || "commons-api") : "";
  var token = null;
  var profile = null;
  try {
    token = localStorage.getItem(LS_TOKEN) || null;
    var rawP = localStorage.getItem(LS_PROFILE);
    profile = rawP ? JSON.parse(rawP) : null;
  } catch (e) {}
  var supa = null;
  var myChannel = null;
  var listeners = {};
  var counts = {
    post: 0,
    chat: 0
  };
  var zweifaktor = null;
  var zweifaktorZeit = 0;
  var sitzung = null;
  var huelle = function() {
    var weg = null, art = "";
    try {
      if (window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === "function") {
        weg = window.chrome.webview;
        art = "windows";
      } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.commons) {
        weg = window.webkit.messageHandlers.commons;
        art = "iphone";
      } else if (window.commonsApp && typeof window.commonsApp.postMessage === "function") {
        weg = window.commonsApp;
        art = "android";
      }
    } catch (e) {
      weg = null;
      art = "";
    }
    return {
      da: !!weg,
      art: art,
      melden: function(wort) {
        if (!weg) {
          return;
        }
        try {
          weg.postMessage(String(wort).slice(0, 100));
        } catch (e) {}
      }
    };
  }();
  function enabled() {
    return !!(fnUrl && cfg.publishableKey);
  }
  function loggedIn() {
    return !!(token && profile && profile.id);
  }
  function on(ev, fn) {
    (listeners[ev] = listeners[ev] || []).push(fn);
  }
  function emit(ev, data) {
    var arr = listeners[ev] || [];
    for (var i = 0; i < arr.length; i++) {
      try {
        arr[i](data);
      } catch (e) {}
    }
  }
  function idb() {
    return new Promise(function(resolve, reject) {
      var req = indexedDB.open("commons", 1);
      req.onupgradeneeded = function() {
        req.result.createObjectStore("kv");
      };
      req.onsuccess = function() {
        resolve(req.result);
      };
      req.onerror = function() {
        reject(req.error);
      };
    });
  }
  function idbSet(key, value) {
    return idb().then(function(db) {
      return new Promise(function(resolve) {
        var tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(value, key);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    }).catch(function() {});
  }
  function idbGet(key) {
    return idb().then(function(db) {
      return new Promise(function(resolve) {
        var g = db.transaction("kv", "readonly").objectStore("kv").get(key);
        g.onsuccess = function() {
          resolve(g.result);
        };
        g.onerror = function() {
          resolve(null);
        };
      });
    }).catch(function() {
      return null;
    });
  }
  function idbGetStreng(key) {
    return idb().then(function(db) {
      return new Promise(function(resolve, reject) {
        var g = db.transaction("kv", "readonly").objectStore("kv").get(key);
        g.onsuccess = function() {
          resolve(g.result);
        };
        g.onerror = function() {
          reject(g.error || new Error("IndexedDB"));
        };
      });
    });
  }
  function bildMerken(id, stand, url) {
    if (!/^[0-9a-f-]{36}$/.test(String(id)) || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(String(url))) {
      return;
    }
    idbSet("bild:" + id, {
      stand: String(stand || "?"),
      url: String(url)
    });
  }
  function bildLokal(id) {
    if (!loggedIn()) {
      return Promise.resolve(null);
    }
    return idbGet("bild:" + String(id)).then(function(v) {
      return v && typeof v === "object" && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/]+={0,2}$/.test(String(v.url || "")) ? v : null;
    });
  }
  function bilderLeeren() {
    return idb().then(function(db) {
      return new Promise(function(resolve) {
        var tx = db.transaction("kv", "readwrite");
        var st = tx.objectStore("kv");
        var c = st.openCursor();
        c.onsuccess = function() {
          var cur = c.result;
          if (!cur) {
            return;
          }
          if (String(cur.key).indexOf("bild:") === 0) {
            cur["delete"]();
          }
          cur["continue"]();
        };
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    }).catch(function() {});
  }
  function persistSession() {
    try {
      if (token) {
        localStorage.setItem(LS_TOKEN, token);
      } else {
        localStorage.removeItem(LS_TOKEN);
      }
      if (profile) {
        localStorage.setItem(LS_PROFILE, JSON.stringify(profile));
      } else {
        localStorage.removeItem(LS_PROFILE);
      }
    } catch (e) {}
    idbSet("token", token || "");
    idbSet("fnUrl", fnUrl);
    idbSet("apikey", cfg.publishableKey || "");
  }
  var wartendTotp = null;
  var vorher = {};
  var schluesselGeaendert = 0;
  var totpZuletzt = {};
  var moeglichFrage = null;
  var KEIN_ABLEGEN = "Der Schlüssel ließ sich auf diesem Gerät nicht ablegen. Es ist nichts eingerichtet. Nimm ein normales Fenster oder die App.";
  function kontoGueltig(k) {
    return typeof k === "string" && /^[A-Za-z0-9-]{1,64}$/.test(k);
  }
  function istSchluessel(k) {
    return !!k && typeof CryptoKey !== "undefined" && k instanceof CryptoKey;
  }
  function idbStreng(key, value) {
    return idb().then(function(db) {
      return new Promise(function(resolve, reject) {
        var tx;
        try {
          tx = db.transaction("kv", "readwrite");
          tx.objectStore("kv").put(value, key);
        } catch (e) {
          reject(e);
          return;
        }
        tx.oncomplete = function() {
          resolve();
        };
        tx.onerror = function() {
          reject(tx.error || new Error("IndexedDB"));
        };
        tx.onabort = function() {
          reject(tx.error || new Error("IndexedDB"));
        };
      });
    });
  }
  function idbWeg(key) {
    return idb().then(function(db) {
      return new Promise(function(resolve) {
        try {
          var tx = db.transaction("kv", "readwrite");
          tx.objectStore("kv")["delete"](key);
          tx.oncomplete = resolve;
          tx.onerror = resolve;
          tx.onabort = resolve;
        } catch (e) {
          resolve();
        }
      });
    }).catch(function() {});
  }
  function schluesselMoeglich() {
    if (moeglichFrage) {
      return moeglichFrage;
    }
    moeglichFrage = Promise.resolve().then(function() {
      if (!window.crypto || !crypto.subtle || typeof indexedDB === "undefined" || window.isSecureContext === false) {
        return false;
      }
      return crypto.subtle.generateKey({
        name: "HMAC",
        hash: "SHA-1",
        length: 160
      }, false, [ "sign" ]).then(function(k) {
        return idbStreng("schluessel-probe", {
          k: k
        }).then(function() {
          return idbGet("schluessel-probe");
        });
      }).then(function(v) {
        idbWeg("schluessel-probe");
        return !!(v && istSchluessel(v.k));
      });
    }).catch(function() {
      return false;
    });
    return moeglichFrage;
  }
  function speicherBitten() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === "function") {
        return navigator.storage.persist().then(function() {
          return true;
        }, function() {
          return true;
        });
      }
    } catch (e) {}
    return Promise.resolve(true);
  }
  function hauptSchluessel(konto) {
    konto = konto || profile && profile.id || "";
    var leer = {
      freigabe: null,
      totp: null
    };
    if (!kontoGueltig(konto)) {
      return Promise.resolve(leer);
    }
    var lesen = Promise.all([ idbGetStreng("freigabe:" + konto), idbGetStreng("totp:" + konto) ]).then(function(r) {
      var vf = vorher["freigabe:" + konto], vt = vorher["totp:" + konto];
      var f = vf ? vf.eintrag : r[0];
      var t = vt ? vt.eintrag : r[1];
      return {
        freigabe: f && f.konto === konto && istSchluessel(f.privat) && typeof f.x === "string" ? f : null,
        totp: t && t.konto === konto && istSchluessel(t.key) ? t : null
      };
    });
    var unklar = function() {
      return {
        freigabe: null,
        totp: null,
        unklar: true
      };
    };
    var spaet = new Promise(function(r) {
      setTimeout(function() {
        r(unklar());
      }, 2e3);
    });
    return Promise.race([ lesen, spaet ]).catch(function() {
      return unklar();
    });
  }
  function b64url(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) {
      s += String.fromCharCode(bytes[i]);
    }
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function freigabeSchluesselNeu(konto) {
    var platz = "freigabe:" + konto;
    if (!kontoGueltig(konto)) {
      return Promise.reject(new Error("Bitte melde dich neu an."));
    }
    if (vorher[platz]) {
      return Promise.reject(new Error("Gerade wird schon ein Schlüssel eingerichtet. Bitte kurz warten."));
    }
    var paar = null;
    return Promise.resolve().then(function() {
      return crypto.subtle.generateKey({
        name: "ECDSA",
        namedCurve: "P-256"
      }, false, [ "sign", "verify" ]);
    }).then(function(p) {
      paar = p;
      return crypto.subtle.exportKey("jwk", p.publicKey);
    }).then(function(jwk) {
      if (!jwk || !/^[A-Za-z0-9_-]{43}$/.test(String(jwk.x)) || !/^[A-Za-z0-9_-]{43}$/.test(String(jwk.y))) {
        throw new Error("Der Schlüssel ließ sich nicht erzeugen.");
      }
      return idbGet(platz).then(function(alt) {
        if (vorher[platz]) {
          throw new Error("Gerade wird schon ein Schlüssel eingerichtet. Bitte kurz warten.");
        }
        vorher[platz] = {
          eintrag: alt || null,
          neu: jwk.x,
          seit: Date.now()
        };
        schluesselGeaendert = Date.now();
        return idbStreng(platz, {
          konto: konto,
          privat: paar.privateKey,
          x: jwk.x
        }).then(null, function() {
          delete vorher[platz];
          throw new Error(KEIN_ABLEGEN);
        });
      }).then(function() {
        schluesselGeaendert = Date.now();
        return {
          x: jwk.x,
          y: jwk.y
        };
      });
    });
  }
  function freigabeBehalten(konto) {
    delete vorher["freigabe:" + konto];
    schluesselGeaendert = Date.now();
  }
  function freigabeVerwerfen(konto, e) {
    var platz = "freigabe:" + konto;
    var v = vorher[platz];
    if (!v) {
      return Promise.resolve();
    }
    var klar = !!(e && e.status >= 400 && e.status < 500);
    var frage = klar ? Promise.resolve(null) : call("zweifaktor_stand", {}, true).then(null, function() {
      return false;
    });
    return frage.then(function(s) {
      var fx = s && typeof s.fx === "string" && s.fx.length >= 8 ? s.fx : "";
      if (s === false || fx && v.neu.slice(0, fx.length) === fx) {
        delete vorher[platz];
        return null;
      }
      schluesselGeaendert = Date.now();
      return (v.eintrag ? idbStreng(platz, v.eintrag) : idbWeg(platz)).then(null, function() {});
    }).then(function() {
      if (vorher[platz] === v) {
        delete vorher[platz];
      }
      schluesselGeaendert = Date.now();
    });
  }
  function freigabeLoeschen(konto) {
    delete vorher["freigabe:" + konto];
    return kontoGueltig(konto) ? idbWeg("freigabe:" + konto) : Promise.resolve();
  }
  function totpLoeschen(konto) {
    delete vorher["totp:" + konto];
    if (wartendTotp && wartendTotp.konto === konto) {
      wartendTotp = null;
    }
    return kontoGueltig(konto) ? idbWeg("totp:" + konto) : Promise.resolve();
  }
  function base32Bytes(text) {
    var s = String(text || "").toUpperCase().replace(/[\s=-]/g, "");
    if (!/^[A-Z2-7]{16,128}$/.test(s)) {
      return null;
    }
    var A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    var bits = 0, wert = 0, aus = [];
    for (var i = 0; i < s.length; i++) {
      wert = (wert << 5 | A.indexOf(s.charAt(i))) & 4095;
      bits += 5;
      if (bits >= 8) {
        aus.push(wert >>> bits - 8 & 255);
        bits -= 8;
      }
    }
    return new Uint8Array(aus);
  }
  function totpEinlesen(base32, konto) {
    var platz = "totp:" + konto;
    return Promise.resolve().then(function() {
      var roh = base32Bytes(base32);
      if (!roh || roh.length < 10 || !kontoGueltig(konto)) {
        throw new Error("Das Geheimnis vom Server ist unbrauchbar.");
      }
      if (vorher[platz]) {
        throw new Error("Gerade wird schon ein Code eingerichtet. Bitte kurz warten.");
      }
      return crypto.subtle.importKey("raw", roh, {
        name: "HMAC",
        hash: "SHA-1"
      }, false, [ "sign" ]).then(function(key) {
        roh.fill(0);
        return idbGet(platz).then(function(alt) {
          if (vorher[platz]) {
            throw new Error("Gerade wird schon ein Code eingerichtet. Bitte kurz warten.");
          }
          vorher[platz] = {
            eintrag: alt || null,
            neu: "",
            seit: Date.now()
          };
          schluesselGeaendert = Date.now();
          return idbStreng(platz, {
            konto: konto,
            key: key,
            seit: null,
            schritt: 0
          }).then(null, function() {
            delete vorher[platz];
            throw new Error("Der Code-Schlüssel ließ sich auf diesem Gerät nicht ablegen. Der Code ist nicht eingerichtet.");
          });
        }).then(function() {
          schluesselGeaendert = Date.now();
          wartendTotp = {
            konto: konto,
            key: key
          };
          return true;
        });
      });
    });
  }
  function totpBehalten(konto, seit) {
    var platz = "totp:" + konto;
    var w = wartendTotp && wartendTotp.konto === konto ? wartendTotp : null;
    wartendTotp = null;
    delete vorher[platz];
    schluesselGeaendert = Date.now();
    if (!w) {
      return Promise.resolve(true);
    }
    return idbStreng(platz, {
      konto: konto,
      key: w.key,
      seit: seit ? String(seit) : null,
      schritt: totpZuletzt[konto] || 0
    }).then(function() {
      schluesselGeaendert = Date.now();
      return true;
    }, function() {
      return false;
    });
  }
  function totpVerwerfen(konto, e) {
    var platz = "totp:" + konto;
    var v = vorher[platz];
    var w = wartendTotp && wartendTotp.konto === konto ? wartendTotp : null;
    wartendTotp = null;
    if (!v) {
      return Promise.resolve();
    }
    var klar = !!(e && e.status >= 400 && e.status < 500);
    var frage = klar ? Promise.resolve(null) : call("zweifaktor_stand", {}, true).then(null, function() {
      return null;
    });
    return frage.then(function(s) {
      var cs = s && typeof s.code_seit === "string" ? Date.parse(s.code_seit) : NaN;
      var altSeit = v.eintrag && v.eintrag.seit ? String(v.eintrag.seit) : "";
      if (w && s && s.wege && s.wege.code && isFinite(cs) && cs > v.seit - 12e4 && !(altSeit && zeitPasst(altSeit, s.code_seit))) {
        return idbStreng(platz, {
          konto: konto,
          key: w.key,
          seit: s.code_seit,
          schritt: totpZuletzt[konto] || 0
        }).then(null, function() {});
      }
      schluesselGeaendert = Date.now();
      return (v.eintrag ? idbStreng(platz, v.eintrag) : idbWeg(platz)).then(null, function() {});
    }).then(function() {
      if (vorher[platz] === v) {
        delete vorher[platz];
      }
      schluesselGeaendert = Date.now();
    });
  }
  function totpRechnen(key, schritt) {
    var n = new Uint8Array(8);
    var x = schritt;
    for (var i = 7; i >= 0; i--) {
      n[i] = x % 256;
      x = Math.floor(x / 256);
    }
    return crypto.subtle.sign("HMAC", key, n).then(function(sig) {
      var h = new Uint8Array(sig);
      var o = h[h.length - 1] & 15;
      var w = (h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3];
      return String(w % 1e6).padStart(6, "0");
    });
  }
  function totpCode(konto, schritt) {
    konto = konto || profile && profile.id || "";
    var w = wartendTotp && wartendTotp.konto === konto ? wartendTotp : null;
    var holen = w ? Promise.resolve(w) : hauptSchluessel(konto).then(function(k) {
      return k.totp;
    });
    return holen.then(function(t) {
      if (!t) {
        throw new Error("Auf diesem Gerät liegt kein Code-Schlüssel.");
      }
      return totpRechnen(t.key, typeof schritt === "number" ? schritt : Math.floor(Date.now() / 3e4));
    });
  }
  function totpCodeSelbst(konto) {
    konto = konto || profile && profile.id || "";
    var jetzt = Math.floor(Date.now() / 3e4);
    var s = Math.max(jetzt, (totpZuletzt[konto] || 0) + 1);
    var warten = s > jetzt + 1 ? (s - 1) * 3e4 - Date.now() + 50 : 0;
    return new Promise(function(r) {
      setTimeout(r, Math.max(0, warten));
    }).then(function() {
      return totpCode(konto, s);
    }).then(function(c) {
      totpZuletzt[konto] = s;
      return c;
    });
  }
  function totpSchrittFrei(konto) {
    konto = konto || profile && profile.id || "";
    return hauptSchluessel(konto).then(function(k) {
      var gemerkt = Math.max(totpZuletzt[konto] || 0, k.totp && Number(k.totp.schritt) || 0);
      return Math.max(Math.floor(Date.now() / 3e4), gemerkt + 1);
    });
  }
  function signieren(konto, text) {
    return hauptSchluessel(konto).then(function(k) {
      if (!k.freigabe) {
        var f = new Error(k.unklar ? "Der Schlüssel-Speicher antwortet gerade nicht. Bitte noch einmal." : "Auf diesem Gerät liegt kein Freigabe-Schlüssel.");
        f.unklar = !!k.unklar;
        throw f;
      }
      return crypto.subtle.sign({
        name: "ECDSA",
        hash: "SHA-256"
      }, k.freigabe.privat, (new TextEncoder).encode(String(text)));
    }).then(function(sig) {
      return b64url(new Uint8Array(sig));
    });
  }
  function zeitPasst(a, b) {
    var x = Date.parse(a), y = Date.parse(b);
    if (!isFinite(x) || !isFinite(y)) {
      return true;
    }
    return Math.abs(x - y) < 2e3;
  }
  function wegeAufraeumen(stand, gefragt, konto) {
    konto = konto || profile && profile.id || "";
    return hauptSchluessel(konto).then(function(k) {
      var w = stand && stand.wege;
      if (!w || typeof w !== "object" || gefragt && gefragt < schluesselGeaendert) {
        return k;
      }
      var weg = [];
      var fx = stand && typeof stand.fx === "string" && stand.fx.length >= 8 ? stand.fx : "";
      if (k.freigabe && !vorher["freigabe:" + konto] && (w.freigabe === false || fx && k.freigabe.x.slice(0, fx.length) !== fx)) {
        weg.push(freigabeLoeschen(konto));
        k.freigabe = null;
      }
      var cs = stand && typeof stand.code_seit === "string" ? stand.code_seit : "";
      if (k.totp && !vorher["totp:" + konto] && (w.code === false || cs && k.totp.seit && !zeitPasst(cs, k.totp.seit))) {
        weg.push(totpLoeschen(konto));
        k.totp = null;
      }
      return Promise.all(weg).then(function() {
        return k;
      });
    });
  }
  function sitzungsKennung() {
    if (sitzung && typeof sitzung.id === "string" && /^[A-Za-z0-9-]{1,64}$/.test(sitzung.id)) {
      return Promise.resolve(sitzung.id);
    }
    return call("geraete_liste", {}, true).then(function(j) {
      var m = (j && j.geraete || []).filter(function(g) {
        return g && g.dieses;
      })[0];
      var id = m && typeof m.id === "string" && /^[A-Za-z0-9-]{1,64}$/.test(m.id) ? m.id : "";
      if (id) {
        sitzung = Object.assign({}, sitzung || {}, {
          id: id
        });
      }
      return id;
    }).catch(function() {
      return "";
    });
  }
  var PK_VORRAT_MS = 6e4;
  var PK_ANMELDUNG_MS = 1e5;
  var PK_FREMD = "Passkeys gehen nur auf der Seite von COMMONS selbst.";
  var pkMoeglichFrage = null;
  var pkVorrat = {};
  var pkHolt = {};
  function b64urlBytes(s) {
    if (typeof s !== "string" || s.length > 8192 || !/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) {
      return null;
    }
    var t = s.replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) {
      t += "=";
    }
    try {
      var bin = atob(t), aus = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) {
        aus[i] = bin.charCodeAt(i);
      }
      return aus;
    } catch (e) {
      return null;
    }
  }
  function passkeyMoeglich() {
    if (pkMoeglichFrage) {
      return pkMoeglichFrage;
    }
    pkMoeglichFrage = Promise.resolve().then(function() {
      if (huelle.da && (huelle.art === "iphone" || huelle.art === "android")) {
        return {
          nutzen: false,
          anlegen: false,
          grund: "huelle"
        };
      }
      var P = window.PublicKeyCredential;
      if (!P || !navigator.credentials || typeof navigator.credentials.create !== "function" || typeof navigator.credentials.get !== "function" || window.isSecureContext === false) {
        return {
          nutzen: false,
          anlegen: false,
          grund: "browser"
        };
      }
      if (typeof P.isUserVerifyingPlatformAuthenticatorAvailable !== "function") {
        return {
          nutzen: true,
          anlegen: false,
          grund: "geraet"
        };
      }
      var spaet = new Promise(function(r) {
        setTimeout(function() {
          r(false);
        }, 2e3);
      });
      var frage = Promise.resolve(P.isUserVerifyingPlatformAuthenticatorAvailable()).then(function(ja) {
        return ja === true;
      }, function() {
        return false;
      });
      return Promise.race([ frage, spaet ]).then(function(ja) {
        return {
          nutzen: true,
          anlegen: ja,
          grund: ja ? "" : "geraet"
        };
      });
    }).catch(function() {
      return {
        nutzen: false,
        anlegen: false,
        grund: "browser"
      };
    });
    return pkMoeglichFrage;
  }
  function passkeyFrageLesen(f, zweck) {
    var ch = f && b64urlBytes(f.challenge);
    var zeit = Number(f && f.zeit);
    var rp = f && typeof f.rp_id === "string" ? f.rp_id : "";
    if (!ch || ch.length < 16 || ch.length > 64 || !Number.isSafeInteger(zeit) || zeit <= 0 || !/^[a-z0-9.-]{1,253}$/i.test(rp)) {
      throw new Error("Die Passkey-Frage des Servers ist unbrauchbar. Bitte noch einmal.");
    }
    function liste(l) {
      return (Array.isArray(l) ? l : []).slice(0, 20).map(function(id) {
        var b = b64urlBytes(id);
        return b && b.length >= 1 && b.length <= 1023 ? {
          text: String(id),
          bytes: b
        } : null;
      }).filter(function(x) {
        return !!x;
      });
    }
    var o = {
      zweck: zweck,
      challenge: ch,
      zeit: zeit,
      rpId: rp,
      erlauben: liste(f.erlauben),
      ausschliessen: liste(f.ausschliessen),
      empfangen: Date.now(),
      konto: profile && profile.id || ""
    };
    if (zweck === "anlegen") {
      var u = f.user && typeof f.user === "object" ? f.user : {};
      var uid = b64urlBytes(u.id);
      if (!uid || uid.length < 1 || uid.length > 64) {
        throw new Error("Die Passkey-Frage des Servers ist unbrauchbar. Bitte noch einmal.");
      }
      var name = String(u.name || "").slice(0, 64) || "commons";
      o.user = {
        id: uid,
        name: name,
        displayName: String(u.displayName || name).slice(0, 64) || name
      };
    }
    return o;
  }
  function passkeyFrage(zweck) {
    return call("passkey_frage", {
      zweck: zweck
    }, true).then(function(f) {
      return passkeyFrageLesen(f, zweck);
    });
  }
  function passkeyFrisch(f) {
    return !!f && f.konto === (profile && profile.id || "") && Date.now() - f.empfangen < PK_VORRAT_MS;
  }
  function passkeyVorbereiten(zweck) {
    if (!loggedIn() || pkHolt[zweck] || passkeyFrisch(pkVorrat[zweck])) {
      return;
    }
    pkHolt[zweck] = true;
    passkeyFrage(zweck).then(function(f) {
      pkVorrat[zweck] = f;
    }, function() {}).then(function() {
      pkHolt[zweck] = false;
    });
  }
  function passkeyAusVorrat(zweck) {
    var f = pkVorrat[zweck];
    delete pkVorrat[zweck];
    return passkeyFrisch(f) ? f : null;
  }
  function passkeyZurueckLegen(f) {
    if (f && f.zweck && f.zweck !== "anmeldung" && passkeyFrisch(f)) {
      pkVorrat[f.zweck] = f;
    }
  }
  function passkeyFehler(e) {
    if (e && e.passkeyFehler) {
      return e;
    }
    var n = e && typeof e.name === "string" ? e.name : "";
    var bekannt = {
      NotAllowedError: "Der Passkey wurde nicht bestätigt (abgebrochen, abgelaufen oder vom Browser nicht erlaubt).",
      InvalidStateError: "Auf diesem Gerät liegt schon ein Passkey für dein Konto.",
      SecurityError: PK_FREMD,
      NotSupportedError: "Dieses Gerät kann so einen Passkey nicht anlegen.",
      AbortError: "Abgebrochen."
    };
    var dom = typeof DOMException !== "undefined" && e instanceof DOMException;
    var f = new Error(bekannt[n] || !dom && e && e.message || "Der Passkey ging gerade nicht. Bitte noch einmal.");
    f.passkeyFehler = true;
    f.art = n;
    f.nochmal = n === "NotAllowedError" || n === "AbortError";
    return f;
  }
  function pkZeitLimit(frage) {
    return Math.max(2e4, 115e3 - (Date.now() - frage.empfangen));
  }
  function passkeyErzeugen(frage) {
    var p;
    try {
      if (!frage || frage.zweck !== "anlegen" || !frage.user) {
        throw new Error("Bitte noch einmal.");
      }
      if (frage.rpId !== location.hostname) {
        throw new Error(PK_FREMD);
      }
      p = navigator.credentials.create({
        publicKey: {
          rp: {
            id: frage.rpId,
            name: "COMMONS"
          },
          user: {
            id: frage.user.id,
            name: frage.user.name,
            displayName: frage.user.displayName
          },
          challenge: frage.challenge,
          pubKeyCredParams: [ {
            type: "public-key",
            alg: -7
          }, {
            type: "public-key",
            alg: -257
          } ],
          timeout: pkZeitLimit(frage),
          attestation: "none",
          authenticatorSelection: {
            residentKey: "preferred",
            requireResidentKey: false,
            userVerification: "required"
          },
          excludeCredentials: frage.ausschliessen.map(function(c) {
            return {
              type: "public-key",
              id: c.bytes
            };
          })
        }
      });
    } catch (e) {
      return Promise.reject(passkeyFehler(e));
    }
    return Promise.resolve(p).then(function(cred) {
      var r = cred && cred.response;
      if (!cred || cred.type !== "public-key" || !r || !r.attestationObject || !r.clientDataJSON) {
        throw new Error("Der Browser hat keinen Passkey geliefert. Bitte noch einmal.");
      }
      var tr = [];
      try {
        if (typeof r.getTransports === "function") {
          tr = r.getTransports();
        }
      } catch (e) {
        tr = [];
      }
      tr = (Array.isArray(tr) ? tr : []).filter(function(t) {
        return typeof t === "string" && /^[a-z-]{1,20}$/.test(t);
      }).slice(0, 8);
      return {
        zeit: frage.zeit,
        attestationObject: b64url(new Uint8Array(r.attestationObject)),
        clientDataJSON: b64url(new Uint8Array(r.clientDataJSON)),
        transports: tr
      };
    }).catch(function(e) {
      throw passkeyFehler(e);
    });
  }
  function passkeyHolen(frage) {
    var p;
    try {
      if (!frage || frage.zweck !== "anmeldung" && frage.zweck !== "bestaetigung") {
        throw new Error("Bitte noch einmal.");
      }
      if (frage.rpId !== location.hostname) {
        throw new Error(PK_FREMD);
      }
      p = navigator.credentials.get({
        publicKey: {
          challenge: frage.challenge,
          rpId: frage.rpId,
          timeout: pkZeitLimit(frage),
          userVerification: "required",
          allowCredentials: frage.erlauben.map(function(c) {
            return {
              type: "public-key",
              id: c.bytes
            };
          })
        }
      });
    } catch (e) {
      return Promise.reject(passkeyFehler(e));
    }
    return Promise.resolve(p).then(function(cred) {
      var r = cred && cred.response;
      if (!cred || cred.type !== "public-key" || !cred.rawId || !r || !r.authenticatorData || !r.clientDataJSON || !r.signature) {
        throw new Error("Der Browser hat keine Unterschrift geliefert. Bitte noch einmal.");
      }
      return {
        zeit: frage.zeit,
        passkey: {
          id: b64url(new Uint8Array(cred.rawId)),
          clientDataJSON: b64url(new Uint8Array(r.clientDataJSON)),
          authenticatorData: b64url(new Uint8Array(r.authenticatorData)),
          signature: b64url(new Uint8Array(r.signature))
        }
      };
    }).catch(function(e) {
      throw passkeyFehler(e);
    });
  }
  function wegeLesen(w) {
    if (!w || typeof w !== "object") {
      return null;
    }
    var o = {
      code: w.code === true,
      freigabe: w.freigabe === true
    };
    if (typeof w.passkey === "boolean") {
      o.passkey = w.passkey;
    }
    if (typeof w.reserve === "boolean") {
      o.reserve = w.reserve;
    }
    return o;
  }
  var messung = [];
  function ladeMarke(name) {
    if (messung.length < 80 && window.performance) {
      messung.push({
        art: "marke",
        name: String(name || "").slice(0, 60),
        ab: Math.round(performance.now()),
        dauer: null,
        status: null
      });
    }
  }
  function fetch(url, opt) {
    var t0 = window.performance ? performance.now() : 0;
    var e = null;
    try {
      if (messung.length < 80 && window.performance) {
        var u = String(url || "");
        var art = u.indexOf("/functions/v1/commons-projekte") >= 0 ? "projekte" : u.indexOf("/functions/v1/") >= 0 ? "tuer" : u.indexOf("/realtime/") >= 0 ? "realtime" : "anders";
        var name = "";
        if (opt && typeof opt.body === "string" && opt.body.length < 2e4) {
          var b = JSON.parse(opt.body);
          name = String(b && (b.aktion || b.action) || "");
          if (name === "buendel" && b && Array.isArray(b.aktionen)) {
            name += " (" + b.aktionen.map(function(x) {
              return x && x.aktion;
            }).join(", ") + ")";
          }
          if (name === "programm_daten_buendel" && b && Array.isArray(b.abfragen)) {
            name += " (" + b.abfragen.map(function(x) {
              return x && x.program + ":" + x.aktion;
            }).join(", ") + ")";
          }
          if (name === "programm_daten" && b) {
            name += " (" + b.program + ":" + (b.aktion || "tage") + ")";
          }
        }
        e = {
          art: art,
          name: name.slice(0, 200),
          ab: Math.round(t0),
          dauer: null,
          status: null
        };
        messung.push(e);
      }
    } catch (x) {
      e = null;
    }
    var p = window.fetch(url, opt);
    if (e) {
      p.then(function(r) {
        e.dauer = Math.round(performance.now() - t0);
        e.status = r.status;
      }, function() {
        e.dauer = Math.round(performance.now() - t0);
        e.status = 0;
      });
    }
    return p;
  }
  function call(action, data, wiederholt, leise) {
    if (!enabled()) {
      return Promise.reject(new Error("Der Server ist noch nicht angeschlossen."));
    }
    var headers = {
      "Content-Type": "application/json",
      apikey: cfg.publishableKey
    };
    if (token) {
      headers["x-commons-token"] = token;
    }
    var benutzt = token;
    var leiseLaden = window.Laden && !leise ? window.Laden : null;
    if (leiseLaden) {
      leiseLaden.start();
    }
    var antwortP = fetch(fnUrl, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(Object.assign({
        action: action
      }, data || {}))
    }).then(function(res) {
      return res.json().catch(function() {
        return null;
      }).then(function(j) {
        if (!res.ok || !j || j.error) {
          var msg = j && j.error ? j.error : "Serverfehler (HTTP " + res.status + ")";
          if (/^Unbekannte Aktion/i.test(msg)) {
            msg = "Diese Funktion (" + action + ") kennt der Server noch nicht. Die App ist neuer als die Tür. Der Admin muss die Edge Function commons-api einmal neu deployen, danach geht der Knopf.";
          }
          var fehler = new Error(msg);
          fehler.status = res.status;
          fehler.faktor = j && j.faktor || null;
          fehler.daten = j || null;
          if (res.status === 401 && token && benutzt) {
            sitzungVerloren(benutzt);
            throw fehler;
          }
          if (fehler.faktor === "noetig" && token && !wiederholt) {
            return faktorBlatt().then(function() {
              return call(action, data, true);
            }, function(abbruch) {
              if (abbruch && abbruch.abgebrochen) {
                fehler.abgebrochen = true;
                fehler.grund = abbruch.grund || "weg";
              }
              throw fehler;
            });
          }
          if (fehler.faktor === "einrichten" && !leise) {
            emit("faktor-einrichten", {
              action: action
            });
          }
          throw fehler;
        }
        return j;
      });
    }, function() {
      var netzFehler = new Error("Keine Verbindung zum Server.");
      netzFehler.netz = true;
      throw netzFehler;
    });
    if (leiseLaden) {
      antwortP.then(function() {
        leiseLaden.ende();
      }, function() {
        leiseLaden.ende();
      });
    }
    return antwortP;
  }
  var datenWarte = [], datenUhr = null, datenAus = false;
  var DATEN_MAX = 12;
  function programmDaten(data) {
    if (datenAus || !token || !enabled()) {
      return call("programm_daten", data);
    }
    return new Promise(function(ja, nein) {
      datenWarte.push({
        data: data || {},
        ja: ja,
        nein: nein
      });
      if (datenWarte.length >= DATEN_MAX) {
        datenLos();
        return;
      }
      if (!datenUhr) {
        datenUhr = setTimeout(datenLos, 25);
      }
    });
  }
  function datenEinzeln(liste) {
    liste.forEach(function(x) {
      call("programm_daten", x.data).then(x.ja, x.nein);
    });
  }
  function datenLos() {
    if (datenUhr) {
      clearTimeout(datenUhr);
      datenUhr = null;
    }
    var liste = datenWarte;
    datenWarte = [];
    if (!liste.length) {
      return;
    }
    if (liste.length === 1) {
      datenEinzeln(liste);
      return;
    }
    call("programm_daten_buendel", {
      abfragen: liste.map(function(x) {
        return x.data;
      })
    }).then(function(j) {
      var erg = j && Array.isArray(j.ergebnisse) && j.ergebnisse.length === liste.length ? j.ergebnisse : null;
      if (!erg) {
        datenEinzeln(liste);
        return;
      }
      erg.forEach(function(r, i) {
        var x = liste[i];
        var st = r && typeof r.status === "number" ? r.status : 500;
        var d = r && r.daten && typeof r.daten === "object" ? r.daten : null;
        if (st >= 200 && st < 300 && d && !d.error) {
          x.ja(d);
          return;
        }
        var f = new Error(d && d.error ? d.error : "Serverfehler (HTTP " + st + ")");
        f.status = st;
        f.faktor = d && d.faktor || null;
        f.daten = d;
        x.nein(f);
      });
    }, function(fehler) {
      if (fehler && (fehler.status === 401 || fehler.faktor || fehler.abgebrochen)) {
        liste.forEach(function(x) {
          x.nein(fehler);
        });
        return;
      }
      if (fehler && (fehler.status === 404 || fehler.status === 400)) {
        datenAus = true;
      }
      datenEinzeln(liste);
    });
  }
  var projekteUrl = cfg.supabaseUrl ? cfg.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/commons-projekte" : "";
  var BUENDEL = [ "uebersicht", "meine_aufgaben", "kassa_uebersicht", "kassa_holen", "kassa_abrechnung_holen", "kassa_raum_stand", "kassa_meine_anteile", "kassa_ordner_liste", "kassa_ordner_holen", "kassa_gesamt", "stempel_uebersicht", "stempel_liste", "stempel_bericht_holen" ];
  var buendelWarte = [], buendelUhr = null, buendelAus = false;
  function projekte(aktion, data, wiederholt) {
    if (wiederholt || buendelAus || BUENDEL.indexOf(aktion) < 0 || !enabled() || !projekteUrl || !token) {
      return projekteEinzeln(aktion, data, wiederholt);
    }
    return new Promise(function(ja, nein) {
      buendelWarte.push({
        aktion: aktion,
        data: data || {},
        ja: ja,
        nein: nein
      });
      if (buendelWarte.length >= 8) {
        buendelLos();
        return;
      }
      if (!buendelUhr) {
        buendelUhr = setTimeout(buendelLos, 25);
      }
    });
  }
  function buendelEinzeln(liste) {
    liste.forEach(function(x) {
      projekteEinzeln(x.aktion, x.data, false).then(x.ja, x.nein);
    });
  }
  function buendelLos() {
    if (buendelUhr) {
      clearTimeout(buendelUhr);
      buendelUhr = null;
    }
    var liste = buendelWarte;
    buendelWarte = [];
    if (!liste.length) {
      return;
    }
    if (liste.length === 1) {
      buendelEinzeln(liste);
      return;
    }
    var ladenB = window.Laden || null;
    if (ladenB) {
      ladenB.start();
    }
    fetch(projekteUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: cfg.publishableKey,
        "x-commons-token": token
      },
      body: JSON.stringify({
        aktion: "buendel",
        aktionen: liste.map(function(x) {
          return Object.assign({}, x.data, {
            aktion: x.aktion
          });
        })
      })
    }).then(function(res) {
      return res.json().catch(function() {
        return null;
      }).then(function(j) {
        if (ladenB) {
          ladenB.ende();
        }
        if (res.status === 401 && token) {
          sitzungVerloren();
        }
        var erg = j && Array.isArray(j.ergebnisse) && j.ergebnisse.length === liste.length ? j.ergebnisse : null;
        if (!res.ok || !erg) {
          if (res.status === 400) {
            buendelAus = true;
          }
          buendelEinzeln(liste);
          return;
        }
        erg.forEach(function(r, i) {
          var x = liste[i];
          var st = r && typeof r.status === "number" ? r.status : 500;
          var d = r && r.daten && typeof r.daten === "object" ? r.daten : null;
          if (st >= 200 && st < 300 && d && !d.error) {
            x.ja(d);
            return;
          }
          var f = new Error(d && d.error ? d.error : "Serverfehler (HTTP " + st + ")");
          f.status = st;
          f.faktor = d && d.faktor || null;
          f.daten = d;
          x.nein(f);
        });
      });
    }, function() {
      if (ladenB) {
        ladenB.ende();
      }
      buendelEinzeln(liste);
    });
  }
  function projekteEinzeln(aktion, data, wiederholt) {
    if (!enabled() || !projekteUrl) {
      return Promise.reject(new Error("Der Server ist noch nicht angeschlossen."));
    }
    if (!token) {
      return Promise.reject(new Error("Nicht angemeldet."));
    }
    var ladenP = window.Laden || null;
    if (ladenP) {
      ladenP.start();
    }
    var antwortQ = fetch(projekteUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: cfg.publishableKey,
        "x-commons-token": token
      },
      body: JSON.stringify(Object.assign({}, data || {}, {
        aktion: aktion
      }))
    }).then(function(res) {
      return res.json().catch(function() {
        return null;
      }).then(function(j) {
        if (!res.ok || !j || j.error) {
          var msg = j && j.error ? j.error : res.status === 404 && !j ? "Die Projekte sind auf dem Server noch nicht eingerichtet." : "Serverfehler (HTTP " + res.status + ")";
          var fehler = new Error(msg);
          fehler.status = res.status;
          fehler.faktor = j && j.faktor || null;
          fehler.daten = j || null;
          if (res.status === 401 && token) {
            sitzungVerloren();
          }
          if (fehler.faktor === "noetig" && token && !wiederholt) {
            return faktorBlatt().then(function() {
              return projekteEinzeln(aktion, data, true);
            }, function(abbruch) {
              if (abbruch && abbruch.abgebrochen) {
                fehler.abgebrochen = true;
                fehler.grund = abbruch.grund || "weg";
              }
              throw fehler;
            });
          }
          if (fehler.faktor === "einrichten") {
            emit("faktor-einrichten", {
              action: aktion
            });
          }
          throw fehler;
        }
        return j;
      });
    }, function() {
      throw new Error("Keine Verbindung zum Server.");
    });
    if (ladenP) {
      antwortQ.then(function() {
        ladenP.ende();
      }, function() {
        ladenP.ende();
      });
    }
    return antwortQ;
  }
  function fremdenTokenUebernehmen(neu) {
    var altesKonto = profile && profile.id;
    var neuesProfil = null;
    try {
      var rp = localStorage.getItem(LS_PROFILE);
      neuesProfil = rp ? JSON.parse(rp) : null;
    } catch (e) {
      neuesProfil = null;
    }
    if (!neuesProfil || altesKonto && neuesProfil.id !== altesKonto) {
      try {
        location.reload();
      } catch (e) {}
      return;
    }
    token = neu;
    profile = neuesProfil;
    zweifaktor = null;
    sitzung = null;
    pkVorrat = {};
    disconnect();
    connect();
    refreshMe().catch(function() {});
  }
  try {
    window.addEventListener("storage", function(ev) {
      if (ev.key === LS_TOKEN && ev.newValue && ev.newValue !== token && token) {
        fremdenTokenUebernehmen(ev.newValue);
      }
    });
  } catch (e) {}
  function sitzungVerloren(abgelehnt) {
    var gespeichert = null;
    try {
      gespeichert = localStorage.getItem(LS_TOKEN);
    } catch (e) {
      gespeichert = null;
    }
    if (gespeichert && gespeichert !== (abgelehnt || token)) {
      fremdenTokenUebernehmen(gespeichert);
      return;
    }
    token = null;
    profile = null;
    zweifaktor = null;
    sitzung = null;
    pkVorrat = {};
    counts = {
      post: 0,
      chat: 0
    };
    persistSession();
    disconnect();
    disablePush().catch(function() {});
    emit("counts", counts);
    emit("auth-lost");
  }
  var faktorOffen = null;
  function faktorBlatt() {
    if (faktorOffen) {
      return faktorOffen;
    }
    if (typeof UI === "undefined" || !UI.openSheet) {
      return Promise.reject(new Error("Bestätigung nicht möglich."));
    }
    faktorOffen = new Promise(function(fertig, abbruch) {
      var art = "start";
      var vorbei = false;
      var waechter = null;
      var konto = profile && profile.id || "";
      var wege = wegeLesen(zweifaktor && zweifaktor.wege);
      var fx = zweifaktor && typeof zweifaktor.fx === "string" && zweifaktor.fx.length >= 8 ? zweifaktor.fx : "";
      var schl = {
        freigabe: null,
        totp: null
      };
      var frage = null;
      var takt = null;
      var uhr = null;
      var lauf = 0;
      var unterwegs = false;
      var pkHier = {
        nutzen: false,
        anlegen: false,
        grund: ""
      };
      var freigabeVerpufft = false;
      var freigabeAbgelehnt = false;
      var wurzelEl = document.getElementById("sheet-root");
      var gemerkt = null;
      var gemerktUi = !!(UI.blattBeiseite && UI.blattZurueck);
      if (gemerktUi) {
        gemerkt = UI.blattBeiseite();
      } else if (wurzelEl && wurzelEl.firstChild) {
        gemerkt = document.createDocumentFragment();
        while (wurzelEl.firstChild) {
          gemerkt.appendChild(wurzelEl.firstChild);
        }
      }
      function istHaupt() {
        return !!(schl.freigabe && wege && wege.freigabe && (!fx || schl.freigabe.x.slice(0, fx.length) === fx));
      }
      function hauptOhne() {
        return !!wege && wege.freigabe === true && !!(sitzung && sitzung.haupt === true) && !istHaupt();
      }
      function fremdFrei() {
        return !istHaupt() && !hauptOhne() && !!(wege && wege.freigabe);
      }
      function mitCode() {
        if (!wege) {
          return true;
        }
        return !!wege.code && !(sitzung && sitzung.haupt === true && (wege.freigabe || wege.passkey === true));
      }
      function passkeyDa() {
        return !!(wege && wege.passkey === true && pkHier.nutzen);
      }
      function reserveDa() {
        return !wege || wege.reserve !== false;
      }
      function anhalten() {
        if (takt) {
          clearTimeout(takt);
          takt = null;
        }
        if (uhr) {
          clearInterval(uhr);
          uhr = null;
        }
      }
      function planen(ms) {
        if (!takt && !vorbei && art === "frei" && frage) {
          takt = setTimeout(abfragen, ms);
        }
      }
      function ende(gut2, ohneZurueck) {
        if (vorbei) {
          return;
        }
        vorbei = true;
        anhalten();
        if (waechter) {
          waechter.disconnect();
        }
        faktorOffen = null;
        if (document.getElementById("fb-karte")) {
          UI.closeSheet();
        }
        if (gemerkt && !ohneZurueck) {
          if (gemerktUi) {
            UI.blattZurueck(gemerkt);
          } else if (wurzelEl && !wurzelEl.firstChild) {
            wurzelEl.appendChild(gemerkt);
          }
        }
        gemerkt = null;
        if (frage && frage.vorgang && token) {
          call("faktor_freigabe", {
            vorgang: frage.vorgang,
            abbrechen: true
          }, true).catch(function() {});
        }
        if (gut2) {
          fertig();
          return;
        }
        if (!ohneZurueck && UI.toast) {
          UI.toast("Abgebrochen. Die Aktion wurde nicht ausgeführt.");
        }
        var abbruchFehler = new Error("Abgebrochen.");
        abbruchFehler.abgebrochen = true;
        abbruchFehler.grund = ohneZurueck ? "abgemeldet" : art === "nichts" ? "keinweg" : freigabeAbgelehnt ? "abgelehnt" : freigabeVerpufft ? "abgelaufen" : "weg";
        abbruch(abbruchFehler);
      }
      function gut() {
        if (zweifaktor) {
          zweifaktor.stufe = 2;
          zweifaktor.frisch = true;
        }
        ende(true);
      }
      function meldung(text) {
        var m = document.getElementById("fb-msg");
        if (m) {
          m.textContent = text || "";
        }
      }
      function wahlKnopf(ziel, text) {
        return '<button type="button" class="mini-btn" data-fb-art="' + ziel + '">' + text + "</button>";
      }
      function zeichnen() {
        anhalten();
        lauf++;
        if (vorbei) {
          return;
        }
        if (art === "frei" && !frage) {
          art = "start";
        }
        if (art === "start" && !istHaupt() && !passkeyDa()) {
          var ersatz = reserveDa() ? "reserve" : "nichts";
          if (hauptOhne()) {
            art = ersatz;
          } else if (!fremdFrei()) {
            art = mitCode() ? "code" : ersatz;
          }
        }
        var html = '<div id="fb-karte"><div class="sheet-title">Kurz bestätigen</div>';
        var unten = [];
        if (art === "start" && istHaupt()) {
          html += '<p class="sub" style="margin-bottom:10px">Das ist eine geschützte Aktion. Dieses Gerät ist dein Hauptgerät und bestätigt sie selbst.</p><p class="sub err-text" id="fb-msg" role="status" style="margin-top:8px"></p><div class="btn-row"><button type="button" class="btn" id="fb-haupt">Mit diesem Hauptgerät bestätigen</button><button type="button" class="btn-ghost" id="fb-weg">Abbrechen</button></div>';
          if (passkeyDa()) {
            unten.push('<button type="button" class="mini-btn" id="fb-passkey">Mit Passkey bestätigen</button>');
          }
          if (reserveDa()) {
            unten.push(wahlKnopf("reserve", "Reservecode benutzen"));
          }
        } else if (art === "start" && passkeyDa()) {
          html += '<p class="sub" style="margin-bottom:10px">Das ist eine geschützte Aktion. Bestätige sie mit deinem Passkey (Face ID, Fingerabdruck oder Geräte-PIN).</p>' + (hauptOhne() ? '<p class="sub" style="margin-bottom:10px">Auf diesem Gerät fehlen die Schlüssel der Freigabe (Browserdaten gelöscht?). Richte sie danach im Profil mit „Neu einrichten“ wieder ein.</p>' : "") + '<p class="sub err-text" id="fb-msg" role="status" style="margin-top:8px"></p><div class="btn-row"><button type="button" class="btn" id="fb-passkey">Mit Passkey bestätigen</button><button type="button" class="btn-ghost" id="fb-weg">Abbrechen</button></div>';
          if (fremdFrei()) {
            unten.push(wahlKnopf("anfragen", "Freigabe anfragen"));
          }
          if (mitCode()) {
            unten.push(wahlKnopf("code", "Code vom Hauptgerät"));
          }
          if (reserveDa()) {
            unten.push(wahlKnopf("reserve", "Reservecode benutzen"));
          }
        } else if (art === "start") {
          html += '<p class="sub" style="margin-bottom:10px">Das ist eine geschützte Aktion. Bestätige sie auf deinem Hauptgerät.</p><p class="sub err-text" id="fb-msg" role="status" style="margin-top:8px"></p><div class="btn-row"><button type="button" class="btn" id="fb-frei">Freigabe anfragen</button><button type="button" class="btn-ghost" id="fb-weg">Abbrechen</button></div>';
          if (mitCode()) {
            unten.push(wahlKnopf("code", "Code vom Hauptgerät"));
          }
          if (reserveDa()) {
            unten.push(wahlKnopf("reserve", "Reservecode benutzen"));
          }
        } else if (art === "frei") {
          html += '<p class="sub" style="margin-bottom:6px">Öffne COMMONS auf deinem Hauptgerät und gib dort diese Zahl ein.</p><div class="zf-zahl" id="fb-zahl" aria-live="polite">' + String(Number(frage.zahl)) + '</div><p class="sub zf-warte" id="fb-stand" role="status">Warte auf Freigabe …</p><p class="sub">Kommt nichts an? Eine Freigabe erreicht nur ein Hauptgerät, das gerade in COMMONS angemeldet ist. Hast du dich dort abgemeldet, nimm deinen Passkey oder einen Reservecode.</p><p class="sub err-text" id="fb-msg" style="margin-top:8px"></p><div class="btn-row"><button type="button" class="btn-ghost" id="fb-weg">Abbrechen</button></div>';
          if (passkeyDa()) {
            unten.push(wahlKnopf("start", "Mit Passkey bestätigen"));
          }
          if (mitCode()) {
            unten.push(wahlKnopf("code", "Code vom Hauptgerät"));
          }
          if (reserveDa()) {
            unten.push(wahlKnopf("reserve", "Reservecode benutzen"));
          }
        } else if (art === "nichts") {
          html += '<p class="sub" style="margin-bottom:10px">Auf diesem Gerät lässt sich das gerade nicht bestätigen. ' + (wege && wege.passkey && pkHier.grund === "huelle" ? "Dein Passkey geht in dieser App nicht, nur in der Web-App (Safari, Chrome)." : wege && wege.passkey ? "Dieser Browser kann deinen Passkey nicht fragen." : "Nimm dein Hauptgerät.") + '</p><ol class="sub" style="margin:0 0 10px;padding-left:20px">' + (wege && wege.passkey ? "<li>Öffne COMMONS vom Home-Bildschirm oder im Browser (Safari, Chrome) und mach es dort; dein Passkey (Face ID) geht da.</li>" : "<li>Mach es an einem Gerät, an dem einer deiner Wege geht.</li>") + '<li>Damit es künftig auch hier geht: richte dort im Profil unter Zwei-Faktor einen zweiten Weg ein (Freigabe vom Hauptgerät oder Reservecodes).</li></ol><p class="sub err-text" id="fb-msg" role="status" style="margin-top:8px"></p><div class="btn-row"><button type="button" class="btn-ghost" id="fb-weg">Abbrechen</button></div>';
        } else {
          var mitReserve = art === "reserve";
          html += '<p class="sub" style="margin-bottom:10px">' + (mitReserve ? hauptOhne() ? "Auf diesem Gerät fehlen die Schlüssel (Browserdaten gelöscht?). Es ist dein Hauptgerät, also kann hier niemand anders freigeben. Gib einen deiner Reservecodes ein; er gilt danach nicht mehr. Richte die Wege danach im Profil mit „Neu einrichten“ wieder ein." : "Gib einen deiner Reservecodes ein. Er gilt danach nicht mehr." : wege ? "Gib den 6-stelligen Code ein, den COMMONS auf deinem Hauptgerät zeigt (Profil, Zwei-Faktor, Code anzeigen)." : "Das ist eine geschützte Aktion. Gib den 6-stelligen Code deines zweiten Faktors ein.") + "</p>" + (mitReserve ? '<input type="password" id="fb-code" autocomplete="one-time-code" autocapitalize="none" autocorrect="off" spellcheck="false" data-auge-wort="code" placeholder="XXXXX-XXXXX">' : '<input type="text" id="fb-code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456">') + '<p class="sub err-text" id="fb-msg" style="margin-top:8px"></p><div class="btn-row"><button type="button" class="btn" id="fb-ok">Bestätigen</button><button type="button" class="btn-ghost" id="fb-weg">Abbrechen</button></div>';
          if (mitReserve) {
            if (mitCode()) {
              unten.push(wahlKnopf("code", wege ? "Doch den Code vom Hauptgerät" : "Doch den Code"));
            }
          } else if (reserveDa()) {
            unten.push(wahlKnopf("reserve", "Reservecode benutzen"));
          }
          if (istHaupt()) {
            unten.push(wahlKnopf("start", "Mit diesem Hauptgerät"));
          }
          if (passkeyDa() && !istHaupt()) {
            unten.push(wahlKnopf("start", "Mit Passkey bestätigen"));
          }
          if (fremdFrei()) {
            unten.push(wahlKnopf("anfragen", "Freigabe anfragen"));
          }
        }
        html += (unten.length ? '<div class="btn-row">' + unten.join("") + "</div>" : "") + "</div>";
        UI.openSheet(html, {
          schutz: true
        });
        var wegKnopf = document.getElementById("fb-weg");
        if (!wegKnopf) {
          ende(false);
          return;
        }
        wegKnopf.addEventListener("click", function() {
          ende(false);
        });
        Array.prototype.forEach.call(document.querySelectorAll("#fb-karte [data-fb-art]"), function(b) {
          b.addEventListener("click", function() {
            var ziel = b.getAttribute("data-fb-art");
            if (ziel === "anfragen") {
              freigabeAnfragen();
              return;
            }
            art = ziel;
            zeichnen();
          });
        });
        var fokus = null;
        var hk = document.getElementById("fb-haupt");
        if (hk) {
          hk.addEventListener("click", hauptBestaetigen);
          fokus = hk;
        }
        var fr = document.getElementById("fb-frei");
        if (fr) {
          fr.addEventListener("click", freigabeAnfragen);
          fokus = fr;
        }
        var pkk = document.getElementById("fb-passkey");
        if (pkk) {
          pkk.addEventListener("click", passkeyBestaetigen);
          if (!fokus) {
            fokus = pkk;
          }
        }
        var feld = document.getElementById("fb-code");
        var ok = document.getElementById("fb-ok");
        if (feld && ok) {
          ok.addEventListener("click", senden);
          feld.addEventListener("keydown", function(ev) {
            if (ev.key === "Enter") {
              senden();
            }
          });
          fokus = feld;
        }
        if (fokus) {
          setTimeout(function() {
            try {
              fokus.focus();
            } catch (e) {}
          }, 50);
        }
        if (art === "frei") {
          uhr = setInterval(restZeigen, 1e3);
          restZeigen();
          takt = setTimeout(abfragen, 2500);
        }
        if (!waechter && typeof MutationObserver !== "undefined") {
          var karte = document.getElementById("fb-karte");
          var wurzel = karte && karte.closest(".sheet-backdrop") ? karte.closest(".sheet-backdrop").parentNode : null;
          if (wurzel) {
            waechter = new MutationObserver(function() {
              if (!document.getElementById("fb-karte")) {
                ende(false);
              }
            });
            waechter.observe(wurzel, {
              childList: true,
              subtree: true
            });
          }
        }
      }
      function hauptBestaetigen() {
        var knopf = document.getElementById("fb-haupt");
        if (knopf) {
          knopf.disabled = true;
        }
        meldung("Bestätige …");
        sitzungsKennung().then(function(sid) {
          if (!sid) {
            throw new Error("Dieses Gerät kennt seine Sitzung gerade nicht. Bitte lade die Seite neu oder nimm einen Reservecode.");
          }
          return call("faktor_frage", {}, true).then(function(f) {
            var zeit = Number(f && f.zeit);
            var fr = f && typeof f.frage === "string" ? f.frage : "";
            if (!Number.isSafeInteger(zeit) || zeit <= 0 || !/^[A-Za-z0-9_-]{16,256}$/.test(fr)) {
              throw new Error("Die Frage des Servers ist unbrauchbar. Bitte noch einmal.");
            }
            return signieren(konto, "commons-faktor-v2|" + sid + "|" + zeit + "|" + fr).then(function(sig) {
              return call("faktor_bestaetigen", {
                signatur: sig,
                zeit: zeit,
                frage: fr
              }, true);
            });
          });
        }).then(function() {
          gut();
        }).catch(function(e) {
          if (vorbei) {
            return;
          }
          if (!token) {
            ende(false, true);
            return;
          }
          var text = e && e.message ? e.message : "Das ging nicht.";
          if (e && e.status === 400) {
            var gefragt = Date.now();
            call("zweifaktor_stand", {}, true).then(function(s) {
              if (s && s.wege && typeof s.wege === "object") {
                wege = wegeLesen(s.wege);
                if (zweifaktor) {
                  zweifaktor.wege = wege;
                }
              }
              if (s && typeof s.fx === "string" && s.fx.length >= 8) {
                fx = s.fx;
              }
              if (s && typeof s.haupt === "boolean") {
                sitzung = Object.assign({}, sitzung || {}, {
                  haupt: s.haupt
                });
              }
              return wegeAufraeumen(s, gefragt, konto);
            }).then(function(k) {
              if (vorbei) {
                return;
              }
              schl = k || schl;
              art = "start";
              zeichnen();
              meldung(text);
            }, function() {
              var k3 = document.getElementById("fb-haupt");
              if (k3) {
                k3.disabled = false;
              }
              meldung(text);
            });
            return;
          }
          var k2 = document.getElementById("fb-haupt");
          if (k2) {
            k2.disabled = false;
          }
          meldung(text);
        });
      }
      function passkeyBestaetigen() {
        var knopf = document.getElementById("fb-passkey");
        if (knopf) {
          knopf.disabled = true;
        }
        var benutzt = passkeyAusVorrat("bestaetigung");
        meldung("Warte auf deinen Passkey …");
        var p = benutzt ? passkeyHolen(benutzt) : passkeyFrage("bestaetigung").then(function(neu) {
          benutzt = neu;
          return passkeyHolen(neu);
        });
        p.then(function(r) {
          if (vorbei) {
            return null;
          }
          meldung("Prüfe …");
          return call("faktor_bestaetigen", {
            passkey: r.passkey,
            zeit: r.zeit
          }, true).then(function() {
            gut();
          });
        }).catch(function(e) {
          if (vorbei) {
            return;
          }
          if (!token) {
            ende(false, true);
            return;
          }
          if (e && e.passkeyFehler) {
            passkeyZurueckLegen(benutzt);
          } else if (e && e.status >= 400 && e.status < 500 && e.status !== 429) {
            passkeyVorbereiten("bestaetigung");
          }
          var k2 = document.getElementById("fb-passkey");
          if (k2) {
            k2.disabled = false;
          }
          meldung((e && e.message ? e.message : "Das ging nicht.") + (e && e.nochmal ? " Tippe noch einmal oder nimm einen anderen Weg." : ""));
        });
      }
      function aufCodeWechseln(text) {
        if (frage && frage.vorgang && token) {
          call("faktor_freigabe", {
            vorgang: frage.vorgang,
            abbrechen: true
          }, true).catch(function() {});
        }
        frage = null;
        art = mitCode() ? "code" : "reserve";
        zeichnen();
        meldung(text);
      }
      function freigabeAnfragen() {
        if (frage && frage.bis > Date.now() + 5e3) {
          art = "frei";
          zeichnen();
          return;
        }
        var knopf = document.getElementById("fb-frei");
        if (knopf) {
          knopf.disabled = true;
        }
        meldung("Frage dein Hauptgerät an …");
        call("faktor_freigabe", {}, true).then(function(j) {
          var z = Number(j && j.zahl);
          if (!j || typeof j.vorgang !== "string" || !j.vorgang || !(z >= 10 && z <= 99)) {
            throw new Error("Die Anfrage ging gerade nicht. Bitte noch einmal.");
          }
          if (vorbei) {
            if (token) {
              call("faktor_freigabe", {
                vorgang: j.vorgang,
                abbrechen: true
              }, true).catch(function() {});
            }
            return;
          }
          frage = {
            vorgang: j.vorgang,
            zahl: z,
            bis: Date.now() + 18e4
          };
          art = "frei";
          zeichnen();
        }).catch(function(e) {
          if (vorbei) {
            return;
          }
          if (!token) {
            ende(false, true);
            return;
          }
          if (e && e.status === 429) {
            aufCodeWechseln(e.message);
            return;
          }
          var k2 = document.getElementById("fb-frei");
          if (k2) {
            k2.disabled = false;
          }
          meldung(e && e.message ? e.message : "Das ging nicht.");
        });
      }
      function restZeigen() {
        var el = document.getElementById("fb-stand");
        if (!el || !frage) {
          return;
        }
        var s = Math.max(0, Math.ceil((frage.bis - Date.now()) / 1e3));
        el.textContent = "Warte auf Freigabe … noch " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      }
      function abfragen() {
        takt = null;
        if (vorbei || art !== "frei" || !frage) {
          return;
        }
        if (Date.now() > frage.bis) {
          frage = null;
          freigabeVerpufft = true;
          freigabeAbgelehnt = false;
          art = "start";
          zeichnen();
          meldung("Die Anfrage ist abgelaufen. Eine Freigabe erreicht nur ein Hauptgerät, das gerade in COMMONS angemeldet ist. Hast du dich dort abgemeldet, nimm deinen Passkey oder einen Reservecode.");
          return;
        }
        if (document.hidden) {
          takt = setTimeout(abfragen, 1e3);
          return;
        }
        if (unterwegs) {
          takt = setTimeout(abfragen, 250);
          return;
        }
        var v = frage.vorgang, meine = lauf;
        unterwegs = true;
        call("faktor_freigabe", {
          vorgang: v
        }, true).then(function(j) {
          unterwegs = false;
          if (vorbei) {
            return;
          }
          if (j && j.ok) {
            frage = null;
            gut();
            return;
          }
          if (meine !== lauf || !frage || frage.vorgang !== v) {
            return;
          }
          meldung("");
          planen(2500);
        }).catch(function(e) {
          unterwegs = false;
          if (vorbei || meine !== lauf || !frage || frage.vorgang !== v) {
            return;
          }
          if (!token) {
            ende(false, true);
            return;
          }
          if (!e || !e.status || e.status >= 500) {
            meldung("Gerade keine Antwort, es geht gleich weiter …");
            planen(5e3);
            return;
          }
          if (e.status === 429) {
            aufCodeWechseln(e.message);
            return;
          }
          frage = null;
          var abgelaufen = /abgelaufen/i.test(String(e.message || ""));
          var abgelehnt = !abgelaufen && /abgelehnt/i.test(String(e.message || ""));
          freigabeVerpufft = abgelaufen;
          freigabeAbgelehnt = abgelehnt;
          art = "start";
          zeichnen();
          meldung(abgelaufen ? String(e.message) + " Eine Freigabe erreicht nur ein Hauptgerät, das gerade in COMMONS angemeldet ist. Hast du dich dort abgemeldet, nimm deinen Passkey oder einen Reservecode." : abgelehnt ? "Auf deinem Hauptgerät wurde die Anfrage abgelehnt; es wurde nichts ausgeführt. War das ein Versehen, frag noch einmal an oder nimm deinen Passkey oder einen Reservecode. Warst du es nicht, tu nichts." : e.message);
        });
      }
      function senden() {
        var feld = document.getElementById("fb-code");
        var wert = feld ? String(feld.value || "").trim() : "";
        var mitReserve = art === "reserve";
        if (!wert) {
          meldung(mitReserve ? "Bitte einen Reservecode eingeben." : "Bitte den Code eingeben.");
          return;
        }
        meldung("Prüfe …");
        var d = mitReserve ? {
          reserve: wert
        } : {
          code: wert.replace(/\s+/g, "")
        };
        call("faktor_bestaetigen", d, true).then(function() {
          gut();
        }).catch(function(e) {
          if (!token) {
            ende(false, true);
            return;
          }
          meldung(e && e.message ? e.message : "Das ging nicht.");
          var f2 = document.getElementById("fb-code");
          if (f2) {
            f2.value = "";
            f2.focus();
          }
        });
      }
      Promise.all([ hauptSchluessel(konto).then(function(k) {
        schl = k || schl;
      }, function() {}), passkeyMoeglich().then(function(p) {
        pkHier = p || pkHier;
      }) ]).then(function() {
        if (passkeyDa()) {
          passkeyVorbereiten("bestaetigung");
        }
        zeichnen();
      });
    });
    return faktorOffen;
  }
  function tuerRuf(funktion, data) {
    if (!enabled()) {
      return Promise.reject(new Error("Der Server ist noch nicht angeschlossen."));
    }
    if (!/^[a-z0-9-]{3,60}$/.test(String(funktion || ""))) {
      return Promise.reject(new Error("Unbekannte Tür."));
    }
    var url = cfg.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/" + funktion;
    var headers = {
      "Content-Type": "application/json",
      apikey: cfg.publishableKey
    };
    if (token) {
      headers["x-commons-token"] = token;
    }
    return fetch(url, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(data || {})
    }).then(function(res) {
      return res.json().catch(function() {
        return null;
      }).then(function(j) {
        if (!res.ok || !j || j.error) {
          throw new Error(j && j.error ? j.error : "Serverfehler (HTTP " + res.status + ")");
        }
        return j;
      });
    });
  }
  function anmeldungUebernehmen(j) {
    token = j.token;
    profile = j.profile;
    zweifaktor = j.zweifaktor || null;
    zweifaktorZeit = Date.now();
    if (zweifaktor && !zweifaktor.wege && j.wege && typeof j.wege === "object") {
      zweifaktor.wege = j.wege;
    }
    sitzung = j.sitzung || null;
    persistSession();
    connect();
    if (zweifaktor) {
      emit("zweifaktor", zweifaktor);
    }
    if (Array.isArray(j.gleiches_geraet) && j.gleiches_geraet.length) {
      emit("gleiches-geraet", j.gleiches_geraet.slice(0, 3).map(function(n) {
        return String(n).slice(0, 60);
      }));
    }
    return j;
  }
  function register(name, handle) {
    return call("register", {
      name: name,
      handle: handle,
      geraet: geraetKennung()
    }).then(function(j) {
      return anmeldungUebernehmen(j);
    });
  }
  function login(code) {
    return call("login", {
      code: code,
      geraet: geraetKennung()
    }).then(function(j) {
      if (j && j.zweiter_schritt) {
        var w = wegeLesen(j.wege);
        var pf = null;
        if (w && w.passkey && j.passkey_frage) {
          try {
            pf = passkeyFrageLesen(j.passkey_frage, "anmeldung");
          } catch (e) {
            pf = null;
          }
        }
        return {
          zweiter_schritt: true,
          vorgang: j.vorgang,
          konto: kontoGueltig(j.konto) ? j.konto : null,
          wege: w,
          fx: typeof j.fx === "string" ? j.fx : null,
          code_seit: typeof j.code_seit === "string" ? j.code_seit : null,
          passkey_frage: pf
        };
      }
      return anmeldungUebernehmen(j);
    });
  }
  function login2fa(vorgang, eingabe) {
    var d = {
      vorgang: vorgang,
      geraet: geraetKennung()
    };
    if (eingabe && eingabe.passkey) {
      d.passkey = eingabe.passkey;
      d.zeit = eingabe.zeit;
    } else if (eingabe && eingabe.signatur) {
      d.signatur = eingabe.signatur;
    } else if (eingabe && eingabe.reserve) {
      d.reserve = eingabe.reserve;
    } else {
      d.code = eingabe && eingabe.code || "";
    }
    return call("login_2fa", d).then(anmeldungUebernehmen);
  }
  function loginFreigabe(vorgang) {
    return call("login_freigabe", {
      vorgang: vorgang,
      geraet: geraetKennung()
    }).then(function(j) {
      if (j && j.token && j.profile) {
        anmeldungUebernehmen(j);
        return {
          fertig: true
        };
      }
      var z = Number(j && j.zahl);
      return {
        wartet: true,
        zahl: z >= 10 && z <= 99 ? z : null
      };
    });
  }
  function loginFreigabeAbbrechen(vorgang) {
    if (!vorgang) {
      return Promise.resolve();
    }
    return call("login_freigabe", {
      vorgang: vorgang,
      abbrechen: true
    }, true).then(function() {}, function() {});
  }
  function logout() {
    var cleanup = disablePush().catch(function() {});
    var p = token ? call("logout").catch(function() {}) : Promise.resolve();
    return Promise.all([ cleanup, p ]).then(function() {
      token = null;
      profile = null;
      zweifaktor = null;
      sitzung = null;
      pkVorrat = {};
      counts = {
        post: 0,
        chat: 0
      };
      try {
        localStorage.removeItem("commons.ansicht.v1");
      } catch (e) {}
      persistSession();
      disconnect();
      emit("counts", counts);
      return bilderLeeren();
    });
  }
  var pushErneuert = false;
  function refreshMe() {
    var gefragt = Date.now();
    return call("me").then(function(j) {
      if (!pushErneuert) {
        pushErneuert = true;
        pushErneuern();
      }
      profile = j.profile;
      counts = j.counts || counts;
      persistSession();
      emit("counts", counts);
      if (j.zweifaktor) {
        zweifaktor = j.zweifaktor;
        zweifaktorZeit = gefragt;
        emit("zweifaktor", zweifaktor);
        if (zweifaktor.wege) {
          wegeAufraeumen(zweifaktor, gefragt).catch(function() {});
        }
      }
      if (j.sitzung) {
        sitzung = Object.assign({}, sitzung && sitzung.id && !j.sitzung.id ? {
          id: sitzung.id
        } : {}, j.sitzung);
      }
      emit("me", j);
      return j;
    });
  }
  var supaLaedt = null;
  var SUPA_INTEGRITAET = "sha384-pgGLqAz0caKzQKp0oCz8LmB2/YkkMdUgY+x19I/Yflgx/9AqLaBzy/umcXuRXvni";
  function supaHolen() {
    if (typeof supabase !== "undefined") {
      return Promise.resolve(true);
    }
    if (supaLaedt) {
      return supaLaedt;
    }
    supaLaedt = new Promise(function(fertig) {
      var s = document.createElement("script");
      s.src = "lib/supabase.js";
      s.integrity = SUPA_INTEGRITAET;
      s.async = true;
      s.onload = function() {
        fertig(typeof supabase !== "undefined");
      };
      s.onerror = function() {
        fertig(false);
      };
      document.head.appendChild(s);
    }).then(function(da) {
      if (!da) {
        supaLaedt = null;
      }
      return da;
    });
    return supaLaedt;
  }
  function connect() {
    if (!enabled() || !loggedIn()) {
      return;
    }
    if (typeof supabase === "undefined") {
      supaHolen().then(function(da) {
        if (da) {
          connect();
        }
      });
      return;
    }
    if (!supa) {
      supa = supabase.createClient(cfg.supabaseUrl, cfg.publishableKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      });
    }
    if (myChannel) {
      return;
    }
    myChannel = supa.channel("u-" + profile.id, {
      config: {
        broadcast: {
          self: false
        }
      }
    });
    myChannel.on("broadcast", {
      event: "poke"
    }, function(msg) {
      var p = msg && msg.payload || {};
      if (typeof p.t === "string" && KANAL_EREIGNISSE.indexOf(p.t) >= 0) {
        emit(p.t, p);
      }
      meNachfragen();
    });
    myChannel.subscribe();
  }
  var KANAL_EREIGNISSE = [ "mail", "chat", "call", "call-cancel", "call-declined", "call-ended", "termine", "clients", "verified", "programme", "projekte", "freigabe", "admin_hilfe", "stempel" ];
  try {
    if (navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === "function") {
      navigator.serviceWorker.addEventListener("message", function(ev) {
        var d = ev && ev.data;
        if (d && d.t === "freigabe" && loggedIn()) {
          emit("freigabe", {
            t: "freigabe"
          });
        }
      });
    }
  } catch (e) {}
  var meZuletzt = 0;
  var meWartet = null;
  function meNachfragen() {
    if (meWartet) {
      return;
    }
    var warten = Math.max(0, meZuletzt + 2e3 - Date.now());
    meWartet = setTimeout(function() {
      meWartet = null;
      meZuletzt = Date.now();
      if (loggedIn()) {
        refreshMe().catch(function() {});
      }
    }, warten);
  }
  function disconnect() {
    if (myChannel && supa) {
      supa.removeChannel(myChannel);
    }
    myChannel = null;
  }
  function poke(userId, payload) {
    if (!enabled()) {
      return Promise.resolve();
    }
    var t = payload && payload.t;
    if (t !== "mail" && t !== "chat" || !/^[0-9a-f-]{36}$/i.test(String(userId || ""))) {
      return Promise.resolve();
    }
    payload = {
      t: t
    };
    return fetch(cfg.supabaseUrl.replace(/\/+$/, "") + "/realtime/v1/api/broadcast", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: cfg.publishableKey,
        Authorization: "Bearer " + cfg.publishableKey
      },
      body: JSON.stringify({
        messages: [ {
          topic: "u-" + userId,
          event: "poke",
          payload: payload || {}
        } ]
      })
    }).catch(function() {});
  }
  function kanalBauen(chanKey, onEvent) {
    var ch = supa.channel("call-" + chanKey, {
      config: {
        broadcast: {
          self: false
        }
      }
    });
    var bereit = false;
    var wartend = [];
    var zu = false;
    ch.on("broadcast", {
      event: "sig"
    }, function(msg) {
      onEvent(msg && msg.payload || {});
    });
    ch.subscribe(function(stand) {
      if (zu || stand !== "SUBSCRIBED") {
        return;
      }
      bereit = true;
      var i;
      for (i = 0; i < wartend.length; i++) {
        ch.send({
          type: "broadcast",
          event: "sig",
          payload: wartend[i]
        });
      }
      wartend = [];
    });
    return {
      send: function(payload) {
        if (!bereit) {
          wartend.push(payload);
          return Promise.resolve();
        }
        return ch.send({
          type: "broadcast",
          event: "sig",
          payload: payload
        });
      },
      close: function() {
        zu = true;
        wartend = [];
        if (supa) {
          supa.removeChannel(ch);
        }
      }
    };
  }
  function callChannel(chanKey, onEvent) {
    if (!supa) {
      connect();
    }
    if (supa) {
      return kanalBauen(chanKey, onEvent);
    }
    var echt = null;
    var wartend = [];
    var zu = false;
    supaHolen().then(function(da) {
      if (zu || !da) {
        return;
      }
      connect();
      if (!supa) {
        return;
      }
      echt = kanalBauen(chanKey, onEvent);
      var i;
      for (i = 0; i < wartend.length; i++) {
        echt.send(wartend[i]);
      }
      wartend = [];
    });
    return {
      send: function(payload) {
        if (echt) {
          return echt.send(payload);
        }
        wartend.push(payload);
        return Promise.resolve();
      },
      close: function() {
        zu = true;
        wartend = [];
        if (echt) {
          echt.close();
        }
      }
    };
  }
  function urlBase64ToUint8Array(base64String) {
    var padding = "=".repeat((4 - base64String.length % 4) % 4);
    var base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    var raw = atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) {
      out[i] = raw.charCodeAt(i);
    }
    return out;
  }
  function pushSupported() {
    if (huelle.da) {
      return false;
    }
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }
  function pushStatus() {
    if (!pushSupported()) {
      return Promise.resolve("unsupported");
    }
    return navigator.serviceWorker.ready.then(function(reg) {
      return reg.pushManager.getSubscription().then(function(sub) {
        if (sub) {
          return "on";
        }
        return Notification.permission === "denied" ? "denied" : "off";
      });
    }).catch(function() {
      return "off";
    });
  }
  function enablePush() {
    if (!pushSupported()) {
      return Promise.reject(new Error("Dieses Gerät unterstützt keine Push-Benachrichtigungen."));
    }
    return Notification.requestPermission().then(function(perm) {
      if (perm !== "granted") {
        throw new Error("Benachrichtigungen wurden nicht erlaubt.");
      }
      return call("vapid");
    }).then(function(j) {
      return navigator.serviceWorker.ready.then(function(reg) {
        return reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(j.publicKey)
        });
      });
    }).then(function(sub) {
      return call("push_subscribe", {
        subscription: sub.toJSON()
      });
    });
  }
  function pushErneuern() {
    if (!token || !pushSupported() || Notification.permission !== "granted") {
      return Promise.resolve();
    }
    return navigator.serviceWorker.ready.then(function(reg) {
      return reg.pushManager.getSubscription();
    }).then(function(sub) {
      if (!sub) {
        return null;
      }
      return call("push_subscribe", {
        subscription: sub.toJSON()
      });
    }).catch(function() {});
  }
  function disablePush() {
    if (!pushSupported()) {
      return Promise.resolve();
    }
    var holen = navigator.serviceWorker.getRegistration ? navigator.serviceWorker.getRegistration() : Promise.resolve(null);
    return holen.then(function(reg) {
      return reg && reg.pushManager ? reg.pushManager.getSubscription() : null;
    }).then(function(sub) {
      if (!sub) {
        return null;
      }
      var endpoint = sub.endpoint;
      return sub.unsubscribe().then(function() {
        return call("push_unsubscribe", {
          endpoint: endpoint
        }).catch(function() {});
      });
    });
  }
  return {
    enabled: enabled,
    loggedIn: loggedIn,
    ladeMarke: ladeMarke,
    ladezeit: function() {
      return messung.map(function(x) {
        return Object.assign({}, x);
      });
    },
    get profile() {
      return profile;
    },
    get counts() {
      return counts;
    },
    get zweifaktor() {
      return zweifaktor;
    },
    get zweifaktorZeit() {
      return zweifaktorZeit;
    },
    get sitzung() {
      return sitzung;
    },
    set sitzung(s) {
      sitzung = s || null;
    },
    get mailDomain() {
      return cfg.mailDomain || "commons.post";
    },
    call: function(action, data) {
      return action === "programm_daten" ? programmDaten(data) : call(action, data);
    },
    rufOhneBlatt: function(action, data) {
      return call(action, data, true);
    },
    rufLeise: function(action, data) {
      return call(action, data, true, true);
    },
    projekte: projekte,
    tuerRuf: tuerRuf,
    faktorBestaetigen: faktorBlatt,
    register: register,
    login: login,
    login2fa: login2fa,
    loginFreigabe: loginFreigabe,
    loginFreigabeAbbrechen: loginFreigabeAbbrechen,
    schluesselMoeglich: schluesselMoeglich,
    speicherBitten: speicherBitten,
    hauptSchluessel: hauptSchluessel,
    freigabeSchluesselNeu: freigabeSchluesselNeu,
    freigabeBehalten: freigabeBehalten,
    freigabeVerwerfen: freigabeVerwerfen,
    freigabeLoeschen: freigabeLoeschen,
    totpEinlesen: totpEinlesen,
    totpBehalten: totpBehalten,
    totpVerwerfen: totpVerwerfen,
    totpLoeschen: totpLoeschen,
    totpCode: totpCode,
    totpCodeSelbst: totpCodeSelbst,
    totpSchrittFrei: totpSchrittFrei,
    signieren: signieren,
    wegeAufraeumen: wegeAufraeumen,
    wegeLesen: wegeLesen,
    passkeyMoeglich: passkeyMoeglich,
    passkeyFrage: passkeyFrage,
    passkeyFrageLesen: passkeyFrageLesen,
    passkeyFrisch: passkeyFrisch,
    passkeyVorbereiten: passkeyVorbereiten,
    passkeyAusVorrat: passkeyAusVorrat,
    passkeyZurueckLegen: passkeyZurueckLegen,
    passkeyErzeugen: passkeyErzeugen,
    passkeyHolen: passkeyHolen,
    passkeyAnmeldungFrist: PK_ANMELDUNG_MS,
    zeitPasst: zeitPasst,
    sitzungsKennung: sitzungsKennung,
    logout: logout,
    refreshMe: refreshMe,
    connect: connect,
    poke: poke,
    callChannel: callChannel,
    on: on,
    emit: emit,
    huelle: huelle,
    pushSupported: pushSupported,
    pushStatus: pushStatus,
    enablePush: enablePush,
    disablePush: disablePush,
    bildMerken: bildMerken,
    bildLokal: bildLokal
  };
}();
