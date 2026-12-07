"use strict";

const CACHE_NAME = "juegos-isa-shell-v5";
const APP_FILES = [
  "./index.html",
  "./palabras.js",
  "./Memoria.html",
  "./Adivina.html",
  "./Ahorcado.html",
  "./Trivia.html",
  "./PiedraPapelTijera.html",
  "./TresEnRaya.html",
  "./Emojis.html",
  "./2048.html",
  "./Simon.html",
  "./Sudoku.html",
  "./Crucigrama.html",
  "./Buscaminas.html",
  "./Conecta4.html",
  "./Rompecabezas.html",
  "./Diferencias.html",
  "./Colorear.html",
  "./google58469659f6492399.html",
  "./manifest.json",
  "./icon.svg"
];
const AD_HOSTS = ["bicea.org", "bauval.org"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_FILES);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith("juegos-isa-") && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  const isAdHost = AD_HOSTS.some((host) =>
    requestUrl.hostname === host || requestUrl.hostname.endsWith(`.${host}`));

  if (requestUrl.origin !== self.location.origin) {
    if (request.method === "GET" || isAdHost) {
      event.respondWith(fetch(request).catch(() => new Response(null, { status: 204 })));
    }
    return;
  }
  if (request.method !== "GET") return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cacheKey = request.mode === "navigate" && requestUrl.pathname.endsWith("/")
      ? new URL("index.html", requestUrl).href
      : request;
    const cached = await cache.match(cacheKey, { ignoreSearch: true });
    if (cached) return cached;

    try {
      return await fetch(request);
    } catch (error) {
      if (request.mode === "navigate") {
        const fallback = await cache.match(new URL("index.html", self.registration.scope).href);
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
