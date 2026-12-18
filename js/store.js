"use strict";

var Store = function() {
  var KEY = "commons.state.v1";
  var PROGRAMS = {
    "receipt-capture": {
      name: "Receipt Capture",
      short: "KE",
      color: "#4ade80",
      unit: "Scheine",
      art: "buchungen"
    },
    "ledger-board": {
      name: "Ledger Board",
      short: "KT",
      color: "#2dd4bf",
      unit: "Einträge",
      art: "tage"
    }
  };
  var PROGRAM_IDS = Object.keys(PROGRAMS);
  var ENTFERNT = [ "immo-check" ];
  function entfernt(id) {
    return ENTFERNT.indexOf(String(id || "")) >= 0;
  }
  var PAUSE_SCHL = "commons_pause";
  function pausiertListe() {
    try {
      var l = JSON.parse(window.localStorage.getItem(PAUSE_SCHL) || "[]");
      return Array.isArray(l) ? l.filter(function(x) {
        return typeof x === "string";
      }) : [];
    } catch (e) {
      return [];
    }
  }
  function pausiert(id) {
    return pausiertListe().indexOf(String(id || "")) >= 0;
  }
  function pauseSetzen(id, an) {
    var l = pausiertListe().filter(function(x) {
      return x !== String(id);
    });
    if (an) {
      l.push(String(id));
    }
    try {
      if (l.length) {
        window.localStorage.setItem(PAUSE_SCHL, JSON.stringify(l));
      } else {
        window.localStorage.removeItem(PAUSE_SCHL);
      }
    } catch (e) {}
    try {
      window.dispatchEvent(new Event("commons-pause"));
    } catch (e2) {}
  }
  function sichereFarbe(f) {
    return /^#[0-9a-fA-F]{6}$/.test(String(f || "")) ? f : "#7dd3fc";
  }
  function setProgramme(liste) {
    if (!Array.isArray(liste) || !liste.length) {
      return;
    }
    var neu = {};
    var ids = [];
    for (var i = 0; i < liste.length; i++) {
      var p = liste[i];
      if (!p || !p.id) {
        continue;
      }
      neu[p.id] = {
        name: String(p.name || p.id),
        short: /^[A-Za-z0-9]{1,3}$/.test(String(p.kurz || "")) ? p.kurz : String(p.name || "?").slice(0, 2).toUpperCase(),
        color: sichereFarbe(p.farbe),
        unit: String(p.einheit || "Einträge"),
        art: [ "buchungen", "tage", "termine", "allgemein" ].indexOf(p.art) >= 0 ? p.art : "allgemein",
        eingebaut: !!p.eingebaut,
        url: p.url || "",
        koppelbar: !!p.koppelbar
      };
      ids.push(p.id);
    }
    if (!ids.length) {
      return;
    }
    PROGRAMS = neu;
    PROGRAM_IDS = ids;
  }
  function prog(id) {
    return PROGRAMS[id] || {
      name: String(id || "Projekt"),
      short: "?",
      color: "#7dd3fc",
      unit: "Einträge",
      art: "allgemein"
    };
  }
  var live = {};
  var liveStand = {};
  function setLive(programId, eintraege, fehler) {
    if (!programId) {
      return;
    }
    if (fehler) {
      liveStand[programId] = fehler;
      delete live[programId];
      return;
    }
    live[programId] = Array.isArray(eintraege) ? eintraege : [];
    liveStand[programId] = "da";
  }
  function standVon(programId) {
    return liveStand[programId] || null;
  }
  function hatLive(programId) {
    return !!live[programId];
  }
  function liveLeeren() {
    live = {};
    liveStand = {};
  }
  function defaultState() {
    return {
      version: 1,
      profile: {
        name: ""
      },
      settings: {},
      entries: [],
      connections: {
        "receipt-capture": {
          url: "",
          key: ""
        },
        "ledger-board": {
          url: "",
          key: ""
        }
      },
      mail: {
        account: null
      }
    };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.version === 1 && Array.isArray(s.entries)) {
          if (!s.connections) {
            s.connections = defaultState().connections;
          }
          if (!s.mail) {
            s.mail = {
              account: null
            };
          }
          if (!s.profile) {
            s.profile = {
              name: ""
            };
          }
          if (!s.settings) {
            s.settings = {};
          }
          if (s.entries.length) {
            s.entries = s.entries.filter(function(e) {
              return !e.demo;
            });
          }
          delete s.settings.demo;
          return s;
        }
      }
    } catch (e) {}
    return defaultState();
  }
  var state = load();
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }
  var sichtbar = true;
  function setSichtbar(b) {
    sichtbar = !!b;
  }
  function entries(filter) {
    if (!sichtbar) {
      return [];
    }
    if (filter) {
      if (live[filter]) {
        return live[filter];
      }
      return state.entries.filter(function(e) {
        return e.program === filter;
      });
    }
    var out = state.entries.filter(function(e) {
      return !live[e.program];
    });
    var ids = Object.keys(live);
    for (var i = 0; i < ids.length; i++) {
      out = out.concat(live[ids[i]]);
    }
    return out;
  }
  function forMonth(y, m, filter) {
    var k = y + "-" + String(m + 1).padStart(2, "0");
    return entries(filter).filter(function(e) {
      return e.date.slice(0, 7) === k;
    });
  }
  function totals(list) {
    var profit = 0, stake = 0, open = 0, won = 0, lost = 0;
    var stakeAbgerechnet = 0, stakeOffen = 0;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var s = e.stake || 0;
      stake += s;
      if (e.status === "open") {
        open += 1;
        stakeOffen += s;
      } else if (e.status === "won") {
        profit += e.profit;
        won += 1;
        stakeAbgerechnet += s;
      } else if (e.status === "lost") {
        profit += e.profit;
        lost += 1;
        stakeAbgerechnet += s;
      }
    }
    var roi = stakeAbgerechnet > 0 ? profit / stakeAbgerechnet * 100 : 0;
    return {
      profit: profit,
      stake: stake,
      open: open,
      won: won,
      lost: lost,
      roi: roi,
      stakeAbgerechnet: stakeAbgerechnet,
      stakeOffen: stakeOffen,
      count: list.length
    };
  }
  function dayMap(y, m, filter) {
    var map = {};
    var list = forMonth(y, m, filter);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var d = parseInt(e.date.slice(8), 10);
      if (!map[d]) {
        map[d] = {
          profit: 0,
          count: 0,
          open: 0,
          settled: 0,
          offenBetrag: 0,
          zeit: null
        };
      }
      map[d].count += 1;
      if (e.status === "open") {
        map[d].open += 1;
        map[d].offenBetrag += Number(e.stake) || 0;
      } else if (e.status === "termin") {
        map[d].termine = (map[d].termine || 0) + 1;
      } else if (e.status === "won" || e.status === "lost") {
        map[d].profit += e.profit;
        map[d].settled += 1;
      }
      if (e.time && /^\d{2}:\d{2}$/.test(e.time) && (e.status === "open" || e.status === "termin")) {
        if (!map[d].zeit || e.time < map[d].zeit) {
          map[d].zeit = e.time;
        }
      }
    }
    return map;
  }
  function cumulative(y, m, filter) {
    var dm = dayMap(y, m, filter);
    var days = new Date(y, m + 1, 0).getDate();
    var today = new Date;
    var last = days;
    if (y === today.getFullYear() && m === today.getMonth()) {
      last = today.getDate();
    }
    var out = [];
    var acc = 0;
    for (var d = 1; d <= last; d++) {
      if (dm[d]) {
        acc += dm[d].profit;
      }
      out.push(acc);
    }
    return out;
  }
  function cumulativeRange(days, filter) {
    var now = new Date;
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
    var list = entries(filter).filter(function(e2) {
      return e2.status === "won" || e2.status === "lost";
    });
    var map = {};
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      map[e.date] = (map[e.date] || 0) + e.profit;
    }
    var out = [];
    var acc = 0;
    for (var j = 0; j < days; j++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + j);
      var key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      acc += map[key] || 0;
      out.push(acc);
    }
    return out;
  }
  function monthlySeries(n, filter) {
    var now = new Date;
    var out = [];
    for (var i = n - 1; i >= 0; i--) {
      var dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      var t = totals(forMonth(dt.getFullYear(), dt.getMonth(), filter));
      out.push({
        y: dt.getFullYear(),
        m: dt.getMonth(),
        value: t.profit
      });
    }
    return out;
  }
  function byProgram(y, m) {
    var out = [];
    for (var i = 0; i < PROGRAM_IDS.length; i++) {
      var id = PROGRAM_IDS[i];
      var t = y == null ? totals(entries(id)) : totals(forMonth(y, m, id));
      var pd = prog(id);
      out.push({
        id: id,
        name: pd.name,
        color: pd.color,
        art: pd.art,
        profit: t.profit,
        count: t.count,
        open: t.open
      });
    }
    return out;
  }
  function termine(filter, max) {
    var heute = new Date;
    var key = heute.getFullYear() + "-" + String(heute.getMonth() + 1).padStart(2, "0") + "-" + String(heute.getDate()).padStart(2, "0");
    var list = entries(filter).filter(function(e) {
      return e.status === "termin" && e.date >= key;
    });
    list.sort(function(a, b) {
      return a.date.localeCompare(b.date);
    });
    return max ? list.slice(0, max) : list;
  }
  function exportJson() {
    return JSON.stringify(state, null, 2);
  }
  function importJson(text) {
    var s = JSON.parse(text);
    if (!s || s.version !== 1 || !Array.isArray(s.entries)) {
      throw new Error("Ungültiges Format");
    }
    if (!s.connections) {
      s.connections = defaultState().connections;
    }
    if (!s.mail) {
      s.mail = {
        account: null
      };
    }
    if (!s.profile) {
      s.profile = {
        name: ""
      };
    }
    if (!s.settings) {
      s.settings = {};
    }
    if (Array.isArray(s.entries)) {
      s.entries = s.entries.filter(function(e) {
        return !e.demo;
      });
    }
    state = s;
    save();
  }
  return {
    get PROGRAMS() {
      return PROGRAMS;
    },
    get PROGRAM_IDS() {
      return PROGRAM_IDS;
    },
    prog: prog,
    setProgramme: setProgramme,
    entfernt: entfernt,
    pausiert: pausiert,
    pauseSetzen: pauseSetzen,
    setLive: setLive,
    standVon: standVon,
    hatLive: hatLive,
    liveLeeren: liveLeeren,
    get state() {
      return state;
    },
    save: save,
    setSichtbar: setSichtbar,
    entries: entries,
    forMonth: forMonth,
    totals: totals,
    dayMap: dayMap,
    cumulative: cumulative,
    cumulativeRange: cumulativeRange,
    monthlySeries: monthlySeries,
    byProgram: byProgram,
    termine: termine,
    exportJson: exportJson,
    importJson: importJson
  };
}();
