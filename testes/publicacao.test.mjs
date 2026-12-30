// Trava de publicação: confere o que não pode ir errado para um repositório público.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PESADOS } from '../motor/pesados.js';

const raiz = path.join(import.meta.dirname, '..'), ler = n => fs.readFileSync(path.join(raiz, n), 'utf8');
const tudo = (d = '') => fs.readdirSync(path.join(raiz, d), { withFileTypes: true }).filter(e => e.name !== '.git' && e.name !== 'node_modules').flatMap(e => e.isDirectory() ? tudo(path.join(d, e.name)) : [path.join(d, e.name)]);

test('nenhuma foto, PDF ou ZIP no repositório; PNG só os ícones do app', () => {
  const suspeitos = tudo().filter(f => /\.(jpe?g|heic|heif|webp|avif|bmp|gif|tiff?|pdf|zip|rar|png)$/i.test(f) && !/^icones\/icone-(192|512)\.png$/.test(f));
  assert.deepEqual(suspeitos, []);
});

test('a versão é a mesma na tela e no service worker', () => {
  const versao = t => t.match(/VERSAO = '([\d.]+)'/)[1];
  assert.equal(versao(ler('app.js')), versao(ler('sw.js')));
});

test('o service worker guarda todos os arquivos do app, e nenhum que não exista', () => {
  const lista = ler('sw.js').match(/ARQUIVOS = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1));
  for (const n of lista) assert.ok(n === './' || fs.existsSync(path.join(raiz, n)), `falta ${n}`);
  const codigo = tudo().filter(f => /^(motor\/)?[^/]+\.(js|css)$/.test(f) && f !== 'sw.js');
  assert.deepEqual(codigo.filter(f => !lista.includes(f)), []);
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
  assert.deepEqual(ler('index.html').match(/(src|href)="https?:[^"]*"/g), null);
  for (const f of ['index.html', 'sw.js']) assert.match(ler(f), /connect-src 'self' blob: data:;/, f);
});
