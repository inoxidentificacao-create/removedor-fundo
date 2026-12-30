import test from 'node:test';
import assert from 'node:assert/strict';
import { regiao, manterPessoa, preencherMiolo, corDaPessoa, enquadrar, recortar, clarear } from '../motor/recorte.js';
import { pessoa, rostoDe } from './pessoa.mjs';

// Quadros calculados pelo código de referência que gerou as fotos aprovadas no teste de qualidade.
const APROVADOS = {
  folgada: { p: { w: 900, h: 1200, cx: 450, cy: 480, rx: 150, ry: 200, by: 760, bw: 380 }, quadro: [210, 226.6, 690, 866.6], topoCortado: false },
  topoCortado: { p: { w: 900, h: 1200, cx: 450, cy: 190, rx: 190, ry: 250, by: 520, bw: 440 }, quadro: [150, 0, 750, 800], topoCortado: true },
  cantoEsquerdo: { p: { w: 900, h: 1200, cx: 170, cy: 500, rx: 150, ry: 200, by: 760, bw: 380 }, quadro: [-43.6, 255.85, 383.6, 825.45], topoCortado: false },
  deLonge: { p: { w: 900, h: 1200, cx: 520, cy: 300, rx: 60, ry: 80, by: 410, bw: 150 }, quadro: [424, 199.24, 616, 455.24], topoCortado: false },
  colada: { p: { w: 600, h: 800, cx: 300, cy: 380, rx: 280, ry: 360, by: 760, bw: 400 }, quadro: [-45.6, -121.6, 645.6, 800], topoCortado: false },
};

for (const [nome, { p, quadro, topoCortado }] of Object.entries(APROVADOS)) {
  test(`enquadra igual ao resultado aprovado: ${nome}`, () => {
    const r = enquadrar(pessoa(p), p.w, p.h, rostoDe(p), { x: 0, y: 0, largura: p.w, altura: p.h });
    r.quadro.forEach((v, i) => assert.ok(Math.abs(v - quadro[i]) < 0.6, `lado ${i}: ${v} e não ${quadro[i]}`));
    assert.equal(r.topoCortado, topoCortado);
  });
}

test('o quadro sai sempre na proporção 3x4', () => {
  for (const { p } of Object.values(APROVADOS)) {
    const [x0, y0, x1, y1] = enquadrar(pessoa(p), p.w, p.h, rostoDe(p), { x: 0, y: 0, largura: p.w, altura: p.h }).quadro;
    assert.ok(Math.abs((x1 - x0) / (y1 - y0) - 0.75) < 1e-6);
  }
});

test('a região enviada ao modelo cerca o rosto e não passa da foto', () => {
  const p = APROVADOS.folgada.p, [x0, y0, x1, y1] = regiao(rostoDe(p), p.w, p.h);
  assert.ok(x0 >= 0 && y0 >= 0 && x1 <= p.w && y1 <= p.h);
  assert.ok(x0 < p.cx - p.rx && x1 > p.cx + p.rx && y0 < p.cy - p.ry && y1 > p.cy + p.ry);
});

test('some com quem está solto no fundo e mantém a pessoa', () => {
  const p = { w: 400, h: 500, cx: 150, cy: 200, rx: 60, ry: 80, by: 320, bw: 120 }, a = pessoa(p);
  for (let y = 60; y < 140; y++) for (let x = 330; x < 380; x++) a[y * p.w + x] = 1;
  const { alfa, removido } = manterPessoa(a, p.w, p.h, rostoDe(p));
  assert.equal(alfa[100 * p.w + 350], 0);
  assert.equal(alfa[200 * p.w + 150], 1);
  assert.ok(removido > 0.05 && removido < 0.2, `removido ${removido}`);
});

test('mancha meio transparente bem dentro da pessoa fica sólida; a borda não muda', () => {
  const p = { w: 400, h: 500, cx: 200, cy: 200, rx: 90, ry: 120, by: 340, bw: 170 }, a = pessoa(p);
  for (let y = 195; y < 205; y++) for (let x = 195; x < 205; x++) a[y * p.w + x] = 0.6;
  const borda = 200 * p.w + (p.cx - p.rx); a[borda] = 0.5;
  const s = preencherMiolo(a, p.w, p.h, 80);
  assert.equal(s[200 * p.w + 200], 1);
  assert.equal(s[borda], 0.5);
});

test('a borda do cabelo perde a cor do fundo antigo', () => {
  const w = 200, h = 200, rgba = new Uint8ClampedArray(w * h * 4), alfa = new Float32Array(w * h), pes = [200, 40, 30], fundo = [20, 200, 60];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = x < 95 ? 1 : x > 105 ? 0 : (105 - x) / 10; alfa[i] = a;
    for (let c = 0; c < 3; c++) rgba[4 * i + c] = pes[c] * a + fundo[c] * (1 - a);
    rgba[4 * i + 3] = 255;
  }
  const cor = corDaPessoa(rgba, alfa, w, h), i = 100 * w + 100;
  assert.deepEqual([...rgba.slice(4 * i, 4 * i + 3)], [110, 120, 45], 'antes, metade da borda é verde do fundo');
  [172.02, 64.87, 34.66].forEach((v, c) => assert.ok(Math.abs(cor[3 * i + c] - v) < 0.5, `cor da borda ${cor.slice(3 * i, 3 * i + 3)}, igual à do código de referência`));
});

const fotoDe = (p, cor = [180, 120, 100]) => {
  const a = pessoa(p), rgba = new Uint8ClampedArray(p.w * p.h * 4);
  for (let i = 0; i < a.length; i++) { const v = a[i] ? cor : [40, 90, 160]; rgba.set([...v, 255], 4 * i); }
  return { rgba, mascara: a, w: p.w, h: p.h, foto: { x: 0, y: 0, largura: p.w, altura: p.h } };
};

test('endireita a cabeça inclinada quando há foto de sobra', () => {
  const p = { w: 900, h: 1200, cx: 450, cy: 560, rx: 110, ry: 150, by: 790, bw: 230 };
  const r = recortar({ ...fotoDe(p), rosto: rostoDe(p, 10) });
  assert.ok(Math.abs(r.giro - 10) < 0.01, `girou ${r.giro}`);
});

test('não gira quando isso mostraria o corte reto da foto', () => {
  const p = { w: 600, h: 800, cx: 300, cy: 380, rx: 250, ry: 330, by: 700, bw: 420 };
  const r = recortar({ ...fotoDe(p), rosto: rostoDe(p, 15) });
  assert.ok(Math.abs(r.giro) <= 3.01, `girou ${r.giro}`);
});

test('entrega a pessoa com fundo transparente e a posição do quadro', () => {
  const p = APROVADOS.folgada.p, r = recortar({ ...fotoDe(p), rosto: rostoDe(p) });
  assert.equal(r.camada.length, p.w * p.h * 4);
  assert.equal(r.camada[3], 0);
  assert.equal(r.camada[4 * (480 * p.w + 450) + 3], 255);
  const [a, b, c, d, e, f] = r.posicao, x = a * 450 + c * 470 + e, y = b * 450 + d * 470 + f;
  assert.ok(Math.abs(x - 450) < 30 && y > 380 && y < 560, `olhos em ${x.toFixed(0)},${y.toFixed(0)} no quadro de 900 x 1200`);
});

test('brilho em 1 não muda nada; acima de 1 clareia sem estourar nem mexer na transparência', () => {
  const px = () => Uint8ClampedArray.from([60, 40, 30, 255, 200, 190, 180, 128, 0, 0, 0, 0]);
  assert.deepEqual(clarear(px(), 1), px());
  const r = clarear(px(), 1.8);
  assert.ok(r[0] > 100 && r[0] < 115, `pele escura foi de 60 para ${r[0]}`);
  assert.ok(r[4] > 200 && r[4] <= 255 && r[4] >= r[5] && r[5] >= r[6], 'a cor clara continua com a mesma ordem de tons');
  assert.deepEqual([r[3], r[7], r[11]], [255, 128, 0]);
});
