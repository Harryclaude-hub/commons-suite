import { createClient } from "npm:@supabase/supabase-js@2";

import * as webpush from "jsr:@negrel/webpush";

const MAIL_DOMAIN = "commons.post";

const RING_SECONDS = 32;

const RING_INTERVAL_MS = 4e3;

const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-commons-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "7200"
};

function ok(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status: status,
    headers: {
      "Content-Type": "application/json",
      ...CORS
    }
  });
}

function fail(msg, status = 400) {
  return ok({
    error: msg
  }, status);
}

async function sha256(text2) {
  const buf = await crypto.subtle.digest("SHA-256", (new TextEncoder).encode(text2));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
}

function randomCode(groups = 3) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const n = groups * 4;
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  let raw = "";
  for (let i = 0; i < n; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  const parts = [];
  for (let i = 0; i < n; i += 4) {
    parts.push(raw.slice(i, i + 4));
  }
  return "CMN-" + parts.join("-");
}

const CODE_RUNDEN = 1e5;

const CODE_SALZ = "commons:zugangscode:v2";

async function codeHashLangsam(code) {
  const k = await crypto.subtle.importKey("raw", (new TextEncoder).encode(code), {
    name: "PBKDF2"
  }, false, [ "deriveBits" ]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    hash: "SHA-256",
    salt: (new TextEncoder).encode(CODE_SALZ),
    iterations: CODE_RUNDEN
  }, k, 256);
  return "k2:" + hex(new Uint8Array(bits));
}

async function codeHashFuerSpeicher(code) {
  return await codeHashLangsam(code);
}

function codeKanonisch(eingabe) {
  let z = String(eingabe ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "");
  if ((z.length === 15 || z.length === 19) && z.startsWith("CMN")) {
    z = z.slice(3);
  }
  if (z.length !== 12 && z.length !== 16) {
    return null;
  }
  const teile = [];
  for (let i = 0; i < z.length; i += 4) {
    teile.push(z.slice(i, i + 4));
  }
  return "CMN-" + teile.join("-");
}

let zfSchluesselLaeuft = null;

function zweiFaktorSchluessel() {
  if (!zfSchluesselLaeuft) {
    zfSchluesselLaeuft = (async () => {
      const roh = (Deno.env.get("COMMONS_2FA_SCHLUESSEL") || "").trim().replace(/-/g, "+").replace(/_/g, "/");
      if (!roh) {
        return null;
      }
      let bytes;
      try {
        bytes = Uint8Array.from(atob(roh), c => c.charCodeAt(0));
      } catch (_e) {
        return null;
      }
      if (bytes.length !== 32) {
        console.error("zweifaktor: der Schlüssel hat nicht 32 Byte");
        return null;
      }
      const stamm = await crypto.subtle.importKey("raw", bytes, "HKDF", false, [ "deriveBits" ]);
      const teil = async info => new Uint8Array(await crypto.subtle.deriveBits({
        name: "HKDF",
        hash: "SHA-256",
        salt: new Uint8Array(0),
        info: (new TextEncoder).encode(info)
      }, stamm, 256));
      const aes = await crypto.subtle.importKey("raw", await teil("commons-2fa-geheim-v1"), {
        name: "AES-GCM"
      }, false, [ "encrypt", "decrypt" ]);
      const mac = await crypto.subtle.importKey("raw", await teil("commons-2fa-mac-v1"), {
        name: "HMAC",
        hash: "SHA-256"
      }, false, [ "sign" ]);
      return {
        aes: aes,
        mac: mac
      };
    })().catch(() => null);
    const laeuft = zfSchluesselLaeuft;
    laeuft.then(k => {
      if (!k && zfSchluesselLaeuft === laeuft) {
        zfSchluesselLaeuft = null;
      }
    });
  }
  return zfSchluesselLaeuft;
}

async function zfMac(text2) {
  const s = await zweiFaktorSchluessel();
  if (!s) {
    return null;
  }
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", s.mac, (new TextEncoder).encode(text2))));
}

async function zfVerschluesseln(kontoId, geheim) {
  const s = await zweiFaktorSchluessel();
  if (!s) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({
    name: "AES-GCM",
    iv: iv,
    additionalData: (new TextEncoder).encode(kontoId)
  }, s.aes, geheim));
  return "v1." + bytesToB64url(iv) + "." + bytesToB64url(ct);
}

async function zfEntschluesseln(kontoId, enc) {
  const s = await zweiFaktorSchluessel();
  if (!s || !enc) {
    return null;
  }
  const t = String(enc).split(".");
  if (t.length !== 3 || t[0] !== "v1") {
    return null;
  }
  try {
    return new Uint8Array(await crypto.subtle.decrypt({
      name: "AES-GCM",
      iv: b64urlToBytes(t[1]),
      additionalData: (new TextEncoder).encode(kontoId)
    }, s.aes, b64urlToBytes(t[2])));
  } catch (_e) {
    return null;
  }
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32(bytes) {
  let bits = 0;
  let wert = 0;
  let aus = "";
  for (const b of bytes) {
    wert = (wert << 8 | b) & 4095;
    bits += 8;
    while (bits >= 5) {
      aus += B32[wert >>> bits - 5 & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    aus += B32[wert << 5 - bits & 31];
  }
  return aus;
}

async function totpWert(geheim, schritt) {
  const k = await crypto.subtle.importKey("raw", geheim, {
    name: "HMAC",
    hash: "SHA-1"
  }, false, [ "sign" ]);
  const nachricht = new Uint8Array(8);
  let x = schritt;
  for (let i = 7; i >= 0; i--) {
    nachricht[i] = x % 256;
    x = Math.floor(x / 256);
  }
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, nachricht));
  const o = h[h.length - 1] & 15;
  const n = (h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3];
  return String(n % 1e6).padStart(6, "0");
}

async function totpTreffer(geheim, eingabe) {
  const code = String(eingabe ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) {
    return null;
  }
  const jetzt = Math.floor(Date.now() / 3e4);
  let treffer = null;
  for (const s of [ jetzt - 1, jetzt, jetzt + 1 ]) {
    const passt = gleichSicher(await totpWert(geheim, s), code);
    if (passt) {
      treffer = s;
    }
  }
  return treffer;
}

const RESERVE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function reserveCodeNeu() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let raw = "";
  for (let i = 0; i < 10; i++) {
    raw += RESERVE_ALPHABET[bytes[i] % RESERVE_ALPHABET.length];
  }
  return raw;
}

function reserveKanonisch(eingabe) {
  const z = String(eingabe ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "");
  return z.length === 10 ? z : null;
}

function pub(p) {
  return {
    id: p.id,
    name: p.name,
    handle: p.handle,
    address: p.handle + "@" + MAIL_DOMAIN,
    is_admin: !!p.is_admin,
    verified: !!p.verified || !!p.is_admin,
    confirmed: !!p.confirmed || !!p.is_admin,
    wallet_frei: !!p.wallet_frei || !!p.is_admin,
    entwickler: !!p.entwickler || !!p.is_admin,
    key_limit: p.is_admin ? 100 : p.key_limit || 0,
    bild_stand: p.bild_stand || null
  };
}

function pubFremd(p) {
  return {
    id: p.id,
    name: p.name,
    handle: p.handle,
    address: p.handle + "@" + MAIL_DOMAIN,
    bild_stand: p.bild_stand || null
  };
}

const PROFILE_COLS = "id, name, handle, is_admin, verified, confirmed, bild_stand, wallet_frei, entwickler, key_limit";

const rateBuckets = new Map;

const BREMSE_LAENGSTES_FENSTER_MS = 36e5;

function limited(key, max, windowMs) {
  const nowMs = Date.now();
  const e = rateBuckets.get(key);
  if (!e || nowMs - e.t > windowMs) {
    rateBuckets.set(key, {
      n: 1,
      t: nowMs
    });
    if (rateBuckets.size > 5e3) {
      for (const [k, v] of rateBuckets) {
        if (nowMs - v.t > BREMSE_LAENGSTES_FENSTER_MS) {
          rateBuckets.delete(k);
        }
      }
      let zuviel = rateBuckets.size - 4e3;
      for (const k of rateBuckets.keys()) {
        if (zuviel-- <= 0) {
          break;
        }
        rateBuckets.delete(k);
      }
    }
    return false;
  }
  e.n++;
  return e.n > max;
}

async function gebremst(schluessel, max, sekunden, streng = false) {
  try {
    const {data: data, error: error} = await db.rpc("commons_bremse_zaehle", {
      p_schluessel: schluessel,
      p_sekunden: sekunden
    });
    if (error) {
      return streng;
    }
    const n = Number(data);
    if (!Number.isFinite(n)) {
      return streng;
    }
    return n > max;
  } catch (_e) {
    return streng;
  }
}

function ipSauber(roh) {
  return String(roh || "").trim().slice(0, 64).replace(/[^0-9a-fA-F:.]/g, "").slice(0, 45).toLowerCase();
}

async function pushAbosAufraeumen(userId) {
  try {
    const {data: t} = await db.from("commons_device_tokens").select("token_hash").eq("user_id", userId);
    const gueltig = (t || []).map(r => String(r.token_hash)).filter(h => /^[0-9a-f]{16,128}$/.test(h));
    let q = db.from("commons_push_subs").delete().eq("user_id", userId);
    if (gueltig.length) {
      q = q.or("token_hash.is.null,token_hash.not.in.(" + gueltig.join(",") + ")");
    }
    await q;
  } catch (_e) {}
}

function ipOf(req) {
  const cf = ipSauber(req.headers.get("cf-connecting-ip"));
  if (cf) {
    return cf;
  }
  const xri = ipSauber(req.headers.get("x-real-ip"));
  if (xri) {
    return xri;
  }
  const xff = ipSauber((req.headers.get("x-forwarded-for") || "").split(",")[0]);
  return xff || "unbekannt";
}

function ipSicht(req) {
  return {
    cf: ipSauber(req.headers.get("cf-connecting-ip")),
    xri: ipSauber(req.headers.get("x-real-ip")),
    xff: String(req.headers.get("x-forwarded-for") || "").slice(0, 400).replace(/[^0-9a-fA-F:., ]/g, "").slice(0, 300)
  };
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function normalizeHandle(input) {
  let h = String(input || "").trim().toLowerCase();
  if (h.includes("@")) {
    const parts = h.split("@");
    if (parts[1] !== MAIL_DOMAIN) {
      return null;
    }
    h = parts[0];
  }
  return /^[a-z0-9][a-z0-9._-]{2,19}$/.test(h) ? h : null;
}

const TOKEN_TAGE = 14;

const SITZUNG_TAGE = 30;

const FAKTOR_FRISCH_MS = 10 * 6e4;

function spalteFehlt(e) {
  return !!e && [ "42703", "PGRST204" ].indexOf(String(e.code)) >= 0;
}

function tabelleFehlt(e) {
  return !!e && [ "42P01", "PGRST205" ].indexOf(String(e.code)) >= 0;
}

function uaVon(req) {
  return (req.headers.get("user-agent") || "").slice(0, 160);
}

function ipKurz(ip) {
  const s = String(ip || "").trim().replace(/%.*$/, "");
  const v4 = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) {
    return v4[1] + "." + v4[2] + "." + v4[3] + ".0/24";
  }
  if (s.indexOf(":") >= 0) {
    const gemappt = s.match(/:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
    if (gemappt) {
      return ipKurz(gemappt[1]);
    }
    const kopf = s.split("::")[0];
    const teile = kopf ? kopf.split(":") : [];
    const g = [ 0, 1, 2 ].map(i => (teile[i] || "0").toLowerCase().replace(/^0+(?=.)/, ""));
    if (!g.every(x => /^[0-9a-f]{1,4}$/.test(x))) {
      return "unbekannt";
    }
    return g.join(":") + "::/48";
  }
  return "unbekannt";
}

function geraetGrob(ua) {
  const u = ua || "";
  const system = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Macintosh|Mac OS X/.test(u) ? "Mac" : /Linux|CrOS/.test(u) ? "Linux" : "";
  const browser = /Edg\//.test(u) ? "Edge" : /OPR\/|Opera/.test(u) ? "Opera" : /Firefox\/|FxiOS/.test(u) ? "Firefox" : /Chrome\/|CriOS/.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "";
  if (browser && system) {
    return browser + " auf " + system;
  }
  return browser || system || "Unbekanntes Gerät";
}

function geraetSystem(ua) {
  const u = ua || "";
  return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /COMMONS-iOS\//.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Macintosh|Mac OS X/.test(u) ? "Mac" : /Linux|CrOS/.test(u) ? "Linux" : "";
}

async function faktorWege(userId) {
  const [zf, fg, pk, wa, rs] = await Promise.all([ db.from("commons_zweitfaktor").select("aktiv, bestaetigt_am").eq("commons_user", userId).maybeSingle(), db.from("commons_freigabe_geraet").select("x").eq("commons_user", userId).maybeSingle(), db.from("commons_passkey").select("credential_id").eq("commons_user", userId).order("erstellt_am", {
    ascending: true
  }).limit(PASSKEY_MAX + 5), db.from("commons_zweitfaktor_wahl").select("reserve").eq("commons_user", userId).maybeSingle(), db.from("commons_zweitfaktor_reserve").select("code_hash", {
    count: "exact",
    head: true
  }).eq("commons_user", userId).is("benutzt_am", null) ]);
  if (zf.error && !tabelleFehlt(zf.error)) {
    return null;
  }
  if (fg.error && !tabelleFehlt(fg.error)) {
    return null;
  }
  if (pk.error && !tabelleFehlt(pk.error)) {
    return null;
  }
  if (wa.error && !tabelleFehlt(wa.error)) {
    return null;
  }
  if (rs.error && !tabelleFehlt(rs.error)) {
    return null;
  }
  const z = zf.error ? null : zf.data;
  const f = fg.error ? null : fg.data;
  const code = !!(z && z.aktiv);
  const x = f && typeof f.x === "string" ? f.x : "";
  const passkeyIds = pk.error ? [] : (pk.data || []).map(p => String(p.credential_id || "")).filter(s => !!s);
  const gewaehlt = !wa.error && !!(wa.data && wa.data.reserve === true);
  const unbenutzt = rs.error ? 0 : rs.count || 0;
  const passkey = passkeyIds.length > 0;
  return {
    code: code,
    freigabe: !!x,
    passkey: passkey,
    reserve: (gewaehlt || unbenutzt > 0) && (code || !!x || passkey),
    fx: x ? x.slice(0, 16) : null,
    codeSeit: code && z && z.bestaetigt_am ? String(z.bestaetigt_am) : null,
    passkeyIds: passkeyIds,
    ohne036: !!fg.error,
    ohne037: !!(pk.error || wa.error)
  };
}

function wegeAktiv(w) {
  return w ? w.code || w.freigabe || w.passkey : null;
}

function wegeAus(w) {
  return w ? {
    code: w.code,
    freigabe: w.freigabe,
    passkey: w.passkey,
    reserve: w.reserve
  } : null;
}

const WEGE_AUS = {
  code: false,
  freigabe: false,
  passkey: false,
  reserve: false
};

function wegeMenge(w) {
  const m = [];
  if (w.freigabe) {
    m.push("freigabe");
  }
  if (w.code) {
    m.push("code");
  }
  if (w.passkey) {
    m.push("passkey");
  }
  if (w.reserve) {
    m.push("reserve");
  }
  return m;
}

const WEG_TEXT = {
  freigabe: "die Freigabe",
  code: "den Code",
  passkey: "den Passkey",
  reserve: "die Reservecodes"
};

function regelDazu(w, neu) {
  const vorher = wegeMenge(w);
  const nachher = vorher.slice();
  for (const n of neu) {
    if (nachher.indexOf(n) < 0) {
      nachher.push(n);
    }
  }
  if (nachher.length > 2 && nachher.length > vorher.length) {
    return "Höchstens zwei Wege gleichzeitig. Entferne zuerst einen, dann kommt dieser dazu.";
  }
  if (nachher.indexOf("freigabe") < 0 && nachher.indexOf("passkey") < 0) {
    return neu.indexOf("code") >= 0 ? "Richte zuerst die Freigabe oder einen Passkey ein. Der Code kommt danach dazu." : "Wähle Freigabe oder Passkey dazu. Reservecodes allein gehen nicht.";
  }
  return null;
}

function regelWeg(w, weg) {
  const nachher = wegeMenge(w).filter(x => x !== weg);
  if (!nachher.length || nachher.indexOf("freigabe") >= 0 || nachher.indexOf("passkey") >= 0) {
    return null;
  }
  const grund = weg === "freigabe" ? "Die Freigabe ist die Grundlage deines Hauptgeräts." : weg === "passkey" ? "Dein Passkey ist die Grundlage deiner Zwei-Faktor-Anmeldung." : "Ohne Freigabe oder Passkey geht das nicht.";
  return grund + " Entferne zuerst " + nachher.map(x => WEG_TEXT[x]).join(" und ") + " oder schalte Zwei-Faktor ganz aus.";
}

const PFLICHT_TEXT = "Für dein Konto ist die Zwei-Faktor-Anmeldung Pflicht (Admin oder Wallet). Du kannst Wege tauschen, aber nicht ganz ausschalten.";

const ZWEIFAKTOR_PFLICHT = false;

const ZWEIFAKTOR_ERZWUNGEN_AUS = true;

function pflichtKonto(p) {
  return ZWEIFAKTOR_PFLICHT && !!(p.is_admin || p.wallet_frei);
}

const R1_RENNEN_TEXT = "Gerade kam gleichzeitig ein anderer Weg dazu. Höchstens zwei: schau im Profil nach und versuche es dann noch einmal.";

const R2_RENNEN_TEXT = "Gerade wurde gleichzeitig ein anderer Weg entfernt. Freigabe oder Passkey muss bleiben: schau im Profil nach und versuche es dann noch einmal.";

async function r1Ueberzogen(userId, neu, erster = false) {
  const n = await faktorWege(userId);
  if (!n) {
    return false;
  }
  const m = wegeMenge(n);
  if (erster && m.some(x => x !== "reserve" && neu.indexOf(x) < 0)) {
    return true;
  }
  for (const x of neu) {
    if (m.indexOf(x) < 0) {
      m.push(x);
    }
  }
  return m.length > 2;
}

async function geraetWegFehlt(userId) {
  const n = await faktorWege(userId);
  if (!n) {
    return null;
  }
  return !n.freigabe && !n.passkey;
}

async function entfernenZuruecknehmen(me, tabelle, zeile) {
  const {error: error} = await db.from(tabelle).insert(zeile);
  if (!error || String(error.code) === "23505") {
    return fail(R2_RENNEN_TEXT, 409);
  }
  console.error("zweifaktor: Zuruecklegen nach einem Rennen ging nicht", tabelle, String(error.code || ""));
  if (!pflichtKonto(me)) {
    await zweiFaktorAllesWeg(me.id);
  }
  return fail("Das ging gerade nicht. Bitte schau im Profil nach und versuche es noch einmal.", 503);
}

async function zweiFaktorAktiv(userId) {
  return wegeAktiv(await faktorWege(userId));
}

const OHNE_036_TEXT = "Zwei-Faktor über das Hauptgerät ist auf dem Server noch nicht bereit. Bitte später noch einmal.";

function ohne036Text() {
  console.error("zweifaktor: Wanderung 036_freigabe_hauptgeraet fehlt");
  return OHNE_036_TEXT;
}

const OHNE_037_TEXT = "Passkeys sind auf dem Server noch nicht bereit. Bitte später noch einmal.";

function ohne037Text() {
  console.error("zweifaktor: Wanderung 037_passkey_und_wahl fehlt");
  return OHNE_037_TEXT;
}

const SCHLUESSEL_TEIL = /^[A-Za-z0-9_-]{43}$/;

async function schluesselAusXY(x, y) {
  if (typeof x !== "string" || typeof y !== "string" || !SCHLUESSEL_TEIL.test(x) || !SCHLUESSEL_TEIL.test(y)) {
    return null;
  }
  try {
    return await crypto.subtle.importKey("jwk", {
      kty: "EC",
      crv: "P-256",
      x: x,
      y: y
    }, {
      name: "ECDSA",
      namedCurve: "P-256"
    }, false, [ "verify" ]);
  } catch (_e) {
    return null;
  }
}

async function freigabeSchluessel(userId) {
  const {data: data, error: error} = await db.from("commons_freigabe_geraet").select("x, y").eq("commons_user", userId).maybeSingle();
  if (error) {
    return tabelleFehlt(error) ? null : "fehler";
  }
  if (!data) {
    return null;
  }
  return await schluesselAusXY(data.x, data.y);
}

const SIGNATUR_FORM = /^[A-Za-z0-9_-]{86}$/;

async function signaturPasst(userId, text2, signatur) {
  if (typeof signatur !== "string") {
    return false;
  }
  const s = signatur.replace(/={1,2}$/, "");
  if (!SIGNATUR_FORM.test(s)) {
    return false;
  }
  const schluessel = await freigabeSchluessel(userId);
  if (schluessel === "fehler") {
    return null;
  }
  if (!schluessel) {
    return false;
  }
  let roh;
  try {
    roh = b64urlToBytes(s);
  } catch (_e) {
    return false;
  }
  if (roh.length !== 64) {
    return false;
  }
  try {
    return await crypto.subtle.verify({
      name: "ECDSA",
      hash: "SHA-256"
    }, schluessel, roh, (new TextEncoder).encode(text2));
  } catch (_e) {
    return false;
  }
}

const PASSKEY_MAX = 5;

const PASSKEY_FRAGE_MS = 12e4;

const PASSKEY_ID_MAX = 768;

const PASSKEY_ORTE_LIVE = [ {
  herkunft: "https://example.com",
  rpId: "harryclaude-hub.github.io"
}, {
  herkunft: "https://example.com",
  rpId: "commons.husdha778.workers.dev"
} ];

const PASSKEY_HERKUNFT_TEST = /^http:\/\/localhost:\d{1,5}$/;

const PASSKEY_TRANSPORTE = [ "usb", "nfc", "ble", "internal", "hybrid", "smart-card" ];

function passkeyOrt(herkunft) {
  const test = (Deno.env.get("COMMONS_PASSKEY_TESTHERKUNFT") || "").trim();
  if (!test) {
    const o = PASSKEY_ORTE_LIVE.filter(x => x.herkunft === herkunft)[0] || PASSKEY_ORTE_LIVE[0];
    return {
      rpId: o.rpId,
      herkuenfte: [ o.herkunft ]
    };
  }
  return {
    rpId: "localhost",
    herkuenfte: test.split(",").map(s => s.trim()).filter(s => PASSKEY_HERKUNFT_TEST.test(s))
  };
}

async function zfMacRoh(text2) {
  const s = await zweiFaktorSchluessel();
  if (!s) {
    return null;
  }
  return new Uint8Array(await crypto.subtle.sign("HMAC", s.mac, (new TextEncoder).encode(text2)));
}

async function passkeyChallenge(zweck, bindung, zeit) {
  const roh = await zfMacRoh("passkey:" + zweck + ":" + bindung + ":" + zeit);
  return roh ? bytesToB64url(roh) : null;
}

async function passkeyFrageAnmeldung(vorgangHash, ids, herkunft) {
  const zeit = Date.now();
  const challenge = await passkeyChallenge("anmeldung", vorgangHash, zeit);
  if (!challenge) {
    return null;
  }
  return {
    challenge: challenge,
    zeit: zeit,
    rp_id: passkeyOrt(herkunft).rpId,
    erlauben: ids
  };
}

function uuidBytes(id) {
  const h = String(id).replace(/-/g, "");
  const b = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    b[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return b;
}

function zeitLesen(v) {
  const z = typeof v === "number" ? v : typeof v === "string" && /^\d{1,16}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(z) && z > 0 ? z : null;
}

function b64urlFeld(v, maxBytes) {
  if (typeof v !== "string") {
    return null;
  }
  const s = v.replace(/={1,2}$/, "");
  if (!s || s.length > Math.ceil(maxBytes * 4 / 3) || s.length % 4 === 1 || !/^[A-Za-z0-9_-]+$/.test(s)) {
    return null;
  }
  try {
    const b = b64urlToBytes(s);
    return b.length <= maxBytes ? b : null;
  } catch (_e) {
    return null;
  }
}

function bytesGleich(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    d |= a[i] ^ b[i];
  }
  return d === 0;
}

class CborFehler extends Error {}

function cborLesen(d, start, tiefe = 0) {
  if (tiefe > 8) {
    throw new CborFehler("zu tief");
  }
  if (start < 0 || start >= d.length) {
    throw new CborFehler("Ende");
  }
  const art = d[start] >> 5;
  const info = d[start] & 31;
  let i = start + 1;
  let n = info;
  if (info >= 24) {
    const breite = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : 0;
    if (!breite || art === 7) {
      throw new CborFehler("Form");
    }
    if (i + breite > d.length) {
      throw new CborFehler("Ende");
    }
    n = 0;
    for (let k = 0; k < breite; k++) {
      n = n * 256 + d[i + k];
    }
    i += breite;
    if (!Number.isSafeInteger(n)) {
      throw new CborFehler("zu gross");
    }
  }
  if (art === 0) {
    return {
      wert: n,
      ende: i
    };
  }
  if (art === 1) {
    return {
      wert: -1 - n,
      ende: i
    };
  }
  if (art === 2 || art === 3) {
    if (n > d.length - i) {
      throw new CborFehler("Ende");
    }
    const teil = d.slice(i, i + n);
    return {
      wert: art === 2 ? teil : new TextDecoder("utf-8", {
        fatal: true
      }).decode(teil),
      ende: i + n
    };
  }
  if (art === 4) {
    if (n > 64) {
      throw new CborFehler("zu lang");
    }
    const liste = [];
    for (let k = 0; k < n; k++) {
      const e = cborLesen(d, i, tiefe + 1);
      liste.push(e.wert);
      i = e.ende;
    }
    return {
      wert: liste,
      ende: i
    };
  }
  if (art === 5) {
    if (n > 64) {
      throw new CborFehler("zu lang");
    }
    const m = new Map;
    for (let k = 0; k < n; k++) {
      const s = cborLesen(d, i, tiefe + 1);
      if (typeof s.wert !== "number" && typeof s.wert !== "string") {
        throw new CborFehler("Schluessel");
      }
      if (m.has(s.wert)) {
        throw new CborFehler("doppelt");
      }
      const w = cborLesen(d, s.ende, tiefe + 1);
      m.set(s.wert, w.wert);
      i = w.ende;
    }
    return {
      wert: m,
      ende: i
    };
  }
  if (art === 7) {
    if (info === 20) {
      return {
        wert: false,
        ende: i
      };
    }
    if (info === 21) {
      return {
        wert: true,
        ende: i
      };
    }
    if (info === 22) {
      return {
        wert: null,
        ende: i
      };
    }
  }
  throw new CborFehler("Art");
}

async function authDatenLesen(a, rpId, mitSchluessel) {
  if (a.length < 37) {
    return "form";
  }
  const soll = new Uint8Array(await crypto.subtle.digest("SHA-256", (new TextEncoder).encode(rpId)));
  if (!bytesGleich(a.subarray(0, 32), soll)) {
    return "rp";
  }
  const flags = a[32];
  if ((flags & 1) === 0 || (flags & 4) === 0) {
    return "uv";
  }
  const zaehler = a[33] * 16777216 + a[34] * 65536 + a[35] * 256 + a[36];
  if (!mitSchluessel) {
    return {
      flags: flags,
      zaehler: zaehler,
      credId: null,
      cose: null
    };
  }
  if ((flags & 64) === 0 || a.length < 55) {
    return "form";
  }
  const laenge = a[53] * 256 + a[54];
  if (laenge < 16 || laenge > PASSKEY_ID_MAX || 55 + laenge > a.length) {
    return "form";
  }
  const credId = a.slice(55, 55 + laenge);
  try {
    const k = cborLesen(a, 55 + laenge);
    if (!(k.wert instanceof Map)) {
      return "form";
    }
    let ende = k.ende;
    if (flags & 128) {
      const ext = cborLesen(a, ende);
      if (!(ext.wert instanceof Map)) {
        return "form";
      }
      ende = ext.ende;
    }
    if (ende !== a.length) {
      return "form";
    }
    return {
      flags: flags,
      zaehler: zaehler,
      credId: credId,
      cose: k.wert
    };
  } catch (_e) {
    return "form";
  }
}

async function passkeySchluessel(alg, jwk) {
  if (!jwk || typeof jwk !== "object") {
    return null;
  }
  const j = jwk;
  try {
    if (alg === -7 && j.kty === "EC" && j.crv === "P-256" && typeof j.x === "string" && typeof j.y === "string") {
      return await crypto.subtle.importKey("jwk", {
        kty: "EC",
        crv: "P-256",
        x: j.x,
        y: j.y
      }, {
        name: "ECDSA",
        namedCurve: "P-256"
      }, false, [ "verify" ]);
    }
    if (alg === -257 && j.kty === "RSA" && typeof j.n === "string" && typeof j.e === "string") {
      return await crypto.subtle.importKey("jwk", {
        kty: "RSA",
        n: j.n,
        e: j.e
      }, {
        name: "RSASSA-PKCS1-v1_5",
        hash: "SHA-256"
      }, false, [ "verify" ]);
    }
  } catch (_e) {
    return null;
  }
  return null;
}

function ohneNullen(b) {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) {
    i++;
  }
  return b.slice(i);
}

async function coseLesen(cose) {
  const kty = cose.get(1);
  const alg = cose.get(3);
  if (kty === 2 && alg === -7) {
    const x = cose.get(-2);
    const y = cose.get(-3);
    if (cose.get(-1) !== 1 || !(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) {
      return null;
    }
    const jwk = {
      kty: "EC",
      crv: "P-256",
      x: bytesToB64url(x),
      y: bytesToB64url(y)
    };
    return await passkeySchluessel(-7, jwk) ? {
      alg: -7,
      jwk: jwk
    } : null;
  }
  if (kty === 3 && alg === -257) {
    const nRoh = cose.get(-1);
    const eRoh = cose.get(-2);
    if (!(nRoh instanceof Uint8Array) || !(eRoh instanceof Uint8Array)) {
      return null;
    }
    const n = ohneNullen(nRoh);
    const e = ohneNullen(eRoh);
    if (n.length < 256 || n.length > 512 || e.length < 1 || e.length > 8) {
      return null;
    }
    const jwk = {
      kty: "RSA",
      n: bytesToB64url(n),
      e: bytesToB64url(e)
    };
    return await passkeySchluessel(-257, jwk) ? {
      alg: -257,
      jwk: jwk
    } : null;
  }
  return null;
}

function derZuP1363(der) {
  if (der.length < 8 || der.length > 72 || der[0] !== 48 || der[1] !== der.length - 2) {
    return null;
  }
  const raus = new Uint8Array(64);
  let i = 2;
  for (let teil = 0; teil < 2; teil++) {
    if (i + 2 > der.length || der[i] !== 2) {
      return null;
    }
    const l = der[i + 1];
    i += 2;
    if (l < 1 || l > 33 || i + l > der.length) {
      return null;
    }
    let z = der.subarray(i, i + l);
    i += l;
    while (z.length > 1 && z[0] === 0) {
      z = z.subarray(1);
    }
    if (z.length > 32) {
      return null;
    }
    raus.set(z, teil * 32 + 32 - z.length);
  }
  return i === der.length ? raus : null;
}

async function passkeySignaturPasst(alg, schluessel, authData, clientData, sig) {
  const cdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", clientData));
  const daten = new Uint8Array(authData.length + 32);
  daten.set(authData);
  daten.set(cdHash, authData.length);
  try {
    if (alg === -7) {
      const p = derZuP1363(sig);
      return !!p && await crypto.subtle.verify({
        name: "ECDSA",
        hash: "SHA-256"
      }, schluessel, p, daten);
    }
    if (alg === -257) {
      return await crypto.subtle.verify({
        name: "RSASSA-PKCS1-v1_5"
      }, schluessel, sig, daten);
    }
  } catch (_e) {
    return false;
  }
  return false;
}

function clientDatenPruefen(roh, typ, challenge, herkuenfte) {
  let c;
  try {
    const j = JSON.parse(new TextDecoder("utf-8", {
      fatal: true
    }).decode(roh));
    if (!j || typeof j !== "object" || Array.isArray(j)) {
      return "falsch";
    }
    c = j;
  } catch (_e) {
    return "falsch";
  }
  if (c.type !== typ || typeof c.challenge !== "string" || !gleichSicher(c.challenge, challenge)) {
    return "falsch";
  }
  if (typeof c.origin !== "string" || herkuenfte.indexOf(c.origin) < 0) {
    return "herkunft";
  }
  if (c.crossOrigin === true) {
    return "falsch";
  }
  return "ok";
}

function herkunftAus(roh) {
  try {
    const j = JSON.parse(new TextDecoder("utf-8", {
      fatal: true
    }).decode(roh));
    return j && typeof j.origin === "string" ? j.origin : "";
  } catch (_e) {
    return "";
  }
}

async function passkeyAnlegenPruefen(body, sid) {
  const nochmal = {
    fehler: "Der Passkey ließ sich nicht prüfen. Bitte noch einmal.",
    status: 400
  };
  const zeit = zeitLesen(body.zeit);
  if (zeit === null) {
    return nochmal;
  }
  const alter = Date.now() - zeit;
  if (!(alter >= 0 && alter < PASSKEY_FRAGE_MS)) {
    return {
      fehler: "Die Passkey-Anfrage ist abgelaufen. Bitte noch einmal.",
      status: 400
    };
  }
  const cd = b64urlFeld(body.clientDataJSON, 4096);
  const ao = b64urlFeld(body.attestationObject, 32768);
  if (!cd || !ao) {
    return nochmal;
  }
  const soll = await passkeyChallenge("anlegen", sid, zeit);
  if (!soll) {
    return {
      fehler: "Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.",
      status: 503
    };
  }
  const ort = passkeyOrt(herkunftAus(cd));
  const c = clientDatenPruefen(cd, "webauthn.create", soll, ort.herkuenfte);
  if (c === "herkunft") {
    return {
      fehler: "Diesen Passkey kann nur COMMONS selbst eintragen.",
      status: 400
    };
  }
  if (c !== "ok") {
    return nochmal;
  }
  let authData;
  try {
    const a = cborLesen(ao, 0);
    if (!(a.wert instanceof Map) || a.ende !== ao.length) {
      return nochmal;
    }
    const fmt = a.wert.get("fmt");
    const st = a.wert.get("attStmt");
    const adRoh = a.wert.get("authData");
    if (typeof fmt !== "string" || !(st instanceof Map) || !(adRoh instanceof Uint8Array)) {
      return nochmal;
    }
    authData = adRoh;
  } catch (_e) {
    return nochmal;
  }
  const ad = await authDatenLesen(authData, ort.rpId, true);
  if (ad === "uv") {
    return {
      fehler: "Der Passkey braucht deine Bestätigung mit Face ID, Fingerabdruck oder Geräte-PIN.",
      status: 400
    };
  }
  if (ad === "rp" || ad === "form" || !ad.credId || !ad.cose) {
    return nochmal;
  }
  const k = await coseLesen(ad.cose);
  if (!k) {
    return {
      fehler: "Diese Art Passkey kennt COMMONS nicht. Bitte nimm Face ID, Fingerabdruck oder die Geräte-PIN.",
      status: 400
    };
  }
  return {
    credId: bytesToB64url(ad.credId),
    alg: k.alg,
    jwk: k.jwk,
    zaehler: ad.zaehler
  };
}

async function passkeyPruefen(kontoId, p, zeitRoh, zweck, bindung) {
  if (!p || typeof p !== "object" || Array.isArray(p) || !bindung) {
    return "falsch";
  }
  const q = p;
  const zeit = zeitLesen(zeitRoh !== void 0 && zeitRoh !== null ? zeitRoh : q.zeit);
  if (zeit === null) {
    return "falsch";
  }
  const alter = Date.now() - zeit;
  if (alter < 0) {
    return "falsch";
  }
  if (alter >= PASSKEY_FRAGE_MS) {
    return "alt";
  }
  const idRoh = b64urlFeld(q.id, PASSKEY_ID_MAX);
  const cd = b64urlFeld(q.clientDataJSON, 4096);
  const ad = b64urlFeld(q.authenticatorData, 2048);
  const sig = b64urlFeld(q.signature, 1024);
  if (!idRoh || !cd || !ad || !sig) {
    return "falsch";
  }
  const soll = await passkeyChallenge(zweck, bindung, zeit);
  if (!soll) {
    return "fehler";
  }
  const ort = passkeyOrt(herkunftAus(cd));
  if (clientDatenPruefen(cd, "webauthn.get", soll, ort.herkuenfte) !== "ok") {
    return "falsch";
  }
  const a = await authDatenLesen(ad, ort.rpId, false);
  if (typeof a === "string") {
    return "falsch";
  }
  const credId = bytesToB64url(idRoh);
  const {data: z, error: error} = await db.from("commons_passkey").select("alg, schluessel, sign_count, letzte_zeit").eq("credential_id", credId).eq("commons_user", kontoId).maybeSingle();
  if (error) {
    return tabelleFehlt(error) ? "falsch" : "fehler";
  }
  if (!z) {
    return "falsch";
  }
  const alg = Number(z.alg);
  const schluessel = await passkeySchluessel(alg, z.schluessel);
  if (!schluessel) {
    return "falsch";
  }
  if (!await passkeySignaturPasst(alg, schluessel, ad, cd, sig)) {
    return "falsch";
  }
  const vorher = Number(z.sign_count) || 0;
  if (!(a.zaehler === 0 && vorher === 0) && !(a.zaehler > vorher)) {
    return "falsch";
  }
  if (zweck === "bestaetigung" && (Number(z.letzte_zeit) || 0) > zeit) {
    return "alt";
  }
  const jetztIso = (new Date).toISOString();
  let u = db.from("commons_passkey").update(zweck === "bestaetigung" ? {
    sign_count: a.zaehler,
    letzte_zeit: zeit,
    zuletzt_am: jetztIso
  } : {
    sign_count: a.zaehler,
    zuletzt_am: jetztIso
  }).eq("credential_id", credId).eq("commons_user", kontoId);
  u = a.zaehler === 0 ? u.eq("sign_count", 0) : u.lt("sign_count", a.zaehler);
  if (zweck === "bestaetigung") {
    u = u.lt("letzte_zeit", zeit);
  }
  const {data: gesetzt, error: eu} = await u.select("credential_id");
  if (eu) {
    return "fehler";
  }
  return gesetzt && gesetzt.length ? "ok" : "falsch";
}

async function authUser(req) {
  const token = req.headers.get("x-commons-token") || "";
  if (!token || token.length < 20) {
    return "ungueltig";
  }
  const hash = await sha256(token);
  let zeile = null;
  let r = await db.from("commons_device_tokens").select("id, user_id, last_seen, stufe, faktor_am, laeuft_ab_am, haupt, ua, ip_kurz").eq("token_hash", hash).maybeSingle();
  if (r.error && spalteFehlt(r.error)) {
    r = await db.from("commons_device_tokens").select("id, user_id, last_seen, stufe, faktor_am, laeuft_ab_am").eq("token_hash", hash).maybeSingle();
  }
  if (r.error) {
    if (!spalteFehlt(r.error)) {
      return "fehler";
    }
    const alt = await db.from("commons_device_tokens").select("user_id, last_seen").eq("token_hash", hash).maybeSingle();
    if (alt.error) {
      return "fehler";
    }
    zeile = alt.data;
  } else {
    zeile = r.data;
  }
  if (!zeile) {
    return "ungueltig";
  }
  const jetzt = Date.now();
  const leerlauf = jetzt - new Date(String(zeile.last_seen)).getTime();
  const ende = zeile.laeuft_ab_am ? new Date(String(zeile.laeuft_ab_am)).getTime() : Infinity;
  const haupt = zeile.haupt === true;
  if (!haupt && (!(leerlauf <= TOKEN_TAGE * 864e5) || !(jetzt < ende))) {
    background(db.from("commons_device_tokens").delete().eq("token_hash", hash).then(() => pushAbosAufraeumen(String(zeile.user_id)), () => {}));
    return "ungueltig";
  }
  const userId = String(zeile.user_id);
  const [pr, wege] = await Promise.all([ db.from("commons_profiles").select(PROFILE_COLS).eq("id", userId).maybeSingle(), faktorWege(userId) ]);
  if (pr.error) {
    return "fehler";
  }
  if (!pr.data) {
    return "ungueltig";
  }
  const nachtrag = "ua" in zeile && zeile.ua === null && zeile.ip_kurz === null ? {
    ua: uaVon(req),
    ip_kurz: ipKurz(ipOf(req)),
    name: geraetGrob(uaVon(req))
  } : {};
  background(db.from("commons_device_tokens").update({
    last_seen: new Date(jetzt).toISOString(),
    ...nachtrag
  }).eq("token_hash", hash).then(() => {}, () => {}));
  const faktorAm = zeile.faktor_am ? new Date(String(zeile.faktor_am)).getTime() : 0;
  return {
    me: pr.data,
    sitzung: {
      id: zeile.id ? String(zeile.id) : null,
      hash: hash,
      stufe: Number(zeile.stufe) || 1,
      faktorAm: Number.isFinite(faktorAm) ? faktorAm : 0,
      zfAktiv: wegeAktiv(wege),
      haupt: haupt,
      wege: wege
    }
  };
}

async function abgelaufeneWeg(userId) {
  const grenze = new Date(Date.now() - TOKEN_TAGE * 864e5).toISOString();
  const jetztIso = (new Date).toISOString();
  const leerlauf = async mitHaupt => {
    let q = db.from("commons_device_tokens").delete().eq("user_id", userId).lt("last_seen", grenze);
    if (mitHaupt) {
      q = q.eq("haupt", false);
    }
    return await q;
  };
  let a = await leerlauf(true);
  if (a.error && spalteFehlt(a.error)) {
    a = await leerlauf(false);
  }
  const ende = async mitHaupt => {
    let q = db.from("commons_device_tokens").delete().eq("user_id", userId).lt("laeuft_ab_am", jetztIso);
    if (mitHaupt) {
      q = q.eq("haupt", false);
    }
    return await q;
  };
  let b = await ende(true);
  if (b.error && spalteFehlt(b.error)) {
    b = await ende(false);
  }
  await pushAbosAufraeumen(userId);
}

function geraetKennung(v) {
  return typeof v === "string" && /^[a-f0-9]{32}$/.test(v) ? v : null;
}

async function sitzungAnlegen(req, userId, stufe, geraet, opt) {
  const token = randomToken();
  const tokenHash = await sha256(token);
  const ua = uaVon(req);
  const jetzt = Date.now();
  const kennung = geraetKennung(geraet);
  const frisch = !opt || opt.frisch !== false;
  let mitHaupt = !!(opt && opt.haupt);
  if (kennung) {
    const alt = await db.from("commons_device_tokens").delete().eq("user_id", userId).eq("geraet", kennung).select("token_hash");
    if (!alt.error && (alt.data || []).length) {
      background(pushAbosAufraeumen(userId));
    }
  }
  background(abgelaufeneWeg(userId));
  if (mitHaupt) {
    const aus = await db.from("commons_device_tokens").update({
      haupt: false,
      haupt_seit: null,
      laeuft_ab_am: new Date(jetzt + SITZUNG_TAGE * 864e5).toISOString()
    }).eq("user_id", userId).eq("haupt", true);
    if (aus.error) {
      mitHaupt = false;
    }
  }
  const zeile = {
    token_hash: tokenHash,
    user_id: userId,
    stufe: stufe,
    faktor_am: stufe === 2 && frisch ? new Date(jetzt).toISOString() : null,
    laeuft_ab_am: new Date(jetzt + SITZUNG_TAGE * 864e5).toISOString(),
    name: geraetGrob(ua),
    ua: ua,
    ip_kurz: ipKurz(ipOf(req))
  };
  const mitKennung = kennung ? {
    ...zeile,
    geraet: kennung
  } : {
    ...zeile
  };
  let {error: error} = await db.from("commons_device_tokens").insert(mitHaupt ? {
    ...mitKennung,
    haupt: true,
    haupt_seit: new Date(jetzt).toISOString()
  } : mitKennung);
  if (error && mitHaupt && String(error.code) === "23505") {
    error = (await db.from("commons_device_tokens").insert(mitKennung)).error;
  }
  if (error && (kennung || mitHaupt) && spalteFehlt(error)) {
    error = (await db.from("commons_device_tokens").insert(zeile)).error;
  }
  if (error) {
    if (stufe !== 1 || !spalteFehlt(error)) {
      return null;
    }
    const alt = await db.from("commons_device_tokens").insert({
      token_hash: tokenHash,
      user_id: userId
    });
    if (alt.error) {
      return null;
    }
  }
  await gleichesGeraetAbmelden(req, userId, tokenHash, opt && opt.ersetzt);
  return token;
}

async function gleichesGeraetAbmelden(req, userId, neuerHash, ersetzt) {
  try {
    const system = geraetSystem(uaVon(req));
    const netz = ipKurz(ipOf(req));
    if (!system || !netz || netz === "unbekannt") {
      return;
    }
    let mitHaupt = true;
    let r = await db.from("commons_device_tokens").select("token_hash, ua, name, haupt, created_at").eq("user_id", userId).eq("ip_kurz", netz);
    if (r.error && spalteFehlt(r.error)) {
      mitHaupt = false;
      r = await db.from("commons_device_tokens").select("token_hash, ua, name, created_at").eq("user_id", userId).eq("ip_kurz", netz);
    }
    if (r.error) {
      return;
    }
    const zeilen = r.data || [];
    const eigene = zeilen.find(z => z.token_hash === neuerHash);
    const seit = eigene ? Date.parse(String(eigene.created_at || "")) : NaN;
    if (!Number.isFinite(seit)) {
      return;
    }
    const weg = zeilen.filter(z => z.token_hash !== neuerHash && z.haupt !== true && Date.parse(String(z.created_at || "")) < seit && geraetSystem(String(z.ua || "")) === system);
    if (!weg.length) {
      return;
    }
    const hashes = weg.map(z => String(z.token_hash));
    const loeschen = ohneHaupt => {
      let q = db.from("commons_device_tokens").delete().eq("user_id", userId).in("token_hash", hashes);
      if (ohneHaupt) {
        q = q.eq("haupt", false);
      }
      return q.select("name");
    };
    let d = await loeschen(mitHaupt);
    if (d.error && mitHaupt && spalteFehlt(d.error)) {
      d = await loeschen(false);
    }
    const {data: geloescht, error: error} = d;
    if (error) {
      return;
    }
    const namen = (geloescht || []).map(z => String(z.name || "Unbekanntes Gerät"));
    if (!namen.length) {
      return;
    }
    background(pushAbosAufraeumen(userId));
    protokoll(req, userId, "anmeldung", "gleiches_geraet", {
      abgemeldet: namen.length
    });
    if (ersetzt) {
      for (const n of namen.slice(0, 5)) {
        ersetzt.push(n.slice(0, 60));
      }
    }
  } catch (_e) {}
}

function protokoll(req, commonsUser, aktion, ergebnis, details) {
  background(db.from("commons_protokoll").insert({
    commons_user: commonsUser,
    aktion: aktion.slice(0, 60),
    ergebnis: ergebnis.slice(0, 60),
    ip_kurz: ipKurz(ipOf(req)),
    ua_kurz: uaVon(req),
    details: details || null
  }).then(() => {}, () => {}));
  if (Math.random() < .02) {
    background(db.from("commons_protokoll").delete().lt("zeit", new Date(Date.now() - 180 * 864e5).toISOString()).then(() => {}, () => {}));
  }
}

async function systemPost(userId, handle, betreff, text2, pushText) {
  try {
    const {data: sys} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
    if (sys) {
      await db.from("commons_mails").insert({
        from_user: sys.id,
        to_user: userId,
        to_addr: handle + "@" + MAIL_DOMAIN,
        subject: betreff,
        body: text2
      });
    }
    await sendPush(userId, {
      t: "mail",
      fromId: "system",
      title: betreff,
      body: pushText
    });
    await poke(userId, {
      t: "mail"
    });
  } catch (_e) {}
}

function einzeilig(s, max = 80) {
  return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2064\u3164\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

const WAS_TUN = 'Warst du das NICHT? Dann sofort: Profil öffnen, unter "Angemeldete Geräte" das fremde Gerät abmelden (oder alle anderen), danach unter "Zugangscode" einen neuen Code erzeugen und die Zwei-Faktor-Anmeldung einschalten, falls sie noch aus ist.';

function anmeldungMelden(req, konto, mitFaktor) {
  const zeit = (new Date).toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    dateStyle: "medium",
    timeStyle: "short"
  });
  const geraet = geraetGrob(uaVon(req));
  const netz = ipKurz(ipOf(req));
  background(systemPost(konto.id, konto.handle, "Neue Anmeldung bei deinem Konto", "Salam " + konto.name + ",\n\nsoeben hat sich ein Gerät bei deinem COMMONS-Konto angemeldet" + (mitFaktor ? ", mit Zugangscode und zweitem Faktor." : ", mit dem Zugangscode.") + "\n\nZeit: " + zeit + "\nGeraet: " + geraet + "\nNetz (grob): " + netz + "\n\nWarst du das? Dann ist nichts zu tun.\n\n" + WAS_TUN + "\n\nDein COMMONS", geraet + ", " + zeit + ". Warst du das nicht? Im Profil abmelden."));
}

function bremseErstatten(schluessel, sekunden) {
  background(Promise.resolve(db.rpc("commons_bremse_zurueck", {
    p_schluessel: schluessel,
    p_sekunden: sekunden
  })).then(() => {}, () => {}));
}

function faktorFehlWarnen(req, kontoId) {
  const geraet = geraetGrob(uaVon(req));
  const netz = ipKurz(ipOf(req));
  background((async () => {
    if (await gebremst("zfwarn:" + kontoId, 1, 3600)) {
      return;
    }
    const konto = await profileById(kontoId);
    if (!konto) {
      return;
    }
    await systemPost(konto.id, konto.handle, "Anmeldeversuch mit deinem Zugangscode", "Salam " + konto.name + ",\n\neben hat jemand bei der Anmeldung deinen Zugangscode RICHTIG eingegeben, aber den zweiten Faktor nicht bestanden.\n\nGeraet: " + geraet + "\nNetz (grob): " + netz + '\n\nWarst du das, zum Beispiel mit einem Tippfehler? Dann ist nichts zu tun.\n\nWarst du das NICHT? Dann kennt jemand deinen Zugangscode. Dein zweiter Faktor hat ihn aufgehalten. Erzeuge im Profil unter "Zugangscode" sofort einen neuen. Solange jemand den alten Code benutzt, kann die Anmeldung auf neuen Geräten für bis zu eine Stunde gesperrt sein; deine angemeldeten Geräte funktionieren weiter.\n\nDein COMMONS', "Zugangscode richtig, zweiter Faktor falsch. Warst du das nicht? Neuen Code erzeugen.");
  })());
}

function berlinZeit(t) {
  return new Date(t).toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function adminWarnen(art, betreff0, text0, pushText0) {
  background((async () => {
    try {
      if (await gebremst("awarn:" + art, 1, 3600)) {
        return;
      }
      let betreff = betreff0, text2 = text0, pushText = pushText0;
      const grund = art.split(":")[0];
      if (grund !== art && grund.indexOf("hilfe_") !== 0 && await gebremst("awarn_ges:" + grund, 10, 3600)) {
        if (await gebremst("awarn_sammel:" + grund, 1, 3600)) {
          return;
        }
        betreff = "Viele Warnungen dieser Art: " + grund;
        text2 = "in dieser Stunde gab es mehr als 10 Konten mit dieser Warnung (" + grund + "). Weitere kommen einzeln erst in der nächsten Stunde. Sieh im Sicherheitsverlauf nach.";
        pushText = "Viele Warnungen: " + grund + ".";
      }
      const {data: data} = await db.from("commons_profiles").select("id, name, handle").eq("is_admin", true).neq("handle", "commons").limit(20);
      for (const a of data || []) {
        await systemPost(String(a.id), String(a.handle), betreff, "Salam " + String(a.name || "") + ",\n\n" + text2 + "\n\nDein COMMONS", pushText);
      }
    } catch (_e) {}
  })());
}

function falscheCodesZaehlen() {
  background((async () => {
    try {
      if (!await gebremst("fehlcode:alle", 30, 600)) {
        return;
      }
      adminWarnen("falsche_codes", "Viele falsche Zugangscodes", "in den letzten zehn Minuten gab es mehr als 30 Anmeldeversuche mit einem falschen Zugangscode, über alle Konten zusammen (zuletzt " + berlinZeit(Date.now()) + "). Das kann jemand sein, der Codes rät. Die Bremsen je Anschluss halten ihn auf. Geht es weiter, sieh im Sicherheitsverlauf nach.", "Viele falsche Zugangscodes in zehn Minuten.");
    } catch (_e) {}
  })());
}

function zweitFehlZaehlen(req, kontoId) {
  const geraet = geraetGrob(uaVon(req));
  const netz = ipKurz(ipOf(req));
  background((async () => {
    try {
      if (!await gebremst("zfehl:" + kontoId, 4, 3600)) {
        return;
      }
      const konto = await profileById(kontoId);
      if (!konto) {
        return;
      }
      adminWarnen("faktor_falsch:" + kontoId, "Zweiter Faktor mehrmals falsch: " + konto.handle, "beim Konto " + konto.handle + " wurde in dieser Stunde der zweite Faktor mindestens fünfmal falsch eingegeben (Anmeldung oder Bestätigung).\n\nZuletzt: " + geraet + ", Netz (grob) " + netz + ", " + berlinZeit(Date.now()) + ".\n\nDer Besitzer ist gewarnt. Kennt jemand seinen Zugangscode, hält ihn der zweite Faktor auf. Geht es weiter, frag nach.", "Zweiter Faktor mehrmals falsch: " + konto.handle + ".");
    } catch (_e) {}
  })());
}

const BREMSE_TEXT = {
  vorgang: "mehr als 20 Anmeldungen mit richtigem Zugangscode begonnen und nicht abgeschlossen",
  fanfrage: "mehr als 10 Freigabe-Anfragen gestellt",
  "2fa": "mehr als 10 Fehlversuche beim zweiten Faktor der Anmeldung"
};

function bremseWarnen(req, bremse, kontoId) {
  const netz = ipKurz(ipOf(req));
  background((async () => {
    try {
      const konto = await profileById(kontoId);
      if (!konto) {
        return;
      }
      adminWarnen("bremse_" + bremse + ":" + kontoId, "Bremse gezogen: " + konto.handle, "beim Konto " + konto.handle + " wurden in dieser Stunde " + BREMSE_TEXT[bremse] + ". Die Bremse ist gezogen: neue Geräte kommen bis zu eine Stunde nicht hinein, angemeldete Geräte arbeiten weiter.\n\nNetz (grob): " + netz + "\nZeit: " + berlinZeit(Date.now()) + "\n\nDer Besitzer ist gewarnt. Kennt jemand seinen Zugangscode, sollte er ihn wechseln.", "Bremse gezogen bei " + konto.handle + ".");
    } catch (_e) {}
  })());
}

async function adminNetzNeu(req, konto) {
  if (!konto.is_admin) {
    return null;
  }
  const netz = ipKurz(ipOf(req));
  if (!netz || netz === "unbekannt") {
    return null;
  }
  try {
    const {data: data, error: error} = await db.from("commons_device_tokens").select("ip_kurz").eq("user_id", konto.id).gte("last_seen", new Date(Date.now() - 30 * 864e5).toISOString()).limit(200);
    if (error) {
      return null;
    }
    if ((data || []).some(z => z.ip_kurz === netz)) {
      return null;
    }
    const p = await db.from("commons_protokoll").select("zeit").eq("commons_user", konto.id).eq("ip_kurz", netz).in("aktion", [ "anmeldung", "anmeldung_2fa" ]).eq("ergebnis", "ok").gte("zeit", new Date(Date.now() - 30 * 864e5).toISOString()).limit(1);
    if (p.error) {
      return null;
    }
    return (p.data || []).length ? null : netz;
  } catch (_e) {
    return null;
  }
}

function adminNetzWarnen(req, konto, netz) {
  if (!netz) {
    return;
  }
  adminWarnen("admin_netz:" + konto.id + ":" + netz, "Admin-Anmeldung aus einem neuen Netz: " + konto.handle, "das Admin-Konto " + konto.handle + " hat sich eben aus einem Netz angemeldet, das in seinen Sitzungen der letzten 30 Tage nicht vorkam.\n\nNetz (grob): " + netz + "\nGeraet: " + geraetGrob(uaVon(req)) + "\nZeit: " + berlinZeit(Date.now()) + "\n\nWar das der Admin selbst (unterwegs, neues WLAN)? Dann ist nichts zu tun. Sonst: im Profil die fremde Sitzung abmelden und den Zugangscode wechseln.", "Admin " + konto.handle + " aus neuem Netz angemeldet.");
}

async function faktorPruefen(kontoId, body) {
  if (!await zweiFaktorSchluessel()) {
    return "fehler";
  }
  if (body.reserve !== void 0 && body.reserve !== null && body.reserve !== "") {
    const raw = reserveKanonisch(body.reserve);
    if (!raw) {
      return "falsch";
    }
    const w = await faktorWege(kontoId);
    if (!w) {
      return "fehler";
    }
    if (!w.reserve) {
      return "falsch";
    }
    const h = await zfMac("reserve:" + kontoId + ":" + raw);
    if (!h) {
      return "fehler";
    }
    const {data: data, error: error2} = await db.from("commons_zweitfaktor_reserve").update({
      benutzt_am: (new Date).toISOString()
    }).eq("commons_user", kontoId).eq("code_hash", h).is("benutzt_am", null).select("code_hash");
    if (error2) {
      return "fehler";
    }
    return data && data.length ? "ok" : "falsch";
  }
  if (body.signatur !== void 0 && body.signatur !== null && body.signatur !== "") {
    return await unterschriftPruefen(kontoId, body);
  }
  if (body.passkey !== void 0 && body.passkey !== null) {
    return await passkeyPruefen(kontoId, body.passkey, body.zeit, body.passkeyZweck === "anmeldung" ? "anmeldung" : "bestaetigung", String(body.bindung || ""));
  }
  const {data: zf, error: error} = await db.from("commons_zweitfaktor").select("geheim_enc, aktiv").eq("commons_user", kontoId).maybeSingle();
  if (error) {
    return "fehler";
  }
  if (!zf || !zf.aktiv || !zf.geheim_enc) {
    return "falsch";
  }
  const geheim = await zfEntschluesseln(kontoId, zf.geheim_enc);
  if (!geheim) {
    return "fehler";
  }
  const schritt = await totpTreffer(geheim, body.code);
  if (schritt === null) {
    return "falsch";
  }
  const {data: gesetzt, error: e2} = await db.from("commons_zweitfaktor").update({
    letzter_schritt: schritt,
    zuletzt_am: (new Date).toISOString()
  }).eq("commons_user", kontoId).eq("aktiv", true).or("letzter_schritt.is.null,letzter_schritt.lt." + schritt).select("commons_user");
  if (e2) {
    return "fehler";
  }
  return gesetzt && gesetzt.length ? "ok" : "falsch";
}

const FAKTOR_FRAGE_MS = 9e4;

async function faktorFrage(sid, zeit) {
  return await zfMac("faktorfrage:" + sid + ":" + zeit);
}

async function unterschriftPruefen(kontoId, body) {
  if (body.zweck === "anmeldung") {
    const vorgang = String(body.vorgang || "");
    if (!/^[0-9a-f]{48}$/.test(vorgang)) {
      return "falsch";
    }
    const p2 = await signaturPasst(kontoId, "commons-anmeldung-v1|" + vorgang, body.signatur);
    return p2 === null ? "fehler" : p2 ? "ok" : "falsch";
  }
  const sid = String(body.sitzungId || "");
  if (!UUID_MUSTER.test(sid)) {
    return "falsch";
  }
  const zeit = typeof body.zeit === "number" ? body.zeit : typeof body.zeit === "string" && /^\d{1,16}$/.test(body.zeit) ? Number(body.zeit) : NaN;
  if (!Number.isSafeInteger(zeit) || zeit <= 0) {
    return "falsch";
  }
  const alter = Date.now() - zeit;
  if (!(alter >= 0 && alter < FAKTOR_FRAGE_MS)) {
    return "falsch";
  }
  const frage = typeof body.frage === "string" ? body.frage : "";
  if (!/^[0-9a-f]{64}$/.test(frage)) {
    return "falsch";
  }
  const soll = await faktorFrage(sid, zeit);
  if (!soll) {
    return "fehler";
  }
  if (!gleichSicher(frage, soll)) {
    return "falsch";
  }
  const p = await signaturPasst(kontoId, "commons-faktor-v2|" + sid + "|" + zeit + "|" + frage, body.signatur);
  if (p === null) {
    return "fehler";
  }
  if (!p) {
    return "falsch";
  }
  const {data: data, error: error} = await db.from("commons_freigabe_geraet").update({
    letzte_zeit: zeit,
    zuletzt_am: (new Date).toISOString()
  }).eq("commons_user", kontoId).lt("letzte_zeit", zeit).select("commons_user");
  if (error) {
    return "fehler";
  }
  return data && data.length ? "ok" : "falsch";
}

async function reserveNeu(kontoId) {
  const roh = [];
  for (let i = 0; i < 10; i++) {
    roh.push(reserveCodeNeu());
  }
  const zeilen = [];
  for (const r of roh) {
    const h = await zfMac("reserve:" + kontoId + ":" + r);
    if (!h) {
      return null;
    }
    zeilen.push({
      commons_user: kontoId,
      code_hash: h
    });
  }
  const weg = await db.from("commons_zweitfaktor_reserve").delete().eq("commons_user", kontoId);
  if (weg.error) {
    return null;
  }
  const {error: error} = await db.from("commons_zweitfaktor_reserve").insert(zeilen);
  if (error) {
    return null;
  }
  return roh.map(r => r.slice(0, 5) + "-" + r.slice(5));
}

async function reserveWahlSetzen(kontoId, an) {
  const {error: error} = await db.from("commons_zweitfaktor_wahl").upsert({
    commons_user: kontoId,
    reserve: an,
    geaendert_am: (new Date).toISOString()
  }, {
    onConflict: "commons_user"
  });
  return !error || tabelleFehlt(error);
}

async function ersterFaktor(req, me, sitzungHash, mitReserve, womit) {
  const jetztIso = (new Date).toISOString();
  await db.from("commons_device_tokens").update({
    stufe: 2,
    faktor_am: jetztIso
  }).eq("token_hash", sitzungHash);
  const {data: weg} = await db.from("commons_device_tokens").delete().eq("user_id", me.id).neq("token_hash", sitzungHash).select("token_hash");
  background(pushAbosAufraeumen(me.id));
  background(db.from("commons_anmeldung_offen").delete().eq("commons_user", me.id).then(() => {}, () => {}));
  let reserve = [];
  if (mitReserve) {
    await reserveWahlSetzen(me.id, true);
    reserve = await reserveNeu(me.id);
  } else {
    await db.from("commons_zweitfaktor_reserve").delete().eq("commons_user", me.id);
    await reserveWahlSetzen(me.id, false);
  }
  background(systemPost(me.id, me.handle, "Zwei-Faktor-Anmeldung ist eingeschaltet", "Salam " + me.name + ",\n\nab jetzt braucht jede Anmeldung auf einem neuen Gerät neben dem Zugangscode auch " + womit + ": " + geraetGrob(uaVon(req)) + ". Alle anderen Geräte wurden abgemeldet." + (mitReserve ? "\n\nHeb die Reservecodes gut auf, getrennt vom Hauptgerät. Jeder gilt genau einmal." : "\n\nDu hast keine Reservecodes gewählt. Ohne Reservecodes hilft bei Verlust nur der Admin.") + "\n\nWarst du das nicht? Dann melde dich sofort beim Admin.\n\nDein COMMONS", "Zwei-Faktor-Anmeldung ist eingeschaltet."));
  return {
    abgemeldet: (weg || []).length,
    reserve: reserve || [],
    reserve_fehlt: mitReserve && !reserve
  };
}

async function zweiFaktorAllesWeg(kontoId) {
  for (const tabelle of [ "commons_zweitfaktor_reserve", "commons_zweitfaktor", "commons_freigabe_geraet", "commons_passkey", "commons_zweitfaktor_wahl" ]) {
    const {error: error} = await db.from(tabelle).delete().eq("commons_user", kontoId);
    if (error && !tabelleFehlt(error)) {
      return false;
    }
  }
  await db.from("commons_device_tokens").update({
    stufe: 1,
    faktor_am: null
  }).eq("user_id", kontoId);
  background(db.from("commons_anmeldung_offen").delete().eq("commons_user", kontoId).then(() => {}, () => {}));
  return true;
}

async function zugangscodePasst(kontoId, eingabe) {
  const code = codeKanonisch(eingabe);
  const {data: data, error: error} = await db.from("commons_profiles").select("code_hash").eq("id", kontoId).maybeSingle();
  if (error || !data) {
    return null;
  }
  if (!code) {
    return false;
  }
  const gespeichert = String(data.code_hash || "");
  const passtNeu = gleichSicher(gespeichert, await codeHashLangsam(code));
  const passtAlt = gleichSicher(gespeichert, await sha256(code));
  return passtNeu || passtAlt;
}

async function profileById(id) {
  const {data: data} = await db.from("commons_profiles").select(PROFILE_COLS).eq("id", id).maybeSingle();
  return data;
}

const HILFE_WARTE_MS = 24 * 36e5;

const HILFE_SPALTEN = "id, ziel, admin, art, code_hash, erstellt_am, wirksam_ab";

const HILFE_WAS = {
  code_neu: "deinen Zugangscode neu auszustellen",
  zweifaktor_zurueck: "deine Zwei-Faktor-Anmeldung zurückzusetzen"
};

const HILFE_KURZ = {
  code_neu: "neuer Zugangscode",
  zweifaktor_zurueck: "Zwei-Faktor zurücksetzen"
};

const OHNE_HILFE_TEXT = "Die Admin-Hilfe ist auf dem Server noch nicht bereit. Bitte später noch einmal.";

function ohneHilfeText() {
  console.error("admin-hilfe: Wanderung 037_passkey_und_wahl fehlt (commons_admin_hilfe)");
  return OHNE_HILFE_TEXT;
}

async function handleVon(id) {
  if (!id) {
    return "admin";
  }
  const p = await profileById(id);
  return p ? p.handle : "admin";
}

async function hilfeAusfuehren(req, a) {
  if (a.art === "code_neu" && !a.code_hash) {
    return "fehler";
  }
  const jetztIso = (new Date).toISOString();
  const {data: genommen, error: error} = await db.from("commons_admin_hilfe").update({
    status: "ausgefuehrt",
    entschieden_am: jetztIso,
    code_hash: null
  }).eq("id", a.id).eq("status", "wartet").lte("wirksam_ab", jetztIso).select("id");
  if (error) {
    return "fehler";
  }
  if (!genommen || !genommen.length) {
    return "schon";
  }
  const zurueck = async () => {
    await db.from("commons_admin_hilfe").update({
      status: "wartet",
      entschieden_am: null,
      code_hash: a.code_hash
    }).eq("id", a.id).eq("status", "ausgefuehrt");
  };
  if (a.art === "code_neu") {
    const {error: ec} = await db.from("commons_profiles").update({
      code_hash: a.code_hash
    }).eq("id", a.ziel);
    if (ec) {
      await zurueck();
      return "fehler";
    }
  } else if (!await zweiFaktorAllesWeg(a.ziel)) {
    await zurueck();
    return "fehler";
  }
  const {error: et} = await db.from("commons_device_tokens").delete().eq("user_id", a.ziel);
  if (et) {
    console.error("admin-hilfe: Sitzungen", String(et.message || "").slice(0, 120));
  }
  background(pushAbosAufraeumen(a.ziel));
  background(db.from("commons_anmeldung_offen").delete().eq("commons_user", a.ziel).then(() => {}, () => {}));
  const [ziel, adminHandle] = await Promise.all([ profileById(a.ziel), handleVon(a.admin) ]);
  protokoll(req, a.ziel, "admin_hilfe", "ausgefuehrt", {
    art: a.art,
    admin: adminHandle
  });
  const am = berlinZeit(a.erstellt_am);
  if (ziel) {
    background(systemPost(ziel.id, ziel.handle, a.art === "code_neu" ? "Dein neuer Zugangscode gilt jetzt" : "Deine Zwei-Faktor-Anmeldung wurde zurückgesetzt", "Salam " + ziel.name + ",\n\n" + (a.art === "code_neu" ? "der neue Zugangscode, den der Admin am " + am + " für dein Konto ausgestellt hat, gilt ab jetzt. Der alte gilt nicht mehr, und alle Geräte wurden abgemeldet. Den neuen Code bekommst du vom Admin persönlich, nicht über COMMONS." : "der Admin hat am " + am + " beantragt, die Zwei-Faktor-Anmeldung deines Kontos zurückzusetzen; das ist jetzt geschehen. Alle Wege sind weg, und alle Geräte wurden abgemeldet. Melde dich mit deinem Zugangscode an und richte die Zwei-Faktor-Anmeldung im Profil neu ein.") + "\n\nHast du das nicht selbst beim Admin angefragt, melde dich bei ihm.\n\nDein COMMONS", a.art === "code_neu" ? "Dein neuer Zugangscode gilt jetzt." : "Deine Zwei-Faktor-Anmeldung wurde zurückgesetzt."));
  }
  const wer = ziel ? ziel.handle : "ein Konto";
  adminWarnen("hilfe_ausgefuehrt:" + a.id, "Admin-Hilfe ausgeführt: " + wer, "die Admin-Hilfe für " + wer + " (" + HILFE_KURZ[a.art] + ", beantragt von " + adminHandle + " am " + am + ") ist jetzt wirksam. Alle Geräte dieses Kontos sind abgemeldet.", "Admin-Hilfe ausgeführt: " + wer + ".");
  return "ok";
}

async function hilfeBeimAnmelden(req, kontoId) {
  const {data: data, error: error} = await db.from("commons_admin_hilfe").select(HILFE_SPALTEN).eq("ziel", kontoId).eq("status", "wartet").lte("wirksam_ab", (new Date).toISOString()).limit(5);
  if (error) {
    if (!tabelleFehlt(error)) {
      console.error("admin-hilfe: lesen", String(error.message || "").slice(0, 120));
    }
    return {
      codeNeu: false
    };
  }
  let codeNeu = false;
  for (const a of data || []) {
    if (await hilfeAusfuehren(req, a) === "fehler") {
      return "fehler";
    }
    if (a.art === "code_neu") {
      codeNeu = true;
    }
  }
  return {
    codeNeu: codeNeu
  };
}

async function zugangFrei(user, program) {
  if (user.is_admin) {
    return true;
  }
  if (!program) {
    return false;
  }
  const {data: data, error: error} = await db.from("commons_zugang").select("program").eq("commons_user", user.id).eq("program", program).maybeSingle();
  if (error) {
    return false;
  }
  return !!data;
}

async function programmZugang(user, kennung, ausClient = null) {
  if (!kennung) {
    return "unfertig";
  }
  const {data: p, error: error} = await db.from("commons_programs").select("id, freigegeben, aus_client").eq("id", kennung).maybeSingle();
  if (error) {
    return "gesperrt";
  }
  if (!p) {
    return "unfertig";
  }
  if (ausClient !== null && p.aus_client !== ausClient) {
    return "unfertig";
  }
  if (!p.freigegeben && !user.is_admin) {
    return "gesperrt";
  }
  return await zugangFrei(user, String(p.id)) ? "frei" : "gesperrt";
}

async function clientZugang(user, cl) {
  const kennung = String(cl.programm_kennung || "");
  if (!kennung) {
    return "frei";
  }
  return await programmZugang(user, kennung, String(cl.id));
}

async function programmOffen(user, p) {
  if (!p.freigegeben && !user.is_admin) {
    return false;
  }
  return await zugangFrei(user, String(p.id));
}

async function programmOffenNach(user, kennung) {
  if (!kennung) {
    return false;
  }
  const {data: p, error: error} = await db.from("commons_programs").select("id, freigegeben").eq("id", kennung).maybeSingle();
  if (error || !p) {
    return false;
  }
  return await programmOffen(user, p);
}

const RESERVIERT = new Set([ "commons", "admin", "administrator", "root", "system", "postmaster", "hostmaster", "webmaster", "abuse", "security", "sicherheit", "support", "hilfe", "help", "info", "kontakt", "contact", "team", "noreply", "donotreply", "mailerdaemon", "mail", "post", "null", "undefined", "test" ]);

async function counts(userId) {
  const [mail, chat] = await Promise.all([ db.from("commons_mails").select("id", {
    count: "exact",
    head: true
  }).eq("to_user", userId).eq("is_draft", false).eq("del_recipient", false).is("read_at", null), db.from("commons_chat_messages").select("id", {
    count: "exact",
    head: true
  }).eq("to_user", userId).is("read_at", null) ]);
  return {
    post: mail.count || 0,
    chat: chat.count || 0
  };
}

let appServer = null;

let vapidPublicRaw = "";

function b64urlToBytes(s) {
  const pad = "=".repeat((4 - s.length % 4) % 4);
  const b = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) {
    out[i] = b.charCodeAt(i);
  }
  return out;
}

function bytesToB64url(bytes) {
  let s = "";
  for (const b of bytes) {
    s += String.fromCharCode(b);
  }
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function jwkToRaw(pub2) {
  const x = b64urlToBytes(pub2.x || "");
  const y = b64urlToBytes(pub2.y || "");
  const raw = new Uint8Array(65);
  raw[0] = 4;
  raw.set(x, 1);
  raw.set(y, 33);
  return bytesToB64url(raw);
}

async function ensureVapid() {
  if (appServer && vapidPublicRaw) {
    return vapidPublicRaw;
  }
  let {data: data} = await db.from("commons_secrets").select("value").eq("key", "vapid_jwk").maybeSingle();
  if (!data || !data.value || !data.value.publicKey) {
    const keys = await webpush.generateVapidKeys({
      extractable: true
    });
    const exported = await webpush.exportVapidKeys(keys);
    await db.from("commons_secrets").upsert({
      key: "vapid_jwk",
      value: exported
    }, {
      onConflict: "key",
      ignoreDuplicates: true
    });
    const reread = await db.from("commons_secrets").select("value").eq("key", "vapid_jwk").maybeSingle();
    data = reread.data;
  }
  if (!data || !data.value) {
    throw new Error("VAPID-Initialisierung fehlgeschlagen");
  }
  const stored = data.value;
  const keyPair = await webpush.importVapidKeys(stored, {
    extractable: false
  });
  appServer = await webpush.ApplicationServer.new({
    contactInformation: "https://github.com/demo-hub/commons",
    vapidKeys: keyPair
  });
  vapidPublicRaw = jwkToRaw(stored.publicKey);
  return vapidPublicRaw;
}

async function sendPush(userId, payload, opts) {
  try {
    await ensureVapid();
    if (!appServer) {
      return;
    }
    const {data: subs} = await db.from("commons_push_subs").select("endpoint, sub").eq("user_id", userId);
    if (!subs || !subs.length) {
      return;
    }
    const body = JSON.stringify(payload);
    await Promise.all(subs.map(async row => {
      try {
        const subscriber = appServer.subscribe(row.sub);
        await subscriber.pushTextMessage(body, {
          urgency: opts?.urgency === "high" ? webpush.Urgency.High : webpush.Urgency.Normal,
          ttl: opts?.ttl ?? 3600
        });
      } catch (err) {
        const resp = err && typeof err === "object" && "response" in err ? err.response : null;
        const status = resp && resp.status || 0;
        if (status === 404 || status === 410) {
          await db.from("commons_push_subs").delete().eq("endpoint", row.endpoint);
        } else {
          console.error("push-fehler", status, err);
        }
      }
    }));
  } catch (e) {
    console.error("push-init-fehler", e);
  }
}

let ticketKey = null;

async function ensureTicketKey() {
  if (ticketKey) {
    return ticketKey;
  }
  let {data: data} = await db.from("commons_secrets").select("value").eq("key", "ticket_hmac").maybeSingle();
  if (!data || !data.value || !data.value.k) {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const hex3 = Array.from(raw).map(b => b.toString(16).padStart(2, "0")).join("");
    await db.from("commons_secrets").upsert({
      key: "ticket_hmac",
      value: {
        k: hex3
      }
    }, {
      onConflict: "key",
      ignoreDuplicates: true
    });
    const reread = await db.from("commons_secrets").select("value").eq("key", "ticket_hmac").maybeSingle();
    data = reread.data;
  }
  if (!data || !data.value || !data.value.k) {
    throw new Error("Ticket-Schlüssel fehlt");
  }
  const hex2 = data.value.k;
  const bytes = new Uint8Array(hex2.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex2.slice(i * 2, i * 2 + 2), 16);
  }
  ticketKey = await crypto.subtle.importKey("raw", bytes, {
    name: "HMAC",
    hash: "SHA-256"
  }, false, [ "sign", "verify" ]);
  return ticketKey;
}

const ZWECK_ABLEITUNG = {
  ticket: "ticket:v1",
  zettel: "zettel:v1"
};

const zweckSchluessel = new Map;

async function schluesselFuer(zweck) {
  const da = zweckSchluessel.get(zweck);
  if (da) {
    return da;
  }
  const k = await abgeleitet(ZWECK_ABLEITUNG[zweck]);
  zweckSchluessel.set(zweck, k);
  return k;
}

async function signTicket(payload, zweck = "ticket") {
  const key = await schluesselFuer(zweck);
  const body = (new TextEncoder).encode(JSON.stringify({
    ...payload,
    typ: zweck
  }));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, body));
  return bytesToB64url(body) + "." + bytesToB64url(sig);
}

async function verifyTicket(ticket, zweck) {
  const roh = String(ticket || "");
  if (roh.length > 4096) {
    return null;
  }
  const parts = roh.split(".");
  if (parts.length !== 2) {
    return null;
  }
  try {
    const key = await schluesselFuer(zweck);
    const body = b64urlToBytes(parts[0]);
    const sig = b64urlToBytes(parts[1]);
    const okSig = await crypto.subtle.verify("HMAC", key, sig, body);
    if (!okSig) {
      return null;
    }
    const payload = JSON.parse((new TextDecoder).decode(body));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    if (payload.typ !== zweck) {
      return null;
    }
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch (_e) {
    return null;
  }
}

async function abgeleitet(zweck) {
  const stamm = await ensureTicketKey();
  const roh = new Uint8Array(await crypto.subtle.sign("HMAC", stamm, (new TextEncoder).encode(zweck)));
  return crypto.subtle.importKey("raw", roh, {
    name: "HMAC",
    hash: "SHA-256"
  }, false, [ "sign", "verify" ]);
}

function hex(bytes) {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function datenSchluesselHex(program) {
  const stamm = await ensureTicketKey();
  const roh = new Uint8Array(await crypto.subtle.sign("HMAC", stamm, (new TextEncoder).encode("daten:" + program)));
  return hex(roh);
}

async function datenSignatur(program, koerper) {
  const k = await abgeleitet("daten:" + program);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", k, (new TextEncoder).encode(koerper))));
}

function gleichSicher(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return d === 0;
}

async function kopplungMerken(commonsUser, program, quelle) {
  if (!commonsUser || !program) {
    return;
  }
  try {
    const jetzt = (new Date).toISOString();
    await db.from("commons_kopplung").upsert({
      commons_user: commonsUser,
      program: program,
      erstmals_am: jetzt,
      zuletzt_am: jetzt,
      quelle: quelle
    }, {
      onConflict: "commons_user,program",
      ignoreDuplicates: false
    });
    await db.from("commons_kopplung").update({
      zuletzt_am: jetzt
    }).eq("commons_user", commonsUser).eq("program", program);
  } catch (_e) {}
}

const PROFILBILD_TABELLE = "commons_profilbild_abgleich";

const PROGRAMME_OHNE_PROFILBILD = new Set([ "receipt-capture" ]);

const PROFILBILD_HOECHSTENS = 6e4;

const PROFILBILD_MARKE = /^([0-9a-f]{16}|leer)$/;

const PROFILBILD_KANTE = 512;

function bildKopf(b64) {
  let roh = "";
  try {
    roh = atob(String(b64 || "").slice(0, 96));
  } catch (_e) {
    return null;
  }
  const b = i => roh.charCodeAt(i);
  if (roh.length >= 24 && roh.slice(0, 8) === "PNG\r\n\n" && roh.slice(12, 16) === "IHDR") {
    return {
      typ: "image/png",
      breite: b(16) * 16777216 + b(17) * 65536 + b(18) * 256 + b(19),
      hoehe: b(20) * 16777216 + b(21) * 65536 + b(22) * 256 + b(23)
    };
  }
  if (roh.length >= 30 && roh.slice(0, 4) === "RIFF" && roh.slice(8, 12) === "WEBP") {
    const art = roh.slice(12, 16);
    if (art === "VP8 " && b(23) === 157 && b(24) === 1 && b(25) === 42) {
      return {
        typ: "image/webp",
        breite: (b(26) | b(27) << 8) & 16383,
        hoehe: (b(28) | b(29) << 8) & 16383
      };
    }
    if (art === "VP8L" && b(20) === 47) {
      return {
        typ: "image/webp",
        breite: 1 + (b(21) | (b(22) & 63) << 8),
        hoehe: 1 + (b(22) >> 6 | b(23) << 2 | (b(24) & 15) << 10)
      };
    }
    if (art === "VP8X") {
      return {
        typ: "image/webp",
        breite: 1 + (b(24) | b(25) << 8 | b(26) << 16),
        hoehe: 1 + (b(27) | b(28) << 8 | b(29) << 16)
      };
    }
  }
  return null;
}

const BILD_BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function bildGueltig(b64, typ) {
  if (typeof b64 !== "string" || b64.length < 40 || b64.length % 4 !== 0 || !BILD_BASE64.test(b64)) {
    return false;
  }
  const k = bildKopf(b64);
  return !!k && k.typ === typ && k.breite >= 1 && k.hoehe >= 1 && k.breite <= PROFILBILD_KANTE && k.hoehe <= PROFILBILD_KANTE;
}

async function profilbildVersion(stand) {
  if (!stand) {
    return "leer";
  }
  return (await sha256("commons-profilbild-v1|" + String(stand))).slice(0, 16);
}

function profilbildTabelleFehlt(e) {
  return !!e && e.code === "42P01";
}

const EINSTELLUNGEN_TABELLE = "commons_einstellungen";

const EINSTELLUNGEN_HOECHSTENS = 16384;

const EINST_DARSTELLUNG = {
  design: [ "neu", "bisher" ],
  thema: [ "smaragd", "mitternacht", "graphit", "sand", "ozean", "wald", "bordeaux", "lavendel", "kontrast", "papier" ],
  modus: [ "hell", "dunkel", "system" ],
  helligkeit: [ "normal", "hell", "sehrhell" ],
  akzent: [ "thema", "smaragd", "tuerkis", "blau", "indigo", "violett", "rosa", "orange", "bernstein", "limette", "silber", "frei" ],
  flaeche: [ "weich", "normal", "klar", "flach" ],
  schrift: [ "klein", "normal", "gross", "sehrgross" ],
  schriftart: [ "standard", "system", "rund", "klassisch", "zahlen" ],
  dichte: [ "kompakt", "normal", "luftig" ],
  ecken: [ "eckig", "sanft", "normal", "rund" ],
  bewegung: [ "1", "2", "3" ],
  farben: [ "gruenrot", "blauorange", "tuerkisrosa", "goldviolett", "ruhig", "akzentrot", "blaurot", "mono" ],
  kurve: [ "wolkig", "weich", "klar", "flaeche", "balken" ],
  kraft: [ "sanft", "normal", "kraeftig" ],
  genau: [ "euro", "cent" ],
  achsen: [ "voll", "kurz" ],
  projekte: [ "blau", "akzent", "tuerkis", "violett", "orange", "rosa", "grau" ],
  abzeichen: [ "rot", "akzent", "orange", "blau", "neutral" ]
};

const EINST_LOGOS = [ "smaragd", "klassisch", "gold", "saphir", "rubin", "amethyst", "silber", "ozean", "abendrot", "glas", "hell", "nacht" ];

const EINST_START_FEST = [ "summe", "programme", "heute", "chat", "schnellzugriff", "kassa", "zentrale", "stempel" ];

const EINST_KOPF_FEST = [ "admin", "projekte", "post", "kassa" ];

const EINST_KOPF_AUS = [ "admin", "post", "kassa" ];

const EINST_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const EINST_PROG = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

const EINST_TEILE = [ "darstellung", "logo", "start.handy", "start.desktop" ];

function einstObjekt(x) {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

function einstellungenPruefen(e) {
  if (!einstObjekt(e)) {
    return {
      fehler: "Einstellungen fehlen."
    };
  }
  const teile = {};
  for (const k of Object.keys(e)) {
    if (k !== "darstellung" && k !== "logo" && k !== "start") {
      return {
        fehler: "Unbekannte Einstellung: " + k.slice(0, 40)
      };
    }
  }
  if (e.darstellung !== void 0) {
    const d = e.darstellung;
    if (!einstObjekt(d)) {
      return {
        fehler: "darstellung ist kein Objekt."
      };
    }
    const sauber = {};
    for (const k of Object.keys(d)) {
      const v = d[k];
      if (k === "akzentFrei") {
        if (typeof v !== "string" || !/^#[0-9a-f]{6}$/i.test(v)) {
          return {
            fehler: "Ungültiger Wert für darstellung.akzentFrei"
          };
        }
        sauber.akzentFrei = v.toLowerCase();
        continue;
      }
      const liste = Object.prototype.hasOwnProperty.call(EINST_DARSTELLUNG, k) ? EINST_DARSTELLUNG[k] : null;
      if (!liste) {
        return {
          fehler: "Unbekannte Einstellung: darstellung." + k.slice(0, 40)
        };
      }
      if (typeof v !== "string" || liste.indexOf(v) < 0) {
        return {
          fehler: "Ungültiger Wert für darstellung." + k
        };
      }
      sauber[k] = v;
    }
    teile.darstellung = sauber;
  }
  if (e.logo !== void 0) {
    if (typeof e.logo !== "string" || EINST_LOGOS.indexOf(e.logo) < 0) {
      return {
        fehler: "Ungültiger Wert für logo"
      };
    }
    teile.logo = e.logo;
  }
  if (e.start !== void 0) {
    if (!einstObjekt(e.start)) {
      return {
        fehler: "start ist kein Objekt."
      };
    }
    const fassungen = Object.keys(e.start);
    if (!fassungen.length) {
      return {
        fehler: "start ist leer."
      };
    }
    for (const f of fassungen) {
      if (f !== "handy" && f !== "desktop") {
        return {
          fehler: "Unbekannte Fassung: start." + f.slice(0, 40)
        };
      }
      const g = startPruefen(e.start[f], "start." + f);
      if (typeof g === "string") {
        return {
          fehler: g
        };
      }
      teile["start." + f] = g;
    }
  }
  if (!Object.keys(teile).length) {
    return {
      fehler: "Keine Einstellung zum Speichern."
    };
  }
  return {
    teile: teile
  };
}

function startPruefen(x, wo) {
  if (!einstObjekt(x)) {
    return wo + " ist kein Objekt.";
  }
  for (const k of Object.keys(x)) {
    if ([ "v", "a", "b", "aus", "pn", "kopf" ].indexOf(k) < 0) {
      return "Unbekannte Einstellung: " + wo + "." + k.slice(0, 40);
    }
  }
  if (x.v !== 1) {
    return "Ungültiger Wert für " + wo + ".v";
  }
  const gesehen = new Set;
  let widgets = 0;
  const bloecke = (l, name) => {
    if (!Array.isArray(l) || l.length > 20) {
      return "Ungültiger Wert für " + wo + "." + name;
    }
    const raus = [];
    for (const id of l) {
      if (typeof id !== "string" || gesehen.has(id)) {
        return "Ungültiger Wert für " + wo + "." + name;
      }
      const widget = id === "widget:alle" || id === "widget:schnell" || id.startsWith("widget:projekt:") && EINST_UUID.test(id.slice(15));
      if (!widget && EINST_START_FEST.indexOf(id) < 0) {
        return "Ungültiger Wert für " + wo + "." + name;
      }
      if (widget && ++widgets > 12) {
        return "Zu viele Widgets in " + wo;
      }
      gesehen.add(id);
      raus.push(id);
    }
    return raus;
  };
  const a = bloecke(x.a, "a");
  if (typeof a === "string") {
    return a;
  }
  const b = bloecke(x.b, "b");
  if (typeof b === "string") {
    return b;
  }
  const aus = [];
  if (x.aus !== void 0) {
    if (!Array.isArray(x.aus) || x.aus.length > 80) {
      return "Ungültiger Wert für " + wo + ".aus";
    }
    for (const id of x.aus) {
      const gut = typeof id === "string" && aus.indexOf(id) < 0 && (EINST_START_FEST.indexOf(id) >= 0 || id.startsWith("prog:") && EINST_PROG.test(id.slice(5)));
      if (!gut) {
        return "Ungültiger Wert für " + wo + ".aus";
      }
      aus.push(id);
    }
  }
  const pn = {};
  if (x.pn !== void 0) {
    if (!einstObjekt(x.pn) || Object.keys(x.pn).length > 28) {
      return "Ungültiger Wert für " + wo + ".pn";
    }
    for (const u of Object.keys(x.pn)) {
      const n = x.pn[u];
      if (!EINST_UUID.test(u) || typeof n !== "string" || n.length > 60 || /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(n)) {
        return "Ungültiger Wert für " + wo + ".pn";
      }
      pn[u] = n;
    }
  }
  const kopf = {
    r: [],
    aus: []
  };
  if (x.kopf !== void 0) {
    if (!einstObjekt(x.kopf)) {
      return "Ungültiger Wert für " + wo + ".kopf";
    }
    for (const k of Object.keys(x.kopf)) {
      if (k !== "r" && k !== "aus") {
        return "Unbekannte Einstellung: " + wo + ".kopf." + k.slice(0, 40);
      }
    }
    const r = x.kopf.r === void 0 ? [] : x.kopf.r;
    if (!Array.isArray(r) || r.length > EINST_KOPF_FEST.length + 16) {
      return "Ungültiger Wert für " + wo + ".kopf.r";
    }
    let eigene = 0;
    for (const id of r) {
      const gut = typeof id === "string" && kopf.r.indexOf(id) < 0 && (EINST_KOPF_FEST.indexOf(id) >= 0 || id.startsWith("prog:") && EINST_PROG.test(id.slice(5)) || id.startsWith("projekt:") && EINST_UUID.test(id.slice(8)));
      if (!gut) {
        return "Ungültiger Wert für " + wo + ".kopf.r";
      }
      if (EINST_KOPF_FEST.indexOf(id) < 0 && ++eigene > 16) {
        return "Zu viele Knöpfe in " + wo + ".kopf";
      }
      kopf.r.push(id);
    }
    const ka = x.kopf.aus === void 0 ? [] : x.kopf.aus;
    if (!Array.isArray(ka) || ka.some(id => EINST_KOPF_AUS.indexOf(id) < 0) || new Set(ka).size !== ka.length) {
      return "Ungültiger Wert für " + wo + ".kopf.aus";
    }
    kopf.aus = ka;
  }
  return {
    v: 1,
    a: a,
    b: b,
    aus: aus,
    pn: pn,
    kopf: kopf
  };
}

const ANR_S = "[a-z][a-z0-9_]{0,39}";

const ANR_P = "[A-Za-z0-9][A-Za-z0-9_-]{0,63}";

const ANR_U = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const ANR_START_BLOCK = "(?:summe|heute|programme|chat|schnellzugriff|zentrale|stempel|widget:alle|widget:schnell|widget:projekt:" + ANR_U + ")";

const ANORDNEN_REGELN = {
  start: {
    kopf: [ "kopf:(?:admin|projekte|post)", "kopf:prog:" + ANR_P, "kopf:projekt:" + ANR_U ],
    a: [ ANR_START_BLOCK ],
    b: [ ANR_START_BLOCK ],
    programme: [ "prog:" + ANR_P ]
  },
  statistik: {
    oben: [ "(?:steuer|zahl)" ],
    diagramme: [ "reihe:" + ANR_S, "karte:(?:betrag|kapital)" ],
    kacheln: [ "kz:" + ANR_S, "kachel:(?:schnitt|buchungtag)", "listen" ],
    auswertung: [ "aw:(?:schnitt|median|bester|schlechtester|trefferTage|serieP|rendite|betragSchnitt|jeStueck|anzahlSchnitt|offen|kreisTage|paareTage)", "aw:(?:liste|quoten|buchungbilder|quotenvert):" + ANR_S, "aw:spalte:" + ANR_S + ":" + ANR_S ]
  },
  programm: {
    ganz: [ "(?:kopf|kennzahlen|bilder|gaenge|aktiv)" ],
    zeitraum: [ "(?:zeitraum|mehrzahlen|vergleich|referenz|wenn|verlauf|bilderstrat|buchungen)" ]
  }
};

const ANR_REGEL_RE = {};

for (const art of Object.keys(ANORDNEN_REGELN)) {
  ANR_REGEL_RE[art] = {};
  for (const platz of Object.keys(ANORDNEN_REGELN[art])) {
    ANR_REGEL_RE[art][platz] = new RegExp("^(?:" + ANORDNEN_REGELN[art][platz].join("|") + ")$");
  }
}

const ANR_ID_FORM = /^[a-z][a-z0-9_-]{0,23}(?::[A-Za-z0-9_-]{1,64}){0,3}$/;

const ANR_SEITE = new RegExp("^(?:statistik|programm):" + ANR_P + "$");

const ANR_FASSUNGEN = [ "handy", "rechner" ];

const ANR_MAX = 200;

const ANR_STAND_MAX = 12e3;

const ANR_LINK_MAX = 24e3;

const ANR_SEITEN_MAX = 40;

const EINST_ZEILE_MAX = 23500;

function pgTextLaenge(x) {
  let zusatz = 0;
  const gehe = v => {
    if (Array.isArray(v)) {
      zusatz += Math.max(0, v.length - 1);
      v.forEach(gehe);
      return;
    }
    if (v && typeof v === "object") {
      const k = Object.keys(v);
      zusatz += k.length + Math.max(0, k.length - 1);
      for (const n of k) {
        gehe(v[n]);
      }
    }
  };
  gehe(x);
  return String(JSON.stringify(x === void 0 ? null : x)).length + zusatz;
}

function anrPasst(art, platz, id) {
  const regeln = ANR_REGEL_RE[art];
  return !!regeln && typeof id === "string" && id.length <= 100 && ANR_ID_FORM.test(id) && Object.prototype.hasOwnProperty.call(regeln, platz) && regeln[platz].test(id);
}

function anordnungStandPruefen(art, x, wo) {
  if (!einstObjekt(x)) {
    return wo + " ist kein Objekt.";
  }
  for (const k of Object.keys(x)) {
    if ([ "v", "reihenfolge", "aus" ].indexOf(k) < 0) {
      return "Unbekannte Einstellung: " + wo + "." + k.slice(0, 40);
    }
  }
  if (x.v !== 1) {
    return "Ungültiger Wert für " + wo + ".v";
  }
  const regeln = ANR_REGEL_RE[art];
  if (!einstObjekt(x.reihenfolge)) {
    return "Ungültiger Wert für " + wo + ".reihenfolge";
  }
  const gesehen = new Set;
  const r = {};
  let zahl2 = 0;
  for (const platz of Object.keys(x.reihenfolge)) {
    const l = x.reihenfolge[platz];
    if (!Object.prototype.hasOwnProperty.call(regeln, platz) || !Array.isArray(l)) {
      return "Ungültiger Platz in " + wo;
    }
    r[platz] = [];
    for (const id of l) {
      if (!anrPasst(art, platz, id) || gesehen.has(id) || ++zahl2 > ANR_MAX) {
        return "Ungültiger Wert für " + wo + ".reihenfolge." + platz;
      }
      gesehen.add(id);
      r[platz].push(id);
    }
  }
  const aus = x.aus === void 0 ? [] : x.aus;
  if (!Array.isArray(aus) || aus.length > ANR_MAX || new Set(aus).size !== aus.length || aus.some(id => !Object.keys(regeln).some(p => anrPasst(art, p, id)))) {
    return "Ungültiger Wert für " + wo + ".aus";
  }
  const sauber = {
    v: 1,
    reihenfolge: r,
    aus: aus.slice()
  };
  if (JSON.stringify(sauber).length > ANR_STAND_MAX) {
    return wo + " ist zu groß.";
  }
  return sauber;
}

function anrArt(seite) {
  return seite.startsWith("statistik:") ? "statistik" : "programm";
}

function anrZeit(x) {
  return typeof x === "string" && x.length <= 40 && Number.isFinite(Date.parse(x)) ? x : null;
}

function anrSeiteSauber(seite, x) {
  if (!einstObjekt(x)) {
    return null;
  }
  const e = {};
  const st = {};
  const zeiten = einstObjekt(x.staende) ? x.staende : {};
  for (const f of ANR_FASSUNGEN) {
    if (x[f] === void 0 || x[f] === null) {
      continue;
    }
    const g = anordnungStandPruefen(anrArt(seite), x[f], f);
    if (typeof g === "string") {
      continue;
    }
    e[f] = g;
    const z = anrZeit(zeiten[f]);
    if (z) {
      st[f] = z;
    }
  }
  if (!Object.keys(e).length) {
    return null;
  }
  e.staende = st;
  return e;
}

function anordnungKontoSauber(x) {
  const raus = {};
  if (!einstObjekt(x)) {
    return raus;
  }
  let n = 0;
  for (const seite of Object.keys(x)) {
    if (n >= ANR_SEITEN_MAX || !ANR_SEITE.test(seite)) {
      continue;
    }
    const e = anrSeiteSauber(seite, x[seite]);
    if (e) {
      raus[seite] = e;
      n++;
    }
  }
  return raus;
}

function anrAeltesteSeite(alle, ausser) {
  let wahl = null;
  let wahlZeit = Infinity;
  for (const seite of Object.keys(alle)) {
    if (seite === ausser) {
      continue;
    }
    const st = einstObjekt(alle[seite].staende) ? alle[seite].staende : {};
    const t = Math.max(0, ...ANR_FASSUNGEN.map(f => Date.parse(String(st[f] || "")) || 0));
    if (t < wahlZeit) {
      wahl = seite;
      wahlZeit = t;
    }
  }
  return wahl;
}

function failMehr(msg, status, warum, schritte) {
  return ok({
    error: msg,
    warum: warum,
    schritte: schritte
  }, status);
}

function oeffAnordnungPruefen(x) {
  if (x === null) {
    return {
      wert: null
    };
  }
  let roh = 0;
  try {
    roh = JSON.stringify(x === void 0 ? null : x).length;
  } catch (_e) {
    roh = Infinity;
  }
  if (roh > ANR_LINK_MAX) {
    return {
      fehler: "Die Anordnung ist zu groß.",
      status: 413
    };
  }
  if (!einstObjekt(x)) {
    return {
      fehler: "anordnung ist kein Objekt.",
      status: 400
    };
  }
  for (const k of Object.keys(x)) {
    if ([ "v", "programm", "statistik" ].indexOf(k) < 0) {
      return {
        fehler: "Unbekannte Einstellung: anordnung." + k.slice(0, 40),
        status: 400
      };
    }
  }
  if (x.v !== 1) {
    return {
      fehler: "Ungültiger Wert für anordnung.v",
      status: 400
    };
  }
  const raus = {
    v: 1
  };
  for (const art of [ "programm", "statistik" ]) {
    const t = x[art];
    if (t === void 0 || t === null) {
      continue;
    }
    if (!einstObjekt(t)) {
      return {
        fehler: "Ungültiger Wert für anordnung." + art,
        status: 400
      };
    }
    const fa = {};
    for (const f of Object.keys(t)) {
      if (ANR_FASSUNGEN.indexOf(f) < 0) {
        return {
          fehler: "Unbekannte Fassung: anordnung." + art + "." + f.slice(0, 40),
          status: 400
        };
      }
      if (t[f] === void 0 || t[f] === null) {
        continue;
      }
      const g = anordnungStandPruefen(art, t[f], "anordnung." + art + "." + f);
      if (typeof g === "string") {
        return {
          fehler: g,
          status: 400
        };
      }
      fa[f] = g;
    }
    if (Object.keys(fa).length) {
      raus[art] = fa;
    }
  }
  if (Object.keys(raus).length < 2) {
    return {
      wert: null
    };
  }
  if (pgTextLaenge(raus) > ANR_LINK_MAX) {
    return {
      fehler: "Die Anordnung ist zu groß.",
      status: 413
    };
  }
  return {
    wert: raus
  };
}

function oeffAnordnungSauber(x) {
  if (!einstObjekt(x) || x.v !== 1) {
    return null;
  }
  const raus = {
    v: 1
  };
  for (const art of [ "programm", "statistik" ]) {
    const t = x[art];
    if (!einstObjekt(t)) {
      continue;
    }
    const fa = {};
    for (const f of ANR_FASSUNGEN) {
      if (t[f] === void 0 || t[f] === null) {
        continue;
      }
      const g = anordnungStandPruefen(art, t[f], f);
      if (typeof g !== "string") {
        fa[f] = g;
      }
    }
    if (Object.keys(fa).length) {
      raus[art] = fa;
    }
  }
  return Object.keys(raus).length > 1 ? raus : null;
}

const EINGEBAUT = {
  "ledger-board": {
    url: "https://example.com/mein.html",
    koppelbar: true
  },
  "receipt-capture": {
    url: "https://example.com/",
    koppelbar: false
  }
};

function mitFesterAdresse(p) {
  const f = EINGEBAUT[String(p.id)];
  if (!f) {
    return p;
  }
  return {
    ...p,
    url: f.url,
    koppelbar: f.koppelbar,
    eingebaut: true
  };
}

const AKTIONEN = new Set([ "katalog", "kennzahlen", "tage", "reihe", "liste" ]);

const FREMDDATEN_ERLAUBT = {
  "team-planner": [ "ledger-board" ]
};

const ARTEN = new Set([ "geld", "anzahl", "prozent", "text", "datum", "zeit" ]);

function zahl(x, standard = 0) {
  const n = Number(x);
  return Number.isFinite(n) ? n : standard;
}

function text(x, max = 120) {
  if (x !== null && typeof x === "object") {
    return "";
  }
  return String(x == null ? "" : x).slice(0, max);
}

function istTag(x) {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) {
    return false;
  }
  const d = new Date(x + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x;
}

function istZeit(x) {
  if (typeof x !== "string" || !/^\d{2}:\d{2}$/.test(x)) {
    return false;
  }
  return Number(x.slice(0, 2)) < 24 && Number(x.slice(3, 5)) < 60;
}

function istSchluessel(x) {
  return typeof x === "string" && /^[a-z][a-z0-9_]{0,39}$/.test(x);
}

function sauberListe(roh, max, je) {
  if (!Array.isArray(roh)) {
    return [];
  }
  const raus = [];
  for (const e of roh.slice(0, max)) {
    if (!e || typeof e !== "object") {
      continue;
    }
    const w = je(e);
    if (w) {
      raus.push(w);
    }
  }
  return raus;
}

const ROLLEN = new Set([ "quote", "ausgang", "groesse", "betrag", "ergebnis", "zurueck", "moeglich" ]);

const LOGO_BILD_MAX = 48 * 1024;

const LOGO_KENNUNG = {
  "image/png": b => b.length > 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71,
  "image/jpeg": b => b.length > 3 && b[0] === 255 && b[1] === 216 && b[2] === 255,
  "image/webp": b => b.length > 12 && b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70 && b[8] === 87 && b[9] === 69 && b[10] === 66 && b[11] === 80
};

function logoBildSauber(roh) {
  if (typeof roh !== "string" || roh.length > LOGO_BILD_MAX) {
    return null;
  }
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(roh);
  if (!m) {
    return null;
  }
  let kopf;
  try {
    const bin = atob(m[2].slice(0, 24));
    kopf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      kopf[i] = bin.charCodeAt(i);
    }
  } catch (_e) {
    return null;
  }
  return LOGO_KENNUNG[m[1]](kopf) ? roh : null;
}

function sauberKatalog(programId, roh) {
  const k = roh && typeof roh === "object" ? roh : {};
  const feld = o => {
    if (!istSchluessel(o.schluessel)) {
      return null;
    }
    return {
      schluessel: o.schluessel,
      name: text(o.name || o.schluessel, 40),
      art: ARTEN.has(String(o.art)) ? String(o.art) : "text",
      gut: o.gut === "hoch" || o.gut === "niedrig" ? o.gut : null,
      ...istSchluessel(o.modus) ? {
        modus: o.modus
      } : {},
      ...ROLLEN.has(String(o.rolle)) ? {
        rolle: String(o.rolle)
      } : {},
      ...typeof o.auswerten === "boolean" ? {
        auswerten: o.auswerten
      } : {},
      ...typeof o.verteilung === "boolean" ? {
        verteilung: o.verteilung
      } : {},
      ...typeof o.hilfe === "string" && o.hilfe.trim() ? {
        hilfe: text(o.hilfe, 300)
      } : {}
    };
  };
  const zone = String(k.zeitzone || "");
  return {
    programm: programId,
    name: text(k.name || programId, 40),
    fassung: zahl(k.fassung, 1),
    einheit: text(k.einheit || "Einträge", 30),
    waehrung: /^[A-Z]{3}$/.test(String(k.waehrung)) ? String(k.waehrung) : "EUR",
    ...typeof k.auswertung === "boolean" ? {
      auswertung: k.auswertung
    } : {},
    ...zone.length <= 40 && /^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(zone) ? {
      zeitzone: zone
    } : {},
    .../^[a-z]{2,20}$/.test(String(k.logo || "")) ? {
      logo: String(k.logo)
    } : {},
    ...logoBildSauber(k.logo_bild) ? {
      logo_bild: logoBildSauber(k.logo_bild)
    } : {},
    modi: sauberListe(k.modi, 8, o => {
      if (!istSchluessel(o.schluessel)) {
        return null;
      }
      return {
        schluessel: o.schluessel,
        name: text(o.name || o.schluessel, 40),
        hilfe: text(o.hilfe || "", 300),
        standard: !!o.standard
      };
    }),
    filter: sauberListe(k.filter, 16, o => {
      if (!istSchluessel(o.schluessel)) {
        return null;
      }
      return {
        schluessel: o.schluessel,
        name: text(o.name || o.schluessel, 40),
        art: o.art === "auswahl" ? "auswahl" : "auswahl",
        werte: sauberListe(o.werte, 200, w => {
          const wert = text(w.wert, 60);
          if (!wert) {
            return null;
          }
          return {
            wert: wert,
            name: text(w.name || wert, 60),
            standard: !!w.standard,
            eigen: !!w.eigen
          };
        })
      };
    }),
    kennzahlen: sauberListe(k.kennzahlen, 24, feld),
    reihen: sauberListe(k.reihen, 16, o => {
      const f = feld(o);
      if (!f) {
        return null;
      }
      return {
        ...f,
        form: o.form === "balken" ? "balken" : "flaeche"
      };
    }),
    kalender: k.kalender && typeof k.kalender === "object" ? {
      faerbt_nach: istSchluessel(k.kalender.faerbt_nach) ? String(k.kalender.faerbt_nach) : "wert",
      fuss_links: text(k.kalender.fuss_links || "", 40),
      fuss_rechts: text(k.kalender.fuss_rechts || "", 40)
    } : null,
    listen: sauberListe(k.listen, 16, o => {
      if (!istSchluessel(o.schluessel)) {
        return null;
      }
      return {
        schluessel: o.schluessel,
        name: text(o.name || o.schluessel, 40),
        ...typeof o.auswerten === "boolean" ? {
          auswerten: o.auswerten
        } : {},
        spalten: sauberListe(o.spalten, 40, feld)
      };
    })
  };
}

const OEFF_MAX_AKTIV = 2;

const OEFF_SCHLUESSEL = /^[0-9a-f]{48}$/;

const OEFF_PROGRAMM = /^[a-z0-9][a-z0-9-]{0,39}$/;

const OEFF_STRAT_LISTEN = [ "kategorien", "kategorie_verlauf", "kategorie_buchungen" ];

const OEFF_GESAMT_MIN_TAGE = 1500;

const OEFF_SPALTEN = "id, name, teile, schluessel, erstellt_am, geaendert_am, geloescht_am, aufrufe, zuletzt_am, laeuft_ab_am";

let OEFF_OHNE_ANORDNUNG_BIS = 0;

function oeffSpalten() {
  return Date.now() < OEFF_OHNE_ANORDNUNG_BIS ? OEFF_SPALTEN : OEFF_SPALTEN + ", anordnung";
}

async function oeffAbfrage(f) {
  const r = await f(oeffSpalten());
  if (r.error && spalteFehlt(r.error) && Date.now() >= OEFF_OHNE_ANORDNUNG_BIS) {
    OEFF_OHNE_ANORDNUNG_BIS = Date.now() + 6e5;
    return await f(oeffSpalten());
  }
  return r;
}

const OEFF_DAUERN = {
  "6h": 6 * 36e5,
  "1t": 864e5,
  "7t": 7 * 864e5,
  "30t": 30 * 864e5
};

const OEFF_ABLAUF_MIN_MS = 10 * 6e4;

const OEFF_ABLAUF_MAX_MS = 366 * 864e5;

function oeffAblauf(body) {
  const d = body.dauer === void 0 || body.dauer === null ? "immer" : String(body.dauer);
  if (d === "immer") {
    return {
      ab: null
    };
  }
  if (Object.prototype.hasOwnProperty.call(OEFF_DAUERN, d)) {
    return {
      ab: new Date(Date.now() + OEFF_DAUERN[d]).toISOString()
    };
  }
  if (d === "bis") {
    const t = Date.parse(String(body.ablauf || ""));
    if (!Number.isFinite(t)) {
      return "Der Ablauf ist kein gültiger Zeitpunkt.";
    }
    const rest = t - Date.now();
    if (rest < OEFF_ABLAUF_MIN_MS) {
      return "Der Ablauf muss mindestens zehn Minuten in der Zukunft liegen.";
    }
    if (rest > OEFF_ABLAUF_MAX_MS) {
      return "Der Ablauf darf höchstens ein Jahr in der Zukunft liegen.";
    }
    return {
      ab: new Date(t).toISOString()
    };
  }
  return "Unbekannte Laufzeit.";
}

function oeffAbgelaufen(ab) {
  if (!ab) {
    return false;
  }
  const t = Date.parse(String(ab));
  return Number.isFinite(t) && t <= Date.now();
}

function oeffTeile(x) {
  const o = x && typeof x === "object" && !Array.isArray(x) ? x : {};
  const listen = [];
  for (const l of Array.isArray(o.listen) ? o.listen : []) {
    if (istSchluessel(l) && listen.indexOf(l) < 0 && OEFF_STRAT_LISTEN.indexOf(l) < 0 && listen.length < 16) {
      listen.push(l);
    }
  }
  return {
    uebersicht: o.uebersicht === true,
    statistik: o.statistik === true,
    kalender: o.kalender === true,
    kategorien: o.kategorien === true,
    listen: listen
  };
}

function oeffErlaubt(t, aktion, rest) {
  if (aktion === "katalog") {
    return true;
  }
  if (aktion === "kennzahlen") {
    if (t.statistik) {
      return true;
    }
    return t.uebersicht && typeof rest.von === "string" && typeof rest.bis === "string" && tageZwischen(rest.von, rest.bis) >= OEFF_GESAMT_MIN_TAGE;
  }
  if (aktion === "reihe") {
    return t.statistik;
  }
  if (aktion === "tage") {
    return t.statistik || t.kalender;
  }
  if (aktion === "liste") {
    const sl = String(rest.schluessel || "");
    return t.kategorien && OEFF_STRAT_LISTEN.indexOf(sl) >= 0 || t.listen.indexOf(sl) >= 0;
  }
  return false;
}

function oeffKatalog(daten, t) {
  if (!daten || !daten.katalog || typeof daten.katalog !== "object") {
    return daten;
  }
  const k = {
    ...daten.katalog
  };
  k.filter = [];
  k.listen = (Array.isArray(k.listen) ? k.listen : []).filter(l => !!l && typeof l === "object" && t.listen.indexOf(String(l.schluessel)) >= 0);
  if (!t.statistik) {
    k.reihen = [];
  }
  if (!t.statistik && !t.kalender) {
    k.kalender = null;
  }
  return {
    ...daten,
    katalog: k
  };
}

function oeffZeile(r) {
  return {
    id: r.id,
    name: r.name,
    teile: oeffTeile(r.teile),
    schluessel: r.schluessel,
    erstellt_am: r.erstellt_am,
    geaendert_am: r.geaendert_am,
    geloescht_am: r.geloescht_am,
    aufrufe: Number(r.aufrufe || 0),
    zuletzt_am: r.zuletzt_am,
    laeuft_ab_am: r.laeuft_ab_am || null,
    anordnung: oeffAnordnungSauber(r.anordnung)
  };
}

function oeffAnrIdFrei(id, t) {
  const l = /^aw:(?:liste|quoten|buchungbilder|quotenvert|spalte):([a-z][a-z0-9_]{0,39})(?::|$)/.exec(id);
  if (l) {
    return t.listen.indexOf(l[1]) >= 0;
  }
  if (id === "listen") {
    return t.listen.length > 0;
  }
  if (id.startsWith("reihe:")) {
    return t.statistik;
  }
  return true;
}

function oeffAnordnungBesucher(roh, t) {
  const a = oeffAnordnungSauber(roh);
  if (!a) {
    return null;
  }
  const raus = {
    v: 1
  };
  if (a.programm && (t.uebersicht || t.kategorien)) {
    raus.programm = a.programm;
  }
  if (a.statistik && (t.statistik || t.listen.length > 0)) {
    const fa = {};
    for (const [f, s] of Object.entries(a.statistik)) {
      const r = {};
      for (const p of Object.keys(s.reihenfolge)) {
        r[p] = s.reihenfolge[p].filter(id => oeffAnrIdFrei(id, t));
      }
      fa[f] = {
        v: 1,
        reihenfolge: r,
        aus: s.aus.filter(id => oeffAnrIdFrei(id, t))
      };
    }
    raus.statistik = fa;
  }
  return Object.keys(raus).length > 1 ? raus : null;
}

function datenRest(body, mitFilter) {
  const rest = {};
  if (body.von !== void 0 || body.bis !== void 0) {
    const von = String(body.von || "");
    const bis = String(body.bis || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(von) || !/^\d{4}-\d{2}-\d{2}$/.test(bis)) {
      return "Zeitraum fehlt.";
    }
    rest.von = von;
    rest.bis = bis;
  }
  if (body.modus !== void 0) {
    rest.modus = String(body.modus).slice(0, 40);
  }
  if (body.schluessel !== void 0) {
    rest.schluessel = String(body.schluessel).slice(0, 40);
  }
  if (body.seite !== void 0) {
    rest.seite = Math.max(0, Math.min(500, Math.round(Number(body.seite) || 0)));
  }
  if (mitFilter && body.filter && typeof body.filter === "object") {
    const f = {};
    let n = 0;
    for (const k of Object.keys(body.filter)) {
      if (n++ >= 16) {
        break;
      }
      f[String(k).slice(0, 40)] = String(body.filter[k]).slice(0, 60);
    }
    rest.filter = f;
  }
  return rest;
}

function sauberAntwort(programId, aktion, j) {
  if (aktion === "katalog") {
    return {
      katalog: sauberKatalog(programId, j.katalog || j)
    };
  }
  if (aktion === "kennzahlen") {
    const roh = j.kennzahlen && typeof j.kennzahlen === "object" ? j.kennzahlen : {};
    const raus = {};
    let n = 0;
    for (const k of Object.keys(roh)) {
      if (!istSchluessel(k)) {
        continue;
      }
      if (n++ >= 30) {
        break;
      }
      const v = roh[k];
      if (v !== null && typeof v === "object") {
        continue;
      }
      raus[k] = typeof v === "number" && Number.isFinite(v) ? v : typeof v === "boolean" ? v ? "ja" : "nein" : text(v, 40);
    }
    return {
      kennzahlen: raus
    };
  }
  if (aktion === "tage") {
    const roh = Array.isArray(j.tage) ? j.tage : j.eintraege;
    return {
      gekuerzt: Array.isArray(roh) && roh.length > 2e3,
      tage: sauberListe(roh, 2e3, o => {
        const datum = o.datum || o.date;
        if (!istTag(datum)) {
          return null;
        }
        const wertRoh = o.wert !== void 0 ? o.wert : o.profit;
        const betragRoh = o.betrag !== void 0 ? o.betrag : o.stake;
        if (wertRoh !== void 0 && wertRoh !== null && !Number.isFinite(Number(wertRoh))) {
          return null;
        }
        if (betragRoh !== void 0 && betragRoh !== null && !Number.isFinite(Number(betragRoh))) {
          return null;
        }
        return {
          datum: datum,
          wert: zahl(wertRoh),
          betrag: zahl(betragRoh),
          offen_anzahl: Math.max(0, Math.round(zahl(o.offen_anzahl))),
          ...o.gewonnen_anzahl !== void 0 && o.gewonnen_anzahl !== null ? {
            gewonnen_anzahl: Math.max(0, Math.round(zahl(o.gewonnen_anzahl)))
          } : {},
          ...o.verloren_anzahl !== void 0 && o.verloren_anzahl !== null ? {
            verloren_anzahl: Math.max(0, Math.round(zahl(o.verloren_anzahl)))
          } : {},
          ...o.rueckfluss !== void 0 && o.rueckfluss !== null ? {
            rueckfluss: zahl(o.rueckfluss)
          } : {},
          ...o.ausgewertet_anzahl !== void 0 && o.ausgewertet_anzahl !== null ? {
            ausgewertet_anzahl: Math.max(0, Math.round(zahl(o.ausgewertet_anzahl)))
          } : {},
          offen_betrag: zahl(o.offen_betrag),
          ausgewertet: !!o.ausgewertet,
          anzahl: Math.max(0, Math.round(zahl(o.anzahl, 1))),
          ...istZeit(o.zeit) ? {
            zeit: o.zeit
          } : {},
          ...o.hinweis ? {
            hinweis: text(o.hinweis, 160)
          } : {}
        };
      })
    };
  }
  if (aktion === "reihe") {
    return {
      gekuerzt: Array.isArray(j.punkte) && j.punkte.length > 2e3,
      punkte: sauberListe(j.punkte, 2e3, o => {
        if (!istTag(o.datum)) {
          return null;
        }
        if (o.wert !== void 0 && o.wert !== null && !Number.isFinite(Number(o.wert))) {
          return null;
        }
        return {
          datum: o.datum,
          wert: zahl(o.wert)
        };
      })
    };
  }
  return {
    gekuerzt: Array.isArray(j.zeilen) && j.zeilen.length > 200,
    zeilen: sauberListe(j.zeilen, 200, o => {
      const z = {};
      let n = 0;
      for (const k of Object.keys(o)) {
        if (!istSchluessel(k)) {
          continue;
        }
        const v = o[k];
        if (v !== null && typeof v === "object") {
          continue;
        }
        if (n++ >= 48) {
          break;
        }
        z[k] = typeof v === "number" && Number.isFinite(v) ? v : typeof v === "boolean" ? v ? "ja" : "nein" : text(v, 80);
      }
      return Object.keys(z).length ? z : null;
    }),
    weiter: !!j.weiter
  };
}

async function datenZettel(program, commonsUser, koerper) {
  return await signTicket({
    d: 1,
    p: program,
    u: commonsUser,
    h: await sha256(koerper),
    exp: Date.now() + 6e4
  }, "zettel");
}

async function textMitDeckel(antwort, maxBytes) {
  if (!antwort.body) {
    return "";
  }
  const leser = antwort.body.getReader();
  const teile = [];
  let gesamt = 0;
  for (;;) {
    const {done: done, value: value} = await leser.read();
    if (done || !value) {
      break;
    }
    gesamt += value.byteLength;
    if (gesamt > maxBytes) {
      try {
        await leser.cancel();
      } catch (_e) {}
      return null;
    }
    teile.push(value);
  }
  const alles = new Uint8Array(gesamt);
  let stelle = 0;
  for (const t of teile) {
    alles.set(t, stelle);
    stelle += t.byteLength;
  }
  return (new TextDecoder).decode(alles);
}

async function lukeRufen(prog, commonsUser, aktion, rest) {
  if (!prog.daten_url) {
    return {
      daten: null,
      fehler: "ohne-adresse"
    };
  }
  const koerper = JSON.stringify({
    aktion: aktion,
    commons_user: commonsUser,
    program: prog.id,
    ts: Date.now(),
    ...rest
  });
  try {
    const sig = await datenSignatur(prog.id, koerper);
    const zettel = await datenZettel(prog.id, commonsUser, koerper);
    const antwort = await fetch(prog.daten_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-commons-signatur": sig,
        "x-commons-zettel": zettel
      },
      body: koerper,
      signal: AbortSignal.timeout(6e3),
      redirect: "manual"
    });
    if (antwort.status === 403) {
      return {
        daten: null,
        fehler: "nicht-verbunden",
        status: 403
      };
    }
    const roh = await textMitDeckel(antwort, 2 * 1024 * 1024);
    if (roh === null) {
      return {
        daten: null,
        fehler: "antwort-zu-gross"
      };
    }
    if (!antwort.ok) {
      let satz = "";
      try {
        const fj = JSON.parse(roh);
        if (fj && typeof fj === "object" && typeof fj.error === "string") {
          satz = text(fj.error, 160);
        }
      } catch (_x) {
        satz = "";
      }
      return {
        daten: null,
        fehler: satz || "antwort-" + antwort.status,
        status: antwort.status
      };
    }
    const sigAntwort = antwort.headers.get("x-commons-signatur") || "";
    if (sigAntwort) {
      const erwartet = await datenSignatur(prog.id, roh);
      if (!gleichSicher(sigAntwort.toLowerCase(), erwartet)) {
        return {
          daten: null,
          fehler: "falsche-unterschrift"
        };
      }
    }
    let j = null;
    try {
      j = JSON.parse(roh);
    } catch (_p) {
      return {
        daten: null,
        fehler: "unlesbar"
      };
    }
    if (!j || typeof j !== "object") {
      return {
        daten: null,
        fehler: "unlesbar"
      };
    }
    return {
      daten: sauberAntwort(prog.id, aktion, j),
      fehler: null
    };
  } catch (e) {
    return {
      daten: null,
      fehler: "nicht-erreichbar",
      ursache: netzUrsache(e)
    };
  }
}

function netzUrsache(e) {
  const name = e && typeof e === "object" ? String(e.name || "") : "";
  const satz = e && typeof e === "object" ? String(e.message || "") : String(e || "");
  if (name === "TimeoutError" || name === "AbortError" || /timed? ?out/i.test(satz)) {
    return "zu-langsam";
  }
  if (/dns|lookup|resolve|name or service not known|no such host|nodename nor servname|getaddrinfo/i.test(satz)) {
    return "adresse-unbekannt";
  }
  if (/certificate|tls|ssl/i.test(satz)) {
    return "zertifikat";
  }
  return "netz";
}

function datenAdresseOk(u) {
  return /^https:\/\/[^\s/?#]+/i.test(u) && !/^https:\/\/(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(u);
}

const PRUEF_KENNUNG = "00000000-0000-4000-8000-000000000000";

const LIEFER_GRUND = {
  liefert: "Liefert. Katalog angekommen und geprüft.",
  "nicht-verbunden": "Erreichbar und Unterschrift angenommen. Dein Konto ist dort nicht verbunden, darum ohne Katalog geprüft.",
  pausiert: "Pausiert: das Supabase-Projekt schläft, seine Adresse gibt es gerade nicht. Der Schlüssel bleibt; nach dem Aufwecken liefert es wieder.",
  "adresse-unbekannt": "Die Adresse gibt es nicht (der Name lässt sich nicht auflösen).",
  "zu-langsam": "Keine Antwort innerhalb von 6 Sekunden.",
  zertifikat: "Das Zertifikat der Adresse ist ungültig.",
  "nicht-erreichbar": "Nicht erreichbar.",
  abgelehnt: "Die Luke lehnt COMMONSs Unterschrift ab (Schlüssel fehlt dort oder ist falsch).",
  "falsche-unterschrift": "Die Antwort trägt eine falsche Unterschrift und wird nicht angezeigt.",
  unlesbar: "Die Antwort ist kein gültiges JSON.",
  "antwort-zu-gross": "Die Antwort ist größer als 2 MB.",
  "fehler-im-programm": "Die Luke meldet einen Fehler.",
  "ohne-adresse": "Keine Daten-Adresse eingetragen.",
  "ohne-katalog": "Antwort kam, aber ohne Katalog."
};

async function lieferstand(me, g) {
  const wer = g.besitzer === me.id || g.eingebaut ? me.id : PRUEF_KENNUNG;
  const kopf = {
    program: g.id,
    name: g.name || g.id,
    kurz: g.kurz || null,
    farbe: g.farbe || null,
    laeuft: !!g.freigegeben,
    eingebaut: !!g.eingebaut,
    adresse_da: !!g.daten_url,
    geprueft_am: (new Date).toISOString()
  };
  if (!g.daten_url) {
    return {
      ...kopf,
      ok: false,
      grund: "ohne-adresse",
      text: LIEFER_GRUND["ohne-adresse"],
      ms: null
    };
  }
  const t0 = Date.now();
  const r = await lukeRufen({
    id: g.id,
    daten_url: g.daten_url
  }, wer, "katalog", {});
  const ms = Date.now() - t0;
  let grund = "liefert";
  let satz = "";
  if (r.fehler === "nicht-verbunden") {
    grund = "nicht-verbunden";
  } else if (r.fehler === "nicht-erreichbar") {
    const u = r.ursache || "netz";
    let host = "";
    try {
      host = new URL(g.daten_url).hostname;
    } catch (_e) {
      host = "";
    }
    grund = u === "adresse-unbekannt" && /\.supabase\.co$/i.test(host) ? "pausiert" : u === "netz" ? "nicht-erreichbar" : u;
  } else if (r.fehler === "falsche-unterschrift" || r.fehler === "unlesbar" || r.fehler === "antwort-zu-gross") {
    grund = r.fehler;
  } else if (r.fehler) {
    grund = r.status === 401 ? "abgelehnt" : "fehler-im-programm";
    if (!/^antwort-\d+$/.test(r.fehler)) {
      satz = text(r.fehler, 160);
    }
  } else if (!r.daten || !r.daten.katalog) {
    grund = "ohne-katalog";
  }
  const ok2 = grund === "liefert" || grund === "nicht-verbunden";
  const kat = ok2 && r.daten ? r.daten.katalog : void 0;
  const anzahl = x => Array.isArray(x) ? x.length : 0;
  return {
    ...kopf,
    ok: ok2,
    grund: grund,
    text: LIEFER_GRUND[grund] || LIEFER_GRUND["fehler-im-programm"],
    ...satz ? {
      satz: satz
    } : {},
    ...r.status ? {
      status: r.status
    } : {},
    ms: ms,
    ...kat ? {
      katalog: {
        name: kat.name,
        fassung: kat.fassung,
        einheit: kat.einheit,
        kennzahlen: anzahl(kat.kennzahlen),
        reihen: anzahl(kat.reihen),
        listen: anzahl(kat.listen),
        filter: anzahl(kat.filter),
        modi: anzahl(kat.modi),
        kalender: !!kat.kalender,
        ...kat.logo ? {
          logo: kat.logo
        } : {},
        ...kat.logo_bild ? {
          logo_bild: kat.logo_bild
        } : {}
      }
    } : {}
  };
}

async function poke(userId, payload) {
  try {
    const url = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "") + "/realtime/v1/api/broadcast";
    const key = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: "Bearer " + key
      },
      body: JSON.stringify({
        messages: [ {
          topic: "u-" + userId,
          event: "poke",
          payload: payload
        } ]
      })
    });
  } catch (_e) {}
}

async function ringLoop(callId, callee, callerName, callerId = "") {
  const rounds = Math.floor(RING_SECONDS * 1e3 / RING_INTERVAL_MS);
  for (let i = 0; i < rounds; i++) {
    const {data: call} = await db.from("commons_calls").select("status").eq("id", callId).maybeSingle();
    if (!call || call.status !== "ringing") {
      if (call && (call.status === "accepted" || call.status === "declined")) {
        await sendPush(callee, {
          t: "call-cancel",
          callId: callId,
          missed: false
        }, {
          ttl: 60,
          urgency: "high"
        });
      }
      return;
    }
    await sendPush(callee, {
      t: "call",
      callId: callId,
      fromName: callerName,
      fromId: callerId,
      seq: i
    }, {
      ttl: 45,
      urgency: "high"
    });
    await new Promise(r => setTimeout(r, RING_INTERVAL_MS));
  }
  const {data: fin} = await db.from("commons_calls").select("status").eq("id", callId).maybeSingle();
  if (fin && fin.status === "ringing") {
    const {data: umgestellt} = await db.from("commons_calls").update({
      status: "missed",
      ended_at: (new Date).toISOString(),
      secret: ""
    }).eq("id", callId).eq("status", "ringing").select("id");
    if (umgestellt && umgestellt.length) {
      await sendPush(callee, {
        t: "call-cancel",
        callId: callId,
        missed: true,
        fromName: callerName
      }, {
        ttl: 3600
      });
      await poke(callee, {
        t: "call-cancel",
        call: {
          id: callId
        }
      });
    }
  }
}

function background(p) {
  const rt = globalThis.EdgeRuntime;
  if (rt && rt.waitUntil) {
    rt.waitUntil(p);
  } else {
    p.catch(() => {});
  }
}

async function attachNames(mails) {
  const ids = new Set;
  for (const m of mails) {
    if (m.from_user) {
      ids.add(m.from_user);
    }
    if (m.to_user) {
      ids.add(m.to_user);
    }
  }
  if (!ids.size) {
    return mails;
  }
  const {data: profs} = await db.from("commons_profiles").select(PROFILE_COLS).in("id", Array.from(ids));
  const map = new Map((profs || []).map(p => [ p.id, p ]));
  return mails.map(m => {
    const f = map.get(m.from_user);
    const t = map.get(m.to_user);
    return {
      ...m,
      from_name: f ? f.name : "",
      from_addr: f ? f.handle + "@" + MAIL_DOMAIN : "",
      to_name: t ? t.name : "",
      to_addr: m.to_addr || (t ? t.handle + "@" + MAIL_DOMAIN : "")
    };
  });
}

const LIMIT = {
  name: 60,
  subject: 200,
  mailBody: 2e4,
  chatBody: 2e3,
  anhangB64: 14e5,
  tonDauer: 7200,
  stickerB64: 4e5
};

const CHAT_COLS = "id,from_user,to_user,body,created_at,read_at,delivered_at,art,anhang_typ,anhang_groesse,anhang_dauer,antwort_auf,weitergeleitet,angepinnt_at,angepinnt_von,del_sender,del_recipient,geloescht_at,geloescht_von";

function darfIchSehen(m, meId) {
  if (m.from_user === meId && m.del_sender === true) {
    return false;
  }
  if (m.to_user === meId && m.del_recipient === true) {
    return false;
  }
  return true;
}

function paarFilter(a, b) {
  return "and(from_user.eq." + a + ",to_user.eq." + b + "),and(from_user.eq." + b + ",to_user.eq." + a + ")";
}

async function programmAusSchluessel(cid, data, meId) {
  const kennung = String(data.programm_kennung || "");
  if (!kennung) {
    return "Diesem Schlüssel fehlt die Programm-Kennung.";
  }
  const {error: pErr} = await db.from("commons_programs").upsert({
    id: kennung,
    name: data.name,
    url: "",
    daten_url: data.daten_url,
    eingebaut: false,
    freigegeben: true,
    koppelbar: false,
    besitzer: data.besitzer,
    aus_client: cid
  }, {
    onConflict: "id"
  });
  if (pErr) {
    console.error("programm-anlegen", pErr.code, String(pErr.message || "").slice(0, 200));
    return "Das Programm konnte nicht angelegt werden. Bitte gleich noch einmal.";
  }
  const r = await lukeRufen({
    id: kennung,
    daten_url: data.daten_url ?? null
  }, meId, "katalog", {});
  const kat = r.daten && r.daten.katalog;
  if (kat) {
    await db.from("commons_programs").update({
      name: String(kat.name || data.name).slice(0, 40),
      einheit: String(kat.einheit || "Einträge").slice(0, 30),
      kurz: String(kat.name || kennung).replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "PR",
      art: "allgemein",
      katalog: {
        ...kat,
        filter: (kat.filter || []).map(f => {
          const o = f;
          return {
            schluessel: o.schluessel,
            name: o.name,
            art: o.art
          };
        })
      },
      katalog_am: (new Date).toISOString()
    }).eq("id", kennung);
  }
  return null;
}

function paarSortiert(x, y) {
  return x < y ? [ x, y ] : [ y, x ];
}

async function teilenAktiv(x, y) {
  if (x === y) {
    return false;
  }
  const [a, b] = paarSortiert(x, y);
  const {data: data} = await db.from("commons_kalender_teilen").select("stand").eq("a", a).eq("b", b).maybeSingle();
  return !!data && data.stand === "aktiv";
}

async function teilenPartner(meId) {
  const {data: data} = await db.from("commons_kalender_teilen").select("a, b").eq("stand", "aktiv").or("a.eq." + meId + ",b.eq." + meId);
  return (data || []).map(r => r.a === meId ? r.b : r.a);
}

function tagZuZahl(t) {
  return Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1, Number(t.slice(8, 10)));
}

function zahlZuTag(ms) {
  const d = new Date(ms);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}

const EIN_TAG = 864e5;

function reiheTage(anfang, wdh, bis, von, endeZeitraum) {
  if (wdh === "nie") {
    return anfang >= von && anfang <= endeZeitraum ? [ anfang ] : [];
  }
  const raus = [];
  const grenze = bis && bis < endeZeitraum ? bis : endeZeitraum;
  if (anfang > grenze) {
    return raus;
  }
  const MAX = 400;
  if (wdh === "taeglich" || wdh === "woechentlich" || wdh === "zweiwoechentlich") {
    const schritt = wdh === "taeglich" ? 1 : wdh === "woechentlich" ? 7 : 14;
    const a = tagZuZahl(anfang);
    const g = tagZuZahl(grenze);
    const v = tagZuZahl(von);
    let n = 0;
    if (v > a) {
      n = Math.ceil((v - a) / (schritt * EIN_TAG));
    }
    for (let i = 0; i < MAX; i++) {
      const ms = a + (n + i) * schritt * EIN_TAG;
      if (ms > g) {
        break;
      }
      raus.push(zahlZuTag(ms));
    }
    return raus;
  }
  const jahrA = Number(anfang.slice(0, 4));
  const monA = Number(anfang.slice(5, 7));
  const tagA = Number(anfang.slice(8, 10));
  if (wdh === "monatlich") {
    const vonJ = Number(von.slice(0, 4));
    const vonM = Number(von.slice(5, 7));
    let k = (vonJ - jahrA) * 12 + (vonM - monA);
    if (k < 0) {
      k = 0;
    }
    for (let i = 0; i < MAX; i++) {
      const gesamt = monA - 1 + k + i;
      const j = jahrA + Math.floor(gesamt / 12);
      const m = gesamt % 12 + 1;
      const letzter = new Date(Date.UTC(j, m, 0)).getUTCDate();
      if (tagA > letzter) {
        continue;
      }
      const t = j + "-" + String(m).padStart(2, "0") + "-" + String(tagA).padStart(2, "0");
      if (t > grenze) {
        break;
      }
      if (t >= von) {
        raus.push(t);
      }
    }
    return raus;
  }
  if (wdh === "jaehrlich") {
    const vonJ = Number(von.slice(0, 4));
    let j = Math.max(jahrA, vonJ);
    for (let i = 0; i < MAX && j <= Number(grenze.slice(0, 4)); i++, j++) {
      const letzter = new Date(Date.UTC(j, monA, 0)).getUTCDate();
      if (tagA > letzter) {
        continue;
      }
      const t = j + "-" + String(monA).padStart(2, "0") + "-" + String(tagA).padStart(2, "0");
      if (t > grenze) {
        break;
      }
      if (t >= von) {
        raus.push(t);
      }
    }
    return raus;
  }
  return raus;
}

async function nachrichtVonMir(mid, meId) {
  if (!UUID_MUSTER.test(mid)) {
    return null;
  }
  const {data: data} = await db.from("commons_chat_messages").select("id,from_user,to_user,angepinnt_at").eq("id", mid).maybeSingle();
  if (!data) {
    return null;
  }
  if (data.from_user !== meId && data.to_user !== meId) {
    return null;
  }
  return data;
}

async function zugestelltMarkieren(wer, von) {
  let q = db.from("commons_chat_messages").update({
    delivered_at: (new Date).toISOString()
  }).eq("to_user", wer).is("delivered_at", null);
  if (von) {
    q = q.eq("from_user", von);
  }
  try {
    await q;
  } catch (_e) {}
}

function reaktionOk(z) {
  if (!z || z.length > 8) {
    return false;
  }
  return !/[\u0000-\u001f\u007f]/.test(z);
}

const ARTEN_CHAT = new Set([ "text", "foto", "ton", "sticker" ]);

const ARTEN_ANHANG = new Set([ "foto", "ton", "datei" ]);

const TYPEN_FOTO = new Set([ "image/jpeg", "image/png", "image/webp", "image/gif" ]);

const TYPEN_TON = new Set([ "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac" ]);

const TYPEN_POST_TON = new Set([ ...TYPEN_TON, "audio/wav", "audio/x-wav", "audio/x-m4a", "audio/flac" ]);

const MIME_MUSTER = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,62}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,98}$/;

const TYPEN_AKTIV = new Set([ "text/html", "application/xhtml+xml", "image/svg+xml", "text/xml", "application/xml", "text/javascript", "application/javascript", "application/ecmascript", "text/ecmascript", "application/x-javascript", "text/x-javascript", "text/xsl", "application/xslt+xml" ]);

function anhangTypPost(art, roh) {
  const t = roh.split(";")[0].trim().toLowerCase();
  if (art === "foto") {
    return TYPEN_FOTO.has(t) ? t : null;
  }
  if (art === "ton") {
    return TYPEN_POST_TON.has(t) ? t : null;
  }
  if (!t) {
    return "application/octet-stream";
  }
  if (!MIME_MUSTER.test(t)) {
    return null;
  }
  if (TYPEN_AKTIV.has(t) || /\+xml$/.test(t) || /script/.test(t)) {
    return "application/octet-stream";
  }
  return t;
}

function anhangNamePost(roh) {
  return String(roh || "").replace(/[\x00-\x1f\x7f/\\]/g, "_").trim().slice(0, 160);
}

const TYPEN_STICKER = new Set([ "image/png", "image/webp", "image/gif" ]);

const STICKER_MAX = 60;

const TUER_STAND = "94c438c183a12e1c";

const TUER_AKTIONEN = [ "admin_client_freigeben", "admin_clients", "admin_code_neu", "admin_daten_schluessel", "admin_daten_url_set", "admin_hilfe_abbrechen", "admin_hilfe_ablehnen", "admin_hilfe_liste", "admin_hilfe_offen", "admin_konto_loeschen", "admin_konto_setzen", "admin_konto_vorschau", "admin_overview", "admin_program_set", "admin_programm_schluessel", "admin_verify", "admin_zugang_setzen", "admin_zweifaktor_zuruecksetzen", "anordnung_lesen", "anordnung_speichern", "call_active", "call_answer", "call_decline", "call_end", "call_start", "chat_anhang", "chat_anpinnen", "chat_gemeinsam", "chat_list", "chat_loeschen", "chat_reaktion", "chat_send", "chat_stern", "chat_sterne_liste", "chat_thread", "chat_zugestellt", "client_authorize", "client_create", "client_daten_url_setzen", "client_delete", "client_info", "client_list", "client_token", "confirm_account", "csp_meldung", "daten_pruefen", "draft_save", "einstellungen_lesen", "einstellungen_speichern", "faktor_bestaetigen", "faktor_frage", "faktor_freigabe", "find_user", "freigabe_aus", "freigabe_einrichten", "freigabe_entscheiden", "freigabe_offen", "gas_angebot", "gas_tanken", "geraet_abmelden", "geraet_haupt", "geraet_haupt_weg", "geraete_abmelden", "geraete_liste", "ice_server", "kalender_teilen_anfragen", "kalender_teilen_antworten", "kalender_teilen_beenden", "kalender_teilen_liste", "link_check", "link_code", "link_request", "login", "login_2fa", "login_freigabe", "logout", "luke_stand", "mail_alle_gelesen", "mail_anhang", "mail_delete", "mail_get", "mail_list", "mail_ordner_leeren", "mail_send", "mail_stern", "me", "new_code", "oeffentlich_aendern", "oeffentlich_anlegen", "oeffentlich_anordnen", "oeffentlich_daten", "oeffentlich_info", "oeffentlich_liste", "oeffentlich_loeschen", "oeffentlich_wiederherstellen", "passkey_anlegen", "passkey_frage", "passkey_weg", "ping", "profil_bild", "profil_bild_setzen", "profilbild_abgleich_liste", "profilbild_abgleich_setzen", "program_ticket", "programm_daten", "programm_daten_buendel", "programm_fremddaten", "programm_kopplung", "programm_profilbild", "programs_list", "protokoll_meine", "push_subscribe", "push_test", "push_unsubscribe", "register", "sticker_hoch", "sticker_holen", "sticker_liste", "sticker_weg", "termin_delete", "termin_erledigt", "termin_save", "termine_list", "ticket_check", "update_name", "vapid", "wallet_adresse_meine", "wallet_adresse_setzen", "wallet_adresse_suchen", "wallet_adresse_weg", "wallet_frei_senden", "wallet_tresor_holen", "wallet_tresor_loeschen", "wallet_tresor_sichern", "wallet_tresor_stand", "wallet_vorstrecker_entstopfen", "wallet_vorstrecker_schalter", "wallet_vorstrecker_stand", "zweifaktor_aus", "zweifaktor_bestaetigen", "zweifaktor_reserve_neu", "zweifaktor_stand", "zweifaktor_start", "zweifaktor_wahl" ];

const UUID_MUSTER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class VorstreckerAbsage extends Error {}

function absageText(e, sonst) {
  return e instanceof VorstreckerAbsage ? e.message : sonst;
}

function innererText(e) {
  return String(e?.message || e || "").slice(0, 300);
}

function gasKetten() {
  const v = (n, s) => Deno.env.get(n) ?? s;
  return {
    sepolia: {
      id: "sepolia",
      chainId: 11155111,
      echt: false,
      rpc: v("RPC_SEPOLIA", "https://ethereum-sepolia-rpc.publicnode.com"),
      usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      stellen: 6
    },
    eth: {
      id: "eth",
      chainId: 1,
      echt: true,
      rpc: v("RPC_ETH", "https://ethereum-rpc.publicnode.com"),
      usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      stellen: 6
    },
    base: {
      id: "base",
      chainId: 8453,
      echt: true,
      rpc: v("RPC_BASE", "https://base-rpc.publicnode.com"),
      usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      stellen: 6
    },
    arbitrum: {
      id: "arbitrum",
      chainId: 42161,
      echt: true,
      rpc: v("RPC_ARBITRUM", "https://arbitrum-one-rpc.publicnode.com"),
      usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      stellen: 6
    },
    polygon: {
      id: "polygon",
      chainId: 137,
      echt: true,
      rpc: v("RPC_POLYGON", "https://polygon-bor-rpc.publicnode.com"),
      usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
      stellen: 6
    }
  };
}

const GAS_FUER_TRANSFER = 90000n;

const GAS_PRO_TAG = 5;

function kettenListe(roh) {
  return new Set(roh.toLowerCase().split(",").map(x => x.trim()).filter(Boolean));
}

function vorstreckerKetteErlaubt(k) {
  if (!k.echt) {
    return true;
  }
  return kettenListe(Deno.env.get("COMMONS_RELAYER_MAINNET") ?? "").has(k.id);
}

function freiKetten() {
  return kettenListe(Deno.env.get("COMMONS_RELAYER_FREI") ?? "sepolia");
}

function freiErlaubt(k) {
  return vorstreckerKetteErlaubt(k) && freiKetten().has(k.id);
}

const GAS_WEI_MAX_VORGABE = {
  sepolia: 5n * 10n ** 16n,
  eth: 10n ** 16n,
  base: 3n * 10n ** 14n,
  arbitrum: 3n * 10n ** 14n,
  polygon: 3n * 10n ** 17n
};

const GASPREIS_MAX_VORGABE = {
  sepolia: 500n * 10n ** 9n,
  eth: 150n * 10n ** 9n,
  base: 5n * 10n ** 9n,
  arbitrum: 5n * 10n ** 9n,
  polygon: 3000n * 10n ** 9n
};

function gasWeiMax(k) {
  const roh = (Deno.env.get("GAS_WEI_MAX_" + k.id.toUpperCase()) ?? "").trim();
  return /^\d{1,30}$/.test(roh) ? BigInt(roh) : GAS_WEI_MAX_VORGABE[k.id] ?? 0n;
}

function gasPreisMax(k) {
  const roh = (Deno.env.get("GASPREIS_MAX_" + k.id.toUpperCase()) ?? "").trim();
  return /^\d{1,24}$/.test(roh) ? BigInt(roh) : GASPREIS_MAX_VORGABE[k.id] ?? 0n;
}

function kettenBudget(k) {
  const roh = (Deno.env.get("COMMONS_RELAYER_BUDGET_" + k.id.toUpperCase()) ?? "").trim();
  if (/^\d{1,30}$/.test(roh)) {
    return roh;
  }
  return ((gasWeiMax(k) + 141000n * gasPreisMax(k)) * 25n).toString();
}

const RPC_GEDULD_MS = 6e3;

async function rpc(url, methode, params, ms = RPC_GEDULD_MS) {
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: methode,
      params: params
    }),
    signal: AbortSignal.timeout(ms)
  });
  if (!r.ok) {
    throw new Error("Knoten antwortet mit HTTP " + r.status);
  }
  const j = await r.json().catch(() => null);
  if (!j || typeof j !== "object" || Array.isArray(j)) {
    throw new Error("Knoten hat Unlesbares geschickt");
  }
  if (j.error) {
    const e = j.error;
    const f = new Error(String(e && e.message || "Knoten hat abgelehnt").slice(0, 300));
    f.name = "KnotenAbsage";
    throw f;
  }
  if (!("result" in j)) {
    throw new Error("Knoten hat keine Antwort geschickt");
  }
  return j.result;
}

function hexZuBig(h) {
  const t = String(h ?? "");
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(t)) {
    throw new Error("Knoten hat keine Zahl geschickt");
  }
  return BigInt(t);
}

async function relayerAdresse() {
  const k = Deno.env.get("COMMONS_RELAYER_KEY") ?? "";
  if (!/^(0x)?[0-9a-fA-F]{64}$/.test(k)) {
    return null;
  }
  const {secp256k1: secp256k1} = await (import("npm:@noble/curves@1.9.2/secp256k1"));
  const {keccak_256: keccak_256} = await (import("npm:@noble/hashes@1.8.0/sha3"));
  const roh = k.replace(/^0x/, "");
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(roh.substr(i * 2, 2), 16);
  }
  const pub2 = secp256k1.getPublicKey(bytes, false);
  const h = keccak_256(pub2.slice(1));
  return "0x" + Array.from(h.slice(-20)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function wort(x) {
  if (typeof x === "bigint") {
    if (x < 0n || x >= 1n << 256n) {
      throw new VorstreckerAbsage("Eine Zahl im Zettel liegt außerhalb des Erlaubten.");
    }
    return x.toString(16).padStart(64, "0");
  }
  const t = String(x).replace(/^0x/, "").toLowerCase();
  if (!/^[0-9a-f]{0,64}$/.test(t)) {
    throw new VorstreckerAbsage("Ein Feld im Zettel hat eine unbekannte Form.");
  }
  return t.padStart(64, "0");
}

const USDC_DOMAENEN = {
  eth: [ "06c37168a7db5138defc7866392bb87a741f9b3d104deb5094588ce041cae335" ],
  sepolia: [ "b90e5057db141a932946e64d09ccb7ffc9b00bd79fec26f698d29af0c83320a6", "21572a2ca85c29b13d68a822f9f45dd22a49c3db1b29487b75303d0f3f5a9f88" ],
  base: [ "02fa7265e7c5d81118673727957699e4d68f74cd74b7db77da710fe8a2c7834f", "e824be45ff6ee69e5f9486cef877c2a7f3c987b25b91038a372bb1c70646a3d7" ],
  arbitrum: [ "08d11903f8419e68b1b8721bcbe2e9fc68569122a77ef18c216f10b3b5112c78", "2ad4239360862dd5b1ace597e07f9d160a3e500f580c1165ff1b6a82132b56a4" ],
  polygon: [ "caa2ce1a5703ccbe253a34eb3166df60a705c561b44b192061e28f2a985be2ca", "24d572659a76447474603b09f801bdc9b9b58f4805b1f4b40bfac1395fa350d1" ]
};

const domainSpeicher = new Map;

async function domainKennung(k) {
  const schon = domainSpeicher.get(k.id);
  if (schon) {
    return schon;
  }
  const r = await rpc(k.rpc, "eth_call", [ {
    to: k.usdc,
    data: "0x3644e515"
  }, "latest" ]);
  const t = String(r || "").replace(/^0x/, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(t)) {
    throw new VorstreckerAbsage("Dieser Token kennt keine Unterschriften nach EIP-3009.");
  }
  if ((USDC_DOMAENEN[k.id] || []).indexOf(t) < 0) {
    console.warn("vorstrecker: DOMAIN_SEPARATOR passt nicht", k.id);
    throw new VorstreckerAbsage("Der Knoten dieser Kette meldet eine unbekannte Unterschriftenwelt. COMMONS nimmt nichts an.");
  }
  domainSpeicher.set(k.id, t);
  return t;
}

const UINT_MUSTER = /^\d{1,78}$/;

const HEX32_MUSTER = /^0x[0-9a-fA-F]{64}$/;

const SECP_N_HALB = 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0n;

function zettelFormFehler(z, pufferSek = 120) {
  for (const f of [ "value", "validAfter", "validBefore" ]) {
    const t = String(z[f] ?? "");
    if (!UINT_MUSTER.test(t) || BigInt(t) >= 1n << 256n) {
      return "Der Zettel hat ein unbrauchbares Feld (" + f + ").";
    }
  }
  const v = Number(z.v);
  if (v !== 27 && v !== 28) {
    return "Die Unterschrift hat eine unbekannte Form.";
  }
  if (!HEX32_MUSTER.test(String(z.r || "")) || !HEX32_MUSTER.test(String(z.s || ""))) {
    return "Die Unterschrift hat eine unbekannte Form.";
  }
  const s = BigInt(String(z.s));
  if (BigInt(String(z.r)) === 0n || s === 0n || s > SECP_N_HALB) {
    return "Die Unterschrift hat eine unbekannte Form.";
  }
  const jetzt = BigInt(Math.floor(Date.now() / 1e3));
  if (BigInt(String(z.validAfter)) >= jetzt) {
    return "Der Zettel gilt noch nicht.";
  }
  if (BigInt(String(z.validBefore)) <= jetzt + BigInt(pufferSek)) {
    return "Der Zettel ist abgelaufen oder läuft gleich ab. Bitte noch einmal.";
  }
  return null;
}

async function zettelPruefen(k, z) {
  const {keccak_256: keccak_256} = await (import("npm:@noble/hashes@1.8.0/sha3"));
  const {secp256k1: secp256k1} = await (import("npm:@noble/curves@1.9.2/secp256k1"));
  const TYPEHASH = "7c7c6cdb67a18743f49ec6fa9b35f50d52ed05cbed4cc592e13b44501c1a2267";
  const dom = await domainKennung(k);
  const struktur = TYPEHASH + wort(String(z.from)) + wort(String(z.to)) + wort(BigInt(String(z.value))) + wort(BigInt(String(z.validAfter))) + wort(BigInt(String(z.validBefore))) + wort(String(z.nonce));
  const ausHex = h => {
    const t = h.replace(/^0x/, "");
    const o = new Uint8Array(t.length / 2);
    for (let i = 0; i < o.length; i++) {
      o[i] = parseInt(t.substr(i * 2, 2), 16);
    }
    return o;
  };
  const zuHex = b => Array.from(b).map(x => x.toString(16).padStart(2, "0")).join("");
  const sh = keccak_256(ausHex(struktur));
  const voll = new Uint8Array(2 + 32 + 32);
  voll[0] = 25;
  voll[1] = 1;
  voll.set(ausHex(dom), 2);
  voll.set(sh, 34);
  const digest = keccak_256(voll);
  const v = Number(z.v);
  if (v !== 27 && v !== 28) {
    throw new VorstreckerAbsage("Die Unterschrift hat eine unbekannte Form.");
  }
  const sig = new secp256k1.Signature(BigInt("0x" + wort(String(z.r))), BigInt("0x" + wort(String(z.s)))).addRecoveryBit(v - 27);
  if (sig.hasHighS()) {
    throw new VorstreckerAbsage("Die Unterschrift hat eine unbekannte Form.");
  }
  const pub2 = sig.recoverPublicKey(digest).toRawBytes(false);
  return "0x" + zuHex(keccak_256(pub2.slice(1)).slice(-20));
}

async function usdcLesen(k, daten) {
  const r = await rpc(k.rpc, "eth_call", [ {
    to: k.usdc,
    data: daten
  }, "latest" ]);
  const t = String(r || "").replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(t)) {
    throw new Error("Token hat unerwartet geantwortet");
  }
  return BigInt("0x" + t);
}

async function zettelDeckung(k, z) {
  const [stand, benutzt] = await Promise.all([ usdcLesen(k, "0x70a08231" + wort(String(z.from))), usdcLesen(k, "0xe94a0102" + wort(String(z.from)) + wort(String(z.nonce))) ]);
  if (benutzt !== 0n) {
    return "Dieser Zettel wurde schon benutzt oder zurückgezogen.";
  }
  if (stand < BigInt(String(z.value))) {
    return "Auf der Adresse liegt nicht genug USDC.";
  }
  return null;
}

function zettelDaten(z) {
  return "0xe3ee160e" + wort(String(z.from)) + wort(String(z.to)) + wort(BigInt(String(z.value))) + wort(BigInt(String(z.validAfter))) + wort(BigInt(String(z.validBefore))) + wort(String(z.nonce)) + wort(BigInt(Number(z.v))) + wort(String(z.r)) + wort(String(z.s));
}

function vormerkFehler(err) {
  const m = String(err && err.message || "");
  if (err && String(err.code) === "23505") {
    return fail("Dieser Zettel wurde schon eingereicht.");
  }
  if (/commons_deckel_mensch/.test(m)) {
    return fail("Heute wurde für dich schon " + GAS_PRO_TAG + " Mal Gas vorgestreckt. Morgen wieder.");
  }
  if (/commons_deckel_kette/.test(m)) {
    return fail("Der Vorstrecker hat sein Tagesbudget auf dieser Kette erreicht. Morgen wieder.", 503);
  }
  return fail("Das ließ sich nicht vormerken.", 503);
}

async function vorstreckerAus(k) {
  const {data: data, error: error} = await db.from("commons_relayer_sperre").select("aus").eq("kette", k.id).maybeSingle();
  if (error) {
    return true;
  }
  return !!(data && data.aus);
}

const ANFRAGE_MS = 12e4;

const SENDE_MS = 4 * RPC_GEDULD_MS + 4e3;

const SPERRE_SEK = 110;

const SPERRE_PUFFER_MS = 8e3;

const SPERRE_WARTEN_MS = 15e3;

class SendungUnklar extends Error {
  hash;
  constructor(hash, ursache) {
    super("Ausgang der Sendung unklar: " + innererText(ursache));
    this.hash = hash;
  }
}

async function unterSperre(k, frist, arbeit, trotzAus = false) {
  const von = await relayerAdresse();
  if (!von) {
    throw new VorstreckerAbsage("Die Vorstreckerwallet ist nicht eingerichtet.");
  }
  const inhaber = crypto.randomUUID();
  let gemerkt = -1n;
  let genommenUm = 0;
  const aufgeben = Math.min(Date.now() + SPERRE_WARTEN_MS, frist - SENDE_MS);
  for (;;) {
    const vor = Date.now();
    const {data: data, error: error} = await db.rpc("commons_relayer_sperre_nehmen", {
      p_kette: k.id,
      p_inhaber: inhaber,
      p_sekunden: SPERRE_SEK,
      p_trotz_aus: trotzAus
    });
    if (error) {
      if (/commons_relayer_aus/.test(String(error.message || ""))) {
        throw new VorstreckerAbsage("Der Vorstrecker ist auf dieser Kette abgeschaltet.");
      }
      throw new VorstreckerAbsage("Die Sperre der Vorstreckerwallet ist nicht erreichbar. Es wurde nichts gesendet.");
    }
    if (data !== null && data !== void 0) {
      gemerkt = BigInt(String(data));
      genommenUm = vor;
      break;
    }
    if (Date.now() > aufgeben) {
      throw new VorstreckerAbsage("Die Vorstreckerwallet ist gerade beschäftigt. Es wurde nichts gesendet. Bitte gleich noch einmal.");
    }
    await sleep(700);
  }
  const fensterEnde = Math.min(frist, genommenUm + SPERRE_SEK * 1e3 - SPERRE_PUFFER_MS);
  let halt = null;
  const merken = async (nonce, genau) => {
    const {data: gut, error: error} = await db.rpc("commons_relayer_nonce_merken", {
      p_kette: k.id,
      p_inhaber: inhaber,
      p_nonce: Number(nonce),
      p_genau: genau
    });
    if (error || gut !== true) {
      console.warn("vorstrecker: Sperre während der Sendung verloren", k.id);
      halt = "Die Sperre der Vorstreckerwallet ist abgelaufen. Es wurde nichts weiter gesendet.";
      return false;
    }
    return true;
  };
  const f = {
    senden: async (an, wert, daten, gasLimit, wahl = {}) => {
      if (halt) {
        throw new VorstreckerAbsage(halt);
      }
      if (fensterEnde - Date.now() < SENDE_MS) {
        throw new VorstreckerAbsage("Für eine sichere Sendung reicht die Zeit dieser Anfrage nicht mehr. Es wurde nichts gesendet.");
      }
      let nonce;
      if (wahl.nonce !== void 0) {
        nonce = wahl.nonce;
      } else {
        const kn = hexZuBig(await rpc(k.rpc, "eth_getTransactionCount", [ von, "pending" ]));
        nonce = gemerkt > kn ? gemerkt : kn;
      }
      let vergeben = "";
      let hash;
      try {
        hash = await relayerSenden(k, an, wert, daten, gasLimit, nonce, {
          ...wahl,
          vorher: async h => {
            vergeben = h;
            if (wahl.vorher) {
              await wahl.vorher(h);
            }
          }
        });
      } catch (e) {
        if (vergeben && !(e instanceof VorstreckerAbsage) && e?.name !== "KnotenAbsage") {
          halt = "Der Ausgang der letzten Sendung ist unklar. Es wurde nichts weiter gesendet.";
          throw new SendungUnklar(vergeben, e);
        }
        throw e;
      }
      await merken(nonce, false);
      if (nonce + 1n > gemerkt) {
        gemerkt = nonce + 1n;
      }
      return hash;
    },
    merkeGenau: async nonce => {
      if (!await merken(nonce, true)) {
        throw new VorstreckerAbsage("Die Sperre der Vorstreckerwallet ist abgelaufen. Die Nummer wurde nicht nachgezogen.");
      }
      gemerkt = nonce + 1n;
    },
    gemerkt: () => gemerkt,
    ende: () => fensterEnde
  };
  try {
    return await arbeit(f);
  } finally {
    try {
      await db.rpc("commons_relayer_sperre_lassen", {
        p_kette: k.id,
        p_inhaber: inhaber
      });
    } catch (_e) {}
  }
}

const QUITTUNG_MS = {
  sepolia: 36e3,
  eth: 36e3,
  polygon: 25e3,
  base: 2e4,
  arbitrum: 15e3
};

async function quittungAbwarten(k, hash, bis) {
  const ende = Math.min(Date.now() + (QUITTUNG_MS[k.id] ?? 3e4), bis);
  const takt = k.id === "eth" || k.id === "sepolia" ? 3e3 : 1e3;
  for (;;) {
    const rest = ende - Date.now();
    if (rest < 1e3) {
      return null;
    }
    const q = await rpc(k.rpc, "eth_getTransactionReceipt", [ hash ], Math.min(4e3, rest)).catch(() => null);
    if (q && typeof q === "object" && q.blockNumber) {
      return q;
    }
    const warte = Math.min(takt, ende - Date.now());
    if (warte <= 0) {
      return null;
    }
    await sleep(warte);
  }
}

async function quittungJetzt(k, hash) {
  const q = await rpc(k.rpc, "eth_getTransactionReceipt", [ hash ]);
  return q && typeof q === "object" && q.blockNumber ? q : null;
}

const TRANSFER_THEMA = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

function usdcTransfers(q, k) {
  if (String(q.status) !== "0x1") {
    return [];
  }
  const aus = [];
  for (const l of q.logs || []) {
    if (String(l.address || "").toLowerCase() !== k.usdc.toLowerCase()) {
      continue;
    }
    const t = (l.topics || []).map(x => String(x).toLowerCase());
    if (t.length !== 3 || t[0] !== TRANSFER_THEMA) {
      continue;
    }
    if (!/^0x0{24}[0-9a-f]{40}$/.test(t[1]) || !/^0x0{24}[0-9a-f]{40}$/.test(t[2])) {
      continue;
    }
    let betrag;
    try {
      betrag = hexZuBig(l.data);
    } catch (_e) {
      continue;
    }
    aus.push({
      von: "0x" + t[1].slice(-40),
      an: "0x" + t[2].slice(-40),
      betrag: betrag
    });
  }
  return aus;
}

function transferImBeleg(q, k, von, an, mind) {
  const v = von.toLowerCase(), a = an.toLowerCase();
  return usdcTransfers(q, k).some(t => t.von === v && t.an === a && t.betrag >= mind);
}

async function sendenMitKennung(f, zeileId, spalte, an, wert, daten, gasLimit) {
  let vorgemerkt = "";
  try {
    return await f.senden(an, wert, daten, gasLimit, {
      vorher: async h => {
        vorgemerkt = h;
        const neu = {
          [spalte]: h
        };
        if (spalte === "tx_gas") {
          neu.gas_am = (new Date).toISOString();
        }
        const {error: error} = await db.from("commons_gas_tanken").update(neu).eq("id", zeileId);
        if (error) {
          throw new VorstreckerAbsage("Die Sendung ließ sich nicht vermerken. Es wurde nichts gesendet.");
        }
      }
    });
  } catch (e) {
    if (vorgemerkt && !(e instanceof SendungUnklar)) {
      await db.from("commons_gas_tanken").update({
        [spalte]: null
      }).eq("id", zeileId).eq(spalte, vorgemerkt);
    }
    throw e;
  }
}

function gasSchicken(f, zeileId, an, wert) {
  return sendenMitKennung(f, zeileId, "tx_gas", an, wert, void 0, 21000n);
}

async function vormerkungZurueck(zeileId, angebotId, satz) {
  const {data: weg} = await db.from("commons_gas_tanken").delete().eq("id", zeileId).eq("stand", "offen").is("tx_gebuehr", null).is("tx_gas", null).select("id");
  if (weg && weg.length) {
    if (angebotId) {
      await db.from("commons_gas_angebot").update({
        verbraucht_am: null
      }).eq("id", angebotId);
    }
    return;
  }
  await db.from("commons_gas_tanken").update({
    stand: "fehler",
    fehler: satz,
    fertig_am: (new Date).toISOString()
  }).eq("id", zeileId).eq("stand", "offen");
}

async function gasNachholen(k, uid, relayer, frist) {
  const {data: offen, error: error} = await db.from("commons_gas_tanken").select("id, stand, tx_gebuehr, tx_gas, gas_wei, gebuehr_usdc, erstellt_am").eq("commons_user", uid).eq("kette", k.id).in("stand", [ "offen", "haengt", "bezahlt" ]).like("zettel_nonce", "0x%").neq("gas_wei", "0").order("erstellt_am", {
    ascending: true
  }).limit(3);
  if (error) {
    return fail("Der Stand deiner früheren Versuche ist gerade nicht lesbar. Bitte gleich noch einmal.", 503);
  }
  const MINUTE = 60 * 1e3;
  const fehlerSetzen = async (id, satz) => {
    await db.from("commons_gas_tanken").update({
      stand: "fehler",
      fehler: satz,
      fertig_am: (new Date).toISOString()
    }).eq("id", id).in("stand", [ "offen", "haengt" ]);
  };
  for (const r of offen || []) {
    if (frist - Date.now() < 2 * RPC_GEDULD_MS + SENDE_MS) {
      return fail("Deine früheren Versuche werden noch geklärt. Bitte gleich noch einmal.", 503);
    }
    const id = String(r.id);
    const alterMs = Date.now() - Date.parse(String(r.erstellt_am || ""));
    if (r.stand === "offen" && !(alterMs > 5 * MINUTE)) {
      continue;
    }
    const txG = String(r.tx_gebuehr || "").toLowerCase();
    const gasWei = /^\d{1,30}$/.test(String(r.gas_wei || "")) ? BigInt(String(r.gas_wei)) : 0n;
    const gebuehr = /^\d{1,30}$/.test(String(r.gebuehr_usdc || "")) ? BigInt(String(r.gebuehr_usdc)) : 0n;
    if (!/^0x[0-9a-f]{64}$/.test(txG) || gasWei <= 0n) {
      await fehlerSetzen(id, "ohne Kennung der Gebühr");
      continue;
    }
    let q;
    try {
      q = await quittungJetzt(k, txG);
    } catch (_e) {
      return fail("Die Kette antwortet gerade nicht. Bitte gleich noch einmal.", 503);
    }
    if (!q) {
      if (r.stand === "bezahlt") {
        continue;
      }
      const bekannt = await rpc(k.rpc, "eth_getTransactionByHash", [ txG ]).then(x => !!x, () => true);
      if (!bekannt && alterMs > 10 * MINUTE || alterMs > 120 * MINUTE) {
        await fehlerSetzen(id, "Gebühr ohne Quittung, nicht eingezogen");
        continue;
      }
      return fail("Die Gebühr aus deinem letzten Versuch ist noch nicht bestätigt. Bitte in ein paar Minuten noch einmal, sonst zahlst du doppelt.", 409);
    }
    const zahlung = usdcTransfers(q, k).find(t => t.an === relayer.toLowerCase() && t.betrag >= gebuehr);
    if (!zahlung) {
      await fehlerSetzen(id, "Gebühr auf der Kette gescheitert");
      continue;
    }
    if (r.stand !== "bezahlt") {
      await db.from("commons_gas_tanken").update({
        stand: "bezahlt",
        fehler: null
      }).eq("id", id).in("stand", [ "offen", "haengt" ]);
    }
    if (gasWei > gasWeiMax(k)) {
      continue;
    }
    let erg;
    try {
      erg = await unterSperre(k, frist, async f => {
        const {data: jetzt} = await db.from("commons_gas_tanken").select("stand, tx_gas, gas_am").eq("id", id).maybeSingle();
        if (!jetzt || jetzt.stand !== "bezahlt") {
          return {
            art: "erledigt"
          };
        }
        const fertigSetzen = async tx => {
          await db.from("commons_gas_tanken").update({
            stand: "fertig",
            tx_gas: tx,
            fehler: null,
            fertig_am: (new Date).toISOString()
          }).eq("id", id).eq("stand", "bezahlt");
        };
        const txAlt = String(jetzt.tx_gas || "").toLowerCase();
        if (/^0x[0-9a-f]{64}$/.test(txAlt)) {
          const qa = await quittungJetzt(k, txAlt).catch(() => null);
          if (qa && String(qa.status) === "0x1") {
            await fertigSetzen(txAlt);
            return {
              art: "fertig",
              tx: txAlt
            };
          }
          const gasAm = Date.parse(String(jetzt.gas_am || ""));
          const alterGas = Number.isFinite(gasAm) ? Date.now() - gasAm : alterMs;
          const da = await rpc(k.rpc, "eth_getTransactionByHash", [ txAlt ]).catch(() => "unklar");
          if (!qa && (da || alterGas < 10 * MINUTE)) {
            return {
              art: "unterwegs"
            };
          }
          await db.from("commons_gas_tanken").update({
            tx_gas: null
          }).eq("id", id).eq("tx_gas", txAlt);
        }
        const neu = await gasSchicken(f, id, zahlung.von, gasWei);
        await fertigSetzen(neu);
        return {
          art: "gesendet",
          tx: neu
        };
      });
    } catch (e) {
      await db.from("commons_gas_tanken").update({
        fehler: innererText(e)
      }).eq("id", id).eq("stand", "bezahlt");
      if (e instanceof SendungUnklar) {
        return fail("Das Gas aus deinem letzten Versuch ist vielleicht schon unterwegs. Bitte in ein paar Minuten noch einmal.", 409);
      }
      return fail(absageText(e, "Das Gas aus deinem letzten Versuch konnte noch nicht hinaus. Bitte gleich noch einmal."), 503);
    }
    if (erg.art === "unterwegs") {
      return fail("Das Gas aus deinem letzten Versuch ist noch unterwegs. Bitte in ein paar Minuten noch einmal.", 409);
    }
    if (erg.art === "gesendet") {
      return ok({
        ok: true,
        nachgeholt: true,
        tx_gas: erg.tx,
        gas_wei: gasWei.toString()
      });
    }
  }
  return null;
}

function adresseNachricht(uid, handle, evm, btc, zeit) {
  return "COMMONS: Wallet-Adresse mit Konto verknuepfen\nZweck: wallet_adresse_setzen\nKonto: " + uid + "\nCOMMONS-Adresse: " + handle + "@" + MAIL_DOMAIN + "\nEVM: " + evm.toLowerCase() + "\n" + (btc ? "BTC: " + btc + "\n" : "") + "Zeit: " + zeit + "\nNur unterschreiben, wenn du das gerade selbst in COMMONS tust.";
}

async function relayerSenden(k, an, wert, daten, gasLimit, nonce, wahl = {}) {
  const key = (Deno.env.get("COMMONS_RELAYER_KEY") ?? "").replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(key)) {
    throw new VorstreckerAbsage("Die Vorstreckerwallet ist nicht eingerichtet.");
  }
  if (!/^0x[0-9a-fA-F]{40}$/.test(an)) {
    throw new VorstreckerAbsage("Das Ziel ist keine Adresse.");
  }
  if (nonce < 0n) {
    throw new Error("Nonce unbrauchbar");
  }
  const {Transaction: Transaction} = await (import("npm:micro-eth-signer@0.14.0"));
  let hoechst, trink;
  if (wahl.gebuehr) {
    hoechst = wahl.gebuehr.hoechst;
    trink = wahl.gebuehr.trink;
  } else {
    const [blockR, tipH] = await Promise.all([ rpc(k.rpc, "eth_getBlockByNumber", [ "latest", false ]), rpc(k.rpc, "eth_maxPriorityFeePerGas", []).catch(() => "0x3b9aca00") ]);
    const basis = hexZuBig(blockR?.baseFeePerGas);
    trink = hexZuBig(tipH);
    hoechst = basis * 2n + trink;
    if (hoechst > gasPreisMax(k)) {
      throw new VorstreckerAbsage("Das Netz ist gerade zu teuer. COMMONS hat nichts gesendet.");
    }
  }
  if (trink > hoechst) {
    trink = hoechst;
  }
  const tx = Transaction.prepare({
    type: "eip1559",
    chainId: BigInt(k.chainId),
    nonce: nonce,
    to: an.toLowerCase(),
    value: wert,
    gasLimit: gasLimit,
    maxFeePerGas: hoechst,
    maxPriorityFeePerGas: trink,
    ...daten ? {
      data: daten
    } : {}
  });
  const signiert = tx.signBy(key);
  const eigen = "0x" + String(signiert.hash).replace(/^0x/, "").toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(eigen)) {
    throw new Error("Kennung der Sendung unbrauchbar");
  }
  if (wahl.vorher) {
    await wahl.vorher(eigen);
  }
  try {
    const antwort = String(await rpc(k.rpc, "eth_sendRawTransaction", [ signiert.toHex() ])).toLowerCase();
    if (antwort !== eigen) {
      console.warn("vorstrecker: Knoten meldet eine andere Kennung", k.id);
    }
    return eigen;
  } catch (e) {
    const m = String(e?.message || "");
    if (/already known|known transaction/i.test(m)) {
      return eigen;
    }
    if (e?.name === "KnotenAbsage") {
      throw e;
    }
    const da = await rpc(k.rpc, "eth_getTransactionByHash", [ eigen ]).catch(() => null);
    if (da) {
      return eigen;
    }
    throw e;
  }
}

let turnSpeicher = null;

let turnFehler = null;

const TURN_TTL_S = 86400;

const TURN_REST_MIN_MS = 13 * 3600 * 1e3;

const TAG_MUSTER = /^\d{4}-\d{2}-\d{2}$/;

const ARTEN_TERMIN = new Set([ "todo", "termin", "frist" ]);

function tageZwischen(von, bis) {
  const a = Date.parse(von + "T00:00:00Z");
  const b = Date.parse(bis + "T00:00:00Z");
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return 0;
  }
  return Math.round((b - a) / 864e5) + 1;
}

const DATEN_BUENDEL_MAX = 12;

async function programmPruefen(me, prog) {
  const {data: p} = await db.from("commons_programs").select("id, name, daten_url, freigegeben").eq("id", prog).maybeSingle();
  if (!p) {
    return {
      p: null,
      offen: false
    };
  }
  return {
    p: p,
    offen: await programmOffen(me, p)
  };
}

async function programmDatenEins(me, body, pruefen) {
  const prog = String(body.program || "");
  const aktion = String(body.aktion || "tage");
  if (!AKTIONEN.has(aktion)) {
    return fail("Unbekannte Datenaktion.");
  }
  const pr = pruefen ? await pruefen(prog) : await programmPruefen(me, prog);
  if (!pr.p) {
    return fail("Unbekanntes Programm.", 404);
  }
  if (!pr.offen) {
    return fail("Dieses Programm ist für dich nicht freigeschaltet.", 403);
  }
  if (await gebremst("pdat:" + me.id, 240, 600)) {
    return fail("Zu viele Abfragen auf einmal.", 429);
  }
  const rest = datenRest(body, true);
  if (typeof rest === "string") {
    return fail(rest);
  }
  const r = await lukeRufen(pr.p, me.id, aktion, rest);
  return ok({
    program: pr.p.id,
    aktion: aktion,
    ...r.daten || {},
    fehler: r.fehler
  });
}

async function tuerBearbeiten(req) {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: CORS
    });
  }
  if (req.method !== "POST") {
    return fail("Nur POST.", 405);
  }
  let body = {};
  try {
    body = await req.json();
  } catch (_e) {
    return fail("Ungültige Anfrage.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("Ungültige Anfrage.");
  }
  const action = String(body.action || "");
  if (action === "ping") {
    const antwortPing = {
      ok: true,
      stand: TUER_STAND,
      aktionen: TUER_AKTIONEN,
      anzahl: TUER_AKTIONEN.length
    };
    if (body.sicht === true) {
      antwortPing.sicht = ipSicht(req);
    }
    return ok(antwortPing);
  }
  if (action === "vapid") {
    return ok({
      publicKey: await ensureVapid()
    });
  }
  if (action === "link_check") {
    if (limited("link:alle", 600, 6e5) || await gebremst("link:alle", 600, 600)) {
      return fail("Zu viele Versuche. Bitte kurz warten.", 429);
    }
    const program = String(body.program || "");
    const codeNorm = String(body.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!program || codeNorm.length < 6) {
      return ok({
        valid: false
      });
    }
    const hash = await sha256("link:" + program + ":" + codeNorm);
    const {data: rows} = await db.from("commons_links").update({
      used_at: (new Date).toISOString()
    }).eq("program", program).eq("code_hash", hash).is("used_at", null).gt("expires_at", (new Date).toISOString()).select("id, user_id");
    const row = rows && rows.length ? rows[0] : null;
    if (!row) {
      await sleep(300);
      return ok({
        valid: false
      });
    }
    const u = await profileById(row.user_id);
    if (!u || !(u.verified || u.is_admin)) {
      return ok({
        valid: false
      });
    }
    if (!await programmOffenNach(u, program)) {
      await sleep(300);
      return ok({
        valid: false
      });
    }
    background(kopplungMerken(u.id, program, "code"));
    background(db.from("commons_links").delete().lt("expires_at", new Date(Date.now() - 864e5).toISOString()).then(() => {}, () => {}));
    return ok({
      valid: true,
      program: program,
      user: pubFremd(u)
    });
  }
  if (action === "link_request") {
    const program = String(body.program || "");
    const handleReq = normalizeHandle(String(body.address || body.handle || ""));
    const neutral = ok({
      ok: true,
      hinweis: "Wenn es dieses COMMONS-Konto gibt und es freigeschaltet ist, liegt der Anmelde-Code jetzt in seinem COMMONS-Posteingang."
    });
    if (limited("lreq-ip:" + ipOf(req), 20, 6e5) || await gebremst("lreq-ip:" + ipOf(req), 20, 600)) {
      return fail("Zu viele Anfragen. Bitte kurz warten.", 429);
    }
    if (!program || !handleReq) {
      await sleep(300);
      return neutral;
    }
    if (limited("lreq-adr:" + handleReq, 5, 6e5) || await gebremst("lreq-adr:" + handleReq, 5, 600)) {
      await sleep(300);
      return neutral;
    }
    const {data: pReq} = await db.from("commons_programs").select("id, name, koppelbar, freigegeben").eq("id", program).maybeSingle();
    if (!pReq) {
      await sleep(300);
      return neutral;
    }
    const {data: who} = await db.from("commons_profiles").select(PROFILE_COLS).eq("handle", handleReq).maybeSingle();
    if (!who || who.handle === "commons" || !(who.verified || who.is_admin)) {
      await sleep(300);
      return neutral;
    }
    if (!await programmOffen(who, pReq)) {
      await sleep(300);
      return neutral;
    }
    const rawReq = randomCode(2).replace("CMN-", "").replace("-", "");
    const codeReq = rawReq.slice(0, 4) + "-" + rawReq.slice(4, 8);
    await db.from("commons_links").insert({
      user_id: who.id,
      program: pReq.id,
      code_hash: await sha256("link:" + pReq.id + ":" + rawReq),
      expires_at: new Date(Date.now() + 15 * 6e4).toISOString()
    });
    const {data: sysReq} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
    if (sysReq) {
      await db.from("commons_mails").insert({
        from_user: sysReq.id,
        to_user: who.id,
        to_addr: who.handle + "@" + MAIL_DOMAIN,
        subject: "Dein Anmelde-Code für " + pReq.name,
        body: "Dein Anmelde-Code für " + pReq.name + ":\n\n" + codeReq + "\n\nJemand hat ihn gerade auf der Anmeldeseite von " + pReq.name + " angefordert. Tippe ihn dort ein, dann bist du drin. Er gilt 15 Minuten und genau einmal." + (pReq.koppelbar ? "\n\nHast du dort noch ein altes Konto von früher? Dann verbindet derselbe Code es beim ersten Mal mit COMMONS, und danach ist es einfach dein Konto." : "") + "\n\nWarst du das nicht? Dann tu einfach nichts. Ohne diesen Code passiert gar nichts, und in 15 Minuten ist er wertlos.\n\nDein COMMONS"
      });
    }
    background(sendPush(who.id, {
      t: "mail",
      fromId: "system",
      title: "Anmelde-Code für " + pReq.name,
      body: "Der Code liegt in deinem Posteingang."
    }));
    await poke(who.id, {
      t: "mail"
    });
    return neutral;
  }
  if (action === "ticket_check") {
    if (limited("tick:alle", 600, 6e4)) {
      return fail("Zu viele Anfragen.", 429);
    }
    const payload = await verifyTicket(String(body.ticket || ""), "ticket");
    if (!payload) {
      return ok({
        valid: false
      });
    }
    const jti = String(payload.j || "");
    if (!jti) {
      return ok({
        valid: false
      });
    }
    if (body.program !== void 0 && body.program !== null && String(body.program) !== String(payload.p || "")) {
      return ok({
        valid: false
      });
    }
    const ticketMensch = await profileById(String(payload.u || ""));
    if (!ticketMensch || !(ticketMensch.verified || ticketMensch.is_admin) || !await programmOffenNach(ticketMensch, String(payload.p || ""))) {
      return ok({
        valid: false
      });
    }
    const {error: usedErr} = await db.from("commons_tickets").insert({
      jti: jti,
      program: String(payload.p || ""),
      user_id: String(payload.u || "")
    });
    if (usedErr) {
      return ok({
        valid: false,
        verbraucht: String(usedErr.code) === "23505"
      });
    }
    background(db.from("commons_tickets").delete().lt("used_at", new Date(Date.now() - 36e5).toISOString()).then(() => {}, () => {}));
    background(kopplungMerken(String(payload.u || ""), String(payload.p || ""), "ticket"));
    return ok({
      valid: true,
      program: payload.p,
      user: {
        id: payload.u,
        name: payload.n,
        handle: payload.h,
        address: payload.h + "@" + MAIL_DOMAIN
      }
    });
  }
  if (action === "register") {
    if (limited("reg:" + ipOf(req), 5, 36e5) || await gebremst("reg:" + ipOf(req), 5, 3600)) {
      return fail("Zu viele neue Konten von diesem Anschluss. Bitte später erneut.", 429);
    }
    const name = String(body.name || "").trim().slice(0, LIMIT.name);
    if (name.length < 2) {
      return fail("Bitte einen Namen mit mindestens 2 Zeichen angeben.");
    }
    const handle = normalizeHandle(String(body.handle || ""));
    if (!handle) {
      return fail("Adresse: 3 bis 20 Zeichen, Kleinbuchstaben, Zahlen, Punkt, Minus, Unterstrich.");
    }
    if (RESERVIERT.has(handle.replace(/[._-]/g, ""))) {
      return fail("Diese Adresse ist vergeben. Bitte eine andere wählen.");
    }
    const code = randomCode(3);
    const {data: prof, error: error} = await db.from("commons_profiles").insert({
      name: name,
      handle: handle,
      code_hash: await codeHashFuerSpeicher(code),
      is_admin: false
    }).select(PROFILE_COLS).maybeSingle();
    if (error) {
      if (String(error.code) === "23505") {
        return fail("Diese Adresse ist schon vergeben. Bitte eine andere wählen.");
      }
      return fail("Konto konnte nicht erstellt werden.");
    }
    const token = await sitzungAnlegen(req, prof.id, 1, body.geraet);
    if (!token) {
      return fail("Das Konto ist angelegt, aber die Anmeldung ging nicht. Bitte mit dem Zugangscode anmelden.", 503);
    }
    protokoll(req, prof.id, "konto_angelegt", "ok");
    const {data: sys} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
    if (sys) {
      await db.from("commons_mails").insert({
        from_user: sys.id,
        to_user: prof.id,
        to_addr: handle + "@" + MAIL_DOMAIN,
        subject: "Willkommen! Bitte bestätige dein Konto",
        body: "Salam " + name + ',\n\nschoen, dass du da bist. Tippe unten auf "Konto bestätigen", damit der Admin deine Freischaltung sieht.\n\nDanach schaltet er dir die Programme einzeln frei. Jedes freigeschaltete Programm erscheint von selbst auf deiner Startseite, und du bekommst dazu Post von uns.\n\nDein COMMONS'
      });
    }
    return ok({
      token: token,
      code: code,
      profile: pub(prof),
      zweifaktor: {
        aktiv: false,
        pflicht: false,
        werkzeuge: false,
        stufe: 1,
        frisch: false,
        wege: WEGE_AUS
      }
    });
  }
  if (action === "login") {
    if (limited("login:" + ipOf(req), 10, 6e5) || await gebremst("login:" + ipOf(req), 10, 600, true)) {
      return fail("Zu viele Anmeldeversuche. Bitte kurz warten.", 429);
    }
    if (!String(body.code || "").trim()) {
      return fail("Bitte den Zugangscode eingeben.");
    }
    const code = codeKanonisch(body.code);
    const falsch = async () => {
      if (!await gebremst("prot-fehl:alle", 300, 600)) {
        protokoll(req, null, "anmeldung", "falscher_code");
      }
      falscheCodesZaehlen();
      await sleep(400);
      return fail("Dieser Zugangscode passt zu keinem Konto.", 401);
    };
    if (!code) {
      return await falsch();
    }
    const langsam = await codeHashLangsam(code);
    let prof = null;
    {
      const {data: data, error: error} = await db.from("commons_profiles").select(PROFILE_COLS).eq("code_hash", langsam).maybeSingle();
      if (error) {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      prof = data;
    }
    if (!prof) {
      const altHash = await sha256(code);
      const {data: data, error: error} = await db.from("commons_profiles").select(PROFILE_COLS).eq("code_hash", altHash).maybeSingle();
      if (error) {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      prof = data;
      if (prof) {
        background(db.from("commons_profiles").update({
          code_hash: langsam
        }).eq("id", String(prof.id)).eq("code_hash", altHash).then(() => {}, () => {}));
      }
    }
    if (!prof) {
      const {data: hz, error: he} = await db.from("commons_admin_hilfe").select(HILFE_SPALTEN).eq("code_hash", langsam).eq("art", "code_neu").eq("status", "wartet").maybeSingle();
      if (he && !tabelleFehlt(he)) {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      const anfrage = he ? null : hz;
      if (anfrage) {
        const ab = new Date(String(anfrage.wirksam_ab)).getTime();
        if (!(ab <= Date.now())) {
          protokoll(req, anfrage.ziel, "anmeldung", "code_noch_nicht");
          await sleep(400);
          return fail("Dieser neue Zugangscode gilt erst ab " + berlinZeit(ab) + ".", 401);
        }
        if (await hilfeAusfuehren(req, anfrage) === "fehler") {
          return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
        }
        const {data: data, error: error} = await db.from("commons_profiles").select(PROFILE_COLS).eq("code_hash", langsam).maybeSingle();
        if (error) {
          return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
        }
        prof = data;
      }
    }
    if (!prof || prof.handle === "commons") {
      return await falsch();
    }
    {
      const hilfe = await hilfeBeimAnmelden(req, String(prof.id));
      if (hilfe === "fehler") {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      if (hilfe.codeNeu) {
        const {data: data, error: error} = await db.from("commons_profiles").select("code_hash").eq("id", String(prof.id)).maybeSingle();
        if (error) {
          return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
        }
        const gespeichert = String(data && data.code_hash || "");
        if (!gleichSicher(gespeichert, langsam) && !gleichSicher(gespeichert, await sha256(code))) {
          return await falsch();
        }
      }
    }
    const konto = prof;
    const pflicht2 = ZWEIFAKTOR_PFLICHT && !!(konto.is_admin || konto.wallet_frei || konto.entwickler);
    const kontoPflicht = pflichtKonto(konto);
    const wege = await faktorWege(konto.id);
    if (wege === null) {
      return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
    }
    const zfAn = wegeAktiv(wege);
    if (zfAn) {
      if (!await zweiFaktorSchluessel()) {
        protokoll(req, konto.id, "anmeldung", "faktor_nicht_pruefbar");
        return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.", 503);
      }
      if (await gebremst("vorgang:" + konto.id, 20, 3600, true)) {
        faktorFehlWarnen(req, konto.id);
        bremseWarnen(req, "vorgang", konto.id);
        return fail("Zu viele Anmeldeversuche für dieses Konto. Bitte später noch einmal.", 429);
      }
      const vorgang = randomToken();
      const vorgangHash = await zfMac("vorgang:" + vorgang);
      const {error: ev} = await db.from("commons_anmeldung_offen").insert({
        vorgang_hash: vorgangHash,
        commons_user: konto.id,
        laeuft_ab_am: new Date(Date.now() + 5 * 6e4).toISOString(),
        ip_kurz: ipKurz(ipOf(req)),
        ua: uaVon(req)
      });
      if (ev) {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      background(db.from("commons_anmeldung_offen").delete().lt("laeuft_ab_am", (new Date).toISOString()).then(() => {}, () => {}));
      protokoll(req, konto.id, "anmeldung", "code_ok_faktor_offen");
      const antwortSchritt = {
        zweiter_schritt: true,
        vorgang: vorgang,
        konto: konto.id,
        wege: wegeAus(wege),
        fx: wege.fx,
        code_seit: wege.codeSeit
      };
      if (wege.passkey && vorgangHash) {
        const pf = await passkeyFrageAnmeldung(vorgangHash, wege.passkeyIds, req.headers.get("origin"));
        if (pf) {
          antwortSchritt.passkey_frage = pf;
        }
      }
      return ok(antwortSchritt);
    }
    const ersetzt = [];
    const netzNeu = await adminNetzNeu(req, konto);
    const token = await sitzungAnlegen(req, konto.id, 1, body.geraet, {
      ersetzt: ersetzt
    });
    if (!token) {
      return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
    }
    protokoll(req, konto.id, "anmeldung", "ok");
    anmeldungMelden(req, konto, false);
    adminNetzWarnen(req, konto, netzNeu);
    return ok({
      token: token,
      profile: pub(konto),
      gleiches_geraet: ersetzt,
      zweifaktor: {
        aktiv: false,
        pflicht: kontoPflicht,
        werkzeuge: pflicht2,
        stufe: 1,
        frisch: false,
        wege: WEGE_AUS
      }
    });
  }
  if (action === "login_2fa") {
    if (limited("l2fa:" + ipOf(req), 30, 6e5) || await gebremst("l2fa:" + ipOf(req), 30, 600, true)) {
      return fail("Zu viele Versuche. Bitte kurz warten.", 429);
    }
    const abgelaufen = () => ok({
      error: "Die Anmeldung ist abgelaufen. Bitte den Zugangscode noch einmal eingeben.",
      zurueck: true
    }, 401);
    const vorgang = String(body.vorgang || "");
    if (!/^[0-9a-f]{48}$/.test(vorgang)) {
      return abgelaufen();
    }
    const vorgangHash = await zfMac("vorgang:" + vorgang);
    if (!vorgangHash) {
      return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.", 503);
    }
    const {data: vg, error: ev} = await db.from("commons_anmeldung_offen").select("commons_user, laeuft_ab_am, versuche").eq("vorgang_hash", vorgangHash).maybeSingle();
    if (ev) {
      return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
    }
    if (!vg || !(Date.now() < new Date(String(vg.laeuft_ab_am)).getTime())) {
      return abgelaufen();
    }
    const versuche = Number(vg.versuche) || 0;
    if (versuche >= 5) {
      background(db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).then(() => {}, () => {}));
      return ok({
        error: "Zu viele falsche Versuche. Bitte den Zugangscode noch einmal eingeben.",
        zurueck: true
      }, 401);
    }
    const {data: gezaehlt} = await db.from("commons_anmeldung_offen").update({
      versuche: versuche + 1
    }).eq("vorgang_hash", vorgangHash).eq("versuche", versuche).select("vorgang_hash");
    if (!gezaehlt || !gezaehlt.length) {
      return fail("Bitte nicht so schnell hintereinander.", 429);
    }
    const kontoId = String(vg.commons_user);
    if (await gebremst("2fa:" + kontoId, 10, 3600, true)) {
      protokoll(req, kontoId, "anmeldung_2fa", "gebremst");
      faktorFehlWarnen(req, kontoId);
      bremseWarnen(req, "2fa", kontoId);
      return fail("Zu viele Versuche für dieses Konto. Bitte in einer Stunde noch einmal.", 429);
    }
    const mitReserve = body.reserve !== void 0 && body.reserve !== null && body.reserve !== "";
    const mitSignatur = !mitReserve && body.signatur !== void 0 && body.signatur !== null && body.signatur !== "";
    const mitPasskey = !mitReserve && !mitSignatur && body.passkey !== void 0 && body.passkey !== null;
    const art = mitReserve ? "reserve" : mitSignatur ? "geraet" : mitPasskey ? "passkey" : "code";
    const ergebnis = await faktorPruefen(kontoId, mitReserve ? {
      reserve: body.reserve
    } : mitSignatur ? {
      signatur: body.signatur,
      zweck: "anmeldung",
      vorgang: vorgang
    } : mitPasskey ? {
      passkey: body.passkey,
      zeit: body.zeit,
      passkeyZweck: "anmeldung",
      bindung: vorgangHash
    } : {
      code: body.code
    });
    if (ergebnis === "fehler") {
      return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
    }
    if (ergebnis === "alt") {
      protokoll(req, kontoId, "anmeldung_2fa", "abgelaufen", {
        art: art
      });
      const wNeu = await faktorWege(kontoId);
      const pf = wNeu && wNeu.passkey ? await passkeyFrageAnmeldung(vorgangHash, wNeu.passkeyIds, req.headers.get("origin")) : null;
      return ok(pf ? {
        error: "Die Passkey-Anfrage ist abgelaufen. Bitte noch einmal.",
        passkey_frage: pf
      } : {
        error: "Die Passkey-Anfrage ist abgelaufen. Bitte noch einmal."
      }, 400);
    }
    if (ergebnis === "falsch") {
      protokoll(req, kontoId, "anmeldung_2fa", "falsch", {
        art: art
      });
      faktorFehlWarnen(req, kontoId);
      zweitFehlZaehlen(req, kontoId);
      await sleep(300);
      return fail(art === "reserve" ? "Dieser Reservecode gilt nicht." : art === "geraet" ? "Die Unterschrift deines Hauptgeräts passt nicht." : art === "passkey" ? "Der Passkey hat nicht gepasst. Bitte noch einmal." : "Der Code stimmt nicht.", 400);
    }
    const {data: weg} = await db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).select("vorgang_hash");
    if (!weg || !weg.length) {
      return abgelaufen();
    }
    bremseErstatten("2fa:" + kontoId, 3600);
    bremseErstatten("vorgang:" + kontoId, 3600);
    const konto = await profileById(kontoId);
    if (!konto) {
      return abgelaufen();
    }
    const ersetzt = [];
    const netzNeu = await adminNetzNeu(req, konto);
    const token = await sitzungAnlegen(req, kontoId, 2, body.geraet, art === "geraet" ? {
      haupt: true,
      ersetzt: ersetzt
    } : {
      ersetzt: ersetzt
    });
    if (!token) {
      return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
    }
    protokoll(req, kontoId, "anmeldung_2fa", "ok", {
      art: art
    });
    anmeldungMelden(req, konto, true);
    adminNetzWarnen(req, konto, netzNeu);
    if (art === "reserve") {
      background(systemPost(kontoId, konto.handle, "Ein Reservecode wurde benutzt", "Salam " + konto.name + ",\n\nbei der Anmeldung eben wurde einer deiner Reservecodes benutzt. Er gilt ab jetzt nicht mehr.\n\nIst dein Hauptgerät weg? Dann lege im Profil ein neues Hauptgerät fest, richte die Zwei-Faktor-Anmeldung dort neu ein und erzeuge neue Reservecodes.\n\n" + WAS_TUN + "\n\nDein COMMONS", "Ein Reservecode wurde benutzt."));
    }
    return ok({
      token: token,
      profile: pub(konto),
      gleiches_geraet: ersetzt,
      zweifaktor: {
        aktiv: true,
        pflicht: pflichtKonto(konto),
        werkzeuge: !!(konto.is_admin || konto.wallet_frei || konto.entwickler),
        stufe: 2,
        frisch: true,
        wege: wegeAus(await faktorWege(kontoId))
      }
    });
  }
  if (action === "login_freigabe") {
    if (limited("lfrei:" + ipOf(req), 300, 6e5)) {
      return fail("Zu viele Versuche. Bitte kurz warten.", 429);
    }
    const abgelaufen = () => ok({
      error: "Die Anmeldung ist abgelaufen. Bitte den Zugangscode noch einmal eingeben.",
      zurueck: true
    }, 401);
    const vorgang = String(body.vorgang || "");
    if (!/^[0-9a-f]{48}$/.test(vorgang)) {
      return abgelaufen();
    }
    const vorgangHash = await zfMac("vorgang:" + vorgang);
    if (!vorgangHash) {
      return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.", 503);
    }
    if (body.abbrechen === true) {
      const {data: weg} = await db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).select("commons_user, status, zweck, laeuft_ab_am");
      const z = (weg || [])[0];
      if (z && z.status === "wartet" && z.zweck !== "bestaetigung" && Date.now() < new Date(String(z.laeuft_ab_am)).getTime()) {
        protokoll(req, String(z.commons_user), "freigabe", "abgebrochen", {
          zweck: "anmeldung"
        });
        background(poke(String(z.commons_user), {
          t: "freigabe"
        }));
      }
      return ok({
        ok: true,
        abgebrochen: true
      });
    }
    const lesen = () => db.from("commons_anmeldung_offen").select("commons_user, laeuft_ab_am, versuche, status, zahl, zweck").eq("vorgang_hash", vorgangHash).maybeSingle();
    let vg = null;
    {
      const {data: data, error: error} = await lesen();
      if (error) {
        return fail(spalteFehlt(error) ? ohne036Text() : "Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      vg = data;
    }
    if (!vg || vg.zweck === "bestaetigung" || !(Date.now() < new Date(String(vg.laeuft_ab_am)).getTime())) {
      return abgelaufen();
    }
    if ((Number(vg.versuche) || 0) >= 5) {
      background(db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).then(() => {}, () => {}));
      return ok({
        error: "Zu viele falsche Versuche. Bitte den Zugangscode noch einmal eingeben.",
        zurueck: true
      }, 401);
    }
    const kontoId = String(vg.commons_user);
    if (vg.status === "offen") {
      const schluessel = await freigabeSchluessel(kontoId);
      if (schluessel === "fehler") {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      if (!schluessel) {
        return fail("Die Freigabe ist für dieses Konto nicht eingerichtet.", 400);
      }
      if (await gebremst("fanfrage:" + kontoId, 10, 3600, true)) {
        faktorFehlWarnen(req, kontoId);
        bremseWarnen(req, "fanfrage", kontoId);
        return fail("Zu viele Freigabe-Anfragen für dieses Konto. Bitte später noch einmal oder den Code vom Hauptgerät nehmen.", 429);
      }
      const zahl2 = 10 + crypto.getRandomValues(new Uint32Array(1))[0] % 90;
      const {data: gesetzt, error: eu} = await db.from("commons_anmeldung_offen").update({
        status: "wartet",
        zahl: zahl2,
        freigabe_id: crypto.randomUUID()
      }).eq("vorgang_hash", vorgangHash).eq("status", "offen").select("zahl");
      if (eu) {
        return fail(spalteFehlt(eu) ? ohne036Text() : "Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      if (gesetzt && gesetzt.length) {
        background(sendPush(kontoId, {
          t: "freigabe",
          title: "Anmeldung wartet auf Freigabe",
          body: "Öffne COMMONS auf deinem Hauptgerät und gib dort die Zahl ein."
        }, {
          ttl: 300,
          urgency: "high"
        }));
        background(poke(kontoId, {
          t: "freigabe"
        }));
        protokoll(req, kontoId, "freigabe", "angefragt", {
          zweck: "anmeldung"
        });
        return ok({
          wartet: true,
          zahl: zahl2
        });
      }
      const {data: data, error: error} = await lesen();
      if (error) {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      vg = data;
      if (!vg) {
        return abgelaufen();
      }
    }
    if (vg.status === "wartet") {
      return ok({
        wartet: true,
        zahl: Number(vg.zahl)
      });
    }
    if (vg.status === "zugelassen") {
      const {data: weg, error: ew} = await db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).eq("status", "zugelassen").select("vorgang_hash");
      if (ew) {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      if (!weg || !weg.length) {
        return abgelaufen();
      }
      bremseErstatten("vorgang:" + kontoId, 3600);
      const konto = await profileById(kontoId);
      if (!konto) {
        return abgelaufen();
      }
      const ersetzt = [];
      const netzNeu = await adminNetzNeu(req, konto);
      const token = await sitzungAnlegen(req, kontoId, 2, body.geraet, {
        frisch: false,
        ersetzt: ersetzt
      });
      if (!token) {
        return fail("Die Anmeldung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
      }
      protokoll(req, kontoId, "anmeldung_2fa", "ok", {
        art: "freigabe"
      });
      anmeldungMelden(req, konto, true);
      adminNetzWarnen(req, konto, netzNeu);
      return ok({
        token: token,
        profile: pub(konto),
        gleiches_geraet: ersetzt,
        zweifaktor: {
          aktiv: true,
          pflicht: pflichtKonto(konto),
          werkzeuge: !!(konto.is_admin || konto.wallet_frei || konto.entwickler),
          stufe: 2,
          frisch: false,
          wege: wegeAus(await faktorWege(kontoId))
        }
      });
    }
    if (vg.status === "abgelehnt") {
      await db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash);
      return ok({
        error: "Die Anmeldung wurde auf deinem Hauptgerät abgelehnt.",
        zurueck: true,
        abgelehnt: true
      }, 401);
    }
    return abgelaufen();
  }
  if (action === "daten_pruefen") {
    const zettel = String(body.zettel || "");
    const wer = String(body.program || "");
    const nein = () => ok({
      gueltig: false
    });
    if (!zettel || zettel.length > 4096 || !wer) {
      return nein();
    }
    if (await gebremst("dpruef:" + await sha256(zettel), 30, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    const inhalt = await verifyTicket(zettel, "zettel");
    if (!inhalt || inhalt.d !== 1) {
      return nein();
    }
    if (String(inhalt.p || "") !== wer) {
      return nein();
    }
    if (body.koerper !== void 0) {
      const h = await sha256(String(body.koerper));
      if (h !== String(inhalt.h || "")) {
        return nein();
      }
    }
    return ok({
      gueltig: true,
      program: inhalt.p,
      commons_user: inhalt.u,
      koerper_hash: inhalt.h
    });
  }
  if (action === "client_token") {
    if (await gebremst("ctok:" + ipOf(req), 60, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    const cid = String(body.client_id || "");
    const geheim = String(body.client_secret || "");
    const code = String(body.code || "");
    const redirect = String(body.redirect || "");
    const nein = () => fail("Code, Kennung oder Geheimnis stimmt nicht.", 400);
    if (!cid || !geheim || !code) {
      return nein();
    }
    const {data: cl} = await db.from("commons_clients").select("id, name, geheim_hash, redirect, freigegeben, besitzer, programm_kennung").eq("id", cid).maybeSingle();
    if (!cl) {
      await sleep(120);
      return nein();
    }
    if (!gleichSicher(await sha256("cs:" + cid + ":" + geheim), cl.geheim_hash)) {
      await sleep(120);
      return nein();
    }
    if (!cl.freigegeben) {
      return fail("Dieses Projekt ist noch nicht freigegeben. Der Admin sieht es sich an.", 403);
    }
    const codeHash = await sha256("cc:" + cid + ":" + code);
    const {data: row} = await db.from("commons_client_codes").select("*").eq("code_hash", codeHash).maybeSingle();
    if (!row || row.client_id !== cid) {
      await sleep(120);
      return nein();
    }
    if (row.benutzt_am) {
      return nein();
    }
    if (new Date(row.laeuft_ab_am).getTime() < Date.now()) {
      return nein();
    }
    if (!redirect || redirect !== row.redirect) {
      return nein();
    }
    const challenge = String(row.code_challenge || "");
    if (challenge) {
      const verifier = String(body.code_verifier || "");
      if (String(row.code_challenge_art || "") !== "S256") {
        return nein();
      }
      if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
        await sleep(120);
        return nein();
      }
      const dig = new Uint8Array(await crypto.subtle.digest("SHA-256", (new TextEncoder).encode(verifier)));
      if (!gleichSicher(bytesToB64url(dig), challenge)) {
        await sleep(120);
        return nein();
      }
    }
    const {data: entwertet} = await db.from("commons_client_codes").update({
      benutzt_am: (new Date).toISOString()
    }).eq("code_hash", codeHash).is("benutzt_am", null).select("code_hash").maybeSingle();
    if (!entwertet) {
      return nein();
    }
    const nutzer = await profileById(row.commons_user);
    if (!nutzer) {
      return nein();
    }
    if (!(nutzer.verified || nutzer.is_admin)) {
      await sleep(120);
      return nein();
    }
    if (await clientZugang(nutzer, cl) !== "frei") {
      await sleep(120);
      return nein();
    }
    db.from("commons_clients").update({
      zuletzt_genutzt: (new Date).toISOString()
    }).eq("id", cid).then(() => {});
    if (cl.programm_kennung) {
      background(kopplungMerken(nutzer.id, String(cl.programm_kennung), "client"));
    }
    return ok({
      commons_user: nutzer.id,
      handle: nutzer.handle,
      adresse: nutzer.handle + "@" + MAIL_DOMAIN,
      name: nutzer.name,
      verifiziert: !!nutzer.verified || !!nutzer.is_admin
    });
  }
  if (action === "programm_profilbild") {
    const ipP = ipOf(req);
    const ipSchl = "ppb-ip:" + ipP;
    if (limited("ppb-ip-flut:" + ipP, 2e3, 6e5) || await gebremst(ipSchl, 60, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    const cid = String(body.client_id || "");
    const geheim = String(body.client_secret || "");
    const wer = String(body.commons_user || "").toLowerCase();
    const nein = () => fail("Kennung oder Geheimnis stimmt nicht.", 400);
    if (!cid || !geheim || cid.length > 64 || geheim.length > 200) {
      await sleep(120);
      return nein();
    }
    const {data: cl} = await db.from("commons_clients").select("id, geheim_hash, freigegeben, programm_kennung").eq("id", cid).maybeSingle();
    if (!cl) {
      await sleep(120);
      return nein();
    }
    if (!gleichSicher(await sha256("cs:" + cid + ":" + geheim), String(cl.geheim_hash || ""))) {
      await sleep(120);
      return nein();
    }
    bremseErstatten(ipSchl, 600);
    if (!cl.freigegeben) {
      return fail("Dieser Schlüssel ist noch nicht freigegeben. Der Admin sieht es sich an.", 403);
    }
    const kennung = String(cl.programm_kennung || "");
    if (!kennung) {
      return fail("Das ist ein reiner Anmelde-Schlüssel. Das Profilbild gibt es nur mit dem Schlüssel des Programms selbst.", 403);
    }
    if (await gebremst("ppb:" + cid, 600, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    if (!UUID_MUSTER.test(wer)) {
      return fail("commons_user fehlt oder hat nicht die Form einer Kennung.");
    }
    if (limited("ppb:" + cid + ":" + wer, 30, 6e5) || await gebremst("ppb-k:" + cid + ":" + wer, 30, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    const antwortP = {
      commons_user: wer,
      program: kennung
    };
    const ohneBild = () => ok(antwortP);
    const aussetzer = () => fail("COMMONS ist gerade nicht erreichbar.", 503);
    try {
      const {data: nRoh, error: nErr} = await db.from("commons_profiles").select(PROFILE_COLS).eq("id", wer).maybeSingle();
      if (nErr) {
        return aussetzer();
      }
      const nutzer = nRoh;
      if (!nutzer || !(nutzer.verified || nutzer.is_admin)) {
        return ohneBild();
      }
      const {error: pgErr} = await db.from("commons_programs").select("id").eq("id", kennung).maybeSingle();
      if (pgErr) {
        return aussetzer();
      }
      if (!nutzer.is_admin) {
        const {error: zgErr} = await db.from("commons_zugang").select("program").eq("commons_user", nutzer.id).eq("program", kennung).maybeSingle();
        if (zgErr) {
          return aussetzer();
        }
      }
      if (await programmZugang(nutzer, kennung, String(cl.id)) !== "frei") {
        return ohneBild();
      }
      if (PROGRAMME_OHNE_PROFILBILD.has(kennung)) {
        return ohneBild();
      }
      const {data: k, error: kErr} = await db.from("commons_kopplung").select("program").eq("commons_user", nutzer.id).eq("program", kennung).maybeSingle();
      if (kErr) {
        return aussetzer();
      }
      if (!k) {
        return ohneBild();
      }
      const {data: e, error: eErr} = await db.from(PROFILBILD_TABELLE).select("an").eq("commons_user", nutzer.id).eq("program", kennung).maybeSingle();
      if (eErr && !profilbildTabelleFehlt(eErr)) {
        return aussetzer();
      }
      if (eErr || !e || e.an !== true) {
        return ohneBild();
      }
      const version = await profilbildVersion(nutzer.bild_stand);
      const kennt = String(body.version || "");
      let pb;
      if (version === "leer") {
        pb = {
          version: version,
          typ: null,
          daten: null
        };
      } else if (PROFILBILD_MARKE.test(kennt) && kennt === version) {
        pb = {
          version: version,
          gleich: true
        };
      } else {
        const {data: b, error: bErr} = await db.from("commons_profiles").select("bild, bild_typ, bild_stand").eq("id", nutzer.id).maybeSingle();
        if (bErr) {
          return aussetzer();
        }
        const roh = b ? String(b.bild || "") : "";
        const typ = b ? String(b.bild_typ || "") : "";
        if (!b || !roh || !b.bild_stand) {
          pb = {
            version: "leer",
            typ: null,
            daten: null
          };
        } else if (roh.length > PROFILBILD_HOECHSTENS || typ !== "image/webp" && typ !== "image/png" || !bildGueltig(roh, typ)) {
          return ohneBild();
        } else {
          pb = {
            version: await profilbildVersion(String(b.bild_stand)),
            typ: typ,
            daten: roh
          };
        }
      }
      antwortP.profilbild = pb;
      background(db.from(PROFILBILD_TABELLE).update({
        abgeholt_am: (new Date).toISOString(),
        abgeholt_stand: String(pb.version)
      }).eq("commons_user", nutzer.id).eq("program", kennung).then(() => {}, () => {}));
      return ok(antwortP);
    } catch (_e) {
      return aussetzer();
    }
  }
  if (action === "programm_fremddaten") {
    const ipF = ipOf(req);
    const ipSchlF = "pfd-ip:" + ipF;
    if (limited("pfd-ip-flut:" + ipF, 2e3, 6e5) || await gebremst(ipSchlF, 60, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    const cid = String(body.client_id || "");
    const geheim = String(body.client_secret || "");
    const wer = String(body.commons_user || "").toLowerCase();
    const ziel = String(body.ziel_program || "");
    const aktionF = String(body.aktion || "liste");
    const nein = () => fail("Kennung oder Geheimnis stimmt nicht.", 400);
    if (!cid || !geheim || cid.length > 64 || geheim.length > 200) {
      await sleep(120);
      return nein();
    }
    const {data: cl} = await db.from("commons_clients").select("id, geheim_hash, freigegeben, programm_kennung").eq("id", cid).maybeSingle();
    if (!cl) {
      await sleep(120);
      return nein();
    }
    if (!gleichSicher(await sha256("cs:" + cid + ":" + geheim), String(cl.geheim_hash || ""))) {
      await sleep(120);
      return nein();
    }
    bremseErstatten(ipSchlF, 600);
    if (!cl.freigegeben) {
      return fail("Dieser Schlüssel ist noch nicht freigegeben. Der Admin sieht es sich an.", 403);
    }
    const kennung = String(cl.programm_kennung || "");
    if (!kennung) {
      return fail("Das ist ein reiner Anmelde-Schlüssel. Daten anderer Programme gibt es nur mit dem Schlüssel des Programms selbst.", 403);
    }
    if ((FREMDDATEN_ERLAUBT[kennung] || []).indexOf(ziel) < 0) {
      return fail("Dieses Programm bekommt keine Daten aus " + text(ziel, 40) + ".", 403);
    }
    if (!AKTIONEN.has(aktionF)) {
      return fail("Unbekannte Datenaktion.");
    }
    if (await gebremst("pfd:" + cid, 600, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    if (!UUID_MUSTER.test(wer)) {
      return fail("commons_user fehlt oder hat nicht die Form einer Kennung.");
    }
    if (limited("pfd:" + cid + ":" + wer, 120, 6e5) || await gebremst("pfd-k:" + cid + ":" + wer, 120, 600)) {
      return fail("Zu viele Anfragen.", 429);
    }
    const rest = datenRest(body, true);
    if (typeof rest === "string") {
      return fail(rest);
    }
    const antwortF = {
      commons_user: wer,
      program: kennung,
      quelle: ziel,
      aktion: aktionF
    };
    const zu = () => fail("Dieses Konto ist nicht mit beiden Programmen verbunden.", 403);
    const aussetzerF = () => fail("COMMONS ist gerade nicht erreichbar.", 503);
    try {
      const {data: nRoh, error: nErr} = await db.from("commons_profiles").select(PROFILE_COLS).eq("id", wer).maybeSingle();
      if (nErr) {
        return aussetzerF();
      }
      const nutzer = nRoh;
      if (!nutzer || !(nutzer.verified || nutzer.is_admin)) {
        return zu();
      }
      if (await programmZugang(nutzer, kennung, String(cl.id)) !== "frei") {
        return zu();
      }
      const {data: zp, error: zpErr} = await db.from("commons_programs").select("id, name, daten_url, freigegeben").eq("id", ziel).maybeSingle();
      if (zpErr) {
        return aussetzerF();
      }
      if (!zp) {
        return zu();
      }
      if (!await programmOffen(nutzer, zp)) {
        return zu();
      }
      const {data: kopp, error: kErr} = await db.from("commons_kopplung").select("program").eq("commons_user", nutzer.id).in("program", [ kennung, ziel ]);
      if (kErr) {
        return aussetzerF();
      }
      const verbunden = new Set((kopp || []).map(k => String(k.program)));
      if (!verbunden.has(kennung) || !verbunden.has(ziel)) {
        return zu();
      }
      const r = await lukeRufen(zp, nutzer.id, aktionF, rest);
      return ok({
        ...antwortF,
        ...r.daten || {},
        fehler: r.fehler
      });
    } catch (_e) {
      return aussetzerF();
    }
  }
  if (action === "oeffentlich_info" || action === "oeffentlich_daten") {
    const ipO = ipOf(req);
    if (limited("oeff:ip:" + ipO, 400, 6e5) || await gebremst("oeff:ip:" + ipO, 400, 600)) {
      return fail("Zu viele Abfragen. Bitte kurz warten.", 429);
    }
    const unbekannt = () => fail("Dieser Link gilt nicht (mehr).", 404);
    const schl = String(body.link || "");
    if (!OEFF_SCHLUESSEL.test(schl)) {
      return unbekannt();
    }
    const {data: lRoh, error: lErr} = await oeffAbfrage(sp => db.from("commons_oeffentlich").select("id, besitzer, program, teile, aufrufe, laeuft_ab_am" + (sp === OEFF_SPALTEN ? "" : ", anordnung")).eq("schluessel", schl).is("geloescht_am", null).maybeSingle());
    const l = lRoh;
    if (lErr) {
      return fail("Öffentliche Links sind gerade nicht lesbar. Bitte gleich noch einmal.", 503);
    }
    if (!l || oeffAbgelaufen(l.laeuft_ab_am)) {
      return unbekannt();
    }
    if (await gebremst("oeff:link:" + l.id, 600, 600)) {
      return fail("Zu viele Abfragen. Bitte kurz warten.", 429);
    }
    const {data: besitzer} = await db.from("commons_profiles").select(PROFILE_COLS).eq("id", l.besitzer).maybeSingle();
    const {data: pO} = await db.from("commons_programs").select("id, name, daten_url, freigegeben, kurz, farbe, einheit, art").eq("id", l.program).maybeSingle();
    if (!besitzer || !pO || !(besitzer.verified || besitzer.is_admin) || !await programmOffen(besitzer, pO)) {
      return unbekannt();
    }
    const teile = oeffTeile(l.teile);
    if (action === "oeffentlich_info") {
      if (!limited("oeff:zaehl:" + l.id + ":" + ipO, 1, 6e4)) {
        background(Promise.resolve(db.from("commons_oeffentlich").update({
          aufrufe: Number(l.aufrufe || 0) + 1,
          zuletzt_am: (new Date).toISOString()
        }).eq("id", l.id)));
      }
      return ok({
        program: {
          id: pO.id,
          name: pO.name,
          kurz: pO.kurz,
          farbe: pO.farbe,
          einheit: pO.einheit,
          art: pO.art
        },
        teile: teile,
        anordnung: oeffAnordnungBesucher(l.anordnung, teile)
      });
    }
    const aktionO = String(body.aktion || "tage");
    if (!AKTIONEN.has(aktionO)) {
      return fail("Unbekannte Datenaktion.");
    }
    const restO = datenRest(body, false);
    if (typeof restO === "string") {
      return fail(restO);
    }
    if (!oeffErlaubt(teile, aktionO, restO)) {
      return fail("Dieser Teil ist für den Link nicht freigegeben.", 403);
    }
    const rO = await lukeRufen(pO, String(besitzer.id), aktionO, restO);
    let datenO = aktionO === "katalog" ? oeffKatalog(rO.daten, teile) : rO.daten;
    if (aktionO === "liste" && OEFF_STRAT_LISTEN.indexOf(String(restO.schluessel || "")) >= 0 && datenO && Array.isArray(datenO.zeilen)) {
      datenO = {
        ...datenO,
        zeilen: datenO.zeilen.map(z => {
          if (!z || typeof z !== "object") {
            return z;
          }
          const k = {
            ...z
          };
          delete k.person;
          delete k.ohne_kopie;
          return k;
        })
      };
    }
    return ok({
      program: pO.id,
      aktion: aktionO,
      ...datenO || {},
      fehler: rO.fehler
    });
  }
  const angemeldet = await authUser(req);
  if (angemeldet === "fehler") {
    return fail("Der Server ist gerade nicht erreichbar. Bitte gleich noch einmal.", 503);
  }
  if (angemeldet === "ungueltig") {
    return fail("Nicht angemeldet.", 401);
  }
  const me = angemeldet.me;
  const sitzung = angemeldet.sitzung;
  const NUR_FREIGESCHALTET = [ "find_user", "mail_send", "draft_save", "chat_send", "call_start", "call_answer", "chat_reaktion", "chat_anpinnen", "kalender_teilen_anfragen", "ice_server" ];
  if (NUR_FREIGESCHALTET.indexOf(action) >= 0 && !me.is_admin && !me.verified) {
    return fail("Dein Konto ist noch nicht freigeschaltet. Der Admin sieht es sich an; danach kannst du schreiben und anrufen.", 403);
  }
  const NUR_FREIGESCHALTET_WALLET = [ "wallet_tresor_holen", "wallet_tresor_sichern", "wallet_tresor_loeschen", "wallet_tresor_stand" ];
  if (NUR_FREIGESCHALTET_WALLET.indexOf(action) >= 0 && !me.is_admin) {
    if (!me.verified) {
      if (action !== "wallet_tresor_stand") {
        protokoll(req, me.id, action, "403");
      }
      return fail("Dein Konto ist noch nicht freigeschaltet. Eine Wallet gibt es erst danach.", 403);
    }
    if (!me.wallet_frei) {
      if (action !== "wallet_tresor_stand") {
        protokoll(req, me.id, action, "403");
      }
      return fail("Die Wallet ist für dein Konto nicht freigeschaltet. Der Admin schaltet sie einzeln frei.", 403);
    }
  }
  const pflicht = ZWEIFAKTOR_PFLICHT && !!(me.is_admin || me.wallet_frei || me.entwickler);
  const faktorFrisch = sitzung.stufe >= 2 && sitzung.faktorAm > 0 && Date.now() - sitzung.faktorAm < FAKTOR_FRISCH_MS;
  const OHNE_FAKTOR = [ "me", "logout", "zweifaktor_stand", "faktor_bestaetigen", "faktor_freigabe", "faktor_frage", "passkey_frage", "admin_hilfe_offen" ];
  const ADMIN_LESEND = [ "admin_overview", "admin_clients", "admin_konto_vorschau", "admin_hilfe_offen", "admin_hilfe_liste" ];
  const SCHRITT_HOCH = [ "new_code", "geraete_abmelden", "geraet_abmelden", "geraet_haupt", "zweifaktor_aus", "zweifaktor_reserve_neu", "freigabe_einrichten", "freigabe_aus", "passkey_anlegen", "passkey_weg", "zweifaktor_wahl", "wallet_tresor_holen", "wallet_tresor_sichern", "wallet_tresor_loeschen", "wallet_adresse_setzen", "wallet_adresse_weg", "client_create", "client_delete", "client_list", "client_daten_url_setzen", "admin_daten_schluessel", "admin_programm_schluessel", "admin_konto_loeschen", "wallet_vorstrecker_schalter", "wallet_vorstrecker_entstopfen", "oeffentlich_anlegen", "oeffentlich_aendern", "oeffentlich_wiederherstellen", "oeffentlich_anordnen" ];
  const OHNE_FAKTOR_ERLAUBT = [ "new_code", "geraete_abmelden", "geraet_abmelden", "geraet_haupt", "freigabe_einrichten", "passkey_anlegen", "admin_hilfe_ablehnen" ];
  const FAKTOR_EINRICHTEN_WEG = [ "geraet_haupt", "freigabe_einrichten", "passkey_anlegen" ];
  const STUFE_ZWEI = [ "wallet_frei_senden", "gas_tanken", "gas_angebot", "wallet_adresse_suchen", "admin_overview", "admin_clients", "admin_konto_vorschau", "wallet_vorstrecker_stand", "wallet_tresor_stand", "admin_hilfe_liste" ];
  const schrittHoch = !ZWEIFAKTOR_ERZWUNGEN_AUS && (SCHRITT_HOCH.indexOf(action) >= 0 || action.startsWith("admin_") && ADMIN_LESEND.indexOf(action) < 0);
  const PROTOKOLL_AUCH = [ "zweifaktor_start", "zweifaktor_bestaetigen", "faktor_bestaetigen", "logout", "geraet_haupt_weg", "freigabe_entscheiden", "faktor_freigabe", "profilbild_abgleich_setzen" ];
  let gesperrt = "";
  let leiseFrage = false;
  let protokollArt = "";
  let protokollReserve = null;
  let protokollZiel = "";
  let protokollMehr = null;
  const antwort = await (async () => {
    const faktorFehlt = art => {
      gesperrt = art;
      return ok({
        error: art === "noetig" ? "Bitte bestätige das kurz mit deinem zweiten Faktor." : "Dafür brauchst du zuerst die Zwei-Faktor-Anmeldung. Du richtest sie im Profil ein.",
        faktor: art
      }, 403);
    };
    if (sitzung.zfAktiv === null && OHNE_FAKTOR.indexOf(action) < 0) {
      return fail("Die Sicherheitsprüfung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
    }
    if (sitzung.zfAktiv && sitzung.stufe < 2 && OHNE_FAKTOR.indexOf(action) < 0) {
      return faktorFehlt("noetig");
    }
    if (schrittHoch) {
      if (!sitzung.zfAktiv) {
        if (pflicht && FAKTOR_EINRICHTEN_WEG.indexOf(action) < 0 && action !== "admin_hilfe_ablehnen" || OHNE_FAKTOR_ERLAUBT.indexOf(action) < 0) {
          return faktorFehlt("einrichten");
        }
      } else if (!faktorFrisch) {
        return faktorFehlt("noetig");
      }
    } else if (STUFE_ZWEI.indexOf(action) >= 0 && (pflicht || sitzung.zfAktiv)) {
      if (!sitzung.zfAktiv) {
        return faktorFehlt("einrichten");
      }
      if (sitzung.stufe < 2) {
        return faktorFehlt("noetig");
      }
    }
    switch (action) {
     case "geraete_abmelden":
      {
        const {data: weg, error: error} = await db.from("commons_device_tokens").delete().eq("user_id", me.id).neq("token_hash", sitzung.hash).select("token_hash");
        background(pushAbosAufraeumen(me.id));
        if (error) {
          return fail("Das Abmelden ging gerade nicht. Bitte noch einmal.", 503);
        }
        background(db.from("commons_anmeldung_offen").delete().eq("commons_user", me.id).then(() => {}, () => {}));
        return ok({
          ok: true,
          abgemeldet: (weg || []).length
        });
      }

     case "geraete_liste":
      {
        try {
          await abgelaufeneWeg(me.id);
        } catch (_e) {}
        let neu = await db.from("commons_device_tokens").select("id, token_hash, created_at, last_seen, name, ip_kurz, stufe, laeuft_ab_am, haupt").eq("user_id", me.id).order("last_seen", {
          ascending: false
        }).limit(50);
        if (neu.error && spalteFehlt(neu.error)) {
          neu = await db.from("commons_device_tokens").select("id, token_hash, created_at, last_seen, name, ip_kurz, stufe, laeuft_ab_am").eq("user_id", me.id).order("last_seen", {
            ascending: false
          }).limit(50);
        }
        let data = neu.data;
        let error = neu.error;
        if (error && spalteFehlt(error)) {
          const alt = await db.from("commons_device_tokens").select("token_hash, created_at, last_seen").eq("user_id", me.id).order("last_seen", {
            ascending: false
          }).limit(50);
          data = alt.data;
          error = alt.error;
        }
        if (error) {
          return fail("Die Geräte ließen sich gerade nicht laden.", 503);
        }
        const abWann = g => {
          if (g.haupt === true) {
            return null;
          }
          const leer = new Date(String(g.last_seen)).getTime() + TOKEN_TAGE * 864e5;
          const fest = g.laeuft_ab_am ? new Date(String(g.laeuft_ab_am)).getTime() : Infinity;
          const t = Math.min(leer, fest);
          return Number.isFinite(t) ? new Date(t).toISOString() : null;
        };
        return ok({
          geraete: (data || []).map(g => ({
            id: g.id || null,
            name: g.name || "Unbekanntes Gerät",
            dieses: g.token_hash === sitzung.hash,
            seit: g.created_at,
            zuletzt: g.last_seen,
            ip_kurz: g.ip_kurz || null,
            stufe: Number(g.stufe) || 1,
            haupt: g.haupt === true,
            laeuft_ab: abWann(g)
          }))
        });
      }

     case "logout":
      {
        await db.from("commons_device_tokens").delete().eq("token_hash", sitzung.hash);
        await pushAbosAufraeumen(me.id);
        return ok({
          ok: true
        });
      }

     case "me":
      {
        return ok({
          profile: pub(me),
          counts: await counts(me.id),
          zweifaktor: {
            aktiv: sitzung.zfAktiv,
            pflicht: pflichtKonto(me),
            werkzeuge: pflicht,
            stufe: sitzung.stufe,
            frisch: faktorFrisch,
            wege: wegeAus(sitzung.wege),
            fx: sitzung.wege ? sitzung.wege.fx : null
          },
          sitzung: {
            haupt: sitzung.haupt,
            id: sitzung.id
          }
        });
      }

     case "update_name":
      {
        const name = String(body.name || "").trim().slice(0, LIMIT.name);
        if (name.length < 2) {
          return fail("Name zu kurz.");
        }
        await db.from("commons_profiles").update({
          name: name
        }).eq("id", me.id);
        return ok({
          ok: true
        });
      }

     case "confirm_account":
      {
        if (await gebremst("confirm:" + me.id, 3, 3600)) {
          return fail("Zu oft hintereinander. Bitte später noch einmal.", 429);
        }
        const schonBestaetigt = !!me.confirmed;
        await db.from("commons_profiles").update({
          confirmed: true
        }).eq("id", me.id);
        const {data: adm} = schonBestaetigt ? {
          data: null
        } : await db.from("commons_profiles").select("id").eq("is_admin", true).limit(1).maybeSingle();
        if (adm && adm.id !== me.id) {
          background(sendPush(adm.id, {
            t: "info",
            title: "COMMONS",
            body: me.name + " (" + me.handle + "@" + MAIL_DOMAIN + ") hat bestätigt und wartet auf die Freischaltung."
          }));
          await poke(adm.id, {
            t: "mail"
          });
        }
        me.confirmed = true;
        return ok({
          ok: true,
          profile: pub(me)
        });
      }

     case "new_code":
      {
        if (await gebremst("ncode:" + me.id, 5, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        if (!sitzung.zfAktiv && !sitzung.haupt) {
          const passt = await zugangscodePasst(me.id, body.alter_code);
          if (passt === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!passt) {
            await sleep(400);
            return fail("Der bisherige Zugangscode stimmt nicht.", 403);
          }
        }
        const ohneNachweis0 = !sitzung.zfAktiv && !!sitzung.haupt;
        const altPasst = ohneNachweis0 && body.alter_code ? await zugangscodePasst(me.id, body.alter_code) : false;
        const ohneNachweis = ohneNachweis0 && altPasst !== true;
        if (ohneNachweis) {
          const w = await db.from("commons_admin_hilfe").select("id").eq("ziel", me.id).eq("status", "wartet").limit(1);
          if (w.error && !tabelleFehlt(w.error)) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!w.error && (w.data || []).length) {
            return fail("Für dein Konto wartet eine Hilfe des Admins. Solange geht hier kein neuer Code ohne den bisherigen. Frag den Admin, was er beantragt hat.", 409);
          }
        }
        const code = randomCode(me.is_admin ? 4 : 3);
        const {error: error} = await db.from("commons_profiles").update({
          code_hash: await codeHashFuerSpeicher(code)
        }).eq("id", me.id);
        if (error) {
          return fail("Der neue Code ließ sich nicht speichern. Der alte gilt weiter.", 503);
        }
        const {data: weg} = await db.from("commons_device_tokens").delete().eq("user_id", me.id).neq("token_hash", sitzung.hash).select("token_hash");
        background(pushAbosAufraeumen(me.id));
        background(db.from("commons_anmeldung_offen").delete().eq("commons_user", me.id).then(() => {}, () => {}));
        let hilfeWeg = 0;
        if (!ohneNachweis) {
          try {
            const jetztIso = (new Date).toISOString();
            const r = await db.from("commons_admin_hilfe").update({
              status: "abgelehnt",
              entschieden_am: jetztIso,
              code_hash: null
            }).eq("ziel", me.id).eq("art", "code_neu").eq("status", "wartet").gt("wirksam_ab", jetztIso).select("id, admin, erstellt_am");
            if (r.error) {
              if (!tabelleFehlt(r.error)) {
                console.error("new_code admin_hilfe", r.error.message);
              }
            } else {
              for (const a of r.data || []) {
                hilfeWeg++;
                protokoll(req, me.id, "admin_hilfe", "abgelehnt", {
                  art: "code_neu",
                  durch: "new_code"
                });
                const vonWem = await handleVon(a.admin ? String(a.admin) : null);
                adminWarnen("hilfe_abgelehnt:" + String(a.id), me.handle + " hat widersprochen", me.handle + " hat eben selbst einen neuen Zugangscode gewählt (mit dem bisherigen Code oder dem zweiten Faktor). Damit ist die Admin-Hilfe (" + HILFE_KURZ.code_neu + ", beantragt von " + vonWem + " am " + berlinZeit(String(a.erstellt_am)) + ") zurückgezogen, es ändert sich nichts mehr.", me.handle + ": Admin-Hilfe durch eigenen Codewechsel zurückgezogen.");
              }
              if (hilfeWeg) {
                background(poke(me.id, {
                  t: "admin_hilfe"
                }));
              }
            }
          } catch (e) {
            console.error("new_code admin_hilfe", e.message);
          }
        }
        background(systemPost(me.id, me.handle, "Dein Zugangscode wurde geändert", "Salam " + me.name + ",\n\nfuer dein Konto wurde eben ein neuer Zugangscode erzeugt" + (ohneNachweis ? ", auf deinem Hauptgerät und ohne den alten Code" : "") + ". Der alte gilt nicht mehr, und alle anderen Geräte sind abgemeldet." + (hilfeWeg ? " Die wartende Anfrage des Admins für einen neuen Code ist damit zurückgezogen." : "") + "\n\nGeraet: " + geraetGrob(uaVon(req)) + "\nNetz (grob): " + ipKurz(ipOf(req)) + "\n\nWarst du das nicht? Dann hat jemand dein Gerät oder deinen Zugang. Melde dich beim Admin.\n\nDein COMMONS", "Neuer Zugangscode erzeugt, andere Geräte abgemeldet."));
        return ok({
          code: code,
          abgemeldet: (weg || []).length
        });
      }

     case "geraet_haupt":
      {
        if (!sitzung.id) {
          return fail("Hauptgeräte kennt der Server noch nicht.", 503);
        }
        const mitFreigabe = !!(sitzung.wege && sitzung.wege.freigabe);
        if (mitFreigabe && !await schluesselAusXY(body.x, body.y)) {
          return fail("Bitte lade die Seite neu und versuche es noch einmal.", 400);
        }
        if (await gebremst("haupt:" + me.id, 5, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        if (!sitzung.zfAktiv) {
          const passt = await zugangscodePasst(me.id, body.alter_code);
          if (passt === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!passt) {
            await sleep(400);
            return fail("Der Zugangscode stimmt nicht.", 403);
          }
        }
        bremseErstatten("haupt:" + me.id, 3600);
        const aus = await db.from("commons_device_tokens").update({
          haupt: false,
          haupt_seit: null,
          laeuft_ab_am: new Date(Date.now() + SITZUNG_TAGE * 864e5).toISOString()
        }).eq("user_id", me.id).eq("haupt", true);
        if (aus.error) {
          return fail(spalteFehlt(aus.error) ? "Hauptgeräte kennt der Server noch nicht (Wanderung 035 fehlt)." : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const an = await db.from("commons_device_tokens").update({
          haupt: true,
          haupt_seit: (new Date).toISOString()
        }).eq("token_hash", sitzung.hash);
        if (an.error) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (mitFreigabe) {
          const {error: ef} = await db.from("commons_freigabe_geraet").update({
            x: body.x,
            y: body.y,
            name: geraetGrob(uaVon(req)),
            seit: (new Date).toISOString(),
            letzte_zeit: 0,
            zuletzt_am: null
          }).eq("commons_user", me.id);
          if (ef) {
            return fail("Das Hauptgerät ist gewechselt, sein Freigabe-Schlüssel aber noch nicht. Bitte noch einmal.", 503);
          }
        }
        const codeWarAn = !!(sitzung.wege && sitzung.wege.code);
        const geraetWeg = mitFreigabe || !!(sitzung.wege && sitzung.wege.passkey);
        const codeNeu = geraetWeg && codeWarAn && !!sitzung.wege && regelDazu({
          ...sitzung.wege,
          code: false
        }, [ "code" ]) === null;
        if (geraetWeg) {
          const {error: ec} = await db.from("commons_zweitfaktor").delete().eq("commons_user", me.id);
          if (ec && !tabelleFehlt(ec)) {
            return fail("Das Hauptgerät ist gewechselt, der alte Code aber noch nicht abgeschaltet. Bitte noch einmal.", 503);
          }
        }
        background(systemPost(me.id, me.handle, "Neues Hauptgerät", "Salam " + me.name + ",\n\nab jetzt ist dieses Gerät dein Hauptgerät: " + geraetGrob(uaVon(req)) + ", Netz (grob) " + ipKurz(ipOf(req)) + ".\n\nEs bleibt angemeldet, und dort bekommst du einen neuen Zugangscode auch ohne den alten." + (mitFreigabe ? " Anmeldungen gibst du ab jetzt auf diesem Gerät frei; das bisherige kann das nicht mehr." : "") + (geraetWeg && codeWarAn ? codeNeu ? " Der Code des bisherigen Hauptgeräts gilt nicht mehr; COMMONS richtet den Code hier neu ein." : " Der Code des bisherigen Hauptgeräts gilt nicht mehr. Höchstens zwei Wege: willst du den Code wieder, nimm zuerst einen anderen Weg weg." : "") + "\n\nWarst du das nicht? Dann melde dieses Gerät im Profil ab und lass dir einen neuen Zugangscode geben.\n\nDein COMMONS", "Neues Hauptgerät festgelegt."));
        return ok({
          ok: true,
          haupt: true,
          code_neu: codeNeu
        });
      }

     case "geraet_haupt_weg":
      {
        if (!sitzung.haupt) {
          return ok({
            ok: true,
            haupt: false
          });
        }
        if (sitzung.zfAktiv && (!sitzung.wege || sitzung.wege.freigabe || sitzung.wege.code)) {
          return fail("Dein Hauptgerät trägt deine Zwei-Faktor-Anmeldung. Lege zuerst ein anderes Gerät als Hauptgerät fest oder schalte Zwei-Faktor aus.", 400);
        }
        const {error: error} = await db.from("commons_device_tokens").update({
          haupt: false,
          haupt_seit: null,
          laeuft_ab_am: new Date(Date.now() + SITZUNG_TAGE * 864e5).toISOString()
        }).eq("token_hash", sitzung.hash);
        if (error) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        return ok({
          ok: true,
          haupt: false
        });
      }

     case "zweifaktor_stand":
      {
        const [zr, fr, pr, wr, rr] = await Promise.all([ db.from("commons_zweitfaktor").select("aktiv, bestaetigt_am, zuletzt_am").eq("commons_user", me.id).maybeSingle(), db.from("commons_freigabe_geraet").select("x, name, seit, zuletzt_am").eq("commons_user", me.id).maybeSingle(), db.from("commons_passkey").select("credential_id, name, erstellt_am, zuletzt_am").eq("commons_user", me.id).order("erstellt_am", {
          ascending: true
        }).limit(PASSKEY_MAX + 5), db.from("commons_zweitfaktor_wahl").select("reserve").eq("commons_user", me.id).maybeSingle(), db.from("commons_zweitfaktor_reserve").select("code_hash", {
          count: "exact",
          head: true
        }).eq("commons_user", me.id).is("benutzt_am", null) ]);
        if ([ zr, fr, pr, wr, rr ].some(x => x.error && !tabelleFehlt(x.error))) {
          return fail("Der Stand ließ sich gerade nicht laden.", 503);
        }
        const zf = zr.error ? null : zr.data;
        const fg = fr.error ? null : fr.data;
        const pks = pr.error ? [] : pr.data || [];
        const wegCode = !!(zf && zf.aktiv);
        const wegFreigabe = !!(fg && typeof fg.x === "string" && fg.x);
        const wegPasskey = pks.length > 0;
        const aktiv = wegCode || wegFreigabe || wegPasskey;
        const reserve = aktiv && !rr.error ? rr.count || 0 : 0;
        const gewaehlt = !wr.error && !!(wr.data && wr.data.reserve === true);
        const wegReserve = aktiv && (gewaehlt || reserve > 0);
        const zeitpunkt = (werte, frueh) => {
          const t = werte.filter(w => !!w && Number.isFinite(new Date(String(w)).getTime())).map(w => String(w));
          if (!t.length) {
            return null;
          }
          t.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
          return frueh ? t[0] : t[t.length - 1];
        };
        return ok({
          aktiv: aktiv,
          wege: {
            code: wegCode,
            freigabe: wegFreigabe,
            passkey: wegPasskey,
            reserve: wegReserve
          },
          fx: wegFreigabe ? String(fg.x).slice(0, 16) : null,
          code_seit: wegCode ? zf.bestaetigt_am || null : null,
          freigabe_seit: wegFreigabe ? fg.seit || null : null,
          freigabe_name: wegFreigabe ? fg.name || null : null,
          passkeys: pks.map(p => ({
            id: String(p.credential_id || "").slice(0, 16),
            credential_id: String(p.credential_id || ""),
            name: p.name || null,
            erstellt_am: p.erstellt_am || null,
            zuletzt_am: p.zuletzt_am || null
          })),
          passkey_max: PASSKEY_MAX,
          pflicht: pflichtKonto(me),
          werkzeuge: pflicht,
          reserve_uebrig: reserve,
          eingerichtet_am: zeitpunkt([ wegCode ? zf.bestaetigt_am : null, wegFreigabe ? fg.seit : null, ...pks.map(p => p.erstellt_am) ], true),
          zuletzt_am: zeitpunkt([ wegCode ? zf.zuletzt_am : null, wegFreigabe ? fg.zuletzt_am : null, ...pks.map(p => p.zuletzt_am) ], false),
          verfuegbar: !!await zweiFaktorSchluessel(),
          passkey_bereit: !pr.error && !wr.error,
          stufe: sitzung.stufe,
          frisch: faktorFrisch,
          haupt: sitzung.haupt
        });
      }

     case "zweifaktor_start":
      {
        if (!await zweiFaktorSchluessel()) {
          return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server noch nicht eingerichtet. Der Admin muss sie erst freischalten.", 503);
        }
        if (!sitzung.haupt) {
          return fail("Zwei-Faktor richtest du auf deinem Hauptgerät ein.", 400);
        }
        const grund = await faktorWege(me.id);
        if (!grund) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (grund.ohne036) {
          return fail(ohne036Text(), 503);
        }
        {
          const regel = regelDazu(grund, [ "code" ]);
          if (regel) {
            return fail(regel, 400);
          }
        }
        if (await gebremst("zfstart:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        if (sitzung.zfAktiv) {
          if (!faktorFrisch) {
            return faktorFehlt("noetig");
          }
        } else {
          const passt = await zugangscodePasst(me.id, body.zugangscode);
          if (passt === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!passt) {
            await sleep(400);
            return fail("Der Zugangscode stimmt nicht.", 403);
          }
        }
        const geheim = crypto.getRandomValues(new Uint8Array(20));
        const enc = await zfVerschluesseln(me.id, geheim);
        if (!enc) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const {error: error} = await db.from("commons_zweitfaktor").upsert({
          commons_user: me.id,
          geheim_neu_enc: enc,
          neu_am: (new Date).toISOString()
        }, {
          onConflict: "commons_user"
        });
        if (error) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        return ok({
          geheim: base32(geheim)
        });
      }

     case "zweifaktor_bestaetigen":
      {
        if (!await zweiFaktorSchluessel()) {
          return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server noch nicht eingerichtet. Der Admin muss sie erst freischalten.", 503);
        }
        if (!sitzung.haupt) {
          return fail("Zwei-Faktor richtest du auf deinem Hauptgerät ein.", 400);
        }
        if (await gebremst("zfb:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        const {data: zf, error: ez} = await db.from("commons_zweitfaktor").select("geheim_neu_enc, neu_am").eq("commons_user", me.id).maybeSingle();
        if (ez) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!zf || !zf.geheim_neu_enc || !(Date.now() - new Date(String(zf.neu_am)).getTime() < 30 * 6e4)) {
          return fail("Bitte starte die Einrichtung noch einmal.", 400);
        }
        const geheim = await zfEntschluesseln(me.id, zf.geheim_neu_enc);
        if (!geheim) {
          return fail("Bitte starte die Einrichtung noch einmal.", 400);
        }
        const schritt = await totpTreffer(geheim, body.code);
        if (schritt === null) {
          await sleep(300);
          return fail("Der Code stimmt nicht. Stimmt die Uhrzeit auf dem Gerät? Dann den nächsten Code versuchen.", 400);
        }
        const vorWege = await faktorWege(me.id);
        if (!vorWege) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (vorWege.ohne036) {
          return fail(ohne036Text(), 503);
        }
        {
          const regel = regelDazu(vorWege, [ "code" ]);
          if (regel) {
            return fail(regel, 400);
          }
        }
        const jetztIso = (new Date).toISOString();
        const {data: an, error: ea} = await db.from("commons_zweitfaktor").update({
          geheim_enc: zf.geheim_neu_enc,
          geheim_neu_enc: null,
          neu_am: null,
          aktiv: true,
          letzter_schritt: schritt,
          bestaetigt_am: jetztIso,
          zuletzt_am: jetztIso
        }).eq("commons_user", me.id).eq("geheim_neu_enc", String(zf.geheim_neu_enc)).select("commons_user");
        if (ea) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!an || !an.length) {
          return fail("Bitte starte die Einrichtung noch einmal.", 409);
        }
        bremseErstatten("zfb:" + me.id, 3600);
        if (!vorWege.code && await r1Ueberzogen(me.id, [ "code" ])) {
          await db.from("commons_zweitfaktor").delete().eq("commons_user", me.id).eq("geheim_enc", String(zf.geheim_neu_enc));
          return fail(R1_RENNEN_TEXT, 409);
        }
        await db.from("commons_device_tokens").update({
          stufe: 2,
          faktor_am: jetztIso
        }).eq("token_hash", sitzung.hash);
        background(systemPost(me.id, me.handle, "Code vom Hauptgerät eingerichtet", "Salam " + me.name + ",\n\nfuer deine Zwei-Faktor-Anmeldung rechnet COMMONS den Code ab jetzt auf diesem Gerät: " + geraetGrob(uaVon(req)) + ", Netz (grob) " + ipKurz(ipOf(req)) + ". Ein früher eingerichteter Code gilt nicht mehr.\n\nWarst du das nicht? Dann melde dich sofort beim Admin.\n\nDein COMMONS", "Code vom Hauptgerät eingerichtet."));
        return ok({
          aktiv: true,
          erster: false,
          seit: jetztIso
        });
      }

     case "zweifaktor_aus":
      {
        const welcher = body.weg === void 0 || body.weg === null || body.weg === "" ? "alle" : String(body.weg);
        if (welcher !== "code" && welcher !== "alle") {
          return fail("Diesen Weg gibt es nicht.", 400);
        }
        if (await gebremst("zfb:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        const vorher = await faktorWege(me.id);
        if (!vorher) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (welcher === "code" && !vorher.code) {
          return ok({
            ok: true,
            aktiv: !!wegeAktiv(vorher),
            wege: wegeAus(vorher)
          });
        }
        const warAn = !!wegeAktiv(vorher);
        const rest = wegeMenge(vorher).filter(x => x !== "code");
        if (welcher === "code" && (rest.indexOf("freigabe") >= 0 || rest.indexOf("passkey") >= 0)) {
          const {error: error} = await db.from("commons_zweitfaktor").delete().eq("commons_user", me.id);
          if (error && !tabelleFehlt(error)) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          background(systemPost(me.id, me.handle, "Code vom Hauptgerät ist ausgeschaltet", "Salam " + me.name + ",\n\nfuer dein Konto wurde eben der Code vom Hauptgerät als Weg der Zwei-Faktor-Anmeldung ausgeschaltet. " + (vorher.freigabe ? "Die Freigabe auf dem Hauptgerät bleibt." : "Dein Passkey bleibt.") + "\n\nGeraet: " + geraetGrob(uaVon(req)) + "\nNetz (grob): " + ipKurz(ipOf(req)) + "\n\n" + WAS_TUN + "\n\nDein COMMONS", "Code vom Hauptgerät ausgeschaltet."));
          return ok({
            aktiv: true,
            wege: {
              ...wegeAus(vorher),
              code: false
            }
          });
        }
        if (pflichtKonto(me)) {
          return fail(PFLICHT_TEXT, 403);
        }
        if (!await zweiFaktorAllesWeg(me.id)) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!warAn) {
          return ok({
            ok: true,
            aktiv: false,
            wege: WEGE_AUS
          });
        }
        background(systemPost(me.id, me.handle, "Zwei-Faktor-Anmeldung ist ausgeschaltet", "Salam " + me.name + ",\n\nfuer dein Konto wurde die Zwei-Faktor-Anmeldung eben ausgeschaltet. Ab jetzt genügt wieder der Zugangscode allein.\n\nGeraet: " + geraetGrob(uaVon(req)) + "\nNetz (grob): " + ipKurz(ipOf(req)) + "\n\n" + WAS_TUN + "\n\nDein COMMONS", "Zwei-Faktor-Anmeldung ausgeschaltet."));
        return ok({
          aktiv: false,
          wege: WEGE_AUS
        });
      }

     case "zweifaktor_reserve_neu":
      {
        const w = await faktorWege(me.id);
        if (!w) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!w.reserve) {
          return fail("Reservecodes sind für dein Konto nicht gewählt. Schalte sie unter Zwei-Faktor dazu.", 400);
        }
        const reserve = await reserveNeu(me.id);
        if (!reserve) {
          return fail("Die Reservecodes ließen sich gerade nicht erzeugen. Die alten gelten weiter, falls sie noch da waren.", 503);
        }
        await reserveWahlSetzen(me.id, true);
        background(systemPost(me.id, me.handle, "Neue Reservecodes", "Salam " + me.name + ",\n\nfuer dein Konto wurden eben zehn neue Reservecodes erzeugt. Die alten gelten nicht mehr.\n\n" + WAS_TUN + "\n\nDein COMMONS", "Neue Reservecodes erzeugt."));
        return ok({
          reserve: reserve
        });
      }

     case "faktor_frage":
      {
        if (limited("ffrage:" + me.id, 60, 6e5)) {
          return fail("Zu viele Versuche. Bitte kurz warten.", 429);
        }
        const w = sitzung.wege;
        if (!w) {
          return fail("Die Sicherheitsprüfung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
        }
        if (w.ohne036) {
          return fail(ohne036Text(), 503);
        }
        if (!sitzung.id) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!w.freigabe) {
          return fail("Die Freigabe ist für dieses Konto nicht eingerichtet.", 400);
        }
        const zeit = Date.now();
        const frage = await faktorFrage(sitzung.id, zeit);
        if (!frage) {
          return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.", 503);
        }
        return ok({
          zeit: zeit,
          frage: frage
        });
      }

     case "faktor_bestaetigen":
      {
        if (sitzung.zfAktiv === null) {
          return fail("Die Sicherheitsprüfung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
        }
        if (!sitzung.zfAktiv) {
          return fail("Für dein Konto ist keine Zwei-Faktor-Anmeldung eingeschaltet.", 400);
        }
        const mitReserve = body.reserve !== void 0 && body.reserve !== null && body.reserve !== "";
        const mitSignatur = !mitReserve && body.signatur !== void 0 && body.signatur !== null && body.signatur !== "";
        const mitPasskey = !mitReserve && !mitSignatur && body.passkey !== void 0 && body.passkey !== null;
        protokollArt = mitReserve ? "reserve" : mitSignatur ? "geraet" : mitPasskey ? "passkey" : "code";
        if (!mitReserve && !mitSignatur && !mitPasskey && sitzung.haupt && sitzung.wege && (sitzung.wege.freigabe || sitzung.wege.passkey)) {
          return fail("Auf deinem Hauptgerät bestätigst du mit dem Gerät selbst, nicht mit dem Code.", 400);
        }
        if (await gebremst("zfb:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        const erg = await faktorPruefen(me.id, mitReserve ? {
          reserve: body.reserve
        } : mitSignatur ? {
          signatur: body.signatur,
          zeit: body.zeit,
          frage: body.frage,
          sitzungId: sitzung.id || ""
        } : mitPasskey ? {
          passkey: body.passkey,
          zeit: body.zeit,
          passkeyZweck: "bestaetigung",
          bindung: sitzung.id || ""
        } : {
          code: body.code
        });
        if (erg === "fehler") {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (erg === "alt") {
          bremseErstatten("zfb:" + me.id, 3600);
          return fail("Die Passkey-Anfrage ist abgelaufen. Bitte noch einmal.", 400);
        }
        if (erg === "falsch") {
          zweitFehlZaehlen(req, me.id);
          await sleep(300);
          return fail(mitReserve ? "Dieser Reservecode gilt nicht." : mitSignatur ? "Die Bestätigung mit deinem Hauptgerät hat nicht geklappt. Bitte noch einmal." : mitPasskey ? "Der Passkey hat nicht gepasst. Bitte noch einmal." : "Der Code stimmt nicht.", 400);
        }
        bremseErstatten("zfb:" + me.id, 3600);
        const {error: error} = await db.from("commons_device_tokens").update({
          stufe: 2,
          faktor_am: (new Date).toISOString()
        }).eq("token_hash", sitzung.hash);
        if (error) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (mitReserve) {
          background(systemPost(me.id, me.handle, "Ein Reservecode wurde benutzt", "Salam " + me.name + ",\n\neben wurde einer deiner Reservecodes zur Bestätigung benutzt. Er gilt ab jetzt nicht mehr.\n\n" + WAS_TUN + "\n\nDein COMMONS", "Ein Reservecode wurde benutzt."));
        }
        return ok({
          ok: true,
          stufe: 2
        });
      }

     case "faktor_freigabe":
      {
        if (body.abbrechen !== true && limited("ffrei:" + me.id, 300, 6e5)) {
          return fail("Zu viele Versuche. Bitte kurz warten.", 429);
        }
        const w = sitzung.wege;
        if (!w) {
          return fail("Die Sicherheitsprüfung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
        }
        if (w.ohne036) {
          return fail(ohne036Text(), 503);
        }
        if (!sitzung.id) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (body.vorgang === void 0 || body.vorgang === null || body.vorgang === "") {
          if (!w.freigabe) {
            return fail("Die Freigabe ist für dieses Konto nicht eingerichtet.", 400);
          }
          if (await gebremst("fanfrage:" + me.id, 10, 3600, true)) {
            bremseWarnen(req, "fanfrage", me.id);
            return fail("Zu viele Freigabe-Anfragen. Bitte später noch einmal oder den Code vom Hauptgerät nehmen.", 429);
          }
          const vorgangNeu = randomToken();
          const hashNeu = await zfMac("bestaetigung:" + vorgangNeu);
          if (!hashNeu) {
            return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.", 503);
          }
          const zahl2 = 10 + crypto.getRandomValues(new Uint32Array(1))[0] % 90;
          const {error: error} = await db.from("commons_anmeldung_offen").insert({
            vorgang_hash: hashNeu,
            commons_user: me.id,
            zweck: "bestaetigung",
            sitzung_id: sitzung.id,
            status: "wartet",
            zahl: zahl2,
            freigabe_id: crypto.randomUUID(),
            laeuft_ab_am: new Date(Date.now() + 3 * 6e4).toISOString(),
            ip_kurz: ipKurz(ipOf(req)),
            ua: uaVon(req)
          });
          if (error) {
            return fail(spalteFehlt(error) ? ohne036Text() : "Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          background(sendPush(me.id, {
            t: "freigabe",
            title: "Bestätigung wartet auf Freigabe",
            body: "Öffne COMMONS auf deinem Hauptgerät und gib dort die Zahl ein."
          }, {
            ttl: 300,
            urgency: "high"
          }));
          background(poke(me.id, {
            t: "freigabe"
          }));
          return ok({
            vorgang: vorgangNeu,
            zahl: zahl2,
            wartet: true
          });
        }
        const abgelaufen = () => fail("Die Anfrage ist abgelaufen.", 410);
        const vorgang = String(body.vorgang);
        if (!/^[0-9a-f]{48}$/.test(vorgang)) {
          return abgelaufen();
        }
        const vorgangHash = await zfMac("bestaetigung:" + vorgang);
        if (!vorgangHash) {
          return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.", 503);
        }
        if (body.abbrechen === true) {
          leiseFrage = true;
          await db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).eq("commons_user", me.id).eq("sitzung_id", sitzung.id);
          return ok({
            ok: true,
            abgebrochen: true
          });
        }
        const {data: z, error: ez} = await db.from("commons_anmeldung_offen").select("status, zahl, laeuft_ab_am, zweck, sitzung_id").eq("vorgang_hash", vorgangHash).eq("commons_user", me.id).maybeSingle();
        if (ez) {
          return fail(spalteFehlt(ez) ? ohne036Text() : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!z || z.zweck !== "bestaetigung" || String(z.sitzung_id) !== sitzung.id) {
          return abgelaufen();
        }
        if (!(Date.now() < new Date(String(z.laeuft_ab_am)).getTime())) {
          background(db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).then(() => {}, () => {}));
          return abgelaufen();
        }
        if (z.status === "wartet") {
          leiseFrage = true;
          return ok({
            wartet: true,
            zahl: Number(z.zahl)
          });
        }
        if (z.status === "zugelassen") {
          const {data: eingeloest, error: ee} = await db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash).eq("status", "zugelassen").select("vorgang_hash");
          if (ee) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!eingeloest || !eingeloest.length) {
            return abgelaufen();
          }
          const {error: error} = await db.from("commons_device_tokens").update({
            stufe: 2,
            faktor_am: (new Date).toISOString()
          }).eq("token_hash", sitzung.hash);
          if (error) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          protokollArt = "freigabe";
          return ok({
            ok: true,
            stufe: 2
          });
        }
        if (z.status === "abgelehnt") {
          await db.from("commons_anmeldung_offen").delete().eq("vorgang_hash", vorgangHash);
          return fail("Auf deinem Hauptgerät abgelehnt.", 400);
        }
        return abgelaufen();
      }

     case "freigabe_offen":
      {
        if (!sitzung.haupt) {
          return ok({
            anfragen: []
          });
        }
        const {data: data, error: error} = await db.from("commons_anmeldung_offen").select("freigabe_id, zweck, erstellt_am, laeuft_ab_am, ua, ip_kurz").eq("commons_user", me.id).eq("status", "wartet").gt("laeuft_ab_am", (new Date).toISOString()).order("erstellt_am", {
          ascending: false
        }).limit(5);
        if (error) {
          if (spalteFehlt(error) || tabelleFehlt(error)) {
            return ok({
              anfragen: []
            });
          }
          return fail("Die Anfragen ließen sich gerade nicht laden.", 503);
        }
        return ok({
          anfragen: (data || []).map(a => ({
            id: a.freigabe_id,
            zweck: a.zweck === "bestaetigung" ? "bestaetigung" : "anmeldung",
            erstellt_am: a.erstellt_am,
            laeuft_ab_am: a.laeuft_ab_am,
            geraet: geraetGrob(String(a.ua || "")),
            netz: a.ip_kurz || null
          }))
        });
      }

     case "freigabe_entscheiden":
      {
        if (await gebremst("fent:" + me.id, 30, 3600, true)) {
          return fail("Zu viele Versuche. Bitte später noch einmal.", 429);
        }
        if (sitzung.wege && sitzung.wege.ohne036) {
          return fail(ohne036Text(), 503);
        }
        const erledigt = () => fail("Diese Anfrage ist schon erledigt oder abgelaufen.", 410);
        const fid = String(body.id || "").toLowerCase();
        if (!UUID_MUSTER.test(fid)) {
          return erledigt();
        }
        const ja = body.ja === true;
        const zahlRoh = String(body.zahl ?? "").trim();
        const zahl2 = /^\d{1,3}$/.test(zahlRoh) ? Number(zahlRoh) : NaN;
        if (ja && !Number.isInteger(zahl2)) {
          return fail("Bitte gib die Zahl ein, die das andere Gerät zeigt.", 400);
        }
        const {data: z, error: ez} = await db.from("commons_anmeldung_offen").select("status, zahl, laeuft_ab_am, zweck, ua, ip_kurz").eq("freigabe_id", fid).eq("commons_user", me.id).maybeSingle();
        if (ez) {
          return fail(spalteFehlt(ez) ? ohne036Text() : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!z || z.status !== "wartet" || !(Date.now() < new Date(String(z.laeuft_ab_am)).getTime())) {
          return erledigt();
        }
        const text2 = "commons-freigabe-v1|" + fid + "|" + (ja ? String(zahl2) : "0") + "|" + (ja ? "ja" : "nein");
        const passt = await signaturPasst(me.id, text2, body.signatur);
        if (passt === null) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!passt) {
          await sleep(300);
          return fail("Nur dein Hauptgerät kann das freigeben.", 403);
        }
        const zweck = z.zweck === "bestaetigung" ? "bestaetigung" : "anmeldung";
        const anmeldung = zweck === "anmeldung";
        const jetztIso = (new Date).toISOString();
        const umstellen = async status => {
          const {data: data, error: error} = await db.from("commons_anmeldung_offen").update({
            status: status,
            entschieden_am: jetztIso
          }).eq("freigabe_id", fid).eq("commons_user", me.id).eq("status", "wartet").select("freigabe_id");
          if (error) {
            return null;
          }
          return !!(data && data.length);
        };
        const zeit = (new Date).toLocaleString("de-DE", {
          timeZone: "Europe/Berlin",
          dateStyle: "medium",
          timeStyle: "short"
        });
        const woher = "\n\nGeraet der Anfrage: " + geraetGrob(String(z.ua || "")) + "\nNetz (grob): " + (z.ip_kurz || "unbekannt") + "\nZeit: " + zeit;
        if (ja && zahl2 !== Number(z.zahl)) {
          const u2 = await umstellen("abgelehnt");
          if (u2 === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!u2) {
            return erledigt();
          }
          protokoll(req, me.id, "freigabe", "falsche_zahl", {
            zweck: zweck
          });
          adminWarnen("freigabe_nein:" + me.id, "Freigabe abgelehnt: " + me.handle, "auf dem Hauptgerät von " + me.handle + " wurde eben eine " + (anmeldung ? "Anmeldung" : "Bestätigung") + " wegen einer falschen Zahl abgelehnt." + woher + "\n\nEin Tippfehler, oder jemand kennt den Zugangscode und hofft auf ein blindes Zulassen. Der Besitzer ist gewarnt.", "Freigabe abgelehnt bei " + me.handle + " (falsche Zahl).");
          background(systemPost(me.id, me.handle, anmeldung ? "Anmeldung abgelehnt: falsche Zahl" : "Bestätigung abgelehnt: falsche Zahl", "Salam " + me.name + ",\n\nauf deinem Hauptgerät wurde eben bei einer " + (anmeldung ? "Anmeldung auf einem neuen Gerät" : "Bestätigung für ein anderes Gerät") + " eine falsche Zahl eingegeben. Die Anfrage ist abgelehnt." + woher + "\n\n" + (anmeldung ? 'War das nicht deine eigene Anmeldung? Dann kennt jemand deinen Zugangscode. Erzeuge im Profil unter "Zugangscode" sofort einen neuen.' : "Hast du die Bestätigung nicht selbst angefragt? Dann ist ein fremdes Gerät bei deinem Konto angemeldet. " + WAS_TUN) + "\n\nDein COMMONS", "Falsche Zahl, Anfrage abgelehnt. Warst du das nicht? Neuen Zugangscode erzeugen."));
          return ok({
            error: "Die Zahl stimmt nicht. Die Anfrage ist abgelehnt.",
            falsche_zahl: true
          }, 400);
        }
        if (ja) {
          const u2 = await umstellen("zugelassen");
          if (u2 === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!u2) {
            return erledigt();
          }
          background(db.from("commons_freigabe_geraet").update({
            zuletzt_am: jetztIso
          }).eq("commons_user", me.id).then(() => {}, () => {}));
          protokoll(req, me.id, "freigabe", "zugelassen", {
            zweck: zweck
          });
          return ok({
            ok: true,
            zugelassen: true
          });
        }
        const u = await umstellen("abgelehnt");
        if (u === null) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!u) {
          return erledigt();
        }
        protokoll(req, me.id, "freigabe", "abgelehnt", {
          zweck: zweck
        });
        adminWarnen("freigabe_nein:" + me.id, "Freigabe abgelehnt: " + me.handle, "auf dem Hauptgerät von " + me.handle + " wurde eben eine " + (anmeldung ? "Anmeldung" : "Bestätigung") + " abgelehnt." + woher + "\n\nWer eine Anmeldung beginnt, hat den Zugangscode schon eingegeben. Der Besitzer ist gewarnt.", "Freigabe abgelehnt bei " + me.handle + ".");
        if (anmeldung) {
          background(systemPost(me.id, me.handle, "Du hast eine Anmeldung abgelehnt", "Salam " + me.name + ",\n\ndu hast eben auf deinem Hauptgerät eine Anmeldung abgelehnt." + woher + '\n\nWer eine Anmeldung beginnt, hat deinen Zugangscode schon eingegeben. Warst du das nicht selbst? Dann kennt jemand deinen Code: erzeuge im Profil unter "Zugangscode" sofort einen neuen.\n\nDein COMMONS', "Anmeldung abgelehnt. Warst du das nicht? Sofort neuen Zugangscode erzeugen."));
        }
        return ok({
          ok: true,
          abgelehnt: true
        });
      }

     case "freigabe_einrichten":
      {
        if (!await zweiFaktorSchluessel()) {
          return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server noch nicht eingerichtet. Der Admin muss sie erst freischalten.", 503);
        }
        if (!sitzung.haupt) {
          return fail("Zwei-Faktor richtest du auf deinem Hauptgerät ein.", 400);
        }
        const vorher = await faktorWege(me.id);
        if (!vorher) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (vorher.ohne036) {
          return fail(ohne036Text(), 503);
        }
        if (await gebremst("zfstart:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        const erster = !wegeAktiv(vorher);
        if (erster && typeof body.reserve !== "boolean") {
          return fail("Diese Fassung von COMMONS ist zu alt zum Einschalten. Bitte im Profil unter Fassung „Neueste Fassung laden“ tippen, dann noch einmal.", 400);
        }
        const mitReserve = erster && body.reserve === true;
        {
          const regel = regelDazu(vorher, mitReserve ? [ "freigabe", "reserve" ] : [ "freigabe" ]);
          if (regel) {
            return fail(regel, 400);
          }
        }
        if (erster) {
          const passt = await zugangscodePasst(me.id, body.zugangscode);
          if (passt === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!passt) {
            await sleep(400);
            return fail("Der Zugangscode stimmt nicht.", 403);
          }
        }
        if (!await schluesselAusXY(body.x, body.y)) {
          return fail("Der Schlüssel dieses Geräts ist ungültig. Bitte lade die Seite neu und versuche es noch einmal.", 400);
        }
        if (mitReserve && !await reserveWahlSetzen(me.id, true)) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const jetztIso = (new Date).toISOString();
        const {error: error} = await db.from("commons_freigabe_geraet").upsert({
          commons_user: me.id,
          x: body.x,
          y: body.y,
          name: geraetGrob(uaVon(req)),
          seit: jetztIso,
          letzte_zeit: 0,
          zuletzt_am: null
        }, {
          onConflict: "commons_user"
        });
        if (error) {
          if (mitReserve) {
            await reserveWahlSetzen(me.id, false);
          }
          return fail(tabelleFehlt(error) ? ohne036Text() : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!vorher.freigabe && await r1Ueberzogen(me.id, mitReserve ? [ "freigabe", "reserve" ] : [ "freigabe" ], erster)) {
          await db.from("commons_freigabe_geraet").delete().eq("commons_user", me.id).eq("x", String(body.x));
          if (mitReserve) {
            await reserveWahlSetzen(me.id, false);
          }
          return fail(R1_RENNEN_TEXT, 409);
        }
        if (!erster) {
          background(systemPost(me.id, me.handle, "Freigabe auf dem Hauptgerät eingerichtet", "Salam " + me.name + ",\n\nAnmeldungen auf neuen Geräten gibst du ab jetzt auf diesem Gerät frei: " + geraetGrob(uaVon(req)) + ", Netz (grob) " + ipKurz(ipOf(req)) + ". Ein früher eingerichteter Freigabe-Schlüssel gilt nicht mehr.\n\nWarst du das nicht? Dann melde dich sofort beim Admin.\n\nDein COMMONS", "Freigabe auf dem Hauptgerät eingerichtet."));
          return ok({
            ok: true,
            erster: false
          });
        }
        const folgen = await ersterFaktor(req, me, sitzung.hash, mitReserve, "deine Freigabe auf dem Hauptgerät");
        return ok({
          ok: true,
          erster: true,
          abgemeldet: folgen.abgemeldet,
          reserve: folgen.reserve,
          reserve_fehlt: folgen.reserve_fehlt
        });
      }

     case "freigabe_aus":
      {
        const vorher = await faktorWege(me.id);
        if (!vorher) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (vorher.ohne036) {
          return fail(ohne036Text(), 503);
        }
        if (!vorher.freigabe) {
          return ok({
            ok: true,
            aktiv: !!wegeAktiv(vorher),
            wege: wegeAus(vorher)
          });
        }
        {
          const regel = regelWeg(vorher, "freigabe");
          if (regel) {
            return fail(regel, 400);
          }
        }
        const rest = wegeMenge(vorher).filter(x => x !== "freigabe");
        const letzter = !rest.length;
        if (letzter) {
          if (pflichtKonto(me)) {
            return fail(PFLICHT_TEXT, 403);
          }
          if (!await zweiFaktorAllesWeg(me.id)) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
        } else {
          const {data: weg, error: error} = await db.from("commons_freigabe_geraet").delete().eq("commons_user", me.id).select("commons_user, x, y, name, seit, zuletzt_am, letzte_zeit");
          if (error) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          const alteZeile = (weg || [])[0];
          if (!alteZeile) {
            const jetzt = await faktorWege(me.id) || {
              ...vorher,
              freigabe: false
            };
            return ok({
              ok: true,
              aktiv: !!wegeAktiv(jetzt),
              wege: wegeAus(jetzt)
            });
          }
          if (await geraetWegFehlt(me.id) === true) {
            return await entfernenZuruecknehmen(me, "commons_freigabe_geraet", alteZeile);
          }
          await db.from("commons_anmeldung_offen").delete().eq("commons_user", me.id).in("status", [ "wartet", "zugelassen" ]);
        }
        background(systemPost(me.id, me.handle, letzter ? "Zwei-Faktor-Anmeldung ist ausgeschaltet" : "Freigabe auf dem Hauptgerät ist ausgeschaltet", "Salam " + me.name + ",\n\nfuer dein Konto wurde eben die Freigabe auf dem Hauptgerät ausgeschaltet." + (letzter ? " Sie war dein letzter Weg: ab jetzt genügt wieder der Zugangscode allein." : " Es bleibt: " + rest.map(x => WEG_TEXT[x].replace(/^(die|den) /, "")).join(" und ") + ".") + "\n\nGeraet: " + geraetGrob(uaVon(req)) + "\nNetz (grob): " + ipKurz(ipOf(req)) + "\n\n" + WAS_TUN + "\n\nDein COMMONS", letzter ? "Zwei-Faktor-Anmeldung ausgeschaltet." : "Freigabe ausgeschaltet."));
        return ok({
          ok: true,
          aktiv: !letzter,
          wege: letzter ? WEGE_AUS : {
            ...wegeAus(vorher),
            freigabe: false
          }
        });
      }

     case "passkey_frage":
      {
        if (limited("pfrage:" + me.id, 60, 6e5)) {
          return fail("Zu viele Versuche. Bitte kurz warten.", 429);
        }
        const w = sitzung.wege;
        if (!w) {
          return fail("Die Sicherheitsprüfung ist gerade nicht möglich. Bitte gleich noch einmal.", 503);
        }
        if (w.ohne037) {
          return fail(ohne037Text(), 503);
        }
        if (!sitzung.id) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const zweck = body.zweck === "anlegen" ? "anlegen" : body.zweck === "bestaetigung" ? "bestaetigung" : "";
        if (!zweck) {
          return fail("Diese Anfrage gibt es nicht.", 400);
        }
        if (zweck === "bestaetigung" && !w.passkey) {
          return fail("Für dein Konto ist kein Passkey eingetragen.", 400);
        }
        const zeit = Date.now();
        const challenge = await passkeyChallenge(zweck, sitzung.id, zeit);
        if (!challenge) {
          return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server gerade nicht verfügbar. Bitte später noch einmal oder den Admin fragen.", 503);
        }
        return ok({
          challenge: challenge,
          zeit: zeit,
          rp_id: passkeyOrt(req.headers.get("origin")).rpId,
          user: {
            id: bytesToB64url(uuidBytes(me.id)),
            name: me.handle,
            displayName: me.name
          },
          ausschliessen: w.passkeyIds,
          erlauben: w.passkeyIds
        });
      }

     case "passkey_anlegen":
      {
        if (!await zweiFaktorSchluessel()) {
          return fail("Die Zwei-Faktor-Anmeldung ist auf dem Server noch nicht eingerichtet. Der Admin muss sie erst freischalten.", 503);
        }
        if (!sitzung.id) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const vorher = await faktorWege(me.id);
        if (!vorher) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (vorher.ohne037) {
          return fail(ohne037Text(), 503);
        }
        if (await gebremst("zfstart:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal.", 429);
        }
        const erster = !wegeAktiv(vorher);
        const mitReserve = erster && body.reserve === true;
        if (vorher.passkey) {
          if (vorher.passkeyIds.length >= PASSKEY_MAX) {
            return fail("Höchstens fünf Passkeys. Entferne zuerst einen.", 400);
          }
        } else {
          const regel = regelDazu(vorher, mitReserve ? [ "passkey", "reserve" ] : [ "passkey" ]);
          if (regel) {
            return fail(regel, 400);
          }
        }
        if (erster) {
          const passt = await zugangscodePasst(me.id, body.zugangscode);
          if (passt === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!passt) {
            await sleep(400);
            return fail("Der Zugangscode stimmt nicht.", 403);
          }
        }
        const neu = await passkeyAnlegenPruefen(body, sitzung.id);
        if ("fehler" in neu) {
          if (neu.status === 400) {
            await sleep(300);
          }
          return fail(neu.fehler, neu.status);
        }
        const transporte = Array.isArray(body.transports) ? body.transports.filter(t => typeof t === "string" && PASSKEY_TRANSPORTE.indexOf(t) >= 0).slice(0, 6) : [];
        if (mitReserve && !await reserveWahlSetzen(me.id, true)) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const {error: error} = await db.from("commons_passkey").insert({
          credential_id: neu.credId,
          commons_user: me.id,
          alg: neu.alg,
          schluessel: neu.jwk,
          sign_count: neu.zaehler,
          name: geraetGrob(uaVon(req)),
          transports: transporte.length ? transporte : null,
          erstellt_am: (new Date).toISOString(),
          zuletzt_am: null,
          letzte_zeit: 0
        });
        if (error) {
          if (mitReserve) {
            await reserveWahlSetzen(me.id, false);
          }
          if (String(error.code) === "23505") {
            return fail("Dieser Passkey ist schon eingetragen.", 400);
          }
          return fail(tabelleFehlt(error) ? ohne037Text() : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        {
          const {count: count} = await db.from("commons_passkey").select("credential_id", {
            count: "exact",
            head: true
          }).eq("commons_user", me.id);
          if ((count || 0) > PASSKEY_MAX) {
            await db.from("commons_passkey").delete().eq("credential_id", neu.credId).eq("commons_user", me.id);
            return fail("Höchstens fünf Passkeys. Entferne zuerst einen.", 400);
          }
        }
        if (!vorher.passkey && await r1Ueberzogen(me.id, mitReserve ? [ "passkey", "reserve" ] : [ "passkey" ], erster)) {
          await db.from("commons_passkey").delete().eq("credential_id", neu.credId).eq("commons_user", me.id);
          if (mitReserve) {
            await reserveWahlSetzen(me.id, false);
          }
          return fail(R1_RENNEN_TEXT, 409);
        }
        const kennung = {
          id: neu.credId.slice(0, 16),
          credential_id: neu.credId
        };
        if (!erster) {
          background(systemPost(me.id, me.handle, "Passkey eingetragen", "Salam " + me.name + ",\n\nfuer deine Zwei-Faktor-Anmeldung wurde eben ein Passkey eingetragen: " + geraetGrob(uaVon(req)) + ", Netz (grob) " + ipKurz(ipOf(req)) + '.\n\nWarst du das nicht? Dann entferne ihn im Profil unter "Zwei-Faktor-Anmeldung" und melde dich beim Admin.\n\nDein COMMONS', "Passkey eingetragen."));
          return ok({
            ok: true,
            erster: false,
            ...kennung,
            wege: {
              ...wegeAus(vorher),
              passkey: true
            }
          });
        }
        const folgen = await ersterFaktor(req, me, sitzung.hash, mitReserve, "deinen Passkey (Face ID, Fingerabdruck oder Geräte-PIN)");
        return ok({
          ok: true,
          erster: true,
          ...kennung,
          abgemeldet: folgen.abgemeldet,
          reserve: folgen.reserve,
          reserve_fehlt: folgen.reserve_fehlt,
          wege: {
            ...WEGE_AUS,
            passkey: true,
            reserve: mitReserve
          }
        });
      }

     case "passkey_weg":
      {
        const vorher = await faktorWege(me.id);
        if (!vorher) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (vorher.ohne037) {
          return fail(ohne037Text(), 503);
        }
        const roh = String(body.credential_id || body.id || "");
        if (!/^[A-Za-z0-9_-]{16,1024}$/.test(roh)) {
          return fail("Diesen Passkey gibt es nicht.", 400);
        }
        let ziel = vorher.passkeyIds.find(x => x === roh) || "";
        if (!ziel && roh.length === 16) {
          const treffer = vorher.passkeyIds.filter(x => x.slice(0, 16) === roh);
          if (treffer.length === 1) {
            ziel = treffer[0];
          }
        }
        if (!ziel) {
          return ok({
            ok: true,
            aktiv: !!wegeAktiv(vorher),
            wege: wegeAus(vorher)
          });
        }
        const letzter = vorher.passkeyIds.length === 1;
        if (letzter) {
          const regel = regelWeg(vorher, "passkey");
          if (regel) {
            return fail(regel, 400);
          }
        }
        const ganzAus = letzter && wegeMenge(vorher).filter(x => x !== "passkey").length === 0;
        if (ganzAus) {
          if (pflichtKonto(me)) {
            return fail(PFLICHT_TEXT, 403);
          }
          if (!await zweiFaktorAllesWeg(me.id)) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
        } else {
          const {data: weg, error: error} = await db.from("commons_passkey").delete().eq("credential_id", ziel).eq("commons_user", me.id).select("credential_id, commons_user, alg, schluessel, sign_count, name, transports, erstellt_am, zuletzt_am, letzte_zeit");
          if (error) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          const alteZeile = (weg || [])[0];
          if (!alteZeile) {
            const jetzt = await faktorWege(me.id) || vorher;
            return ok({
              ok: true,
              aktiv: !!wegeAktiv(jetzt),
              wege: wegeAus(jetzt)
            });
          }
          if (await geraetWegFehlt(me.id) === true) {
            return await entfernenZuruecknehmen(me, "commons_passkey", alteZeile);
          }
        }
        const nachher = ganzAus ? null : await faktorWege(me.id);
        background(systemPost(me.id, me.handle, ganzAus ? "Zwei-Faktor-Anmeldung ist ausgeschaltet" : "Passkey entfernt", "Salam " + me.name + ",\n\nfuer dein Konto wurde eben ein Passkey entfernt." + (ganzAus ? " Er war dein letzter Weg: ab jetzt genügt wieder der Zugangscode allein." : "") + "\n\nGeraet: " + geraetGrob(uaVon(req)) + "\nNetz (grob): " + ipKurz(ipOf(req)) + "\n\n" + WAS_TUN + "\n\nDein COMMONS", ganzAus ? "Zwei-Faktor-Anmeldung ausgeschaltet." : "Passkey entfernt."));
        return ok({
          ok: true,
          aktiv: !ganzAus,
          wege: ganzAus ? WEGE_AUS : nachher ? wegeAus(nachher) : {
            ...wegeAus(vorher),
            passkey: vorher.passkeyIds.length > 1
          }
        });
      }

     case "zweifaktor_wahl":
      {
        if (typeof body.reserve !== "boolean") {
          return fail("Bitte sag, ob die Reservecodes an oder aus sein sollen.", 400);
        }
        const vorher = await faktorWege(me.id);
        if (!vorher) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!wegeAktiv(vorher)) {
          return fail("Für dein Konto ist keine Zwei-Faktor-Anmeldung eingeschaltet.", 400);
        }
        if (body.reserve) {
          if (vorher.reserve) {
            return ok({
              ok: true,
              wege: wegeAus(vorher),
              reserve: [],
              schon: true
            });
          }
          const regel2 = regelDazu(vorher, [ "reserve" ]);
          if (regel2) {
            return fail(regel2, 400);
          }
          if (!await reserveWahlSetzen(me.id, true)) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          const codes = await reserveNeu(me.id);
          if (await r1Ueberzogen(me.id, [ "reserve" ])) {
            await db.from("commons_zweitfaktor_reserve").delete().eq("commons_user", me.id);
            await reserveWahlSetzen(me.id, false);
            return fail(R1_RENNEN_TEXT, 409);
          }
          protokollReserve = true;
          background(systemPost(me.id, me.handle, "Reservecodes eingeschaltet", "Salam " + me.name + ",\n\nfuer deine Zwei-Faktor-Anmeldung gibt es ab jetzt zehn Reservecodes. Heb sie gut auf, getrennt von deinen Geräten. Jeder gilt genau einmal.\n\nGeraet: " + geraetGrob(uaVon(req)) + "\nNetz (grob): " + ipKurz(ipOf(req)) + "\n\n" + WAS_TUN + "\n\nDein COMMONS", "Reservecodes eingeschaltet."));
          return ok({
            ok: true,
            wege: {
              ...wegeAus(vorher),
              reserve: true
            },
            reserve: codes || [],
            reserve_fehlt: !codes
          });
        }
        if (!vorher.reserve) {
          return ok({
            ok: true,
            wege: wegeAus(vorher)
          });
        }
        const regel = regelWeg(vorher, "reserve");
        if (regel) {
          return fail(regel, 400);
        }
        const {error: er} = await db.from("commons_zweitfaktor_reserve").delete().eq("commons_user", me.id);
        if (er && !tabelleFehlt(er)) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!await reserveWahlSetzen(me.id, false)) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        protokollReserve = false;
        background(systemPost(me.id, me.handle, "Reservecodes ausgeschaltet", "Salam " + me.name + ",\n\nfuer deine Zwei-Faktor-Anmeldung gibt es ab jetzt keine Reservecodes mehr; die bisherigen gelten nicht mehr. Ohne Reservecodes hilft bei Verlust nur der Admin.\n\nGeraet: " + geraetGrob(uaVon(req)) + "\nNetz (grob): " + ipKurz(ipOf(req)) + "\n\n" + WAS_TUN + "\n\nDein COMMONS", "Reservecodes ausgeschaltet."));
        return ok({
          ok: true,
          wege: {
            ...wegeAus(vorher),
            reserve: false
          }
        });
      }

     case "geraet_abmelden":
      {
        const gid = String(body.id || "");
        if (!UUID_MUSTER.test(gid)) {
          return fail("Dieses Gerät gibt es nicht.");
        }
        const {data: weg, error: error} = await db.from("commons_device_tokens").delete().eq("user_id", me.id).eq("id", gid).select("token_hash");
        background(pushAbosAufraeumen(me.id));
        if (error) {
          return fail("Das Abmelden ging gerade nicht. Bitte noch einmal.", 503);
        }
        return ok({
          ok: true,
          abgemeldet: (weg || []).length,
          dieses: gid === sitzung.id
        });
      }

     case "protokoll_meine":
      {
        const {data: data, error: error} = await db.from("commons_protokoll").select("zeit, aktion, ergebnis, ip_kurz, ua_kurz, details").eq("commons_user", me.id).order("zeit", {
          ascending: false
        }).limit(30);
        if (error) {
          return fail("Der Verlauf ließ sich gerade nicht laden.", 503);
        }
        const ausDetails = d => {
          if (!d || typeof d !== "object") {
            return null;
          }
          const q = d;
          const raus = {};
          if (typeof q.art === "string" && /^(code|reserve|geraet|freigabe|passkey|code_neu|zweifaktor_zurueck)$/.test(q.art)) {
            raus.art = q.art;
          }
          if (typeof q.reserve === "boolean") {
            raus.reserve = q.reserve;
          }
          if (typeof q.ziel === "string" && /^[a-z0-9._-]{1,20}$/.test(q.ziel)) {
            raus.ziel = q.ziel;
          }
          if (typeof q.zweck === "string" && /^(anmeldung|bestaetigung)$/.test(q.zweck)) {
            raus.zweck = q.zweck;
          }
          if (typeof q.faktor === "string" && /^(noetig|einrichten)$/.test(q.faktor)) {
            raus.faktor = q.faktor;
          }
          if (typeof q.admin === "string" && /^[a-z0-9._-]{1,20}$/.test(q.admin)) {
            raus.admin = q.admin;
          }
          return Object.keys(raus).length ? raus : null;
        };
        return ok({
          eintraege: (data || []).map(e => ({
            zeit: e.zeit,
            aktion: e.aktion,
            ergebnis: e.ergebnis,
            ip_kurz: e.ip_kurz || null,
            geraet: geraetGrob(String(e.ua_kurz || "")),
            details: ausDetails(e.details)
          }))
        });
      }

     case "wallet_tresor_stand":
      {
        const {data: data, error: error} = await db.from("commons_wallet_tresor").select("erstellt_am, geholt, zuletzt_geholt").eq("commons_user", me.id).maybeSingle();
        if (error) {
          return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        if (!data) {
          return ok({
            da: false
          });
        }
        return ok({
          da: true,
          erstellt_am: data.erstellt_am,
          geholt: data.geholt,
          zuletzt_geholt: data.zuletzt_geholt
        });
      }

     case "find_user":
      {
        if (await gebremst("find:" + me.id, 30, 3600)) {
          return fail("Zu viele Suchen. Bitte später noch einmal.", 429);
        }
        const handle = normalizeHandle(String(body.q || ""));
        if (!handle) {
          return fail("Bitte eine gültige COMMONS-Adresse eingeben (name@" + MAIL_DOMAIN + ").");
        }
        const {data: prof} = await db.from("commons_profiles").select(PROFILE_COLS).eq("handle", handle).maybeSingle();
        if (!prof || prof.handle === "commons") {
          return fail("Kein Konto mit dieser Adresse gefunden.", 404);
        }
        if (prof.id === me.id) {
          return fail("Das ist deine eigene Adresse.");
        }
        return ok({
          user: pubFremd(prof)
        });
      }

     case "mail_list":
      {
        const folder = String(body.folder || "inbox");
        let sternIds = null;
        if (folder === "stern") {
          const {data: st, error: se} = await db.from("commons_mail_sterne").select("mail").eq("wer", me.id).order("created_at", {
            ascending: false
          }).limit(200);
          if (se) {
            return tabelleFehlt(se) ? ok({
              mails: [],
              sterne_fehlen: true
            }) : fail("Die Favoriten ließen sich nicht laden.", 503);
          }
          sternIds = (st || []).map(r => String(r.mail));
          if (!sternIds.length) {
            return ok({
              mails: []
            });
          }
        }
        let q = db.from("commons_mails").select("*").order("created_at", {
          ascending: false
        }).limit(50);
        if (sternIds) {
          q = q.in("id", sternIds).eq("is_draft", false);
        } else if (folder === "sent") {
          q = q.eq("from_user", me.id).eq("is_draft", false).eq("del_sender", false);
        } else if (folder === "drafts") {
          q = q.eq("from_user", me.id).eq("is_draft", true);
        } else {
          q = q.eq("to_user", me.id).eq("is_draft", false).eq("del_recipient", false);
        }
        const {data: roh} = await q;
        const data = sternIds ? (roh || []).filter(x => x.to_user === me.id && !x.del_recipient || x.from_user === me.id && !x.del_sender) : roh;
        const liste = await attachNames(data || []);
        if (liste.length) {
          const {data: meine} = await db.from("commons_mail_sterne").select("mail").eq("wer", me.id).in("mail", liste.map(x => String(x.id)));
          const mitStern = new Set((meine || []).map(r => String(r.mail)));
          for (const x of liste) {
            const rec = x;
            rec.stern = mitStern.has(String(rec.id));
          }
        }
        const idsM = liste.map(x => String(x.id));
        if (idsM.length) {
          const {data: an} = await db.from("commons_mail_anhaenge").select("mail").in("mail", idsM);
          const zaehler = new Map;
          for (const r of an || []) {
            const k = String(r.mail);
            zaehler.set(k, (zaehler.get(k) || 0) + 1);
          }
          for (const x of liste) {
            const rec = x;
            rec.anhaenge = zaehler.get(String(rec.id)) || 0;
          }
        }
        return ok({
          mails: liste
        });
      }

     case "mail_get":
      {
        const {data: m} = await db.from("commons_mails").select("*").eq("id", String(body.id || "")).maybeSingle();
        if (!m || m.from_user !== me.id && m.to_user !== me.id) {
          return fail("Nicht gefunden.", 404);
        }
        if (m.to_user === me.id && !m.read_at) {
          await db.from("commons_mails").update({
            read_at: (new Date).toISOString()
          }).eq("id", m.id);
        }
        const merged = await attachNames([ m ]);
        const {data: an} = await db.from("commons_mail_anhaenge").select("id,art,name,typ,größe,dauer").eq("mail", m.id).order("created_at", {
          ascending: true
        });
        return ok({
          mail: merged[0],
          anhaenge: an || []
        });
      }

     case "mail_anhang":
      {
        const aid = String(body.anhang_id || "");
        if (!UUID_MUSTER.test(aid)) {
          return fail("Welcher Anhang?");
        }
        const {data: a} = await db.from("commons_mail_anhaenge").select("id,mail,art,name,typ,dauer,daten").eq("id", aid).maybeSingle();
        if (!a) {
          return fail("Anhang nicht gefunden.", 404);
        }
        const {data: m2} = await db.from("commons_mails").select("id,from_user,to_user").eq("id", String(a.mail)).maybeSingle();
        if (!m2 || m2.from_user !== me.id && m2.to_user !== me.id) {
          return fail("Das ist nicht deine Post.", 403);
        }
        const typRoh = String(a.typ || "").toLowerCase();
        const typ = MIME_MUSTER.test(typRoh) ? typRoh : "application/octet-stream";
        return ok({
          id: a.id,
          art: a.art,
          name: anhangNamePost(a.name),
          typ: typ,
          dauer: a.dauer,
          daten: a.daten
        });
      }

     case "draft_save":
      {
        const to = String(body.to || "").trim().toLowerCase().slice(0, 120);
        const subject = String(body.subject || "").trim().slice(0, LIMIT.subject);
        const mailBody = String(body.body || "").slice(0, LIMIT.mailBody);
        const id = body.id ? String(body.id) : null;
        if (id) {
          const {data: old} = await db.from("commons_mails").select("id, from_user, is_draft").eq("id", id).maybeSingle();
          if (!old || old.from_user !== me.id || !old.is_draft) {
            return fail("Entwurf nicht gefunden.", 404);
          }
          await db.from("commons_mails").update({
            to_addr: to,
            subject: subject,
            body: mailBody
          }).eq("id", id);
          return ok({
            id: id
          });
        }
        const {data: row} = await db.from("commons_mails").insert({
          from_user: me.id,
          to_addr: to,
          subject: subject,
          body: mailBody,
          is_draft: true
        }).select("id").maybeSingle();
        return ok({
          id: row ? row.id : null
        });
      }

     case "mail_send":
      {
        if (limited("mail:" + me.id, 20, 6e4)) {
          return fail("Zu viel Post auf einmal. Kurz durchatmen.", 429);
        }
        const handle = normalizeHandle(String(body.to || ""));
        if (!handle) {
          return fail("Empfänger bitte als COMMONS-Adresse angeben (name@" + MAIL_DOMAIN + ").");
        }
        const subject = String(body.subject || "").trim().slice(0, LIMIT.subject);
        const mailBody = String(body.body || "").slice(0, LIMIT.mailBody);
        const roh = Array.isArray(body.anhaenge) ? body.anhaenge : [];
        if (roh.length > 6) {
          return fail("Höchstens sechs Anhänge je Nachricht.");
        }
        const gepruefte = [];
        let summe = 0;
        for (const x of roh) {
          const a = x || {};
          const art = String(a.art || "");
          if (!ARTEN_ANHANG.has(art)) {
            return fail("Unbekannte Art von Anhang.");
          }
          const daten = String(a.daten || "");
          if (!daten) {
            return fail("Ein Anhang ist leer.");
          }
          if (!/^[A-Za-z0-9+/]+={0,2}$/.test(daten)) {
            return fail("Ein Anhang ist nicht lesbar.");
          }
          if (daten.length > LIMIT.anhangB64) {
            return fail("Ein Anhang ist zu groß. Höchstens rund ein Megabyte je Stück.", 413);
          }
          summe += daten.length;
          if (summe > LIMIT.anhangB64 * 3) {
            return fail("Zusammen sind die Anhänge zu groß. Höchstens rund drei Megabyte.", 413);
          }
          const typ = anhangTypPost(art, String(a.typ || ""));
          if (!typ) {
            return fail(art === "foto" ? "Dieses Bildformat geht als Bild nicht. Erlaubt sind JPEG, PNG, WebP und GIF." : art === "ton" ? "Dieses Tonformat geht als Ton nicht. Häng es als Datei an." : "Ein Anhang hat kein lesbares Format.");
          }
          const dauerRoh = Number(a.dauer);
          gepruefte.push({
            art: art,
            name: anhangNamePost(a.name),
            typ: typ,
            groesse: Math.round(daten.length * 3 / 4),
            dauer: art === "ton" && Number.isFinite(dauerRoh) && dauerRoh >= 0 && dauerRoh <= LIMIT.tonDauer ? Math.round(dauerRoh) : null,
            daten: daten
          });
        }
        if (!subject && !mailBody.trim() && !gepruefte.length) {
          return fail("Betreff, Nachricht oder einen Anhang eingeben.");
        }
        const MAILNIX_MAX = 20;
        const {data: nixStand, error: nixErr} = await db.from("commons_bremse").select("zaehler").eq("schluessel", "mailnix:" + me.id).gt("fenster", new Date(Date.now() - 3600 * 1e3).toISOString()).order("fenster", {
          ascending: false
        }).limit(1);
        if (nixErr) {
          return fail("Senden geht gerade nicht. Bitte gleich noch einmal.", 503);
        }
        if (nixStand && nixStand.length && Number(nixStand[0].zaehler) >= MAILNIX_MAX) {
          return fail("Zu viele Adressen, die es nicht gibt. Bitte später noch einmal.", 429);
        }
        const {data: rec} = await db.from("commons_profiles").select(PROFILE_COLS).eq("handle", handle).maybeSingle();
        if (!rec) {
          if (await gebremst("mailnix:" + me.id, MAILNIX_MAX, 3600, true)) {
            return fail("Zu viele Adressen, die es nicht gibt. Bitte später noch einmal.", 429);
          }
          return fail("Kein Konto mit der Adresse " + handle + "@" + MAIL_DOMAIN + " gefunden.", 404);
        }
        if (rec.handle === "commons") {
          return fail("Diese Adresse ist dem System vorbehalten.");
        }
        if (rec.id === me.id) {
          return fail("Post an dich selbst braucht es nicht.");
        }
        const {data: row, error: error} = await db.from("commons_mails").insert({
          from_user: me.id,
          to_user: rec.id,
          to_addr: rec.handle + "@" + MAIL_DOMAIN,
          subject: subject,
          body: mailBody
        }).select("*").maybeSingle();
        if (error || !row) {
          return fail("Senden fehlgeschlagen.");
        }
        if (gepruefte.length) {
          const {error: af} = await db.from("commons_mail_anhaenge").insert(gepruefte.map(g => ({
            ...g,
            mail: row.id
          })));
          if (af) {
            await db.from("commons_mails").delete().eq("id", row.id);
            return fail("Die Anhänge ließen sich nicht ablegen. Es wurde nichts verschickt.");
          }
        }
        if (body.draft_id) {
          await db.from("commons_mails").delete().eq("id", String(body.draft_id)).eq("from_user", me.id).eq("is_draft", true);
        }
        background(sendPush(rec.id, {
          t: "mail",
          fromId: me.id,
          title: "Neue Post von " + me.name,
          body: subject || mailBody.slice(0, 80) || (gepruefte.length === 1 ? "1 Anhang" : gepruefte.length + " Anhänge")
        }));
        const merged = await attachNames([ row ]);
        return ok({
          mail: merged[0],
          anhaenge: gepruefte.length
        });
      }

     case "mail_delete":
      {
        const {data: m} = await db.from("commons_mails").select("id, from_user, to_user, is_draft").eq("id", String(body.id || "")).maybeSingle();
        if (!m) {
          return fail("Nicht gefunden.", 404);
        }
        if (m.is_draft && m.from_user === me.id) {
          await db.from("commons_mails").delete().eq("id", m.id);
        } else if (m.from_user === me.id) {
          await db.from("commons_mails").update({
            del_sender: true
          }).eq("id", m.id);
        } else if (m.to_user === me.id) {
          await db.from("commons_mails").update({
            del_recipient: true
          }).eq("id", m.id);
        } else {
          return fail("Nicht erlaubt.", 403);
        }
        return ok({
          ok: true
        });
      }

     case "mail_stern":
      {
        const id = String(body.id || "");
        if (!UUID_MUSTER.test(id)) {
          return fail("Welche Post?");
        }
        const {data: m} = await db.from("commons_mails").select("id, from_user, to_user, is_draft").eq("id", id).maybeSingle();
        if (!m || m.from_user !== me.id && m.to_user !== me.id || m.is_draft) {
          return fail("Nicht gefunden.", 404);
        }
        const an = body.an !== false;
        if (an) {
          const {error: sf} = await db.from("commons_mail_sterne").upsert({
            mail: m.id,
            wer: me.id
          }, {
            onConflict: "mail,wer"
          });
          if (sf) {
            return tabelleFehlt(sf) ? fail("Favoriten kommen mit dem nächsten Update.", 503) : fail("Der Stern ging nicht.");
          }
        } else {
          const {error: sf} = await db.from("commons_mail_sterne").delete().eq("mail", m.id).eq("wer", me.id);
          if (sf && !tabelleFehlt(sf)) {
            return fail("Der Stern ging nicht weg.");
          }
        }
        return ok({
          an: an
        });
      }

     case "mail_alle_gelesen":
      {
        if (limited("mail-gelesen:" + me.id, 30, 6e4)) {
          return fail("Zu oft hintereinander.", 429);
        }
        const {data: rows, error: error} = await db.from("commons_mails").update({
          read_at: (new Date).toISOString()
        }).eq("to_user", me.id).eq("is_draft", false).eq("del_recipient", false).is("read_at", null).select("id");
        if (error) {
          return fail("Das ging gerade nicht.", 503);
        }
        return ok({
          gelesen: (rows || []).length
        });
      }

     case "mail_ordner_leeren":
      {
        const folder = String(body.folder || "");
        if (folder !== "inbox" && folder !== "sent" && folder !== "drafts") {
          return fail("Welcher Ordner?");
        }
        if (limited("mail-leeren:" + me.id, 10, 6e4)) {
          return fail("Zu oft hintereinander.", 429);
        }
        const {data: st} = await db.from("commons_mail_sterne").select("mail").eq("wer", me.id).limit(1e3);
        const behalten = (st || []).map(r => String(r.mail));
        let q;
        if (folder === "drafts") {
          q = db.from("commons_mails").delete().eq("from_user", me.id).eq("is_draft", true);
        } else if (folder === "sent") {
          q = db.from("commons_mails").update({
            del_sender: true
          }).eq("from_user", me.id).eq("is_draft", false).eq("del_sender", false);
        } else {
          q = db.from("commons_mails").update({
            del_recipient: true
          }).eq("to_user", me.id).eq("is_draft", false).eq("del_recipient", false);
        }
        if (behalten.length && folder !== "drafts") {
          q = q.not("id", "in", "(" + behalten.join(",") + ")");
        }
        const {data: rows, error: error} = await q.select("id");
        if (error) {
          return fail("Das Leeren ging gerade nicht.", 503);
        }
        return ok({
          geleert: (rows || []).length,
          behalten: folder === "drafts" ? 0 : behalten.length
        });
      }

     case "chat_send":
      {
        if (limited("chat:" + me.id, 60, 6e4)) {
          return fail("Zu viele Nachrichten auf einmal.", 429);
        }
        const to = String(body.to_user || "");
        const text2 = String(body.body || "").trim().slice(0, LIMIT.chatBody);
        const art = String(body.art || "text");
        if (!ARTEN_CHAT.has(art)) {
          return fail("Unbekannte Art von Nachricht.");
        }
        let anhang = null;
        let anhangTyp = null;
        let anhangGroesse = null;
        let anhangDauer = null;
        if (art === "text") {
          if (!text2) {
            return fail("Leere Nachricht.");
          }
        } else {
          anhang = String(body.anhang || "");
          if (!anhang) {
            return fail("Der Anhang fehlt.");
          }
          if (anhang.length > LIMIT.anhangB64) {
            return fail("Der Anhang ist zu groß. Höchstens rund ein Megabyte.", 413);
          }
          if (!/^[A-Za-z0-9+/]+={0,2}$/.test(anhang)) {
            return fail("Der Anhang ist nicht lesbar.");
          }
          anhangTyp = String(body.anhang_typ || "").split(";")[0].trim().toLowerCase();
          const erlaubt = art === "foto" ? TYPEN_FOTO : art === "sticker" ? TYPEN_STICKER : TYPEN_TON;
          if (!erlaubt.has(anhangTyp)) {
            return fail("Dieses Dateiformat geht hier nicht.");
          }
          if (art === "sticker" && anhang.length > LIMIT.stickerB64) {
            return fail("Der Sticker ist zu groß. Höchstens rund 300 Kilobyte.", 413);
          }
          anhangGroesse = Math.round(anhang.length * 3 / 4);
          if (art === "ton") {
            const d = Number(body.anhang_dauer);
            anhangDauer = Number.isFinite(d) && d >= 0 && d <= LIMIT.tonDauer ? Math.round(d) : null;
          }
        }
        const rec = await profileById(to);
        if (!rec || rec.id === me.id || rec.handle === "commons") {
          return fail("Empfänger nicht gefunden.", 404);
        }
        let antwortAuf = null;
        if (body.antwort_auf) {
          const aid = String(body.antwort_auf);
          if (!UUID_MUSTER.test(aid)) {
            return fail("Worauf soll das eine Antwort sein?");
          }
          const {data: ziel} = await db.from("commons_chat_messages").select("id,from_user,to_user").eq("id", aid).maybeSingle();
          if (!ziel) {
            return fail("Die Nachricht, auf die du antwortest, gibt es nicht mehr.", 404);
          }
          const gehoertDazu = ziel.from_user === me.id && ziel.to_user === rec.id || ziel.from_user === rec.id && ziel.to_user === me.id;
          if (!gehoertDazu) {
            return fail("Darauf kann man in diesem Gespräch nicht antworten.", 403);
          }
          antwortAuf = aid;
        }
        const {data: row, error: error} = await db.from("commons_chat_messages").insert({
          from_user: me.id,
          to_user: rec.id,
          body: text2,
          art: art,
          anhang: anhang,
          anhang_typ: anhangTyp,
          anhang_groesse: anhangGroesse,
          anhang_dauer: anhangDauer,
          antwort_auf: antwortAuf,
          weitergeleitet: body.weitergeleitet === true
        }).select(CHAT_COLS).maybeSingle();
        if (error || !row) {
          return fail("Senden fehlgeschlagen.");
        }
        background(sendPush(rec.id, {
          t: "chat",
          fromId: me.id,
          title: me.name,
          body: art === "foto" ? "Foto" : art === "ton" ? "Sprachnachricht" : art === "sticker" ? "Sticker" : text2.slice(0, 90)
        }));
        return ok({
          message: row
        });
      }

     case "chat_anhang":
      {
        const mid = String(body.message_id || "");
        if (!UUID_MUSTER.test(mid)) {
          return fail("Welche Nachricht?");
        }
        const {data: row} = await db.from("commons_chat_messages").select("id,from_user,to_user,art,anhang,anhang_typ,anhang_dauer").eq("id", mid).maybeSingle();
        if (!row) {
          return fail("Nachricht nicht gefunden.", 404);
        }
        if (row.from_user !== me.id && row.to_user !== me.id) {
          return fail("Das ist nicht deine Nachricht.", 403);
        }
        if (!row.anhang) {
          return fail("An dieser Nachricht hängt nichts.", 404);
        }
        return ok({
          id: row.id,
          art: row.art,
          anhang: row.anhang,
          anhang_typ: row.anhang_typ,
          anhang_dauer: row.anhang_dauer
        });
      }

     case "chat_list":
      {
        const markiert = zugestelltMarkieren(me.id);
        const {data: msgs} = await db.from("commons_chat_messages").select(CHAT_COLS).or("from_user.eq." + me.id + ",to_user.eq." + me.id).order("created_at", {
          ascending: false
        }).limit(1e3);
        await markiert;
        const byPartner = new Map;
        for (const m of msgs || []) {
          if (!darfIchSehen(m, me.id)) {
            continue;
          }
          const partner = m.from_user === me.id ? m.to_user : m.from_user;
          if (!byPartner.has(partner)) {
            byPartner.set(partner, {
              last: m,
              unread: 0
            });
          }
          if (m.to_user === me.id && !m.read_at) {
            byPartner.get(partner).unread++;
          }
        }
        const ids = Array.from(byPartner.keys());
        let profs = [];
        if (ids.length) {
          const {data: data} = await db.from("commons_profiles").select(PROFILE_COLS).in("id", ids);
          profs = data || [];
        }
        const chats = profs.map(p => ({
          user: pubFremd(p),
          last: byPartner.get(p.id).last,
          unread: byPartner.get(p.id).unread
        }));
        chats.sort((a, b) => String(b.last.created_at).localeCompare(String(a.last.created_at)));
        return ok({
          chats: chats
        });
      }

     case "chat_thread":
      {
        const partnerId = String(body.user_id || "");
        const partner = await profileById(partnerId);
        if (!partner) {
          return fail("Konto nicht gefunden.", 404);
        }
        const {data: msgs} = await db.from("commons_chat_messages").select(CHAT_COLS).or(paarFilter(me.id, partner.id)).order("created_at", {
          ascending: false
        }).order("id", {
          ascending: false
        }).limit(200);
        const sichtbar = (msgs || []).reverse().filter(m => darfIchSehen(m, me.id));
        const jetztG = (new Date).toISOString();
        await db.from("commons_chat_messages").update({
          read_at: jetztG,
          delivered_at: jetztG
        }).eq("from_user", partner.id).eq("to_user", me.id).is("read_at", null);
        await zugestelltMarkieren(me.id, partner.id);
        const idsR = sichtbar.map(m => String(m.id));
        let reaktionen = [];
        if (idsR.length) {
          const {data: rr} = await db.from("commons_chat_reaktionen").select("nachricht,wer,zeichen").in("nachricht", idsR);
          reaktionen = rr || [];
        }
        let sterne = [];
        if (idsR.length) {
          const {data: st} = await db.from("commons_chat_sterne").select("nachricht").eq("wer", me.id).in("nachricht", idsR);
          sterne = (st || []).map(x => String(x.nachricht));
        }
        return ok({
          user: pubFremd(partner),
          messages: sichtbar,
          reaktionen: reaktionen,
          sterne: sterne
        });
      }

     case "sticker_liste":
      {
        const {data: data} = await db.from("commons_sticker").select("id,name,typ,größe,created_at").eq("besitzer", me.id).order("created_at", {
          ascending: false
        }).limit(STICKER_MAX);
        return ok({
          sticker: data || []
        });
      }

     case "sticker_holen":
      {
        if (limited("stk:" + me.id, 150, 6e4)) {
          return fail("Zu viele Sticker auf einmal.", 429);
        }
        const sid = String(body.id || "");
        if (!UUID_MUSTER.test(sid)) {
          return fail("Welcher Sticker?");
        }
        const {data: data} = await db.from("commons_sticker").select("id,name,typ,daten").eq("id", sid).eq("besitzer", me.id).maybeSingle();
        if (!data) {
          return fail("Sticker nicht gefunden.", 404);
        }
        return ok({
          id: data.id,
          name: data.name,
          typ: data.typ,
          daten: data.daten
        });
      }

     case "sticker_hoch":
      {
        if (limited("stkneu:" + me.id, 30, 6e5)) {
          return fail("Zu viele neue Sticker auf einmal.", 429);
        }
        const {count: count} = await db.from("commons_sticker").select("id", {
          count: "exact",
          head: true
        }).eq("besitzer", me.id);
        if ((count || 0) >= STICKER_MAX) {
          return fail("Dein Vorrat ist voll (" + STICKER_MAX + " Sticker). Nimm einen heraus, dann geht es weiter.");
        }
        const daten = String(body.daten || "");
        if (!daten) {
          return fail("Der Sticker ist leer.");
        }
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(daten)) {
          return fail("Der Sticker ist nicht lesbar.");
        }
        if (daten.length > LIMIT.stickerB64) {
          return fail("Der Sticker ist zu groß. Höchstens rund 300 Kilobyte.", 413);
        }
        const typ = String(body.typ || "").split(";")[0].trim().toLowerCase();
        if (!TYPEN_STICKER.has(typ)) {
          return fail("Sticker gehen als PNG, WebP oder GIF. JPEG kennt keine Durchsichtigkeit.");
        }
        const {data: data, error: error} = await db.from("commons_sticker").insert({
          besitzer: me.id,
          name: String(body.name || "").slice(0, 80),
          typ: typ,
          groesse: Math.round(daten.length * 3 / 4),
          daten: daten
        }).select("id,name,typ,größe,created_at").maybeSingle();
        if (error || !data) {
          return fail("Der Sticker ließ sich nicht ablegen.");
        }
        return ok({
          sticker: data
        });
      }

     case "sticker_weg":
      {
        const sid = String(body.id || "");
        if (!UUID_MUSTER.test(sid)) {
          return fail("Welcher Sticker?");
        }
        const {error: error} = await db.from("commons_sticker").delete().eq("id", sid).eq("besitzer", me.id);
        if (error) {
          return fail("Der Sticker ließ sich nicht entfernen.");
        }
        return ok({
          ok: true
        });
      }

     case "ice_server":
      {
        const kid = Deno.env.get("CLOUDFLARE_TURN_KEY_ID") ?? "";
        const tok = Deno.env.get("CLOUDFLARE_TURN_API_TOKEN") ?? "";
        if (!kid || !tok) {
          return ok({
            iceServers: null,
            grund: "nicht-eingerichtet"
          });
        }
        const jetztMs = Date.now();
        const restMs = s => s.ablauf - jetztMs;
        if (turnSpeicher && restMs(turnSpeicher) >= TURN_REST_MIN_MS) {
          return ok({
            iceServers: turnSpeicher.server,
            aus: "gespeichert",
            bis: turnSpeicher.ablauf,
            rest_s: Math.floor(restMs(turnSpeicher) / 1e3)
          });
        }
        const altesNochGut = () => turnSpeicher && restMs(turnSpeicher) > 3600 * 1e3 ? turnSpeicher : null;
        if (turnFehler && turnFehler.bis > jetztMs) {
          const alt = altesNochGut();
          if (alt) {
            return ok({
              iceServers: alt.server,
              aus: "gespeichert",
              bis: alt.ablauf,
              rest_s: Math.floor(restMs(alt) / 1e3)
            });
          }
          return ok({
            iceServers: null,
            grund: turnFehler.grund
          });
        }
        const fehlschlag = grund => {
          turnFehler = {
            grund: grund,
            bis: jetztMs + 6e4
          };
          const alt = altesNochGut();
          if (alt) {
            return ok({
              iceServers: alt.server,
              aus: "gespeichert",
              bis: alt.ablauf,
              rest_s: Math.floor(restMs(alt) / 1e3)
            });
          }
          return ok({
            iceServers: null,
            grund: grund
          });
        };
        const ausgestellt = Date.now();
        try {
          const r = await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/" + encodeURIComponent(kid) + "/credentials/generate", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + tok,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              ttl: TURN_TTL_S
            })
          });
          if (!r.ok) {
            console.error("turn-fehler", r.status);
            return fehlschlag(r.status === 401 || r.status === 403 ? "abgelehnt" : "server-antwortet-nicht");
          }
          const j = await r.json();
          const roh = j.iceServers;
          const liste = Array.isArray(roh) ? roh : roh ? [ roh ] : [];
          const sauber = liste.filter(x => x && typeof x === "object" && x.urls);
          if (!sauber.length) {
            console.error("turn-fehler", "Antwort ohne iceServers");
            return fehlschlag("antwort-unbrauchbar");
          }
          turnSpeicher = {
            server: sauber,
            ablauf: ausgestellt + TURN_TTL_S * 1e3
          };
          turnFehler = null;
          return ok({
            iceServers: sauber,
            aus: "frisch",
            bis: turnSpeicher.ablauf,
            rest_s: Math.floor((turnSpeicher.ablauf - Date.now()) / 1e3)
          });
        } catch (_e) {
          return fehlschlag("nicht-erreichbar");
        }
      }

     case "profil_bild":
      {
        const uid = String(body.user_id || me.id);
        if (!UUID_MUSTER.test(uid)) {
          return fail("Wessen Bild?");
        }
        const {data: data} = await db.from("commons_profiles").select("id, bild, bild_typ, bild_stand").eq("id", uid).maybeSingle();
        if (!data || !data.bild) {
          return fail("Kein Bild.", 404);
        }
        return ok({
          id: data.id,
          bild: data.bild,
          typ: data.bild_typ,
          stand: data.bild_stand
        });
      }

     case "profil_bild_setzen":
      {
        if (limited("pbild:" + me.id, 20, 6e5)) {
          return fail("Zu viele Bilder auf einmal.", 429);
        }
        const roh = String(body.bild || "");
        if (!roh) {
          await db.from("commons_profiles").update({
            bild: null,
            bild_typ: null,
            bild_stand: null
          }).eq("id", me.id);
          return ok({
            bild_stand: null
          });
        }
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(roh)) {
          return fail("Das Bild ist nicht lesbar.");
        }
        if (roh.length > 6e4) {
          return fail("Das Bild ist zu groß. Ein Profilbild ist klein, höchstens rund 45 Kilobyte.", 413);
        }
        const typ = String(body.typ || "").split(";")[0].trim().toLowerCase();
        if (typ !== "image/webp" && typ !== "image/png") {
          return fail("Profilbilder gehen als WebP oder PNG.");
        }
        if (!bildGueltig(roh, typ)) {
          return fail("Das ist kein gültiges PNG- oder WebP-Bild (höchstens 512 x 512 Pixel).");
        }
        const jetztB = (new Date).toISOString();
        const {error: bf} = await db.from("commons_profiles").update({
          bild: roh,
          bild_typ: typ,
          bild_stand: jetztB
        }).eq("id", me.id);
        if (bf) {
          return fail("Das Bild ließ sich nicht ablegen.");
        }
        return ok({
          bild_stand: jetztB
        });
      }

     case "chat_zugestellt":
      {
        await zugestelltMarkieren(me.id);
        return ok({
          ok: true
        });
      }

     case "chat_anpinnen":
      {
        const nr = await nachrichtVonMir(String(body.message_id || ""), me.id);
        if (!nr) {
          return fail("Nachricht nicht gefunden.", 404);
        }
        const an = body.an !== false;
        const anderer = nr.from_user === me.id ? String(nr.to_user) : String(nr.from_user);
        if (!an) {
          await db.from("commons_chat_messages").update({
            angepinnt_at: null,
            angepinnt_von: null
          }).eq("id", nr.id);
          return ok({
            angepinnt: false
          });
        }
        await db.from("commons_chat_messages").update({
          angepinnt_at: null,
          angepinnt_von: null
        }).or(paarFilter(me.id, anderer)).not("angepinnt_at", "is", null);
        const jetzt = (new Date).toISOString();
        const {error: pf} = await db.from("commons_chat_messages").update({
          angepinnt_at: jetzt,
          angepinnt_von: me.id
        }).eq("id", nr.id);
        if (pf) {
          return fail("Das Anpinnen ging nicht.");
        }
        return ok({
          angepinnt: true,
          angepinnt_at: jetzt,
          angepinnt_von: me.id
        });
      }

     case "chat_loeschen":
      {
        const nr = await nachrichtVonMir(String(body.message_id || ""), me.id);
        if (!nr) {
          return fail("Nachricht nicht gefunden.", 404);
        }
        if (body.fuer_alle !== true) {
          const feld = nr.from_user === me.id ? {
            del_sender: true
          } : {
            del_recipient: true
          };
          const {error: lf} = await db.from("commons_chat_messages").update(feld).eq("id", nr.id);
          if (lf) {
            return fail("Das Löschen ging nicht.");
          }
          return ok({
            geloescht: "bei-mir"
          });
        }
        if (nr.from_user !== me.id) {
          return fail("Für alle löschen kann nur, wer die Nachricht geschickt hat.", 403);
        }
        const jetztL = (new Date).toISOString();
        const {error: af} = await db.from("commons_chat_messages").update({
          art: "geloescht",
          body: "",
          anhang: null,
          anhang_typ: null,
          anhang_groesse: null,
          anhang_dauer: null,
          geloescht_at: jetztL,
          geloescht_von: me.id,
          angepinnt_at: null,
          angepinnt_von: null
        }).eq("id", nr.id);
        if (af) {
          return fail("Das Löschen ging nicht.");
        }
        await db.from("commons_chat_reaktionen").delete().eq("nachricht", nr.id);
        const anderer = nr.from_user === me.id ? String(nr.to_user) : String(nr.from_user);
        background(poke(anderer, {
          t: "chat"
        }));
        return ok({
          geloescht: "fuer-alle",
          geloescht_at: jetztL
        });
      }

     case "chat_stern":
      {
        const nr = await nachrichtVonMir(String(body.message_id || ""), me.id);
        if (!nr) {
          return fail("Nachricht nicht gefunden.", 404);
        }
        const an = body.an !== false;
        if (an) {
          const {error: sf} = await db.from("commons_chat_sterne").upsert({
            nachricht: nr.id,
            wer: me.id
          }, {
            onConflict: "nachricht,wer"
          });
          if (sf) {
            return fail("Der Stern ging nicht.");
          }
        } else {
          await db.from("commons_chat_sterne").delete().eq("nachricht", nr.id).eq("wer", me.id);
        }
        return ok({
          an: an
        });
      }

     case "wallet_frei_senden":
      {
        if (!me.is_admin && (!me.verified || !me.wallet_frei)) {
          return fail("Dafür muss deine Wallet freigeschaltet sein.", 403);
        }
        if (await gebremst("frei:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte später noch einmal.", 429);
        }
        const frist3 = Date.now() + ANFRAGE_MS;
        const k3 = gasKetten()[String(body.kette || "")];
        if (!k3) {
          return fail("Unbekannte Kette.");
        }
        if (!vorstreckerKetteErlaubt(k3)) {
          return fail("Für echtes Geld ist das auf dieser Kette nicht freigegeben.", 403);
        }
        if (!freiErlaubt(k3)) {
          return fail("Auf dieser Kette übernimmt COMMONS die Gebühr nicht. Dorthin geht nur der gewöhnliche Weg, mit Gebühr.");
        }
        if (!await relayerAdresse()) {
          return fail("Es ist keine Vorstreckerwallet eingerichtet.", 503);
        }
        if (await vorstreckerAus(k3)) {
          return fail("Der Vorstrecker ist auf dieser Kette gerade abgeschaltet.", 503);
        }
        if (body.token !== void 0 && body.token !== null && String(body.token).toLowerCase() !== k3.usdc.toLowerCase()) {
          return fail("Kostenlos geht nur mit USDC.");
        }
        const z3 = body.zettel || {};
        if (!/^0x[0-9a-fA-F]{40}$/.test(String(z3.from || ""))) {
          return fail("Der Absender im Zettel ist keine Adresse.");
        }
        if (!/^0x[0-9a-fA-F]{40}$/.test(String(z3.to || ""))) {
          return fail("Der Empfänger im Zettel ist keine Adresse.");
        }
        if (!/^0x[0-9a-fA-F]{64}$/.test(String(z3.nonce || ""))) {
          return fail("Die Kennung des Zettels ist unbrauchbar.");
        }
        const form3 = zettelFormFehler(z3);
        if (form3) {
          return fail(form3);
        }
        if (BigInt(String(z3.value)) <= 0n) {
          return fail("Der Betrag ist null.");
        }
        const {data: empf3} = await db.from("commons_wallet_adresse").select("commons_user").ilike("evm", String(z3.to)).not("nachweis_zeit", "is", null).maybeSingle();
        if (!empf3) {
          return fail("Der Empfänger ist kein COMMONS-Konto mit bestätigter Adresse. Dorthin geht nur der gewöhnliche Weg, mit Gebühr.");
        }
        if (empf3.commons_user === me.id) {
          return fail("An dich selbst.");
        }
        const {data: meineAdr3} = await db.from("commons_wallet_adresse").select("evm, nachweis_zeit").eq("commons_user", me.id).maybeSingle();
        if (!meineAdr3 || !meineAdr3.evm || meineAdr3.nachweis_zeit === null || String(meineAdr3.evm).toLowerCase() !== String(z3.from).toLowerCase()) {
          return fail("Dieser Zettel gehört nicht zu deiner bestätigten Adresse. Bestätige die Verknüpfung in den Wallet-Einstellungen neu.");
        }
        let wer3;
        try {
          wer3 = await zettelPruefen(k3, z3);
        } catch (e) {
          return fail(absageText(e, "Der Zettel ließ sich gerade nicht prüfen. Bitte gleich noch einmal."), e instanceof VorstreckerAbsage ? 400 : 503);
        }
        if (wer3.toLowerCase() !== String(z3.from).toLowerCase()) {
          return fail("Die Unterschrift gehört nicht zu dieser Adresse.");
        }
        let d3;
        try {
          d3 = await zettelDeckung(k3, z3);
        } catch (_e) {
          return fail("Die Kette antwortet gerade nicht. Bitte gleich noch einmal.", 503);
        }
        if (d3) {
          return fail(d3);
        }
        let daten3;
        try {
          daten3 = zettelDaten(z3);
        } catch (e) {
          return fail(absageText(e, "Der Zettel hat eine unbekannte Form."));
        }
        {
          const {data: offen3, error: eOffen3} = await db.from("commons_gas_tanken").select("id, stand, tx_gebuehr").eq("commons_user", me.id).eq("kette", k3.id).eq("gas_wei", "0").in("stand", [ "offen", "haengt" ]).gt("erstellt_am", new Date(Date.now() - 15 * 6e4).toISOString()).limit(1);
          if (eOffen3) {
            return fail("Das ließ sich gerade nicht prüfen. Bitte gleich noch einmal.", 503);
          }
          if (offen3 && offen3.length) {
            return ok({
              error: "Eine kostenlose Überweisung von dir auf dieser Kette ist noch unterwegs. Bitte NICHT noch einmal senden, sondern in ein paar Minuten im Verlauf der Wallet nachsehen.",
              tx: offen3[0].tx_gebuehr || null,
              offen: true
            }, 409);
          }
        }
        const {data: id3, error: vErr3} = await db.rpc("commons_gas_vormerken", {
          p_user: me.id,
          p_kette: k3.id,
          p_echt: k3.echt,
          p_nonce: String(z3.nonce).toLowerCase(),
          p_gas_wei: "0",
          p_gebuehr: "0",
          p_kosten_wei: (120000n * gasPreisMax(k3)).toString(),
          p_max: GAS_PRO_TAG,
          p_budget_wei: kettenBudget(k3)
        });
        if (vErr3 || !id3) {
          return vormerkFehler(vErr3);
        }
        const zeile3 = String(id3);
        let gesendet3 = "";
        try {
          const erg3 = await unterSperre(k3, frist3, async f => {
            const tx = await sendenMitKennung(f, zeile3, "tx_gebuehr", k3.usdc, 0n, daten3, 120000n);
            gesendet3 = tx;
            return {
              tx: tx,
              q: await quittungAbwarten(k3, tx, f.ende())
            };
          });
          if (!erg3.q) {
            await db.from("commons_gas_tanken").update({
              stand: "haengt"
            }).eq("id", zeile3).eq("stand", "offen");
            return ok({
              ok: true,
              frei: true,
              tx: erg3.tx,
              offen: true
            });
          }
          const gut3 = transferImBeleg(erg3.q, k3, String(z3.from), String(z3.to), BigInt(String(z3.value)));
          await db.from("commons_gas_tanken").update({
            stand: gut3 ? "fertig" : "fehler",
            fehler: gut3 ? null : "Auf der Kette gescheitert",
            fertig_am: (new Date).toISOString()
          }).eq("id", zeile3);
          if (!gut3) {
            return fail("Die Überweisung ist auf der Kette gescheitert. Es wurde nichts bewegt.", 409);
          }
          return ok({
            ok: true,
            frei: true,
            tx: erg3.tx
          });
        } catch (e) {
          const unklar3 = e instanceof SendungUnklar ? e.hash : "";
          if (gesendet3 || unklar3) {
            await db.from("commons_gas_tanken").update({
              stand: "haengt",
              fehler: innererText(e)
            }).eq("id", zeile3).eq("stand", "offen");
            return ok({
              ok: true,
              frei: true,
              tx: gesendet3 || unklar3,
              offen: true
            });
          }
          await vormerkungZurueck(zeile3, null, innererText(e));
          return fail(absageText(e, "Die Kette hat die Überweisung nicht angenommen. Es wurde nichts bewegt."), 503);
        }
      }

     case "wallet_adresse_setzen":
      {
        if (!me.is_admin && (!me.verified || !me.wallet_frei)) {
          return fail("Dafür muss deine Wallet freigeschaltet sein.", 403);
        }
        if (await gebremst("wset:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte später noch einmal.", 429);
        }
        const evm = String(body.evm || "").trim().toLowerCase();
        const btc = String(body.btc || "").trim();
        if (!/^0x[0-9a-f]{40}$/.test(evm)) {
          return fail("Das ist keine Ethereum-Adresse.");
        }
        if (btc && !/^[a-zA-Z0-9]{14,90}$/.test(btc)) {
          return fail("Das ist keine Bitcoin-Adresse.");
        }
        const sig = String(body.nachweis || "").trim().toLowerCase();
        if (!sig) {
          return fail("Diese Fassung der App ist veraltet: das Verknüpfen braucht jetzt eine Unterschrift deiner Wallet. Bitte die App neu laden und es noch einmal versuchen.", 426);
        }
        if (!/^0x[0-9a-f]{128}(1b|1c)$/.test(sig)) {
          return fail("Die Unterschrift hat eine unbekannte Form.");
        }
        const zeit = Number(body.nachweis_zeit);
        const jetztS = Math.floor(Date.now() / 1e3);
        if (!Number.isSafeInteger(zeit) || Math.abs(jetztS - zeit) > 600) {
          return fail("Die Unterschrift ist zu alt oder die Uhr des Geräts geht falsch. Bitte noch einmal.");
        }
        let wer = "";
        try {
          const {personal: personal} = await (import("npm:micro-eth-signer@0.14.0/typed-data"));
          wer = String(personal.recoverPublicKey(sig, adresseNachricht(me.id, me.handle, evm, btc, zeit))).toLowerCase();
        } catch (_e) {
          wer = "";
        }
        if (wer !== evm) {
          return fail("Die Unterschrift gehört nicht zu dieser Adresse.", 403);
        }
        const {data: meine, error: meinErr} = await db.from("commons_wallet_adresse").select("nachweis_zeit").eq("commons_user", me.id).maybeSingle();
        if (meinErr) {
          return fail("Das ließ sich gerade nicht prüfen.", 503);
        }
        if (meine && meine.nachweis_zeit !== null && meine.nachweis_zeit !== void 0 && zeit <= Number(meine.nachweis_zeit)) {
          return fail("Diese Unterschrift wurde schon benutzt. Bitte noch einmal.");
        }
        const {data: fremd, error: fremdErr} = await db.from("commons_wallet_adresse").select("commons_user, nachweis_zeit").ilike("evm", evm).neq("commons_user", me.id).maybeSingle();
        if (fremdErr) {
          return fail("Das ließ sich gerade nicht prüfen.", 503);
        }
        if (fremd) {
          if (fremd.nachweis_zeit !== null && fremd.nachweis_zeit !== void 0) {
            return fail("Diese Adresse hängt schon an einem anderen Konto.");
          }
          const {error: wegErr} = await db.from("commons_wallet_adresse").delete().eq("commons_user", fremd.commons_user).is("nachweis_zeit", null).ilike("evm", evm);
          if (wegErr) {
            return fail("Das ließ sich nicht speichern.", 503);
          }
        }
        const {error: error} = await db.from("commons_wallet_adresse").upsert({
          commons_user: me.id,
          evm: evm,
          btc: btc || null,
          gesetzt_am: (new Date).toISOString(),
          nachweis: sig,
          nachweis_zeit: zeit
        }, {
          onConflict: "commons_user"
        });
        if (error) {
          if (String(error.code) === "23505") {
            return fail("Diese Adresse hängt schon an einem anderen Konto.");
          }
          return fail("Das ließ sich nicht speichern.", 503);
        }
        return ok({
          ok: true,
          bewiesen: true
        });
      }

     case "wallet_adresse_weg":
      {
        await db.from("commons_wallet_adresse").delete().eq("commons_user", me.id);
        return ok({
          ok: true
        });
      }

     case "wallet_adresse_meine":
      {
        const {data: data} = await db.from("commons_wallet_adresse").select("evm, btc, gesetzt_am, nachweis_zeit").eq("commons_user", me.id).maybeSingle();
        return ok({
          adresse: data ? {
            evm: data.evm,
            btc: data.btc,
            gesetzt_am: data.gesetzt_am,
            bewiesen: data.nachweis_zeit !== null && data.nachweis_zeit !== void 0
          } : null
        });
      }

     case "wallet_adresse_suchen":
      {
        if (!me.is_admin && (!me.verified || !me.wallet_frei)) {
          return fail("Dafür muss deine Wallet freigeschaltet sein.", 403);
        }
        if (await gebremst("wadr:" + me.id, 20, 3600)) {
          return fail("Zu viele Abfragen. Bitte später noch einmal.", 429);
        }
        const h = normalizeHandle(String(body.q || ""));
        if (!h) {
          return fail("Bitte eine COMMONS-Adresse eingeben (name@" + MAIL_DOMAIN + ").");
        }
        const {data: prof} = await db.from("commons_profiles").select("id, name, handle").eq("handle", h).maybeSingle();
        if (!prof || prof.handle === "commons") {
          return fail("Kein Konto mit dieser Adresse.", 404);
        }
        const {data: adr} = await db.from("commons_wallet_adresse").select("evm, btc, nachweis, nachweis_zeit").eq("commons_user", prof.id).not("nachweis_zeit", "is", null).maybeSingle();
        if (!adr || !adr.evm || !adr.nachweis) {
          return fail(prof.name + " hat seine Wallet-Adresse nicht mit COMMONS verknüpft. Frag ihn nach seiner Adresse, dann geht es wie bei jeder anderen auch.", 404);
        }
        return ok({
          name: prof.name,
          address: prof.handle + "@" + MAIL_DOMAIN,
          konto: prof.id,
          evm: adr.evm || null,
          btc: adr.btc || null,
          nachweis: adr.nachweis,
          nachweis_zeit: Number(adr.nachweis_zeit)
        });
      }

     case "wallet_vorstrecker_stand":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const adr = await relayerAdresse();
        const ketten = gasKetten();
        const mainnet = Object.values(ketten).some(k => k.echt && vorstreckerKetteErlaubt(k));
        if (!adr) {
          return ok({
            eingerichtet: false,
            mainnet: mainnet,
            adresse: null,
            ketten: [],
            hinweis: "COMMONS_RELAYER_KEY ist nicht gesetzt oder hat nicht 64 Hex-Zeichen."
          });
        }
        const seit = new Date(Date.now() - 24 * 3600 * 1e3).toISOString();
        const [sperrenR, offenR, tagR] = await Promise.all([ db.from("commons_relayer_sperre").select("kette, aus, nächste, inhaber, bis"), db.from("commons_gas_tanken").select("kette, stand, gas_wei").in("stand", [ "haengt", "bezahlt" ]).limit(5e3), db.from("commons_gas_tanken").select("kette, gas_wei, kosten_wei").gt("erstellt_am", seit).limit(5e3) ]);
        const sperren = sperrenR.data || [];
        const offenZ = offenR.data || [];
        const tagZ = tagR.data || [];
        const zahl2 = x => /^\d{1,40}$/.test(String(x ?? "")) ? BigInt(String(x)) : 0n;
        const namen = Object.keys(ketten);
        const stand = await Promise.all(namen.map(async n => {
          const k = ketten[n];
          const sp = sperren.find(s => s.kette === n) || null;
          const naechste = sp && sp.naechste !== null && sp.naechste !== void 0 ? BigInt(String(sp.naechste)) : null;
          let ausgaben = 0n;
          for (const t of tagZ) {
            if (t.kette === n) {
              ausgaben += zahl2(t.gas_wei) + zahl2(t.kosten_wei);
            }
          }
          const grund = {
            kette: n,
            echt: k.echt,
            aktiv: vorstreckerKetteErlaubt(k),
            frei: freiErlaubt(k),
            aus: !!(sp && sp.aus),
            belegt: !!(sp && sp.inhaber && Date.parse(String(sp.bis || "")) > Date.now()),
            naechste: naechste === null ? null : naechste.toString(),
            haengt: offenZ.filter(o => o.kette === n && o.stand === "haengt" && String(o.gas_wei) !== "0").length,
            haengt_frei: offenZ.filter(o => o.kette === n && o.stand === "haengt" && String(o.gas_wei) === "0").length,
            bezahlt: offenZ.filter(o => o.kette === n && o.stand === "bezahlt").length,
            ausgaben_24h: ausgaben.toString(),
            budget: kettenBudget(k),
            gas_wei_max: gasWeiMax(k).toString(),
            gaspreis_max: gasPreisMax(k).toString()
          };
          if (!grund.aktiv) {
            return {
              ...grund,
              guthaben: null
            };
          }
          try {
            const [b, lat, pen] = await Promise.all([ rpc(k.rpc, "eth_getBalance", [ adr, "latest" ]), rpc(k.rpc, "eth_getTransactionCount", [ adr, "latest" ]), rpc(k.rpc, "eth_getTransactionCount", [ adr, "pending" ]) ]);
            const latest = hexZuBig(lat), pending = hexZuBig(pen);
            let domainOk = null;
            try {
              await domainKennung(k);
              domainOk = true;
            } catch (e) {
              domainOk = e instanceof VorstreckerAbsage ? false : null;
            }
            return {
              ...grund,
              guthaben: hexZuBig(b).toString(),
              latest: latest.toString(),
              pending: pending.toString(),
              stau: pending > latest || naechste !== null && naechste > pending,
              domain_ok: domainOk
            };
          } catch (_e) {
            return {
              ...grund,
              guthaben: null,
              fehler: "Der Knoten antwortet nicht."
            };
          }
        }));
        return ok({
          eingerichtet: true,
          mainnet: mainnet,
          adresse: adr,
          ketten: stand
        });
      }

     case "wallet_vorstrecker_schalter":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const kS = gasKetten()[String(body.kette || "")];
        if (!kS) {
          return fail("Unbekannte Kette.");
        }
        if (typeof body.aus !== "boolean") {
          return fail("Es fehlt, ob an oder aus.");
        }
        const {error: error} = await db.from("commons_relayer_sperre").upsert({
          kette: kS.id,
          aus: body.aus
        }, {
          onConflict: "kette"
        });
        if (error) {
          return fail("Das ließ sich nicht speichern.", 503);
        }
        return ok({
          ok: true,
          kette: kS.id,
          aus: body.aus
        });
      }

     case "wallet_vorstrecker_entstopfen":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const kE = gasKetten()[String(body.kette || "")];
        if (!kE) {
          return fail("Unbekannte Kette.");
        }
        const vonE = await relayerAdresse();
        if (!vonE) {
          return fail("Es ist keine Vorstreckerwallet eingerichtet.", 503);
        }
        try {
          const erg = await unterSperre(kE, Date.now() + ANFRAGE_MS, async f => {
            const [latR, penR, blockR, tipR] = await Promise.all([ rpc(kE.rpc, "eth_getTransactionCount", [ vonE, "latest" ]), rpc(kE.rpc, "eth_getTransactionCount", [ vonE, "pending" ]), rpc(kE.rpc, "eth_getBlockByNumber", [ "latest", false ]), rpc(kE.rpc, "eth_maxPriorityFeePerGas", []).catch(() => "0x3b9aca00") ]);
            const latest = hexZuBig(latR), pending = hexZuBig(penR);
            if (pending <= latest) {
              if (f.gemerkt() > latest) {
                await f.merkeGenau(latest - 1n);
              }
              return {
                tx: "",
                latest: latest,
                pending: pending,
                naechste: latest
              };
            }
            const basis = hexZuBig(blockR?.baseFeePerGas);
            const hoechst = gasPreisMax(kE) * 5n / 4n;
            let trink = hexZuBig(tipR) * 2n + 1n;
            if (trink > hoechst) {
              trink = hoechst;
            }
            if (basis + trink > hoechst) {
              throw new VorstreckerAbsage("Das Netz ist gerade teurer als die Obergrenze. Bitte später noch einmal.");
            }
            const tx = await f.senden(vonE, 0n, void 0, 21000n, {
              nonce: latest,
              gebuehr: {
                hoechst: hoechst,
                trink: trink
              }
            });
            const bis = pending - 1n > latest ? pending - 1n : latest;
            await f.merkeGenau(bis);
            return {
              tx: tx,
              latest: latest,
              pending: pending,
              naechste: bis + 1n
            };
          }, true);
          return ok({
            ok: true,
            kette: kE.id,
            tx: erg.tx || null,
            latest: erg.latest.toString(),
            pending: erg.pending.toString(),
            naechste: erg.naechste.toString()
          });
        } catch (e) {
          return fail(absageText(e, "Das Entstopfen hat nicht geklappt. Die Kette hat die Ersatzsendung nicht angenommen."), 503);
        }
      }

     case "chat_gemeinsam":
      {
        if (limited("gem:" + me.id, 20, 6e4)) {
          return fail("Zu viele Abfragen. Kurz warten.", 429);
        }
        const anderer = String(body.with_user || "");
        if (!UUID_MUSTER.test(anderer)) {
          return fail("Unbekanntes Gegenüber.");
        }
        if (anderer === me.id) {
          return fail("Mit sich selbst gibt es keinen gemeinsamen Verlauf.");
        }
        const {data: roh} = await db.from("commons_chat_messages").select("id,from_user,to_user,body,art,anhang_typ,anhang_groesse,anhang_dauer,created_at,del_sender,del_recipient").or(paarFilter(me.id, anderer)).order("created_at", {
          ascending: false
        }).limit(1500);
        const sichtbar = (roh || []).filter(m => darfIchSehen(m, me.id));
        const medien = [];
        const links = [];
        let fotos = 0, toene = 0, sticker = 0;
        const linkMuster = /https?:\/\/[^\s<>"']{4,300}/gi;
        const schonDa = new Set;
        for (const m of sichtbar) {
          const art = String(m.art || "text");
          if (art === "foto" || art === "ton" || art === "sticker") {
            if (art === "foto") {
              fotos++;
            } else if (art === "ton") {
              toene++;
            } else {
              sticker++;
            }
            if (medien.length < 120) {
              medien.push({
                id: m.id,
                art: art,
                anhang_typ: m.anhang_typ,
                anhang_groesse: m.anhang_groesse,
                anhang_dauer: m.anhang_dauer,
                created_at: m.created_at,
                von_mir: m.from_user === me.id
              });
            }
          }
          const txt = String(m.body || "");
          if (!txt) {
            continue;
          }
          linkMuster.lastIndex = 0;
          let treffer;
          while ((treffer = linkMuster.exec(txt)) !== null) {
            const url = treffer[0].replace(/[.,;:!?)\]]+$/, "");
            if (url.length < 8 || schonDa.has(url)) {
              continue;
            }
            schonDa.add(url);
            if (links.length < 120) {
              links.push({
                id: m.id,
                url: url,
                created_at: m.created_at,
                von_mir: m.from_user === me.id
              });
            }
          }
        }
        const aelteste = sichtbar.length ? sichtbar[sichtbar.length - 1].created_at : null;
        return ok({
          medien: medien,
          links: links,
          zahlen: {
            nachrichten: sichtbar.length,
            fotos: fotos,
            toene: toene,
            sticker: sticker,
            links: schonDa.size,
            gekuerzt: (roh || []).length >= 1500
          },
          seit: aelteste
        });
      }

     case "gas_angebot":
      {
        if (!me.is_admin && (!me.verified || !me.wallet_frei)) {
          return fail("Dafür muss deine Wallet freigeschaltet sein.", 403);
        }
        if (limited("gasang:" + me.id, 30, 6e4)) {
          return fail("Zu viele Abfragen. Kurz warten.", 429);
        }
        if (await gebremst("gasang:" + me.id, 120, 3600)) {
          return fail("Zu viele Abfragen. Bitte später noch einmal.", 429);
        }
        const k = gasKetten()[String(body.kette || "")];
        if (!k) {
          return fail("Unbekannte Kette.");
        }
        if (!vorstreckerKetteErlaubt(k)) {
          return fail("Das Vorstrecken ist auf dieser Kette für echtes Geld nicht freigegeben. Es läuft bisher nur im Testnetz.", 403);
        }
        const relayer = await relayerAdresse();
        if (!relayer) {
          return fail("Es ist keine Vorstreckerwallet eingerichtet.", 503);
        }
        if (await vorstreckerAus(k)) {
          return fail("Der Vorstrecker ist auf dieser Kette gerade abgeschaltet.", 503);
        }
        const {count: heute} = await db.from("commons_gas_tanken").select("id", {
          count: "exact",
          head: true
        }).eq("commons_user", me.id).eq("kette", k.id).gt("erstellt_am", new Date(Date.now() - 24 * 3600 * 1e3).toISOString());
        if ((heute || 0) >= GAS_PRO_TAG) {
          return fail("Heute wurde für dich schon " + GAS_PRO_TAG + " Mal Gas vorgestreckt. Morgen wieder, oder schick dir selbst etwas " + (k.id === "polygon" ? "POL" : "ETH") + ".");
        }
        let gasWei, eigenWei;
        try {
          const [blockR, tipH] = await Promise.all([ rpc(k.rpc, "eth_getBlockByNumber", [ "latest", false ]), rpc(k.rpc, "eth_maxPriorityFeePerGas", []).catch(() => "0x3b9aca00") ]);
          const basis = hexZuBig(blockR?.baseFeePerGas);
          const trink = hexZuBig(tipH);
          gasWei = GAS_FUER_TRANSFER * (basis * 2n + trink);
          eigenWei = (65000n + 21000n) * (basis * 2n + trink);
        } catch (_e) {
          return fail("Die Kette antwortet gerade nicht. Bitte gleich noch einmal.", 503);
        }
        if (gasWei <= 0n || gasWei > gasWeiMax(k)) {
          return fail("Das Netz ist gerade zu teuer, COMMONS streckt jetzt nichts vor. Bitte später noch einmal.", 503);
        }
        const kursId = k.id === "polygon" ? "matic-network" : "ethereum";
        const spanne = k.id === "polygon" ? [ .01, 100 ] : [ 100, 1e5 ];
        const kr = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=" + kursId + "&vs_currencies=usd", {
          signal: AbortSignal.timeout(5e3)
        }).then(r => r.ok ? r.json() : null).catch(() => null);
        const preis = kr && kr[kursId] ? Number(kr[kursId].usd) : NaN;
        if (!Number.isFinite(preis) || preis < spanne[0] || preis > spanne[1]) {
          return fail("Der Kurs ist gerade nicht zu bekommen. Ohne ihn gibt es kein Angebot.", 503);
        }
        const preisMilli = BigInt(Math.round(preis * 1e3));
        const gesamtWei = gasWei + eigenWei;
        let gebuehr = gesamtWei * preisMilli * 1000n / 10n ** 18n;
        if (gebuehr < 1n) {
          gebuehr = 1n;
        }
        let frei = false;
        const anRoh = String(body.an || "").trim();
        if (/^0x[0-9a-fA-F]{40}$/.test(anRoh) && freiErlaubt(k)) {
          const [{data: empf}, {data: ich}] = await Promise.all([ db.from("commons_wallet_adresse").select("commons_user").ilike("evm", anRoh).not("nachweis_zeit", "is", null).maybeSingle(), db.from("commons_wallet_adresse").select("evm").eq("commons_user", me.id).not("nachweis_zeit", "is", null).maybeSingle() ]);
          if (empf && empf.commons_user !== me.id && ich && ich.evm) {
            frei = true;
          }
        }
        if (frei) {
          gebuehr = 0n;
        }
        const nonce = "0x" + Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b => b.toString(16).padStart(2, "0")).join("");
        const giltBis = Math.floor(Date.now() / 1e3) + 900;
        const {error: angErr} = await db.from("commons_gas_angebot").insert({
          commons_user: me.id,
          kette: k.id,
          zettel_nonce: nonce,
          gas_wei: gasWei.toString(),
          gebuehr_usdc: gebuehr.toString(),
          frei: frei,
          ziel_hash: frei ? await sha256(anRoh.toLowerCase()) : null,
          gueltig_bis: new Date(giltBis * 1e3).toISOString()
        });
        if (angErr) {
          return fail("Das Angebot ließ sich nicht festhalten. Bitte gleich noch einmal.", 503);
        }
        background(db.from("commons_gas_angebot").delete().lt("gueltig_bis", new Date(Date.now() - 864e5).toISOString()).then(() => {}));
        return ok({
          kette: k.id,
          chain_id: k.chainId,
          echt: k.echt,
          usdc: k.usdc,
          usdc_stellen: k.stellen,
          an: relayer,
          gas_wei: gasWei.toString(),
          gebuehr_usdc: gebuehr.toString(),
          frei: frei,
          zettel_nonce: nonce,
          gilt_bis: giltBis
        });
      }

     case "gas_tanken":
      {
        if (!me.is_admin && (!me.verified || !me.wallet_frei)) {
          return fail("Dafür muss deine Wallet freigeschaltet sein.", 403);
        }
        if (await gebremst("gas:" + me.id, 10, 3600, true)) {
          return fail("Zu viele Versuche. Bitte später noch einmal.", 429);
        }
        const frist2 = Date.now() + ANFRAGE_MS;
        const k2 = gasKetten()[String(body.kette || "")];
        if (!k2) {
          return fail("Unbekannte Kette.");
        }
        if (!vorstreckerKetteErlaubt(k2)) {
          return fail("Das Vorstrecken ist auf dieser Kette für echtes Geld nicht freigegeben.", 403);
        }
        const relayer2 = (await relayerAdresse() || "").toLowerCase();
        if (!relayer2) {
          return fail("Es ist keine Vorstreckerwallet eingerichtet.", 503);
        }
        if (await vorstreckerAus(k2)) {
          return fail("Der Vorstrecker ist auf dieser Kette gerade abgeschaltet.", 503);
        }
        if (!body.zettel) {
          const anRoh2 = String(body.an || "").trim();
          let freiJetzt = false;
          if (/^0x[0-9a-fA-F]{40}$/.test(anRoh2) && freiErlaubt(k2)) {
            const {data: empf2} = await db.from("commons_wallet_adresse").select("commons_user").ilike("evm", anRoh2).not("nachweis_zeit", "is", null).maybeSingle();
            if (empf2 && empf2.commons_user !== me.id) {
              freiJetzt = true;
            }
          }
          if (!freiJetzt) {
            return fail("Kostenlos geht diese Überweisung nicht. Bitte das Angebot neu holen.");
          }
          const {data: ich2} = await db.from("commons_wallet_adresse").select("evm").eq("commons_user", me.id).not("nachweis_zeit", "is", null).maybeSingle();
          const ziel2 = String(ich2 && ich2.evm || "").toLowerCase();
          if (!/^0x[0-9a-f]{40}$/.test(ziel2)) {
            return fail("Kostenlos geht nur mit bestätigter eigener Adresse. Bestätige sie in den Wallet-Einstellungen.");
          }
          const gemeldet2 = String(body.adresse || "").trim().toLowerCase();
          if (gemeldet2 && gemeldet2 !== ziel2) {
            return fail("Die Wallet auf diesem Gerät ist nicht die verknüpfte. Bitte neu verknüpfen.");
          }
          const jetztIso = (new Date).toISOString();
          const {data: angF} = await db.from("commons_gas_angebot").select("id, gas_wei").eq("commons_user", me.id).eq("kette", k2.id).eq("frei", true).eq("ziel_hash", await sha256(anRoh2.toLowerCase())).is("verbraucht_am", null).gt("gueltig_bis", jetztIso).order("erstellt_am", {
            ascending: false
          }).limit(1).maybeSingle();
          if (!angF) {
            return fail("Es gibt kein gültiges Angebot. Bitte neu anfragen.");
          }
          const {data: wegF} = await db.from("commons_gas_angebot").update({
            verbraucht_am: jetztIso
          }).eq("id", angF.id).is("verbraucht_am", null).select("id").maybeSingle();
          if (!wegF) {
            return fail("Dieses Angebot wurde schon benutzt. Bitte neu anfragen.");
          }
          const gasF = /^\d{1,30}$/.test(String(angF.gas_wei)) ? BigInt(String(angF.gas_wei)) : 0n;
          if (gasF <= 0n || gasF > gasWeiMax(k2)) {
            return fail("Das Angebot passt nicht mehr. Bitte neu anfragen.");
          }
          try {
            const habe = hexZuBig(await rpc(k2.rpc, "eth_getBalance", [ ziel2, "latest" ]));
            if (habe >= gasF * 2n) {
              return fail("Auf deiner Adresse liegt schon genug für die Gebühr.");
            }
          } catch (_e) {
            return fail("Die Kette antwortet gerade nicht. Bitte gleich noch einmal.", 503);
          }
          const {data: idF, error: vErrF} = await db.rpc("commons_gas_vormerken", {
            p_user: me.id,
            p_kette: k2.id,
            p_echt: k2.echt,
            p_nonce: "frei-" + crypto.randomUUID(),
            p_gas_wei: gasF.toString(),
            p_gebuehr: "0",
            p_kosten_wei: (21000n * gasF / GAS_FUER_TRANSFER).toString(),
            p_max: GAS_PRO_TAG,
            p_budget_wei: kettenBudget(k2)
          });
          if (vErrF || !idF) {
            return vormerkFehler(vErrF);
          }
          const zeileF = String(idF);
          try {
            const txF = await unterSperre(k2, frist2, f => gasSchicken(f, zeileF, ziel2, gasF));
            await db.from("commons_gas_tanken").update({
              stand: "fertig",
              tx_gas: txF,
              fertig_am: (new Date).toISOString()
            }).eq("id", zeileF);
            return ok({
              ok: true,
              frei: true,
              tx_gas: txF,
              gas_wei: gasF.toString()
            });
          } catch (e) {
            if (e instanceof SendungUnklar) {
              await db.from("commons_gas_tanken").update({
                stand: "fehler",
                fehler: innererText(e),
                fertig_am: (new Date).toISOString()
              }).eq("id", zeileF).eq("stand", "offen");
              return fail("Ob das Gas hinausging, ist gerade unklar. Bitte in ein paar Minuten nachsehen, bevor du es noch einmal versuchst.", 503);
            }
            await vormerkungZurueck(zeileF, String(angF.id), innererText(e));
            return fail(absageText(e, "Die Kette hat die Sendung nicht angenommen."), 503);
          }
        }
        const z = body.zettel || {};
        if (String(z.to || "").toLowerCase() !== relayer2) {
          return fail("Dieser Zettel geht nicht an COMMONS.");
        }
        if (!/^0x[0-9a-fA-F]{40}$/.test(String(z.from || ""))) {
          return fail("Der Absender im Zettel ist keine Adresse.");
        }
        if (!/^0x[0-9a-fA-F]{64}$/.test(String(z.nonce || ""))) {
          return fail("Die Kennung des Zettels ist unbrauchbar.");
        }
        const form = zettelFormFehler(z);
        if (form) {
          return fail(form);
        }
        let wer;
        try {
          wer = (await zettelPruefen(k2, z)).toLowerCase();
        } catch (e) {
          return fail(absageText(e, "Der Zettel ließ sich gerade nicht prüfen. Bitte gleich noch einmal."), e instanceof VorstreckerAbsage ? 400 : 503);
        }
        if (wer !== String(z.from).toLowerCase()) {
          return fail("Die Unterschrift gehört nicht zu dieser Adresse.");
        }
        const nach = await gasNachholen(k2, me.id, relayer2, frist2);
        if (nach) {
          return nach;
        }
        const jetztIso2 = (new Date).toISOString();
        const {data: ang} = await db.from("commons_gas_angebot").update({
          verbraucht_am: jetztIso2
        }).eq("commons_user", me.id).eq("kette", k2.id).eq("frei", false).eq("zettel_nonce", String(z.nonce).toLowerCase()).is("verbraucht_am", null).gt("gueltig_bis", jetztIso2).select("id, gas_wei, gebuehr_usdc").maybeSingle();
        if (!ang) {
          return fail("Zu diesem Zettel gibt es kein gültiges Angebot. Bitte neu anfragen.");
        }
        const angId2 = String(ang.id);
        const gasWunsch = /^\d{1,30}$/.test(String(ang.gas_wei)) ? BigInt(String(ang.gas_wei)) : 0n;
        const gebuehrSoll = /^\d{1,30}$/.test(String(ang.gebuehr_usdc)) ? BigInt(String(ang.gebuehr_usdc)) : 0n;
        if (gasWunsch <= 0n || gasWunsch > gasWeiMax(k2) || gebuehrSoll <= 0n) {
          return fail("Das Angebot passt nicht mehr. Bitte neu anfragen.");
        }
        if (BigInt(String(z.value)) < gebuehrSoll) {
          return fail("Der Zettel deckt die Gebühr nicht.");
        }
        let d2;
        try {
          d2 = await zettelDeckung(k2, z);
        } catch (_e) {
          await db.from("commons_gas_angebot").update({
            verbraucht_am: null
          }).eq("id", angId2);
          return fail("Die Kette antwortet gerade nicht. Bitte gleich noch einmal.", 503);
        }
        if (d2) {
          return fail(d2);
        }
        let daten;
        try {
          daten = zettelDaten(z);
        } catch (e) {
          return fail(absageText(e, "Der Zettel hat eine unbekannte Form."));
        }
        const {data: zeileId, error: vErr} = await db.rpc("commons_gas_vormerken", {
          p_user: me.id,
          p_kette: k2.id,
          p_echt: k2.echt,
          p_nonce: String(z.nonce).toLowerCase(),
          p_gas_wei: gasWunsch.toString(),
          p_gebuehr: String(z.value),
          p_kosten_wei: (141000n * gasWunsch / GAS_FUER_TRANSFER).toString(),
          p_max: GAS_PRO_TAG,
          p_budget_wei: kettenBudget(k2)
        });
        if (vErr || !zeileId) {
          return vormerkFehler(vErr);
        }
        const zeile = String(zeileId);
        let gebuehrTx = "";
        try {
          return await unterSperre(k2, frist2, async f => {
            gebuehrTx = await sendenMitKennung(f, zeile, "tx_gebuehr", k2.usdc, 0n, daten, 120000n);
            const q = await quittungAbwarten(k2, gebuehrTx, f.ende() - SENDE_MS);
            if (!q) {
              await db.from("commons_gas_tanken").update({
                stand: "haengt",
                fehler: "Gebühr ohne Quittung"
              }).eq("id", zeile).eq("stand", "offen");
              return fail("Die Gebühr ist unterwegs, aber noch nicht bestätigt. Es wurde noch kein Gas geschickt. Versuch es in ein paar Minuten noch einmal, dann kommt das Gas ohne neue Gebühr.", 503);
            }
            if (!transferImBeleg(q, k2, wer, relayer2, gebuehrSoll)) {
              await db.from("commons_gas_tanken").update({
                stand: "fehler",
                fehler: "Gebühr auf der Kette gescheitert",
                fertig_am: (new Date).toISOString()
              }).eq("id", zeile).eq("stand", "offen");
              return fail("Die Gebühr kam nicht an. Es wurde kein Gas geschickt.", 409);
            }
            await db.from("commons_gas_tanken").update({
              stand: "bezahlt"
            }).eq("id", zeile).eq("stand", "offen");
            let txGas = "";
            let letzter = null;
            for (let versuch = 0; versuch < 2 && !txGas; versuch++) {
              try {
                txGas = await gasSchicken(f, zeile, wer, gasWunsch);
              } catch (e) {
                letzter = e;
                if (e instanceof SendungUnklar) {
                  break;
                }
              }
            }
            if (!txGas) {
              await db.from("commons_gas_tanken").update({
                fehler: innererText(letzter)
              }).eq("id", zeile);
              if (letzter instanceof SendungUnklar) {
                return fail("Die Gebühr ist eingegangen. Das Gas ist vielleicht schon unterwegs; beim nächsten Versuch wird das geprüft und, wenn nötig, ohne neue Gebühr nachgeschickt.", 503);
              }
              return fail(absageText(letzter, "Die Gebühr ist eingegangen, das Gas konnte noch nicht hinaus.") + " Beim nächsten Versuch wird es ohne neue Gebühr nachgeschickt.", 503);
            }
            await db.from("commons_gas_tanken").update({
              stand: "fertig",
              tx_gas: txGas,
              fehler: null,
              fertig_am: (new Date).toISOString()
            }).eq("id", zeile);
            return ok({
              ok: true,
              tx_gebuehr: gebuehrTx,
              tx_gas: txGas,
              gas_wei: gasWunsch.toString()
            });
          });
        } catch (e) {
          const satz = innererText(e);
          if (!gebuehrTx && !(e instanceof SendungUnklar)) {
            await vormerkungZurueck(zeile, angId2, satz);
            return fail(absageText(e, "Die Gebühr ließ sich gerade nicht einziehen. Es wurde nichts gesendet. Bitte gleich noch einmal."), 503);
          }
          await db.from("commons_gas_tanken").update({
            fehler: satz
          }).eq("id", zeile).eq("stand", "bezahlt");
          await db.from("commons_gas_tanken").update({
            stand: "haengt",
            fehler: satz
          }).eq("id", zeile).eq("stand", "offen");
          return fail("Der Stand deiner Gebühr ist gerade unklar. Es wurde noch kein Gas geschickt. Versuch es in ein paar Minuten noch einmal: dann wird das geklärt, ohne dass du doppelt zahlst.", 503);
        }
      }

     case "chat_sterne_liste":
      {
        const {data: st} = await db.from("commons_chat_sterne").select("nachricht").eq("wer", me.id).order("created_at", {
          ascending: false
        }).limit(200);
        const ids = (st || []).map(x => String(x.nachricht));
        if (!ids.length) {
          return ok({
            messages: [],
            leute: []
          });
        }
        const {data: msgs} = await db.from("commons_chat_messages").select(CHAT_COLS).in("id", ids).order("created_at", {
          ascending: false
        });
        const wer = new Set;
        for (const m of msgs || []) {
          wer.add(String(m.from_user));
          wer.add(String(m.to_user));
        }
        const {data: profs} = await db.from("commons_profiles").select(PROFILE_COLS).in("id", Array.from(wer));
        return ok({
          messages: msgs || [],
          leute: (profs || []).map(x => pubFremd(x))
        });
      }

     case "chat_reaktion":
      {
        if (limited("reakt:" + me.id, 90, 6e4)) {
          return fail("Zu viele Reaktionen auf einmal.", 429);
        }
        const mid = String(body.message_id || "");
        if (!UUID_MUSTER.test(mid)) {
          return fail("Welche Nachricht?");
        }
        const {data: nr} = await db.from("commons_chat_messages").select("id,from_user,to_user").eq("id", mid).maybeSingle();
        if (!nr) {
          return fail("Nachricht nicht gefunden.", 404);
        }
        if (nr.from_user !== me.id && nr.to_user !== me.id) {
          return fail("Das ist nicht dein Gespräch.", 403);
        }
        const zeichen = String(body.zeichen || "");
        if (!zeichen) {
          await db.from("commons_chat_reaktionen").delete().eq("nachricht", mid).eq("wer", me.id);
          return ok({
            entfernt: true
          });
        }
        if (!reaktionOk(zeichen)) {
          return fail("Das geht als Reaktion nicht.");
        }
        const {error: rf} = await db.from("commons_chat_reaktionen").upsert({
          nachricht: mid,
          wer: me.id,
          zeichen: zeichen
        }, {
          onConflict: "nachricht,wer"
        });
        if (rf) {
          return fail("Die Reaktion ging nicht.");
        }
        const anderer = nr.from_user === me.id ? nr.to_user : nr.from_user;
        background(sendPush(String(anderer), {
          t: "chat",
          fromId: me.id,
          title: me.name,
          body: zeichen + " auf deine Nachricht"
        }));
        return ok({
          zeichen: zeichen
        });
      }

     case "call_start":
      {
        if (limited("call:" + me.id, 10, 6e4)) {
          return fail("Zu viele Anrufe auf einmal.", 429);
        }
        const rec = await profileById(String(body.to_user || ""));
        if (!rec || rec.id === me.id) {
          return fail("Empfänger nicht gefunden.", 404);
        }
        const {data: call, error: error} = await db.from("commons_calls").insert({
          from_user: me.id,
          to_user: rec.id,
          status: "ringing",
          secret: randomToken()
        }).select("*").maybeSingle();
        if (error || !call) {
          return fail("Anruf konnte nicht gestartet werden.");
        }
        await poke(rec.id, {
          t: "call"
        });
        background(ringLoop(call.id, rec.id, me.name, me.id));
        return ok({
          call: {
            id: call.id,
            status: call.status,
            secret: call.secret
          }
        });
      }

     case "call_active":
      {
        const cutoff = new Date(Date.now() - 6e4).toISOString();
        await db.from("commons_calls").update({
          status: "missed",
          ended_at: (new Date).toISOString(),
          secret: ""
        }).eq("to_user", me.id).eq("status", "ringing").lt("created_at", cutoff);
        const {data: call} = await db.from("commons_calls").select("*").eq("to_user", me.id).eq("status", "ringing").gte("created_at", cutoff).order("created_at", {
          ascending: false
        }).limit(1).maybeSingle();
        if (!call) {
          return ok({
            call: null
          });
        }
        const from = await profileById(call.from_user);
        return ok({
          call: {
            id: call.id,
            status: call.status,
            secret: call.secret
          },
          from: from ? pubFremd(from) : null
        });
      }

     case "call_answer":
      {
        const {data: call} = await db.from("commons_calls").select("*").eq("id", String(body.id || "")).maybeSingle();
        if (!call || call.to_user !== me.id) {
          return fail("Anruf nicht gefunden.", 404);
        }
        if (call.status !== "ringing") {
          return fail("Dieser Anruf klingelt nicht mehr.");
        }
        await db.from("commons_calls").update({
          status: "accepted",
          answered_at: (new Date).toISOString()
        }).eq("id", call.id);
        background(sendPush(me.id, {
          t: "call-cancel",
          callId: call.id,
          missed: false
        }, {
          ttl: 60,
          urgency: "high"
        }));
        return ok({
          ok: true
        });
      }

     case "call_decline":
      {
        const {data: call} = await db.from("commons_calls").select("*").eq("id", String(body.id || "")).maybeSingle();
        if (!call || call.to_user !== me.id) {
          return fail("Anruf nicht gefunden.", 404);
        }
        if (call.status === "ringing") {
          await db.from("commons_calls").update({
            status: "declined",
            ended_at: (new Date).toISOString(),
            secret: ""
          }).eq("id", call.id);
          background(sendPush(me.id, {
            t: "call-cancel",
            callId: call.id,
            missed: false
          }, {
            ttl: 60,
            urgency: "high"
          }));
          await poke(call.from_user, {
            t: "call-declined",
            call: {
              id: call.id
            }
          });
        }
        return ok({
          ok: true
        });
      }

     case "call_end":
      {
        const {data: call} = await db.from("commons_calls").select("*").eq("id", String(body.id || "")).maybeSingle();
        if (!call || call.from_user !== me.id && call.to_user !== me.id) {
          return fail("Anruf nicht gefunden.", 404);
        }
        if (call.status === "ringing" || call.status === "accepted") {
          const missed = call.status === "ringing";
          await db.from("commons_calls").update({
            status: missed ? String(body.reason || "") === "missed" ? "missed" : "cancelled" : "ended",
            ended_at: (new Date).toISOString(),
            secret: ""
          }).eq("id", call.id);
          if (missed) {
            background(sendPush(call.to_user, {
              t: "call-cancel",
              callId: call.id,
              missed: true,
              fromName: me.name
            }, {
              ttl: 3600
            }));
            await poke(call.to_user, {
              t: "call-cancel",
              call: {
                id: call.id
              }
            });
          } else {
            const other = call.from_user === me.id ? call.to_user : call.from_user;
            await poke(other, {
              t: "call-ended",
              call: {
                id: call.id
              }
            });
          }
        }
        return ok({
          ok: true
        });
      }

     case "push_subscribe":
      {
        const sub = body.subscription;
        if (!sub || !sub.endpoint) {
          return fail("Ungültiges Abo.");
        }
        if (await gebremst("psub:" + me.id, 20, 3600, true)) {
          return fail("Zu viele Versuche.", 429);
        }
        let ziel;
        try {
          ziel = new URL(String(sub.endpoint));
        } catch (_e) {
          return fail("Ungültiges Abo.");
        }
        const PUSH_DIENSTE = [ "fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com", "push.apple.com", "notify.windows.com" ];
        const hostOk = PUSH_DIENSTE.some(d => ziel.hostname === d || ziel.hostname.endsWith("." + d));
        if (ziel.protocol !== "https:" || !hostOk || String(sub.endpoint).length > 1e3 || JSON.stringify(sub).length > 4e3) {
          return fail("Ungültiges Abo.");
        }
        await db.from("commons_push_subs").upsert({
          endpoint: sub.endpoint,
          user_id: me.id,
          sub: sub,
          token_hash: sitzung.hash
        });
        return ok({
          ok: true
        });
      }

     case "push_unsubscribe":
      {
        const endpoint = String(body.endpoint || "");
        if (endpoint) {
          await db.from("commons_push_subs").delete().eq("endpoint", endpoint).eq("user_id", me.id);
        }
        return ok({
          ok: true
        });
      }

     case "push_test":
      {
        if (await gebremst("ptest:" + me.id, 5, 3600, true)) {
          return fail("Zu viele Versuche.", 429);
        }
        await sendPush(me.id, {
          t: "info",
          title: "COMMONS",
          body: "Push funktioniert auf diesem Gerät."
        });
        return ok({
          ok: true
        });
      }

     case "csp_meldung":
      {
        if (limited("csp:" + me.id, 20, 36e5)) {
          return ok({
            ok: true
          });
        }
        if (await gebremst("csp:" + me.id, 20, 3600)) {
          return ok({
            ok: true
          });
        }
        const sauber = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").slice(0, n);
        const ohneAnfrage = v => sauber(String(v ?? "").slice(0, 400).split(/[?#]/)[0], 200);
        const direktive = sauber(body.direktive, 60).replace(/[^a-z-]/g, "");
        console.warn("csp-verstoss", me.id, direktive, ohneAnfrage(body.blockiert), ohneAnfrage(body.quelle));
        return ok({
          ok: true
        });
      }

     case "programs_list":
      {
        const [{data: data}, freiR] = await Promise.all([ db.from("commons_programs").select("id, name, url, koppelbar, eingebaut, kurz, farbe, einheit, art, freigegeben, daten_url").eq("freigegeben", true).order("eingebaut", {
          ascending: false
        }).order("id"), me.is_admin ? Promise.resolve(null) : db.from("commons_zugang").select("program").eq("commons_user", me.id) ]);
        const alle = (data || []).map(mitFesterAdresse);
        let programs = alle;
        if (!me.is_admin) {
          const {data: frei, error: freiErr} = freiR || {
            data: null,
            error: {
              message: "keine Antwort"
            }
          };
          if (freiErr) {
            return fail("Die Freischaltungen sind gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
          }
          const erlaubt = new Set((frei || []).map(r => r.program));
          programs = alle.filter(p => erlaubt.has(p.id));
        }
        return ok({
          programs: programs,
          verified: !!me.verified || !!me.is_admin,
          programme_gesamt: alle.length
        });
      }

     case "program_ticket":
      {
        if (!me.is_admin && !me.verified) {
          return fail("Dein Konto ist noch nicht freigeschaltet. Der Admin muss dich zuerst verifizieren.", 403);
        }
        const prog = String(body.program || "");
        const {data: pRoh} = await db.from("commons_programs").select("id, url, freigegeben").eq("id", prog).maybeSingle();
        if (!pRoh) {
          return fail("Unbekanntes Programm.", 404);
        }
        const p = mitFesterAdresse(pRoh);
        if (!await programmOffen(me, p)) {
          return fail("Dieses Programm ist für dich nicht freigeschaltet. Der Admin schaltet jedes Programm einzeln frei.", 403);
        }
        const ticket = await signTicket({
          u: me.id,
          n: me.name,
          h: me.handle,
          p: p.id,
          j: randomToken(),
          exp: Date.now() + 12e4
        });
        return ok({
          ticket: ticket,
          url: p.url
        });
      }

     case "link_code":
      {
        if (!me.is_admin && !me.verified) {
          return fail("Dein Konto ist noch nicht freigeschaltet.", 403);
        }
        if (limited("lcode:" + me.id, 6, 6e5)) {
          return fail("Zu viele Codes auf einmal. Kurz warten.", 429);
        }
        const prog2 = String(body.program || "");
        const {data: pRow} = await db.from("commons_programs").select("id, name, koppelbar, freigegeben").eq("id", prog2).maybeSingle();
        if (!pRow) {
          return fail("Unbekanntes Programm.", 404);
        }
        if (!await programmOffen(me, pRow)) {
          return fail("Dieses Programm ist für dich nicht freigeschaltet. Der Admin schaltet jedes Programm einzeln frei.", 403);
        }
        const raw = randomCode(2).replace("CMN-", "").replace("-", "");
        const codeText = raw.slice(0, 4) + "-" + raw.slice(4, 8);
        await db.from("commons_links").insert({
          user_id: me.id,
          program: pRow.id,
          code_hash: await sha256("link:" + pRow.id + ":" + raw),
          expires_at: new Date(Date.now() + 15 * 6e4).toISOString()
        });
        const {data: sys2} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
        if (sys2) {
          await db.from("commons_mails").insert({
            from_user: sys2.id,
            to_user: me.id,
            to_addr: me.handle + "@" + MAIL_DOMAIN,
            subject: "Dein Anmelde-Code für " + pRow.name,
            body: "Dein Anmelde-Code für " + pRow.name + ":\n\n" + codeText + "\n\nGib ihn dort auf der Anmeldeseite ein, dann bist du drin. Er gilt 15 Minuten und genau einmal; einen neuen holst du dir hier jederzeit." + (pRow.koppelbar ? "\n\nHast du dort noch ein altes Konto von früher? Dann verbindet derselbe Code es beim ersten Mal mit COMMONS, und danach ist es einfach dein Konto." : "") + "\n\nDein COMMONS"
          });
        }
        background(sendPush(me.id, {
          t: "mail",
          fromId: "system",
          title: "Anmelde-Code für " + pRow.name,
          body: "Der Code liegt in deinem Posteingang."
        }));
        return ok({
          ok: true
        });
      }

     case "client_create":
      {
        if (!me.is_admin && !me.verified) {
          return fail("Dein Konto ist noch nicht freigeschaltet.", 403);
        }
        if (!me.is_admin && !me.entwickler) {
          return fail("Für dein Konto ist der Entwicklerbereich nicht freigeschaltet. Der Admin schaltet ihn einzeln frei.", 403);
        }
        if (await gebremst("cnew:" + me.id, 5, 3600)) {
          return fail("Zu viele Schlüssel auf einmal. Kurz warten.", 429);
        }
        const name = String(body.name || "").trim().slice(0, 60);
        if (name.length < 2) {
          return fail("Gib deinem Projekt einen Namen.");
        }
        const redirect = String(body.redirect || "").trim().slice(0, 300);
        if (!/^https:\/\//i.test(redirect) && !/^http:\/\/localhost(:\d{2,5})?\//i.test(redirect)) {
          return fail("Die Rueckkehr-Adresse muss mit https:// beginnen (oder http://localhost zum Ausprobieren).");
        }
        const grenze = me.is_admin ? 100 : me.key_limit || 0;
        const {count: count} = await db.from("commons_clients").select("id", {
          count: "exact",
          head: true
        }).eq("besitzer", me.id);
        if ((count || 0) >= grenze) {
          return fail(grenze === 0 ? "Für dein Konto ist noch kein Schlüssel freigegeben. Der Admin legt fest, wie viele du anlegen darfst." : "Du hast deine " + grenze + " Schlüssel schon vergeben. Mehr gibt der Admin frei.");
        }
        const art = body.art === "programm" ? "programm" : "login";
        const datenUrl = String(body.daten_url || "").trim().slice(0, 300);
        const kennung = String(body.programm_kennung || "").trim().toLowerCase().slice(0, 30);
        if (art === "programm") {
          if (!/^[a-z][a-z0-9-]{2,29}$/.test(kennung)) {
            return fail("Die Programm-Kennung besteht aus Kleinbuchstaben, Ziffern und Strichen, 3 bis 30 Zeichen, und fängt mit einem Buchstaben an.");
          }
          if (!/^https:\/\//i.test(datenUrl) || /^https:\/\/(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|\[)/i.test(datenUrl)) {
            return fail("Ein Programm braucht eine Daten-Adresse. Sie muss mit https:// beginnen und öffentlich erreichbar sein.");
          }
          const {data: schonDa} = await db.from("commons_programs").select("id").eq("id", kennung).maybeSingle();
          if (schonDa) {
            return fail("Diese Programm-Kennung ist schon vergeben. Nimm eine andere.");
          }
        }
        const cid = "c_" + Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b => b.toString(16).padStart(2, "0")).join("");
        const geheim = randomToken() + randomToken();
        const {error: error} = await db.from("commons_clients").insert({
          id: cid,
          name: name,
          besitzer: me.id,
          geheim_hash: await sha256("cs:" + cid + ":" + geheim),
          redirect: redirect,
          art: art,
          daten_url: art === "programm" ? datenUrl : null,
          programm_kennung: art === "programm" ? kennung : null,
          freigegeben: !!me.is_admin
        });
        if (error) {
          if (String(error.code) === "23505") {
            return fail("Diese Programm-Kennung ist schon vergeben. Nimm eine andere.");
          }
          return fail("Der Schlüssel konnte nicht angelegt werden.", 503);
        }
        if (!me.is_admin) {
          const {data: sysC} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
          const {data: admins} = await db.from("commons_profiles").select("id, handle").eq("is_admin", true);
          for (const a of admins || []) {
            if (sysC) {
              await db.from("commons_mails").insert({
                from_user: sysC.id,
                to_user: a.id,
                to_addr: a.handle + "@" + MAIL_DOMAIN,
                subject: "Anfrage: " + einzeilig(name) + (art === "programm" ? " möchte ein Programm werden" : " möchte den COMMONS-Login"),
                body: einzeilig(me.name) + " (" + me.handle + "@" + MAIL_DOMAIN + ") hat ein Projekt eingetragen:\n\n  Name:    " + einzeilig(name) + "\n  Art:     " + (art === "programm" ? "Anmelden und eigenes Programm mit Daten" : "Nur anmelden") + "\n" + (art === "programm" ? "  Kennung: " + einzeilig(kennung) + "\n  Daten:   " + einzeilig(datenUrl, 300) + "\n" : "") + "  Zurueck: " + einzeilig(redirect, 300) + "\n\nEs kann noch nichts: erst wenn du es im Admin-Bereich freigibst, darf es Konten fragen, wer sie sind" + (art === "programm" ? ", und erst dann holt COMMONS Zahlen bei ihm" : "") + ".\n\nDanach schaltest du es wie die anderen je Mensch einzeln frei.\n\nDein COMMONS"
              });
            }
            background(sendPush(a.id, {
              t: "info",
              title: "Neue Anfrage",
              body: einzeilig(me.name) + " möchte " + einzeilig(name) + " anschließen."
            }));
            await poke(a.id, {
              t: "clients"
            });
          }
        }
        let programmFehler = null;
        if (art === "programm" && me.is_admin) {
          programmFehler = await programmAusSchluessel(cid, {
            name: name,
            besitzer: me.id,
            daten_url: datenUrl,
            programm_kennung: kennung
          }, me.id);
        }
        return ok({
          client_id: cid,
          client_secret: geheim,
          daten_schluessel: art === "programm" && me.is_admin && !programmFehler ? await datenSchluesselHex(kennung) : null,
          art: art,
          freigegeben: !!me.is_admin,
          programm_fehler: programmFehler,
          hinweis: "Das Geheimnis siehst du nur jetzt. Leg es an einen sicheren Ort, niemals in ein öffentliches Repository."
        });
      }

     case "client_list":
      {
        const {data: data} = await db.from("commons_clients").select("id, name, redirect, freigegeben, art, daten_url, programm_kennung, erstellt_am, zuletzt_genutzt").eq("besitzer", me.id).order("erstellt_am", {
          ascending: false
        });
        const kennungen = (data || []).map(c => c.programm_kennung).filter(k => !!k);
        const {data: progZeilen} = kennungen.length ? await db.from("commons_programs").select("id, name, kurz, farbe, einheit, freigegeben, katalog_am").in("id", kennungen) : {
          data: []
        };
        const progMap = new Map((progZeilen || []).map(g => [ String(g.id), g ]));
        const {data: zugZeilen} = kennungen.length ? await db.from("commons_zugang").select("program").in("program", kennungen) : {
          data: []
        };
        const nutzerJe = new Map;
        for (const z of zugZeilen || []) {
          nutzerJe.set(z.program, (nutzerJe.get(z.program) || 0) + 1);
        }
        const raus = [];
        for (const c of data || []) {
          const zeile = {
            ...c
          };
          if (!me.is_admin && c.art === "programm" && c.freigegeben && c.programm_kennung) {
            zeile.daten_schluessel = await datenSchluesselHex(c.programm_kennung);
          }
          const g = c.programm_kennung ? progMap.get(String(c.programm_kennung)) : null;
          zeile.programm = g ? {
            id: g.id,
            name: g.name,
            kurz: g.kurz,
            farbe: g.farbe,
            einheit: g.einheit,
            laeuft: !!g.freigegeben,
            katalog_am: g.katalog_am || null,
            nutzer: nutzerJe.get(String(c.programm_kennung)) || 0
          } : null;
          raus.push(zeile);
        }
        let alleProgramme = null;
        if (me.is_admin) {
          const {data: pg} = await db.from("commons_programs").select("id, name, kurz, farbe, einheit, eingebaut, freigegeben, daten_url, besitzer, aus_client").order("eingebaut", {
            ascending: false
          }).order("id");
          const besitzerIds = Array.from(new Set((pg || []).map(g => g.besitzer).filter(Boolean)));
          const {data: leute} = besitzerIds.length ? await db.from("commons_profiles").select("id, name, handle").in("id", besitzerIds) : {
            data: []
          };
          const werMap = new Map((leute || []).map(x => [ x.id, x ]));
          const {data: zug} = await db.from("commons_zugang").select("program");
          const nutzerJe2 = new Map;
          for (const zz of zug || []) {
            nutzerJe2.set(zz.program, (nutzerJe2.get(zz.program) || 0) + 1);
          }
          alleProgramme = (pg || []).map(g => {
            const b = g.besitzer ? werMap.get(String(g.besitzer)) : null;
            return {
              id: g.id,
              name: g.name,
              kurz: g.kurz,
              farbe: g.farbe,
              einheit: g.einheit,
              eingebaut: !!g.eingebaut,
              laeuft: !!g.freigegeben,
              daten_da: !!g.daten_url,
              schluessel: g.aus_client || null,
              besitzer_name: b ? b.name : null,
              besitzer_adresse: b ? b.handle + "@" + MAIL_DOMAIN : null,
              nutzer: nutzerJe2.get(String(g.id)) || 0
            };
          });
        }
        return ok({
          clients: raus,
          limit: me.is_admin ? 100 : me.key_limit || 0,
          entwickler: !!me.entwickler || !!me.is_admin,
          alle_programme: alleProgramme
        });
      }

     case "client_delete":
      {
        const cid = String(body.client_id || "");
        const {data: data} = await db.from("commons_clients").delete().eq("id", cid).eq("besitzer", me.id).select("id").maybeSingle();
        if (!data) {
          return fail("Nicht gefunden.", 404);
        }
        return ok({
          ok: true
        });
      }

     case "client_info":
      {
        const cid = String(body.client_id || "");
        const redirect = String(body.redirect || "");
        const {data: cl} = await db.from("commons_clients").select("id, name, redirect, freigegeben, besitzer, programm_kennung").eq("id", cid).maybeSingle();
        if (!cl) {
          return fail("Dieses Projekt kennt COMMONS nicht.", 404);
        }
        if (redirect && redirect !== cl.redirect) {
          return fail("Die Rueckkehr-Adresse passt nicht zu diesem Projekt.", 400);
        }
        const bes = await profileById(cl.besitzer);
        const zugang = !(me.verified || me.is_admin) ? "konto" : cl.freigegeben ? await clientZugang(me, cl) : "gesperrt";
        return ok({
          client: {
            id: cl.id,
            name: cl.name,
            redirect: cl.redirect,
            freigegeben: cl.freigegeben,
            besitzer: bes ? bes.handle + "@" + MAIL_DOMAIN : null,
            zugang: zugang
          }
        });
      }

     case "client_authorize":
      {
        if (!me.is_admin && !me.verified) {
          return fail("Dein Konto ist noch nicht freigeschaltet. Der Admin sieht es sich an.", 403);
        }
        if (await gebremst("cauth:" + me.id, 30, 600)) {
          return fail("Zu viele Anmeldungen auf einmal.", 429);
        }
        const cid = String(body.client_id || "");
        const redirect = String(body.redirect || "");
        const {data: cl} = await db.from("commons_clients").select("id, name, redirect, freigegeben, programm_kennung").eq("id", cid).maybeSingle();
        if (!cl) {
          return fail("Dieses Projekt kennt COMMONS nicht.", 404);
        }
        if (!cl.freigegeben) {
          return fail("Dieses Projekt ist noch nicht freigegeben.", 403);
        }
        if (redirect !== cl.redirect) {
          return fail("Die Rueckkehr-Adresse passt nicht zu diesem Projekt.", 400);
        }
        const zugang = await clientZugang(me, cl);
        if (zugang === "unfertig") {
          return fail("Dieses Programm ist noch nicht fertig eingerichtet. Der Admin muss die Freigabe wiederholen.", 409);
        }
        if (zugang !== "frei") {
          return fail("Dieses Programm ist für dich nicht freigeschaltet. Der Admin schaltet jedes Programm einzeln frei.", 403);
        }
        const challenge = String(body.code_challenge || "");
        const methode = String(body.code_challenge_method || "");
        if (!challenge && methode) {
          return fail("code_challenge_method ohne code_challenge.", 400);
        }
        if (challenge) {
          if (methode !== "S256") {
            return fail("Nur code_challenge_method=S256 wird unterstützt.", 400);
          }
          if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
            return fail("Die code_challenge hat nicht die Form von S256.", 400);
          }
        }
        const code = randomToken();
        const {error: error} = await db.from("commons_client_codes").insert({
          code_hash: await sha256("cc:" + cid + ":" + code),
          client_id: cid,
          commons_user: me.id,
          redirect: cl.redirect,
          laeuft_ab_am: new Date(Date.now() + 12e4).toISOString(),
          ...challenge ? {
            code_challenge: challenge,
            code_challenge_art: "S256"
          } : {}
        });
        if (error) {
          return fail("Der Code konnte nicht angelegt werden.", 503);
        }
        db.from("commons_client_codes").delete().lt("laeuft_ab_am", new Date(Date.now() - 864e5).toISOString()).then(() => {});
        return ok({
          code: code,
          redirect: cl.redirect
        });
      }

     case "programm_daten":
      {
        return await programmDatenEins(me, body);
      }

     case "programm_daten_buendel":
      {
        const abfragen = Array.isArray(body.abfragen) ? body.abfragen : null;
        if (!abfragen || !abfragen.length || abfragen.length > DATEN_BUENDEL_MAX) {
          return fail("Das Bündel ist leer oder zu groß.");
        }
        const gelesen = new Map;
        const pruefen = prog => {
          if (!gelesen.has(prog)) {
            gelesen.set(prog, programmPruefen(me, prog));
          }
          return gelesen.get(prog);
        };
        const ergebnisse = await Promise.all(abfragen.map(async x => {
          if (!x || typeof x !== "object" || Array.isArray(x)) {
            return {
              status: 400,
              daten: {
                error: "Ungültige Abfrage im Bündel."
              }
            };
          }
          try {
            const res = await programmDatenEins(me, x, pruefen);
            return {
              status: res.status,
              daten: await res.json()
            };
          } catch (_e) {
            return {
              status: 503,
              daten: {
                error: "Der Server ist gerade nicht erreichbar. Bitte gleich noch einmal."
              }
            };
          }
        }));
        return ok({
          ergebnisse: ergebnisse
        });
      }

     case "programm_kopplung":
      {
        const prog = String(body.program || "");
        const {data: p} = await db.from("commons_programs").select("id, name, daten_url, freigegeben").eq("id", prog).maybeSingle();
        if (!p) {
          return fail("Unbekanntes Programm.", 404);
        }
        if (!await programmOffen(me, p)) {
          return fail("Dieses Programm ist für dich nicht freigeschaltet.", 403);
        }
        const {data: k} = await db.from("commons_kopplung").select("erstmals_am, zuletzt_am, quelle").eq("commons_user", me.id).eq("program", p.id).maybeSingle();
        const gekoppelt = !!k;
        const fest = EINGEBAUT[p.id];
        let daten = false;
        let datenFehler = null;
        if (!p.daten_url) {
          datenFehler = "ohne-adresse";
        } else if (gekoppelt || me.is_admin) {
          if (await gebremst("kopp:" + me.id, 60, 600)) {
            datenFehler = "zu-viele";
          } else {
            const r = await lukeRufen(p, me.id, "katalog", {});
            daten = !r.fehler;
            datenFehler = r.fehler;
          }
        }
        return ok({
          program: p.id,
          gekoppelt: gekoppelt,
          seit: k ? k.erstmals_am : null,
          zuletzt: k ? k.zuletzt_am : null,
          quelle: k ? k.quelle : null,
          daten: daten,
          daten_fehler: datenFehler,
          url: fest ? fest.url : ""
        });
      }

     case "profilbild_abgleich_liste":
      {
        if (limited("pbal:" + me.id, 60, 6e5)) {
          return fail("Zu viele Abfragen. Kurz warten.", 429);
        }
        const [{data: progs, error: pErr}, freiR] = await Promise.all([ db.from("commons_programs").select("id, name, eingebaut").eq("freigegeben", true).order("eingebaut", {
          ascending: false
        }).order("id"), me.is_admin ? Promise.resolve(null) : db.from("commons_zugang").select("program").eq("commons_user", me.id) ]);
        if (pErr) {
          return fail("Die Programme sind gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
        }
        let liste = progs || [];
        if (!me.is_admin) {
          const {data: frei, error: freiErr} = freiR || {
            data: null,
            error: {
              message: "keine Antwort"
            }
          };
          if (freiErr) {
            return fail("Die Freischaltungen sind gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
          }
          const erlaubt = new Set((frei || []).map(r => r.program));
          liste = liste.filter(p => erlaubt.has(p.id));
        }
        const ids = liste.map(p => p.id);
        if (!ids.length) {
          return ok({
            programme: [],
            bild: !!me.bild_stand,
            bereit: true
          });
        }
        const nutztJe = ids.filter(id => !PROGRAMME_OHNE_PROFILBILD.has(id));
        const [version, {data: kopp, error: kErr}, {data: abg, error: aErr}, nutztR] = await Promise.all([ profilbildVersion(me.bild_stand), db.from("commons_kopplung").select("program, erstmals_am").eq("commons_user", me.id).in("program", ids), db.from(PROFILBILD_TABELLE).select("program, an, geaendert_am, abgeholt_am, abgeholt_stand").eq("commons_user", me.id).in("program", ids), Promise.all(nutztJe.map(id => db.from(PROFILBILD_TABELLE).select("program").eq("program", id).not("abgeholt_am", "is", null).limit(1))) ]);
        if (kErr) {
          return fail("Die Verbindungen sind gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
        }
        const verbunden = new Map((kopp || []).map(k => [ k.program, k.erstmals_am ]));
        const bereit = !aErr;
        if (aErr && !profilbildTabelleFehlt(aErr)) {
          return fail("Der Abgleich ist gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
        }
        const meine = new Map((abg || []).map(a => [ String(a.program), a ]));
        const nutzt = new Set;
        if (bereit) {
          nutztR.forEach((r, i) => {
            if (r.data && r.data.length) {
              nutzt.add(nutztJe[i]);
            }
          });
        }
        return ok({
          programme: liste.map(p => {
            const a = meine.get(p.id);
            const hat = !PROGRAMME_OHNE_PROFILBILD.has(p.id);
            return {
              program: p.id,
              name: p.name,
              verbunden: verbunden.has(p.id),
              seit: verbunden.get(p.id) || null,
              hat_profilbild: hat,
              abgleich: hat && !!a && a.an === true,
              geaendert_am: a ? a.geaendert_am || null : null,
              nutzt: nutzt.has(p.id),
              abgeholt_am: a ? a.abgeholt_am || null : null,
              aktuell: !!a && a.an === true && !!a.abgeholt_am && a.abgeholt_stand === version && Date.parse(String(a.abgeholt_am)) >= Date.parse(String(a.geaendert_am || ""))
            };
          }),
          bild: !!me.bild_stand,
          bereit: bereit
        });
      }

     case "profilbild_abgleich_setzen":
      {
        if (limited("pbas:" + me.id, 30, 6e5) || await gebremst("pbas:" + me.id, 30, 600)) {
          return fail("Zu viele Änderungen auf einmal. Kurz warten.", 429);
        }
        const prog = String(body.program || "");
        if (!/^[a-z][a-z0-9-]{1,39}$/.test(prog)) {
          return fail("Unbekanntes Programm.", 404);
        }
        if (typeof body.an !== "boolean") {
          return fail("Bitte an oder aus angeben.");
        }
        const jetztA = (new Date).toISOString();
        const fehltTabelle = () => fail("Der Profilbild-Abgleich ist auf dem Server noch nicht eingerichtet.", 503);
        if (body.an === false) {
          const {error: uErr} = await db.from(PROFILBILD_TABELLE).update({
            an: false,
            geaendert_am: jetztA
          }).eq("commons_user", me.id).eq("program", prog);
          if (uErr) {
            return profilbildTabelleFehlt(uErr) ? fehltTabelle() : fail("Das ließ sich gerade nicht speichern.", 503);
          }
          protokollMehr = {
            programm: prog,
            an: false
          };
          return ok({
            program: prog,
            abgleich: false,
            geaendert_am: jetztA
          });
        }
        if (!me.is_admin && !me.verified) {
          return fail("Dein Konto ist noch nicht freigeschaltet.", 403);
        }
        if (PROGRAMME_OHNE_PROFILBILD.has(prog)) {
          return fail("Dieses Programm hat kein Profilbild.", 409);
        }
        const {data: pA} = await db.from("commons_programs").select("id, freigegeben").eq("id", prog).maybeSingle();
        if (!pA) {
          return fail("Unbekanntes Programm.", 404);
        }
        if (!await programmOffen(me, pA)) {
          return fail("Dieses Programm ist für dich nicht freigeschaltet.", 403);
        }
        const {data: kA, error: kAErr} = await db.from("commons_kopplung").select("program").eq("commons_user", me.id).eq("program", prog).maybeSingle();
        if (kAErr) {
          return fail("Die Verbindung ist gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
        }
        if (!kA) {
          return fail("Erst verbinden: melde dich einmal über COMMONS bei diesem Programm an, dann geht der Abgleich.", 409);
        }
        const {error: sErr} = await db.from(PROFILBILD_TABELLE).upsert({
          commons_user: me.id,
          program: prog,
          an: true,
          geaendert_am: jetztA
        }, {
          onConflict: "commons_user,program"
        });
        if (sErr) {
          return profilbildTabelleFehlt(sErr) ? fehltTabelle() : fail("Das ließ sich gerade nicht speichern.", 503);
        }
        protokollMehr = {
          programm: prog,
          an: true
        };
        return ok({
          program: prog,
          abgleich: true,
          geaendert_am: jetztA
        });
      }

     case "einstellungen_lesen":
      {
        if (limited("einstl:" + me.id, 60, 6e5)) {
          return fail("Zu viele Abfragen. Kurz warten.", 429);
        }
        const {data: z, error: zErr} = await db.from(EINSTELLUNGEN_TABELLE).select("daten, staende, stand").eq("commons_user", me.id).maybeSingle();
        if (zErr) {
          if (profilbildTabelleFehlt(zErr)) {
            return ok({
              einstellungen: null,
              staende: {},
              stand: null,
              bereit: false
            });
          }
          return fail("Die Einstellungen sind gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
        }
        let einst = z ? z.daten : null;
        if (einstObjekt(einst) && "anordnung" in einst) {
          einst = {
            ...einst
          };
          delete einst.anordnung;
        }
        return ok({
          einstellungen: einst,
          staende: z && einstObjekt(z.staende) ? z.staende : {},
          stand: z ? z.stand : null,
          bereit: true
        });
      }

     case "einstellungen_speichern":
      {
        if (limited("einsts:" + me.id, 30, 6e5) || await gebremst("einsts:" + me.id, 30, 600)) {
          return fail("Zu oft gespeichert. Kurz warten.", 429);
        }
        let rohLaenge = 0;
        try {
          rohLaenge = JSON.stringify(body.einstellungen === void 0 ? null : body.einstellungen).length;
        } catch (_e) {
          rohLaenge = Infinity;
        }
        if (rohLaenge > EINSTELLUNGEN_HOECHSTENS) {
          return fail("Die Einstellungen sind zu groß (höchstens 16 KB).", 413);
        }
        const geprueft = einstellungenPruefen(body.einstellungen);
        if ("fehler" in geprueft) {
          return fail(geprueft.fehler);
        }
        const fehltE = () => fail("Das Speichern für alle Geräte ist auf dem Server noch nicht eingerichtet.", 503);
        const nichtE = () => fail("Das ließ sich gerade nicht speichern.", 503);
        for (let versuch = 0; versuch < 3; versuch++) {
          const {data: alt, error: altErr} = await db.from(EINSTELLUNGEN_TABELLE).select("daten, staende, stand").eq("commons_user", me.id).maybeSingle();
          if (altErr) {
            return profilbildTabelleFehlt(altErr) ? fehltE() : nichtE();
          }
          const daten = alt && einstObjekt(alt.daten) ? {
            ...alt.daten
          } : {};
          const staende = alt && einstObjekt(alt.staende) ? {
            ...alt.staende
          } : {};
          const anordnungAlt = anordnungKontoSauber(daten.anordnung);
          for (const k of Object.keys(daten)) {
            if (k !== "darstellung" && k !== "logo" && k !== "start") {
              delete daten[k];
            }
          }
          for (const k of Object.keys(staende)) {
            if (EINST_TEILE.indexOf(k) < 0) {
              delete staende[k];
            }
          }
          let jetztE = (new Date).toISOString();
          if (alt && Date.parse(String(alt.stand || "")) >= Date.parse(jetztE)) {
            jetztE = new Date(Date.parse(String(alt.stand)) + 1).toISOString();
          }
          const start = einstObjekt(daten.start) ? {
            ...daten.start
          } : {};
          for (const [teil, wert] of Object.entries(geprueft.teile)) {
            if (teil === "start.handy" || teil === "start.desktop") {
              start[teil.slice(6)] = wert;
            } else {
              daten[teil] = wert;
            }
            staende[teil] = jetztE;
          }
          if (Object.keys(start).length) {
            daten.start = start;
          }
          if (JSON.stringify(daten).length > EINSTELLUNGEN_HOECHSTENS) {
            return fail("Die Einstellungen sind zu groß (höchstens 16 KB).", 413);
          }
          let verdraengt = 0;
          while (Object.keys(anordnungAlt).length && pgTextLaenge({
            ...daten,
            anordnung: anordnungAlt
          }) > EINST_ZEILE_MAX) {
            const weg = anrAeltesteSeite(anordnungAlt, "");
            if (!weg) {
              break;
            }
            delete anordnungAlt[weg];
            verdraengt++;
          }
          if (Object.keys(anordnungAlt).length) {
            daten.anordnung = anordnungAlt;
          }
          if (pgTextLaenge(daten) > EINST_ZEILE_MAX) {
            return fail("Die Einstellungen sind zu groß (höchstens 16 KB).", 413);
          }
          if (!alt) {
            const {error: iErr} = await db.from(EINSTELLUNGEN_TABELLE).insert({
              commons_user: me.id,
              daten: daten,
              staende: staende,
              stand: jetztE
            });
            if (iErr && String(iErr.code) === "23505") {
              continue;
            }
            if (iErr) {
              return profilbildTabelleFehlt(iErr) ? fehltE() : nichtE();
            }
          } else {
            const {data: neu, error: uErr} = await db.from(EINSTELLUNGEN_TABELLE).update({
              daten: daten,
              staende: staende,
              stand: jetztE
            }).eq("commons_user", me.id).eq("stand", alt.stand).select("commons_user");
            if (uErr) {
              return profilbildTabelleFehlt(uErr) ? fehltE() : nichtE();
            }
            if (!neu || neu.length !== 1) {
              continue;
            }
          }
          return ok(Object.assign({
            stand: jetztE,
            staende: staende,
            teile: Object.keys(geprueft.teile)
          }, verdraengt ? {
            anordnung_verdraengt: verdraengt
          } : {}));
        }
        return fail("Gerade hat ein anderes Gerät gespeichert. Bitte noch einmal tippen.", 409);
      }

     case "anordnung_lesen":
      {
        if (limited("anrl:" + me.id, 60, 6e5)) {
          return fail("Zu viele Abfragen. Kurz warten.", 429);
        }
        const seite = typeof body.seite === "string" ? body.seite : "";
        if (!ANR_SEITE.test(seite)) {
          return fail("Unbekannte Seite für die Anordnung.");
        }
        const {data: z, error: zErr} = await db.from(EINSTELLUNGEN_TABELLE).select("daten").eq("commons_user", me.id).maybeSingle();
        if (zErr) {
          if (profilbildTabelleFehlt(zErr)) {
            return ok({
              seite: seite,
              handy: null,
              rechner: null,
              staende: {},
              bereit: false
            });
          }
          return fail("Die Anordnung ist gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
        }
        const alle = anordnungKontoSauber(z && einstObjekt(z.daten) ? z.daten.anordnung : null);
        const e = Object.prototype.hasOwnProperty.call(alle, seite) ? alle[seite] : null;
        return ok({
          seite: seite,
          handy: e && e.handy ? e.handy : null,
          rechner: e && e.rechner ? e.rechner : null,
          staende: e && einstObjekt(e.staende) ? e.staende : {},
          bereit: true
        });
      }

     case "anordnung_speichern":
      {
        if (!me.is_admin && !me.verified) {
          return fail("Dein Konto ist noch nicht freigeschaltet.", 403);
        }
        if (limited("anrs:" + me.id, 60, 6e5) || await gebremst("anrs:" + me.id, 60, 600)) {
          return failMehr("Zu oft gespeichert. Kurz warten.", 429, "Es wurde in kurzer Zeit sehr oft gespeichert.", [ "Eine Minute warten.", "Dann noch einmal „Auf allen Geräten speichern“ tippen." ]);
        }
        const seite = typeof body.seite === "string" ? body.seite : "";
        if (!ANR_SEITE.test(seite)) {
          return fail("Unbekannte Seite für die Anordnung.");
        }
        const fassung = body.fassung === "handy" || body.fassung === "rechner" ? body.fassung : "";
        if (!fassung) {
          return fail("Unbekannte Fassung: handy oder rechner.");
        }
        let rohA = 0;
        try {
          rohA = JSON.stringify(body.stand === void 0 ? null : body.stand).length;
        } catch (_e) {
          rohA = Infinity;
        }
        if (rohA > ANR_STAND_MAX) {
          return fail("Die Anordnung ist zu groß (höchstens 12.000 Zeichen).", 413);
        }
        let neuStand = null;
        if (body.stand !== null) {
          const g = anordnungStandPruefen(anrArt(seite), body.stand, "stand");
          if (typeof g === "string") {
            return fail(g);
          }
          neuStand = g;
        }
        const fehltA = () => fail("Das Speichern für alle Geräte ist auf dem Server noch nicht eingerichtet.", 503);
        const nichtA = () => fail("Das ließ sich gerade nicht speichern.", 503);
        const voll = () => failMehr("Am Konto ist kein Platz mehr für diese Anordnung.", 413, "Für „Auf allen Geräten“ hat jedes Konto Platz für die Anordnungen von etwa drei bis fünf Programmen; Gestaltung und Startseite gehen vor.", [ "Auf diesem Gerät gilt deine Reihenfolge trotzdem.", "Auf einem anderen Gerät stellst du sie dort genauso ein." ]);
        for (let versuch = 0; versuch < 3; versuch++) {
          const {data: alt, error: altErr} = await db.from(EINSTELLUNGEN_TABELLE).select("daten, staende, stand").eq("commons_user", me.id).maybeSingle();
          if (altErr) {
            return profilbildTabelleFehlt(altErr) ? fehltA() : nichtA();
          }
          const daten = alt && einstObjekt(alt.daten) ? {
            ...alt.daten
          } : {};
          const alle = anordnungKontoSauber(daten.anordnung);
          let jetztA = (new Date).toISOString();
          if (alt && Date.parse(String(alt.stand || "")) >= Date.parse(jetztA)) {
            jetztA = new Date(Date.parse(String(alt.stand)) + 1).toISOString();
          }
          const e = Object.prototype.hasOwnProperty.call(alle, seite) ? {
            ...alle[seite]
          } : {};
          const st = einstObjekt(e.staende) ? {
            ...e.staende
          } : {};
          if (neuStand) {
            e[fassung] = neuStand;
            st[fassung] = jetztA;
          } else {
            delete e[fassung];
            delete st[fassung];
          }
          e.staende = st;
          if (e.handy || e.rechner) {
            alle[seite] = e;
          } else {
            delete alle[seite];
          }
          if (Object.keys(alle).length > ANR_SEITEN_MAX) {
            return voll();
          }
          if (Object.keys(alle).length) {
            daten.anordnung = alle;
          } else {
            delete daten.anordnung;
          }
          if (pgTextLaenge(daten) > EINST_ZEILE_MAX) {
            return voll();
          }
          if (!alt) {
            const {error: iErr} = await db.from(EINSTELLUNGEN_TABELLE).insert({
              commons_user: me.id,
              daten: daten,
              staende: {},
              stand: jetztA
            });
            if (iErr && String(iErr.code) === "23505") {
              continue;
            }
            if (iErr) {
              return profilbildTabelleFehlt(iErr) ? fehltA() : nichtA();
            }
          } else {
            const {data: neu, error: uErr} = await db.from(EINSTELLUNGEN_TABELLE).update({
              daten: daten,
              stand: jetztA
            }).eq("commons_user", me.id).eq("stand", alt.stand).select("commons_user");
            if (uErr) {
              return profilbildTabelleFehlt(uErr) ? fehltA() : nichtA();
            }
            if (!neu || neu.length !== 1) {
              continue;
            }
          }
          return ok({
            seite: seite,
            fassung: fassung,
            stand: neuStand,
            staende: st
          });
        }
        return fail("Gerade hat ein anderes Gerät gespeichert. Bitte noch einmal tippen.", 409);
      }

     case "oeffentlich_liste":
     case "oeffentlich_anlegen":
     case "oeffentlich_aendern":
     case "oeffentlich_loeschen":
     case "oeffentlich_wiederherstellen":
     case "oeffentlich_anordnen":
      {
        if (!me.is_admin && !me.verified) {
          return fail("Dein Konto ist noch nicht freigeschaltet.", 403);
        }
        const ohneTabelle = e => !!e && e.code === "42P01";
        const tabelleFehlt2 = () => fail("Öffentliche Links sind auf dem Server noch nicht eingerichtet (Wanderung 038).", 503);
        if (limited("oeffv:" + me.id, 120, 6e5)) {
          return fail("Zu viele Änderungen auf einmal. Kurz warten.", 429);
        }
        const aktivZahl = async (prog, ohneId) => {
          let q = db.from("commons_oeffentlich").select("id", {
            count: "exact",
            head: true
          }).eq("besitzer", me.id).eq("program", prog).is("geloescht_am", null).or("laeuft_ab_am.is.null,laeuft_ab_am.gt." + (new Date).toISOString());
          if (ohneId) {
            q = q.neq("id", ohneId);
          }
          const {count: count, error: error} = await q;
          return error ? null : count || 0;
        };
        if (action === "oeffentlich_liste" || action === "oeffentlich_anlegen") {
          const prog = String(body.program || "");
          if (!OEFF_PROGRAMM.test(prog)) {
            return fail("Unbekanntes Programm.", 404);
          }
          const {data: p} = await db.from("commons_programs").select("id, freigegeben").eq("id", prog).maybeSingle();
          if (!p) {
            return fail("Unbekanntes Programm.", 404);
          }
          if (!await programmOffen(me, p)) {
            return fail("Dieses Programm ist für dich nicht freigeschaltet.", 403);
          }
          if (action === "oeffentlich_liste") {
            const {data: dRoh, error: error} = await oeffAbfrage(sp => db.from("commons_oeffentlich").select(sp).eq("besitzer", me.id).eq("program", prog).order("erstellt_am", {
              ascending: false
            }).limit(20));
            const data = dRoh;
            if (ohneTabelle(error)) {
              return tabelleFehlt2();
            }
            if (error) {
              return fail("Die Links sind gerade nicht lesbar.", 503);
            }
            return ok({
              links: (data || []).map(oeffZeile),
              hoechstens: OEFF_MAX_AKTIV,
              laufzeit: true
            });
          }
          if (limited("oeffanl:" + me.id, 10, 36e5)) {
            return fail("Zu viele neue Links in kurzer Zeit.", 429);
          }
          const ablaufNeu = oeffAblauf(body);
          if (typeof ablaufNeu === "string") {
            return fail(ablaufNeu);
          }
          const n = await aktivZahl(prog, null);
          if (n === null) {
            return tabelleFehlt2();
          }
          if (n >= OEFF_MAX_AKTIV) {
            return fail("Höchstens " + OEFF_MAX_AKTIV + " öffentliche Links je Programm. Lösche zuerst einen.", 409);
          }
          const zeileNeu = {
            besitzer: me.id,
            program: prog,
            schluessel: randomToken(),
            name: text(body.name, 60).trim() || "Öffentlicher Link",
            teile: oeffTeile(body.teile),
            laeuft_ab_am: ablaufNeu.ab
          };
          const {data: neu, error: eNeu} = await oeffAbfrage(sp => db.from("commons_oeffentlich").insert(zeileNeu).select(sp).single());
          if (ohneTabelle(eNeu)) {
            return tabelleFehlt2();
          }
          if (eNeu || !neu) {
            return fail("Der Link ließ sich nicht anlegen.", 409);
          }
          return ok({
            link: oeffZeile(neu)
          });
        }
        const id = String(body.id || "");
        if (!UUID_MUSTER.test(id)) {
          return fail("Unbekannter Link.", 404);
        }
        const {data: lRoh, error: eL} = await oeffAbfrage(sp => db.from("commons_oeffentlich").select(sp + ", program").eq("id", id).eq("besitzer", me.id).maybeSingle());
        const l = lRoh;
        if (ohneTabelle(eL)) {
          return tabelleFehlt2();
        }
        if (eL || !l) {
          return fail("Unbekannter Link.", 404);
        }
        const jetzt = (new Date).toISOString();
        if (action === "oeffentlich_anordnen") {
          if (l.geloescht_am) {
            return fail("Unbekannter Link.", 404);
          }
          if (limited("oeffanr:" + me.id, 60, 6e5)) {
            return fail("Zu viele Änderungen auf einmal. Kurz warten.", 429);
          }
          const anr = oeffAnordnungPruefen(body.anordnung);
          if ("fehler" in anr) {
            return anr.status === 413 ? failMehr(anr.fehler, 413, "Eine Anordnung je Link hat höchstens 24.000 Zeichen.", [ "Weniger Anzeigen ausblenden oder einzelne Fassungen auf Standard lassen.", "Dann noch einmal speichern." ]) : fail(anr.fehler, anr.status);
          }
          const {data: a2, error: eA2} = await oeffAbfrage(sp => db.from("commons_oeffentlich").update({
            anordnung: anr.wert,
            geaendert_am: jetzt
          }).eq("id", id).eq("besitzer", me.id).select(sp).single());
          if (eA2 && spalteFehlt(eA2)) {
            return failMehr("Anordnen ist auf dem Server noch nicht eingerichtet.", 503, "Der Server kennt die Anordnung eines Links erst nach dem nächsten Update von COMMONS (Wanderung 044).", [ "Bis dahin gilt die Reihenfolge nur auf diesem Gerät.", "Nach dem Update noch einmal speichern." ]);
          }
          if (eA2 || !a2) {
            return fail("Die Anordnung ließ sich nicht speichern. Bitte gleich noch einmal.", 503);
          }
          return ok({
            link: oeffZeile(a2)
          });
        }
        if (action === "oeffentlich_loeschen") {
          if (!l.geloescht_am) {
            const {error: error} = await db.from("commons_oeffentlich").update({
              geloescht_am: jetzt,
              geaendert_am: jetzt
            }).eq("id", id).eq("besitzer", me.id);
            if (error) {
              return fail("Der Link ließ sich nicht löschen.", 503);
            }
          }
          return ok({
            geloescht: true
          });
        }
        if (action === "oeffentlich_wiederherstellen") {
          let ablaufW = l.laeuft_ab_am ? String(l.laeuft_ab_am) : null;
          if (body.dauer !== void 0) {
            const a2 = oeffAblauf(body);
            if (typeof a2 === "string") {
              return fail(a2);
            }
            ablaufW = a2.ab;
          }
          if (!l.geloescht_am && !oeffAbgelaufen(l.laeuft_ab_am) && body.dauer === void 0) {
            return ok({
              link: oeffZeile(l)
            });
          }
          if (oeffAbgelaufen(ablaufW)) {
            return fail("Der Link ist abgelaufen. Wähle eine neue Laufzeit.", 409);
          }
          const {data: p} = await db.from("commons_programs").select("id, freigegeben").eq("id", l.program).maybeSingle();
          if (!p || !await programmOffen(me, p)) {
            return fail("Dieses Programm ist für dich nicht freigeschaltet.", 403);
          }
          const n = await aktivZahl(String(l.program), id);
          if (n === null) {
            return tabelleFehlt2();
          }
          if (n >= OEFF_MAX_AKTIV) {
            return fail("Höchstens " + OEFF_MAX_AKTIV + " öffentliche Links je Programm. Lösche zuerst einen.", 409);
          }
          const {data: w, error: error} = await oeffAbfrage(sp => db.from("commons_oeffentlich").update({
            geloescht_am: null,
            laeuft_ab_am: ablaufW,
            geaendert_am: jetzt
          }).eq("id", id).eq("besitzer", me.id).select(sp).single());
          if (error || !w) {
            return fail("Der Link ließ sich nicht wiederherstellen.", 409);
          }
          return ok({
            link: oeffZeile(w)
          });
        }
        const aenderung = {
          geaendert_am: jetzt
        };
        if (body.name !== void 0) {
          aenderung.name = text(body.name, 60).trim() || "Öffentlicher Link";
        }
        if (body.teile !== void 0) {
          aenderung.teile = oeffTeile(body.teile);
        }
        if (body.dauer !== void 0) {
          const a2 = oeffAblauf(body);
          if (typeof a2 === "string") {
            return fail(a2);
          }
          aenderung.laeuft_ab_am = a2.ab;
          if (!l.geloescht_am && oeffAbgelaufen(l.laeuft_ab_am)) {
            const n = await aktivZahl(String(l.program), id);
            if (n === null) {
              return tabelleFehlt2();
            }
            if (n >= OEFF_MAX_AKTIV) {
              return fail("Höchstens " + OEFF_MAX_AKTIV + " öffentliche Links je Programm. Lösche zuerst einen.", 409);
            }
          }
        }
        const {data: a, error: eA} = await oeffAbfrage(sp => db.from("commons_oeffentlich").update(aenderung).eq("id", id).eq("besitzer", me.id).select(sp).single());
        if (eA || !a) {
          return fail("Der Link ließ sich nicht ändern.", 503);
        }
        return ok({
          link: oeffZeile(a)
        });
      }

     case "kalender_teilen_liste":
      {
        const {data: data} = await db.from("commons_kalender_teilen").select("a, b, angefragt_von, stand, angefragt_am").or("a.eq." + me.id + ",b.eq." + me.id).neq("stand", "abgelehnt");
        const andere = (data || []).map(r => r.a === me.id ? String(r.b) : String(r.a));
        const {data: leute} = andere.length ? await db.from("commons_profiles").select("id, name, handle, bild_stand").in("id", andere) : {
          data: []
        };
        const wer = new Map((leute || []).map(x => [ String(x.id), x ]));
        return ok({
          teilen: (data || []).map(r => {
            const id = r.a === me.id ? String(r.b) : String(r.a);
            const w = wer.get(id);
            return {
              mit: id,
              name: w ? w.name : "Unbekannt",
              address: w ? String(w.handle) + "@" + MAIL_DOMAIN : "",
              bild_stand: w ? w.bild_stand : null,
              stand: r.stand,
              ich_habe_gefragt: r.angefragt_von === me.id,
              angefragt_am: r.angefragt_am
            };
          })
        });
      }

     case "kalender_teilen_anfragen":
      {
        if (await gebremst("ktanf:" + me.id, 20, 3600)) {
          return fail("Zu viele Anfragen. Bitte später noch einmal.", 429);
        }
        const zielId = String(body.user_id || "");
        const ziel = await profileById(zielId);
        if (!ziel) {
          return fail("Dieses Konto gibt es nicht.", 404);
        }
        if (ziel.id === me.id) {
          return fail("Mit dir selbst teilst du schon.");
        }
        if (ziel.handle === "commons") {
          return fail("Das ist das Systemkonto.");
        }
        const [a, b] = paarSortiert(me.id, ziel.id);
        const {data: schon} = await db.from("commons_kalender_teilen").select("stand, angefragt_von").eq("a", a).eq("b", b).maybeSingle();
        if (schon && schon.stand === "aktiv") {
          return fail("Ihr teilt euren Kalender schon.");
        }
        if (schon && schon.stand === "angefragt") {
          if (schon.angefragt_von !== me.id) {
            await db.from("commons_kalender_teilen").update({
              stand: "aktiv",
              beantwortet_am: (new Date).toISOString()
            }).eq("a", a).eq("b", b);
            await poke(ziel.id, {
              t: "termine"
            });
            return ok({
              ok: true,
              stand: "aktiv"
            });
          }
          return fail("Du hast schon gefragt. Jetzt liegt es an ihm.");
        }
        const {error: error} = await db.from("commons_kalender_teilen").upsert({
          a: a,
          b: b,
          angefragt_von: me.id,
          stand: "angefragt",
          angefragt_am: (new Date).toISOString(),
          beantwortet_am: null
        }, {
          onConflict: "a,b"
        });
        if (error) {
          return fail("Die Anfrage ließ sich nicht speichern.", 503);
        }
        background(sendPush(ziel.id, {
          t: "info",
          title: "Kalender",
          body: me.name + " möchte seinen Kalender mit dir teilen."
        }));
        await poke(ziel.id, {
          t: "termine"
        });
        return ok({
          ok: true,
          stand: "angefragt"
        });
      }

     case "kalender_teilen_antworten":
      {
        const zielId2 = String(body.user_id || "");
        if (!UUID_MUSTER.test(zielId2)) {
          return fail("Unbekanntes Konto.");
        }
        const [a2, b2] = paarSortiert(me.id, zielId2);
        const {data: zeile} = await db.from("commons_kalender_teilen").select("stand, angefragt_von").eq("a", a2).eq("b", b2).maybeSingle();
        if (!zeile || zeile.stand !== "angefragt") {
          return fail("Da liegt keine Anfrage.", 404);
        }
        if (zeile.angefragt_von === me.id) {
          return fail("Du hast selbst gefragt. Du kannst nicht für ihn antworten.");
        }
        const ja = !!body.ja;
        await db.from("commons_kalender_teilen").update({
          stand: ja ? "aktiv" : "abgelehnt",
          beantwortet_am: (new Date).toISOString()
        }).eq("a", a2).eq("b", b2);
        background(sendPush(zielId2, {
          t: "info",
          title: "Kalender",
          body: ja ? me.name + " teilt den Kalender jetzt mit dir." : me.name + " hat abgelehnt."
        }));
        await poke(zielId2, {
          t: "termine"
        });
        return ok({
          ok: true
        });
      }

     case "kalender_teilen_beenden":
      {
        const zielId3 = String(body.user_id || "");
        if (!UUID_MUSTER.test(zielId3)) {
          return fail("Unbekanntes Konto.");
        }
        const [a3, b3] = paarSortiert(me.id, zielId3);
        await db.from("commons_kalender_teilen").delete().eq("a", a3).eq("b", b3);
        await poke(zielId3, {
          t: "termine"
        });
        return ok({
          ok: true
        });
      }

     case "termine_list":
      {
        if (limited("terml:" + me.id, 120, 6e4)) {
          return fail("Zu viele Abfragen. Kurz warten.", 429);
        }
        const von = String(body.von || "");
        const bis = String(body.bis || "");
        if (!TAG_MUSTER.test(von) || !TAG_MUSTER.test(bis)) {
          return fail("Zeitraum fehlt.");
        }
        if (von > bis) {
          return fail("von liegt nach bis.");
        }
        if (tageZwischen(von, bis) > 400) {
          return fail("Der Zeitraum ist zu lang.");
        }
        const partner = await teilenPartner(me.id);
        const SPALTEN = "id, commons_user, erstellt_von, tag, zeit, titel, notiz, erledigt, erledigt_am, art, sichtbar, wdh, wdh_bis";
        const zeitraum = "and(wdh.eq.nie,tag.gte." + von + "),and(wdh.neq.nie,or(wdh_bis.is.null,wdh_bis.gte." + von + "))";
        const eigene = db.from("commons_termine").select(SPALTEN).eq("commons_user", me.id).lte("tag", bis).or(zeitraum).limit(800);
        const fremde = partner.length ? db.from("commons_termine").select(SPALTEN).in("commons_user", partner).eq("sichtbar", "geteilt").lte("tag", bis).or(zeitraum).limit(800) : Promise.resolve({
          data: [],
          error: null
        });
        const [rEigen, rFremd] = await Promise.all([ eigene, fremde ]);
        if (rEigen.error) {
          return fail("Die Einträge ließen sich nicht laden.", 503);
        }
        const reihen = [].concat(rEigen.data || []).concat(rFremd.data || []);
        const ids = reihen.map(t => String(t.id));
        const {data: ausn} = ids.length ? await db.from("commons_termin_ausnahme").select("termin, tag, erledigt, abgesagt").in("termin", ids) : {
          data: []
        };
        const ausnMap = new Map;
        for (const x of ausn || []) {
          ausnMap.set(String(x.termin) + "|" + String(x.tag), x);
        }
        const fremdeWer = Array.from(new Set(reihen.filter(t => t.commons_user !== me.id || t.erstellt_von && t.erstellt_von !== me.id).map(t => String(t.erstellt_von || t.commons_user)).filter(x => x && x !== me.id)));
        const {data: namen} = fremdeWer.length ? await db.from("commons_profiles").select("id, name").in("id", fremdeWer) : {
          data: []
        };
        const nameVon = new Map((namen || []).map(x => [ x.id, x.name ]));
        const raus = [];
        for (const t of reihen) {
          const tage = reiheTage(String(t.tag), String(t.wdh || "nie"), t.wdh_bis ? String(t.wdh_bis) : null, von, bis);
          for (const tg of tage) {
            const x = ausnMap.get(String(t.id) + "|" + tg);
            if (x && x.abgesagt) {
              continue;
            }
            const wiederkehrend = String(t.wdh || "nie") !== "nie";
            raus.push({
              id: t.id,
              schluessel: wiederkehrend ? String(t.id) + "@" + tg : String(t.id),
              tag: tg,
              zeit: t.zeit,
              titel: t.titel,
              notiz: t.notiz,
              art: t.art,
              erledigt: wiederkehrend ? !!(x && x.erledigt) : !!t.erledigt,
              erledigt_am: wiederkehrend ? null : t.erledigt_am,
              wdh: t.wdh,
              wdh_bis: t.wdh_bis,
              sichtbar: t.sichtbar,
              mein: t.commons_user === me.id,
              von_wem: t.commons_user === me.id && (!t.erstellt_von || t.erstellt_von === me.id) ? null : nameVon.get(String(t.erstellt_von || t.commons_user)) || "Jemand"
            });
            if (raus.length >= 2e3) {
              break;
            }
          }
          if (raus.length >= 2e3) {
            break;
          }
        }
        raus.sort((x, y) => {
          if (x.tag !== y.tag) {
            return String(x.tag) < String(y.tag) ? -1 : 1;
          }
          const xz = x.zeit ? String(x.zeit) : "";
          const yz = y.zeit ? String(y.zeit) : "";
          if (!xz && yz) {
            return -1;
          }
          if (xz && !yz) {
            return 1;
          }
          return xz < yz ? -1 : xz > yz ? 1 : 0;
        });
        return ok({
          termine: raus
        });
      }

     case "termin_save":
      {
        if (limited("term:" + me.id, 60, 6e4)) {
          return fail("Zu viele Änderungen auf einmal.", 429);
        }
        const tag = String(body.tag || "");
        if (!TAG_MUSTER.test(tag)) {
          return fail("Bitte einen Tag als JJJJ-MM-TT angeben.");
        }
        const titel = String(body.titel || "").trim().slice(0, 200);
        if (!titel) {
          return fail("Ohne Text gibt es nichts zu merken.");
        }
        const notiz = String(body.notiz || "").trim().slice(0, 2e3) || null;
        const art = ARTEN_TERMIN.has(String(body.art || "")) ? String(body.art) : "todo";
        let zeit = null;
        const zRoh = String(body.zeit || "").trim();
        if (zRoh) {
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(zRoh)) {
            return fail("Uhrzeit bitte als HH:MM.");
          }
          zeit = zRoh;
        }
        const WDH_ERLAUBT = new Set([ "nie", "taeglich", "woechentlich", "zweiwoechentlich", "monatlich", "jaehrlich" ]);
        const wdh = WDH_ERLAUBT.has(String(body.wdh || "")) ? String(body.wdh) : "nie";
        let wdhBis = null;
        if (wdh !== "nie" && body.wdh_bis) {
          const wb = String(body.wdh_bis);
          if (!TAG_MUSTER.test(wb)) {
            return fail("Das Ende der Wiederholung bitte als JJJJ-MM-TT.");
          }
          if (wb < tag) {
            return fail("Die Wiederholung kann nicht enden, bevor sie anfängt.");
          }
          wdhBis = wb;
        }
        const sichtbar = String(body.sichtbar || "") === "geteilt" ? "geteilt" : "privat";
        let besitzer = me.id;
        const fuer = String(body.fuer || "");
        if (fuer && fuer !== me.id) {
          if (!UUID_MUSTER.test(fuer)) {
            return fail("Unbekanntes Konto.");
          }
          if (!await teilenAktiv(me.id, fuer)) {
            return fail("Ihr teilt euren Kalender nicht. Erst teilen, dann eintragen.", 403);
          }
          besitzer = fuer;
        }
        const RAUS = "id, tag, zeit, titel, notiz, erledigt, erledigt_am, art, sichtbar, wdh, wdh_bis, commons_user, erstellt_von";
        const id = body.id ? String(body.id) : "";
        if (id) {
          const {data: alt} = await db.from("commons_termine").select("id, commons_user, erstellt_von, wdh").eq("id", id).maybeSingle();
          if (!alt || alt.commons_user !== me.id && !(alt.erstellt_von === me.id && await teilenAktiv(me.id, String(alt.commons_user)))) {
            return fail("Eintrag nicht gefunden.", 404);
          }
          if (String(alt.wdh || "nie") !== wdh) {
            await db.from("commons_termin_ausnahme").delete().eq("termin", id);
          }
          const {data: row2, error: error2} = await db.from("commons_termine").update({
            tag: tag,
            zeit: zeit,
            titel: titel,
            notiz: notiz,
            art: art,
            sichtbar: sichtbar,
            wdh: wdh,
            wdh_bis: wdhBis
          }).eq("id", id).select(RAUS).maybeSingle();
          if (error2 || !row2) {
            return fail("Ändern fehlgeschlagen.", 503);
          }
          if (row2.commons_user !== me.id) {
            await poke(String(row2.commons_user), {
              t: "termine"
            });
          }
          return ok({
            termin: row2
          });
        }
        const {data: row, error: error} = await db.from("commons_termine").insert({
          commons_user: besitzer,
          erstellt_von: me.id,
          tag: tag,
          zeit: zeit,
          titel: titel,
          notiz: notiz,
          art: art,
          sichtbar: sichtbar,
          wdh: wdh,
          wdh_bis: wdhBis
        }).select(RAUS).maybeSingle();
        if (error || !row) {
          return fail("Anlegen fehlgeschlagen.", 503);
        }
        if (besitzer !== me.id) {
          background(sendPush(besitzer, {
            t: "info",
            title: "Neuer Termin",
            body: me.name + ": " + titel + " am " + tag + (zeit ? " um " + zeit : "")
          }));
          await poke(besitzer, {
            t: "termine"
          });
        }
        return ok({
          termin: row
        });
      }

     case "termin_erledigt":
      {
        if (limited("term:" + me.id, 60, 6e4)) {
          return fail("Zu viele Änderungen auf einmal.", 429);
        }
        const id = String(body.id || "");
        const fertig = !!body.erledigt;
        const tagRoh = String(body.tag || "");
        if (tagRoh) {
          if (!TAG_MUSTER.test(tagRoh)) {
            return fail("Tag bitte als JJJJ-MM-TT.");
          }
          const {data: reihe} = await db.from("commons_termine").select("id, commons_user, erstellt_von, wdh").eq("id", id).maybeSingle();
          if (!reihe || reihe.commons_user !== me.id && !(reihe.erstellt_von === me.id && await teilenAktiv(me.id, String(reihe.commons_user)))) {
            return fail("Eintrag nicht gefunden.", 404);
          }
          if (String(reihe.wdh || "nie") !== "nie") {
            const {error: aErr} = await db.from("commons_termin_ausnahme").upsert({
              termin: id,
              tag: tagRoh,
              erledigt: fertig,
              gesetzt_am: (new Date).toISOString()
            }, {
              onConflict: "termin,tag"
            });
            if (aErr) {
              return fail("Das ließ sich nicht speichern.", 503);
            }
            return ok({
              ok: true,
              tag: tagRoh,
              erledigt: fertig
            });
          }
        }
        const {data: alt} = await db.from("commons_termine").select("id, commons_user").eq("id", id).maybeSingle();
        if (!alt || alt.commons_user !== me.id) {
          return fail("Eintrag nicht gefunden.", 404);
        }
        const {data: row, error: error} = await db.from("commons_termine").update({
          erledigt: fertig,
          erledigt_am: fertig ? (new Date).toISOString() : null
        }).eq("id", id).eq("commons_user", me.id).select("id, tag, zeit, titel, notiz, erledigt, erledigt_am, art").maybeSingle();
        if (error || !row) {
          return fail("Ändern fehlgeschlagen.", 503);
        }
        return ok({
          termin: row
        });
      }

     case "termin_delete":
      {
        const id = String(body.id || "");
        const absageTag = String(body.tag || "");
        if (absageTag) {
          if (!TAG_MUSTER.test(absageTag)) {
            return fail("Tag bitte als JJJJ-MM-TT.");
          }
          const {data: r2} = await db.from("commons_termine").select("id, commons_user, erstellt_von, wdh").eq("id", id).maybeSingle();
          if (!r2 || r2.commons_user !== me.id && !(r2.erstellt_von === me.id && await teilenAktiv(me.id, String(r2.commons_user)))) {
            return fail("Eintrag nicht gefunden.", 404);
          }
          if (String(r2.wdh || "nie") !== "nie") {
            await db.from("commons_termin_ausnahme").upsert({
              termin: id,
              tag: absageTag,
              abgesagt: true,
              gesetzt_am: (new Date).toISOString()
            }, {
              onConflict: "termin,tag"
            });
            return ok({
              ok: true,
              abgesagt: absageTag
            });
          }
        }
        const {data: alt} = await db.from("commons_termine").select("id, commons_user, erstellt_von").eq("id", id).maybeSingle();
        if (!alt || alt.commons_user !== me.id && !(alt.erstellt_von === me.id && await teilenAktiv(me.id, String(alt.commons_user)))) {
          return fail("Eintrag nicht gefunden.", 404);
        }
        const {error: error} = await db.from("commons_termine").delete().eq("id", id);
        if (alt.commons_user !== me.id) {
          await poke(String(alt.commons_user), {
            t: "termine"
          });
        }
        if (error) {
          return fail("Löschen fehlgeschlagen.", 503);
        }
        return ok({
          ok: true
        });
      }

     case "wallet_tresor_holen":
      {
        if (limited("wtres:" + me.id, 20, 6e4) || await gebremst("wtres:" + me.id, 60, 3600)) {
          return fail("Zu viele Versuche. Bitte kurz warten.", 429);
        }
        const {data: data} = await db.from("commons_wallet_tresor").select("tresor, kdf, kdf_parameter, geholt, erstellt_am").eq("commons_user", me.id).maybeSingle();
        if (!data) {
          return ok({
            da: false
          });
        }
        background(db.from("commons_wallet_tresor").update({
          geholt: (data.geholt || 0) + 1,
          zuletzt_geholt: (new Date).toISOString()
        }).eq("commons_user", me.id).then(() => {}));
        return ok({
          da: true,
          tresor: data.tresor,
          kdf: data.kdf,
          parameter: data.kdf_parameter,
          geholt: data.geholt,
          erstellt_am: data.erstellt_am
        });
      }

     case "wallet_tresor_sichern":
      {
        if (limited("wtset:" + me.id, 5, 6e4)) {
          return fail("Zu viele Versuche.", 429);
        }
        const tresor = String(body.tresor || "");
        const kdf = String(body.kdf || "");
        const parameter = body.parameter;
        if (tresor.length < 40 || tresor.length > 8192) {
          return fail("Der Tresor hat keine brauchbare Größe.");
        }
        if (!/^[A-Za-z0-9+/=]+$/.test(tresor)) {
          return fail("Der Tresor ist nicht in Base64.");
        }
        if (kdf !== "scrypt" && kdf !== "pbkdf2") {
          return fail("Unbekanntes Verfahren.");
        }
        if (!parameter || typeof parameter !== "object" || Array.isArray(parameter)) {
          return fail("Es fehlen die Angaben zum Verfahren.");
        }
        if (JSON.stringify(parameter).length > 500) {
          return fail("Die Angaben zum Verfahren sind zu lang.");
        }
        const {data: alt} = await db.from("commons_wallet_tresor").select("commons_user").eq("commons_user", me.id).maybeSingle();
        const willErsetzen = body.ersetzen === true;
        if (alt && !willErsetzen) {
          return fail("Es liegt schon eine Wallet bereit. Zum Ersetzen zuerst die alte entfernen.", 409);
        }
        if (alt) {
          const {error: updErr} = await db.from("commons_wallet_tresor").update({
            tresor: tresor,
            kdf: kdf,
            kdf_parameter: parameter
          }).eq("commons_user", me.id);
          if (updErr) {
            return fail("Der Tresor konnte nicht ersetzt werden.", 503);
          }
          return ok({
            ok: true,
            ersetzt: true
          });
        }
        const {error: error} = await db.from("commons_wallet_tresor").insert({
          commons_user: me.id,
          tresor: tresor,
          kdf: kdf,
          kdf_parameter: parameter
        });
        if (error) {
          return fail("Der Tresor konnte nicht abgelegt werden.", 503);
        }
        return ok({
          ok: true
        });
      }

     case "wallet_tresor_loeschen":
      {
        if (limited("wtdel:" + me.id, 5, 6e4)) {
          return fail("Zu viele Versuche.", 429);
        }
        const {error: error} = await db.from("commons_wallet_tresor").delete().eq("commons_user", me.id);
        if (error) {
          return fail("Entfernen fehlgeschlagen.", 503);
        }
        return ok({
          ok: true
        });
      }

     case "admin_verify":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const target = await profileById(String(body.user_id || ""));
        if (!target) {
          return fail("Konto nicht gefunden.", 404);
        }
        if (target.is_admin) {
          return fail("Der Admin ist immer freigeschaltet.");
        }
        const v = !!body.verified;
        await db.from("commons_profiles").update({
          verified: v
        }).eq("id", target.id);
        background(sendPush(target.id, {
          t: "info",
          title: "COMMONS",
          body: v ? "Dein Konto wurde vom Admin freigeschaltet." : "Deine Freischaltung wurde entzogen."
        }));
        await poke(target.id, {
          t: "verified"
        });
        return ok({
          ok: true
        });
      }

     case "admin_zugang_setzen":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const ziel = await profileById(String(body.user_id || ""));
        if (!ziel) {
          return fail("Konto nicht gefunden.", 404);
        }
        if (ziel.is_admin) {
          return fail("Der Admin hat immer alle Programme.");
        }
        const progId = String(body.program || "");
        const {data: pz} = await db.from("commons_programs").select("id, name").eq("id", progId).maybeSingle();
        if (!pz) {
          return fail("Unbekanntes Programm.", 404);
        }
        const an = !!body.an;
        if (an) {
          const {error: insErr} = await db.from("commons_zugang").insert({
            commons_user: ziel.id,
            program: pz.id,
            freigegeben_von: me.id
          });
          if (insErr && String(insErr.code) !== "23505") {
            return fail("Die Freischaltung konnte nicht gespeichert werden.", 503);
          }
          if (!insErr) {
            const {data: sysZ} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
            if (sysZ) {
              await db.from("commons_mails").insert({
                from_user: sysZ.id,
                to_user: ziel.id,
                to_addr: ziel.handle + "@" + MAIL_DOMAIN,
                subject: pz.name + " ist für dich freigeschaltet",
                body: "Salam " + ziel.name + ",\n\nder Admin hat dir " + pz.name + ' freigeschaltet.\n\nAuf deiner COMMONS-Startseite steht das Programm ab jetzt. Zum Anmelden tippst du dort auf "Code", oder du gibst auf der Anmeldeseite von ' + pz.name + " deine Adresse " + ziel.handle + "@" + MAIL_DOMAIN + " ein und holst dir den Code hierher.\n\nDein COMMONS"
              });
            }
            background(sendPush(ziel.id, {
              t: "info",
              title: "COMMONS",
              body: pz.name + " ist für dich freigeschaltet."
            }));
          }
        } else {
          const {error: delErr} = await db.from("commons_zugang").delete().eq("commons_user", ziel.id).eq("program", pz.id);
          if (delErr) {
            return fail("Die Freischaltung konnte nicht entfernt werden.", 503);
          }
          await db.from("commons_links").update({
            used_at: (new Date).toISOString()
          }).eq("user_id", ziel.id).eq("program", pz.id).is("used_at", null);
        }
        await poke(ziel.id, {
          t: "programme"
        });
        return ok({
          ok: true
        });
      }

     case "admin_konto_setzen":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const ziel = await profileById(String(body.user_id || ""));
        if (!ziel) {
          return fail("Konto nicht gefunden.", 404);
        }
        if (ziel.is_admin) {
          return fail("Der Admin hat immer alles. Daran wird hier nichts gestellt.");
        }
        const aenderung = {};
        const gesagt = [];
        if (typeof body.wallet_frei === "boolean") {
          aenderung.wallet_frei = body.wallet_frei;
          aenderung.wallet_frei_am = body.wallet_frei ? (new Date).toISOString() : null;
          gesagt.push(body.wallet_frei ? "Deine Wallet ist freigeschaltet." : "Deine Wallet wurde gesperrt.");
        }
        if (typeof body.entwickler === "boolean") {
          aenderung.entwickler = body.entwickler;
          aenderung.entwickler_am = body.entwickler ? (new Date).toISOString() : null;
          if (body.entwickler && typeof body.key_limit !== "number" && !(ziel.key_limit || 0)) {
            aenderung.key_limit = 1;
          }
          gesagt.push(body.entwickler ? "Der Entwicklerbereich ist für dich freigeschaltet. Du findest ihn im Profil." : "Der Entwicklerbereich wurde für dich geschlossen.");
        }
        if (typeof body.key_limit === "number") {
          const n = Math.floor(body.key_limit);
          if (!isFinite(n) || n < 0 || n > 100) {
            return fail("Die Zahl der Schlüssel geht von 0 bis 100.");
          }
          aenderung.key_limit = n;
          gesagt.push("Du darfst jetzt " + n + " Schlüssel anlegen.");
        }
        if (!Object.keys(aenderung).length) {
          return fail("Es wurde nichts zum Ändern mitgeschickt.");
        }
        const {error: upErr} = await db.from("commons_profiles").update(aenderung).eq("id", ziel.id);
        if (upErr) {
          return fail("Die Änderung konnte nicht gespeichert werden.", 503);
        }
        background(sendPush(ziel.id, {
          t: "info",
          title: "COMMONS",
          body: gesagt.join(" ")
        }));
        await poke(ziel.id, {
          t: "verified"
        });
        return ok({
          ok: true
        });
      }

     case "admin_programm_schluessel":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const pid = String(body.program || "");
        const {data: prog} = await db.from("commons_programs").select("id, name, url, daten_url, aus_client, eingebaut").eq("id", pid).maybeSingle();
        if (!prog) {
          return fail("Unbekanntes Programm.", 404);
        }
        if (prog.aus_client) {
          return fail("Dieses Programm hat schon einen Schlüssel (" + prog.aus_client + "). Ein Programm hat genau einen. Lösch erst den alten, dann gibt es einen neuen.");
        }
        const mitAdr = mitFesterAdresse(prog);
        const rueck = String(mitAdr.url || "").trim();
        if (!/^https:\/\//i.test(rueck) && !/^http:\/\/localhost(:\d{2,5})?\//i.test(rueck)) {
          return fail("Dieses Programm hat noch keine Adresse. Trag sie oben ein, dann gibt es einen Schlüssel dafür.");
        }
        const cid = "c_" + Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b => b.toString(16).padStart(2, "0")).join("");
        const geheim = randomToken() + randomToken();
        const {error: cErr} = await db.from("commons_clients").insert({
          id: cid,
          name: prog.name,
          besitzer: me.id,
          geheim_hash: await sha256("cs:" + cid + ":" + geheim),
          redirect: rueck,
          art: "programm",
          daten_url: prog.daten_url || null,
          programm_kennung: prog.id,
          freigegeben: true
        });
        if (cErr) {
          if (String(cErr.code) === "23505") {
            return fail("Für dieses Programm gibt es schon einen Schlüssel.");
          }
          console.error("schluessel-anlegen", cErr.code, String(cErr.message || "").slice(0, 200));
          return fail("Der Schlüssel konnte nicht angelegt werden. Bitte gleich noch einmal.", 503);
        }
        const {error: pErr} = await db.from("commons_programs").update({
          aus_client: cid,
          besitzer: me.id
        }).eq("id", prog.id);
        if (pErr) {
          await db.from("commons_clients").delete().eq("id", cid);
          return fail("Der Schlüssel konnte nicht am Programm befestigt werden.", 503);
        }
        return ok({
          client_id: cid,
          client_secret: geheim,
          daten_schluessel: await datenSchluesselHex(prog.id),
          hinweis: "Das Geheimnis siehst du nur jetzt. Es gehört auf den Server des Programms, niemals in den Browser und niemals in ein öffentliches Repository."
        });
      }

     case "admin_program_set":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const id = String(body.id || "");
        const {data: vorher} = await db.from("commons_programs").select("id, eingebaut").eq("id", id).maybeSingle();
        if (!vorher) {
          return fail("Unbekanntes Programm.", 404);
        }
        if (vorher.eingebaut) {
          return fail("Das ist ein fest eingebautes Programm. Seine Adresse wird hier nicht geändert.", 403);
        }
        const url = String(body.url || "").trim().slice(0, 300);
        if (url && !/^https:\/\//i.test(url)) {
          return fail("Die Programm-Adresse muss mit https:// beginnen.");
        }
        const {data: data} = await db.from("commons_programs").update({
          url: url
        }).eq("id", id).select("id").maybeSingle();
        if (!data) {
          return fail("Unbekanntes Programm.", 404);
        }
        return ok({
          ok: true
        });
      }

     case "admin_konto_vorschau":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const ziel = await profileById(String(body.user_id || ""));
        if (!ziel) {
          return fail("Konto nicht gefunden.", 404);
        }
        const zaehl = async (tabelle, spalte) => {
          const {count: count} = await db.from(tabelle).select("*", {
            count: "exact",
            head: true
          }).eq(spalte, ziel.id);
          return count || 0;
        };
        const [postAn, postVon, chatVon, chatAn, anrufeVon, anrufeAn, geraete, termine, sticker, tresor, zugaenge, schluessel] = await Promise.all([ zaehl("commons_mails", "to_user"), zaehl("commons_mails", "from_user"), zaehl("commons_chat_messages", "from_user"), zaehl("commons_chat_messages", "to_user"), zaehl("commons_calls", "from_user"), zaehl("commons_calls", "to_user"), zaehl("commons_device_tokens", "user_id"), zaehl("commons_termine", "commons_user"), zaehl("commons_sticker", "besitzer"), zaehl("commons_wallet_tresor", "commons_user"), zaehl("commons_zugang", "commons_user"), zaehl("commons_clients", "besitzer") ]);
        const {data: eigeneProgs} = await db.from("commons_programs").select("id, name, freigegeben").eq("besitzer", ziel.id);
        const progIds = (eigeneProgs || []).map(g => g.id);
        const {count: fremdeNutzer} = progIds.length ? await db.from("commons_zugang").select("*", {
          count: "exact",
          head: true
        }).in("program", progIds) : {
          count: 0
        };
        return ok({
          konto: {
            id: ziel.id,
            name: ziel.name,
            handle: ziel.handle,
            address: ziel.handle + "@" + MAIL_DOMAIN,
            is_admin: !!ziel.is_admin
          },
          weg: {
            post: postAn + postVon,
            nachrichten: chatVon + chatAn,
            anrufe: anrufeVon + anrufeAn,
            geraete: geraete,
            termine: termine,
            sticker: sticker,
            wallet: tresor,
            freischaltungen: zugaenge,
            schluessel: schluessel
          },
          bleibt: {
            programme: (eigeneProgs || []).map(g => ({
              id: g.id,
              name: g.name,
              laeuft: !!g.freigegeben
            })),
            fremde_nutzer: fremdeNutzer || 0
          }
        });
      }

     case "admin_code_neu":
     case "admin_zweifaktor_zuruecksetzen":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        if (body.bestaetigt !== true) {
          return fail("Bitte bestätige zuerst, dass du die Person persönlich oder am Telefon erkannt hast.", 400);
        }
        if (await gebremst("arett:" + me.id, 20, 3600, true)) {
          return fail("Zu viele Versuche. Bitte später noch einmal.", 429);
        }
        const ziel = await profileById(String(body.user_id || ""));
        if (!ziel) {
          return fail("Konto nicht gefunden.", 404);
        }
        if (ziel.id === me.id) {
          return fail("Für dein eigenes Konto geht das im Profil. Kommst du selbst nicht mehr hinein, steht der Notweg in backend/DEPLOY.md.");
        }
        if (ziel.is_admin) {
          return fail("Ein anderes Admin-Konto wird hier nicht angefasst.", 403);
        }
        if (ziel.handle === "commons") {
          return fail("Das Systemkonto hat keinen Zugang.", 403);
        }
        const art = action === "admin_code_neu" ? "code_neu" : "zweifaktor_zurueck";
        const jetzt = Date.now();
        const jetztIso = new Date(jetzt).toISOString();
        const wirksamAb = new Date(jetzt + HILFE_WARTE_MS).toISOString();
        const code = art === "code_neu" ? randomCode(3) : "";
        const neu = {
          id: crypto.randomUUID(),
          ziel: ziel.id,
          admin: me.id,
          art: art,
          code_hash: art === "code_neu" ? await codeHashFuerSpeicher(code) : null,
          erstellt_am: jetztIso,
          wirksam_ab: wirksamAb,
          status: "wartet",
          entschieden_am: null
        };
        const ersetzen = () => db.from("commons_admin_hilfe").update({
          status: "abgebrochen",
          entschieden_am: jetztIso,
          code_hash: null
        }).eq("ziel", ziel.id).eq("art", art).eq("status", "wartet").select("id");
        let ersetzt = 0;
        let fehlerHilfe = null;
        for (let versuch = 0; versuch < 2; versuch++) {
          const e1 = await ersetzen();
          if (e1.error) {
            fehlerHilfe = e1.error;
            break;
          }
          ersetzt += (e1.data || []).length;
          fehlerHilfe = (await db.from("commons_admin_hilfe").insert(neu)).error;
          if (!fehlerHilfe || String(fehlerHilfe.code) !== "23505") {
            break;
          }
        }
        if (fehlerHilfe) {
          return fail(tabelleFehlt(fehlerHilfe) ? ohneHilfeText() : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        protokollZiel = ziel.handle;
        if (ersetzt) {
          protokoll(req, ziel.id, "admin_hilfe", "abgebrochen", {
            art: art,
            admin: me.handle
          });
        }
        protokoll(req, ziel.id, "admin_hilfe", "beantragt", {
          art: art,
          admin: me.handle
        });
        const am = berlinZeit(jetzt);
        const ab = berlinZeit(jetzt + HILFE_WARTE_MS);
        background(systemPost(ziel.id, ziel.handle, art === "code_neu" ? "Der Admin will deinen Zugangscode neu ausstellen" : "Der Admin will deine Zwei-Faktor-Anmeldung zurücksetzen", "Salam " + ziel.name + ",\n\nder Admin hat am " + am + " beantragt, " + HILFE_WAS[art] + ". Wirksam ab " + ab + "." + (art === "code_neu" ? " Dann gilt nur noch der neue Code, den du vom Admin persönlich bekommst, und alle Geräte werden abgemeldet." : " Dann sind alle Wege deiner Zwei-Faktor-Anmeldung weg, und alle Geräte werden abgemeldet; danach meldest du dich mit deinem Zugangscode an und richtest sie neu ein.") + '\n\nWarst du das nicht? Dann im Profil "Nein, das war ich nicht" tippen. Bis dahin ändert sich nichts.\n\nDein COMMONS', (art === "code_neu" ? "Der Admin will deinen Zugangscode neu ausstellen." : "Der Admin will deine Zwei-Faktor-Anmeldung zurücksetzen.") + " Warst du das nicht? Im Profil widersprechen."));
        background(poke(ziel.id, {
          t: "admin_hilfe"
        }));
        adminWarnen("hilfe_beantragt:" + String(neu.id), "Admin-Hilfe beantragt: " + ziel.handle, me.handle + " hat am " + am + " für " + ziel.handle + " beantragt: " + HILFE_KURZ[art] + ". Wirksam ab " + ab + (ersetzt ? " (eine frühere Anfrage derselben Art ist damit abgebrochen)" : "") + '.\n\nHat die Person nicht selbst darum gebeten, oder war das kein Admin? Dann im Admin-Bereich unter "Zugang wiederherstellen" abbrechen.', "Admin-Hilfe beantragt für " + ziel.handle + ".");
        return ok(art === "code_neu" ? {
          ok: true,
          code: code,
          handle: ziel.handle,
          wirksam_ab: wirksamAb,
          id: neu.id
        } : {
          ok: true,
          handle: ziel.handle,
          wirksam_ab: wirksamAb,
          id: neu.id
        });
      }

     case "admin_hilfe_offen":
      {
        if (limited("hoffen:" + me.id, 120, 6e5)) {
          return fail("Zu viele Versuche. Bitte kurz warten.", 429);
        }
        const {data: data, error: error} = await db.from("commons_admin_hilfe").select("id, art, erstellt_am, wirksam_ab").eq("ziel", me.id).eq("status", "wartet").gt("wirksam_ab", (new Date).toISOString()).order("erstellt_am", {
          ascending: true
        }).limit(5);
        if (error) {
          if (tabelleFehlt(error)) {
            return ok({
              anfragen: []
            });
          }
          return fail("Die Anfragen ließen sich gerade nicht laden.", 503);
        }
        return ok({
          anfragen: (data || []).map(a => ({
            id: a.id,
            art: a.art,
            erstellt_am: a.erstellt_am,
            wirksam_ab: a.wirksam_ab
          }))
        });
      }

     case "admin_hilfe_ablehnen":
      {
        const hid = String(body.id || "").toLowerCase();
        if (!UUID_MUSTER.test(hid)) {
          return fail("Diese Anfrage gibt es nicht.", 400);
        }
        if (!sitzung.zfAktiv) {
          const hs = "hnein:" + String(sitzung.hash || "").slice(0, 32);
          if (await gebremst(hs, 5, 3600, true) || await gebremst("hneinkonto:" + me.id, 25, 3600, true)) {
            const netzB = ipKurz(ipOf(req));
            background((async () => {
              try {
                const w = await db.from("commons_admin_hilfe").select("id").eq("ziel", me.id).eq("status", "wartet").limit(1);
                if (w.error || !(w.data || []).length) {
                  return;
                }
                adminWarnen("hilfe_nein_bremse:" + me.id, "Widerspruch gebremst: " + me.handle, "beim Konto " + me.handle + " wurde in dieser Stunde mehrmals mit einem falschen Zugangscode versucht, der Admin-Hilfe zu widersprechen. Die Bremse ist gezogen.\n\nNetz (grob): " + netzB + "\nZeit: " + berlinZeit(Date.now()) + "\n\nVielleicht hat jemand eine fremde Sitzung dieses Kontos. Frag die Person persönlich.", "Widerspruch gebremst bei " + me.handle + ".");
              } catch (_e) {}
            })());
            return fail("Zu viele Versuche. Bitte in einer Stunde noch einmal oder den Admin direkt ansprechen, er kann die Anfrage abbrechen.", 429);
          }
          const passt = await zugangscodePasst(me.id, body.zugangscode);
          if (passt === null) {
            return fail("Das ging gerade nicht. Bitte noch einmal.", 503);
          }
          if (!passt) {
            await sleep(400);
            return fail("Der Zugangscode stimmt nicht.", 403);
          }
          bremseErstatten(hs, 3600);
          bremseErstatten("hneinkonto:" + me.id, 3600);
        }
        const jetztIso = (new Date).toISOString();
        const {data: data, error: error} = await db.from("commons_admin_hilfe").update({
          status: "abgelehnt",
          entschieden_am: jetztIso,
          code_hash: null
        }).eq("id", hid).eq("ziel", me.id).eq("status", "wartet").gt("wirksam_ab", jetztIso).select("id, art, admin, erstellt_am");
        if (error) {
          return fail(tabelleFehlt(error) ? ohneHilfeText() : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const a = (data || [])[0];
        if (!a) {
          return fail("Diese Anfrage ist schon erledigt oder schon wirksam.", 410);
        }
        const art = a.art === "code_neu" ? "code_neu" : "zweifaktor_zurueck";
        protokoll(req, me.id, "admin_hilfe", "abgelehnt", {
          art: art
        });
        const vonWem = await handleVon(a.admin ? String(a.admin) : null);
        adminWarnen("hilfe_abgelehnt:" + hid, me.handle + " hat widersprochen", me.handle + " hat eben der Admin-Hilfe widersprochen (" + HILFE_KURZ[art] + ", beantragt von " + vonWem + " am " + berlinZeit(String(a.erstellt_am)) + "). Die Anfrage ist abgelehnt, es ändert sich nichts.\n\nHat die Person wirklich um Hilfe gebeten? Dann frag sie persönlich, bevor du es noch einmal beantragst. Hat sie nicht, wollte dich vielleicht jemand täuschen.", me.handle + " hat der Admin-Hilfe widersprochen.");
        background(poke(me.id, {
          t: "admin_hilfe"
        }));
        return ok({
          ok: true,
          abgelehnt: true
        });
      }

     case "admin_hilfe_liste":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const {data: faellig, error: ef} = await db.from("commons_admin_hilfe").select(HILFE_SPALTEN).eq("status", "wartet").lte("wirksam_ab", (new Date).toISOString()).order("wirksam_ab", {
          ascending: true
        }).limit(20);
        if (ef) {
          if (tabelleFehlt(ef)) {
            return ok({
              wartet: [],
              erledigt: [],
              bereit: false
            });
          }
          return fail("Die Liste ließ sich gerade nicht laden.", 503);
        }
        for (const a of faellig || []) {
          await hilfeAusfuehren(req, a);
        }
        const LISTE = "id, ziel, admin, art, erstellt_am, wirksam_ab, status, entschieden_am";
        const [w, e] = await Promise.all([ db.from("commons_admin_hilfe").select(LISTE).eq("status", "wartet").order("wirksam_ab", {
          ascending: true
        }).limit(50), db.from("commons_admin_hilfe").select(LISTE).neq("status", "wartet").order("entschieden_am", {
          ascending: false
        }).limit(20) ]);
        if (w.error || e.error) {
          return fail("Die Liste ließ sich gerade nicht laden.", 503);
        }
        const zeilen = [ ...w.data || [], ...e.data || [] ];
        const ids = [];
        for (const z of zeilen) {
          for (const k of [ String(z.ziel || ""), String(z.admin || "") ]) {
            if (UUID_MUSTER.test(k) && ids.indexOf(k) < 0) {
              ids.push(k);
            }
          }
        }
        const {data: leute} = ids.length ? await db.from("commons_profiles").select("id, handle").in("id", ids) : {
          data: []
        };
        const wer = new Map((leute || []).map(p => [ String(p.id), String(p.handle) ]));
        const aus = z => ({
          id: z.id,
          ziel: wer.get(String(z.ziel)) || null,
          ziel_id: z.ziel,
          art: z.art,
          admin: z.admin ? wer.get(String(z.admin)) || null : null,
          erstellt_am: z.erstellt_am,
          wirksam_ab: z.wirksam_ab,
          status: z.status,
          entschieden_am: z.entschieden_am || null
        });
        return ok({
          wartet: (w.data || []).map(aus),
          erledigt: (e.data || []).map(aus),
          bereit: true
        });
      }

     case "admin_hilfe_abbrechen":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const hid = String(body.id || "").toLowerCase();
        if (!UUID_MUSTER.test(hid)) {
          return fail("Diese Anfrage gibt es nicht.", 400);
        }
        const {data: data, error: error} = await db.from("commons_admin_hilfe").update({
          status: "abgebrochen",
          entschieden_am: (new Date).toISOString(),
          code_hash: null
        }).eq("id", hid).eq("status", "wartet").select("id, ziel, art, erstellt_am");
        if (error) {
          return fail(tabelleFehlt(error) ? ohneHilfeText() : "Das ging gerade nicht. Bitte noch einmal.", 503);
        }
        const a = (data || [])[0];
        if (!a) {
          return fail("Diese Anfrage ist schon erledigt.", 410);
        }
        const art = a.art === "code_neu" ? "code_neu" : "zweifaktor_zurueck";
        const ziel = await profileById(String(a.ziel));
        const am = berlinZeit(String(a.erstellt_am));
        protokoll(req, String(a.ziel), "admin_hilfe", "abgebrochen", {
          art: art,
          admin: me.handle
        });
        if (ziel) {
          protokollZiel = ziel.handle;
          background(systemPost(ziel.id, ziel.handle, "Die Anfrage des Admins ist zurückgezogen", "Salam " + ziel.name + ",\n\nder Admin hat seine Anfrage vom " + am + " zurückgezogen (" + HILFE_KURZ[art] + "). Es ändert sich nichts.\n\nDein COMMONS", "Die Anfrage des Admins ist zurückgezogen."));
          background(poke(ziel.id, {
            t: "admin_hilfe"
          }));
        }
        const wer = ziel ? ziel.handle : "ein Konto";
        adminWarnen("hilfe_abgebrochen:" + hid, "Admin-Hilfe abgebrochen: " + wer, me.handle + " hat die Admin-Hilfe für " + wer + " (" + HILFE_KURZ[art] + ", beantragt am " + am + ") abgebrochen. Es ändert sich nichts.", "Admin-Hilfe abgebrochen für " + wer + ".");
        return ok({
          ok: true,
          abgebrochen: true
        });
      }

     case "admin_konto_loeschen":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const ziel = await profileById(String(body.user_id || ""));
        if (!ziel) {
          return fail("Konto nicht gefunden.", 404);
        }
        if (ziel.id === me.id) {
          return fail("Dein eigenes Konto kannst du hier nicht löschen. Danach käme niemand mehr in den Admin-Bereich.");
        }
        if (ziel.is_admin) {
          return fail("Ein Admin-Konto wird hier nicht gelöscht. Nimm ihm zuerst die Admin-Rechte in der Datenbank.");
        }
        if (ziel.handle === "commons") {
          return fail("Das ist das Systemkonto, von dem die Willkommens-Post kommt. Es wird nicht gelöscht.");
        }
        if (String(body.bestaetigung || "").trim().toLowerCase() !== ziel.handle.toLowerCase()) {
          return fail("Zum Löschen muss die Adresse genau abgetippt werden: " + ziel.handle);
        }
        const zaehl = async (tabelle, spalte) => {
          const {count: count} = await db.from(tabelle).select("*", {
            count: "exact",
            head: true
          }).eq(spalte, ziel.id);
          return count || 0;
        };
        const [postAn, postVon, chatVon, chatAn, geraete, termine, sticker, tresor, schluessel] = await Promise.all([ zaehl("commons_mails", "to_user"), zaehl("commons_mails", "from_user"), zaehl("commons_chat_messages", "from_user"), zaehl("commons_chat_messages", "to_user"), zaehl("commons_device_tokens", "user_id"), zaehl("commons_termine", "commons_user"), zaehl("commons_sticker", "besitzer"), zaehl("commons_wallet_tresor", "commons_user"), zaehl("commons_clients", "besitzer") ]);
        await db.from("commons_bremse").delete().like("schluessel", "%" + ziel.id + "%");
        const {error: delErr} = await db.from("commons_profiles").delete().eq("id", ziel.id);
        if (delErr) {
          console.error("konto-loeschen", delErr.code, String(delErr.message || "").slice(0, 200));
          return fail("Das Konto konnte nicht gelöscht werden. Bitte gleich noch einmal.", 503);
        }
        const {data: nochDa} = await db.from("commons_profiles").select("id").eq("id", ziel.id).maybeSingle();
        if (nochDa) {
          return fail("Das Konto ist noch da. Es wurde nichts gelöscht.", 503);
        }
        console.log("konto-geloescht");
        return ok({
          ok: true,
          geloescht: {
            handle: ziel.handle,
            name: ziel.name,
            post: postAn + postVon,
            nachrichten: chatVon + chatAn,
            geraete: geraete,
            termine: termine,
            sticker: sticker,
            wallet: tresor,
            schluessel: schluessel
          }
        });
      }

     case "admin_clients":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const {data: data} = await db.from("commons_clients").select("id, name, besitzer, redirect, freigegeben, art, daten_url, programm_kennung, erstellt_am, zuletzt_genutzt").order("erstellt_am", {
          ascending: false
        }).limit(300);
        const ids = Array.from(new Set((data || []).map(c => c.besitzer)));
        const {data: leute} = ids.length ? await db.from("commons_profiles").select("id, name, handle").in("id", ids) : {
          data: []
        };
        const wer = new Map((leute || []).map(p => [ p.id, p ]));
        return ok({
          clients: (data || []).map(c => {
            const b = wer.get(String(c.besitzer));
            return {
              ...c,
              besitzer_name: b ? b.name : null,
              besitzer_adresse: b ? b.handle + "@" + MAIL_DOMAIN : null
            };
          })
        });
      }

     case "admin_client_freigeben":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const cid = String(body.client_id || "");
        const an = !!body.an;
        const {data: data} = await db.from("commons_clients").select("id, name, besitzer, art, daten_url, programm_kennung").eq("id", cid).maybeSingle();
        if (!data) {
          return fail("Nicht gefunden.", 404);
        }
        let rueckbau = null;
        if (an && data.art === "programm" && data.programm_kennung) {
          const {data: da, error: daErr} = await db.from("commons_programs").select("id, aus_client, eingebaut, freigegeben").eq("id", String(data.programm_kennung)).maybeSingle();
          if (daErr) {
            return fail("Die Programme sind gerade nicht lesbar. Bitte gleich noch einmal.", 503);
          }
          if (da && da.aus_client && da.aus_client !== cid) {
            return fail("Diese Programm-Kennung gehört schon einem anderen Programm. Der Schlüssel bleibt gesperrt.", 409);
          }
          if (da && da.eingebaut && da.aus_client !== cid) {
            return fail("Diese Programm-Kennung gehört einem eingebauten Programm. Der Schlüssel bleibt gesperrt.", 409);
          }
          if (!(da && da.eingebaut)) {
            rueckbau = {
              neu: !da,
              frei: !!(da && da.freigegeben)
            };
            const fehler = await programmAusSchluessel(cid, data, me.id);
            if (fehler) {
              console.error("programm-anlegen", fehler);
              return fail("Das Programm konnte nicht angelegt werden. Der Schlüssel bleibt gesperrt. Bitte gleich noch einmal.", 503);
            }
          }
        }
        const {data: gesetzt, error: setzErr} = await db.from("commons_clients").update({
          freigegeben: an
        }).eq("id", cid).select("id").maybeSingle();
        if (setzErr || !gesetzt) {
          if (rueckbau) {
            await db.from("commons_programs").update({
              freigegeben: rueckbau.neu ? false : rueckbau.frei
            }).eq("aus_client", cid).eq("eingebaut", false);
          }
          return fail("Die Freigabe ließ sich nicht speichern. Bitte gleich noch einmal.", 503);
        }
        if (!an) {
          await db.from("commons_programs").update({
            freigegeben: false
          }).eq("aus_client", cid).eq("eingebaut", false);
        }
        if (!an) {
          await db.from("commons_client_codes").update({
            benutzt_am: (new Date).toISOString()
          }).eq("client_id", cid).is("benutzt_am", null);
        }
        background(sendPush(data.besitzer, {
          t: "info",
          title: "COMMONS",
          body: an ? "Dein Projekt " + data.name + " ist freigegeben." : "Die Freigabe für " + data.name + " wurde zurückgenommen."
        }));
        return ok({
          ok: true
        });
      }

     case "admin_daten_schluessel":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const pid = String(body.program || "");
        const {data: p} = await db.from("commons_programs").select("id").eq("id", pid).maybeSingle();
        if (!p) {
          return fail("Unbekanntes Programm.", 404);
        }
        return ok({
          program: p.id,
          schluessel: await datenSchluesselHex(p.id)
        });
      }

     case "luke_stand":
      {
        if (!me.is_admin && !me.entwickler) {
          return fail("Nur für Entwickler.", 403);
        }
        if (await gebremst("lstand:" + me.id, 120, 600)) {
          return fail("Zu viele Prüfungen auf einmal. Kurz warten.", 429);
        }
        const nur = typeof body.program === "string" ? String(body.program).slice(0, 40) : "";
        let q = db.from("commons_programs").select("id, name, kurz, farbe, daten_url, freigegeben, eingebaut, besitzer").order("eingebaut", {
          ascending: false
        }).order("id").limit(40);
        if (!me.is_admin) {
          q = q.eq("besitzer", me.id);
        }
        if (nur) {
          q = q.eq("id", nur);
        }
        const {data: progs, error: pErr} = await q;
        if (pErr) {
          return fail("Die Programme sind gerade nicht lesbar. Bitte kurz später noch einmal.", 503);
        }
        const liste = progs || [];
        const stand = await Promise.all(liste.map(g => lieferstand(me, g).catch(() => ({
          program: g.id,
          name: g.name || g.id,
          ok: false,
          grund: "nicht-erreichbar",
          text: LIEFER_GRUND["nicht-erreichbar"],
          ms: null
        }))));
        return ok({
          programme: stand
        });
      }

     case "client_daten_url_setzen":
      {
        const cid = String(body.client_id || body.id || "").slice(0, 80);
        const u = String(body.daten_url || "").trim().slice(0, 300);
        if (!datenAdresseOk(u)) {
          return fail("Die Daten-Adresse muss mit https:// beginnen und öffentlich erreichbar sein.");
        }
        const {data: c} = await db.from("commons_clients").select("id, art, freigegeben, programm_kennung").eq("id", cid).eq("besitzer", me.id).maybeSingle();
        if (!c) {
          return fail("Diesen Schlüssel gibt es bei dir nicht.", 404);
        }
        if (c.art !== "programm") {
          return fail("Dieser Schlüssel ist nur für die Anmeldung, er hat keine Daten-Adresse.");
        }
        const {error: cErr} = await db.from("commons_clients").update({
          daten_url: u
        }).eq("id", cid).eq("besitzer", me.id);
        if (cErr) {
          return fail("Die Adresse ließ sich gerade nicht speichern. Bitte kurz später noch einmal.", 503);
        }
        let programmAuch = false;
        if (c.freigegeben && c.programm_kennung) {
          const {data: g} = await db.from("commons_programs").update({
            daten_url: u
          }).eq("id", c.programm_kennung).eq("besitzer", me.id).select("id").maybeSingle();
          programmAuch = !!g;
        }
        return ok({
          ok: true,
          programm_auch: programmAuch
        });
      }

     case "admin_daten_url_set":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const pid = String(body.program || "");
        const u = String(body.daten_url || "").trim().slice(0, 300);
        if (u && !datenAdresseOk(u)) {
          return fail("Die Daten-Adresse muss mit https:// beginnen und öffentlich erreichbar sein.");
        }
        const {data: data} = await db.from("commons_programs").update({
          daten_url: u || null
        }).eq("id", pid).select("id").maybeSingle();
        if (!data) {
          return fail("Unbekanntes Programm.", 404);
        }
        return ok({
          ok: true
        });
      }

     case "admin_overview":
      {
        if (!me.is_admin) {
          return fail("Nur für den Admin.", 403);
        }
        const [users, konten, mails, msgs, anrufe, tokens, progs, zugaenge, schluessel, tresore] = await Promise.all([ db.from("commons_profiles").select("id, name, handle, is_admin, verified, confirmed, created_at, wallet_frei, entwickler, key_limit").neq("handle", "commons").order("created_at", {
          ascending: true
        }).limit(500), db.from("commons_profiles").select("id", {
          count: "exact",
          head: true
        }).neq("handle", "commons"), db.from("commons_mails").select("id", {
          count: "exact",
          head: true
        }).eq("is_draft", false), db.from("commons_chat_messages").select("id", {
          count: "exact",
          head: true
        }), db.from("commons_calls").select("id", {
          count: "exact",
          head: true
        }), db.from("commons_device_tokens").select("user_id, last_seen").order("last_seen", {
          ascending: false
        }).limit(2e3), db.from("commons_programs").select("id, name, url, daten_url, eingebaut, kurz, farbe, einheit, art, koppelbar, freigegeben, aus_client").order("eingebaut", {
          ascending: false
        }).order("id"), db.from("commons_zugang").select("commons_user, program"), db.from("commons_clients").select("besitzer, freigegeben"), db.from("commons_wallet_tresor").select("commons_user") ]);
        const seen = new Map;
        for (const t of tokens.data || []) {
          if (!seen.has(t.user_id)) {
            seen.set(t.user_id, t.last_seen);
          }
        }
        const freiJe = new Map;
        for (const z of zugaenge.data || []) {
          const liste = freiJe.get(z.commons_user) || [];
          liste.push(z.program);
          freiJe.set(z.commons_user, liste);
        }
        const keysJe = new Map;
        for (const k of schluessel.data || []) {
          const z = keysJe.get(k.besitzer) || {
            gesamt: 0,
            frei: 0
          };
          z.gesamt++;
          if (k.freigegeben) {
            z.frei++;
          }
          keysJe.set(k.besitzer, z);
        }
        const hatTresor = new Set((tresore.data || []).map(t => t.commons_user));
        const alleProgs = (progs.data || []).map(mitFesterAdresse);
        return ok({
          programme: alleProgs,
          users: (users.data || []).map(u => ({
            id: u.id,
            name: u.name,
            handle: u.handle,
            address: u.handle + "@" + MAIL_DOMAIN,
            is_admin: !!u.is_admin,
            verified: !!u.verified || !!u.is_admin,
            confirmed: !!u.confirmed || !!u.is_admin,
            created_at: u.created_at,
            last_seen: seen.get(u.id) || null,
            wallet_frei: !!u.wallet_frei || !!u.is_admin,
            wallet_da: hatTresor.has(u.id),
            entwickler: !!u.entwickler || !!u.is_admin,
            key_limit: u.is_admin ? 100 : u.key_limit || 0,
            keys: (keysJe.get(u.id) || {
              gesamt: 0,
              frei: 0
            }).gesamt,
            keys_frei: (keysJe.get(u.id) || {
              gesamt: 0,
              frei: 0
            }).frei,
            zugang: u.is_admin ? alleProgs.map(p => p.id) : freiJe.get(u.id) || []
          })),
          stats: {
            konten: konten.count || 0,
            mails: mails.count || 0,
            nachrichten: msgs.count || 0,
            anrufe: anrufe.count || 0
          }
        });
      }
    }
    return fail("Unbekannte Aktion.", 404);
  })().catch(e => {
    if (schrittHoch) {
      protokoll(req, me.id, action, "500");
    }
    throw e;
  });
  if ((schrittHoch || PROTOKOLL_AUCH.indexOf(action) >= 0) && !leiseFrage) {
    const details = {};
    if (gesperrt) {
      details.faktor = gesperrt;
    }
    if (protokollArt) {
      details.art = protokollArt;
    }
    if (protokollReserve !== null) {
      details.reserve = protokollReserve;
    }
    if (protokollZiel) {
      details.ziel = protokollZiel;
    }
    if (protokollMehr) {
      Object.assign(details, protokollMehr);
    }
    protokoll(req, me.id, action, String(antwort.status), Object.keys(details).length ? details : void 0);
  }
  return antwort;
}

Deno.serve(async req => {
  try {
    return await tuerBearbeiten(req);
  } catch (e) {
    const roh = e && typeof e === "object" && "message" in e ? String(e.message) : String(e);
    console.error("tuer-fehler", roh.replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "<adresse>").slice(0, 200));
    return fail("Da ist etwas schiefgegangen. Bitte gleich noch einmal.", 500);
  }
});
