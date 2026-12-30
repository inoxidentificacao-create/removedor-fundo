import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// Roda o sw.js de verdade com um navegador mínimo de mentira: guarda (cache) e rede são tabelas de endereço para texto.
function ligar(guarda, rede) {
  const escuta = {}, base = 'https://exemplo/removedor-fundo/', semBusca = u => u.split('?')[0], pedidos = [];
  const caches = { match: async (r, o = {}) => { const alvo = r.url ?? new URL(r, base).href, k = Object.keys(guarda).find(u => o.ignoreSearch ? semBusca(base + u) === semBusca(alvo) : base + u === alvo); return k === undefined ? undefined : new Response(guarda[k]); } };
  const self = { registration: { scope: base }, addEventListener: (nome, f) => { escuta[nome] = f; } };
  vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, '../sw.js'), 'utf8'), { self, caches, Headers, Response, Request, URL, fetch: async r => { pedidos.push(r.url); return new Response(rede[r.url.slice(base.length)] ?? 'da rede'); } });
  return { pedidos, pedir: (url, mode = 'cors') => new Promise((ok, falha) => escuta.fetch({ request: { url: base + url, method: 'GET', mode }, respondWith: p => p.then(ok, falha) })) };
}

test('abre pelo que está guardado, sem usar a internet', async () => {
  const s = ligar({ '': 'tela' }, {}); assert.equal(await (await s.pedir('?origem=atalho', 'navigate')).text(), 'tela'); assert.deepEqual(s.pedidos, []);
});

test('arquivo grande que mudou vem da internet, não da versão antiga guardada', async () => {
  const s = ligar({ 'modelo/a.bin?v=velho': 'velho' }, { 'modelo/a.bin?v=novo': 'novo' }); assert.equal(await (await s.pedir('modelo/a.bin?v=novo')).text(), 'novo');
});

test('biblioteca que pede o arquivo sem a versão no endereço recebe o guardado', async () => {
  const s = ligar({ 'terceiros/pdfjs/wasm/openjpeg.wasm?v=abc': 'guardado' }, {}); assert.equal(await (await s.pedir('terceiros/pdfjs/wasm/openjpeg.wasm')).text(), 'guardado');
});

test('toda resposta leva os cabeçalhos que liberam os núcleos e travam o envio para fora', async () => {
  const r = await ligar({}, {}).pedir('motor/modelo.js');
  assert.equal(r.headers.get('Cross-Origin-Opener-Policy'), 'same-origin'); assert.equal(r.headers.get('Cross-Origin-Embedder-Policy'), 'require-corp'); assert.match(r.headers.get('Content-Security-Policy'), /connect-src 'self'/);
});
