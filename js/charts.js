"use strict";

var Charts = function() {
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function(c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    });
  }
  var ALT_PX = {
    ax: 13,
    wert: 10.5,
    wert2: 9.5
  };
  function designNeu() {
    return typeof document !== "undefined" && document.documentElement.getAttribute("data-design") === "neu";
  }
  var fussMerk = {
    k: "",
    px: 13
  };
  function fussPx() {
    var html = document.documentElement;
    var k = (html.getAttribute("data-schrift") || "") + "|" + getComputedStyle(html).fontSize + "|" + (window.innerWidth >= 900 ? "r" : "h");
    if (k === fussMerk.k) {
      return fussMerk.px;
    }
    var p = document.createElement("span");
    p.className = "n-fuss";
    p.setAttribute("aria-hidden", "true");
    p.textContent = "0";
    p.style.position = "absolute";
    p.style.visibility = "hidden";
    html.appendChild(p);
    var px = parseFloat(getComputedStyle(p).fontSize) || 13;
    html.removeChild(p);
    fussMerk = {
      k: k,
      px: px
    };
    return px;
  }
  function skalaMessen(svg) {
    var vb = svg.viewBox && svg.viewBox.baseVal, bw = svg.clientWidth, bh = svg.clientHeight;
    if (!vb || !vb.width || !bw) {
      return null;
    }
    var s = vb.width / bw;
    if (vb.height && bh) {
      s = Math.max(s, vb.height / bh);
    }
    return s;
  }
  function skalaSchreiben(svg, s) {
    if (s === null) {
      return;
    }
    var t = s.toFixed(3);
    if (svg.style.getPropertyValue("--n-skala") !== t) {
      svg.style.setProperty("--n-skala", t);
    }
  }
  function breitenFaktor(art, skala) {
    return designNeu() ? fussPx() * (skala || 1) / ALT_PX[art] : 1;
  }
  var DIAGRAMM_SVG = "svg[viewBox].chart-area, svg[viewBox].chart-saeulen, svg[viewBox].chart-bars, svg[viewBox].chart-donut, svg[viewBox].qb-bild";
  var bekannt = typeof WeakSet === "function" ? new WeakSet : null;
  var beobachtet = typeof WeakSet === "function" ? new WeakSet : null;
  var breiten = typeof WeakMap === "function" ? new WeakMap : null;
  var neuUhren = typeof WeakMap === "function" ? new WeakMap : null;
  var zeichnenAussen = null;
  var groessenWache = typeof ResizeObserver === "function" && bekannt && breiten ? new ResizeObserver(function(eintraege) {
    if (!designNeu()) {
      return;
    }
    var gelesen = [];
    for (var i = 0; i < eintraege.length; i++) {
      var el = eintraege[i].target;
      if (!el.isConnected) {
        continue;
      }
      var istSvg = !!(el.tagName && el.tagName.toLowerCase() === "svg");
      var bilder = istSvg ? [ el ] : el.querySelectorAll(DIAGRAMM_SVG);
      var skalen = [];
      for (var j = 0; j < bilder.length; j++) {
        skalen.push([ bilder[j], skalaMessen(bilder[j]) ]);
      }
      gelesen.push({
        el: el,
        istSvg: istSvg,
        skalen: skalen,
        w: istSvg ? 0 : Math.round(el.clientWidth)
      });
    }
    for (var k = 0; k < gelesen.length; k++) {
      var g = gelesen[k];
      for (var n = 0; n < g.skalen.length; n++) {
        skalaSchreiben(g.skalen[n][0], g.skalen[n][1]);
      }
      if (g.istSvg) {
        continue;
      }
      var box = g.el.closest ? g.el.closest('.chart-zoom[data-art="baender"]') : null;
      var alt = breiten.get(g.el);
      breiten.set(g.el, g.w);
      if (!box || alt === void 0 || Math.abs(alt - g.w) <= 1 || !g.el.firstChild || !zeichnenAussen) {
        continue;
      }
      (function(b) {
        clearTimeout(neuUhren.get(b));
        neuUhren.set(b, setTimeout(function() {
          if (b.isConnected && designNeu()) {
            zeichnenAussen(b);
          }
        }, 200));
      })(box);
    }
  }) : null;
  function skalenIn(wurzel) {
    if (!wurzel || !wurzel.querySelectorAll) {
      return;
    }
    var neu = designNeu();
    var bilder = wurzel.querySelectorAll(DIAGRAMM_SVG);
    var neue = [];
    for (var i = 0; i < bilder.length; i++) {
      var svg = bilder[i];
      if (!neu) {
        if (bekannt) {
          bekannt.delete(svg);
        }
        if (svg.style.getPropertyValue("--n-skala")) {
          svg.style.removeProperty("--n-skala");
        }
        continue;
      }
      if (bekannt && bekannt.has(svg)) {
        continue;
      }
      if (bekannt) {
        bekannt.add(svg);
      }
      neue.push(svg);
    }
    var gelesen = [];
    for (var j = 0; j < neue.length; j++) {
      var ziel = groessenWache ? neue[j].closest && neue[j].closest(".chart-bild") || neue[j] : null;
      gelesen.push({
        svg: neue[j],
        s: skalaMessen(neue[j]),
        ziel: ziel,
        zielW: ziel && ziel !== neue[j] && !beobachtet.has(ziel) ? Math.round(ziel.clientWidth) : 0
      });
    }
    for (var k = 0; k < gelesen.length; k++) {
      var g = gelesen[k];
      skalaSchreiben(g.svg, g.s);
      if (!g.ziel || beobachtet.has(g.ziel)) {
        continue;
      }
      beobachtet.add(g.ziel);
      if (g.ziel !== g.svg) {
        breiten.set(g.ziel, g.zielW);
      }
      groessenWache.observe(g.ziel);
    }
  }
  function ansage(name, texte, werte) {
    var n = Math.min(texte ? texte.length : 0, werte ? werte.length : Infinity);
    if (!n || !isFinite(n)) {
      return name;
    }
    var t = function(i2) {
      return String(texte[i2] == null ? "" : texte[i2]).replace(/\s+/g, " ").trim().slice(0, 140);
    };
    var s = name + ", " + n + (n === 1 ? " Wert" : " Werte") + ". Erster: " + t(0) + (n > 1 ? ". Letzter: " + t(n - 1) : "");
    if (werte && n > 2) {
      var hi = 0, lo = 0;
      for (var i = 1; i < n; i++) {
        if (Number(werte[i]) > Number(werte[hi])) {
          hi = i;
        }
        if (Number(werte[i]) < Number(werte[lo])) {
          lo = i;
        }
      }
      s += ". Höchster: " + t(hi) + ". Tiefster: " + t(lo);
    }
    return s + ".";
  }
  function netterSchritt(spanne, zielAnzahl) {
    if (!(spanne > 0)) {
      return 1;
    }
    var roh = spanne / Math.max(1, zielAnzahl);
    var groesse = Math.pow(10, Math.floor(Math.log(roh) / Math.LN10));
    var rest = roh / groesse;
    var f = rest >= 5 ? 5 : rest >= 2.5 ? 2.5 : rest >= 2 ? 2 : 1;
    return f * groesse;
  }
  function achsenZahl(v, schritt) {
    var neg = v < 0;
    var a = Math.abs(v);
    var t;
    if (a >= 1e6) {
      t = (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(".", ",") + " Mio";
    } else if (a >= 1e5) {
      t = String(Math.round(a / 1e3)) + " Tsd";
    } else if (a >= 1e3 && (!schritt || schritt >= 100) && window.Darstellung && Darstellung.wert("achsen") === "kurz") {
      var st = !schritt || schritt % 1e3 === 0 ? 0 : schritt % 100 === 0 ? 1 : 2;
      t = (a / 1e3).toFixed(st).replace(".", ",") + " Tsd";
    } else if (schritt && schritt < 1) {
      var stellen = Math.min(2, Math.max(1, Math.ceil(-Math.log(schritt) / Math.LN10)));
      t = a.toFixed(stellen).replace(".", ",");
    } else {
      var z = String(Math.round(a));
      t = "";
      for (var i = 0; i < z.length; i++) {
        if (i > 0 && (z.length - i) % 3 === 0) {
          t += ".";
        }
        t += z.charAt(i);
      }
    }
    return (neg ? "-" : "") + t;
  }
  function gitter(tief, hoch, Y, xVon, xBis, einheit) {
    if (!(hoch > tief)) {
      return "";
    }
    var schritt = netterSchritt(hoch - tief, 4);
    if (einheit === "Anzahl" && schritt % 1 !== 0) {
      schritt = Math.max(1, Math.ceil(schritt));
    }
    var start = Math.ceil(tief / schritt) * schritt;
    var out = "";
    var gesehen = {};
    for (var v = start; v <= hoch + schritt * .001; v += schritt) {
      var w = Math.abs(v) < schritt * 1e-4 ? 0 : v;
      var k = w.toFixed(6);
      if (gesehen[k]) {
        continue;
      }
      gesehen[k] = true;
      var y = Y(w);
      var null_ = w === 0;
      out += '<line x1="' + xVon + '" y1="' + y.toFixed(1) + '" x2="' + xBis + '" y2="' + y.toFixed(1) + '" stroke="' + (null_ ? "rgba(255,255,255,0.30)" : "rgba(255,255,255,0.08)") + '"' + (null_ ? ' stroke-dasharray="3 5"' : "") + "/>";
      out += '<text x="' + (xVon - 7) + '" y="' + (y + 3.5).toFixed(1) + '" class="ax ax-wert' + (null_ ? " ax-null" : "") + '" text-anchor="end">' + esc(achsenZahl(w, schritt)) + "</text>";
    }
    if (einheit) {
      out += '<text x="' + (xVon - 7) + '" y="11" class="ax ax-einheit" text-anchor="end">' + esc(einheit) + "</text>";
    }
    return out;
  }
  function zeigtMarke(i, n) {
    if (n <= 7) {
      return true;
    }
    return i === 0 || i === Math.floor((n - 1) / 2) || i === n - 1;
  }
  function lineTo(points) {
    var d = "M " + points[0][0].toFixed(1) + " " + points[0][1].toFixed(1);
    for (var i = 1; i < points.length; i++) {
      d += " L " + points[i][0].toFixed(1) + " " + points[i][1].toFixed(1);
    }
    return d;
  }
  function smooth(points) {
    if (points.length < 3) {
      return lineTo(points);
    }
    var d = "M " + points[0][0].toFixed(1) + " " + points[0][1].toFixed(1);
    for (var i = 0; i < points.length - 1; i++) {
      var p0 = points[Math.max(0, i - 1)];
      var p1 = points[i];
      var p2 = points[i + 1];
      var p3 = points[Math.min(points.length - 1, i + 2)];
      var oben = Math.min(p1[1], p2[1]);
      var unten = Math.max(p1[1], p2[1]);
      var c1x = p1[0] + (p2[0] - p0[0]) / 6;
      var c1y = Math.max(oben, Math.min(unten, p1[1] + (p2[1] - p0[1]) / 6));
      var c2x = p2[0] - (p3[0] - p1[0]) / 6;
      var c2y = Math.max(oben, Math.min(unten, p2[1] - (p3[1] - p1[1]) / 6));
      d += " C " + c1x.toFixed(1) + " " + c1y.toFixed(1) + " " + c2x.toFixed(1) + " " + c2y.toFixed(1) + " " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return d;
  }
  function schild(huelle) {
    return huelle ? huelle.querySelector(".ablese-schild") : null;
  }
  function versteckeAlle() {
    var offen = document.querySelectorAll(".chart-huelle.liest");
    for (var i = 0; i < offen.length; i++) {
      offen[i].classList.remove("liest");
    }
  }
  function ablesen(ev) {
    var ziel = ev.target && ev.target.closest ? ev.target.closest(".chart-huelle") : null;
    if (!ziel) {
      versteckeAlle();
      return;
    }
    var svg = ziel.querySelector("[data-punkte]");
    if (!svg) {
      return;
    }
    var punkte;
    try {
      punkte = JSON.parse(svg.getAttribute("data-punkte"));
    } catch (e) {
      return;
    }
    if (!punkte || !punkte.length) {
      return;
    }
    var r = svg.getBoundingClientRect();
    if (!r.width) {
      return;
    }
    var vb = svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal : null;
    if (!vb || !vb.width) {
      return;
    }
    var x = (ev.clientX - r.left) / r.width * vb.width;
    var beste = 0;
    var abstand = Infinity;
    for (var i = 0; i < punkte.length; i++) {
      var d = Math.abs(punkte[i][0] - x);
      if (d < abstand) {
        abstand = d;
        beste = i;
      }
    }
    var p = punkte[beste];
    var linie = svg.querySelector(".ablese-linie");
    var knopf = svg.querySelector(".ablese-punkt");
    if (linie) {
      linie.setAttribute("x1", p[0]);
      linie.setAttribute("x2", p[0]);
    }
    if (knopf) {
      knopf.setAttribute("cx", p[0]);
      knopf.setAttribute("cy", p[1]);
    }
    var s = schild(ziel);
    if (s) {
      s.textContent = p[2] || "";
      var anteil = Math.min(.88, Math.max(.12, p[0] / vb.width));
      s.style.left = anteil * 100 + "%";
      var sb = s.offsetWidth, hb = ziel.clientWidth;
      if (sb && hb && sb > hb * .24) {
        s.style.left = Math.max(sb / 2 + 2, Math.min(hb - sb / 2 - 2, anteil * hb)) + "px";
      }
    }
    ziel.classList.add("liest");
  }
  if (typeof document !== "undefined") {
    document.addEventListener("pointermove", ablesen, {
      passive: true
    });
    document.addEventListener("pointerdown", ablesen, {
      passive: true
    });
    document.addEventListener("pointerup", function() {
      setTimeout(versteckeAlle, 1800);
    }, {
      passive: true
    });
    document.addEventListener("pointerleave", versteckeAlle, {
      passive: true
    });
  }
  function areaRoh(values, labels, texte, einheit, tage) {
    if (!values || !values.length) {
      return '<div class="empty">Noch keine Daten in diesem Monat</div>';
    }
    if (values.length === 1) {
      values = [ values[0], values[0] ];
      labels = labels || null;
      if (tage && tage.length) {
        tage = [ tage[0], tage[0] ];
      }
    }
    var W = 640, H = 280, P = 18, PB = 34;
    var PL = 56;
    var min = values[0], max = values[0], i;
    for (i = 1; i < values.length; i++) {
      if (values[i] < min) {
        min = values[i];
      }
      if (values[i] > max) {
        max = values[i];
      }
    }
    var alsBalken = false;
    try {
      alsBalken = !!(window.Darstellung && Darstellung.wert && Darstellung.wert("kurve") === "balken");
    } catch (e) {
      alsBalken = false;
    }
    if (alsBalken) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    if (max - min < 1) {
      max = min + 1;
    }
    var pad = (max - min) * .08;
    min -= pad;
    max += pad;
    function X(idx) {
      return PL + idx * (W - PL - P) / Math.max(1, values.length - 1);
    }
    function Y(v) {
      return P + (max - v) * (H - P - PB) / (max - min);
    }
    var pts = values.map(function(v, idx) {
      return [ X(idx), Y(v) ];
    });
    var segs = [];
    var run = [ pts[0] ];
    var up = values.length > 1 ? values[1] >= values[0] : true;
    for (i = 1; i < pts.length; i++) {
      var rising = values[i] >= values[i - 1];
      if (rising === up) {
        run.push(pts[i]);
      } else {
        segs.push({
          up: up,
          pts: run
        });
        run = [ pts[i - 1], pts[i] ];
        up = rising;
      }
    }
    segs.push({
      up: up,
      pts: run
    });
    var hof = "", koerper = "", kern = "";
    segs.forEach(function(s) {
      var d = smooth(s.pts);
      var col = s.up ? "var(--plus, var(--green))" : "var(--minus, var(--red))";
      var hell = s.up ? "var(--plus-hell, #8ff5c6)" : "var(--minus-hell, #ff9d9d)";
      hof += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>';
      koerper += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>';
      kern += '<path d="' + d + '" fill="none" stroke="' + hell + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>';
    });
    var paths = '<g class="kurve-hof" opacity="0.2" filter="url(#avblur)">' + hof + '</g><g class="kurve-koerper" opacity="0.42" filter="url(#avweich)">' + koerper + '</g><g class="kurve-kern">' + kern + "</g>";
    var balken = "";
    if (values.length <= 400) {
      var schrittX = (W - PL - P) / Math.max(1, values.length - 1);
      var bw = Math.min(18, Math.max(1.5, schrittX * .7));
      var basis = Y(Math.min(Math.max(0, min), max));
      balken = '<g class="kurve-balken" display="none">' + values.map(function(v, idx) {
        var y = Y(v);
        return '<rect x="' + (X(idx) - bw / 2).toFixed(1) + '" y="' + Math.min(y, basis).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(.5, Math.abs(basis - y)).toFixed(1) + '" rx="' + Math.min(3, bw / 3).toFixed(1) + '" fill="' + (idx > 0 && v < values[idx - 1] ? "var(--minus, var(--red))" : "var(--plus, var(--green))") + '"/>';
      }).join("") + "</g>";
    }
    var areaD = smooth(pts) + " L " + pts[pts.length - 1][0].toFixed(1) + " " + (H - PB) + " L " + pts[0][0].toFixed(1) + " " + (H - PB) + " Z";
    var lab = "";
    if (labels && labels.length) {
      lab = labels.map(function(t, idx) {
        if (!t || !zeigtMarke(idx, labels.length)) {
          return "";
        }
        return '<text x="' + X(idx).toFixed(1) + '" y="' + (H - 10) + '" class="ax">' + esc(t) + "</text>";
      }).join("");
    }
    var ablese = "";
    var daten = "";
    if (texte && texte.length) {
      daten = " data-punkte='" + esc(JSON.stringify(pts.map(function(q, idx) {
        return [ Math.round(q[0]), Math.round(q[1]), String(texte[idx] == null ? "" : texte[idx]) ];
      }))) + "'";
      ablese = '<g class="ablese"><line class="ablese-linie" x1="0" y1="' + P + '" x2="0" y2="' + (H - PB) + '"/><circle class="ablese-punkt" cx="0" cy="0" r="5.5"/></g>';
    }
    return '<div class="chart-huelle"><svg viewBox="0 0 ' + W + " " + H + '" class="chart-area" role="img" aria-label="' + esc(texte && texte.length ? ansage("Verlaufskurve", texte, values) : ansage("Verlaufskurve", labels || [], values)) + '"' + daten + (tage && tage.length ? " data-tage='" + esc(JSON.stringify(tage)) + "'" : "") + '><defs><filter id="avblur" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="11"/></filter><filter id="avweich" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="3.5"/></filter><linearGradient id="avfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34d399" stop-opacity="0.20" style="stop-color: var(--kurve-flaeche-farbe, #34d399); stop-opacity: var(--kurve-flaeche, 0.20)"/><stop offset="1" stop-color="#34d399" stop-opacity="0" style="stop-color: var(--kurve-flaeche-farbe, #34d399)"/></linearGradient></defs>' + gitter(min, max, Y, PL, W - P, einheit) + '<path class="kurve-flaeche" d="' + areaD + '" fill="url(#avfill)"/>' + paths + balken + lab + ablese + "</svg>" + (ablese ? '<div class="ablese-schild"></div>' : "") + "</div>";
  }
  function saeulenKurveRoh(items, einheit) {
    if (!items || !items.length) {
      return '<div class="empty">Keine Daten</div>';
    }
    var W = 640, H = 300, P = 20, PB = 34, PT = 16;
    var PL = 56;
    var i;
    function zahlOderNichts(v) {
      if (v === null || v === void 0 || v === "") {
        return null;
      }
      var n = Number(v);
      return isFinite(n) ? n : null;
    }
    var hoch = 0, tief = 0;
    for (i = 0; i < items.length; i++) {
      var aus0 = zahlOderNichts(items[i].ausgewertet);
      var off0 = zahlOderNichts(items[i].offen);
      var ku = zahlOderNichts(items[i].kurve);
      var stapel2 = (aus0 === null ? 0 : aus0) + (off0 === null ? 0 : off0);
      if (stapel2 > hoch) {
        hoch = stapel2;
      }
      if (ku !== null && ku > hoch) {
        hoch = ku;
      }
      if (ku !== null && ku < tief) {
        tief = ku;
      }
    }
    if (hoch - tief < 1) {
      hoch = tief + 1;
    }
    var luft = (hoch - tief) * .08;
    hoch += luft;
    tief -= luft;
    var innen = H - PT - PB;
    function Y(v) {
      return PT + (hoch - v) * innen / (hoch - tief);
    }
    var slot = (W - PL - P) / items.length;
    var bw = Math.max(2, Math.min(22, slot * .54));
    var nullY = Y(0);
    var saeulen = "";
    var punkte = [];
    var ablesePunkte = [];
    for (i = 0; i < items.length; i++) {
      var mitte = PL + i * slot + slot / 2;
      var x = (mitte - bw / 2).toFixed(1);
      var aus = zahlOderNichts(items[i].ausgewertet);
      var off = zahlOderNichts(items[i].offen);
      var untenKante = nullY;
      if (aus !== null && aus > 0) {
        var obenA = Y(aus);
        saeulen += '<rect class="' + (items[i].positiv === false ? "saeule-minus" : "saeule-plus") + '" x="' + x + '" y="' + obenA.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, nullY - obenA).toFixed(1) + '"' + (off !== null && off > 0 ? "" : ' rx="2.5"') + "/>";
        untenKante = obenA;
      }
      if (off !== null && off > 0) {
        var hoeheO = nullY - Y(off);
        var obenO = untenKante - hoeheO;
        saeulen += '<rect class="saeule-offen" x="' + x + '" y="' + obenO.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, hoeheO).toFixed(1) + '" rx="2.5"/>';
      }
      var kv = zahlOderNichts(items[i].kurve);
      var ky = kv === null ? null : Y(kv);
      punkte.push([ mitte, ky ]);
      ablesePunkte.push([ Math.round(mitte), Math.round(ky === null ? nullY : ky), String(items[i].text || "") ]);
    }
    var stuecke = "";
    for (i = 1; i < punkte.length; i++) {
      var v0 = zahlOderNichts(items[i - 1].kurve);
      var v1 = zahlOderNichts(items[i].kurve);
      if (v0 === null || v1 === null) {
        continue;
      }
      var farbe = (v0 + v1) / 2 >= 0 ? "var(--plus, var(--green-strong))" : "var(--minus, var(--red))";
      stuecke += '<line x1="' + punkte[i - 1][0].toFixed(1) + '" y1="' + punkte[i - 1][1].toFixed(1) + '" x2="' + punkte[i][0].toFixed(1) + '" y2="' + punkte[i][1].toFixed(1) + '" stroke="' + farbe + '" stroke-width="2.6" stroke-linecap="round"/>';
    }
    var knoten = "";
    for (i = 0; i < punkte.length; i++) {
      var vv = zahlOderNichts(items[i].kurve);
      if (vv === null) {
        continue;
      }
      knoten += '<circle cx="' + punkte[i][0].toFixed(1) + '" cy="' + punkte[i][1].toFixed(1) + '" r="2.6" fill="' + (vv >= 0 ? "var(--plus, var(--green-strong))" : "var(--minus, var(--red))") + '"/>';
    }
    var lab = "";
    for (i = 0; i < items.length; i++) {
      if (!zeigtMarke(i, items.length)) {
        continue;
      }
      lab += '<text x="' + (PL + i * slot + slot / 2).toFixed(1) + '" y="' + (H - 10) + '" class="ax">' + esc(items[i].label || "") + "</text>";
    }
    return '<div class="chart-huelle"><svg viewBox="0 0 ' + W + " " + H + `" class="chart-saeulen" role="img" aria-label="Umsatz und Ergebnis je Tag" data-punkte='` + esc(JSON.stringify(ablesePunkte)) + "'>" + gitter(tief, hoch, Y, PL, W - P, einheit) + saeulen + stuecke + knoten + lab + '<g class="ablese"><line class="ablese-linie" x1="0" y1="' + PT + '" x2="0" y2="' + (H - PB) + '"/><circle class="ablese-punkt" cx="0" cy="0" r="5"/></g></svg><div class="ablese-schild"></div></div>';
  }
  function stapelRoh(items, einheit) {
    if (!items || !items.length) {
      return '<div class="empty">Keine Daten</div>';
    }
    var W = 640, H = 260, P = 20, PB = 34, PT = 16, PL = 56;
    var i, j;
    var hoch = 0;
    for (i = 0; i < items.length; i++) {
      var summe = 0;
      var tt = items[i].teile || [];
      for (j = 0; j < tt.length; j++) {
        summe += Math.max(0, Number(tt[j].wert) || 0);
      }
      if (summe > hoch) {
        hoch = summe;
      }
    }
    if (hoch < 1) {
      hoch = 1;
    }
    hoch = hoch * 1.1;
    var innen = H - PT - PB;
    function Y(v) {
      return PT + (hoch - v) * innen / hoch;
    }
    var slot = (W - PL - P) / items.length;
    var bw = Math.max(2, Math.min(22, slot * .54));
    var nullY = Y(0);
    var balken = "", lab = "", ablesePunkte = [], hoehen = [];
    for (i = 0; i < items.length; i++) {
      var mitte = PL + i * slot + slot / 2;
      var x = (mitte - bw / 2).toFixed(1);
      var teile = items[i].teile || [];
      var oberstes = -1;
      for (j = 0; j < teile.length; j++) {
        if ((Number(teile[j].wert) || 0) > 0) {
          oberstes = j;
        }
      }
      var kante = nullY;
      for (j = 0; j < teile.length; j++) {
        var w = Math.max(0, Number(teile[j].wert) || 0);
        if (w <= 0) {
          continue;
        }
        var h = nullY - Y(w);
        var oben = kante - h;
        balken += '<rect class="' + esc(String(teile[j].klasse || "")) + '" x="' + x + '" y="' + oben.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '"' + (j === oberstes ? ' rx="2.5"' : "") + "/>";
        kante = oben;
      }
      ablesePunkte.push([ Math.round(mitte), Math.round(kante), String(items[i].text || "") ]);
      hoehen.push(nullY - kante);
      if (zeigtMarke(i, items.length)) {
        lab += '<text x="' + mitte.toFixed(1) + '" y="' + (H - 10) + '" class="ax">' + esc(items[i].label || "") + "</text>";
      }
    }
    return '<div class="chart-huelle"><svg viewBox="0 0 ' + W + " " + H + '" class="chart-saeulen" role="img" aria-label="' + esc(ansage(einheit === "EUR" ? "Betrag je Tag" : "Buchungen je Tag", ablesePunkte.map(function(p, k) {
      return p[2] || items[k].label || "";
    }), hoehen)) + `" data-punkte='` + esc(JSON.stringify(ablesePunkte)) + "'>" + gitter(0, hoch, Y, PL, W - P, einheit) + balken + lab + '<g class="ablese"><line class="ablese-linie" x1="0" y1="' + PT + '" x2="0" y2="' + (H - PB) + '"/><circle class="ablese-punkt" cx="0" cy="0" r="5"/></g></svg><div class="ablese-schild"></div></div>';
  }
  var tagesteileNr = 0;
  function tagesteileRoh(items, einheit) {
    if (!items || !items.length) {
      return '<div class="empty">Keine Daten</div>';
    }
    var W = 640, H = 260, PB = 34, PT = 14, PL = 56, PR = 18;
    var i, j, hoch = 0, tief = 0;
    for (i = 0; i < items.length; i++) {
      var auf = 0, ab = 0, off = 0, sg = items[i].segmente || [];
      for (j = 0; j < sg.length; j++) {
        var w0 = Math.max(0, Number(sg[j].wert) || 0);
        if (sg[j].richtung > 0) {
          auf += w0;
        } else if (sg[j].richtung < 0) {
          ab += w0;
        } else {
          off += w0;
        }
      }
      var n0 = Number(items[i].netto) || 0;
      hoch = Math.max(hoch, auf + off, n0);
      tief = Math.max(tief, ab, -n0);
    }
    if (hoch + tief < 1) {
      hoch = 1;
    }
    var pad = (hoch + tief) * .06;
    var max = hoch + pad, min = -(tief + (tief > 0 ? pad : 0));
    var innen = H - PT - PB;
    function Y(v) {
      return PT + (max - v) * innen / (max - min);
    }
    var slot = (W - PL - PR) / items.length;
    var bw = Math.max(3, Math.min(26, slot * .62));
    var nullY = Y(0);
    var id = "tsm" + ++tagesteileNr;
    var FARBE = {
      gewonnen: "var(--plus, var(--green))",
      verloren: "var(--minus, var(--red))",
      unklar: "var(--muted, #8a94a0)",
      geschaetzt: "url(#" + id + ")"
    };
    var balken = "", lab = "", marken = "", punkte = [], tage = [], hoehen = [];
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      var mitte = PL + i * slot + slot / 2;
      var x = mitte - bw / 2;
      var obenK = nullY, untenK = nullY, segs = it.segmente || [], offene = [];
      var fuge = bw >= 5 ? ' stroke="var(--card, var(--bg, #111))" stroke-width="0.7"' : "";
      for (j = 0; j < segs.length; j++) {
        var s = segs[j], w = Math.max(0, Number(s.wert) || 0);
        if (w <= 0) {
          continue;
        }
        if (s.richtung === 0) {
          offene.push(w);
          continue;
        }
        var h = Math.abs(nullY - Y(w));
        var y0;
        if (s.richtung > 0) {
          y0 = obenK - h;
          obenK = y0;
        } else {
          y0 = untenK;
          untenK = untenK + h;
        }
        balken += '<rect class="ts-' + esc(s.art) + '" x="' + x.toFixed(1) + '" y="' + y0.toFixed(2) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(.6, h).toFixed(2) + '" fill="' + (FARBE[s.art] || FARBE.unklar) + '"' + fuge + "/>";
      }
      for (j = 0; j < offene.length; j++) {
        var ho = Math.abs(nullY - Y(offene[j]));
        var yo = obenK - ho;
        obenK = yo;
        balken += '<rect class="ts-offen" x="' + (x + .6).toFixed(1) + '" y="' + (yo + .4).toFixed(2) + '" width="' + Math.max(1, bw - 1.2).toFixed(1) + '" height="' + Math.max(.6, ho - .8).toFixed(2) + '" fill="var(--muted, #8a94a0)" fill-opacity="0.14" stroke="var(--muted, #8a94a0)" stroke-width="1" stroke-dasharray="3 2"/>';
      }
      var ny = Y(Number(it.netto) || 0);
      marken += '<line class="ts-netto" x1="' + (x - 3).toFixed(1) + '" x2="' + (x + bw + 3).toFixed(1) + '" y1="' + ny.toFixed(1) + '" y2="' + ny.toFixed(1) + '" stroke="var(--text, #e8eef0)" stroke-width="2" stroke-linecap="round"/>';
      punkte.push([ Math.round(mitte), Math.round(ny), String(it.text || "") ]);
      tage.push(String(it.datum || ""));
      hoehen.push(Number(it.netto) || 0);
      if (zeigtMarke(i, items.length)) {
        lab += '<text x="' + mitte.toFixed(1) + '" y="' + (H - 10) + '" class="ax">' + esc(it.label || "") + "</text>";
      }
    }
    return '<div class="chart-huelle"><svg viewBox="0 0 ' + W + " " + H + '" class="chart-saeulen chart-tagesteile" role="img" aria-label="' + esc(ansage("Ergebnis je Tag, Buchung für Buchung", punkte.map(function(p) {
      return p[2].split("\n").join(", ");
    }), hoehen)) + `" data-punkte='` + esc(JSON.stringify(punkte)) + "' data-tage='" + esc(JSON.stringify(tage)) + `'><defs><pattern id="` + id + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--amber, #f59e0b)"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--plus, var(--green))" stroke-width="2.6"/></pattern></defs>' + gitter(min, max, Y, PL, W - PR, einheit) + '<line class="ts-null" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + nullY.toFixed(1) + '" y2="' + nullY.toFixed(1) + '" stroke="var(--line-hell, rgba(255,255,255,.25))" stroke-width="1"/>' + balken + marken + lab + '<g class="ablese"><line class="ablese-linie" x1="0" y1="' + PT + '" x2="0" y2="' + (H - PB) + '"/><circle class="ablese-punkt" cx="0" cy="0" r="4.5"/></g></svg><div class="ablese-schild"></div></div>';
  }
  var MIN_FENSTER = 3;
  function zoomRahmen(art, serie, anzahl) {
    var kann = anzahl > MIN_FENSTER;
    return '<div class="chart-zoom" data-art="' + art + '" data-von="0" data-anz="' + anzahl + `" data-serie='` + esc(JSON.stringify(serie)) + "'>" + (kann ? '<div class="zoom-leiste"><button type="button" class="zoom-knopf" data-zoom="raus" title="Weiter weg" aria-label="Weiter weg">&#8722;</button><button type="button" class="zoom-knopf" data-zoom="rein" title="N&#228;her heran" aria-label="N&#228;her heran">+</button><button type="button" class="zoom-knopf zoom-alles" data-zoom="alles" title="Alles zeigen. Mit Strg und Mausrad geht es auch.">Alles</button><span class="zoom-stand"></span></div>' : "") + '<div class="chart-bild"></div></div>';
  }
  function serieVon(box) {
    try {
      return JSON.parse(box.getAttribute("data-serie"));
    } catch (e) {
      return null;
    }
  }
  function laenge(art, serie) {
    if (art === "stapel" || art === "tagesteile") {
      return serie && serie.items ? serie.items.length : 0;
    }
    if (!serie) {
      return 0;
    }
    if (art === "baender") {
      return (serie.balken || []).length;
    }
    return art === "area" ? (serie.values || []).length : (serie.items || []).length;
  }
  function zeichnen(box) {
    var art = box.getAttribute("data-art");
    var serie = serieVon(box);
    var ganz = laenge(art, serie);
    if (!ganz) {
      return;
    }
    var von = parseInt(box.getAttribute("data-von"), 10) || 0;
    var anz = parseInt(box.getAttribute("data-anz"), 10) || ganz;
    anz = Math.max(Math.min(MIN_FENSTER, ganz), Math.min(ganz, anz));
    von = Math.max(0, Math.min(ganz - anz, von));
    box.setAttribute("data-von", von);
    box.setAttribute("data-anz", anz);
    var bild = box.querySelector(".chart-bild");
    if (!bild) {
      return;
    }
    if (art === "area") {
      bild.innerHTML = areaRoh((serie.values || []).slice(von, von + anz), (serie.labels || []).slice(von, von + anz), (serie.texte || []).slice(von, von + anz), serie.einheit || "", serie.tage ? serie.tage.slice(von, von + anz) : null);
    } else if (art === "tagesteile") {
      bild.innerHTML = tagesteileRoh((serie.items || []).slice(von, von + anz), serie.einheit || "");
    } else if (art === "balken") {
      bild.innerHTML = barsRoh((serie.items || []).slice(von, von + anz), serie.einheit || "");
    } else if (art === "stapel") {
      bild.innerHTML = stapelRoh((serie.items || []).slice(von, von + anz), serie.einheit || "");
    } else if (art === "paare") {
      bild.innerHTML = paareRoh((serie.items || []).slice(von, von + anz));
    } else if (art === "baender") {
      var teil = (serie.balken || []).slice(von, von + anz);
      var lo = teil.length ? teil[0].von : 0, hi = teil.length ? teil[teil.length - 1].bis : 1;
      var o = {};
      for (var k in serie) {
        o[k] = serie[k];
      }
      o.balken = teil;
      o.zonen = (serie.zonen || []).map(function(z) {
        return [ Math.max(lo, z[0]), Math.min(hi, z[1]), z[2] || null, z[3] || null, z[0], z[1] ];
      }).filter(function(z) {
        return z[1] > z[0];
      });
      bild.innerHTML = baenderRoh(o, bild.clientWidth || box.clientWidth || 900);
    } else {
      bild.innerHTML = saeulenKurveRoh((serie.items || []).slice(von, von + anz), serie.einheit || "");
    }
    var stand = box.querySelector(".zoom-stand");
    if (stand) {
      var wort = art === "baender" ? [ "Quoten-Stücke", "Quoten-Stücken" ] : [ "Tage", "Tagen" ];
      stand.textContent = anz >= ganz ? ganz + " " + wort[0] : anz + " von " + ganz + " " + wort[1];
    }
    var raus = box.querySelector('[data-zoom="raus"]');
    var rein = box.querySelector('[data-zoom="rein"]');
    if (raus) {
      raus.disabled = anz >= ganz;
    }
    if (rein) {
      rein.disabled = anz <= MIN_FENSTER;
    }
    skalenIn(box);
    if (box.getAttribute("data-gemerkt") === "1" && window.UI && UI.merken && typeof zoomSchluesselAussen === "function") {
      UI.merken(zoomSchluesselAussen(box), {
        von: von,
        anz: anz,
        ganz: ganz
      });
    }
  }
  var zoomSchluesselAussen = null;
  zeichnenAussen = zeichnen;
  function zoomen(box, faktor, mitte) {
    var art = box.getAttribute("data-art");
    var ganz = laenge(art, serieVon(box));
    if (!ganz) {
      return;
    }
    var von = parseInt(box.getAttribute("data-von"), 10) || 0;
    var anz = parseInt(box.getAttribute("data-anz"), 10) || ganz;
    var bezug = mitte === void 0 ? .5 : mitte;
    var neuAnz = Math.round(anz * faktor);
    neuAnz = Math.max(Math.min(MIN_FENSTER, ganz), Math.min(ganz, neuAnz));
    if (neuAnz === anz) {
      return;
    }
    var punkt = von + anz * bezug;
    var neuVon = Math.round(punkt - neuAnz * bezug);
    neuVon = Math.max(0, Math.min(ganz - neuAnz, neuVon));
    box.setAttribute("data-von", neuVon);
    box.setAttribute("data-anz", neuAnz);
    box.setAttribute("data-gemerkt", "1");
    zeichnen(box);
  }
  if (typeof document !== "undefined") {
    let fuellen = function(box) {
      var b = box.querySelector(".chart-bild");
      if (b && !b.firstChild) {
        if (!zoomHolen(box)) {
          ersterAusschnitt(box);
        }
        zeichnen(box);
      }
    }, alleZeichnen = function() {
      zeichnenGeplant = false;
      skalenIn(document);
      if (beobachter) {
        beobachter.disconnect();
      }
      var offen = document.querySelectorAll(".chart-zoom");
      for (var i = 0; i < offen.length; i++) {
        var b = offen[i].querySelector(".chart-bild");
        if (!b || b.firstChild) {
          continue;
        }
        if (beobachter) {
          beobachter.observe(offen[i]);
        } else {
          fuellen(offen[i]);
        }
      }
    }, ersterAusschnitt = function(box) {
      if (box.getAttribute("data-art") !== "baender" || box.getAttribute("data-start")) {
        return;
      }
      box.setAttribute("data-start", "1");
      var serie = serieVon(box), ganz = laenge("baender", serie);
      var B = serie && serie.balken || [];
      if (ganz <= MIN_FENSTER || !B.length) {
        return;
      }
      var innen = Math.max(200, (box.clientWidth || 900) - (serie.yText ? 46 : 36) - 10);
      var fokus = isFinite(serie.fokus) ? serie.fokus : 0;
      for (var anz = ganz; anz > MIN_FENSTER; anz--) {
        var von = Math.max(0, Math.min(ganz - anz, fokus - Math.floor(anz / 3)));
        var xv = B[von].von, xb = B[von + anz - 1].bis, schmal = Infinity;
        for (var i = von; i < von + anz; i++) {
          schmal = Math.min(schmal, (B[i].bis - B[i].von) / (xb - xv) * innen - 2.4);
        }
        if (schmal >= 11) {
          break;
        }
      }
      if (anz >= ganz) {
        return;
      }
      box.setAttribute("data-anz", anz);
      box.setAttribute("data-von", Math.max(0, Math.min(ganz - anz, fokus - Math.floor(anz / 3))));
    }, zoomSchluessel = function(box) {
      var karte = box.closest(".qb") || box.closest(".card");
      var kopf = karte ? karte.querySelector(".qb-titel, h3") : null;
      var t = kopf ? String(kopf.textContent || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim() : "";
      var stelle = karte ? Array.prototype.indexOf.call(karte.querySelectorAll(".chart-zoom"), box) : 0;
      return "zoom|" + (document.body.getAttribute("data-route") || "") + "|" + box.getAttribute("data-art") + "|" + t + "|" + stelle;
    }, zoomHolen = function(box) {
      if (!window.UI || !UI.gemerkt) {
        return false;
      }
      var m = UI.gemerkt(zoomSchluessel(box), null, 30 * 864e5);
      var ganz = laenge(box.getAttribute("data-art"), serieVon(box));
      if (!m || !ganz || !isFinite(m.anz) || !isFinite(m.von) || !isFinite(m.ganz)) {
        return false;
      }
      box.setAttribute("data-start", "1");
      var anz = m.anz >= m.ganz ? ganz : Math.min(ganz, m.anz);
      var von = m.von + m.anz >= m.ganz ? ganz - anz : Math.min(m.von, ganz - anz);
      box.setAttribute("data-anz", anz);
      box.setAttribute("data-von", Math.max(0, von));
      return true;
    }, baldZeichnen = function() {
      if (zeichnenGeplant) {
        return;
      }
      zeichnenGeplant = true;
      setTimeout(alleZeichnen, 0);
    }, fingerAbstand = function() {
      var p = Object.keys(finger).map(function(k) {
        return finger[k];
      });
      return p.length < 2 ? 0 : Math.abs(p[0].x - p[1].x) + Math.abs(p[0].y - p[1].y) * .3;
    }, fingerWeg = function(ev) {
      delete finger[ev.pointerId];
      if (Object.keys(finger).length < 2) {
        zwick = null;
      }
    }, griffVon = function(ev) {
      var g = ev.target && ev.target.closest ? ev.target.closest("[data-zgriff]") : null;
      if (!g || !g.closest(".qb-ziehbar")) {
        return null;
      }
      if (ev.pointerType === "touch" && g.getAttribute("data-zgriff") === "mitte" && !g.classList.contains("qb-griff-mitte")) {
        return null;
      }
      return g;
    }, quoteAn = function(box, x) {
      var svg = box.querySelector("svg.qb-bild");
      if (!svg) {
        return null;
      }
      var r = svg.getBoundingClientRect(), vb = svg.viewBox && svg.viewBox.baseVal;
      var W = vb && vb.width ? vb.width : r.width;
      var xv = Number(svg.getAttribute("data-xv")), xb = Number(svg.getAttribute("data-xb"));
      var pl = Number(svg.getAttribute("data-pl")), pr = Number(svg.getAttribute("data-pr"));
      if (!r.width || !isFinite(xv) || !isFinite(xb) || W - pl - pr <= 0) {
        return null;
      }
      var px = (x - r.left) * W / r.width;
      return xv + (px - pl) / (W - pl - pr) * (xb - xv);
    }, aufRaster = function(v) {
      return Math.round(v * 20) / 20;
    }, zahl2 = function(v) {
      return v.toFixed(2).replace(".", ",");
    }, zugEnde = function(ev, abgebrochen) {
      if (!zZug || ev.pointerId !== zZug.pid) {
        return;
      }
      var z = zZug;
      zZug = null;
      var s = z.serie;
      delete s.zieht;
      if (!abgebrochen && z.neu && (Math.abs(z.neu[0] - z.von0) > 1e-9 || Math.abs(z.neu[1] - z.bis0) > 1e-9)) {
        z.box.setAttribute("data-serie", JSON.stringify(s));
        document.dispatchEvent(new CustomEvent("qb-zone", {
          detail: {
            id: z.id,
            von: z.neu[0],
            bis: z.neu[1],
            box: z.box
          }
        }));
        return;
      }
      s.zonen = s.zonen.map(function(x) {
        return x[2] === z.id ? [ z.von0, z.bis0, x[2], x[3] ] : x;
      });
      z.box.setAttribute("data-serie", JSON.stringify(s));
      zeichnen(z.box);
    };
    var zeichnenGeplant = false;
    var beobachter = typeof IntersectionObserver === "function" ? new IntersectionObserver(function(eintraege) {
      for (var i = 0; i < eintraege.length; i++) {
        if (!eintraege[i].isIntersecting) {
          continue;
        }
        beobachter.unobserve(eintraege[i].target);
        fuellen(eintraege[i].target);
      }
    }, {
      rootMargin: "600px 0px"
    }) : null;
    var breiteUhr = null;
    window.addEventListener("resize", function() {
      clearTimeout(breiteUhr);
      breiteUhr = setTimeout(function() {
        var b = document.querySelectorAll('.chart-zoom[data-art="baender"]');
        for (var i = 0; i < b.length; i++) {
          var bild = b[i].querySelector(".chart-bild");
          if (bild && bild.firstChild) {
            zeichnen(b[i]);
          }
        }
      }, 200);
    });
    zoomSchluesselAussen = zoomSchluessel;
    if (document.readyState !== "loading") {
      baldZeichnen();
    }
    document.addEventListener("DOMContentLoaded", baldZeichnen);
    new MutationObserver(baldZeichnen).observe(document.documentElement, {
      childList: true,
      subtree: true
    });
    document.addEventListener("click", function(ev) {
      var k = ev.target && ev.target.closest ? ev.target.closest(".zoom-knopf") : null;
      if (!k) {
        return;
      }
      var box = k.closest(".chart-zoom");
      if (!box) {
        return;
      }
      ev.preventDefault();
      var was = k.getAttribute("data-zoom");
      if (was === "rein") {
        zoomen(box, .6);
      } else if (was === "raus") {
        zoomen(box, 1 / .6);
      } else {
        var ganz = laenge(box.getAttribute("data-art"), serieVon(box));
        box.setAttribute("data-von", 0);
        box.setAttribute("data-anz", ganz);
        box.setAttribute("data-gemerkt", "1");
        zeichnen(box);
      }
    });
    document.addEventListener("wheel", function(ev) {
      var box = ev.target && ev.target.closest ? ev.target.closest(".chart-zoom") : null;
      if (!box) {
        return;
      }
      var ganz = laenge(box.getAttribute("data-art"), serieVon(box));
      if (ganz <= MIN_FENSTER) {
        return;
      }
      if (!ev.ctrlKey && !ev.metaKey) {
        return;
      }
      var anz = parseInt(box.getAttribute("data-anz"), 10) || ganz;
      if (ev.deltaY > 0 && anz >= ganz) {
        return;
      }
      if (ev.deltaY < 0 && anz <= MIN_FENSTER) {
        return;
      }
      ev.preventDefault();
      var r = box.getBoundingClientRect();
      var mitte = r.width ? Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) : .5;
      zoomen(box, ev.deltaY < 0 ? .85 : 1 / .85, mitte);
    }, {
      passive: false
    });
    var finger = {}, zwick = null;
    document.addEventListener("pointerdown", function(ev) {
      if (ev.pointerType !== "touch") {
        return;
      }
      var box = ev.target && ev.target.closest ? ev.target.closest(".chart-zoom") : null;
      if (!box) {
        return;
      }
      finger[ev.pointerId] = {
        x: ev.clientX,
        y: ev.clientY,
        box: box
      };
      if (Object.keys(finger).length === 2) {
        var ganz = laenge(box.getAttribute("data-art"), serieVon(box));
        var r = box.getBoundingClientRect();
        var p = Object.keys(finger).map(function(k) {
          return finger[k];
        });
        zwick = {
          box: box,
          d: fingerAbstand() || 1,
          ganz: ganz,
          anz: parseInt(box.getAttribute("data-anz"), 10) || ganz,
          von: parseInt(box.getAttribute("data-von"), 10) || 0,
          mitte: r.width ? Math.min(1, Math.max(0, ((p[0].x + p[1].x) / 2 - r.left) / r.width)) : .5
        };
        zieht = null;
      }
    }, {
      passive: true
    });
    document.addEventListener("pointermove", function(ev) {
      if (!finger[ev.pointerId]) {
        return;
      }
      finger[ev.pointerId].x = ev.clientX;
      finger[ev.pointerId].y = ev.clientY;
      if (!zwick || Object.keys(finger).length < 2) {
        return;
      }
      var d = fingerAbstand();
      if (!d) {
        return;
      }
      var neuAnz = Math.round(zwick.anz * (zwick.d / d));
      neuAnz = Math.max(Math.min(MIN_FENSTER, zwick.ganz), Math.min(zwick.ganz, neuAnz));
      var punkt = zwick.von + zwick.anz * zwick.mitte;
      var neuVon = Math.max(0, Math.min(zwick.ganz - neuAnz, Math.round(punkt - neuAnz * zwick.mitte)));
      if (String(neuAnz) !== zwick.box.getAttribute("data-anz") || String(neuVon) !== zwick.box.getAttribute("data-von")) {
        zwick.box.setAttribute("data-anz", neuAnz);
        zwick.box.setAttribute("data-von", neuVon);
        zwick.box.setAttribute("data-gemerkt", "1");
        zeichnen(zwick.box);
      }
    }, {
      passive: true
    });
    document.addEventListener("pointerup", fingerWeg, {
      passive: true
    });
    document.addEventListener("pointercancel", fingerWeg, {
      passive: true
    });
    var zZug = null;
    document.addEventListener("pointerdown", function(ev) {
      var g = griffVon(ev);
      if (!g || zwick) {
        return;
      }
      var box = g.closest(".chart-zoom"), serie = box && serieVon(box);
      var id = g.getAttribute("data-zid");
      var z = serie && (serie.zonen || []).filter(function(x) {
        return x[2] === id;
      })[0];
      var q0 = box ? quoteAn(box, ev.clientX) : null;
      if (!z || q0 === null) {
        return;
      }
      zZug = {
        box: box,
        serie: serie,
        id: id,
        art: g.getAttribute("data-zgriff"),
        von0: z[0],
        bis0: z[1],
        q0: q0,
        pid: ev.pointerId,
        neu: null
      };
      if (ev.pointerType === "mouse") {
        ev.preventDefault();
      }
    });
    document.addEventListener("pointermove", function(ev) {
      if (!zZug || ev.pointerId !== zZug.pid) {
        return;
      }
      var q = quoteAn(zZug.box, ev.clientX);
      if (q === null) {
        return;
      }
      var d = aufRaster(q - zZug.q0), von = zZug.von0, bis = zZug.bis0;
      if (zZug.art === "von") {
        von = Math.min(aufRaster(von + d), aufRaster(bis - .1));
      } else if (zZug.art === "bis") {
        bis = Math.max(aufRaster(bis + d), aufRaster(von + .1));
      } else {
        von = aufRaster(von + d);
        bis = aufRaster(bis + d);
      }
      if (von < 1) {
        bis = aufRaster(bis + (1 - von));
        von = 1;
      }
      if (zZug.neu && zZug.neu[0] === von && zZug.neu[1] === bis) {
        return;
      }
      zZug.neu = [ von, bis ];
      var s = zZug.serie;
      s.zonen = s.zonen.map(function(x) {
        return x[2] === zZug.id ? [ von, bis, x[2], x[3] ] : x;
      });
      s.zieht = {
        id: zZug.id,
        text: zahl2(von) + " – " + zahl2(bis)
      };
      zZug.box.setAttribute("data-serie", JSON.stringify(s));
      zeichnen(zZug.box);
    });
    document.addEventListener("pointerup", function(ev) {
      zugEnde(ev, false);
    });
    document.addEventListener("pointercancel", function(ev) {
      zugEnde(ev, true);
    });
    var zieht = null;
    document.addEventListener("pointerdown", function(ev) {
      var box = ev.target && ev.target.closest ? ev.target.closest(".chart-zoom") : null;
      if (!box) {
        return;
      }
      if (ev.target.closest(".zoom-knopf")) {
        return;
      }
      if (griffVon(ev)) {
        return;
      }
      if (zwick) {
        return;
      }
      var ganz = laenge(box.getAttribute("data-art"), serieVon(box));
      var anz = parseInt(box.getAttribute("data-anz"), 10) || ganz;
      if (anz >= ganz) {
        return;
      }
      zieht = {
        box: box,
        x: ev.clientX,
        anz: anz,
        ganz: ganz,
        von: parseInt(box.getAttribute("data-von"), 10) || 0
      };
    }, {
      passive: true
    });
    document.addEventListener("pointermove", function(ev) {
      if (!zieht || zwick) {
        return;
      }
      var r = zieht.box.getBoundingClientRect();
      if (!r.width) {
        return;
      }
      var proTag = r.width / zieht.anz;
      var schritte = Math.round((zieht.x - ev.clientX) / proTag);
      var neu = Math.max(0, Math.min(zieht.ganz - zieht.anz, zieht.von + schritte));
      if (neu !== (parseInt(zieht.box.getAttribute("data-von"), 10) || 0)) {
        zieht.box.setAttribute("data-von", neu);
        zieht.box.setAttribute("data-gemerkt", "1");
        zeichnen(zieht.box);
      }
    }, {
      passive: true
    });
    document.addEventListener("pointerup", function() {
      zieht = null;
    }, {
      passive: true
    });
    document.addEventListener("pointercancel", function() {
      zieht = null;
    }, {
      passive: true
    });
  }
  function area(values, labels, texte, einheit, tage) {
    if (!values || !values.length) {
      return areaRoh(values, labels, texte, einheit);
    }
    var serie = {
      values: values,
      labels: labels || [],
      texte: texte || [],
      einheit: einheit || ""
    };
    if (tage && tage.length === values.length) {
      serie.tage = tage;
    }
    return zoomRahmen("area", serie, values.length);
  }
  function tagesteile(items, einheit) {
    if (!items || !items.length) {
      return tagesteileRoh(items, einheit);
    }
    return zoomRahmen("tagesteile", {
      items: items,
      einheit: einheit || ""
    }, items.length);
  }
  function saeulenKurve(items, einheit) {
    if (!items || !items.length) {
      return saeulenKurveRoh(items, einheit);
    }
    return zoomRahmen("saeulen", {
      items: items,
      einheit: einheit || ""
    }, items.length);
  }
  function stapel(items, einheit) {
    if (!items || !items.length) {
      return stapelRoh(items, einheit);
    }
    return zoomRahmen("stapel", {
      items: items,
      einheit: einheit || ""
    }, items.length);
  }
  function bars(items, einheit) {
    if (!items || !items.length) {
      return barsRoh(items, einheit);
    }
    return zoomRahmen("balken", {
      items: items,
      einheit: einheit || ""
    }, items.length);
  }
  function donut(parts, centerValue, centerLabel) {
    var visible = parts.filter(function(p) {
      return p.value > 0;
    });
    var total = visible.reduce(function(s, p) {
      return s + p.value;
    }, 0);
    var cx = 130, cy = 130, r = 92, sw = 30;
    if (total <= 0) {
      return '<div class="empty">Keine Daten für dieses Diagramm</div>';
    }
    var C = 2 * Math.PI * r;
    var segs = "";
    if (visible.length === 1) {
      segs = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + visible[0].color + '" stroke-width="' + sw + '"><title>' + esc(visible[0].label) + "</title></circle>";
    } else {
      var off = 0;
      var gap = 3;
      segs = visible.map(function(p) {
        var len = C * (p.value / total);
        var el = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + p.color + '" stroke-width="' + sw + '" stroke-dasharray="' + Math.max(.5, len - gap).toFixed(2) + " " + (C - Math.max(.5, len - gap)).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + " " + cy + ')"><title>' + esc(p.label + ": " + Math.round(p.value / total * 100) + " %") + "</title></circle>";
        off += len;
        return el;
      }).join("");
    }
    var center = '<text x="' + cx + '" y="' + (cy - 2) + '" class="donut-val">' + esc(centerValue) + '</text><text x="' + cx + '" y="' + (cy + 24) + '" class="donut-lab">' + esc(centerLabel) + "</text>";
    var teileSatz = (parts || []).filter(function(p) {
      return p && p.value > 0;
    }).map(function(p) {
      return p.label + " " + p.value;
    }).join(", ");
    return '<svg viewBox="0 0 260 260" class="chart-donut" role="img" aria-label="' + esc("Kreisdiagramm" + (teileSatz ? ": " + teileSatz : "") + (centerValue ? ", zusammen " + centerValue + (centerLabel ? " " + centerLabel : "") : "")) + '">' + segs + center + "</svg>";
  }
  function chance(items) {
    if (!items || !items.length) {
      return '<div class="empty">Keine Daten für dieses Diagramm</div>';
    }
    var W = 640, H = 250, PL = 44, PR = 10, PT = 12, PB = 42;
    function Y(v) {
      return PT + (100 - v) * (H - PT - PB) / 100;
    }
    var schritt = (W - PL - PR) / items.length;
    var bw = Math.max(6, Math.min(40, schritt * .58));
    var gitterLinien = [ 0, 25, 50, 75, 100 ].map(function(v) {
      return '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="rgba(255,255,255,' + (v === 0 ? "0.30" : "0.08") + ')"/><text x="' + (PL - 7) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" class="ax ax-wert" text-anchor="end">' + v + " %</text>";
    }).join("");
    var balken = items.map(function(it, i) {
      var x = PL + i * schritt + schritt / 2;
      var gut = it.p >= it.impl;
      var blass = it.n < 10 ? ' opacity="0.4"' : "";
      return '<rect x="' + (x - bw / 2).toFixed(1) + '" y="' + Y(it.p).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(.5, Y(0) - Y(it.p)).toFixed(1) + '" rx="4" fill="' + (gut ? "var(--plus, #3ddc97)" : "var(--minus, #ff6b6b)") + '"' + blass + "><title>" + esc(it.label + ": " + Math.round(it.p) + " % gewonnen, nötig " + Math.round(it.impl) + " %, " + it.n + " Scheine") + '</title></rect><line x1="' + (x - bw / 2 - 4).toFixed(1) + '" x2="' + (x + bw / 2 + 4).toFixed(1) + '" y1="' + Y(it.impl).toFixed(1) + '" y2="' + Y(it.impl).toFixed(1) + '" stroke="var(--text, #f2f6f4)" stroke-width="2.5" stroke-linecap="round"' + blass + '/><text x="' + x.toFixed(1) + '" y="' + (H - PB + 16) + '" class="ax' + (i % 2 ? " ax-zwei" : "") + '">' + esc(String(it.label).replace(" bis ", "–").replace("ab ", "≥")) + "</text>";
    }).join("");
    return '<div class="chart-huelle"><svg viewBox="0 0 ' + W + " " + H + '" class="chart-bars chart-chance" role="img" aria-label="' + esc(ansage("Gewinnchance je Quote", items.map(function(it) {
      return it.label + ": " + Math.round(it.p) + " % gewonnen, nötig " + Math.round(it.impl) + " %";
    }), items.map(function(it) {
      return it.p;
    }))) + '">' + gitterLinien + balken + "</svg></div>";
  }
  function paare(items) {
    if (!items || !items.length) {
      return paareRoh(items);
    }
    return zoomRahmen("paare", {
      items: items
    }, items.length);
  }
  function paareRoh(items) {
    if (!items || !items.length) {
      return '<div class="empty">Keine Daten für dieses Diagramm</div>';
    }
    var W = 640, H = 240, PL = 56, PR = 12, PT = 14, PB = 30;
    var max = 0, min = 0;
    items.forEach(function(it) {
      max = Math.max(max, it.a || 0, it.b || 0);
      min = Math.min(min, it.b || 0);
    });
    if (max - min < 1) {
      max = min + 1;
    }
    function Y(v) {
      return PT + (max - v) * (H - PT - PB) / (max - min);
    }
    var schritt = (W - PL - PR) / items.length;
    var bw = Math.max(2, Math.min(14, schritt * .36));
    var null0 = Y(0);
    var balken = items.map(function(it, i) {
      var x = PL + i * schritt + schritt / 2;
      var a = Math.max(0, it.a || 0), b = it.b || 0;
      var ya = Y(a), yb = Y(b);
      return '<rect x="' + (x - bw - 1).toFixed(1) + '" y="' + ya.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(.5, null0 - ya).toFixed(1) + '" rx="2" fill="var(--neutral, #64748b)" opacity="0.8"><title>' + esc(it.label + ": Betrag " + Math.round(a)) + '</title></rect><rect x="' + (x + 1).toFixed(1) + '" y="' + Math.min(yb, null0).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(.5, Math.abs(null0 - yb)).toFixed(1) + '" rx="2" fill="' + (b >= 0 ? "var(--plus, #3ddc97)" : "var(--minus, #ff6b6b)") + '"><title>' + esc(it.label + ": Ergebnis " + Math.round(b)) + "</title></rect>";
    }).join("");
    var lab = items.map(function(it, i) {
      if (!zeigtMarke(i, items.length)) {
        return "";
      }
      return '<text x="' + (PL + i * schritt + schritt / 2).toFixed(1) + '" y="' + (H - 9) + '" class="ax">' + esc(it.label) + "</text>";
    }).join("");
    return '<div class="chart-huelle"><svg viewBox="0 0 ' + W + " " + H + '" class="chart-bars" role="img" aria-label="' + esc(ansage("Betrag und Ergebnis je Tag", items.map(function(it) {
      return it.label + ": Betrag " + Math.round(Number(it.a) || 0) + ", Ergebnis " + Math.round(Number(it.b) || 0);
    }), items.map(function(it) {
      return Number(it.b) || 0;
    }))) + '">' + gitter(min, max, Y, PL, W - PR, "EUR") + balken + lab + "</svg></div>";
  }
  function barsRoh(items, einheit) {
    if (!items || !items.length) {
      return '<div class="empty">Keine Daten</div>';
    }
    var W = 640, H = 250, P = 16, PB = 30, PT = 26, PL = 52;
    var maxPos = 0, maxNeg = 0, i;
    for (i = 0; i < items.length; i++) {
      if (items[i].value > maxPos) {
        maxPos = items[i].value;
      }
      if (-items[i].value > maxNeg) {
        maxNeg = -items[i].value;
      }
    }
    if (maxPos + maxNeg < 1) {
      maxPos = 1;
    }
    var scale = (H - PT - PB) / (maxPos + maxNeg);
    var zeroY = PT + maxPos * scale;
    var slot = (W - PL - P) / items.length;
    var bw = Math.min(46, slot * .55);
    var out = "";
    for (i = 0; i < items.length; i++) {
      var v = items[i].value;
      var x = PL + i * slot + (slot - bw) / 2;
      var h = Math.abs(v) * scale;
      var y = v >= 0 ? zeroY - h : zeroY;
      var col = v >= 0 ? "var(--plus, var(--green))" : "var(--minus, var(--red))";
      if (h < 2 && v !== 0) {
        h = 2;
        if (v >= 0) {
          y = zeroY - 2;
        }
      }
      out += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" rx="6" fill="' + col + '" opacity="0.9"><title>' + esc(items[i].title || items[i].label) + "</title></rect>";
      if (zeigtMarke(i, items.length)) {
        out += '<text x="' + (PL + i * slot + slot / 2).toFixed(1) + '" y="' + (H - 10) + '" class="ax">' + esc(items[i].label) + "</text>";
      }
      var vy = v >= 0 ? y - 7 : y + h + 15;
      out += '<text x="' + (PL + i * slot + slot / 2).toFixed(1) + '" y="' + vy.toFixed(1) + '" class="bar-val">' + esc(items[i].valueLabel || "") + "</text>";
    }
    out = gitter(-maxNeg, maxPos, function(w) {
      return zeroY - w * scale;
    }, PL, W - P, einheit || "") + out;
    var punkte = items.map(function(it, idx) {
      return [ Math.round(PL + idx * slot + slot / 2), Math.round(zeroY - (it.value >= 0 ? Math.abs(it.value) * scale : 0)), String(it.title || it.label || "") ];
    });
    var ablese = '<g class="ablese"><line class="ablese-linie" x1="0" y1="' + PT + '" x2="0" y2="' + (H - PB) + '"/><circle class="ablese-punkt" cx="0" cy="0" r="5"/></g>';
    return '<div class="chart-huelle"><svg viewBox="0 0 ' + W + " " + H + '" class="chart-bars' + (einheit && einheit !== "EUR" ? " bars-menge" : "") + '" role="img" aria-label="' + esc(ansage("Balkendiagramm", items.map(function(it) {
      return it.title || it.label;
    }), items.map(function(it) {
      return it.value;
    }))) + `" data-punkte='` + esc(JSON.stringify(punkte)) + "'>" + out + ablese + '</svg><div class="ablese-schild"></div></div>';
  }
  function spark(values, color) {
    if (!values || values.length < 2) {
      return "";
    }
    var W = 120, H = 34, P = 3;
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    if (max - min < 1) {
      max = min + 1;
    }
    var pts = values.map(function(v, i) {
      return [ P + i * (W - 2 * P) / (values.length - 1), P + (max - v) * (H - 2 * P) / (max - min) ];
    });
    var trendUp = values[values.length - 1] >= values[0];
    var col = color || (trendUp ? "var(--plus, var(--green))" : "var(--minus, var(--red))");
    return '<svg viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><path d="' + smooth(pts) + '" fill="none" stroke="' + col + '" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/></svg>';
  }
  function baender(o) {
    var B = (o.balken || []).filter(function(b) {
      return b && isFinite(b.wert);
    });
    var kopf = '<div class="qb-titel">' + esc(o.titel || "") + "</div>";
    if (!B.length) {
      return '<div class="qb">' + kopf + '<div class="empty">' + esc(o.leer || "Noch keine Daten") + "</div></div>";
    }
    var serie = {};
    for (var k in o) {
      if (k !== "titel" && k !== "hinweis" && k !== "zusatz") {
        serie[k] = o[k];
      }
    }
    serie.balken = B;
    var z0 = o.zonen && o.zonen[0] ? o.zonen[0][0] : null, fokus = 0;
    if (z0 !== null) {
      for (var i = 0; i < B.length; i++) {
        if (B[i].bis > z0) {
          fokus = i;
          break;
        }
      }
    }
    serie.fokus = fokus;
    delete serie.kasten;
    var fest = function(t) {
      return String(t).replace(/ %/g, " %").replace(/ = /g, " = ");
    };
    var chips = (o.kasten ? '<span class="qb-kasten-html">' + esc(fest(o.kasten)) + "</span>" : "") + (o.linieText ? '<span class="qb-linie-chip">' + esc(fest(o.linieText)) + "</span>" : "");
    return '<div class="qb">' + kopf + (o.zusatz || "") + (chips ? '<div class="qb-kasten-zeile">' + chips + "</div>" : "") + zoomRahmen("baender", serie, B.length) + '<div class="qb-detail" aria-live="polite">' + esc(o.hinweis || "Tippe auf einen Balken für seine Zahlen.") + "</div></div>";
  }
  var ACHS_ZAHL = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 0
  });
  function schrittVon(roh) {
    if (!(roh > 1)) {
      return 1;
    }
    var p = Math.pow(10, Math.floor(Math.log(roh) / Math.LN10)), r = roh / p;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p;
  }
  function baenderRoh(o, breite) {
    var B = o.balken || [];
    if (!B.length) {
      return '<div class="empty">Keine Stücke in diesem Ausschnitt</div>';
    }
    var W = Math.max(300, Math.round(breite || 900)), H = W < 520 ? 240 : 260;
    var fA = breitenFaktor("ax", 1), fW = breitenFaktor("wert", 1), fW2 = breitenFaktor("wert2", 1);
    var PL = o.yText ? 46 : 36, PR = 10, PT = 20, PB = 26;
    var xv = B[0].von, xb = B[B.length - 1].bis;
    var ymax = Math.max.apply(null, B.map(function(b) {
      return b.wert;
    }).concat([ o.linie || 0, 1 ]));
    var stufe = ymax > 60 ? 20 : ymax > 30 ? 10 : 5;
    var ymin = Math.min.apply(null, B.map(function(b) {
      return b.wert;
    }).concat([ 0 ]));
    var breit = ymin < 0 || ymax > 150;
    if (!breit) {
      ymin = 0;
      ymax = Math.ceil(ymax * 1.12 / stufe) * stufe;
    } else {
      var oben0 = Math.max.apply(null, B.map(function(b) {
        return b.wert;
      }).concat([ o.linie || 0, 0 ]));
      stufe = schrittVon((oben0 - ymin) / 5);
      ymax = oben0 > 0 ? Math.ceil(oben0 * 1.12 / stufe) * stufe : 0;
      ymin = ymin < 0 ? -Math.ceil(-ymin * 1.12 / stufe) * stufe : 0;
      var zl = Math.max(achsZahl(ymin).length, achsZahl(ymax).length) * 6.4 * fA;
      PL = Math.max(PL, Math.round((o.yText ? 20 : 4) + 6 + zl));
    }
    function X(q) {
      return PL + (q - xv) / (xb - xv) * (W - PL - PR);
    }
    function Y(v2) {
      return PT + (ymax - v2) / (ymax - ymin) * (H - PT - PB);
    }
    function achsZahl(v2) {
      return breit ? ACHS_ZAHL.format(v2) : String(v2);
    }
    var h = "", griffe = "";
    var ziehbar = !!o.ziehbar;
    (o.zonen || []).forEach(function(z) {
      var a = Math.max(z[0], xv), b = Math.min(z[1], xb);
      if (!(b > a)) {
        return;
      }
      var id = z[2] || "", innen = z[3] === "innen", echtA = z.length > 4 ? z[4] : z[0], echtB = z.length > 5 ? z[5] : z[1];
      var kann = ziehbar && !!id;
      var zieht2 = o.zieht && o.zieht.id === id;
      h += '<rect class="qb-zone' + (innen ? " qb-zone-innen" : "") + (zieht2 ? " qb-zone-zieht" : "") + '" x="' + X(a).toFixed(1) + '" y="' + PT + '" width="' + (X(b) - X(a)).toFixed(1) + '" height="' + (H - PT - PB) + '"' + (kann ? ' data-zgriff="mitte" data-zid="' + esc(id) + '"' : "") + "/>";
      [ echtA, echtB ].forEach(function(k, nr) {
        if (k >= xv - 1e-9 && k <= xb + 1e-9) {
          h += '<line class="qb-zone-rand' + (innen ? " qb-zone-rand-innen" : "") + '" x1="' + X(k).toFixed(1) + '" x2="' + X(k).toFixed(1) + '" y1="' + PT + '" y2="' + (H - PB) + '"/>';
          if (kann) {
            var mitteY = PT + (H - PT - PB) / 2 + (innen ? 22 : 0);
            griffe += '<rect class="qb-griff-knopf' + (innen ? " qb-griff-innen" : "") + '" x="' + (X(k) - 3.5).toFixed(1) + '" y="' + (mitteY - 13).toFixed(1) + '" width="7" height="26" rx="3.5" fill="#3ddc97" pointer-events="none"/><rect class="qb-griff" data-zgriff="' + (nr ? "bis" : "von") + '" data-zid="' + esc(id) + '" x="' + (X(k) - 12).toFixed(1) + '" y="' + PT + '" width="24" height="' + (H - PT - PB) + '" fill="#000" fill-opacity="0"><title>Kante ziehen</title></rect>';
          }
        }
      });
      if (kann && !innen && X(b) - X(a) >= 22) {
        var gm = (X(a) + X(b)) / 2;
        griffe += '<g class="qb-griff-mitte" data-zgriff="mitte" data-zid="' + esc(id) + '"><rect x="' + (gm - 17).toFixed(1) + '" y="' + (PT + 2) + '" width="34" height="14" rx="7" fill="var(--green, #3ddc97)" fill-opacity="0.35"/><path d="M' + (gm - 9).toFixed(1) + " " + (PT + 9) + "h18M" + (gm - 9).toFixed(1) + " " + (PT + 9) + "l3 -3M" + (gm - 9).toFixed(1) + " " + (PT + 9) + "l3 3M" + (gm + 9).toFixed(1) + " " + (PT + 9) + "l-3 -3M" + (gm + 9).toFixed(1) + " " + (PT + 9) + 'l-3 3" stroke="var(--green, #3ddc97)" stroke-width="1.6" fill="none" pointer-events="none"/><title>Bereich verschieben</title></g>';
      }
      if (zieht2) {
        griffe += '<text class="qb-zieh-text" x="' + ((X(a) + X(b)) / 2).toFixed(1) + '" y="' + (PT + 30) + '" text-anchor="middle">' + esc(o.zieht.text || "") + "</text>";
      }
    });
    for (var v = ymin; v <= ymax; v += stufe) {
      h += '<line class="qb-gitter' + (v === 0 ? " qb-null" : "") + '" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="qb-achse" x="' + (PL - 6) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + achsZahl(v) + "</text>";
    }
    var proEins = (W - PL - PR) / Math.max(.5, xb - xv);
    var sx = proEins < 34 ? 2 : proEins > 150 ? .5 : 1;
    for (var t = Math.ceil(xv / sx) * sx; t <= xb + 1e-9; t += sx) {
      h += '<text class="qb-achse" x="' + X(t).toFixed(1) + '" y="' + (H - PB + 16) + '" text-anchor="middle">' + String(Math.round(t * 100) / 100).replace(".", ",") + "</text>";
    }
    B.forEach(function(b, bi) {
      var x0 = X(b.von) + 1.2, x1 = X(b.bis) - 1.2, bw = Math.max(1, x1 - x0), y = Y(b.wert);
      var unter = b.wert < 0, ry = unter ? Y(0) : y, rh = unter ? y - Y(0) : Y(0) - y;
      h += '<rect class="qb-balken' + (b.klasse ? " " + esc(b.klasse) : "") + '" x="' + x0.toFixed(1) + '" y="' + ry.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(.8, rh).toFixed(1) + '" data-qb="' + esc(b.text || "") + '" tabindex="' + (bi === 0 ? "0" : "-1") + '" role="button" aria-label="' + esc(b.text || "") + '"><title>' + esc(b.text || "") + "</title></rect>";
      h += unter ? balkenZahlUnten(b, x0, x1, y) : balkenZahl(b, x0, x1, y);
    });
    if (isFinite(o.linie) && o.linie > 0) {
      h += '<line class="qb-linie" x1="' + PL + '" x2="' + (W - PR) + '" y1="' + Y(o.linie).toFixed(1) + '" y2="' + Y(o.linie).toFixed(1) + '"/>';
    }
    h += griffe;
    function balkenZahl(b, x0, x1, y) {
      if (!b.oben) {
        return "";
      }
      var bw = Math.max(1, x1 - x0), mx = (x0 + x1) / 2;
      var lang = String(b.oben).length * 6.3 * fW + 3;
      var langU = b.unten ? String(b.unten).length * 5.6 * fW2 + 3 : 0;
      if (bw >= lang) {
        var zwei = !!b.unten && bw >= langU;
        return '<text class="qb-wert" x="' + mx.toFixed(1) + '" y="' + (y - (zwei ? 4 + 9 * fW2 : 4)).toFixed(1) + '" text-anchor="middle">' + esc(b.oben) + "</text>" + (zwei ? '<text class="qb-wert qb-wert2" x="' + mx.toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle">' + esc(b.unten) + "</text>" : "");
      }
      var eng = bw < 9;
      var px = (mx + (eng ? 3.2 : 3.7)).toFixed(1);
      var hoch = lang - 3;
      var klasse = "qb-wert qb-wert-senk" + (eng ? " qb-wert-eng" : "");
      if (y - PT >= hoch + 6 || Y(0) - y < hoch + 8) {
        var py = (y - 4).toFixed(1);
        return '<text class="' + klasse + '" x="' + px + '" y="' + py + '" text-anchor="start" transform="rotate(-90 ' + px + " " + py + ')">' + esc(b.oben) + "</text>";
      }
      var pi = (y + 4).toFixed(1);
      return '<text class="' + klasse + ' qb-wert-innen" x="' + px + '" y="' + pi + '" text-anchor="end" transform="rotate(-90 ' + px + " " + pi + ')">' + esc(b.oben) + "</text>";
    }
    function balkenZahlUnten(b, x0, x1, y) {
      if (!b.oben) {
        return "";
      }
      var bw = Math.max(1, x1 - x0), mx = (x0 + x1) / 2, platz = H - PB - y;
      var lang = String(b.oben).length * 6.3 * fW + 3;
      var langU = b.unten ? String(b.unten).length * 5.6 * fW2 + 3 : 0;
      if (bw >= lang) {
        var zwei = !!b.unten && bw >= langU && platz >= 25 * fW2;
        return '<text class="qb-wert" x="' + mx.toFixed(1) + '" y="' + (y + 12 * fW).toFixed(1) + '" text-anchor="middle">' + esc(b.oben) + "</text>" + (zwei ? '<text class="qb-wert qb-wert2" x="' + mx.toFixed(1) + '" y="' + (y + 12 * fW + 11 * fW2).toFixed(1) + '" text-anchor="middle">' + esc(b.unten) + "</text>" : "");
      }
      var eng = bw < 9;
      var px = (mx + (eng ? 3.2 : 3.7)).toFixed(1);
      var hoch = lang - 3;
      var klasse = "qb-wert qb-wert-senk" + (eng ? " qb-wert-eng" : "");
      if (platz >= hoch + 6 || y - Y(0) < hoch + 8) {
        var py = (y + 4).toFixed(1);
        return '<text class="' + klasse + '" x="' + px + '" y="' + py + '" text-anchor="end" transform="rotate(-90 ' + px + " " + py + ')">' + esc(b.oben) + "</text>";
      }
      var pi = (y - 4).toFixed(1);
      return '<text class="' + klasse + ' qb-wert-innen" x="' + px + '" y="' + pi + '" text-anchor="start" transform="rotate(-90 ' + px + " " + pi + ')">' + esc(b.oben) + "</text>";
    }
    if (o.yText) {
      h += '<text class="qb-achse" x="12" y="' + ((PT + H - PB) / 2).toFixed(1) + '" text-anchor="middle" transform="rotate(-90 12 ' + ((PT + H - PB) / 2).toFixed(1) + ')">' + esc(o.yText) + "</text>";
    }
    return '<svg viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" class="qb-bild' + (ziehbar ? " qb-ziehbar" : "") + '" role="group" aria-label="' + esc("Quoten-Stücke, " + B.length + (B.length === 1 ? " Stück" : " Stücke") + " von Quote " + String(Math.round(xv * 100) / 100).replace(".", ",") + " bis " + String(Math.round(xb * 100) / 100).replace(".", ",") + ". Mit den Pfeiltasten von Stück zu Stück.") + '" data-xv="' + xv + '" data-xb="' + xb + '" data-pl="' + PL + '" data-pr="' + PR + '">' + h + "</svg>";
  }
  function baenderZeigen(el) {
    var rahmen = el.closest(".qb");
    if (!rahmen) {
      return;
    }
    var d = rahmen.querySelector(".qb-detail");
    if (d) {
      d.textContent = el.getAttribute("data-qb") || "";
    }
    Array.prototype.forEach.call(rahmen.querySelectorAll(".qb-balken.an"), function(x) {
      x.classList.remove("an");
    });
    el.classList.add("an");
  }
  document.addEventListener("click", function(ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest("[data-qb]") : null;
    if (!el && ev.target && ev.target.closest && ev.target.closest(".qb-griff") && document.elementsFromPoint) {
      el = document.elementsFromPoint(ev.clientX, ev.clientY).filter(function(x) {
        return x.hasAttribute && x.hasAttribute("data-qb");
      })[0] || null;
    }
    if (el) {
      baenderZeigen(el);
    }
  });
  document.addEventListener("mouseover", function(ev) {
    if (!window.matchMedia || !window.matchMedia("(pointer: fine)").matches) {
      return;
    }
    var el = ev.target && ev.target.closest ? ev.target.closest("[data-qb]") : null;
    if (el) {
      baenderZeigen(el);
    }
  });
  document.addEventListener("keydown", function(ev) {
    var el = ev.target;
    if ((ev.key === "Enter" || ev.key === " ") && el && el.getAttribute && el.hasAttribute("data-qb")) {
      ev.preventDefault();
      baenderZeigen(el);
    }
    if (!el || !el.hasAttribute || !el.hasAttribute("data-qb") || !/^(ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Home|End)$/.test(ev.key)) {
      return;
    }
    var bild = el.closest ? el.closest("svg") : null;
    var alle = bild ? Array.prototype.slice.call(bild.querySelectorAll("[data-qb]")) : [];
    var i = alle.indexOf(el);
    if (i < 0) {
      return;
    }
    var j = ev.key === "Home" ? 0 : ev.key === "End" ? alle.length - 1 : i + (ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 1);
    j = Math.max(0, Math.min(alle.length - 1, j));
    ev.preventDefault();
    if (j === i) {
      return;
    }
    alle.forEach(function(x, k) {
      x.setAttribute("tabindex", k === j ? "0" : "-1");
    });
    try {
      alle[j].focus();
    } catch (e) {}
    baenderZeigen(alle[j]);
  });
  return {
    baender: baender,
    area: area,
    donut: donut,
    bars: bars,
    spark: spark,
    saeulenKurve: saeulenKurve,
    paare: paare,
    chance: chance,
    stapel: stapel,
    areaRoh: areaRoh,
    saeulenKurveRoh: saeulenKurveRoh,
    barsRoh: barsRoh,
    stapelRoh: stapelRoh,
    tagesteile: tagesteile,
    tagesteileRoh: tagesteileRoh
  };
}();
