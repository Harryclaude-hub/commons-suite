"use strict";

var Rtc = function() {
  var ICE_GRUND = window.COMMONS_CONFIG && COMMONS_CONFIG.iceServers && COMMONS_CONFIG.iceServers.length ? COMMONS_CONFIG.iceServers : [ {
    urls: "stun:stun.l.google.com:19302"
  } ];
  var iceListe = null;
  var iceBis = 0;
  var iceFrage = null;
  var PUFFER_MS = 3600 * 1e3;
  var vermittlerDa = null;
  var vermittlerGrund = null;
  var GRUND_TEXT = {
    "nicht-eingerichtet": "Für COMMONS ist kein Vermittlungsserver eingerichtet. Ohne ihn gehen Anrufe nur, wenn beide Geräte im selben WLAN sind. Über Mobilfunk kann es nicht funktionieren. Das muss der Admin einmalig einrichten: bei Supabase die beiden Cloudflare-Geheimnisse setzen, danach geht es von selbst.",
    abgelehnt: "Der Vermittlungsdienst hat COMMONS abgewiesen. Die Zugangsdaten beim Dienst sind falsch oder abgelaufen. Das kann nur der Admin beheben.",
    "server-antwortet-nicht": "Der Vermittlungsdienst hat einen Fehler gemeldet. Neuer Versuch in zwei Minuten.",
    "antwort-unbrauchbar": "Der Vermittlungsdienst hat ohne Serverliste geantwortet. Das liegt nicht an deinem Netz. Neuer Versuch in zwei Minuten.",
    "nicht-erreichbar": "Der Vermittlungsdienst war für COMMONS gerade nicht erreichbar. Neuer Versuch in zwei Minuten.",
    tuer: "COMMONS selbst war gerade nicht erreichbar. Prüf deine Verbindung und versuch es gleich noch einmal.",
    gesperrt: "Dein Konto ist noch nicht freigeschaltet. Anrufen und den Vermittlungsserver gibt es erst danach; der Admin sieht es sich an."
  };
  function grundText(g) {
    return GRUND_TEXT[g] || "Der Vermittlungsserver war nicht zu bekommen. Neuer Versuch in zwei Minuten.";
  }
  function serverHolen() {
    if (iceListe && Date.now() < iceBis) {
      return Promise.resolve(iceListe);
    }
    if (iceFrage) {
      return iceFrage;
    }
    if (!window.Api || !Api.loggedIn || !Api.loggedIn()) {
      return Promise.resolve(ICE_GRUND);
    }
    iceFrage = Api.call("ice_server").then(function(j) {
      iceFrage = null;
      if (j && j.iceServers && j.iceServers.length) {
        iceListe = ICE_GRUND.concat(j.iceServers);
        vermittlerDa = true;
        vermittlerGrund = null;
        var restMs = typeof j.rest_s === "number" && j.rest_s > 0 ? j.rest_s * 1e3 : 4 * 3600 * 1e3;
        iceBis = Date.now() + Math.max(0, Math.min(12 * 3600 * 1e3, restMs - PUFFER_MS));
      } else {
        iceListe = ICE_GRUND;
        vermittlerDa = false;
        vermittlerGrund = j && j.grund ? String(j.grund) : "unbekannt";
        iceBis = Date.now() + (vermittlerGrund === "nicht-eingerichtet" ? 3600 * 1e3 : 120 * 1e3);
      }
      return iceListe;
    }).catch(function(e) {
      iceFrage = null;
      vermittlerDa = false;
      var gesperrt = e && (e.status === 403 || /nicht freigeschaltet/i.test(String(e.message || "")));
      vermittlerGrund = gesperrt ? "gesperrt" : "tuer";
      iceListe = null;
      iceBis = 0;
      return ICE_GRUND;
    });
    return iceFrage;
  }
  var VERBINDE_GEDULD = 25e3;
  var listeners = {};
  function on(ev, fn) {
    (listeners[ev] = listeners[ev] || []).push(fn);
  }
  function emit(ev, data) {
    var arr = listeners[ev] || [];
    for (var i = 0; i < arr.length; i++) {
      try {
        arr[i](data);
      } catch (e) {}
    }
  }
  var current = null;
  var audioCtx = null;
  var ringNodes = null;
  var vibrateTimer = null;
  function tonFreischalten() {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
    } catch (e) {}
  }
  [ "pointerdown", "keydown", "touchstart" ].forEach(function(n) {
    document.addEventListener(n, tonFreischalten, {
      passive: true
    });
  });
  function ringStart() {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      if (ringNodes) {
        return;
      }
      var gain = audioCtx.createGain();
      gain.gain.value = 0;
      gain.connect(audioCtx.destination);
      var osc = audioCtx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 880;
      osc.connect(gain);
      osc.start();
      var lfoTimer = setInterval(function() {
        var t = audioCtx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(1e-4, t);
        gain.gain.linearRampToValueAtTime(.18, t + .05);
        gain.gain.linearRampToValueAtTime(1e-4, t + .45);
        gain.gain.linearRampToValueAtTime(.18, t + .6);
        gain.gain.linearRampToValueAtTime(1e-4, t + 1);
      }, 2e3);
      ringNodes = {
        osc: osc,
        gain: gain,
        lfoTimer: lfoTimer
      };
      if (navigator.vibrate) {
        navigator.vibrate([ 400, 150, 400, 800 ]);
        vibrateTimer = setInterval(function() {
          navigator.vibrate([ 400, 150, 400, 800 ]);
        }, 2e3);
      }
    } catch (e) {}
  }
  function ringStop() {
    if (ringNodes) {
      try {
        clearInterval(ringNodes.lfoTimer);
        ringNodes.osc.stop();
        ringNodes.osc.disconnect();
        ringNodes.gain.disconnect();
      } catch (e) {}
      ringNodes = null;
    }
    if (vibrateTimer) {
      clearInterval(vibrateTimer);
      vibrateTimer = null;
    }
    if (navigator.vibrate) {
      navigator.vibrate(0);
    }
  }
  function newPeer(server) {
    var pc = new RTCPeerConnection({
      iceServers: server || ICE_GRUND
    });
    pc.onicecandidate = function(ev) {
      if (ev.candidate && current && current.channel) {
        current.channel.send({
          kind: "ice",
          candidate: ev.candidate.toJSON()
        });
      }
    };
    pc.ontrack = function(ev) {
      var audio = document.getElementById("remote-audio");
      if (audio && ev.streams && ev.streams[0]) {
        audio.srcObject = ev.streams[0];
        audio.play().catch(function() {});
      }
    };
    pc.onconnectionstatechange = function() {
      if (!current) {
        return;
      }
      if (pc.connectionState === "connected") {
        setStatus("laufend");
        if (!current.startedAt) {
          current.startedAt = Date.now();
        }
      }
      if (pc.connectionState === "failed") {
        iceBis = 0;
        emit("error", scheitertext());
        hangup("ended");
      }
    };
    return pc;
  }
  var mikrofonOffen = 0;
  function tonweg(art) {
    try {
      if (navigator.audioSession) {
        navigator.audioSession.type = art;
      }
    } catch (e) {}
  }
  function mikrofonAuf() {
    mikrofonOffen++;
    tonweg("play-and-record");
  }
  function mikrofonZu() {
    mikrofonOffen = Math.max(0, mikrofonOffen - 1);
    if (!mikrofonOffen && !current) {
      tonweg("auto");
    }
  }
  function abspielen() {
    if (!mikrofonOffen && !current) {
      tonweg("playback");
    }
  }
  document.addEventListener("play", function(ev) {
    var el = ev.target;
    if (el && el.id !== "remote-audio" && (el.tagName === "AUDIO" || el.tagName === "VIDEO")) {
      abspielen();
    }
  }, true);
  function getMic() {
    mikrofonAuf();
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: false
    }).catch(function(e) {
      mikrofonZu();
      throw e;
    });
  }
  function setStatus(s) {
    if (current) {
      current.status = s;
    }
    emit("status", s);
  }
  function scheitertext() {
    if (vermittlerDa === false) {
      return "Der Anruf kam nicht zustande, und der Grund steht fest: " + grundText(vermittlerGrund);
    }
    if (vermittlerDa === true) {
      return 'Der Anruf kam nicht zustande, obwohl ein Vermittlungsserver eingerichtet ist. Entweder antwortet er gerade nicht, oder dieses Netz lässt ihn nicht durch. Im Profil steht ein Knopf "Anrufe testen", der sagt, welches von beidem.';
    }
    return 'Der Anruf kam nicht zustande. Im Profil steht ein Knopf "Anrufe testen"; er sagt in Worten, woran es liegt.';
  }
  function verbindungsWache() {
    if (!current) {
      return;
    }
    current.timers.push(setTimeout(function() {
      if (!current || !current.pc) {
        return;
      }
      if (current.pc.connectionState === "connected") {
        return;
      }
      iceBis = 0;
      emit("error", scheitertext());
      hangup("ended");
    }, VERBINDE_GEDULD));
  }
  function chanKey(call) {
    return call.id + "-" + (call.secret || "");
  }
  function attachChannel(call) {
    return Api.callChannel(chanKey(call), function(sig) {
      if (!current || !sig || !sig.kind) {
        return;
      }
      if (sig.kind === "ready" && current.role === "caller") {
        if (current.angebotGeschickt) {
          return;
        }
        current.angebotGeschickt = true;
        current.pc.createOffer().then(function(offer) {
          return current.pc.setLocalDescription(offer).then(function() {
            current.channel.send({
              kind: "offer",
              sdp: offer
            });
          });
        }).catch(function() {
          emit("error", "Anrufaufbau fehlgeschlagen.");
          hangup("ended");
        });
      } else if (sig.kind === "offer" && current.role === "callee") {
        current.angebotDa = true;
        current.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp)).then(function() {
          return current.pc.createAnswer();
        }).then(function(answer) {
          return current.pc.setLocalDescription(answer).then(function() {
            current.channel.send({
              kind: "answer",
              sdp: answer
            });
          });
        }).catch(function() {
          emit("error", "Anrufaufbau fehlgeschlagen.");
          hangup("ended");
        });
      } else if (sig.kind === "answer" && current.role === "caller") {
        current.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp)).catch(function() {});
      } else if (sig.kind === "ice") {
        current.pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(function() {});
      } else if (sig.kind === "accepted" && current.role === "caller") {
        ringStop();
        setStatus("verbinde");
        verbindungsWache();
      } else if (sig.kind === "declined") {
        emit("declined");
        cleanup();
      } else if (sig.kind === "end") {
        emit("ended");
        cleanup();
      }
    });
  }
  function cleanup() {
    ringStop();
    if (current) {
      if (current.timers) {
        current.timers.forEach(function(t) {
          clearTimeout(t);
          clearInterval(t);
        });
      }
      if (current.pc) {
        try {
          current.pc.close();
        } catch (e) {}
      }
      if (current.stream) {
        current.stream.getTracks().forEach(function(t) {
          t.stop();
        });
        mikrofonZu();
      }
      if (current.channel) {
        current.channel.close();
      }
    }
    var audio = document.getElementById("remote-audio");
    if (audio) {
      audio.srcObject = null;
    }
    current = null;
    setStatus("frei");
  }
  function start(toUser) {
    if (current) {
      return Promise.reject(new Error("Es läuft bereits ein Anruf."));
    }
    return getMic().then(function(stream) {
      return serverHolen().then(function(server) {
        return Api.call("call_start", {
          to_user: toUser.id
        }).then(function(j) {
          current = {
            call: j.call,
            peer: toUser,
            role: "caller",
            pc: newPeer(server),
            stream: stream,
            channel: null,
            status: "klingelt",
            startedAt: 0,
            timers: []
          };
          stream.getTracks().forEach(function(t) {
            current.pc.addTrack(t, stream);
          });
          current.channel = attachChannel(j.call);
          setStatus("klingelt");
          emit("outgoing", {
            call: j.call,
            peer: toUser
          });
          current.timers.push(setTimeout(function() {
            if (current && current.status === "klingelt") {
              hangup("missed");
              emit("noanswer");
            }
          }, 4e4));
          return j.call;
        }).catch(function(e) {
          stream.getTracks().forEach(function(t) {
            t.stop();
          });
          mikrofonZu();
          throw e;
        });
      });
    });
  }
  function accept(call, peer) {
    if (current) {
      return Promise.reject(new Error("Es läuft bereits ein Anruf."));
    }
    ringStop();
    return getMic().then(function(stream) {
      return serverHolen().then(function(server) {
        return Api.call("call_answer", {
          id: call.id
        }).then(function() {
          current = {
            call: call,
            peer: peer,
            role: "callee",
            pc: newPeer(server),
            stream: stream,
            channel: null,
            status: "verbinde",
            startedAt: 0,
            timers: []
          };
          stream.getTracks().forEach(function(t) {
            current.pc.addTrack(t, stream);
          });
          current.channel = attachChannel(call);
          setStatus("verbinde");
          verbindungsWache();
          emit("accepted", {
            call: call,
            peer: peer
          });
          current.channel.send({
            kind: "accepted"
          });
          current.bereitRufe = 0;
          var bereitUhr = setInterval(function() {
            if (!current || current.angebotDa || current.bereitRufe >= 8) {
              clearInterval(bereitUhr);
              return;
            }
            current.bereitRufe++;
            current.channel.send({
              kind: "ready"
            });
          }, 1500);
          current.timers.push(bereitUhr);
          current.bereitRufe++;
          current.channel.send({
            kind: "ready"
          });
        }).catch(function(e) {
          stream.getTracks().forEach(function(t) {
            t.stop();
          });
          mikrofonZu();
          throw e;
        });
      });
    });
  }
  function decline(call) {
    ringStop();
    var ch = Api.callChannel(chanKey(call), function() {});
    if (ch) {
      setTimeout(function() {
        ch.send({
          kind: "declined"
        });
        setTimeout(ch.close, 800);
      }, 500);
    }
    return Api.call("call_decline", {
      id: call.id
    }).catch(function() {});
  }
  function hangup(reason) {
    if (!current) {
      return Promise.resolve();
    }
    var id = current.call.id;
    if (current.channel) {
      current.channel.send({
        kind: "end"
      });
    }
    var p = Api.call("call_end", {
      id: id,
      reason: reason || "ended"
    }).catch(function() {});
    emit("ended");
    cleanup();
    return p;
  }
  function toggleMute() {
    if (!current || !current.stream) {
      return false;
    }
    var track = current.stream.getAudioTracks()[0];
    if (!track) {
      return false;
    }
    track.enabled = !track.enabled;
    return !track.enabled;
  }
  function state() {
    return current;
  }
  function testen() {
    return serverHolen().then(function(server) {
      var hatTurn = false;
      (server || []).forEach(function(e) {
        var u = e && e.urls;
        var alle = typeof u === "string" ? [ u ] : u || [];
        alle.forEach(function(x) {
          if (String(x).indexOf("turn:") === 0 || String(x).indexOf("turns:") === 0) {
            hatTurn = true;
          }
        });
      });
      return testenMit(server).then(function(r) {
        r.hatTurn = hatTurn;
        r.grund = hatTurn ? null : vermittlerGrund;
        return r;
      });
    });
  }
  function testenMit(server) {
    var pc;
    try {
      pc = new RTCPeerConnection({
        iceServers: server || ICE_GRUND
      });
    } catch (e) {
      return Promise.resolve({
        fehler: "Dieser Browser kann keine Anrufe."
      });
    }
    var arten = {
      host: 0,
      srflx: 0,
      relay: 0
    };
    var meldungen = [];
    pc.onicecandidate = function(ev) {
      if (!ev.candidate) {
        return;
      }
      var m = (ev.candidate.candidate || "").match(/ typ (\w+)/);
      if (m && arten[m[1]] !== void 0) {
        arten[m[1]]++;
      }
    };
    pc.onicecandidateerror = function(ev) {
      var t = (ev.url || "") + " (" + (ev.errorCode || "?") + ")";
      if (meldungen.indexOf(t) < 0 && meldungen.length < 4) {
        meldungen.push(t);
      }
    };
    try {
      pc.createDataChannel("test");
    } catch (e) {}
    return pc.createOffer().then(function(o) {
      return pc.setLocalDescription(o);
    }).then(function() {
      return new Promise(function(fertig) {
        setTimeout(fertig, 8e3);
      });
    }).then(function() {
      try {
        pc.close();
      } catch (e) {}
      return {
        host: arten.host,
        srflx: arten.srflx,
        relay: arten.relay,
        meldungen: meldungen
      };
    }).catch(function() {
      try {
        pc.close();
      } catch (e) {}
      return {
        fehler: "Der Test lief nicht durch."
      };
    });
  }
  function remoteDeclined(callId) {
    if (current && current.call.id === callId) {
      emit("declined");
      cleanup();
    }
  }
  function remoteEnded(callId) {
    if (current && current.call.id === callId) {
      emit("ended");
      cleanup();
    }
  }
  return {
    mikrofonAuf: mikrofonAuf,
    mikrofonZu: mikrofonZu,
    abspielen: abspielen,
    testen: testen,
    grundText: grundText,
    remoteDeclined: remoteDeclined,
    remoteEnded: remoteEnded,
    on: on,
    start: start,
    accept: accept,
    decline: decline,
    hangup: hangup,
    toggleMute: toggleMute,
    ringStart: ringStart,
    ringStop: ringStop,
    state: state
  };
}();
