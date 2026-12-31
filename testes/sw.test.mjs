import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// Roda o sw.js de verdade com um navegador mínimo de mentira: gavetas (caches) e rede são tabelas de endereço para texto.
const BASE = 'https://exemplo/removedor-fundo/', BANCO = 'https://bosioymvbsomjeerilka.supabase.co';
const TELAS = Object.fromEntries(['app.js', 'removedor/removedor.js'].map(n => [n, fs.readFileSync(path.join(import.meta.dirname, '..', n), 'utf8')])), VERSAO = TELAS['app.js'].match(/VERSAO = '([\d.]+)'/)[1];
function ligar(gavetas = {}, rede = {}) {
  const escuta = {}, semBusca = u => u.split('?')[0], pedidos = [], nome = r => (r.url ?? new URL(r, BASE).href).slice(BASE.length);
  const achar = (g, r, o = {}) => { const k = Object.keys(g).find(u => o.ignoreSearch ? semBusca(u) === semBusca(nome(r)) : u === nome(r)); return k === undefined ? undefined : new Response(g[k]); };
  const caches = {
    match: async (r, o) => { for (const g of Object.values(gavetas)) { const x = achar(g, r, o); if (x) return x; } }, has: async n => n in gavetas, keys: async () => Object.keys(gavetas), delete: async n => delete gavetas[n],
    open: async n => { const g = gavetas[n] ??= {}; return { match: async (r, o) => achar(g, r, o), addAll: async l => { for (const r of l) g[nome(r)] = rede[nome(r)] ?? TELAS[nome(r)] ?? 'guardado agora'; } }; },
  };
  const self = { registration: { scope: BASE }, clients: { claim: async () => {} }, addEventListener: (n, f) => { escuta[n] = f; } };
  class Pedido { constructor(u, o) { Object.assign(this, { url: new URL(u, BASE).href, cache: o?.cache }); } }
  vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, '../sw.js'), 'utf8'), { self, caches, Headers, Response, Request: Pedido, URL, fetch: async r => { pedidos.push(nome(r)); return new Response(rede[nome(r)] ?? 'da rede'); } });
  const esperar = async (n, e = {}) => { const partes = []; escuta[n]({ ...e, waitUntil: p => partes.push(p) }); await Promise.all(partes); };
  const pedir = async (url, mode = 'cors') => { const partes = []; let r; escuta.fetch({ request: { url: BASE + url, method: 'GET', mode }, waitUntil: p => partes.push(p), respondWith: p => { r = p; } }); r = await r; await Promise.all(partes); return r; };
  return { gavetas, pedidos, pedir, instalar: () => esperar('install'), ativar: () => esperar('activate'), dizer: (data, ports) => escuta.message({ data, ports }) };
}
const casca = g => Object.keys(g).find(n => n.startsWith('identifica-'));

test('abre pelo que está guardado, sem usar a internet', async () => {
  const s = ligar({ c: { '': 'tela' } }); assert.equal(await (await s.pedir('?origem=atalho', 'navigate')).text(), 'tela'); assert.deepEqual(s.pedidos, []);
});

test('arquivo grande que mudou vem da internet, não da versão antiga guardada', async () => {
  const s = ligar({ c: { 'modelo/a.bin?v=velho': 'velho' } }, { 'modelo/a.bin?v=novo': 'novo' }); assert.equal(await (await s.pedir('modelo/a.bin?v=novo')).text(), 'novo');
});

test('biblioteca que pede o arquivo sem a versão no endereço recebe o guardado', async () => {
  const s = ligar({ c: { 'terceiros/pdfjs/wasm/openjpeg.wasm?v=abc': 'guardado' } }); assert.equal(await (await s.pedir('terceiros/pdfjs/wasm/openjpeg.wasm')).text(), 'guardado');
});

test('o que o removedor divide com o início tem cópia própria: uma nunca chega no lugar da outra', async () => {
  for (const c of [{ 'tela.js?removedor': 'dele', 'tela.js': 'do início' }, { 'tela.js': 'do início', 'tela.js?removedor': 'dele' }]) { const s = ligar({ c }); assert.equal(await (await s.pedir('tela.js')).text(), 'do início'); assert.equal(await (await s.pedir('tela.js?removedor')).text(), 'dele'); }
});

test('o removedor e o motor levam os cabeçalhos que liberam os núcleos e travam o envio para fora', async () => {
  for (const [url, modo] of [['removedor/', 'navigate'], ['removedor/removedor.js'], ['motor/modelo.js'], ['terceiros/ort/ort.wasm.min.mjs']]) {
    const h = (await ligar().pedir(url, modo)).headers, csp = h.get('Content-Security-Policy');
    assert.equal(h.get('Cross-Origin-Opener-Policy'), 'same-origin', url); assert.equal(h.get('Cross-Origin-Embedder-Policy'), 'require-corp', url); assert.match(csp, /connect-src 'self' blob: data:;/, url); assert.ok(!csp.includes('supabase'), url);
  }
});

test('só a tela inicial fala com o banco, e com mais ninguém', async () => {
  for (const url of ['', 'index.html', '?x=1']) {
    const csp = (await ligar().pedir(url, 'navigate')).headers.get('Content-Security-Policy'); assert.match(csp, new RegExp(`connect-src ${BANCO};`), url); assert.ok(!/unsafe|\*|data:|blob:/.test(csp), csp);
  }
});

test('nenhuma tela pode ser aberta dentro de outro site', async () => { for (const url of ['', 'removedor/']) assert.match((await ligar().pedir(url, 'navigate')).headers.get('Content-Security-Policy'), /frame-ancestors 'none'/, url); });

test('quem não usa o removedor não baixa os arquivos dele', async () => {
  const s = ligar(); await s.instalar(); const lista = Object.keys(s.gavetas[casca(s.gavetas)]); assert.ok(lista.includes('') && lista.includes('app.js')); assert.deepEqual(lista.filter(n => /^(removedor|motor)\/|ort|mediapipe/.test(n)), []);
});

test('quem já usa o removedor recebe a versão nova dele junto', async () => {
  const s = ligar({ 'removedor-pesados': {} }); await s.instalar(); const lista = Object.keys(s.gavetas[casca(s.gavetas)]); for (const n of ['', 'removedor/', 'motor/modelo.js']) assert.ok(lista.includes(n), n);
});

test('abrir o removedor pela primeira vez guarda tudo o que ele precisa para abrir sem internet', async () => {
  const s = ligar(); await s.instalar(); assert.equal(await (await s.pedir('removedor/', 'navigate')).text(), 'da rede'); const lista = Object.keys(s.gavetas[casca(s.gavetas)]); for (const n of ['removedor/', 'removedor/removedor.js', 'motor/preparo.js']) assert.ok(lista.includes(n), n);
});

test('diz a própria versão a quem pergunta: é assim que a tela descobre que ficou para trás', () => {
  const respostas = []; ligar().dizer('versao', [{ postMessage: v => respostas.push(v) }]); assert.deepEqual(respostas, [VERSAO]);
});

test('publicação ainda pela metade não é guardada: uma tela anterior dentro do programa novo diria para sempre que há versão nova', async () => {
  const anterior = n => ({ [n]: TELAS[n].replace(`'${VERSAO}'`, "'0.0.1'") });
  await assert.rejects(ligar({ 'identifica-0.0.1': anterior('app.js') }, anterior('app.js')).instalar()); await assert.rejects(ligar({ 'removedor-pesados': {} }, anterior('removedor/removedor.js')).instalar());
  await ligar({ 'identifica-0.0.1': anterior('app.js') }).instalar(); await ligar({}, anterior('removedor/removedor.js')).instalar(); // quem não usa o removedor não baixa a tela dele
});

test('trocar de versão apaga só as telas antigas, nunca os 255 MB do removedor', async () => {
  const s = ligar({ 'removedor-casca-1.0.0': {}, 'identifica-0.0.1': {}, 'removedor-pesados': { x: '1' }, outra: {} }); await s.instalar(); const nova = Object.keys(s.gavetas).filter(casca2 => casca2.startsWith('identifica-') && casca2 !== 'identifica-0.0.1'); await s.ativar();
  assert.deepEqual(Object.keys(s.gavetas).sort(), ['outra', 'removedor-pesados', ...nova].sort());
});
