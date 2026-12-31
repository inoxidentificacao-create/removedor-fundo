// Trava de publicação: confere o que não pode ir errado para um repositório público.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PESADOS } from '../motor/pesados.js';

const raiz = path.join(import.meta.dirname, '..'), ler = n => fs.readFileSync(path.join(raiz, n), 'utf8');
const tudo = (d = '') => fs.readdirSync(path.join(raiz, d), { withFileTypes: true }).filter(e => e.name !== '.git' && e.name !== 'node_modules').flatMap(e => e.isDirectory() ? tudo(path.join(d, e.name)) : [path.join(d, e.name)]);

test('nenhuma foto, PDF ou ZIP no repositório; imagem só os ícones do app e os logos', () => {
  const suspeitos = tudo().filter(f => /\.(jpe?g|heic|heif|webp|avif|bmp|gif|tiff?|pdf|zip|rar|png)$/i.test(f) && !/^(icones\/icone-(192|512)\.png|marcas\/(aperam|gspa)\.webp)$/.test(f));
  assert.deepEqual(suspeitos, []);
});

test('a versão é a mesma nas telas e no service worker', () => {
  const versoes = ['app.js', 'removedor/removedor.js', 'sw.js'].map(f => ler(f).match(/VERSAO = '([\d.]+)'/)[1]);
  assert.equal(new Set(versoes).size, 1, versoes.join(' '));
});

test('o service worker guarda todos os arquivos do app, e nenhum que não exista', () => {
  const lista = nome => ler('sw.js').match(new RegExp(`${nome} = \\[([^\\]]+)\\]`))[1].match(/'([^']+)'/g).map(s => s.slice(1, -1)), inicio = lista('INICIO'), removedor = lista('REMOVEDOR');
  for (const n of [...inicio, ...removedor].map(n => n.split('?')[0])) assert.ok(n.endsWith('/') ? fs.existsSync(path.join(raiz, n, 'index.html')) : fs.existsSync(path.join(raiz, n)), `falta ${n}`);
  const codigo = tudo().filter(f => /^((motor|removedor)\/)?[^/]+\.(js|css)$|^marcas\//.test(f) && f !== 'sw.js');
  assert.deepEqual(codigo.filter(f => !(/^(motor|removedor)\//.test(f) ? removedor : inicio).includes(f)), []);
});

// Aberto pela primeira vez com uma versão nova já publicada, o removedor vem da internet enquanto o início guardado aqui ainda é o anterior.
test('o que o removedor divide com o início vem numa cópia dele, para as duas versões nunca se misturarem', () => {
  const pedidos = [...ler('removedor/index.html').matchAll(/<(?:link rel="stylesheet"|script)[^>]* (?:href|src)="\.\.\/([^"]+)"/g), ...ler('removedor/removedor.js').matchAll(/from '\.\.\/([^/']+)'/g), ...ler('removedor/ajustar.js').matchAll(/from '\.\.\/([^/']+)'/g)].map(m => m[1]), sw = ler('sw.js');
  assert.ok(pedidos.length >= 3, pedidos.join(' ')); for (const p of pedidos) { assert.match(p, /\?removedor$/, p); assert.ok(sw.includes(`'${p}'`), `${p} fora da lista do service worker`); assert.ok(!/^import |^export .* from |\bimport\(/m.test(ler(p.split('?')[0])), `${p} não pode importar outro arquivo: ele viria da versão do início`); }
});

test('os arquivos grandes estão inteiros e abaixo do limite de 100 MB do GitHub', () => {
  for (const [nome, [bytes, sha]] of Object.entries(PESADOS)) {
    const dados = fs.readFileSync(path.join(raiz, nome));
    assert.equal(dados.length, bytes, nome); assert.ok(bytes < 50e6, nome); assert.equal(createHash('sha256').update(dados).digest('hex'), sha, nome);
  }
});

test('nada chama endereços de fora: sem estatísticas do MediaPipe e sem scripts de terceiros', () => {
  const mediapipe = ler('terceiros/mediapipe/vision_bundle.mjs');
  assert.ok(!mediapipe.includes('odml.pa.googleapis.com') && mediapipe.includes('flush(t,e){this.j=[];t?.();return;'), 'as estatísticas voltaram: rode ferramentas/terceiros.mjs');
  for (const f of ['index.html', 'removedor/index.html']) assert.deepEqual(ler(f).match(/(src|href)="https?:[^"]*"/g), null, f);
});

test('a trava de rede é a mesma na página e no service worker: o removedor não fala com ninguém, o início só com o banco', () => {
  const daPagina = f => ler(f).match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1], sw = ler('sw.js');
  for (const f of ['index.html', 'removedor/index.html']) assert.ok(sw.includes(`"${daPagina(f)}; frame-ancestors 'none'"`), `a regra de ${f} está diferente em sw.js`);
  assert.match(daPagina('removedor/index.html'), /connect-src 'self' blob: data:;/); assert.match(daPagina('index.html'), /connect-src https:\/\/bosioymvbsomjeerilka\.supabase\.co;/); assert.match(daPagina('index.html'), /require-trusted-types-for 'script'/);
});

test('nenhum segredo, endereço de e-mail ou chave de servidor no repositório', () => {
  const nossos = tudo().filter(f => !/^(terceiros|licencas|modelo)\//.test(f) && /\.(js|mjs|cjs|html|css|md|json|webmanifest|svg|sql|ts|yml|txt)$/.test(f)), achados = [];
  for (const f of nossos) for (const [oque, regra] of [['chave secreta', /sb_secret_\w{8,}/], ['credencial', /eyJ[\w-]{10,}\.eyJ[\w-]{10,}/], ['chave de serviço', /service_role\s*[:=]\s*['"]\w/], ['e-mail', /[\w.+-]+@(?!exemplo\.com|[\w.-]*exemplo\.com)[\w-]+\.[a-z]{2,}(?!\w*\/)/i]]) { const m = ler(f).match(regra); if (m) achados.push(`${f}: ${oque} ${m[0].slice(0, 24)}`); }
  assert.deepEqual(achados, []);
});

test('texto nunca vira código na tela: nada de innerHTML e parecidos', () => {
  for (const f of tudo().filter(f => /^(removedor\/)?[^/]+\.js$/.test(f))) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(ler(f)), f);
});
