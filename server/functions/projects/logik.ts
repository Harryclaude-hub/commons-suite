const MAIL_DOMAIN = "commons.post";

const MAX_AUFGABEN_JE_AUFTRAG = 10;

const MAX_PUNKTE = 30;

const MAX_ANHAENGE = 4;

const MAX_B64 = 14e5;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TYP = /^(image\/(jpeg|png|webp)|audio\/(webm|mp4|ogg|mpeg|aac)(;codecs=[a-z0-9.]+)?)$/;

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

const SCHNELL_FUER = [ "ich", "alle", "auswahl" ];

const SCHNELL_VORLAUF = [ 0, 15, 60, 1440 ];

const SCHNELL_VORLAUF_STANDARD = 60;

const SCHNELL_NUR_TAG_UHR = "08:00";

const SCHNELL_MAX_LISTEN = 30;

const SCHNELL_MAX_PUNKTE = 200;

const SCHNELL_MAX_LEUTE = 50;

const SCHNELL_MAX_MEINE = 500;

const SCHNELL_PUSH_PAUSE_MS = 10 * 6e4;

const SCHNELL_PUSH_JE_PROJEKT = 3;

const SCHNELL_PUSH_FENSTER_S = 600;

const SCHNELL_NACHLAUF_MS = 2 * 36e5;

const SCHNELL_MAX_VERTEILT = 200;

const SCHNELL_VERTEILT_FERTIG_MS = 7 * 864e5;

const TAG_FORM = /^\d{4}-\d{2}-\d{2}$/;

const ZEIT_FORM = /^([01]\d|2[0-3]):[0-5]\d$/;

const NACHFOLGE_MELDEN_MS = 2 * 864e5;

const NACHFOLGE_REGEL = "Nach der Regel des Projekts folgt der dienstälteste Chef, ohne Chef das dienstälteste Mitglied: das bist du.";

const STAND_MAX_LISTE = 100;

const GELOESCHT = "Gelöschtes Konto";

const WIEN_TEILE = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Vienna",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
});

export function wienTeile(ms) {
  const t = {};
  for (const p of WIEN_TEILE.formatToParts(new Date(ms))) {
    t[p.type] = p.value;
  }
  const alsUtc = Date.UTC(Number(t.year), Number(t.month) - 1, Number(t.day), Number(t.hour), Number(t.minute));
  return {
    tag: t.year + "-" + t.month + "-" + t.day,
    zeit: t.hour + ":" + t.minute,
    versatz: alsUtc - Math.floor(ms / 6e4) * 6e4
  };
}

export function ausWien(tag, zeit) {
  const m = TAG_FORM.test(tag) ? tag.split("-").map(Number) : null;
  if (!m || !ZEIT_FORM.test(zeit)) {
    return null;
  }
  const [h, mi] = zeit.split(":").map(Number);
  const annahme = Date.UTC(m[0], m[1] - 1, m[2], h, mi);
  const d = new Date(annahme);
  if (d.getUTCFullYear() !== m[0] || d.getUTCMonth() !== m[1] - 1 || d.getUTCDate() !== m[2]) {
    return null;
  }
  let ms = annahme - wienTeile(annahme).versatz;
  const zweit = annahme - wienTeile(ms).versatz;
  if (zweit !== ms) {
    ms = zweit;
  }
  return ms;
}

export function vortag(tag) {
  const m = tag.split("-").map(Number);
  const d = new Date(Date.UTC(m[0], m[1] - 1, m[2] - 1));
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}

export function sieht(liste, person, istDabei, inAuswahl) {
  if (!person || !istDabei(person)) {
    return false;
  }
  if (liste.fuer === "alle") {
    return true;
  }
  if (liste.von && person === liste.von) {
    return true;
  }
  return liste.fuer === "auswahl" && inAuswahl(person);
}

export function empfaenger(liste, dabei, auswahl) {
  const d = new Set(dabei), a = new Set(auswahl);
  return Array.from(d).filter(p => sieht(liste, p, x => d.has(x), x => a.has(x)));
}

export function ichMit(liste) {
  return liste.fuer === "ich" || liste.ich_mit !== false;
}

export function mussAbhaken(liste, person, istDabei, inAuswahl) {
  if (!sieht(liste, person, istDabei, inAuswahl)) {
    return false;
  }
  return !(liste.von && person === liste.von && !ichMit(liste));
}

export function erlediger(liste, dabei, auswahl) {
  const d = new Set(dabei), a = new Set(auswahl);
  return Array.from(d).filter(p => mussAbhaken(liste, p, x => d.has(x), x => a.has(x)));
}

export function nachfolgerVon(mitglieder, ohne) {
  const zeit = x => {
    const ms = Date.parse(String(x || ""));
    return isFinite(ms) ? ms : Infinity;
  };
  const vor = (a, b) => a === b ? 0 : a < b ? -1 : 1;
  const k = (mitglieder || []).filter(m => m && m.stand === "dabei" && typeof m.person === "string" && m.person !== ohne).slice().sort((a, b) => vor(a.rolle === "chef" ? 0 : 1, b.rolle === "chef" ? 0 : 1) || vor(zeit(a.antwort_am), zeit(b.antwort_am)) || vor(zeit(a.eingeladen_am), zeit(b.eingeladen_am)) || (a.person < b.person ? -1 : a.person > b.person ? 1 : 0));
  return k.length ? k[0].person : null;
}

function ok(daten) {
  return {
    status: 200,
    daten: daten
  };
}

function fail(meldung, status = 400) {
  return {
    status: status,
    daten: {
      error: meldung
    }
  };
}

function nein(status, satz, warum, tun, code) {
  return {
    status: status,
    daten: {
      error: satz + " " + tun,
      warum: warum,
      tun: tun,
      code: code
    }
  };
}

function fehltNoch(e) {
  return !!e && [ "42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205" ].indexOf(String(e.code || "")) >= 0;
}

const NOCH_NICHT = was => nein(503, was + " ist auf dem Server noch nicht eingerichtet.", "Der Datenbank fehlt dafür noch die Wanderung 043. Alles andere in den Projekten läuft wie bisher.", "Bis dahin bleibt es, wie es ist; der Admin richtet es ein.", "nicht_eingerichtet");

const NICHT_DA = () => nein(404, "Dieses Projekt gibt es nicht, oder du bist nicht dabei.", "Entweder stimmt der Link nicht, oder du bist nicht oder nicht mehr Mitglied. Beides sieht von außen gleich aus, damit niemand fremde Projekte erraten kann.", "Die Projekte neu laden.", "nicht_da");

const UEBERGABE_SAETZE = {
  commons_uebergabe_form: [ 400, "Übergeben geht nur an eine andere Person.", "Du bist schon Inhaber.", "Einen Chef auswählen." ],
  commons_uebergabe_unbekannt: [ 404, "Diese Person ist nicht im Projekt.", "Inhaber kann nur werden, wer gerade dabei ist.", "Neu laden und einen Chef auswählen, der dabei ist." ],
  commons_uebergabe_nicht_inhaber: [ 403, "Übergeben kann nur der Inhaber.", "Inzwischen ist jemand anderes Inhaber.", "Neu laden." ],
  commons_uebergabe_nur_an_chef: [ 409, "Inhaber kann nur ein Chef werden.", "So bekommt niemand überraschend alle Rechte, dem vorher nichts zugetraut war.", "Die Person zuerst zum Chef machen, dann übergeben." ]
};

export const PROGRAMME = {
  commons: "COMMONS",
  "ledger-board": "Ledger Board",
  "receipt-capture": "Receipt Capture",
  "team-planner": "Team Planner",
  "commons-store": "COMMONS Store",
  saldo: "Saldo"
};

const PROGRAMM_IDS = Object.keys(PROGRAMME);

const PLATZ_STAENDE = [ "eingeladen", "dabei", "angefragt" ];

const ANFRAGE_PAUSE_MS = 24 * 36e5;

const ANFRAGEN_MAX = 50;

export function istProgramm(x) {
  return typeof x === "string" && Object.prototype.hasOwnProperty.call(PROGRAMME, x);
}

const PROGRAMM_UNBEKANNT = () => nein(400, "Dieses Programm gibt es hier nicht.", "Eigene Räume gibt es für COMMONS, Ledger Board, Receipt Capture, Team Planner, COMMONS Store und Saldo.", "Die Seite neu laden und eine der Kacheln wählen.", "programm");

const SCHON_PLATZ = (programm, stand) => nein(409, stand === "angefragt" ? "Du hast für " + PROGRAMME[programm] + " schon eine Anfrage offen." : stand === "eingeladen" ? "Du bist für " + PROGRAMME[programm] + " schon in einen Raum eingeladen." : "Du hast für " + PROGRAMME[programm] + " schon einen Raum.", "Je Programm hat jede Person genau einen Projekt-Raum: den eigenen oder den von jemand anderem. So bleibt eindeutig, wo die Aufgaben für " + PROGRAMME[programm] + " liegen.", stand === "angefragt" ? "Erst die offene Anfrage zurückziehen, dann neu wählen." : stand === "eingeladen" ? "Erst die Einladung annehmen oder ablehnen." : "Deinen Raum oben unter Programme öffnen. Willst du wechseln, trittst du dort zuerst aus.", "programm_schon");

const KEIN_RAUM = programm => nein(404, "Bei dieser Adresse gibt es keinen Raum für " + PROGRAMME[programm] + ", den du anfragen kannst.", "Entweder gibt es die Adresse nicht, sie hat keinen eigenen Raum für dieses Programm, oder sie darf keine Leute aufnehmen. Das sieht von außen gleich aus, damit niemand fremde Konten erraten kann.", "Die Adresse beim Inhaber erfragen: Anfragen nehmen nur Inhaber und Chefs eines Raums an.", "nicht_da");

const ANFRAGE_WEG = () => nein(404, "Diese Anfrage gibt es nicht mehr.", "Sie wurde zurückgezogen oder schon beantwortet, oder du beantwortest in diesem Projekt keine Anfragen. Das sieht von außen gleich aus.", "Die Projekte neu laden.", "nicht_da");

const RAEUME_NOCH_NICHT = () => nein(503, "Die Räume je Programm sind auf dem Server noch nicht eingerichtet.", "Der Datenbank fehlt dafür noch die Wanderung 045. Alles andere in den Projekten läuft wie bisher.", "Bis dahin bleibt es, wie es ist; der Admin richtet es mit dem nächsten Update ein.", "nicht_eingerichtet");

function istUuid(x) {
  return typeof x === "string" && UUID.test(x);
}

function text(x, max) {
  return String(x == null ? "" : x).trim().slice(0, max);
}

const CODE_ZEILE = /^(?:CMN-)?[A-Z0-9]{4}(?:-[A-Z0-9]{4}){1,4}$/i;

function einzeilig(t, max = 80) {
  return String(t === null || t === void 0 ? "" : t).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function ohneCodeZeile(t) {
  return String(t).split("\n").map(z => CODE_ZEILE.test(z.trim()) ? "„" + z.trim() + "“" : z).join("\n");
}

function eingabe(x, max) {
  if (x === void 0 || x === null) {
    return "";
  }
  if (typeof x !== "string") {
    return null;
  }
  const t = x.trim();
  return t.length > max ? null : t;
}

const UHR = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Vienna",
  hour: "2-digit",
  minute: "2-digit"
});

const TAG = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Vienna",
  day: "2-digit",
  month: "2-digit"
});

function wann(iso) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : TAG.format(d) + " " + UHR.format(d);
}

export function erstelle(abh) {
  const db = abh.db;
  const jetzt = abh.jetzt || (() => Date.now());
  async function gebremst(schluessel, max, sekunden) {
    try {
      const {data: data, error: error} = await db.rpc("commons_bremse_zaehle", {
        p_schluessel: schluessel,
        p_sekunden: sekunden
      });
      if (error) {
        return false;
      }
      return Number(data) > max;
    } catch (_e) {
      return false;
    }
  }
  function sicher(r) {
    if (r && r.error) {
      throw new Error("lesen");
    }
    return r ? r.data : null;
  }
  async function alleZu(ids, baue) {
    const alle = [];
    for (let i = 0; i < ids.length; i += 100) {
      const gruppe = ids.slice(i, i + 100);
      for (let ab = 0; ;) {
        const r = await baue(gruppe).range(ab, ab + 999);
        if (r.error) {
          throw new Error("lesen");
        }
        const teil = r.data || [];
        if (!teil.length) {
          break;
        }
        for (const x of teil) {
          alle.push(x);
        }
        ab += teil.length;
        if (alle.length > 5e4) {
          throw new Error("zu viele");
        }
      }
    }
    return alle;
  }
  async function namen(ids) {
    const m = {};
    const eindeutig = Array.from(new Set(ids.filter(istUuid)));
    if (!eindeutig.length) {
      return m;
    }
    const {data: data} = await db.from("commons_profiles").select("id, name, handle").in("id", eindeutig);
    (data || []).forEach(p => {
      m[p.id] = {
        name: p.name,
        handle: p.handle
      };
    });
    return m;
  }
  async function projektLesen(id) {
    if (!istUuid(id)) {
      return null;
    }
    const {data: data, error: error} = await db.from("commons_projekte").select("*").eq("id", id).maybeSingle();
    if (error) {
      throw new Error("lesen");
    }
    return data && !data.geloescht_am && !data.archiviert_am ? data : null;
  }
  function mit043(p) {
    return !!p && Object.prototype.hasOwnProperty.call(p, "archiviert_am");
  }
  async function mitgliedschaft(projekt, person) {
    const {data: data, error: error} = await db.from("commons_projekt_mitglieder").select("projekt, person, rolle, stand, eingeladen_von").eq("projekt", projekt).eq("person", person).maybeSingle();
    if (error) {
      throw new Error("lesen");
    }
    return data || null;
  }
  async function rolleIn(projekt, person) {
    const m = await mitgliedschaft(projekt, person);
    return m && m.stand === "dabei" ? m.rolle : null;
  }
  function darfZuteilen(rolle) {
    return rolle === "inhaber" || rolle === "chef";
  }
  async function meinPlatz(person, programm) {
    const {data: data, error: error} = await db.from("commons_projekt_mitglieder").select("projekt, stand").eq("person", person).eq("programm", programm).in("stand", PLATZ_STAENDE).limit(1);
    if (error) {
      if (fehltNoch(error)) {
        return "fehlt";
      }
      throw new Error("lesen");
    }
    return data && data.length ? {
      projekt: data[0].projekt,
      stand: data[0].stand
    } : null;
  }
  async function programmRaeume(ich) {
    const {data: data, error: error} = await db.from("commons_projekt_mitglieder").select("projekt, rolle, stand, eingeladen_von, eingeladen_am, programm").eq("person", ich.id).in("programm", PROGRAMM_IDS).in("stand", PLATZ_STAENDE);
    if (error) {
      if (fehltNoch(error)) {
        return null;
      }
      throw new Error("lesen");
    }
    const meine = (data || []).filter(m => istProgramm(m.programm));
    const ids = Array.from(new Set(meine.map(m => m.projekt)));
    const proj = ids.length ? await alleZu(ids, g => db.from("commons_projekte").select("id, name, inhaber, geloescht_am, archiviert_am").in("id", g).order("id")) : [];
    const pMap = {};
    proj.forEach(p => {
      if (!p.geloescht_am && !p.archiviert_am) {
        pMap[p.id] = p;
      }
    });
    const leitend = meine.filter(m => m.stand === "dabei" && darfZuteilen(m.rolle) && pMap[m.projekt]).map(m => m.projekt);
    const anfragen2 = {};
    if (leitend.length) {
      (await alleZu(leitend, g => db.from("commons_projekt_mitglieder").select("projekt, person").in("projekt", g).eq("stand", "angefragt").order("projekt").order("person"))).forEach(x => {
        anfragen2[x.projekt] = (anfragen2[x.projekt] || 0) + 1;
      });
    }
    const nm = await namen(meine.filter(m => m.stand === "eingeladen").map(m => m.eingeladen_von).concat(meine.filter(m => m.stand === "angefragt" && pMap[m.projekt]).map(m => pMap[m.projekt].inhaber)));
    const programme = {};
    const jeProjekt = {};
    for (const m of meine) {
      const p = pMap[m.projekt];
      if (!p) {
        continue;
      }
      jeProjekt[p.id] = m.programm;
      programme[m.programm] = Object.assign({
        projekt: p.id,
        name: p.name,
        stand: m.stand,
        rolle: m.rolle,
        seit: m.eingeladen_am
      }, leitend.indexOf(p.id) >= 0 ? {
        anfragen: anfragen2[p.id] || 0
      } : {}, m.stand === "eingeladen" ? {
        von_name: (nm[m.eingeladen_von] || {
          name: ""
        }).name
      } : {}, m.stand === "angefragt" ? {
        inhaber_name: (nm[p.inhaber] || {
          name: ""
        }).name
      } : {});
    }
    return {
      programme: programme,
      jeProjekt: jeProjekt
    };
  }
  async function systemKonto() {
    const {data: data} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
    return data ? data.id : null;
  }
  async function aufgabeMitProjekt(aufgabeId) {
    if (!istUuid(aufgabeId)) {
      return null;
    }
    const {data: data} = await db.from("commons_aufgaben").select("id, projekt, von, titel, beschreibung, frist, buendel, buendel_name, geloescht_am").eq("id", aufgabeId).maybeSingle();
    if (!data || data.geloescht_am) {
      return null;
    }
    const p = await projektLesen(data.projekt);
    return p ? {
      aufgabe: data,
      projekt: p
    } : null;
  }
  async function zuteilungLesen(id) {
    if (!istUuid(id)) {
      return null;
    }
    const {data: data} = await db.from("commons_aufgaben_zuteilung").select("id, aufgabe, person, frist, stand, erledigt_am, notiz, punkte_erledigt, verschoben_anzahl, erinnert_am").eq("id", id).maybeSingle();
    if (!data) {
      return null;
    }
    const a = await aufgabeMitProjekt(data.aufgabe);
    return a ? {
      z: data,
      aufgabe: a.aufgabe,
      projekt: a.projekt
    } : null;
  }
  function fristLesen(x) {
    const ms = Date.parse(String(x || ""));
    if (!isFinite(ms)) {
      return null;
    }
    if (ms < jetzt() - 6e4) {
      return null;
    }
    if (ms > jetzt() + 2 * 366 * 864e5) {
      return null;
    }
    return {
      iso: new Date(ms).toISOString(),
      ms: ms
    };
  }
  function anhaengePruefen(roh) {
    const liste = Array.isArray(roh) ? roh : [];
    if (liste.length > MAX_ANHAENGE) {
      return {
        ok: false,
        meldung: "Höchstens " + MAX_ANHAENGE + " Anhänge je Aufgabe."
      };
    }
    const raus = [];
    for (const a of liste) {
      const art = a && a.art === "ton" ? "ton" : a && a.art === "foto" ? "foto" : "";
      const typ = text(a && a.typ, 60).toLowerCase().replace(/\s+/g, "");
      const daten = String(a && a.daten || "");
      if (!art || !TYP.test(typ) || art === "foto" !== typ.startsWith("image/")) {
        return {
          ok: false,
          meldung: "Ein Anhang hat eine Art, die nicht geht."
        };
      }
      if (!daten || daten.length > MAX_B64 || !B64.test(daten)) {
        return {
          ok: false,
          meldung: "Ein Anhang ist zu groß oder nicht lesbar (höchstens 1 MB)."
        };
      }
      const dauer = art === "ton" ? Math.max(0, Math.min(3600, Math.round(Number(a.dauer) || 0))) : null;
      raus.push({
        art: art,
        typ: typ,
        daten: daten,
        dauer: dauer
      });
    }
    return {
      ok: true,
      liste: raus
    };
  }
  async function uebersicht(ich) {
    const {data: meine, error: error} = await db.from("commons_projekt_mitglieder").select("projekt, rolle, stand, eingeladen_von, eingeladen_am").eq("person", ich.id).in("stand", [ "eingeladen", "dabei" ]);
    if (error) {
      return fail("Die Projekte sind gerade nicht lesbar.", 503);
    }
    const ids = (meine || []).map(m => m.projekt);
    const projekte = ids.length ? sicher(await db.from("commons_projekte").select("*").in("id", ids)) : [];
    const lebend = {};
    (projekte || []).forEach(p => {
      if (!p.geloescht_am && !p.archiviert_am) {
        lebend[p.id] = p;
      }
    });
    const dabei = (meine || []).filter(m => m.stand === "dabei" && lebend[m.projekt]);
    const dabeiIds = dabei.map(m => m.projekt);
    const einladungen = (meine || []).filter(m => m.stand === "eingeladen" && lebend[m.projekt]);
    const anzahl = {};
    const offen = {};
    let zahlen = {};
    let raeume = null;
    let raeumeFehler = false;
    const teil = await Promise.all([ (async () => {
      if (!dabeiIds.length) {
        return;
      }
      const alle = sicher(await db.from("commons_projekt_mitglieder").select("projekt").in("projekt", dabeiIds).eq("stand", "dabei"));
      (alle || []).forEach(m => {
        anzahl[m.projekt] = (anzahl[m.projekt] || 0) + 1;
      });
    })(), (async () => {
      const zt = sicher(await db.from("commons_aufgaben_zuteilung").select("aufgabe").eq("person", ich.id).eq("stand", "offen"));
      const aIds = (zt || []).map(z => z.aufgabe);
      if (!aIds.length) {
        return;
      }
      const auf = await alleZu(aIds, g => db.from("commons_aufgaben").select("id, projekt, geloescht_am").in("id", g).order("id"));
      (auf || []).forEach(a => {
        if (!a.geloescht_am) {
          offen[a.projekt] = (offen[a.projekt] || 0) + 1;
        }
      });
    })(), namen(einladungen.map(m => m.eingeladen_von)), (async () => {
      if (!dabeiIds.length) {
        return;
      }
      try {
        zahlen = await projektZahlen(dabeiIds, ich.id);
      } catch (_e) {
        zahlen = null;
      }
    })(), (async () => {
      try {
        raeume = await programmRaeume(ich);
      } catch (_e) {
        raeumeFehler = true;
      }
    })() ]);
    const nm = teil[2];
    const mitProgramm = id => istProgramm(lebend[id] && lebend[id].programm) ? {
      programm: lebend[id].programm
    } : {};
    return ok(Object.assign({
      projekte: dabei.map(m => Object.assign({
        id: m.projekt,
        name: lebend[m.projekt].name,
        beschreibung: lebend[m.projekt].beschreibung,
        rolle: m.rolle,
        mitglieder: anzahl[m.projekt] || 1,
        offen_meine: offen[m.projekt] || 0
      }, zahlen ? {
        offen_alle: zahlen[m.projekt].offen,
        erledigt_alle: zahlen[m.projekt].erledigtAlle,
        erledigt_meine: zahlen[m.projekt].erledigtMeine
      } : {}, mitProgramm(m.projekt))).sort((a, b) => a.name.localeCompare(b.name, "de")),
      einladungen: einladungen.map(m => Object.assign({
        projekt: m.projekt,
        name: lebend[m.projekt].name,
        rolle: m.rolle,
        am: m.eingeladen_am,
        von_name: (nm[m.eingeladen_von] || {
          name: ""
        }).name
      }, mitProgramm(m.projekt)))
    }, zahlen ? {} : {
      zahlen_fehler: true
    }, raeume ? {
      programme: raeume.programme
    } : {}, raeumeFehler ? {
      programme_fehler: true
    } : {}));
  }
  async function projektZahlen(projektIds, person) {
    const z = {};
    projektIds.forEach(id => {
      z[id] = {
        offen: 0,
        erledigtAlle: 0,
        erledigtMeine: 0
      };
    });
    const auf = await alleZu(projektIds, g => db.from("commons_aufgaben").select("id, projekt").in("projekt", g).is("geloescht_am", null).order("id"));
    const zuProjekt = {};
    auf.forEach(a => {
      zuProjekt[a.id] = a.projekt;
    });
    const zt = await alleZu(Object.keys(zuProjekt), g => db.from("commons_aufgaben_zuteilung").select("id, aufgabe, person, stand").in("aufgabe", g).order("id"));
    zt.forEach(x => {
      const p = zuProjekt[x.aufgabe];
      if (!p || !z[p]) {
        return;
      }
      if (x.stand === "offen") {
        z[p].offen++;
        return;
      }
      z[p].erledigtAlle++;
      if (x.person === person) {
        z[p].erledigtMeine++;
      }
    });
    return z;
  }
  async function meineAufgaben(ich) {
    const a = await meineZuteilungen(ich);
    if (a.status !== 200) {
      return a;
    }
    let s = {
      schnell: [],
      verteilt: [],
      listen: [],
      projekte: []
    };
    let schnellFehler = false;
    try {
      s = await meineSchnell(ich);
    } catch (_e) {
      schnellFehler = true;
    }
    return ok(Object.assign({}, a.daten, {
      schnell: s.schnell,
      verteilt: s.verteilt,
      schnell_listen: s.listen,
      schnell_projekte: s.projekte
    }, schnellFehler ? {
      schnell_fehler: true
    } : {}));
  }
  async function meineZuteilungen(ich) {
    const seit = new Date(jetzt() - 60 * 864e5).toISOString();
    const {data: zt, error: error} = await db.from("commons_aufgaben_zuteilung").select("id, aufgabe, frist, stand, erledigt_am, notiz, punkte_erledigt").eq("person", ich.id).or('stand.eq.offen,erledigt_am.gte."' + seit + '"').order("frist", {
      ascending: true
    }).order("id").limit(800);
    if (error) {
      return fail("Die Aufgaben sind gerade nicht lesbar.", 503);
    }
    const relevant = (zt || []).filter(z => z.stand === "offen" || z.erledigt_am && z.erledigt_am >= seit);
    if (!relevant.length) {
      return ok({
        aufgaben: []
      });
    }
    const auf = await alleZu(Array.from(new Set(relevant.map(z => z.aufgabe))), g => db.from("commons_aufgaben").select("id, projekt, von, titel, buendel_name, geloescht_am").in("id", g).order("id"));
    const aMap = {};
    (auf || []).forEach(a => {
      if (!a.geloescht_am) {
        aMap[a.id] = a;
      }
    });
    const pIds = Array.from(new Set(Object.values(aMap).map(a => a.projekt)));
    const proj = pIds.length ? sicher(await db.from("commons_projekte").select("id, name, geloescht_am").in("id", pIds)) : [];
    const mit = pIds.length ? sicher(await db.from("commons_projekt_mitglieder").select("projekt, stand").eq("person", ich.id).in("projekt", pIds)) : [];
    const dabei = {};
    (mit || []).forEach(m => {
      if (m.stand === "dabei") {
        dabei[m.projekt] = true;
      }
    });
    const pMap = {};
    (proj || []).forEach(p => {
      if (!p.geloescht_am && dabei[p.id]) {
        pMap[p.id] = p;
      }
    });
    const nm = await namen(Object.values(aMap).map(a => a.von));
    const sichtbar = relevant.filter(z => aMap[z.aufgabe] && pMap[aMap[z.aufgabe].projekt]);
    const erstesFoto = {};
    let fotoFehler = false;
    try {
      const fo = await alleZu(Array.from(new Set(sichtbar.map(z => z.aufgabe))), g => db.from("commons_aufgaben_anhaenge").select("id, aufgabe").in("aufgabe", g).eq("art", "foto").order("id"));
      fo.forEach(x => {
        if (!erstesFoto[x.aufgabe]) {
          erstesFoto[x.aufgabe] = x.id;
        }
      });
    } catch (_e) {
      fotoFehler = true;
    }
    const aufgaben = sichtbar.map(z => {
      const a = aMap[z.aufgabe];
      return {
        zuteilung: z.id,
        aufgabe: a.id,
        projekt: a.projekt,
        projekt_name: pMap[a.projekt].name,
        titel: a.titel,
        buendel_name: a.buendel_name,
        frist: z.frist,
        stand: z.stand,
        erledigt_am: z.erledigt_am,
        von_name: (nm[a.von] || {
          name: ""
        }).name,
        foto: erstesFoto[a.id] || null
      };
    });
    return ok(Object.assign({
      aufgaben: aufgaben
    }, fotoFehler ? {
      foto_fehler: true
    } : {}));
  }
  async function projektAnlegen(ich, b) {
    let programm = null;
    if (b.programm !== void 0 && b.programm !== null) {
      if (!istProgramm(b.programm)) {
        return PROGRAMM_UNBEKANNT();
      }
      programm = b.programm;
    }
    const name = programm && !text(b.name, 80) ? PROGRAMME[programm] : text(b.name, 80);
    if (!name) {
      return fail("Bitte einen Namen für das Projekt.");
    }
    if (await gebremst("proj-neu:" + ich.id, 20, 3600)) {
      return fail("Zu viele neue Projekte auf einmal. Bitte später.", 429);
    }
    if (programm) {
      const platz = await meinPlatz(ich.id, programm);
      if (platz === "fehlt") {
        return RAEUME_NOCH_NICHT();
      }
      if (platz) {
        return SCHON_PLATZ(programm, platz.stand);
      }
    }
    const {data: p, error: error} = await db.from("commons_projekte").insert(Object.assign({
      name: name,
      beschreibung: text(b.beschreibung, 2e3),
      inhaber: ich.id
    }, programm ? {
      programm: programm
    } : {})).select("id, name, beschreibung").maybeSingle();
    if (error || !p) {
      return programm && error && fehltNoch(error) ? RAEUME_NOCH_NICHT() : fail("Das Projekt ließ sich nicht anlegen.", 503);
    }
    const {error: e2} = await db.from("commons_projekt_mitglieder").insert({
      projekt: p.id,
      person: ich.id,
      rolle: "inhaber",
      stand: "dabei",
      eingeladen_von: ich.id,
      antwort_am: new Date(jetzt()).toISOString()
    });
    if (e2) {
      await db.from("commons_projekte").delete().eq("id", p.id);
      if (programm && String(e2.code) === "23505") {
        return SCHON_PLATZ(programm, null);
      }
      return fail("Das Projekt ließ sich nicht anlegen.", 503);
    }
    return ok({
      projekt: programm ? Object.assign({}, p, {
        programm: programm
      }) : p
    });
  }
  async function projektHolen(ich, b) {
    const p = await projektLesen(b.projekt);
    const rolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !rolle) {
      return fail("Dieses Projekt gibt es nicht, oder du bist nicht dabei.", 404);
    }
    const mit = sicher(await db.from("commons_projekt_mitglieder").select("person, rolle, stand, eingeladen_am, antwort_am").eq("projekt", p.id).in("stand", [ "eingeladen", "dabei" ]));
    const auf = sicher(await db.from("commons_aufgaben").select("id, von, titel, beschreibung, frist, buendel, buendel_name, erstellt_am, geloescht_am").eq("projekt", p.id).is("geloescht_am", null).order("frist", {
      ascending: true
    }).order("id").limit(400));
    const aufgaben = (auf || []).filter(a => !a.geloescht_am);
    const aIds = aufgaben.map(a => a.id);
    const zt = await alleZu(aIds, g => db.from("commons_aufgaben_zuteilung").select("id, aufgabe, person, frist, stand, erledigt_am, notiz, punkte_erledigt, verschoben_anzahl").in("aufgabe", g).order("id"));
    const pk = await alleZu(aIds, g => db.from("commons_aufgaben_punkte").select("id, aufgabe, text, reihe").in("aufgabe", g).order("id"));
    const an = await alleZu(aIds, g => db.from("commons_aufgaben_anhaenge").select("id, aufgabe, art, typ, dauer").in("aufgabe", g).order("id"));
    const nm = await namen((mit || []).map(m => m.person).concat(aufgaben.map(a => a.von)));
    const jeA = (liste, k) => {
      const m = {};
      (liste || []).forEach(x => {
        (m[x[k]] = m[x[k]] || []).push(x);
      });
      return m;
    };
    const zJe = jeA(zt || [], "aufgabe"), pJe = jeA(pk || [], "aufgabe"), anJe = jeA(an || [], "aufgabe");
    const vorschau = rolle === "inhaber" && mit043(p) ? nachfolgerVon(mit || [], ich.id) : void 0;
    const raum = istProgramm(p.programm);
    const leitet = raum && darfZuteilen(rolle);
    const anf = leitet ? sicher(await db.from("commons_projekt_mitglieder").select("person, eingeladen_am").eq("projekt", p.id).eq("stand", "angefragt").order("eingeladen_am").order("person").limit(ANFRAGEN_MAX)) || [] : [];
    const nmA = anf.length ? await namen(anf.map(a => a.person)) : {};
    return ok({
      projekt: Object.assign({
        id: p.id,
        name: p.name,
        beschreibung: p.beschreibung,
        inhaber: p.inhaber
      }, raum ? {
        programm: p.programm
      } : {}),
      ...leitet ? {
        anfragen: anf.map(a => ({
          person: a.person,
          name: (nmA[a.person] || {
            name: ""
          }).name || GELOESCHT,
          handle: (nmA[a.person] || {
            handle: ""
          }).handle,
          am: a.eingeladen_am
        }))
      } : {},
      ...vorschau === void 0 ? {} : {
        nachfolger: vorschau ? {
          person: vorschau,
          name: (nm[vorschau] || {
            name: "?"
          }).name
        } : null
      },
      rolle: rolle,
      mitglieder: (mit || []).map(m => ({
        person: m.person,
        name: (nm[m.person] || {
          name: "?"
        }).name,
        handle: (nm[m.person] || {
          handle: ""
        }).handle,
        rolle: m.rolle,
        stand: m.stand
      })).sort((x, y) => (x.stand === y.stand ? 0 : x.stand === "dabei" ? -1 : 1) || x.name.localeCompare(y.name, "de")),
      aufgaben: aufgaben.map(a => ({
        id: a.id,
        titel: a.titel,
        beschreibung: a.beschreibung,
        frist: a.frist,
        buendel: a.buendel,
        buendel_name: a.buendel_name,
        von: a.von,
        von_name: (nm[a.von] || {
          name: ""
        }).name,
        erstellt_am: a.erstellt_am,
        punkte: (pJe[a.id] || []).sort((x, y) => x.reihe - y.reihe).map(x => ({
          id: x.id,
          text: x.text
        })),
        anhaenge: (anJe[a.id] || []).map(x => ({
          id: x.id,
          art: x.art,
          typ: x.typ,
          dauer: x.dauer
        })),
        zuteilungen: (zJe[a.id] || []).map(z => ({
          id: z.id,
          person: z.person,
          name: (nm[z.person] || {
            name: "?"
          }).name,
          frist: z.frist,
          stand: z.stand,
          erledigt_am: z.erledigt_am,
          notiz: z.notiz,
          punkte_erledigt: z.punkte_erledigt || [],
          verschoben: z.verschoben_anzahl
        }))
      }))
    });
  }
  async function projektAendern(ich, b) {
    const p = await projektLesen(b.projekt);
    const rolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !darfZuteilen(rolle)) {
      return fail("Nur Inhaber und Chefs dürfen das Projekt ändern.", 403);
    }
    const patch = {};
    if (b.name !== void 0) {
      const n = text(b.name, 80);
      if (!n) {
        return fail("Der Name darf nicht leer sein.");
      }
      patch.name = n;
    }
    if (b.beschreibung !== void 0) {
      patch.beschreibung = text(b.beschreibung, 2e3);
    }
    if (!Object.keys(patch).length) {
      return ok({
        ok: true
      });
    }
    const {error: error} = await db.from("commons_projekte").update(patch).eq("id", p.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    return ok({
      ok: true
    });
  }
  async function projektLoeschen(ich, b) {
    const p = await projektLesen(b.projekt);
    if (!p || await rolleIn(p.id, ich.id) !== "inhaber") {
      return fail("Nur der Inhaber kann das Projekt löschen.", 403);
    }
    const {error: error} = await db.from("commons_projekte").update({
      geloescht_am: new Date(jetzt()).toISOString()
    }).eq("id", p.id);
    if (error) {
      return fail("Das Projekt ließ sich nicht löschen.", 503);
    }
    const {data: auf} = await db.from("commons_aufgaben").select("id").eq("projekt", p.id);
    const ids = (auf || []).map(a => a.id);
    if (ids.length) {
      await db.from("commons_aufgaben_zuteilung").delete().in("aufgabe", ids).eq("stand", "offen");
    }
    const {data: mit} = await db.from("commons_projekt_mitglieder").select("person").eq("projekt", p.id).in("stand", [ "dabei", "eingeladen" ]);
    for (const m of mit || []) {
      if (m.person !== ich.id) {
        await abh.stups(m.person, {
          t: "projekte"
        });
      }
    }
    return ok({
      ok: true
    });
  }
  async function einladen(ich, b) {
    const p = await projektLesen(b.projekt);
    const meineRolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !darfZuteilen(meineRolle)) {
      return fail("Nur Inhaber und Chefs dürfen einladen.", 403);
    }
    const rolle = b.rolle === "chef" ? "chef" : "mitarbeiter";
    if (rolle === "chef" && meineRolle !== "inhaber") {
      return fail("Nur der Inhaber lädt jemanden als Chef ein.", 403);
    }
    let h = text(b.adresse, 60).toLowerCase().replace(/^@/, "");
    if (h.includes("@")) {
      const teile = h.split("@");
      if (teile[1] !== MAIL_DOMAIN) {
        return fail("Bitte eine COMMONS-Adresse (name@" + MAIL_DOMAIN + ").");
      }
      h = teile[0];
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(h) || h === "commons") {
      return fail("Diese Adresse gibt es so nicht.");
    }
    if (await gebremst("proj-einl:" + ich.id, 40, 3600)) {
      return fail("Zu viele Einladungen auf einmal. Bitte später.", 429);
    }
    const {data: wer} = await db.from("commons_profiles").select("id, name, handle").eq("handle", h).maybeSingle();
    if (!wer) {
      return fail("Kein COMMONS-Konto mit der Adresse " + h + "@" + MAIL_DOMAIN + ".", 404);
    }
    if (wer.id === ich.id) {
      return fail("Du bist schon im Projekt.");
    }
    const alt = await mitgliedschaft(p.id, wer.id);
    if (alt && alt.stand === "dabei") {
      return fail(wer.name + " ist schon dabei.");
    }
    if (alt && alt.stand === "eingeladen" && alt.rolle === "chef" && meineRolle !== "inhaber") {
      return fail(wer.name + " ist schon als Chef eingeladen. Das ändert nur der Inhaber.", 403);
    }
    const raum = istProgramm(p.programm) ? p.programm : null;
    if (raum && alt && alt.stand === "angefragt") {
      return nein(409, wer.name + " hat schon angefragt.", "Eine Anfrage nimmst du an, statt einzuladen; dann ist die Person gleich dabei.", "Oben im Projekt bei den Anfragen auf „Annehmen“ tippen.", "angefragt");
    }
    if (raum) {
      const platz = await meinPlatz(wer.id, raum);
      if (platz && platz !== "fehlt" && platz.projekt !== p.id) {
        return nein(409, "Diese Adresse lässt sich nicht in diesen Raum einladen.", "Je Programm ist jede Person in genau einem Projekt-Raum, und diese Person hat für " + PROGRAMME[raum] + " schon einen Raum, eine Einladung oder eine Anfrage.", "Die Person fragen; sie kann dort austreten oder ablehnen, dann geht es.", "anderer_raum");
      }
    }
    const zeile = {
      rolle: rolle,
      stand: "eingeladen",
      eingeladen_von: ich.id,
      eingeladen_am: new Date(jetzt()).toISOString(),
      antwort_am: null
    };
    const {error: error} = alt ? await db.from("commons_projekt_mitglieder").update(zeile).eq("projekt", p.id).eq("person", wer.id) : await db.from("commons_projekt_mitglieder").insert(Object.assign({
      projekt: p.id,
      person: wer.id
    }, zeile));
    if (error && raum && String(error.code) === "23505" && /commons_programm_einmal/.test(String(error.message || ""))) {
      return nein(409, "Diese Adresse lässt sich nicht in diesen Raum einladen.", "Eben hat diese Person für " + PROGRAMME[raum] + " einen anderen Raum, eine Einladung oder eine Anfrage bekommen.", "Die Person fragen.", "anderer_raum");
    }
    if (error) {
      return fail("Die Einladung ließ sich nicht speichern.", 503);
    }
    const sys = await systemKonto();
    if (sys) {
      await db.from("commons_mails").insert({
        from_user: sys,
        to_user: wer.id,
        to_addr: wer.handle + "@" + MAIL_DOMAIN,
        subject: einzeilig("Einladung ins Projekt „" + einzeilig(p.name) + "“", 200),
        body: ohneCodeZeile(einzeilig(ich.name) + " lädt dich ins Projekt „" + einzeilig(p.name) + "“ ein, als " + (rolle === "chef" ? "Chef" : "Mitarbeiter") + ".\n\nÖffne in COMMONS oben „Projekte“ und tippe dort auf „Annehmen“ oder „Ablehnen“. Erst wenn du annimmst, bist du dabei und siehst die Aufgaben.\n\nDein COMMONS")
      });
    }
    await abh.push(wer.id, {
      t: "aufgabe",
      title: "Einladung: " + p.name,
      body: ich.name + " lädt dich ins Projekt ein.",
      projekt: p.id
    });
    await abh.stups(wer.id, {
      t: "projekte"
    });
    await abh.stups(wer.id, {
      t: "mail"
    });
    return ok({
      ok: true,
      name: wer.name
    });
  }
  async function einladungAntworten(ich, b) {
    const p = await projektLesen(b.projekt);
    const m = p ? await mitgliedschaft(p.id, ich.id) : null;
    if (!p || !m || m.stand !== "eingeladen") {
      return fail("Diese Einladung gibt es nicht mehr.", 404);
    }
    const ja = b.annehmen === true;
    const {data: geaendert, error: error} = await db.from("commons_projekt_mitglieder").update({
      stand: ja ? "dabei" : "abgelehnt",
      antwort_am: new Date(jetzt()).toISOString()
    }).eq("projekt", p.id).eq("person", ich.id).eq("stand", "eingeladen").select("person");
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    if (!geaendert || !geaendert.length) {
      return fail("Diese Einladung gibt es nicht mehr.", 404);
    }
    if (istUuid(m.eingeladen_von) && m.eingeladen_von !== ich.id && await rolleIn(p.id, m.eingeladen_von)) {
      await abh.push(m.eingeladen_von, {
        t: "aufgabe",
        title: p.name,
        body: ich.name + (ja ? " ist jetzt dabei." : " hat die Einladung abgelehnt."),
        projekt: p.id
      });
      await abh.stups(m.eingeladen_von, {
        t: "projekte"
      });
    }
    return ok({
      ok: true,
      dabei: ja
    });
  }
  async function rolleSetzen(ich, b) {
    const p = await projektLesen(b.projekt);
    if (!p || await rolleIn(p.id, ich.id) !== "inhaber") {
      return fail("Nur der Inhaber vergibt Rollen.", 403);
    }
    if (!istUuid(b.person) || b.person === ich.id) {
      return fail("Diese Person geht hier nicht.");
    }
    const rolle = b.rolle === "chef" ? "chef" : b.rolle === "mitarbeiter" ? "mitarbeiter" : "";
    if (!rolle) {
      return fail("Unbekannte Rolle.");
    }
    const m = await mitgliedschaft(p.id, b.person);
    if (!m || m.stand !== "dabei" && m.stand !== "eingeladen" || m.rolle === "inhaber") {
      return fail("Diese Person ist nicht im Projekt.", 404);
    }
    const {error: error} = await db.from("commons_projekt_mitglieder").update({
      rolle: rolle
    }).eq("projekt", p.id).eq("person", b.person);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    await abh.stups(b.person, {
      t: "projekte"
    });
    return ok({
      ok: true
    });
  }
  async function entfernen(ich, b) {
    const p = await projektLesen(b.projekt);
    if (!p || !istUuid(b.person)) {
      return fail("Dieses Projekt gibt es nicht.", 404);
    }
    const meine = await rolleIn(p.id, ich.id);
    const m = await mitgliedschaft(p.id, b.person);
    if (!meine || !m || m.stand !== "dabei" && m.stand !== "eingeladen") {
      return fail("Diese Person ist nicht im Projekt.", 404);
    }
    const selbst = b.person === ich.id;
    const inhaberGeht = selbst && meine === "inhaber";
    if (inhaberGeht && !mit043(p)) {
      return nein(503, "Als Inhaber austreten geht noch nicht.", "Die Nachfolge ist auf dem Server noch nicht eingerichtet; ohne sie bliebe das Projekt ohne Inhaber, und niemand könnte mehr Rollen vergeben.", "Bis dahin Inhaber bleiben oder das Projekt löschen; der Admin richtet die Nachfolge ein.", "nicht_eingerichtet");
    }
    if (!selbst) {
      const darf = meine === "inhaber" ? m.rolle !== "inhaber" : meine === "chef" ? m.rolle === "mitarbeiter" : false;
      if (!darf) {
        return fail("Das darfst du in diesem Projekt nicht.", 403);
      }
    }
    const {data: geaendert, error: error} = await db.from("commons_projekt_mitglieder").update({
      stand: "ausgetreten",
      antwort_am: new Date(jetzt()).toISOString()
    }).eq("projekt", p.id).eq("person", b.person).eq("stand", m.stand).eq("rolle", m.rolle).select("person");
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    if (!geaendert || !geaendert.length) {
      return nein(409, "Inzwischen hat sich im Projekt etwas geändert.", "Die Person ist schon gegangen oder hat eine andere Rolle. Geändert wurde nichts.", "Neu laden und noch einmal versuchen.", "veraltet");
    }
    const {data: auf} = await db.from("commons_aufgaben").select("id").eq("projekt", p.id);
    const ids = (auf || []).map(a => a.id);
    if (ids.length) {
      await db.from("commons_aufgaben_zuteilung").delete().in("aufgabe", ids).eq("person", b.person).eq("stand", "offen");
    }
    try {
      const {data: sl} = await db.from("commons_schnelllisten").select("id").eq("projekt", p.id);
      const slIds = (sl || []).map(x => x.id);
      for (let i = 0; i < slIds.length; i += 100) {
        await db.from("commons_schnellliste_leute").delete().in("liste", slIds.slice(i, i + 100)).eq("person", b.person);
      }
    } catch (_e) {}
    await abh.stups(b.person, {
      t: "projekte"
    });
    if (!inhaberGeht) {
      return ok({
        ok: true
      });
    }
    return ok(Object.assign({
      ok: true
    }, await nachAustritt(p, ich)));
  }
  function handleAus(x) {
    let h = typeof x === "string" ? x.trim().toLowerCase().replace(/^@/, "") : "";
    if (h.length > 60) {
      h = "";
    }
    if (h.includes("@")) {
      const teile = h.split("@");
      if (teile.length !== 2 || teile[1] !== MAIL_DOMAIN) {
        return nein(400, "Bitte eine COMMONS-Adresse.", "Anfragen geht nur an Konten in COMMONS, ihre Adresse endet auf @" + MAIL_DOMAIN + ".", "Nur den Namen eintippen, die Endung ergänzt COMMONS.", "adresse");
      }
      h = teile[0];
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(h) || h === "commons") {
      return nein(400, "Diese Adresse gibt es so nicht.", "Eine COMMONS-Adresse hat 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich.", "Die Adresse prüfen.", "adresse");
    }
    return h;
  }
  async function anfragen(ich, b) {
    if (!istProgramm(b.programm)) {
      return PROGRAMM_UNBEKANNT();
    }
    const programm = b.programm;
    const h = handleAus(b.adresse);
    if (typeof h !== "string") {
      return h;
    }
    if (await gebremst("proj-anfr:" + ich.id, 20, 3600)) {
      return nein(429, "Zu viele Anfragen auf einmal.", "Eine Bremse schützt alle vor einer Flut, auch wenn jemand an dein Gerät käme.", "Bitte etwas später noch einmal.", "gebremst");
    }
    const platz = await meinPlatz(ich.id, programm);
    if (platz === "fehlt") {
      return RAEUME_NOCH_NICHT();
    }
    if (platz) {
      return SCHON_PLATZ(programm, platz.stand);
    }
    const wer = sicher(await db.from("commons_profiles").select("id").eq("handle", h).maybeSingle());
    const ziel = wer && wer.id !== ich.id ? (sicher(await db.from("commons_projekt_mitglieder").select("projekt, rolle").eq("person", wer.id).eq("programm", programm).eq("stand", "dabei").limit(1)) || [])[0] : null;
    const p = ziel && darfZuteilen(ziel.rolle) ? await projektLesen(ziel.projekt) : null;
    if (!p || p.programm !== programm) {
      return KEIN_RAUM(programm);
    }
    if (await gebremst("proj-anfr-an:" + p.id, 30, 86400)) {
      return nein(429, "Zu viele Anfragen an diesen Raum.", "Eine Bremse schützt den Raum vor einer Flut.", "Bitte morgen noch einmal.", "gebremst");
    }
    const alt = sicher(await db.from("commons_projekt_mitglieder").select("stand, eingeladen_von, antwort_am").eq("projekt", p.id).eq("person", ich.id).maybeSingle());
    if (alt && alt.stand === "abgelehnt" && alt.eingeladen_von === ich.id && Date.parse(String(alt.antwort_am || "")) > jetzt() - ANFRAGE_PAUSE_MS) {
      return nein(409, "Deine letzte Anfrage an diesen Raum wurde eben abgelehnt.", "Damit niemand mit Anfragen überhäuft wird, geht eine neue an denselben Raum erst einen Tag später.", "Mit dem Inhaber sprechen oder morgen noch einmal anfragen.", "pause");
    }
    const offen = (sicher(await db.from("commons_projekt_mitglieder").select("person").eq("projekt", p.id).eq("stand", "angefragt")) || []).length;
    if (offen >= ANFRAGEN_MAX) {
      return nein(409, "Dieser Raum hat gerade zu viele offene Anfragen.", "Ein Raum nimmt höchstens " + ANFRAGEN_MAX + " offene Anfragen an, damit ihn niemand zuschütten kann.", "Den Inhaber bitten, die offenen Anfragen zu beantworten.", "voll");
    }
    const zeile = {
      rolle: "mitarbeiter",
      stand: "angefragt",
      eingeladen_von: ich.id,
      eingeladen_am: new Date(jetzt()).toISOString(),
      antwort_am: null
    };
    const r = alt ? await db.from("commons_projekt_mitglieder").update(zeile).eq("projekt", p.id).eq("person", ich.id).in("stand", [ "abgelehnt", "ausgetreten" ]).select("person") : await db.from("commons_projekt_mitglieder").insert(Object.assign({
      projekt: p.id,
      person: ich.id
    }, zeile)).select("person");
    if (r.error) {
      if (String(r.error.code) === "23505") {
        return SCHON_PLATZ(programm, null);
      }
      if (fehltNoch(r.error)) {
        return RAEUME_NOCH_NICHT();
      }
      return nein(503, "Die Anfrage ließ sich gerade nicht speichern.", "Die Datenbank hat nicht geantwortet. Gespeichert wurde nichts.", "Gleich noch einmal versuchen.", "stoerung");
    }
    if (!r.data || !r.data.length) {
      return nein(409, "Inzwischen hat sich etwas geändert.", "Du bist in diesem Raum schon eingeladen oder dabei.", "Neu laden.", "veraltet");
    }
    const leiter = (sicher(await db.from("commons_projekt_mitglieder").select("person, rolle").eq("projekt", p.id).eq("stand", "dabei")) || []).filter(m => darfZuteilen(m.rolle));
    if (!await gebremst("proj-anfr-push:" + p.id, 10, 3600)) {
      for (const l of leiter) {
        await abh.push(l.person, {
          t: "aufgabe",
          title: "Anfrage: " + p.name,
          body: einzeilig(ich.name) + " möchte in deinen Raum für " + PROGRAMME[programm] + ".",
          projekt: p.id
        });
        await abh.stups(l.person, {
          t: "projekte"
        });
      }
      const inh = leiter.filter(l => l.rolle === "inhaber")[0];
      const nm = inh ? await namen([ inh.person ]) : {};
      const sys = inh && nm[inh.person] ? await systemKonto() : null;
      if (sys && inh) {
        await db.from("commons_mails").insert({
          from_user: sys,
          to_user: inh.person,
          to_addr: nm[inh.person].handle + "@" + MAIL_DOMAIN,
          subject: einzeilig("Anfrage für den Raum „" + einzeilig(p.name) + "“", 200),
          body: ohneCodeZeile(einzeilig(ich.name) + " (" + einzeilig(ich.handle, 20) + "@" + MAIL_DOMAIN + ") fragt, ob er in deinen Raum „" + einzeilig(p.name) + "“ für " + PROGRAMME[programm] + " darf, als Mitarbeiter.\n\nÖffne in COMMONS oben „Projekte“ und tippe im Raum bei den Anfragen auf „Annehmen“ oder „Ablehnen“. Erst wenn du oder ein Chef annimmt, ist die Person dabei und sieht die Aufgaben.\n\nDein COMMONS")
        });
        await abh.stups(inh.person, {
          t: "mail"
        });
      }
    } else {
      for (const l of leiter) {
        await abh.stups(l.person, {
          t: "projekte"
        });
      }
    }
    return ok({
      ok: true,
      anfrage: {
        projekt: p.id,
        name: p.name,
        programm: programm
      }
    });
  }
  async function anfrageZurueckziehen(ich, b) {
    if (!istUuid(b.projekt)) {
      return nein(400, "Es fehlt, welche Anfrage.", "Die Anfrage kam ohne gültiges Projekt an. Geändert wurde nichts.", "Die Projekte neu laden.", "form");
    }
    const projekt = String(b.projekt).toLowerCase();
    const {data: geaendert, error: error} = await db.from("commons_projekt_mitglieder").update({
      stand: "ausgetreten",
      antwort_am: new Date(jetzt()).toISOString()
    }).eq("projekt", projekt).eq("person", ich.id).eq("stand", "angefragt").select("person");
    if (error) {
      return nein(503, "Das ging gerade nicht.", "Die Datenbank hat nicht geantwortet. Geändert wurde nichts.", "Gleich noch einmal versuchen.", "stoerung");
    }
    if (!geaendert || !geaendert.length) {
      return nein(404, "Diese Anfrage gibt es nicht mehr.", "Sie wurde schon beantwortet oder zurückgezogen.", "Die Projekte neu laden.", "nicht_da");
    }
    try {
      for (const m of sicher(await db.from("commons_projekt_mitglieder").select("person, rolle").eq("projekt", projekt).eq("stand", "dabei")) || []) {
        if (darfZuteilen(m.rolle)) {
          await abh.stups(m.person, {
            t: "projekte"
          });
        }
      }
    } catch (_e) {}
    return ok({
      ok: true
    });
  }
  async function anfrageAntworten(ich, b) {
    const p = await projektLesen(b.projekt);
    const rolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !darfZuteilen(rolle)) {
      return ANFRAGE_WEG();
    }
    if (!istUuid(b.person) || typeof b.annehmen !== "boolean") {
      return nein(400, "Die Anfrage kam nicht in der vereinbarten Form an.", "Es fehlt, wessen Anfrage, oder ob angenommen wird. Geändert wurde nichts.", "Die Projekte neu laden.", "form");
    }
    const person = String(b.person).toLowerCase();
    const ja = b.annehmen;
    const m = await mitgliedschaft(p.id, person);
    if (!m || m.stand !== "angefragt") {
      return ANFRAGE_WEG();
    }
    if (await gebremst("proj-anfr-antw:" + ich.id, 60, 3600)) {
      return nein(429, "Zu viele Antworten auf einmal.", "Eine Bremse schützt alle vor einer Flut.", "Bitte etwas später noch einmal.", "gebremst");
    }
    const wer = sicher(await db.from("commons_profiles").select("id, name, handle, verified, is_admin").eq("id", person).maybeSingle());
    if (!wer) {
      return ANFRAGE_WEG();
    }
    if (ja && wer.verified !== true && wer.is_admin !== true) {
      return nein(409, "Diese Anfrage lässt sich gerade nicht annehmen.", "In Projekte kommen nur Konten, die der Admin freigeschaltet hat.", "Die Person fragen, ob ihr COMMONS-Konto fertig eingerichtet ist, oder die Anfrage ablehnen.", "nicht_frei");
    }
    const {data: geaendert, error: error} = await db.from("commons_projekt_mitglieder").update({
      stand: ja ? "dabei" : "abgelehnt",
      antwort_am: new Date(jetzt()).toISOString()
    }).eq("projekt", p.id).eq("person", person).eq("stand", "angefragt").select("person");
    if (error) {
      return nein(503, "Das ging gerade nicht.", "Die Datenbank hat nicht geantwortet. Geändert wurde nichts.", "Gleich noch einmal versuchen.", "stoerung");
    }
    if (!geaendert || !geaendert.length) {
      return ANFRAGE_WEG();
    }
    await abh.push(person, {
      t: "aufgabe",
      title: p.name,
      body: ja ? "Deine Anfrage ist angenommen. Du bist jetzt dabei." : "Deine Anfrage wurde abgelehnt.",
      projekt: p.id
    });
    await abh.stups(person, {
      t: "projekte"
    });
    try {
      const sys = await systemKonto();
      if (sys && wer.handle) {
        await db.from("commons_mails").insert({
          from_user: sys,
          to_user: person,
          to_addr: wer.handle + "@" + MAIL_DOMAIN,
          subject: einzeilig((ja ? "Angenommen: Raum „" : "Abgelehnt: Raum „") + einzeilig(p.name) + "“", 200),
          body: ohneCodeZeile(ja ? "Deine Anfrage für den Raum „" + einzeilig(p.name) + "“ ist angenommen. Du bist jetzt als Mitarbeiter dabei und siehst die Aufgaben.\n\nÖffne in COMMONS oben „Projekte“.\n\nDein COMMONS" : "Deine Anfrage für den Raum „" + einzeilig(p.name) + "“ wurde abgelehnt. Du kannst einen eigenen Raum anlegen oder ab morgen noch einmal anfragen.\n\nDein COMMONS")
        });
        await abh.stups(person, {
          t: "mail"
        });
      }
    } catch (_e) {}
    try {
      for (const q of await dabeiVon(p.id)) {
        if (q !== ich.id) {
          await abh.stups(q, {
            t: "projekte"
          });
        }
      }
    } catch (_e) {}
    return ok({
      ok: true,
      dabei: ja
    });
  }
  async function inhaberMelden(neu, p, anlass, ausser) {
    try {
      await abh.push(neu, {
        t: "aufgabe",
        title: "Du bist jetzt Inhaber: " + p.name,
        body: anlass,
        projekt: p.id
      });
      const nm = await namen([ neu ]);
      const sys = await systemKonto();
      const h = nm[neu] ? nm[neu].handle : "";
      if (sys && h) {
        await db.from("commons_mails").insert({
          from_user: sys,
          to_user: neu,
          to_addr: h + "@" + MAIL_DOMAIN,
          subject: einzeilig("Du bist jetzt Inhaber von „" + einzeilig(p.name) + "“", 200),
          body: ohneCodeZeile(einzeilig(anlass, 600) + "\n\nAls Inhaber vergibst du die Rollen, lädst Chefs ein und kannst das Projekt löschen. Willst du das nicht, übergib es in COMMONS unter „Projekte“ an einen Chef, oder tritt aus; dann folgt der Nächste nach derselben Regel.\n\nDein COMMONS")
        });
        await abh.stups(neu, {
          t: "mail"
        });
      }
    } catch (_e) {}
    try {
      for (const q of await dabeiVon(p.id)) {
        if (q !== ausser) {
          await abh.stups(q, {
            t: "projekte"
          });
        }
      }
    } catch (_e) {}
  }
  async function nachAustritt(p, ich) {
    let jetztP = null;
    try {
      const {data: data, error: error} = await db.from("commons_projekte").select("*").eq("id", p.id).maybeSingle();
      if (!error) {
        jetztP = data;
      }
    } catch (_e) {
      jetztP = null;
    }
    if (!jetztP || jetztP.inhaber === ich.id) {
      return {
        nachfolger: null,
        nachfolge_unbekannt: true,
        satz: "Du bist ausgetreten. Wer jetzt Inhaber ist, ließ sich gerade nicht lesen; der neue Inhaber bekommt trotzdem Bescheid."
      };
    }
    if (jetztP.archiviert_am || !istUuid(jetztP.inhaber)) {
      return {
        nachfolger: null,
        archiviert: true,
        satz: "Du warst als Letzter dabei. Das Projekt ist jetzt archiviert: gelöscht wird nichts, aber sehen kann es niemand mehr."
      };
    }
    const neu = String(jetztP.inhaber);
    let meins = false;
    try {
      const {data: data, error: error} = await db.from("commons_projekte").update({
        nachfolge_gemeldet_am: new Date(jetzt()).toISOString()
      }).eq("id", p.id).is("nachfolge_gemeldet_am", null).select("id");
      meins = !error && !!data && data.length > 0;
    } catch (_e) {
      meins = false;
    }
    if (meins) {
      await inhaberMelden(neu, p, einzeilig(ich.name) + " ist aus dem Projekt „" + einzeilig(p.name) + "“ ausgetreten. " + NACHFOLGE_REGEL, ich.id);
    } else {
      try {
        for (const q of await dabeiVon(p.id)) {
          await abh.stups(q, {
            t: "projekte"
          });
        }
      } catch (_e) {}
    }
    const nm = await namen([ neu ]);
    const name = (nm[neu] || {
      name: ""
    }).name || "?";
    return {
      nachfolger: {
        person: neu,
        name: name
      },
      satz: name + " ist jetzt Inhaber des Projekts."
    };
  }
  async function inhaberUebergeben(ich, b) {
    const p = await projektLesen(b.projekt);
    const rolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !rolle) {
      return NICHT_DA();
    }
    if (rolle !== "inhaber") {
      return nein(403, "Übergeben kann nur der Inhaber.", "Die Rolle Inhaber gibt nur ab, wer sie hat.", "Den Inhaber darum bitten.", "keine_rechte");
    }
    if (!istUuid(b.person)) {
      return nein(400, "Es fehlt, an wen übergeben wird.", "Die Anfrage kam ohne gültige Person an. Geändert wurde nichts.", "Neu laden und einen Chef auswählen.", "form");
    }
    const an = String(b.person).toLowerCase();
    if (an === ich.id) {
      return nein(400, "Du bist schon Inhaber.", "Übergeben geht nur an eine andere Person.", "Einen Chef auswählen.", "form");
    }
    if (!mit043(p)) {
      return NOCH_NICHT2("Das Übergeben");
    }
    if (await gebremst("proj-uebergabe:" + ich.id, 20, 3600)) {
      return nein(429, "Zu viele Übergaben auf einmal.", "Eine Bremse schützt das Projekt vor einem Hin und Her, auch wenn jemand an dein Gerät käme.", "Bitte etwas später noch einmal.", "gebremst");
    }
    const {error: error} = await db.rpc("commons_inhaber_uebergeben", {
      p_art: "projekt",
      p_id: p.id,
      p_von: ich.id,
      p_an: an
    });
    if (error) {
      const k = String(error.message || "");
      const s = Object.prototype.hasOwnProperty.call(UEBERGABE_SAETZE, k) ? UEBERGABE_SAETZE[k] : null;
      if (s) {
        return nein(s[0], s[1], s[2], s[3], k);
      }
      if (fehltNoch(error)) {
        return NOCH_NICHT2("Das Übergeben");
      }
      return nein(503, "Das Übergeben ging gerade nicht.", "Die Datenbank hat nicht geantwortet. Geändert wurde nichts: du bist weiter Inhaber.", "Gleich noch einmal versuchen.", "stoerung");
    }
    await inhaberMelden(an, p, einzeilig(ich.name) + " hat dir das Projekt „" + einzeilig(p.name) + "“ übergeben. Du bist jetzt Inhaber, " + einzeilig(ich.name) + " ist Chef.", ich.id);
    const nm = await namen([ an ]);
    return ok({
      ok: true,
      inhaber: {
        person: an,
        name: (nm[an] || {
          name: ""
        }).name || "?"
      }
    });
  }
  async function nachfolgeTakt() {
    const ab = new Date(jetzt() - NACHFOLGE_MELDEN_MS).toISOString();
    const roh = sicher(await db.from("commons_projekte").select("id").is("nachfolge_gemeldet_am", null).gte("nachfolge_am", ab).order("nachfolge_am").limit(200)) || [];
    if (!roh.length) {
      return 0;
    }
    const {data: meins, error: error} = await db.from("commons_projekte").update({
      nachfolge_gemeldet_am: new Date(jetzt()).toISOString()
    }).in("id", roh.map(x => x.id)).is("nachfolge_gemeldet_am", null).select("*");
    if (error) {
      throw new Error("merken");
    }
    let n = 0;
    for (const p of meins || []) {
      if (p.geloescht_am || p.archiviert_am || !istUuid(p.inhaber)) {
        continue;
      }
      await inhaberMelden(p.inhaber, p, "Der bisherige Inhaber des Projekts „" + einzeilig(p.name) + "“ ist nicht mehr dabei. " + NACHFOLGE_REGEL, null);
      n++;
    }
    return n;
  }
  async function aufgabenAnlegen(ich, b) {
    const p = await projektLesen(b.projekt);
    if (!p || !darfZuteilen(await rolleIn(p.id, ich.id))) {
      return fail("Nur Inhaber und Chefs dürfen Aufgaben geben.", 403);
    }
    const frist = fristLesen(b.frist);
    if (!frist) {
      return fail("Bitte eine Deadline in der Zukunft.");
    }
    const roh = Array.isArray(b.aufgaben) ? b.aufgaben : [];
    if (!roh.length || roh.length > MAX_AUFGABEN_JE_AUFTRAG) {
      return fail("Eine bis " + MAX_AUFGABEN_JE_AUFTRAG + " Aufgaben auf einmal.");
    }
    const {data: mit} = await db.from("commons_projekt_mitglieder").select("person").eq("projekt", p.id).eq("stand", "dabei");
    const dabei = new Set((mit || []).map(m => m.person));
    let fuer;
    if (b.fuer === "alle") {
      fuer = Array.from(dabei).filter(x => x !== ich.id);
    } else {
      fuer = Array.from(new Set((Array.isArray(b.fuer) ? b.fuer : []).filter(istUuid)));
    }
    if (!fuer.length) {
      return fail("Bitte mindestens eine Person, die dabei ist.");
    }
    if (fuer.some(x => !dabei.has(x))) {
      return fail("Aufgaben gehen nur an Leute, die im Projekt dabei sind.");
    }
    const posten = [];
    for (const r of roh) {
      const titel2 = text(r && r.titel, 200);
      if (!titel2) {
        return fail("Jede Aufgabe braucht einen Titel.");
      }
      const punkte = (Array.isArray(r.punkte) ? r.punkte : []).map(x => text(x, 300)).filter(Boolean);
      if (punkte.length > MAX_PUNKTE) {
        return fail("Höchstens " + MAX_PUNKTE + " Punkte in einer Checkliste.");
      }
      const an = anhaengePruefen(r.anhaenge);
      if (!an.ok) {
        return fail(an.meldung);
      }
      posten.push({
        titel: titel2,
        beschreibung: text(r.beschreibung, 4e3),
        punkte: punkte,
        anhaenge: an.liste
      });
    }
    if (await gebremst("proj-aufg:" + ich.id, 120, 3600)) {
      return fail("Zu viele Aufgaben auf einmal. Bitte später.", 429);
    }
    const buendelName = text(b.buendel_name, 80);
    const buendel = posten.length > 1 || buendelName ? crypto.randomUUID() : null;
    const neue = [];
    const zurueck = async meldung => {
      if (neue.length) {
        try {
          await db.from("commons_aufgaben").delete().in("id", neue);
        } catch (_e) {}
      }
      return fail(meldung, 503);
    };
    for (const po of posten) {
      const {data: a, error: error} = await db.from("commons_aufgaben").insert({
        projekt: p.id,
        von: ich.id,
        titel: po.titel,
        beschreibung: po.beschreibung,
        frist: frist.iso,
        buendel: buendel,
        buendel_name: buendel ? buendelName || null : null
      }).select("id").maybeSingle();
      if (error || !a) {
        return await zurueck("Die Aufgabe ließ sich nicht speichern.");
      }
      neue.push(a.id);
      if (po.punkte.length) {
        const {error: e1} = await db.from("commons_aufgaben_punkte").insert(po.punkte.map((t, i) => ({
          aufgabe: a.id,
          text: t,
          reihe: i
        })));
        if (e1) {
          return await zurueck("Die Checkliste ließ sich nicht speichern.");
        }
      }
      for (const x of po.anhaenge) {
        const {error: e2} = await db.from("commons_aufgaben_anhaenge").insert(Object.assign({
          aufgabe: a.id
        }, x));
        if (e2) {
          return await zurueck("Ein Anhang ließ sich nicht speichern.");
        }
      }
      const {error: e3} = await db.from("commons_aufgaben_zuteilung").insert(fuer.map(person => ({
        aufgabe: a.id,
        person: person,
        frist: frist.iso
      })));
      if (e3) {
        return await zurueck("Die Zuteilung ließ sich nicht speichern.");
      }
    }
    const titel = posten.length === 1 ? posten[0].titel : posten.length + " Aufgaben" + (buendelName ? " („" + buendelName + "“)" : "");
    const sysP = fuer.some(x => x !== ich.id) ? await systemKonto() : null;
    const handles = {};
    if (sysP) {
      const {data: hs} = await db.from("commons_profiles").select("id, handle").in("id", fuer.filter(x => x !== ich.id));
      (hs || []).forEach(r => {
        if (typeof r.handle === "string") {
          handles[r.id] = r.handle;
        }
      });
    }
    const liste = posten.slice(0, 20).map(po => "- " + einzeilig(po.titel)).join("\n") + (posten.length > 20 ? "\n- und " + (posten.length - 20) + " weitere" : "");
    for (const person of fuer) {
      if (person === ich.id) {
        continue;
      }
      await abh.push(person, {
        t: "aufgabe",
        title: "Neu in " + p.name + ": " + titel,
        body: "Von " + ich.name + " · bis " + wann(frist.iso),
        projekt: p.id
      });
      await abh.stups(person, {
        t: "projekte"
      });
      if (sysP && handles[person]) {
        try {
          await db.from("commons_mails").insert({
            from_user: sysP,
            to_user: person,
            to_addr: handles[person] + "@" + MAIL_DOMAIN,
            subject: einzeilig("Neue Aufgabe in „" + einzeilig(p.name) + "“: " + einzeilig(titel), 200),
            body: ohneCodeZeile(einzeilig(ich.name) + " hat dir im Projekt „" + einzeilig(p.name) + "“ " + (posten.length === 1 ? "eine Aufgabe" : posten.length + " Aufgaben") + " gegeben, fällig bis " + wann(frist.iso) + ":\n\n" + liste + "\n\nÖffne in COMMONS oben „Projekte“ und hake sie dort ab, sobald sie erledigt ist.\n\nDein COMMONS")
          });
          await abh.stups(person, {
            t: "mail"
          });
        } catch (_e) {}
      }
    }
    return ok({
      ok: true,
      aufgaben: neue
    });
  }
  async function aufgabeAendern(ich, b) {
    const a = await aufgabeMitProjekt(b.aufgabe);
    if (!a) {
      return fail("Diese Aufgabe gibt es nicht mehr.", 404);
    }
    const rolle = await rolleIn(a.projekt.id, ich.id);
    if (!rolle || !darfZuteilen(rolle)) {
      return fail("Nur Inhaber und Chefs dürfen Aufgaben ändern.", 403);
    }
    const patch = {
      geaendert_am: new Date(jetzt()).toISOString()
    };
    if (b.titel !== void 0) {
      const t = text(b.titel, 200);
      if (!t) {
        return fail("Der Titel darf nicht leer sein.");
      }
      patch.titel = t;
    }
    if (b.beschreibung !== void 0) {
      patch.beschreibung = text(b.beschreibung, 4e3);
    }
    let neueFrist = null;
    if (b.frist !== void 0) {
      neueFrist = fristLesen(b.frist);
      if (!neueFrist) {
        return fail("Bitte eine Deadline in der Zukunft.");
      }
      patch.frist = neueFrist.iso;
    }
    const {error: error} = await db.from("commons_aufgaben").update(patch).eq("id", a.aufgabe.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    if (neueFrist) {
      await db.from("commons_aufgaben_zuteilung").update({
        frist: neueFrist.iso,
        erinnert_am: null,
        geaendert_am: new Date(jetzt()).toISOString()
      }).eq("aufgabe", a.aufgabe.id).eq("stand", "offen");
    }
    return ok({
      ok: true
    });
  }
  async function aufgabeLoeschen(ich, b) {
    const a = await aufgabeMitProjekt(b.aufgabe);
    if (!a) {
      return fail("Diese Aufgabe gibt es nicht mehr.", 404);
    }
    const rolle = await rolleIn(a.projekt.id, ich.id);
    if (!rolle || !(rolle === "inhaber" || a.aufgabe.von === ich.id && darfZuteilen(rolle))) {
      return fail("Nur der Inhaber und wer sie gegeben hat (als Chef), dürfen sie löschen.", 403);
    }
    const {error: error} = await db.from("commons_aufgaben").update({
      geloescht_am: new Date(jetzt()).toISOString()
    }).eq("id", a.aufgabe.id);
    if (error) {
      return fail("Die Aufgabe ließ sich nicht löschen.", 503);
    }
    await db.from("commons_aufgaben_zuteilung").delete().eq("aufgabe", a.aufgabe.id).eq("stand", "offen");
    return ok({
      ok: true
    });
  }
  async function anhangHolen(ich, b) {
    if (!istUuid(b.anhang)) {
      return fail("Diesen Anhang gibt es nicht.", 404);
    }
    const {data: x} = await db.from("commons_aufgaben_anhaenge").select("id, aufgabe, art, typ, daten, dauer").eq("id", b.anhang).maybeSingle();
    const a = x ? await aufgabeMitProjekt(x.aufgabe) : null;
    if (!x || !a || !await rolleIn(a.projekt.id, ich.id)) {
      return fail("Diesen Anhang gibt es nicht.", 404);
    }
    return ok({
      art: x.art,
      typ: x.typ,
      daten: x.daten,
      dauer: x.dauer
    });
  }
  async function erledigen(ich, b, ja) {
    const z = await zuteilungLesen(b.zuteilung);
    if (!z || z.z.person !== ich.id || !await rolleIn(z.projekt.id, ich.id)) {
      return fail("Diese Aufgabe ist nicht dir zugeteilt.", 403);
    }
    const stamp = new Date(jetzt()).toISOString();
    const patch = ja ? {
      stand: "erledigt",
      erledigt_am: stamp,
      notiz: text(b.notiz, 2e3),
      geaendert_am: stamp
    } : {
      stand: "offen",
      erledigt_am: null,
      geaendert_am: stamp,
      erinnert_am: Date.parse(z.z.frist) > jetzt() + 36e5 ? null : z.z.erinnert_am
    };
    const {error: error} = await db.from("commons_aufgaben_zuteilung").update(patch).eq("id", z.z.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    if (ja && istUuid(z.aufgabe.von) && z.aufgabe.von !== ich.id && await rolleIn(z.projekt.id, z.aufgabe.von)) {
      const notiz = text(b.notiz, 2e3);
      await abh.push(z.aufgabe.von, {
        t: "aufgabe",
        title: "Erledigt: " + z.aufgabe.titel,
        body: ich.name + " hat die Aufgabe erledigt" + (notiz ? " · Notiz: " + notiz.slice(0, 120) : "") + ".",
        projekt: z.projekt.id
      });
      await abh.stups(z.aufgabe.von, {
        t: "projekte"
      });
    }
    return ok({
      ok: true
    });
  }
  async function punktHaken(ich, b) {
    const z = await zuteilungLesen(b.zuteilung);
    if (!z || z.z.person !== ich.id || !await rolleIn(z.projekt.id, ich.id)) {
      return fail("Diese Aufgabe ist nicht dir zugeteilt.", 403);
    }
    if (!istUuid(b.punkt)) {
      return fail("Diesen Punkt gibt es nicht.", 404);
    }
    const {data: pk} = await db.from("commons_aufgaben_punkte").select("id, aufgabe").eq("id", b.punkt).maybeSingle();
    if (!pk || pk.aufgabe !== z.aufgabe.id) {
      return fail("Diesen Punkt gibt es nicht.", 404);
    }
    const set = new Set(z.z.punkte_erledigt || []);
    if (b.an === true) {
      set.add(pk.id);
    } else {
      set.delete(pk.id);
    }
    const {error: error} = await db.from("commons_aufgaben_zuteilung").update({
      punkte_erledigt: Array.from(set),
      geaendert_am: new Date(jetzt()).toISOString()
    }).eq("id", z.z.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    return ok({
      ok: true,
      punkte_erledigt: Array.from(set)
    });
  }
  async function fristVerschieben(ich, b) {
    const z = await zuteilungLesen(b.zuteilung);
    if (!z) {
      return fail("Diese Aufgabe gibt es nicht mehr.", 404);
    }
    const rolle = await rolleIn(z.projekt.id, ich.id);
    const selbst = z.z.person === ich.id;
    if (!rolle || !(selbst || darfZuteilen(rolle))) {
      return fail("Verschieben darf, wem die Aufgabe gehört, oder ein Chef.", 403);
    }
    if (z.z.stand !== "offen") {
      return fail("Die Aufgabe ist schon erledigt.");
    }
    const frist = fristLesen(b.frist);
    if (!frist) {
      return fail("Bitte eine neue Deadline in der Zukunft.");
    }
    const stamp = new Date(jetzt()).toISOString();
    const {error: error} = await db.from("commons_aufgaben_zuteilung").update({
      frist: frist.iso,
      erinnert_am: null,
      geaendert_am: stamp,
      verschoben_anzahl: (z.z.verschoben_anzahl || 0) + (selbst ? 1 : 0)
    }).eq("id", z.z.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    const an = selbst ? z.aufgabe.von : z.z.person;
    if (istUuid(an) && an !== ich.id && await rolleIn(z.projekt.id, an)) {
      await abh.push(an, {
        t: "aufgabe",
        title: "Verschoben: " + z.aufgabe.titel,
        body: ich.name + " hat die Deadline auf " + wann(frist.iso) + " gelegt.",
        projekt: z.projekt.id
      });
      await abh.stups(an, {
        t: "projekte"
      });
    }
    return ok({
      ok: true,
      frist: frist.iso
    });
  }
  async function dabeiVon(projekt) {
    const mit = sicher(await db.from("commons_projekt_mitglieder").select("person").eq("projekt", projekt).eq("stand", "dabei"));
    return (mit || []).map(m => m.person);
  }
  async function auswahlVon(liste) {
    if (liste.fuer !== "auswahl") {
      return [];
    }
    const r = sicher(await db.from("commons_schnellliste_leute").select("person").eq("liste", liste.id).limit(SCHNELL_MAX_LEUTE * 2));
    return (r || []).map(x => x.person);
  }
  async function schnellKontext(listeId, ich) {
    if (!istUuid(listeId)) {
      return null;
    }
    const {data: l, error: error} = await db.from("commons_schnelllisten").select("id, projekt, von, name, fuer, ich_mit, push_am").eq("id", listeId).maybeSingle();
    if (error) {
      throw new Error("lesen");
    }
    if (!l) {
      return null;
    }
    const p = await projektLesen(l.projekt);
    const rolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !rolle) {
      return null;
    }
    const auswahl = await auswahlVon(l);
    if (!sieht(l, ich.id, () => true, x => auswahl.includes(x))) {
      return null;
    }
    return {
      liste: l,
      projekt: p,
      rolle: rolle,
      auswahl: auswahl
    };
  }
  let m056 = null, m056Bis = 0;
  async function mit056() {
    if (m056 !== null && m056Bis > jetzt()) {
      return m056;
    }
    try {
      const r = await db.from("commons_schnell_punkte").select("wiederholung").limit(1);
      m056 = !r.error;
    } catch (_e) {
      m056 = false;
    }
    m056Bis = jetzt() + 3e5;
    return m056;
  }
  async function punktSpalten(basis) {
    return await mit056() ? basis + ", wiederholung" : basis;
  }
  function wiederholungLesen(roh) {
    if (roh === void 0 || roh === null || roh === "" || roh === 0) {
      return {
        meldung: "",
        wert: null
      };
    }
    if (roh === 1 || roh === 2 || roh === 7) {
      return {
        meldung: "",
        wert: roh
      };
    }
    return {
      meldung: "Wiederholen geht jeden Tag, jeden zweiten Tag oder jede Woche.",
      wert: null
    };
  }
  const NOCH_NICHT2 = "Wiederholen kommt mit dem nächsten Update.";
  async function schnellWiederholen() {
    if (!await mit056()) {
      return 0;
    }
    const alle = sicher(await db.from("commons_schnell_punkte").select("id, faellig, mit_uhrzeit, vorlauf_min, wiederholung").gt("wiederholung", 0).lte("faellig", new Date(jetzt()).toISOString()).order("faellig").limit(1e3)) || [];
    const heute = wienTeile(jetzt()).tag;
    let n = 0;
    for (const x of alle) {
      const w = wienTeile(Date.parse(x.faellig));
      const abstand = Math.round((Date.parse(heute + "T12:00:00Z") - Date.parse(w.tag + "T12:00:00Z")) / 864e5);
      if (!(x.wiederholung > 0) || abstand < x.wiederholung) {
        continue;
      }
      const d = new Date(w.tag + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + Math.floor(abstand / x.wiederholung) * x.wiederholung);
      const f = faelligLesen({
        tag: d.toISOString().slice(0, 10),
        zeit: x.mit_uhrzeit ? w.zeit : "",
        vorlauf: x.vorlauf_min === null ? "keine" : x.vorlauf_min
      });
      if (f.meldung || !f.faellig) {
        continue;
      }
      const {error: e1} = await db.from("commons_schnell_erledigt").delete().eq("punkt", x.id);
      if (e1) {
        continue;
      }
      const {error: e2} = await db.from("commons_schnell_punkte").update({
        faellig: f.faellig,
        erinnern_ab: f.ab,
        erinnert_am: null
      }).eq("id", x.id).eq("faellig", x.faellig);
      if (!e2) {
        n++;
      }
    }
    return n;
  }
  async function schnellPunktLesen(punktId, ich) {
    if (!istUuid(punktId)) {
      return null;
    }
    const {data: data, error: error} = await db.from("commons_schnell_punkte").select(await punktSpalten("id, liste, von, text, faellig, mit_uhrzeit, vorlauf_min, erinnern_ab, erinnert_am")).eq("id", punktId).maybeSingle();
    if (error) {
      throw new Error("lesen");
    }
    if (!data) {
      return null;
    }
    const k = await schnellKontext(data.liste, ich);
    return k ? {
      punkt: data,
      k: k
    } : null;
  }
  function darfListeAendern(k, ich) {
    return k.liste.von === ich.id || darfZuteilen(k.rolle);
  }
  function darfPunktAendern(punkt, k, ich) {
    return punkt.von === ich.id || k.liste.von === ich.id;
  }
  function leutePruefen(roh, dabei, ohne) {
    if (roh === void 0 || roh === null) {
      return {
        meldung: "",
        leute: []
      };
    }
    if (!Array.isArray(roh)) {
      return {
        meldung: "Die Auswahl der Personen ist so nicht lesbar.",
        leute: []
      };
    }
    if (roh.some(x => !istUuid(x))) {
      return {
        meldung: "Diese Person gibt es so nicht.",
        leute: []
      };
    }
    const leute = Array.from(new Set(roh.map(x => x.toLowerCase()))).filter(x => x !== ohne);
    if (leute.length > SCHNELL_MAX_LEUTE) {
      return {
        meldung: "Höchstens " + SCHNELL_MAX_LEUTE + " Personen je Liste.",
        leute: []
      };
    }
    const d = new Set(dabei);
    if (leute.some(x => !d.has(x))) {
      return {
        meldung: "Listen gehen nur an Leute, die im Projekt dabei sind.",
        leute: []
      };
    }
    return {
      meldung: "",
      leute: leute
    };
  }
  function ichMitLesen(roh, fuer, standard) {
    if (roh !== void 0 && typeof roh !== "boolean") {
      return {
        meldung: "„Ich mache auch mit“ ist so nicht lesbar (nur ja oder nein).",
        wert: standard
      };
    }
    if (fuer === "ich") {
      if (roh === false) {
        return {
          meldung: "Eine Liste „Nur ich“ hakst du immer selbst ab.",
          wert: true
        };
      }
      return {
        meldung: "",
        wert: true
      };
    }
    return {
      meldung: "",
      wert: roh === void 0 ? standard : roh
    };
  }
  function faelligLesen(b) {
    const nein2 = meldung => ({
      meldung: meldung,
      faellig: null,
      mit: false,
      vorlauf: null,
      ab: null
    });
    const tag = eingabe(b.tag, 10), zeit = eingabe(b.zeit, 5);
    if (tag === null || tag && !TAG_FORM.test(tag)) {
      return nein2("Das Datum ist so nicht lesbar.");
    }
    if (zeit === null || zeit && !ZEIT_FORM.test(zeit)) {
      return nein2("Die Uhrzeit ist so nicht lesbar.");
    }
    if (!tag) {
      if (zeit) {
        return nein2("Zur Uhrzeit fehlt der Tag.");
      }
      return nein2("");
    }
    const ms = ausWien(tag, zeit || SCHNELL_NUR_TAG_UHR);
    if (ms === null) {
      return nein2("Diesen Tag gibt es nicht.");
    }
    if (ms < jetzt() - 366 * 864e5 || ms > jetzt() + 2 * 366 * 864e5) {
      return nein2("Das Datum liegt zu weit weg.");
    }
    let vorlauf;
    const v = b.vorlauf;
    if (v === void 0 || v === "") {
      vorlauf = SCHNELL_VORLAUF_STANDARD;
    } else if (v === null || v === "keine") {
      vorlauf = null;
    } else {
      const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : NaN;
      if (!SCHNELL_VORLAUF.includes(n)) {
        return nein2("Diese Erinnerung gibt es nicht.");
      }
      vorlauf = n;
    }
    let ab = null;
    if (vorlauf !== null && ms > jetzt()) {
      ab = vorlauf === 1440 ? ausWien(vortag(tag), zeit || SCHNELL_NUR_TAG_UHR) : ms - vorlauf * 6e4;
      if (ab === null || ab < jetzt()) {
        ab = ms;
      }
    }
    return {
      meldung: "",
      faellig: new Date(ms).toISOString(),
      mit: !!zeit,
      vorlauf: vorlauf,
      ab: ab === null ? null : new Date(ab).toISOString()
    };
  }
  function punktAus(x) {
    const w = x.faellig ? wienTeile(Date.parse(x.faellig)) : null;
    return {
      id: x.id,
      text: x.text,
      faellig: x.faellig || null,
      mit_uhrzeit: !!x.mit_uhrzeit,
      tag: w ? w.tag : null,
      zeit: w && x.mit_uhrzeit ? w.zeit : null,
      vorlauf: x.faellig ? x.vorlauf_min === null || x.vorlauf_min === void 0 ? "keine" : x.vorlauf_min : null,
      wiederholung: x.wiederholung || null
    };
  }
  function wannPunkt(x) {
    if (!x.faellig) {
      return "";
    }
    const d = new Date(x.faellig);
    return TAG.format(d) + (x.mit_uhrzeit ? " " + UHR.format(d) : "");
  }
  async function stupsAlle(personen, ausser) {
    for (const p of personen) {
      if (p !== ausser) {
        await abh.stups(p, {
          t: "projekte"
        });
      }
    }
  }
  async function schnellListen(ich, b) {
    const p = await projektLesen(b.projekt);
    const rolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !rolle) {
      return fail("Dieses Projekt gibt es nicht, oder du bist nicht dabei.", 404);
    }
    const dabei = await dabeiVon(p.id);
    const dSet = new Set(dabei);
    const listen = sicher(await db.from("commons_schnelllisten").select("id, projekt, von, name, fuer, ich_mit, erstellt_am").eq("projekt", p.id).order("erstellt_am", {
      ascending: true
    }).order("id").limit(SCHNELL_MAX_LISTEN * 4)) || [];
    const auswahlIds = listen.filter(l => l.fuer === "auswahl").map(l => l.id);
    const leute = await alleZu(auswahlIds, g => db.from("commons_schnellliste_leute").select("liste, person").in("liste", g).order("liste").order("person"));
    const auswahlJe = {};
    leute.forEach(x => {
      (auswahlJe[x.liste] = auswahlJe[x.liste] || []).push(x.person);
    });
    const meine = listen.filter(l => sieht(l, ich.id, x => dSet.has(x), x => (auswahlJe[l.id] || []).includes(x)));
    const spalten = await punktSpalten("id, liste, von, text, faellig, mit_uhrzeit, vorlauf_min, erstellt_am");
    const kannWiederholen = await mit056();
    const punkte = await alleZu(meine.map(l => l.id), g => db.from("commons_schnell_punkte").select(spalten).in("liste", g).order("id"));
    const haken = await alleZu(punkte.map(x => x.id), g => db.from("commons_schnell_erledigt").select("punkt, person").in("punkt", g).order("punkt").order("person"));
    const erlJe = {};
    haken.forEach(x => {
      (erlJe[x.punkt] = erlJe[x.punkt] || []).push(x.person);
    });
    const erlListe = {};
    meine.forEach(l => {
      erlListe[l.id] = erlediger(l, dabei, auswahlJe[l.id] || []);
    });
    const nm = await namen(meine.map(l => l.von).concat(leute.map(x => x.person), punkte.map(x => x.von), haken.map(x => x.person), meine.filter(l => erlListe[l.id].length === 1).map(l => erlListe[l.id][0])));
    const name = id => (nm[id] || {
      name: "?"
    }).name;
    const punkteJe = {};
    punkte.forEach(x => {
      (punkteJe[x.liste] = punkteJe[x.liste] || []).push(x);
    });
    return ok({
      projekt: p.id,
      kann_wiederholen: kannWiederholen,
      listen: meine.map(l => {
        const empf = empfaenger(l, dabei, auswahlJe[l.id] || []);
        const erl = erlListe[l.id];
        const eSet = new Set(erl);
        const kontext = {
          liste: l,
          rolle: rolle
        };
        return {
          id: l.id,
          name: l.name,
          fuer: l.fuer,
          von: l.von,
          von_name: l.von ? name(l.von) : "",
          erstellt_am: l.erstellt_am,
          leute: (auswahlJe[l.id] || []).filter(x => dSet.has(x)).map(x => ({
            person: x,
            name: name(x)
          })),
          empfaenger: empf.length,
          ich_mit: ichMit(l),
          erlediger_zahl: erl.length,
          ich_muss: eSet.has(ich.id),
          erlediger_eine: erl.length === 1 ? {
            person: erl[0],
            name: name(erl[0])
          } : null,
          darf_aendern: darfListeAendern(kontext, ich),
          punkte: (punkteJe[l.id] || []).sort((x, y) => x.erstellt_am < y.erstellt_am ? -1 : x.erstellt_am > y.erstellt_am ? 1 : 0).map(x => {
            const fertig = (erlJe[x.id] || []).filter(q => eSet.has(q));
            return Object.assign(punktAus(x), {
              von: x.von,
              von_name: x.von ? name(x.von) : "",
              erstellt_am: x.erstellt_am,
              erledigt_ich: fertig.includes(ich.id),
              erledigt_alle: erl.length > 0 && fertig.length === erl.length,
              erledigt: fertig.map(q => ({
                person: q,
                name: name(q)
              })),
              darf_aendern: darfPunktAendern(x, kontext, ich)
            });
          })
        };
      })
    });
  }
  async function schnellListeAnlegen(ich, b) {
    const p = await projektLesen(b.projekt);
    const rolle = p ? await rolleIn(p.id, ich.id) : null;
    if (!p || !rolle) {
      return fail("Listen legt an, wer im Projekt dabei ist.", 403);
    }
    const name = eingabe(b.name, 80);
    if (name === null) {
      return fail("Der Name ist zu lang (höchstens 80 Zeichen).");
    }
    if (!name) {
      return fail("Bitte einen Namen für die Liste.");
    }
    const fuer = SCHNELL_FUER.includes(b.fuer) ? b.fuer : "";
    if (!fuer) {
      return fail("Für wen ist die Liste? Nur ich, alle oder eine Auswahl.");
    }
    const im = ichMitLesen(b.ich_mit, fuer, false);
    if (im.meldung) {
      return fail(im.meldung);
    }
    const dabei = await dabeiVon(p.id);
    const lp = leutePruefen(fuer === "auswahl" ? b.leute : null, dabei, ich.id);
    if (lp.meldung) {
      return fail(lp.meldung);
    }
    if (fuer === "auswahl" && !lp.leute.length) {
      return fail("Bitte mindestens eine Person wählen.");
    }
    const schon = sicher(await db.from("commons_schnelllisten").select("id").eq("projekt", p.id).limit(SCHNELL_MAX_LISTEN + 1)) || [];
    if (schon.length >= SCHNELL_MAX_LISTEN) {
      return fail("Höchstens " + SCHNELL_MAX_LISTEN + " Listen je Projekt.");
    }
    if (await gebremst("schnell-liste:" + ich.id, 60, 3600)) {
      return fail("Zu viele neue Listen auf einmal. Bitte später.", 429);
    }
    const stamp = new Date(jetzt()).toISOString();
    const {data: l, error: error} = await db.from("commons_schnelllisten").insert({
      projekt: p.id,
      von: ich.id,
      name: name,
      fuer: fuer,
      ich_mit: im.wert,
      erstellt_am: stamp,
      geaendert_am: stamp
    }).select("id, fuer, von, ich_mit").maybeSingle();
    if (error || !l) {
      return fail("Die Liste ließ sich nicht anlegen.", 503);
    }
    if (lp.leute.length) {
      const {error: e2} = await db.from("commons_schnellliste_leute").insert(lp.leute.map(person => ({
        liste: l.id,
        person: person
      })));
      if (e2) {
        await db.from("commons_schnelllisten").delete().eq("id", l.id);
        return fail("Die Liste ließ sich nicht anlegen.", 503);
      }
    }
    await stupsAlle(empfaenger(l, dabei, lp.leute), ich.id);
    return ok({
      liste: {
        id: l.id
      }
    });
  }
  async function schnellListeAendern(ich, b) {
    const k = await schnellKontext(b.liste, ich);
    if (!k) {
      return fail("Diese Liste gibt es nicht, oder du siehst sie nicht.", 404);
    }
    if (!darfListeAendern(k, ich)) {
      return fail("Ändern dürfen nur, wer die Liste angelegt hat, der Inhaber und Chefs.", 403);
    }
    const patch = {};
    if (b.name !== void 0) {
      const n = eingabe(b.name, 80);
      if (n === null) {
        return fail("Der Name ist zu lang (höchstens 80 Zeichen).");
      }
      if (!n) {
        return fail("Der Name darf nicht leer sein.");
      }
      patch.name = n;
    }
    let fuer = k.liste.fuer;
    if (b.fuer !== void 0) {
      if (!SCHNELL_FUER.includes(b.fuer)) {
        return fail("Für wen ist die Liste? Nur ich, alle oder eine Auswahl.");
      }
      fuer = b.fuer;
      patch.fuer = fuer;
    }
    const bisher = ichMit(k.liste);
    const im = ichMitLesen(b.ich_mit, fuer, k.liste.fuer === "ich" ? false : bisher);
    if (im.meldung) {
      return fail(im.meldung);
    }
    if (im.wert !== bisher || k.liste.ich_mit === false && fuer === "ich") {
      patch.ich_mit = im.wert;
    }
    const dabei = await dabeiVon(k.projekt.id);
    let neueLeute = null;
    if (fuer === "auswahl" && (b.leute !== void 0 || k.liste.fuer !== "auswahl")) {
      const lp = leutePruefen(b.leute !== void 0 ? b.leute : [], dabei, k.liste.von || "");
      if (lp.meldung) {
        return fail(lp.meldung);
      }
      if (!lp.leute.length) {
        return fail("Bitte mindestens eine Person wählen.");
      }
      neueLeute = lp.leute;
    } else if (fuer !== "auswahl" && k.liste.fuer === "auswahl") {
      neueLeute = [];
    }
    if (!Object.keys(patch).length && neueLeute === null) {
      return ok({
        ok: true
      });
    }
    patch.geaendert_am = new Date(jetzt()).toISOString();
    const vorher = empfaenger(k.liste, dabei, k.auswahl);
    const {error: error} = await db.from("commons_schnelllisten").update(patch).eq("id", k.liste.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    if (neueLeute !== null) {
      const {error: e1} = await db.from("commons_schnellliste_leute").delete().eq("liste", k.liste.id);
      if (e1) {
        return fail("Die Auswahl ließ sich nicht speichern.", 503);
      }
      if (neueLeute.length) {
        const {error: e2} = await db.from("commons_schnellliste_leute").insert(neueLeute.map(person => ({
          liste: k.liste.id,
          person: person
        })));
        if (e2) {
          return fail("Die Auswahl ließ sich nicht speichern.", 503);
        }
      }
    }
    const nachher = empfaenger(Object.assign({}, k.liste, {
      fuer: fuer
    }), dabei, neueLeute !== null ? neueLeute : k.auswahl);
    await stupsAlle(Array.from(new Set(vorher.concat(nachher))), ich.id);
    return ok({
      ok: true
    });
  }
  async function schnellListeLoeschen(ich, b) {
    const k = await schnellKontext(b.liste, ich);
    if (!k) {
      return fail("Diese Liste gibt es nicht, oder du siehst sie nicht.", 404);
    }
    if (!darfListeAendern(k, ich)) {
      return fail("Löschen dürfen nur, wer die Liste angelegt hat, der Inhaber und Chefs.", 403);
    }
    const dabei = await dabeiVon(k.projekt.id);
    const {error: error} = await db.from("commons_schnelllisten").delete().eq("id", k.liste.id);
    if (error) {
      return fail("Die Liste ließ sich nicht löschen.", 503);
    }
    await stupsAlle(empfaenger(k.liste, dabei, k.auswahl), ich.id);
    return ok({
      ok: true
    });
  }
  async function schnellPunktAnlegen(ich, b) {
    const k = await schnellKontext(b.liste, ich);
    if (!k) {
      return fail("Diese Liste gibt es nicht, oder du siehst sie nicht.", 404);
    }
    const t = eingabe(b.text, 300);
    if (t === null) {
      return fail("Der Text ist zu lang (höchstens 300 Zeichen).");
    }
    if (!t) {
      return fail("Bitte etwas eintragen.");
    }
    const wh = wiederholungLesen(b.wiederholung);
    if (wh.meldung) {
      return fail(wh.meldung);
    }
    if (wh.wert && !await mit056()) {
      return fail(NOCH_NICHT2, 503);
    }
    const f = faelligLesen(wh.wert && !b.tag ? Object.assign({}, b, {
      tag: wienTeile(jetzt()).tag
    }) : b);
    if (f.meldung) {
      return fail(f.meldung);
    }
    const schon = sicher(await db.from("commons_schnell_punkte").select("id").eq("liste", k.liste.id).limit(SCHNELL_MAX_PUNKTE + 1)) || [];
    if (schon.length >= SCHNELL_MAX_PUNKTE) {
      return fail("Diese Liste ist voll (höchstens " + SCHNELL_MAX_PUNKTE + " Punkte). Bitte Erledigtes löschen.");
    }
    if (await gebremst("schnell-punkt:" + ich.id, 300, 3600)) {
      return fail("Zu viele Punkte auf einmal. Bitte später.", 429);
    }
    const stamp = new Date(jetzt()).toISOString();
    const {data: neu, error: error} = await db.from("commons_schnell_punkte").insert({
      liste: k.liste.id,
      von: ich.id,
      text: t,
      faellig: f.faellig,
      mit_uhrzeit: f.mit,
      vorlauf_min: f.vorlauf,
      erinnern_ab: f.ab,
      erstellt_am: stamp,
      geaendert_am: stamp,
      ...wh.wert ? {
        wiederholung: wh.wert
      } : {}
    }).select("id").maybeSingle();
    if (error || !neu) {
      return fail("Der Punkt ließ sich nicht speichern.", 503);
    }
    const dabei = await dabeiVon(k.projekt.id);
    const andere = empfaenger(k.liste, dabei, k.auswahl).filter(x => x !== ich.id);
    const pushAn = erlediger(k.liste, dabei, k.auswahl).filter(x => x !== ich.id);
    if (andere.length) {
      const grenze = new Date(jetzt() - SCHNELL_PUSH_PAUSE_MS).toISOString();
      const {data: frei} = pushAn.length ? await db.from("commons_schnelllisten").update({
        push_am: stamp
      }).eq("id", k.liste.id).or('push_am.is.null,push_am.lte."' + grenze + '"').select("id") : {
        data: null
      };
      if (frei && frei.length && !await gebremst("schnell-push:" + k.projekt.id + ":" + ich.id, SCHNELL_PUSH_JE_PROJEKT, SCHNELL_PUSH_FENSTER_S)) {
        const wann0 = wannPunkt({
          faellig: f.faellig,
          mit_uhrzeit: f.mit
        });
        for (const person of pushAn) {
          await abh.push(person, {
            t: "schnell",
            title: k.liste.name + " · " + k.projekt.name,
            body: ich.name + ": " + t.slice(0, 120) + (wann0 ? " · " + wann0 : ""),
            projekt: k.projekt.id,
            liste: k.liste.id
          });
        }
      }
      await stupsAlle(andere, ich.id);
    }
    return ok({
      punkt: {
        id: neu.id
      }
    });
  }
  async function schnellPunktAendern(ich, b) {
    const x = await schnellPunktLesen(b.punkt, ich);
    if (!x) {
      return fail("Diesen Punkt gibt es nicht, oder du siehst ihn nicht.", 404);
    }
    if (!darfPunktAendern(x.punkt, x.k, ich)) {
      return fail("Ändern dürfen nur, wer den Punkt eingetragen hat, und wer die Liste angelegt hat.", 403);
    }
    const patch = {};
    if (b.text !== void 0) {
      const t = eingabe(b.text, 300);
      if (t === null) {
        return fail("Der Text ist zu lang (höchstens 300 Zeichen).");
      }
      if (!t) {
        return fail("Der Text darf nicht leer sein.");
      }
      patch.text = t;
    }
    if (b.tag !== void 0 || b.zeit !== void 0 || b.vorlauf !== void 0) {
      const f = faelligLesen(b);
      if (f.meldung) {
        return fail(f.meldung);
      }
      const alt = x.punkt;
      const gleich = (a, c) => (a ? Date.parse(String(a)) : null) === (c ? Date.parse(String(c)) : null);
      const altVorlauf = alt.vorlauf_min === void 0 ? null : alt.vorlauf_min;
      if (!gleich(alt.faellig, f.faellig) || altVorlauf !== f.vorlauf) {
        Object.assign(patch, {
          faellig: f.faellig,
          mit_uhrzeit: f.mit,
          vorlauf_min: f.vorlauf,
          erinnern_ab: f.ab,
          erinnert_am: null
        });
      } else if (!!alt.mit_uhrzeit !== f.mit) {
        patch.mit_uhrzeit = f.mit;
      }
    }
    const wiederNeu = b.wiederholung === void 0 ? {
      meldung: "",
      wert: x.punkt.wiederholung || null
    } : wiederholungLesen(b.wiederholung);
    if (wiederNeu.meldung) {
      return fail(wiederNeu.meldung);
    }
    if (wiederNeu.wert !== (x.punkt.wiederholung || null)) {
      if (!await mit056()) {
        return fail(NOCH_NICHT2, 503);
      }
      patch.wiederholung = wiederNeu.wert;
    }
    if (wiederNeu.wert && !(patch.faellig !== void 0 ? patch.faellig : x.punkt.faellig)) {
      const f = faelligLesen({
        tag: wienTeile(jetzt()).tag,
        zeit: "",
        vorlauf: b.vorlauf
      });
      if (f.meldung) {
        return fail(f.meldung);
      }
      Object.assign(patch, {
        faellig: f.faellig,
        mit_uhrzeit: f.mit,
        vorlauf_min: f.vorlauf,
        erinnern_ab: f.ab,
        erinnert_am: null
      });
    }
    if (!Object.keys(patch).length) {
      return ok({
        ok: true
      });
    }
    patch.geaendert_am = new Date(jetzt()).toISOString();
    const {error: error} = await db.from("commons_schnell_punkte").update(patch).eq("id", x.punkt.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    await stupsAlle(empfaenger(x.k.liste, await dabeiVon(x.k.projekt.id), x.k.auswahl), ich.id);
    return ok({
      ok: true
    });
  }
  async function schnellPunktLoeschen(ich, b) {
    const x = await schnellPunktLesen(b.punkt, ich);
    if (!x) {
      return fail("Diesen Punkt gibt es nicht, oder du siehst ihn nicht.", 404);
    }
    if (!darfPunktAendern(x.punkt, x.k, ich)) {
      return fail("Löschen dürfen nur, wer den Punkt eingetragen hat, und wer die Liste angelegt hat.", 403);
    }
    const {error: error} = await db.from("commons_schnell_punkte").delete().eq("id", x.punkt.id);
    if (error) {
      return fail("Der Punkt ließ sich nicht löschen.", 503);
    }
    await stupsAlle(empfaenger(x.k.liste, await dabeiVon(x.k.projekt.id), x.k.auswahl), ich.id);
    return ok({
      ok: true
    });
  }
  async function schnellErledigt(ich, b) {
    if (typeof b.an !== "boolean") {
      return fail("Abhaken oder nicht? (an fehlt)");
    }
    const x = await schnellPunktLesen(b.punkt, ich);
    if (!x) {
      return fail("Diesen Punkt gibt es nicht, oder du siehst ihn nicht.", 404);
    }
    if (!mussAbhaken(x.k.liste, ich.id, () => true, p => x.k.auswahl.includes(p))) {
      return fail("Diese Liste hast du verteilt: abhaken tun die anderen. Wenn du selbst mitmachen willst, schalte in der Liste „Ich mache auch mit“ ein.");
    }
    const {error: error} = b.an ? await db.from("commons_schnell_erledigt").upsert({
      punkt: x.punkt.id,
      person: ich.id,
      am: new Date(jetzt()).toISOString()
    }, {
      onConflict: "punkt,person",
      ignoreDuplicates: true
    }) : await db.from("commons_schnell_erledigt").delete().eq("punkt", x.punkt.id).eq("person", ich.id);
    if (error) {
      return fail("Das ließ sich nicht speichern.", 503);
    }
    await stupsAlle(empfaenger(x.k.liste, await dabeiVon(x.k.projekt.id), x.k.auswahl), ich.id);
    return ok({
      ok: true,
      an: b.an
    });
  }
  async function schnellErledigteWeg(ich, b) {
    const k = await schnellKontext(b.liste, ich);
    if (!k) {
      return fail("Diese Liste gibt es nicht, oder du siehst sie nicht.", 404);
    }
    if (!darfListeAendern(k, ich)) {
      return fail("Erledigtes entfernen dürfen nur, wer die Liste angelegt hat, der Inhaber und Chefs.", 403);
    }
    const dabei = await dabeiVon(k.projekt.id);
    const empf = erlediger(k.liste, dabei, k.auswahl);
    if (!empf.length) {
      return ok({
        ok: true,
        entfernt: 0
      });
    }
    const punkte = sicher(await db.from("commons_schnell_punkte").select(await punktSpalten("id")).eq("liste", k.liste.id).order("id").limit(SCHNELL_MAX_PUNKTE * 2)) || [];
    const erl = await alleZu(punkte.map(x => x.id), g => db.from("commons_schnell_erledigt").select("punkt, person").in("punkt", g).order("punkt").order("person"));
    const je = {};
    erl.forEach(x => {
      (je[x.punkt] = je[x.punkt] || new Set).add(x.person);
    });
    const weg = punkte.filter(x => !x.wiederholung && empf.every(q => je[x.id] && je[x.id].has(q))).map(x => x.id);
    for (let i = 0; i < weg.length; i += 100) {
      const {error: error} = await db.from("commons_schnell_punkte").delete().in("id", weg.slice(i, i + 100)).eq("liste", k.liste.id);
      if (error) {
        return fail("Das Erledigte ließ sich nicht entfernen.", 503);
      }
    }
    if (weg.length) {
      await stupsAlle(empfaenger(k.liste, dabei, k.auswahl), ich.id);
    }
    return ok({
      ok: true,
      entfernt: weg.length
    });
  }
  async function meineSchnell(ich) {
    const leer = {
      schnell: [],
      verteilt: [],
      listen: [],
      projekte: []
    };
    const mit = sicher(await db.from("commons_projekt_mitglieder").select("projekt").eq("person", ich.id).eq("stand", "dabei")) || [];
    const pIds = mit.map(m => m.projekt);
    if (!pIds.length) {
      return leer;
    }
    const proj = sicher(await db.from("commons_projekte").select("id, name, geloescht_am").in("id", pIds)) || [];
    const pMap = {};
    proj.forEach(p => {
      if (!p.geloescht_am) {
        pMap[p.id] = p;
      }
    });
    const mitglieder = await alleZu(Object.keys(pMap), g => db.from("commons_projekt_mitglieder").select("projekt, person").in("projekt", g).eq("stand", "dabei").order("projekt").order("person"));
    const dabeiJe = {};
    mitglieder.forEach(m => {
      (dabeiJe[m.projekt] = dabeiJe[m.projekt] || []).push(m.person);
    });
    const nmLeute = await namen(mitglieder.map(m => m.person));
    const projekte = Object.keys(pMap).map(id => ({
      id: id,
      name: pMap[id].name,
      leute: (dabeiJe[id] || []).map(q => ({
        person: q,
        name: (nmLeute[q] || {
          name: "?"
        }).name,
        handle: (nmLeute[q] || {
          handle: ""
        }).handle
      })).sort((x, y) => x.name.localeCompare(y.name, "de") || (x.person < y.person ? -1 : 1))
    })).sort((x, y) => x.name.localeCompare(y.name, "de") || (x.id < y.id ? -1 : 1));
    const listen = await alleZu(Object.keys(pMap), g => db.from("commons_schnelllisten").select("id, projekt, von, name, fuer, ich_mit").in("projekt", g).order("id"));
    if (!listen.length) {
      return Object.assign({}, leer, {
        projekte: projekte
      });
    }
    const meineAuswahl = new Set((sicher(await db.from("commons_schnellliste_leute").select("liste").eq("person", ich.id).limit(5e3)) || []).map(x => x.liste));
    const inMeiner = l => x => x === ich.id && meineAuswahl.has(l.id);
    const sichtbar = listen.filter(l => sieht(l, ich.id, () => true, inMeiner(l)));
    const muss = new Set(sichtbar.filter(l => mussAbhaken(l, ich.id, () => true, inMeiner(l))).map(l => l.id));
    const lMap = {};
    sichtbar.forEach(l => {
      lMap[l.id] = l;
    });
    const leute = await alleZu(sichtbar.filter(l => l.fuer === "auswahl").map(l => l.id), g => db.from("commons_schnellliste_leute").select("liste, person").in("liste", g).order("liste").order("person"));
    const auswahlJe = {};
    leute.forEach(x => {
      (auswahlJe[x.liste] = auswahlJe[x.liste] || []).push(x.person);
    });
    const ziele = sichtbar.map(l => ({
      id: l.id,
      name: l.name,
      fuer: l.fuer,
      projekt: l.projekt,
      projekt_name: pMap[l.projekt].name,
      eigen: !!l.von && l.von === ich.id,
      ich_mit: ichMit(l),
      leute: l.fuer === "auswahl" ? (auswahlJe[l.id] || []).filter(q => (dabeiJe[l.projekt] || []).includes(q)) : []
    })).sort((x, y) => x.projekt_name.localeCompare(y.projekt_name, "de") || x.name.localeCompare(y.name, "de") || (x.id < y.id ? -1 : 1));
    const punkte = await alleZu(sichtbar.map(l => l.id), g => db.from("commons_schnell_punkte").select("id, liste, text, faellig, mit_uhrzeit, vorlauf_min, erstellt_am").in("liste", g).order("id"));
    const nachFaellig = (x, y) => {
      if (x.faellig && y.faellig) {
        return x.faellig < y.faellig ? -1 : x.faellig > y.faellig ? 1 : 0;
      }
      if (x.faellig || y.faellig) {
        return x.faellig ? -1 : 1;
      }
      return x.erstellt_am < y.erstellt_am ? -1 : x.erstellt_am > y.erstellt_am ? 1 : 0;
    };
    const dazu = x => {
      const l = lMap[x.liste];
      return {
        punkt: x.id,
        liste: l.id,
        liste_name: l.name,
        fuer: l.fuer,
        projekt: l.projekt,
        projekt_name: pMap[l.projekt].name
      };
    };
    const eigene = punkte.filter(x => muss.has(x.liste));
    const erl = await alleZu(eigene.map(x => x.id), g => db.from("commons_schnell_erledigt").select("punkt").in("punkt", g).eq("person", ich.id).order("punkt"));
    const fertig = new Set(erl.map(x => x.punkt));
    const schnell = eigene.filter(x => !fertig.has(x.id)).sort(nachFaellig).slice(0, SCHNELL_MAX_MEINE).map(x => Object.assign(punktAus(x), dazu(x)));
    const vListen = sichtbar.filter(l => !muss.has(l.id));
    const vIds = new Set(vListen.map(l => l.id));
    const vPunkte = punkte.filter(x => vIds.has(x.liste));
    if (!vPunkte.length) {
      return {
        schnell: schnell,
        verteilt: [],
        listen: ziele,
        projekte: projekte
      };
    }
    const erlListe = {};
    vListen.forEach(l => {
      erlListe[l.id] = erlediger(l, dabeiJe[l.projekt] || [], auswahlJe[l.id] || []);
    });
    const haken = await alleZu(vPunkte.map(x => x.id), g => db.from("commons_schnell_erledigt").select("punkt, person, am").in("punkt", g).order("punkt").order("person"));
    const hakenJe = {};
    haken.forEach(x => {
      (hakenJe[x.punkt] = hakenJe[x.punkt] || []).push(x);
    });
    const grenze = jetzt() - SCHNELL_VERTEILT_FERTIG_MS;
    const stand = vPunkte.map(x => {
      const erlS = erlListe[x.liste];
      const eSet = new Set(erlS);
      const f = (hakenJe[x.id] || []).filter(h => eSet.has(h.person));
      const alle = erlS.length > 0 && f.length === erlS.length;
      const am = alle ? f.reduce((m, h) => String(h.am) > m ? String(h.am) : m, "") : "";
      return {
        x: x,
        erlS: erlS,
        f: f,
        alle: alle,
        am: am
      };
    }).filter(s => s.alle ? Date.parse(s.am) >= grenze : s.erlS.length > 0 || Date.parse(s.x.erstellt_am) >= grenze);
    const offenV = stand.filter(s => !s.alle).sort((a, c) => nachFaellig(a.x, c.x));
    const fertigV = stand.filter(s => s.alle).sort((a, c) => a.am > c.am ? -1 : a.am < c.am ? 1 : 0);
    const gewaehlt = offenV.concat(fertigV).slice(0, SCHNELL_MAX_VERTEILT);
    const nm = await namen(gewaehlt.reduce((ids, s) => ids.concat(s.f.map(h => h.person), s.erlS.length === 1 ? [ s.erlS[0] ] : []), []));
    const name = id => (nm[id] || {
      name: "?"
    }).name;
    const verteilt = gewaehlt.map(s => Object.assign(punktAus(s.x), dazu(s.x), {
      erledigt_zahl: s.f.length,
      erlediger_zahl: s.erlS.length,
      erledigt: s.f.map(h => ({
        person: h.person,
        name: name(h.person)
      })),
      erledigt_alle: s.alle,
      fertig_am: s.alle ? s.am : null,
      eine: s.erlS.length === 1 ? {
        person: s.erlS[0],
        name: name(s.erlS[0]),
        erledigt: s.f.length === 1
      } : null
    }));
    return {
      schnell: schnell,
      verteilt: verteilt,
      listen: ziele,
      projekte: projekte
    };
  }
  async function schnellTakt() {
    const jetztIso = new Date(jetzt()).toISOString();
    const vonIso = new Date(jetzt() - SCHNELL_NACHLAUF_MS).toISOString();
    const faellig = sicher(await db.from("commons_schnell_punkte").select("id, liste, text, faellig, mit_uhrzeit").is("erinnert_am", null).lte("erinnern_ab", jetztIso).gt("erinnern_ab", vonIso).order("erinnern_ab").limit(500));
    if (!faellig || !faellig.length) {
      return {
        erinnert: 0,
        personen: 0
      };
    }
    const listen = await alleZu(Array.from(new Set(faellig.map(x => x.liste))), g => db.from("commons_schnelllisten").select("id, projekt, von, name, fuer, ich_mit").in("id", g).order("id"));
    const lMap = {};
    listen.forEach(l => {
      lMap[l.id] = l;
    });
    const pIds = Array.from(new Set(listen.map(l => l.projekt)));
    const proj = pIds.length ? sicher(await db.from("commons_projekte").select("id, name, geloescht_am").in("id", pIds)) : [];
    const pMap = {};
    (proj || []).forEach(p => {
      if (!p.geloescht_am) {
        pMap[p.id] = p;
      }
    });
    const mit = await alleZu(Object.keys(pMap), g => db.from("commons_projekt_mitglieder").select("projekt, person").in("projekt", g).eq("stand", "dabei").order("projekt").order("person"));
    const dabeiJe = {};
    mit.forEach(m => {
      (dabeiJe[m.projekt] = dabeiJe[m.projekt] || []).push(m.person);
    });
    const leute = await alleZu(listen.filter(l => l.fuer === "auswahl").map(l => l.id), g => db.from("commons_schnellliste_leute").select("liste, person").in("liste", g).order("liste").order("person"));
    const auswahlJe = {};
    leute.forEach(x => {
      (auswahlJe[x.liste] = auswahlJe[x.liste] || []).push(x.person);
    });
    const erl = await alleZu(faellig.map(x => x.id), g => db.from("commons_schnell_erledigt").select("punkt, person").in("punkt", g).order("punkt").order("person"));
    const fertig = new Set(erl.map(x => x.punkt + "|" + x.person));
    const meins = new Set;
    let merkFehler = false;
    const alleIds = faellig.map(x => x.id);
    for (let i = 0; i < alleIds.length; i += 100) {
      const {data: markiert, error: mErr} = await db.from("commons_schnell_punkte").update({
        erinnert_am: jetztIso
      }).in("id", alleIds.slice(i, i + 100)).is("erinnert_am", null).select("id");
      if (mErr) {
        merkFehler = true;
        break;
      }
      (markiert || []).forEach(x => meins.add(x.id));
    }
    const jePerson = {};
    faellig.forEach(x => {
      const l = lMap[x.liste];
      if (!meins.has(x.id) || !l || !pMap[l.projekt]) {
        return;
      }
      erlediger(l, dabeiJe[l.projekt] || [], auswahlJe[l.id] || []).forEach(person => {
        if (fertig.has(x.id + "|" + person)) {
          return;
        }
        (jePerson[person] = jePerson[person] || []).push({
          x: x,
          l: l,
          p: pMap[l.projekt]
        });
      });
    });
    let n = 0;
    for (const person of Object.keys(jePerson)) {
      const liste = jePerson[person].sort((a, c) => a.x.faellig < c.x.faellig ? -1 : 1);
      const zeilen = liste.slice(0, 3).map(e => e.x.text + " (" + e.l.name + ") " + wannPunkt(e.x));
      await abh.push(person, {
        t: "schnell",
        title: liste.length === 1 ? "Erinnerung: " + liste[0].x.text.slice(0, 80) : liste.length + " Punkte bald fällig",
        body: zeilen.join(" · ") + (liste.length > 3 ? " · und " + (liste.length - 3) + " weitere" : ""),
        projekt: liste[0].p.id,
        liste: liste[0].l.id
      });
      await abh.stups(person, {
        t: "projekte"
      });
      n += liste.length;
    }
    if (merkFehler) {
      throw new Error("merken");
    }
    return {
      erinnert: n,
      personen: Object.keys(jePerson).length
    };
  }
  async function takt() {
    const a = await aufgabenTakt();
    let s;
    let wieder = {};
    try {
      const w = await schnellWiederholen();
      if (w) {
        wieder = {
          wiederholt: w
        };
      }
    } catch (_e) {
      wieder = {
        wiederholt_fehler: true
      };
    }
    try {
      const x = await schnellTakt();
      s = {
        schnell: x.erinnert,
        schnell_personen: x.personen
      };
    } catch (_e) {
      s = {
        schnell: 0,
        schnell_fehler: true
      };
    }
    let n;
    try {
      n = {
        projekt_nachfolge: await nachfolgeTakt()
      };
    } catch (_e) {
      n = {
        projekt_nachfolge: 0,
        projekt_nachfolge_fehler: true
      };
    }
    return Object.assign({}, a, wieder, s, n);
  }
  async function aufgabenTakt() {
    const jetztIso = new Date(jetzt()).toISOString();
    const bisIso = new Date(jetzt() + 36e5).toISOString();
    const faellig = sicher(await db.from("commons_aufgaben_zuteilung").select("id, aufgabe, person, frist").eq("stand", "offen").is("erinnert_am", null).gt("frist", jetztIso).lte("frist", bisIso).order("frist").limit(500));
    if (!faellig || !faellig.length) {
      return {
        erinnert: 0,
        personen: 0
      };
    }
    const auf = await alleZu(Array.from(new Set(faellig.map(z => z.aufgabe))), g => db.from("commons_aufgaben").select("id, projekt, titel, geloescht_am").in("id", g).order("id"));
    const aMap = {};
    (auf || []).forEach(a => {
      if (!a.geloescht_am) {
        aMap[a.id] = a;
      }
    });
    const pIds = Array.from(new Set(Object.values(aMap).map(a => a.projekt)));
    const proj = pIds.length ? sicher(await db.from("commons_projekte").select("id, name, geloescht_am").in("id", pIds)) : [];
    const pMap = {};
    (proj || []).forEach(p => {
      if (!p.geloescht_am) {
        pMap[p.id] = p;
      }
    });
    const mit = pIds.length ? sicher(await db.from("commons_projekt_mitglieder").select("projekt, person").in("projekt", pIds).eq("stand", "dabei")) : [];
    const dabei = new Set((mit || []).map(m => m.projekt + "|" + m.person));
    const jePerson = {};
    const gemerkt = [];
    faellig.forEach(z => {
      const a = aMap[z.aufgabe];
      gemerkt.push(z.id);
      if (!a || !pMap[a.projekt] || !dabei.has(a.projekt + "|" + z.person)) {
        return;
      }
      (jePerson[z.person] = jePerson[z.person] || []).push({
        z: z,
        a: a,
        p: pMap[a.projekt]
      });
    });
    const meins = new Set;
    if (gemerkt.length) {
      const {data: markiert, error: mErr} = await db.from("commons_aufgaben_zuteilung").update({
        erinnert_am: jetztIso
      }).in("id", gemerkt).is("erinnert_am", null).select("id");
      if (mErr) {
        throw new Error("merken");
      }
      (markiert || []).forEach(x => meins.add(x.id));
    }
    let n = 0;
    for (const person of Object.keys(jePerson)) {
      const liste = jePerson[person].filter(x => meins.has(x.z.id)).sort((x, y) => x.z.frist < y.z.frist ? -1 : 1);
      if (!liste.length) {
        delete jePerson[person];
        continue;
      }
      const {data: alleOffen} = await db.from("commons_aufgaben_zuteilung").select("frist").eq("person", person).eq("stand", "offen");
      const gesamt = (alleOffen || []).length;
      const ueber = (alleOffen || []).filter(z => z.frist <= jetztIso).length;
      const zeilen = liste.slice(0, 3).map(x => x.a.titel + " (" + x.p.name + ") bis " + UHR.format(new Date(x.z.frist)));
      await abh.push(person, {
        t: "aufgabe",
        title: liste.length === 1 ? "Noch eine Stunde: " + liste[0].a.titel : liste.length + " Aufgaben in der nächsten Stunde fällig",
        body: zeilen.join(" · ") + (liste.length > 3 ? " · und " + (liste.length - 3) + " weitere" : "") + " · Offen insgesamt: " + gesamt + (ueber ? " (" + ueber + " überfällig)" : ""),
        projekt: liste[0].p.id
      });
      await abh.stups(person, {
        t: "projekte"
      });
      n += liste.length;
    }
    return {
      erinnert: n,
      personen: Object.keys(jePerson).length
    };
  }
  async function schnellStand(ich, pMap, jetztMs) {
    const seite = () => ({
      zahl: {
        gesamt: 0,
        offen: 0,
        ueberfaellig: 0,
        ohne_datum: 0
      },
      je: {},
      liste: [],
      liste_zahl: 0
    });
    const v = seite(), e = seite();
    const pIds = Object.keys(pMap);
    if (!pIds.length) {
      return {
        verteilt: v,
        erhalten: e
      };
    }
    const mitglieder = await alleZu(pIds, g => db.from("commons_projekt_mitglieder").select("projekt, person").in("projekt", g).eq("stand", "dabei").order("projekt").order("person"));
    const dabeiJe = {};
    mitglieder.forEach(m => {
      (dabeiJe[m.projekt] = dabeiJe[m.projekt] || []).push(m.person);
    });
    const listen = await alleZu(pIds, g => db.from("commons_schnelllisten").select("id, projekt, von, name, fuer, ich_mit").in("projekt", g).order("id"));
    const leute = await alleZu(listen.filter(l => l.fuer === "auswahl").map(l => l.id), g => db.from("commons_schnellliste_leute").select("liste, person").in("liste", g).order("liste").order("person"));
    const auswahlJe = {};
    leute.forEach(x => {
      (auswahlJe[x.liste] = auswahlJe[x.liste] || []).push(x.person);
    });
    const lMap = {};
    const erlJe = {};
    listen.forEach(l => {
      const d = dabeiJe[l.projekt] || [], aw = auswahlJe[l.id] || [];
      if (!pMap[l.projekt] || !sieht(l, ich.id, x => d.includes(x), x => aw.includes(x))) {
        return;
      }
      lMap[l.id] = l;
      erlJe[l.id] = erlediger(l, d, aw);
    });
    const ids = Object.keys(lMap);
    if (!ids.length) {
      return {
        verteilt: v,
        erhalten: e
      };
    }
    const punkte = await alleZu(ids, g => db.from("commons_schnell_punkte").select("id, liste, von, text, faellig, mit_uhrzeit").in("liste", g).order("id"));
    const vP = punkte.filter(x => x.von === ich.id && erlJe[x.liste].some(q => q !== ich.id));
    const eP = punkte.filter(x => erlJe[x.liste].includes(ich.id));
    const hakenV = await alleZu(vP.map(x => x.id), g => db.from("commons_schnell_erledigt").select("punkt, person").in("punkt", g).order("punkt").order("person"));
    const hakenE = await alleZu(eP.map(x => x.id), g => db.from("commons_schnell_erledigt").select("punkt, person").in("punkt", g).eq("person", ich.id).order("punkt"));
    const hV = new Set(hakenV.map(h => h.punkt + "|" + h.person));
    const hE = new Set(hakenE.map(h => h.punkt));
    const vorbei = x => !!x.faellig && Date.parse(x.faellig) < jetztMs;
    const zaehle = (s, k, offen, ue, ohneDatum) => {
      const z = s.je[k] || (s.je[k] = {
        gesamt: 0,
        offen: 0,
        ueberfaellig: 0
      });
      z.gesamt++;
      s.zahl.gesamt++;
      if (offen) {
        z.offen++;
        s.zahl.offen++;
        if (ohneDatum) {
          s.zahl.ohne_datum++;
        }
      }
      if (ue) {
        z.ueberfaellig++;
        s.zahl.ueberfaellig++;
      }
    };
    const kopf = x => {
      const l = lMap[x.liste];
      return {
        art: "schnell",
        punkt: x.id,
        liste: l.id,
        liste_name: l.name,
        projekt: l.projekt,
        projekt_name: pMap[l.projekt].name,
        titel: x.text,
        frist: x.faellig || null,
        mit_uhrzeit: !!x.mit_uhrzeit
      };
    };
    vP.forEach(x => {
      const an = [];
      erlJe[x.liste].forEach(q => {
        if (q === ich.id) {
          return;
        }
        const offen = !hV.has(x.id + "|" + q);
        const ue = offen && vorbei(x);
        zaehle(v, q, offen, ue, !x.faellig);
        if (offen) {
          an.push({
            person: q,
            frist: x.faellig || null,
            ueberfaellig: ue
          });
        }
      });
      if (an.length) {
        v.liste_zahl++;
        v.liste.push(Object.assign(kopf(x), {
          ueberfaellig: an.some(y => y.ueberfaellig),
          an: an
        }));
      }
    });
    eP.forEach(x => {
      const offen = !hE.has(x.id);
      const ue = offen && vorbei(x);
      zaehle(e, x.von || "", offen, ue, !x.faellig);
      if (offen) {
        e.liste_zahl++;
        e.liste.push(Object.assign(kopf(x), {
          ueberfaellig: ue,
          von: x.von || null
        }));
      }
    });
    return {
      verteilt: v,
      erhalten: e
    };
  }
  async function aufgabenStand(ich) {
    const jetztMs = jetzt();
    const STOERUNG = () => nein(503, "Verteilt und Erhalten sind gerade nicht lesbar.", "Die Datenbank hat nicht geantwortet. An deinen Aufgaben hat sich dadurch nichts geändert.", "Gleich noch einmal laden.", "stoerung");
    const mit = sicher(await db.from("commons_projekt_mitglieder").select("projekt").eq("person", ich.id).eq("stand", "dabei")) || [];
    const proj = await alleZu(Array.from(new Set(mit.map(m => m.projekt))), g => db.from("commons_projekte").select("*").in("id", g).order("id"));
    const pMap = {};
    proj.forEach(p => {
      if (!p.geloescht_am && !p.archiviert_am) {
        pMap[p.id] = p;
      }
    });
    const {data: roh, error: error} = await db.rpc("commons_aufgaben_stand", {
      p_ich: ich.id,
      p_jetzt: new Date(jetztMs).toISOString(),
      p_max: STAND_MAX_LISTE
    });
    if (error) {
      return fehltNoch(error) ? NOCH_NICHT2("Die Übersicht Verteilt und Erhalten") : STOERUNG();
    }
    if (!roh || typeof roh !== "object" || !roh.verteilt || !roh.erhalten) {
      return STOERUNG();
    }
    let s = null;
    try {
      s = await schnellStand(ich, pMap, jetztMs);
    } catch (_e) {
      s = null;
    }
    const zahl = x => ({
      gesamt: Number(x && x.gesamt) || 0,
      offen: Number(x && x.offen) || 0,
      ueberfaellig: Number(x && x.ueberfaellig) || 0
    });
    const zeit = x => {
      const ms = x.frist ? Date.parse(String(x.frist)) : NaN;
      return isFinite(ms) ? ms : Infinity;
    };
    const nachFrist = (x, y) => {
      const a = zeit(x), c = zeit(y);
      if (a !== c) {
        return a < c ? -1 : 1;
      }
      if (x.art !== y.art) {
        return x.art < y.art ? -1 : 1;
      }
      const i = String(x.zuteilung || x.aufgabe || x.punkt), j = String(y.zuteilung || y.aufgabe || y.punkt);
      return i < j ? -1 : i > j ? 1 : 0;
    };
    const roheSeite = art => {
      const q = roh[art], sq = s ? s[art] : null;
      const aZ = zahl(q);
      const sZ = sq ? sq.zahl : {
        gesamt: 0,
        offen: 0,
        ueberfaellig: 0,
        ohne_datum: 0
      };
      const je = new Map;
      const dazu = (person, z) => {
        const k = person || "";
        const x = je.get(k) || {
          person: person || null,
          gesamt: 0,
          offen: 0,
          ueberfaellig: 0
        };
        x.gesamt += z.gesamt;
        x.offen += z.offen;
        x.ueberfaellig += z.ueberfaellig;
        je.set(k, x);
      };
      (Array.isArray(q.personen) ? q.personen : []).forEach(x => dazu(istUuid(x && x.person) ? x.person : null, zahl(x)));
      if (sq) {
        Object.keys(sq.je).forEach(k => dazu(k || null, sq.je[k]));
      }
      const aufg = (Array.isArray(q.liste) ? q.liste : []).filter(x => x && pMap[x.projekt]).map(x => art === "verteilt" ? {
        art: "aufgabe",
        aufgabe: x.aufgabe,
        projekt: x.projekt,
        projekt_name: pMap[x.projekt].name,
        titel: x.titel,
        frist: x.frist || null,
        ueberfaellig: !!x.ueberfaellig,
        an: (Array.isArray(x.an) ? x.an : []).map(y => ({
          person: y.person,
          zuteilung: y.zuteilung,
          frist: y.frist || null,
          ueberfaellig: !!y.ueberfaellig
        }))
      } : {
        art: "aufgabe",
        zuteilung: x.zuteilung,
        aufgabe: x.aufgabe,
        projekt: x.projekt,
        projekt_name: pMap[x.projekt].name,
        titel: x.titel,
        frist: x.frist || null,
        ueberfaellig: !!x.ueberfaellig,
        von: istUuid(x.von) ? x.von : null
      });
      return {
        gesamt: aZ.gesamt + sZ.gesamt,
        offen: aZ.offen + sZ.offen,
        ueberfaellig: aZ.ueberfaellig + sZ.ueberfaellig,
        aufgaben: aZ,
        schnell: sZ,
        personen: Array.from(je.values()),
        liste: aufg.concat(sq ? sq.liste : []).sort(nachFrist).slice(0, STAND_MAX_LISTE),
        liste_zahl: (Number(q.liste_zahl) || 0) + (sq ? sq.liste_zahl : 0)
      };
    };
    const vR = roheSeite("verteilt"), eR = roheSeite("erhalten");
    const ids = [];
    vR.personen.forEach(x => {
      if (x.person) {
        ids.push(x.person);
      }
    });
    eR.personen.forEach(x => {
      if (x.person) {
        ids.push(x.person);
      }
    });
    vR.liste.forEach(x => x.an.forEach(y => ids.push(y.person)));
    eR.liste.forEach(x => {
      if (x.von) {
        ids.push(x.von);
      }
    });
    const nm = await namen(ids);
    const name = id => id ? nm[id] ? nm[id].name : GELOESCHT : GELOESCHT;
    const reihe = (x, y) => y.ueberfaellig - x.ueberfaellig || y.offen - x.offen || y.gesamt - x.gesamt || name(x.person).localeCompare(name(y.person), "de") || (String(x.person) < String(y.person) ? -1 : String(x.person) > String(y.person) ? 1 : 0);
    const raus = (r, erhalten) => Object.assign({}, r, {
      personen: r.personen.sort(reihe).slice(0, STAND_MAX_LISTE).map(x => Object.assign({
        person: x.person,
        name: name(x.person)
      }, erhalten ? {
        selbst: x.person === ich.id
      } : {}, {
        gesamt: x.gesamt,
        offen: x.offen,
        ueberfaellig: x.ueberfaellig
      })),
      liste: r.liste.map(x => erhalten ? Object.assign({}, x, {
        von: {
          person: x.von,
          name: name(x.von)
        },
        selbst: x.von === ich.id
      }) : Object.assign({}, x, {
        an: x.an.map(y => Object.assign({}, y, {
          name: name(y.person)
        }))
      }))
    });
    return ok(Object.assign({
      verteilt: raus(vR, false),
      erhalten: raus(eR, true),
      stand_am: new Date(jetztMs).toISOString()
    }, s ? {} : {
      schnell_fehler: true
    }));
  }
  const AKTIONEN = {
    uebersicht: ich => uebersicht(ich),
    meine_aufgaben: ich => meineAufgaben(ich),
    projekt_anlegen: projektAnlegen,
    projekt_holen: projektHolen,
    projekt_aendern: projektAendern,
    projekt_loeschen: projektLoeschen,
    einladen: einladen,
    einladung_antworten: einladungAntworten,
    rolle_setzen: rolleSetzen,
    entfernen: entfernen,
    aufgaben_anlegen: aufgabenAnlegen,
    aufgabe_aendern: aufgabeAendern,
    aufgabe_loeschen: aufgabeLoeschen,
    anhang_holen: anhangHolen,
    erledigen: (ich, b) => erledigen(ich, b, true),
    wieder_offen: (ich, b) => erledigen(ich, b, false),
    punkt_haken: punktHaken,
    frist_verschieben: fristVerschieben,
    schnell_listen: schnellListen,
    schnell_liste_anlegen: schnellListeAnlegen,
    schnell_liste_aendern: schnellListeAendern,
    schnell_liste_loeschen: schnellListeLoeschen,
    schnell_punkt_anlegen: schnellPunktAnlegen,
    schnell_punkt_aendern: schnellPunktAendern,
    schnell_punkt_loeschen: schnellPunktLoeschen,
    schnell_erledigt: schnellErledigt,
    schnell_erledigte_weg: schnellErledigteWeg,
    projekt_inhaber_uebergeben: inhaberUebergeben,
    aufgaben_stand: ich => aufgabenStand(ich),
    projekt_anfragen: (ich, b) => anfragen(ich, b),
    projekt_anfrage_zurueckziehen: (ich, b) => anfrageZurueckziehen(ich, b),
    projekt_anfrage_antworten: (ich, b) => anfrageAntworten(ich, b)
  };
  async function ausfuehren(ich, aktion, body) {
    const f = Object.prototype.hasOwnProperty.call(AKTIONEN, aktion) ? AKTIONEN[aktion] : null;
    if (!f) {
      return fail("Unbekannte Aktion.", 404);
    }
    if (!ich.verified && !ich.is_admin) {
      return fail("Dein Konto ist noch nicht freigeschaltet. Der Admin muss dich zuerst verifizieren.", 403);
    }
    try {
      return await f(ich, body || {});
    } catch (_e) {
      return fail("Die Projekte sind gerade nicht erreichbar. Bitte gleich noch einmal.", 503);
    }
  }
  return {
    ausfuehren: ausfuehren,
    takt: takt,
    aktionen: Object.keys(AKTIONEN)
  };
}
