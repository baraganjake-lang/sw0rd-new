importScripts("/scram/scramjet.all.js");
const { ScramjetServiceWorker } = $scramjetLoadWorker();
const scramjet = new ScramjetServiceWorker();

let scramjetInitialized = false;
let initPromise = null;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.scramjet$type === "loadConfig") {
    scramjetInitialized = false;
    initPromise = null;
  }
});

function isScramjetUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.origin !== self.location.origin) return false;
    const prefix = (scramjet.config && scramjet.config.prefix) || "/scramjet/";
    const wasm = (scramjet.config && scramjet.config.files && scramjet.config.files.wasm) || "/scram/scramjet.wasm.wasm";
    return u.pathname.startsWith(prefix) || u.pathname === wasm;
  } catch (_) {
    return false;
  }
}

function ensureScramjetReady() {
  if (scramjetInitialized && scramjet.config) {
    return Promise.resolve(true);
  }
  if (!initPromise) {
    initPromise = (async () => {
      if (scramjet.config && !scramjet.epoxy && typeof scramjet.initEpoxy === "function") {
        try {
          await scramjet.initEpoxy();
        } catch (_) {}
      }
      const savedCfg = scramjet.config;
      scramjet.config = null;
      try {
        await scramjet.loadConfig();
      } catch (_) {}
      if (!scramjet.config && savedCfg) {
        scramjet.config = savedCfg;
      }
      if (scramjet.config) {
        scramjetInitialized = true;
        return true;
      }
      return false;
    })().finally(() => {
      if (!scramjetInitialized) {
        initPromise = null;
      }
    });
  }
  return initPromise;
}

self.addEventListener("fetch", (e) => {
  if (!isScramjetUrl(e.request.url)) {
    return;
  }
  e.respondWith((async () => {
    await ensureScramjetReady();
    if (scramjet.config && scramjet.route(e)) {
      return scramjet.fetch(e);
    }
    return fetch(e.request);
  })());
});
