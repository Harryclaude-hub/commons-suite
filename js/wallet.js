"use strict";

var Wallet = function() {
  var SPEICHER = "commons.wallet.v1";
  var NETZ_KEY = "commons.wallet.netz.v1";
  var ECHT_KEY = "commons.wallet.echtgeld.v1";
  var LIB = "lib/wallet-krypto.js";
  var ITERATIONEN = 6e5;
  var GEDULD = 15e3;
  function esc(s) {
    return UI.esc(s);
  }
  var PFAD_BTC = "m/84'/0'/0'/0/0";
  var PFAD_BTC_TEST = "m/84'/1'/0'/0/0";
  var PFAD_EVM = "m/44'/60'/0'/0/0";
  var KETTEN = [ {
    id: "btc",
    name: "Bitcoin",
    kurz: "BTC",
    art: "btc",
    stellen: 8,
    netz: "mainnet",
    adr: "btc",
    api: "https://mempool.space/api"
  }, {
    id: "eth",
    name: "Ethereum",
    kurz: "ETH",
    art: "evm",
    stellen: 18,
    netz: "mainnet",
    adr: "evm",
    kette: 1,
    rpc: "https://ethereum-rpc.publicnode.com"
  }, {
    id: "base",
    name: "Base",
    kurz: "ETH",
    art: "evm",
    stellen: 18,
    netz: "mainnet",
    adr: "evm",
    kette: 8453,
    rpc: "https://base-rpc.publicnode.com"
  }, {
    id: "arbitrum",
    name: "Arbitrum One",
    kurz: "ETH",
    art: "evm",
    stellen: 18,
    netz: "mainnet",
    adr: "evm",
    kette: 42161,
    rpc: "https://arbitrum-one-rpc.publicnode.com"
  }, {
    id: "polygon",
    name: "Polygon",
    kurz: "POL",
    art: "evm",
    stellen: 18,
    netz: "mainnet",
    adr: "evm",
    kette: 137,
    rpc: "https://polygon-bor-rpc.publicnode.com"
  }, {
    id: "bsc",
    name: "BNB Smart Chain",
    kurz: "BNB",
    art: "evm",
    stellen: 18,
    netz: "mainnet",
    adr: "evm",
    kette: 56,
    rpc: "https://bsc-rpc.publicnode.com"
  }, {
    id: "btc-test",
    name: "Bitcoin Testnetz",
    kurz: "tBTC",
    art: "btc",
    stellen: 8,
    netz: "testnet",
    adr: "btcTest",
    api: "https://mempool.space/testnet4/api",
    hahn: "https://mempool.space/testnet4/faucet"
  }, {
    id: "sepolia",
    name: "Ethereum Sepolia",
    kurz: "sepETH",
    art: "evm",
    stellen: 18,
    netz: "testnet",
    adr: "evm",
    kette: 11155111,
    rpc: "https://ethereum-sepolia-rpc.publicnode.com",
    hahn: "https://sepoliafaucet.com"
  } ];
  var TOKEN = [ {
    kette: "eth",
    kurz: "USDT",
    name: "Tether USD",
    stellen: 6,
    vertrag: "0xdAC17F958D2ee523a2206206994597C13D831ec7"
  }, {
    kette: "eth",
    kurz: "USDC",
    name: "USD Coin",
    stellen: 6,
    vertrag: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"
  }, {
    kette: "eth",
    kurz: "DAI",
    name: "Dai",
    stellen: 18,
    vertrag: "0x6B175474E89094C44Da98b954EedeAC495271d0F"
  }, {
    kette: "base",
    kurz: "USDC",
    name: "USD Coin",
    stellen: 6,
    vertrag: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
  }, {
    kette: "polygon",
    kurz: "USDC",
    name: "USD Coin",
    stellen: 6,
    vertrag: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359"
  }, {
    kette: "sepolia",
    kurz: "USDC",
    name: "USD Coin",
    stellen: 6,
    vertrag: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"
  } ];
  var VORSCHLAEGE = [ {
    kette: "eth",
    kurz: "SHIB",
    name: "Shiba Inu",
    stellen: 18,
    vertrag: "0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE"
  }, {
    kette: "eth",
    kurz: "PEPE",
    name: "Pepe",
    stellen: 18,
    vertrag: "0x6982508145454Ce325dDbE47a25d4ec3d2311933"
  }, {
    kette: "eth",
    kurz: "WBTC",
    name: "Wrapped Bitcoin",
    stellen: 8,
    vertrag: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599"
  }, {
    kette: "eth",
    kurz: "LINK",
    name: "Chainlink",
    stellen: 18,
    vertrag: "0x514910771AF9Ca656af840dff83E8264EcF986CA"
  }, {
    kette: "eth",
    kurz: "UNI",
    name: "Uniswap",
    stellen: 18,
    vertrag: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984"
  }, {
    kette: "bsc",
    kurz: "Cake",
    name: "PancakeSwap",
    stellen: 18,
    vertrag: "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82"
  }, {
    kette: "base",
    kurz: "DEGEN",
    name: "Degen",
    stellen: 18,
    vertrag: "0x4ed4E862860beD51a9570b96d89aF5E1B0Efefed"
  } ];
  var EIGENE_KEY = "commons.wallet.token.v1";
  function eigeneToken() {
    try {
      var roh = localStorage.getItem(EIGENE_KEY);
      if (!roh) {
        return [];
      }
      var l = JSON.parse(roh);
      if (!Array.isArray(l)) {
        return [];
      }
      return l.filter(function(t) {
        return t && typeof t.kette === "string" && typeof t.vertrag === "string" && typeof t.kurz === "string" && typeof t.stellen === "number";
      });
    } catch (e) {
      return [];
    }
  }
  function eigeneTokenSichern(liste) {
    try {
      localStorage.setItem(EIGENE_KEY, JSON.stringify(liste));
    } catch (e) {}
  }
  function alleToken() {
    return TOKEN.concat(eigeneToken());
  }
  var EMPF_KEY = "commons.wallet.empfaenger.v1";
  var VERLAUF_KEY = "commons.wallet.verlauf.v1";
  function listeLesen(key) {
    try {
      var l = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(l) ? l : [];
    } catch (e) {
      return [];
    }
  }
  function listeSichern(key, l) {
    try {
      localStorage.setItem(key, JSON.stringify(l));
    } catch (e) {}
  }
  function empfaenger() {
    return listeLesen(EMPF_KEY).filter(function(e) {
      return e && typeof e.adresse === "string" && e.adresse.length >= 14 && (e.art === "evm" || e.art === "btc");
    });
  }
  function kurzAdresse(a) {
    a = String(a || "");
    return a.length > 16 ? a.slice(0, 8) + "…" + a.slice(-6) : a;
  }
  function gleicheAdresse(a, b) {
    return String(a || "").toLowerCase() === String(b || "").toLowerCase();
  }
  function nachSendenMerken(s, kennung, frei) {
    if (!s || !s.sache || !s.an) {
      return;
    }
    var art = s.sache.kette.art;
    var an = String(s.an);
    var commons = s.commons && gleicheAdresse(s.commons.adr, an) ? s.commons : null;
    var betrag = s.gebaut && typeof s.gebaut.betragEchte === "bigint" ? s.gebaut.betragEchte : typeof s.betrag === "bigint" ? s.betrag : null;
    var v = listeLesen(VERLAUF_KEY);
    v.unshift({
      zeit: Date.now(),
      kette: s.sache.kette.id,
      kurz: s.sache.kurz,
      stellen: s.sache.stellen,
      betrag: betrag === null ? null : betrag.toString(),
      an: an,
      name: commons ? commons.name : null,
      commons: commons ? commons.address : null,
      kennung: String(kennung || ""),
      frei: !!frei
    });
    listeSichern(VERLAUF_KEY, v.slice(0, 300));
    var l = empfaenger();
    var e = null;
    l.forEach(function(x) {
      if (x.art === art && gleicheAdresse(x.adresse, an)) {
        e = x;
      }
    });
    if (!e) {
      e = {
        adresse: an,
        art: art,
        name: "",
        commons: null,
        anzahl: 0,
        erst: Date.now()
      };
      l.push(e);
    }
    e.anzahl = (e.anzahl || 0) + 1;
    e.zuletzt = Date.now();
    if (commons) {
      e.commons = commons.address;
      if (!e.name) {
        e.name = commons.name;
      }
    }
    l.sort(function(a, b) {
      return (b.zuletzt || 0) - (a.zuletzt || 0);
    });
    listeSichern(EMPF_KEY, l.slice(0, 100));
  }
  function kette(id) {
    for (var i = 0; i < KETTEN.length; i++) {
      if (KETTEN[i].id === id) {
        return KETTEN[i];
      }
    }
    return null;
  }
  function token(kettenId, kurz) {
    var alle = alleToken();
    for (var i = 0; i < alle.length; i++) {
      if (alle[i].kette === kettenId && alle[i].kurz === kurz) {
        return alle[i];
      }
    }
    return null;
  }
  function ketten(netz) {
    return KETTEN.filter(function(k) {
      return k.netz === netz;
    });
  }
  function netzJetzt() {
    return "mainnet";
  }
  function netzSetzen() {
    try {
      localStorage.setItem(NETZ_KEY, "mainnet");
    } catch (e) {}
  }
  function echtgeldFrei() {
    try {
      return localStorage.getItem(ECHT_KEY) === "ja";
    } catch (e) {
      return false;
    }
  }
  function echtgeldFreigeben(ja) {
    try {
      if (ja) {
        localStorage.setItem(ECHT_KEY, "ja");
      } else {
        localStorage.removeItem(ECHT_KEY);
      }
    } catch (e) {}
  }
  function betragText(einheiten, stellen, maxNach) {
    return WK.betragText(einheiten, stellen, maxNach);
  }
  function textZuEinheiten(text, stellen) {
    return WK.textZuEinheiten(text, stellen);
  }
  try {
    localStorage.removeItem("commons.wallet.knoten.v1");
  } catch (e) {}
  function knotenFuer(k) {
    return k.art === "btc" ? k.api : k.rpc;
  }
  var SCRYPT_N = 65536;
  var SCRYPT_R = 8;
  var SCRYPT_P = 1;
  function zufall(n) {
    return crypto.getRandomValues(new Uint8Array(n));
  }
  function b64(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) {
      s += String.fromCharCode(bytes[i]);
    }
    return btoa(s);
  }
  function ausB64(text) {
    var s = atob(text);
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) {
      out[i] = s.charCodeAt(i);
    }
    return out;
  }
  function kryptoDa() {
    return !!(window.crypto && crypto.subtle && crypto.getRandomValues);
  }
  function schluesselAus(passwort, t) {
    var salz = ausB64(t.salz);
    if (t.kdf === "scrypt") {
      var K = WK;
      if (!K || typeof K.scrypt !== "function") {
        return Promise.reject(new Error("Die Krypto-Datei fehlt, der Tresor kann nicht geöffnet werden."));
      }
      var roh = K.scrypt((new TextEncoder).encode(passwort), salz, {
        N: t.N || SCRYPT_N,
        r: t.r || SCRYPT_R,
        p: t.p || SCRYPT_P,
        dkLen: 32
      });
      return crypto.subtle.importKey("raw", roh, {
        name: "AES-GCM"
      }, false, [ "encrypt", "decrypt" ]);
    }
    return crypto.subtle.importKey("raw", (new TextEncoder).encode(passwort), "PBKDF2", false, [ "deriveKey" ]).then(function(r) {
      return crypto.subtle.deriveKey({
        name: "PBKDF2",
        salt: salz,
        iterations: t.iter || 6e5,
        hash: "SHA-256"
      }, r, {
        name: "AES-GCM",
        length: 256
      }, false, [ "encrypt", "decrypt" ]);
    });
  }
  function einschliessen(klartext, passwort) {
    var t = {
      kdf: "scrypt",
      salz: b64(zufall(16)),
      iv: b64(zufall(12)),
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P
    };
    return schluesselAus(passwort, t).then(function(k) {
      return crypto.subtle.encrypt({
        name: "AES-GCM",
        iv: ausB64(t.iv)
      }, k, (new TextEncoder).encode(klartext));
    }).then(function(chiffre) {
      t.daten = b64(new Uint8Array(chiffre));
      return t;
    });
  }
  function aufschliessen(t, passwort) {
    return schluesselAus(passwort, t).then(function(k) {
      return crypto.subtle.decrypt({
        name: "AES-GCM",
        iv: ausB64(t.iv)
      }, k, ausB64(t.daten));
    }).then(function(klar) {
      return (new TextDecoder).decode(klar);
    });
  }
  function tresorServerHolen() {
    if (!window.Api || !Api.loggedIn()) {
      return Promise.reject(new Error("Dafür musst du in COMMONS angemeldet sein."));
    }
    return Api.call("wallet_tresor_holen");
  }
  function tresorServerSichern(t, ersetzen, pwLaenge) {
    if (!(typeof pwLaenge === "number" && pwLaenge >= 12)) {
      return Promise.reject(fallFehler("P3k", "Für das Konto braucht das Passwort mindestens 12 Zeichen."));
    }
    if (!window.Api || !Api.loggedIn()) {
      return Promise.reject(new Error("Dafür musst du in COMMONS angemeldet sein."));
    }
    return Api.call("wallet_tresor_sichern", {
      tresor: t.daten,
      kdf: t.kdf || "pbkdf2",
      parameter: {
        salz: t.salz,
        iv: t.iv,
        N: t.N,
        r: t.r,
        p: t.p,
        iter: t.iter
      },
      ersetzen: !!ersetzen
    });
  }
  function tresorServerLoeschen() {
    if (!window.Api || !Api.loggedIn()) {
      return Promise.reject(new Error("Dafür musst du in COMMONS angemeldet sein."));
    }
    return Api.call("wallet_tresor_loeschen");
  }
  function fallFehler(fall, text) {
    var e = new Error(text || fall);
    e.fall = fall;
    return e;
  }
  function tresorKennung(t) {
    return t ? String(t.daten) + "|" + String(t.salz) + "|" + String(t.iv) : "";
  }
  function tresorAusAntwort(j) {
    if (!j || typeof j.da !== "boolean") {
      throw new Error("Die Antwort des Servers war nicht lesbar.");
    }
    if (!j.da) {
      return null;
    }
    if (!j.tresor) {
      throw fallFehler("K4", "Der Server meldet einen Tresor, schickt aber keinen.");
    }
    var p = j.parameter || {};
    if (!p.salz || !p.iv) {
      throw fallFehler("K4", "Der Tresor auf dem Konto ist unvollständig.");
    }
    if (j.kdf !== "scrypt" && j.kdf !== "pbkdf2") {
      throw fallFehler("K5", "Der Tresor auf dem Konto nennt ein unbekanntes Verfahren. Er wird nicht übernommen.");
    }
    kdfGrenzenPruefen(j.kdf, p);
    return {
      kdf: j.kdf,
      salz: p.salz,
      iv: p.iv,
      daten: j.tresor,
      N: p.N,
      r: p.r,
      p: p.p,
      iter: p.iter
    };
  }
  function kdfGrenzenPruefen(kdf, p) {
    var ganz = function(v) {
      return typeof v === "number" && isFinite(v) && Math.floor(v) === v;
    };
    var fehlt = function(v) {
      return v === void 0 || v === null;
    };
    var nein = function() {
      throw fallFehler("K5", "Der Tresor auf dem Konto hat ungewöhnliche Einstellungen und wird nicht übernommen. Das kann ein Zeichen für eine Manipulation am Server sein.");
    };
    if (kdf === "scrypt") {
      if (!fehlt(p.N)) {
        if (!ganz(p.N) || p.N < 32768 || p.N > 1048576 || (p.N & p.N - 1) !== 0) {
          nein();
        }
      }
      if (!fehlt(p.r) && p.r !== 8) {
        nein();
      }
      if (!fehlt(p.p) && p.p !== 1) {
        nein();
      }
      return;
    }
    if (!fehlt(p.iter)) {
      if (!ganz(p.iter) || p.iter < 6e5 || p.iter > 5e6) {
        nein();
      }
    }
  }
  function laden() {
    try {
      var roh = localStorage.getItem(SPEICHER);
      if (!roh) {
        return null;
      }
      var w = JSON.parse(roh);
      if (!w || w.v !== 1 || !w.tresor || !w.adressen) {
        return null;
      }
      if (!w.adressen.btc || !w.adressen.evm) {
        return null;
      }
      return w;
    } catch (e) {
      return null;
    }
  }
  function sichern(w) {
    localStorage.setItem(SPEICHER, JSON.stringify(w));
  }
  var libLaedt = null;
  var LIB_INTEGRITAET = "sha384-S4VrsTaAGEYSNB/XvrPT65jhXPnfXuZmHQKPt+hzjtbZDjhzANRsNO3VV+6u0pSA";
  var WK = null;
  function buendelEinfangen(k) {
    if (!k || typeof k !== "object" || typeof k.HDKey !== "function" || !k.HDKey.prototype) {
      throw new Error("Die Krypto-Datei ist unvollständig.");
    }
    Object.freeze(k.HDKey.prototype);
    Object.freeze(k.HDKey);
    Object.freeze(k);
    WK = k;
    return WK;
  }
  function libHolen() {
    if (WK) {
      return Promise.resolve(WK);
    }
    if (libLaedt) {
      return libLaedt;
    }
    if (typeof window.WalletKrypto !== "undefined") {
      return Promise.reject(new Error("Die Krypto-Datei ist von fremder Stelle vorbelegt. Lade die Seite neu."));
    }
    libLaedt = new Promise(function(ok, nein) {
      var s = document.createElement("script");
      s.src = LIB;
      s.integrity = LIB_INTEGRITAET;
      s.onload = function() {
        try {
          if (!window.WalletKrypto) {
            throw new Error("Die Krypto-Datei wurde geladen, ist aber leer.");
          }
          ok(buendelEinfangen(window.WalletKrypto));
        } catch (e) {
          libLaedt = null;
          nein(e);
        }
      };
      s.onerror = function() {
        libLaedt = null;
        nein(new Error("Die Krypto-Datei konnte nicht geladen werden."));
      };
      document.head.appendChild(s);
    });
    return libLaedt;
  }
  function qrBauen(text) {
    var K = WK;
    var f = K && K.qrcode && K.qrcode.default ? K.qrcode.default : K ? K.qrcode : null;
    if (typeof f !== "function") {
      return null;
    }
    try {
      var q = f(0, "M");
      q.addData(text);
      q.make();
      return q.createSvgTag({
        cellSize: 4,
        margin: 2,
        scalable: true
      });
    } catch (e) {
      return null;
    }
  }
  function holen(url, optionen) {
    var steuer = new AbortController;
    var wecker = setTimeout(function() {
      steuer.abort();
    }, GEDULD);
    var o = optionen || {};
    o.signal = steuer.signal;
    o.cache = "no-store";
    return fetch(url, o).then(function(r) {
      clearTimeout(wecker);
      return r;
    }, function(e) {
      clearTimeout(wecker);
      throw new Error(e && e.name === "AbortError" ? "Keine Antwort innerhalb von " + GEDULD / 1e3 + " Sekunden." : "Nicht erreichbar.");
    });
  }
  function rpc(k, methode, params) {
    return holen(knotenFuer(k), {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: methode,
        params: params || []
      })
    }).then(function(r) {
      if (!r.ok) {
        throw new Error(k.name + " antwortet mit " + r.status + ".");
      }
      return r.json();
    }).then(function(j) {
      if (!j || typeof j !== "object") {
        throw new Error(k.name + " antwortet nicht in JSON.");
      }
      if (j.error) {
        throw new Error(k.name + ": " + (j.error.message || "Fehler ohne Text"));
      }
      if (typeof j.result === "undefined") {
        throw new Error(k.name + " antwortet ohne Ergebnis.");
      }
      return j.result;
    });
  }
  var kettenGeprueft = {};
  function kettePruefen(k) {
    if (kettenGeprueft[k.id]) {
      return kettenGeprueft[k.id];
    }
    var p = rpc(k, "eth_chainId", []).then(function(hex) {
      var ist = Number(BigInt(hex));
      if (ist !== k.kette) {
        throw new Error("Dieser Knoten meldet Kette " + ist + ", erwartet war " + k.kette + ".");
      }
      return true;
    });
    p.catch(function() {
      kettenGeprueft[k.id] = null;
    });
    kettenGeprueft[k.id] = p;
    return p;
  }
  function hexZuText(h) {
    var s = "";
    for (var i = 0; i + 1 < h.length; i += 2) {
      var c = parseInt(h.substr(i, 2), 16);
      if (c > 0) {
        s += String.fromCharCode(c);
      }
    }
    return s;
  }
  function abiText(hex) {
    var h = String(hex || "").replace(/^0x/, "");
    if (!h.length) {
      return null;
    }
    if (h.length === 64) {
      return hexZuText(h).replace(/[^\x20-\x7e]/g, "") || null;
    }
    var off = parseInt(h.slice(0, 64), 16) * 2;
    if (!Number.isFinite(off) || off + 64 > h.length) {
      return null;
    }
    var len = parseInt(h.slice(off, off + 64), 16) * 2;
    if (!Number.isFinite(len) || off + 64 + len > h.length) {
      return null;
    }
    return hexZuText(h.slice(off + 64, off + 64 + len)).replace(/[^\x20-\x7e]/g, "") || null;
  }
  var tokenGeprueft = {};
  function tokenPruefen(k, t) {
    var schl = k.id + ":" + t.vertrag.toLowerCase();
    if (tokenGeprueft[schl]) {
      return tokenGeprueft[schl];
    }
    var p = Promise.all([ rpc(k, "eth_call", [ {
      to: t.vertrag,
      data: "0x95d89b41"
    }, "latest" ]), rpc(k, "eth_call", [ {
      to: t.vertrag,
      data: "0x313ce567"
    }, "latest" ]) ]).then(function(a) {
      var symbol = abiText(a[0]);
      var stellenHex = String(a[1] || "").replace(/^0x/, "");
      if (!stellenHex) {
        throw new Error("Der Vertrag nennt keine Nachkommastellen.");
      }
      var stellen = Number(BigInt("0x" + stellenHex));
      if (!Number.isFinite(stellen) || stellen < 0 || stellen > 36) {
        throw new Error("Der Vertrag nennt " + stellen + " Nachkommastellen, das kann nicht sein.");
      }
      if (stellen !== t.stellen) {
        throw new Error("Der Vertrag sagt " + stellen + " Nachkommastellen, eingetragen sind " + t.stellen + ".");
      }
      if (symbol && symbol.toUpperCase() !== t.kurz.toUpperCase()) {
        throw new Error("Der Vertrag nennt sich " + symbol + ", eingetragen ist " + t.kurz + ".");
      }
      return true;
    });
    p.catch(function() {
      tokenGeprueft[schl] = null;
    });
    tokenGeprueft[schl] = p;
    return p;
  }
  function evmGuthaben(k, adresse) {
    return kettePruefen(k).then(function() {
      return rpc(k, "eth_getBalance", [ adresse, "latest" ]);
    }).then(function(hex) {
      return {
        wert: BigInt(hex),
        stellen: k.stellen
      };
    });
  }
  function tokenGuthaben(k, t, adresse) {
    return kettePruefen(k).then(function() {
      return tokenPruefen(k, t);
    }).then(function() {
      var daten = "0x70a08231" + adresse.slice(2).toLowerCase().padStart(64, "0");
      return rpc(k, "eth_call", [ {
        to: t.vertrag,
        data: daten
      }, "latest" ]);
    }).then(function(hex) {
      var h = String(hex || "").replace(/^0x/, "");
      if (!h) {
        throw new Error("Der Vertrag antwortet leer.");
      }
      return {
        wert: BigInt("0x" + h),
        stellen: t.stellen
      };
    });
  }
  function btcGuthaben(k, adresse) {
    return holen(knotenFuer(k) + "/address/" + encodeURIComponent(adresse)).then(function(r) {
      if (!r.ok) {
        throw new Error("mempool.space antwortet mit " + r.status + ".");
      }
      return r.json();
    }).then(function(j) {
      if (!j || !j.chain_stats || !j.mempool_stats) {
        throw new Error("Die Antwort hat nicht die erwartete Form.");
      }
      var c = j.chain_stats, m = j.mempool_stats;
      var zahlen = [ c.funded_txo_sum, c.spent_txo_sum, m.funded_txo_sum, m.spent_txo_sum ];
      for (var i = 0; i < zahlen.length; i++) {
        if (typeof zahlen[i] !== "number" || !Number.isFinite(zahlen[i])) {
          throw new Error("Die Antwort enthält keine brauchbaren Summen.");
        }
      }
      return {
        wert: BigInt(c.funded_txo_sum) - BigInt(c.spent_txo_sum),
        offen: BigInt(m.funded_txo_sum) - BigInt(m.spent_txo_sum),
        bewegungen: typeof c.tx_count === "number" ? c.tx_count : null,
        stellen: 8
      };
    });
  }
  function btcMuenzen(k, adresse) {
    return holen(knotenFuer(k) + "/address/" + encodeURIComponent(adresse) + "/utxo").then(function(r) {
      if (!r.ok) {
        throw new Error("mempool.space antwortet mit " + r.status + ".");
      }
      return r.json();
    }).then(function(liste) {
      if (!Array.isArray(liste)) {
        throw new Error("Die Liste der Münzen hat nicht die erwartete Form.");
      }
      var raus = [];
      var unbestaetigt = 0;
      for (var i = 0; i < liste.length; i++) {
        var u = liste[i];
        if (!u || typeof u.txid !== "string" || typeof u.vout !== "number" || typeof u.value !== "number") {
          throw new Error("Eine Münze in der Antwort ist unvollständig.");
        }
        if (!u.status || u.status.confirmed !== true) {
          unbestaetigt++;
          continue;
        }
        raus.push({
          txid: u.txid,
          vout: u.vout,
          wert: u.value
        });
      }
      return {
        muenzen: raus,
        unbestaetigt: unbestaetigt
      };
    });
  }
  function btcGebuehrensatz(k) {
    return holen(knotenFuer(k) + "/v1/fees/recommended").then(function(r) {
      if (!r.ok) {
        throw new Error("Die Gebühren waren nicht abrufbar (" + r.status + ").");
      }
      return r.json();
    }).then(function(j) {
      var f = [ j.fastestFee, j.halfHourFee, j.hourFee ];
      for (var i = 0; i < f.length; i++) {
        if (typeof f[i] !== "number" || !Number.isFinite(f[i]) || f[i] <= 0) {
          throw new Error("Die Gebührenauskunft war unbrauchbar.");
        }
      }
      if (j.fastestFee > 2e3) {
        throw new Error("Die Gebührenauskunft ist ungewöhnlich hoch. Bitte später noch einmal.");
      }
      return {
        schnell: BigInt(Math.ceil(j.fastestFee)),
        normal: BigInt(Math.ceil(j.halfHourFee)),
        sparsam: BigInt(Math.ceil(j.hourFee))
      };
    });
  }
  function btcSendenRoh(k, hex) {
    return holen(knotenFuer(k) + "/tx", {
      method: "POST",
      headers: {
        "Content-Type": "text/plain"
      },
      body: hex
    }).then(function(r) {
      return r.text().then(function(t) {
        if (!r.ok) {
          throw new Error("Das Netz hat die Überweisung abgelehnt: " + (t || r.status));
        }
        var id = String(t || "").trim();
        if (!/^[0-9a-f]{64}$/.test(id)) {
          throw new Error("Das Netz antwortet ohne brauchbare Kennung: " + id);
        }
        return id;
      });
    });
  }
  function evmGebuehren(k, eile) {
    return Promise.all([ rpc(k, "eth_getBlockByNumber", [ "latest", false ]), rpc(k, "eth_maxPriorityFeePerGas", []).catch(function() {
      return null;
    }) ]).then(function(a) {
      var block = a[0];
      if (!block || typeof block.baseFeePerGas === "undefined" || block.baseFeePerGas === null) {
        throw new Error("Diese Kette nennt keine Grundgebühr (kein EIP-1559).");
      }
      var basis = BigInt(block.baseFeePerGas);
      var trinkgeld = a[1] ? BigInt(a[1]) : BigInt(1e9);
      if (trinkgeld <= 0) {
        trinkgeld = BigInt(1e6);
      }
      if (eile === "schnell") {
        trinkgeld = trinkgeld * BigInt(2);
      }
      if (eile === "sparsam") {
        trinkgeld = trinkgeld / BigInt(2) + BigInt(1);
      }
      var DECKEL = BigInt(3e3) * BigInt(1e9);
      if (basis > DECKEL || trinkgeld > DECKEL) {
        throw new Error("Die Gebühr des Netzes ist ungewöhnlich hoch. Bitte später noch einmal.");
      }
      return {
        basis: basis,
        trinkgeld: trinkgeld,
        max: basis * BigInt(2) + trinkgeld
      };
    });
  }
  function evmNonce(k, adresse) {
    return rpc(k, "eth_getTransactionCount", [ adresse, "pending" ]).then(function(hex) {
      return BigInt(hex);
    });
  }
  var GAS_MAX = BigInt(1e6);
  function evmGasSchaetzen(k, von, an, wert, daten) {
    var auftrag = {
      from: von,
      to: an,
      value: "0x" + wert.toString(16)
    };
    if (daten) {
      auftrag.data = daten;
    }
    return rpc(k, "eth_estimateGas", [ auftrag ]).then(function(hex) {
      var g = BigInt(hex);
      if (g <= BigInt(0)) {
        throw new Error("Der Knoten nennt keine brauchbare Gasmenge.");
      }
      var mitZuschlag = g + g / BigInt(5);
      if (mitZuschlag > GAS_MAX) {
        throw new Error("Der Knoten verlangt " + mitZuschlag + " Gas. Das ist mehr als die Obergrenze von " + GAS_MAX + ", und deshalb wird hier nichts gebaut.");
      }
      return mitZuschlag;
    });
  }
  function evmSendenRoh(k, hex) {
    return rpc(k, "eth_sendRawTransaction", [ hex ]).then(function(h) {
      if (!/^0x[0-9a-fA-F]{64}$/.test(String(h))) {
        throw new Error("Das Netz antwortet ohne brauchbare Kennung: " + h);
      }
      return h;
    });
  }
  var WAEHRUNG_KEY = "commons.wallet.waehrung.v1";
  var PREIS_URL = "https://api.coingecko.com/api/v3";
  var PREIS_ALTER = 9e4;
  var KURS_ID = {
    btc: "bitcoin",
    eth: "ethereum",
    base: "ethereum",
    arbitrum: "ethereum",
    polygon: "polygon-ecosystem-token",
    bsc: "binancecoin",
    "eth-USDT": "tether",
    "eth-USDC": "usd-coin",
    "eth-DAI": "dai",
    "base-USDC": "usd-coin",
    "polygon-USDC": "usd-coin"
  };
  var PLATTFORM = {
    eth: "ethereum",
    base: "base",
    arbitrum: "arbitrum-one",
    polygon: "polygon-pos",
    bsc: "binance-smart-chain"
  };
  function kursIdVon(zeilenId) {
    if (KURS_ID[zeilenId]) {
      return KURS_ID[zeilenId];
    }
    var teile = String(zeilenId).split("-");
    var kurz = teile.pop();
    var t = token(teile.join("-"), kurz);
    return t && typeof t.kurs === "string" && /^[a-z0-9-]{1,80}$/.test(t.kurs) ? t.kurs : null;
  }
  function waehrungJetzt() {
    try {
      return localStorage.getItem(WAEHRUNG_KEY) === "usd" ? "usd" : "eur";
    } catch (e) {
      return "eur";
    }
  }
  function waehrungSetzen(w) {
    try {
      localStorage.setItem(WAEHRUNG_KEY, w === "usd" ? "usd" : "eur");
    } catch (e) {}
  }
  function istTestnetz(id) {
    var k = kette(id) || kette(String(id).split("-").slice(0, -1).join("-"));
    return !!(k && k.netz === "testnet");
  }
  var preisLaeuft = false;
  function preiseHolen(w, erzwingen) {
    if (preisLaeuft) {
      return Promise.resolve();
    }
    var jetzt = Date.now();
    if (!erzwingen && stand.preisZeit && jetzt - stand.preisZeit < PREIS_ALTER) {
      return Promise.resolve();
    }
    preisLaeuft = true;
    var netz = netzJetzt();
    if (netz === "testnet") {
      preisLaeuft = false;
      stand.preisZeit = jetzt;
      return Promise.resolve();
    }
    var ids = {};
    var eigene = [];
    var zuordnung = {};
    ketten("mainnet").forEach(function(k) {
      if (KURS_ID[k.id]) {
        zuordnung[k.id] = KURS_ID[k.id];
        ids[KURS_ID[k.id]] = true;
      }
    });
    alleToken().forEach(function(t) {
      var id = t.kette + "-" + t.kurz;
      var cg = kursIdVon(id);
      if (cg) {
        zuordnung[id] = cg;
        ids[cg] = true;
      } else if (PLATTFORM[t.kette]) {
        eigene.push(t);
      }
    });
    var liste = Object.keys(ids);
    var wurf = [];
    if (liste.length) {
      wurf.push(holen(PREIS_URL + "/simple/price?ids=" + encodeURIComponent(liste.join(",")) + "&vs_currencies=eur,usd&include_24hr_change=true").then(function(r) {
        if (!r.ok) {
          throw new Error("CoinGecko antwortet mit " + r.status + ".");
        }
        return r.json();
      }).then(function(j) {
        if (!j || typeof j !== "object") {
          throw new Error("Die Kursantwort hat nicht die erwartete Form.");
        }
        Object.keys(zuordnung).forEach(function(zeilenId) {
          var d = j[zuordnung[zeilenId]];
          stand.preise[zeilenId] = d ? {
            stand: "da",
            eur: zahlOderNull(d.eur),
            usd: zahlOderNull(d.usd),
            eur24: zahlOderNull(d.eur_24h_change),
            usd24: zahlOderNull(d.usd_24h_change)
          } : {
            stand: "fehler",
            grund: "CoinGecko kennt diese Münze nicht."
          };
        });
      }).catch(function(e) {
        var grund = e && e.message ? e.message : "Kurse nicht erreichbar.";
        Object.keys(zuordnung).forEach(function(zeilenId) {
          stand.preise[zeilenId] = {
            stand: "fehler",
            grund: grund
          };
        });
      }));
    }
    var reihe = Promise.resolve();
    eigene.forEach(function(t) {
      var id = t.kette + "-" + t.kurz;
      reihe = reihe.then(function() {
        return holen(PREIS_URL + "/simple/token_price/" + PLATTFORM[t.kette] + "?contract_addresses=" + encodeURIComponent(t.vertrag) + "&vs_currencies=eur,usd&include_24hr_change=true").then(function(r) {
          if (!r.ok) {
            throw new Error("CoinGecko antwortet mit " + r.status + ".");
          }
          return r.json();
        }).then(function(j) {
          var d = j ? j[t.vertrag.toLowerCase()] : null;
          stand.preise[id] = d ? {
            stand: "da",
            eur: zahlOderNull(d.eur),
            usd: zahlOderNull(d.usd),
            eur24: zahlOderNull(d.eur_24h_change),
            usd24: zahlOderNull(d.usd_24h_change)
          } : {
            stand: "fehler",
            grund: "CoinGecko führt diesen Vertrag nicht."
          };
        }).catch(function(e) {
          stand.preise[id] = {
            stand: "fehler",
            grund: e && e.message ? e.message : "Kurs nicht erreichbar."
          };
        });
      });
    });
    wurf.push(reihe);
    return Promise.all(wurf).then(function() {
      preisLaeuft = false;
      stand.preisZeit = Date.now();
    }, function() {
      preisLaeuft = false;
      stand.preisZeit = Date.now();
    });
  }
  function zahlOderNull(x) {
    return typeof x === "number" && Number.isFinite(x) ? x : null;
  }
  function kurs(id) {
    var p = stand.preise[id];
    if (!p || p.stand !== "da") {
      return null;
    }
    return zahlOderNull(p[waehrungJetzt()]);
  }
  function kurs24(id) {
    var p = stand.preise[id];
    if (!p || p.stand !== "da") {
      return null;
    }
    return zahlOderNull(p[waehrungJetzt() + "24"]);
  }
  function summeRechnen() {
    var K = WK;
    var netz = netzJetzt();
    var summe = 0, summeVor = 0;
    var drin = 0, draussen = 0, ohneKurs = 0, ohneGuthaben = 0;
    var posten = [];
    ketten(netz).forEach(function(k) {
      var alle = [ {
        id: k.id,
        name: k.name,
        kurz: k.kurz,
        stellen: k.stellen,
        token: null
      } ];
      alleToken().forEach(function(t) {
        if (t.kette === k.id) {
          alle.push({
            id: k.id + "-" + t.kurz,
            name: t.name,
            kurz: t.kurz,
            stellen: t.stellen,
            token: t
          });
        }
      });
      alle.forEach(function(z) {
        var g = stand.guthaben[z.id];
        var hatGuthaben = !!(g && g.stand === "da");
        var p = kurs(z.id);
        var wert = hatGuthaben && p !== null ? K.gegenwert(g.wert, z.stellen, p) : null;
        if (wert !== null) {
          summe += wert;
          var ae = kurs24(z.id);
          summeVor += ae !== null && 1 + ae / 100 !== 0 ? wert / (1 + ae / 100) : wert;
          drin++;
        } else if (hatGuthaben || p !== null) {
          draussen++;
          if (!hatGuthaben) {
            ohneGuthaben++;
          }
          if (p === null) {
            ohneKurs++;
          }
        } else {
          draussen++;
          ohneGuthaben++;
          ohneKurs++;
        }
        posten.push({
          id: z.id,
          name: z.name,
          kurz: z.kurz,
          stellen: z.stellen,
          kette: k,
          token: z.token,
          guthaben: g,
          kurs: p,
          wert: wert
        });
      });
    });
    posten.sort(function(a, b) {
      if (a.wert === null && b.wert === null) {
        return 0;
      }
      if (a.wert === null) {
        return 1;
      }
      if (b.wert === null) {
        return -1;
      }
      return b.wert - a.wert;
    });
    return {
      summe: summe,
      summeVor: summeVor,
      drin: drin,
      draussen: draussen,
      ohneKurs: ohneKurs,
      ohneGuthaben: ohneGuthaben,
      posten: posten,
      vollstaendig: draussen === 0
    };
  }
  var FARBEN = {
    BTC: "#f7931a",
    tBTC: "#8a8f98",
    ETH: "#627eea",
    sepETH: "#8a8f98",
    USDT: "#26a17b",
    USDC: "#2775ca",
    DAI: "#f5ac37",
    BNB: "#f3ba2f",
    POL: "#8247e5",
    SHIB: "#f00500",
    PEPE: "#3d8130",
    WBTC: "#f09242",
    LINK: "#2a5ada",
    UNI: "#ff007a",
    Cake: "#d1884f",
    DEGEN: "#a36efd"
  };
  function farbeAus(kurz) {
    if (FARBEN[kurz]) {
      return FARBEN[kurz];
    }
    var n = 0;
    for (var i = 0; i < kurz.length; i++) {
      n = (n * 31 + kurz.charCodeAt(i)) % 360;
    }
    return "hsl(" + n + " 52% 46%)";
  }
  var LOGO = {
    BTC: '<path class="wl-lg-w" d="M9.2 6.6h4c1.9 0 3 .9 3 2.4 0 1-.6 1.8-1.5 2.1 1.2.3 2 1.2 2 2.5 0 1.8-1.3 2.8-3.4 2.8H9.2zm1.9 1.7v3h1.9c1 0 1.6-.6 1.6-1.5s-.6-1.5-1.6-1.5zm0 4.6v3.2h2.2c1.1 0 1.8-.6 1.8-1.6s-.7-1.6-1.8-1.6z"/><path class="wl-lg-s" d="M10.6 4.9v1.9M13 4.9v1.9M10.6 16.3v2M13 16.3v2"/>',
    ETH: '<path class="wl-lg-w" d="M12 3.9 7.3 12 12 14.8 16.7 12z" opacity=".95"/><path class="wl-lg-w" d="M12 15.8 7.3 13 12 20.1 16.7 13z" opacity=".8"/>',
    USDC: '<path class="wl-lg-s" d="M8.6 6.7a6.2 6.2 0 0 0 0 10.6M15.4 6.7a6.2 6.2 0 0 1 0 10.6"/><path class="wl-lg-s" d="M14.1 9.6c-.3-.9-1.1-1.4-2.1-1.4-1.3 0-2.1.7-2.1 1.6 0 2.2 4.3 1.2 4.3 3.6 0 1-.9 1.7-2.2 1.7-1.1 0-2-.5-2.3-1.5M12 7v1.2M12 15.1v1.2"/>',
    USDT: '<path class="wl-lg-w" d="M7.2 7h9.6v2.3h-3.6v1.9c2.2.1 3.9.6 3.9 1.1s-1.7 1-3.9 1.1v4.1h-2.4v-4.1c-2.2-.1-3.9-.6-3.9-1.1s1.7-1 3.9-1.1V9.3H7.2zm3.6 4.9c-1.5.1-2.6.3-2.6.5s1.7.6 3.8.6 3.8-.3 3.8-.6c0-.2-1.1-.4-2.6-.5v.9h-2.4z"/>',
    DAI: '<path class="wl-lg-w" d="M8.4 6.9h3.9c3 0 5 1.9 5 5.1s-2 5.1-5 5.1H8.4zm2.2 2v6.2h1.6c1.9 0 3-1.1 3-3.1s-1.1-3.1-3-3.1z"/><path class="wl-lg-s" d="M6.8 11h10.6M6.8 13h10.6"/>',
    BNB: '<path class="wl-lg-w" d="M12 6.4l1.9 1.9L12 10.2l-1.9-1.9zM12 13.8l1.9 1.9-1.9 1.9-1.9-1.9zM6.4 12l1.9-1.9 1.9 1.9-1.9 1.9zM13.8 12l1.9-1.9 1.9 1.9-1.9 1.9zM12 10.6l1.4 1.4-1.4 1.4-1.4-1.4z"/>',
    POL: '<path class="wl-lg-s" d="M14.6 9.6l-2.6-1.5-2.6 1.5v3l2.6 1.5M9.4 14.4l2.6 1.5 2.6-1.5v-3L12 9.9"/>',
    WBTC: '<circle class="wl-lg-r" cx="12" cy="12" r="6.6"/><path class="wl-lg-w" d="M10.2 8.4h2.4c1.2 0 1.9.6 1.9 1.5 0 .6-.4 1.1-.9 1.3.8.2 1.2.8 1.2 1.6 0 1.1-.8 1.8-2.1 1.8h-2.5zm1.2 1v1.8h1.1c.6 0 1-.4 1-.9s-.4-.9-1-.9zm0 2.8v1.9h1.3c.7 0 1.1-.4 1.1-1s-.4-1-1.1-1z"/>',
    LINK: '<path class="wl-lg-s" d="M12 6.2l5 2.9v5.8l-5 2.9-5-2.9V9.1z"/>',
    UNI: '<path class="wl-lg-w" d="M9 7.4c1.9.3 3 1.4 3.7 3 .6-1.1 1.6-1.6 2.6-1.4-.8.6-1 1.6-.6 2.6.7 1.8.2 3.8-1.6 4.9-2.2 1.3-5.3.5-6.3-1.9-.5-1.2-.3-2.3.4-3.1-.9-.9-1.1-2.4-.2-3.6.6.6 1.3.7 2 .5z"/>'
  };
  var KETTEN_LOGO = {
    base: "BASE",
    arbitrum: "ARB",
    polygon: "POL",
    bsc: "BNB"
  };
  function muenzZeichen(kurz, kettenId) {
    var k = String(kurz || "");
    var gross = k.toUpperCase();
    var form = LOGO[gross] || LOGO[k];
    var klasse = "wl-logo wl-logo-" + gross.replace(/[^A-Z0-9]/g, "").toLowerCase();
    var inhalt = form || '<text x="12" y="15.6" class="wl-lg-t" style="font-size:' + (gross.length >= 4 ? "6.6" : gross.length === 3 ? "8" : "10") + 'px">' + esc(gross.slice(0, 4)) + "</text>";
    var farbe = form || FARBEN[k] ? "" : ' style="--wl-lg:' + farbeAus(k) + '"';
    var abzeichen = "";
    var kz = KETTEN_LOGO[kettenId];
    if (kz && kz !== gross) {
      abzeichen = '<span class="wl-kette wl-kette-' + esc(kettenId) + '" title="' + esc((kette(kettenId) || {}).name || "") + '"></span>';
    }
    return '<span class="' + klasse + '"' + farbe + ' aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="wl-lg-grund" cx="12" cy="12" r="12"/>' + inhalt + "</svg>" + abzeichen + "</span>";
  }
  function txStand(k, id) {
    if (k.art === "btc") {
      return holen(knotenFuer(k) + "/tx/" + encodeURIComponent(id) + "/status").then(function(r) {
        if (!r.ok) {
          throw new Error("Der Knoten antwortet mit " + r.status + ".");
        }
        return r.json();
      }).then(function(j) {
        if (!j || typeof j !== "object") {
          throw new Error("Die Antwort hat nicht die erwartete Form.");
        }
        return {
          bekannt: true,
          imBlock: j.confirmed === true,
          erfolg: j.confirmed === true ? true : null,
          block: typeof j.block_height === "number" ? j.block_height : null
        };
      });
    }
    return rpc(k, "eth_getTransactionReceipt", [ id ]).then(function(q) {
      if (!q) {
        return {
          bekannt: true,
          imBlock: false,
          erfolg: null,
          block: null
        };
      }
      return {
        bekannt: true,
        imBlock: true,
        erfolg: q.status === "0x1",
        block: q.blockNumber ? Number(BigInt(q.blockNumber)) : null
      };
    });
  }
  var stand = {
    woerter: null,
    pruefStellen: null,
    zurueckAnzahl: 12,
    guthaben: {},
    muenzen: {},
    senden: null,
    tokenNeu: null,
    tokenGefunden: null,
    seite: "uebersicht",
    preise: {},
    preisZeit: 0,
    serverTresor: void 0,
    serverTresorFehler: null,
    knotenKette: null,
    tresorLaeuft: false,
    letzteTx: null,
    serverTresorFehlerObj: null,
    serverTresorOhneFaktor: false,
    tresorRunde: 0,
    kontoTresor: null,
    kontoPwBestaetigt: false,
    adresseEgal: false,
    frei: null
  };
  function freiLeer() {
    return {
      fall: null,
      genauer: "",
      fehl: 0,
      sperreBis: 0,
      laeuft: false,
      wartet: null
    };
  }
  stand.frei = freiLeer();
  function view() {
    return document.getElementById("view");
  }
  function guthabenZelle(id) {
    var g = stand.guthaben[id];
    if (!g || g.stand === "laeuft") {
      return '<span class="wl-wert wl-laeuft">wird geholt …</span>';
    }
    if (g.stand === "fehler") {
      return '<span class="wl-wert wl-fehler" title="' + esc(g.grund || "") + '">nicht erreichbar</span>';
    }
    var b = betragText(g.wert, g.stellen, 8);
    if (!b) {
      return '<span class="wl-wert wl-fehler">unlesbar</span>';
    }
    return '<span class="wl-wert mono"' + (b.gekuerzt ? ' title="genau: ' + esc(b.voll) + '"' : "") + ">" + esc(b.text) + (b.gekuerzt ? '<span class="wl-gekuerzt">…</span>' : "") + "</span>";
  }
  function freigeschaltet() {
    if (!window.Api || !Api.enabled()) {
      return true;
    }
    if (!Api.loggedIn()) {
      return false;
    }
    var p = Api.profile;
    if (!p) {
      return false;
    }
    if (p.is_admin) {
      return true;
    }
    if (typeof p.wallet_frei === "undefined") {
      return !!p.verified;
    }
    return !!(p.verified && p.wallet_frei);
  }
  function zeigeGesperrt() {
    var w = laden();
    var pG = window.Api && Api.profile || null;
    var kontoFrei = !!(pG && pG.verified);
    view().innerHTML = UI.head("Noch nicht freigeschaltet", "Wallet", "") + (kontoFrei ? warumHtml("A2", {
      karte: true,
      zusatz: "Dein Konto ist frei; die Wallet schaltet der Admin einzeln frei."
    }) : '<div class="card wl-warn"><h3>Für dich ist die Wallet noch zu</h3><p class="sub">Dein Konto ist angelegt, aber noch nicht freigeschaltet. Eine Wallet gibt es erst danach, genau wie Post, Chat und Anrufe.</p><p class="sub">der Admin schaltet Konten von Hand frei. Bis dahin ist hier nichts zu tun, und es fehlt dir auch nichts: es liegt noch kein Geld irgendwo, auf das du nicht könntest.</p></div>') + (w ? '<div class="card"><h3>Auf diesem Gerät liegt trotzdem eine Wallet</h3><p class="sub">Sie ist von früher. <strong>Dein Geld ist nicht eingesperrt.</strong> Es liegt auf der Blockchain, nicht in dieser Seite, und mit deinen zwölf Wörtern kommst du in jeder anderen Wallet daran, etwa in MetaMask oder Electrum.</p><p class="sub">Die Wörter zeigt COMMONS nach dem Anlegen nie wieder an, auch hier nicht. Du brauchst sie von deinem Zettel.</p></div>' : "");
  }
  var WARUM_FUSS = "Niemand von COMMONS fragt je nach deinen zwölf Wörtern oder deinem Wallet-Passwort.";
  var NOCHMAL = {
    nochmal: true,
    text: "Noch einmal"
  };
  var WOERTER_KNOPF = {
    wl: "zurueck",
    text: "Zwölf Wörter einsetzen"
  };
  var WARUM = {
    K1: {
      ton: "info",
      kicker: "So kommst du an deine Wallet",
      titel: "Auf deinem Konto liegt keine Wallet",
      warum: "Auf diesem Gerät liegt noch keine Wallet, und auf deinem Konto liegt kein verschlossener Tresor. Darum geht es hier nicht mit einem Passwort.",
      schritte: [ "Ist deine Wallet woanders offen? Tippe dort in ihren Einstellungen auf „Tresor auf mein Konto legen“, dann hier auf „Noch einmal nachsehen“.", "Sonst setz hier deine zwölf Wörter ein. Noch nie eine Wallet gehabt? Leg unten eine neue an." ],
      knoepfe: [ WOERTER_KNOPF, {
        wl: "tresor-nachsehen",
        text: "Noch einmal nachsehen",
        art: "ghost"
      } ]
    },
    K2: {
      titel: "Die Bestätigung wurde abgebrochen",
      warum: "Bevor dein Tresor auf ein Gerät oder auf dein Konto darf, will COMMONS kurz sehen, dass du es bist. Das wurde abgebrochen, es ist nichts passiert.",
      schritte: [ "Tippe auf „Noch einmal“.", "Bestätige mit deinem Passkey (Face ID), dem Code vom Hauptgerät, einer Freigabe oder einem Reservecode.", "Danach geht es von selbst weiter." ],
      knoepfe: [ NOCHMAL ]
    },
    K3: {
      titel: "Die Freigabe ist nicht angekommen",
      warum: "Eine Freigabe erreicht nur ein Hauptgerät, das gerade in COMMONS angemeldet ist. Hast du dich dort abgemeldet, wartet niemand auf sie.",
      schritte: [ "Tippe unten und nimm im Blatt deinen Passkey (Face ID) oder einen Reservecode.", "Oder melde dich am Hauptgerät wieder an und frag dann noch einmal an." ],
      knoepfe: [ {
        nochmal: true,
        text: "Mit Passkey oder Reservecode bestätigen"
      } ]
    },
    K2b: {
      titel: "Auf deinem Hauptgerät abgelehnt",
      warum: "Auf deinem Hauptgerät wurde die Anfrage abgelehnt. Es wurde nichts geöffnet und nichts geändert.",
      schritte: [ "Warst du das versehentlich, frag noch einmal an.", "Warst du es nicht, tu nichts: dein Tresor bleibt zu." ],
      knoepfe: [ NOCHMAL ]
    },
    K4: {
      titel: "Der Tresor auf deinem Konto ist unvollständig",
      warum: "Zu deinem Schutz wird er nicht geöffnet. An deinem Geld ändert das nichts.",
      schritte: [ "Tippe auf „Zwölf Wörter einsetzen“ und vergib danach ein Passwort.", "Dann fragt COMMONS, ob der unbrauchbare Tresor auf deinem Konto ersetzt werden soll. Tippe dort ERSETZEN ein; danach liegt ein frischer auf deinem Konto." ],
      knoepfe: [ WOERTER_KNOPF ]
    },
    K5: {
      titel: "Der Tresor auf deinem Konto sieht ungewöhnlich aus",
      fuss: true,
      warum: "Er hat Einstellungen, die COMMONS nicht annimmt. Das kann ein Zeichen für eine Manipulation am Server sein, deshalb wird er nicht geöffnet.",
      schritte: [ "Gib dein Passwort hier nicht noch einmal ein.", "Setz deine zwölf Wörter ein. Danach fragt COMMONS, ob der Tresor auf dem Konto ersetzt werden soll; tippe dort ERSETZEN ein.", "Sag dem Admin Bescheid." ],
      knoepfe: [ WOERTER_KNOPF ]
    },
    K6: {
      titel: "Kurzer Aussetzer",
      warum: "Eben stand noch ein Tresor auf deinem Konto, jetzt kam keiner an. Das ist fast immer ein kurzer Aussetzer des Servers.",
      schritte: [ "Warte einen Moment.", "Tippe auf „Noch einmal“.", "Leg in der Zeit keine neue Wallet an." ],
      knoepfe: [ NOCHMAL ]
    },
    K7: {
      titel: "Zu oft in kurzer Zeit",
      warum: "Der Tresor wurde in kurzer Zeit zu oft abgeholt oder gesichert. Zum Schutz wartet COMMONS.",
      schritte: [ "Warte eine Minute.", "Tippe dann auf „Noch einmal“.", "Bleibt es, warte bis zu einer Stunde." ],
      knoepfe: [ NOCHMAL ]
    },
    K8: {
      titel: "Auf deinem Konto gilt noch dein bisheriges Passwort",
      warum: "Auf deinem Konto liegt deine Wallet noch mit dem bisherigen Passwort. Dein neues gilt bis jetzt nur auf diesem Gerät. Entscheide bitte jetzt, sonst braucht dein nächstes Gerät weiter das bisherige.",
      schritte: [ "Weißt du das bisherige noch: gib es unten ein und tippe „Prüfen und umstellen“. Dann gilt überall das neue.", "Weißt du es nicht mehr: „Ich weiß es nicht mehr“ ersetzt den Tresor auf dem Konto, nach einer Rückfrage.", "Lieber später: „Später“. Dann gilt am nächsten Gerät weiter das bisherige Passwort." ],
      knoepfe: [ {
        wl: "ka-alt",
        text: "Prüfen und umstellen"
      }, {
        wl: "ka-weissnicht",
        text: "Ich weiß es nicht mehr",
        art: "ghost"
      }, {
        wl: "ka-spaeter",
        text: "Später",
        art: "ghost"
      } ]
    },
    K9: {
      titel: "Der Server hat den Tresor nicht angenommen",
      warum: "Auf dem Server ging gerade etwas schief. Auf diesem Gerät ist alles gespeichert.",
      schritte: [ "Warte einen Moment.", "Tippe auf „Noch einmal“." ],
      knoepfe: [ NOCHMAL ]
    },
    A1: {
      titel: "Zuerst Zwei-Faktor einrichten",
      warum: "Für die Wallet ist Zwei-Faktor Pflicht. Erst damit sieht COMMONS nach, ob auf deinem Konto schon eine Wallet liegt.",
      schritte: [ "Im Profil Zwei-Faktor einrichten. Das dauert zwei Minuten.", "Komm danach zurück in die Wallet.", "Leg bis dahin keine neue an; „Neue Wallet anlegen“ ist solange gesperrt." ],
      knoepfe: [ {
        action: "zf-hin",
        text: "Zwei-Faktor einrichten"
      } ]
    },
    A2: {
      titel: "Die Wallet ist für dich noch zu",
      warum: "Die Wallet ist für dein Konto noch nicht freigeschaltet.",
      schritte: [ "Bitte den Admin, sie freizuschalten.", "Lade danach neu." ],
      knoepfe: [ {
        wl: "neu-laden",
        text: "Neu laden"
      } ]
    },
    A3: {
      titel: "Du wurdest abgemeldet",
      warum: "Das passiert, wenn du dich auf demselben Gerät in einem anderen Browser oder in der App neu anmeldest, oder wenn dich ein anderes Gerät abgemeldet hat.",
      schritte: [ "Melde dich mit deinem Zugangscode neu an.", "Öffne die Wallet; was hier gespeichert war, ist noch da." ],
      knoepfe: [ {
        wl: "neu-laden",
        text: "Zur Anmeldung"
      } ]
    },
    A5: {
      titel: "Hier geht gerade keine Bestätigung",
      warum: "Auf diesem Gerät geht gerade keiner deiner Bestätigungswege. Dein Passkey (Face ID) geht zum Beispiel in der iPhone-App nicht, nur in COMMONS vom Home-Bildschirm oder im Browser.",
      schritte: [ "Öffne COMMONS vom Home-Bildschirm oder in Safari und schalte die Wallet dort frei.", "Oder setz hier deine zwölf Wörter ein; dafür braucht es keine Bestätigung.", "Damit es künftig auch hier geht: richte im Profil unter Zwei-Faktor einen zweiten Weg ein (Freigabe vom Hauptgerät oder Reservecodes)." ],
      knoepfe: [ WOERTER_KNOPF, {
        action: "zf-hin",
        text: "Zwei-Faktor im Profil",
        art: "ghost"
      } ]
    },
    A4: {
      titel: "Nicht angemeldet",
      warum: "Dafür musst du in COMMONS angemeldet sein.",
      schritte: [ "Melde dich an.", "Versuch es dann noch einmal." ],
      knoepfe: [ {
        wl: "neu-laden",
        text: "Zur Anmeldung"
      } ]
    },
    P1: {
      titel: "Das Passwort passt nicht",
      warum: "Mit diesem Passwort geht der Tresor auf deinem Konto nicht auf. Gemeint ist dein Wallet-Passwort, nicht dein COMMONS-Zugangscode.",
      schritte: [ "Prüf Groß- und Kleinschreibung.", "Hast du die Wallet an einem anderen Gerät mit den zwölf Wörtern neu eingerichtet und dort ein neues Passwort gesetzt? Dann gilt hier noch dein ALTES Passwort, bis du es dort auch für den Tresor auf dem Konto umgestellt hast.", "Weißt du keines mehr: richte die Wallet hier mit deinen zwölf Wörtern ein." ],
      knoepfe: [ {
        nochmal: true,
        text: "Altes Passwort versuchen"
      }, {
        wl: "zurueck",
        text: "Mit 12 Wörtern einrichten",
        art: "ghost"
      } ]
    },
    P2: {
      titel: "Kurz warten",
      warum: "Das Passwort war mehrmals hintereinander falsch. Zum Schutz wartet COMMONS kurz.",
      schritte: [ "Warte, bis die Zeit auf dem Knopf abgelaufen ist.", "Oder nimm deine zwölf Wörter." ],
      knoepfe: [ {
        wl: "zurueck",
        text: "Mit den zwölf Wörtern",
        art: "ghost"
      } ]
    },
    P3: {
      titel: "Das Passwort ist zu kurz",
      warum: "Weil der Tresor auf deinem Konto liegt, braucht er ein langes Passwort: mindestens 12 Zeichen. Ohne das Häkchen reichen 8.",
      schritte: [ "Wähl ein längeres Passwort; ein kurzer Satz geht gut.", "Tipp es in beide Felder gleich ein." ],
      knoepfe: []
    },
    P3b: {
      titel: "Das Passwort ist zu kurz für das Konto",
      warum: "Ein Tresor auf dem Server lässt sich in Ruhe durchprobieren, wenn jemand die Datenbank stiehlt. Darum braucht er ein Passwort mit mindestens 12 Zeichen.",
      schritte: [ "Tippe auf „Längeres Passwort setzen“.", "Gib dein jetziges Passwort und ein neues mit mindestens 12 Zeichen ein; ein kurzer Satz geht gut.", "Danach legt COMMONS den Tresor gleich auf dein Konto." ],
      knoepfe: [ {
        wl: "pw-aendern-hoch",
        text: "Längeres Passwort setzen"
      } ]
    },
    P3k: {
      titel: "Dein neues Passwort gilt nur auf diesem Gerät",
      warum: "Für den Tresor auf deinem Konto braucht es mindestens 12 Zeichen: auf dem Server ließe er sich in Ruhe durchprobieren, wenn jemand die Datenbank stiehlt. Darum wurde auf deinem Konto nichts geändert.",
      schritte: [ "Willst du überall ein Passwort: tippe „Längeres Passwort setzen“ und nimm mindestens 12 Zeichen; danach stellt COMMONS den Tresor auf dem Konto um.", "Sonst gilt auf deinem Konto weiter das Passwort, mit dem der Tresor dort verschlossen ist." ],
      knoepfe: [ {
        wl: "pw-aendern-hoch",
        text: "Längeres Passwort setzen"
      }, {
        wl: "ka-zu",
        text: "So lassen",
        art: "ghost"
      } ]
    },
    P4: {
      titel: "Im Tresor liegt keine gültige Wallet",
      warum: "Der Tresor ließ sich öffnen, enthält aber keine gültige Wallet.",
      schritte: [ "Tippe auf „Zwölf Wörter einsetzen“ und vergib danach ein Passwort.", "Dann fragt COMMONS, ob der Tresor auf deinem Konto ersetzt werden soll. Tippe dort ERSETZEN ein; danach liegt ein frischer auf deinem Konto." ],
      knoepfe: [ WOERTER_KNOPF ]
    },
    W5: {
      titel: "Eine andere Wallet als die verknüpfte",
      warum: "Diese Wörter ergeben eine andere Wallet als die, die mit deinem Konto verknüpft ist.",
      schritte: [ "Ist es der richtige Zettel? Vergleich Feld für Feld.", "Liegt dein Tresor auf dem Konto, schalt die Wallet lieber mit deinem Passwort frei.", "Willst du wirklich diese andere, tippe auf „Trotzdem weiter“." ],
      knoepfe: [ {
        wl: "w5-anders",
        text: "Andere Wörter eingeben"
      }, {
        wl: "w5-trotzdem",
        text: "Trotzdem weiter",
        art: "ghost"
      } ]
    },
    W5b: {
      titel: "Der Tresor ergibt eine andere Adresse",
      fuss: true,
      warum: "Der Tresor auf deinem Konto ergibt eine andere Adresse als die, die mit deinem Konto verknüpft ist.",
      schritte: [ "Hast du deine Wallet neu aufgesetzt und danach nicht neu verknüpft? Dann ist das harmlos.", "Sonst öffne sie nicht und sag dem Admin Bescheid." ],
      knoepfe: [ {
        wl: "w5b-nein",
        text: "Nicht öffnen"
      }, {
        wl: "w5b-trotzdem",
        text: "Trotzdem öffnen",
        art: "ghost"
      } ]
    },
    W6: {
      titel: "Auf deinem Konto liegt eine andere Wallet",
      warum: "Auf deinem Konto liegt eine andere Wallet als die auf diesem Gerät. Es wird nichts ersetzt.",
      schritte: [ "Prüf, welche du willst.", "Ersetzen geht nur ausdrücklich: in den Einstellungen der Wallet den Tresor vom Konto entfernen und neu hinlegen." ],
      knoepfe: [ {
        wl: "ka-zu",
        text: "So lassen"
      } ]
    },
    W6n: {
      titel: "Auf deinem Konto liegt schon eine andere Wallet",
      warum: "Auf deinem Konto liegt der Tresor einer anderen Wallet. Diese neue bleibt nur auf diesem Gerät; es wird nichts ersetzt.",
      schritte: [ "Deine neue Wallet ist auf diesem Gerät gespeichert.", "Am nächsten Gerät öffnet dein Passwort weiter die Wallet auf dem Konto, nicht diese neue.", "Soll stattdessen die neue aufs Konto: in den Einstellungen der Wallet den Tresor vom Konto entfernen (mit Prüfung) und neu hinlegen." ],
      knoepfe: [ {
        wl: "ka-zu",
        text: "Verstanden"
      } ]
    },
    W7: {
      titel: "Tresor auf dem Konto ersetzen?",
      warum: "Ohne dein bisheriges Passwort kann COMMONS den Tresor auf deinem Konto nicht prüfen. Ersetzt du ihn, ist diese Kopie weg. Gehört sie zu einer anderen Wallet, hilft dann nur deren Zettel.",
      schritte: [ "Ersetz ihn nur, wenn du sicher bist, dass es dieselbe Wallet ist oder du die andere nicht mehr brauchst.", "Tippe ERSETZEN ein." ],
      knoepfe: [ {
        wl: "ka-ersetzen",
        text: "Ersetzen",
        art: "danger"
      }, {
        wl: "ka-zu",
        text: "Abbrechen",
        art: "ghost"
      } ]
    },
    W8: {
      titel: "Das Einrichten wurde unterbrochen",
      warum: "Es ging zu Ende, bevor die Wallet gespeichert war, zum Beispiel weil das Blatt zuging oder das iPhone COMMONS im Hintergrund neu geladen hat. Deine Wörter werden aus Sicherheitsgründen nie zwischengespeichert.",
      schritte: [ "Leg deinen Zettel bereit, damit du nicht in eine andere App wechseln musst.", "Setz die zwölf Wörter ein und tippe in einem Zug bis „Wallet anlegen“." ],
      knoepfe: [ WOERTER_KNOPF, {
        wl: "w8-weg",
        text: "Ausblenden",
        art: "ghost"
      } ]
    },
    W9: {
      titel: "Das Verschlüsseln hat nicht geklappt",
      warum: "Das ging auf diesem Gerät gerade nicht, meist weil zu wenig Arbeitsspeicher frei ist.",
      schritte: [ "Schließ andere Apps.", "Tippe noch einmal auf den Knopf unten; deine Eingaben sind noch da." ],
      knoepfe: []
    },
    S2: {
      titel: "Ein Teil der Wallet fehlt",
      warum: "Die Verschlüsselung der Wallet ist nicht geladen. An deinem Geld ändert das nichts: es liegt auf der Blockchain, nicht in dieser Seite.",
      schritte: [ "Prüf die Verbindung.", "Lade neu.", "Hilft das nicht, schließ COMMONS ganz und öffne es wieder." ],
      knoepfe: [ {
        wl: "neu-laden",
        text: "Neu laden"
      } ]
    },
    S3: {
      titel: "Hier kann gerade keine Wallet liegen",
      warum: "Dieser Browser lässt COMMONS gerade nichts dauerhaft speichern (privates Fenster, gesperrte Website-Daten oder voller Speicher).",
      schritte: [ "Nimm ein normales Fenster oder erlaube Website-Daten für COMMONS.", "Oder öffne COMMONS vom Home-Bildschirm.", "Ist der Speicher voll, mach Platz und prüf noch einmal." ],
      knoepfe: [ {
        wl: "speicher-pruefen",
        text: "Noch einmal prüfen"
      } ]
    },
    S4: {
      titel: "Dieser Browser gibt die Verschlüsselung nicht her",
      warum: "Eine Wallet braucht die eingebaute Verschlüsselung des Browsers, und die gibt es nur auf einer sicheren Seite (Adresse mit Schloss). Auf einer unsicheren Seite wird hier absichtlich nichts angelegt: die Wörter lägen sonst ungeschützt da.",
      schritte: [ "Tippe auf „Sicher öffnen“. COMMONS öffnet sich dann über die Adresse mit Schloss.", "Geht es dann immer noch nicht, nimm einen aktuellen Browser." ],
      knoepfe: [ {
        wl: "sicher-oeffnen",
        text: "Sicher öffnen"
      } ]
    },
    S5: {
      titel: "Der Server ist gerade nicht erreichbar",
      warum: "COMMONS erreicht den Server gerade nicht. Das heißt NICHT, dass auf deinem Konto nichts liegt.",
      schritte: [ "Prüf WLAN oder Mobilfunk.", "Tippe auf „Noch einmal“.", "Leg bis dahin keine neue Wallet an." ],
      knoepfe: [ NOCHMAL ]
    },
    S6: {
      titel: "COMMONS auf dem Server ist noch nicht auf dem neuen Stand",
      warum: "Die App ist schon neuer als COMMONS auf dem Server; diese Funktion kennt der Server noch nicht. Das ist kein Fehler von dir, und an deinem Geld ändert es nichts.",
      schritte: [ "Sag dem Admin: „Der Server von COMMONS muss neu veröffentlicht werden.“", "Tippe danach auf „Noch einmal“." ],
      knoepfe: [ NOCHMAL ]
    },
    H1: {
      ton: "info",
      kicker: "Zu deinem Schutz",
      titel: "Die Wörter wurden gelöscht",
      warum: "Zu deinem Schutz wurden die Wörter gelöscht, als COMMONS im Hintergrund war. Es wurde nichts gespeichert und nichts geändert.",
      schritte: [ "Gib sie noch einmal ein. Am schnellsten: alle zwölf auf einmal in das erste Feld einfügen.", "Bleib danach in COMMONS, bis du fertig bist." ],
      knoepfe: [ WOERTER_KNOPF ]
    },
    H1n: {
      ton: "info",
      kicker: "Zu deinem Schutz",
      titel: "Die neuen Wörter wurden verworfen",
      warum: "Zu deinem Schutz wurden die Wörter gelöscht, als COMMONS im Hintergrund war. Die Wallet war noch nicht angelegt; es ist nichts gespeichert.",
      schritte: [ "Streich die Wörter von eben auf deinem Zettel durch; sie gehören zu keiner Wallet.", "Leg die Wallet noch einmal an. Du bekommst neue Wörter.", "Bleib dabei in COMMONS, bis „Wallet angelegt“ erscheint." ],
      knoepfe: [ {
        wl: "neu",
        text: "Neue Wallet anlegen"
      } ]
    },
    H2: {
      ton: "info",
      kicker: "Zu deinem Schutz",
      titel: "Der Abgleich mit dem Konto ist angehalten",
      warum: "Zu deinem Schutz wurde dein Passwort aus dem Speicher genommen, als COMMONS im Hintergrund war. Auf diesem Gerät ist alles gespeichert; auf deinem Konto wurde nichts geändert.",
      schritte: [ "Tippe auf „Mit dem Konto abgleichen“.", "Gib dort das Wallet-Passwort dieses Geräts ein." ],
      knoepfe: [ {
        wl: "tresor-hoch",
        text: "Mit dem Konto abgleichen"
      }, {
        wl: "ka-zu",
        text: "Später",
        art: "ghost"
      } ]
    },
    W5c: {
      titel: "Die Adresse ließ sich gerade nicht vergleichen",
      fuss: true,
      warum: "Beim Freischalten vergleicht COMMONS die Wallet im Tresor mit der Adresse, die mit deinem Konto verknüpft ist. Diese Frage kam gerade nicht durch; darum ist die Wallet noch nicht geöffnet.",
      schritte: [ "Tippe auf „Noch einmal vergleichen“.", "Geht es weiter nicht und bist du sicher, dass es deine Wallet ist: „Trotzdem öffnen“. Prüf danach unter Empfangen, ob die Adresse deine ist." ],
      knoepfe: [ {
        wl: "w5c-nochmal",
        text: "Noch einmal vergleichen"
      }, {
        wl: "w5b-trotzdem",
        text: "Trotzdem öffnen",
        art: "ghost"
      } ]
    },
    N1: {
      titel: "Der Gesamtwert lässt sich gerade nicht rechnen",
      warum: "Kurse oder Bestände sind gerade nicht erreichbar. An deinem Geld ändert das nichts: es liegt auf der Blockchain, nicht in dieser Seite.",
      schritte: [ "Prüf WLAN oder Mobilfunk.", "Tippe auf „Neu holen“." ],
      knoepfe: [ {
        wl: "frisch",
        text: "Neu holen"
      } ]
    },
    U1: {
      titel: "Das hat nicht geklappt",
      fuss: true,
      warum: "Dabei ist etwas schiefgegangen, das COMMONS nicht genauer einordnen kann.",
      schritte: [ "Tippe auf „Noch einmal“.", "Lade neu.", "Bleibt es, schick dem Admin den Satz unter „Genauer“, nie deine Wörter oder dein Passwort." ],
      knoepfe: [ NOCHMAL ]
    }
  };
  function warumKnopf(k, opt, erster) {
    var wl = k.nochmal ? opt.nochmal || "tresor-nachsehen" : k.wl;
    var klasse = "btn" + (k.art === "ghost" ? " btn-ghost" : k.art === "danger" ? " btn-danger" : erster ? "" : " btn-ghost");
    return '<button type="button" class="' + klasse + '"' + (k.action ? ' data-action="' + esc(k.action) + '"' : ' data-wl="' + esc(wl) + '"') + ">" + esc(k.text) + "</button>";
  }
  function warumHtml(fall, opt) {
    opt = opt || {};
    var f = WARUM[fall] || WARUM.U1;
    var knoepfe = opt.knoepfe || f.knoepfe || [];
    var schritte = (opt.vorne || []).concat(opt.schritte || f.schritte);
    var html = '<div class="wl-warum wl-warum-' + (f.ton || "warn") + '" role="status" data-fall="' + esc(fall) + '"' + (opt.id ? ' id="' + esc(opt.id) + '"' : "") + '><p class="wl-warum-kicker">' + esc(f.kicker || "Warum es nicht geht") + "</p><h3>" + esc(f.titel) + '</h3><p class="sub">' + esc(opt.warum || f.warum) + "</p>" + (opt.zusatz ? '<p class="sub">' + esc(opt.zusatz) + "</p>" : "") + (schritte.length ? '<ol class="wl-warum-schritte">' + schritte.map(function(s) {
      return "<li>" + esc(s) + "</li>";
    }).join("") + "</ol>" : "") + (opt.mitte || "") + (knoepfe.length ? '<div class="btn-row">' + knoepfe.map(function(k, i) {
      return warumKnopf(k, opt, i === 0);
    }).join("") + "</div>" : "") + (opt.genauer ? '<p class="sub wl-warum-genauer">Genauer: ' + esc(opt.genauer) + "</p>" : "") + (f.fuss ? '<p class="sub wl-warum-fuss">' + esc(WARUM_FUSS) + "</p>" : "") + "</div>";
    return opt.karte ? '<div class="card wl-warum-karte">' + html + "</div>" : html;
  }
  function fehlerFall(e, ort) {
    if (!e) {
      return "U1";
    }
    var text = String(e.message || "");
    if (e.fall && WARUM[e.fall]) {
      return e.fall;
    }
    if (e.abgebrochen) {
      return e.grund === "abgelaufen" ? "K3" : e.grund === "abgelehnt" ? "K2b" : e.grund === "keinweg" ? "A5" : e.grund === "abgemeldet" ? "A3" : "K2";
    }
    if (e.name === "OperationError") {
      return "P1";
    }
    if (e.name === "QuotaExceededError" || e.name === "SecurityError" || e.code === 22) {
      return "S3";
    }
    if (e.status === 401) {
      return "A3";
    }
    if (e.faktor === "einrichten") {
      return "A1";
    }
    if (e.status === 429) {
      return "K7";
    }
    if (e.status === 409) {
      return "K8";
    }
    if (e.status === 403 && /freigeschaltet/i.test(text)) {
      return "A2";
    }
    if (e.netz) {
      return "S5";
    }
    if (e.status >= 500) {
      return ort === "sichern" ? "K9" : "S5";
    }
    if (e.status === 404 && /kennt der Server noch nicht/.test(text)) {
      return "S6";
    }
    if (/Krypto-Datei/.test(text)) {
      return "S2";
    }
    if (/angemeldet sein/.test(text)) {
      return "A4";
    }
    return "U1";
  }
  function warumIn(box, html) {
    if (!box) {
      return;
    }
    box.innerHTML = html;
    try {
      if (html && box.scrollIntoView) {
        box.scrollIntoView({
          block: "nearest"
        });
      }
    } catch (e) {}
  }
  function fehlerGenauer(fall, e) {
    return (fall === "U1" || fall === "S2") && e && e.message ? String(e.message) : "";
  }
  function rollerVon(el) {
    var n = el ? el.parentElement : null;
    while (n && n !== document.body && n !== document.documentElement) {
      var cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) {
        return n;
      }
      n = n.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }
  function sichtGrenzen(el) {
    var oben = 0, unten = window.innerHeight;
    var blatt = el.closest ? el.closest(".sheet-card") : null;
    if (blatt) {
      var br = blatt.getBoundingClientRect();
      oben = Math.max(0, br.top);
      unten = Math.min(unten, br.bottom);
    } else {
      var tb = document.querySelector(".topbar");
      if (tb) {
        var tp = getComputedStyle(tb).position;
        var tr = tb.getBoundingClientRect();
        if ((tp === "fixed" || tp === "sticky") && tr.height > 0 && tr.bottom > 0) {
          oben = tr.bottom;
        }
      }
      var leiste = document.querySelector(".tabbar");
      if (leiste) {
        var lr = leiste.getBoundingClientRect();
        if (lr.height > 0 && lr.top < unten && getComputedStyle(leiste).display !== "none") {
          unten = Math.min(unten, lr.top);
        }
      }
    }
    var vv = window.visualViewport;
    if (vv && vv.height > 0) {
      oben = Math.max(oben, vv.offsetTop || 0);
      unten = Math.min(unten, (vv.offsetTop || 0) + vv.height);
    }
    return {
      oben: oben + 8,
      unten: unten - 8
    };
  }
  function karteInsBild(el, mitNehmen) {
    if (!el || !el.getBoundingClientRect) {
      return;
    }
    try {
      var g = sichtGrenzen(el);
      var r = el.getBoundingClientRect();
      var start = r.top;
      if (mitNehmen && mitNehmen.getBoundingClientRect) {
        var m = mitNehmen.getBoundingClientRect();
        if (m.height > 0 && r.bottom - m.top <= g.unten - g.oben) {
          start = Math.min(start, m.top);
        }
      }
      var weg = 0;
      if (r.bottom > g.unten) {
        weg = Math.min(r.bottom - g.unten, start - g.oben);
      } else if (start < g.oben) {
        weg = start - g.oben;
      }
      if (Math.abs(weg) < 1) {
        return;
      }
      var roller = rollerVon(el);
      if (roller === document.scrollingElement || roller === document.documentElement) {
        window.scrollBy(0, weg);
      } else {
        roller.scrollTop += weg;
      }
    } catch (e) {}
  }
  function iosSpeicherArt() {
    try {
      var ua = navigator.userAgent || "";
      var ios = /iPhone|iPad|iPod/i.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
      if (!ios) {
        return "";
      }
      if (window.Api && Api.huelle && Api.huelle.da) {
        return "app";
      }
      var st = navigator.standalone === true;
      try {
        st = st || !!window.matchMedia && window.matchMedia("(display-mode: standalone)").matches;
      } catch (e) {}
      return st ? "home" : "browser";
    } catch (e) {
      return "";
    }
  }
  var IOS_SPEICHER = {
    home: "Liegt deine Wallet auf diesem iPhone in Safari oder DuckDuckGo? COMMONS vom Home-Bildschirm hat einen eigenen Speicher und sieht sie hier nicht.",
    browser: "Liegt deine Wallet auf diesem iPhone in COMMONS vom Home-Bildschirm, in der COMMONS-App oder in einem anderen Browser? Jeder davon hat einen eigenen Speicher; hier siehst du sie nicht.",
    app: "Liegt deine Wallet auf diesem iPhone in Safari, DuckDuckGo oder COMMONS vom Home-Bildschirm? Die COMMONS-App hat einen eigenen Speicher und sieht sie hier nicht."
  };
  var IOS_SPEICHER_KURZ = {
    home: "Auf dem iPhone heißt „auf diesem Gerät“ hier: in COMMONS vom Home-Bildschirm. Safari und DuckDuckGo haben einen eigenen Speicher; eine Wallet dort siehst du hier nicht.",
    browser: "Auf dem iPhone heißt „auf diesem Gerät“ hier: in diesem Browser. COMMONS vom Home-Bildschirm und die COMMONS-App haben einen eigenen Speicher; eine Wallet dort siehst du hier nicht.",
    app: "Auf dem iPhone heißt „auf diesem Gerät“ hier: in der COMMONS-App. Safari, DuckDuckGo und COMMONS vom Home-Bildschirm haben einen eigenen Speicher; eine Wallet dort siehst du hier nicht."
  };
  function iosSpeicherSatz(kurz) {
    return (kurz ? IOS_SPEICHER_KURZ : IOS_SPEICHER)[iosSpeicherArt()] || "";
  }
  function speicherGeht() {
    try {
      var k = "commons.wallet.probe";
      localStorage.setItem(k, "1");
      var ja = localStorage.getItem(k) === "1";
      localStorage.removeItem(k);
      return ja;
    } catch (e) {
      return false;
    }
  }
  var EINRICHTEN_KEY = "commons.wallet.einrichten.v1";
  function einrichtenMarkeSetzen(schritt) {
    try {
      localStorage.setItem(EINRICHTEN_KEY, JSON.stringify({
        um: Date.now(),
        schritt: String(schritt || "")
      }));
    } catch (e) {}
  }
  function einrichtenMarkeWeg() {
    try {
      localStorage.removeItem(EINRICHTEN_KEY);
    } catch (e) {}
  }
  function einrichtenMarke() {
    try {
      var m = JSON.parse(localStorage.getItem(EINRICHTEN_KEY) || "null");
      var alter = m && typeof m.um === "number" ? Date.now() - m.um : -1;
      return alter >= 0 && alter < 36e5 ? m : null;
    } catch (e) {
      return null;
    }
  }
  function tresorOhneFaktorHtml() {
    return '<p class="sub"><strong>Für die Wallet ist Zwei-Faktor Pflicht.</strong> Erst damit sieht COMMONS nach, ob auf deinem Konto schon eine Wallet liegt. Das Einrichten dauert zwei Minuten.</p><div class="btn-row"><button type="button" class="btn" data-action="zf-hin">Zwei-Faktor einrichten</button></div>';
  }
  function freischaltKarte() {
    var f = stand.frei;
    var rest = Math.max(0, Math.ceil((f.sperreBis - Date.now()) / 1e3));
    var warum = freiWarumHtml();
    if (rest > 0) {
      setTimeout(freiUhrStarten, 0);
    }
    return '<form class="card wl-frei" data-wl-form="freischalten" method="post" novalidate><h3>Wallet auf diesem Gerät freischalten</h3><p class="sub">Deine Wallet liegt verschlossen auf deinem Konto. Gib dein Wallet-Passwort ein; geöffnet wird sie hier auf diesem Gerät, dein Passwort geht nirgendwohin.</p>' + (iosSpeicherArt() ? '<p class="sub wl-frei-fuss">' + esc(iosSpeicherSatz(true)) + "</p>" : "") + '<label class="wl-pruef"><span class="pk-label">Dein Wallet-Passwort</span><input type="password" class="wl-feld" id="wl-frei-pw" name="wallet-passwort" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"></label><p class="sub wl-msg" id="wl-frei-msg" role="status"></p><div id="wl-frei-warum" tabindex="-1" aria-live="polite">' + warum + '</div><div class="btn-row"><button type="submit" class="btn" data-wl="freischalten" aria-describedby="wl-frei-warum"' + (rest > 0 || f.fall === "K4" || f.fall === "K5" ? " disabled" : "") + ">" + (rest > 0 ? "Noch " + rest + " s" : "Freischalten") + '</button><button type="button" class="btn btn-ghost" data-wl="pw-vergessen">Passwort vergessen?</button></div><p class="sub wl-frei-fuss">Ist die Anmeldung schon etwas her, fragt COMMONS einmal kurz nach deinem zweiten Faktor. Der allein öffnet nichts: ohne dein Passwort bleibt der Tresor zu.</p></form>';
  }
  function freiFeldAktiv() {
    var f = document.getElementById("wl-frei-pw");
    return !!(f && document.activeElement === f);
  }
  var FREI_LEER_NACH = 6e4;
  var freiLeerWecker = null;
  function feldZu(f) {
    f.value = "";
    if (f.getAttribute("data-auge") === "auf") {
      var h = f.parentNode;
      var k = h && h.querySelector ? h.querySelector(".pw-auge") : null;
      if (k) {
        k.click();
      } else {
        try {
          f.type = "password";
        } catch (e) {}
      }
    }
  }
  function freiFeldLeeren() {
    clearTimeout(freiLeerWecker);
    freiLeerWecker = null;
    var felder = document.querySelectorAll("#wl-frei-pw");
    for (var i = 0; i < felder.length; i++) {
      feldZu(felder[i]);
    }
  }
  function freiFeldBaldLeeren() {
    clearTimeout(freiLeerWecker);
    freiLeerWecker = setTimeout(function() {
      freiLeerWecker = null;
      var f = document.querySelector(".wl-frei #wl-frei-pw");
      if (f && f.value) {
        feldZu(f);
      }
    }, FREI_LEER_NACH);
  }
  function freiWarumZeigen() {
    var box = document.getElementById("wl-frei-warum");
    var karte = box ? box.querySelector(".wl-warum") : null;
    if (!karte) {
      return;
    }
    var feld = document.getElementById("wl-frei-pw");
    var handy = false;
    try {
      handy = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    } catch (e) {
      handy = false;
    }
    if (handy) {
      if (feld && document.activeElement === feld) {
        feld.blur();
      }
      try {
        box.focus({
          preventScroll: true
        });
      } catch (e) {}
    }
    var insBild = function() {
      var k = document.querySelector("#wl-frei-warum .wl-warum");
      if (!k) {
        return;
      }
      var reihe = document.querySelector(".wl-frei #wl-frei-warum + .btn-row");
      if (reihe && Date.now() < stand.frei.sperreBis) {
        karteInsBild(reihe, k);
      } else {
        karteInsBild(k, document.querySelector(".wl-frei .wl-pruef"));
      }
    };
    insBild();
    setTimeout(insBild, 450);
    var vv = window.visualViewport;
    var ziel = vv || window;
    var nachTastatur = function() {
      insBild();
    };
    try {
      ziel.addEventListener("resize", nachTastatur);
      setTimeout(function() {
        try {
          ziel.removeEventListener("resize", nachTastatur);
        } catch (e) {}
      }, 2500);
    } catch (e) {}
  }
  function markeHintergrund(m) {
    return !!(m && /^hg/.test(String(m.schritt || "")));
  }
  function zeigeLeer() {
    var angemeldet = !!(window.Api && Api.enabled() && Api.loggedIn());
    var wasKann = '<div class="card wl-warn"><h3>Was diese Wallet kann</h3><p class="sub"><strong>Empfangen und senden.</strong> Bitcoin, Ethereum, Base, Arbitrum, Polygon, BNB Smart Chain, dazu USDT, USDC und DAI.</p><p class="sub"><strong>Senden schaltest du ausdrücklich frei.</strong> Fang danach mit einem kleinen Betrag an.</p><p class="sub">Eine Wallet in einer Webseite ist bequemer und schwächer als ein Ledger oder Trezor. Leg hier nicht mehr hinein, als du im Geldbeutel trägst.</p></div>';
    if (!speicherGeht()) {
      view().innerHTML = UI.head("Nur auf diesem Gerät", "Wallet", "") + warumHtml("S3", {
        karte: true
      }) + wasKann;
      return;
    }
    var oben = "";
    var st = stand.serverTresor;
    var ohneFaktor = !!(stand.serverTresorFehler && stand.serverTresorOhneFaktor);
    var nachsehen = angemeldet && st === void 0 && !stand.serverTresorFehler;
    var tresorDa = !!st && !stand.serverTresorFehler;
    var marke = einrichtenMarke();
    var w8 = !!marke && !UI.sheetOpen();
    var hgNeu = w8 && markeHintergrund(marke) && marke.schritt === "hg-neu";
    if (w8 && markeHintergrund(marke)) {
      var sperrH = nachsehen || ohneFaktor || angemeldet && !!stand.serverTresorFehler;
      oben += warumHtml(hgNeu ? "H1n" : "H1", {
        karte: true,
        knoepfe: (hgNeu && sperrH ? [] : hgNeu ? WARUM.H1n.knoepfe : WARUM.H1.knoepfe).concat([ {
          wl: "w8-weg",
          text: "Ausblenden",
          art: "ghost"
        } ])
      });
    } else if (w8) {
      oben += warumHtml("W8", {
        karte: true
      });
    }
    var woerterOben = w8 && !hgNeu;
    var fSt = null;
    var k1Da = false;
    if (ohneFaktor) {
      oben += warumHtml("A1", {
        karte: true,
        id: "wl-neu-a1"
      });
    } else if (stand.serverTresorFehler) {
      var eSt = stand.serverTresorFehlerObj || {
        message: stand.serverTresorFehler
      };
      fSt = fehlerFall(eSt, "stand");
      oben += warumHtml(fSt, {
        karte: true,
        nochmal: "tresor-nachsehen",
        genauer: fehlerGenauer(fSt, eSt)
      });
    } else if (nachsehen) {
      oben += '<div class="card"><p class="sub wl-laeuft">Es wird nachgesehen, ob auf deinem Konto eine Wallet liegt …</p></div>';
    } else if (tresorDa) {
      oben += freischaltKarte();
    } else if (angemeldet) {
      var iosK1 = iosSpeicherSatz();
      k1Da = true;
      oben += warumHtml("K1", {
        karte: true,
        vorne: iosK1 ? [ iosK1 ] : void 0,
        knoepfe: w8 && !hgNeu ? [ {
          wl: "tresor-nachsehen",
          text: "Noch einmal nachsehen",
          art: "ghost"
        } ] : void 0
      });
      woerterOben = true;
    }
    var neuGesperrt = nachsehen || ohneFaktor || angemeldet && !!stand.serverTresorFehler;
    var anlegen;
    if (tresorDa) {
      anlegen = '<div class="card wl-andere"><h3>Andere Wege</h3><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="zurueck">Zwölf Wörter einsetzen</button></div><p class="sub">Eine neue Wallet nur, wenn du wirklich eine zweite willst; sie passt nicht zum Tresor auf deinem Konto.</p><div class="btn-row"><button type="button" class="btn btn-ghost btn-small" data-wl="neu">Neue Wallet anlegen</button></div></div>';
    } else {
      anlegen = '<div class="card"><h3>Noch keine Wallet auf diesem Gerät</h3>' + (iosSpeicherArt() && !k1Da ? '<p class="sub">' + esc(iosSpeicherSatz(true)) + "</p>" : "") + '<p class="sub">Eine Wallet sind zwölf Wörter. Wer sie hat, hat das Geld. Sie werden hier in deinem Browser erzeugt und verlassen dieses Gerät nicht. COMMONS kennt sie nicht, der Server kennt sie nicht, und niemand kann sie dir zurückgeben.</p><div class="btn-row"><button type="button" class="btn' + (hgNeu && !neuGesperrt ? " btn-ghost" : "") + '" data-wl="neu"' + (neuGesperrt ? ' disabled aria-describedby="' + (ohneFaktor ? "wl-neu-a1" : "wl-neu-grund") + '"' : "") + ">Neue Wallet anlegen</button>" + (woerterOben ? "" : '<button type="button" class="btn btn-ghost" data-wl="zurueck">Zwölf Wörter einsetzen</button>') + "</div>" + (neuGesperrt && !ohneFaktor ? '<p class="sub" id="wl-neu-grund">„Neue Wallet anlegen“ geht, sobald feststeht, ob auf deinem Konto schon eine liegt.</p>' : "") + "</div>";
    }
    view().innerHTML = UI.head("Nur auf diesem Gerät", "Wallet", "") + oben + anlegen + wasKann;
  }
  function kopf(titel, unter) {
    return '<div class="wl-kopf"><button type="button" class="wl-burger" data-wl="menue" aria-label="Menü öffnen"><span></span><span></span><span></span></button><div class="wl-kopf-text"><div class="kicker">' + esc(unter) + '</div><h1 class="page-title">' + esc(titel) + '</h1></div><button type="button" class="wl-rund" data-wl="frisch" aria-label="Neu holen" title="Neu holen"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/></svg></button></div>';
  }
  var SEITEN = [ {
    id: "uebersicht",
    name: "Übersicht",
    unter: "Was du hast"
  }, {
    id: "portfolio",
    name: "Portfolio",
    unter: "Wert, Anteile, Gewinn und Verlust",
    erw: true
  }, {
    id: "tauschen",
    name: "Tauschen",
    unter: "Coins tauschen, auch zwischen Ketten",
    erw: true
  }, {
    id: "kaufen",
    name: "Kaufen",
    unter: "Mit Euro kaufen oder verkaufen",
    erw: true
  }, {
    id: "muenzen",
    name: "Meine Coins",
    unter: "Alle Bestände"
  }, {
    id: "senden",
    name: "Senden",
    unter: "Geld überweisen"
  }, {
    id: "empfangen",
    name: "Empfangen",
    unter: "Adressen und QR-Codes"
  }, {
    id: "verlauf",
    name: "Verlauf",
    unter: "Gesendet und gespeicherte Empfänger"
  }, {
    id: "einstellungen",
    name: "Einstellungen",
    unter: "Passwort, Währung, Token"
  } ];
  function seitenListe() {
    return SEITEN.filter(function(s) {
      return !s.erw || !!(erweiterung && erweiterung.seiten && typeof erweiterung.seiten[s.id] === "function");
    });
  }
  function seiteErweitert(seite, w) {
    try {
      return erweiterung.seiten[seite.id](w);
    } catch (e) {
      return '<div class="card wl-warn"><h3>Diese Seite hat einen Fehler</h3><p class="sub neg">' + esc(e && e.message ? e.message : "Unbekannter Fehler.") + '</p><p class="sub">Dein Geld ist davon nicht betroffen. Die übrigen Seiten der Wallet gehen weiter.</p></div>';
    }
  }
  function sheetMenue() {
    var wa = waehrungJetzt();
    var eintraege = seitenListe().map(function(s) {
      return '<button type="button" class="wl-menue-zeile' + (stand.seite === s.id ? " an" : "") + '" data-wl="seite" data-seite="' + esc(s.id) + '"' + (stand.seite === s.id ? ' aria-current="page"' : "") + '><span class="wl-menue-name">' + esc(s.name) + '</span><span class="wl-menue-unter">' + esc(s.unter) + "</span></button>";
    }).join("");
    UI.openSheet('<h3>Wallet</h3><div class="wl-menue">' + eintraege + '</div><p class="sub" style="margin-top:18px"><strong>Währung</strong></p><div class="wl-netz" role="group" aria-label="Währung"><button type="button" class="wl-netz-knopf' + (wa === "eur" ? " an" : "") + '" data-wl="waehrung" data-w="eur" aria-pressed="' + (wa === "eur") + '">Euro</button><button type="button" class="wl-netz-knopf' + (wa === "usd" ? " an" : "") + '" data-wl="waehrung" data-w="usd" aria-pressed="' + (wa === "usd") + '">Dollar</button></div><div class="btn-row" style="margin-top:18px"><button type="button" class="btn btn-ghost" data-action="close-sheet">Schließen</button></div>');
  }
  function postenZeile(p, sendbar) {
    var K = WK;
    var wa = waehrungJetzt();
    var g = p.guthaben;
    var hatWas = !!(g && g.stand === "da" && g.wert > 0);
    var kannSenden = sendbar;
    var bestand;
    if (!g || g.stand === "laeuft") {
      bestand = '<span class="wl-wert wl-laeuft">wird geholt …</span>';
    } else if (g.stand === "fehler") {
      bestand = '<span class="wl-wert wl-fehler" title="' + esc(g.grund || "") + '">nicht erreichbar</span>';
    } else {
      var b = K.betragText(g.wert, p.stellen, 8);
      bestand = '<span class="wl-wert mono"' + (b.gekuerzt ? ' title="genau: ' + esc(b.voll) + '"' : "") + ">" + esc(b ? b.text : "?") + (b && b.gekuerzt ? '<span class="wl-gekuerzt">…</span>' : "") + ' <span class="wl-sym">' + esc(p.kurz) + "</span></span>";
    }
    var wert;
    if (p.wert !== null) {
      var kText = K.preisText(p.kurs, wa);
      wert = '<span class="wl-gegen">' + esc(K.preisText(p.wert, wa)) + '<span class="wl-kurs">' + esc(kText || "") + "</span></span>";
    } else if (p.kurs === null) {
      var pr = stand.preise[p.id];
      wert = '<span class="wl-gegen wl-gegen-leer" title="' + esc(pr && pr.grund ? pr.grund : "Der Kurs wurde noch nicht geholt.") + '">kein Kurs</span>';
    } else {
      wert = '<span class="wl-gegen wl-gegen-leer">kein Bestand bekannt</span>';
    }
    return '<div class="wl-posten" id="wl-p-' + esc(p.id) + '">' + muenzZeichen(p.kurz, p.kette.id) + '<div class="wl-posten-mitte"><div class="wl-posten-name">' + esc(p.name) + '</div><div class="wl-posten-kette">' + esc(p.kette.name) + (p.token ? " · Token" : "") + '</div></div><div class="wl-posten-rechts">' + bestand + wert + "</div>" + (kannSenden ? '<button type="button" class="btn btn-small wl-senden' + (hatWas ? "" : " wl-senden-leer") + '" data-wl="senden" data-was="' + esc(p.id) + '">Senden</button>' : "") + "</div>";
  }
  var BEREICHE = [ [ "1", "24 Std" ], [ "7", "7 Tage" ], [ "30", "30 Tage" ], [ "365", "1 Jahr" ] ];
  var BEREICH_KEY = "commons.wallet.bereich.v1";
  var verlauf = {};
  function bereichJetzt() {
    try {
      var b = localStorage.getItem(BEREICH_KEY);
      return BEREICHE.some(function(x) {
        return x[0] === b;
      }) ? b : "7";
    } catch (e) {
      return "7";
    }
  }
  function verlaufHolen(posten, tage, wa) {
    var mit = posten.filter(function(p) {
      return p.wert !== null && p.wert > 0 && kursIdVon(p.id);
    });
    var ohne = posten.filter(function(p) {
      return p.wert !== null && p.wert > 0 && !kursIdVon(p.id);
    });
    if (!mit.length) {
      return {
        stand: "leer",
        ohne: ohne
      };
    }
    var ids = {};
    mit.forEach(function(p) {
      ids[kursIdVon(p.id)] = true;
    });
    var liste = Object.keys(ids).sort();
    var key = tage + "|" + wa + "|" + liste.join(",");
    var v = verlauf[key];
    if (v && (v.stand === "laeuft" || Date.now() - v.zeit < 6e5)) {
      return {
        stand: v.stand,
        punkte: v.punkte,
        grund: v.grund,
        ohne: ohne,
        mit: mit,
        key: key
      };
    }
    verlauf[key] = {
      stand: "laeuft",
      zeit: Date.now()
    };
    var reihen = {};
    var kette_ = Promise.resolve();
    liste.forEach(function(id) {
      kette_ = kette_.then(function() {
        return holen(PREIS_URL + "/coins/" + encodeURIComponent(id) + "/market_chart?vs_currency=" + wa + "&days=" + tage).then(function(r) {
          if (!r.ok) {
            throw new Error("CoinGecko antwortet mit " + r.status + ".");
          }
          return r.json();
        }).then(function(j) {
          reihen[id] = j && Array.isArray(j.prices) ? j.prices : [];
        });
      });
    });
    kette_.then(function() {
      var basis = liste.map(function(id) {
        return reihen[id];
      }).sort(function(x, y) {
        return y.length - x.length;
      })[0] || [];
      function kursZu(reihe, t) {
        if (!reihe.length) {
          return null;
        }
        var lo = 0, hi = reihe.length - 1;
        while (hi - lo > 1) {
          var m = lo + hi >> 1;
          if (reihe[m][0] <= t) {
            lo = m;
          } else {
            hi = m;
          }
        }
        return Math.abs(reihe[lo][0] - t) <= Math.abs(reihe[hi][0] - t) ? reihe[lo][1] : reihe[hi][1];
      }
      var punkte = basis.map(function(b) {
        var summe = 0;
        mit.forEach(function(p) {
          var k = kursZu(reihen[kursIdVon(p.id)] || [], b[0]);
          var menge = p.wert / (p.kurs || 1);
          if (k !== null && p.kurs) {
            summe += menge * k;
          }
        });
        return [ b[0], summe ];
      });
      verlauf[key] = {
        stand: punkte.length > 1 ? "da" : "leer",
        punkte: punkte,
        zeit: Date.now()
      };
      neuZeichnenBald();
    }).catch(function(e) {
      verlauf[key] = {
        stand: "fehler",
        grund: e && e.message ? e.message : "Kurse nicht erreichbar.",
        zeit: Date.now() - 54e4
      };
      neuZeichnenBald();
    });
    return {
      stand: "laeuft",
      ohne: ohne,
      mit: mit,
      key: key
    };
  }
  function verlaufHtml(r, wa) {
    var tage = bereichJetzt();
    var v = verlaufHolen(r.posten, tage, wa);
    var knoepfe = '<div class="wl-bereiche" role="tablist">' + BEREICHE.map(function(b) {
      return '<button type="button" class="wl-bereich' + (b[0] === tage ? " an" : "") + '" data-wl="bereich" data-tage="' + b[0] + '" role="tab" aria-selected="' + (b[0] === tage ? "true" : "false") + '">' + esc(b[1]) + "</button>";
    }).join("") + "</div>";
    var bild, aenderung2 = "";
    if (v.stand === "da") {
      var p = v.punkte, erst = p[0][1], letzt = p[p.length - 1][1], d = letzt - erst;
      var mitUhr = tage === "1";
      bild = Charts.area(p.map(function(x) {
        return x[1];
      }), p.map(function(x) {
        var t = new Date(x[0]);
        return mitUhr ? UI.fmtTime(t.getTime()) : t.getDate() + "." + (t.getMonth() + 1) + ".";
      }), p.map(function(x) {
        var t = new Date(x[0]);
        return (mitUhr ? UI.fmtTime(t.getTime()) : datumText(t.getTime())) + " · " + WK.preisText(x[1], wa);
      }), wa === "usd" ? "USD" : "EUR");
      aenderung2 = '<span class="wl-verlauf-diff ' + (d >= 0 ? "pos" : "neg") + '">' + (d >= 0 ? "▲ " : "▼ ") + esc(WK.preisText(Math.abs(d), wa)) + (erst > 0 ? " (" + (d >= 0 ? "+" : "−") + Math.abs(d / erst * 100).toFixed(2).replace(".", ",") + " %)" : "") + "</span>";
    } else if (v.stand === "laeuft" || v.stand === "leer" && (preisLaeuft || !stand.preisZeit || r.posten.some(function(p2) {
      return !p2.guthaben || p2.guthaben.stand === "laeuft";
    }))) {
      bild = '<div class="wl-verlauf-leer"><span class="wl-skelett"></span></div>';
    } else if (v.stand === "fehler") {
      bild = '<div class="wl-verlauf-leer"><p class="sub">Der Verlauf ist gerade nicht erreichbar: ' + esc(v.grund || "") + "</p></div>";
    } else {
      bild = '<div class="wl-verlauf-leer"><p class="sub">Sobald etwas mit Kurs in der Wallet liegt, steht hier sein Verlauf.</p></div>';
    }
    return '<div class="wl-verlauf">' + bild + '</div><div class="wl-verlauf-fuss">' + knoepfe + aenderung2 + "</div>" + (v.ohne && v.ohne.length ? '<p class="wl-verlauf-ohne">Ohne Verlauf: ' + esc(v.ohne.map(function(x) {
      return x.kurz;
    }).join(", ")) + "</p>" : "");
  }
  function aktionen() {
    var icon = {
      senden: '<path d="M12 19V5M6 11l6-6 6 6"/>',
      empfangen: '<path d="M12 5v14M6 13l6 6 6-6"/>',
      muenzen: '<circle cx="9" cy="9" r="5"/><path d="M14.5 7.3A5 5 0 1 1 9.8 15"/>',
      einstellungen: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
      tauschen: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
      kaufen: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10.5h18M7 14.5h4"/>'
    };
    var liste = erweiterung && erweiterung.seiten && erweiterung.seiten.tauschen ? [ [ "senden", "Senden" ], [ "empfangen", "Empfangen" ], [ "tauschen", "Tauschen" ], [ "kaufen", "Kaufen" ] ] : [ [ "senden", "Senden" ], [ "empfangen", "Empfangen" ], [ "muenzen", "Coins" ], [ "einstellungen", "Einstellungen" ] ];
    return '<div class="wl-aktionen">' + liste.map(function(a) {
      return '<button type="button" class="wl-aktion" data-wl="seite" data-seite="' + a[0] + '"><span class="wl-aktion-rund"><svg viewBox="0 0 24 24">' + icon[a[0]] + "</svg></span><span>" + esc(a[1]) + "</span></button>";
    }).join("") + "</div>";
  }
  function seiteUebersicht(w) {
    var K = WK;
    var netz = netzJetzt();
    var wa = waehrungJetzt();
    var r = summeRechnen();
    var sendbar = netz === "testnet" || echtgeldFrei();
    var info = function(t) {
      return window.Info ? " " + Info.punkt(t) : "";
    };
    var summeHtml;
    var holtNoch = preisLaeuft || !stand.preisZeit || r.posten.some(function(p) {
      return !p.guthaben || p.guthaben.stand === "laeuft";
    });
    if (r.drin === 0 && r.draussen && !holtNoch) {
      summeHtml = '<div class="wl-summe wl-hero"><div class="wl-hero-kopf"><span class="wl-hero-titel">Gesamtwert</span></div>' + warumHtml("N1") + "</div>";
    } else if (r.drin === 0) {
      summeHtml = '<div class="wl-summe wl-hero"><div class="wl-hero-kopf"><span class="wl-hero-titel">Gesamtwert</span></div><div class="wl-summe-zahl wl-summe-leer">' + (r.draussen ? '<span class="wl-skelett wl-skelett-zahl"></span>' : esc(K.preisText(0, wa))) + "</div>" + verlaufHtml(r, wa) + "</div>";
    } else {
      var diff = r.summe - r.summeVor;
      var proz = r.summeVor > 0 ? diff / r.summeVor * 100 : null;
      var hoch = diff >= 0;
      summeHtml = '<div class="wl-summe wl-hero"><div class="wl-hero-kopf"><span class="wl-hero-titel">Gesamtwert' + info((r.vollstaendig ? "Alle " + r.drin + " Posten sind enthalten." : "Teilsumme: " + r.drin + " von " + (r.drin + r.draussen) + " Posten. " + (r.ohneKurs ? r.ohneKurs + " ohne Kurs. " : "") + (r.ohneGuthaben ? r.ohneGuthaben + " ohne geholten Bestand. " : "") + "Was fehlt, wird nicht geschätzt.") + " Kurse von CoinGecko" + (stand.preisZeit ? ", geholt um " + UI.fmtTime(stand.preisZeit) : "") + ". Die Krypto-Beträge sind exakt, der Gegenwert ist eine Umrechnung. Der Verlauf zeigt, was deine heutigen Bestände zu den früheren Kursen wert waren.") + "</span>" + (r.vollstaendig ? "" : '<span class="wl-marke">Teilsumme</span>') + '</div><div class="wl-summe-zahl mono">' + esc(K.preisText(r.summe, wa)) + "</div>" + (proz === null ? "" : '<div class="wl-summe-24 ' + (hoch ? "pos" : "neg") + '">' + (hoch ? "▲" : "▼") + " " + esc(K.preisText(Math.abs(diff), wa)) + " (" + (hoch ? "+" : "−") + Math.abs(proz).toFixed(2).replace(".", ",") + " %) · 24 Std</div>") + verlaufHtml(r, wa) + "</div>";
    }
    var oben = r.posten.filter(function(p) {
      return p.wert !== null && p.wert > 0;
    }).slice(0, 6);
    if (!oben.length) {
      oben = r.posten.filter(function(p) {
        return p.guthaben && p.guthaben.stand === "da" && p.guthaben.wert > 0;
      }).slice(0, 6);
    }
    var bestandFehlt = r.posten.some(function(p) {
      return p.guthaben && p.guthaben.stand === "fehler";
    });
    var liste = oben.length ? oben.map(function(p) {
      return postenZeile(p, sendbar);
    }).join("") : holtNoch ? '<p class="sub wl-laeuft">Die Bestände werden geholt …</p>' : bestandFehlt ? '<p class="sub">Die Bestände sind gerade nicht erreichbar. Tippe oben auf „Neu holen“.</p>' : '<p class="sub">Noch keine Coins mit Bestand. Über „Empfangen“ bekommst du deine Adressen.</p>';
    return '<div class="wl-ueber-raster"><div class="wl-ueber-links">' + summeHtml + aktionen() + '</div><div class="wl-ueber-rechts"><div class="card wl-liste-karte"><div class="wl-karte-kopf"><h3>Deine Coins</h3><button type="button" class="btn btn-small btn-ghost" data-wl="seite" data-seite="muenzen">Alle</button></div>' + liste + "</div>" + hinweisNetzKarte() + "</div></div>";
  }
  function hinweisNetzKarte() {
    if (echtgeldFrei()) {
      return "";
    }
    return '<div class="card wl-warn wl-sperre"><div><h3>Senden ist noch zugesperrt</h3><p class="sub">Empfangen geht immer. Die Sperre schützt vor einer versehentlichen Überweisung.</p></div><button type="button" class="btn btn-danger btn-small" data-wl="echtgeld">Freischalten</button></div>';
  }
  function seiteMuenzen(w) {
    var netz = netzJetzt();
    var sendbar = netz === "testnet" || echtgeldFrei();
    var r = summeRechnen();
    var html = "";
    ketten(netz).forEach(function(k) {
      var meine = r.posten.filter(function(p) {
        return p.kette.id === k.id;
      });
      if (!meine.length) {
        return;
      }
      html += '<div class="card"><div class="wl-karte-kopf"><h3>' + esc(k.name) + "</h3></div>" + meine.map(function(p) {
        return postenZeile(p, sendbar);
      }).join("") + (k.art === "btc" ? '<div class="wl-posten wl-posten-neben"><div class="wl-posten-mitte"><div class="wl-posten-name">Noch unbestätigt</div><div class="wl-posten-kette">Zählt erst mit, wenn es bestätigt ist</div></div><div class="wl-posten-rechts"><span id="wl-g-' + esc(k.id) + '-offen">' + guthabenZelle(k.id + "-offen") + "</span></div></div>" : "") + "</div>";
    });
    if (netz === "mainnet") {
      html += '<div class="card"><h3>Weitere Coins</h3><p class="sub">Jede Coin auf diesen Ketten lässt sich aufnehmen, auch Meme Coins. Du brauchst die Vertragsadresse; die Wallet fragt dann den Vertrag selbst, wie er heißt und wie viele Nachkommastellen er hat.</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="token-neu">Token hinzufügen</button></div><p class="sub">Was hier nicht steht, kann trotzdem auf deiner Adresse liegen. COMMONS zeigt nur, was es wirklich geprüft hat.</p></div>';
    }
    return html;
  }
  function seiteSenden(w) {
    var netz = netzJetzt();
    var sendbar = netz === "testnet" || echtgeldFrei();
    var r = summeRechnen();
    var mitWas = r.posten.filter(function(p) {
      return p.guthaben && p.guthaben.stand === "da" && p.guthaben.wert > 0;
    });
    var offen = r.posten.filter(function(p) {
      return !p.guthaben || p.guthaben.stand !== "da";
    });
    var kopfKarte;
    if (!sendbar) {
      kopfKarte = '<div class="card wl-warn"><h3>Senden ist hier noch zugesperrt</h3><p class="sub">Du bist im echten Netz, und dort ist das Senden bis zur Freischaltung gesperrt. Das ist die Sperre, die verhindert, dass eine ungetestete Überweisung echtes Geld bewegt.</p><div class="btn-row"><button type="button" class="btn btn-danger" data-wl="echtgeld">Senden mit echtem Geld freischalten</button></div></div>';
    } else if (mitWas.length) {
      kopfKarte = '<div class="card"><h3>Wähle aus, was du senden willst</h3><p class="sub">Auf ' + mitWas.length + (mitWas.length === 1 ? " Posten liegt" : " Posten liegen") + ' etwas. Tippe daneben auf <strong>Senden</strong>.</p><p class="sub">Danach: Adresse und Betrag eintragen, mit deinem Passwort unterschreiben, und erst dann kommt der Bestätigungsschirm. Was dort steht, ist genau das, was gesendet wird, keine Schätzung.</p></div>';
    } else {
      kopfKarte = '<div class="card"><h3>Auf keiner deiner Adressen liegt etwas</h3><p class="sub">Senden funktioniert, es ist nur nichts da, was gehen könnte. Der Knopf steht trotzdem an jeder Zeile, damit du siehst, wo es langgeht.</p>' + (offen.length ? '<p class="sub">Bei ' + offen.length + " Posten ist der Bestand noch gar nicht geholt. Das heißt nicht, dass dort nichts liegt.</p>" : "") + '<div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="seite" data-seite="empfangen">Erst etwas empfangen</button></div></div>';
    }
    var html = kopfKarte;
    ketten(netz).forEach(function(k) {
      var meine = r.posten.filter(function(p) {
        return p.kette.id === k.id;
      });
      if (!meine.length) {
        return;
      }
      html += '<div class="card"><div class="wl-karte-kopf"><h3>' + esc(k.name) + "</h3></div>" + meine.map(function(p) {
        return postenZeile(p, sendbar);
      }).join("") + "</div>";
    });
    return html;
  }
  function seiteEmpfangen(w) {
    var netz = netzJetzt();
    var html = "";
    var gesehen = {};
    ketten(netz).forEach(function(k) {
      var adr = w.adressen[k.adr];
      if (!adr || gesehen[k.adr]) {
        return;
      }
      gesehen[k.adr] = true;
      var wofuer = ketten(netz).filter(function(x) {
        return x.adr === k.adr;
      }).map(function(x) {
        return x.name;
      }).join(", ");
      var svg = qrBauen(adr);
      html += '<div class="card"><div class="wl-karte-kopf">' + muenzZeichen(k.kurz, k.id) + "<h3>" + esc(k.art === "btc" ? "Bitcoin" : "Ethereum und die EVM-Ketten") + "</h3></div>" + (svg ? '<div class="wl-qr">' + svg + "</div>" : '<p class="sub neg">Der QR-Code konnte nicht gebaut werden. Nimm die Adresse als Text.</p>') + '<div class="code-box mono wl-adr-text">' + esc(adr) + '</div><div class="btn-row"><button type="button" class="btn" data-wl="kopieren" data-adr="' + esc(adr) + '">Adresse kopieren</button></div><p class="sub">Gilt für: <strong>' + esc(wofuer) + '</strong>.</p><p class="sub">Schick hierher nur, was auf diese Ketten gehört. Alles andere ist verloren, und zwar endgültig. Vergleiche immer den Text, nicht nur das Bild.</p></div>';
    });
    if (!html) {
      html = '<div class="card"><h3>Keine Adresse</h3><p class="sub">Für diese Wallet ist noch keine Adresse da.</p></div>';
    }
    return html;
  }
  var verlaufStand = {};
  var verlaufGefragt = 0;
  function verlaufStandHolen(erzwingen) {
    if (!erzwingen && Date.now() - verlaufGefragt < 6e4) {
      return;
    }
    verlaufGefragt = Date.now();
    listeLesen(VERLAUF_KEY).slice(0, 15).forEach(function(v) {
      var k = kette(v.kette);
      if (!k || !v.kennung || (verlaufStand[v.kennung] === "bestaetigt" || verlaufStand[v.kennung] === "gescheitert")) {
        return;
      }
      txStand(k, v.kennung).then(function(r) {
        verlaufStand[v.kennung] = !r.imBlock ? "wartet" : r.erfolg === false ? "gescheitert" : "bestaetigt";
      }, function() {
        verlaufStand[v.kennung] = "unbekannt";
      }).then(neuZeichnenBald);
    });
  }
  var STAND_WORT = {
    bestaetigt: "bestätigt",
    wartet: "wartet",
    gescheitert: "gescheitert",
    unbekannt: "nicht erreichbar"
  };
  function datumText(ts, mitZeit) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) {
      return "";
    }
    var z = function(n) {
      return String(n).padStart(2, "0");
    };
    return z(d.getDate()) + "." + z(d.getMonth() + 1) + "." + d.getFullYear() + (mitZeit ? " " + z(d.getHours()) + ":" + z(d.getMinutes()) : "");
  }
  function seiteVerlauf(w) {
    verlaufStandHolen(false);
    var l = empfaenger();
    var karteE = '<div class="card wl-vl-karte"><div class="wl-karte-kopf"><h3>Gespeicherte Empfänger</h3></div>' + (l.length ? l.map(function(e, i) {
      var d = e.zuletzt ? new Date(e.zuletzt) : null;
      return '<div class="wl-vl-zeile"><span class="wl-vl-text"><b>' + esc(e.name || kurzAdresse(e.adresse)) + '</b><span class="mono">' + esc(e.commons ? e.commons + " · " + kurzAdresse(e.adresse) : e.adresse) + "</span><small>" + (e.art === "btc" ? "Bitcoin" : "Ethereum und EVM-Ketten") + (d ? " · zuletzt " + esc(datumText(e.zuletzt)) : "") + " · " + (e.anzahl || 1) + '× gesendet</small></span><span class="wl-vl-knoepfe"><button type="button" class="btn btn-small" data-wl="empf-senden" data-i="' + i + '">Senden</button><button type="button" class="btn btn-small btn-ghost" data-wl="empf-umbenennen" data-i="' + i + '">Name</button><button type="button" class="wl-vl-x" data-wl="empf-weg" data-i="' + i + '" aria-label="Entfernen" title="Entfernen">×</button></span></div>';
    }).join("") : '<p class="sub">Noch niemand. Wer von hier aus Geld bekommt, steht danach hier.</p>') + '<p class="sub wl-vl-fuss">Nur auf diesem Gerät gespeichert. In die Liste kommt nur, wohin du selbst gesendet hast.</p></div>';
    var v = listeLesen(VERLAUF_KEY);
    var karteV = '<div class="card wl-vl-karte"><div class="wl-karte-kopf"><h3>Gesendet</h3>' + (v.length ? '<button type="button" class="btn btn-small btn-ghost" data-wl="verlauf-stand">Stand prüfen</button>' : "") + "</div>" + (v.length ? v.slice(0, 50).map(function(x) {
      var k = kette(x.kette);
      var b = x.betrag && /^\d+$/.test(x.betrag) && typeof x.stellen === "number" ? betragText(BigInt(x.betrag), x.stellen, 8) : null;
      var st = verlaufStand[x.kennung];
      var d = new Date(x.zeit);
      return '<div class="wl-vl-zeile">' + muenzZeichen(x.kurz, x.kette) + '<span class="wl-vl-text"><b class="mono">' + esc(b ? b.text : "?") + " " + esc(x.kurz) + "</b><span>an " + esc(x.name || kurzAdresse(x.an)) + (x.frei ? " · kostenlos" : "") + "</span><small>" + esc(datumText(x.zeit, true)) + " · " + esc(k ? k.name : x.kette) + '</small></span><span class="wl-vl-knoepfe">' + (st ? '<span class="wl-vl-stand wl-vl-' + esc(st) + '">' + esc(STAND_WORT[st] || st) + "</span>" : "") + (x.kennung ? '<button type="button" class="btn btn-small btn-ghost" data-wl="kopieren" data-adr="' + esc(x.kennung) + '">Kennung</button>' : "") + "</span></div>";
    }).join("") : '<p class="sub">Noch nichts gesendet.</p>') + '<p class="sub wl-vl-fuss">Eingänge stehen hier noch nicht: dafür bräuchte COMMONS einen Dienst, der alle Bewegungen einer Adresse kennt. Tausche stehen unter „Tauschen“.</p></div>';
    return '<div class="wl-vl-raster">' + karteE + karteV + "</div>";
  }
  function tresorStandHtml() {
    if (!window.Api || !Api.loggedIn()) {
      return '<p class="sub">Dafür müsstest du in COMMONS angemeldet sein.</p>';
    }
    if (stand.serverTresor === void 0) {
      return '<p class="sub">Wird nachgesehen …</p>';
    }
    if (stand.serverTresorFehler && stand.serverTresorOhneFaktor) {
      return tresorOhneFaktorHtml();
    }
    if (stand.serverTresorFehler) {
      var eE = stand.serverTresorFehlerObj || {
        message: stand.serverTresorFehler
      };
      var fE = fehlerFall(eE, "stand");
      var wE = WARUM[fE] || WARUM.U1;
      return warumHtml(fE, {
        nochmal: "tresor-nachsehen",
        genauer: fehlerGenauer(fE, eE),
        schritte: (wE.schritte || []).filter(function(s) {
          return !/neue Wallet/.test(s);
        })
      }) + '<p class="sub">Deine Wallet auf diesem Gerät ist davon nicht betroffen.</p>';
    }
    if (stand.serverTresor) {
      return '<p class="sub"><strong>Auf deinem Konto liegt ein verschlossener Tresor.</strong> ' + (stand.kontoPwBestaetigt ? "Er geht mit dem Passwort dieses Geräts auf. Damit kannst du dich an jedem Gerät mit deinem Passwort anmelden, auch am PC.</p>" : "Damit meldest du dich an jedem Gerät an, mit dem Passwort, das du zuletzt für den Tresor auf dem Konto gesetzt hast. Ob das dasselbe ist wie hier, prüft „Passwort mit dem Konto abgleichen“.</p>") + '<p class="sub">COMMONS kann ihn nicht öffnen. Er enthält deine zwölf Wörter, verschlüsselt mit deinem Passwort, und das Passwort verlässt dieses Gerät nie.</p><p class="sub"><strong>Der Preis dafür:</strong> wer die Datenbank stiehlt, kann dein Passwort in Ruhe durchprobieren. Deshalb gehört dahinter ein langes Passwort, kein kurzes.</p><div class="btn-row">' + (stand.kontoPwBestaetigt ? "" : '<button type="button" class="btn btn-ghost" data-wl="tresor-hoch">Passwort mit dem Konto abgleichen</button>') + '<button type="button" class="btn btn-danger" data-wl="tresor-weg">Tresor vom Konto entfernen</button></div>';
    }
    return '<p class="sub">Auf deinem Konto liegt nichts. Diese Wallet gibt es nur auf diesem Gerät; an einem zweiten kommst du nur mit deinen zwölf Wörtern hinein.</p><p class="sub">Du kannst deinen verschlüsselten Tresor auf dein Konto legen. Dann meldest du dich am PC mit deinem Passwort an. COMMONS kann ihn nicht öffnen, aber er liegt dann auf einem Server, und das ist eine Angriffsfläche, die es vorher nicht gab.</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="tresor-hoch">Tresor auf mein Konto legen</button></div>';
  }
  function seiteEinstellungen(w) {
    var wa = waehrungJetzt();
    var frei = echtgeldFrei();
    var istAdmin = !!(Api.profile && Api.profile.is_admin);
    return '<div class="wl-einst-raster"><div class="card"><h3>Passwort</h3><p class="sub">Es schützt deine Wallet auf diesem Gerät. Vergessen? Mit deinen zwölf Wörtern setzt du ein neues.</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="pw-aendern">Passwort ändern</button><button type="button" class="btn btn-ghost" data-wl="pw-woerter">Mit den zwölf Wörtern neu setzen</button></div></div><div class="card"><h3>Schloss</h3>' + (tresorOffen() ? '<p class="sub gut"><strong>Gerade offen.</strong> Du kannst ohne Passwort senden. Sie schließt sich von selbst nach spätestens einer halben Stunde.</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="zusperren">Jetzt zusperren</button></div>' : '<p class="sub">Zu. Beim nächsten Senden fragt sie nach deinem Passwort.</p>') + '</div><div class="card"><h3>Senden</h3><p class="sub">' + (frei ? "Senden ist freigeschaltet." : "Senden ist noch zugesperrt, empfangen geht immer.") + "</p>" + (frei ? '<div class="btn-row"><button type="button" class="btn btn-small btn-ghost" data-wl="echtgeld-zu">Senden mit echtem Geld wieder zusperren</button></div>' : '<div class="btn-row"><button type="button" class="btn btn-danger" data-wl="echtgeld">Senden mit echtem Geld freischalten</button></div>') + '</div><div class="card"><h3>Währung</h3><div class="wl-netz" role="group" aria-label="Währung"><button type="button" class="wl-netz-knopf' + (wa === "eur" ? " an" : "") + '" data-wl="waehrung" data-w="eur" aria-pressed="' + (wa === "eur") + '">Euro</button><button type="button" class="wl-netz-knopf' + (wa === "usd" ? " an" : "") + '" data-wl="waehrung" data-w="usd" aria-pressed="' + (wa === "usd") + '">Dollar</button></div></div><div class="card"><h3>Über deine COMMONS-Adresse erreichbar</h3><p class="sub">Dann können dir andere an <b>' + esc(Api.profile && Api.profile.address || "deine COMMONS-Adresse") + '</b> Geld schicken, ohne deine lange Wallet-Adresse zu kennen. Der Preis: der Server kennt dann die Verbindung zwischen deinem Konto und deiner Wallet.</p><div id="wl-adr-stand"><p class="sub">Wird geprüft …</p></div></div><div class="card"><h3>Anmelden am zweiten Gerät</h3>' + tresorStandHtml() + '</div><div class="card"><h3>Wallet von diesem Gerät löschen</h3><p class="sub">Dein Geld bleibt auf der Blockchain. Wiederherstellen kannst du sie nur mit deinen zwölf Wörtern; COMMONS zeigt sie nie wieder an.</p><div class="btn-row"><button type="button" class="btn btn-danger" data-wl="loeschen">Wallet löschen</button></div></div>' + (erweiterung && typeof erweiterung.einstellungen === "function" ? erweiterung.einstellungen(w) : "") + '<details class="card wl-erweitert"><summary><h3>Erweitert</h3></summary><p class="sub">Eine Coin, die hier nicht aufgeführt ist, lässt sich über ihre Vertragsadresse aufnehmen.</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="token-neu">Token hinzufügen oder entfernen</button></div>' + (istAdmin ? '<h3 style="margin-top:18px">Vorstrecker (nur für dich)</h3><p class="sub">Die Wallet, aus der COMMONS die Gebühren für andere zahlt.</p><div id="wl-vs-stand"><p class="sub">Wird geprüft …</p></div><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="vs-pruefen">Nachsehen</button></div>' : "") + "</details></div>";
  }
  function erweitertOffen() {
    var v = view();
    return !!(v && v.querySelector("details.wl-erweitert[open]"));
  }
  function erweitertWieder(offen) {
    if (!offen) {
      return;
    }
    var d = view().querySelector("details.wl-erweitert");
    if (d) {
      d.open = true;
    }
  }
  function reiterInsBild() {
    var an = view().querySelector(".wl-reiter-knopf.an");
    if (an && an.scrollIntoView) {
      an.scrollIntoView({
        block: "nearest",
        inline: "nearest"
      });
    }
  }
  var PW_SPAETER = "commons.wallet.pwspaeter";
  function pwSpaeterSetzen(an) {
    try {
      if (an) {
        localStorage.setItem(PW_SPAETER, "1");
      } else {
        localStorage.removeItem(PW_SPAETER);
      }
    } catch (x) {}
  }
  function pwSpaeterHtml() {
    var an = false;
    try {
      an = localStorage.getItem(PW_SPAETER) === "1";
    } catch (x) {
      an = false;
    }
    if (!an || stand.kontoPwBestaetigt) {
      return "";
    }
    return '<div class="notice warn wl-pw-spaeter" role="status"><p><strong>Am nächsten Gerät gilt noch dein bisheriges Passwort.</strong> Du hast hier mit den Wörtern ein neues Passwort gesetzt, auf deinem Konto liegt aber noch der Tresor mit dem alten. Gleich ab, dann gilt überall dasselbe.</p><div class="btn-row"><button type="button" class="btn" data-wl="tresor-hoch">Jetzt abgleichen</button></div></div>';
  }
  function zeigeWallet(w) {
    var netz = netzJetzt();
    var seite = seitenListe().filter(function(s) {
      return s.id === stand.seite;
    })[0] || SEITEN[0];
    var inhalt;
    if (seite.erw) {
      inhalt = seiteErweitert(seite, w);
    } else if (seite.id === "muenzen") {
      inhalt = seiteMuenzen(w);
    } else if (seite.id === "senden") {
      inhalt = seiteSenden(w);
    } else if (seite.id === "empfangen") {
      inhalt = seiteEmpfangen(w);
    } else if (seite.id === "verlauf") {
      inhalt = seiteVerlauf(w);
    } else if (seite.id === "einstellungen") {
      inhalt = seiteEinstellungen(w);
    } else {
      inhalt = seiteUebersicht(w);
    }
    if (seite.id === "einstellungen") {
      setTimeout(adressbuchZeichnen, 0);
      if (Api.profile && Api.profile.is_admin) {
        setTimeout(vorstreckerZeichnen, 0);
      }
    }
    var erwOffen = erweitertOffen();
    view().innerHTML = kopf(seite.name, "Wallet") + '<div class="wl-reiter" role="navigation" aria-label="Seiten der Wallet">' + seitenListe().map(function(s) {
      return '<button type="button" class="wl-reiter-knopf' + (s.id === seite.id ? " an" : "") + '" data-wl="seite" data-seite="' + esc(s.id) + '"' + (s.id === seite.id ? ' aria-current="page"' : "") + ">" + esc(s.name) + "</button>";
    }).join("") + "</div>" + pwSpaeterHtml() + inhalt;
    erweitertWieder(erwOffen);
    reiterInsBild();
    guthabenHolen(w);
    preiseHolen(w).then(function() {
      if (document.body.getAttribute("data-route") === "wallet" && !(UI.modalOffen ? UI.modalOffen() : UI.sheetOpen()) && !tipptGerade()) {
        if (window.Api && Api.enabled() && !Api.loggedIn()) {
          return;
        }
        var w2 = laden();
        if (w2) {
          zeichneNur(w2);
        }
      }
    });
  }
  function zeichneNur(w) {
    var seite = seitenListe().filter(function(s) {
      return s.id === stand.seite;
    })[0] || SEITEN[0];
    var netz = netzJetzt();
    var inhalt;
    if (seite.erw) {
      inhalt = seiteErweitert(seite, w);
    } else if (seite.id === "muenzen") {
      inhalt = seiteMuenzen(w);
    } else if (seite.id === "senden") {
      inhalt = seiteSenden(w);
    } else if (seite.id === "empfangen") {
      inhalt = seiteEmpfangen(w);
    } else if (seite.id === "verlauf") {
      inhalt = seiteVerlauf(w);
    } else if (seite.id === "einstellungen") {
      inhalt = seiteEinstellungen(w);
    } else {
      inhalt = seiteUebersicht(w);
    }
    if (seite.id === "einstellungen") {
      setTimeout(adressbuchZeichnen, 0);
      if (Api.profile && Api.profile.is_admin) {
        setTimeout(vorstreckerZeichnen, 0);
      }
    }
    var erwOffen = erweitertOffen();
    view().innerHTML = kopf(seite.name, "Wallet") + '<div class="wl-reiter" role="navigation" aria-label="Seiten der Wallet">' + seitenListe().map(function(s) {
      return '<button type="button" class="wl-reiter-knopf' + (s.id === seite.id ? " an" : "") + '" data-wl="seite" data-seite="' + esc(s.id) + '"' + (s.id === seite.id ? ' aria-current="page"' : "") + ">" + esc(s.name) + "</button>";
    }).join("") + "</div>" + pwSpaeterHtml() + inhalt;
    erweitertWieder(erwOffen);
    reiterInsBild();
  }
  var holtGerade = false;
  var zeichnenGeplant = false;
  function neuZeichnenBald() {
    if (zeichnenGeplant) {
      return;
    }
    zeichnenGeplant = true;
    setTimeout(function() {
      zeichnenGeplant = false;
      if (document.body.getAttribute("data-route") !== "wallet") {
        return;
      }
      if (window.Api && Api.enabled() && !Api.loggedIn()) {
        return;
      }
      if ((UI.modalOffen ? UI.modalOffen() : UI.sheetOpen()) || tipptGerade()) {
        setTimeout(neuZeichnenBald, 1200);
        return;
      }
      var w = laden();
      if (w) {
        zeichneNur(w);
      }
    }, 250);
  }
  function tipptGerade() {
    var f = document.activeElement;
    return !!(f && f.closest && f.closest("[data-wh-form]"));
  }
  function setzen(id, neu) {
    stand.guthaben[id] = neu;
    var el = document.getElementById("wl-g-" + id);
    if (el) {
      el.innerHTML = guthabenZelle(id);
    }
    neuZeichnenBald();
  }
  function guthabenHolen(w) {
    if (holtGerade) {
      return;
    }
    holtGerade = true;
    var netz = netzJetzt();
    var alle = [];
    ketten(netz).forEach(function(k) {
      var adresse = w.adressen[k.adr];
      if (!adresse) {
        return;
      }
      if (k.art === "btc") {
        setzen(k.id, {
          stand: "laeuft"
        });
        setzen(k.id + "-offen", {
          stand: "laeuft"
        });
        alle.push(btcGuthaben(k, adresse).then(function(r) {
          setzen(k.id, {
            stand: "da",
            wert: r.wert,
            stellen: 8
          });
          setzen(k.id + "-offen", {
            stand: "da",
            wert: r.offen,
            stellen: 8
          });
          var bw = document.getElementById("wl-btc-bewegungen");
          if (bw) {
            bw.textContent = r.bewegungen === null ? "Die Zahl der Bewegungen hat mempool.space nicht mitgeschickt." : r.bewegungen === 0 ? "Auf dieser Adresse hat es noch nie eine Bewegung gegeben." : r.bewegungen + " bestätigte Bewegungen auf dieser Adresse.";
          }
        }).catch(function(e) {
          var grund = e && e.message ? e.message : "Unbekannter Fehler.";
          setzen(k.id, {
            stand: "fehler",
            grund: grund
          });
          setzen(k.id + "-offen", {
            stand: "fehler",
            grund: grund
          });
        }));
        return;
      }
      setzen(k.id, {
        stand: "laeuft"
      });
      alle.push(evmGuthaben(k, adresse).then(function(r) {
        setzen(k.id, {
          stand: "da",
          wert: r.wert,
          stellen: r.stellen
        });
      }).catch(function(e) {
        setzen(k.id, {
          stand: "fehler",
          grund: e && e.message ? e.message : "Unbekannter Fehler."
        });
      }));
      alleToken().forEach(function(tk) {
        if (tk.kette !== k.id) {
          return;
        }
        var id = k.id + "-" + tk.kurz;
        setzen(id, {
          stand: "laeuft"
        });
        alle.push(tokenGuthaben(k, tk, adresse).then(function(r) {
          setzen(id, {
            stand: "da",
            wert: r.wert,
            stellen: r.stellen
          });
        }).catch(function(e) {
          setzen(id, {
            stand: "fehler",
            grund: e && e.message ? e.message : "Unbekannter Fehler."
          });
        }));
      });
    });
    Promise.all(alle).then(function() {
      holtGerade = false;
    }, function() {
      holtGerade = false;
    });
  }
  function sheetWarnung() {
    UI.openSheet('<h3>Bevor es losgeht</h3><p class="sub">Gleich siehst du zwölf Wörter. Drei Sätze dazu, und alle drei sind ernst gemeint:</p><ul class="sub wl-liste"><li><strong>Wer die Wörter hat, hat das Geld.</strong> Nicht abfotografieren, nicht in eine Notiz-App tippen, nicht in einen Chat schicken. Auf Papier, und das Papier weglegen.</li><li><strong>Verlierst du sie, ist das Geld weg.</strong> Es gibt keine Wiederherstellung. Nicht über COMMONS, nicht über mich, nicht über irgendjemanden.</li><li><strong>Niemand darf danach fragen.</strong> Wer dich nach den zwölf Wörtern fragt, will dein Geld. Auch wenn er aussieht wie COMMONS.</li></ul><div class="btn-row"><button type="button" class="btn" data-wl="neu-erzeugen">Verstanden, Wörter erzeugen</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function woerterGitter(teile) {
    var g = "";
    for (var i = 0; i < teile.length; i++) {
      g += '<div class="wl-wort"><span class="wl-wort-nr">' + (i + 1) + '</span><span class="mono">' + esc(teile[i]) + "</span></div>";
    }
    return '<div class="wl-gitter">' + g + "</div>";
  }
  function sheetWoerter() {
    UI.openSheet('<h3>Deine zwölf Wörter</h3><p class="sub">In genau dieser Reihenfolge aufschreiben. Die Reihenfolge gehört dazu.</p>' + woerterGitter(stand.woerter.split(" ")) + '<p class="sub">Sie stehen gerade nur in diesem Fenster. Noch ist nichts gespeichert.</p><div class="btn-row"><button type="button" class="btn" data-wl="neu-pruefen">Ich habe sie aufgeschrieben</button><button type="button" class="btn btn-ghost" data-wl="neu-abbrechen">Abbrechen</button></div>', {
      schutz: "Die zwölf Wörter werden nicht noch einmal angezeigt. Ohne sie kommt niemand an das Geld."
    });
    einrichtenMarkeSetzen("neu");
  }
  function sheetPruefen() {
    var w = stand.woerter.split(" ");
    var stellen = [];
    while (stellen.length < 3) {
      var n = crypto.getRandomValues(new Uint32Array(1))[0] % w.length;
      if (stellen.indexOf(n) < 0) {
        stellen.push(n);
      }
    }
    stellen.sort(function(a, b) {
      return a - b;
    });
    stand.pruefStellen = stellen;
    var felder = "";
    for (var i = 0; i < stellen.length; i++) {
      felder += '<label class="wl-pruef"><span class="pk-label">Wort ' + (stellen[i] + 1) + '</span><input type="text" class="wl-feld mono" id="wl-p-' + i + '" autocomplete="off" autocapitalize="none" spellcheck="false"></label>';
    }
    UI.openSheet('<h3>Kurze Gegenprobe</h3><p class="sub">Damit wir sicher sind, dass die Wörter wirklich auf dem Papier stehen und nicht nur auf dem Bildschirm standen.</p>' + felder + '<p class="sub wl-msg" id="wl-pruef-msg"></p><div class="btn-row"><button type="button" class="btn" data-wl="neu-pruefen-ok">Weiter</button><button type="button" class="btn btn-ghost" data-wl="neu-zurueck">Wörter noch einmal zeigen</button></div>', {
      schutz: true
    });
  }
  function sheetPasswort(zweck) {
    var nurNeuesPw = zweck === "pw-woerter-sichern";
    var angemeldet = !!(window.Api && Api.enabled() && Api.loggedIn());
    var tresorDa = !!stand.serverTresor && !stand.serverTresorFehler;
    var neuNebenKonto = zweck === "neu-sichern" && tresorDa;
    var mitHaken = angemeldet && !nurNeuesPw && !stand.serverTresorOhneFaktor && !neuNebenKonto;
    var min = mitHaken || nurNeuesPw && pwMindestens() === 12 ? 12 : 8;
    var haken = "";
    if (neuNebenKonto) {
      haken = '<p class="sub">Auf deinem Konto liegt schon der Tresor einer anderen Wallet. Diese neue bleibt nur auf diesem Gerät; der Tresor auf dem Konto bleibt, wie er ist.</p>';
    } else if (mitHaken) {
      haken = '<label class="wl-haken"><input type="checkbox" id="wl-aufs-konto" checked><span>' + (tresorDa ? "Tresor auf meinem Konto auf dieses Passwort umstellen" : "Verschlossen auf meinem Konto sichern (dann reicht am nächsten Gerät dein Passwort)") + '</span></label><p class="sub wl-haken-satz">Der Server bekommt nur den verschlossenen Tresor, nie deine Wörter und nie dein Passwort. Öffnen kann ihn nur dein Passwort; COMMONS nicht, und der zweite Faktor allein auch nicht.</p><p class="sub wl-haken-satz">Der Preis: Der Tresor ist verschlossen, aber wer die Datenbank stiehlt, kann ein schwaches Passwort in Ruhe durchprobieren. Darum mindestens 12 Zeichen.</p>' + (tresorDa ? '<p class="sub wl-haken-satz">Nimm am besten dasselbe Passwort wie dort, dann gilt überall eines.</p>' : "");
    } else if (angemeldet && !nurNeuesPw && stand.serverTresorOhneFaktor) {
      haken = '<p class="sub">Aufs Konto legen geht erst mit Zwei-Faktor. Das holst du später in den Einstellungen der Wallet nach.</p>';
    } else if (nurNeuesPw && tresorDa) {
      haken = '<p class="sub">Danach wird auch der Tresor auf deinem Konto auf dieses Passwort umgestellt. Wenn nötig, fragt COMMONS dafür einmal nach.</p>';
    }
    UI.openSheet("<h3>" + (nurNeuesPw ? "Neues Passwort" : "Passwort für dieses Gerät") + '</h3><p class="sub">' + (nurNeuesPw ? "Die Wörter passen zu dieser Wallet. Gib jetzt das neue Passwort ein." : "Damit werden die Wörter auf diesem Gerät verschlüsselt. Es ersetzt die Wörter nicht: wer das Gerät verliert, braucht die Wörter, nicht das Passwort.") + '</p><label class="wl-pruef"><span class="pk-label">Passwort, mindestens <span id="wl-pw-min">' + min + '</span> Zeichen</span><input type="password" class="wl-feld" id="wl-pw1" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next"></label><label class="wl-pruef"><span class="pk-label">Noch einmal</span><input type="password" class="wl-feld" id="wl-pw2" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>' + haken + '<p class="sub wl-msg" id="wl-pw-msg" role="status"></p><div id="wl-pw-warum"></div><div class="btn-row"><button type="button" class="btn" id="wl-pw-los" data-wl="' + esc(zweck) + '">' + (nurNeuesPw ? "Passwort setzen" : "Wallet anlegen") + '</button><button type="button" class="btn btn-ghost" data-wl="neu-abbrechen">Abbrechen</button></div>', {
      schutz: true
    });
    if (!nurNeuesPw) {
      einrichtenMarkeSetzen("passwort");
    }
    var f1 = document.getElementById("wl-pw1"), f2 = document.getElementById("wl-pw2");
    var hk = document.getElementById("wl-aufs-konto");
    if (f1 && f2) {
      f1.addEventListener("keydown", function(ev) {
        if (ev.key === "Enter") {
          ev.preventDefault();
          f2.focus();
        }
      });
      f2.addEventListener("keydown", function(ev) {
        if (ev.key !== "Enter") {
          return;
        }
        ev.preventDefault();
        var k = document.getElementById("wl-pw-los");
        if (k && !k.disabled) {
          k.click();
        }
      });
    }
    if (hk) {
      hk.addEventListener("change", function() {
        var m = document.getElementById("wl-pw-min");
        if (m) {
          m.textContent = hk.checked ? "12" : "8";
        }
        var b = document.getElementById("wl-pw-warum");
        if (b) {
          b.innerHTML = "";
        }
      });
    }
  }
  var wortSet = null;
  function wortBekannt(w) {
    var K = WK;
    if (!K || !K.wordlist) {
      return null;
    }
    if (!wortSet) {
      try {
        wortSet = new Set(K.wordlist);
      } catch (e) {
        return null;
      }
    }
    return wortSet.has(w);
  }
  function woerterFelder(anzahl) {
    var g = "";
    for (var i = 0; i < anzahl; i++) {
      g += '<label class="wz-huelle"><span class="wz-nr">' + (i + 1) + '</span><input type="text" class="wz-feld mono" id="wz-' + i + '" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="Wort ' + (i + 1) + '"></label>';
    }
    return '<div class="wz-gitter">' + g + "</div>";
  }
  function adressbuchZeichnen() {
    var box = document.getElementById("wl-adr-stand");
    if (!box) {
      return;
    }
    var w = laden();
    if (!w) {
      box.innerHTML = '<p class="sub">Dafür brauchst du erst eine Wallet auf diesem Gerät.</p>';
      return;
    }
    Api.call("wallet_adresse_meine").then(function(j) {
      var drin = !!j.adresse;
      var passt = drin && j.adresse.evm && String(j.adresse.evm).toLowerCase() === String(w.adressen.evm).toLowerCase();
      var bewiesen = drin && j.adresse.bewiesen !== false;
      var alteTuer = drin && typeof j.adresse.bewiesen === "undefined";
      box.innerHTML = '<div class="pk-zeile"><span class="pk-label">Stand</span><span>' + (drin ? !passt ? '<b class="neg">verknüpft, aber mit einer anderen Adresse</b>' : alteTuer ? '<b class="neg">verknüpft, Bestätigung noch nicht wirksam</b>' : bewiesen ? '<b class="pos">verknüpft und bestätigt</b>' : '<b class="neg">verknüpft, aber nicht bestätigt</b>' : "nicht verknüpft") + "</span></div>" + (drin && passt && alteTuer ? '<p class="sub neg">Der COMMONS-Server läuft noch auf einem älteren Stand und speichert die Unterschrift deiner Wallet nicht. Bis zum nächsten Server-Update kann dir deshalb niemand über deine COMMONS-Adresse oder aus dem Chat senden. Danach hier einmal „Jetzt bestätigen“ tippen.</p>' : "") + (drin && !passt ? '<p class="sub neg">Auf diesem Gerät liegt eine andere Wallet als die, die beim Konto steht. Wer dir über deine COMMONS-Adresse schickt, landet bei der alten. Verknüpf sie neu.</p>' : "") + (drin && passt && !bewiesen ? '<p class="sub neg">Bitte neu bestätigen: Seit dem 23.09.2026 braucht eine Verknüpfung eine Unterschrift deiner Wallet. Bis dahin findet dich niemand über deine COMMONS-Adresse, und kostenlos geht nichts.</p><div class="btn-row"><button type="button" class="btn" data-wl="adr-neu">Jetzt bestätigen</button></div>' : "") + '<p class="sub wl-msg" id="wl-adr-msg"></p><div class="btn-row">' + (drin ? '<button type="button" class="btn btn-ghost" data-wl="adr-neu">Mit dieser Wallet neu verknüpfen</button><button type="button" class="btn btn-ghost danger" data-wl="adr-weg">Verknüpfung lösen</button>' : '<button type="button" class="btn" data-wl="adr-neu">Adresse verknüpfen</button>') + "</div>";
    }).catch(function(e) {
      box.innerHTML = '<p class="sub neg">' + esc(e.message) + "</p>";
    });
  }
  function vorstreckerZeichnen() {
    var box = document.getElementById("wl-vs-stand");
    if (!box) {
      return;
    }
    box.innerHTML = '<p class="sub">Wird geprüft …</p>';
    Api.call("wallet_vorstrecker_stand").then(function(j) {
      if (!j.eingerichtet) {
        box.innerHTML = '<p class="sub neg"><b>Nicht eingerichtet.</b> ' + esc(j.hinweis || "") + '</p><p class="sub">Trag COMMONS_RELAYER_KEY als Secret bei Supabase ein, unter Edge Functions, Secrets.</p>';
        return;
      }
      var zahlText = function(x) {
        try {
          return esc(betragText(BigInt(x), 18, 6).text);
        } catch (e) {
          return "?";
        }
      };
      box.innerHTML = '<div class="pk-zeile"><span class="pk-label">Adresse</span><span class="mono">' + esc(j.adresse) + '</span></div><div class="pk-zeile"><span class="pk-label">Echtes Geld</span><span>' + (j.mainnet ? '<b class="pos">auf einzelnen Ketten freigegeben</b>' : "gesperrt, nur Testnetz") + "</span></div>" + (j.ketten || []).map(function(k) {
        var text;
        if (!k.aktiv) {
          text = '<span class="sub">gesperrt</span>';
        } else if (k.guthaben === null) {
          text = '<span class="neg">' + esc(k.fehler || "keine Antwort") + "</span>";
        } else {
          var b = betragText(BigInt(k.guthaben), 18, 6);
          text = '<span class="mono' + (BigInt(k.guthaben) === BigInt(0) ? " neg" : "") + '">' + esc(b.text) + "</span>";
        }
        var zusatz = [];
        if (k.aus) {
          zusatz.push('<b class="neg">abgeschaltet</b>');
        }
        if (k.aktiv && k.frei) {
          zusatz.push("kostenlos an");
        }
        if (k.stau) {
          zusatz.push('<b class="neg">Stau</b> (Knoten ' + esc(k.latest) + " / " + esc(k.pending) + ", COMMONS " + esc(k.naechste === null ? "?" : k.naechste) + ")");
        }
        if (k.domain_ok === false) {
          zusatz.push('<b class="neg">USDC-Unterschriftenwelt passt nicht</b>');
        }
        if (k.haengt) {
          zusatz.push(esc(k.haengt) + " hängen");
        }
        if (k.haengt_frei) {
          zusatz.push(esc(k.haengt_frei) + " kostenlose Sendungen ohne Quittung");
        }
        if (k.bezahlt) {
          zusatz.push('<b class="neg">' + esc(k.bezahlt) + " bezahlt ohne Gas</b>");
        }
        if (k.ausgaben_24h && k.ausgaben_24h !== "0") {
          zusatz.push("24 h vorgemerkt " + zahlText(k.ausgaben_24h) + " von " + zahlText(k.budget));
        }
        return '<div class="pk-zeile"><span class="pk-label">' + esc(k.kette) + "</span>" + text + "</div>" + (zusatz.length ? '<p class="sub">' + zusatz.join(" · ") + "</p>" : "") + '<div class="btn-row"><button type="button" class="btn btn-ghost' + (k.aus ? "" : " danger") + '" data-wl="vs-schalter" data-kette="' + esc(k.kette) + '" data-aus="' + (k.aus ? "0" : "1") + '">' + (k.aus ? "Wieder einschalten" : "Abschalten") + "</button>" + (k.stau ? '<button type="button" class="btn btn-ghost" data-wl="vs-entstopfen" data-kette="' + esc(k.kette) + '">Entstopfen</button>' : "") + "</div>";
      }).join("") + '<p class="sub wl-msg" id="wl-vs-msg"></p><p class="sub">Steht bei einer freigegebenen Kette eine Null, kann COMMONS dort kein Gas vorstrecken. Dann geht nur der gewöhnliche Weg.</p>';
    }).catch(function(e) {
      box.innerHTML = '<p class="sub neg">' + esc(e.message) + "</p>";
    });
  }
  function pwMindestens() {
    var angemeldet = !!(window.Api && Api.enabled() && Api.loggedIn());
    if (!angemeldet) {
      return 8;
    }
    return stand.serverTresor === null && !stand.serverTresorFehler ? 8 : 12;
  }
  function pwZuKurzSatz(min) {
    if (min < 12) {
      return "Das neue Passwort braucht mindestens 8 Zeichen.";
    }
    return stand.serverTresor && !stand.serverTresorFehler ? "Weil dein Tresor auch auf dem Konto liegt, braucht das neue Passwort mindestens 12 Zeichen." : "Ob dein Tresor auch auf dem Konto liegt, steht gerade nicht fest. Darum braucht das neue Passwort mindestens 12 Zeichen.";
  }
  function sheetPasswortAendern(hoch) {
    var min = hoch ? 12 : pwMindestens();
    UI.openSheet("<h3>" + (hoch ? "Längeres Passwort für dein Konto" : "Passwort ändern") + "</h3>" + (hoch ? '<p class="sub">Deine Wörter bleiben dieselben. Nur das Schloss davor wird ausgetauscht. Danach legt COMMONS den verschlossenen Tresor auf dein Konto, mit diesem neuen Passwort.</p>' : '<p class="sub">Deine Wörter bleiben dieselben. Nur das Schloss davor wird ausgetauscht, auf diesem Gerät und, falls dort ein Tresor liegt, nach einer Prüfung auch auf deinem Konto.</p>') + '<label class="wl-pruef"><span class="pk-label">Jetziges Passwort</span><input type="password" class="wl-feld" id="wl-pw-alt" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label class="wl-pruef"><span class="pk-label">Neues Passwort, mindestens ' + min + ' Zeichen</span><input type="password" class="wl-feld" id="wl-pw-neu1" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label class="wl-pruef"><span class="pk-label">Noch einmal</span><input type="password" class="wl-feld" id="wl-pw-neu2" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label><p class="sub wl-msg" id="wl-pwa-msg" role="status"></p><div class="btn-row"><button type="button" class="btn" data-wl="pw-aendern-los"' + (hoch ? ' data-hoch="1"' : "") + ">" + (hoch ? "Ändern und aufs Konto legen" : "Ändern") + '</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>' + (hoch ? "" : '<p class="sub" style="margin-top:14px">Altes Passwort vergessen?</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="pw-woerter">Mit den zwölf Wörtern ändern</button></div>'), {
      schutz: true
    });
  }
  function sheetPasswortVergessen() {
    UI.openSheet('<h3>Passwort vergessen</h3><p class="sub">Das Passwort lässt sich nicht zurücksetzen und auch nicht auslesen, auch nicht vom Admin. Es ist der Schlüssel selbst, nicht eine Frage, die irgendwo beantwortet wird. Wäre es anders, könnte jeder mit Zugriff auf den Server deine Wallet öffnen.</p><p class="sub">Was es gibt, ist der Weg über deine <b>zwölf Wörter</b>. Damit setzt du die Wallet auf diesem Gerät neu auf und vergibst dabei ein neues Passwort. Dein Geld bleibt, wo es ist: es liegt in der Blockchain, nicht hier.</p><p class="sub">Hast du die Wörter nicht, kann dir niemand helfen. Das ist keine Härte von COMMONS, das gilt in jeder Wallet, die dir wirklich gehört.</p><div class="btn-row"><button type="button" class="btn" data-wl="' + (laden() ? "pw-woerter" : "zurueck") + '">' + (laden() ? "Mit den Wörtern ein neues Passwort setzen" : "Wörter einsetzen") + '</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function gasWort(x) {
    if (typeof x === "bigint") {
      return x.toString(16).padStart(64, "0");
    }
    return String(x).replace(/^0x/, "").toLowerCase().padStart(64, "0");
  }
  function gasAusHex(h) {
    var t = String(h).replace(/^0x/, "");
    var o = new Uint8Array(t.length / 2);
    for (var i = 0; i < o.length; i++) {
      o[i] = parseInt(t.substr(i * 2, 2), 16);
    }
    return o;
  }
  function gasZuHex(b) {
    var o = "";
    for (var i = 0; i < b.length; i++) {
      o += b[i].toString(16).padStart(2, "0");
    }
    return o;
  }
  var GAS_TYPEHASH = "7c7c6cdb67a18743f49ec6fa9b35f50d52ed05cbed4cc592e13b44501c1a2267";
  function gasDomain(k, vertrag) {
    return rpc(k, "eth_call", [ {
      to: vertrag,
      data: "0x3644e515"
    }, "latest" ]).then(function(r) {
      var t = String(r || "").replace(/^0x/, "");
      if (t.length !== 64) {
        throw new Error("Dieser Token kann keine unterschriebenen Zettel (EIP-3009). Für ihn geht das Vorstrecken nicht.");
      }
      return t;
    });
  }
  function gasZettelBauen(K, domain, an, gebuehr, nonce, meineAdresse, geheim) {
    var jetzt = Math.floor(Date.now() / 1e3);
    var gueltigAb = 0;
    var gueltigBis = jetzt + 3600;
    var struktur = GAS_TYPEHASH + gasWort(meineAdresse) + gasWort(an) + gasWort(BigInt(gebuehr)) + gasWort(BigInt(gueltigAb)) + gasWort(BigInt(gueltigBis)) + gasWort(nonce);
    var sh = K.keccak_256(gasAusHex(struktur));
    var voll = new Uint8Array(66);
    voll[0] = 25;
    voll[1] = 1;
    voll.set(gasAusHex(domain), 2);
    voll.set(sh, 34);
    var digest = K.keccak_256(voll);
    var sig = K.secp256k1.sign(digest, geheim);
    var wieder = sig.addRecoveryBit(sig.recovery).recoverPublicKey(digest).toRawBytes(false);
    var zurueck = "0x" + gasZuHex(K.keccak_256(wieder.slice(1)).slice(-20));
    if (zurueck.toLowerCase() !== String(meineAdresse).toLowerCase()) {
      throw new Error("Die Unterschrift ergibt nicht deine Adresse. Es wurde nichts abgeschickt.");
    }
    return {
      from: meineAdresse,
      to: an,
      value: String(gebuehr),
      validAfter: String(gueltigAb),
      validBefore: String(gueltigBis),
      nonce: nonce,
      v: 27 + sig.recovery,
      r: "0x" + sig.r.toString(16).padStart(64, "0"),
      s: "0x" + sig.s.toString(16).padStart(64, "0")
    };
  }
  var USDC_BEKANNT = {
    eth: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    base: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    arbitrum: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
    polygon: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
    sepolia: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"
  };
  function usdcBekannt(kettenId) {
    return USDC_BEKANNT[kettenId] ? USDC_BEKANNT[kettenId].toLowerCase() : null;
  }
  var GAS_GEBUEHR_MAX = {
    eth: 5e6,
    base: 5e5,
    arbitrum: 5e5,
    polygon: 5e5,
    sepolia: 1e6
  };
  function gasAngebotPruefen(kette2, a) {
    if (!a || a.kette !== kette2.id || Number(a.chain_id) !== Number(kette2.kette)) {
      throw new Error("Das Angebot passt nicht zu dieser Kette. Es wurde nichts unterschrieben.");
    }
    var soll = usdcBekannt(kette2.id);
    if (!soll || String(a.usdc || "").toLowerCase() !== soll) {
      throw new Error("Das Angebot nennt einen unbekannten USDC-Vertrag. Es wurde nichts unterschrieben.");
    }
    if (!/^0x[0-9a-fA-F]{40}$/.test(String(a.an || "")) || !/^\d{1,30}$/.test(String(a.gebuehr_usdc)) || !/^\d{1,30}$/.test(String(a.gas_wei)) || !/^0x[0-9a-fA-F]{64}$/.test(String(a.zettel_nonce || ""))) {
      throw new Error("Das Angebot hat eine unbekannte Form. Es wurde nichts unterschrieben.");
    }
    var max = GAS_GEBUEHR_MAX[kette2.id];
    if (!a.frei && (!max || BigInt(a.gebuehr_usdc) > BigInt(max))) {
      throw new Error("Die Gebühr liegt über der Obergrenze dieser Wallet. Nimm lieber den gewöhnlichen Weg.");
    }
    return a;
  }
  function gasTanken(w, passwort, kette2) {
    var ziel = stand.senden && stand.senden.an ? String(stand.senden.an).trim() : "";
    var gezeigt = stand.gasAngebot;
    stand.gasAngebot = null;
    var gleich = !!gezeigt && gezeigt.kette === kette2.id && gezeigt.ziel === ziel;
    var frisch = gleich && Number(gezeigt.a.gilt_bis) - 60 > Math.floor(Date.now() / 1e3);
    var angebotHolen = frisch ? Promise.resolve(gezeigt.a) : Api.call("gas_angebot", {
      kette: kette2.id,
      an: ziel
    }).then(function(b) {
      gasAngebotPruefen(kette2, b);
      if (!gleich || BigInt(b.gebuehr_usdc) > BigInt(gezeigt.a.gebuehr_usdc)) {
        stand.gasAngebot = {
          kette: kette2.id,
          ziel: ziel,
          a: b
        };
        var f = new Error("Das Angebot hat sich geändert. Bitte ansehen und noch einmal bestätigen.");
        f.neuesAngebot = b;
        throw f;
      }
      return b;
    });
    return angebotHolen.then(function(a) {
      gasAngebotPruefen(kette2, a);
      if (a.frei || String(a.gebuehr_usdc) === "0") {
        return Api.call("gas_tanken", {
          kette: kette2.id,
          an: ziel,
          adresse: w.adressen.evm
        });
      }
      return gasDomain(kette2, usdcBekannt(kette2.id)).then(function(domain) {
        return schluesselHolen(w, passwort, PFAD_EVM).then(function(h) {
          var zettel = gasZettelBauen(h.K, domain, a.an, a.gebuehr_usdc, a.zettel_nonce, w.adressen.evm, h.schluessel.privateKey);
          return Api.call("gas_tanken", {
            kette: kette2.id,
            an: ziel,
            zettel: zettel
          });
        });
      });
    }).then(function(e) {
      stand.guthaben = {};
      return e;
    });
  }
  var freiCache = {};
  function istUsdc(kette2, token2) {
    var soll = usdcBekannt(kette2.id);
    return !!(soll && token2 && String(token2.vertrag || "").toLowerCase() === soll);
  }
  function freiPruefen(kette2, an, token2) {
    if (!istUsdc(kette2, token2)) {
      return Promise.resolve(false);
    }
    var schluessel = kette2.id + "|" + String(an).toLowerCase();
    if (freiCache[schluessel] !== void 0) {
      return Promise.resolve(freiCache[schluessel]);
    }
    if (!/^0x[0-9a-fA-F]{40}$/.test(String(an))) {
      return Promise.resolve(false);
    }
    return Api.call("gas_angebot", {
      kette: kette2.id,
      an: an
    }).then(function(a) {
      freiCache[schluessel] = !!a.frei;
      return !!a.frei;
    }).catch(function() {
      return false;
    });
  }
  function freiSenden(w, passwort, kette2, token2, an, betrag) {
    if (!istUsdc(kette2, token2)) {
      return Promise.reject(new Error("Kostenlos geht nur mit USDC."));
    }
    return gasDomain(kette2, usdcBekannt(kette2.id)).then(function(domain) {
      return schluesselHolen(w, passwort, PFAD_EVM).then(null, function(eS) {
        try {
          if (eS && typeof eS === "object") {
            eS.vorDemSenden = true;
          }
        } catch (x) {}
        throw eS;
      }).then(function(h) {
        var nonce = "0x" + gasZuHex(crypto.getRandomValues(new Uint8Array(32)));
        var zettel = gasZettelBauen(h.K, domain, an, betrag, nonce, w.adressen.evm, h.schluessel.privateKey);
        return Api.call("wallet_frei_senden", {
          kette: kette2.id,
          zettel: zettel,
          token: token2.vertrag
        });
      });
    }).then(function(e) {
      stand.guthaben = {};
      return e;
    });
  }
  function sheetSendenFrei() {
    var s = stand.senden;
    var b = betragText(s.betrag, s.sache.stellen, 12);
    var echt = s.sache.kette.netz === "mainnet";
    UI.openSheet("<h3>" + (echt ? "Kostenlos an ein COMMONS-Konto" : "Im Testnetz, kostenlos") + '</h3><p class="sub gut">Der Empfänger ist ein COMMONS-Konto. <strong>Diese Überweisung kostet dich nichts.</strong> COMMONS zahlt die Gebühr des Netzes.</p><div class="wl-best"><div class="wl-best-zeile"><span>Betrag</span><span class="mono">' + esc(b ? b.text : "?") + " " + esc(s.sache.kurz) + '</span></div><div class="wl-best-zeile"><span>Gebühr für dich</span><span class="mono pos">0</span></div><div class="wl-best-zeile"><span>Kette</span><span>' + esc(s.sache.kette.name) + '</span></div></div><div class="wl-adresse"><div class="wl-adr-kopf"><span class="pk-label">An diese Adresse</span></div><div class="code-box mono wl-adr-text">' + esc(s.an) + '</div></div><p class="sub">Du unterschreibst hier auf dem Gerät einen Zettel über genau diesen Betrag an genau diese Adresse. COMMONS schickt ihn los und zahlt das Gas. <b>Ändern kann COMMONS daran nichts:</b> jede Änderung macht die Unterschrift ungültig, und der Vertrag weist sie ab.</p>' + (tresorOffen() ? '<p class="sub gut">Deine Wallet ist aufgesperrt, du brauchst kein Passwort.</p>' : '<label class="wl-pruef"><span class="pk-label">Dein Wallet-Passwort</span><input type="password" class="wl-feld" id="wl-frei-pw" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label>') + (echt ? '<label class="wl-pruef"><span class="pk-label">Tippe SENDEN, um zu bestätigen</span><input type="text" class="wl-feld mono" id="wl-frei-ok" autocomplete="off" autocapitalize="characters"></label>' : "") + '<p class="sub wl-msg" id="wl-frei-msg"></p><div class="btn-row"><button type="button" class="btn" data-wl="senden-frei">Kostenlos senden</button><button type="button" class="btn btn-ghost" data-wl="senden-ab">Abbrechen</button></div>');
  }
  function gasBlattZeigen(kette2, a, hinweis) {
    var ziel = stand.senden && stand.senden.an ? String(stand.senden.an).trim() : "";
    stand.gasAngebot = {
      kette: kette2.id,
      ziel: ziel,
      a: a
    };
    var frei = !!a.frei || String(a.gebuehr_usdc) === "0";
    var kosten = frei ? '<p class="sub gut">Der Empfänger ist auch ein COMMONS-Konto. <strong>Diese Überweisung ist für dich kostenlos</strong>, COMMONS übernimmt die Gebühr des Netzes ganz.</p>' : '<p class="sub">COMMONS legt das ' + esc(kette2.kurz) + " aus und holt sich <strong>" + esc(betragText(BigInt(a.gebuehr_usdc), a.usdc_stellen || 6, 6).text) + ' USDC</strong> zurück. Kein Aufschlag, nur was das Netz wirklich kostet.</p><p class="sub">Du unterschreibst dafür hier auf dem Gerät einen Zettel über genau diesen Betrag an die Vorstreckerwallet von COMMONS. Der kostet nichts und geht nicht an die Blockchain. Deine zwölf Wörter verlassen das Gerät nicht.</p><div class="wl-adresse"><div class="wl-adr-kopf"><span class="pk-label">Vorstreckerwallet</span></div><div class="code-box mono wl-adr-text">' + esc(a.an) + "</div></div>";
    UI.openSheet("<h3>Gas von COMMONS vorstrecken lassen</h3>" + (hinweis ? '<p class="sub neg">' + esc(hinweis) + "</p>" : "") + '<p class="sub">Auf <strong>' + esc(kette2.name) + "</strong> fehlt dir " + esc(kette2.kurz) + " für die Gebühr.</p>" + kosten + (frei || tresorOffen() ? "" : '<label class="wl-pruef"><span class="pk-label">Dein Wallet-Passwort</span><input type="password" class="wl-feld" id="wl-gas-pw" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label>') + '<p class="sub wl-msg" id="wl-gas-msg"></p><div class="btn-row"><button type="button" class="btn" data-wl="gas-los" data-kette="' + esc(kette2.id) + '" data-frei="' + (frei ? "1" : "0") + '">' + (frei ? "Gas holen" : "Vorstrecken lassen") + '</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function sheetGasTanken(kette2) {
    var ziel = stand.senden && stand.senden.an ? String(stand.senden.an).trim() : "";
    stand.gasAngebot = null;
    UI.openSheet('<h3>Gas von COMMONS vorstrecken lassen</h3><p class="sub">Wird geprüft …</p>');
    Api.call("gas_angebot", {
      kette: kette2.id,
      an: ziel
    }).then(function(a) {
      gasAngebotPruefen(kette2, a);
      gasBlattZeigen(kette2, a, "");
    }).catch(function(e) {
      UI.openSheet('<h3>Gas von COMMONS vorstrecken lassen</h3><p class="sub neg">' + esc(e.message) + '</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-action="close-sheet">Schließen</button></div>');
    });
  }
  function adresseNachricht(konto, commonsAdresse, evm, btc, zeit) {
    return "COMMONS: Wallet-Adresse mit Konto verknuepfen\nZweck: wallet_adresse_setzen\nKonto: " + konto + "\nCOMMONS-Adresse: " + commonsAdresse + "\nEVM: " + String(evm).toLowerCase() + "\n" + (btc ? "BTC: " + btc + "\n" : "") + "Zeit: " + zeit + "\nNur unterschreiben, wenn du das gerade selbst in COMMONS tust.";
  }
  function eip191Hash(K, text) {
    var m = (new TextEncoder).encode(text);
    var p = (new TextEncoder).encode("Ethereum Signed Message:\n" + m.length);
    var v = new Uint8Array(p.length + m.length);
    v.set(p);
    v.set(m, p.length);
    return K.keccak_256(v);
  }
  function adresseAusUnterschrift(K, digest, sig) {
    var roh = sig.recoverPublicKey(digest).toRawBytes(false);
    return "0x" + gasZuHex(K.keccak_256(roh.slice(1)).slice(-20));
  }
  function adresseNachweisen(w, passwort) {
    var p = Api.profile;
    if (!p || !p.id || !p.address) {
      return Promise.reject(new Error("Dein Konto ist gerade nicht geladen. Bitte neu anmelden."));
    }
    var evm = String(w.adressen.evm || "").toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(evm)) {
      return Promise.reject(new Error("Auf diesem Gerät liegt keine Ethereum-Adresse."));
    }
    var btc = w.adressen.btc ? String(w.adressen.btc) : "";
    if (btc && !/^[a-zA-Z0-9]{14,90}$/.test(btc)) {
      btc = "";
    }
    return schluesselHolen(w, passwort, PFAD_EVM).then(function(h) {
      var K = h.K;
      if (String(K.ethAdresse(h.schluessel.publicKey)).toLowerCase() !== evm) {
        throw new Error("Der Schlüssel passt nicht zur Adresse dieser Wallet. Es wurde nichts verknüpft.");
      }
      var zeit = Math.floor(Date.now() / 1e3);
      var digest = eip191Hash(K, adresseNachricht(p.id, String(p.address).toLowerCase(), evm, btc, zeit));
      var sig = K.secp256k1.sign(digest, h.schluessel.privateKey);
      if (adresseAusUnterschrift(K, digest, sig.addRecoveryBit(sig.recovery)) !== evm) {
        throw new Error("Die Unterschrift ergibt nicht deine Adresse. Es wurde nichts verknüpft.");
      }
      return {
        evm: evm,
        btc: btc,
        nachweis: "0x" + sig.r.toString(16).padStart(64, "0") + sig.s.toString(16).padStart(64, "0") + (sig.recovery ? "1c" : "1b"),
        nachweis_zeit: zeit
      };
    });
  }
  function adresseNachweisGueltig(K, j, gesucht) {
    try {
      var evm = String(j.evm || "").toLowerCase();
      var sigHex = String(j.nachweis || "").toLowerCase();
      var btc = j.btc ? String(j.btc) : "";
      if (!/^0x[0-9a-f]{40}$/.test(evm) || !/^0x[0-9a-f]{128}(1b|1c)$/.test(sigHex)) {
        return false;
      }
      if (!/^[0-9a-f-]{36}$/.test(String(j.konto || "")) || !Number.isSafeInteger(Number(j.nachweis_zeit))) {
        return false;
      }
      if (btc && !/^[a-zA-Z0-9]{14,90}$/.test(btc)) {
        return false;
      }
      if (String(j.address || "").toLowerCase() !== gesucht) {
        return false;
      }
      var digest = eip191Hash(K, adresseNachricht(j.konto, gesucht, evm, btc, Number(j.nachweis_zeit)));
      var sig = K.secp256k1.Signature.fromCompact(sigHex.slice(2, 130)).addRecoveryBit(sigHex.slice(130) === "1c" ? 1 : 0);
      if (sig.hasHighS()) {
        return false;
      }
      return adresseAusUnterschrift(K, digest, sig) === evm;
    } catch (e) {
      return false;
    }
  }
  function ohneNachweisText(name) {
    return "Die Adresse von " + (name || "dieser Person") + " kam ohne Nachweis, weil der COMMONS-Server noch auf einem älteren Stand läuft. Ohne Nachweis sendet COMMONS nicht, damit niemand eine fremde Adresse unterschieben kann. Nach dem nächsten Server-Update geht es. Bis dahin: lass dir die Adresse direkt geben und füge sie unter Wallet, Senden ein.";
  }
  function sheetAdresseVerknuepfen() {
    var w = laden();
    if (!w) {
      return;
    }
    UI.openSheet('<h3>Adresse verknüpfen</h3><p class="sub">Deine Wallet-Adresse wird mit deinem COMMONS-Konto verknüpft. Danach können dir andere über deine COMMONS-Adresse schicken, auch aus dem Chat. Die Verbindung zwischen Konto und Adresse liegt dann auf dem Server.</p><p class="sub">Damit niemand eine fremde Adresse an sein Konto hängen kann, unterschreibt deine Wallet dafür einen kurzen Text. Das kostet nichts und geht nicht an die Blockchain.</p><div class="wl-adresse"><div class="wl-adr-kopf"><span class="pk-label">Diese Adresse</span></div><div class="code-box mono wl-adr-text">' + esc(w.adressen.evm) + "</div></div>" + (tresorOffen() ? '<p class="sub gut">Deine Wallet ist aufgesperrt, du brauchst kein Passwort.</p>' : '<label class="wl-pruef"><span class="pk-label">Dein Wallet-Passwort</span><input type="password" class="wl-feld" id="wl-adr-pw" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label>') + '<p class="sub wl-msg" id="wl-adrn-msg"></p><div class="btn-row"><button type="button" class="btn" data-wl="adr-neu-los">Unterschreiben und verknüpfen</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
  }
  function sheetZurueckholen(anzahl, vorbelegung) {
    var n = anzahl === 24 ? 24 : 12;
    stand.zurueckAnzahl = n;
    UI.openSheet((stand.pwWoerter ? '<h3>Passwort mit den Wörtern ändern</h3><p class="sub">Deine Wallet bleibt dieselbe. Die Wörter beweisen, dass sie dir gehört; danach vergibst du ein neues Passwort, auf diesem Gerät und auf deinem Konto.</p>' : "<h3>Deine Wörter einsetzen</h3>") + '<p class="sub">Ein Wort je Feld, in genau der Reihenfolge von deinem Zettel. Du kannst auch alle auf einmal in das erste Feld einfügen, dann verteile ich sie selbst auf die Felder.</p><div class="wz-wahl" role="group" aria-label="Anzahl der Wörter"><button type="button" class="wz-wahl-knopf' + (n === 12 ? " an" : "") + '" data-wl="zurueck-12" aria-pressed="' + (n === 12) + '">12 Wörter</button><button type="button" class="wz-wahl-knopf' + (n === 24 ? " an" : "") + '" data-wl="zurueck-24" aria-pressed="' + (n === 24) + '">24 Wörter</button></div>' + woerterFelder(n) + '<p class="sub wl-msg" id="wl-zurueck-msg" role="status"></p><div id="wl-zurueck-warum"></div><p class="sub">Die Wörter werden hier auf diesem Gerät geprüft und verschlüsselt abgelegt. Sie gehen nirgendwohin.</p><div class="btn-row"><button type="button" class="btn" data-wl="zurueck-weiter">Weiter</button><button type="button" class="btn btn-ghost" data-wl="neu-abbrechen">Abbrechen</button></div>', {
      schutz: true
    });
    stand.adresseEgal = false;
    if (!stand.pwWoerter) {
      einrichtenMarkeSetzen("woerter");
    }
    woerterFelderBeleben(vorbelegung);
  }
  function woerterFelderBeleben(vorbelegung) {
    var felder = [];
    for (var i = 0; i < stand.zurueckAnzahl; i++) {
      var f = document.getElementById("wz-" + i);
      if (f) {
        felder.push(f);
      }
    }
    if (!felder.length) {
      return;
    }
    if (vorbelegung) {
      for (var v = 0; v < felder.length && v < vorbelegung.length; v++) {
        felder[v].value = vorbelegung[v] || "";
      }
    }
    function pruefeFeld(f2) {
      var w = (f2.value || "").trim().toLowerCase();
      if (f2.value !== w) {
        f2.value = w;
      }
      f2.classList.remove("wz-gut", "wz-schlecht");
      if (!w) {
        return;
      }
      var b = wortBekannt(w);
      if (b === null) {
        return;
      }
      f2.classList.add(b ? "wz-gut" : "wz-schlecht");
    }
    function stand_melden() {
      var leer = 0, schlecht = 0;
      felder.forEach(function(f2) {
        if (!(f2.value || "").trim()) {
          leer++;
        } else if (f2.classList.contains("wz-schlecht")) {
          schlecht++;
        }
      });
      if (schlecht) {
        melden("wl-zurueck-msg", schlecht === 1 ? "Ein Wort steht so nicht in der Liste der 2048 möglichen Wörter. Es ist rot markiert." : schlecht + " Wörter stehen so nicht in der Liste. Sie sind rot markiert.", false);
      } else if (leer) {
        melden("wl-zurueck-msg", "Noch " + leer + " von " + felder.length + " Feldern offen.", true);
      } else {
        melden("wl-zurueck-msg", "Alle " + felder.length + " Wörter stehen. Jetzt auf Weiter.", true);
      }
    }
    function verteilen(text, ab, eingefuegt) {
      var teile = String(text).toLowerCase().replace(/[^a-z]+/g, " ").trim().split(" ").filter(function(x) {
        return !!x;
      });
      if (!teile.length) {
        return;
      }
      if (ab === 0 && (teile.length === 24 && felder.length === 12 || teile.length === 12 && felder.length === 24)) {
        sheetZurueckholen(teile.length, teile);
        return;
      }
      var zuViele = teile.length > felder.length - ab;
      for (var i2 = 0; i2 < teile.length && ab + i2 < felder.length; i2++) {
        felder[ab + i2].value = teile[i2];
        pruefeFeld(felder[ab + i2]);
      }
      var ziel = Math.min(felder.length - 1, ab + teile.length);
      felder[ziel].focus();
      if (zuViele) {
        melden("wl-zurueck-msg", "Du hast " + teile.length + " Wörter eingefügt; eine Wallet hat 12 oder 24. Eingetragen sind nur die ersten " + (felder.length - ab) + ". Wähl oben 12 oder 24 und füge noch einmal ein.", false);
        return;
      }
      if (eingefuegt && ab === 0 && teile.length > 1 && teile.length < felder.length) {
        melden("wl-zurueck-msg", "Du hast " + teile.length + " Wörter eingefügt; eine Wallet hat " + felder.length + ". Es fehlt also etwas. Sieh auf deinem Zettel nach und trag die fehlenden in die leeren Felder ein.", false);
        return;
      }
      stand_melden();
    }
    felder.forEach(function(f2, i2) {
      f2.addEventListener("paste", function(ev) {
        var daten = ev.clipboardData || window.clipboardData;
        var t = daten ? daten.getData("text") : "";
        if (t && /[^a-zA-Z]/.test(t.trim())) {
          ev.preventDefault();
          verteilen(t, i2, true);
        }
      });
      f2.addEventListener("keydown", function(ev) {
        if (ev.key === " " || ev.key === "Enter") {
          ev.preventDefault();
          pruefeFeld(f2);
          if (i2 + 1 < felder.length) {
            felder[i2 + 1].focus();
          }
          stand_melden();
          return;
        }
        if (ev.key === "Backspace" && !(f2.value || "") && i2 > 0) {
          ev.preventDefault();
          felder[i2 - 1].focus();
        }
      });
      f2.addEventListener("input", function(ev) {
        if ((f2.value || "").indexOf(" ") >= 0) {
          verteilen(f2.value, i2, !!(ev && ev.inputType === "insertFromPaste"));
        }
      });
      f2.addEventListener("blur", function() {
        pruefeFeld(f2);
        stand_melden();
      });
    });
    libHolen().then(function() {
      felder.forEach(pruefeFeld);
      stand_melden();
    }).catch(function() {});
    felder[0].focus();
    stand_melden();
  }
  function adressenBauen(woerter) {
    return libHolen().then(function(K) {
      return K.ausWoertern(woerter, "").then(function(wurzel) {
        return {
          btc: K.btcAdresse(K.ableiten(wurzel, PFAD_BTC).publicKey, "mainnet"),
          btcTest: K.btcAdresse(K.ableiten(wurzel, PFAD_BTC_TEST).publicKey, "testnet"),
          evm: K.ethAdresse(K.ableiten(wurzel, PFAD_EVM).publicKey)
        };
      });
    });
  }
  function walletSichern(woerter, passwort, darf) {
    return adressenBauen(woerter).then(function(adressen) {
      return einschliessen(woerter, passwort).then(function(tresor) {
        if (darf && !darf()) {
          var verw = new Error("Zu deinem Schutz verworfen.");
          verw.verworfen = true;
          throw verw;
        }
        var w = {
          v: 1,
          erstellt: (new Date).toISOString(),
          woerterAnzahl: woerter.split(" ").length,
          tresor: tresor,
          adressen: adressen,
          pfade: {
            btc: PFAD_BTC,
            btcTest: PFAD_BTC_TEST,
            evm: PFAD_EVM
          }
        };
        sichern(w);
        return w;
      });
    });
  }
  function walletAusTresor(t, adressen, anzahl) {
    return {
      v: 1,
      erstellt: (new Date).toISOString(),
      woerterAnzahl: anzahl,
      tresor: t,
      adressen: adressen,
      pfade: {
        btc: PFAD_BTC,
        btcTest: PFAD_BTC_TEST,
        evm: PFAD_EVM
      }
    };
  }
  function evmAusTresor(t, pw) {
    return aufschliessen(t, pw).then(function(woerter) {
      return libHolen().then(function(K) {
        if (!K.validateMnemonic(woerter, K.wordlist)) {
          throw fallFehler("P4", "Der Tresor ließ sich öffnen, aber sein Inhalt ist keine gültige Wallet.");
        }
        return K.ausWoertern(woerter, "").then(function(wurzel) {
          var evm = "";
          try {
            evm = String(K.ethAdresse(K.ableiten(wurzel, PFAD_EVM).publicKey));
          } finally {
            try {
              if (wurzel.wipePrivateData) {
                wurzel.wipePrivateData();
              }
            } catch (e) {}
          }
          return evm;
        });
      });
    });
  }
  function verknuepfteAdresse() {
    return verknuepfteAdressePruefen().then(function(r) {
      return r.evm;
    });
  }
  function verknuepfteAdressePruefen() {
    if (!window.Api || !Api.loggedIn()) {
      return Promise.resolve({
        evm: null,
        fehler: false
      });
    }
    var ruf = Api.rufLeise || Api.call;
    return ruf("wallet_adresse_meine", {}).then(function(j) {
      if (!j || typeof j !== "object" || !("adresse" in j)) {
        return {
          evm: null,
          fehler: true
        };
      }
      var a = j.adresse;
      return {
        evm: a && a.bewiesen === true && typeof a.evm === "string" && /^0x[0-9a-fA-F]{40}$/.test(a.evm) ? a.evm : null,
        fehler: false
      };
    }, function() {
      return {
        evm: null,
        fehler: true
      };
    });
  }
  function freiWarumHtml() {
    var f = stand.frei;
    var rest = Math.max(0, Math.ceil((f.sperreBis - Date.now()) / 1e3));
    if (rest > 0 && f.fall === "K7") {
      return warumHtml("K7", {
        knoepfe: [ {
          wl: "zurueck",
          text: "Mit den zwölf Wörtern",
          art: "ghost"
        } ],
        schritte: [ "Warte, bis die Zeit auf dem Knopf „Freischalten“ abgelaufen ist.", "Gib dann dein Wallet-Passwort noch einmal ein und tippe auf „Freischalten“.", "Kommt diese Meldung wieder, warte bis zu einer Stunde. Oder nimm deine zwölf Wörter." ]
      });
    }
    if (rest > 0) {
      return warumHtml("P2");
    }
    if (f.fall === "K7") {
      return warumHtml("K7", {
        nochmal: "freischalten",
        schritte: [ "Die Wartezeit ist um. Gib oben dein Wallet-Passwort noch einmal ein.", "Tippe auf „Noch einmal“.", "Kommt diese Meldung wieder, warte bis zu einer Stunde." ]
      });
    }
    if (f.fall) {
      var mitNochmal = !!(WARUM[f.fall] && (WARUM[f.fall].knoepfe || []).some(function(k) {
        return k.nochmal;
      }));
      return warumHtml(f.fall, {
        nochmal: f.fall === "P1" ? "frei-fokus" : "freischalten",
        genauer: f.genauer,
        vorne: f.fall !== "P1" && mitNochmal ? [ "Gib oben dein Wallet-Passwort ein; nach einem Fehler ist das Feld zu deinem Schutz leer." ] : void 0
      });
    }
    return "";
  }
  var freiUhr = null;
  function freiUhrStarten() {
    if (freiUhr) {
      return;
    }
    freiUhr = setInterval(function() {
      var rest = Math.ceil((stand.frei.sperreBis - Date.now()) / 1e3);
      var k = document.querySelector('.wl-frei [data-wl="freischalten"]');
      if (!k) {
        clearInterval(freiUhr);
        freiUhr = null;
        return;
      }
      if (rest > 0) {
        k.disabled = true;
        k.textContent = "Noch " + rest + " s";
        return;
      }
      clearInterval(freiUhr);
      freiUhr = null;
      k.disabled = false;
      k.textContent = "Freischalten";
      var box = document.getElementById("wl-frei-warum");
      if (box) {
        box.innerHTML = freiWarumHtml();
      }
    }, 1e3);
  }
  function freischalten(knopf) {
    var f = stand.frei;
    var feld = document.getElementById("wl-frei-pw");
    var pw = feld ? feld.value : "";
    if (f.laeuft || Date.now() < f.sperreBis) {
      return;
    }
    if (!pw) {
      melden("wl-frei-msg", f.fall ? "Zu deinem Schutz ist das Feld nach dem Fehler leer. Gib dein Wallet-Passwort noch einmal ein und tippe dann auf „Freischalten“." : "Gib zuerst dein Wallet-Passwort ein.", false);
      if (feld) {
        feld.focus();
      }
      return;
    }
    var runde = stand.tresorRunde;
    f.laeuft = true;
    f.fall = null;
    f.genauer = "";
    f.wartet = null;
    var box = document.getElementById("wl-frei-warum");
    if (box) {
      box.innerHTML = "";
    }
    if (knopf) {
      knopf.disabled = true;
    }
    var st = stand.serverTresor;
    var vorhanden = stand.kontoTresor || (st && !st.nurStand && st.daten ? st : null);
    melden("wl-frei-msg", vorhanden ? "Wird geöffnet, das dauert einen Moment …" : "Dein Tresor wird vom Konto geholt …", true);
    var holen2 = vorhanden ? Promise.resolve(vorhanden) : tresorServerHolen().then(function(j) {
      var t = tresorAusAntwort(j);
      if (!t) {
        throw fallFehler("K6", "Eben stand noch ein Tresor auf dem Konto, jetzt kam keiner an.");
      }
      if (runde === stand.tresorRunde) {
        stand.kontoTresor = t;
      }
      return t;
    });
    var tresor = null, adressen = null, anzahl = 12;
    holen2.then(function(t) {
      tresor = t;
      melden("wl-frei-msg", "Wird geöffnet, das dauert einen Moment …", true);
      return new Promise(function(r) {
        setTimeout(r, 60);
      }).then(function() {
        return aufschliessen(t, pw);
      });
    }).then(function(woerter) {
      pw = null;
      var feldJetzt = document.getElementById("wl-frei-pw");
      if (feldJetzt) {
        feldJetzt.value = "";
      }
      return libHolen().then(function(K) {
        if (!K.validateMnemonic(woerter, K.wordlist)) {
          throw fallFehler("P4", "Der Tresor ließ sich öffnen, aber sein Inhalt ist keine gültige Wallet.");
        }
        anzahl = woerter.split(" ").length;
        return adressenBauen(woerter);
      });
    }).then(function(a) {
      adressen = a;
      return verknuepfteAdressePruefen();
    }).then(function(adr) {
      f.laeuft = false;
      if (runde !== stand.tresorRunde || laden()) {
        return;
      }
      var neu = walletAusTresor(tresor, adressen, anzahl);
      if (adr.fehler) {
        f.wartet = neu;
        f.fall = "W5c";
        zeigeLeer();
        freiWarumZeigen();
        return;
      }
      var soll = adr.evm;
      if (soll && !gleicheAdresse(soll, adressen.evm)) {
        f.wartet = neu;
        f.fall = "W5b";
        zeigeLeer();
        freiWarumZeigen();
        return;
      }
      freiFertig(neu);
    }).catch(function(e) {
      pw = null;
      f.laeuft = false;
      if (runde !== stand.tresorRunde) {
        return;
      }
      var fall = fehlerFall(e, "holen");
      if (fall === "P1") {
        f.fehl++;
        if (f.fehl >= 10) {
          f.sperreBis = Date.now() + 3e5;
        } else if (f.fehl >= 5) {
          f.sperreBis = Date.now() + 3e4;
        }
      }
      if (fall === "K7") {
        f.sperreBis = Date.now() + 6e4;
      }
      if (fall === "K4" || fall === "K5" || fall === "K6") {
        stand.kontoTresor = null;
      }
      if (fall === "P4" && tresor) {
        stand.kontoKaputt = {
          fall: "P4",
          kennung: tresorKennung(tresor)
        };
      }
      f.fall = fall;
      f.genauer = fehlerGenauer(fall, e);
      if (document.body.getAttribute("data-route") !== "wallet" || laden()) {
        return;
      }
      var boxF = document.getElementById("wl-frei-warum");
      var knopfF = document.querySelector('.wl-frei [data-wl="freischalten"]');
      var feldF = document.getElementById("wl-frei-pw");
      if (!boxF || !knopfF || !feldF) {
        zeigeLeer();
        freiWarumZeigen();
        return;
      }
      melden("wl-frei-msg", "", true);
      boxF.innerHTML = freiWarumHtml();
      if (fall === "P1") {
        freiFeldBaldLeeren();
      } else {
        feldZu(feldF);
      }
      if (Date.now() < f.sperreBis) {
        knopfF.disabled = true;
        knopfF.textContent = "Noch " + Math.ceil((f.sperreBis - Date.now()) / 1e3) + " s";
        freiUhrStarten();
      } else {
        knopfF.disabled = fall === "K4" || fall === "K5";
        knopfF.textContent = "Freischalten";
        if (fall === "P1" && feldF.select) {
          feldF.select();
        }
      }
      freiWarumZeigen();
    });
  }
  function freiFertig(neu) {
    try {
      sichern(neu);
    } catch (e) {
      stand.frei.fall = "S3";
      zeigeLeer();
      return;
    }
    stand.frei = freiLeer();
    stand.kontoPwBestaetigt = true;
    pwSpaeterSetzen(false);
    einrichtenMarkeWeg();
    UI.toast("Deine Wallet ist auf diesem Gerät freigeschaltet.");
    neuZeichnen();
  }
  var abgleich = null;
  function abgleichBlatt(inhalt, opt) {
    UI.openSheet('<div id="wl-ka">' + inhalt + "</div>", {
      schutz: true,
      fest: !!(opt && opt.fest)
    });
    var alt = document.getElementById("wl-ka-alt");
    if (alt) {
      alt.addEventListener("keydown", function(ev) {
        if (ev.key !== "Enter") {
          return;
        }
        ev.preventDefault();
        var k = document.querySelector('#wl-ka [data-wl="ka-alt"]');
        if (k && !k.disabled) {
          k.click();
        }
      });
    }
  }
  function kontoAbgleich(w, pw, opt) {
    opt = opt || {};
    abgleich = {
      w: w,
      pw: pw || null,
      bisherig: opt.bisherig || null,
      nurWennDa: !!opt.nurWennDa,
      neu: !!opt.neu,
      laenge: pw ? String(pw).length : 0,
      kontoT: null,
      bereit: null,
      runde: stand.tresorRunde,
      nach: opt.nach || ""
    };
    abgleichLos(abgleich);
  }
  function hochladen(z, ersetzen) {
    if (z.neu && ersetzen) {
      return Promise.reject(fallFehler("W6n"));
    }
    if (abgleich !== z) {
      var weg = new Error("Der Abgleich ist beendet.");
      weg.verworfen = true;
      return Promise.reject(weg);
    }
    return tresorServerSichern(z.w.tresor, ersetzen, z.laenge);
  }
  function abgleichLos(z) {
    if (!z) {
      return;
    }
    abgleichBlatt('<h3>Tresor auf deinem Konto</h3><p class="sub wl-laeuft" role="status">Dein Tresor wird mit deinem Konto abgeglichen …</p>');
    var schritt;
    if (z.neu) {
      schritt = stand.serverTresor && !stand.serverTresorFehler ? Promise.resolve("neben") : hochladen(z, false).then(function() {
        return "neu";
      }, function(e) {
        if (e && e.status === 409) {
          return "neben";
        }
        throw e;
      });
    } else if (z.bereit) {
      schritt = hochladen(z, true).then(function() {
        return z.bereit === "ersetzen" ? "ersetzt" : "umgestellt";
      });
    } else if (z.kontoT) {
      schritt = abgleichPruefen(z, z.kontoT);
    } else if (stand.serverTresor && !stand.serverTresorFehler) {
      schritt = abgleichHolen(z);
    } else if (z.nurWennDa) {
      schritt = Api.call("wallet_tresor_stand").then(function(j) {
        if (!j || typeof j.da !== "boolean") {
          throw new Error("Die Antwort des Servers war nicht lesbar.");
        }
        return j.da ? abgleichHolen(z) : "nur-geraet";
      });
    } else {
      schritt = hochladen(z, false).then(function() {
        return "neu";
      }, function(e) {
        if (e && e.status === 409) {
          return abgleichHolen(z);
        }
        throw e;
      });
    }
    schritt.then(function(erg) {
      if (abgleich !== z || z.runde !== stand.tresorRunde) {
        return;
      }
      if (erg === "neben") {
        if (!stand.serverTresor || stand.serverTresorFehler) {
          stand.serverTresor = {
            nurStand: true
          };
          stand.serverTresorFehler = null;
          stand.serverTresorFehlerObj = null;
        }
        stand.kontoPwBestaetigt = false;
        abgleichFehler(z, fallFehler("W6n"));
        nachAbgleichZeichnen();
        return;
      }
      abgleichErgebnis(z, erg);
    }).catch(function(e) {
      if (abgleich !== z || z.runde !== stand.tresorRunde) {
        return;
      }
      abgleichFehler(z, e);
    });
  }
  function abgleichHolen(z) {
    return tresorServerHolen().then(function(j) {
      var t = tresorAusAntwort(j);
      if (!t) {
        if (z.nurWennDa) {
          return "nur-geraet";
        }
        return hochladen(z, false).then(function() {
          return "neu";
        });
      }
      z.kontoT = t;
      stand.kontoTresor = t;
      if (!stand.serverTresor || stand.serverTresorFehler) {
        stand.serverTresor = {
          nurStand: true
        };
        stand.serverTresorFehler = null;
        stand.serverTresorFehlerObj = null;
        stand.serverTresorOhneFaktor = false;
      }
      return abgleichPruefen(z, t);
    });
  }
  function abgleichPruefen(z, t) {
    var pw = z.pw, bisherig = z.bisherig;
    z.pw = null;
    z.bisherig = null;
    var soll = String(z.w.adressen && z.w.adressen.evm || "");
    var mit = function(kandidat) {
      return kandidat ? evmAusTresor(t, kandidat) : Promise.reject(fallFehler("K8"));
    };
    return mit(pw).then(function(evm) {
      pw = null;
      if (!gleicheAdresse(evm, soll)) {
        throw fallFehler("W6");
      }
      return "gleich";
    }, function(e) {
      pw = null;
      if (!(e && (e.fall === "K8" || e.name === "OperationError"))) {
        throw e;
      }
      if (!(z.laenge >= 12)) {
        bisherig = null;
        throw fallFehler("P3k");
      }
      if (stand.kontoKaputt && stand.kontoKaputt.kennung === tresorKennung(t)) {
        bisherig = null;
        throw fallFehler(stand.kontoKaputt.fall);
      }
      return mit(bisherig).then(function(evm) {
        bisherig = null;
        if (!gleicheAdresse(evm, soll)) {
          throw fallFehler("W6");
        }
        z.bereit = "umstellen";
        return hochladen(z, true).then(function() {
          return "umgestellt";
        });
      }, function(e2) {
        bisherig = null;
        if (e2 && (e2.fall === "K8" || e2.name === "OperationError")) {
          throw fallFehler("K8");
        }
        throw e2;
      });
    });
  }
  function nachAbgleichZeichnen() {
    var w = laden();
    if (w && document.body.getAttribute("data-route") === "wallet") {
      zeichneNur(w);
    }
  }
  function abgleichErgebnis(z, erg) {
    abgleich = null;
    z.pw = null;
    z.bisherig = null;
    if (erg === "nur-geraet") {
      UI.closeSheet();
      stand.serverTresor = null;
      UI.toast((z.nach ? z.nach + " " : "") + "Auf deinem Konto liegt kein Tresor; dort ändert sich nichts.");
      nachAbgleichZeichnen();
      return;
    }
    if (erg === "gleich") {
      stand.serverTresor = stand.kontoTresor || stand.serverTresor || {
        nurStand: true
      };
    } else {
      stand.serverTresor = z.w.tresor;
      stand.kontoTresor = z.w.tresor;
    }
    stand.serverTresorFehler = null;
    stand.serverTresorFehlerObj = null;
    stand.serverTresorOhneFaktor = false;
    stand.kontoPwBestaetigt = true;
    pwSpaeterSetzen(false);
    stand.kontoKaputt = null;
    var titel = erg === "neu" ? "Dein Tresor liegt jetzt auf deinem Konto" : erg === "gleich" ? "Dein Passwort gilt überall" : erg === "ersetzt" ? "Der Tresor auf deinem Konto ist ersetzt" : "Umgestellt: dein Passwort gilt jetzt überall";
    var satz = erg === "neu" ? "Am nächsten Gerät reicht nach dem Anmelden dein Wallet-Passwort. Der Server hat nur den verschlossenen Tresor; öffnen kann ihn nur dein Passwort." : erg === "gleich" ? "Auf deinem Konto lag schon diese Wallet, und sie geht mit diesem Passwort auf." : erg === "ersetzt" ? "Auf deinem Konto liegt jetzt der Tresor dieses Geräts, verschlossen mit diesem Passwort." : "Der Tresor auf deinem Konto ist jetzt mit diesem Passwort verschlossen. Das bisherige gilt dort nicht mehr.";
    abgleichBlatt('<div class="wl-warum wl-warum-gut" role="status"><h3>' + esc(titel) + "</h3>" + (z.nach ? '<p class="sub">' + esc(z.nach) + "</p>" : "") + '<p class="sub">' + esc(satz) + '</p><div class="btn-row"><button type="button" class="btn" data-action="close-sheet">Fertig</button></div></div>');
    nachAbgleichZeichnen();
  }
  function abgleichErsetzenHtml(fall) {
    var schritte = [ "Deine Wallet ist auf diesem Gerät gespeichert.", "Tippe ERSETZEN ein und dann auf „Ersetzen“. Danach liegt auf deinem Konto ein frischer Tresor mit dem Passwort dieses Geräts.", "Oder „So lassen“: dann kommst du an anderen Geräten nur mit deinen zwölf Wörtern an die Wallet." ];
    if (fall === "K5") {
      schritte.push("Sag dem Admin Bescheid, dass der Tresor auf deinem Konto ungewöhnlich aussah.");
    }
    return warumHtml(fall, {
      schritte: schritte,
      mitte: '<label class="wl-pruef"><span class="pk-label">Tippe ERSETZEN, um es zu bestätigen</span><input type="text" class="wl-feld mono" id="wl-ka-ersetzen" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><p class="sub wl-msg" id="wl-ka-msg" role="status"></p>',
      knoepfe: [ {
        wl: "ka-ersetzen",
        text: "Ersetzen",
        art: "danger"
      }, {
        wl: "ka-zu",
        text: "So lassen",
        art: "ghost"
      } ]
    });
  }
  function abgleichFehler(z, e) {
    var fall = fehlerFall(e, "sichern");
    var kopf2 = "<h3>Tresor auf deinem Konto</h3>" + (z.nach ? '<p class="sub">' + esc(z.nach) + "</p>" : "");
    if (z.neu && [ "K8", "W6", "W7", "P4", "K4", "K5" ].indexOf(fall) >= 0) {
      fall = "W6n";
    }
    if (fall === "W6n" || fall === "P3k") {
      abgleich = null;
      abgleichBlatt(kopf2 + warumHtml(fall));
      return;
    }
    if (fall === "K8") {
      var altFalsch = !!z.altGetippt;
      z.altGetippt = false;
      z.k8 = true;
      abgleichBlatt(kopf2 + warumHtml("K8", {
        mitte: '<label class="wl-pruef"><span class="pk-label">Bisheriges Wallet-Passwort (das auf dem Konto)</span><input type="password" class="wl-feld" id="wl-ka-alt" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"></label><p class="sub wl-msg" id="wl-ka-msg" role="status"></p>'
      }), {
        fest: true
      });
      if (altFalsch) {
        melden("wl-ka-msg", "Das bisherige Passwort passt nicht. Prüf Groß- und Kleinschreibung und gib es noch einmal ein, oder tippe „Ich weiß es nicht mehr“.", false);
        var lab = document.querySelector("#wl-ka .wl-pruef");
        karteInsBild(document.getElementById("wl-ka-msg"), lab);
      }
      return;
    }
    if (fall === "W6" || fall === "A1" || fall === "A2" || fall === "A3" || fall === "A4" || fall === "A5") {
      abgleich = null;
      var optA = {};
      if (fall === "A5") {
        optA = {
          schritte: [ "Deine Wallet ist auf diesem Gerät gespeichert; nur das Ablegen auf dem Konto braucht eine Bestätigung.", "Richte im Profil unter Zwei-Faktor einen Weg ein, der hier geht (Freigabe vom Hauptgerät oder Reservecodes).", "Tippe danach in den Einstellungen der Wallet auf „Tresor auf mein Konto legen“." ],
          knoepfe: [ {
            action: "zf-hin",
            text: "Zwei-Faktor im Profil"
          }, {
            wl: "ka-zu",
            text: "Später",
            art: "ghost"
          } ]
        };
      } else if (fall !== "W6") {
        optA = {
          knoepfe: (WARUM[fall].knoepfe || []).concat([ {
            wl: "ka-zu",
            text: "Später",
            art: "ghost"
          } ])
        };
      }
      abgleichBlatt(kopf2 + warumHtml(fall, optA));
      return;
    }
    if (fall === "P4" || fall === "K4" || fall === "K5") {
      abgleichBlatt(kopf2 + abgleichErsetzenHtml(fall), {
        fest: true
      });
      return;
    }
    abgleichBlatt(kopf2 + warumHtml(fall, {
      nochmal: "ka-nochmal",
      genauer: fehlerGenauer(fall, e),
      knoepfe: [ {
        nochmal: true,
        text: fall === "K3" ? "Mit Passkey oder Reservecode bestätigen" : "Noch einmal"
      }, {
        wl: "ka-zu",
        text: "Später",
        art: "ghost"
      } ]
    }));
  }
  function vergessen() {
    stand.tresorRunde++;
    stand.serverTresor = void 0;
    stand.serverTresorFehler = null;
    stand.serverTresorFehlerObj = null;
    stand.serverTresorOhneFaktor = false;
    stand.tresorLaeuft = false;
    stand.kontoTresor = null;
    stand.kontoPwBestaetigt = false;
    stand.kontoKaputt = null;
    stand.adresseEgal = false;
    stand.frei = freiLeer();
    stand.woerter = null;
    stand.pruefStellen = null;
    stand.pwWoerter = false;
    abgleich = null;
    hgHinweis = null;
    clearTimeout(hgWecker);
  }
  function nachBlattZuSpaeter() {
    if (document.querySelector(".n-frage-ebene")) {
      setTimeout(nachBlattZuSpaeter, 250);
      return;
    }
    nachBlattZu();
  }
  function nachBlattZu() {
    if (UI.sheetOpen()) {
      return;
    }
    abgleich = null;
    stand.woerter = null;
    stand.pruefStellen = null;
    stand.pwWoerter = false;
    if (document.body.getAttribute("data-route") === "wallet" && !laden() && einrichtenMarke()) {
      zeigeLeer();
    }
  }
  var OFFEN_DAUER = 15 * 60 * 1e3;
  var OFFEN_HOECHSTENS = 30 * 60 * 1e3;
  var VERBORGEN_HOECHSTENS = 2 * 60 * 1e3;
  var uhrJetzt = Date.now.bind(Date);
  var offenerTresor = null;
  var verborgenSeit = 0;
  function evmVon(w) {
    return w && w.adressen && typeof w.adressen.evm === "string" ? w.adressen.evm.toLowerCase() : "";
  }
  function tresorOffen() {
    if (!offenerTresor) {
      return false;
    }
    var t = uhrJetzt();
    if (t >= offenerTresor.bis || t >= offenerTresor.ende || evmVon(laden()) !== offenerTresor.evm) {
      tresorZusperren();
      return false;
    }
    return true;
  }
  function tresorZusperren() {
    var o = offenerTresor;
    offenerTresor = null;
    if (!o) {
      return;
    }
    clearTimeout(o.wecker);
    try {
      if (o.wurzel && typeof o.wurzel.wipePrivateData === "function") {
        o.wurzel.wipePrivateData();
      }
    } catch (e) {}
    o.wurzel = null;
  }
  function weckerStellen() {
    if (!offenerTresor) {
      return;
    }
    clearTimeout(offenerTresor.wecker);
    var rest = Math.max(0, Math.min(offenerTresor.bis, offenerTresor.ende) - uhrJetzt());
    offenerTresor.wecker = setTimeout(function() {
      tresorOffen();
    }, rest + 50);
  }
  function fristSchieben() {
    if (!offenerTresor) {
      return;
    }
    offenerTresor.bis = Math.min(uhrJetzt() + OFFEN_DAUER, offenerTresor.ende);
    weckerStellen();
  }
  var verborgenWecker = null;
  var hgHinweis = null;
  var hgWecker = null;
  var HG_SATZ = "Zu deinem Schutz wurde dein Passwort aus dem Feld gelöscht, als COMMONS im Hintergrund war. Gib es noch einmal ein.";
  var geheimRunde = 0;
  function geheimesVerwerfen(imHintergrund) {
    geheimRunde++;
    var hatteWoerter = !!stand.woerter;
    var warPwWoerter = !!stand.pwWoerter;
    stand.woerter = null;
    stand.pruefStellen = null;
    freiFeldLeeren();
    var z = abgleich;
    var brauchtePw = !!(z && !z.neu && !z.bereit && (z.pw || z.bisherig));
    if (z) {
      z.pw = null;
      z.bisherig = null;
    }
    if (brauchtePw) {
      abgleich = null;
    }
    var root = document.getElementById("sheet-root");
    var karte = root ? root.querySelector(".sheet-card") : null;
    var neuWoerter = !!(karte && karte.querySelector('.wl-gitter, [data-wl="neu-pruefen-ok"], [data-wl="neu-sichern"]'));
    var woerterBlatt = !!(karte && (neuWoerter || karte.querySelector('.wz-feld, [data-wl="zurueck-sichern"], [data-wl="pw-woerter-sichern"]')));
    var getippt = false;
    if (karte) {
      var wf = karte.querySelectorAll('.wz-feld, [id^="wl-p-"]');
      for (var i = 0; i < wf.length; i++) {
        if (wf[i].value) {
          getippt = true;
        }
      }
    }
    if (woerterBlatt && (hatteWoerter || neuWoerter || getippt)) {
      stand.pwWoerter = false;
      UI.closeSheet();
      if (imHintergrund) {
        hgHinweis = neuWoerter ? "H1n" : warPwWoerter ? "H1p" : "H1";
        if (!laden() && einrichtenMarke()) {
          einrichtenMarkeSetzen(neuWoerter ? "hg-neu" : "hg");
        }
      }
      return;
    }
    if (brauchtePw) {
      if (karte && karte.querySelector("#wl-ka")) {
        if (imHintergrund) {
          abgleichBlatt("<h3>Tresor auf deinem Konto</h3>" + warumHtml("H2"));
        } else {
          UI.closeSheet();
        }
      } else if (imHintergrund) {
        hgHinweis = "H2";
      }
    }
    if (!karte) {
      return;
    }
    var felder = karte.querySelectorAll('input[type="password"], input[data-auge]');
    var geleert = 0;
    for (var j = 0; j < felder.length; j++) {
      if (felder[j].value) {
        feldZu(felder[j]);
        geleert++;
      }
    }
    if (geleert && imHintergrund) {
      var p = karte.querySelector(".wl-hg-satz");
      if (!p) {
        p = document.createElement("p");
        p.className = "sub wl-hg-satz";
        p.setAttribute("role", "status");
        var kopfEl = karte.querySelector("h3, .sheet-title");
        if (kopfEl && kopfEl.parentNode) {
          kopfEl.parentNode.insertBefore(p, kopfEl.nextSibling);
        } else {
          karte.insertBefore(p, karte.firstChild);
        }
      }
      p.textContent = HG_SATZ;
    }
  }
  function hgHinweisZeigen() {
    clearTimeout(hgWecker);
    if (!hgHinweis || document.hidden) {
      return;
    }
    if (document.body.getAttribute("data-route") !== "wallet") {
      hgHinweis = null;
      return;
    }
    if (document.getElementById("fb-karte")) {
      hgWecker = setTimeout(hgHinweisZeigen, 800);
      return;
    }
    var art = hgHinweis;
    hgHinweis = null;
    var fall = art === "H1p" ? "H1" : art;
    if (fall === "H2") {
      abgleichBlatt("<h3>Tresor auf deinem Konto</h3>" + warumHtml("H2"));
      return;
    }
    var knoepfe = art === "H1p" ? [ {
      wl: "pw-woerter",
      text: "Wörter noch einmal eingeben"
    } ] : WARUM[fall].knoepfe || [];
    UI.openSheet(warumHtml(fall, {
      knoepfe: knoepfe.concat([ {
        action: "close-sheet",
        text: "Schließen",
        art: "ghost"
      } ])
    }), {
      schutz: true
    });
    if (!laden() && document.body.getAttribute("data-route") === "wallet") {
      zeigeLeer();
    }
  }
  function zusperrenGanz(imHintergrund) {
    tresorZusperren();
    geheimesVerwerfen(!!imHintergrund);
  }
  window.addEventListener("pagehide", function(ev) {
    zusperrenGanz(!(ev && ev.persisted === false));
  });
  window.addEventListener("pageshow", function(ev) {
    if (ev && ev.persisted) {
      hgHinweisZeigen();
    }
  });
  document.addEventListener("visibilitychange", function() {
    clearTimeout(verborgenWecker);
    if (document.hidden) {
      freiFeldLeeren();
      verborgenSeit = uhrJetzt();
      verborgenWecker = setTimeout(function() {
        if (document.hidden) {
          zusperrenGanz(true);
        }
      }, VERBORGEN_HOECHSTENS);
      return;
    }
    if (verborgenSeit && uhrJetzt() - verborgenSeit > VERBORGEN_HOECHSTENS) {
      zusperrenGanz(true);
    }
    verborgenSeit = 0;
    hgHinweisZeigen();
  });
  function schluesselHolen(w, passwort, pfad) {
    if (offenerTresor && evmVon(w) !== offenerTresor.evm) {
      tresorZusperren();
    }
    if (tresorOffen()) {
      fristSchieben();
      var wurzel = offenerTresor.wurzel;
      return libHolen().then(function(K) {
        return {
          K: K,
          schluessel: K.ableiten(wurzel, pfad)
        };
      });
    }
    return aufschliessen(w.tresor, passwort).then(function(woerter) {
      return libHolen().then(function(K) {
        return K.ausWoertern(woerter, "").then(function(wurzel2) {
          woerter = null;
          var evm = evmVon(w);
          var passt = false;
          try {
            passt = !!evm && String(K.ethAdresse(K.ableiten(wurzel2, PFAD_EVM).publicKey)).toLowerCase() === evm;
          } catch (e) {
            passt = false;
          }
          if (passt) {
            tresorZusperren();
            var t = uhrJetzt();
            offenerTresor = {
              wurzel: wurzel2,
              bis: t + OFFEN_DAUER,
              ende: t + OFFEN_HOECHSTENS,
              evm: evm,
              wecker: null
            };
            weckerStellen();
          }
          return {
            K: K,
            schluessel: K.ableiten(wurzel2, pfad)
          };
        });
      });
    });
  }
  function sendeSache(id) {
    var k = kette(id);
    if (k) {
      return {
        kette: k,
        token: null,
        kurz: k.kurz,
        name: k.name,
        stellen: k.stellen
      };
    }
    var teile = id.split("-");
    var kurz = teile.pop();
    var kId = teile.join("-");
    var k2 = kette(kId);
    var t = k2 ? token(kId, kurz) : null;
    if (k2 && t) {
      return {
        kette: k2,
        token: t,
        kurz: t.kurz,
        name: t.name,
        stellen: t.stellen
      };
    }
    return null;
  }
  function sheetSendenForm(fehlertext) {
    var s = stand.senden;
    var g = stand.guthaben[s.id];
    var vorhanden = g && g.stand === "da" ? betragText(g.wert, s.sache.stellen, 8) : null;
    var istBtc = s.sache.kette.art === "btc";
    UI.openSheet("<h3>" + esc(s.sache.name) + ' senden</h3><p class="sub">Kette: <strong>' + esc(s.sache.kette.name) + "</strong>" + (s.sache.kette.netz === "testnet" ? ' <span class="wl-marke">Testnetz</span>' : "") + '<br>Verfügbar: <span class="mono">' + (vorhanden ? esc(vorhanden.text) : "unbekannt") + " " + esc(s.sache.kurz) + "</span></p>" + (s.vonChat ? zielHtml(s.vonChat) : empfaengerHtml(s)) + (!istBtc && !s.vonChat ? '<label class="wl-pruef"><span class="pk-label">Oder an ein COMMONS-Konto</span>' + UI.adressEndung('<input type="text" class="wl-feld" id="wl-an-commons" data-adressfeld autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="' + esc(UI.adressPlatzhalter("name@" + (COMMONS_CONFIG && COMMONS_CONFIG.mailDomain || "commons.post"))) + '">') + "</label>" + UI.adressHilfe("wl-an-commons") + '<div class="btn-row"><button type="button" class="btn btn-small btn-ghost" data-wl="an-commons">Adresse holen</button></div>' : "") + '<label class="wl-pruef"><span class="pk-label">An welche Adresse</span><textarea class="wl-feld wl-textfeld mono" id="wl-an" rows="2" autocomplete="off" autocapitalize="none" spellcheck="false"' + (s.vonChat ? " readonly" : "") + ">" + esc(s.an || "") + '</textarea></label><label class="wl-pruef"><span class="pk-label">Betrag in ' + esc(s.sache.kurz) + '</span><input type="text" class="wl-feld mono" id="wl-betrag" inputmode="decimal" autocomplete="off" value="' + esc(s.betragText || "") + '"' + (s.alles ? ' disabled aria-describedby="wl-alles-satz"' : "") + '></label><label class="wl-haken"><input type="checkbox" id="wl-alles"' + (s.alles ? " checked" : "") + '> <span id="wl-alles-satz">Alles senden' + (istBtc || !s.sache.token ? " (Gebühr wird abgezogen)" : "") + '</span></label><div class="wl-eile"><span class="pk-label" id="wl-eile-titel">Wie eilig</span><div class="btn-row" role="group" aria-labelledby="wl-eile-titel">' + [ "sparsam", "normal", "schnell" ].map(function(e) {
      return '<button type="button" class="btn btn-small' + (s.eile === e ? "" : " btn-ghost") + '" data-wl="eile" data-eile="' + e + '" aria-pressed="' + (s.eile === e) + '">' + (e === "sparsam" ? "Günstig" : e === "normal" ? "Normal" : "Schnell") + "</button>";
    }).join("") + "</div></div>" + (fehlertext ? '<p class="sub neg wl-msg" id="wl-send-msg">' + esc(fehlertext) + "</p>" : '<p class="sub wl-msg" id="wl-send-msg"></p>') + '<div class="btn-row"><button type="button" class="btn" data-wl="senden-weiter">Weiter</button><button type="button" class="btn btn-ghost" data-wl="senden-ab">Abbrechen</button></div>');
  }
  function empfaengerHtml(s) {
    var art = s.sache.kette.art;
    var l = empfaenger().filter(function(e) {
      return e.art === art;
    }).slice(0, 6);
    if (!l.length) {
      return "";
    }
    return '<div class="wl-empf"><span class="pk-label">Gespeicherte Empfänger</span><div class="wl-empf-liste">' + l.map(function(e) {
      return '<button type="button" class="wl-empf-knopf" data-wl="empf-nehmen" data-adr="' + esc(e.adresse) + '"' + (e.commons ? ' data-commons="' + esc(e.commons) + '"' : "") + "><b>" + esc(e.name || kurzAdresse(e.adresse)) + "</b><small>" + esc(e.commons || kurzAdresse(e.adresse)) + "</small></button>";
    }).join("") + "</div></div>";
  }
  function zielHtml(z) {
    return '<div class="wl-ziel"><div class="wl-ziel-kopf"><b>An ' + esc(z.name) + "</b>" + (z.address ? "<span>" + esc(z.address) + "</span>" : "") + '</div><span class="wl-ziel-stand' + (z.geprueft ? " gut" : "") + '">' + (z.geprueft ? "Unterschrift der Wallet zu dieser COMMONS-Adresse hier nachgerechnet" : "Gespeichert, weil du schon dorthin gesendet hast") + '</span></div><p class="sub wl-ziel-warnung">Schick nur Geld, wenn du die Person kennst und weißt, wofür. COMMONS fragt dich nie in einem Chat nach Geld.</p>';
  }
  function sheetSendenPasswort() {
    if (tresorOffen()) {
      UI.openSheet('<h3>Unterschreiben</h3><p class="sub gut">Deine Wallet ist gerade aufgesperrt, du brauchst kein Passwort.</p><p class="sub">Sie schließt sich von selbst, wenn du sie eine Viertelstunde nicht benutzt. Zusperren geht jederzeit in den Einstellungen.</p><p class="sub wl-msg" id="wl-send2-msg"></p><div class="btn-row"><button type="button" class="btn" data-wl="senden-bauen">Überweisung bauen</button><button type="button" class="btn btn-ghost" data-wl="senden-ab">Abbrechen</button></div>');
      return;
    }
    UI.openSheet('<h3>Unterschreiben</h3><p class="sub">Für das Unterschreiben werden deine Wörter kurz entschlüsselt. Sie bleiben auf diesem Gerät und werden danach sofort wieder fallengelassen.</p><p class="sub">Danach bleibt die Wallet eine Viertelstunde offen, dann brauchst du für weitere Überweisungen kein Passwort mehr.</p><label class="wl-pruef"><span class="pk-label">Dein Passwort</span><input type="password" class="wl-feld" id="wl-pw-send" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label><p class="sub wl-msg" id="wl-send2-msg"></p><div class="btn-row"><button type="button" class="btn" data-wl="senden-bauen">Überweisung bauen</button><button type="button" class="btn btn-ghost" data-wl="senden-ab">Abbrechen</button></div>');
  }
  function sheetSendenBestaetigen() {
    var s = stand.senden;
    var g = s.gebaut;
    var echt = s.sache.kette.netz === "mainnet";
    var stellen = s.sache.stellen;
    var kurz = s.sache.kurz;
    var kettenKurz = s.sache.kette.kurz;
    function z(wert, st, k) {
      var b = betragText(wert, st, 12);
      return '<span class="mono">' + esc(b ? b.text : "?") + " " + esc(k) + "</span>";
    }
    var kettenPreis = kurs(s.sache.kette.id);
    var K0 = WK;
    function inGeld(wert) {
      if (kettenPreis === null || !K0 || !K0.gegenwert) {
        return null;
      }
      try {
        return K0.gegenwert(wert, s.sache.kette.stellen, kettenPreis);
      } catch (e) {
        return null;
      }
    }
    function geldText(w) {
      if (w === null || !isFinite(w)) {
        return "";
      }
      var wa = waehrungJetzt();
      try {
        return new Intl.NumberFormat("de-DE", {
          style: "currency",
          currency: wa === "usd" ? "USD" : "EUR",
          minimumFractionDigits: Math.abs(w) < .01 ? 4 : 2,
          maximumFractionDigits: Math.abs(w) < .01 ? 4 : 2
        }).format(w);
      } catch (e) {
        return "";
      }
    }
    var gebGeld = echt ? inGeld(g.gebuehr) : null;
    var gebGeldText = geldText(gebGeld);
    var zeilen = '<div class="wl-best-zeile"><span>Betrag</span>' + z(g.betragEchte, stellen, kurz) + '</div><div class="wl-best-zeile"><span>Gebühr des Netzes</span>' + z(g.gebuehr, s.sache.kette.stellen, kettenKurz) + (gebGeldText ? '<span class="wl-best-geld">' + esc(gebGeldText) + "</span>" : "") + "</div>" + (g.gebuehrHoechstens && g.gebuehrHoechstens > g.gebuehr ? '<div class="wl-best-zeile wl-best-klein"><span>höchstens</span>' + z(g.gebuehrHoechstens, s.sache.kette.stellen, kettenKurz) + "</div>" : "") + '<p class="sub wl-best-hinweis">COMMONS nimmt nichts davon. Diese Gebühr geht an das Netz selbst, und ohne sie wird eine Überweisung nie bestätigt.</p>' + (gebGeld !== null && gebGeld > .2 && [ "base", "arbitrum", "polygon" ].indexOf(s.sache.kette.id) < 0 ? '<p class="sub wl-best-hinweis"><strong>Günstiger geht es auf einer anderen Kette.</strong> Dieselbe Überweisung kostet auf <b>Base</b>, <b>Arbitrum</b> oder <b>Polygon</b> meist weniger als einen Cent. Deine Wallet kann alle drei.</p>' : "");
    if (!s.sache.token) {
      zeilen += '<div class="wl-best-zeile wl-best-summe"><span>Geht von dir weg</span>' + z(g.betragEchte + g.gebuehr, stellen, kurz) + "</div>";
    } else {
      zeilen += '<div class="wl-best-zeile wl-best-summe"><span>Geht von dir weg</span><span class="mono">' + esc(betragText(g.betragEchte, stellen, 12).text) + " " + esc(kurz) + " + Gebühr in " + esc(kettenKurz) + "</span></div>";
    }
    var warnung = "";
    if (g.gebuehr > 0 && !s.sache.token && g.betragEchte > 0 && g.gebuehr * BigInt(5) > g.betragEchte) {
      warnung = '<p class="sub neg"><strong>Die Gebühr ist größer als ein Fünftel des Betrags.</strong> Das kann bei kleinen Beträgen normal sein, sieh es dir trotzdem an.</p>';
    }
    if (s.sache.token) {
      var gasHabe = stand.guthaben[s.sache.kette.id];
      var noetig = g.gebuehrHoechstens || g.gebuehr;
      if (gasHabe && gasHabe.stand === "da" && noetig && gasHabe.wert < noetig) {
        var fehlt = noetig - gasHabe.wert;
        warnung += '<p class="sub neg"><strong>Hier fehlt das Gas.</strong> Diese Überweisung kostet bis zu <span class="mono">' + esc(betragText(noetig, s.sache.kette.stellen, 8).text) + " " + esc(s.sache.kette.kurz) + '</span>, auf dieser Kette liegen aber nur <span class="mono">' + esc(betragText(gasHabe.wert, s.sache.kette.stellen, 8).text) + " " + esc(s.sache.kette.kurz) + '</span>. Es fehlen <span class="mono">' + esc(betragText(fehlt, s.sache.kette.stellen, 8).text) + " " + esc(s.sache.kette.kurz) + '</span>.</p><p class="sub neg">Das Netz nimmt für eine Überweisung nur seine eigene Münze, auch wenn du ' + esc(s.sache.kurz) + " schickst. Die Gebühr lässt sich nicht vom " + esc(s.sache.kurz) + ' abziehen.</p><p class="sub"><strong>Drei Wege:</strong> COMMONS streckt dir das Gas vor und holt es sich in USDC zurück, ohne Aufschlag. Oder du schickst dir selbst etwas ' + esc(s.sache.kette.kurz) + " auf diese Adresse. Oder du hältst den " + esc(s.sache.kurz) + " auf einer günstigen Kette: auf <b>Base</b>, <b>Arbitrum</b> oder <b>Polygon</b> kostet dieselbe Überweisung meist weniger als einen Cent, und deine Wallet kann alle drei.</p>" + (/^USDC$/i.test(String(s.sache.kurz)) ? '<div class="btn-row"><button type="button" class="btn" data-wl="gas-sheet" data-kette="' + esc(s.sache.kette.id) + '">COMMONS soll das Gas vorstrecken</button></div>' : "");
      }
    }
    UI.openSheet("<h3>" + (echt ? "Wirklich senden?" : "Im Testnetz senden?") + "</h3>" + (echt ? '<p class="sub neg">Das ist echtes Geld. Eine gesendete Überweisung lässt sich nicht zurückholen.</p>' : '<p class="sub">Testnetz. Das Geld ist wertlos, der Weg ist derselbe.</p>') + '<p class="sub">Diese Zahlen stehen so in der bereits unterschriebenen Überweisung. Es sind keine Schätzungen.</p><div class="wl-best">' + zeilen + "</div>" + warnung + '<div class="wl-adresse"><div class="wl-adr-kopf"><span class="pk-label">An diese Adresse</span></div><div class="code-box mono wl-adr-text">' + esc(s.an) + "</div></div>" + (s.commons && gleicheAdresse(s.commons.adr, s.an) ? '<p class="sub wl-best-wem">Gehört zu <b>' + esc(s.commons.name) + "</b> (" + esc(s.commons.address) + "), von dieser Wallet selbst unterschrieben.</p>" : "") + '<p class="sub">Kette: <strong>' + esc(s.sache.kette.name) + "</strong>. Vergleiche die Adresse Zeichen für Zeichen mit der, die du bekommen hast.</p>" + (echt ? '<label class="wl-pruef"><span class="pk-label">Tippe SENDEN, um zu bestätigen</span><input type="text" class="wl-feld mono" id="wl-send-ok" autocomplete="off" autocapitalize="characters"></label>' : "") + '<p class="sub wl-msg" id="wl-send3-msg"></p><div class="btn-row"><button type="button" class="btn' + (echt ? " btn-danger" : "") + '" data-wl="senden-los">' + (echt ? "Endgültig senden" : "Senden") + '</button><button type="button" class="btn btn-ghost" data-wl="senden-ab">Abbrechen</button></div>');
  }
  function sheetSendenFertig(id) {
    var s = stand.senden;
    var k = s.sache.kette;
    stand.letzteTx = {
      kette: k,
      id: id
    };
    stand.chatBescheid = null;
    if (s.vonChat && typeof s.vonChat.nachricht === "function") {
      var bt = s.gebaut && typeof s.gebaut.betragEchte === "bigint" ? betragText(s.gebaut.betragEchte, s.sache.stellen, 8) : typeof s.betrag === "bigint" ? betragText(s.betrag, s.sache.stellen, 8) : null;
      stand.chatBescheid = {
        fn: s.vonChat.nachricht,
        text: "Ich habe dir " + (bt ? bt.text + " " : "") + s.sache.kurz + " auf " + k.name + " geschickt. Kennung: " + id
      };
    }
    UI.openSheet('<h3>Unterwegs</h3><p class="sub">Die Überweisung ist an das Netz übergeben. Bis sie in einem Block steht, dauert es je nach Kette und Gebühr Sekunden bis zu einer Stunde.</p><div class="wl-adresse"><div class="wl-adr-kopf"><span class="pk-label">Kennung der Überweisung</span></div><div class="code-box mono wl-adr-text">' + esc(id) + '</div></div><div class="wl-best" id="wl-txstand"><div class="wl-best-zeile"><span>Stand</span><span class="wl-laeuft">wird gefragt …</span></div></div><div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="tx-pruefen">Noch einmal nachsehen</button><button type="button" class="btn btn-small" data-wl="kopieren" data-adr="' + esc(id) + '">Kennung kopieren</button></div>' + (s.vonChat && typeof s.vonChat.nachricht === "function" ? '<div class="btn-row"><button type="button" class="btn" data-wl="chat-bescheid">Im Chat Bescheid geben</button></div>' : "") + '<div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="senden-schluss">Schließen</button></div>');
    txPruefen();
  }
  function txPruefen() {
    var t = stand.letzteTx;
    var kasten = document.getElementById("wl-txstand");
    if (!t || !kasten) {
      return;
    }
    kasten.innerHTML = '<div class="wl-best-zeile"><span>Stand</span><span class="wl-laeuft">wird gefragt …</span></div>';
    txStand(t.kette, t.id).then(function(r) {
      var zeilen;
      if (!r.imBlock) {
        zeilen = '<div class="wl-best-zeile"><span>Stand</span><span>noch in keinem Block</span></div><div class="wl-best-zeile"><span>Das heißt</span><span>sie wartet, das ist normal</span></div>';
      } else if (r.erfolg === false) {
        zeilen = '<div class="wl-best-zeile"><span>Stand</span><span class="neg">im Block, aber gescheitert</span></div><div class="wl-best-zeile"><span>Das heißt</span><span class="neg">die Gebühr ist weg, das Geld ist nicht angekommen</span></div>';
      } else {
        zeilen = '<div class="wl-best-zeile"><span>Stand</span><span class="pos">bestätigt</span></div>' + (r.block !== null ? '<div class="wl-best-zeile"><span>Im Block</span><span class="mono">' + r.block + "</span></div>" : "");
      }
      kasten.innerHTML = zeilen;
    }).catch(function(e) {
      kasten.innerHTML = '<div class="wl-best-zeile"><span>Stand</span><span class="wl-fehler">nicht erreichbar</span></div><div class="wl-best-zeile"><span>Grund</span><span>' + esc(e && e.message ? e.message : "unbekannt") + "</span></div>";
    });
  }
  function ueberweisungBauen(w, passwort) {
    var s = stand.senden;
    var k = s.sache.kette;
    var pfad = k.art === "btc" ? k.netz === "testnet" ? PFAD_BTC_TEST : PFAD_BTC : PFAD_EVM;
    return schluesselHolen(w, passwort, pfad).then(function(h) {
      var K = h.K, sk = h.schluessel;
      if (k.art === "btc") {
        return Promise.all([ btcMuenzen(k, w.adressen[k.adr]), btcGebuehrensatz(k) ]).then(function(a) {
          var muenzen = a[0].muenzen;
          var saetze = a[1];
          var rate = saetze[s.eile] || saetze.normal;
          if (!muenzen.length) {
            throw new Error(a[0].unbestaetigt > 0 ? "Es liegt nur unbestätigtes Geld auf der Adresse. Warte, bis es bestätigt ist." : "Auf dieser Adresse liegt nichts Bestätigtes.");
          }
          var gebaut = K.btcBauen({
            utxos: muenzen,
            an: s.an,
            betrag: s.alles ? null : s.betrag,
            satProByte: rate,
            maxGebuehr: rate * BigInt(3e3),
            privateKey: sk.privateKey,
            pubkey: sk.publicKey,
            netz: k.netz === "testnet" ? "testnet" : "mainnet"
          });
          gebaut.betragEchte = gebaut.anZiel;
          return gebaut;
        });
      }
      var meine = w.adressen.evm;
      var istToken = !!s.sache.token;
      var allesNativ = !!(s.alles && !istToken);
      var anEcht = istToken ? s.sache.token.vertrag : s.an;
      var daten = istToken ? K.erc20Daten(s.an, s.betrag) : null;
      var wertSchaetzung = istToken ? BigInt(0) : allesNativ ? BigInt(0) : s.betrag;
      return kettePruefen(k).then(function() {
        return Promise.all([ evmNonce(k, meine), evmGebuehren(k, s.eile), evmGasSchaetzen(k, meine, anEcht, wertSchaetzung, daten) ]);
      }).then(function(a) {
        var nonce = a[0], geb = a[1], gas = a[2];
        var gGuthaben = stand.guthaben[k.id];
        var kontostand = gGuthaben && gGuthaben.stand === "da" ? gGuthaben.wert : null;
        if (allesNativ && kontostand === null) {
          throw new Error('Für "alles senden" fehlt der geprüfte Kontostand. Hol die Guthaben neu.');
        }
        if (allesNativ && kontostand <= BigInt(0)) {
          throw new Error("Auf " + k.name + " liegt nichts, was sich senden ließe.");
        }
        if (!allesNativ && !istToken && s.betrag !== null && kontostand !== null && s.betrag >= kontostand) {
          throw new Error('Der Betrag lässt keinen Platz für die Gebühr. Nimm "Alles senden" oder einen kleineren Betrag.');
        }
        var gebaut = K.ethBauen({
          chainId: BigInt(k.kette),
          nonce: nonce,
          an: anEcht,
          betrag: allesNativ ? kontostand : istToken ? BigInt(0) : s.betrag,
          daten: daten,
          gasLimit: gas,
          maxFeePerGas: geb.max,
          maxPriorityFeePerGas: geb.trinkgeld,
          alles: allesNativ,
          kontostand: kontostand === null ? void 0 : kontostand,
          privateKey: sk.privateKey,
          absenderSoll: meine
        });
        gebaut.betragEchte = istToken ? s.betrag : gebaut.betrag;
        gebaut.gebuehr = gas * (geb.basis + geb.trinkgeld);
        return gebaut;
      });
    });
  }
  function ueberweisungSenden(w) {
    var s = stand.senden;
    var k = s.sache.kette;
    if (k.art === "btc") {
      return btcSendenRoh(k, s.gebaut.hex);
    }
    return evmSendenRoh(k, s.gebaut.hex);
  }
  function tokenErkunden(k, vertrag, meineAdresse) {
    return kettePruefen(k).then(function() {
      return Promise.all([ rpc(k, "eth_call", [ {
        to: vertrag,
        data: "0x95d89b41"
      }, "latest" ]), rpc(k, "eth_call", [ {
        to: vertrag,
        data: "0x313ce567"
      }, "latest" ]), rpc(k, "eth_call", [ {
        to: vertrag,
        data: "0x06fdde03"
      }, "latest" ]).catch(function() {
        return null;
      }), rpc(k, "eth_call", [ {
        to: vertrag,
        data: "0x70a08231" + meineAdresse.slice(2).toLowerCase().padStart(64, "0")
      }, "latest" ]) ]);
    }).then(function(a) {
      var kurz = abiText(a[0]);
      var stellenHex = String(a[1] || "").replace(/^0x/, "");
      if (!kurz) {
        throw new Error("Der Vertrag nennt kein Kürzel. Das ist kein üblicher Token.");
      }
      if (!stellenHex) {
        throw new Error("Der Vertrag nennt keine Nachkommastellen. Das ist kein üblicher Token.");
      }
      var stellen = Number(BigInt("0x" + stellenHex));
      if (!Number.isFinite(stellen) || stellen < 0 || stellen > 36) {
        throw new Error("Der Vertrag nennt " + stellen + " Nachkommastellen. Das kann nicht stimmen.");
      }
      var name = abiText(a[2]) || kurz;
      var h = String(a[3] || "").replace(/^0x/, "");
      if (!h) {
        throw new Error("Der Vertrag sagt nichts über dein Guthaben.");
      }
      return {
        kurz: kurz,
        name: name,
        stellen: stellen,
        guthaben: BigInt("0x" + h),
        vertrag: vertrag,
        kette: k.id
      };
    });
  }
  function sheetTokenNeu(meldung, gefunden) {
    stand.tokenGefunden = gefunden || null;
    var netz = netzJetzt();
    var evmK = ketten(netz).filter(function(k) {
      return k.art === "evm";
    });
    var gewaehlt = stand.tokenNeu && stand.tokenNeu.kette || (evmK[0] ? evmK[0].id : "");
    var eigene = eigeneToken();
    var auswahl = evmK.map(function(k) {
      return '<option value="' + esc(k.id) + '"' + (k.id === gewaehlt ? " selected" : "") + ">" + esc(k.name) + "</option>";
    }).join("");
    var vorschlaege = VORSCHLAEGE.filter(function(v) {
      return v.kette === gewaehlt;
    }).map(function(v, i2) {
      return '<button type="button" class="btn btn-small btn-ghost" data-wl="token-vorschlag" data-vertrag="' + esc(v.vertrag) + '">' + esc(v.kurz) + "</button>";
    }).join("");
    var gefundenHtml = "";
    if (gefunden) {
      var b = betragText(gefunden.guthaben, gefunden.stellen, 8);
      gefundenHtml = '<div class="wl-best"><div class="wl-best-zeile"><span>Der Vertrag nennt sich</span><span class="mono">' + esc(gefunden.kurz) + '</span></div><div class="wl-best-zeile"><span>Voller Name</span><span class="mono">' + esc(gefunden.name) + '</span></div><div class="wl-best-zeile"><span>Nachkommastellen</span><span class="mono">' + gefunden.stellen + '</span></div><div class="wl-best-zeile wl-best-summe"><span>Auf deiner Adresse</span><span class="mono">' + esc(b ? b.text : "?") + " " + esc(gefunden.kurz) + '</span></div></div><div class="btn-row"><button type="button" class="btn" data-wl="token-hinzu">Diesen Token aufnehmen</button></div>';
    }
    var eigeneHtml = "";
    if (eigene.length) {
      eigeneHtml = '<p class="sub" style="margin-top:18px"><strong>Selbst hinzugefügt</strong></p>';
      for (var i = 0; i < eigene.length; i++) {
        var kk = kette(eigene[i].kette);
        eigeneHtml += '<div class="wl-zeile"><span class="wl-name">' + esc(eigene[i].name) + '<span class="wl-sym">' + esc(eigene[i].kurz) + " · " + esc(kk ? kk.name : eigene[i].kette) + '</span></span><button type="button" class="btn btn-small btn-ghost" data-wl="token-weg" data-vertrag="' + esc(eigene[i].vertrag) + '" data-kette="' + esc(eigene[i].kette) + '">Entfernen</button></div>';
      }
    }
    UI.openSheet('<h3>Token hinzufügen</h3><p class="sub">Die Vertragsadresse bekommst du bei CoinGecko, Etherscan oder vom Herausgeber selbst. Nimm sie von einer Quelle, der du traust: eine falsche Adresse zeigt dir das Guthaben eines fremden Tokens.</p><label class="wl-pruef"><span class="pk-label">Auf welcher Kette</span><select class="wl-feld" id="wl-tok-kette">' + auswahl + "</select></label>" + (vorschlaege ? '<div class="wl-eile"><span class="pk-label">Häufig gefragt</span><div class="btn-row">' + vorschlaege + "</div></div>" : "") + '<label class="wl-pruef"><span class="pk-label">Vertragsadresse</span><textarea class="wl-feld wl-textfeld mono" id="wl-tok-adr" rows="2" autocomplete="off" autocapitalize="none" spellcheck="false">' + esc(stand.tokenNeu && stand.tokenNeu.vertrag || "") + "</textarea></label>" + (meldung ? '<p class="sub neg wl-msg" id="wl-tok-msg">' + esc(meldung) + "</p>" : '<p class="sub wl-msg" id="wl-tok-msg"></p>') + '<div class="btn-row"><button type="button" class="btn btn-ghost" data-wl="token-pruefen">Beim Vertrag nachfragen</button></div>' + gefundenHtml + eigeneHtml + '<div class="btn-row" style="margin-top:18px"><button type="button" class="btn btn-ghost" data-action="close-sheet">Schließen</button></div>');
  }
  function fragen(o, tun) {
    if (UI.frageDann) {
      UI.frageDann(o, tun);
      return;
    }
    if (window.confirm((o.titel || "") + (o.satz ? "\n\n" + o.satz : ""))) {
      tun();
    }
  }
  var hoerer = false;
  function melden(id, text, gut) {
    var el = document.getElementById(id);
    if (!el) {
      return;
    }
    el.textContent = text;
    el.classList.toggle("neg", !gut);
    el.classList.toggle("pos", !!gut);
    var p1 = document.getElementById(id + "-p1");
    if (p1) {
      p1.innerHTML = "";
    }
  }
  var P1_GERAET = {
    warum: "Mit diesem Passwort geht die Wallet auf diesem Gerät nicht auf. Gemeint ist dein Wallet-Passwort, nicht dein COMMONS-Zugangscode.",
    zusatz: "Und zwar das dieses Geräts: jedes Gerät hat seinen eigenen verschlossenen Tresor. Hast du an einem anderen Gerät ein neues gesetzt, gilt hier trotzdem noch das bisherige.",
    schritte: [ "Prüf Groß- und Kleinschreibung.", "Nimm das Passwort, das du zuletzt auf diesem Gerät gesetzt hast.", "Vergessen? Mit deinen zwölf Wörtern setzt du hier ein neues." ],
    knoepfe: [ {
      wl: "pw-woerter",
      text: "Mit den zwölf Wörtern ein neues setzen",
      art: "ghost"
    } ]
  };
  function pwFalschZeigen(msgId) {
    var m = document.getElementById(msgId);
    if (!m) {
      return;
    }
    melden(msgId, "", false);
    var box = document.getElementById(msgId + "-p1");
    if (!box && m.parentNode) {
      box = document.createElement("div");
      box.id = msgId + "-p1";
      m.parentNode.insertBefore(box, m.nextSibling);
    }
    warumIn(box, warumHtml("P1", P1_GERAET));
  }
  function istPwFalsch(e) {
    return !!(e && (e.name === "OperationError" || /decrypt/i.test(String(e))));
  }
  function tresorStandHolen() {
    if (stand.serverTresorOhneFaktor && window.Api && Api.zweifaktor && Api.zweifaktor.aktiv) {
      stand.serverTresorOhneFaktor = false;
      stand.serverTresorFehler = null;
      stand.serverTresor = void 0;
    }
    if (stand.serverTresor !== void 0 || stand.serverTresorFehler) {
      return;
    }
    if (!window.Api || !Api.loggedIn()) {
      stand.serverTresor = null;
      return;
    }
    if (stand.tresorLaeuft) {
      return;
    }
    stand.tresorLaeuft = true;
    var runde = stand.tresorRunde;
    var fertig = function() {
      stand.tresorLaeuft = false;
      var blatt = UI.sheetOpen() && !document.getElementById("zf-hin-karte");
      if (document.body.getAttribute("data-route") !== "wallet" || blatt) {
        return;
      }
      if (window.Api && Api.enabled() && !Api.loggedIn()) {
        return;
      }
      if (freiFeldAktiv()) {
        return;
      }
      var w2 = laden();
      if (w2) {
        zeichneNur(w2);
      } else {
        zeigeLeer();
      }
    };
    Api.call("wallet_tresor_stand").then(function(j) {
      if (!j || typeof j.da !== "boolean") {
        throw new Error("Die Antwort des Servers war nicht lesbar.");
      }
      return j.da ? {
        nurStand: true,
        erstellt_am: j.erstellt_am || null
      } : null;
    }, function(e) {
      if (e && e.status === 404) {
        return tresorServerHolen().then(tresorAusAntwort);
      }
      throw e;
    }).then(function(t) {
      if (runde !== stand.tresorRunde) {
        return;
      }
      stand.serverTresor = t;
      stand.serverTresorFehler = null;
      stand.serverTresorFehlerObj = null;
      fertig();
    }).catch(function(e) {
      if (runde !== stand.tresorRunde) {
        return;
      }
      stand.serverTresor = null;
      stand.serverTresorFehler = e && e.message ? e.message : "Nicht erreichbar.";
      stand.serverTresorFehlerObj = e || null;
      stand.serverTresorOhneFaktor = !!(e && e.faktor === "einrichten");
      fertig();
    });
  }
  function neuZeichnen() {
    var w = laden();
    if (w) {
      zeigeWallet(w);
    } else {
      zeigeLeer();
    }
    tresorStandHolen();
  }
  function klick(ev) {
    var bk = ev.target && ev.target.closest ? ev.target.closest('[data-wl="bereich"]') : null;
    if (bk) {
      try {
        localStorage.setItem(BEREICH_KEY, bk.getAttribute("data-tage"));
      } catch (e) {}
      var w0 = laden();
      if (w0) {
        zeichneNur(w0);
      }
      return;
    }
    var zuEl = ev.target && ev.target.closest ? ev.target.closest('[data-action="close-sheet"]') : null;
    if (zuEl && (!zuEl.classList.contains("sheet-backdrop") || ev.target === zuEl)) {
      setTimeout(nachBlattZuSpaeter, 0);
    }
    var el = ev.target && ev.target.closest ? ev.target.closest("[data-wl]") : null;
    if (!el) {
      return;
    }
    var tat = el.getAttribute("data-wl");
    ev.preventDefault();
    if (tat === "kopieren") {
      UI.copy(el.getAttribute("data-adr"), "Kopiert.");
      return;
    }
    if (tat === "qr") {
      var adr = el.getAttribute("data-adr");
      var titel = el.getAttribute("data-titel") || "Adresse";
      libHolen().then(function() {
        var svg = qrBauen(adr);
        UI.openSheet("<h3>" + esc(titel) + "</h3>" + (svg ? '<div class="wl-qr">' + svg + "</div>" : '<p class="sub neg">Der QR-Code konnte nicht gebaut werden. Nimm die Adresse als Text.</p>') + '<div class="code-box mono wl-adr-text">' + esc(adr) + '</div><p class="sub">Vergleiche immer den Text, nicht nur das Bild. Ein QR-Code lässt sich nicht mit dem Auge prüfen.</p><div class="btn-row"><button type="button" class="btn btn-small" data-wl="kopieren" data-adr="' + esc(adr) + '">Kopieren</button><button type="button" class="btn btn-small btn-ghost" data-action="close-sheet">Schließen</button></div>');
      }).catch(function(e) {
        UI.toast(e && e.message ? e.message : "Die Krypto-Datei fehlt.");
      });
      return;
    }
    if (tat === "frisch") {
      var wf = laden();
      if (erweiterung && typeof erweiterung.frisch === "function") {
        erweiterung.frisch();
      }
      if (wf) {
        stand.guthaben = {};
        guthabenHolen(wf);
        preiseHolen(wf, true).then(function() {
          neuZeichnenBald();
        });
      }
      return;
    }
    if (tat === "menue") {
      sheetMenue();
      return;
    }
    if (tat === "seite") {
      stand.seite = el.getAttribute("data-seite");
      UI.closeSheet();
      var wSe = laden();
      if (wSe) {
        zeichneNur(wSe);
      }
      window.scrollTo(0, 0);
      return;
    }
    if (tat === "waehrung") {
      waehrungSetzen(el.getAttribute("data-w"));
      UI.closeSheet();
      var wWa = laden();
      if (wWa) {
        zeichneNur(wWa);
      }
      return;
    }
    if (tat === "netz") {
      netzSetzen(el.getAttribute("data-netz"));
      stand.guthaben = {};
      stand.preise = {};
      stand.preisZeit = 0;
      UI.closeSheet();
      neuZeichnen();
      return;
    }
    if (tat === "echtgeld") {
      UI.openSheet('<h3>Senden mit echtem Geld freischalten</h3><p class="sub neg">Ab dann bewegt diese Wallet echtes Geld, und eine gesendete Überweisung lässt sich von niemandem zurückholen.</p><p class="sub">Fang danach mit einem kleinen Betrag an und prüfe, dass er ankommt.</p><label class="wl-pruef"><span class="pk-label">Tippe ICH WEISS BESCHEID</span><input type="text" class="wl-feld mono" id="wl-echt" autocomplete="off" autocapitalize="characters"></label><p class="sub wl-msg" id="wl-echt-msg"></p><div class="btn-row"><button type="button" class="btn btn-danger" data-wl="echtgeld-ok">Freischalten</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
      return;
    }
    if (tat === "echtgeld-ok") {
      var f = document.getElementById("wl-echt");
      if (!f || f.value.trim().toUpperCase().replace(/\s+/g, " ") !== "ICH WEISS BESCHEID") {
        melden("wl-echt-msg", "Bitte genau ICH WEISS BESCHEID eintippen.", false);
        return;
      }
      echtgeldFreigeben(true);
      UI.closeSheet();
      UI.toast("Senden mit echtem Geld ist freigeschaltet.");
      neuZeichnen();
      return;
    }
    if (tat === "echtgeld-zu") {
      echtgeldFreigeben(false);
      UI.toast("Senden mit echtem Geld ist wieder zugesperrt.");
      neuZeichnen();
      return;
    }
    if (tat === "ergaenzen") {
      UI.openSheet('<h3>Testnetz-Adresse ergänzen</h3><p class="sub">Dafür werden deine Wörter kurz entschlüsselt. Es wird nichts gesendet und nichts verändert, es kommt nur eine Adresse dazu.</p><label class="wl-pruef"><span class="pk-label">Dein Passwort</span><input type="password" class="wl-feld" id="wl-pw-erg" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label><p class="sub wl-msg" id="wl-erg-msg"></p><div class="btn-row"><button type="button" class="btn" data-wl="ergaenzen-ok">Ergänzen</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
      return;
    }
    if (tat === "ergaenzen-ok") {
      var wE = laden();
      var pwE = document.getElementById("wl-pw-erg");
      if (!wE || !pwE) {
        return;
      }
      melden("wl-erg-msg", "Wird entschlüsselt …", true);
      aufschliessen(wE.tresor, pwE.value).then(function(woerter) {
        return adressenBauen(woerter).then(function(a) {
          if (a.btc !== wE.adressen.btc || a.evm !== wE.adressen.evm) {
            throw new Error("Die neu berechneten Adressen stimmen nicht mit den gespeicherten überein. Hier wird nichts geändert.");
          }
          wE.adressen.btcTest = a.btcTest;
          wE.pfade = {
            btc: PFAD_BTC,
            btcTest: PFAD_BTC_TEST,
            evm: PFAD_EVM
          };
          sichern(wE);
          UI.closeSheet();
          UI.toast("Testnetz-Adresse ergänzt.");
          neuZeichnen();
        });
      }).catch(function(e) {
        if (e && e.message && e.message.indexOf("stimmen nicht") >= 0) {
          melden("wl-erg-msg", e.message, false);
          return;
        }
        if (istPwFalsch(e)) {
          pwFalschZeigen("wl-erg-msg");
          return;
        }
        melden("wl-erg-msg", e && e.message ? e.message : "Das hat nicht geklappt.", false);
      });
      return;
    }
    if (tat === "neu") {
      if (el.disabled) {
        return;
      }
      if (laden()) {
        UI.closeSheet();
        UI.toast("Auf diesem Gerät liegt schon eine Wallet.");
        neuZeichnen();
        return;
      }
      sheetWarnung();
      return;
    }
    if (tat === "freischalten") {
      freischalten(el);
      return;
    }
    if (tat === "tresor-anmelden" || tat === "frei-fokus") {
      var ffo = document.getElementById("wl-frei-pw");
      if (ffo) {
        ffo.focus();
        if (ffo.select) {
          ffo.select();
        }
      }
      return;
    }
    if (tat === "w5b-trotzdem") {
      var wartet = stand.frei.wartet;
      stand.frei.wartet = null;
      stand.frei.fall = null;
      if (wartet && !laden()) {
        freiFertig(wartet);
      } else {
        zeigeLeer();
      }
      return;
    }
    if (tat === "w5b-nein") {
      stand.frei.wartet = null;
      stand.frei.fall = null;
      zeigeLeer();
      return;
    }
    if (tat === "w5-anders") {
      var bW5 = document.getElementById("wl-zurueck-warum");
      if (bW5) {
        bW5.innerHTML = "";
      }
      melden("wl-zurueck-msg", "Vergleich die Felder mit deinem Zettel und tippe dann auf Weiter.", true);
      var f0 = document.getElementById("wz-0");
      if (f0) {
        f0.focus();
      }
      return;
    }
    if (tat === "w5-trotzdem") {
      stand.adresseEgal = true;
      var weiterK = document.querySelector('#sheet-root [data-wl="zurueck-weiter"]');
      if (weiterK) {
        weiterK.click();
      }
      return;
    }
    if (tat === "w5c-nochmal") {
      var wartetC = stand.frei.wartet;
      if (!wartetC || laden()) {
        stand.frei.wartet = null;
        stand.frei.fall = null;
        zeigeLeer();
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-frei-msg", "Die Adresse wird verglichen …", true);
      var rundeC = stand.tresorRunde;
      verknuepfteAdressePruefen().then(function(adrC) {
        if (rundeC !== stand.tresorRunde || laden() || stand.frei.wartet !== wartetC) {
          return;
        }
        if (adrC.fehler) {
          el.disabled = false;
          melden("wl-frei-msg", "Es kam wieder nicht durch. Versuch es gleich noch einmal, oder öffne sie trotzdem.", false);
          return;
        }
        if (adrC.evm && !gleicheAdresse(adrC.evm, wartetC.adressen && wartetC.adressen.evm)) {
          stand.frei.fall = "W5b";
          zeigeLeer();
          freiWarumZeigen();
          return;
        }
        stand.frei.wartet = null;
        stand.frei.fall = null;
        freiFertig(wartetC);
      });
      return;
    }
    if (tat === "w8-weg") {
      einrichtenMarkeWeg();
      zeigeLeer();
      return;
    }
    if (tat === "neu-laden") {
      location.reload();
      return;
    }
    if (tat === "speicher-pruefen") {
      neuZeichnen();
      return;
    }
    if (tat === "sicher-oeffnen") {
      if (location.protocol === "http:") {
        location.replace("https://" + location.host + location.pathname + location.search + location.hash);
      } else {
        UI.toast("Die Seite ist schon sicher geöffnet. Nimm einen aktuellen Browser, zum Beispiel Safari oder Chrome.");
      }
      return;
    }
    if (tat === "ka-nochmal") {
      if (abgleich) {
        abgleichLos(abgleich);
      } else {
        UI.closeSheet();
      }
      return;
    }
    if (tat === "ka-zu" || tat === "ka-spaeter") {
      var warK8 = tat === "ka-spaeter" || !!(abgleich && abgleich.k8);
      if (warK8) {
        pwSpaeterSetzen(true);
      }
      abgleich = null;
      UI.closeSheet();
      UI.toast(warK8 ? "Auf deinem Konto gilt weiter dein bisheriges Passwort; am nächsten Gerät nimmst du das. Umstellen kannst du später in den Einstellungen der Wallet („Passwort mit dem Konto abgleichen“)." : "Deine Wallet ist auf diesem Gerät gespeichert. Den Abgleich mit dem Konto findest du in den Einstellungen der Wallet.");
      nachAbgleichZeichnen();
      return;
    }
    if ((tat === "ka-alt" || tat === "ka-weissnicht" || tat === "ka-ersetzen") && abgleich && abgleich.neu) {
      abgleichFehler(abgleich, fallFehler("W6n"));
      return;
    }
    if (tat === "ka-alt") {
      var altF = document.getElementById("wl-ka-alt");
      var altPw = altF ? altF.value : "";
      if (!abgleich) {
        UI.closeSheet();
        return;
      }
      if (!altPw) {
        melden("wl-ka-msg", "Gib zuerst das bisherige Passwort ein.", false);
        return;
      }
      abgleich.bisherig = altPw;
      abgleich.altGetippt = true;
      altPw = null;
      if (altF) {
        altF.value = "";
      }
      abgleichLos(abgleich);
      return;
    }
    if (tat === "ka-weissnicht") {
      if (!abgleich) {
        UI.closeSheet();
        return;
      }
      abgleichBlatt("<h3>Tresor auf deinem Konto</h3>" + warumHtml("W7", {
        mitte: '<label class="wl-pruef"><span class="pk-label">Tippe ERSETZEN, um es zu bestätigen</span><input type="text" class="wl-feld mono" id="wl-ka-ersetzen" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><p class="sub wl-msg" id="wl-ka-msg" role="status"></p>'
      }), {
        fest: true
      });
      return;
    }
    if (tat === "ka-ersetzen") {
      var erF = document.getElementById("wl-ka-ersetzen");
      if (!abgleich) {
        UI.closeSheet();
        return;
      }
      if (!erF || erF.value.trim().toUpperCase() !== "ERSETZEN") {
        melden("wl-ka-msg", "Bitte genau ERSETZEN eintippen.", false);
        return;
      }
      abgleich.bereit = "ersetzen";
      abgleichLos(abgleich);
      return;
    }
    if (tat === "neu-erzeugen") {
      UI.openSheet('<h3>Einen Moment</h3><p class="sub">Die Wörter werden erzeugt …</p>');
      libHolen().then(function(K) {
        stand.woerter = K.generateMnemonic(K.wordlist, 128);
        if (!K.validateMnemonic(stand.woerter, K.wordlist)) {
          throw new Error("Die erzeugten Wörter haben die eigene Prüfung nicht bestanden.");
        }
        sheetWoerter();
      }).catch(function(e) {
        UI.openSheet('<h3>Das ging nicht</h3><p class="sub neg">' + esc(e && e.message ? e.message : "Unbekannter Fehler.") + '</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-action="close-sheet">Schließen</button></div>');
      });
      return;
    }
    if (tat === "neu-pruefen") {
      sheetPruefen();
      return;
    }
    if (tat === "neu-zurueck") {
      sheetWoerter();
      return;
    }
    if (tat === "neu-pruefen-ok") {
      var wl = stand.woerter ? stand.woerter.split(" ") : [];
      var falsch = 0;
      for (var i = 0; i < stand.pruefStellen.length; i++) {
        var feld = document.getElementById("wl-p-" + i);
        var ist = feld ? feld.value.trim().toLowerCase() : "";
        if (ist !== wl[stand.pruefStellen[i]]) {
          falsch++;
        }
      }
      if (falsch > 0) {
        melden("wl-pruef-msg", falsch === 1 ? "Ein Wort stimmt nicht. Sieh noch einmal auf dein Papier." : falsch + " Wörter stimmen nicht. Sieh noch einmal auf dein Papier.", false);
        return;
      }
      sheetPasswort("neu-sichern");
      return;
    }
    if (tat === "neu-sichern" || tat === "zurueck-sichern") {
      var p1 = document.getElementById("wl-pw1");
      var p2 = document.getElementById("wl-pw2");
      var a1 = p1 ? p1.value : "", a2 = p2 ? p2.value : "";
      var hkS = document.getElementById("wl-aufs-konto");
      var aufsKonto = !!(hkS && hkS.checked);
      var boxS = document.getElementById("wl-pw-warum");
      if (boxS) {
        boxS.innerHTML = "";
      }
      if (aufsKonto && a1.length < 12) {
        melden("wl-pw-msg", "", true);
        warumIn(boxS, warumHtml("P3"));
        return;
      }
      if (a1.length < 8) {
        melden("wl-pw-msg", "Mindestens 8 Zeichen.", false);
        return;
      }
      if (a1 !== a2) {
        melden("wl-pw-msg", "Die beiden Eingaben sind nicht gleich.", false);
        return;
      }
      if (!stand.woerter) {
        UI.closeSheet();
        neuZeichnen();
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-pw-msg", "Wird verschlüsselt, das dauert einen Moment …", true);
      var woerterS = stand.woerter;
      var rundeS = geheimRunde;
      setTimeout(function() {
        if (rundeS !== geheimRunde) {
          woerterS = null;
          a1 = null;
          a2 = null;
          return;
        }
        walletSichern(woerterS, a1, function() {
          return rundeS === geheimRunde;
        }).then(function(neu) {
          woerterS = null;
          stand.woerter = null;
          stand.pruefStellen = null;
          einrichtenMarkeWeg();
          UI.closeSheet();
          UI.toast("Wallet angelegt.");
          zeigeWallet(neu);
          if (aufsKonto && window.Api && Api.loggedIn()) {
            kontoAbgleich(neu, a1, {
              neu: tat === "neu-sichern"
            });
          }
          a1 = null;
          a2 = null;
        }).catch(function(e) {
          if (e && e.verworfen) {
            woerterS = null;
            a1 = null;
            a2 = null;
            return;
          }
          el.disabled = false;
          var fS = fehlerFall(e, "sichern");
          if (fS !== "S3" && fS !== "S2") {
            fS = "W9";
          }
          melden("wl-pw-msg", "", true);
          var boxF = document.getElementById("wl-pw-warum");
          warumIn(boxF, warumHtml(fS, {
            genauer: fehlerGenauer(fS, e)
          }));
        });
      }, 60);
      return;
    }
    if (tat === "pw-woerter-sichern") {
      var wN = laden();
      if (!wN || !stand.woerter) {
        UI.closeSheet();
        return;
      }
      var q1 = (document.getElementById("wl-pw1") || {}).value || "";
      var q2 = (document.getElementById("wl-pw2") || {}).value || "";
      var minQ = pwMindestens();
      if (q1.length < minQ) {
        melden("wl-pw-msg", pwZuKurzSatz(minQ), false);
        return;
      }
      if (q1 !== q2) {
        melden("wl-pw-msg", "Die beiden Eingaben sind nicht gleich.", false);
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-pw-msg", "Wird verschlüsselt, das dauert einen Moment …", true);
      var woerterN = stand.woerter;
      var rundeN = geheimRunde;
      einschliessen(woerterN, q1).then(function(neuerTresor) {
        woerterN = null;
        if (rundeN !== geheimRunde) {
          q1 = null;
          q2 = null;
          return;
        }
        stand.woerter = null;
        wN.tresor = neuerTresor;
        sichern(wN);
        stand.pwWoerter = false;
        stand.kontoPwBestaetigt = false;
        if (!window.Api || !Api.loggedIn()) {
          UI.closeSheet();
          UI.toast("Passwort geändert.");
          neuZeichnen();
          return;
        }
        UI.closeSheet();
        neuZeichnen();
        kontoAbgleich(wN, q1, {
          nurWennDa: true,
          nach: "Das Passwort auf diesem Gerät ist geändert."
        });
        q1 = null;
        q2 = null;
      }).catch(function(e) {
        el.disabled = false;
        var fQ = fehlerFall(e, "sichern");
        if (fQ !== "S3" && fQ !== "S2") {
          fQ = "W9";
        }
        melden("wl-pw-msg", "", true);
        var boxQ = document.getElementById("wl-pw-warum");
        warumIn(boxQ, warumHtml(fQ, {
          genauer: fehlerGenauer(fQ, e)
        }));
      });
      return;
    }
    if (tat === "neu-abbrechen") {
      stand.woerter = null;
      stand.pruefStellen = null;
      stand.pwWoerter = false;
      einrichtenMarkeWeg();
      UI.closeSheet();
      if (!laden() && document.body.getAttribute("data-route") === "wallet") {
        zeigeLeer();
      }
      return;
    }
    if (tat === "gas-sheet") {
      var kS = kette(el.getAttribute("data-kette"));
      if (kS) {
        sheetGasTanken(kS);
      }
      return;
    }
    if (tat === "gas-los") {
      if (el.getAttribute("data-frei") !== "1" && !tresorOffen() && !document.getElementById("wl-gas-pw") && stand.gasAngebot && stand.gasAngebot.a && kette(el.getAttribute("data-kette"))) {
        gasBlattZeigen(kette(el.getAttribute("data-kette")), stand.gasAngebot.a, "Die Wallet hat sich inzwischen zugesperrt. Bitte das Passwort eingeben.");
        return;
      }
      var wGas = laden();
      if (!wGas) {
        melden("wl-gas-msg", "Auf diesem Gerät liegt keine Wallet.", false);
        return;
      }
      var kGas = kette(el.getAttribute("data-kette"));
      if (!kGas) {
        melden("wl-gas-msg", "Unbekannte Kette.", false);
        return;
      }
      var freiG = el.getAttribute("data-frei") === "1";
      var pwG = (document.getElementById("wl-gas-pw") || {}).value || "";
      if (!freiG && !pwG && !tresorOffen()) {
        melden("wl-gas-msg", "Das Passwort fehlt.", false);
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-gas-msg", "Wird unterschrieben und eingereicht … das dauert einen Moment.", true);
      gasTanken(wGas, pwG, kGas).then(function(e) {
        UI.closeSheet();
        UI.toast(e && e.nachgeholt ? "Das Gas aus deinem letzten Versuch ist jetzt unterwegs, ohne neue Gebühr." : "Gas ist unterwegs. In ein paar Sekunden kannst du senden.");
        neuZeichnen();
      }).catch(function(err) {
        if (err && err.neuesAngebot) {
          gasBlattZeigen(kGas, err.neuesAngebot, err.message);
          return;
        }
        el.disabled = false;
        if (istPwFalsch(err)) {
          pwFalschZeigen("wl-gas-msg");
          return;
        }
        melden("wl-gas-msg", err && err.message ? err.message : "Das hat nicht geklappt.", false);
      });
      return;
    }
    if (tat === "zusperren") {
      tresorZusperren();
      UI.toast("Zugesperrt.");
      neuZeichnen();
      return;
    }
    if (tat === "vs-pruefen") {
      vorstreckerZeichnen();
      return;
    }
    if (tat === "vs-schalter") {
      var kVs = el.getAttribute("data-kette");
      var ausVs = el.getAttribute("data-aus") === "1";
      fragen({
        titel: ausVs ? "Vorstrecker auf " + kVs + " abschalten?" : "Vorstrecker auf " + kVs + " wieder einschalten?",
        satz: ausVs ? "Danach geht dort nichts mehr hinaus, weder Gas noch kostenlose Überweisungen." : "Danach streckt COMMONS dort wieder Gas vor.",
        ja: ausVs ? "Abschalten" : "Einschalten",
        nein: "Abbrechen",
        gefahr: ausVs
      }, function() {
        if (el.disabled) {
          return;
        }
        el.disabled = true;
        Api.call("wallet_vorstrecker_schalter", {
          kette: kVs,
          aus: ausVs
        }).then(function() {
          UI.toast(ausVs ? "Abgeschaltet." : "Eingeschaltet.");
          vorstreckerZeichnen();
        }).catch(function(e) {
          el.disabled = false;
          melden("wl-vs-msg", e.message, false);
        });
      });
      return;
    }
    if (tat === "vs-entstopfen") {
      var kVe = el.getAttribute("data-kette");
      fragen({
        titel: "Ersatzsendung auf " + kVe + " schicken?",
        satz: "Eine Sendung an die Vorstreckerwallet selbst, mit höherer Gebühr. Das löst eine Sendung, die nicht in einen Block kommt. Es kostet eine gewöhnliche Netzgebühr.",
        ja: "Ersatz senden",
        nein: "Abbrechen",
        gefahr: false
      }, function() {
        if (el.disabled) {
          return;
        }
        el.disabled = true;
        melden("wl-vs-msg", "Wird geschickt …", true);
        Api.call("wallet_vorstrecker_entstopfen", {
          kette: kVe
        }).then(function(j) {
          UI.toast(j.tx ? "Ersatzsendung ist unterwegs." : "Im Knoten hing nichts. Der Zähler ist nachgezogen.");
          vorstreckerZeichnen();
        }).catch(function(e) {
          el.disabled = false;
          melden("wl-vs-msg", e.message, false);
        });
      });
      return;
    }
    if (tat === "adr-neu") {
      sheetAdresseVerknuepfen();
      return;
    }
    if (tat === "adr-neu-los") {
      var wA2 = laden();
      if (!wA2) {
        melden("wl-adrn-msg", "Auf diesem Gerät liegt keine Wallet.", false);
        return;
      }
      if (!tresorOffen() && !document.getElementById("wl-adr-pw")) {
        sheetAdresseVerknuepfen();
        return;
      }
      var pwA2 = (document.getElementById("wl-adr-pw") || {}).value || "";
      if (!pwA2 && !tresorOffen()) {
        melden("wl-adrn-msg", "Das Passwort fehlt.", false);
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-adrn-msg", "Wird unterschrieben …", true);
      adresseNachweisen(wA2, pwA2).then(function(n) {
        return Api.call("wallet_adresse_setzen", {
          evm: n.evm,
          btc: n.btc || null,
          nachweis: n.nachweis,
          nachweis_zeit: n.nachweis_zeit
        });
      }).then(function() {
        UI.closeSheet();
        UI.toast("Verknüpft und bestätigt.");
        freiCache = {};
        adressbuchZeichnen();
      }).catch(function(e) {
        el.disabled = false;
        if (istPwFalsch(e)) {
          pwFalschZeigen("wl-adrn-msg");
          return;
        }
        melden("wl-adrn-msg", e && e.message ? e.message : "Das hat nicht geklappt.", false);
      });
      return;
    }
    if (tat === "adr-weg") {
      fragen({
        titel: "Verknüpfung lösen?",
        satz: "Danach findet dich niemand mehr über deine COMMONS-Adresse, und Überweisungen an dich kosten wieder die normale Gebühr. Deine Wallet selbst bleibt unberührt.",
        ja: "Verknüpfung lösen",
        nein: "Abbrechen",
        gefahr: true
      }, function() {
        Api.call("wallet_adresse_weg").then(function() {
          UI.toast("Gelöst.");
          adressbuchZeichnen();
        }).catch(function(e) {
          melden("wl-adr-msg", e.message, false);
        });
      });
      return;
    }
    if (tat === "an-commons") {
      var feldQ = document.getElementById("wl-an-commons");
      var q = feldQ ? (feldQ.value || "").trim() : "";
      if (!q) {
        melden("wl-send-msg", "Gib die COMMONS-Adresse ein.", false);
        return;
      }
      melden("wl-send-msg", "Wird gesucht …", true);
      var gesucht = q.toLowerCase();
      if (gesucht.indexOf("@") < 0) {
        gesucht += "@" + (COMMONS_CONFIG && COMMONS_CONFIG.mailDomain || "commons.post");
      }
      Api.call("wallet_adresse_suchen", {
        q: q
      }).then(function(j) {
        if (!j.evm) {
          throw new Error(j.name + " hat keine Ethereum-Adresse hinterlegt.");
        }
        if (!j.nachweis) {
          throw new Error(ohneNachweisText(j.name));
        }
        return libHolen().then(function(K) {
          if (!adresseNachweisGueltig(K, j, gesucht)) {
            throw new Error("Die Adresse von " + j.name + " ließ sich nicht als seine eigene bestätigen. Es wurde nichts übernommen. Frag ihn direkt nach seiner Adresse.");
          }
          var evmP = evmMitPruefsumme(K, j.evm);
          var erw = stand.senden ? stand.senden.erwartet : null;
          var anders = !!(erw && erw.commons === q && String(erw.adresse).toLowerCase() !== String(j.evm).toLowerCase());
          var anFeld = document.getElementById("wl-an");
          if (anFeld) {
            anFeld.value = evmP;
          }
          if (stand.senden) {
            stand.senden.erwartet = null;
            stand.senden.an = evmP;
            stand.senden.commons = {
              name: j.name,
              address: j.address || gesucht,
              adr: evmP
            };
          }
          var wer = j.name + " (" + gesucht + ")";
          melden("wl-send-msg", anders ? "Achtung: " + wer + " hat jetzt eine ANDERE Adresse als beim letzten Senden. Erst senden, wenn " + j.name + " dir die neue persönlich bestätigt hat." : wer + ": Adresse übernommen und bestätigt.", !anders);
        });
      }).catch(function(e) {
        if (stand.senden) {
          stand.senden.erwartet = null;
        }
        melden("wl-send-msg", e.message, false);
      });
      return;
    }
    if (tat === "pw-aendern") {
      sheetPasswortAendern();
      return;
    }
    if (tat === "pw-aendern-hoch") {
      abgleich = null;
      sheetPasswortAendern(true);
      return;
    }
    if (tat === "pw-vergessen") {
      sheetPasswortVergessen();
      return;
    }
    if (tat === "pw-aendern-los") {
      var wJetzt = laden();
      if (!wJetzt) {
        melden("wl-pwa-msg", "Auf diesem Gerät liegt keine Wallet.", false);
        return;
      }
      var alt = (document.getElementById("wl-pw-alt") || {}).value || "";
      var neu1 = (document.getElementById("wl-pw-neu1") || {}).value || "";
      var neu2 = (document.getElementById("wl-pw-neu2") || {}).value || "";
      var hochA = el.getAttribute("data-hoch") === "1";
      var minA = hochA ? 12 : pwMindestens();
      if (neu1.length < minA) {
        melden("wl-pwa-msg", hochA ? "Für den Tresor auf deinem Konto braucht das neue Passwort mindestens 12 Zeichen; ein kurzer Satz geht gut." : pwZuKurzSatz(minA), false);
        return;
      }
      if (neu1 !== neu2) {
        melden("wl-pwa-msg", "Die beiden neuen Passwörter sind nicht gleich.", false);
        return;
      }
      if (neu1 === alt) {
        melden("wl-pwa-msg", "Das neue Passwort ist dasselbe wie das alte.", false);
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-pwa-msg", "Wird geändert … das dauert einen Moment.", true);
      aufschliessen(wJetzt.tresor, alt).then(function(woerter) {
        return einschliessen(woerter, neu1);
      }).then(function(neuerTresor) {
        wJetzt.tresor = neuerTresor;
        sichern(wJetzt);
        stand.kontoPwBestaetigt = false;
        UI.closeSheet();
        if (!window.Api || !Api.loggedIn()) {
          UI.toast("Passwort geändert, auf diesem Gerät.");
          neuZeichnen();
          return;
        }
        kontoAbgleich(wJetzt, neu1, hochA ? {
          bisherig: alt,
          nach: "Das Passwort auf diesem Gerät ist geändert."
        } : {
          bisherig: alt,
          nurWennDa: true,
          nach: "Das Passwort auf diesem Gerät ist geändert."
        });
        alt = null;
        neu1 = null;
        neu2 = null;
      }).catch(function(e) {
        el.disabled = false;
        if (e && e.name === "OperationError") {
          pwFalschZeigen("wl-pwa-msg");
          return;
        }
        melden("wl-pwa-msg", e && e.message ? e.message : "Das hat nicht geklappt.", false);
      });
      return;
    }
    if (tat === "zurueck") {
      stand.pwWoerter = false;
      sheetZurueckholen(12);
      return;
    }
    if (tat === "pw-woerter") {
      if (!laden()) {
        stand.pwWoerter = false;
        sheetZurueckholen(12);
        return;
      }
      stand.pwWoerter = true;
      sheetZurueckholen(12);
      return;
    }
    if (tat === "zurueck-12" || tat === "zurueck-24") {
      var behalten = [];
      for (var bi = 0; bi < stand.zurueckAnzahl; bi++) {
        var bf = document.getElementById("wz-" + bi);
        behalten.push(bf ? bf.value || "" : "");
      }
      sheetZurueckholen(tat === "zurueck-24" ? 24 : 12, behalten);
      return;
    }
    if (tat === "zurueck-weiter") {
      var teile = [];
      var leer = [];
      for (var zi = 0; zi < stand.zurueckAnzahl; zi++) {
        var zf = document.getElementById("wz-" + zi);
        var wort = zf ? (zf.value || "").trim().toLowerCase() : "";
        if (!wort) {
          leer.push(zi + 1);
        }
        teile.push(wort);
      }
      if (leer.length) {
        melden("wl-zurueck-msg", leer.length === 1 ? "Feld " + leer[0] + " ist noch leer." : "Diese Felder sind noch leer: " + leer.join(", ") + ".", false);
        return;
      }
      var text = teile.join(" ");
      melden("wl-zurueck-msg", "Wird geprüft …", true);
      libHolen().then(function(K) {
        var unbekannt = [];
        for (var ui = 0; ui < teile.length; ui++) {
          if (wortBekannt(teile[ui]) === false) {
            unbekannt.push(ui + 1);
          }
        }
        if (unbekannt.length === 1) {
          throw new Error("Das Wort an Stelle " + unbekannt[0] + ' ("' + teile[unbekannt[0] - 1] + '") gibt es in der Liste der 2048 Wörter nicht. Sieh auf deinem Zettel noch einmal nach.');
        }
        if (unbekannt.length > 1) {
          throw new Error("Diese Stellen stehen so nicht in der Liste der 2048 Wörter: " + unbekannt.join(", ") + ".");
        }
        if (!K.validateMnemonic(text, K.wordlist)) {
          throw new Error("Jedes einzelne Wort gibt es, aber zusammen ergeben sie keine gültige Wallet. Das heißt fast immer: zwei Wörter stehen vertauscht, oder eines sitzt auf der falschen Nummer. Geh deinen Zettel von 1 bis " + teile.length + " durch.");
        }
        if (stand.pwWoerter) {
          var wPw = laden();
          var evmSoll = wPw ? evmVon(wPw) : "";
          return K.ausWoertern(text, "").then(function(wurzelPw) {
            var evmIst = "";
            try {
              evmIst = String(K.ethAdresse(K.ableiten(wurzelPw, PFAD_EVM).publicKey)).toLowerCase();
            } catch (e) {
              evmIst = "";
            }
            try {
              if (wurzelPw.wipePrivateData) {
                wurzelPw.wipePrivateData();
              }
            } catch (e) {}
            if (!evmSoll || evmIst !== evmSoll) {
              throw new Error("Diese Wörter gehören zu einer anderen Wallet als der auf diesem Gerät. Das Passwort wurde nicht geändert. Sieh auf dem richtigen Zettel nach.");
            }
            stand.woerter = text;
            sheetPasswort("pw-woerter-sichern");
          });
        }
        if (stand.adresseEgal) {
          stand.woerter = text;
          sheetPasswort("zurueck-sichern");
          return;
        }
        return verknuepfteAdresse().then(function(sollW) {
          if (!sollW) {
            stand.woerter = text;
            sheetPasswort("zurueck-sichern");
            return;
          }
          return K.ausWoertern(text, "").then(function(wurzelW) {
            var evmW = "";
            try {
              evmW = String(K.ethAdresse(K.ableiten(wurzelW, PFAD_EVM).publicKey));
            } catch (e) {
              evmW = "";
            }
            try {
              if (wurzelW.wipePrivateData) {
                wurzelW.wipePrivateData();
              }
            } catch (e) {}
            if (!evmW || gleicheAdresse(evmW, sollW)) {
              stand.woerter = text;
              sheetPasswort("zurueck-sichern");
              return;
            }
            melden("wl-zurueck-msg", "", true);
            var bW = document.getElementById("wl-zurueck-warum");
            warumIn(bW, warumHtml("W5"));
          });
        });
      }).catch(function(e) {
        melden("wl-zurueck-msg", e && e.message ? e.message : "Unbekannter Fehler.", false);
      });
      return;
    }
    if (tat === "loeschen") {
      UI.openSheet('<h3>Wallet von diesem Gerät löschen</h3><p class="sub neg"><strong>Das Geld bleibt auf der Blockchain, aber du kommst nur noch mit deinen zwölf Wörtern daran.</strong> Hast du sie nicht auf Papier, ist es verloren, und niemand kann es zurückholen.</p><label class="wl-pruef"><span class="pk-label">Tippe LÖSCHEN, um es zu bestätigen</span><input type="text" class="wl-feld mono" id="wl-del" autocomplete="off" autocapitalize="characters"></label><p class="sub wl-msg" id="wl-del-msg"></p><div class="btn-row"><button type="button" class="btn btn-danger" data-wl="loeschen-ok">Endgültig löschen</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
      return;
    }
    if (tat === "loeschen-ok") {
      var d = document.getElementById("wl-del");
      var delWort = d ? d.value.trim().toUpperCase() : "";
      if (!d || delWort !== "LÖSCHEN" && delWort !== "LOESCHEN") {
        melden("wl-del-msg", "Bitte genau LÖSCHEN eintippen.", false);
        return;
      }
      try {
        localStorage.removeItem(SPEICHER);
      } catch (e) {}
      try {
        localStorage.removeItem(EMPF_KEY);
        localStorage.removeItem(VERLAUF_KEY);
      } catch (e) {}
      stand.guthaben = {};
      UI.closeSheet();
      UI.toast("Wallet von diesem Gerät entfernt.");
      zeigeLeer();
      return;
    }
    if (tat === "tx-pruefen") {
      txPruefen();
      return;
    }
    if (tat === "tresor-nachsehen") {
      stand.serverTresor = void 0;
      stand.serverTresorFehler = null;
      stand.serverTresorFehlerObj = null;
      stand.serverTresorOhneFaktor = false;
      stand.kontoTresor = null;
      stand.frei.fall = null;
      neuZeichnen();
      return;
    }
    if (tat === "tresor-hoch") {
      var wT2 = laden();
      if (!wT2) {
        return;
      }
      var abgleichen = !!stand.serverTresor && !stand.serverTresorFehler;
      UI.openSheet("<h3>" + (abgleichen ? "Passwort mit dem Konto abgleichen" : "Tresor auf dein Konto legen") + "</h3>" + (abgleichen ? '<p class="sub">Auf deinem Konto liegt schon ein Tresor. COMMONS prüft mit deinem Passwort, ob es dieselbe Wallet ist, und stellt ihn dann auf das Passwort dieses Geräts um. Fragt es nach dem bisherigen Passwort, gilt dort noch ein anderes.</p>' : '<p class="sub">Danach kannst du dich an jedem Gerät mit deinem Passwort anmelden. Hochgeladen wird nur der verschlossene Tresor, nicht dein Passwort und nicht deine Wörter. COMMONS kann ihn nicht öffnen.</p><p class="sub neg"><strong>Dein Passwort muss lang sein.</strong> Solange der Tresor nur auf diesem Gerät liegt, braucht ein Angreifer das Gerät. Sobald er auf dem Server liegt, reicht ihm die Datenbank, und dann probiert er Passwörter durch, so lange er will. Darum mindestens 12 Zeichen.</p>') + '<label class="wl-pruef"><span class="pk-label">Dein Wallet-Passwort (das dieses Geräts)</span><input type="password" class="wl-feld" id="wl-th-pw" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"></label><p class="sub wl-msg" id="wl-th-msg" role="status"></p><div id="wl-th-warum"></div><div class="btn-row"><button type="button" class="btn" data-wl="tresor-hoch-ok">' + (abgleichen ? "Abgleichen" : "Hochladen") + '</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>', {
        schutz: true
      });
      return;
    }
    if (tat === "tresor-hoch-ok") {
      var wT3 = laden();
      if (!wT3) {
        return;
      }
      var pwTh = (document.getElementById("wl-th-pw") || {}).value || "";
      var boxTh = document.getElementById("wl-th-warum");
      if (boxTh) {
        boxTh.innerHTML = "";
      }
      if (!pwTh) {
        melden("wl-th-msg", "Gib zuerst dein Wallet-Passwort ein.", false);
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-th-msg", "Wird geprüft …", true);
      setTimeout(function() {
        aufschliessen(wT3.tresor, pwTh).then(function() {
          if (pwTh.length < 12) {
            el.disabled = false;
            melden("wl-th-msg", "", true);
            warumIn(boxTh, warumHtml("P3b"));
            pwTh = null;
            return;
          }
          kontoAbgleich(wT3, pwTh, {});
          pwTh = null;
        }, function(e) {
          el.disabled = false;
          pwTh = null;
          var fTh = fehlerFall(e, "holen");
          melden("wl-th-msg", "", true);
          warumIn(boxTh, fTh === "P1" ? warumHtml("P1", {
            warum: P1_GERAET.warum,
            zusatz: P1_GERAET.zusatz,
            schritte: P1_GERAET.schritte,
            knoepfe: [ {
              wl: "th-fokus",
              text: "Noch einmal"
            } ].concat(P1_GERAET.knoepfe)
          }) : warumHtml(fTh, {
            nochmal: "th-fokus",
            genauer: fehlerGenauer(fTh, e)
          }));
        });
      }, 60);
      return;
    }
    if (tat === "th-fokus") {
      var fTf = document.getElementById("wl-th-pw");
      if (fTf) {
        fTf.focus();
        if (fTf.select) {
          fTf.select();
        }
      }
      return;
    }
    if (tat === "tresor-weg") {
      UI.openSheet('<h3>Tresor vom Konto entfernen</h3><p class="sub">Die Wallet auf diesem Gerät bleibt, wie sie ist. Nur die Kopie auf dem Server wird gelöscht. Danach kommst du an einem neuen Gerät nur noch mit deinen zwölf Wörtern hinein.</p><label class="wl-pruef"><span class="pk-label">Dein Wallet-Passwort</span><input type="password" class="wl-feld" id="wl-tw-pw" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label><p class="sub wl-msg" id="wl-tw-msg"></p><div id="wl-tw-mehr"></div><div class="btn-row"><button type="button" class="btn btn-danger" data-wl="tresor-weg-ok">Entfernen</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>', {
        schutz: true
      });
      return;
    }
    if (tat === "tresor-weg-ok") {
      var wTw = laden();
      var pwTw = (document.getElementById("wl-tw-pw") || {}).value || "";
      if (!wTw || !wTw.tresor) {
        melden("wl-tw-msg", "Auf diesem Gerät liegt keine Wallet.", false);
        return;
      }
      if (!pwTw) {
        melden("wl-tw-msg", "Das Passwort fehlt.", false);
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-tw-msg", "Wird geprüft …", true);
      var sollTw = String(wTw.adressen.evm || "");
      aufschliessen(wTw.tresor, pwTw).then(function() {
        melden("wl-tw-msg", "Der Tresor auf dem Konto wird geholt und geprüft …", true);
        return tresorServerHolen();
      }, function() {
        throw new Error("Das Passwort stimmt nicht.");
      }).then(function(j) {
        var tK = null;
        try {
          tK = tresorAusAntwort(j);
        } catch (eK) {
          return "anders";
        }
        if (!tK) {
          return "leer";
        }
        return evmAusTresor(tK, pwTw).then(function(evm) {
          return gleicheAdresse(evm, sollTw) ? "gleich" : "anders";
        }, function(eO) {
          if (eO && (eO.name === "OperationError" || eO.fall === "P4")) {
            return "anders";
          }
          throw eO;
        });
      }).then(function(wie) {
        pwTw = null;
        if (wie === "leer") {
          stand.serverTresor = null;
          stand.kontoTresor = null;
          UI.closeSheet();
          UI.toast("Auf deinem Konto lag kein Tresor mehr.");
          neuZeichnen();
          return;
        }
        if (wie === "anders") {
          el.disabled = false;
          melden("wl-tw-msg", "", true);
          var mehr = document.getElementById("wl-tw-mehr");
          if (mehr) {
            mehr.innerHTML = '<div class="wl-warum" role="status"><h3>Der Tresor auf dem Konto passt nicht zu dieser Wallet</h3><p class="sub">Er geht mit diesem Passwort nicht auf, oder er gehört zu einer anderen Wallet. Löschst du ihn, ist diese Kopie weg; gehört sie zu einer anderen Wallet, hilft dann nur deren Zettel.</p><label class="wl-pruef"><span class="pk-label">Tippe LÖSCHEN, um ihn trotzdem zu entfernen</span><input type="text" class="wl-feld mono" id="wl-tw-del" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><div class="btn-row"><button type="button" class="btn btn-danger" data-wl="tresor-weg-endgueltig">Trotzdem entfernen</button></div></div>';
          }
          var knopfTw = document.querySelector('#sheet-root [data-wl="tresor-weg-ok"]');
          if (knopfTw) {
            knopfTw.disabled = true;
          }
          return;
        }
        melden("wl-tw-msg", "Wird entfernt …", true);
        return tresorServerLoeschen().then(function() {
          stand.serverTresor = null;
          stand.kontoTresor = null;
          stand.kontoPwBestaetigt = false;
          UI.closeSheet();
          UI.toast("Tresor vom Konto entfernt.");
          neuZeichnen();
        });
      }).catch(function(e) {
        pwTw = null;
        el.disabled = false;
        var fTw = fehlerFall(e, "sichern");
        var mehr2 = document.getElementById("wl-tw-mehr");
        if (e && e.message === "Das Passwort stimmt nicht.") {
          if (mehr2) {
            mehr2.innerHTML = "";
          }
          pwFalschZeigen("wl-tw-msg");
          return;
        }
        melden("wl-tw-msg", "", false);
        if (mehr2) {
          mehr2.innerHTML = warumHtml(fTw, {
            knoepfe: [],
            genauer: fehlerGenauer(fTw, e)
          });
        }
      });
      return;
    }
    if (tat === "tresor-weg-endgueltig") {
      var delTw = document.getElementById("wl-tw-del");
      var wortTw = delTw ? delTw.value.trim().toUpperCase() : "";
      if (wortTw !== "LÖSCHEN" && wortTw !== "LOESCHEN") {
        melden("wl-tw-msg", "Bitte genau LÖSCHEN eintippen.", false);
        return;
      }
      if (el.disabled) {
        return;
      }
      el.disabled = true;
      melden("wl-tw-msg", "Wird entfernt …", true);
      tresorServerLoeschen().then(function() {
        stand.serverTresor = null;
        stand.kontoTresor = null;
        stand.kontoPwBestaetigt = false;
        UI.closeSheet();
        UI.toast("Tresor vom Konto entfernt.");
        neuZeichnen();
      }).catch(function(e) {
        el.disabled = false;
        var fTe = fehlerFall(e, "sichern");
        var mehr3 = document.getElementById("wl-tw-mehr");
        if (mehr3) {
          mehr3.innerHTML = warumHtml(fTe, {
            knoepfe: [],
            genauer: fehlerGenauer(fTe, e)
          });
        }
      });
      return;
    }
    if (tat === "token-neu") {
      stand.tokenNeu = {
        kette: null,
        vertrag: ""
      };
      sheetTokenNeu(null, null);
      return;
    }
    if (tat === "token-vorschlag") {
      var kSel0 = document.getElementById("wl-tok-kette");
      stand.tokenNeu = {
        kette: kSel0 ? kSel0.value : null,
        vertrag: el.getAttribute("data-vertrag")
      };
      sheetTokenNeu(null, null);
      var knopf = document.querySelector('[data-wl="token-pruefen"]');
      if (knopf) {
        knopf.click();
      }
      return;
    }
    if (tat === "token-pruefen") {
      var kSel = document.getElementById("wl-tok-kette");
      var aSel = document.getElementById("wl-tok-adr");
      var wT = laden();
      if (!kSel || !aSel || !wT) {
        return;
      }
      var kT = kette(kSel.value);
      var vertrag = aSel.value.trim().replace(/\s+/g, "");
      stand.tokenNeu = {
        kette: kSel.value,
        vertrag: vertrag
      };
      if (!kT) {
        sheetTokenNeu("Diese Kette kenne ich nicht.", null);
        return;
      }
      if (!/^0x[0-9a-fA-F]{40}$/.test(vertrag)) {
        sheetTokenNeu("Das ist keine Vertragsadresse. Sie beginnt mit 0x und hat 40 Zeichen danach.", null);
        return;
      }
      melden("wl-tok-msg", "Der Vertrag wird gefragt …", true);
      tokenErkunden(kT, vertrag, wT.adressen.evm).then(function(g3) {
        var schon = alleToken().filter(function(t) {
          return t.kette === kT.id && (t.vertrag.toLowerCase() === vertrag.toLowerCase() || t.kurz.toUpperCase() === g3.kurz.toUpperCase());
        });
        if (schon.length) {
          sheetTokenNeu("Auf " + kT.name + " gibt es hier schon einen Token mit diesem Kürzel oder dieser Adresse.", null);
          return;
        }
        sheetTokenNeu(null, g3);
      }).catch(function(e) {
        sheetTokenNeu(e && e.message ? e.message : "Der Vertrag hat nicht geantwortet.", null);
      });
      return;
    }
    if (tat === "token-hinzu") {
      var g2 = stand.tokenGefunden;
      if (!g2) {
        return;
      }
      var liste = eigeneToken();
      liste.push({
        kette: g2.kette,
        vertrag: g2.vertrag,
        kurz: g2.kurz,
        name: g2.name,
        stellen: g2.stellen
      });
      eigeneTokenSichern(liste);
      stand.tokenNeu = null;
      stand.tokenGefunden = null;
      UI.closeSheet();
      UI.toast(g2.kurz + " aufgenommen.");
      neuZeichnen();
      return;
    }
    if (tat === "token-weg") {
      var vw = el.getAttribute("data-vertrag");
      var kw = el.getAttribute("data-kette");
      eigeneTokenSichern(eigeneToken().filter(function(t) {
        return !(t.kette === kw && t.vertrag === vw);
      }));
      UI.closeSheet();
      UI.toast("Token entfernt.");
      neuZeichnen();
      return;
    }
    if (tat === "senden") {
      var id = el.getAttribute("data-was");
      var sache = sendeSache(id);
      if (!sache) {
        UI.toast("Diese Zeile lässt sich nicht senden.");
        return;
      }
      stand.senden = {
        id: id,
        sache: sache,
        an: "",
        betrag: null,
        betragText: "",
        alles: false,
        eile: "sparsam",
        gebaut: null
      };
      sheetSendenForm(null);
      return;
    }
    if (tat === "eile") {
      if (!stand.senden) {
        return;
      }
      sendenFormLesen();
      stand.senden.eile = el.getAttribute("data-eile");
      sheetSendenForm(null);
      return;
    }
    if (tat === "senden-ab") {
      stand.senden = null;
      UI.closeSheet();
      return;
    }
    if (tat === "senden-schluss") {
      stand.senden = null;
      UI.closeSheet();
      if (document.body.getAttribute("data-route") === "wallet") {
        neuZeichnen();
      }
      return;
    }
    if (tat === "chat-bescheid") {
      var cb = stand.chatBescheid;
      stand.senden = null;
      stand.chatBescheid = null;
      UI.closeSheet();
      if (cb && typeof cb.fn === "function") {
        try {
          cb.fn(cb.text);
        } catch (e) {}
      }
      return;
    }
    if (tat === "empf-nehmen") {
      if (!stand.senden) {
        return;
      }
      sendenFormLesen();
      var atr = el.getAttribute("data-commons");
      var adrE = el.getAttribute("data-adr") || "";
      if (atr && stand.senden.sache.kette.art === "evm") {
        var feldA = document.getElementById("wl-an-commons");
        var knopfA = document.querySelector('[data-wl="an-commons"]');
        if (feldA && knopfA) {
          stand.senden.erwartet = {
            commons: atr,
            adresse: adrE
          };
          feldA.value = atr;
          knopfA.click();
          return;
        }
      }
      stand.senden.an = adrE;
      stand.senden.commons = null;
      var anF = document.getElementById("wl-an");
      if (anF) {
        anF.value = adrE;
      }
      melden("wl-send-msg", "Adresse aus deiner Liste übernommen. Vergleich sie trotzdem mit der, die du kennst.", true);
      return;
    }
    if (tat === "chat-muenze") {
      var zC = stand.chatZiel;
      var idC = el.getAttribute("data-was");
      var sacheC = sendeSache(idC);
      if (!zC || !sacheC) {
        return;
      }
      var anC = sacheC.kette.art === "btc" ? zC.btc : zC.evm;
      if (!anC) {
        UI.toast("Für diese Kette ist keine Adresse da.");
        return;
      }
      stand.senden = {
        id: idC,
        sache: sacheC,
        an: anC,
        betrag: null,
        betragText: "",
        alles: false,
        eile: "sparsam",
        gebaut: null,
        commons: zC.address ? {
          name: zC.name,
          address: zC.address,
          adr: anC
        } : null,
        vonChat: {
          name: zC.name,
          address: zC.address,
          geprueft: !!zC.geprueft,
          nachricht: zC.nachricht
        }
      };
      sheetSendenForm(null);
      return;
    }
    if (tat === "empf-senden") {
      var eS = empfaenger()[Number(el.getAttribute("data-i"))];
      if (!eS) {
        return;
      }
      if (eS.commons && eS.art === "evm") {
        sendenAn({
          name: eS.name || eS.commons,
          address: eS.commons
        });
        return;
      }
      zielWaehlen({
        name: eS.name || kurzAdresse(eS.adresse),
        address: null,
        geprueft: false,
        evm: eS.art === "evm" ? eS.adresse : null,
        btc: eS.art === "btc" ? eS.adresse : null,
        nachricht: null
      });
      return;
    }
    if (tat === "empf-umbenennen") {
      var iU = Number(el.getAttribute("data-i"));
      var eU = empfaenger()[iU];
      if (!eU) {
        return;
      }
      UI.openSheet('<h3>Name für diesen Empfänger</h3><p class="sub mono">' + esc(eU.adresse) + '</p><label class="wl-pruef"><span class="pk-label">Name</span><input type="text" class="wl-feld" id="wl-empf-name" maxlength="40" autocomplete="off" value="' + esc(eU.name || "") + '"></label><div class="btn-row"><button type="button" class="btn" data-wl="empf-umbenennen-ok" data-i="' + iU + '">Sichern</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
      return;
    }
    if (tat === "empf-umbenennen-ok") {
      var lU = empfaenger();
      var xU = lU[Number(el.getAttribute("data-i"))];
      var nU = String((document.getElementById("wl-empf-name") || {}).value || "").trim().slice(0, 40);
      if (xU) {
        xU.name = nU;
        listeSichern(EMPF_KEY, lU);
      }
      UI.closeSheet();
      neuZeichnen();
      return;
    }
    if (tat === "empf-weg") {
      var lW = empfaenger();
      lW.splice(Number(el.getAttribute("data-i")), 1);
      listeSichern(EMPF_KEY, lW);
      UI.toast("Empfänger entfernt.");
      neuZeichnen();
      return;
    }
    if (tat === "verlauf-stand") {
      verlaufStandHolen(true);
      return;
    }
    if (tat === "senden-weiter") {
      if (!stand.senden) {
        return;
      }
      sendenFormLesen();
      var s = stand.senden;
      if (!s.an) {
        sheetSendenForm("Es fehlt die Zieladresse.");
        return;
      }
      var k = s.sache.kette;
      if (k.art === "btc") {
        if (!WK.btcAdresseGueltig(s.an, k.netz === "testnet" ? "testnet" : "mainnet")) {
          sheetSendenForm("Das ist keine gültige " + k.name + "-Adresse. Diese Fassung kennt nur Adressen, die mit " + (k.netz === "testnet" ? "tb1" : "bc1") + " beginnen.");
          return;
        }
      } else {
        var p = WK.ethAdressePruefen(s.an);
        if (!p.gueltig) {
          sheetSendenForm("Das ist keine gültige Ethereum-Adresse.");
          return;
        }
        if (!p.mitPruefsumme) {
          sheetSendenForm("Diese Adresse ist ganz klein oder ganz groß geschrieben und trägt deshalb keine Prüfsumme. Ein Tippfehler darin fällt nicht auf. Hol sie dir noch einmal in der Schreibweise, wie der Empfänger sie anzeigt.");
          return;
        }
      }
      if (!s.alles) {
        var r = textZuEinheiten(s.betragText, s.sache.stellen);
        if (r.fehler) {
          sheetSendenForm(r.fehler);
          return;
        }
        s.betrag = r.wert;
        var g = stand.guthaben[s.id];
        if (g && g.stand === "da" && s.betrag > g.wert) {
          sheetSendenForm("Das ist mehr, als auf dieser Adresse liegt.");
          return;
        }
      } else {
        if (s.sache.token) {
          var gt = stand.guthaben[s.id];
          if (!gt || gt.stand !== "da") {
            sheetSendenForm('Für "alles senden" muss der Bestand bekannt sein. Hol die Guthaben neu.');
            return;
          }
          if (gt.wert <= 0) {
            sheetSendenForm("Von diesem Token liegt nichts da.");
            return;
          }
          s.betrag = gt.wert;
        } else {
          s.betrag = null;
        }
      }
      if (s.sache.token && s.sache.kette.art === "evm" && s.betrag && s.an) {
        melden("wl-send-msg", "Wird geprüft …", true);
        freiPruefen(s.sache.kette, s.an, s.sache.token).then(function(frei) {
          if (frei) {
            sheetSendenFrei();
          } else {
            sheetSendenPasswort();
          }
        }).catch(function() {
          sheetSendenPasswort();
        });
        return;
      }
      sheetSendenPasswort();
      return;
    }
    if (tat === "senden-bauen") {
      var wS = laden();
      var pwS = document.getElementById("wl-pw-send");
      if (!wS || !stand.senden) {
        return;
      }
      if (!pwS && !tresorOffen()) {
        return;
      }
      melden("wl-send2-msg", "Wird entschlüsselt und gebaut, das dauert einen Moment …", true);
      ueberweisungBauen(wS, pwS ? pwS.value : "").then(function(gebaut) {
        stand.senden.gebaut = gebaut;
        sheetSendenBestaetigen();
      }).catch(function(e) {
        if (istPwFalsch(e)) {
          pwFalschZeigen("wl-send2-msg");
          return;
        }
        melden("wl-send2-msg", e && e.message ? e.message : "Unbekannter Fehler.", false);
      });
      return;
    }
    if (tat === "senden-frei") {
      var wF = laden();
      var sF = stand.senden;
      if (!wF || !sF) {
        return;
      }
      if (!tresorOffen() && !document.getElementById("wl-frei-pw")) {
        sheetSendenFrei();
        return;
      }
      var pwF = (document.getElementById("wl-frei-pw") || {}).value || "";
      if (!pwF && !tresorOffen()) {
        melden("wl-frei-msg", "Das Passwort fehlt.", false);
        return;
      }
      if (sF.sache.kette.netz === "mainnet") {
        var okF = document.getElementById("wl-frei-ok");
        if (!okF || okF.value.trim().toUpperCase() !== "SENDEN") {
          melden("wl-frei-msg", "Bitte genau SENDEN eintippen.", false);
          return;
        }
      }
      if (sF.laeuft) {
        return;
      }
      sF.laeuft = true;
      el.disabled = true;
      melden("wl-frei-msg", "Wird unterschrieben und übergeben …", true);
      freiSenden(wF, pwF, sF.sache.kette, sF.sache.token, sF.an, sF.betrag).then(function(e) {
        sF.laeuft = false;
        try {
          nachSendenMerken(sF, e.tx, true);
        } catch (x) {}
        sheetSendenFertig(e.tx);
      }).catch(function(err) {
        sF.laeuft = false;
        var vorher = !!(err && err.vorDemSenden);
        var unklar = !vorher && (!err || err.netz === true || typeof err.status !== "number");
        var offen = err && err.status === 409 && err.daten && err.daten.offen;
        if (unklar || offen) {
          melden("wl-frei-msg", unklar ? "Die Verbindung ist abgerissen. Ob die Überweisung schon unterwegs ist, ist unklar. Bitte NICHT noch einmal senden, sondern in ein paar Minuten im Verlauf nachsehen." : err.message, false);
          return;
        }
        el.disabled = false;
        if (istPwFalsch(err)) {
          pwFalschZeigen("wl-frei-msg");
          return;
        }
        melden("wl-frei-msg", err.message || "Das hat nicht geklappt.", false);
      });
      return;
    }
    if (tat === "senden-los") {
      var wG = laden();
      if (!wG || !stand.senden || !stand.senden.gebaut) {
        return;
      }
      if (stand.senden.sache.kette.netz === "mainnet") {
        var ok = document.getElementById("wl-send-ok");
        if (!ok || ok.value.trim().toUpperCase() !== "SENDEN") {
          melden("wl-send3-msg", "Bitte genau SENDEN eintippen.", false);
          return;
        }
      }
      if (stand.senden.laeuft) {
        return;
      }
      stand.senden.laeuft = true;
      el.setAttribute("disabled", "disabled");
      melden("wl-send3-msg", "Wird ans Netz übergeben …", true);
      ueberweisungSenden(wG).then(function(id2) {
        stand.guthaben = {};
        try {
          nachSendenMerken(stand.senden, id2, false);
        } catch (e) {}
        sheetSendenFertig(id2);
      }).catch(function(e) {
        stand.senden.laeuft = false;
        el.removeAttribute("disabled");
        melden("wl-send3-msg", e && e.message ? e.message : "Das Netz hat nicht angenommen.", false);
      });
      return;
    }
  }
  function sendenFormLesen() {
    if (!stand.senden) {
      return;
    }
    var an = document.getElementById("wl-an");
    var betrag = document.getElementById("wl-betrag");
    var alles = document.getElementById("wl-alles");
    if (an) {
      stand.senden.an = an.value.trim().replace(/\s+/g, "");
    }
    if (stand.senden.commons && !gleicheAdresse(stand.senden.commons.adr, stand.senden.an)) {
      stand.senden.commons = null;
      stand.senden.vonChat = null;
    }
    if (betrag) {
      stand.senden.betragText = betrag.value;
    }
    if (alles) {
      stand.senden.alles = !!alles.checked;
    }
  }
  function aenderung(ev) {
    var el = ev.target;
    if (!el || el.id !== "wl-alles" || !stand.senden) {
      return;
    }
    sendenFormLesen();
    sheetSendenForm(null);
  }
  function evmMitPruefsumme(K, a) {
    try {
      return K && K.ethAddrLib && K.ethAddrLib.addChecksum ? K.ethAddrLib.addChecksum(String(a)) : a;
    } catch (e) {
      return a;
    }
  }
  function hoererAn() {
    if (hoerer) {
      return;
    }
    document.addEventListener("click", klick);
    document.addEventListener("change", aenderung);
    document.addEventListener("submit", function(ev) {
      var form = ev.target;
      if (!form || !form.getAttribute || form.getAttribute("data-wl-form") !== "freischalten") {
        return;
      }
      ev.preventDefault();
      freischalten(form.querySelector('[data-wl="freischalten"]'));
    });
    document.addEventListener("input", function(ev) {
      var t = ev.target;
      if (t && t.id === "wl-frei-pw" && t.closest && t.closest(".wl-frei")) {
        freiFeldBaldLeeren();
      }
    });
    window.addEventListener("popstate", function() {
      setTimeout(nachBlattZuSpaeter, 0);
    });
    document.addEventListener("keydown", function(ev) {
      if (ev.key === "Escape" && UI.sheetOpen()) {
        setTimeout(nachBlattZuSpaeter, 0);
      }
    });
    document.addEventListener("pointerup", function(ev) {
      if (ev.target && ev.target.closest && ev.target.closest("#sheet-root .sheet-grip")) {
        setTimeout(nachBlattZuSpaeter, 400);
      }
    });
    hoerer = true;
  }
  function sendenAn(p, o) {
    o = o || {};
    hoererAn();
    if (!kryptoDa() || !freigeschaltet()) {
      UI.toast("Deine Wallet ist hier nicht verfügbar.");
      return;
    }
    var w = laden();
    if (!w) {
      UI.openSheet('<h3>Noch keine Wallet</h3><p class="sub">Auf diesem Gerät liegt keine Wallet. Leg sie unter Wallet an oder hol sie mit deinem Passwort hierher.</p><div class="btn-row"><a class="btn" href="#/wallet" data-action="close-sheet">Zur Wallet</a><button type="button" class="btn btn-ghost" data-action="close-sheet">Schließen</button></div>');
      return;
    }
    if (!echtgeldFrei()) {
      UI.openSheet('<h3>Senden ist noch zugesperrt</h3><p class="sub">Empfangen geht immer. Zum Senden schaltest du es einmal ausdrücklich frei.</p><div class="btn-row"><button type="button" class="btn btn-danger" data-wl="echtgeld">Senden freischalten</button><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
      return;
    }
    if (!p || !p.address) {
      return;
    }
    UI.openSheet("<h3>Geld an " + esc(p.name || p.address) + '</h3><p class="sub wl-msg" id="wl-chat-msg">Die Adresse wird gesucht und nachgerechnet …</p><div id="wl-chat-liste"></div><div class="btn-row"><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
    var gesucht = String(p.address).toLowerCase();
    if (gesucht.indexOf("@") < 0) {
      gesucht += "@" + (COMMONS_CONFIG && COMMONS_CONFIG.mailDomain || "commons.post");
    }
    libHolen().then(function(K) {
      return Api.call("wallet_adresse_suchen", {
        q: p.address
      }).then(function(j) {
        if (j && j.evm && !j.nachweis) {
          throw new Error(ohneNachweisText(j.name || p.name));
        }
        if (!adresseNachweisGueltig(K, j, gesucht)) {
          throw new Error("Die Adresse ließ sich nicht als die eigene dieser Person bestätigen. Es wird nichts gesendet. Frag direkt nach der Adresse.");
        }
        var zO = {
          name: j.name || p.name || gesucht,
          address: j.address || gesucht,
          geprueft: true,
          evm: j.evm ? evmMitPruefsumme(K, j.evm) : null,
          btc: j.btc || null,
          nachricht: typeof o.nachricht === "function" ? o.nachricht : null
        };
        zielWaehlen(zO, true);
      });
    }).catch(function(e) {
      melden("wl-chat-msg", e && e.message ? e.message : "Das hat nicht geklappt.", false);
    });
  }
  function zielWaehlen(z, offen) {
    hoererAn();
    var w = laden();
    if (!w) {
      return;
    }
    if (!echtgeldFrei()) {
      sendenAn({
        address: null
      });
      return;
    }
    stand.chatZiel = z;
    if (!offen) {
      UI.openSheet("<h3>Geld an " + esc(z.name) + '</h3><p class="sub wl-msg" id="wl-chat-msg"></p><div id="wl-chat-liste"></div><div class="btn-row"><button type="button" class="btn btn-ghost" data-action="close-sheet">Abbrechen</button></div>');
    }
    var fehlt = Object.keys(stand.guthaben || {}).length === 0;
    if (fehlt) {
      guthabenHolen(w);
    }
    preiseHolen(w);
    chatListeZeichnen(0);
  }
  function chatListeZeichnen(runde) {
    var z = stand.chatZiel;
    var box = document.getElementById("wl-chat-liste");
    if (!z || !box) {
      return;
    }
    var r = summeRechnen();
    var moeglich = r.posten.filter(function(p) {
      return p.kette.art === "btc" ? !!z.btc : !!z.evm;
    });
    var mit = moeglich.filter(function(p) {
      return p.guthaben && p.guthaben.stand === "da" && p.guthaben.wert > 0;
    });
    var laeuft = moeglich.some(function(p) {
      return !p.guthaben || p.guthaben.stand === "laeuft";
    });
    melden("wl-chat-msg", z.geprueft ? "Adresse bestätigt: von der Wallet dieser Person unterschrieben. Wähl, was du schicken willst." : "Gespeicherte Adresse. Wähl, was du schicken willst.", true);
    var wa = waehrungJetzt();
    box.innerHTML = mit.length ? '<div class="wl-chat-muenzen">' + mit.map(function(p) {
      var b = betragText(p.guthaben.wert, p.stellen, 6);
      return '<button type="button" class="wl-chat-muenze" data-wl="chat-muenze" data-was="' + esc(p.id) + '">' + muenzZeichen(p.kurz, p.kette.id) + '<span class="wl-chat-muenze-text"><b>' + esc(p.token ? p.name : p.kurz === "ETH" ? "Ethereum" : p.kurz === "BTC" ? "Bitcoin" : p.name) + "</b><small>" + esc(p.kette.name) + '</small></span><span class="wl-chat-muenze-rechts mono">' + esc(b ? b.text : "?") + " " + esc(p.kurz) + (p.wert !== null ? "<small>" + esc(WK.preisText(p.wert, wa) || "") + "</small>" : "") + "</span></button>";
    }).join("") + "</div>" : laeuft ? '<p class="sub wl-laeuft">Deine Guthaben werden geholt …</p>' : '<p class="sub">Auf deinen Adressen liegt nichts, was du dorthin schicken könntest.</p>';
    if (laeuft && runde < 30) {
      setTimeout(function() {
        if (UI.sheetOpen()) {
          chatListeZeichnen(runde + 1);
        }
      }, 700);
    }
  }
  function render() {
    if (aussen && aussen.anbinden) {
      delete aussen.anbinden;
    }
    hoererAn();
    if (document.querySelector("#view .wl-frei") && (freiFeldAktiv() || stand.frei.laeuft)) {
      return;
    }
    if (!kryptoDa()) {
      view().innerHTML = UI.head("Geht hier nicht", "Wallet", "") + warumHtml("S4", {
        karte: true
      });
      return;
    }
    if (!freigeschaltet()) {
      zeigeGesperrt();
      return;
    }
    view().innerHTML = UI.head("Nur auf diesem Gerät", "Wallet", "") + '<div class="card"><p class="sub">Die Wallet wird geladen …</p></div>';
    libHolen().then(function() {
      neuZeichnen();
    }).catch(function(e) {
      view().innerHTML = UI.head("Nicht geladen", "Wallet", "") + warumHtml("S2", {
        karte: true,
        genauer: e && e.message ? String(e.message) : ""
      }) + '<div class="card"><p class="sub">Mit deinen zwölf Wörtern kommst du jederzeit in jeder anderen Wallet an dein Geld.</p></div>';
    });
  }
  function qrSvg(text) {
    if (typeof text !== "string" || !text || text.length > 2e3) {
      return Promise.reject(new Error("Für diesen Text lässt sich kein QR-Code bauen."));
    }
    return libHolen().then(function() {
      var svg = qrBauen(text);
      if (!svg) {
        throw new Error("Der QR-Code ließ sich nicht erzeugen.");
      }
      return svg;
    });
  }
  function hatLokaleWallet() {
    return !!laden();
  }
  var erweiterung = null;
  var aussen = {
    render: render,
    sperren: function() {
      zusperrenGanz(document.hidden);
    },
    qrSvg: qrSvg,
    hatLokaleWallet: hatLokaleWallet,
    sendenAn: sendenAn,
    vergessen: vergessen
  };
  aussen.anbinden = function(f) {
    delete aussen.anbinden;
    if (erweiterung || typeof f !== "function") {
      return;
    }
    var intern = {
      wk: function() {
        return WK;
      },
      libHolen: libHolen,
      laden: laden,
      stand: stand,
      KETTEN: KETTEN,
      kette: kette,
      ketten: ketten,
      token: token,
      alleToken: alleToken,
      eigeneToken: eigeneToken,
      eigeneTokenSichern: eigeneTokenSichern,
      holen: holen,
      rpc: rpc,
      kettePruefen: kettePruefen,
      tokenPruefen: tokenPruefen,
      tokenErkunden: tokenErkunden,
      evmGuthaben: evmGuthaben,
      tokenGuthaben: tokenGuthaben,
      btcGuthaben: btcGuthaben,
      btcMuenzen: btcMuenzen,
      btcGebuehrensatz: btcGebuehrensatz,
      btcSendenRoh: btcSendenRoh,
      evmGebuehren: evmGebuehren,
      evmNonce: evmNonce,
      evmSendenRoh: evmSendenRoh,
      txStand: txStand,
      schluesselHolen: schluesselHolen,
      tresorOffen: tresorOffen,
      PFAD_EVM: PFAD_EVM,
      PFAD_BTC: PFAD_BTC,
      eip191Hash: eip191Hash,
      kurs: kurs,
      kurs24: kurs24,
      kursIdVon: kursIdVon,
      waehrungJetzt: waehrungJetzt,
      summeRechnen: summeRechnen,
      preiseHolen: preiseHolen,
      guthabenHolen: guthabenHolen,
      verlaufHtml: verlaufHtml,
      muenzZeichen: muenzZeichen,
      farbeAus: farbeAus,
      echtgeldFrei: echtgeldFrei,
      melden: melden,
      zeichneNur: zeichneNur,
      neuZeichnenBald: neuZeichnenBald,
      betragText: betragText,
      textZuEinheiten: textZuEinheiten
    };
    try {
      erweiterung = f(Object.freeze(intern)) || null;
    } catch (e) {
      erweiterung = null;
    }
  };
  return aussen;
}();
