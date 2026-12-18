export const SCHRITTE_MAX = 30;

export const SCHRITT_ANTEILE_MAX = 50;

export const EMPFAENGER_MAX = 50;

export const NAME_MAX = 40;

export const NOTIZ_MAX = 80;

const S_VOLL = 1e4;

const S_MAX_CENT = 1e10;

const S_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const S_UNSICHTBAR = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/u;

function sNein(code, fehler, index) {
  return {
    ok: false,
    code: code,
    fehler: fehler,
    index: index
  };
}

function sTextLesen(x, max, leerOk) {
  if (x === void 0 || x === null) {
    return leerOk ? "" : null;
  }
  if (typeof x !== "string" || S_UNSICHTBAR.test(x)) {
    return null;
  }
  const t = x.replace(/\s+/g, " ").trim();
  if (!t && !leerOk) {
    return null;
  }
  return Array.from(t).length > max ? null : t;
}

export function keyLesen(x, personen) {
  if (typeof x !== "string") {
    return null;
  }
  if (x.slice(0, 2) === "m:") {
    const id = x.slice(2).toLowerCase();
    if (!S_UUID.test(id) || personen && !personen.has(id)) {
      return null;
    }
    return "m:" + id;
  }
  if (x.slice(0, 2) === "n:") {
    const n = sTextLesen(x.slice(2), NAME_MAX, false);
    return n === null ? null : "n:" + n;
  }
  return null;
}

function sZiel(x) {
  return x === "topf" ? "topf" : null;
}

export function schritteRechnen(eingabe) {
  const e = eingabe && typeof eingabe === "object" ? eingabe : {};
  const einnahmen = ganz(e.einnahmen, 0, S_MAX_CENT);
  if (einnahmen === null) {
    return sNein("betrag", "Der Betrag zum Verteilen ist ungültig.", null);
  }
  if (!Array.isArray(e.schritte)) {
    return sNein("form", "Die Schritte fehlen.", null);
  }
  const liste = e.schritte;
  if (!liste.length) {
    return sNein("leer", "Es gibt noch keinen Schritt.", null);
  }
  if (liste.length > SCHRITTE_MAX) {
    return sNein("zu_viele", "Höchstens " + SCHRITTE_MAX + " Schritte.", null);
  }
  const personen = e.personen instanceof Set ? e.personen : null;
  const stand = new Map;
  const namen = new Map;
  let topf = einnahmen;
  const raus = [];
  const anmelden = key => {
    if (stand.has(key)) {
      return null;
    }
    if (key.slice(0, 2) === "n:") {
      const klein = key.slice(2).toLowerCase();
      const da = namen.get(klein);
      if (da !== void 0 && da !== key) {
        return "doppelt";
      }
      namen.set(klein, key);
    }
    if (stand.size >= EMPFAENGER_MAX) {
      return "zu_viele";
    }
    stand.set(key, 0);
    return null;
  };
  for (let i = 0; i < liste.length; i++) {
    const s = liste[i];
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      return sNein("form", "Schritt " + (i + 1) + " ist unlesbar.", i);
    }
    const notiz = sTextLesen(s.notiz, NOTIZ_MAX, true);
    if (notiz === null) {
      return sNein("text", "Die Notiz in Schritt " + (i + 1) + " geht so nicht (höchstens " + NOTIZ_MAX + " Zeichen).", i);
    }
    if (s.art === "abzug") {
      const von = sZiel(s.von) || keyLesen(s.von, personen);
      const an = sZiel(s.an) || keyLesen(s.an, personen);
      if (!von || !an) {
        return sNein("person", "In Schritt " + (i + 1) + " fehlt, von wem oder an wen.", i);
      }
      if (von === an) {
        return sNein("form", "In Schritt " + (i + 1) + " geht das Geld an dieselbe Stelle zurück.", i);
      }
      if (von !== "topf" && !stand.has(von)) {
        return sNein("person", "In Schritt " + (i + 1) + " wird bei jemandem abgezogen, der bis dahin nichts bekommt.", i);
      }
      const hatCent = s.cent !== void 0 && s.cent !== null, hatBp = s.bp !== void 0 && s.bp !== null;
      if (hatCent === hatBp) {
        return sNein("form", "Schritt " + (i + 1) + " braucht entweder einen Betrag oder einen Prozentsatz.", i);
      }
      const basis = von === "topf" ? topf : stand.get(von);
      let cent;
      const zeile = {
        art: "abzug",
        von: von,
        an: an
      };
      if (hatCent) {
        const c = ganz(s.cent, 0, S_MAX_CENT);
        if (c === null) {
          return sNein("betrag", "Der Betrag in Schritt " + (i + 1) + " ist ungültig.", i);
        }
        if (c > basis) {
          return sNein("ueberverteilt", "In Schritt " + (i + 1) + " geht mehr ab, als da ist.", i);
        }
        cent = c;
        zeile.cent = c;
      } else {
        const bp = ganz(s.bp, 0, S_VOLL);
        if (bp === null) {
          return sNein("prozent", "Der Prozentsatz in Schritt " + (i + 1) + " ist ungültig (0 bis 100 %).", i);
        }
        const z = basis * bp;
        cent = (z - z % S_VOLL) / S_VOLL;
        zeile.bp = bp;
      }
      if (an !== "topf") {
        const f = anmelden(an);
        if (f === "doppelt") {
          return sNein("doppelt", "Zwei Empfänger heißen gleich (Groß- und Kleinschreibung zählt nicht).", i);
        }
        if (f === "zu_viele") {
          return sNein("zu_viele", "Höchstens " + EMPFAENGER_MAX + " Empfänger.", i);
        }
      }
      if (von === "topf") {
        topf -= cent;
      } else {
        stand.set(von, stand.get(von) - cent);
      }
      if (an === "topf") {
        topf += cent;
      } else {
        stand.set(an, stand.get(an) + cent);
      }
      zeile.basis = basis;
      zeile.betrag = cent;
      if (notiz) {
        zeile.notiz = notiz;
      }
      raus.push(zeile);
      continue;
    }
    if (s.art === "verteilen") {
      if (!Array.isArray(s.anteile) || !s.anteile.length) {
        return sNein("leer", "Schritt " + (i + 1) + " verteilt an niemanden.", i);
      }
      if (s.anteile.length > SCHRITT_ANTEILE_MAX) {
        return sNein("zu_viele", "Höchstens " + SCHRITT_ANTEILE_MAX + " Empfänger je Schritt.", i);
      }
      const teile = [];
      const hier = new Set;
      let summe = 0;
      for (const t of s.anteile) {
        if (!t || typeof t !== "object") {
          return sNein("form", "Ein Anteil in Schritt " + (i + 1) + " ist unlesbar.", i);
        }
        const an = keyLesen(t.an, personen);
        if (!an) {
          return sNein("person", "In Schritt " + (i + 1) + " fehlt bei einem Anteil, an wen.", i);
        }
        if (hier.has(an)) {
          return sNein("doppelt", "In Schritt " + (i + 1) + " steht jemand zweimal.", i);
        }
        hier.add(an);
        const bp = ganz(t.bp, 0, S_VOLL);
        if (bp === null) {
          return sNein("prozent", "Ein Prozentsatz in Schritt " + (i + 1) + " ist ungültig (0 bis 100 %).", i);
        }
        summe += bp;
        teile.push({
          an: an,
          bp: bp
        });
      }
      if (summe > S_VOLL) {
        return sNein("ueberverteilt", "In Schritt " + (i + 1) + " sind es zusammen mehr als 100 %.", i);
      }
      for (const t of teile) {
        const f = anmelden(t.an);
        if (f === "doppelt") {
          return sNein("doppelt", "Zwei Empfänger heißen gleich (Groß- und Kleinschreibung zählt nicht).", i);
        }
        if (f === "zu_viele") {
          return sNein("zu_viele", "Höchstens " + EMPFAENGER_MAX + " Empfänger.", i);
        }
      }
      const basis = topf;
      const zZiel = basis * summe;
      const soll = (zZiel - zZiel % S_VOLL) / S_VOLL;
      const e2 = teile.map((t, j) => {
        const z = basis * t.bp;
        const rest = z % S_VOLL;
        return {
          c: (z - rest) / S_VOLL,
          rest: rest,
          j: j
        };
      });
      let ist = 0;
      for (const x of e2) {
        ist += x.c;
      }
      const sortiert = e2.slice().sort((a, b) => b.rest - a.rest || a.j - b.j);
      for (let k = 0; k < soll - ist && k < sortiert.length; k++) {
        sortiert[k].c += 1;
      }
      teile.forEach((t, j) => {
        stand.set(t.an, stand.get(t.an) + e2[j].c);
      });
      topf -= soll;
      const zeile = {
        art: "verteilen",
        basis: basis,
        betrag: soll,
        anteile: teile.map((t, j) => ({
          an: t.an,
          bp: t.bp,
          betrag: e2[j].c
        }))
      };
      if (notiz) {
        zeile.notiz = notiz;
      }
      raus.push(zeile);
      continue;
    }
    return sNein("form", "Schritt " + (i + 1) + " ist weder Abzug noch Verteilen.", i);
  }
  const empfaenger = [];
  let verteilt = 0;
  stand.forEach((cent, key) => {
    empfaenger.push({
      key: key,
      cent: cent
    });
    verteilt += cent;
  });
  return {
    ok: true,
    empfaenger: empfaenger,
    offen: topf,
    verteilt: verteilt,
    rechenweg: {
      v: 1,
      start: einnahmen,
      schritte: raus
    }
  };
}

export function schritteZuPosten(e) {
  const r = schritteRechnen({
    einnahmen: e.einnahmen,
    schritte: e.schritte,
    personen: e.personen
  });
  if (!r.ok) {
    return r;
  }
  const posten = r.empfaenger.map(x => x.key.slice(0, 2) === "m:" ? {
    art: "mitglied",
    person: x.key.slice(2),
    bezeichnung: "",
    cent: x.cent
  } : {
    art: "posten",
    person: null,
    bezeichnung: x.key.slice(2),
    cent: x.cent
  });
  return {
    ok: true,
    posten: posten,
    offen: r.offen,
    rechenweg: r.rechenweg
  };
}

export const KASSA_SCHRITT_HOCH = [ "kassa_unterschreiben", "kassa_inhaber_uebergeben", "kassa_abrechnung_oeffnen", "kassa_erhalten" ];

export const KASSA_SCHRITT_HOCH_WENN = {
  kassa_entfernen: "der Inhaber tritt selbst aus (dann folgt ein anderer), oder er entfernt einen Chef oder zieht eine Chef-Einladung zurueck",
  kassa_rolle_setzen: "jede echte Aenderung, Chef zu Mitarbeiter und umgekehrt, auch bei offenen Einladungen",
  kassa_einladen: "Einladung als Chef, oder eine offene Chef-Einladung wird zur Mitarbeiter-Einladung"
};

export const KASSA_LESEND = [ "kassa_uebersicht", "kassa_holen", "kassa_abrechnung_holen", "kassa_raum_stand", "kassa_meine_anteile", "kassa_ordner_liste", "kassa_ordner_holen", "kassa_gesamt" ];

export const KASSA_MAX_CENT = 1e10;

export const KASSA_MAX_POSTEN = 50;

export const KASSA_VOLL_BP = 1e4;

export const KASSA_MAX_LEUTE = 100;

export const PROGRAMME = {
  "ledger-board": "Ledger Board",
  "receipt-capture": "Receipt Capture",
  "team-planner": "Team Planner",
  "commons-store": "COMMONS Store",
  saldo: "Saldo"
};

const PROGRAMM_IDS = Object.keys(PROGRAMME);

const PLATZ_STAENDE = [ "eingeladen", "dabei", "angefragt" ];

const ANFRAGE_PAUSE_MS = 24 * 36e5;

export function istProgramm(x) {
  return typeof x === "string" && Object.prototype.hasOwnProperty.call(PROGRAMME, x);
}

export const RAUM_MAX_OFFENE = 300;

export const VORSCHLAG_MAX_BYTES = 6e4;

export const RAUM_MAX_TAGE = 400;

const RAUM_KENNUNG = /^[A-Za-z0-9._:-]{1,80}$/;

const RAUM_SCHLUESSEL = /^[A-Za-z0-9_-]{1,40}$/;

const RAUM_FELDER = [ "kassa", "stichtag", "mitnehmen", "basis", "von", "liste", "filter", "ergebnis", "ausgewertet", "ausgewertet_ergebnis", "nachgeholt", "nachgeholt_ergebnis", "nachtrag", "nachtrag_ergebnis", "mitgenommen", "mitgenommen_betrag", "weg", "weg_betrag", "unklar", "offene" ];

const WIEN_TAG = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Vienna",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

export function wienTag(ms) {
  const t = WIEN_TAG.format(new Date(ms));
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : new Date(ms).toISOString().slice(0, 10);
}

export function istTag(t) {
  if (typeof t !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    return false;
  }
  const d = new Date(t + "T00:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

export function tagPlus(t, n) {
  const d = new Date(t + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function tagText(t) {
  return istTag(t) ? t.slice(8, 10) + "." + t.slice(5, 7) + "." + t.slice(0, 4) : "";
}

export function zeitraumText(von, bis) {
  if (!istTag(von) || !istTag(bis)) {
    return "";
  }
  if (von === bis) {
    return tagText(von);
  }
  if (von.slice(0, 4) === bis.slice(0, 4)) {
    return von.slice(8, 10) + "." + von.slice(5, 7) + ".-" + tagText(bis);
  }
  return tagText(von) + "-" + tagText(bis);
}

export function zeitraumFrei(von, bis, heute) {
  if (!istTag(von) || !istTag(bis)) {
    return "Erster und letzter Tag sind je ein Tag im Kalender.";
  }
  if (von < "2020-01-01") {
    return "Der erste Tag liegt vor 2020.";
  }
  if (bis < von) {
    return "Der letzte Tag liegt vor dem ersten.";
  }
  if (tagPlus(von, RAUM_MAX_TAGE - 1) < bis) {
    return "Höchstens " + RAUM_MAX_TAGE + " Tage auf einmal.";
  }
  if (bis > tagPlus(heute, 366)) {
    return "Der letzte Tag liegt mehr als ein Jahr in der Zukunft.";
  }
  return {
    von: von,
    bis: bis
  };
}

export const REGEL_MAX_POSTEN = 50;

export function monatPlus(m, n) {
  const j = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)) - 1 + n;
  const y = j + Math.floor(mo / 12), mm = (mo % 12 + 12) % 12 + 1;
  return y + "-" + (mm < 10 ? "0" : "") + mm;
}

export function monatLetzter(m) {
  return new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
}

export function istRegel(r) {
  const x = r;
  return !!x && typeof x === "object" && !Array.isArray(x) && x.v === 1 && (x.modus === "prozent" || x.modus === "betrag" || x.modus === "stufen" && Array.isArray(x.schritte)) && Array.isArray(x.posten) && typeof x.mitnehmen === "boolean" && typeof x.ab === "string" && MONAT.test(x.ab);
}

export function schritteEingabe(rechenweg) {
  const l = rechenweg && Array.isArray(rechenweg.schritte) ? rechenweg.schritte : [];
  return l.map(s => {
    const z = s.art === "verteilen" ? {
      art: "verteilen",
      anteile: (s.anteile || []).map(t => ({
        an: t.an,
        bp: t.bp
      }))
    } : Object.assign({
      art: "abzug",
      von: s.von,
      an: s.an
    }, typeof s.cent === "number" ? {
      cent: s.cent
    } : {
      bp: s.bp
    });
    if (typeof s.notiz === "string" && s.notiz) {
      z.notiz = s.notiz;
    }
    return z;
  });
}

export function regelFaellig(r, heute, schon) {
  if (!istRegel(r) || !istTag(heute)) {
    return null;
  }
  const vorig = monatPlus(heute.slice(0, 7), -1);
  return vorig >= r.ab && !schon.has(vorig) ? vorig : null;
}

export function regelNaechste(r, heute, schon) {
  if (!istRegel(r) || !istTag(heute)) {
    return null;
  }
  const f = regelFaellig(r, heute, schon);
  if (f) {
    return {
      datum: heute,
      monat: f,
      faellig: true
    };
  }
  let m = heute.slice(0, 7);
  if (m < r.ab) {
    m = r.ab;
  }
  while (schon.has(m)) {
    m = monatPlus(m, 1);
  }
  return {
    datum: monatPlus(m, 1) + "-01",
    monat: m,
    faellig: false
  };
}

export function regelEingabe(b, kontext) {
  if (!b || typeof b !== "object" || Array.isArray(b)) {
    return "Die Regel fehlt.";
  }
  if (b.modus === "stufen") {
    if (b.mitnehmen !== void 0 && typeof b.mitnehmen !== "boolean") {
      return "Offene Buchungen mitnehmen ist weder ja noch nein.";
    }
    let betragS = null;
    if (b.betrag_cent !== void 0 && b.betrag_cent !== null) {
      if (kontext.raum) {
        return "In einem Raum kommt der Betrag aus dem Programm.";
      }
      betragS = ganz(b.betrag_cent, 1, KASSA_MAX_CENT);
      if (betragS === null) {
        return "Der feste Monatsbetrag ist ungültig (ganze Cent, mindestens 0,01 EUR).";
      }
    }
    const erlaubtS = new Set(kontext.dabei.filter(d => !d.ohne_anteil).map(d => d.person));
    const rs = schritteRechnen({
      einnahmen: betragS === null ? KASSA_MAX_CENT : betragS,
      schritte: b.schritte,
      personen: erlaubtS
    });
    if (!rs.ok) {
      return rs.fehler;
    }
    const abS = istRegel(kontext.vorher) ? kontext.vorher.ab : kontext.heute.slice(0, 7);
    return {
      v: 1,
      modus: "stufen",
      posten: [],
      schritte: schritteEingabe(rs.rechenweg),
      mitnehmen: kontext.raum && b.mitnehmen === true,
      betrag_cent: betragS,
      ab: abS,
      von: kontext.ich,
      am: kontext.am
    };
  }
  const modus = b.modus === "prozent" ? "prozent" : b.modus === "betrag" ? "betrag" : "";
  if (!modus) {
    return "Bitte Prozent oder Beträge wählen.";
  }
  if (!Array.isArray(b.posten) || b.posten.length > REGEL_MAX_POSTEN) {
    return "Höchstens " + REGEL_MAX_POSTEN + " Personen.";
  }
  const erlaubt = new Set(kontext.dabei.filter(d => !d.ohne_anteil).map(d => d.person));
  const gesehen = new Set;
  const posten = [];
  let summe = 0;
  for (const p of b.posten) {
    if (!p || typeof p !== "object" || typeof p.person !== "string" || !UUID.test(p.person)) {
      return "Eine Zeile nennt keine Person.";
    }
    const person = p.person.toLowerCase();
    if (!erlaubt.has(person)) {
      return "Anteile bekommen nur Mitglieder, die dabei sind und nicht „ohne Anteil“.";
    }
    if (gesehen.has(person)) {
      return "Eine Person steht zweimal in der Aufteilung.";
    }
    gesehen.add(person);
    if (modus === "prozent") {
      const bp = ganz(p.bp, 0, KASSA_VOLL_BP);
      if (bp === null) {
        return "Ein Prozentsatz ist ungültig (0 bis 100 %, höchstens zwei Nachkommastellen).";
      }
      summe += bp;
      posten.push({
        person: person,
        bp: bp
      });
    } else {
      const cent = ganz(p.cent, 0, KASSA_MAX_CENT);
      if (cent === null) {
        return "Ein Betrag ist ungültig (ganze Cent, nicht negativ).";
      }
      summe += cent;
      posten.push({
        person: person,
        cent: cent
      });
    }
  }
  if (modus === "prozent" && summe > KASSA_VOLL_BP) {
    return "Zusammen sind es mehr als 100 %.";
  }
  if (modus === "betrag" && summe > KASSA_MAX_CENT) {
    return "Zusammen ist es zu viel.";
  }
  if (b.mitnehmen !== void 0 && typeof b.mitnehmen !== "boolean") {
    return "Offene Buchungen mitnehmen ist weder ja noch nein.";
  }
  const mitnehmen = kontext.raum && b.mitnehmen === true;
  let betrag = null;
  if (b.betrag_cent !== void 0 && b.betrag_cent !== null) {
    if (kontext.raum) {
      return "In einem Raum kommt der Betrag aus dem Programm.";
    }
    betrag = ganz(b.betrag_cent, 1, KASSA_MAX_CENT);
    if (betrag === null) {
      return "Der feste Monatsbetrag ist ungültig (ganze Cent, mindestens 0,01 EUR).";
    }
  }
  if (modus === "betrag" && betrag !== null && summe > betrag) {
    return "Die festen Beträge sind zusammen mehr als der Monatsbetrag.";
  }
  const ab = istRegel(kontext.vorher) ? kontext.vorher.ab : kontext.heute.slice(0, 7);
  return {
    v: 1,
    modus: modus,
    posten: posten,
    mitnehmen: mitnehmen,
    betrag_cent: betrag,
    ab: ab,
    von: kontext.ich,
    am: kontext.am
  };
}

export function regelAufteilung(r, dabei, einnahmen) {
  if (r.modus === "stufen") {
    return null;
  }
  const erlaubt = new Set(dabei.filter(d => !d.ohne_anteil).map(d => d.person));
  const inh = dabei.find(d => d.rolle === "inhaber" && !d.ohne_anteil) || null;
  const l = r.posten.filter(p => erlaubt.has(p.person)).map(p => ({
    person: p.person,
    bp: r.modus === "prozent" ? Number(p.bp) || 0 : null,
    cent: r.modus === "betrag" ? Number(p.cent) || 0 : null
  }));
  if (r.modus === "prozent") {
    let s2 = 0;
    l.forEach(p => {
      s2 += p.bp;
    });
    const rest2 = KASSA_VOLL_BP - s2;
    if (rest2 > 0 && inh) {
      const z = l.find(p => p.person === inh.person);
      if (z) {
        z.bp = z.bp + rest2;
      } else {
        l.unshift({
          person: inh.person,
          bp: rest2,
          cent: null
        });
      }
    }
    return {
      modus: "prozent",
      posten: l
    };
  }
  let s = 0;
  l.forEach(p => {
    s += p.cent;
  });
  if (s > einnahmen) {
    return null;
  }
  const rest = einnahmen - s;
  if (rest > 0 && inh) {
    const z = l.find(p => p.person === inh.person);
    if (z) {
      z.cent = z.cent + rest;
    } else {
      l.unshift({
        person: inh.person,
        bp: null,
        cent: rest
      });
    }
  }
  return {
    modus: "betrag",
    posten: l
  };
}

export function regelVorlage(r, dabei) {
  if (r.modus === "stufen") {
    return [];
  }
  const a = regelAufteilung(r, dabei, KASSA_MAX_CENT);
  const l = a && r.modus === "prozent" ? a.posten : r.posten.filter(p => dabei.some(d => d.person === p.person && !d.ohne_anteil)).map(p => ({
    person: p.person,
    bp: null,
    cent: Number(p.cent) || 0
  }));
  return l.map(p => r.modus === "prozent" ? {
    art: "mitglied",
    person: p.person,
    modus: "prozent",
    bp: p.bp
  } : {
    art: "mitglied",
    person: p.person,
    modus: "betrag",
    cent: p.cent
  });
}

export const ANTEILE_MAX = 500;

export function wienMonat(iso) {
  const ms = Date.parse(String(iso || ""));
  return isNaN(ms) ? null : wienTag(ms).slice(0, 7);
}

export function anteileSummen(zeilen, heuteMs) {
  const monat = wienTag(heuteMs).slice(0, 7);
  const jahr = monat.slice(0, 4);
  let gesamt = 0, imJahr = 0, imMonat = 0, aus = 0, nErh = 0, nAus = 0;
  for (const z of zeilen) {
    if (!Number.isSafeInteger(z.cent) || z.cent < 0) {
      continue;
    }
    if (z.stand === "erhalten") {
      gesamt += z.cent;
      nErh++;
      const m = wienMonat(z.datum);
      if (m && m.slice(0, 4) === jahr) {
        imJahr += z.cent;
      }
      if (m === monat) {
        imMonat += z.cent;
      }
    } else if (z.stand === "offen" || z.stand === "unterschrieben" || z.stand === "einwand") {
      aus += z.cent;
      nAus++;
    }
  }
  return {
    gesamt: gesamt,
    jahr: imJahr,
    monat: imMonat,
    ausstehend: aus,
    anzahl_erhalten: nErh,
    anzahl_ausstehend: nAus,
    heute_jahr: jahr,
    heute_monat: monat
  };
}

export function raumVerteilen(ergebnis, vortragen, vortragVorher) {
  if (!Number.isSafeInteger(ergebnis) || Math.abs(ergebnis) > KASSA_MAX_CENT) {
    return null;
  }
  const vv = vortragen && Number.isSafeInteger(vortragVorher) && vortragVorher <= 0 && vortragVorher >= -KASSA_MAX_CENT ? vortragVorher : 0;
  const v = ergebnis + vv;
  const einnahmen = (vortragen ? Math.max(v, 0) : Math.max(ergebnis, 0)) || 0;
  const nachher = (vortragen ? Math.min(v, 0) : 0) || 0;
  if (einnahmen > KASSA_MAX_CENT || nachher < -KASSA_MAX_CENT) {
    return null;
  }
  return {
    einnahmen: einnahmen,
    vortrag_nachher: nachher
  };
}

export const STAND_MAX_BYTES = 65536;

export const STAND_MAX_ANZAHL = 1e6;

const STAND_FELDER = [ "von", "bis", "ausgewertet", "ausgewertet_ergebnis", "nachgeholt", "nachgeholt_ergebnis", "nachtrag", "nachtrag_ergebnis", "weg_betrag", "offen", "offen_betrag", "unklar", "ergebnis" ];

export function standPruefen(s, kontext) {
  if (!s || typeof s !== "object" || Array.isArray(s)) {
    return null;
  }
  let roh = "";
  try {
    roh = JSON.stringify(s);
  } catch (_e) {
    return null;
  }
  if (roh.length > STAND_MAX_BYTES) {
    return null;
  }
  const o = s;
  const keys = Object.keys(o);
  if (keys.length !== STAND_FELDER.length || keys.some(k => STAND_FELDER.indexOf(k) < 0)) {
    return null;
  }
  if (!istTag(o.von) || !istTag(o.bis) || o.von !== kontext.von || o.bis > kontext.heute || o.bis < tagPlus(kontext.heute, -1) || o.bis < o.von) {
    return null;
  }
  const anz = x => typeof x === "number" && Number.isSafeInteger(x) && x >= 0 && x <= STAND_MAX_ANZAHL;
  const betrag = (x, min, max) => typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max;
  const M = KASSA_MAX_CENT;
  if (!anz(o.ausgewertet) || !anz(o.nachgeholt) || !anz(o.nachtrag) || !anz(o.offen) || !anz(o.unklar)) {
    return null;
  }
  if (!betrag(o.ausgewertet_ergebnis, -M, M) || !betrag(o.nachgeholt_ergebnis, -M, M) || !betrag(o.nachtrag_ergebnis, -M, M) || !betrag(o.weg_betrag, 0, M) || !betrag(o.offen_betrag, 0, M * RAUM_MAX_OFFENE) || !betrag(o.ergebnis, -M, M)) {
    return null;
  }
  if (o.ergebnis !== o.ausgewertet_ergebnis + o.nachgeholt_ergebnis + o.nachtrag_ergebnis - o.weg_betrag) {
    return null;
  }
  const v = raumVerteilen(o.ergebnis, kontext.vortragen, kontext.vortragVorher);
  if (!v) {
    return null;
  }
  const aus = {};
  STAND_FELDER.forEach(k => {
    aus[k] = o[k];
  });
  aus.vortragen = kontext.vortragen;
  aus.vortrag_vorher = kontext.vortragen ? kontext.vortragVorher : 0;
  aus.einnahmen = v.einnahmen;
  aus.vortrag_nachher = v.vortrag_nachher;
  return aus;
}

function raumNein(status, satz, warum, tun, code) {
  return {
    ok: false,
    status: status,
    satz: satz,
    warum: warum,
    tun: tun,
    code: code
  };
}

export function raumBauen(b, kontext) {
  const FORM_SATZ = "Die Abrechnung kam nicht in der vereinbarten Form an. Angelegt wurde nichts.";
  const FORM_TUN = "Die Seite neu laden und noch einmal abrechnen. Bleibt es, Claude Bescheid geben.";
  const form = warum => raumNein(400, FORM_SATZ, warum, FORM_TUN, "raum_form");
  if (!b || typeof b !== "object" || Array.isArray(b)) {
    return form("Der Inhalt fehlt.");
  }
  const fremd = Object.keys(b).filter(k => RAUM_FELDER.indexOf(k) < 0);
  if (fremd.length) {
    return form("Unbekannte Felder: " + fremd.slice(0, 5).join(", ").slice(0, 120) + ".");
  }
  const basis = kontext.basis;
  if ((b.basis === void 0 ? null : b.basis) !== (basis ? basis.id : null)) {
    return raumNein(409, "Inzwischen hat sich der Zeitraum geändert.", "Seit du die Zahlen geholt hast, wurde abgerechnet oder der Beginn geändert. Gerechnet wurde mit einem alten Stand.", "Die Kassa neu laden; die Zahlen werden neu geholt.", "raum_veraltet");
  }
  if (!istTag(b.von)) {
    return raumNein(400, "Bitte den ersten Tag wählen.", "Der Zeitraum beginnt an einem Tag im Kalender.", "Den ersten Tag auswählen.", "raum_von");
  }
  if (b.von < kontext.von) {
    return raumNein(409, "Der Zeitraum beginnt vor dem Ende der letzten Abrechnung.", "Bis " + tagText(tagPlus(kontext.von, -1)) + " ist schon abgerechnet. Jeder Tag kommt höchstens einmal in eine Abrechnung.", "Einen ersten Tag ab dem " + tagText(kontext.von) + " wählen; die Kassa neu laden, wenn inzwischen abgerechnet wurde.", "raum_von");
  }
  if (!istTag(b.stichtag)) {
    return raumNein(400, "Bitte einen Stichtag wählen.", "Der Stichtag ist ein Tag im Kalender.", "Den Stichtag auswählen.", "raum_stichtag");
  }
  if (b.stichtag > kontext.heute) {
    return raumNein(400, "Der Stichtag liegt in der Zukunft.", "Abgerechnet wird nur, was schon passiert ist. Spätestens heute.", "Einen Tag bis heute wählen.", "raum_stichtag");
  }
  if (b.stichtag < b.von) {
    return raumNein(400, "Der letzte Tag liegt vor dem ersten (" + tagText(b.von) + ").", "Ein Zeitraum geht vom ersten bis zum letzten Tag.", "Einen letzten Tag ab dem " + tagText(b.von) + " wählen.", "raum_stichtag");
  }
  if (tagPlus(b.von, RAUM_MAX_TAGE - 1) < b.stichtag) {
    return raumNein(400, "Der Zeitraum ist länger als " + RAUM_MAX_TAGE + " Tage.", "So lange Zeiträume rechnet eine Abrechnung nicht auf einmal.", "Öfter abrechnen.", "raum_lang");
  }
  if (typeof b.mitnehmen !== "boolean") {
    return form('Der Schalter "offene Buchungen mitnehmen" ist weder ja noch nein.');
  }
  if (typeof b.liste !== "string" || !RAUM_SCHLUESSEL.test(b.liste)) {
    return form("Die Liste des Programms fehlt.");
  }
  const filter = {};
  if (b.filter !== void 0 && b.filter !== null) {
    if (typeof b.filter !== "object" || Array.isArray(b.filter)) {
      return form("Der Ausschnitt ist kein Objekt.");
    }
    const ks = Object.keys(b.filter);
    if (ks.length > 4) {
      return form("Der Ausschnitt hat zu viele Teile.");
    }
    for (const k of ks.sort()) {
      const v = b.filter[k];
      if (!RAUM_SCHLUESSEL.test(k) || typeof v !== "string" || v.length > 80 || UNSICHTBAR.test(v)) {
        return form("Der Ausschnitt ist unlesbar.");
      }
      filter[k] = v;
    }
  }
  const zahl = (k, min, max) => {
    const v = b[k];
    return typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max ? v || 0 : null;
  };
  const M = KASSA_MAX_CENT;
  const n = {};
  const grenzen = [ [ "ergebnis", -M, M ], [ "ausgewertet", 0, 1e6 ], [ "ausgewertet_ergebnis", -M, M ], [ "nachgeholt", 0, RAUM_MAX_OFFENE ], [ "nachgeholt_ergebnis", -M, M ], [ "nachtrag", 0, RAUM_MAX_OFFENE ], [ "nachtrag_ergebnis", -M, M ], [ "mitgenommen", 0, RAUM_MAX_OFFENE ], [ "mitgenommen_betrag", 0, M ], [ "weg", 0, RAUM_MAX_OFFENE ], [ "weg_betrag", 0, M ], [ "unklar", 0, 1e6 ] ];
  for (const [k, min, max] of grenzen) {
    const v = zahl(k, min, max);
    if (v === null) {
      return raumNein(400, "Ein Betrag oder eine Anzahl ist ungültig. Angelegt wurde nichts.", "Beträge sind ganze Cent bis 100.000.000,00 EUR, Anzahlen ganze Zahlen (" + k + ").", FORM_TUN, "raum_betrag");
    }
    n[k] = v;
  }
  if (!Array.isArray(b.offene)) {
    return form("Die Liste der offenen Buchungen fehlt.");
  }
  if (b.offene.length > RAUM_MAX_OFFENE) {
    return raumNein(400, "Mehr als " + RAUM_MAX_OFFENE + " offene Buchungen. So viele trägt eine Abrechnung nicht.", "Jede offene Buchung steht im Schnappschuss, damit sie später genau einmal zählt; die Größe ist begrenzt.", "Einen früheren Stichtag wählen oder warten, bis mehr Buchungen ausgewertet sind.", "raum_zu_viele");
  }
  const gleicheQuelle = !!basis && basis.raum && basis.raum.quelle === kontext.quelle;
  if (gleicheQuelle) {
    if (b.liste !== basis.raum.liste || JSON.stringify(filter) !== JSON.stringify(basis.raum.filter || {})) {
      return raumNein(409, "Die Liste oder der Ausschnitt passt nicht zur vorigen Abrechnung.", "Offene Buchungen werden im selben Bestand weiter verfolgt, sonst zählte eine doppelt oder gar nicht.", "Die Kassa neu laden.", "raum_veraltet");
    }
  }
  const vorher = {};
  if (gleicheQuelle && Array.isArray(basis.raum.offene)) {
    for (const o of basis.raum.offene) {
      if (o && typeof o.k === "string") {
        vorher[o.k] = {
          t: o.t,
          e: Number(o.e),
          m: o.m === true
        };
      }
    }
  }
  const offene = [];
  const gesehen = new Set;
  let neuM = 0, neuMBetrag = 0, offenBetrag = 0;
  for (const o of b.offene) {
    if (!o || typeof o !== "object" || Array.isArray(o) || Object.keys(o).some(k => [ "k", "t", "e", "m" ].indexOf(k) < 0)) {
      return form("Eine offene Buchung ist unlesbar.");
    }
    if (typeof o.k !== "string" || !RAUM_KENNUNG.test(o.k) || gesehen.has(o.k)) {
      return form("Eine offene Buchung hat keine eindeutige Kennung.");
    }
    if (!istTag(o.t) || o.t > b.stichtag) {
      return form("Eine offene Buchung hat keinen gültigen Tag.");
    }
    if (typeof o.e !== "number" || !Number.isSafeInteger(o.e) || o.e < 0 || o.e > M || typeof o.m !== "boolean") {
      return form("Bei einer offenen Buchung ist der Betrag ungültig.");
    }
    if (o.m && o.e < 1) {
      return form("Eine mitgenommene Buchung hat keinen Betrag.");
    }
    gesehen.add(o.k);
    const alt = Object.prototype.hasOwnProperty.call(vorher, o.k) ? vorher[o.k] : null;
    if (alt && alt.m && (!o.m || o.e !== alt.e)) {
      return raumNein(400, "Eine schon mitgenommene Buchung wurde anders gezählt.", "Ihr Betrag ist in einer früheren Abrechnung schon mitgezählt. Er bleibt so stehen, bis sie ausgewertet ist; sonst zählte er doppelt.", FORM_TUN, "raum_doppelt");
    }
    if (!alt && o.t < b.von) {
      return raumNein(400, "Eine Buchung von vor dem Zeitraum ist neu dabei.", "Was vor dem " + tagText(b.von) + " liegt, gehört nicht in diesen Zeitraum; nur Buchungen, die damals offen waren, kommen nach.", FORM_TUN, "raum_doppelt");
    }
    if (o.m && !(alt && alt.m)) {
      neuM++;
      neuMBetrag += o.e;
    }
    offenBetrag += o.e;
    offene.push({
      k: o.k,
      t: o.t,
      e: o.e || 0,
      m: o.m
    });
  }
  if (!b.mitnehmen && neuM > 0) {
    return form("Offene Buchungen sind mitgenommen, obwohl der Schalter aus ist.");
  }
  if (neuM !== n.mitgenommen || neuMBetrag !== n.mitgenommen_betrag) {
    return raumNein(400, "Die mitgenommenen Buchungen passen nicht zur Summe. Angelegt wurde nichts.", "Anzahl und Betrag der neu mitgenommenen Buchungen müssen genau zur Liste passen.", FORM_TUN, "raum_summe");
  }
  let wegM = 0, fehlen = 0, fehlenM = 0, fehlenO = 0;
  for (const k of Object.keys(vorher)) {
    if (!gesehen.has(k)) {
      fehlen++;
      if (vorher[k].m) {
        fehlenM++;
        wegM += vorher[k].e;
      } else {
        fehlenO++;
      }
    }
  }
  if (n.nachgeholt + n.nachtrag + n.weg !== fehlen || n.nachtrag > fehlenM || n.nachgeholt > fehlenO || n.weg_betrag > wegM) {
    return raumNein(400, "Die früher offenen Buchungen gehen nicht auf. Angelegt wurde nichts.", "Jede Buchung, die in der vorigen Abrechnung offen war, ist jetzt entweder ausgewertet, weiter offen oder nicht mehr da; genau einmal.", FORM_TUN, "raum_summe");
  }
  if (n.ergebnis !== n.ausgewertet_ergebnis + n.nachgeholt_ergebnis + n.nachtrag_ergebnis + n.mitgenommen_betrag - n.weg_betrag) {
    return raumNein(400, "Das Ergebnis passt nicht zu seinen Teilen. Angelegt wurde nichts.", "Ergebnis = ausgewertete Buchungen + nachgeholte + Nachtrag + mitgenommener Betrag - Betrag gelöschter mitgenommener Buchungen.", FORM_TUN, "raum_summe");
  }
  if (offenBetrag > M * RAUM_MAX_OFFENE) {
    return form("Der offene Betrag ist zu groß.");
  }
  const vortragVorher = kontext.vortragen && basis && basis.raum && Number.isSafeInteger(basis.raum.vortrag_nachher) ? Number(basis.raum.vortrag_nachher) : 0;
  const vt = raumVerteilen(n.ergebnis, kontext.vortragen, vortragVorher);
  if (!vt) {
    return raumNein(400, "Die Beträge sind größer, als eine Kassa rechnet.", "Höchstens 100.000.000,00 EUR, auch im Vortrag.", "Öfter abrechnen.", "raum_betrag");
  }
  const raum = {
    v: 1,
    quelle: kontext.quelle,
    programm: kontext.programm,
    liste: b.liste,
    filter: filter,
    basis: basis ? basis.id : null,
    von: b.von,
    stichtag: b.stichtag,
    mitnehmen: b.mitnehmen,
    vortragen: kontext.vortragen,
    ergebnis: n.ergebnis,
    ausgewertet: n.ausgewertet,
    ausgewertet_ergebnis: n.ausgewertet_ergebnis,
    nachgeholt: n.nachgeholt,
    nachgeholt_ergebnis: n.nachgeholt_ergebnis,
    nachtrag: n.nachtrag,
    nachtrag_ergebnis: n.nachtrag_ergebnis,
    mitgenommen: n.mitgenommen,
    mitgenommen_betrag: n.mitgenommen_betrag,
    weg: n.weg,
    weg_betrag: n.weg_betrag,
    offen: offene.length,
    offen_betrag: offenBetrag,
    unklar: n.unklar,
    vortrag_vorher: vortragVorher,
    vortrag_nachher: vt.vortrag_nachher,
    einnahmen: vt.einnahmen,
    offene: offene
  };
  if (JSON.stringify(raum).length > 6e4) {
    return raumNein(400, "Der Schnappschuss ist zu groß.", "Zu viele offene Buchungen mit langen Kennungen.", "Einen früheren Stichtag wählen.", "raum_zu_viele");
  }
  return {
    ok: true,
    raum: raum,
    monat: b.stichtag.slice(0, 7),
    titel: zeitraumText(b.von, b.stichtag)
  };
}

export const KASSA_ERKLAERUNG = {
  erhalten_und_gerecht: "Ich habe meinen Anteil erhalten und finde diese Aufteilung gerecht.",
  gerecht: "Ich finde diese Aufteilung gerecht."
};

const MAIL_DOMAIN = "commons.post";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MONAT = /^([0-9]{4})-(0[1-9]|1[0-2])$/;

const UNSICHTBAR = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/u;

const UNSICHTBAR_ZEILE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/u;

const ROLLEN_TEXT = {
  inhaber: "Inhaber",
  chef: "Chef",
  mitarbeiter: "Mitarbeiter"
};

const MONATE = [ "Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember" ];

const GELOESCHT = "Gelöschtes Konto";

const ERINNERUNG_MAX = 7;

const ERINNERUNG_ABSTAND_MS = 20 * 36e5;

const PUSH_PAUSE_S = 600;

const CODE_ZEILE = /^(?:CMN-)?[A-Z0-9]{4}(?:-[A-Z0-9]{4}){1,4}$/i;

export function einzeilig(t, max = 80) {
  return String(t === null || t === void 0 ? "" : t).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function ohneCodeZeile(text) {
  return String(text).split("\n").map(z => CODE_ZEILE.test(z.trim()) ? "„" + z.trim() + "“" : z).join("\n");
}

function ganz(x, min, max) {
  if (typeof x !== "number" || !Number.isSafeInteger(x) || x < min || x > max) {
    return null;
  }
  return x === 0 ? 0 : x;
}

export function euro(cent) {
  const n = Math.abs(Math.trunc(cent));
  const rest = n % 100;
  const ganzTeil = String((n - rest) / 100).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (cent < 0 ? "-" : "") + ganzTeil + "," + String(rest).padStart(2, "0") + " EUR";
}

export function prozent(bp) {
  const r = bp % 100;
  return String((bp - r) / 100) + "," + String(r).padStart(2, "0") + " %";
}

export function pruefnummer(pruefsumme) {
  const s = String(pruefsumme || "").slice(0, 8).toUpperCase();
  return s.length === 8 ? s.slice(0, 4) + " " + s.slice(4) : "";
}

export function monatText(monat, titel) {
  const m = MONAT.exec(String(monat || ""));
  const t = m ? MONATE[Number(m[2]) - 1] + " " + m[1] : String(monat || "");
  return titel ? t + " „" + titel + "“" : t;
}

export function erklaerungFuer(inhalt, person) {
  if (inhalt && inhalt.erklaerung === "v2") {
    return "gerecht";
  }
  const p = String(person || "").toLowerCase();
  const posten = inhalt && Array.isArray(inhalt.posten) ? inhalt.posten : [];
  return posten.some(x => x && x.art === "mitglied" && String(x.person || "").toLowerCase() === p) ? "erhalten_und_gerecht" : "gerecht";
}

export function schrittHochPruefen(zf, warum) {
  const w = typeof warum === "string" ? warum.trim() : "";
  const z = zf && typeof zf === "object" ? zf : null;
  if (!z || z.aktiv === null || z.aktiv === void 0) {
    return nein(503, "Der zweite Faktor ist gerade nicht prüfbar.", w ? w + " Die Anmeldung konnte den zweiten Faktor eben nicht lesen; geändert wurde nichts." : "Unterschreiben, Übergeben und Wieder öffnen gehen nur mit frisch bestätigtem zweitem Faktor, und die Anmeldung konnte ihn eben nicht lesen.", "In einer Minute noch einmal versuchen.", "faktor_unklar");
  }
  if (z.aktiv !== true) {
    return {
      status: 403,
      daten: {
        error: "Dafür brauchst du einen zweiten Faktor. Richte ihn im Profil unter Sicherheit ein, dann geht es.",
        warum: w || "Eine Unterschrift in der Kassa gilt als echte Zustimmung zu Geld. Sie soll nur von dir kommen können, nicht von jemandem, der nur dein Gerät in der Hand hat.",
        tun: "Im Profil unter Sicherheit einen Passkey, die Freigabe auf dem Hauptgerät oder einen Code einrichten.",
        code: "faktor_einrichten",
        faktor: "einrichten"
      }
    };
  }
  if (z.frisch !== true || !(Number(z.stufe) >= 2)) {
    return {
      status: 403,
      daten: {
        error: "Bitte zuerst den zweiten Faktor bestätigen.",
        warum: w ? w + " Die Bestätigung muss aus den letzten 10 Minuten sein, auf genau diesem Gerät." : "Unterschreiben, Übergeben und Wieder öffnen brauchen eine Bestätigung aus den letzten 10 Minuten, auf genau diesem Gerät.",
        tun: "Den zweiten Faktor bestätigen; danach geht es von selbst weiter.",
        code: "faktor_noetig",
        faktor: "noetig"
      }
    };
  }
  return null;
}

function aufteilFehler(code, fehler, warum, tun, index) {
  return index === void 0 ? {
    ok: false,
    code: code,
    fehler: fehler,
    warum: warum,
    tun: tun
  } : {
    ok: false,
    code: code,
    fehler: fehler,
    warum: warum,
    tun: tun,
    index: index
  };
}

function restVerteilen(e, fehlend) {
  const sortiert = e.slice().sort((a, b) => b.rest - a.rest || a.reihe - b.reihe || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (let i = 0; i < fehlend && i < sortiert.length; i++) {
    sortiert[i].c += 1;
  }
}

export function aufteilen(eingabe) {
  const e = eingabe && typeof eingabe === "object" ? eingabe : {
    einnahmen_cent: null,
    posten: null
  };
  const einnahmen = ganz(e.einnahmen_cent, e.nullErlaubt === true ? 0 : 1, KASSA_MAX_CENT);
  if (einnahmen === null) {
    return aufteilFehler("betrag", "Die Einnahme ist ungültig.", "Die Einnahme ist ein ganzer Betrag in Cent zwischen 0,01 EUR und 100.000.000,00 EUR, ohne Komma und nicht negativ.", "Die Einnahme neu eintippen.");
  }
  if (!Array.isArray(e.posten)) {
    return aufteilFehler("form", "Die Posten fehlen.", "Ohne Liste der Posten lässt sich nichts aufteilen.", "Die Seite neu laden.");
  }
  const liste = e.posten;
  if (liste.length > KASSA_MAX_POSTEN) {
    return aufteilFehler("zu_viele", "Zu viele Posten.", "Eine Abrechnung hat höchstens " + KASSA_MAX_POSTEN + " Posten.", "Posten zusammenfassen.");
  }
  let modus = e.modus;
  if (modus === void 0 || modus === null) {
    modus = liste.some(p => p && typeof p === "object" && (p.vorab === true || p.bp !== void 0 && p.bp !== null)) ? "prozent" : "betrag";
  }
  if (modus !== "prozent" && modus !== "betrag") {
    return aufteilFehler("form", "Der Modus ist weder Prozent noch Betrag.", "Eine Aufteilung rechnet entweder in Prozent oder in Beträgen.", "Die Seite neu laden.");
  }
  const teile = [];
  const reihen = new Set;
  const ids = new Set;
  for (let i = 0; i < liste.length; i++) {
    const p = liste[i];
    if (!p || typeof p !== "object" || Array.isArray(p)) {
      return aufteilFehler("form", "Ein Posten ist unlesbar.", "Jeder Posten ist ein Eintrag mit Anteil oder Betrag.", "Die Seite neu laden.", i);
    }
    if (p.vorab !== void 0 && p.vorab !== null && typeof p.vorab !== "boolean") {
      return aufteilFehler("form", 'Bei einem Posten ist "vorab" weder ja noch nein.', "Vorab ist ein Schalter.", "Die Seite neu laden.", i);
    }
    const vorab = p.vorab === true;
    const reihe = p.reihe === void 0 || p.reihe === null ? i : ganz(p.reihe, 0, 1e6);
    if (reihe === null || reihen.has(reihe)) {
      return aufteilFehler("form", "Die Reihenfolge der Posten ist unklar.", "Jeder Posten braucht einen eigenen Platz, sonst ist der Gleichstand nicht eindeutig.", "Die Seite neu laden.", i);
    }
    reihen.add(reihe);
    if (p.id !== void 0 && p.id !== null && typeof p.id !== "string") {
      return aufteilFehler("form", "Ein Posten hat keine gültige Kennung.", "Die Kennung ist ein Text.", "Die Seite neu laden.", i);
    }
    const id = typeof p.id === "string" ? p.id : "";
    if (id && ids.has(id)) {
      return aufteilFehler("form", "Zwei Posten haben dieselbe Kennung.", "Jede Kennung kommt einmal vor.", "Die Seite neu laden.", i);
    }
    if (id) {
      ids.add(id);
    }
    let bp = null;
    let cent = null;
    if (modus === "betrag") {
      if (vorab) {
        return aufteilFehler("form", "Vorab abziehen geht nur im Prozent-Modus.", "Im Betrag-Modus ist jeder Posten schon ein fester Betrag.", "Den Schalter vorab ausmachen.", i);
      }
      cent = ganz(p.cent, 0, einnahmen);
      if (cent === null) {
        return aufteilFehler(ganz(p.cent, 0, KASSA_MAX_CENT) === null ? "betrag" : "ueberverteilt", "Ein Betrag ist ungültig.", "Jeder Betrag ist ein ganzer Betrag in Cent, nicht negativ und nicht größer als die Einnahme.", "Den Betrag neu eintippen.", i);
      }
    } else if (vorab) {
      if (p.bp !== void 0 && p.bp !== null) {
        return aufteilFehler("form", "Ein fester Betrag hat zusätzlich einen Prozentsatz.", "Was vorab abgeht, ist ein fester Betrag, kein Anteil.", "Den Prozentsatz dort entfernen.", i);
      }
      cent = ganz(p.cent, 0, einnahmen);
      if (cent === null) {
        return aufteilFehler(ganz(p.cent, 0, KASSA_MAX_CENT) === null ? "betrag" : "ueberverteilt", "Ein fester Betrag ist ungültig.", "Was vorab abgeht, ist ein ganzer Betrag in Cent, nicht negativ und nicht größer als die Einnahme.", "Den Betrag neu eintippen.", i);
      }
    } else {
      bp = ganz(p.bp, 0, KASSA_VOLL_BP);
      if (bp === null) {
        return aufteilFehler("prozent", "Ein Prozentsatz ist ungültig.", "Prozent gehen von 0,00 bis 100,00 mit höchstens zwei Nachkommastellen.", "Den Prozentsatz neu eintippen.", i);
      }
    }
    teile.push({
      vorab: vorab,
      bp: bp,
      cent: cent,
      reihe: reihe,
      id: id
    });
  }
  if (modus === "betrag") {
    let summe2 = 0;
    for (const t of teile) {
      summe2 += t.cent;
    }
    if (summe2 > einnahmen) {
      return aufteilFehler("ueberverteilt", "Es ist mehr verteilt als eingenommen.", "Die Beträge zusammen sind " + euro(summe2) + ", die Einnahme nur " + euro(einnahmen) + ".", "Beträge senken oder die Einnahme prüfen.");
    }
    const offen = einnahmen - summe2;
    if (einnahmen === 0) {
      return {
        ok: true,
        modus: "betrag",
        posten: teile.map(t => ({
          cent: t.cent,
          bp: 0
        })),
        verteilt_cent: 0,
        offen_cent: 0,
        offen_bp: 0
      };
    }
    const e2 = teile.map(t => {
      const z = t.cent * KASSA_VOLL_BP;
      const rest = z % einnahmen;
      return {
        c: (z - rest) / einnahmen,
        rest: rest,
        reihe: t.reihe,
        id: t.id
      };
    });
    const zo = offen * KASSA_VOLL_BP;
    const restOffen = zo % einnahmen;
    const offenEintrag = {
      c: (zo - restOffen) / einnahmen,
      rest: restOffen,
      reihe: Number.MAX_SAFE_INTEGER,
      id: ""
    };
    const alle = e2.concat([ offenEintrag ]);
    let summeBp = 0;
    for (const x of alle) {
      summeBp += x.c;
    }
    restVerteilen(alle, KASSA_VOLL_BP - summeBp);
    return {
      ok: true,
      modus: "betrag",
      posten: teile.map((t, i) => ({
        cent: t.cent,
        bp: e2[i].c
      })),
      verteilt_cent: summe2,
      offen_cent: offen,
      offen_bp: offenEintrag.c
    };
  }
  let vorabSumme = 0;
  let bpSumme = 0;
  for (const t of teile) {
    if (t.vorab) {
      vorabSumme += t.cent;
    } else {
      bpSumme += t.bp;
    }
  }
  if (vorabSumme > einnahmen) {
    return aufteilFehler("ueberverteilt", "Was vorab abgeht, ist mehr als die Einnahme.", "Die festen Beträge zusammen sind " + euro(vorabSumme) + ", die Einnahme nur " + euro(einnahmen) + ".", "Die festen Beträge prüfen.");
  }
  if (bpSumme > KASSA_VOLL_BP) {
    return aufteilFehler("ueberverteilt", "Die Prozente zusammen sind mehr als 100 %.", "Zusammen sind es " + prozent(bpSumme) + ".", "Prozente senken, bis die Summe höchstens 100,00 % ist.");
  }
  const r = einnahmen - vorabSumme;
  const zZiel = r * bpSumme;
  const ziel = (zZiel - zZiel % KASSA_VOLL_BP) / KASSA_VOLL_BP;
  const anteile = teile.map(t => {
    if (t.vorab) {
      return null;
    }
    const z = r * t.bp;
    const rest = z % KASSA_VOLL_BP;
    return {
      c: (z - rest) / KASSA_VOLL_BP,
      rest: rest,
      reihe: t.reihe,
      id: t.id
    };
  });
  const echte = anteile.filter(x => x !== null);
  let summe = 0;
  for (const x of echte) {
    summe += x.c;
  }
  restVerteilen(echte, ziel - summe);
  return {
    ok: true,
    modus: "prozent",
    posten: teile.map((t, i) => t.vorab ? {
      cent: t.cent,
      bp: null
    } : {
      cent: anteile[i].c,
      bp: t.bp
    }),
    verteilt_cent: vorabSumme + ziel,
    offen_cent: r - ziel,
    offen_bp: KASSA_VOLL_BP - bpSumme
  };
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
      error: tun ? satz + " " + tun : satz,
      warum: warum,
      tun: tun,
      code: code || "kassa"
    }
  };
}

const NICHT_DA_KASSA = () => nein(404, "Diese Kassa gibt es nicht, oder du bist nicht dabei.", "Entweder stimmt der Link nicht, oder du bist nicht oder nicht mehr Mitglied. Beides sieht von außen gleich aus, damit niemand fremde Kassen erraten kann.", "Die Übersicht neu laden. Brauchst du Zugang, lädt dich der Inhaber oder ein Chef ein.", "nicht_da");

const NICHT_DA_ABR = () => nein(404, "Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.", "Entweder stimmt der Link nicht, oder du bist nicht oder nicht mehr Mitglied. Beides sieht von außen gleich aus, damit niemand fremde Abrechnungen erraten kann.", "Die Kassa neu laden.", "nicht_da");

const NUR_CHEFS = was => nein(403, was + " dürfen nur Inhaber und Chefs.", "Mitarbeiter sehen alles und unterschreiben, ändern aber nichts.", "Einen Chef darum bitten, oder der Inhaber macht dich zum Chef.", "keine_rechte");

const NUR_INHABER = was => nein(403, was + " darf nur der Inhaber.", "Diese Entscheidung trifft in jeder Kassa genau eine Person.", "Den Inhaber darum bitten.", "keine_rechte");

const ARCHIVIERT = () => nein(409, "Diese Kassa ist archiviert und nur noch lesbar.", "Archiviert heißt: nichts wird mehr geändert, damit der Nachweis bleibt, wie er ist.", "Der Inhaber kann sie wiederherstellen. Ist niemand mehr dabei, bitte eine neue Kassa anlegen.", "archiviert");

const FORM = warum => nein(400, "Die Anfrage kam nicht in der vereinbarten Form an. Gespeichert wurde nichts.", warum, "Die Seite neu laden und noch einmal versuchen.", "form");

const ZU_VIELE = was => nein(429, "Zu viele " + was + " auf einmal.", "Eine Bremse schützt alle in der Kassa vor einer Flut, auch wenn jemand an dein Gerät käme.", "Bitte etwas später noch einmal.", "gebremst");

const NICHT_EINGERICHTET = () => nein(503, "Die Kassa ist auf dem Server noch nicht eingerichtet.", "Die Datenbank des Servers kennt die Kassa noch nicht.", "Der Admin richtet sie ein; bis dahin geht hier nichts verloren.", "nicht_eingerichtet");

const PROGRAMM_UNBEKANNT = () => nein(400, "Dieses Programm gibt es hier nicht.", "Eigene Räume gibt es für Ledger Board, Receipt Capture, Team Planner, COMMONS Store und Saldo.", "Die Seite neu laden und eine der Kacheln wählen.", "programm");

const SCHON_PLATZ = (programm, stand) => nein(409, stand === "angefragt" ? "Du hast für " + PROGRAMME[programm] + " schon eine Anfrage offen." : stand === "eingeladen" ? "Du bist für " + PROGRAMME[programm] + " schon in einen Raum eingeladen." : "Du hast für " + PROGRAMME[programm] + " schon einen Raum.", "Je Programm hat jede Person genau einen Raum: den eigenen oder den von jemand anderem. So bleibt eindeutig, wo deine Kassa für " + PROGRAMME[programm] + " liegt.", stand === "angefragt" ? "Erst die offene Anfrage zurückziehen, dann neu wählen." : stand === "eingeladen" ? "Erst die Einladung annehmen oder ablehnen." : "Deinen Raum oben unter Programme öffnen. Willst du wechseln, trittst du dort zuerst aus.", "programm_schon");

const KEIN_RAUM = programm => nein(404, "Bei dieser Adresse gibt es keinen Raum für " + PROGRAMME[programm] + ", den du anfragen kannst.", "Entweder gibt es die Adresse nicht, sie hat keinen eigenen Raum für dieses Programm, oder sie darf keine Leute aufnehmen. Das sieht von außen gleich aus, damit niemand fremde Konten erraten kann.", "Die Adresse beim Inhaber erfragen: Anfragen nehmen nur Inhaber und Chefs eines Raums an.", "nicht_da");

const ANFRAGE_WEG = () => nein(404, "Diese Anfrage gibt es nicht mehr.", "Sie wurde zurückgezogen oder schon beantwortet, oder du beantwortest in diesem Raum keine Anfragen. Das sieht von außen gleich aus.", "Die Kassa neu laden.", "nicht_da");

const STOERUNG = () => nein(503, "Die Kassa ist gerade nicht erreichbar.", "Die Datenbank hat nicht geantwortet. Geändert wurde dabei nichts, was nicht vollständig gespeichert ist.", "Gleich noch einmal versuchen.", "stoerung");

const SQL_SAETZE = {
  commons_kassa_unbekannt: [ 404, "Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.", "Entweder stimmt der Link nicht, oder du bist nicht oder nicht mehr Mitglied.", "Die Kassa neu laden." ],
  commons_kassa_archiviert: [ 409, "Diese Kassa ist archiviert und nur noch lesbar.", "Archiviert heißt: nichts wird mehr geändert, damit der Nachweis bleibt, wie er ist.", "Der Inhaber kann sie wiederherstellen. Ist niemand mehr dabei, bitte eine neue Kassa anlegen." ],
  commons_kassa_keine_rechte: [ 403, "Das dürfen nur Inhaber und Chefs.", "Mitarbeiter sehen alles und unterschreiben, ändern aber nichts. Die Datenbank hat die Rolle beim Speichern noch einmal geprüft.", "Einen Chef darum bitten, oder der Inhaber macht dich zum Chef." ],
  commons_kassa_nicht_offen: [ 409, "Diese Abrechnung ist abgeschlossen oder verworfen und wird nicht mehr bearbeitet.", "Was alle unterschrieben haben, bleibt so stehen.", "Eine abgeschlossene kann ein Chef mit Grund und zweitem Faktor wieder öffnen; sonst eine neue Abrechnung anlegen." ],
  commons_kassa_veraltet: [ 409, "Inzwischen hat jemand diese Abrechnung geändert.", "Deine Ansicht zeigt nicht mehr die aktuelle Fassung. Gespeichert wurde nichts.", "Neu laden, die Änderung ansehen und dann noch einmal speichern." ],
  commons_kassa_form: [ 400, "Die Aufteilung kam nicht in der vereinbarten Form an. Gespeichert wurde nichts.", "Ein Feld fehlt oder hat die falsche Art; das passiert zum Beispiel mit einer veralteten Seite.", "Die Seite neu laden und noch einmal speichern. Bleibt es, Claude Bescheid geben." ],
  commons_kassa_betrag: [ 400, "Ein Betrag ist ungültig.", "Beträge sind ganze Cent und nicht negativ, die Einnahme liegt zwischen 0,01 EUR und 100.000.000,00 EUR.", "Den Betrag neu eintippen." ],
  commons_kassa_prozent: [ 400, "Ein Prozentsatz ist ungültig.", "Prozent gehen von 0,00 bis 100,00 mit höchstens zwei Nachkommastellen.", "Den Prozentsatz neu eintippen." ],
  commons_kassa_text: [ 400, "Eine Bezeichnung oder Notiz geht so nicht.", "Bezeichnungen haben höchstens 80, Notizen höchstens 300 Zeichen, ohne unsichtbare Steuerzeichen; ein Posten ohne Person braucht eine Bezeichnung.", "Den Text kürzen und neu eintippen statt einfügen." ],
  commons_kassa_zu_viele: [ 400, "Zu viele Posten.", "Eine Abrechnung hat höchstens 50 Posten.", "Posten zusammenfassen." ],
  commons_kassa_doppelt: [ 400, "Eine Person steht zweimal in der Aufteilung.", "Jede Person bekommt genau einen Anteil, sonst ist ihre Unterschrift nicht eindeutig.", "Die beiden Zeilen zu einer zusammenfassen." ],
  commons_kassa_ueberverteilt: [ 400, "Es ist mehr verteilt als eingenommen.", "Die Anteile zusammen dürfen die Einnahme nicht übersteigen: Beträge höchstens die Einnahme, Prozente höchstens 100,00 %.", "Anteile senken oder die Einnahme prüfen." ],
  commons_kassa_person: [ 400, "Eine Person in der Aufteilung ist nicht mehr Mitglied dieser Kassa.", "Anteile bekommen nur Mitglieder, die gerade dabei sind.", "Neu laden und die Person herausnehmen, oder sie erst einladen und annehmen lassen." ],
  commons_kassa_rechnung: [ 500, "Server und Datenbank rechnen hier verschieden. Gespeichert wurde nichts.", "Die Datenbank rechnet jede Aufteilung nach und nimmt nur an, was auf den Cent stimmt. Das ist ein Fehler im Programm, nicht bei dir.", "Bitte Claude Bescheid geben." ],
  commons_kassa_nicht_zur_unterschrift: [ 409, "Diese Abrechnung wartet gerade nicht auf Unterschriften.", "Unterschreiben geht nur, solange sie zur Unterschrift freigegeben ist, nicht im Entwurf und nicht nach dem Abschluss.", "Neu laden. Ist sie noch ein Entwurf, gibt ein Chef sie frei." ],
  commons_kassa_kein_unterzeichner: [ 409, "Du stehst nicht in dieser Fassung.", "Du bist erst dazugekommen, nachdem sie gespeichert wurde. Unterschreiben dürfen alle, die beim Speichern dabei waren.", "Einen Chef bitten, die Abrechnung neu zu speichern; dann kannst du unterschreiben." ],
  commons_kassa_erklaerung: [ 400, "Die Erklärung passt nicht zu dir.", "Mit eigenem Anteil bestätigst du Erhalt und Aufteilung, ohne Anteil nur die Aufteilung.", "Neu laden und die angezeigte Erklärung bestätigen." ],
  commons_kassa_schon_unterschrieben: [ 409, "Du hast diese Fassung schon unterschrieben.", "Jede Person unterschreibt eine Fassung genau einmal.", "Nichts weiter zu tun; neu laden zeigt den Stand." ],
  commons_kassa_schon_erhalten: [ 409, "Du hast den Erhalt schon bestätigt.", "Den Erhalt bestätigt jede Person genau einmal.", "Nichts weiter zu tun; neu laden zeigt den Stand." ],
  commons_kassa_kein_anteil: [ 409, "Du hast in dieser Abrechnung keinen eigenen Anteil.", "Den Erhalt bestätigen nur Personen, die Geld bekommen.", "Nichts weiter zu tun." ],
  commons_kassa_erhalten_alt: [ 409, "Bei dieser Abrechnung war der Erhalt schon Teil der Unterschrift.", "Sie stammt aus der Zeit vor den getrennten Bestätigungen.", "Nichts weiter zu tun." ],
  commons_kassa_nicht_abgeschlossen: [ 409, "Diese Abrechnung ist noch nicht abgeschlossen.", "Wieder öffnen gibt es nur für abgeschlossene Abrechnungen.", "Einfach bearbeiten und neu speichern." ],
  commons_kassa_grund_fehlt: [ 400, "Bitte einen Grund angeben.", "Wieder öffnen macht alle Unterschriften ungültig. Alle in der Kassa sollen lesen, warum.", "Einen Grund mit höchstens 300 Zeichen eintragen." ],
  commons_kassa_rolle: [ 403, "Die Rolle Inhaber lässt sich so nicht ändern.", "Inhaber wird man nur beim Anlegen, durch Übergabe oder durch Nachfolge, damit es immer genau einen gibt.", "Der Inhaber übergibt an einen Chef." ],
  commons_kassa_ohne_inhaber: [ 409, "Diese Kassa lässt sich nicht wiederherstellen.", "Es ist niemand mehr dabei; sie bleibt archiviert, damit der Nachweis erhalten bleibt.", "Eine neue Kassa anlegen." ],
  commons_uebergabe_form: [ 400, "Übergeben geht nur an eine andere Person.", "Du bist schon Inhaber.", "Einen Chef auswählen." ],
  commons_uebergabe_unbekannt: [ 404, "Diese Person ist nicht dabei.", "Inhaber kann nur werden, wer gerade Mitglied ist.", "Neu laden und einen Chef auswählen, der dabei ist." ],
  commons_uebergabe_nicht_inhaber: [ 403, "Übergeben kann nur der Inhaber.", "Die Rolle Inhaber gibt nur ab, wer sie hat.", "Den Inhaber darum bitten." ],
  commons_uebergabe_nur_an_chef: [ 409, "Inhaber kann nur ein Chef werden.", "So bekommt niemand überraschend alle Rechte, dem vorher nichts zugetraut war.", "Die Person zuerst zum Chef machen, dann übergeben." ],
  commons_kassa_nur_ueber_funktion: [ 500, "Das Programm wollte etwas auf einem Weg speichern, den die Datenbank nicht zulässt.", "Die Datenbank schützt Fassungen, Unterschriften und den Verlauf selbst. Gespeichert wurde nichts.", "Bitte Claude Bescheid geben." ],
  commons_kassa_unveraenderlich: [ 500, "Das Programm wollte einen Nachweis ändern, und die Datenbank hat es verhindert.", "Fassungen, Unterschriften und der Verlauf werden nie geändert oder gelöscht.", "Bitte Claude Bescheid geben." ],
  commons_nachfolge_art: [ 500, "Die Nachfolge kam falsch an.", "Ein Fehler im Programm.", "Bitte Claude Bescheid geben." ],
  commons_kassa_ohne_anteil: [ 400, "Eine Person in der Aufteilung bekommt in dieser Kassa keinen Anteil.", "Sie ist als „ohne Anteil“ markiert und unterschreibt nur, dass die Aufteilung gerecht ist.", "Ihre Zeile aus der Aufteilung nehmen oder die Markierung aufheben." ],
  commons_raum_kein_raum: [ 400, "Diese Kassa ist kein Raum eines Programms.", "Mit Programm-Daten rechnen nur die Räume aus den Kacheln.", "Eine Abrechnung mit eigener Einnahme anlegen." ],
  commons_raum_nur_inhaber: [ 403, "Abrechnen mit den Programm-Daten darf nur der Inhaber.", "Es sind seine Daten aus dem Programm; nur er sieht sie live.", "Den Inhaber bitten abzurechnen." ],
  commons_raum_offen: [ 409, "Eine Abrechnung dieses Raums ist noch nicht abgeschlossen.", "Der nächste Zeitraum beginnt erst, wenn die vorige Abrechnung von allen unterschrieben oder verworfen ist.", "Die offene Abrechnung abschließen oder verwerfen." ],
  commons_raum_stichtag: [ 400, "Der Stichtag passt nicht.", "Er liegt nicht in der Zukunft und nicht vor dem Beginn des Zeitraums.", "Einen anderen Tag wählen." ],
  commons_raum_zeitraum: [ 409, "Der Zeitraum passt nicht.", "Er beginnt nicht vor dem Tag nach der letzten Abrechnung, endet spätestens heute und ist höchstens 400 Tage lang.", "Die Kassa neu laden und den Zeitraum neu wählen." ],
  commons_kassa_zeitraum: [ 400, "Der Zeitraum passt nicht.", "Erster Tag vor dem letzten, höchstens 400 Tage, und er ändert sich nach dem Anlegen nicht mehr.", "Den Zeitraum neu wählen." ],
  commons_raum_basis: [ 409, "Inzwischen hat sich der Zeitraum geändert.", "Gerechnet wurde mit einem alten Stand. Angelegt wurde nichts.", "Die Kassa neu laden." ],
  commons_raum_form: [ 400, "Die Abrechnung kam nicht in der vereinbarten Form an. Angelegt wurde nichts.", "Die Datenbank hat den Schnappschuss noch einmal geprüft und abgewiesen.", "Die Seite neu laden und noch einmal abrechnen. Bleibt es, Claude Bescheid geben." ],
  commons_raum_einnahme: [ 409, "Die Summe dieser Abrechnung kommt aus dem Programm.", "Was zu verteilen ist, steht im Schnappschuss und lässt sich hier nicht ändern. Gespeichert wurde nichts.", "Neu laden; nur die Aufteilung ändern." ],
  commons_raum_doppelt: [ 400, "Eine Buchung würde doppelt gezählt. Angelegt wurde nichts.", "Eine schon mitgenommene Buchung bleibt mit ihrem Betrag stehen, und eine schon abgerechnete kommt nicht noch einmal neu dazu.", "Die Kassa neu laden und noch einmal abrechnen." ],
  commons_raum_summe: [ 400, "Die Zahlen der Abrechnung gehen nicht auf. Angelegt wurde nichts.", "Die Datenbank rechnet Ergebnis, Vortrag und was zu verteilen ist nach und nimmt nur an, was auf den Cent stimmt.", "Die Kassa neu laden und noch einmal abrechnen. Bleibt es, Claude Bescheid geben." ],
  commons_raum_betrag: [ 400, "Ein Betrag der Abrechnung ist ungültig. Angelegt wurde nichts.", "Beträge sind ganze Cent bis 100.000.000,00 EUR, auch im Vortrag.", "Öfter abrechnen; bleibt es, Claude Bescheid geben." ],
  commons_ordner_nicht_gemeinsam: [ 409, "Nicht alle Personen sind in allen gewählten Kassen dabei.", "Inzwischen ist jemand aus einer der Kassen ausgetreten. Ein geteilter Ordner zeigt nur gemeinsame Kassen.", "Die Kassa neu laden und neu wählen." ],
  commons_ordner_zu_viele: [ 400, "Zu viele Kassen oder Personen in diesem Ordner.", "Ein Ordner hat höchstens 20 Kassen und 20 Personen.", "Weniger wählen." ],
  commons_ordner_grenze: [ 409, "Eine Person hat schon 30 Ordner.", "Mehr Ordner je Person gibt es nicht.", "Einen alten Ordner auflösen oder verlassen." ],
  commons_ordner_privat: [ 400, "Einen privaten Ordner sieht nur, wer ihn angelegt hat.", "Dazu ist er privat.", "Einen geteilten Ordner anlegen." ],
  commons_gesamt_voll: [ 409, "Diese Übersicht ist schon mit 30 Personen geteilt.", "Mehr Zuschauer je Übersicht gibt es nicht.", "Eine Einladung zurückziehen." ],
  commons_ordner_unbekannt: [ 404, "Diesen Ordner gibt es nicht, oder du bist nicht dabei.", "Er wurde inzwischen aufgelöst.", "Die Kassa neu laden." ],
  commons_ordner_form: [ 500, "Der Ordner kam falsch an.", "Ein Fehler im Programm. Gespeichert wurde nichts.", "Bitte Claude Bescheid geben." ],
  commons_ordner_fest: [ 500, "Das Programm wollte einen Ordner auf einem Weg ändern, den die Datenbank nicht zulässt.", "Gespeichert wurde nichts.", "Bitte Claude Bescheid geben." ],
  commons_regel_aus: [ 409, "Für diese Kassa ist „Monatlich abrechnen“ nicht eingeschaltet.", "Die Regel wurde inzwischen ausgeschaltet.", "Die Kassa neu laden." ],
  commons_regel_monat: [ 409, "Diese monatliche Abrechnung passt nicht zum Monat.", "Die Regel legt nur abgelaufene Monate an, genau für den Kalendermonat.", "Die Kassa neu laden." ],
  commons_regel_ueberschneidung: [ 409, "Für diesen Monat gibt es schon eine Abrechnung.", "Kein Tag wird zweimal abgerechnet; eine von Hand angelegte Abrechnung deckt den Monat schon ganz oder teilweise ab.", "Die vorhandene Abrechnung nutzen." ],
  commons_kassen_regel_form: [ 400, "Die Regel kam nicht in der vereinbarten Form an. Gespeichert wurde nichts.", "Sie passt nicht zu den Grenzen der Datenbank.", "Neu laden und noch einmal speichern." ],
  commons_raum_spaeter: [ 409, "Auf dieser Abrechnung baut schon eine spätere auf.", "Verwerfen ginge nur mit der späteren zusammen; sonst zählten Buchungen doppelt oder gar nicht.", "Diese Abrechnung bei Bedarf wieder öffnen und neu aufteilen." ]
};

function tabelleFehlt(e) {
  return !!e && [ "42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205" ].indexOf(String(e.code || "")) >= 0;
}

function sqlFehler(err, kontext) {
  const k = String(err && err.message || "");
  if (String(err && err.code || "") === "23514" && /_(inhalt|vorlage|details)_check/.test(k)) {
    const was = /_vorlage_check/.test(k) ? "Die Vorlage" : /_details_check/.test(k) ? "Der Text" : "Die Abrechnung";
    return nein(400, was + " ist zu groß. Gespeichert wurde nichts.", "Zusammen sind Bezeichnungen und Notizen zu lang; manche Zeichen, zum Beispiel € oder Emojis, zählen dabei mehrfach.", "Notizen kürzen oder Posten zusammenfassen, dann noch einmal speichern.", "zu_gross");
  }
  if (k === "commons_kassa_veraltet" && kontext === "unterschreiben") {
    return nein(409, "Die Aufteilung wurde geändert, seit du sie geöffnet hast.", "Eine Unterschrift gilt nur für genau die Fassung, die du siehst. Unterschrieben wurde nichts.", "Neu laden, die neue Fassung ansehen und dann unterschreiben.", k);
  }
  if (k === "commons_kassa_drei_kassen") {
    return nein(409, "Mehr als drei Kassen gehen nicht.", "Gerade kam eine andere Kasse dazu; jetzt ist die Grenze von drei erreicht.", "Zuerst eine Kasse archivieren oder aus ihr austreten.", "drei_kassen");
  }
  const s = Object.prototype.hasOwnProperty.call(SQL_SAETZE, k) ? SQL_SAETZE[k] : null;
  if (s) {
    return nein(s[0], s[1], s[2], s[3], k);
  }
  if (tabelleFehlt(err)) {
    return NICHT_EINGERICHTET();
  }
  return STOERUNG();
}

class LeseFehler extends Error {
  db;
  constructor(db) {
    super("lesen");
    this.db = db;
  }
}

export function erstelleKassa(abh) {
  const db = abh.db;
  const jetzt = abh.jetzt || (() => Date.now());
  const jetztIso = () => new Date(jetzt()).toISOString();
  async function gebremst(schluessel, max, sekunden, streng = false) {
    try {
      const {data: data, error: error} = await db.rpc("commons_bremse_zaehle", {
        p_schluessel: schluessel,
        p_sekunden: sekunden
      });
      if (error) {
        return streng;
      }
      return Number(data) > max;
    } catch (_e) {
      return streng;
    }
  }
  function sicher(r) {
    if (r && r.error) {
      throw new LeseFehler(r.error);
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
          throw new LeseFehler(r.error);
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
  function eindeutig(l) {
    return Array.from(new Set(l.filter(x => typeof x === "string" && UUID.test(x))));
  }
  async function namen(ids) {
    const m = {};
    const liste = eindeutig(ids);
    if (!liste.length) {
      return m;
    }
    const rows = await alleZu(liste, g => db.from("commons_profiles").select("id, name, handle").in("id", g).order("id"));
    rows.forEach(p => {
      m[p.id] = {
        name: String(p.name || ""),
        handle: String(p.handle || "")
      };
    });
    return m;
  }
  function nameVon(nm, id) {
    const x = typeof id === "string" ? nm[id] : null;
    return x ? x.name : GELOESCHT;
  }
  async function kassaLesen(id) {
    if (typeof id !== "string" || !UUID.test(id)) {
      return null;
    }
    return sicher(await db.from("commons_kassen").select("*").eq("id", id.toLowerCase()).maybeSingle()) || null;
  }
  async function mitgliedschaft(kassa, person) {
    return sicher(await db.from("commons_kassa_mitglieder").select("kassa, person, rolle, stand, eingeladen_von, eingeladen_am, antwort_am, dabei_seit").eq("kassa", kassa).eq("person", person).maybeSingle()) || null;
  }
  async function meinPlatz(person, programm) {
    const l = sicher(await db.from("commons_kassa_mitglieder").select("kassa, stand").eq("person", person).eq("programm", programm).in("stand", PLATZ_STAENDE).limit(1)) || [];
    return l.length ? {
      kassa: l[0].kassa,
      stand: l[0].stand
    } : null;
  }
  async function rolleInKassa(kassa, person) {
    const m = await mitgliedschaft(kassa, person);
    return m && m.stand === "dabei" ? m.rolle : null;
  }
  function darfBearbeiten(rolle) {
    return rolle === "inhaber" || rolle === "chef";
  }
  function schrittHochJetzt(zusatz, warum) {
    zusatz.schrittHoch = true;
    return schrittHochPruefen(zusatz.zf, warum);
  }
  const WARUM_AUSTRITT = "Trittst du als Inhaber aus, übernimmt ein anderes Mitglied die Kassa. Das geht wie die Übergabe nur mit frisch bestätigtem zweitem Faktor, damit niemand, der nur dein Gerät in der Hand hat, die Kassa einem anderen zuschieben kann.";
  const WARUM_CHEF = "Chefs bearbeiten die Abrechnungen, und der dienstälteste Chef wird Inhaber, wenn du gehst. Wer Chef ist, änderst du deshalb nur mit frisch bestätigtem zweitem Faktor, damit niemand, der nur dein Gerät in der Hand hat, sich die Kassa so verschaffen kann.";
  async function kassaMitRolle(id, ich) {
    const k = await kassaLesen(id);
    const rolle = k ? await rolleInKassa(k.id, ich.id) : null;
    return k && rolle ? {
      k: k,
      rolle: rolle
    } : null;
  }
  async function abrechnungMitRolle(id, ich) {
    if (typeof id !== "string" || !UUID.test(id)) {
      return null;
    }
    const a = sicher(await db.from("commons_kassa_abrechnungen").select("*").eq("id", id.toLowerCase()).maybeSingle());
    if (!a) {
      return null;
    }
    const x = await kassaMitRolle(a.kassa, ich);
    return x ? {
      a: a,
      k: x.k,
      rolle: x.rolle
    } : null;
  }
  async function fassungLesen(abrechnung, nr) {
    if (!(nr >= 1)) {
      return null;
    }
    return sicher(await db.from("commons_kassa_fassungen").select("abrechnung, nr, inhalt, pruefsumme, einnahmen_cent, offen_cent, von, grund, am").eq("abrechnung", abrechnung).eq("nr", nr).maybeSingle()) || null;
  }
  async function dabeiVon(kassa) {
    return (sicher(await db.from("commons_kassa_mitglieder").select("*").eq("kassa", kassa).eq("stand", "dabei")) || []).map(m => ({
      person: m.person,
      rolle: m.rolle,
      ohne_anteil: m.ohne_anteil === true
    }));
  }
  async function verlauf(kassa, abrechnung, art, von, ziel, details, gemeldet = false) {
    try {
      await db.from("commons_kassa_verlauf").insert(Object.assign({
        kassa: kassa,
        abrechnung: abrechnung,
        art: art,
        von: von,
        ziel: ziel,
        details: details
      }, gemeldet ? {
        gemeldet_am: jetztIso()
      } : {}));
    } catch (_e) {}
  }
  async function systemKonto() {
    try {
      const {data: data} = await db.from("commons_profiles").select("id").eq("handle", "commons").maybeSingle();
      return data ? data.id : null;
    } catch (_e) {
      return null;
    }
  }
  async function post(an, betreff, text) {
    try {
      const sys = await systemKonto();
      if (!sys || !an.handle) {
        return;
      }
      await db.from("commons_mails").insert({
        from_user: sys,
        to_user: an.id,
        to_addr: an.handle + "@" + MAIL_DOMAIN,
        subject: einzeilig(betreff, 200),
        body: ohneCodeZeile(text)
      });
      await abh.stups(an.id, {
        t: "mail"
      });
    } catch (_e) {}
  }
  async function melden(person, kassa, title, body) {
    await abh.push(person, {
      t: "kassa",
      title: title,
      body: body,
      kassa: kassa
    });
    await abh.stups(person, {
      t: "kassa"
    });
  }
  async function stupsAlle(personen, ausser) {
    for (const p of Array.from(new Set(personen))) {
      if (p !== ausser) {
        await abh.stups(p, {
          t: "kassa"
        });
      }
    }
  }
  function textEin(x, max, zeilen = false) {
    if (x === void 0 || x === null) {
      return "";
    }
    if (typeof x !== "string") {
      return null;
    }
    const t = x.trim();
    if (t.length > max) {
      return null;
    }
    return (zeilen ? UNSICHTBAR_ZEILE : UNSICHTBAR).test(t) ? null : t;
  }
  function postenLesen(roh, modus, dabei, fuerVorlage) {
    if (!Array.isArray(roh)) {
      return {
        ok: false,
        a: FORM("Die Posten fehlen.")
      };
    }
    if (roh.length > KASSA_MAX_POSTEN) {
      return {
        ok: false,
        a: nein(400, "Zu viele Posten.", "Eine Abrechnung hat höchstens " + KASSA_MAX_POSTEN + " Posten.", "Posten zusammenfassen.", "zu_viele")
      };
    }
    const raus = [];
    const personen = new Set;
    const ids = new Set;
    for (let i = 0; i < roh.length; i++) {
      const p = roh[i];
      const nr = "Posten " + (i + 1);
      if (!p || typeof p !== "object" || Array.isArray(p)) {
        return {
          ok: false,
          a: FORM(nr + " ist unlesbar.")
        };
      }
      const art = p.art === "mitglied" ? "mitglied" : p.art === "posten" ? "posten" : "";
      if (!art) {
        return {
          ok: false,
          a: FORM(nr + " ist weder Person noch Posten.")
        };
      }
      let id = "";
      if (!fuerVorlage) {
        if (p.id === void 0 || p.id === null || p.id === "") {
          id = crypto.randomUUID().toLowerCase();
        } else if (typeof p.id === "string" && UUID.test(p.id)) {
          id = p.id.toLowerCase();
        } else {
          return {
            ok: false,
            a: FORM(nr + " hat keine gültige Kennung.")
          };
        }
        if (ids.has(id)) {
          return {
            ok: false,
            a: FORM("Zwei Posten haben dieselbe Kennung.")
          };
        }
        ids.add(id);
      }
      let person = null;
      if (art === "mitglied") {
        if (typeof p.person !== "string" || !UUID.test(p.person)) {
          return {
            ok: false,
            a: FORM(nr + " nennt keine Person.")
          };
        }
        person = p.person.toLowerCase();
        if (!dabei.has(person)) {
          return {
            ok: false,
            a: nein(400, "Eine Person in der Aufteilung ist nicht Mitglied dieser Kassa.", "Anteile bekommen nur Mitglieder, die gerade dabei sind.", "Neu laden und die Person herausnehmen, oder sie erst einladen und annehmen lassen.", "person")
          };
        }
        if (personen.has(person)) {
          return {
            ok: false,
            a: nein(400, "Eine Person steht zweimal in der Aufteilung.", "Jede Person bekommt genau einen Anteil, sonst ist ihre Unterschrift nicht eindeutig.", "Die beiden Zeilen zu einer zusammenfassen.", "doppelt")
          };
        }
        personen.add(person);
      } else if (p.person !== void 0 && p.person !== null && p.person !== "") {
        return {
          ok: false,
          a: FORM(nr + " ist ein Posten ohne Person, trägt aber eine Person.")
        };
      }
      const bezeichnung = textEin(p.bezeichnung, 80);
      if (bezeichnung === null || art === "posten" && !bezeichnung) {
        return {
          ok: false,
          a: nein(400, "Eine Bezeichnung geht so nicht.", "Bezeichnungen haben höchstens 80 Zeichen, ohne unsichtbare Steuerzeichen; ein Posten ohne Person braucht eine, sonst weiß niemand, wofür das Geld ist.", "Die Bezeichnung eintragen oder kürzen, zum Beispiel Nebenkosten.", "text")
        };
      }
      const notiz = fuerVorlage ? "" : textEin(p.notiz, 300, true);
      if (notiz === null) {
        return {
          ok: false,
          a: nein(400, "Eine Notiz geht so nicht.", "Notizen haben höchstens 300 Zeichen, ohne unsichtbare Steuerzeichen.", "Die Notiz kürzen und neu eintippen statt einfügen.", "text")
        };
      }
      if (p.vorab !== void 0 && p.vorab !== null && typeof p.vorab !== "boolean") {
        return {
          ok: false,
          a: FORM(nr + ": vorab ist weder ja noch nein.")
        };
      }
      const vorab = p.vorab === true;
      if (vorab && (art !== "posten" || modus !== "prozent")) {
        return {
          ok: false,
          a: nein(400, "Vorab abziehen geht nur bei einem Posten ohne Person im Prozent-Modus.", "Vorab heißt: ein fester Betrag geht ab, bevor die Prozente gerechnet werden.", "Den Schalter vorab bei diesem Posten ausmachen.", "form")
        };
      }
      const fehlt = v => v === void 0 || v === null;
      let bp = null;
      let cent = null;
      if (modus === "prozent" && !vorab) {
        if (!fehlt(p.bp) || !fuerVorlage) {
          bp = ganz(p.bp, 0, KASSA_VOLL_BP);
          if (bp === null) {
            return {
              ok: false,
              a: nein(400, "Ein Prozentsatz ist ungültig.", "Prozent gehen von 0,00 bis 100,00 mit höchstens zwei Nachkommastellen.", "Den Prozentsatz neu eintippen.", "prozent")
            };
          }
        }
      } else if (!fehlt(p.cent) || !fuerVorlage) {
        cent = ganz(p.cent, 0, KASSA_MAX_CENT);
        if (cent === null) {
          return {
            ok: false,
            a: nein(400, "Ein Betrag ist ungültig.", "Beträge sind ganze Cent, ohne Komma und nicht negativ.", "Den Betrag neu eintippen.", "betrag")
          };
        }
      }
      raus.push({
        id: id,
        art: art,
        person: person,
        bezeichnung: bezeichnung,
        notiz: notiz,
        vorab: vorab,
        bp: bp,
        cent: cent
      });
    }
    return {
      ok: true,
      posten: raus
    };
  }
  async function offenFuer(person, kassen) {
    const ids = Object.keys(kassen).filter(k => !kassen[k].archiviert_am);
    if (!ids.length) {
      return [];
    }
    const abr = await alleZu(ids, g => db.from("commons_kassa_abrechnungen").select("id, kassa, monat, titel, fassung, status").in("kassa", g).eq("status", "zur_unterschrift").order("id"));
    if (!abr.length) {
      return [];
    }
    const aIds = abr.map(a => a.id);
    const nrs = Array.from(new Set(abr.map(a => a.fassung)));
    const [fas, unt] = await Promise.all([ alleZu(aIds, g => db.from("commons_kassa_fassungen").select("abrechnung, nr, inhalt").in("abrechnung", g).in("nr", nrs).order("abrechnung").order("nr")), alleZu(aIds, g => db.from("commons_kassa_unterschriften").select("abrechnung, fassung").eq("person", person).in("abrechnung", g).order("abrechnung").order("fassung")) ]);
    const fMap = {};
    fas.forEach(f => {
      fMap[f.abrechnung + "|" + f.nr] = f;
    });
    const hat = new Set(unt.map(u => u.abrechnung + "|" + u.fassung));
    return abr.filter(a => {
      const f = fMap[a.id + "|" + a.fassung];
      const unter = f && f.inhalt && Array.isArray(f.inhalt.unterzeichner) ? f.inhalt.unterzeichner : [];
      return unter.indexOf(person) >= 0 && !hat.has(a.id + "|" + a.fassung);
    }).map(a => ({
      kassa: a.kassa,
      kassa_name: kassen[a.kassa].name,
      abrechnung: a.id,
      monat: a.monat,
      titel: a.titel,
      fassung: a.fassung
    })).sort((x, y) => x.monat < y.monat ? -1 : x.monat > y.monat ? 1 : 0);
  }
  async function uebersicht(ich) {
    let raeume = null;
    let raeumeFehler = false;
    const raeumeP = programmRaeume(ich).then(r => {
      raeume = r;
    }, e => {
      raeumeFehler = !(e instanceof LeseFehler && tabelleFehlt(e.db));
    });
    const meine = sicher(await db.from("commons_kassa_mitglieder").select("kassa, rolle, stand, eingeladen_von, eingeladen_am").eq("person", ich.id).in("stand", [ "eingeladen", "dabei" ])) || [];
    const ids = eindeutig(meine.map(m => m.kassa));
    const kassen = ids.length ? await alleZu(ids, g => db.from("commons_kassen").select("id, name, beschreibung, archiviert_am").in("id", g).order("id")) : [];
    const kMap = {};
    kassen.forEach(k => {
      kMap[k.id] = k;
    });
    const dabei = meine.filter(m => m.stand === "dabei" && kMap[m.kassa]);
    const dabeiIds = dabei.map(m => m.kassa);
    const anzahl = {};
    const meineKassen = {};
    dabei.forEach(m => {
      meineKassen[m.kassa] = kMap[m.kassa];
    });
    const einladungen = meine.filter(m => m.stand === "eingeladen" && kMap[m.kassa] && !kMap[m.kassa].archiviert_am);
    const [, offen, nm] = await Promise.all([ (async () => {
      if (!dabeiIds.length) {
        return;
      }
      const alle = await alleZu(dabeiIds, g => db.from("commons_kassa_mitglieder").select("kassa, person").in("kassa", g).eq("stand", "dabei").order("kassa").order("person"));
      alle.forEach(m => {
        anzahl[m.kassa] = (anzahl[m.kassa] || 0) + 1;
      });
    })(), offenFuer(ich.id, meineKassen), namen(einladungen.map(m => m.eingeladen_von)) ]);
    const offenJe = {};
    offen.forEach(o => {
      offenJe[o.kassa] = (offenJe[o.kassa] || 0) + 1;
    });
    await raeumeP;
    const mitProgramm = id => raeume && Object.prototype.hasOwnProperty.call(raeume.jeKassa, id) ? {
      programm: raeume.jeKassa[id]
    } : {};
    return ok(Object.assign({
      kassen: dabei.map(m => Object.assign({
        id: m.kassa,
        name: kMap[m.kassa].name,
        beschreibung: kMap[m.kassa].beschreibung,
        rolle: m.rolle,
        mitglieder: anzahl[m.kassa] || 1,
        archiviert: !!kMap[m.kassa].archiviert_am,
        offen_meine: offenJe[m.kassa] || 0
      }, mitProgramm(m.kassa))).sort((a, b) => (a.archiviert === b.archiviert ? 0 : a.archiviert ? 1 : -1) || a.name.localeCompare(b.name, "de")),
      einladungen: einladungen.map(m => Object.assign({
        kassa: m.kassa,
        name: kMap[m.kassa].name,
        rolle: m.rolle,
        am: m.eingeladen_am,
        von_name: nameVon(nm, m.eingeladen_von)
      }, mitProgramm(m.kassa))),
      offen: offen,
      offen_anzahl: offen.length
    }, raeume ? {
      programme: raeume.programme
    } : {}, raeumeFehler ? {
      programme_fehler: true
    } : {}));
  }
  async function programmRaeume(ich) {
    const meine = (sicher(await db.from("commons_kassa_mitglieder").select("kassa, rolle, stand, eingeladen_von, eingeladen_am, programm").eq("person", ich.id).in("programm", PROGRAMM_IDS).in("stand", PLATZ_STAENDE)) || []).filter(m => istProgramm(m.programm));
    const ids = eindeutig(meine.map(m => m.kassa));
    const kassen = ids.length ? await alleZu(ids, g => db.from("commons_kassen").select("id, name, archiviert_am").in("id", g).order("id")) : [];
    const kMap = {};
    kassen.forEach(k => {
      kMap[k.id] = k;
    });
    const leitend = meine.filter(m => m.stand === "dabei" && darfBearbeiten(m.rolle) && kMap[m.kassa]).map(m => m.kassa);
    const anfragen2 = {};
    if (leitend.length) {
      (await alleZu(leitend, g => db.from("commons_kassa_mitglieder").select("kassa, person").in("kassa", g).eq("stand", "angefragt").order("kassa").order("person"))).forEach(x => {
        anfragen2[x.kassa] = (anfragen2[x.kassa] || 0) + 1;
      });
    }
    const gefragt = meine.filter(m => m.stand === "angefragt" && kMap[m.kassa]).map(m => m.kassa);
    const inhaber = {};
    if (gefragt.length) {
      (await alleZu(gefragt, g => db.from("commons_kassa_mitglieder").select("kassa, person").in("kassa", g).eq("rolle", "inhaber").eq("stand", "dabei").order("kassa"))).forEach(x => {
        inhaber[x.kassa] = x.person;
      });
    }
    const nm = await namen(meine.filter(m => m.stand === "eingeladen").map(m => m.eingeladen_von).concat(Object.values(inhaber)));
    const programme = {};
    const jeKassa = {};
    for (const m of meine) {
      const k = kMap[m.kassa];
      if (!k) {
        continue;
      }
      jeKassa[k.id] = m.programm;
      programme[m.programm] = Object.assign({
        kassa: k.id,
        name: k.name,
        stand: m.stand,
        rolle: m.rolle,
        archiviert: !!k.archiviert_am,
        seit: m.eingeladen_am
      }, leitend.indexOf(k.id) >= 0 ? {
        anfragen: anfragen2[k.id] || 0
      } : {}, m.stand === "eingeladen" ? {
        von_name: nameVon(nm, m.eingeladen_von)
      } : {}, m.stand === "angefragt" ? {
        inhaber_name: inhaber[k.id] ? nameVon(nm, inhaber[k.id]) : ""
      } : {});
    }
    return {
      programme: programme,
      jeKassa: jeKassa
    };
  }
  async function raumStichtage(kassa) {
    const m = {};
    try {
      const l = sicher(await db.from("commons_kassa_abrechnungen").select("id, stichtag").eq("kassa", kassa).limit(1e3)) || [];
      l.forEach(x => {
        if (istTag(x.stichtag)) {
          m[x.id] = x.stichtag;
        }
      });
    } catch (e) {
      if (!(e instanceof LeseFehler && tabelleFehlt(e.db))) {
        throw e;
      }
    }
    return m;
  }
  async function zeitraeume(kassa) {
    const m = {};
    try {
      const l = sicher(await db.from("commons_kassa_abrechnungen").select("id, zeitraum_von, zeitraum_bis").eq("kassa", kassa).limit(1e3)) || [];
      l.forEach(x => {
        if (istTag(x.zeitraum_von) && istTag(x.zeitraum_bis)) {
          m[x.id] = {
            von: x.zeitraum_von,
            bis: x.zeitraum_bis
          };
        }
      });
    } catch (e) {
      if (!(e instanceof LeseFehler && tabelleFehlt(e.db))) {
        throw e;
      }
    }
    return m;
  }
  async function raumLage(k) {
    const l = (sicher(await db.from("commons_kassa_abrechnungen").select("id, stichtag, status, erstellt_am").eq("kassa", k.id).neq("status", "verworfen").limit(1e3)) || []).filter(x => istTag(x.stichtag));
    l.sort((x, y) => x.stichtag < y.stichtag ? 1 : x.stichtag > y.stichtag ? -1 : 0);
    const offen = l.find(x => x.status === "entwurf" || x.status === "zur_unterschrift") || null;
    let basis = null;
    if (l.length) {
      const z = sicher(await db.from("commons_kassa_abrechnungen").select("id, stichtag, raum").eq("id", l[0].id).maybeSingle());
      if (z && z.raum && typeof z.raum === "object") {
        basis = {
          id: z.id,
          stichtag: z.stichtag,
          raum: z.raum
        };
      }
    }
    const beginn = istTag(k.zeitraum_ab) ? k.zeitraum_ab : wienTag(Date.parse(String(k.erstellt_am || "")) || jetzt());
    return {
      basis: basis,
      offen: offen,
      von: basis ? tagPlus(basis.stichtag, 1) : beginn
    };
  }
  async function raumStand(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    const k = x.k;
    if (!istProgramm(k.programm)) {
      return sqlFehler({
        message: "commons_raum_kein_raum"
      });
    }
    if (x.rolle !== "inhaber") {
      return sqlFehler({
        message: "commons_raum_nur_inhaber"
      });
    }
    if (typeof k.verlust_vortragen !== "boolean") {
      return NICHT_EINGERICHTET();
    }
    const lage = await raumLage(k);
    const gleich = !!lage.basis && lage.basis.raum.quelle === ich.id;
    const vortrag = k.verlust_vortragen && lage.basis && Number.isSafeInteger(lage.basis.raum.vortrag_nachher) ? Number(lage.basis.raum.vortrag_nachher) : 0;
    const zeilen = mit048(k) && istRegel(k.regel) && !lage.offen && !k.archiviert_am ? await regelZeilen(k.id) : null;
    const faellig = zeilen ? regelFaellig(k.regel, wienTag(jetzt()), regelSchon(zeilen)) : null;
    const regelJetzt = faellig && lage.von <= monatLetzter(faellig) ? {
      monat: faellig,
      stichtag: monatLetzter(faellig),
      mitnehmen: k.regel.mitnehmen === true
    } : null;
    return ok({
      raum: {
        regel_faellig: regelJetzt,
        kassa: k.id,
        programm: k.programm,
        heute: wienTag(jetzt()),
        von: lage.von,
        verlust_vortragen: k.verlust_vortragen,
        zeitraum_ab: istTag(k.zeitraum_ab) ? k.zeitraum_ab : null,
        vortrag: vortrag,
        archiviert: !!k.archiviert_am,
        offen: lage.offen ? {
          id: lage.offen.id,
          stichtag: lage.offen.stichtag,
          status: lage.offen.status
        } : null,
        basis: lage.basis ? {
          id: lage.basis.id,
          stichtag: lage.basis.stichtag,
          quelle_gleich: gleich,
          liste: gleich ? lage.basis.raum.liste : null,
          filter: gleich ? lage.basis.raum.filter || {} : null,
          offene: gleich && Array.isArray(lage.basis.raum.offene) ? lage.basis.raum.offene : []
        } : null
      }
    });
  }
  async function raumAbrechnen(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    const k = x.k;
    if (!istProgramm(k.programm)) {
      return sqlFehler({
        message: "commons_raum_kein_raum"
      });
    }
    if (!darfBearbeiten(x.rolle)) {
      return sqlFehler({
        message: "commons_raum_nur_inhaber"
      });
    }
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (typeof k.verlust_vortragen !== "boolean") {
      return NICHT_EINGERICHTET();
    }
    if (await gebremst("kassa-abr:" + ich.id, 60, 3600)) {
      return ZU_VIELE("neue Abrechnungen");
    }
    const dabei = await dabeiVon(k.id);
    const inh = dabei.find(d => d.rolle === "inhaber") || null;
    let eingabe = b;
    let quelle = ich.id;
    if (x.rolle !== "inhaber") {
      const st = k.raum_stand;
      const v = st && typeof st === "object" && !Array.isArray(st) ? st.vorschlag : null;
      if (!inh || k.raum_stand_von !== inh.person || !v || typeof v !== "object" || Array.isArray(v)) {
        return nein(409, "Vom Inhaber liegt noch kein Stand zum Abrechnen vor.", "Die Zahlen kommen aus dem Programm des Inhabers; sein Gerät rechnet sie, sobald er COMMONS öffnet.", "Den Inhaber bitten, COMMONS einmal zu öffnen; danach hier noch einmal abrechnen.", "raum_kein_stand");
      }
      if (b.regel_monat !== void 0) {
        return sqlFehler({
          message: "commons_regel_monat"
        });
      }
      eingabe = Object.assign({}, v);
      quelle = inh.person;
    }
    let sofort = null;
    if (b.gleich_freigeben === true) {
      if (b.aufteilung !== void 0) {
        if (!b.aufteilung || typeof b.aufteilung !== "object" || b.aufteilung.modus !== "prozent") {
          return FORM("Die Aufteilung ist nicht in Prozent.");
        }
        const r = regelEingabe({
          modus: "prozent",
          posten: b.aufteilung.posten
        }, {
          raum: true,
          dabei: dabei,
          ich: ich.id,
          heute: wienTag(jetzt()),
          vorher: null,
          am: jetztIso()
        });
        if (typeof r === "string") {
          return nein(400, "Die Aufteilung geht so nicht. Angelegt wurde nichts.", r, "Die Prozente prüfen und noch einmal abrechnen.", "aufteilung");
        }
        sofort = r;
      } else if (istRegel(k.regel)) {
        sofort = k.regel;
      }
    } else if (b.gleich_freigeben !== void 0 && b.gleich_freigeben !== false) {
      return FORM("Gleich freigeben ist weder ja noch nein.");
    }
    const lage = await raumLage(k);
    if (lage.offen) {
      return nein(409, "Die Abrechnung bis " + tagText(lage.offen.stichtag) + " ist noch nicht abgeschlossen.", "Der nächste Zeitraum beginnt erst, wenn sie von allen unterschrieben oder verworfen ist. Sonst zählte eine Buchung doppelt.", "Die offene Abrechnung abschließen oder verwerfen.", "raum_offen");
    }
    let regelMonat = null;
    if (b.regel_monat !== void 0) {
      const zeilen = mit048(k) ? await regelZeilen(k.id) : null;
      if (!zeilen) {
        return NICHT_EINGERICHTET();
      }
      if (!istRegel(k.regel)) {
        return sqlFehler({
          message: "commons_regel_aus"
        });
      }
      const f = regelFaellig(k.regel, wienTag(jetzt()), regelSchon(zeilen));
      if (!f || b.regel_monat !== f || b.stichtag !== monatLetzter(f) || b.mitnehmen !== (k.regel.mitnehmen === true) || b.von !== void 0 && b.von !== lage.von) {
        return sqlFehler({
          message: "commons_regel_monat"
        });
      }
      regelMonat = f;
    }
    const ohneKassa = Object.assign({}, eingabe);
    delete ohneKassa.kassa;
    delete ohneKassa.regel_monat;
    delete ohneKassa.gleich_freigeben;
    delete ohneKassa.aufteilung;
    delete ohneKassa.aktion;
    const g = raumBauen(ohneKassa, {
      quelle: quelle,
      programm: k.programm,
      basis: lage.basis,
      von: lage.von,
      vortragen: k.verlust_vortragen === true,
      heute: wienTag(jetzt())
    });
    if (!g.ok) {
      if (quelle !== ich.id && (g.code === "raum_veraltet" || g.code === "raum_von")) {
        return nein(409, "Der Stand des Inhabers ist älter als die letzte Abrechnung.", "Seit er festgehalten wurde, wurde abgerechnet. Mit ihm zählte ein Tag doppelt.", "Den Inhaber bitten, COMMONS einmal zu öffnen; danach hier noch einmal abrechnen.", "raum_veraltet");
      }
      return nein(g.status, g.satz, g.warum, g.tun, g.code);
    }
    const {data: a, error: error} = await db.from("commons_kassa_abrechnungen").insert(Object.assign({
      kassa: k.id,
      monat: g.monat,
      titel: g.titel,
      erstellt_von: ich.id,
      stichtag: g.raum.stichtag,
      raum: g.raum
    }, regelMonat ? {
      regel_monat: regelMonat
    } : {})).select("id, monat, titel, status, fassung, stichtag").maybeSingle();
    if (error) {
      if (String(error.code) === "23505") {
        return nein(409, regelMonat ? "Für " + monatText(regelMonat) + " gibt es schon die monatliche Abrechnung." : "Bis " + tagText(g.raum.stichtag) + " gibt es schon eine Abrechnung.", "Jeder Tag kommt genau einmal in eine Abrechnung.", "Die Kassa neu laden.", "doppelt");
      }
      return sqlFehler(error);
    }
    if (!a) {
      return STOERUNG();
    }
    await verlauf(k.id, a.id, "abrechnung", ich.id, null, Object.assign({
      monat: g.monat,
      stichtag: g.raum.stichtag
    }, regelMonat ? {
      regel: true
    } : {}), true);
    const leute = dabei.map(d => d.person);
    await stupsAlle(leute, ich.id);
    const dabeiSet = new Set(leute);
    const vorlage = (Array.isArray(k.vorlage) ? k.vorlage : []).filter(p => p && (p.art !== "mitglied" || dabeiSet.has(p.person)));
    const regelStand = regelMonat ? await regelAnwenden(k, a, Number(g.raum.einnahmen), ich.id, true) : sofort ? await regelAnwenden(Object.assign({}, k, {
      regel: sofort
    }), a, Number(g.raum.einnahmen), ich.id, true) : null;
    return ok(Object.assign({
      abrechnung: a,
      raum: g.raum,
      vorlage: vorlage
    }, regelStand ? {
      regel: regelStand
    } : {}));
  }
  async function raumStandSetzen(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    const k = x.k;
    if (!istProgramm(k.programm)) {
      return sqlFehler({
        message: "commons_raum_kein_raum"
      });
    }
    if (x.rolle !== "inhaber") {
      return NUR_INHABER("Den Stand für alle festhalten");
    }
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (typeof k.verlust_vortragen !== "boolean" || !Object.prototype.hasOwnProperty.call(k, "raum_stand")) {
      return NICHT_EINGERICHTET();
    }
    if (await gebremst("kassa-stand:" + ich.id, 30, 3600)) {
      return ZU_VIELE("Stände");
    }
    const lage = await raumLage(k);
    const vortrag = k.verlust_vortragen && lage.basis && Number.isSafeInteger(lage.basis.raum.vortrag_nachher) ? Number(lage.basis.raum.vortrag_nachher) : 0;
    const stand = standPruefen(b.stand, {
      von: lage.von,
      heute: wienTag(jetzt()),
      vortragen: k.verlust_vortragen === true,
      vortragVorher: vortrag
    });
    if (!stand) {
      return nein(400, "Der Stand kam nicht in der vereinbarten Form an. Gespeichert wurde nichts.", "Er passt nicht zum Zeitraum dieses Raums oder enthält Werte außerhalb der Grenzen.", "Die Kassa neu laden und „Jetzt aktualisieren“ tippen.", "stand_form");
    }
    let ablage = stand;
    const v0 = b.vorschlag;
    if (v0 && typeof v0 === "object" && !Array.isArray(v0)) {
      const v = Object.assign({}, v0);
      delete v.kassa;
      delete v.aktion;
      const g = raumBauen(v, {
        quelle: ich.id,
        programm: k.programm,
        basis: lage.basis,
        von: lage.von,
        vortragen: k.verlust_vortragen === true,
        heute: wienTag(jetzt())
      });
      if (g.ok && v.mitnehmen === false && v.stichtag === stand.bis && v.von === lage.von) {
        const mit = Object.assign({}, stand, {
          vorschlag: v
        });
        if (JSON.stringify(mit).length <= VORSCHLAG_MAX_BYTES) {
          ablage = mit;
        }
      }
    }
    const am = jetztIso();
    const {error: error} = await db.from("commons_kassen").update({
      raum_stand: ablage,
      raum_stand_am: am,
      raum_stand_von: ich.id
    }).eq("id", k.id);
    if (error) {
      return sqlFehler(error);
    }
    return ok({
      stand_am: am,
      vorschlag: ablage !== stand
    });
  }
  function standFuerMitglieder(k, mit, nm) {
    const s = k.raum_stand;
    if (!s || typeof s !== "object" || Array.isArray(s) || typeof k.raum_stand_am !== "string" || typeof k.raum_stand_von !== "string") {
      return null;
    }
    const inh = mit.find(m => m.rolle === "inhaber" && m.stand === "dabei");
    if (!inh || inh.person !== k.raum_stand_von) {
      return null;
    }
    const aus = Object.assign({}, s, {
      am: k.raum_stand_am,
      von_name: nameVon(nm, k.raum_stand_von)
    });
    delete aus.vorschlag;
    const v = s.vorschlag;
    if (v && typeof v === "object" && istTag(v.stichtag)) {
      aus.abrechenbar_bis = v.stichtag;
    }
    return aus;
  }
  async function auszahlungen(abr) {
    const fertig = abr.filter(a => a.status === "abgeschlossen" && a.fassung >= 1).sort((p, q) => String(p.abgeschlossen_am) < String(q.abgeschlossen_am) ? 1 : -1).slice(0, 24);
    if (!fertig.length) {
      return [];
    }
    const fas = await alleZu(fertig.map(a => a.id), g => db.from("commons_kassa_fassungen").select("abrechnung, nr, inhalt, einnahmen_cent").in("abrechnung", g).in("nr", Array.from(new Set(fertig.map(a => a.fassung)))).order("abrechnung").order("nr"));
    const fMap = {};
    fas.forEach(f => {
      fMap[f.abrechnung + "|" + f.nr] = f;
    });
    return fertig.map(a => {
      const f = fMap[a.id + "|" + a.fassung];
      const posten = f && f.inhalt && Array.isArray(f.inhalt.posten) ? f.inhalt.posten : [];
      const je = [];
      let sonst = 0;
      posten.forEach(p => {
        const c = Number(p && p.cent);
        if (!Number.isSafeInteger(c) || c < 0) {
          return;
        }
        if (p.art === "mitglied" && typeof p.person === "string" && UUID.test(p.person)) {
          je.push({
            person: p.person.toLowerCase(),
            cent: c
          });
        } else {
          sonst += c;
        }
      });
      return {
        abrechnung: a.id,
        monat: a.monat,
        titel: a.titel,
        datum: a.abgeschlossen_am,
        einnahmen_cent: f ? Number(f.einnahmen_cent) : null,
        je: je,
        sonst_cent: sonst
      };
    });
  }
  async function ohneAnteilSetzen(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("„Ohne Anteil“ setzen");
    }
    if (x.k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (typeof b.ohne_anteil !== "boolean") {
      return FORM("ohne_anteil ist kein Ja/Nein");
    }
    const person = typeof b.person === "string" && UUID.test(b.person) ? b.person.toLowerCase() : null;
    if (!person) {
      return FORM("person fehlt");
    }
    const m = sicher(await db.from("commons_kassa_mitglieder").select("*").eq("kassa", x.k.id).eq("person", person).maybeSingle());
    if (!m || m.stand !== "dabei" && m.stand !== "eingeladen") {
      return nein(404, "Diese Person ist in dieser Kassa nicht dabei.", "Markieren lassen sich nur Mitglieder und Eingeladene.", "Die Kassa neu laden.", "nicht_da");
    }
    if (!Object.prototype.hasOwnProperty.call(m, "ohne_anteil")) {
      return NICHT_EINGERICHTET();
    }
    if (x.rolle === "chef" && person !== ich.id && m.rolle === "inhaber") {
      return nein(403, "Das darf beim Inhaber nur der Inhaber.", "Chefs markieren Chefs, Mitarbeiter und sich selbst.", "Den Inhaber bitten.", "keine_rechte");
    }
    if (m.ohne_anteil === b.ohne_anteil) {
      return ok({
        ohne_anteil: b.ohne_anteil,
        unveraendert: true
      });
    }
    const {error: error} = await db.from("commons_kassa_mitglieder").update({
      ohne_anteil: b.ohne_anteil
    }).eq("kassa", x.k.id).eq("person", person);
    if (error) {
      return sqlFehler(error);
    }
    return ok({
      ohne_anteil: b.ohne_anteil
    });
  }
  async function meineAnteile(ich) {
    const meine = sicher(await db.from("commons_kassa_mitglieder").select("kassa").eq("person", ich.id).eq("stand", "dabei")) || [];
    const ids = eindeutig(meine.map(m => m.kassa));
    const leer = {
      summen: anteileSummen([], jetzt()),
      eintraege: [],
      gekuerzt: false
    };
    if (!ids.length) {
      return ok(leer);
    }
    const kassen = await alleZu(ids, g => db.from("commons_kassen").select("*").in("id", g).order("id"));
    const kMap = {};
    kassen.forEach(k => {
      kMap[k.id] = k;
    });
    const abr = (await alleZu(ids, g => db.from("commons_kassa_abrechnungen").select("id, kassa, monat, titel, status, fassung, geaendert_am, abgeschlossen_am").in("kassa", g).neq("status", "verworfen").gte("fassung", 1).order("id"))).filter(a => kMap[a.kassa]);
    const neuAbr = await neueAlsAlte(ids);
    if (!abr.length && !neuAbr.length) {
      return ok(leer);
    }
    const aIds = abr.map(a => a.id);
    const nrs = Array.from(new Set(abr.map(a => a.fassung)));
    const [fas, unt, einw] = await Promise.all([ alleZu(aIds, g => db.from("commons_kassa_fassungen").select("abrechnung, nr, inhalt").in("abrechnung", g).in("nr", nrs).order("abrechnung").order("nr")), alleZu(aIds, g => db.from("commons_kassa_unterschriften").select("abrechnung, fassung").eq("person", ich.id).in("abrechnung", g).order("abrechnung").order("fassung")), alleZu(aIds, g => db.from("commons_kassa_verlauf").select("abrechnung, details").eq("von", ich.id).eq("art", "einwand").in("abrechnung", g).order("abrechnung")) ]);
    const fMap = {};
    fas.forEach(f => {
      fMap[f.abrechnung + "|" + f.nr] = f;
    });
    const hat = new Set(unt.map(u => u.abrechnung + "|" + u.fassung));
    const einwand2 = new Set(einw.map(v => v.abrechnung + "|" + (v.details && Number.isSafeInteger(v.details.nr) ? v.details.nr : "")));
    const zeilen = [];
    for (const a of abr) {
      const f = fMap[a.id + "|" + a.fassung];
      const posten = f && f.inhalt && Array.isArray(f.inhalt.posten) ? f.inhalt.posten : [];
      const p = posten.find(x => x && x.art === "mitglied" && x.person === ich.id);
      if (!p) {
        continue;
      }
      const cent = Number(p.cent);
      if (!Number.isSafeInteger(cent) || cent < 0) {
        continue;
      }
      const schl = a.id + "|" + a.fassung;
      const stand = a.status === "abgeschlossen" ? "erhalten" : a.status === "entwurf" ? "entwurf" : hat.has(schl) ? "unterschrieben" : einwand2.has(schl) ? "einwand" : "offen";
      const datum = a.status === "abgeschlossen" && a.abgeschlossen_am ? a.abgeschlossen_am : a.geaendert_am;
      const k = kMap[a.kassa];
      zeilen.push(Object.assign({
        kassa: a.kassa,
        kassa_name: k.name,
        archiviert: !!k.archiviert_am,
        abrechnung: a.id,
        abr_monat: a.monat,
        titel: a.titel,
        datum: datum,
        monat: wienMonat(datum),
        cent: cent,
        bp: Number.isSafeInteger(p.bp) ? p.bp : null,
        stand: stand
      }, istProgramm(k.programm) ? {
        programm: k.programm
      } : {}));
    }
    for (const a of neuAbr) {
      const p = a.f.inhalt.posten.find(x => x && x.art === "mitglied" && x.person === ich.id);
      if (!p) {
        continue;
      }
      const cent = Number(p.cent);
      if (!Number.isSafeInteger(cent) || cent < 0) {
        continue;
      }
      const k = kMap[a.kassa];
      if (!k) {
        continue;
      }
      zeilen.push(Object.assign({
        kassa: a.kassa,
        kassa_name: k.name,
        archiviert: !!k.archiviert_am,
        abrechnung: a.id,
        abr_monat: a.monat,
        titel: a.titel,
        datum: a.abgeschlossen_am,
        monat: wienMonat(a.abgeschlossen_am),
        cent: cent,
        bp: Number.isSafeInteger(p.bp) ? p.bp : null,
        stand: "erhalten",
        neu: true
      }, istProgramm(k.programm) ? {
        programm: k.programm
      } : {}));
    }
    zeilen.sort((x, y) => String(x.datum) < String(y.datum) ? 1 : String(x.datum) > String(y.datum) ? -1 : x.abrechnung < y.abrechnung ? -1 : 1);
    return ok({
      summen: anteileSummen(zeilen, jetzt()),
      eintraege: zeilen.slice(0, ANTEILE_MAX),
      gekuerzt: zeilen.length > ANTEILE_MAX
    });
  }
  async function kassaHolen(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    const k = x.k;
    const mit = sicher(await db.from("commons_kassa_mitglieder").select("*").eq("kassa", k.id).in("stand", [ "eingeladen", "dabei" ])) || [];
    const abr = sicher(await db.from("commons_kassa_abrechnungen").select("id, monat, titel, status, fassung, erstellt_am, geaendert_am, abgeschlossen_am").eq("kassa", k.id).order("monat", {
      ascending: false
    }).order("erstellt_am", {
      ascending: false
    }).limit(240)) || [];
    const aIds = abr.map(a => a.id);
    const nrs = Array.from(new Set(abr.map(a => a.fassung).filter(n => n >= 1)));
    const fas = aIds.length && nrs.length ? await alleZu(aIds, g => db.from("commons_kassa_fassungen").select("abrechnung, nr, einnahmen_cent, offen_cent").in("abrechnung", g).in("nr", nrs).order("abrechnung").order("nr")) : [];
    const fMap = {};
    fas.forEach(f => {
      fMap[f.abrechnung + "|" + f.nr] = f;
    });
    const unt = aIds.length && nrs.length ? await alleZu(aIds, g => db.from("commons_kassa_unterschriften").select("abrechnung, fassung, person").in("abrechnung", g).in("fassung", nrs).order("abrechnung").order("fassung").order("person")) : [];
    const untJe = {};
    unt.forEach(u => {
      (untJe[u.abrechnung + "|" + u.fassung] = untJe[u.abrechnung + "|" + u.fassung] || []).push(u.person);
    });
    const vl = sicher(await db.from("commons_kassa_verlauf").select("id, abrechnung, art, von, ziel, details, am").eq("kassa", k.id).order("am", {
      ascending: false
    }).limit(50)) || [];
    const raum = istProgramm(k.programm);
    const leitet = raum && darfBearbeiten(x.rolle);
    const anf = leitet ? sicher(await db.from("commons_kassa_mitglieder").select("person, eingeladen_am").eq("kassa", k.id).eq("stand", "angefragt").order("eingeladen_am").order("person").limit(KASSA_MAX_LEUTE)) || [] : [];
    const ausz = await auszahlungen(abr);
    const rz = mit048(k) ? await regelZeilen(k.id) : null;
    const regelJe = {};
    (rz || []).forEach(z => {
      if (z.regel_monat) {
        regelJe[z.id] = z.regel_monat;
      }
    });
    const regelLeute = istRegel(k.regel) ? k.regel.posten.map(p => p.person).concat([ k.regel.von ]) : [];
    const nm = await namen(regelLeute.concat(mit.map(m => m.person)).concat(vl.map(v => v.von), vl.map(v => v.ziel), anf.map(a => a.person), ausz.reduce((l, z) => l.concat(z.je.map(j => j.person)), []), raum && typeof k.raum_stand_von === "string" ? [ k.raum_stand_von ] : []));
    const stand = raum ? standFuerMitglieder(k, mit, nm) : null;
    const stichtage = raum ? await raumStichtage(k.id) : {};
    const zeiten = abr.length ? await zeitraeume(k.id) : {};
    const mit046 = raum && typeof k.verlust_vortragen === "boolean";
    return ok(Object.assign({
      kassa: Object.assign({
        id: k.id,
        name: k.name,
        beschreibung: k.beschreibung,
        archiviert: !!k.archiviert_am,
        archiviert_am: k.archiviert_am,
        erstellt_am: k.erstellt_am,
        vorlage: Array.isArray(k.vorlage) ? k.vorlage : []
      }, raum ? {
        programm: k.programm
      } : {}, mit046 ? {
        verlust_vortragen: k.verlust_vortragen,
        zeitraum_ab: istTag(k.zeitraum_ab) ? k.zeitraum_ab : null,
        raum_bereit: true
      } : {}),
      rolle: x.rolle,
      darf_bearbeiten: darfBearbeiten(x.rolle) && !k.archiviert_am,
      regel_bereit: !!rz && (!raum || typeof k.verlust_vortragen === "boolean"),
      darf_regel: !!rz && !k.archiviert_am && darfBearbeiten(x.rolle) && (!raum || typeof k.verlust_vortragen === "boolean"),
      regel: rz ? regelAnsicht(k, rz, nm) : null,
      mitglieder: mit.map(m => ({
        person: m.person,
        name: nameVon(nm, m.person),
        handle: (nm[m.person] || {
          handle: ""
        }).handle,
        rolle: m.rolle,
        stand: m.stand,
        dabei_seit: m.dabei_seit,
        eingeladen_am: m.eingeladen_am,
        ohne_anteil: m.ohne_anteil === true
      })).sort((p, q) => (p.stand === q.stand ? 0 : p.stand === "dabei" ? -1 : 1) || p.name.localeCompare(q.name, "de")),
      abrechnungen: abr.map(a => {
        const f = fMap[a.id + "|" + a.fassung] || null;
        const u = untJe[a.id + "|" + a.fassung] || [];
        return Object.assign({
          id: a.id,
          monat: a.monat,
          titel: a.titel,
          status: a.status,
          fassung: a.fassung,
          geaendert_am: a.geaendert_am,
          abgeschlossen_am: a.abgeschlossen_am,
          einnahmen_cent: f ? Number(f.einnahmen_cent) : null,
          offen_cent: f ? Number(f.offen_cent) : null,
          unterschriften: u.length,
          ich_unterschrieben: u.indexOf(ich.id) >= 0
        }, stichtage[a.id] ? {
          stichtag: stichtage[a.id]
        } : {}, zeiten[a.id] ? {
          zeitraum_von: zeiten[a.id].von,
          zeitraum_bis: zeiten[a.id].bis
        } : {}, regelJe[a.id] ? {
          regel_monat: regelJe[a.id]
        } : {});
      }),
      verlauf: vl.map(v => ({
        id: v.id,
        abrechnung: v.abrechnung,
        art: v.art,
        am: v.am,
        details: v.details || null,
        von: v.von,
        von_name: v.von ? nameVon(nm, v.von) : "",
        ziel: v.ziel,
        ziel_name: v.ziel ? nameVon(nm, v.ziel) : ""
      })),
      auszahlungen: ausz.map(z => Object.assign({}, z, {
        je: z.je.map(j => ({
          person: j.person,
          name: nameVon(nm, j.person),
          cent: j.cent
        }))
      }))
    }, stand ? {
      raum_stand: stand
    } : {}, leitet ? {
      anfragen: anf.map(a => ({
        person: a.person,
        name: nameVon(nm, a.person),
        handle: (nm[a.person] || {
          handle: ""
        }).handle,
        am: a.eingeladen_am
      }))
    } : {}));
  }
  let mit052Stand = null;
  async function mit052() {
    if (mit052Stand && mit052Stand.bis > Date.now()) {
      return mit052Stand.ja;
    }
    const r = await db.from("commons_kassa_erhalten").select("person").limit(1);
    const ja = !r.error;
    if (!r.error || tabelleFehlt(r.error)) {
      mit052Stand = {
        ja: ja,
        bis: Date.now() + 3e5
      };
    }
    return ja;
  }
  async function abrechnungHolen(ich, b) {
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    const liste = sicher(await db.from("commons_kassa_fassungen").select("nr, pruefsumme, einnahmen_cent, offen_cent, von, grund, am").eq("abrechnung", a.id).order("nr", {
      ascending: false
    }).limit(200)) || [];
    const aktuell = a.fassung >= 1 ? await fassungLesen(a.id, a.fassung) : null;
    const wunsch = ganz(b.fassung, 1, 1e9);
    const ansicht = wunsch !== null && wunsch !== a.fassung ? await fassungLesen(a.id, wunsch) : null;
    const unt = await alleZu([ a.id ], g => db.from("commons_kassa_unterschriften").select("fassung, person, pruefsumme, erklaerung, am").in("abrechnung", g).order("fassung").order("am").order("person"));
    const inhalt = aktuell ? aktuell.inhalt : null;
    const unterzeichner = inhalt && Array.isArray(inhalt.unterzeichner) ? inhalt.unterzeichner : [];
    const dabei = await dabeiVon(k.id);
    const dabeiSet = new Set(dabei.map(m => m.person));
    const personen = [ a.erstellt_von ].concat(unterzeichner, unt.map(u => u.person), liste.map(f => f.von), dabei.map(m => m.person));
    for (const f of [ inhalt, ansicht ? ansicht.inhalt : null ]) {
      if (f && Array.isArray(f.posten)) {
        f.posten.forEach(p => personen.push(p.person));
      }
    }
    const nm = await namen(personen);
    const mitNamen = {};
    eindeutig(personen).forEach(p => {
      mitNamen[p] = nm[p] || {
        name: GELOESCHT,
        handle: ""
      };
    });
    const anzeige = f => {
      if (!f) {
        return null;
      }
      const auf = aufteilen({
        einnahmen_cent: Number(f.einnahmen_cent),
        modus: f.inhalt.modus,
        nullErlaubt: true,
        posten: (f.inhalt.posten || []).map(p => ({
          id: p.id,
          reihe: p.reihe,
          bp: p.bp,
          cent: p.cent,
          vorab: p.vorab
        }))
      });
      return {
        nr: f.nr,
        pruefsumme: f.pruefsumme,
        pruefnummer: pruefnummer(f.pruefsumme),
        inhalt: f.inhalt,
        einnahmen_cent: Number(f.einnahmen_cent),
        offen_cent: Number(f.offen_cent),
        von: f.von,
        grund: f.grund,
        am: f.am,
        anteile_bp: auf.ok ? auf.posten.map(p => p.bp) : null,
        offen_bp: auf.ok ? auf.offen_bp : null
      };
    };
    const ichUnter = unterzeichner.indexOf(ich.id) >= 0;
    const ichHat = unt.some(u => u.fassung === a.fassung && u.person === ich.id);
    const zweistufig = !!inhalt && inhalt.erklaerung === "v2";
    let erh = [];
    if (zweistufig && a.fassung >= 1) {
      const re = await db.from("commons_kassa_erhalten").select("person, cent, am").eq("abrechnung", a.id).eq("fassung", a.fassung).limit(200);
      if (!re.error && Array.isArray(re.data)) {
        erh = re.data;
      }
    }
    const ichPosten = inhalt && Array.isArray(inhalt.posten) ? inhalt.posten.find(p => p && p.art === "mitglied" && p.person === ich.id) : null;
    const ichErhalten = erh.some(e => e.person === ich.id);
    const raumDa = a.raum && typeof a.raum === "object" && !Array.isArray(a.raum) && istTag(a.stichtag);
    return ok({
      kassa: Object.assign({
        id: k.id,
        name: k.name,
        archiviert: !!k.archiviert_am
      }, istProgramm(k.programm) ? {
        programm: k.programm
      } : {}),
      abrechnung: Object.assign({
        id: a.id,
        monat: a.monat,
        titel: a.titel,
        status: a.status,
        fassung: a.fassung,
        erstellt_am: a.erstellt_am,
        geaendert_am: a.geaendert_am,
        abgeschlossen_am: a.abgeschlossen_am
      }, raumDa ? {
        stichtag: a.stichtag,
        raum: a.raum
      } : {}, istTag(a.zeitraum_von) && istTag(a.zeitraum_bis) ? {
        zeitraum_von: a.zeitraum_von,
        zeitraum_bis: a.zeitraum_bis
      } : {}, typeof a.regel_monat === "string" && MONAT.test(a.regel_monat) ? {
        regel_monat: a.regel_monat
      } : {}),
      rolle: x.rolle,
      darf_bearbeiten: darfBearbeiten(x.rolle) && !k.archiviert_am && (a.status === "entwurf" || a.status === "zur_unterschrift"),
      regel_vorlage: a.fassung < 1 && typeof a.regel_monat === "string" && istRegel(k.regel) ? regelVorlage(k.regel, dabei) : null,
      regel_schritte: a.fassung < 1 && typeof a.regel_monat === "string" && istRegel(k.regel) && k.regel.modus === "stufen" ? k.regel.schritte : null,
      aktuell: anzeige(aktuell),
      ansicht: anzeige(ansicht),
      fassungen: liste.map(f => ({
        nr: f.nr,
        pruefnummer: pruefnummer(f.pruefsumme),
        einnahmen_cent: Number(f.einnahmen_cent),
        offen_cent: Number(f.offen_cent),
        von: f.von,
        grund: f.grund,
        am: f.am
      })),
      unterschriften: unt.map(u => ({
        fassung: u.fassung,
        person: u.person,
        erklaerung: u.erklaerung,
        am: u.am,
        pruefnummer: pruefnummer(u.pruefsumme),
        gueltig: u.fassung === a.fassung
      })),
      unterzeichner: unterzeichner.map(p => ({
        person: p,
        dabei: dabeiSet.has(p),
        unterschrieben: unt.some(u => u.fassung === a.fassung && u.person === p)
      })),
      personen: mitNamen,
      ich: {
        unterzeichner: ichUnter,
        unterschrieben: ichHat,
        erklaerung: ichUnter ? erklaerungFuer(inhalt, ich.id) : null,
        erklaerung_text: ichUnter ? KASSA_ERKLAERUNG[erklaerungFuer(inhalt, ich.id)] : null,
        kann_unterschreiben: ichUnter && !ichHat && a.status === "zur_unterschrift" && !k.archiviert_am,
        erhalten: ichErhalten,
        kann_erhalten: zweistufig && !!ichPosten && !ichErhalten && a.status === "abgeschlossen" && dabeiSet.has(ich.id)
      },
      zweistufig: zweistufig,
      kann_schritte: await mit052(),
      erhalten: erh.map(e => ({
        person: e.person,
        cent: Number(e.cent),
        am: e.am
      }))
    });
  }
  async function kassaPlatzFrei(person) {
    const max = Number(abh.maxKassen) || 0;
    if (!max) {
      return true;
    }
    const m = sicher(await db.from("commons_kassa_mitglieder").select("kassa").eq("person", person).eq("stand", "dabei").limit(200)) || [];
    if (m.length < max) {
      return true;
    }
    const k = sicher(await db.from("commons_kassen").select("id, archiviert_am").in("id", m.map(x => x.kassa))) || [];
    return k.filter(x => !x.archiviert_am).length < max;
  }
  const KASSEN_VOLL = wer => nein(409, "Mehr als drei Kassen gehen nicht.", wer + " ist schon in drei Kassen.", "Zuerst eine Kasse archivieren oder aus ihr austreten.", "drei_kassen");
  async function kassaAnlegen(ich, b) {
    let programm = null;
    if (b.programm !== void 0 && b.programm !== null) {
      if (!istProgramm(b.programm)) {
        return PROGRAMM_UNBEKANNT();
      }
      programm = b.programm;
    }
    const ohneName = b.name === void 0 || b.name === null || typeof b.name === "string" && !b.name.trim();
    const name = programm && ohneName ? PROGRAMME[programm] : textEin(b.name, 80);
    if (!name) {
      return nein(400, "Bitte einen Namen für die Kassa.", "Der Name steht oben in der Kassa und in jeder Einladung; höchstens 80 Zeichen, ohne unsichtbare Zeichen.", "Einen kurzen Namen eintippen.", "text");
    }
    const beschreibung = textEin(b.beschreibung, 2e3, true);
    if (beschreibung === null) {
      return nein(400, "Die Beschreibung geht so nicht.", "Höchstens 2000 Zeichen, ohne unsichtbare Steuerzeichen.", "Kürzen und neu eintippen.", "text");
    }
    if (!await kassaPlatzFrei(ich.id)) {
      return KASSEN_VOLL("Dein Konto");
    }
    if (await gebremst("kassa-neu:" + ich.id, 10, 3600)) {
      return ZU_VIELE("neue Kassen");
    }
    if (programm) {
      const platz = await meinPlatz(ich.id, programm);
      if (platz) {
        return SCHON_PLATZ(programm, platz.stand);
      }
    }
    const {data: k, error: error} = await db.from("commons_kassen").insert(Object.assign({
      name: name,
      beschreibung: beschreibung,
      erstellt_von: ich.id
    }, programm ? {
      programm: programm
    } : {})).select("id, name, beschreibung").maybeSingle();
    if (error || !k) {
      return error ? sqlFehler(error) : STOERUNG();
    }
    const jetztS = jetztIso();
    const {error: e2} = await db.from("commons_kassa_mitglieder").insert({
      kassa: k.id,
      person: ich.id,
      rolle: "inhaber",
      stand: "dabei",
      eingeladen_von: ich.id,
      eingeladen_am: jetztS,
      antwort_am: jetztS
    });
    if (e2) {
      try {
        await db.from("commons_kassen").delete().eq("id", k.id);
      } catch (_e) {}
      if (programm && String(e2.code) === "23505") {
        return SCHON_PLATZ(programm, null);
      }
      return sqlFehler(e2);
    }
    await verlauf(k.id, null, "angelegt", ich.id, null, null, true);
    if (programm) {
      try {
        await db.from("commons_kn_programme").insert({
          kassa: k.id,
          programm: programm,
          ab: wienTag(jetzt())
        });
      } catch (_e) {}
    }
    return ok({
      kassa: Object.assign({
        id: k.id,
        name: k.name,
        beschreibung: k.beschreibung
      }, programm ? {
        programm: programm
      } : {}),
      rolle: "inhaber"
    });
  }
  async function kassaAendern(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("Die Kassa ändern");
    }
    if (x.k.archiviert_am) {
      return ARCHIVIERT();
    }
    const patch = {};
    if (b.name !== void 0) {
      const n = textEin(b.name, 80);
      if (!n) {
        return nein(400, "Der Name geht so nicht.", "Er darf nicht leer sein, höchstens 80 Zeichen, ohne unsichtbare Zeichen.", "Einen kurzen Namen eintippen.", "text");
      }
      patch.name = n;
    }
    if (b.beschreibung !== void 0) {
      const t = textEin(b.beschreibung, 2e3, true);
      if (t === null) {
        return nein(400, "Die Beschreibung geht so nicht.", "Höchstens 2000 Zeichen, ohne unsichtbare Steuerzeichen.", "Kürzen und neu eintippen.", "text");
      }
      patch.beschreibung = t;
    }
    if (b.vorlage !== void 0) {
      const modus = b.vorlage_modus === "betrag" ? "betrag" : "prozent";
      const dabei = new Set((await dabeiVon(x.k.id)).map(m => m.person));
      const v = postenLesen(b.vorlage, modus, dabei, true);
      if (!v.ok) {
        return v.a;
      }
      const vorlage = v.posten.map(p => ({
        art: p.art,
        person: p.person,
        bezeichnung: p.bezeichnung,
        vorab: p.vorab,
        bp: p.bp,
        cent: p.cent,
        modus: modus
      }));
      if (JSON.stringify(vorlage).length > 12e3) {
        return nein(400, "Die Vorlage ist zu groß.", "Eine Vorlage hat höchstens 50 kurze Posten.", "Posten zusammenfassen oder Bezeichnungen kürzen.", "zu_viele");
      }
      patch.vorlage = vorlage;
    }
    if (b.verlust_vortragen !== void 0 || b.zeitraum_ab !== void 0) {
      if (!istProgramm(x.k.programm)) {
        return sqlFehler({
          message: "commons_raum_kein_raum"
        });
      }
      if (typeof x.k.verlust_vortragen !== "boolean") {
        return NICHT_EINGERICHTET();
      }
      if (b.verlust_vortragen !== void 0) {
        if (typeof b.verlust_vortragen !== "boolean") {
          return FORM("Verlust vortragen ist weder ja noch nein.");
        }
        patch.verlust_vortragen = b.verlust_vortragen;
      }
      if (b.zeitraum_ab !== void 0) {
        const heute = wienTag(jetzt());
        if (b.zeitraum_ab !== null && (!istTag(b.zeitraum_ab) || b.zeitraum_ab > heute || b.zeitraum_ab < "2020-01-01")) {
          return nein(400, "Der Beginn passt nicht.", "Er liegt zwischen dem 01.01.2020 und heute.", "Einen anderen Tag wählen.", "raum_stichtag");
        }
        if (Object.keys(await raumStichtage(x.k.id)).length) {
          const lage = await raumLage(x.k);
          if (lage.basis || lage.offen) {
            return nein(409, "Der Beginn steht schon fest.", "Es gibt schon eine Abrechnung; der nächste Zeitraum beginnt am Tag nach ihrem Stichtag.", "Nichts zu tun. Der Beginn gilt nur für die erste Abrechnung.", "raum_beginn");
          }
        }
        patch.zeitraum_ab = b.zeitraum_ab;
      }
    }
    if (!Object.keys(patch).length) {
      return ok({
        ok: true
      });
    }
    patch.geaendert_am = jetztIso();
    const {error: error} = await db.from("commons_kassen").update(patch).eq("id", x.k.id);
    if (error) {
      return sqlFehler(error);
    }
    await verlauf(x.k.id, null, "geaendert", ich.id, null, {
      felder: Object.keys(patch).filter(f => f !== "geaendert_am")
    }, true);
    await stupsAlle((await dabeiVon(x.k.id)).map(m => m.person), ich.id);
    return ok({
      ok: true
    });
  }
  async function einladen(ich, b, zusatz) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("Einladen");
    }
    if (x.k.archiviert_am) {
      return ARCHIVIERT();
    }
    const rolle = b.rolle === "chef" ? "chef" : "mitarbeiter";
    let h = typeof b.adresse === "string" ? b.adresse.trim().toLowerCase().replace(/^@/, "") : "";
    if (h.length > 60) {
      h = "";
    }
    if (h.includes("@")) {
      const teile = h.split("@");
      if (teile.length !== 2 || teile[1] !== MAIL_DOMAIN) {
        return nein(400, "Bitte eine COMMONS-Adresse.", "Einladen geht nur an Konten in COMMONS, ihre Adresse endet auf @" + MAIL_DOMAIN + ".", "Nur den Namen eintippen, die Endung ergänzt COMMONS.", "adresse");
      }
      h = teile[0];
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(h) || h === "commons") {
      return nein(400, "Diese Adresse gibt es so nicht.", "Eine COMMONS-Adresse hat 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich.", "Die Adresse prüfen.", "adresse");
    }
    if (await gebremst("kassa-einl:" + ich.id, 40, 3600)) {
      return ZU_VIELE("Einladungen");
    }
    const wer = sicher(await db.from("commons_profiles").select("id, name, handle, verified, is_admin").eq("handle", h).maybeSingle());
    if (!wer) {
      return nein(404, "Kein COMMONS-Konto mit der Adresse " + h + "@" + MAIL_DOMAIN + ".", "Einladen geht nur an bestehende Konten.", "Die Adresse prüfen oder die Person bitten, sich zuerst bei COMMONS anzumelden.", "adresse");
    }
    if (wer.id === ich.id) {
      return nein(400, "Du bist schon in der Kassa.", "Man lädt sich nicht selbst ein.", "Eine andere Adresse eintippen.", "selbst");
    }
    if (wer.verified !== true && wer.is_admin !== true) {
      return nein(409, "Diese Adresse lässt sich gerade nicht in eine Kassa einladen.", "In eine Kassa kommen nur Konten, die schon ganz eingerichtet sind; es geht um echtes Geld.", "Die Person fragen, ob ihr COMMONS-Konto fertig eingerichtet ist, und später noch einmal einladen.", "nicht_frei");
    }
    const alt = await mitgliedschaft(x.k.id, wer.id);
    if (alt && alt.stand === "dabei") {
      return nein(409, wer.name + " ist schon dabei.", "Jede Person ist einmal Mitglied.", "Nichts weiter zu tun.", "schon_dabei");
    }
    const raum = istProgramm(x.k.programm) ? x.k.programm : null;
    if (raum && alt && alt.stand === "angefragt") {
      return nein(409, wer.name + " hat schon angefragt.", "Eine Anfrage nimmst du an, statt einzuladen; dann ist die Person gleich dabei.", "Oben im Raum bei den Anfragen auf „Annehmen“ tippen.", "angefragt");
    }
    if (raum) {
      const platz = await meinPlatz(wer.id, raum);
      if (platz && platz.kassa !== x.k.id) {
        return nein(409, "Diese Adresse lässt sich nicht in diesen Raum einladen.", "Je Programm ist jede Person in genau einem Raum, und diese Person hat für " + PROGRAMME[raum] + " schon einen Raum, eine Einladung oder eine Anfrage.", "Die Person fragen; sie kann dort austreten oder ablehnen, dann geht es.", "anderer_raum");
      }
    }
    if (!alt || alt.stand !== "eingeladen") {
      const zahl = (sicher(await db.from("commons_kassa_mitglieder").select("person").eq("kassa", x.k.id).in("stand", [ "eingeladen", "dabei" ])) || []).length;
      if (zahl >= KASSA_MAX_LEUTE) {
        return nein(409, "Die Kassa ist voll.", "Eine Kassa hat höchstens " + KASSA_MAX_LEUTE + " Mitglieder und offene Einladungen zusammen.", "Offene Einladungen zurückziehen oder eine zweite Kassa anlegen.", "voll");
      }
    }
    if (rolle === "chef" || alt && alt.stand === "eingeladen" && alt.rolle === "chef") {
      const sperre = schrittHochJetzt(zusatz, WARUM_CHEF);
      if (sperre) {
        return sperre;
      }
    }
    const zeile = {
      rolle: rolle,
      stand: "eingeladen",
      eingeladen_von: ich.id,
      eingeladen_am: jetztIso(),
      antwort_am: null
    };
    const {error: error} = alt ? await db.from("commons_kassa_mitglieder").update(zeile).eq("kassa", x.k.id).eq("person", wer.id).neq("stand", "dabei") : await db.from("commons_kassa_mitglieder").insert(Object.assign({
      kassa: x.k.id,
      person: wer.id
    }, zeile));
    if (error) {
      if (String(error.code) === "23505" && raum && /commons_programm_einmal/.test(String(error.message || ""))) {
        return nein(409, "Diese Adresse lässt sich nicht in diesen Raum einladen.", "Eben hat diese Person für " + PROGRAMME[raum] + " einen anderen Raum, eine Einladung oder eine Anfrage bekommen.", "Die Person fragen.", "anderer_raum");
      }
      if (String(error.code) === "23505") {
        return nein(409, wer.name + " ist inzwischen schon eingeladen.", "Zwei Einladungen kamen gleichzeitig.", "Neu laden.", "schon_dabei");
      }
      return sqlFehler(error);
    }
    await verlauf(x.k.id, null, "eingeladen", ich.id, wer.id, {
      rolle: rolle
    }, true);
    await post({
      id: wer.id,
      handle: wer.handle
    }, "Einladung in die Kassa „" + einzeilig(x.k.name) + "“", einzeilig(ich.name) + " lädt dich in die Kassa „" + einzeilig(x.k.name) + "“ ein, als " + ROLLEN_TEXT[rolle] + ".\n\nIn einer Kassa hält eine Gruppe fest, wie Einnahmen aufgeteilt werden, und jede Person bestätigt ihren Anteil mit Unterschrift. Alle in der Kassa sehen alle Beträge. COMMONS bewegt dabei kein Geld.\n\nÖffne in COMMONS oben „Kassa“ und tippe dort auf „Annehmen“ oder „Ablehnen“. Erst wenn du annimmst, bist du dabei.\n\nDein COMMONS");
    await melden(wer.id, x.k.id, "Einladung: " + x.k.name, ich.name + " lädt dich in eine Kassa ein.");
    return ok({
      ok: true,
      name: wer.name
    });
  }
  async function einladungAntworten(ich, b) {
    const k = await kassaLesen(b.kassa);
    const m = k ? await mitgliedschaft(k.id, ich.id) : null;
    if (!k || !m || m.stand !== "eingeladen") {
      return nein(404, "Diese Einladung gibt es nicht mehr.", "Sie wurde zurückgezogen, schon beantwortet, oder die Kassa gibt es so nicht.", "Die Übersicht neu laden.", "nicht_da");
    }
    if (typeof b.annehmen !== "boolean") {
      return FORM("Annehmen ist weder ja noch nein.");
    }
    const ja = b.annehmen;
    if (ja && k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (ja && !await kassaPlatzFrei(ich.id)) {
      return KASSEN_VOLL("Dein Konto");
    }
    const {data: geaendert, error: error} = await db.from("commons_kassa_mitglieder").update({
      stand: ja ? "dabei" : "abgelehnt",
      antwort_am: jetztIso()
    }).eq("kassa", k.id).eq("person", ich.id).eq("stand", "eingeladen").select("person");
    if (error) {
      return sqlFehler(error);
    }
    if (!geaendert || !geaendert.length) {
      return nein(404, "Diese Einladung gibt es nicht mehr.", "Sie wurde eben zurückgezogen oder schon beantwortet.", "Die Übersicht neu laden.", "nicht_da");
    }
    await verlauf(k.id, null, ja ? "beigetreten" : "abgelehnt", ich.id, null, null, true);
    if (typeof m.eingeladen_von === "string" && m.eingeladen_von !== ich.id && await rolleInKassa(k.id, m.eingeladen_von)) {
      await melden(m.eingeladen_von, k.id, k.name, ich.name + (ja ? " ist jetzt in der Kassa dabei." : " hat die Einladung abgelehnt."));
    }
    if (ja) {
      await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ich.id);
    }
    return ok({
      ok: true,
      dabei: ja
    });
  }
  async function rolleSetzen(ich, b, zusatz) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("Rollen vergeben");
    }
    if (x.k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (typeof b.person !== "string" || !UUID.test(b.person) || b.person.toLowerCase() === ich.id) {
      return nein(400, "Diese Person geht hier nicht.", "Deine eigene Rolle gibst du nur mit einer Übergabe ab.", "Eine andere Person auswählen.", "form");
    }
    const person = b.person.toLowerCase();
    const rolle = b.rolle === "chef" ? "chef" : b.rolle === "mitarbeiter" ? "mitarbeiter" : "";
    if (!rolle) {
      return nein(400, "Unbekannte Rolle.", "Vergeben lassen sich Chef und Mitarbeiter; Inhaber nur durch Übergabe.", "Chef oder Mitarbeiter wählen.", "form");
    }
    const m = await mitgliedschaft(x.k.id, person);
    if (!m || m.stand !== "dabei" && m.stand !== "eingeladen" || m.rolle === "inhaber") {
      return nein(404, "Diese Person ist nicht in der Kassa.", "Rollen gibt es nur für Mitglieder und offene Einladungen.", "Neu laden.", "nicht_da");
    }
    if (m.rolle === rolle) {
      return ok({
        ok: true
      });
    }
    const sperre = schrittHochJetzt(zusatz, WARUM_CHEF);
    if (sperre) {
      return sperre;
    }
    const {data: geaendert, error: error} = await db.from("commons_kassa_mitglieder").update({
      rolle: rolle
    }).eq("kassa", x.k.id).eq("person", person).neq("rolle", "inhaber").in("stand", [ "dabei", "eingeladen" ]).select("person");
    if (error) {
      return sqlFehler(error);
    }
    if (!geaendert || !geaendert.length) {
      return nein(409, "Inzwischen hat sich in der Kassa etwas geändert.", "Die Person ist nicht mehr da oder hat eine andere Rolle.", "Neu laden.", "veraltet");
    }
    await verlauf(x.k.id, null, "rolle", ich.id, person, {
      rolle: rolle
    }, true);
    if (m.stand === "dabei" && !await gebremst("kassa-rolle-push:" + x.k.id + ":" + person, 3, 3600)) {
      await melden(person, x.k.id, x.k.name, "Du bist jetzt " + ROLLEN_TEXT[rolle] + " in der Kassa.");
    }
    await stupsAlle((await dabeiVon(x.k.id)).map(d => d.person), ich.id);
    return ok({
      ok: true
    });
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
    if (await gebremst("kassa-anfr:" + ich.id, 20, 3600)) {
      return ZU_VIELE("Anfragen");
    }
    const platz = await meinPlatz(ich.id, programm);
    if (platz) {
      return SCHON_PLATZ(programm, platz.stand);
    }
    const wer = sicher(await db.from("commons_profiles").select("id").eq("handle", h).maybeSingle());
    const ziel = wer && wer.id !== ich.id ? (sicher(await db.from("commons_kassa_mitglieder").select("kassa, rolle").eq("person", wer.id).eq("programm", programm).eq("stand", "dabei").limit(1)) || [])[0] : null;
    const k = ziel && darfBearbeiten(ziel.rolle) ? await kassaLesen(ziel.kassa) : null;
    if (!k || k.archiviert_am || k.programm !== programm) {
      return KEIN_RAUM(programm);
    }
    if (await gebremst("kassa-anfr-an:" + k.id, 30, 86400)) {
      return ZU_VIELE("Anfragen an diesen Raum");
    }
    const alt = await mitgliedschaft(k.id, ich.id);
    if (alt && alt.stand === "abgelehnt" && alt.eingeladen_von === ich.id && Date.parse(String(alt.antwort_am || "")) > jetzt() - ANFRAGE_PAUSE_MS) {
      return nein(409, "Deine letzte Anfrage an diesen Raum wurde eben abgelehnt.", "Damit niemand mit Anfragen überhäuft wird, geht eine neue an denselben Raum erst einen Tag später.", "Mit dem Inhaber sprechen oder morgen noch einmal anfragen.", "pause");
    }
    const zahl = (sicher(await db.from("commons_kassa_mitglieder").select("person").eq("kassa", k.id).in("stand", PLATZ_STAENDE)) || []).length;
    if (zahl >= KASSA_MAX_LEUTE) {
      return nein(409, "Dieser Raum ist voll.", "Ein Raum hat höchstens " + KASSA_MAX_LEUTE + " Mitglieder, Einladungen und Anfragen zusammen.", "Den Inhaber fragen, ob er Platz macht.", "voll");
    }
    const zeile = {
      rolle: "mitarbeiter",
      stand: "angefragt",
      eingeladen_von: ich.id,
      eingeladen_am: jetztIso(),
      antwort_am: null
    };
    const r = alt ? await db.from("commons_kassa_mitglieder").update(zeile).eq("kassa", k.id).eq("person", ich.id).in("stand", [ "abgelehnt", "ausgetreten", "entfernt" ]).select("person") : await db.from("commons_kassa_mitglieder").insert(Object.assign({
      kassa: k.id,
      person: ich.id
    }, zeile)).select("person");
    if (r.error) {
      if (String(r.error.code) === "23505") {
        return SCHON_PLATZ(programm, null);
      }
      return sqlFehler(r.error);
    }
    if (!r.data || !r.data.length) {
      return nein(409, "Inzwischen hat sich etwas geändert.", "Du bist in diesem Raum schon eingeladen oder dabei.", "Neu laden.", "veraltet");
    }
    const leiter = (await dabeiVon(k.id)).filter(d => darfBearbeiten(d.rolle));
    if (!await gebremst("kassa-anfr-push:" + k.id, 10, 3600)) {
      for (const l of leiter) {
        await melden(l.person, k.id, "Anfrage: " + k.name, einzeilig(ich.name) + " möchte in deinen Raum für " + PROGRAMME[programm] + ".");
      }
      const inh = leiter.filter(l => l.rolle === "inhaber")[0];
      const nm = inh ? await namen([ inh.person ]) : {};
      if (inh && nm[inh.person]) {
        await post({
          id: inh.person,
          handle: nm[inh.person].handle
        }, "Anfrage für den Raum „" + einzeilig(k.name) + "“", einzeilig(ich.name) + " (" + einzeilig(ich.handle, 20) + "@" + MAIL_DOMAIN + ") fragt, ob er in deinen Raum „" + einzeilig(k.name) + "“ für " + PROGRAMME[programm] + " darf, als Mitarbeiter.\n\nÖffne in COMMONS oben „Kassa“ und tippe im Raum bei den Anfragen auf „Annehmen“ oder „Ablehnen“. Erst wenn du oder ein Chef annimmt, ist die Person dabei und sieht alle Beträge.\n\nDein COMMONS");
      }
    } else {
      await stupsAlle(leiter.map(l => l.person), null);
    }
    return ok({
      ok: true,
      anfrage: {
        kassa: k.id,
        name: k.name,
        programm: programm
      }
    });
  }
  async function anfrageZurueckziehen(ich, b) {
    if (typeof b.kassa !== "string" || !UUID.test(b.kassa)) {
      return FORM("Es fehlt, welche Anfrage.");
    }
    const kassa = b.kassa.toLowerCase();
    const {data: geaendert, error: error} = await db.from("commons_kassa_mitglieder").update({
      stand: "ausgetreten",
      antwort_am: jetztIso()
    }).eq("kassa", kassa).eq("person", ich.id).eq("stand", "angefragt").select("person");
    if (error) {
      return sqlFehler(error);
    }
    if (!geaendert || !geaendert.length) {
      return nein(404, "Diese Anfrage gibt es nicht mehr.", "Sie wurde schon beantwortet oder zurückgezogen.", "Die Kassa neu laden.", "nicht_da");
    }
    await stupsAlle((await dabeiVon(kassa)).filter(d => darfBearbeiten(d.rolle)).map(d => d.person), ich.id);
    return ok({
      ok: true
    });
  }
  async function anfrageAntworten(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x || !darfBearbeiten(x.rolle)) {
      return ANFRAGE_WEG();
    }
    if (typeof b.person !== "string" || !UUID.test(b.person)) {
      return FORM("Es fehlt, wessen Anfrage.");
    }
    if (typeof b.annehmen !== "boolean") {
      return FORM("Annehmen ist weder ja noch nein.");
    }
    const person = b.person.toLowerCase();
    const ja = b.annehmen;
    const m = await mitgliedschaft(x.k.id, person);
    if (!m || m.stand !== "angefragt") {
      return ANFRAGE_WEG();
    }
    if (ja && x.k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (await gebremst("kassa-anfr-antw:" + ich.id, 60, 3600)) {
      return ZU_VIELE("Antworten");
    }
    const wer = sicher(await db.from("commons_profiles").select("id, name, handle, verified, is_admin").eq("id", person).maybeSingle());
    if (!wer) {
      return ANFRAGE_WEG();
    }
    if (ja && wer.verified !== true && wer.is_admin !== true) {
      return nein(409, "Diese Anfrage lässt sich gerade nicht annehmen.", "In eine Kassa kommen nur Konten, die schon ganz eingerichtet sind; es geht um echtes Geld.", "Die Person fragen, ob ihr COMMONS-Konto fertig eingerichtet ist, oder die Anfrage ablehnen.", "nicht_frei");
    }
    if (ja && !await kassaPlatzFrei(person)) {
      return KASSEN_VOLL("Diese Person");
    }
    const {data: geaendert, error: error} = await db.from("commons_kassa_mitglieder").update({
      stand: ja ? "dabei" : "abgelehnt",
      antwort_am: jetztIso()
    }).eq("kassa", x.k.id).eq("person", person).eq("stand", "angefragt").select("person");
    if (error) {
      return sqlFehler(error);
    }
    if (!geaendert || !geaendert.length) {
      return ANFRAGE_WEG();
    }
    if (ja) {
      await verlauf(x.k.id, null, "beigetreten", person, ich.id, {
        weg: "anfrage"
      }, true);
    }
    await melden(person, x.k.id, x.k.name, ja ? "Deine Anfrage ist angenommen. Du bist jetzt dabei." : "Deine Anfrage wurde abgelehnt.");
    await post({
      id: wer.id,
      handle: wer.handle
    }, (ja ? "Angenommen: Raum „" : "Abgelehnt: Raum „") + einzeilig(x.k.name) + "“", ja ? "Deine Anfrage für den Raum „" + einzeilig(x.k.name) + "“ ist angenommen. Du bist jetzt als Mitarbeiter dabei.\n\nIn einer Kassa hält eine Gruppe fest, wie Einnahmen aufgeteilt werden, und jede Person bestätigt ihren Anteil mit Unterschrift. COMMONS bewegt dabei kein Geld.\n\nÖffne in COMMONS oben „Kassa“.\n\nDein COMMONS" : "Deine Anfrage für den Raum „" + einzeilig(x.k.name) + "“ wurde abgelehnt. Du kannst einen eigenen Raum anlegen oder ab morgen noch einmal anfragen.\n\nDein COMMONS");
    await stupsAlle((await dabeiVon(x.k.id)).map(d => d.person), ich.id);
    return ok({
      ok: true,
      dabei: ja
    });
  }
  async function nachfolgeMelden(zeilen, ausser) {
    let neu = null;
    let n = 0;
    for (const z of zeilen) {
      if (z.art !== "nachfolge" || typeof z.ziel !== "string") {
        continue;
      }
      neu = z.ziel;
      if (Date.parse(String(z.am)) < jetzt() - 2 * 864e5) {
        continue;
      }
      const k = await kassaLesen(z.kassa);
      if (!k) {
        continue;
      }
      await melden(z.ziel, k.id, "Du bist jetzt Inhaber: " + k.name, "Der bisherige Inhaber ist nicht mehr dabei. Nach der Regel der Kassa übernimmst du.");
      await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ausser);
      n++;
    }
    return {
      neu: neu,
      gemeldet: n
    };
  }
  async function nachfolgeBeanspruchen(kassa) {
    let q = db.from("commons_kassa_verlauf").select("id, kassa, art, von, ziel, am").in("art", [ "nachfolge", "archiviert" ]).is("gemeldet_am", null);
    if (kassa) {
      q = q.eq("kassa", kassa);
    }
    const roh = sicher(await q.order("am").limit(200)) || [];
    if (!roh.length) {
      return [];
    }
    const {data: meins, error: error} = await db.from("commons_kassa_verlauf").update({
      gemeldet_am: jetztIso()
    }).in("id", roh.map(r => r.id)).is("gemeldet_am", null).select("id");
    if (error) {
      throw new LeseFehler(error);
    }
    const set = new Set((meins || []).map(r => r.id));
    return roh.filter(r => set.has(r.id));
  }
  async function entfernen(ich, b, zusatz) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    const k = x.k;
    if (typeof b.person !== "string" || !UUID.test(b.person)) {
      return FORM("Es fehlt, wer gehen soll.");
    }
    const person = b.person.toLowerCase();
    const selbst = person === ich.id;
    const m = selbst ? {
      rolle: x.rolle,
      stand: "dabei"
    } : await mitgliedschaft(k.id, person);
    if (!m || m.stand !== "dabei" && m.stand !== "eingeladen") {
      return nein(404, "Diese Person ist nicht in der Kassa.", "Sie ist schon gegangen oder war nie dabei.", "Neu laden.", "nicht_da");
    }
    if (!selbst) {
      const darf = darfBearbeiten(x.rolle) && m.rolle !== "inhaber";
      if (!darf) {
        return nein(403, "Das darfst du in dieser Kassa nicht.", "Der Inhaber entfernt Chefs und Mitarbeiter, ein Chef nur Mitarbeiter.", "Den Inhaber darum bitten.", "keine_rechte");
      }
      if (k.archiviert_am) {
        return ARCHIVIERT();
      }
    } else if (b.trotzdem !== true) {
      const offen = await offenFuer(ich.id, {
        [k.id]: k
      });
      if (offen.length) {
        return {
          status: 409,
          daten: {
            error: "Deine Unterschrift fehlt noch bei " + offen.length + (offen.length === 1 ? " Abrechnung." : " Abrechnungen.") + " Erst unterschreiben oder bewusst trotzdem austreten.",
            warum: "Ohne deine Unterschrift kann die Abrechnung nicht abgeschlossen werden; ein Chef müsste sie neu speichern, und alle unterschreiben noch einmal.",
            tun: "Erst unterschreiben, oder „Trotzdem austreten“ wählen.",
            code: "unterschrift_offen",
            offen: offen.length,
            bestaetigen: "trotzdem"
          }
        };
      }
    }
    if (m.rolle === "inhaber" || !selbst && m.rolle === "chef") {
      const sperre = schrittHochJetzt(zusatz, m.rolle === "inhaber" ? WARUM_AUSTRITT : WARUM_CHEF);
      if (sperre) {
        return sperre;
      }
    }
    const {data: geaendert, error: error} = await db.from("commons_kassa_mitglieder").update({
      stand: selbst ? "ausgetreten" : "entfernt",
      antwort_am: jetztIso()
    }).eq("kassa", k.id).eq("person", person).eq("stand", m.stand).eq("rolle", m.rolle).select("person");
    if (error) {
      return sqlFehler(error);
    }
    if (!geaendert || !geaendert.length) {
      return nein(409, "Inzwischen hat sich in der Kassa etwas geändert.", "Die Person ist schon gegangen oder hat eine andere Rolle.", "Neu laden.", "veraltet");
    }
    await verlauf(k.id, null, selbst ? "ausgetreten" : "entfernt", ich.id, selbst ? null : person, null, true);
    let neuerInhaber = null;
    let archiviert = false;
    if (m.rolle === "inhaber") {
      try {
        const zeilen = await nachfolgeBeanspruchen(k.id);
        neuerInhaber = (await nachfolgeMelden(zeilen, ich.id)).neu;
        archiviert = zeilen.some(z => z.art === "archiviert");
      } catch (_e) {}
    }
    await abh.stups(person, {
      t: "kassa"
    });
    await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ich.id);
    const nm = neuerInhaber ? await namen([ neuerInhaber ]) : {};
    return ok(Object.assign({
      ok: true
    }, neuerInhaber ? {
      neuer_inhaber: {
        person: neuerInhaber,
        name: nameVon(nm, neuerInhaber)
      }
    } : {}, archiviert ? {
      archiviert: true
    } : {}));
  }
  async function inhaberUebergeben(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    if (x.rolle !== "inhaber") {
      return NUR_INHABER("Übergeben");
    }
    if (x.k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (typeof b.person !== "string" || !UUID.test(b.person)) {
      return FORM("Es fehlt, an wen übergeben wird.");
    }
    const an = b.person.toLowerCase();
    if (await gebremst("kassa-uebergabe:" + ich.id, 10, 3600)) {
      return ZU_VIELE("Übergaben");
    }
    const {error: error} = await db.rpc("commons_inhaber_uebergeben", {
      p_art: "kassa",
      p_id: x.k.id,
      p_von: ich.id,
      p_an: an
    });
    if (error) {
      return sqlFehler(error);
    }
    await melden(an, x.k.id, "Du bist jetzt Inhaber: " + x.k.name, ich.name + " hat dir die Kassa übergeben.");
    await stupsAlle((await dabeiVon(x.k.id)).map(d => d.person), ich.id);
    return ok({
      ok: true
    });
  }
  async function archivieren(ich, b, an) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS(an ? "Archivieren" : "Wiederherstellen");
    }
    if (!!x.k.archiviert_am === an) {
      return ok({
        ok: true,
        archiviert: an
      });
    }
    const jetztS = jetztIso();
    let q = db.from("commons_kassen").update({
      archiviert_am: an ? jetztS : null,
      geaendert_am: jetztS
    }).eq("id", x.k.id);
    if (an) {
      q = q.is("archiviert_am", null);
    }
    const {data: geaendert, error: error} = await q.select("id");
    if (error) {
      return sqlFehler(error);
    }
    if (!geaendert || !geaendert.length) {
      return nein(409, "Inzwischen hat sich in der Kassa etwas geändert.", "Jemand war schneller.", "Neu laden.", "veraltet");
    }
    await verlauf(x.k.id, null, an ? "archiviert" : "wiederhergestellt", ich.id, null, null, true);
    await stupsAlle((await dabeiVon(x.k.id)).map(d => d.person), ich.id);
    return ok({
      ok: true,
      archiviert: an
    });
  }
  async function abrechnungAnlegen(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("Abrechnungen anlegen");
    }
    if (x.k.archiviert_am) {
      return ARCHIVIERT();
    }
    let zr = null;
    if (b.von !== void 0 || b.bis !== void 0) {
      const z = zeitraumFrei(b.von, b.bis, wienTag(jetzt()));
      if (typeof z === "string") {
        return nein(400, "Der Zeitraum passt nicht.", z, "Den Zeitraum neu wählen.", "zeitraum");
      }
      zr = z;
    }
    const monat = zr ? zr.bis.slice(0, 7) : typeof b.monat === "string" ? b.monat.trim() : "";
    if (!MONAT.test(monat)) {
      return nein(400, "Bitte einen Monat wählen.", "Eine Abrechnung gehört zu einem Monat, zum Beispiel Oktober 2026.", "Den Monat auswählen.", "form");
    }
    const titelEin = textEin(b.titel, 80);
    if (titelEin === null) {
      return nein(400, "Der Titel geht so nicht.", "Höchstens 80 Zeichen, ohne unsichtbare Zeichen.", "Kürzen und neu eintippen.", "text");
    }
    const titel = titelEin || (zr ? zeitraumText(zr.von, zr.bis) : "");
    if (await gebremst("kassa-abr:" + ich.id, 60, 3600)) {
      return ZU_VIELE("neue Abrechnungen");
    }
    const {data: a, error: error} = await db.from("commons_kassa_abrechnungen").insert(Object.assign({
      kassa: x.k.id,
      monat: monat,
      titel: titel,
      erstellt_von: ich.id
    }, zr ? {
      zeitraum_von: zr.von,
      zeitraum_bis: zr.bis
    } : {})).select(zr ? "id, monat, titel, status, fassung, zeitraum_von, zeitraum_bis" : "id, monat, titel, status, fassung").maybeSingle();
    if (error) {
      if (zr && tabelleFehlt(error)) {
        return NICHT_EINGERICHTET();
      }
      if (String(error.code) === "23505") {
        return nein(409, "Für " + monatText(monat, titel) + " gibt es schon eine Abrechnung.", "Je Monat gibt es eine Abrechnung, damit niemand zweimal für dasselbe unterschreibt.", "Die vorhandene öffnen, oder einen Titel vergeben, zum Beispiel „zweite Hälfte“.", "doppelt");
      }
      return sqlFehler(error);
    }
    if (!a) {
      return STOERUNG();
    }
    await verlauf(x.k.id, a.id, "abrechnung", ich.id, null, {
      monat: monat
    }, true);
    const leute = (await dabeiVon(x.k.id)).map(d => d.person);
    await stupsAlle(leute, ich.id);
    const dabei = new Set(leute);
    const vorlage = (Array.isArray(x.k.vorlage) ? x.k.vorlage : []).filter(p => p && (p.art !== "mitglied" || dabei.has(p.person)));
    return ok({
      abrechnung: a,
      vorlage: vorlage
    });
  }
  async function nachSpeichernMelden(ich, k, a, vorher, r) {
    const f = await fassungLesen(a.id, r.nr);
    const unter = f && f.inhalt && Array.isArray(f.inhalt.unterzeichner) ? f.inhalt.unterzeichner : [];
    const wann = monatText(a.monat, a.titel);
    if (r.status === "abgeschlossen") {
      await abschlussMelden(k, a.id);
      return;
    }
    const freigegeben = r.status === "zur_unterschrift" && vorher.status !== "zur_unterschrift";
    if (freigegeben) {
      if (!await gebremst("kassa-frei:" + a.id, 2, PUSH_PAUSE_S)) {
        for (const p of unter) {
          if (p !== ich.id) {
            await melden(p, k.id, "Bitte unterschreiben: " + k.name, "Die Abrechnung " + wann + " wartet auf deine Unterschrift.");
          }
        }
        try {
          const leute = await alleZu(eindeutig(unter.filter(p => p !== ich.id)), g => db.from("commons_profiles").select("id, handle").in("id", g).order("id"));
          for (const p of leute) {
            const eigene = f && Array.isArray(f.inhalt.posten) ? f.inhalt.posten.find(x => x && x.art === "mitglied" && x.person === p.id) : null;
            await post({
              id: p.id,
              handle: p.handle
            }, "Bitte unterschreiben: " + einzeilig(wann, 120) + ", Kassa „" + einzeilig(k.name) + "“", "Die Abrechnung " + einzeilig(wann, 120) + " der Kassa „" + einzeilig(k.name) + "“ wartet auf deine Unterschrift.\n\nZu verteilen: " + euro(Number(f ? f.einnahmen_cent : 0)) + "\n" + (eigene ? "Dein Anteil: " + euro(Number(eigene.cent)) + "\n" : "Du hast in dieser Abrechnung keinen eigenen Anteil.\n") + (f && f.inhalt.rechenweg ? "Wie die Beträge entstanden sind, steht in der Kassa unter „Rechenweg“.\n" : "") + "\nÖffne die Kassa, prüfe die Aufteilung und unterschreibe, wenn sie für dich passt.\n\nDein COMMONS");
          }
        } catch (_e) {}
      }
    } else if (r.neu && (vorher.unterschrieben.length || r.status === "zur_unterschrift")) {
      if (!await gebremst("kassa-aend:" + a.id, 1, PUSH_PAUSE_S)) {
        const an = r.status === "zur_unterschrift" ? unter : vorher.unterschrieben;
        for (const p of Array.from(new Set(an))) {
          if (p === ich.id) {
            continue;
          }
          const hatte = vorher.unterschrieben.indexOf(p) >= 0;
          await melden(p, k.id, "Geändert: " + k.name, "Die Abrechnung " + wann + " wurde geändert." + (hatte ? " Deine Unterschrift gilt nicht mehr" + (r.status === "zur_unterschrift" ? "; bitte neu unterschreiben." : ".") : " Sie wartet auf deine Unterschrift."));
        }
      }
    }
    await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ich.id);
  }
  async function abrechnungSpeichern(ich, b) {
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("Aufteilungen bearbeiten");
    }
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (a.status === "abgeschlossen" || a.status === "verworfen") {
      return sqlFehler({
        message: "commons_kassa_nicht_offen"
      });
    }
    const erwartet = ganz(b.fassung, 0, 1e9);
    if (erwartet === null) {
      return FORM("Es fehlt, welche Fassung du bearbeitet hast.");
    }
    if (erwartet !== a.fassung) {
      return sqlFehler({
        message: "commons_kassa_veraltet"
      });
    }
    if (b.freigeben !== void 0 && b.freigeben !== null && typeof b.freigeben !== "boolean") {
      return FORM("Freigeben ist weder ja noch nein.");
    }
    const grund = textEin(b.grund, 300, true);
    if (grund === null) {
      return nein(400, "Der Grund geht so nicht.", "Höchstens 300 Zeichen, ohne unsichtbare Steuerzeichen.", "Kürzen und neu eintippen.", "text");
    }
    const raumEin = a.raum && typeof a.raum === "object" && Number.isSafeInteger(a.raum.einnahmen) ? Number(a.raum.einnahmen) : null;
    const einnahmen = ganz(b.einnahmen, raumEin !== null ? 0 : 1, KASSA_MAX_CENT);
    if (einnahmen === null) {
      return nein(400, "Die Einnahme ist ungültig.", "Die Einnahme ist ein ganzer Betrag in Cent zwischen 0,01 EUR und 100.000.000,00 EUR, ohne Komma und nicht negativ.", "Die Einnahme neu eintippen.", "betrag");
    }
    if (raumEin !== null && einnahmen !== raumEin) {
      return sqlFehler({
        message: "commons_raum_einnahme"
      });
    }
    const dabei = await dabeiVon(k.id);
    let rechenweg = null;
    let roh = b.posten;
    let modus = b.modus === "prozent" ? "prozent" : b.modus === "betrag" ? "betrag" : "";
    if (b.schritte !== void 0 && b.schritte !== null) {
      const mitAnteil = new Set(dabei.filter(d => !d.ohne_anteil).map(d => d.person));
      const sz = schritteZuPosten({
        einnahmen: einnahmen,
        schritte: b.schritte,
        personen: mitAnteil
      });
      if (!sz.ok) {
        return nein(400, sz.fehler, "Der Rechenweg geht so nicht auf. Gespeichert wurde nichts.", sz.code === "person" ? "Prüfen, ob alle Empfänger noch in der Kassa sind und einen Anteil haben." : "Den markierten Schritt prüfen.", "schritte");
      }
      modus = "betrag";
      rechenweg = sz.rechenweg;
      roh = sz.posten.map(p => ({
        art: p.art,
        person: p.person,
        bezeichnung: p.bezeichnung,
        notiz: "",
        cent: p.cent
      }));
    }
    if (!modus) {
      return FORM("Der Modus ist weder Prozent noch Betrag.");
    }
    const gelesen = postenLesen(roh, modus, new Set(dabei.map(d => d.person)), false);
    if (!gelesen.ok) {
      return gelesen.a;
    }
    const posten = gelesen.posten;
    const ohne = new Set(dabei.filter(d => d.ohne_anteil).map(d => d.person));
    if (posten.some(p => p.art === "mitglied" && ohne.has(p.person))) {
      return sqlFehler({
        message: "commons_kassa_ohne_anteil"
      });
    }
    const auf = aufteilen({
      einnahmen_cent: einnahmen,
      modus: modus,
      nullErlaubt: raumEin !== null,
      posten: posten.map((p, i) => ({
        id: p.id,
        reihe: i,
        bp: p.bp,
        cent: p.cent,
        vorab: p.vorab
      }))
    });
    if (!auf.ok) {
      return nein(400, auf.fehler, auf.warum, auf.tun, auf.code);
    }
    const inhalt = {
      einnahmen: einnahmen,
      modus: modus,
      offen: auf.offen_cent,
      posten: posten.map((p, i) => ({
        id: p.id,
        reihe: i,
        art: p.art,
        person: p.person,
        bezeichnung: p.bezeichnung,
        notiz: p.notiz,
        vorab: p.vorab,
        bp: modus === "prozent" && !p.vorab ? p.bp : null,
        cent: auf.posten[i].cent
      }))
    };
    if (rechenweg) {
      inhalt.rechenweg = rechenweg;
    }
    const freigeben = typeof b.freigeben === "boolean" ? b.freigeben : a.status === "zur_unterschrift";
    if (await gebremst("kassa-speichern:" + ich.id, 120, 3600)) {
      return ZU_VIELE("Änderungen");
    }
    const vorher = {
      status: a.status,
      unterschrieben: []
    };
    if (a.fassung >= 1) {
      const u = sicher(await db.from("commons_kassa_unterschriften").select("person").eq("abrechnung", a.id).eq("fassung", a.fassung)) || [];
      vorher.unterschrieben = u.map(z => z.person);
    }
    const {data: r, error: error} = await db.rpc("commons_kassa_fassung_neu", {
      p_abrechnung: a.id,
      p_von: ich.id,
      p_erwartet: erwartet,
      p_inhalt: inhalt,
      p_freigeben: freigeben,
      p_grund: grund
    });
    if (error) {
      return sqlFehler(error, "speichern");
    }
    if (!r || typeof r !== "object") {
      return STOERUNG();
    }
    await nachSpeichernMelden(ich, k, a, vorher, {
      nr: Number(r.nr),
      status: String(r.status),
      neu: r.neu === true
    });
    return ok({
      fassung: Number(r.nr),
      pruefsumme: r.pruefsumme,
      pruefnummer: pruefnummer(r.pruefsumme),
      status: r.status,
      neu: r.neu === true,
      einnahmen_cent: einnahmen,
      verteilt_cent: auf.verteilt_cent,
      offen_cent: auf.offen_cent,
      unterschriften_ungueltig: r.neu === true ? vorher.unterschrieben.length : 0
    });
  }
  async function abrechnungFreigeben(ich, b, an) {
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS(an ? "Freigeben" : "Zurückziehen");
    }
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (a.status === "abgeschlossen" || a.status === "verworfen") {
      return sqlFehler({
        message: "commons_kassa_nicht_offen"
      });
    }
    const erwartet = ganz(b.fassung, 0, 1e9);
    if (erwartet === null) {
      return FORM("Es fehlt, welche Fassung du freigeben willst.");
    }
    if (erwartet !== a.fassung) {
      return sqlFehler({
        message: "commons_kassa_veraltet"
      });
    }
    if (a.fassung < 1) {
      return nein(409, "Es gibt noch nichts freizugeben.", "Zuerst braucht die Abrechnung eine gespeicherte Aufteilung mit Einnahme.", "Die Aufteilung eintragen und speichern.", "leer");
    }
    const f = await fassungLesen(a.id, a.fassung);
    if (!f) {
      return STOERUNG();
    }
    const inhalt = {
      einnahmen: f.inhalt.einnahmen,
      modus: f.inhalt.modus,
      posten: f.inhalt.posten,
      offen: f.inhalt.offen
    };
    if (f.inhalt.rechenweg && typeof f.inhalt.rechenweg === "object") {
      inhalt.rechenweg = f.inhalt.rechenweg;
    }
    const vorher = {
      status: a.status,
      unterschrieben: []
    };
    const u = sicher(await db.from("commons_kassa_unterschriften").select("person").eq("abrechnung", a.id).eq("fassung", a.fassung)) || [];
    vorher.unterschrieben = u.map(z => z.person);
    const {data: r, error: error} = await db.rpc("commons_kassa_fassung_neu", {
      p_abrechnung: a.id,
      p_von: ich.id,
      p_erwartet: erwartet,
      p_inhalt: inhalt,
      p_freigeben: an,
      p_grund: ""
    });
    if (error) {
      return sqlFehler(error, "speichern");
    }
    if (!r || typeof r !== "object") {
      return STOERUNG();
    }
    await nachSpeichernMelden(ich, k, a, vorher, {
      nr: Number(r.nr),
      status: String(r.status),
      neu: r.neu === true
    });
    return ok({
      fassung: Number(r.nr),
      pruefsumme: r.pruefsumme,
      pruefnummer: pruefnummer(r.pruefsumme),
      status: r.status,
      neu: r.neu === true,
      offen_cent: Number(f.offen_cent)
    });
  }
  async function abrechnungOeffnen(ich, b) {
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("Wieder öffnen");
    }
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    const grund = textEin(b.grund, 300, true);
    if (!grund) {
      return sqlFehler({
        message: "commons_kassa_grund_fehlt"
      });
    }
    if (await gebremst("kassa-oeffnen:" + ich.id, 20, 3600)) {
      return ZU_VIELE("Öffnungen");
    }
    const {data: r, error: error} = await db.rpc("commons_kassa_wieder_oeffnen", {
      p_abrechnung: a.id,
      p_von: ich.id,
      p_grund: grund
    });
    if (error) {
      return sqlFehler(error);
    }
    if (!r || typeof r !== "object") {
      return STOERUNG();
    }
    const wann = monatText(a.monat, a.titel);
    for (const d of await dabeiVon(k.id)) {
      if (d.person === ich.id) {
        continue;
      }
      await melden(d.person, k.id, "Wieder geöffnet: " + k.name, ich.name + " hat die Abrechnung " + wann + " wieder geöffnet. Die bisherigen Unterschriften gelten nicht mehr.");
    }
    return ok({
      fassung: Number(r.nr),
      pruefsumme: r.pruefsumme,
      pruefnummer: pruefnummer(r.pruefsumme),
      status: "entwurf"
    });
  }
  async function abrechnungVerwerfen(ich, b) {
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("Verwerfen");
    }
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (a.status !== "entwurf" && a.status !== "zur_unterschrift") {
      return nein(409, a.status === "verworfen" ? "Diese Abrechnung ist schon verworfen." : "Eine abgeschlossene Abrechnung wird nicht verworfen.", "Was alle unterschrieben haben, bleibt als Nachweis stehen.", "Bei Bedarf wieder öffnen (mit Grund) oder eine neue Abrechnung anlegen.", "nicht_offen");
    }
    if (istTag(a.stichtag)) {
      const spaeter = (sicher(await db.from("commons_kassa_abrechnungen").select("id, stichtag, status").eq("kassa", k.id).neq("status", "verworfen").limit(1e3)) || []).some(y => istTag(y.stichtag) && y.stichtag > a.stichtag);
      if (spaeter) {
        return sqlFehler({
          message: "commons_raum_spaeter"
        });
      }
    }
    const {data: geaendert, error: error} = await db.from("commons_kassa_abrechnungen").update({
      status: "verworfen",
      geaendert_am: jetztIso()
    }).eq("id", a.id).in("status", [ "entwurf", "zur_unterschrift" ]).select("id");
    if (error) {
      return sqlFehler(error);
    }
    if (!geaendert || !geaendert.length) {
      return nein(409, "Inzwischen hat sich die Abrechnung geändert.", "Sie wurde eben abgeschlossen oder schon verworfen.", "Neu laden.", "veraltet");
    }
    await verlauf(k.id, a.id, "verworfen", ich.id, null, {
      nr: a.fassung
    }, true);
    await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ich.id);
    return ok({
      ok: true,
      status: "verworfen"
    });
  }
  async function abschlussMelden(k, abrechnung) {
    try {
      const a = sicher(await db.from("commons_kassa_abrechnungen").select("*").eq("id", abrechnung).maybeSingle());
      const f = a ? await fassungLesen(a.id, a.fassung) : null;
      if (!a || !f) {
        return;
      }
      const wann = monatText(a.monat, a.titel);
      for (const d of await dabeiVon(k.id)) {
        await melden(d.person, k.id, "Abgeschlossen: " + k.name, "Die Abrechnung " + wann + " ist von allen unterschrieben.");
      }
      const unter = Array.isArray(f.inhalt.unterzeichner) ? f.inhalt.unterzeichner : [];
      const leute = await alleZu(eindeutig(unter), g => db.from("commons_profiles").select("id, name, handle").in("id", g).order("id"));
      for (const p of leute) {
        const eigene = (f.inhalt.posten || []).find(x => x.art === "mitglied" && x.person === p.id);
        const anteil = eigene ? "Dein Anteil: " + euro(Number(eigene.cent)) + (eigene.bp !== null && eigene.bp !== void 0 ? " (" + prozent(Number(eigene.bp)) + ")" : "") + "\n" : "Du hast in dieser Abrechnung keinen eigenen Anteil.\n";
        await post({
          id: p.id,
          handle: p.handle
        }, "Beleg: " + einzeilig(wann, 120) + ", Kassa „" + einzeilig(k.name) + "“", "Die Abrechnung " + einzeilig(wann, 120) + " der Kassa „" + einzeilig(k.name) + "“ ist abgeschlossen. Alle " + unter.length + " Unterzeichner haben mit zweitem Faktor bestätigt.\n\n" + (a.raum && typeof a.raum === "object" && istTag(a.stichtag) && istTag(a.raum.von) ? "Zeitraum: " + tagText(a.raum.von) + " bis " + tagText(a.stichtag) + (istProgramm(a.raum.programm) ? ", aus " + PROGRAMME[a.raum.programm] : "") + "\n" : istTag(a.zeitraum_von) && istTag(a.zeitraum_bis) ? "Zeitraum: " + tagText(a.zeitraum_von) + " bis " + tagText(a.zeitraum_bis) + "\n" : "") + "Einnahmen: " + euro(Number(f.einnahmen_cent)) + "\n" + anteil + "Noch offen: " + euro(Number(f.offen_cent)) + "\nFassung " + f.nr + ", Prüfnummer " + pruefnummer(f.pruefsumme) + "\nAbgeschlossen: " + wannText(a.abgeschlossen_am) + "\n\n" + (eigene && f.inhalt.erklaerung === "v2" ? "Sobald du dein Geld hast, öffne die Abrechnung und tippe auf „Geld erhalten“. Erst dann gilt sie für dich als ausgezahlt.\n\n" : "") + "COMMONS bewegt kein Geld. Dieser Beleg hält fest, was in der Kassa vereinbart und bestätigt wurde.\n\nDein COMMONS");
      }
    } catch (_e) {}
  }
  async function unterschreiben(ich, b, zusatz) {
    const sitzung = zusatz && typeof zusatz.sitzung === "string" && UUID.test(zusatz.sitzung) ? zusatz.sitzung.toLowerCase() : null;
    if (!sitzung) {
      return nein(503, "Die Anmeldung ist gerade nicht prüfbar.", "Eine Unterschrift hält fest, auf welchem Gerät sie entstand, und das ließ sich eben nicht lesen. Unterschrieben wurde nichts.", "In einer Minute noch einmal versuchen.", "sitzung_unklar");
    }
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    const nr = ganz(b.fassung, 1, 1e9);
    const summe = typeof b.pruefsumme === "string" && /^[0-9a-f]{64}$/.test(b.pruefsumme) ? b.pruefsumme : null;
    if (nr === null || !summe) {
      return FORM("Es fehlt, welche Fassung du unterschreibst.");
    }
    if (b.erklaerung !== "erhalten_und_gerecht" && b.erklaerung !== "gerecht") {
      return sqlFehler({
        message: "commons_kassa_erklaerung"
      });
    }
    if (await gebremst("kassa-unt:" + ich.id, 30, 3600, true)) {
      return ZU_VIELE("Unterschriften");
    }
    const {data: r, error: error} = await db.rpc("commons_kassa_unterschreiben", {
      p_abrechnung: a.id,
      p_person: ich.id,
      p_fassung: nr,
      p_pruefsumme: summe,
      p_erklaerung: b.erklaerung,
      p_sitzung: sitzung
    });
    if (error) {
      return sqlFehler(error, "unterschreiben");
    }
    if (!r || typeof r !== "object") {
      return STOERUNG();
    }
    if (r.status === "abgeschlossen") {
      await abschlussMelden(k, a.id);
    } else {
      await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ich.id);
    }
    return ok({
      ok: true,
      status: r.status,
      fehlen: Number(r.fehlen)
    });
  }
  async function erhalten(ich, b, zusatz) {
    const sitzung = zusatz && typeof zusatz.sitzung === "string" && UUID.test(zusatz.sitzung) ? zusatz.sitzung.toLowerCase() : null;
    if (!sitzung) {
      return nein(503, "Die Anmeldung ist gerade nicht prüfbar.", "Eine Bestätigung hält fest, auf welchem Gerät sie entstand, und das ließ sich eben nicht lesen. Bestätigt wurde nichts.", "In einer Minute noch einmal versuchen.", "sitzung_unklar");
    }
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    const nr = ganz(b.fassung, 1, 1e9);
    const summe = typeof b.pruefsumme === "string" && /^[0-9a-f]{64}$/.test(b.pruefsumme) ? b.pruefsumme : null;
    if (nr === null || !summe) {
      return FORM("Es fehlt, welche Fassung du bestätigst.");
    }
    if (await gebremst("kassa-erh:" + ich.id, 30, 3600, true)) {
      return ZU_VIELE("Bestätigungen");
    }
    const {data: r, error: error} = await db.rpc("commons_kassa_erhalten_bestaetigen", {
      p_abrechnung: a.id,
      p_person: ich.id,
      p_fassung: nr,
      p_pruefsumme: summe,
      p_sitzung: sitzung
    });
    if (error) {
      return sqlFehler(error, "erhalten");
    }
    if (!r || typeof r !== "object") {
      return STOERUNG();
    }
    const fehlen = Number(r.fehlen) || 0;
    const wann = monatText(a.monat, a.titel);
    try {
      const dabei = await dabeiVon(k.id);
      const an = fehlen === 0 ? dabei.map(d => d.person) : dabei.filter(d => darfBearbeiten(d.rolle)).map(d => d.person);
      const leute = await alleZu(eindeutig(an.filter(p => p !== ich.id)), g => db.from("commons_profiles").select("id, handle").in("id", g).order("id"));
      for (const p of leute) {
        await post({
          id: p.id,
          handle: p.handle
        }, (fehlen === 0 ? "Alles ausgezahlt: " : "Erhalten: ") + einzeilig(wann, 120) + ", Kassa „" + einzeilig(k.name) + "“", (fehlen === 0 ? "In der Abrechnung " + einzeilig(wann, 120) + " der Kassa „" + einzeilig(k.name) + "“ haben jetzt alle mit Anteil bestätigt, dass sie ihr Geld erhalten haben." : "In der Abrechnung " + einzeilig(wann, 120) + " der Kassa „" + einzeilig(k.name) + "“ hat eine Person bestätigt, dass sie ihren Anteil erhalten hat. Noch offen: " + fehlen + (fehlen === 1 ? " Person" : " Personen") + ". Wer, steht in der Kassa.") + "\n\nCOMMONS bewegt kein Geld. Es hält fest, was bestätigt wurde.\n\nDein COMMONS");
        await melden(p.id, k.id, (fehlen === 0 ? "Alles ausgezahlt: " : "Erhalten: ") + k.name, fehlen === 0 ? "Abrechnung " + wann + ": alle haben den Erhalt bestätigt." : ich.name + " hat den Erhalt bestätigt (" + wann + ").");
      }
    } catch (_e) {}
    await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ich.id);
    return ok({
      ok: true,
      cent: Number(r.cent),
      fehlen: fehlen
    });
  }
  async function einwand(ich, b) {
    const x = await abrechnungMitRolle(b.abrechnung, ich);
    if (!x) {
      return NICHT_DA_ABR();
    }
    const {a: a, k: k} = x;
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (a.status === "verworfen") {
      return nein(409, "Diese Abrechnung ist verworfen.", "Zu einer verworfenen Abrechnung gibt es nichts mehr zu entscheiden.", "Bei der neuen Abrechnung Einwand erheben.", "nicht_offen");
    }
    const text = textEin(b.text, 300, true);
    if (!text) {
      return nein(400, "Bitte kurz schreiben, was nicht stimmt.", "Ein Einwand geht an den Inhaber und die Chefs und steht im Verlauf; höchstens 300 Zeichen.", "Den Einwand eintippen.", "text");
    }
    if (await gebremst("kassa-einw:" + ich.id, 10, 3600)) {
      return ZU_VIELE("Einwände");
    }
    await verlauf(k.id, a.id, "einwand", ich.id, null, {
      nr: a.fassung,
      text: text
    }, true);
    const wann = monatText(a.monat, a.titel);
    const dabei = await dabeiVon(k.id);
    const chefs = dabei.filter(d => darfBearbeiten(d.rolle) && d.person !== ich.id).map(d => d.person);
    const leute = await alleZu(eindeutig(chefs), g => db.from("commons_profiles").select("id, handle").in("id", g).order("id"));
    for (const p of leute) {
      await post({
        id: p.id,
        handle: p.handle
      }, "Einwand: " + einzeilig(wann, 120) + ", Kassa „" + einzeilig(k.name) + "“", "Zur Abrechnung " + einzeilig(wann, 120) + " der Kassa „" + einzeilig(k.name) + "“ (Fassung " + a.fassung + ") gibt es einen Einwand.\n\nWer ihn erhoben hat und was er sagt, steht in der Kassa unter „Verlauf“. Öffne die Kassa, um die Aufteilung anzusehen und bei Bedarf neu zu speichern.\n\nDein COMMONS");
      await melden(p.id, k.id, "Einwand: " + k.name, ich.name + " hat einen Einwand zur Abrechnung " + wann + ".");
    }
    await stupsAlle(dabei.map(d => d.person), ich.id);
    return ok({
      ok: true
    });
  }
  async function takt() {
    let gemeldet = 0, erinnert = 0, regel = 0, fehler = false;
    try {
      gemeldet = (await nachfolgeMelden(await nachfolgeBeanspruchen(null), null)).gemeldet;
    } catch (_e) {
      fehler = true;
    }
    try {
      erinnert = await erinnern();
    } catch (_e) {
      fehler = true;
    }
    try {
      regel = await regelTakt();
    } catch (_e) {
      fehler = true;
    }
    return Object.assign({
      kassa_nachfolge: gemeldet,
      kassa_erinnert: erinnert
    }, regel ? {
      kassa_regel: regel
    } : {}, fehler ? {
      kassa_fehler: true
    } : {});
  }
  const WIEN_STUNDE = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Vienna",
    hourCycle: "h23",
    hour: "2-digit"
  });
  async function erinnern() {
    const stunde = Number(WIEN_STUNDE.format(new Date(jetzt())));
    if (!(stunde >= 9 && stunde < 20)) {
      return 0;
    }
    const abr = sicher(await db.from("commons_kassa_abrechnungen").select("id, kassa, monat, titel, fassung, geaendert_am").eq("status", "zur_unterschrift").gte("geaendert_am", new Date(jetzt() - 21 * 864e5).toISOString()).order("geaendert_am", {
      ascending: false
    }).limit(200)) || [];
    if (!abr.length) {
      return 0;
    }
    const kIds = eindeutig(abr.map(a => a.kassa));
    const kassen = await alleZu(kIds, g => db.from("commons_kassen").select("id, name, archiviert_am").in("id", g).order("id"));
    const kMap = {};
    kassen.forEach(k => {
      if (!k.archiviert_am) {
        kMap[k.id] = k;
      }
    });
    const aIds = abr.map(a => a.id);
    const nrs = Array.from(new Set(abr.map(a => a.fassung)));
    const fas = await alleZu(aIds, g => db.from("commons_kassa_fassungen").select("abrechnung, nr, inhalt, am").in("abrechnung", g).in("nr", nrs).order("abrechnung").order("nr"));
    const fMap = {};
    fas.forEach(f => {
      fMap[f.abrechnung + "|" + f.nr] = f;
    });
    const unt = await alleZu(aIds, g => db.from("commons_kassa_unterschriften").select("abrechnung, fassung, person").in("abrechnung", g).in("fassung", nrs).order("abrechnung").order("fassung").order("person"));
    const hat = new Set(unt.map(u => u.abrechnung + "|" + u.fassung + "|" + u.person));
    const mit = await alleZu(Object.keys(kMap), g => db.from("commons_kassa_mitglieder").select("kassa, person").in("kassa", g).eq("stand", "dabei").order("kassa").order("person"));
    const dabei = new Set(mit.map(m => m.kassa + "|" + m.person));
    const eri = await alleZu(aIds, g => db.from("commons_kassa_erinnerung").select("abrechnung, fassung, person, anzahl, zuletzt_am").in("abrechnung", g).in("fassung", nrs).order("abrechnung").order("fassung").order("person"));
    const eMap = {};
    eri.forEach(e => {
      eMap[e.abrechnung + "|" + e.fassung + "|" + e.person] = e;
    });
    const grenze = jetzt() - ERINNERUNG_ABSTAND_MS;
    const jePerson = {};
    for (const a of abr) {
      const k = kMap[a.kassa];
      const f = fMap[a.id + "|" + a.fassung];
      if (!k || !f) {
        continue;
      }
      const basis = Math.max(Date.parse(String(f.am)) || 0, Date.parse(String(a.geaendert_am)) || 0);
      if (basis > grenze) {
        continue;
      }
      const unter = Array.isArray(f.inhalt && f.inhalt.unterzeichner) ? f.inhalt.unterzeichner : [];
      for (const p of unter) {
        const schl = a.id + "|" + a.fassung + "|" + p;
        if (hat.has(schl) || !dabei.has(a.kassa + "|" + p)) {
          continue;
        }
        const e = eMap[schl];
        if (e && (Number(e.anzahl) >= ERINNERUNG_MAX || (Date.parse(String(e.zuletzt_am)) || 0) > grenze)) {
          continue;
        }
        let meins = false;
        if (!e) {
          const {error: error} = await db.from("commons_kassa_erinnerung").insert({
            abrechnung: a.id,
            fassung: a.fassung,
            person: p,
            anzahl: 1,
            zuletzt_am: jetztIso()
          });
          meins = !error;
        } else {
          const {data: data, error: error} = await db.from("commons_kassa_erinnerung").update({
            anzahl: Number(e.anzahl) + 1,
            zuletzt_am: jetztIso()
          }).eq("abrechnung", a.id).eq("fassung", a.fassung).eq("person", p).eq("anzahl", e.anzahl).select("person");
          meins = !error && !!data && data.length === 1;
        }
        if (meins) {
          (jePerson[p] = jePerson[p] || []).push({
            a: a,
            k: k
          });
        }
      }
    }
    let n = 0;
    for (const p of Object.keys(jePerson)) {
      const l = jePerson[p];
      const erste = l[0];
      await melden(p, erste.k.id, l.length === 1 ? "Unterschrift fehlt: " + erste.k.name : l.length + " Abrechnungen warten auf dich", l.length === 1 ? "Die Abrechnung " + monatText(erste.a.monat, erste.a.titel) + " wartet auf deine Unterschrift." : l.slice(0, 3).map(x => monatText(x.a.monat, x.a.titel) + " in „" + x.k.name + "“").join(" · ") + (l.length > 3 ? " · und " + (l.length - 3) + " weitere" : ""));
      n += l.length;
    }
    return n;
  }
  async function regelZeilen(kassa) {
    try {
      return (sicher(await db.from("commons_kassa_abrechnungen").select("id, monat, status, zeitraum_von, zeitraum_bis, regel_monat").eq("kassa", kassa).limit(1e3)) || []).map(x => ({
        id: x.id,
        monat: x.monat,
        status: x.status,
        zeitraum_von: istTag(x.zeitraum_von) ? x.zeitraum_von : null,
        zeitraum_bis: istTag(x.zeitraum_bis) ? x.zeitraum_bis : null,
        regel_monat: typeof x.regel_monat === "string" && MONAT.test(x.regel_monat) ? x.regel_monat : null
      }));
    } catch (e) {
      if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
        return null;
      }
      throw e;
    }
  }
  function regelSchon(l) {
    return new Set(l.map(z => z.regel_monat).filter(m => !!m));
  }
  function regelUeberschneidung(l, m) {
    const von = m + "-01", bis = monatLetzter(m);
    return l.some(z => z.status !== "verworfen" && (z.zeitraum_von && z.zeitraum_bis && z.zeitraum_von <= bis && z.zeitraum_bis >= von || !z.zeitraum_von && z.monat === m));
  }
  function mit048(k) {
    return !!k && Object.prototype.hasOwnProperty.call(k, "regel");
  }
  function regelAnsicht(k, l, nm) {
    if (!istRegel(k.regel)) {
      return null;
    }
    const r = k.regel;
    return {
      modus: r.modus,
      mitnehmen: r.mitnehmen === true,
      betrag_cent: Number.isSafeInteger(r.betrag_cent) ? r.betrag_cent : null,
      ab: r.ab,
      am: r.am,
      von_name: nameVon(nm, r.von),
      posten: r.posten.map(p => ({
        person: p.person,
        name: nameVon(nm, p.person),
        bp: typeof p.bp === "number" ? p.bp : null,
        cent: typeof p.cent === "number" ? p.cent : null
      })),
      schritte: r.modus === "stufen" && Array.isArray(r.schritte) ? r.schritte : null,
      naechste: regelNaechste(r, wienTag(jetzt()), regelSchon(l))
    };
  }
  async function regelAnwenden(k, a, einnahmen, von, nullErlaubt) {
    const r = k.regel;
    if (!istRegel(r)) {
      return "entwurf";
    }
    const dabei = await dabeiVon(k.id);
    if (r.modus === "stufen") {
      const sz = schritteZuPosten({
        einnahmen: einnahmen,
        schritte: r.schritte,
        personen: new Set(dabei.filter(d => !d.ohne_anteil).map(d => d.person))
      });
      if (!sz.ok || !sz.posten.length) {
        return "entwurf";
      }
      const postenS = sz.posten.map((p, i) => ({
        id: crypto.randomUUID().toLowerCase(),
        reihe: i,
        art: p.art,
        person: p.person,
        bezeichnung: p.bezeichnung,
        notiz: "",
        vorab: false,
        bp: null,
        cent: p.cent
      }));
      const aufS = aufteilen({
        einnahmen_cent: einnahmen,
        modus: "betrag",
        nullErlaubt: nullErlaubt,
        posten: postenS.map(p => ({
          id: p.id,
          reihe: p.reihe,
          cent: p.cent
        }))
      });
      if (!aufS.ok || aufS.offen_cent !== sz.offen) {
        return "entwurf";
      }
      const {data: rs, error: es} = await db.rpc("commons_kassa_fassung_neu", {
        p_abrechnung: a.id,
        p_von: von,
        p_erwartet: 0,
        p_inhalt: {
          einnahmen: einnahmen,
          modus: "betrag",
          offen: sz.offen,
          posten: postenS,
          rechenweg: sz.rechenweg
        },
        p_freigeben: true,
        p_grund: ""
      });
      if (es || !rs || typeof rs !== "object") {
        return "entwurf";
      }
      await nachSpeichernMelden({
        id: von
      }, k, a, {
        status: "entwurf",
        unterschrieben: []
      }, {
        nr: Number(rs.nr),
        status: String(rs.status),
        neu: rs.neu === true
      });
      return "frei";
    }
    const auf0 = regelAufteilung(r, dabei, einnahmen);
    if (!auf0 || !auf0.posten.length) {
      return "entwurf";
    }
    const posten = auf0.posten.map((p, i) => ({
      id: crypto.randomUUID().toLowerCase(),
      reihe: i,
      art: "mitglied",
      person: p.person,
      bezeichnung: "",
      notiz: "",
      vorab: false,
      bp: p.bp,
      cent: p.cent
    }));
    const auf = aufteilen({
      einnahmen_cent: einnahmen,
      modus: auf0.modus,
      nullErlaubt: nullErlaubt,
      posten: posten.map(p => ({
        id: p.id,
        reihe: p.reihe,
        bp: p.bp,
        cent: p.cent,
        vorab: false
      }))
    });
    if (!auf.ok) {
      return "entwurf";
    }
    const inhalt = {
      einnahmen: einnahmen,
      modus: auf0.modus,
      offen: auf.offen_cent,
      posten: posten.map((p, i) => Object.assign({}, p, {
        bp: auf0.modus === "prozent" ? p.bp : null,
        cent: auf.posten[i].cent
      }))
    };
    const {data: rr, error: error} = await db.rpc("commons_kassa_fassung_neu", {
      p_abrechnung: a.id,
      p_von: von,
      p_erwartet: 0,
      p_inhalt: inhalt,
      p_freigeben: true,
      p_grund: ""
    });
    if (error || !rr || typeof rr !== "object") {
      return "entwurf";
    }
    await nachSpeichernMelden({
      id: von
    }, k, a, {
      status: "entwurf",
      unterschrieben: []
    }, {
      nr: Number(rr.nr),
      status: String(rr.status),
      neu: rr.neu === true
    });
    return "frei";
  }
  async function regelSetzen(ich, b) {
    const x = await kassaMitRolle(b.kassa, ich);
    if (!x) {
      return NICHT_DA_KASSA();
    }
    const k = x.k;
    const raum = istProgramm(k.programm);
    if (!darfBearbeiten(x.rolle)) {
      return NUR_CHEFS("„Monatlich abrechnen“ einstellen");
    }
    if (k.archiviert_am) {
      return ARCHIVIERT();
    }
    if (!mit048(k) || raum && typeof k.verlust_vortragen !== "boolean") {
      return NICHT_EINGERICHTET();
    }
    if (typeof b.an !== "boolean") {
      return FORM("Ein oder aus fehlt.");
    }
    if (await gebremst("kassa-regel:" + ich.id, 30, 3600)) {
      return ZU_VIELE("Änderungen an der Regel");
    }
    let regel = null;
    if (b.an) {
      const r = regelEingabe(b.regel, {
        raum: raum,
        dabei: await dabeiVon(k.id),
        ich: ich.id,
        heute: wienTag(jetzt()),
        vorher: k.regel,
        am: jetztIso()
      });
      if (typeof r === "string") {
        return nein(400, "Die Regel geht so nicht. Gespeichert wurde nichts.", r, "Die Aufteilung prüfen und noch einmal speichern.", "regel");
      }
      regel = r;
    }
    const {error: error} = await db.from("commons_kassen").update({
      regel: regel
    }).eq("id", k.id);
    if (error) {
      return sqlFehler(error);
    }
    await verlauf(k.id, null, "geaendert", ich.id, null, {
      felder: [ "regel" ]
    }, true);
    await stupsAlle((await dabeiVon(k.id)).map(d => d.person), ich.id);
    const l = await regelZeilen(k.id) || [];
    return ok({
      regel: regel ? {
        an: true,
        naechste: regelNaechste(regel, wienTag(jetzt()), regelSchon(l))
      } : {
        an: false
      }
    });
  }
  async function regelTakt() {
    let l;
    try {
      l = sicher(await db.from("commons_kassen").select("*").is("programm", null).is("archiviert_am", null).not("regel", "is", null).limit(200)) || [];
    } catch (e) {
      if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
        return 0;
      }
      throw e;
    }
    const heute = wienTag(jetzt());
    let n = 0;
    for (const k of l) {
      if (!istRegel(k.regel)) {
        continue;
      }
      const zeilen = await regelZeilen(k.id);
      if (!zeilen) {
        return n;
      }
      const m = regelFaellig(k.regel, heute, regelSchon(zeilen));
      if (!m || regelUeberschneidung(zeilen, m)) {
        continue;
      }
      const dabei = await dabeiVon(k.id);
      const inh = dabei.find(d => d.rolle === "inhaber");
      if (!inh) {
        continue;
      }
      const {data: a, error: error} = await db.from("commons_kassa_abrechnungen").insert({
        kassa: k.id,
        monat: m,
        titel: "",
        erstellt_von: inh.person,
        regel_monat: m,
        zeitraum_von: m + "-01",
        zeitraum_bis: monatLetzter(m)
      }).select("id, kassa, monat, titel, status, fassung").maybeSingle();
      if (error || !a) {
        continue;
      }
      n++;
      await verlauf(k.id, a.id, "abrechnung", inh.person, null, {
        monat: m,
        regel: true
      }, true);
      const st = Number.isSafeInteger(k.regel.betrag_cent) && k.regel.betrag_cent > 0 ? await regelAnwenden(k, a, k.regel.betrag_cent, inh.person, false) : "entwurf";
      await melden(inh.person, k.id, "Monatliche Abrechnung: " + k.name, st === "frei" ? "Die Abrechnung für " + monatText(m) + " ist angelegt und wartet auf die Unterschriften." : "Die Abrechnung für " + monatText(m) + " ist angelegt. Bitte die Einnahme eintragen und freigeben.");
      await stupsAlle(dabei.map(d => d.person), null);
    }
    return n;
  }
  const ORDNER_MAX_KASSEN = 20;
  const ORDNER_MAX_PERSONEN = 20;
  const ORDNER_MAX_JE_PERSON = 30;
  const ORDNER_MONATE = 12;
  const NICHT_DA_ORDNER = () => nein(404, "Diesen Ordner gibt es nicht, oder du bist nicht dabei.", "Entweder stimmt der Link nicht, oder der Ordner wurde aufgelöst oder du hast ihn verlassen. Das sieht von außen gleich aus.", "Die Kassa neu laden.", "nicht_da");
  const ORDNER_KASSA_WEG = () => nein(404, "Eine der gewählten Kassen gibt es nicht, oder du bist dort nicht dabei.", "In einen Ordner kommen nur Kassen, in denen du gerade Mitglied bist.", "Die Kassa neu laden und neu wählen.", "nicht_da");
  const ORDNER_NICHT_GEMEINSAM = () => nein(409, "Nicht alle Personen sind in allen gewählten Kassen dabei.", "Ein geteilter Ordner zeigt nur Kassen, in denen jede Person des Ordners Mitglied ist. So sieht niemand über den Ordner etwas aus einer Kassa, in der er nicht ist.", "Nur gemeinsame Kassen wählen oder die Personen anpassen.", "nicht_gemeinsam");
  const NUR_ANLEGER = was => nein(403, was + " darf nur, wer den Ordner angelegt hat.", "Der Ordner gehört der Person, die ihn angelegt hat. Die anderen können ihn für sich verlassen.", "Die Person bitten, oder den Ordner verlassen.", "keine_rechte");
  function ordnerName(x) {
    if (typeof x !== "string") {
      return null;
    }
    const t = x.trim();
    if (t.length < 1 || Array.from(t).length > 60 || UNSICHTBAR.test(t)) {
      return null;
    }
    return t;
  }
  function idListe(x, max) {
    if (x === void 0 || x === null) {
      return [];
    }
    if (!Array.isArray(x) || x.length > max) {
      return null;
    }
    const l = x.map(v => typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null);
    if (l.some(v => v === null)) {
      return null;
    }
    const e = Array.from(new Set(l));
    return e.length === l.length ? e : null;
  }
  async function dabeiKassen(person) {
    const l = sicher(await db.from("commons_kassa_mitglieder").select("kassa, rolle").eq("person", person).eq("stand", "dabei").limit(1e3)) || [];
    const m = {};
    l.forEach(z => {
      m[z.kassa] = z.rolle;
    });
    return m;
  }
  async function dabeiJe(kassen) {
    const m = {};
    if (!kassen.length) {
      return m;
    }
    const l = await alleZu(kassen, g => db.from("commons_kassa_mitglieder").select("kassa, person, rolle").in("kassa", g).eq("stand", "dabei").order("kassa").order("person"));
    l.forEach(z => {
      (m[z.kassa] = m[z.kassa] || []).push(z);
    });
    return m;
  }
  async function meineOrdnerIds(person) {
    const l = sicher(await db.from("commons_kassen_ordner_mitglieder").select("ordner").eq("person", person).limit(200)) || [];
    return eindeutig(l.map(z => z.ordner));
  }
  async function ordnerMitRecht(id, ich) {
    if (typeof id !== "string" || !UUID.test(id)) {
      return null;
    }
    const o = sicher(await db.from("commons_kassen_ordner").select("id, name, geteilt, erstellt_von, erstellt_am, geaendert_am").eq("id", id.toLowerCase()).maybeSingle());
    if (!o) {
      return null;
    }
    const mit = (sicher(await db.from("commons_kassen_ordner_mitglieder").select("person").eq("ordner", o.id).limit(100)) || []).map(z => z.person);
    if (mit.indexOf(ich.id) < 0) {
      return null;
    }
    const kassen = (sicher(await db.from("commons_kassen_ordner_kassen").select("kassa").eq("ordner", o.id).limit(100)) || []).map(z => z.kassa);
    return {
      o: o,
      mit: mit,
      kassen: kassen
    };
  }
  async function neueAlsAlte(kassen) {
    if (!kassen.length) {
      return [];
    }
    let l = [];
    try {
      l = await alleZu(kassen, g => db.from("commons_kn_abrechnungen").select("id, kassa, von, bis, basis_cent, ergebnis, erstellt_am").in("kassa", g).eq("status", "gilt").order("id"));
    } catch (e) {
      if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
        return [];
      }
      throw e;
    }
    return l.map(a => {
      const erg = a.ergebnis && typeof a.ergebnis === "object" ? a.ergebnis : {};
      const personen = Array.isArray(erg.personen) ? erg.personen : [];
      const posten = Array.isArray(erg.posten) ? erg.posten : [];
      return {
        id: a.id,
        kassa: a.kassa,
        monat: String(a.bis).slice(0, 7),
        titel: zeitraumText(String(a.von), String(a.bis)),
        status: "abgeschlossen",
        fassung: 1,
        abgeschlossen_am: a.erstellt_am,
        neu: true,
        f: {
          einnahmen_cent: a.basis_cent,
          inhalt: {
            posten: personen.map(p => ({
              art: "mitglied",
              person: p.person,
              cent: p.cent,
              bp: p.bp
            })).concat(posten.map(p => ({
              art: "posten",
              cent: p.cent
            })))
          }
        }
      };
    });
  }
  async function abrechnungenMitInhalt(kassen) {
    if (!kassen.length) {
      return [];
    }
    const neu = await neueAlsAlte(kassen);
    const abr = await alleZu(kassen, g => db.from("commons_kassa_abrechnungen").select("id, kassa, monat, titel, status, fassung, abgeschlossen_am").in("kassa", g).neq("status", "verworfen").gte("fassung", 1).order("id"));
    if (!abr.length) {
      return neu;
    }
    const aIds = abr.map(a => a.id);
    const nrs = Array.from(new Set(abr.map(a => a.fassung)));
    const fas = await alleZu(aIds, g => db.from("commons_kassa_fassungen").select("abrechnung, nr, inhalt, einnahmen_cent").in("abrechnung", g).in("nr", nrs).order("abrechnung").order("nr"));
    const fMap = {};
    fas.forEach(f => {
      fMap[f.abrechnung + "|" + f.nr] = f;
    });
    return abr.map(a => Object.assign({}, a, {
      f: fMap[a.id + "|" + a.fassung] || null
    })).filter(a => a.f).concat(neu);
  }
  function postenVon(a) {
    const posten = a.f && a.f.inhalt && Array.isArray(a.f.inhalt.posten) ? a.f.inhalt.posten : [];
    const je = [];
    let sonst = 0;
    posten.forEach(p => {
      const c = Number(p && p.cent);
      if (!Number.isSafeInteger(c) || c < 0) {
        return;
      }
      if (p.art === "mitglied" && typeof p.person === "string" && UUID.test(p.person)) {
        je.push({
          person: p.person.toLowerCase(),
          cent: c
        });
      } else {
        sonst += c;
      }
    });
    return {
      je: je,
      sonst: sonst
    };
  }
  const ZAEHLT = [ "zur_unterschrift", "abgeschlossen" ];
  function einnahmeVon(a) {
    const c = Number(a.f && a.f.einnahmen_cent);
    return Number.isSafeInteger(c) && c >= 0 ? c : 0;
  }
  async function ordnerListe(ich) {
    const meine = await dabeiKassen(ich.id);
    const kIds = Object.keys(meine);
    const kassen = kIds.length ? await alleZu(kIds, g => db.from("commons_kassen").select("id, name, archiviert_am, programm").in("id", g).order("id")) : [];
    const kMap = {};
    kassen.forEach(k => {
      kMap[k.id] = k;
    });
    const leute = await dabeiJe(kIds);
    const oIds = await meineOrdnerIds(ich.id);
    const ordner = oIds.length ? await alleZu(oIds, g => db.from("commons_kassen_ordner").select("id, name, geteilt, erstellt_von, erstellt_am").in("id", g).order("id")) : [];
    const om = oIds.length ? await alleZu(oIds, g => db.from("commons_kassen_ordner_mitglieder").select("ordner, person, seit").in("ordner", g).order("ordner").order("person")) : [];
    const ok_ = oIds.length ? await alleZu(oIds, g => db.from("commons_kassen_ordner_kassen").select("ordner, kassa").in("ordner", g).order("ordner").order("kassa")) : [];
    const sichtbar = o => ok_.filter(z => z.ordner === o && kMap[z.kassa]).map(z => z.kassa);
    const monat = wienTag(jetzt()).slice(0, 7);
    const alleSichtbar = Array.from(new Set(ok_.filter(z => kMap[z.kassa]).map(z => z.kassa)));
    const abr = (await abrechnungenMitInhalt(alleSichtbar)).filter(a => a.monat === monat && ZAEHLT.indexOf(a.status) >= 0);
    const nm = await namen(om.map(z => z.person).concat(...Object.keys(leute).map(k => leute[k].map(z => z.person))));
    return ok({
      monat: monat,
      grenzen: {
        name: 60,
        kassen: ORDNER_MAX_KASSEN,
        personen: ORDNER_MAX_PERSONEN,
        ordner: ORDNER_MAX_JE_PERSON
      },
      ordner: ordner.map(o => {
        const ks = sichtbar(o.id);
        const summe = abr.filter(a => ks.indexOf(a.kassa) >= 0).reduce((s, a) => s + einnahmeVon(a), 0);
        const andere = om.filter(z => z.ordner === o.id && z.person !== ich.id).map(z => ({
          person: z.person,
          name: nameVon(nm, z.person)
        })).sort((p, q) => p.name.localeCompare(q.name, "de"));
        return {
          id: o.id,
          name: o.name,
          geteilt: o.geteilt === true,
          eigen: o.erstellt_von === ich.id,
          personen: andere,
          kassen: ks.length,
          summe_monat_cent: summe
        };
      }).sort((p, q) => p.name.localeCompare(q.name, "de")),
      kassen: kIds.filter(k => kMap[k]).map(k => Object.assign({
        id: k,
        name: kMap[k].name,
        archiviert: !!kMap[k].archiviert_am,
        personen: (leute[k] || []).filter(z => z.person !== ich.id).map(z => ({
          person: z.person,
          name: nameVon(nm, z.person)
        }))
      }, istProgramm(kMap[k].programm) ? {
        programm: kMap[k].programm
      } : {})).sort((p, q) => p.name.localeCompare(q.name, "de"))
    });
  }
  async function ordnerHolen(ich, b) {
    const x = await ordnerMitRecht(b.ordner, ich);
    if (!x) {
      return NICHT_DA_ORDNER();
    }
    const meine = await dabeiKassen(ich.id);
    const ids = x.kassen.filter(k => Object.prototype.hasOwnProperty.call(meine, k));
    const kassen = ids.length ? await alleZu(ids, g => db.from("commons_kassen").select("*").in("id", g).order("id")) : [];
    const leute = await dabeiJe(ids);
    const abr = await abrechnungenMitInhalt(ids);
    const monat = wienTag(jetzt()).slice(0, 7);
    const warten = abr.filter(a => a.status === "zur_unterschrift");
    const unt = warten.length ? await alleZu(warten.map(a => a.id), g => db.from("commons_kassa_unterschriften").select("abrechnung, fassung").eq("person", ich.id).in("abrechnung", g).order("abrechnung").order("fassung")) : [];
    const hat = new Set(unt.map(u => u.abrechnung + "|" + u.fassung));
    const personenIds = x.mit.slice();
    Object.keys(leute).forEach(k => leute[k].forEach(z => personenIds.push(z.person)));
    abr.forEach(a => postenVon(a).je.forEach(j => personenIds.push(j.person)));
    kassen.forEach(k => {
      if (typeof k.raum_stand_von === "string") {
        personenIds.push(k.raum_stand_von);
      }
    });
    const nm = await namen(personenIds);
    const kMap = {};
    kassen.forEach(k => {
      kMap[k.id] = k;
    });
    const kassenAus = ids.filter(k => kMap[k]).map(kid => {
      const k = kMap[kid];
      const mit = (leute[kid] || []).map(z => ({
        person: z.person,
        rolle: z.rolle,
        stand: "dabei"
      }));
      const inh = mit.find(z => z.rolle === "inhaber");
      const raum = istProgramm(k.programm);
      const st = raum ? standFuerMitglieder(k, mit, nm) : null;
      const diese = abr.filter(a => a.kassa === kid);
      const monatAbr = diese.filter(a => a.monat === monat && ZAEHLT.indexOf(a.status) >= 0);
      return Object.assign({
        id: kid,
        name: k.name,
        rolle: meine[kid],
        archiviert: !!k.archiviert_am,
        mitglieder: mit.length,
        inhaber_name: inh ? nameVon(nm, inh.person) : "",
        monat_cent: monatAbr.reduce((s, a) => s + einnahmeVon(a), 0),
        warten: diese.filter(a => a.status === "zur_unterschrift").length
      }, raum ? {
        programm: k.programm
      } : {}, st ? {
        stand: {
          ergebnis: st.ergebnis,
          einnahmen: st.einnahmen,
          offen: st.offen,
          offen_betrag: st.offen_betrag,
          von: st.von,
          bis: st.bis,
          am: st.am,
          von_name: st.von_name
        }
      } : {});
    }).sort((p, q) => p.name.localeCompare(q.name, "de"));
    const jeMonat = {};
    abr.filter(a => ZAEHLT.indexOf(a.status) >= 0 && MONAT.test(String(a.monat))).forEach(a => {
      const m = jeMonat[a.monat] = jeMonat[a.monat] || {
        einnahmen: 0,
        sonst: 0,
        je: {},
        anzahl: 0
      };
      const p = postenVon(a);
      m.einnahmen += einnahmeVon(a);
      m.sonst += p.sonst;
      m.anzahl += 1;
      p.je.forEach(j => {
        const z = m.je[j.person] = m.je[j.person] || {
          cent: 0,
          offen: 0
        };
        z.cent += j.cent;
        if (a.status !== "abgeschlossen") {
          z.offen += j.cent;
        }
      });
    });
    const monate = Object.keys(jeMonat).sort().reverse().slice(0, ORDNER_MONATE).map(mo => {
      const m = jeMonat[mo];
      return {
        monat: mo,
        einnahmen_cent: m.einnahmen,
        sonst_cent: m.sonst,
        abrechnungen: m.anzahl,
        je: Object.keys(m.je).map(p => ({
          person: p,
          name: nameVon(nm, p),
          ich: p === ich.id,
          cent: m.je[p].cent,
          offen_cent: m.je[p].offen
        })).sort((p, q) => (p.ich === q.ich ? 0 : p.ich ? -1 : 1) || q.cent - p.cent || p.name.localeCompare(q.name, "de"))
      };
    });
    return ok({
      ordner: {
        id: x.o.id,
        name: x.o.name,
        geteilt: x.o.geteilt === true,
        eigen: x.o.erstellt_von === ich.id,
        angelegt_von: nameVon(nm, x.o.erstellt_von),
        erstellt_am: x.o.erstellt_am,
        personen: x.mit.map(p => ({
          person: p,
          name: nameVon(nm, p),
          ich: p === ich.id
        })).sort((p, q) => (p.ich === q.ich ? 0 : p.ich ? -1 : 1) || p.name.localeCompare(q.name, "de"))
      },
      monat: monat,
      kassen: kassenAus,
      summen: {
        monat_cent: kassenAus.reduce((s, k) => s + k.monat_cent, 0),
        stand_cent: kassenAus.reduce((s, k) => s + (k.stand && Number.isSafeInteger(k.stand.ergebnis) ? k.stand.ergebnis : 0), 0),
        mit_stand: kassenAus.filter(k => !!k.stand).length
      },
      monate: monate,
      unterschriften: warten.map(a => {
        const unter = a.f && a.f.inhalt && Array.isArray(a.f.inhalt.unterzeichner) ? a.f.inhalt.unterzeichner : [];
        return {
          kassa: a.kassa,
          kassa_name: kMap[a.kassa] ? kMap[a.kassa].name : "",
          abrechnung: a.id,
          monat: a.monat,
          titel: a.titel,
          meine: unter.indexOf(ich.id) >= 0 && !hat.has(a.id + "|" + a.fassung)
        };
      }).sort((p, q) => (p.meine === q.meine ? 0 : p.meine ? -1 : 1) || (p.monat < q.monat ? -1 : p.monat > q.monat ? 1 : 0))
    });
  }
  async function ordnerAuswahlPruefen(ich, kassen, personen) {
    if (!kassen.length) {
      return null;
    }
    const meine = await dabeiKassen(ich.id);
    if (kassen.some(k => !Object.prototype.hasOwnProperty.call(meine, k))) {
      return ORDNER_KASSA_WEG();
    }
    const leute = await dabeiJe(kassen);
    for (const k of kassen) {
      const da = new Set((leute[k] || []).map(z => z.person));
      if (personen.some(p => !da.has(p))) {
        return ORDNER_NICHT_GEMEINSAM();
      }
    }
    return null;
  }
  async function ordnerZahl(person) {
    return (sicher(await db.from("commons_kassen_ordner_mitglieder").select("ordner").eq("person", person).limit(ORDNER_MAX_JE_PERSON + 1)) || []).length;
  }
  const ORDNER_GRENZE = wer => nein(409, wer + " schon " + ORDNER_MAX_JE_PERSON + " Ordner.", "Mehr Ordner je Person gibt es nicht, damit die Übersicht schnell bleibt.", "Einen alten Ordner auflösen oder verlassen.", "grenze");
  async function ordnerAnlegen(ich, b) {
    const name = ordnerName(b.name);
    if (!name) {
      return nein(400, "Der Name geht so nicht.", "Ein Ordner-Name hat 1 bis 60 Zeichen, eine Zeile, ohne unsichtbare Steuerzeichen.", "Einen kürzeren Namen eintippen.", "name");
    }
    if (typeof b.geteilt !== "boolean") {
      return FORM("geteilt ist kein Ja/Nein");
    }
    const kassen = idListe(b.kassen, ORDNER_MAX_KASSEN);
    const mit = idListe(b.mit, ORDNER_MAX_PERSONEN - 1);
    if (!kassen || !mit) {
      return nein(400, "Zu viele oder ungültige Einträge.", "Ein Ordner hat höchstens " + ORDNER_MAX_KASSEN + " Kassen und " + ORDNER_MAX_PERSONEN + " Personen, jede nur einmal.", "Weniger wählen und noch einmal versuchen.", "zu_viele");
    }
    if (mit.indexOf(ich.id) >= 0) {
      return FORM("mit enthaelt dich selbst");
    }
    if (!b.geteilt && mit.length) {
      return FORM("privat ohne Personen");
    }
    if (b.geteilt && !mit.length) {
      return nein(400, "Ein geteilter Ordner braucht mindestens eine weitere Person.", "Geteilt heißt: die gewählten Personen sehen ihn auch.", "Personen wählen oder „Nur für mich“ nehmen.", "personen");
    }
    if (kassen.length < (b.geteilt ? 2 : 1)) {
      return nein(400, b.geteilt ? "Ein geteilter Ordner braucht mindestens zwei gemeinsame Kassen." : "Bitte mindestens eine Kassa wählen.", b.geteilt ? "Teilen lohnt sich erst, wenn ihr mehrere Kassen zusammen habt." : "Ein Ordner fasst Kassen zusammen.", "Kassen wählen.", "kassen");
    }
    if (await gebremst("kassa-ordner:" + ich.id, 20, 3600)) {
      return ZU_VIELE("neue Ordner");
    }
    const falsch = await ordnerAuswahlPruefen(ich, kassen, mit);
    if (falsch) {
      return falsch;
    }
    if (await ordnerZahl(ich.id) >= ORDNER_MAX_JE_PERSON) {
      return ORDNER_GRENZE("Du hast");
    }
    for (const p of mit) {
      if (await ordnerZahl(p) >= ORDNER_MAX_JE_PERSON) {
        return ORDNER_GRENZE("Eine der Personen hat");
      }
    }
    const {data: o, error: error} = await db.from("commons_kassen_ordner").insert({
      name: name,
      geteilt: b.geteilt,
      erstellt_von: ich.id
    }).select("id").maybeSingle();
    if (error || !o) {
      return sqlFehler(error);
    }
    const zurueck = async e => {
      try {
        await db.from("commons_kassen_ordner").delete().eq("id", o.id);
      } catch (_e) {}
      return sqlFehler(e);
    };
    for (const p of [ ich.id ].concat(mit)) {
      const {error: e2} = await db.from("commons_kassen_ordner_mitglieder").insert({
        ordner: o.id,
        person: p
      });
      if (e2) {
        return zurueck(e2);
      }
    }
    for (const k of kassen) {
      const {error: e3} = await db.from("commons_kassen_ordner_kassen").insert({
        ordner: o.id,
        kassa: k
      });
      if (e3) {
        return zurueck(e3);
      }
    }
    return ok({
      ordner: {
        id: o.id,
        name: name,
        geteilt: b.geteilt
      }
    });
  }
  async function ordnerAendern(ich, b) {
    const x = await ordnerMitRecht(b.ordner, ich);
    if (!x) {
      return NICHT_DA_ORDNER();
    }
    if (x.o.erstellt_von !== ich.id) {
      return NUR_ANLEGER("Ändern");
    }
    const name = b.name === void 0 ? null : ordnerName(b.name);
    if (b.name !== void 0 && !name) {
      return nein(400, "Der Name geht so nicht.", "Ein Ordner-Name hat 1 bis 60 Zeichen, eine Zeile, ohne unsichtbare Steuerzeichen.", "Einen kürzeren Namen eintippen.", "name");
    }
    const dazu = idListe(b.dazu, ORDNER_MAX_KASSEN);
    const weg = idListe(b.weg, ORDNER_MAX_KASSEN);
    if (!dazu || !weg || dazu.some(k => weg.indexOf(k) >= 0)) {
      return FORM("dazu/weg");
    }
    const neuDazu = dazu.filter(k => x.kassen.indexOf(k) < 0);
    const zahl = x.kassen.filter(k => weg.indexOf(k) < 0).length + neuDazu.length;
    if (zahl > ORDNER_MAX_KASSEN) {
      return nein(400, "Zu viele Kassen.", "Ein Ordner hat höchstens " + ORDNER_MAX_KASSEN + " Kassen.", "Eine Kassa herausnehmen oder einen zweiten Ordner anlegen.", "zu_viele");
    }
    if (await gebremst("kassa-ordner-aendern:" + ich.id, 60, 3600)) {
      return ZU_VIELE("Änderungen");
    }
    const falsch = await ordnerAuswahlPruefen(ich, neuDazu, x.mit.filter(p => p !== ich.id));
    if (falsch) {
      return falsch;
    }
    if (name && name !== x.o.name) {
      const {error: error} = await db.from("commons_kassen_ordner").update({
        name: name
      }).eq("id", x.o.id);
      if (error) {
        return sqlFehler(error);
      }
    }
    const wegDa = weg.filter(k => x.kassen.indexOf(k) >= 0);
    if (wegDa.length) {
      const {error: error} = await db.from("commons_kassen_ordner_kassen").delete().eq("ordner", x.o.id).in("kassa", wegDa);
      if (error) {
        return sqlFehler(error);
      }
    }
    for (const k of neuDazu) {
      const {error: error} = await db.from("commons_kassen_ordner_kassen").insert({
        ordner: x.o.id,
        kassa: k
      });
      if (error) {
        return sqlFehler(error);
      }
    }
    return ok({
      ordner: {
        id: x.o.id,
        name: name || x.o.name
      },
      kassen: zahl
    });
  }
  async function ordnerAufloesen(ich, b) {
    const x = await ordnerMitRecht(b.ordner, ich);
    if (!x) {
      return NICHT_DA_ORDNER();
    }
    if (x.o.erstellt_von !== ich.id) {
      return NUR_ANLEGER("Auflösen");
    }
    const {error: error} = await db.from("commons_kassen_ordner").delete().eq("id", x.o.id).eq("erstellt_von", ich.id);
    if (error) {
      return sqlFehler(error);
    }
    return ok({
      aufgeloest: true
    });
  }
  async function ordnerVerlassen(ich, b) {
    const x = await ordnerMitRecht(b.ordner, ich);
    if (!x) {
      return NICHT_DA_ORDNER();
    }
    if (x.o.erstellt_von === ich.id) {
      return nein(409, "Deinen eigenen Ordner verlässt du nicht, du löst ihn auf.", "Ohne dich hätte er niemanden, der ihn ändern darf.", "Auf „Ordner auflösen“ tippen.", "eigener");
    }
    const {error: error} = await db.from("commons_kassen_ordner_mitglieder").delete().eq("ordner", x.o.id).eq("person", ich.id);
    if (error) {
      return sqlFehler(error);
    }
    return ok({
      verlassen: true
    });
  }
  const GESAMT_MAX = 30;
  const GESAMT_MONATE = 12;
  const NICHT_DA_GESAMT = () => nein(404, "Diese Übersicht gibt es nicht, oder sie ist nicht mit dir geteilt.", "Entweder stimmt der Link nicht, oder die Person hat das Teilen beendet. Das sieht von außen gleich aus.", "Die Kassa neu laden.", "nicht_da");
  async function zuschauerZeile(eigentuemer, person) {
    return sicher(await db.from("commons_kassa_gesamt_zuschauer").select("*").eq("eigentuemer", eigentuemer).eq("person", person).maybeSingle());
  }
  async function gesamtDaten(eigentuemer, ich) {
    const kassenE = await dabeiKassen(eigentuemer);
    const kIds = Object.keys(kassenE);
    const meine = eigentuemer === ich.id ? kassenE : await dabeiKassen(ich.id);
    const [kassen, leute, abrAlle] = await Promise.all([ kIds.length ? alleZu(kIds, g => db.from("commons_kassen").select("*").in("id", g).order("id")) : Promise.resolve([]), dabeiJe(kIds), abrechnungenMitInhalt(kIds) ]);
    const abr = abrAlle.filter(a => ZAEHLT.indexOf(a.status) >= 0);
    const monat = wienTag(jetzt()).slice(0, 7);
    const ids = [ eigentuemer ];
    kassen.forEach(k => {
      if (typeof k.raum_stand_von === "string") {
        ids.push(k.raum_stand_von);
      }
      (leute[k.id] || []).forEach(z => {
        if (z.rolle === "inhaber") {
          ids.push(z.person);
        }
      });
    });
    const nm = await namen(ids);
    const anteilIn = a => postenVon(a).je.filter(j => j.person === ich.id).reduce((s2, j) => s2 + j.cent, 0);
    const liste = kassen.map(k => {
      const mitglied = Object.prototype.hasOwnProperty.call(meine, k.id);
      const mit = (leute[k.id] || []).map(z2 => ({
        person: z2.person,
        rolle: z2.rolle,
        stand: "dabei"
      }));
      const inh = mit.find(z2 => z2.rolle === "inhaber");
      const raum = istProgramm(k.programm);
      const st = raum ? standFuerMitglieder(k, mit, nm) : null;
      const diese = abr.filter(a => a.kassa === k.id);
      const summe = f => diese.filter(f).reduce((s2, a) => s2 + einnahmeVon(a), 0);
      const z = {
        id: k.id,
        name: k.name,
        archiviert: !!k.archiviert_am,
        mitglied: mitglied,
        rolle: kassenE[k.id],
        mitglieder: mit.length,
        monat_cent: summe(a => a.monat === monat),
        ausgezahlt_cent: summe(a => a.status === "abgeschlossen"),
        offen_cent: summe(a => a.status === "zur_unterschrift")
      };
      if (raum) {
        z.programm = k.programm;
      }
      if (st && Number.isSafeInteger(st.ergebnis)) {
        z.stand = {
          ergebnis: st.ergebnis,
          einnahmen: st.einnahmen,
          bis: st.bis,
          am: st.am
        };
      }
      if (mitglied) {
        z.inhaber_name = inh ? nameVon(nm, inh.person) : "";
        z.meine_rolle = meine[k.id];
        z.anteil = {
          monat_cent: diese.filter(a => a.monat === monat).reduce((s2, a) => s2 + anteilIn(a), 0),
          erhalten_cent: diese.filter(a => a.status === "abgeschlossen").reduce((s2, a) => s2 + anteilIn(a), 0),
          offen_cent: diese.filter(a => a.status === "zur_unterschrift").reduce((s2, a) => s2 + anteilIn(a), 0)
        };
        z.warten = diese.filter(a => a.status === "zur_unterschrift").length;
      }
      return z;
    }).sort((p2, q) => Number(p2.archiviert) - Number(q.archiviert) || String(p2.name).localeCompare(String(q.name), "de"));
    const jeMonat = {};
    abr.filter(a => MONAT.test(String(a.monat))).forEach(a => {
      const m = jeMonat[a.monat] = jeMonat[a.monat] || {
        einnahmen: 0,
        anteil: 0,
        offen: 0,
        anzahl: 0
      };
      m.einnahmen += einnahmeVon(a);
      m.anzahl += 1;
      if (Object.prototype.hasOwnProperty.call(meine, a.kassa)) {
        const c = anteilIn(a);
        m.anteil += c;
        if (a.status !== "abgeschlossen") {
          m.offen += c;
        }
      }
    });
    const monate = Object.keys(jeMonat).sort().reverse().slice(0, GESAMT_MONATE).map(mo => ({
      monat: mo,
      einnahmen_cent: jeMonat[mo].einnahmen,
      anteil_cent: jeMonat[mo].anteil,
      anteil_offen_cent: jeMonat[mo].offen,
      abrechnungen: jeMonat[mo].anzahl
    }));
    const sum = f => liste.reduce((s2, z) => s2 + f(z), 0);
    return {
      eigentuemer: {
        id: eigentuemer,
        name: nameVon(nm, eigentuemer),
        ich: eigentuemer === ich.id
      },
      monat: monat,
      kassen: liste,
      summen: {
        kassen: liste.filter(z => !z.archiviert).length,
        monat_cent: sum(z => Number(z.monat_cent) || 0),
        ausgezahlt_cent: sum(z => Number(z.ausgezahlt_cent) || 0),
        offen_cent: sum(z => Number(z.offen_cent) || 0),
        stand_cent: sum(z => z.stand && Number.isSafeInteger(z.stand.ergebnis) ? z.stand.ergebnis : 0),
        mit_stand: liste.filter(z => !!z.stand).length,
        anteil_monat_cent: sum(z => z.anteil ? z.anteil.monat_cent : 0),
        anteil_erhalten_cent: sum(z => z.anteil ? z.anteil.erhalten_cent : 0),
        anteil_offen_cent: sum(z => z.anteil ? z.anteil.offen_cent : 0),
        mitglied_in: liste.filter(z => z.mitglied).length
      },
      monate: monate
    };
  }
  async function gesamt(ich, b) {
    let von = ich.id;
    if (b.von !== void 0 && b.von !== null) {
      if (typeof b.von !== "string" || !UUID.test(b.von)) {
        return NICHT_DA_GESAMT();
      }
      von = b.von.toLowerCase();
    }
    let geteilt = true;
    if (von !== ich.id) {
      let z = null;
      try {
        z = await zuschauerZeile(von, ich.id);
      } catch (e) {
        if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
          return NICHT_DA_GESAMT();
        }
        throw e;
      }
      if (!z || z.stand !== "dabei") {
        return NICHT_DA_GESAMT();
      }
    }
    const daten = await gesamtDaten(von, ich);
    let zuschauer = [], mitMir = [];
    if (von === ich.id) {
      try {
        const zl = sicher(await db.from("commons_kassa_gesamt_zuschauer").select("*").eq("eigentuemer", ich.id).limit(GESAMT_MAX)) || [];
        const ml = sicher(await db.from("commons_kassa_gesamt_zuschauer").select("*").eq("person", ich.id).limit(100)) || [];
        const nm = await namen(zl.map(z => z.person).concat(ml.map(z => z.eigentuemer)));
        zuschauer = zl.map(z => ({
          person: z.person,
          name: nameVon(nm, z.person),
          stand: z.stand,
          seit: z.antwort_am || z.eingeladen_am
        })).sort((p2, q) => p2.name.localeCompare(q.name, "de"));
        mitMir = ml.map(z => ({
          eigentuemer: z.eigentuemer,
          name: nameVon(nm, z.eigentuemer),
          stand: z.stand
        })).sort((p2, q) => (p2.stand === q.stand ? 0 : p2.stand === "eingeladen" ? -1 : 1) || p2.name.localeCompare(q.name, "de"));
      } catch (e) {
        if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
          geteilt = false;
        } else {
          throw e;
        }
      }
    }
    return ok(Object.assign({}, daten, von === ich.id ? {
      teilen: geteilt,
      zuschauer: zuschauer,
      geteilt_mit_mir: mitMir,
      grenze: GESAMT_MAX
    } : {}));
  }
  async function gesamtEinladen(ich, b) {
    const h = handleAus(b.adresse);
    if (typeof h !== "string") {
      return h;
    }
    if (await gebremst("kassa-gesamt:" + ich.id, 30, 3600)) {
      return ZU_VIELE("Einladungen");
    }
    const wer = sicher(await db.from("commons_profiles").select("id, name, handle, verified, is_admin").eq("handle", h).maybeSingle());
    if (!wer) {
      return nein(404, "Kein COMMONS-Konto mit der Adresse " + h + "@" + MAIL_DOMAIN + ".", "Einladen geht nur an bestehende Konten.", "Die Adresse prüfen oder die Person bitten, sich zuerst bei COMMONS anzumelden.", "adresse");
    }
    if (wer.id === ich.id) {
      return nein(400, "Deine Übersicht siehst du schon.", "Man lädt sich nicht selbst ein.", "Eine andere Adresse eintippen.", "selbst");
    }
    if (wer.verified !== true && wer.is_admin !== true) {
      return nein(409, "Diese Adresse lässt sich gerade nicht einladen.", "Die Übersicht zeigt Beträge; sie geht nur an Konten, die ganz eingerichtet sind.", "Die Person fragen, ob ihr COMMONS-Konto fertig eingerichtet ist, und später noch einmal einladen.", "nicht_frei");
    }
    let alt = null;
    try {
      alt = await zuschauerZeile(ich.id, wer.id);
    } catch (e) {
      if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
        return NICHT_EINGERICHTET();
      }
      throw e;
    }
    if (alt) {
      return nein(409, wer.name + (alt.stand === "dabei" ? " sieht deine Übersicht schon." : " ist schon eingeladen."), "Jede Person einmal.", "Nichts weiter zu tun.", "schon_dabei");
    }
    const zahl = (sicher(await db.from("commons_kassa_gesamt_zuschauer").select("person").eq("eigentuemer", ich.id).limit(GESAMT_MAX + 1)) || []).length;
    if (zahl >= GESAMT_MAX) {
      return sqlFehler({
        message: "commons_gesamt_voll"
      });
    }
    const {error: error} = await db.from("commons_kassa_gesamt_zuschauer").insert({
      eigentuemer: ich.id,
      person: wer.id,
      stand: "eingeladen",
      eingeladen_am: jetztIso()
    });
    if (error) {
      if (tabelleFehlt(error)) {
        return NICHT_EINGERICHTET();
      }
      if (String(error.code) === "23505") {
        return nein(409, wer.name + " ist schon eingeladen.", "Jede Person einmal.", "Nichts weiter zu tun.", "schon_dabei");
      }
      return sqlFehler(error);
    }
    await abh.push(wer.id, {
      t: "kassa",
      title: "Kassa-Übersicht",
      body: ich.name + " möchte dir die Kassa-Übersicht zeigen."
    });
    await abh.stups(wer.id, {
      t: "kassa"
    });
    await post({
      id: wer.id,
      handle: wer.handle
    }, "Kassa-Übersicht von " + einzeilig(ich.name), ich.name + " lädt dich ein, die Übersicht über alle Kassen zu sehen, in denen " + einzeilig(ich.name) + " dabei ist.\n\nDu siehst je Kassa den Namen und die Summen. Wo du selbst Mitglied bist, siehst du auch deinen Anteil. Namen und Anteile anderer siehst du dort nicht, wo du nicht dabei bist.\n\nAnnehmen oder ablehnen kannst du in COMMONS unter Kassa.");
    return ok({
      ok: true,
      eingeladen: {
        person: wer.id,
        name: wer.name
      }
    });
  }
  async function gesamtAntworten(ich, b) {
    if (typeof b.von !== "string" || !UUID.test(b.von)) {
      return NICHT_DA_GESAMT();
    }
    if (typeof b.annehmen !== "boolean") {
      return FORM("Annehmen ist weder ja noch nein.");
    }
    const von = b.von.toLowerCase();
    let z = null;
    try {
      z = await zuschauerZeile(von, ich.id);
    } catch (e) {
      if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
        return NICHT_EINGERICHTET();
      }
      throw e;
    }
    if (!z || z.stand !== "eingeladen") {
      return NICHT_DA_GESAMT();
    }
    if (b.annehmen) {
      const {error: error} = await db.from("commons_kassa_gesamt_zuschauer").update({
        stand: "dabei",
        antwort_am: jetztIso()
      }).eq("eigentuemer", von).eq("person", ich.id);
      if (error) {
        return sqlFehler(error);
      }
    } else {
      const {error: error} = await db.from("commons_kassa_gesamt_zuschauer").delete().eq("eigentuemer", von).eq("person", ich.id);
      if (error) {
        return sqlFehler(error);
      }
    }
    await abh.push(von, {
      t: "kassa",
      title: "Kassa-Übersicht",
      body: ich.name + (b.annehmen ? " sieht jetzt deine Kassa-Übersicht." : " hat die Einladung zur Kassa-Übersicht abgelehnt.")
    });
    await abh.stups(von, {
      t: "kassa"
    });
    return ok({
      ok: true,
      dabei: b.annehmen === true
    });
  }
  async function gesamtEntfernen(ich, b, selbst) {
    const feld = selbst ? b.von : b.person;
    if (typeof feld !== "string" || !UUID.test(feld)) {
      return NICHT_DA_GESAMT();
    }
    const eigentuemer = selbst ? feld.toLowerCase() : ich.id;
    const person = selbst ? ich.id : feld.toLowerCase();
    let z = null;
    try {
      z = await zuschauerZeile(eigentuemer, person);
    } catch (e) {
      if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
        return NICHT_EINGERICHTET();
      }
      throw e;
    }
    if (!z) {
      return NICHT_DA_GESAMT();
    }
    const {error: error} = await db.from("commons_kassa_gesamt_zuschauer").delete().eq("eigentuemer", eigentuemer).eq("person", person);
    if (error) {
      return sqlFehler(error);
    }
    await abh.stups(selbst ? eigentuemer : person, {
      t: "kassa"
    });
    return ok({
      ok: true
    });
  }
  const AKTIONEN = {
    kassa_uebersicht: ich => uebersicht(ich),
    kassa_holen: kassaHolen,
    kassa_abrechnung_holen: abrechnungHolen,
    kassa_anlegen: kassaAnlegen,
    kassa_aendern: kassaAendern,
    kassa_einladen: einladen,
    kassa_einladung_antworten: einladungAntworten,
    kassa_rolle_setzen: rolleSetzen,
    kassa_inhaber_uebergeben: inhaberUebergeben,
    kassa_entfernen: entfernen,
    kassa_archivieren: (ich, b) => archivieren(ich, b, true),
    kassa_wiederherstellen: (ich, b) => archivieren(ich, b, false),
    kassa_abrechnung_anlegen: abrechnungAnlegen,
    kassa_abrechnung_speichern: abrechnungSpeichern,
    kassa_abrechnung_freigeben: (ich, b) => abrechnungFreigeben(ich, b, true),
    kassa_abrechnung_zurueckziehen: (ich, b) => abrechnungFreigeben(ich, b, false),
    kassa_abrechnung_oeffnen: abrechnungOeffnen,
    kassa_abrechnung_verwerfen: abrechnungVerwerfen,
    kassa_unterschreiben: unterschreiben,
    kassa_erhalten: erhalten,
    kassa_einwand: einwand,
    kassa_anfragen: (ich, b) => anfragen(ich, b),
    kassa_anfrage_zurueckziehen: (ich, b) => anfrageZurueckziehen(ich, b),
    kassa_anfrage_antworten: (ich, b) => anfrageAntworten(ich, b),
    kassa_raum_stand: (ich, b) => raumStand(ich, b),
    kassa_raum_abrechnen: (ich, b) => raumAbrechnen(ich, b),
    kassa_raum_stand_setzen: (ich, b) => raumStandSetzen(ich, b),
    kassa_ohne_anteil_setzen: (ich, b) => ohneAnteilSetzen(ich, b),
    kassa_meine_anteile: ich => meineAnteile(ich),
    kassa_ordner_liste: ich => ordnerListe(ich),
    kassa_ordner_holen: (ich, b) => ordnerHolen(ich, b),
    kassa_ordner_anlegen: (ich, b) => ordnerAnlegen(ich, b),
    kassa_ordner_aendern: (ich, b) => ordnerAendern(ich, b),
    kassa_ordner_aufloesen: (ich, b) => ordnerAufloesen(ich, b),
    kassa_ordner_verlassen: (ich, b) => ordnerVerlassen(ich, b),
    kassa_regel_setzen: (ich, b) => regelSetzen(ich, b),
    kassa_gesamt: (ich, b) => gesamt(ich, b),
    kassa_gesamt_einladen: (ich, b) => gesamtEinladen(ich, b),
    kassa_gesamt_antworten: (ich, b) => gesamtAntworten(ich, b),
    kassa_gesamt_entfernen: (ich, b) => gesamtEntfernen(ich, b, false),
    kassa_gesamt_verlassen: (ich, b) => gesamtEntfernen(ich, b, true)
  };
  async function ausfuehren(ich, aktion, body, zusatz) {
    const f = Object.prototype.hasOwnProperty.call(AKTIONEN, aktion) ? AKTIONEN[aktion] : null;
    if (!f) {
      return nein(404, "Unbekannte Aktion.", "Diese Kassa-Funktion kennt der Server noch nicht; die App ist neuer als die Funktion commons-projekte.", "Der Admin muss commons-projekte neu deployen.", "unbekannt");
    }
    if (!ich.verified && !ich.is_admin) {
      return nein(403, "Dein Konto ist noch nicht freigeschaltet.", "In einer Kassa geht es um echtes Geld; dabei sind nur Konten, die der Admin verifiziert hat.", "Warte, bis der Admin dich verifiziert.", "nicht_frei");
    }
    const ichKlein = Object.assign({}, ich, {
      id: String(ich.id || "").toLowerCase()
    });
    const b = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    try {
      return await f(ichKlein, b, zusatz || {});
    } catch (e) {
      if (e instanceof LeseFehler && tabelleFehlt(e.db)) {
        return NICHT_EINGERICHTET();
      }
      return STOERUNG();
    }
  }
  const einfachHelfer = {
    db: db,
    jetzt: jetzt,
    kassaMitRolle: kassaMitRolle,
    ok: ok,
    nein: nein,
    FORM: FORM,
    ARCHIVIERT: ARCHIVIERT,
    NICHT_DA_KASSA: NICHT_DA_KASSA,
    NUR_CHEFS: NUR_CHEFS,
    NUR_INHABER: NUR_INHABER,
    ZU_VIELE: ZU_VIELE,
    STOERUNG: STOERUNG,
    gebremst: gebremst,
    sicher: sicher,
    namen: namen,
    dabeiVon: dabeiVon,
    verlauf: verlauf,
    melden: melden,
    raumBauen: raumBauen,
    istProgramm: istProgramm,
    wienTag: wienTag,
    istTag: istTag,
    tagPlus: tagPlus,
    tabelleFehlt: tabelleFehlt
  };
  return {
    ausfuehren: ausfuehren,
    takt: takt,
    aktionen: Object.keys(AKTIONEN),
    einfachHelfer: einfachHelfer
  };
}

const UHR = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Vienna",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit"
});

function wannText(iso) {
  const d = new Date(String(iso || ""));
  return isNaN(d.getTime()) ? "" : UHR.format(d) + " Uhr";
}
