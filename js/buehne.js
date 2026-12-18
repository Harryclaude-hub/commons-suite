"use strict";

(function() {
  var ruhig = false;
  try {
    ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    ruhig = false;
  }
  if (ruhig || !("IntersectionObserver" in window)) {
    return;
  }
  document.body.classList.add("buehne");
  var beobachter = new IntersectionObserver(function(eintraege) {
    for (var i = 0; i < eintraege.length; i++) {
      var e = eintraege[i];
      if (!e.isIntersecting) {
        continue;
      }
      e.target.classList.add("da");
      beobachter.unobserve(e.target);
    }
  }, {
    rootMargin: "0px 0px -8% 0px",
    threshold: .06
  });
  var WAS = ".card, .prog-card, .cal-grid, .tabelle-rahmen";
  function anmelden(wurzel) {
    var alle = (wurzel || document).querySelectorAll(WAS);
    var neu = [];
    var i;
    for (i = 0; i < alle.length; i++) {
      var el = alle[i];
      if (el.dataset.auftritt) {
        continue;
      }
      el.dataset.auftritt = "1";
      el.classList.add("auftritt");
      neu.push(el);
    }
    if (!neu.length) {
      return;
    }
    var grenze = (window.innerHeight || 0) * .92;
    var oben = [];
    for (i = 0; i < neu.length; i++) {
      oben.push(neu[i].getBoundingClientRect().top);
    }
    for (i = 0; i < neu.length; i++) {
      if (oben[i] < grenze) {
        neu[i].classList.add("da");
      } else {
        beobachter.observe(neu[i]);
      }
    }
  }
  var view = document.getElementById("view");
  if (view) {
    anmelden(view);
    new MutationObserver(function() {
      anmelden(view);
    }).observe(view, {
      childList: true,
      subtree: true
    });
  }
})();

(function() {
  var MERK = "commons.kopfZu";
  var kopf = document.querySelector("#app > .topbar");
  if (!kopf) {
    return;
  }
  var griff = document.createElement("button");
  griff.type = "button";
  griff.className = "kopf-griff";
  griff.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 14 5-5 5 5"/></svg><i class="kopf-griff-punkt" aria-hidden="true"></i>';
  document.body.appendChild(griff);
  function setzen(zu) {
    document.body.classList.toggle("kopf-zu", zu);
    griff.setAttribute("aria-expanded", zu ? "false" : "true");
    griff.setAttribute("aria-label", zu ? "Kopfzeile zeigen" : "Kopfzeile einklappen");
    griff.title = zu ? "Kopfzeile zeigen" : "Kopfzeile einklappen";
    try {
      if (zu) {
        localStorage.setItem(MERK, "1");
      } else {
        localStorage.removeItem(MERK);
      }
    } catch (e) {}
    setTimeout(function() {
      window.dispatchEvent(new Event("resize"));
    }, 380);
  }
  var anfang = false;
  try {
    anfang = localStorage.getItem(MERK) === "1";
  } catch (e) {
    anfang = false;
  }
  setzen(anfang);
  griff.addEventListener("click", function() {
    setzen(!document.body.classList.contains("kopf-zu"));
  });
  var zaehler = document.getElementById("badge-post");
  function punkt() {
    griff.classList.toggle("hat-post", !!(zaehler && zaehler.classList.contains("show")));
  }
  if (zaehler) {
    punkt();
    new MutationObserver(punkt).observe(zaehler, {
      attributes: true,
      attributeFilter: [ "class" ]
    });
  }
})();
