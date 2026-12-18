export const EINFACH_VOLL_BP = 1e4;

export const EINFACH_MAX_POSTEN = 30;

export const EINFACH_MAX_CENT = 1e10;

const ARTEN = [ "ausgabe", "steuer", "extern", "sonst" ];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UNSICHTBAR = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/u;

export function ganzCent(x, min, max) {
  return typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max ? x || 0 : null;
}

export function einfachRechnen(basis, posten, anteile) {
  const fehl = (code, satz, warum, tun) => ({
    ok: false,
    code: code,
    satz: satz,
    warum: warum,
    tun: tun
  });
  if (ganzCent(basis, 1, 2 * EINFACH_MAX_CENT) === null || basis < 1) {
    return fehl("nichts_zu_verteilen", "Es gibt nichts zu verteilen.", "Die Summe aus Programm und Buchungen ist null oder negativ. Der Zeitraum bleibt offen, ein Minus zählt im nächsten mit.", "Später abrechnen, wenn mehr zusammengekommen ist.");
  }
  const echte = anteile.filter(a => a.bp > 0);
  let summeBp = 0;
  for (const a of echte) {
    summeBp += a.bp;
  }
  if (!echte.length || summeBp !== EINFACH_VOLL_BP) {
    return fehl("anteile_nicht_100", "Die Anteile ergeben nicht 100 %.", "Zusammen sind es " + (summeBp / 100).toFixed(2).replace(".", ",") + " %.", "Die Anteile so einstellen, dass sie zusammen 100 ergeben.");
  }
  let frei = basis;
  const nach = p => p.wann === "nach";
  const pOut = posten.map(p => ({
    id: p.id,
    name: p.name,
    art: p.art,
    modus: p.modus,
    bp: p.bp,
    cent: 0,
    wann: nach(p) ? "nach" : "vor",
    person: nach(p) ? p.person || null : null
  }));
  posten.forEach((p, i) => {
    if (nach(p)) {
      return;
    }
    const will = p.modus === "prozent" ? Math.floor(basis * (p.bp || 0) / EINFACH_VOLL_BP) : p.cent || 0;
    const kriegt = Math.min(will, frei);
    frei -= kriegt;
    pOut[i].cent = kriegt;
  });
  const zeilen = echte.map(a => {
    const z = frei * a.bp;
    return {
      person: a.person,
      bp: a.bp,
      brutto: Math.floor(z / EINFACH_VOLL_BP),
      rest: z % EINFACH_VOLL_BP
    };
  });
  let summe = 0;
  for (const z of zeilen) {
    summe += z.brutto;
  }
  let uebrig = frei - summe;
  const ordnung = zeilen.slice().sort((x, y) => y.rest - x.rest || (x.person < y.person ? -1 : x.person > y.person ? 1 : 0));
  for (let i = 0; uebrig > 0 && i < ordnung.length; i++) {
    ordnung[i].brutto += 1;
    uebrig -= 1;
  }
  const personen = zeilen.map(z => {
    let netto = z.brutto;
    posten.forEach((p, i) => {
      if (!nach(p) || p.person && p.person !== z.person) {
        return;
      }
      const will = p.modus === "prozent" ? Math.floor(z.brutto * (p.bp || 0) / EINFACH_VOLL_BP) : p.cent || 0;
      const kriegt = Math.min(will, netto);
      netto -= kriegt;
      pOut[i].cent += kriegt;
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
      v: 1,
      basis: basis,
      rest: 0,
      posten: pOut,
      personen: personen
    }
  };
}

export function anteileEingabe(roh) {
  if (!Array.isArray(roh) || !roh.length || roh.length > 100) {
    return "Die Anteile fehlen.";
  }
  const aus = [];
  const da = new Set;
  let summe = 0;
  for (const z of roh) {
    if (!z || typeof z !== "object" || Array.isArray(z) || Object.keys(z).some(k => k !== "person" && k !== "bp")) {
      return "Ein Anteil ist unlesbar.";
    }
    const person = typeof z.person === "string" ? z.person.toLowerCase() : "";
    const bp = ganzCent(z.bp, 0, EINFACH_VOLL_BP);
    if (!UUID.test(person) || bp === null || da.has(person)) {
      return "Ein Anteil ist unlesbar oder doppelt.";
    }
    da.add(person);
    summe += bp;
    aus.push({
      person: person,
      bp: bp
    });
  }
  if (summe !== EINFACH_VOLL_BP) {
    return "Die Anteile ergeben nicht 100 %.";
  }
  return aus;
}

export function postenEingabe(roh) {
  if (!Array.isArray(roh) || roh.length > EINFACH_MAX_POSTEN) {
    return "Hoechstens " + EINFACH_MAX_POSTEN + " Abzüge.";
  }
  const aus = [];
  for (const z of roh) {
    if (!z || typeof z !== "object" || Array.isArray(z) || Object.keys(z).some(k => [ "name", "art", "modus", "bp", "cent", "wann", "person" ].indexOf(k) < 0)) {
      return "Ein Abzug ist unlesbar.";
    }
    const name = typeof z.name === "string" ? z.name.normalize("NFC").trim() : "";
    if (name.length < 1 || name.length > 40 || UNSICHTBAR.test(name)) {
      return "Jeder Abzug braucht einen Namen (bis 40 Zeichen, ohne unsichtbare Zeichen).";
    }
    if (ARTEN.indexOf(z.art) < 0) {
      return "Die Art eines Abzugs ist unbekannt.";
    }
    const wann = z.wann === void 0 || z.wann === null ? "vor" : z.wann;
    if (wann !== "vor" && wann !== "nach") {
      return "Ein Abzug geht vor oder nach dem Aufteilen ab.";
    }
    let person = null;
    if (z.person !== void 0 && z.person !== null && z.person !== "") {
      if (wann !== "nach" || typeof z.person !== "string" || !UUID.test(z.person)) {
        return "Eine Person lässt sich nur bei einem Abzug nach dem Aufteilen wählen.";
      }
      person = z.person.toLowerCase();
    }
    if (z.modus === "prozent") {
      const bp = ganzCent(z.bp, 1, EINFACH_VOLL_BP);
      if (bp === null || z.cent !== void 0 && z.cent !== null) {
        return "Prozent eines Abzugs: 0,01 bis 100.";
      }
      aus.push({
        name: name,
        art: z.art,
        modus: "prozent",
        bp: bp,
        cent: null,
        wann: wann,
        person: person
      });
    } else if (z.modus === "betrag") {
      const cent = ganzCent(z.cent, 1, EINFACH_MAX_CENT);
      if (cent === null || z.bp !== void 0 && z.bp !== null) {
        return "Der Betrag eines Abzugs ist ungueltig.";
      }
      aus.push({
        name: name,
        art: z.art,
        modus: "betrag",
        bp: null,
        cent: cent,
        wann: wann,
        person: person
      });
    } else {
      return "Ein Abzug ist Prozent oder fester Betrag.";
    }
  }
  return aus;
}

export function raumTeil(raum, programm, altProgramm) {
  if (!raum || typeof raum !== "object") {
    return null;
  }
  if (raum.v === 2) {
    return (Array.isArray(raum.programme) ? raum.programme : []).filter(x => x && x.programm === programm)[0] || null;
  }
  return programm === altProgramm ? raum : null;
}

export const KN_SAETZE = {
  commons_kn_tag_abgerechnet: [ 409, "Dieser Tag ist schon abgerechnet.", "Eine Buchung für einen abgerechneten Tag würde nie gezählt.", "Einen Tag nach der letzten Abrechnung wählen." ],
  commons_kn_zeitraum_doppelt: [ 409, "Dieser Zeitraum ist schon abgerechnet.", "Jeder Tag kommt höchstens einmal in eine Abrechnung.", "Die Kassa neu laden." ],
  commons_kn_zukunft: [ 400, "Der letzte Tag liegt in der Zukunft.", "Abgerechnet wird nur, was schon passiert ist.", "Einen Tag bis heute wählen." ],
  commons_kn_programm_passt_nicht: [ 409, "Die Programm-Zahl passt nicht zum Zeitraum.", "Seit du die Zahlen geholt hast, hat sich etwas geändert.", "Die Kassa neu laden; die Zahlen werden neu geholt." ],
  commons_kn_kein_programm: [ 400, "Diese Kassa gehört zu keinem Programm.", "Hier zählen nur Buchungen von Hand.", "Ohne Programm-Zahl abrechnen." ],
  commons_kn_hand_passt_nicht: [ 409, "Die Buchungen haben sich geändert, seit gerechnet wurde.", "Sonst zählte eine Buchung falsch.", "Neu laden und noch einmal abrechnen." ],
  commons_kn_auto_aus: [ 409, "Die monatliche Abrechnung ist nicht eingeschaltet.", "Sie wurde inzwischen ausgeschaltet.", "Die Kassa neu laden." ],
  commons_kn_auto_monat: [ 409, "Die monatliche Abrechnung deckt einen abgelaufenen Kalendermonat.", "Sie rechnet nur ganze, vergangene Monate.", "Für andere Zeiträume von Hand abrechnen." ],
  commons_kn_anteile_nicht_100: [ 400, "Die Anteile ergeben nicht 100 %.", "Verteilt wird nur, wenn jedes Prozent einen Empfänger hat.", "Die Anteile so einstellen, dass sie zusammen 100 ergeben." ],
  commons_kn_anteile_passen_nicht: [ 409, "Die Anteile haben sich geändert, seit gerechnet wurde.", "Sonst bekäme jemand das Falsche.", "Neu laden und noch einmal abrechnen." ],
  commons_kn_posten_passen_nicht: [ 409, "Die Posten haben sich geändert, seit gerechnet wurde.", "Sonst zählte ein Posten falsch.", "Neu laden und noch einmal abrechnen." ],
  commons_kn_summe: [ 409, "Die Summe geht nicht auf. Gespeichert wurde nichts.", "Die Datenbank rechnet jede Abrechnung nach.", "Neu laden und noch einmal abrechnen." ],
  commons_kn_ergebnis_form: [ 400, "Das Ergebnis kam nicht in der vereinbarten Form an.", "Gespeichert wurde nichts.", "Neu laden und noch einmal abrechnen." ],
  commons_kn_archiviert: [ 409, "Diese Kassa ist archiviert.", "Archiviert heißt: nichts wird mehr geändert.", "Der Inhaber kann sie wiederherstellen." ],
  commons_kn_spaeter: [ 409, "Auf dieser Abrechnung baut schon eine spätere auf.", "Verwerfen geht nur bei der neuesten.", "Zuerst die neuere verwerfen." ],
  commons_kn_abrechnung_fest: [ 409, "Eine Abrechnung lässt sich nicht ändern.", "Verwerfen geht nur bei der neuesten.", "Verwerfen und neu abrechnen." ],
  commons_kn_nicht_dabei: [ 400, "Ein Anteil gehört jemandem, der nicht in der Kassa ist.", "Nur Mitglieder bekommen einen Anteil.", "Die Anteile prüfen." ],
  commons_kn_anteile_form: [ 400, "Die Anteile kamen nicht in der vereinbarten Form an.", "Gespeichert wurde nichts.", "Neu laden und noch einmal speichern." ],
  commons_kn_posten_form: [ 400, "Die Posten kamen nicht in der vereinbarten Form an.", "Gespeichert wurde nichts.", "Neu laden und noch einmal speichern." ],
  commons_kn_betrag_form: [ 400, "Der feste Betrag passt so nicht.", "Er wird heute ausgezahlt.", "Die Kasse neu laden." ],
  commons_kn_betrag_heute: [ 409, "Heute ist schon abgerechnet.", "Ein fester Betrag würde sonst nie gegengerechnet.", "Ab morgen auszahlen." ],
  commons_kn_buchung_fest: [ 409, "Diese Buchung gehört zu einer Auszahlung.", "Sie geht nur mit ihr zurück.", "Die Auszahlung verwerfen." ],
  commons_kn_unterschrift_nicht: [ 409, "Unterschreiben geht hier nicht.", "Nur wer in einer gültigen Abrechnung steht, unterschreibt.", "Die Kasse neu laden." ],
  commons_kn_programme_form: [ 400, "Die Programme kamen nicht in der vereinbarten Form an.", "Gespeichert wurde nichts.", "Neu laden und noch einmal speichern." ]
};

export function erstelleKassaEinfach(h) {
  const {db: db, ok: ok, nein: nein} = h;
  const heute = () => h.wienTag(h.jetzt());
  const darfBearbeiten = rolle => rolle === "inhaber" || rolle === "chef";
  function dbFehler(err) {
    const k = String(err && err.message || "");
    const s = Object.prototype.hasOwnProperty.call(KN_SAETZE, k) ? KN_SAETZE[k] : null;
    if (s) {
      return nein(s[0], s[1], s[2], s[3], k);
    }
    if (h.tabelleFehlt(err)) {
      return nein(503, "Die einfache Kassa ist auf dem Server noch nicht eingerichtet.", "Die Datenbank kennt sie noch nicht.", "Der Admin richtet sie ein.", "nicht_eingerichtet");
    }
    return h.STOERUNG();
  }
  async function programmeVon(kassa) {
    const l = h.sicher(await db.from("commons_kn_programme").select("programm, ab").eq("kassa", kassa).order("programm").limit(50)) || [];
    return l.filter(x => h.istProgramm(x.programm)).map(x => ({
      programm: String(x.programm),
      ab: String(x.ab)
    }));
  }
  const spaeter = (a, c) => a > c ? a : c;
  async function lage(k, progs) {
    const neu = h.sicher(await db.from("commons_kn_abrechnungen").select("id, bis, raum").eq("kassa", k.id).eq("status", "gilt").eq("art", "zeitraum").order("bis", {
      ascending: false
    }).limit(40)) || [];
    const alt = (h.sicher(await db.from("commons_kassa_abrechnungen").select("id, stichtag, status").eq("kassa", k.id).neq("status", "verworfen").limit(1e3)) || []).filter(x => h.istTag(x.stichtag));
    alt.sort((x, y) => x.stichtag < y.stichtag ? 1 : x.stichtag > y.stichtag ? -1 : 0);
    const altOffen = alt.some(x => x.status === "entwurf" || x.status === "zur_unterschrift");
    let fest = neu[0] ? neu[0].bis : null;
    let altRaum = null;
    if (alt[0] && (!fest || alt[0].stichtag > fest)) {
      fest = alt[0].stichtag;
      const z = h.sicher(await db.from("commons_kassa_abrechnungen").select("id, stichtag, raum").eq("id", alt[0].id).maybeSingle());
      altRaum = z && z.raum && typeof z.raum === "object" ? {
        id: z.id,
        stichtag: z.stichtag,
        raum: z.raum
      } : null;
    }
    const basisVon = programm => {
      if (altRaum && programm === k.programm) {
        return altRaum;
      }
      for (const z of neu) {
        const teil = raumTeil(z.raum, programm, k.programm || null);
        if (teil) {
          return {
            id: z.id,
            stichtag: z.bis,
            raum: teil
          };
        }
      }
      return null;
    };
    let von;
    if (fest) {
      von = h.tagPlus(fest, 1);
    } else if (!progs.length) {
      von = "2020-01-01";
    } else {
      const erste = h.sicher(await db.from("commons_kn_buchungen").select("tag").eq("kassa", k.id).order("tag", {
        ascending: true
      }).limit(1)) || [];
      von = progs.reduce((m, p) => p.ab < m ? p.ab : m, erste[0] ? String(erste[0].tag) : "9999-12-31");
    }
    return {
      fest: fest,
      altOffen: altOffen,
      von: von,
      basisVon: basisVon
    };
  }
  async function holen(ich, b) {
    const x = await h.kassaMitRolle(b.kassa, ich);
    if (!x) {
      return h.NICHT_DA_KASSA();
    }
    const k = x.k;
    const progs = await programmeVon(k.id);
    const [dabei, anteile, posten, buch, abr, auto, l] = await Promise.all([ h.dabeiVon(k.id), db.from("commons_kn_anteile").select("person, bp").eq("kassa", k.id), db.from("commons_kn_posten").select("id, reihe, name, art, modus, bp, cent, wann, person").eq("kassa", k.id).order("reihe").order("id"), db.from("commons_kn_buchungen").select("id, tag, cent, text, von, am, abrechnung").eq("kassa", k.id).order("tag", {
      ascending: false
    }).limit(1e3), db.from("commons_kn_abrechnungen").select("id, von, bis, art, programm_cent, hand_cent, basis_cent, ergebnis, auto, status, erstellt_von, erstellt_am, verworfen_am").eq("kassa", k.id).order("erstellt_am", {
      ascending: false
    }).limit(60), db.from("commons_kn_auto").select("aktiv").eq("kassa", k.id).maybeSingle(), lage(k, progs) ]);
    const anteilListe = h.sicher(anteile) || [];
    const abrListe = h.sicher(abr) || [];
    const sig = await unterschriftenVon(abrListe.map(a => a.id));
    const ids = [];
    dabei.forEach(d => ids.push(d.person));
    anteilListe.forEach(a => ids.push(a.person));
    abrListe.forEach(a => {
      ids.push(a.erstellt_von);
      ((a.ergebnis || {}).personen || []).forEach(p => ids.push(p.person));
    });
    const nm = await h.namen(ids);
    const bpVon = {};
    anteilListe.forEach(a => {
      bpVon[a.person] = a.bp;
    });
    const alleBuch = h.sicher(buch) || [];
    const offeneBuch = alleBuch.filter(z => !l.fest || z.tag > l.fest);
    const handOffen = offeneBuch.reduce((s, z) => s + Number(z.cent), 0);
    const istInhaber = x.rolle === "inhaber";
    const standFuer = (programm, von) => {
      const basis = l.basisVon(programm);
      const gleich = !!basis && basis.raum && basis.raum.quelle === ich.id;
      return {
        kassa: k.id,
        programm: programm,
        heute: heute(),
        von: von,
        verlust_vortragen: false,
        zeitraum_ab: null,
        vortrag: 0,
        archiviert: !!k.archiviert_am,
        offen: null,
        basis: basis ? {
          id: basis.id,
          stichtag: basis.stichtag,
          quelle_gleich: gleich,
          liste: gleich ? basis.raum.liste : null,
          filter: gleich ? basis.raum.filter || {} : null,
          offene: gleich && Array.isArray(basis.raum.offene) ? basis.raum.offene : []
        } : null
      };
    };
    const programme = progs.map(p => {
      const von = spaeter(l.von, p.ab);
      return {
        programm: p.programm,
        ab: p.ab,
        von: von,
        raum: istInhaber ? standFuer(p.programm, von) : null
      };
    });
    const gilt = abrListe.filter(a => a.status === "gilt" && a.art !== "betrag");
    return ok({
      kassa: {
        id: k.id,
        name: k.name,
        programm: k.programm || null,
        archiviert: !!k.archiviert_am
      },
      rolle: x.rolle,
      darf: darfBearbeiten(x.rolle) && !k.archiviert_am,
      leute: dabei.map(d => ({
        person: d.person,
        name: nm[d.person] ? nm[d.person].name : "Gelöschtes Konto",
        rolle: d.rolle,
        bp: bpVon[d.person] || 0
      })),
      anteile_summe: anteilListe.reduce((s, a) => s + a.bp, 0),
      posten: h.sicher(posten) || [],
      buchungen: offeneBuch.slice(0, 200),
      hand_offen: handOffen,
      programme: programme,
      raum: programme.length === 1 ? programme[0].raum : null,
      abrechnungen: abrListe.map(a => Object.assign({}, a, {
        neueste: a.status === "gilt" && !gilt.some(g => g.id !== a.id && (a.art === "betrag" ? g.bis >= a.bis : g.bis > a.bis)),
        von_name: a.erstellt_von && nm[a.erstellt_von] ? nm[a.erstellt_von].name : null,
        unterschriften: sig[a.id] || []
      })),
      namen: Object.keys(nm).reduce((o, id) => {
        o[id] = nm[id].name;
        return o;
      }, {}),
      fest: l.fest,
      ab: l.fest || progs.length ? l.von : null,
      heute: heute(),
      alt_offen: l.altOffen,
      ich: ich.id,
      auto: !!(h.sicher(auto) || {}).aktiv
    });
  }
  async function unterschriftenVon(ids) {
    const je = {};
    for (let i = 0; i < ids.length; i += 100) {
      const l = h.sicher(await db.from("commons_kn_unterschriften").select("abrechnung, person").in("abrechnung", ids.slice(i, i + 100)).limit(5e3)) || [];
      l.forEach(x => {
        (je[x.abrechnung] = je[x.abrechnung] || []).push(x.person);
      });
    }
    return je;
  }
  async function meins(ich) {
    const m = h.sicher(await db.from("commons_kassa_mitglieder").select("kassa, rolle").eq("person", ich.id).eq("stand", "dabei").limit(200)) || [];
    const ids = m.map(x => x.kassa);
    const leer = {
      kassen: [],
      eintraege: [],
      namen: {},
      ich: ich.id,
      heute: heute()
    };
    if (!ids.length) {
      return ok(leer);
    }
    const [ks, pr, abr] = await Promise.all([ db.from("commons_kassen").select("id, name, programm, archiviert_am, erstellt_am").in("id", ids), db.from("commons_kn_programme").select("kassa, programm").in("kassa", ids).limit(2e3), db.from("commons_kn_abrechnungen").select("id, kassa, von, bis, art, basis_cent, programm_cent, ergebnis, status, erstellt_am").in("kassa", ids).order("erstellt_am", {
      ascending: false
    }).limit(300) ]);
    const kassen = h.sicher(ks) || [], progs = h.sicher(pr) || [], liste = h.sicher(abr) || [];
    const sig = await unterschriftenVon(liste.map(a => a.id));
    const personen = [];
    const eintraege = liste.map(a => {
      const p = (a.ergebnis || {}).personen || [];
      p.forEach(z => personen.push(z.person));
      const mein = p.filter(z => z.person === ich.id)[0];
      return {
        id: a.id,
        kassa: a.kassa,
        von: a.von,
        bis: a.bis,
        art: a.art,
        status: a.status,
        erstellt_am: a.erstellt_am,
        basis_cent: a.basis_cent,
        ergebnis: a.ergebnis,
        mein_cent: mein ? Number(mein.cent) : null,
        unterschrieben: (sig[a.id] || []).indexOf(ich.id) >= 0,
        unterschriften: sig[a.id] || []
      };
    });
    const nm = await h.namen(personen);
    const rolle = {};
    m.forEach(x => {
      rolle[x.kassa] = x.rolle;
    });
    return ok({
      ich: ich.id,
      heute: heute(),
      eintraege: eintraege,
      namen: Object.keys(nm).reduce((o, id) => {
        o[id] = nm[id].name;
        return o;
      }, {}),
      kassen: kassen.sort((a, c) => String(a.erstellt_am) < String(c.erstellt_am) ? -1 : 1).map(k => ({
        id: k.id,
        name: k.name,
        archiviert: !!k.archiviert_am,
        rolle: rolle[k.id],
        programme: progs.filter(x => x.kassa === k.id).map(x => x.programm)
      }))
    });
  }
  async function unterschreiben(ich, b) {
    if (typeof b.abrechnung !== "string" || !UUID.test(b.abrechnung)) {
      return h.FORM("Die Abrechnung fehlt.");
    }
    const a = h.sicher(await db.from("commons_kn_abrechnungen").select("id, kassa, status, ergebnis").eq("id", b.abrechnung.toLowerCase()).maybeSingle());
    const x = a ? await h.kassaMitRolle(a.kassa, ich) : null;
    if (!a || !x) {
      return h.NICHT_DA_KASSA();
    }
    if (a.status !== "gilt" || !((a.ergebnis || {}).personen || []).some(p => p.person === ich.id)) {
      return nein(409, "Hier ist für dich nichts zu unterschreiben.", "Die Abrechnung gilt nicht mehr oder du stehst nicht darin.", "Die Kasse neu laden.", "nichts");
    }
    if (await h.gebremst("kn-sig:" + ich.id, 120, 3600)) {
      return h.ZU_VIELE("Unterschriften");
    }
    const r = await db.from("commons_kn_unterschriften").insert({
      abrechnung: a.id,
      person: ich.id
    });
    if (r.error && String(r.error.code || "") !== "23505") {
      return dbFehler(r.error);
    }
    if (!r.error) {
      await h.verlauf(a.kassa, null, "geaendert", ich.id, null, {
        einfach: "unterschrift"
      });
    }
    return ok({
      ok: true
    });
  }
  async function programmeSetzen(ich, b) {
    const s = await schreiben(ich, b, "Programme verbinden", true);
    if (s.stop) {
      return s.stop;
    }
    const roh = b.programme;
    if (!Array.isArray(roh) || roh.length > 12) {
      return h.FORM("Die Programme fehlen.");
    }
    const liste = [];
    for (const z of roh) {
      if (!z || !h.istProgramm(z.programm) || !h.istTag(z.ab) || z.ab > heute() || z.ab < "2020-01-01" || liste.some(x => x.programm === z.programm)) {
        return h.FORM("Jedes Programm einmal, mit einem ersten Tag bis heute.");
      }
      liste.push({
        programm: z.programm,
        ab: z.ab
      });
    }
    const r = await db.rpc("commons_kn_programme_setzen", {
      p_kassa: s.x.k.id,
      p_liste: liste
    });
    if (r.error) {
      return dbFehler(r.error);
    }
    await h.verlauf(s.x.k.id, null, "geaendert", ich.id, null, {
      einfach: "programme"
    });
    return ok({
      ok: true
    });
  }
  async function schreiben(ich, b, was, nurInhaber = false) {
    const x = await h.kassaMitRolle(b.kassa, ich);
    if (!x) {
      return {
        stop: h.NICHT_DA_KASSA()
      };
    }
    if (nurInhaber ? x.rolle !== "inhaber" : !darfBearbeiten(x.rolle)) {
      return {
        stop: nurInhaber ? h.NUR_INHABER(was) : h.NUR_CHEFS(was)
      };
    }
    if (x.k.archiviert_am) {
      return {
        stop: h.ARCHIVIERT()
      };
    }
    if (await h.gebremst("kn:" + ich.id, 120, 3600)) {
      return {
        stop: h.ZU_VIELE("Änderungen")
      };
    }
    return {
      x: x
    };
  }
  async function anteileSetzen(ich, b) {
    const s = await schreiben(ich, b, "Anteile ändern");
    if (s.stop) {
      return s.stop;
    }
    const a = anteileEingabe(b.anteile);
    if (typeof a === "string") {
      return h.FORM(a);
    }
    const r = await db.rpc("commons_kn_anteile_setzen", {
      p_kassa: s.x.k.id,
      p_liste: a
    });
    if (r.error) {
      return dbFehler(r.error);
    }
    await h.verlauf(s.x.k.id, null, "geaendert", ich.id, null, {
      einfach: "anteile"
    });
    return ok({
      ok: true
    });
  }
  async function postenSetzen(ich, b) {
    const s = await schreiben(ich, b, "Posten ändern");
    if (s.stop) {
      return s.stop;
    }
    const p = postenEingabe(b.posten);
    if (typeof p === "string") {
      return h.FORM(p);
    }
    const r = await db.rpc("commons_kn_posten_setzen", {
      p_kassa: s.x.k.id,
      p_liste: p
    });
    if (r.error) {
      return dbFehler(r.error);
    }
    await h.verlauf(s.x.k.id, null, "geaendert", ich.id, null, {
      einfach: "posten"
    });
    return ok({
      ok: true
    });
  }
  async function buchungNeu(ich, b) {
    const s = await schreiben(ich, b, "Buchungen eintragen");
    if (s.stop) {
      return s.stop;
    }
    const text = typeof b.text === "string" ? b.text.normalize("NFC").trim() : "";
    const cent = ganzCent(b.cent, -EINFACH_MAX_CENT, EINFACH_MAX_CENT);
    if (!h.istTag(b.tag) || b.tag > heute() || cent === null || cent === 0 || text.length > 80 || UNSICHTBAR.test(text)) {
      return h.FORM("Tag (bis heute), Betrag (nicht 0) und Text (bis 80 Zeichen) müssen stimmen.");
    }
    const r = await db.from("commons_kn_buchungen").insert({
      kassa: s.x.k.id,
      tag: b.tag,
      cent: cent,
      text: text,
      von: ich.id
    }).select("id").maybeSingle();
    if (r.error) {
      return dbFehler(r.error);
    }
    await h.verlauf(s.x.k.id, null, "geaendert", ich.id, null, {
      einfach: "buchung",
      cent: cent
    });
    return ok({
      ok: true,
      id: r.data ? r.data.id : null
    });
  }
  async function buchungWeg(ich, b) {
    const s = await schreiben(ich, b, "Buchungen löschen");
    if (s.stop) {
      return s.stop;
    }
    if (typeof b.id !== "string" || !UUID.test(b.id)) {
      return h.FORM("Die Buchung fehlt.");
    }
    const r = await db.from("commons_kn_buchungen").delete().eq("id", b.id.toLowerCase()).eq("kassa", s.x.k.id).select("id").maybeSingle();
    if (r.error) {
      return dbFehler(r.error);
    }
    if (!r.data) {
      return h.nein(404, "Diese Buchung gibt es nicht mehr.", "Sie wurde schon entfernt.", "Die Kassa neu laden.", "nicht_da");
    }
    await h.verlauf(s.x.k.id, null, "geaendert", ich.id, null, {
      einfach: "buchung_weg"
    });
    return ok({
      ok: true
    });
  }
  async function autoSetzen(ich, b) {
    const s = await schreiben(ich, b, "Die monatliche Abrechnung einstellen", true);
    if (s.stop) {
      return s.stop;
    }
    if (typeof b.aktiv !== "boolean") {
      return h.FORM("An oder aus.");
    }
    const r = await db.from("commons_kn_auto").upsert({
      kassa: s.x.k.id,
      aktiv: b.aktiv,
      geaendert_von: ich.id,
      geaendert_am: new Date(h.jetzt()).toISOString()
    }, {
      onConflict: "kassa"
    });
    if (r.error) {
      return dbFehler(r.error);
    }
    await h.verlauf(s.x.k.id, null, "geaendert", ich.id, null, {
      einfach: "auto",
      aktiv: b.aktiv
    });
    return ok({
      ok: true,
      auto: b.aktiv
    });
  }
  async function abrechnen(ich, b) {
    const x0 = await h.kassaMitRolle(b.kassa, ich);
    if (!x0) {
      return h.NICHT_DA_KASSA();
    }
    const progs = await programmeVon(x0.k.id);
    const betrag = b.art === "betrag";
    const raume = b.raume && typeof b.raume === "object" && !Array.isArray(b.raume) ? b.raume : b.raum && typeof b.raum === "object" && !Array.isArray(b.raum) && progs.length === 1 ? {
      [progs[0].programm]: b.raum
    } : null;
    const alteForm = !b.raume && !!b.raum;
    const erste = raume ? Object.values(raume)[0] : null;
    const bisRoh = erste ? erste.stichtag : b.bis;
    const aktiv = betrag ? [] : progs.filter(p => typeof bisRoh !== "string" || p.ab <= bisRoh);
    const s = await schreiben(ich, b, "Abrechnen", aktiv.length > 0);
    if (s.stop) {
      return s.stop;
    }
    const k = s.x.k;
    const L = await lage(k, progs);
    if (L.altOffen) {
      return nein(409, "Eine alte Abrechnung dieser Kassa ist noch nicht abgeschlossen.", "Der nächste Zeitraum beginnt erst, wenn sie abgeschlossen oder verworfen ist. Sonst zählte Geld doppelt.", "Die alte Abrechnung zuerst abschließen oder verwerfen.", "alt_offen");
    }
    if (b.auto !== void 0 && typeof b.auto !== "boolean") {
      return h.FORM("auto ist ja oder nein.");
    }
    let von;
    let bis;
    let programmCent = 0;
    let raum = null;
    let hand = 0;
    if (betrag) {
      const cent = ganzCent(b.cent, 1, EINFACH_MAX_CENT);
      if (cent === null) {
        return h.FORM("Der Betrag muss größer als null sein.");
      }
      von = bis = heute();
      if (L.fest && L.fest >= bis) {
        return nein(409, "Heute ist schon abgerechnet.", "Ein fester Betrag wird gegen den offenen Stand gerechnet; heute gibt es keinen mehr.", "Ab morgen auszahlen.", "commons_kn_betrag_heute");
      }
      hand = cent;
    } else {
      if (!h.istTag(bisRoh) || bisRoh > heute()) {
        return h.FORM("Bis ist ein Tag bis heute.");
      }
      bis = bisRoh;
      if (aktiv.length) {
        if (!raume || Object.keys(raume).some(p => !aktiv.some(a => a.programm === p))) {
          return h.FORM("Die Programm-Zahlen fehlen oder passen nicht zur Kasse.");
        }
        von = alteForm && h.istTag(erste && erste.von) ? erste.von : L.von;
        const teile = [];
        for (const p of aktiv) {
          const roh = raume[p.programm] && typeof raume[p.programm] === "object" ? Object.assign({}, raume[p.programm]) : null;
          if (!roh) {
            return h.FORM("Die Zahlen von " + p.programm + " fehlen.");
          }
          delete roh.kassa;
          delete roh.aktion;
          delete roh.regel_monat;
          delete roh.gleich_freigeben;
          delete roh.aufteilung;
          const vonP = spaeter(L.von, p.ab);
          if (roh.stichtag !== bis || !alteForm && roh.von !== vonP) {
            return nein(409, "Die Programm-Zahlen passen nicht zum Zeitraum.", "Seit du sie geholt hast, hat sich etwas geändert.", "Die Kasse neu laden.", "raum_veraltet");
          }
          const g = h.raumBauen(roh, {
            quelle: ich.id,
            programm: p.programm,
            basis: L.basisVon(p.programm),
            von: vonP,
            vortragen: false,
            heute: heute()
          });
          if (!g.ok) {
            return nein(g.status, g.satz, g.warum, g.tun, g.code);
          }
          teile.push(Object.assign({}, g.raum, {
            programm: p.programm
          }));
          programmCent += Number(g.raum.ergebnis);
        }
        raum = {
          v: 2,
          programme: teile
        };
      } else {
        if (!h.istTag(b.von)) {
          return h.FORM("Von und bis sind Tage.");
        }
        von = b.von;
      }
      if (von < L.von || bis < von) {
        return nein(400, "Der Zeitraum passt nicht.", "Er beginnt frühestens am " + L.von + " und endet nicht vor dem Beginn.", "Andere Tage wählen.", "zeitraum");
      }
      const buch = h.sicher(await db.from("commons_kn_buchungen").select("cent").eq("kassa", k.id).gte("tag", von).lte("tag", bis).limit(5e3)) || [];
      hand = buch.reduce((sum, z) => sum + Number(z.cent), 0);
    }
    const [an, po] = await Promise.all([ db.from("commons_kn_anteile").select("person, bp").eq("kassa", k.id), db.from("commons_kn_posten").select("id, name, art, modus, bp, cent, wann, person").eq("kassa", k.id).order("reihe").order("id") ]);
    const basis = programmCent + hand;
    const rech = einfachRechnen(basis, h.sicher(po) || [], h.sicher(an) || []);
    if (!rech.ok) {
      return nein(rech.code === "nichts_zu_verteilen" ? 409 : 400, rech.satz, rech.warum, rech.tun, rech.code);
    }
    const ins = await db.from("commons_kn_abrechnungen").insert({
      kassa: k.id,
      von: von,
      bis: bis,
      raum: raum,
      programm_cent: programmCent,
      hand_cent: hand,
      basis_cent: basis,
      art: betrag ? "betrag" : "zeitraum",
      ergebnis: rech.ergebnis,
      auto: !betrag && b.auto === true,
      erstellt_von: ich.id
    }).select("id, von, bis").maybeSingle();
    if (ins.error) {
      return dbFehler(ins.error);
    }
    await h.verlauf(k.id, null, "abrechnung", ich.id, null, {
      einfach: true,
      von: von,
      bis: bis,
      basis: basis
    });
    for (const p of rech.ergebnis.personen) {
      if (p.person === ich.id || !h.melden) {
        continue;
      }
      try {
        await h.melden(p.person, k.id, k.name, "Neue Abrechnung: bitte deinen Anteil unterschreiben.");
      } catch (_e) {}
    }
    return ok({
      abrechnung: ins.data,
      ergebnis: rech.ergebnis
    });
  }
  async function verwerfen(ich, b) {
    const s = await schreiben(ich, b, "Abrechnungen verwerfen");
    if (s.stop) {
      return s.stop;
    }
    if (typeof b.abrechnung !== "string" || !UUID.test(b.abrechnung)) {
      return h.FORM("Die Abrechnung fehlt.");
    }
    const r = await db.from("commons_kn_abrechnungen").update({
      status: "verworfen",
      verworfen_am: new Date(h.jetzt()).toISOString()
    }).eq("id", b.abrechnung.toLowerCase()).eq("kassa", s.x.k.id).eq("status", "gilt").select("id").maybeSingle();
    if (r.error) {
      return dbFehler(r.error);
    }
    if (!r.data) {
      return nein(404, "Diese Abrechnung gibt es nicht oder sie gilt nicht mehr.", "Sie wurde schon verworfen.", "Die Kassa neu laden.", "nicht_da");
    }
    await h.verlauf(s.x.k.id, null, "verworfen", ich.id, null, {
      einfach: true
    });
    return ok({
      ok: true
    });
  }
  const aktionen = {
    kassa_n_holen: holen,
    kassa_n_anteile: anteileSetzen,
    kassa_n_posten: postenSetzen,
    kassa_n_buchung_neu: buchungNeu,
    kassa_n_buchung_weg: buchungWeg,
    kassa_n_auto: autoSetzen,
    kassa_n_abrechnen: abrechnen,
    kassa_n_verwerfen: verwerfen,
    kassa_n_programme: programmeSetzen,
    kassa_n_unterschreiben: unterschreiben,
    kassa_n_meins: meins
  };
  async function ausfuehren(ich, aktion, body) {
    const f = Object.prototype.hasOwnProperty.call(aktionen, aktion) ? aktionen[aktion] : null;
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
      return await f(ichKlein, b);
    } catch (e) {
      if (e && e.db && h.tabelleFehlt(e.db)) {
        return dbFehler(e.db);
      }
      return h.STOERUNG();
    }
  }
  return {
    aktionen: aktionen,
    ausfuehren: ausfuehren
  };
}

export const EINFACH_LESEND = [ "kassa_n_holen", "kassa_n_meins" ];
