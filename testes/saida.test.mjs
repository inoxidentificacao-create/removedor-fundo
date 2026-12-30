import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tamanhoFisicoJpg, tamanhoFisicoPng, zip, nomeDeSaida, nomesUnicos } from '../motor/saida.js';

test('JPG passa a dizer que mede 3 x 4 cm (762 pontos por polegada)', () => {
  const jpg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xD9]);
  const r = tamanhoFisicoJpg(jpg, 762);
  assert.equal(r[13], 1); assert.equal(r[14] * 256 + r[15], 762); assert.equal(r[16] * 256 + r[17], 762); assert.equal(r.length, jpg.length);
  assert.ok(Math.abs(900 / 762 * 2.54 - 3) < 1e-9 && Math.abs(1200 / 762 * 2.54 - 4) < 1e-9);
});

test('PNG passa a dizer que mede 3 x 4 cm', () => {
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  const r = Buffer.from(tamanhoFisicoPng(png, 762)), p = r.indexOf('pHYs');
  assert.equal(p, 37); assert.equal(r.readUInt32BE(p + 4), 30000); assert.equal(r.readUInt32BE(p + 8), 30000); assert.equal(r[p + 12], 1);
  const pasta = mkdtempSync(join(tmpdir(), 'png-')); writeFileSync(join(pasta, 'a.png'), r);
  const lido = execFileSync('python3', ['-I', '-c', 'import sys,zlib,struct\nb=open(sys.argv[1],"rb").read();p=8\nwhile p<len(b):\n n=struct.unpack(">I",b[p:p+4])[0];assert zlib.crc32(b[p+4:p+8+n])==struct.unpack(">I",b[p+8+n:p+12+n])[0];p+=12+n\nprint("ok")', join(pasta, 'a.png')]).toString().trim();
  assert.equal(lido, 'ok');
});

test('o ZIP abre em qualquer programa, com acentos no nome', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'zip-')), arq = join(pasta, 'fotos.zip');
  const partes = [{ nome: 'Conceição Ávila.jpg', dados: new Uint8Array([1, 2, 3, 4]) }, { nome: 'b.png', dados: new Uint8Array(70000).fill(7) }];
  writeFileSync(arq, Buffer.from(await zip(partes).arrayBuffer()));
  const saida = execFileSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print("|".join(f"{i.filename}:{i.file_size}" for i in z.infolist()))', arq], { env: { PYTHONUTF8: '1' } }).toString().trim();
  assert.equal(saida, 'Conceição Ávila.jpg:4|b.png:70000');
});

test('mantém o nome da foto e troca só a extensão', () => {
  assert.equal(nomeDeSaida('IMG_01 - Fulano de Tal.HEIC', 'jpg'), 'IMG_01 - Fulano de Tal.jpg');
  assert.equal(nomeDeSaida('sem extensao', 'png'), 'sem extensao.png');
  assert.equal(nomeDeSaida('ponto.no.nome.jpeg', 'jpg'), 'ponto.no.nome.jpg');
});

test('nomes repetidos ganham número em vez de um apagar o outro', () => {
  assert.deepEqual(nomesUnicos(['a.jpg', 'b.jpg', 'A.jpg', 'a.jpg']), ['a.jpg', 'b.jpg', 'A (2).jpg', 'a (3).jpg']);
});
