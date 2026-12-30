// Faz o app abrir sem internet e acrescenta os cabeçalhos que o GitHub Pages não envia:
// os dois primeiros liberam o uso de vários núcleos do processador; o último proíbe qualquer envio para fora deste endereço.
const VERSAO = '1.0.0', CASCA = 'removedor-casca-' + VERSAO;
const ARQUIVOS = [
  './', 'estilo.css', 'app.js', 'ajustar.js', 'manifest.webmanifest', 'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png',
  'motor/arquivos.js', 'motor/avisos.js', 'motor/baixa.js', 'motor/desenho.js', 'motor/modelo.js', 'motor/pesados.js', 'motor/preparo.js', 'motor/recorte.js', 'motor/rosto.js', 'motor/saida.js', 'motor/tarjas.js',
  'terceiros/ort/ort.wasm.min.mjs', 'terceiros/ort/ort-wasm-simd-threaded.mjs', 'terceiros/mediapipe/vision_bundle.mjs', 'terceiros/mediapipe/vision_wasm_module_internal.js',
  'terceiros/plex/ibm-plex-sans-400.woff2', 'terceiros/plex/ibm-plex-sans-500.woff2', 'terceiros/plex/ibm-plex-sans-600.woff2',
];
const CABECALHOS = {
  'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'",
};

self.addEventListener('install', e => e.waitUntil(caches.open(CASCA).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const nome of await caches.keys()) if (nome.startsWith('removedor-casca-') && nome !== CASCA) await caches.delete(nome);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'atualizar') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    // Endereço com versão (?v=) só serve se for exatamente igual; sem isso, um arquivo atualizado viria antigo da memória.
    const semVersao = e.request.mode === 'navigate' || !new URL(e.request.url).search, r = await caches.match(e.request, { ignoreSearch: semVersao }) ?? await fetch(e.request);
    if (!r.status) return r;
    const h = new Headers(r.headers); for (const [nome, valor] of Object.entries(CABECALHOS)) h.set(nome, valor);
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  })());
});
