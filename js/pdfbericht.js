"use strict";

var PdfBericht = function() {
  var BREITE_R = [ 278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584 ];
  var BREITE_B = [ 278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584 ];
  var HOCH = {
    128: [ 556, 556 ],
    132: [ 333, 500 ],
    133: [ 1e3, 1e3 ],
    139: [ 333, 333 ],
    145: [ 222, 278 ],
    146: [ 222, 278 ],
    147: [ 333, 500 ],
    148: [ 333, 500 ],
    149: [ 350, 350 ],
    150: [ 556, 556 ],
    155: [ 333, 333 ],
    160: [ 278, 278 ],
    167: [ 556, 556 ],
    176: [ 400, 400 ],
    177: [ 584, 584 ],
    178: [ 333, 333 ],
    183: [ 278, 278 ],
    196: [ 667, 722 ],
    214: [ 778, 778 ],
    215: [ 584, 584 ],
    216: [ 778, 778 ],
    220: [ 722, 722 ],
    223: [ 611, 611 ],
    228: [ 556, 556 ],
    233: [ 556, 556 ],
    246: [ 556, 611 ],
    247: [ 584, 584 ],
    252: [ 556, 611 ]
  };
  var SONDER = {
    8364: 128,
    8222: 132,
    8230: 133,
    8249: 139,
    8216: 145,
    8217: 146,
    8220: 147,
    8221: 148,
    8226: 149,
    8211: 150,
    8250: 155,
    8239: 160,
    8201: 32
  };
  function bytes(t) {
    t = String(t == null ? "" : t).replace(/−/g, "-").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/→/g, "->").replace(/[✓✔✖✗]/g, "");
    var o = [];
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      if (c >= 55296 && c <= 56319) {
        i++;
        continue;
      }
      if (c < 32) {
        o.push(32);
        continue;
      }
      if (c < 127) {
        o.push(c);
        continue;
      }
      if (c >= 160 && c <= 255) {
        o.push(c);
        continue;
      }
      if (SONDER[c] !== void 0) {
        o.push(SONDER[c]);
      }
    }
    return o;
  }
  function breiteB(b, gr, fett) {
    var s = 0, T = fett ? BREITE_B : BREITE_R;
    for (var i = 0; i < b.length; i++) {
      var c = b[i];
      s += c >= 32 && c <= 126 ? T[c - 32] : HOCH[c] ? HOCH[c][fett ? 1 : 0] : 556;
    }
    return s * gr / 1e3;
  }
  function breite(t, gr, fett) {
    return breiteB(bytes(t), gr, fett);
  }
  function pdfStr(b) {
    var o = "";
    for (var i = 0; i < b.length; i++) {
      var c = b[i];
      if (c === 40 || c === 41 || c === 92) {
        o += "\\" + String.fromCharCode(c);
      } else if (c < 32 || c > 126) {
        o += "\\" + ("00" + c.toString(8)).slice(-3);
      } else {
        o += String.fromCharCode(c);
      }
    }
    return o;
  }
  var SB = 595.28, SH = 841.89;
  var RL = 40, RR = 40, OBEN = 62, UNTEN = 50;
  var FARBE = {
    text: [ .07, .11, .1 ],
    leise: [ .36, .42, .4 ],
    blass: [ .55, .6, .58 ],
    linie: [ .87, .9, .89 ],
    karte: [ .962, .972, .968 ],
    weiss: [ 1, 1, 1 ],
    zebra: [ .945, .958, .952 ],
    gruen: [ .08, .55, .37 ],
    gruenBalken: [ .2, .78, .53 ],
    gruenFlaeche: [ .87, .96, .92 ],
    gruenLinie: [ .24, .86, .59 ],
    rot: [ .8, .22, .24 ],
    rotBalken: [ .9, .35, .36 ],
    rotFlaeche: [ .99, .91, .91 ],
    blau: [ .27, .55, .9 ],
    gelb: [ .93, .67, .14 ],
    teal: [ .15, .7, .66 ],
    grau: [ .7, .75, .73 ],
    grauHell: [ .86, .89, .88 ],
    dunkel: [ .027, .047, .043 ],
    dunkel2: [ .06, .1, .09 ],
    hinweis: [ 1, .97, .9 ],
    hinweisRand: [ .93, .67, .14 ]
  };
  function n2(v) {
    v = Number(v);
    if (!isFinite(v)) {
      v = 0;
    }
    return (Math.round(v * 100) / 100).toString();
  }
  function fl(c) {
    return n2(c[0]) + " " + n2(c[1]) + " " + n2(c[2]) + " rg";
  }
  function st(c) {
    return n2(c[0]) + " " + n2(c[1]) + " " + n2(c[2]) + " RG";
  }
  function PY(y) {
    return SH - y;
  }
  function Bau(titel, programm, erstellt) {
    this.titel = titel;
    this.programm = programm;
    this.erstellt = erstellt;
    this.seiten = [];
    this.y = 0;
    this.rahmen = [ {
      x: RL,
      w: SB - RL - RR
    } ];
    this.karten = [];
    this.abschnitt = "";
  }
  var P = Bau.prototype;
  P.r = function() {
    return this.rahmen[this.rahmen.length - 1];
  };
  P.ops = function() {
    return this.seiten[this.seiten.length - 1].ops;
  };
  P.op = function(s) {
    this.ops().push(s);
  };
  P.unten = function() {
    return SH - UNTEN;
  };
  P.neueSeite = function() {
    var i;
    for (i = this.karten.length - 1; i >= 0; i--) {
      this.karteHintergrund(this.karten[i], Math.min(this.y + 4, this.unten() + 6), true);
    }
    this.seiten.push({
      ops: []
    });
    if (this.seiten.length > 1) {
      this.kopfzeile();
    }
    this.y = OBEN;
    for (i = 0; i < this.karten.length; i++) {
      var k = this.karten[i];
      k.seite = this.seiten.length - 1;
      k.index = this.ops().length;
      k.yStart = this.y - 6;
      k.fort = true;
    }
    if (this.karten.length) {
      this.y += 6;
    }
  };
  P.platz = function(h) {
    if (this.y + h > this.unten()) {
      this.neueSeite();
      return true;
    }
    return false;
  };
  P.rechteck = function(x, y, w, h, fuell, rand, radius, dicke) {
    if (w <= 0 || h <= 0) {
      return;
    }
    var s = "";
    if (fuell) {
      s += fl(fuell) + " ";
    }
    if (rand) {
      s += st(rand) + " " + n2(dicke || .6) + " w ";
    }
    s += radius ? rundPfad(x, y, w, h, radius) : n2(x) + " " + n2(PY(y + h)) + " " + n2(w) + " " + n2(h) + " re";
    s += fuell && rand ? " B" : fuell ? " f" : " S";
    this.op(s);
  };
  P.linie = function(x1, y1, x2, y2, farbe, dicke, strich) {
    this.op((strich ? "[" + strich + "] 0 d " : "") + st(farbe) + " " + n2(dicke || .5) + " w " + n2(x1) + " " + n2(PY(y1)) + " m " + n2(x2) + " " + n2(PY(y2)) + " l S" + (strich ? " [] 0 d" : ""));
  };
  P.text = function(t, x, y, gr, fett, farbe, ausr, maxB, abstand) {
    var b = bytes(t);
    if (!b.length) {
      return 0;
    }
    var w = breiteB(b, gr, fett);
    if (maxB && w > maxB + .5) {
      var punkte = bytes("…");
      while (b.length && breiteB(b.concat(punkte), gr, fett) > maxB) {
        b.pop();
      }
      b = b.concat(punkte);
      w = breiteB(b, gr, fett);
    }
    var xx = ausr === "r" ? x - w : ausr === "m" ? x - w / 2 : x;
    this.op("BT /" + (fett ? "F2" : "F1") + " " + n2(gr) + " Tf " + fl(farbe || FARBE.text) + (abstand ? " " + n2(abstand) + " Tc" : "") + " 1 0 0 1 " + n2(xx) + " " + n2(PY(y)) + " Tm (" + pdfStr(b) + ") Tj" + (abstand ? " 0 Tc" : "") + " ET");
    return w;
  };
  P.textHoch = function(t, x, y, gr, fett, farbe) {
    var b = bytes(t);
    if (!b.length) {
      return;
    }
    this.op("BT /" + (fett ? "F2" : "F1") + " " + n2(gr) + " Tf " + fl(farbe || FARBE.text) + " 0 1 -1 0 " + n2(x) + " " + n2(PY(y)) + " Tm (" + pdfStr(b) + ") Tj ET");
  };
  function rundPfad(x, y, w, h, r) {
    var X0 = x, X1 = x + w, Y0 = PY(y + h), Y1 = PY(y);
    r = Math.min(r, w / 2, h / 2);
    var k = .5523 * r;
    return [ n2(X0 + r) + " " + n2(Y0) + " m", n2(X1 - r) + " " + n2(Y0) + " l", n2(X1 - r + k) + " " + n2(Y0) + " " + n2(X1) + " " + n2(Y0 + r - k) + " " + n2(X1) + " " + n2(Y0 + r) + " c", n2(X1) + " " + n2(Y1 - r) + " l", n2(X1) + " " + n2(Y1 - r + k) + " " + n2(X1 - r + k) + " " + n2(Y1) + " " + n2(X1 - r) + " " + n2(Y1) + " c", n2(X0 + r) + " " + n2(Y1) + " l", n2(X0 + r - k) + " " + n2(Y1) + " " + n2(X0) + " " + n2(Y1 - r + k) + " " + n2(X0) + " " + n2(Y1 - r) + " c", n2(X0) + " " + n2(Y0 + r) + " l", n2(X0) + " " + n2(Y0 + r - k) + " " + n2(X0 + r - k) + " " + n2(Y0) + " " + n2(X0 + r) + " " + n2(Y0) + " c h" ].join(" ");
  }
  function zeilenAus(laeufe, gr, maxB) {
    var worte = [];
    laeufe.forEach(function(L) {
      String(L.t).split(/(\s+)/).forEach(function(w) {
        if (!w) {
          return;
        }
        worte.push({
          t: /^\s+$/.test(w) ? " " : w,
          fett: L.fett,
          farbe: L.farbe,
          leer: /^\s+$/.test(w)
        });
      });
    });
    var zeilen = [], z = [], b = 0;
    worte.forEach(function(w) {
      var wb = breite(w.t, gr, w.fett);
      if (w.leer) {
        if (z.length && !z[z.length - 1].leer) {
          z.push(w);
          b += wb;
        }
        return;
      }
      if (b + wb > maxB && z.length) {
        while (z.length && z[z.length - 1].leer) {
          z.pop();
        }
        zeilen.push(z);
        z = [];
        b = 0;
      }
      while (wb > maxB && w.t.length > 1) {
        var n = w.t.length;
        while (n > 1 && breite(w.t.slice(0, n), gr, w.fett) > maxB) {
          n--;
        }
        zeilen.push([ {
          t: w.t.slice(0, n),
          fett: w.fett,
          farbe: w.farbe
        } ]);
        w = {
          t: w.t.slice(n),
          fett: w.fett,
          farbe: w.farbe
        };
        wb = breite(w.t, gr, w.fett);
      }
      z.push(w);
      b += wb;
    });
    while (z.length && z[z.length - 1].leer) {
      z.pop();
    }
    if (z.length) {
      zeilen.push(z);
    }
    return zeilen;
  }
  P.absatz = function(laeufe, gr, farbe, nach, ausr) {
    if (typeof laeufe === "string") {
      laeufe = [ {
        t: laeufe
      } ];
    }
    var R = this.r(), lh = gr * 1.38, self = this;
    zeilenAus(laeufe, gr, R.w).forEach(function(z) {
      self.platz(lh);
      var w = 0;
      z.forEach(function(s) {
        w += breite(s.t, gr, s.fett);
      });
      var x = ausr === "m" ? R.x + (R.w - w) / 2 : R.x;
      z.forEach(function(s) {
        x += self.text(s.t, x, self.y + gr, gr, s.fett, s.farbe || farbe);
      });
      self.y += lh;
    });
    this.y += nach === void 0 ? 4 : nach;
  };
  P.karteAuf = function(titel, unter) {
    this.platz(titel ? 46 : 24);
    var R = this.r();
    var k = {
      seite: this.seiten.length - 1,
      index: this.ops().length,
      yStart: this.y,
      x: R.x,
      w: R.w
    };
    this.karten.push(k);
    this.rahmen.push({
      x: R.x + 12,
      w: R.w - 24
    });
    this.y += 12;
    if (titel) {
      this.text(titel, R.x + 12, this.y + 10.5, 11, true, FARBE.text, "l", R.w - 24);
      this.y += 15;
      if (unter) {
        this.absatz(unter, 7.6, FARBE.leise, 2);
      }
      this.y += 3;
    }
  };
  P.karteZu = function() {
    var k = this.karten.pop();
    this.rahmen.pop();
    this.y += 8;
    this.karteHintergrund(k, this.y, false);
    this.y += 10;
  };
  P.karteHintergrund = function(k, yEnde, offen) {
    var h = yEnde - k.yStart;
    if (h <= 2) {
      return;
    }
    var s = fl(FARBE.karte) + " " + st(FARBE.linie) + " 0.6 w " + rundPfad(k.x, k.yStart, k.w, h, offen || k.fort ? 4 : 9) + " B";
    this.seiten[k.seite].ops.splice(k.index, 0, s);
  };
  P.titelband = function(unter) {
    this.seiten.push({
      ops: []
    });
    var h = 128;
    this.rechteck(0, 0, SB, h, FARBE.dunkel);
    this.rechteck(0, h - 3, SB, 3, FARBE.gruenLinie);
    var x = RL, y0 = 30, s = 44;
    this.op(fl(FARBE.gruenLinie) + " " + n2(x + s * .5) + " " + n2(PY(y0)) + " m " + n2(x + s * .94) + " " + n2(PY(y0 + s * .86)) + " l " + n2(x + s * .76) + " " + n2(PY(y0 + s * .86)) + " l " + n2(x + s * .5) + " " + n2(PY(y0 + s * .3)) + " l " + n2(x + s * .24) + " " + n2(PY(y0 + s * .86)) + " l " + n2(x + s * .06) + " " + n2(PY(y0 + s * .86)) + " l h f");
    this.rechteck(x + s * .1, y0 + s * .94, s * .8, 2.2, [ .16, .45, .33 ]);
    this.text("COMMONS", x + s + 12, y0 + 16, 13, true, FARBE.gruenLinie, "l", 0, 2.2);
    var platzT = SB - RR - (x + s + 12), grT = 21;
    while (grT > 13 && breite(this.titel, grT, true) > platzT) {
      grT -= .5;
    }
    this.text(this.titel, x + s + 12, y0 + 40, grT, true, FARBE.weiss, "l", platzT);
    this.text(unter || "", x + s + 12, y0 + 58, 9, false, [ .66, .74, .71 ], "l", SB - RL - RR - s - 12);
    this.text("Erstellt " + this.erstellt, SB - RR, y0 + 16, 8, false, [ .66, .74, .71 ], "r");
    this.y = h + 22;
  };
  P.kopfzeile = function() {
    this.text("COMMONS", RL, 30, 8, true, FARBE.gruen, "l", 0, 1.4);
    this.text(this.titel + (this.abschnitt ? " · " + this.abschnitt : ""), SB - RR, 30, 7.5, false, FARBE.leise, "r", SB - RL - RR - 80);
    this.linie(RL, 38, SB - RR, 38, FARBE.linie, .6);
  };
  P.fusszeilen = function() {
    var n = this.seiten.length, self = this;
    this.seiten.forEach(function(s, i) {
      var y = SH - 26;
      s.ops.push(st(FARBE.linie) + " 0.6 w " + n2(RL) + " " + n2(PY(y - 11)) + " m " + n2(SB - RR) + " " + n2(PY(y - 11)) + " l S");
      var a = self.ops;
      self.ops = function() {
        return s.ops;
      };
      self.text("COMMONS · " + self.programm + " · " + self.erstellt, RL, y, 7, false, FARBE.blass);
      self.text("Seite " + (i + 1) + " von " + n, SB - RR, y, 7, false, FARBE.blass, "r");
      self.ops = a;
    });
  };
  P.abschnittAuf = function(name, unter) {
    this.abschnitt = name;
    if (this.seiten.length && this.y > OBEN + 2 && !(this.seiten.length === 1 && this.y <= 160)) {
      this.neueSeite();
    } else if (!this.seiten.length) {
      this.neueSeite();
    }
    this.abschnittKopf(name, unter);
  };
  P.abschnittKopf = function(name, unter) {
    var R = this.r(), gr = 17;
    while (gr > 11 && breite(name, gr, true) > R.w - 12) {
      gr -= .5;
    }
    this.rechteck(R.x, this.y + 2, 4, 20, FARBE.gruenLinie, null, 2);
    this.text(name, R.x + 12, this.y + 18, gr, true, FARBE.text, "l", R.w - 12);
    this.y += 28;
    if (unter) {
      this.absatz(unter, 8, FARBE.leise, 4);
    }
    this.y += 6;
  };
  var ZAHL0 = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 0
  });
  var ZAHL1 = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 1
  });
  function achsenSchritt(min, max, n) {
    var span = max - min;
    if (!(span > 0)) {
      span = 4;
    }
    var roh = span / n, p = Math.pow(10, Math.floor(Math.log(roh) / Math.LN10)), f = roh / p;
    var s = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
    var lo = Math.floor(min / s) * s, hi = Math.ceil(max / s) * s;
    if (!(hi > lo)) {
      hi = lo + s;
    }
    return {
      lo: lo,
      hi: hi,
      s: s
    };
  }
  function achsenText(v, s) {
    return (s < 1 ? ZAHL1 : ZAHL0).format(Math.abs(v) < 1e-9 ? 0 : v);
  }
  function zahl(v) {
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  P.raster = function(x0, yTop, w, h, PL, PT, PB, lo, hi, s, einheit) {
    var self = this;
    function Y(v2) {
      return yTop + PT + (hi - v2) / (hi - lo) * (h - PT - PB);
    }
    for (var v = lo; v <= hi + s * .001; v += s) {
      var yy = Y(v);
      self.linie(x0 + PL, yy, x0 + w, yy, Math.abs(v) < 1e-9 ? FARBE.grau : FARBE.linie, Math.abs(v) < 1e-9 ? .7 : .45);
      self.text(achsenText(v, s), x0 + PL - 4, yy + 2.3, 6.2, false, FARBE.blass, "r");
    }
    if (einheit) {
      self.text(einheit === "EUR" ? "€" : einheit, x0, yTop + 5, 6, true, FARBE.blass, "l");
    }
    return Y;
  };
  P.xBeschriftung = function(labels, X, y, maxAnz) {
    var n = labels.length;
    if (!n) {
      return;
    }
    var schritt = Math.max(1, Math.ceil(n / (maxAnz || 8)));
    for (var i = 0; i < n; i += schritt) {
      this.text(String(labels[i] || ""), X(i), y, 6.2, false, FARBE.blass, "m");
    }
  };
  P.diagramm = function(art, s) {
    if (!s) {
      return;
    }
    if (art === "baender") {
      return this.baender(s);
    }
    if (art === "area") {
      return this.flaeche(s);
    }
    if (art === "balken") {
      return this.balken(s);
    }
    if (art === "stapel") {
      return this.stapel(s);
    }
    if (art === "paare") {
      return this.paare(s);
    }
    return this.saeulen(s);
  };
  var BAND_FARBE = {
    zone: "gruenBalken",
    mehr: "gruenBalken",
    weniger: "gelb",
    aus: "grauHell",
    gewinn: "gruenBalken",
    verlust: "rotBalken",
    "": "grau"
  };
  P.baender = function(s) {
    var B = (s.balken || []).filter(function(b) {
      return b && isFinite(b.wert);
    });
    if (!B.length) {
      return;
    }
    var h = 150, PL = 30, PT = 14, PB = 18;
    this.platz(h + 8);
    var R = this.r(), x0 = R.x, w = R.w, yTop = this.y, self = this;
    var xv = B[0].von, xb = B[B.length - 1].bis;
    var ymax = Math.max.apply(null, B.map(function(b) {
      return b.wert;
    }).concat([ s.linie || 0, 1 ]));
    var stufe = ymax > 60 ? 20 : ymax > 30 ? 10 : 5;
    ymax = Math.ceil(ymax * 1.15 / stufe) * stufe;
    function X(q) {
      return x0 + PL + (q - xv) / (xb - xv) * (w - PL - 2);
    }
    function Y(v2) {
      return yTop + PT + (ymax - v2) / ymax * (h - PT - PB);
    }
    (s.zonen || []).forEach(function(z) {
      var a = Math.max(z[0], xv), b = Math.min(z[1], xb);
      if (!(b > a)) {
        return;
      }
      self.rechteck(X(a), Y(ymax), X(b) - X(a), Y(0) - Y(ymax), FARBE.gruenFlaeche);
      [ z[0], z[1] ].forEach(function(k) {
        if (k >= xv && k <= xb) {
          self.linie(X(k), Y(ymax), X(k), Y(0), FARBE.gruenLinie, .7, "2 2");
        }
      });
    });
    for (var v = 0; v <= ymax; v += stufe) {
      this.linie(x0 + PL, Y(v), x0 + w, Y(v), v === 0 ? FARBE.grau : FARBE.linie, v === 0 ? .7 : .45);
      this.text(String(v), x0 + PL - 4, Y(v) + 2.3, 6.2, false, FARBE.blass, "r");
    }
    B.forEach(function(b) {
      var bx0 = X(b.von) + .8, bx1 = X(b.bis) - .8, bw = Math.max(.8, bx1 - bx0), y1 = Y(b.wert);
      self.rechteck(bx0, y1, bw, Math.max(.6, Y(0) - y1), FARBE[BAND_FARBE[b.klasse || ""] || "grau"], null, bw > 6 ? 1.5 : 0);
      if (b.oben) {
        var tb = breite(b.oben, 5.8, true);
        if (bw >= tb + 1) {
          self.text(b.oben, (bx0 + bx1) / 2, y1 - (b.unten && bw >= breite(b.unten, 5.2) ? 8 : 2.5), 5.8, true, FARBE.text, "m");
          if (b.unten && bw >= breite(b.unten, 5.2)) {
            self.text(b.unten, (bx0 + bx1) / 2, y1 - 2.2, 5.2, false, FARBE.leise, "m");
          }
        } else if (bw >= 4.5) {
          self.textHoch(b.oben, (bx0 + bx1) / 2 + 2, y1 - 2, 5.4, true, FARBE.text);
        }
      }
    });
    if (isFinite(s.linie) && s.linie > 0) {
      this.linie(x0 + PL, Y(s.linie), x0 + w, Y(s.linie), FARBE.rot, .8, "3 2");
      if (s.linieText) {
        this.text(s.linieText, x0 + w, Y(s.linie) - 2.5, 6, true, FARBE.rot, "r");
      }
    }
    var span = xb - xv, sx = span > 12 ? 2 : span > 4 ? 1 : .5;
    for (var t = Math.ceil(xv / sx) * sx; t <= xb + 1e-9; t += sx) {
      this.text(String(Math.round(t * 100) / 100).replace(".", ","), X(t), Y(0) + 9, 6.2, false, FARBE.blass, "m");
    }
    if (s.yText) {
      this.textHoch(s.yText, x0 + 7, Y(0) - 2, 5.6, false, FARBE.blass);
    }
    this.y += h + 6;
  };
  P.flaeche = function(s) {
    var V = (s.values || []).map(zahl);
    if (V.length === 1 && V[0] !== null) {
      V = [ V[0], V[0] ];
      s = Object.assign({}, s, {
        labels: [ (s.labels || [])[0] || "", (s.labels || [])[0] || "" ]
      });
    }
    if (V.filter(function(v) {
      return v !== null;
    }).length < 2) {
      return;
    }
    var h = 140, PL = 40, PT = 14, PB = 18;
    this.platz(h + 8);
    var R = this.r(), x0 = R.x, w = R.w, yTop = this.y, self = this;
    var gut = V.filter(function(v) {
      return v !== null;
    });
    var A = achsenSchritt(Math.min(0, Math.min.apply(null, gut)), Math.max(0, Math.max.apply(null, gut)), 4);
    var Y = this.raster(x0, yTop, w, h, PL, PT, PB, A.lo, A.hi, A.s, s.einheit);
    var n = V.length;
    function X(i2) {
      return x0 + PL + 4 + (n === 1 ? 0 : i2 / (n - 1)) * (w - PL - 8);
    }
    var y0 = Y(0);
    for (var i = 0; i < n - 1; i++) {
      var a = V[i], b = V[i + 1];
      if (a === null || b === null) {
        continue;
      }
      var stuecke = [];
      if (a >= 0 === b >= 0) {
        stuecke.push([ X(i), a, X(i + 1), b ]);
      } else {
        var t = a / (a - b), xm = X(i) + t * (X(i + 1) - X(i));
        stuecke.push([ X(i), a, xm, 0 ], [ xm, 0, X(i + 1), b ]);
      }
      stuecke.forEach(function(p) {
        var pos = p[1] + p[3] >= 0;
        self.op(fl(pos ? FARBE.gruenFlaeche : FARBE.rotFlaeche) + " " + n2(p[0]) + " " + n2(PY(y0)) + " m " + n2(p[0]) + " " + n2(PY(Y(p[1]))) + " l " + n2(p[2]) + " " + n2(PY(Y(p[3]))) + " l " + n2(p[2]) + " " + n2(PY(y0)) + " l h f");
        self.op(st(pos ? FARBE.gruen : FARBE.rot) + " 1.3 w 1 J 1 j " + n2(p[0]) + " " + n2(PY(Y(p[1]))) + " m " + n2(p[2]) + " " + n2(PY(Y(p[3]))) + " l S 0 J 0 j");
      });
    }
    var letzt = n - 1;
    while (letzt > 0 && V[letzt] === null) {
      letzt--;
    }
    if (V[letzt] !== null) {
      var lx = X(letzt), ly = Y(V[letzt]), lw = V[letzt] >= 0 ? FARBE.gruen : FARBE.rot;
      this.op(fl(lw) + " " + rundPfad(lx - 2.2, ly - 2.2, 4.4, 4.4, 2.2) + " f");
      var et = ZAHL0.format(V[letzt]) + (s.einheit === "EUR" ? " €" : ""), eb = breite(et, 6.6, true);
      this.rechteck(lx - 8 - eb, ly - 13, eb + 6, 10, FARBE.weiss, FARBE.linie, 3, .5);
      this.text(et, lx - 5, ly - 5.5, 6.6, true, lw, "r");
    }
    this.xBeschriftung(s.labels || [], X, yTop + h - 5, 8);
    this.y += h + 6;
  };
  P.balken = function(s) {
    var I = (s.items || []).filter(Boolean);
    if (!I.length) {
      return;
    }
    var h = 130, PL = 40, PT = 14, PB = 18;
    this.platz(h + 8);
    var R = this.r(), x0 = R.x, w = R.w, yTop = this.y, self = this;
    var W = I.map(function(it) {
      return zahl(it.value) || 0;
    });
    var A = achsenSchritt(Math.min(0, Math.min.apply(null, W)), Math.max(0, Math.max.apply(null, W)), 4);
    var Y = this.raster(x0, yTop, w, h, PL, PT, PB, A.lo, A.hi, A.s, s.einheit);
    var slot = (w - PL - 4) / I.length, bw = Math.max(.8, Math.min(16, slot * .62));
    function X(i) {
      return x0 + PL + 2 + i * slot + slot / 2;
    }
    I.forEach(function(it, i) {
      var v = W[i], ya = Y(Math.max(0, v)), yb = Y(Math.min(0, v));
      self.rechteck(X(i) - bw / 2, ya, bw, Math.max(.6, yb - ya), v >= 0 ? FARBE.gruenBalken : FARBE.rotBalken, null, bw > 5 ? 1.2 : 0);
    });
    this.xBeschriftung(I.map(function(it) {
      return it.label;
    }), X, yTop + h - 5, 8);
    this.y += h + 6;
  };
  var STAPEL_FARBE = {
    "stapel-gewonnen": "gruenBalken",
    "stapel-verloren": "rotBalken",
    "stapel-offen": "blau",
    "stapel-unklar": "grauHell",
    "stapel-betrag": "teal"
  };
  P.stapel = function(s) {
    var I = (s.items || []).filter(Boolean);
    if (!I.length) {
      return;
    }
    var h = 130, PL = 40, PT = 14, PB = 18;
    this.platz(h + 8);
    var R = this.r(), x0 = R.x, w = R.w, yTop = this.y, self = this;
    var hoch = 1;
    I.forEach(function(it) {
      var sm = 0;
      (it.teile || []).forEach(function(t) {
        sm += Math.max(0, zahl(t.wert) || 0);
      });
      if (sm > hoch) {
        hoch = sm;
      }
    });
    var A = achsenSchritt(0, hoch, 4);
    var Y = this.raster(x0, yTop, w, h, PL, PT, PB, 0, A.hi, A.s, s.einheit);
    var slot = (w - PL - 4) / I.length, bw = Math.max(.8, Math.min(16, slot * .62));
    function X(i) {
      return x0 + PL + 2 + i * slot + slot / 2;
    }
    I.forEach(function(it, i) {
      var unten = 0;
      (it.teile || []).forEach(function(t) {
        var v = Math.max(0, zahl(t.wert) || 0);
        if (!v) {
          return;
        }
        self.rechteck(X(i) - bw / 2, Y(unten + v), bw, Math.max(.4, Y(unten) - Y(unten + v)), FARBE[STAPEL_FARBE[t.klasse] || "grau"]);
        unten += v;
      });
    });
    this.xBeschriftung(I.map(function(it) {
      return it.label;
    }), X, yTop + h - 5, 8);
    this.y += h + 6;
  };
  P.paare = function(s) {
    var I = (s.items || []).filter(Boolean);
    if (!I.length) {
      return;
    }
    var h = 130, PL = 40, PT = 14, PB = 18;
    this.platz(h + 8);
    var R = this.r(), x0 = R.x, w = R.w, yTop = this.y, self = this;
    var mx = 0, mn = 0;
    I.forEach(function(it) {
      mx = Math.max(mx, zahl(it.a) || 0, zahl(it.b) || 0);
      mn = Math.min(mn, zahl(it.b) || 0);
    });
    var A = achsenSchritt(mn, mx, 4);
    var Y = this.raster(x0, yTop, w, h, PL, PT, PB, A.lo, A.hi, A.s, "EUR");
    var slot = (w - PL - 4) / I.length, bw = Math.max(.6, Math.min(8, slot * .34));
    function X(i) {
      return x0 + PL + 2 + i * slot + slot / 2;
    }
    I.forEach(function(it, i) {
      var a = Math.max(0, zahl(it.a) || 0), b = zahl(it.b) || 0;
      self.rechteck(X(i) - bw - .4, Y(a), bw, Math.max(.4, Y(0) - Y(a)), FARBE.grau);
      var ya = Y(Math.max(0, b)), yb = Y(Math.min(0, b));
      self.rechteck(X(i) + .4, ya, bw, Math.max(.4, yb - ya), b >= 0 ? FARBE.gruenBalken : FARBE.rotBalken);
    });
    this.xBeschriftung(I.map(function(it) {
      return it.label;
    }), X, yTop + h - 5, 8);
    this.y += h + 6;
  };
  P.saeulen = function(s) {
    var I = (s.items || []).filter(Boolean);
    if (!I.length) {
      return;
    }
    var h = 140, PL = 40, PT = 14, PB = 18;
    this.platz(h + 8);
    var R = this.r(), x0 = R.x, w = R.w, yTop = this.y, self = this;
    var hoch = 0, tief = 0;
    I.forEach(function(it) {
      var st0 = Math.max(0, zahl(it.ausgewertet) || 0) + Math.max(0, zahl(it.offen) || 0), k = zahl(it.kurve);
      hoch = Math.max(hoch, st0, k === null ? 0 : k);
      tief = Math.min(tief, k === null ? 0 : k);
    });
    var A = achsenSchritt(tief, hoch, 4);
    var Y = this.raster(x0, yTop, w, h, PL, PT, PB, A.lo, A.hi, A.s, s.einheit);
    var slot = (w - PL - 4) / I.length, bw = Math.max(.8, Math.min(16, slot * .56));
    function X(i) {
      return x0 + PL + 2 + i * slot + slot / 2;
    }
    var pfad = [];
    I.forEach(function(it, i) {
      var a = zahl(it.ausgewertet), o = zahl(it.offen), u = 0;
      if (a !== null && a > 0) {
        self.rechteck(X(i) - bw / 2, Y(a), bw, Math.max(.6, Y(0) - Y(a)), it.positiv === false ? FARBE.rotBalken : FARBE.gruenBalken);
        u = a;
      }
      if (o !== null && o > 0) {
        self.rechteck(X(i) - bw / 2, Y(u + o), bw, Math.max(.6, Y(u) - Y(u + o)), FARBE.blau);
      }
      var k = zahl(it.kurve);
      if (k !== null) {
        pfad.push(n2(X(i)) + " " + n2(PY(Y(k))) + (pfad.length ? " l" : " m"));
      }
    });
    if (pfad.length > 1) {
      this.op(st(FARBE.text) + " 1.1 w 1 J 1 j " + pfad.join(" ") + " S 0 J 0 j");
    }
    this.xBeschriftung(I.map(function(it) {
      return it.label;
    }), X, yTop + h - 5, 8);
    this.y += h + 6;
  };
  P.ring = function(svg) {
    var kreise = Array.prototype.slice.call(svg.querySelectorAll("circle"));
    if (!kreise.length) {
      return;
    }
    var teile = kreise.map(function(c) {
      var da = String(c.getAttribute("stroke-dasharray") || "").split(/[\s,]+/).map(Number);
      var ti = c.querySelector("title");
      return {
        farbe: hexFarbe(c.getAttribute("stroke")),
        wert: kreise.length === 1 ? 1 : isFinite(da[0]) ? da[0] + 3 : 0,
        titel: ti ? ti.textContent : ""
      };
    });
    var sum = 0;
    teile.forEach(function(t) {
      sum += t.wert;
    });
    if (!(sum > 0)) {
      return;
    }
    var r = 34, dick = 11, hoehe = 2 * r + dick + 6;
    this.platz(hoehe);
    var R = this.r(), cx = R.x + r + dick / 2 + 2, cy = this.y + hoehe / 2, self = this;
    var winkel = 0;
    teile.forEach(function(t) {
      var anteil = t.wert / sum, a0 = winkel, a1 = winkel + anteil * 2 * Math.PI - (teile.length > 1 ? .03 : 0);
      winkel += anteil * 2 * Math.PI;
      if (a1 > a0) {
        self.op(st(t.farbe) + " " + n2(dick) + " w " + bogen(cx, PY(cy), r, a0, a1) + " S");
      }
    });
    var val = svg.querySelector(".donut-val"), lab = svg.querySelector(".donut-lab");
    if (val) {
      this.text(val.textContent, cx, cy + 3, 12, true, FARBE.text, "m");
    }
    if (lab) {
      this.text(lab.textContent, cx, cy + 12, 6.4, false, FARBE.leise, "m");
    }
    this.ringRechts = {
      x: cx + r + dick / 2 + 14,
      yTop: this.y,
      h: hoehe
    };
    this.y += hoehe + 4;
  };
  function bogen(cx, cy, r, a0, a1) {
    function P2(a) {
      return [ cx + r * Math.sin(a), cy + r * Math.cos(a) ];
    }
    var s = "", teile = Math.ceil((a1 - a0) / (Math.PI / 2)), d = (a1 - a0) / teile;
    var p = P2(a0);
    s += n2(p[0]) + " " + n2(p[1]) + " m";
    for (var i = 0; i < teile; i++) {
      var t0 = a0 + i * d, t1 = t0 + d, k = 4 / 3 * Math.tan(d / 4) * r;
      var p0 = P2(t0), p3 = P2(t1);
      var c1 = [ p0[0] + k * Math.cos(t0), p0[1] - k * Math.sin(t0) ];
      var c2 = [ p3[0] - k * Math.cos(t1), p3[1] + k * Math.sin(t1) ];
      s += " " + n2(c1[0]) + " " + n2(c1[1]) + " " + n2(c2[0]) + " " + n2(c2[1]) + " " + n2(p3[0]) + " " + n2(p3[1]) + " c";
    }
    return s;
  }
  function hexFarbe(t) {
    var m = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(String(t || ""));
    if (!m) {
      return /minus|rot|red/.test(String(t)) ? FARBE.rotBalken : /blau|blue/.test(String(t)) ? FARBE.blau : /plus|gruen|green/.test(String(t)) ? FARBE.gruenBalken : FARBE.grau;
    }
    var h = m[1].length === 3 ? m[1].replace(/(.)/g, "$1$1") : m[1];
    return [ parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255 ];
  }
  P.kacheln = function(liste) {
    if (!liste.length) {
      return;
    }
    var R = this.r(), sp = liste.length >= 4 && R.w / 4 >= 108 ? 4 : liste.length >= 3 ? 3 : liste.length;
    var gap = 8, kw = (R.w - gap * (sp - 1)) / sp, self = this, innen = kw - 18;
    function satz(k) {
      var gr = 13.5;
      while (gr > 9 && breite(k.wert, gr, true) > innen) {
        gr -= .5;
      }
      var zeilen = breite(k.wert, gr, true) > innen ? zeilenAus([ {
        t: k.wert,
        fett: true
      } ], gr, innen).slice(0, 3) : null;
      var gn = 6.4;
      while (gn > 5.4 && breite(k.name.toUpperCase(), gn, true) + k.name.length * .5 > innen) {
        gn -= .2;
      }
      return {
        gr: gr,
        zeilen: zeilen,
        gn: gn
      };
    }
    for (var i = 0; i < liste.length; i += sp) {
      var reihe = liste.slice(i, i + sp), masse = reihe.map(satz);
      var kh = 46;
      masse.forEach(function(m, j) {
        if (m.zeilen) {
          kh = Math.max(kh, 22 + m.zeilen.length * m.gr * 1.2 + (reihe[j].unter ? 10 : 4));
        }
      });
      this.platz(kh + gap);
      reihe.forEach(function(k, j) {
        var x = R.x + j * (kw + gap), y = self.y, m = masse[j];
        self.rechteck(x, y, kw, kh, FARBE.weiss, FARBE.linie, 7, .6);
        self.text(k.name.toUpperCase(), x + 9, y + 13, m.gn, true, FARBE.leise, "l", innen, .5);
        var yu = y + 40.5;
        if (m.zeilen) {
          m.zeilen.forEach(function(z, n) {
            var xx = x + 9;
            z.forEach(function(w) {
              xx += self.text(w.t, xx, y + 21 + m.gr + n * m.gr * 1.2, m.gr, true, k.farbe || FARBE.text);
            });
          });
          yu = y + 22 + m.zeilen.length * m.gr * 1.2 + 6;
        } else {
          self.text(k.wert, x + 9, y + 31, m.gr, true, k.farbe || FARBE.text, "l", innen);
        }
        if (k.unter) {
          self.text(k.unter, x + 9, yu, 6, false, FARBE.blass, "l", innen);
        }
      });
      this.y += kh + gap;
    }
    this.y += 2;
  };
  P.grosseZahl = function(t, farbe) {
    this.platz(40);
    this.text(t, this.r().x, this.y + 30, 30, true, farbe || FARBE.text);
    this.y += 40;
  };
  P.tabelle = function(kopf, zeilen, opt) {
    opt = opt || {};
    var R = this.r(), self = this, alle = (kopf ? [ kopf ] : []).concat(zeilen.map(function(z2) {
      return z2.zellen;
    }));
    var sp = 0;
    alle.forEach(function(z2) {
      sp = Math.max(sp, z2.length);
    });
    if (!sp) {
      return;
    }
    var rechts = [];
    for (var c = 0; c < sp; c++) {
      var n = 0, z = 0;
      zeilen.forEach(function(r) {
        var t = (r.zellen[c] || {}).t || "";
        if (t && t !== "-") {
          n++;
          if (/^[+\-−]?[\d.,\s ]+(%|€|x|×)?$/.test(t.replace(/ /g, " ").trim()) || /^[\d.,]+\s*[–-]\s*[\d.,]+$/.test(t)) {
            z++;
          }
        }
      });
      rechts[c] = c > 0 && n && z / n >= .6;
    }
    var gr = 7.4, pad = 5, breiten;
    function messen(g) {
      var b = [];
      for (var c2 = 0; c2 < sp; c2++) {
        var m = 0;
        alle.forEach(function(r, i) {
          var t = (r[c2] || {}).t || "";
          m = Math.max(m, breite(t, g, i === 0 && kopf ? true : !!(r[c2] || {}).fett));
        });
        b[c2] = Math.min(m, c2 === 0 ? 200 : 120) + 2 * pad + 1;
      }
      return b;
    }
    breiten = messen(gr);
    var summe = breiten.reduce(function(a, b) {
      return a + b;
    }, 0);
    while (summe > R.w && gr > 6.2) {
      gr -= .4;
      breiten = messen(gr);
      summe = breiten.reduce(function(a, b) {
        return a + b;
      }, 0);
    }
    if (summe > R.w) {
      breiten[0] = Math.max(60, breiten[0] - (summe - R.w));
      summe = breiten.reduce(function(a, b) {
        return a + b;
      }, 0);
    }
    if (summe < R.w) {
      breiten[0] += R.w - summe;
    }
    var zh = gr * 1.95;
    function kopfzeile() {
      if (!kopf) {
        return;
      }
      self.rechteck(R.x, self.y, R.w, zh, [ .91, .935, .925 ], null, 3);
      var x = R.x;
      for (var c3 = 0; c3 < sp; c3++) {
        var t = (kopf[c3] || {}).t || "";
        if (rechts[c3]) {
          self.text(t, x + breiten[c3] - pad, self.y + zh * .66, gr - .4, true, FARBE.leise, "r", breiten[c3] - 2 * pad);
        } else {
          self.text(t, x + pad, self.y + zh * .66, gr - .4, true, FARBE.leise, "l", breiten[c3] - 2 * pad);
        }
        x += breiten[c3];
      }
      self.y += zh;
    }
    this.platz(zh * (kopf ? 2 : 1) + 2);
    kopfzeile();
    zeilen.forEach(function(r, i) {
      if (self.platz(zh)) {
        kopfzeile();
      }
      var grund = r.hell ? FARBE.gruenFlaeche : i % 2 === 1 ? self.karten.length ? FARBE.weiss : FARBE.zebra : null;
      if (grund) {
        self.rechteck(R.x, self.y, R.w, zh, grund, null, 2);
      }
      if (r.summe) {
        self.linie(R.x, self.y, R.x + R.w, self.y, FARBE.grau, .6);
      }
      var x = R.x;
      for (var c4 = 0; c4 < sp; c4++) {
        var zelle = r.zellen[c4] || {
          t: ""
        }, fett = !!(zelle.fett || r.summe || c4 === 0 && r.hell);
        var farbe = zelle.farbe || (r.blass ? FARBE.blass : FARBE.text);
        if (rechts[c4]) {
          self.text(zelle.t, x + breiten[c4] - pad, self.y + zh * .66, gr, fett, farbe, "r", breiten[c4] - 2 * pad);
        } else {
          self.text(zelle.t, x + pad, self.y + zh * .66, gr, fett, farbe, "l", breiten[c4] - 2 * pad);
        }
        x += breiten[c4];
      }
      self.y += zh;
    });
    if (opt.rest) {
      this.absatz(opt.rest, 7, FARBE.leise, 2);
    }
    this.y += 6;
  };
  P.legende = function(eintraege) {
    if (!eintraege.length) {
      return;
    }
    var R = this.r(), x = R.x, self = this, gr = 7;
    this.platz(12);
    eintraege.forEach(function(e) {
      var w = 11 + breite(e.t, gr) + 12;
      if (x + w > R.x + R.w && x > R.x) {
        self.y += 11;
        self.platz(12);
        x = R.x;
      }
      if (e.rand) {
        self.rechteck(x, self.y + 1.5, 8, 8, e.farbe, FARBE.gruenLinie, 1.5, .6);
      } else {
        self.rechteck(x, self.y + 1.5, 8, 8, e.farbe, null, 1.5);
      }
      self.text(e.t, x + 11, self.y + 8.5, gr, false, FARBE.leise);
      x += w;
    });
    this.y += 15;
  };
  P.chips = function(liste) {
    if (!liste.length) {
      return;
    }
    var R = this.r(), x = R.x, self = this, gr = 7.2;
    this.platz(18);
    liste.forEach(function(c) {
      var w = breite(c.t, gr, true) + 14;
      if (x + w > R.x + R.w && x > R.x) {
        self.y += 18;
        self.platz(18);
        x = R.x;
      }
      self.rechteck(x, self.y, Math.min(w, R.w), 14, c.rot ? FARBE.rotFlaeche : FARBE.gruenFlaeche, c.rot ? FARBE.rot : FARBE.gruenLinie, 7, .6);
      self.text(c.t, x + 7, self.y + 9.6, gr, true, c.rot ? FARBE.rot : FARBE.gruen, "l", R.w - 14);
      x += w + 6;
    });
    this.y += 20;
  };
  P.hinweis = function(laeufe) {
    var R = this.r(), gr = 8;
    var zeilen = zeilenAus(laeufe, gr, R.w - 20), h = zeilen.length * gr * 1.38 + 12;
    this.platz(Math.min(h, 120));
    var y0 = this.y;
    this.rechteck(R.x, y0, R.w, h, FARBE.hinweis, null, 5);
    this.rechteck(R.x, y0, 3, h, FARBE.hinweisRand);
    this.rahmen.push({
      x: R.x + 12,
      w: R.w - 20
    });
    this.y += 6;
    this.absatz(laeufe, gr, FARBE.text, 0);
    this.rahmen.pop();
    this.y = Math.max(this.y, y0 + h) + 8;
  };
  var WEG_TAG = {
    BUTTON: 1,
    INPUT: 1,
    SELECT: 1,
    TEXTAREA: 1,
    LABEL: 1,
    SCRIPT: 1,
    STYLE: 1,
    TEMPLATE: 1,
    IMG: 1,
    VIDEO: 1,
    AUDIO: 1,
    CANVAS: 1
  };
  var WEG_KLASSE = [ "btn-row", "zoom-leiste", "modus-leiste", "zeit-leiste", "steuer", "aw-suche", "qb-detail", "glow-bar", "ks-einst", "ks-schnell", "st-rail", "zoom-stand", "chart-bild", "tile-punkt", "info-punkt", "info-ecke", "info-reihe", "info-ende", "st-editor", "ansicht-leiste", "sheet-grip", "stat-anordnen", "n-nur-vorlesen" ];
  function weg(e) {
    if (e.hidden) {
      return true;
    }
    if (e.tagName === "BUTTON" && e.classList.contains("ks-link")) {
      return false;
    }
    if (WEG_TAG[e.tagName]) {
      return true;
    }
    for (var i = 0; i < WEG_KLASSE.length; i++) {
      if (e.classList.contains(WEG_KLASSE[i])) {
        return true;
      }
    }
    return e.getAttribute("aria-hidden") === "true" && !e.classList.contains("chart-donut");
  }
  function sauber(t) {
    return String(t || "").replace(/\s+/g, " ").trim();
  }
  function textVon(e) {
    var k = e.cloneNode(true);
    Array.prototype.slice.call(k.querySelectorAll('button:not(.ks-link), svg, input, select, textarea, .info-punkt, [aria-hidden="true"]')).forEach(function(x) {
      x.remove();
    });
    Array.prototype.slice.call(k.querySelectorAll("*")).forEach(function(x) {
      if (!/^(B|STRONG|EM|I|SMALL|SUP|SUB|A)$/.test(x.tagName)) {
        x.insertAdjacentText("beforebegin", " ");
        x.insertAdjacentText("afterend", " ");
      }
    });
    return sauber(k.textContent);
  }
  function farbeVon(e) {
    if (!e || !e.classList) {
      return null;
    }
    if (e.classList.contains("neg")) {
      return FARBE.rot;
    }
    if (e.classList.contains("pos")) {
      return FARBE.gruen;
    }
    return null;
  }
  function laeufeVon(e, basis) {
    var out = [];
    (function lauf(n, fett, farbe) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) {
          if (c.textContent) {
            out.push({
              t: c.textContent.replace(/\s+/g, " "),
              fett: fett,
              farbe: farbe
            });
          }
          continue;
        }
        if (c.nodeType !== 1 || weg(c) || c.tagName === "SVG" || c.tagName === "svg") {
          continue;
        }
        var inline = /^(B|STRONG|EM|I|SMALL|SUP|SUB|A)$/.test(c.tagName);
        if (!inline) {
          out.push({
            t: " ",
            fett: fett,
            farbe: farbe
          });
        }
        var f2 = fett || /^(B|STRONG|H\d)$/.test(c.tagName) || c.classList.contains("aw-marke") || c.classList.contains("ks-marke");
        lauf(c, f2, farbeVon(c) || (c.classList.contains("aw-marke") || c.classList.contains("ks-marke") ? FARBE.gruen : farbe));
        if (!inline) {
          out.push({
            t: " ",
            fett: fett,
            farbe: farbe
          });
        }
      }
    })(e, false, basis || null);
    var t = out.map(function(x) {
      return x.t;
    }).join("");
    if (!sauber(t)) {
      return [];
    }
    if (out.length) {
      out[0].t = out[0].t.replace(/^\s+/, "");
      out[out.length - 1].t = out[out.length - 1].t.replace(/\s+$/, "");
    }
    return out;
  }
  function istKachel(e) {
    return e.classList && (e.classList.contains("tile") || e.classList.contains("st-tile") || e.classList.contains("kz") || e.classList.contains("start-kpi"));
  }
  function kachelVon(e) {
    var l = e.querySelector(".tl, .st-tl, .kz-name"), v = e.querySelector(".tv, .st-tv, .kz-wert");
    var kinder = Array.prototype.slice.call(e.children).filter(function(x) {
      return !weg(x);
    });
    if (!l) {
      l = kinder[0];
    }
    if (!v) {
      v = kinder[1];
    }
    var rest = kinder.filter(function(x) {
      return x !== l && x !== v;
    }).map(textVon).filter(Boolean).join(" · ");
    return {
      name: l ? textVon(l) : "",
      wert: v ? textVon(v) : "",
      farbe: farbeVon(v) || farbeVon(e),
      unter: rest
    };
  }
  function tabelleVon(t) {
    var kopf = null, zeilen = [];
    var kz = t.querySelector("thead tr");
    if (kz) {
      kopf = Array.prototype.slice.call(kz.children).map(function(c) {
        return {
          t: textVon(c)
        };
      });
    }
    Array.prototype.slice.call(t.querySelectorAll("tbody tr, :scope > tr")).forEach(function(r) {
      if (r.parentElement && r.parentElement.tagName === "THEAD") {
        return;
      }
      var zellen = Array.prototype.slice.call(r.children).map(function(c) {
        return {
          t: textVon(c),
          farbe: farbeVon(c) || farbeVon(c.querySelector(".pos, .neg")),
          fett: c.tagName === "TH"
        };
      });
      if (!zellen.length) {
        return;
      }
      var k = r.classList;
      zeilen.push({
        zellen: zellen,
        summe: k.contains("aw-summe") || k.contains("ks-summe"),
        hell: k.contains("ks-zeile-nutzen") || k.contains("aw-beste"),
        blass: k.contains("aw-wenig")
      });
    });
    if (!kopf && zeilen.length && zeilen[0].zellen.every(function(z) {
      return z.fett;
    })) {
      kopf = zeilen.shift().zellen;
    }
    return {
      kopf: kopf,
      zeilen: zeilen
    };
  }
  var LEG_KLASSE = {
    "qb-l-zone-balken": "gruenBalken",
    "qb-l-mehr": "gruenBalken",
    "qb-l-grund": "grau",
    "qb-l-weniger": "gelb",
    "qb-l-aus": "grauHell",
    "qb-l-zone": "gruenFlaeche",
    "leg-blau": "blau",
    "leg-teal": "teal",
    "leg-rot": "rotBalken",
    "leg-gruen": "gruenBalken",
    "qb-l-gewinn": "gruenBalken",
    "qb-l-verlust": "rotBalken"
  };
  function legendeVon(e) {
    return Array.prototype.slice.call(e.children).filter(function(x) {
      return !weg(x);
    }).map(function(s) {
      var i = s.querySelector("i") || s, farbe = null, rand = false;
      var bg = i.getAttribute && i.getAttribute("style");
      if (bg && /background/.test(bg)) {
        farbe = hexFarbe(bg);
      }
      [ i, s ].forEach(function(x) {
        if (farbe || !x.classList) {
          return;
        }
        Object.keys(LEG_KLASSE).forEach(function(k) {
          if (!farbe && x.classList.contains(k)) {
            farbe = FARBE[LEG_KLASSE[k]];
            rand = k === "qb-l-zone";
          }
        });
      });
      return {
        t: textVon(s),
        farbe: farbe || FARBE.grau,
        rand: rand
      };
    }).filter(function(x) {
      return x.t;
    });
  }
  function hatBlockKinder(e) {
    return Array.prototype.some.call(e.children, function(c) {
      return !weg(c) && /^(DIV|P|TABLE|DETAILS|SECTION|UL|OL|H1|H2|H3|H4|H5|SUMMARY|svg|SVG|ARTICLE|ASIDE|HEADER|FOOTER|NAV)$/.test(c.tagName);
    });
  }
  P.kinder = function(e, ausser) {
    for (var n = e.firstChild; n; n = n.nextSibling) {
      if (n === ausser) {
        continue;
      }
      if (n.nodeType === 3) {
        var t = sauber(n.textContent);
        if (t) {
          this.absatz(t, 8.4, FARBE.text);
        }
        continue;
      }
      if (n.nodeType === 1) {
        this.knoten(n);
      }
    }
  };
  P.knoten = function(e) {
    if (weg(e)) {
      return;
    }
    var tag = e.tagName.toUpperCase(), k = e.classList, t;
    if (k.contains("chart-zoom")) {
      var serie = null;
      try {
        serie = JSON.parse(e.getAttribute("data-serie") || "null");
      } catch (x) {
        serie = null;
      }
      this.diagramm(e.getAttribute("data-art"), serie);
      return;
    }
    if (tag === "SVG") {
      if (k.contains("chart-donut")) {
        this.ring(e);
      }
      return;
    }
    if (tag === "TABLE") {
      var T = tabelleVon(e), rest = "";
      if (T.zeilen.length > 400) {
        rest = "… und " + (T.zeilen.length - 400) + " weitere Zeilen (in der App vollständig).";
        T.zeilen = T.zeilen.slice(0, 400);
      }
      this.tabelle(T.kopf, T.zeilen, {
        rest: rest
      });
      return;
    }
    if (k.contains("big-total")) {
      this.grosseZahl(textVon(e), farbeVon(e));
      return;
    }
    var kinder = Array.prototype.slice.call(e.children).filter(function(x) {
      return !weg(x);
    });
    if (kinder.length && kinder.filter(istKachel).length === kinder.length) {
      this.kacheln(kinder.map(kachelVon));
      return;
    }
    if (istKachel(e)) {
      this.kacheln([ kachelVon(e) ]);
      return;
    }
    if (k.contains("aw-kreise")) {
      this.ringe(kinder);
      return;
    }
    if (k.contains("ks-empf-zahlen")) {
      this.kacheln(kinder.map(function(d) {
        var s = d.querySelector("span"), b = d.querySelector("b");
        return {
          name: s ? textVon(s) : "",
          wert: b ? textVon(b) : textVon(d),
          farbe: farbeVon(b)
        };
      }));
      return;
    }
    if (k.contains("card") || tag === "DETAILS" && k.contains("card")) {
      var kopf = Array.prototype.filter.call(e.children, function(x) {
        return /^(H2|H3|SUMMARY)$/.test(x.tagName);
      })[0];
      var titelText = kopf ? textVon(kopf) : "";
      if (!e.querySelector(".chart-zoom, svg.chart-donut, table, .tile") && sauber(textVon(e)) === sauber(titelText)) {
        return;
      }
      this.platz(e.querySelector(".chart-zoom, svg.chart-donut") ? 210 : e.querySelector("table") ? 90 : 50);
      this.karteAuf(titelText);
      this.kinder(e, kopf);
      this.karteZu();
      return;
    }
    if (tag === "DETAILS") {
      var sum = Array.prototype.filter.call(e.children, function(x) {
        return x.tagName === "SUMMARY";
      })[0];
      if (sum) {
        this.ueberschrift(textVon(sum), 9.6);
      }
      this.kinder(e, sum);
      return;
    }
    if (k.contains("qb-legende") || k.contains("diagramm-legende") || k.contains("aw-legende")) {
      this.legende(legendeVon(e));
      return;
    }
    if (k.contains("qb")) {
      this.platz(205);
      this.kinder(e);
      return;
    }
    if (k.contains("qb-kasten-zeile")) {
      this.chips(Array.prototype.map.call(e.children, function(c) {
        return {
          t: textVon(c),
          rot: c.classList.contains("qb-linie-chip")
        };
      }).filter(function(c) {
        return c.t;
      }));
      return;
    }
    if (k.contains("ks-filter")) {
      t = Array.prototype.map.call(e.querySelectorAll(".seg.active"), textVon).filter(Boolean).join(" · ");
      if (t) {
        this.absatz([ {
          t: "Gezeigt: ",
          fett: true
        }, {
          t: t
        } ], 7.4, FARBE.leise, 3);
      }
      return;
    }
    if (k.contains("ks-zl")) {
      var titel = e.querySelector(".ks-zl-titel"), modus = e.querySelector(".ks-zl-modus .seg.active"), kurz = e.querySelector(".ks-zl-kurz");
      t = (titel ? textVon(titel) : "Grüner Bereich") + (modus ? " (" + textVon(modus).toLowerCase() + ")" : "") + ": ";
      if (kurz) {
        this.absatz([ {
          t: t,
          fett: true
        }, {
          t: textVon(kurz)
        } ], 7.6, FARBE.leise, 4);
      }
      return;
    }
    if (tag === "H1" || tag === "H2") {
      t = textVon(e);
      if (t && sauber(t).toLowerCase() !== sauber(this.abschnitt).toLowerCase()) {
        this.ueberschrift(t, 13);
      }
      return;
    }
    if (/^H[3-6]$/.test(tag) || k.contains("qb-titel") || tag === "SUMMARY") {
      this.ueberschrift(textVon(e), tag === "H3" ? 10.6 : 9.2);
      return;
    }
    if (k.contains("notice")) {
      this.hinweis(laeufeVon(e));
      return;
    }
    if (tag === "UL" || tag === "OL") {
      var self = this;
      Array.prototype.forEach.call(e.children, function(li) {
        var L = laeufeVon(li);
        if (L.length) {
          self.absatz([ {
            t: "• "
          } ].concat(L), 8.2, FARBE.text, 1);
        }
      });
      this.y += 3;
      return;
    }
    if (hatBlockKinder(e)) {
      this.kinder(e);
      return;
    }
    var leise = k.contains("sub") || k.contains("daten-stand") || k.contains("st-stand") || k.contains("empty");
    var L2 = laeufeVon(e);
    if (L2.length) {
      this.absatz(L2, leise ? 7.8 : 8.6, leise ? FARBE.leise : FARBE.text, leise ? 3 : 4);
    }
  };
  P.ueberschrift = function(t, gr) {
    if (!t) {
      return;
    }
    this.platz(gr * 1.6 + 30);
    this.y += 4;
    this.absatz([ {
      t: t,
      fett: true
    } ], gr, FARBE.text, 3);
  };
  P.ringe = function(kreise) {
    var self = this;
    kreise.forEach(function(k) {
      var titel = k.querySelector("h4, h3"), svg = k.querySelector("svg.chart-donut"), leg = k.querySelector(".aw-legende");
      if (titel) {
        self.ueberschrift(textVon(titel), 9.2);
      }
      if (svg) {
        self.ring(svg);
        if (leg && self.ringRechts) {
          var R = self.ringRechts, y = R.yTop + 8, eintraege = legendeVon(leg);
          eintraege.forEach(function(e, i) {
            var yy = y + i * 13;
            self.rechteck(R.x, yy, 8, 8, e.farbe, null, 1.5);
            self.text(e.t, R.x + 12, yy + 7, 7.6, false, FARBE.text);
          });
          self.ringRechts = null;
        }
      } else if (leg) {
        self.legende(legendeVon(leg));
      }
    });
  };
  function bausteine() {
    return typeof CompressionStream === "function" && typeof Response === "function";
  }
  function packen(text) {
    var roh = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) {
      roh[i] = text.charCodeAt(i) & 255;
    }
    if (!bausteine()) {
      return Promise.resolve({
        daten: roh,
        gepackt: false
      });
    }
    try {
      var s = new Blob([ roh ]).stream().pipeThrough(new CompressionStream("deflate"));
      return new Response(s).arrayBuffer().then(function(b) {
        return {
          daten: new Uint8Array(b),
          gepackt: true
        };
      }).catch(function() {
        return {
          daten: roh,
          gepackt: false
        };
      });
    } catch (x) {
      return Promise.resolve({
        daten: roh,
        gepackt: false
      });
    }
  }
  function utf16(s) {
    var h = "FEFF";
    String(s).split("").forEach(function(ch) {
      h += ("0000" + ch.charCodeAt(0).toString(16)).slice(-4).toUpperCase();
    });
    return h;
  }
  function ascii(s) {
    var u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) {
      u[i] = s.charCodeAt(i) & 255;
    }
    return u;
  }
  P.datei = function() {
    var self = this;
    return Promise.all(this.seiten.map(function(s) {
      return packen(s.ops.join("\n") + "\n");
    })).then(function(stroeme) {
      var teile = [], lage = [], pos = 0, n = 4;
      function dazu(u) {
        teile.push(u);
        pos += u.length;
      }
      function obj(nr, kopf, strom) {
        lage[nr] = pos;
        dazu(ascii(nr + " 0 obj\n" + kopf + (strom ? "\nstream\n" : "\nendobj\n")));
        if (strom) {
          dazu(strom);
          dazu(ascii("\nendstream\nendobj\n"));
        }
      }
      dazu(ascii("%PDF-1.4\n%âãÏÓ\n"));
      var kinder = [], seitenObj = [];
      stroeme.forEach(function() {
        var s1 = ++n, s2 = ++n;
        seitenObj.push([ s1, s2 ]);
        kinder.push(s1 + " 0 R");
      });
      var info = ++n;
      obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
      obj(2, "<< /Type /Pages /Kids [" + kinder.join(" ") + "] /Count " + kinder.length + " >>");
      obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      stroeme.forEach(function(s, i2) {
        var nr = seitenObj[i2];
        obj(nr[0], "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + SB + " " + SH + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + nr[1] + " 0 R >>");
        obj(nr[1], "<< /Length " + s.daten.length + (s.gepackt ? " /Filter /FlateDecode" : "") + " >>", s.daten);
      });
      var d = new Date, zw = function(x2) {
        return ("0" + x2).slice(-2);
      };
      obj(info, "<< /Title <" + utf16(self.titel + " · " + self.programm) + "> /Producer (COMMONS) /Creator (COMMONS) /CreationDate (D:" + d.getFullYear() + zw(d.getMonth() + 1) + zw(d.getDate()) + zw(d.getHours()) + zw(d.getMinutes()) + zw(d.getSeconds()) + ") >>");
      var xref = pos, x = "xref\n0 " + (n + 1) + "\n0000000000 65535 f \n";
      for (var i = 1; i <= n; i++) {
        x += ("0000000000" + (lage[i] || 0)).slice(-10) + " 00000 n \n";
      }
      x += "trailer\n<< /Size " + (n + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
      dazu(ascii(x));
      return new Blob(teile, {
        type: "application/pdf"
      });
    });
  };
  function bauen(o) {
    var jetzt = new Date;
    var erstellt = jetzt.toLocaleDateString("de-DE") + ", " + jetzt.toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit"
    });
    var B = new Bau(o.titel || "Statistik-Bericht", o.programm || "", erstellt);
    B.titelband(o.unter || "");
    var dp = new DOMParser;
    (o.seiten || []).forEach(function(s, i) {
      var halter = dp.parseFromString("<!doctype html><html><body>" + (s.html || "") + "</body></html>", "text/html").body;
      if (i === 0) {
        B.abschnitt = s.name;
        B.abschnittKopf(s.name, s.unter);
      } else {
        B.abschnittAuf(s.name, s.unter);
      }
      if (s.unvollstaendig) {
        B.hinweis([ {
          t: "Achtung: ",
          fett: true
        }, {
          t: "Beim Erstellen waren noch nicht alle Zahlen dieses Abschnitts geladen. Stellen mit „…“ fehlen; das PDF bitte gleich noch einmal erstellen."
        } ]);
      }
      B.kinder(halter);
    });
    while (B.karten.length) {
      B.karteZu();
    }
    B.fusszeilen();
    return B.datei();
  }
  function speichern(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function() {
      URL.revokeObjectURL(url);
      a.remove();
    }, 8e3);
  }
  return {
    bauen: bauen,
    speichern: speichern,
    _breite: breite,
    _bytes: bytes
  };
}();
