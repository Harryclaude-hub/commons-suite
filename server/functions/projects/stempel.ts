const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TAG = /^\d{4}-\d{2}-\d{2}$/;

const TYP = /^audio\/(webm|mp4|ogg|mpeg|aac)(;codecs=[a-z0-9.]+)?$/;

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

const MAX_B64 = 14e5;

const UNSICHTBAR = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb]/u;

const H16 = 16 * 36e5, H24 = 24 * 36e5;

const ARTEN = [ "tag", "frueh", "abend", "woche" ];

const ART_NAME = {
  tag: "Tagesbericht",
  frueh: "Morgenbericht",
  abend: "Abendbericht",
  woche: "Wochenbericht"
};

const ANHANG_TYP = [ "image/jpeg", "image/png", "image/webp", "application/pdf" ];

const MAX_ANHANG_B64 = 28e5;

const WIEN_ZEIT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Vienna",
  hour: "2-digit",
  hourCycle: "h23",
  weekday: "short"
});

const WOCHENTAG = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7
};

export function wienUhr(ms) {
  const t = WIEN_ZEIT.formatToParts(new Date(ms));
  const s = Number((t.find(x => x.type === "hour") || {
    value: "0"
  }).value);
  const w = WOCHENTAG[(t.find(x => x.type === "weekday") || {
    value: "Mon"
  }).value] || 1;
  return {
    stunde: s,
    wochentag: w
  };
}

export function montagVon(t) {
  const d = new Date(t + "T12:00:00Z");
  return tagPlus(t, -((d.getUTCDay() + 6) % 7));
}

export function faelligNach(regel, uhrJetzt, da) {
  if (!regel) {
    return [];
  }
  const raus = [];
  if (regel.frueh && uhrJetzt.stunde >= Number(regel.frueh_um) && !da.frueh) {
    raus.push("frueh");
  }
  if (regel.abend && uhrJetzt.stunde >= Number(regel.abend_um) && !da.abend) {
    raus.push("abend");
  }
  if (regel.woche && !da.woche && (uhrJetzt.wochentag > Number(regel.woche_tag) || uhrJetzt.wochentag === Number(regel.woche_tag) && uhrJetzt.stunde >= Number(regel.abend_um))) {
    raus.push("woche");
  }
  return raus;
}

const PLAN_FENSTER = 90;

const WIEN_MINUTE = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Vienna",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});

export function wienMinute(ms) {
  const t = WIEN_MINUTE.formatToParts(new Date(ms));
  const g = k => Number((t.find(x => x.type === k) || {
    value: "0"
  }).value);
  return g("hour") * 60 + g("minute");
}

export function planLesen(roh) {
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) {
    return null;
  }
  const raus = {};
  for (const k of Object.keys(roh)) {
    if (!/^[1-7]$/.test(k)) {
      return null;
    }
    const x = roh[k];
    if (!Array.isArray(x) || x.length !== 3 || x.some(v => typeof v !== "number" || !Number.isSafeInteger(v))) {
      return null;
    }
    const [von, bis, pause] = x;
    if (von < 0 || bis > 1439 || bis <= von || pause < 0 || pause > 240 || pause >= bis - von) {
      return null;
    }
    raus[k] = [ von, bis, pause ];
  }
  return raus;
}

const uhrText = m => ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + m % 60).slice(-2);

const WIEN = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Vienna",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

export const STEMPEL_LESEND = [ "stempel_uebersicht", "stempel_liste", "stempel_bericht_holen" ];

export function wienTag(ms) {
  return WIEN.format(new Date(ms));
}

export function tagPlus(t, n) {
  const d = new Date(t + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function minutenAmTag(einMs, bisMs, pauseMin, t) {
  if (!(bisMs > einMs)) {
    return 0;
  }
  const anfang = tag => {
    let ms = Date.parse(tag + "T00:00:00Z");
    for (let i = 0; i < 3; i++) {
      const s = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Vienna",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(new Date(ms));
      const g = k => Number((s.find(x => x.type === k) || {
        value: "0"
      }).value);
      const lokal = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"));
      ms -= lokal - Date.parse(tag + "T00:00:00Z");
    }
    return ms;
  };
  const a = anfang(t), b = anfang(tagPlus(t, 1));
  const von = Math.max(einMs, a), bis = Math.min(bisMs, b);
  let min = bis > von ? Math.floor((bis - von) / 6e4) : 0;
  if (wienTag(einMs) === t) {
    min = Math.max(0, min - Math.max(0, pauseMin));
  }
  return min;
}

export function gesamtMinuten(einMs, bisMs, pauseMin) {
  return bisMs > einMs ? Math.max(0, Math.floor((bisMs - einMs) / 6e4) - Math.max(0, pauseMin)) : 0;
}

function ok(daten) {
  return {
    status: 200,
    daten: daten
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

const NICHT_DA = () => nein(404, "Diese Gruppe gibt es nicht, oder du bist nicht dabei.", "Stempeln geht nur in Gruppen, in denen du dabei bist.", "Neu laden.", "nicht_da");

const NUR_CHEFS = () => nein(403, "Das dürfen nur Inhaber und Chefs.", "Mitglieder sehen und ändern nur ihre eigenen Zeiten und Berichte.", "Einen Chef bitten.", "nur_chefs");

const NICHT_EINGERICHTET = () => nein(503, "Der Stempel ist auf dem Server noch nicht eingerichtet.", "Die Datenbank kennt ihn noch nicht (Wanderung 053).", "der Admin stellt ihn live; bis dahin bleibt alles andere wie es ist.", "nicht_eingerichtet");

const STOERUNG = () => nein(503, "Der Stempel ist gerade nicht erreichbar.", "Die Datenbank hat eben nicht geantwortet.", "In einer Minute noch einmal versuchen.", "stoerung");

function tabelleFehlt(e) {
  return !!e && [ "42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205" ].indexOf(String(e.code || "")) >= 0;
}

function fehler(e) {
  return tabelleFehlt(e) ? NICHT_EINGERICHTET() : STOERUNG();
}

function textEin(x, max) {
  if (x === void 0 || x === null) {
    return "";
  }
  if (typeof x !== "string" || UNSICHTBAR.test(x)) {
    return null;
  }
  const t = x.replace(/\r\n?/g, "\n").trim();
  return Array.from(t).length > max ? null : t;
}

function ganz(x, min, max) {
  return typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max ? x : null;
}

export function erstelleStempel(abh) {
  const db = abh.db;
  const jetzt = () => abh.jetzt ? abh.jetzt() : Date.now();
  async function meineGruppen(ich) {
    const m = await db.from("commons_projekt_mitglieder").select("projekt, rolle").eq("person", ich.id).eq("stand", "dabei").limit(500);
    if (m.error) {
      return null;
    }
    const ids = (m.data || []).map(x => x.projekt);
    if (!ids.length) {
      return [];
    }
    const p = await db.from("commons_projekte").select("*").in("id", ids);
    if (p.error) {
      return null;
    }
    const rolle = {};
    (m.data || []).forEach(x => {
      rolle[x.projekt] = x.rolle;
    });
    return (p.data || []).filter(x => !x.geloescht_am && !x.archiviert_am).map(x => ({
      projekt: x,
      rolle: rolle[x.id]
    }));
  }
  async function rolleIn(projekt, person) {
    if (typeof projekt !== "string" || !UUID.test(projekt)) {
      return null;
    }
    const id = projekt.toLowerCase();
    const m = await db.from("commons_projekt_mitglieder").select("rolle").eq("projekt", id).eq("person", person).eq("stand", "dabei").maybeSingle();
    if (m.error) {
      return "fehler";
    }
    if (!m.data) {
      return null;
    }
    const p = await db.from("commons_projekte").select("*").eq("id", id).maybeSingle();
    if (p.error) {
      return "fehler";
    }
    if (!p.data || p.data.geloescht_am || p.data.archiviert_am) {
      return null;
    }
    return {
      projekt: p.data,
      rolle: String(m.data.rolle)
    };
  }
  const chef = rolle => rolle === "inhaber" || rolle === "chef";
  let m054 = null, m054Bis = 0;
  async function mit054() {
    if (m054 !== null && m054Bis > jetzt()) {
      return m054;
    }
    try {
      const r = await db.from("commons_stempel_regeln").select("projekt").limit(1);
      m054 = !r.error;
    } catch (_e) {
      m054 = false;
    }
    m054Bis = jetzt() + 3e5;
    return m054;
  }
  let m056 = null, m056Bis = 0;
  async function mit056() {
    if (m056 !== null && m056Bis > jetzt()) {
      return m056;
    }
    try {
      const r = await db.from("commons_stempel_plan").select("projekt").limit(1);
      m056 = !r.error;
    } catch (_e) {
      m056 = false;
    }
    m056Bis = jetzt() + 3e5;
    return m056;
  }
  async function regelnVon(ids) {
    const raus = {};
    if (!ids.length || !await mit054()) {
      return raus;
    }
    const r = await db.from("commons_stempel_regeln").select("projekt, frueh, abend, woche, frueh_um, abend_um, woche_tag").in("projekt", ids);
    (r.data || []).forEach(x => {
      raus[x.projekt] = x;
    });
    return raus;
  }
  async function namen(ids) {
    const u = Array.from(new Set(ids.filter(x => typeof x === "string" && UUID.test(x))));
    if (!u.length) {
      return {};
    }
    const r = await db.from("commons_profiles").select("id, name").in("id", u);
    const raus = {};
    (r.data || []).forEach(x => {
      raus[x.id] = String(x.name || "");
    });
    return raus;
  }
  async function dabei(projekt) {
    const r = await db.from("commons_projekt_mitglieder").select("person, rolle").eq("projekt", projekt).eq("stand", "dabei").limit(500);
    return (r.data || []).map(x => ({
      person: x.person,
      rolle: x.rolle
    }));
  }
  async function uebersicht(ich) {
    const gruppen = await meineGruppen(ich);
    if (gruppen === null) {
      return STOERUNG();
    }
    const heute = wienTag(jetzt());
    const ab = new Date(jetzt() - 8 * 864e5).toISOString();
    const ids = gruppen.map(g => g.projekt.id);
    if (!ids.length) {
      return ok({
        gruppen: [],
        heute: heute
      });
    }
    const st1 = await db.from("commons_stempel").select("id, projekt, person, ein_am, aus_am, pause_min").in("projekt", ids).is("aus_am", null).limit(2e3);
    if (st1.error) {
      return fehler(st1.error);
    }
    const st2 = await db.from("commons_stempel").select("id, projekt, person, ein_am, aus_am, pause_min").in("projekt", ids).gte("ein_am", ab).limit(5e3);
    if (st2.error) {
      return fehler(st2.error);
    }
    const gesehen = new Set;
    const st = {
      data: (st1.data || []).concat(st2.data || []).filter(s => {
        if (gesehen.has(s.id)) {
          return false;
        }
        gesehen.add(s.id);
        return true;
      })
    };
    const neu054 = await mit054();
    const montag = montagVon(heute);
    const be = neu054 ? await db.from("commons_stempel_berichte").select("projekt, person, tag, art").in("projekt", ids).gte("tag", montag).limit(5e3) : await db.from("commons_stempel_berichte").select("projekt, person, tag").in("projekt", ids).eq("tag", heute).limit(5e3);
    if (be.error) {
      return fehler(be.error);
    }
    const regeln = await regelnVon(ids);
    const neu056 = await mit056();
    const plaene = {};
    if (neu056) {
      const pl = await db.from("commons_stempel_plan").select("projekt, an, tage").eq("person", ich.id).in("projekt", ids).limit(500);
      (pl.data || []).forEach(x => {
        plaene[x.projekt] = {
          an: !!x.an,
          tage: planLesen(x.tage) || {}
        };
      });
    }
    const uhrJ = wienUhr(jetzt());
    const daJe = (projekt, person) => {
      const d = {
        tag: false,
        frueh: false,
        abend: false,
        woche: false
      };
      (be.data || []).forEach(x => {
        if (x.projekt !== projekt || x.person !== person) {
          return;
        }
        const art = x.art || "tag";
        if (art === "woche") {
          if (x.tag === montag) {
            d.woche = true;
          }
        } else if (x.tag === heute) {
          d[art] = true;
        }
      });
      return d;
    };
    const n = jetzt();
    const wocheTage = [ 0, 1, 2, 3, 4, 5, 6 ].map(i => tagPlus(heute, -i));
    const raus = [];
    const personen = [];
    const chefIds = gruppen.filter(g => chef(g.rolle)).map(g => g.projekt.id);
    const teamJe = {};
    if (chefIds.length) {
      const tm = await db.from("commons_projekt_mitglieder").select("projekt, person, rolle").in("projekt", chefIds).eq("stand", "dabei").limit(5e3);
      (tm.data || []).forEach(x => {
        (teamJe[x.projekt] = teamJe[x.projekt] || []).push({
          person: x.person,
          rolle: x.rolle
        });
      });
    }
    for (const g of gruppen) {
      const p = g.projekt;
      const istChef = chef(g.rolle);
      const zeilen = (st.data || []).filter(s => s.projekt === p.id && (istChef || s.person === ich.id));
      const jePerson = {};
      const leute = istChef ? teamJe[p.id] || [] : [ {
        person: ich.id,
        rolle: g.rolle
      } ];
      leute.forEach(l => {
        jePerson[l.person] = {
          offen: null,
          heute: 0,
          woche: 0,
          bericht: false
        };
        personen.push(l.person);
      });
      for (const s of zeilen) {
        const x = jePerson[s.person];
        if (!x) {
          continue;
        }
        const ein2 = Date.parse(s.ein_am), bis = s.aus_am ? Date.parse(s.aus_am) : n;
        if (!s.aus_am) {
          x.offen = s.ein_am;
        }
        x.heute += minutenAmTag(ein2, bis, s.pause_min, heute);
        for (const t of wocheTage) {
          x.woche += minutenAmTag(ein2, bis, s.pause_min, t);
        }
      }
      (be.data || []).filter(b => b.projekt === p.id && b.tag === heute && (b.art || "tag") !== "woche").forEach(b => {
        if (jePerson[b.person]) {
          jePerson[b.person].bericht = true;
        }
      });
      const ich0 = jePerson[ich.id] || {
        offen: null,
        heute: 0,
        woche: 0,
        bericht: false
      };
      const regel = regeln[p.id] || null;
      const meine = daJe(p.id, ich.id);
      const ichMuss = !!regel && g.rolle !== "inhaber";
      raus.push({
        projekt: p.id,
        name: p.name,
        programm: p.programm || null,
        rolle: g.rolle,
        inhaber: p.inhaber || null,
        offen_seit: ich0.offen,
        heute_min: ich0.heute,
        woche_min: ich0.woche,
        bericht_heute: ich0.bericht,
        regel: regel ? {
          frueh: !!regel.frueh,
          abend: !!regel.abend,
          woche: !!regel.woche,
          frueh_um: regel.frueh_um,
          abend_um: regel.abend_um,
          woche_tag: regel.woche_tag
        } : null,
        berichte: neu054 ? meine : null,
        faellig: ichMuss ? faelligNach(regel, uhrJ, meine) : [],
        kann_regeln: neu054,
        kann_plan: neu056,
        plan: plaene[p.id] || null,
        team: istChef ? leute.map(l => ({
          person: l.person,
          rolle: l.rolle,
          offen_seit: jePerson[l.person].offen,
          heute_min: jePerson[l.person].heute,
          woche_min: jePerson[l.person].woche,
          bericht_heute: jePerson[l.person].bericht,
          faellig: regel && l.rolle !== "inhaber" ? faelligNach(regel, uhrJ, daJe(p.id, l.person)) : []
        })) : null
      });
      if (p.inhaber) {
        personen.push(p.inhaber);
      }
    }
    const nm = await namen(personen);
    raus.forEach(r => {
      r.inhaber_name = r.inhaber ? nm[r.inhaber] || "" : "";
      if (r.team) {
        r.team.forEach(t => {
          t.name = nm[t.person] || "Gelöschtes Konto";
        });
      }
    });
    raus.sort((a, b) => (a.offen_seit ? 0 : 1) - (b.offen_seit ? 0 : 1) || String(a.name).localeCompare(String(b.name)));
    return ok({
      gruppen: raus,
      heute: heute
    });
  }
  async function ein(ich, b) {
    const r = await rolleIn(b.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r) {
      return NICHT_DA();
    }
    const notiz = textEin(b.notiz, 300);
    if (notiz === null) {
      return nein(400, "Die Notiz geht so nicht.", "Höchstens 300 Zeichen, ohne unsichtbare Zeichen.", "Kürzen.", "text");
    }
    const {data: data, error: error} = await db.from("commons_stempel").insert({
      projekt: r.projekt.id,
      person: ich.id,
      ein_am: new Date(jetzt()).toISOString(),
      notiz: notiz
    }).select("id, ein_am").maybeSingle();
    if (error) {
      if (String(error.code || "") === "23505") {
        return nein(409, "Du bist hier schon eingestempelt.", "Je Gruppe gibt es einen offenen Stempel.", "Erst ausstempeln.", "schon_ein");
      }
      return fehler(error);
    }
    await abh.stups(ich.id, {
      t: "stempel"
    });
    return ok({
      id: data && data.id,
      ein_am: data && data.ein_am
    });
  }
  async function aus(ich, b) {
    const r = await rolleIn(b.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r) {
      return NICHT_DA();
    }
    const o = await db.from("commons_stempel").select("*").eq("projekt", r.projekt.id).eq("person", ich.id).is("aus_am", null).maybeSingle();
    if (o.error) {
      return fehler(o.error);
    }
    if (!o.data) {
      return nein(409, "Du bist hier nicht eingestempelt.", "Ausstempeln geht nur nach dem Einstempeln.", "Neu laden.", "nicht_ein");
    }
    const einMs = Date.parse(o.data.ein_am), n = jetzt();
    let ende = n;
    if (b.aus_am !== void 0 && b.aus_am !== null) {
      const e = typeof b.aus_am === "string" ? Date.parse(b.aus_am) : NaN;
      if (!isFinite(e) || e <= einMs || e > n || e - einMs > H24) {
        return nein(400, "Das Ende passt nicht.", "Es liegt nach dem Einstempeln, nicht in der Zukunft und höchstens 24 Stunden später.", "Die Uhrzeit prüfen.", "ende");
      }
      ende = e;
    } else if (n - einMs > H16) {
      return nein(409, "Du warst über 16 Stunden eingestempelt.", "Vermutlich wurde das Ausstempeln vergessen.", "Sag, wann du aufgehört hast.", "zu_lang");
    }
    const pause = b.pause_min === void 0 || b.pause_min === null ? 0 : ganz(b.pause_min, 0, 1440);
    if (pause === null || pause * 6e4 >= ende - einMs) {
      return nein(400, "Die Pause passt nicht.", "Die Pause ist kürzer als die ganze Zeit.", "Die Pause in Minuten prüfen.", "pause");
    }
    const notiz = textEin(b.notiz, 300);
    if (notiz === null) {
      return nein(400, "Die Notiz geht so nicht.", "Höchstens 300 Zeichen, ohne unsichtbare Zeichen.", "Kürzen.", "text");
    }
    const vorher = String(o.data.notiz || "");
    const beide = notiz && vorher && notiz !== vorher ? Array.from(vorher + " · " + notiz).slice(0, 300).join("") : notiz || vorher;
    const u = await db.from("commons_stempel").update({
      aus_am: new Date(ende).toISOString(),
      pause_min: pause,
      notiz: beide
    }).eq("id", o.data.id).is("aus_am", null).select("id");
    if (u.error) {
      return fehler(u.error);
    }
    if (!u.data || !u.data.length) {
      return nein(409, "Inzwischen ausgestempelt.", "Ein anderes Gerät war schneller.", "Neu laden.", "veraltet");
    }
    await abh.stups(ich.id, {
      t: "stempel"
    });
    return ok({
      id: o.data.id,
      minuten: gesamtMinuten(einMs, ende, pause)
    });
  }
  async function bericht(ich, b) {
    const r = await rolleIn(b.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r) {
      return NICHT_DA();
    }
    const heute = wienTag(jetzt());
    const neu054 = await mit054();
    const art = b.art === void 0 || b.art === null ? "tag" : String(b.art);
    if (ARTEN.indexOf(art) < 0 || art !== "tag" && !neu054) {
      return nein(400, "Diese Art Bericht gibt es hier nicht.", "Tagesbericht, Morgen-, Abend- oder Wochenbericht.", "Neu laden.", "art");
    }
    let tag = b.tag === void 0 || b.tag === null ? heute : String(b.tag);
    if (!TAG.test(tag) || tag > heute || tag < tagPlus(heute, -7)) {
      return nein(400, "Der Tag passt nicht.", "Berichte gibt es für heute und die letzten sieben Tage.", "Den Tag prüfen.", "tag");
    }
    if (art === "woche") {
      tag = montagVon(tag);
    }
    const text = textEin(b.text, 4e3), transkript = textEin(b.transkript, 8e3);
    if (text === null || transkript === null) {
      return nein(400, "Der Bericht geht so nicht.", "Text höchstens 4.000, Transkript höchstens 8.000 Zeichen, ohne unsichtbare Zeichen.", "Kürzen.", "text");
    }
    const zeile = {
      projekt: r.projekt.id,
      person: ich.id,
      tag: tag,
      text: text,
      transkript: transkript,
      geaendert_am: new Date(jetzt()).toISOString()
    };
    if (neu054) {
      zeile.art = art;
    }
    if ((b.anhang || b.anhang_weg === true) && !neu054) {
      return nein(400, "Papier hochladen geht noch nicht.", "Der Server kennt es noch nicht (Wanderung 054).", "Den Bericht ohne Papier speichern.", "nicht_eingerichtet");
    }
    if (b.anhang_weg === true) {
      zeile.anhang = null;
      zeile.anhang_typ = null;
      zeile.anhang_name = null;
    } else if (b.anhang && typeof b.anhang === "object") {
      const at = String(b.anhang.typ || "").toLowerCase();
      const ad = String(b.anhang.daten || "");
      const an = textEin(b.anhang.name, 120);
      if (ANHANG_TYP.indexOf(at) < 0 || !ad || ad.length > MAX_ANHANG_B64 || !B64.test(ad) || an === null) {
        return nein(400, "Das Papier ist zu groß oder nicht lesbar.", "Ein Foto (JPEG, PNG, WebP) oder ein PDF bis etwa 2 MB.", "Ein kleineres Foto oder PDF wählen.", "anhang");
      }
      zeile.anhang = ad;
      zeile.anhang_typ = at;
      zeile.anhang_name = an || null;
    }
    if (b.audio_weg === true) {
      zeile.audio = null;
      zeile.audio_typ = null;
      zeile.audio_dauer = null;
    } else if (b.audio && typeof b.audio === "object") {
      const typ = String(b.audio.typ || "").toLowerCase().replace(/\s+/g, "");
      const daten = String(b.audio.daten || "");
      if (!TYP.test(typ) || !daten || daten.length > MAX_B64 || !B64.test(daten)) {
        return nein(400, "Die Aufnahme ist zu groß oder nicht lesbar.", "Höchstens etwa 1 MB, also einige Minuten.", "Kürzer aufnehmen.", "audio");
      }
      zeile.audio = daten;
      zeile.audio_typ = typ;
      zeile.audio_dauer = Math.max(0, Math.min(900, Math.round(Number(b.audio.dauer) || 0)));
    }
    if (!text && !transkript && !zeile.audio && !zeile.anhang) {
      let qa = db.from("commons_stempel_berichte").select(neu054 ? "id, audio_typ, anhang_typ" : "id, audio_typ").eq("projekt", r.projekt.id).eq("person", ich.id).eq("tag", tag);
      if (neu054) {
        qa = qa.eq("art", art);
      }
      const alt = await qa.maybeSingle();
      if (alt.error) {
        return fehler(alt.error);
      }
      const tonBleibt = !!(alt.data && alt.data.audio_typ && b.audio_weg !== true);
      const papierBleibt = !!(alt.data && alt.data.anhang_typ && b.anhang_weg !== true);
      if (!tonBleibt && !papierBleibt) {
        return nein(400, "Der Bericht ist leer.", "Ein Bericht hat Text, ein Transkript, eine Aufnahme oder ein Papier.", "Etwas schreiben, aufnehmen oder hochladen.", "leer");
      }
    }
    const {data: data, error: error} = await db.from("commons_stempel_berichte").upsert(zeile, {
      onConflict: neu054 ? "projekt,person,tag,art" : "projekt,person,tag"
    }).select("id, tag").maybeSingle();
    if (error) {
      return fehler(error);
    }
    try {
      for (const l of await dabei(r.projekt.id)) {
        if (l.person !== ich.id && chef(l.rolle)) {
          await abh.push(l.person, {
            t: "stempel",
            title: "Bericht: " + r.projekt.name,
            body: ich.name + " hat den " + ART_NAME[art] + " " + (art === "woche" ? "für die Woche ab " + tag.slice(8, 10) + "." + tag.slice(5, 7) + "." : tag === heute ? "für heute" : "vom " + tag.slice(8, 10) + "." + tag.slice(5, 7) + ".") + " abgegeben."
          });
          await abh.stups(l.person, {
            t: "stempel"
          });
        }
      }
    } catch (_e) {}
    return ok({
      id: data && data.id,
      tag: tag,
      art: art
    });
  }
  async function liste(ich, b) {
    const r = await rolleIn(b.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r) {
      return NICHT_DA();
    }
    const heute = wienTag(jetzt());
    const bis = TAG.test(String(b.bis || "")) ? String(b.bis) : heute;
    const von = TAG.test(String(b.von || "")) ? String(b.von) : tagPlus(bis, -6);
    if (von > bis || tagPlus(von, 62) < bis) {
      return nein(400, "Der Zeitraum passt nicht.", "Höchstens 62 Tage, der erste vor dem letzten.", "Den Zeitraum ändern.", "zeitraum");
    }
    const istChef = chef(r.rolle);
    let wer = ich.id;
    if (istChef) {
      wer = b.person === void 0 || b.person === null || b.person === "" ? null : typeof b.person === "string" && UUID.test(b.person) ? b.person.toLowerCase() : "x";
      if (wer === "x") {
        return nein(400, "Die Person passt nicht.", "Eine Kennung aus der Gruppe.", "Neu laden.", "person");
      }
    } else if (b.person && String(b.person).toLowerCase() !== ich.id) {
      return NUR_CHEFS();
    }
    const abIso = new Date(Date.parse(von + "T00:00:00Z") - 864e5 * 2).toISOString();
    const bisIso = new Date(Date.parse(bis + "T00:00:00Z") + 864e5 * 2).toISOString();
    let q = db.from("commons_stempel").select("id, person, ein_am, aus_am, pause_min, notiz, geaendert_von, geaendert_am").eq("projekt", r.projekt.id).gte("ein_am", abIso).lt("ein_am", bisIso).order("ein_am", {
      ascending: false
    }).limit(3e3);
    if (wer) {
      q = q.eq("person", wer);
    }
    const st = await q;
    if (st.error) {
      return fehler(st.error);
    }
    const neu054 = await mit054();
    let qb = db.from("commons_stempel_berichte").select(neu054 ? "id, person, tag, art, text, transkript, audio_typ, audio_dauer, anhang_typ, anhang_name, geaendert_am" : "id, person, tag, text, transkript, audio_typ, audio_dauer, geaendert_am").eq("projekt", r.projekt.id).gte("tag", neu054 ? montagVon(von) : von).lte("tag", bis).order("tag", {
      ascending: false
    }).limit(3e3);
    if (wer) {
      qb = qb.eq("person", wer);
    }
    const be = await qb;
    if (be.error) {
      return fehler(be.error);
    }
    const n = jetzt();
    const tage = [];
    for (let t = von; t <= bis; t = tagPlus(t, 1)) {
      tage.push(t);
    }
    const summe = {};
    const zeiten = (st.data || []).map(s => {
      const ein0 = Date.parse(s.ein_am), bis0 = s.aus_am ? Date.parse(s.aus_am) : n;
      let m = 0;
      for (const t of tage) {
        m += minutenAmTag(ein0, bis0, s.pause_min, t);
      }
      summe[s.person] = (summe[s.person] || 0) + m;
      return Object.assign({}, s, {
        minuten: m,
        tag: wienTag(ein0)
      });
    }).filter(s => s.minuten > 0 || s.tag >= von && s.tag <= bis);
    const leute = istChef ? await dabei(r.projekt.id) : [ {
      person: ich.id,
      rolle: r.rolle
    } ];
    const nm = await namen(leute.map(l => l.person).concat(zeiten.map(z => z.geaendert_von)));
    return ok({
      projekt: {
        id: r.projekt.id,
        name: r.projekt.name,
        programm: r.projekt.programm || null
      },
      rolle: r.rolle,
      von: von,
      bis: bis,
      personen: leute.filter(l => !wer || l.person === wer).map(l => ({
        person: l.person,
        rolle: l.rolle,
        name: nm[l.person] || "Gelöschtes Konto",
        minuten: summe[l.person] || 0
      })),
      zeiten: zeiten.map(z => Object.assign(z, {
        geaendert_von_name: z.geaendert_von ? nm[z.geaendert_von] || "" : ""
      })),
      berichte: (be.data || []).filter(x => x.tag >= von || (x.art || "tag") === "woche").map(x => ({
        id: x.id,
        person: x.person,
        tag: x.tag,
        art: x.art || "tag",
        text: x.text,
        transkript: x.transkript,
        audio: !!x.audio_typ,
        audio_dauer: x.audio_dauer,
        anhang: !!x.anhang_typ,
        anhang_typ: x.anhang_typ || null,
        anhang_name: x.anhang_name || "",
        geaendert_am: x.geaendert_am
      })),
      regel: (await regelnVon([ r.projekt.id ]))[r.projekt.id] || null,
      kann_regeln: neu054
    });
  }
  async function berichtHolen(ich, b) {
    if (typeof b.bericht !== "string" || !UUID.test(b.bericht)) {
      return NICHT_DA();
    }
    const x = await db.from("commons_stempel_berichte").select("*").eq("id", b.bericht.toLowerCase()).maybeSingle();
    if (x.error) {
      return fehler(x.error);
    }
    if (!x.data) {
      return NICHT_DA();
    }
    const r = await rolleIn(x.data.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r || x.data.person !== ich.id && !chef(r.rolle)) {
      return NICHT_DA();
    }
    return ok({
      bericht: {
        id: x.data.id,
        person: x.data.person,
        tag: x.data.tag,
        art: x.data.art || "tag",
        text: x.data.text,
        transkript: x.data.transkript,
        audio: x.data.audio ? {
          typ: x.data.audio_typ,
          daten: x.data.audio,
          dauer: x.data.audio_dauer
        } : null,
        anhang: x.data.anhang ? {
          typ: x.data.anhang_typ,
          daten: x.data.anhang,
          name: x.data.anhang_name || ""
        } : null
      }
    });
  }
  async function korrektur(ich, b) {
    if (typeof b.stempel !== "string" || !UUID.test(b.stempel)) {
      return NICHT_DA();
    }
    const s = await db.from("commons_stempel").select("*").eq("id", b.stempel.toLowerCase()).maybeSingle();
    if (s.error) {
      return fehler(s.error);
    }
    if (!s.data) {
      return NICHT_DA();
    }
    const r = await rolleIn(s.data.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r) {
      return NICHT_DA();
    }
    if (!chef(r.rolle)) {
      return NUR_CHEFS();
    }
    const n = jetzt();
    const einMs = typeof b.ein_am === "string" ? Date.parse(b.ein_am) : NaN;
    const ausMs = typeof b.aus_am === "string" ? Date.parse(b.aus_am) : NaN;
    if (!isFinite(einMs) || !isFinite(ausMs) || ausMs <= einMs || ausMs > n || ausMs - einMs > H24) {
      return nein(400, "Die Zeiten passen nicht.", "Ende nach Beginn, nicht in der Zukunft, höchstens 24 Stunden.", "Die Uhrzeiten prüfen.", "zeit");
    }
    const pause = b.pause_min === void 0 || b.pause_min === null ? Number(s.data.pause_min) || 0 : ganz(b.pause_min, 0, 1440);
    if (pause === null || pause * 6e4 >= ausMs - einMs) {
      return nein(400, "Die Pause passt nicht.", "Die Pause ist kürzer als die ganze Zeit.", "Prüfen.", "pause");
    }
    const notiz = b.notiz === void 0 ? String(s.data.notiz || "") : textEin(b.notiz, 300);
    if (notiz === null) {
      return nein(400, "Die Notiz geht so nicht.", "Höchstens 300 Zeichen.", "Kürzen.", "text");
    }
    const u = await db.from("commons_stempel").update({
      ein_am: new Date(einMs).toISOString(),
      aus_am: new Date(ausMs).toISOString(),
      pause_min: pause,
      notiz: notiz,
      geaendert_von: ich.id,
      geaendert_am: new Date(n).toISOString()
    }).eq("id", s.data.id).select("id");
    if (u.error) {
      return String(u.error.code || "") === "23505" ? nein(409, "Dann wären zwei Stempel offen.", "Je Gruppe gibt es einen offenen Stempel.", "Neu laden.", "schon_ein") : fehler(u.error);
    }
    if (s.data.person !== ich.id) {
      try {
        await abh.push(s.data.person, {
          t: "stempel",
          title: "Zeit geändert: " + r.projekt.name,
          body: ich.name + " hat eine deiner Zeiten korrigiert."
        });
        await abh.stups(s.data.person, {
          t: "stempel"
        });
      } catch (_e) {}
    }
    return ok({
      id: s.data.id,
      minuten: gesamtMinuten(einMs, ausMs, pause)
    });
  }
  async function regelSetzen(ich, b) {
    const r = await rolleIn(b.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r) {
      return NICHT_DA();
    }
    if (!chef(r.rolle)) {
      return NUR_CHEFS();
    }
    if (!await mit054()) {
      return NICHT_EINGERICHTET();
    }
    const ja = x => x === true;
    if ([ b.frueh, b.abend, b.woche ].some(x => x !== void 0 && typeof x !== "boolean")) {
      return nein(400, "Die Regel geht so nicht.", "Jede Art ist an oder aus.", "Neu laden.", "regel");
    }
    const fu = b.frueh_um === void 0 ? 8 : ganz(b.frueh_um, 5, 12);
    const au = b.abend_um === void 0 ? 18 : ganz(b.abend_um, 14, 23);
    const wt = b.woche_tag === void 0 ? 5 : ganz(b.woche_tag, 1, 7);
    if (fu === null || au === null || wt === null) {
      return nein(400, "Die Uhrzeit passt nicht.", "Morgens 5 bis 12 Uhr, abends 14 bis 23 Uhr, Wochentag 1 bis 7.", "Prüfen.", "regel");
    }
    const zeile = {
      projekt: r.projekt.id,
      frueh: ja(b.frueh),
      abend: ja(b.abend),
      woche: ja(b.woche),
      frueh_um: fu,
      abend_um: au,
      woche_tag: wt,
      geaendert_von: ich.id,
      geaendert_am: new Date(jetzt()).toISOString()
    };
    const u = await db.from("commons_stempel_regeln").upsert(zeile, {
      onConflict: "projekt"
    }).select("projekt");
    if (u.error) {
      return fehler(u.error);
    }
    const was = [ zeile.frueh ? "morgens" : "", zeile.abend ? "abends" : "", zeile.woche ? "wöchentlich" : "" ].filter(Boolean);
    try {
      for (const l of await dabei(r.projekt.id)) {
        if (l.person === ich.id || l.rolle === "inhaber") {
          continue;
        }
        await abh.push(l.person, {
          t: "stempel",
          title: "Berichte: " + r.projekt.name,
          body: was.length ? ich.name + " bittet um einen Bericht " + was.join(", ") + "." : ich.name + " verlangt keine festen Berichte mehr."
        });
        await abh.stups(l.person, {
          t: "stempel"
        });
      }
    } catch (_e) {}
    return ok({
      regel: zeile
    });
  }
  async function planSetzen(ich, b) {
    const r = await rolleIn(b.projekt, ich.id);
    if (r === "fehler") {
      return STOERUNG();
    }
    if (!r) {
      return NICHT_DA();
    }
    if (!await mit056()) {
      return nein(503, "Die Automatik ist auf dem Server noch nicht eingerichtet.", "Die Datenbank kennt sie noch nicht (Wanderung 056).", "der Admin stellt sie live.", "nicht_eingerichtet");
    }
    const tage = planLesen(b.tage);
    if (!tage || typeof b.an !== "boolean") {
      return nein(400, "Der Plan passt so nicht.", "Je Arbeitstag: von vor bis, Pause kürzer als die Zeit (höchstens 4 Stunden).", "Die Zeiten prüfen.", "plan");
    }
    if (b.an && !Object.keys(tage).length) {
      return nein(400, "Kein Arbeitstag gewählt.", "Die Automatik braucht mindestens einen Tag.", "Einen Tag anhaken.", "plan");
    }
    const zeile = {
      projekt: r.projekt.id,
      person: ich.id,
      an: b.an,
      tage: tage,
      erinnert_ein: null,
      erinnert_aus: null,
      geaendert_am: new Date(jetzt()).toISOString()
    };
    const u = await db.from("commons_stempel_plan").upsert(zeile, {
      onConflict: "projekt,person"
    });
    if (u.error) {
      return fehler(u.error);
    }
    await abh.stups(ich.id, {
      t: "stempel"
    });
    return ok({
      plan: {
        an: b.an,
        tage: tage
      }
    });
  }
  async function planTakt() {
    if (!await mit056()) {
      return {};
    }
    const alle = await db.from("commons_stempel_plan").select("projekt, person, an, tage, erinnert_ein, erinnert_aus").eq("an", true).limit(5e3);
    if (alle.error || !alle.data || !alle.data.length) {
      return {};
    }
    const n = jetzt(), heute = wienTag(n), wd = String(wienUhr(n).wochentag), min = wienMinute(n);
    let geschickt = 0;
    for (const x of alle.data) {
      const tag = (planLesen(x.tage) || {})[wd];
      if (!tag) {
        continue;
      }
      const [von, bis, pause] = tag;
      const art = min >= bis && min < bis + PLAN_FENSTER && x.erinnert_aus !== heute ? "aus" : min >= von && min < Math.min(von + PLAN_FENSTER, bis) && x.erinnert_ein !== heute ? "ein" : "";
      if (!art) {
        continue;
      }
      const r = await rolleIn(x.projekt, x.person);
      if (r === "fehler" || !r) {
        continue;
      }
      const st = await db.from("commons_stempel").select("ein_am, aus_am").eq("projekt", x.projekt).eq("person", x.person).gte("ein_am", new Date(n - 24 * 36e5).toISOString()).limit(50);
      if (st.error) {
        continue;
      }
      const offen = (st.data || []).some(s => !s.aus_am);
      const heuteSchon = (st.data || []).some(s => wienTag(Date.parse(s.ein_am)) === heute);
      if (art === "ein" ? offen || heuteSchon : !offen) {
        continue;
      }
      const feld = art === "ein" ? "erinnert_ein" : "erinnert_aus";
      const m = await db.from("commons_stempel_plan").update({
        [feld]: heute
      }).eq("projekt", x.projekt).eq("person", x.person).or(feld + ".is.null," + feld + ".neq." + heute).select("person");
      if (m.error || !m.data || !m.data.length) {
        continue;
      }
      try {
        await abh.push(x.person, art === "ein" ? {
          t: "stempel",
          title: "Jetzt einstempeln: " + r.projekt.name,
          body: "Laut Plan ab " + uhrText(von) + ". Antippen und bestätigen."
        } : {
          t: "stempel",
          title: "Jetzt ausstempeln: " + r.projekt.name,
          body: "Laut Plan bis " + uhrText(bis) + (pause ? ", Pause " + pause + " min" : "") + ". Antippen und bestätigen."
        });
        await abh.stups(x.person, {
          t: "stempel"
        });
      } catch (_e) {}
      geschickt++;
    }
    return geschickt ? {
      stempel_plan: geschickt
    } : {};
  }
  async function takt() {
    let plan = {};
    try {
      plan = await planTakt();
    } catch (_e) {
      plan = {
        stempel_plan_fehler: true
      };
    }
    return Object.assign(await berichtTakt(), plan);
  }
  async function berichtTakt() {
    if (!await mit054()) {
      return {
        stempel: "ohne_054"
      };
    }
    const rg = await db.from("commons_stempel_regeln").select("projekt, frueh, abend, woche, frueh_um, abend_um, woche_tag").or("frueh.eq.true,abend.eq.true,woche.eq.true").limit(2e3);
    if (rg.error || !rg.data || !rg.data.length) {
      return {
        stempel_erinnert: 0
      };
    }
    const n = jetzt(), heute = wienTag(n), montag = montagVon(heute), uhrJ = wienUhr(n);
    let geschickt = 0;
    for (const regel of rg.data) {
      const arten = faelligNach(regel, uhrJ, {}).filter(a => a !== "frueh" || uhrJ.stunde < Number(regel.frueh_um) + 3).filter(a => a === "frueh" || uhrJ.stunde < Math.min(24, Number(regel.abend_um) + 3)).filter(a => a !== "woche" || uhrJ.wochentag === Number(regel.woche_tag));
      if (!arten.length) {
        continue;
      }
      const p = await db.from("commons_projekte").select("id, name, geloescht_am, archiviert_am").eq("id", regel.projekt).maybeSingle();
      if (p.error || !p.data || p.data.geloescht_am || p.data.archiviert_am) {
        continue;
      }
      const leute = (await dabei(regel.projekt)).filter(l => l.rolle !== "inhaber");
      if (!leute.length) {
        continue;
      }
      const be = await db.from("commons_stempel_berichte").select("person, tag, art").eq("projekt", regel.projekt).gte("tag", montag).limit(5e3);
      const er = await db.from("commons_stempel_erinnert").select("person, art, tag").eq("projekt", regel.projekt).gte("tag", montag).limit(5e3);
      if (be.error || er.error) {
        continue;
      }
      for (const art of arten) {
        const tagA = art === "woche" ? montag : heute;
        for (const l of leute) {
          if ((be.data || []).some(x => x.person === l.person && x.art === art && x.tag === tagA)) {
            continue;
          }
          if ((er.data || []).some(x => x.person === l.person && x.art === art && x.tag === tagA)) {
            continue;
          }
          const ins = await db.from("commons_stempel_erinnert").insert({
            projekt: regel.projekt,
            person: l.person,
            art: art,
            tag: tagA
          }).select("person");
          if (ins.error) {
            continue;
          }
          try {
            await abh.push(l.person, {
              t: "stempel",
              title: ART_NAME[art] + ": " + p.data.name,
              body: "Bitte den " + ART_NAME[art] + " abgeben: Text, Sprachnachricht oder ein Foto vom Papier."
            });
            await abh.stups(l.person, {
              t: "stempel"
            });
          } catch (_e) {}
          geschickt++;
        }
      }
    }
    return {
      stempel_erinnert: geschickt
    };
  }
  const AKTIONEN = {
    stempel_uebersicht: ich => uebersicht(ich),
    stempel_ein: ein,
    stempel_aus: aus,
    stempel_bericht: bericht,
    stempel_liste: liste,
    stempel_bericht_holen: berichtHolen,
    stempel_korrektur: korrektur,
    stempel_regel_setzen: regelSetzen,
    stempel_plan_setzen: planSetzen
  };
  async function ausfuehren(ich, aktion, body) {
    const f = Object.prototype.hasOwnProperty.call(AKTIONEN, aktion) ? AKTIONEN[aktion] : null;
    if (!f) {
      return {
        status: 400,
        daten: {
          error: "Unbekannte Aktion."
        }
      };
    }
    try {
      return await f(ich, body && typeof body === "object" ? body : {});
    } catch (_e) {
      return STOERUNG();
    }
  }
  return {
    ausfuehren: ausfuehren,
    takt: takt
  };
}
