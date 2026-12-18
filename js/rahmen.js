"use strict";

(function() {
  var gerahmt = true;
  try {
    gerahmt = window.top !== window.self;
  } catch (e) {
    gerahmt = true;
  }
  if (gerahmt) {
    document.documentElement.style.display = "none";
    window.COMMONS_GERAHMT = true;
    try {
      window.top.location.replace(window.location.href);
    } catch (e2) {}
    return;
  }
  var GRENZE = 5;
  var gezaehlt = 0;
  var wartend = [];
  function kurz(v, n) {
    return String(v == null ? "" : v).split(/[?#]/)[0].slice(0, n);
  }
  function schicken(meldung) {
    var cfg = window.COMMONS_CONFIG;
    if (!cfg || !cfg.supabaseUrl || !cfg.publishableKey) {
      return false;
    }
    var token = null;
    try {
      token = localStorage.getItem("commons.token.v1");
    } catch (e) {
      token = null;
    }
    if (!token) {
      return true;
    }
    var url = String(cfg.supabaseUrl).replace(/\/+$/, "") + "/functions/v1/" + (cfg.functionName || "commons-api");
    try {
      fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.publishableKey,
          "x-commons-token": token
        },
        body: JSON.stringify({
          action: "csp_meldung",
          direktive: meldung.direktive,
          blockiert: meldung.blockiert,
          quelle: meldung.quelle
        }),
        credentials: "omit",
        keepalive: true
      }).catch(function() {});
    } catch (e3) {}
    return true;
  }
  function nachreichen() {
    while (wartend.length) {
      if (!schicken(wartend[0])) {
        return;
      }
      wartend.shift();
    }
  }
  document.addEventListener("securitypolicyviolation", function(ev) {
    if (gezaehlt >= GRENZE) {
      return;
    }
    gezaehlt++;
    var meldung = {
      direktive: kurz(ev.effectiveDirective || ev.violatedDirective, 60),
      blockiert: kurz(ev.blockedURI, 200),
      quelle: kurz(ev.sourceFile, 200)
    };
    if (wartend.length || !schicken(meldung)) {
      wartend.push(meldung);
    }
  });
  window.addEventListener("load", nachreichen);
})();

window.Laden = function() {
  var kasten = document.getElementById("laden");
  var stand = 0, weg = false;
  function schritt(p) {
    if (weg || !kasten) {
      return;
    }
    stand = Math.max(stand, Math.min(100, p | 0));
  }
  function ruhig() {
    return document.documentElement.getAttribute("data-bewegung") === "1" || window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function fliegen() {
    var logo = document.getElementById("laden-logo");
    var ziel = document.querySelector("#app .topbar .brand-icon");
    if (!logo || !ziel || ruhig()) {
      return false;
    }
    var z = ziel.getBoundingClientRect(), v = logo.getBoundingClientRect();
    if (!z.width || !v.width || z.bottom < 0) {
      return false;
    }
    var s = z.width / v.width;
    var dx = z.left + z.width / 2 - (v.left + v.width / 2), dy = z.top + z.height / 2 - (v.top + v.height / 2);
    logo.style.animation = "none";
    logo.style.opacity = "1";
    logo.style.transition = "transform .65s cubic-bezier(.2,.9,.25,1)";
    logo.style.transform = "translate(" + dx + "px," + dy + "px) scale(" + s + ")";
    kasten.classList.add("fliegt");
    return true;
  }
  function fertig() {
    if (weg || !kasten) {
      return;
    }
    weg = true;
    stand = 100;
    var flug = false;
    try {
      flug = fliegen();
    } catch (e) {
      flug = false;
    }
    setTimeout(function() {
      kasten.classList.add("weg");
    }, flug ? 500 : 0);
    setTimeout(function() {
      if (kasten.parentNode) {
        kasten.parentNode.removeChild(kasten);
      }
    }, flug ? 1e3 : 500);
  }
  schritt(15, "Skripte");
  setTimeout(fertig, 7e3);
  var leiste = null, offen = 0, zeiger = null, sichtbar = false;
  function leisteHolen() {
    if (leiste) {
      return leiste;
    }
    leiste = document.createElement("div");
    leiste.id = "laden-leiste";
    leiste.setAttribute("aria-hidden", "true");
    leiste.innerHTML = "<span></span>";
    document.body.appendChild(leiste);
    return leiste;
  }
  function start() {
    offen++;
    if (zeiger || sichtbar) {
      return;
    }
    zeiger = setTimeout(function() {
      zeiger = null;
      if (offen <= 0) {
        return;
      }
      sichtbar = true;
      var l = leisteHolen();
      l.classList.remove("fertig");
      l.classList.add("an");
    }, 350);
  }
  function ende() {
    offen = Math.max(0, offen - 1);
    if (offen > 0) {
      return;
    }
    if (zeiger) {
      clearTimeout(zeiger);
      zeiger = null;
    }
    if (!sichtbar) {
      return;
    }
    sichtbar = false;
    var l = leisteHolen();
    l.classList.add("fertig");
    setTimeout(function() {
      if (!sichtbar) {
        l.classList.remove("an", "fertig");
      }
    }, 500);
  }
  return {
    schritt: schritt,
    fertig: fertig,
    start: start,
    ende: ende
  };
}();
