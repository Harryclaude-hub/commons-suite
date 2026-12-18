"use strict";

var CACHE = "commons-demo-v1";

var SHELL = "sha384-30VUH6ojhpn9ArWHKYwDrbEeY+BtO9tfomoyyoIVnfSnC3q3smmcrHTtijMxIIia";

var ASSETS = [ "./", "./index.html", "./styles.css", "./stil-laden.css", "./stil-ecken.css", "./stil-durchgang.css", "./stil-weite.css", "./stil-commons.css", "./stil-wallet.css", "./stil-projekte.css", "./stil-feinschliff.css", "./stil-durchsicht.css", "./stil-start.css", "./stil-admin.css", "./stil-themen.css", "./stil-logos.css", "./stil-profil.css", "./stil-anordnen-grund.css", "./stil-neu-grund.css", "./stil-himmel.css", "./stil-neu.css", "./js/logos.js", "./manifest.webmanifest", "./manifest-gold.webmanifest", "./manifest-saphir.webmanifest", "./manifest-rubin.webmanifest", "./manifest-amethyst.webmanifest", "./manifest-silber.webmanifest", "./manifest-ozean.webmanifest", "./manifest-abendrot.webmanifest", "./manifest-glas.webmanifest", "./manifest-hell.webmanifest", "./manifest-klassisch.webmanifest", "./manifest-nacht.webmanifest", "./js/rahmen.js", "./js/config.js", "./js/store.js", "./js/charts.js", "./js/ui.js", "./js/api.js", "./js/rtc.js", "./js/views-social.js", "./js/live.js", "./js/darstellung.js", "./js/pdfbericht.js", "./js/projekte.js", "./js/kalender.js", "./js/aufgaben.js", "./js/wallet.js", "./js/anordnen.js", "./js/raumabrechnung.js", "./js/kassa-einfach.js", "./js/kassa.js", "./js/stempel.js", "./js/app.js", "./js/buehne.js", "./js/durchsicht.js", "./lib/supabase.js", "./lib/wallet-krypto.js", "./fonts/cinzel-decorative-700.woff2", "./icons/icon.svg", "./icons/icon-180.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-512-maskable.png", "./icons/logos/abendrot.svg", "./icons/logos/amethyst.svg", "./icons/logos/glas.svg", "./icons/logos/gold.svg", "./icons/logos/hell.svg", "./icons/logos/klassisch.svg", "./icons/logos/nacht.svg", "./icons/logos/ozean.svg", "./icons/logos/rubin.svg", "./icons/logos/saphir.svg", "./icons/logos/silber.svg" ];

self.addEventListener("install", function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) {
    return Promise.all(ASSETS.map(function(u) {
      return fetch(new Request(u, {
        cache: "reload"
      })).then(function(res) {
        if (!res.ok) {
          throw new Error("Precache fehlgeschlagen: " + u);
        }
        return c.put(u, res);
      });
    }));
  }).then(function() {
    return self.skipWaiting();
  }));
});

self.addEventListener("activate", function(e) {
  e.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(k) {
      return (k.indexOf("commons-") === 0 || k.indexOf("commons-") === 0) && k !== CACHE;
    }).map(function(k) {
      return caches.delete(k);
    }));
  }).then(function() {
    return self.clients.claim();
  }));
});

self.addEventListener("fetch", function(e) {
  var req = e.request;
  if (req.method !== "GET") {
    return;
  }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (url.pathname.indexOf("/download/") >= 0) {
    return;
  }
  if (req.mode === "navigate") {
    var path = url.pathname;
    var isShell = path.charAt(path.length - 1) === "/" || /\/index\.html$/.test(path);
    var netz = fetch(req.url, {
      cache: "no-cache",
      credentials: "same-origin"
    }).then(function(res) {
      if (res.ok && isShell) {
        var copy = res.clone();
        return caches.open(CACHE).then(function(c) {
          return c.put("./index.html", copy);
        }).then(function() {
          return res;
        });
      }
      return res;
    });
    netz.catch(function() {});
    var offline = function() {
      return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">' + '<p style="font:16px system-ui;padding:24px">COMMONS ist gerade nicht erreichbar. Bitte mit Internet noch einmal öffnen.</p>', {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8"
        }
      });
    };
    e.respondWith(caches.open(CACHE).then(function(c) {
      return c.match("./index.html").then(function(hit) {
        if (!hit) {
          return netz.catch(offline);
        }
        return passt(hit.clone(), SHELL).then(function(gut) {
          if (gut && isShell) {
            e.waitUntil(netz.catch(function() {}));
            return hit;
          }
          return netz.catch(function() {
            return gut ? hit : offline();
          });
        });
      });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function(c) {
    return c.match(req).then(function(hit) {
      if (hit && req.integrity) {
        return passt(hit.clone(), req.integrity).then(function(ok) {
          if (ok) {
            return hit;
          }
          return fetch(new Request(req.url, {
            cache: "reload"
          })).then(function(res) {
            if (res.ok && !url.search) {
              c.put(req, res.clone());
            }
            return passt(res.clone(), req.integrity).then(function(frischOk) {
              if (!frischOk) {
                veralteteSeiteNeuLaden(e.clientId);
              }
              return res;
            });
          });
        });
      }
      if (hit) {
        return hit;
      }
      return fetch(req).then(function(res) {
        if (res.ok && !url.search) {
          c.put(req, res.clone());
        }
        return res;
      });
    });
  }));
});

var zuletztNeuGeladen = 0;

function veralteteSeiteNeuLaden(clientId) {
  var jetzt = Date.now();
  if (!clientId || jetzt - zuletztNeuGeladen < 6e4) {
    return;
  }
  zuletztNeuGeladen = jetzt;
  self.clients.get(clientId).then(function(c) {
    if (c && c.navigate) {
      return c.navigate(c.url);
    }
  }).catch(function() {});
}

function passt(res, integrity) {
  var m = /^sha384-([A-Za-z0-9+/=]+)$/.exec(String(integrity).trim().split(/\s+/)[0] || "");
  if (!m) {
    return Promise.resolve(false);
  }
  return res.arrayBuffer().then(function(buf) {
    return crypto.subtle.digest("SHA-384", buf);
  }).then(function(h) {
    var b = new Uint8Array(h), s = "";
    for (var i = 0; i < b.length; i++) {
      s += String.fromCharCode(b[i]);
    }
    return btoa(s) === m[1];
  }).catch(function() {
    return false;
  });
}

self.addEventListener("message", function(e) {
  var d = e.data;
  if (!d || d.frage !== "fassung" || !e.ports || !e.ports[0]) {
    return;
  }
  e.ports[0].postMessage({
    fassung: CACHE
  });
});

function idbGet(key) {
  return new Promise(function(resolve) {
    var req = indexedDB.open("commons", 1);
    req.onupgradeneeded = function() {
      req.result.createObjectStore("kv");
    };
    req.onsuccess = function() {
      var db = req.result;
      try {
        var tx = db.transaction("kv", "readonly");
        var get = tx.objectStore("kv").get(key);
        get.onsuccess = function() {
          resolve(get.result || "");
        };
        get.onerror = function() {
          resolve("");
        };
      } catch (e) {
        resolve("");
      }
    };
    req.onerror = function() {
      resolve("");
    };
  });
}

function idbPut(key, value) {
  return new Promise(function(resolve) {
    var req = indexedDB.open("commons", 1);
    req.onupgradeneeded = function() {
      req.result.createObjectStore("kv");
    };
    req.onsuccess = function() {
      try {
        var tx = req.result.transaction("kv", "readwrite");
        tx.objectStore("kv").put(value, key);
        tx.oncomplete = function() {
          resolve();
        };
        tx.onerror = function() {
          resolve();
        };
      } catch (e) {
        resolve();
      }
    };
    req.onerror = function() {
      resolve();
    };
  });
}

var BILD_TYPEN = [ "image/jpeg", "image/png", "image/webp", "image/gif" ];

var BILD_MUSTER = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/]+={0,2}$/;

var TUER_URL = "https://demo-project.supabase.co/functions/v1/commons-api";

function bildFuer(id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id || ""))) {
    return Promise.resolve("");
  }
  return idbGet("bild:" + id).then(function(v) {
    if (v && typeof v === "object" && BILD_MUSTER.test(String(v.url || ""))) {
      return v.url;
    }
    if (v && typeof v === "object" && v.kein && Date.now() - Number(v.kein) < 6e5) {
      return "";
    }
    return Promise.all([ idbGet("token"), idbGet("fnUrl"), idbGet("apikey") ]).then(function(vals) {
      var token = vals[0], fnUrl = vals[1], apikey = vals[2];
      if (!token || fnUrl !== TUER_URL) {
        return "";
      }
      var holen = fetch(fnUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: apikey,
          "x-commons-token": token
        },
        body: JSON.stringify({
          action: "profil_bild",
          user_id: id
        })
      }).then(function(r) {
        if (r.status === 404) {
          return idbPut("bild:" + id, {
            stand: "",
            url: "",
            kein: Date.now()
          }).then(function() {
            return null;
          });
        }
        return r.ok ? r.json() : null;
      }).then(function(j) {
        if (!j || !/^[A-Za-z0-9+/]+={0,2}$/.test(String(j.bild || ""))) {
          return "";
        }
        var typ = BILD_TYPEN.indexOf(String(j.typ || "")) >= 0 ? j.typ : "image/webp";
        var url = "data:" + typ + ";base64," + j.bild;
        return idbPut("bild:" + id, {
          stand: String(j.stand || "?"),
          url: url
        }).then(function() {
          return url;
        });
      });
      var zuSpaet = new Promise(function(resolve) {
        setTimeout(function() {
          resolve("");
        }, 2500);
      });
      return Promise.race([ holen, zuSpaet ]);
    });
  }).catch(function() {
    return "";
  });
}

function eigeneFenster(list) {
  var bereich = new URL(self.registration.scope).pathname;
  return list.filter(function(c) {
    try {
      return new URL(c.url).pathname.indexOf(bereich) === 0;
    } catch (e) {
      return false;
    }
  });
}

function anyVisibleClient() {
  return self.clients.matchAll({
    type: "window",
    includeUncontrolled: true
  }).then(eigeneFenster).then(function(list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].visibilityState === "visible") {
        return true;
      }
    }
    return false;
  }).catch(function() {
    return false;
  });
}

self.addEventListener("push", function(e) {
  var data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch (err) {
    data = {
      t: "info",
      title: "COMMONS",
      body: e.data ? e.data.text() : ""
    };
  }
  var t = data.t || "info";
  if (t === "call") {
    e.waitUntil(anyVisibleClient().then(function(visible) {
      if (visible) {
        return null;
      }
      return bildFuer(data.fromId).then(function(bild) {
        return self.registration.showNotification("Anruf von " + (data.fromName || "Unbekannt"), {
          body: "Eingehender COMMONS-Anruf. Tippen zum Annehmen.",
          tag: "call-" + data.callId,
          renotify: true,
          requireInteraction: true,
          vibrate: [ 500, 150, 500, 150, 500, 400, 500, 150, 500 ],
          icon: bild || "icons/icon-192.png",
          badge: "icons/icon-192.png",
          actions: [ {
            action: "accept",
            title: "Annehmen"
          }, {
            action: "decline",
            title: "Ablehnen"
          } ],
          data: {
            t: "call",
            callId: data.callId
          }
        });
      });
    }));
    return;
  }
  if (t === "call-cancel") {
    e.waitUntil(self.registration.getNotifications({
      tag: "call-" + data.callId
    }).then(function(list) {
      list.forEach(function(n) {
        n.close();
      });
      if (data.missed) {
        return self.registration.showNotification("Verpasster Anruf", {
          body: (data.fromName || "Jemand") + " hat versucht, dich zu erreichen.",
          tag: "missed-" + data.callId,
          icon: "icons/icon-192.png",
          badge: "icons/icon-192.png",
          vibrate: [ 200 ],
          data: {
            t: "missed"
          }
        });
      }
    }));
    return;
  }
  if (t === "freigabe") {
    e.waitUntil(self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(eigeneFenster).then(function(list) {
      var sichtbar = false;
      list.forEach(function(c) {
        if (c.visibilityState === "visible") {
          sichtbar = true;
        }
        try {
          c.postMessage({
            t: "freigabe"
          });
        } catch (err) {}
      });
      if (sichtbar) {
        return null;
      }
      return self.registration.showNotification(String(data.title || "Anmeldung wartet auf Freigabe").slice(0, 80), {
        body: String(data.body || "Öffne COMMONS auf deinem Hauptgerät und gib dort die Zahl ein.").slice(0, 200),
        tag: "freigabe",
        renotify: true,
        requireInteraction: true,
        vibrate: [ 300, 120, 300 ],
        icon: "icons/icon-192.png",
        badge: "icons/icon-192.png",
        data: {
          t: "freigabe"
        }
      });
    }).catch(function() {}));
    return;
  }
  var title = data.title || (t === "mail" ? "Neue Post" : t === "chat" ? "Neue Nachricht" : t === "aufgabe" || t === "schnell" ? "Projekte" : t === "kassa" ? "Kassa" : t === "stempel" ? "Stempel" : "COMMONS");
  var kassa = t === "kassa" && /^[0-9a-f-]{36}$/i.test(String(data.kassa || "")) ? String(data.kassa).toLowerCase() : "";
  var projekt = (t === "aufgabe" || t === "schnell") && /^[0-9a-f-]{36}$/i.test(String(data.projekt || "")) ? String(data.projekt).toLowerCase() : "";
  var liste = t === "schnell" && /^[0-9a-f-]{36}$/i.test(String(data.liste || "")) ? String(data.liste).toLowerCase() : "";
  e.waitUntil(anyVisibleClient().then(function(visible) {
    if (visible && (t === "chat" || t === "mail")) {
      return null;
    }
    return bildFuer(data.fromId).then(function(bild) {
      return self.registration.showNotification(title, {
        body: data.body || "",
        tag: t === "chat" ? "chat-" + (data.fromId || "x") : t === "aufgabe" ? "aufgabe-" + (projekt || "x") : t === "schnell" ? "schnell-" + (liste || projekt || "x") : t === "kassa" ? "kassa-" + (kassa || "x") : t === "stempel" ? "stempel" : "mail-" + (data.fromId || "x"),
        renotify: true,
        vibrate: [ 200, 80, 200 ],
        icon: bild || "icons/icon-192.png",
        badge: "icons/icon-192.png",
        data: {
          t: t,
          projekt: projekt,
          kassa: kassa
        }
      });
    });
  }));
});

self.addEventListener("notificationclick", function(e) {
  var data = e.notification && e.notification.data || {};
  e.notification.close();
  if (data.t === "call" && e.action === "decline") {
    e.waitUntil(Promise.all([ idbGet("token"), idbGet("fnUrl"), idbGet("apikey") ]).then(function(vals) {
      var token = vals[0], fnUrl = vals[1], apikey = vals[2];
      if (!token || fnUrl !== TUER_URL) {
        return;
      }
      return fetch(fnUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: apikey,
          "x-commons-token": token
        },
        body: JSON.stringify({
          action: "call_decline",
          id: data.callId
        })
      }).catch(function() {});
    }));
    return;
  }
  if (data.t === "freigabe") {
    e.waitUntil(self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(eigeneFenster).then(function(list) {
      for (var i = 0; i < list.length; i++) {
        if ("focus" in list[i]) {
          try {
            list[i].postMessage({
              t: "freigabe"
            });
          } catch (err) {}
          return list[i].focus();
        }
      }
      return self.clients.openWindow("./#/");
    }));
    return;
  }
  var targetHash = data.t === "chat" ? "#/chat" : data.t === "mail" ? "#/post" : data.t === "aufgabe" || data.t === "schnell" ? "#/projekte" + (/^[0-9a-f-]{36}$/.test(String(data.projekt || "")) ? "?p=" + data.projekt : "") : data.t === "kassa" ? "#/kassa" + (/^[0-9a-f-]{36}$/.test(String(data.kassa || "")) ? "?k=" + data.kassa : "") : data.t === "stempel" ? "#/stempel" : "#/chat";
  e.waitUntil(self.clients.matchAll({
    type: "window",
    includeUncontrolled: true
  }).then(eigeneFenster).then(function(list) {
    for (var i = 0; i < list.length; i++) {
      if ("focus" in list[i]) {
        list[i].navigate(list[i].url.split("#")[0] + targetHash).catch(function() {});
        return list[i].focus();
      }
    }
    return self.clients.openWindow("./?push=1" + targetHash);
  }));
});
