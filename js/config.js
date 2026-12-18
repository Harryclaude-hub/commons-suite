"use strict";

var COMMONS_CONFIG = {
  supabaseUrl: "https://demo-project.supabase.co",
  publishableKey: "demo-key",
  functionName: "commons-api",
  mailDomain: "commons.post",
  iceServers: [ {
    urls: "stun:global.stun.twilio.com:3478"
  }, {
    urls: "stun:stun.l.google.com:19302"
  }, {
    urls: "stun:stun1.l.google.com:19302"
  }, {
    urls: "stun:stun.cloudflare.com:3478"
  }, {
    urls: "stun:stun.nextcloud.com:443"
  } ]
};
