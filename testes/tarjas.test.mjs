import test from 'node:test';
import assert from 'node:assert/strict';
import { semTarjas } from '../motor/tarjas.js';

// Foto de mentira: cinza com variação, para nenhuma linha parecer lisa.
function foto(w, h, pinta = () => null) {
  const d = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = pinta(x, y) ?? 90 + ((x * 7 + y * 13) % 60); d.set([v, v, v, 255], 4 * (y * w + x)); }
  return d;
}

test('foto sem tarja fica do tamanho que veio', () => assert.deepEqual(semTarjas(foto(200, 300), 200, 300), [0, 0, 200, 300]));

test('tira a tarja preta de print de tela, em cima e embaixo', () => {
  const [x0, y0, x1, y1] = semTarjas(foto(200, 400, (x, y) => y < 60 || y >= 330 ? 3 : null), 200, 400);
  assert.deepEqual([x0, x1], [0, 200]);
  assert.ok(y0 >= 60 && y0 <= 63 && y1 <= 330 && y1 >= 327, `ficou de ${y0} a ${y1}`);
});

test('tira a margem branca de página escaneada, dos quatro lados', () => {
  const [x0, y0, x1, y1] = semTarjas(foto(300, 400, (x, y) => x < 40 || x >= 250 || y < 50 || y >= 340 ? 255 : null), 300, 400);
  assert.ok(x0 >= 40 && x0 <= 43 && x1 <= 250 && x1 >= 247 && y0 >= 50 && y0 <= 53 && y1 <= 340 && y1 >= 337, `ficou ${[x0, y0, x1, y1]}`);
});

test('parede branca atrás da pessoa não é tarja, porque a passagem é suave', () => {
  assert.deepEqual(semTarjas(foto(200, 300, (x, y) => 255 - y * 0.1), 200, 300), [0, 0, 200, 300]);
});
