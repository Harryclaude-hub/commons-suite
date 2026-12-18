import { createClient } from "npm:@supabase/supabase-js@2";

import * as webpush from "jsr:@negrel/webpush";

import { erstelle } from "./logik.ts";

import { erstelleKassa, schrittHochPruefen, KASSA_LESEND, KASSA_SCHRITT_HOCH } from "./kassa.ts";

import { erstelleKassaEinfach, EINFACH_LESEND } from "./kassa_einfach.ts";

import { erstelleStempel, STEMPEL_LESEND } from "./stempel.ts";

const BASIS = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");

const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const TUER = BASIS + "/functions/v1/commons-api";

const MAX_KOERPER = 65e5;

const db = createClient(BASIS, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-commons-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function antwort(daten, status = 200) {
  return new Response(JSON.stringify(daten), {
    status: status,
    headers: {
      "Content-Type": "application/json",
      ...CORS
    }
  });
}

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", (new TextEncoder).encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function gleich(a, b) {
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return d === 0;
}

const gemerkt = new Map;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BUENDEL = [ "uebersicht", "meine_aufgaben" ].concat(KASSA_LESEND, STEMPEL_LESEND);

async function anmelden(req, frisch = false) {
  const token = req.headers.get("x-commons-token") || "";
  if (token.length < 20 || token.length > 400) {
    return "ungueltig";
  }
  const h = await sha256(token);
  const m = frisch ? null : gemerkt.get(h);
  if (m && m.bis > Date.now()) {
    return {
      ich: m.ich,
      zf: null,
      sitzung: null,
      faktorFehlt: false
    };
  }
  try {
    const r = await fetch(TUER, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: ANON,
        "x-commons-token": token
      },
      body: JSON.stringify({
        action: "me"
      }),
      signal: AbortSignal.timeout(8e3)
    });
    if (r.status === 401) {
      gemerkt.delete(h);
      return "ungueltig";
    }
    if (!r.ok) {
      return "fehler";
    }
    const j = await r.json();
    const p = j && j.profile;
    if (!p || typeof p.id !== "string") {
      return "fehler";
    }
    const ich = {
      id: p.id,
      name: String(p.name || ""),
      handle: String(p.handle || ""),
      is_admin: !!p.is_admin,
      verified: !!p.verified
    };
    const zf = j.zweifaktor && typeof j.zweifaktor === "object" ? j.zweifaktor : null;
    if (zf) {
      if (zf.aktiv === null || zf.aktiv === void 0) {
        return "fehler";
      }
      if (zf.aktiv === true && !(Number(zf.stufe) >= 2)) {
        gemerkt.delete(h);
        return {
          ich: ich,
          zf: zf,
          sitzung: null,
          faktorFehlt: true
        };
      }
    }
    const s = j.sitzung && typeof j.sitzung.id === "string" && UUID.test(j.sitzung.id) ? String(j.sitzung.id).toLowerCase() : null;
    if (gemerkt.size > 2e3) {
      gemerkt.clear();
    }
    gemerkt.set(h, {
      ich: ich,
      bis: Date.now() + 6e4
    });
    return {
      ich: ich,
      zf: zf,
      sitzung: s,
      faktorFehlt: false
    };
  } catch (_e) {
    return "fehler";
  }
}

function ipSauber(roh) {
  return String(roh || "").trim().slice(0, 64).replace(/[^0-9a-fA-F:.]/g, "").slice(0, 45).toLowerCase();
}

function ipKurz(req) {
  const s = ipSauber(req.headers.get("cf-connecting-ip")) || ipSauber(req.headers.get("x-real-ip")) || ipSauber((req.headers.get("x-forwarded-for") || "").split(",")[0]);
  const v4 = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/) || s.match(/:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) {
    return v4[1] + "." + v4[2] + "." + v4[3] + ".0/24";
  }
  if (s.indexOf(":") >= 0) {
    const kopf = s.split("::")[0];
    const teile = kopf ? kopf.split(":") : [];
    const g = [ 0, 1, 2 ].map(i => (teile[i] || "0").replace(/^0+(?=.)/, ""));
    if (g.every(x => /^[0-9a-f]{1,4}$/.test(x))) {
      return g.join(":") + "::/48";
    }
  }
  return "unbekannt";
}

async function protokoll(req, person, aktion, ergebnis, details) {
  try {
    await db.from("commons_protokoll").insert({
      commons_user: person,
      aktion: aktion.slice(0, 60),
      ergebnis: ergebnis.slice(0, 60),
      ip_kurz: ipKurz(req),
      ua_kurz: (req.headers.get("user-agent") || "").slice(0, 160),
      details: details
    });
  } catch (_e) {}
}

let appServer = null;

async function pushBereit() {
  if (appServer) {
    return true;
  }
  const {data: data} = await db.from("commons_secrets").select("value").eq("key", "vapid_jwk").maybeSingle();
  if (!data || !data.value || !data.value.publicKey) {
    return false;
  }
  const keyPair = await webpush.importVapidKeys(data.value, {
    extractable: false
  });
  appServer = await webpush.ApplicationServer.new({
    contactInformation: "https://github.com/demo-hub/commons",
    vapidKeys: keyPair
  });
  return true;
}

async function push(person, nutzlast) {
  try {
    if (!await pushBereit() || !appServer) {
      return;
    }
    const {data: subs} = await db.from("commons_push_subs").select("endpoint, sub").eq("user_id", person);
    if (!subs || !subs.length) {
      return;
    }
    const text = JSON.stringify(nutzlast);
    await Promise.all(subs.map(async row => {
      try {
        await appServer.subscribe(row.sub).pushTextMessage(text, {
          urgency: webpush.Urgency.Normal,
          ttl: 3600
        });
      } catch (err) {
        const resp = err && typeof err === "object" && "response" in err ? err.response : null;
        const status = resp && resp.status || 0;
        if (status === 404 || status === 410) {
          await db.from("commons_push_subs").delete().eq("endpoint", row.endpoint);
        } else {
          console.error("push-fehler", status);
        }
      }
    }));
  } catch (_e) {
    console.error("push-init-fehler");
  }
}

async function stups(person, nutzlast) {
  try {
    await fetch(BASIS + "/realtime/v1/api/broadcast", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: ANON,
        Authorization: "Bearer " + ANON
      },
      body: JSON.stringify({
        messages: [ {
          topic: "u-" + person,
          event: "poke",
          payload: nutzlast
        } ]
      }),
      signal: AbortSignal.timeout(5e3)
    });
  } catch (_e) {}
}

const logik = erstelle({
  db: db,
  push: push,
  stups: stups
});

const kassa = erstelleKassa({
  db: db,
  push: push,
  stups: stups,
  maxKassen: 3
});

const KASSA_ABGESCHAFFT = [ "kassa_abrechnung_holen", "kassa_abrechnung_anlegen", "kassa_abrechnung_speichern", "kassa_abrechnung_freigeben", "kassa_abrechnung_zurueckziehen", "kassa_abrechnung_oeffnen", "kassa_abrechnung_verwerfen", "kassa_unterschreiben", "kassa_erhalten", "kassa_einwand", "kassa_raum_stand", "kassa_raum_abrechnen", "kassa_raum_stand_setzen", "kassa_regel_setzen" ];

const kassaEinfach = erstelleKassaEinfach(kassa.einfachHelfer);

const stempel = erstelleStempel({
  db: db,
  push: push,
  stups: stups
});

let taktGeheim = "";

let taktGeheimBis = 0;

async function taktErlaubt(req) {
  const kopf = req.headers.get("x-commons-takt") || "";
  if (kopf.length < 32) {
    return false;
  }
  if (!taktGeheim || taktGeheimBis < Date.now()) {
    const {data: data} = await db.from("commons_secrets").select("value").eq("key", "projekte_takt").maybeSingle();
    taktGeheim = data && data.value && typeof data.value.k === "string" ? data.value.k : "";
    taktGeheimBis = Date.now() + 3e5;
  }
  return gleich(kopf, taktGeheim);
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: CORS
    });
  }
  if (req.method !== "POST") {
    return antwort({
      error: "Nur POST."
    }, 405);
  }
  const laenge = Number(req.headers.get("content-length") || 0);
  if (laenge > MAX_KOERPER) {
    return antwort({
      error: "Zu groß. Anhänge bitte kleiner."
    }, 413);
  }
  let body;
  try {
    const roh = await req.text();
    if (roh.length > MAX_KOERPER) {
      return antwort({
        error: "Zu groß. Anhänge bitte kleiner."
      }, 413);
    }
    body = roh ? JSON.parse(roh) : {};
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("form");
    }
  } catch (_e) {
    return antwort({
      error: "Unlesbare Anfrage."
    }, 400);
  }
  if (body.aktion === "takt") {
    if (!await taktErlaubt(req)) {
      return antwort({
        error: "Nein."
      }, 403);
    }
    let p = null;
    try {
      p = await logik.takt();
    } catch (_e) {
      p = null;
    }
    let k;
    try {
      k = await kassa.takt();
    } catch (_e) {
      k = {
        kassa_fehler: true
      };
    }
    let st;
    try {
      st = await stempel.takt();
    } catch (_e) {
      st = {
        stempel_fehler: true
      };
    }
    if (!p) {
      return antwort({
        error: "Takt fehlgeschlagen."
      }, 503);
    }
    return antwort(Object.assign({}, p, k, st));
  }
  const aktion = String(body.aktion || "");
  if (KASSA_ABGESCHAFFT.indexOf(aktion) >= 0) {
    return antwort({
      error: "Diese Kassa-Funktion gibt es nicht mehr. Die Kassa rechnet jetzt einfach ab.",
      code: "abgeschafft"
    }, 410);
  }
  const istKassa = aktion.startsWith("kassa_");
  const schrittHoch = istKassa && KASSA_SCHRITT_HOCH.indexOf(aktion) >= 0;
  const lesend = istKassa && (KASSA_LESEND.indexOf(aktion) >= 0 || EINFACH_LESEND.indexOf(aktion) >= 0);
  const a = await anmelden(req, istKassa && !lesend);
  if (a === "ungueltig") {
    return antwort({
      error: "Nicht angemeldet."
    }, 401);
  }
  if (a === "fehler") {
    return antwort({
      error: "Die Anmeldung ist gerade nicht prüfbar. Bitte gleich noch einmal."
    }, 503);
  }
  if (a.faktorFehlt) {
    if (schrittHoch) {
      await protokoll(req, a.ich.id, aktion, "403", {
        faktor: "noetig"
      });
    }
    return antwort({
      error: "Bitte zuerst den zweiten Faktor bestätigen.",
      faktor: "noetig"
    }, 403);
  }
  if (aktion === "buendel") {
    const liste = Array.isArray(body.aktionen) ? body.aktionen : null;
    if (!liste || !liste.length || liste.length > 10) {
      return antwort({
        error: "Das Bündel ist leer oder zu groß."
      }, 400);
    }
    const ergebnisse = await Promise.all(liste.map(async x => {
      const ak = x && typeof x === "object" && !Array.isArray(x) ? String(x.aktion || "") : "";
      if (BUENDEL.indexOf(ak) < 0) {
        return {
          status: 400,
          daten: {
            error: "Diese Aktion geht nicht im Bündel."
          }
        };
      }
      try {
        if (ak.startsWith("stempel_")) {
          return await stempel.ausfuehren(a.ich, ak, x);
        }
        if (ak.startsWith("kassa_")) {
          return await kassa.ausfuehren(a.ich, ak, x, {
            sitzung: null,
            zf: null
          });
        }
        return await logik.ausfuehren(a.ich, ak, x);
      } catch (_e) {
        return {
          status: 503,
          daten: {
            error: "Gerade nicht erreichbar. Bitte gleich noch einmal."
          }
        };
      }
    }));
    return antwort({
      ergebnisse: ergebnisse.map(r2 => ({
        status: r2.status,
        daten: r2.daten
      }))
    });
  }
  if (aktion.startsWith("stempel_")) {
    const r2 = await stempel.ausfuehren(a.ich, aktion, body);
    return antwort(r2.daten, r2.status);
  }
  if (!istKassa) {
    const r2 = await logik.ausfuehren(a.ich, aktion, body);
    return antwort(r2.daten, r2.status);
  }
  if (schrittHoch) {
    const sperre = schrittHochPruefen(a.zf);
    if (sperre) {
      const f = sperre.daten.faktor;
      await protokoll(req, a.ich.id, aktion, String(sperre.status), typeof f === "string" ? {
        faktor: f
      } : null);
      return antwort(sperre.daten, sperre.status);
    }
  }
  const zusatz = {
    sitzung: schrittHoch ? a.sitzung : null,
    zf: lesend ? null : a.zf
  };
  const r = aktion.startsWith("kassa_n_") ? await kassaEinfach.ausfuehren(a.ich, aktion, body) : await kassa.ausfuehren(a.ich, aktion, body, zusatz);
  if (schrittHoch || zusatz.schrittHoch === true) {
    const f = r.daten.faktor;
    await protokoll(req, a.ich.id, aktion, String(r.status), typeof f === "string" ? {
      faktor: f
    } : null);
  }
  return antwort(r.daten, r.status);
});
