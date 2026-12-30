import test from 'node:test';
import assert from 'node:assert/strict';
import { alturaDeSaida, area, cantos, cobre, escalaDaCamada, prender, zoomMinimo } from '../motor/quadro.js';
import { aplicar, girarEm, inverter, juntar } from '../motor/recorte.js';

// Quadro de 600 x 800 pontos da foto, com o canto em (300, 200): cabe inteiro numa foto de 1200 x 1600.
const FOTO = [0, 0, 1200, 1600], QUADRO = [1.5, 0, 0, 1.5, -450, -300];
const perto = (a, b, folga = 1) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= folga, `${a.map(n => +n.toFixed(1))} e não ${b}`));
const zoom = (m, k) => juntar([k, 0, 0, k, 450 * (1 - k), 600 * (1 - k)], m), mover = (m, x, y) => juntar([1, 0, 0, 1, x, y], m);

test('sabe onde o quadro está na foto', () => {
  assert.deepEqual(cantos(QUADRO).map(p => p.map(Math.round)), [[300, 200], [900, 200], [900, 1000], [300, 1000]]);
});

test('a parte que vai para o modelo é o quadro com folga, sem passar da foto', () => {
  perto(area(QUADRO, FOTO), [180, 40, 1020, 1160]);
  perto(area(mover(QUADRO, 450, 300), FOTO), [0, 0, 720, 960]);
  perto(area(QUADRO, [350, 0, 1200, 900]), [350, 40, 1020, 900]);
});

test('com o quadro girado, a parte que vai para o modelo cerca os quatro cantos', () => {
  const girado = juntar(girarEm(450, 600, 12), QUADRO), [x0, y0, x1, y1] = area(girado, [-9999, -9999, 9999, 9999]);
  for (const [x, y] of cantos(girado)) assert.ok(x > x0 && x < x1 && y > y0 && y < y1);
});

test('o recorte serve enquanto o quadro está dentro dele, e deixa de servir quando o quadro alcança foto que não foi recortada', () => {
  const feito = area(QUADRO, FOTO);
  assert.ok(cobre(feito, QUADRO, FOTO));
  assert.ok(cobre(feito, zoom(QUADRO, 0.8), FOTO), 'a folga aceita um zoom um pouco menor');
  assert.ok(!cobre(feito, zoom(QUADRO, 0.5), FOTO), 'zoom bem menor pede um recorte novo');
  assert.ok(!cobre(feito, mover(QUADRO, 300, 0), FOTO), 'arrastar para o lado também');
  assert.ok(cobre(area(zoom(QUADRO, 0.5), FOTO), zoom(QUADRO, 0.5), FOTO), 'e o recorte novo já serve');
});

test('onde a foto acaba não há o que recortar de novo', () => {
  const canto = mover(QUADRO, 450, 300), feito = area(canto, FOTO);
  assert.ok(cobre(feito, mover(canto, 200, 200), FOTO), 'o quadro passou da foto para cima e para a esquerda');
});

test('o arquivo sai com todos os pontos que a foto tem no quadro, de 900 x 1200 até 1800 x 2400', () => {
  const comAltura = pontos => [1200 / pontos, 0, 0, 1200 / pontos, 0, 0];
  assert.deepEqual([300, 800, 1200, 1240, 1300, 1600, 1933, 2300, 3507].map(p => alturaDeSaida(comAltura(p), 1)), [1200, 1200, 1200, 1200, 1600, 1600, 2000, 2400, 2400]);
  assert.equal(alturaDeSaida(comAltura(3507), 2400 / 3507), 2400, 'a camada reduzida ainda tem os 2400');
});

test('a camada guarda a foto sem reduzir; só reduz o que passa dos 2400 pontos do arquivo', () => {
  assert.equal(escalaDaCamada([1.5, 0, 0, 1.5, 0, 0], [0, 0, 1000, 1400]), 1);
  assert.ok(Math.abs(escalaDaCamada([1200 / 3600, 0, 0, 1200 / 3600, 0, 0], [0, 0, 3000, 4000]) - 2 / 3) < 1e-9);
  assert.ok(Math.abs(escalaDaCamada([1, 0, 0, 1, 0, 0], [0, 0, 6000, 8192]) - 0.5) < 1e-9, 'nem a foto gigante passa de 4096 pontos');
});

test('dá para diminuir o zoom até a foto inteira caber no quadro', () => {
  const minimo = zoomMinimo(QUADRO, FOTO), [a, b, c, d] = [[0, 0], [1200, 0], [1200, 1600], [0, 1600]].map(p => aplicar(zoom(QUADRO, minimo), ...p));
  assert.equal(minimo, 0.5); assert.ok(b[0] - a[0] <= 900.001 && d[1] - a[1] <= 1200.001 && c);
  assert.ok(Math.abs(zoomMinimo(QUADRO, [0, 0, 4000, 3000]) - 0.15) < 1e-9, 'foto larga pede mais que a metade');
  assert.equal(zoomMinimo([0.75, 0, 0, 0.75, 0, 0], FOTO), 0.5, 'nunca menos que a metade de liberdade');
});

test('a foto não foge do quadro: o centro dele fica sempre em cima dela', () => {
  assert.equal(prender(QUADRO, FOTO), QUADRO);
  const fugiu = prender(mover(QUADRO, 5000, -9000), FOTO); perto(aplicar(inverter(fugiu), 450, 600), [0, 1600], 0.01);
  assert.ok(Math.abs(Math.hypot(fugiu[0], fugiu[1]) - 1.5) < 1e-9, 'sem mudar o zoom');
});
