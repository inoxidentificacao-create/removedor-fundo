import test from 'node:test';
import assert from 'node:assert/strict';
import { afinar, medirBorda } from '../motor/borda.js';
import { redimensionar } from '../motor/filtros.js';

// Cabeça escura à esquerda com fios soltos à direita. A máscara "crua" é a verdadeira borrada, como a que o modelo entrega no cabelo.
const W = 600, H = 800, CABELO = [48, 36, 32];
function cena({ fundo, w = W, h = H, fios = true, borrar = 2, extra }) {
  const k = w / W, certa = new Float32Array(w * h), rgba = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x / k, Y = y / k, i = y * w + x, fio = fios && X < 330 && ((Y + X * 0.2) % 14) < 3.5;
    certa[i] = X < 250 || fio ? 1 : 0; const cor = certa[i] || extra?.(X, Y) ? CABELO : fundo;
    rgba.set([cor[0], cor[1], cor[2], 255], 4 * i);
  }
  const s = Math.round(borrar * k), meio = new Float32Array(w * h), crua = new Float32Array(w * h), n = 2 * s + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let j = -s; j <= s; j++) t += certa[y * w + Math.min(w - 1, Math.max(0, x + j))]; meio[y * w + x] = t / n; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let j = -s; j <= s; j++) t += meio[Math.min(h - 1, Math.max(0, y + j)) * w + x]; crua[y * w + x] = t / n; }
  return { certa, crua, rgba, w, h };
}
const erro = (a, b, w, h, x0 = 255, x1 = 330) => { let s = 0, n = 0; for (let y = Math.trunc(h * 0.1); y < h * 0.9; y++) for (let x = Math.trunc(x0 * w / W); x < x1 * w / W; x++) { s += Math.abs(a[y * w + x] - b[y * w + x]); n++; } return s / n; };
const mudou = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);

test('fio de cabelo em fundo claro fica nítido em vez de virar um borrão', () => {
  const c = cena({ fundo: [214, 212, 206] }), antes = erro(c.crua, c.certa, W, H), depois = erro(afinar(c.rgba, c.crua, W, H), c.certa, W, H);
  assert.ok(depois < 0.7 * antes, `erro de ${antes.toFixed(3)} para ${depois.toFixed(3)}`);
});

test('cabelo escuro em fundo escuro fica exatamente como o modelo entregou: a foto não ajuda', () => {
  const c = cena({ fundo: [54, 42, 38] }); assert.ok(mudou(afinar(c.rgba, c.crua, W, H), c.crua) < 0.01);
});

test('borda de roupa, que o modelo já entrega firme, não muda', () => {
  const c = cena({ fundo: [214, 212, 206], fios: false, borrar: 1 }); assert.ok(mudou(afinar(c.rgba, c.crua, W, H), c.crua) < 0.02);
});

test('coisa da mesma cor do cabelo solta no fundo não volta', () => {
  const c = cena({ fundo: [214, 212, 206], extra: x => x > 360 && x < 380 }), r = afinar(c.rgba, c.crua, W, H); let maior = 0;
  for (let y = 0; y < H; y++) for (let x = 350; x < 400; x++) maior = Math.max(maior, r[y * W + x]);
  assert.equal(maior, 0);
});

test('a medida feita na foto reduzida afina a foto grande, com os fios da foto grande', () => {
  const g = cena({ fundo: [214, 212, 206], w: 2 * W, h: 2 * H }), rgba = new Uint8ClampedArray(4 * W * H).fill(255); for (let canal = 0; canal < 3; canal++) redimensionar(g.rgba, 2 * W, 2 * H, W, H, { passo: 4, canal }).forEach((v, i) => { rgba[4 * i + canal] = v; });
  const guia = medirBorda(rgba, redimensionar(g.crua, 2 * W, 2 * H, W, H), W, H), antes = erro(g.crua, g.certa, 2 * W, 2 * H), depois = erro(afinar(g.rgba, g.crua, 2 * W, 2 * H, guia), g.certa, 2 * W, 2 * H);
  assert.ok(depois < 0.7 * antes, `erro de ${antes.toFixed(3)} para ${depois.toFixed(3)}`);
});

// Fios mais grossos (7 pontos), para olhar o miolo deles. "cor" pinta a foto por cima da cena.
function fiosGrossos(fundo, cor) {
  const certa = new Float32Array(W * H), rgba = new Uint8ClampedArray(4 * W * H), miolo = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, f = y % 24, fio = x < 330 && f < 7; certa[i] = x < 250 || fio ? 1 : 0; if (fio && f > 1 && f < 5 && x > 262 && x < 318 && y > 40 && y < 760) miolo.push(i); rgba.set([...cor(certa[i] ? CABELO : fundo, x, y, f), 255], 4 * i); }
  const crua = new Float32Array(W * H); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { let t = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) t += certa[(y + j) * W + x + i]; crua[y * W + x] = t / 25; }
  return { crua, rgba, miolo };
}

test('cabelo de cor parecida com a do fundo: o grão da foto não vira pinta no fio', () => {
  let sorte = 7, soma = 0, n = 0; const grao = () => { sorte = (sorte * 16807) % 2147483647; return (sorte % 17) - 8; }, { crua, rgba } = fiosGrossos([72, 60, 56], c => c.map(v => v + grao())), r = afinar(rgba, crua, W, H);
  for (let y = 48; y < 740; y++) if (y % 24 < 7) for (let x = 262; x < 318; x++) { soma += Math.abs(r[y * W + x] - r[y * W + x + 1]); n++; } // ao longo do fio a transparência deveria ser sempre a mesma
  assert.ok(soma / n < 0.01, `varia ${(soma / n).toFixed(3)} de um ponto para o outro`);
});

test('reflexo de luz no meio do fio não abre buraco onde o modelo tem certeza', () => {
  const claro = [214, 212, 206], { crua, rgba, miolo } = fiosGrossos(claro, (c, x, y, f) => c === CABELO && f === 3 && x > 255 ? claro : c), r = afinar(rgba, crua, W, H), pior = miolo.filter(i => crua[i] === 1).reduce((m, i) => Math.min(m, r[i]), 1);
  assert.ok(pior > 0.9, `o meio do fio caiu para ${pior.toFixed(2)}`);
});
