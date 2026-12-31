// Faz o Identifica+ abrir sem internet e acrescenta os cabeçalhos que o GitHub Pages não envia.
// A trava de rede muda por tela: a inicial só fala com o banco de dados; o removedor não fala com ninguém, então nenhuma foto tem como sair.
const VERSAO = '2.4.0', CASCA = 'identifica-' + VERSAO, PESADOS = 'removedor-pesados';
const INICIO = [
  './', 'estilo.css', 'app.js', 'banco.js', 'tela.js', 'versao.js', 'gestao.js', 'manifest.webmanifest', 'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png', 'marcas/aperam.webp', 'marcas/gspa.webp',
  'terceiros/titulo/identifica-titulo.woff2', 'terceiros/plex/ibm-plex-sans-400.woff2', 'terceiros/plex/ibm-plex-sans-500.woff2', 'terceiros/plex/ibm-plex-sans-600.woff2',
];
// Só vai para o computador de quem usa o removedor. O que ele divide com o início vem numa cópia dele (?removedor): aberto pela primeira vez com uma versão nova
// já publicada, ele chega inteiro na nova, sem se misturar com o início, que continua na anterior até a pessoa atualizar.
const REMOVEDOR = [
  'estilo.css?removedor', 'tela.js?removedor', 'versao.js?removedor',
  'removedor/', 'removedor/removedor.js', 'removedor/ajustar.js', 'removedor/removedor.css',
  'motor/arquivos.js', 'motor/avisos.js', 'motor/baixa.js', 'motor/borda.js', 'motor/desenho.js', 'motor/filtros.js', 'motor/modelo.js', 'motor/pesados.js', 'motor/preparo.js', 'motor/quadro.js', 'motor/recorte.js', 'motor/rosto.js', 'motor/saida.js', 'motor/silhueta.js', 'motor/tarjas.js',
  'terceiros/ort/ort.wasm.min.mjs', 'terceiros/ort/ort-wasm-simd-threaded.mjs', 'terceiros/mediapipe/vision_bundle.mjs', 'terceiros/mediapipe/vision_wasm_module_internal.js',
];
const COMUNS = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
const NO_INICIO = { ...COMUNS, 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src https://bosioymvbsomjeerilka.supabase.co; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types identifica; frame-ancestors 'none'" };
// Cross-Origin-Embedder-Policy libera o uso de vários núcleos do processador.
const NO_RESTO = { ...COMUNS, 'Cross-Origin-Embedder-Policy': 'require-corp', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };

const guardar = async lista => (await caches.open(CASCA)).addAll(lista.map(a => new Request(a, { cache: 'reload' })));
// Se uma das telas ainda chegar com outra versão (publicação pela metade), nada é instalado, e o navegador tenta de novo depois.
self.addEventListener('install', e => e.waitUntil((async () => {
  const usa = await caches.has(PESADOS); await guardar(usa ? [...INICIO, ...REMOVEDOR] : INICIO);
  for (const tela of usa ? ['app.js', 'removedor/removedor.js'] : ['app.js']) if (!(await (await (await caches.open(CASCA)).match(tela)).text()).includes(`VERSAO = '${VERSAO}'`)) throw new Error(`${tela} ainda não é da versão ${VERSAO}`);
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const nome of await caches.keys()) if (/^(removedor-casca|identifica)-/.test(nome) && nome !== CASCA) await caches.delete(nome);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'atualizar') self.skipWaiting(); else if (e.data === 'versao') e.ports[0].postMessage(VERSAO); }); // quem fala é versao.js

self.addEventListener('fetch', e => {
  const { method, mode, url } = e.request, { scope } = self.registration; if (method !== 'GET' || !url.startsWith(scope)) return;
  const nome = url.slice(scope.length).split(/[?#]/)[0];
  if (nome === 'removedor/' && mode === 'navigate') e.waitUntil(caches.open(CASCA).then(async c => { if (!await c.match('removedor/')) await guardar(REMOVEDOR); }).catch(() => {}));
  e.respondWith((async () => {
    // Endereço com versão (?v=) só serve se for exatamente igual; sem isso, um arquivo atualizado viria antigo da memória.
    const semVersao = mode === 'navigate' || !new URL(url).search, r = await caches.match(e.request) ?? (semVersao ? await caches.match(e.request, { ignoreSearch: true }) : undefined) ?? await fetch(e.request);
    if (!r.status) return r;
    const h = new Headers(r.headers); for (const [chave, valor] of Object.entries(nome === '' || nome === 'index.html' ? NO_INICIO : NO_RESTO)) h.set(chave, valor);
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  })());
});
